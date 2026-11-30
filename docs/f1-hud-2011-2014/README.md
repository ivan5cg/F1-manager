# Referencias HUD TV Fórmula 1 (FOM 2011–2014)

Recopilación de capturas reales de retransmisiones de TV (era FOM 2010–2014) para adaptar los grafismos del juego a su estética original.

## Claves visuales observadas (FOM 2011–2014)

1. **Geometría inclinada (paralelogramos)**:
   - Todos los módulos (torre, ticker inferior, cronómetros, `RACE CONTROL`, `Team Radio`, `Lap X / Y`) tienen bordes laterales inclinados en diagonal (efecto `skewX` ~ `-20deg` / `-24deg`), nunca rectángulos rectos planos.
2. **Acabado metálico y brillo superior (glossy bevel)**:
   - **Cuerpo principal**: negro/carbón brillante (`#0d0f12` – `#23262b`) con un sutil reflejo horizontal en la mitad superior y borde fino gris claro/plateado.
   - **Etiquetas y posiciones (P2+)**: gris plateado metálico cepillado (`#8c9096` → `#c4c8ce` → `#5c6066`) con texto oscuro o blanco según contraste.
   - **P1 / Récord / Zona de eliminación (Q1/Q2)**: degradado rojo carmesí brillante (`#a81010` → `#5e0606`).
3. **Colores semánticos de tiempos y estados**:
   - **Morado**: mejor sector/vuelta absoluta.
   - **Verde**: mejor marca personal (o onda de audio en `Team Radio` / indicador `DRS` activo).
   - **Amarillo / Ámbar**: `+tiempo` de diferencia en cronómetro comparativo (`+0.280`), bandera amarilla o etiqueta `SC` junto al contador de vueltas (`Lap 4 / 70 SC`).
4. **Diferencias clave 2011–2013 vs 2014**:
   - **2011–2013**: Torre izquierda en clasificación/parciales + **ticker horizontal inferior** en carrera (`Interval`, `Stops`), cuentarrevoluciones circular con KERS/DRS y cronómetro inferior izquierdo con logo de patrocinador (`LG`) para pit lane / vuelta.
   - **2014**: La torre izquierda gana protagonismo en carrera (`Fuel Used %`, etc.), incorpora una **barra diagonal de color de escudería** (`/`) entre la posición y la abreviatura del piloto (`1 / HAM`), y la telemetría pasa del reloj circular a una barra horizontal con 8 marchas, `ERS` y `DRS`.

---

## Índice de imágenes guardadas

### `01-timing-tower-y-ticker/`
- `2011_canada_lap10_sc_stops_leaderboard.jpg` — GP Canadá 2011 (`Lap 10 / 70 SC`): cabecera `SC` y tabla doble columna `1–8 Stops`.
- `2012_germany_current_tyres_tower.jpg` — GP Alemania 2012 (`Lap 35 / 67`): torre izquierda `CURRENT TYRES` con compuestos Pirelli (`MED (M)` blanco/gris y `SOFT (S)` amarillo).
- `2013_japan_q2_tower_y_qualifying_timers.png` — GP Japón 2013 (Q2): torre izquierda completa (1–16 con zona roja 11–16 y banderas a cuadros), reloj `Q2 0:00` y dos cronómetros inferiores de vuelta.
- `2014_austria_battle_for_1st.jpg` — GP Austria 2014 (`Lap 17 / 71`): torre izquierda `BATTLE FOR 1st` con barras diagonales de escudería e intervalos en vivo (`+0.472`, `+0.585`, etc.).
- `2014_malaysia_fuel_used_tower_y_ticker.jpg` — GP Malasia 2014 (`Lap 15 / 56`): torre izquierda `Fuel Used %` y ticker horizontal inferior.
- `2014_q3_wet_tower_y_dual_timers.jpg` — Clasificación Q3 2014 en mojado: torre 2014 con barras diagonales de equipo + cronómetros dobles inferiores.
- `2014_q3_chequered_flags_tower.jpg` — Clasificación Q3 2014 (`0:00`): torre 2014 con bandera a cuadros al terminar vuelta.

### `02-race-control-y-mensajes/`
- `2011_canada_race_control_safety_car_in_this_lap.jpg` — GP Canadá 2011: cartel inferior `RACE CONTROL` (pestaña plateada inclinada arriba + barra negra `SAFETY CAR IN THIS LAP`) y cabecera `Lap 4 / 70 SC`.
- `2012_brazil_race_control_drs_enabled.jpg` — GP Brasil 2012 (`Lap 31 / 71`): cartel `RACE CONTROL` -> `DRS ENABLED` (misma estética plateada/negra) y ticker con pilotos `OUT`.
- `2013_monaco_race_control_penalty_2lines.jpg` — GP Mónaco (`Lap 39 / 78`): cartel `RACE CONTROL` de dos líneas (`DRIVE THROUGH PENALTY...`).

