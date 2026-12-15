# Plan · Mapas 3D cuidados por circuito en una PWA

> **Abandonado el 15 de diciembre de 2026. No seguir este plan.** El piloto de Monza llegó a cumplir el contrato (PRs #209 a #227), pero el resultado visual no convenció, sobre todo el bosque visto a bordo, y cada mejora pedía otra vuelta entre compilador, motor y auditoría. Se sigue por otro camino: un editor sobre el circuito procedural actual y piezas de Blender colocadas en el mapa, en [PLAN-EDITOR-CIRCUITOS.md](PLAN-EDITOR-CIRCUITOS.md). El código de este plan se queda en el repo, inactivo: sin `public/assets/circuitos/<id>/` el motor usa siempre el procedural. El motivo, lo que se conserva y lo que se descarta están en la sección 1 de ese plan. Este documento se queda solo como registro.

> Documento unificado el 14 de diciembre de 2026 a partir de la exploración inicial
> de `PLAN-MAPAS-3D.md`, la revisión visual de Monza (`docs/mapas-3d/capturas/`) y el
> rediseño técnico para estabilizar la base 3D y desbloquear la fidelidad al 100 % en
> los 31 circuitos bajo un reparto limpio entre tres modelos (**Antigravity**, **GPT**
> y **Opus**).
>
> Especificación técnica compartida: **[CONTRATO-CIRCUITOS-3D.md](CONTRATO-CIRCUITOS-3D.md)**.

---

## 1. Punto de partida y diagnóstico real

### 1.1 Lo que ya tiene el motor actual
- **Three.js 0.187** sobre Vite + TypeScript en PWA (`src/ui/map3d.ts`, 8.459 líneas; `src/ui/trackVisuals.ts`, 2.293 líneas; `src/ui/nubes3d.ts`, `src/ui/car3d.ts`, `src/ui/kit3d.ts`), más visores de inspección en `src/ui/visor3d.ts` y `poc3d/`.
- **Iluminación y shaders vivos muy avanzados**: `updateLight()` calcula elevación y color solar según hora y latitud, cuatro presets HDRI (`dia`, `tarde`, `nublado`, `noche`), nubes volumétricas 3D (`nubes3d.ts`), `GRADE_SHADER`, `FogExp2` y `NeutralToneMapping`. Los materiales usan texturas `tex-alta/*.ktx2` (1024 px), doble muestreo rotado, parches reasfaltados, trazada de goma, marcas de frenada, *marbles*, lluvia/charcos con reflejos, hierba segada, grava rastrillada y pianos con estrías.
- **Calidad adaptativa (0–3)** con GTAO, bloom, desenfoque de teleobjetivo y segunda cascada de sombras en escritorio, más HUD de telemetría en `src/ui/sessionView.ts` y `src/ui/map3d.ts`.
- **Caché PWA en dos niveles** (`public/sw.js` + `scripts/pesados.ts`): shell versionado (`muro-<versión>`) y caché persistente (`muro-pesados`, LRU de 6 circuitos o 200 MB).

### 1.2 Por qué el último 10 % (pit-lane, escapatorias, muros y gradas) se atascó
El 90 % de los circuitos está bien aproximado, pero el último 10 % falla de forma recurrente por cuatro causas estructurales en `map3d.ts`:
1. **Doble cerebro de pit-lane**: 15 circuitos usan polilíneas OSM con mezcla/suavizado y otros 16 usan una calle paralela sintética con 7 parámetros de parche en `trackVisuals.ts` (`pitEntryLead`, `pitExitExtend`, `pitBoxRange`, `pitRampIn`, etc.). Arreglar un caso rompe otro.
2. **Heurísticas en tiempo real en vez de geometría medida**: muros y escapatorias se deducen con reglas (algoritmo de círculo tangente y cintas paramétricas por `s`). En chicanas, horquillas con islas de protección o curvas paralelas el cálculo geométrico falla o deja huecos.
3. **Edición a ciegas y falta de fuente única**: ningún agente ve la superposición exacta sobre ortofoto/mapa al tocar `trackVisuals.ts`, mientras que el ensanchado visual `Wov` en vista aérea deforma proporciones y hace que la calzada pise escapatorias o muros cercanos.
4. **Monolito de 8.459 líneas**: tener tres modelos distintos tocando reglas dentro del mismo `map3d.ts` multiplica regresiones y solapes.

### 1.3 Qué revelaron de verdad las capturas de Monza y el código
Las cuatro capturas de comparación están en `docs/mapas-3d/capturas/`:
- `monza-abordo-juego.webp` y `monza-aerea-juego.webp` (juego actual: **56 fps · C3 · ×2,00 · 1,8 M triáng. · 112 llam.** a bordo, y **991 k triáng. · 123 llam.** en vista aérea).
- `monza-abordo-generada.webp` y `monza-aerea-generada.webp` (referencia de ambiente generada con Nano Banana, no de medida).

Al contrastar esas capturas con `src/ui/map3d.ts` aparecen tres hechos clave:
1. **Sesgo meteorológico en la comparativa a bordo**: la captura real corresponde a FP1 de Monza (`13:30` en `data/circuitos/monza.json`) con cielo muy cubierto (`sunTotal` cae hasta un 78 % por `1 - 0.78 * cloud` y `uOvercast` enfría/desatura), frente a una imagen generada con sol bajo de atardecer despejado. Aun así, en la captura real sí se detectan mejoras concretas: las nubes nubladas de `nubes3d.ts` muestran manchas/moteado, el cielo cubierto mata demasiada direccionalidad, y la atenuación por distancia (`detFade`) aplana demasiado pronto el contraste de grano/goma y grava.
2. **Qué canta en la vista aérea**: el aspecto «maqueta» viene sobre todo de las **gradas como bloques grises lisos**, el **terreno uniforme sin usos del suelo** (campos, caminos, prados, aparcamientos), los **árboles sueltos**, el paddock poco vestido y el **ensanchado `Wov` de la pista**.
3. **Lectura correcta del 1,8 M de triángulos**: `renderer.info.render.triangles` acumula **todas las pasadas del fotograma** (sombras + pasada principal + pasada de normales de GTAO en C2/C3). En `q >= 2`, `denseForest` multiplica los árboles ×2,35 (~1.880 árboles en Monza) y en C3 todos proyectan sombra. En vista aérea baja a 991 k porque pasa a `aerialCount` y LOD ligero. Sustituir los árboles sueltos por **masas de bosque con LOD** dentro del presupuesto debe **bajar** el coste actual respecto a ese 1,8 M.

### 1.4 Bug detectado en `public/sw.js` ↔ `src/ui/kit3d.ts` / `src/paddock/personajes.ts`
Aunque la base de `muro-pesados` y el LRU están implementados y probados en `tests/service-worker.test.ts`, existe un bug silencioso:
- `public/sw.js` (línea 209) solo enruta a `pesado()` si **`!url.search`**.
- Sin embargo, `src/ui/kit3d.ts` (línea 99) y `src/paddock/personajes.ts` (líneas 404–411) piden sus `.glb` con `?v=${e.hash}`.
- **Efecto**: todos los `.glb` de `kit/`, `paddock/` y personajes esquivan `muro-pesados`, entran en `muro-<versión>` y **se borran en cada publicación**. Hay que corregirlo en el Hito 0 antes de subir paquetes `circuitos/<id>/`.

---

## 2. Arquitectura objetivo

La solución no es poner parches nuevos al motor de cintas, sino **eliminar el doble cerebro** separando **construcción *offline* de precisión** y **motor modular ligero en tiempo real**:

### 2.1 Motor 3D modular (`src/ui/map3d/`)
Se mantiene Three.js, `src/sim/` intacto (aislamiento total de la simulación) y los sistemas que ya funcionan bien (coches, cámaras, clima, calidad adaptativa), partiendo `src/ui/map3d.ts` en módulos limpios con fronteras claras:
- `escena` / `cielo` / `iluminacion` / `postproceso`
- `materiales` (shaders vivos y KTX2 compartidos)
- `circuitoGlb` (cargador del paquete compilado + enganche de shaders + `meta.json`)
- `circuitoProcedural` (respaldo automático para cualquier circuito aún no compilado o sin red/caché)
- `coches` / `camaras` / `pitlane`

### 2.2 GLB 1:1 extendido por circuito + `meta.json`
Cada circuito compilado entrega un paquete en `public/assets/circuitos/<id>/`:
- **`circuito.glb` (Draco, ~2–5 MB)**: geometría 1:1 en metros de **calzada, pit-lane único continuo, pianos, escapatorias, muros/vallas/publicidad, gradas, edificio de boxes/torre, terreno cercano, masas de bosque y entorno**, todo recortado limpiamente sin costuras ni z-fighting, con nodos `_LOD0` (cerca/TV/a bordo) y `_LOD1` (aérea/lejana) y **0 MB de texturas fotográficas propias** (usa los materiales y KTX2 compartidos del motor).
- **Shaders vivos conservados**: `PISTA`, `PITLANE`, `BOXES_EXPLANADA` y `PIANOS` llevan `UV0 = (u_transversal, s_metros)` horneados para que el motor enganche encima la lluvia, charcos, secado por trazada, goma, *marbles*, marcas de boxes y banderas amarillas.
- **Vista aérea 1:1**: desaparece la deformación `Wov` que pisaba escapatorias y muros; la legibilidad en vista general viene de la escala de coches, etiquetas y capa táctica opcional.
- **`meta.json` compañero**: guarda cotas `y(s)`, peraltes `bank(s)`, polilínea 3D exacta del pit-lane, cajones de boxes y cámaras TV en coordenadas 3D reales para que los coches sigan exactamente el asfalto y el pit-lane del GLB sin atravesar muros ni flotar.

### 2.3 Pipeline *offline* en 2 pasos
1. **Paso 1 · Fuente vectorial editable (`data/circuitos-src/<id>.json`)**:
   - `scripts/circuitos/extrae.py` reúne datos de OSM, LiDAR (DTM/DSM), Overture y perfiles actuales.
   - `poc3d/editor.html` es un **calibrador visual ligero en navegador** sobre mapa OSM / ortofoto abierta: permite a los agentes sacar capturas de superposición 2D exactas al metro y permite a Iván arrastrar en 2 minutos cualquier pit-lane, escapatoria, muro o grada rebelde y guardar el JSON limpio.
2. **Paso 2 · Compilador reproducible Python/Blender (`scripts/circuitos/compila_glb.py`)**:
   - Lee `data/circuitos-src/<id>.json` y genera `circuito.glb` + `meta.json`.
   - Cualquier mejora estética o técnica en el compilador permite regenerar circuitos sin rehacer trabajo manual en archivos `.blend` binarios.

### 2.4 Almacenamiento en Git y PWA
- **Inicio simple directo en el repo**: los paquetes validados se guardan en `public/assets/circuitos/<id>/` bajo la caché `muro-pesados` (LRU 6 circuitos / 200 MB).
- **Regla estricta de higiene Git**: nunca se commitean GLBs de pruebas intermedias; solo entra el GLB cuando pasa la auditoría. Tope práctico de trabajo en Git: **~250–300 MB**. Si al escalar a los 31 circuitos nos acercamos al tope, se migran los binarios a **GitHub Releases** descargados en `.github/workflows/pages.yml` dentro de `dist/assets/circuitos/`, sin cambiar ni el contrato ni el cargador.

---

## 3. Datos abiertos (Fidelidad) y línea visual (Belleza)

### 3.1 Fuentes de datos verificadas para `extrae.py`
Siguiendo lo ya comprobado en `PLAN-OVERTURE-DTM.md` y `scripts/dtm.py`, acotamos qué aporta cada fuente y evitamos errores de georreferenciación:
- **Re-anclaje obligatorio al eje del juego**: `fit_inverse` en `scripts/entorno.py` deja errores afines locales de varios metros a lo largo de 5–7 km. Todo dato externo (LiDAR, OSM, ortofoto) debe **verificarse y calibrarse en `poc3d/editor.html`** relativo al trazado del juego, nunca importarse a ciegas.
- **LiDAR / DSM abierto** *(para alturas, planta/altura de gradas y edificios, masas de bosque y peraltes; en muchos portales no hay intensidad para separar grava/asfalto)*:
  - **Descarga automatizada probada** (`scripts/dtm.py`): Zandvoort (AHN PDOK), Austin / Miami / Las Vegas (USGS 3DEP), Barcelona / Madrid (IGN/CNIG PNOA), Suzuka / Fuji (GSI), Montreal (NRCan HRDEM), Spielberg (BEV), Monza / Imola / Mugello (TINITALY + LiDAR regional de Lombardía/Emilia-Romaña/Toscana) y Mónaco (IGN Francia RGE ALTI).
  - **Bloqueos conocidos que requieren descarga manual o fuente alternativa**: Silverstone (DEFRA WCS devuelve 429; portal manual 5 km), Spa (Valonia sin WCS), Nürburgring (está en **Renania-Palatinado / RLP**, fuera de NRW), Melbourne (ELVIS WAF devuelve 403) e Interlagos (GeoSampa tiene reto antibots).
  - **Sin LiDAR abierto conocido** (~12): Baréin, Yeda, Lusail, Yas Marina, Bakú, Singapur, Shanghái, Sepang, Estambul, México, Hungaroring y Portimão (comprobar portales parciales de Hungría/Portugal). Ahí mandan OSM + ortofoto abierta + calibración en `poc3d/editor.html`.
- **Ortofotos abiertas (prohibido Google, Esri y Bing)**:
  - Valonia, PNOA (`servicios.idee.es`), PDOK (`service.pdok.nl`), Austria BEV, EE. UU. NAIP/USGS, Japón GSI, Canadá `geo.ca`, ortofotos regionales italianas (Lombardía, Emilia-Romaña, Toscana). Donde no haya ortofoto abierta utilizable: OSM (o trazado limpio en editor iD de OSM) + calibración en `poc3d/editor.html`.
- **Usos del suelo y entorno (pendiente en extractor)**: `scripts/entorno.py` hoy **no** descarga usos del suelo generales (campos, prados, caminos, aparcamientos). `scripts/circuitos/extrae.py` añadirá la extracción de `landuse`/`natural`/`highway=service|track`/`amenity=parking` desde OSM / Overture para alimentar la línea visual V3.

### 3.2 Línea visual · Belleza (transversal a los 31 circuitos)
Se ataca directamente lo diagnosticado en las capturas reales de Monza sin hinchar el presupuesto de móvil:
- **V1 · Luz, nubes y atmósfera**: limpiar el moteado/artefactos de `nubes3d.ts` en cielo cubierto, evitar que el nublado mate en exceso el contraste direccional (`updateLight()`), y mantener luz rica en día despejado, nublado bonito y atardecer.
- **V2 · Materiales KTX2 y gradas legibles desde arriba**: reforzar el contraste a media distancia del grano, trazada de goma, parches y grava (`detFade` y normales), y dar a `GRADAS` contraste real de cubiertas, estructura y público visible desde la vista aérea.
- **V3 · Suelo con variedad**: usar `entorno.usosSuelo` (campos con surcos, prados segados, caminos, aparcamientos) tanto en `TERRENO_CERCANO` del GLB como en el terreno lejano del motor.
- **V4 · Masas de bosque baratas**: sustituir los ~1.880 árboles sueltos actuales por `BOSQUE_MASAS` con LOD dentro del paquete (reduciendo drásticamente triángulos en C2/C3).
- **V5 · Vida**: camiones/motorhomes en paddock, coches en aparcamientos y público en gradas mediante textura/impostores de coste mínimo.

---

## 4. Reparto entre los tres modelos

El detalle completo de carpetas, permisos y compuertas está en **[CONTRATO-CIRCUITOS-3D.md](CONTRATO-CIRCUITOS-3D.md)**:

| Modelo | Responsabilidad principal |
|---|---|
| **Antigravity** | **Lógica, arquitectura y encaje**: arreglo `sw.js` ↔ `kit3d.ts`/`personajes.ts`, `CONTRATO-CIRCUITOS-3D.md`, partición modular de `src/ui/map3d/*`, cargador `circuitoGlb` + shaders vivos + `meta.json` + vista aérea 1:1, `scripts/circuitos/extrae.py`, `scripts/circuitos/valida.ts` y calibrador web `poc3d/editor.html` |
| **GPT** | **Blender y 3D visual**: compilador `scripts/circuitos/compila_glb.py` que convierte `data/circuitos-src/<id>.json` en `circuito.glb` + `meta.json`, estética/materiales/iluminación (V1–V2, masas V4, vida V5) y exportación validada de cada circuito |
| **Opus** | **Auditoría y revisión independiente**: revisión de todos los PRs contra `main`, comprobación de capturas 2D (sobre mapa/ortofoto) y 3D en las 3 condiciones fijas, validación de ausencia de solapes en pit-lane/muros/gradas y control de presupuesto móvil |

---

## 5. Hoja de ruta en 4 hitos

### Hito 0 · Cimientos y contrato *(sin producir GLBs todavía)*
1. Corregir el bug `public/sw.js` ↔ `src/ui/kit3d.ts` / `src/paddock/personajes.ts` (`?v=<hash>`) y añadir test específico en `tests/service-worker.test.ts`.
2. Aprobar `CONTRATO-CIRCUITOS-3D.md` (revisión Opus).
3. Partir `src/ui/map3d.ts` en módulos limpios dentro de `src/ui/map3d/` sin cambiar el comportamiento visual (verificado con `visor3d.ts` y `npm test`).
4. Construir `scripts/circuitos/extrae.py`, `scripts/circuitos/valida.ts` y el calibrador web `poc3d/editor.html`.

### Hito 1 · Piloto 1: Monza de principio a fin
1. Extraer `data/circuitos-src/monza.json` y calibrar al metro en `poc3d/editor.html` (pit-lane completo, Rettifilo, Roggia, Lesmos, Ascari, Parabolica, escapatorias, muros, gradas y masas del Parco di Monza).
2. GPT implementa `scripts/circuitos/compila_glb.py` y compila `public/assets/circuitos/monza/{circuito.glb, meta.json}`.
3. Antigravity conecta `circuitoGlb` + shaders vivos + `meta.json` + vista aérea 1:1, y entra la primera oleada de mejoras estéticas V1–V4.
4. Verificación en las **3 condiciones fijas** (mediodía despejado, mediodía nublado, atardecer) comparando con `docs/mapas-3d/capturas/` y medición en móvil real (C1, C2 y C3) para confirmar ≤ 1,0–1,2 M triángulos a bordo y ≥ 55–60 fps.

### Hito 2 · Piloto 2: Urbano exigente (Mónaco o Bakú)
1. Repetir el ciclo completo sobre el caso límite más duro del calendario (muros a 0 m, edificios pegados, túnel/estrechamientos y pit-lane apretado o invertido).
2. Ajustar en `CONTRATO-CIRCUITOS-3D.md` cualquier hueco detectado antes de abrir la producción en serie.

### Hito 3 · Producción en serie (los 29 circuitos restantes)
1. Oleadas de 4–5 circuitos en orden de calendario siguiendo el ciclo fijo: *extraer → calibrar en `poc3d/editor.html` → compilar GLB → auditoría 2D/3D + presupuesto por Opus → merge*.
2. Seguimiento de peso total acumulado en Git (tope práctico ~250–300 MB; salto a GitHub Releases si hace falta).

---

## 6. Riesgos, contenciones y trabajo ya cerrado

### Riesgos principales
| Riesgo | Contención |
|---|---|
| Error de georreferenciación entre fuentes externas y el eje del juego | Re-anclaje y calibración visual obligatoria en `poc3d/editor.html` sobre mapa/ortofoto antes de compilar |
| Coches flotando o atravesando muros/pit-lane del GLB | Los coches y paradas leen `meta.json` (`cotas`, `peraltes`, `pitlane.puntos`, `cajones`) exportado directamente desde la malla compilada |
| Regresiones por múltiples agentes tocando `map3d.ts` | Partición modular previa (Hito 0), propiedad exclusiva de carpetas y compuerta obligatoria de Opus |
| Crecimiento del historial Git por recomprimir GLBs binarios | Nunca hacer commit de pruebas intermedias; solo entran GLBs auditados, y migración preparada a GitHub Releases si se acerca a 250–300 MB |
| Rendimiento móvil que empeora respecto a hoy | Presupuesto explícito en `renderer.info.render` (sustituir árboles sueltos por masas LOD; 0 MB de texturas por circuito) y medición en móvil real en Hito 1 |
| Degradación sin red o en circuitos sin GLB | Respaldo automático al motor procedural actual si falta `circuito.glb` o `meta.json` |

### Ya hecho (diciembre de 2026)
- Caché persistente `muro-pesados` y manifiesto `dist/pesados.json` en `public/sw.js`, `vite.config.ts`, `scripts/pesados.ts` y `tests/service-worker.test.ts` (queda pendiente en Hito 0 corregir el filtro `?v=` en `sw.js`).
- Capturas de referencia de Monza guardadas en `docs/mapas-3d/capturas/`.
- Diagnóstico unificado y contrato técnico redactado en `CONTRATO-CIRCUITOS-3D.md`.
