# Inmersión a bordo

Rama `mejora/inmersion-onboard`, sobre el resultado de la PR 410. Mantener intactas la simulación y las partidas.

## Registro para continuar

Primera revisión en src/ui/map3d.ts y src/ui/car3d.ts. Ambas cámaras ya comparten inercia, vibración y volante. Pendientes de implementación y verificación los cinco puntos siguientes.

1. Cabeza durante frenadas, aceleración y curvas.
2. Vibración por superficie, velocidad y suspensión.
3. Volante, dirección, manos y guantes.
4. Perspectiva y sensación periférica de velocidad.
5. Coste de dibujo a bordo en móvil.

Retomar con git status, revisar los cambios y ejecutar las comprobaciones del repositorio.

## Primer avance

Implementados los filtros de cuello, la vibración por distancia, la corrección de hombros, el campo de visión progresivo, el desenfoque de dos muestras y el alcance de detalle de cabina. Revisar la compilación WebGL en ambas cámaras y probar los filtros antes de dar por cerrada la revisión.

## Punto de control tras las primeras capturas

Pasaron los cuatro casos de tests/abordo.test.ts y el control de tipos. Lanzada la suite completa con npm test. Las capturas iniciales de Chromium a 640 × 360 mostraron la T-Cam de Monza en calidad 0 y la vista de piloto de Spa en calidad 2. En la segunda, el propio casco oculta parte del volante. Falta validar el desplazamiento del punto de vista y ejecutar la compilación.

La geometría generada por steerGeometry() pasó de 8.212 a 6.612 triángulos por instancia, contando los vértices de las geometrías sin índices y dividiendo entre tres. La reducción del 19,5 % se refiere solo a esa pieza.