### `03-cronometros-y-pitstop/`
- `2012_germany_alonso_vs_button_3lap_comparison.jpg` — GP Alemania 2012 (`Lap 60 / 67`): comparativa directa de las últimas 3 vueltas (`Lap 57`, `58`, `59`) entre `1 F ALONSO` y `2 J BUTTON` con diferencias en dorado (`+0.008`, `+0.255`, `+0.267`).
- `2012_germany_schumacher_fastest_lap.jpg` — GP Alemania 2012 (`Lap 56 / 67`): rótulo inferior de vuelta rápida (`M SCHUMACHER / Mercedes` | `Fastest Lap` | `1:19.007` en morado brillante).
- `2012_germany_pit_lane_stopwatch_y_ticker.jpg` — GP Alemania 2012 (`Lap 41 / 67`): cronómetro `Pit Lane` (`J BUTTON | Pit Lane 9.3 | 3 | LG`) y ticker inferior de paradas.
- `2012_germany_schumacher_pit_lane_01.jpg`, `2012_germany_schumacher_pit_stop_02.jpg`, `2012_germany_schumacher_pit_exit_03.jpg` — GP Alemania 2012 (`Lap 15 / 67`): secuencia completa de parada de `M SCHUMACHER` (`Pit Lane 12.5` -> aparece `Pit Stop 4.0` en amarillo dorado -> `Pit Lane 18.497` con tres decimales al cruzar la línea de salida de boxes, más flechas verdes `^^^^^` en el ticker).
- `2013_malaysia_qualy_stopwatch_y_tower.jpg` — GP Malasia 2013 (Qualy): cronómetro inferior izquierdo (`K RAIKKONEN 54.3`) y torre izquierda.
- `2012_fom_pit_stop_diagram_01.gif` y `2012_fom_pit_stop_diagram_02.gif` — Diagramas explicativos del gráfico FOM de `Pit Lane` y `Pit Stop` (2012).

### `04-team-radio/`
- `2012_australia_raikkonen_team_radio_y_ticker.jpg` — GP Australia 2012 (`Lap 30 / 58`): tarjeta derecha `K RAIKKONEN / Team Radio` con onda verde + ticker `Interval`.
- `2012_brazil_alonso_team_radio_y_safety_car.jpg` — GP Brasil 2012 (`Lap 28 / 71 SAFETY CAR`): banda inferior `TEAM RADIO` (`ALONSO: Starting to rain again in Turn 4`) y cabecera completa `SAFETY CAR`.
- `2012_india_hamilton_team_radio_transcript.jpg` — GP India 2012: banda inferior de transcripción de radio.
- `2013_mercedes_hamilton_team_radio_waveform.jpg` — Temporada 2013: tarjeta `L HAMILTON / Team Radio` con onda de audio verde.

### `05-telemetria-y-rev-counter/`
- `2012_britain_alonso_rev_counter_kers_drs.jpg` — GP Gran Bretaña 2012: cuentarrevoluciones circular FOM (`KERS` / `DRS`).
- `2013_bahrain_rosberg_rev_counter_kers_drs.jpg` — GP Baréin 2013: cuentarrevoluciones con `KERS` y `DRS` activos.
- `2013_belgium_hamilton_rev_counter_brake_replay.jpg` — GP Bélgica 2013: cuentarrevoluciones con `BRAKE` y cartel superior `REPLAY`.
- `2013_singapore_vettel_rev_counter_brake_replay.jpg` — GP Singapur 2013: cuentarrevoluciones con `BRAKE` y `REPLAY`.
- `2013_hungary_hamilton_rev_counter_throttle_map.jpg` — GP Hungría 2013: cuentarrevoluciones (`THROTTLE` verde) + minimapa del circuito.
- `2013_india_vettel_rev_counter_drs_map.jpg` — GP India 2013: cuentarrevoluciones (`DRS` activo) + minimapa.
- `2014_spain_raikkonen_telemetry_ers_8gear.jpg` — GP España 2014: nueva telemetría horizontal 2014 (8 marchas, `ERS`, `DRS`).
- `2014_singapore_telemetry_ers_map.jpg` — GP Singapur 2014: telemetría 2014 + minimapa.
- `2013_vs_2014_italy_telemetry_comparison.png` — Comparativa lado a lado entre la telemetría 2013 y 2014 (GP Italia).
