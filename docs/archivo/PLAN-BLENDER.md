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
| 3. Edificios de ciudad por estilo | ✅ Hecho (3a, las calles, y 3b, las manzanas lejanas) | G | `scripts/blender/ciudad.py`, `map3d.ts` (`cityMat` y manzanas) |
| 4. Objetos de pista | ✅ Hecho (4a, lo que monta `map3d.ts`, y 4b, lo de `trackKit.ts`) | M | `scripts/blender/pista.py`, `map3d.ts`, `trackKit.ts` |
| 5. Estructuras especiales | ✅ Hecho | M | túnel de Mónaco, puente de Suzuka, hotel de Yas Marina, noria |
| 6. Monumentos: revisión, rehacer los arquitectónicos y limpiar el resto | ✅ Hecho (6a, 6b y 6c) | G | `scripts/blender/hitos.py`, `landmarks/` |

### Paddock (piezas para Gemini)

| Bloque | Estado | Tamaño | Alcance |
|---|---|---|---|
| P1. Exterior del paddock | ✅ Hecho | G | `scripts/blender/exterior.py`, `public/assets/paddock/exterior/` |
| P2. Mobiliario arquitectónico | ✅ Hecho | M | `public/assets/paddock/muebles/` |
| P3. Interiores completos | ✅ Hecho | G | `public/assets/paddock/interiores/` |
| P4. Escenas de fuera de temporada | ✅ Hecho | G | `scripts/blender/escenas.py`, `public/assets/paddock/escenas/` |


---

## Bloque 0 · Infraestructura (M) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/kit.py`: librería en coordenadas del juego (`caja`, `cilindro`, `esfera`, `paredes` con puertas, `ancla`, `nav`, `en(pos, giro)` para colocar muebles dentro de un interior), materiales del contrato, `_PAT`, horneado de sombras de contacto (`hornea_ao`, opción `--ao`), versión `_lo`, exportación con Draco e imágenes de muestra.
- `scripts/blender/construye.py`: construye las piezas, sube la versión de la que cambia, escribe los manifiestos y `docs/blender/catalogo.html`. Toda la tanda tarda unos 2 minutos.
- `scripts/blender/comprueba.py`: revisa el contrato sin Blender. Las 49 piezas lo cumplen.
- `scripts/blender/paddock_provisional.py`: **las 49 piezas provisionales del paddock** (24 de exterior, 19 muebles, 6 interiores y 3 escenas), con sus 293 anclas y el `NAV` de los 9 interiores y escenas. Ya no existe: todas las piezas buenas las sustituyeron (la última, P4). El catálogo está en `CONTRATO-RECURSOS.md`.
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
- **Rendimiento:** validado en el Android de referencia (gama alta): los fps no bajan.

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
- **Dibujo liso de las piezas:** en `PROP_FB` de `map3d.ts` el dibujo 0 («liso») cae en la rama del cristal, así que todo lo liso sale como cristal oscuro sin su color. Las piezas de Blender lo esquivan con el dibujo 17, que deja el color (se nota también en las gradas del bloque 1: el faldón de la cubierta ya sale del color de la grada). El arreglo para todo el decorado antiguo pasa al bloque 4.
- **Coste** (triángulos del decorado, calidad 2):

  | Circuito | Siempre (antes → después) | Total con el detalle de cerca (antes → después) |
  |---|---|---|
  | Spielberg | 17 666 → 19 702 (+12 %) | 53 732 → 67 342 (+25 %) |
  | Barcelona | 20 004 → 20 608 (+3 %) | 60 682 → 72 570 (+20 %) |
  | Mónaco | 10 258 → 13 020 (+27 %) | 30 410 → 40 778 (+34 %) |
  | Yas Marina | 16 524 → 17 356 (+5 %) | 36 838 → 49 658 (+35 %) |

  Sigue siendo una única llamada de dibujo (y otra para la sombra): todo entra por el `propBuilder`. El detalle de cerca solo se dibuja en los tramos cercanos a la cámara.
- **Comprobado:** `npm run check`, `npm test` (98), `npx vite build`, `comprueba.py` (66 de 66) y `finde.ts` en Silverstone y Mónaco, que da idéntico salvo los tiempos de cálculo. Capturas de antes y después en Spielberg, Barcelona, Mónaco y Yas Marina: `docs/blender/capturas/boxes_antes_despues.webp` (vistas desde la grada de enfrente, desde la calle de boxes y desde el paddock) y `boxes_aereas.webp`.
- **Rendimiento:** validado en el Android de referencia (gama alta): los fps no bajan.
- **Zona de la FIA (05-12-2026).** Cerrados los dos pendientes del bloque: el centro de medios no tenía sitio y el equipo
  del centro del edificio se quedaba sin motorhome ni camiones porque ahí estaban la torre y el helipuerto.
  - `boxes.py`: pieza nueva **`kit/boxes/centro_medios`** (26 × 14 m, 410 triángulos, 14 KB). Planta baja con el vestíbulo
    acristalado, primera planta con la sala de trabajo de los periodistas tras una cristalera corrida con lamas, cubierta
    volada con el faldón del color del circuito, el rótulo de FORMULA 1 y, en la cubierta, tres parábolas, el cuarto de
    equipos y el mástil. Una sola pieza para los dos estilos: blanco y cristal, como las torres.
  - `map3d.ts`: la torre de control, el helipuerto detrás de ella y el centro de medios a su lado van juntos **al final
    del paddock**, pasado el último equipo, como en Montmeló o Spielberg. Se prueba primero hacia la salida de boxes y,
    si la torre no cabe, hacia la entrada. Así **los 11 equipos** llevan su motorhome y sus dos camiones. Si la zona no
    cabe en ninguno de los dos extremos, la torre y el helipuerto vuelven al centro como antes (y el equipo de en medio
    se queda sin motorhome). En los urbanos no hay helipuerto, como antes. Para las pruebas, `DBG.objs.fia` dice dónde
    quedó cada pieza.
  - Dónde queda: hacia la salida en 21 circuitos y hacia la entrada en Austin, Bakú, Las Vegas y Zandvoort. Sin centro
    de medios (no cabe) en Miami, Nürburgring, Spa y Yas Marina. Hungaroring, Yeda, Monza, Portimão y Suzuka no caben
    en ningún sitio y siguen sin torre de Blender, igual que antes; Mónaco tampoco la lleva (boxes invertidos).
  - **Comprobado:** `npm run check`, `npm test` (187), `comprueba.py` (191 de 191) y `finde.ts` en Silverstone y Mónaco,
    idéntico salvo los tiempos de cálculo. Capturas de antes y después en Spielberg, Barcelona y Silverstone:
    `docs/blender/capturas/fia_antes_despues.webp`.

