# Referencias para los circuitos urbanos

Medido el 23-12-2026. La foto actual de Esri enseña la calle abierta al tráfico, sin muros ni pianos. El archivo histórico de Esri (World Imagery Wayback) guarda unas 200 versiones desde 2014, y algunas pillan el circuito montado.

Dirección de las teselas, con el número de versión de la tabla:

`https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/VERSION/{z}/{y}/{x}`

Llegan al zoom 19; Mónaco 2016 y Melbourne 2022 no tienen zoom 20.

| Circuito | Versión | Fecha de la toma | Qué enseña |
|---|---|---|---|
| Mónaco (hecho) | `4222` (25-10-2016) | Fin de semana de gran premio, **2014 o anterior** | **Todo montado**: pianos, gradas llenas, pasarelas y boxes. La calle entre Tabac y la Piscina cambió después: ver `RECONSTRUCCION-MONACO.md` |
| Melbourne (hecho) | `17825` (10-08-2022) | 03-03-2022, 0,46 m | Trazado nuevo, un mes antes de la carrera: pianos, gradas y muros en la recta y varias curvas. En la orilla del lago, sin muros |
| Bakú (hecho) | `17632` (10-08-2023) | 21-03-2023, 0,5 m | Boxes montados y muros en la recta y el paseo marítimo. En el centro, sombras muy negras |
| Bakú, principal | `7110` (02-11-2022) | 20-04-2022, 0,31 m | Boxes montados y más detalle que las otras dos. El archivo guarda trece tomas distintas de Bakú |
| Bakú, contraste | `10321` (16-03-2022) | 16-05-2021, 0,5 m | Boxes montados y calles del centro bien iluminadas, sin muros |
| Singapur | `57965` (23-02-2023) | 06-08-2022, 0,5 m | Boxes, y muros provisionales en parte de la vuelta. Es **anterior al trazado de 2023**: no vale para el último sector |
| Singapur, actual | la de siempre | 07-05-2025, 0,5 m | Trazado vigente, sin montar |
| Las Vegas | la de siempre | 12-09-2025, 0,34 m | Edificio de boxes, primera curva con pianos y muros, y pasarela. El resto es calle abierta |

## Qué falta
- **Las Vegas y Singapur**: no hay ninguna toma con la vuelta entera montada. Los muros de la parte de calle habrá que estimarlos y decirlo en su documento.
- **Mira si hay una foto aérea oficial**, aunque no esté montada: da la posición sin la inclinación del satélite. En Mónaco sirvió la del IGN francés.
- Solo se han comparado versiones en un punto de cada circuito (la zona de salida). Una versión que solo cambie en otra parte de la vuelta no saldría en esta lista.
- Las fotos son de satélite tomadas en ángulo: con edificios altos, la calle se desplaza y queda en sombra. Hay que comprobar el encaje en cada una.

## Por dónde empezar
Mónaco, Melbourne y Bakú están hechos. Quedan Las Vegas y Singapur. Madrid va aparte, en `REFERENCIAS-MADRID.md`.
