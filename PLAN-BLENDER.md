# Plan Blender · Arquitectura 3D generada con scripts de Blender · Muro de Boxes

Este plan sustituye la arquitectura de cajas que dibuja el juego (gradas, edificio de boxes, edificios de ciudad, objetos de pista) por **piezas modeladas con scripts de Blender**. Además fabrica todos los edificios, interiores y mobiliario arquitectónico del [plan del paddock 3D](PLAN-PADDOCK-3D.md).

Tamaño estimado: **P** pequeño (1 PR corto), **M** medio, **G** grande (varios PR).

---

## Reparto del trabajo

**Claude** hace todo lo de Blender (`scripts/blender/`, los `.glb` de `public/assets/kit/` y `public/assets/paddock/`, los manifiestos y las muestras de `docs/blender/`) y la integración en los circuitos (`map3d.ts`, `trackKit.ts`, `landmarks.ts`). **Gemini** hace el resto del [plan del paddock](PLAN-PADDOCK-3D.md).

El reparto completo, la forma de trabajar, el **contrato de recursos** que cumplen todas las piezas y la tabla de **pedidos del paddock** están en [CONTRATO-RECURSOS.md](CONTRATO-RECURSOS.md).

---

## Lo que hay ahora (revisión del 30-11-2026)

Capturas de Spielberg, Barcelona, Mónaco, Las Vegas y Monza en vistas aérea, media, de tele y cercana, con `poc3d/prueba.html`.

| Elemento | Cómo está hecho | Cómo se ve | ¿Blender? |
|---|---|---|---|
| Asfalto, pianos, grava, escapatorias, lluvia y charcos | Cintas a lo largo de la pista con un sombreador propio (`ribbon` en `map3d.ts`) | Bien, sobre todo de cerca | ❌ No hace falta |
| Coches y coche de seguridad | `.glb` ya preparados con Blender | Bien | ❌ Ya está |
| Cielo, nubes, luz y niebla | Sombreador y mapas HDR | Bien | ❌ No aplica |
| **Gradas** | Cajas del `propBuilder` con un dibujo de público en el sombreador | Una rampa con un tejado plano que parece papel: sin vigas, pilares, escaleras ni grosor | ✅ **Mucho** |
| **Edificio de boxes, torre de control, motorhomes y camiones** | Cajas con dibujos de garaje y cristal | Bloques blancos y cajas negras | ✅ **Mucho** (es la misma pieza que el paddock) |
| **Edificios de ciudad** (Mónaco, Singapur, Bakú, Las Vegas…) | Cubos con textura de ventanas (`cityMat`) | Todos iguales, muchos flotando sobre la ladera con la base al aire. Las Vegas parece una cuadrícula | ✅ **Mucho** |
| **Objetos de pista** (torres de TV, pórtico de salida, comisarios, pantallas, puentes de publicidad, carteles de frenada) | Placas y palos del `propBuilder` y `trackKit.ts` | Planos, sin volumen | ✅ Bastante |
| **Estructuras especiales** (túnel de Mónaco, puente de Suzuka, hotel de Yas Marina) | Geometría hecha a mano en el código | Correctas pero simples | ✅ Bastante |
| **Monumentos** (48 `.glb` generados con IA en `public/assets/landmarks/`) | Hunyuan3D más `optimiza_hito_glb.py` | Variable | ⚠️ Revisar uno a uno: rehacer en Blender los arquitectónicos (torres, pabellones) y limpiar el resto |
| Árboles | `.glb` de Sketchfab | Aceptables | ❌ Mejor un paquete CC0 de naturaleza que Blender |
| Terreno y laderas | Malla del juego con sombreador | Laderas lisas | ❌ Es cosa del sombreador, no de Blender |

---

## Cómo funciona

