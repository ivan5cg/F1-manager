# Plan · Jugabilidad del paddock · Muro de Boxes

Este plan revisa **cómo se juega** en el paddock 3D. El recinto, los personajes, los interiores y los encuentros ya existen (`PLAN-PADDOCK-3D.md`, bloques 0 a 9 hechos). Aquí cambian el control, la cámara, la forma en que te llegan los encuentros y lo que se puede hacer allí.

Estado: **decisiones cerradas** (8-12-2026). J1 a J7 hechos: el plan está completo. Quedan los ajustes que salgan al probarlo en el móvil.

---

## Qué fallaba (diagnóstico del 8-12-2026)

| Problema | Por qué pasaba | Estado |
|---|---|---|
| Los diálogos no salen si no pulsas el botón de arriba | Los encuentros eran burbujas sobre las personas y el botón `#pdk-enc-btn` (`prueba.ts`). Nada se abría solo | ✅ Resuelto en J1: te abordan y el diálogo se abre solo |
| Te puedes perder la rueda de prensa sin enterarte | Era obligatoria, pero solo te avisaban **después** (`verificarFaltaPrensaJueves`, Prensa −4) | ✅ Resuelto en J1: te lleva sola a la sala |
| El avatar va muy lento a los sitios | Recinto de 250 × 120 m y avatar a 3,6 m/s: cruzarlo llevaba más de un minuto | ✅ Resuelto en J2 (4,5 m/s y correr a 7), J3 (viaje rápido) y J4 (todo a 45 m o menos de la plaza) |
| La vista no mete en el paddock | La cámara por defecto era orbital desde arriba; la tercera persona, opcional, y no había primera persona | ✅ Resuelto en J2: primera persona por defecto |
| No está claro para qué pasear | Casi todo lo útil estaba en los menús | En parte: J1 da sentido a pasear; el resto, con J5 a J7 |

## Decisiones (respuestas del 8-12-2026)

Estas decisiones **sustituyen** a las de «Control» y «Cámara» de `PLAN-PADDOCK-3D.md`.

| Tema | Decisión |
|---|---|
| **Papel del paddock** | **Mezcla**: los menús se abren al momento desde una barra fija, sin andar. El paddock es para pasear, para los encuentros y para el ambiente |
| **Al entrar al fin de semana** | Apareces **en el paddock**, con la barra de menús siempre a mano |
| **Cámara** | **Primera persona** por defecto. La vista orbital queda como opción |
| **Dispositivo de referencia** | **Móvil en vertical** |
| **Control** | **Joystick y arrastrar**: joystick virtual para andar y arrastrar con el otro dedo para mirar. En ordenador, WASD y ratón |
| **Ir lejos** | **Viaje rápido** con fundido a edificios y personas, y un **paddock más compacto** |
| **Encuentros** | **Te abordan**: la persona viene andando, te para y el diálogo se abre solo |
| **Si ignoras a alguien** | **Insiste y luego se va**: te sigue unos segundos llamándote y, si te alejas, se pierde el encuentro y se aplica `alIgnorar` |
| **Rueda de prensa del jueves** | **Te lleva sola**: al entrar el jueves, la jefa de prensa te aborda y te lleva a la sala. Las preguntas salen directamente |
| **Tiempo** | **Sin reloj**, como ahora: el paddock es una foto de cada momento y nada caduca mientras paseas (salvo lo de «insiste y se va») |
| **Contenido nuevo** | Espiar a los rivales, charlar con tu gente, patrocinadores y VIP, y mercado y fichajes |
| **Dinero** | **No se añade economía.** Los patrocinadores y los VIP dan reputación, moral e información (punto 6) |
| **Tu cuerpo en primera persona** | **Lo que ve una persona de sí misma**: al mirar abajo ves tu torso, tus piernas y tus pies con la ropa del equipo; tus manos aparecen al gesticular en los diálogos. La cabeza no se ve |
| **Barra rápida** | **Plegada por defecto**: una pestaña pequeña abajo; al tocarla se despliega con los sitios y «Lanzar sesión», y se recoge al elegir |
| **Fuera de temporada** | **Se queda como está** (gala, test, mercado y presentación con sus cámaras de escena) |

---

## Diseño

### 1. Entrada y estructura de la pantalla

En móvil en vertical, de arriba abajo:

