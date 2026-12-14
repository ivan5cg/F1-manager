# Análisis de jugabilidad, UI, UX y profundidad · diciembre de 2026

Partida jugada de principio a fin en el navegador (Chromium sin pantalla, manejado con Playwright, ventana de 1280 × 860): **«Crea tu equipo»**, calendario corto, **test de pretemporada en Barcelona**, **GP de Japón** y **GP de Baréin**, con todas las sesiones. Los gráficos quedan fuera, como se pidió.

## 1. Resumen

El núcleo es muy bueno. El muro de boxes, la pantalla de parrilla, los datos de las tandas largas y la gestión de neumáticos del fin de semana tienen una profundidad que pocos juegos de gestión de F1 alcanzan, y casi todas las decisiones se pueden razonar con datos que el juego te da. Además, el juego explica sus propios números.

Los problemas no están en la simulación de fondo, sino en tres sitios:

1. **El control del tiempo** («Hasta lo siguiente» y las pausas). Puede hacerte perder una parte entera de la clasificación sin avisar, y para tanto y por cosas tan dispares que el jugador acaba pulsando sin leer.
2. **El equipo cuando lleva él el coche** (programa automático de libres y estratega). Se queda parado en el garaje, apura juegos que harán falta en carrera y repite recomendaciones caducadas.
3. **Las capas de alrededor** (prensa, encuentros, reglajes, salas entre carreras). Tienen mucha presentación y poca decisión: casi siempre hay una respuesta sin coste, o la decisión la toma el ingeniero.

## 2. Lo que jugué y lo que pasó

| Paso | Decisiones | Resultado |
|---|---|---|
| Fichajes (100 M) | DT Allison (30 M), motor Mercedes (18 M), jefe Seidl (3 M), Sainz (21 M), Hülkenberg (9 M). Total 81 M, desarrollo ×0,93 | Coche 8.º-9.º de 12 (+0,8 s al mejor) |
| Oficina técnica | Túnel: 53 % curva rápida, 23 % media, 23 % recta (para Silverstone, Spa y Monza). Pieza mediana de fiabilidad (8 M) | — |
| Test (8 h) | Tandas largas con medio y duro, simulación de clasificación con blando, luego en automático y simulado hasta el final | P11 y P13. 146 vueltas → −4,6 % de averías (el máximo pide 160) |
| Japón · libres | Tandas largas manuales, una pregunta («¿cuánto dura el medio?»), parte en automático | P5 / P14, P11 / P24, P3 / P5 |
| Japón · clasificación | Una salida con blando en Q1 (P2 y P3) | **Los dos sin tiempo en Q2** (ver 4.1): salen 15.º y 16.º |
| Japón · carrera | Sainz a dos paradas (B-M-M) y Hülkenberg a una (M-D). Parada de los dos con coche de seguridad en la vuelta 40, con blandos | **Hülkenberg 7.º** (+6). Sainz pincha en la vuelta 20 (blando al 0 %, ver 4.2) y acaba 15.º |
| Baréin · libres | FP1 jugada (tandas con duro, medio y blando), FP2 y FP3 simuladas | P5 / P8 en FP1 |
| Baréin · clasificación | Q1: Sainz P2 y Hülkenberg P9 | **Otra vez los dos sin tiempo en Q2**: salen 16.º y 17.º |
| Baréin · carrera | Estrategia «la más rápida». Undercut con Sainz en la vuelta 25. Hülkenberg para con coche de seguridad en la vuelta 29. Sin la última parada que pedía el estratega, con ritmo «Gestionar» | **Sainz 7.º** (de 16.º, +6). Hülkenberg 11.º. Promesas a la prensa cumplidas |

Tras dos carreras: 5.º de constructores con 12 puntos y un coche que es el 9.º más rápido.

> Para ser justos: las dos Q2 perdidas y el pinchazo de Japón pasaron porque mi script siguió pulsando «Hasta lo siguiente» cuando el juego ya había parado. Aun así, señalan problemas reales de diseño (4.1 y 4.2): un jugador humano puede caer igual.

## 3. Lo que funciona muy bien

