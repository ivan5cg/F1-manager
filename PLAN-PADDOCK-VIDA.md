# Plan: vida en el paddock (10-12-2026)

Después de la mejora visual (V1-V4, D1-D4), el usuario pide más **vida y movimiento** y que el paddock **refleje la partida**.
Juega a pie en tercera persona, y lo que menos le convence son los **personajes**: se mueven raro, parecen muñecos,
no hacen nada creíble y los de su equipo no se distinguen.

Todo el trabajo es del paddock (`src/paddock/`). No toca `src/sim/`: los datos de la partida se leen y no se modifican.

## P1 · Movimiento natural

**Problema.** Los NPC siguen la rejilla A* casilla a casilla (giros en seco cada metro), arrancan y frenan de golpe,
se atraviesan y los pies patinan.

- Suavizar los caminos (atajos con línea de visión en la rejilla) y seguir un punto por delante en vez de cada casilla.
- Aceleración y frenada, giro progresivo y la animación de andar al ritmo de la velocidad (sin patinar).
- Esquivar mejor: desvío lateral temprano en vez de empujarse, y ceder el paso.

## P2 · La partida en el paddock

**Problema.** El paddock apenas sabe cómo va la temporada (solo el orden de constructores y el último ganador).

- Llevar al paddock un resumen de la partida: mundial de pilotos y constructores, último resultado propio, racha, moral de
  tus pilotos, rival directo.
- Pantallas y lonas: clasificación, último ganador, tu posición.
- Ambiente según resultado: más prensa y aficionados en tu garaje si vienes de ganar; preguntas incómodas si vienes de un
  mal resultado; el líder del mundial con más ambiente; rivales directos que te miran.

## P3 · Tu equipo

- Tus pilotos, ingenieros y mecánicos reconocibles: chaqueta o polo del equipo, nombre al acercarte, acompañante del piloto.
- Ánimo visible: celebran o van cabizbajos según su moral y el último resultado.
- En tu garaje, mecánicos trabajando de verdad (empujar el coche, cambiar neumáticos).

## P4 · Rutinas creíbles

- Gestos y objetos: hablar por teléfono, mirar el móvil, café o botella, fotos al coche de exposición y a los garajes.
- Sentarse en las terrazas de las hospitalities, mirar las pantallas de crono, mecánicos con carros de neumáticos.

## P5 · Aspecto

- Luz de recorte en los personajes, más variedad de piel, pelo y complementos (mochilas, cascos en la mano de los pilotos).
- Límite: el aspecto de muñeco viene de los modelos CC0 de Quaternius; cambiarlo del todo pide modelos nuevos.

## Orden

P1 → P2 → P3 → P4 → P5. Medir en el móvil tras cada bloque (calidad 2, 40 personas).
