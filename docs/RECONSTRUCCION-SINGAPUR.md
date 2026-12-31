# Reconstrucción de Singapur (Marina Bay)

Vuelta completa en 19 tramos, con el trazado vigente desde 2023. Los jugadores la ven desde el 24-12-2026 (`ACTIVADOS`). **El eje, el ancho, el relieve y la entrada a boxes sí cambian para todos los jugadores**, y con ellos los resultados de Singapur. También cambian los pórticos y las gradas, en `data/visuales/singapur.json`.

![Curvas 8 y 18, curva 1, y a bordo 9, 11 y 17: antes arriba y ahora abajo](visuales/singapur/antes-despues.webp)

![A bordo: recta de meta, curva 1, curva 9, St. Andrew's Road, curvas 16 y 17, y curva 18](visuales/singapur/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=singapur&metro=170` o `/?tramos=singapur` dentro del juego. En otro equipo, `npm run circuito -- preparar singapur` descarga la foto.

## Fuentes

| Fuente | Fecha y detalle | Para qué |
|---|---|---|
| Esri archivada, versión `22252` (principal) | 07-05-2025, 0,5 m | Posición de la calzada. Trazado vigente, sin montar |
| Esri archivada, versión `57965` (contraste) | 06-08-2022, 0,5 m | Hileras de muros ya puestas en las curvas 4, 7, 11, 12 y 14 |
| Vuelta a bordo de Verstappen (https://www.youtube.com/watch?v=mQmE1m5Vz2c), 256 fotogramas | Clasificación de 2026 | Muros, pianos, pintura y pórticos |

- Esri tiene ocho tomas distintas de Singapur, iguales en toda la vuelta. **Ninguna posterior a 2023 enseña el circuito montado.**
- **El mapa oficial de Singapur (OneMap)** confirma por qué calle va la pista en las curvas 5, 7, 8, 9, 10, 11, 13, 14 y 16. Su foto aérea no es pública (responde 403).
- Ni las fotos ni los fotogramas están en el repositorio.

**Cuánto fiarse de cada sitio**

- **De 4170 a 320 m** (de la salida de la 17 a la curva 3): es la parte permanente. Líneas, pianos y pintura están calcados de la foto.
- **El resto**: calles normales. El borde se apoya en los bordillos, las medianas y las hileras de muros de 2022. Lo que hay al lado sale del vídeo.
- **Bajo los viaductos** (45–120, 470–550, 820–880 y 4110–4170 m) y bajo los árboles (1750–1890 y 2500–2620 m) la foto no enseña la pista.

## Eje, ancho y boxes corregidos

| | Antes | Ahora |
|---|---|---|
| Más de 3 m entre el eje y el centro de la calzada | 33 % de la vuelta | 0 % |
| Mediana / p95 / máximo | 1,82 / 6,72 / 14,65 m | 0,01 / 0,49 / 1,97 m |
| Longitud | 4949 m | 4917 m (oficial, de memoria: 4927 m) |
| Ancho medio | 14,9 m | 11,2 m |
| Entrada a boxes, antes de meta | 380 m | 416 m |
| Pole simulada, mediana de 12 semillas (real: 91,373 s) | 91,727 s | 91,416 s |
| Adelantamientos por carrera, 18 carreras (objetivo: 34,8) | 24,9 (tandas de 6: 21,8, 30,5 y 22,5) | 33,2 (tandas de 6: 33,0, 39,0 y 27,5), medido con un `poleAjuste` de −0,42 |

- `poleAjuste` pasa de −0,175 a −0,33.
- El umbral de adelantamientos no se ha tocado: se calibran todos al final.
- **En la curva 7 el juego iba por la calzada equivocada**: la pista usa la que queda a la izquierda de la mediana de Nicoll Highway.
- **En la curva 10 atajaba por dentro de una isleta ajardinada**: la pista la rodea por fuera, y la isleta es el vértice pintado de azul.

## Relieve: estimado

El modelo de satélite medía edificios y subía 9 m en Raffles Boulevard. Se ha rehecho a mano, casi llano, con dos lomos: el puente Anderson (1,3 m) y el de la Esplanada (2 m).

## Tramos

| Tramo | Metros | Ancho (m) | Pianos | Pintura | Defensas |
|---|---|---|---|---|---|
| 01 · Recta de meta y curva 1 | 0–177 | 11,6–15,1 | 2 | 7 | 1 |
| 02 · Curvas 2 a 4 | 177–426 | 8,2–15,1 | 3 | 7 | 2 |
| 03 · Republic Boulevard | 426–606 | 7,5–8,8 | 0 | 1 | 2 |
| 04 · Curva 5 | 606–816 | 7,8–13,7 | 3 | 0 | 2 |
| 05 · Raffles Boulevard, curva 6 | 816–1239 | 11,4–15,3 | 0 | 0 | 2 |
| 06 · Frenada de la 7 | 1239–1419 | 12,0–12,9 | 0 | 0 | 2 |
| 07 · Curvas 7 y 8, Memorial | 1419–1758 | 9,0–12,6 | 4 | 0 | 2 |
| 08 · Curva 9 | 1758–2058 | 10,5–11,4 | 1 | 1 | 2 |
| 09 · St, Andrew's Road | 2058–2259 | 8,4–11,1 | 0 | 0 | 2 |
| 10 · Curva 10 | 2259–2430 | 7,7–9,3 | 2 | 1 | 2 |
| 11 · Curvas 11 y 12, puente Anderson | 2430–2670 | 7,4–8,8 | 2 | 0 | 2 |
| 12 · Curva 13 | 2670–2865 | 7,5–11,1 | 1 | 0 | 2 |
| 13 · Esplanade Drive | 2865–3204 | 10,4–11,8 | 0 | 0 | 2 |
| 14 · Curva 14 | 3204–3411 | 9,3–13,0 | 3 | 0 | 2 |
| 15 · Curva 15 | 3411–3660 | 12,3–13,4 | 0 | 0 | 2 |
| 16 · Raffles Avenue | 3660–3960 | 11,1–12,9 | 0 | 0 | 2 |
| 17 · Curvas 16 y 17 | 3960–4224 | 9,2–12,8 | 3 | 7 | 2 |
| 18 · Curva 18 | 4224–4464 | 11,6–13,1 | 4 | 9 | 2 |
| 19 · Curva 19 y recta de meta | 4464–4917 | 12,1–15,2 | 3 | 7 | 1 |

- **Qué se toma como borde** en las calles: la línea que se ve en el vídeo, a 1,2–1,6 m del muro. Los carriles pintados no cuentan.
- **El error de borde de `medidas` no vale aquí**: busca líneas blancas y encuentra carriles, como en Bakú.
- **Muros**: hormigón pegado a la pista en casi toda la vuelta. El motor los dibuja como guardarraíl.

## Boxes

- **En la foto**: el carril se abre hacia 4316 m, por dentro de la curva 18, y vuelve a la pista por dentro de la 3.
- **En el juego**: igual, con el recorrido real de OpenStreetMap. Garajes, de 4533 a 115 m.
- **Lo que falta por eso**: el muro izquierdo entre 4309 y 4917 m, y entre la meta y 215 m. El carril del juego ya lleva el suyo.
- `desplazamientoBoxes` de 2,0.

## Pórticos y gradas

Lo ven todos los jugadores. Nueve pórticos, en 477, 862, 1240, 2099, 3072, 3484, 3866, 4156 y 4737 m, donde pasan en el vídeo (±15 m). Había dos. Las gradas de las curvas 1 y 18 van detrás de la escapatoria pintada.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación | 19 tramos, 0 incidencias |
| Carrera con parada doble y bandera roja, semillas 3, 7, 11 y 42 | 151 paradas, 0 contactos con muros |
| Libres 1, semilla 42 | 111 salidas de garaje, 0 contactos con muros |
| Control de los 31 circuitos | 0 fallos |
| Triángulos por fotograma | 1,42 M como mucho, 0,87 M de media (Bakú: 1,35 y 0,97 M) |

Se han mirado las curvas desde arriba, toda la vuelta a bordo, la pista mojada y el juego normal, de noche.

## Estimado

- **Todos los pianos entre la curva 4 y la 17**: su sitio sale del tiempo del vídeo y de la forma de la curva, ±10 m.
- **Lo que mide cada escapatoria** en los cruces: son los reales, pero el muro que los cierra no se ve en ninguna foto reciente.
- El tamaño de las gradas y el relieve.

## Sin comprobar

- **Un fallo conocido del motor** puede salir aquí: con bandera roja, un coche que pasa a fondo por la entrada a boxes toca el muro de la calle. Se vio una vez al probar; también pasa en Bakú y Hungaroring.
- **El agua bajo los puentes**: el entorno del juego no tiene el río Singapur ni la bahía en ese lado, y los puentes van sobre tierra. Ya era así.
- El arco blanco del puente Anderson no está. Los edificios de alrededor son los del juego, no los reales.
- Rendimiento en un móvil.
- **No se ha añadido a `muestras.npz`**: la mayoría de sus pianos son estimados.

## Guardar desde el editor (31-12-2026)

El editor no dejaba guardar porque los tres `wallMargins` (-1,2 / -1,2 / -1,3 m) daban error «sobre la pista». Ahora los tres `wallMargins` (-1,2 / -1,2 / -1,3 m) pasan a -0,8 m.

- El editor estima el hueco con el ancho medio. El 3D usa el ancho local y 0,08 medias anchuras menos, así que estos márgenes siguen pidiendo la defensa sobre el asfalto y el 3D la deja a 0,42 m del piano, igual que antes.
- Comprobado: con y sin reconstrucción, carrera con semilla 42, dobles paradas y bandera roja idéntica a la de los datos anteriores y sin contactos con muros. Sin medir en un móvil.
