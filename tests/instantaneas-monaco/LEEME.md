# Instantáneas de Mónaco con la meta de antes

Partidas a medias guardadas con el código de `main` en `ffc6650`, antes de adelantar la meta 24 m (31-12-2026). La línea de salida se ha movido con ella. Las usa `tests/origen.test.ts`. **No las regeneres**: tienen que ser de entonces.

- Carrera en seco: `benchRace("monaco", 3)`, parada en cada momento, con una bandera roja forzada en la vuelta 21.
- `lider-entre-metas` y `entre-metas`: uno o varios coches han cerrado la vuelta y aún no han llegado a la meta nueva. En `boxes` hay uno parado en su cajón entre las dos, y en `fila-roja`, tres coches de la fila del pit-lane.
- `llegando-a-la-parrilla`: tras la bandera roja, con ocho coches ya en su casilla y los demás en marcha.
- `espera-en-parrilla`: la misma carrera, con PER retrasado 1000 m a mano camino de la parrilla. El primero lleva 25,6 s parado cuando llegan todos; se guarda durante los semáforos.
- `lluvia`: carrera con el tiempo «frente», ya con bandera roja. `clasificacion`: semilla 5, en seco.
- `horas.json`: a qué hora pasó de verdad cada coche por la meta nueva en sus dos últimas vueltas, medido en aquella carrera paso a paso. `{instantánea: {coche: {vuelta: segundos}}}`.
