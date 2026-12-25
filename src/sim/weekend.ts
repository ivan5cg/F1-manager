// Fin de semana: encadena las sesiones según el formato, guarda los juegos de neumáticos de cada
// piloto, lo que sabe cada equipo, la goma en pista y el tiempo de cada día (continuo: la
// clasificación hereda el agua y las nubes de la mañana).
import { Rng, clamp } from "./rng";
import { Track } from "./track";
import { Compound, HiddenTyre, TyreSet, allocation, testAllocation, Q3_SET, setWear, DRY, WET, applyNomination } from "./tyres";
import { Climate, Scenario, WeatherState, createDayWeather, stepWeather, rainAt, pickScenario, evaporation, waterStep } from "./weather";
import { Session, SessionKind, Entrant, TeamDef, DriverDef, ResultRow, isRaceKind, isPracticeKind, LongRun, type ReunionSesion } from "./session";
import type { ReunionState } from "./reunion";
import { hechosDeSesion, type Hecho } from "./cronica";
import { TeamKnowledge, buildKnowledge, planOptions } from "./strategy";
import { SessionSnapshot, snapshotConditions, applySnapshot } from "./snapshot";
import type { RaceSummary } from "./season";
import { PuState, PU_ELEMENTS, type PuElemKey, autoFit, bestSpare, bestSparePool, clonePu, elemQuotaFor, ensurePuElements, fitElem, fitUnit, newPu, newPuElements, puPenalty, syncLegacyFromElements } from "./powerunit";
import { SetupState, SessionSetup, newSetupState, carSetup } from "./setup";
import type { TestProgram } from "./development";

export interface WeekendState {
  round: number;
  circuitId: string;
  sprint: boolean;
  seed: number;
  next: number; // índice de la próxima sesión
  results: Partial<Record<SessionKind, ResultRow[]>>;
  sets: Record<number, TyreSet[]>;
  knowledge: Record<string, TeamKnowledge>;
  hidden: HiddenTyre;
  rubber: number;
  /**
   * Cómo quedó la pista al cerrar la última sesión (bloque 7 de PLAN-REALISMO-EN-PISTA.md): el día, la hora (minutos),
   * el agua por minisector en la trazada y fuera de ella y la goma. La siguiente sesión del mismo día parte de aquí.
   */
  cierre?: { kind: SessionKind; day: number; clock: number; water: number[]; waterOff: number[]; rubber: number };
  days: { scenario: Scenario; seed: number }[];
  anomaly: number;
  scoring?: Partial<Record<SessionKind, number[]>>; // puntos de una carrera acortada (si no, los normales)
  longRuns?: Partial<Record<SessionKind, LongRun[]>>; // tandas largas de cada libre
  summaries?: Partial<Record<SessionKind, RaceSummary>>; // resumen de las carreras ya corridas (para volver a verlas)
  pu?: Record<number, PuState>; // modo «crear equipo»: unidades de potencia de cada piloto
  setup?: SetupState; // reglajes (carga y altura): óptimo oculto, lo que sabe cada equipo y lo que elige el jugador
  year?: number; // temporada (sin ella, 2026)
  /** Moral de cada coche (0 a 100) y rivalidades [coche, coche, intensidad], de la temporada (ver morale.ts). */
  moral?: Record<number, number>;
  rivals?: [number, number, number][];
  /** Rueda de prensa antes de la carrera: las preguntas (se fijan al verlas) y la respuesta elegida en cada una. */
  prensaQs?: { id: string; text: string; answers: { text: string; e: { moral?: Record<string, number>; rival?: { a: string; b: string; k: number }; board?: number } }[] }[];
  prensa?: Record<string, number>;
  /** Lo que recuerda Lobato de la temporada (victorias, rachas de poles y de victorias), para comentarlo. */
  memo?: { wins: Record<string, number>; myCareerWins: Record<string, number>; poles: Record<string, number>; winStreak: Record<string, number> };
  /** Puestos de sanción en la parrilla de la carrera que vienen de la anterior (una sanción sin cumplir). */
  gridPens?: Record<number, { places: number; why: string }>;
  /** Paquete aerodinámico nuevo en tu coche: el programa de libres para probarlo y las vueltas que llevan tus pilotos
   *  probándolo (test) y en el resto de tandas (other). */
  pkgTest?: TestProgram;
  pkgLaps?: { test: number; other: number };
  /** Test de pretemporada (8 h en Barcelona con el tiempo típico de marzo). */
  preseason?: boolean;
  /** Reunión de estrategia antes de la carrera (PLAN-PADDOCK-GP.md, fase 1): plan A y B de tus pilotos y regla de equipo. */
  reunion?: ReunionState;
  /** Crónica (PLAN-PADDOCK-GP.md, fase 2): lo que pasó en cada sesión ya cerrada (ver cronica.ts). */
  hechos?: Partial<Record<SessionKind, Hecho[]>>;
  /** Alerta de calor (> 31 °C, Art. B1.5.10) y uso del chaleco refrigerante por coche (sin valor = sí). */
  heatHazard?: boolean;
  coolingVest?: Record<number, boolean>;
  /** Sesión obligatoria de novato programada en FP1 o FP2 (Art. B1.7.3). */
  rookieRun?: { seat: 0 | 1; session: "FP1" | "FP2"; driver: DriverDef };
  /** Sesión obligatoria de novato completada este fin de semana (salió a pista). */
  rookieCompleted?: { seat: 0 | 1; session: "FP1" | "FP2"; driver: string };
  /** Coches obligados a salir desde el pit-lane (por rotura de parque cerrado, Art. B3.5.3 / B5.3). */
  pitLaneStart?: Record<number, { why: string }>;
  /** Coches cuyo parque cerrado se rompió voluntariamente (desbloquea reglajes y UP). */
  parcFermeBroken?: Record<number, boolean>;
  /** Sesiones del fin de semana que tuvieron pista mojada o uso de I/W (Art. B6.3.8a.iv / B6.3.8b / B6.3.9b). */
  wetSessions?: SessionKind[];
}

