# Reconstrucción de Yeda

Vuelta completa en 16 tramos sobre una foto de satélite. El eje y el relieve no cambian. **La meta y la salida sí, desde el 31-12-2026, y con ellas los resultados.** Los jugadores los ven desde el 23-12-2026 (`ACTIVADOS`). Con «Circuitos detallados» apagado, solo cambian las pasarelas y dos gradas, de `data/visuales/jeddah.json`.

![Curvas 1 y 2, curva 4, cremas de 1390 m, rosas de 1640 m, curva 13, 3090 m, curva 22 y curva 27, antes y ahora](visuales/yeda/antes-despues.webp)

![Vista general, las dos pasarelas, la recta norte, 4240 m, el paseo marítimo, y la entrada y la salida de boxes](visuales/yeda/curvas.webp)

![A bordo, de noche](visuales/yeda/a-bordo.webp)

## Meta y salida, dos líneas (31-12-2026)

**Cambia los resultados de Yeda.** La línea del juego no era ni la meta ni la salida. La meta está 72 m antes, y ahora el metro 0 es ese. La salida está 178 m después de la línea de antes: a 250 m de la meta. El eje, los garajes, la calle de boxes, los muros y las gradas siguen en el mismo sitio.

**Los metros del resto de este documento son los de antes.** Para pasarlos a los de ahora, súmales 72 (y réstales 6182 si se pasan de la vuelta). El tramo 15 se ha partido por la meta: lo que queda después de ella es `jeddah-00`, de 72 m.

![Arriba, la salida; abajo, la meta. Antes y ahora, desde el mismo punto](visuales/yeda/meta.webp)

