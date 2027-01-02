// Instantánea de una sesión a medias: todo lo necesario para seguirla exactamente donde estaba
// (coches, neumáticos, agua, tiempo, mensajes y el estado de los generadores aleatorios).
import { Rng } from "./rng";
import type { Session, Car, SessionKind } from "./session";
import type { WeekendState } from "./weekend";
import type { WeatherState } from "./weather";
import type { Compound } from "./tyres";
import { origenDe, type Origen } from "./origen";

export interface SessionSnapshot {
  v: 1;
  kind: SessionKind;
  savedAt: number; // ms (Date.now)
  weekend: WeekendState;
  /** Dónde estaba la meta al guardarla (ver origen.ts). Las de antes del 31-12-2026 no lo llevan. */
  origen?: Origen;
  sess: Record<string, unknown>;
}

// campos de la sesión que se reconstruyen al crearla (o son referencias)
const SKIP_SESS = new Set([
  "opt", "track", "onEvent", "onLap", "timers", "sonda", "cars", "carsById", "sectorMs", "teamIdx", "teamCount",
  "N", "celdas", // salen del circuito, y con la meta en otro sitio puede haber un minisector más
  "_tyreEnv", "_yellowsPrunedAt", "_debrisPrunedAt",
  "_isRace", "_isY2027", "_isMo", "_activeAero", "_maxOvertake", "_partsTotalS", "_partsPrefixS", "_qualiEvoPart", "_qualiEvoT", "_qualiEvoVal",
  "_msMoScale", "_msXKm", "_msYKm", "_msRain",
  "_carPower", "_carEnergy", "_carFuelLap", "_carRough", "_carSqrtRough", "_carErsEff",
  "_carMsPace", "_carBasePower", "_carMoralK", "_carBallast", "_carAireSucio",
  "_fuelHalfMass", "_rubCached", "_rubGrip",
  "_carHasSu", "_carSuEa0", "_carSuEr0", "_carSuPen0",
  "_suWk0", "_suV0", "_suWk1", "_suV1",
  "_rainClock", "_rainAvg", "_rainMax",
  "_suEa", "_suEr", "_suPen", "_msT", "_msGrip", "_msHasSu", "_msTrim",
  "_onPos", "_latDt", "_latK", "_latKq", "_vStep0", "_obs",
  "rng", "weather", "water", "waterOff", "hidden", "parts", "breaks", "tRef", "secStart", "windAir", "setupK", "onTrack", "breatheMap", "drsTime", "moTime", "launchClear", "ersIn", "ersOut", "trimW", "cornerW", "neutralCap", "topTeam", "bandShare", "_cvDec", "_cvReact", "_meanAccess",
]);
// campos de cada coche que son referencias a otros objetos
const SKIP_CAR = new Set(["e", "d", "team", "tyres", "usedCompounds", "cross"]);
const CROSS_KEEP_LAPS = 6;

const rngState = (r: Rng) => (r as unknown as { s: number }).s;
const setRngState = (r: Rng, s: number) => { (r as unknown as { s: number }).s = s; };

/** JSON que conserva Infinity y NaN (JSON normal los convierte en null). */
export const replacer = (_k: string, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? (Number.isNaN(v) ? "__NaN" : v > 0 ? "__Inf" : "__-Inf") : v);
export const reviver = (_k: string, v: unknown) => (v === "__NaN" ? NaN : v === "__Inf" ? Infinity : v === "__-Inf" ? -Infinity : v);

// el historial del radar solo se dibuja: se guarda compacto (redondeado y sin lo que cae fuera de la vista)
// (conv al final: las partidas de antes no lo tienen y sus células salen convectivas, como eran)
const CELL_KEYS = ["x", "y", "vx", "vy", "sigma", "ax", "ang", "peak", "age", "life", "seed", "conv"] as const;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
function weatherOut(w: WeatherState) {
  const { rng, history, ...rest } = w;
  const hist = new Array(history.length);
  for (let i = 0; i < history.length; i++) {
    const f = history[i];
    const cells = f.cells;
    const outCells: number[][] = [];
    for (let j = 0; j < cells.length; j++) {
      const c = cells[j];
      if (Math.hypot(c.x, c.y) < 75) {
        outCells.push([
          r3(c.x), r3(c.y), r3(c.vx), r3(c.vy), r3(c.sigma), r3(c.ax),
          r3(c.ang), r3(c.peak), r3(c.age), r3(c.life), r3(c.seed), r3(c.conv ?? 1),
        ]);
      }
    }
    hist[i] = { clock: f.clock, drizzle: f.drizzle, dz: f.dz, c: outCells };
  }
  return { ...rest, hist, rngS: rngState(rng) };
}

