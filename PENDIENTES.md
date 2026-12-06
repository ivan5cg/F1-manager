# Pendientes

Lista viva de lo que queda por hacer. Lo que no aparece aquí está hecho (o es una decisión tomada).
Cuando algo se termine, quítalo de aquí y anótalo en el plan correspondiente.

## 3D · Relieve DTM (`PLAN-OVERTURE-DTM.md`, sección 3)

- [ ] **DTM de los circuitos que faltan** (13 hechos, ver el plan):
      - Silverstone: la descarga de DEFRA ya está en `scripts/dtm.py`, pero su WCS devuelve 429 desde la nube. Reintentar más tarde o desde otra red.
      - Fuji: la fuente GSI ya está; falta `osm-148622740.xml` en la caché (`api.openstreetmap.org` no está permitido en la nube).
      - Spa (Valonia, sin WCS), Nürburgring (Renania-Palatinado), Melbourne (ELVIS, 403 del WAF) e Interlagos (GeoSampa, reto antibots): basta con dejar `dtm-<id>.tif` en la caché, con su `.json` al lado.

## Simulación · anchos de pista (`docs/PLAN-LATERAL.md`)

- [ ] **Anchos reales** de Miami y Lusail (`scripts/anchos_osm.py`). Bakú, Las Vegas, Madrid, Mónaco y Singapur ya tienen `"ancho"` de OpenStreetMap.
      Desde la nube no se llega a Overpass (corta la conexión): hacerlo desde el PC (ver «Para hacer desde el PC»).

## Para hacer desde el PC

Tareas que piden una red sin el proxy de la nube. Necesitan Python 3 con `numpy`, y para el DTM también `rasterio`, `pyproj` y `pillow`.
Usa una carpeta de caché cualquiera fuera del repo (aquí, `/tmp/cache`).

- [ ] **Anchos de Miami y Lusail** (Overpass):
      ```
      python3 scripts/anchos_osm.py /tmp/cache miami lusail
      npm run check && npm test
      ```
      Cambia `"ancho"` y `"anchoFuente"` de `data/circuitos/miami.json` y `lusail.json`. Mueve resultados de la simulación en esos dos circuitos: dilo en el commit.
- [ ] **DTM de Fuji** (falta el trazado de OpenStreetMap en la caché):
      ```
      curl -A "muro-de-boxes/1.0" -o /tmp/cache/osm-148622740.xml https://api.openstreetmap.org/api/0.6/way/148622740/full
      python3 scripts/dtm.py /tmp/cache fuji
      python3 scripts/relieve.py /tmp/cache fuji
      python3 scripts/entorno.py /tmp/cache fuji --solo-relieve
      ```
- [ ] **DTM de Silverstone** (el WCS de DEFRA da 429 desde la nube): lo mismo con `silverstone`, sin el `curl`.
      Después de los dos DTM: licencias en `public/assets/LICENCIA-OVERTURE-DTM.txt` (DEFRA, OGL v3.0; GSI ya está),
      `npm run check`, `npm test` y `npm run build`.

## Neumáticos 2027 (`src/sim/tyres.ts`, sección del README «Neumáticos»)

La gama de 2027 está hecha con suposiciones, a falta de la homologación. Cuando haya datos:
- [ ] **Nominaciones reales de 2027**: hoy cada circuito lleva la terna de 2026, salvo el C6 de blando (C4-C5-C6) en Mónaco, Bakú, Las Vegas, Singapur y Hungaroring.
- [ ] **Valores del C6** (agarre, ventana, graining) con las primeras carreras.
- [ ] **Intermedio cálido**: sus valores (óptima, desgaste, agarre con mucha agua) y qué circuitos lo llevan (hoy, donde la máxima media llega a 28 °C).
- [ ] **Recalibrar `DESGASTE_2027`** con las paradas y las tandas reales de 2027 (hoy, objetivo de diseño: ~1,85 paradas). Con ellas, volver a poner en `scripts/realismo.ts` un rango de paradas medido.

## Opcional (no bloquea nada)

- [ ] **Paddock · bloque 10** (`PLAN-PADDOCK-3D.md`, 💤 Más adelante): la fábrica entre carreras. Sin diseñar: antes hay que decidir qué es y qué se hace allí.
- [ ] **Hitos 3D reales** (`docs/archivo/PLAN-3D-UX.md`): sustituir las siluetas procedurales de `src/ui/landmarks.ts` por `.glb` generados en Colab, si se quiere.

## Ya cerrado

- Auditoría 3D de 24 circuitos (`docs/archivo/PLAN-AUDITORIA-3D.md`): marcada como hecha.
- 3D · Blender, bloque 2: el centro de medios y el motorhome del equipo del centro (zona de la FIA al final del paddock, ver `PLAN-BLENDER.md`).
- Mejoras de carrera (`PLAN-MEJORAS.md`, Bloque 6, «Lo que mejoraría después»): las ocho estaban hechas con el Bloque 7.
  Comprobado con una simulación en diciembre de 2026.
- Calendario: los 31 circuitos están en el juego (Yeda, Portimão, Estambul, Imola, Nürburgring, Mugello y Fuji incluidos),
  con rotación desde 2027 en `src/ui/nextSeason.ts`. Comprobado en diciembre de 2026.
- Contratos reales de 2026: se quedan como estimación (decisión tomada).
- Varias pestañas abiertas: solo juega una a la vez (`src/ui/pestanas.ts`, ver `PLAN-MEJORAS.md`, 1.1).
- Paddock · variantes de Mónaco y Las Vegas (bloque 10): descartadas (diciembre de 2026). Todos los circuitos usan el paddock genérico.