/**
 * Unidades de potencia al empezar un fin de semana (modo «crear equipo»): las que traía cada piloto de
 * la carrera anterior; el equipo decide si cambia (la de tus pilotos es una propuesta que puedes cambiar).
 */
export function preparePu(st: WeekendState, prev: Record<number, PuState> | undefined, nCars: number, quota?: number, races?: number) {
  const pu = prev ? clonePu(prev) : {};
  const year = st.year ?? 2026;
  const y2027 = year >= 2027;
  const nRaces = races ?? (quota && quota >= 3 ? 24 : 9);
  for (let id = 0; id < nCars; id++) {
    if (y2027) {
      const p = (pu[id] ??= newPuElements(nRaces, year));
      ensurePuElements(p, nRaces, year);
      for (const k of PU_ELEMENTS) {
        p.elements![k].quota = elemQuotaFor(k, nRaces, year);
        p.elements![k].base = p.elements![k].units.length;
      }
      autoFit(p);
    } else {
      const p = (pu[id] ??= newPu(quota));
      p.base = p.units.length;
      autoFit(p);
    }
  }
  st.pu = pu;
}

export const NORMAL_SESSIONS: SessionKind[] = ["FP1", "FP2", "FP3", "Q", "RACE"];
export const SPRINT_SESSIONS: SessionKind[] = ["FP1", "SQ", "SPRINT", "Q", "RACE"];
export const TEST_SESSIONS: SessionKind[] = ["TEST"];
export const DAY_NAMES = ["Viernes", "Sábado", "Domingo"];

/** Clima típico de marzo en Montmeló (Barcelona-Catalunya) para los test de pretemporada. */
export const BARCELONA_MARCH_CLIMA: Climate = {
  latitud: 41.57,
  maxima: 16.5,
  minima: 8.5,
  dispersion: 2.8,
  sol: 15,
  viento: 14,
  pequenas: 0.45,
  pesos: { seco: 64, chubascos: 14, frente: 10, llovizna: 12 },
  tardeConvectiva: 0.25,
  // en marzo los frentes entran del oeste-noroeste
  vientoDominante: 280,
  vientoDispersion: 50,
};

/** Clima típico de febrero en Sakhir (Baréin) para los test de pretemporada 2027+. */
export const BAHREIN_FEB_CLIMA: Climate = {
  latitud: 26.03,
  maxima: 23.0,
  minima: 15.0,
  dispersion: 2.2,
  sol: 19,
  viento: 18,
  pequenas: 0.25,
  pesos: { seco: 94, chubascos: 3, frente: 1, llovizna: 2 },
  tardeConvectiva: 0.05,
  vientoDominante: 320,
  vientoDispersion: 45,
};

/** Definición del circuito adaptada al test de pretemporada (Baréin en febrero 9 h para 2027+, Barcelona en marzo 8 h para 2026). */
export function preseasonDef(trackDef: any, year: number): any {
  const bahrein = trackDef.id === "bahrein";
  return {
    ...trackDef,
    gp: `Test de Pretemporada ${year} · ${bahrein ? "Baréin" : "Barcelona"}`,
    fecha: bahrein ? `${year}-02-24` : `${year}-03-04`,
    formato: "normal",
    clima: bahrein
      ? { ...BAHREIN_FEB_CLIMA, fuente: "Febrero en Sakhir: máxima ~23 °C, mínima ~15 °C, seco y viento del desierto" }
      : { ...BARCELONA_MARCH_CLIMA, fuente: "Marzo en Montmeló: máxima ~16,5 °C, mínima ~8,5 °C, mañanas frescas y algún chubasco o llovizna primaveral" },
    horario: { test: "V 09:00", fp1: "V 09:00", fp2: "V 13:00", fp3: "S 09:00", q: "S 14:00", carrera: "D 14:00" },
  };
}

/** Crea el estado del test de pretemporada de 8 horas en Barcelona (tiempo típico de marzo). */
export function newPreseasonWeekend(barcelonaDef: any, teams: TeamDef[], seed: number, year: number): WeekendState {
  const def = preseasonDef(barcelonaDef, year);
  const st = newWeekend(0, def, teams, seed);
  st.preseason = true;
  st.year = year;
  let id = 0;
  for (const t of teams) for (const _ of t.pilotos) st.sets[id++] = testAllocation();
  return st;
}
const DAY_FULL: Record<string, string> = { J: "Jueves", V: "Viernes", S: "Sábado", D: "Domingo" };
/** Los tres días del fin de semana de un circuito (letras): casi siempre viernes a domingo; en Bakú y Las Vegas, de jueves a sábado. */
const daysOf = (def: any): string => def.dias ?? "VSD";
/** Horario del circuito para un formato: el suyo, o el del otro formato si el calendario lo cambia (horarioOtro). */
/**
 * Forma de cada piloto en el fin de semana: σ en fracción de agarre (0,15 % ≈ 0,13 s por vuelta), la misma en libres,
 * clasificación y carrera. Es lo que hace que el que va bien el sábado vaya bien el domingo: en 2026 la pole acabó
 * delante de su compañero en 17 de 18 carreras, y en el juego, sin esto, en dos de cada tres (la clasificación era
 * azar de esa vuelta y la carrera azar aparte). Sale de la semilla y del piloto, sin tocar el azar de las sesiones.
 */
