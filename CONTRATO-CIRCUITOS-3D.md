# Contrato de circuitos 3D y forma de trabajar · Muro de Boxes

Este documento es el contrato técnico compartido para construir, compilar, cargar y revisar los mapas 3D de los 31 circuitos del juego.

- **Estrategia y hoja de ruta:** [PLAN-MAPAS-3D.md](PLAN-MAPAS-3D.md).
- **Paddock y piezas reutilizables (`kit/` y `paddock/`):** siguen regidos por [CONTRATO-RECURSOS.md](CONTRATO-RECURSOS.md).
- **Principio de aislamiento con la simulación:** `src/sim/` **nunca** lee ni depende de `data/circuitos-src/` ni de `public/assets/circuitos/`. Todo lo definido aquí es representación 3D, cámaras, coche en pit-lane visual y entorno; la física y las carreras siguen mandadas por `data/circuitos/<id>.json` y `src/sim/track.ts`.

---

## 1. Reparto y propiedad exclusiva de archivos

Los tres modelos trabajan en **ramas propias** y **carpetas exclusivas**, comunicándose a través de este contrato y de PRs pequeños contra `main`.

| Quién | Rol | Archivos y carpetas suyos | No toca |
|---|---|---|---|
| **Antigravity** | **Arquitectura, lógica, encaje PWA y herramientas de datos** | `src/ui/map3d/*` (partición modular, cargador `circuitoGlb`, respaldo procedural, enganche de shaders vivos, integración de `meta.json` para pit-lane/cotas/cámaras, vista aérea 1:1), `public/sw.js`, `src/ui/kit3d.ts`, `src/paddock/personajes.ts`, `tests/service-worker.test.ts`, `scripts/circuitos/extrae.py`, `scripts/circuitos/valida.ts`, `poc3d/editor.html`, `poc3d/editor.ts`, `data/circuitos-src/` (extracción y calibración) | `scripts/circuitos/compila_glb.py`, `scripts/circuitos/blender/`, modelado/shaders de materiales en Blender |
| **GPT** | **Fábrica Blender y estética 3D** | `scripts/circuitos/compila_glb.py`, `scripts/circuitos/blender/`, generación de `public/assets/circuitos/<id>/circuito.glb` y `meta.json`, mejoras visuales/estéticas del render 3D (luz/cielo V1, contraste KTX2 V2, masas de bosque V4, vida V5) dentro de los módulos definidos por Antigravity | `src/sim/`, `public/sw.js`, `scripts/circuitos/extrae.py`, `poc3d/editor.*`, lógica de simulación o carrera |
| **Opus** | **Auditor y revisor independiente** | Revisión de todos los PRs de Antigravity y GPT antes de fusionar a `main`: cumplimiento de este contrato, auditoría de capturas 2D (sobre mapa/ortofoto) y 3D clave, ausencia de solapes en pit-lane/muros/gradas, presupuestos por calidad C1/C2/C3 y ausencia de regresiones | No desarrolla en paralelo sobre ramas activas (salvo fixes puntuales pedidos por Iván) |
| **Compartidos** | — | `CONTRATO-CIRCUITOS-3D.md`, `PLAN-MAPAS-3D.md`, `PENDIENTES.md`, `package.json`, `.github/workflows/pages.yml` | Se tocan solo en PRs pequeños dedicados, explicando el motivo y registrando cambios de contrato en la sección «Historial del contrato» |

### Reglas de trabajo entre agentes
- Cada agente trabaja en **su propia rama**, partiendo siempre de `main` actualizado.
- Ningún agente edita archivos propiedad de otro modelo sin pedirlo antes en el PR o a través de Iván.
- Todo PR debe pasar `npm run check`, `npm test`, `npm run build` y, cuando afecte a `data/circuitos-src/` o `public/assets/circuitos/`, el validador de circuito (`scripts/circuitos/valida.ts`) junto con capturas 2D/3D de verificación.
- Cualquier cambio que rompa un nombre de nodo, material, UV o campo de `meta.json` se aprueba primero en un PR separado de `CONTRATO-CIRCUITOS-3D.md` antes de aplicarlo en el compilador o el motor.

