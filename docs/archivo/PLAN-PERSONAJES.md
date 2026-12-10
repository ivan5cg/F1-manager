# Plan · Personajes nuevos con ropa · Muro de Boxes

Sustituir los personajes del paddock (cuerpos base desnudos con la ropa pintada encima) por personajes que **ya vienen vestidos**. Con la primera persona (J2 de `docs/archivo/PLAN-PADDOCK-JUGABILIDAD.md`) los NPC se ven a la altura de los ojos y sus fallos saltan a la vista.

Estado: **P1 a P6 hechos** (8-12-2026). Estilo elegido: los paquetes modulares de Quaternius, que el jugador da por buenos. Los modelos están preparados con paleta, normales suaves y Draco, y se pintan con 1 llamada de dibujo por persona. Cada oficio tiene ya su ropa (`src/paddock/atuendos.ts`), y los 13 clips del juego están pasados al esqueleto nuevo. Desde P6 el juego ya usa los personajes vestidos. Falta medirlo en el móvil (q2, 40 personas).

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

## Opciones de estilo (elegida: semirrealista con ropa)

| Opción | Qué es | A favor | En contra |
|---|---|---|---|
| **Semirrealista con ropa** (recomendada) | *Ultimate Modular Men Pack* y *Ultimate Modular Women Pack*, de Quaternius: 10 hombres y 10 mujeres vestidos (traje, ropa de calle, de trabajo…), cada uno en 4 piezas intercambiables, con unas 24 animaciones | Mismo autor que los actuales y el mismo tono que el resto del juego. Se acaba lo de «cuerpo pintado». Combinando piezas: jefes con traje, periodistas de calle, mecánicos con mono | Su esqueleto no es el de los actuales: o se adaptan las animaciones de la *Universal Animation Library* o se usan las suyas. La licencia solo la confirman páginas de terceros (una dice CC0): hay que verla en el paquete original |
| **Caricaturesco** | Muñecos de proporciones exageradas, vestidos y sencillos | No cae en el «valle inquietante»: de cerca se ve bien | Cambia el tono del juego. Hay que encontrar un paquete libre con ropa de oficio contemporánea (el de trajes de Quaternius para sus cuerpos base es de fantasía: armaduras, túnicas) |

## Elección y ficheros (hecho, 8-12-2026)

