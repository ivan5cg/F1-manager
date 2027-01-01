# Reconstrucción de Mugello

Vuelta completa de 5250 m en 13 tramos sobre ortofoto, con los peraltes y el desnivel medidos. El eje no cambia. **El ancho y la entrada a boxes de la simulación, sí** (31-12-2026, abajo). Los tramos se ven en la carrera al añadir `?tramos=mugello`. **Sin ese parámetro sí cambia el dibujo para todos los jugadores**: el relieve (`data/circuitos/mugello.json`), los peraltes y los puentes (`data/visuales/mugello.json`).

![Antes y después](visuales/mugello/antes-despues.webp)

![Foto y juego](visuales/mugello/curvas.webp)

![A bordo](visuales/mugello/a-bordo.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=mugello&metro=720` (con `&original`, la versión anterior) o `/?tramos=mugello` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar mugello` las descarga.

## Fuentes

- **Medidas**: ortofoto de la Regione Toscana, 2024/2025, de 0,2 m por píxel, CC BY 4.0. El WMS escribe una marca en el borde de cada imagen; `fuentes.json` pide 40 píxeles de más y los recorta (`"margen"`).
- **Contraste**: Esri World Imagery, satélite del 18 de octubre de 2025, de 0,5 m.
- **Alturas**: LIDAR de 1 m de la Regione Toscana, vuelo «Mugello - Sieve» de 2006-2007, CC BY 4.0. Casado con la foto: el mejor desplazamiento es de 1 m y apenas mejora (1,51 frente a 1,53 cm de residuo).
- La licencia está en `data/circuitos/LICENCIA-TOSCANA.txt`.
- La georreferencia, que solo usan el editor y la reconstrucción, se ajustó en `datosCircuitosEditor.ts`.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–480 | 1,48 → 0,08 | 11,1–15,0 | 2 | 51 | 4 |
| 02 · San Donato (1) | 480–879 | 1,19 → 0,41 | 10,7–15,2 | 2 | 87 | 7 |
| 03 · Luco (2) y Poggio Secco (3) | 879–1329 | 1,01 → 0,58 | 9,4–10,8 | 5 | 18 | 10 |
| 04 · Materassi (4) y Borgo San Lorenzo (5) | 1329–1791 | 1,36 → 0,42 | 9,4–10,6 | 4 | 18 | 8 |
| 05 · Casanova (6) y Savelli (7) | 1791–2259 | 1,43 → 0,25 | 9,5–10,2 | 4 | 10 | 6 |
| 06 · Arrabbiata 1 (8) | 2259–2571 | 1,33 → 0,36 | 9,4–10,1 | 3 | 9 | 6 |
| 07 · Arrabbiata 2 (9) | 2571–2889 | 1,41 → 0,42 | 9,3–10,2 | 3 | 13 | 7 |
| 08 · Scarperia (10) y Palagio (11) | 2889–3369 | 1,34 → 0,25 | 9,0–10,2 | 4 | 17 | 9 |
| 09 · Correntaio (12) | 3369–3819 | 1,43 → 0,56 | 9,5–11,0 | 3 | 9 | 5 |
| 10 · Biondetti 1 y 2 (13 y 14) | 3819–4131 | 1,49 → 0,20 | 9,1–10,1 | 5 | 9 | 7 |
| 11 · Bajada a Bucine | 4131–4350 | 1,50 → 0,12 | 9,7–10,4 | 1 | 3 | 4 |
| 12 · Bucine (15) | 4350–4779 | 0,70 → 0,39 | 10,2–11,4 | 3 | 8 | 5 |
| 13 · Salida de Bucine | 4779–5250 | 0,53 → 0,10 | 10,3–14,3 | 1 | 21 | 5 |
| **Vuelta** | 0–5250 | **1,25 → 0,31** | | 40 | 273 | 83 |

El error de borde es la distancia lateral media a 592 marcas claras de la foto. Mediana final, 0,13 m; 27 marcas quedan a más de 1,5 m. Mide ajuste interno, no exactitud contra el circuito real.

## Eje y anchura

- El eje se aparta del centro real 0,48 m de mediana, 1,44 m en el percentil 95 y 2,19 m como mucho (metro 384). No pasa de 3 m en ningún sitio, así que **no se ha tocado** y no hay que recalibrar.
- El ancho de la simulación y de las vistas aéreas sale de los bordes medidos (`recentrar.ts mugello --solo-ancho`): 10,8 m de media, 10,0 de mediana y de 9,1 a 15,2. Antes, 13 m fijos.

## Relieve y peraltes

Entre el punto más bajo y el más alto hay 42,8 m. El relieve anterior se apartaba del suelo medido 1,2 m de mediana y 5,6 m como mucho (metro 2061). `relieve-eje.ts --aplicar` lo sustituye. Los 13 tramos llevan `relieveSuave`: sin él, el terreno salía escalonado y con sombras. `control.mjs mugello` pasa sin fallos.

| Curva | Metros | Peralte |
|---|---|---|
| San Donato (1) | 641–867 | 3,7° |
| Arrabbiata 1 (8) | 2252–2624 | 4,9° |
| Arrabbiata 2 (9) | 2575–2801 | 4,2° |
| Correntaio (12) | 3481–3805 | 4,6° |
| Bucine (15) | 4355–4749 | 5,0° |

Se aplicaron con `--minimo 2`. El error frente a lo medido baja de 1,53° de media (5,75° como mucho) a 0,70° (2,61°).

## Superficies

Las camas de grava, el asfalto de las escapatorias y la pintura lisa están **calcados a mano** sobre la foto, como curvas suaves. La clasificación por color de `colores.py` los dejaba dentados y partidos, así que aquí solo se usa para recortarlos contra la calzada y las defensas. El resultado está en `colores-mugello.json` (capas `"forzadas"` y `"parches"`), que basta para regenerarlos.

- **Grava**: camas enteras, con sus puntas y su orilla de hierba.
- **Asfalto**: las escapatorias de Luco, Arrabbiata 1 y la salida de boxes, las franjas oscuras junto a la pista y los caminos de servicio que cruzan las escapatorias, con sus dos líneas blancas.
- **Pintura lisa**: las franjas rojas y verdes junto a los pianos y, en Correntaio, las dos franjas verdes con el carril de asfalto en medio.

Los 13 tramos pesan 418 KB.

## Pintura

- **Flechas de la recta**: rojo, blanco y verde, de 99 a 315 m (hacia delante) y de 4844 a 4922 m (hacia atrás), calcadas a mano sobre la foto.
- **Bandas tricolores de las salidas**: su anchura se ha leído de la foto metro a metro y se ha suavizado, con un color por franja. Izquierda: 674–691, 741–804, 1016–1152, 1546–1608, 1621–1645, 1947–2048, 2390–2521, 2637–2661, 2702–2731 y 3033–3114 m. Derecha: 967–1042, 1508–1572, 3143–3221 y 4430–4684 m.
- **Rótulos** «MugelloCircuit» (San Donato) y «Arrabbiata», dibujados con trazos.
- **Piano amarillo y negro** por dentro de San Donato (672–798 m), pintado plano.
- `colores.py` admite dos claves nuevas: `"parches"`, pintura a mano que no pasa por el tamaño mínimo, y `"coloresBloques"`.

## Puentes y gradas

Lo de los puentes lo ven todos los jugadores.

- Los tres puentes anteriores (1325, 2880 y 4230 m) no existen en la foto. Se han sustituido por los dos que se ven: la pasarela de la tribuna a boxes (47 m) y el pórtico de 230 m, con los pilares medidos. En el juego normal el motor añade además uno automático, porque hay menos de tres declarados.
- Las gradas vienen de OpenStreetMap y no se han tocado. En cinco de las siete la foto muestra una estructura. La «Tribuna Ducati» (3650 m, izquierda) y la «Tribuna Centrale» (5123 m, izquierda) caen sobre plataformas preparadas, sin grada montada en la fecha de la foto.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. Desde el 31-12-2026, el carril del juego sigue este trazado (`pit` en `public/assets/env-tracks/mugello.json`, leído a mano sobre la foto enderezada, ±1 m).

- **Entrada**: se separa por la derecha hacia 4845 m.
- **Muro**: por la derecha, de 4990 a 100 m, a 12–13,5 m del eje. El carril va de 14 a 24 m y los garajes empiezan a 27 m.
- **Salida**: se une a la pista entre 520 y 570 m.
- **En el juego, la entrada**: la simulación entra en 4840 m, en la línea transversal pintada (antes, 4869). El carril va por el asfalto real y ya no cruza las flechas de 4860–4900 m.
- **En el juego, la salida** (1-1-2027): la simulación sale en 541 m, en la línea transversal donde acaba la real (antes, 260). Desde 330 m el carril va pegado a la pista, a unos 6,3 m del eje, por la franja que se ve en la foto, y se incorpora en los últimos 40.
- **Garajes** (1-1-2027): van de 5046 a 38 m, lo que mide el edificio en la foto (antes, de 5125 a 210). El tramo de 5240 a 38 está bajo una carpa: se ha contado como garajes, sin confirmar. Había que moverlos para la salida nueva: con los de antes, el coche dibujado volvía a la pista 2,5 s tarde (el test admite 2,2; ahora, 0,9).
- **Límite de velocidad** (solo dibujo, `pitLimites`): empieza en la línea real, 4961 m, y acaba en 62 m, no en 98. Hasta la línea real no da tiempo con los 22 s de pérdida del circuito.
- **Bandera roja**: la fila para en 60 m, al final de los garajes (`boxes.fila`).
- **Muro de 105 a 235 m, repuesto** (1-1-2027). Se había quitado (`sinDefensas`) porque los garajes del juego llegaban hasta ahí.

**Cambia los resultados.** No se ha tocado ningún ajuste:

| Medida | Antes | Ahora |
|---|---|---|
| Pole, 6 semillas, frente al objetivo de 77,17 s | −0,40 s | −0,43 s |
| Adelantamientos por carrera, 20 carreras (objetivo, 26; sin calibrar) | 49,1 | 45,6 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 18,9 s | 18,9 s |
| Choques entre coches dibujados, 8 carreras (contactos con muros) | 21 (0) | 25 (0) |

**Cambio del 1-1-2027. Cambia los resultados.** No se ha tocado ningún ajuste:

| Medida | Antes | Ahora |
|---|---|---|
| Pole, mediana de 6 semillas (objetivo, 77,17 s) | 76,74 s | 76,60 s |
| Adelantamientos por carrera (se buscan 32,5) | 34,4 ± 3,0 | 31,1 ± 2,4 |
| Tiempo perdido por parada, sin el servicio (mediana, 5 carreras) | 19,0 s | 19,0 s |
| Choques dibujados, 8 carreras con parada doble y bandera roja (contactos con muros) | 13 (0) | 16 (0) |

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 13 tramos · 0 incidencias |
| Carrera completa con paradas (semilla 42) | 49 paradas, 0 contactos con defensas, ningún coche fuera de la calzada |
| Objetos en pista o escapatorias | 0 de 2193 |
| Objetos delante de la primera defensa | un árbol (1287 m), dos pantallas (3638 y 3653 m), un poste (4811 m), una torre de televisión (1752 m) y un pilar de cada puente |

Los de la última fila están en huecos de la defensa por donde pasan los comisarios, por dentro de Correntaio o junto a la salida de boxes, donde se ha quitado el muro. Ninguno está en una escapatoria.

El aviso de la costura de 4779 m (`defensas a 35,11 29,09`) son dos barreras distintas, una de espaldas a la otra.

Se han mirado todas las curvas en planta frente a la foto y las principales a bordo.

## Fallos del motor, sin tocar

- **Saltos**: con los tramos, dos coches dan un salto de unos 6 m (4813 y 4534 m), más una frenada, un derrape y tres «movido» más que sin ellos, con la misma semilla.
- **Cartel PIT EXIT** (239 m): arreglado el 31-12-2026. Ya no invade la calle; queda detrás del guardarraíl exterior y se lee a través de la reja.
- **Choques en boxes**: 8, los mismos que sin los tramos.

## Fallos de herramientas, corregidos

- `alturas.py` y `peraltes.py` leen las mallas ASCII en ZIP de la Toscana (`"zip"` en `fuentes.json`).
- `foto.py` admite `"margen"`.

## Estimado

- El borde derecho de 525 a 570 m, suavizado a mano donde se une la salida de boxes.
- Los bordes fijados con guías interpoladas, donde el detector de anchura fallaba: 1185–1200 m (derecha), 1380–1404 m (izquierda) y 1710–1782, 1872–1908 y 2520–2550 m (derecha).
- Los contornos de gravas, asfalto y franjas pintadas, calcados a ojo, con un margen de 1 m más o menos. Bajo la sombra de los árboles (Materassi) y junto a los muros, algo más.
- Las rodadas y las marcas del rastrillo en la grava no se dibujan.
- El tipo de cada barrera (neumáticos, acolchada o guardarraíl), por su aspecto desde arriba, los cierres donde no se ve barrera y los tonos de la pintura.
- La anchura de las bandas tricolores, con un margen de unos 0,5 m, y la forma de las letras de los rótulos.

## Sin comprobar

- **Cambios posteriores a la foto.** El satélite de octubre de 2025 es de 0,5 m y no permite ver detalles.
- **El láser es de 2006-2007.** Un reasfaltado posterior cambiaría los peraltes.
- Alturas y formas de los pianos y de las defensas.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.

## Adelantamientos, calibrados el 1-1-2027

**Cambia los resultados.** `adelantamientos.umbral` pasa de 1,75 a 2,36. Lo que se dice más arriba de que no están calibrados es anterior. La calibración busca 32,5 por carrera (el objetivo del circuito por 1,25, sin contar la primera vuelta) y salen 34,4 (± 3,0) en 72 carreras en seco desde la semilla 501, que no se usaron para elegir el valor.
