// Estado y consultas ligeras del fin de semana (sin importar Session, strategy,
// snapshot ni cronica, para mantenerlos fuera del paquete inicial).
import { Rng } from "./rng";
import type { Track } from "./track";
import { desfaseMeta, minisectoresDe, mueveAgua, type Origen } from "./origen";
import { HiddenTyre, TyreSet, allocation, testAllocation, applyNomination } from "./tyres";
import { Climate, Scenario, WeatherState, createDayWeather, stepWeather, rainAt, pickScenario, evaporation, waterStep, forecast } from "./weather";
import { isRaceKind, type SessionKind, type Entrant, type TeamDef, type DriverDef, type ResultRow, type LongRun } from "./sessionMeta";
import type { ReunionState } from "./reunion";
import type { Hecho } from "./cronica";
import { TeamKnowledge, buildKnowledge } from "./knowledge";
import type { RaceSummary } from "./season";
import { PuState, PU_ELEMENTS, type PuElemKey, autoFit, clonePu, elemQuotaFor, ensurePuElements, newPu, newPuElements, puPenalty } from "./powerunit";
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
  cierre?: { kind: SessionKind; day: number; clock: number; water: number[]; waterOff: number[]; rubber: number; origen?: Origen };
  days: { scenario: Scenario; seed: number }[];
  anomaly: number;
  scoring?: Partial<Record<SessionKind, number[]>>; // puntos de una carrera acortada (si no, los normales)
  /** Campeonato a medida: puntos de cada carrera, sesiones que no se corren y parrillas que no salen de una clasificación. */
  puntos?: { RACE: number[]; SPRINT: number[] };
  omitidas?: SessionKind[];
  parrillas?: { RACE?: number[]; SPRINT?: number[] };
  /** Campeonato a medida: parte de la distancia (0 a 1), kilos de lastre por coche y multiplicadores de averías y errores. */
  distancia?: number;
  lastre?: Record<number, number>;
  caos?: { averias: number; errores: number };
  /** Modos especiales: coches que ya no corren, el traidor, carrera a ciegas o sin radio, y lo que hacen las cartas. */
  fuera?: number[];
  traidor?: number;
  ciegas?: boolean;
  sinRadio?: boolean;
  /** Campos cambiados del coche de un equipo este fin de semana. */
  coches?: Record<string, Partial<TeamDef>>;
  /** Cosas que pasan en la carrera en un momento dado (fracción de la distancia). */
  guion?: { en: number; que: "lluvia" | "sc" | "vsc" | "roja" }[];
  /** Cambios en la parrilla de la carrera, salga de donde salga. */
  parrillaMod?: { invertir?: boolean; azar?: number; primero?: number[]; ultimo?: number[] };
  multi?: Record<number, number>;
  apuesta?: { tipo: "podio" | "duelo"; gana: number; pierde: number; rival?: number };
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
  memo?: { wins: Record<string, number>; myCareerWins: Record<string, number>; poles: Record<string, number>; winStreak: Record<string, number>; estrenos?: { equipo: string; mio: boolean; salto: boolean }[] };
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

export function sessionsOf(st: WeekendState): SessionKind[] {
  const todas = st.preseason ? TEST_SESSIONS : st.sprint ? SPRINT_SESSIONS : NORMAL_SESSIONS;
  return st.omitidas ? todas.filter((k) => !st.omitidas!.includes(k)) : todas;
}
export function nextKindOf(st: WeekendState): SessionKind | null {
  return sessionsOf(st)[st.next] ?? null;
}
export function setupLockedOf(st: WeekendState): boolean {
  return !!st.setup?.locked;
}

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

/**
 * Forma de cada piloto en el fin de semana: σ en fracción de agarre (0,15 % ≈ 0,13 s por vuelta), la misma en libres,
 * clasificación y carrera.
 */
