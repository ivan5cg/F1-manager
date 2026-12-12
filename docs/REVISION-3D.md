# Revisión visual de circuitos y paddock

## Qué limita el realismo

El juego ya tiene un eje por circuito, distancias en metros, una escena WebGL y cámaras de retransmisión. El punto débil es la descripción de lo que hay a cada lado del eje. Una curva puede tener la silueta correcta en planta y seguir pareciendo otra si faltan el bombeo, la transición del peralte, el desnivel del arcén o el perfil del muro.

En Spa hay 256 cotas para unos 7 km, una cada 27 m aproximadamente. El motor las interpola y filtra. La rejilla del entorno tiene un paso de unos 56 m. Así se reconoce la subida de Raidillon, pero se pierde detalle en la compresión y el cambio de rasante. Incluso cuando la fuente original es LiDAR, la malla que se carga en el juego tiene mucha menos resolución. El perfil transversal requiere medir por separado los bordes de la calzada.

## Qué se ha cambiado

- La anchura local y la pendiente transversal intervienen en el asfalto, los pianos, los márgenes, las barreras, la posición de las balizas y la orientación del coche. Los tramos con peralte declarado tienen más subdivisiones transversales. En la vista general se sigue ampliando la pista para leer la carrera.
- La distancia disponible para la barrera se estima buscando el círculo tangente al eje que encuentra otro punto del trazado. Se calcula por lado, con una excepción para las dos alturas del puente de Suzuka. El suavizado circular limita los saltos en la unión de meta. En horquillas muy cerradas sigue haciendo falta dibujar las islas de protección por separado.
- Las escapatorias admiten una transición entre asfalto y grava. La grava tiene surcos y variación a distintas escalas. El perfil del piano diferencia plano, estriado y elevado. Las estrías finas se representan con el material. La valla incorpora un remate inclinado.
- Las calles de boxes con polilínea se remuestrean cada 3 m aproximadamente. El coche se proyecta entre puntos, incluso junto a meta. Se han añadido marcas de parada, rodadas y referencias de neumáticos en la zona de trabajo. El edificio y los cajones conservan la distribución modular.
- La cámara de seguimiento toma su posición del tramo que acaba de recorrer el coche. Las torres de TV se acercan a la valla por el lado de pista y acortan el encuadre. En el visor de inspección hay un botón TV y se evita trasladar el coche seleccionado encima de un rival cuando se salta a un punto ocupado.
- El paddock reutiliza geometrías y libreas de carrera para los coches estacionados. Los garajes tienen puertas dobles, cristales, persianas, rejillas, marquesinas, iluminación y equipos de cubierta. Los tres lotes de fachada se comparten entre equipos. El pavimento combina juntas, microrelieve, desgaste y reflejos en mojado.
- Las zonas de Rettifilo, el peralte final de Zandvoort y el acabado de Raidillon se han ajustado visualmente. El 24 % de Madrid se interpreta como una pendiente. Los edificios de respaldo de Spa y de los pabellones tienen fachadas y cubiertas modeladas. Son interpretaciones a partir del escenario disponible. El motor sigue dando preferencia a los modelos específicos cargados desde disco.
- Se han auditado gradas y entradas/salidas de boxes en los 31 circuitos: limpieza de gradas de OSM ajenas o solapadas (`mexico`, `austin`, `melbourne`, `miami`, `suzuka`, `monza`, `mugello`, `imola`, `montreal`, `interlagos`, `yasmarina`, `estambul`), filtro de extracción en `scripts/entorno.py`, gradas declarativas verificadas por circuito en `trackVisuals.ts`, corrección del muro interior del pit-lane sintético y los muros/huecos de las calles OSM, ajuste de `pitEntryLead`/`pitExitExtend`, ceñido del carril invertido en curvas de radio cerrado en Mónaco (`pitLaneOff`), activación del pit-lane real de Singapur, saneo de la polilínea de Fuji, transición continua sin saltos en la animación de entrada/salida de boxes y redimensionado reactivo del visor 3D (`visor3d.ts`).