const FORM = 0.0015;
export function weekendForm(seed: number, who: string): number {
  const u = [0, 1].map((k) => {
    const txt = `${seed}:${who}:${k}`;
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
    // mezcla final (murmur3): sin ella, semillas seguidas daban casi la misma forma
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return ((h >>> 0) + 0.5) / 4294967296;
  });
  return FORM * Math.sqrt(-2 * Math.log(u[0])) * Math.cos(2 * Math.PI * u[1]);
}

/** Vueltas de una carrera según año (Art. B2.5.2 y Apéndice B5): 290 km en 2027 (Mónaco 260 km), 305 km en 2026 y 2028+. */
export function raceLapsOf(def: any, trackLengthM?: number, year?: number): number {
  if (year === 2027 && trackLengthM && trackLengthM > 500) {
    const dist = def.id === "monaco" ? 260_000 : 290_000;
    return Math.ceil(dist / trackLengthM);
  }
  return def.vueltas;
}

/** Vueltas de una sprint (~100 km, reglamento FIA): el dato del circuito o calculado desde su longitud. */
export function sprintLapsOf(def: any, trackLengthM?: number): number {
  if (def.vueltasSprint) return def.vueltasSprint;
  if (trackLengthM && trackLengthM > 500) return Math.max(12, Math.round(100_000 / trackLengthM));
  return Math.max(12, Math.round((def.vueltas ?? 60) / 3));
}

export const horarioFor = (def: any, sprint: boolean) => {
  const h = def.horario, o = def.horarioOtro;
  if (o && Boolean(h?.sq) !== sprint) return o;
  if (Boolean(h?.sq) === sprint) return h;
  // circuito sin horarioOtro: sintetizar horario sprint o normal conservando sus días y horas locales
  if (sprint) {
    return { fp1: h.fp1, sq: h.fp2 ?? h.fp1, sprint: h.fp3 ?? h.q, q: h.q, carrera: h.carrera };
  }
  return { fp1: h.fp1, fp2: h.sq ?? h.fp1, fp3: h.sprint ?? h.q, q: h.q, carrera: h.carrera };
};

export function newWeekend(round: number, def: any, teams: TeamDef[], seed: number, year?: number): WeekendState {
  applyNomination(def.compuestos, def.intermedio);
  const rng = new Rng(seed);
  const sprint = def.formato === "sprint";
  const hr = rng.fork();
  const hidden: HiddenTyre = {
    wearMult: { S: hr.logn(0.13), M: hr.logn(0.12), H: hr.logn(0.12), I: hr.logn(0.15), W: hr.logn(0.12) },
    thermalOffset: hr.gauss(0, 3.5),
    grainProne: hr.logn(0.35),
  };
  const knowledge: Record<string, TeamKnowledge> = {};
  for (const t of teams) knowledge[t.id] = buildKnowledge(hidden, t, rng.fork());
  const sets: Record<number, TyreSet[]> = {};
  let id = 0;
  for (const t of teams) for (const _ of t.pilotos) sets[id++] = allocation(sprint, year);
  const climate: Climate = def.clima;
  const days: { scenario: Scenario; seed: number }[] = [];
  let prev: Scenario | undefined;
  for (let d = 0; d < 3; d++) {
    prev = pickScenario(rng, climate, prev);
    days.push({ scenario: prev, seed: rng.int(1, 1e9) });
  }
  const anomaly = rng.gauss(0, climate.dispersion);
  const heatHazard = (year ?? 2026) >= 2027 && climate.maxima + anomaly >= 31.0;
  return {
    round, circuitId: def.id, sprint, seed, next: 0, results: {}, sets, knowledge, hidden, rubber: 0.12, days, anomaly,
    ...(year !== undefined ? { year } : {}),
    ...(heatHazard ? { heatHazard: true } : {}),
  };
}

export class Weekend {
  /** opts.setups = false: todos con el coche de referencia, sin reglajes (para comparar en los scripts). */
  constructor(public st: WeekendState, public track: Track, public teams: TeamDef[], public playerTeam: string, public opts: { setups?: boolean } = {}) {
    applyNomination(track.def.compuestos, track.def.intermedio);
    // fines de semana de antes de los reglajes (o recién creados): se crean aquí, con su propio azar
    if (opts.setups !== false && !st.setup) st.setup = newSetupState(track, teams, st.seed);
  }

  /** ¿Ya está el parque cerrado? (desde la primera clasificación del fin de semana) */
  setupLocked(): boolean { return !!this.st.setup?.locked; }

  /** Rompe voluntariamente el parque cerrado de un coche: desbloquea su reglaje y UP a cambio de salir desde el pit-lane (Art. B3.5.3 / B5.3). */
  breakParcFerme(carId: number, why = "rotura de parque cerrado"): boolean {
    const ss = this.st.setup;
    if (!ss?.locked) return false;
    if (ss.locked[carId]) {
      ss.cars[carId] = { ...ss.locked[carId] };
      delete ss.locked[carId];
    }
    this.st.parcFermeBroken = { ...(this.st.parcFermeBroken ?? {}), [carId]: true };
    this.st.pitLaneStart = { ...(this.st.pitLaneStart ?? {}), [carId]: { why } };
    return true;
  }

