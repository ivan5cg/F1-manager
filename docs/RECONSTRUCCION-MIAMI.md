# Reconstrucción de Miami

Vuelta completa en 14 tramos sobre la ortofoto del condado, repasada el 24-12-2026 con una vuelta a bordo de 2026. El eje y el relieve no cambian. **La meta sí, desde el 31-12-2026, y con ella los resultados de Miami.** Los tramos se ven en la carrera al añadir `?tramos=miami`. Sin ese parámetro solo cambian los puentes y cuatro gradas, de `data/visuales/miami.json`.

![Curvas 1, 4, 5, 7, 11, 14, 15 y 17, antes y ahora](visuales/miami/antes-despues.webp)

![Vista general, curvas 3, 8, 10, 12, 18 y 19, y la entrada de boxes](visuales/miami/curvas.webp)

![A bordo, con la reconstrucción](visuales/miami/a-bordo.webp)

## Meta y salida, dos líneas (31-12-2026)

**Cambia los resultados de Miami.** La meta de verdad está unos 155 m antes que la línea que usaba el juego, y ahora el metro 0 es ese. El eje, la parrilla, el pórtico, los garajes, la calle de boxes y el decorado siguen en el mismo sitio. La torre de tiempos va con la meta y se ha movido con ella.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, súmales 156 (y réstales 5422 si se pasan de la vuelta). El tramo 13 se ha partido por la meta: su segunda mitad es `miami-00`, y ahora son 14.

