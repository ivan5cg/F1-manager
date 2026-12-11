# Plan de realismo en pista y fin de semana

Objetivo: que las decisiones del muro produzcan consecuencias que se puedan observar en pista y reproducir con la misma semilla. Cada bloque tiene una prueba de aceptación antes de extender sus cambios a todo el calendario.

## Decisiones de diseño

- El juego combina 2026 y 2027. La gama de neumáticos y el desgaste actuales son intencionados. Distinguir en el banco los objetivos elegidos de los datos medidos.
- Aplazar la migración general a 2027. Conservar los resultados ya archivados, los puntos históricos y la capacidad de cargar un fin de semana en marcha.
- El ingeniero podrá encargarse de los reglajes y los programas de libres. El jugador elige cuánto intervenir.
- La duración de las qualys queda fuera de esta intervención, por indicación del autor.

## Etapa 1 · Resultados y duelos

### 1. Clasificación deportiva y puntos

Separar el resultado deportivo de terminar, abandonar, no salir o ser descalificado. Ordenar por vueltas completas y, a igualdad, por el cruce de meta pertinente, incorporando las sanciones de tiempo. Aplicar el mínimo de vueltas del ganador multiplicado por 0,9 y redondeado hacia abajo. Para una carrera suspendida usar la clasificación de la vuelta válida. Revisar la sprint, las tablas reducidas y el resultado que se enseña en el campeonato y en el tablón.

Aceptar con un ganador a 60 vueltas y dos abandonos a 54 y 53: el primero puede puntuar en P10, el segundo queda sin clasificar. Cubrir también un coche que cruza la bandera por debajo del umbral, un empate a vueltas, DNS, DSQ y una suspensión. Un resultado histórico sin el nuevo dato conserva su puntuación original.

### 2. Reconstruir Mónaco 45

Repetir en seco, con clasificación simulada, la carrera de referencia de 44 adelantamientos. Registrar intentos y pases completados con vuelta, punto de pista, pareja, hueco, solape, edad de gomas, daños y posición al salir de la curva siguiente. Distinguir lucha por posición, coche averiado, error, doblaje, salida de boxes y devolución inmediata. Instrumentar sin consumir números aleatorios.

Aceptar cuando el registro explique el contador completo y una segunda ejecución produzca la misma secuencia. Solo entonces decidir si conviene corregir el contador, la decisión del piloto o el movimiento de los coches.

### 3. Prototipo de duelo en tres zonas

Conservar la decisión del piloto de intentar la maniobra. Resolver frenada y salida usando velocidad de llegada, solape, espacio disponible, radio de la línea elegida, agarre y tracción. Conservar las consecuencias en la curva siguiente.

- **Santa Devota:** en una aproximación normal sin solape el piloto suele abortar. Aislar primera vuelta, bloqueo del defensor y mala salida de la última curva.
- **Primera variante de Monza:** repetir la aproximación variando solo la salida de Parabólica o la batería. Medir dónde llega el atacante al eje trasero del rival y cuánto espacio queda antes de frenar.
- **Brooklands–Luffield:** conservar el orden lateral entre curvas. Comprobar si el defensor que cede el primer vértice puede recuperar el puesto con mejor salida.

Aceptar con repeticiones comparables en las tres zonas, incluyendo intentos fallidos y tiempo perdido por ambos pilotos.

### 4. Extensión al calendario

Probar trenes de coches, primera vuelta, relanzadas, lluvia y doblados. Contrastar circuitos urbanos y permanentes. Medir intentos por zona, pases consolidados, contragolpes y coste de cálculo con toda la parrilla en móvil. Reservar circuitos y semillas ajenos a la calibración para validar los resultados.

## Etapa 2 · Decisiones desde el muro

### 5. Boxes y dobles paradas

Representar entrada, llegada al cajón, cola, servicio, incorporación al carril rápido y salida. Utilizar el mismo cálculo para el movimiento y el consejo del muro. Ensayar compañeros separados por 1, 3 y 6 segundos, con servicio normal y con una rueda atascada. La demora del primero solo se transmite al segundo si el cajón sigue ocupado al llegar.

### 6. Energía en ataque y defensa

Relacionar cosecha con frenada efectiva y despliegue con potencia entregada. Repetir dos vueltas con distintos usos de batería en la primera recta. Comparar MJ, velocidad al frenar, punto de solape y velocidad al final de la recta siguiente. El ingeniero debe poder explicar qué oportunidad posterior sacrifica una orden de atacar.

