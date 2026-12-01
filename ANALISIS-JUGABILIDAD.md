# Análisis de Jugabilidad · Muro de Boxes

Revisión técnica de la profundidad jugable de **Muro de Boxes** basada en el código fuente actual (`src/sim/`, `src/ui/`, `src/ui/salas/` y `src/paddock/`): qué tan profundo es cada pilar, qué conviene simplificar y qué habría que apuntalar.

---

## 1. Veredicto general: ¿qué tan profundo es el juego?

El juego presenta una **profundidad marcadamente asimétrica**: el motor de carrera y fin de semana alcanza un nivel de simulación propio de un título *hardcore* de PC (especialmente notable en una PWA móvil), mientras que el metajuego de temporada carece de presión económica/objetivos y la capa de Paddock 3D funciona sobre todo como decorado espacial con sistemas políticos desconectados.

| Pilar | Profundidad real | Resumen |
| :--- | :---: | :--- |
| **Carrera y estrategia en pista** (`session.ts`, `tyres.ts`, `weather.ts`, `pitwall.ts`, `strategy.ts`) | **9 / 10** | Física a 20 Hz por minisector, neumáticos por eje (carcasa/superficie, *graining* reversible, ampollas permanentes), agua localizada por tramo y secado por trazada, aire sucio vs. rebufo con desplazamiento lateral, *undercut/overcut* reales, averías progresivas salvables y reglamento FIA completo. |
| **Fin de semana y preparación** (`weekend.ts`, `setup.ts`, `tunel.ts`) | **7,5 / 10** | Compromiso genuino en libres entre medir desgaste de neumáticos, afinar incertidumbre de reglajes y validar paquetes aerodinámicos (con 12 % de paquetes malos). Alta tensión táctica en fines de semana con lluvia. |
| **Metajuego y multitemporada** (`season.ts`, `development.ts`, `career.ts`, `market.ts`, `powerunit.ts`, `morale.ts`) | **6 / 10** | Buenas bases (túnel ATR + validación bayesiana, concesiones ADUO, unidades de potencia, envejecimiento + F2, moral y desobediencia), pero **sin tensión externa**: no hay directiva/objetivos, ni economía dinámica (sponsors, premios por constructores, costes de accidentes), ni impacto de salarios en «Equipo real». |
| **Paddock 3D y capa social/política** (`src/paddock/*`, `encuentros.ts`) | **3 / 10** | Gran inmersión visual y buenos textos, pero más de la mitad de los sistemas que anuncia (`repPrensa`, `repRivales`, `denuncias` FIA, `titulares`, `pistasGaraje`, `rumores`) **no tienen efecto mecánico real** en la simulación. |

---

## 2. Mapa de profundidad por sistemas