- **Estilo**: semirrealista con ropa, los dos paquetes modulares de Quaternius.
- **De dónde salen**: las páginas oficiales [Ultimate Modular Men Pack](https://quaternius.com/packs/ultimatemodularcharacters.html) y [Ultimate Modular Women Pack](https://quaternius.com/packs/ultimatemodularwomen.html) enlazan a carpetas públicas de Google Drive. Drive rechaza las descargas anónimas con un script («cuota superada», hasta en un `.txt`), así que se bajan desde un navegador con sesión de Google iniciada. Solo hace falta la carpeta `Individual Characters/glTF` de cada paquete (unos 6 MB comprimida cada una), más `License.txt`.
- **Licencia: CC0 1.0**, tanto en las páginas oficiales como en el `License.txt` de los dos paquetes (el de mujeres pone por error «Ultimate Modular Males» en la cabecera). Cuando entren en el repo, la licencia va a `public/assets/LICENCIA-*.txt`.
- **Los originales no se suben al repo** (pesan unos 3 MB cada `.gltf`): solo los `.glb` que genere P3.

## P1 · Qué traen los paquetes (8-12-2026)

| | Hombres | Mujeres |
|---|---|---|
| Personajes | 11: `Adventurer`, `Beach`, `Casual_2`, `Casual_Hoodie`, `Farmer`, `King`, `Punk`, `Spacesuit`, `Suit`, `Swat`, `Worker` | 10: `Adventurer`, `Casual`, `Formal` (vestido), `Medieval`, `Punk`, `SciFi`, `Soldier`, `Suit`, `Witch`, `Worker` |
| Triángulos por personaje | 5.200-11.100 (`Suit`: 7.700, con una pistola de 1.040 que sobra) | 5.900-8.000 (`Suit`: 6.500) |
| Piezas | 4 mallas con esqueleto: `Head`, `Body`, `Legs`, `Feet` (algunos traen un arma o una mochila aparte) | Igual |
| Materiales | 5-11 por personaje, **color liso sin texturas** (`Skin`, `Suit`, `Tie`, `Hair`…) | Igual |
| Esqueleto | **62 huesos, los mismos nombres en los 21 personajes** (`Hips`, `Abdomen`, `Torso`, `Chest`, `Neck`, `Head`, `Shoulder`, `UpperArm`, `LowerArm`, `Wrist`, dedos, `UpperLeg`, `LowerLeg`, `Foot`, `PT`). Las piezas de hombre y de mujer se pueden mezclar con las mismas animaciones | Igual |
| Animaciones | 24, iguales en todos: `Idle`, `Idle_Neutral`, `Walk`, `Run`, `Interact`, `Wave` y otras de pelea o disparo que no sirven | Igual |

Lo que se deduce para los pasos siguientes:

- **Faltan casi todas las animaciones del juego.** De los 14 clips (`CLIPS_PADDOCK` en `scripts/prepara_personajes.py`) solo hay equivalente para `parado` (`Idle_Neutral`), `andar` (`Walk`), `trotar` (`Run`), `interactuar` (`Interact`) y, a medias, `celebrar` (`Wave`). No hay nada para sentarse, estar sentado, hablar, agacharse ni arrodillarse a trabajar. **P5 tiene que pasar las animaciones actuales de la *Universal Animation Library* (23 huesos) al esqueleto nuevo**: los 23 huesos tienen equivalente directo, y los dedos se quedan quietos. Hay que corregir la diferencia de postura de reposo entre los dos esqueletos.
- **Rendimiento**: hoy cada persona es 1 malla con 1 material (1 llamada de dibujo). Cargados tal cual, serían 4 mallas con 2-5 materiales cada una (12-16 llamadas por persona; más de 500 con 40 personas). **P3 tiene que fundir las 4 piezas en una sola malla con una paleta de colores**, igual que ahora. Como los materiales ya son colores lisos, la paleta sale directa: cada material es un color, y la ropa de equipo es cambiar el color de `Suit`, `Body` y similares.
- **Triángulos**: 6.000-8.000 por persona; con 40 personas, unos 300.000. Hay que medirlo en q2 en P2; si no aguanta, se simplifican las caras y las manos (los dedos se llevan buena parte).
- **Estilo**: los modelos son *low poly* con caras planas y sombreado facetado (se ve en las vistas previas), más «de juguete» que los cuerpos actuales. Es justo lo que tiene que decidir P2 con capturas.
- **Ropa por oficio con lo que hay**: `Suit` (jefes, ambos sexos), `Worker` (mecánicos: chaleco y casco de obra, hay que quitar el casco y recolorear), `Casual`, `Casual_2`, `Casual_Hoodie`, `Beach` y `Formal` (periodistas, fotógrafos, invitados VIP). No hay mono de piloto ni polo de equipo: saldrán de recolorear `Swat`/`Soldier` o `Casual`. Combinando cabezas, torsos, piernas y pies entre personajes hay mucha más variedad.

## P2 · Prueba lado a lado (montada el 8-12-2026)

`personajes.html` (código en `src/ui/pruebaPersonajes.ts`). Solo funciona con `npm run dev`: lee los `.gltf` originales de `prueba-personajes/hombres/` y `prueba-personajes/mujeres/`, una carpeta que no se sube al repo (está en `.gitignore`). Para montarla en otro equipo, se copia allí la carpeta `glTF` de cada paquete. Para verla en el móvil: `npx vite --host` y abrir `http://<IP del PC>:5173/personajes.html` en la misma wifi.

- **Fila**: cada uno de los 9 roles con el cuerpo de ahora (izquierda) y su equivalente nuevo (derecha), a la altura de los ojos. Al fondo, los 21 personajes nuevos tal cual.
- **Cara a cara** (◀ ▶): cada pareja a 1,9 m y a la altura de los ojos, como en primera persona.
- **Andar**: todos andan (los nuevos con su propio `Walk`).
- **Carga**: añade 36 personajes de ahora y 40 nuevos, para ver llamadas de dibujo y fps.
- Los nuevos se escalan a la altura media de los de ahora y usan el mismo acabado del material (rugosidad 0,72, metal 0,08). Se ocultan las armas que traen algunos.

Equivalencias de la prueba, con colores de equipo donde toca: jefe → `Suit` (corbata del equipo); piloto → `Soldier` de mujer recoloreado de mono; ingeniero → `Casual_2` con polo del equipo; mecánico → `Worker` recoloreado; periodista → `Casual` de mujer; fotógrafo → `Casual_Hoodie`; VIP → `Formal` con vestido azul; comisario → `Swat` en blanco y azul; FIA → `Suit` de mujer.

**Lo que se ve en el PC** (capturas en el panel de vista previa, 8-12-2026):

- **Se acaba el «cuerpo pintado»**: los nuevos llevan ropa con volumen, cuello, corbata y calzado. La diferencia es enorme sobre todo en la piloto y la periodista, que hoy parecen desnudas con el cuerpo de colores.
- **Estilo**: las caras son planas y facetadas, más «de juguete», pero a 1,9 m se leen mejor que las de ahora, y el pelo está completo.
- **Rendimiento**: **los nuevos pesan menos triángulos que los de ahora**: 6,5 mil por persona frente a 16,3 mil. Lo que se dispara son las llamadas de dibujo: 10,2 por persona frente a 2,6 (con 45 + 70 personas, unas 1.860 llamadas contando las sombras). En P3 se arregla fundiendo las piezas en una malla con paleta.
- **Decisión del jugador (8-12-2026)**: le convencen los personajes nuevos, aunque los ve «demasiado low poly».

**Suavizado (probado el 8-12-2026, botón «Suavizar»)**: casi todo el aspecto *low poly* venía de las **normales planas** (cada cara se ilumina aparte). Recalculándolas suaves, pero manteniendo las aristas de más de 70° (`toCreasedNormals`), la ropa y la piel se ven lisas, **sin añadir ni un triángulo**. Lo que queda anguloso es la silueta: la mandíbula, la nariz y los mechones de pelo.

- **P3 lo hace al preparar los modelos**: normales suaves con ángulo de arista, calculadas en Python y guardadas en el `.glb` (con la malla indexada, sin duplicar vértices como hace `toCreasedNormals`).
- **Si después sigue pareciendo poco**: subdividir solo la cabeza (unos 2.500 triángulos que pasarían a unos 10.000) redondea cara y pelo. Cada persona quedaría en unos 14.000 triángulos, todavía menos que los 16.300 de ahora. Es más trabajo y hay que verlo, porque los mechones de pelo pueden quedar como borrones. Solo si hace falta.

**Cambios de casting para P4**: el `Swat` como comisario parece un antidisturbios (mejor un `Suit` o `Casual_2` en los colores de la FIA). Al mecánico hay que quitarle el casco de obra (va en la malla de la cabeza, con su propio material: se puede separar por material). El `Soldier` como piloto queda bien de lejos, pero el chaleco táctico se nota: estaría mejor un mono hecho con `Casual` + `Legs` de otro personaje.

## P3 · Modelos preparados (hecho, 8-12-2026)

`scripts/prepara_personajes_modulares.py` (Python con numpy, sin Blender):

```bash
python scripts/prepara_personajes_modulares.py --hombres prueba-personajes/hombres --mujeres prueba-personajes/mujeres
```

Genera en `public/assets/paddock/personajes/`:

| Fichero | Qué lleva | Peso |
|---|---|---|
| `ropa_hombre.glb` | Esqueleto de 62 huesos y 36 piezas (cabeza, torso, piernas y pies de `Adventurer`, `Beach`, `Casual_2`, `Casual_Hoodie`, `Farmer`, `Punk`, `Suit`, `Swat` y `Worker`); 57.600 triángulos en total | 726 KB con Draco |
| `ropa_mujer.glb` | Lo mismo con 32 piezas (`Adventurer`, `Casual`, `Formal`, `Punk`, `SciFi`, `Soldier`, `Suit` y `Worker`); 52.800 triángulos | 689 KB con Draco |
| `ropa.json` | Cada pieza con sus triángulos y los colores que usa; la paleta de cada sexo (nombre del material original y color); clips, pesos y hashes | |

- **Esqueleto compartido**: los 11 hombres tienen exactamente el mismo esqueleto (mismos huesos y matrices de reposo), y las 10 mujeres también. Por eso las piezas de un mismo sexo se combinan libremente: el mecánico de la prueba lleva la cabeza de `Casual_2` y el torso, las piernas y los pies de `Worker` (así no lleva casco de obra).
- **Paleta**: cada material del original es un color liso con nombre (`Skin`, `Suit`, `Tie`, `Hair`, `Worker_Vest`…). Cada material de cada pieza pasa a una casilla de una paleta de 128 por sexo (100 casillas en hombres y 96 en mujeres; al principio era una por material, 64 de ancho, y se cambió en P4), y U apunta a su casilla. Para recolorear se cambia el color de esa casilla: `Body:Tie` a color de equipo, `Skin` a otro tono de piel, `Head:Hair` a otro pelo…
- **Normales suaves** con aristas de más de 70°, calculadas en el script, con la malla indexada y soldada (44.000 vértices para 57.600 triángulos en hombres).
- **Se descartan** las armas, la mochila y los personajes de fantasía o ciencia ficción (`King`, `Spacesuit`, `Witch`, `Medieval`).
- **Clips**: al principio iban los 6 propios del paquete que podían servir (`Idle_Neutral`, `Walk`…). Desde P5 van, en su lugar, los 13 del juego pasados a este esqueleto (ver «P5»).

**Montaje en el juego** (probado en `personajes.html`, botón «Nuevos: P3»): se clona la escena del `.glb` con `SkeletonUtils.clone`, se funden las geometrías de las 4 piezas con `mergeGeometries` (con caché por combinación) y se ponen en una sola `SkinnedMesh` con un `MeshStandardMaterial` cuya textura es la paleta de 128x1 (`NearestFilter`, sRGB). Resultado: **1 llamada de dibujo y 6.400 triángulos por persona**, frente a 2,6 llamadas y 16.300 triángulos de los personajes de ahora. Con la carga puesta (45 de ahora, 49 de P3 y los 30 originales al fondo), 750 llamadas en lugar de 1.860. Las animaciones funcionan con la malla fundida.

## P4 · Ropa por oficio (hecho, 8-12-2026)

`src/paddock/atuendos.ts`, puro (sin Three.js): `atuendoPara(opciones)` devuelve las 4 piezas (cabeza, torso, piernas y pies) y los colores de una persona según rol, sexo, colores del equipo y semilla. Con la misma semilla sale siempre lo mismo. `coloresPaleta(paleta, atuendo)` convierte eso en los colores de la paleta, casilla a casilla. Test en `tests/paddock-atuendos.test.ts`: piezas que existen y en su orden, ninguna cabeza con casco o gorro, cada color apunta a un material que esa prenda tiene (ya cazó una errata), determinismo, variedad y color de equipo en el mono.

**Cambio en P3**: la paleta pasa a tener **una casilla por material de cada pieza** (`Suit_Body:Black` y `Suit_Legs:Black` son distintas), 128 de ancho: 100 casillas en hombres y 96 en mujeres. En el original, chaqueta, pantalón y zapatos del traje de mujer comparten el material `Black`, y no se podían pintar por separado. Los colores se dan como `Parte:Material` (solo esa prenda) o `Material` (todas).

| Rol | Hombre | Mujer | Colores |
|---|---|---|---|
| Jefe | `Suit` o, con ropa «polo» o «camisa», camiseta `Casual_2` y pantalón de traje; con barba, cabeza de `Adventurer` | `Suit`, o `Casual` con pantalón de traje | Según la ficha (`ropaJefe`): chaqueta del equipo, chaleco oscuro con corbata del equipo, polo del equipo o camisa blanca |
| Piloto | Sudadera de `Casual_Hoodie` y pantalón largo de `Casual_2`: mono de manga larga | `SciFi` completo (chaqueta y pantalón con paneles): queda como un mono de carreras | Color del equipo, detalles en el secundario, botas oscuras o blancas |
| Mecánico | `Worker` sin la cabeza del casco | `Worker` sin casco | Camisa y chaleco del equipo, franjas en el secundario, pantalón oscuro |
| Ingeniero | Camiseta `Casual_2` y pantalón de traje | Camiseta `Casual` y pantalón de traje | Polo del equipo, pantalón oscuro |
| Periodista | Camiseta, sudadera, camisa de `Beach` o traje sin corbata, con vaqueros | Camiseta `Casual` o chaqueta `Suit` con vaqueros | Ropa de calle variada (10 colores) y 5 tonos de vaquero |
| Fotógrafo | Como el periodista o, el 70 %, el chaleco de bolsillos de `Adventurer` | Lo mismo, con el chaleco sobre vaqueros | |
| VIP | Traje de un tono elegante y corbata del equipo anfitrión | Vestido `Formal` (70 %) o traje | Burdeos, azul noche, negro, crudo… |
| Comisario | `Worker` en naranja de alta visibilidad con franjas amarillas | Igual | Pantalón azul marino |
| FIA | Traje azul marino con corbata celeste | Traje azul marino | |

Las cabezas de figurantes salen de las que no llevan casco ni gorro: hombre `Suit`, `Casual_2`, `Casual_Hoodie` y `Beach`; mujer `Suit`, `Casual`, `Formal`, `Soldier` y `Adventurer`. La piel sale de 6 tonos y el pelo de los figurantes es sobre todo castaño, moreno o rubio (canas, 1 de cada 8). Los jefes conservan los de su ficha.

**Prueba** (`personajes.html`): las parejas usan `atuendoPara`. Detrás de cada una hay 3 variantes del mismo rol (vista «Variantes» con ◀ ▶), y el botón «Equipo» cambia entre 5 combinaciones de colores. Revisadas una a una en el PC. Arreglos que salieron de la revisión: el piloto llevaba bermudas (las piernas de `Casual_Hoodie` son cortas), la fotógrafa iba en pantalón corto de excursión y había demasiadas canas.

**Para P6**: la ficha de los jefes también tiene `pelo` (corto, rapado, largo), `gafas` y `complexion`. De momento solo se usan `barba`, `piel`, `peloColor`, `genero` y `ropaJefe`. Las gafas y los accesorios (gorras, auriculares, pase) de `personajes.ts` habrá que colgarlos del hueso `Head` del esqueleto nuevo.

## P5 · Animaciones (hecho, 8-12-2026)

Los paquetes modulares no traen casi ninguna animación del juego, así que `scripts/prepara_personajes_modulares.py` **pasa los 14 clips de `animaciones.glb` (Universal Animation Library, 23 huesos) al esqueleto nuevo de 62 huesos** y los guarda en `ropa_hombre.glb` y `ropa_mujer.glb`, con los mismos nombres: `parado`, `andar`, `andar_formal`, `trotar`, `hablar`, `sentarse`, `sentado`, `sentado_hablar`, `levantarse`, `mecanico`, `agachado`, `interactuar` y `celebrar`. `pose_t` solo sirve de referencia. Los clips propios del paquete se quitan. Con todo, los dos `.glb` pesan menos que antes: 651 y 617 KB.

Cómo funciona:

- **Postura de referencia común**: el clip `pose_t` del esqueleto viejo y la postura de enlace del nuevo (sacada de las `inverseBindMatrices`) son la misma T. Los brazos, las piernas y el tronco apuntan en las mismas direcciones, con menos de 0,15 de diferencia en el vector unitario.
- **Rotaciones**: cada hueso nuevo gira en el mundo lo mismo que su equivalente viejo respecto a la T (`R_nuevo(t) = R_viejo(t) · R_viejo(T)ᵀ · R_nuevo(enlace)`). Equivalencias en `MAPA_HUESOS`: `DEF-hips` → `Body`, las tres vértebras → `Abdomen`, `Torso` y `Chest`, y cuello, cabeza, hombros, brazos, manos (`Wrist`), muslos, espinillas y pies.
- **Cadera**: se desplaza como la vieja, escalada por la altura de la cadera (0,865 m en hombre y 0,974 m en mujer, frente a 0,917 m). Así se mantiene la altura del asiento.
- **Pies**: en el esqueleto nuevo son de IK (cuelgan de `Root`, no de la pierna). Se colocan al final de la espinilla, con el giro del pie viejo.
- **Reposo**: los nodos del original estaban en el primer fotograma de una de sus animaciones. Ahora se guardan en la postura de enlace, para que lo que no se anima (`Hips`, dedos y polos de IK) quede en su sitio.
- **`sentado_hablar`**: en el original lleva las manos juntas sobre el pecho, uno de los fallos de la revisión. Ahora toma los brazos de `sentado` (manos en los muslos), y la cabeza y el tronco siguen los de hablar (`BRAZOS_DE`).

**Revisado en `personajes.html`** (botón «Clip», encuadre de cuerpo entero con la pareja): los 13 clips salen con la misma postura que los personajes de ahora, en hombre y en mujer, y la altura al sentarse coincide. Las diferencias en las capturas son de fase (los dos no arrancan a la vez). `tests/paddock-atuendos.test.ts` comprueba que los dos `.glb` traen los 13 clips.

**Pendiente para P6**: las sillas de los interiores se colocaron para el esqueleto viejo. Hay que verlas con los nuevos a la escala del juego. Los dedos quedan rectos, como en la T, porque los clips viejos no los mueven. Si se notan, se pueden curvar un poco en la postura de reposo.

## P6 · En el juego (hecho, 8-12-2026)

`src/paddock/personajes.ts` usa ya los personajes vestidos en todo el paddock: plaza, interiores, gala y mercado de fuera de temporada, porque todos pasan por `GestorPersonajes`.

- **Carga**: `cargarRecursosPersonajes()` lee `ropa.json` y los dos `ropa_<sexo>.glb` (1,3 MB en total, frente a los 1,7 MB que cargaban cuerpos, peinados y animaciones).
- **Montaje** (`construirModelo`): `atuendoPara()` elige piezas y colores, se clona la escena del sexo y se funden las 4 piezas en una geometría compartida por combinación (caché de módulo `geoFundidas`, con la esfera de recorte un 25 % más holgada). Se pinta con una paleta de 128x1 por combinación de colores (`materialRopa`, con caché). Las mujeres se escalan al 95 % (en el paquete miden lo mismo que los hombres) y la complexión de los jefes se aplica encima.
- **Pelo**: viene en la cabeza, así que se quitan los peinados y la barba sueltos. El color de la ficha solo cuenta en jefes y en el avatar; los figurantes usan el del atuendo, con canas solo de vez en cuando (~14 %, comprobado con 400 periodistas).
- **Accesorios**: cuelgan de `Head`, `Chest` y `WristR` del esqueleto nuevo. `GLTFLoader` quita el punto de los nombres de nodo, así que «Wrist.R» se busca como `WristR`. La gorra, los auriculares y los dos tipos de gafas se rehicieron a la medida de las cabezas nuevas, que son más grandes (coronilla a 0,24-0,29 m del hueso, ojos a 0,11 m, cara a 0,12-0,13 m por delante). El pase, la cámara y el micrófono valen tal cual.
- **Primera persona**: la cabeza del avatar se oculta encogiendo el hueso `Head`.
- **Respaldo**: el procedural de cajas, mientras carga o en Node, no cambia.
- **Retirados**: `cuerpo_hombre.glb`, `cuerpo_mujer.glb`, `pelos.glb` y `manifest.json`. `animaciones.glb` se queda como fuente de los clips para `prepara_personajes_modulares.py`, y `prepara_personajes.py` queda como histórico.

**Comprobado en el PC**:

- Avatar en primera y tercera persona.
- Muestra de roles con sus accesorios: gorra en pilotos, auriculares en ingenieros y mecánicos, gafas, pase, cámara y micrófono.
- Sala de prensa: los periodistas se sientan bien en sus sillas, sin atravesarlas, y los pilotos están en la mesa.
- `personajes.html`: los personajes del juego salen a **2,2 llamadas de dibujo y 6.500 triángulos por persona**, accesorios incluidos, frente a 2,6 llamadas y 16.300 triángulos de los anteriores.

**Sin comprobar**: los FPS en el móvil (q0, q1 y q2 con 40 personas); el panel de vista previa del PC está en segundo plano y no da FPS fiables. Tampoco la gala ni el mercado de fuera de temporada, aunque usan el mismo código.

**Ideas si hace falta** después de probarlo en el móvil:

- curvar un poco los dedos en reposo (los clips no los mueven);
- subdividir solo la cabeza si se ve demasiado *low poly*;
- un LOD con menos triángulos para los que están lejos.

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
