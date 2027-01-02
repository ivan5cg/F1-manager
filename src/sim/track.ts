// Geometría del circuito + simulación cuasiestática de vuelta (masa puntual con aerodinámica).
// De la curvatura sale la velocidad límite en cada punto; con pasadas de aceleración y frenada
// se obtiene el perfil de velocidad. De ahí salen las sensibilidades de cada minisector a la
// adherencia, la potencia, la resistencia y la masa, que usa el simulador de carrera.

import { zonaGarajes, type ZonaGarajes } from "./cajones";
import { PERALTES, type Peralte } from "./peraltes";

export interface CarParams {
  mass: number; // kg (coche + piloto + combustible)
  power: number; // W
  cdA: number; // m²
  clA: number; // m²
  mu: number; // coeficiente de adherencia neumático-asfalto
  rho: number; // densidad del aire
}

// Coche de referencia 2026: 768 kg mínimos + ~22 kg de combustible. Mitad de potencia eléctrica.
export const REF_CAR: CarParams = { mass: 790, power: 740000, cdA: 1.4, clA: 3.3, mu: 1.75, rho: 1.18 };
export const MIN_MASS = 768;

export interface Minisector {
  i: number;
  /**
   * Si la meta cae dentro de una celda de la rejilla, el primer minisector y el último son sus dos trozos: comparten lo
   * que describe la celda (velocidad, zonas, viento, agua) y se reparten lo que se suma (tiempo, energía). `parte` es la
   * fracción de la celda que toca a cada uno y `sigue` marca el primero, que continúa el último de la vuelta anterior.
   */
  parte?: number;
  sigue?: true;
  s0: number; // inicio (m)
  s1: number;
  sector: number; // 0,1,2
  /** tiempo de referencia con la adherencia relativa de la tabla GRIP_GRID */
  tByGrip: number[];
  dPower: number; // s por +1 % de potencia
  dDrag: number; // s por -1 % de resistencia
  dMass: number; // s por +1 kg
  throttle: number; // fracción de tiempo a fondo
  energyF: number; // energía de neumáticos delanteros (fracción de la vuelta)
  energyR: number;
  cornerSens: number; // cuánto depende de la adherencia (0..1, relativo)
  aero: number; // parte del agarre en curva que viene de la carga aerodinámica (0..1): lo que se pierde en aire sucio
  hx: number; hy: number; // dirección de marcha media, pesada por la velocidad² (donde más pesa el aire): para el viento
  vAvg: number; // velocidad media (km/h)
  vMin: number; // velocidad mínima (km/h): la de la curva del minisector
  /** Reparto de lo que depende del agarre entre curva lenta, media y rápida (suma 1), según vMin. */
  band: [number, number, number];
  overtake: number; // 0 = no se adelanta; >0 dificultad inversa (zona de frenada)
  drs: boolean;
  drsDetect: boolean;
  /** Aero activa 2026: recta habilitada para Modo X (baja resistencia) y punto único de detección del Modo Adelantamiento. */
  xZone: boolean;
  moDetect: boolean;
  x: number; y: number; // punto medio para el tiempo/radar
}

export interface Track {
  id: string;
  name: string;
  car: CarParams; // coche de referencia calibrado para este circuito
  def: any;
  laps: number;
  length: number;
  ds: number;
  xs: Float64Array; ys: Float64Array; // trazado remuestreado
  vref: Float64Array; // velocidad de referencia (m/s)
  curv: Float64Array;
  ms: Minisector[];
  msOfPoint: Int32Array;
  /** Celdas de la rejilla: tantas como minisectores, o una menos si la meta parte una (ver `limitesMs`). */
  celdas: number;
  /** Metros de la meta al ancla de la rejilla. */
  rejilla: number;
  /**
   * Boxes. `zona`: dónde están los garajes (null en un circuito sin datos). `boca`: metros antes de la entrada en los que
   * el carril ya va separado de la pista, y desde ella no se puede entrar (0 si se separan en la propia entrada).
   * `fila`: metros antes de la salida en los que se para el primero de la fila con bandera roja (25). Hace falta donde la
   * línea de salida acaba mucho después del semáforo: sin ella, la fila esperaría sobre la pista o dentro del túnel (Yas Marina).
   */
  pit: { entry: number; exit: number; boca: number; fila: number; laneLength: number; limit: number; zona: ZonaGarajes | null };
  abrasiveness: number;
  refLap: number;
  /** Urbano (Mónaco, Singapur, Bakú, Las Vegas): sin escapatorias y, sin anchura real, más estrecho. */
  street: boolean;
  /** Grado urbano: 0 permanente, 0.5 semiurbano (Madrid, Melbourne, Montreal, Miami), 1 urbano puro. */
  urban: number;
  /** Media anchura media de la pista (m). */
  wReal: number;
  /** Anchura en cada punto `ds`, como proporción de la media (media anchura = wReal · wr). */
  wr: Float32Array;
  /**
   * Trazada ideal en cada punto `ds`, como fracción de la media anchura de ese punto (positivo: a la derecha en el
   * sentido de la marcha). Por fuera antes y después de la curva, por dentro en el vértice.
   */
  line: Float32Array;
  /**
   * Lado del interior de la próxima curva (mirando INSIDE_AHEAD m por delante, pesando más la más cercana): +1 derecha,
   * −1 izquierda, 0 si no hay curva que valga (recta larga). Es por donde se tira el que adelanta.
   */
  inside: Int8Array;
  /**
   * Escapatoria por fuera de la curva en cada punto (m de grava o asfalto antes de las barreras): la misma que dibuja el
   * 3D. En los urbanos, 0 (muro). Decide en qué acaba un error: aquí un susto, allí el fondo roto o las barreras.
   */
  runoff: Float32Array;
  /** Metros desde la meta hasta la línea de salida. 0 si son la misma línea (campo «salida» del circuito). */
  salida: number;
  /** Distancia (m) desde la línea de salida hasta la primera frenada fuerte (para no dejar coches «fantasma» dentro de T1). */
  t1Dist: number;
  /** Curvas de frenada, en el orden de la vuelta (de `vref`): ver `Curva`. */
  curvas: Curva[];
}

