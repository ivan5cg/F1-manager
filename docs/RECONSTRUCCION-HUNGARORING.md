# Reconstrucción de Hungaroring

Vuelta completa de 4377 m en once tramos, reconstruida sobre ortofoto. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=hungaroring`; sin ese parámetro, lo único distinto es la posición de los dos puentes de `data/visuales/hungaroring.json` (1575 → 965 m y 2820 → 2497 m).

## Cómo verla

Las capturas y fotos son locales y no están en git. Con `npm run dev`:

- Comparador con separador foto/reconstrucción: `/comparativas-locales/hungaroring/index.html`
- Visor en planta, aéreo y a bordo: `/vuelta.html?circuito=hungaroring&metro=100` (con `&original`, la versión anterior)
- Dentro del juego: `/?tramos=hungaroring`

En otro equipo, `npm run circuito -- preparar hungaroring` descarga las fotos y `publicar` regenera el comparador.

## Fuente

Esri World Imagery, imagen WorldView-2 (Vantor) del **2 de mayo de 2025**, 0,5 m de resolución y 8,47 m de precisión absoluta declarada. Muestra ya el edificio de boxes y la tribuna principal nuevos, con obras alrededor. No se han dibujado acopios, camiones ni tierra removida.

La foto estaba desplazada respecto al eje del juego. Al corregir la georreferencia, que solo usan el editor y la reconstrucción, la distancia media entre el centro medido y el eje bajó de 3,70 a 0,97 m.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Acierto por color | Pianos | Escapatorias y parches | Gravas | Viales | Defensas |
|---|---|---|---|---|---|---|---|---|---|
| 01 · Recta de meta y salida de boxes | 0–402 | 1,04 → 0,35 | 14,1–15,2 | 0,55 → 0,57 | 0 | 0 | 0 | 0 | 1 |
| 02 · Curva 1 | 402–756 | 1,73 → 1,07 | 13,5–18,4 | 0,18 → 0,34 | 3 | 3 | 0 | 1 | 6 |
| 03 · Curva 2 | 756–1254 | 1,70 → 0,14 | 12,2–13,5 | 0,19 → 0,28 | 2 | 3 | 0 | 1 | 7 |
| 04 · Curva 3 y bajada | 1254–1593 | 1,18 → 0,19 | 11,7–15,3 | 0,43 → 0,61 | 3 | 5 | 0 | 0 | 6 |
| 05 · Curva 4 (rápida) | 1593–1974 | 0,90 → 0,15 | 10,4–12,3 | 0,36 → 0,58 | 3 | 2 | 0 | 4 | 4 |
| 06 · Curva 5 | 1974–2337 | 1,15 → 0,11 | 9,3–10,5 | 0,21 → 0,46 | 2 | 3 | 0 | 3 | 7 |
| 07 · Chicane 6 y 7 | 2337–2796 | 1,35 → 0,32 | 9,8–10,2 | 0,24 → 0,43 | 8 | 8 | 1 | 1 | 7 |
| 08 · Curvas 8 y 9 | 2796–3213 | 0,83 → 0,18 | 9,5–10,2 | 0,32 → 0,57 | 6 | 3 | 1 | 3 | 7 |
| 09 · Curvas 10 y 11 | 3213–3606 | 1,28 → 0,18 | 9,8–12,6 | 0,24 → 0,40 | 4 | 5 | 0 | 1 | 7 |
| 10 · Curvas 12 y 13 | 3606–3975 | 1,58 → 0,63 | 10,0–11,4 | 0,27 → 0,42 | 2 | 6 | 0 | 1 | 5 |
| 11 · Curva 14 y entrada a boxes | 3975–4377 | 1,50 → 0,52 | 11,1–15,3 | 0,39 → 0,56 | 2 | 4 | 0 | 0 | 3 |
| **Vuelta** | 0–4377 | **1,26 → 0,33** | | 0,31 → 0,47 | 35 | 42 | 2 | 15 | 60 |

- **Error de borde**: distancia lateral media a 740 marcas claras detectadas en la foto. Las marcas y los bordes salen de la misma imagen, así que mide ajuste interno y no exactitud contra el circuito real. El residuo de los tramos 02, 10 y 11 viene sobre todo de marcas del carril de boxes que el detector toma por borde.
- **Acierto por color**: parte de los 25 m de cada lado clasificada igual que la foto (vegetación, arena o pavimento). Es experimental y su valor absoluto es bajo: las obras, la tierra clara, las sombras y las gradas cuentan como error. La coincidencia de pavimento sube de 0,17 a 0,39, la de vegetación de 0,23 a 0,28 y la de arena de 0,02 a 0,05.

## Auditoría

| Aspecto | Resultado |
|---|---|
| Anchuras | 4377 cortes, 0 alertas. Curva 1 mide hasta 18,4 m sobre la normal, comprobado en la foto; tiene límite propio de 19 m |
| Paso por la vuelta | 13 131 pruebas, 0 fallos |
| Validación de perfiles y costuras | 11 tramos, 0 incidencias |
| Objetos en pista o escapatorias | 6 contactos de defensas → 0, con 1387 árboles revisados |
| Objetos entre la pista y la primera defensa | Retirados o desplazados 5 árboles y 2 pantallas. Quedan los casos de «Pendiente» |
| Boxes | En una sesión de libres los coches salen, entran y vuelven al garaje |
| Monza y Barcelona | La auditoría de objetos da un JSON idéntico byte a byte antes y después de los cambios del motor |

Pruebas: `npm test` con tipos, 403 de 403; `entorno-circuitos` y `produccion`, 5 de 5; Python, 7 de 7; compilación de producción correcta. Comparador y visor recorridos en Chrome sin errores de página.

## Pendiente

Diferencias conocidas con la realidad:

- Los pianos llevan la paleta tricolor que el juego ya usaba en Hungaroring. En la foto son rojos y blancos.
- La isleta y el carril de boxes son los del motor, con el edificio a unos 15 m de la pista. La zona está en obras en la foto y convendría repetirla con una imagen posterior.
- El puente de 965 m se dibuja como pórtico. Las pasarelas de 3700 y 3881 m llevan los pilares medidos en la foto. Falta la de 4222 m, que cruza el carril de boxes del juego.
- La cuña y la pintura verde de la chicane 6-7 tienen un margen de alrededor de 1 m.
- Defensas estimadas porque apenas se distinguen: 577–665 derecha, 858–1002 izquierda, 2340–2500 derecha y 3975–4053 izquierda.
- No se ha contrastado con vídeo a bordo real.

Objetos junto a huecos de las defensas, fuera de pista y escapatorias:

- Árboles en 1326 (27,8 m a la izquierda) y 1449 (21,9 m a la derecha).
- Poste de luz en 2469 (15,9 m a la izquierda).
- Pilares del puente en 963 (13,7 m a la derecha y 17,7 m a la izquierda).
- Esquina de grada en 2214 (29,8 m a la izquierda).

El aviso de «defensa interior» de `circuito:barreras` se miró en 12 de las 60 defensas: todas estaban en el borde y ninguna dentro. Las otras 48 solo tienen la comprobación automática de contactos.

## Consumo e intervenciones

| Responsable | Trabajo | Tokens observados |
|---|---|---|
| Haiku | Anotación del tramo 04 | 84 902 |
| Sonnet | Anotación de los tramos 01-03 | 110 250 |
| Sonnet | Anotación de los tramos 05-08 | 109 094 |
| Sonnet | Anotación de los tramos 09-11 | 91 890 |
| Supervisor, Opus 5.6 | Encaje, bordes, herramientas, revisión e informe | No disponible |

Los agentes suman 396 136 tokens, muy por encima de los 15 000 por lote que propone la guía. La cifra es la que comunica el cliente e incluye contexto base e imágenes. Los bordes los calcularon los scripts, no los modelos.

Retoques del supervisor sobre las anotaciones:

- 03: piano derecho de 982 a 1092 m.
- 04: vial inexistente retirado; añadidos dos pianos derechos, accesos y defensas.
- 04, 06 y 08: defensas que tocaban la escapatoria y hueco para el vial de 2805 m.
- 07: vial junto al puente.
- 08 y 09: barrera en 3213 m y defensa interior de la curva 12.
- 10: piano dibujado dentro del carril de boxes, retirado.
- 11: mancha de obra tomada por escapatoria, retirada; isleta a 4 m.
- Todas las costuras: defensas igualadas entre vecinos.

## Evaluación de la skill y las herramientas

Funcionó bien:

- Dividir la vuelta por zonas de poca curvatura, con una ficha y unos acuerdos comunes por lote.
- La validación por lote y la prueba de paso, que detectan errores sin mirar imágenes.
- El comparador con separador, lo más útil para revisar.

Problemas encontrados y qué se ha hecho:

| Problema | Estado |
|---|---|
| La guía no pedía medir el encaje de la foto antes de repartir | `bordes.py --encaje` |
| Los agentes dibujaban bordes a mano en píxeles | `bordes.py` los mide; los agentes anotan en metros con `capas.py` |
| Saltos en las costuras al centrar los extremos en el eje | Campo `uniones` |
| Terreno en dientes de sierra entre tramos próximos con desnivel | Campo `relieveSuave` |
| La auditoría no veía objetos sobre césped delante de la barrera | `zonaSegura` y `zona-segura.mjs` |
| Capturas de más de 10 minutos con el Chromium de Playwright | `CIRCUITO_NAVEGADOR=chrome`: 132 capturas en 37 s |

Queda por mejorar:

- El presupuesto de 15 000 tokens por lote no es realista si el agente mira imágenes. Conviene medir un lote y ajustar la cifra.
- La validación de la vuelta completa superó los 120 s en serie. Debería repartir los lotes en procesos por sí sola.
- `capturar.mjs` y `vuelta.mjs` todavía no usan `navegador.mjs`.
- La documentación es larga y varias secciones siguen centradas en Monza.
- El detector de marcas debería ignorar el carril de boxes.
- La segmentación transferida desde Monza no se usó: necesita fotos de entrenamiento que no estaban en local.

Uso de las herramientas nuevas: [GUIA.md](../scripts/reconstruccion/GUIA.md).
