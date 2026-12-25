# Reconstrucción de Lusail

Vuelta completa en 13 tramos sobre satélite, sin peraltes. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=lusail`. Sin ese parámetro no cambia nada de lo que se dibuja (ver «Puentes y gradas»).

![Curvas 1, 2, 4 y 6, antes y ahora](visuales/lusail/antes-despues.webp)

![Curvas 8, 13, 15 y 16, antes y ahora](visuales/lusail/curvas.webp)

![A bordo, con la reconstrucción](visuales/lusail/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=lusail&metro=1440` (con `&original`, la versión anterior) o `/?tramos=lusail` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar lusail` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite del 24 de septiembre de 2025, de 0,34 m. El servicio `identify` da la misma toma en los 81 puntos consultados alrededor de la vuelta, en los zooms 17, 18 y 19. Esri declara 8,5 m de error de posición, que el encaje corrige en su mayor parte.
- **Oficiales**: el centro cartográfico de Catar (CGIS) hace ortofotos de 0,2 m, pero no se encontró ninguna que se pueda usar. Consultado el 22-12-2026: el portal `data.gov.qa` no tiene ortofotos ni modelos del terreno, los servidores de mapas (`services` y `geoportal.gisqatar.org.qa`) cortan la conexión desde la nube y `gis.gov.qa` no responde. La página del geoportal carga, pero no enlaza ningún servicio de imágenes que se pueda pedir directamente. Queda por mirar a mano desde un navegador.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. Los enlaces con las otras variantes (curvas 2, 3, 4, 8 y 10) se dibujan como asfalto hasta su cierre y no como escapatorias.
- **Montajes**: a dos meses del gran premio hay carpas blancas junto al karting, coches, camiones y material suelto. No se ha dibujado nada de eso. No se ven obras en la pista ni en las escapatorias.

## Encaje

| | Antes | Ajuste automático | Guardado |
|---|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 8,8 m | 4,6 m | 3,2 m |
| Lo mismo, percentil 99 | 8,2 m | 4,0 m | 2,8 m |
| Desviación media del centro | 2,5 m | 0,9 m | 0,95 m |
| Desviación máxima del centro | 8,5 m | 4,3 m | 3,2 m |

Se ha guardado el que reduce el peor punto. El 95 % del centro queda a menos de 2,4 m. El peor punto (4893 m) está en la entrada de boxes, a la derecha de la pista. El siguiente es la curva 2, con 2,6 m. La columna «Guardado» se mide con los bordes definitivos y las otras dos con una primera detección, así que pueden variar unos decímetros.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–378 | 2,36 → 1,35 | 13,7–14,5 | 1 | 11 | 4 |
| 02 · Curva 1 | 378–900 | 1,32 → 0,83 | 11,0–14,2 | 6 | 45 | 14 |
| 03 · Curvas 2 y 3 | 900–1251 | 1,29 → 0,90 | 11,2–12,3 | 4 | 7 | 11 |
| 04 · Curva 4 | 1251–1734 | 1,42 → 1,10 | 11,7–12,3 | 5 | 58 | 13 |
| 05 · Curva 5 | 1734–2085 | 0,72 → 0,50 | 11,7–12,2 | 4 | 35 | 11 |
| 06 · Curva 6 | 2085–2451 | 0,75 → 0,27 | 11,7–12,4 | 4 | 8 | 17 |
| 07 · Curvas 7 y 8 | 2451–2973 | 0,83 → 0,71 | 11,7–12,1 | 5 | 41 | 19 |
| 08 · Curvas 9 y 10 | 2973–3339 | 0,33 → 0,39 | 11,5–12,3 | 2 | 19 | 9 |
| 09 · Curva 11 | 3339–3777 | 1,39 → 0,45 | 11,5–12,3 | 5 | 34 | 13 |
| 10 · Curvas 12 y 13 | 3777–4167 | 0,63 → 0,62 | 10,2–12,3 | 4 | 49 | 12 |
| 11 · Curvas 14 y 15 | 4167–4590 | 0,91 → 0,35 | 10,7–12,3 | 4 | 48 | 15 |
| 12 · Curva 16 | 4590–5007 | 2,10 → 0,99 | 11,1–13,8 | 3 | 32 | 12 |
| 13 · Recta de boxes | 5007–5424 | 1,34 → 0,89 | 13,5–14,2 | 0 | 13 | 4 |
| **Vuelta** | 0–5424 | **1,25 → 0,76** | | 47 | 400 | 154 |

- **Error de borde**: distancia lateral media a 513 marcas claras de la foto. Mediana final, 0,40 m. Es peor que en otros circuitos porque la medida toma marcas que no son el borde: el centro de los bloques de los pianos, que miden hasta 1,7 m, y líneas que van por fuera.
- 57 marcas quedan a más de 1,5 m, casi todas a unos 3,5 m por fuera: el canto claro de la franja pintada en la recta de meta y de 1167 a 1338 m. De 4857 a 4884 m es una línea de la entrada de boxes, dentro de la pista. Ampliada en cuatro zonas, la línea medida va sobre la blanca, y en los pianos sobre el canto interior del bloque.
- **Anchura**: unos 12 m en casi toda la vuelta y 14 m en la recta. Coincide con lo que ya tiene el juego (12 y 13 m).
- **Pianos**: 1 m de ancho en los vértices y de 1,6 a 1,7 m en las salidas, con bloques de 2,4 m. Se detectan por su alternancia.
- Las defensas se leyeron a mano. Las superficies salen por color con `colores.py`, dentro de lo que cierran las defensas.
- El borrador no se usó.

## Superficies

- **Asfalto**: se separa bien de lo demás por color. Es mucho más oscuro.
- **Grava y arena**: la arena suelta, casi blanca, se separa. La escapatoria es gris verdosa y va dibujada entera como grava. Hay zonas más oscuras (exterior de las curvas 1, 6, 8 y 11 y los márgenes de la recta) donde por el color **no se puede asegurar si es grava o asfalto viejo**.
- **Camas pintadas**: las bandas de colores con dibujo de alfombra coinciden con las gravas pintadas que cita la FIA en 2025. En el juego salen planas, como pintura, con contornos aproximados y sin el dibujo fino ni los rótulos («Qatar Airways», «Lusail»).
- **Franjas junto a los pianos**: casi toda la vuelta lleva una banda pintada de 2 a 7 m por fuera de la línea: azul, azul marino, naranja, rojo o granate. Están medidas y dibujadas.
- **Hierba artificial**: no se ve ninguna junto a la pista. Solo hay jardines fuera del circuito.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. No se ha tocado el carril del juego.

- **Entrada**: por la derecha, a la salida de la curva 16. La línea de la pista pasa a discontinua de 4859 a 4912 m. Otra línea nace dentro de la pista en 4841 m, a 2,5 m del eje, y alcanza el borde en 4912 m. Entre el carril y la pista queda una cuña granate hasta 4981 m.
- **Línea de límite de entrada**: 4988 m.
- **Muro**: de 4981 a 179 m, a unos 3 m del borde derecho.
- **Carril rápido**: de unos 4 m, entre dos líneas a 12 y 16 m del eje, medido en la salida.
- **Garajes**: el edificio va de unos 5125 a 111 m, con la fachada a unos 16 m del borde de la pista. El techo y su sombra tapan los cajones, así que el primero y el último no se han podido medir.
- **Línea de límite de salida**: 134 m.
- **Salida**: la línea izquierda entra en la pista en 219 m, llega a su centro en 253 m y lo sigue hasta 363 m. La derecha alcanza el borde en 271 m.
- **En el juego**: la entrada está 420 m antes de la meta (5004 m) y la salida en 300 m. Los garajes ocupan de 5065 a 255 m, más que los reales. No hay carril de OpenStreetMap: el juego dibuja uno paralelo a la recta.
- **Parrilla**: los cajones van de 5217 a 5418 m y la línea que los cierra está en 5420 m, casi en el metro 0. Hay otra más gruesa en 5147 m, que podría ser la de meta. No se ha comprobado.

El muro de boxes no se ha calcado, porque el motor ya dibuja el suyo. Las superficies de esa zona se cortan a 10 m del eje para no pisar el carril.

## Puentes y gradas

- **Puentes**: los dos que había (680 y 4485 m) no están en la foto y el motor no dibujaba ninguno. En la foto hay seis pórticos de estructura: 972, 1335, 2097, 3413, 3842 y 4450 m. Se han puesto los seis.
- **En el juego normal** el motor los descarta todos, así que los jugadores no ven ningún cambio. Con la reconstrucción se dibujan cuatro: 972, 1335, 2097 y 3842 m.
- Hay otro sobre la recta, en 23 m. No se ha puesto porque está junto al semáforo del juego.
- **Gradas**: coinciden la principal y la de fuera de la curva 16. No se han movido. Diferencias:
  - La principal de la foto acaba en unos 125 m. El juego seguía con gradas hasta 357 m, donde en la foto hay una explanada pavimentada: quitadas el 24-12-2026.
  - En 1185–1284 m, por dentro, el juego ponía una grada donde en la foto hay un edificio de techo oscuro: quitada.
  - Las de techo azul de las curvas 2 y 3 y la de estructura oscura de la frenada de la curva 1 están puestas (`straightStands`).

## Focos

- **En la foto** hay torres por toda la vuelta, detrás de las defensas (a 14 m de mediana). Una sola, en 3570 m, queda en línea con un hueco entre dos defensas.
- **En el juego** hay 57 focos y **40 quedan delante de la primera defensa**, casi todos a 11 o 12 m del eje, además de un poste (2989 m). No se ha arreglado.

Bases de las torres de la foto: metro de vuelta y, entre paréntesis, distancia al eje. Leídas a ojo, con unos 2 m de error. Alguna puede faltar.

- **Izquierda**: 942 (66), 990 (67), 1164 (93), 1371 (75), 1412 (65), 1485 (112), 1499 (139), 1509 (125), 1525 (122), 1539 (121), 1556 (122), 1572 (123), 1594 (123), 1614 (122), 1623 (122), 1632 (122), 1838 (43), 1882 (34), 1900 (30), 2212 (43), 2223 (56), 2258 (79), 2258 (44), 2274 (108), 2340 (103), 2358 (80), 2385 (71), 2428 (70), 2470 (71), 2510 (69), 2551 (70), 2592 (70), 2636 (67), 2679 (69), 2725 (83), 2762 (89), 2992 (41), 3013 (41), 3034 (70), 3310 (48), 3349 (38), 3391 (36), 3402 (46), 3434 (41), 3570 (122), 3580 (131), 3594 (133), 3678 (100), 3708 (84), 3723 (81), 3747 (73), 3790 (77), 3874 (87), 3910 (91), 3921 (86), 3933 (87), 3951 (86), 3963 (88), 4000 (87), 4039 (87), 4078 (88), 4119 (92), 4306 (40), 4342 (40), 4384 (40), 4425 (40), 4467 (40), 4549 (41), 4591 (43), 4632 (36), 4704 (95), 4725 (135), 4746 (127), 4768 (87), 4805 (69).
- **Derecha**: 855 (89), 873 (72), 917 (75), 963 (64), 1009 (64), 1061 (62), 1100 (51), 3440 (93), 4729 (30), 4809 (35), 4850 (40), 4897 (37).

Las torres de la recta de meta no se han anotado.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 91 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 90 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos con y sin la reconstrucción (`--sin-tramos`) | Los mismos en las cuatro carreras: 17 saltos y 15 choques entre coches |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | No se aplica: Lusail no tiene carril de OpenStreetMap |
| Objetos en pista o escapatorias | 71 avisos: 50 de focos, 16 de carteles de frenada, y pórtico de salida, boxes, coche médico, un poste y una defensa (1 punto) |

Se han mirado todas las curvas en planta o aérea y las principales a bordo.

## Fallos del motor, sin tocar

- **Focos nocturnos**: 40 torres delante de la defensa.
- **Puentes que desaparecen sin avisar**: caen los de 3413 y 4450 m aun con la reconstrucción, y los seis en el juego normal.
- **Puentes sobre la escapatoria**: los pilares van detrás de la defensa, y el de 1335 m mide más de 95 m.
- **Vuelta a la pista tras la parada**: los coches dan saltos de hasta 41 m entre 495 y 1073 m, y también cerca de 4670 m.
- **Choques entre coches en boxes**: hasta 8 por carrera.
- **Carteles de frenada** sobre las escapatorias, ya vistos en el Red Bull Ring.

## Estimado

- Si las zonas grises oscuras son grava o asfalto viejo.
- El tipo de cada barrera, por su aspecto desde arriba.
- Los contornos y colores de las camas pintadas. Los dibujos de la foto pueden repintarse cada año.
- El asfalto del enlace de la curva 3 y el anillo exterior de la curva 6, retocados a mano.
- El borde exterior de las escapatorias más allá de 118 m del eje.

## Sin comprobar

- **Peraltes**: sin hacer. No se encontró un modelo de alturas abierto de 1 m o mejor; los que aparecen son de 20 a 90 m. No se han estimado.
- **Cambios posteriores al 24 de septiembre de 2025**. Para el gran premio de ese año se anunciaron gravas nuevas a la salida de las curvas 6 y 16, por fuera de la 10 y antes en la 14. No se sabe si la foto ya las recoge todas.
- La posición de la línea de meta, y los cajones de boxes.
- Alturas y formas de los pianos y de las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
