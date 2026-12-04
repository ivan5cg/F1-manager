# Auditoría Visual y Técnica 3D — 24 Circuitos + Motor PWA (`q = 3`)

> Documento de traspaso generado tras auditoría en **VIVO** (cámaras `heli` y `abordo`, calidad `q = 3`) sobre los 24 circuitos y análisis técnico del motor 3D/PWA, sin modificar archivos del repositorio.

**Estado: ✅ Hecho.** Los hallazgos de esta auditoría están resueltos. Lo que queda del 3D está en `PLAN-BLENDER.md`.

---

## 1. Resumen Ejecutivo: Prioridades de Corrección

### Bugs Críticos (arreglar primero)
1. **`austin` — Franja verde de terreno atravesando la recta de meta (`abordo`)**: `G = 128` (`src/ui/map3d.ts:3230-3238`) interpola linealmente en la zona cóncava antes de T1 y sobresale por encima de `cap - 1.35` (`map3d.ts:3226`).
   - **Fix**: Aumentar resolución de `tg` cerca de la pista o aplicar mayor recorte vertical en `terr(x, z, rc)` (`map3d.ts:3205-3227`) en curvaturas cóncavas.
2. **`interlagos` — Árbol plantado encima del pit-lane (`heli`)**: `nearPts` (`map3d.ts:4246-4248`) solo comprueba distancia al eje principal y `pitMarginS(sm)` (`map3d.ts:4212-4215`) solo excluye `sg === PS` en el tramo recto.
   - **Fix**: Comprobar distancia real a `pitPts` al colocar vegetación en `nearPts`.
3. **`hungaroring` — Z-fighting negro longitudinal en asfalto (`heli`)**: Línea dentada sobre el lado derecho de la pista.
   - **Fix**: Ajustar `polygonOffset` / altura relativa de líneas/bordes en `ribbonMat` (`map3d.ts:1390`).
4. **`monaco` — Edificios invadiendo el agua del puerto**: Edificios `mediterraneo` spawnean dentro de la dársena junto a los yates.
   - **Fix**: Filtrar spawns de edificios en `map3d.ts` comprobando la máscara de agua (`water > 0`) de `public/assets/env-tracks/monaco.json`.
5. **`shanghai` — Cruce en X de `catchfence` e intersección con pórtico (`heli`)**: En la horquilla, las vallas de tramos paralelos se cruzan sobre el césped e intersecan un pórtico.
   - **Fix**: Recortar/fusionar `catchfence` entre tramos adyacentes a `< 25 m` y evitar pórticos en ápices de alta curvatura.
6. **`singapur` — Cámara `heli` ocluida por azoteas**: `H = 120..170 m` (`map3d.ts:6188-6196`) queda tapada por bloques urbanos.
   - **Fix**: Elevar `H` (`180–220 m`) o evitar oclusión por altura de edificios cuando `T.street` es `true`.
7. **`spa` — Gotas de lluvia gigantes en `heli`**: `"heli"` está incluida en `TV_CAMS` (`map3d.ts:5623, 6928`), activando `LENS_MAT` a 150 m de altura.
   - **Fix**: Excluir `"heli"` de `LENS_MAT`.
8. **`lasvegas` — Rótulos espejados en edificios (`DHL` → `JHD`, `SALESFORCE` al revés)**: UVs horizontales invertidas en `ciudad/neones_*` y paneles negros sin textura.
   - **Fix**: Corregir el mapeo UV horizontal de los carteles en `neones_*`.

---

## 2. Motor 3D y Presupuesto PWA Móvil (`q = 3`)

### Estado actual verificado
- **Renderer**: `THREE.WebGLRenderer` con `NeutralToneMapping` (`exposure = 0.94`), `PCFShadowMap`, `FogExp2`. `Q_PR = [1, 1.5, 2, 2]`, `Q_SHADOW = [1024, 1024, 2048, 4096]` (`src/ui/map3d.ts:541-588, 5409-5461`).
- **Shaders de pista**: `ribbonMat` (`map3d.ts:1017-1408`, `RMODE 0..9`) con doble muestreo rotado 37° + macrovariación en asfalto, goma y charcos (`uLamps[16]`, `uTails[6]`).
- **Decorado batched**: `propBuilder` (`map3d.ts:2257-2810`) fusiona gradas, boxes, vallas y publicidad en chunks de `400 m` con 3 LODs y culling (`~85–129` draw calls).
- **Post-procesado**: `post.rt` (`HalfFloatType`, `samples: 4`, `DepthTexture(FloatType)`) → `GTAOPass` (`0.5×`, `12` muestras) → `DOF_SHADER` (`16` muestras, `tele`) → `UnrealBloomPass` → `OutputPass` → `GRADE_SHADER` (`uSpeedBlur`).
- **Texturas**: El juego principal usa `public/assets/tex/*.webp` (`1.76 MB`, subidas como RGBA8 sin comprimir ~28 MB VRAM), mientras `public/assets/tex-alta/*.ktx2` (`6.68 MB`) solo se activa en `banco.html` (`setTexAlta(true)`).

