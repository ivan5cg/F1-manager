# Plan de Adaptación HUD TV F1 (Era FOM 2011–2014)

Objetivo: adaptar los grafismos en pantalla del simulador ([src/ui/sessionView.ts](src/ui/sessionView.ts) y [src/ui/style.css](src/ui/style.css)) para reproducir con fidelidad la estética televisiva de **Formula One Management (FOM) de 2011–2014**, tomando como referencia las capturas reales recopiladas en [docs/f1-hud-2011-2014/](docs/f1-hud-2011-2014/README.md).

---

## 1. Sistema visual FOM 2011–2014 (Tokens base)

1. **Geometría inclinada (paralelogramos)**:
   - Todos los bloques usan bordes laterales inclinados (`skewX(-18deg)` a `-22deg` con texto contrainclinado `skewX(18deg)` / `22deg`, o `clip-path` equivalente), evitando rectángulos rectos planos.
2. **Acabado metálico y brillo superior (*glossy bevel*)**:
   - **Cuerpo oscuro principal**: degradado negro-carbón (`#0c0e12` → `#20242a`) con reflejo sutil en la mitad superior y borde fino plateado/gris claro.
   - **Pestañas y posiciones (`P2+`)**: gris plateado metálico cepillado (`#8d9299` → `#c8cdd4` → `#5d6269`) con texto oscuro de alto contraste o blanco según fondo.
   - **Líder (`P1`) y zona de eliminación (`Q1`/`Q2`)**: degradado rojo carmesí brillante (`#b31212` → `#5e0606`).
3. **Colores semánticos**:
   - **Morado brillante**: vuelta rápida / récord absoluto (`2012_germany_schumacher_fastest_lap.jpg`).
   - **Verde**: mejor marca personal, `DRS` activo y onda de audio en `Team Radio`.
   - **Amarillo / Dorado**: diferencia en comparativas (`+0.280`, `+0.255`), `Pit Stop` estacionario (`4.0`), bandera amarilla y etiqueta `SC`.
4. **Tipografía**:
   - Sans-serif limpia, condensada en abreviaturas/etiquetas (`VET`, `HAM`, `ALO`, `RACE CONTROL`, `TEAM RADIO`) y `tabular-nums` obligatorio en todos los cronómetros e intervalos.

---

## 2. Mapeo a componentes del juego

| Elemento del juego | Selectores / Código | Referencia real en `docs/f1-hud-2011-2014/` | Adaptación prevista |
| :--- | :--- | :--- | :--- |
| **Torre izquierda y minitorre** | `.tower`, `.minitower`, `renderTower()` | `01-timing-tower-y-ticker/2013_japan_q2_tower_y_qualifying_timers.png`, `2014_q3_chequered_flags_tower.jpg`, `2012_germany_current_tyres_tower.jpg` | Filas inclinadas con `P1` en rojo carmesí, `P2+` en plateado metálico, barra diagonal `/` de escudería (estilo 2014) entre posición y abreviatura, zona roja de eliminación en Q1/Q2, bandera a cuadros al terminar vuelta y modo `tyre` estilo `CURRENT TYRES` (`SOFT (S)`, `MED (M)`). |
| **Cabecera de sesión / vuelta** | Barra superior en `sessionView.ts` | `2011_canada_race_control_safety_car_in_this_lap.jpg`, `2012_brazil_alonso_team_radio_y_safety_car.jpg` | Pastilla inclinada `Lap X / Y` (o `Q1/Q2/Q3 0:00`) con extensión `SC` / `SAFETY CAR` en ámbar/plateado cuando haya coche de seguridad. |
| **Rótulo: Récord / Vuelta rápida** | `.tvbox.rec` en `tvTick()` | `03-cronometros-y-pitstop/2012_germany_schumacher_fastest_lap.jpg` | Bloque 2×2 inclinado: piloto en negro arriba, escudería en plateado abajo, pestaña `Fastest Lap` plateada y tiempo en **morado brillante**. |
| **Rótulo: Batalla** | `.tvbox` batalla en `tvTick()` | `03-cronometros-y-pitstop/2012_germany_alonso_vs_button_3lap_comparison.jpg`, `01-timing-tower-y-ticker/2014_austria_battle_for_1st.jpg` | Comparativa directa de las últimas 3 vueltas entre los dos pilotos con diferencias en dorado, o minitorre `BATTLE FOR P...` con intervalos en vivo. |
| **Rótulo: Neumáticos top 5** | `.tvbox` neumáticos en `tvTick()` | `01-timing-tower-y-ticker/2012_germany_current_tyres_tower.jpg` | Minitorre inclinada `CURRENT TYRES` con posición, abreviatura y pastilla/anillo de compuesto (`SOFT`, `MED`, `HARD`, `INT`, `WET`). |
| **Rótulo: Team Radio** | `.tvbox.radio` en `tvRadio()` | `04-team-radio/2012_australia_raikkonen_team_radio_y_ticker.jpg`, `2012_brazil_alonso_team_radio_y_safety_car.jpg` | Tarjeta inclinada con pestaña `TEAM RADIO` plateada (u onda de audio verde animada en CSS) y texto de transcripción sobre fondo negro glossy. |
| **Dirección de carrera** | `.toast` | `02-race-control-y-mensajes/2011_canada_race_control_safety_car_in_this_lap.jpg`, `2012_brazil_race_control_drs_enabled.jpg`, `2013_monaco_race_control_penalty_2lines.jpg` | Pestaña superior plateada inclinada `RACE CONTROL` + barra inferior negra brillante (1 o 2 líneas) para `SAFETY CAR`, `DRS ENABLED`, sanciones y meteorología. |
| **Cronómetros / Pit Stop** | Parciales Q y boxes | `03-cronometros-y-pitstop/2012_germany_schumacher_pit_lane_01.jpg`..`03.jpg`, `2013_malaysia_qualy_stopwatch_y_tower.jpg` | Cronómetro inferior inclinado para vuelta de clasificación (verde/morado/amarillo) y bloque `Pit Lane` + `Pit Stop` dorado al salir de boxes. |

