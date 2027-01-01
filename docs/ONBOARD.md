# Inmersión a bordo

La prioridad es la vista durante la carrera. La T-Cam corresponde a «A bordo» y la vista desde el casco a «Piloto». Rama `mejora/inmersion-onboard`, sobre los cambios de la PR 410. Se mantiene la simulación deportiva y el formato de las partidas.

## Cambios y motivos

1. **Cabeza y mirada.** Un amortiguador de respuesta crítica suaviza frenadas, aceleraciones y balanceo lateral. El casco responde más que la cámara superior. La mirada al vértice combina tres muestras de curvatura a 22, 34 y 46 m, con menos desplazamiento al ir despacio. Al cambiar de piloto se reinician los filtros. La cámara de piloto parte de la posición longitudinal del casco para que la cabeza deje de tapar el volante. Desde el 1-1-2027 va a la altura de los ojos (9 cm sobre el centro del casco, bajo el aro del halo), con el volante 7 cm más bajo y 4 cm más lejos solo en esa vista para que no tape la pista. También solo ahí se abre la tapa plana con la que el modelo cierra el habitáculo (`uOjos`) y se dibujan las piernas y el interior (`driverBodyGeometry`).
2. **Superficie y suspensión.** Las fases de vibración avanzan con la velocidad y el tiempo de imagen, limitado a 50 ms por cuadro para evitar saltos. El contacto de ambos ejes, los pianos y las salidas de pista modifican la amplitud. La vibración se anula con el coche parado. La pausa congela la fase. El ajuste de movimiento reducido desactiva estas vibraciones, la inercia añadida y el desenfoque de velocidad.
3. **Dirección, brazos y guantes.** El giro delantero y el del volante parten del mismo ángulo filtrado. La repetición usa directamente la curvatura grabada. El volante gira alrededor de su eje inclinado. El sombreador compensa la rotación progresivamente hacia el hombro y conserva las manos sobre el aro. Se añadieron ribetes en las muñecas y refuerzos en los guantes. En la vista de piloto se respeta la escala del volante. La cámara superior conserva la ampliación para leer el tablero.
4. **Velocidad.** La perspectiva aumenta gradualmente entre 12 y 94 m/s, hasta 5,2° en la cámara superior y 4,6° en piloto. En vertical el límite pasa de 79° a 82° al acelerar. El desenfoque lateral empieza a 42 m/s, preserva el centro y atenúa el efecto en la zona del tablero. Depende de que el nivel de calidad use posprocesado.
5. **Coste gráfico.** El desenfoque lateral pasa de cuatro muestras adicionales a dos. Se reduce la geometría de nudillos y codos. A bordo se conserva siempre la cabina del piloto y se limita el detalle de los rivales según distancia y calidad. En niveles 0 y 1 se muestran volantes hasta 10 m y torsos hasta 18 m a escala real. En 2 y 3 los umbrales son 16 y 28 m. En pausa se evita redibujar el tablero y los retrovisores mientras no cambie el piloto.

## Archivos

- `src/ui/map3d/abordo.ts` contiene la respuesta del cuello, la vibración, las curvas de velocidad y las distancias de detalle.
- `src/ui/map3d.ts` integra las cámaras, la perspectiva, las ruedas, el sombreador de brazos y los instrumentos.
- `src/ui/car3d.ts` genera la geometría del volante, los brazos y los guantes.
- `src/ui/map3d/shaders.ts` controla el desenfoque periférico.
- `tests/abordo.test.ts` comprueba la respuesta a 30 y 120 Hz, la pausa, el reinicio, los límites de velocidad y las distancias de detalle.

## Registro para continuar

El primer punto de control es `13fb06f`. El cambio `9292357` reúne las cinco mejoras iniciales. En Chromium se revisó primero Monza en T-Cam a 640 × 360 y calidad 0. En Spa, a la misma resolución y calidad 2, la cámara de piloto mostraba la parte superior del casco delante del volante. Las pruebas con la dirección forzada en el banco permitieron comprobar el agarre de los guantes y ajustar el encuadre. También se detectó que el límite de 82° anulaba la variación de perspectiva en vertical.

La geometría generada por `steerGeometry()` pasó de 8.212 a 6.612 triángulos por instancia, contando los vértices sin índices y dividiendo entre tres. La reducción del 19,5 % se refiere solo a esa pieza. La articulación añade cálculo por vértice. No se ha medido el cambio neto de FPS en hardware móvil.

