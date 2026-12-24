# Reconstrucción de Madrid (Madring)

Vuelta completa en 17 tramos. Está oculta: se ve con `?tramos=madrid` y no está en `ACTIVADOS`. **El eje, el ancho, el relieve y los boxes sí cambian para todos los jugadores**, y con ellos los resultados de Madrid. También cambian los túneles, las pasarelas, las gradas y el color de los pianos, en `data/visuales/madrid.json`.

**No hay ninguna foto aérea del circuito terminado.** La posición sale de una foto de las obras; los muros, los pianos y la pintura, de una vuelta a bordo de 2026. Hay que repasarlo con la ortofoto de 2026 cuando el IGN la publique.

![Curvas 1 y 2, 5, primer túnel, 11, La Monumental y 17, antes arriba y ahora abajo](visuales/madrid/antes-despues.webp)

![Pasarela de Ribera del Sena, curva 10, curva 19, curva 2, curva 22 con la entrada a boxes, y curva 15](visuales/madrid/curvas.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=madrid&metro=2330` o `/?tramos=madrid` dentro del juego. En otro equipo, `npm run circuito -- preparar madrid` descarga la foto.

## Fuentes

| Fuente | Fecha y detalle | Para qué |
|---|---|---|
| Esri World Imagery archivada (`32246`), satélite Vantor | 10-11-2025, 0,31 m, toda la vuelta | Posición de la calzada |
| Ficha oficial de cada curva | 2026 | Anchos y peralte |
| Vuelta a bordo de Antonelli, 189 fotogramas | GP de 2026 | Muros, pianos, pintura, túneles y pasarelas |
| Plano vectorial del Consorcio de Transportes | 2026 | Descartado: es un esquema, se aparta hasta 46 m |

Detalle en `REFERENCIAS-MADRID.md`. Ni la foto ni los fotogramas están en el repositorio.

**Qué enseña la foto de las obras**, que decide cuánto fiarse de cada sitio:

- **Asfalto echado**: la curva 11 y La Monumental de 2290 a 2590 m. Es lo más seguro.
- **Explanación con la forma de la pista**: de la 7 a la 17, y la 18 y la 19. Se ve por dónde va, no el borde.
- **Calles que ya existían**: la recta, Ribera del Sena, las rotondas de la 5 y la 7, la subida de las Cárcavas y los pabellones. El borde se apoya en los bordillos.
- **Nada**: las curvas 1 y 2 (tierra removida) y los dos pasos bajo la M-11. Ahí se ha conservado el eje que había.

## Eje, ancho y boxes corregidos

| | Antes | Ahora |
|---|---|---|
| Mediana / p95 / máximo entre el eje y el centro de la calzada | 1,50 / 7,25 / 9,42 m | 0,04 / 0,43 / 1,94 m |
| Más de 3 m | 36 % de la vuelta | 0 % |
| Longitud | 5488 m | 5482 m |
| Ancho | 10,7 m de media | 12 m, 15 en la recta y la 1, 14,5 en la 13, 15,5 en la 18 y 11,1 en la subida y los pabellones |
| Entrada a boxes, antes de la salida | 380 m | 420 m |
| Pole simulada, mediana de 12 semillas (real: 91,824 s) | 91,530 s | 91,843 s |
| Adelantamientos por carrera, 18 carreras (objetivo: 18) | 18,4 (tandas de 6: 25,5, 12,8 y 16,8) | 19,7 (tandas de 6: 21,7, 18,8 y 18,5) |

- `poleAjuste` pasa de −0,068 a 0,166.
- El umbral de adelantamientos no se ha tocado.
- **Curva 18**: la ficha dice 25 m de ancho. Aquí tiene 15,5, porque en el vídeo se usa como una curva normal y 25 dejarían un hueco que no se ve.

## Relieve

El del IGN es anterior a las obras. Corregido a ojo:

- **3800–4090 m**: subía 4 m para pasar por encima de la M-11; ahora sigue recto, porque la pista pasa por debajo.
- **1980–3860 m** (Valdebebas): suavizado, porque medía el terreno sin explanar.
- **4430–4790 m**: quitado un hoyo de 2 m entre los pabellones.
- Contraste con la ficha: de la curva 2 a la 7 hay 26 m oficiales y 23,5 en el juego. La subida de las Cárcavas llega al 7,6 % (oficial, 8 %).

## Tramos

| Tramo | Metros | Ancho (m) | Pianos | Defensas |
|---|---|---|---|---|
| 01 · Recta de meta | 0–165 | 15,0 | 0 | 1 |
| 02 · Curvas 1 a 3, Hortaleza | 165–474 | 12,0–15,2 | 2 | 2 |
| 03 · Ribera del Sena, primera parte | 474–774 | 12,0 | 0 | 2 |
| 04 · Curva 4 | 774–894 | 12,0 | 0 | 2 |
| 05 · Curvas 5 y 6, y primer túnel | 894–1488 | 11,1–13,0 | 2 | 2 |
| 06 · Subida de las Cárcavas | 1488–1638 | 11,1–11,3 | 0 | 2 |
| 07 · Curvas 7, 8 y 9, El Búnker | 1638–1950 | 11,3–12,1 | 1 | 2 |
| 08 · Curvas 10 y 11 | 1950–2241 | 12,0 | 1 | 2 |
| 09 · Curva 12, La Monumental | 2241–2796 | 12,0 | 0 | 2 |
| 10 · Curva 13 | 2796–3180 | 12,0–14,5 | 0 | 2 |
| 11 · Curvas 14 y 15 | 3180–3480 | 12,0 | 2 | 2 |
| 12 · Curvas 16 y 17 | 3480–3843 | 11,8–12,2 | 2 | 2 |
| 13 · Segundo túnel | 3843–4020 | 12,0–12,7 | 0 | 2 |
| 14 · Curvas 18 y 19 | 4020–4347 | 11,2–15,3 | 2 | 2 |
| 15 · Curvas 20 y 20A | 4347–4689 | 11,2–12,1 | 0 | 2 |
| 16 · Curva 21 | 4689–4944 | 11,9–12,1 | 0 | 2 |
| 17 · Curva 22 y recta de meta | 4944–5481 | 12,0–15,0 | 0 | 2 |

- **Muros a 1 m de la línea** en casi toda la vuelta. El motor los dibuja como guardarraíl; los reales son de hormigón liso.
- **Sin grava ni hierba** hasta el muro, como en el vídeo. Las trampas de grava y los bolardos que había en el juego normal se han quitado.
- **Pianos rojos y amarillos**, solo en las curvas donde se ven. La 15 y la 19 llevan detrás su fila de marcas blancas.
- **El error de borde de `medidas` no vale aquí** (da 2,24 m): busca líneas blancas que en la foto aún no existen.

## Boxes

- **En el vídeo**: el carril se abre antes de la curva 22, pasa por dentro de ella detrás del muro, y vuelve a la pista por detrás de la 2.
- **En el juego**: igual. Sale en 4956 m y vuelve en 358 m. En la simulación, la entrada está en 5061 m y la salida en 258.
- **La entrada no va antes** porque el coche cambia de trazada unos 345 m antes de ella: con 440–480 m caía entre la 20A y la 21, y daba saltos.
- **Al salir, el carril empieza a acercarse a la pista antes de la 2** (`pitRampOut` de 150). Con un giro más cerrado los coches salían cruzados.
- `desplazamientoBoxes` de 2,0.

## Cambios en el motor

- **Varios túneles por circuito** (`tunnel` admite una lista en `data/visuales/ID.json`). Mónaco no cambia. Las bocas son las de Mónaco, de piedra; las reales son de hormigón.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación | 17 tramos, 0 incidencias |
| Carrera con parada doble y bandera roja, semillas 3, 7, 11 y 42 | 159 paradas, 0 contactos con muros, 1 salto |
| Libres 1, semilla 42 | 104 salidas de garaje, 0 contactos con muros |
| La misma carrera sin tramos, semilla 42 | 0 contactos. 26 coches salen de boxes algo cruzados en la curva 2 (18°); con tramos no pasa |
| Control de los 31 circuitos | 0 fallos |
| Misma semilla, dos fines de semana enteros | Resultados idénticos |
| Triángulos por fotograma | 1,30 M como mucho (Bakú, 1,35 M) |

Se han mirado las curvas desde arriba, todas las curvas a bordo, la entrada y la salida de boxes, la pista mojada y el juego normal.

## Estimado

- **Lo que mide cada escapatoria**: el vídeo dice qué hay, no los metros.
- **Dónde empieza y acaba cada piano y cada pintura**: por el tiempo de la vuelta, ±10 m en las curvas.
- **Pasarelas**: están las del vídeo, ±20 m. Las gradas, su lado y su sitio; el tamaño es a ojo.
- **El borde en las curvas 1 y 2 y en los túneles.**
- El relieve corregido.

## Sin comprobar

- La calle de boxes por dentro, que no sale en la vuelta, y la pérdida real de una parada.
- Los pabellones de Ifema junto a las curvas 19 a 22: en el juego hay menos edificios de los que hay.
- Rendimiento en un móvil.
- **No se ha añadido a `muestras.npz`**: sus pianos son estimados y enseñarían mal al borrador.
