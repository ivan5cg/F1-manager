# Inmersión a bordo

La prioridad es la vista durante la carrera. La T-Cam corresponde a «A bordo» y la vista desde el casco a «Piloto». Rama `mejora/inmersion-onboard`, sobre los cambios de la PR 410. Se mantiene la simulación deportiva y el formato de las partidas.

## Cambios y motivos

1. **Cabeza y mirada.** Un amortiguador de respuesta crítica suaviza frenadas, aceleraciones y balanceo lateral. El casco responde más que la cámara superior. La mirada al vértice combina tres muestras de curvatura a 22, 34 y 46 m, con menos desplazamiento al ir despacio. Al cambiar de piloto se reinician los filtros. La cámara de piloto parte de la posición longitudinal del casco para que la cabeza deje de tapar el volante.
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
