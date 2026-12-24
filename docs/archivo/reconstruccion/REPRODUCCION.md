# Reconstruir un circuito para jugar

**Objetivo de entrega**. Desde el aire se reconoce el trazado y su entorno. A bordo se entiende por dónde frenar, girar y salir. Si una corrección solo se aprecia ampliando la ortofoto y no afecta a la conducción, se puede cerrar el tramo.

## 1. Preparación a cargo del supervisor

- Comprueba que el identificador está en `GEOREF_BASE` y que coinciden la ortofoto y la variante del juego. Comprueba el encaje en tres zonas distantes. Si todo se desplaza, corrige el encaje antes de repartir el trabajo.
- Divide la vuelta en sectores con sentido de marcha, intervalos en metros y uniones preferentemente en rectas. Asigna un único responsable a cada JSON. Acuerda los dos bordes y las defensas de las uniones con los vecinos. El supervisor se ocupa del cierre de meta, pitlane, puentes y cambios de nivel.
- Prepara la ortofoto, una referencia a bordo de la misma variante cuando esté disponible y puntos de comprobación de líneas blancas. Reserva algunos puntos para la revisión final. Si falta vídeo se puede revisar la coherencia visual, pero no confirmar alturas, distancias de frenada o visibilidad real.
- Guarda la versión anterior del perfil y las capturas fuera del directorio que regeneran las herramientas. Conserva las ortofotos y los informes fuera de Git. Usa nombres de tramo únicos en el repositorio.

## 2. Encargo para copiar a un modelo pequeño

```text
Usa la skill reconstruir-circuito. Tu único fichero de geometría es data/tramos/{nombre}.json.
Circuito {id}. Intervalo {desde} a {hasta} m. Vecinos {anterior} y {siguiente}.
Referencias {foto, vídeo y tiempos}. Uniones acordadas {bordes y defensas}.
Hitos imprescindibles {por ejemplo, piano interior, escapatoria exterior y acceso a boxes}.
Conserva el eje, el intervalo, las teselas, los controles y los perfiles vecinos.
Primero dibuja los dos bordes. Después pianos, escapatorias grandes y defensas.
Añade solo los accesos y marcas que ayuden a reconocer la zona.
Si una sombra o un acceso oculta el borde, prolonga la tendencia de los dos
lados visibles. No ensanches la pista para incluir una superficie contigua.
Ejecuta la comparación y las capturas. Mira las imágenes. Sigue la tabla de aceptación.
Entrega el JSON, enlaces a las vistas aérea y a bordo, fallos de paso, dudas y estado.
Si la duda afecta a una unión, la georreferencia o un cruce, déjala al supervisor.
```

## 3. Secuencia para un tramo

Ejecuta desde la raíz con las dependencias del proyecto, Python con Pillow y Chrome o Chromium de Playwright. Sustituye los nombres en mayúsculas. Usa la primera orden solo si falta el perfil y la segunda solo si falta la foto.

```sh
npm run circuito:iniciar -- NOMBRE ID DESDE HASTA 19
python scripts/reconstruccion/foto.py NOMBRE
npm run circuito:comparar -- NOMBRE
```

En un tramo vacío, usa el eje impreso para orientarte. Dibuja en píxeles de la foto original según la skill. Una vez definidos los dos bordes y las capas principales ejecuta lo siguiente.

```sh
npm run circuito:comparar -- NOMBRE
npm run circuito:capturar -- NOMBRE
```

Abre `comparativas-locales/NOMBRE/comparar-3d.html`, `informe.json`, `aerea.png`, `frenada.png`, `vertice.png` y `salida.png`. Las cámaras genéricas son aproximadas. Si se pierden el vértice, márcalo para la revisión en movimiento. Al cambiar una capa vuelve a capturarla. No muevas los controles.

## 4. Decisión de aceptación

| Vista | Aceptar cuando | Si falla |
|---|---|---|
| Aérea a escala de juego | Se reconocen curva, anchura, pianos principales y lado de cada escapatoria. No hay saltos, grandes manchas falsas o cortes llamativos. | Corregir primero los bordes. Después las superficies grandes. |
| A bordo en frenada, giro y salida | Se ve la trayectoria, los pianos están en el lado correcto, no hay objetos invasores, parpadeos, suelo flotante ni muros en los accesos. | Corregir la capa que estorba y volver a mirar en movimiento. |
| Uniones | Se atraviesan sin escalón, salto de anchura, muro transversal ni interrupción del piano. | El supervisor revisa ambos tramos juntos. |
| Comprobaciones | Cero fallos de paso, sin ensanchamientos inexplicables y pruebas correctas. | Investigar las alertas. Los rayos a ±1 m solo validan un pasillo estrecho. |