```
┌───────────────────────────┐
│ ← · GP de España · ⚙      │  barra superior mínima (volver, título, ajustes)
│                           │
│     vista primera persona │  arrastrar aquí = mirar
│            ·              │  punto de mira en el centro
│   [Burbuja: Toto Wolff]   │  lo que miras se resalta y muestra su nombre
│                           │
│ (joystick)        [Usar]  │  joystick abajo a la izquierda, acción abajo a la derecha
├───────────────────────────┤
│ Garaje Oficina Hosp Prensa│  barra rápida fija: abre el menú al momento
│        ▶ Lanzar sesión    │
└───────────────────────────┘
```

- La **barra rápida** que ya existe (`barraRapidaHtml`) es la entrada principal a la gestión. Está **plegada** en una pestaña («☰ Menús · ▶ Sesión») para dejar sitio al joystick y a [Usar]. Al tocarla se despliega; tocar «Garaje» abre el menú del garaje al momento, sin andar, y la barra se vuelve a plegar.
- Desde la barra también hay un **«Ir allí»**, el viaje rápido, para quien quiera ver el sitio.
- Se quitan de la barra superior los botones de pruebas (`Roles`, `FPS`, `◎`, `🚶`) y se pasan a Ajustes o al modo de pruebas.
- El botón `#pdk-enc-btn` desaparece: los encuentros vienen a ti (punto 4). Queda solo un **contador discreto** («2 personas te buscan») que, al tocarlo, te lleva a la siguiente con el viaje rápido.

### 2. Primera persona en móvil en vertical

- **Cámara** a la altura de los ojos (≈ 1,7 m), con campo de visión de ≈ 70°. En vertical se ve poco de lado, así que se mira más girando.
- **Joystick** abajo a la izquierda, fijo y semitransparente, del tamaño del pulgar. **Arrastrar** en el resto de la pantalla gira la vista: horizontal sin límite y vertical limitado a ±35°.
- **Andar** a ≈ 4,5 m/s y **correr** a ≈ 7 m/s al llevar el joystick al borde.
- **Mirar e interactuar**: lo que queda bajo el punto de mira, a menos de ≈ 4 m, se resalta (persona, puerta, objeto) y el botón **[Usar]** cambia de texto («Hablar con Leclerc», «Entrar al garaje», «Asomarse»). Tocar directamente a una persona o una puerta también vale.
- **Una mano**: el viaje rápido y la barra rápida permiten jugar sin el joystick. Andar es opcional.
- **Mareo**: sin cabeceo al andar si `reducedMotion` está activo, giro suavizado y, en Ajustes, sensibilidad y la opción «girar a saltos de 30°».
- La **vista orbital** actual sigue en Ajustes («Cámara del paddock: primera persona / desde arriba»).

Código: `modoApie.ts` ya tiene el joystick y el cálculo de dirección. Hace falta una `calcularCamaraPrimeraPersona` y que el avatar se vea como se ve uno mismo: se oculta la cabeza (o se recorta con el plano cercano de la cámara) y la cámara va a la altura de los ojos, algo adelantada, para que al mirar abajo se vean el torso y los pies sin atravesar el modelo. Las animaciones de andar y de hablar del avatar ya existen. Los interiores ya tienen `NAV` y `MURO_frente`, pero hay que comprobar que en primera persona no se ve a través de paredes ni de techos.

### 3. Moverse: viaje rápido y paddock compacto

**Viaje rápido**
- Desde la barra rápida, el contador de encuentros o un mantener pulsado sobre un edificio lejano: fundido de ≈ 0,4 s y apareces delante de la puerta o de la persona, mirándola.
- Sin coste ni límite, porque no hay reloj.
- Con `reducedMotion`, corte directo sin fundido.

**Paddock más compacto**
- Hoy: 250 × 120 m. Objetivo: que **de la plaza a cualquier sitio importante se llegue en menos de 10 s andando** (unos 45 m).
- Propuesta: tu garaje, tu hospitality, la sala de prensa y la oficina técnica alrededor de la plaza. Los garajes y hospitalities rivales siguen en fila, pero más juntos. Se recortan el pit lane y los extremos que no se usan.
- Tu equipo siempre **en el centro**, sea cual sea su puesto en el mundial. Hoy el orden va por constructores; los rivales seguirían ordenados alrededor.
- Afecta a `data/paddock.json`, `mundo.ts` (colocación), la rejilla A* y `agenda.ts` (los puntos de rutina).