## Cómo verificar y qué queda pendiente

- Desde la raíz, ejecutar `node --import tsx --test tests/abordo.test.ts` para los filtros, `npm run check` para tipos y `npm run build` para producción. La suite general se ejecuta con `npm test`.
- En un Android y un iPhone comparar la misma carrera, semilla, calidad y orientación antes y después. Registrar FPS, percentil 95 del tiempo entre cuadros y pausas de más de 100 ms al inicio y tras 15 minutos. Incluir salida con parrilla compacta y lluvia.
- Revisar una vuelta completa en ambas cámaras. Observar los hombros y la posición del casco en horquillas, los dos ejes al subir a un piano, la vista en frenada y la transición de boxes a pista. Alternar piloto, pausa, velocidad y movimiento reducido.
- La compensación de hombros es una aproximación visual. Si aparecen cruces de brazos en giros extremos, revisar el ángulo máximo y el tramo de corrección entre 9 y 54 cm detrás del volante.

## Comprobaciones del encuadre final

Pasaron el control de tipos y la compilación. Vite mantiene el aviso de paquetes de más de 500 kB. Chromium con renderizado por software completó las muestras de piloto sin errores de sombreadores. En Monza, 360 × 640 y calidad 0, se ve el tablero completo. En Spa, 640 × 360 y calidad 2, se probó un giro de 0,528 radianes del volante forzado en memoria sobre una recta. La parte baja del volante queda fuera del encuadre y la pista está despejada. La prueba forzada no modifica el juego. Estas capturas no validan por sí solas la fluidez de una vuelta.

## Resultado de la revisión

Las 88 pruebas de npm test terminaron sin fallos ni omisiones. La suite arrancó antes del ajuste final de encuadre de f866121. Tras ese ajuste se repitieron el control de tipos, la compilación y las capturas indicadas arriba. Los cinco puntos quedan implementados. El siguiente paso es la prueba en dispositivos físicos con el protocolo anterior.

## Segunda fase · entorno y rivales

Rama `mejora/onboard-entorno`. La revisión inicial detectó un único perseguidor compartido por los espejos, gotas dependientes solo de la lluvia local y una mezcla a bordo que silenciaba los rivales. Se trabajará sobre los sistemas existentes de espejos, lente, ruedas, suspensión y Web Audio. Mantener el presupuesto móvil y no modificar la simulación.

### Punto de control de la segunda fase

Implementados espejos independientes, lente, ruedas, tirantes y mezcla estéreo. La primera prueba de Monza se hizo con dos perseguidores y un rival delante, sobre asfalto mojado sin lluvia. Se detectaron ambos perseguidores. En vertical aparecieron dos reflejos distintos. En horizontal los espejos del monoplaza eran demasiado pequeños para leerlos bien. Pendiente ajustar ese caso y verificar la compilación.

El ensayo de Web Audio en Chromium creó tres voces de motor, con posiciones estéreo 0, −0,64 y +0,56. El piano izquierdo quedó en −0,60. Se ejercitaron cambio de marcha y pausa. Se midieron parámetros del mezclador, sin audición en auriculares.

### Cambios del entorno

1. **Retrovisores.** Cada lado elige al perseguidor más próximo dentro de su campo de visión hasta 42 m. La escala y la posición dependen de la distancia y el desplazamiento lateral. Se dibujan la curva que queda atrás, el color del cielo, el asfalto mojado y la silueta del equipo. Si el espejo queda fuera del cuadro o mide menos de 48 píxeles de ancho y hay un rival a menos de 22 m, aparece una ampliación en ese lado. Ambos espejos comparten una textura de 256 × 64 actualizada cada 90 ms. Es una representación simplificada que evita renderizar dos vistas adicionales del circuito.
2. **Lente.** Sobre pista mojada se usa el caudal de agua de los coches que preceden al piloto. Hasta 40 m se calcula la exposición según distancia y alineación. Las gotas crecen, se evacúan antes con la velocidad y limpian parcialmente la suciedad. Se congela la animación con movimiento reducido y en pausa.
3. **Neumáticos.** El desgaste modifica la textura de la banda y el contraste de los surcos. El bloqueo interrumpe el desenfoque y destaca la abrasión. La rueda se aplana ligeramente al frenar y conserva el comportamiento específico de los pinchazos. La suciedad por salida de pista disminuye al rodar, más rápido con agua, y se reinicia al cambiar de juego. Son efectos visuales que no alteran la adherencia.
4. **Rivales.** Los coches de alta definición a menos de 24 m incorporan tirantes que siguen el recorrido de los bujes. Se agrupan hasta 16 en una llamada de dibujo y se excluyen las ruedas pinchadas y los coches en boxes. El extremo del alerón delantero dañado se retuerce y muestra fibra oscura según el daño registrado.
5. **Sonido.** El motor propio se mantiene centrado y se oyen hasta dos rivales a menos de 42 m. La distancia atenúa el motor y los cambios, la posición determina el canal y la velocidad relativa modifica el tono. El piano se oye del lado de contacto, cesa en parado y el viento aerodinámico baja en túneles.

