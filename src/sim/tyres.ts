// Modelo de neumáticos por eje (delantero / trasero).
// Cada eje tiene temperatura de carcasa (lenta) y de superficie (rápida), desgaste de banda,
// graining (reversible) y ampollas (permanentes). La adherencia sale de la ventana de
// temperatura, el desgaste (con "precipicio"), el agua en pista y esos daños.
//
// Graining: la goma de la superficie, demasiado fría (rígida) para lo que se le pide, desliza en vez
// de agarrar y se rasga en rollitos que se quedan pegados encima de la banda. Hace falta frío Y
// deslizamiento: pista verde (sin goma), aire sucio que hace deslizar el tren delantero, apretar con
// el neumático aún frío. Se limpia sola cuando la banda trabaja caliente y con carga (el asfalto se
// lleva los rollitos), pero esa goma ya no vuelve: cuesta banda.
// Ampollas: la banda se calienta por dentro más deprisa de lo que puede soltar el calor (la goma
// aísla) y los volátiles del compuesto forman bolsas de gas que revientan y arrancan trozos. Mandan la
// temperatura de la banda (superficie más carcasa) en los picos de energía, y una carcasa ya caliente
// que no deja escapar ese calor. Son permanentes y aceleran el desgaste.
import { clamp, interp } from "./rng";

/** Pérdida de agarre por debajo de la ventana de temperatura (ver axleGrip). */
const COLD_LOSS = 0.05;

export type Compound = "S" | "M" | "H" | "I" | "W";
export const DRY: Compound[] = ["S", "M", "H"];
export const ALL: Compound[] = ["S", "M", "H", "I", "W"];

export interface CompoundSpec {
  name: string;
  short: string;
  color: string;
  base: number; // adherencia relativa en seco y a temperatura óptima
  opt: number; // temperatura de carcasa óptima (°C)
  window: number; // semiancho de la ventana "buena" (°C)
  slope: number; // pérdida de adherencia por unidad de desgaste antes del precipicio
  wear: number; // desgaste por vuelta a energía media y ritmo normal
  cliff: number; // desgaste a partir del cual cae la adherencia rápido
  water: readonly (readonly [number, number])[]; // agua (mm) -> factor
  cooling: number; // cuánto le enfría el agua
  grainK: number; // tendencia de la goma a rasgarse en frío (los compuestos blandos, más)
  blisterK: number; // tendencia a las ampollas (banda gruesa y de compuesto duro: retiene más el calor)
  /** Compuesto de la gama de Pirelli que hace este papel en el circuito (C1 … C6); sin él, el genérico. */
  pirelli?: Pirelli;
  /** Intermedio: la especificación que ha traído Pirelli este fin de semana (ver INTERMEDIOS). */
  variante?: string;
  /** Cuánto más se gasta un neumático de agua en pista casi seca, recalentado (ver waterWear). */
  overheat?: number;
}

// Agarre según el agua en la trazada (mm). Calibrado con las referencias de Pirelli: el
// intermedio pasa a ser mejor cuando la vuelta con slicks llega al 110-112 % de la de seco, y un
// intermedio en pista seca pierde ~6 %; con mucha agua el intermedio va un ~20 % más lento
// (pole en mojado de Interlagos 2024, 1:23.405, frente a 1:08.899 en seco el mismo fin de semana).
const SLICK_WATER = [[0, 1], [0.05, 0.945], [0.1, 0.895], [0.2, 0.825], [0.3, 0.765], [0.5, 0.665], [0.8, 0.565], [1.2, 0.48], [2, 0.39], [3, 0.33]] as const;

// ~1,2-1,3 % de agarre entre compuestos = ~0,45-0,55 s por vuelta en un circuito medio (Pirelli 2026).
// Calibrado con el perfil global de la temporada 2026 (21 GP): vidas típicas ~20-25 / 27-32 / 34-40 vueltas
// (relación S/H ~1,7×, en vez de 3×) para que el blando sea un neumático real de carrera (salida y último stint)
// y el duro no sea eterno en cualquier asfalto, combinando carreras a 1 y 2 paradas según abrasividad y calor.
// Desde 2027 se gastan más (DESGASTE_2027) y el precipicio del blando está en 0,72 (era 0,74).
export const COMPOUNDS: Record<Compound, CompoundSpec> = {
  S: { name: "Blando", short: "S", color: "#E8452C", base: 1.0, opt: 95, window: 12, slope: 0.068, wear: 0.0275, cliff: 0.72, water: SLICK_WATER, cooling: 1, grainK: 1.35, blisterK: 0.8 },
  M: { name: "Medio", short: "M", color: "#F2D23C", base: 0.987, opt: 103, window: 13, slope: 0.075, wear: 0.0195, cliff: 0.75, water: SLICK_WATER, cooling: 1, grainK: 1.0, blisterK: 1.0 },
  H: { name: "Duro", short: "H", color: "#F2F2F2", base: 0.978, opt: 111, window: 14, slope: 0.068, wear: 0.0140, cliff: 0.77, water: SLICK_WATER, cooling: 1, grainK: 0.75, blisterK: 1.25 },
  // el intermedio «fresco» de 2027 (el de siempre): ver INTERMEDIOS para el «cálido»
  I: { name: "Intermedio", short: "I", color: "#3CC35A", base: 1.0, opt: 88, window: 16, slope: 0.035, wear: 0.03, cliff: 0.75,
    water: [[0, 0.875], [0.1, 0.835], [0.2, 0.8], [0.35, 0.77], [0.5, 0.748], [0.8, 0.718], [1.2, 0.675], [1.8, 0.605], [2.5, 0.535], [3, 0.485]], cooling: 0.55, grainK: 1.1, blisterK: 1.1,
    variante: "fresco", overheat: 2.8 },
  W: { name: "Lluvia", short: "W", color: "#3A7BE8", base: 1.0, opt: 80, window: 18, slope: 0.03, wear: 0.026, cliff: 0.78,
    water: [[0, 0.79], [0.3, 0.755], [0.6, 0.725], [1, 0.695], [1.5, 0.667], [2, 0.638], [2.5, 0.605], [3, 0.575]], cooling: 0.35, grainK: 0.7, blisterK: 1.2, overheat: 4.5 },
};

