# Reconstrucción de Imola

Vuelta completa en 12 tramos sobre ortofoto, con peraltes, puentes, gradas y calle de boxes contrastados con la foto. El eje de simulación y los adelantamientos no se han calibrado. **Sí cambian los resultados** de Imola: los boxes pasan a la derecha (commit `1e92363`) y, después, el ancho y las líneas de boxes son los medidos.

Los tramos se ven en la carrera con `?tramos=imola`. Sin ese parámetro, los jugadores ya notan los cambios de `data/visuales/imola.json` (peraltes, puentes, gradas, calle de boxes), el orden de dos gradas en `public/assets/env-tracks/imola.json` y el lado de boxes.

![Sin reconstruir y reconstruido](visuales/imola/antes-despues.webp)

![Otras curvas](visuales/imola/curvas.webp)

![A bordo](visuales/imola/abordo.webp)

En la primera imagen, la columna «sin reconstruir» es la vista sin tramos (`&original`) con los datos generales de hoy: por eso ya lleva las gradas y los puentes nuevos.

## Cómo verlo

Con `npm run dev`: `/vuelta.html?circuito=imola&metro=700` (con `&original`, sin tramos) o `/?tramos=imola` dentro del juego. Las fotos son locales; en otro equipo, `npm run circuito -- preparar imola` las descarga.

## Fuentes

- **Medidas**: Esri World Imagery archivada (versión 12718 de Wayback), satélite del 27-07-2025 de 0,31 m. Es posterior al último gran premio y es la que manda. Se lleva a la ortofoto regional (`rectifica-imola.json`): se desplazaba unos 0,4 m al oeste y 0,6 m al norte.
- **Contraste**: ortofoto de la Regione Emilia-Romagna, vuelo de marzo de 2022, 0,2 m, CC BY 4.0. Los bordes se calcaron sobre ella.
- **Alturas**: DTM LiDAR de la misma región, 2022, 0,5 m, CC BY 4.0. Solo para los peraltes.
- Licencia en `data/circuitos/LICENCIA-RER.txt`. No se sube ninguna foto.
- La georreferencia no se ha cambiado. Los nombres y límites de los 12 tramos están en `data/tramos/vueltas/imola.json`.

## Bordes

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–411 | 0,95 → 0,66 | 9,6–15,2 | 1 | 4 | 3 |
| 02 · Variante Tamburello | 411–915 | 1,29 → 0,32 | 9,6–11,0 | 3 | 10 | 7 |
| 03 · Recta hacia Villeneuve | 915–1230 | 2,25 → 0,21 | 10,1–11,0 | 2 | 6 | 3 |
| 04 · Variante Villeneuve | 1230–1500 | 1,35 → 0,16 | 9,9–11,1 | 4 | 5 | 3 |
| 05 · Tosa | 1500–1899 | 1,29 → 0,31 | 9,4–13,0 | 3 | 12 | 9 |
| 06 · Subida a Piratella | 1899–2220 | 1,35 → 0,38 | 9,3–10,4 | 0 | 2 | 2 |
| 07 · Piratella | 2220–2577 | 1,42 → 0,19 | 9,4–12,2 | 2 | 6 | 4 |
| 08 · Acque Minerali | 2577–3036 | 1,24 → 0,32 | 10,0–11,4 | 5 | 13 | 7 |
| 09 · Variante Alta | 3036–3519 | 1,57 → 0,62 | 9,5–12,3 | 7 | 10 | 7 |
| 10 · Bajada a Rivazza | 3519–3999 | 1,79 → 1,12 | 9,4–10,6 | 0 | 6 | 3 |
| 11 · Rivazza | 3999–4419 | 1,26 → 0,20 | 10,0–11,0 | 4 | 10 | 8 |
| 12 · Variante Bassa y entrada a meta | 4419–4914 | 1,15 → 0,42 | 10,1–15,8 | 1 | 12 | 2 |

Vuelta: 1,37 → 0,44 m de error medio en 981 marcas, mediana 0,25 m y 48 marcas a más de 1,5 m.

**Eje sin tocar.** Con los bordes medidos, el eje queda a 0,51 m de mediana y 2,58 m en el p95; el peor punto son 4,00 m en el metro 1077, y solo el 4 % de la vuelta pasa de 3 m (el umbral de la guía es el 10 %). El ancho del juego sale de los mismos bordes desde el 31-12-2026 (abajo).

## Gravas y pintura