### A. Dónde reside la verdadera profundidad táctica
1. **Estrategia de paradas, tráfico y neutralizaciones (`pitwall.ts`, `strategy.ts`, `session.ts`)**: *undercut*/*overcut* reales, fantasmas de parada en mapa y `gapstrip`, paradas baratas bajo SC/VSC (`pitLossUnder` ~0,2–0,5×), gestión de *double stack* (cola + `×2,2` riesgo de fallo) y regla de dos compuestos.
2. **Clima cambiante y cruces de compuesto (`weather.ts`, `tyres.ts`)**: agua por minisector (trazada vs. exterior), secado progresivo al paso de coches (`CAR_DRY = 0,0035`), degradación extrema de `I`/`W` en seco (hasta `×3,8` / `×5,5`) y radar con incertidumbre del meteorólogo.
3. **Ventana térmica: *graining* vs. ampollas (`tyres.ts`)**: apretar en frío rasga la banda (*graining* reversible que roba goma), mientras apretar con carcasa pasada de temperatura crea ampollas permanentes (`+80 %` desgaste y `−4,5 %` agarre).
4. **Gestión de averías progresivas (`session.ts`)**: bajar a `Motor: Ahorro` + `Ritmo: Conservar` reduce el avance de avería por vuelta de `0,203/v` (abandono en 3–4 vueltas) a `0,0085/v` (aguanta >60 vueltas), convirtiendo averías en decisiones reales para salvar puntos.
5. **Validación aerodinámica y goma elástica FIA (`development.ts`, `tunel.ts`)**: cuota ATR (70–120 %), `catchUpMult` (`0,82×–1,38×`), concesiones de motor ADUO (hasta `×1,45`) y validación en libres con error decreciente (`±0,11 s` → `±0,035 s`) para detectar el 12 % de paquetes fallidos.
6. **Unidades de potencia (`powerunit.ts`)**: compromiso real entre estirar una unidad gastada (pérdida de potencia + riesgo cúbico de DNF) o asumir +10 puestos de sanción en un circuito favorable para adelantar. *(Actualmente limitado solo al modo «Crear equipo».)*

### B. Sistemas desconectados o «de cartón piedra»

| Sistema / Variable | Dónde se escribe | Dónde se lee en `src/sim/` | Diagnóstico |
| :--- | :--- | :--- | :--- |
| **`paddock.repPrensa`** y plantón del jueves | `encuentros.ts`, `gala.ts` | **Ningún archivo** | 100 % cosmético; faltar a la prensa del jueves no tiene consecuencias jugables. |
| **`paddock.repRivales`** y alianzas | `encuentros.ts` | Solo elige texto futuro (`< 40` → `jefe_tension`) | No afecta a fichajes, cláusulas, votaciones ni comportamiento en pista. |
| **`paddock.denuncias` (`denuncia_fia`)** | `encuentros.ts` | **Ningún archivo** | Aunque salga «aclaración técnica», el rival conserva el 100 % de su coche. |
| **`paddock.titulares`** | `encuentros.ts` | **Ningún archivo** (`src/ui/prensa.ts` no los lee) | Código desconectado. |
| **`paddock.rumores` / `tanteosVivos`** | `encuentros.ts` | Solo ordena visualmente el `<select>` y el salón 3D | No abarata salario ni cláusula ni da prioridad frente a renovaciones de la IA. |
| **`paddock.pistasGaraje`** (`asomarseGarajeRival`) | `encuentros.ts` | **Ningún archivo** (solo 1 línea de texto en `garaje.ts`) | Redundante: `rendimiento.ts` ya muestra el *gap* exacto de todos los coches sin ruido. |
| **`aviso_tecnico` en el Paddock** | `encuentros.ts` | Solo da `+2/+3` de moral | Parece una decisión técnica, pero no toca `pkgTest`, `setup` ni `development.ts`. |
| **Patrocinadores (`BRANDS`)** | `teamBuilder.ts` | Solo textura 3D (`livery.ts`) | Puramente estético; no aporta presupuesto ni objetivos. |

---

## 3. ¿Qué se puede simplificar?

### 1. Desinterponer el Paddock 3D entre cada sesión del fin de semana
- En `src/ui/hubs.ts` (`weekendScreen`), el Paddock 3D se abre **por defecto** al volver de cada sesión (`FP1 → Paddock 3D → FP2 → Paddock 3D → FP3 → …`).
- Esto introduce **3 capas redundantes** (Paddock 3D → Interior 3D → mueble `USO_*`) que terminan abriendo exactamente la misma hoja modal 2D (`src/ui/salas/*`) ya accesible a 1 clic desde la barra inferior.
- De igual forma, el salón 3D de mercado (`abrirMercado3D`) duplica los datos de `offSeasonScreen` sin permitir negociar dentro del 3D.
- **Simplificación:** usar las Salas 2D como flujo rápido por defecto entre sesiones (o reservar el Paddock 3D para hitos como jueves, pre-carrera y gala), manteniendo siempre el botón de acceso voluntario al 3D.

### 2. Unificar las dos ruedas de prensa
- Coexisten dos sistemas paralelos que tocan moral/rivalidad vía `applyPress`: la rueda de prensa pre-carrera de `src/ui/vestuario.ts` (en `salas/prensa.ts`) y la prensa del jueves + periodistas de `src/sim/encuentros.ts` (exclusiva del 3D, lo que crea además una asimetría silenciosa frente al modo 2D).
- **Simplificación:** un único flujo de prensa accesible tanto en 2D como en 3D.

### 3. Reducir micromanagement de bajo retorno en carrera y libres
- **ERS manual (`sessionView.ts`, `strategy.ts`):** `aiErs()` decide por minisector; microgestionar el ERS dentro de un modal a 4×–16× es casi siempre peor que `Auto`. Simplificar a `Auto` + botón táctico rápido («Guardar» / «Empujar»).
- **Modo de parada (`Segura / Normal / Rápida` en `session.ts`):** `Normal` es matemáticamente dominante casi siempre. `Rápida` ahorra `0,25 s` pero añade `+4 %` de fallo (~`4,25 s` medios) y `+5,5 %` de salida insegura (`5 s` con tráfico), dando valor esperado negativo; `Segura` cuesta `+0,40 s` fijos para ahorrar `~0,13 s` esperados (solo compensa en *double stack*). O se reequilibra o se elimina del modal.
- **Libres manuales (`FP1`–`FP3`):** `practiceProgram()` ya cubre muy bien el programa respetando reservas y clima. Simplificar la intervención del jugador a directivas de alto nivel («Priorizar compuesto X», «Validar paquete», «Ahorrar blandos») en lugar de programar manualmente tandas para dos coches durante 3 sesiones.

### 4. Retirar mecánicas inertes y restos *legacy*
- Eliminar `asomarseGarajeRival` (`pistasGaraje`) mientras `rendimiento.ts` muestre datos exactos sin niebla de guerra (o añadir incertidumbre a `rendimiento.ts` si se quiere conservar).
- Limpiar el indicador *legacy* `devBudgetMult` en `src/ui/teamBuilder.ts` (muestra un multiplicador del sistema antiguo que ya no rige el desarrollo).

---

## 4. ¿Qué habría que apuntalar?

### Prioridad 1 — Bugs y huecos que rompen decisiones reales hoy
1. **Persistencia del plan invernal en «Crear equipo» (`src/ui/nextSeason.ts` vs. `src/sim/market.ts`):**
   - `buildNextSeason` ejecuta `developPlayerWinter` y calcula `myNextCar` con las elecciones de `WinterPlan` (motor/ERS, fiabilidad, bandas de curvas, resistencia), pero para `s.equipo` no guarda `myNextCar` en `next.grid` (solo extrae un escalar `carry.agarre`). Al iniciar el año siguiente, `buildGrid` reconstruye el coche desde los valores base del técnico y motor, descartando silenciosamente gran parte del desarrollo invernal.
2. **Desajuste entre combustible por defecto (`Exacto`) y `playerFight` (`src/sim/session.ts`):**
   - El jugador arranca por defecto con combustible `Exacto` (`~+0,3` vueltas de margen), pero el ataque automático en peleas (`playerFight`, activo por defecto en Ajustes) exige `>+0,8` vueltas. Sin cambiar manualmente a «Con margen» o sin SC/VSC, nunca se activa.
3. **`setStartTyre` con juegos usados (`src/sim/session.ts`):**
   - Al elegir neumático de salida en parrilla, `setStartTyre` llama a `planStrategy` con `curAge = 0` fijo, ignorando el desgaste real si el jugador monta un juego usado.

### Prioridad 2 — Exponer mejor la profundidad que YA existe en la simulación
1. **Sacar controles reactivos del modal «Pilotos» (`src/ui/sessionView.ts`):**
   - La tarjeta principal en carrera solo muestra `Ritmo` y `BOX`. Controles urgentes (`Defender`/`No pelear`, `Motor` ante una avería, `Dejar pasar`) y alertas críticas (avería `fault`, daños de alerón/fondo, *graining*/ampollas) están ocultos en un modal que tapa el mapa y la torre.
   - Exponer el botón `Auto` para **Ritmo** (`Car.autoPush` ya está implementado en `session.ts` y `strategy.ts`, pero falta en la UI).