/**
 * Gama de Pirelli (2027: seis slicks, del C1, el más duro, al C6; en 2026 eran cinco, sin el C6). Cada circuito lleva
 * tres, que hacen de duro, medio y blando (`compuestos` en su JSON). De cada compuesto sale:
 * - el agarre: ~1,2 % por escalón (~0,45 s), algo menos entre C4 y C5 y menos aún entre C5 y C6 (~0,6 %: el C6 de 2025
 *   apenas se distinguía del C5 y Pirelli lo quitó en 2026; el de 2027 vuelve como el de más rendimiento a una vuelta,
 *   pero los valores son una suposición del juego mientras no haya datos reales); se cuenta frente al blando del
 *   circuito, que es con el que está calibrada la pole, así que la pole no cambia al nominar el C6;
 * - la ventana de temperatura: ~8 °C más baja por escalón (el C6, ~80 °C, y algo más estrecha). Se corre hacia la del
 *   papel genérico: del todo con una elección dura (Pirelli la lleva donde la pista mete mucha energía, que el modelo de
 *   temperatura no ve porque la mide relativa a la vuelta) y solo en parte con una blanda (pistas de poca energía: un C3
 *   de duro calienta mejor que un duro genérico en una pista fría);
 * - la tendencia al graining (más en los blandos; el C6, la que más) y a las ampollas (más en los duros).
 * Lo que dura cada papel (desgaste, pendiente y precipicio) es el del blando, el medio y el duro genéricos, escalado
 * por la abrasividad del circuito: Pirelli elige los tres para que funcionen en esa pista, y la abrasividad ya dice lo
 * dura que es (con el desgaste de cada compuesto se contaba dos veces y en las tandas largas el duro barría al medio).
 * Por eso nominar el C6 no acorta la vida del blando: cambia su agarre, su temperatura y su graining.
 */
export type Pirelli = "C1" | "C2" | "C3" | "C4" | "C5" | "C6";
type RangeSpec = Pick<CompoundSpec, "base" | "opt" | "window" | "grainK" | "blisterK">;
export const RANGE: Record<Pirelli, RangeSpec> = {
  C1: { base: 0.964, opt: 119, window: 15, grainK: 0.65, blisterK: 1.35 },
  C2: { base: 0.976, opt: 111, window: 14, grainK: 0.75, blisterK: 1.25 },
  C3: { base: 0.988, opt: 103, window: 13, grainK: 1.0, blisterK: 1.0 },
  C4: { base: 1.0, opt: 95, window: 12, grainK: 1.35, blisterK: 0.8 },
  C5: { base: 1.009, opt: 88, window: 11.5, grainK: 1.6, blisterK: 0.7 },
  // suposición: +0,6 % sobre el C5 (la mitad de un escalón normal), 8 °C más fría, medio grado más estrecha, un 15 %
  // más de graining y algo menos de ampollas (banda fina y blanda: suelta el calor antes)
  C6: { base: 1.015, opt: 80, window: 11, grainK: 1.85, blisterK: 0.6 },
};
/** Orden de la gama, del más duro al más blando. */
export const PIRELLI: readonly Pirelli[] = ["C1", "C2", "C3", "C4", "C5", "C6"];
/** Cuánto se corre la ventana de temperatura hacia la del papel genérico (0: nada; 1: del todo), con una elección
 * más dura que la genérica (C2-C4) y con una más blanda (C5-C6). */
const RANGE_HEAT = { hard: 1, soft: 0.5 };
const GENERIC: Record<Compound, CompoundSpec> = JSON.parse(JSON.stringify(COMPOUNDS));
let nominated = "";