### 4. Encuentros que te abordan

Ciclo de vida de un encuentro opcional:

1. **Te busca**: al entrar en el momento, quien quiere hablar contigo se dirige hacia ti. Se escalonan: uno cada ≈ 20 a 40 s de juego, nunca dos a la vez.
2. **Te llama**: a ≈ 8 m dice tu nombre (bocadillo y sonido) y en el borde de la pantalla aparece una flecha si no lo estás mirando.
3. **Te para**: a ≈ 2 m la cámara se gira suavemente hacia esa persona y el diálogo se abre solo. El joystick se bloquea mientras dura el diálogo.
4. **Si te alejas** antes de que te pare, o cierras con «Ahora no»: **insiste** ≈ 10 s siguiéndote («Jefe, un momento…»). Si sigues lejos, se va, se pierde el encuentro y se aplica `alIgnorar`. Un aviso breve dice qué te has perdido («Sainz se ha ido molesto · Moral −1»).
5. Al **abrir un menú** de la barra o entrar en una sala, los que te buscan **esperan** (no cuenta como ignorar).

Reglas:
- Nunca te aborda nadie mientras hay un menú abierto o durante el viaje rápido.
- Los encuentros **que no son del momento**, como un periodista que pasa, siguen siendo burbujas opcionales.
- Al **lanzar la sesión** con encuentros que aún te buscan, aviso: «Hay 2 personas que quieren hablar contigo. ¿Lanzar igualmente?». Si lanzas, se pierden con `alIgnorar`.

Código: `encuentros.ts` ya decide quién te busca, su prioridad y `alIgnorar`, y eso no cambia. Lo nuevo es un **director de encuentros** en `src/paddock/` que ordena la cola, mueve al NPC (`personajes.ts` y `agenda.ts`, estado nuevo «buscar al jefe») y abre el diálogo (`abrirDialogoEncuentro` de `prueba.ts`). La parte pura, es decir el orden, el escalonado y cuándo se pierde, va en una función testeable sin DOM.

### 5. Rueda de prensa del jueves

- Al entrar al paddock el jueves, si la rueda de prensa está pendiente, **la jefa de prensa del equipo ya está a tu lado**: «Jefe, empezamos en la sala de prensa».
- Fundido y apareces **sentado en la mesa** de la sala de prensa (interior que ya existe), mirando a los periodistas. Las 2 o 3 preguntas salen una tras otra, cada una con el periodista que la hace resaltado.
- Al terminar, apareces a la salida de la sala de prensa y el paddock queda libre.
- `verificarFaltaPrensaJueves` se mantiene solo como red de seguridad (respaldo 2D o simular sin entrar al paddock).
- Se puede usar el mismo esquema para **otros actos obligatorios** que haya en el futuro (rueda de prensa del ganador, convocatoria de los comisarios).

### 6. Contenido nuevo

Por orden de lo que ya hay hecho:

| Acción | Qué haces | Qué ya existe | Qué falta |
|---|---|---|---|
| **Espiar a los rivales** | Asomarte a su garaje, escuchar una conversación en un corrillo o fotografiar una pieza. Si te ve alguien de ese equipo: reputación con ese rival −, y a veces una queja ante la FIA | `asomarseGarajeRival` (pista con posible error), corrillos de `agenda.ts`, `repRival` | Escuchar en corrillos y la foto de una pieza; la probabilidad de que te pillen según lo cerca que estés y a quién tengas de frente |
| **Charlar con tu gente** | Hablar con tu ingeniero de pista, tu jefe de mecánicos y tus pilotos en tu garaje y en tu hospitality. Dan pistas de reglaje y de estrategia (con más acierto cuanto mejor es tu equipo) o puedes motivarlos (moral +) | Encuentros `aviso_tecnico` y `mi_piloto`, «Lo que saben tus ingenieros», moral | Que estén **siempre disponibles** en tu garaje (una vez por momento) y no solo cuando te buscan |
| **Mercado y fichajes** | Reunión discreta con un piloto o un ingeniero rival en un sitio apartado (detrás de los camiones). Sube su interés y hay riesgo de rumor en la prensa | Tanteos de mercado en `encuentros.ts` y el mercado de fuera de temporada (`mercado.ts`) | Que el jugador **inicie** el tanteo (hoy solo te lo ofrecen) y que haya un sitio de reunión |
| **Patrocinadores y VIP** | Atender a invitados en tu hospitality, **sin dinero**. Según lo bien que lo hagas: reputación con la prensa (un invitado contento habla bien de ti), moral del equipo (un patrocinador que visita el garaje anima a los mecánicos) e información (un VIP bien relacionado suelta un rumor de mercado o del ritmo de un rival). Si lo haces mal o lo ignoras, titular negativo | Hospitality con interior, diálogos, `repPrensa`, moral, rumores de mercado | Personajes de invitado y su diálogo; qué tipo de invitado viene según el circuito |