| Prueba | Meta, desde la línea de antes |
|---|---|
| Banda a cuadros pintada, ortofoto de enero de 2025 | −154,8 m |
| Línea de control del [plano de la FIA de 2026](https://www.fia.com/system/files/decision-document/2026_miami_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf) | −154 m (medida previa, sin repetir aquí) |
| Telemetría de clasificación, 2026, 2025 y 2024 | −162 (± 6), −158 (± 7) y −160 m (± 6), con el retraso estimado |

- **Se ha movido 156,04 m**: son 52 pasos exactos del eje. La banda pintada queda a 1,3 m de la meta del juego.
- **La salida real no está clara, y no se ha tocado.** En el juego queda a 156 m de la meta, donde estaba. La [visa de la FIA de 2026](https://www.fia.com/system/files/decision-document/2026_miami_grand_prix_-_competition_visa.pdf) dice 158 m. Pero en la ortofoto de 2025 hay una raya de lado a lado, justo delante de la primera casilla, a unos 137 m de la meta, y la pole paró en −18 m en 2024 y en 2026: las dos cosas pondrían la salida unos 18 m antes que en el juego. Falta una foto de 2026 con la pintura.
- **La meta cae en la casilla 19 de la parrilla.** Los 18 primeros salen por delante, uno justo encima y los demás por detrás. Todos dan las mismas vueltas, también tras una bandera roja.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 15 mm de lado y 0,12 m a lo largo, como mucho |
| Bordes / ancho / alturas | | 0,052 / 0,088 / 0,077 m como mucho |
| Agarre de referencia (`car.mu`) y curvas detectadas | 2,367 y 13 | 2,367 y 13 |
| Curvatura, muestra a muestra | | 0,0003 1/m como mucho |
| Pole simulada, mediana de las semillas 1–34 en seco (real: 87,798 s) | 87,728 s | 87,743 s |
| La misma, media | 87,757 s (± 0,09) | 87,756 s (± 0,09) |
| Adelantamientos por carrera, 144 carreras (semillas 301–444) | 45,5 (± 1,6) | 53,4 (± 1,7) |
| Umbral que pediría `calibra.ts --carreras=18` (el del circuito es 2,08; busca 37,5) | 2,6 (daría 35,7) | 2,69 (daría 39,7) |
| Boxes: entrada antes de la meta / salida | 400 / 225 m | 244 / 381 m |
| Con parada doble y bandera roja, semillas 42 y 7 | 83 paradas, 0 contactos con muros | 77 paradas, 0 contactos con muros |

- **`suavizado` en `data/circuitos/miami.json`**: el eje se guardaba con 102 puntos y ahora con 1807. A los trazados densos el motor les suaviza la curvatura en 22 m a cada lado, en vez de 12. La primera versión de este cambio no lo tenía en cuenta: las curvas salían más abiertas, y como el agarre de referencia se ajusta para clavar la pole, bajaba de 2,37 a 2,13. Con `suavizado` a 12 m la física es la de antes. Lo escribe `trasladar-meta.ts`, que se para si la física cambia, y lo vigila `tests/trasladar-meta.test.ts` contra el eje original.
- **Limitación: los adelantamientos suben unos 8 por carrera (± 2), y no es por la física.** Los minisectores se cuentan desde la meta, y al moverla se desplazan las zonas de adelantamiento: la frenada de 2863 m queda contada dos veces. Se corrige aparte, para todos los circuitos con la meta movida.
- **Ni `poleAjuste` ni el umbral de adelantamientos cambian.** Ya se pasaba antes del objetivo (30 × 1,25 = 37,5), así que la recalibración queda pendiente.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`), las de la versión anterior y las que ya guardaban dónde estaba la meta. Cada coche sigue en el mismo punto de la pista. Al volver a medir el eje, la vuelta sale 0,4 m más corta y los metros acumulados se pasan en proporción. El que está parado justo encima de la meta nueva, tras una bandera roja, la pasó al colocarse la parrilla, y esa hora se conoce. Las demás horas de paso se estiman: en Miami, con hasta 0,5 s de error en la parrilla tras la roja, y con menos de 2,5 s en todas las partidas de prueba. Tras abrirla, la carrera no sigue igual que en la versión anterior.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=miami&metro=1596` (con `&original`, la versión anterior) o `/?tramos=miami` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar miami` las descarga.

## Fuentes

- **Foto**: ortofoto del condado de Miami-Dade del 8 de enero de 2025, de 0,08 m y 0,1 m de error declarado. Es la misma toma en 84 puntos repartidos por toda la zona. Se descarga de Esri, en la edición archivada del 29 de enero de 2026, para que la medida se pueda repetir.
- **Otras miradas**: las del condado de 2021 a 2024, también en el archivo de Esri. La del 5 de abril de 2023 es la más próxima a un gran premio, pero es anterior a las obras de boxes. Solo se usó para contrastar.
- **El servidor del condado** (`gisweb.miamidade.gov`) sirve otra imagen que dice ser de 2026. Su fecha no se ha podido confirmar y no se ha usado.
- **El circuito está a medio montar.** Se ven los muros de casi toda la recta trasera, boxes, y las curvas 1 a 3, 7, 8, 17 y 18. Faltan junto al estadio, en los cruces de calles y en el aparcamiento de las curvas 11 a 15. No se ven gradas.
- **Alturas**: USGS 3DEP de 1 m, vuelo de 2024, solo para buscar peraltes. El relieve del juego no se ha tocado.
- **Vuelta a bordo de Antonelli** (https://www.youtube.com/watch?v=7pGVugNI59c), clasificación de 2026, 300 fotogramas: pintura, colores, muros y pórticos con el gran premio montado. Cada fotograma se sitúa por los pianos, que están medidos en la foto; entre ellos, ±30 m. No están en el repositorio.
- **Licencia**: la de Esri no permite redistribuir la imagen, y la del condado no se ha comprobado. No se guarda en el repositorio.
- **Variante**: la de Gran Premio en toda la vuelta. Los enlaces con otras pistas (575–598, 2287–2320, 2503–2526, 3990–4075, 4480–4500 y 5098–5114 m) se cierran con el muro.

## El eje no se ha tocado

| | Antes del encaje | Guardado |
|---|---|---|
| Desviación media del centro | 1,02 m | 0,98 m |
| Percentil 95 | 2,98 m | 2,54 m |
| Máximo | 3,82 m (4665 m) | 3,48 m (1815 m) |
| Más de 3 m | 4,7 % de la vuelta | **1,7 % de la vuelta** |

No llega al 10 % acordado para corregirlo, así que los resultados de Miami son los mismos y no ha hecho falta recalibrar. El ancho real medio es de 12,4 m y el del juego, de 13,3 m. Antes de anotar, `examinar` solo pidió quitar el puente de 4520 m. Ahora no pide nada.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y curvas 1 y 2 | 0–390 | 1,41 → 0,42 | 11,7–15,9 | 3 | 15 | 6 |
| 02 · Curva 3 | 390–834 | 1,04 → 0,35 | 11,7–12,2 | 2 | 8 | 14 |
| 03 · Curvas 4 y 5 | 834–1236 | 0,98 → 0,43 | 11,8–12,3 | 2 | 8 | 6 |
| 04 · Curvas 6 a 8 | 1236–1674 | 0,85 → 0,44 | 12,0–12,4 | 4 | 22 | 17 |
| 05 · Curva 9 | 1674–2109 | 1,97 → 0,32 | 11,6–12,5 | 0 | 11 | 3 |
| 06 · Curva 10 | 2109–2505 | 0,92 → 0,73 | 11,8–13,5 | 0 | 7 | 6 |
| 07 · Recta hasta la curva 11 | 2505–2922 | 1,19 → 0,53 | 11,9–15,3 | 1 | 6 | 3 |
| 08 · Curvas 11 a 15 | 2922–3402 | 1,45 → 0,44 | 9,9–16,6 | 8 | 15 | 9 |
| 09 · Curva 16 | 3402–3753 | 1,16 → 1,32 | 9,3–10,7 | 2 | 8 | 5 |
| 10 · Recta trasera, principio | 3753–4170 | 1,79 → 0,62 | 9,0–12,3 | 0 | 11 | 8 |
| 11 · Recta trasera, final | 4170–4587 | 1,27 → 0,88 | 11,0–11,9 | 0 | 2 | 2 |
| 12 · Curvas 17 y 18 | 4587–5010 | 2,12 → 0,80 | 10,9–15,4 | 4 | 16 | 8 |
| 13 · Curva 19 y recta de meta | 5010–5421 | 1,36 → 0,56 | 14,8–15,1 | 2 | 8 | 5 |
| **Vuelta** | 0–5421 | **1,37 → 0,59** | | 28 | 137 | 92 |

- **Los 0,59 m no son el error de los bordes.** En Miami la marca del borde es una línea blanca, una banda turquesa y otra línea blanca, de un metro en total. La herramienta mide a su centro, y el borde se ha puesto en el canto interior de la primera línea. Medido aparte en 2683 cortes, queda a 0,00 m de ese canto (mediana).
- En el tramo 09 el error sube (1,16 → 1,32 m) porque la pista está en la sombra del viaducto. Ahí los bordes se leyeron a mano, aclarando la foto.
- El tramo 08 lleva `anchoMax` de 19 m: en la curva 11 la pista mide 16,6 m.

## Qué cambió con el vídeo

- **Escapatorias**: las de las curvas 1, 3, 4, 5, 6, 7, 8, 17 y 18 están pintadas de turquesa hasta la barrera. En la foto de enero eran de asfalto oscuro. Siguen oscuras la de fuera de la curva 11 y el principio de la de la 6.
- **Colores**: el turquesa tira a verde (`22b5a5`) y los pianos son naranjas y blancos.
- **Muros**: lisos y forrados de publicidad, sin guardarraíl (`adWalls`).
- **Muros movidos**: el derecho de 3080 a 3298 m estaba a 13–16 m del eje y va a 2–3 m de la línea; el izquierdo de 3178 a 3270 m pasa de 7 a 2 m de la línea; y el izquierdo de 3884 a 4052 m, de 5 a 1,3 m.
- **Un piano** más, a la derecha, de 3392 a 3440 m.
- **Cuatro pórticos** más: 660, 955, 1895 y 2165 m.
- **La meta real está unos 130 m antes** que la del juego, según el cronómetro del vídeo. Corregido el 31-12-2026, con mejores medidas: ver «Meta y salida».

## Superficies y defensas

- **Escapatorias**: turquesa en casi todas (arriba). Las bandas junto a la línea y los rótulos «Miami» también van pintados.
- **Aparcamientos**: son del mismo color que las escapatorias. El límite lo ponen las defensas, y `cierres.py` no encuentra ninguna fuga.
- **Defensas**: unos 10,9 km de línea. El 64 % está calcado de la foto. **El 36 % (3,9 km) no estaba montado en enero.** Comparado con el vídeo, coincide salvo en los tres sitios corregidos; la distancia exacta sigue siendo estimada.
- **Dónde es estimado**: por la izquierda, 574–733, 796–1130, 1657–1720, 2130–2310, 2500–3339 y 3872–4064 m. Por la derecha, 620–650, 685–1290, 1660–2203 y 2614–3318 m. Va a 1,5–2 m de la línea o por el límite del asfalto nuevo.

## Boxes

- **Lo real**: la calle sale por la derecha hacia 4955–4995 m, tras la curva 18, y pasa por detrás de una zona turquesa. El muro va de unos 5165 a 205 m. A la salida rodea la curva 1 por dentro, a más de 20 m del eje, y se une a la pista entre las curvas 1 y 2, hacia 320–345 m.
- **En el juego**: la entrada está en 5022 m, la salida en 225 m y la calle dibujada va de 4902 a 470 m. Se junta antes a la pista, pegada al interior de la curva 1. No se ha tocado.
- **Arreglos de la salida**: en `miami-01` se añade la defensa exterior de la salida (`defensas[6]`, 183–300 m, unida a `miami-01/2` sin solapar el coche de seguridad), y el muro de hormigón que separa la salida de la pista lo dibuja el motor en `addPitWall()` para `T.pitInterior`. La calle va en gris sobre la zona turquesa de la entrada.

## Puentes y gradas

Lo ven todos los jugadores.

| Metro | En la foto | Ahora |
|---|---|---|
| 119 | Pasarela tras la meta | Puesta el 1-1-2027 (275 m de ahora). Ver «Pasarela de 275 m y gradas» |
| 451 | Pasarela ancha en la curva 3 | Puesta, pilares medidos |
| 1301 | Pasarela en la curva 6 | Puesta, pilares medidos |
| 1596 | Pasarela en la curva 8 | Puesta, pilares medidos |
| 2440 | Pasarela en la curva 10 | Puesta, pilares medidos |
| 2864 | Pasarela antes de la curva 11 | Puesta, pilares medidos |
| 3235 | Pasarela en la curva 13 | Puesta. El pilar derecho, a 13 m y no a 9,6 |
| 5150 | Pasarela larga que cruza la curva 19, boxes y la recta trasera | Puesta como un solo puente. Por eso se quita el de **4520 m**, que no cabía |
| 2920 | Ninguna | Quitada |

- Las de esta tabla se dibujan con y sin la reconstrucción, y ningún pilar pisa la pista ni la calle de boxes.
- **Los viaductos de la autopista** cruzan sobre la pista en 3376, 3432 y 3505 m, y se dibujan desde el 24-12-2026, cortados a los 35–60 m. El que corre junto a la recta trasera sigue sin dibujarse.
- **El estadio** está en su sitio real, dentro del trazado.
- **Gradas**: rehechas el 1-1-2027 con el plano del gran premio (abajo).

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 80 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 82 paradas, 0 contactos con muros, 0 posiciones fuera |
| Saltos de coches, semillas 42 y 7 | 1 y 5. Sin la reconstrucción, 6 y 7 |
| Choques entre coches, semillas 42 y 7 | 3 y 0. Sin la reconstrucción, 2 y 0 |
| Choques con bandera roja, semillas 42 y 7 | 4 y 9. Sin la reconstrucción, 5 y 9 |
| Objetos en pista, en escapatorias o ante la primera defensa | 0 |
| Objetos junto al carril de boxes | 2 señales en 230 m, a 1,6 m de los coches. Sin la reconstrucción, 2 en 4990 m |
| Control de los 31 circuitos | Sin fallos nuevos |
| Un gran premio desde el menú, con los tramos | Sin errores de página |

Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes entera con una parada y la vista general.

## Estimado

- El 36 % de las defensas (arriba).
- La separación, el fondo y la altura de las gradas, y sus extremos con ±20 m.
- El tipo de cada barrera, por su aspecto desde arriba.
- Los bordes en el cruce de calles de 2625–2668 m y bajo los viaductos y pasarelas, en línea con lo que se ve a cada lado.
- El ancho de la banda turquesa junto a los muros, que se estrecha para que quepa.

## Sin comprobar

- Alturas y formas de pianos y defensas.
- Rendimiento en un móvil. Ahora pesa 1,25 M de triángulos como mucho; antes, 1,60 M.

**Peraltes**: medidos en el modelo de 1 m. Ninguna curva llega a 2°, así que no se ha puesto ninguno.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 2,08 a 2,37. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 37,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 34,9 (± 2,0) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.

## Pasarela de 275 m y gradas (1-1-2027)

Lo ven todos los jugadores, con y sin la reconstrucción. Solo es decorado. **Los metros de esta sección son los de ahora.**

**Fuente de las gradas**: el plano del campus del Gran Premio de Miami de 2026 ([copia en PDF](https://www.coloma.it/images/F1E-Miami-2026-Circuit-Map.pdf)). La web oficial no respondió en la dirección del plano. Coincide en las zonas con el [plano de gradas de miami.gp](https://www.miami.gp/en/map-of-the-grandstands-23). El plano se encajó sobre el eje del juego (error mediano de 2,5 m, p90 de 15 m). Sus pasarelas caen a 270, 606 y 5329 m, y las del juego están a 275, 607 y 5306: de ahí el margen de unos ±20 m. Es un plano de visitante, no de obra: el fondo y la separación no se miden en él. El PDF no está en el repositorio.

| Grada | En el plano (m, lado) | Antes | Ahora (separación del asfalto) |
|---|---|---|---|
| Meta | 15–231, izquierda | −34–306 | 15–232, pegada a la defensa |
| Curva 1 Norte | 351–408, izquierda | 491–581 | 355–398, 27 m |
| Marina (tres bloques) | 1563–1659, **derecha** | 1501–1611, izquierda | 1563–1593 (60 m), 1598–1628 (54 m) y 1633–1660 (38 m) |
| South Beach | 3087–3156, derecha | No había | 3087–3142, 31 m |
| North Beach | 3234–3440, izquierda | 3251–3381 | Igual: acaba antes de la pasarela de 3391 |
| Curva 18 | 5019–5235, derecha | 4971–5056 | 5040–5105 (22 m) y 5110–5230 (30 m) |

- Las tres de 491, 1501 y 4971 m no se veían en las capturas de antes.
- El lado «derecha» e «izquierda» es en el sentido de la marcha.

**Pasarela**: `{ "s": 275, "right": 33, "left": 24, "angle": 3, "cantilever": 1 }`.

- En la ortofoto de 2025 va de 25 m a la izquierda (metro 270–276) a 36 m a la derecha (272–279).
- A la izquierda lleva pilar a 24 m, donde está su escalera. Antes caía dentro de la tribuna de meta, que ahora acaba antes, como en el plano.
- A la derecha acaba en voladizo contra la fachada del edificio de garajes del juego, así que no hay ningún pilar en la calle de boxes. El tablero empieza a 7 m de altura.

**Comprobado**: capturas desde el aire y a bordo, con y sin la reconstrucción; `control.mjs miami` sin fallos; `carril-boxes.mjs miami`, 0 defensas; `carrera-boxes.mjs miami --cola --roja`, 43 paradas y 0 contactos con muros. Sin medir en un móvil.

