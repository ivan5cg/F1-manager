# Plan Paddock 3D · El paddock como centro de la temporada · Muro de Boxes

La idea es sustituir los menús de la temporada y del fin de semana (las listas de paneles de `seasonScreen` y `weekendScreen` en `src/ui/hubs.ts`) por un **paddock 3D por el que se camina**. Sería una mezcla entre *GTA* (un mundo abierto con tu personaje, por el que te mueves libremente) y *Los Sims* (cámara desde arriba, tocar a alguien para hablar con él, gente con su propia rutina). El paddock sería el centro del juego: sala de prensa, garajes, hospitality, oficina técnica y una **zona abierta central** donde se cruzan pilotos, jefes, periodistas e ingenieros.

No hace falta que sigan funcionando las partidas guardadas con versiones anteriores.

> **Reparto del trabajo.** **Claude** fabrica con scripts de Blender todos los edificios, interiores, escenas y mobiliario arquitectónico del paddock, según [PLAN-BLENDER.md](PLAN-BLENDER.md) (bloques P1 a P4). **Gemini** hace el resto de este plan (salas, escena, cámara, navegación, personajes, rutinas, encuentros, diálogos e interfaz) y **carga** esas piezas siguiendo el **contrato de recursos** de [CONTRATO-RECURSOS.md](CONTRATO-RECURSOS.md): rutas, manifiesto, materiales `EQUIPO`/`RÓTULO`/`CRISTAL`, anclas `PUERTA_*`, `USO_*`, `SITIO_*`, `CAM_*`, `COCHE_n` y el suelo transitable `NAV`. Gemini no toca `scripts/blender/` ni los `.glb` generados. Si necesita una pieza o un cambio, lo pide en la tabla «Pedidos del paddock» de `CONTRATO-RECURSOS.md`, donde también están la propiedad de cada archivo, la forma de trabajar con ramas y PRs y los puntos de encuentro entre los dos planes. El bloque 0 de ese plan entrega piezas provisionales con las medidas y anclas definitivas para que este plan pueda avanzar en paralelo.

Tamaño estimado: **P** pequeño (1 PR corto), **M** medio, **G** grande (varios PR).

---

## ¿Es factible?

**Sí, siempre que el alcance sea el de «un paddock vivo», no el de un GTA.** Hay que entender el GTA y Los Sims como referencia de cómo se siente jugar, no como meta de tamaño:

| Lo que sí | Lo que no |
|---|---|
| Un recinto cerrado de unos 250 × 120 m: una fila de garajes, el pit lane al fondo, hospitalities, sala de prensa y una plaza central | Una ciudad abierta, vehículos que se conducen o físicas complejas |
| Un avatar propio (el jefe de equipo) y de 20 a 40 personajes a la vez, con animaciones sencillas (andar, estar de pie, hablar, gesticular, sentarse) | Cientos de personajes o animación facial |
| Estilo *low-poly* estilizado, en la línea del plan `docs/archivo/PLAN-3D-V2.md` | Fotorrealismo |
| Interiores de las salas como escenas pequeñas, o hojas de interfaz encima del 3D | Edificios enteros con varias plantas que se puedan recorrer |

Puntos a favor que ya están en el proyecto:
- **Three.js 0.187** con cargador GLTF y Draco (`car3d.ts`), mapas de entorno HDR (`public/assets/env/*.hdr`), un sistema de calidades q0/q1/q2 y ya se carga bajo demanda (`import("./map3d")`).
- Ya hay **personajes de Sketchfab con licencia CC-BY** (los mecánicos `crew_stand.glb` y `crew_crouch.glb`) y una cadena de preparación de modelos con Blender y Python (`scripts/blender_prepara_coche.py`, `prepara_entorno_glb.py`).
- **El contenido de los encuentros ya existe**: el carácter de los pilotos (`sim/caracter.ts`, `ui/voces.ts`), la moral y las rivalidades (`sim/morale.ts`), las preguntas de prensa (`ui/vestuario.ts`), el mercado y los cambios de piloto (`sim/market.ts`, `nextSeason.ts`), los titulares (`ui/prensa.ts`), los hitos (`sim/hitos.ts`) y los cascos propios (`helmetSvg`).
- La **simulación determinista** (`src/sim/`) es aparte: el paddock solo la lee, salvo las decisiones de los encuentros, que pasarían por funciones puras con sus tests.

Los riesgos de verdad son tres, y todos se pueden controlar:
1. **Rendimiento en el móvil.** Los personajes animados con esqueleto son lo más caro. Hace falta limitar el número, bajar la calidad de la animación con la distancia y repetir instancias de lo estático.
2. **Personajes y animaciones.** Es el mayor hueco de recursos que hay ahora mismo (ver «Qué hace falta»).
3. **Que no se haga pesado.** Es el error del F1 2010: andar para todo. El paddock tiene que ser opcional en la práctica: atajos que llevan a cada sitio al momento, y que se pueda omitir.

---

## Decisiones de diseño acordadas

