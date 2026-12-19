# Plan · Personajes v2 (cuerpo humano MPFB2, 2 LODs y captura de movimiento)

Decidido el 18 de diciembre de 2026. Objetivo: sustituir los cuerpos modulares low-poly de Quaternius y los gestos
forzados con IK a ojo (`scripts/blender/gestos.py`) por personajes humanos bien proporcionados, con ropa detallada,
animaciones naturales de captura de movimiento real y un único estilo visual coherente, manteniendo reconocibles a
pilotos, jefes y periodistas y 60 FPS en móvil.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Cabezas | **Coherentes y reconocibles**: se conservan las cabezas con foto de pilotos, jefes y periodistas (`cabezaPaddock3d.ts`), mejorando cuello, pelo y sombreado; los NPCs genéricos (ingenieros, mecánicos, comisarios, aficionados, VIPs) pasan a cabezas de malla humana MPFB2 (fin del contraste low-poly). |
| Cuerpo y prendas | **MPFB2 (MakeHuman, CC0)** en Blender 5.3, hombre y mujer con variaciones de complexión, manos anatómicas relajadas y prendas detalladas con volumen real (polo/camiseta, sudadera, chaqueta de equipo, mono de piloto, traje de jefe/gala, chaleco prensa, pantalones y zapatillas con detalle). |
| Rendimiento en móvil | **2 niveles de detalle (LOD)** generados en Blender: malla detallada (**~8–12k tris**) para primeros planos, escenas y personas cerca (`< 10 m`), y malla ligera (**~2,5k tris**) para gente lejana y calidad baja (`q0`/`q1`) en móvil. |
| Animaciones | **Captura de movimiento abierta (CC0/libre)** (CMU Mocap + animaciones libres retargeteadas en Blender) para andar, parado, hablar, escuchar y sentarse, más **IK anatómico estricto** (con límites reales de hombro, codo y muñeca y dedos semicerrados) solo para sujetar accesorios (micro, paraguas, cámara, móvil). |
| Expresiones faciales | Incluidas como **última fase** del plan: parpadeo real, cejas, sonrisa/enfado según el diálogo y visemas de boca. |
| Peso en el repo | Hasta **~5–6 MB** en total para los `.glb` de personajes y animaciones (Draco + Meshopt), con sus licencias en `public/assets/LICENCIA-*.txt`. |

## Fase 1 · Base humana MPFB2, 2 LODs y prendas detalladas

**Hecha el 18-12-2026.** Lo que hay:
- Extensión **MPFB2** (build 20261010, CC0) instalada en Blender 5.3 y licencia documentada en `public/assets/LICENCIA-MPFB2.txt`.
- Generador reproducible `scripts/blender/personajes_v2.py`: crea hombre y mujer con proporciones distintas, esqueleto `game_engine` (53 huesos), manos en pose relajada natural y 16 prendas modulares con volumen real (`Body_camiseta`, `Body_sudadera`, `Body_chaqueta`, `Body_mono`, `Body_traje`, `Body_chaleco`, `Legs_pantalon`, `Legs_mono`, `Legs_vaquero`, `Feet_zapatilla`, `Feet_bota`, `Feet_zapato`, `Head_corto/medio/largo/rapado`).
- 2 LODs en Draco (`public/assets/paddock/personajes/v2/`):
  - `hombre_hi.glb`: 11 078 tris (435,4 KB) | `hombre_lo.glb`: 2 654 tris (191,0 KB).
  - `mujer_hi.glb`: 11 343 tris (442,2 KB) | `mujer_lo.glb`: 2 720 tris (193,7 KB).
  - Total: **1,26 MB** los 4 archivos + `catalogo.json`.
- Visor interactivo 3D en `src/paddock/visorPersonajesV2.ts` (`?personajes=v2`) para inspeccionar hombre/mujer, HI/LO, prendas, equipos y el encaje de cabezas con foto. Tests en `tests/personajes-v2.test.ts`.

## Fase 2 · Encaje de cabezas con foto y sombreado coherente

**Hecha el 18-12-2026.** Lo que hay:
- Proyección facial por 4 hitos anatómicos (`ojos`, `nariz`, `labios`, `menton`) en `src/paddock/rostroMPFB2.ts` directamente sobre la cabeza y cuello continuos de MPFB2 (`Cabeza_base`), fundiendo mandíbula, laterales y frente hacia el tono de piel de cada ficha (sin efecto careta, sin doble boca y sin escalón de cuello).
- Catálogo completo de rostros reconocibles (`listarRostrosV2()`): los 19 pilotos, jefes de equipo y periodistas reales disponibles en el visor `?personajes=v2`.
- Tinte vivo del color de equipo en shader (`aplicarTinteEquipoPBR`) sobre las prendas PBR de MakeHuman CC0 (desaturadas en `scripts/blender/personajes_v2.py` conservando botones, costuras y *normal maps*), separando camisa/chaqueta en color de equipo y pantalón/cinturón en gris oscuro según la altura de cintura de hombre y mujer (y mono entero en color de equipo).
- Tests ampliados en `tests/personajes-v2.test.ts` (3/3).

## Fase 3 · Captura de movimiento (mocap abierto) y retarget en Blender