  /** Reglajes para una sesión; la primera clasificación cierra el parque y desde ahí no cambian. */
  private sessionSetup(kind: SessionKind): SessionSetup | undefined {
    const ss = this.st.setup;
    if (!ss || this.opts.setups === false) return undefined;
    const ents = this.entrants();
    if ((kind === "Q" || kind === "SQ") && !ss.locked) ss.locked = Object.fromEntries(ents.map((e) => [e.id, carSetup(ss, e.id, e.team, e.player)]));
    return { opt: ss.opt, cars: Object.fromEntries(ents.map((e) => [e.id, carSetup(ss, e.id, e.team, e.player)])) };
  }

  get def() { return this.track.def; }
  sessions(): SessionKind[] { return this.st.preseason ? TEST_SESSIONS : this.st.sprint ? SPRINT_SESSIONS : NORMAL_SESSIONS; }
  nextKind(): SessionKind | null { return this.sessions()[this.st.next] ?? null; }

  /** Día (0..2) y hora local (min) de una sesión. */
  when(kind: SessionKind): { day: number; clock: number } {
    if (kind === "TEST") return { day: 0, clock: 9 * 60 };
    const key = { FP1: "fp1", FP2: "fp2", FP3: "fp3", SQ: "sq", Q: "q", SPRINT: "sprint", RACE: "carrera" }[kind];
    const txt: string = horarioFor(this.def, this.st.sprint)[key];
    const [d, hm] = txt.split(" ");
    const [h, m] = hm.split(":").map(Number);
    return { day: Math.max(0, daysOf(this.def).indexOf(d)), clock: h * 60 + m };
  }

  /** Nombre del día (0 a 2) del fin de semana. */
  dayName(i: number): string { return DAY_FULL[daysOf(this.def)[i]] ?? DAY_NAMES[i]; }

  entrants(forKind?: SessionKind): Entrant[] {
    const out: Entrant[] = [];
    const rr = this.st.rookieRun && (forKind === "FP1" || forKind === "FP2") && this.st.rookieRun.session === forKind ? this.st.rookieRun : null;
    let id = 0;
    for (const t of this.teams) {
      t.pilotos.forEach((orig, seat) => {
        const d = rr && t.id === this.playerTeam && seat === rr.seat ? rr.driver : orig;
        const pu = this.st.pu?.[id];
        const elems = pu?.elements
          ? (Object.fromEntries(PU_ELEMENTS.map((k) => [k, pu.elements![k].units[pu.elements![k].cur].km])) as Record<PuElemKey, number>)
          : undefined;
        out.push({ id, d, team: t, player: t.id === this.playerTeam, sets: this.st.sets[id], knowledge: this.st.knowledge[t.id], pu: pu ? { km0: pu.units[pu.cur].km, ...(elems ? { elems } : {}) } : undefined, form: weekendForm(this.st.seed, d.abrev) });
        id++;
      });
    }
    return out;
  }

  /**
   * Tiempo real del día desde las 9:00 hasta la hora pedida, con el agua en pista. Si la última sesión cerró ese mismo
   * día y antes de esa hora, el agua (en la trazada y fuera) y la goma parten de como quedó la pista al cerrarla
   * (`cierre`) y solo evoluciona el tiempo que pasa entre las dos. Si no (otro día, o un fin de semana guardado antes de
   * esto), el agua sale del tiempo del día desde las 9:00, como antes. Sin azar: consultarla dos veces da lo mismo.
   */
  conditions(day: number, clock: number): { weather: WeatherState; water: number[]; waterOff?: number[]; rubberLoss: number } {
    const d = this.st.days[day];
    const clima: Climate = this.st.preseason ? (this.def.id === "bahrein" ? BAHREIN_FEB_CLIMA : BARCELONA_MARCH_CLIMA) : this.def.clima;
    const w = createDayWeather(new Rng(d.seed), clima, d.scenario, this.st.anomaly + day * 0.3, 9 * 60);
    const ms = this.track.ms;
    let water = new Array(ms.length).fill(0);
    let off: number[] | undefined;
    let rubberLoss = 0;
    const c = this.st.cierre;
    const from = c && c.day === day && c.clock <= clock && c.water.length === ms.length ? c : undefined;
    while (w.clock < clock) {
      stepWeather(w, 1);
      // a la hora del cierre, la pista como quedó (y la goma que se va con la lluvia, desde entonces)
      if (from && !off && w.clock >= from.clock) { water = [...from.water]; off = [...from.waterOff]; rubberLoss = 0; }
      const evap = evaporation(w);
      let rsum = 0;
      for (let i = 0; i < ms.length; i++) {
        const r = rainAt(w, ms[i].x / 1000, ms[i].y / 1000);
        rsum += r;
        for (let k = 0; k < 4; k++) {
          water[i] = waterStep(water[i], r, 15, evap);
          if (off) off[i] = waterStep(off[i], r, 15, evap);
        }
      }
      if (rsum / ms.length > 0.5) rubberLoss += 0.02 * (rsum / ms.length);
    }
    // (cerrada justo a esta hora: la pista tal cual)
    if (from && !off) { water = [...from.water]; off = [...from.waterOff]; }
    return { weather: w, water, waterOff: off, rubberLoss };
  }