El color dejaba las gravas dentadas, con mordiscos de hierba que no están en la foto. En Tamburello, Villeneuve, Piratella, Rivazza y la recta de meta van ahora calcadas a mano sobre el satélite de 2025: curvas limpias, escritas como `forzadas` en `colores-imola.json`, que mandan sobre el color. Junto al muro del río, en Tamburello, la franja de asfalto tiene 3 m constantes (702–1032 m). En la recta de meta están las camas y el trazado antiguo de la última variante.

Franjas verdes confirmadas en la foto y dibujadas: exterior (680–725 m) e interior (680–710 y 870–915 m) de Tamburello, exterior a 995–1015 m, interior de Villeneuve (1320–1350 m), salida de Villeneuve (1525–1545 m, no a 1470 m: ahí solo hay piano), Piratella (exterior 2320–2380 y 2455–2465 m, interior 2320–2345 m), Rivazza (exterior hacia 4160 m, interior 4260–4290 m con la publicidad pintada) y la variante antigua de la recta.

## Peraltes

Medidos en el LiDAR; positivo es que sube hacia la derecha.

| Curva | Metros | Peralte |
|---|---|---|
| Tosa | 1661–1797 | 2,9° |
| Piratella | 2271–2462 | 3,6° |
| Salida de Piratella | 2520–2601 | 2,5° |

El error p95 frente a lo medido baja de 2,35° a 1,51°. El máximo sigue en 3,56° (metro 507).

## Puentes y gradas

El juego ponía tres puentes (2035, 3130 y 3855 m) donde la foto no tiene ninguno. Ahora hay cuatro pórticos (276, 2129, 3002 y 4426 m) y el puente de carretera antes de Rivazza (3942 m).

Gradas que se ven: las tres de Acque Minerali, las dos de Tosa, las dos antes de Rivazza, la larga junto a la Variante Bassa y la principal de cubierta solar (102–270 m), declarada en `straightStands`. Se ha quitado una grada de OpenStreetMap de 191 × 42 m hacia el metro 1850, donde la foto solo tiene una ladera con terrazas (`noStandZones`).

## Calle de boxes

- La foto y el plano de la FIA sitúan los garajes a la derecha. El juego los tenía a la izquierda. Con el cambio, la pole simulada (8 semillas) pasa de +0,017 a +0,004 s de error mediano, sin recalibrar, y los adelantamientos por carrera (40 carreras) de 63,4 a 60,4; entre tandas de 10 van de 58 a 71.
- El dibujo se separa desde ≈4445 m (antes 4384), queda tras el muro hacia 4545 m y se reincorpora hacia 405 m (antes 360). La tabla de `RECORRIDO-BOXES.md` está al día.
- La meta y `FILA_GARAJES` no se han tocado. La entrada y la salida de la simulación, sí: ver abajo.

## Ancho y líneas de boxes de la simulación (31-12-2026)

**Cambia los resultados.** El eje, la meta, los garajes y la pérdida por parada (27 s) no cambian, y no se ha tocado ningún ajuste.

| | Antes | Ahora | De dónde sale |
|---|---|---|---|
| Ancho | 13 m, fijo | 10,8 m de media, 10,4 de mediana (9,3 a 15,5) | Bordes de los 12 tramos (`recentrar.ts imola --solo-ancho`) |
| Entrada | 4429 m | 4489 m | Línea transversal que cruza la pista y el carril, satélite de 2025 |
| Salida | 280 m | 454 m | Línea transversal donde acaba la de salida de boxes, misma foto |
| Fila con bandera roja (`boxes.fila`) | 255 m | 225 m | Línea de final de limitación, donde acaba el muro, misma foto |

- `boxes.fila` es nuevo. La simulación paraba al primero de la fila 25 m antes de la salida; con la salida en 454 m, la fila quedaba sobre la pista y los coches se pisaban.
- Con la pista más estrecha, el carril dibujado va a 11,7 m del eje fuera de la recta y cae sobre el asfalto de la foto. Se separa y se une donde antes (4444 y 405 m).

| Medida | Antes | Ahora |
|---|---|---|
| Pole, 6 semillas, frente al objetivo de 76,69 s | +0,17 s | +0,17 s |
| Adelantamientos por carrera, 20 carreras (objetivo, 24; sin calibrar) | 58,8 | 58,6 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 24,0 s | 23,9 s |
| Coches dibujados, 5 carreras: choques / frenadas bruscas / derrapes | 14 / 146 / 18 | 13 / 17 / 4 |

## Comprobaciones

Las de la tabla son de antes del cambio del 31-12-2026.