### Verificación y continuidad

La lógica común está en `src/ui/map3d/entornoAbordo.ts`, la escena en `src/ui/map3d.ts`, los materiales en `src/ui/car3d.ts` y la mezcla en `src/ui/audio.ts`. Ejecutar `node --import tsx --test tests/entorno-abordo.test.ts` para comprobar los límites de los espejos, la estela, el secado, la suciedad y la atenuación.

Para repetir la prueba visual, colocar en el banco de Monza un rival a 12 m delante sobre la misma línea y dos a 9 y 14 m por detrás con desplazamientos de −2,2 y +2 m. Usar agua 0,52 en la trazada y 0,70 fuera, sin lluvia. Se forzaron las posiciones solo en memoria. Comprobar la T-Cam en horizontal a 640 × 360 con calidad 0 y la cámara de piloto en vertical a 360 × 640 con calidad 2. La ampliación lateral debe desaparecer al alejarse el perseguidor.

Pendiente en teléfonos físicos comprobar la legibilidad junto a la interfaz de carrera, la transición al adelantar, la fluidez durante 15 minutos con lluvia y la mezcla con auriculares y altavoz mono. El banco de Chromium usa renderizado por software.

Tras el ajuste de tamaño se verificaron los reflejos en ambas orientaciones. En calidad 2 hubo ocho tirantes activos para dos coches. En calidad 0 hubo cero. Pasaron los tipos, los cinco archivos de pruebas específicas (entorno, a bordo, monoplaza, clima visual y contacto con el terreno) y la compilación. Vite mantiene el aviso sobre paquetes grandes.

La suite general terminó con 89 pruebas superadas y ninguna omitida. Se inició en f4093e3, antes del ajuste de legibilidad y humedad de 7c4cd8a. Las comprobaciones específicas y las capturas finales se realizaron con ese ajuste incluido.

Al integrar la PR 414 con la optimización de audio de la PR 411 se conservó la creación diferida de los efectos. Chromium verificó la transición a bordo y la posición estéreo de tres motores y un piano. Pasaron de nuevo los tipos, los cinco archivos de pruebas específicas y la compilación.

## Fase 3 · superficies del circuito, puntos 1 a 5

Rama `mejora/superficies-circuito`. El trabajo afecta a los materiales compartidos de `src/ui/map3d/shaders.ts` y la selección de arena en `src/ui/map3d.ts`. Se conservan las mallas, las texturas existentes, las alturas de contacto y la simulación.

1. **Asfalto.** Las juntas coinciden con el cambio de lote. Hay reparaciones localizadas de bordes irregulares con distinta rugosidad y sellado. Las calidades normales incorporan fisuras. El material HD conserva su propia red de grietas.
2. **Goma y frenadas.** Las marcas de bloqueo siguen la anchura del eje delantero, con 83 cm a cada lado de la línea. La densidad y el contraste de los restos de goma fuera de ella dependen de la goma de la sesión. Se atenúan al perder resolución.
3. **Pianos.** Las crestas y juntas reciben relieve mediante normales de iluminación. La pintura desgastada deja ver hormigón de acabado más rugoso, también en mojado. Se conserva el perfil de contacto de las ruedas.
4. **Escapatorias.** Las franjas de césped varían en densidad. La grava combina surcos y piedras claras. Las ondulaciones de arena se reservan para arcenes áridos fuera de zonas urbanas. La humedad modifica color y brillo.
5. **Protecciones.** Se diferencian tornillos del guardarraíl, anclajes del hormigón, cinchas de neumáticos y nervios de bloques Tecpro. Hay roces cerca de las ruedas y grapas en el vallado. El filtrado de la malla considera la proyección horizontal y vertical.

