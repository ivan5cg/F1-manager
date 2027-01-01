# Reconstrucción de Mónaco

Vuelta completa en 13 tramos, con cuatro fotos. El eje y el relieve no cambian. **La meta sí, desde el 31-12-2026, y con ella los resultados de Mónaco.** Los jugadores los ven desde el 23-12-2026 (`ACTIVADOS`). Con «Circuitos detallados» apagado, solo cambian el largo del túnel, las pasarelas y dos gradas, de `data/visuales/monaco.json`.

![Santa Devota, Casino, horquilla, chicane del puerto, la Piscina y la Rascasse, antes y ahora](visuales/monaco/antes-despues.webp)

![Vista general, calle de boxes y las demás curvas](visuales/monaco/curvas.webp)

![A bordo, con el túnel por dentro](visuales/monaco/a-bordo.webp)

## La meta, 24 m más adelante (31-12-2026)

**Cambia los resultados de Mónaco.** La meta de verdad está unos 25 m después de la línea que usaba el juego, y ahora el metro 0 es ese. La salida es la misma línea: la parrilla, el pórtico y la torre de tiempos se han movido con ella. El eje, los garajes, la calle de boxes, los muros y el resto del decorado siguen en el mismo sitio.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, réstales 24 (y a los que queden en negativo, súmales 3329). El tramo 01 se ha partido por la meta: lo que queda antes de ella es `monaco-13`, de 24 m.

| Prueba | Meta, desde la línea de antes |
|---|---|
| Banda blanca de lado a lado, foto de carrera de Esri (2014 o antes) | +24,7 m, a ojo (± 1) |
| Raya transversal en la aérea del IGN (2023) y en la de Esri de 2025, tras las marcas de casillas (−2, 5,5, 13,7 y 21,7 m, cada 8 m) | +25 m |
| Telemetría de clasificación, 2026, 2025 y 2024 (`medir-meta.py`) | +21, +24 y +20 m (± 6), con el retraso estimado |
| Pole parada en la parrilla, 2025 (no depende del reloj) | +27 m |

