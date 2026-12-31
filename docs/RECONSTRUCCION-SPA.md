# Reconstrucción de Spa-Francorchamps

Vuelta completa en 17 tramos sobre ortofoto, la primera hecha con el borrador automático. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=spa`. Sin ese parámetro solo cambia una cosa: los puentes de `data/visuales/spa.json` pasan a los seis pórticos que se ven en la foto (820, 3581, 4384, 4818, 5778 y 6555 m).

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=spa&metro=1100` (con `&original`, la versión anterior) o `/?tramos=spa` dentro del juego. Las fotos y capturas son locales. En otro equipo, `npm run circuito -- preparar spa` descarga las fotos.

## Fuente

Ortofoto oficial de Valonia de primavera de 2026 (SPW, `ORTHO_2026_PRINTEMPS`), pedida a unos 0,19 m por píxel. Al corregir la georreferencia, que solo usan el editor y la reconstrucción, la distancia media entre el centro medido y el eje baja de 1,20 a 0,48 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta y La Source (1) | 0–441 | 0,57 → 0,14 | 14,6–24,8 | 2 | 2 | 4 |
| 02 · Bajada a Eau Rouge | 441–825 | 1,15 → 0,69 | 9,3–17,2 | 1 | 7 | 5 |
| 03 · Eau Rouge (2) y Raidillon (3) | 825–1248 | 0,72 → 0,29 | 9,3–10,9 | 3 | 11 | 6 |
| 04 · Salida de Raidillon | 1248–1671 | 0,46 → 0,14 | 9,0–10,2 | 2 | 7 | 6 |
| 05 · Kemmel, primera mitad | 1671–2055 | 0,42 → 0,07 | 10,2–10,5 | 0 | 3 | 3 |
| 06 · Kemmel, segunda mitad | 2055–2466 | 0,44 → 0,16 | 10,5–11,4 | 3 | 5 | 5 |
| 07 · Les Combes (5 y 6) y Malmedy (7) | 2466–2877 | 0,49 → 0,16 | 9,3–10,6 | 3 | 8 | 9 |
| 08 · Bajada a Bruxelles (8) | 2877–3234 | 0,74 → 0,16 | 9,3–10,2 | 4 | 7 | 7 |
| 09 · Curva 9 y recta a Pouhon | 3234–3708 | 0,48 → 0,13 | 9,6–10,6 | 4 | 8 | 5 |
| 10 · Pouhon (10 y 11) | 3708–4173 | 0,72 → 0,28 | 9,5–10,0 | 5 | 9 | 5 |
| 11 · Bajada a Les Fagnes | 4173–4596 | 0,85 → 0,38 | 8,9–10,2 | 3 | 5 | 7 |
| 12 · Les Fagnes (12 y 13) | 4596–4893 | 0,72 → 0,15 | 9,4–10,2 | 3 | 3 | 6 |
| 13 · Campus (14) y Paul Frère (15) | 4893–5286 | 0,65 → 0,16 | 10,1–10,6 | 6 | 6 | 6 |
| 14 · Recta a Blanchimont | 5286–5781 | 0,45 → 0,22 | 9,3–10,5 | 2 | 6 | 3 |
| 15 · Blanchimont (16) | 5781–6123 | 0,86 → 0,15 | 9,9–10,2 | 0 | 4 | 4 |
| 16 · Blanchimont (17) y recta | 6123–6615 | 0,60 → 0,14 | 9,9–11,7 | 3 | 7 | 4 |
| 17 · Chicane Bus Stop (18 y 19) | 6615–6999 | 0,80 → 0,17 | 11,7–15,0 | 3 | 12 | 5 |
| **Vuelta** | 0–6999 | **0,64 → 0,21** | | 47 | 110 | 90 |

- **Error de borde**: distancia lateral media a 1305 marcas claras de la foto. Mediana final, 0,12 m. 23 marcas quedan a más de 1,5 m y no se han revisado una a una. Mide ajuste interno, no exactitud contra el circuito real.
- **La Source** mide hasta 24,8 m sobre la normal del eje, que ataja por dentro. En la foto son unos 24 m. Tiene límite propio.
- Raidillon y la chicane Bus Stop llevan sus escapatorias pintadas de rojo, amarillo y blanco.

## Qué aportó el borrador automático

Comparación entre la propuesta y la anotación final en los 14 tramos que no se usaron para aprender (el modelo conocía Zandvoort y otros tres tramos de Spa):

| | Encontrados | Propuestos que eran correctos |
|---|---|---|
| Pianos, por piezas | 36 de 37 | 41 de 49 |
| Gravas, por piezas | 13 de 16 | 13 de 24 |
| Gravas, por superficie | 82 % | 62 % |
| Escapatorias de asfalto, por superficie | 53 % | 65 % |

- Una pieza cuenta como buena si coincide al menos la mitad. La anotación final es de un solo agente y no está contrastada con otra persona.
- Los bordes necesitaron 56 guías a mano, frente a 145 en Zandvoort, para una vuelta un 64 % más larga. Casi todas están en La Source, el muro de los boxes antiguos y el muro de la recta a Blanchimont.
- Defensas, viales, escapatorias pintadas y buena parte del asfalto se dibujaron a mano sobre la foto enderezada. Ahí sigue estando casi todo el trabajo.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 17 tramos, 0 incidencias |
| Trazada ideal | 0 % fuera del asfalto |
| Carril de boxes (6776 a 551 m) | Ninguna defensa a menos de 1,6 m del recorrido de los coches |
| Carrera completa con paradas, 2 semillas | 76 paradas, 0 contactos con defensas y 0 posiciones fuera de la calzada |
| Objetos en pista o escapatorias | 10 contactos (43 antes de corregir): 7 roces de defensas con el borde de una superficie y 3 del propio carril de boxes sobre su asfalto |
| Objetos delante de la primera defensa | 1 árbol, en 1842 m a 19,4 m, junto a un acceso |