No se añaden llamadas de dibujo ni texturas. El cálculo adicional por píxel requiere medir la fluidez en móviles físicos.

### Comprobación de las superficies

La intensidad de frenada y el indicador de curva comparten un atributo de la pista. Se separan por vértice para que la interpolación entre una recta y una curva no invente zonas de frenada. Las marcas dinámicas de los incidentes siguen a cargo del sistema existente.

El banco de pruebas usa la cámara a bordo en seco, a las 14 h y con goma 0,82. Revisar Spa, Baréin y Monza. Para comprobar los bordes, situar una cámara de prueba a 1,08 m de altura, dos metros antes de un piano ancho y mirando hacia su borde. Las modificaciones del banco solo se aplican en memoria.

En las capturas cercanas de Monza se detectó una cuadrícula demasiado regular en los restos de goma. Se ajustaron la agrupación, el tamaño y el alargamiento de cada fragmento. Los tramos reconstruidos usan materiales propios de `src/ui/map3d/tramoLocal.ts` fuera de la calzada. Se reutilizan sus tres lecturas de textura para el desgaste de los pianos, la grava, la hierba, la tierra y las defensas. En las caras verticales la proyección incorpora la altura para que el detalle no se estire desde el suelo.

Chromium completó las vistas a bordo de Spa, Monza y Baréin en calidad 0, 1 y 2 respectivamente. Se revisó aparte el primer piano reconstruido de Monza y de Baréin mediante `?tramos=monza` y `?tramos=bahrein`, con una cámara próxima a la superficie. Se aprecia el hormigón bajo las zonas desconchadas. Estas pruebas estáticas en software no miden FPS ni cubren todas las curvas.

Pasaron las 89 pruebas generales. La suite empezó antes de los ajustes finales de interpolación, goma y tramos. Con el código final se comprobaron tipos, compilación y cinco archivos de pruebas (reconstrucción, dinámica visual, trazada 3D, contacto con el terreno y clima visual). Vite mantiene el aviso de paquetes de más de 500 kB.

## Fase 3 · ambiente del circuito, puntos 6 a 10

Los puntos 1 a 5 se integraron en la PR 415. Rama de continuación `mejora/ambiente-circuitos`. Se revisaron las copas instanciadas, el canal libre de la textura de pista, los sucesos de carrera, la malla articulada y los colores locales. Objetivo de esta rama: vegetación, transiciones de luz, reacciones de gradas, comisarios e identidad de cada trazado. Mantener intacta la simulación.

6. **Vegetación.** Las copas varían en altura y se balancean según la dirección y fuerza del viento. Los árboles cercanos comparten ráfagas con pequeñas diferencias de fase. El tronco permanece anclado. La calidad mínima y el movimiento reducido anulan el balanceo.
7. **Puentes y túneles.** La textura de humedad guarda la sombra en su canal alfa. Los pórticos, pasos elevados y túneles atenúan el brillo del asfalto y sus reflejos. La cámara frontal ajusta la exposición al entrar y recupera la luz al salir según la velocidad. Con movimiento reducido se conserva la sombra y se omite la adaptación.
8. **Gradas.** En carrera y sprint, el público próximo al último adelantamiento registrado levanta los brazos durante 3,4 s, con un alcance de 135 m. Al registrarse una llegada a meta, la celebración dura 6 s y alcanza 220 m. Depende de los eventos que publica la simulación, que solo anuncia la llegada de los pilotos del jugador. Las repeticiones y el movimiento reducido omiten la reacción.
9. **Comisarios.** Los tres intervinientes se acercan por el margen con pasos escalonados, giran hacia el accidente y se retiran antes del izado. Uno se inclina y otro hace señales. Se animan las banderas de aviso y el brazo de la bandera a cuadros. Se reutiliza el cuerpo articulado de los mecánicos.
10. **Identidad local.** Los 31 trazados tienen parejas de colores propias para asientos y camisetas por sectores. Las paletas son decisiones artísticas y se pueden ajustar en `src/ui/map3d/ambienteCircuito.ts`.

### Validación y seguimiento

`tests/ambiente-circuito.test.ts` cubre el catálogo, las sombras solapadas y sobre meta, la recuperación de luz, los tiempos de celebración y las llegadas escalonadas. En Chromium se revisaron dos capturas a bordo de 480 × 270 con situaciones forzadas en memoria. En Monza (calidad 2) se registraron viento, reacción de meta y tres instancias de comisarios tras un accidente simulado. En Mónaco (calidad 0) se comprobó la exposición dentro del túnel y la ausencia de balanceo. Falta medir FPS en móvil físico. Los gestos se revisaron después, en la última sección.

