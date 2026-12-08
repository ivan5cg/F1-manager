# Contrato de recursos y forma de trabajar · Muro de Boxes

Este es el único documento que comparten los dos planes del 3D:

- [PLAN-PADDOCK-3D.md](docs/archivo/PLAN-PADDOCK-3D.md), el paddock como centro de la temporada, a cargo de **Gemini**.
- [PLAN-BLENDER.md](docs/archivo/PLAN-BLENDER.md), la arquitectura de circuitos y del paddock con scripts de Blender, a cargo de **Claude**.

Aquí están el reparto, la forma de trabajar, el contrato que cumplen todas las piezas de Blender y los pedidos del paddock. Es corto a propósito: si cambia algo de aquí, los dos tienen que enterarse.

---

## Reparto y propiedad de los archivos

> **Desde el 1-12-2026 Gemini vuelve a tener capacidad** y recupera lo que era suyo (abajo). Del 30-11 al 1-12, Claude llevó el resto del plan del paddock (el bloque 8, fuera de temporada) porque Gemini se había quedado sin capacidad. Lo que queda abierto del paddock, los encuentros sueltos en las mesas de la gala, es de Gemini. Todo lo de Blender sigue siendo de Claude.

| Quién | Qué hace | Archivos suyos | No toca |
|---|---|---|---|
| **Claude** | Todo lo de Blender, la integración de las piezas en los circuitos, las piezas del paddock (bloques P1 a P4 de `PLAN-BLENDER.md`) y los bloques 8a, 8b y 8c del paddock (fuera de temporada), que hizo entre el 30-11 y el 1-12 | `PLAN-BLENDER.md`, `scripts/blender/`, `scripts/paddock/`, `public/assets/kit/`, `public/assets/paddock/`, `docs/blender/`, `src/ui/kit3d.ts`, `poc3d/piezas.*`, `tests/recursos.test.ts`, `src/ui/map3d.ts`, `src/ui/trackKit.ts`, `src/ui/landmarks.ts`, `src/ui/trackVisuals.ts`, y los que creó en el bloque 8 (`src/paddock/fueraTemporada.ts`, `gala.ts`, `mercado.ts`, `data/escenas.json`, `src/ui/finTemporada.ts`) hasta que Gemini los retome | `src/paddock/` salvo lo anterior, `src/ui/salas/` |
| **Gemini** | Hizo el resto del plan del paddock: salas, escena, cámara, navegación, personajes, rutinas, encuentros, diálogos e interfaz, y **carga** las piezas de Blender según este contrato. Ahora le toca lo que queda abierto: los encuentros sueltos en las mesas de la gala | `PLAN-PADDOCK-3D.md`, `src/paddock/`, `src/ui/salas/`, `src/sim/encuentros.ts`, `src/ui/hubs.ts`, `src/ui/main.ts`, los recursos de personajes y animaciones (`public/assets/paddock/personajes/`) y sus tests. Los archivos del bloque 8 que creó Claude (`fueraTemporada.ts`, `gala.ts`, `mercado.ts`, `escenas.json`, `finTemporada.ts`) los puede tocar para lo de la gala | `scripts/blender/`, los `.glb` generados por Blender, `map3d.ts` |
| **Compartidos** | — | `CONTRATO-RECURSOS.md`, `package.json`, `public/sw.js`, `vite.config.ts`, `src/ui/audio.ts`, `src/sim/` (salvo `encuentros.ts`) | Se tocan solo en PRs pequeños que no lleven nada más, y explicando el porqué en el PR. Mientras Claude lo lleve todo, un bloque del paddock que necesite cambiar `src/sim/` (por ejemplo, el fin de temporada del bloque 8) puede hacerlo en su propio PR, con funciones puras, tests y `finde.ts` sin cambios |

Si alguno necesita cambiar un archivo del otro, no lo cambia: lo pide en «Pedidos» (abajo), o a través de Iván.

---

## Cómo trabajamos

### Ramas y PRs
- Cada agente trabaja en **su propia rama** y nunca en la del otro.
- Un PR por bloque, o por parte de un bloque si es grande, **siempre contra `main`**. Iván revisa y fusiona.
- Antes de empezar un bloque, se actualiza la rama desde `main` para partir de lo último del otro.
- Cada PR marca su avance en la tabla «Estado» de su propio plan.
- Todo PR pasa `npm run check`, `npm test` y `npx vite build`. Los de Claude, además, `python3 scripts/blender/comprueba.py` y llevan capturas de antes y después.

### Cambios de este contrato
- Van en un **PR aparte que solo toca este archivo**, con una línea en «Historial del contrato».
- Un cambio que rompe algo (renombrar una ruta, un material o un ancla) se avisa a Iván para que se lo diga al otro agente antes de fusionarlo. Mientras tanto, el que produce las piezas mantiene el nombre antiguo.
- Añadir algo (un material nuevo, un ancla nueva) no rompe nada y basta con anotarlo.