**Hecha el 19-12-2026.** Lo que hay:
- Biblioteca abierta **CMU Graphics Lab Motion Capture Database** (conversión BVH de Bruce Hahne / cgspeed, sin restricciones de uso), documentada en `public/assets/LICENCIA-CMU-MOCAP.txt` y referenciada de forma reproducible en `scripts/blender/mocap/fuentes.json` (caché local en `scripts/blender/mocap/cache/`, excluida de git).
- Retargeteador reproducible en Blender (`scripts/blender/mocap_retarget.py`) por diferencia de rotación en espacio mundo respecto al T-pose de fotograma 1, alineación automática de orientación frontal, suavizado cíclico con *slerp* y altura de pelvis en el sitio.
- 11 clips base a 24 FPS en `public/assets/paddock/personajes/v2/animaciones.glb` (+ `animaciones.json`): `parado`, `parado_formal`, `andar`, `andar_formal`, `hablar`, `escuchar`, `sentado`, `sentado_hablar`, `brazos_cruzados`, `asentir` y `aplaudir`.
- Cargador compartido `src/paddock/animacionesV2.ts` con adaptación automática de altura de pelvis entre hombre y mujer, integrado con selector de animación en `?personajes=v2` y cubierto por `tests/personajes-v2.test.ts` (4/4).

## Fase 4 · Accesorios con IK anatómico estricto

**Hecha el 19-12-2026.** Lo que hay:
- Solucionador analítico de IK de 2 huesos (`resolver_ik_brazo`) en `scripts/blender/mocap_retarget.py` con vector polo estrictamente externo/inferior (imposible invertir el codo o cruzar el torso), rango de alcance limitado `[25 %, 96 %]` de `L1+L2`, seguimiento de clavículas (35 %) y cierre progresivo de las 15 falanges de cada mano según el diámetro del accesorio.
- 10 clips de accesorios superpuestos sobre el mocap real (`parado_formal` y `andar`), exportados junto a los 11 base en `public/assets/paddock/personajes/v2/animaciones.glb` (21 clips en total, **813,6 KB**):
  - Micrófono: `micro_parado`, `micro_entrevista`.
  - Paraguas: `paraguas_parado`, `paraguas_andar`.
  - Cámara de TV y réflex: `camara_tv`, `camara_tv_andar`, `foto_parado`, `foto_disparar`.
  - Móvil: `movil_mirar`, `movil_llamar`.
- Vista previa con accesorios 3D acoplados a `hand_r` en `?personajes=v2` (`visorPersonajesV2.ts`), exportados en `CLIPS_ACCESORIOS_V2` (`animacionesV2.ts`) y cubiertos en `tests/personajes-v2.test.ts` (4/4).

## Fase 5 · Integración con LOD dinámico y pruebas de rendimiento

**Hecha el 19-12-2026.** Lo que hay:
- Adaptador `src/paddock/personajesV2.ts` integrado en `GestorPersonajes` (`src/paddock/personajes.ts`), sustituyendo los cuerpos Quaternius en el paddock 3D (`?paddock=prueba`), reunión de estrategia (`?reunion=prueba`), rueda de prensa (`?rueda=prueba`) y zona mixta (`?trascarrera=prueba`).
- Conmutación automática de LOD (`elegirLodPersonajeV2`) con histéresis en 9,5–11,5 m (`hi` cerca y en escenas fijas, `lo` lejos o en calidad baja móvil `q0`/`q1`, máximo 1 cambio por fotograma para no rascar a 60 FPS).
- Asignación de prendas, calzado y tinte de equipo para los 10 roles (`trajeParaRolV2`), rostros reales de los 22 pilotos, 11 jefes y 6 periodistas, y compatibilidad con primera persona (`head`).
- Suite completa de paddock en verde (**50/50 tests**: `paddock-personajes`, `paddock-atuendos`, `paddock-gestos`, `paddock-rostros`, `paddock-pilotos`, `paddock-jefes`, `paddock-movil` y `personajes-v2`), `npm run check` y `npm run build` sin errores. Verificado visualmente en el navegador en `?paddock=prueba`, `?reunion=prueba` y `?trascarrera=prueba`.

## Fase 6 · Expresiones faciales y visemas

**Hecha el 19-12-2026.** Lo que hay:
- 8 *shape keys* anatómicos generados en Blender (`scripts/blender/personajes_v2.py`) sobre `Cabeza_base` en los modelos `HI` (`hombre_hi.glb` y `mujer_hi.glb`, sin sobrecoste en `LO`): `parpadeo`, `visema_A`, `visema_E`, `visema_O`, `visema_M`, `visema_F`, `sonrisa` y `enfado`.
- Motor puro `src/paddock/expresionesV2.ts`: conversión de texto en español a visemas básicos (`textoAVisemas`), parpadeo natural determinista con doble parpadeo ocasional (`parpadeoNatural`), cálculo de estado facial (`calcularEstadoFacialV2`) y suavizado sobre `morphTargetInfluences` (`aplicarExpresionMPFB2`).
- Integrado en `GestorPersonajes` (`src/paddock/personajes.ts` con `setExpresionNpc` y animación automática al hablar y celebrar en `HI`) y selector interactivo de expresiones (`neutra`, `sonrisa`, `seriedad`, `enfado`, `hablando`) en `?personajes=v2` (`src/paddock/visorPersonajesV2.ts`).
- Verificado visualmente en primeros planos en el navegador y cubierto en `tests/personajes-v2.test.ts` (51/51 tests de paddock en verde, `npm run check` y `npm run build` sin errores).
