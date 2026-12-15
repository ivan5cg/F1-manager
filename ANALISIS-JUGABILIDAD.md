# Análisis de Jugabilidad · Muro de Boxes

Revisión técnica de la profundidad jugable de **Muro de Boxes** a partir del código (`src/sim/`, `src/ui/`, `src/ui/salas/` y `src/paddock/`): qué tan profundo es cada pilar, qué conviene simplificar y qué habría que apuntalar.

> **Revisado el 14-12-2026** contra el código actual. La primera versión (10-12-2026) se escribió antes de los bloques 1 a 9 del [plan de realismo en pista](docs/PLAN-REALISMO-EN-PISTA.md) y tenía varias afirmaciones que ya no se cumplen o que nunca fueron exactas. Cada punto lleva su estado:
> ✅ hecho · 🟡 a medias · ❌ sigue pendiente · ⚠️ corregido (el análisis anterior se equivocaba).

---

## 1. Veredicto general: ¿qué tan profundo es el juego?

La profundidad sigue siendo **asimétrica**, pero menos que hace cuatro días: la carrera y el fin de semana ganaron capas (duelo en tres zonas, boxes por fases, libres orientados a preguntas, asfalto que evoluciona entre sesiones, dirección de carrera) y el paddock tiene más efectos reales de los que se le atribuían. El hueco grande sigue siendo el metajuego: sin presión económica en «Equipo real» y sin objetivos.

| Pilar | Antes | Ahora | Resumen |
| :--- | :---: | :---: | :--- |
| **Carrera y estrategia en pista** (`session.ts`, `tyres.ts`, `weather.ts`, `pitwall.ts`, `strategy.ts`) | 9 | **9 / 10** | A lo anterior (física por minisector, neumáticos por eje, agua por tramo, *undercut/overcut*, averías salvables) se suman el duelo en tres zonas (bloques 3-4), las cuentas de batería según la frenada (bloque 6), las paradas por fases con cola real en la doble parada (bloque 5) y la clasificación deportiva (bloque 1). |
| **Fin de semana y preparación** (`weekend.ts`, `setup.ts`, `tunel.ts`) | 7,5 | **8 / 10** | Los libres ya se dirigen con una pregunta («¿Cuánto dura el medio?», «¿Cómo calienta el duro?», «¿Cuánto cuesta el tráfico?») y el equipo monta la tanda (bloque 9). La goma que deja el asfalto pasa de una sesión a la siguiente (bloque 7). |
| **Metajuego y multitemporada** (`season.ts`, `development.ts`, `career.ts`, `market.ts`, `powerunit.ts`, `morale.ts`) | 6 | **6 / 10** | Sin cambios: buenas bases, sin tensión externa. La directiva y sus objetivos se quitaron a propósito en noviembre de 2026 (`season.ts`, `career.ts` guardan los campos solo por partidas antiguas). |
| **Paddock 3D y capa social/política** (`src/paddock/*`, `encuentros.ts`) | 3 | **4,5 / 10** | ⚠️ Más conectado de lo que se decía: el aviso técnico cambia agarre, fiabilidad y reglajes; la denuncia a la FIA frena al rival; los tanteos abaratan la cláusula; las promesas se evalúan tras la carrera; faltar a la prensa del jueves resta reputación. Siguen sueltas la reputación con la prensa (casi) y las pistas del garaje; los titulares ya salen en la portada. |

---

## 2. Mapa de profundidad por sistemas

