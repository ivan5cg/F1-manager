# Revisión del motor 3D de carrera

## Qué cambia en pista

La carrocería ya se inclinaba en curva y al frenar. La matriz del chasis arrastraba también los centros de las ruedas. Ahora el desplazamiento de cada buje compensa el cabeceo y el balanceo sin anular el peralte, los pinchazos ni los gatos de boxes. Cuando el coche pisa un piano se toma una muestra por eje y se eleva la rueda del lado correspondiente. El chasis absorbe parte de esa diferencia. La vibración y el audio a bordo usan el mismo contacto.

Es una aproximación visual basada en la sección del piano y en el ancho de la pista. Los pianos de mallas independientes que carecen de perfil en el trazado requieren una medición específica. En la vista general se desvanece el efecto al agrandar los coches. La asistencia de movimiento reducido elimina la respuesta adicional de la carrocería.

En un bloqueo, la rueda que se detiene coincide con el humo y la marca. Las dos delanteras tienen ángulos independientes y las traseras comparten uno. La repetición conserva aceleración, balanceo, curvatura y los tres ángulos. Con 22 coches, 20 muestras por segundo y 30 segundos, los seis números adicionales ocupan unos 619 KiB si se cuentan a ocho bytes por número, sin la sobrecarga de JavaScript.

## Realización y coste

La TV automática ya elegía batallas por diferencias inferiores a cuatro décimas. Ahora conserva quién es el rival, apunta entre ambos y adapta la apertura a la separación y a la proporción de la pantalla. Entre 24 y 40 metros pierde gradualmente el interés por el segundo coche. La apertura responde más rápido que el cierre. En curvas con edificios todavía puede haber oclusiones.

En calidad alta el motor reutiliza una lista de hasta cinco monoplazas detallados, cuatro a bordo. La cámara y el rival tienen prioridad. El resto de plazas se asigna por distancia. Se evita crear un mapa y ordenar objetos nuevos en cada fotograma. La animación usa las mismas mallas y llamadas de dibujo. El coste real del encuadre depende de cuántos sectores entren en pantalla.

## Qué medir a continuación

- **Circuitos.** El inventario de los 31 trazados encuentra altura en todos, anchura variable en 25 y peraltes declarados en 8. Antes de añadir oscilaciones artificiales conviene revisar las curvas sin datos transversales. El control de geometría comprueba invasiones de calzada, muros y accesos a boxes.
- **Lluvia y noche.** La calidad 2 activa reflejos de focos y pilotos traseros sobre mojado. Comparar Spa y Mónaco en seco y lluvia con la misma carrera, cámara y móvil. Registrar el percentil 95 del tiempo entre fotogramas y las pausas de más de 100 ms.
- **Sombras y posprocesado.** En calidad 3 suben las sombras de 2048 a 4096 y se habilitan oclusión ambiental y profundidad de campo. Aislar el coste de cada efecto con la prueba de efectos de banco.html antes de modificar los ajustes por defecto.
- **Sesiones largas.** Alternar dos circuitos con la prueba de cambios de banco.html y revisar la memoria de GPU tras cada vuelta al primero. La caché conserva recursos compartidos. Una subida sostenida después del calentamiento justificaría estudiar su liberación.
- **Descarga inicial del mapa.** La compilación de producción genera 551,97 kB de JavaScript para map3d, unos 201 kB con gzip. Vite avisa al superar 500 kB minificados. El módulo ya se carga al abrir el 3D. Conviene medir por separado transferencia, evaluación y primera compilación de shaders antes de dividirlo.

## Comprobaciones de esta revisión

El control de geometría del juego normal completó los 31 circuitos sin incidencias. En Spa se ejecutó el banco 3D de carrera en Chromium con una vista vertical de 240 × 400 y TV automática. Se recorrieron las vistas de a bordo, televisión, seguimiento, piloto y circuito en calidad 0 y 2. En la prueba corta de calidad 2 se dibujaron tres fotogramas por vista. La TV detectó una batalla y mantuvo al rival como objetivo secundario en los tres fotogramas, con tres coches de alto detalle. El ángulo llegó al límite de 70° en vertical. Conviene revisar en un teléfono el paso por delante de la torre cuando los coches se separan.

La prueba comprueba la ejecución y los valores de la cámara y las ruedas. El renderizado por software del entorno y la duración de la muestra impiden extrapolar FPS o fluidez a un móvil.