Pasaron los 90 archivos de pruebas con `npm test`, incluida la comprobación de tipos. La compilación de producción terminó correctamente con el aviso de Vite sobre paquetes de más de 500 kB.

## Revisión en movimiento en el PC (27-12-2026)

Rama `mejora/revision-onboard`. Vueltas completas en «A bordo» y «Piloto» (Monza, Mónaco, Spa y Suzuka, en vertical y en horizontal), paradas en boxes (Monza, Spa, Mónaco y Yas Marina) y un accidente a cada lado de la pista en Silverstone, con Chrome y GPU. Se midió la cámara a 60 Hz: sobre la pista no hay saltos de posición, giro ni perspectiva. Los FPS del PC no sirven para el móvil.

Corregido:

- **Mirada en boxes.** La cámara apuntaba a la pista principal: unos 12° de desvío fijo en Spa, también en la parada, y 40° en la entrada. Ahora apunta 24 m por delante en la calle, y la velocidad y la curva son las del coche dibujado. En el cajón y en la recta de garajes queda en 0°; el máximo en Spa baja a 16°, en las curvas.
- **Comisarios.** El que atiende al piloto quedaba dentro del pontón y otro podía andar por detrás de la barrera. Ahora el primero se coloca junto a la cabina según el giro del coche y todos siguen la barrera del metro en el que están.
- **Camiones del paddock.** Flotaban donde el terreno cae respecto a la pista, como en Spa. Se apoyan en el terreno.

Sigue pendiente la prueba en teléfonos físicos: FPS, legibilidad junto a la interfaz, mareo y sonido.

## Fase 4 · habitáculo y coche, puntos 1 a 5

Rama `mejora/onboard-fase4`, sobre la PR 420. Recuperación desde las ediciones registradas tras perder el acceso al entorno local. Los cambios se limitan a la presentación y al sonido.

1. **Manos y levas.** El índice y el corazón de cada guante se flexionan por separado. Se sube con la derecha y se reduce con la izquierda. El recorrido llega al máximo en 45 ms y vuelve en 135 ms. La pausa congela el gesto. Se desactiva con movimiento reducido y se reinicia al cambiar de piloto.
2. **Volante.** Las RPM y la marcha se estiman con las funciones de sonido. Cámara, velocímetro y efectos de audio usan la velocidad visual, incluida la calle de boxes. La pantalla conserva los LED y muestra el ERS en las épocas que lo tienen. Tras las indicaciones de seguridad y boxes, los avisos se ordenan por pinchazo (PIN), daño delantero (ALA) y desgaste de cualquiera de los dos ejes desde el 85 % (GOM).
3. **Espejos.** El rival se orienta según el rumbo relativo. Se distinguen sombra, color secundario, suspensión y visor. Con tráfico a menos de 22 m en un espejo, el intervalo de actualización baja de 90 a 48 ms salvo en calidad mínima. Sigue siendo una proyección simplificada en una textura compartida.
4. **Ruedas.** La compresión visual depende del apoyo lateral, la frenada, la velocidad y los gatos. El buje baja hasta 9 mm y el flanco se ensancha en el contacto. Desgaste y graining proceden del eje correspondiente. El cuarto canal de la instancia combina carga y graining en dos valores de seis bits y reserva la fracción para la suciedad.
5. **Daños.** El alerón delantero se descuelga, muestra roces y pierde parte del extremo con daños graves. El primer fragmento de un contacto se alarga con el daño de ala. La simulación proporciona la gravedad del daño delantero, sin localizar el impacto. La fractura se representa en el lado derecho, como la deformación previa.

### Verificación

En la versión local del banco 3D de Chromium se forzaron situaciones temporales. En Monza, cámara Piloto y calidad 1, se comprobó el paso de 0 km/h en N a 234 km/h en sexta, el aviso ALA, la leva derecha y un perseguidor por espejo. En Spa, cámara A bordo y calidad mínima, forzar una caída de 252 a 76 km/h reveló que el margen de reducción de `gearFor` podía dejar retenida la séptima. Se limitó la retención a una marcha y se añadió una prueba. Al repetir la captura se observan segunda, 6970 RPM, leva izquierda accionada y GOM por desgaste trasero del 87 %. Los efectos de audio recibieron 21 m/s. Queda revisar en movimiento el contacto de los dedos con las levas, la fractura desde otro coche y la lectura del volante con la interfaz de carrera en móvil. El resultado final de la suite local completa no se pudo recuperar.