| Prueba | Meta, desde la línea de antes | Salida |
|---|---|---|
| Raya de lado a lado, foto del 25-01-2026 | −71 m (6112) | 177 m, con la primera casilla justo detrás |
| Telemetría de clasificación, 2025 y 2024 (`medir-meta.py`) | −70 y −72 m (± 7), con el retraso estimado | |
| Primer coche parado en la parrilla, 2025 y 2024 | | 180 y 181 m |
| Separación publicada en 2024 ([F1Technical](https://www.f1technical.net/news/24434)) | | A 250 m de la meta |
| Distancia oficial: 50 × 6,174 − 308,450 km | | A 250 m (± 25) |

- **Se ha movido 71,99 m**: son 24 pasos exactos del eje. La meta queda a 1 m de la raya, y la salida, también.
- **La pole para de 5 m por delante a 1 m por detrás de la línea** en otros circuitos (GUIA.md): 180 y 181 m casan con 178.
- **Sin comprobar**: la visa de la FIA. Los 250 m salen de un artículo y de la distancia oficial, y no hay foto con el gran premio montado.

| | Antes | Ahora |
|---|---|---|
| Eje, muestra a muestra | | 5 mm de lado y 7 cm a lo largo como mucho |
| Bordes con tramos / ancho de la simulación / alturas | | 0,13 / 0 / 0,006 m como mucho |
| Agarre de referencia y curvas | 2,788 y 13 | Iguales |
| Pole simulada, mediana de 24 semillas en seco (objetivo: 89,65 s) | 88,849 s | 88,860 s |
| La misma, media | 88,875 s (± 0,05) | 88,872 s (± 0,04) |
| Adelantamientos por carrera, 288 carreras (semillas 301–588) | 31,0 (± 0,8) | 28,1 (± 0,9) |
| `calibra.ts --carreras=18` con el umbral más bajo que prueba, 1,15 (el del circuito es 1,78; busca 45) | 47,1 | 45,1 |
| Boxes: entrada antes de la meta / salida | 360 / 260 m | 288 / 332 m |
| Contactos con muros en 3D: 9 carreras con doble parada y roja, 7 clasificaciones y una carrera sin tramos | 0 | 0 |

- **Los adelantamientos bajan 3 por carrera, y no es azar.** Los minisectores se cuentan desde la meta: al moverla, la detección del modo adelantamiento se desplaza 78 m y la segunda zona de DRS pasa de la recta de antes de la curva 13 a la de antes de la 4. No se tocan ni `poleAjuste` ni el umbral. **Corregido después** con `rejilla`: los minisectores se cuentan desde la meta antigua, y las zonas y la detección vuelven a su sitio.
- **`suavizado` en `data/circuitos/jeddah.json`**: el eje se guardaba con 151 puntos y ahora con 2061. Con puntos tan juntos el motor suaviza más la curvatura: el agarre bajaba a 2,49 y los adelantamientos, a 21. Con `suavizado` a 12 m la física es la de antes. Lo escribe `trasladar-meta.ts`, que ahora se para si la física cambia.
- **Los 22 coches salen entre las dos líneas**, de 238 a 70 m. Nadie cruza la meta al arrancar.
- **Las partidas a medias se conservan** (`src/sim/origen.ts`), con referencia de la meta o sin ella. Se prueba con 16 instantáneas reales de `main`. Los que están en la parrilla pasan a su casilla de ahora, 178 m más adelante.
- **Los cuatro `wallMargins` de #504** (−0,7 m) se han renumerado una sola vez.
- **En clasificación hay coches que saltan** unos 20 m al salir del garaje, al dibujarse. Ya pasaba: 17 saltos en 7 sesiones antes y 24 ahora. No se ha tocado.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=jeddah&metro=1422` (con `&original`, la versión anterior) o `/?tramos=jeddah` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar jeddah` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite WorldView-3 del 25 de enero de 2026, de 0,31 m y 8,5 m de error declarado. Es la misma toma en los 249 puntos consultados: 83 cortes de la vuelta, en el eje y a 60 m a cada lado.
- **Edición fijada**: la del archivo del 17 de diciembre de 2026 (`fuentes.json`). Sus teselas son idénticas a las que sirve hoy Esri en los 77 sitios comparados.
- **Trazado**: el eje del juego casa con la foto en toda la vuelta, así que es la variante actual.
- **Montaje**: faltaban meses para la carrera. Están los muros, los pianos y la pintura. Hay barreras rojas atravesadas en los accesos y ninguna grada provisional.
- **Licencia**: la de Esri no permite redistribuir la imagen. No se guarda en el repositorio.

## El eje no se ha tocado

| | Antes del encaje | Guardado |
|---|---|---|
| Desviación media del centro | 1,05 m | 1,04 m |
| Percentil 95 | 2,8 m | 3,0 m |
| Máximo | 4,8 m (4320 m) | 4,3 m (5522 m) |
| Más de 3 m | 4,4 % de la vuelta | **4,9 % de la vuelta** |

No llega al 10 % acordado, así que **los resultados de Yeda son los mismos** y no se ha recalibrado. Había un encaje con menos error medio (0,92 m), pero dejaba el eje a 0,3 m de la línea en 4320 m. El guardado lo deja a 1,5 m. El ancho real medio es de 11,2 m y el del juego, de 10,0 m.

`examinar` se pasó antes de anotar. Solo pidió los puentes de 2120 y 3455 m.

## Qué cambió con el vídeo (24-12-2026)

Vuelta a bordo de Verstappen, clasificación de **2025** (https://www.youtube.com/watch?v=yArPBLg2ZKI), 256 fotogramas. No están en el repositorio. Cada uno se sitúa por los pianos y las curvas: ±15 m. La foto aérea es posterior (enero de 2026), así que en la pintura manda la foto.

- **Confirma los muros y los pianos** de toda la vuelta: su sitio, su lado y, a ojo, su distancia.
- **Muros lisos forrados de publicidad** (`adWalls`).
- **Cuatro pórticos finos** de los que se veían en la foto: 3325, 3922, 4687 y 5738 m.
- **La entrada a boxes** se dibuja en su sitio (abajo).
- **Colores**: en 2025 las escapatorias llevaban dibujos y logotipos sobre los mismos fondos de color, y varios tonos eran otros.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–363 | 2,11 → 0,65 | 13,6–14,5 | 0 | 3 | 3 |
| 02 · Curvas 1 a 3 | 363–825 | 1,90 → 0,72 | 10,7–14,4 | 4 | 14 | 12 |
| 03 · Curva 4 | 825–1185 | 1,12 → 0,47 | 9,8–11,4 | 3 | 10 | 4 |
| 04 · Curvas 5 a 7 | 1185–1635 | 1,39 → 0,54 | 9,7–11,8 | 6 | 11 | 6 |
| 05 · Curvas 8 a 12 | 1635–2061 | 1,14 → 0,42 | 10,4–11,6 | 3 | 10 | 6 |
| 06 · Curva 13, principio | 2061–2526 | 1,25 → 0,52 | 10,1–12,1 | 2 | 13 | 4 |
| 07 · Curva 13, salida, y recta norte | 2526–2901 | 1,33 → 0,37 | 10,8–12,4 | 2 | 10 | 2 |
| 08 · Curvas 14 a 17 | 2901–3255 | 0,96 → 0,43 | 10,0–12,1 | 3 | 14 | 7 |
| 09 · Curvas 18 y 19 | 3255–3717 | 0,91 → 0,36 | 9,8–11,5 | 3 | 9 | 3 |
| 10 · Curvas 20 y 21 | 3717–4164 | 1,33 → 0,56 | 9,9–11,3 | 2 | 6 | 2 |
| 11 · Curvas 22 a 24 | 4164–4533 | 1,68 → 0,78 | 10,0–12,4 | 4 | 8 | 4 |
| 12 · Curva 25 y paseo marítimo | 4533–4947 | 0,88 → 0,51 | 10,0–11,4 | 3 | 7 | 2 |
| 13 · Curva 26 | 4947–5355 | 0,89 → 0,73 | 9,1–10,8 | 3 | 8 | 2 |
| 14 · Curva 27 | 5355–5772 | 1,56 → 0,63 | 10,0–17,2 | 3 | 8 | 4 |
| 15 · Entrada a boxes y recta de meta | 5772–6183 | 1,46 → 0,72 | 9,7–13,7 | 0 | 6 | 1 |
| **Vuelta** | 0–6183 | **1,31 → 0,56** | | 41 | 137 | 62 |

- **Qué se toma como borde**: el canto interior de la línea blanca. Donde no hay línea y el piano la tapa, el canto interior de los bloques.
- **Los 0,56 m no son el error del borde**: la herramienta mide al centro de lo claro, que con pianos o muros pegados queda por fuera. Los bordes se han repasado enteros sobre la foto enderezada.
- El tramo 14 lleva `anchoMax` de 19 m: la última horquilla mide 17,2 m.
- **Los números de las curvas** son seguros en la 1, la 13, la 22 y la 27. En los demás tramos son aproximados.

## Superficies y defensas

- **Pintura**: nueve colores planos, sin los dibujos. Iván los dio por buenos el 31-12-2026. En la foto hay palmeras, camellos, coches y olas.
- **Defensas**: 12,3 km de línea, de los que 1,3 km son de bloques acolchados. Van de 0,9 a 1,6 m de la línea en casi toda la vuelta. El punto más próximo está a 0,73 m, en 2307 m.
- **Viales de servicio**: quedan fuera, detrás del muro. Solo son escapatoria las cuñas de asfalto que en la foto están por dentro del muro, como las de 2002, 2249, 3431 o 5338 m.
- **Ida y vuelta**: ningún muro ni escapatoria de una pisa la otra.

## Boxes

- **Lo real**: el carril se separa entre 5825 y 5900 m, rodea por fuera una isla pintada que llega a 20 m del eje, y pasa a unos 14 m frente a los garajes, de unos 6095 a 210 m. Sale en paralelo, da un rodeo de hasta 33 m por dentro de la primera curva y se une a la pista entre 478 y 505 m.
- **En el juego**: la entrada está en 5822 m, la salida en 260 m y los garajes, desde el 31-12-2026, van donde el edificio real (abajo). Desde el 24-12-2026 el carril dibujado sale en 5822 m (`pitEntryLead` de 50 a 0), como el real, y no en 5772. Se junta antes que el real, hacia 325 m: con el carril paralelo a la pista, a 14,5 m, no cabe por dentro de la primera curva, que tiene 20 m de radio.
- **Garajes, en su sitio desde el 31-12-2026 (cambia los resultados)**. En metros de ahora, van de 6181 a 281 m, lo que mide el tejado del edificio en la foto del 25-01-2026. Antes, de 5962 a 222: empezaban 219 m antes. La pasarela que cruza el edificio (140–164 m en la foto) no se dibuja, y el juego reparte los 11 equipos por toda la fila. La fila dibujada ya no se separa de la de la simulación (`pitBoxVisual`, quitado).

| Garajes | Antes | Ahora |
|---|---|---|
| Pole simulada, mediana de 6 semillas (real: 89,65 s) | 89,02 s | 88,99 s |
| Adelantamientos por carrera, 96 carreras (semillas 101–196) | 29,9 | 30,2 |
| Tiempo perdido por parada, con 2,4 s parado | 20,5 s | 20,5 s |
| De la entrada al cajón, primer y último equipo | 4,7 y 20,4 s | 9,3 y 20,8 s |
| Velocidad delante de los garajes en la simulación (límite: 80 km/h) | 92 km/h | 80 km/h |
| Espera por el compañero y por el tráfico, media por parada | 0,07 y 0,13 s | 0,10 y 0,17 s |
| Tres carreras en 3D con parada doble y bandera roja, una sin la reconstrucción | 0 contactos con muros | 69 paradas, 0 contactos con muros |

- **`desplazamientoBoxes` de 2,9**: con la reconstrucción, el carril va a 14,5 m del eje, como el real. Con los 10,8 m de siempre pisaba la calzada medida entre 100 y 330 m.
- **Barreras añadidas**: en `jeddah-15` se añade la valla exterior izquierda de la entrada (5785–5935 m). El muro de hormigón que separa la salida de la pista lo dibuja el motor en `addPitWall()` para `T.pitInterior`, en lugar de ir en el tramo `jeddah-01`. La isla pintada se corta donde empieza el carril.

## Puentes y gradas

Lo ven todos los jugadores.

| Metro | En la foto | Ahora |
|---|---|---|
| 1236 | Pasarela que cruza la ida y la vuelta (3561 m) | Puesta de una pieza, de 114 m. Sustituye al puente de 3455 m, que no cabía |
| 1955 | Otra pasarela sobre la ida y la vuelta (2833 m) | Puesta de una pieza, de 118 m. Sustituye al de 2120 m, que no cabía y no existe |
| 5315 | Pórtico | El que estaba en 5190 m |
| 603–637 y 4130–4164 | Un edificio sobre las dos calzadas | **Sin poner** |
| 4380–4418 | Otro edificio, que tapa también la salida de boxes en 316–335 m | **Sin poner** |
| 5849 y 5973 | Dos viaductos sobre la pista y la entrada a boxes | Puestos el 24-12-2026. Acaban en voladizo por boxes y antes de las casas del juego |
| 3325, 3922, 4687 y 5738 | Pórticos finos | Puestos el 24-12-2026 |
| 210 | Pórtico fino | Es el de los semáforos: desde el 1-1-2027 se dibuja ahí (abajo) |

- Los tres se dibujan con y sin la reconstrucción, y sus pilares quedan fuera de la pista y de la calle de boxes. El sitio de los pilares es el de los extremos en la foto. El apoyo intermedio de las pasarelas no se dibuja.
- **Gradas**: la de 400–530 m pisaba la escapatoria de la primera curva y pasa a 262–388 m, donde está la real. La de 5490–5640 m pisaba la de la última horquilla y pasa a 5585–5735 m. Este último sitio es estimado.

### Los edificios y el pórtico, revisados el 1-1-2027

Los metros de este apartado son los de ahora.

- **Los dos edificios son de verdad** y la pista pasa por debajo: uno cruza las dos calzadas en 675–709 y 4202–4236 m, y el otro, una en 4452–4490 m y la salida de boxes en 388–407 m. **El juego no dibuja nada ahí**, ni con la reconstrucción ni sin ella. Siguen sin poner.
- **El pórtico de 282 m es el único que hay en la parrilla** y, por su sitio, se toma como el de los semáforos (desde arriba no se puede asegurar). El juego ponía el suyo en 256 m y, con la reconstrucción, medía 37 m y pasaba por encima de toda la calle de boxes. Ahora va en 282 m, apoyado en el muro de boxes, a 9,3 m del eje, y a 11,5 m por el otro lado (`porticoSalida` en `data/visuales/jeddah.json`). Sin la reconstrucción cambia de metro y mantiene sus apoyos, a 7,5 m. Es solo decorado.

## Cambios en el motor

Solo actúan en circuitos reconstruidos.

- **Edificios de calle**: van detrás de la defensa medida y nunca sobre una escapatoria. Mónaco quitaba los que invadían. Ahora se retiran hasta donde quepan, así que **Mónaco reconstruido, que sigue oculto, tiene más casas**.
- **Puestos del muro de boxes**: se separan de la calzada medida mientras quepan antes del carril.
- **Firme entre la pista y los boxes**: en el desierto ya no se dibuja encima de la pintura medida.
- **`colores.py`** admite `hueco` y `estrecho`, para muros pegados a la línea.
- **`porticoSalida`** (`s`, `right`, `left`) coloca el pórtico de los semáforos donde está en la foto. Los apoyos medidos solo se usan en el circuito reconstruido. Los circuitos que no lo declaran no cambian.

## Noche

Comparado con `?tramos=ninguno` a las 21 h: la pista, los pianos, la pintura y las defensas se ven iluminados. En tres puntos iguales, el asfalto sale algo más oscuro y menos azul que el normal (hasta 18 niveles de 255).

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 15 tramos, 0 incidencias |
| Carrera con parada doble y bandera roja, semillas 42 y 7 | 54 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Libres 1, semilla 42 | 104 salidas de garaje, 0 contactos con muros |
| Saltos de coches, semillas 42 y 7 | 3 y 2. Sin la reconstrucción, 3 y 3 |
| Choques entre coches, semillas 42 y 7 | 1 y 6. Sin la reconstrucción, 1 y 6 |
| Objetos en la pista o ante la primera defensa | 0 |
| Objetos sobre escapatorias o pianos | Tres puestos del muro de boxes sobre el firme de al lado, y carteles de frenada colgados de la valla |
| Control de los 31 circuitos | Sin fallos nuevos |
| Triángulos de los tramos | 886 000. Austin, 828 000; Miami, 750 000 |

Se han mirado las escapatorias y curvas desde arriba, las principales a bordo de día y de noche, la calle de boxes entera y la vista general.

## Estimado

- **Los bordes bajo edificios, pasarelas y viaductos**, unidos con una curva entre lo que se ve a cada lado: 601–648, 1230–1244, 1948–1964, 2826–2842, 3548–3568, 4128–4166, 4374–4418, 5838–5862 y 5962–5984 m. Son 0,23 km, el 4 % de la vuelta.
- **Un 5 % de las defensas (0,6 km)**: bajo esos mismos edificios, y en los accesos abiertos, donde se ha cerrado con un muro recto. Por la izquierda, 718–760, 4016–4055, 4765–4797 y 4855–4905 m. Por la derecha, 640–645 y 6058–6135 m.
- La sombra de una torre tapa 1790–1930 m. Los bordes se leyeron aclarando la foto.
- El tipo de cada barrera, por su aspecto desde arriba.

## Sin comprobar

- Las gradas y los muros provisionales de la carrera, y cualquier cambio posterior al 25 de enero de 2026.
- Alturas de muros y pianos. Los pianos son blancos con huecos oscuros en la foto, y el juego los pone verdes y blancos.
- El peralte de la curva 13, que ya estaba declarado. Sin LIDAR abierto no se puede medir.
- Rendimiento en un móvil. Pesa 1,25 M de triángulos como mucho; antes, 1,61 M.

## Guardar desde el editor (31-12-2026)

El editor no dejaba guardar porque los cuatro `wallMargins` (-1,2 a -1,3 m) daban error «sobre la pista». Ahora los cuatro `wallMargins` (-1,2 a -1,3 m) pasan a -0,7 m.

- El editor estima el hueco con el ancho medio. El 3D usa el ancho local y 0,08 medias anchuras menos, así que estos márgenes siguen pidiendo la defensa sobre el asfalto y el 3D la deja a 0,42 m del piano, igual que antes.
- Comprobado: con y sin reconstrucción, carrera con semilla 42, dobles paradas y bandera roja idéntica a la de los datos anteriores y sin contactos con muros. Sin medir en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,78 a 1,21. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 45 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 42,2 (± 3,1) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
