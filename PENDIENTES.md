# Pendientes

Lista viva de lo que queda por hacer. Lo que no aparece aquí está hecho (o es una decisión tomada).
Cuando algo se termine, quítalo de aquí y anótalo en el plan correspondiente.

## Simulación en pista y fin de semana

- [ ] [Plan de realismo en pista](docs/PLAN-REALISMO-EN-PISTA.md): los nueve bloques están hechos. Queda:
      medir en el móvil el coste por paso y la fluidez con el duelo y toda la parrilla; revisar los cinco circuitos que con el duelo
      no llegan a su objetivo de adelantamientos ni con el umbral al mínimo (Austin, Spa, Sepang, Spielberg y Portimão); y medir con fines de semana completos
      el error de la ventana de parada tras los libres orientados a preguntas (bloque 9).
- [ ] **Banco de circuitos más estable** (`tests/banco-*.test.ts`): con 2 semillas, cualquier cambio que mueva el azar de una
      carrera (una parada en otro sitio) saca el resultado del margen de ±35 % aunque la media no cambie. Baréin, tras el bloque 5:
      145 de media en las semillas 1-3 y 103 en las 1-6. Más semillas, o referencias de 6 y un margen acorde.

## 3D · Relieve DTM (`PLAN-OVERTURE-DTM.md`, sección 3)

- [ ] **DTM de los circuitos que faltan** (14 hechos, ver el plan):
      - Silverstone: la descarga de DEFRA está en `scripts/dtm.py`, pero su WCS devuelve 429 a GetCoverage desde la nube
        y también desde el PC (diciembre de 2026: con peticiones de 200 × 200 m y tras esperar 20 minutos; GetCapabilities sí responde).
        Alternativa: bajar a mano las teselas de 5 km del portal de descarga de la Environment Agency (LIDAR Composite DTM 1 m)
        y dejar `dtm-silverstone.tif` en la caché, con su `.json`; después `relieve.py` y `entorno.py --solo-relieve`.
      - Spa (Valonia, sin WCS), Nürburgring (Renania-Palatinado), Melbourne (ELVIS, 403 del WAF) e Interlagos (GeoSampa, reto antibots):
        basta con dejar `dtm-<id>.tif` en la caché, con su `.json` al lado. Piden descargas a mano en cada portal.

## 3D · Mapas cuidados por circuito (`PLAN-MAPAS-3D.md` · `CONTRATO-CIRCUITOS-3D.md`)

Replanteado el 14 de diciembre de 2026: motor modular en `src/ui/map3d/*`, fuente vectorial editable (`data/circuitos-src/<id>.json`), compilador reproducible Python/Blender a GLB 1:1 extendido + `meta.json` (`public/assets/circuitos/<id>/`) y reparto exclusivo entre **Antigravity** (arquitectura/lógica/extractor/calibrador), **GPT** (Blender/estética 3D) y **Opus** (auditoría independiente).
Ya hecho: caché base `muro-pesados` + `dist/pesados.json` (diciembre de 2026) y contrato `CONTRATO-CIRCUITOS-3D.md`.

Hito 0 · Cimientos y contrato (herramientas y partición base hechas el 14-12-2026: fix `?v=` en `public/sw.js` + test, partición inicial de `src/ui/map3d/` + `circuitoGlb.ts`, `scripts/circuitos/{esquema.ts, valida.ts, exporta_visuals.ts, extrae.py}` y `poc3d/editor.{html, ts}`):
- [ ] **Revisión por Opus** de `CONTRATO-CIRCUITOS-3D.md` y del Hito 0 antes de compilar los primeros GLBs.
- [ ] **Completar partición de `src/ui/map3d.ts`** según avance Hito 1 (sacar `buildWorld`, `placeCars`, cámaras y postproceso de forma incremental cuando se conecte `circuitoGlb`).

