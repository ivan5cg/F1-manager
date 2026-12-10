# Plan Maestro · Revisión Completa del 3D de los Circuitos (Fase 0 + 31 Circuitos)

Plan vivo de revisión geométrica y visual de los **31 circuitos** en **8 bloques** (cámaras `abordo` y `heli`, referencia real 2025–2026), comenzando por una **Fase 0** de mejora del motor 3D.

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
- [x] Alineación sin clipping entre coche, mecánicos, pórtico/mangueras y fachada de garajes (`boxLw` constante, parada en `0,82 * W` con margen libre, dirección angulada en entrada/salida del cajón y orientación de mecánicos según la tangente del carril).
- [x] `realPit` (polilínea OSM en `suzuka`, `bahrein`, etc.): enlace suave hacia la recta de garajes sin escalones ni z-fighting con la zona de trabajo de hormigón (`apron`).
- [x] Visor 3D (`src/ui/visor3d.ts`, `?pit=entrada|parada|salida`, cámara `Boxes`, botón `Parada`, cámara `heli` situada en el lado pista cuando un coche está en boxes).
- [x] Ajuste de `boxes.entrada` y `boxes.salida` reales en `data/circuitos/{melbourne,shanghai,suzuka,bahrein}.json` conservando `perdida` y `limite`.

---

## Distribución de bloques (31 circuitos)

### Bloque 1 (Calendario principal) (✅ Completado)
- [x] `melbourne` — pianos FIA azul/blanco (2025–2026), piano plano T6–T7 y grava casi hasta el borde, asfalto semiurbano oscuro, barreras Tecpro/hormigón, `wallMargins`, `pitBoxRange` y boxes reales.
- [x] `shanghai` — pianos altos y salchichas/bolardos, asfalto oscuro y grava con `startOffset` (T6–T14 y T16 entrada a boxes), recorte de muro/valla en vértice interior de horquilla T14, `pitBoxRange` y boxes reales.
- [x] `suzuka` — reasfaltado oscuro 2025–2026, grava sustituyendo el antiguo astroturf, doble piano alto en Degner 2, zonas de asfalto en 130R y Casio, cruce en «8» verificado, carril OSM enlazado y edificios suavizados sin escalones.
- [x] `bahrein` — pianos rojo/blanco hueso y arcén azul Sakhir, grava trasera con `startOffset` tras asfalto, zona de boxes con firme continuo y mangueras despejadas, torres de focos y `pitBoxRange` real.

### Bloque 2 (Calendario principal)
- [ ] `miami`
- [ ] `montreal`
- [ ] `monaco`
- [ ] `barcelona`

### Bloque 3 (Calendario principal)
- [ ] `spielberg`
- [ ] `silverstone`
- [ ] `spa`
- [ ] `hungaroring`

### Bloque 4 (Calendario principal)
- [ ] `zandvoort`
- [ ] `monza`
- [ ] `madrid`
- [ ] `baku`

### Bloque 5 (Calendario principal)
- [ ] `singapur`
- [ ] `austin`
- [ ] `mexico`
- [ ] `interlagos`

### Bloque 6 (Calendario principal)
- [ ] `lasvegas`
- [ ] `lusail`
- [ ] `yasmarina`
- [ ] `sepang`

### Bloque 7 (Rotación)
- [ ] `jeddah`
- [ ] `imola`
- [ ] `portimao`
- [ ] `estambul`

### Bloque 8 (Rotación)
- [ ] `nurburgring`
- [ ] `mugello`
- [ ] `fuji`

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
