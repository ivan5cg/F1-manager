# Reconstruir un circuito con poco contexto

Desde la raíz, aplica AGENTS.md. Si recibes un lote, salta a **Agente**. Si supervisas, empieza por **Supervisor**. Usa el identificador de data/circuitos sin extensión. El objetivo es que el entorno se reconozca desde el aire y tenga sentido a bordo. Conserva la simulación y el eje. Evita detalles imperceptibles jugando.

## Supervisor

1. Ejecuta `npm run circuito -- estado ID`. Si ya hay trabajo, lee solo el último registro y las incidencias del lote. Para uno nuevo, `npm run circuito -- plan ID` propone límites en zonas de poca curvatura sin escribir perfiles. Comprueba variante, alineación y posiciones de boxes. Ajusta si hace falta el manifiesto data/tramos/vueltas/ID.json antes de preparar. No toques tramos ya asignados.
2. `npm run circuito -- preparar ID` crea el manifiesto si falta, perfiles vacíos, ejes, fichas, fotos Esri y referencias automáticas. Reutiliza fotos y referencias existentes. Repite tras un corte de red. Si cambian las teselas, archiva la caché afectada antes de preparar. No publiques las fotos. Monza conserva su registro especial y usa circuito:comparar para consultar su eje.
3. Revisa tres zonas distantes contra la foto. Clasifica la dificultad. En permanentes normales empieza por el primer lote. Si hay desniveles fuertes, cruces, túneles, muros urbanos o variantes ambiguas, valida ese punto antes de distribuir el resto. Acuerda aberturas y distancia lateral de las defensas compartidas. Registra estas decisiones en comparativas-locales/ID/produccion/acuerdos.md. Para medir el encaje y los bordes de forma automática y repartir solo las anotaciones, sigue [BORDES.md](BORDES.md) antes de distribuir. Allí está también el borrador automático de gravas y pianos: revisa dos o tres tramos antes de generar el resto.
4. Si el usuario autoriza agentes y el cliente lo permite, asigna una ficha por agente pequeño. Si trabajas en solitario, procesa las mismas fichas en serie. Cada encargo cabe en este mensaje.

> Aplica reconstruir-circuito como agente de ID, lote N. Lee solo scripts/reconstruccion/OPERACION.md, sección Agente, y comparativas-locales/ID/produccion/lote-N.md. Respeta acuerdos.md si existe. Valida y registra el resultado.

5. `npm run circuito -- validar ID` verifica el paso por los tramos y audita la anchura de la vuelta unida, incluida meta. Devuelve únicamente los puntos afectados y sus dos vecinos. Al segundo intento fallido asume la incidencia o déjala documentada. No gastes otra sesión redibujando todo.
6. Ejecuta `npm run circuito -- publicar ID`. Solo produce archivos locales. Primero valida, luego captura y genera el informe y la auditoría de objetos. Si hay defensas sospechosas sigue **Correcciones**. Tras editar, repite la publicación. Para abrir el comparador usa `npm run dev` y la ruta /comparativas-locales/ID/index.html. Explora /vuelta.html?circuito=ID&metro=100. Monza usa /monza.html y los comparadores individuales de sus tramos.
7. Revisa las vistas de cada unión y las zonas de riesgo en planta y a bordo. Comprueba que se puede entrar y salir de boxes. Ejecuta `npm run check` y `node --import tsx --test tests/reconstruccion.test.ts tests/rettifilo.test.ts tests/entorno-circuitos.test.mjs tests/produccion.test.mjs`. Informa de los resultados, discrepancias sin resolver, autoría y consumo disponible. El modo de carrera experimental se activa con ?tramos=ID.

## Agente

- Lee tu ficha en comparativas-locales/ID/produccion/lote-N.md y acuerdos.md si existe. Solo edita los JSON asignados en data/tramos. Trabaja de uno en uno. Consulta foto.png y eje.json en comparativas-locales/NOMBRE. Lee los cortes próximos al problema, nunca todo el JSON de una vuelta. Si falta eje.json usa `npm run circuito:comparar -- NOMBRE`.
- El corte contiene metro, x, y, vector derecho en píxeles por metro, semiancho inicial y dos ternas de piano, escapatoria y desplazamiento, primero izquierda y luego derecha. El origen está arriba a la izquierda. Estos valores son orientativos. Manda la foto. Conserva id, teselas, desde y hasta.
- Sigue las líneas blancas en sentido de marcha. Los extremos de pista son automáticos. No confundas pasos de servicio o boxes con la pista. Guarda controles fijos entre vértices antes del ajuste. Usa polígonos simples y elimina duplicados tras redondear. Coloca pianos por fuera de las líneas y conserva los huecos en defensas. Para el formato consulta solo la sección Geometría de [DETALLE.md](DETALLE.md).
- Ejecuta `npm run circuito -- validar ID N`. Soluciona incidencias de tu lote. La validación global corresponde al supervisor. Registra cada entrega con `npm run circuito -- registrar ID N MODELO nd "archivos y decisión pendiente"`. Sustituye nd por los tokens observados si el cliente los indica. No inventes costes. Entrega un resumen de cinco líneas como máximo y no reescribas las fichas.

## Correcciones

Lee el recuento y los primeros casos de comparativas-locales/entorno/ID/prueba.json. Para una serie nueva archiva antes cualquier referencia anterior. Ejecuta en orden:

```sh
npm run circuito:entorno -- antes --barreras ID
npm run circuito:barreras -- ID
# Revisar propuestas sobre ortofoto y accesos antes de aplicar
npm run circuito:barreras -- --aplicar ID
npm run circuito:entorno -- despues --barreras ID
```

Para objetos distintos de defensas, registra el antes y el después con circuito:entorno sin --barreras alrededor del cambio. Consulta [ENTORNO.md](ENTORNO.md) para interpretar los contactos. La segmentación transferida desde Monza es opcional, requiere su material de entrenamiento. Revisa sus propuestas antes de incorporarlas. No extrapoles las guías de Monza a otro circuito.

## Reanudación y presupuesto

Estado, fichas y registros en comparativas-locales/ID/produccion. Las fichas se regeneran. Los acuerdos y registro.jsonl permanecen. Si cambias de cliente en el mismo repositorio usa el mismo directorio de trabajo. En otro equipo transfiere los perfiles, el manifiesto y los registros que necesites. Las imágenes locales se pueden regenerar. No compartas la carpeta de fotos con terceros sin comprobar las licencias.

Objetivo orientativo de 15 000 tokens por lote y 15 000 del supervisor para la vuelta. Dos entregas por lote como máximo antes de revisar la estrategia. El comando estado avisa según los registros manuales. No limita el cliente ni mide su facturación. Registra al supervisor sustituyendo N por supervisor. Los archivos .txt guardan la salida extensa. Consulta solo las últimas líneas si hay un fallo.

## Dependencias

Node con las dependencias del proyecto, Chrome o Chromium de Playwright y Python con los paquetes de scripts/reconstruccion/requirements-circuitos.txt. Si falta alguno, instala los necesarios en el entorno del proyecto. La descarga de fotos requiere red. Las instrucciones y comandos funcionan desde la raíz con PowerShell o una terminal compatible con npm. Para más contexto consulta [REPRODUCCION.md](REPRODUCCION.md) solo cuando lo necesites.
