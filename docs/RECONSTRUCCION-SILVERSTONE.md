# Reconstrucción de Silverstone

Vuelta completa en 15 tramos sobre satélite, sin peraltes porque no los hay. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=silverstone`. Sin ese parámetro solo cambian los puentes y los árboles junto a la pista, de `data/visuales/silverstone.json`.

![Abbey, The Loop, Copse y Stowe, antes y ahora](visuales/silverstone/antes-despues.webp)

![Luffield, Becketts, Chapel y Vale, antes y ahora](visuales/silverstone/curvas.webp)

![A bordo, con la reconstrucción](visuales/silverstone/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=silverstone&metro=3880` (con `&original`, la versión anterior) o `/?tramos=silverstone` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar silverstone` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite del 18 de junio de 2025, de 0,34 m. Esri declara un error de posición de 8,5 m, que el encaje corrige en su mayor parte.
- **Parche bajo las nubes**: esa toma tiene nubes sobre Wellington, Woodcote, la recta National y Copse. Ahí la tapa Esri Clarity, sin fecha, anterior a 2022 por lo que se ve. Casa con la otra a unos 0,9 m. La pista se estrechó después en Wellington, Brooklands y Woodcote, así que **los bordes se leyeron en la foto de 2025**, y de Clarity salen solo las superficies de alrededor.
- **Oficiales**: el servicio de la Environment Agency tiene 39 capas de índice y ninguna ortofoto que sirva aquí. No se encontró otra foto oficial abierta. La hemeroteca de Esri (Wayback), que daría versiones fechadas, no es accesible desde la nube.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. Los enlaces (Abbey antiguo, Aintree con Becketts, The Loop con Chapel, Vale antiguo y los boxes National) se dibujan como asfalto hasta su cierre y no como escapatorias.
- **Montajes del gran premio**: no se han dibujado los camiones, las carpas ni los coches que había en pista en junio.

## Encaje

| | Ajuste automático | Guardado |
|---|---|---|
| Calzada que falta a un lado del eje, en el peor punto | 7,8 m | 6,5 m |
| Lo mismo, percentil 99 | 4,8 m | 3,5 m |
| Desviación media del centro | 1,1 m | 1,1 m |

El peor punto es Copse (3066 m): el eje del juego pasa casi por la línea interior. Es un desvío del eje, no de la foto, porque a los dos lados de la curva encaja. Fuera de Copse, el peor es de unos 3 m. El 95 % del centro queda a menos de 2,6 m.

**Concesión en Copse**: entre 3051 y 3099 m la línea interior se ha llevado hacia dentro hasta 1,3 m, para que el eje no quede fuera de la calzada. Es el único punto donde el borde no es el de la foto.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Abbey | 0–471 | 1,56 → 0,13 | 14,0–15,8 | 3 | 10 | 6 |
| 02 · Farm | 471–840 | 1,09 → 0,52 | 14,7–16,8 | 3 | 7 | 6 |
| 03 · Village, The Loop y Aintree | 840–1308 | 1,25 → 0,16 | 13,1–17,7 | 8 | 8 | 10 |
| 04 · Recta de Wellington | 1308–1683 | 1,38 → 1,06 | 11,7–13,1 | 1 | 9 | 7 |
| 05 · Brooklands | 1683–2061 | 0,95 → 0,74 | 11,7–15,4 | 3 | 4 | 9 |
| 06 · Luffield y Woodcote | 2061–2523 | 1,80 → 0,68 | 13,5–15,7 | 2 | 11 | 9 |
| 07 · Recta National | 2523–2940 | 1,18 → 0,91 | 12,0–16,0 | 2 | 12 | 4 |
| 08 · Copse | 2940–3186 | 1,14 → 0,40 | 12,4–15,6 | 3 | 4 | 6 |
| 09 · Hacia Maggotts | 3186–3429 | 1,07 → 0,82 | 14,6–16,4 | 1 | 4 | 4 |
| 10 · Maggotts | 3429–3780 | 1,23 → 0,17 | 14,1–15,9 | 4 | 4 | 5 |
| 11 · Becketts y Chapel | 3780–4242 | 1,54 → 0,20 | 14,2–16,7 | 6 | 13 | 15 |
| 12 · Recta del Hangar | 4242–4620 | 0,99 → 0,11 | 11,7–14,5 | 1 | 3 | 6 |
| 13 · Final del Hangar | 4620–5040 | 0,58 → 0,08 | 11,7–15,0 | 2 | 5 | 3 |
| 14 · Stowe y Vale | 5040–5478 | 1,35 → 0,14 | 14,6–15,8 | 3 | 11 | 4 |
| 15 · Club y meta | 5478–5886 | 1,12 → 0,18 | 14,0–16,1 | 6 | 12 | 5 |
| **Vuelta** | 0–5886 | **1,26 → 0,41** | | 48 | 117 | 99 |

- **Error de borde**: distancia lateral media a 990 marcas claras de la foto. Mediana final, 0,13 m. Mide ajuste interno, no exactitud contra el circuito real.
- 85 marcas quedan a más de 1,5 m, y están casi todas donde se esperaba: la línea antigua de Clarity en Wellington, Brooklands y Woodcote (1380–1830 y 2490–2650 m), y unas rayas pintadas dentro de la pista en Luffield (2070–2250 m).
- Las defensas y los pianos se leyeron a mano. Las superficies salen por color con `colores.py`, dentro de lo que cierran las defensas.
- **Color**: hierba, grava y asfalto se separan bien, salvo bajo nubes, sombras y velo. Ahí se han puesto a mano: Village, The Loop, Wellington, Brooklands, Luffield, Copse, la llegada a Maggotts, el Hangar y Stowe.
- El borrador se ejecutó y dejó 105 dudas. Sus pianos no servían, y las gravas solo orientaron.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. No se ha tocado el carril del juego.

- **Entrada**: por la derecha, en Vale. La línea de la pista pasa a discontinua de 5312 a 5339 m, donde otra cruza el carril. El morro empieza en 5340 m y el carril se separa de la pista. Hay un pórtico en 5359 m.
- **Muro**: de unos 5830 a 380 m, a entre 0,5 y 2 m de la línea derecha.
- **Garajes**: el edificio (The Wing) no es paralelo a la pista. El techo empieza a unos 37 m del eje en la meta y a unos 25 m en 300 m. Bajo el techo no se ven los cajones, así que el primero y el último no se han podido medir.
- **Salida**: otro muro separa el carril de la pista de 385 a 480 m. Dos líneas cruzan el carril hacia 500 m, el carril toca la pista entre 563 y 593 m y la línea interior acaba en unos 621 m.
- **En el juego**: la entrada está en 5379 m (5469 hasta diciembre de 2026) y la salida en 260 m. El carril dibujado ocupa de 5264 a 686 m.
- **Meta**: la línea de la foto está en 5871 m, unos 15 m antes del metro 0.

El muro de boxes no se ha calcado, porque el motor ya dibuja el suyo. Tampoco el muro de la salida (385–480 m) ni el principio de la valla exterior (414–492 m): por ahí pasa el carril del juego.

## Puentes, gradas y bosque

Esto lo ven todos los jugadores, salvo lo de las gradas, que no se han tocado.

| Antes | En la foto | Ahora |
|---|---|---|
| 1580 m | Puente de carretera sobre Wellington, en 1605–1620 m | 1615 m |
| 2820 m, no se dibujaba | Pórtico en 2612 m, y otro en 2863 m que solo consta en Clarity | 2612 m |
| 3400 m | Ninguno en 2025 | Quitado |
| 4560 m, no se dibujaba | Puente de carretera del Hangar, en unos 4500 m | 4499 m, con los pilares medidos. Solo se ve con la reconstrucción |
| — | Pórtico de la entrada de boxes | 5359 m |

- El de 2863 m no se ha puesto porque solo consta en Clarity.
- **Bosque**: los corredores de 2950–3850 y 4500–5150 m ponían árboles pegados a la valla. En la foto no hay ninguno: hay casas, hierba, aparcamientos y gradas. Se han quitado. Los árboles que quedan son los de la máscara de bosque de OpenStreetMap.
- **Gradas**: vistas en planta, coinciden las de Abbey, Village, The Loop, Luffield, Woodcote, Copse, Becketts y Chapel. La grande de fuera de Club, que faltaba, está puesta a mano desde el 24-12-2026 (5635–5825 m, a la izquierda). Las bajas del interior del Hangar no se han comprobado. Vienen de OpenStreetMap y no se han movido.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 15 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 83 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Carrera con parada doble y bandera roja, semilla 42 | 31 paradas, 0 contactos con muros |
| Choques entre coches en boxes | 3 con la semilla 7 y 3 con la doble parada: los mismos, en los mismos sitios, sin la reconstrucción |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | 0 |
| Objetos en pista o escapatorias | 2: el pórtico de salida (14 puntos sobre la grava, 6 m) y una defensa (1 punto, 456 m) |

Se han mirado todas las curvas en vista aérea y las principales a bordo.

## Fallos del motor, sin tocar

- **Puentes que desaparecen sin avisar**: el motor ensancha la pista en las vistas lejanas y descarta el puente si un pilar la pisaría entonces. Pasa donde la defensa está a menos de unos 14 m del eje. En Silverstone caían dos de los cuatro de `main`.
- **Vuelta a la pista tras la parada**: los coches que salen de boxes dan saltos de hasta 30 m hacia 885 m de vuelta. La herramienta cuenta 35 con la semilla 7, los mismos sin la reconstrucción.
- **Postes nocturnos**: tres quedan delante de la primera defensa (1131, 1170 y 1299 m).
- **Puentes sobre la escapatoria**: los pilares van detrás de la defensa, y el de 2612 m cruza toda la grava.

## Estimado

- El tipo de cada barrera, por su aspecto desde arriba.
- Las superficies bajo nubes y sombras, dibujadas a mano, y las que salen de Clarity, que pueden haber cambiado.
- La anchura de los pianos (1,2 a 1,7 m). El color es el que usa el juego en todo el circuito.
- Los contornos de la pintura verde de meta, Aintree y Chapel. La de los accesos de Wellington y de 2830–2855 m solo consta en Clarity y no se ha dibujado.
- El borde exterior de las escapatorias más allá de 62 m del eje (85 m en Abbey y Becketts).
- Quedan manchas pequeñas sin corregir: grava junto a los pianos de Woodcote y en el interior de Copse, y un resto del enlace antiguo en Luffield.

## Sin comprobar

- **Peraltes**: medidos el 31-12-2026 en el LIDAR de 1 m de la Environment Agency (1962 cortes, residuo mediano de 0,8 cm). **Ninguna curva llega a 2°**: el máximo es 1,8° (825 m, Farm; 840 m, Village) y la mediana de cada tramo va de 0,2 a 1,2°, que es la inclinación de desagüe. No se añade ninguno.
- **Relieve**: el del eje y el del terreno de alrededor salen de ese mismo modelo. El eje se apartaba 0,2 m de mediana y 1,7 m como mucho (2783 m, recta National); el terreno, 2,3 m de media y hasta 15 m, porque el satélite medía árboles. A bordo el cambio es sutil: el desnivel de la vuelta es de 11,3 m.
- La fecha de Clarity y los cambios posteriores a junio de 2025.
- Alturas y formas de los pianos y de las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