const FORM = 0.0015;
export function weekendForm(seed: number, who: string): number {
  const u = [0, 1].map((k) => {
    const txt = `${seed}:${who}:${k}`;
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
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

/** Tramos de la previsión de la reunión (min). */
const TRAMO_PREV = 15;
export interface PrevisionReunion {
  /** Hora de la reunión y de la salida (min desde medianoche). */
  hora: number; salida: number;
  weather: WeatherState;
  /** Agua media en pista a esa hora (mm). */
  agua: number;
  /** Probabilidad de que llueva en el circuito en cada tramo, desde la salida. */
  tramos: { desde: number; prob: number }[];
}

export class WeekendInfo {
  /** opts.setups = false: todos con el coche de referencia, sin reglajes (para comparar en los scripts). */
  constructor(public st: WeekendState, public track: Track, public teams: TeamDef[], public playerTeam: string, public opts: { setups?: boolean } = {}) {
    applyNomination(track.def.compuestos, track.def.intermedio);
    if (opts.setups !== false && !st.setup) st.setup = newSetupState(track, teams, st.seed);
  }

  /** ¿Ya está el parque cerrado? (desde la primera clasificación del fin de semana) */
  setupLocked(): boolean { return setupLockedOf(this.st); }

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
  protected sessionSetup(kind: SessionKind): SessionSetup | undefined {
    const ss = this.st.setup;
    if (!ss || this.opts.setups === false) return undefined;
    const ents = this.entrants();
    if ((kind === "Q" || kind === "SQ") && !ss.locked) ss.locked = Object.fromEntries(ents.map((e) => [e.id, carSetup(ss, e.id, e.team, e.player)]));
    return { opt: ss.opt, cars: Object.fromEntries(ents.map((e) => [e.id, carSetup(ss, e.id, e.team, e.player)])) };
  }

  get def() { return this.track.def; }
  /** Vueltas de la carrera o de la sprint este fin de semana. */
  vueltasDe(kind: "RACE" | "SPRINT"): number {
    const n = kind === "SPRINT" ? sprintLapsOf(this.def, this.track.length) : raceLapsOf(this.def, this.track.length, this.st.year);
    return this.st.distancia ? Math.max(5, Math.round(n * this.st.distancia)) : n;
  }
  sessions(): SessionKind[] { return sessionsOf(this.st); }
  nextKind(): SessionKind | null { return nextKindOf(this.st); }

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
    for (const t0 of this.teams) {
      const t = this.st.coches?.[t0.id] ? { ...t0, ...this.st.coches[t0.id] } : t0;
      t.pilotos.forEach((orig, seat) => {
        if (this.st.fuera?.includes(id)) { id++; return; }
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

  /** Tiempo real del día desde las 9:00 hasta la hora pedida, con el agua en pista. */
  conditions(day: number, clock: number): { weather: WeatherState; water: number[]; waterOff?: number[]; rubberLoss: number } {
    const d = this.st.days[day];
    const clima: Climate = this.st.preseason ? (this.def.id === "bahrein" ? BAHREIN_FEB_CLIMA : BARCELONA_MARCH_CLIMA) : this.def.clima;
    const w = createDayWeather(new Rng(d.seed), clima, d.scenario, this.st.anomaly + day * 0.3, 9 * 60);
    const ms = this.track.ms;
    let water = new Array(ms.length).fill(0);
    let off: number[] | undefined;
    let rubberLoss = 0;
    const c = this.st.cierre;
    const D = c ? desfaseMeta(this.track, c.origen) : 0; // la meta se ha podido mover desde entonces
    const from = c && c.day === day && c.clock <= clock && c.water.length === minisectoresDe(this.track, c.origen) ? { clock: c.clock, water: mueveAgua(this.track, c.water, D, c.origen), waterOff: mueveAgua(this.track, c.waterOff, D, c.origen) } : undefined;
    while (w.clock < clock) {
      stepWeather(w, 1);
      if (from && !off && w.clock >= from.clock) { water = [...from.water]; off = [...from.waterOff]; rubberLoss = 0; }
      const evap = evaporation(w);
      let rsum = 0;
      for (let i = 0; i < ms.length; i++) {
        const r = rainAt(w, ms[i].x / 1000, ms[i].y / 1000);
        if (!ms[i].sigue) rsum += r;
        for (let k = 0; k < 4; k++) {
          water[i] = waterStep(water[i], r, 15, evap);
          if (off) off[i] = waterStep(off[i], r, 15, evap);
        }
      }
      if (rsum / this.track.celdas > 0.5) rubberLoss += 0.02 * (rsum / this.track.celdas);
    }
    if (from && !off) { water = [...from.water]; off = [...from.waterOff]; }
    return { weather: w, water, waterOff: off, rubberLoss };
  }

  /**
   * El tiempo y la previsión en la reunión de estrategia, `antes` minutos antes de la salida: lo que se ve en el radar a
   * esa hora y la probabilidad de lluvia en cada tramo de la carrera. A tanta distancia el radar solo dice una parte (los
   * chubascos aún no han nacido): el resto sale del tipo de día que espera el meteorólogo.
   */
  previsionReunion(quality: number, antes: number, minutos: number): PrevisionReunion {
    const { day, clock } = this.when("RACE");
    const { weather, water } = this.conditions(day, clock - antes);
    const desde: number[] = [];
    for (let m = 0; m < minutos; m += TRAMO_PREV) desde.push(m);
    const pts = this.track.ms.filter((_, i) => i % 5 === 0).map((m) => [m.x / 1000, m.y / 1000] as [number, number]);
    const radar = forecast(weather, quality, new Rng(this.st.seed ^ 0x51f3), 40, desde.map((m) => antes + m + TRAMO_PREV / 2), pts);
    const rng = new Rng(this.st.seed ^ 0xf0cb), truth = this.st.days[day].scenario, miss = (1 - quality / 100) * 0.6, N = 24;
    const dia = desde.map(() => 0);
    for (let i = 0; i < N; i++) {
      const w = createDayWeather(new Rng(rng.int(1, 1e9)), this.def.clima, rng.chance(miss) ? pickScenario(rng, this.def.clima) : truth, this.st.anomaly, 9 * 60);
      while (w.clock < clock) stepWeather(w, 3, false);
      for (let t = 0; t < desde.length; t++) {
        let wet = false;
        for (let m = 0; m < TRAMO_PREV; m += 3) { stepWeather(w, 3, false); wet ||= pts.some(([x, y]) => rainAt(w, x, y) > 0.3); }
        if (wet) dia[t]++;
      }
    }
    const tramos = desde.map((m, i) => { const r = Math.exp(-(antes + m) / 60); return { desde: m, prob: r * radar.prob[i] + (1 - r) * (dia[i] / N) }; });
    return { hora: clock - antes, salida: clock, weather, agua: water.reduce((a, x) => a + x, 0) / water.length, tramos };
  }

  /** Parrilla de una carrera, sin los eliminados y con lo que cambien las cartas. */
  grid(kind: SessionKind): number[] {
    const f = this.st.fuera, m = kind === "RACE" ? this.st.parrillaMod : undefined;
    let g = this.gridBase(kind);
    if (f?.length) g = g.filter((id) => !f.includes(id));
    if (!m) return g;
    if (m.invertir) g = g.slice().reverse();
    if (m.azar !== undefined) { const rng = new Rng(m.azar); g = g.map((id) => ({ id, x: rng.next() })).sort((a, b) => a.x - b.x).map((x) => x.id); }
    const pri = (m.primero ?? []).filter((id) => g.includes(id)), ult = (m.ultimo ?? []).filter((id) => g.includes(id));
    return [...pri, ...g.filter((id) => !pri.includes(id) && !ult.includes(id)), ...ult];
  }

  /** Parrilla de una carrera: resultado de su clasificación aplicando sanciones según Art. B2.3.4b / B2.5.4b. */
  private gridBase(kind: SessionKind): number[] {
    const fija = kind === "RACE" || kind === "SPRINT" ? this.st.parrillas?.[kind] : undefined;
    const q: Pick<ResultRow, "id" | "classified">[] | undefined = fija ? fija.map((id) => ({ id })) : kind === "SPRINT" ? this.st.results.SQ : this.st.results.Q;
    const rawIds = q ? q.map((r) => r.id) : this.entrants().map((e) => e.id);
    const unclassRows = q ? q.filter((r) => r.classified === false) : [];
    const ids = q ? q.filter((r) => r.classified !== false).map((r) => r.id) : rawIds;
    const pen = kind === "RACE" ? this.penalties() : {};
    const pls = this.st.pitLaneStart;
    if (!Object.keys(pen).length && !unclassRows.length && !(pls && Object.keys(pls).length)) return rawIds;
    const n = ids.length;
    const slots: (number | null)[] = new Array(n).fill(null);
    const back: number[] = [];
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
    penMid.sort((a, b) => (a.i + a.p) - (b.i + b.p) || a.i - b.i);
    for (let k = penMid.length - 1; k >= 0; k--) {
      const x = penMid[k];
      placeTemp(x.i + x.p, x.id);
    }
    const unpen = ids.filter((id) => !(pen[id] ?? 0));
    let u = 0;
    for (let i = 0; i < n && u < unpen.length; i++) {
      if (slots[i] === null) slots[i] = unpen[u++];
    }
    const out = slots.filter((id): id is number => id !== null);
    for (; u < unpen.length; u++) out.push(unpen[u]);
    for (const id of back) out.push(id);
    for (const id of backIds) out.push(id);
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
    }).filter((o) => !this.st.ciegas || !isRaceKind(o.kind)); // a ciegas, sin previsión de la carrera
  }
}

/** Para guardar: quita lo que se puede recalcular. */
export function stripForSave(st: WeekendState): WeekendState {
  const knowledge: Record<string, TeamKnowledge> = {};
  for (const [k, v] of Object.entries(st.knowledge)) knowledge[k] = { ...v, fc: null, profile: {} };
  return { ...st, knowledge };
}
