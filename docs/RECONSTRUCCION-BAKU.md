# Reconstrucción de Bakú

Vuelta completa en 16 tramos sobre fotos de satélite, sin peraltes. Los jugadores la ven desde el 24-12-2026 (`ACTIVADOS`). **El eje, el ancho, el relieve y la entrada a boxes sí cambian para todos los jugadores**, y con ellos los resultados de Bakú. También cambian los puentes, las gradas y la muralla, en `data/visuales/baku.json`.

![Curvas 1, 2, 3 y 4, y debajo 5 a 7, 7, el castillo y 16, antes y ahora](visuales/baku/antes-despues.webp)

![Vista general, entrada a boxes, curva 1 y curva 15](visuales/baku/curvas.webp)

![A bordo: antes de la curva 2, el castillo, curva 12, antes de la curva 16, paseo marítimo y pasarela de la recta](visuales/baku/a-bordo.webp)

## Meta y salida, dos líneas (31-12-2026)

**Cambia los resultados de Bakú.** La línea del juego no era ni la meta ni la salida. La meta de verdad está 147 m antes, y ahora el metro 0 es ese. La línea de salida está 36 m antes que la de antes: a 111 m de la meta. El eje, los garajes, la calle de boxes y el decorado siguen en el mismo sitio. La parrilla y el pórtico se han movido 36 m, y la torre de tiempos, con la meta.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, súmales 147 (y réstales 5972 si se pasan de la vuelta). El tramo 15 se ha partido por la meta: su segunda mitad es `baku-00`, y ahora son 16.

| Prueba | Meta, desde la línea de antes | Salida |
|---|---|---|
| Línea pintada, fotos de 2021 y 2022 | −146,6 y −146,4 m | −43,2 m las dos, y la primera casilla en −45,3 |
| Telemetría de clasificación, 12 vueltas de 2026 y 12 de 2024 | −149 (± 7) y −150 m (± 8) | |
| Primer coche parado en la parrilla, de 2023 a 2026 | | −30,7, −30,4, −31,7 y −31,3 m |
| Visa de la F2 de 2026, versión 2 (FIA, 24-09-2026) | | A 111 m de la meta: −36 m |
| La misma, versión 1 | | A 107 m: −40 m |
| Distancia oficial de la F1: 51 × 6,003 − 306,049 km | | A 104 m (± 25): −43 m |

- **Por qué 111 y no 104.** El coche parado no está en la línea. En Zandvoort, la telemetría pone la pole 1 m por detrás de la línea pintada, y en México, 5 m por delante. Con −31 m, la línea de Bakú sale entre −36 y −30 m, y 111 m la dejan en −36. Con 104 m, la pole estaría 12 m por delante de su línea.
- **Los 104 m son de otra época.** Casan con la pintura de las fotos de mayo de 2021 y abril de 2022 (103 m), y la distancia oficial no distingue: la longitud está redondeada al metro, y eso son ± 25 m en 51 vueltas. Lo más probable es que la salida se adelantara una casilla (8 m) antes de la carrera de 2023: desde entonces la pole para siempre en el mismo sitio. **Es una deducción**: ninguna foto posterior lo enseña, y la visa es de la F2, no de la F1.
- **Ojo con las otras rayas.** Las de −150, −100, −51 y −1 m cruzan la avenida cada 50 m y ya estaban en 2018: son del tráfico. La línea de antes del juego coincide con una de ellas. La de −83 m sale en 2021 y 2022 y no se sabe qué es.
- **Con la meta nueva**, `medir-meta.py` da −2 ± 7 m, y el primer coche parado, 116 m.
- **La meta cruza la parrilla.** Los 13 primeros salen por delante de ella y los demás por detrás. Todos dan las mismas vueltas.
- **La pole del juego sale unos 11 m por detrás de la pintada** (en −48 m). Es la separación de todos los circuitos y no se ha tocado.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 0,1 mm de diferencia como mucho |
| Bordes / ancho / alturas | | 0,011 / 0,43 / 0,041 m como mucho |
| Pole simulada, mediana de 12 semillas (real: 102,526 s) | 102,476 s | 102,469 s |
| Adelantamientos por carrera, 144 carreras (semillas 301–444) | 49,7 (± 1,4) | 49,7 (± 1,7) |
| Umbral que pediría `calibra.ts --carreras=18` (el del circuito es 1,93) | 1,79 (daría 44,9) | 1,60 (daría 45,1) |
| Boxes: entrada antes de la meta / salida | 370 / 249 m | 223 / 396 m |
| Con parada doble y bandera roja, semillas 42 y 7 | 82 paradas, 0 contactos con muros | 72 paradas, 0 contactos con muros |