---

## 2. Sistema de coordenadas único

El contrato mantiene exactamente la misma convención métrica que `src/ui/map3d.ts` (`buildTrackData`) y `src/sim/track.ts` (`buildTrack`):

1. **Espacio 2D del juego `(gx, gy)` en metros** *(usado en `data/circuitos-src/<id>.json` y `public/assets/env-tracks/<id>.json`)*:
   - Es el plano de `tr.xs`, `tr.ys` que devuelve `buildTrack(d)` a partir de `data/circuitos/<id>.json` (`puntos * escala`).
   - El origen `(cx, cy)` del circuito es el centro de la caja envolvente de `tr.xs`, `tr.ys`:
     - `cx = (min(tr.xs) + max(tr.xs)) / 2`
     - `cy = (min(tr.ys) + max(tr.ys)) / 2`
2. **Espacio 3D glTF / Three.js `(x, y, z)` en metros, Y arriba** *(usado en `circuito.glb` y `meta.json`)*:
   - `x = gx - cx`
   - `z = -(gy - cy)`
   - `y = elevación_relativa`, desplazada verticalmente para que el punto más bajo de la pista sea **`y = 0`** (`min(H) = 0`), igual que en `buildTrackData`.
3. **Orientación y lado de pista**:
   - El parámetro `s` recorre la vuelta de `0` a `longitud` en sentido de marcha.
   - Si `(tx, tz)` es la tangente unitaria en planta en sentido de marcha, el vector hacia la **derecha** (`+1`) es `(-tz, tx)` y hacia la **izquierda** (`-1`) es `(tz, -tx)`.
   - Los ángulos `ang` en planta 2D `(gx, gy)` corresponden a rotación `+ang` en el eje `Y` en Three.js (consistente con las gradas de `entorno.py` y los edificios de Overture).

---

## 3. Contrato 1 · Fuente vectorial editable (`data/circuitos-src/<id>.json`)

Fichero JSON único por circuito que reúne lo extraído (OSM, LiDAR, Overture, ortofotos abiertas) y lo calibrado manualmente en `poc3d/editor.html`. Es la **única fuente de verdad** para el compilador Blender.

```json
{
  "version": 1,
  "id": "monza",
  "metadatos": {
    "fuentes": ["TUMFTM", "OSM Overpass", "TINITALY 1.1", "Lombardia LiDAR 1m"],
    "licencias": ["LGPL-3.0", "ODbL", "CC-BY-4.0"],
    "fechasVuelo": { "lidar": "2022", "ortofoto": "2023" },
    "calibradoEn": "2026-12-15",
    "errorEstimadoM": 0.5
  },
  "georef": {
    "cx": 152.4,
    "cy": 241.8,
    "hMin": 176.2,
    "longitud": 5790.1,
    "lat0": 45.6205,
    "lon0": 9.2812
  },
  "pista": {
    "overrides": [
      { "s0": 880, "s1": 1030, "anchoIzq": 6.2, "anchoDer": 6.2, "peralteRad": 0.0 }
    ]
  },
  "pitlane": {
    "lado": 1,
    "invertido": false,
    "ancho": 9.5,
    "anchoExplanada": 8.0,
    "polilinea": [[0.0, 0.0], [10.0, 4.0]],
    "tramos": { "entradaFin": 180.0, "garajesIni": 210.0, "garajesFin": 510.0, "salidaIni": 540.0 },
    "cajones": [{ "indice": 0, "u": 225.0, "gx": 5.0, "gy": 12.0, "ang": 1.57 }],
    "muro": { "uIni": 170.0, "uFin": 560.0, "altura": 1.0, "tipo": "concrete" }
  },
  "pianos": [
    { "s0": 895, "s1": 1020, "lado": 0, "ancho": 1.4, "estilo": "flat", "colores": [1656698, 15461872, 12721956], "astroturf": false }
  ],
  "escapatorias": [
    { "id": "t1_grava", "poligono": [[80.0, 900.0], [120.0, 910.0]], "material": "grava", "color": 12759691, "prioridad": 1 }
  ],
  "muros": [
    { "id": "muro_t1_ext", "polilinea": [[75.0, 880.0], [130.0, 935.0]], "tipo": "tecpro", "colores": [12852774, 15461872], "valla": true, "publicidad": true, "altura": 1.1 }
  ],
  "gradas": [
    { "id": "centrale", "nombre": "Tribuna Centrale", "gx": -18.0, "gy": -45.0, "ang": 1.57, "largo": 180.0, "fondo": 22.0, "alto": 15.0, "estilo": "principal", "colorIdx": 0 }
  ],
  "edificios": [
    { "id": "boxes_main", "tipo": "boxes", "gx": 18.0, "gy": -45.0, "ang": 1.57, "largo": 260.0, "fondo": 18.0, "alto": 12.0, "piezaKit": "moderna" }
  ],
  "entorno": {
    "bosques": [{ "poligono": [[200.0, 200.0]], "alturaMedia": 18.0, "densidad": 0.85 }],
    "usosSuelo": [{ "poligono": [[-300.0, -300.0]], "tipo": "prado" }],
    "especiales": { "tuneles": [], "puentes": [], "arcos": [] }
  },
  "camarasTv": [
    { "s0": 800, "s1": 1080, "gx": 95.0, "gy": 890.0, "h": 9.0, "fov": 28 }
  ]
}
```

