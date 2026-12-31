# Instantáneas de Miami con la meta de antes

Partidas a medias guardadas con el código de `main` en `ffc6650`, antes de mover la meta 156 m (31-12-2026). La línea de salida no se ha movido. Las usa `tests/origen.test.ts`. **No las regeneres**: tienen que ser de entonces.

- Carrera en seco: `benchRace("miami", 3)`, parada en cada momento, con una bandera roja forzada en la vuelta 14.
- `llegando-a-la-parrilla`: tras la bandera roja, con ocho coches ya en su casilla y los demás en marcha.
- `espera-en-parrilla`: la misma carrera, con ALO retrasado 1500 m a mano camino de la parrilla. PER lleva 23,5 s parado en la casilla 19, encima de la meta nueva, cuando llegan todos; se guarda a mitad de los semáforos.
- `lluvia`: carrera con el tiempo «frente» y semilla 2. `clasificacion`: semilla 5, en seco.
- `horas.json`: a qué hora pasó de verdad cada coche por la meta nueva en sus dos últimas vueltas, medido en aquella carrera paso a paso. `{instantánea: {coche: {vuelta: segundos}}}`.
