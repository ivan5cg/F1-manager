# Rostros 3D del paddock de 2026

Los 39 personajes tienen una cabeza con geometría y coordenadas UV propias. Las láminas reúnen frente, tres cuartos, perfil, nuca y figura completa. Las figuras usan el esqueleto, las prendas y los accesorios que crea `GestorPersonajes` y las cabezas se iluminan con los parámetros diurnos del paddock.

Las texturas de los 36 rostros nuevos se generaron con ImageGen a partir de las fotos de cada persona. Se pidió un retrato individual vestido con cuello redondo, frontal ortográfico y centrado, con fondo cálido liso, luz difusa, expresión neutra y labios cerrados. El encuadre incluye ambas orejas y deja fuera gorras, gafas, uniformes y logotipos. Cada retrato conservó sus rasgos observados en las fotos. En las fichas del modelo se ajustaron los hitos de la textura, las proporciones, el relieve, el peinado y los accesorios que correspondían.

[Captura exterior en Silverstone, Ferrari](exterior-ferrari.webp) · [Mediciones individuales de WebGL](mediciones.csv)

## Presupuesto y mediciones

- WebP de 768 × 768 para cerca y de 192 × 192 para lejos. Los 39 WebP de cerca suman 4.037.602 bytes y los de lejos, 143.744 bytes.
- El escenario, la ropa y los demás activos del paddock analizados en la prueba de presupuesto suman 3.117.926 bytes. Con las 39 texturas lejanas y las seis altas más pesadas, el conjunto suma 4.193.976 bytes comprimidos.
- El LOD de cabeza entra a menos de 5 m y sale a 6 m. La caché asigna el detalle de cerca a un máximo de seis identidades visibles. Libera sus texturas y mallas de cerca al salir de la selección y libera los recursos restantes al cerrar la escena.
- Una llamada de dibujo por cabeza en el pase principal. El número de llamadas del cuerpo depende de la ropa y los accesorios.
- Pasaron `npm run check`, `npm run build` y las 161 pruebas del paddock, incluidas las cinco pruebas de catálogo, geometría, transición de LOD y caché.

La prueba de carga reunió los 39 cuerpos a 1280 × 720 en Chrome 152 para Windows con una RTX 4060 Ti. Se midieron 16 renders con `gl.finish()` después del calentamiento, sin recinto, sombras ni posprocesado. Se verificó la transición de los 39 modelos a ambos niveles en WebGL. La fluidez en el móvil queda pendiente de medición en el dispositivo.

| Distancia de cámara | WebP de 768 en uso | WebP de 192 en uso | Triángulos | Llamadas de dibujo | Mediana | Percentil 90 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3,2 m | 6 | 33 | 356.652 | 104 | 1,1 ms | 1,6 ms |
| 12 m | 0 | 39 | 260.330 | 104 | 0,8 ms | 1,0 ms |
| 3,2 m, al volver | 6 | 33 | 356.652 | 104 | 0,8 ms | 0,9 ms |

Con `npm run dev`, la [herramienta de revisión](../../../scripts/revision-rostros/index.html) está disponible en `/scripts/revision-rostros/`. Admite `?grupo=ferrari`, `?grupo=jefes`, `?grupo=periodistas` y `?prueba=carga`.

## Pilotos