---

## 3. Fases de implementación (en próximos bloques)

1. **Fase 1 — Base CSS FOM (`src/ui/style.css`)** ✅ *hecha*:
   - Definir variables `--fom-*` (gradientes negro glossy, plateado cepillado, rojo P1, morado récord, verde personal, oro diferencia) y clases utilitarias de paralelogramo inclinado.
2. **Fase 2 — Torre izquierda y cabecera de vuelta** ✅ *hecha*:
   - Adaptar `.tower`, `.minitower`, badges de neumáticos (`CURRENT TYRES`) y cabecera `Lap X / Y` + `SC`.
3. **Fase 3 — Rótulos de tele (`.tvbox` en `sessionView.ts` + `style.css`)** ✅ *hecha*:
   - Adaptar *Fastest Lap*, *Batalla*, *Neumáticos* y *Team Radio*.
4. **Fase 4 — `RACE CONTROL` y cronómetros / Pit Stop** ✅ *hecha*:
   - Adaptar `.toast` al formato de pestaña plateada `RACE CONTROL` y añadir/pulir el cronómetro de boxes y clasificación.
5. **Fase 5 — Verificación visual** ✅ *hecha*:
   - Comprobar en navegador (`npm run dev`) que no haya solapamientos en 2D/3D, que el texto contrainclinado sea nítido y que la compilación (`npm run build` / `tsc`) pase sin errores.

---

## 4. Notas de implementación (fases 1 y 2)

- **Dónde:** bloque «HUD DE TELE FOM 2011-2014» al final de `src/ui/style.css`; cambios mínimos de marcado en `renderTower()`, `renderTop()`, `whereCell()` y la minitorre de `src/ui/sessionView.ts`.
- **Fichas:** `--fom-slant`, `--fom-body`, `--fom-body-me`, `--fom-silver`, `--fom-crimson`, `--fom-gold`, `--fom-amber`, `--fom-purple`, `--fom-green`, `--fom-hi`, `--fom-ink`.
- **Utilidades:** `.fom-skew` / `.fom-skew-r` / `.fom-skew-l` (paralelogramo con `clip-path`, así el texto no se inclina y no hace falta contrainclinarlo), `.fom-chain` (pegar piezas con 1 px de diagonal) y acabados `.fom-gloss`, `.fom-silver`, `.fom-crimson`, `.fom-gold`, `.fom-amber`, `.fom-purple`, `.fom-green` (las usarán las fases 3 y 4).
- **Torre:** `P1` en carmesí, `P2+` en plata con cifra oscura, barra diagonal de escudería entre posición y abreviatura, zona de eliminación de Q1/Q2 (`.elim`) con la posición en carmesí, bandera a cuadros al final de la fila (`.lc.chq`) cuando el coche ha acabado, y modo «Neumático» con pastilla de compuesto (`BLANDO`, `MEDIO`, `DURO`, `INTER`, `LLUVIA`) más las vueltas del juego.
- **Minitorre y contador:** misma geometría; contador `Vuelta 22 / 26` con la extensión de estado en ámbar (SC), carmesí (bandera roja), plata (cuenta atrás) o a cuadros.
- **Textos:** se mantienen en español (`Vuelta`, `Coche de seguridad`, `Neumático`), como el resto del juego, en lugar de `Lap` / `SC` / `CURRENT TYRES`.