### Reglas del esquema `circuitos-src`
- **`pitlane` único**: **todos los circuitos** usan esta misma estructura de polilínea continua (entrada desde pista → calle rápida y explanada → incorporación a pista). Quedan eliminadas las ramas separadas OSM vs sintético en los circuitos compilados.
- **`pitlane.ancho` y `pitlane.anchoExplanada`**: `ancho` es la anchura de la calle rápida (`PITLANE`, centrada en `polilinea`) y `anchoExplanada` (opcional; por defecto `8.0` m en circuitos permanentes y `6.0` m en urbanos) es la anchura de la calle de trabajo (`BOXES_EXPLANADA`) entre el borde de la calle rápida y la fachada de `boxes_principal`. Los `cajones` se sitúan en el centro de la calle de trabajo (a `ancho / 2 + anchoExplanada / 2` hacia el lado de boxes, fuera de la calle rápida) y la fachada delantera de `boxes_principal` queda a `ancho / 2 + anchoExplanada` del eje del pit-lane.
- **`lado`**: `-1` izquierda, `0` ambos (solo donde tenga sentido, como pianos o saltos simétricos), `+1` derecha.
- **Prioridad de `escapatorias`**: si dos polígonos se solapan, gana el de mayor `prioridad` (p. ej. trampa de grava `prioridad: 2` recortada sobre asfalto pintado `prioridad: 1`).
- **Tipos permitidos**:
  - `escapatorias[].material`: `"asfalto" | "asfalto_pintado" | "grava" | "hierba" | "tierra"`.
  - `muros[].tipo`: `"concrete" | "armco" | "tecpro" | "tyres"`.
  - `gradas[].estilo`: `"principal" | "clasica" | "moderna" | "temporal"`.
  - `edificios[].tipo`: `"boxes" | "torre" | "paddock" | "landmark" | "edificio"`.
  - `entorno.usosSuelo[].tipo`: `"prado" | "campo" | "paddock" | "aparcamiento" | "camino" | "agua" | "urbano"`.

---

## 4. Contrato 2 · Paquete compilado (`public/assets/circuitos/<id>/`)

Para cada circuito compilado, `scripts/circuitos/compila_glb.py` produce dos archivos:
1. `public/assets/circuitos/<id>/circuito.glb` (comprimido con **Draco**, escala 1:1 en metros, Y arriba, **sin texturas fotográficas grandes incrustadas**).
2. `public/assets/circuitos/<id>/meta.json` (tabla de cotas, spline del pit-lane, cajones, cámaras TV y métricas).

