# Plan · Editor de circuitos sobre el procedural y piezas de Blender en el mapa

> Decidido el 15 de diciembre de 2026. Sustituye a [PLAN-MAPAS-3D.md](PLAN-MAPAS-3D.md), que se abandona.
> Las piezas de Blender siguen regidas por [CONTRATO-RECURSOS.md](CONTRATO-RECURSOS.md).

## 1. Decisión: se abandona el plan de circuitos compilados en GLB

**Qué se intentó.** Entre el 14 y el 15 de diciembre de 2026 se llevó Monza de principio a fin por el camino de
`PLAN-MAPAS-3D.md`: fuente vectorial (`data/circuitos-src/`), compilador Blender/Draco a `circuito.glb` + `meta.json`
y motor que carga el paquete (PRs #208 a #227). El paquete llegó a cumplir el contrato: nombres, UVs, presupuestos,
parada en boxes sobre la explanada y bandera amarilla en el pit-lane.

**Por qué se abandona.**
- El resultado visual no convenció. El bosque visto a bordo pasó de pared verde a cordillera, y cada arreglo pedía
  otra vuelta entre compilador (GPT), motor (Antigravity) y auditoría (Opus).
- El trazado procedural actual ya está bien: la pista en sí, salvo quizá los anchos. Rehacer cada circuito desde datos
  externos (OSM, LiDAR) y compilarlo es mucho más caro que corregir lo que hay.
- Iván quiere hacer el ajuste fino él mismo, viendo el circuito, sin pasar por un compilador.

**Qué se conserva y qué se descarta.**

| Se queda en `main` | Estado |
|---|---|
| Compilador (`scripts/circuitos/compila_glb.py`, `scripts/circuitos/blender/`), extractor y esquema (`scripts/circuitos/`), `data/circuitos-src/monza.json`, `poc3d/editor.*` | Inactivo. No se mantiene. |
| Cargador del paquete en el motor (`src/ui/map3d/circuitoGlb.ts`, `materialesGlb.ts`) | Inactivo: sin `public/assets/circuitos/<id>/` el motor usa siempre el procedural. |
| Ahorro de triángulos del #227 (ruedas sin sombra, menos coches con modelo detallado), parámetros `nubes=` y `bandera=` del visor, arreglo `?v=` del service worker y caché `muro-pesados` | Activo y útil. Se queda. |

Se cierran sin fusionar los PRs #216 (GLB de Monza), #228 (contrato `bosque.borde`), #229 (lindero del bosque) y
#230 (árboles del lindero y shader de hojas). Sus ramas quedan en GitHub por si algo se aprovecha.
Si algún día se retira el código inactivo, será en un PR aparte.

## 2. El nuevo camino

Partir del circuito procedural que ya se ve en el juego y darle a Iván un editor para corregirlo a mano:
pista y anchos, pianos, escapatorias, grava, barreras y vallas, gradas, pit-lane y boxes.
Lo editado se guarda en datos del repo y el juego lo dibuja con el mismo motor de siempre, sin compilar nada.
Las piezas con forma propia (gradas, edificios de boxes, barreras y vallas) se hacen en Blender y se colocan desde el editor.

Hoy cada circuito se describe así:
- `data/circuitos/<id>.json`: trazado (`puntos`, `escala`), anchos (`ancho`, 256 muestras), boxes (`entrada`, `salida`, `lado`)
  y relieve. **Lo usa también la simulación.**
- `src/ui/trackVisuals.ts` (`TRACK_VISUALS`, un perfil por cada uno de los 31 circuitos): todo lo visual por tramos de la vuelta (de `s0` a `s1` en
  metros y por lado): pianos, salchichas, grava, asfalto pintado, escapatorias, tipo y distancia de las barreras,
  gradas, rampas del pit-lane y tramo del edificio de boxes. **Solo lo usa el 3D.**
- `public/assets/kit/`: 142 piezas de Blender (tramos de gradas, garajes, plantas y torres de boxes, pórticos, torres,
  hitos de cada circuito). Hoy el motor decide solo dónde van.

## 3. Fases

### Fase 0 · Datos visuales fuera del código (hecha)
- [x] Pasar cada perfil de `TRACK_VISUALS` a `data/visuales/<id>.json` con el mismo esquema (`TrackVisualProfile`
  sigue siendo el tipo). `getTrackVisual()` los lee de ahí.
- [x] Script de migración que los genera desde el `.ts` actual y test que compruebe, para los 31 circuitos, que el perfil
  leído es idéntico al de antes. **Sin ningún cambio visual.**

Así el editor puede guardar un JSON en vez de reescribir código TypeScript.

### Fase 1 · Editor en el navegador (hecha, PRs #233 a #235)
- [x] Página de desarrollo (`npm run dev`) con el **motor 3D real** del juego, en escala 1:1 (sin el ensanchado `Wov`
  de la vista aérea), una vista cenital 2D del trazado y un panel lateral.
- [x] Selector de circuito y capas: pianos y salchichas, grava y tiras de grava, asfalto pintado, escapatorias,
  barreras (tipo, lado y distancia), vallas y publicidad, gradas, pit-lane (`pitEntryLead`, `pitExitExtend`, rampas)
  y tramo de boxes.
- [x] Edición: seleccionar en 3D o en 2D, arrastrar los extremos `s0`/`s1` sobre la pista, cambiar lado, ancho y tipo
  en el panel, añadir y borrar tramos, deshacer. El circuito se redibuja al momento.
- [x] **Guardar:** un endpoint del servidor de desarrollo de Vite escribe `data/visuales/<id>.json` tras validarlo con
  el esquema. Iván revisa el cambio con git y lo sube. El editor no se publica en la PWA.

### Fase 2 · Anchos y pit-lane de la simulación (descartada por Iván el 31-12-2026)
- [ ] Editar `ancho` de `data/circuitos/<id>.json` por tramos (pincel sobre la pista), y si hace falta `boxes.entrada`
  y `boxes.salida`.
- [ ] Al guardar, el editor avisa de que **cambia la simulación**. Después: `npm test`, `npx tsx scripts/realismo.ts`
  y recalibrar con `scripts/calibra.ts`. Commit propio que diga que mueve resultados (regla de `AGENTS.md`).
- Decidido: se edita el ancho real, uno solo para dibujo y simulación, y se recalibra.

### Fase 3 · Piezas de Blender en el mapa (descartada por Iván el 31-12-2026)
- [ ] **Colocar piezas del kit desde el editor:** lista `piezas` en `data/visuales/<id>.json` con la clave de la pieza y
  su sitio, por estación (`s`, lado, distancia y giro) o libre (`x`, `z`, giro). El motor las instancia con
  `src/ui/kit3d.ts`. Donde haya piezas colocadas a mano, sustituyen a las automáticas (gradas, edificio de boxes).
- [ ] **Piezas nuevas para barreras y vallas** (pedido nuevo en `CONTRATO-RECURSOS.md`): módulos de muro de hormigón,
  guardarraíl, Tecpro, neumáticos, valla de malla y publicidad. El motor los repite con instancias a lo largo de los
  tramos de barrera, en lugar de las cintas actuales.
- [ ] Presupuesto: a bordo, en calidad 3, por debajo de 1,0 M triángulos (hoy unos 0,8 M en Monza). Medir también en móvil.

### Fase 4 · Monza como piloto y después el resto
- [ ] Iván ajusta Monza con el editor. Revisión y capturas a bordo, en boxes y en aérea.
- [ ] Resto de circuitos a su ritmo, empezando por los que Iván vea peor.

## 4. Reparto propuesto

| Quién | Qué |
|---|---|
| **Antigravity** | Fases 0, 1, 2 y la parte de motor de la 3 (datos, editor, guardado, instanciado de piezas). |
| **GPT** | Piezas nuevas de Blender de la fase 3, con `scripts/blender/construye.py` y `CONTRATO-RECURSOS.md`. |
| **Opus** | Revisión de cada PR antes de fusionar: sin cambios visuales en la fase 0, simulación recalibrada en la 2, presupuesto en la 3. |
| **Iván** | Ajuste fino de cada circuito con el editor. |

## 5. Riesgos

| Riesgo | Contención |
|---|---|
| Redibujar el circuito entero en cada cambio es lento | Aceptable para editar; si molesta, redibujar solo la capa tocada. |
| Cambiar anchos o boxes mueve la simulación | Solo en la fase 2, con aviso, recalibración y commit propio. |
| Guardar desde el navegador | Solo en el servidor de desarrollo, con validación del esquema; nunca en la PWA publicada. |
| Piezas de Blender demasiado pesadas | Presupuestos de `CONTRATO-RECURSOS.md` e instancias; medir en móvil. |