- **Muro de boxes (carrera).** Dice qué pasa si paras ahora: pérdida en boxes (con coche de seguridad o sin él), puesto de salida y entre qué coches, ritmo de cada compuesto frente a seguir, a quién alcanzas, undercuts a favor y en contra, duelos con la frenada y el solape que falta, y huecos en meta. Es la mejor pieza del juego.
- **Pantalla de parrilla.** Meteo por tramos de vueltas, de 2 a 4 estrategias con su coste y una barra a escala, neumático de salida y gasolina en cuatro niveles, cada uno explicado.
- **Los juegos de neumáticos tienen consecuencias.** Lo gastado en libres cambia las estrategias del domingo (en Japón, a Hülkenberg solo le quedaba un medio nuevo y su plan era otro). Esta conexión entre sesiones es lo más «manager» del juego.
- **Saber frente a estimar.** Las tandas largas bajan el error (±13 → ±9 → ±5 %) y la medición corrige estimaciones exageradas: en Baréin el blando pasó de +1,82 a +0,70 s/vuelta. Funciona como mecánica de información.
- **Tabla de tandas largas comparada** con toda la parrilla, corregida a depósito vacío.
- **Hoja de salida en clasificación.** Te dice si da tiempo y con cuánto margen («7:32 de margen para abrir la última lanzada»).
- **Hoja de parada.** Segura, normal o rápida, con su riesgo explicado.
- **Guardado.** Cerré el navegador a mitad de la Q1 y la sesión volvió exactamente donde estaba («Sesión recuperada tal como estaba»).
- **Crea tu equipo.** El mercado con horquillas y nivel de conocimiento (●●●), el precio por fama y no por rendimiento, la cláusula y el interino del equipo rival, y el techo de gasto que se reparte con el desarrollo forman un buen primer dilema.
- **Después de la carrera.** Podio, periódico, momentos clave, vestuario y mundial, todo en una pantalla y con relato.
- **Promesas a la prensa** que se evalúan después («✅ Cumpliste los puntos prometidos»). La mecánica es buena (pero ver 5.4).

## 4. Bugs y problemas graves

### 4.1 «Hasta lo siguiente» se come la Q2 o la Q3 (grave)

- **Qué pasa:** al acabar la Q1 con tus pilotos en el garaje, F avanza toda la Q2 hasta la bandera a cuadros. Tus coches no salen y quedan eliminados sin tiempo. Me pasó en las dos clasificaciones.
- **Por qué:** `idleCheck` (`src/ui/sessionView.ts:3353`) solo avisa cuando un coche **entra** al garaje (`prev === "garage"` → `continue`). Al empezar la Q2 los coches ya están dentro, así que no hay aviso. Y `fastForward` solo se para cuando cambia la zona de tus coches o hay un evento suyo (líneas 199-206 y 516), y un coche parado no genera ninguno.
- **Arreglo:** parar el avance rápido al empezar cada parte de la clasificación y, en todo caso, cuando un coche tuyo sin tiempo (o fuera del corte) está en el garaje y el reloj baja de lo que se tarda en salir más una vuelta lanzada (con un margen).

### 4.2 Las alertas no se distinguen (fatiga de alertas)

- **Qué pasa:** la sesión se para igual por «X y Y, rueda con rueda», por cada adelantamiento, por «Graining moderado…» y por «Estratega: para ESTA vuelta». En una carrera hay decenas de paradas por banalidades, y el jugador aprende a pulsar F sin leer. En Japón eso acabó en un blando al 0 % y un pinchazo.
- **Arreglo:**
  - dos niveles de aviso: informativo (rótulo, sin parar) y decisión (para la sesión y cambia el aspecto, por ejemplo con un borde rojo y un sonido);
  - que F no reanude mientras haya una decisión crítica sin atender (goma por debajo del 10 %, parada del plan pasada);
  - en Ajustes, desactivar por separado las paradas por duelos.

### 4.3 Devolver el coche al equipo lo deja parado en el garaje

- **Qué pasa:** al pulsar «Equipo», `teamTakesOver` (`src/sim/strategy.ts:1085`) rehace el programa y se queda con las tandas cuya hora prevista no ha llegado (`at > now`). El coche espera en el garaje hasta esa hora.
  - En el test: los dos coches estuvieron unas **2 h 40** parados (de 11:04 a 13:46), con Sainz P24. Eso dejó 146 vueltas en vez de 160, y −4,6 % de averías en vez de −5 %.
  - En FP3 de Japón: unos 10 minutos.
