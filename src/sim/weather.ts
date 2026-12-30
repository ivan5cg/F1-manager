// Tiempo dinámico y localizado.
// La lluvia son células que nacen, crecen, se desplazan con el viento en altura y se disipan. Cada tipo de día es una
// masa de aire: en una inestable (chubascos, el aire frío tras un frente frío) nacen tormentas, más con sol y por la
// tarde, y no donde acaba de llover; en una estable (llovizna, la lluvia de un frente cálido) solo hay lluvia
// estratiforme, débil y extensa, sin tormentas. Los frentes llegan por donde sopla el viento dominante del lugar y, al
// pasar, cambian la masa de aire: tras uno frío baja la temperatura, el viento rola con rachas, el cielo se abre y entran
// chubascos; un frente cálido trae horas de lluvia que empieza débil y va a más, y detrás deja aire templado y nubes.
// Ciclo de vida de una célula convectiva (30-60 min): nace pequeña y casi sin lluvia, crece en
// tamaño e intensidad (~30 % de su vida), madura y se disipa extendiéndose en lluvia débil. Las
// células nuevas brotan sobre todo en el frente de racha de las que ya llueven (tormentas
// multicelulares que se regeneran), y los sistemas organizados y los frentes nacen fuera del alcance
// del radar y entran por el borde: nada aparece hecho de la nada.
// Cada célula tiene forma elíptica (alargada por el viento o, en un frente, en banda), bordes
// irregulares y núcleos internos (ruido fractal que se mueve con ella y cambia con la edad): lo
// que ve el radar es exactamente lo que cae en cada punto del circuito. Hay células grandes (frentes, bandas) y pequeñas (chubascos de 0,3-1,2 km) que mojan
// solo una parte del circuito. La temperatura sigue el ciclo del día según el clima del lugar y
// la época, con sol y nubes. El radar ve el campo real; la previsión del equipo extrapola lo que
// ve con errores y no sabe qué células nacerán: de ahí la incertidumbre.
import { Rng, clamp } from "./rng";

export type Scenario = "seco" | "chubascos" | "frente" | "llovizna";
export const SCENARIO_NAMES: Record<Scenario, string> = {
  seco: "Estable",
  chubascos: "Chubascos",
  frente: "Frente de lluvia",
  llovizna: "Cubierto con llovizna",
};

export interface Climate {
  latitud: number;
  maxima: number; // °C media de máximas en esa época
  minima: number;
  dispersion: number; // desviación día a día
  sol: number; // calentamiento máximo del asfalto con sol (°C)
  viento: number; // km/h medio en superficie
  pequenas: number; // fracción de chubascos pequeños (muy localizados)
  pesos: Record<Scenario, number>;
  tardeConvectiva: number; // 0..1: cuánto se concentran las tormentas por la tarde
  celulasSeco?: number; // multiplica las células sueltas de un día seco (desierto: casi ninguna); 1 si no se da
  /** De dónde suelen venir los sistemas en esa época (grados, como la rosa de los vientos: 270 = del oeste). Sin él,
   *  de cualquier lado. */
  vientoDominante?: number;
  /** Desviación de un día a otro (grados); los frentes, que siguen la circulación general, la mitad. */
  vientoDispersion?: number;
}

export interface Cell {
  x: number; y: number; // km respecto al circuito
  vx: number; vy: number; // km/min
  sigma: number; // km (eje corto)
  ax: number; // alargamiento (eje largo / eje corto)
  ang: number; // orientación del eje largo (rad)
  peak: number; // mm/h
  age: number; life: number; // min
  seed: number; // textura propia
  /** 0: lluvia estratiforme (uniforme, sin núcleos); 1 o sin dar: convectiva (chubasco, tormenta). */
  conv?: number;
  /** Intensidad con la que nació, alrededor de la que oscila (se fija en su primer minuto). */
  p0?: number;
}

/** Banda de lluvia que llega al circuito (0, 0) dentro de `en` minutos y descarga unos `dura` minutos a `mmh` mm/h. */
export function bandaLluvia(w: WeatherState, r: { en: number; mmh: number; dura: number }, rng: Rng) {
  const ws = w.windSpeed / 60; // km/min
  const ux = Math.cos(w.windDir), uy = Math.sin(w.windDir), px = -uy, py = ux;
  const T = r.en;
  const dist = ws * T;
  // madura al llegar: GROW (0,3) < edad/vida < DECAY (0,55) mientras pasa
  const life = 4 * (T + r.dura);
  for (let lat = -14; lat <= 14; lat += 7) {
    w.cells.push({
      x: -ux * dist + px * lat + rng.gauss(0, 0.6), y: -uy * dist + py * lat + rng.gauss(0, 0.6),
      vx: ux * ws, vy: uy * ws,
      sigma: clamp((ws * r.dura) / 3, 1.2, 9), ax: 2.4, ang: w.windDir + Math.PI / 2 + rng.gauss(0, 0.1),
      peak: r.mmh * rng.range(0.95, 1.2) * (Math.abs(lat) > 10 ? 0.7 : 1),
      age: 0.42 * life - T, life, seed: rng.range(0, 1000),
    });
  }
}

/** Fotograma del radar: las células en un momento dado (dz: cuánto se ha desplazado la llovizna con el viento, km). */
export interface RadarFrame { clock: number; cells: Cell[]; drizzle: number; dz?: [number, number] }