### Comunicación
Los agentes no hablan entre sí: se comunican **a través del repositorio**.
- **Pedidos** (abajo): Gemini pide piezas o cambios y Claude los marca como hechos.
- **Tablas de estado** de cada plan: lo que ya está en `main`.
- **Historial del contrato**: qué ha cambiado y cuándo.
- **Iván** hace de enlace cuando haga falta («hay pedidos nuevos», «ya está el bloque 0 de Blender en `main`»).

### Puntos de encuentro
Los dos planes avanzan en paralelo, y en estos puntos uno espera al otro:

| Hito | Lo entrega | Lo desbloquea |
|---|---|---|
| **H0** ✅ | Claude: bloque 0 de Blender (infraestructura y **piezas provisionales** de todo el paddock con medidas, anclas y `NAV` definitivos) | Gemini puede montar escena, cámara y navegación (sus bloques 1 y 3) sobre las provisionales |
| **H1** ✅ | Claude: bloque 2 (edificio de boxes) y P1 (exterior del paddock) | El paddock exterior de Gemini pasa a tener el aspecto definitivo, sin cambiar código |
| **H2** ✅ | Claude: P2 (mobiliario) y P3 (interiores) | Bloque 4 de Gemini (interiores completos) |
| **H3** ✅ | Claude: P4 (escenas de fuera de temporada) | Bloque 8 del paddock (fuera de temporada), que ahora hace Claude |

El bloque 0 de Gemini (reorganizar los menús en salas) no depende de nada y puede empezar ya.

---

## El contrato

Todo lo que sale de Blender cumple estas reglas. Si alguna cambia, se cambia aquí primero.

### Medidas y orientación
- **Metros**, escala real.
- glTF con **Y hacia arriba** (Blender exporta Z arriba y el exportador convierte).
- **El frente de la pieza mira hacia +Z**: es la fachada de un edificio, el lado de la pista de una grada o la entrada de una sala.
- **Origen en el suelo** (y = 0), en el centro de la planta, salvo:
  - los **módulos que se encadenan** (los que tienen `SIG`), que lo tienen en su **extremo izquierdo** (x = 0, mirando la fachada de frente) para engancharlos sin cálculos;
  - los **mástiles** (banderolas), que lo tienen en el pie del mástil (`"origen": "pie"` en el manifiesto);
  - las piezas con **zócalo enterrado** (edificios de ciudad en laderas), que bajan por debajo de y = 0 tantos metros como diga `"enterrado"`;
  - las **ruedas de las norias**, con el origen en el eje (`"origen": "eje"`), y las piezas que **cuelgan bajo la calzada** de un puente, con el origen a la altura de la calzada (`"origen": "calzada"`).

### Rutas y nombres
- Circuitos: `public/assets/kit/<familia>/<pieza>.glb`, por ejemplo `kit/gradas/tramo_10m.glb`.
- Paddock: `public/assets/paddock/<grupo>/<pieza>.glb`, con los grupos `exterior`, `interiores`, `muebles` y `escenas`.
- Nombres en minúsculas, con guiones bajos y sin tildes. `_lo` es la versión ligera.
- Manifiestos `public/assets/kit/manifest.json` y `public/assets/paddock/manifest.json`, generados por `scripts/blender/construye.py` (no se editan a mano):
  ```json
  { "version": 1, "nota": "…", "piezas": {
    "exterior/garaje_modulo": { "glb": "exterior/garaje_modulo.glb", "tipo": "modulo", "tam": [10, 6.1, 20.05],
      "caja": [[0, -0.1, -10], [10, 6, 10.05]], "tris": 96, "kb": 5.5,
      "anclas": ["COCHE_1", "COCHE_2", "PUERTA_garaje", "SIG"], "nav": false,
      "materiales": ["BLANCO", "EQUIPO", "EQUIPO_2", "RÓTULO_1", "SUELO_CLARO"],
      "provisional": true, "version": 1, "hash": "e83ce27e4113" } } }
  ```
  - `tipo`: `modulo`, `edificio`, `interior`, `escena` o `mueble` (decide el presupuesto).
  - `tam`: ancho (x), alto (y) y fondo (z) en metros; `caja`: mínimo y máximo respecto al origen.
  - `lo` y `tris_lo`: versión ligera, si la hay.
  - `provisional`: pieza de volúmenes del bloque 0. La buena que la sustituya **mantiene la clave, las medidas y las anclas**.
  - `version` sube sola cada vez que cambia el archivo, y `hash` identifica el archivo exacto.
  - `datos` (opcional): medidas de referencia u otros datos que necesita quien coloca la pieza (por ejemplo `{"L": 10, "D": 16, "H": 10}` en las gradas, y además `"zf"`, la z del frente, en las piezas del edificio de boxes de `kit/boxes/`).
- El juego solo carga lo que figura en el manifiesto. Mientras una pieza no está, usa lo que hay ahora (igual que `landmarks/manifest.json`).
- **Cargador común:** `src/ui/kit3d.ts` (`cargaManifiesto`, `cargaPieza`, `clonaPieza`, `pintaEquipo`, `pintaMaterial`, `anclas`, `ancla`, `navDe`). Lo usan los circuitos y el paddock. Pide el `.glb` con `?v=<hash>` para que el service worker no sirva una versión vieja y deja el `NAV` oculto.
- **Visor:** `npm run dev` y abrir `/poc3d/piezas.html?g=paddock&f=interiores` (`g` = `kit` o `paddock`, `f` = prefijo de la clave). Pinta las anclas: amarillo `USO_`, verde `PUERTA_`, azul `SITIO_`, rojo `COCHE_`.
- **Catálogo con imágenes:** `docs/blender/catalogo.html`.

