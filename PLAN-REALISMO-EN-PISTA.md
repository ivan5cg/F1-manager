# Plan: realismo en pista y fin de semana (11-12-2026)

Objetivo: que las decisiones del muro tengan consecuencias que se vean en pista y que se repitan con la misma semilla. Cada bloque tiene una prueba de aceptación, que debe superar antes de extenderse a todo el calendario.

Lo que queda por hacer se lleva en `PENDIENTES.md`. Aquí van el diseño de cada bloque y lo que se ha hecho, con fecha.

## Estado actual

| Bloque | Estado |
|---|---|
| 1 · Clasificación deportiva y puntos | ✅ Hecho (11-12-2026, #174) |
| 2 · Reconstruir Mónaco 45 | ✅ Hecho (11-12-2026): sonda y diagnóstico |
| 3 · Duelo en tres zonas | ✅ Hecho (11-12-2026): modelo y banco de dos coches, apagado por defecto |
| 4 · Extensión al calendario | Siguiente: encender el duelo y recalibrar |
| 5 a 9 · Decisiones desde el muro | Pendientes, independientes entre sí |

Referencias de medida: Silverstone 42 (fin de semana normal), Miami 42 (sprint) y Mónaco 45 (en seco, con clasificación simulada). Junto a cada medición, anotar formato, opciones y semilla.

## Decisiones de diseño

- El juego combina 2026 y 2027. La gama de neumáticos y el desgaste actuales son intencionados. En el banco, distinguir los objetivos de diseño de los datos medidos.
- Se aplaza la migración general a 2027. Hay que conservar los resultados archivados, los puntos históricos y la posibilidad de cargar un fin de semana en marcha.
- El ingeniero podrá encargarse de los reglajes y de los programas de libres. El jugador elige cuánto interviene.
- La duración de las qualys queda fuera de este plan, por decisión del autor.

---

## Etapa 1 · Resultados y duelos

### 1. Clasificación deportiva y puntos (✅ hecho)

Separar el resultado deportivo del estado mecánico (terminado, abandono, DNS, DSQ). Ordenar por vueltas completas y, a igualdad de vueltas, por el cruce de meta con las sanciones de tiempo. Para estar clasificado hay que completar el 90 % de las vueltas del ganador, redondeado hacia abajo. Si la carrera se suspende, vale la clasificación de la última vuelta válida.

**Hecho (11-12-2026).** `Session.results()` guarda `classified` en los resultados nuevos. `Session.abandon()` fija la vuelta válida y las vueltas que tenía cada coche en ese momento, así que un doblado que cruce la meta después del corte no suma esa vuelta. `isClassified()` y `pointsFor()` aplican el criterio histórico cuando falta el campo. Las sprints suspendidas con menos del 50 % de la distancia no dan puntos; desde la mitad dan la tabla completa si se cumple la condición de vueltas en verde ([sección B](https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_06_-_2026-04-28.pdf#page=25), [sección A](https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_a_general_provisions_-_iss_02_-_2026-02-27.pdf#page=10)).

Pruebas en `tests/clasificacion-deportiva.test.ts`: corte a 54 y 53 vueltas con ganador a 60, sanción en meta, DNS, DSQ, puntos de pilotos y equipos, sprint suspendida, reanudación desde una instantánea y filas antiguas sin el campo. Repetirlas si se toca el cronometraje, las sanciones o el guardado. Comprobación de tipos y 251 pruebas en verde.

### 2. Reconstruir Mónaco 45 (✅ hecho)

Repetir en seco, con clasificación simulada, la carrera de referencia que cuenta 44 adelantamientos. Registrar cada intento y cada pase con vuelta, punto de pista, pareja, hueco, solape, edad de las gomas, daños y posición a la salida de la curva siguiente. Distinguir lucha por posición, coche averiado o en trompo, doblaje, salida de boxes y devolución inmediata. La instrumentación no puede consumir números aleatorios.

Se acepta cuando el registro explica el contador completo y una segunda ejecución da la misma secuencia. Solo entonces se decide si hay que corregir el contador, la decisión del piloto o el movimiento de los coches.

Cómo hacerlo:
- Sonda opcional en el banco (`benchRace("monaco", 45, true, true)`) que observe la decisión de atacar (`overtakeCheck()`), el inicio de la maniobra (`startManeuver()`), el cruce confirmado (`interactions()`) y los pases concedidos a coches lentos (`grantPass()`). Con la sonda encendida y apagada deben salir las mismas posiciones, tiempos y contador.
- Cada intento tiene una identidad (pareja e instante de inicio) y una fila por transición, no una por paso de 0,05 s. Levantar antes de comprometerse se anota aparte.
- En Santa Devota, fijar en metros el inicio de frenada, el vértice y la salida, comprobados con el perfil de velocidad y de curvatura. El solape se mide del morro del atacante a la trasera del defensor, con la misma convención que usan las interacciones.
- Al salir ambos de la curva siguiente, etiquetar el intento: puesto conservado, devuelto o abortado. Si intervienen boxes, una bandera o un abandono, cerrar la observación como interrumpida.

**Primera medición (11-12-2026).** Dos ejecuciones dieron los mismos 44 registros, en el mismo orden y en los mismos metros. El contador marca el cruce de posiciones, que puede llegar después de la decisión de atacar.

| Qué registró el motor | Casos | Observación |
|---|---:|---|
| Maniobra por el interior | 17 | Con lado asignado y cambio de orden confirmado. |
| Maniobra por el exterior | 8 | Falta medir el solape y la posición a la salida. |
| Pase a un coche lento | 19 | 10 a Gasly (v25), 3 a Bearman (v49) y 5 a Stroll (v56) durante sus trompos, y Ocon a Verstappen (v35) tras un bloqueo. |

Tres errores de conducción explican 18 de los 44 pases. Los diez a Gasly se confirmaron entre los metros 1218 y 1251. En el bloqueo de Verstappen (2917,70 s), Ocon recibió paso 0,25 s después, con 1,15 s de demora todavía por cumplir, y el cruce se confirmó en el metro 1371. Hay que conservar dos métricas: puestos ganados por incidencias y maniobras disputadas.

**Sonda (11-12-2026).** `Session.sonda` recibe un aviso en cada momento de una pelea (`evalua`, `falla`, `toque`, `pasa`, `cede`, `orden`, `lento`, `confirma`, `fin`) con vuelta, metro, minisector, hueco, distancia, separación lateral, velocidades y los términos de la decisión (agarre, recta, pericia, ventaja, ganas). Solo lee el estado. `npx tsx scripts/adelantamientos.ts monaco 45 --pareja=OCO-VER` corre la carrera sin sonda y con ella y comprueba que el resultado es el mismo. Después reparte el contador por origen, sigue cada intento hasta la salida de la curva siguiente y mide el solape al empezar a frenar. Las curvas se sacan del perfil de velocidad de referencia (`vref`): frenada, vértice y salida, en metros. En Santa Devota son 150, 243 y 351 m. Prueba: `tests/sonda-adelantamientos.test.ts`.

Resultados en Mónaco 45 (seco, clasificación simulada):
- Con y sin sonda, mismo resultado, contador y estadísticas. Dos ejecuciones con sonda dan los mismos 9160 avisos.
- Los 44 pases del contador tienen origen: 17 maniobras por dentro, 8 por fuera, 18 a coches en trompo y 1 tras un bloqueo.
- De las 25 maniobras con pase, ninguna se devuelve en la curva siguiente. En la curva con vértice en 1380 m, los 6 pases se deciden 17 m antes del vértice y el contador los confirma unos 2,5 s después, ya pasada la salida. En esa misma curva hay 10 intentos más que se abortan.
- En Santa Devota solo hay un intento en toda la carrera. Los pases se concentran en 1380 m (6) y en 2415 m (5).
- El solape medio al empezar a frenar es negativo en casi todas las zonas (de −1,5 a −6 m): el atacante decide sin tener el morro a la altura de la trasera del rival. El pase sale porque `grantPass()` retrasa al defensor al menos el hueco que había (`followGap` más un margen), no porque el atacante frene más tarde o gane la salida.

Conclusión: el contador está bien, y los pases a coches lentos se pueden separar con la sonda. Lo que falla es la decisión y el movimiento: se pasa sin solape y por la demora del defensor. Eso es lo que debe cambiar el bloque 3.

### 3. Duelo en tres zonas

El piloto sigue decidiendo si intenta la maniobra. La frenada y la salida se resuelven con la velocidad de llegada, el solape, el espacio libre, el radio de la línea elegida, el agarre y la tracción. Lo que pase debe notarse en la curva siguiente.

- **Santa Devota:** en una aproximación normal sin solape, el piloto suele abortar. Estudiar aparte la primera vuelta, el bloqueo del defensor y una mala salida de la última curva.
- **Primera variante de Monza:** variar solo la salida de Parabólica o solo la batería. Medir dónde alcanza el atacante el eje trasero del rival y cuánto espacio le queda antes de frenar.
- **Brooklands–Luffield:** mantener el orden lateral entre las dos curvas. Comprobar si el defensor que cede el primer vértice puede recuperar el puesto saliendo mejor.

Se acepta con repeticiones comparables en las tres zonas, incluidos los intentos fallidos y el tiempo que pierden ambos pilotos.

Cómo hacerlo: empezar con dos coches y una aproximación fija por zona (hueco, combustible, gomas, batería y órdenes), y medir también a cada coche en aire limpio. En `overtakeCheck()`, decidir comprometerse, esperar o levantar según el hueco proyectado al inicio de frenada y la anchura libre (`vref`, `curv`, `line`, anchura de `Track`). En `moveCar()` y `lateral()`, mantener la velocidad y el lado durante el duelo. Cambiar la demora artificial que `grantPass()` impone al defensor por la pérdida real de su línea, sin tocar los otros usos (doblajes, averías y órdenes de equipo). El criterio de éxito es poder señalar el metro y la decisión que explican cada resultado.

**Hecho (11-12-2026).** El duelo va detrás de `Session.duelo`, apagado por defecto: sin él, la carrera es idéntica (Mónaco 45 da los mismos 44 pases con el mismo reparto, y pasan las 254 pruebas). Lo enciende el bloque 4, con la recalibración.

- **Curvas** (`Track.curvas`, `curvasDe()` en `track.ts`): frenada, vértice, salida, radio y lado de dentro, sacados de `vref`. La frenada se busca hacia atrás hasta caer 8 m/s por debajo del máximo, así que una chicane o las Lesmo son una sola frenada (antes, la primera variante de Monza «frenaba» en 951 m y la chicane del puerto de Mónaco no salía). El radio y el lado salen del primer vértice: en una chicane, el que decide quién va por dentro. La sonda (`scripts/adelantamientos.ts`) usa este mismo mapa.
- **Decisión**: ya no se toma al entrar en un minisector, sino 40 m antes de cada frenada (`duelCheck()`). Las ganas de atacar (`will`) son las de antes. Si quiere, el piloto proyecta el solape a la entrada de la curva: el hueco, lo que se acerca hasta la frenada, lo que gana frenando más tarde (del 3 al 8 % de la frenada, según su ventaja), lo que perderá el otro (su demora pendiente) y lo que pierde el otro si tapa el interior. Se compromete con 0,5 m de solape (2 m si iba con pocas ganas) y por fuera de una curva lenta le hace falta más (2,5 m × 60/R, hasta 5 m). Si no, espera (aviso `espera`). Si al empezar a frenar el de delante aún tiene más de 0,15 s por perder (bloqueo, mala salida), puede reaccionar allí, sin frenada tardía.
- **Duelo** (`duelSpeed()`, `duelStep()`): en la frenada, el que ataca va más deprisa (los metros que gana) y el que tapa el interior frena un 2 % antes. En la curva, cada uno va por su radio según lo que se aparta de la trazada: por dentro, √((R−δ)/R) más lento pero con menos camino; por fuera, con más camino. La velocidad mínima se recupera en 70 m a la salida. Mientras van uno al lado del otro (más de 2,2 m de separación lateral), `interactions()` no empuja hacia atrás al de detrás. Si siguen rueda con rueda y la curva siguiente frena a menos de 250 m, el duelo continúa en ella, cada uno por su lado. Acaba cuando los dos han pasado la salida y están a más de 7 m, si el que ataca queda 20 m atrás o a los 12 s. El pase se cuenta al acabar, si el que ataca va delante. `grantPass()` sigue para doblajes, coches lentos, órdenes de equipo y el defensor que cede.
- **Banco** (`scripts/duelo.ts`): dos coches solos (ALB ataca a SAI, medio nuevo contra medio al 35 %, batería al 60 %), puestos a la salida de la curva anterior. Cada caso se corre con los dos y con cada uno en aire limpio, en tres semillas. Saca la decisión, el solape previsto, el metro en el que el morro llega al eje trasero del otro y lo que falta hasta la frenada, el solape al frenar, el lado, quién sale delante y lo que pierde cada uno. Las ganas de atacar se fuerzan (umbral muy bajo, `--umbral-real` para el del circuito) para ver solo lo que decide la geometría; `--sin-duelo` corre el modelo de antes. Pruebas: `tests/duelo.test.ts`.

Resultados del banco (semillas 42-44; «pierde» es frente al aire limpio, en la semilla 42):

| Zona y caso | Modelo de antes | Con el duelo |
|---|---|---|
| Santa Devota, hueco 0,10-0,35 s | Pasa en 12 de 12. Llega al eje trasero del otro 54-85 m después de empezar a frenar, ya en el vértice, y el defensor pierde 0,5-0,6 s | Espera en 8 de 12 y en 4 no lo intenta. El hueco a la decisión es de 13 m o más: a 0,10 s, solape previsto −5,2 m |
| Santa Devota, tapa el interior | Pasa en 2 de 3, por fuera | Espera en 3 de 3 (solape previsto 1,7 m, le hacen falta 7 m por fuera) |
| Santa Devota, bloqueo del defensor (0,5 s) | Pasa en 3 de 3 | Pasa en 2 de 3: reacciona al empezar a frenar. El defensor pierde 0,15 s |
| Primera variante, salida de Parabólica a 0,30 / 0,45 / 0,60 / 0,80 s | Pase contado en 3 / 3 / 3 / 1, aunque a 0,30 y 0,45 s sale delante en solo 2 de 3. A 0,60 s llega al eje 91 m después de empezar a frenar y el defensor pierde 0,75 s | Pasa en 3 / 1 / 0 / 0. A 0,30 s llega al eje 29,5 m después de empezar a frenar, gracias a la frenada tardía (7 m), y sale 10 m por delante; el defensor pierde 0,10 s |
| Primera variante, batería del que ataca 15 / 50 / 95 % | Pasa en 1 / 3 / 3 | 0 / 0 / 0: espera o no llega. La batería apenas acerca en la recta (ver abajo) |
| Brooklands, hueco 0,20 / 0,30 / 0,40 / 0,50 s | Pasa en 2 de 3 en todos, también a 0,50 s (en la semilla 42, intento fallido que le cuesta 0,9 s al que ataca) | Pasa en 3 / 0 / 0 / 0. A 0,20 s, por dentro; llega al eje en 1895 m (29 m de frenada) y sale 22 m por delante; el defensor pierde 0,20 s |
| Brooklands, tapa el interior (0,30 s) | Pasa en 3 de 3, por fuera | 3 duelos por fuera, 0 pases: el defensor aguanta y el que ataca pierde 0,05 s |

Lo que queda para el bloque 4:
- **Volumen**: con el duelo, las carreras cambian. Mónaco 45 pasa de 44 a 30 pases contados, todos de duelo (objetivo 8,8), y Silverstone 42 de 62 a 80 (objetivo 34,5). La causa: las ganas de atacar se calibraron para un pase casi seguro y ahora se evalúan en cada frenada. Hay que recalibrar los umbrales con `scripts/calibra.ts` y comprobar los bancos (`tests/banco-*.test.ts`) con el duelo encendido. En la sonda de carrera, los pases de duelo salen como «sin confirmar» a la salida de la curva, porque se cuentan al acabar el duelo.
- **Aproximación**: en la recta, el que va detrás apenas recorta. En Monza, de 0,45 s a la salida de Parabólica a 0,42 s en la frenada. La batería del que ataca no cambia el resultado, y el mínimo de 7 m de `interactions()` frena el acercamiento hasta que se compromete. Lo de la batería es del bloque 6.
- **Luffield**: en ninguna repetición el defensor que cede Brooklands recupera el puesto en Luffield. El duelo sigue en Luffield con los lados cambiados, pero allí no hay frenada tardía y la ventaja de 22 m de salida pesa más. Falta un caso con menos ventaja.
- **Sin probar**: la primera vuelta en Santa Devota (el banco no reproduce la salida) y trenes de tres o más coches (bloque 4).

### 4. Extensión al calendario

Probar trenes de coches, primera vuelta, relanzadas, lluvia y doblados, en circuitos urbanos y permanentes. Medir intentos por zona, pases que se mantienen, contragolpes y coste de cálculo en el móvil con toda la parrilla. Reservar circuitos y semillas que no se usen para calibrar y validar en ellos.

Cómo hacerlo: congelar una versión de referencia y comparar el mismo lote (por ejemplo `npx tsx scripts/realismo.ts monaco monza silverstone --carreras=8 --semilla=42`). Pasar de dos coches a tres en paralelo, un tren de cuatro, la primera frenada y una relanzada, comprobando contactos duplicados y maniobras que sigan activas tras pasar por boxes. En el móvil, medir por separado el tiempo de simulación por paso, la fluidez y el avance a cámara rápida.

---

## Etapa 2 · Decisiones desde el muro

### 5. Boxes y dobles paradas

Representar entrada, llegada al cajón, cola, servicio, incorporación al carril rápido y salida, con el mismo cálculo para el movimiento y para el consejo del muro (`pitLoss()`, `stopOptions()`). Hay que probar compañeros separados por 1, 3 y 6 s, con servicio normal y con una rueda atascada. El retraso del primero solo pasa al segundo si el cajón sigue ocupado cuando llega: con un servicio de 4 s y el segundo llegando 1 s después, espera 3 s.

Cómo hacerlo: medir primero una parada actual (`enterPit()` → `pitStep()`) como referencia. Después separar las fases, guardar la fase y el tiempo restante en la instantánea y reconstruir la ocupación de los cajones al cargar. Una parada empezada en una partida antigua termina con los tiempos que ya tenía guardados.

### 6. Energía en ataque y defensa

Relacionar la recuperación con la frenada efectiva y el despliegue con la potencia entregada (MW × s = MJ). Repetir dos vueltas de Monza con distinto uso de la batería en la primera recta y comparar MJ, velocidad al frenar, punto de solape y velocidad al final de la recta siguiente. El ingeniero debe poder explicar qué oportunidad posterior se pierde con una orden de atacar.

Cómo hacerlo: revisar juntos `msTime()`, el reparto de energía del constructor de `Session`, la actualización de `soc` en `moveCar()` y `aiErs()`, para que cada ganancia eléctrica se aplique una sola vez. Comprobar el balance (carga inicial + recuperado − entregado = carga final) con la batería casi vacía, casi llena y detrás del SC, y que se conserva al guardar.

### 7. Asfalto entre sesiones

Guardar al cerrar cada sesión el agua por minisector, dentro y fuera de la trazada, la goma y la hora. Hacer evolucionar solo el tiempo que pasa entre sesiones. Comparar dos FP3 con el mismo chaparrón, una con tráfico y otra interrumpida, y comprobar la huella al empezar la clasificación y que guardar y cargar da lo mismo.

Cómo hacerlo: `Weekend.finish()` guarda el cierre; `Weekend.conditions()` parte de él y avanza con `stepWeather()`, `evaporation()` y `waterStep()` hasta la siguiente salida. Consultar la previsión dos veces debe dar el mismo estado. Un fin de semana antiguo sin cierre guardado usa el cálculo de antes.

### 8. Dirección de carrera

Representar dónde se para el coche, si estorba la trazada, si hay restos y lo difícil que es retirarlo (`incident()`, posición lateral, `Track.runoff`). Comparar la misma avería junto a una apertura y en una curva ciega. Guardar la causa de cada bandera y de su duración, y levantarla cuando la zona quede despejada.

Cómo hacerlo: casos de referencia para amarilla local, VSC, SC y roja. La intervención dura mientras queden tareas (retirar el coche, limpiar, reparar barreras); con dos incidentes, no se retira una protección que siga haciendo falta y se admite escalar si la situación empeora.

### 9. Libres orientados a preguntas

Programas delegables que respondan a una pregunta (cuánto dura el medio, cómo calienta el duro, cuánto desgasta el tráfico), con la conclusión basada en los datos de la tanda y en su incertidumbre. Comparar un fin de semana delegado con otro que dedica la FP2 al medio, y ver qué se puede aprender con una sola sesión en un fin de semana sprint.

Cómo hacerlo: partir de `practiceProgram()` y `learnFromRun()`, descontando el combustible y la evolución de la pista y marcando las vueltas que no sirven. Si faltan muestras, mantener una horquilla amplia y decir qué dato falta. Llevar la estimación a `stintProfile()` y `planStrategy()` y medir el error de la ventana prevista con semillas reservadas (`scripts/muro.ts`). Una FP2 mojada puede dejar sin respuesta la duración del medio en seco, y el informe debe decirlo.

---

## Pautas para quien lo haga

- En cada cambio de simulación, `npm test`. Añadir casos deterministas cuando un promedio pueda ocultar una regresión.
- Probar una partida antigua entre dos GP y otra a mitad de sesión, y anotar qué resultados futuros pueden cambiar tras actualizar.
- En Windows con Node 20, `npm test` necesita Git Bash como shell de npm para expandir el patrón de archivos.
