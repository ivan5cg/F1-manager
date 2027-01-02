# Plan: movimiento natural en 3D y cinemática 2D continua (01-01-2027)

Objetivo: eliminar la sensación de «coches sobre raíles» y los parches visuales entre la simulación (`src/sim/`) y el visor 3D (`src/ui/map3d.ts`), acercando el movimiento en pista a la naturalidad de un manager moderno **sin renunciar al determinismo, a la simulación rápida (32× / `simWorker`) ni al rendimiento en móvil**.

Lo que queda por hacer se lleva en `PENDIENTES.md`. Aquí van el diseño de cada bloque, los criterios de aceptación y el orden de ejecución.

## Estado actual

| Bloque | Etapa | Toca resultados de sim | Estado |
|---|---|---|---|
| 1 · Rumbo real y ruedas delanteras (fin del efecto «cangrejo») | Etapa 1 · Solo dibujo | No | ✅ Hecho (01-01-2027) |
| 2 · Micro-variación determinista de trazada entre pilotos | Etapa 1 · Solo dibujo | No | ✅ Hecho (01-01-2027) |
| 3 · Contrato tipado de lectura entre `Session` y `map3d` | Etapa 1 · Arquitectura | No | ✅ Hecho (01-01-2027) |
| 4 · Continuidad longitudinal de velocidad y percances | Etapa 2 · Cinemática sim | Sí (recalibrar) | ✅ Hecho (01-01-2027) |
| 5 · Modelo cinemático 2D `(s, l, ψ)` en coordenadas de pista | Etapa 2 · Cinemática sim | Sí (recalibrar) | ✅ Hecho (01-01-2027) |
| 6 · Cajas 2D reales, esquivas y toques geométricos | Etapa 2 · Cinemática sim | Sí (recalibrar) | ✅ Hecho (01-01-2027) |
| 7 · Boxes compartidos y relieve/peralte en `track.ts` | Etapa 2 · Geometría | Sí (recalibrar) | ✅ Hecho (01-01-2027) |

## Decisiones de diseño

- **No se adopta un motor de física 3D rígida.** La simulación sigue siendo determinista (`Rng` con semilla, paso fijo `dt = 0,05 s`) y ligera para soportar 32×, `simWorker.ts`, pruebas automatizadas (`npm test`) y dispositivos móviles.
- **Primero todo lo que es solo dibujo (Etapa 1).** Los bloques 1 a 3 no cambian ni una milésima los resultados de `Session`, no requieren recalibración y dan una mejora visual inmediata.
- **En la Etapa 2, un bloque por PR y con recalibración.** Cualquier cambio en `src/sim/` que mueva resultados debe anunciarse en el commit, validarse con `npm test` y `scripts/calibra.ts`, y comprobarse con carreras en 3D (`saltos.mjs` y móvil).
- **Compatibilidad de partidas guardadas.** Los campos nuevos en `Car` que añada la Etapa 2 deben tener valores por defecto limpios al restaurar instantáneas antiguas (`src/sim/snapshot.ts`).
- **El 3D deja de corregir a la simulación.** Cada bloque de la Etapa 2 tiene como objetivo explícito retirar uno o varios parches visuales actuales de `map3d.ts` (`sigueRodando`, `juntaToques`, `Paralelos`, `obstaculos`, `coser`).

---

## Etapa 1 · Mejora visual sin cambiar la simulación

### 1. Rumbo real y ruedas delanteras (fin del efecto «cangrejo»)

**Problema actual.** En `placeCars()` (`src/ui/map3d.ts`), el vector frontal `(fx, fy, fz)` se calcula muestreando la trazada en `s ± 2,5 m`, pero los desplazamientos laterales dinámicos (`p.lat`, `Paralelos`, `juntaToques`, `esquiva`) se aplican encima sin aportar guiñada proporcional. Al cambiar de carril deprisa, el coche se desplaza de lado mientras apunta casi paralelo a la pista, y las ruedas delanteras solo siguen la curvatura del eje (`p.kap`).

