# Plan Maestro · Revisión Completa del 3D de los Circuitos (Fase 0 + 31 Circuitos)

Plan vivo de revisión geométrica y visual de los **31 circuitos** en **8 bloques** (cámaras `abordo` y `heli`, referencia real 2025–2026), comenzando por una **Fase 0** de mejora del motor 3D.

## Estado actual

- **Progreso**: **31 / 31 circuitos (100 % completado)** (Fase 0, revisión general de boxes y Bloques 1–8 fusionados en `main`).
- **Último bloque cerrado**: **Bloque 8** (`nurburgring`, `mugello`, `fuji`).
- **Siguiente bloque**: ninguno (plan completado al 100 % y fusionado en `main`).

---

## Decisiones acordadas con el usuario

1. **Alcance y bloques**: Los **31 circuitos** en bloques de 4 (y el último de 3), empezando por los 24 del calendario principal y cerrando con los 7 de rotación.
2. **Fase 0 previa**: Mejorar primero `src/ui/map3d.ts` y `src/ui/trackVisuals.ts` con **máximo detalle geométrico** (pianos 3D exteriores por lado + astroturf + salchichas/bolardos, escapatorias por lado y capas compuestas asfalto+grava y zonas en urbanos, barreras 3D con volumen real y distancia/tipo de muro por tramo).
3. **Datos del trazado**: Se permite corregir trazado (`puntos`) y añadir/ajustar anchuras reales (`ancho`) en `data/circuitos/*.json` en los bloques de circuito cuando haga falta, recalibrando tiempos después (en Fase 0 no se modifica `data/circuitos/*.json`).
4. **Entorno cercano**: Cada revisión por circuito abarca también entorno cercano fuera de muros (gradas, corredores de árboles, agua, edificios y landmarks) cuando cante en `abordo` o `heli`.
5. **Ritmo de validación**: Pausa obligatoria tras la **Fase 0** y tras cada bloque de 4 circuitos para validar en navegador (`abordo` + `heli`) y presentar hallazgos/capturas al usuario antes de pasar al bloque siguiente.
6. **Idioma y rama**: Todo en español, trabajando en la rama `circuit_layout_3d_review`.

---

## Fase 0 · Motor 3D de circuitos y visor de pruebas (✅ Completada)

- [x] `src/ui/trackVisuals.ts`: ampliar interfaces para pianos por lado/estilo/astroturf, salchichas/bolardos, escapatorias y grava por lado con `startOffset`, `paintZones`, `shoulderBase`, `wallMargins` y `barrierZones`.
- [x] `src/ui/map3d.ts` · `buildTrackData`: arcén configurable, escapatorias ampliadas (también en urbanos vía `runoffZones`), márgenes de muro `wOffL`/`wOffR` con recorte de seguridad paralelo, y cálculo automático + overrides de pianos por lado (`kWL`/`kWR`, `kHL`/`kHR`, `kAstroL`/`kAstroR`, `kStyleL`/`kStyleR`).
- [x] `src/ui/map3d.ts` · shaders `ribbonMat`:
  - `RMODE == 1`: línea blanca limpia pegada al borde exterior de la calzada (sin pianos pintados dentro del asfalto).
  - `RMODE == 10`: pianos 3D exteriores (2 o 3 colores, dientes de sierra/plano/alto, juntas, goma y reflejo mojado) + astroturf verde sintético exterior.
  - `RMODE == 5`: barreras 3D con volumen real y 4 tipos (`armco`, `tyres`, `tecpro`, `concrete`).
- [x] `src/ui/map3d.ts` · `buildWorld` y cámara:
  - Respetar `T.SH` real en arcén y muros, y distancia consistente de muros, publicidad, vallas y frenadas.
  - Pianos 3D exteriores + astroturf en cintas batched por lado (`O` y `P`).
  - Salchichas 3D y bolardos flexibles FIA (`sausageKerbs`).
  - Escapatorias por lado, capas compuestas (asfalto pintado → grava) y soporte en urbanos.
  - Barreras 3D con volumen real (4 columnas) y vibración de piano en cámara `abordo` según pianos reales por lado.