  /** Parrilla de una carrera: resultado de su clasificación aplicando sanciones según Art. B2.3.4b / B2.5.4b. */
  grid(kind: SessionKind): number[] {
    const q = kind === "SPRINT" ? this.st.results.SQ : this.st.results.Q;
    const rawIds = q ? q.map((r) => r.id) : this.entrants().map((e) => e.id);
    const unclassRows = q ? q.filter((r) => r.classified === false) : [];
    const ids = q ? q.filter((r) => r.classified !== false).map((r) => r.id) : rawIds;
    const pen = kind === "RACE" ? this.penalties() : {};
    const pls = this.st.pitLaneStart;
    if (!Object.keys(pen).length && !unclassRows.length && !(pls && Object.keys(pls).length)) return rawIds;
    const n = ids.length;
    const slots: (number | null)[] = new Array(n).fill(null);
    const back: number[] = [];
    // Paso 1: sancionados con ≤ 15 puestos en posición temporal; con > 15 van al fondo (ordenados por clasificación)
    // Si varios comparten la misma plaza temporal, el más lento conserva esa plaza y los demás van justo delante.
    const penMid = ids
      .map((id, i) => ({ id, i, p: pen[id] ?? 0 }))
      .filter((x) => x.p > 0 && x.p <= 15);
    const backIds = ids.filter((id) => (pen[id] ?? 0) > 15);
    const placeTemp = (target: number, id: number) => {
      let s = Math.min(n - 1, target);
      while (s >= 0 && slots[s] !== null) s--;
      if (s >= 0) slots[s] = id;
      else back.push(id);
    };
    // Procesar de atrás hacia delante para que el más lento (mayor índice) conserve la posición temporal compartida
    penMid.sort((a, b) => (a.i + a.p) - (b.i + b.p) || a.i - b.i);
    for (let k = penMid.length - 1; k >= 0; k--) {
      const x = penMid[k];
      placeTemp(x.i + x.p, x.id);
    }
    // Paso 2: los no sancionados rellenan los huecos libres en orden de clasificación
    const unpen = ids.filter((id) => !(pen[id] ?? 0));
    let u = 0;
    for (let i = 0; i < n && u < unpen.length; i++) {
      if (slots[i] === null) slots[i] = unpen[u++];
    }
    // Paso 3: compactar los huecos restantes manteniendo el orden asignado
    const out = slots.filter((id): id is number => id !== null);
    for (; u < unpen.length; u++) out.push(unpen[u]);
    for (const id of back) out.push(id);
    // Paso 4: quienes superan 15 puestos salen detrás de todos los demás clasificados, en su orden de clasificación
    for (const id of backIds) out.push(id);
    // Paso 5: no clasificados (107 % / sin tiempo) detrás de todos los clasificados, ordenados por la última sesión de libres
    if (unclassRows.length) {
      const fp = kind === "SPRINT"
        ? this.st.results.FP1
        : (this.st.results.FP3 ?? this.st.results.FP2 ?? this.st.results.FP1);
      const fpPos = new Map<number, number>();
      if (fp) fp.forEach((r, i) => fpPos.set(r.id, i));
      const qIdx = new Map<number, number>();
      rawIds.forEach((id, i) => qIdx.set(id, i));
      const unclassIds = unclassRows
        .map((r) => r.id)
        .sort((a, b) => (fpPos.get(a) ?? Infinity) - (fpPos.get(b) ?? Infinity) || (qIdx.get(a) ?? 0) - (qIdx.get(b) ?? 0));
      for (const id of unclassIds) out.push(id);
    }
    // Paso 6: salidas desde el pit-lane (Art. B3.5.3 / B5.3) al final, manteniendo su orden
    if (pls && Object.keys(pls).length) {
      return [...out.filter((id) => !pls[id]), ...out.filter((id) => !!pls[id])];
    }
    return out;
  }

  /** Puestos de sanción en la parrilla de la carrera: unidades de potencia fuera del cupo y sanciones de la carrera anterior. */
  penalties(): Record<number, number> {
    const out: Record<number, number> = {};
    for (const [id, p] of Object.entries(this.st.pu ?? {})) { const n = puPenalty(p); if (n) out[Number(id)] = n; }
    for (const [id, g] of Object.entries(this.st.gridPens ?? {})) out[Number(id)] = (out[Number(id)] ?? 0) + g.places;
    return out;
  }

  build(kind: SessionKind, seedOffset = 0): Session {
    const { day, clock } = this.when(kind);
    const cond = this.conditions(day, clock);
    const rubber = Math.max(0, this.st.rubber - cond.rubberLoss);
    const sess = new Session({
      kind,
      seed: this.st.seed * 31 + this.sessions().indexOf(kind) * 7919 + seedOffset,
      track: this.track,
      entrants: this.entrants(kind),
      hidden: this.st.hidden,
      weather: cond.weather,
      water: cond.water,
      waterOff: cond.waterOff,
      rubber,
      grid: isRaceKind(kind) ? this.grid(kind) : undefined,
      minutes: kind === "TEST" ? ((this.st.year ?? 2026) >= 2027 ? 540 : 480) : 60,
      laps: kind === "SPRINT" ? sprintLapsOf(this.def, this.track.length) : raceLapsOf(this.def, this.track.length, this.st.year),
      sprintWeekend: this.st.sprint,
      setup: this.sessionSetup(kind),
      year: this.st.year,
      moral: this.st.moral,
      rivals: this.st.rivals,
      pkgTest: kind.startsWith("FP") ? this.st.pkgTest : undefined,
      reunion: this.reunionSesion(kind),
      heatHazard: this.st.heatHazard,
      coolingVest: this.st.coolingVest,
      pitLaneStart: isRaceKind(kind) ? this.st.pitLaneStart : undefined,
    });
    if (kind === "RACE") this.applyReunion(sess);
    if (kind === "RACE") {
      for (const [id, p] of Object.entries(this.st.pu ?? {})) {
        const n = puPenalty(p);
        if (!n) continue;
        const c = sess.carById(Number(id));
        sess.log({ kind: "control", carId: c.id, important: c.player, text: `🔧 ${c.d.abrev} sale ${n} puestos atrás: unidad de potencia fuera del cupo` });
      }
      for (const [id, g] of Object.entries(this.st.gridPens ?? {})) {
        const c = sess.carById(Number(id));
        sess.log({ kind: "control", carId: c.id, important: c.player, text: `⚖️ ${c.d.abrev} sale ${g.places} puestos atrás: ${g.why} en la carrera anterior` });
      }
    }
    return sess;
  }

