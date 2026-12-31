# Reconstrucción de Monza

## Lesmo 1 · revisión del 31-12-2026

En planta, la defensa izquierda de `data/tramos/lesmo1.json` queda entre **1,05 y 1,35 m** de la línea blanca del modelo entre los metros 2382 y 2435. La separación se midió cada metro con las normales de `scripts/reconstruccion/secciones.ts`, restando las distancias a las intersecciones con `izq` y con el eje de la cuarta defensa. La medida excluye el grosor de la defensa.

| Metro de vuelta | Separación en el modelo |
|---:|---:|
| 2382 | 1,27 m |
| 2393 | 1,35 m |
| 2400 | 1,32 m |
| 2418 | 1,24 m |
| 2434 | 1,05 m |
| 2435 | 1,07 m |

En la ortofoto de Esri World Imagery (XYZ 19, fila 187292, columnas 275679 y 275680) se ve una franja clara junto al asfalto y una traza paralela al otro lado de esa franja. La segunda queda aproximadamente a **6–9 m** del borde del asfalto en los cortes visibles. El rango procede de medir en dirección normal a la calzada, a 0,209 m por píxel del mosaico. La identificación de la cara de la defensa en esa traza sigue sin resolverse. El servicio `identify`, consultado en 45,631123° N, 9,294305° E, atribuye la imagen a Vantor WV02 del **03-07-2025**, con resolución de origen de **0,5 m** y exactitud posicional declarada de **8,47 m**. La exactitud posicional afecta al encaje con el modelo. Para la separación dentro de la foto se estima un margen de lectura de alrededor de **±1 m** entre ambas trazas, aparte de la incertidumbre sobre qué elemento físico representa cada una. [Metadatos de Esri](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/identify?geometry=9.294305%2C45.631123&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=0&mapExtent=9.2940%2C45.6309%2C9.2946%2C45.6313&imageDisplay=800%2C600%2C96&returnGeometry=false&f=pjson)

Las capturas locales del juego a bordo en 2315 y 2447 m muestran la defensa a la izquierda y una franja verde entre la defensa y el asfalto. Los fotogramas disponibles flanquean el intervalo y no proporcionan una medida independiente. La posición real queda pendiente de contraste con una ortofoto a escala que muestre ambos bordes o con una referencia real equivalente.

`circuito -- validar monza` dio 0 incidencias en 15 tramos y pasaron las 31 pruebas de reconstrucción. La carrera de `circuito -- comprobar monza` completó 40 paradas sin contactos con muros. La auditoría de objetos sobre pista y escapatorias señaló un punto de defensa sobre escapatoria a 2484 m, fuera del intervalo revisado. La auditoría de objetos delante de la primera defensa agotó el tiempo de espera del navegador también al repetirla por separado.