| Personaje | WebP cerca (bytes) | WebP lejos (bytes) | Triángulos cerca | Triángulos lejos |
| --- | ---: | ---: | ---: | ---: |
| George Russell · [Mercedes](pilotos-mercedes.webp) | 73.880 | 3.272 | 18.428 | 2.456 |
| Kimi Antonelli · [Mercedes](pilotos-mercedes.webp) | 91.018 | 4.152 | 18.806 | 2.456 |
| Charles Leclerc · [Ferrari](pilotos-ferrari.webp) | 102.226 | 3.888 | 18.428 | 2.456 |
| Lewis Hamilton · [Ferrari](pilotos-ferrari.webp) | 162.322 | 3.982 | 19.344 | 2.904 |
| Max Verstappen · [Red Bull Racing](pilotos-redbull.webp) | 173.882 | 4.262 | 19.130 | 2.624 |
| Isack Hadjar · [Red Bull Racing](pilotos-redbull.webp) | 71.116 | 3.176 | 18.428 | 2.456 |
| Lando Norris · [McLaren](pilotos-mclaren.webp) | 87.810 | 3.694 | 18.806 | 2.456 |
| Oscar Piastri · [McLaren](pilotos-mclaren.webp) | 78.038 | 3.264 | 18.932 | 2.528 |
| Liam Lawson · [Racing Bulls](pilotos-racingbulls.webp) | 104.358 | 4.252 | 18.806 | 2.456 |
| Arvid Lindblad · [Racing Bulls](pilotos-racingbulls.webp) | 95.786 | 3.776 | 18.806 | 2.456 |
| Pierre Gasly · [Alpine](pilotos-alpine.webp) | 84.882 | 3.314 | 18.428 | 2.456 |
| Franco Colapinto · [Alpine](pilotos-alpine.webp) | 92.196 | 4.106 | 18.428 | 2.456 |
| Esteban Ocon · [Haas](pilotos-haas.webp) | 83.920 | 3.142 | 18.428 | 2.456 |
| Oliver Bearman · [Haas](pilotos-haas.webp) | 75.816 | 3.178 | 18.806 | 2.456 |
| Nico Hülkenberg · [Audi](pilotos-audi.webp) | 85.930 | 3.350 | 18.428 | 2.456 |
| Gabriel Bortoleto · [Audi](pilotos-audi.webp) | 79.890 | 3.704 | 18.428 | 2.456 |
| Carlos Sainz · [Williams](pilotos-williams.webp) | 111.700 | 3.898 | 18.428 | 2.456 |
| Alexander Albon · [Williams](pilotos-williams.webp) | 81.388 | 3.322 | 18.428 | 2.456 |
| Fernando Alonso · [Aston Martin](pilotos-astonmartin.webp) | 193.036 | 4.990 | 19.102 | 2.624 |
| Lance Stroll · [Aston Martin](pilotos-astonmartin.webp) | 93.344 | 3.698 | 18.806 | 2.456 |
| Sergio Pérez · [Cadillac](pilotos-cadillac.webp) | 108.410 | 3.848 | 18.428 | 2.456 |
| Valtteri Bottas · [Cadillac](pilotos-cadillac.webp) | 97.738 | 3.332 | 18.932 | 2.528 |

## Jefes de equipo

[Lámina de jefes de equipo](jefes.webp)

| Personaje | WebP cerca (bytes) | WebP lejos (bytes) | Triángulos cerca | Triángulos lejos |
| --- | ---: | ---: | ---: | ---: |
| Toto Wolff · Mercedes | 96.962 | 3.540 | 18.428 | 2.456 |
| Fred Vasseur · Ferrari | 110.162 | 3.316 | 16.664 | 2.456 |
| Laurent Mekies · Red Bull Racing | 144.258 | 5.546 | 19.674 | 2.868 |
| Andrea Stella · McLaren | 110.854 | 4.168 | 18.428 | 2.456 |
| Alan Permane · Racing Bulls | 106.390 | 3.342 | 16.664 | 2.456 |
| Flavio Briatore · Alpine | 145.742 | 4.642 | 19.834 | 2.948 |
| Ayao Komatsu · Haas | 90.966 | 3.504 | 18.428 | 2.456 |
| Jonathan Wheatley · Audi | 107.278 | 3.460 | 18.428 | 2.456 |
| James Vowles · Williams | 88.978 | 3.232 | 18.428 | 2.456 |
| Adrian Newey · Aston Martin | 89.912 | 2.908 | 16.664 | 2.456 |
| Graeme Lowdon · Cadillac | 105.896 | 3.594 | 18.428 | 2.456 |

## Periodistas

[Lámina de periodistas](periodistas.webp)

| Personaje | WebP cerca (bytes) | WebP lejos (bytes) | Triángulos cerca | Triángulos lejos |
| --- | ---: | ---: | ---: | ---: |
| Antonio Lobato | 113.066 | 3.804 | 14.360 | 2.040 |
| Albert Fábrega | 92.988 | 3.480 | 18.932 | 2.528 |
| Carlos Miquel | 81.188 | 2.778 | 19.170 | 2.796 |
| Pedro de la Rosa | 112.716 | 3.802 | 18.428 | 2.456 |
| Marc Gené | 102.146 | 3.530 | 18.428 | 2.456 |
| Ted Kravitz | 109.414 | 3.498 | 18.936 | 2.906 |