### Cuellos de botella y mejoras recomendadas (por impacto/coste)
1. **[Alto impacto / Bajo coste] Activar `tex-alta/*.ktx2` en el juego principal**: Usar `KTX2Loader` (`map3d.ts:843-865`) cuando la GPU soporte ASTC/ETC2/BC7 (fallback a `.webp` solo si `RGBAFormat`). Reduce ~4× la VRAM de detalle.
2. **[Alto impacto / Bajo coste] Ajustar sombras y MSAA en móvil (`q = 3`)**: Limitar `Q_SHADOW[3]` a `2048` en `!isDesktop` (en lugar de `4096×4096`), bajar `post.rt` a `samples: 2` (o `0` si `pr >= 1.5`) y `GTAOPass` a `samples: 8` (`map3d.ts:5358-5363`).
3. **[Alto impacto / Coste medio] Culling espacial en vegetación y ciudad**: `treeMeshes`, `city`, `siluetas`, `tejados`, `cars`, `terrain` y `water` tienen `frustumCulled = false`. Dividir `treeMeshes` y `city` en 4–8 cuadrantes con `boundingSphere` y `frustumCulled = true`. Además, añadir LOD más ligero para palmeras en `BIOMES.tropical` (actualmente `interlagos` alcanza `7.53M–7.82M` tris, `melbourne` `6.68M–7.22M` y `miami` `6.39M–7.02M`, frente a `1.15M–2.60M` del resto).
4. **[Medio impacto / Bajo coste] Escalar `CanvasTexture` en móvil**: `liveryTexture` (`src/ui/car3d.ts:285`, `2048×2048`) a `1024×1024` y `signCanvas` (`map3d.ts:980`, `2048×1024`) a `1024×512` en `!isDesktop || q <= 2` (~27 MB menos de VRAM).
5. **[Medio impacto / Coste medio] Acotar `water`**: Reducir `PlaneGeometry(E*7, E*7)` (`map3d.ts:3327`) al bounding box real con agua en `T.env` para evitar `discard` masivo por fragmento.

---

## 3. Problemas Transversales en Múltiples Circuitos

1. **Líneas blancas laterales discontinuas/rotas en recta** (`lusail`, `melbourne`, `mexico`, `yasmarina`, `sepang`): causado por `jitt`/`lineWear` en `ribbonMat` (`map3d.ts:1165-1185`) y/o `polygonOffset`. **Fix**: suavizar `jitt`/`lineWear` en rectas y asegurar offset limpio.
2. **Costura dura arcén–terreno y repetición en cuadrícula del césped** (`sepang`, `silverstone`, `madrid`, `lusail`, `mexico`, `spielberg`, `zandvoort`): borde recto cortante del arcén verde sobre el terreno y patrón repetitivo de `detailTex` en `heli`. **Fix**: difuminado en borde exterior del arcén + doble muestreo rotado en terreno.
3. **Horarios nocturnos/crepusculares renderizados a pleno sol** (`bahrein`, `yasmarina`): ambos cuentan con torres de focos (`floodlights: true` / `D 18:00`) pero se renderizan de día.
4. **Pantallas gigantes apagadas, retrovisores planos y vomitorios negros** (`monaco`, `monza`, `shanghai`, `suzuka`): activar contenido en pantallas, mejorar RT/shader de retrovisores en `abordo` y suavizar contraste de túneles de acceso en gradas.
5. **Grava demasiado lisa en `heli`** (`monza`, `silverstone`, `austin`): aumentar variación macro/surcos en `RMODE == 4` a media distancia.

---

## 4. Ficha Detallada por Circuito (24/24)

