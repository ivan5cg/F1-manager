# Reconstrucción de Bakú

Vuelta completa en 15 tramos sobre fotos de satélite, sin peraltes. Los jugadores la ven desde el 24-12-2026 (`ACTIVADOS`). **El eje, el ancho, el relieve y la entrada a boxes sí cambian para todos los jugadores**, y con ellos los resultados de Bakú. También cambian los puentes, las gradas y la muralla, en `data/visuales/baku.json`.

![Curvas 1, 2, 3 y 4, y debajo 5 a 7, 7, el castillo y 16, antes y ahora](visuales/baku/antes-despues.webp)

![Vista general, entrada a boxes, curva 1 y curva 15](visuales/baku/curvas.webp)

![A bordo: antes de la curva 2, el castillo, curva 12, antes de la curva 16, paseo marítimo y pasarela de la recta](visuales/baku/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=baku&metro=2650` (con `&original`, la versión sin tramos) o `/?tramos=baku` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar baku` las descarga.

## Fuentes

El archivo de Esri tiene trece tomas distintas de Bakú, no dos.

| Versión | Fecha y detalle | Para qué |
|---|---|---|
| `7110` (principal) | 20-04-2022, 0,31 m | Posición, calzada, medianas y boxes |
| `17632` | 21-03-2023, 0,5 m | Muros de la recta, el paseo marítimo y parte del centro |
| `10321` | 16-05-2021, 0,5 m | Calles del centro, bien iluminadas |
| `4756` | 14-07-2018, 0,31 m | Calles casi sin coches |

- **Por qué la de 2022 es la principal**: tiene más detalle que las dos previstas, y los boxes montados.
- **Encaje entre fotos**: medido a ras de calle en 251 puntos de la vuelta. Solo valen para casarlas los que dan un parecido claro.

| Foto | Desfase con la principal | Puntos válidos | Error que queda (mediana / p95) |
|---|---|---|---|
| 2021 | 0,8–1,1 m al oeste | 101 | 0,21 / 0,45 m |
| 2023 | 1,0–2,6 m al este | 53 | 0,47 / 0,91 m |
| 2018 | 2,6–3,5 m al este | 73 | 0,51 / 0,96 m |

- **Exactitud absoluta**: 5 m declarados por Esri. No hay una tercera referencia aérea. Se quiso contrastar con OpenStreetMap, pero la red de la sesión no lo permite.
- **Vuelta a bordo de Russell** (https://www.youtube.com/watch?v=PcaO3aKsOV8), clasificación de 2026, 283 fotogramas: pianos, muros, pintura y pórticos. Cada fotograma se sitúa por el vértice de las curvas y la velocidad del juego, que casan en casi toda la vuelta a menos de 1 s: ±30 m en las rectas y ±10 m en las curvas. No están en el repositorio.
- **Licencia**: la de Esri no permite redistribuir las imágenes. No se guardan en el repositorio.

## Eje, ancho y boxes corregidos

| | Antes | Ahora |
|---|---|---|
| Más de 3 m entre el eje y el centro de la calzada | 29 % de la vuelta | 0 % |
| Mediana / p95 / máximo | 1,85 / 5,38 / 8,80 m | 0,01 / 0,44 / 1,75 m |
| Longitud | 6012 m | 5972 m (oficial, de memoria: 6003 m) |
| Ancho medio del juego | 14,3 m | 12,3 m |
| Entrada a boxes, antes de meta | 300 m | 370 m |
| Pole simulada, mediana de 12 semillas (real: 102,526 s) | 103,48 s | 102,52 s |
| Adelantamientos por carrera, 18 carreras | 54,2 (tandas de 6: 46,7, 59,0 y 57,0) | 67,7 (tandas de 6: 63,7, 63,0 y 76,5) |

- **Las dos calles paralelas ya caben.** Entre los bordes quedan de 2,0 a 4,0 m, con un solo muro en medio, como el real. Antes el muro de una entraba hasta 6,7 m en la otra.
- **Entrada a boxes**: el carril dibujado empieza ahora 100 m antes que la entrada de la simulación (`pitEntryLead` pasa de 110 a 40). Ningún coche cruza el muro con bandera roja.
- `poleAjuste` pasa de −0,389 a −0,871. Se ha calibrado una sola vez.
- **El umbral de adelantamientos no se ha tocado.** Suben 13 por carrera, y el objetivo (38, estimado) ya se superaba. Las tandas varían entre sí hasta 14, así que parte puede ser azar.

## Relieve: estimado

El modelo de satélite medía edificios. No hay LIDAR abierto. Se ha rehecho a mano de 384 a 2544 m y de 3850 m a la meta, con la altura más baja a 40–80 m del eje en el modelo mundial GEDTM30.

- En las avenidas y el paseo marítimo, el juego tenía hasta 5 m de más.
- **La subida del castillo y la bajada de la curva 13 no se han tocado** (2544–3850 m): los dos modelos coinciden en que el desnivel existe, de unos 25–30 m, pero no en su forma.

## Tramos

| Tramo | Metros | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|
| 01 · Recta de meta y curva 1 | 0–348 | 10,8–15,2 | 1 | 3 | 4 |
| 02 · Curva 2 | 348–792 | 10,5–13,6 | 0 | 2 | 5 |
| 03 · Recta hasta la curva 3 | 792–1191 | 9,9–10,7 | 0 | 3 | 2 |
| 04 · Curva 3 | 1191–1491 | 8,5–12,7 | 0 | 3 | 5 |
| 05 · Curva 4 | 1491–1785 | 9,9–15,5 | 1 | 6 | 6 |
| 06 · Curvas 5 a 7 | 1785–2490 | 7,7–14,2 | 3 | 4 | 8 |
| 07 · El castillo, curvas 8 a 12 | 2490–2877 | 7,6–16,1 | 3 | 2 | 2 |
| 08 · Curva 13 | 2877–3276 | 9,0–11,7 | 0 | 3 | 2 |
| 09 · Curvas 14 y 15 | 3276–3699 | 10,4–16,9 | 1 | 10 | 5 |
| 10 · Curva 16 | 3699–4164 | 9,8–17,4 | 2 | 3 | 6 |
| 11 · Curvas 17 y 18 | 4164–4527 | 8,6–18,3 | 0 | 3 | 5 |
| 12 · Curvas 19 y 20 | 4527–4962 | 8,3–15,7 | 0 | 5 | 9 |
| 13 · Paseo marítimo | 4962–5361 | 14,8–16,0 | 0 | 4 | 2 |
| 14 · Hasta la pasarela | 5361–5526 | 14,8–15,6 | 0 | 2 | 3 |
| 15 · Recta de meta y entrada a boxes | 5526–5973 | 14,4–20,8 | 0 | 3 | 1 |

- **Qué se toma como borde**: la línea blanca de la carrera no se ve en ninguna foto. El borde va a 1 m, más o menos, del muro, del bordillo o de la mediana. Los carriles pintados no cuentan.
- **El error de borde de `medidas` no vale aquí** (da 1,44 m): busca líneas blancas y encuentra carriles y pasos de cebra, como en Mónaco.
- **`anchoMax`** declarado en ocho tramos, donde la avenida es así de ancha.
- **Defensas**: 11,3 km, de los que 0,26 son bloques acolchados. Van a unos 0,9 m del borde.

### La subida del castillo

- El punto más estrecho mide 7,6 m, en 2646 m. Ningún muro pisa la calzada y los coches no tocan nada.
- **La muralla estaba a la derecha, entre 2560 y 3120 m, y en la foto está a la izquierda, entre 2624 y 2702 m.** Corregida para todos los jugadores. En el juego normal se retira unos metros, porque pegada a la calzada estorbaba a las vistas aéreas.

## Qué cambió con el vídeo (24-12-2026)

- **Pianos**: de 22 supuestos a 11 vistos: la derecha de la frenada de la curva 1, y las curvas 4, 6, 7 (vértice y salida), 8, 10, 11, 15 y 16 (vértice y salida). Las demás curvas no tienen.
- **Muros por dentro**: van varios metros detrás del piano en las curvas 4, 6, 7, 8, 11, 15 y 16. Antes iban a 0,9 m de la línea.
- **Pintura**: islas roja en la 16, morada y roja en la 15, negra en la 6, verde en la 8 y azul en la 11.
- **Muros lisos forrados de publicidad**, sin guardarraíl (`adWalls`).
- **Ocho pórticos** más: 675, 820, 2175, 3710, 4100, 4635, 4920 y 5410 m (±30 m).
- **La tribuna grande de fuera de la curva 16**, que no salía en las fotos de 2021 a 2023. Su distancia y su largo son estimados.
- **La meta real está unos 165 m antes** que la del juego, según el cronómetro del vídeo. Moverla cambiaría los resultados y no se ha tocado.
- **La frenada de la curva 1**: en la realidad hay un carril entero entre el piano y el muro. En el juego la calzada llega hasta el muro y el piano queda junto a él.

## Boxes

Actualizado en diciembre de 2026 con polilínea real (`public/assets/env-tracks/baku.json`, `useOsmPit: true`, `pitBoxVisual: [5795, 110]`, `pitLimites: [35, 15]`).

- **En la foto**: la línea que abre la entrada empieza hacia 5670 m, a la izquierda, y el edificio llega hasta la curva 1.
- **En el juego**: el carril sigue ahora la polilínea real medida sobre la ortofoto. Se ha restaurado el muro izquierdo de `baku-15` entre 5526 y 5640 m (margen mínimo de 14,58 m respecto al carril).
- **Comprobado**: `npm run circuito -- validar baku` (15 tramos, 0 incidencias) y `carrera-boxes.mjs` con `muros: 0` en carrera y clasificación.
- `desplazamientoBoxes` de 2,0.

## Puentes y gradas

Lo ven todos los jugadores.

| Metro | En la foto | Ahora |
|---|---|---|
| 244 | Pasarela cubierta tras la curva 1 | Puesta |
| 5544 | Pasarela larga sobre la avenida | Puesta |
| 1144 y 3354 | Pórticos | Puestos |
| 1172 y 5240 | — | Los que había, sustituidos por los de arriba |
| 4958–5068, a la izquierda | Una grada | **Sin poner**: el motor la descarta |
| 165–245 y 3900–4040, a la derecha | Ninguna grada en las fotos de 2021 a 2023 | Quitadas. La de la curva 16 se ha vuelto a poner, más atrás, por el vídeo |

## Cambios en el motor y las herramientas

- **Guardarraíl de la salida de boxes** (`map3d.ts`): por dentro de una curva cerrada se abre donde pasa la fila de la bandera roja. Un coche lo rozaba en la curva 1. Afecta a los circuitos sin carril real.
- **Muralla del castillo**: va detrás de la defensa medida y, sin tramos, se retira entera hasta que quepa. Solo la usa Bakú.
- **`recentrar.ts`**: ya no pierde las gradas que cruzan la meta, y no falla cuando un borde cae justo en un punto del eje.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación | 15 tramos, 0 incidencias |
| Carrera con parada doble y bandera roja, semilla 42, con y sin tramos | 41 paradas en cada una, 0 contactos con muros |
| Libres 1, semilla 42, con y sin tramos | 106 salidas de garaje en cada una, 0 contactos con muros |
| `comprobar` | 37 paradas, 0 contactos, 0 posiciones fuera de la calzada |
| Saltos y choques en esa carrera | 2 y 5, igual con y sin tramos. Antes de corregir el eje, 9 y 5 |
| Objetos sobre la pista | 0 |
| Defensas que rozan su propia franja de asfalto | 15 puntos: 14 en la mediana, de 2004 a 2271 m, y uno en 4556 m |
| Control de los 31 circuitos | Ningún fallo. Bakú sale de `control-base.json` porque está arreglado |

Se han mirado las curvas desde arriba, las principales a bordo, la calle de boxes entera y la vista general.

## Estimado

- **La medida exacta de los pianos y las islas pintadas**: su sitio sale del vídeo, ±10 m.
- **Dónde acaban las escapatorias**: son los cruces reales, pero el muro que los cierra no está en ninguna foto.
- **El trazado dentro de los cruces grandes** (curvas 1, 4, 7, 15 y 16), donde no hay bordillo por fuera.
- **Calzada ensanchada a propósito**: hasta 1,1 m entre 2094 y 2294 m, y hasta 0,95 m entre 2478 y 2674 m. La lectura directa daba de 6,7 a 7,9 m, y se ha supuesto que el muro va más cerca del bordillo.
- **Bordes en sombra o bajo árboles**: a trozos entre 390 y 1220 m, la izquierda de la subida del castillo, 2880–3280 m, y la derecha del paseo marítimo (4100–5500 m).
- **Muros del centro**: solo se ven en 2023, y no todos. En los demás sitios se suponen a 0,9 m del borde.
- El tipo de cada barrera.

## Sin comprobar

- Los cambios posteriores a 2023. La foto de octubre de 2025 tiene la zona de boxes en obras.
- Rendimiento en un móvil. Pesa 1,04 M de triángulos como mucho; antes, 1,35 M.
- Los números de las curvas, salvo la 1, son los habituales, sin una fuente consultada.
- Peraltes, alturas de muros y pianos.
- **No se ha añadido a `muestras.npz`**: sus pianos son estimados y enseñarían mal al borrador.

## Guardar desde el editor (31-12-2026)

El editor no dejaba guardar porque el segundo `wallMargins` (2549–3096 m) daba error «sobre la pista». Ahora el segundo `wallMargins` (2549–3096 m) pasa de -1,4 a -1,1 m.

- El editor estima el hueco con el ancho medio. El 3D usa el ancho local y 0,08 medias anchuras menos, así que estos márgenes siguen pidiendo la defensa sobre el asfalto y el 3D la deja a 0,42 m del piano, igual que antes.
- Comprobado: con y sin reconstrucción, carrera con semilla 42, dobles paradas y bandera roja idéntica a la de los datos anteriores y sin contactos con muros. Sin medir en un móvil.
