# Plan: realismo en pista y fin de semana (11-12-2026)

Objetivo: que las decisiones del muro tengan consecuencias que se vean en pista y que se repitan con la misma semilla. Cada bloque tiene una prueba de aceptación, que debe superar antes de extenderse a todo el calendario.

Lo que queda por hacer se lleva en `PENDIENTES.md`. Aquí van el diseño de cada bloque y lo que se ha hecho, con fecha.

## Estado actual

| Bloque | Estado |
|---|---|
| 1 · Clasificación deportiva y puntos | ✅ Hecho (11-12-2026, #174) |
| 2 · Reconstruir Mónaco 45 | ✅ Hecho (11-12-2026): sonda y diagnóstico |
| 3 · Duelo en tres zonas | ✅ Hecho (11-12-2026): modelo y banco de dos coches |
| 4 · Extensión al calendario | ✅ Hecho (12-12-2026): duelo encendido y 31 circuitos recalibrados |
| 5 · Boxes y dobles paradas | ✅ Hecho (12-12-2026) |
| 6 · Energía en ataque y defensa | ✅ Hecho (12-12-2026) |
| 7 · Asfalto entre sesiones | ✅ Hecho (12-12-2026) |
| 8 · Dirección de carrera | ✅ Hecho (12-12-2026) |
| 9 · Libres orientados a preguntas | ✅ Hecho (12-12-2026) |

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

**Hecho (11-12-2026).** El duelo va detrás de `Session.duelo`, al principio apagado por defecto (encendido en el bloque 4): sin él, la carrera es idéntica (Mónaco 45 da los mismos 44 pases con el mismo reparto, y pasan las 254 pruebas). Lo enciende el bloque 4, con la recalibración.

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

**Hecho (12-12-2026).** `Session.duelo` está encendido por defecto. Con `--sin-duelo`, `carrera.ts`, `realismo.ts` y `adelantamientos.ts` corren el modelo de antes (`duelo.ts` también lo admite).

- **Recalibración** (`scripts/calibra.ts --objetivos --carreras=12 --rango=0.8`): en cada circuito, el objetivo es lo que daba el modelo de antes con sus umbrales, en 12 carreras en seco (semillas 101-112, sin la primera vuelta). El umbral se busca con el duelo en esas mismas semillas. Primero se hizo con 6 carreras, pero la validación en otras semillas (1-6) se desviaba hasta un 68 %. El modelo de antes también varía mucho entre tandas de 6 carreras (Austin, de 65 a 109), y con el duelo el número de pases depende más de las diferencias de gomas tras las paradas. `calibra.ts` admite ahora `--rango` (el margen de búsqueda) y deja bajar el umbral hasta 0,05.
- **Resultado** (con el duelo / objetivo): austin 70,5/81,6 (−14 %) · bahrein 79,0/79,5 · baku 54,6/58,0 (−6 %) · barcelona 48,9/47,8 · estambul 79,2/79,0 · fuji 49,6/47,5 · hungaroring 47,2/46,6 · imola 63,9/67,2 (−5 %) · interlagos 52,6/53,6 · jeddah 38,7/39,3 · lasvegas 69,1/71,8 · lusail 33,9/32,0 (+6 %) · madrid 24,3/23,6 · melbourne 24,4/22,4 (+9 %) · mexico 64,2/61,4 (+5 %) · miami 53,4/53,5 · monaco 15,4/15,8 · montreal 39,7/41,9 (−5 %) · monza 68,5/69,8 · mugello 52,4/50,0 (+5 %) · nurburgring 84,3/85,6 · portimao 93,0/107,2 (−13 %) · sepang 102,6/106,1 · shanghai 81,0/85,8 (−6 %) · silverstone 71,3/72,0 · singapur 25,8/27,1 (−5 %) · spa 93,7/97,2 · spielberg 101,2/111,0 (−9 %) · suzuka 56,3/55,0 · yasmarina 21,5/22,6 (−5 %) · zandvoort 26,9/24,8 (+8 %).
- **Umbrales**: la mayoría se mueven unas décimas. En Austin (1,25 → 0,10), Spa (0,71 → 0,11), Sepang (1,25 → 0,12) y Spielberg (0,99 → 0,06) llegan casi al mínimo y aun así no alcanzan el objetivo; Portimão (1,6 → 0,55) se queda un 13 % corto. En esos cinco circuitos las ganas de atacar ya no filtran nada: el volumen lo pone la geometría del duelo. Seguramente tienen pocas frenadas donde se llegue metido, y el modelo de antes sumaba pases en curvas sin zona al entrar en cada minisector. Queda por mirar si esos objetivos tenían sentido (en Austin, el modelo de antes daba 65 o 109 según la tanda de semillas).
- **Bancos** (`tests/banco-*.test.ts`): referencias nuevas, de `rapida.ts 1-2`. Mónaco 17 → 15,5; Monza 70,5 → 82; Hungaroring 46 → 54,5; Silverstone 55 → 67; Spa 75 → 97,5; Suzuka 56 → 58; Las Vegas 51 → 71,5; Baréin 87,5 → 107. Con el umbral recalibrado, Las Vegas daba 71,5 en esas dos semillas, fuera del margen de ±35 % alrededor de 51.
- **Banco de realismo** (`realismo.ts monaco monza silverstone singapur spa --carreras=8 --semilla=201 --rapido`, semillas reservadas). Coches metidos uno en otro: de 4,1 a 0,9 s por carrera en seco y de 3,4 a 1,2 s con lluvia (`--clima`). Segundos en paralelo por adelantamiento: de 1,6 a 5,2. Toques: de 0,8 a 0,7 en seco y de 1,2 a 0,9 con lluvia. En esas 40 carreras salían el doble de banderas rojas (de 8 a 20 %) y de ganadores desde P4 o más atrás (de 18 a 35 %). Con otra muestra de 16 carreras por circuito (semillas 301-316) se invierte: rojas 13 → 9 y ganadores desde P4 16 → 10 en Mónaco, Monza, Silverstone y Singapur (64 carreras por modelo). Con Spa (80 carreras), rojas 13 → 10 y ganadores desde P4 22 → 18. Era ruido. Todas las rojas vienen de accidentes, con los dos modelos.
- **Arreglos que destapó**: (1) con bandera roja, el que acababa de pasar la entrada del pit-lane daba una vuelta lenta para llegar a la fila y se le contaba: llegaba con una vuelta más y podía doblar al que estaba parado en su box (Baréin 3, vuelta 12). Ahora esa vuelta se descuenta al llegar a la entrada (`redDrive()`). Afecta a cualquier roja, también sin el duelo. (2) Un atacante que entra en boxes a mitad de duelo lo cierra (`enterPit()`).
- **Partidas guardadas**: una carrera guardada a medias sigue con el duelo al cargarla (la instantánea no guarda `duelo`). Los umbrales nuevos cambian los resultados de las carreras que queden.

Pendiente del bloque 4: medir en el móvil el coste por paso y la fluidez con toda la parrilla. Aquí, en Node, el paso cuesta un 5 % más en Silverstone (de unos 102 a 108 µs con 20 coches) y una carrera de Mónaco tarda lo mismo (13,6-14 s). Faltan también casos aislados de trenes de cuatro coches, primera frenada y relanzadas con el banco de dos coches ampliado; en carrera ya salen y no se ven contactos duplicados (los toques bajan).

**Ficha «adelantar» del muro (12-12-2026).** `passOutlook()` daba la probabilidad de las ganas de atacar del modelo de antes, en el mejor minisector. Con el duelo (`duelOutlook()`), en cada curva cuenta como decide el piloto (`duelDecide`): las ganas (con la cercanía), la tirada con ganas pidiendo 0,5 m de solape y la de «con pocas ganas» (60 %, 2 m). Las multiplica por la probabilidad de llegar metido: hueco de ahora, menos lo que recorta hasta esa curva con su ventaja y lo que gana en la recta, nunca a menos de 7 m; más la frenada tardía, y más solape si el otro tapa el interior. Va suavizada a ±1,5 m y multiplicada por el 65 % de duelos comprometidos que acaban en pase. `p` es la de pasarle en una vuelta (todas las frenadas). La ficha dice además la mejor frenada y el solape que falta. `scripts/pases-muro.ts` compara lo previsto con lo que pasa en la vuelta siguiente (semillas 501-503). Con el error cuadrático medio (Brier, menos es mejor):

| Circuito | Antes | Ahora |
|---|---:|---:|
| Monza | 0,091 | 0,079 |
| Silverstone | 0,066 | 0,065 |
| Hungaroring | 0,045 | 0,043 |
| Spa (validación) | 0,173 | 0,149 |
| Suzuka (validación) | 0,056 | 0,055 |
| Baréin (validación) | 0,076 | 0,075 |
| Mónaco (validación) | 0,016 | 0,013 |

  Mejora en todos, también en los cuatro que no se usaron para ajustar el hueco y el 65 %. Lo que sigue sin verse son los pases con previsión baja (un 5-9 % de las vueltas pegado a otro, casi todos de duelo): el hueco cambia a lo largo de la vuelta más de lo que la cuenta prevé. En Spa (umbral al mínimo, ver arriba) las dos se pasan de optimistas.


---

## Etapa 2 · Decisiones desde el muro

### 5. Boxes y dobles paradas

Representar entrada, llegada al cajón, cola, servicio, incorporación al carril rápido y salida, con el mismo cálculo para el movimiento y para el consejo del muro (`pitLoss()`, `stopOptions()`). Hay que probar compañeros separados por 1, 3 y 6 s, con servicio normal y con una rueda atascada. El retraso del primero solo pasa al segundo si el cajón sigue ocupado cuando llega: con un servicio de 4 s y el segundo llegando 1 s después, espera 3 s.

Cómo hacerlo: medir primero una parada actual (`enterPit()` → `pitStep()`) como referencia. Después separar las fases, guardar la fase y el tiempo restante en la instantánea y reconstruir la ocupación de los cajones al cargar. Una parada empezada en una partida antigua termina con los tiempos que ya tenía guardados.

**Hecho (12-12-2026).**

- **Referencia de antes**: la parada era una sola interpolación en el tiempo. El coche cruzaba el pit-lane a velocidad constante, con el servicio repartido por todo el recorrido, y cambiaba de gomas a mitad de tiempo. En una doble parada, el segundo sumaba lo que le quedaba al compañero (salida incluida) menos medio pit-lane, más 0,5 s. Con el banco de abajo, eso eran 11-18 s con el servicio normal, separados por 1, 3 o 6 s, aunque el cajón ya estuviera libre. La IA calculaba otra cosa: `team.boxes` + 2,5 s menos el hueco, y solo si el compañero iba delante en pista (si ya estaba en el pit-lane, nada).
- **Por fases** (`enterPit()`, `pitStep()`): hasta el cajón del equipo (`garageAt()`, la misma posición que en libres) a velocidad límite; cola si el cajón está ocupado; servicio, parado (las gomas se montan al acabar); y hasta la salida. Todo se calcula al entrar (`inT`, `wait`, `svcEnd`, `box` en `Car.pit`), así que la instantánea lo guarda y la ocupación de los cajones se reconstruye al cargar. Una parada sola dura lo mismo que antes (pit-lane a su límite más el servicio). Una parada de una partida antigua (sin `inT`) termina con la interpolación de antes y sus tiempos.
- **La misma espera para todos** (`Session.boxWait()`): lo que le queda de servicio al compañero cuando llegas al cajón. Si aún no ha entrado pero ha pedido parar y llegará antes, cuenta con su parada normal. La usan la parada, la pérdida en boxes del muro (`pitwall.pitLoss()`, y con ella `stopOptions()`) y la IA (`stack` en `aiDecide`).
- **3D** (`map3d.ts`): el coche se para en su cajón el tiempo del servicio, espera 8 m antes si hay cola y avanza cuando queda libre. Antes, la parada se pintaba siempre entre el 40 y el 60 % del tiempo.
- **Banco** (`tests/boxes.test.ts`, Silverstone 42, ALB y SAI):

| Compañeros separados | Servicio del primero | Espera del segundo | Lo que preveía el muro | Fórmula de antes |
|---|---:|---:|---:|---:|
| 1 s | 2,52 s | 1,42 s | 1,52 s | 18,0 s |
| 3 s | 2,33 s | 0 | 0 | 15,0 s |
| 6 s | 2,33 s | 0 | 0 | 11,4 s |
| 1 s, rueda atascada (+4 s) | 6,52 s | 5,42 s | 5,52 s | 22,0 s |
| 3 s, rueda atascada | 6,33 s | 2,38 s | 1,84 s | 19,0 s |
| 6 s, rueda atascada | 6,33 s | 0 | 0 | 15,4 s |

- **Azar propio para la salida insegura** (`pitOutS`): solo se tira el dado si hay alguien cerca, y eso depende de dónde está cada coche en el pit-lane. Con el azar de la sesión, cambiar las paradas descolocaba toda la carrera.
- **Muro** (`scripts/muro.ts --carreras=8`, 243 paradas): puesto al salir exacto en 64 de 73 y a ±1 en 70; pérdida en boxes −1,4 s de media (antes del duelo, −0,8 s); ritmo frente a seguir con mediana de error de 0,42 s/v; ningún valor fuera de rango.
- **Bancos** (`tests/banco-*.test.ts`): las medias de 6 semillas no se mueven (Las Vegas 69,3 → 68,7; Mónaco 14,2 → 15,2; Baréin 90 → 103), pero las 2 semillas del banco sí. Las Vegas pasa de 71,5 a 48,5 y Baréin de 107 a 116, porque la carrera toma otro camino en cuanto cambia una parada. Referencias nuevas de `rapida.ts 1-2`. El banco de 2 semillas es frágil: Baréin da 145 de media en las semillas 1-3 y 103 en las 1-6.

### 6. Energía en ataque y defensa

Relacionar la recuperación con la frenada efectiva y el despliegue con la potencia entregada (MW × s = MJ). Repetir dos vueltas de Monza con distinto uso de la batería en la primera recta y comparar MJ, velocidad al frenar, punto de solape y velocidad al final de la recta siguiente. El ingeniero debe poder explicar qué oportunidad posterior se pierde con una orden de atacar.

Cómo hacerlo: revisar juntos `msTime()`, el reparto de energía del constructor de `Session`, la actualización de `soc` en `moveCar()` y `aiErs()`, para que cada ganancia eléctrica se aplique una sola vez. Comprobar el balance (carga inicial + recuperado − entregado = carga final) con la batería casi vacía, casi llena y detrás del SC, y que se conserva al guardar.

**Hecho (12-12-2026).**

- **Revisión**: no hay ganancias eléctricas aplicadas dos veces. `msTime()` suma la potencia del modo (`ERS_POWER`) y la del modo adelantamiento (`MO_POWER`); `moveCar()` solo mueve la carga; `aiErs()` solo elige el modo. Pero la carga se tocaba en dos sitios (en verde y con bandera) con un `clamp` que tiraba lo que no cabía sin contarlo, y nada comprobaba el balance.
- **Cuentas de la batería** (`ersStep()`, el único sitio que cambia la carga en carrera): `ersSoc0`, `ersRec`, `ersDep` y `ersLost` en cada coche, con ersSoc0 + ersRec − ersDep = soc. Con la batería llena, lo recuperado de más se pierde y se anota en `ersLost`; vacía, no se entrega lo que no hay. Van en la instantánea. Una partida antigua empieza a contar al cargarla.
- **Recuperación según la frenada**: lo que se recupera en cada minisector sale de la energía cinética que se pierde frenando en `vref`: el 40 % de ½·m·(v₀² − v₁²), con el tope de 350 kW mientras dura la frenada, más un 25 % del tiempo sin gas, para lo que se recupera levantando. Antes era proporcional al tiempo sin gas. El total por vuelta es el mismo; cambia dónde entra. Se probó también a recuperar más al frenar desde más velocidad, (v/vref)², pero la velocidad de cada coche va de media un 18 % por debajo de `vref` y recuperaba un tercio menos: descartado.
- **El ingeniero** (`ersOutlook()`, `ersOrder()`): al poner Ataque o Adelantar, dice cuántos MJ se gastan por vuelta, en cuántas vueltas se vacía la batería y que después se va en Recargar, sin potencia eléctrica en las rectas. Si hay alguien a menos de 1,2 s detrás, avisa de que nos pasará en la recta. Si la batería llega al final, lo dice.
- **Banco** (`scripts/energia.ts`, Monza 42; ALB sale 0,45 s detrás de SAI desde Parabólica, los dos con la batería al 60 %):

| ALB en la primera recta | A la frenada de la variante | Batería | En Roggia | En la variante, una vuelta después |
|---|---|---:|---:|---:|
| Equilibrado | 13,85 s | 1,76 MJ | 2,70 MJ | 2,15 MJ |
| Ataque | 13,75 s | 1,65 MJ | 2,61 MJ | 2,07 MJ |
| Adelantar | 13,75 s | 1,46 MJ | 2,42 MJ | 1,88 MJ |

  Adelantar gasta 0,30 MJ más que Equilibrado en la recta y gana lo mismo que Ataque (0,1 s, el paso de la simulación). Esa energía sigue faltando una vuelta después (0,27 MJ). Es la oportunidad que se pierde. La velocidad al frenar casi no cambia (287 km/h en los tres casos): la potencia cambia el tiempo de cada minisector, no la velocidad punta. Por eso, con 0,45 s de hueco, el morro no llega al eje trasero de SAI en ninguna recta. Las cuentas cuadran en los dos coches (descuadre de 1e-13).
- **Pruebas** (`tests/energia.test.ts`): batería casi vacía y casi llena, detrás del coche de seguridad, una carrera entera, guardar y cargar (la carga y las cuentas se conservan y la carrera sigue igual) y la explicación del ingeniero.
- **Recalibración**: el nuevo reparto de lo recuperado cambia la batería en los puntos de ataque, y con ella los adelantamientos. Medido con las 12 semillas del bloque 4, Mónaco sube un 37 % (de 15,4 a 21,1) y Madrid baja un 24 %; el resto se mueve un ±15 %. Se recalibraron los cinco que pasaban del 10 % sobre su objetivo: Mónaco 0,83 → 0,91 (17,3/15,8), Madrid 3,02 → 2,82 (23,0/23,6), Jeddah 1,60 → 1,78 (39,4/39,3), Bakú 1,73 → 1,93 (58,9/58,0) y Fuji 1,87 → 1,52 (49,9/47,5). Austin (−23 %), Spielberg (−21 %) y Portimão (−14 %) siguen cortos, con el umbral ya al mínimo (ver el bloque 4). Referencias nuevas en los bancos (`rapida.ts 1-2`).

### 7. Asfalto entre sesiones

Guardar al cerrar cada sesión el agua por minisector, dentro y fuera de la trazada, la goma y la hora. Hacer evolucionar solo el tiempo que pasa entre sesiones. Comparar dos FP3 con el mismo chaparrón, una con tráfico y otra interrumpida, y comprobar la huella al empezar la clasificación y que guardar y cargar da lo mismo.

Cómo hacerlo: `Weekend.finish()` guarda el cierre; `Weekend.conditions()` parte de él y avanza con `stepWeather()`, `evaporation()` y `waterStep()` hasta la siguiente salida. Consultar la previsión dos veces debe dar el mismo estado. Un fin de semana antiguo sin cierre guardado usa el cálculo de antes.

**Hecho (12-12-2026).**

- **Antes**: cada sesión recalculaba el agua desde las 9:00 con el tiempo del día, sin lo que habían secado los coches. Arrancaba con la misma agua dentro y fuera de la trazada. La goma sí se arrastraba (`st.rubber`), pero con la lluvia de toda la mañana descontada en cada sesión.
- **Cierre** (`WeekendState.cierre`, lo guarda `Weekend.finish()`): sesión, día, hora, agua por minisector en la trazada y fuera de ella, y goma.
- **La siguiente** (`Weekend.conditions()`): si es del mismo día y empieza después del cierre, el tiempo se rehace desde las 9:00 como siempre (sin azar). Al llegar a la hora del cierre, el agua y la goma pasan a ser las del cierre y evolucionan con `stepWeather()`, `evaporation()` y `waterStep()`, dentro y fuera de la trazada, hasta la salida. La goma solo pierde lo que lave la lluvia desde entonces. La sesión recibe también el agua de fuera de la trazada (`waterOff`). Otro día, o un fin de semana guardado antes de esto (sin cierre), usa el cálculo de antes. La portada del fin de semana (`hubs.ts`) enseña las mismas condiciones.
- **Banco** (`tests/asfalto.test.ts`, Silverstone 42 en seco; una FP3 que empieza con 1,4 mm, como si acabara de pasar un chaparrón):

| FP3 | Al cerrar: trazada / fuera / goma | +5 min | +20 min | +60 min | Clasificación (16:00) |
|---|---|---:|---:|---:|---:|
| Con tráfico (60 min, cierra a las 13:30) | 0 / 0 / 0,30 | 0 | 0 | 0 | 0 |
| Interrumpida (8 min, cierra a las 12:38) | 0,57 / 0,60 mm / 0,13 | 0,35 mm | 0,11 mm | 0 | 0 |

  En seco, la huella del agua se va en menos de una hora: a la clasificación, tres horas después, no queda. Lo que sí llega es la goma: la clasificación empieza con 0,30 tras la FP3 con tráfico y con 0,13 tras la interrumpida. Con lluvia que siga entre sesiones, o con sesiones más seguidas (FP1 y FP2, o SQ en un fin de semana sprint), la trazada que abrieron los coches sigue ahí al empezar. Consultar las condiciones dos veces, o tras guardar y cargar el fin de semana, da lo mismo.

### 8. Dirección de carrera

Representar dónde se para el coche, si estorba la trazada, si hay restos y lo difícil que es retirarlo (`incident()`, posición lateral, `Track.runoff`). Comparar la misma avería junto a una apertura y en una curva ciega. Guardar la causa de cada bandera y de su duración, y levantarla cuando la zona quede despejada.

Cómo hacerlo: casos de referencia para amarilla local, VSC, SC y roja. La intervención dura mientras queden tareas (retirar el coche, limpiar, reparar barreras); con dos incidentes, no se retira una protección que siga haciendo falta y se admite escalar si la situación empeora.

**Hecho (12-12-2026).**

- **Antes**: la bandera salía de una tirada con probabilidades según el tipo de incidente y lo urbano del circuito, y su duración, de otra tirada. Un segundo incidente con el coche de seguridad en pista no contaba, y uno durante un virtual le sumaba 40 s.
- **El sitio** (`incidentSite()`): la escapatoria del punto (`Track.runoff`), lo difícil que es llegar al coche (0 con 20 m o más de escapatoria, por una apertura; 1 contra el muro, con grúa), si se queda en la trazada (un golpe con menos de 4 m de escapatoria, o una avería grave contra el muro) y las tareas: retirar el coche (20 s + 50 s según lo difícil + 30 s si estorba), limpiar restos (30-90 s) y, tras un golpe fuerte contra el muro, reparar barreras (solo con bandera roja; con el coche de seguridad, después).
- **La bandera**: la misma tirada de siempre, pero con lo difícil del sitio frente a la media del circuito (× 0,5). Para los golpes, la media va pesada como se reparten (más donde hay poca escapatoria); para las averías y los restos, la de toda la vuelta. Así, de media, igual que antes. Con el coche en la trazada no bastan las amarillas: al menos virtual. La decisión de la bandera roja no cambia.
- **Lo que dura**: el virtual, 60 s más las tareas. El coche de seguridad, dos vueltas más una por cada 1,3 vueltas de referencia de tareas, hasta 6. No se retiran mientras queden tareas (`clearAt`): el virtual espera y el coche de seguridad da otra vuelta si falta más de una. Con dos incidentes, un virtual sobre otro dura hasta acabar las tareas de los dos, el coche de seguridad da las vueltas que pida el nuevo y se escala del virtual al coche de seguridad.
- **Registro** (`Session.flagLog`): cada bandera con su causa, el sitio (minisector, escapatoria, si estorbaba), las tareas y cuándo empezó y acabó. Va en la instantánea.
- **Banco** (96 carreras por versión: Mónaco, Monza, Silverstone, Singapur, Spa, Baréin, Hungaroring y Suzuka, 12 semillas reservadas cada uno):

| | Antes | Ahora |
|---|---:|---:|
| Coches de seguridad | 83 | 80 |
| Virtuales | 50 | 60 |
| Banderas rojas | 15 | 16 |
| Amarillas por incidente | 28 | 25 |
| Minutos con coche de seguridad | 85,8 | 71,6 |
| Minutos con virtual | 9,9 | 11,8 |

  Hay más virtuales: los coches que se quedan en la trazada ya no se resuelven con amarillas. Y menos tiempo con coche de seguridad: dura lo que las tareas, no una tirada. Con 40 carreras el ruido es de ±9 coches de seguridad (en una medida salían 32 frente a 22), así que hay que mirar muestras grandes.
- **Pruebas** (`tests/direccion.test.ts`): la misma avería junto a una apertura (se aparta y se retira antes) y en una curva ciega (estorba, grúa, más tiempo); con el coche en la trazada nunca bastan las amarillas; el registro guarda la causa y se cierra al volver la verde, no antes de acabar las tareas; un virtual sobre otro dura lo que las tareas del segundo; dos incidentes con el coche de seguridad, escalada del virtual y no entra con tareas pendientes.

### 9. Libres orientados a preguntas

Programas delegables que respondan a una pregunta (cuánto dura el medio, cómo calienta el duro, cuánto desgasta el tráfico), con la conclusión basada en los datos de la tanda y en su incertidumbre. Comparar un fin de semana delegado con otro que dedica la FP2 al medio, y ver qué se puede aprender con una sola sesión en un fin de semana sprint.

Cómo hacerlo: partir de `practiceProgram()` y `learnFromRun()`, descontando el combustible y la evolución de la pista y marcando las vueltas que no sirven. Si faltan muestras, mantener una horquilla amplia y decir qué dato falta. Llevar la estimación a `stintProfile()` y `planStrategy()` y medir el error de la ventana prevista con semillas reservadas (`scripts/muro.ts`). Una FP2 mojada puede dejar sin respuesta la duración del medio en seco, y el informe debe decirlo.

**Hecho (12-12-2026).**

- **Antes**: cada tanda reducía el error de la estimación del compuesto con un factor fijo (× 0,4 con 8 vueltas o más, × 0,6 con menos), sin mirar si las vueltas servían. Las vueltas con tráfico o con error contaban igual. Con la pista mojada no se aprendía nada y no se decía.
- **Las vueltas** (`Car.run.lapsInfo`): de cada vuelta lanzada en libres se guarda el tiempo, si tuvo tráfico (más de un cuarto de vuelta a menos de 1 s del de delante), si tuvo un error (vuelta anulada, salida o bloqueo), si la pista estaba mojada, el combustible, la goma de la pista y la temperatura de la carcasa.
- **El análisis** (`analyzeRun()`): cada vuelta, a igual combustible y goma que la primera (con la sensibilidad al peso del circuito y la misma `rubberGrip()` de la simulación). Fuera las que no sirven y la primera lanzada, que aún calienta. Con las que quedan, la degradación por mínimos cuadrados y su error típico, lo que cuesta el tráfico (las vueltas con tráfico frente a la recta de las limpias) y las vueltas hasta tener la carcasa a menos de 8 °C de la óptima.
- **Lo que se aprende** (`learnFromRun()`): el error de la estimación se combina con el de los datos por inverso de las varianzas. El error de los datos es 0,2/√(vueltas limpias), algo más si la recta ajusta mal; con 9 vueltas da lo mismo que el × 0,4 de antes. Con menos de 4 vueltas limpias o con la pista mojada no hay respuesta: se dice qué falta y la horquilla sigue ancha. Con datos, la vida del compuesto hasta el precipicio en una horquilla (`stintProfile()`, a la temperatura de la sesión), que pasa a la estrategia como siempre (`planStrategy()`).
- **Preguntas** (`Car.pregunta`; en la interfaz, un botón ❓ en cada piloto durante los libres): «¿Cuánto dura el medio?» (la tanda larga principal pasa a ser de 15 vueltas con medio), «¿Cómo calienta el duro?» (9 vueltas con duro) y «¿Cuánto cuesta el tráfico?» (12 vueltas con medio a la hora en que salen todos, sin buscar hueco). Las respuestas van por radio y quedan en `Session.answers`. Si no se pueden contestar, lo dicen: «la pista estaba mojada, el desgaste del medio en seco sigue sin medir», o «solo 1 vuelta detrás de otro, hacen falta 2».
- **Banco** (`scripts/libres.ts`, Barcelona, Williams, semillas reservadas 401-406, en seco):

| Fin de semana | Error que cree tener | Error real | Vida del medio: cree / de verdad | Error de la vida |
|---|---:|---:|---:|---:|
| Normal, delegado | ±4 % | 5 % | 16,3 / 16,8 v | 0,5 v |
| Normal, FP2 al medio | ±4 % | 3 % | 17,0 / 16,8 v | 0,5 v |
| Sprint, delegado | ±12 % | 11 % | 16,0 / 16,7 v | 2,3 v |
| Sprint, FP1 al medio | ±12 % | 11 % | 16,3 / 16,7 v | 2,0 v |

  En un fin de semana normal, el programa delegado ya acaba sabiendo bastante: dedicar la FP2 al medio baja el error real del 5 al 3 %, pero la vida estimada ya acertaba con media vuelta de error. Con una sola sesión (sprint) se sabe mucho menos, y la pregunta apenas ayuda: la tanda del medio coincide con agua o con tráfico, y la respuesta lo dice. Con el blando en una FP1 de pista verde, la pista mejora más de lo que se gasta el neumático y la degradación sale negativa; el informe dice que no se ve en vez de dar una cifra.
- **Pendiente**: el error de la ventana de parada en carrera (`scripts/muro.ts`) no cambia, porque sus carreras de banco no corren libres. Para medirlo habría que correr fines de semana completos con semillas reservadas.
- **Pruebas** (`tests/libres.test.ts`): la degradación se recupera descontando combustible y goma; las vueltas con tráfico o con error no la mueven y el tráfico se mide aparte; el calentamiento; sin vueltas limpias o con agua no hay respuesta y se dice qué falta; la pregunta cambia el programa.

---

## Pautas para quien lo haga

- En cada cambio de simulación, `npm test`. Añadir casos deterministas cuando un promedio pueda ocultar una regresión.
- Probar una partida antigua entre dos GP y otra a mitad de sesión, y anotar qué resultados futuros pueden cambiar tras actualizar.
- En Windows con Node 20, `npm test` necesita Git Bash como shell de npm para expandir el patrón de archivos.
