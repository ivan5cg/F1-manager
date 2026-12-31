# Reconstrucción de Interlagos

Vuelta completa en 11 tramos sobre satélite y LIDAR, con los peraltes medidos. El 23-12-2026 se corrigió además el eje de la simulación (ver «Eje corregido»). **Los metros de vuelta de este informe son los del eje anterior**, hasta 7 m distintos de los actuales. Los tramos se ven en la carrera al añadir `?tramos=interlagos`. Sin ese parámetro cambian los peraltes, los pórticos y los árboles junto a la pista, de `data/visuales/interlagos.json`.

![Curvas 1, 4, 6 y 7, y 11, antes y ahora](visuales/interlagos/antes-despues.webp)

![Curvas 3, 5, 8, 9, 10, 12 y 13, y entrada de boxes](visuales/interlagos/curvas.webp)

![A bordo, con la reconstrucción](visuales/interlagos/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=interlagos&metro=370` (con `&original`, la versión anterior) o `/?tramos=interlagos` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar interlagos` las descarga.

## Fuentes, con dos fechas

| Qué | De dónde sale | Fecha |
|---|---|---|
| Superficies, pintura, pianos y puentes | Foto de Esri | 8 de abril de 2025 |
| Líneas blancas (bordes) y peraltes | LIDAR de São Paulo | 2017 |
| Defensas | Las dos: calcadas donde coinciden y, si no, en la foto | 2025 |

- **Foto**: Esri World Imagery, satélite WV02 de 0,5 m y 8,5 m de error declarado. `identify` da la misma toma en 49 puntos y tres zooms, que cubren toda la vuelta.
- **LIDAR**: nube de puntos del Mapa 3D Digital da Cidade, unos 45 millones de puntos en la zona. Cada punto lleva color, así que también da una imagen de 0,5 m bien situada. El registro de datos abiertos de AWS dice que se tomó en 2017 y la publica con licencia GPL v3.0. **El día exacto no se ha encontrado.**
- **Por qué dos fechas**: la foto está deformada. El circuito tiene unos 43 m de desnivel, y la foto se aparta del LIDAR entre −1 y 3,5 m según la zona, así que ningún encaje la centra entera. Se ha rectificado con `rectifica-interlagos.json`, y los bordes se han leído en el LIDAR. En la foto de 2025 el asfalto acaba en el mismo sitio en las curvas 1 y 4, que eran las dos zonas con más diferencia.
- **Ortofotos de GeoSampa**: el servicio de mapas solo tiene los índices de hojas de 2017 y 2020. La web de descarga tiene un reto antibots y no se ha tocado.
- **Variante**: el eje sigue el trazado actual en toda la vuelta. El trazado antiguo, el karting y los enlaces interiores no se han tomado por escapatorias. Solo se dibuja como asfalto la parte de los enlaces que toca la pista.

## Obras de 2026, posteriores a la foto

No están dibujadas. Según las notas del director de carrera de la FIA para el gran premio de 2026 y la prensa brasileña:

- **Asfalto nuevo** de la salida de la curva 3 a la de la 5 y de la salida de la 8 a la de la 9, y un parche a la derecha a la salida de la 13.
- **Junção (12)**: a la derecha, antes del vértice, el hormigón sustituye a la hierba con celosía. También antes de los vértices de la 1 y la 4. No es un cambio de trazado.
- **Pianos amarillos** del vértice de las curvas 2, 8 y 10, más bajos.
- **Líneas azules** de límite de pista en casi todas las curvas y valla nueva entre la 5 y la 6.
- **Gradas** ampliadas en los sectores A (recta), D (S de Senna) y Laranjinha.

En la foto ya se ven obras alrededor de 1230 m (el paso bajo la Reta Oposta) y material suelto en Ferradura y el Café. No se ha dibujado.

## Encaje

| | Antes | Guardado |
|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 9,5 m | 4,7 m |
| Lo mismo, percentil 99 | 9,3 m | 4,6 m |
| Desviación media del centro | 3,2 m | 1,95 m |
| Desviación máxima del centro | 8,9 m | 5,1 m |

- El que solo reduce la media la deja en 1,5 m, pero falla 6 m en el peor punto y saca el eje de la pista. Se ha guardado el del peor punto.
- **El eje del juego no sigue bien la pista real.** Pasa a menos de 2 m de la línea izquierda en tres zonas: la salida de la curva 2 (528 m), la recta hacia Ferradura (1700–1930 m) y la llegada a Laranjinha (2220 m, 1,3 m, el peor punto). Es del eje y no de la foto, porque sale igual con el LIDAR. No se ha cambiado.

**Concesiones en los bordes**: hasta 0,4 m en la curva 5 (1545–1655 m), para suavizar un quiebro que la malla no admite. También se ha suavizado la línea en la salida de boxes (800–950 m).

## Eje corregido

`scripts/reconstruccion/recentrar.ts` llevó el eje al centro de las líneas medidas y recolocó tramos, decorado y anotaciones. Afecta a todos los jugadores: la misma semilla da otra carrera.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 1,82 m | 0,03 m |
| Percentil 95 / máximo | 4,15 / 5,08 m | 0,42 / 0,77 m |
| Longitud de la vuelta | 4305 m | 4298 m |
| Ancho medio de la pista | 11,9 m | 12,5 m |
| Pole simulada, media de 8 fines de semana (real: 72,10 s) | 71,99 s | calibrada con `poleAjuste` 0,41 |
| Adelantamientos por carrera sin la primera vuelta, 60 carreras | 58,1 | 63,1 |

- El umbral de adelantamientos no se ha tocado: las tandas de 15 carreras van de 50 a 80, con los dos ejes.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Meta y S de Senna | 0–402 | 2,92 → 1,17 | 11,0–16,2 | 1 | 10 | 3 |
| 02 · Curva do Sol | 402–768 | 1,25 → 0,84 | 11,6–14,5 | 5 | 24 | 12 |
| 03 · Reta Oposta | 768–1173 | 1,27 → 1,56 | 9,8–13,1 | 2 | 21 | 5 |
| 04 · Descida do Lago | 1173–1590 | 1,33 → 1,05 | 9,8–15,9 | 3 | 14 | 9 |
| 05 · Hacia Ferradura | 1590–1956 | 1,42 → 1,24 | 8,2–15,1 | 2 | 15 | 6 |
| 06 · Ferradura y Laranjinha | 1956–2397 | 1,76 → 0,38 | 9,3–15,4 | 3 | 13 | 7 |
| 07 · Pinheirinho | 2397–2706 | 1,99 → 0,30 | 10,3–13,4 | 3 | 3 | 7 |
| 08 · Bico de Pato y Mergulho | 2706–3135 | 1,59 → 0,34 | 9,6–15,1 | 3 | 18 | 5 |
| 09 · Junção | 3135–3459 | 1,49 → 0,30 | 9,5–14,7 | 3 | 7 | 2 |
| 10 · Café y subida | 3459–3930 | 1,53 → 1,58 | 12,8–16,5 | 1 | 10 | 5 |
| 11 · Subida de los boxes | 3930–4305 | 1,92 → 1,61 | 14,0–18,8 | 0 | 8 | 1 |
| **Vuelta** | 0–4305 | **1,74 → 0,89** | | 26 | 143 | 62 |

- **Error de borde**: distancia lateral media a 277 marcas claras de la foto. Mediana final, 0,39 m. **Es peor que en otros circuitos, y en los tramos 03 y 10 no mejora.** La medida se hace en la foto y los bordes salen del LIDAR. 44 marcas quedan a más de 1,5 m; las que se han ampliado son muros claros, franjas pintadas o el canto exterior de un piano.
- `lineas.py` no sirve aquí: solo da por buenos 560 cortes de 1435, porque el asfalto tiene parches de tonos muy distintos. `bordes.py` acertó casi toda la vuelta y el resto se leyó a mano.
- Las defensas se calcaron a mano. `cierres.py` deja dos avisos de recodos, de 2674 y 419 m², que no son fugas.

## Superficies

- **Color**: hierba, asfalto, grava y pintura se separan bien. La hierba va en la capa `fondo`.
- **Grava**: solo hay en la curva 4. Es rojiza en la foto y el juego la pinta de su color de siempre.
- **Pintura**: las escapatorias son turquesa y azul verdoso, y casi negras en las curvas 2, 3 y 12, donde están los rótulos de la ciudad. No se han dibujado los rótulos.
- **Junto a los pianos**: hay franjas pintadas de verde y amarillo. Con 0,5 m por píxel no se puede asegurar que haya hierba artificial y no se ha dibujado.
- **Contornos**: donde una pintura pasa a otra poco a poco, el borde sale irregular.

## Peraltes

La medida sale limpia: residuo de 1,6 cm de mediana y 2,4 cm en el percentil 90. Con un modelo hecho solo con los puntos clasificados como suelo, el resultado cambia 0,3° de media.

| Curva | Pico medido |
|---|---|
| 1 | 9,3° |
| 3 | 4,0° |
| 4 y 5 | 4,2° |
| 6 y 7, Ferradura | 4,3° |
| 8, Laranjinha | 3,2° |
| 9, Pinheirinho | 4,3° |
| 10, Bico de Pato | 5,6° |
| 11, Mergulho | 6,5° |
| Café y subida (3500–3830 m) | 8,0° |
| Subida de los boxes (3910–4150 m) | 7,9° |

Todos hacia el interior de la curva. El error final frente a lo medido es de 0,5° de media y 2,3° como máximo. Antes no había ninguno y el error medio era de 2,2°.

El modelo usa las clases 2 y 20: la pista está casi toda en la 20, que el fichero no explica.

**Relieve** (31-12-2026): el perfil de la pista sale de este LIDAR (`relieve-eje.ts`) y el terreno de alrededor, también, con `python3 scripts/dtm.py <caché> interlagos` y `python3 scripts/entorno.py <caché> interlagos --solo-relieve`. Bajo la pista, el terreno se aparta de su perfil 0,34 m de mediana y 3,1 m como máximo (con terrarium, 1,8 y 6,5 m); en el 3D la diferencia apenas se ve. Hay dato del LIDAR en 5.178 de las 5.184 celdas; en el resto, terrarium. **No pases `relieve.py` en Interlagos**: cambiaría el perfil por uno de 256 puntos y más suavizado (difieren 0,13 m de mediana y 1 m como máximo). Los tramos llevan `relieveSuave`, porque hay partes a 42 m de distancia con 14 m de desnivel.

## El carril de boxes real

En metros de vuelta del juego. Los laterales son metros desde el eje, negativos a la izquierda. No se ha tocado el carril del juego.

- **Entrada**: por la izquierda, en la subida. Una línea cruza la pista en 3921 m, donde nace la que separa el carril. Los galones pintados acaban en 4019 m, a −12 m.
- **Muro**: la punta, con protección, está en 4102 m, a −21 m. El muro que separa el carril de la pista va de 4167 a 4202 m, a −13 m, y el de los garajes empieza hacia 4299 m, a −10 m.
- **Líneas que cruzan el carril**: 4212 y 4260 m a la entrada, y otra hacia 311 m a la salida. Por su sitio una de ellas será la de límite de velocidad, pero en la foto no se distingue cuál.
- **Garajes**: el edificio empieza en 4274 m y la fila cubierta hacia 15 m. Llega casi hasta el puente de 296 m. El techo tapa los cajones, así que el primero y el último no se han podido medir.
- **Salida**: el carril baja por dentro de la S de Senna, separado de la pista, y se junta con ella en 834 m. La línea que lo separa acaba en otra que cruza la pista en 1006 m.
- **En el juego**: la entrada está en 3785 m y la salida en 280 m. El carril dibujado va de 3900 a 1021 m, y los garajes de 4205 a 250 m.
- **Meta**: la línea de la foto está en 3 m.

No se han calcado la punta del muro, el muro de 4167–4202 m ni un trozo de valla en 868–905 m, porque el carril del juego pasa por encima y los coches los tocaban.

## Puentes, gradas y bosque

Los puentes y el bosque los ven todos los jugadores. Las gradas no se han tocado.

| Antes | En la foto | Ahora |
|---|---|---|
| 1020 m | Pórtico en 992 m | 992 m |
| 3520 m | Ninguno | Quitado |
| — | Pórtico en 3823 m | 3823 m, con los pilares medidos |
| — | Puente peatonal en 296 m | Sin poner: está en curva y en la zona de boxes |

Los dos pórticos se dibujan con y sin la reconstrucción, desde que la PR #272 cambió cómo los coloca el motor.

- **Bosque**: se han quitado los dos corredores (620–1460 y 2420–3160 m). En la foto hay hierba junto a la valla. A la izquierda de la Reta Oposta sí hay árboles, pero detrás de un camino. **El efecto es pequeño**: entre 620 y 1460 m quedan 42 árboles a menos de 25 m del eje, cuando había 35, aunque más bajos. Los que quedan los siembra el motor con la máscara de bosque de OpenStreetMap, y no se pueden quitar desde los datos.
- **Gradas**: vistas en planta, coinciden las de la recta y la larga de la subida. La descubierta de fuera de la curva 3 está puesta desde el 24-12-2026 (522–662 m, a 25 m del asfalto).

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 11 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 90 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 94 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos con y sin la reconstrucción (`--sin-tramos`) | Los mismos en las cuatro carreras: 16 saltos, 11 acelerones, 1 derrape y 1 choque entre coches |
| Objetos en pista o escapatorias | 0 |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | 1: a 1,1 m del carril en 928 m, por debajo del mínimo de 1,6 m. Ningún coche la toca |

Se han mirado todas las curvas en vista aérea y las principales a bordo.

## Fallos del motor, sin tocar

- **Hierba sobre el carril de boxes**: el carril sigue ahora la cota del terreno. Queda un resto de un par de metros entre las curvas 1 y 2.
- **Vuelta a la pista tras la parada**: los coches dan saltos de hasta 12 m entre 3437 y 3680 m, también sin la reconstrucción.
- **Objetos ante la primera defensa**: siguen, tras la #272, 8 postes nocturnos y 2 pantallas.
- **Señales** a 2 m del recorrido de boxes, en 287 m.

## Estimado

- El tipo de cada barrera, por su aspecto desde arriba.
- La anchura de los pianos (1,2 a 2,2 m) y el largo de los bloques (1 m). El color es el que usa el juego en todo el circuito.
- La línea bajo el puente de 296 m, bajo la sombra de los árboles de 1225–1262 m y en la salida de boxes.
- La parte casi negra de la pintura de las curvas 2, 3 y 12, puesta a mano porque se confunde con el asfalto.
- El borde exterior de las escapatorias más allá de 46 m del eje (72 m en las curvas 1 y 2, 125 m en la 4).

## Sin comprobar

- El día del vuelo del LIDAR, y si el asfalto nuevo de 2026 ha cambiado algún peralte.
- Si alguna línea blanca se ha repintado en otro sitio después de 2017, salvo en las curvas 1 y 4.
- Las obras de 2026: solo constan por escrito.
- Alturas y formas de los pianos y de las defensas.
- El primer y el último cajón, y cuál es la línea de límite de velocidad.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
