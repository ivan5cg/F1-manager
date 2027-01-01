# Reconstrucción de Yas Marina

Vuelta completa en 13 tramos sobre satélite. El eje y el relieve no cambian. Los jugadores los ven desde el 23-12-2026 (`ACTIVADOS`). Con «Circuitos detallados» apagado también cambian el lado de los boxes, los pórticos, las gradas y el sitio del hotel.

![Curvas 2, 5, 6, 7, 11 a 14 y 16, en el circuito normal y con la reconstrucción](visuales/yasmarina/antes-despues.webp)

![Vista general y curvas 1, 9, 10, 11, 15 y 16](visuales/yasmarina/curvas.webp)

![A bordo: túnel de boxes, y curvas 2, 9 y 13 de noche](visuales/yasmarina/a-bordo.webp)

## Los boxes pasan a la derecha

El juego los tenía a la izquierda de la recta. En la foto están a la derecha, en el edificio sur, el que da al puerto. Decidido por Iván el 23-12-2026. **Lo ven todos los jugadores.**

| | En la foto | En el juego, ahora |
|---|---|---|
| Entrada | Por la derecha: una línea separa el carril en 4925 m y la isla empieza en 4977 m | Por la derecha. El carril se separa en 4921 m; la simulación sigue entrando en 4865 m |
| Garajes | Desde unos 5135 m hasta el final de la recta | De 5135 a 195 m desde el 31-12-2026 (antes, desde 5065) |
| Túnel | Baja por la derecha pasada la recta, cruza bajo la curva 1 y reaparece a la izquierda | Baja en 226–249 m, cruza bajo la pista y sale en 329–352 m |
| Unión con la pista | Por la izquierda, en 620 m | Por la izquierda, en 620 m |

- Tras el túnel, el carril se abre 6,5 m para pasar por detrás de la defensa y vuelve a pista en los últimos 57 m.
- **La simulación también sale en 620 m desde el 31-12-2026 (cambia los resultados)**. Antes salía en 300. En la foto, la punta de la isla pintada que separa el carril acaba en unos 617 m. El tiempo perdido por parada (`perdida`) no cambia: el motor alarga lo que dura la calle.
  - `boxes.salidaLenta`, 1,5 s: el motor supone que tras los garajes se acelera en recta. Por el túnel, el coche dibujado tarda como poco 11,9 s desde el último cajón, y el reparto le daba 10,6. Ese tiempo se quita de la entrada, donde sobraba.
  - `boxes.fila`, 430 m antes de la salida (190 m): la bandera roja formaba la fila junto a la salida. Con la salida en 620 m quedaba dentro del túnel y del carril estrecho, con hasta 87 choques dibujados. Ahora para en la línea de fin de límite, antes del túnel.
- **Los garajes empiezan en 5135 m, como el edificio en la foto (5133), desde el 31-12-2026.** Siguen acabando en 195 m, aunque el tejado llega a 207: debajo no se ven los cajones, y el túnel empieza en 226.

| Garajes y salida | Antes | Ahora |
|---|---|---|
| Pole simulada, mediana de 6 semillas (objetivo: 84,43 s) | 84,42 s | 84,43 s |
| Adelantamientos por carrera, 96 carreras (semillas 101–196) | 17,6 | 16,9 |
| Tiempo perdido por parada, con 2,4 s parado | 22,0 s | 22,0 s |
| De la entrada al cajón, primer y último equipo | 9,9 y 26,9 s | 12,7 y 26,8 s |
| Carreras en 3D con parada doble y bandera roja, 14 semillas: choques dibujados, media | 9,9 | 7,0 |
| Contactos con muros en esas carreras | 0 | 0 |

- **El túnel cruza de verdad.** Es `pitTunnel.cruce` en `data/visuales/yasmarina.json`: los metros entre los que el carril pasa de un lado al otro. Bajo la calzada va siempre a más de 1,9 m de profundidad, y lo comprueba un test.
- **Simulación**: `boxes.lado` es «derecha» y hay un campo nuevo, `boxes.ladoSalida`, «izquierda». Los coches se colocan a la derecha antes de entrar y salen por la izquierda.
- **Los resultados de Yas Marina cambian con la misma semilla**, pero la media casi no se mueve:

| | Antes | Ahora |
|---|---|---|
| Pole simulada menos la real, mediana de 10 fines de semana | −0,35 s | −0,31 s |
| Adelantamientos por carrera, 18 carreras (objetivo: 30) | 21,8 | 22,9 |

No se ha recalibrado: la pole ya salía unos 0,3 s rápida antes del cambio, y la calibración general queda para cuando acaben los circuitos.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=yasmarina&metro=1338` (con `&original`, el circuito normal) o `/?tramos=yasmarina` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar yasmarina` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite del 18 de octubre de 2025, de 0,46 m, según los datos con los que se encargó el trabajo. Sus condiciones no permiten redistribuirla: no se guarda en el repositorio.
- **Variante**: la de Gran Premio. Los enlaces con otras pistas se dibujan como asfalto, y los bordes siguen la línea del trazado actual.

## Encaje

| | Antes | Guardado |
|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 4,0 m | 3,3 m |
| Desviación del centro, con los bordes definitivos | | media 0,66 m · p95 1,56 m · máximo 2,57 m (2772 m) |
| Más de 3 m del centro | | **0 % de la vuelta** |

No llega al 10 % acordado, así que el eje no se ha tocado y no ha hecho falta recalibrar. El ancho real medio es de 13,9 m y el del juego, de 12,8 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y curva 1 | 0–408 | 1,14 → 0,48 | 13,6–14,8 | 3 | 14 | 4 |
| 02 · Curvas 2 a 4 | 408–825 | 1,99 → 1,63 | 13,2–14,7 | 2 | 36 | 11 |
| 03 · Recta hasta la curva 5 | 825–1212 | 1,05 → 0,72 | 13,2–14,0 | 8 | 38 | 4 |
| 04 · Curva 5 (horquilla) | 1212–1626 | 1,38 → 0,91 | 13,5–20,3 | 7 | 38 | 8 |
| 05 · Primera recta larga, principio | 1626–2034 | 0,59 → 0,30 | 13,4–14,0 | 8 | 41 | 7 |
| 06 · Primera recta larga, final | 2034–2439 | 0,78 → 0,28 | 13,3–14,0 | 2 | 19 | 8 |
| 07 · Curvas 6 y 7 | 2439–2904 | 1,16 → 0,36 | 13,4–15,4 | 6 | 47 | 20 |
| 08 · Segunda recta larga | 2904–3249 | 0,61 → 0,12 | 13,3–13,6 | 0 | 22 | 7 |
| 09 · Curva 9 | 3249–3666 | 1,21 → 0,46 | 13,5–18,5 | 4 | 14 | 8 |
| 10 · Curva 10 | 3666–4062 | 1,20 → 0,63 | 13,4–14,6 | 3 | 21 | 17 |
| 11 · Curvas 11 a 13 | 4062–4407 | 1,06 → 0,41 | 11,3–16,5 | 8 | 30 | 7 |
| 12 · Hotel, curvas 14 y 15 | 4407–4845 | 1,95 → 0,50 | 11,3–18,4 | 5 | 27 | 8 |
| 13 · Curva 16 y recta de meta | 4845–5286 | 1,50 → 0,38 | 13,5–15,6 | 3 | 24 | 11 |
| **Vuelta** | 0–5286 | **1,20 → 0,54** | | 59 | 371 | 120 |

- **Error de borde**: distancia media a 910 marcas claras de la foto; mediana final, 0,23 m. 112 marcas quedan a más de 1,5 m. Casi todas son la segunda línea blanca de la banda azul, que va de 1,6 a 2 m por fuera del borde. Por eso el tramo 02 da 1,63 m: ampliado, el borde va sobre la primera línea.
- **Bordes**: el detector acertó la línea en casi toda la vuelta. Se afinaron al canto interior, con correcciones a mano en la horquilla, las curvas 6, 12 y 14, y 4776–4932 m.
- **`anchoMax`**: 21 m en la curva 5, 19 en la 9 y la 14, y 18 en la 13. La foto confirma 20,3, 18,5, 18,4 y 16,5 m.

