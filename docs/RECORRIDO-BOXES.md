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

Para usar un carril medido, basta con pasar sus puntos a `crearRecorrido()` en `trazaBoxes()` (`map3d.ts`). El asfalto
se dibuja aparte, con `entorno.pit`: hay que cambiar los dos.

Qué conviene medir sobre la foto, en metros `este`, `norte`:

1. El **eje del carril rápido**, del punto en que se separa de la calzada al punto en que vuelve a ella. Un punto cada
   10 m en recta y cada 3 m en curva.
2. La **línea de límite de velocidad** de entrada y la de salida.
3. El **primer y el último cajón**, y a cuántos metros del eje están.

Hoy 2 no se usa: la línea en la que se frena sale de cuadrar los tiempos. Y 3 sale de `pitBoxRange`.

## Velocidad

La simulación marca cuándo entra, cuándo llega al cajón, cuánto dura el servicio y cuándo vuelve a la pista. El dibujo
elige dónde frena y dónde acelera para cumplirlo yendo al límite delante de los garajes.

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
