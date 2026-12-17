# Plan · El paddock dentro del gran premio

Decidido el 17 de diciembre de 2026. Objetivo: que el paddock deje de ser un sitio de charlas sueltas y pase a ser
**donde se vive el gran premio**: la rueda de prensa del jueves, encuentros que hablan de lo que acaba de pasar,
la reunión de estrategia antes de la carrera, la zona mixta y el debrief después, y la fábrica entre carreras.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Reunión de estrategia | **Decide**: en el hospitality se fijan el plan A y el plan B de cada piloto. En la parrilla solo se ajusta lo de última hora (neumático de salida, combustible, pasar al plan B). |
| Puesta en escena | **3D escenificado**: cámara fija en un interior, personajes con turnos de palabra y mirada, y el diálogo encima. Cada escena tiene su versión en panel 2D para el modo «salas 2D» y los equipos sin WebGL2. |
| Flujo del fin de semana | **Paradas fijas + paseo libre**: rueda de prensa, reunión, zona mixta y debrief son obligatorias y te llevan solas; entre sesiones se pasea y te abordan. |
| De qué se habla | De **todo**: lo que pasó en la sesión, hilos de la temporada, el circuito y el GP, y lo que hacen los demás equipos. |
| Consecuencias | Moral, prensa e información útil, **y también en pista** (acotado, ver «Efectos en pista»). |
| Rueda de prensa del jueves | **Panel con otros jefes**: tú y 2 rivales (las tres sillas de ponente que ya tiene la sala), como la de la FIA. |
| Después de la carrera | **Zona mixta** (2-3 medios; absorbe la prensa 2D de antes de la carrera) y **debrief** con pilotos e ingenieros. El debrief **no** se hace si la carrera se simula. |
| Fábrica | **Desarrollo actual + gente**: lo de la oficina (túnel/CFD, piezas, motor, fiabilidad) por zonas, con el director técnico y los jefes de área. **Vistas fijas por zona**, sin paseo. |
| Gran premio suelto | **Solo la reunión de estrategia**. Prensa, hilos y fábrica, solo en temporada. |
| Orden | Reunión → crónica e hilos → encuentros con contexto → prensa del jueves → zona mixta y debrief → fábrica. |

## Lo que ya hay y se aprovecha

- Momentos del fin de semana (`MomentoPaddock` en `src/sim/encuentros.ts` y `src/paddock/agenda.ts`).
- Rueda de prensa del jueves (2-3 preguntas, `prensa_jueves` en `encuentros.ts`) y prensa antes de la carrera en 2D (`prensaHtml`, `src/ui/vestuario.ts`).
- Encuentros por tema con textos y carácter (`src/paddock/dialogos*.ts`), promesas y titulares.
- Interiores y escenas con cámara fija (`montarInterior3D`, `src/paddock/interiores.ts`; gala y mercado como ejemplo), turnos de palabra y mirada.
- Estrategia: `planOptions`, `TeamKnowledge`, previsión del meteorólogo (`src/sim/strategy.ts`), pantalla de parrilla.
- Moral que ya pesa en pista: ritmo (`MORAL_PACE`) y obediencia a las órdenes (`src/sim/session.ts`).
- Desarrollo: túnel/CFD, piezas, motor y fiabilidad (`src/sim/development.ts`, sala `oficina`).

## Fase 1 · Motor de escenas y reunión de estrategia

**Hecha el 17-12-2026.** Lo que hay:
- Lógica pura en `src/sim/reunion.ts` (datos, preferencias por carácter y salida, compromiso, frases y decisión) y tests en `tests/reunion.test.ts`.
- Carrera (`src/sim/session.ts`): compromiso en `disobeys` (vale 20 puntos de moral), plan B con sus disparadores (`planBCheck`, `planBFlag`, `activatePlanB`, `dismissPlanB`) y reglas entre compañeros (`hard` y `frozenMates`). Sin reunión, la carrera es la misma de antes (test).
- Fin de semana (`src/sim/weekend.ts`): `WeekendState.reunion`; `build("RACE")` monta el neumático y el plan A.
- Escena: `src/ui/reunion.ts` (guion, panel y decisiones; fichas en 2D) y `src/paddock/reunion3d.ts` (sala de reuniones de la planta baja del hospitality, sin tocar la pieza de Blender: el reparto se coloca a partir de las cuatro sillas de la mesa).
- Parada obligatoria en `nav.session("RACE")` y `nav.simulate("RACE")` (`src/ui/main.ts`).
- Parrilla y muro (`src/ui/sessionView.ts`): plan A y B marcados, nota con el compromiso y aviso «Salta el plan B» con sus botones.
- Para revisarla sin jugar un fin de semana: `?reunion=prueba` (`&equipo=`, `&circuito=`, `&semilla=`, `&modo=2d`); no guarda nada. Encuadres comprobados en el navegador en vertical (375 × 812) y en horizontal.

