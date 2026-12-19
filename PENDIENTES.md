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

## 3D · Editor de circuitos y piezas de Blender (`PLAN-EDITOR-CIRCUITOS.md`)

Decidido el 15 de diciembre de 2026: se ajusta a mano el circuito procedural actual con un editor y se colocan piezas de Blender en el mapa.
Sustituye al plan de circuitos compilados en GLB (`PLAN-MAPAS-3D.md`), abandonado: ver la sección 1 del plan nuevo.

- [ ] **Fase 0 · Datos visuales fuera del código**: `TRACK_VISUALS` a `data/visuales/<id>.json`, sin ningún cambio visual (test para los 31 circuitos).
- [ ] **Fase 1 · Editor en el navegador**: motor 3D real a escala 1:1, vista 2D y panel; editar pianos, grava, escapatorias, barreras, vallas, gradas, pit-lane y boxes; guardar con el servidor de desarrollo.
- [ ] **Fase 2 · Anchos y pit-lane de la simulación**: editar `ancho` (y `boxes.entrada`/`salida`) y recalibrar con `scripts/calibra.ts`.
- [ ] **Fase 3 · Piezas de Blender en el mapa**: colocar piezas del kit desde el editor y piezas nuevas para barreras y vallas (`CONTRATO-RECURSOS.md`).
- [ ] **Fase 4 · Monza como piloto** y después el resto de circuitos.

## Neumáticos 2027 (`src/sim/tyres.ts`, sección del README «Neumáticos»)

La gama de 2027 está hecha con suposiciones, a falta de la homologación. Cuando haya datos:
- [ ] **Nominaciones reales de 2027**: hoy cada circuito lleva la terna de 2026, salvo el C6 de blando (C4-C5-C6) en Mónaco, Bakú, Las Vegas, Singapur y Hungaroring.
- [ ] **Valores del C6** (agarre, ventana, graining) con las primeras carreras.
- [ ] **Intermedio cálido**: sus valores (óptima, desgaste, agarre con mucha agua) y qué circuitos lo llevan (hoy, donde la máxima media llega a 28 °C).
- [ ] **Recalibrar `DESGASTE_2027`** con las paradas y las tandas reales de 2027 (hoy, objetivo de diseño: ~1,85 paradas). Con ellas, volver a poner en `scripts/realismo.ts` un rango de paradas medido.

## Paddock · jugabilidad (`docs/archivo/PLAN-PADDOCK-JUGABILIDAD.md`, plan terminado)

J1 a J7 hechos (encuentros que te abordan, primera persona, viaje rápido, paddock compacto, charlas y espionaje, mercado e invitados VIP).
- [ ] **Ajustes tras probarlo en el móvil**: distancias y tiempos de los abordajes, sensibilidad al mirar y, si marea, el giro a saltos de 30° (no hecho).

## Paddock · personajes v2 (`PLAN-PERSONAJES-V2.md`)

Decidido el 18 de diciembre de 2026: sustituir el cuerpo de Quaternius y los gestos manuales por base humana MPFB2 (2 LODs: ~10k y ~2,5k tris), cabezas coherentes (manteniendo reconocibles a pilotos, jefes y periodistas), mocap abierto y expresiones faciales.
Fase 1 hecha el 18-12-2026 (base humana MPFB2 en hombre/mujer, prendas PBR CC0, 2 LODs HI/LO y visor `?personajes=v2`; ver el plan).
Fase 2 hecha el 18-12-2026 (proyección facial de 4 hitos en `rostroMPFB2.ts` para pilotos, jefes y prensa sobre cabeza+cuello continuos MPFB2, calvos/peinados por ficha y tinte PBR vivo por equipo; ver el plan).
Fase 3 hecha el 19-12-2026 (11 clips mocap de CMU retargeteados a MPFB2 en `animaciones.glb`, cargador `animacionesV2.ts` y selector en `?personajes=v2`; ver el plan).
Fase 4 hecha el 19-12-2026 (10 clips de accesorios con IK analítico de 2 huesos + cierre de dedos en `animaciones.glb`, 21 clips totales en 813,6 KB, y vista previa de accesorios en `?personajes=v2`; ver el plan).
Fase 5 hecha el 19-12-2026 (integración de personajes v2 en `GestorPersonajes` con LOD dinámico HI/LO en 9,5–11,5 m y todas las escenas del paddock; 50/50 tests en verde; ver el plan).
- [ ] **Fase 6 · Expresiones faciales y visemas**.

## Paddock · el gran premio en el paddock (`PLAN-PADDOCK-GP.md`)

Decidido el 17 de diciembre de 2026: escenas fijas del fin de semana y encuentros con contexto.
Fase 1 hecha el 17-12-2026 (reunión de estrategia en el hospitality; ver el plan).
- [ ] **Fase 1 · Fluidez en el móvil** de la reunión en 3D (`?reunion=prueba`).
Fase 2 hecha el 17-12-2026 (crónica: hechos de sesión, hilos de temporada, circuito y mundo de fuera; ver el plan).
Fase 3 hecha el 17-12-2026 (encuentros con contexto: cada charla anclada a un hecho o a un hilo; ver el plan).
- [ ] **Fase 3 · Probar en una temporada de verdad** cuántas charlas salen por momento y si el periodista repite preguntas en hilos largos (`npx tsx scripts/encuentros.ts`).
Fase 4 hecha el 17-12-2026 (rueda de prensa del jueves en panel con 2 jefes rivales; ver el plan).
- [ ] **Fase 4 · Fluidez en el móvil** de la rueda de prensa en 3D (`?rueda=prueba`).
Fase 5 hecha el 17-12-2026 (zona mixta y debrief después de la carrera; pieza de Blender `escenas/zona_mixta` añadida el 18-12-2026; ver el plan).
Fase 6 hecha el 18-12-2026 (la fábrica entre carreras con vistas fijas por zona y nave de Blender `escenas/fabrica`; ver el plan).
- [ ] **Fase 5–6 · Fluidez en el móvil** de la zona mixta (`?trascarrera=prueba`) y la fábrica (`?fabrica=prueba`) en q2.

## Paddock · revisión (`docs/PLAN-PADDOCK-REVISION.md`)

M1 a M8 hechos el 10-12-2026 (en el móvil, q2 con 40 personas: 60-67 FPS, mínimo 60).
- [ ] **Medir en el móvil la mejora visual V1-V4** (q2 y q3 con 40 personas, de día y de noche con lluvia).
- [ ] **Estilo plano** en `fueraTemporada.ts`, gala y mercado (resto de M9).

## Opcional (no bloquea nada)

- [ ] **Paddock · personajes más naturales** (`docs/IDEAS-PERSONAJES.md`): captura de movimiento, caras con visemas y expresiones, más gestos y accesorios, y una página para revisarlos. Hechos los turnos de palabra, la mirada (cabeza y ojos) en las charlas, el micro hacia la boca y el plano subjetivo en primera persona.
- [ ] **Hitos 3D reales** (`docs/archivo/PLAN-3D-UX.md`): sustituir las siluetas procedurales de `src/ui/landmarks.ts` por `.glb` generados en Colab, si se quiere.

## Ya cerrado

- 3D · Circuitos compilados en GLB (`PLAN-MAPAS-3D.md` y `CONTRATO-CIRCUITOS-3D.md`): abandonado el 15-12-2026 tras el piloto de Monza (PRs #208 a #227; #216, #228, #229 y #230 cerrados sin fusionar). El código queda inactivo en el repo. Motivo y lo que se conserva en `PLAN-EDITOR-CIRCUITOS.md`, sección 1.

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