| Tema | Decisión |
|---|---|
| **Control** | ~~Al estilo de Los Sims, con modo GTA opcional (ver abajo)~~ Sustituido por `PLAN-PADDOCK-JUGABILIDAD.md` (J2): primera persona por defecto, con tercera persona y vista desde arriba como opciones |
| **Personajes** | Estilizados, de paquetes **CC0** *low-poly*: Quaternius Universal Base Characters y Universal Animation Library, con aspecto de muñeco, el color del equipo y casco o gorra. Sin parecido físico con las personas reales: solo el nombre, el número y los colores |
| **Avatar** | **El jefe real del equipo** que llevas, en su versión estilizada. Los jefes ya están en `data/mercado-2026.json` (`market.ts`, `jefes`, con su `equipo`). En «crear equipo» eres el jefe que hayas fichado. Si cambia el jefe, cambia el avatar. No hay editor |
| **Encuentros** | Con **efectos pequeños**: moral, reputación con la prensa y con cada rival, titulares y rumores de mercado |
| **Cuándo hay paddock 3D** | En el **fin de semana de GP** (de jueves a domingo) y **fuera de temporada**: gala, test de Barcelona, mercado de fichajes y presentación del coche |
| **Entre carreras** | **Salas en 2D**: la pantalla de temporada reorganizada en tarjetas por sitio (oficina, tablón, hospitality…). Es la misma versión plana que sirve de respaldo |
| **Cómo pasa el tiempo** | **Por momentos**: el paddock es una foto de cada momento (jueves de prensa, antes de cada sesión, después de la carrera) y pasa al siguiente cuando empiezas o simulas la sesión. No hay reloj que corra ni prisa |
| **Interiores** | **Interiores completos** que se recorren con el avatar: sala de prensa, tu garaje, tu hospitality, oficina técnica y dirección de carrera. Con gente y objetos con los que hacer cosas. Los menús se abren desde los objetos (por ejemplo, la pizarra de reglajes del garaje) |
| **Rivales** | Se puede **hablar con sus pilotos** (piques, rivalidades, tantear un fichaje), **hablar con sus jefes** (rumores, alianzas, quejarse de una pieza ante la FIA) y **asomarse a su garaje** (ver su coche y a veces pillar una pista de su ritmo o de sus reglajes). En sus garajes no se entra hasta el fondo |
| **Rueda de prensa del jueves** | **Obligatoria pero rápida**: se resuelve con 2 o 3 respuestas, y si no vas pierdes algo de reputación |
| **Móvil de referencia** | **Android de gama alta** (Snapdragon 8 Gen 2 o superior). q2 a 60 fps es el objetivo. q0 y q1 siguen existiendo para gamas más bajas y para el respaldo |

Detalle de lo que se ha decidido:

- **Cámara y control al estilo de Los Sims, adaptados al móvil en vertical.** Cámara orbital elevada, a unos 45°, con zoom con dos dedos y desplazamiento arrastrando. **Tocas el suelo y tu avatar va andando hasta allí**, buscando el camino. Tocas a alguien y sale un **menú radial** (Hablar, Preguntar por…, Provocar, Ignorar). Habría además un modo «a pie» opcional al estilo GTA: cámara detrás del avatar y joystick virtual. En vertical el joystick tapa media pantalla, así que no es el control por defecto.
- **Un paddock genérico, con el carácter de cada circuito**: el mismo trazado de recinto, y por circuito cambian el cielo, la hora (`skyGradient`/`lightAt`), el tiempo, la bandera, el monumento al fondo (`public/assets/landmarks`) y el suelo (asfalto, arena o hierba según el bioma de `trackVisuals.ts`). Las variantes de Mónaco y Las Vegas se descartaron (diciembre de 2026).
- **El paddock está vivo según el momento del fin de semana**: jueves de prensa, viernes de libres, sábado de clasificación y domingo de carrera. La gente que hay y lo que hace dependen de ese momento.
- **Todo menú tiene su sitio físico**, y además está en la barra rápida (ver la tabla de abajo).
- **Respaldo en 2D**: en móviles sin WebGL2 o con poca memoria, o si el jugador lo elige en Ajustes, se usan las salas en 2D. Así nunca se queda nadie sin poder jugar.

### De cada sitio a lo que ya existe

| Sitio del paddock | Qué se abre (código actual) |
|---|---|
| **Tu garaje y pit lane** | Empezar o simular sesión (`weekendScreen`), reglajes (`setupPanel`, `setupPlanoHtml`), juegos de neumáticos, unidades de potencia (`puPanel`, `puSummary`), tandas largas, «Lo que saben tus ingenieros» |
| **Oficina técnica** (en el camión o la caravana del equipo) | Desarrollo por piezas (`devPanel`, `devPlanoHtml`), túnel de viento (`tunnelHtml`), paquete del fin de semana (`pkgWeekendHtml`), test de pretemporada |
| **Hospitality del equipo** | Moral del vestuario (`moodPanel`), tus pilotos y tu equipo (`myTeamPanel`), cambiar un piloto (`swapSheet`), sala de trofeos (`trophyRoomHtml`), hitos |
| **Sala de prensa (FIA)** | Rueda de prensa (`prensaHtml`/`wirePrensa`), portadas (`portadaHtml`), noticias (`newsPanel`) |
| **Tablón o pantallas de cronometraje** en la plaza | Calendario, mundiales de pilotos y de constructores, gráfica de rendimiento (`perfPanel`), historial (`historyPanel`) |
| **Dirección de carrera** | Parrilla con los cambios, sanciones pendientes de parrilla |
| **Plaza central** | Encuentros: no hay menú, hay gente |
| **Salida del paddock** | Inicio, guardar o exportar, ajustes, empezar la temporada siguiente |

---

## Qué hace falta

### 1. Recursos 3D (lo más importante)

| Recurso | Qué se necesita | De dónde sacarlo |
|---|---|---|
| **Personajes humanos con esqueleto** | 1 o 2 cuerpos base (hombre y mujer) con piezas intercambiables: cabeza, pelo, gorra, auriculares, polo del equipo, mono de piloto, chaleco de periodista. Unos 3 a 6 mil triángulos por persona | **Quaternius Universal Base Characters** (CC0, ver «Fuentes de recursos»). La ropa del paddock se hace como piezas sobre ese cuerpo |
| **Animaciones** | Parado, andar, correr suave, hablar gesticulando, brazos cruzados, móvil en la oreja, sentarse, aplaudir, foto o entrevista, mecánicos trabajando. Unas 12 a 15 | **Quaternius Universal Animation Library** (CC0, el mismo esqueleto). Todo se agrupa en un único `.glb` de animaciones compartidas |
| **Muebles e interiores** | Sillas, mesas, sofás, barra, estanterías, pantallas, cocina, pizarras | **KayKit Furniture Bits** y **Kenney Furniture Kit** (CC0) |
| **Edificios con personalidad** | Hospitality de dos plantas, sala de prensa, camiones y salón de gala | ✅ **Scripts de Blender, a cargo de Claude** ([PLAN-BLENDER.md](PLAN-BLENDER.md), bloques P1, P3 y P4) |
| **Lo repetitivo del paddock** | Fila de garajes modular, vallas, carpas, suelo, banderolas, focos, paneles con el color del equipo | **Scripts de Blender** (si gana la opción E) o por script en el juego, como el kit modular de `docs/archivo/PLAN-3D-V2.md`, apoyado en piezas de Kenney (City Kit y Modular Buildings) |
| **Decoración por equipo** | El color del equipo y su escudo en garajes, hospitalities y ropa | Materiales teñidos por código, sin texturas por equipo. Así funciona con los equipos que crea el jugador |
| **Coches en el garaje** | Ya están (`car3d.ts`) | Se reutilizan |

