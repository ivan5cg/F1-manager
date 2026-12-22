# Auditoría del entorno a escala de conducción

Usa Vite y Playwright con Chrome o Chromium. Las pasadas predeterminadas cubren Barcelona y Monza. Se pueden añadir identificadores de circuitos preparados con el manifiesto de vuelta. El visor de Monza tiene registro propio.

```powershell
npm run circuito:entorno -- prueba
npm run circuito:entorno -- antes barcelona monza
# Cambiar la geometría o las reglas de colocación y revisar la escena.
npm run circuito:entorno -- despues barcelona monza
npm run circuito:entorno -- despues --panel
node --test tests/entorno-circuitos.test.mjs
```

La primera orden solo escribe prueba.json. Antes de empezar otra serie archiva la carpeta local comparativas-locales/entorno. La fase antes protege la referencia existente. La fase despues repite las cámaras y genera index.html, y el indicador --panel permite recomponer el informe sin renderizar. No cambies el origen, el sentido de marcha ni la escala entre pasadas. Se requieren las mismas opciones gráficas y activos. Compara los inventarios de triángulos, las capturas y ambos JSON, incluidos los avisos nuevos sin vista anterior.

## Qué mide

La herramienta lee en desarrollo las capas locales dibujadas por el motor. Proyecta los triángulos de pista, pianos, grava, tierra y pavimentos sobre una rejilla de 50 cm. Los pavimentos agrupan escapatorias, viales, pintura y superficies adicionales. Aplica la matriz de cada instancia, la jerarquía de la escena y el desplazamiento de los vértices del decorado a anchura real. Comprueba los anclajes de los árboles, las defensas y las mallas estáticas del decorado y del kit de pista. Para inspeccionar los postes nocturnos los hace visibles de día en esas capturas.

Se muestrean los triángulos con paso objetivo de 85 cm y hasta 80 subdivisiones por lado. Se consideran puntos entre 4 m por debajo del suelo y 2,6 m por encima para incluir los cimientos y dejar pasar tableros elevados. Para limitar falsos positivos se pide que haya superficie en cuatro direcciones a 50 cm del punto, o a 1,5 m para defensas. Las coincidencias se agrupan por tipo en radios de 10 m. Un cartel y su soporte cercano se cuentan juntos. Las vistas de defensas se agrupan cada 36 m aproximadamente.

La comparación es espacial. Un bloque de gradas puede activar varias zonas. Un aviso que desaparece indica que ya no hay contacto detectado cerca, sin garantizar que la pieza siga visible. Inspecciona la tabla y los informes completos. Revisa manualmente huecos, retornos y vallas que dividan una escapatoria. Conserva accesos legítimos y bloques de desvío de las chicanes. Contrasta los cambios de geometría con la ortofoto y revisa las uniones contiguas.

## Límites

El análisis cubre la escena estática generada con la configuración del visor. Quedan fuera tráfico, incidentes, personas móviles, helicóptero, copas y ramas, efectos y variantes gráficas sin cargar. Las vallas y anuncios montados sobre las defensas se comprueban por su base. La rejilla no separa niveles de puentes superpuestos. Los solapes pequeños pueden pasar inadvertidos. No comprueba colisiones mutuas entre decorados, visibilidad exacta, homologación o posición histórica de los objetos. Las correcciones de colocación lateral actúan en las zonas reconstruidas. Si falla la búsqueda de hueco, algunos objetos se omiten y otros mantienen la posición original. Repite la medición tras cada cambio.
 
## Defensas que atraviesan escapatorias

El cálculo geométrico utiliza Python con NumPy, SciPy y Shapely 2. El comparador necesita además las fotos locales de los tramos. La serie se guarda en comparativas-locales/barreras y no sobrescribe la auditoría general. Para repetir el experimento archiva antes la serie completa. Usar los mismos identificadores en todas las órdenes.

```powershell
npm run circuito:entorno -- antes --barreras barcelona monza
npm run circuito:barreras -- barcelona monza
npm run circuito:barreras -- --aplicar barcelona monza
npm run circuito:entorno -- despues --barreras barcelona monza
npm run circuito:barreras -- barcelona monza
python -B tests/barreras_test.py
```

La primera pasada geométrica es de diagnóstico. Lee informe.json para identificar propuestas vigentes y revisa sus perfiles en la carpeta del circuito. La aplicación recalcula y comprueba el paso antes de escribir en data/tramos. Guarda los perfiles originales en base y congela la medición inicial en aplicado.json. La última pasada geométrica mide de nuevo los JSON aplicados. El panel se abre en /comparativas-locales/barreras/index.html. Para recomponerlo sin recapturar usa la orden de después con --panel.

El detector proyecta todas las defensas en metros y reproduce el redondeo del motor. Mide cuánto penetra su línea central en la unión de grava, asfalto de escape, verde y base de pintura, con bandas interiores de 1,25 y 3 m. Incluye la grava y pintura semánticas. Separa viales y bloques de desvío. Una defensa paralela al asfalto sin continuidad de la superficie cinco metros hacia el eje se reserva para revisión. El retorno transversal solo se recorta si hay un extremo vecino al que conectar. Los demás candidatos se desplazan hacia fuera con pendiente limitada, conservando las uniones y frenando antes de los viales. Se descartan nuevas intersecciones con pista, defensas o viales libres y propuestas que no reduzcan la longitud interior al menos un 65 %. Para perfiles con extremos automáticos no se aplican cambios.

Los 1,25 m son un criterio geométrico de revisión. Una base de pintura que se extiende tras una defensa puede generar avisos reales de solape sin que el muro esté mal ubicado. Los contactos del motor y los metros interiores son mediciones distintas. Compara los dos JSON de render, comprueba los avisos nuevos y mira la ortofoto. Los bloques de desvío pertenecen a la auditoría del motor, no a las líneas editables. El detector no certifica la posición histórica de la valla.
