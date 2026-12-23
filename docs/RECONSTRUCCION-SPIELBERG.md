# Reconstrucción del Red Bull Ring

Vuelta completa en 12 tramos sobre ortofoto, con los peraltes medidos. El eje y la simulación no cambian. Los tramos se ven en la carrera al añadir `?tramos=spielberg`. Sin ese parámetro solo cambian los peraltes, los puentes de publicidad y el bosque junto a la pista de `data/visuales/spielberg.json`.

![Antes y después](visuales/spielberg/antes-despues.webp)

![Otras curvas](visuales/spielberg/curvas.webp)

## Cómo verla

Con `npm run dev`: `/vuelta.html?circuito=spielberg&metro=1385` (con `&original`, la versión anterior) o `/?tramos=spielberg` dentro del juego. Las fotos son locales. En otro equipo, `npm run circuito -- preparar spielberg` las descarga.

## Fuentes

- **Medidas**: ortofoto oficial del BEV austriaco (DOP, vuelo 2022260), de 0,2 m por píxel y con licencia CC BY 4.0. El catálogo la fecha el 7 de octubre de 2022, pero la hierba, las sombras y las obras en las gradas parecen de verano. El vuelo de 2025 (2025260) termina al norte del circuito.
- **Contraste**: Esri. A zoom 19 sirve ese mismo vuelo. A zoom 18 sirve un satélite de 0,5 m del 18 de junio de 2024, días antes del gran premio.
- **Alturas**: modelo láser de 1 m del BEV, corte de septiembre de 2025, CC BY 4.0.
- `foto.py` y `peraltes.py` leen ahora la ventana de un GeoTIFF remoto (`"cog"` en `fuentes.json`), que es como publica el BEV.
- La georreferencia, que solo usan el editor y la reconstrucción, se eligió para limitar la peor desviación entre el eje y la pista real: media 1,4 m, 95 % por debajo de 2,8 m. El ajuste automático daba menos media, pero hasta 6 m en el peor punto.

## Antes y después

| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |
|---|---|---|---|---|---|---|
| 01 · Recta de meta | 0–390 | 1,61 → 0,23 | 12,0–12,4 | 1 | 1 | 2 |
| 02 · Niki Lauda (1) | 390–720 | 1,25 → 0,24 | 11,4–14,1 | 3 | 9 | 6 |
| 03 · Subida y chicane de motos (2) | 720–1086 | 0,85 → 0,11 | 11,5–12,3 | 0 | 98 | 9 |
| 04 · Remus (3) | 1086–1551 | 1,15 → 0,16 | 11,4–14,7 | 3 | 37 | 11 |
| 05 · Bajada a Schlossgold | 1551–1899 | 1,66 → 0,09 | 11,2–11,5 | 0 | 3 | 4 |
| 06 · Schlossgold (4) | 1899–2391 | 1,65 → 0,14 | 11,1–12,3 | 3 | 5 | 10 |
| 07 · Curva 5 | 2391–2619 | 2,26 → 0,13 | 11,4–11,9 | 1 | 6 | 4 |
| 08 · Rauch (6) | 2619–2931 | 1,18 → 0,11 | 11,5–11,9 | 3 | 3 | 4 |
| 09 · Würth (7) | 2931–3168 | 2,01 → 0,14 | 11,4–12,2 | 2 | 6 | 5 |
| 10 · Curva 8 y subida a Rindt | 3168–3528 | 1,30 → 0,11 | 11,4–12,0 | 2 | 9 | 7 |
| 11 · Rindt (9) | 3528–3900 | 1,91 → 0,38 | 11,4–12,3 | 3 | 6 | 6 |
| 12 · Red Bull Mobile (10) | 3900–4317 | 1,27 → 0,16 | 11,8–14,8 | 4 | 11 | 9 |
| **Vuelta** | 0–4317 | **1,47 → 0,17** | | 25 | 194 | 77 |

- **Error de borde**: distancia lateral media a 810 marcas claras de la foto. Mediana final, 0,10 m. Mide ajuste interno, no exactitud contra el circuito real.
- 10 marcas quedan a más de 1,5 m. Son las líneas de entrada y salida de boxes, que van pintadas dentro de la pista.
- 39 guías a mano fijan los bordes en la salida de boxes, la chicane de motos y la llegada a Schlossgold.
- Las superficies de los tramos 03 y 04 incluyen los bloques de los pianos de la chicane de motos, que quedan fuera de la pista de F1 y van pintados.

## Peraltes

El modelo de 1 m basta: a lo ancho de la calzada se aparta 0,2 cm de una recta, varía 0,1° entre cortes vecinos y da el mismo desagüe de 1,4° en todas las rectas.

