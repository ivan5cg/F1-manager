# Reconstrucción de Montreal

Vuelta completa en 11 tramos, con dos fotos. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=montreal`. Sin ese parámetro cambian los puentes, las zonas sin árboles y las gradas, escapatorias y defensas de las primeras curvas y la horquilla, de `data/visuales/montreal.json`.

![Curvas 1 y 2, 6, 8 y 9, horquilla y chicane final, antes y ahora](visuales/montreal/antes-despues.webp)

![Vista general, boxes y las demás curvas](visuales/montreal/curvas.webp)

![A bordo: curvas 1, 2, 3, 5, 6, 8, horquilla, chicane final y Muro de los Campeones](visuales/montreal/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=montreal&metro=3960` (con `&original`, la versión anterior) o `/?tramos=montreal` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar montreal` las descarga.

## Fuentes

| | Principal | Contraste |
|---|---|---|
| Foto | Esri World Imagery, satélite WV02 (Vantor, Vivid Advanced) | Imagen aérea continua del Gobierno de Quebec, © CMM |
| Fecha | 28 de mayo de 2025 | Primavera de 2022 |
| Detalle | 0,5 m | 0,1 m |
| Para qué | Líneas, pianos, muros montados y superficies | Posición, bordes bajo los árboles y muros fijos |

- **Por qué dos.** La de Quebec es mejor (más nítida y sin hojas), pero es anterior al montaje de 2022: no se ven las líneas pintadas y los muros de la chicane están a medio poner. La de Esri es de dos semanas antes del gran premio de 2025, ya casi montado.
- **Casadas entre sí.** La de Esri estaba 2,4 m al norte en toda la vuelta y hasta 0,9 m de lado hacia 1155 m. `rectifica-montreal.json` la lleva a la de Quebec: donde la medida es clara, el desfase queda por debajo de 0,2 m salvo entre 480 y 800 m, 975 m, 1785–2115 m y la chicane final (hasta 0,8 m).
- **Otra oficial**, sin usar: la mosaica descargable de Quebec (20 cm, CC BY 4.0) es del verano de 2018, con hojas. No se ha encontrado una ortofoto propia de la ciudad de Montreal.
- **Licencias.** La fecha y el autor de la foto de 2022 salen del índice oficial (`Index_Imagerie_GQ`), que no dice su licencia. Ninguna de las dos se guarda en el repositorio.
- **Obras.** No se ven obras en la pista en ninguna de las dos. Lo que hay es material del montaje, que no se ha dibujado: gradas apiladas en la curva 6, bloques en la chicane, camiones y vallas sueltas.
- **Variante**: la de Gran Premio, igual en las dos fotos.

## El eje no se ha tocado

| | Antes del encaje | Guardado |
|---|---|---|
| Desviación media del centro | 2,1 m | 0,4 m |
| Percentil 95 | 4,1 m | 1,0 m |
| Máximo | — | 2,5 m (2717 m, fuera de la horquilla) |
| Más de 3 m | — | **0 % de la vuelta** |

No llega al 10 % acordado para corregirlo, así que los resultados de Montreal son los mismos. `examinar` no pidió nada antes de anotar. El ancho real medio es de 10,6 m y el del juego, de 9,7 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y curvas 1 y 2 | 0–462 | 0,98 → 0,44 | 9,6–14,2 | 3 | 7 | 11 |
| 02 · Curvas 3 y 4 | 462–828 | 0,89 → 0,18 | 9,3–10,7 | 4 | 1 | 5 |
| 03 · Curva 5 | 828–1167 | 0,78 → 0,34 | 9,1–9,9 | 2 | 0 | 4 |
| 04 · Curvas 6 y 7 | 1167–1590 | 0,69 → 0,19 | 9,5–11,0 | 3 | 5 | 13 |
| 05 · Recta hacia la curva 8 | 1590–1989 | 0,86 → 0,22 | 9,5–13,1 | 0 | 1 | 4 |
| 06 · Curvas 8 y 9 | 1989–2313 | 1,69 → 1,26 | 9,4–12,2 | 2 | 3 | 9 |
| 07 · Curva 10, la horquilla | 2313–2790 | 1,06 → 0,55 | 9,5–14,5 | 2 | 4 | 8 |
| 08 · Recta del Casino, principio | 2790–3144 | 0,51 → 0,12 | 9,8–13,1 | 1 | 4 | 6 |
| 09 · Recta del Casino, centro | 3144–3573 | 0,31 → 0,20 | 9,5–12,4 | 0 | 4 | 5 |
| 10 · Curvas 13 y 14 y Muro de los Campeones | 3573–3984 | 0,76 → 0,16 | 9,4–11,8 | 2 | 5 | 11 |
| 11 · Recta de meta | 3984–4359 | 0,71 → 0,40 | 11,1–11,6 | 1 | 5 | 6 |
| **Vuelta** | 0–4359 | **0,78 → 0,33** | | 20 | 39 | 82 |

- **Error de borde**: distancia lateral media a 644 marcas claras de la foto. Mediana final, 0,10 m. Mide ajuste interno, no exactitud contra el circuito real.
- **31 marcas quedan a más de 1,5 m, y todas son el muro**: va en paralelo a la línea y la herramienta lo toma por ella. Pasa sobre todo de 2130 a 2382 m, y de ahí el 1,26 del tramo 06.
- **Pianos**: 17 en la pista; la tabla cuenta dos veces los partidos por una costura. La línea va al canto interior de los bloques.
- **Defensas y superficies** calcadas a mano. El borrador automático no se usó.

## Muros

- **Ninguno pisa la calzada.** El más próximo está a 0,32 m de la línea (recta del Casino, por la izquierda, hacia 3430–3480 m), y el siguiente a 0,39 m (izquierda, 1000–1140 m). Son así en la foto.
- **Ninguno pisa el carril de boxes.** El más próximo al centro del carril está a 2,9 m.
- **Muro de los Campeones**: de 3952 a 4040 m por la derecha. La parte de 3952 a 3984 m va acolchada, y entre la línea y el muro hay asfalto pintado de verde, de 2,3 a 3,1 m.
- **Chicane final**: el muro de dentro se ha puesto como en la foto de 2022, con los bloques ya presentados. En la de 2025 aún no estaba entre 3915 y 3929 m.

**Barreras sin calcar**: dos de la isla entre la chicane y los boxes, un murete en 4035 m y el lateral de una valla en 4015 m. El carril del juego pasa por dentro de esa isla y el real la rodea. La valla de neumáticos que la cruza en 4012 m lleva un hueco de unos 6 m por lo mismo.

## Superficies

- **No hay grava** en ninguna de las dos fotos. En el juego normal **sobraba** la zona de 295–420 m (izquierda), que es hierba; desde 345 m se quitó el 31-12-2026. La de 2640–2780 m, de 34 m, se quitó el 31-12-2026 (ver «Gradas de la horquilla»).
- **Escapatorias de asfalto**: dentro de las curvas 1 y 2, fuera de la 6, fuera de la 8, tras la horquilla y la isla de la chicane final. El juego normal pone una por la izquierda, que no existe, en 295–345 m.
- **Curva 9**: la parte de dentro era un aparcamiento asfaltado en 2022 y es hierba en 2025. Se ha puesto hierba.
- **Franjas junto al muro**: el color dice cuáles son asfalto (511–760, 970–1141, 1911–2022, 3204–3495 y la recta de meta por la izquierda; 1396–1509, 1874–2010, 2937–2986 y 3090–3291 m por la derecha). Las demás son hierba.
- **Pintura**: roja junto a la salida de boxes (81–187 m) y tras el piano de la curva 6. Colores lisos.

## El carril de boxes real

En metros de vuelta del juego. No se ha tocado el del juego.

- **Entrada**: sigue recta en la chicane. La línea que la separa empieza en 3897 m.
- **Muro**: empieza en 4014 m y acaba en 80 m. El carril va a unos 9–13 m del eje.
- **Salida**: por detrás de la curva 1, y se une a la pista entre 315 y 370 m, por fuera de la 2.
- **En el juego**: la entrada (3898 m) coincide con la real. El carril sale de la isla antes de rodearla, y el muro dibujado y los garajes llegan a 145 m, unos 65 m más que el muro real: pisan la zona pintada de rojo.

## Puentes, árboles y gradas

Lo ven todos los jugadores. Sustituyen a los de 1960 y 3320 m; este último no existe.

| Metro | Qué es | Pilares (m a la derecha / a la izquierda) |
|---|---|---|
| 485 | Pasarela | 13 / 17 |
| 872, 1110, 1511, 3117, 3428 | Pórticos | Los coloca el juego |
| 1931 | Puente de la Concorde, de unos 30 m de fondo. Se dibuja como puente de carretera (`width`) | Los coloca el juego |
| 2241 | Pasarela del gran premio | 23 / 20 |
| 2427 | Pasarela | 23 / 23 |
| 3031 | Pasarela del gran premio | 13 / 16 |
| 3727 | Pasarela | 23,5 / 10,5 |
| 4071 | Pórtico. Se dibuja en voladizo: el pilar izquierdo, sobre el muro de boxes, invadía el carril | 23 / 7,8 (sin pilar) |

- Los 12 se dibujan con y sin la reconstrucción. El pórtico de meta (9 m) no se ha puesto porque el juego ya pone el suyo.
- **Árboles**: `noTreeZones` donde el motor los sembraba dentro de las escapatorias (715–800 y 2015–2150 m, izquierda; 1240–1395 m, derecha), en la isla de la chicane y en el interior de la horquilla (2575–2605 m, derecha).
- **Gradas**: fuera de la horquilla y las primeras curvas, el juego pone las suyas (OpenStreetMap y `grandstands`).

## Gradas y defensas sin reconstrucción (31-12-2026)

![Primeras curvas y horquilla sin reconstrucción, antes y ahora](visuales/montreal/horquilla-gradas.webp)

Medidas en la foto de 2022 (0,1 m por píxel en origen, leída a zoom 19) y contrastadas con la de 2025. La separación es desde el eje del juego.

| Grada | En la foto | En el juego | Antes |
|---|---|---|---|
| Oeste, junto a la entrada | 2632–2689 m, 62 × 9–13 m, de 10 a 23 m | 62 × 12 m, 2632–2689 m, de 11 a 23 m (1-1-2027; antes, 48 m de largo) | No estaba |
| Este, junto a la salida | hasta 2825 m, 136 × 29 m, delante de 11 a 17 m | 136 × 29 m, hasta 2819 m, delante de 11 a 19 m (1-1-2027; antes, 92 m de largo) | 113 × 24 m, delante a 47–60 m y con la trasera en el agua |
| Primeras curvas, junto al río (396 m) | unos 82–92 × 28 m | 82 × 19 m, delante a 5,5 m de la pista y 0 % sobre el agua | Retirada 15 m, con el 25 % sobre el agua dibujada |

- **La causa era la escapatoria, no el río.** El motor retira la grada que queda dentro de la escapatoria: 34 m de `runoffZones` en la horquilla y unos 20 m automáticos en las primeras curvas. El agua del juego sí está más cerca que la de OpenStreetMap (su rejilla es de 53 m), pero en su sitio ninguna grada la toca. No se ha tocado el agua ni el terreno.
- **Las dos gradas del metro 354 y 396** se sustituyen por `straightStands`: la de 354 es una copia exacta de la de OpenStreetMap, para que se procese después de la de 396. El fondo de esta se recorta a 19 m porque los últimos 3 m pisaban el agua dibujada, que no coincide con la del entorno (hasta unos 26 m).
- **Escapatoria**: 0 en 345–480 m y en 2600–2840 m por la izquierda, salvo 47 en 2707–2710 m. La defensa se coloca con `wallMargins`.
- **El largo, completo desde el 1-1-2027.** El motor descartaba sin avisar una grada recta que compartiera metros de pista con otra del mismo lado, y en la horquilla los comparten aunque estén a 90 m (la del norte ocupa 2682–2729 m). Ahora una grada medida (`straightStands`) solo se descarta si pisa de verdad a otra (`seTocanPlantas`). En los otros nueve circuitos que las usan salen las mismas.
- El juego las dibuja con cubierta y la del oeste es descubierta.

Defensa de fuera sin reconstrucción, en metros desde el borde del asfalto (la real, la calcada en los tramos):

| Metro | Real | Juego |
|---|---|---|
| 330 · 360 · 400 · 440 · 480 | 10,9 · 11,2 · 5,5 · 4,7 · 4,8 | 16,7 · 12,2 · 8,8 · 4,3 · 3,9 |
| 2620 · 2650 · 2680 | 3,9 · 3,5 · 3,7 | 3,4 · 3,4 · 3,9 |
| 2700 · 2710 (vértice) | 48,8 · 57,5 | 29,5 · 33,9 (máximo 36,2 en 2704) |
| 2730 · 2770 · 2800 · 2840 | 3,7 · 1,2 · 5,8 · 9,2 | 9,3 · 2,2 · 5,3 · 8,1 |

- **La plaza del vértice**: en la ortofoto es un rectángulo asfaltado entre los edificios, con la defensa a 48,8–57,5 m. El juego dibuja un lóbulo redondeado que llega a 36 m: le faltan unos 13–24 m de fondo y las esquinas, y a 2730 m queda 5,6 m más ancho que el real.
- **Cómo se abre**: `suavizarMuro` deja que la escapatoria y el margen se separen, cada uno, 0,72 m por metro de pista; sumados abren el lóbulo sin mover las gradas, que solo miran la escapatoria. Más escapatoria es posible, pero la grada este queda al límite (a 1,7 m de la defensa). Con la reconstrucción la defensa es la calcada y no cambia.
- En el editor no quedan solapes: la defensa de la izquierda va en dos tramos, 2810–2860 m (6,6) y 2878–3840 m (−1,4). Siguen los avisos de margen negativo junto al piano, que no impiden guardar.

## El río

La malla de relieve de los tramos es rectangular y tapaba el agua con hierba. Los perfiles con `"orilla":true` la bajan donde el entorno marca agua. Es una opción nueva del motor que solo lleva Montreal. Se probó en Interlagos, junto a su lago, y dejaba un pliegue, así que ahí no se usa y sigue igual.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 11 tramos, 0 incidencias |
| Carrera completa, semilla 42 | 42 paradas, 0 contactos con muros. 1 salto y 2 choques entre coches, los mismos sin la reconstrucción |
| Con parada doble y bandera roja, semillas 42 y 7 | 70 paradas, 0 contactos con muros |
| Choques entre coches en esas dos | 13 y 2, los mismos sin la reconstrucción |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | 0 |
| Control de los 31 circuitos | Ningún fallo nuevo |
| Objetos en escapatorias | El edificio y la calle de boxes del juego, sobre la isla y la zona roja |

Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes entera y la vista general.

## Estimado

- **La línea derecha de 1880 a 1945 m**, junto al puente de la Concorde y debajo: en recta entre lo que se ve a cada lado. No se distingue pintura y el asfalto sigue hasta el muro.
- **Bordes tapados por árboles en la foto de 2025**, por la derecha: 585–613, 906–926, 1024–1100, 1112–1200, 1462–1478, 1520–1575, 1590–1642, 1762–1792, 1816–1875 y casi todo de 2095 a 2495 m. Salen de la de 2022, donde se ve el asfalto pero no la línea: se ha puesto unos 0,3 m por dentro.
- **Entre 1520 y 1575 m** la sombra de los árboles tapa el borde también en la de 2022: está en recta.
- El muro de la derecha entre 787 y 801 m, bajo los árboles.
- El tipo de cada barrera, por su aspecto desde arriba, y el ancho de los pianos que en 2025 se ven con halo rojo (curvas 6, 7, 13 y 14).

## Sin comprobar

- Si algún coche sale de la calzada: `comprobar` ya no lo cuenta. El juego usa 9,7 m de ancho y la calzada dibujada tiene 10,6 m, con el centro a 1 m como mucho en el 95 % de la vuelta.
- Los cambios posteriores a mayo de 2025.
- **Peraltes**: medidos el 24-12-2026 en el LIDAR de 1 m de Canadá (residuo de 1 cm). Ninguna curva llega a 2°, así que no se ha puesto ninguno.
- Las alturas y formas de los pianos y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Guardar desde el editor (31-12-2026)

El editor no dejaba guardar porque el quinto `wallMargins` (3945–4050 m) daba error «sobre la pista». Ahora el quinto `wallMargins` (3945–4050 m) pasa de -1,8 a -1,5 m.

- El editor estima el hueco con el ancho medio. El 3D usa el ancho local y 0,08 medias anchuras menos, así que estos márgenes siguen pidiendo la defensa sobre el asfalto y el 3D la deja a 0,42 m del piano, igual que antes.
- Comprobado: con y sin reconstrucción, carrera con semilla 42, dobles paradas y bandera roja idéntica a la de los datos anteriores y sin contactos con muros. Sin medir en un móvil.
