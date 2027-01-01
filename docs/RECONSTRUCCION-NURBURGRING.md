# Reconstrucción del Nürburgring

Trazado de Gran Premio con el Mercedes Arena: vuelta completa en 14 tramos sobre la ortofoto oficial, con peraltes. El eje y la meta no se han tocado, salvo la chicane; la entrada y la salida de boxes de la simulación, sí (abajo). Los tramos se ven en la carrera al añadir `?tramos=nurburgring`.

![Vistas aéreas](visuales/nurburgring/curvas.webp)

![A bordo](visuales/nurburgring/a-bordo.webp)

## La chicane

El trazado del juego venía de una base de datos que pasa por el lado rápido de la Veedol-Schikane. Los Fórmula 1 usan el cerrado, a la izquierda de la isleta. El 31-12-2026 se cambió el eje por el centro de ese paso, calcado sobre la foto (`recentrar.ts --variante`). **Cambia los resultados.** El resto del eje y del ancho no se toca.

| | Paso rápido | Chicane |
|---|---|---|
| Vuelta (oficial: 5148 m) | 5144 m | 5155 m |
| Velocidad mínima | 127 km/h | 95 km/h |
| Pole simulada, 8 semillas (objetivo: 87,57 s) | error +0,07 s | error +0,03 s (`poleAjuste` 0,869) |
| Adelantamientos por carrera, 40 carreras (objetivo: 34), sin calibrar | 74,6 | 72,3 |

- El paso rápido va ahora como escapatoria, con sus pianos sueltos. Se han quitado los árboles que el juego sembraba a la izquierda.
- Desde 4300 m, los metros de este informe que no estén en la tabla de tramos son los anteriores: hay que sumarles unos 11.
- **Coches dibujados**, cuatro carreras: los saltos suben de 28 a 39, en parte en la chicane (4294 y 4321 m), y los choques entre coches de 9 a 22, casi todos en boxes entre dos que paran a la vez. Ninguno toca un muro.

![La chicane, desde arriba y a bordo](visuales/nurburgring/chicane.webp)

## Cómo verlo

Con `npm run dev`: `/vuelta.html?circuito=nurburgring&metro=400` (con `&original`, la versión anterior) o `/?tramos=nurburgring` dentro del juego. Las fotos son locales; `npm run circuito -- preparar nurburgring` las descarga.

## Fuentes

- **Foto**: DOP20 del LVermGeo de Renania-Palatinado, foto aérea del 07-09-2023 a 0,2 m (dl-de/by-2-0). El WMS responde desde un PC doméstico; desde la nube cortaba la conexión.
- **Contraste**: Esri World Imagery, satélite del 11-08-2024 a 0,5 m. Sirvió para la grava y la pintura de la curva 1, en sombra en la foto oficial.
- **Alturas**: DGM1 del mismo organismo, LIDAR de 1 m del 22-03-2025. `scripts/reconstruccion/dgm1-nurburgring.vrt` junta las hojas.
- **Licencia**: `data/circuitos/LICENCIA-RLP.txt`.

## Eje y ancho

| | Medido con los bordes |
|---|---|
| Eje al centro real, mediana / p95 / peor | 0,47 / 1,60 / 4,74 m (en 933 m) |
| Vuelta con el eje a más de 3 m del centro | 1 % |
| Ancho medio, real / juego | 12,7 / 11,7 m |

No llega al 10 % que pediría `recentrar.ts`, así que no se ha usado y no cambia ningún resultado. La recta de meta mide 16,2 m: `nurburgring-01` lleva `anchoMax` 17.

## Terreno de alrededor

Sale del mismo DGM1 que el eje (antes, de «terrarium»). Lo ven todos los jugadores.

```bash
python3 scripts/dtm.py <caché> nurburgring
python3 scripts/entorno.py <caché> nurburgring --solo-relieve
```

- Las 5184 celdas de la rejilla (44,55 m, alturas al metro) tienen dato. Cambian 5,3 m de media y 40 m como mucho.
- Diferencia entre el terreno en el eje y el perfil de la pista, quitando el desfase común: mediana de 1,66 a 0,25 m, p95 de 5,64 a 1,53 m y peor de 9,2 a 8,1 m.
- Los tramos siguen la cota del eje y el suelo real sube más por fuera: tapaba la punta de la grava de la Goodyear Kehre, barreras y vallas. Con `terrenoBajoTramos` (`data/visuales/`) el terreno se hunde bajo las superficies de los tramos. Solo está activado aquí.
- Ahí, por tanto, el dibujo no enseña el talud real: las escapatorias siguen planas a lo ancho.
- Cerca de la pista apenas se nota; cambia sobre todo el suelo lejano y el horizonte.
- Coste al abrir el 3D (2,1 millones de vértices, Chrome en el PC): unos 26 ms; con la CPU ralentizada ×4, de 85 a 160 ms. Sin medir en un móvil real.

