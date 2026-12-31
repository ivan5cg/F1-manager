# Instantáneas de México con la meta de antes

Partidas a medias guardadas con el código de `main` en `ffc6650`, antes de mover la meta 231 m (31-12-2026). Las usa `tests/origen.test.ts`. **No las regeneres**: tienen que ser de entonces.

- Carrera en seco: `benchRace("mexico", 3)`, parada en cada momento (con una bandera roja y un coche de seguridad forzados).
- `lluvia`: carrera con el tiempo «frente» y semilla 4. `clasificacion`: semilla 5, en seco.
- `horas.json`: a qué hora pasó de verdad cada coche por la meta nueva en sus dos últimas vueltas, medido en aquella carrera paso a paso. `{instantánea: {coche: {vuelta: segundos}}}`.