Estos cambios afectan a la representación y al visor de pruebas. El cálculo de las carreras se mantiene intacto.

## Inventario reproducible

Ejecutar `node --import tsx scripts/auditoria3d.ts` desde la raíz para regenerar la tabla a partir de los JSON y los perfiles visuales. Longitud y desnivel son los del modelo. Rejilla indica la separación redondeada de las muestras del entorno. DTM identifica la marca de suelo desnudo en el fichero. Ancho indica que existe un perfil en los datos. El asterisco identifica una polilínea disponible que el trazado urbano deja sin usar. OSM identifica el eje de OpenStreetMap empleado como base de la calle. La precisión de las entradas, las islas y los edificios requiere contraste con referencias.

En los 31 circuitos hay 31 perfiles de altura, 14 entornos marcados como DTM, 24 perfiles de anchura y 3 circuitos con peraltes definidos. 15 usan el trazado de boxes de OSM y 0 tienen una polilínea de boxes que el modo urbano deja sin usar.

| Circuito | Vuelta (m) | Cotas | Desnivel (m) | Rejilla (m) | DTM | Ancho | Peraltes | Calle de boxes |
|---|---:|---:|---:|---:|:---:|:---:|---:|---|
| melbourne | 5281 | 256 | 5.3 | 50 | — | sí | 0 | generada |
| shanghai | 5445 | 256 | 2.9 | 38 | — | sí | 0 | generada |
| suzuka | 5803 | 256 | 40.3 | 54 | sí | sí | 0 | OSM |
| sepang | 5538 | 256 | 27.6 | 37 | — | sí | 0 | OSM |
| singapur | 4949 | 256 | 9.4 | 43 | — | sí | 0 | OSM |
| bahrein | 5406 | 256 | 21.0 | 38 | — | sí | 0 | OSM |
| lusail | 5425 | 256 | 5.5 | 44 | — | sí | 0 | generada |
| yasmarina | 5285 | 256 | 4.6 | 49 | — | sí | 0 | generada |
| monaco | 3330 | 256 | 41.4 | 33 | sí | sí | 0 | generada |
| barcelona | 4660 | 256 | 29.5 | 37 | sí | — | 0 | generada |
| spielberg | 4316 | 256 | 63.4 | 39 | sí | sí | 0 | OSM |
| silverstone | 5887 | 256 | 12.2 | 49 | — | sí | 0 | OSM |
| spa | 7000 | 256 | 103.8 | 56 | — | sí | 0 | OSM |
| hungaroring | 4377 | 256 | 38.2 | 38 | — | sí | 0 | OSM |
| zandvoort | 4266 | 256 | 8.5 | 33 | sí | — | 2 | generada |
| monza | 5790 | 256 | 11.9 | 59 | sí | sí | 0 | OSM |
| madrid | 5488 | 256 | 24.6 | 51 | sí | sí | 1 | generada |
| baku | 6012 | 256 | 30.6 | 56 | — | sí | 0 | generada |
| miami | 5422 | 256 | 2.9 | 44 | sí | sí | 0 | generada |
| montreal | 4358 | 256 | 5.2 | 53 | sí | sí | 0 | OSM |
| austin | 5508 | 256 | 30.0 | 51 | sí | sí | 0 | OSM |
| mexico | 4297 | 256 | 7.4 | 43 | — | sí | 0 | OSM |
| interlagos | 4305 | 256 | 42.5 | 35 | — | sí | 0 | OSM |
| lasvegas | 6209 | 256 | 16.1 | 54 | sí | sí | 0 | generada |
| jeddah | 6182 | 256 | 11.0 | 71 | — | — | 1 | generada |
| portimao | 4659 | 256 | 29.8 | 37 | — | sí | 0 | generada |
| estambul | 5348 | 256 | 40.4 | 44 | — | — | 0 | generada |
| imola | 4914 | 256 | 30.9 | 52 | sí | — | 0 | generada |
| nurburgring | 5144 | 256 | 54.4 | 45 | — | sí | 0 | OSM |
| mugello | 5249 | 256 | 41.2 | 40 | sí | — | 0 | generada |
| fuji | 4563 | 256 | 37.1 | 40 | sí | — | 0 | OSM |