Rematado después (17-12-2026):
- En el paddock 3D la reunión empieza al entrar en el hospitality (opción `alEntrarInterior` de `abrirPruebaPaddock`); el rótulo del hospitality dice «Reunión» y lo avisa al llegar. En las salas 2D, el hospitality tiene el botón «Empezar la reunión». «Carrera» la sigue abriendo si no se ha hecho.
- En la reunión solo se habla de las estrategias que cuestan 60 s o menos frente a la más rápida (`MAX_DELTA`): `planOptions` da siempre una alternativa, aunque cueste minutos (en Baréin salían de +130 s y +411 s).
- El aviso del plan B en el muro, comprobado en una carrera retomada: el plan pasa de una parada a dos y el muro enseña la parada nueva. En desarrollo, la sesión está en `window.__sesion`.

Queda: medir en un móvil de verdad la fluidez de la reunión en 3D.


**1a · Motor de escenas del fin de semana** (se reutiliza en las fases 4 y 5)
- Escena = interior + reparto en sus `SITIO_*` + guion de pasos (quién habla, a quién mira, opciones).
- Cámaras fijas por paso (plano general, plano del que habla, contraplano tuyo). Panel de diálogo abajo, legible en el móvil.
- Versión 2D de la misma escena (retratos y texto) con el mismo guion: un solo guion, dos presentaciones.
- Parada obligatoria: al llegar el momento, el paddock te lleva a la escena (fundido) y no se puede salir hasta acabarla.

**1b · Reunión de estrategia** (hospitality, `antes_carrera`, también en GP suelto)
- Reparto: tú, tus dos pilotos, sus ingenieros de pista y el jefe de estrategia (sitios nuevos en la mesa del hospitality si no bastan los que hay).
- Guion:
  1. El estratega expone: meteo hasta el final con su horquilla, degradación medida en libres (con el error que queda), pérdida en boxes, parrilla y juegos que guardan los rivales cercanos.
  2. Las 2-3 opciones de `planOptions` para cada piloto, con su coste y su riesgo.
  3. Cada piloto opina según su carácter, su posición de salida y su moral (el agresivo pide el undercut; el que sale atrás, la estrategia alternativa). Su ingeniero matiza.
  4. Decides por piloto: **plan A**, **plan B** con su disparador (coche de seguridad antes de la vuelta X, lluvia, desgaste un 15 % mayor), y las **reglas de equipo** (quién tiene prioridad, no pelear hasta la vuelta X, dividir estrategias).
- Resultado: el plan se carga en la parrilla; el muro de boxes vigila los disparadores y propone pasar al plan B cuando salta uno.
- Efectos: el piloto al que haces caso gana **compromiso** con el plan; al que contradices le baja (ver «Efectos en pista»).
- Si simulas la carrera sin entrar: la reunión se hace igual (es antes de elegir Simular o Empezar); si la saltas con «que decida el equipo», el estratega elige como hoy y no hay compromiso extra.
- Parrilla: muestra el plan de la reunión; deja cambiar neumático de salida y combustible y pasar al plan B. Cambiar a un plan que nadie vio en la reunión se puede, pero baja el compromiso.

## Fase 2 · Crónica: hechos e hilos

Módulo puro y determinista (`src/sim/cronica.ts`) que da a cada escena y encuentro algo concreto de lo que hablar.