  /** Lo que la carrera necesita saber de la reunión de estrategia (compromiso, plan B y regla de equipo). */
  private reunionSesion(kind: SessionKind): ReunionSesion | undefined {
    const ru = kind === "RACE" ? this.st.reunion : undefined;
    if (!ru || ru.auto || !ru.pilotos.length) return undefined;
    return {
      cars: Object.fromEntries(ru.pilotos.map((p) => [p.carId, { compromiso: p.compromiso, planB: p.planB }])),
      regla: ru.regla,
      prioridad: ru.prioridad,
    };
  }

  /**
   * El plan A de la reunión: se sale con su neumático (en seco) y con su plan. Va después de construir la sesión, como
   * cuando se elige en la parrilla, para no tocar el azar de la carrera.
   */
  private applyReunion(sess: Session) {
    const ru = this.st.reunion;
    if (!ru || ru.auto) return;
    for (const p of ru.pilotos) {
      const c = sess.cars.find((x) => x.id === p.carId);
      if (!c || !c.player || !p.planA.length) continue;
      const first = p.planA[0];
      if (sess.startWater(c) <= WET.si && first.setId && c.tyres?.c !== first.c && c.e.sets.some((x) => x.id === first.setId && !x.returned)) sess.setStartTyre(c, first.setId);
      // con el neumático ya montado, la misma estrategia (mismos compuestos) que da la parrilla: así la reconoce
      const seq = (s: { c: string }[]) => s.map((x) => x.c).join("");
      const same = planOptions(sess, c, c.e.knowledge, 3).find((o) => seq(o.plan.stints) === seq(p.planA));
      c.plan = { stints: (same?.plan.stints ?? p.planA).map((x) => ({ ...x })), total: same?.plan.total };
    }
  }

  /** Retoma una sesión a medias desde su instantánea (el estado del fin de semana ya es el suyo). */
  restore(snap: SessionSnapshot): Session {
    const kind = snap.kind;
    const cond = snapshotConditions(snap);
    const sess = new Session({
      kind,
      seed: this.st.seed * 31 + this.sessions().indexOf(kind) * 7919,
      track: this.track,
      entrants: this.entrants(kind),
      hidden: this.st.hidden,
      weather: cond.weather,
      water: cond.water,
      waterOff: cond.waterOff,
      rubber: snap.sess.rubber as number,
      minutes: kind === "TEST" ? ((this.st.year ?? 2026) >= 2027 ? 540 : 480) : 60,
      laps: kind === "SPRINT" ? sprintLapsOf(this.def, this.track.length) : raceLapsOf(this.def, this.track.length, this.st.year),
      sprintWeekend: this.st.sprint,
      restore: true,
      setup: this.sessionSetup(kind),
      year: this.st.year,
      moral: this.st.moral,
      rivals: this.st.rivals,
      pkgTest: kind.startsWith("FP") ? this.st.pkgTest : undefined,
      reunion: this.reunionSesion(kind),
      heatHazard: this.st.heatHazard,
      coolingVest: this.st.coolingVest,
      pitLaneStart: isRaceKind(kind) ? this.st.pitLaneStart : undefined,
    });
    applySnapshot(sess, snap);
    return sess;
  }