## Superficies y defensas

- **Azul**: dos tonos planos, uno vivo (curvas 5, 9, 11, 12 y 15) y otro claro (1 a 4, 6, 7 y 16). No se dibujan las bandas de varios tonos, los rótulos ni el dibujo de la curva 9.
- **Banda azul con doble línea** junto a la pista, donde no hay piano.
- **Crema**: explanadas claras junto a las curvas 2, 10, 13 y 14. No se sabe si son pintura, hormigón o arena; van planas.
- **Césped** de los tramos solo dentro de las defensas. Lo de fuera es el decorado de abajo.
- **Defensas** calcadas a mano. Las zonas que lista `cierres.py` son recodos detrás de un muro, no huecos.

## Boxes y túnel

- El terreno de los tramos se abre sobre las dos bocas del túnel (`abrirHuecos` en `src/ui/editor/conjunto.ts`, con su test). Entre las dos sigue entero, porque el carril va por debajo.
- El suelo de boxes del juego asomaba a trozos sobre el de la foto antes de los garajes. Con tramos, ahora empieza en ellos.
- Las superficies dejan libre el ancho del carril. No hay defensas por la derecha entre 5022 y 224 m, ni por la izquierda entre 324 y 470 m, donde van los muros del juego. Se ha quitado además la barrera Tecpro perpendicular `yasmarina-13/4` (5021 m), que bloqueaba la entrada de boxes y causaba contactos.
- La entrada se ha pintado como asfalto hasta 18 m del eje. En la foto es más estrecha: parte del carril del juego cae sobre el césped del interior de la curva 16.

## Pórticos, hotel y gradas

Lo ven todos los jugadores.

- **Hotel**: el arco estaba en 3920–4070 m y pasa a 4406–4440 m. En la foto cruza en 4415–4460 m; se ha adelantado un poco porque en la curva 14 se abría en abanico. El edificio pasa de 3806 a 4430 m, por la izquierda. El segundo cruce, en 4645 m, es una pasarela.
- **Diez pórticos medidos**: 494, 985, 1617, 2197, 2768 (un puente de carretera), 3137, 3627, 4000, 4645 y 4811 m. Sustituyen a los de 1920 y 3120 m, que no están en la foto. Se dibujan todos, con y sin la reconstrucción.
- El de 4000 m lleva los pilares a 13,5 m y no a 16,5, para que quepa. Los de 3137 y 3627 m acaban en voladizo por la derecha, y sus extremos se han alargado a 12,6 m.
- En el circuito normal, el de 3137 m apoya al revés (`cantileverNormal`): pilar a la derecha y voladizo a la izquierda, con el mismo sitio, largo y medidas. Allí la pista se ensancha al alejar la cámara y el pilar izquierdo quedaría a 26 m del eje del tramo de 4082 m (la columna sencilla) o a 18 m (la pieza de Blender), cuando hacen falta 29,8. Acercarlo a su pista no basta.
- El pórtico de 5282 m no se ha puesto, porque está junto al semáforo del juego.
- **Gradas**: la principal pasa a la izquierda, frente a los boxes, como en la foto, y va de 5141 a 205 m. Las de las curvas 5 y 6 dejan huecos para no pisar las escapatorias.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 57 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 67 paradas, 0 contactos con muros, 0 posiciones fuera |
| Libres 1 y clasificación, semilla 42 | 192 salidas de garaje, 0 contactos con muros |
| Circuito normal: bandera roja y libres 1, semilla 42 | 42 paradas y 98 salidas de garaje, 0 contactos con muros |
| Choques entre coches con bandera roja, semilla 42 | 37. En el circuito normal, 38 |
| Control de los 31 circuitos | Sin fallos nuevos |
| Tests | 486 de 486 |
| Triángulos de los tramos | 757 000. Yeda tiene 886 000 y Miami, 750 000 |