- [x] `src/ui/visor3d.ts` + `src/ui/main.ts`: modo visor `?circuito3d=prueba` con selector de circuito, cámaras, saltos en `s` y `window.__visor3d`.
- [x] Verificación técnica (`npm run check`, `npm run test:rapido`, `npm run build` limpios) y visual en navegador (`monaco`, `melbourne`, `spa` en `abordo`, `heli` y `circuito`, 0 errores WebGL/JS).

---

## Revisión de boxes y parada en pit-lane (✅ Completada)

- [x] `src/ui/trackVisuals.ts` y `src/ui/map3d.ts` (`pitBoxRange`, `pitRampIn`, `pitRampOut`, `pitApronRamp`): colocación estricta del edificio, muro de boxes (hormigón 3D) y zona de trabajo en el tramo recto principal, con detección automática cuando no se indica rango manual.
- [x] Alineación sin clipping entre coche, mecánicos, pórtico/mangueras y fachada de garajes (`boxLw` constante, parada en `0,82 * W` con margen libre, pórtico y mecánicos anclados en el cajón fijo `gaV` sin arrastrarse en entrada/salida, cámara `boxes` acotada a `W_REAL`, dirección angulada en entrada/salida y orientación de mecánicos según la tangente del carril).
- [x] `realPit` (polilínea OSM en `suzuka`, `bahrein`, `silverstone`, etc.): enlace suave hacia la recta de garajes sin escalones ni z-fighting con la zona de trabajo de hormigón (`apron`), filtrando por distancia (`rawMix` / `rawD`) y penalizando atajos lejanos en `uOfS` para evitar cortes diagonales en la entrada a boxes.
- [x] Visor 3D (`src/ui/visor3d.ts`, `?pit=entrada|parada|salida`, cámara `Boxes`, botón `Parada`, cámara `heli` situada en el lado pista cuando un coche está en boxes).
- [x] Ajuste de `boxes.entrada` y `boxes.salida` reales en `data/circuitos/{melbourne,shanghai,suzuka,bahrein}.json` conservando `perdida` y `limite`.

---

## Distribución de bloques (31 circuitos)

### Bloque 1 (Calendario principal) (✅ Completado)
- [x] `melbourne` — pianos FIA azul/blanco (2025–2026), piano plano T6–T7 y grava casi hasta el borde, asfalto semiurbano oscuro, barreras Tecpro/hormigón, `wallMargins`, `pitBoxRange` y boxes reales.
- [x] `shanghai` — pianos altos y salchichas/bolardos, asfalto oscuro y grava con `startOffset` (T6–T14 y T16 entrada a boxes), recorte de muro/valla en vértice interior de horquilla T14, `pitBoxRange` y boxes reales.
- [x] `suzuka` — reasfaltado oscuro 2025–2026, grava sustituyendo el antiguo astroturf, doble piano alto en Degner 2, zonas de asfalto en 130R y Casio, cruce en «8» verificado, carril OSM enlazado y edificios suavizados sin escalones.
- [x] `bahrein` — pianos rojo/blanco hueso y arcén azul Sakhir, grava trasera con `startOffset` tras asfalto, zona de boxes con firme continuo y mangueras despejadas, torres de focos y `pitBoxRange` real.

### Bloque 2 (Calendario principal) (✅ Completado)
- [x] `miami` — pianos rojos/blancos FIA sobre escapatoria azul agua, salchichas/bolardos en chicana T14–T15 y horquilla T17, `wallMargins` semiurbanos y barreras `concrete`/`tecpro` azules/blancas alineadas, edificio moderno con remate azul, `pitBoxRange` y `salida: 225`.
- [x] `montreal` — reasfaltado oscuro 2024–2026, pianos altos con salchichas/bolardos en chicanes, grava trasera con `startOffset` en T2 Senna y horquilla T10, Muro de los Campeones (`concrete` a `-1,8 m`), transición `inPit` ajustada (`p.exit + 18`), boxes en lado izquierdo verificados y `entrada: 460`, `salida: 270`.
- [x] `monaco` — pianos planos urbanos y altos en Nouvelle Chicane y Piscina con salchichas/bolardos, escapatorias urbanas, `wallMargins` y `tecproZones`/`barrierZones` alineadas a las curvas reales, boxes invertidos junto al puerto con cámara `boxes` estable en `entrada`, `pitBoxRange: [3165, 115]` y calibración original `250/160` conservada.
- [x] `barcelona` — trazado moderno sin chicane final, pianos de sierra/altos con astroturf en T3/T9 y sin astroturf en T13–T14 New Holland, grava por lado con `startOffset`, barreras de neumáticos exteriores, `pitBoxRange: [4355, 225]` y `salida: 360`.