/**
 * Los dos intermedios de 2027. Pirelli lleva uno u otro según las condiciones previstas, igual que nomina los tres
 * slicks (nunca los dos a la vez), y en el juego va en el JSON del circuito (`intermedio`; sin él, el fresco). Es un
 * dato del circuito y no de la temperatura de cada fin de semana porque Pirelli decide con semanas de antelación, con
 * el clima de esa pista en esa fecha, no con la previsión del jueves.
 * - fresco (el de siempre, el que se lleva por defecto): condiciones húmedas y frías;
 * - cálido (SUPOSICIÓN del juego, a falta de datos de la homologación): óptima ~8 °C más alta (96 °C) para que no se
 *   pase de temperatura con calor, ~30 % menos desgaste, menos tendencia a deshacerse cuando la pista se seca y, como
 *   la banda es más dura y evacúa peor, algo menos de agarre con mucha agua (~0,3 % con 0,8 mm, ~2,5 % con 3 mm, y
 *   más fría por el agua: el de lluvia compensa antes, con ~0,85 mm en vez de ~1 mm). Con poca agua agarra igual que el fresco a su temperatura.
 * Se lleva el cálido donde la máxima media del fin de semana es de 28 °C o más (`clima.maxima` del circuito).
 */
export type Intermedio = "fresco" | "calido";
export const INTERMEDIOS: Record<Intermedio, Partial<CompoundSpec>> = {
  fresco: {},
  calido: {
    variante: "cálido", opt: 96, wear: 0.021, overheat: 1.8, grainK: 0.95,
    water: [[0, 0.875], [0.1, 0.835], [0.2, 0.8], [0.35, 0.769], [0.5, 0.747], [0.8, 0.716], [1.2, 0.67], [1.8, 0.597], [2.5, 0.525], [3, 0.473]],
  },
};
/** Máxima media (°C) a partir de la cual Pirelli lleva el intermedio cálido. */
export const INTERMEDIO_CALIDO_T = 28;

/**
 * Pone en duro, medio y blando los tres compuestos del circuito (de duro a blando, p. ej. ["C1","C2","C3"]) y el
 * intermedio que lleva ese fin de semana. Sin ellos, los genéricos y el fresco. Se llama al montar el fin de semana y
 * cada sesión (solo hay un circuito a la vez). El intermedio sigue siendo «I»: la estrategia y las partidas guardadas
 * no cambian, solo su ficha.
 */
export function applyNomination(cs?: readonly string[] | null, inter?: string | null) {
  const it: Intermedio = inter === "calido" ? "calido" : "fresco";
  const key = `${cs?.join(",") ?? ""}|${it}`;
  if (key === nominated) return;
  nominated = key;
  gripRef = 0;
  Object.assign(COMPOUNDS.I, GENERIC.I, INTERMEDIOS[it]);
  for (const c of DRY) Object.assign(COMPOUNDS[c], GENERIC[c], { pirelli: undefined });
  // tres compuestos distintos de la gama; se ordenan de duro a blando por si el JSON los trae en otro orden
  if (cs && cs.length === 3 && cs.every((x) => x in RANGE) && new Set(cs).size === 3) {
    cs = [...cs].sort((a, b) => PIRELLI.indexOf(a as Pirelli) - PIRELLI.indexOf(b as Pirelli));
    const [h, m, sf] = cs.map((x) => RANGE[x as Pirelli]);
    // la ventana se corre según el medio: con el C5 de medio (gama C4-C5-C6) sube 7,5 °C (con el C4, 4 °C), y la gama
    // entera queda ~3,5 °C más fría que la C3-C4-C5 (el blando, en 87,5 °C frente a 92 °C): es para pistas de poca energía
    const shift = (m.opt > GENERIC.M.opt ? RANGE_HEAT.hard : RANGE_HEAT.soft) * (GENERIC.M.opt - m.opt);
    ([["H", h, cs[0]], ["M", m, cs[1]], ["S", sf, cs[2]]] as const).forEach(([role, r, id]) => {
      Object.assign(COMPOUNDS[role], { ...r, base: r.base / sf.base, opt: r.opt + shift, pirelli: id as Pirelli });
    });
  }
  WET.si = crossover("M", "I");
  WET.iw = crossover("I", "W");
  BLISTER_T.S = COMPOUNDS.S.opt + COMPOUNDS.S.window + 22;
  BLISTER_T.M = COMPOUNDS.M.opt + COMPOUNDS.M.window + 22;
  BLISTER_T.H = COMPOUNDS.H.opt + COMPOUNDS.H.window + 22;
  BLISTER_T.I = COMPOUNDS.I.opt + COMPOUNDS.I.window + 22;
  BLISTER_T.W = COMPOUNDS.W.opt + COMPOUNDS.W.window + 22;
}

