# Referencia para reconstruir tramos

Trabaja desde la raíz. Lee AGENTS.md. Conserva el eje de simulación. Ejemplo completo en data/tramos/rettifilo.json. Para un tramo aislado edita solo su JSON. Para una vuelta completa o un encargo a otro modelo lee primero [el procedimiento de reproducción](REPRODUCCION.md). Incluye la ficha de encargo, los controles de aceptación y las responsabilidades del supervisor. Cierra el trabajo cuando se vea bien a escala de juego y resulte coherente a bordo, con paso libre y uniones verificadas. No persigas mejoras invisibles de las métricas. Los lotes de Monza requieren adaptación para otros circuitos.

## Referencia
- En data/tramos/NOMBRE.json, id es el circuito, desde y hasta son metros de vuelta en orden, sin cruzar meta. teselas contiene [columna inicial, fila inicial, columnas, filas, zoom] XYZ de Esri, con norte arriba. Elige costuras en rectas. Parte del fichero preparado si existe. Para uno nuevo ejecuta npm run circuito:iniciar -- NOMBRE monza 2061 2313 19 sustituyendo circuito, intervalo y zoom. Calcula el mosaico con 55 m de margen y protege los archivos existentes. En perfiles aislados la evaluación interpola alturas entre las dos costuras. En el motor se usa una malla de alturas común. La calle de boxes conserva el trazado del juego. En pendientes fuertes revisa las cotas.
- Usa comparativas-locales/NOMBRE/foto.png si ya existe. Para descargarla ejecuta python scripts/reconstruccion/foto.py NOMBRE con Pillow. Mantén las fotos y los informes fuera de Git.
- Inspecciona la imagen. Todos los puntos son [x,y] en píxeles desde arriba a la izquierda, x hacia la derecha, y hacia abajo. Usa python scripts/reconstruccion/foto.py NOMBRE x 600 700 para obtener intervalos brillantes por columna, o y para filas. Las sombras, bloques y grava también dan candidatos. Confirma los puntos en la imagen.
- npm run circuito:comparar -- NOMBRE imprime el eje [s,x,y] en orden de marcha incluso con bordes vacíos. Los extremos de calzada se crean automáticamente. Deja unos metros entre estos y el primer o último punto manual.

## Controles antes de dibujar
Mide primero cortes de la foto a resolución nativa en ambos lados del circuito, también cerca de los vértices. Guarda controles fijos en el JSON antes de dibujar. Si hay una prueba independiente, el evaluador reserva un segundo conjunto en scripts/reconstruccion/controles/NOMBRE.json como lista de pares [x,y]. El comparador usa ese archivo cuando existe. No lo edites al ajustar un perfil. Para evaluar otro modelo a ciegas guarda los puntos de evaluación fuera de su contexto hasta terminar la prueba. En Roggia mover los controles con el dibujo ocultó errores superiores a dos metros.

## Geometría
- izq y der son listas de puntos interiores sobre las líneas blancas, ambas en orden de marcha. A izquierda y derecha del piloto. Densifica en vértices. No repitas puntos.
- grava, asfalto y verde son listas de polígonos simples. Sin repetir el primero al final. Las superficies se dibujan en ese orden por debajo de la pista, por lo que pueden solaparse con ella. Para marcas sobre escapatorias usa extras con objetos {"p":[[30,50],[40,50],[40,55]],"color":15658730,"h":0.025}. La pista está a 0,03 m. Confirma la continuidad de las manchas hasta los pianos y las barreras.
- defensas contiene objetos como {"p":[[300,510],[420,500]],"acolchada":true}. Separa aberturas. inicio o fin opcionales enlazan al muro procedural con -1 izquierda, 1 derecha. No cruces la pista al conectar.
- pianos admite líneas centrales explícitas {"p":[[430,520],[470,525]],"ancho":1.4,"paso":2}. Ancho y longitud de cada bloque en metros. Separa el centro del borde medio ancho hacia fuera. Rettifilo usa la alternativa lado, desde y hasta con índices de la línea suavizada, que cambian al añadir puntos.
- controles contiene puntos independientes de líneas blancas para medir el error. Reserva muestras entre los vértices de ambos bordes. No las desplaces para mejorar la métrica.

## Iteración
Ejecuta npm run circuito:comparar -- NOMBRE. Abre comparativas-locales/NOMBRE/comparar.html y usa Superposición. En informe.json, este y norte indican metros desde la línea generada al punto de referencia. Corrige el contorno correspondiente y repite. Busca cero fallos de paso en el centro y a ±1 m, error medio inferior a 0,5 m cuando la resolución lo permita y ausencia de cruces o huecos. Comprueba visualmente grava, pianos y defensas aparte. Si hay discrepancias globales, revisa el encaje antes de deformar las curvas. Describe zonas ocultas, supuestos y limitaciones. El error sobre la misma foto mide ajuste interno.