/**
 * Una curva de frenada sacada del perfil de velocidad de referencia: dónde empieza a frenar, el vértice (velocidad
 * mínima) y la salida (donde ha recuperado el 60 % de lo perdido), en metros desde la meta. `r` es el radio de la
 * trazada en el vértice (m) e `interior`, el lado de dentro (+1 derecha, −1 izquierda).
 */
export interface Curva { frena: number; vertice: number; salida: number; vMax: number; vMin: number; r: number; interior: number }

/**
 * Curvas con al menos CV_DROP m/s de frenada: mínimos de `vref` en ±40 m (bloque 2 de PLAN-REALISMO-EN-PISTA.md). La
 * frenada empieza en la velocidad más alta antes del vértice, buscando hacia atrás hasta caer CV_DROP m/s por debajo
 * de ella (un valle menor no es una curva: en una chicane o en las Lesmo, la frenada es la de la primera parte). Dos
 * vértices con la misma frenada son una sola curva (el primero). La salida, donde recupera el 60 % de lo perdido o
 * donde vuelve a frenar. El radio y el lado salen del primer vértice tras la frenada (en una chicane, el que decide
 * quién va por dentro): el primer pico de curvatura que llega a la mitad del máximo de la curva.
 */
const CV_DROP = 8;
export function curvasDe(vref: ArrayLike<number>, curv: ArrayLike<number>, ds: number, length: number): Curva[] {
  const v = vref, n = v.length, out: Curva[] = [];
  const at = (i: number) => v[((i % n) + n) % n];
  const kAt = (i: number) => curv[((i % n) + n) % n];
  const win = Math.max(1, Math.round(40 / ds));
  for (let i = 0; i < n; i++) {
    let min = true;
    for (let k = 1; k <= win && min; k++) if (at(i - k) < v[i] || at(i + k) <= v[i]) min = false;
    if (!min) continue;
    let j = i, top = i;
    while (j > i - n / 2 && at(j - 1) >= at(top) - CV_DROP) { j--; if (at(j) > at(top)) top = j; }
    const vMax = at(top);
    if (vMax - v[i] < CV_DROP) continue;
    if (out.length && Math.abs(out[out.length - 1].frena - (((top * ds) % length) + length) % length) < 1) continue;
    let e = i;
    while (e < i + n / 2 && at(e) - v[i] < 0.6 * (vMax - v[i]) && !(at(e) > v[i] + 3 && at(e + 1) < at(e) - 0.3)) e++;
    // el primer vértice: el primer pico de curvatura (desde la frenada hasta 15 m tras la velocidad mínima) que llega a
    // la mitad del máximo
    const end = i + Math.round(15 / ds);
    let kMax = 0;
    for (let k = top; k <= end; k++) kMax = Math.max(kMax, Math.abs(kAt(k)));
    let k0 = kAt(i);
    for (let k = top; k <= end; k++) {
      if (Math.abs(kAt(k)) < 0.5 * kMax) continue;
      let p = k;
      while (p < end && Math.abs(kAt(p + 1)) >= Math.abs(kAt(p))) p++;
      k0 = kAt(p);
      break;
    }
    const wrap = (x: number) => ((x % length) + length) % length;
    out.push({ frena: wrap(top * ds), vertice: i * ds, salida: wrap(e * ds), vMax, vMin: v[i], r: 1 / Math.max(1e-4, Math.abs(k0)), interior: k0 > 0 ? -1 : 1 });
  }
  // y si la meta cae entre los dos vértices, el primero es el último de la lista
  if (out.length > 1 && Math.abs(out[out.length - 1].frena - out[0].frena) < 1) out.shift();
  return out;
}

/** Grado urbano de un circuito: 1 urbano puro, 0.5 semiurbano, 0 permanente. */
export function urbanLevel(def: any): number {
  if (def?.urbano === true) return 1;
  if (def?.urbano === "semi") return 0.5;
  if (typeof def?.urbano === "number") return Math.max(0, Math.min(1, def.urbano));
  return def?.entorno ? 1 : 0;
}

function runoffProfile(curv: Float64Array, ds: number, urban: number): Float32Array {
  const n = curv.length, out = new Float32Array(n);
  const scale = Math.max(0, 1 - urban);
  if (scale <= 0) return out;
  const nk = new Float32Array(n);
  for (let i = 0; i < n; i++) nk[i] = Math.tanh(curv[i] / 0.011);
  const wide = blurLap(blurLap(nk, Math.round(110 / ds), n), Math.round(110 / ds), n);
  const sw = blurLap(wide, Math.round(40 / ds), n);
  for (let i = 0; i < n; i++) out[i] = Math.max(0, Math.min(26, (Math.abs(sw[i]) - 0.1) * 60)) * scale;
  return out;
}

const INSIDE_AHEAD = 180;
function insideSide(curv: Float64Array, ds: number): Int8Array {
  const n = curv.length, out = new Int8Array(n), w = Math.round(INSIDE_AHEAD / ds);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = 0; k < w; k++) acc += curv[(i + k) % n] * (1 - k / w);
    // curvatura > 0 = a izquierdas: el interior es la izquierda (lado negativo)
    out[i] = Math.abs(acc * ds) < 0.15 ? 0 : acc > 0 ? -1 : 1;
  }
  return out;
}