/** Temperatura de banda crítica de ampollas precalculada (actualizada por applyNomination). */
export const BLISTER_T: Record<Compound, number> = {
  S: COMPOUNDS.S.opt + COMPOUNDS.S.window + 22,
  M: COMPOUNDS.M.opt + COMPOUNDS.M.window + 22,
  H: COMPOUNDS.H.opt + COMPOUNDS.H.window + 22,
  I: COMPOUNDS.I.opt + COMPOUNDS.I.window + 22,
  W: COMPOUNDS.W.opt + COMPOUNDS.W.window + 22,
};

/**
 * Más desgaste en seco con la gama de 2027. Pirelli la ha pensado para que haya más degradación y más estrategia: con la
 * de 2026 la carrera típica era a una parada (~1,35 paradas por piloto, el 64 % de las carreras a una). No hay datos
 * reales de 2027, así que esto es una INTENCIÓN DE DISEÑO calibrada contra objetivos supuestos: ~1,8-2,0 paradas de
 * media con la mayoría de carreras a dos, el blando ~20 % más corto, el medio y el duro algo menos, y la relación de
 * vidas duro/blando como en 2026 (que el duro no vuelva a barrer al medio en las tandas largas).
 * Multiplica el desgaste de los tres de seco por igual y nada más: el agarre con la goma nueva, la ventana de
 * temperatura y la pendiente siguen igual, así que la clasificación y la pole no cambian. Los de agua no se tocan (el
 * intermedio cálido tiene su propio desgaste). Además, el precipicio del blando baja de 0,74 a 0,72.
 * Medido en diciembre de 2026 (scripts/tandas.ts, 3 carreras en seco por circuito, parrilla por ritmo), de 2026 a 2027:
 * - paradas por piloto 1,40 → 1,85; carreras a 0/1/2/3+ paradas 3/55/40/1 % → 0/23/69/8 %. A una parada siguen
 *   Las Vegas (95 %), Yas Marina (81 %), Bakú (71 %) y Monza (55 %): poco abrasivas o frías;
 * - tandas que acaban en boxes (la «vida» de los datos reales de 2026): blando 16,5 → 13,6 vueltas (−18 %), medio
 *   20,6 → 17,1 (−17 %), duro 26,3 → 23,6 (−10 %); duro/blando 1,60 → 1,73;
 * - vueltas hasta el precipicio en un circuito medio a ritmo constante (scripts/vida.ts y tests/neumaticos.test.ts):
 *   ~28 % menos en los tres (21 / 39 / 55 → 15 / 28 / 40). Es lo que enseña el garaje como «vida».
 */
export const DESGASTE_2027 = 1.4;
/** Desgaste por vuelta de referencia de un compuesto (el de la ficha, con el de 2027 en los de seco). */
export const baseWear = (c: Compound) => COMPOUNDS[c].wear * (c === "S" || c === "M" || c === "H" ? DESGASTE_2027 : 1);

/** Lo que se enseña junto al nombre: el compuesto de Pirelli de un slick (C1 … C6) o la especificación del intermedio. */
export const compoundTag = (c: Compound): string | undefined => COMPOUNDS[c].pirelli ?? COMPOUNDS[c].variante;

export interface Axle {
  tSurf: number;
  tBulk: number;
  wear: number; // 0 nuevo .. 1 lona
  grain: number;
  blister: number;
}

export interface TyreSet {
  id: string; // p. ej. "S3"
  c: Compound;
  F: Axle;
  R: Axle;
  laps: number; // vueltas de uso acumuladas en el fin de semana
  flatSpot: number;
  punctured: boolean;
  returned?: boolean; // devuelto a Pirelli (ya no se puede usar)
  /** Juego de blandos reservado hasta Q3 en formato normal (2027+, Art. B6.3.8a.i). */
  reservedQ3?: boolean;
  /** Intermedio condicional en Sprint 2027+ (bloqueado hasta que FP1/SQ/Sprint sea en mojado, Art. B6.3.9b). */
  conditionalWet?: boolean;
  /** Vueltas completadas en la carrera Sprint (2027+, Art. B6.3.9a.ii). */
  sprintLaps?: number;
  /** Lo que vieron los mecánicos la última vez que se quitó (delantero, trasero). */
  insp?: { grain: [number, number]; blister: [number, number] };
}

/** Lo que el fin de semana esconde y nadie sabe con exactitud. */
export interface HiddenTyre {
  wearMult: Record<Compound, number>;
  thermalOffset: number;
  grainProne: number;
}

export function newSet(c: Compound, id: string = c, blanket = 70): TyreSet {
  const ax = (): Axle => ({ tSurf: blanket, tBulk: blanket, wear: 0, grain: 0, blister: 0 });
  return { id, c, F: ax(), R: ax(), laps: 0, flatSpot: 0, punctured: false };
}

/** Id del juego extra de blandos que reciben los que pasan a Q3 (reglamento 2026); se devuelve tras la clasificación. */
export const Q3_SET = "SQ3";