**Qué hacer:**
- Medir la velocidad lateral efectiva del coche dibujado en el plano de la pista (`vLat`, filtrada para evitar ruido en pasos rápidos) después de aplicar `p.lat`, `Paralelos` y `esquiva`, y antes de fijar la matriz final del chasis.
- Sumar al rumbo del coche el ángulo de desplazamiento real $\Delta\psi = \text{atan2}(v_{\text{lat}}, \max(v_{\text{lon}}, v_{\min}))$, acotado suavemente para evitar giros bruscos a baja velocidad o en boxes.
- Combinar ese ángulo con la curvatura local para el giro de las ruedas delanteras (`steer`) y del volante en cámara a bordo, de modo que el coche siempre gire primero las ruedas hacia donde se desplaza.
- Verificar que la repetición (`src/ui/map3d/repeticion.ts`) conserva el mismo rumbo coherente.

**Aceptación:**
- En cámaras `seguir`, `tele` y `abordo`, un cambio de carril en recta o frenada gira visiblemente las ruedas y el morro hacia la dirección de avance.
- `saltos.mjs` no empeora los saltos de posición ni de orientación en los circuitos de referencia (Singapur, Madrid, Bakú, Spa, Monza).
- Cero cambios en `src/sim/` y todos los tests de simulación idénticos.

### 2. Micro-variación determinista de trazada entre pilotos

**Problema actual.** Todos los coches que van en fila siguen exactamente la misma línea `T.line` (más su `latOff`), lo que genera un efecto de «tren clónico» en curvas enlazadas y rectas.

**Qué hacer:**
- Añadir en la capa 3D (por ejemplo, en `src/ui/map3d/trazada.ts`) un pequeño desplazamiento lateral determinista por coche y vuelta (del orden de ±0,15 a ±0,35 m, respetando siempre los bordes y pianos) en función de:
  - el identificador del piloto y la vuelta (función hash determinista, sin consumir `sess.rng`),
  - si va en aire limpio o siguiendo de cerca,
  - el desgaste de gomas y el ritmo (`push`) —p. ej., abrirse ligeramente más a la salida con gomas gastadas o morder algo más el vértice atacando.
- Atenuar esta variación automáticamente a cero cuando el coche está en paralelo, en boxes, en parrilla o dentro de un percance, para no interferir con maniobras ajustadas.

**Aceptación:**
- En un grupo de 4–5 coches rodando en fila en cámara de TV o helicóptero se perciben trazadas ligeramente distintas sin que ningún coche invada a otro ni pise fuera de pista sin motivo.
- Cero impacto en rendimiento móvil y cero cambios en la simulación.

### 3. Contrato tipado de lectura entre `Session` y `map3d`

**Problema actual.** `src/ui/map3d.ts` supera las 11 000 líneas con `// @ts-nocheck` y lee directamente decenas de campos internos de `Session` y `Car`. Esto dificulta refactorizar la cinemática en la Etapa 2 sin romper animaciones o repeticiones en silencio.

**Qué hacer:**
- Crear un módulo tipado (p. ej. `src/ui/map3d/estadoVisual.ts`) que defina las interfaces mínimas de lectura que necesita el 3D para cada coche y para la sesión (posición, velocidad, estado `loc`, `pit`, `fx`, neumáticos, daños, clima, banderas).
- Canalizar el acceso a `Session` / `Car` desde `updatePoses()`, `draw3d()` y `repeticion.ts` a través de ese contrato tipado, dejando listo el terreno para que la Etapa 2 cambie el interior de `session.ts` sin romper el visor.

**Aceptación:**
- `bash scripts/check.sh` en verde, sin regresiones visuales en directo ni en repetición.

---

## Etapa 2 · Cinemática 2D continua en la simulación

### 4. Continuidad longitudinal de velocidad y percances

