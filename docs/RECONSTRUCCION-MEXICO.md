# Reconstrucción de México (Autódromo Hermanos Rodríguez)

Vuelta completa en 10 tramos sobre satélite, sin peraltes. Los jugadores la ven desde el 23-12-2026 (`ACTIVADOS`). **El eje y el ancho de la pista sí cambian para todos los jugadores**, y con ellos los resultados de México. También cambian los puentes y los árboles, en `data/visuales/mexico.json`.

![Curvas 1, 2, 4, 5, 7, 8, 10 y 11, Foro Sol y curva 17, antes y ahora](visuales/mexico/antes-despues.webp)

![Vuelta completa, curvas 8 y 9, y salida de boxes](visuales/mexico/curvas.webp)

![A bordo: curvas 1, 6, 8, 12, 14 y 17](visuales/mexico/a-bordo.webp)

## Meta y salida, dos líneas (31-12-2026)

**Cambia los resultados de México.** La línea del juego era la de salida. La meta de verdad está 231 m antes, y ahora el metro 0 es ese. La parrilla, el pórtico, el eje, los boxes y el decorado siguen en el mismo sitio.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, súmales 231 (y réstales 4273 si se pasan de la vuelta). El tramo 10 se ha partido por la meta: su segunda mitad es `mexico-00`, y ahora son 11.

| Prueba | Meta, desde la línea de antes | Salida |
|---|---|---|
| Línea pintada de lado a lado, fotos de 2021 y la actual | −232 y −230 m | Casillas de la F1 tapadas hasta 0 m, en la actual |
| Telemetría de clasificación, 12 vueltas de 2026 y 12 de 2025 | −231 y −229 m (± 6) | |
| Coches parados en la parrilla, 2026 y 2025 | | La pole, en +5 m los dos años |
| Distancia oficial: 71 × 4,304 − 305,354 km | 230 m entre las dos | |

- **La telemetría llega con retraso.** En bruto daba −195 y −192 m. El retraso se ha medido en Austin (0,57 s) y Zandvoort (0,41 s), donde la foto enseña la línea a cuadros. Con la meta nueva, `medir-meta.py` da −1 ± 6 m.
- **Por qué 231 y no 230**: son 77 pasos exactos del eje. Así ningún tramo cambia de forma.
- **La pole del juego sale 17 m por detrás de la real** (−12 y no +5 m). No se ha tocado.
- **En las dos fotos hay otra parrilla**, que acaba en unos −115 m. Es de otra configuración: la telemetría no la usa.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 0,1 mm de diferencia como mucho |
| Bordes / ancho / alturas | | 0,013 / 0,10 / 0,010 m como mucho |
| Pole simulada, mediana de 12 semillas (real: 76,514 s) | 76,550 s | 76,503 s |
| Adelantamientos por carrera, 144 carreras (semillas 301–364 y 401–480) | 57,7 | 62,8 |
| Umbral que pediría `calibra.ts --carreras=18` (el del circuito es 1,69) | 2,24 (daría 36,5) | 2,42 (daría 41,5) |
| Boxes: entrada antes de la meta / salida | 420 / 300 m | 189 / 531 m |
| Con parada doble y bandera roja, semillas 42 y 7 | 0 contactos con muros | 91 paradas, 0 contactos con muros |

