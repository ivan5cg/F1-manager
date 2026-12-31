# Reconstrucción de Las Vegas

Vuelta completa en 20 tramos. Los jugadores la ven desde el 24-12-2026 (`ACTIVADOS`). **El eje, el ancho y los boxes sí cambian para todos los jugadores**, y con ellos los resultados de Las Vegas. También cambian los pórticos, las gradas, la Esfera y la Torre Eiffel, en `data/visuales/lasvegas.json` y `src/ui/landmarks.ts`.

![Curva 1, la Esfera y la 14 desde arriba, y a bordo la 1, la 7 y el Strip: antes arriba y ahora abajo](visuales/lasvegas/antes-despues.webp)

![A bordo: curva 3, entrada a la 7, curva 9, el final de Sands Avenue, frenada de la 14 y curva 17](visuales/lasvegas/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=lasvegas&metro=1880` o `/?tramos=lasvegas` dentro del juego. En otro equipo, `npm run circuito -- preparar lasvegas` descarga la foto.

## Fuentes

| Fuente | Fecha y detalle | Para qué |
|---|---|---|
| Esri archivada, versión `13192` (principal) | 12-09-2025, 0,34 m | Boxes, curvas 1 a 4 y 17, muros de la Esfera (1550–2050 m) y calles |
| Esri archivada, versión `48925` (contraste) | publicada el 26-06-2025 | Curvas 12 y 14, que en la otra están en sombra |
| Vuelta a bordo de Antonelli (https://www.youtube.com/watch?v=WILHYHpbOy4), 267 fotogramas | Clasificación de 2026 | Muros, pianos, pintura, pórticos y ancho de las rectas |

- Esri tiene catorce tomas distintas de Las Vegas, iguales en toda la vuelta. Las de 2023 enseñan los boxes en construcción.
- Ni las fotos ni los fotogramas están en el repositorio.

**Cuánto fiarse de cada sitio**

- **De 5880 a 560 m** (de la 17 a la 4) y **de 1550 a 2050 m** (la Esfera): líneas y muros calcados de la foto.
- **Koval Lane, Sands Avenue, el Strip y Harmon Avenue**: por qué calzada van y sus bordillos salen de la foto. El ancho se ha medido en el vídeo, por perspectiva, tomando la altura de la cámara; error probable, medio metro por lado.
- **De 2390 a 3080 m**: la pista cruza la avenida de una calzada a la otra. La forma del cambio sale del vídeo.

## Eje, ancho y boxes corregidos

| | Antes | Ahora |
|---|---|---|
| Más de 3 m entre el eje y el centro de la calzada | 33 % de la vuelta | 0 % |
| Mediana / p95 / máximo | 2,11 / 8,03 / 10,41 m | 0,01 / 0,31 / 1,23 m |
| Longitud | 6209 m | 6187 m (oficial, de memoria: 6201 m) |
| Ancho medio | 13,7 m | 11,6 m |
| Entrada y salida de boxes, desde meta | 380 y 300 m | 290 y 235 m |
| Pole simulada, mediana de 12 semillas (real: 93,893 s) | 93,407 s | 93,834 s |
| Adelantamientos por carrera, 18 carreras (objetivo, estimado: 50) | 74,0 (tandas de 6: 70,3, 78,0 y 73,7) | 85,6 (tandas de 6: 68,7, 91,7 y 96,5) |

- `poleAjuste` pasa de 0,007 a 0,52.
- **Los adelantamientos se alejan del objetivo**, que ya se superaba. El umbral no se ha tocado: se calibran todos los circuitos al final.
- El relieve es el de antes (USGS, 1 m, sin edificios).

## Tramos

| Tramo | Metros | Ancho (m) | Pianos | Pintura | Defensas |
|---|---|---|---|---|---|
| 01 · Recta de meta y curvas 1 y 2 | 0–327 | 10,3–15,4 | 3 | 5 | 2 |
| 02 · Curvas 3 y 4 | 327–597 | 9,0–14,9 | 2 | 0 | 2 |
| 03 · Koval Lane, primera parte | 597–987 | 9,1–11,1 | 0 | 0 | 2 |
| 04 · Koval Lane, frenada de la 5 | 987–1377 | 7,7–12,6 | 0 | 0 | 2 |
| 05 · Curva 5 | 1377–1614 | 7,7–14,0 | 1 | 0 | 2 |
| 06 · Curva 6 | 1614–1857 | 7,7–13,3 | 1 | 0 | 2 |
| 07 · Curvas 7 y 8, la Esfera | 1857–1992 | 8,7–11,5 | 2 | 3 | 2 |
| 08 · Curva 9 y Sands Avenue | 1992–2406 | 8,6–10,5 | 1 | 0 | 2 |
| 09 · Curvas 10 y 11, Sands Avenue | 2406–3006 | 10,1–12,6 | 0 | 0 | 2 |
| 10 · Curva 12, entrada al Strip | 3006–3219 | 11,4–13,8 | 1 | 0 | 2 |
| 11 · El Strip, primera parte | 3219–3579 | 12,3–13,8 | 0 | 0 | 2 |
| 12 · El Strip, Caesars Palace | 3579–3939 | 11,1–13,5 | 0 | 0 | 2 |
| 13 · El Strip, Bellagio | 3939–4299 | 12,2–13,0 | 0 | 0 | 2 |
| 14 · El Strip, curva 13 | 4299–4659 | 12,9–13,8 | 0 | 0 | 2 |
| 15 · Frenada de la 14 | 4659–4959 | 11,9–13,8 | 0 | 0 | 2 |
| 16 · Curvas 14 a 16 | 4959–5196 | 9,0–12,5 | 2 | 0 | 2 |
| 17 · Harmon Avenue, primera parte | 5196–5307 | 11,4–12,3 | 0 | 0 | 2 |
| 18 · Harmon Avenue | 5307–5589 | 10,5–12,3 | 0 | 0 | 2 |
| 19 · Frenada de la 17 | 5589–5856 | 11,6–13,2 | 0 | 0 | 2 |
| 20 · Curva 17 y recta de meta | 5856–6186 | 13,3–17,2 | 1 | 2 | 2 |

- **Muros**: hormigón pegado a la pista en toda la vuelta, a 1,2–1,6 m de la línea. El motor los dibuja como guardarraíl.
- **El error de borde de `medidas` no vale aquí**: busca líneas blancas y encuentra carriles, como en Bakú.

## Boxes

- **En la foto**: el carril se abre en la curva 17, por dentro, y sale por dentro de la 1 hasta unirse después de la 2.
- **En el juego**: igual. Garajes, de 5963 a 78 m.
- **Lo que falta por eso**: el muro izquierdo entre 5873 y 6187 m, y entre la meta y 259 m. El carril del juego ya lleva el suyo.
- `desplazamientoBoxes` de 2,0.

## Pórticos, gradas y monumentos

Lo ven todos los jugadores.

- Dieciséis pórticos donde pasan en el vídeo (±20 m). Había dos.
- **La Esfera estaba al otro lado de la pista.** Ahora está en su sitio, a la izquierda de las curvas 7 a 9, y se abre un hueco entre los edificios para verla.
- **La Torre Eiffel** pasa a su sitio, a 90 m del Strip, frente a las fuentes del Bellagio.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación | 20 tramos, 0 incidencias |
| Carrera con parada doble y bandera roja, semillas 3, 7, 11 y 42 | 100 paradas, 0 contactos con muros |
| Libres 1, semilla 42 | 102 salidas de garaje, 0 contactos con muros |
| La misma carrera sin tramos, semilla 42 | 0 contactos |
| Control de los 31 circuitos | 0 fallos |
| Triángulos por fotograma | 1,17 M como mucho (Bakú, 1,35 M) |

Se han mirado las curvas desde arriba, toda la vuelta a bordo y la pista mojada, de noche.

## Estimado

- **Los pianos entre la 5 y la 16**: su sitio sale del tiempo del vídeo y de la forma de la curva, ±10 m.
- **Lo que mide cada escapatoria** en los cruces de la 5, la 9, la 12 y la 14.
- El tamaño de las gradas.

## Sin comprobar

- El monorraíl sobre Sands Avenue (2110–2400 m), las pasarelas peatonales del Strip y las fuentes del Bellagio no están.
- Los edificios de alrededor son los del juego, no los reales.
- Rendimiento en un móvil.
- **No se ha añadido a `muestras.npz`**: la mayoría de sus pianos son estimados.

## Guardar desde el editor (31-12-2026)

El editor no dejaba guardar porque los tres `wallMargins` (-1,2 / -1,3 / -1,2 m) daban error «sobre la pista». Ahora los tres `wallMargins` (-1,2 / -1,3 / -1,2 m) pasan a -0,8 m.

- El editor estima el hueco con el ancho medio. El 3D usa el ancho local y 0,08 medias anchuras menos, así que estos márgenes siguen pidiendo la defensa sobre el asfalto y el 3D la deja a 0,42 m del piano, igual que antes.
- Comprobado: con y sin reconstrucción, carrera con semilla 42, dobles paradas y bandera roja idéntica a la de los datos anteriores y sin contactos con muros. Sin medir en un móvil.