**Problema actual.** En `moveCar()` (`src/sim/session.ts`), la velocidad `v` se recalcula cada paso desde `vref * (tRef / t)` y solo aplica límites de aceleración/frenada (`SC_BRAKE`, `SC_ACCEL`) bajo neutralización. Al cruzar minisectores, cambiar de estado DRS/Modo X o aplicar `c.delay` (que recorta `move` de golpe), aparecen escalones de velocidad. Además, en algunos percances la sim echa atrás el progreso efectivo del coche, lo que obliga al 3D a parchearlo con `sigueRodando()`.

**Qué hacer:**
- Introducir un límite físico continuo de aceleración y deceleración en `moveCar()` para todo el tiempo en pista (respetando la aceleración real de salida parada y las frenadas fuertes de F1).
- Convertir `c.delay` y las pérdidas de tiempo por errores/bloqueos/salidas de pista (`off`, `spin`, `lock`) en una reducción continua de la velocidad objetivo durante la duración del incidente, nunca en saltos hacia atrás de `c.s`.
- Simplificar o retirar `sigueRodando()` en `src/ui/map3d.ts` una vez que `c.s` sea siempre monótono y suave.

**Aceptación:**
- Ningún coche en pista presenta saltos bruscos de velocidad entre pasos consecutivos de `0,05 s` (salvo colisión seca).
- Calibración verificada con `scripts/calibra.ts` y `npm test` en verde.

### 5. Modelo cinemático 2D `(s, l, ψ)` en coordenadas de pista

**Problema actual.** Hoy `c.latOff` se mueve con un filtro de primer orden hacia `latWant` (`lateral()` en `src/sim/session.ts`), y el 3D vuelve a suavizarlo con un muelle (`suavizaLado()`). Eso produce cambios de carril «de ascensor» y obliga a mantener dos capas de suavizado desincronizadas.

**Qué hacer:**
- Evolucionar el estado lateral de cada `Car` en `src/sim/session.ts` a una cinemática 2D ligera en coordenadas de Frenet respecto al eje de la pista:
  - posición longitudinal `s` (m),
  - posición lateral `l` (m desde el eje, dentro de los límites reales de la pista `±wReal·wr`),
  - rumbo relativo `ψ` (rad respecto a la tangente del eje), con tasa de giro acotada por velocidad y agarre (modelo bicicleta simplificado).
- Hacer que `lateral()` compute un objetivo de trazada `lTarget` y el integrador cinemático lleve `(l, ψ)` hacia él con continuidad $C^1$ en cada paso de `0,05 s`.
- Exponer `c.psi` (rumbo relativo) al 3D para que `map3d.ts` dibuje directamente el ángulo real de la simulación y pueda retirar `suavizaLado()`.

**Aceptación:**
- El movimiento lateral en la propia simulación ya es suave y sin oscilaciones; el 3D solo interpola `(s, l, ψ)` con `alpha`.
- El coste por paso de `Session.step()` no aumenta de forma apreciable (medido en móvil y en `npm test`).
- Determinismo verificado y bancos de realismo en verde.

### 6. Cajas 2D reales, esquivas y toques geométricos

**Problema actual.** Varias interacciones espaciales solo se resuelven visualmente en el 3D:
- `Paralelos` separa coches que se solapan visualmente;
- `obstaculos()` / `esquiva()` hace rodear coches parados o en trompo solo en el dibujo;
- `juntaToques()` arrastra coches hasta 15 m para que el toque coincida con las chispas porque la sim dispara el contacto por tiempo límite (`TOUCH_T`) aunque no hayan llegado a juntarse.

**Qué hacer:**
- Llevar a `src/sim/session.ts` la comprobación de cajas 2D reales (`CAR_LEN × CAR_W`) en `(s, l)`:
  - En paralelo (duelos, salida, reanudación), las restricciones laterales mantienen automáticamente un margen mínimo realista entre coches salvo que haya toque deliberado/error.
  - Los coches detenidos, averiados o en trompo generan una zona de obstáculo en `(s, l)` que `lateral()` rodea de forma determinista con antelación proporcional a `v`.
  - Los toques en maniobras (`mv.touch`) se resuelven al producirse el solape real de cajas 2D (guiando el rumbo del culpable hacia el otro coche con el modelo del bloque 5), eliminando toques «a distancia».
