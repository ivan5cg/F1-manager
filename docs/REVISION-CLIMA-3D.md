# Estado del 3D y próximas pruebas

## Trabajo integrado por etapas

- [Personajes y boxes, PR 407](https://github.com/ivan5cg/F1-manager/pull/407). Marcha, gestos y giros de cabeza más suaves. Las manos acompañan la conversación y el trabajo. Durante las paradas se coordinan mecánicos, ruedas, pistola y semáforo.
- [Coches y cámaras, PR 409](https://github.com/ivan5cg/F1-manager/pull/409). Apoyo de las ruedas, repeticiones y encuadre de duelos. Véase [la revisión de coches y cámaras](REVISION-COCHES-CAMARAS.md).
- Clima y rendimiento, cambio `8d171ee`. Se mantiene la simulación deportiva. Los ajustes descritos a continuación afectan a la representación de la carrera.

## Clima, iluminación y rendimiento

- El motor descarta coches fuera de plano y comprueba por separado la visibilidad de sus estelas. Ajusta las partículas por distancia y calidad. El caudal depende del agua bajo el coche, el compuesto y la velocidad.
- El asfalto comparte una textura de agua por sectores que se actualiza al cambiar sus valores. Distingue las rodadas, el exterior de la trazada y las zonas de acumulación.
- La cámara y los coches responden a la lluvia local. La carrocería se moja en segundos y tarda más en secarse. Se ajustó también el material del garaje para mantener el acabado mate.
- Los reflejos seleccionan hasta 16 focos y 6 luces traseras cercanas. Las nubes modulan la luz sobre la pista y los edificios.
- En Singapur se retrasó 14 m la cámara de TV situada en torno al metro 3497 para que un cartel deje de tapar la carrera. Es una corrección local.

La lógica está en `src/ui/map3d.ts`, `src/ui/map3d/climaVisual.ts`, `src/ui/map3d/shaders.ts`, `src/ui/car3d.ts` y `src/paddock/garajes3d.ts`.

## Verificación

Pasaron `npm run check`, `npm run build` y las 86 pruebas de `npm test`, incluidas las de `tests/clima-visual.test.ts`. Vite avisó de paquetes minificados de más de 500 kB. La suite ya estaba en marcha cuando se ajustó la cámara. Se repitieron la comprobación de tipos y la compilación, y se verificó la posición corregida en Chromium.

Se probaron las vistas a bordo, TV y circuito en el banco 3D. Muestras de TV a 480 × 270 con 22 participantes y condiciones forzadas para la prueba.

| Escenario | Calidad | Coches dibujados | Partículas de agua |
| --- | ---: | ---: | ---: |
| Spa de día con lluvia | 1 | 4 | 56 |
| Singapur de noche con lluvia, cámara corregida | 2 | 9 | 128 |
| Monza de día en seco | 0 | 2 | 0 |

Son muestras breves con renderizado por software. Las diferencias de plano y calidad impiden comparar rendimiento entre circuitos o deducir FPS en móvil.

## Pendientes por prioridad

1. **Medir en teléfonos físicos.** Comparar la versión anterior y la actual en el mismo Android y en un iPhone con la misma carrera, cámara y calidad. Registrar FPS, percentil 95 del tiempo entre fotogramas y pausas superiores a 100 ms. Repetir tras 15 minutos para detectar pérdida de rendimiento por temperatura.
2. **Revisar cámaras en los 31 circuitos.** Recorrer una vuelta en vertical y horizontal, registrar carteles, puentes o muros que oculten el objetivo y comprobar adelantamientos junto a cada torre. Evaluar un cambio automático de plano si se repite el problema.
3. **Probar transiciones largas.** Seguir un coche al entrar y salir de un chaparrón, pasar de la trazada seca al exterior y entrar en boxes. Revisar continuidad de gotas, estela, reflejos y secado, también durante repeticiones.
4. **Medir memoria y carga inicial.** Alternar circuitos en banco.html hasta estabilizar la caché. Separar descarga, compilación de sombreadores y primer fotograma. Medir el coste de sombras y posprocesado antes de cambiar los niveles de calidad.
5. **Revisar animaciones de cerca.** Grabar paradas consecutivas y conversaciones a cámara lenta para detectar pies que resbalen, manos separadas de herramientas y movimientos repetidos entre mecánicos.

## Integración de la PR 410

Al incorporar la [PR 408](https://github.com/ivan5cg/F1-manager/pull/408), se conservaron la velocidad y el estado en pista de la repetición para las estelas y las luces. La lluvia se calcula en la posición del coche. Tras resolver el conflicto pasaron de nuevo los tipos, la compilación y cuatro archivos de pruebas (repetición, clima visual, trazada 3D y contacto con el terreno). Las 86 pruebas completas corresponden a la rama previa a esta integración.