- **Agravante:** la tarjeta solo dice «Luego: Prueba de piezas 8v», sin hora.
- **Arreglo:** al tomar el control, desplazar el programa para que la primera tanda salga ya, y mostrar la hora de salida en la tarjeta.

### 4.4 El equipo apura neumáticos en libres

- **Qué pasa:** en las libres simuladas de Baréin, el equipo llevó cuatro blandos al 0 % (con ampollas) y dejó dos medios al 11 % y al 1 %. Hülkenberg llegó a la carrera con un solo medio y un solo duro nuevos. El comentario de `src/sim/session.ts:2885` dice que en libres el equipo no apura un juego pasado el precipicio, así que, o eso no se cumple en todos los casos, o lo hace la ruta de «simular».
- **Arreglo:** que el programa automático (y el simulado) proteja los juegos que pide la mejor estrategia de carrera.

### 4.5 El estratega no recalcula

- **Qué pasa:** en Baréin pidió parar «porque es la vuelta prevista» en cada vuelta de la 45 a la 54. A 3 del final, eso eran 8 puestos sin opción de recuperarlos. No parar dio un 7.º puesto: llegamos con el duro al 14 % y al 8 %.
- **Arreglo:** antes de recomendar, comparar «parar ahora» con «seguir hasta el final» y dejar de insistir cuando la parada no compensa. El panel del Muro tampoco tiene ese escenario: le falta «si sigues hasta el final: llegas con X % y esto pierdes por vuelta».

### 4.6 Resultados con el piloto equivocado

- **Qué pasa:** en Japón, Albon tuvo el accidente (sacó el coche de seguridad en la vuelta 40) y se lesionó. En la tabla de resultados el abandono figura como **«Yuki Tsunoda · accidente»** y Albon no aparece.
- **Por qué (probable):** la tabla se pinta después de `applyMidSeason` (`src/ui/main.ts:90`), que ya ha sentado al sustituto en el asiento. Hay que comprobar si en `s.rounds` también queda guardado así; si es así, el mundial le daría a Tsunoda una carrera que no corrió.

### 4.7 Respuesta doble y contradictoria a las preguntas

Tras la respuesta buena («medio: 0,140 s/vuelta… dura 23-25 vueltas»), llega enseguida otra para el mismo piloto: «sin respuesta: 0 vueltas limpias de 0; hacen falta 4». Además, con una pregunta activa el programa automático hace tandas «largas» de 4 vueltas, y la respuesta exige 4 vueltas limpias, así que casi nunca contesta («3 vueltas limpias de 4»). Con pregunta activa, el programa debería alargar la tanda.

### 4.8 Menores

- El registro etiqueta como «CARRERA» las vueltas de los libres y de la clasificación.
- Marc Gené pregunta por «el coche que lidera ahora el mundial» antes de la primera carrera.
- «Bahréin» en la prensa y «Baréin» en el resto del juego.
- Título duplicado: «TEST DE PRETEMPORADA · TEST DE PRETEMPORADA 2026».
- Cada fila de las tandas largas repite «Test de pretemporada».
- Horquillas degeneradas: «vida 7–7», «13–13».
- La «gasolina» de la tarjeta salta entre +0,2 v y −2,8 v cuando el piloto pelea (asusta sin motivo).
- El pinchazo de Sainz no sale en «Momentos clave».
- En el creador pone «quedan 19 M para evoluciones»; en la oficina, «21 M libres de 35 M (14 M al túnel)». Son la misma cosa con tres cifras y no se explica la relación.
- Las compras usan `confirm()` nativo, que rompe el estilo y en móvil se ve fuera de lugar.

## 5. UX: fricción y claridad

### 5.1 Navegación

- Tras cada sesión vuelves al paddock 3D, aunque hayas elegido 2D. Para quien juega con menús son 2 o 3 toques extra por sesión (unos 12 por fin de semana). Recordar la última vista.
- Encuentros obligatorios encadenados (prensa, DT, piloto) al llegar y entre sesiones. Están bien de vez en cuando, pero cuando se apilan son peaje.
- Entre carreras, el Garaje está casi vacío (un texto y el botón al GP). Mejor fundirlo con el hub o darle contenido (estado de las unidades de potencia, que hoy sale en una línea).

