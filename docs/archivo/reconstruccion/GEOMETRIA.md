# De las clases semánticas a la geometría de Monza

Se necesita el entorno de reconstrucción con Playwright, Pillow, NumPy, SciPy, contourpy, Shapely y scikit-learn. Las ortofotos y capturas locales no se publican en Git.

El punto de partida es la vuelta revisada por `circuito:semantica`, sus mapas de clases en `comparativas-locales/semantica/<tramo>/clases.png` y los controles en `medidas.json`. Cada mapa conserva los índices de paleta y está en la cuadrícula del zoom 18. El perfil puede estar en zoom 18 o 19. El experimento guarda los perfiles y las capturas iniciales en `comparativas-locales/geometria/<tramo>/`.

1. Con capturas actualizadas mediante `npm run circuito:vuelta`, ejecuta `npm run circuito:geometria -- --preparar`. Se guardan los originales, se exporta la calzada triangulada y se generan propuestas locales sin alterar el juego.
2. Comprueba los perfiles `resultado.json`, las áreas en `areas.json` y el resumen global en `resumen.json`. Para probar otro ajuste sobre la misma base ejecuta `python -B scripts/reconstruccion/geometria.py`.
3. Ejecuta `npm run circuito:geometria -- --aplicar`. La actualización solo se admite si los perfiles del juego siguen coincidiendo con el punto de partida. Para aplicar otra propuesta sobre el último resultado usa `--aplicar --revisar`. Para empezar otro experimento, archiva la carpeta de la pasada anterior.
4. Regenera con `npm run circuito:vuelta` y después `npm run circuito:geometria -- --panel`. Abre `comparativas-locales/geometria/index.html`. El selector de zonas permite recorrer hasta doce de las piezas mayores por tramo. El botón Resaltar muestra todos los polígonos añadidos por el tramo actual.

El ajuste trabaja sobre una planta común. Resta las superficies ocupadas, los muros y la calzada. Limita la extensión lateral de los viales a 1,05 m salvo costuras y escapatorias. Las franjas de tierra y pavimento requieren evidencia de textura y luminosidad. Los cortes de viales son restricciones de ajuste. Los 348 controles de materiales ya se utilizaron en la fase de segmentación. Ninguno de los dos resultados constituye una prueba independiente.

Los huecos se estiman con un cierre de radio 1,35 m. Se excluyen obstáculos y componentes de hasta 0,5 m². El informe mide la superficie de esos mismos huecos cubierta por las nuevas mallas. Esta medida también incluye entrantes y esquinas cóncavas. No todos los espacios estrechos tienen que rellenarse. Revisa las fotos junto a los pasos elevados, árboles y accesos antes de adoptar cambios adicionales.