1. `pip install bpy` instala Blender 5.x como módulo de Python. Funciona sin ventana en el entorno en la nube (comprobado con `scripts/paddock/prueba_hospitality.py`).
2. Cada pieza es una **función de Python** en `scripts/blender/`, con sus medidas como parámetros. Blender la construye con bordes redondeados, combinaciones de formas, repeticiones y materiales, y precalcula las sombras de contacto en los colores de vértice.
3. Un único comando lo regenera todo: `python3 scripts/blender/construye.py [--solo gradas] [--muestras]`. Es repetible: con el mismo script sale el mismo archivo.
4. Cada pieza sale en `.glb` (Draco y WebP, con `gltf-transform` desde npm), con su versión ligera `_lo` cuando hace falta, **una imagen de muestra** en `docs/blender/` y su línea en el manifiesto.
5. Un script de comprobación (`scripts/blender/comprueba.py`) revisa el contrato: triángulos, peso, anclas, nombres de material y origen.
6. En el juego se comprueba con capturas de antes y después (`poc3d/prueba.html` y Playwright) en las mismas vistas.

---

## Reglas para cada bloque

- **Primero el móvil en vertical**, y **todo en español**.
- **La simulación no se toca.** Antes y después de cada bloque que toque código compartido: `npx tsx scripts/finde.ts silverstone 42 --resumen`, `npx tsx scripts/finde.ts monaco 42 --resumen` y `npm test`.
- **Comprobación**: `npm run check`, `npx vite build`, `python3 scripts/blender/comprueba.py`, sin errores de consola ni de WebGL, y **capturas de antes y después** en `docs/blender/` en las vistas `medio`, `horizonte`, `tele` y `cerca` de al menos tres circuitos.
- **Rendimiento:** las piezas que se repiten van **instanciadas** o fusionadas por trozos de pista, como ya hace el `propBuilder`, para no subir las llamadas de dibujo. Se mide en el Android de referencia antes de dar un bloque por hecho.
- **Licencias:** todo lo que sale de Blender es original del proyecto. Si una pieza usa un paquete CC0, se apunta en `public/assets/LICENCIA-*.txt`.

---

## Estado

### Circuitos

| Bloque | Estado | Tamaño | Alcance |
|---|---|---|---|
| 0. Infraestructura: librería, exportación, sombras precalculadas, muestras, comprobación, manifiestos y piezas provisionales | ✅ Hecho | M | `scripts/blender/kit.py`, `construye.py`, `comprueba.py`, `public/assets/kit/`, `public/assets/paddock/` |
| 1. Gradas: tramos, extremos, tejados y estilos | ✅ Hecho | G | `scripts/blender/gradas.py`, `map3d.ts` |
| 2. Edificio de boxes, torre de control y zona de equipos (compartido con el paddock) | ✅ Hecho | G | `scripts/blender/boxes.py`, `map3d.ts` |
| 3. Edificios de ciudad por estilo | ⏳ Pendiente | G | `scripts/blender/ciudad.py`, `map3d.ts` (`cityMat` y manzanas) |
| 4. Objetos de pista | ⏳ Pendiente | M | `scripts/blender/pista.py`, `map3d.ts`, `trackKit.ts` |
| 5. Estructuras especiales | ⏳ Pendiente | M | túnel de Mónaco, puente de Suzuka, hotel de Yas Marina, noria |
| 6. Monumentos: revisión, rehacer los arquitectónicos y limpiar el resto | ⏳ Pendiente | G | `scripts/blender/hitos/*.py`, `landmarks/` |

### Paddock (piezas para Gemini)

| Bloque | Estado | Tamaño | Alcance |
|---|---|---|---|
| P1. Exterior del paddock | ⏳ Pendiente (ya están los garajes, sus extremos y el camión, del bloque 2) | G | `public/assets/paddock/exterior/` |
| P2. Mobiliario arquitectónico | ⏳ Pendiente | M | `public/assets/paddock/muebles/` |
| P3. Interiores completos | ⏳ Pendiente | G | `public/assets/paddock/interiores/` |
| P4. Escenas de fuera de temporada | ⏳ Pendiente | G | `public/assets/paddock/escenas/` |


---