### Bloque 3 (Calendario principal) (✅ Completado)
- [x] `spielberg` — complejo moderno de boxes y gradas, pianos rojo/blanco, sector T9–T10 plano con salchichas amarillas/bolardos y tiras de grava (`gravelStrips`), escapatorias de grava en `T3`, `T4` y `T6–T7`, barreras `tecpro`/`tyres`, `pitBoxRange: [4140, 175]` y parada verificada.
- [x] `silverstone` — edificio moderno Silverstone Wing, icónicos pianos negro/blanco con astroturf, escapatorias de asfalto + grava con `startOffset` (Abbey a Club), barreras de neumáticos, `pitBoxRange: [5880, 218]` y entrada OSM continua tras corregir el ajuste por distancia de `realPit`.
- [x] `spa` — pianos rojo/amarillo de Valonia, pintura belga en La Source, Eau Rouge–Raidillon y Bus Stop, grava oscura de las Árdenas en Les Combes, Bruxelles, Pouhon, Fagnes, Stavelot y Blanchimont, márgenes cerrados en bajada a Eau Rouge / Kemmel / Blanchimont, barreras `tecpro`/`tyres` y `pitBoxRange: [6925, 315]`.
- [x] `hungaroring` — complejo moderno de boxes y grada principal 2025–2026, pianos tricolor húngaro con astroturf, escapatorias asfalto + grava con `startOffset` (`T1`, `T4`, `T5`, `T11`, `T12`), `pitBoxRange: [4235, 200]` y parada verificada.

### Bloque 4 (Calendario principal) (✅ Completado)
- [x] `zandvoort` — pianos naranja holandés/blanco (`[0xe86a12, 0xebedf0]`), grava en dunas, `tecpro`/`tyres`, peraltes de Hugenholtz/Luyendyk (`0.34`, `-0.32`), `pitBoxRange: [4025, 165]` y corrección general de estrechamiento `smPadMax` del paddock ante curvas traseras y `curW = W_REAL` en el arranque de `cam=boxes`.
- [x] `monza` — edificios de `boxes: "moderna"` y `gradas: "clasica"`, reasfaltado oscuro 2024–2026 (`0x3f444c`), pianos tricolor italiano (`[0x197d3a, 0xebedf0, 0xc21f24]`) planos en Rettifilo/Roggia/Ascari, `gravelStrips` + `paintZones` + `runoffZones` y `pitBoxRange: [5685, 250]`.
- [x] `madrid` — `gradas: "moderna"`, `boxes: "moderna"`, peralte real de La Monumental ajustado a `-0.24` (24 % ≈ 13,7°), `pitBoxRange: [5170, 120]`, pabellones IFEMA reubicados (`side: -1, dist: 120`) fuera de T1–T2 y escapatoria/grava de T5 acotada (`1265..1332` / `1270..1328`) sin solapar con T6.
- [x] `baku` — pianos rojo/blanco urbanos (`[0xc82026, 0xebedf0]`), muralla medieval del Castillo en T8–T10, sin piano automático en salida de T1 (`side: 1, style: "none"`), `pitBoxRange: [5765, 115]` a la izquierda y malla de terreno `grass` de 6 columnas + cota de escapatoria (`0.014`/`0.016`/`0.018`) para eliminar triángulos radiales en T15.

