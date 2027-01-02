# Muro de Boxes en HD · Xiaomi 15T Pro

**Estado** — Fase 1 hecha y medida en Mónaco (60 FPS, p99 de 16,7 ms, 437 MB de GPU). Piloto de la fase 3 terminado y medido (25-12-2026): Mónaco HD a 57 FPS y Spa HD con lluvia a 56. No necesita descargas: todo se genera con lo que el juego ya tiene, así que la fase 2 queda en espera. Decidido con Iván: se prueba en la web publicada, HD saldrá en Ajustes como experimental y apagado, 60 FPS van antes que el detalle, y el arte puede ser propio, CC0 o CC BY.

**Objetivo** — Que una cámara de TV muestre un Gran Premio habitado y que desde el aire se reconozca el lugar incluso sin coches. Seguir con la PWA y Three.js. Priorizar el uso personal en el 15T Pro sin forzar descargas ni ajustes más caros a los demás jugadores.

## Presupuesto y punto de partida

En `b7271e8`, los 421 archivos de `public/assets` suman 26 192 687 bytes (25,0 MiB). La compilación local de Vite suma 41 415 665 bytes (39,5 MiB, 549 archivos). Incluye variantes y lotes. La transferencia al primer arranque se medirá aparte con la caché vacía. No se encontró un límite global de 25 MiB. Se conservan los presupuestos por pieza de `tests/recursos.test.ts`.