/** Media móvil circular (ventana de 2·win + 1 puntos). */
function blurLap(src: ArrayLike<number>, win: number, n: number): Float32Array {
  const out = new Float32Array(n);
  const at = (k: number) => src[((k % n) + n) % n];
  let acc = 0;
  for (let k = -win; k <= win; k++) acc += at(k);
  for (let i = 0; i < n; i++) { out[i] = acc / (2 * win + 1); acc += at(i + win + 1) - at(i - win); }
  return out;
}

/** Trazada ideal a partir de la curvatura (curvatura > 0 = a izquierdas): ver `Track.line`. */
function racingLine(curv: Float64Array, ds: number): Float32Array {
  const n = curv.length;
  const nk = new Float32Array(n);
  for (let i = 0; i < n; i++) nk[i] = Math.tanh(curv[i] / 0.011);
  const narrow = blurLap(nk, Math.round(24 / ds), n), wide = blurLap(blurLap(nk, Math.round(110 / ds), n), Math.round(110 / ds), n);
  let line = new Float32Array(n);
  for (let i = 0; i < n; i++) line[i] = -0.6 * Math.max(-1, Math.min(1, 1.7 * narrow[i] - 1.9 * wide[i]));
  line = blurLap(blurLap(line, Math.round(18 / ds), n), Math.round(18 / ds), n);
  return line;
}

/** Anchura de la pista: la real por punto (campo «ancho», 256 muestras por vuelta) o, si no hay, la de por defecto. */
function widthProfile(def: any, n: number, ds: number, urban: number): { wReal: number; wr: Float32Array } {
  const an: number[] | undefined = def.ancho;
  let wr = new Float32Array(n).fill(1), wReal = 6.5 - 1.5 * urban;
  if (an) {
    const lerpLap = (a: number[], f: number) => { const x = f * a.length, i0 = Math.floor(x); return a[i0 % a.length] + (a[(i0 + 1) % a.length] - a[i0 % a.length]) * (x - i0); };
    wReal = an.reduce((a, b) => a + b, 0) / an.length / 2;
    for (let i = 0; i < n; i++) wr[i] = Math.max(0.65, Math.min(1.6, lerpLap(an, i / n) / 2 / wReal));
    wr = blurLap(wr, Math.round(20 / ds), n);
  }
  return { wReal, wr };
}

export const GRIP_GRID = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1];

function catmullRom(pts: number[][], samplesPerSeg: number): number[][] {
  const out: number[][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    // centrípeta (alpha = 0.5) para evitar bucles
    const d = (a: number[], b: number[]) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-6;
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < samplesPerSeg; k++) {
      const t = t1 + ((t2 - t1) * k) / samplesPerSeg;
      const L = (a: number[], b: number[], ta: number, tb: number) => {
        const w = (t - ta) / (tb - ta);
        return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
      };
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  return out;
}

function resample(pts: number[][], ds: number) {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const n = Math.round(total / ds);
  const step = total / n;
  const xs = new Float64Array(n), ys = new Float64Array(n);
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = k * step;
    while (cum[j + 1] < s) j++;
    const a = pts[j], b = pts[(j + 1) % pts.length];
    const w = (s - cum[j]) / (cum[j + 1] - cum[j]);
    xs[k] = a[0] + (b[0] - a[0]) * w;
    ys[k] = a[1] + (b[1] - a[1]) * w;
  }
  return { xs, ys, length: total, ds: step };
}

function curvature(xs: Float64Array, ys: Float64Array, ds: number, smoothM = 16): Float64Array {
  const n = xs.length;
  const k = new Float64Array(n);
  const w = Math.max(2, Math.round(9 / ds)); // ~9 m a cada lado
  for (let i = 0; i < n; i++) {
    const a = (i - w + n) % n, b = (i + w) % n;
    const h1 = Math.atan2(ys[i] - ys[a], xs[i] - xs[a]);
    const h2 = Math.atan2(ys[b] - ys[i], xs[b] - xs[i]);
    let dh = h2 - h1;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    k[i] = dh / (w * ds);
  }
  // suavizado
  // suavizado: aproxima la trazada de carrera, más abierta que la línea central
  const out = new Float64Array(n);
  const sw = Math.max(2, Math.round(smoothM / ds));
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -sw; j <= sw; j++) s += k[(i + j + n) % n];
    out[i] = s / (2 * sw + 1);
  }
  return out;
}

export interface LapSimResult {
  v: Float64Array;
  ax: Float64Array;
  ay: Float64Array;
  time: number;
  dt: Float64Array; // tiempo en cada tramo ds
}

interface LapSimBuffers { vmaxLat: Float64Array; vf: Float64Array; vb: Float64Array; dt: Float64Array }

const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Pendiente longitudinal dh/ds suavizada y acotada a [-0.16, 0.16] desde el perfil de relieve del circuito. */
function slopeProfile(def: any, n: number, ds: number): Float32Array {
  const out = new Float32Array(n);
  const rel: number[] | undefined = def?.relieve?.m;
  if (!rel?.length) return out;
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / n) * rel.length;
    const i0 = Math.floor(x);
    h[i] = rel[i0 % rel.length] + (rel[(i0 + 1) % rel.length] - rel[i0 % rel.length]) * (x - i0);
  }
  const hs = blurLap(h, Math.max(1, Math.round(18 / ds)), n);
  for (let i = 0; i < n; i++) {
    const sl = (hs[(i + 1) % n] - hs[(i - 1 + n) % n]) / (2 * ds);
    out[i] = Math.max(-0.16, Math.min(0.16, sl));
  }
  return out;
}