### Materiales (por nombre, para que el código los cambie)
| Material | Uso | Quién le da valor |
|---|---|---|
| `EQUIPO` | Partes con el color del equipo (garajes, hospitality, camiones, ropa de las salas) | El juego, según el equipo |
| `EQUIPO_2` | Segundo color del equipo. En las piezas de Blender va en detalles y remates (zócalos, armarios, cabina del camión), pensado para un tono oscuro | El juego: el segundo color del equipo si lo tiene; si no, **el tono oscuro de `EQUIPO`** (ver abajo) |
| `CRISTAL` | Cristaleras, transparente y con reflejo | Fijo, de noche se enciende |
| `RÓTULO_n` | Huecos para rótulos y publicidad, con UV de 0 a 1 en el hueco | El juego pinta la marca o el escudo |
| `PÚBLICO` | Zona de asientos de las gradas | El sombreador de público actual |
| `LUZ` | Focos y luces que se encienden de noche | El juego |
| `PANTALLA` | Pantallas de TV o cronometraje | El juego (puede poner una textura viva) |
| `ACENTO` | Color de acento de la pieza (en las gradas, el de los asientos y el faldón de la cubierta) | El juego, según el sitio |
| El resto | Hormigón, metal, blanco, madera, moqueta… con su color de fábrica | Fijo |

**Tono oscuro de `EQUIPO`** (cuando el equipo no tiene segundo color): el color del equipo multiplicado por 0,18 y mezclado al 55 % con casi negro (0,012 · 0,013 · 0,016 en color lineal, que en sRGB es `#1d1e22`), todo en color lineal. En código, `equipo2(color)` de `src/ui/kit3d.ts`, que usan tanto los circuitos (`map3d.ts`) como el paddock; `pintaEquipo(obj, color)` lo aplica solo cuando no se le pasa el segundo color. Así un garaje o un camión se ve igual en el circuito y en el paddock.

En las piezas de circuito, además, cada vértice lleva el atributo **`_PAT`** con el dibujo que ya entiende el sombreador de `map3d.ts` (0 liso · 1 público · 2 cristal · 3 garaje · 4 rótulo · 5 fachada clásica · 6 muro cortina · 7 celosía · 8 cubierta · 9 hormigón · 10 foco). Así se mantienen el público de colores, los garajes con el color de cada equipo, los rótulos y las luces de noche sin rehacer el sombreador.

Las piezas de circuito llevan también el atributo **`_LOD`** (nivel de detalle): 0 se ve siempre, 1 solo de cerca y 2 de cerca y con calidad 2 o 3. `map3d.ts` las convierte en triángulos de su `propBuilder` (`kitPut`), así que heredan el público, los rótulos, la escala de maqueta, el detalle por distancia y las sombras del decorado de siempre.

**Gradas** (`kit/gradas/`): además del origen general, tienen su propio sistema de coordenadas.
- x de 0 a `L` a lo largo de la pista, con el frente (el lado de la pista) en z = 0 y el fondo hacia z = −D.
- El zócalo baja a y = −2,5.
- El manifiesto lleva sus medidas de referencia en `"datos": {"L", "D", "H"}`. El juego escala alto y fondo a los de cada grada y estira el largo para seguir la curva.
- Los extremos van de x = 0 (fuera) a x = `L` (la cara que toca la grada).

**Objetos de pista** (`kit/pista/`): x a lo largo de la pista, y arriba y +z hacia la pista, con el origen en el centro de la planta (`zf` = 0) y la zapata hasta y = −1.
- `torre_tv`, `comisarios`, `torre_focos` y `puente_pilar` entran por el `propBuilder` como las gradas. `ACENTO` es un color que pone el juego: el naranja de los comisarios y el color del circuito en el resto.
- `puente_tablero` cruza la pista: x de 0 (orilla izquierda) a `L` (derecha), y z a lo largo de la pista. El juego lo estira de un pilar al otro. `RÓTULO_1` es la cara que ven los coches que llegan (−z) y `RÓTULO_2` la de detrás.
- `soporte_led`, `torre_clasificacion`, `pantalla_gigante` y `grua` van en mallas propias de `trackKit.ts` (y `grua_base` en la de los accidentes de `map3d.ts`), a escala real, en las coordenadas de las mallas de cajas a las que sustituyen: el soporte LED mira a +x; la grúa y la pantalla, a +z; la grúa de orugas tiene el pivote de la pluma en (0, 2,6, 0). La `caseta` entra por el `propBuilder`, como los comisarios.
- `portico_salida` y `cartel_frenada` van en mallas propias de `map3d.ts`, a escala real. El pórtico tiene x a lo largo de la pista (con la parrilla hacia −x) y z a lo ancho. Su medio ancho de referencia (`datos.h0`) se estira al de cada pista sin tocar los pilares ni las cinco cajas de luces, que quedan a menos de `datos.zc` del centro. El soporte del cartel va en la caja del cartel (x de −0,07 a 0,07, y de 0 a 1 y z de −0,5 a 0,5), que el juego escala.

