# Reconstrucción de Baréin (Sakhir)

Vuelta completa en 13 tramos sobre satélite, sin peraltes. El 23-12-2026 se corrigió además el eje de la simulación (ver «Eje corregido»). **Los metros de vuelta de este informe son los del eje anterior**, hasta 10 m distintos de los actuales. Los tramos se ven en la carrera al añadir `?tramos=bahrein`. Sin ese parámetro solo cambian los puentes de publicidad de `data/visuales/bahrein.json`.

![Curvas 1 a 8, antes y ahora](visuales/bahrein/antes-despues.webp)

![Curvas 10 a 14, antes y ahora](visuales/bahrein/curvas.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=bahrein&metro=1545` (con `&original`, la versión anterior) o `/?tramos=bahrein` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar bahrein` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite WorldView-2 del 21 de febrero de 2025, de 0,5 m. Es la misma toma en todos los zooms, según su servicio `identify`. Esri declara un error de posición de 8,5 m, que el encaje corrige en su mayor parte.
- **Oficiales**: el registro de la propiedad de Baréin (SLRB) tiene [ortofotos](https://www.slrb.gov.bh/en/high-resolution-aerial-photos-orthophoto) y un [modelo de alturas de 1 m](https://www.slrb.gov.bh/en/digital-terrain-model), pero los vende bajo pedido. No se encontró ningún servicio abierto. El portal `data.gov.bh` no tiene fotos ni alturas (consultado el 22-12-2026).
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. Los enlaces con los circuitos exterior e interior se dibujan como asfalto hasta su defensa.

## Encaje

El ajuste automático dejaba el centro de la pista a 1,2 m de media del eje, pero hasta 6 m entre las curvas 12 y 13, y los coches pisaban la escapatoria. El encaje guardado reparte el error según el ancho que hay en cada punto:

| | Ajuste automático y reparto simple | Guardado |
|---|---|---|
| Calzada que falta a un lado del eje, en el peor punto | 4,1 m | 2,6 m |
| Desviación media del centro | 1,6 m | 1,9 m |
| Posiciones de coche fuera de la calzada, semilla 42 | 1387 | 146 |

El 95 % del centro queda a menos de 3,6 m. El máximo, 6,7 m, está en la curva 4, donde sobra ancho. No se sabe si el resto lo pone la foto o el eje del juego: OpenStreetMap, que habría servido para contrastar, no respondió.

## Eje corregido

`scripts/reconstruccion/recentrar.ts` llevó el eje al centro de las líneas medidas y recolocó tramos, decorado y anotaciones. Afecta a todos los jugadores: la misma semilla da otra carrera.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 1,99 m | 0,02 m |
| Percentil 95 / máximo | 3,56 / 6,69 m | 0,32 / 2,12 m |
| Longitud de la vuelta | 5406 m | 5404 m |
| Ancho medio de la pista | 13,4 m | 14,3 m |
| Pole simulada, media de 8 fines de semana (real: 92,35 s) | 92,56 s | calibrada con `poleAjuste` 0,088 |
| Adelantamientos por carrera sin la primera vuelta, 30 carreras | 76,3 | 76,6 |

- Con la reconstrucción, el carril de boxes lleva `desplazamientoBoxes` 2,0: queda a unos 7 m del borde de la pista, como el real. La defensa de la derecha de la entrada acaba 12 m antes, en 5236 m, porque el primer garaje del juego está justo detrás.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–423 | 2,38 → 0,18 | 13,9–14,6 | 0 | 6 | 2 |
| 02 · Curva 1 | 423–792 | 1,62 → 0,53 | 14,1–21,9 | 3 | 17 | 6 |
| 03 · Curvas 2 y 3 | 792–1245 | 1,71 → 0,12 | 13,6–17,1 | 3 | 85 | 14 |
| 04 · Curva 4 | 1245–1662 | 2,86 → 0,20 | 13,5–31,1 | 3 | 54 | 10 |
| 05 · Eses (5, 6 y 7) | 1662–2082 | 2,14 → 0,17 | 12,6–18,7 | 6 | 82 | 11 |
| 06 · Curva 8 | 2082–2508 | 1,54 → 0,31 | 13,5–17,8 | 5 | 57 | 9 |
| 07 · Curvas 9 y 10 | 2508–2934 | 1,50 → 0,19 | 12,6–17,8 | 6 | 49 | 8 |
| 08 · Recta interior | 2934–3318 | 2,32 → 0,15 | 12,3–12,8 | 1 | 99 | 8 |
| 09 · Curva 11 | 3318–3720 | 2,04 → 0,18 | 12,6–15,3 | 4 | 41 | 11 |
| 10 · Curvas 12 y 13 | 3720–4224 | 1,70 → 0,18 | 11,7–13,2 | 4 | 42 | 13 |
| 11 · Recta trasera | 4224–4569 | 0,75 → 0,16 | 13,2–14,1 | 1 | 47 | 8 |
| 12 · Curva 14 | 4569–4971 | 0,81 → 0,14 | 13,5–17,3 | 3 | 63 | 9 |
| 13 · Curva 15 y meta | 4971–5406 | 2,08 → 0,73 | 14,1–17,1 | 1 | 22 | 6 |
| **Vuelta** | 0–5406 | **1,76 → 0,24** | | 40 | 664 | 115 |

- **Error de borde**: distancia lateral media a 776 marcas claras de la foto. Mediana final, 0,15 m. Mide ajuste interno, no exactitud contra el circuito real.
- 17 marcas quedan a más de 1,5 m, casi todas en los tramos de entrada y salida de boxes, con líneas pintadas dentro de la pista.
- La curva 4 mide de verdad unos 31 m sobre la normal del eje: el asfalto llega sin líneas hasta la franja clara de fuera.
- El detector de bordes se iba 1 m hacia fuera, a los pianos y la arena. Las guías de `guias-bordes-bahrein.json` salen de buscar el primer salto de oscuro a claro, corregidas a mano donde hay coches, boxes y horquillas.
- Las defensas y los pianos se calcaron a mano. Las superficies salen por color con el nuevo `colores.py`, dentro de lo que cierran las defensas. El borrador no se usó para las gravas.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. No se ha tocado el carril del juego.

- **Entrada**: por la derecha, al salir de la última curva. El borde de la pista se abre en 5178 m con una línea discontinua. La línea que separa el carril nace dentro de la pista en 5211 m, a unos 6 m del borde, y lo alcanza en 5290 m. En 5296 m otra línea cruza el carril, que ahí mide unos 6 m. La carretera que llega por la derecha en 5170 m es un enlace interior, no la entrada.
- **Muro**: empieza hacia 5355 m, tras un morro pintado de rosa desde 5300 m, y acaba en 408 m, con otro morro hasta 495 m. Va a unos 2 m del borde de la pista. Detrás hay una franja de 3 m para los puestos de mando y después el carril rápido, de unos 3,5 m.
- **Garajes**: su fachada está a unos 15 m del borde de la pista.
- **Salida**: el carril se abre en 490 m. Una línea continua entra en la pista, llega a su centro en 570 m y sigue por él hasta 676 m, ya en la frenada de la curva 1. A la derecha hay un rayado blanco de 500 a 605 m.
- **En el juego**: la simulación pone la entrada en 5166 m y la salida en 530 m. Las dos quedan cerca de las reales.
- **Meta y salida**: la línea de meta de la foto coincide con el metro 0. La parrilla acaba en 247 m, que es la línea de salida real. El juego pone las dos en el metro 0.

El muro de boxes no se ha calcado: el motor ya dibuja el suyo y el carril del juego pasa por el sitio del real. Por lo mismo se ha quitado la defensa de la derecha de la entrada, de 5250 a 5300 m.

## Puentes y gradas

- **Puentes**: los dos de antes (1040 y 3095 m) no llegaban a dibujarse. En la foto no hay ninguno en 1040 m y el otro está en 3103 m. Se han puesto los siete pórticos que se ven: 1176, 1668, 2368, 3103, 3687, 4267 y 5147 m. El motor descarta los que no le caben: en el juego normal salen los de 1176 y 1668 m, y con la reconstrucción, los de 1176, 3687 y 4267 m.
- Hay otros dos en la foto que no se han puesto: el de la salida (277 m), junto al semáforo del juego, y un arco muy fino en 4820 m.
- **Gradas**: vistas en el juego, la principal y las de las curvas 1, 3 y 14 están donde en la foto, y también la tribuna junto a la recta interior. No se han movido.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carrera completa con el paso por boxes nuevo (PR #262), semillas 42 y 7 | 85 paradas, 0 contactos con muros |
| Posiciones fuera de la calzada, 3 semillas, antes de la PR #262 | 314 de 436 386, casi todas en las curvas 1, 10 y 13. El centro del coche, como mucho a 3 m de la línea |
| Objetos en pista o escapatorias | 24 contactos, todos con focos y postes de luz |
| Triángulos de los tramos | 774 000. El Red Bull Ring tiene 714 000 y Spa 857 000 |

Se han mirado todas las curvas en vista aérea y las principales a bordo.

## Fallos del motor, sin tocar

- **Parrilla**: la calzada medida incluye la boca de boxes. Los cajones se reparten en ella y algunos quedan sobre la línea pintada.
- Corregido después: los saltos de los coches al volver de la parada en la curva 1.
- **Focos nocturnos**: 16 torres de luz y 3 postes quedan delante de la primera defensa, varios sobre la escapatoria. No buscan sitio detrás, como ya hacen las gradas. En la foto, las torres están junto a las defensas o detrás.
- **Puentes**: si no caben, desaparecen sin avisar, y los pilares se van detrás de la defensa. En 4267 m el puente cruza toda la escapatoria.

## Estimado

- **Arena o grava**: las franjas claras junto a la pista se dibujan con el material de grava. En la foto parecen arena compactada, pero no se distinguen.
- La pintura del suelo. El mosaico turquesa, los rótulos y los dibujos son los de febrero de 2025 y salen por color, con contornos aproximados. No se han puesto los amarillos suaves de las curvas 12 y 14.
- El tipo de cada barrera, por su aspecto desde arriba, y la valla del borde sur de la curva 8, que apenas se ve.
- El borde izquierdo de la pista en la recta de meta, donde hay camiones aparcados encima, y el derecho en la entrada y la salida de boxes.
- El borde exterior de las escapatorias más allá de 68 m del eje (112 m en la curva 1). En la curva 11 la escapatoria sigue un poco más hacia el sur.

## Sin comprobar

- **Peraltes**: sin hacer, por falta de un modelo de alturas abierto.
- **Cambios posteriores a febrero de 2025**, incluida la pintura.
- Alturas y formas de los pianos y de las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
