# Reconstrucción de Austin

Vuelta completa en 13 tramos sobre ortofoto, con el peralte medido de la curva 1. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=austin`. Sin ese parámetro solo cambian los puentes y el peralte, de `data/visuales/austin.json`.

![Curvas 1, 3, 4, 11 y 12, antes y ahora](visuales/austin/antes-despues.webp)

![Curvas 2, 9, 15, 16 a 18, 19 y 20](visuales/austin/curvas.webp)

![A bordo, con la reconstrucción](visuales/austin/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=austin&metro=660` (con `&original`, la versión anterior) o `/?tramos=austin` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar austin` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, que aquí es Nearmap del 5 de noviembre de 2025, de 0,04 m y 0,14 m de error declarado. Es la misma toma en toda la vuelta: `identify` da lo mismo en 155 puntos, sobre el eje y a 150 m a cada lado.
- **Zoom**: hay teselas hasta el 20. Del 21 en adelante el servicio devuelve siempre la misma imagen sin datos. Los tramos usan el 19 (0,26 m por píxel, el máximo de las herramientas) y ocupan unos 60 MB. Las defensas, los pianos y las líneas se leyeron en el 20.
- **Alturas**: USGS 3DEP de 1 m, TX Central B1 2017, tesela x63y334, de dominio público. Cubre todo el circuito sin huecos. El vuelo es del 28 de enero al 22 de marzo de 2017. No se encontró en el USGS un modelo de 1 m posterior de esta zona.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. Los dos enlaces de las curvas 5 y 6 con la recta trasera se dibujan como asfalto hasta la barrera que los cierra, y no como escapatorias.
- **Montajes del gran premio**: no se han dibujado carpas, camiones, coches ni gradas a medio desmontar.

## Encaje

| | Ajuste automático | Guardado |
|---|---|---|
| Desviación media del centro | 1,28 m | 0,64 m |
| Lo mismo, percentil 95 | 3,67 m | 2,06 m |
| Calzada que falta a un lado del eje, percentil 99 | — | 2,8 m |
| Lo mismo, en el peor punto | — | 3,1 m |

La segunda columna es la primera medida, sin guías. La guardada usa los bordes leídos por el color de los pianos y la pintura.

El peor punto (480–570 m) no es un error del eje: la línea que separa la salida de boxes estrecha ahí la pista por la izquierda. Los siguientes sí son del eje del juego, que ataja por dentro: curva 19 (5040 m, 2,8 m), curva 9 (1980 m, 2,6 m) y curva 15 (4230 m, 2,4 m). No se ha cambiado.

**Concesiones en los bordes**: por dentro de la curva 11 (2563–2609 m) la línea se ha redondeado hasta unos 2 m, porque el quiebro real es más brusco de lo que admite la malla. Donde la salida de boxes se une a la pista (549–592 m), el borde pasa de una línea a otra en unos 40 m, y en la foto es un corte recto.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Meta y subida | 0–417 | 1,02 → 0,11 | 15,3–15,7 | 1 | 5 | 3 |
| 02 · Curva 1 | 417–813 | 1,99 → 0,25 | 13,7–29,0 | 4 | 14 | 8 |
| 03 · Curva 2 | 813–1218 | 0,80 → 0,25 | 12,9–13,7 | 5 | 39 | 6 |
| 04 · Eses: curvas 3 a 6 | 1218–1683 | 0,81 → 0,21 | 12,2–13,9 | 5 | 39 | 12 |
| 05 · Curvas 7 a 9 | 1683–2124 | 0,87 → 0,18 | 12,9–13,6 | 6 | 21 | 13 |
| 06 · Curva 10 | 2124–2505 | 0,64 → 0,16 | 13,1–16,6 | 3 | 20 | 6 |
| 07 · Curva 11 | 2505–2994 | 0,79 → 0,18 | 14,2–24,5 | 4 | 13 | 8 |
| 08 · Recta trasera | 2994–3390 | 0,68 → 0,13 | 14,3–15,1 | 1 | 6 | 3 |
| 09 · Curva 12 | 3390–3846 | 0,68 → 0,20 | 15,0–23,9 | 5 | 16 | 9 |
| 10 · Curvas 13 y 14 | 3846–4203 | 0,87 → 0,21 | 13,0–16,9 | 7 | 20 | 11 |
| 11 · Curva 15 | 4203–4677 | 1,09 → 0,28 | 12,9–18,4 | 6 | 46 | 12 |
| 12 · Curvas 16 a 18 | 4677–5133 | 1,09 → 0,17 | 13,0–14,7 | 6 | 52 | 8 |
| 13 · Curvas 19 y 20 | 5133–5508 | 0,68 → 0,16 | 14,1–22,5 | 3 | 20 | 7 |
| **Vuelta** | 0–5508 | **0,91 → 0,19** | | 56 | 311 | 106 |

- **Error de borde**: distancia lateral media a 971 marcas claras de la foto. Mediana final, 0,14 m. Mide ajuste interno, no exactitud contra el circuito real. 7 marcas quedan a más de 1,5 m.
- El ancho crece en las curvas 1, 11, 12 y 20 porque se mide sobre la normal del eje, que ahí va en diagonal.
- Las defensas se calcaron a mano. Los pianos y la banda roja y verde de fuera de la línea se detectaron por color y se revisaron. Las superficies salen con `colores.py`, dentro de lo que cierran las defensas.
- **Color**: con los colores tomados de unos 190 puntos de la foto, la hierba seca, la grava, el asfalto y la pintura se separan bien. Se corrigieron a mano las sombras, el enlace de las curvas 5 y 6 y los accesos de hormigón.
- `colores.py` tiene dos opciones nuevas: `finas`, para conservar franjas y estrellas, y `alisar`, para que los contornos no salgan dentados. Solo actúan si el fichero las pide.

## Peralte

| Metros | Peralte | Rampa |
|---|---|---|
| 574–738 (curva 1) | 3,8°, hacia el interior | 33 m |

- La medida es limpia: el residuo de cada corte es de 0,4 cm de mediana y 0,8 cm en el percentil 90.
- Solo la curva 1 pasa de 2° (4,6° en el pico). El resto de la vuelta queda por debajo de 1,8°, que es la pendiente de desagüe, y el juego no la dibuja.
- El error final frente a lo medido es de 1,3° de media y 1,8° como máximo.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. Los laterales son metros desde el eje, negativos a la izquierda. No se ha tocado el carril del juego.

- **Entrada**: por la izquierda, antes de la curva 20. La línea de la pista pasa a discontinua de unos 5112 a 5283 m, donde otra cruza la pista y el carril. Ahí se separa y pasa por dentro de la curva 20, a más de 50 m del eje.
- **Líneas que cruzan el carril**: 5422 y 5468 m a la entrada, y 397 m a la salida. Por su sitio, 5422 y 397 m parecen las de límite de velocidad, pero en la foto no se distingue cuál es.
- **Muro**: empieza en una punta redondeada en 5395 m y acaba en 433 m. Va de −12 m del eje al principio a −8 m al final.
- **Carril**: el rápido queda entre −11 y −15 m, y el de trabajo entre −15 y −19 m, medido entre 220 y 360 m.
- **Garajes**: el techo del edificio va de unos 5 a 366 m, con el frente a unos 30 m del eje en 300 m. Bajo el techo no se ven los cajones, así que el primero y el último no se han podido medir.
- **Salida**: desde 433 m el carril va pegado a la pista, separado por una línea continua, hasta que otra cruza toda la pista en 568 m.
- **En el juego**: la entrada está en 5088 m y el carril dibujado va de 5130 a 636 m.
- **Garajes y salida, en su sitio desde el 31-12-2026 (cambia los resultados)**. Los garajes van de 5 a 366 m, lo que mide el edificio en la foto. Antes iban de 5410 a 290, aunque la simulación los cortaba en 258: exige 42 m entre el último garaje y la salida, que estaba en 300. La salida pasa a 468 m, donde acaba la punta que separa el carril de la pista. No es la línea de 568 m: con ella, el coche dibujado volvía a la pista 2,4 s por detrás de la simulación, y el margen es de 2,2. La fila dibujada ya no se separa de la de la simulación (`pitBoxVisual`, quitado).

| Garajes y salida | Antes | Ahora |
|---|---|---|
| Pole simulada, mediana de 6 semillas (real: 94,035 s) | 94,28 s | 94,39 s |
| Adelantamientos por carrera, 96 carreras (semillas 101–196) | 76,1 | 73,4 |
| Tiempo perdido por parada, con 2,4 s parado | 21,5 s | 21,5 s |
| De la entrada al cajón, primer y último equipo | 12,7 y 27,2 s | 14,1 y 28,9 s |
| Espera por el compañero y por el tráfico, media por parada | 0,07 y 0,03 s | 0,06 y 0,24 s |
| Ocho carreras en 3D con parada doble y bandera roja, dos sin la reconstrucción | 0 contactos con muros | 0 contactos con muros |

- **Meta**: la línea de la foto está unos 7 m después del metro 0.

## Puentes y gradas

Lo de los puentes lo ven todos los jugadores. Las gradas no se han tocado.

| Antes | En la foto | Ahora |
|---|---|---|
| 2860 m, no se dibujaba | Ninguno | Quitado |
| 4415 m, no se dibujaba | Pasarela en 4499 m | 4500 m, con los pilares medidos |
| 315 m, puesto por el motor | Pórtico de salida en 329 m | 329 m, con los pilares medidos: a 8,9 m por la izquierda, sobre el muro de boxes, y a 16,4 por la derecha |
| — | Pórtico tras la curva 1, en 760 m | 756 m. Solo se ve con la reconstrucción |
| — | Pasarela en 1139 m | 1139 m, con los pilares medidos |
| — | Pórtico en 2411 m | 2411 m |

- Los pórticos de 1585, 2167 y 3380 m también llevan los pilares medidos. El de 3380 m solo se ve con la reconstrucción. Queda sin poner el de 5234 m, que solo cubre media pista.
- **Gradas**: vistas en planta, coinciden la de la recta de meta, la de la curva 1, la descubierta de la curva 12 y las dos de la 15. Las de las curvas 2 y 9 y las del interior de la 14 se estaban montando o desmontando en la foto, y no se han tomado por fijas.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 93 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Carrera con parada doble y bandera roja, semilla 42 | 52 paradas, 0 contactos con muros |
| Choques entre coches | 0, 5 y 7 en las tres carreras. Los mismos sin la reconstrucción |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | 0 |
| Objetos en pista o escapatorias | 1: el edificio de boxes del juego pisaba la escapatoria interior de la curva 20 (39 puntos, 5397 m). Desde el 31-12-2026 empieza en la recta |

Se han mirado todas las curvas en planta o en vista aérea y las principales a bordo. En la subida a la curva 1, la pista, las escapatorias y las defensas siguen el terreno.

## Fallos del motor, sin tocar

- **Saltos al volver de boxes y en la entrada**: en las tres carreras hay de 49 a 63 saltos de hasta 14 m, hacia 660 y 5043 m. Son idénticos con y sin la reconstrucción.
- **Puentes que desaparecen sin avisar**: los dos que había en `main` no se dibujaban nunca. El motor añade puentes automáticos solo si hay menos de tres declarados, así que declarar tres que descarta deja el circuito sin ninguno.
- **Árboles junto a la valla**: el motor siembra árboles pegados a la recta trasera y a las eses, donde en la foto hay hierba y aparcamiento. No hay opción en los datos para quitarlos.
- **Objetos ante la primera defensa**: una pantalla en 4263 m y un poste nocturno en 4026 m.

## Estimado

- El tipo de cada barrera, por su aspecto desde arriba.
- La anchura de los pianos (1,05 m). El color es el que usa el juego en todo el circuito. En la foto son rojos y blancos, sin azul.
- La anchura de la banda pintada de fuera de la línea, 2,8 m en casi toda la vuelta.
- El dibujo de las estrellas pequeñas, que a 0,26 m por píxel pierden puntas, y el contorno fino de las grandes, que no se ha dibujado.
- Las superficies puestas a mano bajo sombras y pasarelas.

## Sin comprobar

- Las obras posteriores a 2017 que afecten al peralte. La foto muestra parches de asfalto nuevos, pero no hay otro modelo de alturas con el que comparar.
- Alturas y formas de los pianos y de las defensas.
- El primer y el último cajón, y cuáles son las líneas de límite de velocidad.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 0,73 a 1,55. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 55 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 56,5 (± 3,3) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