- **Ni `poleAjuste` ni el umbral cambian.** Con el umbral de ahora salen 49 adelantamientos sin contar la primera vuelta, y `calibra.ts` busca 47,5. Los umbrales de la tabla son orientativos, porque 18 carreras varían mucho.
- **El ancho de la simulación** se vuelve a leer entre muestras, que van cada 23 m: 0,06 m de diferencia media, y hasta 0,43 donde la calle cambia de golpe. Los bordes que se ven no se mueven.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`), las de la versión anterior y las de la PR de México. Cada coche sigue en el mismo punto de la pista. La excepción son los que están en la parrilla, o llegando a ella tras una bandera roja: pasan a su casilla de ahora, para no quedar más allá del semáforo. Tras abrirla, la carrera no sigue igual que en la versión anterior.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=baku&metro=2797` (con `&original`, la versión sin tramos) o `/?tramos=baku` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar baku` las descarga.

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
- **La meta real está unos 165 m antes** que la del juego, según el cronómetro del vídeo. Corregido el 31-12-2026, con mejores medidas: ver «Meta y salida».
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
| 4958–5068, a la izquierda | Una grada | Puesta el 1-1-2027, más corta (5102–5172 de ahora). Ver «La grada de la avenida» |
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

## La grada de la avenida (1-1-2027)

Lo ven todos los jugadores, con y sin la reconstrucción. Solo es decorado. **Los metros de esta sección son los de ahora.**

`straightStands`: `{ "s": 5137, "side": -1, "offset": 10.5, "length": 70, "depth": 12, "angle": -4.5 }`.

**En la foto de abril de 2022** (la principal) la grada va de 5100 a 5170 m, a la izquierda. El frente se separa del eje de 15 m al principio a 23 m al final, y tiene unos 8 m de fondo. Los 110 m que se habían anotado (5105–5215) eran demasiados.

| | En la foto | En el juego |
|---|---|---|
| Largo | 70 m | 70 m |
| Frente, desde el eje | 15–23 m | unos 18 m en el centro, con el mismo giro |
| Fondo | 8 m | 12 m, el mínimo de una grada recta |
| Defensa de ese lado | — | a 9 m del eje |

**Por qué no cabía.** Estaba probada como `grandstands` sin separación. En las vistas aéreas la pista se dibuja 3,8 veces más ancha, la grada se escala con ella y el motor comprueba que así tampoco pise ninguna pista. Su fondo llegaba a la avenida de 2000–2150 m, que pasa a 33 m del eje en 5110 y a 98 m en 5170. Se colocaban 0 de sus 11 módulos. Una grada recta se mide a tamaño real y cabe.

**Efecto secundario.** Las casas de relleno de Bakú se reparten con un azar en cadena. Al hacer sitio a la grada cambian algunas, también lejos de ella. Las reglas que las separan de la pista son las mismas.

**Comprobado**: capturas desde el aire, de cerca y de lejos, y a bordo, con y sin la reconstrucción; `control.mjs miami,baku` sin fallos; `carril-boxes.mjs baku`, 0 defensas; `carrera-boxes.mjs baku --cola --roja`, sin contactos con muros. Sin medir en un móvil.