Hito 1 · Piloto 1 (Monza de principio a fin):
- [ ] **Extraer y calibrar `data/circuitos-src/monza.json`** en `poc3d/editor.html` (pit-lane continuo, escapatorias, muros, gradas y masas de bosque).
- [ ] **Compilador Blender (`scripts/circuitos/compila_glb.py`, GPT)** generando `public/assets/circuitos/monza/{circuito.glb, meta.json}`.
- [ ] **Integración en motor (Antigravity)**: cargador `circuitoGlb`, enganche de shaders vivos (`PISTA`, `PITLANE`, `BOXES_EXPLANADA`, `PIANOS`), coches/pit-lane guiados por `meta.json` y vista aérea 1:1.
- [ ] **Belleza V1–V5 y medición en móvil**: ajustar nubes/luz nublada (`nubes3d.ts`, `updateLight`), contraste KTX2 y gradas desde arriba, usos del suelo V3, masas de bosque LOD V4 y vida V5; comparar en las 3 condiciones fijas (día despejado, día nublado, atardecer) contra `docs/mapas-3d/capturas/` y medir FPS/triángulos/llamadas en móvil (C1, C2 y C3, bajando de los 1,8 M actuales).

Hito 2 · Piloto 2 (Urbano exigente: Mónaco o Bakú):
- [ ] **Validar el contrato y el compilador en urbano** (muros pegados, edificios, túnel/estrechamientos y pit-lane apretado o invertido) y cerrar ajustes en `CONTRATO-CIRCUITOS-3D.md`.

Hito 3 · Producción en serie (29 circuitos restantes):
- [ ] **Oleadas de 4–5 circuitos** por orden de calendario (extraer → calibrar → compilar → auditoría 2D/3D y presupuesto por Opus), vigilando el tope práctico de ~250–300 MB en Git (salto a GitHub Releases en `pages.yml` si hace falta).

## Neumáticos 2027 (`src/sim/tyres.ts`, sección del README «Neumáticos»)

La gama de 2027 está hecha con suposiciones, a falta de la homologación. Cuando haya datos:
- [ ] **Nominaciones reales de 2027**: hoy cada circuito lleva la terna de 2026, salvo el C6 de blando (C4-C5-C6) en Mónaco, Bakú, Las Vegas, Singapur y Hungaroring.
- [ ] **Valores del C6** (agarre, ventana, graining) con las primeras carreras.
- [ ] **Intermedio cálido**: sus valores (óptima, desgaste, agarre con mucha agua) y qué circuitos lo llevan (hoy, donde la máxima media llega a 28 °C).
- [ ] **Recalibrar `DESGASTE_2027`** con las paradas y las tandas reales de 2027 (hoy, objetivo de diseño: ~1,85 paradas). Con ellas, volver a poner en `scripts/realismo.ts` un rango de paradas medido.

## Paddock · jugabilidad (`docs/archivo/PLAN-PADDOCK-JUGABILIDAD.md`, plan terminado)

J1 a J7 hechos (encuentros que te abordan, primera persona, viaje rápido, paddock compacto, charlas y espionaje, mercado e invitados VIP).
- [ ] **Ajustes tras probarlo en el móvil**: distancias y tiempos de los abordajes, sensibilidad al mirar y, si marea, el giro a saltos de 30° (no hecho).

## Paddock · revisión (`docs/PLAN-PADDOCK-REVISION.md`)

M1 a M8 hechos el 10-12-2026 (en el móvil, q2 con 40 personas: 60-67 FPS, mínimo 60).
- [ ] **Medir en el móvil la mejora visual V1-V4** (q2 y q3 con 40 personas, de día y de noche con lluvia).
- [ ] **Estilo plano** en `fueraTemporada.ts`, gala y mercado (resto de M9).

## Jugabilidad · tanda 3, aparcada (`ANALISIS-JUGABILIDAD.md`, prioridad 3)

