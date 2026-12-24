# Reconstrucción de Suzuka

Vuelta completa en 14 tramos sobre ortofoto, con el paso superior a dos alturas. El eje y la simulación no cambian. Los jugadores los ven desde diciembre de 2026 (`ACTIVADOS`). Con «Circuitos detallados» apagado solo cambian los peraltes, las gradas de las eses y de Dunlop y los puentes de publicidad de `data/visuales/suzuka.json`.

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=suzuka&metro=4960` (con `&original`, la versión anterior) o `/?tramos=suzuka` dentro del juego. Las fotos y capturas son locales. En otro equipo, `npm run circuito -- preparar suzuka` descarga las fotos.

## Fuentes

- **Medidas**: ortofoto GSI Seamlessphoto (Japón), de zoom 18, a unos 0,49 m por píxel. Está tomada en otoño o invierno, con la hierba seca. El servicio no indica la fecha de vuelo.
- **Contraste**: imagen de Esri, de verano, para distinguir la hierba de la grava. No se usa para medir porque deforma el trazado varios metros en algunos puntos.
- La georreferencia, que solo usan el editor y la reconstrucción, se ajustó con el eje: la distancia media entre el centro medido y el eje baja de 0,84 a 0,67 m. El eje de la simulación se aparta hasta unos 2 m del centro real en algunas curvas.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–414 | 0,58 → 0,10 | 15,7–17,1 | 0 | 3 | 2 |
| 02 · Primera curva (1) | 414–762 | 0,54 → 0,33 | 10,1–15,6 | 2 | 5 | 5 |
| 03 · Segunda curva (2) y entrada a las eses (3) | 762–1278 | 0,71 → 0,13 | 10,1–11,1 | 5 | 7 | 10 |
| 04 · Eses (4 y 5) | 1278–1656 | 0,77 → 0,13 | 10,2–11,1 | 3 | 4 | 10 |
| 05 · Eses (6) y Dunlop (7) | 1656–2034 | 0,90 → 0,13 | 9,9–11,2 | 2 | 7 | 9 |
| 06 · Salida de Dunlop y Degner 1 (8) | 2034–2493 | 1,12 → 0,15 | 9,3–12,9 | 4 | 8 | 6 |
| 07 · Degner 2 (9) y paso inferior | 2493–2850 | 0,73 → 0,11 | 8,9–11,1 | 1 | 3 | 7 |
| 08 · Horquilla (11) | 2850–3249 | 1,43 → 0,12 | 9,3–15,3 | 2 | 6 | 8 |
| 09 · 200R (12) | 3249–3720 | 0,58 → 0,11 | 9,3–12,3 | 1 | 6 | 5 |
| 10 · Llegada a Spoon y Spoon 1 (13) | 3720–4122 | 0,82 → 0,14 | 9,8–11,8 | 4 | 5 | 6 |
| 11 · Spoon 2 (14) y recta trasera | 4122–4563 | 0,79 → 0,22 | 9,0–9,8 | 0 | 5 | 7 |
| 12 · Recta trasera | 4563–4911 | 1,31 → 0,29 | 9,0–9,3 | 0 | 1 | 2 |
| 13 · Paso superior y 130R (15) | 4911–5352 | 0,92 → 0,10 | 9,3–10,6 | 2 | 5 | 7 |
| 14 · Chicane Casio (16 y 17) y última curva (18) | 5352–5802 | 1,25 → 0,38 | 9,9–16,5 | 3 | 11 | 4 |
| **Vuelta** | 0–5802 | **0,90 → 0,17** | | 29 | 76 | 88 |

- **Error de borde**: distancia lateral media a 1140 marcas claras de la foto. Mediana final, 0,10 m. 20 marcas quedan a más de 1,5 m y no se han revisado una a una. Mide ajuste interno, no exactitud contra el circuito real.
- La recta de meta mide unos 16 m entre líneas en la foto y tiene límite de anchura propio.
- 93 guías a mano fijan los bordes en los pianos anchos, los accesos, la entrada y la salida de boxes y la recta trasera.

## Paso superior

Suzuka es el único circuito del juego que se cruza a sí mismo. El terreno de los tramos solo admitía una altura por punto, así que la pista de arriba se hundía en la de abajo. Ahora, solo con tramos activos:

- El terreno sigue a la pista de abajo y sube en talud hasta la de arriba. Las superficies y defensas de los tramos de arriba van a la altura del tablero.
- El tablero llega hasta las defensas medidas, y las pilas quedan fuera de la calzada y debajo de él.
- `carrera-boxes` y `auditar-entorno` distinguen los dos niveles.
- Una prueba comprueba que las dos pistas conservan su altura (menos de 0,35 m de diferencia con el eje) y que quedan más de 7 m entre ambas.

## Otros cambios en el motor, solo con tramos activos

- Las gradas buscan sitio detrás de las defensas, y no solo fuera de las superficies.
- La torre de clasificación también se coloca detrás de la defensa, y las pantallas gigantes evitan los viales.

Las gradas con separación declarada, que hoy solo usa Suzuka, se ensanchan por fuera de las curvas para no dejar huecos. Este cambio sí se ve en el juego normal.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 14 tramos, 0 incidencias |
| Carrera completa con paradas, 2 semillas | 84 paradas, 0 contactos con defensas |
| Posiciones fuera de la calzada | 214 de 224 814, casi todas en el vértice de Casio (5350–5450 m) |
| Objetos en pista o escapatorias | 1 contacto: el extremo de una defensa sobre el borde de la grava, en 3502 m |
| Objetos delante de la primera defensa | 3 árboles, 4 postes de luz y 3 gradas en zonas sin valla cercana |
| Spa, tras los cambios del motor | Igual que antes: 10 contactos y 1 árbol |

- **Casio**: el eje de la simulación corta el vértice. El centro del coche pasa como mucho a 1,2 m de la línea, sobre el piano.
- **Entrada a boxes**: la prueba marca 12 y 8 avances bruscos de 13 a 26 m entre 5531 y 5561 m, al entrar en el carril. Spa da 6 en boxes con la misma prueba. Viene del motor y no se ha tocado.

Se han mirado todas las curvas en vista aérea y las principales a bordo. No se han generado las capturas de antes y después del comparador.

## Estimado

- La pista bajo el paso superior (2520–2580 m): la tapa el puente. Los bordes se han prolongado entre los dos lados visibles.
- La valla derecha de la recta trasera, de 4210 a 4400 m, bajo la sombra de los árboles.
- La valla del fondo de Degner 1, a unos 43 m a la izquierda (2325–2435 m).
- El muro de boxes y el borde derecho de la recta de meta, en sombra. El carril de boxes es el del juego, no el de la foto.
- Los taludes, las pilas y el ancho del vuelo del puente. La foto no da alturas.
- Los postes de luz: los coloca el motor y no se han contrastado.
- La pasarela de la recta de meta (hacia 345 m) se ve en la foto, pero no se ha puesto porque una pata caería en el carril de boxes del juego.
- El tono verde de las bandas pintadas, elegido a ojo.

## Sin comprobar

- **Fecha de la foto y obras posteriores.** Esri muestra más grava a la salida de la segunda curva (920–975 m) y logotipos pintados en Casio y Spoon, que no están en la foto del GSI. No se han añadido.
- **Peraltes**: medidos el 24-12-2026 en el modelo de 5 m del GSI (DEM5A, LIDAR), porque el de 1 m no cubre Suzuka. Probado en Spa, con celdas de 5 m el error p95 es de 0,5°. Los mayores: la horquilla (4,3° a la izquierda), curvas 1 y 2 (4,2° a la derecha) y Degner (3,7°). Junto al paso superior no se han medido.
- Tipo exacto de cada barrera (neumáticos, TecPro o guardarraíl): se deduce del aspecto desde arriba.
- Alturas y formas de los pianos.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