/** Juegos de un piloto para el fin de semana (en 2027+, 5 I / 2 W en normal y 6 I / 2 W en sprint, Art. B6.2.4). */
export function allocation(sprint: boolean, year?: number): TyreSet[] {
  const y2027 = (year ?? 2026) >= 2027;
  const n: Record<Compound, number> = sprint
    ? { S: 6, M: 4, H: 2, I: 6, W: y2027 ? 2 : 3 }
    : { S: 8, M: 3, H: 2, I: y2027 ? 5 : 4, W: y2027 ? 2 : 3 };
  const sets: TyreSet[] = [];
  for (const c of ALL) {
    for (let i = 1; i <= n[c]; i++) {
      const s = newSet(c, `${c}${i}`);
      if (y2027 && !sprint && c === "S" && i === n.S) s.reservedQ3 = true;
      if (y2027 && sprint && c === "I" && i === n.I) s.conditionalWet = true;
      sets.push(s);
    }
  }
  return sets;
}

/** Juegos de un piloto para la jornada de test de pretemporada (8 h en Barcelona): suficientes para ~90-120 vueltas. */
export function testAllocation(): TyreSet[] {
  const n: Record<Compound, number> = { S: 10, M: 12, H: 10, I: 8, W: 4 };
  const sets: TyreSet[] = [];
  for (const c of ALL) for (let i = 1; i <= n[c]; i++) sets.push(newSet(c, `${c}${i}`));
  return sets;
}

export const setWear = (t: TyreSet) => Math.max(t.F.wear, t.R.wear);

/** Mantas: al montar un juego (nuevo o usado) sale a 70 °C. La goma rasgada de un juego usado sigue
 * ahí, aunque al enfriarse y volver a calentarse parte de los rollitos se suelta. */
export function warmBlankets(t: TyreSet) {
  for (const a of [t.F, t.R]) { a.tBulk = 70; a.tSurf = 70; a.grain *= 0.6; }
}

function wearGripSp(sp: CompoundSpec, wear: number): number {
  let f = 1 - sp.slope * (wear > SCRUB ? wear - SCRUB : 0);
  if (wear > sp.cliff) {
    const u = (wear < 1 ? wear - sp.cliff : 1 - sp.cliff) / (1 - sp.cliff);
    f -= CLIFF_LOSS * u * u;
  }
  return f > 0.6 ? f : 0.6;
}

function axleGripSp(sp: CompoundSpec, a: Axle): number {
  const d = a.tBulk - sp.opt;
  const dh = Math.max(0, d - sp.window * 0.5);
  const dc = Math.min(0, d + sp.window * 0.5);
  let fT: number;
  if (d < 0) {
    const x = -dc / 30;
    fT = 1 - COLD_LOSS * Math.min(2.2, x * x);
  } else {
    const x = dh / 30;
    fT = 1 - 0.05 * Math.min(2.5, x * x);
  }
  const ds = a.tSurf - (sp.opt + 25);
  const fS = ds > 0 ? 1 - Math.min(0.03, ds * 0.0012) : 1;
  return sp.base * fT * fS * wearGripSp(sp, a.wear) * (1 - 0.03 * a.grain) * (1 - 0.045 * a.blister);
}

/** Factor de adherencia de un eje (sin agua). */
export function axleGrip(c: Compound, a: Axle): number {
  return axleGripSp(COMPOUNDS[c], a);
}

export function waterGrip(c: Compound, water: number): number {
  const table = COMPOUNDS[c].water;
  if (water <= 0) return table[0][1];
  return interp(table, water);
}

/** Adherencia del coche: manda el eje peor, pero no del todo. */
export function setGrip(t: TyreSet, water: number): number {
  const sp = COMPOUNDS[t.c];
  const f = axleGripSp(sp, t.F), r = axleGripSp(sp, t.R);
  const g = 0.5 * (f < r ? f : r) + 0.25 * (f + r);
  const punct = t.punctured ? 0.55 : 1;
  const wg = water <= 0 ? sp.water[0][1] : interp(sp.water, water);
  return g * wg * (1 - 0.006 * t.flatSpot) * punct;
}

/** Cuánto se gasta la banda según el agua: el agua la enfría y la lubrica, pero los de agua sin agua bastante se
 * recalientan y se deshacen (el intermedio por debajo de ~0,3 mm, el de lluvia por debajo de ~0,7 mm). */
export function waterWear(c: Compound, water: number): number {
  let w = 1 - 0.65 * Math.min(1, water / 0.8);
  if (c === "I") w *= 1 + ((COMPOUNDS.I.overheat ?? 2.8) * Math.max(0, 0.3 - water)) / 0.3;
  if (c === "W") w *= 1 + ((COMPOUNDS.W.overheat ?? 4.5) * Math.max(0, 0.7 - water)) / 0.7;
  return w;
}

/** Agarre que queda por el desgaste (1 = nuevo), con el precipicio: el mismo término que en axleGrip. */
export function wearGrip(c: Compound, wear: number): number {
  return wearGripSp(COMPOUNDS[c], wear);
}
const CLIFF_LOSS = 0.12;
/** Desgaste que no cuesta agarre: ~2 vueltas de un medio. */
const SCRUB = 0.04;