- **Acelerones** hacia 4781 m al ir a entrar en boxes, de unos 26 m/s² (el aviso salta en 24). Solo con los tramos: 35 en 42 paradas. A la vista no se notan.
- Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes con su túnel, y la vuelta de noche.
- **De noche**, comparada con `?tramos=ninguno`: se ve bien.

## Decorado de fuera: puerto, canales, verdes y aparcamientos

Desde el 1-1-2027. Es solo dibujo: la simulación no cambia. Se ve con y sin «Circuitos detallados».

| Qué | De dónde sale |
|---|---|
| Mar, canales, laguna y dársena del puerto deportivo | OpenStreetMap: línea de costa y `leisure=marina` |
| Muelles | El contorno de esa agua: 12 m de ancho en la dársena y 4 m en las orillas, hasta 1,3 km |
| Pantalanes | OpenStreetMap, `man_made=pier` |
| Jardines, medianas anchas y campo de golf | OpenStreetMap, `landuse=grass`, parques y `golf_course` |
| Manglar del oeste | **Estimado**: calcado a ojo sobre la foto; OpenStreetMap lo deja dentro de la laguna |
| Aparcamientos | OpenStreetMap, `amenity=parking` |
| 85 barcos y 80 coches | **Estimados**: puestos al costado de los pantalanes y en filas en los aparcamientos |

- Los datos van en «decorado», en `public/assets/env-tracks/yasmarina.json`, en metros al este y al norte del centro. Se
  regeneran con `python -X utf8 -B scripts/reconstruccion/decorado.py yasmarina` (necesita shapely). Licencia en
  `data/circuitos/LICENCIA-OSM.txt`.
- Los dibuja `src/ui/map3d/decorado.ts`. El verde y los aparcamientos van recortados por los triángulos del terreno, así que
  no flotan ni se hunden. El agua está a −1,4 m, por debajo de toda la pista, y el terreno se hunde bajo ella.
- Con decorado, el agua de la rejilla de alturas (33 m por celda) ya no se dibuja, ni sus barcos al azar. Solo afecta a los
  circuitos con «decorado»: hoy, Yas Marina.
- **De noche** el agua lleva su propia variante de material: el entorno nocturno, troceado por las olas, salía en manchas
  naranjas y blancas que parpadeaban. Se apaga casi entero, se alisa el oleaje y se reflejan las 16 torres de focos más
  cercanas a la dársena (en calidad baja, ninguna). Entra entre las 18:00 y las 18:20; antes no cambia nada. El agua de
  los demás circuitos no usa esta variante.
- Sin «Circuitos detallados» no se dibujan los aparcamientos ni los coches, para gastar menos.
- **Coste** en 20 cámaras a calidad 3: con los tramos, +1,7 a +4,7 % de triángulos (unos 25 000–33 000) y hasta
  14 llamadas de dibujo más. Sin ellos la vista tiene la mitad de triángulos y el aumento es del 3,6 al 6,9 %. Sin texturas.
- No hay edificios, calles ni puentes de fuera: la isla sigue siendo arena entre lo verde y lo gris.

## Estimado

- Los bordes bajo el hotel (4419–4452 m) y bajo los pórticos, unidos entre lo que se ve a cada lado.
- La defensa derecha de 480 a 540 m, la izquierda bajo el hotel y la derecha de 4800 a 4900 m, que no se distinguen bien.
- La forma del túnel bajo la pista: la foto solo enseña las bocas.
- El tipo de cada barrera, por su aspecto desde arriba.
- Los pilares de los pórticos: el satélite mira algo de lado y desplaza lo alto.
- El color de los pianos: se mantiene el azul y blanco del juego. En la foto alternan blanco y un gris rosado.

## Sin comprobar

- **Relieve y peraltes**: el relieve sale de un satélite que mide edificios y no se ha tocado. No hay peraltes.
- Los cambios posteriores a octubre de 2025.
- El decorado en un móvil de verdad: solo se ha visto en el ordenador, a tamaño de móvil.
- Qué línea de la recta es la de meta: hay una en 5152 m y otra en 5262 m.
- Alturas y formas de pianos y defensas.
- Vídeo a bordo real y rendimiento en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 2,8 a 1,98. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 37,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 40,7 (± 1,9) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