### 7. Asfalto entre sesiones

Persistir agua por minisector dentro y fuera de la trazada, goma y hora del último estado. Evolucionar únicamente el intervalo transcurrido. Comparar dos FP3 con el mismo chaparrón, una con tráfico y otra interrumpida. Verificar la huella al comenzar la clasificación y la equivalencia al guardar y volver a cargar.

### 8. Dirección de carrera

Representar dónde queda el coche, si obstruye la trazada, los restos y la dificultad de retirada. Comparar la misma avería junto a una apertura y en una curva ciega. Registrar la causa de la bandera y de su duración. Verificar que la intervención puede terminar cuando la zona vuelve a estar despejada.

### 9. Libres orientados a preguntas

Ofrecer programas delegables sobre duración del medio, calentamiento del duro o desgaste en tráfico. Basar la conclusión en datos de la tanda y en su incertidumbre. Comparar un fin de semana delegado con otro que dedica FP2 a investigar el medio. Evaluar la calidad de la previsión de parada y qué queda por aprender con una sola sesión sprint.

## Verificación y seguimiento

- Ejecutar la comprobación de tipos y la suite completa en cada cambio de simulación. Añadir casos deterministas cuando los promedios puedan ocultar una regresión.
- Referencias iniciales: Silverstone 42 (fin de semana normal), Miami 42 (sprint) y Mónaco 45 (en seco con clasificación simulada). Anotar formato, opciones y semilla junto a cada medición.
- Probar una partida antigua entre GP y otra a mitad de sesión. Documentar qué resultados futuros pueden variar después de actualizar.
- Llevar aquí el estado de cada bloque con sus pruebas y limitaciones. Actualizar los pendientes del proyecto cuando proceda.


## Registro de ejecución · 11 de diciembre de 2026

**Bloque 1.** Implementada la clasificación deportiva como dato adicional en los resultados nuevos. Los resultados archivados sin ese dato conservan el criterio con el que se puntuaron. Se han añadido pruebas de corte a 54 y 53 vueltas, sanción en meta, DNS, DSQ, puntos de pilotos y equipos, sprint suspendida y reanudación desde una instantánea. Las sprints suspendidas con menos del 50 % dan cero puntos; a partir de la mitad se aplica la tabla completa si se cumple la condición de vueltas en verde. Referencias: [clasificación, sección B](https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_06_-_2026-04-28.pdf#page=25) y [puntuación, sección A](https://api.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_a_general_provisions_-_iss_02_-_2026-02-27.pdf#page=10).

**Verificación del bloque 1.** Pasaron la comprobación de tipos y las 251 pruebas de la suite. En Windows con Node 20 se ejecutó npm test con Git Bash como shell de npm para expandir el patrón de archivos. La prueba de reanudación usa una instantánea generada en la suite y la de histórico usa filas sin el nuevo campo.

**Bloque 2, primera medición.** Dos ejecuciones de `benchRace("monaco", 45, true, true)` terminaron con los mismos 44 registros, en el mismo orden y a los mismos metros (redondeados). Se observó el paso en que el contador confirma cada pase. La ubicación corresponde al cruce de posiciones, que puede producirse después de la decisión de atacar.

| Qué registró el motor | Casos | Observación |
|---|---:|---|
| Maniobra por el interior | 17 | El motor asignó lado y confirmó el cambio de orden. |
| Maniobra por el exterior | 8 | Pendiente medir el solape y la posición a la salida de la siguiente curva. |
| Pase a un coche lento | 19 | 10 a Gasly en la vuelta 25, 3 a Bearman en la 49 y 5 a Stroll en la 56 coincidieron con sus trompos. En el otro, Ocon pasó a Verstappen en la vuelta 35 después de un bloqueo. |

Los diez pases a Gasly se confirmaron entre los metros 1218 y 1251 y los cinco a Stroll entre los metros 1213 y 1222. En esta semilla, tres errores de conducción explican 18 de los 44 cambios contabilizados. En una tercera ejecución se observó el bloqueo de Verstappen a los 2917,70 s; Ocon recibió permiso para pasar 0,25 s después cuando todavía quedaban 1,15 s de demora. El cruce se confirmó en el metro 1371. Siguiente trabajo: conservar ambas métricas (puestos ganados por incidencias y maniobras disputadas), registrar intentos abortados y comprobar el puesto al salir de la siguiente curva. La dificultad de Santa Devota se evaluará con aproximaciones comparables.