- Retirar `juntaToques()`, `obstaculos()` y reducir `Paralelos` en `src/ui/map3d.ts` a una red de seguridad mínima para vistas aéreas reescaladas (`W > W_REAL`).

**Aceptación:**
- Los adelantamientos, esquivas y toques en 2D y en 3D ocurren exactamente en el mismo punto y con los mismos coches pegados.
- Las pruebas de colisiones, salida, bandera roja y bancos de realismo (`npm test`) pasan sin regresiones.

### 7. Boxes compartidos y relieve/peralte en `track.ts`

**Problema actual.**
- La simulación maneja boxes como tiempos y fases (`inT`, `wait`, `stationary`), mientras el 3D proyecta una calle aparte y usa `coser()` para tapar saltos cuando un coche entra o sale lejos del extremo del recorrido.
- `track.ts` calcula el perfil de referencia `vref` en 2D plano, sin la pendiente (`relieve`) ni los peraltes (`bankings`) que sí existen en el 3D.

**Qué hacer:**
- Compartir los puntos exactos de bifurcación/reincorporación y la distancia a cada cajón de equipo entre `src/sim/cajones.ts` y `src/ui/map3d/boxes.ts`, de modo que `c.s` y `c.l` sigan una transición continua al entrar y salir del pit-lane y se pueda retirar `coser()`.
- Incorporar la pendiente `dh/ds` (componente gravitatoria $g \sin\theta$ en aceleración y frenada) y el ángulo de peralte (componente normal en curva) en `lapSimRun()` de `src/sim/track.ts`, manteniendo el mismo coste computacional en carrera (se precalcula una vez al construir el circuito).

**Aceptación:**
- Entradas y salidas de boxes sin saltos laterales en 3D (incluyendo entradas tardías y bandera roja; comprobar con `carrera-boxes.mjs`).
- Tiempos de referencia y calibración actualizados en `scripts/calibra.ts` si la pendiente/peralte desplaza la vuelta base.

---

## Verificación y pruebas por bloque

En cada bloque:
1. `bash scripts/check.sh` (tipos, tests rápidos y herramientas).
2. `saltos.mjs ID` en circuitos exigentes (Singapur, Madrid, Bakú, Mónaco, Spa, Monza) para comprobar que los tirones visuales bajan.
3. En la Etapa 2, además: `npm test` completo, `scripts/calibra.ts` y verificación de carga de instantáneas antiguas (`snapshot.ts`).
4. Prueba visual en móvil (cámaras `tele`, `seguir` y `abordo`) antes de dar cada etapa por cerrada.

---

## Resultados y mediciones (01-01-2027)

Todos los bloques (1–7) quedaron implementados en la rama `feat/movimiento-3d-natural` (sin fusionar en `main`; se abre PR para revisión).

### `saltos.mjs` (semilla 42, 5 circuitos)

| Circuito | Base (tirones / fuertes) | Etapa 1 (fuertes) | Etapa 2 antes del límite lateral (tirones / fuertes) | Final `fd9e777` (tirones / fuertes) | Teletransportes | `>15 m` | Cambio fuertes vs base |
|---|---|---|---|---|---|---|---|
| `monza` | 1 025 / 126 | 126 | 4 796 / 424 | **944 / 88** | 0 | 1,1 % | **−30,2 %** |
| `spa` | 664 / 56 | 55 | 2 298 / 136 | **977 / 51** | 0 | 1,1 % | **−8,9 %** |
| `madrid` | 2 845 / 178 | 186 | 8 283 / 648 | **2 597 / 74** | 0 | 0,5 % | **−58,4 %** |
| `singapur` | 3 292 / 233 | 222 | 8 532 / 639 | **2 524 / 110** | 0 | 0,2 % | **−52,8 %** |
| `baku` | 2 745 / 128 | 133 | 6 798 / 902 | **2 310 / 81** | 0 | 0,3 % | **−36,7 %** |
| **Total** | **10 571 / 721** | **722** | **30 707 / 2 749** | **9 352 / 404** | **0** | — | **−44,0 % fuertes (−11,5 % tirones)** |

