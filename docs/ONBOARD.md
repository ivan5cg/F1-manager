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