**Estructuras especiales** (`kit/especiales/`): el túnel, el puente y el hotel van por tramos.
- Las piezas de un lado (`tunel_galeria`, `tunel_muro`, `hotel_lado` y `puente8_pilas`) usan las coordenadas de las gradas: x a lo largo, +z hacia la pista y la línea del muro en z = 0.
- Las que cruzan la pista (`tunel_techo`, `tunel_boca`, `puente8_tablero`, `puente8_estribo` y `hotel_cubierta`) usan las del tablero del puente de publicidad: x de 0 a `L` a lo ancho y z a lo largo. Las bocas y los estribos tienen la cara de fuera hacia −z.
- Las norias van en dos piezas: `<noria>_base`, con el origen en el suelo, y `<noria>_rueda`, con el origen en el eje y la rueda en el plano x-y. `datos.eje` es la altura del eje y `datos.alto` la altura total.

### Anclas (objetos vacíos dentro del `.glb`)
| Prefijo | Para qué | Ejemplo |
|---|---|---|
| `SIG` | Dónde se engancha el siguiente módulo de una fila | Final de un tramo de grada o de un garaje |
| `PUERTA_<destino>` | Puerta que lleva a otra escena o sala. `<destino>` es el nombre de una pieza de `interiores/` o `escenas/` (`PUERTA_garaje` lleva a `interiores/garaje`), `paddock` (volver al exterior) o `salida` (salir de una escena de fuera de temporada) | `PUERTA_garaje`, `PUERTA_paddock` |
| `USO_<objeto>` | Objeto que se toca y abre un menú | `USO_pizarra_reglajes`, `USO_mesa_planos`, `USO_atril` |
| `SITIO_<acción>` | Dónde se coloca un personaje y qué hace allí | `SITIO_sentado`, `SITIO_de_pie`, `SITIO_mecanico`, `SITIO_periodista` |
| `CAM_<nombre>` | Posición de cámara sugerida | `CAM_entrada` |
| `COCHE_n` | Dónde va un coche (garajes) | `COCHE_1`, `COCHE_2` |

- `SITIO_<acción>` y `COCHE` **se numeran** (`SITIO_sentado_1`, `SITIO_sentado_2`…). El resto (`SIG`, `PUERTA_`, `USO_`, `CAM_`) **no se repiten** dentro de una pieza.
- Las anclas apuntan con su eje **+Z** hacia donde mira el personaje o la cámara.
- Los nombres van en minúsculas tras el prefijo, sin tildes ni puntos.

### Suelo transitable (solo el paddock)
Cada **interior** y **escena** incluye un objeto **`NAV`**, una malla plana con el suelo por el que se puede andar. Gemini la convierte en la cuadrícula de 1 m de su navegación. `kit3d.ts` la deja oculta. En los interiores el `NAV` es el de las provisionales del bloque 0 y **no descuenta la huella de los muebles fijos**: quien monta la navegación puede apartarla (los muebles de cada interior están en su `caja`), o pedir aquí un `NAV` que ya la descuente.

### Pared delantera de los interiores y las escenas (solo el paddock)
Los interiores y las escenas no tienen techo, para la cámara de arriba. Su pared delantera (la de +z, la que queda entre la cámara y la sala) va en una malla aparte llamada **`MURO_frente`**, para que el juego pueda ocultarla o hacerla transparente cuando la cámara está fuera. Todo lo demás de la pieza va junto en otra malla. Las piezas que no tienen pared delantera (la terraza del hospitality) no la llevan. Las piezas del **exterior** no llevan `NAV`: el recinto lo monta el plan del paddock y aparta la huella (`caja`) de cada pieza.

### Presupuestos
| Tipo | Triángulos | Peso (Draco + WebP) |
|---|---|---|
| Módulo que se repite (tramo de grada, garaje, edificio de ciudad) | ≤ 3 000, y `_lo` ≤ 600 | ≤ 60 KB |
| Edificio único (torre de control, hospitality, sala de prensa) | ≤ 15 000 | ≤ 250 KB |
| Interior completo con sus muebles fijos | ≤ 40 000 | ≤ 600 KB |
| Mueble u objeto suelto | ≤ 1 500 | ≤ 25 KB |
| **Total de un circuito** (kit compartido más lo propio) | — | ≤ 2 MB extra |
| **Total del paddock** (sin personajes) | — | ≤ 4 MB |

Texturas: casi ninguna. El color va en el material y las sombras de contacto en los colores de vértice. Solo se usan texturas WebP de 512 px como máximo para rótulos o detalles imprescindibles.

---

## Catálogo del paddock