**Hecha el 17-12-2026.** Lo que hay:
- Hechos de sesión (`hechosDeSesion`, desde `Weekend.finish`, en `WeekendState.hechos`): tanda larga que gasta más o menos que la media de la parrilla con el mismo compuesto, pole (tuya o de un rival), eliminado en Q1 o Q2, quién te estorbó en tu vuelta rápida, décimas entre compañeros, victoria, podio, puntos o fuera, remontada o puestos perdidos (4 o más), abandono y su causa, sanción y por qué, parada lenta, toques, quién acaba delante entre compañeros y quién gana si no eres tú. Cada uno con su cifra, su peso y su frase.
- Hilos (`actualizarCronica`, tras cada carrera de temporada en `main.ts`, en `SeasonState.cronica`): pique entre compañeros y con un rival (rivalidades de `morale.ts`), contrato que vence este año, promesa pendiente, pieza en camino o que no rinde, racha buena o mala frente a lo esperado del coche, GP de casa (por la bandera del piloto) y primera victoria (podios sin ganar). Conservan cuándo empezaron y se cierran con su frase. Se guardan lo destacado de los 12 últimos grandes premios.
- Circuito (`rasgosCircuito`): adelantar, degradación, lluvia, carga y noche salen de los datos de cada circuito; el lema y si es callejero, de `data/cronica-circuitos.json` (los 31).
- Mundo de fuera (`mundoDeFuera`): quién ganó la última, sanciones de parrilla para la próxima, cambios de piloto y mejoras de los rivales (por el nivel del coche de `gridOf`).
- Ya lo usa la reunión de estrategia: el estratega cuenta la tanda larga de cada piloto y lo que pide el circuito, avisa de la tensión entre tus pilotos antes de la regla de equipo, y el piloto molestado en la clasificación lo recuerda.
- `npx tsx scripts/cronica.ts [equipo] [carreras] [semilla]` y `tests/cronica.test.ts`.
- Se deja para cuando haga falta: adelantamientos clave, errores en pista, vuelta rápida, paquete aerodinámico medido, denuncias ante la FIA y el hito de las 100 carreras.

- **Hechos de sesión**: registro corto que se guarda en el `WeekendState` al cerrar cada sesión: tanda larga que degradó más de lo previsto, piloto molestado en la clasificación, parada lenta, abandono y su causa, sanción, adelantamientos clave, error en pista, vuelta rápida, paquete medido, diferencia con el compañero.
- **Hilos de temporada** (en `SeasonState`, con estado, intensidad, apertura y cierre): pique entre compañeros, pique con un rival, contrato que vence, promesa abierta, pieza que no llega o no rinde, racha buena o mala, GP de casa de un piloto, hito cercano (primer podio, 100 carreras). Reglas de avance tras cada sesión y de cierre.
- **Circuito y GP**: rasgos por circuito en datos (rebufos, clasificación decisiva, degradación, lluvia habitual, carácter del GP, pilotos de casa).
- **Mundo de fuera**: mejoras de los rivales (curvas de `development.ts`), sanciones de motor, fichajes del mercado, denuncias ante la FIA.
- Herramienta `scripts/cronica.ts <semilla>`: simula una temporada y vuelca hechos e hilos por ronda, para revisar que haya variedad y que nada se repita.

## Fase 3 · Encuentros con contexto