Pruebas: `npm test` con tipos, 436 de 436; tests de Python y compilación de producción, correctos.

Revisión visual de una veintena de vistas aéreas y 14 a bordo. No se han generado las capturas de antes y después del comparador.

## Cambios en el motor, solo con tramos activos

- La cinta del carril de boxes ya no asoma por encima de la pista donde se separa de ella.
- El terreno respeta la cota de la explanada de boxes. Antes la hierba la atravesaba.
- Las escapatorias pintadas se recortan entre sí para que no parpadeen de lejos.
- `carril-boxes.mjs` comprueba que ninguna defensa invada el carril de boxes.

## Boxes: dos fallos del motor corregidos

La carrera de prueba descubrió dos fallos anteriores a la reconstrucción, que se veían también en el juego normal:

- **Entrada**: el coche recorría el carril a unos 700 km/h y esperaba parado en su sitio unos 7 s. Ahora frena de forma continua hasta el cajón.
- **Salida**: el coche saltaba 43 m del carril a mitad de La Source. Ahora sigue el carril hasta su incorporación, en 551 m.

Solo cambia el dibujo. Los tiempos de la simulación son los mismos.

La misma prueba en los otros circuitos encontró dos barreras que cruzaban el carril de boxes del juego, al final de la salida de Monza (342–376 m) y en la entrada de Barcelona (desde 4300 m). Se han acortado. En Lesmo 1 queda una barrera a 1 m de la línea, de 2382 a 2435 m, que los coches rozan al cortar el vértice; hay que contrastarla con la foto.

## Pendiente

- En la entrada a boxes queda un trozo pequeño de línea blanca del carril sobre el borde de la pista.
- La pintura de la salida de Bus Stop acaba unos 80 m antes que en la realidad, porque el carril de boxes del juego cruza antes.
- Defensas estimadas por estar bajo la sombra de los árboles: 4540–4596 y 4596–4690 m, a la izquierda.
- El fondo de Pouhon, más allá de 43 m a la derecha, se ha trazado de forma aproximada.
- Peraltes: medidos el 24-12-2026 en el LIDAR de Valonia (0,5 m) y puestos en `bankings`, para todos los jugadores. La calzada sale plana con 1 cm de error. Los mayores: Kemmel nada más pasar Raidillon (4,3° a la derecha), La Source (4,1°) y Blanchimont (3,7° a la izquierda). Solo se dibujan los de más de 2°. Error que queda frente a lo medido: 0,6° de media.
- La simulación usa un ancho constante de 9,8 m y la pista real mide de 9 a 15 m, sin contar La Source.
- No se ha contrastado con vídeo a bordo real.

## Relieve corregido

El relieve salía de un modelo de satélite que mide las copas de los árboles, e inventaba lomas y bajadas de hasta el 15 %. Desde diciembre de 2026 sale del modelo de suelo de Valonia (SPW, MNT 2021-2022, LIDAR de 0,5 m), leído cada 14 m sobre el eje. El anterior se apartaba 2,6 m de mediana y 9,8 m en 3268 m. El desnivel es de 102 m, y las pendientes van del −7 % en la bajada a Pouhon y Stavelot al 14 % en Raidillon. La simulación no usa el relieve.

## Terreno de alrededor

Sale del mismo modelo que el eje (antes, de «terrarium», que cuenta las copas de los árboles). Lo ven todos los jugadores.

```bash
python3 scripts/dtm.py <caché> spa          # 18 consultas en serie; deja dtm-spa-malla.json
python3 scripts/entorno.py <caché> spa --solo-relieve
```

- Valonia no deja recortar el modelo, así que solo se pide la celda de 0,5 m que cae en cada nodo de la rejilla (72 × 72, cada 55,78 m, alturas al metro). No es un terreno de 0,5 m: entre nodos se interpola, y lo más estrecho que la celda no se ve.
- Los 5184 nodos tienen dato. Quitando el desfase común, cambian 5,8 m de media y 15 m en el percentil 95.
- Diferencia entre el terreno en el eje y el perfil de la pista, quitando el desfase común: mediana de 2,87 a 0,66 m, p95 de 9,36 a 2,96 m y peor de 13 a 5,1 m.
- El trazado se sitúa como el resto del entorno (bacinger/f1-circuits); se aparta 2,6 m de mediana de la georreferencia corregida.
- Junto a la pista no cambia: el motor ciñe ahí el terreno por debajo del asfalto, así que los taludes pegados a la calzada siguen sin verse. Cambian las lomas y los valles lejanos, con poco contraste en las tomas.
- Ningún vértice de grava, escapatorias, pianos ni barreras de los tramos queda tapado, así que no hace falta `terrenoBajoTramos`.
- Mismos triángulos y memoria; el JSON crece 78 bytes. Sin medir en un móvil real.