### 5.2 Control de la sesión

- **Mucho micromanejo en libres y test.** En las 8 h del test, cada tanda acaba en el garaje esperando órdenes: unas 30 decisiones por piloto. Hace falta una **cola de programa** editable (como la del equipo, pero tuya) o un «repetir este tipo de tanda».
- La tecla espacio actúa sobre el último botón con el foco, no sobre la sesión. Si tocas «Tomar el mando» y pulsas espacio, lo vuelves a pulsar. El atajo debería capturarse a nivel de página.
- «Equipo» y «Tomar el mando» en el mismo sitio, con textos que cambian, se confunden. Un interruptor fijo («Lo llevo yo / Lo lleva el equipo») sería más claro.

### 5.3 Información que falta o despista

- **Riesgo de estrategia:** las cuatro estrategias de las dos parrillas marcaban «ALTO». Si todas lo son, el indicador no ayuda a elegir. Usar una escala relativa o mostrar solo los segundos.
- Consejos que no se pueden seguir: «Riesgo de ampollas, hay que bajar el ritmo» en libres, donde no hay mando de ritmo.
- Radio repetitiva: el 70-80 % de los mensajes son variantes de graining. Sobra ruido y faltan mensajes que aporten decisión.
- Las preguntas del ❓ son 3 y siempre las mismas (medio, calentamiento del duro, tráfico). En Baréin la incógnita era el blando y no se podía preguntar. Deberían salir según el circuito y lo que aún no se sabe.

### 5.4 Prensa, encuentros y moral

- **Hay casi siempre una respuesta dominante.** Los 8 encuentros que leí (6 de prensa, 1 del DT y 1 de piloto) tenían al menos una respuesta con solo flechas hacia arriba (moral ↑, prensa ↑ o reglaje más preciso), sin coste. Con eso no hay decisión. Toda respuesta debería costar algo: moral de uno a cambio de la del otro, una promesa, o reputación a cambio de calma.
- Los diálogos no salen de lo que ha pasado. Hülkenberg se queja de «sobrecalentamiento trasero» cuando por radio decía graining delantero, y la pregunta «¿cómo gestionas a Sainz y Hülkenberg?» se repite en las dos carreras.
- Los efectos son poco visibles. Moral «🙂 Contento» todo el rato: no se ve cuánto ni qué cambia en pista.

## 6. Profundidad de juego

| Capa | Profundidad | Comentario |
|---|---|---|
| Fichajes (crea tu equipo) | Alta | Buen dilema entre precio, incertidumbre y desarrollo. Le falta ver al instante el efecto de cada fichaje en el coche estimado (la tabla de rendimiento solo sale al empezar). |
| Desarrollo (túnel, piezas) | Media-alta | El reparto por tipo de curva frente al calendario es un buen dilema. El mando a pasos de ~10 % es tosco. |
| Unidades de potencia | Media | 26 % de vida por fin de semana con 2 unidades para 9 carreras: obliga a gestionar, bien. Pero la decisión está escondida (una línea en el garaje). |
| Test de pretemporada | Baja | Solo deja fiabilidad. Lo medido en Barcelona no pasa a ningún sitio (en Suzuka el error vuelve al ±13 %) y las horquillas de los fichajes no se afinan tras 146 vueltas. Darle valor: afinar las horquillas de pilotos, DT y motor, descubrir el carácter del coche (curva lenta o rápida) o ajustar el error base de los compuestos. |
| Libres | Alta | Tandas, juegos, preguntas y lo que se sabe. Es donde más se nota que el juego es serio. |
| Reglajes | Baja | El ingeniero monta su propuesta tras cada libre y casi siempre es la buena. El jugador solo acepta. Hay que decidir si es una mecánica (y que tenga contrapartidas, como más carga frente a menos punta según el plan de carrera o el riesgo de lluvia) o un automatismo. |
| Clasificación | Media-alta | Juegos contados, ventana de salida, tráfico. Pierde mucho por 4.1. |
| Carrera | Muy alta | Ritmo en 5 niveles, motor, paradas segura, normal o rápida, órdenes de equipo, coche de seguridad, undercut y duelos. Las dos carreras se decidieron por decisiones mías (parar con coche de seguridad, alargar la tanda), y eso es lo que tiene que pasar. |
| Entre carreras | Baja | Las salas sobran entre GP: Garaje vacío, prensa de solo lectura, oficina sin decisiones hasta el fin de periodo. Unir en una pantalla de «semana» con 2 o 3 decisiones reales. |
| Relato / meta | Media | Periódico, hitos, rivalidades y vestuario dan color. Faltan objetivos (se quitaron la directiva y los objetivos, y es comprensible), pero sin ellos «crea tu equipo» no tiene un arco: ¿qué es ganar con el 9.º coche? Se podrían proponer metas propias (elegidas por el jugador) con recompensa en presupuesto o reputación, no castigos. |