### 4.1 Submeshes / nodos dentro de `circuito.glb`

El motor busca nodos por su nombre exacto para conectar shaders dinámicos, colisiones visuales, sombras y niveles de detalle (`_LOD0` para vista cercana/TV/a bordo y `_LOD1` para vista aérea/lejana; si un nodo no lleva sufijo `_LOD0`/`_LOD1`, se muestra en ambas):

| Nodo en el `.glb` | Obligatorio | UV0 requerida | Qué engancha el motor en tiempo real |
|---|---|---|---|
| `PISTA` | Sí | `u` transversal en `[-1, 1]`, `v = s` (m) | Shader vivo de asfalto (lluvia, secado por trazada, goma, *marbles*, línea blanca, parrilla, banderas amarillas, capa táctica) |
| `PITLANE` | Sí | `u` transversal en `[-1, 1]`, `v = dist_pit` (m) | Shader de calle de boxes con bordes y humedad |
| `BOXES_EXPLANADA` | Sí | `u` transversal en `[0, 1]`, `v = dist_pit` (m) | Shader de hormigón con losas, manchas, marcas de cajón y rodadas |
| `PIANOS` | Sí | `u` en `[0, 1]` (o `(1, 2]` si incluye astroturf), `v = s` (m) | Shader de pianos estriados/planos/elevados y astroturf |
| `ESCAPATORIAS_GRAVA` | No | `u` distancia al borde (m), `v` longitudinal (m) | Shader de grava rastrillada |
| `ESCAPATORIAS_ASFALTO` | No | `(x, z)` o `(u, v)` en metros | Shader de asfalto secundario |
| `ESCAPATORIAS_PINTADO` | No | `u` distancia al borde (m), `v` longitudinal (m) | Shader de escapatoria pintada con patrón/acento |
| `ESCAPATORIAS_HIERBA` | No | `(x, z)` en metros | Shader de hierba segada |
| `MUROS_HORMIGON`, `MUROS_ARMCO`, `MUROS_TECPRO`, `MUROS_NEUMATICOS` | No | `u` en `[0, 3]` (cara pista/tapa/trasera), `v` longitudinal (m) | Shaders de barreras FIA 3D + sombras |
| `VALLAS` | No | `u` altura `[0, 1]`, `v` longitudinal (m) | Shader transparente de malla metálica y postes |
| `PUBLICIDAD` | No | `u` `[0, 1]`, `v` longitudinal (m) | Atlas `uAds` de vallas F1 |
| `GRADAS_LOD0`, `GRADAS_LOD1` | No | UV de asientos/estructura | Público animado/sombreado (`MAT_PUBLICO`) + sombras |
| `BOXES_LOD0`, `BOXES_LOD1` | No | UV estándar | Colores de equipo (`MAT_EQUIPO`), cristales y luces nocturnas |
| `EDIFICIOS_LOD0`, `EDIFICIOS_LOD1` | No | UV estándar | Iluminación nocturna en cristales y sombras |
| `TERRENO_CERCANO` | Sí | `(x, z)` en metros + `COLOR_0` para variación/usos del suelo | Material compartido de terreno conectado al terreno lejano del motor |
| `BOSQUE_MASAS_LOD0`, `BOSQUE_MASAS_LOD1` | No | UV + `COLOR_0` de variación | Masas continuas de bosque baratas que sustituyen a los árboles sueltos |

- **Normales en `PISTA` y `PITLANE`**: siempre **suaves** (calculadas desde la pendiente y el peralte), nunca facetadas.
- **Sin solapes de profundidad (z-fighting)**: las superficies coexistentes (calzada, pianos, escapatorias, terreno cercano) van recortadas limpiamente en malla o con separación vertical real (≥ 0,02 m) sin coplanaridad.

### 4.2 Materiales de contrato dentro de `circuito.glb`

El compilador asigna estos nombres exactos de material para que el cargador los enlace con los materiales, texturas compartidas (`tex-alta/*.ktx2`), niebla, clima y luces nocturnas del motor:

- Superficies de pista y entorno: `MAT_PISTA`, `MAT_PIT`, `MAT_HORMIGON_BOXES`, `MAT_PIANO`, `MAT_GRAVA`, `MAT_HIERBA`, `MAT_ASFALTO_ESC`, `MAT_ASFALTO_PINTADO`, `MAT_TERRENO`, `MAT_BOSQUE`.
- Protecciones: `MAT_MURO`, `MAT_ARMCO`, `MAT_TECPRO`, `MAT_NEUMATICOS`, `MAT_VALLA`, `MAT_PUBLICIDAD`.
- Arquitectura y vida: `MAT_GRADA`, `MAT_PUBLICO`, `MAT_CRISTAL`, `MAT_LUZ`, `MAT_EQUIPO`, `MAT_EQUIPO_2`, `MAT_HORMIGON_EDIF`, `MAT_METAL`.

### 4.3 Esquema de `meta.json`

```json
{
  "version": 1,
  "id": "monza",
  "hashGlb": "a1b2c3d4e5f6",
  "bytesGlb": 2480120,
  "triangulosLod0": 145000,
  "triangulosLod1": 42000,
  "drawCalls": 24,
  "georef": { "cx": 152.4, "cy": 241.8, "hMin": 176.2, "longitud": 5790.1 },
  "pista": {
    "pasoM": 2.0,
    "cotas": [0.42, 0.43],
    "peraltes": [0.0, 0.0]
  },
  "pitlane": {
    "longitud": 612.5,
    "entradaS": 5410.0,
    "salidaS": 310.0,
    "puntos": [[18.2, 0.0, 120.5, 5410.0]],
    "cajones": [[24.1, 0.0, 45.0, 1.57]]
  },
  "bosque": {
    "borde": [[95.0, 1.2, -648.2, 16.5]]
  },
  "camarasTv": [
    { "s0": 800, "s1": 1080, "pos": [95.0, 9.0, -648.2], "fov": 28 }
  ],
  "licencias": ["..."]
}
```

- **`bosque.borde` (opcional en v1)** contiene hasta **4.000** puntos del lindero visible desde la pista, a un máximo de **80 m** del eje en planta y separados unos **6–10 m** a lo largo de cada tramo. Cada entrada `[x, y, z, altura]` expresa en metros la base del árbol en el espacio 3D del §2 (`y` a la cota del terreno) y su altura positiva desde la base. Se excluyen claros, escapatorias, muros, gradas y la reserva de 10 m desde el borde de la pista. Si falta `bosque` o `borde`, o la lista está vacía, el motor no instancia árboles de lindero.
- **Regla de oro de `meta.json`**: los coches sobre la pista y en el pit-lane usan **`pista.cotas` / `pista.peraltes`** y **`pitlane.puntos` / `pitlane.cajones`** en espacio 3D exacto `(x, y, z)`, nunca las reglas antiguas de `map3d.ts`. Así es imposible que un coche flote o atraviese un muro del GLB.
- **Respaldo automático**: si `circuito.glb` o `meta.json` no existen para un circuito o fallan al descargar sin red ni caché, el motor carga automáticamente el generador procedural actual. Nunca hay pantalla de error ni bloqueo.

---

## 5. Presupuestos, almacenamiento PWA y protocolo de verificación

### 5.1 Unidad de medida y presupuestos objetivo

El HUD del juego (`src/ui/sessionView.ts` y `src/ui/map3d.ts`) reporta `renderer.info.render.triangles` y `renderer.info.render.calls`, que **acumulan todas las pasadas del fotograma** (sombras + escena principal + pasada de normales de GTAO en C2/C3). Para evitar confusiones, distinguimos:

| Métrica | Límite del paquete (`circuito.glb`) | Límite total de fotograma en móvil (HUD, C2/C3 con coches + efectos) |
|---|---|---|
| Peso del paquete (`circuito.glb` Draco + `meta.json`) | **≤ 2–5 MB** | Caché `muro-pesados` LRU (6 circuitos / 200 MB) |
| Triángulos del circuito | **≤ 250 k (`LOD0`)** · **≤ 60 k (`LOD1`)** | **≤ 1,0–1,2 M** a bordo · **≤ 550 k** en vista aérea *(hoy Monza C3 marca 1,8 M y 991 k por ~1.880 árboles sueltos)* |
| Draw calls del circuito | **≤ 25–35 llamadas** | **≤ 95–110 llamadas** en pantalla |
| Texturas propias incrustadas en el GLB | **0 MB** *(atlas/KTX2 compartidos del motor)* | Sin VRAM extra por circuito |
| Fluidez objetivo en móvil real (C2 y C3) | — | **≥ 55–60 fps** constantes |

### 5.2 Almacenamiento en el repo y despliegue PWA
- Los paquetes validados se guardan en `public/assets/circuitos/<id>/` y entran automáticamente en `dist/pesados.json` (`scripts/pesados.ts`) y en la caché `muro-pesados` de `public/sw.js`.
- **Regla de higiene Git**: nunca hacer commit de GLBs de pruebas intermedias. Solo se commitea el GLB cuando pasa la auditoría de Opus. Tope práctico de trabajo en Git: **~250–300 MB**. Si al escalar a los 31 circuitos nos acercamos al tope, los GLB se moverán a GitHub Releases descargados en `.github/workflows/pages.yml` sin cambiar el contrato ni el cargador.

### 5.3 Protocolo de verificación visual y checklist de Opus

Para no mezclar meteorología con calidad de render, toda verificación visual usa **3 condiciones fijas**:
1. **Mediodía despejado** (`hora=dia`, `nubes=0`).
2. **Mediodía nublado** (`hora=dia`, `nubes=0.8`).
3. **Atardecer** (`hora=tarde`, `nubes=0.2`).

En cada circuito compilado se inspeccionan:
- **Captura 2D** en `poc3d/editor.html` superponiendo trazado, pit-lane, escapatorias, muros y gradas sobre mapa OSM / ortofoto abierta.
- **Capturas 3D** en `visor3d.ts`: vista `abordo` (recta/curva clave), vista `circuito` (aérea 1:1 completa), vista `boxes` (parada en boxes) y 2 curvas emblemáticas del circuito.

**Compuerta de Opus antes de fusionar a `main`:**
- [ ] Validador de esquema y presupuestos (`scripts/circuitos/valida.ts`) en verde.
- [ ] `npm run check`, `npm test` y `npm run build` en verde.
- [ ] Cero solapes en pit-lane (entrada, garajes, muro de separación, salida), escapatorias, muros y gradas en la captura 2D y las vistas 3D.
- [ ] Coches y parada en boxes alineados con `meta.json` sin atravesar muros ni flotar.
- [ ] Shaders vivos funcionando sobre `PISTA` y `PITLANE` (lluvia/charcos, trazada, banderas amarillas) en día, nublado y noche.
- [ ] Licencias y procedencia de datos registradas en `data/circuitos/LICENCIA-*.txt` (prohibido Google, Esri y Bing).

---

## 6. Historial del contrato

| Fecha | Cambio | Rompe algo |
|---|---|---|
| 14-12-2026 | Primera versión de `CONTRATO-CIRCUITOS-3D.md`: reparto Antigravity / GPT / Opus, coordenadas únicas, esquema `data/circuitos-src/<id>.json` (v1), especificación `circuito.glb` + `meta.json` (v1), presupuestos reales por calidad y protocolo de verificación | No (nuevo contrato de circuitos) |
| 14-12-2026 | Añadido el campo opcional `pitlane.anchoExplanada` al esquema `circuitos-src` (v1) para separar la anchura de la calle de trabajo (`BOXES_EXPLANADA`) entre el borde de `PITLANE` y la fachada de `boxes_principal`, colocando los `cajones` en el centro de dicha calle | No (campo opcional con valor por defecto en v1) |
| 15-12-2026 | El §4.3 incorpora `bosque.borde` para instanciar árboles en el lindero visible desde la pista | No (opcional en v1) |