Plan original del bloque:

Las piezas son **las mismas que la fila de garajes del paddock**: se hacen una vez y valen para los dos sitios.

- **Garaje modular** (una plaza de equipo): portón abierto con interior en penumbra, paneles `EQUIPO` y `RÓTULO` con el escudo, y anclas `COCHE_1` y `COCHE_2`.
- **Extremos del edificio** y **planta alta** con salas VIP acristaladas y terraza hacia la pista.
- **Torre de control y dirección de carrera**, **podio** (balcón sobre la recta) y **centro de medios**.
- **Detrás de los garajes**: camiones de equipo con remolque (en `EQUIPO`), motorhomes, carpas, vallas y bloques técnicos.
- Variantes por estilo: **moderna** (cristal y voladizos) y **clásica** (hormigón y ventanas corridas).
- **Integración**: sustituye a los bloques actuales en `map3d.ts` (el comentario «garajes: uno por equipo…»), con los colores y rótulos de cada equipo.

## Bloque 3 · Edificios de ciudad por estilo (G)

**3a hecho (30-11-2026): las calles.** Lo que hay:
- `scripts/blender/ciudad.py`: **60 edificios** (`kit/ciudad/<estilo>_NN`), 15 por estilo, con el color del edificio en `ACENTO` (el juego lo elige de la paleta de la ciudad) y el dibujo de la fachada en `_PAT` (el sombreador pinta ventanas, tiendas, persianas y balcones):
  - **mediterráneo** (Mónaco): casas de 2 a 6 pisos con balcones corridos o alternos o con impostas, pilastras, cornisa y tejado de teja a cuatro aguas (material de fábrica nuevo `TEJA`) o azotea con casetón, depósito y macetas;
  - **bahía** (Singapur): torres de muro cortina con podio o con corona (marco, franja de luz y jardín en altura) y shophouses de dos o tres pisos con soportal y alero de teja;
  - **piedra** (Bakú): edificios señoriales de 2 a 5 pisos con balaustradas, pilastras, cornisa y azotea o mansarda con buhardillas, y torres de cristal con remate inclinado;
  - **neones** (Las Vegas): hoteles casino (marquesina con luz, cartel corrido y torre recta o escalonada con corona de luz y cartel vertical) y aparcamientos en altura.
  Entre 62 y 620 triángulos y entre 4 y 14 KB cada uno (unos 130 KB por estilo); el zócalo baja a y = −2,5 (`enterrado`).
- **Las alturas no se estiran:** cada pieza se pone con su altura de verdad (`datos.H`), y las que no son torres miden lo que la planta baja de 4 m y los pisos de 3,1 m del sombreador de fachadas, así que balcones, impostas y cornisas caen en los forjados que dibuja. Los detalles van en bandas horizontales que aguantan que la pieza se estire a lo largo (y lo comprueba `tests/recursos.test.ts`).
- `map3d.ts`: en los circuitos urbanos se cargan solo las piezas de su estilo (`loadCityTemplates`) y cada hueco de la calle lleva el edificio que mejor encaja con la altura buscada, sin repetir el de al lado (en Singapur, shophouses en las curvas del casco antiguo y torres en los bulevares; en Bakú, piedra y alguna torre de cristal). Entran por el propBuilder con `kitPut`, con un zócalo de 7 m, retranqueados lo que vuelan sus balcones y marquesinas. El azar de la ciudad es el mismo que antes (las manzanas de detrás no cambian de sitio por esto). Si no llegan las piezas, sale lo de siempre.
- **Manzanas lejanas:** su zócalo baja de 3 a 8 m (`CITY_ZOC`), para que no floten en las laderas de Mónaco; el sombreador mide las alturas desde el suelo, así que las ventanas no se mueven.
- **Coste** (vista horizonte, calidad 2): las llamadas de dibujo no cambian y los triángulos de toda la escena suben entre un 1 y un 4 %; los vértices del decorado suben bastante, porque hay más edificios en la calle y con más volumen: Mónaco de 122 000 a 192 000, Singapur de 187 000 a 248 000, Bakú de 151 000 a 232 000 y Las Vegas de 207 000 a 434 000. Medido después en el Android de referencia: rendimiento perfecto en máxima calidad (1-12-2026).
- **Comprobado:** `npm run check`, `npm test`, `npx vite build`, `comprueba.py` y `finde.ts` en Silverstone y Mónaco (idéntico salvo los tiempos de cálculo). Capturas de antes y después: `docs/blender/capturas/ciudad_antes_despues.webp`.

**3b hecho (30-11-2026): las manzanas lejanas.**
- `ciudad.py`: **16 siluetas** (`kit/ciudad/lejana_<estilo>_N`, cuatro por estilo) de 24 a 36 triángulos: bloque con ático retranqueado, en L, con torreón, podio y torre, torre escalonada, con corona, torre-lámina y bloque con mansarda. Van en una caja de 20 × 20 × 20 m que el juego normaliza a la de 1 × 1 × 1 de los cubos (`datos.alta`: solo para manzanas de más de 25 m).
- `map3d.ts`: las manzanas a menos de 250 m de la pista llevan una de las siluetas de su estilo (una instancia por manzana, una malla instanciada por silueta, con sombra), pintadas con el mismo sombreador de siempre (`cityMat`: fachada, cristal, neones o piedra según el estilo, y cubierta arriba). Una de cada cuatro sigue siendo un bloque sencillo con su tejado, y en Mónaco las de teja a dos aguas se quedan como estaban (su tejado es lo que más se ve desde arriba). Las de más lejos siguen siendo cubos.
- **Coste:** cuatro mallas instanciadas más (8 llamadas de dibujo contando la sombra: Mónaco 84 → 92 en la vista aérea); los triángulos no cambian de forma apreciable (las siluetas tienen 24-36 frente a los 12 del cubo, y solo en las cercanas).
- Capturas de antes y después desde el aire: `docs/blender/capturas/ciudad_lejana.webp`.
- El estilo «genérico» para los semiurbanos (Madrid, Miami, Melbourne y Montreal) no se ha hecho: esos circuitos no tienen calles con edificios ni manzanas.

