# Plan de Mejoras — Paddock 3D

> **Estado**: ✅ **Completado** (las 4 fases implementadas y verificadas con `tsc --noEmit`, `vite build` y 89/89 tests).
> Documento generado tras auditoría visual en **VIVO** (`calidad = 2`, exterior, `modo=apie`, `muestra=jefes`, `noche+lluvia`, 6 interiores y 3 escenas especiales) y análisis técnico de `src/paddock/*` y `public/assets/paddock/`.

---

## 1. Personajes: Rombo tipo Sim, Cuerpos y Postura ✅

### 1.1 Quitar el rombo de la cabeza (`rombo_jugador`) ✅
- **Estado actual**: `crearMarcaJugador()` (`src/paddock/personajes.ts:560-580`) crea un anillo dorado en el suelo (`anillo_jugador`) y un octaedro flotante sobre la cabeza (`rombo_jugador`, `y = 2.28`), animado en `personajes.ts:973` y `personajes.ts:1484`.
- **Qué hacer**:
  - Eliminar `rombo` de `crearMarcaJugador()` y dejar únicamente `anillo_jugador` en el suelo (o un indicador sutil en el suelo), mucho más sobrio y acorde a un juego de gestión F1.
  - Limpiar las referencias a `getObjectByName("rombo_jugador")` en `personajes.ts:973` y `personajes.ts:1484`.

### 1.2 Cuerpos "super musculados" y postura de "a punto de salir a correr" ✅
- **Por qué ocurre**:
  1. **Malla base Quaternius** (`public/assets/paddock/personajes/hombre.glb` y `mujer.glb`, procesados por `scripts/prepara_personajes.py`): tienen silueta estilizada con hombros/dorsales muy anchos, cintura estrecha y piernas gruesas, además de una textura UV de 8 zonas con cortes duros que refuerza el aspecto de "traje ceñido".
  2. **Escala `ancha` en `ESCALA_COMPLEXION`** (`src/paddock/jefes.ts:50-55`): `[1.13, 0.98, 1.1]` ensancha todavía más los hombros.
  3. **Clip `parado` (`Idle`)**: la pose por defecto abre los brazos hacia los lados y separa/flexiona las piernas en postura atlética de acción en lugar de una pose relajada de paddock.
- **Cómo mejorarlo**:
  - **En Blender / `scripts/prepara_personajes.py` (mayor impacto)**:
    - Estrechar hombros, clavículas y caja torácica del modelo base `hombre.glb` y dar un corte más recto/natural de ropa (polo/camisa/chaqueta de equipo) en lugar de torso en V ceñido.
    - Editar o sustituir el clip `parado` (`Idle`) por una postura relajada: pies más juntos y paralelos, brazos caídos de forma natural junto al cuerpo con hombros relajados y respiración suave (y opcionalmente una variante `idle_jefe` con brazos cruzados o manos atrás).
  - **En código (`src/paddock/jefes.ts` y `personajes.ts`)**:
    - Suavizar `ESCALA_COMPLEXION.ancha` (`jefes.ts:53`) de `[1.13, 0.98, 1.1]` a `[1.06, 0.99, 1.06]`.
    - Suavizar los bordes de transición en la paleta UV de 8 zonas para eliminar los dientes de sierra en hombros/cuello vistos en `modo=apie`.

---

## 2. Bugs Críticos en Exterior (`entorno.ts`, `escena.ts`, `modoApie.ts`) ✅

1. **Suelo quemado/blanco cegador de noche con lluvia (`singapur` noche + lluvia)**:
   - **Causa**: En `src/paddock/entorno.ts:1012-1022`, las `PointLight` de focos se ponen a `pt.intensity = 95` mientras el suelo mojado baja `sueloMat.roughness` a `~0.18` y sube `envMapIntensity = 1.85` sobre un color base claro (`0xb2bcc9`). Los charcos (`instCharcos`, `entorno.ts:904-919`) son `CircleGeometry` planos de borde duro.
   - **Fix**: Oscurecer `sueloMat.color` al mojarse (`~0x454c54`), limitar `roughness >= 0.35` y `envMapIntensity <= 1.2`, bajar intensidad/alcance de `focosLuces`, y usar textura radial con alpha suave en `charcoMat`.
2. **Colisión de cámara orbital y `modo=apie` contra edificios**:
   - **Causa**: `src/paddock/escena.ts:248-257` calcula `camera.position` sin raycast ni clamping contra edificios (la cámara entra dentro del Hospitality rojo). En `modoApie.ts:50-78` (exterior), la cámara a `5.4 m` tampoco comprueba edificios al caminar cerca de fachadas.
   - **Fix**: Comprobar colisión contra `recinto.grupo` / celdas bloqueadas de `rejilla` y acortar la distancia de cámara si hay un obstáculo entre `objetivo` y la cámara.