### A. Dónde reside la verdadera profundidad táctica
1. **Estrategia de paradas, tráfico y neutralizaciones (`pitwall.ts`, `strategy.ts`, `session.ts`)**: *undercut*/*overcut* reales, fantasmas de parada en mapa y `gapstrip`, paradas baratas bajo SC/VSC y regla de dos compuestos. Desde el bloque 5, la parada va por fases (entrada, cola si el compañero ocupa el cajón, servicio y salida) y `Session.boxWait()` alimenta a la vez la parada real, la pérdida en boxes del muro (`pitwall.pitLoss`) y la IA. La doble parada ya no carga 11-22 s fijos: el segundo coche espera solo lo que le quede al primero.
2. **Duelo en tres zonas (bloques 3-4)**: el adelantamiento se decide por aproximación, frenada y salida, con la ficha «adelantar» del muro contando con el duelo.
3. **Clima cambiante y cruces de compuesto (`weather.ts`, `tyres.ts`)**: agua por minisector (trazada vs. exterior), secado al paso de coches (`CAR_DRY = 0,0035`), degradación extrema de `I`/`W` en seco y radar con incertidumbre del meteorólogo.
4. **Ventana térmica: *graining* vs. ampollas (`tyres.ts`)**: *graining* reversible en frío, ampollas permanentes con la carcasa pasada (`+80 %` desgaste, `−4,5 %` agarre). En carrera, el equipo solo ve lo que dicen el piloto y la telemetría (`tyreFeel`), no el valor real.
5. **Gestión de averías progresivas (`session.ts`)**: `Motor: Ahorro` + `Ritmo: Conservar` pasa de abandonar en 3-4 vueltas a aguantar más de 60.
6. **Validación aerodinámica y goma elástica FIA (`development.ts`, `tunel.ts`)**: cuota ATR, `catchUpMult`, concesiones ADUO y validación en libres para detectar el 12 % de paquetes fallidos.
7. **Unidades de potencia (`powerunit.ts`)**: estirar una unidad gastada o comerse +10 puestos en un circuito favorable. *(Sigue limitado a «Crear equipo».)*

### B. Sistemas desconectados o «de cartón piedra»

| Sistema / Variable | Estado | Dónde se lee hoy | Diagnóstico |
| :--- | :---: | :--- | :--- |
| **`aviso_tecnico`** → `paddock.ajusteTecnico` | ⚠️ ✅ | `aplicarEfectosPaddockAEquipos` (`src/ui/data.ts`) y `aplicarSetupTecnicoPaddock` | Efecto real en la ronda: «arriesgar» +0,16 de agarre y ×1,15 de averías; «conservador» −0,10 y ×0,88; «validar» da 4 vueltas de reglajes. |
| **`denuncia_fia`** → `paddock.directivasFia` | ⚠️ ✅ | `aplicarEfectosPaddockAEquipos` | Con aclaración o advertencia, el rival pierde agarre unas rondas. La reputación con la prensa y las alianzas mueven el resultado. |
| **`tanteosVivos`** | ⚠️ ✅ | `src/ui/nextSeason.ts` (`factorClausulaTanteo`) | Un tanteo con interés ≥65 abarata la cláusula un 20 %, y con ≥80 un 40 %. No toca el salario ni da prioridad frente a la IA. |
| **Promesas** (prensa y pilotos) | ✅ | `evaluarPromesasTrasCarrera` (`src/ui/main.ts`) | Se evalúan después de la carrera. |
| **Plantón del jueves** | 🟡 | `verificarFaltaPrensaJueves` (`hubs.ts`) | Resta 6 de reputación con la prensa y deja un titular… que no se ve (ver abajo). |
| **`paddock.repPrensa`** | 🟡 | Probabilidad de la denuncia a la FIA | Su único efecto mecánico. No toca presupuesto ni patrocinadores. |
| **`paddock.repRivales`** y alianzas | 🟡 | Textos (`jefe_tension`, gala) y alianzas en la denuncia | No afecta a fichajes, cláusulas ni comportamiento en pista. |
| **`paddock.titulares`** | ✅ | Portada del lunes (`prensa.ts`) | Al acabar la carrera, los dos últimos se guardan en el resumen (`RaceSummary.paddock`) y salen como breves detrás de lo de tu equipo. Hecho el 15-12-2026. |
| **`paddock.pistasGaraje`** (`asomarseGarajeRival`) | ❌ | Solo se pinta en el Garaje («Pistas de los rivales») | Redundante: `rendimiento.ts` muestra el nivel de todos los coches sin ruido. |
| **Patrocinadores (`BRANDS`)** | ❌ | Solo decoración (`livery.ts`, `car3d.ts`, `map3d.ts`) | No aportan presupuesto ni objetivos. |

---

## 3. ¿Qué se puede simplificar?

### 1. Desinterponer el Paddock 3D entre cada sesión del fin de semana — 🟡
- Hay un ajuste «Paddock 3D o salas 2D» y un botón `Paddock 3D` en el fin de semana, pero el valor por defecto sigue siendo 3D (`loadPrefs().paddock ?? "3d"` en `hubs.ts`), así que el 3D se abre al volver de cada sesión.
- El salón 3D de mercado (`abrirMercado3D`) sigue sin permitir negociar dentro.
- **Propuesta:** abrir el 3D solo en los momentos con encuentros (jueves, antes de la carrera, gala) y entrar al resto en 2D, sin quitar el botón.

### 2. Unificar las dos ruedas de prensa — ❌
- Siguen dos flujos: la rueda previa a la carrera (`src/ui/vestuario.ts`, servida desde `salas/prensa.ts`) y la del jueves con periodistas (`encuentros.ts`, solo en 3D).
- La asimetría ahora es más visible: el plantón solo se comprueba al abrir el paddock 3D (`verificarFaltaPrensaJueves` en `abrirPaddock3d`). Quien juega en 2D no puede ir al jueves, pero tampoco paga el plantón; quien juega en 3D y entra tarde, sí. Y en 2D se pierden los efectos del jueves (promesas, reputación). Conviene ofrecer la prensa del jueves también en 2D.

### 3. Reducir micromanagement de bajo retorno en carrera y libres
- **Libres manuales — ✅ (bloque 9):** cada piloto tiene un botón de pregunta y otro de `Equipo`; el equipo monta la tanda larga para responderla respetando la reserva. Es la «directiva de alto nivel» que se pedía.
- **Batería (ERS) — ✅ (tanda 2):** en el modal, «Auto», «Guardar» y «Gastar». Las dos órdenes duran dos vueltas (Recargar y Ataque) y vuelven solas a «Auto» (`Car.ersHasta`, `Session.ersTactic`). Debajo siguen los cuatro modos fijos para quien quiera llevarla a mano.
- **Modo de parada — ✅ (tanda 2):** solo se eligen `Normal` y `Rápida`. En la doble parada, si tenías `Normal`, el equipo pasa solo a `Segura` (`Car.pit.mode`); la `Rápida` se respeta. La hoja de la parada dice si la salida irá con la calle libre (la rápida gana ~0,1 s de media) o con tráfico (mejor la normal, porque solo entonces se sortea la salida insegura), y avisa de la doble parada. Las cifras no cambian: `PIT_MODE_T = [0,4, 0, −0,25]`, `PIT_MODE_P = [0,02, 0,05, 0,09]` y `UNSAFE_P = [0, 0,025, 0,08]`.

### 4. Retirar mecánicas inertes y restos *legacy*
- `asomarseGarajeRival` — ❌: o se quita, o se añade incertidumbre a `rendimiento.ts` para que la pista del garaje sirva de algo.
- `devBudgetMult` en `src/ui/teamBuilder.ts` — 🟡: el creador lo sigue mostrando, aunque en partida solo lo usa `buildGrid` para partidas sin `s.dev` (antiguas).

---

## 4. ¿Qué habría que apuntalar?

### Prioridad 1 — Bugs que rompían decisiones reales (✅ arreglados el 15-12-2026)
1. **Plan invernal en «Crear equipo» — ✅:**
   `buildNextSeason` solo guardaba el agarre (`next.carry`) y `buildGrid` rehacía el resto del coche desde el técnico y el motor: se perdían la potencia, la fiabilidad, la batería, la estela y el reparto por curvas del invierno. Ahora también se guarda `next.carryCoche` (`CarryCoche` en `market.ts`): cuánto se aparta tu coche de uno recién hecho con el mismo jefe, técnico y motor. `buildGrid` lo suma. Las partidas antiguas, sin ese campo, siguen como antes.
   Efecto secundario buscado: tu coche ya no se libra del recorte uniforme de la parrilla (`normalizeGridScale`), que antes no le llegaba porque se rehacía de cero.
   Test: `tests/temporada.test.ts` (dos inviernos distintos dan coches distintos).
2. **Combustible «Exacto» y ataque automático — ✅ (`playerFight`):**
   La condición pedía más gasolina de la que había a partir del ~60 % de cada vuelta, así que la pelea se encendía y se apagaba dentro de la vuelta. Ahora mira la gasolina que sobra al ritmo normal (la misma cuenta que la casilla «Gasolina»): entra si sobran 0,3 vueltas y no sale hasta que sobra menos de 0,1. Con «Exacto» la pelea dura unas pocas vueltas y la corta la gasolina; con «Con margen», mucho más.
   Test: `tests/unidad.test.ts`. Solo afecta a tus coches con la pelea automática: los bancos de prueba no se mueven.
3. **Neumático usado en la salida y en la bandera roja — ✅:**
   `setStartTyre` y `redFlagChange` pasan `set.laps` a `planStrategy`. Test: `tests/unidad.test.ts`.

### Prioridad 2 — Exponer mejor la profundidad que YA existe (tanda 2, 15-12-2026)
1. **Controles reactivos en la tarjeta de carrera — ✅:**
   La tarjeta ya tenía una casilla de alerta por prioridad, el botón `Ahorrar` de la gasolina y `Dejar pasar`. Desde la tanda 2, la casilla de alerta lleva la orden cuando el aviso tiene arreglo, y vuelve a ser una casilla cuando la orden ya está dada:
   - **Avería** → «Cuidar»: motor Ahorro y ritmo Gestionar (Conservar si pasa del 70 %).
   - **Ampollas** o **banda muy caliente** (lo que dicen el piloto y la telemetría, `tyreFeel`) → «Cuidar»: ritmo Gestionar. Va justo después de los daños.
   - **Undercut** → «Box»: para en esta vuelta con el neumático del plan.
   - **Defensa** → «Defender», que dura hasta que pasa el peligro (el de detrás a más de 2 s) y vuelve sola a «Auto».
   - **Graining** moderado o fuerte → «Cuidar». Va después del duelo.

   El botón `Auto` de **Ritmo** (tanda 1) es la opción «Auto» del modal «Pilotos»: el ingeniero lleva el ritmo con `aiModes` y el motor sigue siendo tuyo. `Pelea` y `Motor` siguen en el modal: con las órdenes en la casilla de alerta no hacen falta en la tarjeta.
2. **Información táctica oculta:**
   - Confianza del piloto (`c.conf`) — ✅: 😎 o 😬 junto al nombre en la tarjeta y en el modal, cuando se nota (|conf| ≥ 0,25), con el % de errores de más o de menos.
   - Cuándo `Pelea: Auto` está defendiendo — ✅: en el modal, «Pelea · defiende»; en la casilla de alerta, «defendiendo».
   - Inspección de mecánicos en el selector de neumáticos — 🟡: `setLabel` marca «ampollas» en los juegos usados; el *graining* que vieron no aparece.
   - Doble parada y `pitMode` en las estimaciones del muro — 🟡: la cola de la doble parada ya entra en `pitwall.pitLoss` (bloque 5); el modo de parada no.
3. **Reglajes — 🟡:**
   - ✅ Aviso en el Garaje cuando la altura va más de medio paso por debajo de lo que cree el ingeniero: en carrera, los bordillos pueden dañar el fondo (`KERB_P`).
   - ❌ Cambiar reglajes entre tandas de libres y dar más peso a los compromisos (hoy casi siempre se acepta `proposedSetup`): exige recalibrar y mueve resultados, así que va aparte.

### Prioridad 3 — Tensión en el metajuego y sustancia en el Paddock

> **Aparcada el 15-12-2026** por decisión del dueño. Lo que queda está en `PENDIENTES.md`, «Jugabilidad · tanda 3».
1. **Unidades de potencia en «Equipo real» — ❌:** `preparePu` sigue detrás de `if (s.equipo)` en `src/ui/salas/comun.ts`.
2. **Economía mínima con consecuencias — ❌:**
   - En «Equipo real» `devContext` devuelve `left: null` y el presupuesto no depende de los salarios.
   - El suelo de 15 M (`Math.max(15, …)` en `src/ui/main.ts`) sigue amortiguando las cláusulas pagadas.
   - Ningún ajuste de presupuesto por posición en constructores, reputación ni accidentes.
   - **Objetivo anual:** la directiva se quitó a propósito en noviembre de 2026. Si se recupera algo, que sea distinto de lo que se quitó: un bono o recorte de presupuesto por acabar por encima o por debajo del rango del coche, sin despidos ni textos de la directiva.
3. **Terminar de conectar el Paddock (`src/sim/encuentros.ts`):**
   - `tanteosVivos` — ✅ cláusula; queda el salario o la prioridad frente a la IA.
   - `denuncia_fia` — ✅.
   - `aviso_tecnico` — ✅.
   - `titulares` → portada de `src/ui/prensa.ts` — ✅.
   - `repPrensa` → bono de patrocinadores — ❌ (depende del punto 2).

---

## 5. Hoja de ruta sugerida (actualizada)

1. **Parche rápido — ✅ hecho el 15-12-2026:** los tres bugs, el botón `Auto` de ritmo y los titulares del paddock en la portada.
2. **UX de carrera — ✅ hecho el 15-12-2026:** casilla de alerta con órdenes (avería, gomas, *undercut*, defensa), confianza visible, «defiende» en la pelea automática, modo de parada con la calle a la salida, batería «Guardar» y «Gastar» de dos vueltas, y aviso de altura baja en el Garaje. Quedan el *graining* en el selector de neumáticos, el modo de parada en las estimaciones del muro y los reglajes entre tandas.
3. **Flujo y metajuego:** paddock 3D solo en los momentos con encuentros, una sola rueda de prensa (con la del jueves también en 2D, para que los dos modos jueguen igual), unidades de potencia en «Equipo real», presupuesto ligado a salarios, constructores y prensa, y quitar o dar sentido a las pistas del garaje.