2. **Visibilizar información táctica oculta:**
   - Mostrar la **confianza del piloto** (`c.conf`, que altera hasta ±35 % los errores).
   - Indicar en `Pelea: Auto` cuándo el piloto está defendiendo activamente (y desgastando el tren delantero).
   - Mostrar la **inspección de mecánicos** (`t.insp`, *graining*/ampollas) en el selector de neumáticos al valorar reutilizar juegos.
   - Incluir *double stack* (cola + riesgo `×2,2`) y `pitMode` en las estimaciones de `src/sim/pitwall.ts` y `muroSheet`.
3. **Hacer más interesantes los reglajes en seco (`src/sim/setup.ts`, `src/ui/salas/garaje.ts`):**
   - Permitir ajustar reglajes entre tandas dentro de `FP1–FP3` (actualmente solo en el Garaje entre sesiones).
   - Advertir en la UI del riesgo de daño permanente de fondo (`KERB_P`) cuando la altura va por debajo del óptimo.
   - En seco, la penalización cuadrática (`0,09` / `0,06` s/v) hace casi siempre trivial aceptar `proposedSetup`; dar algo más de peso a los compromisos (punta en recta vs. paso por curva y desgaste) enriquecería la decisión.

### Prioridad 3 — Dar tensión al metajuego y sustancia al Paddock
1. **Activar Unidades de Potencia (`powerunit.ts`) también en «Equipo real»:** quitar la restricción `if (s.equipo)` en `src/ui/salas/comun.ts`. Aporta gestión estratégica entre carreras con código ya probado.
2. **Economía mínima con consecuencias y objetivos ligeros:**
   - Hacer que los salarios afecten al presupuesto disponible también en «Equipo real» (hoy son 40 M fijos siempre) y revisar el suelo de `15 M` en `src/ui/main.ts` que amortigua romper contratos millonarios.
   - Vincular **posición en constructores + reputación de prensa/sponsors** a un ajuste real de presupuesto (±5–8 M en la temporada siguiente) y añadir un pequeño coste por accidentes fuertes.
   - Reintroducir un **objetivo anual ligero** calibrado al rango del coche (sin despido arbitrario) que otorgue un bono/recorte de presupuesto y moral.