## Verificación en el motor
Ejecuta npm run circuito:capturar -- NOMBRE con Chrome o Chromium de Playwright instalado. El comando usa Vite local y escribe seis vistas en comparativas-locales/NOMBRE. Si existe foto.png también crea comparar-3d.html con la captura del motor y el mismo separador. Comprueba los controles rojos (>0,6 m), cortes, objetos sobre el asfalto y tramos de defensa sin conectar. Para explorar la vista abre /rettifilo.html?tramo=NOMBRE en Vite. Ese visor aísla un tramo. En la carrera, añade ?tramos=monza para activar la vuelta experimental. Ejecuta npm run check y node --import tsx --test tests/reconstruccion.test.ts tests/rettifilo.test.ts.

## Vuelta completa con manifiesto

Para Barcelona y nuevos trazados sigue la sección 6 de scripts/reconstruccion/REPRODUCCION.md. Usa data/tramos/vueltas/ID.json, prepara los ejes con circuito:preparar-vuelta y asigna un único responsable a cada perfil. Fija referencias antes de ajustar. Verifica las uniones con circuito:anchura sobre la vuelta completa tras cada integración. Captura antes y despues con circuito:capturar-vuelta. Genera el informe con npm run circuito:validar-vuelta -- ID --panel. Distingue la medición automática de bordes de la revisión visual de materiales. Anota por separado cambios de herramientas, devoluciones a los responsables y retoques manuales del supervisor.

## Auditoría de objetos y escapatorias

Antes de cambiar un circuito ya reconstruido, guarda la referencia con `npm run circuito:entorno -- antes ID`. Tras editarlo ejecuta `npm run circuito:entorno -- despues ID` y revisa las mismas cámaras en `comparativas-locales/entorno/index.html`. Para diagnosticar sin modificar la referencia usa la fase `prueba`. Lee [el alcance y los criterios](ENTORNO.md). Comprueba aparte las uniones de defensas, el acceso a viales y la visibilidad de los carteles desde el coche. Una vuelta sin avisos de anchura aún puede tener obstáculos en la grava.

## Defensas que atraviesan escapatorias

Usa la sección de defensas de [ENTORNO.md](ENTORNO.md). Guarda las cámaras con la opción `--barreras` antes de aplicar cambios. Comprueba las propuestas de `npm run circuito:barreras -- ID` contra la foto. Conserva los accesos, los bloques de chicane y las costuras. Separa el recuento de contactos de la longitud interior y da resultados para la vuelta completa además de las defensas modificadas.

## Vuelta completa de Monza
- Usa el registro src/ui/editor/monza.ts en orden de marcha. Asigna un JSON por agente y fija de antemano sus dos límites. No cambies el eje ni los controles durante el ajuste. Inspecciona la unión con cada tramo vecino. No prolongues los bordes interiores más allá de la unión.
- Ejecuta npm run circuito:vuelta con las 15 fotos locales. Para recapturar solo algunos tramos añade -- ascari opposta, por ejemplo. Si cambia un límite o una capa exterior, incluye ambos vecinos. Al cambiar el motor regenera todo.
- Ejecuta npm run circuito:superficies. Abre comparativas-locales/Monza.html y revisa también superficies.json. El IoU compara polígonos locales con clases estimadas por color dentro de un margen de 5 m. Agrupa pista y escapatorias asfaltadas. La pintura verde es experimental. Revisa las sombras, la grava clara y los cambios de pavimento en la foto antes de corregir. Nunca optimices solo el índice. Los pianos y las barreras requieren revisión visual.
- Recorre /monza.html con npm run dev. Contrasta las uniones en planta y a bordo. Los rayos a ±1 m del eje solo verifican un pasillo estrecho. Indica qué controles son independientes y qué defensas se estimaron.

## Ajuste automático del entorno
Lee scripts/reconstruccion/AJUSTE.md antes de iniciar un lote. Para Monza, npm run circuito:exteriores utiliza las guías de guias-monza.json, conserva los bordes de la calzada y propone defensas, viales, pintura y un desplazamiento visual para la calle de boxes. Comprueba en planta las aberturas, el solapamiento de defensas contiguas y los extremos de los caminos. Usa npm run circuito:anchura y revisa la comparativa antes de aceptar el resultado. Informa por separado del error de posición y del solapamiento de superficies. No extrapoles los controles de boxes a los tramos de entrada y salida.