### Fase 3 (rótulos `.tvbox`)

- **Récord:** bloque 2×2 (piloto en negro | pestaña `Récord` en plata / escudería en plata | tiempo en morado) y, debajo, el récord anterior. La pestaña lleva el título completo en `title` porque el rótulo solo dispone de ~150 px.
- **Batalla:** fila `[1] HAM  [2] VER` con barra diagonal de escudería y, debajo, la diferencia de las tres últimas vueltas en cajas doradas (la vuelta, en el `title`).
- **Neumáticos (top 5):** estilo «CURRENT TYRES»: posición (líder en carmesí), barra de escudería, abreviatura, pastilla de compuesto y vueltas.
- **Radio:** pestaña plateada `Radio · ABR` con onda de audio verde animada (sin animación con `prefers-reduced-motion`) y transcripción sobre negro brillante; la radio mítica conserva su pestaña dorada.
- La pastilla `.cmp` es común a la torre y a estos rótulos.

### Fase 4 (`RACE CONTROL` y cronómetros)

- **Avisos (`.rm` / `.toast`):** pestaña plateada inclinada arriba (carmesí con bandera roja; las de Lobato, experto y radio mítica conservan su color) y barra negra brillante inclinada debajo, de 1 o 2 líneas. Sirve para dirección de carrera, meteo, comentarios y los mensajes de tus pilotos.
- **Pit lane / Parada (nuevo, solo en carrera):** bloque `[piloto] / [Pit lane 17,3 | Parada 2,8 en oro] [posición]` sobre el mapa para tus pilotos y el que sigues. Lee `c.pit` del simulador (`t` y `stationary`; la parada aparece cuando ya han cambiado las ruedas) y se queda 5 s a la vista tras salir. Los rótulos `.tvg` suben mientras está visible para no taparse.
- **Vuelta lanzada:** «Mejor tiempo» pasa a morado (antes verde); el resto (verde / oro frente a la referencia) ya seguía la semántica FOM.

### Fase 5 (verificación visual)

Revisado en navegador a 360×740 y 390×800 px: carrera con coche de seguridad (Canadá 2011) en 2D, 3D y mapa ampliado, y libres con vueltas lanzadas. Sin solapamientos entre torre, rótulos y botones del mapa, texto nítido (el clip-path no inclina el texto) y sin errores en consola. Único ajuste: la pestaña de la torre («V41/70») se recortaba a 360 px, ahora es algo más compacta. `npm run check`, `vite build` y `npm run test:rapido` pasan.

### Ajuste posterior: rótulo de la vuelta lanzada

Comparado con `2013_japan_q2_tower_y_qualifying_timers.png`, `2013_malaysia_qualy_stopwatch_y_tower.jpg` y `2014_q3_wet_tower_y_dual_timers.jpg`: el cronómetro (`.fly`) pasa de plata con cifras oscuras y solo el lado derecho inclinado a **piloto y cronómetro en negro brillante con cifras blancas, del mismo ancho y con los dos lados inclinados**. La fila de referencia lleva la posición en carmesí (líder) o plata y el tiempo en carmesí si es el líder; la diferencia va en oro (más lento), verde (más rápido) o morado (mejor tiempo), y la posición lograda al cruzar la meta en plata.

### Ajuste posterior: tipografía de los rótulos

Titillium Web en peso 900 resultaba ancha y pesada. Los rótulos (torre, minitorre, contador de vueltas, avisos, cronómetro de vuelta lanzada, pit lane, rótulos `.tvbox`, píldoras de compuesto, caja de meteo y banda de la última vuelta) usan ahora **Roboto Condensed** mediante `--font-tv`, la fuente abierta que más se parece a la DIN de la FOM (comparadas Barlow Semi Condensed, Barlow Condensed, Saira Semi Condensed y Roboto Condensed). Solo se cargan los pesos 400 y 700: las reglas con 600 a 900 caen en el 700. Botones, tarjetas de pilotos y menús siguen con Titillium Web (`--font`).