function carOut(c: Car, N: number) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(c)) if (!SKIP_CAR.has(k)) o[k] = v;
  o.tyresId = c.tyres?.id ?? null;
  o.used = [...c.usedCompounds];
  // de los pasos por minisector solo hacen falta enteros los de las últimas vueltas (huecos e
  // intervalos); de las anteriores, el paso por meta, que usan la gráfica de huecos del muro y la
  // clasificación de una carrera suspendida
  const cross = c.cross;
  const from = Math.max(0, cross.length - N * CROSS_KEEP_LAPS);
  const arrLen = cross.length - from;
  const crossArr = new Array<number | null>(arrLen);
  for (let i = 0; i < arrLen; i++) {
    const x = cross[from + i];
    crossArr[i] = x === undefined ? null : r3(x);
  }
  const lineCount = Math.ceil(from / N);
  const crossLines = new Array<number | null>(lineCount);
  for (let L = 0; L < lineCount; L++) {
    const x = cross[L * N];
    crossLines[L] = x === undefined ? null : r3(x);
  }
  o.crossFrom = from;
  o.crossArr = crossArr;
  o.crossLines = crossLines;
  return o;
}

export function snapshotSession(sess: Session, st: WeekendState): string {
  const s: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sess)) if (!SKIP_SESS.has(k) && typeof v !== "function") s[k] = v;
  s.rngS = rngState(sess.rng);
  s.weather = weatherOut(sess.weather);
  s.water = Array.from(sess.water);
  s.waterOff = Array.from(sess.waterOff);
  s.cars = sess.cars.map((c) => carOut(c, sess.N));
  // la caché de perfiles de neumático se recalcula igual al volver (es una función pura): no se guarda
  const knowledge = Object.fromEntries(Object.entries(st.knowledge).map(([id, k]) => [id, { ...k, profile: {} }]));
  const snap: SessionSnapshot = { v: 1, kind: sess.kind, savedAt: Date.now(), weekend: { ...st, knowledge }, origen: origenDe(sess.track), sess: s };
  return JSON.stringify(snap, replacer);
}

export function parseSnapshot(raw: string): SessionSnapshot | null {
  try {
    const s = JSON.parse(raw, reviver) as SessionSnapshot;
    return s && s.v === 1 && s.weekend && s.sess ? s : null;
  } catch {
    return null;
  }
}

/** Tiempo y agua guardados, listos para crear la sesión. */
export function snapshotConditions(snap: SessionSnapshot): { weather: WeatherState; water: number[]; waterOff: number[] } {
  const w = snap.sess.weather as WeatherState & { rngS: number; hist?: { clock: number; drizzle: number; dz?: [number, number]; c: number[][] }[] };
  const rng = new Rng(1);
  setRngState(rng, w.rngS);
  const { rngS: _drop, hist, ...rest } = w;
  void _drop;
  const history = hist ? hist.map((f) => ({ clock: f.clock, drizzle: f.drizzle, dz: f.dz, cells: f.c.map((a) => Object.fromEntries(CELL_KEYS.map((k, i) => [k, a[i]])) as unknown as WeatherState["cells"][number]) })) : w.history;
  return { weather: { ...rest, history, rng } as WeatherState, water: snap.sess.water as number[], waterOff: snap.sess.waterOff as number[] };
}

/** Vuelca la instantánea sobre una sesión recién creada (con los mismos inscritos). */
export function applySnapshot(sess: Session, snap: SessionSnapshot) {
  const s = snap.sess;
  for (const [k, v] of Object.entries(s)) {
    if (k === "cars" || k === "weather" || k === "water" || k === "waterOff" || k === "rngS" || k === "N") continue;
    (sess as unknown as Record<string, unknown>)[k] = v;
  }
  sess.timers = [];
  if (!Array.isArray(sess.debris)) sess.debris = [];
  setRngState(sess.rng, s.rngS as number);
  for (const o of s.cars as Record<string, unknown>[]) {
    const c = sess.carById(o.id as number);
    for (const [k, v] of Object.entries(o)) {
      if (k === "tyresId" || k === "used" || k === "crossFrom" || k === "crossArr" || k === "crossLines") continue;
      (c as unknown as Record<string, unknown>)[k] = v;
    }
    c.tyres = o.tyresId ? c.e.sets.find((x) => x.id === o.tyresId) ?? null : null;
    c.usedCompounds = new Set(o.used as Compound[]);
    const cross: number[] = [];
    cross.length = o.crossFrom as number;
    // instantáneas antiguas: sin pasos por meta de las vueltas viejas
    ((o.crossLines as (number | null)[] | undefined) ?? []).forEach((x, L) => { if (x !== null && L * sess.N < cross.length) cross[L * sess.N] = x; });
    for (const x of o.crossArr as (number | null)[]) cross.push(x === null ? (undefined as unknown as number) : x);
    c.cross = cross;
  }
}
