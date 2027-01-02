// Motor de sesión: libres, clasificación (Q y SQ), sprint y carrera.
// Pasos de 0,05 s. Cada coche avanza sobre el perfil de velocidad de referencia, escalado por el
// tiempo que tardaría ÉL en ese minisector con su adherencia, potencia, resistencia y masa de ese
// instante. Aire sucio, rebufo, modo adelantamiento, tapones y adelantamientos salen de las
// distancias reales entre coches.
import { despliegaCoche, mueveCoche, type CocheSeguridad } from "./cocheSeguridad";
import { repartoBoxes, SALE_GARAJE, SALIDA_CADA } from "./cajones";
import type { TestProgram } from "./development";
import { Rng, clamp } from "./rng";
import { moralErrorK, moralPaceK } from "./morale";
import { caracterOf, type Caracter } from "./caracter";
import { Track, Minisector, msTimeAtGrip, MIN_MASS, REF_CAR } from "./track";
import { type Setup, type SessionSetup, WET_SHIFT, SETUP_Q, SETUP_GRIP } from "./setup";
import { Compound, COMPOUNDS, DRY, HiddenTyre, TyreSet, Q3_SET, newSet, applyNomination, setGrip, waterGrip, updateSet, rubberGrip, axleGrip, warmBlankets, setWear, bestWaterGrip, WET, treadT, BLISTER_T, grainT, driverRough } from "./tyres";
import { WeatherState, bandaLluvia, stepWeather, rainAt, rainAtBatch, evaporation, waterStep, windNow } from "./weather";
import { PU_WEAR, PU_ELEMENTS, type PuElemKey, puLife, puPowerLife, puPowerLoss, puHazard, puElemHazards, FAIL_LAPS } from "./powerunit";
import { Plan, type Stint, planStrategy, planWithStops, stintProfile, aiDecide, aiModes, aiErs, TeamKnowledge, practiceProgram, qualiTick, pickSet, learnFromRun, aiRedFlagTyres, practiceWeather, wrongTyresForWater, teamForecast, ruleSatisfied, NOSE_TIME, qualiCanImprove } from "./strategy";
import { paradaSegunPista } from "./pitwall";
import {
  ERA_2026,
  ERA_2027,
  eraOf,
  SESSION_NAMES,
  isRaceKind,
  isQualiKind,
  isPracticeKind,
  fmtMinSec,
  fmt,
  type Era,
  type SessionKind,
  type QPart,
  type TeamDef,
  type Librea,
  type DriverDef,
  type Entrant,
  type Loc,
  type RunPhase,
  type Pregunta,
  type LapInfo,
  type Respuesta,
  type Run,
  type FlagState,
  type EventCode,
  type DisparadorPlanB,
  type ReglaEquipo,
  type PlanBCoche,
  type ReunionSesion,
  type Ordenes,
  type LongRun,
  type ResultRow,
} from "./sessionMeta";
export {
  ERA_2026,
  ERA_2027,
  eraOf,
  SESSION_NAMES,
  isRaceKind,
  isQualiKind,
  isPracticeKind,
  fmtMinSec,
  fmt,
  type Era,
  type SessionKind,
  type QPart,
  type TeamDef,
  type Librea,
  type DriverDef,
  type Entrant,
  type Loc,
  type RunPhase,
  type Pregunta,
  type LapInfo,
  type Respuesta,
  type Run,
  type FlagState,
  type EventCode,
  type DisparadorPlanB,
  type ReglaEquipo,
  type PlanBCoche,
  type Ordenes,
  type ReunionSesion,
  type LongRun,
  type ResultRow,
};

export const PIT_DT = "__DT__";
export const PIT_SG = "__SG__";
export const PUSH_NAMES = ["Conservar", "Gestionar", "Normal", "Atacar", "Al límite"];
export const ENGINE_NAMES = ["Ahorro", "Normal", "Potencia"];
export const ERS_NAMES = ["Recargar", "Equilibrado", "Ataque", "Adelantar"];
const PUSH_GRIP = [0.983, 0.992, 1, 1.006, 1.011];
const PUSH_ENERGY = [0.74, 0.87, 1, 1.12, 1.25];
const PUSH_POW = PUSH_ENERGY.map((p) => Math.pow(p, 1.6));
const PUSH_ERR = [0.45, 0.7, 1, 1.7, 2.8];
const PUSH_FUEL = [0.96, 0.98, 1, 1.015, 1.03];
const ENGINE_POWER = [-1.6, 0, 0.9];
const ENGINE_FUEL = [0.93, 1, 1.05];
/** Resistencia extra por apartar agua (% por mm): con pista empapada se pierde velocidad punta. */
const WATER_DRAG = 12;
/** Aire sucio: pérdida máxima de agarre pegado a otro coche, en curvas que dependen de la carga
 * aerodinámica (en una chicane lenta casi no se nota; en una curva rápida, mucho). Se diluye
 * deprisa con la distancia: a 1 s ya es poca y a 1,6 s ninguna. */
const DIRTY_AIR = 0.155;
const dirtyAir = (gap: number) => (gap < 1.6 ? Math.pow(1 - gap / 1.6, 1.5) : 0);
/** Rebufo: % de resistencia que se ahorra detrás de otro coche en recta; dura más que el aire sucio. */
const TOW = 16;
/**
 * Adelantar. En cada frenada se compara la ventaja del que ataca (en segundos por vuelta) con un umbral:
 *  - agarre en aire limpio (neumáticos, coche, piloto, ritmo, daños), que es lo que da tracción y frenada;
 *  - lo que gana en la recta anterior (rebufo, modo adelantamiento, batería, motor), pasado a s/vuelta con PASS_KS;
 *  - ataque del uno contra defensa del otro.
 * Con la ventaja igual al umbral pasa una de cada dos veces; PASS_W dice lo deprisa que sube o baja a partir de ahí.
 * El umbral es el del circuito (`adelantamientos.umbral`, calibrado con su media real de adelantamientos) en su mejor
 * frenada, más PASS_ZONE por lo que le falte a la zona, y PASS_ANY fuera de las zonas (solo se pasa en cualquier curva
 * a un coche mucho más lento). Antes la dificultad del circuito recortaba la probabilidad por arriba y con dos
 * segundos de ventaja se seguía sin pasar: de ahí los trenes.
 */
const PASS_T0 = 1.6;
let PASS_W = 0.3;
export function setPassW(w: number) { PASS_W = w; }
const PASS_KS = 12;
const PASS_ZONE = 1.2;
const PASS_ANY = 2.6;
/** Hueco máximo (s) al llegar a la frenada para poder intentarlo. */
const PASS_REACH = 0.55;
let passTOverride: number | null = null;
/** Para los scripts de calibración: fuerza el umbral de adelantamiento (null: el del circuito). */
export function setPassT(t: number | null) { passTOverride = t; }
const tow = (gap: number) => (gap < 3 ? TOW * Math.exp(-gap * 1.6) : 0);
/** Reglamento: 2 h de carrera (3 h contando suspensiones); en sprint, 1 h (1,5 h contando suspensiones). */
const RACE_MAX = 2 * 3600;
const SPRINT_MAX = 3600;
/** Agua (mm) con la que la salida se hace tras el coche de seguridad, y con la que se retira. */
const WET_SC_START = 1.35;
const WET_SC_END = 1.15;
const RACE_WINDOW = 3 * 3600;
const SPRINT_WINDOW = 5400;
// bandera roja: ritmo hasta el pit-lane (fracción de la referencia y tope, m/s) y la fila del fast lane (m)
const RED_PACE = 0.55;
const RED_VMAX = 40;
const RED_Q_GAP = 9; // entre coches de la fila
const RED_HUECO = 7.2; // parados, entre centros (m): menos que la separación de la fila, para que cada uno llegue a su sitio
const RED_HUECO_T = 0.3; // y en marcha, además, este tiempo (s)
const RED_BRAKE = 25; // frenada (m/s²) con la que un coche aún puede entrar al pit-lane al salir la bandera roja
/** Fracción del agua de la trazada que aparta cada coche al pasar (a ritmo de carrera). */
const CAR_DRY = 0.0035;
const ENGINE_FAIL = [0.6, 1, 2.2];
/**
 * Diferencias entre equipos (agarre y potencia de equipos-2026.json), multiplicadas respecto al mejor: el mejor no
 * cambia (la pole está calibrada con él) y el resto se aleja. Con 1 la parrilla de Q1 cabía en 1,2 s; en 2026 son ~3,3 s
 * (2,0-4,8), con Cadillac y Aston Martin a 2,5-3,5 s del poleman.
 */
const TEAM_SPREAD = 2.6;
/**
 * Ruido de cada vuelta (fracción), aparte del de cada minisector: el de los minisectores se promedia a lo largo de la
 * vuelta y la dejaba en centésimas (σ 0,05 s); en la F1 real, en aire limpio y con el mismo ritmo, 0,2-0,3 s.
 * Se multiplica por lo irregular que es el piloto (1,25 − regularidad/100).
 */
const LAP_NOISE = 0.0065;
/**
 * En la clasificación, el ruido de cada vuelta (el de los minisectores y LAP_NOISE) se multiplica por esto: parte de
 * lo que separa a dos pilotos con el mismo coche no es azar de esa vuelta sino su forma del fin de semana (FORM en
 * weekend.ts), que sigue el domingo. Con las dos cosas, los compañeros quedan a ~0,3 s en clasificación, como en 2026.
 */
const QUALI_NOISE = 0.85;
/**
 * Modo de clasificación del motor y la batería. Solo en las vueltas lanzadas de clasificación se despliega toda la
 * energía; en el resto (carrera, tandas largas, vueltas de salida) se gestiona y la vuelta sale más lenta. La pista
 * está calibrada con la pole, así que esto no acelera la clasificación: frena todo lo demás. Va en tanto por uno del
 * tiempo de vuelta y pesa más donde se va a fondo. En carrera, ~4 % (2026: vuelta rápida / pole ≈ 1,045); en la
 * sprint, menos, porque con poca distancia apenas se gestiona.
 */
const DEPLOY_TRIM: Record<SessionKind, number> = { TEST: 0.04, FP1: 0.04, FP2: 0.04, FP3: 0.04, SQ: 0.04, Q: 0.04, SPRINT: 0.034, RACE: 0.04 };
/** Vueltas lanzadas de libres y test: sin el modo de clasificación entero y con algo más de combustible. */
const PRACTICE_PUSH_TRIM: Partial<Record<SessionKind, number>> = { TEST: 0.008, FP1: 0.01, FP2: 0.008, FP3: 0.003 };
/**
 * Evolución de la clasificación: al empezar la pista está más verde (aún sin la goma de veinte coches a fondo con
 * blandos) y los pilotos van cogiendo el límite parte a parte. Es lo que le falta a la vuelta al empezar la sesión, en
 * tanto por uno, y baja en línea recta con el reloj de las partes hasta cero al empezar la última salida: la pole
 * (calibrada con la real) no cambia. En 2026 el poleman mejora 0,8-1,7 s de Q1 a Q3. Pesa más en curva que en recta.
 */
const QUALI_EVO: Partial<Record<SessionKind, number>> = { Q: 0.0175, SQ: 0.011 };
const QUALI_EVO_END = 180;
/**
 * Goma que deja cada vuelta en libres (en clasificación y carrera, 0,0009). Los libres tienen ahora ~60 vueltas por
 * piloto en vez de ~36, y con la goma de antes la pista llegaba a la clasificación con el tope (la pole salía 0,45 s más
 * rápida que la real con la que está calibrada). Así llega con la misma goma que antes.
 */
const RUBBER_FP_LAP = 0.00054;
/**
 * Neutralizaciones: lo que dura una vuelta con el virtual, con el coche de seguridad y la del que va a por el grupo
 * con él, en veces la vuelta de referencia. Cada circuito tiene un tope de velocidad que da eso: por encima se va a la
 * velocidad del tope y por debajo, como en verde. Así se pierde en recta y casi nada en las curvas lentas, como con el
 * delta del virtual y detrás del coche de seguridad. Antes se iba al 60 % (virtual) o al 50-62 % (coche de
 * seguridad) de la velocidad en todo el circuito, y la vuelta duraba 1,6 y 1,9 veces la verde (real ~1,3 y ~1,4).
 */
// (lo que se pide es algo menos que lo que sale: con el acordeón del grupo y las frenadas, la vuelta medida en el banco
// queda ~0,07 por encima; así sale ~1,33 con el virtual y ~1,42 con el coche de seguridad)
// (el que va a por el grupo con pista libre va cerca del ritmo de carrera, sin las puntas de recta; con 1,2 salía a casi
// el mismo ritmo que el grupo y no lo alcanzaba en todo el periodo. Donde está el incidente se levanta: ver `moveCar`)
const NEUTRAL_LAP = { vsc: 1.26, sc: 1.35, chase: 1.06 };
/** Con el coche de seguridad, a qué hueco (s) del de delante se le copia el ritmo y en cuántos segundos antes se va levantando. */
const SC_JOIN = 1, SC_JOIN_EASE = 1.5;
/** Con el coche de seguridad, lo que se frena y se acelera como mucho al cambiar de tope (m/s²). */
const SC_BRAKE = 30, SC_ACCEL = 15;
/** Límites físicos continuos en pista (m/s²): frenada fuerte (~5,9 g) y aceleración máxima (~2,0 g). */
const PHYS_BRAKE = 58, PHYS_ACCEL = 20;
/**
 * Gomas detrás del coche de seguridad: la energía que se les mete rodando (frente a la de carrera) y, si se calientan con
 * eses, frenazos y acelerones, los grados de más, cuánto más se gastan y la gasolina frente a la vuelta de carrera. La
 * carcasa tarda ~1 minuto en coger el calor: calentar pronto no da más agarre al relanzar, solo gasta más goma.
 */
const SC_CARE_E = 0.35, SC_WARM_T = 28, SC_WARM_WEAR = 2.2, SC_CARE_FUEL = 0.5, SC_WARM_FUEL = 0.6;
/**
 * Órdenes condicionales: vueltas que tienen que llevar las gomas para adelantar la parada, a cuánto tiene que seguirle
 * el que para para cubrirle (s) y cuántas vueltas se adelanta la parada como mucho por cubrir.
 */
const ORDEN_MIN_SC = 8, ORDEN_HUECO = 4, ORDEN_ADELANTA = 10;
/** De los errores en curva, cuántos acaban contra las barreras (en seco). */
const CRASH_P = 0.11;
/**
 * Escapatoria (fase 4): el error acaba contra las barreras más a menudo sin escapatoria (urbanos, muro) y menos con
 * mucha: × (1,5 − escapatoria/26) / RUNOFF_NORM, que de media en los sitios donde se cometen los errores es 1 (así
 * hay los mismos accidentes en total, repartidos según el circuito). En la grava (más de 8 m) el fondo se rompe más a
 * menudo (× 1,5) y sin escapatoria (menos de 3 m), menos (× 0,55): de media, igual.
 */
const RUNOFF_NORM = 1.2;
/** Al salirse de pista: hasta dónde se va por fuera (fracción de la media anchura; 1 es el borde) y cuánto tarda. */
const OFF_WIDE = 1.35, OFF_T = 2.5;
/**
 * Toques (fase 4). La tirada de siempre decide que habrá toque; desde ahí, el que se mete en el sitio del otro (el que
 * ataca o, si cierra la puerta tarde, el que defiende) va hacia él hasta que se tocan de verdad (a lo largo y a lo
 * ancho). Si en TOUCH_T s no llegan a juntarse, se tocan igual. Lo fuerte que es sale de la velocidad con la que se
 * juntan (TOUCH_KL por m/s a lo ancho y TOUCH_KS a lo largo), centrado en TOUCH_MEAN para que el reparto de
 * consecuencias (alerón, pinchazo, largos, accidente) quede de media como antes.
 */
const TOUCH_T = 2.5, TOUCH_KL = 0.12, TOUCH_KS = 0.03, TOUCH_MEAN = 0.4, TOUCH_SHIFT = 0.35;
const CAR_LEN = 5.6, CAR_W = 1.9;
/** Salida (fase 4): a qué distancia del centro va cada fila de la parrilla (fracción de la media anchura). */
const GRID_SIDE = 0.45;
/**
 * Fase 5. Banderas azules: el doblado se aparta de la trazada (BLUE_OFF) y el que dobla sigue casi por ella (BLUE_ON).
 * Boxes: PIT_APPROACH m antes de la entrada, el que va a parar se pone del lado de boxes (PIT_SIDE). Coche de
 * seguridad: en fila, haciendo eses para calentar las gomas (SC_WEAVE de amplitud, cada SC_WEAVE_T s); los doblados
 * que se desdoblan pasan por un lado (UNLAP_SIDE). El que dobla espera detrás hasta BLUE_ESPERA s a que se aparten.
 */
const BLUE_OFF = 0.7, BLUE_ON = 0.1, BLUE_ESPERA = 4, PIT_APPROACH = 300, PIT_SIDE = 0.7, SC_WEAVE = 0.35, SC_WEAVE_T = 3.5, UNLAP_SIDE = 0.6;
/** Probabilidad de pisar fuera de los límites en cada curva rápida de carrera (al ritmo normal). */
const TL_P = 0.0011;
/** Probabilidad de dañar el fondo en un bordillo por cada paso de altura por debajo de lo que pide el circuito. */
const KERB_P = 0.00003;
/** Segundos que necesita el piloto para reaccionar a la orden de parar (si llega más tarde, para en la siguiente). */
const PIT_REACT = 2.5;
const PIT_DECIDE = 350; // m antes de la entrada del pit-lane
/** Parada segura, normal y rápida: segundos de más (o de menos), probabilidad de que salga mal y de salida insegura. */
const PIT_MODE_T = [0.4, 0, -0.25];
const PIT_MODE_P = [0.02, 0.05, 0.09];
const UNSAFE_P = [0, 0.025, 0.08];
/** El tiempo base del equipo es el indicador de destreza de sus mecánicos. */
export function riesgoParada(segundos: number, modo: number, doble: boolean): number {
  return PIT_MODE_P[modo] * clamp(1 + (segundos - 2.4) * 1.6, .6, 1.5) * (doble ? 2.2 : 1);
}

/** Velocidad simulada en la línea. Una activación tardía del limitador deja hasta 5 km/h de exceso. */
export function velocidadEntrada(limite: number, regularidad: number, ritmo: number, dado: number): number {
  const riesgo = .004 * clamp(1 + (85 - regularidad) / 35, .5, 2) * Math.sqrt(PUSH_ERR[ritmo]);
  return limite + (dado < riesgo ? .5 + 4.5 * (1 - dado / riesgo) : 0);
}

/** Instantes en que otros coches pasan frente al cajón, relativos al fin del servicio.
 * Reservar espacio para acelerar y dejar pasar la cola completa si no hay hueco. */
export function esperaTrafico(pasos: number[], modo: number): number {
  const antes = [1.35, 1.15, 1][modo], despues = [.55, .45, .4][modo];
  let espera = 0;
  for (const t of pasos.sort((a, b) => a - b)) {
    if (t > espera + antes) break;
    espera = Math.max(espera, t + despues);
  }
  return espera;
}
export const PIT_MODE_NAMES = ["Segura", "Normal", "Rápida"];
/** Averías que avisan: lo que ve la telemetría. Las que no están aquí rompen de golpe. */
const FAULT_SIGNS: Record<string, string> = {
  motor: "temperatura de agua y aceite muy alta",
  "unidad de potencia": "la unidad de potencia pierde presión de aceite",
  "turbo (TC)": "el turbocompresor pierde presión de soplado",
  "escape (EXH)": "fuga en el sistema de escape",
  "electrónica (PU-CE)": "fallo en la centralita electrónica",
  "MGU-K": "el MGU-K se está calentando",
  batería: "la batería se calienta demasiado",
  "caja de cambios": "la caja de cambios pierde presión: los cambios van lentos",
  hidráulica: "la presión hidráulica está bajando",
  frenos: "temperatura de frenos muy alta, el disco se está gastando",
};
/** Lo que avanza una avería por vuelta, y cuánto según el modo de motor (Ahorro, Normal, Potencia) y el ritmo. */
const FAULT_GROW = 0.07;
const FAULT_ENGINE = [0.22, 1, 2];
const FAULT_PUSH = [0.55, 0.75, 1, 1.2, 1.45];
/** Ritmo de más (fracción de agarre) con la confianza a tope (y de menos por los suelos). */
const CONF_PACE = 0.0015;
/** Grados que gana cada compuesto en la vuelta de formación (con 25 °C de asfalto). */
const FORMATION_GAIN: Partial<Record<Compound, number>> = { S: 17, M: 13, H: 9, I: 12, W: 10 };
/** Rivalidades: cuando pelean entre ellos, ninguno levanta (más toques). */
const RIVALS = [["VER", "ANT"], ["ANT", "RUS"], ["VER", "NOR"], ["VER", "HAM"], ["VER", "RUS"], ["VER", "LEC"], ["NOR", "PIA"], ["LEC", "HAM"], ["ALO", "HAM"], ["GAS", "OCO"]];
const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const rivals = (a: Car, b: Car) => RIVALS.some(([x, y]) => (a.d.abrev === x && b.d.abrev === y) || (a.d.abrev === y && b.d.abrev === x));
/**
 * Posición lateral (fase 1): a cuántos metros del de delante se aparta uno (1,3 coches), cuánto (fracción de la media
 * anchura) se aparta él y cuánto cede el de delante, lo deprisa que se mueve (s) y hasta dónde puede llegar.
 */
// libres y clasificación: sitio a los lados para ponerse al lado de otro (m), lo que tarda en dejarlo a distancia y, al
// salir de boxes, cuánto va por su lado (m), el hueco que espera (s del que llega; m del que va delante) y lo que espera
const SITIO = 2.2, SALE_LADO = 120, SALE_HUECO = 0.6, SALE_DELANTE = 12, SALE_ESPERA = 5, LADO_A_LADO = 9, SALE_APARTADO = 0.45, GIRO_LADO = 0.1;
const LAT_CLOSE = 5.6 * 1.3, LAT_SIDE = 0.4, LAT_YIELD = 0.3, LAT_TAU = 0.7, LAT_MAX = 0.82;
/** Segundos de antelación con los que se aparta según lo deprisa que se acerca, y lo deprisa que se mueve si va pegado. */
const LAT_LOOK = 1.4, LAT_TAU_QUICK = 0.18;
/** Cinemática 2D lateral (rumbo relativo ψ): ángulo máximo normal/salida (rad) y tasa de giro (rad/s). */
const PSI_MAX = 0.28, PSI_MAX_OFF = 0.42, PSI_RATE = 2.0, PSI_RATE_QUICK = 3.8;
/** Límites físicos laterales en pista: velocidad (m/s) y aceleración (m/s²) normal, rápida y en salida de pista. */
const LAT_VMAX = 4.2, LAT_VMAX_QUICK = 6.5, LAT_VMAX_OFF = 14;
const LAT_ACCEL = 9, LAT_ACCEL_QUICK = 16, LAT_ACCEL_OFF = 24;
/**
 * Estela del de delante según el lado (fase 2): a cuántos metros de su eje queda e^-1 del aire sucio (WAKE_DIRTY) y del
 * rebufo (WAKE_TOW, que es más ancho). Justo detrás se lleva todo; a un coche de lado, bastante menos.
 */
const WAKE_DIRTY = 3.5, WAKE_TOW = 4.5;
const wake = (dl: number, w: number) => (dl === 0 ? 1 : Math.exp(-((dl / w) ** 2)));
/**
 * Fuera de la trazada: fracción de agarre que se pierde en una curva (con su sensibilidad al agarre) yendo por el borde
 * de la pista, en lugar de por la trazada; crece con el cuadrado de lo que se aparta. Con la pista engomada pesa más
 * (fuera de la trazada no hay goma y sí gravilla de neumático).
 */
const OFFLINE_GRIP = 0.035;
/**
 * Respirar aire limpio: el que va a menos de BREATHE_GAP s de otro, al llegar a una curva rápida que depende de la carga
 * (aero · sensibilidad al agarre > BREATHE_MIN, unos 50 m por delante), se abre LAT_BREATHE (fracción de la media
 * anchura) hacia el centro de la pista. Pierde algo de trazada y gana aire.
 */
const BREATHE_GAP = 1.0, BREATHE_MIN = 0.25, LAT_BREATHE = 0.25, BREATHE_AHEAD = 50;
/**
 * Lo que se rebaja el umbral de adelantamiento de cada circuito (s/vuelta) para que, con la estela según el lado, el
 * coste de salirse de la trazada, el duro usable en pistas frías y el modo adelantamiento con coste de batería, el
 * volumen de adelantamientos siga calibrado a 2026 (~55-65 en seco).
 */
const PASS_LAT = -0.45;
/**
 * Adelantar como maniobra (fase 3). El que ataca se pone a un lado (MV_SIDE, fracción de la media anchura): por el
 * interior de la curva o, si el de delante le cierra el interior, por fuera. El de delante se aparta un poco hacia el
 * otro lado (MV_YIELD) o tapa el interior (MV_COVER). Si el intento no sale, a los MV_FAIL_T s el que ataca vuelve
 * detrás; la maniobra se da por acabada a los MV_MAX_T s o cuando uno le saca MV_CLEAR m al otro.
 */
const MV_SIDE = 0.55, MV_YIELD = 0.3, MV_COVER = 0.5, MV_FAIL_T = 1.4, MV_MAX_T = 6, MV_CLEAR = 9;
/** Lo deprisa que pierde su tiempo (fracción de la velocidad) el que está siendo adelantado: el resto, 0,6. */
const MV_DELAY_RATE = 0.1;
/**
 * Duelo en tres zonas (bloque 3 de PLAN-REALISMO-EN-PISTA.md). El que ataca decide
 * DUEL_DEC m antes de empezar a frenar: se compromete si a la entrada de la curva tendrá el morro al menos DUEL_OV_GO m
 * por delante de la trasera del otro (DUEL_OV_TRY si iba con menos ganas) y, si no, espera. Comprometido, gana en la
 * frenada una fracción de su longitud (DUEL_LATE más DUEL_LATE_ADV por cada s/vuelta de ventaja, hasta DUEL_LATE_MAX);
 * el que tapa el interior frena antes (DUEL_COVER). En la curva, cada uno va por su radio: por dentro, más corto pero más
 * lento (√((R−δ)/R)); por fuera, a la velocidad de la trazada pero con más camino. La velocidad mínima se recupera en
 * DUEL_EXIT m a la salida. Por fuera de una curva lenta hace falta más solape (DUEL_OV_OUT · DUEL_R_SLOW / R m).
 * El duelo acaba cuando los dos han pasado la salida y están a más de 7 m, o a los DUEL_MAX_T s. Si siguen rueda con rueda
 * y la frenada de la curva siguiente está a menos de DUEL_LINK m, el duelo sigue en ella, cada uno por su lado. Si el que
 * ataca se queda DUEL_LOST m por detrás, el intento se da por abortado. Si al empezar a frenar el de delante aún tiene
 * más de DUEL_REACT s por perder (se ha pasado de frenada, ha salido mal), el que ataca puede reaccionar allí, sin
 * frenada tardía; el solape previsto siempre cuenta lo que le queda por perder al otro hasta el vértice.
 */
const DUEL_DEC = 40, DUEL_OV_GO = 0.5, DUEL_OV_TRY = 2, DUEL_OV_OUT = 2.5, DUEL_R_SLOW = 60;
/**
 * El muro, con el duelo: el hueco con el que se supone que llega a la decisión un coche pegado (s), lo que se suaviza
 * la probabilidad de llegar metido alrededor del solape que hace falta (m: el hueco real varía de vuelta a vuelta) y la
 * parte de los duelos comprometidos que acaban en pase.
 */
const OUT_GAP = 0.2, OUT_OV_W = 1.5, OUT_WIN = 0.65;
const DUEL_LATE = 0.03, DUEL_LATE_ADV = 0.012, DUEL_LATE_MAX = 0.08, DUEL_COVER = 0.02, DUEL_EXIT = 70, DUEL_MAX_T = 12, DUEL_LINK = 250, DUEL_LOST = 20, DUEL_REACT = 0.15;
/** Segundos rueda con rueda a partir de los que se cuenta en la radio y en la tele. */
const PARALLEL_T = 1.0;
/**
 * Un solo cambio de dirección al defender. El que tapa el interior a veces se mueve otra vez, hacia el lado por donde
 * va el otro, con él ya casi al lado: «moverse en la frenada». Pasa con probabilidad MOVE2_P (más con un piloto
 * agresivo y × MOVE2_HARD en duro), MOVE2_AT s después de tapar el interior. El que ataca levanta (pierde MOVE2_LIFT s)
 * y los comisarios lo investigan: sanción de 5 s en MOVE2_PEN de los casos; si no, advertencia.
 */
/**
 * Trazada de mojado. Con agua, la goma de la trazada de seco resbala más que el asfalto de al lado: la buena se aparta
 * del vértice. Entre WET_LINE_W0 y WET_LINE_W1 mm de agua la trazada pasa de la de seco a la de seco × (1 −
 * WET_LINE_SHIFT): con la pista empapada, algo por fuera del vértice (donde la de seco iba por dentro). Lo que cuesta
 * salirse de la trazada se mide contra esta (en mojado, ir por la goma de la de seco es lo que cuesta).
 */
const WET_LINE_W0 = 0.3, WET_LINE_W1 = 1.0, WET_LINE_SHIFT = 1.4;
const MOVE2_P = 0.06, MOVE2_HARD = 2.5, MOVE2_AT = 0.35, MOVE2_TO = 0.15, MOVE2_LIFT = 0.3, MOVE2_PEN = 0.45;
/**
 * «Duro» en la pista. El que ataca en duro se pone más pegado al otro (MV_SIDE_HARD en lugar de MV_SIDE); el que
 * defiende en duro cede menos sitio (MV_YIELD_HARD) o, si tapa el interior, lo tapa más tarde (COVER_LATE s después)
 * y más cerrado (MV_COVER_HARD). Con dos coches en paralelo a menos de SQUEEZE_GAP m (de centro a centro) pueden
 * rozarse (si alguno va en duro y pasados SQUEEZE_AFTER s): SQUEEZE_K toques por segundo con los coches juntos del todo, menos cuanto más hueco. De ahí salen los
 * toques de más del duro (antes eran un × 1,8 a ojo).
 */
const MV_SIDE_HARD = 0.4, MV_YIELD_HARD = 0.22, MV_COVER_HARD = 0.62, COVER_LATE = 0.3, SQUEEZE_GAP = 2.9, SQUEEZE_K = 0.28, SQUEEZE_AFTER = 0.6;
/** Ventaja de más (s/vuelta) que necesita el que ataca si el de delante cierra la puerta. */
const DEFEND_T = 0.48;
/**
 * Riesgo en la pelea (orden del muro, solo tus pilotos; la IA y el automático van siempre en limpio). En duro:
 *  - atacando, frena más tarde y se tira con menos hueco: RISK_ADV s/vuelta más de ventaja y vuelve a intentarlo antes
 *    (RISK_RETRY s en vez de 6);
 *  - defendiendo, cierra más tarde y cede menos: el que ataca necesita RISK_DEF s/vuelta más;
 *  - a cambio, en la pista va más pegado al otro (ver MV_SIDE_HARD y SQUEEZE_K: de ahí salen más toques), se pasa de frenada más a
 *    menudo y, si hay toque, los comisarios le echan la culpa más a menudo (RISK_BLAME).
 */
const RISK_ADV = 0.15, RISK_DEF = 0.12, RISK_RETRY = 4, RISK_BLAME = 0.12;
export const RISK_NAMES = ["Limpio", "Duro"];
// Moral (temporada, 0 a 100; 60 es lo normal): el ritmo y los errores (moralPaceK y moralErrorK, morale.ts) y, con ella baja, algunos no obedecen.
// cuánto le cuesta obedecer con la moral por los suelos, según su carácter
const DISOBEY_K: Record<Caracter, number> = { volcanico: 1, quejica: 0.65, socarron: 0.45, cerebral: 0.25, novato: 0.15, autocritico: 0.1, calmado: 0.08 };
// rivalidad de temporada (0 a 1): defienden más contra el rival y se tocan más
const RIVAL_DEF = 0.18, RIVAL_CONTACT = 0.8;
// banderas azules ignoradas: probabilidad por cada vez que doblan a un coche (antes de su carácter)
const BLUE_IGNORE_P = 0.02;

type IncidentKind = "crash" | "failure" | "debris";
// Daños al defensor en toques de alerón, carambolas en vuelta 1, pinchazos por restos y bandera negra y naranja.
const DEF_FLOOR_P = 0.25, DEF_PUNC_P = 0.15;
const CARAMBOLA_P = 0.25, CARAMBOLA_BACK = CAR_LEN * 2.2, CARAMBOLA_AHEAD = CAR_LEN * 0.8, CARAMBOLA_LAT = CAR_W * 2.0;
const DEBRIS_PUNCTURE_P = 0.008;
const MEATBALL_WING = 0.025, MEATBALL_P = 0.35, MEATBALL_P_SEV = 0.65, MEATBALL_LAPS = 3, WING_DETACH_P = 0.12;
/**
 * Dirección de carrera (bloque 8 de PLAN-REALISMO-EN-PISTA.md). Cada incidente deja tareas: retirar el coche
 * (RM_T0 + RM_TA s según lo difícil que sea llegar a él, más RM_BLOCK si se ha quedado en la trazada), limpiar restos y,
 * tras un golpe fuerte contra un muro, reparar barreras. Lo difícil (0 a 1) va con la escapatoria del punto: con
 * ACCESS_RO m o más se empuja tras la barrera por una apertura; sin escapatoria hace falta la grúa. La bandera dura
 * mientras queden tareas: el virtual, VSC_T0 s más las tareas; el coche de seguridad, dos vueltas más una por cada
 * SC_LAP_K vueltas de referencia de tareas. Con el coche en la trazada, al menos virtual. Las barreras solo se reparan
 * con bandera roja (con el coche de seguridad, después). Lo difícil del sitio frente a la media del circuito mueve la
 * elección entre amarillas, virtual y coche de seguridad (× ACCESS_K), sin cambiar la media.
 */
const RM_T0 = 20, RM_TA = 50, RM_BLOCK = 30, ACCESS_RO = 20, VSC_T0 = 60, SC_LAP_K = 1.3, ACCESS_K = 0.5;
const ERS_POWER = [-3.5, 0, 2.0, 4.5];
const ERS_NET = [1.1, 0, -0.9, -2.4];
export const SOC_MAX = 4;
/** Topes de recarga eléctrica por vuelta (MJ) en 2027+ (Art. B7.2.1c: 4 circuitos < 5 MJ y 12 reducidos en total). */
export const ERS_CAP_2027: Record<string, number> = {
  monza: 4.5, jeddah: 4.6, lasvegas: 4.7, spa: 4.8,
  silverstone: 6.0, spielberg: 6.2, melbourne: 6.5, baku: 6.5,
  miami: 6.8, suzuka: 7.0, montreal: 7.2, imola: 7.4,
};
/** Lo que se recupera de la energía cinética de una frenada (el resto, frenos de fricción) y peso del levantar sin frenar. */
const ERS_ETA = 0.4, ERS_LIFT = 0.25;
const MO_POWER = 5.2; // % extra del modo adelantamiento (2026, escalado por velocidad) o del DRS (2011-2025)
/**
 * Aerodinámica activa 2026 (Modo X / Modo Z): en seco todos abren alerones (Modo X) en las rectas rápidas, que ya es
 * la base calibrada con la pole de 2026. Cuando el Modo X se cierra a Modo Z (pista mojada, amarilla/SC o alerón
 * delantero dañado), la resistencia en recta sube en XMODE_DRAG (%). Umbrales con histéresis para lluvia (mm).
 */
const XMODE_DRAG = 28;
const XMODE_WET_OFF = 0.22, XMODE_WET_ON = 0.15;

/**
 * Reglamento de la época (modo escenario: carreras reales de 2010 en adelante). Sin él, el de 2026.
 *  - ayuda: cómo se adelanta en recta: modo adelantamiento (2026, 1 detección por vuelta), DRS (2011-2025) o nada (2010);
 *  - ers: lo que pesa la parte eléctrica en la potencia: 1 en 2026, ~0,45 con los híbridos de 2014-2025, ~0,12 con el
 *    KERS de 2011-2013 y 0 sin batería (2010);
 *  - vsc: hay coche de seguridad virtual (desde 2015);
 *  - activeAero: aerodinámica activa Modo X / Modo Z en rectas (desde 2026; desactivada por la FIA en mojado).
 */
export const Q_PARTS: QPart[] = [
  { name: "Q1", minutes: 18, advance: 16 },
  { name: "Q2", minutes: 15, advance: 10 },
  { name: "Q3", minutes: 12, advance: null },
];
/** Con más de 22 coches (modo «crear equipo»: 24) caen más en la primera parte; a la última pasan 10. */
function partsFor(base: QPart[], n: number): QPart[] {
  if (n === 22) return base;
  // muy pocos coches (eliminación): pasan tres de cada cuatro y luego la mitad
  if (n <= 14) return base.map((p, i) => ({ ...p, advance: i === 0 ? Math.max(1, Math.ceil(n * 0.75)) : i === 1 ? Math.max(1, Math.ceil(n * 0.5)) : null }));
  return base.map((p, i) => (i === 0 ? { ...p, advance: Math.min(n, 10 + Math.floor((n - 10) / 2)) } : p));
}
export const Q_PARTS_2027: QPart[] = [
  { name: "Q1", minutes: 18, advance: 16 },
  { name: "Q2", minutes: 15, advance: 10 },
  { name: "Q3", minutes: 13, advance: null },
];
export const SQ_PARTS: QPart[] = [
  { name: "SQ1", minutes: 12, advance: 16, compound: "M" },
  { name: "SQ2", minutes: 10, advance: 10, compound: "M" },
  { name: "SQ3", minutes: 8, advance: null, compound: "S" },
];
const Q_BREAKS = [7, 8];
const SQ_BREAKS = [7, 5];
const Q_BREAKS_2027 = [7, 7];
const SQ_BREAKS_2027 = [7, 7];

/**
 * Sonda de adelantamientos (banco, bloque 2 de PLAN-REALISMO-EN-PISTA.md): un aviso en cada momento de una pelea.
 * Solo lee el estado; no tira dados ni cambia nada, así que con o sin ella la carrera es la misma.
 * - `evalua`: llega a una zona pegado al de delante y no lo intenta (o levanta antes de comprometerse).
 * - `falla`: se mete y no le da (maniobra sin pase). `toque`: se tocan. `pasa`: maniobra con pase.
 * - `cede`: el de delante no pelea y le deja pasar. `orden`: el compañero le deja pasar.
 * - `lento`: el de delante va lento (error, avería o pinchazo) y se le pasa sin pelea.
 * - `confirma`: el contador da el pase por hecho (`passCount`). `fin`: termina la maniobra.
 */
export type SondaFase = "evalua" | "falla" | "toque" | "pasa" | "cede" | "orden" | "lento" | "confirma" | "fin" | "duelo" | "espera";
/**
 * Duelo en tres zonas: la curva (índice en `Track.curvas`), los metros que gana el que ataca en la
 * frenada y, para cada uno, la velocidad mínima relativa de la curva (`k`) y dónde la tuvo (`u`, m desde el inicio de
 * la frenada), de la que sale. `ov` es el solape previsto al decidir; `ovF`, el medido al empezar a frenar.
 */
export interface Duelo { cv: number; late: number; ov: number; ovF?: number; kC: number; uC: number; kA: number; uA: number; lider?: number; cambios: number; curvas: number }

export interface SondaEvento {
  fase: SondaFase;
  t: number;
  /** Atacante y defensor (ids). */
  c: number;
  a: number;
  /** Vuelta del atacante (1 = la primera). */
  vuelta: number;
  /** Metros desde la meta y minisector del atacante. */
  m: number;
  ms: number;
  /** Hueco (s) y distancia (m, entre los puntos de referencia: >0, el defensor va delante) al defensor. */
  hueco: number;
  dist: number;
  /** Separación lateral (m, atacante menos defensor, + a la derecha). */
  lat: number;
  vC: number;
  vA: number;
  datos?: Record<string, number | string | boolean | undefined>;
}

/**
 * Estado de los neumáticos según el piloto y los ingenieros (por eje, delantero y trasero).
 * grain: graining que nota el piloto (0 nada, 1 leve, 2 moderado, 3 fuerte).
 * blister: 0 nada, 1 el piloto nota vibraciones (sospecha), 2 confirmadas por los ingenieros.
 * risk: la telemetría ve la banda pasada de temperatura (riesgo de ampollas).
 */
export interface TyreFeel { set: string; grain: [number, number]; blister: [number, number]; risk: [boolean, boolean]; hotLaps?: [number, number]; warned?: [boolean, boolean]; grainSaid?: [number, number]; grainCleanSaid?: [boolean, boolean] }
export const GRAIN_WORDS = ["", "leve", "moderado", "fuerte"];

export interface Car {
  id: number;
  e: Entrant;
  d: DriverDef;
  team: TeamDef;
  player: boolean;
  loc: Loc;
  s: number;
  gridS: number;
  v: number;
  retireReason?: string;
  tyres: TyreSet | null;
  usedCompounds: Set<Compound>;
  /** Carrera muy corta: no hace falta usar dos compuestos. */
  sinRegla?: boolean;
  stops: number;
  fuel: number;
  soc: number;
  /**
   * Cuentas de la batería (MJ, bloque 6 de PLAN-REALISMO-EN-PISTA.md): la carga con la que empezó a contarse
   * (`ersSoc0`), lo recuperado que ha entrado (`ersRec`), lo entregado al motor eléctrico (`ersDep`) y lo recuperado que
   * se ha perdido por ir con la batería llena (`ersLost`). Siempre: ersSoc0 + ersRec − ersDep = soc.
   */
  ersSoc0?: number;
  ersRec?: number;
  ersDep?: number;
  ersLost?: number;
  /** Batería media reciente (la instantánea sube y baja en cada recta y cada frenada). */
  socAvg?: number;
  push: number;
  engine: number;
  ers: number;
  pitRequest: string | null; // id del juego a montar
  /**
   * Parada en carrera (bloque 5 de PLAN-REALISMO-EN-PISTA.md): `t` segundos desde la entrada, de `total`. Las fases salen
   * de `inT` (hasta su cajón), `wait` (cola: el cajón aún ocupado por el compañero), `stationary` (servicio) y lo que
   * queda hasta la salida; `svcEnd` es el instante (s de sesión) en que deja libre el cajón. Sin `inT` (una parada
   * empezada en una partida antigua), el coche cruza el pit-lane a velocidad constante con los tiempos que tenía.
   */
  pit?: { noseChange: boolean; t: number; total: number; entryS: number; dist: number; stationary: number; setId: string; changed: boolean; pen?: number; inT?: number; wait?: number; releaseWait?: number; entryKmh?: number; svcEnd?: number; box?: number; mode?: number; serve?: "dt" | "sg" };
  lane?: { t: number; total: number; waitLight?: boolean; queueOrder?: number }; // calle de boxes en libres/clasificación (waitLight: haciendo cola ante el semáforo rojo)
  /**
   * Bandera roja en carrera: dónde entra al pit-lane (`entry`, s absoluta), su sitio en la fila del fast lane (`at`) y
   * si ya ha llegado y está parado (`held`). Se borra al salir del pit-lane detrás del coche de seguridad.
   */
  /** Bandera roja: entrada al pit-lane, su sitio en la fila y si ya está; `extra`, que tiene que dar una vuelta para llegar. */
  redQ?: { entry: number; at: number; held: boolean; extra?: boolean };
  /** Casilla de la parrilla (s absoluta) a la que va detrás del coche de seguridad para la salida parada. */
  gridAt?: number;
  /** Doblado con la bandera roja: al reanudarse sale el primero del pit-lane y da la vuelta para ponerse a la cola. */
  redLapped?: boolean;
  /** Dónde empezó a desdoblarse (s absoluta). */
  unlapFrom?: number;
  wing: number;
  /** Bandera negra y naranja por alerón peligroso: vuelta límite para entrar a cambiar el morro. */
  meatball?: { dueLap: number };
  floor: number;
  delay: number;
  /** Solo para dibujar (mapa 3D): el último percance y cuándo fue (segundos de sesión). No cambia nada de la carrera. */
  fx?: { k: "spin" | "off" | "lock" | "crash"; t: number; loss?: number };
  msK: number;
  /** Solo en partidas guardadas antes de adelantar la meta (origen.ts): vueltas cerradas en la de entonces, si aún no ha pasado la de ahora. */
  cerradas?: number;
  /**
   * Posición lateral (plan lateral, fase 1): metros desde el centro de la pista (positivo a la derecha en el sentido de
   * la marcha). Sale de la trazada y de `latOff`, lo que se aparta de ella. Por ahora no cambia nada de la carrera: es
   * lo que dibuja el 3D. Fuera de la pista (boxes, garaje) no significa nada.
   */
  lat?: number;
  /** Lo que se aparta de la trazada, como fracción de la media anchura (se acerca poco a poco a `latWant`). */
  latOff?: number;
  /** Adónde quiere apartarse ahora (fracción de la media anchura): lo decide `lateral()` en cada paso. */
  latWant?: number;
  /** Pegado a otro en este paso: se aparta más deprisa. */
  latQuick?: boolean;
  /** Separación lateral (m) con el de delante (`aheadId`): lo que se sale de su estela. */
  aheadDl?: number;
  /** Lo que va fuera de la trazada, como fracción de la media anchura: cuesta agarre en curva. */
  offLine?: number;
  /**
   * Adelantamiento en marcha (lo lleva el que ataca): a quién, por qué lado (+1 derecha), si va por fuera, si sale
   * (`pass`), si el otro le cierra el interior (`cover`) y cuándo empezó.
   */
  maneuver?: { a: number; side: number; outside: boolean; pass: boolean; cover: boolean; t0: number; touch?: { byDef: boolean }; blue?: boolean; sbs?: number; said?: boolean; weave?: boolean; weaved?: boolean; duel?: Duelo };
  /** En un duelo como defensor: el id del que ataca (el duelo lo lleva su `maneuver`). */
  duelDe?: number;
  /** Metido en una maniobra en este paso (como atacante o como defensor): no se aparta por su cuenta. */
  inMv?: boolean;
  /** Le están adelantando en una maniobra (el tiempo que pierde se reparte más). */
  passedIn?: boolean;
  /** Se ha salido de pista: hacia qué lado (+1 derecha) se va largo y hasta cuándo. */
  offWide?: { side: number; until: number };
  /** Velocidad lateral (m/s, positivo a la derecha). */
  latV?: number;
  /** Rumbo relativo al eje de la pista (rad, positivo a la derecha): cinemática 2D continua. */
  psi?: number;
  /** Lado de su casilla en la parrilla (+1 derecha). */
  gridSide?: number;
  cross: number[];
  lapTimes: number[];
  lapStart: number;
  best: number; // mejor vuelta válida de la sesión (o de la parte en curso)
  bestByPart: number[];
  /** Evolución de la pista que faltaba cuando hizo su mejor vuelta de la parte (ver Session.qualiEvoGain). */
  bestEvo?: { part: number; evo: number; wear: number };
  lapValid: boolean;
  noise: number;
  /** Lo que va de más o de menos en esta vuelta (ver LAP_NOISE). */
  lapNoise?: number;
  followGap: number;
  aheadId: number;
  drs: boolean; // modo adelantamiento activo (MO) o DRS abierto (2011-2025)
  drsEligible: boolean;
  /** Aero activa 2026: true cuando los alerones van abiertos en Modo X en esta recta (false = Modo Z). */
  xMode?: boolean;
  grant: number;
  grantUntil: number;
  finishT: number;
  plan: Plan;
  lastPitLap: number;
  pace: number;
  /** Ritmo en curva lenta, media y rápida (pace es su media en este circuito, para las estimaciones). */
  paceBand: [number, number, number];
  wearMult: number;
  slowPuncture: boolean;
  autoPush: boolean;
  autoErs: boolean;
  /** Orden de batería de pocas vueltas («Guardar» o «Gastar»): al acabar esta vuelta, vuelve a «Auto». */
  ersHasta?: number;
  auto: boolean; // en libres/clasificación: la IA lleva el programa
  wetWarned?: boolean; // ya se avisó al jugador de que va con el neumático equivocado
  cliffWarned?: string; // id del juego del que ya se avisó que se acaba
  fuelWarned?: number; // aviso de gasolina ya dado: 1 = corto, 2 = ni ahorrando llega
  /** Segundos de la vuelta en curso con la banda por encima de la temperatura de ampollas (del., tras.): lo ve la telemetría. */
  tyreHeat?: [number, number];
  /** Lo que el equipo sabe del juego montado: nadie ve el graining ni las ampollas, solo lo que nota el piloto y la telemetría. */
  tyreFeel?: TyreFeel;
  gapWant: number; // hueco que busca con el de delante en la vuelta de salida (s)
  letPass?: number;
  advice?: { lap: number; setId: string };
  // libres / clasificación
  run?: Run & { phase: RunPhase; done: number; startT: number; lapsData: number[]; lapsInfo?: LapInfo[] };
  /** Lo que el jugador quiere saber de los libres de este piloto (bloque 9): el equipo monta el programa para ello. */
  pregunta?: Pregunta;
  /** Segundos de esta vuelta pegado a otro (libres: con más de un cuarto de vuelta, no sirve para medir el neumático). */
  lapTraffic?: number;
  queue: Run[];
  eliminated: boolean;
  elimPart?: number;
  qPlan?: { part: number; deps: number[]; urgentAt?: number; banker?: boolean };
  sessionLaps: number;
  /** Vueltas de prueba de piezas en libres (validan el paquete aerodinámico del jugador). */
  testLaps: number;
  pitWhy?: string;
  stintW0: number; // desgaste del juego al montarlo
  stintL0: number; // vueltas que llevaba
  stintPushSum?: number; // suma de PUSH_WEAR durante el stint
  stintPushLaps?: number; // vueltas contabilizadas para stintPushSum
  stintGreenLaps?: number; // vueltas en bandera verde de este stint
  learnedLap: number;
  lastImpede: number; // id del último coche lento con el que se ha cruzado en vuelta rápida
  secCur: number[]; // sectores de la vuelta en curso
  secLast: number[]; // sectores de la última vuelta
  secBest: number[]; // mejores sectores personales
  lastLapValid: boolean;
  passLog?: { a: number; until: number; outside?: boolean }; // adelantamiento en curso (se anuncia al completarse)
  passedBy?: { id: number; t: number }; // quién le acaba de pasar: sin inercia para devolvérsela en la siguiente frenada
  bestTyre?: Compound; // neumático de la mejor vuelta
  bestTyreByPart: Compound[]; // en clasificación, por parte
  bestSecs: number[]; // sectores de su mejor vuelta (para comparar parciales)
  bestSecsByPart: number[][]; // en clasificación, por parte
  bestWaterByPart: number[]; // en clasificación, agua media en pista durante su mejor vuelta de cada parte
  lapW0?: number; // libres / clasificación: agua media en pista al empezar la vuelta en curso
  stintLog: { c: Compound; from: number; used: boolean }[]; // carrera: neumáticos montados y desde qué vuelta
  puKm: number; // km de desgaste que suma a su unidad de potencia en esta sesión (ponderados por el modo de motor)
  puBroken?: boolean; // la unidad de potencia se ha roto
  puBrokenElem?: PuElemKey; // elemento exacto roto en 2027+
  /** Sanción grave pendiente de cumplir en boxes con bandera verde (DT o SG 10 s, Art. B1.9.5–6). */
  servePen?: { kind: "dt" | "sg"; lapsLeft: number; why: string };
  /** Salida desde el pit-lane (espera a que la parrilla pase pit.exit, Art. B5.7.3). */
  pitStart?: boolean;
  pitStartOrder?: number;
  setup?: Setup; // reglaje (carga y altura, -2 … 2); sin él, el coche de referencia de siempre
  /** Salida: tiempo de reacción (s) y aceleración frente a la normal (1). */
  launch?: { react: number; k: number };
  /** Hueco (s) con el que le sigue el de detrás ahora mismo (99: nadie): presión. */
  chased?: number;
  /** Vueltas seguidas cruzando la meta a menos de 1 s del mismo coche sin poder pasarle. */
  stuck?: { id: number; n: number };
  /** Carrera: cuándo falló su último intento de adelantar (para no repetir el aviso ni el castigo en cada curva). */
  lastTry?: number;
  /** Por qué recomienda parar el estratega (solo para el mensaje al jugador). */
  adviceWhy?: string;
  /** Cuándo salió de boxes por última vez (s de sesión). */
  pitOutT?: number;
  /** La IA se ha descolgado a propósito para enfriar neumáticos: hasta qué vuelta. */
  coolUntil?: number;
  /** Lo que tenía elegido el jugador antes de que la pelea subiera motor y ritmo (se devuelve al acabarla). */
  fightBoost?: { engine: number; push: number; setEngine: number; setPush: number };
  /** Coche de seguridad: doblado que tiene permiso para desdoblarse (adelanta al grupo y da la vuelta hasta la cola). */
  unlap?: boolean;
  /** Coche de seguridad: el tope de velocidad con el que rueda (m/s, en la escala de vref); el de detrás se adapta a él. */
  scCap?: number;
  /** Coche de seguridad: calentar las gomas o cuidarlas. Sin él (auto), el equipo las calienta en la última vuelta. */
  scTyres?: "warm" | "care";
  /** Parada programada por el jugador: vuelta al final de la que entra y juego que monta. */
  pitAt?: { lap: number; setId: string };
  /** Órdenes condicionales (de la reunión o del muro): se cumplen solas, sin preguntar. */
  ordenes?: Ordenes;
  /** Orden de retirar el coche: abandona al llegar a la entrada de boxes. */
  retiring?: boolean;
  /** Relanzada: cuándo (s de sesión) puede acelerar, al ver acelerar a los de delante. */
  scGoT?: number;
  /** Sanción de tiempo pendiente (s): se cumple parado en la próxima parada o se suma al tiempo final. */
  penS?: number;
  /** Segundos de sanción sumados al tiempo final. */
  penAdded?: number;
  /** Veces que se ha salido de los límites de pista en carrera. */
  tlStrikes?: number;
  /** Morro en la próxima parada: auto (el equipo hace la cuenta), cambiarlo o dejarlo. */
  nose?: "auto" | "yes" | "no";
  /** Cómo se defiende del que le ataca: auto (lo decide el equipo), defender (cierra la puerta) o no pelear. */
  fight?: "auto" | "defend" | "yield";
  /** Riesgo en la pelea: limpio (lo normal) o duro (más eficaz, pero más toques y más sanciones). Solo tus pilotos. */
  risk?: "limpio" | "duro";
  /** Parada: 0 segura, 1 normal, 2 rápida (más corta, pero con más riesgo de que salga mal o de salida insegura). */
  pitMode?: number;
  /** Solo dibujo 3D: instante (s de sesión) en que ocurrió una salida insegura del box. No afecta a la simulación. */
  unsafeReleaseT?: number;
  /** Cuándo se pidió la parada que tiene pendiente (s de sesión): el piloto necesita unos segundos para reaccionar. */
  pitCallT?: number;
  /** Confianza del piloto en esta sesión (−1 a 1): sube con las vueltas limpias y los adelantamientos, cae tras un error. */
  conf?: number;
  /** Moral en la temporada (0 a 100); sin ella, la de siempre. */
  moral?: number;
  /** Ya se ha negado una vez a parar con la parada que tiene pedida: a la siguiente entra. */
  pitHold?: boolean;
  /** Compromiso con el plan de la reunión de estrategia (−1 a 1): con poco, obedece peor al muro. Sin reunión, nada. */
  compromiso?: number;
  /** Plan B de la reunión de estrategia y en qué punto está (ver `planBCheck`). */
  planB?: PlanBCoche;
  /** Banderas azules: el coche que le está doblando ahora y hasta cuándo no se aparta (si las ignora). */
  blueFor?: number;
  blueHold?: number;
  /** Avería que se está gestando: qué es, lo cerca que está de romperse (0 a 1) y si es de la unidad de potencia. */
  fault?: { what: string; lvl: number; pu: boolean; warned: number; puElem?: PuElemKey };
}

export interface RaceEvent {
  t: number;
  lap: number;
  text: string;
  kind: "radio" | "control" | "pit" | "info" | "weather" | "incident";
  carId?: number;
  pause?: boolean;
  important?: boolean;
  /** Qué ha pasado, para quien reaccione al mensaje (la radio de los pilotos) sin leer el texto. */
  code?: EventCode;
  /** El otro coche del suceso (a quién adelanta, con quién se toca, quién estorba). */
  other?: number;
  /** Una cifra del suceso: la posición o los segundos de la parada. */
  n?: number;
  /** Lo ha puesto la interfaz (la voz de un piloto), no la simulación. */
  voz?: boolean;
  /** Radio mítica: lo que se dijo de verdad y dónde. */
  mitica?: string;
  /** Por qué es la sanción (code "sancion"). */
  motivo?: "toque" | "limites" | "pitlane" | "insegura" | "azules" | "frenada";
  /** Adelantamiento (code "adelanta"): por dónde. */
  lado?: "dentro" | "fuera";
  /** Toque o sanción por toque: id del coche que cerró la puerta tarde (si no está, se metió el que atacaba). */
  cierra?: number;
  /** true cuando un abandono es por accidente/choque en pista, no por avería ni retirada en garaje. */
  choque?: boolean;
}

export interface SessionOptions {
  kind: SessionKind;
  seed: number;
  track: Track;
  entrants: Entrant[];
  hidden: HiddenTyre;
  weather: WeatherState;
  water: number[];
  waterOff?: number[]; // fuera de la trazada (si no se da, igual que la trazada)
  rubber: number;
  grid?: number[]; // ids de inscritos en orden de parrilla (carreras)
  minutes?: number; // libres
  laps?: number; // carreras
  sprintWeekend: boolean;
  restore?: boolean; // se va a volcar una instantánea encima: sin preparar parrilla ni programas
  setup?: SessionSetup; // reglajes (ver setup.ts); sin ellos, todos con el coche de referencia
  year?: number; // temporada (para saber quién es novato); sin ella, 2026
  era?: Era; // reglamento (modo escenario); sin él, el de 2026
  /** Moral de cada coche en la temporada (0 a 100). Sin ella (fin de semana suelto, pruebas), nada cambia. */
  moral?: Record<number, number>;
  /** Rivalidades de la temporada: [coche, coche, intensidad de 0 a 1]. */
  rivals?: [number, number, number][];
  /** Libres con un paquete aerodinámico nuevo en tu coche: el programa del equipo para probarlo (ver development.ts). */
  pkgTest?: TestProgram;
  /** Carrera con reunión de estrategia antes (PLAN-PADDOCK-GP.md, fase 1): compromiso, plan B y regla de equipo. */
  reunion?: ReunionSesion;
  /** Segundos con el semáforo del pit-lane en rojo antes de abrir una sesión no de carrera (cola en salida de boxes). */
  preOpen?: number;
  /** Alerta de calor declarada (> 31 °C, Art. B1.5.10) y elección del chaleco refrigerante por coche. */
  heatHazard?: boolean;
  coolingVest?: Record<number, boolean>;
  /** Coches que salen desde el pit-lane (por rotura de parque cerrado o sanción, Art. B3.5.3 / B5.3). */
  pitLaneStart?: Record<number, { why: string }>;
  /** Campeonato a medida: puntos que reparte esta carrera (sin ellos, los del reglamento). */
  puntos?: number[];
  /** Campeonato a medida: kilos de más por coche, averías y errores multiplicados, y carrera sin la regla de los dos compuestos. */
  lastre?: Record<number, number>;
  caos?: { averias: number; errores: number };
  sinRegla?: boolean;
  /** Modos especiales: lo que pasa en momentos fijados, los pilotos cuentan por radio lo que no se ve, y el coche del traidor. */
  guion?: { en: number; que: "lluvia" | "sc" | "vsc" | "roja" }[];
  ciegas?: boolean;
  traidor?: number;
}

const apellidoCorto = (n: string) => n.split(" ").slice(1).join(" ") || n;
/** Puntos de moral que vale el compromiso entero con el plan a la hora de obedecer (ver `disobeys`). */
const COMPROMISO_MORAL = 20;
/** Con las posiciones congeladas, desde cuántas vueltas al final se puede volver a pelear con el compañero. */
const CONGELADAS_FIN = 10;

export class Session {
  kind: SessionKind;
  t = 0; // segundos de sesión (no avanza con bandera roja en clasificación)
  wall = 0; // segundos reales simulados (incluye pausas)
  dt = 0.05;
  track: Track;
  cars: Car[] = [];
  rng: Rng;
  weather: WeatherState;
  water: Float64Array; // agua en la trazada (mm por minisector): la secan los coches
  waterOff: Float64Array; // agua fuera de la trazada: solo drenaje y evaporación
  rubber: number;
  flag: FlagState = "green";
  flagTimer = 0;
  scLapsLeft = 0;
  /**
   * Dirección de carrera (bloque 8): cada bandera con su causa, el sitio (minisector, escapatoria, si el coche estorba la
   * trazada), las tareas que la mantienen y cuándo empezó y acabó (s de sesión). Hasta `clearAt` quedan tareas en pista.
   */
  flagLog: { flag: "yellow" | "vsc" | "sc" | "red"; t0: number; t1?: number; cause: string; ms?: number; runoff?: number; blocks?: boolean; tasks: { what: string; secs: number }[] }[] = [];
  clearAt = 0;
  private flagSeen: FlagState = "green";
  /** Dónde está el coche de seguridad (solo para dibujarlo: ver cocheSeguridad.ts). */
  scCoche: CocheSeguridad | null = null;
  scWet = false; // coche de seguridad por agua: no se retira hasta que se pueda correr
  /** Ya se ha dado la orden de desdoblarse en este coche de seguridad (y cuántas vueltas de más se les ha esperado). */
  unlapCalled = false;
  unlapWait = 0;
  /** Relanzada: a cuántos metros de la meta acelera el líder y cuándo lo ha hecho (s de sesión). */
  scGo: { at: number; t: number | null } | null = null;
  /** Toques que investigan los comisarios: cuándo deciden, quién atacaba, a quién, lo grave que fue y si era la salida. */
  probes: { at: number; c: number; a: number; sev: number; lap1: boolean; byDef?: boolean; move?: boolean }[] = [];
  /** Banderas amarillas por zona: minisector, hasta cuándo (s de sesión) y si es doble. */
  yellows: { ms: number; until: number; double: boolean }[] = [];
  /** Restos en pista sin limpiar: minisector, hasta cuándo siguen (s de sesión) y cuándo cayeron. */
  debris: { ms: number; until: number; t0: number }[] = [];
  /** Salida parada tras una bandera roja: la parrilla espera los semáforos, y cuándo se apagaron (s de sesión). */
  restartHold = false;
  launchT = 0;
  drsEnabledFromLap = 3;
  events: RaceEvent[] = [];
  hidden: HiddenTyre;
  finished = false;
  chequered = false;
  /** Segundos que lleva la parrilla esperando a que se apaguen los semáforos (solo carreras con salida parada). */
  startHold = 0;
  /** Segundos de aviso Pre-Start con paneles azules parpadeando antes de encender las 5 luces rojas (2027+, Art. B5.7.2b). */
  preStartS() { return (this.opt.year ?? 2026) >= 2027 ? 5 : 0; }
  /** ¿Está activa la fase de Pre-Start (paneles azules parpadeando)? */
  isPreStart() {
    const pre = this.preStartS();
    return pre > 0 && isRaceKind(this.kind) && (this.t === 0 || this.restartHold) && this.flag === "green" && this.startHold < pre;
  }
  /** Cuánto dura la secuencia: Pre-Start (5 s en 2027+), 5 s de luces y espera de 0,4 a 2,6 s (sin azar). */
  startHoldMax() { return this.preStartS() + 5.4 + ((this.laps * 37 + this.celdas * 11) % 23) / 10; }
  /** Semáforos encendidos ahora mismo (0 a 5): se encienden en la parrilla y se apagan todos a la vez en la salida. */
  startLights() {
    if (!isRaceKind(this.kind) || (this.t > 0 && !this.restartHold) || this.flag !== "green" || this.startHold >= this.startHoldMax()) return 0;
    const redT = this.startHold - this.preStartS();
    if (redT < 0) return 0;
    return Math.min(5, Math.floor(redT + 1e-6));
  }
  leaderLap = 0;
  lapRefRace: number;
  secPerGrip: number;
  N: number;
  /** Celdas de la rejilla (`Track.celdas`): N, o N − 1 si la meta parte una en dos minisectores. */
  private celdas: number;
  fuelPerLap: number;
  laps: number;
  durationS: number; // libres: duración; clasificación: duración de la parte
  parts: QPart[] = [];
  breaks: number[] = [];
  part = 0;
  partT = 0; // tiempo transcurrido en la parte
  inBreak = 0; // segundos de descanso entre partes
  /** Segundos antes de que se ponga verde el semáforo del pit-lane al inicio de una sesión no de carrera. */
  preOpen = 0;
  /** Orden correlativo de llegada a la cola del semáforo de salida del pit-lane. */
  pitQueueSeq = 0;
  /** Azar propio de la cola ante el semáforo rojo (no desplaza el azar principal de la sesión). */
  pitQueueS = 1;
  sprintWeekend: boolean;
  pkgTest?: TestProgram;
  leaderId = -1;
  secStart: number[]; // primer minisector de cada sector
  secBest = [Infinity, Infinity, Infinity]; // mejores sectores de la sesión
  bestLap = Infinity;
  longRuns: LongRun[] = []; // tandas largas de los libres
  autoPlayers = false; // carrera simulada hasta el final: la IA decide también por el jugador
  /** Tus pilotos, en plena pelea (a menos de 0,7 s), suben solos el motor y el ritmo como hace la IA (Ajustes). */
  autoFight = true;
  /** Sonda de adelantamientos (solo bancos): ver SondaEvento. */
  sonda?: (e: SondaEvento) => void;
  /** Lo que han respondido las tandas de libres (bloque 9): con datos o sin ellos, y por qué. */
  answers: Respuesta[] = [];
  passCount = 0; // adelantamientos completados en pista (sin contar doblados ni los de boxes)
  passLap1 = 0; // de ellos, los de la primera vuelta
  /** Recuento de lo que ha pasado (solo para medir: scripts/realismo.ts). No cambia nada de la sesión. */
  stats = { sc: 0, vsc: 0, red: 0, contacts: 0, offs: 0, retire: 0, pens: 0, passIn: 0, passOut: 0, sideBySide: 0, overlap: 0, touchGeo: 0, touchSev: 0, touchStart: 0, move2: 0, squeeze: 0, duelo: 0, dueloPase: 0, dueloEspera: 0 };
  /** Rivalidades de la temporada por pareja («id-id», el menor primero): intensidad de 0 a 1. */
  rivalK: Record<string, number> = {};
  /** Lo que ha pasado entre cada pareja en esta sesión (para las rivalidades de la temporada): toques y adelantamientos. */
  duels: Record<string, { touch: number; passes: number }> = {};
  /** Órdenes del jugador en carrera y si las ha cumplido (para la moral de la temporada). */
  orders: { carId: number; kind: "dejarPasar" | "box"; mate?: number; obeyed: boolean }[] = [];
  /** Estado del azar de la moral: aparte del de la sesión, para no mover nada cuando no hay órdenes. */
  moodS = 1;
  /** Estado del azar de las banderas azules ignoradas (aparte, para que sin ellas la carrera sea la misma). */
  blueS = 1;
  /** Azar propio de los dobles movimientos en la frenada (así no mueven el azar del resto de la carrera). */
  moveS = 1;
  /**
   * Azar propio de las salidas inseguras del box: solo se tira si hay alguien cerca, y eso depende de dónde está cada
   * coche en el pit-lane. Con el azar de la sesión, cualquier cambio en las paradas movía toda la carrera.
   */
  pitOutS = 1;
  /** Minisector en el que el muro decide si para esta vuelta: con sitio para dejar la trazada y frenar (`PIT_DECIDE`). */
  msParada = 0;
  /** Tras una bandera roja por lluvia: cuando se retire el coche de seguridad, salida parada (si la pista lo permite). */
  standAfterSc = false;
  /** Tras la bandera roja: el coche de seguridad lleva a todos a la parrilla y se paran en su casilla. */
  gridForm = false;
  gridFormT = 0;
  /** Reanudación tras la roja: la fila espera en el pit-lane mientras los doblados dan la vuelta. */
  trainHold = false;
  trainHoldT = 0;
  redGap = RED_Q_GAP;
  /** Ventaja (s/vuelta) con la que se adelanta una de cada dos veces en la mejor frenada del circuito. */
  get passT(): number { return passTOverride ?? this.track.def.adelantamientos?.umbral ?? PASS_T0; }
  /** Lo difícil que es adelantar aquí: la ventaja (s/vuelta) que hace falta en la mejor frenada que tenga el circuito. */
  get passHard(): number {
    const z = this._maxOvertake;
    return this.passT + (z > 0 ? (1 - z) * PASS_ZONE : PASS_ANY);
  }
  /** Lo que cuesta, en segundos, volver de una parada entre coches más lentos: más donde no se puede pasar. */
  get trafficCost(): number { return 1 + 1.7 * this.passHard; }
  lapOrder: number[][] = []; // carrera: orden (ids) al cerrar cada vuelta el líder; [0] = parrilla
  /** Hueco que se busca en la vuelta de salida (s): rebufo en circuitos de rectas, aire limpio en el resto. */
  outLapGap = 2.5;
  towTrack = false;
  private lastPitExit = -99;
  redReason: "rain" | "crash" | null = null;
  redWall = 0; // cuándo empezó la bandera roja (tiempo real simulado)
  redLap = 0; // vuelta en la que se suspendió (la que iba haciendo el líder)
  suspended = 0; // tiempo total con la carrera suspendida (s)
  greenLeaderLaps = 0; // vueltas que el líder ha completado con bandera verde
  /** Carrera suspendida y no reanudada: vueltas que cuentan para la clasificación. */
  shortened: { laps: number; order: number[]; fin: number[]; lapsByCar?: Record<number, number> } | null = null;
  onEvent?: (e: RaceEvent) => void;
  private weatherAcc = 0;
  private lastRainMsg = -999;
  private wasRaining = false;
  private tRef: number[];
  /** Topes de velocidad (m/s, en la escala de vref) del virtual y del coche de seguridad en este circuito (ver NEUTRAL_LAP). */
  neutralCap!: { vsc: number; sc: number; chase: number };
  private trimW: number[];
  /** El mejor agarre y la mejor potencia de la parrilla: la referencia de TEAM_SPREAD. */
  private topTeam = { agarre: 0, potencia: 0 };
  /** Lo que pesa en este circuito cada tipo de curva (lenta, media, rápida) en lo que depende del agarre. */
  private bandShare: [number, number, number] = [1 / 3, 1 / 3, 1 / 3];
  private cornerW: number[];
  private estimating = false;
  /** Energía recuperada por vuelta (MJ) y cómo se reparten la recarga y el gasto entre los minisectores. */
  ersLap = 6;
  /** Tope de recarga por vuelta (MJ) aplicado en este circuito (2027+, Art. B7.2.1c). */
  ersCap = 8.5;
  private ersIn: number[] = [];
  private ersOut: number[] = [];
  /** Tiempo de referencia (s) por vuelta en zonas DRS (2011-2025) y en zonas X/MO (2026). */
  private drsTime = 12;
  private moTime = 18;
  /** Aero activa 2026 desactivada por dirección de carrera debido a pista mojada (todos corren en Modo Z). */
  xModeWetOff = false;
  /** Condiciones de baja adherencia declaradas por dirección de carrera (2027+, Art. B1.5.11). */
  lowGrip = false;
  /** Overtake Mode habilitado (2027+, Art. B7.2.2). */
  overtakeEnabled = false;
  scRestartLap = -1;
  /** ¿Se declaró pista mojada o baja adherencia durante Q1/SQ1? (exime del 107 %, Art. B2.2.3b/B2.4.3b). */
  q1Wet = false;
  /** Salida tras SC en lluvia extrema 2027+: neumáticos W obligatorios (Art. B6.3.7). */
  mandatoryWetStart = false;
  /** ¿La sesión tuvo pista mojada o uso de neumáticos de lluvia/intermedios? (Art. B6.3.8b / B6.3.9b). */
  sessionWet = false;
  /** Distancia (m) tras la línea de salida en la que la salida en dos filas no aplica bloqueo longitudinal (antes de la primera frenada). */
  private launchClear = 330;
  private carsById: Car[] = [];
  private sectorMs: number[][] = [[], [], []];
  private teamIdx = new Map<string, number>();
  private teamCount = 1;
  private _tyreEnv: Parameters<typeof updateSet>[1] = { trackT: 0, airT: 0, water: 0, eF: 0, eR: 0, push: 1, carWear: 1, abrasiveness: 1, rubber: 1, slideF: 0, slideR: 0, rough: 1 };
  private _yellowsPrunedAt = -1;
  private _debrisPrunedAt = -1;
  private _isRace = false;
  private _isY2027 = false;
  private _isMo = false;
  private _activeAero = false;
  private _maxOvertake = 0;
  private _partsTotalS = 0;
  private _partsPrefixS: number[] = [];
  private _qualiEvoPart = -1;
  private _qualiEvoT = -1;
  private _qualiEvoVal = 0;
  private _msMoScale: Float64Array = new Float64Array(0);
  private _msXKm: Float64Array = new Float64Array(0);
  private _msYKm: Float64Array = new Float64Array(0);
  private _msRain: Float64Array = new Float64Array(0);
  private _carPower: Float64Array = new Float64Array(0);
  private _carEnergy: Float64Array = new Float64Array(0);
  private _carFuelLap: Float64Array = new Float64Array(0);
  private _carRough: Float64Array = new Float64Array(0);
  private _carSqrtRough: Float64Array = new Float64Array(0);
  private _carErsEff: Float64Array = new Float64Array(0);
  private _carMsPace: Float64Array = new Float64Array(0);
  private _carBasePower: Float64Array = new Float64Array(0);
  private _carMoralK: Float64Array = new Float64Array(0);
  private _carBallast: Float64Array = new Float64Array(0);
  private _carAireSucio: Float64Array = new Float64Array(0);
  private _fuelHalfMass = 0;
  private _rubCached = -1;
  private _rubGrip = 1;
  private _carHasSu: Uint8Array = new Uint8Array(0);
  private _carSuEa0: Float64Array = new Float64Array(0);
  private _carSuEr0: Float64Array = new Float64Array(0);
  private _carSuPen0: Float64Array = new Float64Array(0);
  private _suWk0: Float64Array = new Float64Array(0);
  private _suV0: Float64Array = new Float64Array(0);
  private _suWk1: Float64Array = new Float64Array(0);
  private _suV1: Float64Array = new Float64Array(0);
  private _rainClock = -1;
  private _rainAvg = 0;
  private _rainMax = 0;
  private _suEa = 0;
  private _suEr = 0;
  private _suPen = 0;
  private _msT = 0;
  private _msGrip = 0;
  private _msHasSu = false;
  private _msTrim = 0;
  private _onPos: Float64Array = new Float64Array(0);
  private _vStep0: Float64Array = new Float64Array(0);
  private _obs: Car[] = [];
  private _latDt = -1;
  private _latK = 0;
  private _latKq = 0;
  /** Reglajes: lo que no cambia en la sesión (ver setup.ts y setupAt). */
  private setupK: { opt: Setup; dragPerA: number; aeroMean: number; lapRef: number; mean: { wk: number; v: number }[] } | null = null;

  /** Reglamento de la época: DRS o modo adelantamiento, KERS o batería, coche de seguridad virtual. */
  era: Era;
  /** Modo escenario: lo que pasa cuando el líder cierra una vuelta (por ejemplo, un coche de seguridad de la carrera real). */
  onLap: ((lap: number) => void)[] = [];
  /** Modo escenario: lo que pasa a un tiempo dado de la sesión (s), a mitad de vuelta. */
  timers: { t: number; fn: () => void }[] = [];
  /** Nombre corto de la ayuda para adelantar («MO», «DRS») o null si no hay. */
  get aidShort(): string | null { return this.era.ayuda === "mo" ? "MO" : this.era.ayuda === "drs" ? "DRS" : null; }
  /** Nombre de la parte eléctrica («Batería», «KERS») o null si no hay (2010). */
  get ersLabel(): string | null { return this.era.ers <= 0 ? null : this.era.ers < 0.3 ? "KERS" : "Batería"; }
  /** Coche del jugador con prioridad estratégica fijada en la reunión previa. */
  reunionPrioridad?: number;

  constructor(public opt: SessionOptions) {
    this.era = opt.era ?? (opt.year ? eraOf(opt.year) : ERA_2026);
    this.reunionPrioridad = opt.reunion?.prioridad;
    this.kind = opt.kind;
    this.track = opt.track;
    applyNomination(this.track.def.compuestos, this.track.def.intermedio);
    this.N = this.track.ms.length;
    this.celdas = this.track.celdas;
    // el último que empieza a PIT_DECIDE m o más de la entrada; antes era siempre el tercero por el final, y en algunos
    // circuitos la orden llegaba a 24 m, con el carril de boxes ya separado de la pista
    this.msParada = this.N - 3;
    while (this.msParada > 1 && this.track.pit.entry - this.track.ms[this.msParada].s0 < PIT_DECIDE) this.msParada--;
    this.rng = new Rng(opt.seed);
    this.moodS = ((opt.seed ^ 0x5bd1e995) >>> 0) || 1;
    this.blueS = ((opt.seed ^ 0x1b873593) >>> 0) || 1;
    this.moveS = ((opt.seed ^ 0x85ebca6b) >>> 0) || 1;
    this.pitOutS = ((opt.seed ^ 0x27d4eb2f) >>> 0) || 1;
    for (const [a, b, k] of opt.rivals ?? []) this.rivalK[pairKey(a, b)] = clamp(k, 0, 1);
    this.weather = opt.weather;
    this.water = Float64Array.from(opt.water.length === this.N ? opt.water : new Array(this.N).fill(0));
    this.waterOff = Float64Array.from(opt.waterOff?.length === this.N ? opt.waterOff : this.water);
    if (this.celdas < this.N) for (const w of [this.water, this.waterOff]) w[this.celdas] = w[0]; // la misma celda
    this.rubber = opt.rubber;
    this.hidden = opt.hidden;
    this.sprintWeekend = opt.sprintWeekend;
    this.pkgTest = opt.pkgTest;
    this.lapRefRace = this.track.refLap;
    this.tRef = this.track.ms.map((m) => msTimeAtGrip(m, 1));
    {
      // el tope con el que la vuelta dura NEUTRAL_LAP veces la de referencia (por bisección sobre vref)
      const v = this.track.vref, base = v.reduce((a, x) => a + 1 / x, 0);
      const capFor = (k: number) => {
        let lo = 5, hi = 150;
        for (let i = 0; i < 40; i++) { const c = (lo + hi) / 2; if (v.reduce((a, x) => a + 1 / Math.min(x, c), 0) > k * base) lo = c; else hi = c; }
        return (lo + hi) / 2;
      };
      this.neutralCap = { vsc: capFor(NEUTRAL_LAP.vsc), sc: capFor(NEUTRAL_LAP.sc), chase: capFor(NEUTRAL_LAP.chase) };
    }
    {
      // reparto del recorte de energía por minisector: sobre todo a fondo, algo en curva; suma lo mismo en la vuelta
      const w = this.track.ms.map((m) => 0.3 + 0.7 * m.throttle);
      const k = this.tRef.reduce((a, t) => a + t, 0) / this.tRef.reduce((a, t, i) => a + t * w[i], 0);
      this.trimW = w.map((x) => x * k);
      const wc = this.track.ms.map((m) => 0.3 + 0.7 * (1 - m.throttle));
      const kc = this.tRef.reduce((a, t) => a + t, 0) / this.tRef.reduce((a, t, i) => a + t * wc[i], 0);
      this.cornerW = wc.map((x) => x * kc);
    }
    // Batería dentro de la vuelta: se recupera donde se frena o se levanta y se gasta donde se va a fondo
    // (menos al final de las rectas, donde el reglamento recorta la potencia eléctrica). El saldo de la
    // vuelta sigue siendo el del modo elegido (ERS_NET): solo cambia cuándo entra y cuándo sale la energía.
    // Lo que se recupera en cada minisector sale de la frenada de verdad (bloque 6): la energía cinética que se pierde
    // frenando, con el tope de 350 kW mientras dura la frenada, más algo al levantar sin frenar.
    {
      const ms = this.track.ms, tr = this.track, nP = tr.vref.length;
      const brake = ms.map(() => 0);
      const harvestW = (this.era.harvestKw ?? 350) * 1e3;
      const harvestMJ = (this.era.harvestKw ?? 350) / 1000;
      for (let i = 0; i < nP; i++) {
        const v0 = tr.vref[i], v1 = tr.vref[(i + 1) % nP];
        if (v1 >= v0) continue;
        const ke = 0.5 * (MIN_MASS + 30) * (v0 * v0 - v1 * v1), cap = harvestW * (tr.ds / Math.max(10, (v0 + v1) / 2));
        brake[tr.msOfPoint[i]] += Math.min(ERS_ETA * ke, cap) / 1e6;
      }
      if (this.celdas < this.N) { // la celda partida por la meta recupera al mismo ritmo a los dos lados
        const total = brake[0] + brake[this.celdas];
        for (const i of [0, this.celdas]) brake[i] = total * ms[i].parte!;
      }
      const lift = ms.map((m, i) => harvestMJ * (1 - m.throttle) * this.tRef[i]);
      const off = ms.map((_, i) => brake[i] + ERS_LIFT * lift[i]);
      const on = ms.map((m, i) => m.throttle * clamp((345 - m.vAvg) / 60, 0.3, 1) * this.tRef[i]);
      const sOff = off.reduce((a, b) => a + b, 0) || 1, sOn = on.reduce((a, b) => a + b, 0) || 1;
      // lo que da de sí el circuito: 350 kW el 55 % del tiempo sin gas, con el tope de 8,5 MJ por vuelta (y topes por circuito en 2027+)
      const rawErs = clamp(0.55 * lift.reduce((a, b) => a + b, 0), 2.5, 8.5);
      const y27Ers = (opt.year ?? 2026) >= 2027;
      this.ersCap = y27Ers ? (ERS_CAP_2027[this.track.id] ?? 8.5) : 8.5;
      this.ersLap = y27Ers ? Math.min(rawErs, this.ersCap) : rawErs;
      this.ersIn = off.map((x) => x / sOff);
      this.ersOut = on.map((x) => x / sOn);
      this.drsTime = Math.max(4, ms.reduce((a, m, i) => a + (m.drs ? this.tRef[i] : 0), 0));
      this.moTime = Math.max(4, ms.reduce((a, m, i) => a + (m.xZone ? this.tRef[i] : 0), 0));
      this.launchClear = clamp(this.track.t1Dist - 15, 140, 330);
    }
    const y2027 = (opt.year ?? 2026) >= 2027;
    this.xModeWetOff = this.era.activeAero && this.avgWater() > XMODE_WET_OFF;
    this.lowGrip = y2027 && this.xModeWetOff;
    this.overtakeEnabled = y2027 ? (!isRaceKind(this.kind) && !this.lowGrip) : false;
    this.q1Wet = isQualiKind(this.kind) && (this.lowGrip || this.avgWater() >= WET.si);
    this.sessionWet = this.lowGrip || this.avgWater() >= WET.si;
    if (opt.heatHazard && isRaceKind(this.kind) && !opt.restore) {
      this.log({ kind: "control", text: "🌡️ Dirección de carrera: Alerta de calor (> 31 °C) — sistema de refrigeración obligatorio", important: true });
    }
    this.updateWind();
    // ¿compensa ir a rebufo de otro en una vuelta lanzada? (Monza sí; en circuitos de curvas, aire limpio)
    let bestG = 9, bestNet = 0;
    for (let g = 0.5; g <= 2.5; g += 0.1) {
      let net = 0;
      for (const m of this.track.ms) net += msTimeAtGrip(m, 1 - DIRTY_AIR * m.aero * m.cornerSens * dirtyAir(g)) - msTimeAtGrip(m, 1) - m.dDrag * tow(g) * m.throttle;
      if (net < bestNet) { bestNet = net; bestG = g; }
    }
    this.towTrack = bestNet < -0.05 && bestG < 1.4;
    this.outLapGap = this.towTrack ? Math.max(0.8, bestG) : 2.5;
    this.secStart = [0, this.track.ms.findIndex((m) => m.sector === 1), this.track.ms.findIndex((m) => m.sector === 2)];
    if (opt.setup) {
      // carga: lo que se gana en curva por paso se pierde en recta (la resistencia se ajusta para que la vuelta quede
      // igual); altura: el fondo ayuda donde pesa la carga y estorba en las curvas lentas (media pesada por el agarre)
      let gain = 0, dd = 0, wSum = 0, aSum = 0;
      for (const m of this.track.ms) {
        gain += msTimeAtGrip(m, 1) - msTimeAtGrip(m, 1 + SETUP_GRIP.a * m.aero);
        dd += m.dDrag;
        const w = msTimeAtGrip(m, 1) - msTimeAtGrip(m, 1.01);
        wSum += w; aSum += w * m.aero;
      }
      this.setupK = { opt: opt.setup.opt, dragPerA: dd > 0 ? gain / dd : 0, aeroMean: wSum > 0 ? aSum / wSum : 0.4, lapRef: this.tRef.reduce((a, b) => a + b, 0), mean: [] };
    }
    let t0 = 0, t1 = 0;
    for (const m of this.track.ms) { t0 += msTimeAtGrip(m, 1); t1 += msTimeAtGrip(m, 0.99); }
    this.secPerGrip = t1 - t0;
    // 2026: ~72 kg para 305 km; 2027: +5 % flujo de combustible en carreras acortadas a 290 km
    const raceKm = this.era.raceKm ?? 305;
    const fuelFlowK = this.era.fuelFlowK ?? 1;
    this.fuelPerLap = (72 * fuelFlowK * this.track.length) / 305000;
    const defaultLaps = this.kind === "RACE" && raceKm < 305
      ? Math.min(this.track.laps, Math.max(1, Math.ceil((raceKm * 1000) / this.track.length)))
      : this.track.laps;
    this.laps = opt.laps ?? defaultLaps;
    this.durationS = (opt.minutes ?? 60) * 60;
    if (this.kind === "Q") { this.parts = partsFor(y2027 ? Q_PARTS_2027 : Q_PARTS, opt.entrants.length); this.breaks = y2027 ? Q_BREAKS_2027 : Q_BREAKS; }
    if (this.kind === "SQ") { this.parts = partsFor(SQ_PARTS, opt.entrants.length); this.breaks = y2027 ? SQ_BREAKS_2027 : SQ_BREAKS; }
    if (this.parts.length) this.durationS = this.parts[0].minutes * 60;
    if (!isRaceKind(this.kind) && !opt.restore && opt.preOpen && opt.preOpen > 0) this.preOpen = opt.preOpen;

    this.topTeam = { agarre: Math.max(...opt.entrants.map((e) => e.team.agarre)), potencia: Math.max(...opt.entrants.map((e) => this.teamPower(e.team))) };
    {
      const w = [0, 0, 0];
      this.track.ms.forEach((m, i) => { for (let b = 0; b < 3; b++) w[b] += m.band[b] * m.cornerSens * this.tRef[i]; });
      const sum = w[0] + w[1] + w[2] || 1;
      this.bandShare = [w[0] / sum, w[1] / sum, w[2] / sum];
    }
    for (const e of opt.entrants) {
      const d = e.d, team = e.team;
      const car: Car = {
        id: e.id, e, d, team, player: e.player,
        loc: "garage", s: 0, gridS: 0, v: 0,
        tyres: null, usedCompounds: new Set(), stops: 0,
        fuel: 20, soc: SOC_MAX * 0.95,
        push: 2, engine: 1, ers: 1, pitRequest: null,
        wing: 0, floor: 0, delay: 0, msK: -1, lat: 0, latOff: 0, latWant: 0, cross: [], lapTimes: [], lapStart: 0, best: Infinity, bestByPart: [], lapValid: true,
        noise: 0, followGap: 99, aheadId: -1, drs: false, drsEligible: false,
        grant: -1, grantUntil: 0, finishT: 0, plan: { stints: [] }, lastPitLap: -1,
        ...this.carPace(d.ritmo, team, e.form ?? 0),
        wearMult: team.desgaste * (1.18 - d.neumaticos * 0.002),
        slowPuncture: false, autoPush: !e.player, autoErs: true, auto: true, gapWant: 2.5,
        queue: [], eliminated: false, sessionLaps: 0, testLaps: 0, stintW0: 0, stintL0: 0, learnedLap: -99, lastImpede: -1,
        secCur: [NaN, NaN, NaN], secLast: [NaN, NaN, NaN], secBest: [Infinity, Infinity, Infinity], lastLapValid: true, bestTyreByPart: [], bestSecs: [], bestSecsByPart: [], bestWaterByPart: [], stintLog: [], puKm: 0,
      };
      const su = opt.setup?.cars[e.id];
      if (su) car.setup = { a: su.a, r: su.r };
      if (opt.sinRegla) car.sinRegla = true;
      const mo = opt.moral?.[e.id];
      if (mo !== undefined) car.moral = clamp(mo, 0, 100);
      const ru = e.player ? opt.reunion?.cars[e.id] : undefined;
      if (ru) {
        car.compromiso = clamp(ru.compromiso, -1, 1);
        if (ru.ordenes) car.ordenes = { ...ru.ordenes };
        if (ru.planB) car.planB = { stints: ru.planB.stints.map((x) => ({ ...x })), stops: ru.planB.stops, disparador: ru.planB.disparador, estado: "armado" };
      }
      this.cars.push(car);
      this.carsById[car.id] = car;
      if (!this.teamIdx.has(team.id)) this.teamIdx.set(team.id, this.teamIdx.size);
    }
    this.teamCount = Math.max(1, this.teamIdx.size);
    this._isRace = isRaceKind(this.kind);
    this._isY2027 = y2027;
    this._isMo = this.era.ayuda === "mo";
    this._activeAero = this.era.activeAero;
    const moBonus = this.era.moBonus ?? 1;
    this._msMoScale = new Float64Array(this.N);
    this._msXKm = new Float64Array(this.celdas);
    this._msYKm = new Float64Array(this.celdas);
    this._msRain = new Float64Array(this.N);
    this._suWk0 = new Float64Array(this.N);
    this._suV0 = new Float64Array(this.N);
    this._suWk1 = new Float64Array(this.N);
    this._suV1 = new Float64Array(this.N);
    this._suWk0.fill(-1);
    this._suWk1.fill(-1);
    this._fuelHalfMass = MIN_MASS + 0.5 * this.fuelPerLap * this.laps;
    let maxOv = 0;
    for (const m of this.track.ms) {
      const mi = m.i;
      this.sectorMs[m.sector].push(mi);
      if (m.overtake > maxOv) maxOv = m.overtake;
      this._msMoScale[mi] = this._isMo ? clamp((m.vAvg - 190) / 85, 0.35, 1.15) * moBonus : 1;
      if (mi < this.celdas) {
        this._msXKm[mi] = m.x / 1000;
        this._msYKm[mi] = m.y / 1000;
      }
    }
    this._maxOvertake = maxOv;
    let pref = 0;
    this._partsPrefixS = new Array(this.parts.length);
    for (let i = 0; i < this.parts.length; i++) {
      this._partsPrefixS[i] = pref;
      pref += this.parts[i].minutes * 60;
    }
    this._partsTotalS = pref;
    const maxId = this.carsById.length;
    this._carPower = new Float64Array(maxId);
    this._carEnergy = new Float64Array(maxId);
    this._carFuelLap = new Float64Array(maxId);
    this._carRough = new Float64Array(maxId);
    this._carSqrtRough = new Float64Array(maxId);
    this._carErsEff = new Float64Array(maxId);
    this._carMsPace = new Float64Array(maxId * this.N);
    this._carBasePower = new Float64Array(maxId);
    this._carMoralK = new Float64Array(maxId);
    this._carBallast = new Float64Array(maxId);
    this._carAireSucio = new Float64Array(maxId);
    this._carHasSu = new Uint8Array(maxId);
    this._carSuEa0 = new Float64Array(maxId);
    this._carSuEr0 = new Float64Array(maxId);
    this._carSuPen0 = new Float64Array(maxId);
    this._onPos = new Float64Array(this.cars.length);
    const msArr = this.track.ms;
    const topPot = this.topTeam.potencia;
    for (const c of this.cars) {
      const id = c.id;
      const energy = this.teamEnergy(c.team);
      const rough = driverRough(c.d.neumaticos);
      const teamPot = this.teamPower(c.team);
      this._carPower[id] = teamPot;
      this._carBasePower[id] = (topPot + (teamPot - topPot) * TEAM_SPREAD) * 0.6;
      this._carEnergy[id] = energy;
      this._carFuelLap[id] = this.fuelPerLap * (c.team.consumo ?? 1);
      this._carRough[id] = rough;
      this._carSqrtRough[id] = Math.sqrt(rough);
      const ersPot = c.team.potenciaErs ?? c.team.potencia;
      this._carErsEff[id] = this.era.ers >= 0.8 ? clamp(1 + (ersPot - 0.3) * 0.035 - (energy - 1) * 0.18, 0.88, 1.06) : 1;
      this._carMoralK[id] = moralPaceK(c.moral);
      this._carBallast[id] = opt.heatHazard && this._isRace && opt.coolingVest?.[id] === false ? 0.5 : 0;
      if (opt.lastre?.[id]) this._carBallast[id] += opt.lastre[id];
      this._carAireSucio[id] = c.team.aireSucio ?? 1;
      const pb0 = c.paceBand[0], pb1 = c.paceBand[1], pb2 = c.paceBand[2];
      const base = id * this.N;
      for (let i = 0; i < this.N; i++) {
        const mb = msArr[i].band;
        this._carMsPace[base + i] = pb0 * mb[0] + pb1 * mb[1] + pb2 * mb[2];
      }
    }
    if (this.setupK) {
      const K = this.setupK;
      let sum0 = 0, n0 = 0;
      for (let i = 0; i < this.cars.length; i++) {
        const s = this.cars[i].setup;
        if (s) {
          const ea0 = s.a - K.opt.a, er0 = s.r - K.opt.r;
          sum0 += SETUP_Q.a * ea0 * ea0 + SETUP_Q.r * er0 * er0 * (er0 < 0 ? 1.3 : 1);
          n0++;
        }
      }
      const mean0 = n0 ? sum0 / n0 : 0;
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        const s = c.setup;
        if (!s) continue;
        const id = c.id;
        const ea = s.a - K.opt.a, er = s.r - K.opt.r;
        this._carHasSu[id] = 1;
        this._carSuEa0[id] = ea;
        this._carSuEr0[id] = er;
        this._carSuPen0[id] = (SETUP_Q.a * ea * ea + SETUP_Q.r * er * er * (er < 0 ? 1.3 : 1) - mean0) / K.lapRef;
      }
    }
    if (opt.restore) { /* el estado llega de una instantánea */ }
    else if (isRaceKind(this.kind)) this.setupRace(opt.grid ?? opt.entrants.map((e) => e.id));
    else if (isPracticeKind(this.kind)) for (const c of this.cars) c.queue = practiceProgram(this, c);
  }

  get L() { return this.track.length; }
  /** Combustible por vuelta de un coche (kg): el de referencia del circuito por el consumo de su equipo. */
  fuelLap(c: Car) {
    const v = this._carFuelLap[c.id];
    return v > 0 ? v : this.fuelPerLap * (c.team.consumo ?? 1);
  }
  carById(id: number) { return this.carsById[id]; }

  /** Avisa a la sonda de adelantamientos, si la hay (solo lee: ver SondaEvento). */
  private sondear(fase: SondaFase, c: Car, a: Car, datos?: SondaEvento["datos"]) {
    if (!this.sonda) return;
    const L = this.L, tr = this.track;
    const m = ((c.s % L) + L) % L;
    let dist = (((a.s - c.s) % L) + L) % L;
    if (dist > L / 2) dist -= L;
    this.sonda({ fase, t: this.t, c: c.id, a: a.id, vuelta: this.lapsDone(c) + 1, m, ms: tr.msOfPoint[Math.min(tr.msOfPoint.length - 1, Math.floor(m / tr.ds))], hueco: c.followGap, dist, lat: (c.lat ?? 0) - (a.lat ?? 0), vC: c.v, vA: a.v, datos });
  }

  log(e: Omit<RaceEvent, "t" | "lap">) {
    // en carrera, tras la bandera a cuadros, los mensajes son de la última vuelta (no de una más)
    const lap = Math.max(1, this.leaderLap + 1);
    const ev = { ...e, t: this.t, lap: isRaceKind(this.kind) ? Math.min(this.laps, lap) : lap };
    this.events.push(ev);
    this.onEvent?.(ev);
  }

  private _syncRain() {
    if (this._rainClock === this.weather.clock) return;
    const { avg, max } = rainAtBatch(this.weather, this._msXKm, this._msYKm, this._msRain);
    this._rainAvg = avg;
    this._rainMax = max;
    this._rainClock = this.weather.clock;
  }
  rainOnTrack(): number {
    this._syncRain();
    return this._rainAvg;
  }
  maxRainOnTrack(): number {
    this._syncRain();
    return this._rainMax;
  }
  avgWater(): number {
    let w = 0;
    for (let i = 0; i < this.celdas; i++) w += this.water[i];
    return w / this.celdas;
  }
  sectorWater(): number[] {
    const out = [0, 0, 0];
    for (let s = 0; s < 3; s++) {
      const idxs = this.sectorMs[s];
      let sum = 0;
      for (let i = 0; i < idxs.length; i++) sum += this.water[idxs[i]];
      out[s] = idxs.length ? sum / idxs.length : 0;
    }
    return out;
  }

  // ---------------------------------------------------------------- carrera
  private setupRace(grid: number[]) {
    this.lapOrder[0] = [...grid];
    const now = this.avgWater();
    const y2027 = (this.opt.year ?? 2026) >= 2027;
    // con mucha agua la carrera empieza detrás del coche de seguridad, hasta que se pueda correr
    if (now > WET_SC_START) {
      this.flag = "sc";
      this.scLapsLeft = 2;
      this.scWet = true;
      if (y2027) {
        this.mandatoryWetStart = true;
        const cut = Math.max(1, this.scLapsLeft - 1);
        this.laps = Math.max(1, this.laps - cut);
        this.log({ kind: "control", text: `🟨 Salida detrás del coche de seguridad (${now.toFixed(1)} mm): neumáticos de lluvia extrema (W) obligatorios y carrera reducida en ${cut} ${cut === 1 ? "vuelta" : "vueltas"} (Art. B5.10.7 / B6.3.7)`, important: true, code: "sc" });
      } else {
        this.log({ kind: "control", text: `🟨 Salida detrás del coche de seguridad: demasiada agua en pista (${now.toFixed(1)} mm)`, important: true, code: "sc" });
      }
    }
    const pls = this.opt.pitLaneStart ?? {};
    const gridCars = grid.filter((id) => !pls[id]);
    const pitCars = grid.filter((id) => !!pls[id]);
    gridCars.forEach((id, i) => {
      const c = this.carById(id);
      c.loc = "track";
      c.gridS = this.track.salida - 12 - i * 8;
      c.s = c.gridS;
      this.gridSlot(c, i);
      c.fuel = this.fuelLap(c) * this.laps * this.rng.range(0.985, 1.01) + 0.8;
      if (c.player) c.fuel = this.fuelLap(c) * this.laps + 0.5;
      this.rollLaunch(c);
    });
    pitCars.forEach((id, pitIdx) => {
      const c = this.carById(id);
      c.loc = "lane_out";
      c.pitStart = true;
      c.pitStartOrder = pitIdx;
      c.lane = { t: 0, total: 0.5 + pitIdx * 0.5 };
      c.gridS = this.track.salida - 12 - (gridCars.length + pitIdx) * 8;
      c.s = c.gridS;
      c.v = 0;
      c.fuel = this.fuelLap(c) * this.laps * this.rng.range(0.985, 1.01) + 0.8;
      if (c.player) c.fuel = this.fuelLap(c) * this.laps + 0.5;
      this.log({ kind: "control", carId: c.id, important: c.player, text: `🔧 ${c.d.abrev} sale desde el pit-lane (${pls[id].why})` });
    });
    for (const c of this.cars) {
      if (!grid.includes(c.id)) { c.loc = "out"; c.retireReason = "no sale"; continue; }
      c.plan = planStrategy(this, c, c.e.knowledge, 0, null, 0, this.rng.fork());
      let start = c.plan.stints[0]?.c ?? "M";
      // el muro no mira solo el agua de ahora: también hacia dónde va (radar y previsión)
      const wet = this.startWater(c);
      if (this.mandatoryWetStart) start = "W";
      else if (wet > WET.iw * 1.05) start = "W"; else if (wet > WET.si && DRY.includes(start)) start = "I";
      const set = pickSet(c, start, true) ?? pickSet(c, start, false) ?? c.e.sets.find((s) => !s.returned && !s.conditionalWet && DRY.includes(s.c))!;
      this.mount(c, set);
      if (this.flag === "green" && !c.pitStart) this.formationLap(c);
    }
  }

  /** La salida de cada uno: reacción y tracción según su habilidad, con azar; de vez en cuando, una mala de verdad. */
  rollLaunch(c: Car) {
    const sk = c.d.salida ?? 85;
    const lr = this.rng.fork();
    const bad = lr.chance(0.03 * (1.9 - sk / 100));
    c.launch = { react: clamp(0.21 + Math.abs(lr.gauss(0, 0.03)) + (90 - sk) * 0.0015, 0.15, 0.45) + (bad ? lr.range(0.1, 0.3) : 0), k: clamp(lr.gauss(1 + (sk - 85) * 0.0025, 0.02), 0.93, 1.06) * (bad ? 0.98 : 1) };
  }

  /** ¿Está arrancando desde la parrilla (salida o salida parada tras bandera roja)? */
  private launching(c: Car, d = 400): boolean {
    if (this.lapsDone(c) === 0 && c.s - this.track.salida < d) return true;
    return this.launchT > 0 && c.gridS > 0 && c.s - c.gridS < d;
  }

  /** Tracción en la salida según el compuesto (el blando arranca mejor) y el agua. */
  private launchGrip(c: Car): number {
    const t = c.tyres;
    if (!t) return 1;
    const w = this.water[0] ?? 0;
    if (w > 0.05) return clamp(0.9 * waterGrip(t.c, w) / bestWaterGrip(w), 0.55, 0.92);
    // frente al medio: el blando ~3 % más de tracción y el duro ~3 % menos (no depende de la escala de compuestos)
    return 1 + (COMPOUNDS[t.c].base - COMPOUNDS.M.base) * 2.5;
  }

  mount(c: Car, set: TyreSet) {
    if (c.tyres && c.tyres !== set) this.inspect(c, c.tyres);
    if (isRaceKind(this.kind)) {
      const from = this.lapsDone(c);
      // antes de la salida, cambiar el neumático de salida sustituye al anterior
      if (this.t === 0) c.stintLog = [];
      c.stintLog.push({ c: set.c, from, used: set.laps > 0 });
    }
    warmBlankets(set);
    set.punctured = false;
    c.tyres = set;
    c.usedCompounds.add(set.c);
    if (set.c === "I" || set.c === "W") this.sessionWet = true;
    c.stintW0 = setWear(set);
    c.stintL0 = set.laps;
    c.stintPushSum = 0;
    c.stintPushLaps = 0;
    c.stintGreenLaps = 0;
  }

  /** Agua que espera el equipo de c para las primeras vueltas: la de ahora y la prevista en ~6 min. */
  startWater(c: Car): number {
    const now = this.avgWater();
    const fc = teamForecast(this, c);
    const rainSoon = (fc.p50[0] + fc.p50[1]) / 2;
    let w = now;
    const evap = evaporation(this.weather);
    for (let i = 0; i < 6; i++) w = waterStep(w * (1 - CAR_DRY * 0.19 * 60), rainSoon, 60, evap);
    return 0.5 * now + 0.5 * w;
  }

  /** Agua media prevista minuto a minuto con esa lluvia (mm/h): drenaje, evaporación y lo que secan los coches. */
  projectWater(w0: number, rain: (min: number) => number, minutes: number): number[] {
    const evap = evaporation(this.weather);
    const out: number[] = [];
    let w = w0;
    for (let m = 0; m < minutes; m++) {
      w = waterStep(w * (1 - CAR_DRY * 0.19 * 60), rain(m + 0.5), 60, evap);
      out.push(w);
    }
    return out;
  }

  /** Cambia el neumático de salida (antes de la salida). */
  setStartTyre(c: Car, setId: string) {
    if (this.t > 0) return;
    const set = c.e.sets.find((s) => s.id === setId && !s.returned && !s.conditionalWet);
    if (!set) return;
    if (this.mandatoryWetStart && set.c !== "W") return;
    c.usedCompounds = new Set();
    this.mount(c, set);
    c.plan = planStrategy(this, c, c.e.knowledge, 0, set.c, set.laps, null); // un juego usado dura menos
  }
  setFuel(c: Car, marginLaps: number) {
    if (this.t > 0) return;
    c.fuel = this.fuelLap(c) * (this.laps + marginLaps) + 0.5;
  }
  fuelMargin(c: Car) {
    return (c.fuel - 0.5) / this.fuelLap(c) - this.laps;
  }
  /**
   * Vueltas de gasolina que sobrarán (o faltarán, en negativo) al ver la bandera con el ritmo y el
   * motor de ahora; con `ahorro`, en «Conservar» y motor «Ahorro». Con coche de seguridad se gasta la
   * mitad, así que es la cuenta prudente.
   */
  fuelProjection(c: Car, ahorro = false): number {
    const rate = this.fuelLap(c) * (ahorro ? ENGINE_FUEL[0] * PUSH_FUEL[0] : ENGINE_FUEL[c.engine] * PUSH_FUEL[c.push]);
    return c.fuel / rate - Math.max(0, this.laps - c.s / this.L);
  }
  /** ¿Hay que avisar a lo grande de la gasolina? En el último tercio de carrera (o las 8 últimas vueltas) y si no llega. */
  fuelAlert(c: Car): boolean {
    if (!isRaceKind(this.kind) || !c.player || this.autoPlayers || this.chequered || c.loc !== "track") return false;
    const left = this.laps - this.lapsDone(c);
    return left <= Math.max(8, Math.round(this.laps / 3)) && this.fuelProjection(c) < -0.15;
  }

  /** Orden: carreras por distancia; libres/clasificación por mejor vuelta. */
  order(): Car[] {
    if (!isRaceKind(this.kind)) return this.timingOrder();
    return [...this.cars].sort((a, b) => {
      const fa = a.loc === "fin", fb = b.loc === "fin";
      if (fa && fb) return this.lapsDone(b) - this.lapsDone(a) || a.finishT - b.finishT;
      if (fa !== fb) {
        const la = this.lapsDone(a), lb = this.lapsDone(b);
        if (la !== lb) return lb - la;
        // mismas vueltas: el que sigue en pista ya cruzó esa línea antes de la bandera y
        // terminará con una vuelta más (va delante); un retirado, en cambio, va detrás
        const other = fa ? b : a;
        if (other.loc === "out") return fa ? -1 : 1;
        return fa ? 1 : -1;
      }
      const oa = a.loc === "out", ob = b.loc === "out";
      if (oa !== ob) return oa ? 1 : -1;
      return b.s - a.s;
    });
  }

  /** Orden de clasificación/libres: eliminados al final por su parte. */
  timingOrder(): Car[] {
    const p = this.part;
    return [...this.cars].sort((a, b) => {
      if (this.parts.length) {
        const la = a.eliminated ? a.elimPart! : p, lb = b.eliminated ? b.elimPart! : p;
        if (la !== lb) return lb - la;
        const ta = a.bestByPart[la] ?? Infinity, tb = b.bestByPart[lb] ?? Infinity;
        if (ta !== tb) return ta - tb;
        // sin tiempo en esta parte: por la parte anterior
        for (let k = la - 1; k >= 0; k--) {
          const pa = a.bestByPart[k] ?? Infinity, pb = b.bestByPart[k] ?? Infinity;
          if (pa !== pb) return pa - pb;
        }
        return a.id - b.id;
      }
      if (a.best !== b.best) return a.best - b.best;
      return a.id - b.id;
    });
  }

  lapsDone(c: Car) { return Math.max(c.cerradas ?? 0, Math.floor(c.s / this.L)); }

  gapBetween(ahead: Car, behind: Car): number {
    const k = behind.msK;
    if (k < 0) return 0;
    const ta = ahead.cross[k], tb = behind.cross[k];
    if (ta === undefined || tb === undefined) return 0;
    return tb - ta;
  }

  /** Tiempo restante de la sesión o de la parte (s). */
  remaining(): number {
    if (isRaceKind(this.kind)) return 0;
    return Math.max(0, this.durationS - this.partT);
  }

  /** ¿Está cerrado (rojo) el semáforo de salida del pit-lane? */
  pitExitClosed(): boolean {
    if (isRaceKind(this.kind)) return this.flag === "red" || ((this.t === 0 || this.restartHold) && this.startHold < this.startHoldMax());
    return this.preOpen > 0 || this.inBreak > 0 || this.flag === "red" || this.chequered;
  }

  /** Segundos aproximados hasta que se ponga verde el semáforo de salida del pit-lane (0 si ya está abierto). */
  pitExitCountdown(): number {
    if (isRaceKind(this.kind)) return 0;
    if (this.preOpen > 0) return this.preOpen;
    if (this.inBreak > 0) return this.inBreak;
    if (this.flag === "red") return Math.max(0, this.flagTimer);
    return 0;
  }

  /** ¿Se puede sacar ahora un coche del garaje para hacer cola ante el semáforo rojo del pit-lane? */
  canQueueAtPitExit(): boolean {
    if (isRaceKind(this.kind) || this.chequered || this.remaining() <= 0) return false;
    return this.preOpen > 0 || this.inBreak > 0 || this.flag === "red";
  }

  /** Coches en cola (o rodando hacia ella) ante el semáforo de salida del pit-lane, por orden de llegada al semáforo. */
  pitExitQueue(): Car[] {
    return this.cars
      .filter((c) => c.loc === "lane_out" && c.lane?.waitLight)
      .sort((a, b) => {
        const qa = a.lane!.queueOrder, qb = b.lane!.queueOrder;
        if (qa !== undefined && qb !== undefined) return qa - qb;
        if (qa !== undefined) return -1;
        if (qb !== undefined) return 1;
        return (a.lane!.total - a.lane!.t) - (b.lane!.total - b.lane!.t);
      });
  }

  /** Abre ya el pit-lane (salta la cuenta atrás previa de la sesión). */
  openPitNow() {
    if (this.preOpen <= 0) return;
    this.preOpen = 0;
    this.log({ kind: "control", text: `🟢 Semáforo verde en el pit-lane · se abre ${this.parts.length ? this.parts[this.part].name : SESSION_NAMES[this.kind]}`, important: true, code: "empieza" });
  }

  /** Devuelve al garaje un coche que estaba haciendo cola ante el semáforo rojo. */
  cancelPitQueue(c: Car): boolean {
    if (c.loc !== "lane_out" || !c.lane?.waitLight) return false;
    this.toGarage(c);
    return true;
  }

  // ------------------------------------------------------------------ paso
  step() {
    if (this.finished) return;
    const dt = this.dt;
    // salida parada: los cinco semáforos se encienden de uno en uno (1 s cada uno) y se apagan tras una espera.
    // Mientras tanto no corre nada (ni el reloj, ni el tiempo, ni los coches): los resultados no cambian.
    if (this._isRace && (this.t === 0 || this.restartHold) && this.flag === "green" && (this.startHold ?? 0) < this.startHoldMax()) {
      this.startHold = (this.startHold ?? 0) + dt;
      if (this.startHold >= this.startHoldMax()) {
        if (this.restartHold) {
          this.restartHold = false;
          this.launchT = this.t;
          this.log({ kind: "control", text: "🟢 ¡Se apagan los semáforos! Se reanuda la carrera.", important: true });
        } else this.log({ kind: "control", text: "🟢 ¡Se apagan los semáforos! Arranca la carrera." });
      }
      return;
    }
    this.wall += dt;
    this.weatherAcc += dt;
    if (this.weatherAcc >= 5) {
      stepWeather(this.weather, this.weatherAcc / 60);
      this.updateWater(this.weatherAcc);
      this.updateWind();
      this.weatherAcc = 0;
      this.weatherRadio();
      this.torrentialCheck();
    }
    if (this.preOpen > 0) {
      this.preOpen = Math.max(0, this.preOpen - dt);
      this.stepPitQueue(dt);
      if (this.preOpen <= 0) {
        this.log({ kind: "control", text: `🟢 Semáforo verde en el pit-lane · se abre ${this.parts.length ? this.parts[this.part].name : SESSION_NAMES[this.kind]}`, important: true, code: "empieza" });
      }
      return;
    }
    if (this.inBreak > 0) {
      this.inBreak -= dt;
      this.stepPitQueue(dt);
      if (this.inBreak <= 0) this.startPart();
      return;
    }
    if (this.flag === "red") {
      const race = this._isRace;
      // La vuelta tras el coche de seguridad cuenta. Si la roja cayó en la última,
      // cerrar al inicio del paso, antes de cruzar la meta por boxes sin registrar la llegada.
      if (race && this.redLap >= this.laps) return this.abandon("bandera roja en la última vuelta");
      if (race) { this.suspended += dt; this.redDrive(dt); }
      else this.stepPitQueue(dt);
      this.flagTimer -= dt;
      // no se reanuda hasta que estén todos parados en la fila del pit-lane
      if (this.flagTimer <= 0 && race && this.cars.some((c) => c.loc === "track" && c.redQ && !c.redQ.held)) this.flagTimer = 5;
      if (this.flagTimer <= 0) {
        // con lluvia, no se reanuda hasta que la pista lo permita
        const tooWet = this.redReason === "rain" && (this.avgWater() > 1.5 || Math.max(...this.sectorWater()) > 1.7 || this.maxRainOnTrack() > 8);
        if (race) {
          // reglamento: la carrera no puede pasar de 3 h contando las suspensiones (1,5 h en sprint); si no queda
          // tiempo para reanudar con garantías, se da por terminada con lo corrido
          const win = this.kind === "SPRINT" ? SPRINT_WINDOW : RACE_WINDOW;
          const winTxt = this.kind === "SPRINT" ? "1,5 h" : "3 h";
          if (this.wall > win - 10 * 60) return this.abandon(tooWet ? "la pista sigue impracticable" : "no queda tiempo para reanudar");
          if (tooWet) {
            this.flagTimer = 60;
            if (this.wall - this.redWall > 60 && Math.floor((this.wall - this.redWall) / 1200) !== Math.floor((this.wall - this.redWall - 60) / 1200)) this.log({ kind: "control", text: `🟥 La carrera sigue suspendida: la pista no está en condiciones (agua ${this.avgWater().toFixed(1)} mm). Límite: ${winTxt} desde la salida.`, important: true });
            return;
          }
        } else if (tooWet && this.wall - this.redWall < 45 * 60) { this.flagTimer = 60; return; }
        this.resumeFromRed();
      }
      return;
    }
    this.t += dt;
    if (!this._isRace) this.partT += dt;
    if (this.timers.length) {
      let hasDue = false;
      for (let i = 0; i < this.timers.length; i++) if (this.timers[i].t <= this.t) { hasDue = true; break; }
      if (hasDue) {
        const due = this.timers.filter((x) => x.t <= this.t);
        this.timers = this.timers.filter((x) => x.t > this.t);
        for (const x of due) x.fn();
      }
    }
    this.updateFlags(dt);
    this.flagWatch();

    let leader: Car | null = null;
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if ((c.loc === "track" || c.loc === "pit") && (!leader || c.s > leader.s)) leader = c;
    }
    this.leaderId = leader ? leader.id : -1;

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const s0 = c.s;
      if (c.loc === "track") this.moveCar(c, dt);
      else if (c.loc === "pit") this.pitStep(c, dt);
      else if (c.loc === "lane_out" || c.loc === "lane_in") this.laneStep(c, dt);
      if (c.e.pu && c.s > s0 && c.s - s0 < 250) c.puKm += ((c.s - s0) / 1000) * PU_WEAR[c.engine] * (c.ers >= 2 ? 1.1 : 1);
    }
    this.interactions(dt);
    this.lateral(dt);
    this.flagWatch();
    if (!this._isRace) this.sessionTick();
    if (this.trainHold && this.flag === "sc") this.trainCheck();
    if (this.gridForm && this.flag === "sc") this.gridCheck();
    if (this._isRace) this.scCoche = mueveCoche(this, this.scCoche, dt);

    if (this._isRace) {
      let allDone = true;
      for (let i = 0; i < cars.length; i++) {
        const loc = cars[i].loc;
        if (loc !== "fin" && loc !== "out") { allDone = false; break; }
      }
      if (allDone) {
        this.finished = true;
        for (const id of this.ruleBreakers()) {
          const c = this.carById(id);
          this.log({ kind: "control", carId: c.id, text: !ruleSatisfied(c) ? `⛔ ${c.d.abrev} descalificado: no ha usado dos compuestos de seco` : `⛔ ${c.d.abrev} descalificado: muestra de combustible insuficiente (< 0,25 kg)`, important: true, code: "descalificado" });
        }
        this.log({ kind: "control", text: `🏁 ${SESSION_NAMES[this.kind]} terminada`, important: true, pause: true });
      }
    }
  }

  /** Cambio de presión dinámica por el viento en cada minisector (0,1 = +10 %: viento de cara). */
  windAir: Float64Array = new Float64Array(0);
  private updateWind() {
    const { speed, dir } = windNow(this.weather);
    const wx = Math.cos(dir) * speed, wy = Math.sin(dir) * speed;
    if (this.windAir.length !== this.N) this.windAir = new Float64Array(this.N);
    for (const m of this.track.ms) {
      const head = -(wx * m.hx + wy * m.hy); // km/h de cara (+) o de cola (−)
      const v = Math.max(60, m.vAvg);
      this.windAir[m.i] = Math.pow((v + head) / v, 2) - 1;
    }
  }

  private updateWater(dtS: number) {
    const w = this.weather;
    const evap = evaporation(w);
    const rain = this._msRain;
    const { avg: raining, max: maxR } = rainAtBatch(w, this._msXKm, this._msYKm, rain);
    if (this.celdas < this.N) rain[this.celdas] = rain[0];
    const water = this.water;
    const waterOff = this.waterOff;
    for (let i = 0; i < this.N; i++) {
      const r = rain[i];
      water[i] = waterStep(water[i], r, dtS, evap);
      waterOff[i] = Math.max(water[i], waterStep(waterOff[i], r, dtS, evap));
    }
    this._rainAvg = raining;
    this._rainMax = maxR;
    this._rainClock = w.clock;
    if (raining > 0.5) this.rubber = Math.max(0, this.rubber - 0.0004 * raining * dtS);
    if (!this.sessionWet && this.avgWater() >= WET.si) this.sessionWet = true;
  }

  private weatherRadio() {
    const r = this.maxRainOnTrack();
    const now = r > 0.4;
    if (now && !this.wasRaining && this.wall - this.lastRainMsg > 120) {
      this.lastRainMsg = this.wall;
      const wet = this.track.ms.filter((m) => !m.sigue && rainAt(this.weather, m.x / 1000, m.y / 1000) > 0.3);
      const secs = [...new Set(wet.map((m) => m.sector + 1))].sort();
      const all = wet.length > this.celdas * 0.8;
      const list = secs.length === 1 ? `el sector ${secs[0]}` : `los sectores ${secs.slice(0, -1).join(", ")} y ${secs[secs.length - 1]}`;
      const txt = all ? `🌧️ Empieza a llover en todo el circuito (${r.toFixed(1)} mm/h)` : secs.length === 3 ? `🌧️ Lluvia en zonas de los tres sectores; hay tramos aún secos` : `🌧️ Lluvia en ${list}; el resto sigue seco`;
      this.log({ kind: "weather", text: txt, important: true, code: "lluvia" });
    }
    if (!now && this.wasRaining && this.wall - this.lastRainMsg > 120) {
      this.lastRainMsg = this.wall;
      this.log({ kind: "weather", text: "🌤️ Deja de llover. La pista empezará a secarse por la trazada.", important: true, code: "seca" });
    }
    this.wasRaining = now;
    if (this.era.activeAero) {
      const aw = this.avgWater();
      const y2027 = (this.opt.year ?? 2026) >= 2027;
      if (isQualiKind(this.kind) && this.part === 0 && (this.lowGrip || aw >= WET.si)) this.q1Wet = true;
      if (!this.xModeWetOff && aw > XMODE_WET_OFF) {
        this.xModeWetOff = true;
        if (y2027) {
          this.lowGrip = true;
          this.overtakeEnabled = false;
          this.log({ kind: "control", text: "⚡ Dirección de carrera: condiciones de baja adherencia (Overtake desactivado, aero activa parcial)", important: true });
        } else {
          this.log({ kind: "control", text: "⚡ Dirección de carrera: aerodinámica activa (Modo X) desactivada por pista mojada", important: true });
        }
      } else if (this.xModeWetOff && aw < XMODE_WET_ON) {
        // Art. B1.5.11b.i: en Q/SQ solo puede volverse a adherencia normal si quedan más de 5 min en la tanda
        if (y2027 && isQualiKind(this.kind) && this.remaining() <= 300) return;
        this.xModeWetOff = false;
        if (y2027) {
          this.lowGrip = false;
          if (!isRaceKind(this.kind) && this.flag === "green") this.overtakeEnabled = true;
          this.log({ kind: "control", text: "🟢 Dirección de carrera: condiciones de adherencia normal (Straight Mode completo)", important: false });
        } else {
          this.log({ kind: "control", text: "🟢 Dirección de carrera: aerodinámica activa (Modo X) habilitada", important: false });
        }
      }
    }
  }

  /** ¿Puede este coche abrir el Modo X (baja resistencia) en una recta? */
  private xModeAllowed(c: Car): boolean {
    if (!this.era.activeAero || this.xModeWetOff) return false;
    if (this.flag !== "green") return false;
    // alerón delantero dañado: no puede abrir completamente el sistema activo delantero/trasero
    if (c.wing > 0.014) return false;
    return true;
  }

  private updateFlags(dt: number) {
    if (this.flag === "vsc") {
      this.flagTimer -= dt;
      if (this.flagTimer <= 0 && this.t >= this.clearAt) {
        this.flag = "green";
        this.log({ kind: "control", text: "🟢 Fin del coche de seguridad virtual", important: true, code: "verde" });
      }
    }
  }

  /** Neutraliza la carrera. `sev` (0 a 1): lo que tardan en limpiar (grúa, barreras, restos). */
  /**
   * Neutraliza la carrera. `sev` (0 a 1): lo que tardan en limpiar (grúa, barreras, restos). Con `tasks` (s de tareas en
   * pista, ver `incidentSite`), lo que dura sale de ellas. Si ya está neutralizada, no se quita una protección que siga
   * haciendo falta: un virtual sobre otro dura hasta acabar las tareas de los dos, y un coche de seguridad sobre otro
   * da las vueltas que hagan falta (antes, el segundo incidente no contaba).
   */
  deploy(kind: "vsc" | "sc", why: string, sev = 0.5, tasks?: number) {
    if (this.chequered || this.flag === "red") return;
    const lapSc = this.lapRefRace * SC_LAP_K;
    const scLaps = () => clamp(tasks !== undefined ? 2 + Math.ceil(tasks / lapSc) : 2 + Math.round(sev * 2.5) + this.rng.int(0, 1), 2, 6);
    if (this.flag === "sc") {
      if (tasks !== undefined) {
        const need = scLaps();
        if (need > this.scLapsLeft) { this.scLapsLeft = need; this.log({ kind: "control", text: `🟨 Sigue el coche de seguridad: otro incidente (${why})`, important: true, code: "sc" }); }
      }
      return;
    }
    if (kind === "vsc" && this.flag === "vsc") { this.flagTimer = tasks !== undefined ? Math.max(this.flagTimer, VSC_T0 + tasks) : this.flagTimer + 40; return; }
    // un coche de seguridad sobre un virtual: el virtual se acaba
    if (kind === "sc" && this.flag === "sc_in") return;
    this.flag = kind;
    this.stats[kind]++;
    if (kind === "vsc") {
      this.flagTimer = tasks !== undefined ? (VSC_T0 + tasks) * this.rng.range(0.9, 1.1) : this.rng.range(60, 110) + 120 * sev;
      this.log({ kind: "control", text: `🟡 COCHE DE SEGURIDAD VIRTUAL — ${why}`, pause: true, important: true, code: "vsc" });
    } else {
      this.scLapsLeft = scLaps();
      this.scCoche = despliegaCoche(this);
      this.log({ kind: "control", text: `🟨 COCHE DE SEGURIDAD — ${why}`, pause: true, important: true, code: "sc" });
    }
    this.planBFlag(kind);
    this.ordenNeutral(kind);
  }

  /** Lo nuevo que es en la F1: 1 novato, 0,5 en su segundo año, 0 a partir del tercero. */
  greenness(c: Car): number {
    const y = this.opt.year ?? 2026;
    const exp = c.d.debut === undefined ? 0 : y - c.d.debut;
    return exp <= 0 ? 1 : exp === 1 ? 0.5 : 0;
  }

  /** Un error le hace perder confianza (y si ya iba mal, más). */
  private shake(c: Car, x: number) {
    c.conf = clamp((c.conf ?? 0) - x, -1, 1);
    if (c.player && (c.conf ?? 0) < -0.45) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, tranquilo, respira. Vamos vuelta a vuelta.` });
  }

  /**
   * Vuelta de formación: los neumáticos salen de las mantas a 70 °C y en la vuelta cogen temperatura según el
   * compuesto (el blando se calienta antes que el duro) y el asfalto; en la parrilla se vuelven a enfriar algo.
   */
  formationLap(c: Car) {
    const t = c.tyres;
    if (!t) return;
    const gain = (FORMATION_GAIN[t.c] ?? 10) + 0.3 * (this.weather.trackT - 25) - 6 * Math.min(1, this.avgWater());
    for (const a of [t.F, t.R]) { a.tBulk = clamp(a.tBulk + gain, 50, 100); a.tSurf = a.tBulk + 3; }
  }

  /**
   * Cómo se defiende c: lo que pida el jugador o, en automático, lo que haría el equipo: cerrar la puerta en las
   * últimas vueltas cuando hay puntos en juego, y si no, defenderse sin más (lo normal).
   */
  /**
   * Pelea en duro: para el jugador, solo con la orden dada; para la IA (y en automático), los pilotos agresivos
   * endurecen su pilotaje en peleas clave: final de carrera con podio o zona de puntos en juego, duelos contra
   * rivales directos o relanzadas tras SC/roja (salvo pista muy mojada, daños o compañero fuera de podio final).
   */
  hard(c: Car, other?: Car): boolean {
    // regla de la reunión: entre tus pilotos, sin riesgos (o sin pelear, con las posiciones congeladas)
    if (other && c.team === other.team && c.player && this.opt.reunion?.regla && this.opt.reunion.regla !== "libres") return false;
    if (c.player && !this.autoPlayers) return c.risk === "duro";
    if (!isRaceKind(this.kind) || this.flag !== "green") return false;
    if (c.d.agresividad < 65) return false;
    if (c.wing > 0 || c.slowPuncture || c.tyres?.punctured || (c.tyres && c.tyres.F.wear > 0.85)) return false;
    if (this.avgWater() > 0.45) return false;
    if (other && this.lapsDone(c) !== this.lapsDone(other)) return false;
    const rem = this.laps - this.lapsDone(c);
    const ord = this.lapOrder[this.leaderLap];
    const pos = ord ? ord.indexOf(c.id) : -1;
    // contra su compañero solo arriesga al límite si es muy agresivo luchando por podio en el tramo final
    if (other && c.team === other.team) return c.d.agresividad >= 74 && rem <= 5 && pos >= 0 && pos < 3;
    // 1. Duelo contra rival directo (emparejamiento clásico o rivalidad de temporada)
    if (other && (rivals(c, other) || this.rivalOf(c, other) > 0.25) && (pos < 0 || pos < 12)) return true;
    if (c.d.agresividad < 68) return false;
    const sprint = this.kind === "SPRINT";
    // 2. Final de carrera con victoria/podio o límite de puntos en juego
    const lateWin = rem <= (sprint ? 4 : 10);
    if (lateWin && pos >= 0) {
      if (pos < (sprint ? 3 : 4)) return true; // victoria / podio
      const n = this.puestosConPuntos();
      if (pos >= n - 2 && pos < n + (sprint ? 1 : 2)) return true; // frontera de puntos
      if (c.d.agresividad >= 74 && rem <= (sprint ? 3 : 6) && pos < n) return true; // top puntos, pilotos muy agresivos
    }
    // 3. Relanzada tras coche de seguridad o bandera roja (las 2 vueltas antes de rehabilitar MO/DRS) en el top 10
    const afterRestart = this.leaderLap >= 2 && this.leaderLap + 1 < this.drsEnabledFromLap;
    if (afterRestart && c.d.agresividad >= 72 && pos >= 0 && pos < 10) return true;
    return false;
  }

  fightMode(c: Car): "normal" | "defend" | "yield" {
    const f = c.player && !this.autoPlayers ? c.fight ?? "auto" : "auto";
    if (f !== "auto") return f;
    const ord = this.lapOrder[this.leaderLap];
    const pos = ord ? ord.indexOf(c.id) : -1;
    const left = this.laps - this.lapsDone(c);
    // últimas 10 vueltas: todo el top 10 defiende puntos (o los que puntúen en un campeonato a medida)
    if (left <= 10 && pos >= 0 && pos < (this.opt.puntos?.length ?? 10)) return "defend";
    // cabeza y podio (P1-P3): defienden la posición en pista desde que se estabiliza la salida,
    // siempre que aún tengan goma (no se inmolan con gomas muertas ante estrategias distintas)
    if (pos >= 0 && pos < 3 && this.lapsDone(c) >= 2 && c.tyres && setWear(c.tyres) < COMPOUNDS[c.tyres.c].cliff) return "defend";
    return "normal";
  }

  /** Daño en el fondo: menos carga hasta el final (no se arregla en una parada) y algo más de riesgo de avería. */
  private damageFloor(c: Car, x: number, how: string) {
    c.floor = Math.min(0.03, c.floor + x);
    if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, daño en el fondo ${how}. Perdemos ~${(c.floor * 100 * this.secPerGrip).toFixed(1)} s por vuelta y no se puede arreglar en boxes.`, important: true, code: "fondo" });
  }

  /** Lo que cuesta por vuelta el alerón dañado (s). */
  wingLoss(c: Car) { return c.wing * 100 * this.secPerGrip; }

  /** ¿Se cambia el morro en esta parada? En automático, si lo que queda de carrera con el alerón cuesta más que el cambio. */
  private changeNose(c: Car): boolean {
    if (c.wing <= 0) return false;
    if (c.meatball) return true;
    const ch = c.player && !this.autoPlayers ? c.nose ?? "auto" : "auto";
    if (ch === "yes") return true;
    if (ch === "no") return false;
    return this.wingLoss(c) * (this.laps - this.lapsDone(c)) > NOSE_TIME;
  }

  /** Sanción de tiempo: se cumple en la próxima parada o se suma al final. */
  penalize(c: Car, secs: number, why: string, motivo?: RaceEvent["motivo"], cierra?: number) {
    if (c.loc === "out" || c.loc === "fin") return;
    c.penS = (c.penS ?? 0) + secs;
    this.stats.pens++;
    this.log({ kind: "control", carId: c.id, text: `⚖️ ${secs} s de sanción para ${c.d.abrev}: ${why}`, important: c.player, pause: c.player, code: "sancion", n: secs, motivo, cierra });
  }

  /** Sanción grave (Drive-Through o Stop-and-Go 10 s, Art. B1.9.5–6): 2 vueltas en verde o +20/+30 s en las 3 últimas. */
  imposePitPenalty(c: Car, kind: "dt" | "sg", why: string, motivo?: RaceEvent["motivo"]) {
    if (c.loc === "out" || c.loc === "fin") return;
    this.stats.pens++;
    const label = kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)";
    const eqSecs = kind === "dt" ? 20 : 30;
    if (this.chequered || this.laps - this.lapsDone(c) <= 3) {
      c.penS = (c.penS ?? 0) + eqSecs;
      this.log({ kind: "control", carId: c.id, text: `⚖️ ${label} para ${c.d.abrev} (${why}) → +${eqSecs} s al tiempo final (últimas 3 vueltas)`, important: c.player, pause: c.player, code: "sancion", n: eqSecs, motivo });
      return;
    }
    c.servePen = { kind, lapsLeft: 2, why };
    this.log({ kind: "control", carId: c.id, text: `⚖️ ${label} para ${c.d.abrev}: ${why} (2 vueltas en verde para cumplirlo)`, important: c.player, pause: c.player, code: "sancion", motivo });
  }

  /** Llega a meta: lo que no ha cumplido en una parada se suma al tiempo. */
  private finishCar(c: Car, t: number) {
    c.loc = "fin";
    c.finishT = t;
    if (c.servePen) {
      const sp = c.servePen;
      const eq = sp.kind === "dt" ? 20 : 30;
      c.penS = (c.penS ?? 0) + eq;
      this.log({ kind: "control", carId: c.id, text: `⚖️ ${c.d.abrev} no cumplió el ${sp.kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"}: +${eq} s`, important: c.player });
      c.servePen = undefined;
    }
    if (c.penS) {
      c.finishT += c.penS;
      c.penAdded = c.penS;
      this.log({ kind: "control", carId: c.id, text: `⚖️ A ${c.d.abrev} se le suman ${c.penS} s de sanción al tiempo final`, important: c.player });
      c.penS = 0;
    }
  }

  /** Límites de pista: a la tercera, bandera blanca y negra; a la cuarta, 5 s; y otros 5 cada tres más. */
  private trackLimits(c: Car, m: Minisector) {
    const n = (c.tlStrikes = (c.tlStrikes ?? 0) + 1);
    if (n === 3) this.log({ kind: "control", carId: c.id, text: `🏁 Bandera blanca y negra para ${c.d.abrev}: límites de pista`, important: c.player, code: "blancaNegra" });
    else if (n >= 4 && (n - 4) % 3 === 0) this.penalize(c, 5, `límites de pista (${n} veces)`, "limites");
    else if (c.player && n < 3) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, se ha pasado de los límites de pista en el sector ${m.sector + 1} (${n} de 3 antes de la bandera).`, code: "limites" });
  }

  /**
   * Los comisarios deciden sobre los toques: la culpa suele ser del que ataca, más si es agresivo y el otro no; en la
   * salida, con todos en grupo, casi siempre es un incidente de carrera. 5 s, o 10 s si acabó en pinchazo o accidente.
   */
  private stewards() {
    for (const p of this.probes.filter((x) => x.at <= this.t)) {
      const c = this.carById(p.c), a = this.carById(p.a);
      // moverse en la frenada (con su propio azar)
      if (p.move) {
        if (a.loc === "out" || a.loc === "fin") continue;
        if (this.moveRoll(MOVE2_PEN)) this.penalize(a, 5, `moverse en la frenada delante de ${c.d.abrev}`, "frenada", a.id);
        else this.log({ kind: "control", carId: a.id, text: `⚖️ ${a.d.abrev}: advertencia por moverse en la frenada delante de ${c.d.abrev}`, important: a.player || c.player, code: "sinSancion", other: c.id });
        continue;
      }
      if (this.rng.chance(p.lap1 ? 0.6 : 0.35)) {
        this.log({ kind: "control", carId: c.id, text: `⚖️ Toque entre ${c.d.abrev} y ${a.d.abrev}: sin sanción, incidente de carrera`, important: c.player || a.player, code: "sinSancion", other: a.id });
        continue;
      }
      // la culpa suele ser del que se mete en el sitio del otro: el que ataca o el que cierra la puerta tarde
      const blameC = clamp((p.byDef ? 0.3 : 0.62) + (c.d.agresividad - a.d.agresividad) / 120 + (this.hard(c, a) ? RISK_BLAME : 0) - (this.hard(a, c) ? RISK_BLAME : 0), 0.1, 0.9);
      const who = this.rng.chance(blameC) ? c : a, other = who === c ? a : c;
      if (who.loc === "out" || who.loc === "fin") continue;
      const closed = p.byDef && who === a;
      this.penalize(who, p.sev >= 0.6 ? 10 : 5, closed ? `cerrar la puerta tarde a ${other.d.abrev} y provocar un toque` : `provocar un toque con ${other.d.abrev}`, "toque", closed ? a.id : undefined);
    }
    this.probes = this.probes.filter((x) => x.at > this.t);
  }

  /** Doblados por el líder que siguen en pista (no en boxes). */
  lappedCars(): Car[] {
    const lead = this.leaderId >= 0 ? this.carById(this.leaderId) : null;
    if (!lead) return [];
    return this.cars.filter((c) => c.loc === "track" && lead.s - c.s > this.L);
  }

  /** El líder acelera: cada uno arranca al ver acelerar al de delante (un acordeón de unas décimas por coche). */
  private restartGo() {
    if (!this.scGo) return;
    this.scGo.t = this.t;
    this.order().filter((c) => c.loc === "track").forEach((c, i) => { c.scGoT = this.t + (i === 0 ? 0 : 0.2 + 0.12 * i + this.rng.range(0, 0.15) + (90 - c.d.salida) * 0.004); });
    this.log({ kind: "control", text: "🟢 El líder acelera: relanzada", important: false, code: "liderAcelera" });
  }

  /** Amarilla activa en ese minisector (o en el de antes: se avisa antes de llegar). */
  yellowAt(ms: number) {
    if (this._yellowsPrunedAt !== this.t && this.yellows.length) {
      this._yellowsPrunedAt = this.t;
      if (this.yellows.some((y) => y.until <= this.t)) this.yellows = this.yellows.filter((y) => y.until > this.t);
    }
    for (let i = 0; i < this.yellows.length; i++) {
      const y = this.yellows[i];
      const d = this.celdaMs(y.ms - ms); // cuántas celdas hay entre las dos
      if (d === 0 || d === 1 || d === this.celdas - 1) return y;
    }
    return undefined;
  }

  private yellow(ms: number, double: boolean, secs: number, why: string) {
    this.yellows.push({ ms, until: this.t + secs, double });
    this.log({ kind: "control", text: `⚠️ Bandera amarilla${double ? " doble" : ""} en el sector ${this.track.ms[ms].sector + 1}: ${why}`, code: "banderaAmarilla" });
  }

  /** Restos sin limpiar en ese minisector (pasado un margen tras caer para no pinchar al coche del propio incidente). */
  debrisAt(ms: number) {
    if (this._debrisPrunedAt !== this.t && this.debris.length) {
      this._debrisPrunedAt = this.t;
      if (this.debris.some((d) => d.until <= this.t)) this.debris = this.debris.filter((d) => d.until > this.t);
    }
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (this.celdaMs(d.ms - ms) === 0 && this.t - d.t0 >= 1.5) return d;
    }
    return undefined;
  }

  /** Lleva un coche hacia delante sin recorrer la pista (pit-lane y vuelta de formación tras una bandera roja). */
  private jumpTo(c: Car, sNew: number) {
    if (sNew > c.s) {
      const newK = Math.floor(sNew / this.L) * this.N + this.msIndexAt(sNew);
      for (let k = c.msK + 1; k <= newK; k++) {
        c.cross[k] = this.t;
        // vuelta por el pit-lane: no cuenta para la mejor vuelta ni para el ritmo
        if (k > 0 && k % this.N === 0) { c.lapTimes.push(this.lapRefRace * 1.6); c.lapStart = this.t; }
      }
      c.msK = Math.max(c.msK, newK);
      c.fuel = Math.max(0.5, c.fuel - (this.fuelLap(c) * 0.4 * (sNew - c.s)) / this.L);
    }
    c.s = sNew;
  }

  /** Bandera roja. En libres/clasificación todos al garaje; en carrera, se para con cambio libre de neumáticos. */
  redFlag(why: string, rain = false) {
    if (this.flag === "red" || this.chequered) return;
    if (!isRaceKind(this.kind) && this.remaining() <= 0) return;
    this.flag = "red";
    this.debris = [];
    this.stats.red++;
    this.redReason = rain ? "rain" : "crash";
    this.redWall = this.wall;
    this.redLap = this.leaderLap + 1;
    if (!isRaceKind(this.kind)) {
      this.flagTimer = rain ? this.rng.range(300, 600) : this.rng.range(240, 600);
      this.log({ kind: "control", text: `🟥 BANDERA ROJA — ${why}. Todos a boxes.`, pause: true, important: true, code: "roja" });
      for (const c of this.cars) if (c.loc === "track" || c.loc === "lane_out" || c.loc === "lane_in") this.toGarage(c);
      return;
    }
    // un coche de seguridad o una salida en marcha que hubiera quedan anulados
    this.scGo = null;
    this.gridForm = false;
    this.restartHold = false;
    if (this.redLap >= this.laps) {
      this.flagTimer = 0;
      this.log({ kind: "control", text: `🟥 BANDERA ROJA — ${why}. Última vuelta.`, important: true, code: "roja" });
      return;
    }
    this.flagTimer = rain ? this.rng.range(600, 900) : this.rng.range(900, 1800);
    this.log({ kind: "control", text: `🟥 BANDERA ROJA — ${why}. Carrera suspendida: todos despacio al pit-lane, en fila en el fast lane. Se pueden cambiar neumáticos y el morro.`, pause: true, important: true, code: "roja" });
    // la fila del fast lane, en el orden de carrera: el líder delante, junto a la salida del pit-lane
    const tr = this.track, L = this.L;
    const laneDist = L - tr.pit.entry + tr.pit.exit;
    const ord0 = this.order().filter((c) => c.loc === "track" || c.loc === "pit" || c.loc === "lane_out");
    // los doblados se ponen delante de la fila (junto a la salida): al reanudarse salen los primeros para desdoblarse
    const leadS = ord0[0]?.s ?? 0;
    for (const c of ord0) c.redLapped = leadS - c.s > L;
    for (const c of this.cars) { c.pitAt = undefined; c.scTyres = undefined; } // con la roja se cambian gomas y planes
    const ord = [...ord0.filter((c) => c.redLapped), ...ord0.filter((c) => !c.redLapped)];
    const gap = (this.redGap = Math.max(7.5, Math.min(RED_Q_GAP, (laneDist - tr.pit.fila - 20) / Math.max(1, ord.length))));
    this.trainHold = false;
    ord.forEach((c, i) => {
      c.scGoT = undefined;
      c.unlapFrom = undefined;
      c.unlap = undefined;
      c.gridAt = undefined;
      if (c.loc === "lane_out") {
        c.loc = "track";
        c.lane = undefined;
        c.pitStart = undefined;
        c.pitStartOrder = undefined;
      }
      if (c.loc === "pit" && c.pit) {
        // la parada en curso se completa y el coche se queda en el pit-lane (en DT/SG sin tocar neumáticos ni sumar parada)
        if (!c.pit.serve) {
          const set = c.e.sets.find((x) => x.id === c.pit!.setId);
          if (set && !c.pit.changed) { this.mount(c, set); c.stops++; c.lastPitLap = this.lapsDone(c); if (c.pit.noseChange) { c.wing = 0; c.meatball = undefined; } }
        }
        const entry = c.pit.entryS;
        c.pit = undefined;
        c.loc = "track";
        c.redQ = { entry, at: Math.max(c.s, entry + laneDist - tr.pit.fila - i * gap), held: false };
      } else {
        // la próxima entrada al pit-lane (si ya ha pasado la de esta vuelta o la boca del carril, o llega tan deprisa que
        // no puede frenar para tomarla, la de la siguiente: esa vuelta no cuenta, ver `redDrive()`)
        let entry = Math.floor(c.s / L) * L + tr.pit.entry;
        const frena = Math.max(0, c.v ** 2 - tr.pit.limit ** 2) / (2 * RED_BRAKE), falta = entry - c.s;
        // el que iba a parar y ha pasado la boca ya va por el carril, al otro lado del muro
        const enCarril = falta >= 0 && falta < tr.pit.boca && !!c.pitRequest && !c.pitHold;
        const extra = !enCarril && falta < Math.max(frena, tr.pit.boca);
        if (extra) entry += L;
        c.redQ = { entry, at: entry + laneDist - tr.pit.fila - i * gap, held: false, extra };
      }
      c.pitRequest = null;
      c.maneuver = undefined;
      c.delay = 0;
    });
  }

  /**
   * Bandera roja: cada coche va despacio hasta la entrada del pit-lane y por él, al límite de velocidad, hasta su sitio
   * en la fila del fast lane (no se para en su garaje). Allí se queda parado hasta que se reanude.
   * Guarda distancia con el de delante: si no, al frenar para la entrada se juntaban hasta pisarse.
   */
  private redDrive(dt: number) {
    const tr = this.track;
    // del que va más adelantado al último, para que cada uno vea dónde acaba de quedar el de delante
    const van = this.cars.filter((c) => c.loc === "track" && c.redQ).sort((a, b) => b.s - b.redQ!.entry - (a.s - a.redQ!.entry) || a.id - b.id);
    for (const [i, c] of van.entries()) {
      const q = c.redQ!;
      if (q.held) continue;
      // el que ya había pasado la entrada da una vuelta lenta para llegar: no cuenta (si no, llegaba a la fila con una
      // vuelta más que los que entraron a la vez, y podía doblar al que estaba parado en su box)
      if (q.extra && c.s >= q.entry) {
        q.extra = false;
        c.s -= this.L; c.msK -= this.N; q.entry -= this.L; q.at -= this.L;
        c.lapTimes.pop();
        c.cerradas = undefined;
      }
      const pos = ((c.s % this.L) + this.L) % this.L;
      const pi = Math.min(tr.vref.length - 1, Math.floor(pos / tr.ds));
      let v = c.s >= q.entry ? tr.pit.limit : Math.min(tr.vref[pi] * RED_PACE, RED_VMAX, Math.sqrt(tr.pit.limit ** 2 + 2 * 6 * (q.entry - c.s)));
      v = Math.min(v, Math.sqrt(2 * 5 * Math.max(0, q.at - c.s)) + 0.3);
      // en el carril, al que para más atrás que él lo pasa por el otro lado
      const va = c.s - q.entry, sitio = q.at - q.entry, o = van.slice(0, i).reverse().find((o) => va < 0 || o.redQ!.at - o.redQ!.entry > sitio);
      if (o) {
        // el que estaba en su parada puede quedar más cerca del sitio del siguiente: el hueco no le impide llegar
        const entre = o.redQ!.at - o.redQ!.entry - sitio, hueco = entre > 0 ? Math.min(RED_HUECO, entre - 0.5) : RED_HUECO;
        v = Math.min(v, Math.max(o.v * 0.5, o.v + 0.8 * (o.s - o.redQ!.entry - va - hueco - RED_HUECO_T * v)));
      }
      let sNew = c.s + v * dt;
      if (sNew >= q.at - 0.3) {
        sNew = q.at;
        v = 0;
        q.held = true;
      }
      c.v = v;
      this.jumpTo(c, sNew);
      if (q.held) this.redArrive(c);
    }
  }

  /** Llega a su sitio en el pit-lane: la IA decide neumáticos y morro; al jugador se le ofrece el menú. */
  private redArrive(c: Car) {
    if (!c.player || this.autoPlayers) {
      aiRedFlagTyres(this, c);
      if (c.wing > 0 && this.wingLoss(c) * (this.laps - this.lapsDone(c)) > 1) this.redFlagNose(c);
      return;
    }
    const ord = this.order().filter((o) => o.loc === "track");
    this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, en el pit-lane, P${ord.indexOf(c) + 1} en la fila. Podemos cambiar neumáticos${c.wing > 0 ? " y el morro" : ""} sin perder nada.`, important: true });
  }

  /** Cambio de neumáticos durante la bandera roja (no cuenta como parada). */
  redFlagChange(c: Car, setId: string) {
    if (!this.redHeld(c)) return false;
    const set = c.e.sets.find((x) => x.id === setId && !x.returned && !x.conditionalWet);
    if (!set || set === c.tyres) return false;
    this.mount(c, set);
    c.slowPuncture = false;
    c.plan = { stints: [...c.plan.stints.slice(0, c.stops), ...planStrategy(this, c, c.e.knowledge, this.lapsDone(c), set.c, set.laps, null).stints] };
    this.log({ kind: "pit", carId: c.id, text: `🔧 ${c.d.abrev} cambia a ${COMPOUNDS[set.c].name.toLowerCase()} durante la bandera roja`, important: c.player });
    return true;
  }

  /** ¿Está parado en la fila del pit-lane con la bandera roja (se le puede tocar el coche)? */
  redHeld(c: Car): boolean {
    return this.flag === "red" && isRaceKind(this.kind) && c.loc === "track" && !!c.redQ?.held;
  }

  /** Cambio de morro durante la bandera roja (gratis: la carrera está parada). */
  redFlagNose(c: Car) {
    if (!this.redHeld(c) || c.wing <= 0) return false;
    c.wing = 0;
    c.meatball = undefined;
    c.nose = undefined;
    this.log({ kind: "pit", carId: c.id, text: `🔧 ${c.d.abrev} cambia el morro durante la bandera roja`, important: c.player });
    return true;
  }

  /** Suspendida y no reanudada: clasificación al final de la penúltima vuelta antes de la suspensión. */
  private abandon(why: string) {
    const L = Math.max(0, this.redLap - 2);
    const ran = this.cars.filter((c) => c.retireReason !== "no sale");
    for (const c of ran) {
      if (c.loc !== "out" && c.servePen) {
        const eq = c.servePen.kind === "dt" ? 20 : 30;
        c.penS = (c.penS ?? 0) + eq;
        this.log({ kind: "control", carId: c.id, text: `⚖️ ${c.d.abrev} no pudo cumplir el ${c.servePen.kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"}: +${eq} s`, important: c.player });
        c.servePen = undefined;
      }
    }
    // Antes del primer paso del líder al cierre de L+1: descartar también las vueltas que
    // un doblado haya ganado después, incluso durante el regreso al pit-lane.
    const cutoff = Math.min(...ran.map((c) => c.cross[(L + 1) * this.N] ?? Infinity));
    const lapsByCar: Record<number, number> = {};
    for (const c of ran) {
      let n = Math.min(L, this.lapsDone(c));
      while (n > 0 && (c.cross[n * this.N] ?? Infinity) >= cutoff) n--;
      lapsByCar[c.id] = n;
    }
    if (this.kind === "RACE" && (this.opt.year ?? 2026) >= 2027) {
      for (const c of ran) {
        if (c.loc !== "out" && !ruleSatisfied(c)) {
          c.penS = (c.penS ?? 0) + 30;
          this.log({ kind: "control", carId: c.id, text: `⚖️ +30 s a ${c.d.abrev}: carrera no reanudada sin usar dos compuestos de seco`, important: c.player, code: "sancion", n: 30 });
        }
      }
    }
    const done = (c: Car) => lapsByCar[c.id];
    const paso = (c: Car) => c.cross[done(c) * this.N] ?? Infinity;
    const tiempoOficial = (c: Car) => paso(c) + (c.loc === "out" ? 0 : c.penS ?? 0);
    const order = [...ran].sort((a, b) => {
      const na = done(a), nb = done(b);
      if (na !== nb) return nb - na;
      return tiempoOficial(a) - tiempoOficial(b);
    });
    // Coches que llegaron a la vuelta válida. La elegibilidad para puntos se calcula en results().
    const fin = order.filter((c) => c.loc !== "out" || done(c) >= L);
    this.shortened = { laps: L, order: order.map((c) => c.id), fin: fin.map((c) => c.id), lapsByCar };
    for (const c of fin) {
      if (c.loc !== "out") this.finishCar(c, c.cross[done(c) * this.N] ?? c.finishT);
    }
    const pct = this.laps ? L / this.laps : 0;
    const table = this.pointsTable();
    this.chequered = true;
    this.finished = true;
    this.log({ kind: "control", text: `🏁 La carrera no se reanudará (${why}). Cuenta la clasificación al final de la vuelta ${L} (${Math.round(pct * 100)} % de la distancia): ${!table ? "puntos completos" : table.length ? "puntos reducidos" : "sin puntos"}.`, important: true, pause: true });
  }

  /** Puntos de una carrera suspendida y no reanudada (null: los normales). */
  pointsTable(): number[] | null {
    const t = this.tablaAcortada(), p = this.opt.puntos;
    // con otra puntuación, la misma parte que se queda el ganador con la normal
    if (!t || !p) return t;
    const k = (t[0] ?? 0) / (this.kind === "SPRINT" ? 8 : 25);
    return k ? p.map((x) => Math.ceil(x * k)) : [];
  }

  /** Hasta qué puesto se puntúa en esta carrera. */
  puestosConPuntos(): number { return this.opt.puntos?.length ?? (this.kind === "SPRINT" ? 8 : 10); }

  private tablaAcortada(): number[] | null {
    if (!this.shortened) return null;
    if (this.greenLeaderLaps < 2 || this.shortened.laps < 2) return [];
    const pct = this.shortened.laps / this.laps;
    if (this.kind === "SPRINT") return pct < 0.5 ? [] : null;
    if (pct < 0.25) return [6, 4, 3, 2, 1];
    if (pct < 0.5) return [13, 10, 8, 6, 5, 4, 3, 2, 1];
    if (pct < 0.75) return [19, 14, 12, 9, 8, 6, 5, 3, 2, 1];
    return null;
  }

  private resumeFromRed() {
    this.flag = "green";
    const rain = this.redReason === "rain";
    this.redReason = null;
    if (!isRaceKind(this.kind)) {
      this.log({ kind: "control", text: "🟢 Se reanuda la sesión. Pit-lane abierto.", important: true, pause: true });
      return;
    }
    // reglamento: salen del pit-lane en fila detrás del coche de seguridad (los doblados, desdoblados), dan una vuelta
    // (más si sigue muy mojado) y se colocan en la parrilla para una salida parada. Esa vuelta cuenta.
    const ord = this.order().filter((c) => c.loc === "track");
    if (!ord.length) return;
    const head = ord[0].redQ?.at ?? ord[0].s;
    // la fila, en la misma vuelta que el líder (el que pasó la entrada justo antes de la roja ha dado una vuelta más
    // para llegar a ella; los demás no son por eso doblados); los doblados, una por detrás
    for (const c of ord) {
      const lo = head - (c.redLapped ? 1.5 : 0.5) * this.L;
      let want = c.s;
      while (want <= lo) want += this.L;
      if (want > c.s + 1) this.jumpTo(c, want);
      c.v = 0;
      c.delay = 0;
    }
    // (durante la roja el líder ha ido cruzando la meta por el pit-lane sin cerrar vueltas: se pone al día)
    const lapNow = this.lapsDone(ord[0]);
    if (lapNow > this.leaderLap) { this.leaderLap = lapNow; this.lapOrder[lapNow] = ord.map((c) => c.id); }
    // la línea de la parrilla: la siguiente que se cruza por pista (la fila puede quedar a un lado u otro de la meta)
    const lap = Math.ceil((head + this.L / 2) / this.L);
    const left = this.laps - lap;
    this.flag = "sc";
    this.scWet = rain;
    this.scLapsLeft = rain ? 2 : 1;
    this.standAfterSc = left > 2;
    this.unlapCalled = true; // (los doblados se desdoblan ahora, saliendo los primeros)
    this.unlapWait = 0;
    this.drsEnabledFromLap = lap + (rain ? 4 : 3);
    // reglamento: los doblados salen los primeros del pit-lane, dan la vuelta (adelantando al coche de seguridad) y se
    // ponen a la cola; la fila sale detrás del coche de seguridad a tiempo para que lleguen justo detrás
    const lapped = ord.filter((c) => c.redLapped);
    for (const c of ord) c.redLapped = undefined;
    if (lapped.length) {
      this.trainHold = true;
      this.trainHoldT = this.t;
      for (const c of lapped) { c.unlap = true; c.unlapFrom = c.s; }
      this.log({ kind: "control", text: `🟨 Se reanuda la carrera: los doblados (${lapped.map((c) => c.d.abrev).join(", ")}) salen primero del pit-lane para desdoblarse y ponerse a la cola; después, el resto detrás del coche de seguridad.`, important: true, pause: true, code: "desdoblar" });
      return;
    }
    this.releaseTrain(true);
  }

  /** Sale la fila del pit-lane detrás del coche de seguridad (y, si toca ya, se prepara la parrilla). */
  private releaseTrain(first: boolean) {
    this.trainHold = false;
    const ord = this.order().filter((c) => c.loc === "track");
    if (!ord.length) return;
    const head = ord[0].redQ?.at ?? ord[0].s;
    const lap = Math.ceil((head + this.L / 2) / this.L);
    const rain = this.scWet;
    const txt = `del pit-lane detrás del coche de seguridad${this.standAfterSc ? `${rain ? "" : ", una vuelta,"} y después salida parada desde la parrilla` : ""}.`;
    this.log({ kind: "control", text: first ? `🟨 Se reanuda la carrera: salen ${txt}` : `🟨 El resto sale ${txt}`, important: true, pause: first, code: "sc" });
    if (this.standAfterSc && this.scLapsLeft === 1) this.formGrid(lap * this.L);
  }

  /** La fila espera en el pit-lane hasta que los doblados, dando la vuelta, vayan a llegar justo detrás de su cola. */
  private trainCheck() {
    const L = this.L, tr = this.track;
    const held = this.cars.filter((c) => c.loc === "track" && c.redQ && !c.unlap);
    const runners = this.cars.filter((c) => c.loc === "track" && c.unlap && c.unlapFrom !== undefined);
    if (!held.length || !runners.length || this.t - this.trainHoldT > 1.6 * this.lapRefRace + 30) return this.releaseTrain(false);
    // lo que tarda en salir el último de la fila (al límite del pit-lane) …
    const tail = Math.min(...held.map((c) => c.s));
    const laneEnd = held[0].redQ!.entry + L - tr.pit.entry + tr.pit.exit;
    const tailOut = (laneEnd - tail) / tr.pit.limit + 4;
    // … y lo que le falta al primero de los doblados para pasar por la salida del pit-lane
    const first = runners.reduce((a, b) => (b.s - b.unlapFrom! > a.s - a.unlapFrom! ? b : a));
    if (first.s - first.unlapFrom! < L * 0.4) return;
    const pos = ((first.s % L) + L) % L;
    const rem = (((tr.pit.exit - pos) % L) + L) % L;
    if (rem / Math.max(30, first.v) <= tailOut) this.releaseTrain(false);
  }

  /** Casillas de la parrilla de la vuelta que empieza en la meta `meta` (s absoluta), en el orden de carrera. */
  private formGrid(meta: number) {
    const line = meta + this.track.salida;
    const ord = this.order().filter((c) => c.loc === "track");
    this.gridForm = true;
    this.gridFormT = this.t;
    ord.forEach((c, i) => { c.gridAt = line - 12 - i * 8; });
    this.log({ kind: "control", text: "🟨 El coche de seguridad lleva a los coches a la parrilla: salida parada al final de esta vuelta", important: false });
  }

  /** ¿Están todos en su casilla? Entonces, semáforos. */
  private gridCheck() {
    const on = this.cars.filter((c) => c.loc === "track");
    if (!on.length) return;
    // (por si alguno se queda atascado: pasado el tiempo de una vuelta larga, se le coloca)
    const late = this.t - this.gridFormT > 2.5 * this.lapRefRace + 60;
    for (const c of on) if (c.gridAt === undefined) c.gridAt = Math.min(...on.map((o) => o.gridAt ?? Infinity)) - 8;
    if (!late && on.some((c) => c.s < c.gridAt! - 0.5)) return;
    for (const c of on) if (c.s < c.gridAt!) this.jumpTo(c, c.gridAt!);
    this.gridForm = false;
    this.flag = "green";
    this.scWet = false;
    this.standAfterSc = false;
    this.scLapsLeft = 0;
    this.scGo = null;
    this.unlapCalled = false;
    this.unlapWait = 0;
    const ord = this.order().filter((c) => c.loc === "track");
    const line = (ord[0].gridAt ?? ord[0].s) + 12;
    const lap = Math.round((line - this.track.salida) / this.L);
    this.drsEnabledFromLap = lap + 3;
    this.restartHold = true;
    this.startHold = 0;
    ord.forEach((c, i) => { c.s = c.gridAt!; c.gridAt = undefined; c.gridS = c.s; c.v = 0; c.delay = 0; c.scGoT = undefined; c.unlap = undefined; this.rollLaunch(c); this.formationLap(c); this.gridSlot(c, i); });
    this.log({ kind: "control", text: `🚦 Todos en la parrilla: salida parada, en el orden de carrera. Quedan ${this.laps - lap} vueltas.`, important: true, pause: true, code: "salidaParada" });
  }

  /** Lluvia torrencial: bandera roja. */
  private torrentialCheck() {
    if (this.flag === "red" || this.chequered || this.inBreak > 0) return;
    const w = this.avgWater();
    const worstSector = Math.max(...this.sectorWater());
    let worstMs = 0;
    for (let i = 0; i < this.N; i++) worstMs = Math.max(worstMs, this.water[i]);
    if (w > 2.1 || worstSector > 2.2 || (worstMs > 2.6 && w > 1.0) || (w > 1.5 && this.maxRainOnTrack() > 25)) {
      const where = this.track.ms.reduce((b, m) => (this.water[m.i] > this.water[b.i] ? m : b));
      this.redFlag(`lluvia torrencial, agua estancada en el sector ${where.sector + 1}`, true);
    }
  }

  /**
   * Lo que hace dirección de carrera con un coche parado o con restos en pista. Cuenta lo grave que es, de qué tipo es
   * (un accidente deja restos y barreras dañadas; una avería, un coche parado; los restos, poca cosa) y dónde: en un
   * urbano no hay escapatorias y cualquier coche parado es un peligro.
   */
  private incident(c: Car, why: string, severity: number, kind: IncidentKind = "crash") {
    const ms = this.msIndexAt(c.s);
    if (!isRaceKind(this.kind)) {
      if (kind === "crash" && this.rng.chance(0.3 + 0.6 * severity)) this.redFlag(why);
      else this.yellow(ms, true, this.rng.range(40, 90), why);
      return;
    }
    // el sitio: dónde se queda el coche, si estorba la trazada y qué hay que hacer para despejarlo
    const site = this.incidentSite(c, kind, severity);
    // un accidente fuerte (barreras dañadas o pista bloqueada) puede parar la carrera; más en vuelta 1 y entre muros
    // (como siempre: con lo urbano que es el circuito)
    const lap1Red = this.leaderLap === 0 ? 1.45 : 1;
    if (kind === "crash" && severity >= 0.68 && this.rng.chance((0.09 + 0.08 * this.track.urban) * severity * lap1Red)) {
      this.redFlag(`accidente de ${c.d.abrev}, reparación de barreras`);
      this.flagNote("red", `accidente de ${c.d.abrev}`, site, ms);
      return;
    }
    // la escapatoria de aquí frente a la media del circuito donde pasan estas cosas: así, de media, igual que antes
    const mean = kind === "crash" ? this.meanAccess.crash : this.meanAccess.all;
    const u = clamp(this.track.urban + ACCESS_K * (site.access - mean), 0, 1);
    const lerp = (a: number, b: number) => a + (b - a) * u;
    let pSC: number, pVSC: number;
    if (kind === "crash") { pSC = lerp(0.38 + 0.34 * severity, 0.65); pVSC = lerp(0.4, 0.2); }
    else if (kind === "failure") { pSC = lerp(0.14 + 0.25 * severity, 0.38); pVSC = lerp(0.42, 0.4); }
    else { pSC = lerp(0.06, 0.2); pVSC = lerp(0.28, 0.4); }
    // antes de 2015 no había virtual: algunas de esas veces salía el de verdad y el resto bastaba con amarillas
    if (!this.era.vsc) { pSC += pVSC * 0.35; pVSC = 0; }
    const r = this.rng.next();
    // con el coche parado en la trazada no bastan las amarillas
    const pick = r < pSC ? "sc" : r < pSC + pVSC || site.blocks ? "vsc" : "yellow";
    // (las barreras, con el coche de seguridad o el virtual, se arreglan después)
    site.tasks = site.tasks.filter((x) => !/barreras/.test(x.what));
    const total2 = site.tasks.reduce((a, x) => a + x.secs, 0);
    if (kind === "debris" || (kind === "crash" && severity > 0.4)) {
      this.debris.push({ ms, until: this.t + Math.max(40, total2), t0: this.t });
      const sec = this.track.ms[ms].sector + 1;
      for (const pc of this.cars) if (pc.player && pc.loc === "track" && !this.autoPlayers) {
        this.log({ kind: "radio", carId: pc.id, text: `📻 Ingeniero: ${pc.d.abrev}, restos en el sector ${sec}. Conservar ritmo en esa zona reduce el riesgo de pinchazo.`, code: "restosAviso" });
      }
    }
    this.clearAt = Math.max(this.clearAt, this.t + total2);
    if (pick === "yellow") {
      this.yellow(ms, kind !== "debris", Math.max(40, total2), why);
      this.flagNote("yellow", why, site, ms);
      return;
    }
    // en el sitio, doble amarilla mientras trabajan: con el coche de seguridad, ahí no se recupera terreno
    this.yellows.push({ ms, until: this.t + total2, double: true });
    // ya neutralizada: no se quita una protección que sigue haciendo falta, y se escala si hace falta más
    this.deploy(pick, why, severity + (pick === "sc" ? 0.2 * u : 0), total2);
    this.flagNote(this.flag === "sc" || this.flag === "sc_in" ? "sc" : "vsc", why, site, ms);
  }

  /**
   * La media de lo difícil que es llegar a un coche parado (ver `incidentSite`): en toda la vuelta (averías y restos, que
   * pasan en cualquier sitio) y en las curvas, pesada como se reparten los accidentes (más donde hay poca escapatoria,
   * ver `errorCheck`).
   */
  private _meanAccess?: { all: number; crash: number };
  private get meanAccess(): { all: number; crash: number } {
    if (this._meanAccess) return this._meanAccess;
    const tr = this.track;
    let n = 0, a = 0, nAll = 0, aAll = 0;
    for (let i = 0; i < tr.runoff.length; i++) {
      const acc = clamp(1 - tr.runoff[i] / ACCESS_RO, 0, 1);
      aAll += acc; nAll++;
      if (Math.abs(tr.curv[i]) <= 0.004) continue;
      const w = 1.5 - Math.min(26, tr.runoff[i]) / 26;
      a += w * acc; n += w;
    }
    return (this._meanAccess = { all: nAll ? aAll / nAll : 0.5, crash: n ? a / n : 0.5 });
  }

  /**
   * Dirección de carrera (bloque 8): el sitio de un incidente. La escapatoria del punto (m; 0, muro), lo difícil que es
   * llegar al coche (0 con una apertura a mano, 1 sin escapatoria: grúa), si estorba la trazada (golpe o avería sin sitio
   * donde apartarse, o restos) y las tareas, en segundos. Sin azar.
   */
  incidentSite(c: Car, kind: IncidentKind, severity: number): { runoff: number; access: number; blocks: boolean; tasks: { what: string; secs: number }[] } {
    const runoff = this.runoffAt(c), access = clamp(1 - runoff / ACCESS_RO, 0, 1);
    // (una avería casi siempre deja llegar a una apertura; solo una grave contra el muro se queda en medio)
    // (los restos se limpian con amarillas: no paran a nadie en la trazada)
    const blocks = (kind === "crash" && runoff < 4) || (kind === "failure" && runoff < 1.5 && severity > 0.45);
    const tasks: { what: string; secs: number }[] = [];
    if (kind !== "debris") tasks.push({ what: access > 0.7 ? "retirar el coche con la grúa" : "retirar el coche", secs: RM_T0 + RM_TA * access + (blocks ? RM_BLOCK : 0) });
    if (kind === "debris" || (kind === "crash" && severity > 0.4)) tasks.push({ what: "limpiar los restos", secs: 30 + 60 * severity });
    if (kind === "crash" && severity >= 0.65 && runoff < 6) tasks.push({ what: "reparar las barreras", secs: 240 + 360 * severity });
    return { runoff, access, blocks, tasks };
  }

  /** Apunta en `flagLog` la causa de una bandera y el sitio y las tareas que la mantienen. */
  private flagNote(flag: "yellow" | "vsc" | "sc" | "red", cause: string, site: ReturnType<Session["incidentSite"]>, ms: number) {
    this.flagLog.push({ flag, t0: this.t, t1: flag === "yellow" ? this.t + Math.max(40, site.tasks.reduce((a, x) => a + x.secs, 0)) : undefined, cause, ms, runoff: site.runoff, blocks: site.blocks, tasks: site.tasks });
  }

  /** Cierra en `flagLog` las banderas que ya no están (lo llama `step()` cuando cambia la bandera). */
  private flagWatch() {
    if (this.flag === this.flagSeen) return;
    this.flagSeen = this.flag;
    // el coche de seguridad pasa por «sc_in» antes de la verde; la roja sigue con el coche de seguridad
    const ended = (f: string) => (f === "sc" ? this.flag === "green" : f === "vsc" ? this.flag !== "vsc" : f === "red" ? this.flag !== "red" : false);
    for (const e of this.flagLog) if (e.t1 === undefined && e.flag !== "yellow" && ended(e.flag)) e.t1 = this.t;
  }

  /**
   * Empieza una avería. La mitad rompe de golpe; el resto avisa antes (temperaturas, presión) y va a más cada vuelta:
   * mucho más despacio con el motor en Ahorro y levantando (ritmo bajo), así que a veces se puede llegar a meta.
   */
  private fault(c: Car, what: string, pu: boolean, puElem?: PuElemKey) {
    if (c.fault || !FAULT_SIGNS[what] || this.rng.chance(0.5)) {
      if (pu) { c.puBroken = true; if (puElem) c.puBrokenElem = puElem; }
      return this.failure(c, what);
    }
    c.fault = { what, lvl: this.rng.range(0.25, 0.5), pu, warned: 0, ...(puElem ? { puElem } : {}) };
    this.faultRadio(c);
  }

  /** Cada vuelta: la avería avanza según cómo se le trate; al llegar a 1, se rompe. */
  private faultLap(c: Car) {
    const f = c.fault!;
    const grow = FAULT_GROW * FAULT_ENGINE[c.engine] * FAULT_PUSH[c.push] * this.rng.range(0.6, 1.4);
    f.lvl += grow;
    if (f.lvl >= 1) {
      c.fault = undefined;
      if (f.pu) { c.puBroken = true; if (f.puElem) c.puBrokenElem = f.puElem; }
      return this.failure(c, f.what);
    }
    if (f.lvl > 0.75 && f.warned < 2) { f.warned = 2; this.faultRadio(c); }
  }

  private faultRadio(c: Car) {
    const f = c.fault!;
    if (!c.player) return;
    const sign = FAULT_SIGNS[f.what];
    const txt = f.warned === 2
      ? `📻 Ingeniero: ${c.d.abrev}, ${sign} va a peor. Si no lo cuidamos, no llegamos.`
      : `📻 Ingeniero: ${c.d.abrev}, ${sign}. Motor en Ahorro y levantar antes de frenar: así puede aguantar.`;
    this.log({ kind: "radio", carId: c.id, text: txt, important: true, pause: true });
  }

  /** Avería en carrera: muchas dejan llegar al garaje (sin neutralizar); si no, el coche se queda en la pista. */
  private failure(c: Car, what: string) {
    const sev = this.rng.range(0, 0.6);
    // la mayoría avisan lo justo para llegar al garaje; las que no, dejan el coche en la pista
    if (sev < 0.42 && this.rng.chance(0.75)) this.retire(c, `avería (${what}), se retira en boxes`, 0, "garage");
    else this.retire(c, `avería (${what})`, sev, "failure");
  }

  retire(c: Car, reason: string, severity: number, kind: IncidentKind | "garage" = "crash", other?: number) {
    c.loc = "out";
    this.stats.retire++;
    c.retireReason = reason;
    c.v = 0;
    c.run = undefined;
    c.queue = [];
    this.log({ kind: "incident", text: `❌ ${c.d.abrev} ${isRaceKind(this.kind) ? "abandona" : "se queda fuera"}: ${reason}`, carId: c.id, other, important: true, pause: c.player, code: "abandono", choque: kind === "crash" ? true : undefined });
    if (kind !== "garage") this.incident(c, `${c.d.abrev} (${reason})`, severity, kind);
  }

  private _msTimeInto(c: Car, m: Minisector, water: number): void {
    const tyres = c.tyres!;
    const wetSkill = water > 0.05 ? 1 + (c.d.lluvia - 80) * 0.0012 * Math.min(1, water / 0.6) : 1;
    const id = c.id;
    const mi = m.i;
    const rub = this.rubber;
    if (rub !== this._rubCached) {
      this._rubCached = rub;
      this._rubGrip = rubberGrip(rub);
    }
    let grip = setGrip(tyres, water) * this._carMsPace[id * this.N + mi] * (1 + CONF_PACE * (c.conf ?? 0)) * this._carMoralK[id] * wetSkill * PUSH_GRIP[c.push] * this._rubGrip * (1 - c.wing - c.floor);
    const hasSu = this._setupAtInto(c, m, water);
    if (hasSu) grip *= 1 + SETUP_GRIP.a * this._suEa * m.aero - SETUP_GRIP.r * this._suEr * (m.aero - this.setupK!.aeroMean);
    // fuera de la trazada se agarra menos (sin goma y con gravilla de neumático)
    const off = c.offLine ?? 0;
    if (off > 0) grip *= 1 - OFFLINE_GRIP * m.cornerSens * off * off * (0.6 + 0.4 * rub);
    // en paralelo (adelantando) ya no va en la estela; apartado a un lado, solo en parte
    if (c.aheadId >= 0 && c.grant !== c.aheadId) grip *= 1 - DIRTY_AIR * this._carAireSucio[id] * m.aero * m.cornerSens * dirtyAir(c.followGap) * wake(c.aheadDl ?? 0, WAKE_DIRTY) * (hasSu ? 1 + 0.06 * this._suEa : 1);
    // viento: de cara frena en recta pero da carga en curva; de cola, al revés
    const air = this.windAir[mi];
    grip *= 1 + 0.5 * m.aero * m.cornerSens * air;
    let t = msTimeAtGrip(m, grip);
    const scale = t / this.tRef[mi];
    let ersP = c.soc > 0.05 || c.ers === 0 ? ERS_POWER[c.ers] : -3.5;
    // Art. B7.2.1g.i: en baja adherencia (2027+), Boost solo inhibe la reducción de potencia y no añade potencia extra
    if (this._isY2027 && this.lowGrip && c.ers >= 2) ersP = Math.min(0, ersP);
    let power = this._carBasePower[id] + ENGINE_POWER[c.engine] + this.era.ers * ersP;
    if (c.e.pu) power -= puPowerLoss(c.e.pu.elems ? puPowerLife(c.e.pu.elems, c.puKm) : puLife(c.e.pu.km0 + c.puKm));
    // un motor o una batería tocados no dan todo
    if (c.fault) {
      const fw = c.fault.what;
      if (fw === "motor" || fw === "unidad de potencia" || fw === "turbo (TC)" || fw === "escape (EXH)" || fw === "MGU-K" || fw === "batería" || fw === "electrónica (PU-CE)") power -= 1.2 * c.fault.lvl;
    }
    const isMo = this._isMo;
    const moZone = isMo ? m.xZone : m.drs;
    if (c.drs && moZone && (!isMo || c.soc > 0.05)) {
      // en 2026 el modo adelantamiento mantiene los 350 kW hasta ~337 km/h cuando el modo normal recorta desde ~280 km/h;
      // en 2027 el modo normal baja a 300 kW pero MO mantiene 350 kW (moBonus = 1,18)
      power += MO_POWER * this._msMoScale[mi];
    }
    let dragCut = -c.team.resistencia - WATER_DRAG * Math.min(3, water);
    // aero activa: en baja adherencia 2027+ se permite activación parcial (delantero Straight Mode, trasero Corner Mode)
    if (this._activeAero && m.xZone && !this.xModeAllowed(c)) {
      const partial = this._isY2027 && this.lowGrip && this.flag === "green" && c.wing <= 0.014;
      dragCut -= XMODE_DRAG * (partial ? 0.55 : 1) * m.throttle;
    }
    if (c.aheadId >= 0) dragCut += tow(c.followGap) * wake(c.aheadDl ?? 0, WAKE_TOW) * m.throttle;
    dragCut -= 100 * air;
    if (hasSu) dragCut -= this.setupK!.dragPerA * this._suEa;
    t -= scale * (m.dPower * power + m.dDrag * dragCut);
    t += m.dMass * (MIN_MASS + c.fuel + this._carBallast[id] - REF_CAR.mass);
    if (hasSu) t *= 1 + this._suPen;
    const trim = this.deployTrim(c);
    this._msTrim = trim;
    t *= 1 + trim * this.trimW[mi] + this.qualiEvo() * this.cornerW[mi];
    t *= 1 + c.noise;
    this._msT = t;
    this._msGrip = grip;
    this._msHasSu = hasSu;
  }

  /** Tiempo objetivo del coche en un minisector, con su estado actual. */
  msTime(c: Car, m: Minisector, water: number): { t: number; grip: number; su?: { ea: number; er: number; pen: number } | null } {
    this._msTimeInto(c, m, water);
    return { t: this._msT, grip: this._msGrip, su: this._msHasSu ? { ea: this._suEa, er: this._suEr, pen: this._suPen } : null };
  }

  /**
   * Ritmo del coche: el del piloto más el del coche en cada tipo de curva (agarre + curvas, con TEAM_SPREAD respecto al
   * mejor agarre de la parrilla); pace es la media con lo que pesa cada tipo de curva en este circuito.
   */
  private carPace(ritmo: number, team: TeamDef, form = 0): { pace: number; paceBand: [number, number, number] } {
    const drv = (ritmo - 85) * 0.0007 + form;
    const cv = team.curvas ?? [0, 0, 0];
    const paceBand = cv.map((x) => 1 + drv + (this.topTeam.agarre + (team.agarre + x - this.topTeam.agarre) * TEAM_SPREAD) / 180) as [number, number, number];
    const w = this.bandShare;
    return { pace: paceBand[0] * w[0] + paceBand[1] * w[1] + paceBand[2] * w[2], paceBand };
  }

  /** Lo que le falta a la pista (y a los pilotos) en este momento de la clasificación (ver QUALI_EVO). */
  private qualiEvo(partT?: number): number {
    const D = QUALI_EVO[this.kind];
    if (!D || !this.parts.length) return 0;
    const pt = partT === undefined ? this.partT : partT;
    if (partT === undefined && this._qualiEvoPart === this.part && this._qualiEvoT === pt) return this._qualiEvoVal;
    const total = this._partsTotalS;
    const done = (this._partsPrefixS[this.part] ?? 0) + Math.min(pt, this.durationS);
    // llega a cero al empezar la última salida (unos 3 min antes del final), no con la bandera: si no, la vuelta de la
    // pole aún arrastraría un poco y la pole saldría más lenta que la real
    const val = D * Math.max(0, 1 - done / (total - QUALI_EVO_END));
    if (partT === undefined) {
      this._qualiEvoPart = this.part;
      this._qualiEvoT = pt;
      this._qualiEvoVal = val;
    }
    return val;
  }

  /**
   * Lo que va a mejorar la pista hasta el final de esta parte (fracción de la vuelta) desde la mejor vuelta de `c` en
   * ella (o desde ahora): lo que le queda por bajar a ese tiempo si vuelve a salir al final. Lo mira el muro.
   */
  qualiEvoGain(c?: Car): number {
    const from = c && c.bestEvo?.part === this.part ? c.bestEvo.evo : this.qualiEvo();
    return Math.max(0, from - this.qualiEvo(this.durationS));
  }

  /** Potencia efectiva del equipo según el reparto ICE / MGU-K del reglamento (53/47 en 2026; 58/42 en 2027). */
  private teamPower(t: TeamDef): number {
    if (t.potenciaErs === undefined) return t.potencia;
    const iceW = this.era.iceShare ?? 0.53;
    const ersW = this.era.ersShare ?? 0.47;
    return iceW * t.potencia + ersW * t.potenciaErs;
  }

  /** Eficiencia energética en tanda larga/carrera (compatibilidad si una partida antigua solo guardaba ritmoCarrera). */
  private teamEnergy(t: TeamDef): number {
    const raw = t.energia ?? (t.ritmoCarrera !== undefined ? clamp(1 - t.ritmoCarrera * 0.14, 0.88, 1.25) : 1);
    const relief = this.era.trimRelief ?? 1;
    return relief === 1 ? raw : 1 + (raw - 1) * relief;
  }

  /** Lo que se pierde por no ir en modo de clasificación (gestión energética ERS y refrigeración en carrera/tandas largas). */
  private deployTrim(c: Car): number {
    // en libres y clasificación, la vuelta estimada («Posible») es la de una vuelta lanzada
    if (c.run?.phase === "push" || (this.estimating && !this._isRace)) return isQualiKind(this.kind) ? 0 : PRACTICE_PUSH_TRIM[this.kind] ?? DEPLOY_TRIM[this.kind];
    const raceTrim = this._isRace || c.run?.kind === "long";
    return DEPLOY_TRIM[this.kind] * (raceTrim ? this._carEnergy[c.id] : 1);
  }

  private _setupAtInto(c: Car, m: Minisector, water: number): boolean {
    const K = this.setupK;
    if (!K) return false;
    const id = c.id;
    if (!this._carHasSu[id]) return false;
    if (water <= 0) {
      this._suEa = this._carSuEa0[id];
      this._suEr = this._carSuEr0[id];
      this._suPen = this._carSuPen0[id];
      return true;
    }
    const wk = water < 0.8 ? water / 0.8 : 1;
    const oa = K.opt.a + WET_SHIFT.a * wk, or = K.opt.r + WET_SHIFT.r * wk;
    const mi = m.i;
    let meanV: number;
    if (this._suWk0[mi] === wk) {
      meanV = this._suV0[mi];
    } else if (this._suWk1[mi] === wk) {
      meanV = this._suV1[mi];
    } else {
      let sum = 0, n = 0;
      const cars = this.cars;
      for (let i = 0; i < cars.length; i++) {
        const s = cars[i].setup;
        if (s) {
          const ea0 = s.a - oa, er0 = s.r - or;
          sum += SETUP_Q.a * ea0 * ea0 + SETUP_Q.r * er0 * er0 * (er0 < 0 ? 1.3 : 1);
          n++;
        }
      }
      meanV = n ? sum / n : 0;
      this._suWk1[mi] = this._suWk0[mi];
      this._suV1[mi] = this._suV0[mi];
      this._suWk0[mi] = wk;
      this._suV0[mi] = meanV;
    }
    const su = c.setup!;
    const ea = su.a - oa, er = su.r - or;
    this._suEa = ea;
    this._suEr = er;
    this._suPen = (SETUP_Q.a * ea * ea + SETUP_Q.r * er * er * (er < 0 ? 1.3 : 1) - meanV) / K.lapRef;
    return true;
  }

  /**
   * Reglaje del coche en este minisector: lo lejos que está del óptimo (que con agua pide más carga y más altura) y lo
   * que cuesta en tiempo (fracción), medido contra la media de la parrilla para que el ritmo medio no cambie.
   */
  setupAt(c: Car, m: Minisector, water: number): { ea: number; er: number; pen: number } | null {
    if (!this._setupAtInto(c, m, water)) return null;
    return { ea: this._suEa, er: this._suEr, pen: this._suPen };
  }

  /** Factor de ritmo según la fase de la tanda (libres/clasificación). */
  private phaseScale(c: Car): { speed: number; energy: number } {
    const ph = c.run?.phase;
    if (ph === "out") return { speed: 0.86, energy: 1.0 };
    if (ph === "cool") return { speed: 0.8, energy: 0.55 };
    if (ph === "in") return { speed: 0.84, energy: 0.6 };
    return { speed: 1, energy: 1 };
  }

  /**
   * Detrás del coche de seguridad, ¿está calentando las gomas? Manda la orden del jugador; en automático (y la IA), en la
   * última vuelta, si a las gomas les queda vida. Sin azar.
   */
  scWarming(c: Car): boolean {
    if (!this._isRace || (this.flag !== "sc" && this.flag !== "sc_in") || c.loc !== "track" || c.redQ || c.v < 15 || !c.tyres || c.tyres.punctured || c.slowPuncture) return false;
    const order = c.player && !this.autoPlayers ? c.scTyres : undefined;
    if (order) return order === "warm";
    if (this.flag === "sc" && this.scLapsLeft > 1) return false;
    return setWear(c.tyres) < COMPOUNDS[c.tyres.c].cliff;
  }

  private moveCar(c: Car, dt: number) {
    const L = this.L;
    const tr = this.track;
    const pos = ((c.s % L) + L) % L;
    const msOfPt = tr.msOfPoint;
    const piRaw = Math.floor(pos / tr.ds);
    const piMs = piRaw < msOfPt.length ? piRaw : msOfPt.length - 1;
    const msI = msOfPt[piMs];
    const m = tr.ms[msI];
    // fuera de la trazada se pisa el agua que no han apartado los demás (con la línea seca abierta, bastante más)
    const wLine = this.water[msI];
    const wOff = this.waterOff[msI];
    const water = wOff > wLine ? wLine + Math.min(1, c.offLine ?? 0) * (wOff - wLine) : wLine;
    this._msTimeInto(c, m, water);
    const t = this._msT;
    const hasSu = this._msHasSu;
    const vrefLen = tr.vref.length;
    const pi = piRaw < vrefLen ? piRaw : vrefLen - 1;
    const phName = c.run?.phase;
    let phSpeed = 1, phEnergy = 1;
    if (phName === "out") { phSpeed = 0.86; }
    else if (phName === "cool") { phSpeed = 0.8; phEnergy = 0.55; }
    else if (phName === "in") { phSpeed = 0.84; phEnergy = 0.6; }
    const vRefPi = tr.vref[pi];
    const vPrev = c.v;
    if (this._vStep0.length <= c.id) this._vStep0 = new Float64Array(Math.max(this.cars.length + 4, c.id + 4));
    this._vStep0[c.id] = vPrev;
    let v = vRefPi * (this.tRef[msI] / t) * phSpeed;
    // libres/clasificación: en la vuelta de salida se levanta para abrir hueco con el de delante
    // (o para quedarse a rebufo en Monza), sin arriesgarse a no llegar a la bandera
    // (solo en la parte final de la vuelta y no todos con el mismo cuidado: los huecos no salen perfectos)
    const isRace = this._isRace;
    if (!isRace && c.run && (phName === "out" || phName === "cool") && pos > L * 0.5 && c.aheadId >= 0 && c.followGap < c.gapWant) {
      const a = this.carById(c.aheadId);
      if (a.loc === "track" && !this.isFlying(a) && a.run?.phase !== "in") {
        const toLine = (L - pos) / Math.max(30, vRefPi * 0.8);
        if (this.remaining() - toLine > 12) v *= 0.86;
      }
    }

    const launching = isRace && this.launching(c);
    if (launching) {
      // salida parada: cada uno reacciona y tracciona distinto (piloto, compuesto y agua)
      const la = c.launch ?? { react: 0, k: 1 };
      if (this.flag === "green" && this.t - this.launchT < la.react) v = 0;
      else v = Math.min(v, Math.sqrt(2 * 11 * la.k * this.launchGrip(c) * Math.max(0.3, c.s - c.gridS + 0.3)));
    }
    // neutralizaciones: por encima del tope del circuito, a su velocidad (en la escala del ritmo de cada uno)
    const flag = this.flag;
    if (flag === "vsc") {
      const cap = this.neutralCap.vsc;
      if (vRefPi > cap) v = (v * cap) / vRefPi;
    } else if (flag === "sc" || flag === "sc_in") {
      if (this.scGo?.t != null && this.t >= (c.scGoT ?? Infinity) && !c.unlap) { /* relanzada: ya acelera */ }
      else {
        // el líder, al ritmo del coche de seguridad; los demás van a por el grupo (y los que se desdoblan, a por la cola)
        // y al llegar al de delante se quedan a su ritmo, sea el del grupo o el de otro que también va a por él
        const lead = c.id === this.leaderId && !c.unlap, nc = this.neutralCap;
        let cap = lead ? nc.sc : nc.chase;
        if (!lead && !c.unlap && c.aheadId >= 0) {
          const ahead = this.carById(c.aheadId).scCap ?? nc.sc;
          cap = ahead + (nc.chase - ahead) * clamp((c.followGap - SC_JOIN) / SC_JOIN_EASE, 0, 1);
        }
        c.scCap = cap;
        // donde está el incidente (doble amarilla) nadie va a por nadie: al ritmo del grupo y levantando también en curva
        const yw = this.yellows.length ? this.yellowAt(msI) : undefined;
        if (yw) cap = Math.min(cap, nc.sc);
        const vFree = v;
        if (vRefPi > cap) v = (v * cap) / vRefPi;
        if (yw) v = Math.min(v, vRefPi * (yw.double ? 0.82 : 0.93));
        // sin saltos de velocidad: se frena al ver la amarilla (o al salir el coche de seguridad) y se acelera al pasarla
        v = Math.min(vFree, clamp(v, c.v - SC_BRAKE * dt, c.v + SC_ACCEL * dt));
        if (lead) {
          // última vuelta del coche de seguridad: el líder agrupa a todos y acelera donde quiere antes de la meta
          if (flag === "sc_in" && this.scGo && this.scGo.t === null) {
            if (pos >= L - this.scGo.at) { this.restartGo(); v = vRefPi * (this.tRef[msI] / t) * phSpeed; }
            else if (pos >= L - this.scGo.at - 500) v = Math.min(v, vRefPi * 0.42, 40);
          }
        }
      }
    } else if (flag === "green" && this.yellows.length) {
      const yw = this.yellowAt(msI);
      if (yw) v = Math.min(v, vRefPi * (yw.double ? 0.82 : 0.93));
    }
    if (c.slowPuncture || c.tyres!.punctured) v = Math.min(v, 28);
    // tras la bandera roja: por el pit-lane, a su límite; y yendo a la parrilla, frena hasta pararse en su casilla
    if (c.redQ) {
      if (c.s < c.redQ.entry + L - tr.pit.entry + tr.pit.exit) v = Math.min(v, tr.pit.limit);
      else c.redQ = undefined;
      // la fila espera mientras los doblados salen a desdoblarse
      if (c.redQ && this.trainHold && !c.unlap) v = 0;
    }
    if (c.gridAt !== undefined && this.gridForm) {
      const left = c.gridAt - c.s;
      v = left <= 0.3 ? 0 : Math.min(v, Math.sqrt(2 * 7 * left) + 0.5);
      if (v * dt > left) v = Math.max(0, left) / dt;
    }
    // en un duelo: la frenada, el radio y la salida de cada uno
    let geo = 1;
    if (c.maneuver?.duel || c.duelDe !== undefined) { const d = this.duelSpeed(c, pos, pi); v *= d.k; geo = d.geo; }
    if (c.delay > 0) {
      // al que le están adelantando en una maniobra, el tiempo que pierde se le reparte más (van un rato en paralelo)
      const lose = Math.min(c.delay, dt * (c.passedIn ? MV_DELAY_RATE : 0.6));
      c.delay -= lose;
      v *= 1 - lose / dt;
    }
    if (c.maneuver?.touch) {
      const aT = this.carById(c.maneuver.a);
      if (aT.loc === "track") {
        let relT = (((c.s - aT.s) % L) + L) % L;
        if (relT > L / 2) relT -= L;
        if (relT < -CAR_LEN * 0.6 && relT > -22 && v < aT.v + 3) v = Math.max(v, aT.v + 3);
      }
    }
    if (vPrev > 0 && !launching && !(c.gridAt !== undefined && this.gridForm) && !(c.redQ && this.trainHold && !c.unlap)) {
      v = clamp(v, Math.max(v > 0 ? 1 : 0, vPrev - PHYS_BRAKE * dt), vPrev + PHYS_ACCEL * dt);
    }
    const move = v * dt * geo;
    c.v = v;
    const oldS = c.s;
    c.s += move;
    // libres: pegado a otro, la vuelta no sirve para medir el neumático (bloque 9)
    if (c.run && c.aheadId >= 0 && c.followGap < 1.0) c.lapTraffic = (c.lapTraffic ?? 0) + dt;

    // en carrera, con el depósito medio vacío los neumáticos trabajan menos (hasta un ~6 % menos de energía al
    // final). Con el depósito lleno no se penaliza: las estrategias de la IA están calculadas sin este efecto y,
    // si las primeras tandas gastaran más de lo previsto, todo el mundo acababa parando una vez de más.
    const fuelK = isRace ? Math.min(1, (MIN_MASS + c.fuel) / this._fuelHalfMass) : 1;
    // la energía va por segundo: con el recorte del modo de clasificación se tarda más en el tramo, pero lo que se
    // pierde es gestión de la energía del coche, no más trabajo del neumático (ni más recarga de la batería)
    const tRefMs = this.tRef[msI];
    const trimK = 1 + this._msTrim * this.trimW[msI];
    const denom = tRefMs * trimK;
    const warming = flag !== "green" && this.scWarming(c);
    const slow = flag !== "green" ? SC_CARE_E : phEnergy;
    const cid = c.id;
    // en aire sucio el morro pierde carga: el tren delantero desliza (subviraje), se recalienta y se rasga
    const wk = c.aheadId >= 0 ? wake(c.aheadDl ?? 0, WAKE_DIRTY) : 0;
    const dirty = c.aheadId >= 0 ? dirtyAir(c.followGap) * wk * this._carAireSucio[cid] * m.aero * m.cornerSens * slow : 0;
    const tyres = c.tyres!;
    const suWear = hasSu ? clamp(1 - 0.025 * this._suEa - 0.02 * this._suEr, 0.9, 1.1) : 1;
    const env = this._tyreEnv;
    env.trackT = this.weather.trackT; env.airT = this.weather.airT; env.water = water;
    env.eF = (m.energyF / denom) * this.lapRefRace * fuelK * slow * (c.followGap < 1.2 ? 1 + 0.12 * (1 - c.followGap / 1.2) * m.cornerSens * wk : 1);
    env.eR = (m.energyR / denom) * this.lapRefRace * fuelK * slow;
    env.push = PUSH_ENERGY[c.push]; env.pushPow = PUSH_POW[c.push]; env.carWear = c.wearMult * suWear * (warming ? SC_WARM_WEAR : 1); env.heat = warming ? SC_WARM_T : 0; env.abrasiveness = tr.abrasiveness;
    env.rubber = this.rubber; env.slideF = 2 * dirty; env.slideR = 0.5 * dirty; env.rough = this._carRough[cid]; env.sqrtRough = this._carSqrtRough[cid];
    updateSet(tyres, env, dt, this.lapRefRace, this.hidden);
    // la telemetría mide la temperatura de la banda: cuánto rato pasa por encima del límite
    const heat = (c.tyreHeat ??= [0, 0]);
    const lim = BLISTER_T[tyres.c];
    if (treadT(tyres.F) > lim) heat[0] += dt;
    if (treadT(tyres.R) > lim) heat[1] += dt;
    const underFlag = flag !== "green" || phSpeed < 1;
    c.fuel -= (this._carFuelLap[cid] * ENGINE_FUEL[c.engine] * PUSH_FUEL[c.push] * (warming ? SC_WARM_FUEL : underFlag ? SC_CARE_FUEL : 1) * move) / L;
    if (!underFlag) {
      // eficiencia de cosecha eléctrica (2026/2027): depende de la parte eléctrica de la UP y de la gestión energética (`energia`)
      const ersEff = this._carErsEff[cid];
      const isMo = this._isMo;
      // MJ por segundo en este minisector: lo recuperado (repartido por la vuelta según la energía de cada frenada) y
      // lo entregado según el modo; en 2027+ con Modo Adelantamiento activo se permite +0,5 MJ extra (Art. B7.2.1b.v)
      const moRec = this._isY2027 && isMo && c.drsEligible ? 0.5 : 0;
      const rec = ((this.ersLap + moRec) * ersEff * this.ersIn[msI]) / denom;
      // en 2026 el modo adelantamiento tira de la batería (~0,35 MJ por vuelta de uso en rectas X)
      const moDrain = isMo && c.drs && m.xZone && c.soc > 0.05 ? 0.35 / this.moTime : 0;
      const effErs = this._isY2027 && this.lowGrip && c.ers >= 2 ? 1 : c.ers;
      const dep = ((this.ersLap - ERS_NET[effErs]) * this.ersOut[msI]) / denom + moDrain;
      this.ersStep(c, rec * dt, dep * dt);
      if (isMo && c.drs && c.soc <= 0.05) c.drs = false;
    } else this.ersStep(c, (1.5 / this.lapRefRace) * dt, 0);
    // media de la última vuelta más o menos: es la que mira la IA para elegir modo, no el pico del momento
    c.socAvg = (c.socAvg ?? c.soc) + ((c.soc - (c.socAvg ?? c.soc)) * dt) / (this.lapRefRace * 0.6);
    if (c.fuel <= 0) { c.fuel = 0; this.retire(c, "sin combustible", 0.2, "failure"); return; }

    const wmax = setWear(tyres);
    if (!tyres.punctured && wmax > 0.96 && this.rng.chance(dt * 0.02 * (wmax - 0.95) * 20)) {
      tyres.punctured = true;
      if (isRace && !c.pitRequest) c.pitRequest = this.bestSetFor(c, this.avgWater() > WET.iw ? "W" : this.avgWater() > WET.si ? "I" : "M")?.id ?? null;
      if (c.run) c.run.phase = "in";
      this.log({ kind: "incident", text: `💥 ¡Pinchazo de ${c.d.abrev}! Vuelve a boxes.`, carId: cid, important: true, pause: c.player, code: "pinchazo" });
    }

    const nPos = ((c.s % L) + L) % L;
    const nPiRaw = Math.floor(nPos / tr.ds);
    const nMsI = msOfPt[nPiRaw < msOfPt.length ? nPiRaw : msOfPt.length - 1];
    const newK = Math.floor(c.s / L) * this.N + nMsI;
    if (c.s >= 0 && newK > c.msK) {
      for (let k = c.msK + 1; k <= newK; k++) {
        const bS = Math.floor(k / this.N) * L + this.track.ms[k % this.N].s0;
        const frac = clamp((bS - oldS) / Math.max(1e-6, c.s - oldS), 0, 1);
        c.cross[k] = this.t - dt + frac * dt;
        this.onMsEnter(c, k);
        if (c.loc !== "track") return;
      }
      c.msK = newK;
    }
    const prevPos = ((oldS % L) + L) % L;
    const newPos = ((c.s % L) + L) % L;
    // con el duelo: antes de cada frenada, el que va pegado decide si ataca
    if (isRaceKind(this.kind) && this.flag === "green" && oldS > 0 && c.aheadId >= 0 && c.followGap <= PASS_REACH) {
      const n = this.cvDec.length, p1 = Math.floor(newPos / this.track.ds);
      for (let p = Math.floor(prevPos / this.track.ds); p !== p1; ) {
        p = (p + 1) % n;
        if (this.cvDec[p] >= 0) { this.duelCheck(c, this.cvDec[p]); if (c.loc !== "track") return; }
        // el de delante se ha pasado de frenada o ha salido mal: aún puede tirarse al empezar a frenar
        else if (this.cvReact[p] >= 0 && this.carById(c.aheadId).delay > DUEL_REACT) { this.duelCheck(c, this.cvReact[p], true); if (c.loc !== "track") return; }
      }
    }
    const passedEntry = prevPos < this.track.pit.entry && (newPos >= this.track.pit.entry || newPos < prevPos);
    if (!c.pitRequest) { c.pitCallT = undefined; c.pitHold = undefined; }
    else if (c.pitCallT === undefined) c.pitCallT = this.t;
    if (passedEntry && oldS > 0) {
      if (isRaceKind(this.kind)) {
        if (c.retiring && this.flag !== "red" && !this.chequered && !this.gridForm) {
          this.retire(c, "se retira en boxes por decisión del equipo", 0, "garage");
          return;
        }
        // Art. B1.9.6c.ii: si vence el plazo en verde, entra automáticamente a cumplir DT/SG
        if (c.servePen && c.servePen.lapsLeft <= 0 && this.flag === "green" && !c.pitRequest && !this.chequered && !this.gridForm) {
          c.pitRequest = c.servePen.kind === "dt" ? PIT_DT : PIT_SG;
          c.pitCallT = this.t - PIT_REACT;
        }
        const isServeReq = c.pitRequest === PIT_DT || c.pitRequest === PIT_SG;
        if (c.pitRequest && !this.chequered && !this.gridForm && !(isServeReq && (this.flag === "sc" || this.flag === "vsc"))) {
          // la parada pedida justo antes de la entrada no llega: el piloto ya no puede meterse
          if (!isServeReq && c.player && !this.autoPlayers && this.t - c.pitCallT! < PIT_REACT) {
            c.pitCallT = this.t - PIT_REACT;
            this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "¡Demasiado tarde, ya he pasado la entrada! Paro en la siguiente."`, important: true, code: "tarde" });
          } else if (!isServeReq && this.refusesStop(c)) {
            c.pitHold = true;
            this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "Una vuelta más, las gomas aguantan."`, important: true, code: "desobedece", n: 1 });
          } else this.enterPit(c, oldS);
        }
      } else if (c.run?.phase === "in") this.enterLaneIn(c);
    }
  }

  /**
   * Lo que da de sí la batería con un modo (bloque 6): MJ netos por vuelta (+ carga, − gasta, contando el modo
   * adelantamiento si lo lleva) y vueltas hasta vaciarla (Infinity si no se vacía). Sin azar: es la cuenta del ingeniero.
   */
  ersOutlook(c: Car, mode = c.ers): { net: number; laps: number } {
    const ersPot = c.team.potenciaErs ?? c.team.potencia;
    const eff = this.era.ers >= 0.8 ? clamp(1 + (ersPot - 0.3) * 0.035 - (this.teamEnergy(c.team) - 1) * 0.18, 0.88, 1.06) : 1;
    const mo = this.era.ayuda === "mo" && c.drsEligible ? 0.35 : 0;
    const moRec = (this.opt.year ?? 2026) >= 2027 && this.era.ayuda === "mo" && c.drsEligible ? 0.5 : 0;
    const net = (this.ersLap + moRec) * eff - (this.ersLap - ERS_NET[mode]) - mo;
    return { net, laps: net < 0 ? c.soc / -net : Infinity };
  }

  /**
   * Tu orden de batería (Ataque o Adelantar): el ingeniero dice cuánto dura y qué se pierde después. La llama la
   * interfaz al cambiar el modo; no cambia nada de la carrera.
   */
  /** «Guardar» (Recargar) o «Gastar» (Ataque) la batería durante `laps` vueltas; después vuelve a «Auto». */
  ersTactic(c: Car, mode: 0 | 2, laps = 2) {
    c.autoErs = false;
    c.ers = mode;
    c.ersHasta = this.lapsDone(c) + laps;
    if (mode === 2) this.ersOrder(c);
  }
  ersOrder(c: Car) {
    if (!isRaceKind(this.kind) || c.ers < 2) return;
    const o = this.ersOutlook(c), left = this.laps - this.lapsDone(c);
    const name = ERS_NAMES[c.ers];
    if (o.laps === Infinity || o.laps > left) {
      this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, ${name}: ${(-o.net).toFixed(1)} MJ por vuelta, la batería (${c.soc.toFixed(1)} MJ) llega al final.`, code: "estratega" });
      return;
    }
    const lap = this.lapsDone(c) + 1 + Math.floor(o.laps);
    const chased = c.chased ?? 99, behind = this.cars.find((x) => x.aheadId === c.id && x.loc === "track");
    const risk = chased < 1.2 && behind ? ` y ${behind.d.abrev}, a ${chased.toFixed(1)} s, nos pasará en la recta sin que podamos defendernos` : "";
    this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, ${name} gasta ${(-o.net).toFixed(1)} MJ por vuelta: con ${c.soc.toFixed(1)} MJ nos quedamos sin batería en ${o.laps < 1 ? "esta vuelta" : `${o.laps.toFixed(1)} vueltas (hacia la ${lap})`}. Después iremos un rato en Recargar, sin potencia eléctrica en las rectas${risk}.`, important: true, code: "estratega" });
  }

  /**
   * Mueve la batería con lo recuperado (`rec`, MJ) y lo entregado (`dep`, MJ) en este paso y lleva las cuentas: con la
   * batería llena, lo recuperado de más se pierde; vacía, no se entrega lo que no hay. Es el único sitio que cambia la
   * carga en carrera (ver `Car.ersRec`).
   */
  private ersStep(c: Car, rec: number, dep: number) {
    if (c.ersSoc0 === undefined) { c.ersSoc0 = c.soc; c.ersRec = 0; c.ersDep = 0; c.ersLost = 0; }
    let n = c.soc + rec - dep, lost = 0, short = 0;
    if (n > SOC_MAX) { lost = n - SOC_MAX; n = SOC_MAX; }
    if (n < 0) { short = -n; n = 0; }
    c.ersRec! += rec - lost;
    c.ersLost! += lost;
    c.ersDep! += dep - short;
    c.soc = n;
  }

  msIndexAt(s: number) {
    const pos = ((s % this.L) + this.L) % this.L;
    const pi = Math.min(this.track.msOfPoint.length - 1, Math.floor(pos / this.track.ds));
    return this.track.msOfPoint[pi];
  }

  /** Celda de la rejilla de un minisector (o diferencia entre dos): si la meta parte una, el primero y el último son la misma. */
  private celdaMs(ms: number) { return ((ms % this.celdas) + this.celdas) % this.celdas; }

  /** El de antes, entero: por delante de una celda partida por la meta va la celda anterior, no su otro trozo. */
  private msAnterior(m: Minisector): Minisector {
    return this.track.ms[(m.i - (m.sigue ? 2 : 1) + this.N) % this.N];
  }

  /** Cronometraje por sectores (como en las pantallas de tiempos). */
  private sectorTiming(c: Car, k: number, ms: number) {
    const j = ms === this.secStart[1] ? 0 : ms === this.secStart[2] ? 1 : ms === 0 ? 2 : -1;
    if (j < 0) return;
    const back = j === 0 ? this.secStart[1] : j === 1 ? this.secStart[2] - this.secStart[1] : this.N - this.secStart[2];
    const t0 = c.cross[k - back];
    if (t0 === undefined || k - back < 0) { if (j === 2) { c.secLast = c.secCur; c.secCur = [NaN, NaN, NaN]; } return; }
    const st = c.cross[k] - t0;
    // solo cuentan las vueltas de verdad (no salida, enfriamiento ni entrada)
    const race = isRaceKind(this.kind);
    const counts = race ? this.lapsDone(c) >= 1 || j > 0 : (c.run?.phase === "push" || c.run?.phase === "long") && c.lapValid;
    if (race || counts) c.secCur[j] = st;
    if (counts) {
      if (st < c.secBest[j]) c.secBest[j] = st;
      if (st < this.secBest[j]) this.secBest[j] = st;
    }
    if (j === 2) {
      if (race || counts) c.secLast = c.secCur;
      if (race) c.lastLapValid = true;
      else if (c.run?.phase === "push" || c.run?.phase === "long") c.lastLapValid = c.lapValid;
      c.secCur = [NaN, NaN, NaN];
    }
  }

  private onMsEnter(c: Car, k: number) {
    const ms = k % this.N;
    const m = this.track.ms[ms];
    const qk = this.kind === "Q" || this.kind === "SQ" ? QUALI_NOISE : 1;
    const sigma = 0.0035 * qk * (1.25 - c.d.regularidad / 100) * (1 + this.water[ms] * 0.6);
    // cada coche aparta agua de la trazada: así se abre la línea seca
    // (al pasar por la meta en mitad de una celda no se entra en otra: solo cambia de vuelta. En la salida, sí se entra)
    const sigue = m.sigue && k > 0, ruidoVuelta = c.lapNoise ?? 0;
    if (this.water[ms] > 0 && !sigue) {
      this.water[ms] *= 1 - CAR_DRY * Math.min(1, c.v / 60);
      if (m.parte) this.water[this.celdas - ms] = this.water[ms];
    }
    if (ms === 0) c.lapNoise = this.rng.gauss(0, LAP_NOISE * qk * (1.25 - c.d.regularidad / 100) * (1 + this.water[ms] * 0.6));
    c.noise = (sigue ? c.noise - ruidoVuelta : this.rng.gauss(0, sigma)) + (c.lapNoise ?? 0);
    this.sectorTiming(c, k, ms);

    if (ms === 0) {
      const lap = k / this.N;
      if (isRaceKind(this.kind)) this.raceLine(c, k, lap);
      else this.sessionLine(c, k);
      if (c.loc !== "track") return;
      if (sigue) {
        c.xMode = this.era.activeAero && m.xZone && this.xModeAllowed(c);
        if (!isRaceKind(this.kind)) aiErs(this, c);
        return;
      }
    }
    const y2027 = (this.opt.year ?? 2026) >= 2027;
    c.xMode = this.era.activeAero && m.xZone && this.xModeAllowed(c);
    if (this.era.ayuda === "mo") {
      if (y2027) {
        // Art. B7.2.2: en LTCS habilitado salvo lowGrip; en TTCS tras el 1.er cruce del líder por detección
        if (!isRaceKind(this.kind)) this.overtakeEnabled = !this.lowGrip && this.flag === "green";
        else if (this.flag !== "green" || this.lowGrip) this.overtakeEnabled = false;
        else if (m.moDetect && c.id === this.leaderId && this.leaderLap > this.scRestartLap) this.overtakeEnabled = true;
        if (m.moDetect) {
          // this.overtakeEnabled sigue la disponibilidad FIA en LTCS, pero drsEligible queda acotado a carrera (isRaceKind) para no sesgar la calibración de pole en clasificación (DEPLOY_TRIM)
          c.drsEligible = isRaceKind(this.kind) && this.overtakeEnabled && this.flag === "green" && !this.lowGrip && c.followGap < 1.0;
        }
        if (this.flag !== "green" || this.lowGrip) { c.drsEligible = false; c.drs = false; }
        else c.drs = c.drsEligible && m.xZone && c.soc > 0.05;
      } else {
        // 2026: un único punto de detección por vuelta da derecho al Modo Adelantamiento toda la vuelta siguiente
        if (m.moDetect) {
          c.drsEligible = isRaceKind(this.kind) && this.flag === "green" && this.leaderLap + 1 >= this.drsEnabledFromLap && c.followGap < 1.0 && this.avgWater() < 0.35;
        }
        if (this.flag !== "green") { c.drsEligible = false; c.drs = false; }
        else c.drs = c.drsEligible && m.xZone && c.soc > 0.05;
      }
    } else {
      if (m.drsDetect) {
        c.drsEligible = isRaceKind(this.kind) && this.era.ayuda !== "ninguna" && this.flag === "green" && this.leaderLap + 1 >= this.drsEnabledFromLap && c.followGap < 1.0 && this.avgWater() < 0.35;
      }
      if (m.drs) c.drs = c.drsEligible;
      else if (!m.drsDetect) c.drs = false;
    }

    if (isRaceKind(this.kind)) {
      // al simular hasta el final, el equipo también lleva a tus pilotos (con la estrategia elegida)
      if (ms === this.msParada && !this.gridForm && (!c.player || this.autoPlayers)) { aiDecide(this, c); aiModes(this, c, this.laps - this.lapsDone(c) - 1); }
      if (ms === this.msParada && c.player && !this.autoPlayers) {
        this.ordenPlan(c);
        if (c.pitAt && !this.gridForm && this.lapsDone(c) + 1 >= c.pitAt.lap) this.runProgrammedStop(c);
        this.playerAdvice(c);
      }
      // ritmo en «Auto»: lo decide el ingeniero con las mismas cuentas que la IA (el motor sigue siendo tuyo)
      if (ms === this.msParada && c.player && !this.autoPlayers && c.autoPush && !this.gridForm) aiModes(this, c, this.laps - this.lapsDone(c) - 1);
      if (c.player && !this.autoPlayers) this.playerFight(c);
    }
    aiErs(this, c);
    if (isRaceKind(this.kind) && this.debris.length && c.loc === "track" && this.flag !== "red" && !c.slowPuncture && !c.tyres?.punctured) {
      const d = this.debrisAt(ms);
      const pushK = c.push === 0 ? 0.45 : c.push >= 2 ? 1.45 : 1;
      const p = (this.flag === "green" ? DEBRIS_PUNCTURE_P : DEBRIS_PUNCTURE_P * 0.5) * pushK;
      if (d && this.rng.chance(p) && this.applySlowPuncture(c)) {
        this.log({ kind: "incident", text: `💥 Pinchazo lento para ${c.d.abrev}: ha pisado restos en el sector ${m.sector + 1}`, carId: c.id, important: true, pause: c.player, code: "pinchazoRestos" });
        if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, hemos pisado restos en el sector ${m.sector + 1}: pinchazo lento. Ven a boxes.`, important: true, code: "pinchazoRestos" });
      }
    }
    if (this.flag !== "green") return;
    const pushing = !c.run || c.run.phase === "push" || c.run.phase === "long";
    // libres y clasificación: quien pasa en vuelta lanzada por una amarilla levanta y la vuelta se estropea; con doble amarilla se anula (Art. B1.8.4b)
    if (!isRaceKind(this.kind) && c.run?.phase === "push" && this.yellows.length) {
      const y = this.yellowAt(ms);
      if (y && c.lastImpede !== -2 - ms) {
        c.lastImpede = -2 - ms;
        c.delay += y.double ? this.rng.range(0.8, 2) : this.rng.range(0.15, 0.4);
        if (y.double && (this.opt.year ?? 2026) >= 2027 && c.lapValid) {
          c.lapValid = false;
          this.log({ kind: "control", text: `🚩 Vuelta anulada a ${c.d.abrev}: doble bandera amarilla en el sector ${m.sector + 1}`, carId: c.id, important: c.player, code: "anulada" });
        } else if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "Amarilla${y.double ? " doble" : ""} en el sector ${m.sector + 1}, he tenido que levantar."`, important: y.double, code: "amarilla" });
      }
    }
    if (pushing) this.errorCheck(c, m);
    if (isRaceKind(this.kind)) {
      this.overtakeCheck(c, m);
      if (c.loc === "track" && m.cornerSens > 0.5 && this.rng.chance(TL_P * PUSH_ERR[c.push] * (1 + (85 - c.d.regularidad) / 40))) this.trackLimits(c, m);
      // con el coche más bajo de lo que pide el circuito, los bordillos castigan el fondo
      if (c.loc === "track" && m.cornerSens > 0.5 && c.setup) {
        const er = this.setupAt(c, m, this.water[m.i])!.er;
        if (er < -0.5 && this.rng.chance(KERB_P * (-er - 0.5))) this.damageFloor(c, this.rng.range(0.002, 0.006), "en un bordillo");
      }
    }
    // límites de pista en vuelta lanzada
    if (c.run?.phase === "push" && c.lapValid && m.cornerSens > 0.5 && this.rng.chance(0.001 * PUSH_ERR[c.push])) {
      c.lapValid = false;
      if (c.player || this.isTop(c)) this.log({ kind: "control", text: `🚩 Vuelta anulada a ${c.d.abrev}: límites de pista en el sector ${m.sector + 1}`, carId: c.id, important: c.player, code: "anulada" });
    }
  }

  private isTop(c: Car) { return this.timingOrder().indexOf(c) < 3; }

  // ------------------------------------------------------------ meta: carrera
  private raceLine(c: Car, k: number, lap: number) {
    if (lap >= 1) {
      const lt = c.cross[k] - c.lapStart;
      c.lapTimes.push(lt);
      // una vuelta imposible (cortada por una bandera roja o una salida parada) no cuenta como la mejor
      const real = lt > 0.85 * this.lapRefRace;
      if (lap > 1 && real && lt < c.best) { c.best = lt; c.bestTyre = c.tyres!.c; }
      if (lap > 1 && real && lt < this.bestLap) this.bestLap = lt;
      c.tyres!.laps++;
      if (this.kind === "SPRINT") c.tyres!.sprintLaps = (c.tyres!.sprintLaps ?? 0) + 1;
      c.lapStart = c.cross[k];
      // en carrera la pista también se engoma (si llovió por la mañana, sale verde y mejora vuelta a vuelta)
      this.rubber = Math.min(1, this.rubber + 0.0009);
      this.tyreLap(c);
      // una vuelta limpia: la confianza vuelve poco a poco (por encima de cero, también se va apagando)
      const cf = c.conf ?? 0;
      c.conf = cf < 0 ? Math.min(0, cf + 0.06) : cf * 0.95;
      // ¿sigue detrás del mismo coche sin poder pasarle?
      const ah = c.aheadId >= 0 && c.followGap < 1.0 && this.flag === "green" ? this.carById(c.aheadId) : null;
      if (ah && ah.loc === "track" && Math.abs(ah.s - c.s) < 200) c.stuck = { id: ah.id, n: c.stuck?.id === ah.id ? c.stuck.n + 1 : 1 };
      else c.stuck = undefined;
      if (c.servePen && this.flag === "green") c.servePen.lapsLeft = Math.max(0, c.servePen.lapsLeft - 1);
      this.meatballCheck(c, lap);
    }
    if (lap > this.leaderLap) {
      this.leaderLap = lap;
      this.onLeaderLap(lap);
    }
    if (this.chequered && lap >= 1) {
      this.finishCar(c, c.cross[k]);
      if (c.player) this.log({ kind: "info", text: `🏁 ${c.d.abrev} termina P${this.order().indexOf(c) + 1}`, carId: c.id, important: true, code: "meta", n: this.order().indexOf(c) + 1 });
      return;
    }
    this.lapChecks(c, lap);
    this.planBCheck(c, lap);
  }

  // ------------------------------------------------------------- reunión de estrategia (PLAN-PADDOCK-GP.md, fase 1)
  /** Con las posiciones congeladas en la reunión, ¿sigue sin poder atacar a su compañero? */
  private frozenMates(c: Car): boolean {
    return this.kind === "RACE" && this.opt.reunion?.regla === "congeladas" && this.laps - this.lapsDone(c) > CONGELADAS_FIN;
  }

  /** Al cerrar cada vuelta: ¿salta el plan B por desgaste o por las posiciones perdidas en la salida? */
  private planBCheck(c: Car, lap: number) {
    const b = c.planB;
    // propuesto y sin contestar, y ya va con agua: se guarda por si la pista vuelve a estar seca
    if (b?.estado === "ofrecido" && paradaSegunPista(this, c)) b.estado = "armado";
    if (!b || b.estado !== "armado" || this.kind !== "RACE" || !c.player || !c.tyres || c.loc !== "track") return;
    if (this.laps - lap < 6) return;
    if (b.disparador === "desgaste") {
      const t = c.tyres;
      if (!DRY.includes(t.c) || t.laps < 5) return;
      const p = stintProfile(this, c, c.e.knowledge, t.c);
      const exp = p.wear[Math.min(p.wear.length - 1, t.laps)];
      const real = setWear(t);
      if (exp > 0 && real > exp * 1.15 + 0.02)
        this.offerPlanB(c, `los ${COMPOUNDS[t.c].name.toLowerCase()}s se gastan un ${Math.round((real / exp - 1) * 100)} % más de lo previsto`);
    } else if (b.disparador === "posiciones" && lap === 3) {
      const g = this.lapOrder[0]?.indexOf(c.id) ?? -1, now = this.lapOrder[lap]?.indexOf(c.id) ?? -1;
      if (g >= 0 && now >= 0 && now - g >= 3) this.offerPlanB(c, `ha perdido ${now - g} puestos desde la salida (P${g + 1} a P${now + 1})`);
    }
  }

  /** Al salir el coche de seguridad (o el virtual): el plan B de los que lo tenían para eso. */
  private planBFlag(kind: "vsc" | "sc") {
    if (this.kind !== "RACE") return;
    for (const c of this.cars) {
      const b = c.planB;
      if (!b || b.estado !== "armado" || b.disparador !== "coche_seguridad" || !c.player || c.loc !== "track") continue;
      const lap = this.lapsDone(c);
      if (lap < 2 || this.laps - lap < 8) continue;
      this.offerPlanB(c, kind === "sc" ? "ha salido el coche de seguridad" : "ha salido el coche de seguridad virtual");
    }
  }

  /** Salta el plan B: con el equipo al mando se cambia solo; si llevas tú al piloto, el estratega lo propone. */
  private offerPlanB(c: Car, why: string) {
    const b = c.planB!;
    if (paradaSegunPista(this, c)) return; // el plan B es para seco: con agua manda la pista
    b.motivo = why;
    if (this.autoPlayers) { this.activatePlanB(c); return; }
    b.estado = "ofrecido";
    this.log({ kind: "radio", carId: c.id, text: `🧠 Estratega: ${c.d.abrev}, ${why}. Es lo que hablamos en la reunión: ¿pasamos al plan B (${b.stops} ${b.stops === 1 ? "parada" : "paradas"})?`, pause: true, important: true, code: "planB" });
  }

  /** Pasa al plan B: rehace el plan desde ahora con las paradas que le faltan al plan B. Devuelve si se pudo. */
  activatePlanB(c: Car): boolean {
    const b = c.planB;
    if (!b || b.estado === "activo" || b.estado === "descartado" || !c.tyres) return false;
    if (paradaSegunPista(this, c)) {
      b.estado = "armado";
      this.log({ kind: "radio", carId: c.id, text: `🧠 Estratega: ${c.d.abrev}, el plan B era para seco. Con la pista así, la parada depende del agua: te avisamos cuando toque.`, important: true, code: "planB" });
      return false;
    }
    const left = b.stops - c.stops;
    const want = left > 0 ? b.stints.slice(b.stints.length - left).map((x) => x.c) : [];
    const np = left >= 0 && left <= 2 ? planWithStops(this, c, c.e.knowledge, this.lapsDone(c), c.tyres.c, c.tyres.laps, left, want) : null;
    if (!np) {
      b.estado = "descartado";
      this.log({ kind: "radio", carId: c.id, text: `🧠 Estratega: ${c.d.abrev}, el plan B ya no se puede hacer (${c.stops} ${c.stops === 1 ? "parada hecha" : "paradas hechas"}). Seguimos con lo que hay.`, important: true, code: "planB" });
      return false;
    }
    c.plan = { stints: [...c.plan.stints.slice(0, c.stops), ...np.stints] };
    b.estado = "activo";
    c.pitAt = undefined;
    const next = np.stints[0];
    this.log({ kind: "radio", carId: c.id, text: `🧠 Estratega: ${c.d.abrev}, pasamos al plan B${b.motivo ? ` (${b.motivo})` : ""}. ${np.stints.length > 1 ? `Parada hacia la vuelta ${next.endLap} para montar ${COMPOUNDS[np.stints[1].c].name.toLowerCase()}s.` : "Sin más paradas hasta la meta."}`, important: true, code: "planB" });
    return true;
  }

  /** Te quedas con el plan A: el plan B no vuelve a saltar. */
  dismissPlanB(c: Car) {
    if (c.planB && c.planB.estado === "ofrecido") c.planB.estado = "descartado";
  }

  /** El guion de las cartas: la lluvia se ve venir unas vueltas antes; lo demás pasa en su vuelta o, si ya hay una bandera, en cuanto vuelva la verde. */
  guionHecho: number[] = [];
  private sigueGuion(lap: number) {
    if (this.chequered) return;
    this.opt.guion!.forEach((g, i) => {
      if (this.guionHecho.includes(i)) return;
      const L = Math.min(this.laps - 1, Math.max(2, Math.round(g.en * this.laps)));
      if (g.que === "lluvia") {
        const antes = Math.max(1, L - 4);
        if (lap >= antes) { this.guionHecho.push(i); bandaLluvia(this.weather, { en: Math.max(3, ((L - antes) * this.lapRefRace) / 60), mmh: 7, dura: 25 }, new Rng(this.opt.seed + 977 * (i + 1))); }
      } else if (lap >= L && this.flag === "green") {
        this.guionHecho.push(i);
        if (g.que === "roja") this.redFlag("restos en la pista");
        else this.deploy(g.que, "restos en la pista", 0.5);
      }
    });
  }

  /** Órdenes desobedecidas y frenadas pasadas de tus coches (modo traidor). */
  sospechas: Record<number, { no: number; fallos: number }> = {};
  private traS = 0;
  private traRoll(): number {
    if (!this.traS) this.traS = (this.opt.seed ^ 0x5eed) >>> 0 || 1;
    const x = new Rng(this.traS).next();
    this.traS = ((this.traS >>> 0 || 1) + 0x6d2b79f5) >>> 0;
    return x;
  }
  private sospecha(c: Car) { return (this.sospechas[c.id] ??= { no: 0, fallos: 0 }); }
  /** El traidor se cuela en alguna frenada más de la cuenta. El inocente, de vez en cuando también. */
  private traidorLap(c: Car, lap: number) {
    if (this.opt.traidor === undefined || !c.player || c.loc !== "track" || this.flag !== "green" || lap < 2) return;
    const malo = c.id === this.opt.traidor, u = this.traRoll(), v = this.traRoll();
    if (u > (malo ? 3.2 : 1) / this.laps) return;
    c.delay += 0.4 + v * (malo ? 1.4 : 0.6);
    this.sospecha(c).fallos++;
    const frases = ["Perdón, me he colado en la frenada.", "Se me ha ido larga, no sé qué ha pasado.", "Bloqueo delante. He perdido tiempo, lo siento.", "Un golpe de viento, me he ido fuera de la trazada."];
    this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "${frases[Math.floor(v * 997) % frases.length]}"`, important: true });
  }

  /** A ciegas: cada tres vueltas, tu piloto cuenta cómo va. No usa azar: lo que ve y lo que nota. */
  private radioCiegas(c: Car, lap: number) {
    if (!this.opt.ciegas || !c.player || c.loc !== "track" || this.flag === "red" || (lap + c.id) % 3 !== 0) return;
    const ord = this.order(), i = ord.indexOf(c), out: string[] = [];
    const a = ord[i - 1], b = ord[i + 1];
    const ga = a && a.loc === "track" ? this.gapBetween(a, c) : NaN, gb = b && b.loc === "track" ? this.gapBetween(c, b) : NaN;
    const lejos = (g: number) => (g < 1.2 ? "pegado" : g < 3 ? "a un par de segundos" : g < 8 ? "a unos segundos" : "lejos");
    out.push(i === 0 ? "Voy primero" : `Creo que voy ${i + 1}.º`);
    if (i > 0 && isFinite(ga)) out.push(ga < 8 ? `tengo a ${apellidoCorto(a.d.nombre)} delante, ${lejos(ga)}` : "no veo a nadie delante");
    if (isFinite(gb) && gb < 3) out.push(`${apellidoCorto(b.d.nombre)} viene ${lejos(gb)}`);
    const w = c.tyres ? setWear(c.tyres) : 0;
    const goma = w < 0.3 ? "Las gomas, perfectas" : w < 0.55 ? "Las gomas aguantan" : w < 0.72 ? "Las gomas empiezan a caer" : "No me quedan gomas, hay que parar pronto";
    const agua = this.avgWater(), llueve = this.rainOnTrack();
    const cielo = llueve > 2 ? "Llueve de verdad" : llueve > 0.2 ? "Me caen gotas en la visera" : agua > 0.3 ? "La pista se está secando" : "";
    this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "${out.join(", ")}. ${goma}.${cielo ? ` ${cielo}.` : ""}"`, important: true });
  }

  private onLeaderLap(lap: number) {
    if (this.flag === "green") this.greenLeaderLaps++;
    if (this.probes.length) this.stewards();
    this.lapOrder[lap] = this.order().filter((c) => c.loc !== "out").map((c) => c.id);
    for (const f of this.onLap) f(lap);
    if (this.opt.guion) this.sigueGuion(lap);
    // reglamento: 2 h de carrera (3 h total); en sprint, 1 h (1,5 h total); al cumplirse, bandera
    // a cuadros al final de la vuelta en la que se agota el tiempo
    const maxRun = this.kind === "SPRINT" ? SPRINT_MAX : RACE_MAX;
    const maxWin = this.kind === "SPRINT" ? SPRINT_WINDOW : RACE_WINDOW;
    if (!this.chequered && lap < this.laps && (this.wall - this.suspended >= maxRun || this.wall >= maxWin)) {
      this.laps = lap;
      this.log({ kind: "control", text: `⏱️ Se cumple el tiempo máximo de ${this.kind === "SPRINT" ? "sprint" : "carrera"}: bandera a cuadros en la vuelta ${lap}`, important: true });
    }
    if (lap >= this.laps && !this.chequered) {
      this.chequered = true;
      this.log({ kind: "control", text: "🏁 Bandera a cuadros", important: true, code: "cuadros" });
      return;
    }
    if (this.flag === "sc" && this.scWet && this.avgWater() > WET_SC_END) {
      // sigue demasiado mojado: el coche de seguridad no se retira
      if (lap % 2 === 0) this.log({ kind: "control", text: `🟨 Sigue el coche de seguridad: agua ${this.avgWater().toFixed(1)} mm`, important: false });
    } else if (this.flag === "sc" && this.gridForm) {
      // (yendo a la parrilla: la vuelta se cierra con la salida parada)
    } else if (this.flag === "sc") {
      this.scLapsLeft--;
      if (this.scLapsLeft === 1 && this.standAfterSc && this.laps - lap > 2) this.formGrid((lap + 1) * this.L);
      else if (this.scLapsLeft <= 0) {
        // antes de retirarse, los doblados pueden desdoblarse: una vuelta más (dos si tardan en llegar a la cola)
        const lapped = this.lappedCars();
        if (!this.unlapCalled && lapped.length && this.laps - lap > 3) {
          this.unlapCalled = true;
          for (const c of lapped) c.unlap = true;
          this.scLapsLeft = 1;
          this.log({ kind: "control", text: `🟨 Los doblados pueden desdoblarse (${lapped.map((c) => c.d.abrev).join(", ")})`, important: lapped.some((c) => c.player), code: "desdoblar" });
        } else if (this.cars.some((c) => c.unlap) && this.unlapWait < 1) {
          this.unlapWait++;
          this.scLapsLeft = 1;
        } else if (this.t < this.clearAt - this.lapRefRace * SC_LAP_K) {
          // aún quedan tareas en pista para más de una vuelta: no se retira
          this.scLapsLeft = 1;
          this.log({ kind: "control", text: "🟨 Sigue el coche de seguridad: aún están despejando la pista", important: false, code: "sc" });
        } else {
          this.standAfterSc = false;
          for (const c of this.cars) c.unlap = undefined;
          this.flag = "sc_in";
          // el líder elige dónde acelerar: en el último tramo, unos antes y otros apurando hasta cerca de la meta
          this.scGo = { at: this.rng.range(140, Math.max(260, Math.min(this.L * 0.2, 900))), t: null };
          this.log({ kind: "control", text: "🟨 El coche de seguridad entra al final de esta vuelta", important: true });
        }
      }
    } else if (this.flag === "sc_in") {
      this.flag = "green";
      this.scWet = false;
      this.scGo = null;
      this.unlapCalled = false;
      this.unlapWait = 0;
      for (const c of this.cars) { c.scGoT = undefined; c.unlap = undefined; c.scTyres = undefined; }
      this.drsEnabledFromLap = lap + 3;
      if ((this.opt.year ?? 2026) >= 2027) { this.scRestartLap = lap; this.overtakeEnabled = false; }
      this.log({ kind: "control", text: "🟢 ¡Relanzada! Bandera verde.", important: true, pause: true, code: "verde" });
    }
    // mucha agua pero sin llegar a bandera roja: coche de seguridad
    if (this.avgWater() > 1.8 && this.flag === "green") { this.deploy("sc", "demasiada agua en pista", 0.4); this.scWet = true; }
    for (const c of this.cars) {
      if (c.loc !== "track") continue;
      this.checkReliability(c, 1);
    }
  }

  private checkReliability(c: Car, scale = 1) {
    if (c.fault) { this.faultLap(c); return; }
    // la fiabilidad de cada equipo pesa mucho: los coches frágiles se rompen bastante más que los buenos
    const hz = (1 / FAIL_LAPS) * scale * Math.pow(c.team.fiabilidad, 2.5) * ENGINE_FAIL[c.engine] * (1 + c.floor * 5) * (this.opt.caos?.averias ?? 1);
    if (c.e.pu) {
      if (c.e.pu.elems) {
        const hs = puElemHazards(c.e.pu.elems, c.puKm);
        const hAvg = PU_ELEMENTS.reduce((a, k) => a + hs[k], 0) / PU_ELEMENTS.length;
        if (this.rng.chance(hz * 0.5 * hAvg)) {
          let r = this.rng.next() * PU_ELEMENTS.reduce((a, k) => a + hs[k], 0);
          let elem: PuElemKey = "ICE";
          for (const k of PU_ELEMENTS) { r -= hs[k]; if (r <= 0) { elem = k; break; } }
          const names: Record<PuElemKey, string> = {
            ICE: "motor", TC: "turbo (TC)", EXH: "escape (EXH)",
            ES: "batería", CE: "electrónica (PU-CE)", MGUK: "MGU-K",
          };
          this.fault(c, names[elem], true, elem);
        } else if (this.rng.chance(hz * 0.5)) {
          this.fault(c, this.rng.pick(["caja de cambios", "hidráulica", "fallo eléctrico", "frenos"]), false);
        }
      } else {
        // con unidades de potencia (modo legado 2026): la mitad de las averías son del motor y crecen con su desgaste
        if (this.rng.chance(hz * 0.5 * puHazard(puLife(c.e.pu.km0 + c.puKm)))) {
          this.fault(c, this.rng.pick(["motor", "unidad de potencia", "MGU-K", "batería"]), true);
        } else if (this.rng.chance(hz * 0.5)) {
          this.fault(c, this.rng.pick(["caja de cambios", "hidráulica", "fallo eléctrico", "frenos"]), false);
        }
      }
    } else if (this.rng.chance(hz)) {
      this.fault(c, this.rng.pick(["motor", "caja de cambios", "hidráulica", "fallo eléctrico", "frenos", "batería"]), false);
    }
  }

  /**
   * Al cerrar cada vuelta: lo que nota el piloto y lo que ve la telemetría. Nadie mide el graining ni las
   * ampollas directamente: el piloto nota el graining (subviraje, el coche «flota»), con más o menos
   * acierto según lo fino que sea; las ampollas no se notan hasta que hay vibraciones, y la telemetría
   * solo avisa de que la banda va pasada de temperatura (riesgo). Se confirman al ver el juego.
   */
  private tyreLap(c: Car) {
    const t = c.tyres;
    if (!t) return;
    let f = c.tyreFeel;
    if (!f || f.set !== t.id) f = c.tyreFeel = { set: t.id, grain: [0, 0], blister: [0, 0], risk: [false, false] };
    const heat = c.tyreHeat ?? [0, 0];
    c.tyreHeat = [0, 0];
    const sd = clamp(0.05 + (95 - c.d.neumaticos) / 250, 0.04, 0.2);
    const say = (text: string, important = false) => { if (c.player) this.log({ kind: "radio", carId: c.id, text, important }); };
    const AX = ["delanteros", "traseros"];
    const grainSaid = (f.grainSaid ??= [0, 0]);
    const grainCleanSaid = (f.grainCleanSaid ??= [false, false]);
    const canRadioGrain = t.laps >= 2 && !isQualiKind(this.kind) && c.run?.kind !== "quali";
    const grainUp: { k: number; lvl: number; cold: boolean }[] = [];
    const grainClean: number[] = [];
    for (let k = 0; k < 2; k++) {
      const a = k === 0 ? t.F : t.R;
      // graining: se consume siempre el ruido para conservar el determinismo, pero solo se aplica
      // cuando existe graining real y tras al menos 2 vueltas con el juego (evita falsos positivos en vuelta 1)
      const noiseG = this.rng.gauss(0, sd);
      const g = t.laps < 2 || a.grain < 0.12 ? 0 : Math.max(0, a.grain + noiseG * clamp(a.grain * 2, 0.15, 0.5));
      const lvl = g < 0.14 ? 0 : g < 0.32 ? 1 : g < 0.55 ? 2 : 3;
      if (lvl > f.grain[k]) {
        if (canRadioGrain && lvl >= 2 && lvl > grainSaid[k]) {
          grainSaid[k] = lvl;
          grainUp.push({ k, lvl, cold: treadT(a) < grainT(t.c) });
        }
        f.grain[k] = lvl;
      } else if (lvl < f.grain[k] - 1 || (lvl === 0 && f.grain[k] > 0)) {
        if (canRadioGrain && grainSaid[k] >= 2 && !grainCleanSaid[k] && lvl === 0 && a.grain < 0.08) {
          grainCleanSaid[k] = true;
          grainClean.push(k);
        }
        f.grain[k] = lvl;
      }
      // riesgo de ampollas: la telemetría ve la banda pasada de temperatura un buen rato de la vuelta,
      // dos vueltas seguidas (un bloqueo o una vuelta lanzada sueltos no lo son)
      const hotLaps = (f.hotLaps ??= [0, 0]), warned = (f.warned ??= [false, false]);
      hotLaps[k] = heat[k] > 3 ? hotLaps[k] + 1 : 0;
      f.risk[k] = hotLaps[k] >= 2;
      if (f.risk[k] && !warned[k] && f.blister[k] === 0 && !isQualiKind(this.kind) && c.run?.kind !== "quali") {
        warned[k] = true;
        say(`📻 Ingeniero: ${c.d.abrev}, temperatura de banda muy alta en los ${AX[k]}. Riesgo de ampollas: hay que bajar el ritmo.`, true);
      }
      // ampollas: con vibraciones las nota el piloto; las confirman en las imágenes y en la telemetría
      const b = a.blister + this.rng.gauss(0, sd);
      if (f.blister[k] === 0 && b > 0.3) {
        f.blister[k] = 1;
        if (t.laps >= 2 && a.blister >= 0.12) say(`📻 ${c.d.abrev}: "Noto vibraciones en los ${AX[k]}… ¿ampollas?"`, true);
      } else if (f.blister[k] === 1 && a.blister > 0.45 && this.rng.chance(0.5)) {
        f.blister[k] = 2;
        say(`📻 Ingeniero: confirmado, ${c.d.abrev} tiene ampollas en los ${AX[k]}. Van a caer rápido.`, true);
      }
    }
    if (grainUp.length) {
      const worst = grainUp.reduce((a, b) => (b.lvl > a.lvl ? b : a));
      const where = grainUp.length === 2 ? "los cuatro neumáticos" : `los ${AX[worst.k]}`;
      const cue = worst.k === 0 ? "el coche no gira" : "pierdo tracción atrás";
      const cold = grainUp.some((x) => x.cold);
      say(`📻 ${c.d.abrev}: "Graining ${GRAIN_WORDS[worst.lvl]} en ${where}, ${grainUp.length === 2 ? "el coche patina" : cue}."${cold ? " Ingeniero: les falta temperatura, hay que calentarlos." : " Ingeniero: ya están en temperatura, se limpiará en unas vueltas."}`, worst.lvl >= 3);
    } else if (grainClean.length) {
      const where = grainClean.length === 2 ? "Las gomas" : `Los ${AX[grainClean[0]]}`;
      say(`📻 ${c.d.abrev}: "${where} ya se han limpiado, vuelven a agarrar."`);
    }
  }

  /** Al quitar un juego, los mecánicos lo miran: ahí se ve de verdad el graining y las ampollas. */
  private inspect(c: Car, t: TyreSet) {
    const r2 = (x: number) => Math.round(x * 100) / 100;
    t.insp = { grain: [r2(t.F.grain), r2(t.R.grain)], blister: [r2(t.F.blister), r2(t.R.blister)] };
    if (!c.player) return;
    const AX = ["delanteros", "traseros"];
    const bits: string[] = [];
    for (let k = 0; k < 2; k++) {
      if (t.insp.blister[k] >= 0.1) bits.push(`ampollas en los ${AX[k]} (${Math.round(t.insp.blister[k] * 100)} %)`);
      if (t.insp.grain[k] >= 0.15) bits.push(`graining en los ${AX[k]} (${Math.round(t.insp.grain[k] * 100)} %)`);
    }
    if (bits.length) this.log({ kind: "radio", carId: c.id, text: `🔍 Mecánicos, juego ${t.id} de ${c.d.abrev}: ${bits.join(", ")}.` });
  }

  private lapChecks(c: Car, lap: number) {
    if (!c.player || !c.tyres) return;
    const t = c.tyres;
    const wear = setWear(t);
    const sp = COMPOUNDS[t.c];
    // un aviso por juego: si el jugador decide seguir, no se le para la carrera en cada vuelta
    if (wear > sp.cliff - 0.06 && wear < sp.cliff + 0.02 && !c.pitRequest && c.cliffWarned !== t.id) {
      c.cliffWarned = t.id;
      this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "Los neumáticos se están acabando, noto cómo caen."`, pause: true, important: true, code: "gomas" });
    }
    this.traidorLap(c, lap);
    this.radioCiegas(c, lap);
    const lapsLeft = this.laps - lap;
    // regla de los dos compuestos: se avisa a tiempo de parar (y otra vez al final)
    if (this.kind === "RACE" && !this.autoPlayers && (lapsLeft === 12 || lapsLeft === 4) && !ruleSatisfied(c))
      this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev} aún no ha usado un segundo compuesto de seco. Si no para a montar otro, le descalifican.`, important: true, pause: true });
    // gasolina: con el ritmo y el motor de ahora, ¿llega? Se avisa una vez (parando la sesión) y otra si
    // ni ahorrando al máximo llega; si se recupera margen, el aviso vuelve a quedar armado
    if (isRaceKind(this.kind) && !this.autoPlayers && lapsLeft >= 1) {
      const now = this.fuelProjection(c), save = this.fuelProjection(c, true);
      const fmtV = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(1).replace(".", ",")} v`;
      if (now > 0.3) c.fuelWarned = 0;
      else if (!this.fuelAlert(c)) { /* aún no: lejos del final o por poco */ }
      else if (save < -0.1 && (c.fuelWarned ?? 0) < 2) {
        c.fuelWarned = 2;
        this.log({ kind: "radio", carId: c.id, text: `⛽ Ingeniero: ${c.d.abrev}, ni ahorrando al máximo llegamos a la bandera (${fmtV(save)}). Conservar y motor en Ahorro ya: solo nos salvaría un coche de seguridad.`, important: true, pause: true, code: "gasolina" });
      } else if (!(c.fuelWarned ?? 0)) {
        c.fuelWarned = 1;
        this.log({ kind: "radio", carId: c.id, text: `⛽ Ingeniero: ${c.d.abrev}, con este ritmo no llegamos: faltan ${fmtV(now).slice(1)} de gasolina. En Conservar y motor Ahorro acabaríamos con ${fmtV(save)}.`, important: true, pause: true, code: "gasolina" });
      }
    }
  }

  /**
   * Programa la próxima parada para el final de la vuelta `lap` con ese juego y mueve el plan a esa vuelta (el ritmo en
   * «Auto» y el muro cuentan con ella). Devuelve la vuelta que queda, dentro de lo que se puede.
   */
  programStop(c: Car, lap: number, set: TyreSet): number {
    const now = this.lapsDone(c) + 1;
    lap = clamp(Math.round(lap), now, Math.max(now, this.laps - 1));
    const st = c.plan.stints, next = st[c.stops + 1];
    const rest = st.slice(c.stops + 2).filter((x) => x.endLap > lap + 1);
    const end = next && rest.length && next.endLap > lap ? next.endLap : rest.length ? lap + 1 : this.laps;
    c.plan = { stints: [...st.slice(0, c.stops), { c: c.tyres!.c, endLap: lap }, { c: set.c, endLap: end }, ...rest] };
    c.pitAt = { lap, setId: set.id };
    return lap;
  }

  /** Llega la vuelta programada: pide la parada, salvo que la pista ya no esté para esas gomas (entonces decides tú). */
  private runProgrammedStop(c: Car) {
    const at = c.pitAt!, set = c.e.sets.find((x) => x.id === at.setId);
    c.pitAt = undefined;
    if (c.pitRequest || c.retiring || this.chequered || this.laps - this.lapsDone(c) < 2) return;
    const w = this.avgWater();
    const bad = !set || set.returned || set.punctured || set === c.tyres || (DRY.includes(set.c) ? w > WET.si : w < WET.si * 0.5);
    if (bad) {
      this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, no hacemos la parada programada: ${set && !set.returned && !set.punctured && set !== c.tyres ? "la pista ya no está para esas gomas" : "ese juego ya no se puede montar"}. Dinos qué hacemos.`, pause: true, important: true });
      return;
    }
    c.pitRequest = set!.id;
    c.pitCallT = this.t - PIT_REACT; // lo sabía de antes: no necesita tiempo para reaccionar
    this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, box esta vuelta, como estaba previsto: ${COMPOUNDS[set!.c].name.toLowerCase()}.`, important: true });
  }

  /** ¿Tiene sentido adelantar ahora su próxima parada? Le queda una en el plan, las gomas llevan `min` vueltas y la pista está seca. */
  private paradaPendiente(c: Car, min: number): TyreSet | undefined {
    if (!c.player || this.autoPlayers || !c.ordenes || c.loc !== "track" || c.pitRequest || c.retiring || this.chequered || this.gridForm || !c.tyres || !DRY.includes(c.tyres.c)) return undefined;
    const next = c.plan.stints[c.stops + 1];
    if (!next || c.tyres.laps < min || this.laps - this.lapsDone(c) < 5 || this.avgWater() > WET.si) return undefined;
    const pedido = c.e.sets.find((x) => x.id === (c.pitAt?.setId ?? next.setId));
    return pedido && !pedido.returned && !pedido.punctured && pedido !== c.tyres && (c.pitAt || pedido.c === next.c) ? pedido : this.bestSetFor(c, next.c);
  }

  private cumpleOrden(c: Car, set: TyreSet, why: string) {
    c.pitRequest = set.id;
    this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, box esta vuelta: ${why}, como hablamos. Ponemos ${COMPOUNDS[set.c].name.toLowerCase()}.`, important: true });
  }

  /** Orden «parar con el coche de seguridad»: al salir, si aún le queda una parada. */
  private ordenNeutral(kind: "vsc" | "sc") {
    for (const c of this.cars) {
      const set = c.ordenes?.sc ? this.paradaPendiente(c, ORDEN_MIN_SC) : undefined;
      if (set) this.cumpleOrden(c, set, kind === "sc" ? "sale el coche de seguridad" : "sale el coche de seguridad virtual");
    }
  }

  /** Orden «cubrir el undercut»: `r` acaba de entrar a boxes; si le seguía de cerca y su parada tocaba pronto, responde. */
  private ordenCubrir(r: Car) {
    if (this.flag !== "green") return;
    for (const c of this.cars) {
      if (c === r || c.team === r.team || !c.ordenes?.cubrir || r.stops !== c.stops || this.lapsDone(r) !== this.lapsDone(c)) continue;
      const gap = this.gapBetween(c, r);
      if (!(gap > 0 && gap < ORDEN_HUECO) || c.plan.stints[c.stops]?.endLap - this.lapsDone(c) > ORDEN_ADELANTA) continue;
      const set = this.paradaPendiente(c, ORDEN_MIN_SC);
      if (set) this.cumpleOrden(c, set, `${r.d.abrev} ha parado y nos quiere hacer el undercut`);
    }
  }

  /** Orden «parar según el plan»: en la vuelta prevista entra sin preguntar. */
  private ordenPlan(c: Car) {
    if (!c.ordenes?.plan || c.pitAt || c.pitRequest || !c.plan.stints[c.stops + 1] || this.lapsDone(c) + 1 < c.plan.stints[c.stops].endLap) return;
    const set = this.paradaPendiente(c, 1);
    if (set) c.pitAt = { lap: this.lapsDone(c) + 1, setId: set.id };
  }

  private playerAdvice(c: Car) {
    if (c.pitRequest || c.retiring) return;
    const sugg = aiDecide(this, c, true);
    const lap = this.lapsDone(c);
    if (sugg === PIT_DT || sugg === PIT_SG) {
      if (c.advice?.setId === sugg && lap - c.advice.lap < 1) return;
      c.advice = { lap, setId: sugg };
      this.log({ kind: "radio", carId: c.id, text: `⚖️ Estratega: ${c.d.abrev}, debemos entrar ESTA vuelta para cumplir el ${sugg === PIT_DT ? "Drive-Through" : "Stop-and-Go (10 s)"}${c.adviceWhy ? ` (${c.adviceWhy})` : ""}.`, pause: true, important: true, code: "estratega" });
      return;
    }
    if (sugg && c.advice && this.carSetCompound(c, c.advice.setId) === this.carSetCompound(c, sugg) && lap - c.advice.lap < 3) return;
    if (sugg) {
      c.advice = { lap, setId: sugg };
      const set = c.e.sets.find((s) => s.id === sugg)!;
      this.log({ kind: "radio", carId: c.id, text: `🧠 Estratega: ${c.d.abrev}, recomendaría parar ESTA vuelta y montar ${COMPOUNDS[set.c].name.toLowerCase()} (${set.laps ? `usado, ${set.laps} v` : "nuevo"})${c.adviceWhy ? `: ${c.adviceWhy}` : ""}.`, pause: true, important: true, code: "estratega" });
    }
  }
  private carSetCompound(c: Car, id: string) { return c.e.sets.find((s) => s.id === id)?.c; }

  /** El mejor juego disponible de un compuesto (nuevo primero, luego el menos gastado). */
  bestSetFor(c: Car, comp: Compound): TyreSet | undefined {
    return c.e.sets.filter((s) => s.c === comp && !s.returned && !s.conditionalWet && s !== c.tyres && !s.punctured).sort((a, b) => setWear(a) - setWear(b))[0];
  }

  // ------------------------------------------------------ meta: libres / Q
  private sessionLine(c: Car, k: number) {
    const run = c.run;
    if (!run) return;
    c.tyres!.laps++;
    c.sessionLaps++;
    this.tyreLap(c);
    this.rubber = Math.min(1, this.rubber + (isPracticeKind(this.kind) ? RUBBER_FP_LAP : 0.0009));
    const wasPush = run.phase === "push" || run.phase === "long";
    // vuelta estropeada (anulada, o con una salida de pista o un bloqueo): si da tiempo, la IA lo vuelve a intentar
    const ruined = run.phase === "push" && c.lapStart > 0 && (!c.lapValid || (!!c.fx && c.fx.t > c.lapStart));
    if (wasPush && c.lapStart > 0) {
      const lt = c.cross[k] - c.lapStart;
      c.lapTimes.push(lt);
      run.lapsData.push(lt);
      // lo que hace falta para medir el neumático con esta vuelta (bloque 9)
      (run.lapsInfo ??= []).push({ t: lt, traffic: (c.lapTraffic ?? 0) > 0.25 * this.lapRefRace, error: !c.lapValid || (!!c.fx && c.fx.t > c.lapStart), wet: this.avgWater() > 0.15, fuel: c.fuel, rubber: this.rubber, tBulk: c.tyres!.F.tBulk });
      if (c.lapValid) {
        const p = this.part;
        const prevBest = c.bestByPart[p] ?? Infinity;
        if (lt < c.best) { c.best = lt; c.bestTyre = c.tyres!.c; c.bestSecs = [...c.secLast]; }
        if (lt < this.bestLap) this.bestLap = lt;
        if (lt < prevBest) {
          c.bestByPart[p] = lt; c.bestTyreByPart[p] = c.tyres!.c; c.bestSecsByPart[p] = [...c.secLast];
          c.bestEvo = { part: p, evo: this.qualiEvo(), wear: setWear(c.tyres!) };
          c.bestWaterByPart[p] = ((c.lapW0 ?? this.avgWater()) + this.avgWater()) / 2;
        }
        if (run.phase === "push") this.lapRadio(c, lt);
      } else if (c.player) {
        this.log({ kind: "info", text: `${c.d.abrev}: vuelta de ${fmt(lt)} anulada`, carId: c.id });
      }
      run.done++;
      if (this.kind !== "TEST") { this.checkReliability(c, 0.15); if (c.loc !== "track") return; }
    }
    c.lapStart = c.cross[k];
    c.lapTraffic = 0;
    c.lapW0 = this.avgWater();
    c.lapValid = true;
    // fase siguiente
    if (run.phase === "out") run.phase = run.kind === "long" || run.kind === "test" ? "long" : run.kind === "inst" ? "in" : "push";
    else if (run.phase === "push") {
      const lapT = c.lapTimes[c.lapTimes.length - 1] ?? this.track.refLap;
      // sin un tiempo que valga y con reloj para una de enfriamiento y otra lanzada: se queda fuera
      if (ruined && run.kind === "quali" && c.auto && run.done >= run.pushLaps && run.pushLaps < 4 && this.remaining() > lapT * 2.3 && !c.tyres!.punctured && this.retryWorthIt(c)) run.pushLaps++;
      if (run.done >= run.pushLaps || this.remaining() <= 0) run.phase = "in";
      // en mojado se encadenan las vueltas; en seco, a veces dos seguidas
      // (las elegidas a mano enfrían siempre en seco: es lo que el menú promete y cuenta en el reloj)
      else run.phase = run.kind === "quali" && run.pushLaps > 1 && (this.avgWater() > WET.si * 0.5 || (!run.cool && this.rng.chance(0.5))) ? "push" : "cool";
      // la lluvia arrecia: si con la pista como va a estar ya no puede bajar su tiempo, a boxes a guardar las gomas
      if (run.phase === "push" && run.kind === "quali" && c.auto && !qualiCanImprove(this, c, 0, this.retryWorthIt(c))) run.phase = "in";
    } else if (run.phase === "cool") run.phase = this.remaining() > 0 ? "push" : "in";
    else if (run.phase === "long" && (run.done >= run.pushLaps || this.remaining() <= 0)) run.phase = "in";
    // en libres y test el equipo no apura un juego pasado el precipicio: no hay nada que ganar y sí un pinchazo
    if (run.phase !== "in" && c.auto && isPracticeKind(this.kind) && c.tyres && DRY.includes(c.tyres.c) && setWear(c.tyres) > COMPOUNDS[c.tyres.c].cliff + 0.08) run.phase = "in";
    // con slicks y pista mojada (o con neumáticos de lluvia en seco) no tiene sentido seguir
    if (run.phase !== "in" && wrongTyresForWater(this, c)) {
      if (c.auto) {
        run.phase = "in";
        if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, entra; con ${DRY.includes(c.tyres!.c) ? "esta agua los slicks no sirven" : "la pista seca los de lluvia se destrozan"}.`, important: true, code: "agua" });
        // en clasificación, vuelve a salir en cuanto pueda con el neumático adecuado
        if (this.parts.length && c.qPlan) c.qPlan.deps.unshift(this.remaining() - 20);
      } else if (!c.wetWarned) {
        c.wetWarned = true;
        this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, ${DRY.includes(c.tyres!.c) ? "la pista está mojada para slicks" : "la pista se está secando"}. ¿Entramos?`, important: true, pause: true, code: "aguaPregunta" });
      }
    }
    // la vuelta lanzada que empieza con el reloj a cero no cuenta
    if ((run.phase === "push" || run.phase === "long") && this.remaining() <= 0) run.phase = "in";
    if (run.phase === "push") c.push = 4;
    else if (run.phase === "long") c.push = 2;
  }

  /** Clasificación: ¿merece la pena otra vuelta con este juego tras estropear la anterior? */
  private retryWorthIt(c: Car): boolean {
    const part = this.parts[this.part];
    if (!part) return false;
    const best = c.bestByPart[this.part] ?? Infinity;
    if (!isFinite(best)) return true;
    if (part.advance === null) return true;
    const pos = this.timingOrder().filter((x) => !x.eliminated).indexOf(c);
    return pos >= part.advance - 3;
  }

  private lapRadio(c: Car, lt: number) {
    const ord = this.timingOrder();
    const pos = ord.indexOf(c) + 1;
    const p1 = ord[0];
    const pb = p1 === c ? "" : ` (+${(lt - (this.parts.length ? p1.bestByPart[this.part] : p1.best)).toFixed(3)})`;
    const purple = p1 === c && lt === (this.parts.length ? c.bestByPart[this.part] : c.best);
    if (c.player || pos <= 3) this.log({ kind: "info", text: `⏱️ ${c.d.abrev} ${fmt(lt)} — P${pos}${purple ? " 🟪" : pb}`, carId: c.id, important: c.player, code: "vuelta", n: pos });
  }

  /** Lógica de sesión: salidas de garaje, reloj, partes de la clasificación. */
  private sessionTick() {
    if (this.flag === "red") return;
    // salidas programadas / IA
    for (const c of this.cars) {
      if (c.loc !== "garage" || c.eliminated) continue;
      if (this.remaining() <= 0) continue;
      if (this.parts.length) { if (c.auto) qualiTick(this, c); }
      else if (c.queue.length) {
        const next = c.queue[0];
        if ((next.at ?? 0) <= this.partT) {
          c.queue.shift();
          if (!c.auto) { this.startRun(c, next); continue; }
          // el equipo mira la pista antes de salir
          const d = practiceWeather(this, c, next);
          if (!d) continue;
          if ("wait" in d) {
            c.queue.unshift({ ...next, at: this.partT + d.wait });
            for (let i = 1; i < c.queue.length; i++) c.queue[i].at = Math.max(c.queue[i].at ?? 0, (c.queue[i - 1].at ?? 0) + 60);
            continue;
          }
          this.startRun(c, d.run);
        }
      }
    }
    // fin de la sesión / parte
    if (this.remaining() <= 0 && !this.chequered) {
      this.chequered = true;
      this.log({ kind: "control", text: `🏁 Bandera a cuadros${this.parts.length ? ` en ${this.parts[this.part].name}` : ""}`, important: true, code: "cuadros" });
      for (const c of this.cars) {
        if (c.loc === "lane_out") this.toGarage(c);
        else if (c.run && c.run.phase !== "push" && c.run.phase !== "long") c.run.phase = "in";
      }
    }
    if (this.chequered && this.cars.every((c) => c.loc === "garage" || c.loc === "out")) this.endPart();
  }

  startRun(c: Car, run: Run) {
    if (c.loc !== "garage" || c.eliminated || this.remaining() <= 0) return false;
    const cerrado = this.pitExitClosed();
    if (cerrado && !this.canQueueAtPitExit()) return false;
    const set = c.e.sets.find((s) => s.id === run.setId && !s.returned);
    if (!set || set.reservedQ3 || set.conditionalWet) return false;
    const part = this.parts[this.part];
    if (part?.compound && set.c !== part.compound && this.avgWater() < WET.si) return false;
    if ((this.opt.year ?? 2026) >= 2027 && this.kind === "SQ" && part?.compound === "M" && set.laps > 0 && this.avgWater() < WET.si) return false;
    this.mount(c, set);
    c.fuel = run.fuel;
    c.run = { ...run, phase: "out", done: 0, startT: this.t, lapsData: [], lapsInfo: [] };
    c.lapTraffic = 0;
    c.wetWarned = false;
    c.loc = "lane_out";
    const baseTotal = SALE_GARAJE + this.track.pit.laneLength / this.track.pit.limit - this.tiempoCajon(c);
    c.lane = cerrado
      ? { t: 0, total: this.huecoSalida(baseTotal, c), waitLight: true }
      : { t: 0, total: this.huecoSalida(baseTotal, c) };
    c.gapWant = this.rng.chance(0.15) ? 0 : this.towTrack ? this.outLapGap + this.rng.range(-0.15, 0.4) : this.outLapGap * this.rng.range(0.7, 1.5);
    c.push = 2;
    c.wing = 0;
    c.slowPuncture = false;
    if (cerrado && c.player) {
      const pos = this.pitExitQueue().indexOf(c) + 1;
      this.log({ kind: "pit", carId: c.id, text: `🔴 ${c.d.abrev} sale a hacer cola ante el semáforo rojo del pit-lane (P${pos})`, important: true });
    }
    return true;
  }

  /** Avanza los coches que están formando cola ante el semáforo rojo del pit-lane (pre-apertura, descanso o bandera roja). */
  private stepPitQueue(dt: number) {
    for (const c of this.cars) {
      if (c.loc === "lane_out" && c.lane?.waitLight) this.laneStep(c, dt);
      else if (c.loc === "lane_in" && c.lane) this.laneStep(c, dt);
    }
    // La IA solo forma cola automática en pre-apertura (sesión interactiva) para no mover el determinismo de los bancos
    if (this.preOpen > 0) this.aiPitQueueTick(dt);
  }

  private pitQueueRand(): number {
    this.pitQueueS = (Math.imul(this.pitQueueS, 1664525) + 1013904223) >>> 0;
    return this.pitQueueS / 0x100000000;
  }

  /** En los últimos 65 s antes de abrir el pit-lane, la IA saca coches a hacer cola si se prevé lluvia o quiere pista libre. */
  private aiPitQueueTick(dt: number) {
    const falta = this.pitExitCountdown();
    if (falta > 65 || falta < 16) return;
    // Evaluar aproximadamente cada 2 s
    if (Math.floor((falta + dt) / 2) === Math.floor(falta / 2)) return;
    // ¿Se acerca lluvia a la pista en los próximos minutos? (sin tocar el RNG principal)
    const lluviaPronto = this.avgWater() < WET.si && (
      this.rainOnTrack() > 0.15 ||
      this.weather.cells.some((cl) => {
        for (const m of [2, 5, 8]) {
          const d = Math.hypot(cl.x + cl.vx * m, cl.y + cl.vy * m);
          if (d < cl.sigma * 2.2 && cl.peak > 0.4) return true;
        }
        return false;
      })
    );
    const quali = this.parts.length > 0;
    const metaCola = lluviaPronto ? (quali ? 12 : 8) : quali ? 4 : 2;
    const enCola = this.pitExitQueue().length;
    if (enCola >= metaCola) return;
    // Elegir un rival disponible en garaje
    const candidatos = this.cars.filter((c) => c.loc === "garage" && !c.eliminated && c.auto && (!c.player || this.autoPlayers));
    if (!candidatos.length) return;
    // Más probabilidad si viene lluvia pronto
    const prob = lluviaPronto ? 0.55 : 0.25;
    if (this.pitQueueRand() > prob) return;
    const c = candidatos[Math.floor(this.pitQueueRand() * candidatos.length)];
    const part = this.parts[this.part];
    const comp = this.avgWater() >= WET.si ? (this.avgWater() > WET.iw ? "W" : "I") : (part?.compound ?? (quali ? "S" : "M"));
    const set = pickSet(c, comp, !quali) ?? c.e.sets.find((s) => !s.returned && !s.reservedQ3 && !s.conditionalWet);
    if (!set) return;
    const run: Run = quali
      ? { kind: "quali", setId: set.id, pushLaps: 1, fuel: 10 + 2 * this.fuelPerLap }
      : { kind: "long", setId: set.id, pushLaps: 6, fuel: 12 + 7 * this.fuelPerLap };
    this.startRun(c, run);
  }

  private laneStep(c: Car, dt: number) {
    const l = c.lane!;
    l.t += dt;
    if (isRaceKind(this.kind) && c.pitStart) {
      c.v = 0;
      if (l.t < l.total) return;
      // Art. B5.7.3: salen del pit-lane una vez toda la parrilla ha pasado la salida de boxes (salvaguarda t > 35 s)
      const gridStillBeforeExit = this.t < 35 && this.cars.some((o) => o.loc === "track" && !o.pitStart && o.s < this.track.pit.exit + 20);
      if (gridStillBeforeExit) return;
      const myOrd = c.pitStartOrder ?? 0;
      if (this.cars.some((o) => o !== c && o.loc === "lane_out" && o.pitStart && (o.pitStartOrder ?? 0) < myOrd)) return;
      if (this.t - this.lastPitExit < SALIDA_CADA) return;
      this.lastPitExit = this.t;
      c.loc = "track";
      c.pitStart = undefined;
      c.pitStartOrder = undefined;
      c.lane = undefined;
      // Vuelta 0: NO sumar + this.L para evitar salir con una vuelta de ventaja
      c.s = this.track.pit.exit;
      c.v = this.track.pit.limit;
      this.salidaBoxesPos(c, SALE_APARTADO);
      c.msK = this.msIndexAt(c.s);
      c.lapStart = 0;
      c.pitOutT = this.t;
      if (c.player) this.log({ kind: "pit", carId: c.id, text: `↪️ ${c.d.abrev} sale del pit-lane a la carrera`, important: true, code: "sale", n: this.order().indexOf(c) + 1 });
      return;
    }
    c.v = this.track.pit.limit;
    if (c.loc === "lane_out" && this.pitExitClosed()) {
      // Sigue rodando por el pit-lane hasta la cola del semáforo rojo; al llegar, fija su sitio en la cola y espera
      if (l.t >= l.total) {
        if (l.queueOrder === undefined) l.queueOrder = this.pitQueueSeq++;
        c.v = 0;
        // Esperando parado en el semáforo, los neumáticos pierden algo de temperatura poco a poco
        if (c.tyres) {
          const amb = this.weather.airT + 18;
          for (const ax of [c.tyres.F, c.tyres.R]) if (ax.tBulk > amb) ax.tBulk = Math.max(amb, ax.tBulk - 0.06 * dt);
        }
      }
      return;
    }
    if (l.t < l.total) return;
    if (c.loc === "lane_out") {
      // al final del pit-lane se sale de uno en uno, por orden de llegada (prioridad a la cola del semáforo)
      if (this.t - this.lastPitExit < SALIDA_CADA) return;
      if (l.waitLight) {
        const myQ = l.queueOrder ?? 0;
        if (this.cars.some((o) => o !== c && o.loc === "lane_out" && o.lane?.waitLight && (o.lane.queueOrder ?? 0) < myQ)) return;
      } else {
        if (this.cars.some((o) => o !== c && o.loc === "lane_out" && o.lane?.waitLight)) return;
        if (this.cars.some((o) => o !== c && o.loc === "lane_out" && o.lane && o.lane.t - o.lane.total > l.t - l.total + 1e-6)) return;
      }
      if (!isRaceKind(this.kind) && l.t < l.total + SALE_ESPERA && this.pasaPorLaSalida()) return;
      this.lastPitExit = this.t;
      c.loc = "track";
      c.lane = undefined;
      const base = (Math.floor(Math.max(0, c.s) / this.L) + 1) * this.L;
      c.s = base + this.track.pit.exit;
      c.v = this.track.pit.limit;
      this.salidaBoxesPos(c, SALE_APARTADO);
      c.msK = Math.floor(c.s / this.L) * this.N + this.msIndexAt(c.s);
      c.lapStart = 0;
      c.lapValid = true;
    } else this.toGarage(c);
  }

  /** Alinea estado lateral, rumbo y velocidad al reincorporarse desde el pit-lane. */
  private salidaBoxesPos(c: Car, fracLado: number) {
    const tr = this.track;
    const ps1 = (tr.def.boxes.ladoSalida ?? tr.def.boxes.lado) === "izquierda" ? -1 : 1;
    const off = ps1 * fracLado;
    c.latOff = off;
    c.latWant = off;
    c.psi = 0;
    const pos = ((c.s % this.L) + this.L) % this.L;
    const pi = Math.min(tr.wr.length - 1, Math.floor(pos / tr.ds));
    c.lat = clamp(off, -LAT_MAX, LAT_MAX) * tr.wReal * tr.wr[pi];
  }

  /** Lo sueltan cuando tiene hueco: lo que tarda en llegar a la pista, sin coincidir con ninguno que ya está saliendo. */
  private huecoSalida(total: number, c: Car): number {
    const otros = this.cars.filter((o) => o !== c && o.loc === "lane_out" && o.lane).map((o) => o.lane!.total - o.lane!.t).sort((a, b) => a - b);
    for (const o of otros) if (Math.abs(o - total) < SALIDA_CADA) total = o + SALIDA_CADA;
    return total;
  }

  /** Hay un coche en la pista a la altura de la salida de boxes, o a punto de llegar. */
  pasaPorLaSalida(): boolean {
    return this.cars.some((o) => {
      if (o.loc !== "track") return false;
      const d = (((o.s - this.track.pit.exit) % this.L) + this.L) % this.L;
      return d < SALE_DELANTE || this.L - d < Math.max(SALE_DELANTE, o.v * SALE_HUECO);
    });
  }

  private enterLaneIn(c: Car) {
    c.loc = "lane_in";
    c.lane = { t: 0, total: this.tiempoCajon(c) };
  }

  /** Posición del garaje en el pit-lane, por distancia (0 = entrada, 1 = salida): por el orden de los equipos. */
  garageAt(c: Car): number {
    const k = this.teamIdx.get(c.team.id) ?? 0, n = this.teamCount, { pit, length } = this.track;
    if (!pit.zona) return 0.12 + (0.76 * k) / Math.max(1, n - 1);
    return (pit.zona.boxA + ((k + 0.5) * (pit.zona.boxB - pit.zona.boxA)) / n) / (length - pit.entry + pit.exit);
  }

  /** Segundos desde la entrada del pit-lane hasta su garaje. */
  tiempoCajon(c: Car): number {
    const { pit, length } = this.track, total = pit.laneLength / pit.limit, len = length - pit.entry + pit.exit;
    if (!pit.zona) return total * this.garageAt(c);
    const r = repartoBoxes(pit.zona, len, total, pit.limit);
    return r.entra + (this.garageAt(c) * len - pit.zona.boxA) / r.v;
  }

  toGarage(c: Car) {
    const run = c.run;
    if (c.tyres) this.inspect(c, c.tyres);
    if (run && c.tyres) {
      c.tyres.laps++;
      // la prueba de piezas no da datos de neumáticos (ritmo constante y poco combustible): valida el paquete
      if (run.kind === "test") c.testLaps += run.lapsData.length;
      else if (run.kind === "long" || run.lapsData.length >= 3) learnFromRun(this, c, run);
      if (run.kind === "long" && run.lapsData.length >= 4) this.recordLongRun(c, run.lapsData, run.fuel, c.tyres.c);
    }
    c.loc = "garage";
    c.run = undefined;
    c.tyres = null;
    c.v = 0;
    c.followGap = 99;
    c.aheadId = -1;
  }

  /** Resume una tanda larga: vueltas corregidas a depósito vacío, media sin las raras y pendiente. */
  private recordLongRun(c: Car, laps: number[], fuel0: number, comp: Compound) {
    const kgSens = this.track.ms.reduce((a, m) => a + m.dMass, 0); // s por kg
    // combustible al empezar cada vuelta lanzada (la de salida ya ha gastado una)
    const corr = laps.map((t, i) => t - kgSens * Math.max(0, fuel0 - this.fuelPerLap * (i + 1)));
    const sorted = [...corr].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    const pts = corr.map((t, i) => [i, t] as const).filter(([, t]) => t < med * 1.025);
    if (pts.length < 3) return;
    const n = pts.length, mx = pts.reduce((a, [i]) => a + i, 0) / n, my = pts.reduce((a, [, t]) => a + t, 0) / n;
    const sxy = pts.reduce((a, [i, t]) => a + (i - mx) * (t - my), 0), sxx = pts.reduce((a, [i]) => a + (i - mx) ** 2, 0);
    this.longRuns.push({ id: c.id, c: comp, n: laps.length, avg: my, deg: sxx ? sxy / sxx : 0, wet: this.avgWater() > WET.si * 0.6 });
  }

  /** Vuelve a boxes (el jugador aborta). */
  abortRun(c: Car) {
    if (c.run) c.run.phase = "in";
  }

  private endPart() {
    if (!this.parts.length) {
      this.finished = true;
      this.log({ kind: "control", text: `🏁 ${SESSION_NAMES[this.kind]} terminada`, important: true, pause: true });
      return;
    }
    const part = this.parts[this.part];
    const ord = this.timingOrder().filter((c) => !c.eliminated);
    if (part.advance !== null) {
      ord.forEach((c, i) => {
        if (i >= part.advance!) {
          c.eliminated = true;
          c.elimPart = this.part;
          if (c.player) this.log({ kind: "info", text: `❌ ${c.d.abrev} eliminado en ${part.name} (P${i + 1})`, carId: c.id, important: true, code: "eliminado", n: i + 1 });
        }
      });
      const out = ord.slice(part.advance).map((c) => c.d.abrev).join(", ");
      this.log({ kind: "control", text: `Eliminados en ${part.name}: ${out}`, important: true, pause: true, code: "eliminados" });
      this.inBreak = this.breaks[this.part] * 60;
      this.part++;
      this.chequered = false;
      this.partT = 0;
      this.durationS = this.parts[this.part].minutes * 60;
      // reglamento 2026: juego extra Q3_SET; 2027+ (Art. B6.3.8a.i): se desbloquea el S8 reservado dentro de los 8 blandos
      if (this.kind === "Q" && this.parts[this.part].advance === null) {
        if ((this.opt.year ?? 2026) >= 2027) {
          for (const c of ord.slice(0, part.advance)) for (const x of c.e.sets) if (x.reservedQ3) x.reservedQ3 = false;
        } else {
          for (const c of ord.slice(0, part.advance)) if (!c.e.sets.some((x) => x.id === Q3_SET)) c.e.sets.push(newSet("S", Q3_SET));
        }
      }
    } else {
      this.finished = true;
      const pole = ord[0];
      this.log({ kind: "control", text: `🏆 POLE para ${pole.d.nombre} (${pole.team.nombre}) ${fmt(pole.bestByPart[this.part])}`, important: true, pause: true, code: "pole", carId: pole.id });
    }
  }

  private startPart() {
    this.inBreak = 0;
    this.log({ kind: "control", text: `🟢 Empieza la ${this.parts[this.part].name}`, important: true, pause: true, code: "empieza" });
  }

  // ------------------------------------------------------------ incidencias
  private errorCheck(c: Car, m: Minisector) {
    if (m.cornerSens < 0.35) return;
    const water = this.water[m.i];
    const tyres = c.tyres!;
    const sp = COMPOUNDS[tyres.c];
    const coldF = Math.max(0, sp.opt - 20 - tyres.F.tBulk) / 20;
    const coldR = Math.max(0, sp.opt - 20 - tyres.R.tBulk) / 20;
    // agarre frente al que daría el neumático adecuado para esa agua (slicks en mojado, gastados...)
    const deficit = Math.max(0, 0.9 - setGrip(tyres, water) / (sp.base * bestWaterGrip(water))) * 5;
    let p = 1.1e-4 * PUSH_ERR[c.push] * (1 + (85 - c.d.regularidad) / 25) * (1 + deficit + coldF + coldR * 0.6);
    if (c.fault?.what === "frenos") p *= 1 + 2 * c.fault.lvl;
    p *= 1 + 5 * Math.min(1.2, water) * (1.3 - c.d.lluvia / 100) * (1 + 0.5 * this.greenness(c));
    // los novatos fallan algo más; con la confianza por los suelos, también
    p *= (1 + 0.15 * this.greenness(c)) * (1 - 0.35 * (c.conf ?? 0));
    p *= moralErrorK(c.moral);
    const wind = windNow(this.weather).speed;
    if (wind > 25) p *= 1 + ((wind - 25) / 25) * m.aero;
    if (isRaceKind(this.kind)) {
      if (this.lapsDone(c) === 0) p *= 2;
      // con uno pegado detrás se cometen más errores (los regulares, casi ninguno más); pegado al de delante, también
      const pr = clamp((0.9 - (c.chased ?? 99)) / 0.7, 0, 1);
      p *= 1 + pr * 3.2 * (1.25 - c.d.regularidad / 100);
      if (c.aheadId >= 0 && c.followGap < 0.6) p *= 1.25;
      if (this.opt.heatHazard && this.opt.coolingVest?.[c.id] === false && this.lapsDone(c) >= this.laps * 0.6) p *= 1.1;
    } else if (isQualiKind(this.kind)) {
      // en clasificación se apura el límite en las vueltas lanzadas (~10 % de sesiones con roja)
      p *= 1.15;
    }
    if (this.opt.caos) p *= this.opt.caos.errores;
    if (!this.rng.chance(p * m.cornerSens * 2)) return;
    const r = this.rng.next();
    const ro = this.runoffAt(c);
    const crashP = (CRASH_P + 0.06 * Math.min(1, water)) * (1.5 - Math.min(26, ro) / 26) / RUNOFF_NORM;
    if (r < crashP) {
      c.fx = { k: "crash", t: this.t };
      const sev = clamp(0.62 + 0.24 * (m.vAvg / 220) + (ro < 5 ? 0.12 : 0) + (this.lapsDone(c) === 0 ? 0.08 : 0), 0.65, 1);
      this.retire(c, "accidente", sev);
    } else if (r < crashP + 0.2) {
      const loss = this.rng.range(1.8, 6);
      c.delay += loss;
      c.lapValid = false;
      let dmg = "";
      if (this.rng.chance(0.15)) { c.wing += this.rng.range(0.008, 0.03); dmg = " y daña el alerón"; }
      else if (this.rng.chance(0.25 * (ro > 8 ? 1.5 : ro < 3 ? 0.55 : 1))) { this.damageFloor(c, this.rng.range(0.002, 0.008), "por la grava"); dmg = " y daña el fondo"; }
      // los que más tiempo pierden son los que han trompeado (solo cambia el texto y el dibujo)
      const spin = loss > 3.6;
      this.stats.offs++;
      // tras un error, unos se vienen abajo más que otros
      this.shake(c, 0.15 + (95 - c.d.regularidad) / 80 + (spin ? 0.1 : 0));
      c.fx = { k: spin ? "spin" : "off", t: this.t, loss };
      // se va de verdad por fuera de la curva (y vuelve): lo que hace la posición lateral
      c.offWide = { side: this.outsideAt(c), until: this.t + Math.min(OFF_T, 0.6 * loss) };
      // el trompo deja amarilla doble un rato (en clasificación, vuelta estropeada al que pase); la salida, simple
      this.yellows.push({ ms: m.i, until: this.t + this.rng.range(15, 35), double: spin });
      if (!isRaceKind(this.kind)) this.log({ kind: "control", text: `⚠️ Bandera amarilla${spin ? " doble" : ""} en el sector ${m.sector + 1}: ${spin ? "trompo" : "salida de pista"} de ${c.d.abrev}`, code: "banderaAmarilla" });
      this.log({ kind: "incident", text: spin ? `🌀 ${c.d.abrev} hace un trompo en el sector ${m.sector + 1}${dmg} (−${loss.toFixed(1)} s)` : `↩️ ${c.d.abrev} se sale de pista en el sector ${m.sector + 1}${dmg} (−${loss.toFixed(1)} s)`, carId: c.id, important: c.player, code: spin ? "trompo" : "salida" });
    } else if (r < crashP + 0.35) {
      c.fx = { k: "lock", t: this.t };
      c.delay += this.rng.range(0.3, 0.8);
      this.shake(c, 0.08);
      tyres.flatSpot = Math.min(1, tyres.flatSpot + this.rng.range(0.3, 0.8));
      // la rueda bloqueada arrastra goma por el asfalto: pico de temperatura en la superficie (que con
      // la carcasa caliente puede iniciar ampollas) y banda que se va en ese punto
      tyres.F.tSurf += this.rng.range(30, 70);
      tyres.F.wear = Math.min(1, tyres.F.wear + this.rng.range(0.004, 0.012));
      if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 ${c.d.abrev}: "He bloqueado, tengo un plano en el delantero."`, code: "plano" });
    } else {
      c.delay += this.rng.range(0.15, 0.6);
    }
  }

  /**
   * `cvI`: la curva de cuya frenada se trata (índice en `Track.curvas`), y `m`, el minisector de esa frenada.
   * Sin `cvI`, solo se miran los doblados y las órdenes de equipo.
   */
  private overtakeCheck(c: Car, m: Minisector, cvI = -1, react = false) {
    if (c.aheadId < 0 || c.followGap > PASS_REACH) return;
    if (this.yellows.length && this.yellowAt(m.i)) return;
    const a = this.carById(c.aheadId);
    if (a === c || a.loc !== "track") return;
    if (c.grant === a.id && this.t < c.grantUntil) return;
    const lapped = this.lapsDone(c) > this.lapsDone(a) || c.s - a.s > this.L * 0.5;
    if (a.s - c.s > this.L * 0.5) return;
    // (antes de una frenada: ni doblados ni órdenes, que ya se miran al entrar en cada minisector; ni uno ya en un duelo)
    if (cvI >= 0 && (lapped || (a.team === c.team && a.letPass === c.id) || this.duelRival(c) || this.duelRival(a))) return;
    if (lapped) {
      // banderas azules: de vez en cuando un doblado no hace caso (más los agresivos y los novatos) y aguanta un rato
      // al que le dobla; los comisarios le ponen 5 s. Con su propio azar: sin ninguna, la carrera es la misma.
      if (a.blueFor !== c.id) {
        a.blueFor = c.id;
        a.blueHold = undefined;
        if (isRaceKind(this.kind) && this.blueRoll(BLUE_IGNORE_P * (0.6 + a.d.agresividad / 100) * (1 + 0.6 * this.greenness(a)))) {
          a.blueHold = this.t + 12 + 10 * this.blueRoll(1, true);
          this.log({ kind: "control", carId: a.id, text: `🔵 ${a.d.abrev} no hace caso a las banderas azules y aguanta a ${c.d.abrev}`, important: a.player || c.player, code: "azules", other: c.id });
          this.penalize(a, 5, "ignorar las banderas azules", "azules");
        }
      }
      if (a.blueHold !== undefined && this.t < a.blueHold) return;
      // el doblado se aparta (y pierde tiempo) y el que dobla también levanta algo al pasarle
      if (this.rng.chance(0.55)) { this.grantPass(c, a, this.rng.range(0.2, 0.6)); c.delay += this.rng.range(0.05, 0.25); this.startBlue(c, a); }
      return;
    }
    // regla de la reunión: con las posiciones congeladas, no se ataca al compañero hasta el final
    if (a.team === c.team && c.player && this.frozenMates(c)) return;
    if (a.team === c.team && a.letPass === c.id) {
      this.grantPass(c, a, 0.4);
      a.letPass = undefined;
      this.sondear("orden", c, a);
      this.log({ kind: "info", text: `🔁 ${a.d.abrev} deja pasar a ${c.d.abrev}`, carId: c.id });
      return;
    }
    if (cvI < 0) return;
    const lap1 = this.lapsDone(c) === 0;
    // recién adelantado: sale de la frenada fuera de la trazada y sin tracción, no puede devolverla enseguida
    if (c.passedBy && c.passedBy.id === a.id && this.t - c.passedBy.t < 7) return;
    // dónde: una zona de frenada; en la primera vuelta, cualquier curva (van en grupo y con los neumáticos fríos);
    // fuera de las zonas solo en curvas y con una ventaja enorme (un coche con los neumáticos muertos no aguanta)
    let zone = m.overtake, extra = 0;
    if (lap1 && m.cornerSens > 0.3 && c.s < this.L * 0.4) zone = Math.max(zone, 0.2);
    if (zone <= 0) { if (lap1 || m.cornerSens < 0.45) return; extra = PASS_ANY; } else extra += (1 - zone) * PASS_ZONE;
    const water = this.water[m.i];
    // el que ataca sale de la trazada: si se ha abierto línea seca, pisa más agua
    const wAtt = water + 0.6 * Math.max(0, this.waterOff[m.i] - water);
    // agarre de cada uno en aire limpio (el aire sucio ya ha hecho su trabajo: no dejarle acercarse)
    // (los dos por la trazada: abrirse o no en la curva anterior no cambia lo que agarran en la frenada)
    const clean = (x: Car, w: number) => { const fg = x.followGap, o = x.offLine; x.followGap = 99; x.offLine = 0; const g = this.msTime(x, m, w).grip; x.followGap = fg; x.offLine = o; return g; };
    // (en la primera vuelta van en grupo y con las gomas a medio calentar: la diferencia de agarre cuenta la mitad)
    const grip = clamp((clean(c, wAtt) / clean(a, water) - 1) * 100 * this.secPerGrip, -3, 5) * (lap1 ? 0.5 : 1);
    // la recta anterior, cada uno con lo que llevaba: rebufo, modo adelantamiento (también el de delante si va en tren),
    // batería, motor, resistencia y peso
    const prev = this.msAnterior(m);
    // (el que va a atacar se mete detrás en la recta a por el rebufo, aunque viniera abierto de la curva anterior)
    const prevAid = this.era.ayuda === "mo" ? prev.xZone : prev.drs;
    const onStraight = (x: Car) => { const d = x.drs, dl = x.aheadDl, o = x.offLine; x.drs = x.drsEligible && prevAid && (this.era.ayuda !== "mo" || x.soc > 0.05); if (x === c) { x.aheadDl = 0; x.offLine = 0; } const t = this.msTime(x, prev, this.water[prev.i]).t / (prev.parte ?? 1); x.drs = d; x.aheadDl = dl; x.offLine = o; return t; };
    const straight = onStraight(a) - onStraight(c);
    const skill = (c.d.ataque - a.d.defensa) / 100;
    const hardC = this.hard(c, a), hardA = this.hard(a, c);
    const adv = grip + PASS_KS * straight + skill + (hardC ? RISK_ADV : 0);
    const near = clamp((PASS_REACH - c.followGap) / (PASS_REACH - 0.2), 0.25, 1);
    // el de delante puede no pelear (deja pasar al que va más rápido) o cerrar la puerta (cuesta tiempo y gomas)
    const mode = this.fightMode(a);
    // lo que ha decidido el que ataca (para la sonda)
    const why = this.sonda ? { zona: zone, extra, agarre: grip, recta: straight, pericia: skill, ventaja: adv, cerca: near, modo: mode, v1: lap1, duroC: hardC, duroA: hardA } : undefined;
    if (mode === "yield" && adv > 0 && !lap1) {
      this.grantPass(c, a, this.rng.range(0.15, 0.3));
      const outside = this.startManeuver(c, a, true);
      this.sondear("cede", c, a, { ...why, fuera: outside });
      c.passLog = { a: a.id, until: this.t + 10, outside };
      a.passedBy = { id: c.id, t: this.t };
      c.stuck = undefined;
      return;
    }
    const defend = mode === "defend";
    if (defend) {
      a.delay += this.rng.range(0.03, 0.09);
      a.tyres!.F.tSurf += this.rng.range(2, 5);
      a.tyres!.F.wear = Math.min(1, a.tyres!.F.wear + 0.0004);
    }
    const will = 1 / (1 + Math.exp(-(adv - (this.passT - PASS_LAT) - extra - (defend ? DEFEND_T : 0) - (mode === "yield" ? 0 : RIVAL_DEF * this.rivalOf(c, a) + (hardA ? RISK_DEF : 0))) / PASS_W));
    const cooldownOk = this.t - (c.lastTry ?? -99) > (hardC ? RISK_RETRY : 6);
    const real = will > 0.1 && cooldownOk;
    // en mojado, la falta de visibilidad (spray) y la frenada delicada provocan toques incluso sin adelantamiento claro
    const wetClose = wAtt > 0.22 && zone > 0 && c.followGap < 0.42 && cooldownOk;
    // se tocan sobre todo cuando el intento es de verdad y los dos son de no levantar
    if (real || will > 0.5 || wetClose) {
      const wetSpray = wAtt > 0.18 ? 1 + Math.min(1.2, wAtt) * 1.9 * (1.25 - c.d.lluvia / 100) : 1 + Math.min(1, wAtt) * 1.5;
      const wetScale = !real && will <= 0.5 ? 0.28 : 1;
      const contactP = 0.004 * wetScale * (0.5 + c.d.agresividad / 100) * (0.5 + a.d.agresividad / 120) * (lap1 ? 2.2 : 1) * wetSpray * (1.4 - will) * (defend ? 1.4 : 1) * (rivals(c, a) ? 1.7 : 1) * (1 + RIVAL_CONTACT * this.rivalOf(c, a)) ;
      if (this.rng.chance(contactP)) { c.lastTry = this.t; this.duel(c, a).touch++; this.startTouch(c, a); this.sondear("toque", c, a, { ...why, ganas: will, real, fuera: c.maneuver?.outside }); return; }
    }
    this.duelDecide(c, a, cvI, will, near, real, adv, hardC, why, react);
  }

  /**
   * Para el muro: ventaja (s/vuelta) de c sobre a en la mejor frenada del circuito si llega pegado (con rebufo y, si
   * está activo, modo adelantamiento), la que hace falta ahí y la probabilidad de pasar en ese intento. No usa azar.
   */
  passOutlook(c: Car, a: Car): { adv: number; need: number; p: number; vertice?: number; solape?: number; falta?: number } | null {
    if (!c.tyres || !a.tyres || c.loc !== "track" || a.loc !== "track") return null;
    if (this.track.curvas.length) return this.duelOutlook(c, a);
    let m = this.track.ms[0], extra = PASS_ANY;
    for (const x of this.track.ms) if (x.overtake > m.overtake) m = x;
    if (m.overtake > 0) extra = (1 - m.overtake) * PASS_ZONE;
    else for (const x of this.track.ms) if (x.cornerSens > m.cornerSens) m = x;
    const o = this.outlookAt(c, a, m, extra);
    return { adv: o.adv, need: o.need, p: o.mode === "yield" && o.adv > 0 ? 1 : 1 / (1 + Math.exp(-(o.adv - o.need) / PASS_W)) };
  }

  /**
   * Para el muro: ventaja (s/vuelta) de c sobre a si llega pegado a la frenada del minisector m (con rebufo y, si está
   * activo, modo adelantamiento en la recta anterior), la que hace falta ahí y lo que gana en esa recta. Sin azar.
   */
  private outlookAt(c: Car, a: Car, m: Minisector, extra: number): { adv: number; need: number; straight: number; mode: "normal" | "defend" | "yield" } {
    const prev = this.msAnterior(m);
    const keep = (x: Car) => ({ fg: x.followGap, ah: x.aheadId, drs: x.drs, n: x.noise, dl: x.aheadDl, off: x.offLine });
    const put = (x: Car, k: { fg: number; ah: number; drs: boolean; n: number; dl?: number; off?: number }) => { x.followGap = k.fg; x.aheadId = k.ah; x.drs = k.drs; x.noise = k.n; x.aheadDl = k.dl; x.offLine = k.off; };
    const kc = keep(c), ka = keep(a);
    const moOn = (this.opt.year ?? 2026) >= 2027
      ? this.flag === "green" && this.overtakeEnabled && !this.lowGrip
      : this.flag === "green" && this.leaderLap + 1 >= this.drsEnabledFromLap && this.avgWater() < 0.35;
    c.noise = 0; a.noise = 0;
    c.followGap = 99; a.followGap = 99;
    const water = this.water[m.i];
    const grip = clamp((this.msTime(c, m, water + 0.6 * Math.max(0, this.waterOff[m.i] - water)).grip / this.msTime(a, m, water).grip - 1) * 100 * this.secPerGrip, -3, 5);
    // la recta: él pegado al otro; el de delante, como vaya ahora (si va en tren también lleva el modo adelantamiento)
    const prevAid = this.era.ayuda === "mo" ? prev.xZone : prev.drs;
    c.followGap = 0.3; c.aheadId = a.id; c.drs = moOn && prevAid && (this.era.ayuda !== "mo" || c.soc > 0.05); c.aheadDl = 0; c.offLine = 0;
    a.followGap = ka.fg; a.drs = a.drsEligible && prevAid && (this.era.ayuda !== "mo" || a.soc > 0.05);
    const straight = (this.msTime(a, prev, this.water[prev.i]).t - this.msTime(c, prev, this.water[prev.i]).t) / (prev.parte ?? 1);
    put(c, kc); put(a, ka);
    const adv = grip + PASS_KS * straight + (c.d.ataque - a.d.defensa) / 100 + (this.hard(c, a) ? RISK_ADV : 0);
    const mode = this.fightMode(a);
    const need = this.passT - PASS_LAT + extra + (mode === "defend" ? DEFEND_T : 0) + (mode === "yield" ? 0 : RIVAL_DEF * this.rivalOf(c, a) + (this.hard(a, c) ? RISK_DEF : 0));
    return { adv, need, straight, mode };
  }

  /**
   * Para el muro: en cada curva, las ganas de atacar (como decide el piloto, `overtakeCheck`)
   * por la probabilidad de llegar metido a la frenada (como `duelDecide`). El solape previsto sale del hueco de ahora (o
   * de OUT_GAP s si no van en la misma vuelta) menos lo que recorta hasta esa curva con su ventaja y lo que gana en la
   * recta de antes, nunca a menos de 7 m (el mínimo de
   * `interactions()`), más la frenada tardía y lo que pierde el otro si tapa el interior; frente al que hace falta (por
   * fuera de una curva lenta, más). `p` es la de pasarle en una vuelta (todas las frenadas), con la mejor curva
   * (`vertice`), su solape previsto y lo que le falta. Sin azar.
   */
  private duelOutlook(c: Car, a: Car): { adv: number; need: number; p: number; vertice?: number; solape?: number; falta?: number } {
    const tr = this.track, L = this.L;
    const at = (x: number) => tr.ms[tr.msOfPoint[Math.min(tr.msOfPoint.length - 1, Math.floor((((x % L) + L) % L) / tr.ds))]];
    let best: { adv: number; need: number; p: number; vertice: number; solape: number; falta: number } | null = null;
    const g = this.lapsDone(c) === this.lapsDone(a) ? this.gapBetween(a, c) : NaN;
    const gap = Number.isFinite(g) && g > 0 ? g : OUT_GAP;
    let miss = 1;
    for (const cv of tr.curvas) {
      // la zona de la frenada que más lo permite, como en `duelCheck`
      const Lb = Math.max(20, (((cv.vertice - cv.frena) % L) + L) % L);
      let m = at(cv.vertice);
      for (let x = 0; x <= Lb; x += 25) { const k = at(cv.frena + x); if (k.overtake > m.overtake) m = k; }
      let extra = 0;
      if (m.overtake <= 0) { if (m.cornerSens < 0.45) continue; extra = PASS_ANY; } else extra = (1 - m.overtake) * PASS_ZONE;
      const o = this.outlookAt(c, a, m, extra);
      const will = o.mode === "yield" && o.adv > 0 ? 1 : 1 / (1 + Math.exp(-(o.adv - o.need) / PASS_W));
      // llegando pegado: lo que se acerca en los últimos metros (lo que gana en la recta, en m por cada m) y la frenada
      const vDec = tr.vref[Math.min(tr.vref.length - 1, Math.floor((((cv.frena - DUEL_DEC) % L) + L) % L / tr.ds))];
      const late = Lb * clamp(DUEL_LATE + DUEL_LATE_ADV * o.adv, 0, DUEL_LATE_MAX);
      const cover = o.mode === "defend";
      // el hueco al decidir: el de ahora, menos lo que recorta hasta esa curva (su ventaja por la parte de vuelta que
      // falta) y lo que gana en la recta de antes (s × velocidad), con el mínimo de 7 m
      const frac = ((((cv.frena - DUEL_DEC - c.s) % L) + L) % L) / L;
      const dGap = Math.max(7 / Math.max(20, vDec), gap - Math.max(0, o.adv) * frac - Math.max(0, o.straight));
      const gapM = Math.max(7, dGap * vDec);
      const solape = CAR_LEN - gapM + late + (cover ? DUEL_COVER * Lb : 0);
      // como decide el piloto (`duelDecide`): con ganas, se tira si llega con DUEL_OV_GO m de solape; si la tirada de las
      // ganas no sale pero las tiene (más de 0,1), el 60 % de las veces se tira igual, pidiendo DUEL_OV_TRY m
      const out = cover ? DUEL_OV_OUT * Math.min(2, DUEL_R_SLOW / cv.r) : 0;
      const geo = (need: number) => 1 / (1 + Math.exp(-(solape - need - out) / OUT_OV_W));
      const near = clamp((PASS_REACH - dGap) / (PASS_REACH - 0.2), 0.25, 1);
      const go = Math.min(0.92, near * will);
      const p = o.mode === "yield" && o.adv > 0 ? 1 : dGap > PASS_REACH ? 0 : OUT_WIN * (go * geo(DUEL_OV_GO) + (will > 0.1 ? (1 - go) * 0.6 * geo(DUEL_OV_TRY) : 0));
      const hace = DUEL_OV_GO + out;
      miss *= 1 - p;
      if (!best || p > best.p) best = { adv: o.adv, need: o.need, p, vertice: cv.vertice, solape, falta: Math.max(0, hace - solape) };
    }
    return best ? { ...best, p: 1 - miss } : { adv: 0, need: this.passT, p: 0 };
  }

  /**
   * Empieza la maniobra de adelantamiento (fase 3): el que ataca se tira por el interior de la próxima curva; si el de
   * delante defiende (cierra la puerta), le tapa el interior y el ataque va por fuera. Si la curva no está clara, por
   * donde ya va cada uno. Devuelve si va por fuera.
   */
  private startManeuver(c: Car, a: Car, pass: boolean, inside0?: number): boolean {
    const tr = this.track, L = this.L;
    const pos = ((c.s % L) + L) % L;
    let inside: number = inside0 ?? tr.inside[Math.min(tr.inside.length - 1, Math.floor(pos / tr.ds))];
    if (!inside) { const dl = (c.lat ?? 0) - (a.lat ?? 0); inside = Math.abs(dl) > 0.3 ? Math.sign(dl) : c.id & 1 ? 1 : -1; }
    const cover = this.fightMode(a) === "defend";
    // por fuera si le cierra la puerta o si el de delante ya va por el interior (a más de un coche del lado de dentro)
    const halfW = tr.wReal * tr.wr[Math.min(tr.wr.length - 1, Math.floor(pos / tr.ds))];
    const inOccupied = ((a.lat ?? 0) - (c.lat ?? 0)) * inside > 1.0 && (a.lat ?? 0) * inside > 0.25 * halfW;
    const outside = cover || inOccupied;
    const side = outside ? -inside : inside;
    // si ya estaba en una maniobra con él por un lado, sigue por ese (no se cambia de lado a mitad)
    const prev = c.maneuver && c.maneuver.a === a.id ? c.maneuver : undefined;
    // el de delante tapa el interior: se cuenta (tus pilotos o los de cabeza), una vez por pelea
    if (cover && !prev && isRaceKind(this.kind)) {
      const pos = this.order().indexOf(a) + 1;
      if (c.player || a.player || pos <= 5) this.log({ kind: "info", text: `🚪 ${a.d.abrev} le cierra la puerta a ${c.d.abrev}`, carId: a.id, other: c.id, n: pos, code: "cierra" });
    }
    // ¿se moverá otra vez en la frenada? (solo al empezar a tapar el interior, con su propio azar)
    const weave = prev ? prev.weave : cover && isRaceKind(this.kind) && (this.moveRoll(MOVE2_P * (0.4 + a.d.agresividad / 100) * (this.hard(a, c) ? MOVE2_HARD : 1)) as boolean);
    c.maneuver = { a: a.id, side: prev ? prev.side : side, outside: prev ? prev.outside : outside, pass, cover, t0: prev ? prev.t0 : this.t, touch: prev?.touch, sbs: prev?.sbs, said: prev?.said, weave, weaved: prev?.weaved };
    return c.maneuver.outside;
  }

  /** Banderas azules (fase 5): el doblado se aparta de la trazada y el que le dobla pasa por ella. */
  private startBlue(c: Car, a: Car) {
    const tr = this.track, L = this.L, pos = ((c.s % L) + L) % L;
    const pi = Math.min(tr.line.length - 1, Math.floor(pos / tr.ds));
    // el que dobla, del lado de la trazada; el doblado, al otro
    const side = Math.abs(tr.line[pi]) > 0.05 ? Math.sign(tr.line[pi]) : tr.inside[pi] || (c.id & 1 ? 1 : -1);
    c.maneuver = { a: a.id, side, outside: false, pass: true, cover: false, t0: this.t, blue: true };
  }

  /** El rival en un duelo (como atacante o como defensor), si lo hay. */
  private duelRival(x: Car): Car | null {
    if (x.maneuver?.duel) return this.carById(x.maneuver.a);
    if (x.duelDe === undefined) return null;
    const r = this.carById(x.duelDe);
    if (r.maneuver?.duel && r.maneuver.a === x.id) return r;
    x.duelDe = undefined;
    return null;
  }

  /** Con el duelo: llega a DUEL_DEC m de la frenada de la curva `cvI`. Mira si ataca, con el minisector de esa frenada. */
  private duelCheck(c: Car, cvI: number, react = false) {
    const tr = this.track, cv = tr.curvas[cvI];
    // la zona de adelantamiento: el minisector de la frenada que más lo permite (si ninguno, el del vértice)
    const at = (x: number) => tr.msOfPoint[Math.min(tr.msOfPoint.length - 1, Math.floor(x / tr.ds))];
    let m = tr.ms[at(cv.vertice)];
    const Lb = (((cv.vertice - cv.frena) % this.L) + this.L) % this.L;
    for (let x = 0; x <= Lb; x += 25) { const k = tr.ms[at((cv.frena + x) % this.L)]; if (k.overtake > m.overtake) m = k; }
    this.overtakeCheck(c, m, cvI, react);
  }

  /**
   * Con el duelo: el piloto ya ha decidido si quiere atacar (`will`, como siempre). Se compromete solo si a la entrada de
   * la curva tendrá el morro a la altura de la trasera del otro (ver DUEL_OV_GO); si no, espera a la siguiente.
   */
  private duelDecide(c: Car, a: Car, cvI: number, will: number, near: number, real: boolean, adv: number, hardC: boolean, why: SondaEvento["datos"] | undefined, react: boolean) {
    const go = this.rng.chance(Math.min(0.92, near * will));
    const tryIt = !go && real && this.rng.chance(0.6);
    if (!go && !tryIt) { this.sondear("evalua", c, a, { ...why, ganas: will, real }); return; }
    const L = this.L, cv = this.track.curvas[cvI];
    const fw = (x: number, y: number) => (((y - x) % L) + L) % L;
    const Lb = Math.max(20, fw(cv.frena, cv.vertice));
    let gap = fw(c.s, a.s);
    if (gap > L / 2) gap -= L;
    // lo que se acerca hasta la frenada, lo que gana frenando más tarde y lo que pierde el otro si tapa el interior
    const late = react ? 0 : Lb * clamp(DUEL_LATE + DUEL_LATE_ADV * adv, 0, DUEL_LATE_MAX);
    const cover = this.fightMode(a) === "defend";
    const posC = ((c.s % L) + L) % L;
    const closing = (Math.max(0, c.v - a.v) * fw(posC, cv.frena)) / Math.max(20, c.v);
    // lo que aún perderá el otro hasta el vértice (pierde su demora a 0,6 s por segundo: ver `moveCar`)
    const toApex = fw(((a.s % L) + L) % L, cv.vertice) / Math.max(20, a.v);
    const owed = Math.min(a.delay, 0.6 * toApex) * a.v;
    const ov = CAR_LEN - gap + closing + late + owed + (cover ? DUEL_COVER * Lb : 0);
    // por fuera (le tapa el interior) de una curva lenta hace falta llegar mucho más metido
    const need = (go ? DUEL_OV_GO : DUEL_OV_TRY) + (cover ? DUEL_OV_OUT * Math.min(2, DUEL_R_SLOW / cv.r) : 0);
    const datos = { ...why, ganas: will, decidido: go, reacciona: react, debe: owed, solape: ov, hace: need, tardia: late, cerca: closing, vertice: cv.vertice, radio: cv.r };
    if (ov < need) { this.stats.dueloEspera++; this.sondear("espera", c, a, datos); return; }
    c.lastTry = this.t;
    const outside = this.startManeuver(c, a, true, cv.interior);
    c.maneuver!.duel = { cv: cvI, late, ov, kC: 1, uC: 0, kA: 1, uA: 0, cambios: 0, curvas: 1 };
    a.duelDe = c.id;
    this.stats.duelo++;
    // el que se tira con pocas ganas a veces se pasa de frenada
    if (this.rng.chance(0.05 * (go ? 0.5 : 1) * (0.5 + c.d.agresividad / 100) * PUSH_ERR[c.push] / 1.7 * (hardC ? 1.5 : 1) * moralErrorK(c.moral))) {
      c.fx = { k: "lock", t: this.t };
      c.delay += this.rng.range(0.4, 1.1);
      c.tyres!.flatSpot = Math.min(1, c.tyres!.flatSpot + this.rng.range(0.2, 0.6));
      c.tyres!.F.tSurf += this.rng.range(20, 50);
      if (c.player || a.player) this.log({ kind: "incident", carId: c.id, text: `💨 ${c.d.abrev} se pasa de frenada intentando adelantar a ${a.d.abrev}` });
    }
    this.sondear("duelo", c, a, { ...datos, fuera: outside, cubre: c.maneuver!.cover, bloqueo: c.fx?.k === "lock" && c.fx.t === this.t });
  }

  /**
   * Con el duelo: lo que cambia la velocidad de un coche metido en uno (k) y lo que avanza por cada metro de su camino
   * (geo). Frenada: el que ataca frena más tarde y el que tapa el interior, antes. Curva: cada uno por su radio, según
   * lo que se aparta de la trazada (δ, m, + hacia dentro): por dentro, más lento y con menos camino; por fuera, con
   * más camino. Salida: recupera la velocidad mínima de la curva en DUEL_EXIT m.
   */
  private duelSpeed(c: Car, pos: number, pi: number): { k: number; geo: number } {
    const att = !!c.maneuver?.duel;
    const r = att ? null : this.duelRival(c);
    if (!att && !r) return { k: 1, geo: 1 };
    const mv = att ? c.maneuver! : r!.maneuver!, d = mv.duel!;
    const tr = this.track, L = this.L, cv = tr.curvas[d.cv];
    const fw = (x: number, y: number) => (((y - x) % L) + L) % L;
    const Lb = Math.max(20, fw(cv.frena, cv.vertice)), Lx = fw(cv.frena, cv.salida), u = fw(cv.frena, pos);
    if (u > Lx + 6 * DUEL_EXIT) return { k: 1, geo: 1 }; // aún no frena
    let k = 1, geo = 1;
    if (u < Lb) k = att ? 1 + d.late / Lb : mv.cover ? 1 - DUEL_COVER : 1;
    const curv = tr.curv[pi], R = 1 / Math.max(1e-4, Math.abs(curv));
    if (u <= Lx && R < 600) {
      const ln = tr.line[pi] * this.lineFactorMs(tr.msOfPoint[pi]) * tr.wReal * tr.wr[pi];
      const dIn = clamp(((c.lat ?? 0) - ln) * (curv > 0 ? -1 : 1), -0.5 * R, 0.5 * R);
      const sp = dIn > 0 ? Math.sqrt((R - dIn) / R) : 1;
      geo = R / (R - dIn);
      k *= sp;
      if (att ? sp < d.kC : sp < d.kA) { if (att) { d.kC = sp; d.uC = u; } else { d.kA = sp; d.uA = u; } }
    }
    if (u >= Lb) {
      const kMin = att ? d.kC : d.kA, uMin = att ? d.uC : d.uA;
      k = Math.min(k, 1 - (1 - kMin) * Math.exp(-Math.max(0, u - uMin) / DUEL_EXIT));
    }
    return { k, geo };
  }

  /**
   * Con el duelo: lo sigue y lo cierra (lo llama `lateral()` en cada paso). Acaba cuando los dos han pasado la salida
   * de la curva y están separados (o a los DUEL_MAX_T s, o si interviene una bandera o uno deja la pista). El pase
   * cuenta si el que ataca va delante entonces.
   */
  private duelStep(c: Car, a: Car, rel: number, age: number): boolean {
    const mv = c.maneuver!, d = mv.duel!, L = this.L, cv = this.track.curvas[d.cv];
    const fw = (x: number, y: number) => (((y - x) % L) + L) % L;
    const Lx = fw(cv.frena, cv.salida);
    const u = (x: Car) => fw(cv.frena, ((x.s % L) + L) % L);
    const lider = rel > 0 ? c.id : a.id;
    if (d.lider !== undefined && lider !== d.lider) d.cambios++;
    d.lider = lider;
    if (d.ovF === undefined && u(c) <= Lx) d.ovF = CAR_LEN + rel;
    const past = (x: Car) => { const ux = u(x); return ux > Lx && ux < Lx + 6 * DUEL_EXIT; };
    const cut = c.loc !== "track" || a.loc !== "track" || this.flag !== "green";
    // aún rueda con rueda y con la curva siguiente encima: sigue allí, cada uno por su lado (sin frenada tardía)
    const nI = (d.cv + 1) % this.track.curvas.length, nx = this.track.curvas[nI];
    if (!cut && past(c) && past(a) && Math.abs(rel) < 7 && nI !== d.cv && fw(cv.salida, nx.frena) < DUEL_LINK) {
      d.cv = nI; d.late = 0; d.kC = d.kA = 1; d.uC = d.uA = 0; d.curvas++;
      mv.outside = mv.side !== nx.interior;
      mv.cover = false;
      return false;
    }
    // (el que ataca se queda atrás: intento abortado)
    const lost = u(c) <= Lx + 6 * DUEL_EXIT && rel < -DUEL_LOST;
    if (!cut && !lost && age <= DUEL_MAX_T && !(past(c) && past(a) && Math.abs(rel) >= 7)) return false;
    const pase = !cut && rel > 0;
    if (pase) {
      c.passLog = { a: a.id, until: this.t + 10, outside: mv.outside };
      a.passedBy = { id: c.id, t: this.t };
      c.stuck = undefined;
      this.stats.dueloPase++;
    }
    a.duelDe = undefined;
    this.sondear("fin", c, a, { pase, duelo: true, duracion: age, motivo: cut ? (this.flag !== "green" ? "bandera" : "fuera") : lost ? "atrás" : age > DUEL_MAX_T ? "tiempo" : "salida", solape: d.ov, solapeFrena: d.ovF, tardia: d.late, kC: d.kC, kA: d.kA, cambios: d.cambios, curvas: d.curvas, fuera: mv.outside, cubre: mv.cover });
    return true;
  }

  /** Dos coches en un duelo, uno al lado del otro: no se empujan hacia atrás (ver `interactions()`). */
  private alongside(b: Car, a: Car): boolean {
    if (this.duelRival(b) !== a && this.duelRival(a) !== b) return false;
    return Math.abs((b.lat ?? 0) - (a.lat ?? 0)) >= CAR_W + 0.3;
  }

  /** Permiso para pasar: el de delante cede (pierde algo de tiempo) y el otro pasa por velocidad. */
  private grantPass(c: Car, a: Car, lossA: number) {
    if (c.grant === a.id && this.t < c.grantUntil) return;
    c.grant = a.id;
    c.grantUntil = this.t + 8;
    // si ya venía perdiendo tiempo (le acaban de pasar otros), no se le suma más: si no, al que pasa un grupo
    // entero se le iba medio circuito
    a.delay = Math.max(a.delay, lossA);
  }

  /**
   * Habrá toque (fase 4): el que ataca se tira y el que se mete en el sitio del otro va hacia él. Cierra tarde la puerta
   * el que defiende si la estaba cerrando y es más agresivo (más aún en duro); si no, es el que ataca.
   */
  private startTouch(c: Car, a: Car) {
    this.stats.touchStart++;
    this.startManeuver(c, a, false);
    const pushC = c.d.agresividad + (this.hard(c, a) ? 25 : 0), pushA = a.d.agresividad + (this.hard(a, c) ? 25 : 0);
    c.maneuver!.touch = { byDef: c.maneuver!.cover && pushA > pushC };
    c.maneuver!.t0 = this.t;
    // el de delante frena un pelo antes de la cuenta (o el otro tarde): lo justo para que el que ataca le alcance
    const L = this.L;
    let gap = (((a.s - c.s) % L) + L) % L;
    if (gap > L / 2) gap = 0;
    if (gap > 12) return;
    a.delay = Math.max(a.delay, Math.max(0, gap - CAR_LEN * 0.5) / Math.max(20, a.v));
  }

  /** Gravedad (0 a 1) de un toque entre c y a según lo deprisa que se juntan. */
  private touchSeverity(c: Car, a: Car): number {
    return clamp(TOUCH_KL * Math.abs((c.latV ?? 0) - (a.latV ?? 0)) + TOUCH_KS * Math.abs(c.v - a.v), 0, 1);
  }

  /** Pide parada con un compuesto adecuado (en seco, mejor otro para cumplir los dos). */
  private requestDamagePit(c: Car) {
    const w = this.avgWater();
    const dry = (["M", "H", "S"] as Compound[]).sort((x, y) => Number(x === c.tyres?.c) - Number(y === c.tyres?.c));
    const comps: Compound[] = w > WET.iw ? ["W", "I"] : w > WET.si ? ["I", "W"] : dry;
    c.pitRequest = c.pitRequest ?? comps.map((k) => this.bestSetFor(c, k)).find(Boolean)?.id ?? null;
  }

  /** Aplica un pinchazo lento y pide parada (salvo en la última vuelta, donde conviene cruzar la meta cojeando). */
  private applySlowPuncture(c: Car): boolean {
    if (c.slowPuncture || c.tyres?.punctured) return false;
    c.slowPuncture = true;
    if (this.lapsDone(c) + 1 < this.laps) this.requestDamagePit(c);
    return true;
  }

  /** Bandera negra y naranja por alerón muy dañado: obliga a cambiar el morro en 3 vueltas o descalifica; puede soltar restos. */
  private meatballCheck(c: Car, lap: number) {
    if (!isRaceKind(this.kind) || c.loc !== "track" || c.wing < MEATBALL_WING) return;
    if (c.meatball) {
      if (lap >= c.meatball.dueLap) {
        c.meatball = undefined;
        this.log({ kind: "control", carId: c.id, text: `⛔ ${c.d.abrev} descalificado: ha ignorado la bandera negra y naranja`, important: true, pause: c.player, code: "descalificado" });
        this.retire(c, "descalificado (bandera negra y naranja)", 0, "garage");
        return;
      }
      if (this.rng.chance(WING_DETACH_P)) {
        c.wing = Math.min(0.05, c.wing + 0.015);
        this.incident(c, `alerón desprendido de ${c.d.abrev} en la pista`, 0.25, "debris");
      }
      return;
    }
    if (lap + 1 >= this.laps) return; // en la última vuelta no tiene sentido obligar a parar
    const p = c.wing >= 0.032 ? MEATBALL_P_SEV : MEATBALL_P;
    if (!this.rng.chance(p)) return;
    const dueLap = Math.min(this.laps, lap + MEATBALL_LAPS);
    c.meatball = { dueLap };
    this.log({ kind: "control", carId: c.id, text: `🟠 Bandera negra y naranja para ${c.d.abrev}: alerón peligroso, debe cambiar el morro antes de la vuelta ${dueLap}`, important: true, pause: c.player, code: "negraNaranja", n: dueLap });
    if (!c.player || this.autoPlayers) this.requestDamagePit(c);
  }

  /** Carambola en la vuelta 1: un toque puede arrastrar a un tercer coche que vaya pegado (a lo largo y a lo ancho). */
  private carambolaLap1(c: Car, a: Car) {
    if (!isRaceKind(this.kind) || this.lapsDone(c) !== 0 || this.flag !== "green") return;
    const L = this.L;
    let victim: Car | null = null, bestD = Infinity;
    for (const x of this.onTrack) {
      if (x === c || x === a || x.loc !== "track") continue;
      for (const ref of [c, a]) {
        let ds = (((x.s - ref.s) % L) + L) % L;
        if (ds > L / 2) ds -= L;
        if (ds < -CARAMBOLA_BACK || ds > CARAMBOLA_AHEAD) continue;
        const dlat = Math.abs((x.lat ?? 0) - (ref.lat ?? 0));
        if (dlat >= CARAMBOLA_LAT) continue;
        const d = Math.hypot(ds, dlat);
        if (d < bestD) { bestD = d; victim = x; }
      }
    }
    if (!victim || !this.rng.chance(CARAMBOLA_P)) return;
    const r3 = this.rng.next();
    let desc: string;
    if (r3 < 0.45) {
      victim.wing += this.rng.range(0.01, 0.03);
      victim.delay += this.rng.range(1.5, 4);
      victim.fx = { k: "off", t: this.t, loss: victim.delay };
      desc = "alerón delantero dañado";
      if (victim.player) this.log({ kind: "radio", carId: victim.id, text: `📻 Ingeniero: ${victim.d.abrev}, nos ha alcanzado la carambola: alerón dañado (~${this.wingLoss(victim).toFixed(1)} s/vuelta).`, important: true, code: "alerón" });
    } else if (r3 < 0.7) {
      this.applySlowPuncture(victim);
      victim.delay += this.rng.range(1, 3);
      desc = "pinchazo lento";
      if (victim.player) this.log({ kind: "radio", carId: victim.id, text: `📻 Ingeniero: ${victim.d.abrev}, pinchazo lento en la carambola de la salida. Ven a boxes.`, important: true, code: "pinchazo" });
    } else if (r3 < 0.9) {
      victim.delay += this.rng.range(2, 5);
      victim.fx = { k: "off", t: this.t, loss: victim.delay };
      const fl = this.rng.chance(0.5);
      if (fl) this.damageFloor(victim, this.rng.range(0.003, 0.01), "en la carambola");
      desc = fl ? "se va largo y daña el fondo" : "se va largo para esquivarlo";
    } else {
      victim.fx = { k: "crash", t: this.t };
      desc = "accidente y abandono";
      this.retire(victim, "arrastrado en la carambola de la vuelta 1", 0.75, "crash", c.id);
    }
    this.log({ kind: "incident", text: `💥 Carambola en la vuelta 1: ${victim.d.abrev} se ve arrastrado por el toque ${c.d.abrev}–${a.d.abrev} (${desc})`, carId: victim.id, other: c.id, important: true, pause: victim.player || c.player || a.player, code: "carambola" });
  }

  private contact(c: Car, a: Car, sev = TOUCH_MEAN, byDef = false) {
    this.stats.contacts++;
    this.stats.touchSev += sev;
    // lo fuerte que ha sido mueve la tirada hacia las consecuencias peores o más leves (de media, igual que antes)
    const r = clamp(this.rng.next() + TOUCH_SHIFT * (sev - TOUCH_MEAN), 0, 0.999);
    // los comisarios lo miran y deciden en un par de vueltas (lo grave que fue: alerón, pinchazo, se van largos, accidente)
    this.probes.push({ at: this.t + this.rng.range(60, 200), c: c.id, a: a.id, sev: r < 0.4 ? 0.3 : r < 0.62 ? 0.6 : r < 0.93 ? 0.3 : 0.9, lap1: this.lapsDone(c) === 0, byDef });
    this.log({ kind: "control", carId: c.id, text: `🔍 Los comisarios investigan el toque entre ${c.d.abrev} y ${a.d.abrev}`, important: c.player || a.player });
    if (r < 0.4) {
      c.wing += this.rng.range(0.01, 0.035);
      c.delay += this.rng.range(0.5, 2);
      const defRoll = this.rng.next();
      const defFloor = defRoll < DEF_FLOOR_P;
      const defPunc = !defFloor && defRoll < DEF_FLOOR_P + DEF_PUNC_P && this.applySlowPuncture(a);
      const defTxt = defFloor ? ` y ${a.d.abrev} daña el fondo` : defPunc ? ` y ${a.d.abrev} sufre un pinchazo lento` : "";
      this.log({ kind: "incident", text: `💢 Toque entre ${c.d.abrev} y ${a.d.abrev}: ${c.d.abrev} daña el alerón delantero${defTxt}${byDef ? ` (${a.d.abrev} le cierra la puerta)` : ""}`, carId: c.id, important: c.player || a.player, pause: c.player || a.player, code: "toque", other: a.id, cierra: byDef ? a.id : undefined });
      if (c.player) this.log({ kind: "radio", carId: c.id, text: `📻 Ingeniero: ${c.d.abrev}, alerón dañado: perdemos ~${this.wingLoss(c).toFixed(1)} s por vuelta. Cambiar el morro suma ${NOSE_TIME} s a la parada.`, important: true, code: "alerón" });
      if (defFloor) this.damageFloor(a, this.rng.range(0.003, 0.01), "en el toque");
      else if (defPunc && a.player) this.log({ kind: "radio", carId: a.id, text: `📻 Ingeniero: ${a.d.abrev}, el toque nos ha dejado un pinchazo lento. Ven a boxes.`, important: true, code: "pinchazo" });
      if (this.rng.chance(0.3)) this.incident(c, `restos del alerón de ${c.d.abrev} en la pista`, 0.2, "debris");
      // a veces el golpe ha tocado algo más (suspensión, radiador): llega a boxes y se retira
      if (this.rng.chance(0.18)) this.retire(c, "daños tras el toque", 0, "garage");
    } else if (r < 0.62) {
      const victim = this.rng.chance(0.5) ? a : c;
      this.applySlowPuncture(victim);
      this.log({ kind: "incident", text: `💥 Toque ${c.d.abrev}–${a.d.abrev}: pinchazo para ${victim.d.abrev}${byDef ? ` (${a.d.abrev} cierra la puerta)` : ""}`, carId: victim.id, important: true, pause: victim.player, code: "toque", other: victim === c ? a.id : c.id, cierra: byDef ? a.id : undefined });
    } else if (r < 0.93) {
      c.delay += this.rng.range(2, 5);
      a.delay += this.rng.range(2, 5);
      c.fx = { k: "off", t: this.t, loss: c.delay }; a.fx = { k: "off", t: this.t, loss: a.delay };
      for (const x of [c, a]) if (this.rng.chance(0.35)) this.damageFloor(x, this.rng.range(0.003, 0.012), "en el toque");
      this.log({ kind: "incident", text: `💢 ${c.d.abrev} y ${a.d.abrev} se tocan y se van largos${byDef ? ` (${a.d.abrev} le cierra la puerta)` : ""}`, carId: c.id, important: c.player || a.player, code: "toque", other: a.id, cierra: byDef ? a.id : undefined });
    } else {
      const victim = this.rng.chance(0.5) ? a : c;
      victim.fx = { k: "crash", t: this.t };
      this.retire(victim, `accidente con ${victim === a ? c.d.abrev : a.d.abrev}`, 0.8, "crash", victim === a ? c.id : a.id);
    }
    this.carambolaLap1(c, a);
  }

  /**
   * Posición lateral (plan lateral, fase 1; ver docs/PLAN-LATERAL.md). Cada coche va por la trazada y, si se le echa
   * encima el de delante (a menos de LAT_CLOSE m), se aparta a un lado para no meterse en él: el de delante cede un poco
   * hacia el otro. Se acerca a lo que quiere poco a poco (LAT_TAU s). Sin azar y sin tocar nada más: los resultados son
   * los mismos que sin esto.
   */
  private lateral(dt: number) {
    const L = this.L, tr = this.track;
    // los coches en pista, ya ordenados por interactions() (los de detrás de la línea en la parrilla, aparte)
    const on = this.onTrack;
    const onPos = this._onPos;
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      c.latWant = 0;
      c.inMv = false;
      c.passedIn = false;
    }
    const n = on.length;
    const isRace = this._isRace;
    // el que sigue de cerca se abre en las curvas rápidas para respirar aire limpio
    for (let i = 0; i < n; i++) {
      const c = on[i];
      if (c.aheadId >= 0) c.latWant = this.breatheWant(c);
    }
    // adelantamientos en marcha: cada uno a su lado, deprisa
    for (let i = 0; i < n; i++) {
      const c = on[i];
      const mv = c.maneuver;
      if (!mv) continue;
      const a = this.carById(mv.a);
      const posC = onPos[i];
      const posA = ((a.s % L) + L) % L;
      let rel = posC - posA;
      if (rel > L / 2) rel -= L; else if (rel < -L / 2) rel += L;
      const age = this.t - mv.t0;
      if (mv.touch) {
        // el que se mete va a por el sitio del otro hasta que se tocan (o se acaba el tiempo, o cambia la bandera)
        const byDef = mv.touch.byDef, mover = byDef ? a : c, other = byDef ? c : a;
        const dlTouch = Math.abs((c.lat ?? 0) - (a.lat ?? 0));
        const touching = Math.abs(rel) < CAR_LEN && dlTouch < CAR_W;
        if (a.loc !== "track") { c.maneuver = undefined; continue; }
        if (touching || age > TOUCH_T || this.flag !== "green") {
          c.maneuver = undefined;
          if (touching) {
            this.stats.touchGeo++;
            this.contact(c, a, this.touchSeverity(c, a), byDef);
          } else if (age > TOUCH_T && this.flag === "green" && Math.abs(rel) < CAR_LEN * 2.0 && dlTouch < CAR_W * 2.2) {
            this.contact(c, a, TOUCH_MEAN, byDef);
          }
          continue;
        }
        c.latWant = mv.side * MV_SIDE; a.latWant = -mv.side * (mv.cover ? MV_COVER : MV_YIELD);
        mover.latWant = other.latOff ?? 0;
        c.latQuick = a.latQuick = true;
        c.inMv = a.inMv = true;
        continue;
      }
      if (mv.duel && this.duelStep(c, a, rel, age)) { c.maneuver = undefined; continue; }
      const done = !mv.duel && (a.loc !== "track" || this.flag !== "green" || age > MV_MAX_T || (mv.pass ? rel > MV_CLEAR : age > MV_FAIL_T && rel < -MV_CLEAR));
      if (done) { this.sondear("fin", c, a, { pase: mv.pass, azul: mv.blue, duracion: age, motivo: a.loc !== "track" ? "fuera" : this.flag !== "green" ? "bandera" : age > MV_MAX_T ? "tiempo" : mv.pass ? "despejado" : "detrás" }); c.maneuver = undefined; continue; }
      // el intento que no sale: se mete, no le da y vuelve detrás
      const back = !mv.pass && age > MV_FAIL_T;
      const hc = this.hard(c, a), ha = this.hard(a, c);
      c.latWant = back ? 0 : mv.side * (mv.blue ? BLUE_ON : hc ? MV_SIDE_HARD : MV_SIDE);
      // (en duro, el que tapa el interior espera a cerrarlo hasta tener al otro encima, y lo cierra más)
      const coverNow = mv.cover && (!ha || age > COVER_LATE);
      a.latWant = back ? 0 : -mv.side * (mv.blue ? BLUE_OFF : coverNow ? (ha ? MV_COVER_HARD : MV_COVER) : mv.cover ? 0 : ha ? MV_YIELD_HARD : MV_YIELD);
      // se mueve otra vez en la frenada, hacia donde va el otro: el que ataca levanta y lo investigan
      if (mv.weave && age > MOVE2_AT && !back) {
        a.latWant = mv.side * MOVE2_TO;
        if (!mv.weaved) {
          mv.weaved = true;
          c.delay += MOVE2_LIFT;
          this.stats.move2 = (this.stats.move2 ?? 0) + 1;
          this.log({ kind: "control", carId: a.id, other: c.id, text: `🚫 ${a.d.abrev} se mueve en la frenada delante de ${c.d.abrev}: lo investigan`, important: a.player || c.player, code: "frenada" });
          this.probes.push({ at: this.t + 60 + 140 * (this.moveRoll(0, true) as number), c: c.id, a: a.id, sev: 0.3, lap1: false, byDef: true, move: true });
        }
      }
      c.latQuick = a.latQuick = true;
      c.inMv = a.inMv = true;
      if (mv.pass) a.passedIn = true;
      // en paralelo y muy juntos: se pueden rozar (sobre todo con alguno en duro)
      const gapLat = Math.abs((c.lat ?? 0) - (a.lat ?? 0));
      // (solo si alguno va en duro: en limpio siempre se deja sitio; y ya colocados, no al empezar la maniobra)
      if ((hc || ha) && !mv.blue && !back && age > SQUEEZE_AFTER && Math.abs(rel) < CAR_LEN && gapLat < SQUEEZE_GAP && this.flag === "green" && this.rng.chance(SQUEEZE_K * (1 - gapLat / SQUEEZE_GAP) * dt)) {
        c.maneuver = undefined;
        this.stats.squeeze++;
        this.contact(c, a, this.touchSeverity(c, a), ha && mv.cover && !hc);
        continue;
      }
      if (Math.abs(rel) < 5.6) {
        this.stats.sideBySide += dt;
        // rueda con rueda un buen rato: se cuenta (tus pilotos o los de cabeza)
        mv.sbs = (mv.sbs ?? 0) + dt;
        if (!mv.said && !mv.blue && mv.sbs > PARALLEL_T && isRace) {
          mv.said = true;
          const pos = this.order().indexOf(a) + 1;
          if (c.player || a.player || pos <= 6) this.log({ kind: "info", text: `↔️ ${c.d.abrev} y ${a.d.abrev}, rueda con rueda por la P${pos}`, carId: c.id, other: a.id, n: pos, code: "paralelo" });
        }
      }
    }
    // salida: hasta la primera frenada cada uno sigue por su lado de la parrilla
    if (isRace) for (let i = 0; i < n; i++) {
      const c = on[i];
      if (c.gridSide && this.launching(c, this.launchClear)) c.latWant = c.gridSide * GRID_SIDE;
    }
    // boxes: el que va a parar se pone del lado de boxes antes de la entrada
    const ps = tr.def.boxes.lado === "izquierda" ? -1 : 1;
    // en Yas Marina la salida va en túnel bajo la pista y vuelve a ella por el otro lado
    const ps1 = (tr.def.boxes.ladoSalida ?? tr.def.boxes.lado) === "izquierda" ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const c = on[i];
      if (c.inMv) continue;
      const goingIn = isRace ? !!c.pitRequest && !c.pitHold : c.run?.phase === "in";
      if (!goingIn) continue;
      let d = tr.pit.entry - onPos[i];
      if (d < 0) d += L;
      if (d < PIT_APPROACH) { c.latWant = ps * PIT_SIDE * Math.min(1, (PIT_APPROACH - d) / 120); c.inMv = true; if (d < 160) c.latQuick = true; }
    }
    if (!isRace) for (let i = 0; i < n; i++) {
      const c = on[i];
      if (this.reciensalido(c)) { c.latWant = ps1 * SALE_APARTADO; c.inMv = true; }
    }
    // coche de seguridad: en fila haciendo eses; los que se desdoblan pasan por un lado
    if (this.flag === "sc") for (let i = 0; i < n; i++) {
      const c = on[i];
      if (c.inMv) continue;
      if (c.unlap) { c.latWant = (c.id & 1 ? 1 : -1) * UNLAP_SIDE; c.inMv = true; continue; }
      c.latWant = SC_WEAVE * (this.scWarming(c) ? 1 : 0.45) * Math.sin((2 * Math.PI * this.t) / SC_WEAVE_T + c.id * 1.7);
    }
    // salidas de pista: se va largo por fuera y vuelve
    for (let i = 0; i < n; i++) {
      const c = on[i];
      if (!c.offWide) continue;
      if (this.t > c.offWide.until || c.delay <= 0.05) { c.offWide = undefined; continue; }
      c.latWant = c.offWide.side * OFF_WIDE; c.latQuick = true; c.inMv = true;
    }
    for (let i = 0; i < n; i++) {
      const me = on[i];
      if (me.maneuver?.touch) continue;
      const checkMax = n - 1 < 2 ? n - 1 : 2;
      const posMe = onPos[i];
      for (let k = 1; k <= checkMax; k++) {
        const fi = (i - k + n) % n;
        const front = on[fi];
        if (me === front) continue;
        if (me.inMv && (!me.maneuver || front.id === me.maneuver.a)) continue;
        let gap = onPos[fi] - posMe;
        if (gap < 0) gap += L;
        const dv = me.v > front.v ? me.v - front.v : 0;
        const granted = me.grant === front.id && this.t < me.grantUntil;
        // se aparta antes cuanto más deprisa se le echa encima (ej. intermedios alcanzando slicks en transición)
        const lookDist = (granted ? 20 : LAT_CLOSE) + dv * LAT_LOOK;
        if (gap < lookDist) {
          // hacia el lado contrario al que ya se aparta el de delante; si no se aparta, por donde ya va cada uno (así no
          // cambian de lado a mitad de un adelantamiento) y, si van en la misma línea, según el coche
          const dl = (me.lat ?? 0) - (front.lat ?? 0);
          const sgn = front.latWant! > 0.08 ? -1 : front.latWant! < -0.08 ? 1 : Math.abs(dl) > 0.3 ? Math.sign(dl) : (me.id & 1 ? 1 : -1);
          const side = granted || dv > 6 ? 0.62 : LAT_SIDE;
          const yld = granted || dv > 6 ? 0.38 : LAT_YIELD;
          if (Math.abs(front.latWant!) < 0.08 && !front.inMv) front.latWant = -sgn * yld;
          me.latWant = sgn * (gap < 8 && Math.abs(dl) < 2.2 ? Math.max(side, 0.72) : side);
          // pegados o con gran diferencia de velocidad: se apartan rápido para evitar solapes geométricos
          if (gap < 10 + dv * 0.65 || granted) { me.latQuick = true; if (!front.inMv) front.latQuick = true; }
          break;
        }
      }
    }
    // libres y clasificación: mientras van uno al lado del otro, cada uno sigue por su lado (el que acaba de ser pasado
    // no se cruza por detrás)
    if (!isRace) for (let i = 0; i < n; i++) {
      const me = on[i], posMe = onPos[i];
      const checkMax = n - 1 < 2 ? n - 1 : 2;
      for (let k = 1; k <= checkMax; k++) {
        const fi = (i - k + n) % n;
        const front = on[fi];
        let gap = onPos[fi] - posMe;
        if (gap < 0) gap += L;
        const dl = (me.lat ?? 0) - (front.lat ?? 0);
        if (gap > LADO_A_LADO || Math.abs(dl) < 0.8 || (me.inMv && front.inMv)) continue;
        const sg = Math.sign(dl);
        if (!me.inMv) { me.latWant = sg * Math.max(0.5, sg * me.latWant!); me.latQuick = true; }
        if (!front.inMv) { front.latWant = -sg * Math.max(0.38, -sg * front.latWant!); front.latQuick = true; }
      }
    }
    if (dt !== this._latDt) {
      this._latDt = dt;
      this._latK = 1 - Math.exp(-dt / LAT_TAU);
      this._latKq = 1 - Math.exp(-dt / LAT_TAU_QUICK);
    }
    const k = this._latK, kq = this._latKq;
    const lineArr = tr.line, lineLen = lineArr.length, msOfPt = tr.msOfPoint, wrArr = tr.wr;
    const wReal = tr.wReal, ds = tr.ds;
    // Esquiva de coches accidentados (< 72 s) y trompos con pérdida activa
    const obs = this._obs;
    obs.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const o = cars[i];
      if ((o.loc === "out" && o.fx?.k === "crash" && this.t - o.fx.t < 72) || (o.loc === "track" && o.fx?.k === "spin" && o.delay > 0.3)) {
        obs.push(o);
      }
    }
    if (obs.length > 0) {
      for (let i = 0; i < n; i++) {
        const me = on[i];
        if (me.offWide) continue;
        const posMe = onPos[i];
        const piMe = Math.min(lineLen - 1, Math.floor(posMe / ds));
        const hw = wReal * wrArr[piMe];
        const ahead = Math.max(45, 1.8 * me.v);
        for (let j = 0; j < obs.length; j++) {
          const o = obs[j];
          if (o === me) continue;
          let dS = (((o.s % L) + L) % L) - posMe;
          if (dS > L / 2) dS -= L; else if (dS < -L / 2) dS += L;
          if (dS <= -8 || dS >= ahead) continue;
          const oLat = o.lat ?? 0;
          const passSign = oLat > 0 ? -1 : oLat < 0 ? 1 : (me.id & 1 ? 1 : -1);
          const safeLat = clamp(oLat + passSign * (CAR_W + 1.0), -LAT_MAX * hw, LAT_MAX * hw);
          const wantOff = clamp((safeLat - lineArr[piMe] * this.lineFactorMs(msOfPt[piMe]) * hw) / Math.max(2, hw), -LAT_MAX, LAT_MAX);
          if (Math.abs(wantOff) > Math.abs(me.latWant!) || Math.sign(wantOff) !== Math.sign(oLat || -passSign)) {
            me.latWant = wantOff;
            me.latQuick = true;
            me.inMv = true;
          }
        }
      }
    }
    // Separación mínima de cajas 2D en paralelo (excluyendo toques intencionados y salidas de pista)
    if (n > 1) {
      const checkMax = n - 1 < 3 ? n - 1 : 3;
      const minLatSep = CAR_W + 0.35;
      for (let i = 0; i < n; i++) {
        const a = on[i];
        if (a.offWide) continue;
        const posA = onPos[i];
        const hw = wReal * wrArr[Math.min(lineLen - 1, Math.floor(posA / ds))];
        for (let k = 1; k <= checkMax; k++) {
          const fi = (i - k + n) % n;
          const b = on[fi];
          if (b === a || b.offWide) continue;
          if ((a.maneuver?.touch && a.maneuver.a === b.id) || (b.maneuver?.touch && b.maneuver.a === a.id)) continue;
          let gapS = onPos[fi] - posA;
          if (gapS < 0) gapS += L;
          if (gapS > CAR_LEN + 2.0) continue;
          const dlWant = (b.latWant! - a.latWant!) * hw;
          if (Math.abs(dlWant) >= minLatSep) continue;
          const dlNow = (b.lat ?? 0) - (a.lat ?? 0);
          const sgn = Math.abs(dlNow) > 0.1 ? Math.sign(dlNow) : (b.id > a.id ? 1 : -1);
          const pushOff = ((minLatSep - Math.abs(dlWant)) * 0.5) / Math.max(2, hw);
          a.latWant = clamp(a.latWant! - sgn * pushOff, -LAT_MAX, LAT_MAX);
          b.latWant = clamp(b.latWant! + sgn * pushOff, -LAT_MAX, LAT_MAX);
          a.latQuick = b.latQuick = true;
        }
      }
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const prevOff = c.latOff ?? 0;
      const want = c.latWant!;
      const quick = !!c.latQuick;
      c.latQuick = false;
      if (c.loc !== "track") {
        c.psi = 0;
        c.latOff = prevOff + (want - prevOff) * (quick ? kq : k);
        continue;
      }
      const posC = ((c.s % L) + L) % L;
      const piRaw = Math.floor(posC / ds);
      const pi = piRaw < lineLen ? piRaw : lineLen - 1;
      const hw = wReal * wrArr[pi];
      const errM = (want - prevOff) * hw;
      const vEff = Math.max(c.v, 8);
      const tau = quick ? LAT_TAU_QUICK : LAT_TAU;
      const vLatMax = c.offWide ? LAT_VMAX_OFF : !isRace ? Math.min(4.5, GIRO_LADO * vEff) : quick ? LAT_VMAX_QUICK : LAT_VMAX;
      const aLatMax = c.offWide ? LAT_ACCEL_OFF : quick ? LAT_ACCEL_QUICK : LAT_ACCEL;
      const vBrake = Math.sqrt(2 * 0.7 * aLatMax * Math.abs(errM));
      const vCap = vLatMax < vBrake ? vLatMax : vBrake;
      const vLatWant = clamp(errM / tau, -vCap, vCap);
      const limPsi = Math.min(c.offWide ? PSI_MAX_OFF : !isRace ? Math.min(PSI_MAX, 0.15) : PSI_MAX, Math.asin(Math.min(0.95, vLatMax / vEff)));
      const psiWant = clamp(Math.asin(clamp(vLatWant / vEff, -0.95, 0.95)), -limPsi, limPsi);
      const maxRate = Math.min(quick ? PSI_RATE_QUICK : PSI_RATE, aLatMax / vEff) * dt;
      const psiPrev = c.psi ?? 0;
      const psi = psiPrev + clamp(psiWant - psiPrev, -maxRate, maxRate);
      let off = prevOff + (vEff * Math.sin(psi) * dt) / Math.max(2, hw);
      // libres y clasificación: se aparta girando, no de lado (si no llega a tiempo, el de detrás espera)
      if (!isRace) { const paso = (GIRO_LADO * c.v * dt) / wReal; off = clamp(off, prevOff - paso, prevOff + paso); }
      c.psi = psi;
      c.latOff = off;
      // la trazada de ahora (en mojado, apartada del vértice)
      const ln = lineArr[pi] * this.lineFactorMs(msOfPt[pi]);
      // apartado de la trazada, ya no la sigue del todo
      // (fuera de pista, más allá del borde)
      const lim = c.offWide ? OFF_WIDE : LAT_MAX;
      const absOff = off < 0 ? -off : off;
      const nrm = clamp(ln * (1 - (absOff < 0.3 ? absOff / 0.3 : 1) * 0.65) + off, -lim, lim);
      // velocidad lateral (m/s): de ella sale lo fuerte que es un toque
      const latPrev = c.lat ?? 0;
      c.lat = nrm * hw;
      c.latV = (c.lat - latPrev) / dt;
      // (el que se ha salido ya paga su salida con el tiempo perdido)
      c.offLine = c.offWide ? 0 : Math.abs(nrm - ln);
    }
    // lo que se sale cada uno de la estela del de delante (el mismo que `aheadId`)
    const count = this.flag === "green" && this.t - this.launchT > 20;
    for (let i = 0; i < n; i++) {
      const fi = (i - 1 + n) % n;
      const me = on[i], front = on[fi];
      me.aheadDl = me === front ? 99 : Math.abs((me.lat ?? 0) - (front.lat ?? 0));
      // dos coches metidos uno en otro (a lo largo y a lo ancho): no debería pasar
      if (count && me !== front && me.aheadDl < 1.8) { let g = onPos[fi] - onPos[i]; if (g < 0) g += L; if (g < 4.5) this.stats.overlap += dt; }
    }
  }

  /**
   * Lo que se quiere abrir (fracción de la media anchura, con signo) el que sigue a otro de cerca: en una curva rápida
   * que depende de la carga, hacia el centro de la pista para salirse algo de su estela. Si no, 0.
   */
  breatheWant(c: Car, m?: Minisector): number {
    if (c.followGap >= BREATHE_GAP || this.flag !== "green") return 0;
    const tr = this.track;
    let side: number;
    if (m) {
      // (para scripts/aire.ts: en ese mismo minisector)
      if (m.aero * m.cornerSens < BREATHE_MIN) return 0;
      const ln = tr.line[Math.min(tr.line.length - 1, Math.floor((m.s0 + m.s1) / 2 / tr.ds))];
      side = Math.abs(ln) > 0.05 ? -Math.sign(ln) : 2;
    } else {
      const L = this.L, pos = ((c.s % L) + L) % L;
      side = this.breatheSide()[Math.min(tr.line.length - 1, Math.floor(pos / tr.ds))];
      if (!side) return 0;
    }
    return (side === 2 ? (c.id & 1 ? 1 : -1) : side) * LAT_BREATHE;
  }

  /**
   * Para cada punto de la pista: hacia dónde se abre el que sigue a otro al llegar ahí (la curva rápida BREATHE_AHEAD m
   * por delante): 0 no se abre, ±1 hacia ese lado (el centro, contrario a la trazada), 2 la trazada va por el centro
   * (cada uno a un lado). Se calcula una vez por circuito.
   */
  private breatheMap?: Int8Array;
  private breatheSide(): Int8Array {
    if (this.breatheMap) return this.breatheMap;
    const tr = this.track, n = tr.line.length, out = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      const j = (i + Math.round(BREATHE_AHEAD / tr.ds)) % n;
      const mm = tr.ms[tr.msOfPoint[Math.min(tr.msOfPoint.length - 1, j)]];
      if (mm.aero * mm.cornerSens < BREATHE_MIN) continue;
      out[i] = Math.abs(tr.line[j]) > 0.05 ? -Math.sign(tr.line[j]) : 2;
    }
    return (this.breatheMap = out);
  }


  /**
   * Casilla de salida a lo ancho (fase 4): la parrilla va en dos filas, la pole del lado del interior de la primera
   * curva. El coche sale ya en su lado y lo mantiene hasta la primera frenada.
   */
  private gridSlot(c: Car, i: number) {
    const pole = this.track.inside[0] || 1;
    c.gridSide = (i % 2 === 0 ? 1 : -1) * pole;
    c.latOff = c.latWant = c.gridSide * GRID_SIDE;
    c.psi = 0;
  }

  /**
   * Cuánto de la trazada de seco vale ahora en el punto s (1 en seco; con la pista empapada, 1 − WET_LINE_SHIFT: la
   * trazada se aparta del vértice). Lo usa también el 3D.
   */
  lineFactor(s: number): number {
    return this.lineFactorMs(this.msIndexAt(s));
  }
  private lineFactorMs(ms: number): number {
    const w = this.water[ms] ?? 0;
    if (w <= WET_LINE_W0) return 1;
    return 1 - WET_LINE_SHIFT * Math.min(1, (w - WET_LINE_W0) / (WET_LINE_W1 - WET_LINE_W0));
  }

  /** Escapatoria (m) por fuera de la curva donde está el coche. */
  private runoffAt(c: Car): number {
    const tr = this.track, L = this.L, pos = ((c.s % L) + L) % L;
    return tr.runoff[Math.min(tr.runoff.length - 1, Math.floor(pos / tr.ds))];
  }
  /** El lado de fuera de la curva donde está el coche (+1 derecha): el contrario al interior. */
  private outsideAt(c: Car): number {
    const tr = this.track, L = this.L, pos = ((c.s % L) + L) % L;
    const ins = tr.inside[Math.min(tr.inside.length - 1, Math.floor(pos / tr.ds))];
    return ins ? -ins : (c.lat ?? 0) >= 0 ? 1 : -1;
  }

  /** Coches en pista ordenados del primero al último en el trazado (lo deja interactions() en cada paso). */
  private onTrack: Car[] = [];
  /** Con el duelo: en cada punto `ds`, la curva cuya decisión se toma ahí (DUEL_DEC m antes de su frenada), o −1. */
  private _cvDec?: Int16Array;
  private get cvDec(): Int16Array {
    if (this._cvDec) return this._cvDec;
    const tr = this.track, n = tr.msOfPoint.length, out = new Int16Array(n).fill(-1);
    tr.curvas.forEach((cv, k) => { out[Math.min(n - 1, Math.floor((((cv.frena - DUEL_DEC) % this.L) + this.L) % this.L / tr.ds))] = k; });
    return (this._cvDec = out);
  }
  /** Con el duelo: en cada punto `ds`, la curva cuya frenada empieza ahí (para reaccionar), o −1. */
  private _cvReact?: Int16Array;
  private get cvReact(): Int16Array {
    if (this._cvReact) return this._cvReact;
    const tr = this.track, n = tr.msOfPoint.length, out = new Int16Array(n).fill(-1);
    tr.curvas.forEach((cv, k) => { out[Math.min(n - 1, Math.floor(cv.frena / tr.ds))] = k; });
    return (this._cvReact = out);
  }

  /** Libres, clasificación y banderas azules: b se queda a `hueco` m de a, acercándose poco a poco (`k`, 1/s) y sin pararse. */
  private retiene(b: Car, a: Car, gapM: number, hueco: number, k: number, dt: number) {
    // (al que va perdiendo tiempo le cunde menos lo que avanza)
    const va = a.v * (a.delay > 0.03 ? 0.4 : 1);
    const sobraBruta = b.v - Math.max(va * 0.7, va + (gapM - hueco) * k);
    if (sobraBruta <= 0) return;
    const minV = this._vStep0.length > b.id ? Math.max(0, this._vStep0[b.id] - PHYS_BRAKE * dt) : 0;
    const sobra = Math.min(sobraBruta, Math.max(0, b.v - minV));
    if (sobra <= 0) return;
    const back = sobra * dt;
    b.v -= sobra;
    b.s -= back;
    // esa distancia se volverá a recorrer: no debe gastar combustible dos veces
    b.fuel += (this.fuelLap(b) * ENGINE_FUEL[b.engine] * PUSH_FUEL[b.push] * back) / this.L;
  }
  /** Con permiso para pasar, pero sin sitio todavía a los lados: espera detrás a que se abra. */
  private sinSitio(b: Car, a: Car, gapM: number, dt: number, otro?: Car) {
    // delante ya van dos en paralelo: de tres en tres no caben
    const d = otro && otro !== b ? (((otro.s - a.s) % this.L) + this.L) % this.L : 99;
    if (gapM < 25 && d < LADO_A_LADO && Math.abs((otro!.lat ?? 0) - (a.lat ?? 0)) > 1.2) return this.retiene(b, a, gapM, 7, 1.5, dt);
    if (gapM < 25 && Math.abs((b.lat ?? 0) - (a.lat ?? 0)) < SITIO) this.retiene(b, a, gapM, CAR_LEN + 0.6, 4, dt);
  }
  /** Libres y clasificación: si b puede pasar a a, los dos lanzados o ninguno de los dos. */
  private puedePasar(b: Car, a: Car): boolean {
    if (this.isFlying(b) !== this.isFlying(a)) return false;
    if (a.slowPuncture || a.tyres?.punctured || a.delay > 0.5) return true;
    // cada uno frente a la velocidad de referencia de su punto: en una frenada el de delante siempre va más despacio
    const ritmo = (c: Car) => c.v / Math.max(15, this.track.vref[Math.min(this.track.vref.length - 1, Math.floor((((c.s % this.L) + this.L) % this.L) / this.track.ds))]);
    if (this.isFlying(b)) return ritmo(b) > ritmo(a) * 1.02;
    if (b.run?.phase === "in" || this.reciensalido(a) || this.reciensalido(b)) return false;
    return a.run?.phase === "in" || ritmo(b) > ritmo(a) * 1.05;
  }
  /** Acaba de salir de boxes: va por ese lado hasta que coge velocidad. */
  private reciensalido(c: Car): boolean {
    return c.run?.phase === "out" && (((c.s - this.track.pit.exit) % this.L) + this.L) % this.L < SALE_LADO;
  }

  /** Orden físico en pista, aire sucio y tapones. */
  private interactions(dt: number) {
    const L = this.L;
    const on = this.onTrack;
    const cars = this.cars;
    if (this._onPos.length < cars.length) this._onPos = new Float64Array(cars.length);
    const onPos = this._onPos;
    on.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.loc === "track" && c.s > -200) {
        onPos[on.length] = ((c.s % L) + L) % L;
        on.push(c);
      }
    }
    const n = on.length;
    for (let i = 1; i < n; i++) {
      const x = on[i], px = onPos[i];
      let j = i - 1;
      while (j >= 0 && onPos[j] < px) {
        on[j + 1] = on[j];
        onPos[j + 1] = onPos[j];
        j--;
      }
      on[j + 1] = x;
      onPos[j + 1] = px;
    }
    const race = this._isRace;
    const vref = this.track.vref;
    const vrefLast = vref.length - 1;
    const ds = this.track.ds;
    for (let i = 0; i < n; i++) on[i].chased = 99;
    let echado = 0; // metros que se acaba de echar atrás al de delante en este paso (carrera)
    for (let i = 0; i < n; i++) {
      const b = on[i];
      const a = n > 1 ? on[(i - 1 + n) % n] : null;
      if (!a || a === b) { b.followGap = 99; b.aheadId = -1; continue; }
      const ai = (i - 1 + n) % n;
      let gapM = onPos[ai] - onPos[i];
      // Si al de delante lo acaban de echar atrás (le han adelantado) y ha caído sobre este, sigue yendo por delante: este
      // también retrocede. Si no, quedaban uno encima del otro y se cambiaban el puesto sin haberse pasado.
      if (gapM < 0 && (i === 0 || -gapM > echado)) gapM += L;
      echado = 0;
      b.followGap = gapM / (b.v > 20 ? b.v : 20);
      b.aheadId = a.id;
      a.chased = b.followGap;
      // salida: la parrilla va en dos filas y hay sitio a los lados; hasta la primera frenada cada uno avanza con su
      // arrancada y los puestos se ganan o se pierden por pura tracción (sin empujar hacia atrás al que se queda)
      if (race && this.flag === "green" && this.t < 14 && this.lapsDone(b) === 0 && b.s - this.track.salida < this.launchClear && a.s - this.track.salida < this.launchClear + 90) continue;
      if (race && this.flag === "green" && this.launchT > 0 && this.t - this.launchT < 14 && b.gridS > 0 && b.s - b.gridS < this.launchClear) continue;
      // coche de seguridad: el doblado que se desdobla pasa a todos hasta llegar a la vuelta del líder
      if (b.unlap && race && (this.flag === "sc" || this.flag === "sc_in")) {
        const lead = this.carById(this.leaderId);
        if (lead.s - b.s >= L - 60) { this.grantPass(b, a, 0); continue; }
        if (b.followGap < 1.2 && !a.unlap) b.unlap = undefined;
      }
      // libres/clasificación: el que no va lanzado se aparta del que sí
      if (!race && b.followGap < 1.2 && this.isFlying(b) && !this.isFlying(a)) {
        if (b.lastImpede !== a.id) {
          b.lastImpede = a.id;
          if (!this.rng.chance(0.1)) { b.delay += this.rng.range(0.02, 0.15); if (gapM < 25) this.grantPass(b, a, 0.15); this.sinSitio(b, a, gapM, dt, on[(i - 2 + n) % n]); onPos[i] = ((b.s % L) + L) % L; continue; }
          b.delay += this.rng.range(0.3, 1.2);
          if (b.player || a.player) this.log({ kind: "incident", text: `🚧 ${a.d.abrev} estorba a ${b.d.abrev} en su vuelta rápida`, carId: b.id, important: b.player, code: "trafico", other: a.id });
        }
        if (gapM < 25) this.grantPass(b, a, 0.15);
        this.sinSitio(b, a, gapM, dt, on[(i - 2 + n) % n]);
        onPos[i] = ((b.s % L) + L) % L;
        continue;
      }
      const minGap = 7;
      if (!race) {
        // (los dos lanzados, o ninguno: pasa el que va claramente más deprisa)
        if (gapM < minGap + 8 && !(b.grant === a.id && this.t < b.grantUntil) && this.puedePasar(b, a)) this.grantPass(b, a, 0.1);
        if (b.grant === a.id && this.t < b.grantUntil) { this.sinSitio(b, a, gapM, dt, on[(i - 2 + n) % n]); onPos[i] = ((b.s % L) + L) % L; }
        else if (gapM < 40) { this.retiene(b, a, gapM, minGap, 1.5, dt); onPos[i] = ((b.s % L) + L) % L; }
        continue;
      }
      // lento de verdad (avería, daños, salida de pista): se compara cada uno con la velocidad de
      // referencia de SU punto, no en bruto (en una frenada el de delante siempre va más despacio)
      let slowAhead = false;
      if (this.flag === "green") {
        if (a.delay > 0.8 || a.slowPuncture || !!a.tyres?.punctured) slowAhead = true;
        else if (this.lapsDone(b) > 0 && !(a.aheadId >= 0 && a.followGap < 0.8)) {
          const ia = Math.floor(onPos[ai] / ds);
          const ib = Math.floor(onPos[i] / ds);
          const vaRef = vref[ia < vrefLast ? ia : vrefLast];
          const vbRef = vref[ib < vrefLast ? ib : vrefLast];
          const relA = a.v / (vaRef > 15 ? vaRef : 15);
          const relB = b.v / (vbRef > 15 ? vbRef : 15);
          if (relA < relB * 0.8) slowAhead = true;
        }
      }
      if (gapM < minGap + 25 && slowAhead) {
        // pasar a uno que sale de boxes o que vuelve con un pinchazo no es un adelantamiento
        const limping = a.slowPuncture || !!a.tyres?.punctured || this.t - (a.pitOutT ?? -99) < 8;
        const fresh = !(b.grant === a.id && this.t < b.grantUntil);
        if (!limping && fresh && this.lapsDone(b) === this.lapsDone(a)) b.passLog = { a: a.id, until: this.t + 10 };
        if (fresh && this.sonda) {
          const ia = Math.floor(onPos[ai] / ds);
          const ib = Math.floor(onPos[i] / ds);
          const vaRef = vref[ia < vrefLast ? ia : vrefLast];
          const vbRef = vref[ib < vrefLast ? ib : vrefLast];
          const relA = a.v / (vaRef > 15 ? vaRef : 15);
          const relB = b.v / (vbRef > 15 ? vbRef : 15);
          this.sondear("lento", b, a, { demora: a.delay, efecto: a.fx?.k, efectoT: a.fx?.t, pinchazo: a.slowPuncture || !!a.tyres?.punctured, deBoxes: this.t - (a.pitOutT ?? -99) < 8, ritmo: relA / relB, cuenta: !limping && this.lapsDone(b) === this.lapsDone(a) });
        }
        this.grantPass(b, a, 0);
        continue;
      }
      // bandera azul: espera detrás a que el doblado se aparte; si no hay sitio, al final pasa igual
      const mv = b.maneuver;
      if (mv?.blue && mv.a === a.id && this.t - mv.t0 < BLUE_ESPERA && gapM >= 0 && gapM < CAR_LEN + 2 && Math.abs((b.lat ?? 0) - (a.lat ?? 0)) < CAR_W) {
        this.retiene(b, a, gapM, CAR_LEN + 0.6, 4, dt);
        onPos[i] = ((b.s % L) + L) % L;
      }
      // retención anticipada suave en carrera antes de llegar al tope de seguridad (evita efecto acordeón)
      if (gapM < minGap + 14 && !(b.grant === a.id && this.t < b.grantUntil) && !(b.maneuver?.touch && b.maneuver.a === a.id) && !this.alongside(b, a)) {
        const prevS = b.s;
        this.retiene(b, a, gapM, minGap, 3.0, dt);
        const backR = prevS - b.s;
        if (backR > 0) {
          onPos[i] = ((b.s % L) + L) % L;
          gapM += backR;
          echado += backR;
        }
      }
      // (un toque en marcha: le deja llegar hasta tocarle)
      if (gapM < minGap && !(b.grant === a.id && this.t < b.grantUntil) && !(b.maneuver?.touch && b.maneuver.a === a.id && gapM > 0.5) && !this.alongside(b, a)) {
        const back = minGap - gapM;
        b.s -= back;
        echado += back;
        const minV = this._vStep0.length > b.id ? Math.max(0, this._vStep0[b.id] - PHYS_BRAKE * dt) : 0;
        if (a.v < b.v && b.v > minV) b.v = Math.max(a.v, minV);
        onPos[i] = ((b.s % L) + L) % L;
        // esa distancia se volverá a recorrer: no debe gastar combustible dos veces
        b.fuel += (this._carFuelLap[b.id] * ENGINE_FUEL[b.engine] * PUSH_FUEL[b.push] * back) / L;
        b.followGap = minGap / (b.v > 20 ? b.v : 20);
      }
    }
    // (y con los que van un puesto o dos más allá, si otro se ha metido en medio al pasar)
    if (!race) for (let i = 0; i < n; i++) for (let k = 2; k <= Math.min(3, n - 1); k++) {
      const b = on[i], a = on[(i - k + n) % n], gapM = (((a.s - b.s) % L) + L) % L;
      this.sinSitio(b, a, gapM, dt);
      onPos[i] = ((b.s % L) + L) % L;
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.grant >= 0 && this.t > c.grantUntil) c.grant = -1;
    }
    // anuncia los adelantamientos que ya se han completado
    for (let i = 0; i < n; i++) {
      const c = on[i];
      if (!c.passLog) continue;
      const a = this.carById(c.passLog.a);
      const posA = ((a.s % L) + L) % L;
      let ahead = onPos[i] - posA;
      if (ahead < 0) ahead += L;
      if (a.loc === "track" && ahead > 0 && ahead < 150) {
        this.passCount++;
        if (this.leaderLap < 1) this.passLap1++;
        this.duel(c, a).passes++;
        const pos = this.order().indexOf(c) + 1;
        const how = c.passLog.outside === undefined ? "" : c.passLog.outside ? " por fuera" : " por dentro";
        if (c.passLog.outside !== undefined) { if (c.passLog.outside) this.stats.passOut++; else this.stats.passIn++; }
        const lado = c.passLog.outside === undefined ? undefined : c.passLog.outside ? "fuera" as const : "dentro" as const;
        if (c.player || a.player || pos <= 3) this.log({ kind: "info", text: `⚔️ ${c.d.abrev} adelanta a ${a.d.abrev}${how} por la P${pos}`, carId: c.id, code: "adelanta", other: a.id, n: pos, lado });
        this.sondear("confirma", c, a, { puesto: pos, lado, delante: ahead });
        c.conf = clamp((c.conf ?? 0) + 0.12, -1, 1);
        a.conf = clamp((a.conf ?? 0) - 0.05, -1, 1);
        c.passLog = undefined;
      } else if (this.t > c.passLog.until) c.passLog = undefined;
    }
  }

  /**
   * Tus pilotos en plena pelea: como la IA, a menos de 0,7 s del de delante (o con uno a 0,7 s detrás) suben el
   * motor a Potencia y el ritmo a Atacar, si lo tenías en Normal y sobra combustible. Al acabar la pelea vuelve lo que
   * tenías, salvo que lo hayas cambiado tú mientras tanto. La batería ya la lleva el equipo en automático.
   */
  private playerFight(c: Car) {
    const b = c.fightBoost;
    const ahead = c.aheadId >= 0 ? this.carById(c.aheadId) : null;
    const sameLap = !!ahead && ahead.loc === "track" && this.lapsDone(ahead) === this.lapsDone(c);
    const gapA = sameLap ? c.followGap : 99, gapB = c.chased ?? 99;
    // gasolina que sobra al ritmo normal, en vueltas (como la casilla «Gasolina»): entra si sobran 0,3 y no sale
    // hasta que sobre menos de 0,1, para que no se encienda y se apague dentro de la misma vuelta
    const spare = c.fuel / this.fuelLap(c) - Math.max(0, this.laps - c.s / this.L);
    const fuelOk = spare > (b ? 0.1 : 0.3);
    const ok = this.autoFight && this.flag === "green" && c.loc === "track" && !c.fault && !c.pitRequest && fuelOk && !c.tyres?.punctured;
    // con histéresis: entra a 0,7 s y no sale hasta 1,1 s
    const fight = ok && (b ? gapA < 1.1 || gapB < 1.1 : gapA < 0.7 || gapB < 0.7);
    if (fight && !b) {
      if (c.engine === 0 || c.push <= 1 || (c.engine !== 1 && c.push !== 2)) return; // lo tenías en otra cosa a propósito: no se toca
      const boost = { engine: c.engine, push: c.push, setEngine: c.engine === 1 ? 2 : c.engine, setPush: c.push === 2 && gapA < 0.7 ? 3 : c.push };
      c.engine = boost.setEngine; c.push = boost.setPush;
      c.fightBoost = boost;
    } else if (!fight && b) {
      // solo se devuelve lo que no hayas tocado durante la pelea
      if (c.engine === b.setEngine) c.engine = b.engine;
      if (c.push === b.setPush) c.push = b.push;
      c.fightBoost = undefined;
    }
  }

  private isFlying(c: Car) { return c.run?.phase === "push" || c.run?.phase === "long"; }

  // ------------------------------------------------------------- boxes
  /**
   * Con la moral baja, alguno retrasa una vuelta la parada que le pide el muro, pero solo si cree que las gomas
   * aguantan (secas, con pista seca, sin pinchazo ni daños y con menos de la mitad gastada). La siguiente, entra.
   */
  private refusesStop(c: Car): boolean {
    if (!c.player || this.autoPlayers || c.pitHold || !c.tyres || c.tyres.punctured || c.wing > 0) return false;
    const fresh = DRY.includes(c.tyres.c) && this.avgWater() < 0.1 && setWear(c.tyres) < 0.5;
    if (!fresh) return false;
    const no = this.disobeys(c);
    this.orders.push({ carId: c.id, kind: "box", obeyed: !no });
    return no;
  }

  /**
   * Espera en el cajón (s) si c llega a él en el instante `arrive` (s de sesión; por defecto, si entra en la próxima
   * entrada del pit-lane): lo que le quede al compañero de servicio, si aún lo ocupa. Si el compañero aún no ha entrado
   * pero ha pedido parar y llegará antes, se cuenta con su parada normal. La usan la parada y el muro (`pitLoss()` y la
   * IA): el mismo cálculo. Sin azar.
   */
  boxWait(c: Car, arrive?: number): number {
    if (!isRaceKind(this.kind)) return 0;
    const tr = this.track, L = this.L, inT = this.tiempoCajon(c);
    const paceK = this.lapRefRace / Math.max(1, tr.refLap || this.lapRefRace);
    const toEntry = (x: Car) => {
      let d = (((tr.pit.entry - x.s) % L) + L) % L;
      if (d <= 0) return 0;
      const n = tr.vref.length;
      if (!n) return d / Math.max(30, x.v || 30);
      let pos = ((x.s % L) + L) % L, t = 0;
      while (d > 0) {
        const pi = Math.min(n - 1, Math.floor(pos / tr.ds));
        const step = Math.min(d, tr.ds);
        t += step / Math.max(30, tr.vref[pi]);
        pos = (pos + step) % L;
        d -= step;
      }
      return t * paceK;
    };
    const mine = arrive ?? this.t + toEntry(c) + inT;
    let free = -Infinity;
    for (const o of this.cars) {
      if (o === c || o.team !== c.team) continue;
      if (o.loc === "pit" && o.pit?.svcEnd !== undefined && o.pit.serve !== "dt") free = Math.max(free, o.pit.svcEnd);
      else if (arrive === undefined && o.loc === "track" && o.pitRequest && toEntry(o) < toEntry(c)) free = Math.max(free, this.t + toEntry(o) + inT + Math.max(1.9, o.team.boxes));
    }
    return Math.max(0, free - mine);
  }

  private modoParada(c: Car, doble: boolean): number {
    if (!c.player || this.autoPlayers) return 1;
    const modo = c.pitMode ?? 1;
    return doble && modo === 1 ? 0 : modo;
  }

  ajusteParada(c: Car): number {
    const doble = this.cars.some(o => o !== c && o.team === c.team && o.loc === "pit" && o.pit?.serve !== "dt");
    return PIT_MODE_T[this.modoParada(c, doble)];
  }

  private enterPit(c: Car, entryS: number) {
    c.pitHold = undefined;
    // un duelo no sigue en el pit-lane (si defendía, lo cierra el que ataca en `duelStep()`)
    if (c.maneuver?.duel) { this.sondear("fin", c, this.carById(c.maneuver.a), { pase: false, duelo: true, motivo: "boxes" }); this.carById(c.maneuver.a).duelDe = undefined; c.maneuver = undefined; }
    const tr = this.track;
    const lapBase = Math.floor(entryS / this.L) * this.L;
    const entryAbs = lapBase + tr.pit.entry;
    const exitAbs = lapBase + this.L + tr.pit.exit;
    const box = this.garageAt(c), lane = tr.pit.laneLength / tr.pit.limit;
    const inT = this.tiempoCajon(c);
    // Art. B1.9.6c.iv: cumplir Drive-Through o Stop-and-Go (10 s) sin tocar neumáticos ni morro ni sumar parada
    if ((c.pitRequest === PIT_DT || c.pitRequest === PIT_SG) && c.servePen) {
      const serve: "dt" | "sg" = c.pitRequest === PIT_DT ? "dt" : "sg";
      const stationary = serve === "sg" ? 10 : 0;
      const wait = serve === "sg" ? this.boxWait(c, this.t + inT) : 0;
      c.pit = { noseChange: false, t: 0, total: lane + wait + stationary, entryS: entryAbs, dist: exitAbs - entryAbs, stationary, setId: "", changed: false, pen: 0, inT, wait, svcEnd: this.t + inT + wait + stationary, mode: 1, box, serve };
      c.servePen = undefined;
      c.pitRequest = null;
      c.pitWhy = undefined;
      c.loc = "pit";
      c.s = entryAbs;
      this.log({ kind: "pit", carId: c.id, text: `⚖️ ${c.d.abrev} entra al pit-lane para cumplir ${serve === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"}`, important: c.player, code: "boxes" });
      return;
    }
    // El jugador elige el modo y la IA usa el normal. Con el compañero parando justo antes, los mecánicos van
    // con prisa y sale mal más a menudo: en esa doble parada tu equipo pasa solo a la segura si la tenías en normal
    const stacked = this.cars.some(o => o !== c && o.team === c.team && o.loc === "pit" && o.pit?.serve !== "dt");
    const mode = this.modoParada(c, stacked);
    let stationary = Math.max(1.9, this.rng.gauss(c.team.boxes + PIT_MODE_T[mode], 0.12));
    if (this.rng.chance(riesgoParada(c.team.boxes, mode, stacked))) stationary += this.rng.range(1.5, 7);
    const noseChange = this.changeNose(c);
    if (noseChange) stationary += NOSE_TIME;
    // la sanción de tiempo se cumple parado, antes de que toquen el coche
    const pen = c.penS ?? 0;
    if (pen > 0) {
      stationary += pen;
      c.penS = 0;
      this.log({ kind: "pit", carId: c.id, text: `⚖️ ${c.d.abrev} cumple ${pen} s de sanción en la parada`, important: c.player });
    }
    const setId = c.pitRequest!;
    // por fases: hasta su cajón, cola si el compañero aún lo ocupa al llegar, servicio y hasta la salida
    const wait = this.boxWait(c, this.t + inT);
    c.pit = { noseChange, t: 0, total: lane + wait + stationary, entryS: entryAbs, dist: exitAbs - entryAbs, stationary, setId, changed: false, pen, inT, wait, releaseWait: 0, svcEnd: this.t + inT + wait + stationary, mode, box };
    if (wait > 0) this.log({ kind: "pit", carId: c.id, text: `⏳ ${c.d.abrev} espera ${wait.toFixed(1)} s a que su compañero deje libre el cajón`, important: c.player, code: "cola", n: wait });
    c.loc = "pit";
    c.s = entryAbs;
    c.psi = 0;
    this.ordenCubrir(c);
    const limite = Math.round(tr.pit.limit * 3.6);
    const kmh = velocidadEntrada(limite, c.d.regularidad, c.push, this.rng.next());
    c.pit.entryKmh = kmh;
    if (kmh > limite) this.penalize(c, 5, `exceso de velocidad en boxes (${kmh.toFixed(1)} km/h, límite ${limite})`, "pitlane");
    const set = c.e.sets.find((s) => s.id === setId)!;
    if (typeof process !== "undefined" && process.env?.DEPURAR) console.log("   PIT", c.d.abrev, c.pitWhy ?? "?");
    c.pitWhy = undefined;
    this.log({ kind: "pit", carId: c.id, text: `🔧 ${c.d.abrev} entra a boxes → ${COMPOUNDS[set.c].name}${set.laps ? ` (usado)` : ""}`, important: c.player, code: "boxes" });
  }

  /** Decisión única al acabar el servicio. Los tiempos absolutos evitan depender de
   * si el rival ya ha avanzado en este paso. Un coche en pista no cruza el cajón. */
  private liberarCajon(c: Car) {
    const p = c.pit!, fin = p.svcEnd!, modo = p.mode ?? 1, pasos: number[] = [];
    for (const o of this.cars) {
      const q = o.pit;
      if (o === c || o.loc !== "pit" || !q || q.svcEnd === undefined || q.inT === undefined) continue;
      if (o.team === c.team && q.serve !== "dt") continue;
      // Todos recorren la fila con el mismo reparto. Si se detiene antes de
      // pasar por aquí, sumar su servicio y su cola. Si se detiene después, restarlos.
      const tramo = p.inT! - q.inT;
      const pasa = q.svcEnd + tramo - (tramo < 0 ? q.stationary + (q.wait ?? 0) + (q.releaseWait ?? 0) : 0);
      pasos.push(pasa - fin);
    }
    const espera = esperaTrafico(pasos, modo);
    if (!espera) return;
    const dado = new Rng(this.pitOutS).next();
    this.pitOutS = ((this.pitOutS >>> 0 || 1) + 0x6d2b79f5) >>> 0;
    if (dado < UNSAFE_P[modo]) {
      c.unsafeReleaseT = this.t;
      if ((this.opt.year ?? 2026) >= 2027) this.imposePitPenalty(c, "sg", "salida insegura del box", "insegura");
      else this.penalize(c, 5, "salida insegura del box", "insegura");
      return;
    }
    p.releaseWait = espera;
    p.total += espera;
    p.svcEnd = fin + espera;
    this.log({ kind: "pit", carId: c.id, text: `⏳ ${c.d.abrev} espera ${espera.toFixed(1)} s por tráfico en el carril rápido`, important: c.player, n: espera });
    // El compañero puede haber reservado ya el cajón. Solo se transmite el solapamiento.
    for (const o of this.cars) {
      const q = o.pit;
      if (o === c || o.team !== c.team || o.loc !== "pit" || !q || q.serve === "dt" || q.svcEnd === undefined || q.changed) continue;
      const comienzo = q.svcEnd - q.stationary;
      if (comienzo < fin - 1e-6 || comienzo >= p.svcEnd) continue;
      const extra = p.svcEnd - comienzo;
      q.wait = (q.wait ?? 0) + extra;
      q.total += extra;
      q.svcEnd += extra;
      this.log({ kind: "pit", carId: o.id, text: `⏳ ${o.d.abrev} espera ${extra.toFixed(1)} s más por el tráfico que retiene a su compañero`, important: o.player, code: "cola", n: extra });
    }
  }

  private pitStep(c: Car, dt: number) {
    const p = c.pit!;
    p.t += dt;
    if (!p.changed && p.releaseWait === 0 && p.inT !== undefined && p.svcEnd !== undefined && !p.serve
      && p.t >= p.inT + (p.wait ?? 0) + p.stationary) this.liberarCajon(c);
    const frac = Math.min(1, p.t / p.total);
    let svcDone = frac > 0.5;
    if (p.inT === undefined) {
      // parada de una partida antigua: a velocidad constante, como entonces
      c.s = p.entryS + p.dist * frac;
      c.v = this.track.pit.limit;
    } else {
      // entrada, cola, servicio y salida (la distancia del pit-lane, repartida como el tiempo a velocidad límite)
      const retencion = p.releaseWait ?? 0, lane = p.total - (p.wait ?? 0) - p.stationary - retencion, box = p.box ?? 0.5;
      const t1 = p.inT, t2 = t1 + (p.wait ?? 0), finServicio = t2 + p.stationary, t3 = finServicio + retencion;
      const g = p.t < t1 ? (box * p.t) / Math.max(1e-6, t1) : p.t < t3 ? box : box + ((1 - box) * Math.min(1, (p.t - t3) / Math.max(1e-6, lane - t1)));
      c.s = p.entryS + p.dist * g;
      c.v = p.t >= t1 && p.t < t3 ? 0 : this.track.pit.limit;
      svcDone = p.t >= finServicio;
    }
    c.fuel -= ((0.2 * this.fuelLap(c)) / this.lapRefRace) * dt;
    if (!p.changed && svcDone) {
      p.changed = true;
      if (p.serve) {
        this.log({ kind: "pit", carId: c.id, text: `⚖️ ${c.d.abrev} cumple ${p.serve === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"} (sin cambio de neumáticos)`, important: c.player });
      } else {
        const set = c.e.sets.find((s) => s.id === p.setId)!;
        this.mount(c, set);
        if (p.noseChange) { c.wing = 0; c.nose = undefined; }
        c.slowPuncture = false;
        c.stops++;
        c.lastPitLap = this.lapsDone(c);
        c.pitRequest = null;
        c.pitAt = undefined;
        // El jugador puede parar fuera del plan (otra vuelta u otro compuesto). El plan se rehace
        // desde aquí para que lo que enseña la tarjeta y lo que aconseja el estratega cuadre con lo
        // que lleva montado. La IA ya actualiza el suyo al decidir la parada.
        if (c.player && !this.autoPlayers && DRY.includes(set.c)) {
          const lap = Math.min(this.laps - 1, Math.round(c.s / this.L));
          const cur = c.plan.stints[c.stops];
          const plannedLap = c.plan.stints[c.stops - 1]?.endLap;
          if (!cur || cur.c !== set.c || plannedLap === undefined || Math.abs(plannedLap - lap) > 1) {
            const past = Array.from({ length: c.stops }, (_, j) => ({ ...(c.plan.stints[j] ?? { c: set.c }), endLap: j === c.stops - 1 ? lap : c.plan.stints[j]?.endLap ?? lap }));
            c.plan = { stints: [...past, ...planStrategy(this, c, c.e.knowledge, lap, set.c, set.laps, null).stints] };
          }
        }
        // `n` es lo que tardan los mecánicos: sin la sanción cumplida ni el cambio de morro (antes una parada con
        // 5 s de sanción salía como «¡problema en la parada!»)
        const pen = p.pen ?? 0;
        const crew = p.stationary - pen - (p.noseChange ? NOSE_TIME : 0);
        const extra = [pen > 0 ? `${pen} s de sanción` : "", p.noseChange ? "cambio de morro" : ""].filter(Boolean).join(" y ");
        if (c.player || crew > 4) this.log({ kind: "pit", carId: c.id, text: `⏱️ Parada de ${c.d.abrev}: ${p.stationary.toFixed(1)} s${extra ? ` (${extra})` : ""}${crew > 4 ? " — ¡problema en la parada!" : ""}`, code: "parada", n: crew });
      }
    }
    const newK = Math.floor(c.s / this.L) * this.N + this.msIndexAt(c.s);
    for (let k = c.msK + 1; k <= newK; k++) {
      c.cross[k] = this.t;
      if (k % this.N === 0 && this.pitLine(c, k)) return;
    }
    c.msK = Math.max(c.msK, newK);
    if (frac >= 1) {
      c.loc = "track";
      c.pit = undefined;
      c.pitOutT = this.t;
      c.v = this.track.pit.limit;
      this.salidaBoxesPos(c, PIT_SIDE);
      if (c.player) this.log({ kind: "pit", carId: c.id, text: `↪️ ${c.d.abrev} sale de boxes P${this.order().indexOf(c) + 1}`, important: true, code: "sale", n: this.order().indexOf(c) + 1 });
    }
  }

  /** Pasa por la meta dentro del pit-lane. Devuelve si ha terminado la carrera. */
  private pitLine(c: Car, k: number): boolean {
    const p = c.pit!;
    const lt = c.cross[k] - c.lapStart;
    c.lapTimes.push(lt);
    c.lapStart = c.cross[k];
    const lap = k / this.N;
    if (lap > this.leaderLap) { this.leaderLap = lap; this.onLeaderLap(lap); }
    if (!this.chequered) return false;
    if (!p.changed && !p.serve) {
      const set = c.e.sets.find((x) => x.id === p.setId);
      if (set) { this.mount(c, set); if (p.noseChange) { c.wing = 0; c.meatball = undefined; c.nose = undefined; } c.slowPuncture = false; c.stops++; c.lastPitLap = this.lapsDone(c); }
      p.changed = true;
    }
    this.finishCar(c, c.cross[k]);
    return true;
  }

  /**
   * Una partida guardada antes de mover la meta (ver origen.ts): cierra la vuelta de los coches que ya habían pasado la
   * de ahora, en el orden y a la hora en que lo hicieron.
   */
  cierraVueltas(cruces: { id: number; k: number; t: number }[]) {
    for (const { id, k, t } of cruces) {
      const c = this.carById(id);
      c.cross[k] = t;
      if (this._isRace && (c.loc === "out" || this.flag === "red")) {
        // con la bandera roja, la vuelta no cuenta para el ritmo (como en `jumpTo()`)
        c.lapTimes.push(c.loc === "out" ? t - c.lapStart : this.lapRefRace * 1.6);
        c.lapStart = t;
      } else if (c.loc === "pit") this.pitLine(c, k);
      else if (c.loc === "track") {
        this.sectorTiming(c, k, 0);
        if (this._isRace) this.raceLine(c, k, k / this.N); else this.sessionLine(c, k);
      }
    }
  }

  // ------------------------------------------------------- utilidades UI
  intervals(): { car: Car; gap: number; interval: number; lapsDown: number }[] {
    const ord = this.order();
    const leader = ord[0];
    if (!isRaceKind(this.kind)) {
      const ref = this.parts.length ? leader.bestByPart[this.part] : leader.best;
      return ord.map((c, i) => {
        const b = this.parts.length ? c.bestByPart[c.eliminated ? c.elimPart! : this.part] : c.best;
        const prev = ord[i - 1];
        const pb = prev ? (this.parts.length ? prev.bestByPart[this.part] : prev.best) : 0;
        return { car: c, gap: b !== undefined && isFinite(b) && ref ? b - ref : NaN, interval: b !== undefined && isFinite(b) && pb ? b - pb : NaN, lapsDown: 0 };
      });
    }
    // tras la bandera a cuadros: vueltas con las que acabará cada uno (quien sigue en pista
    // completa una más) frente a las del ganador
    const finalLaps = (c: Car) => this.lapsDone(c) + (c.loc === "fin" ? 0 : 1);
    return ord.map((c, i) => {
      const lapsDown = leader.loc === "fin" ? Math.max(0, finalLaps(leader) - finalLaps(c)) : Math.floor((leader.s - c.s) / this.L);
      const gap = i === 0 ? 0 : this.gapBetween(leader, c);
      const interval = i === 0 ? 0 : this.gapBetween(ord[i - 1], c);
      return { car: c, gap, interval, lapsDown: c.loc === "fin" && leader.loc !== "fin" ? 0 : lapsDown };
    });
  }

  estLap(c: Car): number {
    if (!c.tyres) return 0;
    let t = 0;
    const saved = { fg: c.followGap, ah: c.aheadId, drs: c.drs, n: c.noise };
    c.followGap = 99; c.aheadId = -1; c.drs = false; c.noise = 0;
    this.estimating = true;
    for (const m of this.track.ms) t += this.msTime(c, m, this.water[m.i]).t;
    this.estimating = false;
    c.followGap = saved.fg; c.aheadId = saved.ah; c.drs = saved.drs; c.noise = saved.n;
    return t;
  }

  letTeammatePass(front: Car) {
    const mate = this.cars.find((o) => o !== front && o.team === front.team);
    if (!mate) return;
    // con la moral baja, alguno se niega (más si va más rápido que el compañero)
    if (front.player && !this.autoPlayers && isRaceKind(this.kind)) {
      const last = (x: Car) => x.lapTimes[x.lapTimes.length - 1] ?? Infinity;
      const no = this.disobeys(front, last(front) < last(mate) - 0.1 ? 1.4 : 1);
      this.orders.push({ carId: front.id, kind: "dejarPasar", mate: mate.id, obeyed: !no });
      if (no) {
        this.log({ kind: "radio", carId: front.id, text: `📻 ${front.d.abrev}: "No, no le dejo pasar. Voy más rápido."`, important: true, code: "desobedece", n: 0, other: mate.id });
        return;
      }
    }
    front.letPass = mate.id;
  }

  /** Azar de las banderas azules: ¿pasa algo con probabilidad p? (con u, el número de 0 a 1 tal cual). */
  /** Tirada con el azar de los dobles movimientos: true con probabilidad p (o el número, con u). */
  private moveRoll(p: number, u?: boolean): number | boolean {
    const x = new Rng(this.moveS).next();
    this.moveS = ((this.moveS >>> 0 || 1) + 0x6d2b79f5) >>> 0;
    return u ? x : x < p;
  }

  private blueRoll(p: number): boolean;
  private blueRoll(p: number, u: true): number;
  private blueRoll(p: number, u?: boolean): boolean | number {
    const x = new Rng(this.blueS).next();
    this.blueS = ((this.blueS >>> 0 || 1) + 0x6d2b79f5) >>> 0;
    return u ? x : x < p;
  }

  /**
   * Sanciones que no se han podido cumplir (el sancionado ha abandonado): pasan a la parrilla de la carrera siguiente,
   * 3 puestos por 5 s y 5 por 10 s o más (como mucho 10). Solo en carrera.
   */
  gridPenaltiesNext(): { carId: number; places: number; why: string }[] {
    if (!isRaceKind(this.kind)) return [];
    const out: { carId: number; places: number; why: string }[] = [];
    for (const c of this.cars) {
      if (c.loc !== "out") continue;
      if (c.servePen) {
        const places = c.servePen.kind === "sg" ? 10 : 5;
        out.push({ carId: c.id, places, why: `${c.servePen.kind === "sg" ? "Stop-and-Go (10 s)" : "Drive-Through"} sin cumplir` });
      } else if ((c.penS ?? 0) > 0) {
        out.push({ carId: c.id, places: Math.min(10, (c.penS ?? 0) >= 10 ? 5 : 3), why: `${c.penS} s de sanción sin cumplir` });
      }
    }
    return out;
  }

  /** Rivalidad de temporada entre dos coches (0 a 1). */
  rivalOf(a: Car, b: Car): number { return this.rivalK[pairKey(a.id, b.id)] ?? 0; }
  private duel(a: Car, b: Car) { return (this.duels[pairKey(a.id, b.id)] ??= { touch: 0, passes: 0 }); }

  /**
   * ¿Se niega a una orden del muro? Solo con moral (temporada) y baja (menos de 50), y según su carácter: los
   * volcánicos mucho más que los tranquilos. Con su propio azar, para no mover el de la sesión.
   */
  private disobeys(c: Car, k = 1): boolean {
    if (this.opt.traidor !== undefined && c.player) {
      const no = this.traRoll() < (c.id === this.opt.traidor ? 0.45 : 0.08);
      if (no) this.sospecha(c).no++;
      return no;
    }
    // con reunión de estrategia, el compromiso con el plan suma o resta (sin moral de temporada, desde la normal)
    const base = c.moral ?? (c.compromiso !== undefined ? 60 : undefined);
    if (base === undefined) return false;
    const m = base + COMPROMISO_MORAL * (c.compromiso ?? 0);
    if (m >= 50) return false;
    const p = 0.75 * k * clamp((50 - m) / 40, 0, 1) * DISOBEY_K[caracterOf(c.d.nombre)];
    const u = new Rng(this.moodS).next();
    this.moodS = ((this.moodS >>> 0 || 1) + 0x6d2b79f5) >>> 0;
    return u < p;
  }

  /**
   * Carrera (no la sprint) terminada en seco sin usar dos compuestos distintos: descalificados.
   * Si ha montado intermedios o de lluvia no hace falta; y no se aplica a una carrera suspendida
   * y no reanudada.
   */
  ruleBreakers(): Set<number> {
    const out = new Set<number>();
    if (this.kind !== "RACE" || this.shortened) return out;
    for (const c of this.cars) if (c.loc === "fin" && (!ruleSatisfied(c) || c.fuel < 0.25)) out.add(c.id);
    return out;
  }

  /** Resultado final de la sesión. */
  results(): ResultRow[] {
    const sh = this.shortened;
    let ord = sh ? [...sh.order.map((id) => this.carById(id)), ...this.cars.filter((c) => !sh.order.includes(c.id))] : this.order();
    const dsq = this.ruleBreakers();
    // los descalificados, al final de la clasificación
    if (dsq.size) ord = [...ord.filter((c) => !dsq.has(c.id)), ...ord.filter((c) => dsq.has(c.id))];
    const finalRace = this.finished && isRaceKind(this.kind);
    const laps = (c: Car) => sh ? sh.lapsByCar?.[c.id] ?? Math.min(sh.laps, this.lapsDone(c)) : this.lapsDone(c);
    // El retirado conserva el instante de su último cruce. El tiempo de llegada incluye las sanciones sumadas en meta.
    const lineTime = (c: Car) => c.loc === "fin" ? c.finishT : c.cross[laps(c) * this.N] ?? Infinity;
    if (finalRace && !sh) {
      const group = (c: Car) => dsq.has(c.id) ? 2 : c.retireReason === "no sale" ? 1 : 0;
      ord.sort((a, b) => group(a) - group(b) || laps(b) - laps(a) || lineTime(a) - lineTime(b));
    }
    const winnerLaps = ord.length ? laps(ord[0]) : 0;
    const minLaps = Math.floor(winnerLaps * 9 / 10);
    const check107 = isQualiKind(this.kind) && (this.opt.year ?? 2026) >= 2027 && !this.q1Wet;
    const q1Best = check107 ? Math.min(...this.cars.map((c) => c.bestByPart[0] ?? Infinity)) : Infinity;
    const unclass107 = new Map<number, string>();
    if (check107 && Number.isFinite(q1Best)) {
      for (const c of ord) {
        if (c.eliminated && c.elimPart === 0) {
          const b = c.bestByPart[0] ?? Infinity;
          if (!Number.isFinite(b)) unclass107.set(c.id, "sin tiempo");
          else if (b > q1Best * 1.07) unclass107.set(c.id, "107 %");
        }
      }
      if (unclass107.size) {
        ord = [...ord.filter((c) => !unclass107.has(c.id)), ...ord.filter((c) => unclass107.has(c.id))];
      }
    }
    return ord.map((c, i) => dsq.has(c.id) ? {
      id: c.id, pos: i + 1, best: c.best, time: c.finishT, laps: this.lapsDone(c), status: "dsq" as const,
      reason: !ruleSatisfied(c) ? "descalificado (dos compuestos)" : "muestra de combustible insuficiente (< 0,25 kg)", stops: c.stops, classified: false,
      grid: this.lapOrder[0]?.includes(c.id) ? this.lapOrder[0].indexOf(c.id) + 1 : undefined,
    } : ({
      id: c.id,
      pos: i + 1,
      best: this.parts.length ? (c.bestByPart[c.eliminated ? c.elimPart! : this.part] ?? Infinity) : c.best,
      time: finalRace && c.loc === "out" && Number.isFinite(lineTime(c)) ? lineTime(c) : c.finishT,
      laps: isRaceKind(this.kind) ? laps(c) : c.sessionLaps,
      classified: finalRace
        ? winnerLaps > 0 && c.retireReason !== "no sale" && laps(c) >= minLaps
        : unclass107.has(c.id) ? false : undefined,
      status: c.loc === "out" ? (c.retireReason === "no sale" ? "dns" : "out") : isRaceKind(this.kind) ? "fin" : "ok",
      reason: unclass107.get(c.id) ?? c.retireReason,
      stops: c.stops,
      part: this.parts.length ? this.parts[c.eliminated ? c.elimPart! : this.part]?.name : undefined,
      grid: isRaceKind(this.kind) && this.lapOrder[0]?.includes(c.id) ? this.lapOrder[0].indexOf(c.id) + 1 : undefined,
      pen: c.penAdded || undefined,
    }));
  }
}

