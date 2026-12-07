# AGENTS.md · Muro de Boxes

Juego de gestión y simulación de F1 (temporadas 2026) en el navegador: PWA, TypeScript con Vite y Three.js para el 3D.
Esta guía la leen los agentes (Claude Code, Antigravity y otros). Léela entera antes de explorar el repo.

## Ahorra contexto: no explores a ciegas

El repo pesa unos 37 MB, la mayoría en binarios. Sigue estas reglas:

- **No leas el `README.md` entero** (100 KB). Busca la sección que necesites con `grep -n '^## ' README.md` y lee solo esa.
- **Los planes (`PLAN-*.md`, `docs/PLAN-LATERAL.md`) son históricos.** Para saber qué queda, lee solo `PENDIENTES.md`.
- **No leas ni listes** `public/assets/**`, `docs/blender/**`, `docs/f1-hud-2011-2014/**` ni `docs/paddock/capturas/**` salvo que la tarea lo pida. Son imágenes, modelos y texturas.
- **No leas los `.log`** de `scripts/partidas/` ni los ficheros generados (`auditoria-out/`, `partidas/`, `f1_cache/`, `datos-reales/`).
- Para buscar en código usa `grep`/`rg` con `--glob` acotado a `src/`, `scripts/`, `tests/` o `data/`, en vez de leer carpetas enteras.

## Mapa del repo

| Carpeta | Qué hay |
|---|---|
| `src/sim/` | Simulación pura, sin DOM: carrera (`session.ts`), clasificación (`weekend.ts`), neumáticos, meteo, temporada, mercado, moral, hitos. |
| `src/ui/` | Interfaz y 3D: `main.ts` (arranque), `map3d.ts` (circuito 3D), `car3d.ts` (coche), `sessionView.ts` (sesión), `hubs.ts` y `salas/` (menús), `banco.ts`. |
| `src/paddock/` | Paddock en 3D: escena, interiores, encuentros, diálogos, gala y mercado de fuera de temporada. |
| `data/` | Datos del juego en JSON: calendario, circuitos (`circuitos/`), equipos, paddock, escenas. |
| `public/assets/` | Activos que se cargan en el navegador: `env-tracks/`, `kit/`, `paddock/`, `models/`, `tex/`, `tex-alta/`, `flags/`. |
| `scripts/` | Herramientas de simulación y de generación de activos. Ver «Comandos». |
| `scripts/blender/` | Piezas 3D generadas con Blender (`construye.py`). Su salida está en `public/assets/kit/` y `public/assets/paddock/`. |
| `scripts/auditoria/` | Auditoría por lotes de fines de semana completos (ver su `LEEME.md`). |
| `tests/` | Tests con `node --test` (ver «Comandos»). |
| `poc3d/` | Prototipos de 3D. No forman parte del juego. |
| `docs/` | Guías y auditorías (`AUDITORIA-SIMULACION.md`, `PRUEBAS-TEMPORADA.md`, `GUIA-BLENDER-COCHE.md`). |

Ficheros de la raíz: `README.md` (documentación del juego), `PENDIENTES.md` (lo que queda), `PLAN-*.md` (planes con pendientes todavía). Los planes terminados están en `docs/archivo/`.

## Comandos

```bash
npm run dev            # servidor de desarrollo (Vite)
npm run build          # compilación de producción
npm run check          # tipos (tsc --noEmit)
npm run test:rapido    # tests rápidos (~1 s)
npm test               # tipos y todos los tests (~3 min)
```

Simular sin interfaz:

```bash
npx tsx scripts/finde.ts silverstone 42 --resumen   # fin de semana completo
npx tsx scripts/realismo.ts --carreras=8            # banco de realismo de todos los circuitos
npx tsx scripts/muro.ts --carreras=8                # aciertos de las previsiones del muro de boxes
```

## Reglas de trabajo

- **Idioma**: todo en español (textos del juego, comentarios, mensajes de commit y documentación).
- **Simulación determinista**: misma semilla, mismo resultado. Si un cambio mueve resultados a propósito, dilo en el commit y recalibra con `scripts/calibra.ts` si hace falta.
- **Antes de dar algo por hecho**: `npm run check` y el test que toque el cambio. Si cambias la simulación, `npm test`.
- **Activos**: los `.glb` van con Draco y las texturas en WebP o KTX2. No añadas modelos grandes al repo sin pedirlo.
- **Licencias**: todo activo de terceros lleva su licencia en `public/assets/LICENCIA-*.txt` o en `data/circuitos/LICENCIA-*.txt`.
- **Pendientes**: cuando termines algo de `PENDIENTES.md`, quítalo de allí y anótalo en el plan o la sección que corresponda.
- **Ramas**: trabaja en la rama que te indique la tarea. No empujes a `main` sin permiso.
