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

- **`calleReal()`**: la polilínea de OSM (`entorno.pit`), en los circuitos permanentes y en Singapur.
- **`calleSintetica()`**: paralela a la recta, a `pitOff` medias anchuras, en los demás. Incluye el túnel de Yas Marina
  y los boxes invertidos de Mónaco.

En Miami y Yeda el asfalto y los coches comparten un eje calculado por `ejeInterior()`. El parámetro
`pitInterior` guarda el metro de pista donde empieza el giro y las dos longitudes de las tangentes de una
Bézier cúbica. Termina en `boxes.salida + pitExitExtend`. La prueba de reconstrucción contrasta el último
tramo con las defensas medidas. La curva se estima a partir de esas defensas y de los planos esquemáticos.

Capturas del visor 3D con el campo de visión ampliado a 40° para ver el giro completo.

![Salida de boxes por el interior de la primera curva de Miami](boxes/miami.webp)

![Salida de boxes por el interior de la primera curva de Yeda](boxes/jeddah.webp)

## Inspección en el editor

En la capa Boxes, las marcas amarillas sitúan el inicio y fin del límite sobre el esquema 2D.
`pitLimites` expresa metros de pista antes del primer garaje y después del último. El dibujo 3D proyecta
ambos puntos sobre la calle y los acota a sus extremos. La cámara y la cola usan la segunda línea.
En los dos circuitos con arco interior se pueden editar sus tangentes y el inicio del giro.
La vista 2D es orientativa, especialmente con calles OSM, túneles y garajes invertidos.

## Referencias por circuito

Distancias en metros. Las notas de la FIA de 2025 (página 3) muestran la disposición relativa de los hitos.
Los valores son estimaciones visuales, sin medición topográfica. El ajuste por tiempo evita que el coche
quede rezagado respecto a la simulación. El valor general procede del ensanche de la zona de trabajo.

| Circuito | Antes | Después | Referencia para las líneas |
|---|---:|---:|---|
| Circuito de las Américas | 32 | 32 | Valor general |
| Sakhir | 32 | 32 | Valor general |
| Bakú | 32 | 32 | Valor general |
| Barcelona-Catalunya | 32 | 32 | Valor general |
| Istanbul Park | 32 | 32 | Valor general |
| Fuji Speedway | 32 | 9 | Ajuste por tiempo |
| Hungaroring | 32 | 32 | Valor general |
| Imola | 32 | 32 | Valor general |
| Interlagos | 32 | 32 | Valor general |
| Jeddah Corniche | 12 | 20 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_saudi_arabian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf) |
| Las Vegas | 32 | 32 | Valor general |
| Lusail | 32 | 32 | Valor general |
| Madring | 32 | 16 | Ajuste por tiempo |
| Albert Park | 32 | 32 | Valor general |
| Hermanos Rodríguez | 32 | 16 | Ajuste por tiempo |
| Miami | 70 | 18 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_miami_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_emergency_exits_and_red_zones_.pdf) |
| Mónaco | 36 | 40 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf) |
| Gilles Villeneuve | 32 | 32 | Valor general |
| Monza | 46 | 42 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf) |
| Mugello | 32 | 32 | Valor general |
| Nürburgring | 32 | 32 | Valor general |
| Portimão | 32 | 32 | Valor general |
| Sepang | 32 | 32 | Valor general |
| Shanghái | 32 | 32 | Valor general |
| Silverstone | 32 | 32 | Valor general |
| Marina Bay | 32 | 32 | Valor general |
| Spa-Francorchamps | 94 | 22 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) |
| Red Bull Ring | 32 | 32 | Valor general |
| Suzuka | 60 | 14 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf) |
| Yas Marina | 26 | 24 | [Plano FIA](https://www.fia.com/system/files/decision-document/2025_abu_dhabi_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_and_red_zones.pdf) |
| Zandvoort | 32 | 32 | Valor general |

## Velocidad

La simulación marca cuándo entra, cuándo llega al cajón, cuánto dura el servicio y cuándo vuelve a la pista. El dibujo
adelanta la frenada si hace falta y solo libera el crucero a partir de la línea de salida. Los planes de entrada y salida respetan la velocidad señalizada al cruzar ambas líneas. Entre ellas pueden ajustar el crucero para conservar los tiempos.

El tiempo total de la calle sale de la pérdida real del circuito (`boxes.perdida`), no de su longitud. `repartoBoxes()`
(`src/sim/cajones.ts`) lo reparte: delante de los garajes, al límite, y el resto entre la entrada y la salida. Donde el
total no cuadra con la distancia, la velocidad delante de los garajes sube hasta un 15 % o baja hasta un 20 %.

La simulación usa la fila de garajes de `src/sim/cajones.ts`, que tiene que coincidir con `pitBoxRange`
(`data/visuales/`). **Cambiarla mueve los resultados con la misma semilla**: un test avisa si no coinciden.

## Parada y garaje

`src/ui/map3d/parada.ts` lleva la coreografía en segundos desde que el coche se detiene: `tiemposParada()` reparte el
servicio (sanción, gatos, cada rueda, morro) y las demás funciones dicen dónde está cada mecánico, cada rueda, el gato y
el semáforo. Las ruedas se cambian siempre al mismo ritmo; si la parada es más larga, una se atasca. En una doble parada
los mecánicos se dibujan una sola vez. A más de 260 m de la cámara no se dibujan.

## Comprobar

```bash
npx tsx --test tests/boxes-3d.test.ts
node scripts/reconstruccion/carrera-boxes.mjs ID --cola --roja     # saltos, choques, muros…
node scripts/reconstruccion/carrera-boxes.mjs ID --sesion=Q --roja
node scripts/reconstruccion/carrera-boxes.mjs ID --secuencia=garaje --cada=4   # fotogramas seguidos (--camara=boxes: con esa cámara)
```