/** Perfil de peralte (rad) por punto ds a partir de `def.peraltes` o src/sim/peraltes.ts, con las mismas rampas suaves que el 3D. */
function bankProfile(def: any, n: number, ds: number): Float32Array {
  const out = new Float32Array(n);
  const list: readonly Peralte[] | undefined = def?.peraltes ?? PERALTES[def?.id];
  if (!list?.length) return out;
  const L = n * ds;
  for (const bk of list) {
    const rp = bk.ramp ?? 45;
    const len = ((bk.s1 - bk.s0) % L + L) % L;
    if (len <= 0) continue;
    for (let i = 0; i < n; i++) {
      const u = (((i * ds - bk.s0) % L) + L) % L;
      if (u <= len) {
        out[i] += bk.angle * sstep(0, rp, u) * (1 - sstep(len - rp, len, u));
      }
    }
  }
  return out;
}

function lapSimRun(
  curv: Float64Array,
  ds: number,
  car: CarParams,
  buf: LapSimBuffers,
  gripScale?: ((i: number) => number) | number,
  needAccel = false,
  slope?: Float32Array,
  bank?: Float32Array,
): { time: number; dt: Float64Array; v: Float64Array; ax?: Float64Array; ay?: Float64Array } {
  const n = curv.length;
  const g = 9.81;
  const mass = car.mass, mg = mass * g, rho = car.rho, clA = car.clA, cdA = car.cdA;
  const rr = 0.012 * mg, power = car.power, baseMu = car.mu;
  const fixedScale = typeof gripScale === "number" ? gripScale : gripScale ? 0 : 1;
  const fnScale = typeof gripScale === "function" ? gripScale : null;
  const vmaxLat = buf.vmaxLat, vf = buf.vf, vb = buf.vb, dt = buf.dt;

  for (let i = 0; i < n; i++) {
    const kAbs = Math.abs(curv[i]);
    const m = baseMu * (fnScale ? fnScale(i) : fixedScale);
    const bEff = bank && curv[i] !== 0 ? bank[i] * Math.sign(curv[i]) : 0;
    if (bEff === 0) {
      const R = 1 / (kAbs > 1e-5 ? kAbs : 1e-5);
      const den = 1 - (m * rho * clA * R) / (2 * mass);
      vmaxLat[i] = den <= 0.02 ? 110 : Math.min(110, Math.sqrt((m * g * R) / den));
    } else {
      const cosB = Math.cos(bEff), sinB = Math.sin(bEff);
      const num = g * (m * cosB + sinB);
      const den = kAbs * (cosB - m * sinB) - (m * rho * clA) / (2 * mass);
      vmaxLat[i] = num <= 0 ? 10 : den <= 1e-5 ? 110 : Math.min(110, Math.sqrt(num / den));
    }
  }

  // pasada hacia delante (aceleración), dos vueltas para cerrar el ciclo
  let v = 30;
  for (let lap = 0; lap < 2; lap++) {
    for (let i = 0; i < n; i++) {
      const vm = vmaxLat[i];
      if (v > vm) v = vm;
      vf[i] = v;
      const m = baseMu * (fnScale ? fnScale(i) : fixedScale);
      const df = 0.5 * rho * clA * v * v;
      const kAbs = Math.abs(curv[i]);
      const bEff = bank && curv[i] !== 0 ? bank[i] * Math.sign(curv[i]) : 0;
      let fric: number;
      let normal: number;
      if (bEff === 0) {
        normal = mg + df;
        const ayMax = (m * normal) / mass;
        const ay = v * v * kAbs;
        const r = ay < ayMax ? ay / ayMax : 1;
        fric = r < 1 ? Math.sqrt(1 - r * r) : 0;
      } else {
        const cosB = Math.cos(bEff), sinB = Math.sin(bEff);
        normal = Math.max(0.2 * mg, mg * cosB + df + mass * v * v * kAbs * sinB);
        const Fy = Math.abs(mass * v * v * kAbs * cosB - mg * sinB);
        const maxFy = Math.max(1, m * normal);
        const r = Fy < maxFy ? Fy / maxFy : 1;
        fric = r < 1 ? Math.sqrt(1 - r * r) : 0;
      }
      const traction = m * 0.6 * normal * fric; // eje trasero ~ 60 % de la carga tracción
      const pDrive = power / (v > 5 ? v : 5);
      const drive = pDrive < traction ? pDrive : traction;
      const drag = 0.5 * rho * cdA * v * v + rr;
      const sl = slope ? slope[i] : 0;
      const a = (drive - drag) / mass - g * sl;
      const vn2 = v * v + 2 * a * ds;
      v = Math.sqrt(vn2 > 1 ? vn2 : 1);
    }
  }
  // pasada hacia atrás (frenada)
  v = vf[0];
  for (let lap = 0; lap < 2; lap++) {
    for (let i = n - 1; i >= 0; i--) {
      const vi = vf[i];
      if (v > vi) v = vi;
      vb[i] = v;
      const m = baseMu * (fnScale ? fnScale(i) : fixedScale);
      const df = 0.5 * rho * clA * v * v;
      const kAbs = Math.abs(curv[i]);
      const bEff = bank && curv[i] !== 0 ? bank[i] * Math.sign(curv[i]) : 0;
      let fric: number;
      let normal: number;
      if (bEff === 0) {
        normal = mg + df;
        const ayMax = (m * normal) / mass;
        const ay = v * v * kAbs;
        const r = ay < ayMax ? ay / ayMax : 1;
        fric = r < 1 ? Math.sqrt(1 - r * r) : 0;
      } else {
        const cosB = Math.cos(bEff), sinB = Math.sin(bEff);
        normal = Math.max(0.2 * mg, mg * cosB + df + mass * v * v * kAbs * sinB);
        const Fy = Math.abs(mass * v * v * kAbs * cosB - mg * sinB);
        const maxFy = Math.max(1, m * normal);
        const r = Fy < maxFy ? Fy / maxFy : 1;
        fric = r < 1 ? Math.sqrt(1 - r * r) : 0;
      }
      const brake = m * normal * fric * 0.97;
      const drag = 0.5 * rho * cdA * v * v;
      const sl = slope ? slope[i] : 0;
      const a = Math.max(0.5, (brake + drag) / mass + g * sl);
      v = Math.sqrt(v * v + 2 * a * ds);
    }
  }
  let time = 0;
  if (needAccel) {
    const ax = new Float64Array(n), ay = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const v0 = vb[i], v1 = vb[i + 1 === n ? 0 : i + 1];
      const vm = (v0 + v1) * 0.5;
      const dti = ds / (vm > 1 ? vm : 1);
      dt[i] = dti;
      time += dti;
      ax[i] = (v1 * v1 - v0 * v0) / (2 * ds);
      ay[i] = v0 * v0 * curv[i];
    }
    return { v: vb, ax, ay, time, dt };
  }
  for (let i = 0; i < n; i++) {
    const v0 = vb[i], v1 = vb[i + 1 === n ? 0 : i + 1];
    const vm = (v0 + v1) * 0.5;
    const dti = ds / (vm > 1 ? vm : 1);
    dt[i] = dti;
    time += dti;
  }
  return { v: vb, time, dt };
}