export interface WeatherState {
  scenario: Scenario;
  clock: number; // minutos desde medianoche (hora local)
  cells: Cell[];
  windDir: number; // rad, hacia dónde sopla en altura
  windSpeed: number; // km/h en altura (mueve las células)
  surfaceWind: number;
  airT: number;
  trackT: number;
  high: number; // máxima del día
  low: number;
  cloud: number;
  baseCloud: number;
  drizzle: number;
  frontAt: number; // minuto del día en que el frente pasa por el circuito
  frontDist: number;
  /** Tipo de frente de un día «frente» (las partidas de antes no lo tienen: frío). */
  frontKind?: "frio" | "calido";
  /** Ya ha pasado por el circuito: la masa de aire ha cambiado. */
  frontPassed?: boolean;
  /** Anomalía de temperatura de la masa de aire (°C) y a la que tiende: −3 a −6 tras un frente frío. */
  massT?: number;
  massTarget?: number;
  /** Giro del viento en superficie respecto al de altura (rad) y al que tiende: rola al pasar un frente. */
  veer?: number;
  veerTarget?: number;
  /** Rachas que trae el paso de un frente (km/h), que se van calmando. */
  gustBoost?: number;
  /** Nubosidad a la que tiende el cielo (se cubre antes de un frente, se abre tras uno frío). */
  cloudAim?: number;
  /** Desplazamiento de la llovizna con el viento (km). */
  dz?: [number, number];
  climate: Climate;
  rng: Rng;
  history: RadarFrame[]; // últimos 30 min, un fotograma cada minuto (RADAR_KEEP)
}

/** Células nuevas por minuto en un día estable (por la convección de tarde, algo más): ~5 % de los días con un
 * chaparrón a la hora de la clasificación (el 1 % en el desierto y el 10 % en Singapur), `tiempo.ts`. */
const SECO_BIRTH = 0.0115;
const GROW = 0.3, DECAY = 0.55;
const smooth = (x: number) => x * x * (3 - 2 * x);
/** Intensidad relativa según la fase: casi nada al nacer, máxima en la madurez, se apaga al final. */
const envelope = (c: Cell) => {
  const p = c.age / c.life;
  if (p < 0 || p > 1) return 0;
  if (p < GROW) return Math.pow(smooth(p / GROW), 1.6);
  if (p > DECAY) return (1 - p) / (1 - DECAY);
  return 1;
};
/** Tamaño relativo: crece al desarrollarse y se extiende (más débil) al disiparse. */
const sizeFactor = (c: Cell) => {
  const p = clamp(c.age / c.life, 0, 1);
  if (p < GROW) return 0.35 + 0.65 * smooth(p / GROW);
  if (p > DECAY) return 1 + (0.3 * (p - DECAY)) / (1 - DECAY);
  return 1;
};

