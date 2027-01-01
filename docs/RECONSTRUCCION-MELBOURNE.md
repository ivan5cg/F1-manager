# Reconstrucción de Melbourne (Albert Park)

Vuelta completa en 14 tramos sobre dos fotos de satélite, sin peraltes. **La meta cambió el 31-12-2026, y con ella los resultados.** Los jugadores la ven desde el 23-12-2026 (`ACTIVADOS`). **El eje y el ancho de la pista también cambian con «Circuitos detallados» apagado**, y con ellos los resultados de Melbourne. También cambian los puentes y las gradas, en `data/visuales/melbourne.json`.

![Curvas 1, 3, 6, 10, 11, 12, 13 y 14, antes y ahora](visuales/melbourne/antes-despues.webp)

![Vuelta completa, curvas 2 y 9, boxes, salida de boxes y orilla del lago](visuales/melbourne/curvas.webp)

![A bordo: curvas 1, 3, 6, 10, 11 y 13](visuales/melbourne/a-bordo.webp)

El «antes» de las imágenes ya lleva el eje corregido.

## La meta, 48 m más atrás (31-12-2026)

**Cambia los resultados de Melbourne.** La meta de verdad está unos 47 m antes de la línea que usaba el juego, y ahora el metro 0 es ese. La salida es la misma línea: la parrilla, el pórtico y la torre de tiempos se han movido con ella. El eje, los garajes, la calle de boxes, los muros, las gravas y las gradas siguen en el mismo sitio.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, súmales 48 (y a los que pasen de 5263, réstales 5263). El tramo 13 se ha partido por la meta: lo que queda después de ella es `melbourne-00`, de 48 m.

![Arriba, la línea y la parrilla; abajo, a bordo desde el mismo punto. Antes y ahora](visuales/melbourne/meta.webp)

| Prueba | Meta, desde la línea de antes |
|---|---|
| Raya blanca de lado a lado, foto de Esri de 2025 | −47 m (± 1) |
| Telemetría de clasificación, 2026, 2025, 2024 y 2023 (`medir-meta.py`) | −52, −49, −50 y −58 m (± 7), con el retraso estimado |
| Pole parada en la parrilla, 2026, 2025, 2024 y 2023 (no depende del reloj) | −43, −44, −45 y −43 m |

