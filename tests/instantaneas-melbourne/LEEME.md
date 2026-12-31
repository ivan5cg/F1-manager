# Instantáneas de Melbourne con la meta de antes

Partidas a medias guardadas con el código de `main` en `ffc6650`, antes de atrasar la meta 48 m (31-12-2026). La línea de salida se ha movido con ella. Las usa `tests/origen.test.ts`. **No las regeneres**: tienen que ser de entonces.

- Carrera en seco: `benchRace("melbourne", 3)`, parada en cada momento, con una bandera roja forzada en la vuelta 15.
- `lider-entre-metas` y `entre-metas`: uno o varios coches han pasado la meta nueva y aún no la de antes. En `boxes` hay uno parado en su cajón entre las dos. En `fila-roja`, los 22 coches esperan en el pit-lane.
- `llegando-a-la-parrilla`: tras la bandera roja, con ocho coches ya en su casilla y los demás en marcha. Las cinco primeras casillas de entonces están después de la meta nueva.
- `espera-en-parrilla`: la misma carrera, con STR retrasado 1000 m a mano camino de la parrilla. El primero lleva 27,5 s parado; se guarda a mitad de los semáforos. `tras-la-espera`: 20 s después de apagarse.
- `lluvia`: carrera con el tiempo «frente» y semilla 2. `clasificacion`: semilla 5, en seco.
- `horas.json`: a qué hora pasó de verdad cada coche por la meta nueva en sus dos últimas vueltas, medido en aquella carrera paso a paso. `{instantánea: {coche: {vuelta: segundos}}}`.