/** Mejor agarre posible con esa agua (el del compuesto adecuado), para medir si se va con el neumático equivocado. */
export function bestWaterGrip(water: number): number {
  return Math.max(waterGrip("S", water), waterGrip("I", water), waterGrip("W", water));
}

/** Agarre estimado de un juego nuevo a su temperatura de equilibrio con esa agua y ese asfalto. */
export function steadyGrip(c: Compound, water: number, trackT = 22): number {
  const sp = COMPOUNDS[c];
  const wet = Math.min(1, water / 0.8);
  const t = newSet(c);
  // energía media por eje en una vuelta típica: delante 0,9, detrás 1,1
  for (const [a, side, e] of [[t.F, 11, 0.9], [t.R, -2, 1.1]] as const) {
    a.tBulk = 14.4 + 0.30 * (trackT - 32) + 0.15 * (trackT - 5) + 79 * e + side - 34 * wet * sp.cooling;
    a.tSurf = a.tBulk - 12 * wet * sp.cooling;
  }
  return setGrip(t, water);
}

/**
 * Agarre que da la goma depositada en la trazada (goma 0..1), el factor de Session.msTime. Con la pista engomada
 * (1, la de la clasificación y la carrera de un fin de semana seco) vale 1 + 0,018, como siempre; con la pista
 * verde (al empezar los libres, o tras una lluvia que lava la goma) pierde un 3 %: ~2 s por vuelta en un circuito
 * medio, que se recuperan a medida que los coches vuelven a dejar goma. Antes la pista verde solo perdía un 1,8 %
 * y al secarse tras la lluvia se volvía enseguida al ritmo de seco.
 */
export const RUBBER_GRIP = 0.018, RUBBER_GREEN = 0.03;
export const rubberGrip = (rubber: number) => 1 + RUBBER_GRIP - RUBBER_GREEN * (1 - clamp(rubber, 0, 1));

/** Mejor agarre estable con esa agua y ese asfalto, eligiendo el compuesto que mejor va. */
function bestSteady(water: number, trackT: number): { g: number; c: Compound } {
  let g = 0, c: Compound = "M";
  for (const x of ALL) { const v = steadyGrip(x, water, trackT); if (v > g) { g = v; c = x; } }
  return { g, c };
}
let gripRef = 0;
/** Referencia del 100 %: pista seca a la temperatura de asfalto que mejor le va al mejor compuesto, con la goma a tope. */
function trackGripRef(): number {
  if (!gripRef) { for (let t = 10; t <= 60; t += 1) gripRef = Math.max(gripRef, bestSteady(0, t).g); gripRef *= rubberGrip(1); }
  return gripRef;
}
/**
 * Agarre de la pista (para la interfaz), con el mismo modelo que la simulación: el agarre estable del compuesto que
 * mejor va con esa agua y esa temperatura de asfalto (steadyGrip: ventana de temperatura de cada goma y pérdida por
 * agua) por el factor de la goma depositada. `pct` es frente a la mejor pista posible (seca, a su temperatura y con
 * toda la goma); `best`, el compuesto que mejor va ahí. Para pasarlo a segundos, (1 − pct) × 100 × Session.secPerGrip.
 */
export function trackGrip(water: number, trackT: number, rubber: number): { pct: number; best: Compound } {
  const b = bestSteady(Math.max(0, water), trackT);
  return { pct: (b.g * rubberGrip(rubber)) / trackGripRef(), best: b.c };
}

