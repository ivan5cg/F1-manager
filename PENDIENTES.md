# Pendientes

Lista viva de lo que queda por hacer. Lo que no aparece aquí está hecho (o es una decisión tomada).
Cuando algo se termine, quítalo de aquí y anótalo en el plan correspondiente.

## 3D · Blender (`PLAN-BLENDER.md`)

- [ ] **Centro de medios de los circuitos** (bloque 2). No se ha hecho: no hay sitio para él en el decorado actual.
      Irá con el exterior del paddock (P1).
- [ ] **Equipo del centro del edificio**: no lleva motorhome ni camiones, porque ahí están la torre y el helipuerto.

## 3D · Relieve DTM (`PLAN-OVERTURE-DTM.md`, sección 3)

- [ ] **DTM del resto de circuitos** con fuente abierta: Barcelona y Madrid (CNIG), Silverstone (DEFRA), Spa (Valonia), Nürburgring (NRW/BKG), Monza, Imola y Mugello (INGV o regionales), Spielberg (BEV), Suzuka y Fuji (GSI), Melbourne (ELVIS), Montreal (NRCan HRDEM), Interlagos (GeoSampa) y Mónaco (IGN Francia, comprobar cobertura). Basta con dejar `dtm-<id>.tif` en la caché o añadir su descarga a `scripts/dtm.py`. Sus portales no son accesibles desde el entorno de la nube. Zandvoort, Austin, Miami y Las Vegas ya están hechos.

## Simulación · anchos de pista (`docs/PLAN-LATERAL.md`)

- [ ] **Anchos reales** de Bakú, Las Vegas, Lusail, Madrid, Miami, Mónaco y Singapur (`scripts/anchos_osm.py`).

## Mejoras de carrera (`PLAN-MEJORAS.md`, «Lo que mejoraría después»)

- [ ] **Sanciones de carrera**: 5 y 10 s por causar un toque, por límites de pista repetidos o por pasarse en el pit-lane. Se cumplen en la parada o se suman al final.
- [ ] **Relanzadas**: el líder marca el ritmo; coches doblados que se desdoblan; salida parada tras bandera roja.
- [ ] **Banderas amarillas por sector** en clasificación y doble amarilla en carrera (hoy solo VSC/SC).
- [ ] **Vuelta de formación y calentamiento**: gomas y frenos fríos según el compuesto y el asfalto.
- [ ] **Defensa activa del jugador**: orden «defender» / «no pelear» por piloto, con coste en gomas y tiempo.
- [ ] **Pilotos con carácter en carrera**: rachas de confianza, pilotos que se vienen abajo tras un error, novatos que fallan más en mojado, rivalidades que suben la agresividad.
- [ ] **Fiabilidad con aviso**: averías que se anuncian (temperaturas, presión) y se pueden llevar hasta meta bajando el motor.
- [ ] **Paradas con más juego**: tiempo de reacción del equipo y salida insegura.

## Mejoras de gestión y temporada (`PLAN-MEJORAS.md`)

- [ ] **Varias pestañas abiertas**: cada pestaña trabaja con su copia en memoria. Avisar si da problemas.
- [ ] **Contratos reales de 2026**: hoy son una estimación.
- [ ] **Calendario**: faltan Yeda y Sakhir (cancelados en 2026), Imola, Portimão y otros.

## Neumáticos 2027 (`src/sim/tyres.ts`, sección del README «Neumáticos»)

La gama de 2027 está hecha con suposiciones, a falta de la homologación. Cuando haya datos:
- [ ] **Nominaciones reales de 2027**: hoy cada circuito lleva la terna de 2026, salvo el C6 de blando (C4-C5-C6) en Mónaco, Bakú, Las Vegas, Singapur y Hungaroring.
- [ ] **Valores del C6** (agarre, ventana, graining) con las primeras carreras.
- [ ] **Intermedio cálido**: sus valores (óptima, desgaste, agarre con mucha agua) y qué circuitos lo llevan (hoy, donde la máxima media llega a 28 °C).
- [ ] **Recalibrar `DESGASTE_2027`** con las paradas y las tandas reales de 2027 (hoy, objetivo de diseño: ~1,85 paradas). Con ellas, volver a poner en `scripts/realismo.ts` un rango de paradas medido.

## Opcional (no bloquea nada)

- [ ] **Paddock · bloque 10** (`PLAN-PADDOCK-3D.md`, 💤 Más adelante): la fábrica entre carreras y variantes de Mónaco y Las Vegas.
- [ ] **Hitos 3D reales** (`docs/archivo/PLAN-3D-UX.md`): sustituir las siluetas procedurales de `src/ui/landmarks.ts` por `.glb` generados en Colab, si se quiere.

## Ya cerrado

- Auditoría 3D de 24 circuitos (`docs/archivo/PLAN-AUDITORIA-3D.md`): marcada como hecha.