Tandas 1 y 2 hechas (15-12-2026). La 3 se aparca por decisión del dueño (15-12-2026). Mueve resultados de temporada: al retomarla, recalibrar con temporadas completas.
- [ ] **Unidades de potencia en «Equipo real»**: quitar el `if (s.equipo)` de `src/ui/salas/comun.ts` y comprobar que las averías por motor gastado no disparan los abandonos de la IA.
- [ ] **Economía ligera** del presupuesto de desarrollo:
      - ±4 M según la posición en constructores;
      - ±2 M de patrocinadores según la reputación con la prensa;
      - 0,3-1 M menos por accidente fuerte;
      - un objetivo anual sin directiva: puesto final frente al esperado por el coche (`rendimiento.ts`).
      Revisar el suelo de 15 M de «Crear equipo». Los salarios, fuera del presupuesto en «Equipo real», como el techo de gasto real.
- [ ] **Pistas del garaje con sentido**: ruido en `rendimiento.ts` para los rivales (±0,15 s, menos según avanza la temporada); asomarse a su garaje lo reduce.
- [ ] **Paddock «Automático»** por defecto: el 3D solo con encuentros pendientes (jueves, antes de la carrera, gala) y el resto en 2D.
- [ ] **Una sola rueda de prensa**, la del jueves, también en 2D (hoja en la sala de Prensa); el plantón vale para los dos modos.
- [ ] Restos de la tanda 2:
      - reglajes entre tandas de libres y más peso a los compromisos (mueve resultados);
      - *graining* visto por los mecánicos en el selector de neumáticos;
      - modo de parada en las estimaciones del muro.

## Opcional (no bloquea nada)

- [ ] **Paddock · bloque 10** (`docs/archivo/PLAN-PADDOCK-3D.md`, 💤 Más adelante): la fábrica entre carreras. Sin diseñar: antes hay que decidir qué es y qué se hace allí.
- [ ] **Paddock · personajes más naturales** (`docs/IDEAS-PERSONAJES.md`): captura de movimiento, caras con visemas y expresiones, más gestos y accesorios, y una página para revisarlos. Hechos los turnos de palabra, la mirada (cabeza y ojos) en las charlas, el micro hacia la boca y el plano subjetivo en primera persona.
- [ ] **Hitos 3D reales** (`docs/archivo/PLAN-3D-UX.md`): sustituir las siluetas procedurales de `src/ui/landmarks.ts` por `.glb` generados en Colab, si se quiere.

## Ya cerrado

- Paddock · personajes nuevos con ropa (`docs/archivo/PLAN-PERSONAJES.md`): P1 a P6 hechos y medido en el móvil (q0, q1 y q2 con 40 personas) el 10-12-2026, todo bien.
- Auditoría 3D de 24 circuitos (`docs/archivo/PLAN-AUDITORIA-3D.md`): marcada como hecha.
- 3D · Blender, bloque 2: el centro de medios y el motorhome del equipo del centro (zona de la FIA al final del paddock, ver `docs/archivo/PLAN-BLENDER.md`).
- Mejoras de carrera (`docs/archivo/PLAN-MEJORAS.md`, Bloque 6, «Lo que mejoraría después»): las ocho estaban hechas con el Bloque 7.
  Comprobado con una simulación en diciembre de 2026.
- Calendario: los 31 circuitos están en el juego (Yeda, Portimão, Estambul, Imola, Nürburgring, Mugello y Fuji incluidos),
  con el calendario oficial en 2027 y rotación desde 2028 en `src/ui/nextSeason.ts`. Comprobado en diciembre de 2026.
- Contratos reales de 2026: se quedan como estimación (decisión tomada).
- Varias pestañas abiertas: solo juega una a la vez (`src/ui/pestanas.ts`, ver `docs/archivo/PLAN-MEJORAS.md`, 1.1).
- Paddock · variantes de Mónaco y Las Vegas (bloque 10): descartadas (diciembre de 2026). Todos los circuitos usan el paddock genérico.
- 3D · Relieve DTM de Fuji (DEM5A del GSI): desnivel de la pista de 51,2 m (terrarium) a 37,1 m. Ver `PLAN-OVERTURE-DTM.md`, sección 3.