Plan original del bloque:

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

**4a hecho (30-11-2026): lo que monta `map3d.ts`.** Lo que hay:
- `scripts/blender/pista.py`: **7 piezas** (`kit/pista/`), de 132 a 770 triángulos y de 4 a 19 KB:
  - **torre de televisión**: fuste de celosía (el sombreador le hace huecos de verdad de cerca), plataforma con canto del color del circuito, barandilla, cámara con su operador, toldo, caseta de equipos al pie y escalera de gato con jaula;
  - **puesto de comisarios**: plataforma de hormigón con escalones, cabina con el peto naranja, cubierta inclinada, mostrador con el teléfono, caja de banderas y extintor;
  - **torre de focos** (carreras de noche): mástil de celosía troncocónico, brazo volado con tirante y un cajón de focos inclinado hacia la pista que se enciende de noche;
  - **puente de publicidad**: dos pilares con la escalera acristalada y un tablero que el juego estira de uno a otro (rótulos por las dos caras, pasarela acristalada, cubierta y focos que iluminan los rótulos);
  - **pórtico de salida**: pilares de dos montantes, viga cajón con el canto del color del circuito, viga de celosía encima, panel central y las cinco cajas de luces con visera, donde siguen encendiéndose las luces de siempre;
  - **soporte de los carteles de frenada** (150, 100 y 50 m): marco, patas, riostras y chapa de atrás.
- `map3d.ts`:
  - la torre de tele, los comisarios, los focos y los pilares del puente entran por el `propBuilder` con `kitPut`. El tablero del puente entra con una función nueva, `kitSpan`, que lo estira de orilla a orilla y repite el rótulo cada 10 m o así;
  - el sitio de cada objeto lo sigue decidiendo la forma de siempre (`swapAdd`), y la pieza de Blender la sustituye solo si también cabe. Así las casas de la calle y el resto del decorado no cambian de sitio (con la pieza nueva, en Singapur entraba una torre de tele más y movía toda la calle). En los circuitos revisados solo una pieza se queda con la forma de siempre (una en Bakú);
  - las piezas que asoman hacia la pista van un poco retranqueadas (los pilares del puente 1 m, la torre de tele 0,4 m y los comisarios 0,35 m), porque en las vistas aéreas el decorado crece y no deben pisar la pista;
  - el pórtico y el soporte de los carteles van en mallas propias a escala real (`kitGeo`). El pórtico se estira al ancho de cada pista sin tocar los pilares ni las luces;
  - si no llegan las piezas, sale lo de siempre.
- **Arreglo del sombreador:** en `PROP_FB`, el dibujo 0 («liso») ya no cae en la rama del cristal: lo liso del decorado antiguo sale con su color y no como cristal oscuro.
- **Coste** (calidad 2):
  - las llamadas de dibujo suben 2 (el soporte de los carteles y su sombra);
  - los triángulos de toda la escena suben entre un 0,5 y un 2 %;
  - los vértices del decorado suben: Spielberg de 202 000 a 208 000, Monza de 227 000 a 239 000 y Singapur de 248 000 a 316 000 (nueve torres de tele y 41 torres de focos).
  - Medido en el Android de referencia: rendimiento perfecto en máxima calidad (1-12-2026).
- **Comprobado:** `npm run check`, `npm test` (159), `npx vite build`, `comprueba.py` (149 de 149) y `finde.ts` en Silverstone y Mónaco, que da idéntico salvo los tiempos de cálculo. Capturas de antes y después: `docs/blender/capturas/pista_antes_despues.webp` (cada objeto en Spielberg, Monza, Singapur y Yas Marina), `pista_cerca.webp` (de cerca), `pista_noche.webp` (Yas Marina de noche, con los focos encendidos) y `pista_general.webp` (vistas generales, para el arreglo del sombreador). `poc3d/objetos.cjs` saca estas capturas apuntando a cada objeto.

**4b hecho (1-12-2026): lo de `trackKit.ts`, las grúas y las casetas.**
- `pista.py`: **6 piezas más**, de 148 a 568 triángulos y de 7 a 15 KB:
  - **soporte de los paneles LED** de banderas: dado, mástil con su caja eléctrica, carcasa con marco alrededor de la cara luminosa, visera, tornapuntas y baliza;
  - **torre de clasificación** de la recta: base con la puerta, fuste con los marcos de las cuatro pantallas y corona con la franja del color del circuito;
  - **pantalla gigante**: patas de celosía con tornapuntas, cajón con bisel, remate del color del circuito con focos y pasarela de mantenimiento por detrás;
  - **grúa de las frenadas**: grúa telescópica de dos ejes con estabilizadores, cabina, contrapeso, pluma de tres tramos y gancho. Sustituye a `kit_crane.glb`, que solo se carga si no llega la pieza;
  - **grúa de los accidentes** (la de orugas de `map3d.ts`): la pluma y el cable los sigue dibujando el juego desde el mismo pivote;
  - **caseta de servicio**: módulo prefabricado con puerta, ventana, aire acondicionado, escalones y extintor.
- `trackKit.ts`: recibe las piezas ya hechas geometría (`piezas` en su configuración, que `map3d.ts` saca con `kitGeo`). Las que no lleguen salen como siempre. La lógica de los paneles LED, las pantallas y la torre no cambia: solo el soporte. Para las pruebas devuelve dónde quedó cada objeto (`sitios`).
- `map3d.ts`: una caseta junto a uno de cada dos puestos de comisarios en los circuitos permanentes. Se ponen al final del decorado, así que no mueven nada de lo de antes.
- **Coste:** las mismas llamadas de dibujo (cada pieza sustituye a una malla que ya estaba) y unos cientos de triángulos más por objeto.
- **Comprobado:** `npm run check`, `npm test` (159), `npx vite build`, `comprueba.py` (155 de 155) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después en Monza y Spielberg: `docs/blender/capturas/pista_4b_antes_despues.webp`. La grúa de los accidentes no sale en las capturas (solo aparece tras un accidente).