## Qué se ha dibujado

| Tramo | Metros | Curvas |
|---|---|---|
| 01 | 0–330 | Recta de meta (segunda parte) |
| 02 | 330–708 | RAVENOL-S y entrada a la AMG Arena (1 y 2) |
| 03 | 708–1104 | AMG Arena (3 y 4) |
| 04 | 1104–1383 | Bajada a la curva 5, sobre la B258 |
| 05 | 1383–1782 | PAGID (5 y 6) |
| 06 | 1782–2091 | Bajada a la Goodyear Kehre |
| 07 | 2091–2466 | Goodyear Kehre (7) |
| 08 | 2466–2865 | Michael-Schumacher-S (8 y 9) |
| 09 | 2865–3099 | Recta hacia la curva 10 |
| 10 | 3099–3510 | Xiaomi y BILSTEIN (10 y 11) |
| 11 | 3510–3993 | Falkenbogen (12) y recta |
| 12 | 3993–4470 | Veedol-Schikane (13 y 14) |
| 13 | 4470–4767 | Hyundai N (15) |
| 14 | 4767–5154 | Recta de meta (primera parte) |

- **Gravas, asfaltos, pintura y pianos de los trazados antiguos**: calcados a mano sobre la ortofoto. La detección por color dejaba bordes dentados y manchas de asfalto entre la hierba, y no se usa: en `colores-nurburgring.json` los colores no casan con nada y todo sale de `forzadas` y `bloques`.
- **Contornos**: las curvas llevan puntos cada 4 px de foto (0,8 m) y `"redondeo": 2` les quita las esquinas al dibujar (opción nueva de `colores.py`; sin ella, los demás circuitos salen igual). Lo calcado que desde la pista quedaba detrás de una defensa se recorta con polígonos `fondo`, para que ninguna superficie asome por detrás.
- **Otras pistas**: el enlace corto, el paso viejo de la chicane, la unión con la Nordschleife en la Hyundai N y el acceso entre las dos rectas van como asfalto hasta donde los cierra una valla. En la Hyundai N, las puertas que cruzan el enlace con la Nordschleife y la otra boca no lo cortan: el enlace sigue hasta el borde de la foto del tramo (y su piano acaba con él) y la boca, hasta la unión.
- **Peraltes**: doce, medidos con `peraltes.py --minimo 2` (hasta 5,7° en la Goodyear Kehre). Los ven todos los jugadores.
- **Relieve del eje**: sale del DGM1 (56 m de desnivel). Solo es dibujo. En 206–282, 1181–1268 y 3041–3124 m la pista cruza por encima de una carretera o un túnel y el modelo mide el suelo de abajo: la primera versión, publicada el 31-12-2026, tenía ahí tres hoyos de 5 a 7 m. Esos tramos están en `pasosInferiores` (`fuentes.json`) y la altura sale de la pista a cada lado.
- **`relieveSuave`**: en los 14 perfiles. Sin él, el terreno hacía una escalera entre la AMG Arena y la recta que baja a su lado.
- **Pórticos**: en 1258, 2372, 3045 y 4955 m, donde salen en la foto, con los apoyos medidos. El de 2372 m es una viga en voladizo apoyada solo a la derecha. Antes había tres en sitios donde no hay ninguno (2450, 3000 y 4095 m).
- **Pintura verde**: las franjas que van pegadas al borde se generan sobre el borde medido (2820–2885, 3168–3288, 3488–3548, 4308–4345 y 4722–4745 m); las demás, calcadas.
- **Gradas**: las de OSM coinciden con las reales. Se han recortado dos que pisaban la valla: Mercedes T4a (12 m más corta por el extremo de la pista) y T10b (15 m de fondo, 3 m más atrás).

## Boxes

- El carril de OSM pasaba por encima del muro real entre 4660 y 4820 m, y en la carrera los coches lo rozaban. Nueve puntos de `public/assets/env-tracks/nurburgring.json` pasan a donde está el asfalto en la foto (unos 14 m del eje). Lo ven todos los jugadores, también sin `?tramos`.
- **Entrada y salida** (31-12-2026, **cambia los resultados**). La simulación y el dibujo usan ahora las líneas pintadas de la foto de 2023:

| | Antes: simulación / dibujo | Ahora: simulación | Ahora: dibujo |
|---|---|---|---|
| Entrada, línea transversal que cruza pista y carril | 4475 / 4364 m | 4512 m | Se separa entre 4470 y 4530 m |
| Salida, línea transversal donde acaba la de boxes | 250 / 357 m | 312 m | Acaba en 312 m |

- El carril (`pit` en `public/assets/env-tracks/nurburgring.json`) está calcado entero sobre la foto enderezada, ±1 m. Antes iba hasta 5 m fuera del asfalto en la Hyundai N.
- Ya no hace falta `boxes.boca`: el carril no se separa antes de la línea de entrada.
- Con bandera roja, el primero de la fila para en 78 m, en la línea de final de limitación (`boxes.fila`).
- **Garajes** (1-1-2027, **cambia los resultados**): van de 4966 a 62 m, el hormigón claro que hay delante del edificio en la foto (antes, de 4841 a 175). El límite de velocidad dibujado va de la línea de 4843 a la de 78 m. La valla exterior de la salida vuelve a estar entera: faltaba de 88 a 176 m para no pisar los garajes.

| Medida | Antes | Ahora |
|---|---|---|
| Pole, semillas 1 a 6 (cinco válidas), frente al objetivo de 87,57 s | −0,02 s | 0,00 s |
| Adelantamientos por carrera, 40 carreras (objetivo, 34; sin calibrar) | 72,3 | 59,1 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 16,9 s | 17,4 s |
| Coches dibujados, 4 carreras: choques / saltos / derrapes / contactos con muros | 22 / 37 / 56 / 0 | 5 / 26 / 38 / 0 |


**Cambio del 1-1-2027. Cambia los resultados.** No se ha tocado ningún ajuste:

| Medida | Antes | Ahora |
|---|---|---|
| Pole, mediana de las semillas 1 a 6, cinco válidas (objetivo, 87,57 s) | 87,57 s | 87,52 s |
| Adelantamientos por carrera (se buscan 42,5) | 38,7 ± 2,9 | 39,8 ± 2,7 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 17,0 s | 17,0 s |
| Choques dibujados, 8 carreras con parada doble y bandera roja (contactos con muros) | 54 (0) | 21 (0) |

## Comprobado

- `npm run circuito -- validar nurburgring`: 14 tramos, 0 incidencias.
- `npm run circuito -- comprobar nurburgring`: carrera con 44 paradas y 0 contactos con defensas. Los saltos, frenadas, acelerones y derrapes de la curva 1, y el roce entre dos coches en boxes salen también con `--sin-tramos`. El cartel PIT EXIT de 200 m, que invadía la calle, está arreglado desde el 31-12-2026.
- `control.mjs nurburgring`: sin fallos.
- Cada tramo mirado en planta, aérea y a bordo junto a la foto.
- **Avisos que quedan en `comprobar`**: dos puntos sueltos de defensa «sobre escapatorias» (849 y 3282 m); patas de los pórticos de 1257 y 3048 m, gradas de 1137 y 3738 m y un árbol en 2067 m delante de la primera defensa.
- **Aviso de `examinar`**: «el puente de 2372 m no cabe» (ver abajo).

## Estimado o sin comprobar

| Metros | Qué |
|---|---|
| Toda la vuelta | Altura y tipo de cada defensa y piano: en una foto vertical no se ven |
| Toda la vuelta | La foto es de 2023 y el LIDAR de 2025; no se ha contrastado con obras o cambios posteriores |
| 300–500 | Grava y pintura de la curva 1, en sombra: bordes tomados del satélite de Esri |
| 1185–1300 y 3030–3140 | La carretera B258 pasa por debajo y no se dibuja: el suelo es continuo |
| 2372 | El pórtico en voladizo solo se dibuja con los tramos puestos. En la vista normal no cabe, y `examinar` lo avisa mientras el circuito no esté en `ACTIVADOS` |
| 4470–4520 | El ensanche de la entrada de boxes, suavizado a mano en las guías |
| 4700–5144 y 0–255 | Muro izquierdo de la recta de meta, en parte en sombra |
| Gradas y edificios | La Mercedes T4a es un edificio curvo y se dibuja como grada recta |
| Peraltes | Medidos en el DGM1, sin fuente que los confirme |

Fuera de la comparación no se ha calibrado nada: ni adelantamientos ni rendimiento.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,3 a 2,32. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 42,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 38,7 (± 2,9) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