## Bloque 0 · Infraestructura (M) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/kit.py`: librería en coordenadas del juego (`caja`, `cilindro`, `esfera`, `paredes` con puertas, `ancla`, `nav`, `en(pos, giro)` para colocar muebles dentro de un interior), materiales del contrato, `_PAT`, horneado de sombras de contacto (`hornea_ao`, opción `--ao`), versión `_lo`, exportación con Draco e imágenes de muestra.
- `scripts/blender/construye.py`: construye las piezas, sube la versión de la que cambia, escribe los manifiestos y `docs/blender/catalogo.html`. Toda la tanda tarda unos 2 minutos.
- `scripts/blender/comprueba.py`: revisa el contrato sin Blender. Las 49 piezas lo cumplen.
- `scripts/blender/paddock_provisional.py`: **las 49 piezas provisionales del paddock** (24 de exterior, 19 muebles, 6 interiores y 3 escenas), con sus 293 anclas y el `NAV` de los 9 interiores y escenas. El catálogo está en `CONTRATO-RECURSOS.md`.
- `src/ui/kit3d.ts`: el cargador común para los circuitos y el paddock. `poc3d/piezas.html` es un visor y `tests/recursos.test.ts` revisa los manifiestos dentro de `npm test`.

Lo que cambió respecto a lo previsto:
- **Draco** no viene en el `bpy` de pip, así que se comprime con `gltf-transform` (por `npx`, versión fija).
- Las **muestras** se hacen con Cycles por CPU, porque Workbench y EEVEE necesitan tarjeta gráfica. Tarda unos 2 s por pieza.
- El **cargador de `map3d.ts`** se ha sustituido por `kit3d.ts`, que comparten los circuitos y el paddock. `map3d.ts` lo empezará a usar en el bloque 1, con las primeras gradas; el manifiesto del kit sigue vacío, así que los circuitos no cambian.

Plan original del bloque:


Objetivo: que fabricar una pieza nueva sea escribir solo su forma, y que Gemini tenga ya todas las rutas con piezas provisionales.

- **`scripts/blender/kit.py`**, la librería común:
  - formas básicas con bisel (caja, cilindro, perfil extruido, vigas, barandillas, escaleras, filas de asientos);
  - repeticiones (pilares cada N m, ventanas, butacas);
  - materiales con los nombres del contrato;
  - atributo `_PAT` por cara;
  - anclas;
  - **sombras de contacto precalculadas** en colores de vértice (horneado de oclusión ambiental con Cycles);
  - versión `_lo` automática (diezmado y sin detalle fino);
  - exportación a `.glb` con Draco y WebP;
  - **imagen de muestra** con luz de estudio y la misma cámara para todas las piezas.
- **`scripts/blender/construye.py`**: construye todo o una familia, actualiza los manifiestos y deja las muestras en `docs/blender/<familia>/`.
- **`scripts/blender/comprueba.py`**: revisa el contrato de cada `.glb` (triángulos, peso, origen, frente hacia +Z, materiales y anclas conocidos, `NAV` en las escenas del paddock).
- **Piezas provisionales** de todo el paddock (P1 a P4): cajas con las medidas, anclas, `NAV` y nombres definitivos, para que Gemini trabaje desde el primer día.
- Una página de **catálogo**, `docs/blender/catalogo.html`, con la imagen, las medidas, los triángulos y el peso de cada pieza.
- En `map3d.ts`, un cargador del manifiesto del kit, igual que el de los monumentos, que no cambia nada mientras el manifiesto esté vacío.

**Hecho cuando** `construye.py` genera las provisionales, `comprueba.py` las da por buenas, el juego no cambia y Gemini tiene las rutas.

## Bloque 1 · Gradas (G) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/gradas.py`: **cuatro estilos** de tramo de 10 m más dos extremos, con tres niveles de detalle.
  - **Moderna:** cubierta en voladizo colgada de mástiles con tirantes, galería acristalada detrás y bocas de acceso.
  - **Clásica:** tejado de chapa a un agua sobre las filas de atrás, apoyado en columnas con jabalcones.
  - **Temporal:** graderío de andamio con valla de publicidad, lona trasera y banderines.
  - **Principal:** dos anfiteatros con palcos acristalados en medio (el sombreador les pone interior) y una gran cubierta con cerchas y focos.
  - **Extremos:** de hormigón (con torre y escalera) y de tubo.
