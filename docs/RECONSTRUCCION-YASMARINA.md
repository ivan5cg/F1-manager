# Reconstrucción de Yas Marina

Vuelta completa en 13 tramos sobre satélite. El eje, el relieve y la simulación no cambian. Los tramos se ven al añadir `?tramos=yasmarina`. Sin ese parámetro solo cambian los pórticos, las gradas y el sitio del hotel.

![Curvas 2, 5, 6, 7, 11 a 14 y 16, en el circuito normal y con la reconstrucción](visuales/yasmarina/antes-despues.webp)

![Vista general y curvas 1, 9, 10, 11, 15 y 16](visuales/yasmarina/curvas.webp)

![A bordo: túnel de boxes, y curvas 2, 9 y 13 de noche](visuales/yasmarina/a-bordo.webp)

## Lo más importante: los boxes están en el lado contrario

En la foto, los garajes están **a la derecha** de la recta y en el juego, a la izquierda (`boxes.lado`). **No se ha cambiado**, porque lo ven todos los jugadores y puede mover los resultados: la simulación coloca a los coches del lado de boxes antes de entrar.

- Una línea separa el carril de entrada por la derecha desde 4925 m. En 4977 m empieza la isla que lo aparta de la pista, y desde unos 5135 m sigue bajo la cubierta del edificio sur, el que da al puerto.
- A la salida, el carril reaparece a la derecha en 207 m, pasa por debajo de la curva 1 y sale por la izquierda. Corre junto a la pista desde unos 330 m y se une a ella en 620 m.
- En el juego, el carril va siempre por la izquierda: baja en 230 m, sube en 355 m y se une en 445 m. **No cruza por debajo de la pista.**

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
| 01 · Recta de meta y curva 1 | 0–408 | 1,14 → 0,48 | 13,6–14,8 | 3 | 16 | 3 |
| 02 · Curvas 2 a 4 | 408–825 | 1,99 → 1,63 | 13,2–14,7 | 2 | 35 | 11 |
| 03 · Recta hasta la curva 5 | 825–1212 | 1,05 → 0,72 | 13,2–14,0 | 8 | 38 | 4 |
| 04 · Curva 5 (horquilla) | 1212–1626 | 1,38 → 0,91 | 13,5–20,3 | 7 | 41 | 8 |
| 05 · Primera recta larga, principio | 1626–2034 | 0,59 → 0,30 | 13,4–14,0 | 8 | 41 | 7 |
| 06 · Primera recta larga, final | 2034–2439 | 0,78 → 0,28 | 13,3–14,0 | 2 | 19 | 8 |
| 07 · Curvas 6 y 7 | 2439–2904 | 1,16 → 0,36 | 13,4–15,4 | 6 | 47 | 20 |
| 08 · Segunda recta larga | 2904–3249 | 0,61 → 0,12 | 13,3–13,6 | 0 | 21 | 7 |
| 09 · Curva 9 | 3249–3666 | 1,21 → 0,46 | 13,5–18,5 | 4 | 14 | 8 |
| 10 · Curva 10 | 3666–4062 | 1,20 → 0,63 | 13,4–14,6 | 3 | 21 | 17 |
| 11 · Curvas 11 a 13 | 4062–4407 | 1,06 → 0,41 | 11,3–16,5 | 8 | 30 | 7 |
| 12 · Hotel, curvas 14 y 15 | 4407–4845 | 1,95 → 0,50 | 11,3–18,4 | 5 | 26 | 8 |
| 13 · Curva 16 y recta de meta | 4845–5286 | 1,50 → 0,38 | 13,5–15,6 | 4 | 27 | 9 |
| **Vuelta** | 0–5286 | **1,20 → 0,54** | | 60 | 376 | 117 |

- **Error de borde**: distancia media a 910 marcas claras de la foto; mediana final, 0,23 m. 112 marcas quedan a más de 1,5 m. Casi todas son la segunda línea blanca de la banda azul, que va de 1,6 a 2 m por fuera del borde. Por eso el tramo 02 da 1,63 m: ampliado, el borde va sobre la primera línea.
- **Bordes**: el detector acertó la línea en casi toda la vuelta. Se afinaron al canto interior, con correcciones a mano en la horquilla, las curvas 6, 12 y 14, y 4776–4932 m.
- **`anchoMax`**: 21 m en la curva 5, 19 en la 9 y la 14, y 18 en la 13. La foto confirma 20,3, 18,5, 18,4 y 16,5 m.