Plan original del bloque:

- Torre de televisión y de cronometraje, **pórtico de salida** con semáforo y pantalla, **puestos de comisarios** con su caseta y su escalera, **pantalla gigante** sobre estructura, **puentes de publicidad** (con hueco `RÓTULO`), carteles de frenada de 150, 100 y 50 m, **grúas** (ahora `kit_crane.glb`), **torres de focos** para las carreras de noche y casetas de servicio.
- **Integración** en `map3d.ts` y `trackKit.ts` (los paneles LED de bandera mantienen su lógica, solo cambia el soporte).
- **Arreglo del sombreador:** en `PROP_FB` de `map3d.ts` el dibujo 0 («liso») cae en la rama del cristal, así que todo lo liso del decorado antiguo sale como cristal oscuro (por ejemplo, el puesto de cada equipo en el muro del pit-lane). Las piezas de Blender ya lo esquivan con el dibujo 17. Aquí se corrige para todo el decorado, con capturas de antes y después, porque cambia el aspecto de mucho decorado.

## Bloque 5 · Estructuras especiales (M) ✅

**Hecho (1-12-2026).** Lo que hay:
- `scripts/blender/especiales.py`: **13 piezas** (`kit/especiales/`), de 108 a 3 468 triángulos:
  - **túnel de Mónaco**, por tramos de 10 m: galería del lado del mar (murete con balaustres, pilares de piedra con capitel, arcos rebajados y la cornisa del paseo), muro de la ladera (zócalo, costillas, franja reflectante, bandejas de cables y nichos de emergencia), techo (dos filas de luminarias con su carcasa, jácenas y el paseo de encima con pretiles, farolas y bancos) y las dos bocas (frontón de piedra con arco rebajado y dovelas, pilastras, cornisa, faroles y el rótulo);
  - **puente en «8» de Suzuka**: tablero por tramos de 13 m (viga cajón, vigas de borde, pretiles, barandilla, goterones y farolas), los dos estribos con sus aletas y las pilas del paso inferior con el cabezal;
  - **hotel de Yas Marina**, por tramos de 16 m: pabellones de muro cortina a los lados con la columna en V, y la cubierta curva sobre la pista con la malla de rombos y las costillas luminosas;
  - **noria de Suzuka** (patas en A, andén con marquesina y taquillas) y **Singapore Flyer** (patas a un lado con el eje en voladizo, terminal de tres plantas y cápsulas por fuera del aro). Cada una en dos piezas, la base y la rueda, para que gire solo la rueda.
- `map3d.ts`:
  - el túnel, el puente y el hotel siguen por tramos en el `propBuilder`. `kitSpan` aprende a escalar a lo largo y en altura, a desplazarse y a darse la vuelta (bocas y estribos del final). Las alturas (túnel, pilas y cubierta) siguen las de cada circuito;
  - las norias sustituyen a sus monumentos (`landmarks/suzuka/noria.glb` y `singapur/singapore_flyer.glb`, que ya no se cargan). `trackKit.ts` anima solo la rueda; antes giraba el `.glb` entero alrededor de su base, así que la noria se iba tumbando durante la sesión;
  - si no llegan las piezas, sale lo de siempre.
- Material de fábrica nuevo `PIEDRA` (caliza clara). Excepciones del origen nuevas en el contrato: `eje` (las ruedas) y `calzada` (lo que cuelga bajo el puente).
- **Coste:** las mismas llamadas de dibujo en el túnel, el puente y el hotel. Cada noria pasa de una malla a dos.
- **Comprobado:** `npm run check`, `npm test` (159), `npx vite build`, `comprueba.py` (168 de 168) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después: `docs/blender/capturas/especiales_antes_despues.webp`.

Plan original del bloque:


- **Túnel de Mónaco**: bocas con su arquitectura, pilares hacia el mar e iluminación interior.
- **Puente en «8» de Suzuka.**
- **Hotel de Yas Marina** con sus pórticos de cristal sobre la pista.
- **Noria** de Suzuka y Singapur (la animación sigue en `trackKit.ts`, solo cambia el modelo).

## Bloque 6 · Monumentos (G)

**Revisión (1-12-2026).** Se hizo una hoja de contactos con los 48 monumentos, cada uno de cerca y desde la pista, y en ella se decidió qué hacer con cada uno:
- **quitar 25:** el relleno inventado (pabellones y torres sin referente real), el hotel W de Yas Marina (ya lo hace la cubierta del bloque 5), el perfil de Melbourne, el club de la BRDC, la Villa Reale de Monza y la Torre de La Monumental;
- **rehacer 19;**
- **limpiar 2** (el Toro de Spielberg y las Flame Towers);
- las 2 norias ya estaban rehechas en el bloque 5.

**6a hecho (1-12-2026): quitar los 25.** Salen de `src/ui/landmarks.ts`, de `public/assets/landmarks/` y de su manifiesto. Hungaroring, Interlagos, Lusail, Melbourne, Spa, Yas Marina y Zandvoort se quedan sin monumentos (y el paddock con ellos sin el suyo al fondo).