Presupuesto de descarga: unos **3 a 5 MB** del paddock, que se cargan la primera vez que entras y luego quedan en caché del service worker. Se reparten en personajes (unos 1,5 MB con Draco y texturas WebP), animaciones (unos 0,5 MB) y kit (unos 1 a 2 MB).

#### Fuentes de recursos (comprobadas el 30-11-2026)

| Qué | Licencia | Enlaces | Comentario |
|---|---|---|---|
| **Universal Base Characters** (Quaternius): 6 cuerpos base, hombre y mujer, en tres proporciones y con esqueleto humanoide | CC0 | [quaternius.com](https://quaternius.com/packs/universalbasecharacters.html) · [itch.io](https://quaternius.itch.io/universal-base-characters) | **La base elegida** |
| **Modular Character Outfits – Fantasy** (Quaternius): 12 trajes en 62 piezas compatibles con esos cuerpos | CC0 | [quaternius.com](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) · [itch.io](https://quaternius.itch.io/modular-character-outfits-fantasy) | Solo como referencia de cómo se montan las piezas: la ropa del paddock se hace aparte |
| **Universal Animation Library** (Quaternius): más de 120 animaciones | CC0 | [quaternius.com](https://quaternius.com/packs/universalanimationlibrary.html) · [itch.io](https://quaternius.itch.io/universal-animation-library) · [OpenGameArt](https://opengameart.org/content/universal-animation-library) | **Imprescindible** |
| **Universal Animation Library 2** (Quaternius): más de 130 animaciones | CC0 | [quaternius.com](https://quaternius.com/packs/universalanimationlibrary2.html) · [itch.io](https://quaternius.itch.io/universal-animation-library-2) | Opcional. La versión gratuita trae alrededor del 70 % |
| **KayKit Furniture Bits** | CC0 (la base es gratis) | [itch.io](https://kaylousberg.itch.io/furniture-bits) · [Godot Asset Library](https://godotengine.org/asset-library/asset/2125) | Interiores |
| **Kenney Furniture Kit**: 140 modelos | CC0 | [kenney.nl](https://kenney.nl/assets/furniture-kit) · [OpenGameArt](https://opengameart.org/content/furniture-kit) | Interiores |
| **Kenney City Kit (Commercial)** y **Modular Buildings** | CC0 | [kenney.nl](https://kenney.nl/assets/city-kit-commercial) · [itch.io](https://kenney-assets.itch.io/modular-buildings) | Fachadas, toldos y piezas de edificio |
| **Synty POLYGON Office Pack** | De pago (unos 40-50 $) | [Synty](https://syntystore.com/products/polygon-office-pack) · [Unity](https://assetstore.unity.com/packages/3d/props/interior/polygon-office-low-poly-3d-art-by-synty-159492) | Alternativa más pulida. **No se puede subir a este repositorio, que es público** ([licencias](https://syntystore.com/pages/licences-overview)). Necesitaría un repositorio privado de recursos |
| Garajes y pit lane de F1 en CGTrader | De pago (unos 45 $) | [garaje](https://www.cgtrader.com/3d-models/interior/other/formula-1-garage) · [pit lane](https://www.cgtrader.com/3d-models/exterior/public/f1-pitlane) · [kit de garaje](https://www.cgtrader.com/3d-models/interior/other/pitlane-garage-workshop-warehouse-gameready-kit) | Suelen ser realistas y pesados, y no casan con el estilo *low-poly*. Solo como referencia |

**Cómo llegan los archivos:** desde el entorno en la nube no se puede descargar de quaternius.com, kenney.nl ni itch.io, porque la red lo bloquea. O los descargas tú y los subes a `fuentes/paddock/`, o se permiten esos dominios en el entorno cuando llegue el bloque 2. Para empezar bastan Universal Base Characters, Universal Animation Library, KayKit Furniture Bits y Kenney Furniture Kit.

#### ✅ Decidido: los edificios con personalidad (opción E, scripts de Blender)

Por código salen bien las cosas rectas y repetidas (la fila de garajes, las vallas, las carpas). En cambio, un hospitality con terraza y cristaleras, o un interior acogedor, queda frío y de maqueta. Opciones:

| Opción | Ventajas | Inconvenientes |
|---|---|---|
| **A. Generar con IA a partir de imagen** (como los monumentos de `docs/archivo/PLAN-3D-V2.md`): Hunyuan3D (abierto), [Tripo](https://www.3daistudio.com/blog/hitem3d-vs-meshy-vs-tripo-comparison) o [Meshy](https://www.meshy.ai/de/compare) | Barato, rápido y ya probado en el proyecto | Hay que limpiar la malla y la escala, y no hay comparativas con edificios: hay que probar 2 o 3. Hace falta que pases los `.glb` o una clave de su API |
| **B. Paquete de pago** (Synty Office y City) | El aspecto más pulido y coherente | Unos 60-70 $. No puede estar en el repositorio público: haría falta un repositorio privado de recursos y descargarlos al construir |
| **C. Encargar 3 o 4 edificios** a un modelador | A medida y con estilo propio | Coste y plazos |
| **D. Todo por script en el juego** (geometría de Three.js) | Sin dependencias | Probablemente el resultado menos convincente: cajas sin biselar ni luz precalculada |
| **E. Scripts de Blender** (sin ventana, con `pip install bpy`; Blender 5.3 funciona en el entorno en la nube) | Los genero yo entero: un script de Python describe el edificio, Blender lo construye (bordes redondeados, combinaciones de formas, repeticiones, materiales de cristal y metal, sombras precalculadas en la textura) y lo exporta en `.glb` con una imagen de muestra. Se cambia en segundos tocando números, cada equipo tiene sus colores sin coste extra y se puede abrir y retocar a mano en Blender. Encaja con la arquitectura recta y de cristal de un paddock | No sirve para formas orgánicas (personas, plantas) ni para detalle artístico pintado a mano: eso sigue saliendo de los paquetes CC0 o de la IA |

**Prueba de la opción E (30-11-2026):** `scripts/paddock/prueba_hospitality.py` genera un hospitality de dos plantas con cristalera, franja y banderolas del color del equipo, terraza con barandilla de cristal, mesas y sillas, y cubierta volada. Tarda unos 30 s (render Cycles incluido), el `.glb` pesa unos 260 KB y es una primera versión de 10 minutos, sin texturas ni sombras precalculadas. El resultado convence bastante más que la geometría hecha en el juego.

**Decisión: E para todos los edificios, interiores y el mobiliario de estilo arquitectónico**, con personas, plantas y objetos orgánicos de los paquetes CC0, y la IA (A) solo para alguna pieza muy especial. Lo hace Claude según [PLAN-BLENDER.md](PLAN-BLENDER.md).

### 2. Tecnología (código nuevo)

- **`src/paddock/escena.ts`**: el renderizador, la cámara orbital de estilo Sims, la luz del cielo y la hora (reutilizando lo de `map3d.ts`), las calidades q0/q1/q2 y la carga perezosa.
- **`src/paddock/mundo.ts`**: el trazado del recinto en datos (un JSON con zonas, puertas, puntos de interés y bancos), para poder cambiarlo sin tocar código.
- **`src/paddock/navegacion.ts`**: búsqueda de caminos A* sobre una **cuadrícula de 1 m** que sale del trazado, con suavizado del camino y una forma simple de que la gente se esquive. Con un recinto plano y pequeño no hace falta una malla de navegación completa.
- **`src/paddock/personajes.ts`**: el montaje de cada personaje a partir de sus piezas, con un `AnimationMixer` por personaje. Los lejanos se actualizan a menos fotogramas (a 15 o 10 fps según la distancia) y los que están fuera de cámara se congelan. Límite de unos 12 personajes animados en q0, 25 en q1 y 40 en q2.
- **`src/paddock/agenda.ts`**: la **rutina de cada personaje según el momento del fin de semana**, al estilo de Los Sims. Ejemplos: el piloto va de la hospitality al garaje antes de los libres, el periodista ronda la sala de prensa y la plaza, el jefe rival charla en la plaza. Una máquina de estados sencilla por personaje: ir a, quedarse, hablar con, ocupado.
- **`src/paddock/interaccion.ts`**: tocar con `Raycaster` (suelo, personaje o puerta), el menú radial, las conversaciones en un **globo o hoja con opciones de respuesta** y la barra rápida.
- **`src/sim/encuentros.ts`**, la parte jugable y **pura y determinista**: dado el estado de la temporada, el momento del fin de semana y la semilla, decide quién está en el paddock, qué temas tiene cada uno y qué pasa según lo que contestes. Ejemplos:
  - el **piloto rival** con quien hay rivalidad (`morale.ts`) te pica según su carácter (`caracter.ts`),
  - el **periodista** te para con una pregunta (los temas de `vestuario.ts`); según tu respuesta cambia la moral o sale un titular,
  - el **jefe de otro equipo** suelta un rumor de mercado o tantea a uno de tus pilotos (`market.ts`),
  - **tu piloto** contento, enfadado o pidiendo cosas, según su moral,
  - **tu director técnico** te avisa de que hay una pieza lista o de que el túnel ha dado un resultado,
  - **personajes de ambiente**: mecánicos, invitados VIP, fotógrafos, comisarios.

  Sus tests irían en `tests/` y comprobarían que con la misma semilla salen los mismos encuentros y que los efectos están dentro de sus límites.
- **`src/paddock/dialogos.ts`**: los textos de los encuentros, originales y en español, siguiendo la línea de `voces.ts` (sin repetir frases y con la personalidad de cada uno).
- **Estado**: añadir `SeasonState.paddock` con lo que ya se ha hablado en este fin de semana, la reputación con la prensa y con cada jefe rival y la ropa de tu avatar. Como no importa la compatibilidad, se añade sin migración.
- **Sonido**: ambiente del paddock (murmullo, generadores, motores a lo lejos en libres, el altavoz del circuito) con `audio.ts`.

### 3. Reorganizar la interfaz (antes de nada del 3D)

Sacar cada panel de `hubs.ts`, que ahora tiene 919 líneas y mezcla pantallas, a **«salas»** independientes que se abren como hoja con `sheet()` desde cualquier sitio. Es lo que permite que el 3D, la barra rápida y el respaldo en 2D usen el mismo código.

### 4. Lo que suponen las decisiones

- **Interiores completos.** Es lo que más trabajo añade. Hace falta un kit de interiores (paredes, mesas, sillas, atril, banco de trabajo, pantallas, pizarras, nevera, sofás), cambiar de escena entre fuera y dentro (una escena por interior, cargada al cruzar la puerta) y una cuadrícula de navegación por cada interior. Las salas tienen que caber en unos 20 × 15 m para que la cámara de Los Sims funcione bien. Mientras tanto, el bloque 3 abre las salas como hoja, y los interiores llegan en su propio bloque (el 4).
- **El jefe real como avatar.** Cada jefe necesita una «ficha visual» con complexión, pelo, gafas y ropa, para que se distingan, siempre estilizados y sin parecido. La ficha sale de su nombre igual que los cascos (con `helmetSvg`), o se puede ajustar a mano en un JSON.
- **El garaje rival.** La «pista de ritmo» es una pequeña ventaja de información que se calcula en `sim/encuentros.ts`, con la misma lógica de error que la previsión del meteorólogo. Nunca revela datos exactos.
- **Fuera de temporada.** Son cuatro escenas más, que reutilizan el motor y los personajes: la gala (un salón con escenario), el test de Barcelona (el paddock con poca gente), el mercado de fichajes (oficina o hotel) y la presentación del coche (escenario con el coche en `car3d.ts` y la librea nueva). Lo que ya hacen `offSeasonScreen`, `galaHtml` y el test se abre desde esas escenas.
- **Gama alta de referencia.** El límite de personajes puede subir a unos **40 en q2**. Aun así, la prueba del bloque 1 mide también q0 en un móvil medio, para que el juego no deje de funcionar en otros móviles.

---

## Reglas para cada bloque

- **Primero el móvil en vertical**, y **todo en español**.
- **La simulación no cambia** salvo `sim/encuentros.ts` y el estado nuevo. Antes y después de cada bloque hay que comprobar que sigue saliendo lo mismo (`npx tsx scripts/finde.ts silverstone 42 --resumen`, `npx tsx scripts/finde.ts monaco 42 --resumen`) y pasar `npm test`.
- **Comprobación técnica**: `npm run check`, `npx vite build` sin errores en consola ni de WebGL, y **60 fps en q2** en el móvil de referencia (Android de gama alta) con 40 personajes, y **30 fps estables en q0** en un móvil medio.
- **Siempre se puede omitir**: cualquier menú está como mucho a 2 toques de la barra rápida, y el respaldo 2D funciona en todo momento.

---

## Estado

| Bloque | Estado | Tamaño | Alcance |
|---|---|---|---|
| 0. Salas: reorganizar la interfaz por sitios | ✅ Hecho | M | `src/ui/hubs.ts` → `src/ui/salas/*.ts`, barra rápida, respaldo 2D |
| 1. Prueba técnica: escena, un avatar, ir donde tocas y cámara | ✅ Hecho | M | `src/paddock/escena.ts`, `navegacion.ts`, `personajes.ts`, `prueba.ts` |
| 2. Recursos: personajes por piezas, animaciones y kit del paddock | ✅ Hecho | G | `scripts/prepara_personajes.py`, `public/assets/paddock/personajes/*`, licencias |
| 3. El recinto: garajes, hospitalities, prensa, plaza y puertas a las salas | ✅ Hecho | G | `src/paddock/mundo.ts`, `data/paddock.json`, `interaccion.ts` |
| 4. Interiores completos: prensa, garaje, hospitality, oficina y dirección de carrera | ✅ Hecho | G | `src/paddock/interiores.ts`, `data/interiores.json`, navegación `NAV`, `MURO_frente`, coches en garaje |
| 5. Encuentros: reglas puras, diálogos y consecuencias (rivales incluidos) | ✅ Hecho | G | `src/sim/encuentros.ts`, `src/paddock/dialogos.ts`, tests |
| 6. Vida: rutinas según el momento del fin de semana y gente de ambiente | ✅ Hecho | M | `src/paddock/agenda.ts` |
| 7. Carácter por circuito, hora, tiempo y sonido | ✅ Hecho | M | `src/paddock/entorno.ts`, `src/paddock/sonido.ts`, monumentos, biomas, focos y lluvia |
| 8. Fuera de temporada: gala, test de Barcelona, mercado y presentación del coche | ✅ Hecho | G | `src/paddock/fueraTemporada.ts`, `src/paddock/gala.ts`, `src/paddock/mercado.ts`, `data/escenas.json`, `src/ui/finTemporada.ts`, `nextSeason.ts`, `ritual.ts` |
| 9. El jefe como avatar, modo a pie y pulido | ✅ Hecho | M | `src/paddock/jefes.ts`, `data/jefes-aspecto.json`, `src/paddock/modoApie.ts`, ajuste Paddock 3D/2D y `reducedMotion` |
| 10. (Opcional) La fábrica entre carreras (las variantes de Mónaco y Las Vegas, descartadas) | 💤 Más adelante | G | — |

---

## Bloque 0 · Salas: reorganizar la interfaz por sitios (M)

Objetivo: que cada menú sea una pieza independiente que se puede abrir desde cualquier sitio, sin ningún 3D todavía. Este bloque es útil aunque al final no se hiciera el paddock.

- Crear `src/ui/salas/` con `garaje.ts`, `oficina.ts`, `hospitality.ts`, `prensa.ts`, `tablon.ts`, `direccion.ts` y `salida.ts`. Cada una exporta `abrir(nav, s)` y devuelve una hoja con los paneles que le tocan (ver la tabla de sitios).
- La lógica que ahora conecta cada panel (`wireDev`, `wireTunnel`, `wirePreseason`, `wirePrensa`…) pasa a su sala, que se vuelve a dibujar ella sola, sin redibujar toda la pantalla.
- **Barra rápida** fija abajo: «Ir al GP o a la sesión», Garaje, Oficina, Prensa, Tablón y «⋯».
- **Respaldo 2D**: la pantalla de temporada y la del fin de semana pasan a ser una cuadrícula de tarjetas, una por sala. Es la versión plana del paddock.
- Como no importa la compatibilidad, se pueden quitar los parches para partidas antiguas que hay en `seasonScreen` (por ejemplo, el `if (!s.dev && s.round === 0…)`).

**Hecho cuando** se puede jugar una temporada entera desde las salas y la barra rápida, y `npm test` pasa sin cambios en la simulación.

## Bloque 1 · Prueba técnica: escena, avatar, ir donde tocas y cámara (M)

Objetivo: comprobar en el móvil de referencia que se puede jugar y cuánto cuesta, antes de invertir en recursos.

- Suelo de prueba de 250 × 120 m con cajas en lugar de edificios.
- Un avatar provisional (el `crew_stand.glb` que ya existe, o un personaje CC0 de prueba) con dos animaciones: parado y andar.
- Cámara orbital de estilo Sims: arrastrar para mover, pellizcar para el zoom, límites del recinto y seguimiento suave del avatar.
- Tocar el suelo hace que el avatar vaya allí por A*, con un indicador en el punto de destino.
- **Prueba de carga**: 40 personajes con animación andando por puntos al azar. Medir fps, memoria y llamadas de dibujo en q0, q1 y q2.

**Hecho cuando** hay medidas en el móvil de referencia y se decide el límite de personajes de cada calidad. Si no llega, se aplica el plan B (ver «Riesgos»).

## Bloque 2 · Recursos: personajes por piezas, animaciones y kit (G)

- Elegir paquete o paquetes CC0 y apuntar la licencia en `public/assets/LICENCIA-*.txt`.
- `scripts/prepara_personajes.py` (Blender sin ventana): esqueleto único, piezas separadas por zona del cuerpo, materiales con una zona de color del equipo que se tiñe por código, compresión Draco y WebP, y un `.glb` aparte con las animaciones compartidas.
- Roles con su ropa: jefe de equipo, piloto (mono y gorra), ingeniero (auriculares y polo), mecánico, periodista (acreditación, grabadora o cámara), fotógrafo, invitado VIP, comisario y personal FIA.
- Kit del paddock por script: garaje modular de N boxes, hospitality de dos plantas con terraza, carpa, sala de prensa con atril y fondo de patrocinadores, pantallas de cronometraje, vallas, bancos y vehículos aparcados.

**Hecho cuando** todo el paddock pesa 5 MB o menos y hay una escena de muestra con los personajes de cada rol y sus animaciones.

## Bloque 3 · El recinto y las puertas a las salas (G)

- `data/paddock.json`: zonas, edificios, puertas, puntos de interés, bancos y puntos de charla, y en qué sitio va cada equipo. Los garajes van en el orden del mundial de constructores del año anterior, como en la F1 real, salvo el tuyo, que va en el centro (J4 de `PLAN-PADDOCK-JUGABILIDAD.md`).
- Puertas: tocarlas, o llegar andando hasta ellas, abre la sala (hoja) del bloque 0, con una transición corta (la cámara se acerca y la escena se difumina).
- Los garajes de los rivales también se ven, con su coche y sus colores. Se puede entrar al tuyo.
- Rótulos flotantes encima de cada sitio (por ejemplo, «Sala de prensa · 1 pregunta pendiente») con su aviso.

**Hecho cuando** todos los menús son accesibles desde el 3D y desde la barra rápida.

## Bloque 4 · Interiores completos (G)

Objetivo: entrar andando a tus edificios y que los menús salgan de los objetos que hay dentro.

- Cada interior es una escena pequeña, de unos 20 × 15 m, descrita en `data/interiores/<sala>.json`: paredes, muebles, objetos que se tocan y puntos donde se coloca la gente. Se carga al cruzar la puerta, con un fundido de menos de un segundo, y el exterior queda congelado en memoria.
- **Tu garaje:** tus dos coches con los mecánicos trabajando. La **pizarra de reglajes** abre los reglajes, los **carros de neumáticos** abren los juegos de neumáticos, el **banco de motores** abre las unidades de potencia y las **pantallas del muro** abren las tandas largas y lo que saben los ingenieros. Desde el **coche** se empieza o se simula la sesión.
- **Hospitality** (planta baja y terraza): tus pilotos, con su ánimo visible, la vitrina de trofeos (la sala de trofeos) y una mesa de reunión para cambiar de piloto.
- **Oficina técnica:** el director técnico, la mesa de planos (desarrollo), la pantalla del túnel de viento y el paquete del fin de semana.
- **Sala de prensa:** el atril, filas de periodistas y el fondo de patrocinadores. Aquí se hace la rueda de prensa del jueves y las portadas se ven en un expositor.
- **Dirección de carrera:** los comisarios, la parrilla con los cambios y las sanciones pendientes.
- Un kit de interiores por script, con la misma técnica que el kit exterior.

**Hecho cuando** todos los menús del fin de semana se abren desde un objeto de un interior, y siguen estando también en la barra rápida.

## Bloque 5 · Encuentros: reglas, diálogos y consecuencias (G)

- `sim/encuentros.ts` (pura): `encuentrosDe(s, momento, semilla)` devuelve la lista de quién te busca y por qué, con prioridades: siempre se tratan antes las preguntas de la rueda de prensa y los avisos técnicos.
- Cada encuentro tiene unas opciones de respuesta y sus **efectos pequeños**, con límites: moral, reputación con la prensa o con un jefe rival, un titular de la siguiente portada o la posibilidad de un rumor de mercado.
- **Rueda de prensa del jueves**, obligatoria y rápida: 2 o 3 preguntas. Si llega el viernes y no has ido, pierdes algo de reputación con la prensa y sale un titular.
- **Rivales:**
  - **Sus pilotos:** piques según la rivalidad y el carácter, y la opción de tantear un fichaje (que entra en el mercado de `market.ts` y `nextSeason.ts`).
  - **Sus jefes:** rumores, alianzas (por ejemplo, apoyarse en una votación) o la denuncia de una pieza ante la FIA, con un resultado sacado de la semilla y un efecto pequeño.
  - **Asomarte a su garaje:** de vez en cuando te llevas una pista con error de su ritmo o de su enfoque de reglajes, que va a «Lo que saben tus ingenieros».
- Los encuentros pendientes se marcan con un icono encima del personaje (al estilo de las burbujas de Los Sims). También se pueden ignorar, y eso también tiene consecuencias.
- Los textos van en `dialogos.ts`: originales, con la personalidad del carácter de cada uno, sin repetirse en el fin de semana y con variantes según tus resultados.
- Tests: que con la misma semilla salga lo mismo, que los efectos no pasen de sus límites y que no se repitan.

## Bloque 6 · Vida: rutinas según el momento del fin de semana (M)

- `agenda.ts`: para cada rol y cada momento (jueves, antes o después de cada sesión, domingo después de la carrera), adónde va y qué hace. Las rutinas salen de la semilla del fin de semana. El tiempo va **por momentos**: no hay reloj que corra.
- Antes de una sesión los pilotos se van a su garaje. Después de la carrera, la prensa rodea al ganador y hay celebración en el hospitality del equipo ganador.
- Si llueve, aparecen paraguas y la gente se queda bajo los toldos.
- Esquivarse sin chocar, parar a saludar y formar corrillos de 2 o 3 personas en la plaza.

## Bloque 7 · Carácter por circuito, hora, tiempo y sonido (M)

- La luz y el cielo según la hora local de cada sesión, y si es de noche (Baréin, Singapur, Las Vegas), focos.
- El monumento del circuito como fondo (con lo que ya hay en `landmarks`) y el suelo y la vegetación según el bioma.
- Lluvia en el paddock: suelo mojado, paraguas y charcos.
- Ambiente sonoro y el altavoz del circuito anunciando las sesiones.

## Bloque 8 · Fuera de temporada (G)

**8a hecho (30-11-2026, Claude):**
- **Motor de escenas** (`src/paddock/fueraTemporada.ts`, `crearVisorEscena`): un visor ligero para las escenas de Blender (`escenas/gala`, `mercado` y `presentacion`) sin montar el recinto del paddock, con la misma cámara de estilo Los Sims (arrastrar, pellizcar, rueda, girar con dos dedos o con mayúsculas), el avatar del jefe que va donde tocas, los rótulos de los `USO_` y `PUERTA_` y las calidades q0 a q2. Monta la sala con `montarInterior3D` de `interiores.ts`, que ahora también sabe montar escenas (`EscenaId`, configuración en `data/escenas.json`, destino `"salida"` en las puertas, `sinPoblar`, `sitios` y `anclaMundo`).
- **Gala** (`abrirGala3D` y la lógica pura de `src/paddock/gala.ts`): cada equipo en su mesa por el orden del mundial de constructores (el campeón en el centro de la primera fila; tu equipo siempre tiene mesa), con la gente vestida del color de su equipo, y una ceremonia con los premios de `galaOf()`: abre el campeón de constructores, cierra el piloto del año, el presentador habla, el premiado (el piloto, o el jefe en el de constructores) baja de su mesa y sube al escenario, y su mesa lo celebra. Tarjeta con cada premio («Siguiente premio», «Saltar»), resaltada si es de tu equipo. `GestorPersonajes` sabe llevar a un personaje andando a un sitio y dejarlo fijo (`llevarNpc`, `devolverNpc`, `animarNpc`).
- **Flujo:** «Empezar la temporada siguiente» (tablón de salida, barra rápida y pantalla de la temporada) pasa por `empezarFueraDeTemporada` (`src/ui/finTemporada.ts`): con el paddock en 3D y WebGL2 se abre la gala y, al salir por la puerta del salón o con «Continuar», el fin de temporada de siempre (renovaciones, mercado e invierno). Con el paddock en 2D, sin WebGL2 o si la escena no carga, se va directamente al fin de temporada (la gala sigue en la pantalla de la temporada).
- **Prueba:** `?gala=prueba` (con `&q=0|1|2` y `&equipo=<id>`). Tests en `tests/paddock-gala.test.ts`.

**8b hecho (30-11-2026, Claude):**
- **Salón del mercado de fichajes** (`abrirMercado3D` en `src/paddock/fueraTemporada.ts`, escena `escenas/mercado`): tus dos pilotos en la mesa de negociación con sus representantes enfrente, y los candidatos en los sofás y la barra (como mucho siete), vestidos con el color de su equipo (dorado los de la F2, gris los libres). Cada uno lleva un rótulo que se toca y abre su ficha: edad, ritmo, equipo, lo que pide y su cláusula, y, en tus pilotos, el contrato y la moral (con aviso si no quiere renovar o se retira).
- **Lo tanteado durante el año cuenta:** los pilotos rivales que tanteaste en los encuentros del paddock (`s.paddock.rumores`) son los primeros en venir al salón, con el rótulo resaltado (🤝 tanteado, 💬 rumor) y su interés, y también salen los primeros (y marcados) en las listas del fin de temporada, en 3D y en 2D. El sustituto que se propone solo, cuando uno de los tuyos no renueva, sigue siendo el mejor libre, como antes.
- **La mesa** (`USO_mesa_negociacion`, la puerta o «Negociar») abre el fin de temporada de siempre (renovar o cambiar pilotos, personal e invierno), que ahora tiene «← Salón» para volver al mercado. Flujo completo: «Empezar la temporada siguiente» → gala → mercado → mesa → temporada nueva. En 2D, directamente la mesa.
- `mercadoDeInvierno()` en `src/ui/nextSeason.ts` prepara los candidatos y tus pilotos sin tocar la temporada; la lógica pura (tanteos vivos, orden y reparto en el salón) está en `src/paddock/mercado.ts`.
- **Prueba:** `?mercado=prueba` (con `&q=0|1|2` y `&equipo=<id>`). Tests en `tests/paddock-mercado.test.ts`.

**8c hecho (30-11-2026, Claude):**
- **Presentación del coche** (`abrirPresentacion3D`, escena `escenas/presentacion`): el coche nuevo (el de `car3d.ts`, con la librea del equipo) gira despacio sobre la plataforma, con tus dos pilotos al lado y la prensa (periodistas y fotógrafos) delante. «Retocar la librea» (o el `USO_coche_presentacion`) deja elegir el dibujo y el segundo color y se ve en el coche al momento; al guardarla vale para toda la temporada (paddock, circuitos y repeticiones). En «crear equipo» se guarda en `equipo.librea`; en los equipos reales, en el campo nuevo `libreaPropia` de la temporada, que `gridOf()` aplica solo a tu equipo y solo cambia cómo se dibuja el coche (no la simulación: lo comprueba un test).
- **Test de Barcelona** (`abrirTestBarcelona` en `src/ui/finTemporada.ts`): el paddock de siempre en Barcelona, con poca gente y una mañana de marzo. El coche de tu garaje y la oficina técnica abren el test de pretemporada de siempre (`wirePreseason`). Se abre solo después de la presentación si el test está pendiente, y también desde el aviso del test en la pantalla de la temporada («Paddock 3D»).
- **Flujo completo de fuera de temporada:** «Empezar la temporada siguiente» → gala → mercado → mesa (fin de temporada) → temporada nueva → presentación del coche → test de Barcelona → temporada. Con el paddock en 2D o sin WebGL2, como antes: el fin de temporada en 2D y el test desde la oficina técnica.
- **Pruebas:** `?presentacion=prueba` (con `&equipo=<id>`) y, para el paddock de Barcelona, `?paddock=prueba&circuito=barcelona&hora=9:40`. Tests en `tests/paddock-presentacion.test.ts`. Capturas en `docs/blender/capturas/presentacion_3d.webp`.
- **Encuentros sueltos en las mesas de la gala (1-12-2026, Gemini):** `encuentrosGala()` en `src/paddock/gala.ts` decide de forma pura y determinista (desde la semilla de la temporada, sin `Math.random`) hasta 2 o 3 mesas con encuentro: tu piloto (según su moral), un piloto rival (pique por rivalidad o tanteo de mercado antes de abrir el salón) y un jefe rival (tensión o alianza), usando los tipos, límites de efecto (`LIMITES_EFECTO`) y `aplicarEncuentro()` de `src/sim/encuentros.ts` y los diálogos por carácter de `src/paddock/dialogos.ts`. En 3D (`abrirGala3D` en `src/paddock/fueraTemporada.ts`), se abren tocando la mesa, la persona o su burbuja (o el contador de la barra superior en móvil vertical), el asistente se levanta a saludarte al acercarte y nunca interrumpen la ceremonia de premios (`pasosGala`); en 2D o sin WebGL2 no salen. Tests en `tests/paddock-gala.test.ts` y prueba manual en `?gala=prueba` (`&q=0|1|2`, `&equipo=<id>`).

Plan original del bloque:

Usa el mismo motor, los mismos personajes y el mismo sistema de encuentros, en cuatro escenas:

- **Gala de fin de año:** un salón con escenario y mesas por equipo. Se entregan los premios (`galaHtml`/`galaOf`) con el ganador subiendo al escenario, y hay encuentros sueltos en las mesas.
- **Mercado de fichajes:** una oficina o un salón de hotel donde te reúnes con pilotos, agentes y técnicos. Ahí se resuelve lo que hoy hace `offSeasonScreen` (cambios de piloto, renovaciones), con lo que se haya tanteado durante el año.
- **Presentación del coche:** un escenario con el coche nuevo (`car3d.ts`) y la librea del año, prensa delante y tus pilotos al lado. Se puede retocar la librea (`livery.ts`).
- **Test de Barcelona:** el paddock normal con poca gente y luz de marzo. Desde el garaje se lanza el test que ya existe (`wirePreseason`).

**Hecho cuando** se puede pasar de una temporada a la siguiente entera por estas escenas, y también por las salas en 2D.

## Bloque 9 · El jefe como avatar, modo a pie y pulido (M)

- **Ficha visual de cada jefe:** complexión, pelo, gafas y ropa, sacadas del nombre como los cascos y ajustables en `data/jefes-aspecto.json`. Siempre estilizados, sin parecido. Si cambia el jefe (fichaje o interino de `market.ts`), cambia el avatar.
- Modo a pie opcional, al estilo GTA: cámara detrás del avatar y joystick virtual. Pensado sobre todo para tableta o móvil en horizontal.
- Pulido de transiciones, en Ajustes la opción «Paddock 3D o salas 2D» y respeto de `reducedMotion`.

---

## Riesgos y plan B

| Riesgo | Plan B |
|---|---|
| Con muchos personajes animados el móvil no llega a los fps | Personajes lejanos con animación precalculada en textura o como imágenes que siempre miran a cámara, y menos gente en q0 |
| No aparecen personajes CC0 que encajen con el estilo | Personajes muy estilizados, tipo maniquí, hechos por script en Blender a partir de formas básicas, con el color del equipo. Es menos bonito pero funciona |
| Ir andando a todo se hace pesado | La barra rápida y abrir el sitio con doble toque (se teletransporta) ya forman parte del diseño. Además, el jugador puede quitar el paddock por completo en Ajustes |
| `hubs.ts` está muy acoplado | El bloque 0 va primero precisamente para desacoplarlo |
| Los interiores completos multiplican el trabajo de recursos y escenas | El kit de interiores sale del mismo script que el exterior. Se empieza por el garaje, que es el que más se usa, y hasta entonces las salas se abren como hoja |
| Quedarse en un paddock vacío por falta de contenido | Los encuentros (bloque 5) son prioritarios frente al detalle visual. Sin gente que tenga algo que decirte, el paddock no aporta |

## Orden recomendado

**0 → 1 → (decidir si se sigue, según las medidas) → 2 → 3 → 5 → 4 → 6 → 7 → 8 → 9.**

Los encuentros (5) van antes que los interiores (4) porque son lo que da sentido a pasear por el paddock, y sin ellos los interiores no aportan nada. Con el bloque 3 terminado ya se puede jugar el juego entero desde el paddock, con los menús como hojas. Los interiores (4) y la temporada baja (8) son los bloques más grandes. Se pueden hacer de uno en uno: primero el garaje y luego la sala de prensa, primero la gala y luego el mercado.