| Curva | Pico medido |
|---|---|
| Niki Lauda (1) | 3,8° |
| Remus (3) | 6,2° |
| Schlossgold (4) | 3,3° |
| Rauch (6) y Würth (7) | 2,2° |
| Rindt (9) | 2,1° |
| Red Bull Mobile (10) | 2,9° |

Todas caen hacia el interior. Se aplicaron con `--minimo 2`, porque con el mínimo habitual de 3° se perdían casi todas. El error medio frente a lo medido es de 1,1° y el máximo de 2,2°, porque el juego no dibuja el desagüe de las rectas. `peraltes.py` proponía en Remus dos piezas opuestas de 19° y −25°. Ahora limita el ángulo de cada pieza al pico medido.

## El carril de boxes real

Medido en la foto, en metros de vuelta del juego. No se ha tocado el carril del juego.

- **Entrada**: la línea blanca empieza a la izquierda de la pista en 3688 m, antes de Rindt. Cruza la calzada y sale por la derecha en 3880 m. El carril baja por el interior de la última curva, hasta unos 35 m de la pista, y llega a la recta hacia 4155 m. La línea de límite de velocidad está en 4238 m.
- **Muro**: va por la derecha de 4155 a unos 430 m, a 3 m del borde de la pista. Es doble hasta unos 315 m, con 2 m entre los dos muros para los puestos de mando.
- **Zona de garajes**: el carril rápido mide 3,4 m. Lo separa de la zona de trabajo una franja roja de 2,3 m. Los garajes empiezan a unos 16 m del borde de la pista.
- **Salida**: la línea de fin de límite está en 280 m. El carril, de 5 m, sigue pegado al muro y rodea Niki Lauda por dentro. Se une a la pista entre 480 y 563 m, con una línea que lo separa.
- **En el juego**: la simulación pone la entrada en 3877 m (3987 hasta diciembre de 2026) y la salida en 230 m. El carril dibujado sí sigue bastante bien el real por el interior de las dos curvas.
- La línea de salida de la foto está unos 117 m más adelante que el metro 0 del juego.

## Comprobaciones

| Aspecto | Resultado |
|---|---|
| Validación de perfiles, costuras, paso y anchuras | 12 tramos, 0 incidencias |
| Carrera completa con paradas, 3 semillas | 116 paradas, 0 contactos con defensas |
| Posiciones fuera de la calzada | 83 de 438 929. El centro del coche, como mucho a 1,5 m de la línea |
| Objetos en pista o escapatorias | 7 contactos: dos extremos de valla de un punto, los carteles de frenada de 2906 y 3818 m y un muro de boxes en 4112 m |
| Objetos delante de la primera defensa | 1 pantalla, 4 postes de luz, 1 torre de televisión y un pilar del puente de 1119 m |

Se han mirado todas las curvas en vista aérea y las principales a bordo.

## Fallos del motor, sin tocar

- **Entrada a boxes**: cada parada da un salto de unos 9 m entre 3986 y 3997 m, con el coche a 42 m de la pista. Es el mismo fallo de Suzuka y Spa.
- **Salida de boxes**: el coche de seguridad espera dentro del carril (191 m) y los coches que salen lo atraviesan.
- **Carteles de frenada** (2906 y 3818 m): se colocan sobre el asfalto de escape. No buscan sitio detrás de la defensa, como ya hacen las gradas.
- **Pilares de los puentes**: se van detrás de la primera defensa. En 2495 m eso cruza toda la grava, y el puente sale más del doble de ancho que el real.

## Estimado

- La banda blanca de la escapatoria de Remus, tomada del satélite de 2024. Es más imprecisa que el resto.
- El borde izquierdo en Niki Lauda (440–468 m) y a la salida de Rindt (3740–3825 m). Ahí la pista se abre a la escapatoria sin línea continua.
- El borde derecho de 500 a 560 m, donde se junta la salida de boxes.
- La valla izquierda de la recta de meta, en la sombra de la tribuna.
- El color de las franjas junto a la pista. En 2022 eran verdes, pintadas para MotoGP. En 2024 eran grises, así que se han puesto de asfalto.
- Tipo de cada barrera (neumáticos, TecPro o guardarraíl), por su aspecto desde arriba, y los tonos de la pintura.

## Sin comprobar

- **Cambios posteriores a junio de 2024.** No hay foto oficial más nueva que cubra el circuito.
- **Fecha exacta del vuelo láser.** El BEV solo da la fecha del mosaico. No se ha contrastado con otra fuente si la pista se reasfaltó después.
- Alturas y formas de los pianos y de las defensas. Los pianos amarillos de Niki Lauda y de la última curva no se distinguen en la foto.
- El sitio exacto del toro de acero y de las gradas del juego. No se han movido.
- No se ha contrastado con vídeo a bordo real ni medido en un móvil.
