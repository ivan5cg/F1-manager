# Contrato de recursos y forma de trabajar · Muro de Boxes

Este es el único documento que comparten los dos planes del 3D:

- [PLAN-PADDOCK-3D.md](PLAN-PADDOCK-3D.md), el paddock como centro de la temporada, a cargo de **Gemini**.
- [PLAN-BLENDER.md](PLAN-BLENDER.md), la arquitectura de circuitos y del paddock con scripts de Blender, a cargo de **Claude**.

Aquí están el reparto, la forma de trabajar, el contrato que cumplen todas las piezas de Blender y los pedidos del paddock. Es corto a propósito: si cambia algo de aquí, los dos tienen que enterarse.

---

## Reparto y propiedad de los archivos

| Quién | Qué hace | Archivos suyos | No toca |
|---|---|---|---|
| **Claude** | Todo lo de Blender, la integración de las piezas en los circuitos y las piezas del paddock (bloques P1 a P4 de `PLAN-BLENDER.md`) | `PLAN-BLENDER.md`, `scripts/blender/`, `scripts/paddock/`, `public/assets/kit/`, `public/assets/paddock/`, `docs/blender/`, `src/ui/map3d.ts`, `src/ui/trackKit.ts`, `src/ui/landmarks.ts`, `src/ui/trackVisuals.ts` | `src/paddock/`, `src/sim/encuentros.ts`, las salas y la interfaz del paddock |
| **Gemini** | El resto del plan del paddock: salas, escena, cámara, navegación, personajes, rutinas, encuentros, diálogos e interfaz. **Carga** las piezas de Blender según este contrato | `PLAN-PADDOCK-3D.md`, `src/paddock/`, `src/ui/salas/`, `src/sim/encuentros.ts`, `src/ui/hubs.ts`, `src/ui/main.ts`, los recursos de personajes y animaciones (`public/assets/paddock/personajes/`) y sus tests | `scripts/blender/`, los `.glb` generados por Blender, `map3d.ts` |
| **Compartidos** | — | `CONTRATO-RECURSOS.md`, `package.json`, `public/sw.js`, `vite.config.ts`, `src/ui/audio.ts`, `src/sim/` (salvo `encuentros.ts`) | Se tocan solo en PRs pequeños que no lleven nada más, y explicando el porqué en el PR |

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
| **H0** | Claude: bloque 0 de Blender (infraestructura y **piezas provisionales** de todo el paddock con medidas, anclas y `NAV` definitivos) | Gemini puede montar escena, cámara y navegación (sus bloques 1 y 3) sobre las provisionales |
| **H1** | Claude: bloque 2 (edificio de boxes) y P1 (exterior del paddock) | El paddock exterior de Gemini pasa a tener el aspecto definitivo, sin cambiar código |
| **H2** | Claude: P2 (mobiliario) y P3 (interiores) | Bloque 4 de Gemini (interiores completos) |
| **H3** | Claude: P4 (escenas de fuera de temporada) | Bloque 8 de Gemini (fuera de temporada) |

El bloque 0 de Gemini (reorganizar los menús en salas) no depende de nada y puede empezar ya.

---

## El contrato

Todo lo que sale de Blender cumple estas reglas. Si alguna cambia, se cambia aquí primero.

### Medidas y orientación
- **Metros**, escala real.
- glTF con **Y hacia arriba** (Blender exporta Z arriba y el exportador convierte).
- **El frente de la pieza mira hacia +Z**: es la fachada de un edificio, el lado de la pista de una grada o la entrada de una sala.
- **Origen en el suelo** (y = 0), en el centro de la planta, salvo los módulos que se repiten, que lo tienen en su extremo izquierdo para encadenarlos sin cálculos.

### Rutas y nombres
- Circuitos: `public/assets/kit/<familia>/<pieza>.glb`, por ejemplo `kit/gradas/tramo_10m.glb`.
- Paddock: `public/assets/paddock/<grupo>/<pieza>.glb`, con los grupos `exterior`, `interiores`, `muebles` y `escenas`.
- Nombres en minúsculas, con guiones bajos y sin tildes. `_lo` es la versión ligera.
- Manifiestos `public/assets/kit/manifest.json` y `public/assets/paddock/manifest.json`, con este formato por pieza:
  ```json
  "gradas/tramo_10m": { "glb": "gradas/tramo_10m.glb", "lo": "gradas/tramo_10m_lo.glb", "tam": [10, 9.5, 14], "tris": 2400, "kb": 38, "anclas": ["sig"], "version": 3 }
  ```
  El juego solo carga lo que figura en el manifiesto. Mientras una pieza no está, usa la provisional o lo que hay ahora (igual que funciona `landmarks/manifest.json`).

### Materiales (por nombre, para que el código los cambie)
| Material | Uso | Quién le da valor |
|---|---|---|
| `EQUIPO` | Partes con el color del equipo (garajes, hospitality, camiones, ropa de las salas) | El juego, según el equipo |
| `EQUIPO_2` | Segundo color del equipo | El juego |
| `CRISTAL` | Cristaleras, transparente y con reflejo | Fijo, de noche se enciende |
| `RÓTULO_n` | Huecos para rótulos y publicidad, con UV de 0 a 1 en el hueco | El juego pinta la marca o el escudo |
| `PÚBLICO` | Zona de asientos de las gradas | El sombreador de público actual |
| `LUZ` | Focos y luces que se encienden de noche | El juego |
| `PANTALLA` | Pantallas de TV o cronometraje | El juego (puede poner una textura viva) |
| El resto | Hormigón, metal, blanco, madera, moqueta… con su color de fábrica | Fijo |

En las piezas de circuito, además, cada vértice lleva el atributo **`_PAT`** con el dibujo que ya entiende el sombreador de `map3d.ts` (0 liso · 1 público · 2 cristal · 3 garaje · 4 rótulo · 5 fachada clásica · 6 muro cortina · 7 celosía · 8 cubierta · 9 hormigón · 10 foco). Así se mantienen el público de colores, los garajes con el color de cada equipo, los rótulos y las luces de noche sin rehacer el sombreador.

### Anclas (objetos vacíos dentro del `.glb`)
| Prefijo | Para qué | Ejemplo |
|---|---|---|
| `SIG` | Dónde se engancha el siguiente módulo de una fila | Final de un tramo de grada o de un garaje |
| `PUERTA_<destino>` | Puerta que lleva a otra escena o sala | `PUERTA_interior_garaje` |
| `USO_<objeto>` | Objeto que se toca y abre un menú | `USO_pizarra_reglajes`, `USO_mesa_planos`, `USO_atril` |
| `SITIO_<acción>` | Dónde se coloca un personaje y qué hace allí | `SITIO_sentado`, `SITIO_de_pie`, `SITIO_mecanico`, `SITIO_periodista` |
| `CAM_<nombre>` | Posición de cámara sugerida | `CAM_entrada` |
| `COCHE_n` | Dónde va un coche (garajes) | `COCHE_1`, `COCHE_2` |

### Suelo transitable (solo el paddock)
Cada escena del paddock incluye un objeto **`NAV`**, una malla plana con el suelo por el que se puede andar. Gemini la convierte en la cuadrícula de 1 m de su navegación. No se dibuja.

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
