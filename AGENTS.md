# AGENTS.md · Muro de Boxes

Juego de gestión y simulación de F1 en el navegador (PWA, TypeScript, Vite y Three.js). Es un proyecto personal de Iván. Aquí solo está lo que no se ve en el código.

## Qué tener en cuenta

- **Fusionar en `main` publica la web del juego** (GitHub Pages), con jugadores reales. Trabaja en una rama y abre una PR; fusiona solo si Iván lo pide.
- **La simulación es determinista**: misma semilla, mismo resultado. Las partidas guardadas y los bancos de realismo dependen de ello. Si un cambio mueve resultados a propósito, dilo en el commit y recalibra con `scripts/calibra.ts`.
- **Casi todos los circuitos reconstruidos están ocultos**: solo se ven con `?tramos=ID` en la URL, salvo los de `ACTIVADOS` (`src/ui/map3d/reconstruidos.ts`), que ya ven los jugadores. `?tramos=ninguno` enseña el normal. Lo que toques en `data/visuales/`, `data/circuitos/` o el motor sí lo ven todos.
- **Se juega sobre todo en el móvil.** Un cambio en 3D tiene que caber en su presupuesto de triángulos y memoria.
- **Todo en español**: textos del juego, comentarios, commits y documentación.
- **Activos**: los `.glb` van con Draco y las texturas en WebP o KTX2, porque el juego se descarga en el móvil. Cada activo de terceros lleva su licencia en `public/assets/LICENCIA-*.txt` o `data/circuitos/LICENCIA-*.txt`.

## Dónde mirar

- Qué queda por hacer: `PENDIENTES.md`. Los `PLAN-*.md` y `docs/archivo/` son historia y pueden contradecir al código. Al terminar algo, quítalo de `PENDIENTES.md`.
- `README.md` ocupa 125 KB. Busca la sección con `grep -n '^## ' README.md` y lee solo esa.
- Las carpetas de imágenes y modelos (`public/assets`, `docs/blender`, `docs/paddock/capturas`) gastan mucho contexto y casi nunca hacen falta.
- Reconstruir circuitos: `scripts/reconstruccion/GUIA.md`.

## Comprobar

```bash
bash scripts/check.sh   # tipos, tests rápidos y herramientas (~1 min). Lo mismo que se ejecuta en la PR
npm test                # todos los tests, con los bancos de carreras (~5 min)
npx tsx --test tests/FICHERO.test.ts
```

Ejecuta una vez los tests de lo que hayas cambiado, y `npm test` una vez al final si tocas `src/sim/` o el motor 3D. Para una migración o un fallo difícil de reproducir, comprueba lo que haga falta.
