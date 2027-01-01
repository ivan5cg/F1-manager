# Recorrido de boxes en 3D

Cómo se calcula por dónde va un coche en boxes, a qué velocidad y en qué coordenadas. El código está en
`src/ui/map3d/boxes.ts` (sin three.js ni escena) y se prueba en `tests/boxes-3d.test.ts`.

## Qué puntos lleva

`crearRecorrido()` recibe una lista de `PuntoCalle`, en el sentido de la marcha, desde que la calle se separa de la
pista hasta que vuelve a ella. No hace falta que estén a la misma distancia: después se remuestrean cada 2 m, se
suavizan y se les añaden 60 m de pista antes y 140 m después, donde el coche deja la trazada y la recupera.

| Campo | Qué es |
|---|---|
| `x`, `z` | Ancla del punto en la escena (m) |
| `y` | Cota del suelo (m) |
| `rx`, `rz` | Vector unitario hacia la **derecha de la marcha** |
| `latU` | Lo que se aparta del ancla hacia la derecha, en medias anchuras de pista |
| `latM` | Lo mismo, en metros |
| `s` | Metro de pista más cercano. Sigue creciendo al pasar por meta (no vuelve a 0) |

La posición es `ancla + derecha · (latU · W + latM)`, con `W` la media anchura con la que se dibuja la pista. En la
vista general la pista se ensancha (`W` crece) y la calle se abre con ella.

Para **un carril medido sobre la foto**, si `E` es un punto del eje de la calle y `m` los metros que lo separan del eje
de la pista (positivos a la derecha): `latU = m / W_REAL`, `latM = 0` y ancla = `E − derecha · m`. Es lo que hace
`calleReal()` con OSM.

## Coordenadas

- **Escena:** `x = este − T.cx`, `z = −(norte − T.cy)`, `y` hacia arriba, en metros. `este` y `norte` son los del
  trazado del circuito (`track.xs`, `track.ys`), los mismos de `entorno.pit` y de `data/tramos/`. Los puntos de un
  tramo ya convertidos con `proyeccion()` están en `(x, −z)`.
- **Metro de pista (`s`):** desde la línea de meta, en el sentido de la marcha.
- **Metro del recorrido (`d`):** longitud del recorrido desde su principio, con la anchura real. `recorridoDe(s)`
  pasa de uno a otro: es exacto en los extremos y en los garajes, y proporcional en medio. Antes de 0 y después de
  `largo` sigue 1 a 1 por la pista.
- **Lateral (`lat`):** del centro de la calle **hacia los garajes**, en medias anchuras. El carril rápido va en −0,2,
  el de los que salen en +0,2 y el cajón en `Recorrido.cajon` (0,82, o más en las pistas estrechas).

## De dónde sale hoy

- **`calleReal()`**: la polilínea real (`entorno.pit`), en los circuitos permanentes y en Singapur. La de Mugello está calcada sobre la foto. Desde diciembre de 2026 se añaden nueve circuitos que antes usaban carril sintético: Portimão, Estambul, Lusail, Melbourne, Bakú (`useOsmPit: true`), Las Vegas (`useOsmPit: true`), Madrid (plano FIA 2026), Mónaco (`useOsmPit: true`, con boxes invertidos) y Shanghái (con `FILA_GARAJES` movida a `[5425, 325]`).
- **`calleSintetica()`**: paralela a la recta, a `pitOff` medias anchuras, en los demás (incluidos Yeda y Miami con `ejeInterior()`).

En Miami y Yeda el asfalto y los coches comparten un eje calculado por `ejeInterior()`. El parámetro
`pitInterior` guarda el metro de pista donde empieza el giro y las dos longitudes de las tangentes de una
Bézier cúbica. Termina en `boxes.salida + pitExitExtend`. La prueba de reconstrucción contrasta el último
tramo con las defensas medidas. La curva se estima a partir de esas defensas y de los planos esquemáticos.

Capturas del visor 3D con el campo de visión ampliado a 40° para ver el giro completo.

