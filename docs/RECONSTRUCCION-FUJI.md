# Reconstrucción de Fuji

Vuelta completa en 11 tramos sobre ortofoto, con los peraltes medidos. **El eje y el ancho de la pista cambian para todos los jugadores**, y con ellos los resultados de Fuji. También cambian en el juego normal los pórticos, los peraltes y dos zonas sin árboles de `data/visuales/fuji.json`. Los tramos se ven al añadir `?tramos=fuji`; está en `ACTIVADOS` desde el 31-12-2026.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=fuji&metro=2127` (con `&original`, sin los tramos) o `/?tramos=fuji` dentro del juego. Las fotos son locales: en otro equipo, `npm run circuito -- preparar fuji`.

![Curvas, desde lo alto](visuales/fuji/curvas.webp)

![A bordo, con la reconstrucción](visuales/fuji/a-bordo.webp)

## Fuentes

| Para qué | Fuente | Fecha |
|---|---|---|
| Medidas, bordes, pianos, pintura y defensas | GSI Seamlessphoto (Japón), zoom 18 | Invierno, con la hierba seca. El servicio no indica la fecha |
| Contraste: hierba, grava y bandas verdes | Esri World Imagery, satélite de Vantor, 0,34 m, llevado a la del GSI | 30 de abril de 2025 |
| Peraltes | GSI DEM1A, LIDAR de 1 m | — |
| Relieve (ya estaba) | GSI DEM5A, 5 m | — |
| Nombres de las curvas | Wikipedia en japonés (fsw.tv no respondió) | — |

- La foto del GSI es una ortofoto, la misma fuente que en Suzuka. La de Esri queda desplazada respecto a ella 1,0 m de mediana y hasta 2,2 m (`rectifica-fuji.json`).
- El trazado es el de Gran Premio.

## Eje corregido

El eje se apartaba más de 3 m del centro de la calzada en el 13 % de la vuelta. `recentrar.ts` lo llevó al centro de las líneas medidas y recolocó tramos, decorado y georreferencia.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 1,32 m | 0,02 m |
| Percentil 95 / máximo | 3,56 / 4,82 m (1653 m) | 0,43 / 1,32 m (2951 m) |
| Vuelta a más de 3 m del centro | 13 % | 0 % |
| Ancho de la pista | 13 m, fijo | 15,1 m de media, medido (13,6 a 23,1 m) |
| Pole simulada frente a la real estimada (79,59 s), 8 semillas | −0,38 s (ajuste 0) | −0,06 s (ajuste 0,658) |
| Adelantamientos por carrera, 40 carreras (de ellos, en la primera vuelta) | 51,3 (0,9) | 56,4 (0,6) |
| Toques / errores / abandonos | 0,8 / 1,0 / 2,8 | 0,9 / 0,9 / 2,6 |

**Los adelantamientos no se han calibrado**: el objetivo es 40 y ya estaban por encima antes del cambio. La meta no se ha tocado. Los garajes y los boxes se cambiaron después (abajo).

## Medidas

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y salida de boxes | 0–414 | 0,09 → 0,09 | 14,4–14,9 | 0 | 2 | 2 |
| 02 · Recta de meta hacia TGR | 414–780 | 0,33 → 0,32 | 13,5–15,3 | 1 | 20 | 5 |
| 03 · TGR (1) y curva 2 | 780–1245 | 0,18 → 0,12 | 14,4–15,1 | 3 | 16 | 10 |
| 04 · Coca-Cola (3) y entrada a 100R | 1245–1644 | 0,21 → 0,17 | 14,7–15,6 | 3 | 11 | 12 |
| 05 · 100R (4 y 5) | 1644–2076 | 0,16 → 0,13 | 14,7–15,2 | 2 | 7 | 12 |
| 06 · Horquilla ADVAN (6) | 2076–2496 | 0,21 → 0,17 | 14,7–23,5 | 6 | 8 | 15 |
| 07 · 300R | 2496–2910 | 0,14 → 0,14 | 14,7–15,2 | 3 | 5 | 9 |
| 08 · Chicane Dunlop (10 a 12) | 2910–3327 | 0,34 → 0,21 | 14,2–16,6 | 6 | 50 | 16 |
| 09 · Curvas 13 y GR Supra (14) | 3327–3666 | 0,27 → 0,17 | 14,7–15,0 | 5 | 10 | 14 |
| 10 · Panasonic (15 y 16) | 3666–4149 | 0,21 → 0,15 | 14,7–19,9 | 3 | 22 | 17 |
| 11 · Recta de meta y entrada a boxes | 4149–4563 | 0,74 → 0,72 | 14,2–15,0 | 0 | 29 | 5 |
| **Vuelta** | 0–4563 | **0,26 → 0,21** | | | | |

- **Superficies**: número de polígonos de escapatoria, grava y pintura de cada tramo.
- **Error de borde**: distancia lateral media a 850 marcas claras de la foto, ya con el eje corregido. Mediana, 0,10 m; 20 marcas quedan a más de 1,5 m y no se han revisado una a una. Mide ajuste interno, no exactitud contra el circuito real.
- **Calzada ancha a propósito**: la horquilla ADVAN llega a 23,5 m, Panasonic a 19,9 y Dunlop a 16,6, comprobado en la foto. Esos tramos declaran su `anchoMax`.
- Los bordes finales quedan fijados cada 3 m en `guias-bordes-fuji.json`, porque el detector se iba a los resaltes del muro de boxes y a otras marcas.

## Anotaciones

- **Pianos**: anotados a mano sobre la foto.
- **Superficies**: escapatorias, accesos, gravas, isletas, rótulos y bandas verdes van **calcados a mano** (`forzadas` en `colores-fuji.json`). El color ya no decide nada: con la hierba seca de invierno, clasificar por color dejaba bordes dentados, mordiscos de hierba y motas. El `alcance` es de 130 m; con 62 m se cortaban la grava y la escapatoria de la Dunlop, que llegan a unos 90 m del eje.
- **Grava**: las camas de TGR, Coca-Cola, ADVAN, Dunlop y Panasonic. La de la Dunlop es una sola franja continua hasta la valla del fondo. En la foto del GSI tiene casi el mismo color que la hierba seca.
- **Piano del trazado antiguo de la Dunlop** (entre 2964 y 3092 m, a unos 16–19 m del eje): dibujado como bloques de pintura (`bloques`), separado de la calzada, con su franja fina de hierba entera. Es plano, sin resalte.
- **Pintura**: bandas verdes por fuera de los pianos; rótulos de TGR, Coca-Cola, la entrada de ADVAN y Panasonic (rectángulos con un trazo, sin letras); las dos isletas rayadas de boxes; el cuadro gris y las dos rayas rojas de la escapatoria de la Dunlop, y las líneas de entrada y salida.
- **Sin dibujar**: las líneas finas de guiado de las escapatorias y la hilera de marcadores que cruza la de la Dunlop.
- **Defensas**: calcadas curva a curva, solo la cara que da a la pista. Los huecos de los accesos se tapan con cierres invisibles.

## Boxes

Desde el 31-12-2026 la simulación y el dibujo usan lo medido en la foto del GSI. **Cambia los resultados.**

| | Foto | Antes | Ahora |
|---|---|---|---|
| Entrada | Línea transversal en 4444 m; la que separa el carril arranca hacia 4220 | 4142 m | 4444 m |
| Garajes (`FILA_GARAJES`) | El edificio de boxes va de 151 a 378 m | 4225–220 m | 151–378 m |
| Salida | Línea transversal en 785 m, donde acaba la de salida | 280 m | 785 m |
| Fila con bandera roja (`boxes.fila`) | Final de los garajes | 255 m | 400 m |
| Carril | Rodea el cebreado rojo hasta 31 m del eje y vuelve a unos 15 | Recto, a unos 16 m | El de la foto, calcado a mano (±1 m) |
| Muro de boxes | A la derecha, a unos 9,5 m del eje | Con tres huecos | Entero |

- **Muro**: el carril cruzaba 0–58, 4140–4222 y 4472–4512 m porque los garajes del juego empezaban 490 m antes que los reales. Ya no lo cruza, y los tres trozos se han vuelto a poner.
- **Limitación** (solo dibujo, `pitLimites`): empieza en 60 m, donde está la línea real, y acaba en 418 m, no en 543. Con los 22,5 s de pérdida del circuito no da tiempo a llevar el límite hasta la línea real: el coche dibujado volvería 4,4 s tarde. Con 418 m, el test da 0,69 s (admite 2,2; antes, 2,19).
- **La pérdida por parada** (22,5 s) no tiene fuente y no se ha tocado.
- **Sin confirmar**: el edificio de 437 a 535 m puede tener más garajes; no se ha usado.

| Medida | Antes | Ahora |
|---|---|---|
| Pole, 6 semillas, frente al objetivo de 79,59 s | −0,06 s | −0,04 s |
| Adelantamientos por carrera, 20 carreras (objetivo, 40; sin calibrar) | 55,8 | 53,3 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 18,7 s | 18,8 s |
| Choques entre coches dibujados con bandera roja, 8 carreras (semillas 11–18) | 26 | 29 |

**La fila de la bandera roja** para en 400 m, al final de los garajes. Con ella en 540 m, en la línea de final de limitación, el dibujo tenía que retrasarla unos 170 m para ponerla delante de los garajes: frenaba los coches en la rampa de entrada y se amontonaban hacia 4384 m (69 choques en esas 8 carreras).

## Peraltes y relieve

| Metros | Peralte |
|---|---|
| 2024–2335 (ADVAN) | 4,0°, sube hacia la derecha |
| 3337–3537 (13 y GR Supra) | 3,3°, sube hacia la derecha |
| 3704–3939 (Panasonic) | 3,4°, sube hacia la izquierda |

- Frente a lo medido, el error queda en 1,3° de media, 2,5° de percentil 95 y 2,6° de máximo (1758 m). Antes, 1,7, 3,6 y 4,2°. Solo se ponen las curvas de más de 3°.
- El relieve del eje no se ha cambiado: frente al modelo de 1 m difiere 8 cm de mediana y 30 cm como mucho (desnivel de 37 m en los dos).
- Los perfiles llevan `relieveSuave`: sin él, desde ADVAN se veía colgar el terreno de la recta.

## Puentes, gradas y árboles

Los puentes los ven todos los jugadores. Los de 560 y 1233 m no existen en la foto y se han quitado.

| Metros | En la foto | En el juego |
|---|---|---|
| 151 | Pasarela | Dos pilares |
| 429 | Pórtico | Dos pilares |
| 1158 | Pórtico de celosía | Un mástil a la derecha |
| 1521 | Pórtico de celosía | Un mástil a la izquierda |
| 2070 | Pórtico de celosía | Un mástil a la derecha |
| 2328 | Pórtico de celosía | Un mástil a la izquierda |
| 2813 (antes 2820) | Pórtico de celosía | Un mástil a la derecha |
| 4303 | Pórtico de celosía | Dos pilares |

- El motor solo tiene un tipo de pórtico, con publicidad: se ve más macizo que las celosías reales.
- **Gradas**: las dos de OpenStreetMap (−72 a 420 m y 700 a 830 m, a la izquierda) casan con la foto y no se han tocado.
- **Árboles**: quitados los de delante del muro en 2670–2705 m y 3300–3335 m, a la derecha.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 11 tramos, 0 incidencias |
| Carrera completa con paradas, semilla 42 | 43 paradas, 0 contactos con defensas, ningún coche fuera de la calzada |
| Semillas 42 y 7 con dobles paradas y bandera roja | 0 contactos; choques, giros y coches apartados, los mismos que sin los tramos |
| Objetos en pista o escapatorias | 4, con la corrección de abajo: el edificio de boxes del juego sobre el asfalto (4526–4544 m; ya no está ahí) y un cartel de frenada (3638 m) |
| Objetos delante de la primera defensa | 2 postes de luz (3050 y 4289 m), un pilar del pórtico de 4303 m y un grupo de público en 2690 m que, a la vista, está tras la valla |
| `control.mjs` | 0 fallos |
| `bash scripts/check.sh` | Pasa |
| `npm test` | 738 de 738 |
| Triángulos de los tramos | 757 000 (Austin 862 000, Suzuka 868 000, Spa 1 337 000) |

Se han mirado todos los tramos en planta frente a la foto, desde lo alto y a bordo. No se han generado las capturas de antes y después del comparador.

## Fallos de herramientas, sin tocar

- **`auditar-entorno`** lee la malla de la calzada como si no estuviera indexada y fabrica triángulos falsos: en Fuji, 182 avisos. Se ha ejecutado una copia corregida. El arreglo, en `entorno.mjs`: `const g=o.geometry,p=(g.index?g.toNonIndexed():g).attributes.position.array`.
- **`bordes.py --encaje --guardar`** y **`lineas.py encaje --guardar`** terminan con error en Windows al llamar a `npx`. El fichero ya está escrito; se lanzó `preparar-vuelta.ts` a mano.

## Estimado

- **Contornos de escapatorias, grava e hierba**, en toda la vuelta: calcados sobre la foto, con un margen estimado de 1 a 2 m. La grava es lo menos seguro, por su color.
- **Garajes** (151–378 m): el largo del tejado en la foto; las puertas no se ven desde arriba.
- **Pianos**: ancho y largo de los bloques. El color es el que usa el juego en todo el circuito.
- **Bandas verdes y rótulos**: ancho, contorno y tono.
- **Pórticos**: metro y pilares, con un margen de unos 2 m. Qué lado lleva el mástil se deduce de las sombras.
- **Tipo de barrera** (neumáticos, TecPro o guardarraíl) y altura de vallas: se mantiene lo que había.
- **Peraltes**: el inicio y el fin de cada rampa.

## Sin comprobar

- La fecha de la foto del GSI y las obras posteriores.
- El nombre de la curva 14: la fuente indica que desde 2025 se llama GR GT; se ha dejado GR Supra.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,52 a 1,9. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 50 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 48,6 (± 3,9) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