**6b hecho (1-12-2026): rehacer los 10 que más se ven.**
- `scripts/blender/hitos.py`: **11 piezas** (`kit/hitos/<circuito>_<id>`), de 186 a 2 592 triángulos y de 8 a 35 KB, a escala real y con el frente hacia la pista:
  - **Mónaco:** el Casino (las dos torres cuadradas con cúpula de cobre, linterna y estatuas; el pabellón central con los tres grandes arcos, la marquesina, el reloj entre dos figuras y el frontón curvo; cubiertas de cobre con buhardillas; y delante el jardín ovalado con la fuente, las palmeras y las farolas). La calle deja libre su tramo (dato `plaza` en `landmarks.ts`), así que se ve desde la pista como la plaza de verdad y el Palacio del Príncipe (ala ocre con la galería de arcos, el torreón almenado, la torre del reloj con la bandera y la muralla sobre la roca);
  - **Singapur:** Marina Bay Sands (tres torres de dos patas, el SkyPark en forma de barco con la piscina y el podio con el museo en flor de loto);
  - **Las Vegas:** la torre del Paris (patas de celosía, arcos, dos plataformas y aguja, el hotel y el globo) y la Esfera, con la pantalla aparte;
  - **Austin:** la torre de observación del COTA (núcleo, plataforma y el velo de tubos rojos) y el anfiteatro (marquesina en arco y graderío en abanico);
  - **Barcelona:** la torre de control de Montmeló, hecha de cero (la de antes era una torre de Montjuïc);
  - **Miami:** el Hard Rock Stadium (cuenco, cubierta en anillo y los cuatro mástiles con sus tirantes);
  - **México:** el Foro Sol (herradura abierta hacia la pista por donde entra el circuito; fachada con costillas, franja de color y rampas; dos anillos de gradas con las filas, los vomitorios y las escaleras; la cubierta de los palcos con sus cerchas; el videomarcador; el campo de béisbol con el diamante, las bases, el montículo y los banquillos; el podio de la F1 y las torres de focos).
- **La Esfera, animada:** un sombreador en `map3d.ts` (`esferaMat`) cambia de imagen cada 14 s (un ojo que mira alrededor y parpadea, la Tierra girando, una bandera a cuadros que ondea y ondas de colores). De cerca se ven los puntos de LED, y de noche brilla más.
- `map3d.ts` carga solo los monumentos del circuito (`loadHitoTemplates`) y los pone mirando a la pista. La huella del monumento no puede caer en la pista ni en su escapatoria, ni en el agua, ni encima de otro monumento (`sitioHito`). Si no cabe, se busca el sitio libre más cercano (hasta 220 m alrededor; los que tienen su sitio real, `gameXY`, no se mueven) y, si no lo hay, se encoge. Se decide al colocar los monumentos, antes que el arbolado, para que los árboles respeten el sitio. Hacía falta: con sus proporciones reales, el Hard Rock Stadium y el Foro Sol son mucho más anchos que los modelos de IA, y el loto de Shanghái quedaba en la escapatoria de una horquilla que pasa cerca. El material de los monumentos pasa a ser de dos caras (las cubiertas son de una sola). `src/paddock/entorno.ts` también los usa, con el color de acento de cada uno. Los 10 `.glb` de IA que sustituyen se han borrado: `landmarks/` pasa de 2,9 MB a 0,9 MB.
- Materiales de fábrica nuevos: `COBRE` (cobre envejecido) y `OCRE`.

- **Comprobado:** `npm run check`, `npm test` (159), `npx vite build`, `comprueba.py` (179 de 179) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después de los 10, y de la Esfera de noche: `docs/blender/capturas/hitos_antes_despues.webp`.

**6c hecho (3-12-2026): los que quedaban.**
- `hitos.py`: **11 piezas más**, de 108 a 5 444 triángulos:
  - **Baréin:** la torre de Sakhir, con las plantas de cristal, las losas que vuelan y las dos velas blancas arriba;
  - **Bakú:** la Torre de la Doncella, con el contrafuerte, las saeteras y la muralla almenada;
  - **Madrid:** los pabellones de IFEMA, con las bóvedas en serie, la marquesina y la torre del acceso;
  - **Montreal:** la Biosfera, una cúpula geodésica con la malla de tubos, la piel translúcida y el edificio de dentro;
  - **Monza:** el podio, con los pórticos rojos y el voladizo, la plataforma colgada y los cajones;
  - **Sepang:** la tribuna con las hojas de hibisco de lona, cada una colgada de su mástil;
  - **Shanghái:** el pabellón del loto sobre el estanque, con dos coronas de pétalos con el canto rojo;
  - **Silverstone:** The Wing, con la cubierta en ala que vuela hacia la pista y la punta levantada;
  - **Spielberg:** las Voestalpine Wings, dos pabellones de chapa en ala angulosa.
- **Flame Towers rehechas** en vez de limpiadas, porque son arquitectura: tres torres en llama sobre el podio, en una pieza aparte (`_pantalla`) con su sombreador (`llamasMat` en `map3d.ts`). De día pinta cristal azul con las plantas marcadas y de noche las pantallas de LED muestran llamas que suben, como las de verdad.
- **El Toro de Spielberg, limpiado** con un script nuevo, `scripts/blender/limpia_hito.py`. Los 269 «trozos» del modelo eran las costuras de la textura y desaparecen al soldar los vértices repetidos. La textura con motas se cambia por acero liso y las normales se suavizan con un ángulo límite. Pasa de 51 a 31 KB.
- Se borran los 10 `.glb` de IA sustituidos.
- **Las norias en el paddock** (3-12-2026): el paddock seguía usando los `.glb` de IA de las norias. Ahora usa las de Blender del bloque 5 (base y rueda, la rueda girando), sin el giro de la ficha, que era para el modelo de IA, y esos dos `.glb` se borran. En `landmarks/` solo queda el Toro: 31 KB, frente a los 2,9 MB del principio del bloque.
- **Comprobado:** `npm run check`, `npm test` (163), `npx vite build`, `comprueba.py` (190 de 190) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después (y las Flame Towers de noche): `docs/blender/capturas/hitos_6c_antes_despues.webp`.

Plan original del bloque:


- Revisar los **48 monumentos** con una captura de cada uno y clasificarlos:
  - **rehacer en Blender** los arquitectónicos (torres de control, pabellones, tribunas, la torre de Montmeló, el anfiteatro de Austin, Foro Sol, Biosfera, Hard Rock Stadium…), porque salen más nítidos y ligeros que con IA;
  - **limpiar** los orgánicos o muy detallados (el Toro de Spielberg, la Esfera de Las Vegas): retopología ligera, materiales y sombras precalculadas;
  - **dejar** los que ya están bien.