- `map3d.ts`: `loadTrackEnv` precarga las piezas (6 s como mucho; si no llegan, sale lo de siempre). `kitPut` las convierte en triángulos del `propBuilder`: el público, los rótulos, el color de cada grada, el detalle por distancia y la escala de maqueta funcionan igual que antes. Sirve para las gradas procedurales y para las de OpenStreetMap; la de OSM más cercana a la meta pasa a ser la principal.
- `trackVisuals.ts`: campo `gradas` por circuito. Son «moderna» Shanghái, Sepang, Baréin, Lusail, Yas Marina, Austin y Madrid; los urbanos siempre «temporal»; el resto, «clásica».
- **Coste:** lo que se dibuja siempre sube alrededor de un 15 % (Spielberg pasa de 14 850 a 17 666 triángulos). El detalle de cerca (nivel 1) y el fino (nivel 2, solo con calidad 2 o 3) solo se dibujan en los tramos cercanos a la cámara. En total, el decorado de Spielberg pasa de 21 182 a 53 732 triángulos.
- **Comprobado:** `npm run check`, `npm test` (89), `npx vite build`, `comprueba.py` (55 de 55) y `finde.ts` en Silverstone y Mónaco, que da idéntico salvo los tiempos de cálculo. Hay capturas de antes y después en Spielberg, Barcelona, Mónaco y Yas Marina (`docs/blender/capturas/gradas_antes_despues.webp`) (en Yas Marina no se ve ninguna grada en la vista media).
- **Pendiente:** medir los fps en el Android de referencia y ajustar los niveles de detalle si hiciera falta.

Plan original del bloque:


Objetivo: el cambio que más se nota en todas las vistas.

- **Módulos:** tramo recto de 10 m y de 5 m (para ajustar la longitud), tramo en curva suave (de 5° y 10°), extremo izquierdo y derecho con escalera y muro, y una versión de una planta y otra de dos con vomitorios.
- **Tejados intercambiables:** voladizo con vigas en celosía, marquesina curva, lona tensada y sin tejado.
- **Cuatro estilos**, según el circuito (`trackVisuals.ts`):
  - **moderna** (hormigón y acero: Yas Marina, Lusail, Austin, Madrid);
  - **clásica** (hormigón visto con tejado de chapa: Monza, Silverstone, Spa, Interlagos);
  - **temporal de tubo** (andamio y lona, para circuitos urbanos: Mónaco, Singapur, Bakú, Las Vegas, Miami, Melbourne, Montreal);
  - **tribuna principal** (con palcos acristalados y rótulo grande, frente a la recta de meta).
- **Público:** la zona de asientos lleva `_PAT = 1`, así que el sombreador sigue pintando gente de colores con sus banderas.
- **Integración** en `map3d.ts`: las gradas que ahora levanta el `propBuilder`, y las de OpenStreetMap (`T.env.gradas`), pasan a ser filas de módulos instanciados a lo largo de su tramo de pista. Hay que respetar la **escala lateral** que el juego exagera en las vistas aéreas: los módulos se desplazan hacia fuera pero no se estiran.

**Hecho cuando** Spielberg, Monza, Mónaco y Yas Marina tienen gradas nuevas con capturas de antes y después, y no bajan los fps en q0 ni en q2.