**Hecha el 17-12-2026.** Lo que hay:
- Anclas (`src/sim/anclas.ts`, puro): de la crónica salen, por rol, los temas posibles con sus datos ya escritos (décimas, milésimas, vueltas, puestos, causa del abandono, pieza, puntos en el mundial) y su peso. Fuentes: hechos de este fin de semana (los de la última sesión pesan más; tras la carrera solo la carrera), hechos del gran premio anterior antes de rodar («en Monza…»), hilos de la temporada, el mundo de fuera (un rival que trae mejoras), el circuito y lo que guarda el paddock (promesa rota, tanteo de la carrera anterior, tu denuncia, un pacto en vigor, tu pieza nueva, el rival directo en el mundial).
- `encuentrosDe` (`src/sim/encuentros.ts`) elige un ancla por rol (ingeniero, tu piloto, piloto rival, jefe rival, periodista); **sin ancla no hay charla**. Por rol: el ingeniero con la tanda larga, la pieza que estrenas, llega o no rinde y el circuito; tu piloto con lo suyo (molestado, décimas con el compañero, eliminado, pole, resultado, abandono, remontada, toque, parada lenta, sanción, contrato, GP de casa, primera victoria, piques, rachas, promesa rota); el piloto rival que te estorbó, se tocó contigo, ganó o hizo la pole, o al que tanteaste; el jefe rival por sus mejoras, tu pieza «copiada», tu denuncia, su victoria, el pique o el mundial; el periodista por un hilo abierto o lo gordo de la sesión. La rueda de prensa del jueves es la de siempre (fase 4) y el invitado VIP lo trae el gran premio.
- Nada se repite en el fin de semana (`PaddockState.anclasRonda`; se guarda al responder o al perder la charla al lanzar la sesión) y un hilo o asunto que dura no vuelve con el mismo rol hasta pasadas 3 carreras (`anclasPrevias`, `CARRERAS_SIN_REPETIR`). Volver a mirar un momento ya resuelto da los mismos encuentros.
- Textos (`src/paddock/dialogosContexto.ts`): aperturas con los datos y variantes por carácter para tu piloto, el piloto rival y el jefe rival (detrás va su línea de siempre, con su voz y su ánimo), líneas enteras con respuestas a medida para el ingeniero y el periodista, y los recuerdos. Se dejan de usar las líneas genéricas sin dato (petición suelta, rumor de mercado inventado, sospecha de una pieza al azar, coletillas del periodista).
- Los hilos avanzan con lo que respondes: cada respuesta queda en el hilo (`Hilo.respuestas`) y lo aviva o lo calma (`AJUSTE_HILO`: +0,15 con dureza, −0,10 si lo calmas), y eso se suma a su intensidad tras la carrera (y se va olvidando). Lo que dijiste se guarda (`PaddockState.recuerdos`) y te lo recuerdan en carreras siguientes quien te lo oyó o quien saca el mismo hilo («En Monza me dijiste que estabas conmigo»), una vez por persona y gran premio.
- `npx tsx scripts/encuentros.ts [equipo] [carreras] [semilla]` vuelca las charlas de cada momento y de qué salen; `?encuentros=1` en la página de prueba del paddock trae una crónica de ejemplo. Tests en `tests/paddock-contexto.test.ts` (ningún encuentro sin dato, nada repetido en el fin de semana, misma semilla mismos encuentros, hilos y recuerdos, un fin de semana simulado de verdad).
- No toca la simulación ni los efectos: las opciones y sus límites (`LIMITES_EFECTO`) son las de antes.

Lo previsto:
- Cada encuentro se ancla a un hecho o a un hilo; si no hay ninguno que lo justifique, no sale (mejor menos charlas que charlas vacías).
- Textos con huecos para datos reales (vueltas, décimas, posiciones, nombres, pieza) y variantes por carácter; se sustituyen las líneas genéricas de `dialogosTextos.ts` que no aporten.
- Por momento: tras los libres, el ingeniero con la tanda larga; tras la clasificación, el piloto molestado o el que batió al compañero; el jefe rival por la denuncia o la pieza copiada; el periodista por el hilo abierto.
- Los hilos avanzan con lo que respondes y se recuerdan en carreras siguientes («en Monza me dijiste…»).
- Tests: ningún encuentro sin dato concreto; ningún texto repetido en el mismo fin de semana; misma semilla, mismos encuentros.

## Fase 4 · Rueda de prensa del jueves en panel