### Bloque 5 (Calendario principal) (✅ Completado)
- [x] `singapur` — trazado nocturno con `boxes: "moderna"`, pianos rojo/blanco urbanos (`[0xc81f24, 0xebedf0]`), salchichas/bolardos en chicanes T2/T11/T16–T17, escapatorias de asfalto en frenadas clave (`T1`, `T7`, `T8`, `T13`, `T14`, `T16`), márgenes cerrados en Raffles Blvd/Esplanade/recta Marina, barreras `tecpro`/`concrete` y `pitBoxRange: [4565, 115]` a la izquierda.
- [x] `austin` — `gradas: "moderna"` y `boxes: "moderna"`, pianos tricolor rojo/blanco/azul (`[0xc21e26, 0xebedf0, 0x1b4ca0]`), escapatorias pintadas de estrellas y franjas azules/rojas, grava trasera en T12/T19 (`gravelZones`), tiras de grava FIA en T6/T11 (`gravelStrips`), barreras `tecpro` azules/blancas + `tyres` en Eses, `anfiteatro_cota` reubicado (`sFrac: 0.38, dist: 130`) fuera de la recta trasera y `pitBoxRange: [5410, 290]`.
- [x] `mexico` — `gradas: "moderna"` y `boxes: "moderna"`, pianos tricolor verde/blanco/rojo (`[0x197d3a, 0xebedf0, 0xc21f24]`), escapatorias verdes en sectores clave, barreras `tecpro` verde/blancas + `tyres` en Eses, `foro_sol` retirado a `sFrac: 0.855, dist: 64` sin invadir T13 y `pitBoxRange: [3985, 175]` por la derecha.
- [x] `interlagos` — `boxes: "moderna"` y `gradas: "clasica"`, reasfaltado oscuro 2024–2026 (`0x41464e`), pianos verde/amarillo/blanco (`[0x198038, 0xe8be1a, 0xebedf0]`), escapatorias asfalto + grava tras offset (`T1`, `T4`, `T6–T7`, `T10`, `T12`) evitando el pit exit OSM interior de la S de Senna, `tecpro` verde/amarillo + `tyres` y `pitBoxRange: [4205, 250]` alineado con el edificio moderno de boxes tras la curva junto a Laranjinha.

### Bloque 6 (Calendario principal) (✅ Completado)
- [x] `lasvegas` — trazado nocturno con `boxes: "moderna"`, pianos urbanos rojo/blanco (`[0xc81f26, 0xebedf0]`), salchichas/bolardos en T1, T7 y chicane T14–T15, escapatorias asfaltadas (`T1`, `T5`, `T12`, `T14`), márgenes estrechos en Koval/Strip/Harmon, barreras `tecpro`/`concrete` y `pitBoxRange: [5985, 78]` alineado en la recta de Harmon Ave tras `T17`.
- [x] `lusail` — `gradas: "moderna"` y `boxes: "moderna"`, pianos granate/blanco (`[0x821638, 0xebedf0]`), patrón Sadu granate/oscuro en escapatorias más trampas de grava (`gravelZones`) y tiras FIA (`gravelStrips`), barreras `tecpro` granate/blancas + `tyres` y `pitBoxRange: [5065, 255]` sobre la recta de meta.
- [x] `yasmarina` — `gradas: "moderna"` y `boxes: "moderna"`, pianos azules/blancos (`[0x1284cf, 0xebedf0]`), escapatorias Marina azules respetando `pitTunnel` (`s0: 230`), `overArch` del Hotel W, `pitBoxRange: [5065, 195]` y correcciones generales en `src/ui/map3d.ts` (`apronR` en recta previa a meta, franja oscura en boxes de desierto y descenso `shRY` en rampas excavadas del túnel).
- [x] `sepang` — `gradas: "moderna"` y `boxes: "moderna"`, pianos rojo/blanco (`[0xc61f24, 0xebedf0]`), escapatorias asfalto + grava (`T1`, `T2`, `T4`, `T5–T6`, `T9`, `T11`, `T14`), barreras de neumáticos, `cubierta_sepang` centrada (`dist: 57`) entre recta principal y trasera y `pitBoxRange: [5395, 220]` con entrada/salida OSM verificadas.