| Prueba | Resultado |
|---|---|
| `validar` | 12 tramos, 0 incidencias |
| `comprobar`, semilla 42 | 42 paradas, ningún coche fuera de la calzada, 0 choques, 0 contactos con muros; 1 salto, 2 derrapes, 28 frenadas, 12 acelerones, 27 «movido» |
| La misma carrera sin reconstruir | 0 saltos, 0 derrapes, 0 choques, 27 frenadas, 14 acelerones, 27 «movido» |
| Semillas 42, 3, 7 y 11, reconstruido / sin | Saltos 7 / 5, derrapes 7 / 1, choques en boxes 4 / 5, muros 0 / 0 |
| Dobles paradas y bandera roja | 3 choques en boxes en los dos casos, 0 muros, 0 mecánicos |
| `control.mjs imola` | Sin fallos |
| `finde.ts imola 42` dos veces | Mismos resultados (solo cambia el tiempo de cálculo) |

Los **derrapes** son lo único que empeora. Son momentos de 15° a 22° entre la marcha y el morro de un coche dibujado, casi siempre en el metro ≈4143 (frenada de Rivazza) y en la llegada a Tamburello (≈630 m). No vienen de un salto de ancho ni de un quiebro de los bordes:

| Metros | Ancho (m) | Cambio máximo de ancho (cm/m) | Flecha máxima del borde en 12 m (m) |
|---|---|---|---|
| 600–660 | 10,54–11,00 | 1,8 | 0,10 |
| 4113–4173 | 10,50–10,77 | 2,5 | 0,16 |
| Toda la vuelta, p95 / máximo | — | 4,8 / 10,3 | 0,13 / 0,51 |

No se han tocado los bordes. La calzada reconstruida es 2 m más estrecha que la del juego y es posible que ahí los coches se aparten de forma más brusca; no está comprobado.

La auditoría de «objetos en pista o escapatorias» da 0 avisos (los 207 de antes eran triángulos que el auditor se inventaba, corregido en `entorno.mjs`). La de «objetos delante de la primera defensa» lista cuatro, que pone el motor sobre la hierba: un árbol (1053 m), dos postes de luz (3375 y 4167 m) y una torre de televisión (696 m).

## Desviaciones conocidas

- La grada grande de Tosa (≈1728 m) queda unos 25 m más atrás que en la foto: el motor la retira hasta pasar la escapatoria.
- Para que las dos gradas de Tosa se dibujen hubo que invertir su orden en `env-tracks/imola.json`. Si se regenera con `scripts/entorno.py`, la grande vuelve a desaparecer.
- Los pórticos reales son estrechos; el motor dibuja pasarelas con publicidad.
- Los bolardos y salchichas de `sausageKerbs` no se dibujan en tramos reconstruidos (limitación del motor).
- Los bordillos amarillos de la Variante Alta van pintados en plano, con el piano tricolor estrechado a 0,7 m.
- El pavimento gris del paddock (≈4520–4560 m) lo dibuja el motor, igual que sin tramos; no sale de estas capas.
- No están el río Santerno, el estadio ni los edificios de alrededor.

## Estimado

- **Toda la vuelta**: defensas y vallas leídas en planta; bajo los árboles se ha seguido la línea que se ve a cada lado. Altura, tipo y color de las barreras no se ven en la foto.
- **Pianos**: metros y anchos leídos en tiras enderezadas; altura y dientes los pone el motor.
- **Pórticos y puente**: la posición a lo largo de la vuelta está medida; la distancia de los pilares se ha llevado por detrás de la defensa (hasta 5 m más de lo que se ve).
- **Gradas**: altura, filas y colores.
- **0–411 m**: fondo y altura de la tribuna principal. El techo blanco de ≈-13 a 73 m no se ha identificado como grada y no se ha puesto.
- **3343–3404 m**: color de los bordillos amarillos (en 2025 se ven más pálidos que en 2022).
- **4100–4200 m**: la mancha oscura del interior de Rivazza se ha puesto como asfalto; el material es dudoso.
- **4470–405 m**: inicio y final de la calle de boxes dibujada, ±20 m. Las líneas transversales, ±1 m.

## Sin comprobar

- El circuito en un móvil y su consumo de memoria y triángulos.
- El relieve del juego (GEDTM30) frente al LiDAR: difiere 0,4 m de mediana y 2,8 m como mucho (metro 2726), con 34,3 m de desnivel. No se ha cambiado.
- El README aún dice que el relieve de Imola sale de TINITALY.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,25 a 2,07. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 30 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 28,2 (± 2,6) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