**Hecha el 17-12-2026.** Lo que hay:
- Lógica pura en `src/sim/ruedaPrensa.ts` (`ruedaDePrensa`): los dos jefes rivales los elige la crónica, por este orden: el jefe con el que estás a malas (hilo nuevo `pique_jefe`, con la relación por debajo de 40), el del equipo que denunciaste, el del piloto con el que tu piloto tiene un pique, el líder del mundial, tu rival directo en la tabla (a 30 puntos o menos), el que trae mejoras y, si no, los más cercanos en nivel de coche.
- Cada jefe contesta según su carácter (afilado, diplomático o esquivo, `caracterJefe`) y vuestra relación: con mala relación o si le denunciaste, provoca; con buena, elogia.
- El guion, de 5 a 6 preguntas: la moderadora abre; a ti, expectativas; a un rival; a ti, un hilo o lo del GP anterior (los temas de la prensa de la fase 3) o el duelo entre tus pilotos; al otro rival; a ti, la **cruzada** («¿qué le contesta a X?», sobre el que provoca); a veces el duelo; la moderadora cierra.
- Tus preguntas son encuentros `prensa_jueves` de siempre (`encuentrosDe` las da en el momento «jueves»): efectos, promesas y titulares. En la cruzada, replicar a un dardo baja hasta 12 la relación con ese jefe y puede abrir el pique entre jefes; matizar la sube.
- El pique entre jefes es un hilo de la crónica: su jefe te busca en el paddock (`ctx_jefe_guerra`), la prensa pregunta por él y vuelve a sentarse contigo el jueves siguiente.
- Escena: `src/ui/ruedaPrensa.ts` (guion y panel; fichas en 2D) y `src/paddock/ruedaPrensa3d.ts` (sala de prensa de la FIA sin pieza nueva: tú en el centro de la tarima, los rivales a los lados, la moderadora en el atril y los periodistas en sus filas; plano general y uno por quien habla). Textos de rivales, moderadora y cruzada en `src/paddock/dialogosRueda.ts`.
- Parada obligatoria: se abre sola el jueves al entrar en el fin de semana (`weekendScreen`), también en las salas 2D. «Salir» la deja sin contestar: las preguntas que quedan se pierden con su efecto en la prensa (`cerrarRuedaPrensa`) y no vuelve a abrirse en esa ronda. No hay rueda en el gran premio suelto ni en la pretemporada.
- Para revisarla sin jugar: `?rueda=prueba` (`&equipo=`, `&circuito=`, `&semilla=`, `&modo=2d`); no guarda nada. Encuadres comprobados en el navegador en vertical (390 × 844) y en horizontal. Tests en `tests/paddock-rueda.test.ts`.

Queda: medir en un móvil de verdad la fluidez de la escena (3 jefes, moderadora y hasta 20 periodistas en q2).

Lo previsto:
- Sala de prensa (`sala_prensa`): tú y 2 jefes rivales en las tres sillas `SITIO_ponente` de la mesa, el moderador en el atril y los periodistas en sus filas. No hace falta pieza nueva de Blender.
- Los dos rivales los elige la crónica: el líder, tu rival directo o el del hilo abierto.
- 4-6 preguntas: unas a ti, otras a ellos (responden con el carácter de su jefe, `dialogosJefes.ts`), y alguna cruzada («¿qué le parece lo que acaba de decir X?»).
- Sustituye a las 2-3 preguntas actuales de `prensa_jueves`.
- Efectos: titulares, reputación, moral, promesas y hilos (puede abrir un pique con un jefe rival).

## Fase 5 · Zona mixta y debrief

**Hecha el 17-12-2026.** Lo que hay:
- Al acabar la carrera de temporada se guarda lo que hace falta en `SeasonState.trasCarrera` (`prepararTrasCarrera`, `src/sim/despuesCarrera.ts`): los hechos de la carrera, cómo fue cada piloto frente al plan de la reunión (paradas, si saltó el plan B y qué se hizo), si se rompió la regla de equipo (toque entre compañeros) y si se cumplió la prioridad, y si la carrera se simuló.
- **Zona mixta** (`zonaMixta`, siempre, también si se simula): 2-3 medios detrás de la valla.
  - La tele de casa del piloto del que más se habla pregunta por su carrera (abandono, remontada, podio, puntos...).
  - La prensa escrita, por la promesa que no se cumplió, el otro piloto o el toque entre compañeros.
  - Una web, por un hilo de la temporada o por las preguntas de siempre.
  - El tono va según el resultado: tras una mala carrera, dar titular es prometer puntos para la siguiente.
- La prensa 2D de antes de la carrera (`prensaHtml`, `src/ui/vestuario.ts`) se ha quitado: sus preguntas (dos carreras sin puntos, favoritismo, piques, el segundo piloto que no arranca) son ahora las de la web en la zona mixta, y el atril de la sala de prensa queda para la previa y las portadas.
- **Debrief** (`debrief`, solo si la carrera se corrió y hubo reunión): en la sala de reuniones del hospitality con el reparto de la reunión.
  - El estratega repasa el plan contra lo que pasó: el plan B, las paradas, la regla de equipo y la prioridad.
  - Cada piloto opina según cómo le fue, su carácter y lo que pasó con el plan; su ingeniero matiza.
  - Tú contestas a cada uno (moral; con un toque entre compañeros, también el hilo del pique).