3. **Landmark de Silverstone (`the_wing`) mal encajado**:
   - **Causa**: `buildLandmarkPlaceholder` (`entorno.ts:599, 877-878`) coloca `wing_pavilion` sin escala/rotación adaptada, viéndose como una rampa morada/azul flotando tras los garajes.
   - **Fix**: Ajustar escala, `dist` y `rotY` para `wing_pavilion` (a diferencia de `singapur`, donde `Marina Bay Sands` y `Singapore Flyer` lucen bien).
4. **Estética de fachadas y plaza central**:
   - Añadir textura sutil de panelado/hormigón al Hospitality rojo/blanco y muro perimetral (`escena.ts:316-334`), mejorar los arbustos icosaédricos de maceteros, añadir algo más de mobiliario/señalética en la explanada (`250 × 120 m`) y compactar `#pdk-bench` en `prueba.ts` para que no tape los garajes.

---

## 3. Interiores y Escenas Especiales (`interiores.ts`, `fueraTemporada.ts`) ✅

### Bugs transversales de interiores
1. **Monitores y pantallas murales en negro**: En `garaje`, `hospitality_baja`, `oficina_tecnica`, `direccion_carrera`, `mercado` (TV y cuadros blancos) y `gala`/`presentacion` (paneles laterales grises).
   - **Fix**: Generar 2–3 `CanvasTexture` ligeras compartidas con `emissiveMap` (telemetría/tiempos, parrilla/clasificación, escudo del equipo/F1).
2. **Anclas `SITIO_*` conflictivas**:
   - **`garaje`**: Separar los mecánicos frontales de `COCHE_1`/`COCHE_2` para evitar clipping con los endplates del alerón delantero.
   - **`hospitality_baja`**: Usar animación `sentado` o ajustar posición en los 3 personajes de la barra para que no atraviesen los taburetes altos.
   - **`hospitality_terraza`**: Corregir postura encorvada de los 3 NPCs junto a la barandilla y añadir cielo/entorno exterior tras la terraza (actualmente hay un vacío gris oscuro).
   - **`sala_prensa`**: Añadir 1–2 NPCs (piloto/jefe) en el estrado FIA, que ahora está vacío.
   - **`mercado`**: Poblar la sala con 2–3 NPCs (agentes/directivos), ya que ahora está completamente vacía salvo el jugador.
3. **Iluminación, sombras y UI superpuesta**:
   - Cambiar `PCFSoftShadowMap` a `PCFShadowMap` en `escena.ts:198` (elimina el warning de Three.js).
   - Ajustar `bias`/frustum de luz en **`gala`** para quitar el corte diagonal oscuro del suelo derecho y aclarar ligeramente el fondo del escenario.
   - Añadir margen inferior/encuadre en `oficina_tecnica`, `sala_prensa`, `direccion_carrera`, `gala` y `presentacion` para que los banners de megafonía y tarjetas modales no corten al avatar ni tapen pins.

---

## 4. Optimización Técnica y Presupuesto PWA Móvil ✅

1. **Auto-degradación de calidad (`escena.ts:1157-1180`)**: Si `fpsMedio < 28` durante 3 s consecutivos, bajar automáticamente `calidad` (`2 → 1 → 0`) y `cantidad` (`40 → 25 → 12`), igual que hace `lowerQuality()` en `map3d.ts:5454`.
2. **Reducir `liveryTexture` en `garaje` (`interiores.ts:272`, `car3d.ts:285`)**: Pasar de `2048×2048` (~22.3 MB RGBA8) a `1024` o `512` en móvil/`q <= 1` (solo hay 2 coches en escena).
3. **Límite LRU en `interioresCache` (`escena.ts:984`)**: Mantener máximo 1–2 salas cacheadas y llamar a `dispose()` al salir de las anteriores para no acumular escenas en VRAM móvil.
4. **Texel-snapping en `sol` (`escena.ts:1130-1134`)**: Ajustar `sol.target.position` al múltiplo de téxel `(2 * 95) / mapSize` para evitar *shadow shimmering* al mover la cámara.
5. **Sombras de NPCs por distancia (`personajes.ts:1151, 1464`)**: Desactivar `castShadow` en NPCs a `> 35 m` o fuera de frustum en móvil (`q1`/`q2`) para aligerar el shadow pass de `SkinnedMesh` (especialmente útil en exterior con 40 NPCs y en `sala_prensa` con `867.9k` tris).
