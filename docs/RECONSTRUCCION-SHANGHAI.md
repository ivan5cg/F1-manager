# Reconstrucción de Shanghái

Vuelta completa en 13 tramos sobre satélite, sin peraltes. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=shanghai`. Sin ese parámetro solo cambian los pórticos y los árboles, de `data/visuales/shanghai.json`.

![Curvas 1, 6, 8, 13 y 14, antes y ahora](visuales/shanghai/antes-despues.webp)

![Curvas 2, 3, 6, 7, 8, 9, 11 y 13, y las dos bocas de boxes](visuales/shanghai/curvas.webp)

![A bordo: curvas 1, 2, 6, 7, 8, 9, 11, 13 y 14, última curva, parrilla y salida de boxes](visuales/shanghai/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=shanghai&metro=4800` (con `&original`, la versión anterior) o `/?tramos=shanghai` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar shanghai` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite del 2 de mayo de 2025 (Vantor, Vivid Advanced), de 0,34 m y 8,5 m de error declarado. Es la misma toma en toda la vuelta. Se usa bajo las condiciones de Esri, que no permiten redistribuirla: no se guarda en el repositorio.
- **Fotos chinas** (23-12-2026). Ninguna mejora a la de Esri:
  - **Tencent**: responde sin clave hasta el zoom 18, con menos detalle, sin fecha y desplazada (sistema GCJ-02).
  - **AMap**: a zoom 18 responde a medias, corta algunas conexiones.
  - **Tianditu**, el servicio oficial: rechaza las peticiones sin clave (error 418). Las webs de Shanghái (`shanghai.tianditu.gov.cn`, `shanghai-map.net`) solo devuelven una página que carga el visor. No se ha seguido buscando.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. Se dibujan como asfalto los enlaces (hacia 1040, 1290–1640, 2130–2190, 2560–2700 y 5310 m) y la pista vieja que corre en paralelo por dentro. La franja gris entre las dos rectas va como hormigón claro.
- **Obras**: la foto es posterior al asfalto de 2024 y anterior a la tribuna E nueva y al piano salchicha rebajado de la curva 3, de 2026. No se ha encontrado nada anunciado en la pista para 2027. No se ha dibujado nada que no esté en la foto.

## Encaje

| | Antes | Ajuste por la media | Guardado |
|---|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 7,6 m | 2,8 m | 2,4 m |
| Desviación media del centro | 2,2 m | 0,9 m | 1,0 m |
| Desviación máxima del centro | 11,3 m | 5,1 m | 5,5 m |
| Distancia menor del eje a una línea | 1,6 m por fuera | 3,3 m por dentro | 3,6 m por dentro |

- Las tres columnas usan los 1815 cortes, con los bordes revisados. Se ha guardado el ajuste del peor punto.
- **Lo que queda es la forma del eje.** Se aparta más de 3 m del centro en el 3,4 % de la vuelta: 528–543, 912–918, 1542–1566, 2025–2037, 3177–3198, 3375–3408 y, sobre todo, a la salida de la horquilla (4821–4872 m, 4,6 m de media).
- **Corregido el 24-12-2026** con `recentrar.ts`: el eje queda a 0,02 m del centro de mediana (antes, 0,66) y a 1,3 m como máximo (antes, 5,5). La vuelta pasa de 5445 a 5434 m y el ancho medio del juego, de 13,0 a 14,2 m. **Cambia los resultados de Shanghái.** `poleAjuste` pasa de 0,606 a 0,48. Los adelantamientos no cambian (87,0 por carrera, antes 85,6, en 18 carreras) y el umbral no se ha tocado. Los metros de vuelta de este documento son los de antes: cambian hasta 11 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–426 | 0,61 → 0,08 | 14,7–14,8 | 1 | 2 | 2 |
| 02 · Curvas 1 y 2 | 426–849 | 1,62 → 0,37 | 13,7–15,0 | 2 | 13 | 10 |
| 03 · Curvas 3 y 4 | 849–1254 | 1,06 → 0,24 | 13,4–14,5 | 4 | 23 | 14 |
| 04 · Curvas 5 y 6 | 1254–1644 | 1,86 → 0,24 | 13,5–14,5 | 4 | 100 | 7 |
| 05 · Salida de la 6 y entrada de la 7 | 1644–2037 | 1,07 → 0,27 | 13,5–14,4 | 3 | 30 | 8 |
| 06 · Curvas 7 y 8 | 2037–2499 | 1,20 → 0,29 | 13,5–14,2 | 2 | 76 | 18 |
| 07 · Curvas 9 y 10 | 2499–2934 | 1,11 → 0,19 | 13,5–14,5 | 5 | 27 | 18 |
| 08 · Curvas 11 y 12 | 2934–3291 | 1,15 → 0,21 | 13,6–15,9 | 4 | 14 | 11 |
| 09 · Curva 13 | 3291–3762 | 0,92 → 0,41 | 13,8–15,4 | 3 | 20 | 10 |
| 10 · Recta trasera, principio | 3762–4176 | 0,61 → 0,05 | 14,6–14,7 | 0 | 8 | 5 |
| 11 · Recta trasera, centro | 4176–4605 | 0,92 → 0,05 | 14,5–14,7 | 0 | 5 | 7 |
| 12 · Curvas 14 y 15 | 4605–5022 | 1,12 → 0,17 | 14,5–19,5 | 4 | 15 | 8 |
| 13 · Curva 16 y recta de meta | 5022–5445 | 0,90 → 0,18 | 12,0–14,9 | 3 | 15 | 12 |
| **Vuelta** | 0–5445 | **1,10 → 0,22** | | 35 | 348 | 130 |

- **Error de borde**: distancia lateral media a 1045 marcas claras de la foto. Mediana final, 0,08 m; ninguna queda a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.
- **Superficies** cuenta también cada bloque de los pianos de los enlaces, que se dibujan como pintura.
- **Bordes**: salen de `bordes.py`, corregidos en la horquilla y entre 1419 y 1530 m (donde hay varias líneas seguidas) y afinados después corte a corte. En los pianos se llevan al canto interior de los bloques.
- **La horquilla** (4785–4830 m): el eje gira más cerrado que la línea de dentro, y en metro y lateral no se puede describir la punta. Se ha calcado en planta. Para eso `capas.py` admite `bordesXY`, `colores.py` admite `bordes`, y `anchura.ts` mide ahí a la línea más próxima. El `anchoMax` de ese tramo es 40 m para tolerar esos cortes; la calzada real llega a 19,5 m.
- **Defensas** calcadas a mano. Las seis zonas que lista `cierres.py` se han mirado: son recodos detrás de una valla, no huecos.
- El borrador no se usó. Shanghái se ha añadido después a sus muestras: medido en Portimão, el efecto es casi neutro. El acierto con la grava sube del 87 al 90 % y encuentra algo menos (del 91 al 90 %); encuentra más pavimento (del 83 al 87 %) y los pianos bajan del 89 al 88 %, con el mismo acierto (98 %). La recta de meta de Portimão empeora de 0,61 a 0,58.

## Superficies

- **Escapatorias de asfalto**: oscuras, casi como la pista. Se separan por la línea blanca y están en las curvas 1 a 3, 6, 7, 8, 9, 11, 13 y 14.
- **Grava**, comparada con las ocho zonas del juego normal, que no se han tocado:

| Zona del juego | En la foto |
|---|---|
| 1530–1690 m, izquierda | Existe, más larga: 1458–1782 m |
| 1930–2200 m, derecha | Existe, pero a más de 37 m del eje: junto a la pista hay asfalto. Sigue hasta 2355 m |
| 2270–2440 m, izquierda | Existe, más larga: 2205–2721 m |
| 2510–2730 m, derecha | Existe a trozos, y sigue hasta 2847 m |
| 3100–3195 m, derecha | Existe, detrás del asfalto, a más de 20 m |
| 3220–3550 m, izquierda | Existe, más larga: 3225–3804 m |
| 4710–4900 m, izquierda | Solo de 4803 a 4881 m y al fondo, tras el asfalto |
| 5050–5130 m, derecha | **Sobra**: es hierba. La grava está en 5190–5444 m |

- **Faltan en el juego**: fuera de las curvas 1 a 3 (582–860 m, izquierda), a la salida de la 4 (900–1290 m, derecha), 1389–1464 m por la izquierda y dentro de la 6 (1521–1659 m).
- **Pintura**: turquesa y verde en las curvas 1, 6, 8, 9, 10, 13, 14 y 16, y el verde vivo de dentro de la 13. Son colores planos, sin rótulos. Las bandas de hormigón o rayadas de 703–824, 2265–2360 y 3138–3187 m van en un gris liso.
- **Hierba**: va en la capa `fondo`, con sus calvas marrones.

## El carril de boxes real

En metros de vuelta del juego. Los laterales son metros desde el eje, a la derecha. No se ha tocado el carril ni se ha calcado el muro.

- **Entrada**: una línea cruza la pista en 5131 m y desde ahí una discontinua separa el carril. En la última curva sigue de frente (5171 m) y rodea por detrás.
- **Línea de límite de entrada**: la más probable está en 5404 m, a 22 m del eje. Hay otra marca que cruza el carril en 5414 m.
- **Muro**: de unos 5420 a 337 m. La franja de hormigón está entre 8,5 y 12 m del eje.
- **Carril rápido**: de 12 a 15,5 m. Le sigue otro estrecho hasta 17 m, y la zona de trabajo hasta 27 m, donde está la fachada.
- **Garajes**: el edificio se ve de unos 30 a 340 m; el resto queda bajo la cubierta. Los cajones no se distinguen.
- **Línea de límite de salida**: 338 m.
- **Salida**: el carril se junta con el borde de la pista en 435–440 m, y su línea interior sigue pintada sobre la calzada hasta unos 470 m.
- **En el juego**: la polilínea real `env.pit` (22 puntos, de 5128 a 430 m), `FILA_GARAJES` movida a `[5425, 325]` (cambia resultados deterministas con la misma semilla) y `pitLimites: [21, 13]` (líneas FIA en 5404 m y 338 m). Todo el carril queda separado de las defensas medidas de `shanghai-13` y `shanghai-01` (0 contactos en carrera y clasificación).
- **Salida de la carrera**: la parrilla real acaba en una línea gruesa en 187 m, y hay un pórtico estrecho en 219 m, que será el del semáforo. Cuadra con la distancia oficial: 305,066 km son 56 vueltas de 5,451 km menos 190 m, los que separan la meta de la salida. El juego pone la parrilla antes de 0 m. No se ha tocado.

## Pórticos

Los ven todos los jugadores. En la foto hay **ocho**, no seis: también en 1162 y 4041 m. Todos salen de una torre a la izquierda y acaban en voladizo a la derecha. Sustituyen a los de 3920 m, que no existe, y 4480 m, que no se dibujaba.

| Metro | Torre, a la izquierda (m) | Extremo derecho, sin pilar (m) | Giro |
|---|---|---|---|
| 1165 | 16,6 | 10,4 | 2° |
| 1420 | 23,7 | 7,3 | 9° |
| 1777 | 22,9 | 8,6 | −6° |
| 2132 | 27,4 | 8,1 | 1° |
| 2903 | 28,6 | 7 | −4° |
| 4036 | 16,5 | 11 | −6° |
| 4464 | 21,7 | 9,3 | 1° |
| 5106 | 18 | 8,2 | −2° |

- Son las medidas de la foto, referidas al eje actual, que se centró después en la calzada: el largo de cada tablero es el mismo. El extremo derecho se alargó un tiempo porque el motor comprobaba contra la pista un extremo que no lleva pilar; ya no.
- Los ocho se dibujan con y sin la reconstrucción.
- Las dos alas del edificio principal que cruzan la recta (hacia 0 y 370 m) no son pórticos y no se han puesto.

## Gradas y árboles

**Gradas**: salvo la principal, no se han tocado. El juego declara solo la principal, y añade otras por su cuenta. En la foto:

- **Principal**: cubierta blanca, por la izquierda, entre las dos alas del edificio (de 5440 a 385 m). En el juego va de -10 a 330 m (`grandstands[0]`).
- **Curvas 1 a 3**: gradas descubiertas a la izquierda, de 430 a 750 m.
- **Curvas 11 a 13**: tribuna descubierta con dos bloques, por la izquierda, de 3200 a 3450 m. Se reformó para 2026.
- **Horquilla**: cubiertas blancas redondas, a la izquierda en las dos rectas (4490–4800 y 4880–5100 m).
- **El pabellón del Loto** se ha retirado del juego normal y de la reconstrucción. Su modelo invadía la escapatoria exterior de la curva 1.

**Árboles**: el juego los sembraba junto a la pista en casi toda la vuelta, donde en la foto solo hay césped. Se han añadido diez `noTreeZones`, que ven todos los jugadores. Se conservan donde sí los hay, junto a los lagos.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 89 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 95 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos en las cuatro carreras, con y sin la reconstrucción (`--sin-tramos`) | Saltos 19 y 16, frenadas 12 y 9, acelerones 31 y 26, giros 140 y 140, derrapes 221 y 218, choques 76 y 76 |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | No se aplica: no hay carril de OpenStreetMap |
| Objetos en pista o escapatorias, antes de mover el Loto | 12: diez eran del pabellón y dos, señales de frenada con un punto cada una |
| Objetos delante de la primera defensa | Tres postes nocturnos (918, 2601 y 3126 m) y la tribuna principal (5250 y 5301 m) |

Se han mirado todas las curvas en planta, las principales en aérea y a bordo, la parrilla y las dos bocas de boxes.

## Fallos del motor, sin tocar

- **Giros en seco en la horquilla**, hacia 4799 m, también sin la reconstrucción: el eje gira con unos 9 m de radio.
- **Choques entre coches con bandera roja**, en 314–351 m, iguales sin la reconstrucción.
- **La zona de boxes tapa la escapatoria real** de la última curva. Las superficies de esa parte no se dibujan más allá de 10,5 m del eje, para que no asomen trozos sueltos.

## Estimado

- **Los bordes bajo las dos alas del edificio** (5436–24 y 348–387 m): en línea recta entre lo que se ve a cada lado.
- La valla de la izquierda en la recta de meta y junto a las cubiertas redondas, que la tapan a trozos.
- El tipo de cada barrera, por su aspecto desde arriba.
- Que todo lo oscuro de fuera de la línea blanca sea asfalto, y el límite entre hierba seca y grava en las franjas junto a los pianos y los neumáticos.
- Los pianos de los enlaces y los tonos de la pintura, que se aclaran con la luz del juego.
- Cuál de las marcas del carril de boxes es cada línea de límite.

## Sin comprobar

- **Peraltes**: sin hacer. No se ha encontrado un modelo de alturas abierto de 1 m o mejor. No se han estimado, tampoco el de la 13.
- **Relieve**: el juego tiene 2,9 m de desnivel. No se ha contrastado.
- Los cambios posteriores a mayo de 2025, incluidos la tribuna E y el piano de la curva 3.
- La exactitud absoluta: sin una segunda foto fiable no se separa del todo el error del eje del error de Esri.
- Las alturas y formas de los pianos y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,33 a 2,7. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 60 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 62,2 (± 3,5) en 54 carreras en seco desde la semilla 401, que no se usaron para elegir el valor.