![Salida de boxes por el interior de la primera curva de Miami](boxes/miami.webp)

![Salida de boxes por el interior de la primera curva de Yeda](boxes/jeddah.webp)

## Inspección en el editor

En la capa Boxes, el editor dibuja en rosa el recorrido que genera el motor 3D y marca en amarillo las dos líneas de limitación. Al modificar el perfil, las referencias se actualizan cuando se reconstruye la escena. El plano usa la anchura real de la calzada y proyecta el túnel sobre la superficie.

`pitLimites` expresa metros de pista antes del primer garaje y después del último. El dibujo 3D proyecta ambos puntos sobre la calle y los acota a sus extremos. La cámara y la cola usan la segunda línea. En los circuitos con arco interior se pueden editar las tangentes y el inicio del giro.

## Referencias por circuito

El plano de la FIA de cada gran premio muestra la posición relativa de las señales y los garajes. Las distancias son estimaciones ajustadas al trazado del juego y al tiempo disponible hasta cada cajón (respetando la `FILA_GARAJES` determinista de `src/sim/cajones.ts`). En Imola se ha limitado la prolongación tras los garajes para respetar ese tiempo. En Sepang se ha usado la geometría del juego y el tiempo de paso, sin plano de boxes contrastado; en Fuji, la foto del GSI y el tiempo de paso; Madrid se ha contrastado con el plano FIA 2026 y Spielberg con el recorte de la zona limitada de FIA 2026.

Los valores de las dos primeras columnas se miden desde los garajes. Las dos siguientes señalan el inicio y final del carril dibujado en metros respecto a meta, redondeados. Las cifras de polilínea real son aproximadas por el remuestreo.