  /** Cierra una sesión: guarda resultados, goma y devuelve juegos tras los libres. */
  finish(sess: Session) {
    this.st.results[sess.kind] = sess.results();
    // la crónica: lo que pasó en la sesión (no toca nada de la simulación)
    this.st.hechos = { ...this.st.hechos, [sess.kind]: hechosDeSesion(sess, this.playerTeam) };
    // sesión obligatoria de novato (Art. B1.7.3d): cuenta si el piloto salió a pista
    if (this.st.rookieRun && sess.kind === this.st.rookieRun.session) {
      const rr = this.st.rookieRun;
      const myCars = sess.cars.filter((c) => c.player);
      const car = myCars[rr.seat];
      if (car && (car.sessionLaps > 0 || car.lapTimes.length > 0)) {
        this.st.rookieCompleted = { seat: rr.seat, session: rr.session, driver: rr.driver.nombre };
      }
    }
    if (this.st.pu) {
      for (const c of sess.cars) {
        const p = this.st.pu[c.id];
        if (!p) continue;
        if (p.elements) {
          for (const k of PU_ELEMENTS) {
            const pool = p.elements[k];
            pool.units[pool.cur].km += c.puKm;
          }
          if (c.puBroken) {
            const elem: PuElemKey = c.puBrokenElem ?? "ICE";
            const pool = p.elements[elem];
            pool.units[pool.cur].broken = true;
            if (sess.kind !== "RACE") {
              const spare = bestSparePool(pool, elem);
              fitElem(p, elem, spare >= 0 ? spare : "new");
            }
          }
          syncLegacyFromElements(p);
        } else {
          const u = p.units[p.cur];
          u.km += c.puKm;
          if (c.puBroken) {
            u.broken = true;
            // rota antes de la carrera (en la sprint): otra usada si queda, si no una nueva
            if (sess.kind !== "RACE") { const spare = bestSpare(p); fitUnit(p, spare >= 0 ? spare : "new"); }
          }
        }
      }
    }
    if (sess.longRuns.length) this.st.longRuns = { ...this.st.longRuns, [sess.kind]: sess.longRuns };
    const table = sess.pointsTable();
    if (table) this.st.scoring = { ...this.st.scoring, [sess.kind]: table };
    this.st.rubber = sess.rubber;
    // Registrar sesiones mojadas para devoluciones condicionales (2027+, Art. B6.3.8a.iv / B6.3.8b / B6.3.9b)
    if (sess.sessionWet) {
      const ws = this.st.wetSessions ?? [];
      if (!ws.includes(sess.kind)) this.st.wetSessions = [...ws, sess.kind];
    }
    const wetSet = new Set(this.st.wetSessions ?? []);
    // la pista al cerrar: la siguiente sesión del día parte de aquí (ver `conditions()`)
    if (sess.kind !== "TEST") this.st.cierre = { kind: sess.kind, day: this.when(sess.kind).day, clock: sess.weather.clock, water: Array.from(sess.water), waterOff: Array.from(sess.waterOff), rubber: sess.rubber };
    if (sess.kind === "SPRINT" && this.st.setup) {
      // reglamento 2024-2026: tras la sprint se reabre el parque cerrado antes de la clasificación principal,
      // y las vueltas de la sprint afinan la estimación del reglaje
      for (const c of sess.cars) { const k = this.st.setup.teams[c.team.id]; if (k) k.laps += Math.round(c.sessionLaps * 0.5 || c.lapTimes.length * 0.5); }
      this.st.setup.locked = undefined;
      this.st.parcFermeBroken = undefined;
      this.st.pitLaneStart = undefined;
    }
    if (sess.kind.startsWith("FP") && this.st.pkgTest) {
      const pl = (this.st.pkgLaps ??= { test: 0, other: 0 });
      for (const c of sess.cars) if (c.player) { pl.test += c.testLaps; pl.other += Math.max(0, c.sessionLaps - c.testLaps); }
    }
    const y2027 = (this.st.year ?? 2026) >= 2027;
    if (isPracticeKind(sess.kind) && sess.kind !== "TEST") {
      // las vueltas de libres afinan lo que sabe cada equipo del reglaje
      if (this.st.setup) for (const c of sess.cars) { const k = this.st.setup.teams[c.team.id]; if (k) k.laps += c.sessionLaps; }
      // y el jugador vuelve a lo que propone el ingeniero con lo aprendido: el centro de la nueva horquilla, al paso
      // más cercano (`proposedSetup`). Lo que cambie a mano dura hasta el siguiente libre.
      if (this.st.setup && !this.st.setup.locked) {
        for (const key of Object.keys(this.st.setup.cars)) {
          const cid = Number(key);
          if (!this.st.setup.manual?.[cid]) delete this.st.setup.cars[cid];
        }
      }
      // reglamento FIA: en fin de semana normal se devuelven 2 juegos de seco tras cada libre (6 en total → 7 para Q+carrera);
      // en sprint, 1 tras FP1 (quedan 11). Si FP1+FP2 fueron en mojado (2027+, Art. B6.3.8a.iv), se devuelve 1 tras FP2 y 3 tras FP3.
      const fp12Wet = y2027 && !this.st.sprint && wetSet.has("FP1") && wetSet.has("FP2");
      const n = this.st.sprint ? 1 : fp12Wet && sess.kind === "FP2" ? 1 : fp12Wet && sess.kind === "FP3" ? 3 : 2;
      for (const sets of Object.values(this.st.sets)) {
        for (let k = 0; k < n; k++) {
          const left = (c: Compound) => sets.filter((s) => !s.returned && s.c === c).length;
          const canReturn = (s: TyreSet) => {
            if (s.c === "H") return left("H") > 1 && left("M") + left("H") > 3;
            if (s.c === "M") return left("M") > 1 && left("M") + left("H") > 3;
            return left("S") > (this.st.sprint ? 3 : 4);
          };
          const dry = sets.filter((s) => !s.returned && !s.reservedQ3 && DRY.includes(s.c));
          // si quedan libres, se guardan los usados que aún aguanten tandas (sin ellos, las de libres 2 y 3 no tienen
          // juego: los medios y duros nuevos son la reserva de carrera y los blandos nuevos, la de clasificación)
          const keep = (s: TyreSet) => sess.kind !== "FP3" && !this.st.sprint && setWear(s) < 0.45 ? 1 : 0;
          const pick = dry.filter((s) => s.laps > 0 && canReturn(s)).sort((a, b) => keep(a) - keep(b) || setWear(b) - setWear(a))[0]
            ?? dry.filter((s) => canReturn(s)).sort((a, b) => setWear(b) - setWear(a) || b.laps - a.laps)[0]
            ?? dry.filter((s) => s.laps > 0 && (s.c === "S" || left(s.c) > 1)).sort((a, b) => setWear(b) - setWear(a))[0]
            ?? dry.filter((s) => s.c === "S" || left(s.c) > 1).sort((a, b) => setWear(b) - setWear(a))[0];
          if (pick) pick.returned = true;
        }
      }
      // Art. B6.3.8b: en fin de semana normal 2027+, tras FP3 se devuelve 1 intermedio si algún libre fue en mojado
      if (y2027 && !this.st.sprint && sess.kind === "FP3" && (wetSet.has("FP1") || wetSet.has("FP2") || wetSet.has("FP3"))) {
        for (const sets of Object.values(this.st.sets)) {
          const inters = sets.filter((s) => !s.returned && s.c === "I");
          const pick = inters.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
            ?? inters[inters.length - 1];
          if (pick) pick.returned = true;
        }
      }
    }
    // Art. B6.3.9b: en Sprint 2027+, si FP1/SQ/Sprint es en mojado, se desbloquea I6 condicional y se devuelve 1 intermedio usado
    if (y2027 && this.st.sprint && (sess.kind === "FP1" || sess.kind === "SQ" || sess.kind === "SPRINT") && sess.sessionWet) {
      for (const sets of Object.values(this.st.sets)) {
        const cond = sets.find((s) => s.conditionalWet && !s.returned);
        if (!cond) continue;
        cond.conditionalWet = false;
        const inters = sets.filter((s) => !s.returned && s.c === "I" && s !== cond);
        const pick = inters.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
          ?? inters[inters.length - 1];
        if (pick) pick.returned = true;
      }
    }
    if (sess.kind === "SPRINT" && y2027) {
      // reglamento 2027 (Art. B6.3.9a.ii): tras la sprint se devuelve 1 juego de seco (el de más vueltas en la sprint)
      for (const sets of Object.values(this.st.sets)) {
        const dry = sets.filter((s) => !s.returned && DRY.includes(s.c));
        const pick = dry.filter((s) => (s.sprintLaps ?? 0) > 0).sort((a, b) => (b.sprintLaps ?? 0) - (a.sprintLaps ?? 0) || setWear(b) - setWear(a))[0]
          ?? dry.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
          ?? dry.sort((a, b) => setWear(b) - setWear(a))[0];
        if (pick) pick.returned = true;
      }
    }
    if (sess.kind === "Q") {
      if (y2027) {
        if (this.st.sprint) {
          // reglamento 2027 (Art. B6.3.9a.iii): en sprint se devuelven 3 juegos de seco tras Q (quedan 7 para carrera)
          for (const sets of Object.values(this.st.sets)) {
            for (let k = 0; k < 3; k++) {
              const left = (c: Compound) => sets.filter((s) => !s.returned && s.c === c).length;
              const dry = sets.filter((s) => !s.returned && DRY.includes(s.c));
              const canKeepMin = (s: TyreSet) => s.c === "S" || left(s.c) > 1;
              const pick = dry.filter((s) => s.laps > 0 && canKeepMin(s)).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? dry.filter((s) => canKeepMin(s)).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? dry.sort((a, b) => setWear(b) - setWear(a))[0];
              if (pick) pick.returned = true;
            }
          }
        } else {
          // reglamento 2027 (Art. B6.3.8a.i): quienes llegan a Q3 devuelven 1 blando (el reservado S8 o el más usado);
          // los eliminados en Q1/Q2 desbloquean su S8 y lo conservan para la carrera.
          const qRes = this.st.results.Q ?? [];
          const q3Ids = new Set(qRes.filter((r, i) => r.part === "Q3" || i < 10).map((r) => r.id));
          for (const [idStr, sets] of Object.entries(this.st.sets)) {
            const id = Number(idStr);
            if (q3Ids.has(id)) {
              const softs = sets.filter((s) => !s.returned && s.c === "S");
              const pick = softs.find((s) => s.id === "S8")
                ?? softs.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? softs[softs.length - 1];
              if (pick) pick.returned = true;
            }
            for (const s of sets) if (s.reservedQ3) s.reservedQ3 = false;
          }
        }
      } else {
        // reglamento 2026: el juego extra de blandos de Q3 se devuelve al acabar la clasificación, usado o no (todos
        // llegan a la carrera con sus 7 juegos de seco).
        for (const sets of Object.values(this.st.sets)) for (const s of sets) if (s.id === Q3_SET) s.returned = true;
      }
    }
    for (const k of Object.values(this.st.knowledge)) { k.fc = null; k.profile = {}; }
    this.st.next++;
  }

