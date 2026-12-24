# Reconstrucción de Zandvoort

Vuelta completa en diez tramos, reconstruida sobre ortofoto. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=zandvoort`. Sin ese parámetro cambian tres cosas de `data/visuales/zandvoort.json`: el puente pasa de 1460 a 2002 m, la grada principal acaba en 108 m en vez de 150 m y los peraltes son los medidos.

## Cómo verla

Las capturas y fotos son locales y no están en git. Con `npm run dev`:

- Visor en planta, aéreo y a bordo: `/vuelta.html?circuito=zandvoort&metro=100` (con `&original`, la versión anterior)
- Dentro del juego: `/?tramos=zandvoort`
- Comparador con separador foto/reconstrucción: `/comparativas-locales/zandvoort/index.html`

En otro equipo, `npm run circuito -- preparar zandvoort` descarga las fotos y `publicar` regenera el comparador.

## Fuente

Ortofoto oficial neerlandesa de 2026 (PDOK Luchtfoto, capa `2026_orthoHR`, 8 cm). Se usaron teselas a unos 0,18 m/px y, para las dudas, el zoom más fino. La georreferencia no se tocó: el centro medido se separa 0,94 m de media del eje del juego y el ajuste propuesto solo lo bajaba a 0,70.

## Antes y después

| Tramo | Metros | Error de borde (m) | Mediana final (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–360 | 1,14 → 0,13 | 0,10 | 12,5–13,0 | 0 | 3 | 3 |
| 02 · Tarzan y Gerlach | 360–828 | 1,18 → 0,36 | 0,13 | 11,7–13,6 | 5 | 8 | 6 |
| 03 · Hugenholtz | 828–1230 | 1,48 → 0,50 | 0,10 | 8,8–15,7 | 3 | 5 | 7 |
| 04 · Rob Slotemaker | 1230–1641 | 1,73 → 0,34 | 0,08 | 8,8–9,9 | 3 | 4 | 6 |
| 05 · Scheivlak | 1641–2166 | 1,53 → 0,10 | 0,07 | 8,8–15,0 | 5 | 5 | 7 |
| 06 · Curva 8 y Mastersbocht | 2166–2496 | 1,19 → 0,09 | 0,06 | 14,1–15,1 | 3 | 4 | 5 |
| 07 · Curvas 9 y 10 | 2496–2958 | 0,91 → 0,10 | 0,08 | 11,4–15,4 | 3 | 4 | 7 |
| 08 · Hans Ernst | 2958–3414 | 0,95 → 0,12 | 0,08 | 9,9–16,0 | 4 | 6 | 8 |
| 09 · Curva 13 | 3414–3846 | 1,19 → 0,19 | 0,10 | 9,9–11,9 | 3 | 3 | 10 |
| 10 · Luyendyk | 3846–4266 | 0,86 → 0,31 | 0,10 | 11,8–13,4 | 1 | 3 | 3 |
| **Vuelta** | 0–4266 | **1,22 → 0,23** | 0,09 | | 30 | 45 | 62 |

- **Error de borde**: distancia lateral media a 769 marcas claras detectadas en la foto. Marcas y bordes salen de la misma imagen: mide ajuste interno, no exactitud contra el circuito real.
- **Cifra corregida**: la primera medida daba 1,25 → 0,62 m porque el detector tomaba a menudo el guardarraíl por la línea (83 marcas a más de 1,5 m del borde). `referencias.py` elige ahora la primera marca clara desde el eje y quedan 20. El trazado de los bordes no ha cambiado.

### Acierto por color: empeora

La parte de los 25 m de cada lado clasificada igual que la foto baja de 0,171 a 0,155. El pavimento sube de 0,120 a 0,164, pero la vegetación cae de 0,143 a 0,031 y la arena sigue casi a cero (0,003 → 0,002).

La medida sirve poco aquí: los umbrales se pensaron para otras fotos y, en la del tramo 07, dan un 88 % de pavimento y un 0 % de arena aunque se ven dunas, matorral y dos gravas. Aun así, en ese tramo hay una diferencia real que apunta en la misma dirección: la versión anterior dibujaba una franja verde junto a la pista y la nueva pone terreno de duna hasta el borde. En la foto hay una franja de hierba apagada junto a la pista. **Anotada el 24-12-2026**: rellena lo que queda entre la línea y las defensas sin grava ni asfalto (3,5 ha), en la capa nueva `hierba`.

## Peraltes

`peraltes.py` los mide en el modelo de alturas AHN de 0,5 m (PDOK), ajustando una recta a la calzada en cada corte. El residuo típico es de 1 cm. El resultado va en `bankings`, que usan los coches y las dos versiones del circuito.

| Curva | Antes | Ahora |
|---|---|---|
| Tarzan | 0° | 6,8° |
| Gerlach | 0° | 5,2° |
| Hugenholtz | 19,5° | 9,6° |
| Curva 4 (1030–1231 m) | 0° | 5,4° |
| Rob Slotemaker (1242–1571 m) | 0° | 5,4° y 5,1° |
| Scheivlak | 0° | 5,5° |
| Hans Ernst (3195–3350 m) | 0° | 5,7° |
| Curva 13 | 0° | 6,0° |
| Luyendyk | 18,3° | 16,7° |

- El error medio frente a lo medido baja de 3,1 a 0,8° en toda la vuelta. El máximo pasa de 17,8 a 3,6°, en 768 m, donde hay una inclinación breve que no se ha incluido.
- Hugenholtz es cóncava: casi plana por dentro y mucho más empinada por fuera. El juego usa un plano por corte, así que lleva la pendiente media y no la de la parte alta, que es la que suele citarse.
- Solo se incluyen curvas de más de 3°. El desagüe normal de la pista, de 1 a 2°, queda fuera.

La malla de los tramos (`src/ui/editor/conjunto.ts`) suma la misma cota que los coches, con una rejilla de 3 m alrededor de las curvas peraltadas, y vuelve al terreno fuera de ellas. Un test comprueba que el error no pasa de 0,12 m. Solo actúa en circuitos con peraltes declarados; Monza, Barcelona y Hungaroring no los tienen.

## Carrera con paradas

Carrera completa de 72 vueltas en el mapa 3D, con 45 paradas y 7 abandonos:

- Ningún coche toca una defensa.
- El 0,1 % de las posiciones (130 de 104 655) queda fuera de la calzada, casi todas en Tarzan y Rob Slotemaker. Es la diferencia de ancho con la simulación.
- El cambio de peraltes hizo que la hierba tapara la explanada de boxes y los mecánicos quedaran sobre el césped. Corregido: el terreno sigue ahora el plano de la recta en toda la zona de boxes.

## Auditoría

| Aspecto | Resultado |
|---|---|
| Anchuras | 0 alertas. La chicane Hans Ernst mide 16,0 m, comprobado en la foto; tiene límite propio de 17 m |
| Paso por la vuelta | 12 798 pruebas, 0 fallos |
| Validación de perfiles y costuras | 10 tramos, 0 incidencias |
| Trazada ideal | 0 % fuera del asfalto |
| Objetos en pista o escapatorias | 13 contactos → 4, con 1072 árboles revisados. Los 4 son del muro que cruza el enlace interior de 2793 a 2823 m y que existe en la realidad |
| Objetos delante de la primera defensa | 2 árboles junto a boxes: 75 m (17 m a la derecha) y 4254 m (22,1 m a la derecha) |

Pruebas: `npm test` con tipos, 436 de 436 antes de cambiar los peraltes; después, 435 y uno que exigía los valores antiguos, ya actualizado y correcto. Tests de Python y compilación de producción, correctos.

Revisión visual: 14 vistas de la versión nueva y 2 de la anterior. No se miraron una a una las capturas finales. La del tramo 05 es anterior al cierre de un hueco de 2 m en la defensa de 1948 a 1950 m.

## Pendiente

- **Boxes**: el carril es el del motor, que acaba antes que el real (305 m). Por eso falta el muro de salida de 375 a 452 m, que los coches atravesarían.
- **Ancho de la simulación**: supone 13 m constantes y la pista real baja a unos 9 m. Dos coches en paralelo pueden pisar fuera en las zonas estrechas.
- **Hierba junto a la pista**: anotar la franja que se ve en la foto.
- **Línea izquierda de Luyendyk**: estimada en parte, porque la tapa la sombra del muro.
- **Medidas**: ajustar los umbrales de `franjas.py` a cada foto.
- No se ha contrastado con vídeo a bordo real.

## Consumo

Hecho por un solo agente supervisor, sin repartir lotes. Tokens: nd. Los bordes los miden los scripts; donde fallaban (pianos anchos, boxes y sombras de los peraltes) se fijaron guías a mano sobre la foto, guardadas en `scripts/reconstruccion/guias-bordes-zandvoort.json`.

Uso de las herramientas: [GUIA.md](../scripts/reconstruccion/GUIA.md).