/** Simulación cuasiestática de vuelta. gripScale: array opcional de multiplicadores locales de mu. */
export function lapSim(
  curv: Float64Array,
  ds: number,
  car: CarParams,
  gripScale?: (i: number) => number,
  slope?: Float32Array,
  bank?: Float32Array,
): LapSimResult {
  const n = curv.length;
  const buf: LapSimBuffers = {
    vmaxLat: new Float64Array(n),
    vf: new Float64Array(n),
    vb: new Float64Array(n),
    dt: new Float64Array(n),
  };
  const res = lapSimRun(curv, ds, car, buf, gripScale, true, slope, bank);
  return { v: res.v, ax: res.ax!, ay: res.ay!, time: res.time, dt: res.dt };
}

/**
 * Tipo de curva por su velocidad mínima: lenta por debajo de ~110-140 km/h, rápida por encima de ~190-230 km/h y media
 * entre medias (con transiciones suaves para que un minisector no salte de un tipo a otro).
 */
export function cornerBand(vMinKmh: number): [number, number, number] {
  const slow = Math.min(1, Math.max(0, (140 - vMinKmh) / 30));
  const fast = Math.min(1, Math.max(0, (vMinKmh - 190) / 40));
  return [slow, Math.max(0, 1 - slow - fast), fast];
}

/** Lo que se busca en cada celda de la rejilla: ver `Minisector`. */
export interface Zona { throttle: number; vAvg: number; overtake: number; drs: boolean; drsDetect: boolean; xZone: boolean; moDetect: boolean }

/** Límites (en puntos del eje, desde el ancla) de las `N` celdas de la rejilla. */
const celdasDe = (n: number, N: number) => Array.from({ length: N + 1 }, (_, k) => Math.round((k * n) / N));

/**
 * Zonas de adelantamiento, rectas y puntos de detección. Se buscan en celdas de unos 150 m contadas desde un punto fijo
 * del trazado, el ancla, a `ancla` puntos de la meta. Si se contaran desde la meta, al moverla
 * (scripts/reconstruccion/trasladar-meta.ts) una frenada podría perderse o salir dos veces.
 */