- **Meta y salida coinciden**: la [visa de la FIA de 2026](https://www.fia.com/system/files/decision-document/2026_australian_grand_prix_-_competition_visa.pdf) dice «0.0m (start line and control line are the same line)».
- **La pole para de 5 m por delante a 1 m por detrás de la línea** en otros circuitos (GUIA.md), así que −43 a −45 m casa con la raya.
- **El vídeo decía 75 m antes.** Era una estimación con el cronómetro, y las otras tres pruebas la descartan.
- **Se ha movido 48,01 m**: son 16 pasos exactos del eje. Queda a 1 m de la raya.
- **Sin comprobar**: que la raya sea la línea de cronometraje, porque la foto es de fuera del gran premio. En la foto de marzo de 2022 no se distingue bien.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 0,1 mm como mucho |
| Bordes con tramos / ancho de la simulación / alturas | | 0,03 / 0,34 / 0,01 m como mucho, por volver a repartir las muestras |
| Pole simulada, mediana de 24 semillas en seco (real: 78,518 s) | 78,585 s | 78,637 s |
| La misma, media | 78,689 s (± 0,06) | 78,678 s (± 0,08) |
| Adelantamientos por carrera, 144 carreras (semillas 301–444) | 21,8 (± 1,7) | 25,8 (± 1,5) |
| Umbral que pediría `calibra.ts --carreras=18` (el del circuito es 1,81) | 1,79 (daría 36,2) | 1,97 (daría 31,7) |
| Boxes: entrada antes de la meta / salida | 543 / 255 m | 495 / 303 m |
| Contactos con muros en 3D: 20 carreras con la roja en puntos distintos, 10 con la roja en la meta, 10 clasificaciones y 4 carreras sin tramos | 0 | 0 |
| Choques dibujados, en ese orden | 171, 109, 23 y 48 | 175, 114, 27 y 40 |

- **Ni `poleAjuste` ni el umbral de adelantamientos cambian.** La pole no se distingue del azar. Los adelantamientos suben 4 por carrera, algo menos de dos veces el error: puede ser azar.
- **Sin «Circuitos detallados»**, `sinTramos` (con su `base`) se ha renumerado una sola vez: sus 240 metros suman 48, la distancia a la defensa cambia 6 cm como mucho y el editor no ve ningún cambio. Un test comprueba dónde cae sobre el plano.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`), con referencia de la meta o sin ella. Se prueba con 16 instantáneas reales de `main`. Los que están en la parrilla pasan a su casilla de ahora, 48 m más atrás. Tras una bandera roja, los cinco primeros paraban después de la meta nueva: la hora de paso contaba también la espera en la parrilla, con 20 s de error. Ahora se quita, y el error es de 2,2 s como mucho.
- **La torre de comisarios de la curva 1** se coloca sola según el metro de vuelta y ha cambiado de sitio.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=melbourne&metro=4118` (con `&original`, la versión sin tramos) o `/?tramos=melbourne` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar melbourne` las descarga.

## Fuentes

| | Principal | Contraste |
|---|---|---|
| Foto | Esri World Imagery archivada el 10-08-2022 (versión 17825) | Esri World Imagery, edición del 17-12-2026 |
| Fecha de la toma | 3 de marzo de 2022 | Enero y noviembre de 2025 |
| Detalle | 0,46 m | 0,31–0,34 m |
| Para qué | Muros, bases de los pianos, gradas y pasarelas | Orilla de la calzada, y separar la grava de la hierba seca |

- **Las fechas** son las de `REFERENCIAS-URBANOS.md`. No se han vuelto a consultar punto a punto.
- **Casadas entre sí.** La de 2025 está 0,7 m al oeste y de 0,7 a 2,3 m al sur de la de 2022. `rectifica-melbourne-actual.json` la lleva a la de 2022, y en los puntos medibles queda a 0,2 m de mediana (0,55 m en el percentil 90).
- **Exactitud absoluta**: sin comprobar. Las dos son de satélite. La foto aérea del estado de Victoria (`base.maps.vic.gov.au`) serviría de tercera referencia, pero la red de la sesión no la permite.
- **Relieve de la pista**: el LIDAR de 5 m de siempre, sin cambiar alturas. Solo se ha recolocado en los metros de vuelta del eje nuevo.
- **Licencia**: la de Esri no permite redistribuir las imágenes. No se guardan en el repositorio.

## Eje corregido

Se apartaba más de 3 m del centro de la calzada en el **10,6 % de la vuelta**, por encima del 10 % acordado, aunque por poco. Con el encaje que más reduce la media quedaba en el 10,2–10,3 %. Solo bajaba del límite, al 9,7 %, con un encaje buscado para eso.

Casi todo estaba en dos sitios. En la curva 11 el eje giraba antes de tiempo y cruzaba la hierba, hasta a 22 m de la calzada. Entre 2520 y 2720 m se iba hacia el lago, también unos 20 m.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 1,1 m | 0,03 m |
| Percentil 95 / máximo | 7,6 / 21,8 m | 0,27 / 1,7 m (curva 11) |
| Longitud de la vuelta | 5281 m | 5263 m (oficial: 5278 m) |
| Ancho medio de la pista | 12,3 m | 12,1 m, medido por tramos |
| `poleAjuste` | 0,327 | 0,16 |
| Pole simulada, mediana (real: 78,518 s) | sin medir | 78,522 s, 11 poles de 12 semillas |
| Adelantamientos por carrera, 18 carreras | 21,4 (tandas de 6: 24,0, 19,2 y 21,0) | 26,6 (tandas de 6: 29,8, 25,8 y 24,2) |

- El objetivo de adelantamientos es 26. **El umbral no se ha tocado.**
- Con el eje nuevo y el ajuste antiguo, la pole salía 0,22 s lenta.
- `recentrar.ts` se ha pasado tres veces. La primera, con un centro trazado a mano, porque a 20 m los cortes no encuentran la calzada.
- Boxes, en la simulación: entrada en 4720 m (ver «Boxes») y salida en 255 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y curva 1 | 0–360 | 1,19 → 0,96 | 12,9–15,8 | 1 | 1 | 3 |
| 02 · Curva 2 y recta hacia la 3 | 360–810 | 1,93 → 1,99 | 9,6–13,9 | 2 | 2 | 3 |
| 03 · Curvas 3 y 4 | 810–1278 | 0,53 → 0,47 | 9,9–14,5 | 4 | 4 | 5 |
| 04 · Curva 5 | 1278–1662 | 0,93 → 0,88 | 9,6–11,1 | 2 | 3 | 2 |
| 05 · Curvas 6 y 7 | 1662–1989 | 1,26 → 1,27 | 9,3–14,5 | 2 | 2 | 4 |
| 06 · Curva 8, junto al lago | 1989–2352 | 0,45 → 0,36 | 11,3–12,5 | 0 | 0 | 2 |
| 07 · Orilla del lago, primera mitad | 2352–2817 | 0,51 → 0,51 | 11,1–12,5 | 0 | 1 | 2 |
| 08 · Orilla del lago, segunda mitad | 2817–3189 | 1,44 → 1,46 | 11,0–11,5 | 0 | 0 | 2 |
| 09 · Curvas 9 y 10 | 3189–3600 | 1,04 → 1,06 | 11,3–18,7 | 3 | 3 | 5 |
| 10 · Recta hacia la curva 11 | 3600–4050 | 0,67 → 0,69 | 10,8–16,1 | 0 | 1 | 2 |
| 11 · Curvas 11 y 12 | 4050–4458 | 0,77 → 0,76 | 9,8–15,4 | 4 | 3 | 6 |
| 12 · Curvas 13 y 14 | 4458–4857 | 1,60 → 1,54 | 10,2–13,3 | 5 | 3 | 6 |
| 13 · Recta de boxes | 4857–5262 | 2,54 → 2,55 | 12,8–13,6 | 1 | 0 | 1 |

- **El error de borde no sirve aquí.** Mide la distancia a la marca clara más próxima, y en esta carretera suele ser la línea de un carril, el aparcamiento o la base de un piano. Lo que vale es la revisión de la vuelta entera sobre la foto enderezada, a 10 píxeles por metro: los bordes quedan a medio metro como mucho donde se ve la orilla.
- **El borde es la línea exterior, junto a la hierba.** Las líneas interiores del carril bici, del aparcamiento y de los carriles se han descartado.
- **`anchoMax`** declarado en los tramos 09 y 10: la calzada mide 18,7 m en las curvas 9 y 10 y 16,2 m hacia 3590 m.

## Qué cambió con el vídeo (24-12-2026)

Vuelta a bordo de Russell, clasificación de 2026 (https://www.youtube.com/watch?v=Rbll4MnQuec), 262 fotogramas. No están en el repositorio. Cada uno se sitúa por los pianos y las curvas: ±10 m en las curvas y ±30 m en las rectas.

- **Pianos verdes y amarillos**, no azules y blancos.
- **Ocho pianos más**: interior y salida de la curva 4, e interior de la 5, la 9, la 10, la 12 y la 14; y salida de la 13.
- **Muros del lago**: a 1 m de la línea por la izquierda de 1990 a 2335 m y por la derecha de 2505 a 3205 m, donde el vídeo no deja hierba. Al otro lado sí hay hierba y siguen a 3 m. También a 1 m la izquierda de 3625 a 3725 m y la derecha de 3770 a 3940 m.
- **Muros de las curvas 4 y 5**: más atrás. El de dentro de la 4 deja ver el aparcamiento de asfalto, y el de dentro de la 5, una franja ancha de hierba.
- **Pintura detrás de los pianos** de las curvas 1, 3, 11, 13 y 14.
- **Muros lisos forrados de publicidad** (`adWalls`).
- **Seis pórticos** más: 1622, 2133, 2715, 2878, 3778 y 4235 m (±30 m).
- **Grada sin dibujar**: la de la derecha entre la 13 y la 14 (`straightStands`, 4703 m) cae sobre el carril de boxes desde que este va por su sitio real. Su posición era estimada.
- **Gradas**: la de la orilla del lago (2431–2715 m) estaba en el lado del agua y va a la izquierda. Entre las curvas 13 y 14 hay una a cada lado; su distancia y su largo son estimados.
- **La meta real está unos 75 m antes** que la del juego, según el cronómetro del vídeo. Era una estimación: está unos 47. Corregido el 31-12-2026, ver «La meta».

## Pianos, superficies y defensas

- **Pianos**: 22. De ellos, 14 están en las bases de hormigón blanco de la foto de 2022, que aún están sin pintar. Interior de las curvas 1, 2, 3, 6, 11 y 13, y salida de la 2, la 3, la 5, la 6, la 10, la 11, la 12 y la 14.
- **Grava**: fuera de las curvas 1 y 2, 3, 6, 9, 10, 11 y 12. Se ha anotado solo donde el suelo está pelado **en las dos fechas**. El resto de zonas marrones de 2022 está verde en 2025: es hierba seca.
- **Asfalto**: el triángulo de 2376–2452 m, el ensanche de la curva 10, las bocas de las calles en las curvas 6, 11 y 13, la entrada de boxes y las franjas del aparcamiento entre las curvas 3 y 5.
- **Defensas leídas en la foto**: recta de meta, curvas 1 y 2, 580–1030 m, interior de la 3, de la 11 a la 14 y el exterior de la 14.
- **La valla roja de plástico del aparcamiento** (1118–1352 m) está en la propia orilla. En el juego hay muro en la misma línea, 1,3 m más afuera.

## Boxes

- **Entrada, lo real**: la línea discontinua empieza hacia 4655 m, a la salida de la curva 13, y el carril se separa hacia 4715 m, antes de la 14. Pasa por dentro de la curva, detrás del piano. Lo confirman la foto aérea y el vídeo de 2026.
- **Entrada, en el juego**: desde el 24-12-2026, el carril sale en 4688 m y va por dentro de la 14. La simulación cuenta la entrada en 4720 m (`boxes.entrada`, de 425 a 543 m antes de meta) y `pitEntryLead` es 32. Antes, 4813 y 4838 m, ya en la recta. **Cambia los resultados de Melbourne** con la misma semilla. La pérdida por parada (`perdida`) no se ha tocado. Medido después: 26,7 adelantamientos por carrera en 18 carreras (antes de mover la entrada, 29,3) y pole mediana de 78,58 s en 7 semillas (real, 78,518). La pole no necesita ajuste. Los adelantamientos se parecen al dato del circuito (26), pero `calibra.ts` busca ese dato por 2,4, unos 62: el umbral no se ha recalibrado.
- El carril se une a la pista en el metro 110. En el vídeo la unión está hacia el 100 y el muro ya va pegado a la pista desde el 110. La simulación conserva su referencia en el 255.
- **Garajes, en su sitio desde el 31-12-2026 (cambia los resultados)**. En metros de ahora, van de 5055 a 37 m, lo que mide el edificio en las fotos de 2022 y 2025: los cinco módulos con el nombre de la ciudad, de 5055 a 5253, y el bloque del final, hasta 37. En las fotos no se distingue si en ese bloque hay garajes. Antes, la simulación los repartía de 5015 a 213, y el dibujo, de 5033 a 93; ahora coinciden (`pitBoxVisual`, quitado).

| Garajes | Antes | Ahora |
|---|---|---|
| Pole simulada, mediana de 6 semillas (real: 78,518 s) | 78,60 s | 78,73 s |
| Adelantamientos por carrera, 96 carreras (semillas 101–196) | 26,4 | 24,0 |
| Tiempo perdido por parada, con 2,4 s parado | 21,5 s | 21,5 s |
| De la entrada al cajón, primer y último equipo | 8,4 y 25,4 s | 12,5 y 22,5 s |
| Velocidad delante de los garajes en la simulación (límite: 80 km/h) | 89 km/h | 80 km/h |
| Espera por el compañero y por el tráfico, media por parada | 0,05 y 0,10 s | 0,01 y 0,07 s |
| Ocho carreras en 3D con parada doble y bandera roja: contactos con muros | 2, los dos con la semilla 42 | 2, los dos con la semilla 42 |

- **Bandera roja**: la fila para en 60 m, al final de los garajes (`boxes.fila`). Con ella en 278 m, los coches se amontonaban al entrar: 95 choques dibujados en 8 carreras; ahora, 39 (112 con los garajes de antes).
- Falta la valla de la derecha entre los metros 110 y 270. Desde meta hasta el 110 se deja libre el carril de salida.

## Puentes, gradas y lago

Los puentes y las gradas los ven todos los jugadores.

| | En la foto | Ahora |
|---|---|---|
| Pasarelas de 177, 816 y 4501 m | Están | Puestas, con los pilares medidos |
| Puentes de 1635, 2880 y 4460 m (metros antiguos) | No están | Quitados |
| Pórtico ligero de 5026 m | Está | **Sin poner**: su pilar caería en el carril de boxes |
| Gradas de la recta de meta, curvas 1 a 3 y salida de la 5 | Están | Siete, en su sitio |
| Gradas de la orilla del lago (2431–2715 m) y de la curva 9 | No están montadas | La del lago, a la izquierda, por el vídeo. La de la 9, sin tocar |
| Grada de la curva 13 | Hay casetas y una fila de módulos, en otro punto | Dos gradas entre la 13 y la 14, por el vídeo |

**Lago**: los perfiles llevan `"orilla":true`. El terreno baja donde hay agua y no la tapa. Queda un pliegue suave en la hierba junto al agua entre 2350 y 2650 m.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| `examinar`, antes de anotar | Nada que corregir |
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| `comprobar`, carrera completa | 32 paradas, 0 contactos con muros |
| Con parada doble y bandera roja, semillas 42 y 7 | 63 paradas, 0 contactos con muros |
| Libres y clasificación, semilla 42 | 207 salidas de garaje, 0 contactos con muros |
| Fallos de dibujo con parada doble y bandera roja, semilla 42: `main` anterior y ahora | Saltos 6 y 4, frenadas 5 y 3, acelerones 51 y 30, derrapes 12 y 6, choques 1 y 1 |
| Objetos en pista o escapatorias | 0 |
| Un gran premio desde el menú, con los tramos | Sin errores de página |
| Un fin de semana simulado dos veces, semilla 42 | Mismo resultado |
| Control de los 31 circuitos | Sin fallos nuevos. No se ha tocado `control-base.json` |
| Triángulos de la escena | 1 393 000, menos que Spa (1 456 000), que ya está activado. Medido con calidad de escritorio |

Se han mirado todas las curvas desde arriba, las principales a bordo, la calle de boxes entera y la vista general.

## Estimado

- **Todos los muros de 1960 a 4060 m, por los dos lados**: la orilla del lago y Lakeside Drive. En la foto de 2022 aún no estaban. Su distancia sale del vídeo, a ojo: 1 o 3 m de la línea. Rodean las escapatorias de las curvas 9 y 10.
- **Otros muros estimados**: de 1352 a 1960 m; la derecha de 443 a 520 m; el cierre de las escapatorias de las curvas 1, 3, 6, 10, 11 y 13; y la derecha de 4620 a 4690 m.
- **Cuáles son de neumáticos** y cuáles de hormigón: por su sitio, no por la foto.
- **Bordes tapados por árboles**: el izquierdo en 555–615, 840–1015, 1640–1660, 1700–1770, 1965–2010, 2210–2260 y 3615–3680 m; el derecho en 830–880, 920–1010, 1510–1625, 3795–3805 y 4405–4420 m. Van en línea con lo que se ve a cada lado y, donde se puede, con la foto de 2025.
- **El borde exterior de la curva 11**, bajo un árbol: arco entre las dos calles.
- **El contorno de las gravas** y que lo sean: en 2022 la de la curva 6 aún parece hierba seca, y la de la 9 tiene casetas al lado.

## Sin comprobar

- Alturas y formas de los pianos y las defensas.
- Los cambios del circuito posteriores a marzo de 2022.
- **Peraltes**: medidos el 24-12-2026 en el modelo de 5 m, que en Spa da un error p95 de 0,5°. Ninguna curva llega a 2°, así que no se ha puesto ninguno.
- El umbral de adelantamientos con más carreras: las tandas de 6 varían hasta 6 entre sí.
- Rendimiento en un móvil. Pesa 1,29 M de triángulos como mucho; antes, 1,39 M.

## Terreno de alrededor

Sale del mismo modelo que el eje, el DEM de LIDAR de 5 m de Geoscience Australia (CC BY 4.0); antes, de «terrarium». Lo ven todos los jugadores.

```bash
python3 scripts/dtm.py <caché> melbourne          # 18 consultas en serie; deja dtm-melbourne-malla.json
python3 scripts/entorno.py <caché> melbourne --solo-relieve
```

- El portal de descarga ELVIS devuelve 403 y no se usa. Se consulta el servicio público de mapas de Geoscience Australia, sin clave.
- Solo se pide la celda de 5 m de cada nodo de la rejilla (72 × 72, cada 50,08 m, alturas al metro). No es un terreno de 5 m: entre nodos se interpola.
- 4389 de los 5184 nodos tienen dato. No lo tienen el lago ni la bahía: ahí sigue «terrarium», que traía montículos, así que un nodo sin dato no queda por encima del medido más cercano.
- Diferencia entre el terreno en el eje y el perfil de la pista, quitando el desfase común: mediana de 1,49 a 0,19 m, p95 de 4,82 a 0,50 m y peor de 8,59 a 0,98 m.
- Quitando el desfase común, los nodos cambian 3,1 m de media y 8 m en el percentil 95.
- El lago y la bahía comparten una sola lámina de agua, a la cota 0 del mar. El lago queda unos 2,4 m por debajo de la pista (antes, unos 7,5). Su cota real no se ha comprobado, y darle una propia pide cambiar el motor.
- El servicio mezcla vuelos de 2001 a 2015; no se ha comprobado de qué año es el de Albert Park.
- Mirado antes y después en el circuito entero, en aérea y a bordo. Mismos triángulos y memoria; el JSON pesa 1,4 KB menos. Sin medir en un móvil real.

## Gravas y césped sin reconstrucción (31-12-2026)

Con «Circuitos detallados» apagado (o `?tramos=ninguno`) había asfalto pintado en todas las escapatorias y la grava no tenía su forma. Ahora `sinTramos`, en `data/visuales/melbourne.json`, repite lo medido en los tramos: césped hasta la defensa y las siete trampas de grava. Con tramos no se usa.

![Curvas 1, 6, 10 y 13: antes, ahora y con la reconstrucción](visuales/melbourne/sin-reconstruccion.webp)

- **Referencia**: `grava` y `defensas` de `data/tramos/melbourne-*.json` (no las fotos), cortados cada 10 m en perpendicular al eje de la simulación.
- **Metros**: los del fichero ya van con la meta de ahora. Todo va en claves `s`, y el traslado de meta (`moverVisuales`) los movió junto con las capas del editor.
- **Distancias**: en metros desde el borde de la calzada del juego (`muro.d`, `grava.desde` y `hasta`).

| Distancia a la defensa medida, en los 153 puntos de `muro` sin la zona de boxes (1-1-2027; «antes», con 954 puntos) | antes | ahora |
|---|---|---|
| Error mediano | 2,78 m | 0,12 m |
| Percentil 95 | 18,68 m | 4,37 m |
| A 2 m o menos | 27 % | 93 % |

**Límites**

- **Grava de las trampas grandes, más cerca de lo medido desde el 1-1-2027.** No la recortaban las calles vecinas: la defensa no podía abrirse más de 0,72 m por metro de pista, y la real se abre hasta 2,5. Borde de fuera pintado, antes y ahora, frente a medido: curva 1, 31 → 43 m por 58 (metro 408); curva 3, 24 → 40 por 44 (1118); curva 6, 38 → 46 por 48 (1918); curva 12, 39 → 45 por 53 (4438).
- **Por dentro de las curvas cerradas, sin picos desde el 1-1-2027.** Ahí la defensa real corta por detrás del centro del giro, adonde no llega una perpendicular al eje. El motor la acercaba de golpe al vértice; ahora la lleva cerca de la pista y la abre poco a poco (el peor pico baja de 8,6 a 2,4 m en 12 m, en la curva 1). Queda más cerca de la pista que la real.
- No entran el asfalto (bocas de calles, ensanche de la curva 10, aparcamiento) ni la pintura de detrás de los pianos.
- Las defensas siguen siendo las del circuito normal: cambia dónde están, no su modelo.
- En el editor, donde `runoffZones`, `wallMargins`, `gravelZones` o la escapatoria base difieren de `sinTramos.base`, mandan sus datos: ese trecho pierde la forma medida y vuelve al dibujo genérico. Al deshacer el cambio, la recupera. Diferencias de 1 m en los extremos no cuentan. `base` solo se actualiza al volver a medir.
- Los `wallMargins` de −1,4 a −1,6 m dejan la defensa pedida en la franja del piano (el 3D la detiene antes). El editor lo marca como aviso y deja guardar; si cae sobre el asfalto sigue siendo error. Es una estimación con el ancho medio de la pista y las escapatorias de la simulación, que pueden diferir de las dibujadas. Bloquea si la estimación sitúa la barrera sobre el asfalto o si el margen es de −8 m o menos. En modo normal el 3D mantiene libre el piano; en Melbourne sin tramos prevalecen las medidas mientras no se edita.
- Guardar desde el editor reescribe el formato de todo `data/visuales/melbourne.json`, aunque solo cambien dos valores.
- Comprobado: carrera en 3D sin tramos (semilla 42, parada doble y bandera roja) con 0 contactos con muros y los mismos recuentos que antes; con tramos, las capturas no cambian (menos del 0,01 % de los píxeles); en cinco cámaras, como mucho 2000 triángulos más (en tres, menos). Sin medir en un móvil real.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,81 a 1,42. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 32,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 32,8 (± 2,5) en 72 carreras en seco desde la semilla 601, que no se usaron para elegir el valor.