- Lo que se dice se guarda con la ronda que se corrió (`Encuentro.ronda`): las promesas se evalúan en la carrera siguiente, los hilos avanzan y te lo recuerdan en el gran premio siguiente.
- Escenas: `src/ui/despuesCarrera.ts` (guion y panel; fichas en 2D), `src/paddock/zonaMixta3d.ts` y `src/paddock/reunion3d.ts` (el debrief).
  - La zona mixta es **provisional**: se monta en el hueco libre de la sala de prensa, con la valla y el fondo de patrocinadores hechos con cajas y una textura dibujada. Falta la pieza de Blender junto al centro de medios.
- Paradas obligatorias: se abren solas al pasar de los resultados a la temporada (`nav.season`). Se pueden dejar: lo que queda se pierde con su efecto de ignorarlo. No hay ni zona mixta ni debrief en el gran premio suelto.
- Para revisarlas: `?trascarrera=prueba` (`&equipo=`, `&circuito=`, `&modo=2d`, `&simulada=1` para ver solo la zona mixta). Tests en `tests/paddock-despues.test.ts`.

Lo previsto:
- **Zona mixta** (`despues_carrera`): detrás de la valla, 2-3 medios (la tele del país de un piloto, prensa escrita, web). Preguntas sobre los hechos de la carrera, con el tono según el resultado y las promesas.
- La prensa 2D de antes de la carrera (`prensaHtml` en `src/ui/vestuario.ts`, atril de la sala de prensa) **se funde con la zona mixta**: sus preguntas y efectos pasan allí y el atril queda para la previa y las portadas.
- **Debrief** en el hospitality con el reparto de la reunión: plan contra lo que pasó (¿saltó el plan B?, ¿se cumplió la regla de equipo?), opinión de cada piloto y de su ingeniero.
- Si la carrera se simula, **no hay debrief**: la zona mixta sí se hace.
- Efectos: moral, cierre o avance de hilos, y la crónica se lleva lo que se diga a la ronda siguiente.
- Escenario nuevo: un punto de zona mixta junto al centro de medios (pieza de Blender pequeña: vallas, fondo de patrocinadores, micros).

## Fase 6 · La fábrica

- Entre carreras, desde la pantalla de temporada: plano general de la nave y un toque por zona, cada una con cámara fija y su panel:
  - **Túnel de viento y CFD**: horas ATR y reparto entre proyectos.
  - **Banco de motor**: evolución y fiabilidad de la unidad de potencia.
  - **Taller y fabricación**: piezas en curso, llegadas, presupuesto.
  - **Despacho del director técnico**: resumen y decisiones.
- Gente: el director técnico y los jefes de aerodinámica, motor y producción proponen, discuten y avisan («adelantar el paquete a Monza cuesta tanto y sube el riesgo»), atados a los hilos (la pieza que no llega).
- La parte de desarrollo de la sala `oficina` pasa a la fábrica; en el paddock la oficina se queda con lo del fin de semana (paquete por medir y montar).
- Versión 2D: la sala de la oficina de hoy.
- Activos: una nave de fábrica nueva con Blender (`scripts/blender/`), Draco y KTX2/WebP. **Pedir antes de añadir modelos grandes.**

## Efectos en pista

Todos acotados, deterministas y documentados en el commit que los meta, con recalibración (`scripts/calibra.ts`) si mueven resultados.

- **Compromiso con el plan** (fase 1): con poco compromiso, el piloto obedece peor las llamadas a boxes y las órdenes de equipo (se suma al mecanismo de obediencia por moral que ya existe).
- **Moral** (fases 3-5): por los canales que ya hay (ritmo y obediencia), con los límites de `LIMITES_EFECTO`.
- **Información** (fases 3-4): estrechar la horquilla de desgaste o de reglaje, conocer el juego que guarda un rival, aviso de fiabilidad.
- No se añaden efectos nuevos de ritmo más allá de los de la moral.

## Verificación de cada fase

- `npm run check` y los tests que toquen; `npm test` si cambia la simulación.
- Determinismo: misma semilla, mismas escenas, mismos encuentros y mismo resultado.
- Partidas guardadas: los campos nuevos de `SeasonState` y `WeekendState` son opcionales; una partida antigua carga sin errores.
- Móvil: las escenas con 6-8 personajes, sin bajar de 60 FPS en q2.