function crossover(a: Compound, b: Compound): number {
  let lo = 0, hi = 3;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (steadyGrip(a, m) > steadyGrip(b, m)) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/** Agua (mm) a partir de la cual compensa el intermedio frente al slick (si) y el de lluvia frente al intermedio (iw). */
export const WET = { si: crossover("M", "I"), iw: crossover("I", "W") };

export interface TyreEnv {
  trackT: number;
  airT: number;
  water: number;
  eF: number; // energía instantánea relativa (1 = media de la vuelta)
  eR: number;
  push: number;
  carWear: number;
  abrasiveness: number;
  /** Goma depositada en la trazada: 0 = pista verde (viernes, tras la lluvia), 1 = muy engomada. */
  rubber?: number;
  /** Deslizamiento extra por eje que no sale de la energía de la curva (aire sucio, sobre todo delante). */
  slideF?: number;
  slideR?: number;
  /** Cómo trata el piloto los neumáticos: 1 = media; menos, más fino; más, más brusco. */
  rough?: number;
  /** Raíz precalculada de rough (si la pasa el motor). */
  sqrtRough?: number;
  /** Grados de más que coge la carcasa sin deslizar: frenazos y eses detrás del coche de seguridad. */
  heat?: number;
  /** Factor de ritmo precalculado (Math.pow(push, 1.3), si lo pasa el motor). */
  pushPow?: number;
}

/** Cómo trata los neumáticos un piloto (atributo «neumáticos»): 1 = media; uno fino (95) desliza un ~20 % menos. */
export const driverRough = (skill: number) => clamp(1 + (85 - skill) / 50, 0.7, 1.5);

/** Temperatura de la banda: la goma que toca el suelo, a medio camino entre la carcasa y la superficie. */
export const treadT = (a: Axle) => a.tBulk + 0.5 * (a.tSurf - a.tBulk);
/** Temperatura de banda a partir de la cual empiezan a formarse ampollas. */
export const blisterT = (c: Compound) => COMPOUNDS[c].opt + COMPOUNDS[c].window + 22;
/**
 * Por debajo de esta temperatura de banda la goma está rígida y, si desliza, se rasga (graining). Los tres de seco
 * comparten la del medio del circuito: lo que distingue a cada uno es su tendencia (`grainK`, más en los blandos).
 * Antes cada compuesto tenía la suya (su óptima − 12 °C), y en frío el duro, con la ventana más alta, era el que más se
 * rasgaba: en Las Vegas, 0,48 frente a 0,06 del medio. En la F1 real es al revés: el que se rasga es el blando.
 */
export const grainT = (c: Compound) => (c === "I" || c === "W" ? COMPOUNDS[c].opt : COMPOUNDS.M.opt) - 12;


// constantes del daño (por segundo): calibradas para que con el neumático claramente frío y en
// pista verde el graining se vea en 2-4 vueltas, y que las ampollas pidan varias vueltas de abuso
// (× 3 desde noviembre de 2026: en carrera, con la goma ya puesta y sin apretar, el graining se quedaba en un 0,3 % de
// agarre y en frío el blando aguantaba como neumático de carrera; ahora en una pista fría le cuesta al blando ~1 %)
const GRAIN_GEN = 0.0078;
const GRAIN_CLEAN = 1 / 190; // con la banda caliente y carga media, se limpia en ~3 min
const GRAIN_TEAR = 0.05; // banda que se pierde por cada unidad de graining que se forma
const BLISTER_GEN = 0.0009;

/** Avanza el estado de un juego dt segundos. lapRef: duración de vuelta de referencia. */
export function updateSet(t: TyreSet, env: TyreEnv, dt: number, lapRef: number, hidden: HiddenTyre): void {
  const sp = COMPOUNDS[t.c];
  const isDry = t.c === "S" || t.c === "M" || t.c === "H";
  const water = env.water;
  const wet = water > 0 ? (water < 0.8 ? water / 0.8 : 1) : 0;
  // en pista verde la goma no "engancha" en el asfalto: el neumático desliza más y se rasga más
  const green = 1 + 1.6 * (1 - clamp(env.rubber ?? 1, 0, 1));
  // con agua la banda desliza sobre una película que la lubrica: no se rasga
  const dry = water < 0.25 ? (water > 0 ? 1 - water / 0.25 : 1) : 0;
  const rough = env.rough ?? 1;
  const sqrtRough = env.sqrtRough ?? Math.sqrt(rough);
  const trackHeatW = isDry ? clamp(1 + (env.trackT - 34) * 0.013, 0.74, 1.35) : 1;
  const waterW = isDry && water <= 0 ? 1 : waterWear(t.c, water);
  const bWear = sp.wear * (isDry ? DESGASTE_2027 : 1);
  const gT = (isDry ? COMPOUNDS.M.opt : sp.opt) - 12;
  const bT = sp.opt + sp.window + 22;
  const pushPow = env.pushPow ?? Math.pow(env.push, 1.6);
  const commonRate = (bWear * hidden.wearMult[t.c] * env.abrasiveness * env.carWear * pushPow * trackHeatW * waterW) / lapRef;
  const pushWarm = 0.45 * (env.push - 1);
  const pushSurf = 35 * (env.push - 1);
  const wetCool = wet * sp.cooling;
  const optHalf = sp.opt + sp.window * 0.5;
  const eqBase = 14.4 + 0.30 * (env.trackT - 32) + 0.15 * env.airT + hidden.thermalOffset - 34 * wetCool + (env.heat ?? 0);
  // Desenrollado delantero/trasero para evitar ramas en el bucle más caliente de la simulación
  const aF = t.F;
  const eLocF = env.eF;
  const slideXF = env.slideF ?? 0;
  // apretar calienta, pero menos que proporcional (el piloto gestiona la temperatura); la carcasa acopla al asfalto
  // de forma moderada (14,4 + 0,30×(trackT−32), igual a 32 °C: evita congelar a 15 °C y sobrecalentar en Q a 52 °C)
  const eF = eLocF * (1 + pushWarm);
  const eqF = eqBase + 79 * Math.min(eF, 2.2) + 11;
  aF.tBulk += ((eqF - aF.tBulk) * dt) / 32;
  // deslizar calienta la superficie (el aire sucio hace patinar el delantero y lo recalienta)
  const surfEqF = aF.tBulk + 30 * (eLocF - 1) + pushSurf + 12 * slideXF - 12 * wetCool;
  aF.tSurf += ((surfEqF - aF.tSurf) * dt) / 2.5;
  const tTreadF = treadT(aF);

  const overF = aF.tBulk - optHalf;
  // el calor gasta más goma, pero sin dispararse; el desgaste en frío ya lo aporta el graining (GRAIN_TEAR)
  const wMultF = overF > 0 ? Math.exp(overF / 30) : 1;
  const rateF = commonRate * eLocF * wMultF;
  // con ampollas se arrancan trozos; con graining la banda patina sobre los rollitos y se gasta más
  aF.wear = clamp(aF.wear + rateF * dt * (1 + 0.8 * aF.blister + 0.3 * aF.grain), 0, 1);

  // --- graining: frío × deslizamiento. El deslizamiento crece con la energía de la curva y, mucho,
  // con apretar (al cuadrado: atacar con el neumático frío es lo que más lo rasga)
  // por debajo de ~15 °C del umbral ya no rasga más: lo que limita entonces es cuánto desliza
  const coldF = Math.min(1.5, (gT - tTreadF) / 10);
  let genF = 0;
  if (coldF > 0 && dry > 0) {
    const slipF = Math.max(0, eLocF - 0.7) * env.push * env.push + 1.5 * slideXF;
    genF = GRAIN_GEN * sp.grainK * hidden.grainProne * green * rough * dry * Math.pow(coldF, 1.4) * slipF * 1.15;
    aF.wear = Math.min(1, aF.wear + genF * dt * GRAIN_TEAR);
  }
  // limpieza: hace falta banda caliente (goma blanda que se deja arrastrar) y carga; el asfalto
  // abrasivo la limpia antes. Es proporcional a lo que hay (los rollitos se van arrancando)
  const warmF = clamp((tTreadF - (gT - 6)) / 15, 0, 1.5);
  const cleanF = aF.grain * GRAIN_CLEAN * warmF * env.abrasiveness * Math.min(1.6, Math.max(0.2, eLocF));
  aF.grain = clamp(aF.grain + (genF - cleanF) * dt, 0, 1);

  // --- ampollas: banda por encima de su temperatura crítica (pico de energía en curva, bloqueos)
  // con la carcasa ya caliente, que no deja salir ese calor hacia dentro
  const hotF = tTreadF - bT;
  const soakF = clamp((aF.tBulk - optHalf) / sp.window, 0, 2);
  if (hotF > 0 && soakF > 0)
    aF.blister = Math.min(1, aF.blister + dt * BLISTER_GEN * sp.blisterK * Math.pow(hotF / 8, 1.5) * soakF * sqrtRough);

  const aR = t.R;
  const eLocR = env.eR;
  const slideXR = env.slideR ?? 0;
  const eR = eLocR * (1 + pushWarm);
  const eqR = eqBase + 79 * Math.min(eR, 2.2) - 2;
  aR.tBulk += ((eqR - aR.tBulk) * dt) / 32;
  const surfEqR = aR.tBulk + 30 * (eLocR - 1) + pushSurf + 12 * slideXR - 12 * wetCool;
  aR.tSurf += ((surfEqR - aR.tSurf) * dt) / 2.5;
  const tTreadR = treadT(aR);

  const overR = aR.tBulk - optHalf;
  const wMultR = overR > 0 ? Math.exp(overR / 30) : 1;
  const rateR = commonRate * eLocR * wMultR;
  aR.wear = clamp(aR.wear + rateR * dt * (1 + 0.8 * aR.blister + 0.3 * aR.grain), 0, 1);

  const coldR = Math.min(1.5, (gT - tTreadR) / 10);
  let genR = 0;
  if (coldR > 0 && dry > 0) {
    const slipR = Math.max(0, eLocR - 0.7) * env.push * env.push + 1.5 * slideXR;
    genR = GRAIN_GEN * sp.grainK * hidden.grainProne * green * rough * dry * Math.pow(coldR, 1.4) * slipR * 0.9;
    aR.wear = Math.min(1, aR.wear + genR * dt * GRAIN_TEAR);
  }
  const warmR = clamp((tTreadR - (gT - 6)) / 15, 0, 1.5);
  const cleanR = aR.grain * GRAIN_CLEAN * warmR * env.abrasiveness * Math.min(1.6, Math.max(0.2, eLocR));
  aR.grain = clamp(aR.grain + (genR - cleanR) * dt, 0, 1);

  const hotR = tTreadR - bT;
  const soakR = clamp((aR.tBulk - optHalf) / sp.window, 0, 2);
  if (hotR > 0 && soakR > 0)
    aR.blister = Math.min(1, aR.blister + dt * BLISTER_GEN * sp.blisterK * Math.pow(hotR / 8, 1.5) * soakR * sqrtRough);
}