## Siguiente salto de calidad

1. **Un sector de referencia.** Empezaría por el descenso desde La Source hasta la coronación de Raidillon. Situaría en el mismo sistema métrico el eje, una ortofoto y una nube de puntos con licencia de uso. Marcaría ambos bordes, superficie de rodadura, pianos, drenajes, grava, vallas y desniveles mediante líneas independientes. Guardaría fuente, fecha y error estimado por tramo. Un modelo de terreno filtrado puede borrar puentes y muros.
2. **Una prueba de boxes.** En Monza, contrastaría la entrada, los cajones, el muro y la salida con planos y vídeo. Modelaría en Blender un módulo medido de garaje, el puesto de cronometraje y los extremos del edificio. Para una parada convincente faltan animaciones articuladas de manos, pistolas de rueda, gatos y neumáticos, sincronizadas con los eventos de carrera.
3. **Comparación de cámaras.** Repetiría cinco planos fijos y una pasada móvil con el mismo punto de vista y focal que las referencias. Comprobaría silueta, crestas, oclusiones, huella de las ruedas y tangencias del vallado antes de multiplicar el trabajo por el calendario. Añadiría posiciones de TV específicas por sector una vez medidos los obstáculos.
4. **Distribución en la PWA.** Mantendría una malla ligera de toda la vuelta para el mapa y cargaría sectores de alta resolución alrededor de la cámara, con precarga del siguiente plano. Usaría mallas GLB comprimidas, materiales KTX2, niveles de detalle e iluminación indirecta precalculada para los elementos fijos. Mediría tiempos de fotograma, memoria y cambios de plano en el dispositivo real antes de fijar el presupuesto. La rasterización por software sirve para inspeccionar imágenes, no para predecir los FPS de ese equipo.
5. **Opción para PC.** Si el objetivo es iluminación dinámica avanzada, vegetación muy densa y primeros planos de personas en un PC con GPU dedicada, probaría un visor de escritorio en Unreal Engine 5 con Nanite para edificios y terreno, Lumen para la iluminación y cámaras de retransmisión. Usaría el mismo sector y compararía coste y calidad. El gestor seguiría en TypeScript. Un proceso local entregaría instantáneas de carrera y eventos con marca temporal al visor, que interpolaría los movimientos entre muestras. La primera integración sería una repetición grabada para comprobar la sincronización. Una envoltura de escritorio por sí sola conserva el renderizador web.

## Recorrido de verificación

Con `npm run dev`, abrir estas rutas en el servidor local. Los valores de cámara y distancia pertenecen al visor de inspección.

| Plano | Ruta |
|---|---|
| Monza, primera variante | `/?circuito3d=prueba&circuito=monza&cam=heli&s=920&hora=dia&q=1` |
| Monza, parada | `/?circuito3d=prueba&circuito=monza&cam=boxes&pit=parada&hora=dia&q=2` |
| Spa, descenso | `/?circuito3d=prueba&circuito=spa&cam=seguir&s=840&hora=dia&q=2` |
| Zandvoort, Hugenholtz | `/?circuito3d=prueba&circuito=zandvoort&cam=tele&s=885&hora=dia&q=2&pausa=1` |
| Paddock, día | `/?paddock=prueba&modo=primera&q=2` |
| Paddock, lluvia | `/?paddock=prueba&modo=primera&lluvia=0.8&hora=noche&q=3` |

La prueba automática comprueba los límites de espacio en todos los trazados y varios casos de geometría. La inspección visual se ha concentrado en estos planos. Queda por hacer la comparación contra material real y una vuelta visual completa por circuito.
