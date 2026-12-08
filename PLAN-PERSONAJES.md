# Plan · Personajes nuevos con ropa · Muro de Boxes

Sustituir los personajes del paddock (cuerpos base desnudos con la ropa pintada encima) por personajes que **ya vienen vestidos**. Con la primera persona (J2 de `docs/archivo/PLAN-PADDOCK-JUGABILIDAD.md`) los NPC se ven a la altura de los ojos y sus fallos saltan a la vista.

Estado: **sin empezar** (8-12-2026). Falta que el jugador elija el estilo y pase los ficheros (ver «Lo que hace falta»).

---

## Qué falla hoy (revisión con capturas del móvil, 8-12-2026)

Los personajes salen de *Universal Base Characters* de Quaternius (CC0): cuerpos base sin ropa. `scripts/prepara_personajes.py` les pone una paleta UV de 8 zonas (piel, equipo, equipo 2, manga baja, pantalón, zapatos, ojos y cejas) y la «ropa» es solo color sobre la piel.

| Problema | Por qué pasa | ¿Se arregla sin cambiar de personajes? |
|---|---|---|
| **Parecen desnudos con el cuerpo pintado**: se marca toda la anatomía (pecho, entrepierna) | Es un cuerpo desnudo con color encima | Solo se disimula (capa de ropa holgada sobre el torso). Es el problema de fondo |
| **Poses que quedan mal**: la de «hablar sentado» pone las manos sobre el pecho; alguno atraviesa la silla | Animaciones de la *Universal Animation Library* sobre este cuerpo | Sí: otra pose para hablar sentado y revisar las sillas |
| **Van descalzos** (periodistas en la sala de prensa) | La zona de zapatos de la paleta no se pinta en ese rol, o los pies del modelo no caen en esa zona | Sí |
| **Pelo roto**: coronilla calva y melena solo por los lados | El peinado «largo» no tapa la parte de arriba de la cabeza | Sí: peinado completo o combinarlo con uno corto |
| **Todos visten igual**: los periodistas llevan el mismo «mono» de colores que un equipo | La paleta por rol usa los colores del equipo | Sí: ropa de calle variada para periodistas e invitados |
| **Gorra con forma de cubo** | Geometría de la gorra hecha con cajas | Sí |
| **Bordes de color en dientes de sierra** (cuello, hombros, pecho) | Paleta de 8 texels con filtrado y UV de baja resolución | Sí: suavizar las fronteras |

Lo que sí funciona: proporciones, caras (correctas aunque sin expresión), manos, colocación en las salas y número de personas.

## Decisión tomada

**Camino B: cambiar a personajes vestidos** (8-12-2026), en vez de solo parchear los actuales (camino A). Los arreglos rápidos de la tabla (pies, pelo, pose, gorra) solo se hacen si B se retrasa mucho.

## Opciones de estilo (falta elegir)

| Opción | Qué es | A favor | En contra |
|---|---|---|---|
| **Semirrealista con ropa** (recomendada) | *Ultimate Modular Men Pack* y *Ultimate Modular Women Pack*, de Quaternius: 10 hombres y 10 mujeres vestidos (traje, ropa de calle, de trabajo…), cada uno en 4 piezas intercambiables, con unas 24 animaciones | Mismo autor que los actuales y el mismo tono que el resto del juego. Se acaba lo de «cuerpo pintado». Combinando piezas: jefes con traje, periodistas de calle, mecánicos con mono | Su esqueleto no es el de los actuales: o se adaptan las animaciones de la *Universal Animation Library* o se usan las suyas. La licencia solo la confirman páginas de terceros (una dice CC0): hay que verla en el paquete original |
| **Caricaturesco** | Muñecos de proporciones exageradas, vestidos y sencillos | No cae en el «valle inquietante»: de cerca se ve bien | Cambia el tono del juego. Hay que encontrar un paquete libre con ropa de oficio contemporánea (el de trajes de Quaternius para sus cuerpos base es de fantasía: armaduras, túnicas) |

## Lo que hace falta (del jugador)

1. **Elegir el estilo** (tabla de arriba).
2. **Los ficheros.** Desde el entorno en la nube no se llega a Quaternius, itch.io, Poly Pizza, Kenney ni OpenGameArt (la red lo bloquea; comprobado el 8-12-2026), y las descargas de itch.io o Google Drive piden pulsar botones en un navegador. Así que hay que descargarlos a mano (son gratis o «paga lo que quieras») en formato **glTF** y subirlos a la conversación:
   - `Ultimate Modular Men Pack` (.zip)
   - `Ultimate Modular Women Pack` (.zip)
3. **La licencia**: el fichero de licencia que viene en el .zip, o una captura de la página de descarga. Las normas del repositorio piden guardar la licencia de todo recurso de terceros (`public/assets/LICENCIA-*.txt`).

## Pasos (cuando estén los ficheros)

| Paso | Tamaño | Qué |
|---|---|---|
| **P1. Revisar** | P | Licencia; qué trae cada paquete: esqueleto, nombres de huesos, animaciones (andar, correr, parado, sentado, hablar, celebrar), piezas de ropa y triángulos (el objetivo del móvil es q2 a 60 fps con 40 personas) |
| **P2. Prueba lado a lado** | M | Una página de prueba con los personajes actuales y los nuevos juntos, en primera persona y en la sala de prensa, con capturas del móvil para decidir |
| **P3. Preparar los modelos** | G | Ampliar `scripts/prepara_personajes.py` (Python puro con numpy: no hace falta Blender) para leer los paquetes nuevos: un `.glb` por combinación de ropa o piezas intercambiables, con Draco, y el color de equipo en las prendas que lo llevan |
| **P4. Ropa por oficio** | M | Jefes con traje; ingenieros con polo del equipo; mecánicos y pilotos con mono del equipo; periodistas y fotógrafos con ropa de calle variada; invitados VIP elegantes; comisarios y FIA con su uniforme |
| **P5. Animaciones** | M | Adaptar los 14 clips que usa el juego (`AnimacionPersonaje` en `src/paddock/personajes.ts`) al esqueleto nuevo, o sustituirlos por los del paquete. Revisar las poses sentadas y las sillas |
| **P6. Sustituir en el juego** | M | `personajes.ts` (carga, paleta y accesorios como gorras, auriculares y gafas), los jefes con su ficha (`data/jefes-aspecto.json`, `jefes.ts`), la gala y el mercado de fuera de temporada. Comprobar el rendimiento en q0, q1 y q2 |

## Fuentes (búsqueda del 8-12-2026)

- [Quaternius · Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) (los actuales, CC0)
- [Quaternius · Modular Character Outfits - Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) y [su página en itch.io](https://quaternius.itch.io/modular-character-outfits-fantasy) (CC0; ropa de fantasía, no encaja)
- [Ultimate Modular Women Pack en BlenderNation Bazaar](https://bazaar.blendernation.com/listing/ultimate-modular-women-pack/) (10 personajes, 24 animaciones, uso comercial libre; no dice CC0)
- [Recopilación de terceros con el Ultimate Modular Men Pack](https://mokatunprod.itch.io/3dpixel-ultimate-animated-character-pack) (dice CC0; hay que comprobarlo en el original)
- [Todo lo CC0 de Quaternius en OpenGameArt](https://opengameart.org/content/all-cc0-uploader-quaternius)