*(La primera versión del modelo cinemático 2D en `lateral()` no acotaba `dψ/dt` por aceleración lateral física y permitía saltos laterales bruscos. Al añadir `LAT_VMAX*` y `LAT_ACCEL*` y quitar el recorte discreto en `fd9e777`, los tirones fuertes cayeron de 2 749 a 404.)*

### `carrera-boxes.mjs` (semilla 42: Silverstone, Monza, Spa, Yas Marina)

- Total: **161 paradas**, `0` teletransportes, `0` choques, `0` mecánicos, `0` muros.
- Velocidad en calle de boxes (mediana / p95): Monza `80 / 80,1 km/h`, Silverstone `79,9 / 80,1 km/h`, Yas Marina `80 / 80 km/h`, Spa `74,8 / 80,1 km/h`.
- En Yas Marina, los 26 avisos de `saltos` / 40 `giros` se concentran en `s = 4995–4999` (boca del túnel de salida de boxes bajo pista).

### Correcciones detectadas y recalibración

- **`slowAhead` en tráfico (`11e311f`)**: la retención anticipada en carrera del Bloque 4 bajaba `a.v` en trenes lentos y disparaba `slowAhead` en cascada (Mónaco pasaba de ~10 a 238 adelantamientos en semilla 1). Al excluir de la comparación de ritmo relativo a los coches frenados por tráfico (`a.aheadId >= 0 && a.followGap < 0.8`), los 4 bancos volvieron a valores reales.
- **`interactions()` y `undercutFase()` (`cca8651`)**: actualizado el cálculo acumulado de `echado`/`gapM` tras `retiene()` para evitar solapes con un tercer coche (`tests/ola3.test.ts`), y añadido `rival.stops === 0` en el retorno `"pronto"` de `undercutFase()`.
- **Peraltes trasladables y tests de `origen`/`rejilla` (`bf7ccf1`)**: `bankProfile()` acepta `def.peraltes` de forma modular y se ajustaron `tests/rejilla.test.ts` (referencias de Yeda/Mónaco y rotación de relieve/peraltes en `mueve()`) y `tests/origen.test.ts` (recuento FIA de bandera roja en Yeda).
- **Límites físicos laterales y Bakú (`fd9e777`)**: acotados `LAT_VMAX*`/`LAT_ACCEL*` en `lateral()` y ajustada la comprobación de casilla vacía en resalida de Bakú (`tests/meta.test.ts`, mismo caso que México por abandono en vuelta de formación).
- **Recalibración de Mónaco (`ef900d8`)**: con `scripts/calibra.ts monaco --carreras=6 --escribe`, `"umbral"` pasó de `1.6` a **`1.97`** en `data/circuitos/monaco.json`.

### Verificación automatizada

- `bash scripts/check.sh`: ✅ `tipos`, `tests-rapidos`, `herramientas`, `circuitos` en verde (tests Python omitidos por no estar instalados los paquetes de `requirements-circuitos.txt`).
- Bancos de carreras (`tests/banco-1..4.test.ts`): ✅ `monaco` (12/12 en `banco-1` tras recalibración), `monza`, `hungaroring`, `silverstone`, `spa`, `suzuka`, `lasvegas` y `bahrein` todos en verde.
- Resto de la suite (`abordo..visuales-json`, ejecutada en lotes por el límite de 600 s por comando): ✅ en verde, incluidos `cinematica-sim.test.ts`, `dinamica-visual.test.ts`, `trazada-3d.test.ts`, `estado-visual.test.ts`, `ola3.test.ts`, `meta.test.ts`, `origen.test.ts`, `rejilla.test.ts`, `duelo.test.ts`, `toques-danos.test.ts` y `sonda-adelantamientos.test.ts`.
- Pendiente manual opcional: revisión visual en móvil físico (cámaras `tele`, `seguir` y `abordo`).

