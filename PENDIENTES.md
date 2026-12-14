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

## 3D · Mapas cuidados por circuito (`PLAN-MAPAS-3D.md`)

Replanteado con el dueño el 13 de diciembre de 2026 (sección 10 del plan): dos líneas independientes, **fidelidad** (F) y **belleza** (V).
Monza es el banco de pruebas de las dos. El punto 1 del orden anterior (caché pesada en el service worker) está hecho: ver la sección 6.3.

Fidelidad (dónde están las cosas; hoy los muros y las escapatorias se deducen con reglas, no se miden):
- [ ] **F0. Inventario de LiDAR completo** (nube de puntos o DSM, no solo el DTM de suelo desnudo) en los ~19 circuitos que lo tienen: fuente, resolución, licencia y fecha del vuelo. De ahí salen muros, gradas, escapatorias y peraltes. Es lo primero.
- [ ] **F1. Auditoría de OSM en los 31 circuitos**: muros, guardarraíles, grava, calle de boxes, pianos y gradas que haya dibujados. Sobre todo para los ~12 sin LiDAR abierto.
- [ ] **F2. Importador** de esos datos por circuito, con esquema y test.
- [ ] **F3. Motor**: `map3d.ts` usa lo medido por delante de las reglas (y de paso se saca el módulo de bordes de `map3d.ts`).
- [ ] **F4. Huecos**: trazado por un agente sobre ortofotos abiertas (lista de fuentes y método en 10.2), nunca Google, Esri ni Bing.
- [ ] **F5. Gradas que faltan** donde las hay en la realidad.

Belleza (cómo se ven; sirve para los 31 a la vez):
- [ ] **V1. Luz y cielo** según la hora y la meteo de la sesión, con perspectiva atmosférica y gradación de color.
- [ ] **V2. Materiales**: asfalto con grano y trazada, hierba y grava con textura, pianos con relieve.
- [ ] **V3. Suelo con variedad** en la vista aérea (campos, caminos, prados).
- [ ] **V4. Bosque en masas** baratas que sustituyan a los árboles sueltos.
- [ ] **V5. Vida**: camiones y motorhomes en el paddock, aparcamientos, público en las gradas.

Del orden anterior siguen en pie:
- [ ] **Medir en móvil real** cada paso. Referencia del 13 de diciembre en Monza: 56 fps con 1,8 M de triángulos y 112 llamadas a bordo, y 991 k y 123 llamadas en vista aérea, por encima del presupuesto de la sección 4.2. Lo nuevo debe sustituir coste, no sumarlo.
- [ ] **Capa B** (edificios de boxes y landmarks en GLB) en 3 o 4 circuitos, cuando F haya colocado lo básico.
- [ ] **Partir `map3d.ts`** de forma incremental, un módulo cada vez que una línea lo necesite.
- [ ] **Piloto de mapa completo (capa C)** en Mónaco o Bakú, opcional y al final.
- [ ] Estimar las horas totales de F y V para los 31 circuitos.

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
