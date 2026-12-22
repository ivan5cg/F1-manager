---
name: reconstruir-circuito
description: Reconstruye un circuito de Muro de Boxes sobre ortofoto (bordes, pianos, gravas, escapatorias, barreras) y lo valida con una carrera en 3D. Úsala para empezar, continuar, corregir o auditar un circuito.
---

Empieza por `npm run circuito -- estado ID` para ver por dónde va y sigue `scripts/reconstruccion/GUIA.md`.

Un circuito está terminado cuando:
- `npm run circuito -- validar ID` da 0 incidencias.
- `npm run circuito -- comprobar ID` corre la carrera sin contactos con defensas ni coches fuera de la calzada, o cada caso está explicado.
- Has mirado cada curva en planta o aérea, y las principales a bordo.
- `docs/RECONSTRUCCION-ID.md` recoge las medidas, lo estimado y lo que no se pudo comprobar.

El eje de simulación no se cambia: movería los resultados de las carreras. Las fotos no salen de `comparativas-locales/`, porque no todas las fuentes permiten redistribuirlas.