### Bloque 7 (Rotación) (✅ Completado)
- [x] `jeddah` — trazado urbano nocturno de alta velocidad con `boxes: "moderna"`, pianos planos verde/blanco (`[0x148244, 0xebedf0]`), salchichas/bolardos en chicanes T1–T2/T4/T16/T27, peralte real en T13 (`0.21`), márgenes cerrados de muro de hormigón en sectores rápidos, `tecpro` verde/blanco y `pitBoxRange: [5890, 150]`.
- [x] `imola` — `boxes: "moderna"` y `gradas: "clasica"`, pianos tricolor (`[0x197d3a, 0xebedf0, 0xc21f24]`), escapatorias asfalto + grava 2024–2025 (Tamburello, Villeneuve, Tosa, Piratella, Acque Minerali, Variante Alta acotada por lado exterior y Rivazza), `tecpro`/`tyres`, `pitBoxRange: [4665, 200]` y guarda anti-solape de `osmGradas` en `src/ui/map3d.ts` frente al edificio de boxes (`Tribuna I`).
- [x] `portimao` — `gradas: "moderna"` y `boxes: "moderna"`, pianos rojo/blanco (`[0xc61f24, 0xebedf0]`), escapatorias asfalto + grava exterior por lado (`T1`, `T3`, `T5`, `T8`, `T10–T11`, `T13`, `T14`), `tecpro`/`tyres` y `pitBoxRange: [4355, 195]`.
- [x] `estambul` — `gradas: "moderna"` y `boxes: "moderna"`, pianos rojo/blanco (`[0xc61f24, 0xebedf0]`), Curva 8 cuádruple ápice con piano plano y grava trasera tras offset, frenadas T1, T4, T7, T9–T10 y T12–T14 con `tecpro`/`tyres` y `pitBoxRange: [5045, 165]`.

### Bloque 8 (Rotación) (✅ Completado)
- [x] `nurburgring` — `boxes: "moderna"` y `gradas: "clasica"`, pianos rojo/blanco (`[0xc61f24, 0xebedf0]`), salchichas/bolardos en T1, Mercedes Arena, Dunlop y chicane NGK, escapatorias de grava más zonas pintadas en T1 y NGK (chicane NGK separada por lado exterior para evitar cruces de vallas), `tecpro`/`tyres` y `pitBoxRange: [4830, 175]` alineado con el pit OSM.
- [x] `mugello` — `boxes: "moderna"` y `gradas: "clasica"`, pianos tricolore (`[0x197d3a, 0xebedf0, 0xc21f24]`), Arrabbiata 1–2 con piano plano y grava exterior, salchichas/bolardos en San Donato, Luco, Materassi, Scarperia y Bucine, `tecpro`/`tyres` y `pitBoxRange: [5125, 210]` (`pitRampIn: 60`, `pitRampOut: 50`) evitando la proximidad de Biondetti.
- [x] `fuji` — `gradas: "moderna"` y `boxes: "moderna"`, pianos rojo/blanco (`[0xc61f24, 0xebedf0]`), T1 TGR Corner con grava directa tras offset reducido (`startOffset: 3`), asfalto azul paralelo + grava en Coca-Cola, 100R, Advan, Dunlop (chicanas separadas) y Panasonic, `tecpro`/`tyres` y `pitBoxRange: [4225, 220]` alineado con el pit OSM.

---

## Plantilla de checklist por circuito

Para cada circuito de un bloque se comprobará contra imágenes recientes (2025–2026):
- [ ] **Trazado y anchos**: curvaturas, rectas, chicanes y campo `ancho` real en `data/circuitos/<id>.json`.
- [ ] **Pianos, astroturf y salchichas**: posición real por lado (interior/exterior), color, estilo, altura y bolardos.
- [ ] **Escapatorias y grava**: modo (asfalto/grava), colores/patrón, zonas compuestas asfalto+grava y tiras FIA por lado.
- [ ] **Muros, barreras y vallas**: distancia real por lado (`wallMargins`), tipo (`concrete`/`armco`/`tecpro`/`tyres`), vallas y publicidad.
- [ ] **Pit-lane, peraltes y estructuras**: entrada/salida de boxes, peraltes, túneles, pórticos y carteles de frenada.
- [ ] **Entorno cercano**: gradas, corredores de árboles, agua, edificios y landmarks sin recortes ni solapes.
- [ ] **Verificación en navegador (`q=3`)**: revisión en `abordo` y `heli` en los sectores clave de la vuelta.