Las 49 piezas del paddock. Ya son todas las buenas. Salieron todas **provisionales** en el bloque 0 de `PLAN-BLENDER.md` (volúmenes sencillos con las medidas, anclas, materiales y `NAV` definitivos). Las marcadas con ✅ ya son las buenas, con la misma clave, medidas y anclas (y pueden llevar materiales nuevos del contrato o de fábrica). Las de `muebles/`, `interiores/`, `exterior/` y `escenas/` mantienen además la posición y el giro de cada ancla, y las de `interiores/` y `escenas/` el mismo `NAV` (salvo los recortes de P3 y P4 que apunta el historial) y las de `exterior/` la misma `caja` (la que copia `data/paddock.json`); `tests/recursos.test.ts` lo comprueba contra `scripts/blender/referencia_bloque0.json`. Las imágenes están en `docs/blender/catalogo.html`. Medidas en metros: ancho × alto × fondo.

| Pieza | Tipo | Medidas | Anclas | Sitios |
|---|---|---|---|---|
| `escenas/gala` ✅ | escena | 30 × 6.1 × 20 | `CAM_entrada`, `PUERTA_salida`, `USO_escenario` | `SITIO_premiado_n`, `SITIO_presentador_n`, `SITIO_sentado_n` |
| `escenas/mercado` ✅ | escena | 16 × 3.5 × 12 | `CAM_entrada`, `PUERTA_salida`, `USO_mesa_negociacion` | `SITIO_camarero_n`, `SITIO_de_pie_n`, `SITIO_sentado_n` |
| `escenas/presentacion` ✅ | escena | 24 × 7.1 × 18 | `CAM_entrada`, `COCHE_1`, `PUERTA_salida`, `USO_coche_presentacion` | `SITIO_periodista_n`, `SITIO_piloto_n` |
| `exterior/banco` ✅ | mueble | 2 × 0.5 × 0.45 | — | `SITIO_sentado_n` |
| `exterior/banderola` ✅ | mueble | 0.1 × 6 × 1.05 | — | — |
| `exterior/camion_equipo` ✅ | edificio | 16.4 × 4 × 3.38 | `PUERTA_oficina_tecnica` | — |
| `exterior/carpa` ✅ | edificio | 6.2 × 3.3 × 6.22 | — | — |
| `exterior/centro_medico` ✅ | edificio | 10 × 4 × 8.07 | — | — |
| `exterior/direccion_carrera` ✅ | edificio | 11.4 × 13.6 × 11.4 | `PUERTA_direccion_carrera` | — |
| `exterior/farola` ✅ | mueble | 0.6 × 5.15 × 0.43 | — | — |
| `exterior/garaje_extremo_der` ✅ | modulo | 4 × 6.6 × 20.1 | — | — |
| `exterior/garaje_extremo_izq` ✅ | modulo | 4 × 6.6 × 20.1 | `SIG` | — |
| `exterior/garaje_modulo` ✅ | modulo | 10 × 6.1 × 20.05 | `COCHE_1`, `COCHE_2`, `PUERTA_garaje`, `SIG` | — |
| `exterior/hospitality_grande` ✅ | edificio | 25.65 × 11.1 × 13.55 | `CAM_entrada`, `PUERTA_hospitality_baja`, `PUERTA_hospitality_terraza` | `SITIO_de_pie_n` |
| `exterior/hospitality_mediana` ✅ | edificio | 19.65 × 7.5 × 10.55 | `CAM_entrada`, `PUERTA_hospitality_baja`, `PUERTA_hospitality_terraza` | `SITIO_de_pie_n` |
| `exterior/hospitality_pequena` ✅ | edificio | 15.65 × 4.05 × 9.55 | `CAM_entrada`, `PUERTA_hospitality_baja` | `SITIO_de_pie_n` |
| `exterior/macetero` ✅ | mueble | 1.34 × 2.27 × 1.28 | — | — |
| `exterior/pantalla_crono` ✅ | mueble | 3 × 3.8 × 0.31 | `USO_pantalla_crono` | — |
| `exterior/quiosco` ✅ | edificio | 3.6 × 2.8 × 3.6 | — | `SITIO_camarero_n` |
| `exterior/sala_prensa` ✅ | edificio | 14.3 × 5.5 × 10.3 | `CAM_entrada`, `PUERTA_sala_prensa` | — |
| `exterior/tablon` ✅ | mueble | 3 × 2.4 × 0.1 | `USO_tablon` | — |
| `exterior/toldo` ✅ | modulo | 6 × 2.95 × 3.2 | `SIG` | — |
| `exterior/torniquetes` ✅ | mueble | 6.2 × 2.9 × 1.2 | `USO_salida` | — |
| `exterior/valla_tramo` ✅ | modulo | 3 × 1.2 × 0.5 | `SIG` | — |
| `interiores/direccion_carrera` ✅ | interior | 12 × 3.3 × 10 | `CAM_entrada`, `PUERTA_paddock`, `USO_mesa_comisarios`, `USO_parrilla` | `SITIO_comisario_n` |
| `interiores/garaje` ✅ | interior | 20 × 5.6 × 15 | `CAM_entrada`, `COCHE_1`, `COCHE_2`, `PUERTA_paddock`, `USO_banco_motores`, `USO_carro_neumaticos`, `USO_coche`, `USO_pantallas_muro`, `USO_pizarra_reglajes` | `SITIO_ingeniero_n`, `SITIO_mecanico_n`, `SITIO_sentado_n` |
| `interiores/hospitality_baja` ✅ | interior | 18 × 3.7 × 12 | `CAM_entrada`, `PUERTA_hospitality_terraza`, `PUERTA_paddock`, `USO_mesa_reunion`, `USO_vitrina_trofeos` | `SITIO_camarero_n`, `SITIO_de_pie_n`, `SITIO_sentado_n` |
| `interiores/hospitality_terraza` ✅ | interior | 18.1 × 3.3 × 12.05 | `CAM_entrada`, `PUERTA_hospitality_baja` | `SITIO_de_pie_n`, `SITIO_sentado_n` |
| `interiores/oficina_tecnica` ✅ | interior | 14 × 3.1 × 8 | `CAM_entrada`, `PUERTA_paddock`, `USO_mesa_planos`, `USO_tunel_viento` | `SITIO_director_tecnico_n`, `SITIO_sentado_n` |
| `interiores/sala_prensa` ✅ | interior | 16 × 4.1 × 12 | `CAM_entrada`, `PUERTA_paddock`, `USO_atril`, `USO_expositor_portadas` | `SITIO_periodista_n`, `SITIO_ponente_n` |
| `muebles/atril` ✅ | mueble | 0.6 × 1.1 × 0.47 | `USO_atril` | — |
| `muebles/banco_motores` ✅ | mueble | 2 × 1.5 × 1 | `USO_banco_motores` | — |
| `muebles/barra` ✅ | mueble | 4.1 × 2.2 × 1.95 | — | `SITIO_camarero_n`, `SITIO_de_pie_n` |
| `muebles/camara_tv` ✅ | mueble | 0.56 × 1.6 × 0.62 | — | — |
| `muebles/carro_neumaticos` ✅ | mueble | 1 × 1.37 × 0.7 | `USO_carro_neumaticos` | — |
| `muebles/foco_rueda_prensa` ✅ | mueble | 0.4 × 2.1 × 0.2 | — | — |
| `muebles/fondo_patrocinadores` ✅ | mueble | 6 × 2.6 × 0.5 | — | — |
| `muebles/mesa_comisarios` ✅ | mueble | 3.6 × 1.2 × 0.9 | `USO_mesa_comisarios` | `SITIO_comisario_n` |
| `muebles/mesa_planos` ✅ | mueble | 2.4 × 1.01 × 1.4 | `USO_mesa_planos` | — |
| `muebles/mesa_reunion` ✅ | mueble | 2.4 × 0.78 × 1.1 | `USO_mesa_reunion` | `SITIO_sentado_n` |
| `muebles/mesa_telemetria` ✅ | mueble | 1.8 × 1.15 × 0.8 | — | `SITIO_sentado_n` |
| `muebles/mesa_terraza` ✅ | mueble | 2.12 × 0.76 × 2.12 | — | `SITIO_sentado_n` |
| `muebles/mostrador_hospitality` ✅ | mueble | 3.1 × 1.16 × 0.8 | — | `SITIO_camarero_n` |
| `muebles/pantallas_muro` ✅ | mueble | 3 × 1.5 × 0.8 | `USO_pantallas_muro` | — |
| `muebles/pizarra_reglajes` ✅ | mueble | 1.8 × 1.9 × 0.5 | `USO_pizarra_reglajes` | — |
| `muebles/silla_ingeniero` ✅ | mueble | 0.5 × 1.05 × 0.5 | — | — |
| `muebles/sofa_reunion` ✅ | mueble | 2.2 × 0.87 × 0.86 | — | `SITIO_sentado_n` |
| `muebles/torre_neumaticos` ✅ | mueble | 0.64 × 1.2 × 0.66 | — | — |
| `muebles/vitrina_trofeos` ✅ | mueble | 2.4 × 2.1 × 0.6 | `USO_vitrina_trofeos` | — |

