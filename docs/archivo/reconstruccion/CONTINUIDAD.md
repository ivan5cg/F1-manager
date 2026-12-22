# Superficies y accesos de Monza

Se necesita el entorno habitual de reconstrucción con Playwright, Python, NumPy, Pillow, SciPy, contourpy y Shapely. El directorio local de cada tramo debe contener la ortofoto georreferenciada `foto.png` y la captura `mosaico.png` correspondiente al perfil inicial. Para repetir el experimento original se necesitan los perfiles y las capturas guardados en `comparativas-locales/continuidad/<tramo>/`.

1. Ejecuta `npm run circuito:vuelta` para capturar los perfiles de partida. Para empezar otro experimento, archiva la carpeta local de continuidad anterior y conserva las ortofotos.
2. Usa `npm run circuito:continuidad -- --preparar --medir` para guardar la referencia y generar propuestas sin cambiar los perfiles del juego. Comprueba los resultados en `medidas.json` y los accesos en `enlaces.json`.
3. Usa `npm run circuito:continuidad -- --aplicar` para validar y copiar las propuestas. Si ya se aplicó una pasada y quieres recalcular desde las mismas referencias, usa `--preparar --revisar --aplicar`. La revisión exige que los perfiles activos coincidan con los últimos resultados o con la base.
4. Ejecuta `npm run circuito:vuelta` y luego `npm run circuito:continuidad -- --panel`. Abre `comparativas-locales/continuidad/index.html`. La prueba `node scripts/reconstruccion/probar-medicion.mjs` comprueba el tratamiento de los bordes del ráster.

## Cómo anotar

En `guias-continuidad.json` cada tramo se dibuja sobre la foto ajustada a 610 × 520 sin deformar y sin añadir márgenes, con origen arriba a la izquierda. Cada entrada de `vias` contiene el ancho nominal en metros y una polilínea en píxeles. Las listas `pruebas` y `evitar` contienen pares de extremos [x, y, u, v] que respectivamente deben estar conectados y separados. Para un paso elevado deja la discontinuidad en las guías y registra la separación. La reconstrucción trabaja en planta y no deduce alturas.

Los accesos son semiautomáticos. El ajuste busca bordes sobre cortes normales, combina guías previas y nuevas y cierra huecos de hasta tres metros entre componentes si la franja no toca defensas ni calzada. Los 56 cortes de la evaluación anterior se mantienen en `guias-monza.json`. La prueba de enlaces usa los polígonos de viales de toda la vuelta. Los cortes miden el pavimento de cada tramo incluyendo escapatorias. Las métricas por color son aproximaciones sensibles a las sombras y se calculan sobre la misma zona en ambas versiones. No son una validación independiente de la ortofoto usada para ajustar.
