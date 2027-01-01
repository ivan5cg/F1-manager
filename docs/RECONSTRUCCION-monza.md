# Reconstrucción de Monza

## Lesmo 1 · barrera corregida el 1-1-2027

La barrera izquierda **no** está a 1 m de la línea. Cuatro fotos enseñan hierba entre la pista y el guardarraíl, que se abre en línea recta: unos 5,5 m en 2382 m y unos 9 m en 2435. En el juego estaba a 1,05–1,35 m. Se ha corregido en `data/tramos/lesmo1.json` desde 2350 m hasta el final de esa defensa (2472 m), siguiendo la traza de la foto de Esri, que es la encajada con el modelo. Solo es dibujo, y solo cambia con «Circuitos detallados».

| Metro | Antes | Ahora (distancia a la línea blanca) |
|---:|---:|---:|
| 2350 | 3,5 m | 4,1 m |
| 2382 | 1,3 m | 5,4 m |
| 2400 | 1,3 m | 6,7 m |
| 2418 | 1,2 m | 7,9 m |
| 2435 | 1,1 m | 9,1 m |
| 2455 | 3,2 m | 10,5 m |
| 2472 | — | 11,8 m |

Fuentes:

- **Ortofotos AGEA de Regione Lombardia**, 20 cm: [2015](https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/ortofoto2015UTM32N/ImageServer), [2018–2019](https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/Ortofoto2018_2019/ImageServer) y [2021](https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/Ortofoto2021/ImageServer). Se ve el guardarraíl con su sombra y la franja de hierba. Son © AGEA y no se guardan en el repositorio.
- **Esri World Imagery** (Vantor, 03-07-2025, 0,5 m): la misma traza, como línea clara.

Cada foto se ha medido desde su propia línea blanca, así que el desfase entre fotos (las de Lombardía caen unos 2 m aparte del modelo) no influye. La lectura tiene un margen de alrededor de ±1 m. La revisión del 31-12-2026 solo tenía la foto de Esri y dejó la duda abierta.

Comprobado: `validar monza` sin incidencias en 15 tramos; `comprobar monza` con 40 paradas y ningún contacto con muros; la auditoría de objetos delante de la primera defensa sigue agotando el tiempo de espera, como antes. Visto a bordo y desde el aire en 2340–2455 m. El dibujo sin «Circuitos detallados» pone grava donde la foto tiene hierba: no se ha tocado.