### Qué abre cada `USO_`

Es una propuesta, sacada de la tabla de sitios de `PLAN-PADDOCK-3D.md`. Gemini decide qué menú abre cada uno. Si necesita un `USO_` que no existe, lo pide en «Pedidos».

| Ancla | Dónde | Menú |
|---|---|---|
| `USO_coche` | `interiores/garaje` ✅ | Empezar o simular la sesión |
| `USO_pizarra_reglajes` | `interiores/garaje` ✅ | Reglajes |
| `USO_carro_neumaticos` | `interiores/garaje` ✅ | Juegos de neumáticos |
| `USO_banco_motores` | `interiores/garaje` ✅ | Unidades de potencia |
| `USO_pantallas_muro` | `interiores/garaje` ✅ | Tandas largas y «Lo que saben tus ingenieros» |
| `USO_mesa_planos` | `interiores/oficina_tecnica` ✅ | Desarrollo por piezas |
| `USO_tunel_viento` | `interiores/oficina_tecnica` ✅ | Túnel de viento y paquete del fin de semana |
| `USO_mesa_reunion` | `interiores/hospitality_baja` ✅ | Tus pilotos, moral del vestuario y cambiar un piloto |
| `USO_vitrina_trofeos` | `interiores/hospitality_baja` ✅ | Sala de trofeos e hitos |
| `USO_atril` | `interiores/sala_prensa` ✅ | Rueda de prensa |
| `USO_expositor_portadas` | `interiores/sala_prensa` ✅ | Portadas y noticias |
| `USO_mesa_comisarios` | `interiores/direccion_carrera` ✅ | Sanciones pendientes |
| `USO_parrilla` | `interiores/direccion_carrera` ✅ | La parrilla con los cambios |
| `USO_pantalla_crono` | `exterior/pantalla_crono` ✅ (plaza) | Mundiales y gráfica de rendimiento |
| `USO_tablon` | `exterior/tablon` ✅ (plaza) | Calendario e historial |
| `USO_salida` | `exterior/torniquetes` ✅ | Inicio, guardar o exportar, ajustes y temporada siguiente |
| `USO_escenario` | `escenas/gala` ✅ | La gala y sus premios |
| `USO_mesa_negociacion` | `escenas/mercado` ✅ | Mercado de fichajes |
| `USO_coche_presentacion` | `escenas/presentacion` ✅ | Presentación del coche y librea |