- **`poleAjuste` no cambia**: la pole queda a 0,011 s de la real.
- **El umbral de adelantamientos tampoco.** Seguramente suben algo, unos 5 por carrera (± 5, al 95 %). Las semillas 301–364 dan 55,3 → 62,4; las 401–480, 59,7 → 63,1; y una tanda anterior de 48, 63,0 → 66,9. Las tres suben, pero ninguna basta por sí sola: de una carrera a otra varían ± 22. Ya se pasaba antes del objetivo (30 × 1,25 = 37,5), así que la recalibración sigue pendiente. Los umbrales de la tabla son orientativos, porque 18 carreras tienen un error de ± 10. No se han aplicado.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`): cada coche sigue en el mismo punto de la pista. Al que estaba entre las dos metas se le cierra la vuelta, a la hora a la que pasó por la nueva. Los pasos por minisector se recalculan. Frente a la carrera original, el error típico es de 1 ms, y de hasta 2 s si acababa de parar en boxes. En las vueltas de las que solo se guardaba el paso por meta, llega a 10 s si hubo parada (solo afecta a la gráfica de huecos). Tras abrirla, la carrera no sigue igual que en la versión anterior.
- La primera vuelta del juego es 231 m más corta que las demás, como en la realidad.
- La torre de tiempos va junto a la meta y se ha movido con ella.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=mexico&metro=2681` (con `&original`, la versión sin tramos) o `/?tramos=mexico` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar mexico` las descarga.

## Fuentes

- **Foto**: Esri World Imagery archivada el 08-06-2022 (versión 44710), satélite del 19 de febrero de 2021 (Maxar WV03), de 0,31 m y 5 m de error declarado. La fecha es la misma en 123 puntos: 41 repartidos por la vuelta y otros tantos a 90 m a cada lado.
- **Contraste**: versión 19187, satélite del 14 de enero de 2020 (WV02), de 0,5 m. Casa con la principal a unos 0,3 m, sin desplazarla.
- **Foto actual** (24-02-2025): solo para ver qué ha cambiado. El trazado es el mismo, también dentro del estadio.
- **Licencia**: la de Esri no permite redistribuir las imágenes. No se guardan en el repositorio.
- **Relieve**: no se ha tocado. Es el del modelo mundial de 30 m, recolocado en metros de vuelta con el eje nuevo, sin cambiar las alturas.

## Eje corregido

Se apartaba más de 3 m en el 19 % de la vuelta, por encima del 10 % acordado. `recentrar.ts` lo ha llevado al centro de las líneas medidas y ha recolocado tramos, decorado y boxes.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 0,96 m | 0,02 m |
| Percentil 95 / máximo | 6,43 / 7,22 m (519 m, recta principal) | 0,54 / 1,36 m |
| Longitud de la vuelta | 4297 m | 4273 m (oficial: 4304 m) |
| Ancho medio de la pista | 12,2 m | 13,2 m, medido por tramos |
| Pole simulada, mediana (real: 76,51 s) | 76,78 s, 10 semillas | 76,59 s, 12 semillas |
| Adelantamientos por carrera, 18 carreras | 58,2 (tandas de 6: 60,7, 68,5 y 45,3) | 71,9 (tandas de 6: 61,7, 88,2 y 65,7) |

- `poleAjuste` pasa de −0,141 a −0,25.
- **El umbral de adelantamientos no se ha tocado.** Suben 14 por carrera, pero las tandas varían entre sí hasta 26, así que 18 carreras no bastan para separar el efecto del azar. El objetivo es 30, y ya se superaba antes.
- **La vuelta mide 31 m menos que la oficial.** Parte puede venir de la escala de la georreferencia (0,9956), que se ha conservado.
- Boxes, en la simulación: entrada en 3853 m (sigue a 420 m de la meta) y salida en 300 m.

## Qué cambió con el vídeo (24-12-2026)

Vuelta a bordo de Hamilton, clasificación de 2026 (https://www.youtube.com/watch?v=2J4PA64Gn3s), 231 fotogramas. No están en el repositorio. Cada uno se sitúa por los pianos y los vértices: ±15 m. La foto aérea es de 2021, así que en la pintura manda el vídeo.

- **Pianos rojos y blancos**, sin verde. Confirma los 37 que había, y se añade uno: la izquierda de la curva 15 (3692–3738 m), que en la foto tapaban las gradas. El muro de detrás se ha apartado de 1,3 a 3 m.
- **Césped verde**, no seco (`biome` pasa de `seco` a `bosque`).
- **Franjas verdes** detrás de los pianos de casi todas las salidas.
- **Escapatoria izquierda de las curvas 8 y 9**: sigue pintada, ahora entera de rojo. La derecha de la 7 y la 8, blanca con una franja roja.
- **Curvas 1 y 6**: asfalto con la franja verde. En 2021 eran turquesas.
- **Estadio**: ya no están las bandas blancas. Azul por fuera de las curvas 13 y 14, y verde por dentro. La isla de la entrada a boxes, morada.
- **Muros lisos forrados de publicidad** (`adWalls`) y un pórtico más, en 3230 m (±30 m).
- **La entrada a boxes coincide** con la real: se separa tras la curva 16 y va por dentro de la 17.
- **La meta real está unos 200 m antes** que la del juego, según el cronómetro. Corregido el 31-12-2026: ver «Meta y salida».

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–432 | 0,51 → 0,48 | 9,0–15,4 | 0 | 8 | 4 |
| 02 · Recta principal | 432–861 | 0,13 → 0,14 | 12,2–13,5 | 1 | 5 | 2 |
| 03 · Curvas 1 a 3 | 861–1308 | 0,31 → 0,23 | 12,1–18,1 | 5 | 9 | 7 |
| 04 · Recta trasera | 1308–1752 | 0,11 → 0,11 | 11,7–12,6 | 2 | 4 | 2 |
| 05 · Curvas 4 a 6 | 1752–2139 | 0,36 → 0,18 | 12,4–16,5 | 6 | 7 | 10 |
| 06 · Curvas 7 y 8 | 2139–2520 | 0,21 → 0,19 | 11,8–13,8 | 4 | 18 | 6 |
| 07 · Curvas 9 a 11 | 2520–3009 | 0,24 → 0,18 | 11,4–14,7 | 7 | 12 | 12 |
| 08 · Recta hasta la curva 12 | 3009–3450 | 0,44 → 0,40 | 12,2–13,9 | 4 | 4 | 2 |
| 09 · Curva 12 y Foro Sol (13 a 16) | 3450–3861 | 1,08 → 0,96 | 12,1–17,7 | 7 | 8 | 8 |
| 10 · Curva 17 y recta de meta | 3861–4272 | 0,22 → 0,24 | 13,6–16,1 | 2 | 10 | 1 |
| **Vuelta** | 0–4272 | **0,32 → 0,27** | | 38 | 85 | 54 |

- **Error de borde**: distancia lateral media a las marcas claras de la foto. «Antes» ya lleva el eje corregido.
- **En el tramo 09 no mide bien**: en 2021 había pintado otro trazado dentro del estadio, y la herramienta lo toma por la línea buena. Ahí los bordes salen de la foto de 2020.
- **`anchoMax`** declarado en cuatro tramos, porque la pista es así de ancha en la foto: curva 1 (18,1 m), curvas 4 y 5 (16,5 m), entrada del estadio (17,7 m) y salida de la 17 (16,1 m).

## Cómo se han resuelto los puntos difíciles

- **Foro Sol**: en 2021 el asfalto tiene bordillos y líneas de otros dos trazados. El de la F1 se ve entero en la foto de enero de 2020, entre dos bandas blancas, y en 2021 quedan sus marcas en el suelo. Se ha calcado de 2020.
- **Óvalo y antigua Peraltada**: son del mismo asfalto y quedan fuera de las defensas.
- **Enlaces de las curvas 4 a 7**: van como asfalto dentro del triángulo, no como pista.
- **Pasarelas, gradas y árboles**: tapan parte de los bordes. Ver «Estimado».
- **Hierba**: lo que en 2021 parece tierra está verde en 2020. **No se ha anotado ninguna grava.**

## Superficies y defensas

- **Escapatorias**: asfalto en las curvas 1, 6, 9, 10, 11 y 12 y en todo el estadio, y hierba en el resto.
- **Pintura**: la de 2026 (arriba). Son colores lisos, sin rótulos.
- **Defensas**: 7,7 km de línea. `cierres.py` no encuentra ninguna fuga.
- **Un muro temporal sin poner**: la valla recta que en 2021 cruza el aparcamiento de las curvas 4 a 6. En 2020 no está.

## Boxes

- **Lo real**: el carril se separa hacia 3810 m, tras la curva 16. El muro va de unos 4050 a 110 m, y la salida acaba en una línea transversal en 324 m.
- **En el juego**: el carril sale de OpenStreetMap y va de 3809 a 339 m, casi donde el real. Ninguna defensa lo invade (`carril-boxes.mjs`). No se ha movido.
- **Garajes, en su sitio desde el 31-12-2026 (cambia los resultados)**. En metros de ahora, van de 6 a 307 m, y antes, de 4192 a 406. Es lo que mide el edificio en la foto de 2021: el alero va de 3 a 308 m y la fachada, de 6 a 307. La medida anterior, «de unos 4070 a 90» (28 a 321 de ahora), era menos precisa. El juego reparte los 11 equipos por todo el edificio. La fila dibujada ya no se separa de la de la simulación (`pitBoxVisual`, quitado).

| Garajes | Antes | Ahora |
|---|---|---|
| Pole simulada, mediana de 6 semillas (real: 76,514 s) | 76,54 s | 76,66 s |
| Adelantamientos por carrera, 96 carreras (semillas 101–196) | 59,9 | 59,4 |
| Tiempo perdido por parada, con 2,4 s parado | 23,5 s | 23,5 s |
| De la entrada al cajón, primer y último equipo | 5,7 y 25,3 s | 10,3 y 22,6 s |
| Espera por el compañero y por el tráfico, media por parada | 0,04 y 0,09 s | 0,02 y 0,07 s |
| Carrera en 3D con parada doble y bandera roja, con y sin la reconstrucción | | 82 paradas, 0 contactos con muros |

- **Bandera roja**: la fila para en 330 m, al final de los garajes (`boxes.fila`). Con ella en 506 m, los coches se amontonaban al entrar: 103 choques dibujados en 8 carreras; ahora, 51 (75 con los garajes de antes).
- **Entre 178 y 260 m la valla de la derecha va hasta 5 m más afuera** que la real, para que quepa el carril del juego.

## Puentes, árboles y gradas

Los ven todos los jugadores.

| Metro | En la foto | Ahora |
|---|---|---|
| 280 | Pasarela de celosía | Puesta, pilares medidos |
| 667 | Pasarela de celosía | Puesta, pilares medidos |
| 1333 | Pasarela de celosía | Puesta, pilares medidos |
| 1637 | Pasarela de celosía | Puesta, pilares medidos |
| 3793 | Pasarela cubierta, tras la curva 16 | Puesta. El pilar derecho, a 20 m y no a 23,8, para que quepa |
| 580 | Ninguna | Quitada |
| 686 | Viaducto de una calle | **Sin poner**: el juego no tiene viaductos |
| 3745 | Paso entre las dos gradas del estadio | **Sin poner** |

- **Árboles**: quitados del triángulo de las curvas 4 a 7, donde uno caía sobre el asfalto del enlace.
- **Gradas**: no se han tocado. La norte del estadio está puesta desde el 24-12-2026. Las dos de dentro de las curvas 2 y 3 no salen en la foto de 2021, pero sí en la de 2025, y se quedan.
- **El campo de béisbol** estaba a la derecha de la curva 13. Ahora está en su sitio real, dentro del trazado, a la derecha de la recta principal.
- **El viaducto de 691 m** se dibuja como puente de carretera.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 10 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 82 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 91 paradas, 0 contactos con muros, 0 posiciones fuera |
| Libres y clasificación, semilla 42 | 209 salidas de garaje, 0 contactos con muros |
| Fallos de dibujo en la carrera de la semilla 42, con y sin la reconstrucción | Saltos 12 y 11, frenadas 14 y 5, acelerones 15 y 20, derrapes 27 y 28, choques 2 y 2, un mecánico rozado en las dos |
| Objetos en pista o escapatorias | 1: una defensa que roza el borde de una escapatoria en 1776 m, con un solo punto |
| Choques con bandera roja, semilla 7 | 12, con y sin la reconstrucción |
| Un gran premio desde el menú, con los tramos | Sin errores de página |
| Un fin de semana simulado dos veces, semilla 42 | Mismo resultado |
| Control de los 31 circuitos | Sin fallos nuevos. No se ha tocado `control-base.json` |
| Triángulos | 1 066 000, menos que Montreal (1 256 000) y que Spa (1 454 000), que ya está activado. Medido con calidad de escritorio |

Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes entera con una parada y la vista general.

## Estimado

- **Bordes tapados**: el derecho de la recta principal bajo los árboles (330–930 m), leído en los claros; los dos lados bajo las gradas del estadio (3725–3765 m) y bajo las pasarelas; y el derecho en la sombra de la grada (3850–3880 m). Van en línea con lo que se ve a cada lado.
- **Borde derecho en la salida de boxes**: pasa de la línea del carril al borde del asfalto entre 300 y 345 m.
- **Defensas**: la derecha de la recta principal, que solo se ve a trozos entre los árboles; las de dentro del estadio, leídas a 0,5 m; el interior de la curva 12; y los cierres de los accesos de servicio (hacia 63, 128, 3100 y 3260 m).
- El tipo de cada barrera, por su aspecto desde arriba.
- El contorno de las zonas pintadas nuevas, sacado del vídeo a ojo.

## Sin comprobar

- **Exactitud absoluta**: 5 m declarados por Esri. Las dos fechas casan, pero pueden compartir el mismo error.
- **Peraltes**: no se ha buscado un modelo de alturas mejor que el mundial de 30 m, que no sirve para medirlos.
- Alturas y formas de pianos y defensas.
- Rendimiento en un móvil. Pesa 1,37 M de triángulos como mucho.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,69 a 2,19. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 37,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 39,3 (± 2,1) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