Todo con **efectos pequeños y acotados** (`LIMITES_EFECTO`) y determinista por semilla.

---

## Bloques

| Bloque | Tamaño | Contenido |
|---|---|---|
| **J1. Encuentros que te abordan y prensa** ✅ | M | Director de encuentros (cola, escalonado, insistir y perder), NPC que te busca, diálogo que se abre solo, rueda de prensa automática del jueves, aviso al lanzar la sesión con encuentros pendientes. Funciona también con la cámara actual. Tests de la parte pura |
| **J2. Primera persona y controles** ✅ | M | Cámara en primera persona, joystick y arrastrar en vertical, punto de mira y botón [Usar], ajustes (cámara, sensibilidad, giro a saltos), ocultar el avatar, revisar los interiores |
| **J3. Viaje rápido y barra** ✅ | P | Fundido a puertas y personas, «Ir allí» en la barra rápida, limpiar la barra superior |
| **J4. Paddock compacto** ✅ | M | Nuevo `data/paddock.json`, tu equipo en el centro, rehacer rutinas y puntos de charla, medir tiempos de recorrido |
| **J5. Charlar con tu gente y espiar** ✅ | M | Gente siempre disponible en tu garaje y hospitality; escuchar corrillos y fotografiar piezas con riesgo |
| **J6. Mercado desde el paddock** ✅ | M | Tanteos que inicias tú, sitio de reunión, rumores |
| **J7. Patrocinadores y VIP** ✅ | M | Invitados en tu hospitality con efectos de reputación, moral e información, sin dinero |

### J1 · Hecho (8-12-2026)

- `src/paddock/abordajes.ts`: director puro (cola por prioridad, uno a la vez, primera salida a los 3 s y huecos de 20 a 40 s según la semilla; te llama a 8 m, te para a 2,2 m, insiste 10 s y se va si estás a más de 6 m; un solo «Ahora no»). Tests en `tests/paddock-abordajes.test.ts`.
- `personajes.ts`: el NPC del encuentro te persigue al trote (3,1 m/s) y se para delante. Al resolver un encuentro, los demás NPC conservan el suyo y ya no se recolocan.
- `prueba.ts`: el diálogo se abre solo al pararte; «Ahora no» sustituye a la ✕ (los obligatorios no la tienen); el botón de arriba pasa a ser un contador «👋 N». Pausa mientras hay un menú abierto, estás en un interior o en la rueda de prensa.
- Rueda de prensa del jueves: al entrar, la jefa de prensa te lleva a la sala y las preguntas salen solas; al terminar vuelves al paddock. Todavía no te sienta en la mesa.
- Al lanzar o simular la sesión desde la barra o el garaje con gente esperando, se pregunta y, si sigues, se aplica su efecto de ignorarlos (`fijarGuardaSesion` en `salas/comun.ts`).
- Para probarlo sin jugar: `?paddock=prueba&encuentros=1&momento=jueves` (o cualquier otro momento).

### J3 · Hecho (8-12-2026)

- Viaje rápido (`escena.ts`, `viajarA`): tocar un rótulo, una puerta o una burbuja a más de 14 m (`DIST_VIAJE_RAPIDO`) hace un fundido de 0,23 s y te deja a 1,2 m del sitio, mirándolo; si era una puerta, se abre al llegar. Con `reducedMotion`, corte directo. Tocar el suelo sigue siendo andar.
- El contador «👋 N» te lleva con viaje rápido hasta la persona y abre el diálogo.
- Barra rápida plegada en el paddock: solo «Lanzar sesión» y la pestaña «☰ Menús» (con punto si algún menú tiene aviso). Al elegir un menú se vuelve a plegar; desplegada, «▾ Plegar» la recoge sin elegir.
- Barra superior: «Roles» y «FPS» solo salen en la prueba técnica, no en la partida. Con J2, «🚶» pasó a ser el botón de la vista (👁 / 🚶 / 🗺); «◎» (centrar) se queda para la vista desde arriba.
- Queda fuera: el «Ir allí» dentro de la barra (los rótulos ya hacen de viaje rápido).

