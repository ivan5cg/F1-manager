# Reconstrucción de Portimão

Vuelta completa en 11 tramos sobre dos satélites, sin peraltes. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=portimao`. Sin ese parámetro solo cambian los puentes, de `data/visuales/portimao.json`.

![Curvas 1, 5, 11, 14 y 15, antes y ahora](visuales/portimao/antes-despues.webp)

![Curvas 3, 4, 8, 9, 12 y 13, y las dos bocas de boxes](visuales/portimao/curvas.webp)

![A bordo: curvas 1, 4, 5, 8, 9, 14 y 15, y parrilla](visuales/portimao/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=portimao&metro=1420` (con `&original`, la versión anterior) o `/?tramos=portimao` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar portimao` las descarga.

## Fuentes

| Qué | De dónde sale | Fecha |
|---|---|---|
| Bordes, pianos, franjas pintadas, asfalto y grava | OrtoSat2023, de la Direção-Geral do Território (DGT) | 2023, sin día conocido |
| Hierba, defensas y cambios recientes | Esri World Imagery, llevada a la anterior | 6 de febrero de 2025 |

- **DGT**: satélite de 0,3 m, por WMS y sin clave. El servicio declara «no conditions apply» y ninguna restricción de acceso. Es la foto en la que se mide todo.
- **Esri**: satélite de 0,31 m y 8,5 m de error declarado. Las fotos no se guardan en el repositorio.
- **Las dos no casan, y no basta con moverlas**: la de Esri está unos 1,2 m desplazada en norte-sur (mediana), pero el desvío cambia unos 2 m según la zona. Se ha medido en 964 ventanas y se ha corregido con un campo suave, `rectifica-portimao.json`. El desvío medio que queda es de 0,12 m en este-oeste y 0,20 m en norte-sur; en el 5 % de las ventanas pasa de 0,45 y 0,8 m.
- **Por qué hacen falta las dos**: en la de la DGT el asfalto y la grava se separan bien, pero la hierba está seca. En la de Esri la hierba está verde, y el asfalto claro y la grava casi se confunden. `colores.py` admite ahora esa segunda foto con `"hierba"`.
- **Cambios entre 2023 y 2025**: una zona blanca nueva a la izquierda de la recta (248–270 m), la isla de la horquilla, azul en febrero y roja en la foto aérea posterior, y grava donde había asfalto junto a la valla de la curva 11. Manda la de 2025.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta, con sus 15 curvas. Los enlaces se dibujan como asfalto: 412–545 m (curva 1), 1350–1380 y 1540–1570 m (horquilla), 1758–1795 a 2300–2325 m, 3062–3086 a 3314–3336 m, 3395–3555 m (exterior de la curva 14) y 3750–3990 m (última curva).
- **Obras para 2027**: ni la prensa portuguesa ni el circuito anuncian ninguna en la pista. No se ha dibujado nada que no esté en las fotos.

### Contraste con la foto aérea de 2025

La DGT tiene una ortofoto aérea de 0,25 m, tomada entre marzo y julio de 2025, con licencia CC BY 4.0 y un WMS sin clave. Está en `fuentes.json` como `aerea`. Se consiguió con el circuito ya terminado, y se ha usado para comprobar los bordes con el mismo detector en las dos fotos, en 1509 de los 1553 cortes:

- **La forma de los bordes es buena**: descontado lo que se desplaza la foto en cada zona, difieren 0,14 m de media y 0,35 m en el percentil 95.
- **La foto de 2023 está algo desplazada**: 0,5 m de media, y más de 1 m en el 15 % de la vuelta, sobre todo en 1131–1368, 2157–2286 y 4335–4548 m. El máximo es de unos 2 m. Puede ser el desnivel, que deforma el satélite.
- **La calzada sale estrecha en 900–1350 m**: 12,9 m, cuando en la aérea mide 13,6 m. En el resto la diferencia es menor (0,2 m de mediana).
- **La aérea casa mejor con el eje**: con su propio encaje por el peor punto, el centro se desviaría 1,1 m de media y 2,5 m como máximo, en vez de 1,4 y 3,3 m.
- **Cambio visto**: la isla de la horquilla está ahora pintada de rojo. Se dibuja así.

Los bordes no se han rehecho con ella. Habría que mover también las defensas, las superficies y el encaje.

### Sin usar

- **Modelo del terreno de 0,5 m** (`MDT-50cm`), con licencia CC BY 4.0. Los ficheros son de 2024 y cubren el circuito con seis teselas. Serviría para medir los peraltes y el relieve, pero el [centro de datos](https://cdd.dgterritorio.gov.pt/) pide iniciar sesión para descargarlo.

## Encaje

| | Antes | Ajuste por la media | Guardado |
|---|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 2,65 m | 2,77 m | 1,47 m |
| Desviación media del centro | 1,12 m | 1,05 m | 1,35 m |
| Desviación máxima del centro | 3,80 m | 3,26 m | 3,25 m |
| Distancia menor del eje a una línea | 3,35 m | 3,23 m | 4,53 m |

- Las tres columnas usan los 1553 cortes, incluidos los que `lineas.py encaje` descarta. Se ha guardado la que reduce el peor punto. Con los bordes definitivos, un poco más ajustados, el peor punto queda en 1,8 m (744 m, curva 3) y la distancia menor en 4,2 m.
- **Lo que queda es la forma del eje**: el centro real va unos 3 m a la izquierda entre 300 y 400 m, unos 2 m a la izquierda en la recta de meta y en 1100–1220 m, y unos 2 m a la derecha en 2115–2350 y 4230–4350 m. No se ha cambiado.
- **Salida de boxes**: el carril se une a la pista entre 240 y 300 m y su línea sigue pintada sobre la calzada hasta 359 m. El borde es la línea exterior, y la pintada se dibuja aparte.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Curva 1 | 0–438 | 1,84 → 0,54 | 16,8–18,1 | 3 | 15 | 3 |
| 02 · Curvas 2 y 3 | 438–801 | 1,59 → 0,43 | 13,1–17,0 | 6 | 19 | 12 |
| 03 · Curva 4 | 801–1272 | 1,13 → 0,34 | 12,5–13,8 | 4 | 13 | 11 |
| 04 · Curva 5 | 1272–1644 | 1,37 → 0,45 | 13,1–14,9 | 3 | 12 | 6 |
| 05 · Curvas 6, 7 y 8 | 1644–2181 | 1,22 → 0,43 | 13,2–13,9 | 8 | 21 | 11 |
| 06 · Curva 9 | 2181–2574 | 1,31 → 0,32 | 13,1–13,7 | 5 | 12 | 10 |
| 07 · Curvas 10 y 11 | 2574–2898 | 1,15 → 0,40 | 13,3–14,0 | 4 | 8 | 9 |
| 08 · Curvas 12 y 13 | 2898–3321 | 0,85 → 0,39 | 13,0–13,8 | 5 | 16 | 12 |
| 09 · Curva 14 | 3321–3771 | 1,23 → 0,44 | 13,4–14,4 | 5 | 16 | 7 |
| 10 · Curva 15 | 3771–4236 | 1,48 → 0,37 | 13,9–17,6 | 2 | 13 | 5 |
| 11 · Recta de meta | 4236–4659 | 1,29 → 0,36 | 16,8–17,2 | 1 | 7 | 3 |
| **Vuelta** | 0–4659 | **1,28 → 0,40** | | 46 | 152 | 89 |

- **Error de borde**: distancia lateral media a 704 marcas claras de la foto. Mediana final, 0,34 m; 9 quedan a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.
- **Anchura**: de 13 a 14 m en casi toda la vuelta, y de 17 a 18 m entre la salida de la curva 15 y la curva 1.
- El borde se lleva al canto interior de los pianos: el detector se iba al centro de los bloques, unos 0,4 m más afuera. Se corrigieron a mano la salida de boxes y cinco vértices (404, 734, 1461, 2088 y 2767 m).
- Las defensas se calcaron a mano sobre la foto de 2025. `cierres.py` solo deja un recodo de 563 m² tras los neumáticos de la curva 13.
- El borrador no se usó. Portimão se ha añadido después a sus muestras. Medido en Estambul, el efecto es casi nulo: cinco tramos ganan un punto de acierto, y los pianos encontrados bajan del 80 al 77 %, con el mismo acierto (97 %). Estambul no tiene grava, así que esa parte no se ha podido medir.

## Superficies

- **Grava**: las siete zonas del juego normal existen y no sobra ninguna. Faltan muchas:
  - Por fuera de la 1 a la 4 es continua (411–844 m por la izquierda), no solo en las curvas 1 y 3.
  - Por la derecha, en 821–1134 m (curva 4), 1451–1903 m (de la 5 a la 7), 2482–2720 m (de la 9 a la 10) y 2999–3292 m (de la 12 a la 13, más larga que en el juego).
  - Por la izquierda, en 1947–2242 m (de la 7 a la 8), 2708–2938 m (de la 11 a la 12) y 3422–4326 m (de la 14 al final de la 15). La curva 15 no tiene ninguna en el juego.
- **Franja de asfalto** claro entre el piano y la grava, de 5 a 20 m, en casi todas las curvas.
- **Pintura**: franja roja de 2 a 3 m por fuera de los pianos, verde junto a casi todas las curvas, isla roja en la horquilla, zona blanca en la curva 9, amarilla por dentro de la 15 y punta blanca a la salida de boxes. Son colores planos, sin rótulos.
- **Bloques naranjas** en siete vértices. En la foto tienen relieve; aquí son pintura.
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
| — | Pasarela peatonal en 842 m | Puesta, con los pilares medidos |
| — | Pórtico en 32 m | Sin poner: es la zona de boxes y el juego ya dibuja ahí el del semáforo |

- La pasarela se dibuja con y sin la reconstrucción. Cruza casi en perpendicular a la pista en ese punto (4°), aunque en curva.
- **El juego normal añade uno que no existe, en 4179 m**: el motor completa hasta tres cuando hay menos declarados, y no se puede evitar desde los datos.
- En 1708 m hay una estructura ligera sobre el camino de servicio, a la izquierda, que no cruza la pista. No se ha puesto.

**Gradas**: no se han movido. Comparadas en planta:

- **Principal**: la cubierta real va de 4374 a 87 m, a unos 20 m del eje. En el juego llega a 170 m y sobran unos 80 m.
- **Curvas 1 a 3**: las reales están detrás de la valla, de 429 a 720 m y a entre 50 y 100 m del eje. En el juego están mucho más cerca (340–480 y 700–840 m) y **pisan la escapatoria y la grava reales**. Se ve con la reconstrucción.
- **Faltan** las de fuera de la curva 8 (2100–2260 m), las curvas 9 a 11 (2540–2724 m) y las curvas 14 y 15 (3498–3910 m).
- Son descubiertas, sobre un talud. En el juego llevan techo.

**Árboles**: en el juego no hay ninguno junto a la pista, igual que en la foto. No ha hecho falta `noTreeZones`.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 11 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 96 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 100 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos en las cuatro carreras, con y sin la reconstrucción (`--sin-tramos`) | Saltos 23 y 20, frenadas 31 y 69, acelerones 82 y 69, derrapes 74 y 72, choques 1 y 2 |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | No se aplica: no hay carril de OpenStreetMap |
| Objetos en pista o escapatorias | 26: 25 son las gradas de las curvas 1 a 3 y una de la recta, y uno un pilar de la pasarela, que en la foto también está en el borde de la grava |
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
- La anchura de los pianos (1,2 a 1,4 m) y el largo de los bloques (2,4 a 2,7 m), medidos sobre una foto de 0,3 m.
- Los tonos de la pintura, que se aclaran con la luz del juego.
- La punta rayada de la entrada de boxes, que se dibuja blanca.

## Sin comprobar

- **Peraltes**: sin hacer. El modelo de alturas pide iniciar sesión. No se han estimado.
- **Relieve**: el juego tiene unos 30 m de desnivel, de una fuente poco fina. No se ha contrastado con el LIDAR. Los tramos llevan `relieveSuave`, porque hay partes próximas a distinta altura.
- El día de la foto de 2023, y los cambios posteriores a julio de 2025.
- La exactitud absoluta: la foto aérea es la mejor referencia, y frente a ella el error llega a unos 2 m.
- Las alturas y formas de los pianos, los bloques naranjas y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
