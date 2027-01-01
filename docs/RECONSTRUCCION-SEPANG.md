# Reconstrucción de Sepang

Vuelta completa en 16 tramos sobre satélite, sin peraltes. **El eje se ha corregido y cambia los resultados de simulación de Sepang.** Los tramos se ven en la carrera al añadir `?tramos=sepang`; no está activado. Sin ese parámetro cambian, para todos, el eje y el ancho de la pista, las gradas, los pórticos y la cubierta hibisco.

![Curvas 1, 4, 9 y 15, sin los tramos y con ellos](visuales/sepang/antes-despues.webp)

![En aérea: curvas 1–2, 4, 7–8, 9–10, 11, 13–14 y 15, y la recta de meta](visuales/sepang/curvas.webp)

![A bordo: curvas 1, 4, 5, 7, 9, 11, 14 y 15, recta trasera y recta de meta](visuales/sepang/a-bordo.webp)

Las imágenes son solo del juego: la foto no se puede redistribuir. La comparación con ella se hace en local.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=sepang&metro=600` (con `&original`, sin los tramos) o `/?tramos=sepang` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar sepang` las descarga.

## Fuentes

- **Foto**: Esri World Imagery (Vantor, Vivid Advanced), con 8,5 m de error declarado. Casi toda la vuelta es la toma del 31 de julio de 2025, de 0,34 m; la zona norte es del 16 de mayo (0,46 m) y la sur, del 8 de agosto (0,31 m). El 30-12-2026 no se ha encontrado una posterior. Las condiciones de Esri no permiten redistribuirla: no se guarda en el repositorio.
- **Gran Premio de 2026** (2 a 4 de octubre): la foto es anterior a las obras de septiembre ([zakirin.my](https://zakirin.my/2026/09/12/sepang-international-circuit-upgrades-80-complete-ahead-of-formula-1-gulf-air-bahrain-grand-prix-in-october/): escapatorias y pantallas; lo publicado sobre el reasfaltado no coincide). La FIA movió un bolardo de la entrada de boxes, en la curva 15, antes de Libres 3 ([RacingNews365](https://racingnews365.com/fia-carry-out-significant-sepang-track-change-after-driver-concerns)). No se ha encontrado ningún cambio de trazado ni una lista publicada de pianos o gravas. No se ha dibujado nada que no esté en la foto.
- **Datos del circuito**: 5,543 km, 15 curvas y entre 16 y 22 m de ancho ([Wikipedia](https://en.wikipedia.org/wiki/Sepang_International_Circuit)).
- **Nombres de curvas**: 1 Pangkor Laut, 4 Langkawi, 5 y 6 Genting, 7 y 8 KLIA, 9 Berjaya Tioman y 14 Sunway Lagoon ([guía](https://sepangtravel.com/guides/sepang-track-guide/)).
- **Alturas**: no se ha encontrado un modelo abierto de 1 m para Malasia.

## Encaje y eje

El eje de TUMFTM no centraba con ningún encaje: se apartaba más de 3 m del centro de la calzada en el 28 % de la vuelta. Se ha recentrado con `recentrar.ts`, dos veces: la primera medida de los bordes se quedaba por dentro de las líneas blancas y dejaba la pista con 12–14 m donde tiene 16. El detector común presupone 12 m de ancho; los bordes se han vuelto a medir presuponiendo 16.

| Distancia del eje al centro de la calzada | Antes | Guardado |
|---|---|---|
| Mediana | 1,77 m | 0,02 m |
| Percentil 95 | 4,53 m | 0,44 m |
| Máxima | 8,99 m (3858 m) | 0,96 m (3177 m) |
| Más de 3 m, parte de la vuelta | 28 % | 0 % |

La columna «Antes» se midió con la primera detección de bordes.

| Efecto en el juego | Antes | Ahora |
|---|---|---|
| Longitud | 5538 m | 5532 m (oficial, 5543) |
| Ancho | unos 14,6 m | 16,0 m, como en la foto |
| Encaje (`GEOREF_BASE`) | 2,760877 · 101,737815 · giro −0,08 · escala 0,9955 | 2,7608824 · 101,7378051 · giro 0,22 · escala 1,0000 |
| `poleAjuste` | −0,111 | −0,21 (error mediano, −0,02 s; objetivo 95,13 s) |
| Adelantamientos por carrera (40 carreras, objetivo 45) | 75,8 | 70,6 |

- **Los adelantamientos no se han calibrado.** Con el primer recentrado eran 78,3.
- No han cambiado la meta, `FILA_GARAJES`, `boxes.entrada`, `pitLimites` ni `pitBoxRange`.
- Los metros de los datos visuales se han trasladado al eje nuevo. Los de este documento son los actuales.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–396 | 0,10 → 0,10 | 15,8–16,1 | 1 | 0 | 10 |
| 02 · Curvas 1 y 2 | 396–852 | 0,38 → 0,30 | 13,0–18,4 | 4 | 3 | 11 |
| 03 · Curva 3 | 852–1227 | 0,21 → 0,20 | 15,6–16,3 | 2 | 1 | 9 |
| 04 · Curva 4 | 1227–1773 | 0,27 → 0,22 | 15,1–17,0 | 4 | 3 | 10 |
| 05 · Curva 5 | 1773–2103 | 0,22 → 0,22 | 15,9–17,2 | 2 | 2 | 10 |
| 06 · Curva 6 | 2103–2442 | 0,21 → 0,20 | 15,8–16,5 | 2 | 3 | 6 |
| 07 · Curvas 7 y 8 | 2442–2820 | 0,24 → 0,24 | 15,3–16,1 | 5 | 5 | 13 |
| 08 · Recta hacia la curva 9 | 2820–3093 | 0,17 → 0,17 | 15,7–16,2 | 2 | 1 | 8 |
| 09 · Curvas 9 y 10 | 3093–3450 | 0,31 → 0,28 | 15,6–16,2 | 4 | 4 | 12 |
| 10 · Curva 11 | 3450–3741 | 0,20 → 0,18 | 15,5–16,0 | 4 | 1 | 4 |
| 11 · Curva 12 | 3741–3969 | 0,25 → 0,22 | 15,6–16,3 | 3 | 2 | 3 |
| 12 · Curvas 13 y 14 | 3969–4422 | 0,44 → 0,43 | 15,6–16,4 | 3 | 44 | 6 |
| 13 · Recta trasera, principio | 4422–4767 | 0,98 → 0,98 | 16,0–17,1 | 1 | 4 | 8 |
| 14 · Recta trasera, final | 4767–5046 | 0,62 → 0,62 | 16,3–17,1 | 1 | 0 | 2 |
| 15 · Curva 15 | 5046–5277 | 0,48 → 0,43 | 15,5–17,8 | 3 | 3 | 4 |
| 16 · Recta de meta, principio | 5277–5532 | 0,16 → 0,16 | 15,8–16,7 | 1 | 0 | 7 |
| **Vuelta** | 0–5532 | **0,31 → 0,29** | | | | |

- **Error de borde**: distancia lateral media a 859 marcas claras de la foto. Mediana final, 0,12 m; 15 quedan a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.
- **Superficies** cuenta contornos; en el tramo 12, también cada bloque del piano del enlace.

## Superficies

Todo el asfalto de escapatorias, la grava y la pintura están **calcados a mano como contornos** (`scripts/reconstruccion/colores-sepang.json`), sin clasificar por color. En esta foto el color dejaba bordes dentados, camas de grava en trozos y manchas de asfalto sueltas.

- **Escapatorias de asfalto**: curvas 1, 4, 6, 7–8, 9, 11, 12, 14 y 15.
- **Grava**: camas enteras, como en la foto.
- **Pintura**: la franja turquesa de la curva 1 y la verde de la 14.
- **Enlaces**: los de las curvas 9 y 14 (este, con su piano) y la salida de la 6.
- **No se dibujan** los viales de servicio de detrás de las defensas.

## El carril de boxes

Contrastado con la foto, sin tocarlo.

| | En la foto | En el juego |
|---|---|---|
| Entrada | La forma coincide | Se separa en 5112 m (simulación) y 5094 m (dibujo) |
| Muro | A la derecha de la recta de meta | El que dibuja el motor |
| Salida | El carril se junta hacia **545 m** | Hacia **691 m** en el dibujo |
| Línea de salida | Hacia 0–2 m | La meta del juego |
| Líneas de límite | No se han identificado con seguridad | 58 y 24 (`pitLimites`, sin cambiar) |

## Pórticos

Los ven todos los jugadores. Los dos anteriores, en 1356 y 4718 m, no están en la foto. Hay seis pórticos en ella: el de la salida (hacia 35 m), que ya cubre el semáforo del juego, y estos cinco:

| Metro | Extremo derecho (m) | Extremo izquierdo (m) | Voladizo |
|---|---|---|---|
| 1283 | 17 | 9 | Sí |
| 1728 | 14 | 9 | Sí |
| 2993 | 24,4 | 16,5 | No |
| 4390 | 14 | 17,8 | No |
| 4756 | 23 | 15 | No |

Los extremos izquierdos de 1283 y 1728 m se han alargado a 9 m desde los 5–6 m de la foto: ningún pilar puede pisar la pista. El apoyo izquierdo del de 4756 m queda bajo la cubierta de la tribuna.

## Gradas y árboles

Se declaran como `straightStands` y sustituyen a la única grada anterior y a las de OpenStreetMap (`ignoreOsmGradas`):

- **Tribuna central**, entre las dos rectas: tres bloques por la izquierda de cada una, de unos 5264 a 320 m y de 4460 a 5064 m.
- **Curva 1**: cuatro bloques, por la izquierda, hacia 626–808 m.
- **«Sepang Circuit»**: un bloque en 2516 m.
- **Curvas 9 y 10**: seis bloques, hacia 3333–3536 m.

Con `grandstands`, el motor quitaba los módulos de la tribuna central porque comprueba también la pista ensanchada de las vistas aéreas, y entre las dos rectas no hay sitio de sobra.

**Cubierta hibisco** (`src/ui/landmarks.ts`): caía en la plaza de la tribuna central, donde la foto no muestra nada, y desde la pista se veía como un muro liso. Queda solo en el fondo del paddock (`soloFondo`).

**Árboles**: no se han añadido `noTreeZones`. El juego siembra algunos sueltos en zonas donde la foto solo tiene hierba.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 16 tramos, 0 incidencias |
| Carrera con paradas (`comprobar`) | 49 paradas, 0 salidas de garaje, 0 contactos con muros. 3 choques entre coches en la entrada de boxes (5110–5232 m) |
| Con parada doble y bandera roja, con los tramos | 51 paradas; saltos 6, frenadas 6, acelerones 5, derrapes 6, choques 4, muros 0 |
| Lo mismo sin los tramos (`--sin-tramos`) | 51 paradas; saltos 5, frenadas 5, acelerones 5, derrapes 6, choques 4, muros 0 |
| Objetos en pista o escapatorias | 0 |
| `scripts/finde.ts sepang 42`, dos veces | Iguales |
| Gran premio jugado desde el menú (`probar-juego.mjs`), con y sin los tramos | 3 vueltas con una parada, 0 errores de página |
| `bash scripts/check.sh` | Pasa |
| `npm test` | 738 de 738 |

| Triángulos (calidad media, sobremesa) | Sin los tramos | Con ellos |
|---|---|---|
| A bordo | 813 000 | 381 000 |
| Televisión | 407 000 | 238 000 |
| Seguir | 795 000 | 543 000 |
| Piloto | 1 616 000 | 974 000 |
| Circuito | 2 083 000 | 1 029 000 |

Memoria de GPU: 413,1 → 413,6 MB, a 60 FPS.

Se han mirado los 16 tramos en planta, en aérea y a bordo.

## Fallos de herramientas y motor

- `bordes.py` presupone 12 m de ancho y en una pista de 16 se agarra a líneas interiores. Sin corregir.
- `recentrar.ts` añade su frase a `fuenteTrazado` cada vez que se ejecuta. Aquí se ha quitado la repetida.
- La comprobación de la pista ensanchada quita gradas y pórticos que caben. Sin corregir.
- La auditoría del entorno inventaba avisos y `bordes.py` no guardaba el encaje en Windows: corregido en un commit aparte.

## Estimado

- **Borde izquierdo de la recta trasera**, de unos 4461 a 5103 m: la cubierta de la tribuna lo tapa y está interpolado.
- Las defensas bajo esa cubierta o junto a ella.
- La distancia a la pista y el fondo de la tribuna central (±5 m), sacados de una foto oblicua, y la posición lateral de las demás gradas.
- Los apoyos de los pórticos.
- La zona de las curvas 13 y 14 bajo la sombra de una nube.
- El tipo de cada barrera, por su aspecto desde arriba.
- En algún contorno de grava contra hierba quedan rizos de pocos decímetros.

## Los pianos son turquesa y blancos (1-1-2027)

El juego los pintaba en rojo y blanco. En las fotos del gran premio de 2026 son **turquesa y blancos**: [galería del sábado](https://www.motorsport.com/f1/galleries/bahrain-gp-in-malaysia-saturday-in-photos/14269/) y [galería del domingo](https://www.motorsport.com/f1/galleries/bahrain-gp-in-malaysia-sunday-in-photos/14291/) de Motorsport.com (3 y 4 de octubre). Se ve en varias zonas de la pista y no aparece ningún piano rojo en las fotos miradas. No se guardan en el repositorio.

Se ha cambiado el rojo `#C61F24` por `#22AAB5` en `data/visuales/sepang.json`, así que lo ven todos los jugadores, con y sin los tramos. El tono es aproximado: sale entre el de la foto al sol y el de la foto nublada. No se dibuja el filete azul del borde. Los huecos oscuros del satélite serían el turquesa en la toma de 2025; no se ha comprobado.

## Sin comprobar

- **Peraltes**: sin hacer. No se han estimado.
- **Relieve**: el del juego no se ha contrastado.
- Los cambios posteriores a la foto, incluidas las obras de septiembre de 2026.
- La cubierta redonda del extremo de la tribuna, en la curva 15, no está modelada.
- La exactitud absoluta: sin una segunda foto no se separa el error del eje del error de Esri.
- Las alturas y formas de los pianos y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 0,93 a 1,7. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 56,25 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 56,7 (± 3,1) en 72 carreras en seco desde la semilla 501, que no se usaron para elegir el valor.