function zonasDe(base: LapSimResult, curvas: Curva[], ds: number, N: number, ancla: number): Zona[] {
  const n = base.v.length, celdas = celdasDe(n, N);
  const punto = (p: number) => (((p + ancla) % n) + n) % n;
  const zonas: Zona[] = Array.from({ length: N }, () => ({ throttle: 0, vAvg: 0, overtake: 0, drs: false, drsDetect: false, xZone: false, moDetect: false }));
  const celdaDe = new Int32Array(n);
  for (let k = 0; k < N; k++) {
    let t = 0, fondo = 0;
    for (let p = celdas[k]; p < celdas[k + 1]; p++) {
      const i = punto(p);
      celdaDe[i] = k;
      t += base.dt[i];
      if (base.ax[i] > -0.5 && Math.abs(base.ay[i]) < 8) fondo += base.dt[i];
    }
    zonas[k].throttle = fondo / t;
    zonas[k].vAvg = ((celdas[k + 1] - celdas[k]) * ds) / Math.max(0.01, t) * 3.6;
  }
  // Zonas de adelantamiento: celda con frenada fuerte desde alta velocidad.
  for (let k = 0; k < N; k++) {
    let vmax = 0, vmin = 999;
    for (let p = celdas[k]; p < celdas[k + 1]; p++) {
      const v = base.v[punto(p)];
      vmax = Math.max(vmax, v);
      vmin = Math.min(vmin, v);
    }
    // recta previa: tiempo a fondo en las dos celdas anteriores
    const prev = zonas[(k - 1 + N) % N], prev2 = zonas[(k - 2 + N) % N];
    const straight = (prev.throttle + prev2.throttle) / 2;
    const drop = (vmax - vmin) * 3.6;
    if (drop > 80 && straight > 0.55) zonas[k].overtake = Math.min(1, (drop - 60) / 180) * straight;
  }
  // Recuperar frenadas fuertes de `curvas` que caen a caballo entre dos celdas de 150 m
  // (p. ej. Les Combes y Bus Stop en Spa, T3 en Spielberg, T1/T15 en Sepang, T1/T12 en Austin)
  const straightWin = Math.max(1, Math.round(300 / ds));
  for (const c of curvas) {
    const drop = (c.vMax - c.vMin) * 3.6;
    if (drop <= 100) continue;
    const iFrena = Math.floor(c.frena / ds) % n;
    let thrT = 0, totT = 0;
    for (let j = 1; j <= straightWin; j++) {
      const idx = (iFrena - j + n) % n;
      totT += base.dt[idx];
      if (base.ax[idx] > -0.5 && Math.abs(base.ay[idx]) < 8) thrT += base.dt[idx];
    }
    const straight = totT > 0 ? thrT / totT : 0;
    if (straight > 0.55) {
      const score = Math.min(1, (drop - 60) / 180) * straight;
      const mi = celdaDe[Math.floor(c.vertice / ds) % n];
      if (score > zonas[mi].overtake) zonas[mi].overtake = score;
    }
  }
  // DRS: los dos tramos más largos a fondo
  const runs: { start: number; len: number }[] = [];
  let k = 0;
  while (k < N) {
    if (zonas[k].throttle > 0.85) {
      let j = k;
      while (j < N && zonas[j].throttle > 0.85) j++;
      runs.push({ start: k, len: j - k });
      k = j;
    } else k++;
  }
  // une la recta que cruza el ancla
  if (runs.length > 1 && runs[0].start === 0 && runs[runs.length - 1].start + runs[runs.length - 1].len === N) {
    const last = runs.pop()!;
    runs[0] = { start: last.start, len: last.len + runs[0].len };
  }
  runs.sort((a, b) => b.len - a.len);
  for (const r of runs.slice(0, 2)) {
    for (let j = 0; j < r.len; j++) zonas[(r.start + j) % N].drs = true;
    zonas[(r.start - 1 + N) % N].drsDetect = true;
  }
  // Aero activa 2026 (Modo X): todas las rectas rápidas donde se va mayormente a fondo (no solo las 2 zonas DRS)
  for (let i = 0; i < N; i++) {
    if (zonas[i].drs || (zonas[i].throttle > 0.72 && zonas[i].vAvg > 180)) zonas[i].xZone = true;
  }
  // Modo Adelantamiento 2026: un único punto de detección por vuelta (antes de la recta principal / final de vuelta)
  const mainDetect = runs[0] ? (runs[0].start - 1 + N) % N : N - 1;
  zonas[mainDetect].moDetect = true;
  return zonas;
}

/**
 * Límites de los minisectores, en puntos desde la meta: los de las `C` celdas de la rejilla, contadas desde el ancla, más
 * la propia meta. La vuelta tiene que empezar en un minisector: si la meta cae dentro de una celda, la parte en dos y hay
 * `C + 1`. Así ninguna zona se corre. `primera` es la celda en la que empieza la vuelta, y `desde`, dónde empieza cada
 * celda a partir de ella (la partida, en negativo) y dónde acaba la última.
 */
export function limitesMs(n: number, C: number, ancla: number): { lim: number[]; primera: number; desde: number[] } {
  const celdas = celdasDe(n, C), p = (((-ancla) % n) + n) % n; // la meta, desde el ancla
  let primera = 0;
  while (celdas[primera + 1] <= p) primera++;
  const desde = Array.from({ length: C + 1 }, (_, k) => celdas[(primera + k) % C] + (primera + k >= C ? n : 0) - p);
  return { lim: [0, ...desde.slice(1).filter((x) => x < n), n], primera, desde };
}

/**
 * Minisectores en los que empiezan el segundo y el tercer sector: los de los tercios de la rejilla, para que las líneas de
 * cronometraje tampoco se muevan con la meta. Si la meta se ha ido más allá de una de ellas, los tercios de la vuelta.
 */
export function iniciosSector(C: number, primera: number): [number, number] {
  const a = Math.ceil(C / 3), b = Math.ceil((2 * C) / 3), s1 = (a - primera + C) % C, s2 = (b - primera + C) % C;
  return s1 > 0 && s1 < s2 ? [s1, s2] : [a, b];
}

