# Plan de optimización · Motor, bucle de UI, persistencia y arranque

> **Estado:** En curso (rama `mejora/optimizacion-motor-y-ui`, sin fusionar en `main`).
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
- [ ] `src/sim/tyres.ts`:
  - [ ] Sustituir `Math.pow(x, 2)` por `x * x` en `axleGrip()` y `wearGrip()`.
  - [ ] Camino rápido en `waterGrip()` para `water <= 0`.
  - [ ] Evitar `DRY.includes(c)` en `baseWear()`.
  - [ ] Aceptar `sqrtRough?` y `pushPow?` opcionales en `TyreEnv` y evitar `waterWear()` cuando es seco y slick en `updateSet()`.
- [ ] `src/sim/session.ts` y `src/sim/snapshot.ts`:
  - [ ] Precalcular constantes por sesión (`_isRace`, `_isY2027`, `_maxOvertake`, `_partsTotalS`, `_partsPrefixS`) y añadir todos los campos caché nuevos a `SKIP_SESS` en `snapshot.ts`.
  - [ ] Precalcular tablas paralelas por `car.id` (`_carPower`, `_carEnergy`, `_carFuelLap`, `_carRough`, `_carSqrtRough`, `_carErsEff`) y `PUSH_POW`.
  - [ ] Cachear `qualiEvo()` cuando no recibe argumento explícito.
  - [ ] Cachear `rainOnTrack()` y `maxRainOnTrack()` en `updateWater()` / `_syncRain()`.
  - [ ] Eliminar asignaciones y *closures* en `setupAt` / `msTime` / `moveCar` (`_setupAtInto`, `_msTimeInto`, reutilizar `_msTrim`, escalares de fase de tanda, inlinear `neutral` y `relE`, reutilizar `pi`/`msIndex`).
  - [ ] Eliminar *closures* y asignaciones en `step()`, `interactions(dt)` y `lateral(dt)` (`_onPos`, cachear `k`/`kq` de `Math.exp`, fusionar bucles de inicialización).
  - [ ] Fast-path `if (dl === 0) return 1` en `wake()`.
  - [ ] Aligerar `weatherOut()` y `carOut()` en `snapshot.ts`.
- [ ] `src/sim/track.ts`:
  - [ ] Inlinear `mu()` y `latUse()` en `lapSim()`.
  - [ ] Extraer versión interna reutilizable con búferes scratch para `buildTrack()` (sin reservar `Float64Array` ni `ax`/`ay` en las ~42 pasadas de bisección y sensibilidad).

### Fase 2 · Bucle UI en directo, HUD, mapa 2D, audio y pantalla de inicio
- [ ] `src/ui/sessionView.ts`:
  - [ ] Cachear referencias DOM (`sessEl`, `wxEl`, `hudialEl`, `flyovEl`, `gaplineCv`) y medidas (`gaplineW`, `sessH`) en `sizeMap()` / `ResizeObserver`.
  - [ ] Calcular `sess.intervals()` una sola vez por tick de UI y compartirlo entre `updateGhosts()`, `renderTower()` y `drawStrip("gapline")`.
  - [ ] Sacar `drawStrip("gapline")` y `renderFly()` del bucle de 60 FPS (HUD de UI a 4 Hz; `renderFly` en libres/clasi a ~10 Hz).
  - [ ] Cachear nodos SVG y memoizar valores en `renderDial()` y `updateObMini()`.
  - [ ] Pasar `$("#wx").innerHTML` por `setHtml(wxEl, ...)`.
  - [ ] En `animateTower()`, comparar clave estructural de filas/saltos/cortes antes de medir `offsetLeft`/`offsetTop` y forzar `offsetHeight`.
  - [ ] Cachear la capa estática del trazado en un `<canvas>` offscreen en `drawMap()` (invalidando solo al cambiar vista, tamaño, noche, `aidShort`, agua o colores de sector).
  - [ ] Consultar `audio.needsFrame(now, running)` en `soundFrame()` antes de pedir `m3.audioView(now)`, calcular distancias en 2D o leer `sess.rainOnTrack()`.
  - [ ] Programar el autoguardado periódico con `requestIdleCallback` (cada 30 s, manteniendo el guardado síncrono inmediato en `visibilitychange`, `pagehide` y `exitSession`).
- [ ] `src/ui/audio.ts`:
  - [ ] Añadir `needsFrame(now, running)`.
  - [ ] Construir perezosamente los nodos inmersivos de cámara a bordo (`aero`, `kerb`, `gravel`, `echo`) la primera vez que se necesiten.
- [ ] `src/ui/attract.ts`:
  - [ ] Cachear `minx/maxx/miny/maxy` del circuito al construirlo y dibujar el trazado estático en un `<canvas>` offscreen.
- [ ] `src/ui/common.ts`, `src/ui/finTemporada.ts`, `src/ui/reunion.ts`, `src/ui/fabrica.ts`:
  - [ ] Cachear el resultado de `hayWebGL2()` en `common.ts`, liberar el contexto de prueba con `WEBGL_lose_context` y eliminar las copias duplicadas locales.

### Fase 3 · Persistencia y preferencias (`src/ui/store.ts`)
- [ ] Cachear el resultado parseado de `loadPrefs()` indexado por la cadena `raw` de `localStorage` y `saveData`, devolviendo copia segura para evitar mutaciones accidentales.

### Fase 4 · Carga diferida del arranque (code splitting no-3D)
- [ ] Extraer `yearOf` y `ajustaCalendario2027` a `src/ui/temporadaMeta.ts` (re-exportándolos desde `nextSeason.ts` para compatibilidad).
- [ ] Cargar dinámicamente en `src/ui/main.ts`: `teamBuilder.ts`, `simulate.ts`, `podium.ts`, `summary.ts`, `prensa.ts`, `vestuario.ts` y `nextSeason.ts` donde proceda.
- [ ] Cargar dinámicamente `attract.ts` en `src/ui/hubs.ts` (dentro del `setTimeout` de `startScreen()`).
- [ ] Actualizar las importaciones de `yearOf` en los módulos ligeros de `src/ui/` y `src/ui/salas/`.

---

## Criterios de verificación

- [ ] Determinismo **bit a bit idéntico** en los 5 escenarios del benchmark (SHA-256, `steps`, `rAvg` y `rMax`).
- [ ] `bash scripts/check.sh` en verde.
- [ ] `npm test` (suite completa con bancos de carreras) en verde.
- [ ] `npm run build` en verde y comparación real del payload inicial en `dist/index.html`.
- [ ] `git diff --stat main` confirma que no se tocó ningún archivo 3D ni `src/paddock/` ni `data/tramos/` ni `data/visuales/`.

---

## Aparcado para más adelante (fuera de esta PR)

1. **Carga diferida de la geometría de los 31 circuitos (`puntos` y `ancho`):** en `data/circuitos/*.json`, la geometría suma ~366 KB de los 491 KB totales (los metadatos rondan ~101 KB). Separar metadatos ligeros y cargar geometría bajo demanda con `import()` dinámico se deja aparcado hasta que termine el trabajo paralelo en 3D, porque `src/paddock/escena.ts`, `src/ui/visor3d.ts` y `src/ui/editor/*` acceden de forma síncrona a `CIRCUITS`.
2. **Clave duplicada en `data/pilotos-aspecto.json`:** `"Rafael Câmara"` aparece en la línea 4 y en la línea 60 (el aviso sale en `esbuild`/JSON). No se toca aquí porque pertenece a la zona de `paddock`/personajes.

---

## Resultados (Después de optimizar)

*(Se rellenará al completar las fases y verificar.)*