| Circuito | Antes (m) | Después (m) | Desvío (m) | Unión (m) | Referencia |
|---|---:|---:|---:|---:|---|
| Circuito de las Américas | 60 | 25 | -378 | 636 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_united_states_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_map_red_zones_map.pdf#page=3) (contraste 2026) |
| Sakhir | 22 | 38 | -201 | 529 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_bahrain_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_and_red_zones.pdf#page=3) |
| Bakú | 35 | 15 | -410 | 249 | [FIA 2025, pág. 2](https://www.fia.com/system/files/decision-document/2025_azerbaijan_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_and_red_zone.pdf#page=2) (`env.pit` real, `useOsmPit`) |
| Barcelona-Catalunya | 18 | 14 | -445 | 430 | [FIA 2025, pág. 2](https://www.fia.com/system/files/decision-document/2025_spanish_grand_prix_-_race_director_event_notes_-_circuit_map_pit_lane_quarantine_zone_and_red_zones.pdf#page=2) |
| Istanbul Park | 45 | 25 | -425 | 371 | [FIA 2021, pág. 11](https://www.fia.com/sites/default/files/decision-document/2021%20Turkish%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf#page=11) (`env.pit` real) |
| Fuji Speedway | 91 | 40 | -213 | 783 | Entrada, garajes y salida, medidos en la foto del GSI |
| Hungaroring | 76 | 40 | -513 | 558 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_hungarian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_quarantine_zone_and_red_zones.pdf#page=3) |
| Imola | 58 | 40 | -470 | 405 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_emilia_romagna_grand_prix_-_race_director_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf#page=3) |
| Interlagos | 68 | 14 | -403 | 1023 | [FIA 2026, pág. 3](https://www.fia.com/system/files/decision-document/2026_sao_paulo_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=3) |
| Jeddah Corniche | 30 | 15 | -288 | 556 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_saudi_arabian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf#page=3) |
| Las Vegas | 40 | 16 | -320 | 275 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_las_vegas_grand_prix_-_event_notes_-_circuit_map_v2_pit_lane_drawing_emergency_map_exits_quarantine_zone_and_red_zones.pdf#page=3) (`env.pit` real, `useOsmPit`) |
| Lusail | 60 | 25 | -420 | 350 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_qatar_grand_prix_-_event_notes_-_circuit_map._pit_lane_drawing_emergency_exits_map_ers_battery_containment_area_red_zones_map.pdf#page=3) (`env.pit` real) |
| Madring | 30 | 18 | -465 | 358 | FIA 2026 (`env.pit` real) |
| Albert Park | 20 | 15 | -575 | 110 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_australian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf#page=3) (`env.pit` real) |
| Hermanos Rodríguez | 45 | 16 | -465 | 339 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_mexico_city_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_quarantine_zone_area.pdf#page=3) |
| Miami | 70 | 18 | -460 | 340 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_miami_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_emergency_exits_and_red_zones_.pdf#page=3) |
| Mónaco | 30 | 20 | -305 | 295 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf#page=3) (`env.pit` real, `useOsmPit`, invertido) |
| Gilles Villeneuve | 75 | 16 | -463 | 399 | [FIA 2025, pág. 2](https://www.fia.com/system/files/decision-document/2025_canadian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_ers_battery_containment_area_red_zones.pdf#page=2) |
| Monza | 46 | 42 | -249 | 492 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf#page=3) |
| Mugello | 85 | 24 | -483 | 541 | [FIA 2020, pág. 11](https://www.fia.com/sites/default/files/decision-document/2020%20Tuscan%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%203.pdf#page=11) |
| Nürburgring | 123 | 16 | -725 | 312 | [FIA 2020, pág. 13](https://www.fia.com/sites/default/files/decision-document/2020%20Eifel%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%203.pdf#page=13) |
| Portimão | 60 | 35 | -420 | 310 | [FIA 2021, pág. 8](https://www.fia.com/sites/default/files/doc_7_-_2021_portuguese_grand_prix_-_race_directors_event_notes_version_2.pdf#page=8) (`env.pit` real desde `s=4215`) |
| Sepang | 58 | 24 | -380 | 551 | Estimación local |
| Shanghái | 21 | 13 | -323 | 430 | [FIA 2026, pág. 3](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=3) (`env.pit` real, `FILA_GARAJES` `[5425, 325]`) |
| Silverstone | 86 | 14 | -623 | 686 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones_.pdf#page=3) |
| Marina Bay | 58 | 22 | -632 | 222 | [FIA 2025, pág. 2](https://www.fia.com/system/files/decision-document/2025_singapore_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_and_quarantine_zone.pdf#page=2) (límite **80 km/h**, pérdida 19,5 s) |
| Spa-Francorchamps | 94 | 22 | -225 | 551 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf#page=3) |
| Red Bull Ring | 73 | 4 | -479 | 591 | FIA 2026 (línea de entrada −18 m y de salida −23 m respecto a 2024) |
| Suzuka | 60 | 14 | -282 | 616 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf#page=3) |
| Yas Marina | 26 | 20 | -365 | 620 | [FIA 2025, pág. 3](https://www.fia.com/system/files/decision-document/2025_abu_dhabi_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_and_red_zones.pdf#page=3) |
| Zandvoort | 22 | 38 | -340 | 305 | [FIA 2025, pág. 2](https://www.fia.com/system/files/decision-document/2025_dutch_grand_prix_-_event_notes_-_pit_lane_drawing_v2.pdf#page=2) |

### Melbourne y Yas Marina

En [Melbourne](RECONSTRUCCION-MELBOURNE.md#boxes) la geometría termina en el metro 158. En [Yas Marina](RECONSTRUCCION-YASMARINA.md) se ha prolongado el carril hasta el metro 620. Entre los metros 440 y 523 se abre progresivamente 6,5 m para dejar el muro entre la pista y el carril de salida.

![Salida de Melbourne](boxes/melbourne.webp)

![Salida de Yas Marina](boxes/yasmarina.webp)

## Velocidad

La simulación marca cuándo entra, cuándo llega al cajón, cuánto dura el servicio y cuándo vuelve a la pista. El dibujo
adelanta la frenada si hace falta y solo libera el crucero a partir de la línea de salida. Los planes de entrada y salida respetan la velocidad señalizada al cruzar ambas líneas. Entre ellas se intenta mantener el límite. Cuando el recorrido visual resulta demasiado largo para los tiempos de la simulación, se admite primero un retraso visual de 1,5 s en la llegada o 2,1 s en la salida de carrera. Solo entonces se puede aumentar el crucero interior. En las salidas desde el garaje se conserva el límite.

El tiempo total de la calle sale de la pérdida real del circuito (`boxes.perdida`), no de su longitud. `repartoBoxes()`
(`src/sim/cajones.ts`) lo reparte: delante de los garajes, al límite, y el resto entre la entrada y la salida. Donde el
total no cuadra con la distancia, la velocidad delante de los garajes sube hasta un 15 % o baja hasta un 20 %.

La simulación usa la fila de garajes de `src/sim/cajones.ts`, que tiene que coincidir con `pitBoxRange`
(`data/visuales/`). **Cambiarla mueve los resultados con la misma semilla**: un test avisa si no coinciden.

## Tráfico y reincorporación

En carrera y sprint, al terminar el servicio, el simulador calcula cuándo pasa cada rival por delante del cajón. Usa el tiempo de llegada a cada garaje y las paradas ya previstas en la calle. Los coches que siguen en pista quedan fuera de este cálculo. La espera se prolonga hasta encontrar un hueco en la fila.

El jugador elige el modo en el menú de parada. La previsión del muro incluye el ajuste de tiempo y la cola prevista del compañero. El tráfico real al acabar el servicio puede añadir más tiempo.

| Modo | Ajuste de servicio | Fallo base | Margen antes y después del paso de un rival | Salida insegura si hay conflicto |
| --- | ---: | ---: | ---: | ---: |
| Segura | +0,40 s | 2 % | 1,35 y 0,55 s | 0 % |
| Normal | 0 s | 5 % | 1,15 y 0,45 s | 2,5 % |
| Rápida | −0,25 s | 9 % | 1,00 y 0,40 s | 8 % |

Son parámetros del juego. El tiempo base del equipo representa la destreza de los mecánicos. La doble parada multiplica el riesgo de fallo por 2,2 y el modo normal del jugador pasa a seguro cuando el compañero ya está en boxes.

El cronómetro distingue la cola del compañero (`wait`), el servicio (`stationary`) y la retención por tráfico (`releaseWait`). La tarjeta muestra juntas ambas esperas. Si el primer coche sigue retenido, el segundo pierde solo el tiempo que coincida con la ocupación de su cajón. El visor respeta esa decisión y conserva el cálculo visual anterior para las paradas guardadas sin `releaseWait`.

La salida insegura conlleva 5 s en 2026 y un Stop-and-Go de 10 s desde 2027, con la conversión habitual al final de carrera. Al entrar, la regularidad y el ritmo del piloto determinan la probabilidad de activar tarde el limitador. El simulador genera la velocidad de paso por la línea independientemente del dibujo y sanciona los excesos con 5 s.

Al acercarse a la unión, el coche compara su llegada con la de los rivales en pista en un punto 35 m después de la incorporación. Calcula por separado los metros de cada trayecto para incluir atajos y túneles. Si un rival más rápido va a alcanzarlo en los próximos 1,8 s, reduce suavemente la velocidad y prepara el desplazamiento lateral. El visor empieza a aplicar ese desplazamiento al terminar el carril. Estas maniobras solo afectan a la representación 3D y no modifican el cronometraje.

## Parada y garaje

`src/ui/map3d/parada.ts` lleva la coreografía en segundos desde que el coche se detiene: `tiemposParada()` reparte el
servicio (sanción, gatos, cada rueda, morro) y las demás funciones dicen dónde está cada mecánico, cada rueda, el gato y
el semáforo. Las ruedas se cambian siempre al mismo ritmo; si la parada es más larga, una se atasca. En una doble parada
los mecánicos se dibujan una sola vez. A más de 260 m de la cámara no se dibujan.

## Detalles de la vista cercana

Los bordes de la calle y la separación de la zona de trabajo se pintan en los materiales del firme. En calles con relieve, al cargar el circuito se proyectan las líneas transversales sobre los triángulos del carril. El poste queda detrás del disco y las cifras conservan su orientación a ambos lados de la pista.

El cajón tiene cuatro marcas en T en los centros de las ruedas y una guía para el morro. El coche entra y sale con una curva de quinto grado que deja la dirección recta en los extremos. El jefe de parada mira el carril antes de dar paso y retrocede al levantar la mano.

Capturas del visor con la cámara situada en el carril para comprobar la pintura y las señales.

| Entrada por la derecha en Suzuka | Entrada por la izquierda en Interlagos |
| --- | --- |
| ![Límite en Suzuka](boxes/suzuka-senal.webp) | ![Línea adaptada al relieve en Interlagos](boxes/interlagos-senal.webp) |
| **Salida en Miami** | **Cajón en Yeda** |
| ![Semáforo y fin de límite en Miami](boxes/miami-senal.webp) | ![Marcas de las ruedas y del morro en Yeda](boxes/jeddah-cajon.webp) |

## Comprobar

```bash
npx tsx --test tests/boxes-3d.test.ts
node scripts/reconstruccion/carrera-boxes.mjs ID --cola --roja     # saltos, choques, muros…
node scripts/reconstruccion/carrera-boxes.mjs ID --sesion=Q --roja
node scripts/reconstruccion/carrera-boxes.mjs ID --secuencia=garaje --cada=4   # fotogramas seguidos (--camara=boxes: con esa cámara)
```

### En el dibujo

Los coches dibujados pueden ir uno o dos segundos desfasados de la simulación. Por eso, en carrera, el visor añade lo suyo (`src/ui/map3d/boxes.ts`), sin tocar los resultados:

- **En fila** (`trasOtro`): el que entra o sale guarda 8 m con el de delante, y el que llega deprisa frena antes. Si por eso llega tarde a su cajón, la parada empieza cuando está en su sitio.
- **Al salir del cajón** (`soltar`): desde medio segundo antes y hasta que arranca se mira si va a pasar otro por delante. Como mucho espera 1,8 s más.
- **Doble parada**: el segundo no avanza hasta que el primero se mueve.

Choques dibujados en carrera, 31 circuitos (1-1-2027): con las semillas 42 y 7, de 58 a 16, y 13 de ellos son de una bandera roja en Austin.

## Dónde para la fila de la bandera roja

`boxes.fila` dice cuántos metros antes de la salida de boxes para el primero (25 si no se pone). Tiene que quedar junto al último garaje: el dibujo pone la fila delante de los garajes y, si la simulación la deja más allá, frena los coches en la entrada para retrasarlos y se amontonan.

El 1-1-2027 se acercó en cuatro circuitos. **Cambia los resultados** de sus carreras con bandera roja. Choques dibujados en 8 carreras con parada doble y bandera roja (semillas 11–18):

| Circuito | Paraba en | Para en | Choques antes | Ahora |
|---|---|---|---|---|
| Suzuka | 590 m | 390 m | 104 | 29 |
| Montreal | 245 m | 140 m | 168 | 104 |
| Baréin | 505 m | 355 m | 61 | 35 |
| Barcelona | 335 m | 210 m | 122 | 41 |

En Montreal quedaban unos 75 en la entrada, que está en la chicane final, porque la simulación los llevaba casi pegados. Desde ese mismo día, con bandera roja cada coche guarda distancia con el de delante camino de boxes (`redDrive`, en `src/sim/session.ts`). **Cambia los resultados** de las carreras con bandera roja de todos los circuitos:

| Choques dibujados | Antes | Ahora |
|---|---|---|
| Montreal, 8 carreras (semillas 11–18) | 104 | 47 |
| Los 31 circuitos, 3 carreras de cada uno (semillas 11–13) | 543 | 332 |