El [Xiaomi 15T Pro](https://www.mi.com/es/product/xiaomi-15t-pro/specs/) tiene Dimensity 9400+, GPU Immortalis-G925 MC12, 12 GB de RAM y pantalla de 2772 × 1280 hasta 144 Hz. La memoria disponible para la pestaña es variable. Mantener nítida la interfaz y ajustar por separado los píxeles del mundo 3D. Buscar 60 FPS sostenidos y ofrecer 30 estables para sesiones largas.

| Etapa | Presupuesto propuesto | Qué permite |
|---|---:|---|
| Arranque normal | 0 bytes de arte HD nuevo obligatorio | Mantener la experiencia actual sin elegir HD |
| Piloto opcional | Hasta 40 MiB adicionales en total | 20 compartidos, 10 para Spa y 10 para Mónaco |
| Primera colección | Hasta 150 MiB adicionales acumulados | Cinco entornos, público, materiales y boxes |
| Catálogo completo | Hasta 400 MiB publicados en total | Incluye base, duplicados, variantes y los 31 circuitos |

Son techos de revisión. No hace falta agotarlos. Medir por separado el tamaño publicado, los bytes transferidos, la caché y los recursos residentes en cada escena. En cada compilación listar tamaño total, grupos y diez mayores aumentos. [GitHub Pages](https://docs.github.com/es/pages/getting-started-with-github-pages/github-pages-limits) limita el sitio a 1 GB y tiene un límite flexible de 100 GB de tráfico al mes. Revisar tráfico y duración de despliegue antes de ampliar el catálogo.

## 1. Medir y recuperar margen de dibujo

- [x] Añadir un diagnóstico local exportable a JSON. Guardar versión, circuito, semilla, cámara, clima, calidad solicitada y efectiva, resolución interna, tiempo hasta que la cámara responde al primer gesto, mediana y percentiles 95 y 99 de los intervalos entre fotogramas, pausas mayores de 100 ms y pérdidas de contexto. Sin telemetría externa.
- [x] Acumular triángulos y llamadas de todas las pasadas con `renderer.info`. Estimar memoria de texturas por formato final, niveles de detalle y dimensiones, más buffers de geometría, sombras y superficies de posprocesado. Anotar los picos mientras se cambia de circuito. El peso de un WebP en disco no predice su coste en GPU.
- [ ] Comparar los cuatro niveles existentes de `src/ui/map3d.ts`. En calidad 3 aislar el coste de sombras de 4096 frente a 2048, oclusión ambiental y desenfoque. Reutilizar la escala dinámica actual. Medir antes de cambiar sus umbrales. La prueba está lista («Qué cuesta cada efecto»); falta pasarla en el teléfono. En pantallas táctiles la calidad 3 ya usaba sombras de 2048, no de 4096.
- [x] Agrupar decorado repetido por sector y material. Descartar sectores fuera de cámara, usar instancias cerca, siluetas a media distancia y fondos agrupados lejos. Cambiar según tamaño en pantalla con márgenes distintos de entrada y salida para evitar saltos. Liberar recursos sin referencias al cambiar de GP.

**Entrega** — Comparativa de la misma escena antes y después de optimizar, todavía sin arte nuevo. Reservar el margen medido para el piloto. Si el coste está en píxeles, priorizar sombras y resolución. Si está en geometría, priorizar sectores y niveles de detalle.

**Medido en el ordenador** (25-12-2026, calidad 2, pantalla de móvil, `scripts/banco-3d.mjs`; triángulos de todas las pasadas). El dibujo es el mismo salvo píxeles sueltos en la vista general.

| Cámara | Mónaco antes | Mónaco ahora | Spa con lluvia antes | Spa con lluvia ahora |
|---|---:|---:|---:|---:|
| A bordo | 1942 k | 782 k | 1336 k | 816 k |
| Tele | 1838 k | 670 k | 948 k | 717 k |
| Seguir | 1804 k | 641 k | 826 k | 646 k |
| Piloto | 1862 k | 650 k | 1239 k | 787 k |
| Circuito | 2146 k | 962 k | 2728 k | 1696 k |

Memoria de GPU estimada: 446 MB en Spa y 358 MB en Mónaco, de ellos 212 de sombras y efectos y 50 del lienzo. No crece tras cinco cambios de circuito. La geometría de Spa ocupa 157 MB: es lo primero que recortar si falta memoria para HD.

## 2. Descargar HD solo cuando se elija

- [ ] Ampliar `scripts/pesados.ts`, `scripts/paquetes3d.ts` y `src/ui/precarga3d.ts` con grupos HD compartidos, por entorno y por GP. Reutilizar el hash de contenido. Descargar un único nivel por recurso y evitar pedir a la vez el lote y sus originales. GLB con Draco, texturas KTX2 o WebP, licencia de cada recurso externo en el repositorio.
- [ ] En ajustes mostrar tamaño pendiente y espacio estimado. Permitir instalar, pausar entre archivos, reanudar, verificar y quitar HD por GP. Conservar la elección al actualizar. Evitar descargas en segundo plano durante la carrera.
- [ ] En `public/sw.js` separar los paquetes elegidos de la caché automática actual de seis circuitos o 200 MiB. Contabilizar también recursos comunes HD. Mantener el GP activo y los paquetes fijados, retirar versiones antiguas tras validar las nuevas y respetar los recursos compartidos. Si falta espacio, conservar el modo base y ofrecer liberar paquetes. Nunca borrar partidas al retirar gráficos.
- [ ] Probar descarga interrumpida, actualización parcial, almacenamiento sin persistencia, caché vacía y arranque en modo avión. Reutilizar las comprobaciones de `src/ui/store.ts`. Marcar un GP disponible sin conexión solo tras verificar todas sus dependencias locales.

## 3. Construir dos escenas piloto

| Escena | Qué debe cambiar a simple vista | Cómo hacerlo |
|---|---|---|
| Spa desde el aire y a ras de pista | Bosque continuo hasta el horizonte, lindes irregulares y actividad alrededor de las gradas | Masas de árboles lejanas, copas y sotobosque por grupos, caminos y autocaravanas solo en terreno libre. Comparar seco y lluvia |
| Mónaco desde TV y el puerto | Edificios con profundidad, calles con destino y gradas reconocibles como personas | Conservar volúmenes y posiciones. Añadir relieve aparente en balcones y ventanas, toldos, azoteas, bajos comerciales y sombras de apoyo. Trazar recorridos decorativos entre espacios libres, recortados por costa y pendientes |
| Recta de ambos circuitos | Escala humana y actividad visible incluso con la pista vacía | Siluetas de espectadores cercanos, grupos animados a media distancia, filas texturizadas al fondo, fotógrafos, mecánicos y carros en zonas seguras |

**Protección de los circuitos** — Generar el decorado en una capa visual desconectable con semilla propia. Leer sin modificar las huellas existentes. Excluir pista, pianos, vallas, escapatorias, pit lane, accesos, agua y edificios, con margen para el tamaño completo de cada objeto. Ante incertidumbre omitirlo. No desplazar piezas, cambiar cotas, editar datos ni consumir aleatoriedad de la simulación. Revisar visibilidad a bordo y desde TV.

**Entrega** — Interruptor base/HD, vídeo corto en movimiento y comparador deslizante. Misma versión de simulación, semilla 42, instante, cámara, hora, clima y resolución. Archivar las métricas junto a cada pareja. Conservar solo los cambios visibles en el teléfono que superen la prueba de rendimiento.

**Medido en el ordenador** (25-12-2026, calidad 2, pantalla de móvil, `scripts/banco-3d.mjs hd:spa hd:monaco`). Triángulos por fotograma, normal → HD:

| Cámara | Spa | Mónaco |
|---|---:|---:|
| A bordo | 870 k → 879 k | 793 k → 835 k |
| Tele | 777 k → 873 k | 765 k → 880 k |
| Seguir | 601 k → 680 k | 806 k → 912 k |
| Piloto | 807 k → 926 k | 678 k → 740 k |
| Circuito | 1697 k → 1671 k | 967 k → 972 k |

**Medido en el Xiaomi 15T Pro** (25-12-2026, calidad 2, 1002 × 2010, `banco.html` de la PR 373; las medidas hechas con la 372 no valen):

| FPS | Normal | HD |
|---|---:|---:|
| Mónaco | 58,6 | 57,2 |
| Spa con lluvia | 60,1 | 47,5 (Seguir, 37,6) |

El límite del teléfono son los píxeles, no los triángulos: Mónaco HD con 3 millones de triángulos añadidos da 56,8 FPS y con 6 millones, 51,6; con un 25 % más de resolución por lado, 40,1. Hay sitio para más objetos, no para más capas de hojas ni efectos por píxel.

En Spa, el ordenador señalaba a los árboles cercanos con todas sus ramas. Aligerarlos (PR 374) bajó su sobrecoste de 1,5 a 0,4 ms en el ordenador, pero **no mejoró el teléfono**: 47,8 FPS, y 36,6 en Seguir. La gráfica del ordenador no sirve para saber qué cuesta en el móvil. La prueba «Qué cuesta cada parte del HD» lo mide allí, quitando una pieza cada vez.

Resultado en el teléfono (Spa con lluvia, Seguir): normal 60,1 FPS; HD 41,5; sin bosque lejano 55,3; sin árboles cercanos 44; sin público ni campas 40,9; sin asfalto HD 42,3; HD con la mitad de píxeles 59,6. El freno era pintar unas fotos de árbol sobre otras: 10,8 capas por píxel de media y hasta 542 en el horizonte, cada una con la luz del entorno calculada por píxel. Ahora son 3,2, con la luz por vértice, el rectángulo ceñido al árbol y menos árboles lejanos a ras de suelo. Medido después: 54,8 FPS en total (antes 47,8), Seguir 51,1 (antes 36,6) y Circuito 59,9. Los árboles enteros de cerca llevan la misma luz barata (`ramasBaratas`), que apenas sumó: 55,4 FPS.

Segunda prueba por piezas (Seguir): HD 53,1; sin bosque lejano 58,7; sin árboles cercanos 57,4; sin matas 55,5; sin asfalto HD 55; sin público ni campas 54,1; mitad de píxeles 60,1; solo asfalto HD 60,1. El exceso estaba repartido por todo lo verde. Las capas de fotos bajan de 3,2 a 1,6 por píxel en Seguir y de 4,9 a 4,1 a bordo: se ralea también el fondo cercano, el recorte de los abetos acaba en punta y los más próximos a la pista se dibujan primero. Medido después: 56,3 FPS en total, Seguir 54,6, a bordo 55,4, Piloto 55,1, Tele 56,4 y Circuito 60,3. Iván lo da por bueno así (25-12-2026), sin bajar la resolución. Si hiciera falta más, lo que queda es pintar menos píxeles: con la mitad, 60.

La GPU sube 23 MB. Montar la capa tarda unos 6 s en Spa y 2 s en Mónaco en el ordenador, repartidos entre fotogramas con la carrera en marcha. Quedan fuera del piloto los carros, los mecánicos fuera de boxes y los caminos.

**Actualización (02-01-2027)** — Se añaden **Nürburgring** y **Estambul** a `src/ui/map3d/hd/circuitos.ts` (pendientes de medición en móvil junto a Monza y Spielberg). Perfilando el arranque 3D en Chrome headless (Vite dev, `412 × 800`) se optimizaron `relieveComun()` (`conjunto.ts`: segmentos precalculados en `Float64Array` y `cortar()`/`dividir()` sin asignaciones), el caché de color en `vertice()` (`tramoLocal.ts`) y `trackDist()` (`map3d.ts`: rejilla plana `Int32Array`):

| Circuito | Arranque antes (CDP) | Arranque después (CDP) | Cuello principal antes → después |
|---|---:|---:|---|
| Spa (`tramos`) | 10 183 ms (7 979 hits) | 9 802 ms (7 783 hits) | `cortar`: 4,9 % → fuera del top 10 |
| Mónaco (`tramos`) | 6 725 ms (5 388 hits) | 6 529 ms (5 165 hits) | `trackDist`: 7,6 % → 2,3 % (−71 %) |

## 4. Extender lo que funcione

1. **Monza, Singapur y Baréin.** Comprobar bosque rápido a bordo, ciudad nocturna con lluvia y desierto al atardecer. Ajustar materiales compartidos, aparcamientos, iluminación local simulada y actividad en garajes. Evitar que los tres entornos parezcan el mismo lugar.
2. **Coches y retransmisión.** Probar reflejos locales aproximados, barniz, goma y suciedad ligados a datos existentes. Afinar seguimiento, encuadre y transiciones. Evaluar cada efecto por separado. Mantener legibles coches, dorsales y HUD.
3. **Resto del calendario.** Asignar familias visuales mediante el motor, sin retocar circuitos. Revisar cada uno de los 31 en aérea, TV y a bordo. Ejecutar `node scripts/reconstruccion/control.mjs todos`, pruebas de caché, `bash scripts/check.sh`, `npm test` y compilación antes de cerrar cambios de motor.

## Prueba de aceptación en el Xiaomi

Usar la PWA instalada, mismo navegador, brillo fijo, sin cargar, misma tasa de refresco y ahorro de batería desactivado. Comparar base y HD con el mismo estado guardado y parrilla completa. Alternar el orden y dejar enfriar entre sesiones. Medir una entrada en frío y otra en caché.

| Prueba | Criterio propuesto para avanzar |
|---|---|
| 20 minutos de carrera por perfil, salida, tráfico, lluvia y cambios de cámara | En modo 60, mediana de al menos 55 FPS y p95 de intervalo ≤ 22 ms. En modo 30, al menos 29 FPS y p95 ≤ 38 ms. Informar por escena |
| Repetir la misma secuencia al inicio y al final | Pérdida de FPS inferior al 10 %. Anotar consumo de batería y avisos térmicos |
| Alternar cinco veces Spa, Mónaco y paddock | Sin recargas, pérdida de contexto ni crecimiento continuo de memoria estimada tras calentar las cachés |
| HD desactivado | Sin tráfico HD nuevo, geometría intacta y sin regresión superior al 5 % en el p95 frente a la base |
| Sin red o sin espacio | Partida recuperable, recursos base disponibles si se instalaron y aviso claro de paquetes incompletos |

Si falla el objetivo de 60, reducir primero el coste dominante medido y repetir. Ofrecer el perfil de 30 si mantiene mejor el detalle en sesiones largas. Mantener HD opcional hasta validar el teléfono. Valorar un APK solo ante una limitación reproducible de instalación o almacenamiento que justifique mantener otra distribución.
