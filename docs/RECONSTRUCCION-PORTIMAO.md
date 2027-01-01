# Reconstrucción de Portimão

Vuelta completa en 11 tramos sobre la foto aérea oficial de 2025, con el relieve y los peraltes medidos en el LIDAR de 0,5 m. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=portimao`. Sin ese parámetro solo cambian los puentes, de `data/visuales/portimao.json`.

![Curvas 1, 5, 11, 14 y 15, antes y ahora](visuales/portimao/antes-despues.webp)

![Curvas 3, 4, 8, 9, 12 y 13, y las dos bocas de boxes](visuales/portimao/curvas.webp)

![A bordo: curvas 1, 4, 5, 8, 9, 14 y 15, y parrilla](visuales/portimao/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=portimao&metro=1420` (con `&original`, la versión anterior) o `/?tramos=portimao` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar portimao` las descarga.

## Fuentes

| Qué | De dónde sale | Fecha |
|---|---|---|
| Bordes, pianos, pintura, asfalto y grava | Ortofoto aérea Ortos2025, de la Direção-Geral do Território (DGT) | Entre el 29 de marzo y el 26 de julio de 2025 |
| Dónde hay hierba | Esri World Imagery, llevada a la anterior | 6 de febrero de 2025 |

- **DGT**: foto aérea de 0,25 m, por WMS y sin clave (`geo.dgterritorio.gov.pt/wms/ortos2025`), con licencia CC BY 4.0 según su [ficha oficial](https://snig.dgterritorio.gov.pt/rndg/srv/por/catalog.search#/metadata/96d83932-f957-40d6-a2ea-3a25751c4b2d). Es la foto en la que se mide todo.
- **Esri**: satélite de 0,31 m y 8,5 m de error declarado. Solo se usa para la hierba, que en la foto aérea está seca. `colores.py` admite esa segunda foto con `"hierba"`. Las fotos no se guardan en el repositorio.
- **Las dos no casan, y no basta con moverlas**: se apartan 0,9 m de media en este-oeste y 1,6 m en norte-sur, y varios metros en algunas zonas. Se ha corregido con un campo suave, `rectifica-portimao.json`, y quedan 0,14 y 0,13 m de media.
- **Primera versión**: el circuito se hizo antes sobre el satélite OrtoSat2023 de la DGT (2023, 0,3 m), que resultó estar desplazado 0,5 m de media y hasta unos 2 m, y que estrechaba la calzada 0,6 m entre 900 y 1350 m. Se rehízo entero al conseguir la foto aérea. Las defensas, calcadas sobre la de Esri, se han trasladado con otro campo (0,1 m de residuo) y se han repasado en toda la vuelta.
- **Cambios entre 2023 y 2025**: una zona blanca nueva a la izquierda de la recta (248–270 m), grava donde había asfalto junto a la valla de la curva 11, y la isla de la horquilla, que ha pasado de verde azulada a azul y ahora a roja. Manda lo más reciente.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta, con sus 15 curvas. Los enlaces se dibujan como asfalto: 412–545 m (curva 1), 1350–1380 y 1540–1570 m (horquilla), 1758–1795 a 2300–2325 m, 3062–3086 a 3314–3336 m, 3395–3555 m (exterior de la curva 14) y 3750–3990 m (última curva).
- **Obras para 2027**: ni la prensa portuguesa ni el circuito anuncian ninguna en la pista. No se ha dibujado nada que no esté en las fotos.

### Sin usar

- **Modelo del terreno de 0,5 m** (`MDT-50cm`, DGT, CC BY 4.0), ficheros 04-2024. Seis teselas cubren el circuito: 155029, 155030, 155031, 156029, 156030 y 156031. El [centro de datos](https://cdd.dgterritorio.gov.pt/) pide iniciar sesión, así que no están en el repositorio: las bajó Iván. Para repetir la medida hay que dejarlas en `comparativas-locales/lidar/portimao` (`scripts/reconstruccion/mdt50-portimao.vrt` las junta).

## Encaje

| | Antes | Guardado |
|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 1,98 m | 1,58 m |
| Desviación media del centro | 1,09 m | 1,16 m |
| Desviación máxima del centro | 3,11 m | 2,62 m |
| Distancia menor del eje a una línea | 4,0 m | 4,4 m |

- Las dos columnas usan los 1553 cortes y los bordes definitivos. Se ha guardado el encaje que reduce el peor punto, que ahora está en 2199 m. El que solo reduce la media la deja en 0,97 m, pero en el peor punto faltan 2,3 m.
- **Lo que queda es la forma del eje**: el centro real va unos 2 m a la izquierda en la recta de meta, en 400–550 m, en 1020–1170 m y en 3900–4030 m, y unos 2 m a la derecha en 2150–2260 y 4180–4330 m. En ningún punto se aparta más de 3 m. No se ha cambiado.
- **Salida de boxes**: el carril se une a la pista entre 240 y 300 m y su línea sigue pintada sobre la calzada hasta 359 m. El borde es la línea exterior, y la pintada se dibuja aparte.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Curva 1 | 0–438 | 1,56 → 0,56 | 17,0–18,0 | 3 | 16 | 3 |
| 02 · Curvas 2 y 3 | 438–801 | 1,25 → 0,34 | 13,6–17,1 | 6 | 21 | 12 |
| 03 · Curva 4 | 801–1272 | 1,34 → 0,22 | 13,4–13,8 | 4 | 14 | 10 |
| 04 · Curva 5 | 1272–1644 | 1,05 → 0,29 | 13,6–14,7 | 3 | 14 | 6 |
| 05 · Curvas 6, 7 y 8 | 1644–2181 | 0,94 → 0,30 | 13,4–14,4 | 8 | 22 | 11 |
| 06 · Curva 9 | 2181–2574 | 1,09 → 0,23 | 13,0–13,9 | 5 | 11 | 10 |
| 07 · Curvas 10 y 11 | 2574–2898 | 1,00 → 0,37 | 13,4–14,4 | 4 | 9 | 9 |
| 08 · Curvas 12 y 13 | 2898–3321 | 0,70 → 0,30 | 13,4–14,1 | 5 | 14 | 12 |
| 09 · Curva 14 | 3321–3771 | 1,14 → 0,39 | 13,5–14,7 | 5 | 16 | 7 |
| 10 · Curva 15 | 3771–4236 | 1,41 → 0,24 | 13,7–17,8 | 2 | 17 | 5 |
| 11 · Recta de meta | 4236–4659 | 1,10 → 0,17 | 17,2–17,7 | 1 | 7 | 3 |
| **Vuelta** | 0–4659 | **1,13 → 0,30** | | 46 | 161 | 88 |

- **Error de borde**: distancia lateral media a 738 marcas claras de la foto. Mediana final, 0,20 m; 10 quedan a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.
- **Anchura**: de 13 a 14 m en casi toda la vuelta, y de 17 a 18 m entre la salida de la curva 15 y la curva 1.
- El borde se lleva al canto interior de los pianos: el detector se iba al centro de los bloques, unos 0,3 m más afuera. Se corrigieron a mano la salida de boxes, tres vértices (408, 2463 y 3216 m) y tres zonas donde el detector se iba a la grava blanca o a otra línea (2112–2200, 2630–2712 y 3512–3584 m).
- Las defensas se calcaron a mano sobre la foto de 2025. `cierres.py` solo deja un recodo de 580 m² tras los neumáticos de la curva 13.
- El borrador no se usó. Portimão se ha añadido después a sus muestras. Medido en Estambul, el efecto es casi nulo: el acierto de cada tramo no cambia, y los pianos encontrados bajan del 80 al 78 %, con el mismo acierto (97 %). Estambul no tiene grava, así que esa parte no se ha podido medir.

## Superficies

- **Grava**: las siete zonas del juego normal existen y no sobra ninguna. Faltan muchas:
  - Por fuera de la 1 a la 4 es continua (409–841 m por la izquierda), no solo en las curvas 1 y 3.
  - Por la derecha, en 821–1134 m (curva 4), 1451–1903 m (de la 5 a la 7), 2482–2720 m (de la 9 a la 10) y 2999–3292 m (de la 12 a la 13, más larga que en el juego).
  - Por la izquierda, en 1947–2242 m (de la 7 a la 8), 2708–2938 m (de la 11 a la 12) y 3422–4326 m (de la 14 al final de la 15). La curva 15 no tiene ninguna en el juego.
- **Franja de asfalto** claro entre el piano y la grava, de 5 a 20 m, en casi todas las curvas.
- **Pintura**: franja roja de 2 a 3 m por fuera de los pianos, verde en las curvas 1 a 5, 7, 8, 11, 13, 14 y 15, isla roja en la horquilla, zona blanca en la curva 9, amarilla por dentro de la 15 y punta blanca a la salida de boxes. Son colores planos, sin rótulos.
- **Bloques naranjas** en ocho vértices. En la foto tienen relieve; aquí son pintura.
- **Hierba**: va en la capa `fondo`.

## El carril de boxes real

En metros de vuelta del juego. Los laterales son metros desde el eje, a la derecha. No se ha tocado el carril del juego.

- **Entrada**: se separa por la derecha hacia 3690–3720 m, antes de la curva 15, y rodea la curva por dentro, separado por hierba. Corre junto a la pista desde 4050 m, y sin hierba en medio desde 4176 m.
- **Línea que cruza pista y carril**: 4223 m. Ahí nace una punta rayada en rojo y blanco que acaba en 4259 m, delante del muro.
- **Muro**: de 4262 a 138 m, a unos 2–3 m por fuera de la línea derecha, con la franja roja en medio.
- **Línea de límite de entrada**: 4322 m. **De salida**: 137 m.
- **Carril rápido**: entre 11 y 19 m del eje en la zona de meta.
- **Garajes**: el edificio va de unos 4405 a 90 m, con la fachada a unos 20 m. Los cajones no se distinguen desde arriba.
- **Salida**: la punta blanca va de 138 a 240 m, y el carril acaba en la línea pintada que se junta con el borde en 359 m, justo antes de la curva 1.
- **Meta**: hay una línea fina en 0 m y otra más gruesa en 4390 m. No se ha comprobado cuál es la de meta.
- **En el juego**: los garajes van de 4355 a 195 m, unos 50 m más largos por la entrada y 105 m por la salida. No hay carril de OpenStreetMap: el juego dibuja uno paralelo a la recta.

**Una valla sin calcar**: la de la derecha entre 165 y 287 m. El carril del juego la cruza en 260 m y los coches la tocaban en todas las paradas. El muro de boxes tampoco se ha calcado, porque el motor ya dibuja el suyo.

## Puentes, gradas y árboles

Los puentes los ven todos los jugadores.

| Antes | En la foto | Ahora |
|---|---|---|
| 1165, 2580 y 3680 m | Ninguno | Quitados |
| — | Pasarela peatonal en 841 m | Puesta, con los pilares medidos |
| — | Pórtico en 32 m | Sin poner: es la zona de boxes y el juego ya dibuja ahí el del semáforo |

- La pasarela se dibuja con y sin la reconstrucción. Cruza casi en perpendicular a la pista en ese punto (5°), aunque en curva.
- **El juego normal añade uno que no existe, en 4179 m**: el motor completa hasta tres cuando hay menos declarados, y no se puede evitar desde los datos.
- En 1708 m hay una estructura ligera sobre el camino de servicio, a la izquierda, que no cruza la pista. No se ha puesto.

**Gradas**: puestas como en la foto el 24-12-2026. La principal va de 4380 a 87 m; las de las curvas 1 a 3, detrás de la valla (455–708 m); y se han añadido las de fuera de la curva 8, las curvas 9 a 11 y las curvas 14 y 15. En la foto son descubiertas, sobre un talud, y en el juego llevan techo.

**Árboles**: en el juego no hay ninguno junto a la pista, igual que en la foto. No ha hecho falta `noTreeZones`.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 11 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 96 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 100 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos en las cuatro carreras, con y sin la reconstrucción (`--sin-tramos`) | Saltos 24 y 20, frenadas 34 y 69, acelerones 69 y 69, derrapes 70 y 72, choques 1 y 2 |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | No se aplica: no hay carril de OpenStreetMap |
| Objetos en pista o escapatorias | 25: 24 son las gradas de las curvas 1 a 3 y una de la recta, y uno un pilar de la pasarela, que en la foto también está en el borde de la grava |
| Objetos delante de la primera defensa | Las mismas gradas, tres postes nocturnos (1560, 3120 y 3249 m), una pantalla (375 m) y los pilares de la pasarela |

Se han mirado todas las curvas en vista aérea y las principales a bordo, además de la parrilla y las dos bocas de boxes.

## Fallos del motor, sin tocar

- **Saltos y acelerones al volver de la parada**, en 393–401 y 3933–3974 m, también sin la reconstrucción.
- **Puentes automáticos**: rellenan hasta tres aunque el circuito declare los que hay.
- **Gradas declaradas**: no se apartan de las escapatorias reconstruidas.

## Estimado

- El tipo de cada barrera, por su aspecto desde arriba.
- La valla de la derecha entre 1000 y 1590 m, que se ve como una línea fina junto a un camino.
- El límite entre asfalto claro y grava en las curvas 9 y 10, donde la grava está sucia.
- La anchura de los pianos (1,2 a 1,4 m) y el largo de los bloques (2,4 a 2,7 m), medidos sobre una foto de 0,25 m.
- Los tonos de la pintura, que se aclaran con la luz del juego.
- La punta rayada de la entrada de boxes, que se dibuja blanca.

## Sin comprobar

- **Peraltes** (1-1-2027): medidos en el LIDAR, seis tramos de 2,2 a 2,6° (`peraltes.py portimao --minimo 2`). Ninguna curva pasa de 2,9°. Las que no llegan a 2° se dibujan planas. Los ven todos los jugadores; no cambian la simulación.
- **Relieve** (1-1-2027): leído en el LIDAR, con 28,7 m de desnivel y cuestas de −12,6 a 8,7 %. El anterior, de un modelo mundial de 30 m, se apartaba 0,6 m de mediana y 2,3 m como mucho (2247 m), y suavizaba las cuestas (−8,7 a 7,1 %). Solo es dibujo. Los tramos llevan `relieveSuave`, porque hay partes próximas a distinta altura.
- El día exacto de la foto aérea, y los cambios posteriores a julio de 2025.
- La exactitud absoluta: la DGT no se ha contrastado con puntos medidos en el terreno.
- Las alturas y formas de los pianos, los bloques naranjas y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