## Fase 4 · acabados y rendimiento, puntos 6 a 10

6. **Materiales.** Los bordes de carbono del habitáculo reciben anclajes con aro metálico filtrados por tamaño en pantalla. El barniz de la pintura, la humedad y el polvo modulan el brillo bajo los focos.
7. **Frenos.** El calor visual de cada coche aumenta según la intensidad de frenado y la velocidad. Los discos pasan del rojo al naranja y se enfrían más rápido con aire o agua. Se separa la presión que comprime el neumático del calor residual. En repetición se usa la frenada registrada como aproximación.
8. **Suciedad.** Los residuos se acumulan al rodar y aumentan al salirse de la pista. Se representan sobre la carrocería cercana y en los bordes de la lente. La lluvia limpia ambas superficies gradualmente y el garaje las restablece. La carrocería se actualiza aunque se siga a otro piloto.
9. **Noche.** A bordo se calcula una dirección media con los focos próximos ya seleccionados para la pista. Cada contribución se atenúa hasta desaparecer a 40 m. Se omite la variación con movimiento reducido y en calidad mínima. En seco la selección adicional solo se activa si se necesitan reflejos en el coche.
10. **Rendimiento.** La escritura de datos de librea y casco usa directamente los atributos de las instancias. Por cada coche visible se evita crear un array y dos o tres vistas temporales por fotograma. Los nuevos acabados no requieren mallas, texturas ni luces de Three adicionales.

### Verificación y límites

`tests/acabado-abordo.test.ts` cubre el calentamiento, la refrigeración, la limpieza, el paso del tiempo y la atenuación. Las cuatro comprobaciones se ejecutaron también en V8 sobre las funciones sin anotaciones de tipos. Pendiente comprobar la compilación WebGL en dispositivo, revisar en movimiento las transiciones nocturnas y comparar tiempos de fotograma y memoria con tráfico en seco y lluvia. No se han medido ganancias de FPS.

## Fase 5 · puntos 1, 2, 6 y 9

Sobre la PR 422. Se mantiene la simulación y la grabación de carrera. Los efectos se calculan al dibujar.

1. **Suspensión.** Se divide el apoyo de cada eje por lado y se resuelve un muelle amortiguado por rueda con tiempo de simulación. El chasis absorbe el desnivel. Los bujes conservan el contacto inmediato con el suelo. En calidad superior a la mínima el coche seguido usa dos trapecios por rueda en la malla cercana. En repetición se usa el apoyo directo para evitar arrastrar estados al saltar de instante.
2. **Flexión.** El desplazamiento en la punta del alerón delantero alcanza 9 mm a 90 m/s más una vibración de hasta 1,8 mm. El trasero flexa menos. Los espejos y sus superficies se mueven en sentidos opuestos hasta 1,6 mm. Son valores visuales, sin efecto en el agarre. La carga desaparece en boxes.
6. **Lluvia.** Una gota secundaria se aproxima a otra en la misma celda de la lente y transfiere su área al juntarse. Se alargan en la dirección del flujo al deslizarse. El ciclo se acelera con la velocidad visual. Se conserva la textura procedural de tres capas. No se simulan colisiones entre celdas. La pausa congela la fase y el movimiento reducido elimina la deriva por velocidad.
9. **Accidentes.** Los siete fragmentos de una salida con choque parten cerca del impacto y se frenan hasta sus posiciones finales. Las piezas de los contactos y los choques describen un vuelo y dos rebotes cada vez menores. El casco del piloto tiene una reacción amortiguada de hasta 1,1 s en caso de choque. Se suprimen los rebotes y el gesto con movimiento reducido.

### Pruebas y revisión visual pendiente

`tests/movimiento-abordo.test.ts` cubre independencia de ruedas, pausa, respuesta a 30, 60 y 120 Hz, carga aerodinámica, movimiento del casco y rebotes. Las cuatro comprobaciones numéricas pasaron en V8. El entorno gráfico no arrancó. Pendiente comprobar WebGL, la unión de los trapecios con las ruedas al girar y la flexión en recta con ambas cámaras. Probar lluvia intensa en Spa y revisar un accidente a cada lado de la pista, incluida la repetición. Verificar el coste en móvil antes de aumentar el detalle.