- Mantener el contrato de `optimiza_hito_glb.py`: base en y = 0, altura normalizada a 1 m y 300 KB como máximo.

## Bloque P1 · Exterior del paddock (G) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/exterior.py`: las **17 piezas de exterior** que quedaban provisionales, una función por pieza, con la misma clave, medidas, `caja` (la que copia `data/paddock.json` para apartar la huella de la navegación) y anclas (nombre, posición y giro) que las provisionales. Con las 4 del bloque 2 (garajes y camión), ya no queda ninguna provisional en `exterior/`.

  | Pieza | Triángulos | Peso | Materiales | Qué lleva |
  |---|---|---|---|---|
  | `hospitality_pequena` | 452 | 10 KB | 8 | Planta acristalada con montantes, costados del color del equipo, forjado volado `EQUIPO` con luz, entrada con marco `EQUIPO_2` y puertas de cristal, trasera blanca con ventanas, rótulo y jardineras |
  | `hospitality_mediana` | 1 024 | 13 KB | 8 | Lo mismo en dos plantas; la de arriba retranqueada con terraza (tarima, barandilla de cristal, pilares, mesas altas y la puerta corredera de `PUERTA_hospitality_terraza`) |
  | `hospitality_grande` | 2 040 | 16 KB | 8 | Tres plantas, con terraza en las dos de arriba |
  | `sala_prensa` | 588 | 7 KB | 5 | Porche de entrada metido en la fachada (sin salirse de la caja), cristalera, ventanas corridas con montantes, cornisa y rótulo |
  | `direccion_carrera` | 500 | 8 KB | 5 | Fuste blanco con ranuras de cristal, entrada con marquesina, cabina con el cristal inclinado hacia fuera y cubierta volada con luces |
  | `centro_medico` | 276 | 7 KB | 6 | Módulo blanco con franja y cruces rojas, puertas correderas para las camillas y ventanas (material de fábrica nuevo `ROJO`) |
  | `carpa` | 450 | 6 KB | 3 | Tejado a cuatro aguas de lona, faldones `EQUIPO` en los cuatro lados y mesas altas con mantel |
  | `quiosco` | 284 | 8 KB | 6 | Cabina abierta al frente con mostrador, encimera, cafetera, rótulo, luz y taburetes; tejado y mostrador `EQUIPO_2` |
  | `toldo` | 114 | 3 KB | 2 | Lona inclinada con faldón, riel de pared, vigas y dos postes |
  | `valla_tramo` | 100 | 3 KB | 2 | Bastidor de tubo con pies y lona `RÓTULO_1` |
  | `banco` | 120 | 3 KB | 2 | Listones de madera sobre patas de acero |
  | `macetero` | 136 | 3 KB | 2 | Macetero cuadrado con arbolito |
  | `pantalla_crono` | 116 | 4 KB | 3 | Pantalla sobre dos patas con visera |
  | `tablon` | 60 | 4 KB | 3 | Hueco del rótulo en un marco sobre dos postes |
  | `torniquetes` | 580 | 7 KB | 4 | Pórtico con el rótulo por las dos caras y cinco torniquetes de trípode con lector |
  | `banderola` | 64 | 3 KB | 2 | Mástil cónico con dos brazos y la lona `EQUIPO` |
  | `farola` | 124 | 3 KB | 2 | Fuste cónico con basa y luminaria plana con `LUZ` |

- **Instanciado:** el paddock hace una `InstancedMesh` por material de cada pieza que se repite, así que las que más se repiten (bancos, farolas, maceteros, banderolas, vallas y toldos) llevan **dos materiales**, y las hospitality, ocho. Sin sombras horneadas en el exterior (como los garajes del bloque 2): sin suelo debajo y con caras grandes, el horneado en los vértices no aporta.
- **Coste en el juego** (`?paddock=prueba`, calidad 2, misma cámara): las llamadas de dibujo suben de 242 a 267 en la vista inicial, de 258 a 284 en la general y de 209 a 229 y de 202 a 229 en las vistas de los lados (entre +10 y +13 %), sobre todo por los materiales nuevos de las hospitality y los edificios. Los triángulos del recinto suben poco (los personajes siguen siendo casi todo).
- **Comprobado:** `npm run check`, `npm test` (`tests/recursos.test.ts` compara ahora también la `caja` y las anclas del exterior con `scripts/blender/referencia_bloque0.json`), `npx vite build`, `comprueba.py` (66 de 66) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después en el paddock: `docs/blender/capturas/exterior_antes_despues.webp`.
- El **centro de medios** de los circuitos se hizo después, en el bloque 2 (`kit/boxes/centro_medios`); la sala de prensa del paddock es otra pieza. No hay variante de focos de noche aparte: las piezas llevan `LUZ` (luminarias, vuelos, marquesinas) para que el juego las encienda.

Plan original del bloque:


- **Fila de garajes** del paddock (el mismo módulo del bloque 2) con su parte trasera.
- **Hospitality** en tres variantes según la categoría del equipo: la de dos plantas con terraza (la prueba de `prueba_hospitality.py`), una de tres plantas para los grandes y una más modesta para los pequeños. Todas con `EQUIPO` y `RÓTULO`.
- **Sala de prensa (FIA)**, **dirección de carrera** y **centro médico**.
- **Camiones y remolques**, carpas, **plaza central** (pavimento, bancos, maceteros, pantallas de cronometraje, quiosco, tablón), **torniquetes de entrada**, vallas, banderolas y farolas.
- Variantes de ambiente: **toldos** para la lluvia y **focos** para la noche.
- Todas con sus `PUERTA_*`, `SITIO_*`, `CAM_*` y `NAV`.