| Circuito | Draw calls / Tris (`q=3`) | Estado visual (`heli` y `abordo`) | Qué mejorar y cómo |
|---|---|---|---|
| **austin** | `90–113` / `1.91M–2.35M` | Muy reconocible (escapatorias tricolores, subida T1 `0→31.3 m`, `anfiteatro_cota`). **Glitch**: franja verde de terreno cruza la recta de meta en `abordo`. | Corregir interpolación/recorte en `terr()` (`map3d.ts:3205-3238`) en zonas cóncavas; más rugosidad de asfalto. |
| **bahrein** | `101–114` / `1.62M–2.09M` | Arena, pianos naranja/blanco, escapatoria azul, torres de focos. **Glitches**: luz diurna pese a `D 18:00`; esquina poligonal brusca grava/asfalto pintado. | Activar luz crepuscular/nocturna con focos encendidos; suavizar polígono grava/escapatoria. |
| **baku** | `101–129` / `1.15M–1.61M` | Gran cañón urbano en `abordo`. **Glitches**: páramo gris vacío fuera de muros en `heli`; torres con remate simétrico repetido. | Poblar manzanas/aceras/arboleda detrás de muros para `heli`; variar rotación/remates de torres. |
| **barcelona** | `90–108` / `1.78M–2.38M` | Pianos rojo/blanco y pinos en `abordo`; `heli` algo desnudo. **Glitch**: cuña gris-blanca anómala y astilla de grava al fin del piano izquierdo. | Revisar remate `T.rO` al terminar pianos; añadir arboleda en `nearPts` y gradas en curvas rápidas. |
| **hungaroring** | `93–108` / `1.80M–2.36M` | Colinas boscosas y gradas muy buenas. **Glitches**: z-fighting negro en asfalto (`heli`); punta triangular en runoff; `landmarks.ts:89` vacío. | Ajustar `polygonOffset` en `ribbonMat` (`map3d.ts:1390`), suavizar fin de `runoff` y añadir torre de control. |
| **interlagos** | `99–106` / `7.53M–7.82M` ⚠️ | Muy reconocible (pianos verde/amarillo, desnivel `0→42.5 m`, lluvia, pantalla activa). **Glitches**: árbol encima del pit-lane (`heli`); 7.82M tris; `landmarks.ts:112` vacío. | Excluir `pitPts` en `nearPts` (`map3d.ts:4246`), LOD/presupuesto en `tropical`, añadir skyline São Paulo. |
| **lasvegas** | `95–120` / `1.79M–2.41M` | Noche y neones muy buenos en `abordo`. **Glitches**: rótulos espejados (`JHD`, `ECROF SELAS`); paneles negros; suelo marrón en `heli`. | Corregir UV horizontal en `ciudad/neones_*` y usar pavimento urbano oscuro entre bloques. |
| **lusail** | `85–115` / `1.62M–2.26M` | Cielo crepuscular en `abordo`; desierto plano en `heli`. **Glitches**: líneas blancas rotas en recta; remate escalonado en pit-entry; costura arcén; `landmarks.ts:117` vacío. | Estabilizar `whiteLine` (`map3d.ts:1165-1185`), limpiar unión pit-entry y añadir landmark. |
| **madrid** | `88–98` / `1.76M–2.30M` | Peraltes (`bankings`), relieve (`0→31.6 m`) y escapatoria roja muy logrados. **Glitches**: dos bandas oscuras `patchSeam` en asfalto (`heli`); costura arcén; astilla en borde. | Atenuar `patchSeam` (`map3d.ts:1061`) y difuminar borde arcén–terreno `seco`. |
| **melbourne** | `87–113` / `6.68M–7.22M` ⚠️ | Boxes y palmeras buenos en `abordo`, pero falta lago Albert Park y `landmarks.ts:58` vacío. **Glitches**: líneas blancas rotas en recta; 7.22M tris. | Corregir `whiteLine`, añadir lago/skyline y optimizar `treeMeshes` de `tropical`. |
| **mexico** | `96–108` / `1.97M–2.48M` | Recta rápida, puente y tribuna rojo/naranja sólidos. **Glitches**: líneas blancas discontinuas; remate anguloso fin muro pit-lane; costura arcén. | Corregir `whiteLine`, biselar fin de muro pit-lane y asegurar encuadre de `foro_sol`. |
| **miami** | `87–118` / `6.39M–7.02M` ⚠️ | Escapatorias turquesa, líneas naranjas y `hard_rock_stadium` muy reconocibles. **Glitches**: cartel `50` m dentro de la escapatoria pintada (`heli`); 7.02M tris. | Colocar carteles fuera de la escapatoria pintada (junto al muro) y optimizar `tropical`. |
| **monaco** | — | Estrechez fiel, puerto con yates, `casino_montecarlo`. **Glitches**: edificios en el agua del puerto; talud beige liso; pantalla apagada; retrovisores planos. | Filtrar edificios por `water > 0` en `env-tracks/monaco.json`, texturizar talud, activar pantalla y retrovisores. |
| **montreal** | — | Isla Notre-Dame y recta arbolada fieles. **Glitches**: cuadrados azules sueltos en césped infield; costa dentada; `biosfera` esfera opaca gris. | Limpiar/suavizar máscara de agua en `env-tracks/montreal.json` y dar malla geodésica a `biosfera`. |
| **monza** | — | Recta principal, boxes, tribuna azul y Parco di Monza fieles. **Glitches**: garajes muy oscuros, pantalla apagada, grava lisa, ligera costura de sombra. | Más detalle/luz en cristaleras de boxes, activar pantalla y mayor grano en grava (`RMODE == 4`). |
| **sepang** | — | Pista ancha fiel y pasarela `ARAMCO` icónica. **Glitches**: cortes periódicos en líneas blancas de borde; césped en cuadrícula en `heli`. | Ajustar `y`/`polygonOffset` de líneas en `RMODE == 1` y doble muestreo rotado en terreno. |
| **shanghai** | — | Horquilla con grava y gran tribuna con público. **Glitches**: cruce en X de `catchfence` sobre césped e intersección con pórtico en vértice; vomitorios negros. | Recortar `catchfence` en tramos paralelos `< 25 m`, evitar pórticos en ápices cerrados, suavizar vomitorios. |
| **silverstone** | — | Curvas rápidas y bosque inglés fluidos en `abordo`. **Glitches**: grava lisa y cuadrícula en césped (`heli`); bordes alpha duros en hojas cercanas. | Doble muestreo en terreno, más grano en grava y suavizado de `alphaTest`/mipmaps en follaje. |
| **singapur** | `105–117` / `2.92M–3.38M` | Buena noche urbana en `abordo`. **Glitches**: cámara `heli` ocluida por azoteas grises; bloques repetitivos sin referencia de bahía en sector. | Elevar `heli` (`180–220 m`) en `T.street`, variar azoteas y potenciar visibilidad de bahía y landmarks. |
| **spa** | `108–109` / `2.30M–2.60M` | Eau Rouge/Raidillon bajo lluvia espectacular en `abordo`. **Glitches**: gotas gigantes en lente en `heli`; apron gris anguloso en La Source; `landmarks.ts:88` vacío. | Sacar `"heli"` de `LENS_MAT`, suavizar polígono de apron y añadir landmark en Eau Rouge. |
| **spielberg** | `97–110` / `2.15M–2.52M` | Pinares alpinos y escapatoria roja muy inmersivos. **Glitch**: borde recto muy cortante arcén–terreno uniforme. | Difuminar transición arcén–terreno y añadir variación rocosa/cromática en laderas. |
| **suzuka** | `108–112` / `2.25M–2.55M` | Gran sensación de velocidad, cruce en 8 y `noria`. **Glitches**: bloques negros sólidos en accesos de gradas; valla interior separada del piano. | Texturizar accesos de gradas en `propBuilder` y ajustar distancia de valla al piano. |
| **yasmarina** | `101–104` / `2.30M–2.48M` | Pianos azul/blanco y paddock reconocibles. **Glitches**: luz de mediodía pese a `floodlights: true`; líneas blancas rotas; runoff beige en vez de azul; `landmarks.ts:118` vacío. | Activar crepúsculo/noche, corregir `whiteLine`, ampliar `runoff` azul y añadir landmarks. |
| **zandvoort** | `95–102` / `2.10M–2.38M` | Fluido entre dunas y pinos en `abordo`. **Glitches**: costura marcada arcén–dunas; grava en punta triangular; `landmarks.ts:90` vacío. | Difuminar transición arcén–`dunas`, redondear grava y añadir tribuna/referencia costera. |
