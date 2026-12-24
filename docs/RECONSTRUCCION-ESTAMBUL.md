# Reconstrucción de Estambul

Vuelta completa en 13 tramos sobre satélite, sin peraltes. El 23-12-2026 se corrigió además el eje de la simulación (ver «Eje corregido»). **Los metros de vuelta de este informe son los del eje anterior**, hasta 7 m distintos de los actuales. Los tramos se ven en la carrera al añadir `?tramos=estambul`. Sin ese parámetro solo cambian los puentes, de `data/visuales/estambul.json`.

![Curvas 1, 8, 9 y 12, antes y ahora](visuales/estambul/antes-despues.webp)

![Curvas 2, 3, 6, 7, final de la 8, 11 y 14, y vista de conjunto](visuales/estambul/curvas.webp)

![A bordo: curvas 1, 3 y 7, tres puntos de la 8, y curvas 9 y 11](visuales/estambul/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=estambul&metro=2460` (con `&original`, la versión anterior) o `/?tramos=estambul` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar estambul` las descarga.

## Fuentes

- **Foto**: Esri World Imagery, satélite de 0,34 m y 8,5 m de error declarado, que el encaje corrige en su mayor parte. Son dos tomas: 4 de abril y 10 de junio de 2025.
- **Costura**: es una línea horizontal de la foto, comprobada con `identify` en 393 puntos hasta 150 m del eje. La toma de abril queda al norte. Cruza el eje en 1106 y 3834 m. En las escapatorias se desplaza: de 1100 a 1115 m en la curva 3 y de 3814 a 3859 m en la curva 11, entre 60 m a cada lado.
- **Las dos tomas casan**: las líneas, los pianos y las vallas que cruzan la costura saltan menos de 0,4 m (de 0,02 a 0,35 m en las cuatro líneas medidas).
- **Oficiales** (22-12-2026). No se ha podido usar ninguna:
  - **Catastro (TKGM)**: su visor de parcelas pide las ortofotos, sin clave y hasta el zoom 21, a `ortofotoapi{0-3}.tkgm.gov.tr/api/tms/1.0.0/TKGM:ortofoto_3857`. El servidor corta la conexión desde la nube. El WMS antiguo (`cbsservis.tkgm.gov.tr`) también. No se conocen ni la fecha ni la resolución de esa foto.
  - **Servicio cartográfico (HGM, `atlas.harita.gov.tr`)**: responde, pero la ortofoto va con clave y registro. El WMS sin clave que aún cita su página da error 404.
  - **Ayuntamiento (`sehirharitasi.ibb.gov.tr`)**: corta la conexión.
  - Se pueden probar desde un navegador en España: si el catastro sirve teselas, basta con añadirlo a `fuentes.json`.
- **Variante**: el eje sigue la de Gran Premio en toda la vuelta. El enlace corto sale de la pista en 1746–1795 m, antes de la curva 7, y vuelve en 3463–3490 m, tras la 10. Se dibuja como asfalto hasta la valla que lo cierra, y no como escapatoria.
- **Reforma para 2027**: la foto es anterior. La prensa anuncia un paddock ampliado, dirección de carrera, accesos, gradas y zona de invitados de la curva 8 renovados, y el mismo trazado. No se ha dibujado nada de eso.

## Encaje

| | Antes | Ajuste por la media | Guardado |
|---|---|---|---|
| Calzada que falta a un lado del eje (hasta 6 m), en el peor punto | 9,3 m | 6,6 m | 4,4 m |
| Desviación media del centro | 3,5 m | 2,1 m | 2,4 m |
| Desviación máxima del centro | 10,3 m | 7,5 m | 5,4 m |
| Distancia menor del eje a una línea | 3,3 m por fuera | 0,6 m por fuera | 1,6 m por dentro |

- Las tres columnas se miden con los bordes definitivos. Se ha guardado el que reduce el peor punto (3660 m, recta hacia la curva 11), que es también el único que deja el eje siempre dentro de la pista.
- `lineas.py encaje` descarta los cortes con el eje pegado a una línea, que aquí eran los peores (2800–3230 m, a la salida de la curva 8). Por eso el ajuste final se hizo con los 1783 cortes, con su misma función.
- **Lo que queda es la forma del eje, no la foto**: el centro real está unos 4,5 m a la izquierda en la recta de meta y en la recta trasera, unos 5 m a la derecha entre 3500 y 3750 m, y unos 4,5 m a la izquierda entre 2950 y 3350 m. No hay ningún salto en la costura. No se ha cambiado el eje.
- **Boxes**: donde la salida se une a la pista (310–330 m), el borde pasa de la línea interior a la exterior en unos 20 m. La línea interior, que en la foto acaba en 394 m, está pintada sobre la calzada.

## Eje corregido

El eje venía de un trazado de 84 puntos. `scripts/reconstruccion/recentrar.ts` lo llevó al centro de las líneas medidas y recolocó tramos, decorado y anotaciones. Afecta a todos los jugadores.

| | Antes | Ahora |
|---|---|---|
| Distancia del eje al centro de la calzada, mediana | 2,28 m | 0,02 m |
| Percentil 95 / máximo | 4,81 / 5,37 m | 0,45 / 1,07 m |
| Longitud de la vuelta | 5348 m | 5350 m |
| Ancho medio de la pista | 13 m, fijo | 14,6 m, medido por tramos |
| Velocidad mínima en la curva 8 (cuatro vértices) | 145, 165, 158 y 182 km/h | 190, 187, 176 y 200 km/h |
| Pole simulada, media de 8 fines de semana (real, estimada: 85,11 s) | 84,53 s | 85,13 s |
| Adelantamientos por carrera sin la primera vuelta, 40 carreras | 73,9 | 69,5 |

- Entre la entrada y la salida de boxes, el ancho de la simulación se limita al de la recta: la calzada pintada incluye ahí las bocas del carril.
- El umbral de adelantamientos no se ha tocado: la diferencia es menor que la que hay entre tandas de 10 carreras (de 60 a 77).
- El carril de boxes se dibuja más largo, más cerca del real: empieza 25 m antes (`pitEntryLead`) y acaba 35 m después (`pitExitExtend` 110, `pitRampOut` 100). La simulación usa la misma entrada y salida.
- En 12 carreras del juego normal, los saltos de los coches en boxes bajan de 151 a 53 y los choques de 43 a 34. El contacto con el muro que salió en una de ellas era un fallo del dibujo, ya corregido.
- Una carrera guardada a medias con el eje anterior se carga y termina con el nuevo.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Curva 1 | 0–357 | 2,17 → 0,36 | 14,9–22,7 | 4 | 19 | 5 |
| 02 · Curva 2 | 357–840 | 1,23 → 0,22 | 13,7–17,6 | 3 | 20 | 10 |
| 03 · Curvas 3 y 4 | 840–1200 | 1,66 → 0,23 | 12,9–21,3 | 4 | 17 | 9 |
| 04 · Curvas 5 y 6 | 1200–1647 | 2,83 → 0,58 | 12,6–14,3 | 6 | 17 | 11 |
| 05 · Curva 7 | 1647–2118 | 1,33 → 0,41 | 13,5–18,9 | 3 | 9 | 6 |
| 06 · Entrada de la curva 8 | 2118–2457 | 1,58 → 0,31 | 13,7–14,6 | 5 | 10 | 7 |
| 07 · Curva 8 | 2457–2880 | 1,92 → 0,24 | 13,1–14,4 | 5 | 13 | 8 |
| 08 · Curva 9 | 2880–3336 | 2,33 → 0,34 | 12,9–27,9 | 4 | 14 | 11 |
| 09 · Curva 10 | 3336–3702 | 1,52 → 0,50 | 12,8–16,5 | 4 | 10 | 7 |
| 10 · Curva 11 | 3702–4116 | 1,56 → 0,29 | 13,8–23,0 | 3 | 11 | 5 |
| 11 · Recta trasera | 4116–4527 | 1,47 → 0,14 | 13,6–14,7 | 2 | 10 | 5 |
| 12 · Curvas 12, 13 y 14 | 4527–4974 | 1,27 → 0,25 | 13,6–18,7 | 6 | 16 | 12 |
| 13 · Recta de meta | 4974–5349 | 2,34 → 0,12 | 14,8–15,5 | 2 | 3 | 5 |
| **Vuelta** | 0–5349 | **1,70 → 0,29** | | 51 | 169 | 101 |

- **Error de borde**: distancia lateral media a 495 marcas claras de la foto. Mediana final, 0,18 m; solo 4 quedan a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.
- **Anchura**: de 13 a 15 m en casi toda la vuelta. En las horquillas crece porque se mide sobre la normal del eje: 28 m en la curva 9, 23 en la 11 y 22 en la 1.
- Los bordes se detectaron con `bordes.py` y `lineas.py`. Se corrigieron a mano en 14 zonas y después se ajustaron a la línea en todos los cortes.
- Las defensas y los pianos se leyeron a mano. Las superficies salen por color con `colores.py`, con prototipos de las dos tomas. Los huecos de `cierres.py` que quedan son tres recodos de menos de 500 m².
- El borrador no se usó.

## Curva 8

- **Vértices**: los pianos interiores están en 2300–2327, 2396–2432, 2485–2530 y 2671–2728 m, uno por vértice.
- **Pianos exteriores**: 2336–2390, 2440–2489, 2545–2644 y 2762–2940 m, de 1,2 a 1,5 m de ancho.
- **Anchura**: de 13,1 a 14,6 m.
- **Escapatoria**: toda de asfalto, de unos 40 m hasta los neumáticos, con una franja pintada de 4 a 8 m junto a la pista: verde azulada gastada, turquesa y verde claro según la zona.

## Superficies

- **No hay grava en ninguna curva**. Todas las escapatorias son de asfalto claro, con marcas de neumáticos. El juego normal pone grava en las curvas 1, 4, 7, 8, 9 y 12: sobra en las seis. No se ha tocado, porque el cambio sería para todos los jugadores.
- **Hierba**: verde en abril y seca en junio. Se separa bien del asfalto en las dos tomas y no se nota la costura. Va en la capa `fondo`.
- **Pintura**: franjas turquesa y verdes en las curvas 1 a 11, azul en la 12, una zona verde oscuro en la 1, otra azul grisácea en la 9 y la punta roja de la entrada de boxes. Son colores planos, sin los rótulos.
- **Retoques a mano**: las sombras de la tribuna principal y de las pasarelas, y las franjas estrechas de las curvas 4, 5, 6, 7, 10 y 12, que el color dejaba a trozos.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. No se ha tocado el carril del juego.

- **Entrada**: por la izquierda, entre las curvas 13 y 14. Hay un rayado de 4798 a 4812 m y una línea cruza pista y carril en 4829 m. Ahí empieza la punta pintada, que acaba en 4867 m, delante de una barrera de neumáticos.
- **Separación**: una valla sigue a la barrera desde unos 4930 m, junto a una franja de hierba.
- **Muro**: de unos 5060 a unos 180 m, a unos 2 m por fuera de la línea izquierda, con 1,5 a 2 m de ancho.
- **Línea de límite de entrada**: 5142 m. **De salida**: 165 m.
- **Carril rápido**: entre 16,5 y 21,5 m a la izquierda del eje. La zona de trabajo, de hormigón, llega hasta 28,5 m, donde está la fachada.
- **Garajes**: el edificio va de unos 5120 a 157 m, con una torre cubierta en cada extremo (hasta 5155 y desde 121 m). Los cajones no se distinguen.
- **Salida**: el carril rodea por dentro la curva 1, tras una isla con neumáticos que acaba en 295 m. Toca la pista en 308 m y sigue junto a ella hasta 394 m.
- **En el juego**: la entrada está en 4949 m, la salida en 260 m y los garajes de 5045 a 165 m. No hay carril de OpenStreetMap: el juego dibuja uno paralelo a la recta.
- **Meta**: hay una línea fina en 3 m, que cierra la parrilla, y otra gruesa en 5142 m. No se ha comprobado cuál es la de meta.

El muro de boxes no se ha calcado, porque el motor ya dibuja el suyo. **Tampoco la isla de la salida** (205–296 m): el carril del juego la cruza y los coches la tocaban en las 44 paradas de la prueba.

## Puentes y gradas

Los puentes los ven todos los jugadores.

En la foto se ven diez. Se han puesto nueve, en su metro real, y sustituyen a los de 1640, 3000 y 4020 m, que no existen.

| Metro en la foto | Qué es | ¿Puesto? |
|---|---|---|
| 25 | Pórtico | No: zona de boxes. El juego ya dibuja ahí el del semáforo |
| 397 | Pasarela peatonal | Sí, con los pilares medidos |
| 645 | Pórtico | Sí |
| 1477 | Pórtico | Sí |
| 2297 | Pasarela peatonal | Sí, con los pilares medidos |
| 2976 | Pórtico | Sí |
| 3690 | Pórtico | Sí |
| 3859 | Pasarela peatonal | Sí, con los pilares medidos |
| 4088 | Pórtico | Sí |
| 4459 | Pórtico | Sí |

- Los nueve se dibujan con y sin la reconstrucción.
- **Pilares**: las tres pasarelas llevan los pilares medidos en la foto y cruzan de talud a talud, la de 397 m con 16° de giro. Con la reconstrucción, el de 2976 m lleva uno solo y acaba en voladizo, como en la foto.
- Las posiciones son las de la estructura. Las sombras caen hasta 10 m más lejos, y de ahí salen los 18, 402, 639 y 1488 m de la primera lectura.

**Gradas**: vistas en planta, coinciden en sitio la principal y las de fuera de las curvas 1, 6, 8, 9, 10, 12 y 14. No se han movido. Diferencias:

- La de fuera de la curva 4, al este, está puesta desde el 24-12-2026 (`straightStands`).
- La del interior de la curva 11 (hacia 3930 m), donde en la foto hay una pista de arena, está quitada (`noStandZones`).
- En la foto solo tiene techo la principal. En el juego llevan techo casi todas.
- La cubierta principal está partida en la foto, con un hueco de 134 a 156 m. En el juego es continua.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos, 0 incidencias |
| Carreras completas, semillas 42 y 7 | 85 paradas, 0 contactos con muros, 0 posiciones fuera de la calzada |
| Con parada doble y bandera roja, semillas 42 y 7 | 83 paradas, 0 contactos con muros, 0 posiciones fuera |
| Fallos con y sin la reconstrucción (`--sin-tramos`) | Los mismos y en los mismos sitios: 155 saltos y 15 choques entre coches |
| Defensas en el carril de boxes (`carril-boxes.mjs`) | No se aplica: Estambul no tiene carril de OpenStreetMap |
| Objetos en pista o escapatorias | 0 avisos |
| Objetos delante de la primera defensa | 5: una pantalla (4946 m), dos postes (1170 y 4811 m) y dos puntos de la tribuna principal (5183 y 5333 m) |

Se han mirado todas las curvas en planta y las principales en vista aérea y a bordo.

## Fallos del motor, sin tocar

- Corregidos después: el carril de boxes que tapaba la pista, la fila derecha de la parrilla sobre la hierba y la mayoría de los saltos al volver de la parada.
- **Choques entre coches en boxes y en la curva 13**: hasta 6 por carrera, también sin ella.

## Estimado

- **La valla de la recta de meta entre 5090 y 5349 m, y de 0 a 210 m**, bajo la sombra de la tribuna. Se ve a trozos y se ha unido en línea recta.
- El tipo de cada barrera, por su aspecto desde arriba.
- Que toda la escapatoria clara sea asfalto: lo indican el color y las marcas de neumáticos, sin otra fuente que lo confirme.
- Los tonos de la pintura, que se aclaran con la luz del juego, y los contornos de las zonas de las curvas 1 y 9.
- Las alfombras publicitarias de las curvas 3, 5 y 7 salen como manchas de asfalto oscuro.

## Sin comprobar

- **Peraltes**: sin hacer. No se encontró un modelo de alturas abierto de 1 m o mejor. Hay uno de Airbus, de pago, y los de la ciudad no se publican. No se han estimado.
- **Los cambios posteriores a junio de 2025**, incluida la reforma para 2027.
- La exactitud absoluta: sin una segunda foto no se puede separar del todo el error del eje del error de Esri.
- Las alturas y formas de los pianos y las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