---

## Pedidos del paddock

Gemini apunta aquí las piezas nuevas o los cambios que necesite, y Claude los marca cuando estén hechos (con el PR).

| Fecha | Pieza | Para qué | Estado |
|---|---|---|---|
| — | — | — | — |

---

## Historial del contrato

| Fecha | Cambio | Rompe algo |
|---|---|---|
| 30-11-2026 | Primera versión (sacada de `PLAN-BLENDER.md`) | — |
| 30-11-2026 | Bloque 0 de Blender: formato real del manifiesto, cargador `kit3d.ts`, visor, reglas de numeración de anclas, destinos de `PUERTA_`, excepciones del origen (`pie`, `enterrado`), `NAV` solo en interiores y escenas, catálogo de las 49 piezas provisionales y tabla de `USO_` | No (primera entrega de piezas) |
| 30-11-2026 | Bloque 1 de Blender: material `ACENTO`, atributo `_LOD` de las piezas de circuito, campo `datos` del manifiesto y coordenadas propias de las gradas | No (solo añade) |
| 30-11-2026 | Bloque 2 de Blender: `exterior/garaje_modulo`, `garaje_extremo_izq`, `garaje_extremo_der` y `camion_equipo` pasan a ser las piezas buenas (misma clave, medidas y anclas; materiales de fábrica nuevos y `CRISTAL`, `LUZ` y `PANTALLA`). Dato `zf` en `datos` para las piezas de `kit/boxes/` | No (mismas medidas y anclas) |
| 30-11-2026 | Color de `EQUIPO_2` por defecto: el segundo color del equipo si lo tiene y, si no, el tono oscuro de `EQUIPO` (`equipo2()` en `kit3d.ts`), en vez de un gris claro | Sí, de aspecto: donde falte el segundo color, `EQUIPO_2` pasa de gris claro a oscuro. No cambia ninguna clave, medida ni ancla |
| 30-11-2026 | Bloques P2 y P3 de Blender: los 19 `muebles/` y los 6 `interiores/` pasan a ser las piezas buenas (misma clave, medidas, nombres de anclas y `NAV`; material de fábrica nuevo `ORO`; sombras de contacto horneadas en los colores de vértice). Pared delantera de los interiores en la malla `MURO_frente`. Arreglo de `kit.en()`: las anclas de los muebles colocados dentro de un interior (`USO_`, `SITIO_` de mesas, sillas, barra…) estaban en el origen de cada mueble y sin su giro, y pasan a su sitio de verdad (en las escenas, cuando se rehagan en P4). `carro_neumaticos` apoya en el suelo (su caja empieza en y = 0 y no en 0,1; mismo tamaño). El casi negro de `equipo2()` se escribe con su valor real (lineal 0,012 · 0,013 · 0,016, `#1d1e22` en sRGB), que es el que ya usaban los circuitos | Sí, de posición: se mueven las anclas de los muebles dentro de los interiores (mismos nombres). No cambia ninguna clave, medida ni `NAV` |
| 30-11-2026 | P3: recortadas tres medidas de las provisionales que venían de un mueble que atravesaba la pared: `interiores/direccion_carrera` pasa de 13,4 a 12 m de ancho, `hospitality_baja` de 12,8 a 12 m de fondo (la barra se adelanta 1 m y queda dentro de la sala) y `sala_prensa` de 16,2 × 12,05 a 16 × 12 m (el expositor y el fondo de patrocinadores, dentro). El atril de la sala de prensa mira a los periodistas | Sí: cambian esas medidas, `USO_atril` (pasa detrás del atril, z = −4,6, mirando a +z) y en `hospitality_baja` `SITIO_camarero_2` y `SITIO_de_pie_1` a `_3` (1 m hacia +z). No cambia ningún nombre ni el `NAV` |
| 30-11-2026 | Bloque P1 de Blender: las 17 piezas de `exterior/` que quedaban provisionales (las tres hospitality, sala de prensa, dirección de carrera, centro médico, carpa, quiosco, toldo, valla, banco, macetero, pantalla de tiempos, tablón, torniquetes, banderola y farola) pasan a ser las buenas, con la misma clave, medidas, `caja` y anclas (nombre, posición y giro). Material de fábrica nuevo `ROJO` (la cruz y la franja del centro médico). Las que más se repiten llevan dos materiales | No (mismas claves, medidas, cajas y anclas). Se añaden materiales: `EQUIPO_2` (marco de la puerta) y `LUZ` en las hospitality; `LUZ` en casi todos los edificios y en los torniquetes; `ROJO`, `CRISTAL`, `GRIS_OSCURO` y `LUZ` en el centro médico; `METAL` en la pantalla de tiempos y `GRIS_OSCURO` en el tablón. El quiosco cambia `CRISTAL` por `GRIS_OSCURO`, `METAL`, `RÓTULO_1` y `LUZ`, y lleva `EQUIPO_2` también en el frente del mostrador |
| 30-11-2026 | Bloque P4 de Blender: las 3 `escenas/` pasan a ser las buenas (misma clave, medidas, nombres de anclas y `NAV`; sombras de contacto horneadas; pared delantera en la malla `MURO_frente`, como los interiores). Ya no queda ninguna pieza provisional en el paddock. Con el arreglo de `kit.en()`, las anclas de los muebles de `escenas/mercado` pasan a su sitio de verdad: los cuatro `SITIO_sentado` de la mesa y `USO_mesa_negociacion` (z = 0, mirando a −z), y los dos `SITIO_sentado` de cada sofá. `escenas/mercado` se recorta de 16,05 × 12,4 a 16 × 12 m porque la barra atravesaba la pared: la barra pasa a (−5,75, −4,2) y se mueven `SITIO_camarero_1` (−5,75, −4,95) y `SITIO_de_pie_1` a `_3` (z = −3,45) | Sí, de posición: se mueven esas anclas de `escenas/mercado` (mismos nombres) y su medida. No cambia ningún nombre ni el `NAV`; `gala` y `presentacion` no mueven nada |
| 30-11-2026 | Reparto: Gemini queda en pausa y Claude se encarga de lo que queda de `PLAN-PADDOCK-3D.md` (bloque 8 y siguientes), con los archivos que eran de Gemini. Un bloque del paddock puede tocar `src/sim/` en su propio PR, con funciones puras, tests y `finde.ts` sin cambios | No (no cambia ninguna pieza, ruta, material ni ancla) |
| 30-11-2026 | Bloque 3a de Blender: familia nueva `kit/ciudad/` (60 edificios, `<estilo>_NN`, con el color del edificio en `ACENTO`), dato `torre` en `datos` (va en las calles de torres) y material de fábrica nuevo `TEJA` | No (solo añade) |
| 30-11-2026 | Bloque 3b de Blender: siluetas de las manzanas lejanas (`kit/ciudad/lejana_<estilo>_N`, en una caja de 20 × 20 × 20 m con el suelo en y = 0) y dato `alta` en `datos` | No (solo añade) |
| 30-11-2026 | Bloque 4a de Blender: familia nueva `kit/pista/` (torre de tele, comisarios, torre de focos, pilar y tablero del puente, pórtico de salida y soporte de los carteles de frenada) con sus coordenadas, y datos `h0` y `zc` del pórtico | No (solo añade) |
| 3-12-2026 | Bloque 6c de Blender: 11 piezas más en `kit/hitos/` (las Flame Towers con la pantalla aparte, como la Esfera). Se borran 10 `.glb` de `landmarks/` y se limpia `spielberg/toro_acero` (material liso en vez de textura) | No para las piezas. Sí para `landmarks/`: desaparecen esas entradas del manifiesto |
| 1-12-2026 | Bloque 6 de Blender: familia nueva `kit/hitos/` (monumentos a escala real con `datos.alto`, origen en el centro de la base y el frente hacia la pista; la Esfera con la pantalla aparte, `_pantalla`) y materiales de fábrica nuevos `COBRE` y `OCRE`. Se quitan 25 monumentos y 10 `.glb` de `landmarks/` que sustituyen las piezas nuevas | No para las piezas. Sí para `landmarks/`: desaparecen esas entradas del manifiesto |
| 1-12-2026 | Bloque 5 de Blender: familia nueva `kit/especiales/` (túnel de Mónaco, puente de Suzuka, hotel de Yas Marina y las dos norias, en base y rueda), material de fábrica nuevo `PIEDRA`, excepciones del origen `eje` y `calzada`, y dato `eje` (altura del eje) y `alto` de las norias | No (solo añade) |
| 1-12-2026 | Bloque 4b de Blender: `kit/pista/` suma el soporte de los paneles LED, la torre de clasificación, la pantalla gigante, las dos grúas y la caseta de servicio | No (solo añade) |
| 1-12-2026 | Reparto: Gemini vuelve a tener capacidad y recupera sus archivos y lo que queda abierto del paddock (los encuentros sueltos en las mesas de la gala). Claude conserva Blender, los circuitos y los archivos del bloque 8 que creó, hasta que Gemini los retome | No (no cambia ninguna pieza, ruta, material ni ancla) |
