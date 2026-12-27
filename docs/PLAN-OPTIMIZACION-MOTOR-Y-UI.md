# Plan de optimización · Motor, bucle de UI, persistencia y arranque

> **Estado:** Ronda 1 fusionada en `main` (PR #411). Ronda 2 completada en la rama `mejora/optimizacion-ronda-2` (PR abierta, sin fusionar en `main`).
> **Fecha:** 27 de diciembre de 2026.

## Objetivo y ámbito

Mejorar el rendimiento en móvil (CPU, batería, tirones de fotograma y tiempo de carga inicial) y la velocidad de simulación (incluyendo el botón **Simular** y la suite de tests) **sin tocar nada del 3D**, ya que otro agente está trabajando en paralelo sobre esa parte.

### Archivos excluidos explícitamente (NO se tocan)
- `src/ui/map3d/**`, `src/ui/map3d.ts`
- `src/ui/car3d.ts`, `src/ui/kit3d.ts`, `src/ui/nubes3d.ts`, `src/ui/visor3d.ts`
- `src/ui/precarga3d.ts`, `src/ui/draco.ts`, `src/ui/precompila.ts`
- `src/ui/landmarks.ts`, `src/ui/trackKit.ts`, `src/ui/libreasReales.ts`
- `src/ui/editor/**`
- `src/paddock/**`
- `data/visuales/**`, `data/tramos/**`, `data/pilotos-aspecto.json`
- `public/assets/**`
- `vite.config.ts`

### Restricción de determinismo
Toda optimización de `src/sim/` debe producir **resultados bit a bit idénticos** con la misma semilla (posiciones, velocidades, tiempos por vuelta, desgaste, combustible, energía, paradas, eventos, agua en pista y estado final del RNG).

---

## Mediciones de línea base (antes de optimizar)

Compilado con `esbuild` en Node.js v22 (bundle CJS, sin overhead de `tsx`) y `npm run build` con Vite 5:

### Simulación y serialización (`seed = 42`, `year = 2027`)

| Escenario | `buildTrack` | Pasos | Tiempo total | µs/paso | `snapshot` | Tamaño JSON | Huella SHA-256 (12 chars) |
|---|---:|---:|---:|---:|---:|---:|---|
| `spa-race-dry` | 436,29 ms *(arranque frío)* | 99 458 | 20 018,4 ms | 201,27 | 16,06 ms | 285,4 KB | `ce0557c0b5c9` |
| `monaco-race-dry` | 54,97 ms | 128 098 | 17 713,1 ms | 138,28 | 8,60 ms | 239,5 KB | `5b1c9c4587ab` |
| `spa-race-wet` | 50,26 ms | 114 119 | 16 620,6 ms | 145,64 | 10,81 ms | 303,2 KB | `efb482bfdc65` |
| `spa-quali` | 35,35 ms | 79 861 | 7 670,8 ms | 96,05 | 14,29 ms | 300,4 KB | `173ad7c93f4e` |
| `spa-fp1` | 41,26 ms | 77 514 | 8 615,3 ms | 111,15 | 11,90 ms | 294,7 KB | `073459d58a5d` |

> Nota sobre el perfilado V8 previo en Spa: `step` (24 %), `moveCar` (18 %), `updateSet` (8 %), `lateral` (8 %), `interactions` (7 %), `msTime` (7 %), `setupAt` (3 %), GC (2,6 %), `setGrip`/`axleGrip` (3,4 %).

### Carga inicial de `dist/index.html` (`npm run build`)

| Recurso | Tamaño |
|---|---:|
| `assets/main-DMJFIfse.js` | 302,93 KB |
| `assets/reconstruidos-C7QrwbbP.js` | 847,64 KB |
| `assets/store-DvwLbhpp.js` | 17,46 KB |
| `assets/gente-COdql4ed.js` | 3,39 KB |
| **Total JS inicial** | **1 171,41 KB** |
| `assets/main-D2NcC3wq.css` | 181,50 KB |

---

## Fases de trabajo

### Fase 1 · Motor de simulación (`src/sim/`)
- [x] `src/sim/tyres.ts`:
  - [x] Sustituir `Math.pow(x, 2)` por `x * x` en `axleGrip()` y `wearGrip()`.
  - [x] Camino rápido en `waterGrip()` para `water <= 0`.
  - [x] Evitar `DRY.includes(c)` en `baseWear()`.
  - [x] Aceptar `sqrtRough?` y `pushPow?` opcionales en `TyreEnv` y evitar `waterWear()` cuando es seco y slick en `updateSet()`.
- [x] `src/sim/session.ts` y `src/sim/snapshot.ts`:
  - [x] Precalcular constantes por sesión (`_isRace`, `_isY2027`, `_maxOvertake`, `_partsTotalS`, `_partsPrefixS`) y añadir todos los campos caché nuevos a `SKIP_SESS` en `snapshot.ts`.
  - [x] Precalcular tablas paralelas por `car.id` (`_carPower`, `_carEnergy`, `_carFuelLap`, `_carRough`, `_carSqrtRough`, `_carErsEff`) y `PUSH_POW`.
  - [x] Cachear `qualiEvo()` cuando no recibe argumento explícito.
  - [x] Cachear `rainOnTrack()` y `maxRainOnTrack()` en `updateWater()` / `_syncRain()`.
  - [x] Eliminar asignaciones y *closures* en `setupAt` / `msTime` / `moveCar` (`_setupAtInto`, `_msTimeInto`, reutilizar `_msTrim`, escalares de fase de tanda, inlinear `neutral` y `relE`, reutilizar `pi`/`msIndex`).
  - [x] Eliminar *closures* y asignaciones en `step()`, `interactions(dt)` y `lateral(dt)` (`_onPos` actualizado tras cada cambio de `b.s`, cachear `k`/`kq` de `Math.exp`, fusionar bucles de inicialización).
  - [x] Fast-path `if (dl === 0) return 1` en `wake()`.
  - [x] Aligerar `weatherOut()` y `carOut()` en `snapshot.ts`.
- [x] `src/sim/track.ts`:
  - [x] Inlinear `mu()` y `latUse()` en `lapSimRun()`.
  - [x] Extraer versión interna reutilizable con búferes scratch (`LapSimBuffers`) para `buildTrack()` (sin reservar `Float64Array` ni `ax`/`ay` en las pasadas de bisección y sensibilidad).

### Fase 2 · Bucle UI en directo, HUD, mapa 2D, audio y pantalla de inicio
- [x] `src/ui/sessionView.ts`:
  - [x] Cachear referencias DOM (`sessEl`, `wxEl`, `hudialEl`, `flyovEl`, `gaplineCv`) y medidas (`gaplineW`, `sessH`) en `sizeMap()` / `ResizeObserver`.
  - [x] Calcular `sess.intervals()` una sola vez por tick de UI y compartirlo entre `updateGhosts()`, `renderTower()` y `drawStrip("gapline")`.
  - [x] Sacar `drawStrip("gapline")` y `renderFly()` del bucle de 60 FPS (HUD de UI a 4 Hz; `renderFly` en libres/clasi a ~10 Hz).
  - [x] Cachear nodos SVG y memoizar valores en `renderDial()` y `updateObMini()`.
  - [x] Pasar `$("#wx").innerHTML` por `setHtml(wxEl, ...)`.
  - [x] En `animateTower()`, comparar clave estructural de filas/saltos/cortes (`towerKey`) antes de medir `offsetLeft`/`offsetTop` y forzar `offsetHeight`.
  - [x] Cachear la capa estática del trazado en un `<canvas>` offscreen (`mapBgCv`) en `drawMap()` (invalidando solo al cambiar vista, tamaño, noche, `aidShort`, agua o colores de sector).
  - [x] Consultar `audio.needsFrame(now, running)` en `soundFrame()` antes de pedir `m3.audioView(now)`, calcular distancias en 2D o leer `sess.rainOnTrack()`.
  - [x] Programar el autoguardado periódico con `requestIdleCallback` (`schedulePersist()` cada 30 s, cancelando con `cancelIdleSave()` en `cleanup()` y manteniendo el guardado síncrono inmediato en `visibilitychange`, `pagehide` y `exitSession`).
- [x] `src/ui/audio.ts`:
  - [x] Añadir `needsFrame(now, running)`.
  - [x] Construir perezosamente los nodos inmersivos de cámara a bordo (`aero`, `kerb`, `gravel`, `echo`) la primera vez que se necesiten.
- [x] `src/ui/attract.ts`:
  - [x] Cachear `minx/maxx/miny/maxy` del circuito al construirlo y dibujar el trazado estático en un `<canvas>` offscreen.
- [x] `src/ui/common.ts`, `src/ui/finTemporada.ts`, `src/ui/reunion.ts`, `src/ui/fabrica.ts`:
  - [x] Cachear el resultado de `hayWebGL2()` en `common.ts`, liberar el contexto de prueba con `WEBGL_lose_context` y eliminar las copias duplicadas locales.

### Fase 3 · Persistencia y preferencias (`src/ui/store.ts`)
- [x] Cachear el resultado parseado de `loadPrefs()` indexado por `raw`, `saveData` y `autopausa`, invalidando en `savePrefs()` y devolviendo copia segura (`clonePrefs`) para evitar mutaciones accidentales.

### Fase 4 · Carga diferida del arranque (code splitting no-3D)
- [x] Extraer `yearOf`, `ajustaCalendario2027`, `historyPanel`, `newsPanel`, `swapsPanel`, `gpWhere` y `fueraDeTemporada3d` a `src/ui/temporadaMeta.ts` (re-exportándolos desde `nextSeason.ts`, `grandPrix.ts` y `finTemporada.ts` para compatibilidad).
- [x] Cargar dinámicamente `nextSeason.ts`, `finTemporada.ts`, `grandPrix.ts`, `podium.ts`, `simulate.ts` y `attract.ts` desde `main.ts`, `hubs.ts` y `salas/` (`salida.ts`, `barra.ts`, `hospitality.ts`), incluyendo las rutas de prueba `import.meta.env.DEV` en `main.ts`.
  > Nota: `teamBuilder.ts`, `summary.ts`, `prensa.ts` y `vestuario.ts` siguen cargándose de forma estática a través de las vistas síncronas de `salas/` (`hospitality.ts`, `garaje.ts`, `comun.ts`, `prensa.ts`). Separar esas ayudas para aislar `builderScreen` queda como mejora futura.
- [x] Actualizar las importaciones ligeras de `yearOf`, `historyPanel`, `newsPanel`, `swapsPanel`, `gpWhere` y `fueraDeTemporada3d` en `src/ui/` y `src/ui/salas/`.

---

## Criterios de verificación

- [x] Determinismo **bit a bit idéntico** en los 5 escenarios del benchmark (SHA-256, `steps`, `rAvg` y `rMax`).
- [x] `bash scripts/check.sh` en verde (`tipos`, `tests-rapidos`, `herramientas`, `circuitos`).
- [x] Suite completa de tests en verde (**420/420**, 0 fallos; `task-481` completó 337/337 hasta el límite de 10 min en `sonda-adelantamientos.test.ts`, y los 7 ficheros restantes —83/83— se ejecutaron a continuación con exit 0).
- [x] `npm run build` en verde y comparación real del payload inicial en `dist/index.html`.
- [x] `git diff --stat main` confirma que no se tocó ningún archivo 3D ni `src/paddock/` ni `data/tramos/` ni `data/visuales/` ni `data/pilotos-aspecto.json` ni `public/assets/` ni `vite.config.ts`.

---

## Aparcado para más adelante (fuera de esta PR)

1. **Carga diferida de la geometría de los 31 circuitos (`puntos` y `ancho`):** en `data/circuitos/*.json`, la geometría suma ~366 KB de los 491 KB totales (los metadatos rondan ~101 KB). Separar metadatos ligeros y cargar geometría bajo demanda con `import()` dinámico se deja aparcado hasta que termine el trabajo paralelo en 3D, porque `src/paddock/escena.ts`, `src/ui/visor3d.ts` y `src/ui/editor/*` acceden de forma síncrona a `CIRCUITS`.
2. **Clave duplicada en `data/pilotos-aspecto.json`:** `"Rafael Câmara"` aparece en la línea 4 y en la línea 60 (el aviso sale en `esbuild`/JSON). No se toca aquí porque pertenece a la zona de `paddock`/personajes.
3. **Separar paneles síncronos de `teamBuilder.ts` (`myTeamPanel`, `puPanel`, `puSummary`, `wirePu`)** para sacar también `builderScreen` del paquete inicial `main-*.js`.

---

## Resultados (Después de optimizar)

### Simulación y serialización (`seed = 42`, `year = 2027`, determinismo 5/5 `OK`)

| Escenario | Tiempo (antes) | Tiempo (después) | Mejora | µs/paso (antes → después) | `buildTrack` (antes → después) | `snapshot` (antes → después) | Huella SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---|
| `spa-race-dry` | 20 018,4 ms | **12 343,5 ms** | **−38,3 %** | 201,27 → 124,11 | 436,29 → 87,90 ms *(−79,9 %)* | 16,06 → 13,88 ms | `ce0557c0b5c9` (OK) |
| `monaco-race-dry` | 17 713,1 ms | **12 424,2 ms** | **−29,9 %** | 138,28 → 96,99 | 54,97 → 60,52 ms *(+10,1 %)* | 8,60 → 7,61 ms | `5b1c9c4587ab` (OK) |
| `spa-race-wet` | 16 620,6 ms | **13 165,1 ms** | **−20,8 %** | 145,64 → 115,36 | 50,26 → 27,76 ms *(−44,8 %)* | 10,81 → 11,13 ms | `efb482bfdc65` (OK) |
| `spa-quali` | 7 670,8 ms | **4 474,7 ms** | **−41,7 %** | 96,05 → 56,03 | 35,35 → 20,55 ms *(−41,9 %)* | 14,29 → 17,99 ms | `173ad7c93f4e` (OK) |
| `spa-fp1` | 8 615,3 ms | **6 582,6 ms** | **−23,6 %** | 111,15 → 84,92 | 41,26 → 23,32 ms *(−43,5 %)* | 11,90 → 11,48 ms | `073459d58a5d` (OK) |
| **Total 5 escenarios** | **70 638,2 ms** | **48 990,1 ms** | **−30,6 %** | — | — | — | **5/5 bit-exact** |

> `steps`, `rAvg`, `rMax` y `snapKB` coincidieron exactamente con la línea base en los 5 escenarios.

### Carga inicial de `dist/index.html` (`npm run build`)

| Recurso | Antes | Después | Diferencia |
|---|---:|---:|---:|
| `assets/main-*.js` | 302,93 KB | **243,82 KB** | **−59,11 KB (−19,5 %)** |
| `assets/reconstruidos-*.js` | 847,64 KB | 851,63 KB | +3,99 KB |
| `assets/store-*.js` | 17,46 KB | 17,97 KB | +0,51 KB |
| `assets/gente-*.js` | 3,39 KB | 3,39 KB | 0 KB |
| **Total JS inicial** | **1 171,41 KB** | **1 116,81 KB** | **−54,60 KB (−4,7 %)** |
| `assets/main-*.css` | 181,50 KB | 181,50 KB | 0 KB |

Chunks asíncronos extraídos del arranque inicial (**65,72 KB** minificados):
- `nextSeason-CUh4zVt6.js`: 39,04 KB
- `grandPrix-CP5Mtrfc.js`: 8,72 KB
- `podium-SzeM_EjK.js`: 8,14 KB
- `finTemporada-CacUMGaS.js`: 4,43 KB
- `attract-C8DE89jd.js`: 4,13 KB
- `simulate-CLt4SUXi.js`: 1,26 KB

### Comprobaciones y pruebas
- `bash scripts/check.sh`: **OK** (`tipos`, `tests-rapidos`, `herramientas`, `circuitos`; tests de Python omitidos por no estar instalados los paquetes de reconstrucción).
- `npm test` (completo en dos tramos por límite de 10 min del entorno): **420/420 OK** (`337/337` en `banco-1..4` hasta `sonda-adelantamientos` + `83/83` en `temporada-real-1..2`, `temporada`, `toques-danos`, `trazada-3d`, `unidad`, `visuales-json`).
- `npm run build`: **OK** (37,02 s).
- `git diff --stat main`: **0 archivos tocados** de 3D, `src/paddock/`, `data/visuales/`, `data/tramos/`, `data/pilotos-aspecto.json`, `public/assets/` o `vite.config.ts`.

---

## Ronda 2 · Desacoplo de arranque, motor y HUD

> **Rama:** `mejora/optimizacion-ronda-2` (creada desde `main` tras la fusión de la PR #411 en `afcca4c`).

### Resumen de cambios

- **Fase 1 · Desacoplo del motor, las 7 salas y `carrera.css` del arranque (`21669a3`):**
  - Módulos ligeros extraídos: `src/sim/sessionMeta.ts`, `src/sim/knowledge.ts` y `src/sim/weekendInfo.ts` (`Weekend` extiende `WeekendInfo`; `strategy.ts` y `session.ts` reexportan para compatibilidad).
  - `necesitaReunion` movido a `src/ui/temporadaMeta.ts`; `sancionesPendientes` y `nextSteps` movidos a `src/ui/salas/comun.ts` con importaciones dinámicas de `summary` y `prensa`.
  - `src/ui/salas/barra.ts` elimina las 7 importaciones estáticas de salas y carga cada sala bajo demanda devolviendo un `SalaHandle`.
  - `carrera.css` movido de `src/ui/main.ts` a `src/ui/sessionView.ts` (se descarga solo al abrir una sesión).
  - `src/ui/main.ts` carga dinámicamente `weekend`, `longRunsPanel` y `sessionsOf` (ruta de prueba).
- **Fase 2 · Motor de simulación (`9aae0b8`):**
  - `src/sim/tyres.ts`: tabla `BLISTER_T` actualizada en `applyNomination()`, helpers `wearGripSp`/`axleGripSp`, una sola consulta a `COMPOUNDS[t.c]` en `setGrip()` y desenrollado del bucle delantero/trasero en `updateSet()` manteniendo el orden exacto en coma flotante.
  - `src/sim/weather.ts`: nueva `rainAtBatch()` con ruta rápida en seco y constantes precalculadas por célula.
  - `src/sim/session.ts` y `src/sim/snapshot.ts`: tablas planas precalculadas en el constructor (`_isMo`, `_activeAero`, `_msMoScale`, `_msXKm`, `_msYKm`, `_msRain`, `_carMsPace`, `_carBasePower`, `_carMoralK`, `_carBallast`, `_carAireSucio`, `_fuelHalfMass`, caché de goma `_rubCached`/`_rubGrip`, caché de reglaje en seco `_carHasSu`/`_carSu*0` y caché plano de 2 ranuras sin asignaciones en mojado `_suWk0`/`_suV0`/`_suWk1`/`_suV1`), todos añadidos a `SKIP_SESS`. Uso de `_isRace` en `step()`, `rainAtBatch` en `_syncRain()`/`updateWater()`, `BLISTER_T` y `msIndexAt` inlineado en `moveCar()`.
- **Fase 3 · HUD en directo (`e54139c`):**
  - `src/ui/sessionView.ts`: referencias DOM cacheadas al montar la vista (`mainEl`, `gpkEl`, `gpvEl`, `navsesEl`, `hudflagEl`, `vlinEl`, `tvmsgEl`, `drvchipsEl`, `bighudEl`, `minitowerEl`, `bigbarEl`) y `cardEls` (`Map<number, HTMLElement>`) para las tarjetas de piloto.
  - Reutilización del orden `ord = rows.map((r) => r.car)` calculado una sola vez por tick de UI entre `renderTop(ord)`, `renderVueltas(ord)`, `renderBigHud(ord)` (sin crear `Set` ni llamar a `ord.indexOf`) y `renderDrivers(ord)`.
  - En `renderTop()`: ángulo de la flecha del viento cuantizado a grados enteros, `tRub` izado fuera de `gripOf`, ruta rápida en seco (`wMax === 0` llama una sola vez a `gripOf(0)`) y pasada única por sectores en mojado.

### Simulación y serialización — Ronda 2 (`seed = 42`, `year = 2027`, determinismo 5/5 `OK`)

| Escenario | Base R2 | Final R2 | Mejora R2 | µs/paso (antes → después) | `buildTrack` (antes → después) | `snapshot` (antes → después) | Huella SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---|
| `spa-race-dry` | 11 257,2 ms | **10 698,8 ms** | **−5,0 %** | 115,59 → 109,85 | 87,68 → 93,92 ms | 12,54 → 14,42 ms | `afd4f92148c2` (OK) |
| `monaco-race-dry` | 12 814,5 ms | **11 793,8 ms** | **−8,0 %** | 100,04 → 92,07 | 63,90 → 74,00 ms | 9,82 → 9,85 ms | `7599ef272cfd` (OK) |
| `spa-race-wet` | 13 037,6 ms | **9 315,0 ms** | **−28,6 %** | 131,09 → 93,66 | 21,48 → 20,93 ms | 19,50 → 13,37 ms | `a37fdb964fc9` (OK) |
| `spa-quali` | 4 299,5 ms | **3 531,9 ms** | **−17,9 %** | 49,78 → 40,89 | 29,51 → 28,25 ms | 8,24 → 8,16 ms | `61ef21d56e60` (OK) |
| `spa-fp1` | 7 018,9 ms | **6 670,7 ms** | **−5,0 %** | 90,55 → 86,06 | 19,76 → 19,40 ms | 14,06 → 14,03 ms | `22fe032083f3` (OK) |
| **Total 5 escenarios** | **48 427,7 ms** | **42 010,2 ms** | **−13,3 %** | — | — | — | **5/5 bit-exact** |

> `steps`, `rAvg`, `rMax` y `snapKB` coincidieron bit a bit con la base de la ronda 2 (`afcca4c`) en los 5 escenarios.

### Carga inicial de `dist/index.html` — Ronda 2 (`npm run build`, KiB)

| Recurso | Después R1 | Después R2 | Diferencia vs R1 |
|---|---:|---:|---:|
| `assets/main-*.js` | 243,82 KB | **122,29 KB** | **−121,53 KB (−49,8 %)** |
| `assets/reconstruidos-*.js` | 851,63 KB | **682,05 KB** | **−169,58 KB (−19,9 %)** |
| `assets/store-*.js` | 17,97 KB | 17,97 KB | 0 KB |
| `assets/gente-*.js` | 3,39 KB | 3,39 KB | 0 KB |
| **Total JS inicial** | **1 116,81 KB** | **825,71 KB** | **−291,10 KB (−26,1 %)** |
| `assets/main-*.css` | 181,50 KB | **156,97 KB** | **−24,53 KB (−13,5 %)** |

> Frente a la línea base original antes de la ronda 1 (`1 171,41 KB` JS y `181,50 KB` CSS), el paquete inicial acumula **−345,70 KB (−29,5 %)** de JS y **−24,53 KB (−13,5 %)** de CSS (`sessionView-sf6b6fVL.css`, `24,53 KB`, se descarga bajo demanda al entrar en una sesión).

### Comprobaciones y pruebas — Ronda 2
- `bash scripts/check.sh`: **OK** (`tipos`, `tests-rapidos`, `herramientas`, `circuitos`; tests de Python omitidos por no estar instalados los paquetes de reconstrucción).
- `npm test` (ejecución completa única): **628/628 OK** (48 suites, 0 fallos, `410,8 s`).
- `npm run build`: **OK** (`27,01 s`).
- `git diff --stat main`: **0 archivos tocados** de 3D, `src/paddock/`, `data/visuales/`, `data/tramos/`, `data/pilotos-aspecto.json`, `public/assets/` o `vite.config.ts`.