  /** Previsión del meteorólogo para cada sesión pendiente (probabilidad de lluvia y temperatura). */
  outlook(quality: number): { kind: SessionKind; rain: number; air: [number, number]; track: number }[] {
    const rng = new Rng(this.st.seed ^ 0xf0ca);
    const miss = (1 - quality / 100) * 0.6;
    const msSample = this.track.ms.filter((_, j) => j % 5 === 0);
    return this.sessions().slice(this.st.next).map((kind) => {
      const { day, clock } = this.when(kind);
      const truth = this.st.days[day].scenario;
      let rainy = 0;
      const temps: number[] = [];
      const tracks: number[] = [];
      const N = 16;
      const dur = isRaceKind(kind) ? 100 : kind === "Q" || kind === "SQ" ? 70 : 60;
      for (let i = 0; i < N; i++) {
        const sc: Scenario = rng.chance(miss) ? pickScenario(rng, this.def.clima) : truth;
        const w = createDayWeather(new Rng(rng.int(1, 1e9)), this.def.clima, sc, this.st.anomaly + rng.gauss(0, 1.5 * (1.3 - quality / 100)), 9 * 60);
        while (w.clock < clock) stepWeather(w, 3, false);
        temps.push(w.airT);
        tracks.push(w.trackT);
        let wet = false;
        for (let t = 0; t < dur && !wet; t += 3) {
          stepWeather(w, 3, false);
          for (const m of msSample) if (rainAt(w, m.x / 1000, m.y / 1000) > 0.5) { wet = true; break; }
        }
        if (wet) rainy++;
      }
      temps.sort((a, b) => a - b);
      return { kind, rain: rainy / N, air: [temps[2], temps[N - 3]] as [number, number], track: tracks.reduce((a, b) => a + b, 0) / N };
    });
  }
}

/** Para guardar: quita lo que se puede recalcular. */
export function stripForSave(st: WeekendState): WeekendState {
  const knowledge: Record<string, TeamKnowledge> = {};
  for (const [k, v] of Object.entries(st.knowledge)) knowledge[k] = { ...v, fc: null, profile: {} };
  return { ...st, knowledge };
}