### J2 · Hecho (8-12-2026)

- Primera persona por defecto en la partida (`Prefs.camaraPaddock`, ajustable en la sala «Salida»). El botón de la vista arriba pasa por 👁 primera → 🚶 tercera → 🗺 desde arriba, y se guarda la elegida.
- Cámara (`modoApie.ts`, `calcularCamaraPrimeraPersona`): ojos a 1,64 m y 14 cm por delante del cuerpo, campo de visión vertical de 76° y plano cercano de 6 cm. Se empieza mirando a la plaza y los garajes.
- Tu cuerpo: se encoge el hueso de la cabeza (con pelo, gorra y gafas) y se oculta el anillo de los pies; el cuerpo gira hacia donde miras. Al mirar abajo se ven el pecho, las manos y los zapatos.
- Control: joystick para andar a 4,5 m/s, y al borde se corre a 7 m/s; arrastrar para mirar (cabeceo de −75° a +34°), con sensibilidad ajustable en «Salida» (0,5 a 2).
- Punto de mira en el centro y botón de usar a la derecha: elige lo que tienes delante (cono de 40°; a menos de 1,2 m vale cualquiera) entre puertas, objetos de los interiores, garajes rivales y personas que quieren hablar contigo («Hablar con…»). En tercera persona, lo más cercano.
- Quien te aborda y el sitio al que llegas con el viaje rápido: la cámara se gira hacia ellos.
- Queda pendiente: el giro a saltos de 30° contra el mareo (solo si hace falta al probarlo en el móvil).

### J4 · Hecho (8-12-2026)

Se acercan a la plaza los sitios a los que vas, sin cambiar el contorno del recinto (calle de boxes, pista y entorno de cada circuito siguen igual):

| Sitio (camino desde el centro de la plaza, con McLaren) | Antes | Ahora |
|---|---|---|
| Tu hospitality: la del hueco central | 80 m | 19 m |
| Tu garaje: en el centro de la fila; los rivales, en orden de constructores, alternando a los lados (`ordenarConJugadorEnMedio`) | 31 m | 24,5 m |
| Oficina técnica: tu camión, junto a tu hospitality con la puerta hacia ella (`camionJugador`); los de los rivales siguen al fondo | 57 m | 34 m |
| Sala de prensa: borde oeste de la plaza | 85 m | 39 m |
| Dirección de carrera: borde este de la plaza, mirando a ella (el quiosco se aparta) | 78 m | 43 m |

- Test nuevo en `tests/paddock-recinto.test.ts`: todo eso a 45 m o menos con varios equipos.
- La salida del paddock sigue al fondo (63 m), detrás de las hospitalities; se llega con el viaje rápido o desde la barra («Más»).
- No se ha hecho: juntar más los garajes rivales ni recortar la calle de boxes, porque tocaría el entorno de los 24 circuitos y con el viaje rápido ya no hace falta.

### J5 · Hecho (8-12-2026)

Reglas puras en `src/sim/encuentros.ts` (tests en `tests/paddock-charlas.test.ts`); se usan con el botón de usar en primera o tercera persona.

| Acción | Dónde | Efecto | Límite |
|---|---|---|---|
| 🎧 Charlar con tu ingeniero | Tu garaje | El error del reglaje baja como si dieras 3 vueltas más de libres; con el parque cerrado, solo conversación | Una vez por momento |
| 🔧 Animar a los mecánicos | Tu garaje | Moral +1 a tus dos pilotos | Una vez por ronda |
| 🏎 Hablar con tu piloto | Tu garaje o tu hospitality | Moral +2 a ese piloto; lo que dice depende de su moral | Una vez por ronda y piloto |
| 👂 Escuchar a los de un rival | Corrillos de la plaza con gente de otro equipo | Pista de su ritmo y su reglaje, con más error que asomarse. Riesgo 30 %: reputación con ellos −3 | Una vez por ronda y equipo |
| 📷 Foto a su coche | Al asomarte a un garaje rival, en el mismo diálogo | La pista más fiable (sustituye a la de asomarse). Riesgo 40 %: reputación −5 y, a veces, titular y prensa −2 | Una vez por ronda y equipo |