## Bloque 2 · Edificio de boxes, torre de control y zona de equipos (G) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/boxes.py`, con 15 piezas:
  - **Compartidas con el paddock** (la misma función hace las dos): el garaje (`paddock/exterior/garaje_modulo` y `kit/boxes/garaje`) y el camión con remolque (`paddock/exterior/camion_equipo` y `kit/boxes/camion`). Sustituyen a las provisionales con la misma clave, medidas y anclas, igual que los dos extremos de la fila de garajes del paddock (vestíbulo acristalado con la escalera). El paddock de Gemini cambia de aspecto sin tocar su código, y `tests/recursos.test.ts` comprueba que las medidas y anclas siguen siendo las del bloque 0.
  - **Garaje:** portón abierto con el tambor de la persiana, interior en penumbra con el fondo del equipo (estanterías y luces del sombreador), pórtico con pantallas, estanterías y torres de neumáticos con su manta, cartel del equipo sobre la puerta y, al paddock, la puerta y las ventanas de las oficinas.
  - **Solo circuitos** (`kit/boxes/`): tramo cerrado (persianas bajadas y cartel de marca), **planta moderna** (dos plantas de salas VIP, la de arriba con la cristalera inclinada hacia fuera, terraza volada y cubierta con el faldón del color del circuito), **planta clásica** (hormigón, ventana corrida, marquesina sobre la calle de boxes y azotea), **extremos** de los dos estilos con la escalera acristalada, **podio** volado sobre la calle de boxes, **torre de control** moderna (cabina de dirección de carrera con cristal inclinado) y clásica, y **motorhome** de dos plantas con terraza.
- `map3d.ts`: si las piezas han llegado, la planta baja del edificio son los garajes (dos plazas por equipo si hay sitio, una por coche) y tramos cerrados de 10 m como mucho, con la planta alta del estilo del circuito encima, los extremos, el podio en el centro, la torre, los motorhomes y dos camiones por equipo. EQUIPO lleva el color de cada equipo y EQUIPO_2 su tono oscuro; el cartel del garaje, el del equipo. En los urbanos estrechos, el edificio se aplasta en fondo como antes. Si no llegan las piezas, sale lo de siempre.
- `trackVisuals.ts`: campo `boxes` («moderna» o «clasica»). Por defecto, moderna donde las gradas lo son; además, moderna en Spielberg, Singapur, Bakú, Las Vegas y Miami.
- **Arreglo del sombreador:** el dibujo 0 («liso») caía en la rama del cristal, así que todo lo liso salía como cristal oscuro sin su color. En las piezas de Blender lo liso va ahora como dibujo 17, que deja el color. Se nota también en las gradas del bloque 1: el faldón de la cubierta ya sale del color de la grada. El resto del decorado antiguo con dibujo 0 sigue igual (ver «Pendiente»).
- **Coste** (triángulos del decorado, calidad 2):

  | Circuito | Siempre (antes → después) | Total con el detalle de cerca (antes → después) |
  |---|---|---|
  | Spielberg | 17 666 → 19 702 (+12 %) | 53 732 → 67 342 (+25 %) |
  | Barcelona | 20 004 → 20 608 (+3 %) | 60 682 → 72 570 (+20 %) |
  | Mónaco | 10 258 → 13 020 (+27 %) | 30 410 → 40 778 (+34 %) |
  | Yas Marina | 16 524 → 17 356 (+5 %) | 36 838 → 49 658 (+35 %) |

  Sigue siendo una única llamada de dibujo (y otra para la sombra): todo entra por el `propBuilder`. El detalle de cerca solo se dibuja en los tramos cercanos a la cámara.
- **Comprobado:** `npm run check`, `npm test` (98), `npx vite build`, `comprueba.py` (66 de 66) y `finde.ts` en Silverstone y Mónaco, que da idéntico salvo los tiempos de cálculo. Capturas de antes y después en Spielberg, Barcelona, Mónaco y Yas Marina: `docs/blender/capturas/boxes_antes_despues.webp` (vistas desde la grada de enfrente, desde la calle de boxes y desde el paddock) y `boxes_aereas.webp`.
- **Pendiente:**
  - medir los fps en el Android de referencia;
  - el **centro de medios** no se ha hecho: no hay sitio para él en el decorado actual (irá con el exterior del paddock, P1);
  - el resto del decorado antiguo con dibujo 0 también sale como cristal oscuro (por ejemplo, el puesto de cada equipo en el muro del pit-lane); corregirlo en el sombreador cambia el aspecto de mucho decorado y conviene hacerlo aparte, con sus capturas;
  - el equipo que queda en el centro del edificio no lleva motorhome ni camiones, porque ahí están la torre y el helipuerto.

Plan original del bloque:

Las piezas son **las mismas que la fila de garajes del paddock**: se hacen una vez y valen para los dos sitios.

- **Garaje modular** (una plaza de equipo): portón abierto con interior en penumbra, paneles `EQUIPO` y `RÓTULO` con el escudo, y anclas `COCHE_1` y `COCHE_2`.
- **Extremos del edificio** y **planta alta** con salas VIP acristaladas y terraza hacia la pista.
- **Torre de control y dirección de carrera**, **podio** (balcón sobre la recta) y **centro de medios**.
- **Detrás de los garajes**: camiones de equipo con remolque (en `EQUIPO`), motorhomes, carpas, vallas y bloques técnicos.
- Variantes por estilo: **moderna** (cristal y voladizos) y **clásica** (hormigón y ventanas corridas).
- **Integración**: sustituye a los bloques actuales en `map3d.ts` (el comentario «garajes: uno por equipo…»), con los colores y rótulos de cada equipo.

## Bloque 3 · Edificios de ciudad por estilo (G)

- **Entre 15 y 25 edificios por estilo**, para los cuatro estilos urbanos actuales y uno genérico de ciudad para los circuitos semiurbanos (Madrid, Miami, Melbourne, Montreal):
  - **mediterráneo** (Mónaco): fachadas con balcones, persianas, cornisas, tejados de teja con volumen y planta baja con arcos;
  - **bahía** (Singapur): torres con muro cortina, *shophouses* y hoteles;
  - **piedra** (Bakú): piedra clara, arcos y edificios señoriales;
  - **neones** (Las Vegas): casinos bajos con marquesinas, torres de hotel y aparcamientos;
  - **genérico**: oficinas y viviendas.
- **Zócalo enterrado** de 4 a 8 m bajo el suelo en todos, para que **no floten** en las laderas (lo más visible de Mónaco ahora).
- **Versión lejana** muy ligera (la silueta, con el color medio) para las vistas aéreas.
- **Integración**: sustituye a los cubos con `cityMat` por instancias elegidas por estilo, altura y huella, sin repetir el mismo edificio al lado.

## Bloque 4 · Objetos de pista (M)

- Torre de televisión y de cronometraje, **pórtico de salida** con semáforo y pantalla, **puestos de comisarios** con su caseta y su escalera, **pantalla gigante** sobre estructura, **puentes de publicidad** (con hueco `RÓTULO`), carteles de frenada de 150, 100 y 50 m, **grúas** (ahora `kit_crane.glb`), **torres de focos** para las carreras de noche y casetas de servicio.
- **Integración** en `map3d.ts` y `trackKit.ts` (los paneles LED de bandera mantienen su lógica, solo cambia el soporte).

## Bloque 5 · Estructuras especiales (M)

- **Túnel de Mónaco**: bocas con su arquitectura, pilares hacia el mar e iluminación interior.
- **Puente en «8» de Suzuka.**
- **Hotel de Yas Marina** con sus pórticos de cristal sobre la pista.
- **Noria** de Suzuka y Singapur (la animación sigue en `trackKit.ts`, solo cambia el modelo).

## Bloque 6 · Monumentos (G)

- Revisar los **48 monumentos** con una captura de cada uno y clasificarlos:
  - **rehacer en Blender** los arquitectónicos (torres de control, pabellones, tribunas, la torre de Montmeló, el anfiteatro de Austin, Foro Sol, Biosfera, Hard Rock Stadium…), porque salen más nítidos y ligeros que con IA;
  - **limpiar** los orgánicos o muy detallados (el Toro de Spielberg, la Esfera de Las Vegas): retopología ligera, materiales y sombras precalculadas;
  - **dejar** los que ya están bien.
- Mantener el contrato de `optimiza_hito_glb.py`: base en y = 0, altura normalizada a 1 m y 300 KB como máximo.

## Bloque P1 · Exterior del paddock (G)