## 7. Simulación: cosas a contrastar con los bancos (`scripts/realismo.ts`, `scripts/muro.ts`)

- **Baréin, demasiado pesimista con las gomas en la estrategia.** El planificador daba la estrategia a una parada con +119,9 s y el «riesgo si gastan más» en +139,5 s. En carrera, el duro de Hülkenberg hizo 36 vueltas (43 con las de libres) cuando su «vida hasta el precipicio» estimada era 24-26, y perdía ~1-1,5 s/vuelta al final, no decenas. O el planificador supone ritmo «Normal» todo el tiempo (y «Gestionar» alarga mucho), o el precipicio está mal estimado. En cualquier caso, la herramienta empuja a paradas que no compensan.
- **Japón, el duro más rápido que el medio** en las tandas largas corregidas de FP1 (Russell 1:35.5 con duro frente a 1:35.8-1:37 con medio), cuando los ingenieros dan al duro nuevo +0,72 s.
- **Diferencias muy grandes en la parrilla.** Williams +2,4 s, Cadillac +2,7 s y Aston Martin +3,4 s, frente a los 9 primeros, que caben en 0,9 s. Tres equipos sin pelea posible.
- **Tráfico en libres.** Muchos «X estorba a Y en su vuelta rápida» (uno cada pocos minutos), sin sanción ni consecuencia visible.

## 8. Propuestas por prioridad

| # | Propuesta | Impacto | Esfuerzo |
|---|---|---|---|
| 1 | Parar el avance rápido al empezar cada parte de la clasificación y cuando un coche tuyo sin tiempo se queda sin margen (4.1) | Muy alto | Bajo |
| 2 | Dos niveles de aviso y que F no se salte decisiones críticas (4.2) | Muy alto | Medio |
| 3 | Que el estratega compare con «seguir hasta el final» y que el Muro muestre ese escenario (4.5) | Alto | Medio |
| 4 | «Equipo» que sale ya, sin esperar a la hora prevista, y con la hora visible en la tarjeta (4.3) | Alto | Bajo |
| 5 | Programa automático que protege los juegos de carrera; preguntas con tanda suficiente (4.4, 4.7) | Alto | Medio |
| 6 | Corregir el nombre del piloto en los resultados tras una lesión (4.6) | Medio | Bajo |
| 7 | Respuestas de prensa y encuentros con coste real; diálogos que salen de lo que ha pasado (5.4) | Medio | Medio |
| 8 | Cola de tandas propia en libres y test (5.2) | Medio | Medio |
| 9 | Dar al test valor de información (horquillas, carácter del coche) (6) | Medio | Medio |
| 10 | Recordar la vista 2D; Garaje entre carreras con contenido o fundido con el hub (5.1) | Medio | Bajo |
| 11 | Reglajes: decidir si son mecánica o automatismo (6) | Medio | Medio-alto |
| 12 | Revisar la degradación y el planificador en Baréin y el duro en Suzuka (7) | Medio | Medio |
| 13 | Menores de 4.8 | Bajo | Bajo |

## 9. Límites de esta prueba

- Navegador sin pantalla en un escritorio de 1280 px: la interfaz es una columna de móvil. Juzgo la estructura y los textos, no la sensación táctil ni la fluidez.
- Usé «Simular» en FP2 y FP3 de Baréin y en el final del test; lo demás lo jugué.
- Dos carreras no bastan para el equilibrio. Lo de la sección 7 hay que confirmarlo con los scripts de banco y varias semillas.
- Las dos Q2 perdidas y el pinchazo de Japón tienen parte de culpa mía (el script siguió avanzando). Los cuento como problemas de diseño porque el juego no protege al jugador de ese error, no como fallos de la simulación.