## Bloque P2 · Mobiliario arquitectónico (M) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/muebles.py`: los **19 muebles** buenos, una función por mueble, que sustituyen a los provisionales con la misma clave, medidas, anclas (nombre, posición y giro) y materiales del contrato. Entre 120 y 952 triángulos y entre 5 y 23 KB cada uno, con las sombras de contacto horneadas.
  - **Garaje:** pizarra de reglajes con ruedas y lo escrito, puesto del muro de boxes con tres pantallas colgadas, unidad de potencia en su carro (bloque en V, turbo, escapes y MGU-K), carro con cuatro neumáticos en sus mantas del equipo, torre de neumáticos montados, mesa de telemetría y silla de ingeniero con el respaldo del equipo.
  - **Hospitality:** recepción con el rótulo, barra con la estantería de botellas, la cafetera y los grifos, vitrina con copas (material de fábrica nuevo `ORO`) y un casco, sofá con cojines, mesa de reunión con portátiles y carpetas, y mesa de terraza con cuatro sillas.
  - **Prensa y dirección de carrera:** atril con micrófono, fondo de patrocinadores en su bastidor, cámara de TV en trípode, foco con viseras y mesa de comisarios con tres pantallas, micros y tarjetas.
  - **Oficina técnica:** mesa de luz con los planos, un alerón de muestra y planos enrollados.
- `kit.py`: `cono()` y material `ORO`.
- **Lo que cambia respecto a la provisional:** el carro de neumáticos apoya en el suelo (su caja empieza en y = 0 y no en 0,1, con el mismo tamaño).

Plan original del bloque:


Lo que no está en KayKit ni en Kenney, o tiene que ser «de F1»:
- pizarra de reglajes, mesa de planos, pantallas del muro de boxes, banco de motores, **carros y torres de neumáticos con mantas**, mesa de telemetría, sillas de ingeniero, mostrador de hospitality, barra, atril y fondo de patrocinadores, mesa de comisarios, vitrina de trofeos, sofás de reunión, cámaras de TV con trípode y focos de rueda de prensa.
- Todos con sus `USO_*` y `SITIO_*`.

## Bloque P3 · Interiores completos (G) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/interiores.py`: los **6 interiores** buenos, con la misma clave, medidas, anclas (nombre, posición y giro) y `NAV` que los provisionales. Los muebles son los de `muebles.py` con `kit.en()`, en el mismo sitio. Sin techo (las luces cuelgan de cerchas o van en las paredes), con la pared delantera aparte en la malla `MURO_frente` para que el juego pueda ocultarla, y con las sombras de contacto horneadas (el suelo y las paredes van troceados cada 0,5 m para que haya vértices donde pintarlas).

  | Interior | Triángulos | Peso | Qué lleva además de los muebles |
  |---|---|---|---|
  | `garaje` | 19 576 | 136 KB | Muro del fondo con paneles y franja del equipo, alfombrillas bajo los coches, estantería de neumáticos, carros de herramientas, banco de trabajo, taquillas, recambios, gatos, dos cerchas con focos y pantallas sobre los coches |
  | `hospitality_baja` | 15 060 | 128 KB | Tarima de la barra, taburetes, pared del equipo detrás de la vitrina, tele, sala de reuniones acristalada con sus sillas y pantalla, escalera a la terraza, rincón del sofá y plantas |
  | `hospitality_terraza` | 12 112 | 102 KB | Comedor con bufé y pantalla grande, cristalera con la puerta abierta en el centro, tarima de madera con barandilla de cristal, jardineras y hueco de la escalera con barandilla |
  | `oficina_tecnica` | 8 816 | 77 KB | Pantalla del túnel de viento con su consola, maqueta en una vitrina, puestos de ingenieros, pizarra, despacho acristalado del director técnico con estantería |
  | `sala_prensa` | 15 364 | 118 KB | Tarima con luz en el borde, mesa de ponentes con faldón y micros, 32 sillas de periodistas, focos sobre baúles, expositor de portadas empotrado, cercha de luces y mesa de acreditaciones |
  | `direccion_carrera` | 6 816 | 59 KB | Muro de pantallas con consola, la parrilla en la pared derecha, puesto del director de carrera, torre de tiempos y taquillas |

- **Arreglo de `kit.en()`:** las anclas de los muebles colocados dentro de un interior se quedaban en el origen del mueble y sin su giro (por ejemplo, los cuatro sitios de una mesa de reunión caían en el centro). Ahora van donde dice el script. Iván dio el visto bueno; los nombres no cambian y lo apunta el historial del contrato. Las escenas (P4) lo recogerán cuando se rehagan.
- **Medidas recortadas** (con el visto bueno de Iván): tres provisionales medían de más porque un mueble atravesaba la pared, y ahora miden lo que la sala.
  - `direccion_carrera`: de 13,4 a 12 m de ancho (la pantalla de la parrilla va en la pared derecha y el puesto del director de carrera, en el rincón del fondo).
  - `hospitality_baja`: de 12,8 a 12 m de fondo (la barra se adelanta 1 m y su estantería queda contra la pared; se mueven `SITIO_camarero_2` y los tres `SITIO_de_pie`).
  - `sala_prensa`: de 16,2 × 12,05 a 16 × 12 m (el expositor de portadas y el fondo de patrocinadores, dentro de la sala).
  - El atril de la sala de prensa mira ahora a los periodistas, y `USO_atril` queda detrás de él.
- **`NAV`:** es el de las provisionales y no descuenta la huella de los muebles fijos (Iván prefirió mantenerlo; queda anotado en el contrato).
- **Comprobado:** `npm run check`, `npm test` (122; `tests/recursos.test.ts` compara medidas, anclas con su posición y giro, y `NAV` con `scripts/blender/referencia_bloque0.json`), `npx vite build`, `comprueba.py` (66 de 66) y `finde.ts` en Silverstone y Mónaco, que da idéntico salvo los tiempos de cálculo. Capturas de antes y después de cada interior desde arriba (la cámara del paddock) y desde `CAM_entrada`: `docs/blender/capturas/interiores_arriba.webp` y `interiores_entrada.webp`. El visor tiene un modo de una sola pieza (`?clave=interiores/garaje&cam=arriba|entrada&marcas=0`).
- `kit3d.ts`: `equipo2(color)`, el tono oscuro de `EQUIPO`. `pintaEquipo` lo usa cuando no recibe el segundo color, y `map3d.ts` lo usa en `kitPut` (antes lo calculaba a mano, con el mismo resultado).

Plan original del bloque:


Una escena por sala, de unos 20 × 15 m, con paredes, techo con hueco para la cámara cenital, mobiliario fijo, luz precalculada, `NAV` y anclas:
- **tu garaje** (los dos coches, los mecánicos, la pizarra, los carros, el banco de motores y las pantallas);
- **hospitality**, planta baja y terraza (mesas, barra, vitrina de trofeos y sala de reuniones);
- **oficina técnica** (mesa de planos, pantalla del túnel de viento y despacho del director técnico);
- **sala de prensa** (atril, filas de sillas, cámaras y fondo de patrocinadores);
- **dirección de carrera** (mesa de comisarios y pantallas).

## Bloque P4 · Escenas de fuera de temporada (G) ✅

**Hecho (30-11-2026).** Lo que hay:
- `scripts/blender/escenas.py`: las **3 escenas** buenas, con la misma clave, medidas, anclas (nombre, posición y giro) y `NAV` que las provisionales, salvo lo que mueve el arreglo de `kit.en()` y el recorte de `mercado` (abajo). Como los interiores: sin techo, con la pared delantera en la malla `MURO_frente` y con las sombras de contacto horneadas (suelo y paredes troceados cada 0,5 m). Los muebles con anclas son los de `muebles.py` con `kit.en()`; lo demás es decorado sin anclas. `paddock_provisional.py` desaparece: ya no queda ninguna pieza provisional.

  | Escena | Triángulos | Peso | Qué lleva |
  |---|---|---|---|
  | `gala` | 28 728 | 158 KB | Escenario con el rótulo en el faldón, luz en el borde y escalones; pantalla grande con marco y telón rojo; atril, mesa de trofeos dorados; diez mesas redondas con mantel, flores y velas, y sus 60 sillas con funda; cerchas de focos, carteles en las paredes, alfombra roja desde la puerta y dos cámaras de TV |
  | `mercado` | 10 020 | 79 KB | Salón de hotel con suelo de madera: mesa de negociación sobre una alfombra con sus sillas, pantalla del mercado sobre un mueble bajo, dos sofás con mesitas y lámparas, la barra contra la pared del fondo, ventanal, cuadros, lámparas de pie y plantas |
  | `presentacion` | 19 016 | 101 KB | Plataforma giratoria con la tira de luz del canto y el anillo `EQUIPO`; tres pantallas con marco, rótulo y tiras de luz del equipo; cuatro torres y dos cerchas de focos; focos de prensa, 14 sillas de periodistas mirando a la plataforma sobre moqueta y dos cámaras en su tarima |

- **Arreglo de `kit.en()`** en `mercado`: las anclas de la mesa de negociación (cuatro `SITIO_sentado` y `USO_mesa_negociacion`) y de los dos sofás pasan a su sitio de verdad (antes estaban todas en el origen de cada mueble). `gala` y `presentacion` no colocan muebles con anclas, así que no cambian.
- **Medida recortada** (con el visto bueno de Iván): `mercado` medía 16,05 × 12,4 m porque la barra atravesaba la pared del fondo y la izquierda. Ahora mide 16 × 12: la barra pasa a (−5,75, −4,2) y se mueven `SITIO_camarero_1` y los tres `SITIO_de_pie`. Lo apunta el historial del contrato.
- **Comprobado:** `npm run check`, `npm test` (`tests/recursos.test.ts` compara también las escenas con `scripts/blender/referencia_bloque0.json`, incluidos el `NAV` y las sombras horneadas, y comprueba que ya no hay piezas provisionales con referencia), `npx vite build`, `comprueba.py` (66 de 66) y `finde.ts` en Silverstone y Mónaco, idéntico salvo los tiempos de cálculo. Capturas de antes y después de cada escena desde arriba (la cámara del paddock) y desde `CAM_entrada`, en el visor: `docs/blender/capturas/escenas_arriba.webp` y `escenas_entrada.webp`.

Plan original del bloque:


- **Salón de gala** con escenario, mesas por equipo y pantalla.
- **Oficina o salón de hotel** para el mercado de fichajes.
- **Escenario de presentación del coche**, con plataforma giratoria (ancla `COCHE_1`), pantallas y prensa.
- El **test de Barcelona** usa el exterior del paddock con poca gente: no hace falta escena nueva.

---

## Orden recomendado

**0 → 1 → 2 → P2 → P3 → P1 → P4 → 3 → 4 → 5 → 6.**

- El bloque 0 va primero para que **Gemini tenga las piezas provisionales** cuanto antes.
- Las gradas (1) son la mejora más visible de los circuitos y sirven para ajustar el estilo, el horneado de sombras y la integración antes de hacer todo lo demás.
- El edificio de boxes (2) ya dejó hechas las piezas del exterior que comparte con el paddock (garajes y camión).
- El mobiliario (P2) y los interiores (P3) van antes que el resto del exterior (P1), porque son lo que desbloquea el bloque 4 de Gemini (interiores completos, hito H2 del contrato), y el paddock exterior ya funciona con las provisionales.
- Las piezas del paddock (P1 a P4) van antes que el resto de los circuitos, para que Gemini no se quede sin recursos. P4 va justo después de P1 porque desbloquea el bloque 8 de Gemini (fuera de temporada, hito H3 del contrato).

## Riesgos

| Riesgo | Qué hacer |
|---|---|
| Muchas piezas con detalle suben las llamadas de dibujo | Instancias y fusión por trozo de pista, como el `propBuilder`. Se mide en q0 y q2 en cada bloque |
| La escala lateral exagerada de las vistas aéreas deforma los módulos | Desplazar los módulos sin estirarlos y, en vista aérea, usar `_lo` |
| Las piezas nuevas no casan con el aspecto actual del sombreador | El atributo `_PAT` deja que el sombreador siga pintando el público, los garajes, los rótulos y las luces. Se ajusta con la grada antes de seguir |
| La descarga crece demasiado | Presupuestos por pieza y por circuito, carga bajo demanda y caché del service worker |
| Claude y Gemini tocan los mismos archivos | El reparto y la propiedad de cada archivo están en `CONTRATO-RECURSOS.md`, y los cambios de contrato van en un PR aparte que solo toca ese archivo |
| Blender cambia de versión con pip | Fijar la versión en `scripts/blender/requirements.txt` (`bpy==5.3.0`) |