// ruido de valores 2D con varias octavas (determinista)
function hash(ix: number, iy: number, s: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export function fbm(x: number, y: number, s: number) {
  return 0.5 * vnoise(x, y, s) + 0.3 * vnoise(x * 2.07 + 5.3, y * 2.07 + 1.7, s + 17) + 0.2 * vnoise(x * 4.3 + 9.1, y * 4.3 + 3.3, s + 31);
}

/** Lluvia (mm/h) que deja una célula en el punto (x, y). */
export function cellRain(c: Cell, x: number, y: number): number {
  const dx = x - c.x, dy = y - c.y;
  // descarte rápido: fuera del alcance máximo de la célula (r² > 12 con el mayor tamaño posible)
  const reach = 3.5 * 1.3 * c.sigma * c.ax;
  if (dx * dx + dy * dy > reach * reach) return 0;
  const e = envelope(c);
  if (e <= 0) return 0;
  const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
  const sg = c.sigma * sizeFactor(c);
  const u = (dx * ca + dy * sa) / (sg * c.ax);
  const v = (-dx * sa + dy * ca) / sg;
  const r2 = u * u + v * v;
  if (r2 > 12) return 0;
  // el borde se apaga suave entre r² = 9 y 12 (antes se cortaba en seco: las células fuertes dejaban un anillo de
  // 0,1-0,3 mm/h en el radar)
  const edge = r2 > 9 ? smooth((12 - r2) / 3) : 1;
  // la textura va con la célula y cambia despacio con la edad
  const n = fbm(u * 1.6 + c.seed, v * 1.6 + c.age * 0.025, (c.seed * 1000) | 0);
  const rr = r2 * (0.5 + 0.95 * n); // bordes irregulares
  // detalle de ~1 km que viaja con la célula: la lluvia cambia de una curva a otra
  const n2 = fbm(dx * 0.9 + c.seed * 3.1, dy * 0.9 + c.age * 0.04, ((c.seed * 777) | 0) + 3);
  // la convectiva tiene núcleos (de 0,4 a ~3 veces la media); la estratiforme es casi uniforme
  const tex = c.conv === 0 ? (0.75 + 0.5 * n) * (0.8 + 0.4 * n2) : (0.4 + 1.7 * n * n) * (0.45 + 1.1 * n2);
  return c.peak * e * edge * Math.exp(-rr / 2) * tex;
}

/** Llovizna (mm/h) en (x, y): manchas de ~7 km que el viento arrastra (dz). */
export function drizzleAt(f: { drizzle: number; dz?: [number, number] }, x: number, y: number): number {
  if (f.drizzle <= 0) return 0;
  const [ox, oy] = f.dz ?? [0, 0];
  return f.drizzle * (0.4 + 1.2 * fbm((x - ox) * 0.15, (y - oy) * 0.15, 7));
}

export function rainAt(w: WeatherState, x: number, y: number): number {
  let r = drizzleAt(w, x, y);
  for (const c of w.cells) r += cellRain(c, x, y);
  return r;
}

/** Lluvia (mm/h) en un lote de puntos (km), precalculando constantes por célula una sola vez. */
export function rainAtBatch(w: WeatherState, xsKm: Float64Array, ysKm: Float64Array, out: Float64Array): { avg: number; max: number } {
  const n = xsKm.length;
  const cells = w.cells;
  const driz = w.drizzle;
  if (driz <= 0 && cells.length === 0) {
    out.fill(0);
    return { avg: 0, max: 0 };
  }
  if (driz > 0) {
    const ox = w.dz ? w.dz[0] : 0;
    const oy = w.dz ? w.dz[1] : 0;
    for (let i = 0; i < n; i++) {
      out[i] = driz * (0.4 + 1.2 * fbm((xsKm[i] - ox) * 0.15, (ysKm[i] - oy) * 0.15, 7));
    }
  } else {
    out.fill(0);
  }
  for (let j = 0; j < cells.length; j++) {
    const c = cells[j];
    const e = envelope(c);
    if (e <= 0) continue;
    const reach = 3.5 * 1.3 * c.sigma * c.ax;
    const reach2 = reach * reach;
    const cx = c.x, cy = c.y;
    const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
    const sg = c.sigma * sizeFactor(c);
    const sgAx = sg * c.ax;
    const s1 = (c.seed * 1000) | 0;
    const s2 = ((c.seed * 777) | 0) + 3;
    const a1 = c.age * 0.025;
    const a2 = c.age * 0.04;
    const seed = c.seed;
    const seed31 = seed * 3.1;
    const peakE = c.peak * e;
    const isStrat = c.conv === 0;
    for (let i = 0; i < n; i++) {
      const dx = xsKm[i] - cx, dy = ysKm[i] - cy;
      if (dx * dx + dy * dy > reach2) continue;
      const u = (dx * ca + dy * sa) / sgAx;
      const v = (-dx * sa + dy * ca) / sg;
      const r2 = u * u + v * v;
      if (r2 > 12) continue;
      const edge = r2 > 9 ? smooth((12 - r2) / 3) : 1;
      const n1 = fbm(u * 1.6 + seed, v * 1.6 + a1, s1);
      const rr = r2 * (0.5 + 0.95 * n1);
      const n2 = fbm(dx * 0.9 + seed31, dy * 0.9 + a2, s2);
      const tex = isStrat ? (0.75 + 0.5 * n1) * (0.8 + 0.4 * n2) : (0.4 + 1.7 * n1 * n1) * (0.45 + 1.1 * n2);
      out[i] += peakE * edge * Math.exp(-rr / 2) * tex;
    }
  }
  let sum = 0, mx = 0;
  for (let i = 0; i < n; i++) {
    const r = out[i];
    sum += r;
    if (r > mx) mx = r;
  }
  return { avg: sum / n, max: mx };
}

/** Lluvia en un fotograma guardado del radar. */
export function frameRainAt(f: RadarFrame, x: number, y: number): number {
  let r = drizzleAt(f, x, y);
  for (const c of f.cells) r += cellRain(c, x, y);
  return r;
}

/** Fotograma del radar con el estado de ahora (copia). */
export function radarFrame(w: WeatherState): RadarFrame {
  return { clock: w.clock, cells: w.cells.map((c) => ({ ...c })), drizzle: w.drizzle, dz: w.dz ? [w.dz[0], w.dz[1]] : undefined };
}

/** Nube que pone una célula en (x, y): crece y se deshace con ella. La misma para la simulación (sol y temperatura) y
 *  para el cielo del 3D, que así va al compás del radar. */
export function cellCloud(c: Cell, x: number, y: number): number {
  const s = Math.max(2, c.sigma * 2.5);
  const dx = x - c.x, dy = y - c.y;
  return 0.8 * Math.min(1, envelope(c) * 1.5) * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
}

function cloudAt(w: WeatherState, x: number, y: number): number {
  let c = w.baseCloud;
  for (const cell of w.cells) c += cellCloud(cell, x, y);
  return clamp(c, 0, 1);
}

/** Factor 0..1 de la convección según la hora (máximo a media tarde). */
function convection(clockMin: number) {
  const h = clockMin / 60;
  return Math.exp(-Math.pow((h - 16) / 2.6, 2));
}

/** Elevación solar relativa (0..1) según la hora. */
function sunFactor(clockMin: number) {
  const h = clockMin / 60;
  return clamp(Math.sin((Math.PI * (h - 6.5)) / 13), 0, 1);
}

/**
 * Calentamiento solar efectivo del asfalto (0..1): sigue al sol con ~1,2 h de inercia térmica (pico a las 14:15) y
 * retiene parte del calor acumulado al atardecer/noche (carreras nocturnas cálidas como Singapur o Baréin).
 */
function asphaltSun(clockMin: number) {
  const h = clockMin / 60;
  const direct = clamp(Math.sin((Math.PI * (h - 7.5)) / 13.5), 0, 1);
  const lag = h >= 15 && h <= 23 ? 0.24 * Math.exp(-Math.pow((h - 19.2) / 2.4, 2)) : 0;
  return clamp(direct + lag * (1 - direct), 0, 1);
}

/** Temperatura del aire "de cielo despejado" según la hora: mínima al alba, máxima a las 15:00. */
function diurnal(w: WeatherState) {
  const h = w.clock / 60;
  const f = h < 6 ? 0 : clamp(Math.sin((Math.PI * (h - 6)) / 18), 0, 1);
  return w.low + (w.high - w.low) * f;
}

/** Distancia a la que nacen los sistemas que llegan de lejos: fuera de la vista de 40 km del radar. */
const FAR = 66;

/**
 * Masa de aire en la que se está, según el tipo de día y el frente:
 * - estable: día seco; alguna célula débil y suelta por la tarde.
 * - chubascos: aire inestable; tormentas de tarde, más con sol.
 * - prefrontal: por delante de un frente frío; alguna célula suelta.
 * - postfrontal: aire frío tras el frente frío; chubascos sueltos que entran al abrirse el cielo.
 * - estrato: cubierto con llovizna; aire estable y saturado, solo lluvia estratiforme.
 * - antecalido: bajo la lluvia de un frente cálido que llega; estable, no nace nada.
 * - calido: sector cálido tras el frente cálido; nubes bajas y alguna mancha de llovizna.
 */
type Regimen = "estable" | "chubascos" | "prefrontal" | "postfrontal" | "estrato" | "antecalido" | "calido";
function regime(w: WeatherState): Regimen {
  if (w.scenario === "seco") return "estable";
  if (w.scenario === "chubascos") return "chubascos";
  if (w.scenario === "llovizna") return "estrato";
  if (w.frontKind === "calido") return w.frontPassed ? "calido" : "antecalido";
  return w.frontPassed ? "postfrontal" : "prefrontal";
}
/** ¿Nacen tormentas (convección) en esta masa de aire? */
const convective = (g: Regimen) => g === "estable" || g === "chubascos" || g === "prefrontal" || g === "postfrontal";
/** Células nuevas por minuto en cada masa de aire, antes de la hora del día y el sol (las convectivas). */
const BIRTH: Record<Regimen, number> = { estable: SECO_BIRTH, chubascos: 0.47, prefrontal: 0.03, postfrontal: 0.12, estrato: 0.07, antecalido: 0, calido: 0.03 };

/** Cuánto favorece la hora a las tormentas, según lo convectivas que sean las tardes del lugar. */
const diurnalConv = (cl: Climate, clock: number) => 1 - cl.tardeConvectiva + cl.tardeConvectiva * 1.8 * convection(clock);
/** Sol que llega al suelo (0,15..1): con el cielo cubierto no se calienta y no hay con qué formar tormentas. */
const insolation = (w: WeatherState) => 1 - 0.85 * clamp((w.baseCloud - 0.35) / 0.5, 0, 1);

/** Una célula convectiva madura que puede disparar otras en su frente de racha. */
function parentCell(w: WeatherState): Cell | null {
  const ok = w.cells.filter((c) => { const p = c.age / c.life; return c.conv !== 0 && p > GROW * 0.8 && p < 0.8 && c.peak > 2.5 && Math.hypot(c.x, c.y) < 45; });
  return ok.length ? ok[w.rng.int(0, ok.length - 1)] : null;
}

function spawnCell(w: WeatherState, mode: "upwind" | "inplace" | "front", reg: Regimen, along = 0, small = false, parent: Cell | null = null): Cell {
  const r = w.rng;
  const sp = w.windSpeed / 60;
  const ux = Math.cos(w.windDir), uy = Math.sin(w.windDir);
  const px = -uy, py = ux;
  const strat = !convective(reg);
  let dist: number, lat: number;
  if (mode === "upwind") { dist = r.range(FAR, FAR + 18); lat = r.range(-40, 40); }
  else if (mode === "front") { dist = w.frontDist + r.range(-4, 4); lat = along; }
  else if (parent) {
    // regeneración: la nueva célula brota en el frente de racha de la madre (delante y a un lado)
    const reach = parent.sigma * parent.ax;
    const fwd = r.range(0.6, 1.6) * reach, side = r.gauss(0, 1.1) * parent.sigma * 1.5;
    const pd = -(parent.x * ux + parent.y * uy), pl = parent.x * px + parent.y * py;
    dist = pd - fwd; lat = pl + side;
  }
  else if (small) { dist = r.range(-9, 9); lat = r.range(-9, 9); } // la convección local nace cerca
  else { dist = r.range(-18, 18); lat = r.range(-18, 18); }
  const dir = w.windDir + r.gauss(0, 0.15);
  const spd = sp * r.logn(0.15);
  let peak: number, sigma: number, life: number;
  // forma: los chubascos se alargan un poco con el viento; los frentes forman bandas; la lluvia estratiforme, manchas
  let ax = mode === "front" ? r.range(1.8, 3.2) : small ? r.range(1, 1.5) : r.range(1.1, 1.9);
  let ang = mode === "front" ? w.windDir + Math.PI / 2 + r.gauss(0, 0.15) : w.windDir + r.gauss(0, 0.4);
  if (strat && mode !== "front") { ax = r.range(1.5, 3); ang = r.range(0, Math.PI); }
  if (small) {
    peak = clamp(r.logn(0.7) * 12, 1, 70);
    sigma = r.range(0.5, 1.6);
    life = r.range(30, 60);
  } else {
    peak = reg === "chubascos" ? r.logn(0.7) * 9 : reg === "prefrontal" ? r.logn(0.5) * 7 : reg === "postfrontal" ? r.logn(0.6) * 6
      : reg === "calido" ? r.logn(0.4) * 0.8 : r.logn(0.4) * 2;
    sigma = mode === "front" ? r.range(3, 6) : r.range(1.5, 4.5);
    life = r.range(50, 120);
  }
  let age = 0;
  if (mode === "upwind") {
    // sistema organizado (multicelular) que viene de lejos: dura horas y llega ya formado; según
    // cuándo se cruce con el circuito, lo hará en plena madurez o ya deshaciéndose
    const travel = dist / Math.max(0.15, spd);
    life = Math.min(900, travel / r.range(0.18, 0.5));
    age = r.range(0.3, 0.36) * life;
  }
  if (parent) { // la madre le da algo de su fuerza y su movimiento
    peak = Math.max(peak, parent.peak * r.range(0.5, 1.1));
    if (!small) sigma = Math.min(sigma, parent.sigma);
  }
  return {
    x: -ux * dist + px * lat, y: -uy * dist + py * lat,
    vx: Math.cos(dir) * spd, vy: Math.sin(dir) * spd,
    sigma, ax, ang, peak: clamp(peak, 0.4, 50),
    age,
    life,
    seed: r.range(0, 1000),
    conv: strat ? 0 : 1,
  };
}

/** Distancia a la que nace la línea de un frente frío (fuera del radar) y lo que tarda en llegar. */
const FRONT_DIST = FAR + 10;
const frontTravel = (w: WeatherState) => FRONT_DIST / (w.windSpeed / 60);

/** Frente frío: una línea de lluvia intensa (convectiva, estrecha) con lluvia estratiforme detrás. */
function spawnFront(w: WeatherState) {
  const r = w.rng;
  const ux = Math.cos(w.windDir), uy = Math.sin(w.windDir);
  // (frontDist < 0: ya ha pasado y se aleja por el otro lado)
  const travel = Math.max(0, w.frontDist / (w.windSpeed / 60));
  // un frente dura muchas horas: llega maduro y sigue lloviendo un buen rato al pasar
  const lifeFor = (extra: number) => (travel + extra) / 0.28;
  for (let lat = -55; lat <= 55; lat += r.range(4, 8)) {
    const c = spawnCell(w, "front", "prefrontal", lat);
    c.peak = clamp(r.logn(0.55) * 5, 0.8, 25);
    c.life = lifeFor(r.range(40, 120));
    c.age = r.range(0.31, 0.36) * c.life;
    c.conv = 1;
    w.cells.push(c);
    // detrás de la línea activa, lluvia estratiforme más débil y extensa
    if (r.chance(0.6)) {
      const b = spawnCell(w, "front", "prefrontal", lat + r.range(-3, 3));
      const back = r.range(8, 16);
      b.x -= ux * back; b.y -= uy * back;
      b.sigma = r.range(5, 9); b.ax = r.range(1.5, 2.5);
      b.peak = clamp(r.logn(0.4) * 1.5, 0.3, 4);
      b.life = lifeFor(r.range(90, 180)); b.age = r.range(0.31, 0.36) * b.life;
      b.conv = 0;
      w.cells.push(b);
    }
  }
}

/** Frente cálido: un escudo de lluvia estratiforme de WARM_W km por delante de su línea en superficie, más débil cuanto
 *  más lejos de ella. Va más despacio que el viento en altura: en un punto llueve de 4 a 7 horas, primero débil y luego
 *  moderado, y para al pasar la línea. */
const WARM_W = 110;
const warmSpeed = (w: WeatherState) => clamp(0.6 * w.windSpeed, 15, 30) / 60; // km/min
/** Distancia de la línea cuando el borde del escudo asoma por el radar, y lo que tarda desde ahí en pasar. */
const WARM_LINE = FAR + 6 + WARM_W;
const warmLead = (w: WeatherState) => WARM_LINE / warmSpeed(w);

function spawnWarmFront(w: WeatherState, line: number) {
  const r = w.rng;
  const ux = Math.cos(w.windDir), uy = Math.sin(w.windDir), px = -uy, py = ux;
  const v = warmSpeed(w);
  const ROWS = 4;
  for (let k = 0; k < ROWS; k++) {
    const ahead = ((k + 0.5) * WARM_W) / ROWS;
    for (let lat = -75 + r.range(-8, 8); lat <= 75; lat += r.range(26, 34)) {
      const dist = line - ahead + r.gauss(0, 4);
      const life = (Math.max(0, dist + 25) / v + r.range(120, 240)) / 0.24;
      w.cells.push({
        x: -ux * dist + px * lat, y: -uy * dist + py * lat,
        vx: ux * v, vy: uy * v,
        sigma: r.range(9, 13), ax: r.range(2, 3), ang: w.windDir + Math.PI / 2 + r.gauss(0, 0.12),
        // de ~0,5 mm/h en el borde a ~2,5 junto a la línea (con el solape de las filas, 4-6 mm/h a ratos)
        peak: (0.45 + 2.1 * Math.pow(1 - k / ROWS, 1.6)) * r.logn(0.25),
        age: r.range(0.31, 0.33) * life, life,
        seed: r.range(0, 1000),
        conv: 0,
      });
    }
  }
}

/** El frente pasa por el circuito: cambia la masa de aire (temperatura, viento, nubes). */
function frontPasses(w: WeatherState) {
  const r = w.rng, cold = w.frontKind !== "calido";
  const hemi = w.climate.latitud < 0 ? -1 : 1;
  w.frontPassed = true;
  w.massTarget = cold ? -r.range(3, 6.5) : r.range(1.5, 3.5);
  // el viento rola: en el hemisferio norte a la derecha (de suroeste a oeste o noroeste), en el sur a la izquierda
  const turn = -hemi * (cold ? r.range(45, 90) : r.range(25, 45)) * Math.PI / 180;
  // tras un frente frío también gira algo el viento en altura: los chubascos de detrás llegan del noroeste
  const aloft = cold ? 0.4 * turn : 0;
  w.windDir += aloft;
  w.veerTarget = turn - aloft;
  w.gustBoost = cold ? r.range(12, 22) : r.range(3, 7);
  w.cloudAim = cold ? r.range(0.15, 0.4) : r.range(0.7, 0.9);
}

/** Hacia dónde sopla el viento en altura un día (rad): de donde suele venir en el lugar y la época, con su dispersión;
 *  los frentes, organizados por la circulación general, se desvían la mitad. */
function steeringDir(rng: Rng, cl: Climate, organized: boolean): number {
  if (cl.vientoDominante === undefined) return rng.range(0, 2 * Math.PI);
  const from = cl.vientoDominante + rng.gauss(0, (cl.vientoDispersion ?? 45) * (organized ? 0.5 : 1));
  return ((-90 - from) * Math.PI) / 180;
}

/**
 * Escala de los escenarios húmedos respecto a los pesos climáticos: las normales mensuales dan días con lluvia en 24 h,
 * no lluvia justo en la ventana de 90 min de carrera. Con 0,58 salen ~18-20 % de carreras mojadas (un poco más que el
 * ~12-15 % real, en vez del ~30 %).
 */
const WET_DAY_SCALE = 0.58;
export function pickScenario(rng: Rng, climate: Climate, prev?: Scenario): Scenario {
  // persistencia: el tiempo de un día se parece al del anterior
  if (prev && rng.chance(0.45)) return prev;
  const entries = Object.entries(climate.pesos).map(([k, v]) => [k, k === "seco" ? v : v * WET_DAY_SCALE]) as [Scenario, number][];
  return rng.weighted<Scenario>(entries);
}

/** Crea el tiempo de un día a la hora startMin (minutos locales). */
export function createDayWeather(rng: Rng, climate: Climate, scenario: Scenario, anomaly: number, startMin = 9 * 60): WeatherState {
  const wetDay = scenario !== "seco";
  const high = climate.maxima + anomaly - (wetDay ? 1.5 : 0) + rng.gauss(0, 0.8);
  const low = climate.minima + anomaly * 0.6 + rng.gauss(0, 0.8);
  const frontKind = scenario === "frente" ? (rng.chance(0.35) ? "calido" : "frio") : undefined;
  const w: WeatherState = {
    scenario,
    clock: startMin,
    cells: [],
    windDir: steeringDir(rng, climate, scenario === "frente"),
    windSpeed: rng.range(18, 50),
    surfaceWind: clamp(climate.viento * rng.logn(0.35), 2, 45),
    airT: 0, trackT: 0, high, low,
    cloud: 0,
    baseCloud: scenario === "seco" ? rng.range(0, 0.35) : scenario === "llovizna" ? rng.range(0.75, 0.95) : rng.range(0.25, 0.6),
    drizzle: scenario === "llovizna" ? rng.range(0, 0.3) : 0,
    // pasan a cualquier hora del día; un frente cálido llueve horas antes de pasar, así que se cuenta más tarde
    frontAt: frontKind === "calido" ? rng.range(12 * 60, 24 * 60) : rng.range(8 * 60, 20 * 60),
    frontDist: FRONT_DIST,
    frontKind,
    frontPassed: false,
    massT: 0, massTarget: 0, veer: 0, veerTarget: 0, gustBoost: 0,
    dz: [0, 0],
    climate,
    rng,
    history: [],
  };
  const reg = regime(w);
  const n = scenario === "chubascos" ? rng.int(2, 6) : scenario === "seco" ? rng.int(0, 2) : scenario === "llovizna" ? rng.int(2, 4) : frontKind === "frio" ? rng.int(1, 3) : 0;
  const dryCells = climate.celulasSeco ?? 1;
  for (let i = 0; i < n; i++) {
    if (scenario === "seco" && dryCells < 1 && !rng.chance(dryCells)) continue;
    const up = rng.chance(0.5);
    const c = spawnCell(w, up ? "upwind" : "inplace", reg, 0, convective(reg) && rng.chance(climate.pequenas * 0.5));
    if (scenario === "seco") { c.peak *= 0.4; c.x *= 1.8; c.y *= 1.8; }
    if (!up) c.age = rng.range(0, c.life * 0.7);
    w.cells.push(c);
  }
  // el frente ya está en camino (o ha pasado) al empezar: donde esté ahora
  if (frontKind === "frio" && w.frontAt - startMin < frontTravel(w)) {
    w.frontDist = (w.windSpeed / 60) * (w.frontAt - startMin); spawnFront(w); w.frontDist = FRONT_DIST;
  }
  if (frontKind === "calido" && w.frontAt - startMin < warmLead(w)) spawnWarmFront(w, warmSpeed(w) * (w.frontAt - startMin));
  if (frontKind && w.frontAt <= startMin) {
    // ya ha pasado: la masa de aire es la de detrás (y las rachas del paso se han ido calmando)
    frontPasses(w);
    w.massT = w.massTarget; w.veer = w.veerTarget; w.baseCloud = w.cloudAim ?? w.baseCloud;
    w.gustBoost = (w.gustBoost ?? 0) * Math.exp(-(startMin - w.frontAt) / 40);
  }
  w.cloud = cloudAt(w, 0, 0);
  w.airT = diurnal(w) + (w.massT ?? 0);
  w.trackT = w.airT + climate.sol * 1.15 * (1 - 0.85 * w.cloud) * asphaltSun(w.clock) + 1.5;
  w.history = [radarFrame(w)];
  return w;
}

/**
 * Avanza el tiempo dtMin minutos. Las células se mueven y envejecen de forma continua, pero todo lo que tira del azar
 * (nacimientos, cambios de intensidad, viento, llovizna) y las temperaturas se resuelve al cumplirse cada minuto del
 * reloj. Así el tiempo de un día es el mismo se avance a pasos de 5 s (en sesión) o de 1 min (al recrear el día para la
 * sesión siguiente): una tormenta que se ve llegar al final de los libres sigue ahí al empezar la clasificación.
 */
export function stepWeather(w: WeatherState, dtMin: number, recordHistory = true): void {
  let rem = dtMin;
  while (rem > 1e-9) {
    const next = Math.floor(w.clock + 1e-7) + 1;
    const d = Math.min(rem, next - w.clock);
    w.clock += d;
    for (const c of w.cells) {
      c.x += c.vx * d;
      c.y += c.vy * d;
      c.age += d;
    }
    // la llovizna se mueve con el viento (algo más despacio que en altura)
    const dzs = (0.8 * w.windSpeed * d) / 60, dz = w.dz ?? [0, 0];
    w.dz = [dz[0] + Math.cos(w.windDir) * dzs, dz[1] + Math.sin(w.windDir) * dzs];
    rem -= d;
    if (w.clock >= next - 1e-7) { w.clock = next; weatherMinute(w, recordHistory); }
  }
}

/** Lo que cambia con cada minuto del reloj (w.clock ya es el minuto nuevo, entero). */
function weatherMinute(w: WeatherState, recordHistory = true): void {
  const r = w.rng;
  const cl = w.climate;
  const prevClock = w.clock - 1;
  // la intensidad oscila (±5 % por minuto) alrededor de la de nacimiento, unos ±15 % y nunca más de un 60 %: sin
  // volver, en las células que duran horas (un frente cálido, la llovizna) se iba por las nubes (de 2 a 15 mm/h en un día
  // de llovizna)
  for (const c of w.cells) {
    const p0 = (c.p0 ??= c.peak);
    c.peak = clamp(c.peak * Math.exp(r.gauss(0, 0.05) - 0.06 * Math.log(c.peak / p0)), Math.max(0.3, p0 * 0.6), Math.min(50, p0 * 1.6));
  }
  // fuera quedan las que han acabado su vida y las lejanas que se alejan; las lejanas que vienen hacia el circuito
  // (las de un día estable nacen hasta a ~170 km) siguen su camino
  w.cells = w.cells.filter((c) => c.age < c.life && (Math.hypot(c.x, c.y) < 140 || c.x * c.vx + c.y * c.vy < 0));
  // frentes: nacen fuera del radar para pasar por el circuito a frontAt; el cielo se cubre en las horas de antes
  if (w.scenario === "frente") {
    const warm = w.frontKind === "calido";
    const spawnAt = w.frontAt - (warm ? warmLead(w) : frontTravel(w));
    if (prevClock < spawnAt && w.clock >= spawnAt) { if (warm) spawnWarmFront(w, WARM_LINE); else spawnFront(w); }
    if (!w.frontPassed && w.clock >= w.frontAt) frontPasses(w);
    if (!w.frontPassed && w.frontAt - w.clock < (warm ? 300 : 150)) w.cloudAim = warm ? 0.95 : 0.75;
  }
  // nacimientos según la masa de aire; las tormentas, además, según la hora y el sol
  const reg = regime(w);
  const conv = convective(reg);
  // (en un día estable, la poca convección que hay es de tarde: donde las tardes no son tormentosas, casi ninguna)
  let rate = BIRTH[reg] * (reg === "estable" ? (cl.celulasSeco ?? 1) * (0.55 + 0.6 * cl.tardeConvectiva) : 1);
  if (conv) rate *= diurnalConv(cl, w.clock) * insolation(w);
  // tras el frente frío, los chubascos llegan cuando el cielo se ha abierto (de media hora a hora y media después)
  if (reg === "postfrontal") rate *= smooth(clamp((w.clock - w.frontAt - 30) / 60, 0, 1));
  if (r.chance(rate)) {
    const small = conv && r.chance(cl.pequenas);
    // la mayoría de las tormentas brota junto a una que ya llueve (frente de racha); si no, nace sola
    const parent = conv && r.chance(0.6) ? parentCell(w) : null;
    const c = parent ? spawnCell(w, "inplace", reg, 0, small, parent) : spawnCell(w, small || r.chance(0.5) ? "inplace" : "upwind", reg, 0, small);
    if (reg === "estable") { c.peak *= 0.4; c.x *= 1.8; c.y *= 1.8; }
    // donde acaba de llover el aire se ha enfriado y es estable: no nace ahí una tormenta suelta (sí en el borde, desde
    // la madre)
    if (!(conv && !parent && rainAt(w, c.x, c.y) > 0.3)) w.cells.push(c);
  }
  // incluso en días estables puede saltar un chubasco aislado por la tarde, si hay sol
  if (reg === "estable" && r.chance(0.004 * cl.pequenas * convection(w.clock) * cl.tardeConvectiva * 3 * insolation(w))) {
    w.cells.push(spawnCell(w, "inplace", reg, 0, true));
  }
  if (w.scenario === "llovizna") {
    w.drizzle = clamp(w.drizzle + r.gauss(0, 0.07) - 0.01 * (w.drizzle - 0.35), 0, 1.4);
  }
  w.windDir += r.gauss(0, 0.01);
  w.surfaceWind = clamp(w.surfaceWind + r.gauss(0, 0.5) - 0.02 * (w.surfaceWind - cl.viento), 2, 45);
  w.baseCloud = clamp(w.baseCloud + r.gauss(0, 0.02) + (w.cloudAim === undefined ? 0 : (w.cloudAim - w.baseCloud) / 45), 0, 1);
  // la masa de aire nueva llega en media hora larga; el viento rola en unos minutos; las rachas se calman en una hora
  w.massT = (w.massT ?? 0) + ((w.massTarget ?? 0) - (w.massT ?? 0)) / (w.frontKind === "calido" ? 45 : 25);
  w.veer = (w.veer ?? 0) + ((w.veerTarget ?? 0) - (w.veer ?? 0)) / 10;
  if (w.gustBoost) w.gustBoost *= Math.exp(-1 / 40);

  w.cloud = cloudAt(w, 0, 0);
  const rainHere = rainAt(w, 0, 0);
  const airEq = diurnal(w) + (w.massT ?? 0) - 3.5 * Math.min(1, rainHere / 4) - 2 * w.cloud * sunFactor(w.clock);
  w.airT += (airEq - w.airT) / 12;
  const trackEq = w.airT + cl.sol * 1.15 * (1 - 0.85 * w.cloud) * asphaltSun(w.clock) + 1.5 - (rainHere > 0.2 ? 3 + 4 * Math.min(1, rainHere / 5) : 0);
  w.trackT += (trackEq - w.trackT) / 9;
  // radar: un fotograma cada minuto, los últimos 30 (se omite en previsiones outlook())
  if (recordHistory) {
    w.history.push(radarFrame(w));
    if (w.history.length > RADAR_KEEP) w.history.shift();
  }
}

/** Fotogramas del radar que se guardan: uno por minuto, los últimos 30 min y el del minuto en curso. */
export const RADAR_KEEP = 31;

/**
 * El radar en un instante t entre dos fotogramas (a.clock ≤ t ≤ b.clock). Entre minutos las células solo se mueven y
 * envejecen (el azar actúa al cumplirse cada minuto, weatherMinute), así que el campo de t sale exacto de las células de
 * a; solo su intensidad y la llovizna, que cambian al cumplirse el minuto, pasan suaves de a a b. Las que nacen en b lo
 * hacen casi sin lluvia (o fuera de la vista) y las que desaparecen ya se habían apagado: nada salta.
 */
export function frameBetween(a: RadarFrame, b: RadarFrame, t: number): RadarFrame {
  const gap = b.clock - a.clock;
  const f = gap > 1e-9 ? clamp((t - a.clock) / gap, 0, 1) : 1;
  const d = t - a.clock;
  // la semilla identifica la célula (redondeada: las partidas guardadas la guardan con tres decimales)
  const key = (c: Cell) => Math.round(c.seed * 1000);
  const peakB = new Map(b.cells.map((c) => [key(c), c.peak]));
  const cells = a.cells.map((c) => {
    const pb = peakB.get(key(c));
    return { ...c, x: c.x + c.vx * d, y: c.y + c.vy * d, age: c.age + d, peak: pb === undefined ? c.peak : c.peak + (pb - c.peak) * f };
  });
  const dz: [number, number] | undefined = a.dz && b.dz ? [a.dz[0] + (b.dz[0] - a.dz[0]) * f, a.dz[1] + (b.dz[1] - a.dz[1]) * f] : a.dz;
  return { clock: t, cells, drizzle: a.drizzle + (b.drizzle - a.drizzle) * f, dz };
}

/** Viento en superficie en este momento (km/h y hacia dónde sopla), con rachas: rola y arrecia al pasar un frente. */
export function windNow(w: WeatherState): { speed: number; dir: number; gust: number } {
  const gust = 0.75 + 0.6 * fbm(w.clock * 0.9, 3.3, 41); // rachas: cambian en un par de minutos
  return { speed: (w.surfaceWind + (w.gustBoost ?? 0)) * gust, dir: w.windDir + (w.veer ?? 0), gust };
}

/** Evaporación (mm/s): más con asfalto caliente, viento y sol. */
export function evaporation(w: WeatherState): number {
  return 2.2e-5 * (1 + (w.trackT - 20) / 15) * (1 + w.surfaceWind / 20) * (1 - 0.5 * w.cloud);
}

/**
 * Agua en un tramo de pista (mm). La lluvia la sube; el drenaje la baja, deprisa cuando hay agua
 * estancada y despacio con la pista solo húmeda (el agua que queda en la textura del asfalto),
 * y la evaporación remata el secado. Equilibrio con lluvia sostenida: 1 mm/h → 0,38 mm,
 * 3,6 mm/h → 0,93 mm, 10 mm/h → 1,75 mm, 20 mm/h → 2,6 mm. Con 4 mm/h la pista pasa de seca a
 * "de intermedios" en un par de minutos.
 */
export function waterStep(d: number, rain: number, dtS: number, evap: number): number {
  const dd = (1.62 * rain) / 3600 - 8e-4 * d - 1e-3 * d * d - (d > 0 ? evap : 0);
  return clamp(d + dd * dtS, 0, 4);
}

export interface Forecast {
  horizons: number[];
  prob: number[]; // prob. de lluvia > 0,3 mm/h en algún punto del circuito
  p50: number[];
  p90: number[];
}

/** Previsión por conjunto: extrapola las células visibles con errores. pts: puntos del circuito (km). */
export function forecast(w: WeatherState, quality: number, rng: Rng, members = 30, horizons = [0, 5, 10, 15, 20, 25, 30, 40, 50, 60], pts: [number, number][] = [[0, 0]]): Forecast {
  const res: number[][] = horizons.map(() => []);
  const err = 1.4 - quality / 100;
  // centro y radio de los puntos del circuito (para descartar células lejanas)
  const cx0 = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy0 = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const span = Math.max(...pts.map((p) => Math.hypot(p[0] - cx0, p[1] - cy0)));
  for (let m = 0; m < members; m++) {
    const dDir = rng.gauss(0, 0.2 * err);
    const dSpd = rng.logn(0.18 * err);
    const cells = w.cells.map((c) => {
      const ang = Math.atan2(c.vy, c.vx) + dDir;
      const sp = Math.hypot(c.vx, c.vy) * dSpd;
      // el meteorólogo no sabe cuánto durará cada célula: su vida tiene error
      return { ...c, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, peak: c.peak * rng.logn(0.45 * err), life: c.age + (c.life - c.age) * rng.logn(0.5 * err) };
    });
    horizons.forEach((h, k) => {
      // cada célula se mueve una vez por horizonte (no una por punto) y solo cuentan las que alcanzan el circuito
      const moved = cells.filter((c) => c.age + h <= c.life).map((c) => ({ ...c, x: c.x + c.vx * h, y: c.y + c.vy * h, age: c.age + h }))
        .filter((c) => { const reach = 3.5 * 1.3 * c.sigma * c.ax + span; return (c.x - cx0) ** 2 + (c.y - cy0) ** 2 < reach * reach; });
      let rmax = 0;
      for (const [px, py] of pts) {
        let r = w.drizzle * rng.logn(0.3);
        for (const c of moved) r += cellRain(c, px, py);
        rmax = Math.max(rmax, r);
      }
      res[k].push(rmax);
    });
  }
  // lo que aún no existe: el meteorólogo conoce la masa de aire, la hora y el sol (y sabe si ya ha pasado el frente)
  const g = regime(w);
  const BG: Record<Regimen, number> = { estable: 0.02, chubascos: 0.16, prefrontal: 0.05, postfrontal: 0.12, estrato: 0.22, antecalido: 0.05, calido: 0.06 };
  const bg = BG[g] * (convective(g) ? diurnalConv(w.climate, w.clock + 20) * insolation(w) : 1);
  return {
    horizons,
    prob: res.map((arr, k) => {
      const f = Math.min(1, horizons[k] / 40);
      return clamp((arr.filter((x) => x > 0.3).length / members) * (1 - bg * f) + bg * f, 0, 1);
    }),
    p50: res.map((arr) => [...arr].sort((a, b) => a - b)[Math.floor(members / 2)]),
    p90: res.map((arr) => [...arr].sort((a, b) => a - b)[Math.floor(members * 0.9)]),
  };
}