**Estados**. Aceptado si pasa las cuatro filas. Pendiente de integración si solo se ha visto aislado. Bloqueado si falta una decisión compartida. Tras dos intentos sin resolver el mismo defecto, entrega la captura y la posición en metros al supervisor. Las diferencias menores de color, vegetación o contorno se anotan sin bloquear.

## 5. Integración y cierre

El supervisor registra los perfiles en orden de marcha. Recorre la vuelta montada en ambas cámaras, incluidas las uniones, la entrada y salida de boxes y el paso por meta. Compara los hitos con la referencia real. Ejecuta las pruebas del repositorio.

```sh
npm run check
node --import tsx --test tests/reconstruccion.test.ts tests/rettifilo.test.ts tests/editor-circuitos.test.ts tests/geometria-visual.test.ts tests/visuales-json.test.ts
```

**Monza** conserva su registro propio, `npm run circuito:vuelta` y `/monza.html`. Los lotes y guías de [ajuste](AJUSTE.md), [continuidad](CONTINUIDAD.md) y [geometría](GEOMETRIA.md) de Monza requieren referencias locales antes de usarlos en otro trazado.

## 6. Repetir la prueba de Barcelona

Usa como plantilla `data/tramos/vueltas/barcelona.json`. En orden de marcha indica el nombre único, fin acumulado en múltiplos de tres, zoom de tesela, cámara y título. El último fin es tres veces el número de secciones. El motor convierte los extremos en índices. Comprueba el cierre antes de delegar. Para puentes superpuestos la altura común requiere revisión específica.

```powershell
npm run circuito:preparar-vuelta -- barcelona
$plan = Get-Content -Raw -Encoding utf8 data/tramos/vueltas/barcelona.json | ConvertFrom-Json
foreach ($nombre in $plan.PSObject.Properties.Name) { python scripts/reconstruccion/foto.py $nombre }
python -B scripts/reconstruccion/referencias.py barcelona
```

La preparación conserva los perfiles existentes. Reparte tramos contiguos entre agentes. Cada uno edita solo sus perfiles usando foto.png y eje.json en comparativas-locales/NOMBRE. Cada corte contiene posición longitudinal, píxel x e y, vector hacia la derecha en píxeles por metro, semiancho inicial y dos ternas de piano, escapatoria y desplazamiento, primero izquierda y luego derecha. Acuerda defensas en metros laterales y deja libres las incorporaciones. Elimina vértices consecutivos iguales tras recortar polígonos. Congela referencias.json durante la revisión.

```powershell
npm run circuito:anchura -- barcelona
npm run circuito:capturar-vuelta -- barcelona antes
npm run circuito:capturar-vuelta -- barcelona despues
npm run circuito:validar-vuelta -- barcelona --panel
```

Captura con Playwright una vez que todos los perfiles sean válidos. La vista original desactiva la reconstrucción y se conserva en disco. Si cambian las cámaras o el encuadre, archiva antes la carpeta del informe y repite ambas capturas. Revisa `/comparativas-locales/barcelona/index.html` y `/vuelta.html?circuito=barcelona` en Vite. El interruptor de carrera es `?tramos=barcelona`. En cada revisión repite la auditoría de toda la vuelta y recaptura los vecinos visibles. Los controles automáticos usan la misma imagen, incluyen falsos positivos y solo miden la distancia lateral de las líneas.

Opcionalmente ejecuta `python -B scripts/reconstruccion/transferir.py barcelona` con las fotos de entrenamiento de Monza disponibles. Inspecciona la capa antes de generar propuestas con `npm run circuito:geometria -- --circuito=barcelona --preparar`. Archiva una pasada previa de geometria si han cambiado los perfiles. Aplicar requiere revisar antes los polígonos. En Barcelona se descartó la aplicación automática por confusiones entre superficies.

### Registro de intervención

Tres agentes Luna trazaron cuatro perfiles cada uno. El primero cubrió meta hasta Repsol, el segundo Seat hasta la recta posterior y el tercero La Caixa hasta boxes. El supervisor preparó el reparto, la proyección, las herramientas y las cámaras. Devolvió Renault–Repsol y Würth–Campsa por 18 avisos iniciales, pidió revisar viales, grava, defensas y accesos, y devolvió cuatro perfiles centrales por vértices duplicados. Los agentes editaron la geometría. El supervisor ajustó terreno, paleta, parrilla y lectura de los anuncios, comprobó la vuelta y decidió conservar la segmentación como diagnóstico. La comparación a bordo utiliza el motor en ambas tomas. No se verificó contra vídeo real.