- Lo que sacas espiando sale en el garaje, en «Lo que saben tus ingenieros» → «Pistas de los rivales».
- Arreglos de la primera persona dentro de las salas: los ojos no atraviesan las paredes, y por la abertura del garaje se ven cielo y asfalto en vez del vacío.
- La charla con el ingeniero cambia los resultados solo si el jugador la usa: con la misma semilla y sin usarla, todo sigue igual.
- No hecho: las charlas desde las salas en 2D (solo en el paddock 3D).

### J6 · Hecho (8-12-2026)

- **Rincón discreto** (`data/paddock.json`, `rinconReuniones`): detrás de las hospitalities, entre los camiones, con un banco y su rótulo. Se llega con el viaje rápido, y al llegar (o con el botón de usar) se abre la reunión.
- **Citar a un piloto rival** (`citarParaTantear` en `src/sim/encuentros.ts`, una reunión por ronda): eliges en una lista de todos los pilotos rivales (primero los que ya tanteaste). Su interés por venir sube unos 15 puntos, ajustado por lo bueno que es tu coche frente al suyo, si está descontento (moral baja) y cómo te llevas con su equipo, más un poco de azar; queda como «tanteado».
- **Riesgo**: un 25 % de las veces se filtra. Titular en la prensa, reputación con su equipo −4 y moral −2 a tus pilotos, que se sienten amenazados.
- **Efecto en el mercado de invierno** (`factorClausulaTanteo` en `src/paddock/mercado.ts`): si lo tanteaste y su interés llega a 65, su cláusula de salida baja al 80 %; desde 80, al 60 %. Se ve en la lista de fin de temporada y en la escena del mercado («rebajada: quiere venir»). Los rumores que no son tanteos tuyos no rebajan nada.
- Tests en `tests/paddock-reuniones.test.ts`.

### J7 · Hecho (8-12-2026)

- Un **invitado de tu patrocinador** viene a buscarte el domingo antes de la carrera (encuentro `invitado_vip` en `encuentrosDe`, con el abordaje de J1). Sale de tu hospitality.
- **Según el circuito** (`VIP_POR_CIRCUITO`): una estrella de cine (Mónaco, Las Vegas, Miami, Abu Dabi, Singapur), una leyenda del automovilismo (Silverstone, Monza, Spa, Interlagos, Suzuka, Nürburgring, Imola), una campeona olímpica (Barcelona, Madrid, Melbourne, Austin, México) o la directora del patrocinador en el resto. Sin nombres de personas reales.
- **Sin dinero**:
  - Enseñarle el garaje: prensa +3, moral +1 a tus pilotos y titular.
  - Preguntarle por rumores: prensa +1 y un rumor de mercado sobre un piloto rival, que sale en la lista del mercado de invierno.
  - Saludo rápido: prensa +1.
  - Darle plantón: prensa −3 y titular.
- Textos en `dialogosTextos.ts` (`vip_*`) y tests en `tests/paddock-reuniones.test.ts`.

### Publicado

- J1, J2 y J3: PR #139, fusionada en `main` y publicada en GitHub Pages el 8-12-2026.
- J4: PR #140.

**Orden recomendado**: J1 primero, porque arregla lo que más molesta hoy (perderse la prensa y los diálogos escondidos) y no depende de la cámara. Después J3 y J2, que juntos cambian la sensación de juego. J4 cuando estén J2 y J3, para ajustar distancias ya en primera persona. Después J5, J6 y J7.

## Nota sobre el aspecto

Este plan no toca el aspecto. Si después queremos mejorar el 3D, conviene hacerlo **después de J4**, cuando el recinto compacto esté fijo.

## Riesgos

- **Mareo y control en vertical**: la primera persona con joystick en vertical puede resultar incómoda. Plan B: dejar «tocar para ir» en primera persona (tocas el suelo y vas andando) como alternativa en Ajustes.
- **Rendimiento**: en primera persona se ve más lejos a ras de suelo y entra más gente en pantalla. Hay que vigilar el recorte por frustum y el LOD de `personajes.ts` en q2 a 60 fps.
- **Encuentros pesados**: si te paran demasiado, molesta. Por eso el escalonado, el límite de uno a la vez y «Ahora no». Ajustar con partidas de prueba.