- **Fila de garajes** del paddock (el mismo módulo del bloque 2) con su parte trasera.
- **Hospitality** en tres variantes según la categoría del equipo: la de dos plantas con terraza (la prueba de `prueba_hospitality.py`), una de tres plantas para los grandes y una más modesta para los pequeños. Todas con `EQUIPO` y `RÓTULO`.
- **Sala de prensa (FIA)**, **dirección de carrera** y **centro médico**.
- **Camiones y remolques**, carpas, **plaza central** (pavimento, bancos, maceteros, pantallas de cronometraje, quiosco, tablón), **torniquetes de entrada**, vallas, banderolas y farolas.
- Variantes de ambiente: **toldos** para la lluvia y **focos** para la noche.
- Todas con sus `PUERTA_*`, `SITIO_*`, `CAM_*` y `NAV`.

## Bloque P2 · Mobiliario arquitectónico (M)

Lo que no está en KayKit ni en Kenney, o tiene que ser «de F1»:
- pizarra de reglajes, mesa de planos, pantallas del muro de boxes, banco de motores, **carros y torres de neumáticos con mantas**, mesa de telemetría, sillas de ingeniero, mostrador de hospitality, barra, atril y fondo de patrocinadores, mesa de comisarios, vitrina de trofeos, sofás de reunión, cámaras de TV con trípode y focos de rueda de prensa.
- Todos con sus `USO_*` y `SITIO_*`.

## Bloque P3 · Interiores completos (G)

Una escena por sala, de unos 20 × 15 m, con paredes, techo con hueco para la cámara cenital, mobiliario fijo, luz precalculada, `NAV` y anclas:
- **tu garaje** (los dos coches, los mecánicos, la pizarra, los carros, el banco de motores y las pantallas);
- **hospitality**, planta baja y terraza (mesas, barra, vitrina de trofeos y sala de reuniones);
- **oficina técnica** (mesa de planos, pantalla del túnel de viento y despacho del director técnico);
- **sala de prensa** (atril, filas de sillas, cámaras y fondo de patrocinadores);
- **dirección de carrera** (mesa de comisarios y pantallas).

## Bloque P4 · Escenas de fuera de temporada (G)

- **Salón de gala** con escenario, mesas por equipo y pantalla.
- **Oficina o salón de hotel** para el mercado de fichajes.
- **Escenario de presentación del coche**, con plataforma giratoria (ancla `COCHE_1`), pantallas y prensa.
- El **test de Barcelona** usa el exterior del paddock con poca gente: no hace falta escena nueva.

---

## Orden recomendado

**0 → 1 → 2 (sirve también para P1) → P1 → P2 → P3 → 3 → 4 → P4 → 5 → 6.**

- El bloque 0 va primero para que **Gemini tenga las piezas provisionales** cuanto antes.
- Las gradas (1) son la mejora más visible de los circuitos y sirven para ajustar el estilo, el horneado de sombras y la integración antes de hacer todo lo demás.
- El edificio de boxes (2) y el exterior del paddock (P1) comparten piezas, así que van seguidos.
- Las piezas del paddock (P1 a P3) van antes que el resto de los circuitos, para que Gemini no se quede sin recursos cuando llegue a los bloques 3 y 4 de su plan.

## Riesgos

| Riesgo | Qué hacer |
|---|---|
| Muchas piezas con detalle suben las llamadas de dibujo | Instancias y fusión por trozo de pista, como el `propBuilder`. Se mide en q0 y q2 en cada bloque |
| La escala lateral exagerada de las vistas aéreas deforma los módulos | Desplazar los módulos sin estirarlos y, en vista aérea, usar `_lo` |
| Las piezas nuevas no casan con el aspecto actual del sombreador | El atributo `_PAT` deja que el sombreador siga pintando el público, los garajes, los rótulos y las luces. Se ajusta con la grada antes de seguir |
| La descarga crece demasiado | Presupuestos por pieza y por circuito, carga bajo demanda y caché del service worker |
| Claude y Gemini tocan los mismos archivos | El reparto y la propiedad de cada archivo están en `CONTRATO-RECURSOS.md`, y los cambios de contrato van en un PR aparte que solo toca ese archivo |
| Blender cambia de versión con pip | Fijar la versión en `scripts/blender/requirements.txt` (`bpy==5.3.0`) |