export function buildTrack(def: any): Track {
  const raw: number[][] = def.puntos.map((p: number[]) => [p[0] * (def.escala ?? 1), p[1] * (def.escala ?? 1)]);
  // trazados densos (datos reales): sin spline; los ligeros (a mano) se suavizan con Catmull-Rom
  let spacing = 0;
  for (let i = 1; i < raw.length; i++) spacing += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
  spacing /= raw.length;
  const dense = spacing < 15 ? raw : catmullRom(raw, 40);
  const { xs, ys, length, ds } = resample(dense, 3);
  // `suavizado` (m) lo escribe trasladar-meta.ts al pasar un trazado ligero a denso: la curvatura tiene que ser la misma
  const curv = curvature(xs, ys, ds, def.suavizado ?? (spacing < 15 ? 22 : 12));
  const n = xs.length;
  const slope = slopeProfile(def, n, ds);
  const bank = bankProfile(def, n, ds);
  const aero = def.aero ?? { cl: 1, cd: 1 };
  // calibración: la adherencia del coche de referencia se ajusta para que la vuelta ideal
  // (mejor coche, neumático blando nuevo, poco combustible) se acerque a la pole real
  // (+0,8: lo que la pole real tarda de más que esa vuelta ideal: ritmo de clasificación, piloto, goma de la vuelta de
  // salida; medido con el banco de scripts/auditoria). `poleObjetivo` es la pole real; `poleAjuste`, lo que hay que
  // corregir en cada circuito para que la pole simulada (mediana en seco) caiga ahí: lo calibra
  // scripts/auditoria/calibra-pole.mjs
  const target = (def.poleObjetivo ?? 80) + 0.8 + (def.poleAjuste ?? 0);
  let lo = 1.0, hi = 3.0;
  let car: CarParams = { ...REF_CAR, clA: REF_CAR.clA * aero.cl, cdA: REF_CAR.cdA * aero.cd };
  const buf: LapSimBuffers = {
    vmaxLat: new Float64Array(n),
    vf: new Float64Array(n),
    vb: new Float64Array(n),
    dt: new Float64Array(n),
  };
  for (let it = 0; it < 22; it++) {
    const mid = (lo + hi) / 2;
    const t = lapSimRun(curv, ds, { ...car, mu: mid }, buf, undefined, false, slope, bank).time;
    if (t > target) lo = mid; else hi = mid;
  }
  car = { ...car, mu: (lo + hi) / 2 };
  const baseBuf: LapSimBuffers = {
    vmaxLat: buf.vmaxLat,
    vf: buf.vf,
    vb: new Float64Array(n),
    dt: new Float64Array(n),
  };
  const base = lapSimRun(curv, ds, car, baseBuf, undefined, true, slope, bank) as LapSimResult;
  def.minisectores = Math.max(18, Math.round(length / 150));
  const N = def.minisectores as number;
  const msOfPoint = new Int32Array(n), celdaDe = new Int32Array(n); // la celda, contada desde la de la meta
  const curvas = curvasDe(base.v, curv, ds, length);
  // `rejilla` (m): de la meta al ancla de la rejilla, en el sentido de la marcha (negativo: el ancla queda antes). Lo
  // escribe trasladar-meta.ts
  const ancla = Math.round((def.rejilla ?? 0) / ds);
  const zonas = zonasDe(base, curvas, ds, N, ancla), { lim, primera, desde: bounds } = limitesMs(n, N, ancla);
  const M = lim.length - 1, [sector2, sector3] = iniciosSector(N, primera);
  for (let k = 0; k < M; k++) for (let i = lim[k]; i < lim[k + 1]; i++) { msOfPoint[i] = k; celdaDe[i] = k % N; }

  const sumMs = (dt: Float64Array) => {
    const out = new Array(N).fill(0);
    for (let i = 0; i < n; i++) out[celdaDe[i]] += dt[i];
    return out;
  };
  const tGrid = GRIP_GRID.map((gs) => sumMs(lapSimRun(curv, ds, car, buf, gs, false, slope, bank).dt));
  const t0 = tGrid[GRIP_GRID.indexOf(1.0)];
  const tPow = sumMs(lapSimRun(curv, ds, { ...car, power: car.power * 1.01 }, buf, undefined, false, slope, bank).dt);
  const tDrag = sumMs(lapSimRun(curv, ds, { ...car, cdA: car.cdA * 0.99 }, buf, undefined, false, slope, bank).dt);
  const tMass = sumMs(lapSimRun(curv, ds, { ...car, mass: car.mass + 10 }, buf, undefined, false, slope, bank).dt);
  const tG = sumMs(lapSimRun(curv, ds, car, buf, 1.01, false, slope, bank).dt);

  // energía de neumáticos: delantero ~ lateral + frenada, trasero ~ lateral + tracción
  const eF = new Array(N).fill(0), eR = new Array(N).fill(0), thr = new Array(N).fill(0);
  for (let i = 0; i < n; i++) {
    const v = base.v[i];
    const lat = Math.abs(base.ay[i]) * v * base.dt[i];
    const lon = base.ax[i] * v * base.dt[i];
    const k = celdaDe[i];
    eF[k] += lat * 0.55 + Math.max(0, -lon) * 0.6;
    eR[k] += lat * 0.45 + Math.max(0, lon) * 1.0 + Math.max(0, -lon) * 0.4;
    // a fondo: aceleración positiva y casi sin curva
    if (base.ax[i] > -0.5 && Math.abs(base.ay[i]) < 8) thr[k] += base.dt[i];
  }
  // carga aerodinámica frente a peso en las curvas de cada minisector (ponderado por el tiempo en curva)
  const aeroW = new Array(N).fill(0), aeroT = new Array(N).fill(0), vMin = new Array(N).fill(999);
  const hxW = new Array(N).fill(0), hyW = new Array(N).fill(0), hW = new Array(N).fill(0);
  const aeroFrac = (v: number) => { const df = 0.5 * car.rho * car.clA * v * v; return df / (car.mass * 9.81 + df); };
  for (let i = 0; i < n; i++) {
    const k = celdaDe[i];
    vMin[k] = Math.min(vMin[k], base.v[i]);
    if (Math.abs(base.ay[i]) > 8) { aeroW[k] += aeroFrac(base.v[i]) * base.dt[i]; aeroT[k] += base.dt[i]; }
    const j = (i + 1) % n, dx = xs[j] - xs[i], dy = ys[j] - ys[i], dl = Math.hypot(dx, dy) || 1;
    const wgt = base.v[i] * base.v[i] * base.dt[i];
    hxW[k] += (dx / dl) * wgt; hyW[k] += (dy / dl) * wgt; hW[k] += wgt;
  }
  const totF = eF.reduce((a, b) => a + b, 0), totR = eR.reduce((a, b) => a + b, 0);
  const totE = (totF + totR) / 2;

  const ms: Minisector[] = [];
  const gSens = t0.map((t, k) => t - tG[k]);
  const maxSens = Math.max(...gSens.map((s, k) => s / t0[k]));
  for (let k = 0; k < N; k++) {
    const mid = (Math.floor((bounds[k] + bounds[k + 1]) / 2) + n) % n, zona = zonas[(primera + k) % N];
    ms.push({
      i: k,
      s0: lim[k] * ds,
      s1: lim[k + 1] * ds,
      sector: k < sector2 ? 0 : k < sector3 ? 1 : 2,
      tByGrip: tGrid.map((row) => row[k]),
      dPower: t0[k] - tPow[k],
      dDrag: t0[k] - tDrag[k],
      dMass: (tMass[k] - t0[k]) / 10,
      throttle: thr[k] / t0[k],
      energyF: eF[k] / totE,
      energyR: eR[k] / totE,
      cornerSens: gSens[k] / t0[k] / maxSens,
      aero: aeroT[k] > 0 ? aeroW[k] / aeroT[k] : aeroFrac(vMin[k]),
      hx: hW[k] ? hxW[k] / hW[k] : 0, hy: hW[k] ? hyW[k] / hW[k] : 0,
      vAvg: ((bounds[k + 1] - bounds[k]) * ds) / Math.max(0.01, t0[k]) * 3.6,
      vMin: vMin[k] * 3.6,
      band: cornerBand(vMin[k] * 3.6),
      overtake: zona.overtake,
      drs: zona.drs,
      drsDetect: zona.drsDetect,
      xZone: zona.xZone,
      moDetect: zona.moDetect,
      x: xs[mid],
      y: ys[mid],
    });
  }
  if (M > N) {
    // la meta parte una celda: se reparte por tiempo lo que se suma. La detección es donde empieza la celda
    const c = ms[0];
    let t = 0;
    for (let i = 0; i < lim[1]; i++) t += base.dt[i];
    let total = t;
    for (let i = lim[N]; i < n; i++) total += base.dt[i];
    const trozo = (parte: number): Minisector => ({
      ...c, parte, tByGrip: c.tByGrip.map((x) => x * parte), dPower: c.dPower * parte, dDrag: c.dDrag * parte, dMass: c.dMass * parte,
      energyF: c.energyF * parte, energyR: c.energyR * parte,
    });
    ms[0] = { ...trozo(t / total), sigue: true, drsDetect: false, moDetect: false };
    ms.push({ ...trozo(1 - t / total), i: N, s0: lim[N] * ds, s1: lim[M] * ds, sector: 2 });
  }
  // calle de boxes: longitud para que la pérdida neta en carrera (con parada de 2,4 s y tramo saltado a ~1,07× pole) sea la del circuito
  const pitLim = def.boxes.limite / 3.6;
  let tPortion = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds;
    if (s >= length - def.boxes.entrada || s < def.boxes.salida) tPortion += base.dt[i];
  }
  const laneLength = (def.boxes.perdida - 2.4 + tPortion * 1.07) * pitLim;
  const urban = urbanLevel(def);
  const street = urban >= 1;
  const { wReal, wr } = widthProfile(def, n, ds, urban);
  // primera frenada fuerte desde la salida (aceleración < -12 m/s² o curva cerrada tras los primeros 80 m)
  let t1Dist = 330;
  const salida: number = def.salida ?? 0;
  const i0 = Math.round((salida + 80) / ds), i1 = Math.min(n - 1, Math.round((salida + 900) / ds));
  for (let i = i0; i < i1; i++) {
    if (base.ax[i] < -12 || Math.abs(curv[i]) > 0.008) { t1Dist = i * ds - salida; break; }
  }
  return {
    id: def.id,
    car,
    def,
    name: def.nombre,
    laps: def.vueltas,
    length,
    ds,
    xs, ys,
    vref: base.v,
    curv,
    ms,
    msOfPoint,
    celdas: N,
    rejilla: ancla * ds,
    pit: { entry: length - def.boxes.entrada, exit: def.boxes.salida, boca: def.boxes.boca ?? 0, fila: def.boxes.fila ?? 25, laneLength, limit: pitLim, zona: zonaGarajes(def.id, length, length - def.boxes.entrada, def.boxes.salida, def.boxes.salidaLenta) },
    abrasiveness: def.abrasividad,
    refLap: base.time,
    street, urban, wReal, wr,
    line: racingLine(curv, ds),
    inside: insideSide(curv, ds),
    runoff: runoffProfile(curv, ds, urban),
    salida,
    t1Dist,
    curvas,
  };
}

/** Tiempo del minisector para una adherencia relativa dada (interpolado en la rejilla). */
export function msTimeAtGrip(m: Minisector, grip: number): number {
  const g = GRIP_GRID;
  if (grip <= g[0]) return m.tByGrip[0] * (1 + (g[0] - grip) * 2);
  if (grip >= g[g.length - 1]) {
    const n = g.length - 1;
    const slope = (m.tByGrip[n] - m.tByGrip[n - 1]) / (g[n] - g[n - 1]);
    return m.tByGrip[n] + slope * (grip - g[n]);
  }
  const idx = Math.min(g.length - 2, Math.floor((grip - g[0]) / 0.05));
  const w = (grip - g[idx]) / (g[idx + 1] - g[idx]);
  return m.tByGrip[idx] * (1 - w) + m.tByGrip[idx + 1] * w;
}
