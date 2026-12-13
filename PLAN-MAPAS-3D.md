# Plan · Mapas 3D cuidados por circuito en una PWA

> Documento de exploración escrito por Muse (Gertru) el 13 de diciembre de 2026,
> a partir de una revisión del repositorio `ivan5cg/F1-manager` en su estado
> `cd13618` (merge del PR #198).
>
> Pregunta de partida: ¿qué tan factible es dejar tanta generación procedural
> y hacer mapas cuidados por circuito, dentro de las limitaciones de una PWA?
>
> Respuesta corta: **es factible, pero no sustituyendo lo procedural**.
> La vía rentable es invertir la pirámide: base procedural siempre presente,
> overrides declarativos por circuito en datos, y piezas hero en GLB solo
> donde la cámara realmente mira. Este documento detalla qué haría, cómo,
> en qué orden, con qué presupuestos y cómo sabríamos si funciona.

---

## 1. Punto de partida: lo que ya hay

Antes de proponer nada conviene fijar lo que el proyecto ya tiene, porque
condiciona todo lo demás.

### 1.1 Arquitectura 3D actual

- **Three.js 0.187** sobre Vite + TypeScript, empaquetado como PWA.
  Es la única dependencia de runtime.
- **Dos mundos 3D**: la carrera (`src/ui/map3d.ts`, ~8.459 líneas) y el
  paddock (`src/paddock/`, con `escena.ts` ~2.229 líneas y
  `personajes.ts` ~2.693). Además, visores de inspección en `poc3d/`
  para probar circuitos y piezas sueltas.
- **Mezcla de procedural y modelos**: los circuitos se generan desde datos
  (eje, cotas, anchura, peraltes, escapatorias, pianos, barreras, gradas,
  ciudad, vegetación) y se visten con modelos GLB comprimidos con Draco,
  texturas WebP/KTX2 y HDRI para reflejos.
- **31 circuitos como datos**, no como escenas: 256 cotas por circuito,
  24 con perfil de anchura, 3 con peraltes definidos, 15 con calle de
  boxes de OpenStreetMap, 14 con entorno marcado como DTM
  (ver `docs/REVISION-3D.md`).
- **Assets**: ~22 MB en `public/assets/`, de los que el paddock son
  7,8 MB y las texturas de alta resolución 6,7 MB. El entorno de cada
  circuito (`public/assets/env-tracks/<id>.json`) pesa solo 15-96 KB y
  se descarga bajo demanda. Hay 211 ficheros `.glb`.
- **Calidad adaptativa en 4 niveles** (0-3): de sin sombras a búfer HDR
  con bloom, oclusión ambiental GTAO, desenfoque de teleobjetivo y
  segunda cascada de sombras en escritorio. Si el dispositivo no llega,
  baja primero la resolución y luego los efectos, y recuerda el nivel
  una semana.
- **Instancing** sistemático (árboles, ciudad, banderas, farolas,
  pianos…) y **ciclo de vida GPU cuidado**: cachés compartidas entre
  sesiones, `dispose()` exhaustivo y `forceContextLoss()` al cerrar.
- **Service worker** cache-first para assets estáticos y modelos, con
  caché versionada por publicación.

### 1.2 El diagnóstico que el propio repo ya hace

`docs/REVISION-3D.md` lo dice con claridad: el punto débil del realismo
no es el render, es **la descripción de lo que hay a cada lado del eje**.
En Spa hay 256 cotas para 7 km (una cada ~27 m) y la rejilla del entorno
tiene un paso de ~56 m. Se reconoce Raidillon, pero se pierde la
compresión y el cambio de rasante. El perfil transversal (bombeo,
transición del peralte, desnivel del arcén, perfil del muro) apenas
está descrito.

Ese diagnóstico es la brújula de este plan: **el siguiente salto de
calidad está en los datos de borde y en las piezas visibles, no en
sustituir el motor procedural por mallas fijas**.

---

## 2. La pregunta bien planteada

«Mapas cuidados por circuito» puede significar tres cosas muy distintas,
con costes que difieren en un orden de magnitud:

| Nivel | Qué es | Coste por circuito | Peso por descarga |
|---|---|---|---|
| A. Overrides en datos | Corregir a mano, en ficheros declarativos, gradas, muros, bordes, peraltes, entradas de boxes, islas de protección | Horas | KB |
| B. Piezas hero en GLB | Modelar en Blender los elementos icónicos y visibles: edificio de boxes, torre, landmark, 1-2 sectores emblemáticos | Horas a 1-2 días | 1-3 MB |
| C. Mapa completo artesanal | Terreno, pista, entorno y edificios modelados como en un videojuego de conducción | Días a semanas | 3-8 MB |

Mi recomendación: **A siempre, B selectivamente, C solo como experimento
acotado en un circuito** para medir con datos si compensa.

La razón no es tecnológica. Como se detalla en la sección 4, una PWA
puede con el nivel C. La razón es de **autoría y mantenimiento**:
31 circuitos × días de Blender es un calendario que no existe, y cada
cambio de trazado, de normativa o de calendario obligaría a rehacer
mallas, mientras que hoy se regenera desde datos.

Además hay una razón de diseño: esto es un **mánager con cámaras de
retransmisión y vista general**, no un simulador con cámara a ras de
suelo. El mapa artesanal tipo videojuego está optimizado para el plano
que vosotros menos usáis, y resuelve mal lo que lo procedural resuelve
gratis: clima, hora del día, lluvia, noche, vista aérea con pista
ensanchada para leer la carrera y cámaras en cualquier punto del eje.

---

## 3. Principios del plan

1. **Lo procedural nunca desaparece.** Es la red de seguridad, el modo
   mapa y el relleno de todo lo que no esté cuidado a mano. Si una
   pieza hero falta o falla al cargar, debajo sigue habiendo circuito.
2. **Cuidado en datos antes que en mallas.** Cada hora invertida en
   perfiles de borde, peraltes y overrides declarativos rinde en los
   31 circuitos; cada hora en una malla rinde en uno.
3. **Presupuesto antes que arte.** Ninguna pieza entra sin presupuesto
   de MB, triángulos y draw calls, medido en un móvil real.
4. **Descarga por fin de semana, no por instalación.** El usuario baja
   el circuito que corre; el resto no existe hasta que toca.
5. **El mismo contrato de coordenadas.** Todo lo cuidado a mano vive en
   el sistema métrico del eje actual, para que simulación, cámaras y
   etiquetas no se enteren del cambio.
6. **Medir antes de multiplicar.** Un circuito piloto con métricas
   decide si se escala; no se promete el calendario completo a ciegas.

---

## 4. Viabilidad PWA: números

### 4.1 Descarga y almacenamiento

- Sector cuidado en GLB (Draco + KTX2): **0,5-2 MB**.
- Circuito completo nivel C con LODs: **3-8 MB** comprimidos.
- Los 31 circuitos nivel C: **100-250 MB** en repo y hosting, pero
  **nadie los descarga todos**: patrón bajo demanda + caché, igual que
  hoy con `env-tracks/*.json`.
- La cuota de almacenamiento de una PWA moderna (decenas de MB a varios
  GB según navegador y espacio libre) admite sin problema la caché de
  varios circuitos; conviene aun así una política de expulsión LRU
  (sección 6.3) para no acumular temporadas enteras.

### 4.2 GPU y CPU en móvil

Presupuestos orientativos por circuito, adicionales a la base actual,
pensados para gama media Android en calidad 2:

| Recurso | Presupuesto adicional | Notas |
|---|---|---|
| Triángulos visibles | ≤ 300-500 k | Con LOD por distancia; el nivel lejano debe ser < 20 % |
| Draw calls adicionales | ≤ 30-50 | Fusionar por material; instancing para repetidos |
| Texturas GPU | ≤ 64-128 MB | KTX2 con mipmaps; atlas compartidos entre piezas |
| Tiempo de carga del sector | ≤ 1-2 s en 4G | Descarga + descompresión Draco fuera del hilo principal si es posible |
| Memoria JS adicional | ≤ 50 MB | Liberar al cambiar de circuito, como ya se hace |

La clave: el coste no lo pone el peso del GLB, lo ponen **triángulos,
draw calls y texturas descomprimidas**. Por eso el presupuesto se fija
en esas unidades y no en MB de descarga.

### 4.3 Lo que hoy lo impediría tal cual

- **El service worker borra todas las cachés en cada versión**
  (`activate` elimina cualquier caché `muro-*` distinta de la actual).
  Con mapas de varios MB, cada publicación obligaría a re-descargarlos.
  Hay que separar la caché de assets pesados antes de empezar
  (sección 6.3).
- **`map3d.ts` es un monolito de 8.459 líneas.** Añadirle un sistema de
  carga de sectores, LOD y overrides sin partirlo antes multiplica el
  riesgo de regresión. La fase 0 del plan es esa partición.
- **No hay presupuesto medido en dispositivo real** para el nivel C.
  La rasterización por software sirve para inspeccionar imágenes, no
  para predecir FPS, como ya advierte `docs/REVISION-3D.md`.

Nada de esto es un bloqueo; son tres trabajos previos concretos.

---

## 5. Qué haría, capa a capa

### 5.1 Capa A · Overrides declarativos (la de mayor retorno)

Extender lo que ya existe en `src/ui/trackVisuals.ts` hasta convertirlo
en el «mapa cuidado en datos» de cada circuito:

- **Perfiles transversales por sector**: para cada tramo relevante,
  declarar por lado: anchura de calzada, bombeo/peralte, tipo y perfil
  de piano (plano, estriado, elevado), desnivel y material del arcén,
  distancia y tipo de barrera, altura de valla. Hoy solo 3 circuitos
  tienen peraltes definidos; el objetivo es cubrir los sectores
  emblemáticos de los 31 y, a medio plazo, la vuelta completa de los
  circuitos del calendario principal.
- **Líneas de borde independientes**: en los sectores de referencia,
  sustituir la estimación automática de barrera por polilíneas medidas
  de borde de calzada, piano, grava y valla, con fuente, fecha y error
  estimado por tramo, tal como propone la revisión para Spa.
- **Inventario verificado por circuito**: gradas, puentes, torres de
  TV, pantallas, entradas/salidas de boxes e islas de protección en
  horquillas, declarados y contrastados con referencias, siguiendo la
  auditoría ya hecha en los 31 circuitos.
- **Cámaras TV por sector**: posiciones y focales medidas donde haya
  referencia, en vez de derivadas solo del eje.

Formato: ficheros de datos por circuito, versionados junto al trazado,
con un esquema validado por test. Nada de esto toca la simulación: es
solo descripción visual, igual que los cambios ya hechos en la revisión.

**Coste**: horas por circuito para los sectores clave.
**Peso**: KB. **Riesgo**: bajo. **Retorno**: el mayor de los tres
niveles, porque ataca directamente el diagnóstico de la sección 1.2.

### 5.2 Capa B · Piezas hero en GLB (donde mira la cámara)

Modelar en Blender, con el contrato de recursos que ya tenéis
(`CONTRATO-RECURSOS.md`), solo lo que cumple dos de estas tres
condiciones: sale en los planos de retransmisión, es icónico del
circuito, o lo procedural lo representa mal.

Ejemplos por tipo:

- **Edificio de boxes y torre de control** de cada circuito: es el
  plano más repetido en paradas y salida. Un módulo medido por
  circuito, reutilizando el sistema de garajes del paddock.
- **Landmarks**: hotel de Yas Marina, noria de Suzuka, castillo y
  casco antiguo de Bakú, piscina y puerto de Mónaco, estadio de
  México, pagoda de Shanghái, edificio de Singapur, etc.
- **Sectores emblemáticos** como malla única con LOD: Eau Rouge-
  Raidillon, la subida de Portimão, el peralte de Zandvoort, la
  horquilla de Mónaco. Solo en circuitos donde el sector define la
  identidad y la cámara pasa mucho tiempo.
- **Vegetación y mobiliario específicos** donde el genérico cante:
  palmeras de Miami/Yeda, pinos de Spa, etc., siempre instanciados.

Reglas de producción:

- Origen y escala en el sistema métrico del eje; la pieza se coloca
  por coordenadas declaradas en datos, no «a ojo» en el editor.
- Draco para geometría, KTX2 para texturas, atlas compartidos.
- Dos LOD como mínimo (cerca/lejos) y versión «silueta» para vista
  general, o desaparición limpia en vista aérea si estorba a la
  lectura de la carrera.
- Materiales compatibles con vuestra iluminación: luz lineal, tone
  mapping neutro, respuesta correcta a lluvia, noche y niebla. Una
  pieza que solo se ve bien a mediodía no entra.
- Licencia y procedencia registradas, como ya hacéis con el resto de
  assets.

**Coste**: horas a 1-2 días por circuito según ambición.
**Peso**: 1-3 MB por circuito. **Riesgo**: medio, controlado por
presupuesto y por la base procedural debajo.

### 5.3 Capa C · Mapa completo (solo como experimento)

Un único circuito piloto, corto y urbano, donde lo procedural más
sufre: **Mónaco o Bakú**. Terreno, pista y entorno modelados, con
sectores en streaming por proximidad de cámara y precarga del siguiente
plano. Objetivo del experimento: medir, no lucir.

Métricas a recoger en un móvil real de gama media y en escritorio:

- Horas de autoría reales, de principio a fin.
- MB descargados, tiempo hasta primer plano útil en 4G y en caché.
- Triángulos, draw calls, memoria GPU y FPS en los 4 niveles de
  calidad, en vista TV, seguimiento y general.
- Comparación visual a ciegas contra la versión A+B del mismo circuito,
  en los mismos planos y focales.

Criterio de decisión fijado antes de empezar: el nivel C solo se
multiplica si la mejora visual percibida compensa, como mínimo, el
doble de coste de autoría frente a A+B. Mi apuesta, para que conste:
no compensará, y el experimento servirá para cerrar la discusión con
datos y quedarse con A+B sin remordimientos.

---

## 6. Cómo lo implementaría

### 6.1 Fase 0 · Preparación (antes de modelar nada)

1. **Partir `map3d.ts`** en módulos con fronteras claras, sin cambiar
   comportamiento: escena/iluminación, cielo, terreno, pista y bordes,
   entorno/ciudad, coches, cámaras, postproceso, calidad y carga de
   recursos. Tests y visores de `poc3d/` como red de seguridad.
2. **Presupuestos y medición**: panel de depuración permanente con
   draw calls, triángulos, memoria de texturas y tiempo de fotograma
   por nivel de calidad; registro en dispositivo real de una vuelta
   tipo por circuito representativo (urbano, permanente, nocturno).
3. **Contrato de piezas**: extender `CONTRATO-RECURSOS.md` con el
   formato de pieza hero (origen, escala, LOD, materiales, licencia,
   presupuesto) y un validador automático en CI que rechace piezas que
   se salgan de presupuesto.

### 6.2 Fase 1 · Capa A en los 31 circuitos

1. Esquema de overrides por sector y validación por test.
2. Sector de referencia completo en Spa (La Source → Raidillon) como
   patrón oro: bordes medidos, perfiles, cámaras.
3. Réplica del patrón a los sectores emblemáticos del resto, en orden
   de calendario y de tiempo en pantalla.
4. Auditoría automática regenerable, como la tabla de
   `docs/REVISION-3D.md`, para ver cobertura por circuito de un vistazo.

### 6.3 Fase 2 · Infraestructura de descarga y caché

1. **Separar cachés**: shell versionada por publicación; assets pesados
   en caché propia con versionado por fichero (hash en el nombre), que
   sobrevive a las actualizaciones del juego.
2. **Manifiesto por circuito**: lista de piezas con peso, hash y
   prioridad; descarga bajo demanda con precarga del circuito del
   próximo fin de semana cuando haya conexión sin medir.
3. **Expulsión LRU**: conservar en el dispositivo los últimos N
   circuitos o un máximo de MB, lo que llegue antes; nunca expulsar el
   circuito en curso.
4. **Degradación limpia**: sin red y sin caché, el circuito se ve en
   modo procedural completo. Nunca una pantalla de error por una pieza.

**Hecho (diciembre de 2026): puntos 1 y 3, y la parte de caché del 4.**
`public/sw.js` tiene dos cachés: el shell `muro-<versión>`, que se
estrena y se borra con cada publicación, y `muro-pesados`, que
sobrevive. La compilación (`vite.config.ts` con `scripts/pesados.ts`)
escribe `dist/pesados.json`: hash de contenido, peso y grupo (circuito o
«comun») de cada fichero de `public/assets`. El service worker guarda
cada fichero con el hash en la clave (`…/spa.json?h=<hash>`), así que
tras publicar solo se baja lo que cambia; lo que sale del manifiesto se
purga al activar, y la versión anterior de un fichero cambiado se
conserva hasta bajar la nueva (sin red, se sirve la vieja). Expulsión
LRU de los grupos de circuito: 6 circuitos o 200 MB, nunca el que se
acaba de usar; lo común no se expulsa. Grupos: `env-tracks/<id>.json`,
`landmarks/<id>/…` y `circuitos/<id>/…` (carpeta prevista para la capa
B). Test: `tests/service-worker.test.ts`. Queda el punto 2 (manifiesto
de piezas por circuito con prioridad y precarga del próximo fin de
semana), que llega con las primeras piezas de la capa B.

### 6.4 Fase 3 · Capa B por oleadas

1. Oleada 1: edificio de boxes + landmark de los circuitos del
   calendario principal.
2. Oleada 2: sectores emblemáticos donde la fase 1 demuestre que el
   dato no basta y hace falta malla.
3. Cada pieza entra con su presupuesto medido y su comparación visual
   en los planos de verificación, ampliando la tabla de rutas de
   `docs/REVISION-3D.md`.

### 6.5 Fase 4 · Experimento nivel C y decisión

Piloto Mónaco o Bakú según la sección 5.3, con criterio de decisión
fijado de antemano. Si no compensa, se archiva el aprendizaje y el
presupuesto se va a más capa A y B. Si compensa en urbanos, se limita
el nivel C a ese subconjunto y el resto sigue en A+B.

---

## 7. Riesgos y cómo se contienen

| Riesgo | Contención |
|---|---|
| Autoría infinita: 31 circuitos nunca se acaban | A siempre, B por oleadas, C solo piloto; cobertura medida por auditoría |
| Peso y caché: re-descargas en cada versión | Caché de assets separada y versionada por fichero (fase 2) |
| Rendimiento móvil: piezas que hunden los FPS | Presupuesto previo, validador en CI, LOD y calidad adaptativa existente |
| Incoherencia visual: piezas que cantan con lluvia/noche | Materiales bajo el mismo sistema de luz; verificación en día, noche y lluvia |
| Mantenimiento: cambia un trazado y la malla queda mal | La malla cuelga de coordenadas del eje; si el eje cambia, la pieza se recoloca o se retira sin romper el circuito |
| Licencias de ortofotos, nubes de puntos y modelos | Procedencia y licencia registradas por pieza, como ya se hace |
| Monolito: tocar `map3d.ts` rompe otra cosa | Fase 0 de partición con tests y visores antes de añadir sistemas |

---

## 8. Qué no haría

- No reescribiría el motor 3D ni cambiaría de tecnología: Three.js con
  vuestro sistema de calidad, instancing y ciclo de vida GPU ya está
  por encima de lo que este problema necesita.
- No modelaría circuitos completos en cadena sin el piloto medido.
- No metería texturas fotográficas grandes por circuito: el coste GPU
  y de descarga no compensa frente a KTX2 con atlas y buen material.
- No sacrificaría la vista general ni las cámaras TV por el plano a
  ras de suelo: sois un mánager, y la lectura de la carrera manda.
- No acoplaría la simulación a las mallas: el eje y los datos mandan;
  lo visual obedece.

---

## 9. Resumen en una frase

Dejar lo procedural no es factible ni deseable; **coronarlo** sí:
datos de borde cuidados en los 31 circuitos, piezas hero donde mira la
cámara, infraestructura de caché preparada para MB por circuito, y un
piloto de mapa completo para decidir con números si alguna vez merece
la pena ir más lejos.

---

## 10. Revisión con el dueño (13 de diciembre de 2026): fidelidad y belleza

Tras ver capturas de Monza del juego en el móvil junto a una versión
imaginada por un generador de imágenes (Nano Banana), el objetivo queda
partido en **dos líneas independientes**. Las cuatro capturas están en
`docs/mapas-3d/capturas/`: `monza-abordo-juego.webp` y
`monza-aerea-juego.webp` (el juego hoy) frente a
`monza-abordo-generada.webp` y `monza-aerea-generada.webp` (la imagen
generada, que sirve de referencia de ambiente, no de medida). Una cambia *dónde* están las
cosas y la otra *cómo se ven*, así que pueden avanzar en paralelo.
Sustituyen al orden de la sección 6 y a los puntos 2 y 5 de
`PENDIENTES.md` (la capa A queda dentro de la línea F).

### 10.1 Qué se vio en las capturas

- **A bordo** (Monza, Libres 1): la imagen generada casi no mueve la
  geometría. La diferencia es de **luz** (sol bajo y cálido, sombras
  largas, nubes iluminadas; en el juego el cielo era gris y la luz
  plana), de **materiales** (asfalto con grano, trazada de goma y
  manchas; hierba y grava con textura en vez de color liso) y de
  **atmósfera** (neblina al fondo y tono cálido).
- **Vista aérea**: añade suelo con variedad (prados, campos con surcos,
  caminos), **bosque en masas** en vez de árboles sueltos, **paddock
  lleno** (camiones, motorhomes, aparcamientos con coches), **gradas
  con público**, pianos rojiblancos y escapatorias que se leen desde
  arriba.
- Lo generado es un render fotográfico: el objetivo en el móvil es
  *evocarlo*, no igualarlo.
- **Rendimiento medido en el móvil del dueño**: 56 fps con 1,8 M de
  triángulos y 112 llamadas a bordo; 991 k y 123 llamadas en la vista
  aérea. Eso ya supera el presupuesto de la sección 4.2: lo nuevo tiene
  que **sustituir** coste (por ejemplo, árboles sueltos por masas de
  bosque baratas), no sumarlo.

### 10.2 Línea F · Fidelidad (escapatorias, muros, boxes, gradas)

**Por qué ningún agente lo ha resuelto hasta ahora.** Ningún agente
ve el circuito. El juego solo conoce el eje, la anchura, las cotas y,
en 15 circuitos, la calle de boxes de OSM. Lo demás se **deduce con
reglas**: los muros, por ejemplo, van «hasta donde cabe sin tocar otro
tramo» (círculo tangente, ver `docs/REVISION-3D.md`).
`scripts/entorno.py` baja de OSM la pista, los boxes, el agua, los
usos del suelo y los edificios, pero **no los muros, las vallas ni las
zonas de grava**. Retocar reglas a ciegas no da la escapatoria real de
la Parabolica: hay que **medir**.

El dueño quiere fidelidad en todo: escapatorias (forma y material),
muros y guardarraíles, calle de boxes (entrada, salida, muro de
separación), pianos y **gradas donde de verdad las hay**, porque hoy
faltan en sitios donde existen.

0. **F0 · Inventario de LiDAR completo por circuito.** El proyecto ya
   usa LiDAR (`scripts/dtm.py`, `PLAN-OVERTURE-DTM.md`), pero solo el
   modelo de «suelo desnudo» (DTM), que **borra a propósito** muros,
   gradas, edificios y árboles, y luego lo reduce a una rejilla de unos
   50 m. Para la fidelidad hace falta lo contrario: la **nube de puntos
   clasificada** o, como mínimo, el **modelo de superficie (DSM)** a
   0,5-1 m. De ahí sale casi todo lo de la línea F:
   - muros, guardarraíles y vallas: DSM menos DTM deja líneas de 1 a 3 m
     pegadas a la pista;
   - gradas y edificios con su planta y su altura reales (resuelve F5);
   - escapatorias: la intensidad del rebote separa asfalto, grava y
     hierba;
   - perfil transversal y peraltes de la pista;
   - masas de bosque con su altura (sirve también para V4).

   El inventario dice, por circuito: fuente, si ofrece nube de puntos,
   DSM o solo DTM, resolución o densidad, licencia y **fecha del
   vuelo**. La fecha importa: Madrid es un circuito nuevo y el vuelo del
   PNOA será casi seguro anterior a su construcción, y en Las Vegas y
   Miami las gradas son temporales y pueden no salir.

   Circuitos con LiDAR abierto ya usado o identificado (unos 19):
   Zandvoort (AHN), Austin, Miami y Las Vegas (USGS 3DEP), Silverstone
   (Environment Agency), Spa (Valonia), Barcelona y Madrid (PNOA),
   Nürburgring (NRW), Spielberg (Austria), Suzuka y Fuji (GSI), Melbourne
   (Australia), Montreal (Canadá), Interlagos (GeoSampa) y Monza, Imola y
   Mugello (LiDAR regional de 1 m de Lombardía, Emilia-Romaña y
   Toscana). Sin LiDAR abierto (unos 12): Baréin, Yeda, Lusail, Yas
   Marina, Bakú, Singapur, Shanghái, Sepang, Estambul, México,
   Hungaroring y Portimão (Portugal y Hungría tienen portales parciales:
   comprobarlo).

   Todo se procesa fuera del juego con scripts. El juego solo recibe las
   líneas y polígonos resultantes, nunca la nube de puntos (cientos de MB
   por circuito). Con F0 el orden de fuentes de la línea F queda así:
   **LiDAR completo donde exista → ortofoto abierta (F4) → OSM (F1) o
   trazado a mano para el resto.**
1. **F1 · Auditoría de OSM en los 31 circuitos.** Un script que cuente,
   por circuito, lo que hay dibujado: `barrier=wall|guard_rail|fence|
   jersey_barrier|tyres`, grava y arena (`surface=gravel|sand`,
   `natural=sand`), `area:highway`, `raceway=pit_lane` y similares,
   pianos (raros en OSM) y gradas (`building=grandstand`,
   `leisure=stadium`, `grandstand=*`). Sale una tabla de cobertura como
   la de `docs/REVISION-3D.md`. Overpass (`overpass-api.de`) cortó la
   conexión el 13 de diciembre: reintentar con pausas o por lotes.
2. **F2 · Importador.** Extender `scripts/entorno.py` (o uno nuevo) para
   guardar por circuito muros, escapatorias con su material, la calle
   de boxes completa y las gradas, con esquema y test.
3. **F3 · Motor.** `map3d.ts` usa los datos medidos por delante de las
   reglas, y las reglas quedan solo de respaldo donde no hay medida. Es
   buen momento para sacar de `map3d.ts` el módulo de bordes.
4. **F4 · Huecos: trazado por un agente sobre ortofotos abiertas.**
   Donde OSM no tenga nada, un agente sí puede hacerlo si dispone de
   imagen aérea con licencia que permita derivar datos. **Nunca Google,
   Esri ni Bing.** Fuentes abiertas que el entorno en la nube ya deja
   descargar y circuitos que cubren (comprobar en cada una que sirve
   ortofoto y no solo relieve):
   - Bélgica, Valonia (`geoservices.wallonie.be`): Spa.
   - España, PNOA (`servicios.idee.es`): Barcelona, Madrid.
   - Países Bajos, PDOK (`service.pdok.nl`): Zandvoort.
   - Alemania, NRW (`www.wcs.nrw.de`): Nürburgring.
   - Austria, BEV (`data.bev.gv.at`): Spielberg.
   - EE. UU., NAIP o USGS (`tnmaccess.nationalmap.gov`): Austin, Miami,
     Las Vegas.
   - Japón, GSI (`cyberjapandata.gsi.go.jp`): Suzuka, Fuji.
   - Brasil, GeoSampa (`geosampa.prefeitura.sp.gov.br`): Interlagos.
   - Canadá (`datacube.services.geo.ca`): Montreal.
   - Australia (`services.ga.gov.au`): Melbourne.
   - Italia: `tinitaly` es solo relieve; buscar la ortofoto regional
     abierta de Lombardía (Monza), Emilia-Romaña (Imola) y Toscana
     (Mugello).
   - Sin ortofoto abierta conocida: Baréin, Yeda, Lusail, Yas Marina,
     Bakú, Singapur, Shanghái, Sepang, Hungaroring, México, Estambul,
     Portimão, Silverstone. Ahí, OSM; o trazado manual en OSM con su
     editor iD, que es lo más limpio de licencia.

   Método: bajar la tesela georreferenciada; separar asfalto, grava y
   hierba por color para las escapatorias (que salen bien por
   segmentación); muros y pianos con la visión del agente,
   **superponiendo siempre el resultado a la ortofoto en una captura de
   comprobación**, porque la visión sola desplaza varios metros.
   Atribución de cada fuente en `data/circuitos/LICENCIA-*.txt`.
5. **F5 · Gradas.** Cruzar las gradas del juego (OSM más las declaradas
   en `trackVisuals.ts`) con las reales de cada circuito (OSM,
   ortofoto, planos de tribunas del GP) y añadir las que faltan.

### 10.3 Línea V · Belleza

No depende de datos externos y se nota en los 31 circuitos a la vez.
Gran parte es afinar lo que ya hay en `map3d.ts` (tono `Neutral`,
`FogExp2` plano, sombras PCF, bloom).

1. **V1 · Luz y cielo** que sigan la hora de la sesión y la meteo: sol
   bajo y cálido cuando toca, sombras largas y cielo con nubes
   iluminadas. Un día nublado tiene que ser gris pero bonito, no plano.
   Perspectiva atmosférica (neblina que tiñe la distancia) en vez de
   la niebla uniforme, y gradación de color.
2. **V2 · Materiales**: asfalto con grano, trazada de goma, manchas y
   parches; hierba y grava con textura y variación a varias escalas;
   pianos con relieve y desgaste. KTX2 y atlas, sin fotos grandes por
   circuito (sección 8).
3. **V3 · Suelo con variedad** para la vista aérea: campos, surcos,
   caminos y prados segados, a partir de los usos del suelo de OSM y
   Overture que ya se descargan.
4. **V4 · Bosque en masas**: arboledas densas baratas (impostores o
   tarjetas, LOD) que sustituyan a los árboles sueltos dentro del
   presupuesto.
5. **V5 · Vida**: paddock con camiones y motorhomes, aparcamientos con
   coches, gradas con público (textura o impostor, no mallas).

### 10.4 Por dónde empezar

Monza como banco de las dos líneas, porque es el caso de las capturas.
Primeras piezas: **F0 y F1** (el inventario de LiDAR y la auditoría de
OSM dicen cuánto de la línea F es posible ya; en Monza, F0 empieza por
el LiDAR de 1 m de Lombardía) y **V1 + V2 en Monza** (para comparar con
las capturas).
Cada paso se compara con capturas desde el mismo encuadre, a bordo y
en la vista aérea, y se miden los fps, los triángulos y las llamadas en
el móvil.