## Superficies y defensas

- **Azul**: dos tonos planos, uno vivo (curvas 5, 9, 11, 12 y 15) y otro claro (1 a 4, 6, 7 y 16). No se dibujan las bandas de varios tonos, los rótulos ni el dibujo de la curva 9.
- **Banda azul con doble línea** junto a la pista, donde no hay piano.
- **Crema**: explanadas claras junto a las curvas 2, 10, 13 y 14. No se sabe si son pintura, hormigón o arena; van planas.
- **Césped** solo dentro de las defensas. Fuera sigue el desierto del juego, aunque en la foto hay jardines, aparcamientos y puerto.
- **Defensas** calcadas a mano. Las zonas que lista `cierres.py` son recodos detrás de un muro, no huecos.

## Boxes y túnel

- **La zanja estaba tapada**: el terreno de los tramos va a ras de pista y cubría la boca de bajada. Ahora se abre sobre ella (`abrirHuecos` en `src/ui/editor/conjunto.ts`, con su test).
- **El suelo de boxes del juego** asomaba a trozos sobre el de la foto entre 4866 y 5033 m. Con tramos, ahora empieza en los garajes.
- Las superficies dejan libre el ancho del carril. No hay defensas por la izquierda entre 5035 y 470 m, donde están los garajes, el túnel y la salida del juego.

## Pórticos, hotel y gradas

Lo ven todos los jugadores.

- **Hotel**: el arco estaba en 3920–4070 m y pasa a 4406–4440 m. En la foto cruza en 4415–4460 m; se ha adelantado un poco porque en la curva 14 se abría en abanico. El edificio pasa de 3806 a 4430 m, por la izquierda. El segundo cruce, en 4645 m, es una pasarela.
- **Diez pórticos medidos**: 494, 985, 1617, 2197, 2768 (un puente de carretera, dibujado como pórtico), 3137, 3627, 4000, 4645 y 4811 m. Sustituyen a los de 1920 y 3120 m, que no están en la foto. Con la reconstrucción se dibujan todos. En el circuito normal falta el de 3137 m, que no cabe.
- El de 4000 m lleva los pilares a 13,5 m y no a 16,5, para que quepa. Los de 3137 y 3627 m acaban en voladizo por la derecha, y sus extremos se han alargado a 12,6 m.
- El pórtico de 5282 m no se ha puesto, porque está junto al semáforo del juego.
- **Gradas**: la principal va ahora de 5141 a 205 m. Las de las curvas 5 y 6 dejan huecos para no pisar las escapatorias.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 57 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 67 paradas, 0 contactos con muros, 0 posiciones fuera |
| Libres 1 y clasificación, semilla 42 | 192 salidas de garaje, 0 contactos con muros |
| Choques entre coches con bandera roja, semilla 42 | 34, los mismos que sin la reconstrucción |
| Control de los 31 circuitos | Sin fallos nuevos |
| Tests | 485 de 485 |
| Triángulos de los tramos | 757 000. Yeda tiene 886 000 y Miami, 750 000 |

- **Objetos sobre escapatorias**: 25 avisos. Los 15 que detalla la herramienta son del túnel, el edificio de boxes, el coche médico y un pórtico. Ninguno está en el carril.
- Un gran premio desde el menú con los tramos: tres vueltas, sin errores de página.
- Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes con su túnel, y la vuelta de noche.
- **De noche**, comparada con `?tramos=ninguno`: se ve bien, pero el asfalto de los tramos no refleja los focos como el normal.

## Estimado

- Los bordes bajo el hotel (4419–4452 m) y bajo los pórticos, unidos entre lo que se ve a cada lado.
- La defensa derecha de 480 a 540 m, la izquierda bajo el hotel y la derecha de 4800 a 4900 m, que no se distinguen bien.
- El tipo de cada barrera, por su aspecto desde arriba.
- Los pilares de los pórticos: el satélite mira algo de lado y desplaza lo alto.
- El color de los pianos: se mantiene el azul y blanco del juego. En la foto alternan blanco y un gris rosado.

## Sin comprobar

- **Relieve y peraltes**: el relieve sale de un satélite que mide edificios y no se ha tocado. No hay peraltes.
- Los cambios posteriores a octubre de 2025.
- Qué línea de la recta es la de meta: hay una en 5152 m y otra en 5262 m.
- Alturas y formas de pianos y defensas.
- Vídeo a bordo real y rendimiento en un móvil.