- **Meta y salida coinciden**: la [visa de la F2 en Mónaco 2026](https://www.fia.com/system/files/decision-document/2026_monaco_event_-_visa_-_f2_monaco_2026.pdf) dice «Start line offset: Same position».
- **El vídeo decía 60 m antes, y se equivocaba.** Era una estimación con el cronómetro, y todo lo demás da el signo contrario.
- **Se ha movido 24,00 m**: son 8 pasos exactos del eje. Queda a menos de 1 m de la pintura.
- **Sin comprobar**: la parrilla parada de 2026 (la telemetría no da coches quietos) y la de 2024 (dispersa); y no hay una foto reciente con el gran premio montado.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 34 mm de lado y 0,22 m a lo largo, como mucho |
| Bordes / ancho / alturas | | 0,18 / 0,009 / 0,016 m como mucho |
| Agarre de referencia (`car.mu`) y curvas detectadas | 2,350 y 14 | 2,349 y 14 |
| Curvatura, muestra a muestra | | 0,0006 1/m como mucho |
| Pole simulada, mediana de las semillas 1–24 en seco (real: 72,051 s) | 72,662 s | 72,739 s |
| La misma, media | 72,674 s (± 0,07) | 72,652 s (± 0,07) |
| Adelantamientos por carrera, 144 carreras (semillas 301–444) | 20,3 (± 1,5) | 15,4 (± 1,0) |
| Umbral que pediría `calibra.ts --carreras=18` (el del circuito es 0,91; busca 11) | 1,26 (daría 11,1) | 1,26 (daría 11,2) |
| Boxes: entrada antes de la meta / salida | 250 / 160 m | 274 / 136 m |
| Contactos con muros en 3D, 20 carreras con parada doble y roja en un punto distinto de la vuelta | 14, en 6 carreras | 6, en 4 carreras; corregidos, ver abajo |
| Choques dibujados en boxes, 10 clasificaciones | 23 | 20 |

Las dos últimas filas se midieron antes de añadir `suavizado`. Con él se han corrido en 3D cuatro carreras con parada doble y roja, otra igual sin tramos y una clasificación: 0 contactos con muros.

- **`suavizado` en `data/circuitos/monaco.json`**: el eje se guardaba con 161 puntos y ahora con 1110. A los trazados densos el motor les suaviza la curvatura en 22 m a cada lado, en vez de 12. La primera versión de este cambio no lo tenía en cuenta: las curvas salían más abiertas, y como el agarre de referencia se ajusta para clavar la pole, bajaba de 2,35 a 1,99. Con `suavizado` a 12 m la física es la de antes. Lo escribe `trasladar-meta.ts`, que se para si la física cambia, y lo vigila `tests/trasladar-meta.test.ts` contra el eje original.
- **Limitación: los adelantamientos bajan unos 5 por carrera (± 2), y no es por la física.** Los minisectores se cuentan desde la meta, y al moverla se pierden las dos zonas de Modo X que había (1513 y 3178 m, de antes). Se corrige aparte, para todos los circuitos con la meta movida.
- **Ni `poleAjuste` ni el umbral de adelantamientos cambian.** La pole cabe en el azar. Los adelantamientos siguen por encima del objetivo, así que la recalibración queda pendiente.
- **Los contactos con muros eran de antes, y están corregidos.** El carril se separa de la pista hasta 78 m antes de la línea de entrada de la simulación. Al salir la roja, a los que estaban en ese tramo se les dibujaba cruzando el muro. Ahora la simulación los manda a dar otra vuelta, con el mismo mecanismo que ya usaba para quien había pasado la línea (`redDrive()`). Lo decide con `boxes.boca`, los metros antes de la entrada en los que el carril ya va separado (81 en Mónaco). El que iba a parar y ya va por el carril, entra. Cambia el resultado de las carreras con bandera roja en las que hay alguien en ese trozo; sin roja, nada. En 20 carreras con la roja en puntos distintos, dibujando siempre los coches: 9 contactos antes y 1 ahora, que es de una parada en verde (al girar en la Rascasse para entrar) y no de la roja. Lo llevan 12 circuitos; en los otros 19 el carril no se separa antes de la línea.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`). Es el primer circuito que adelanta la meta: el que estaba entre las dos líneas ya había cerrado la vuelta, así que sigue en su sitio con ella contada (`cerradas`) y no la cierra otra vez, también en boxes o en la fila de la bandera roja. Los que están en la parrilla pasan a su casilla de ahora, 24 m más adelante. Tras una bandera roja, la casilla más cercana queda a 36 m de la meta nueva, así que no hay horas de paso dudosas como en Miami. Al volver a medir el eje, la vuelta sale 0,9 m más corta y los metros acumulados se pasan en proporción. Tras abrirla, la carrera no sigue igual que en la versión anterior.

## Las casas de la calle, revisadas (1-1-2027)

Con la regla de edificios de Yeda, las casas que no cabían en la acera se retiran hasta donde quepan. Se ha recorrido la vuelta entera: desde el aire cada 100 m, a bordo cada 50 m y en planta contra la foto de carrera. **Ninguna pisa la pista, la calle de boxes, las escapatorias ni el puerto, y no se ha visto ninguna flotando.** Sí había casas donde en la foto hay plaza, jardín o ladera. Los metros de esta sección son los de ahora.

| Metros | Lado | Qué hay en la foto | Casas quitadas |
|---|---|---|---|
| 765–800 | Derecha | Terraza del Casino, a la salida de Massenet | 2 |
| 862–945 | Derecha | Plaza del Casino y la rotonda de la fuente | 7 |
| 895–1022 | Izquierda | Jardines del Casino | 7 |
| 1035–1100 | Derecha | Jardines de la bajada a Mirabeau | 2 |
| 1400–1455 | Izquierda | Rotonda y jardín de Portier | 3 |
| 2930–3040 | Izquierda | Avenida y ladera arbolada de la Roca, en Noghes | 6 |

Las cifras cuentan las casas que el juego intenta poner en cada zona; alguna ya no cabía. Se declaran en `sinCasas` (`data/visuales/monaco.json`), con y sin «Circuitos detallados». El motor monta la casa y la quita, así que las demás salen igual que antes.

Lo que queda sin tocar:

- En la recta de meta, las casas de la izquierda están a unos 6 m, donde en la foto hay gradas y árboles y los edificios van más atrás. Las gradas también cerrarían la vista.
- El suelo de las zonas despejadas es el genérico, con sus calles de relleno: los jardines y la fuente no están dibujados.
- El palacio del Casino sale a la izquierda, hacia 820 m, y en la foto el Casino está a la derecha de la plaza.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=monaco&metro=1266` (con `&original`, la versión anterior) o `/?tramos=monaco` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar monaco` las descarga.

## Fuentes

| Foto | Fecha | Para qué |
|---|---|---|
| Esri, archivo, versión 4222 (0,5 m) | Fin de semana de gran premio, **mayo de 2014 o antes** | Muros, pianos, escapatorias y gradas |
| IGN BD ORTHO, edición de 2023, aérea (0,2 m) | Sin confirmar | Patrón de posición, trazado y calzada |
| Esri actual, versión 49059 (0,34 m) | 7 de agosto de 2025 | Comprobar qué ha cambiado |
| Esri, archivo, versión 29387 | Un salón náutico, con la calle de Tabac en obras | Fechar la 4222 |

- **La aérea del IGN no estaba en la lista de referencias.** Cubre Mónaco entero, con más detalle y sin la inclinación del satélite. Por eso es la que da la posición.
- **La fecha de la 4222** se deduce: la calle entre Tabac y la Piscina está todavía en su sitio antiguo, y en la 29387 se ve en obras. La reforma se estrenó en 2015 (dato de memoria, sin fuente comprobada). Hay siete tomas posteriores en el archivo y ninguna enseña el circuito montado.
- **Licencias**: la del IGN es la Licence Ouverte 2.0. Las de Esri no permiten redistribuir la imagen. Ninguna se guarda en el repositorio.

### Encaje de cada foto

Medido a la altura de la calle, contra la aérea.

| | Desfase | Qué se ha hecho |
|---|---|---|
| Esri de 2025 | 0,9 m al este y 1,1 m al norte, casi igual en toda la vuelta | `rectifica-monaco-actual.json` |
| 4222 | De 0,4 a 4,1 m al este según el tramo, y 1–2 m al norte | `rectifica-monaco.json`, con una rejilla de unos 10 m. Donde se puede medir queda a menos de 0,4 m |

La 4222 no se pudo medir sola en la recta de meta, Tabac, la segunda parte de la Piscina y la Rascasse, por los árboles y las gradas. Ahí el desfase va interpolado y se miró a ojo.

## El eje no se ha tocado

| | Antes del encaje | Guardado |
|---|---|---|
| Desviación media del centro | 1,1 m | 0,7 m |
| Percentil 95 | 3,1 m | 2,3 m |
| Máximo | 4,1 m (147 m) | 3,7 m (3156 m) |
| Más de 3 m | 5 % de la vuelta | **2 % de la vuelta** |

No llega al 10 % acordado, así que **los resultados de Mónaco son los mismos** y no se ha recalibrado. `examinar` no pidió nada antes de anotar. El ancho real medio es de 9,5 m y el del juego, de 9,7 m.

Partida medida por si algún día se cambia: 17,3 adelantamientos por carrera (18 carreras, semillas 1–18) y pole mediana de 72,87 s (12 semillas), 0,8 s más lenta que la real.

## Qué ha cambiado desde la foto de carrera

- **De Tabac a la primera chicane de la Piscina (2400–2620 m)**: la calle está ahora 3–4 m más cerca del puerto. Mandan las fotos actuales. Los pianos se han movido con ella.
- **Casino**: la plaza es peatonal y ya no hay jardín en medio. La curva es la misma.
- **Chicane del puerto**: igual. El bloque de dentro sigue en la foto del IGN.
- **Segunda chicane de la Piscina, Rascasse y Noghes**: la calle abierta al tráfico va por otro sitio o está tapada. El trazado es el de la foto de carrera.

## Qué cambió con el vídeo (24-12-2026)

Vuelta a bordo de Antonelli, clasificación de 2026 (https://www.youtube.com/watch?v=h42iD4tm4OA), 290 fotogramas. No están en el repositorio. Cada uno se sitúa por las curvas: ±10 m.

- **Confirma casi todo lo de la foto antigua**: los muros, de Tabac a la Piscina incluidos, y la mayoría de los pianos.
- **Pianos quitados**: el del Casino y los dos de la derecha en la segunda parte de la Piscina, donde hay barrera.
- **Pianos nuevos o más largos**: Mirabeau alto (1146–1202 m), la derecha antes de la horquilla (1206–1258 m), la bajada tras el túnel (2004–2108 m) y la izquierda de la segunda parte de la Piscina.
- **Muros lisos forrados de publicidad** (`adWalls`). En la realidad alternan con guardarraíl de tres bandas.
- **Dos pórticos** más: 67 m, en voladizo sobre la calle de boxes, y 590 m.
- **El túnel**, con las paredes amarillas de sus luces (`tunnel.color`).
- **La entrada a boxes coincide**: el carril sale a la derecha tras la Rascasse y pasa por dentro de Noghes, como en el vídeo, unos 10–20 m más tarde.
- **La meta real está unos 60 m antes** que la del juego, según el cronómetro. Era un error: está unos 25 m después. Corregido el 31-12-2026, ver «La meta».

## Antes y después

| Tramo | Metros | Ancho (m) | Pianos | Escapatorias | Defensas |
|---|---|---|---|---|---|
| 01 · Recta de meta y Santa Devota | 0–402 | 7,4–11,2 | 2 | 2 | 8 |
| 02 · Subida de Beau Rivage | 402–702 | 8,2–9,7 | 0 | 0 | 2 |
| 03 · Massenet y Casino | 702–1002 | 8,3–11,1 | 1 | 2 | 5 |
| 04 · Mirabeau alto | 1002–1158 | 7,3–9,0 | 1 | 0 | 2 |
| 05 · La horquilla | 1158–1404 | 7,4–10,0 | 6 | 0 | 5 |
| 06 · Mirabeau bajo y Portier | 1404–1560 | 8,2–10,6 | 2 | 1 | 4 |
| 07 · El túnel | 1560–1950 | 10,4–11,9 | 0 | 0 | 2 |
| 08 · Chicane del puerto | 1950–2262 | 8,0–11,9 | 2 | 2 | 6 |
| 09 · Tabac | 2262–2535 | 8,4–9,6 | 0 | 0 | 2 |
| 10 · La Piscina | 2535–2790 | 8,5–13,7 | 3 | 2 | 8 |
| 11 · La Rascasse y Antony Noghes | 2790–3120 | 7,9–12,6 | 1 | 0 | 6 |
| 12 · Recta de meta y calle de boxes | 3120–3330 | 9,3–11,3 | 0 | 0 | 2 |

- **Precisión**: los bordes se leyeron a mano. Contra el canto del asfalto, medido aparte, quedan a 0,6 m de media en la foto de carrera y 0,5 m en la aérea (290–860 m), y a 0,3 m en Tabac.
- **La tabla de `medidas` no vale aquí** (da 1,45 m): busca líneas blancas de circuito y en estas calles hay carriles y pasos de cebra.
- **No hay grava.** Las escapatorias son de asfalto: Santa Devota, Casino, Portier, la chicane del puerto y la Piscina.

## La horquilla

Los dos brazos pasan a 14 m uno de otro con varios metros de desnivel, y la malla de alturas va en celdas de 12 m. El terreno de un brazo levantaba el otro: la calzada se desviaba **hasta 4,3 m** de su cota. La opción `escalones` de los perfiles afina la malla solo donde pasa eso, y el desvío baja a 0,12 m. El relieve no se ha tocado. Solo la lleva Mónaco.

## El túnel

- **Dentro es estimado**: ninguna foto ve la pista. Los bordes unen las dos bocas, con unos 10,4 m de ancho.
- **Las bocas** están en 1546 y 1915 m, y no en 1560 y 1900. Corregido para todos los jugadores.
- Con la reconstrucción, las paredes y el techo se abren hasta dejar al menos 75 cm detrás de la línea. Ninguna pieza pisa la calzada.
- A la salida (1990–2003 m), un jardín en alto tapa el carril derecho: el borde va recto por debajo, estimado.

## Muros

- **Van a unos 0,7 m de la línea** en casi toda la vuelta, y a 1 m a la salida de Massenet (836–866 m), donde los coches los rozaban. En la foto están pegados a ella, así que la línea dibujada cae al pie del muro real.
- **Ninguno pisa la calzada ni el carril de boxes.** En las pruebas, el paso más justo es de 1,13 m del centro del coche al muro, en 863 m.
- El tipo de cada barrera (rígida o acolchada) es estimado.

## La calle de boxes

Actualizada en diciembre de 2026 con polilínea real (`public/assets/env-tracks/monaco.json`, `useOsmPit: true`, `pitBoxVisual: [3140, 85]`, `pitLimites: [30, 20]`) manteniendo los boxes invertidos.

- **Entrada y salida**: la entrada sale a la derecha tras la Rascasse por detrás de la isla de Antony Noghès (`monaco-11/4` recortada hasta `s <= 2988 m`) y la salida se incorpora en Sainte-Dévote (`s = 254 m`, con `monaco-01/3` recortada hasta `s <= 201 m`).
- **Muro interior de Noghes**: restaurado en `monaco-11/6` (`s = 3033–3114 m`, 7,83 m de margen mínimo respecto al carril). En el motor 3D (`src/ui/map3d.ts`), los muros de `T.pitInv` con `hasRealPit` omiten sus tramos ocultos con `sec.salta` y `lejos()` adapta su umbral a la anchura real estrecha de Mónaco.
- **Comprobado**: `npm run circuito -- validar monaco` (12 tramos, 0 incidencias) y `carrera-boxes.mjs` con `muros: 0` en carrera y clasificación.

## Pasarelas y gradas

Lo ven todos los jugadores.

| Metro | En la foto | Ahora |
|---|---|---|
| 1051, 2661, 2915 y 3000 | Pasarelas | Puestas |
| 1441 | Viaducto | Puesto como un pórtico |
| 67 y 590 | Pasarela y pórtico | Puestos con el vídeo |
| 274, 3088 y 3229 | Pasarelas en la foto antigua. No se ven en el vídeo | **Sin poner** |

- Las cinco se dibujan con y sin la reconstrucción.
- **Gradas movidas / quitadas**: la de Santa Devota acaba en 234 m, porque pisaba la escapatoria; la de 2820–2975 m, a la derecha, pasa a 2788–2895 m, a la izquierda; y se ha quitado la grada principal inexistente de la izquierda de la recta (`s0: -110, s1: 60`).
- **Sin tocar**: la grande de Tabac (2415–2550 m), que no cabe junto al carril de boxes y no se dibuja.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 12 tramos, 0 incidencias |
| 12 carreras completas, semillas 1–11 y 42 | 0 contactos con muros |
| Con parada doble y bandera roja, semillas 3, 7 y 42 | 0 contactos con muros |
| Clasificación, semilla 42 | 0 contactos con muros |
| Choques entre coches | Los mismos sin la reconstrucción (semillas 2, 7 y 42: 10, 9 y 0) |
| Objetos sobre la pista | 0 |
| Objetos sobre escapatorias | 1 punto: una defensa que roza su propia escapatoria, en 2745 m |
| Control de los 31 circuitos | Ningún fallo nuevo |
| Triángulos | 899 000, menos que Montreal (1 256 000) y que Spa (1 454 000), que ya está activado. Medido con calidad de escritorio |

Se han mirado todas las curvas desde arriba y a bordo, el túnel por dentro, la calle de boxes entera y la vista general.

## Estimado

- El interior del túnel y el borde derecho de 1990 a 2003 m.
- **La derecha de la recta de meta** (3110–40 m) y de 2220 a 2400 m, bajo los árboles. En la recta se deduce de los cajones de la parrilla.
- La izquierda de 1940 a 2010 m y de 2950 a 2985 m, y la derecha de 1000 a 1040 m, en sombra de edificios.
- Los pianos de la primera chicane de la Piscina: su forma sale de la foto antigua, y su sitio, de la calle actual.
- El fondo de las escapatorias de Casino y Santa Devota.

## El puerto

`scripts/puerto.ts` escribe la clave `puerto` de `public/assets/env-tracks/monaco.json`: la orilla, los pantalanes, la piscina y la planta del hotel de la horquilla de OpenStreetMap, y 478 barcos en las filas de amarre leídas sobre la foto. Los barcos son de relleno: su número y eslora se parecen a los de la foto, pero no son los de un día concreto. `src/ui/map3d/puerto.ts` lo dibuja y quita las casas del muelle. Si se regenera ese archivo con `entorno.py`, hay que volver a pasar `puerto.ts`.

La tribuna de Tabac son dos gradas rectas de 42 y 48 m: la grande de la realidad no cabe junto a boxes. Su sitio es estimado.

## El hotel de la horquilla

El Fairmont (antes Loews) está al fondo de la horquilla y encima del túnel. Su planta es la de OpenStreetMap (relación 2093796), en `puerto.hotel` de `env-tracks/monaco.json`, y lo dibuja `Obra.hotel` en `src/ui/map3d/frentes.ts`: bajo acristalado, cuatro plantas de terrazas y ático, contadas sobre las fotos. Donde pasa la pista no baja del techo del túnel. No lleva su nombre ni sus logotipos, y no están los dos patios interiores.

## Los frentes de edificios

La ladera sube 30 m en 20 m de ancho entre el puerto y la avenida de Ostende, y la rejilla del terreno la dibujaba como un talud gris. La clave `frentes` de `data/visuales/monaco.json` pone delante lo que hay en la realidad, y `src/ui/map3d/frentes.ts` lo dibuja:

| Metros | Qué es | Estilo |
|---|---|---|
| 1200–1286, derecha | Jardín en la ladera del Casino, que tenía casas inventadas | `muro` y `jardin` |
| 1326–1404, izquierda | Muro de mampostería de la bajada del Loews | `muro` de 9 m |
| 1924–1966 | Muro junto a la salida del túnel | `muro` de 7 m, estimado |
| 1968–2036 | Edificio crema tras el túnel | `crema`, estimado |
| 2042–2141 | Quai Kennedy: mármol gris, terrazas y miradores turquesa | `marmol` |
| 2142–2201 | Le Portobello: columnas y balaustradas | `columnas` |
| 2202–2228 | Le Castellara: balcones corridos | `corrido` |
| 2231–2274 | Fachada blanca y azul | `cristal` |
| 2276–2404 | Muro y vegetación hasta Tabac | `muro` de 6 m, estimado |

El sitio sale de las plantas de OpenStreetMap, y el aspecto, de fotos recientes de Wikimedia Commons («Circuit de Monaco - Chicane du port», «Épingle du Loews Fairmont»), que no se guardan en el proyecto. Las alturas están contadas a ojo sobre ellas. Quai Kennedy y Le Portobello comparten una fachada recta (`recto`), por detrás de la escapatoria de la chicane. Delante de los edificios, el relieve de los tramos sigue a la altura de la calle hasta 22 m del eje: antes la escapatoria trepaba por la ladera.

## Sin comprobar

- No hay ninguna foto con el circuito montado posterior a 2014. El vídeo de 2026 confirma los muros y pianos a ojo, no al centímetro.
- Peraltes: el modelo de 1 m del IGN no sirve para medirlos (24-12-2026). Los muros, los edificios y el túnel se meten en los cortes: salen 19° en 2000 m y 11° en 415 m, y el residuo p90 es de 18 cm, frente a 1 cm en Montreal. Además, el motor no admite peraltes con `escalones`.
- No se ha medido en un móvil. Pesa 1,14 M de triángulos como mucho.

## Adelantamientos, recalibrados el 1-1-2027

**Cambia los resultados.** Desde ese día, el que va a doblar a otro espera detrás a que se aparte. En Mónaco eso junta más a los coches y subía los adelantamientos de 16,7 a 22,5 por carrera. `adelantamientos.umbral` pasa de 0,65 a 1,6 y salen 11,9 (± 1,1) en 72 carreras en seco. La calibración busca 11 (el objetivo, 8,8, por 1,25).