3. **Conectar (o recortar honestamente) los sistemas del Paddock (`src/sim/encuentros.ts`):**
   - `tanteosVivos` → descuento real en cláusula/salario (−15–20 %) o ventana prioritaria antes de la renovación de la IA.
   - `denuncia_fia` con aclaración técnica → pequeño freno temporal al coche o siguiente paquete del rival denunciado (con coste de reputación si se desestima).
   - `aviso_tecnico` → impacto real en `pkgTest` o `setup` en vez de solo `+2` de moral.
   - `titulares` → integrarlos en la portada de `src/ui/prensa.ts`.
   - `repPrensa` → conectarla al bono anual de patrocinadores.

---

## 5. Hoja de ruta sugerida

1. **Parche rápido (alto impacto, bajo esfuerzo):** corregir los 3 bugs (`developPlayerWinter` en equipo propio, combustible vs. `playerFight`, `setStartTyre` con usados), habilitar `powerunit.ts` en equipo real y añadir el botón `Auto` de ritmo (`autoPush`).
2. **UX de carrera:** sacar alertas críticas y accesos rápidos (`Pelea`, `Motor`, `Dejar pasar`) a la vista principal sin tapar el mapa, mostrar `c.conf` y `t.insp`, y simplificar ERS manual / `pitMode`.
3. **Flujo y metajuego:** hacer el Paddock 3D contextual/opcional entre sesiones, unificar ruedas de prensa, introducir presupuesto ligado a constructores/prensa + objetivo anual ligero, y conectar los sistemas de `encuentros.ts` al motor.
