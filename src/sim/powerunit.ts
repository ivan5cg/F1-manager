// Unidades de potencia a lo largo de la temporada (modo «crear equipo»).
//
// Cada piloto tiene un cupo de unidades para el año. Cada una acumula kilómetros (más en el modo de
// motor alto, menos en el bajo) y con el uso pierde algo de potencia y tiene más probabilidad de
// romperse. Montar una nueva fuera del cupo cuesta puestos en la parrilla de la carrera; una que se
// rompe no se puede volver a usar. Escalado de la realidad: 4 unidades para 24 carreras → 2 para 9.
export const PU_LIFE_KM = 2800; // vida nominal (km a modo normal)
export const PU_QUOTA = 2;
export const PU_PENALTY = 10; // puestos por la primera unidad fuera del cupo (Art. B8.2.6a)
export const PU_PENALTY_NEXT = 5; // puestos por cada unidad adicional del mismo tipo (Art. B8.2.6b)
/** Desgaste por kilómetro según el modo de motor (ahorro, normal, máximo). */
export const PU_WEAR = [0.75, 1, 1.6];

export type PuElemKey = "ICE" | "TC" | "EXH" | "ES" | "CE" | "MGUK";
export const PU_ELEMENTS: readonly PuElemKey[] = ["ICE", "TC", "EXH", "ES", "CE", "MGUK"];
export const PU_ELEM_SHORT: Record<PuElemKey, string> = {
  ICE: "ICE", TC: "TC", EXH: "EXH", ES: "ES", CE: "CE", MGUK: "MGU-K",
};
export const PU_ELEM_NAMES: Record<PuElemKey, string> = {
  ICE: "Motor térmico (ICE)",
  TC: "Turbocompresor (TC)",
  EXH: "Escape (EXH)",
  ES: "Batería (ES)",
  CE: "Electrónica (PU-CE)",
  MGUK: "MGU-K",
};
/** Vida nominal (km a modo normal) de cada elemento de la UP. */
export const PU_ELEM_LIFE: Record<PuElemKey, number> = {
  ICE: 2800, TC: 2800, EXH: 3000, ES: 3800, CE: 4000, MGUK: 3800,
};

export interface PuUnit { km: number; broken?: boolean }
export interface PuElemPool {
  units: PuUnit[];
  cur: number;
  quota: number;
  base?: number;
}
export interface PuState {
  units: PuUnit[];
  cur: number;
  quota?: number; // unidades del cupo de la temporada (sin él, PU_QUOTA: la temporada corta)
  base?: number; // unidades que tenía al empezar el fin de semana (las de después se han estrenado en él)
  /** Desglose por elemento FIA (activo desde 2027, Art. B8.2.2/B8.2.3). */
  elements?: Record<PuElemKey, PuElemPool>;
}

/** Vueltas de coche entre averías en carrera (equipo con fiabilidad 1, motor normal). */
export const FAIL_LAPS = 540;

export const puLife = (km: number) => km / PU_LIFE_KM;
export const elemLife = (key: PuElemKey, km: number) => km / PU_ELEM_LIFE[key];

/** Vida efectiva para la pérdida de potencia a partir del desgaste de cada elemento. */
export function puPowerLife(elems: Record<PuElemKey, number>, extraKm = 0): number {
  return (
    0.50 * elemLife("ICE", elems.ICE + extraKm) +
    0.25 * elemLife("TC", elems.TC + extraKm) +
    0.15 * elemLife("MGUK", elems.MGUK + extraKm) +
    0.10 * elemLife("EXH", elems.EXH + extraKm)
  );
}

/** Multiplicador de riesgo de avería por elemento. */
export function puElemHazards(elems: Record<PuElemKey, number>, extraKm = 0): Record<PuElemKey, number> {
  const out = {} as Record<PuElemKey, number>;
  for (const k of PU_ELEMENTS) out[k] = puHazard(elemLife(k, elems[k] + extraKm));
  return out;
}

/** Potencia que se pierde (en las mismas unidades que `potencia`, %) según la vida gastada. */
export function puPowerLoss(u: number): number {
  return u <= 1 ? 1.5 * Math.pow(u, 1.5) : 1.5 + 2.5 * (u - 1);
}
/** Multiplicador de la probabilidad de avería de la unidad de potencia según la vida gastada (media ~1). */
export function puHazard(u: number): number {
  return 0.6 + 1.4 * Math.pow(Math.max(0, u), 3);
}
/** Probabilidad de avería de la unidad en una carrera de `laps` vueltas de `lapKm` km, a modo normal. */
export function puRaceRisk(km0: number, fiab: number, laps: number, lapKm: number): number {
  let p = 0;
  for (let l = 0; l < laps; l++) p += (Math.pow(fiab, 2.5) / FAIL_LAPS) * 0.5 * puHazard(puLife(km0 + l * lapKm));
  return 1 - Math.exp(-p);
}
/** Probabilidad de avería de cualquiera de los 6 elementos de la UP en una carrera. */
export function puElemsRaceRisk(elems: Record<PuElemKey, number>, fiab: number, laps: number, lapKm: number): number {
  let p = 0;
  for (let l = 0; l < laps; l++) {
    const hs = puElemHazards(elems, l * lapKm);
    const hAvg = PU_ELEMENTS.reduce((a, k) => a + hs[k], 0) / PU_ELEMENTS.length;
    p += (Math.pow(fiab, 2.5) / FAIL_LAPS) * 0.5 * hAvg;
  }
  return 1 - Math.exp(-p);
}

export const newPu = (quota?: number): PuState => (quota && quota !== PU_QUOTA ? { units: [{ km: 0 }], cur: 0, quota } : { units: [{ km: 0 }], cur: 0 });
export const quotaOf = (p: PuState) => p.quota ?? PU_QUOTA;
/**
 * Cupo para una temporada de n carreras. En 2026–2028 se permite una unidad extra (4 en el calendario completo,
 * Art. B8.2.3a); desde 2029 baja a 3 (Art. B8.2.2). En la temporada corta se mantiene escalado (2 para 9).
 */
export const quotaFor = (races: number, year?: number) =>
  year !== undefined && year >= 2029 && races >= 18 ? 3 : Math.max(PU_QUOTA, Math.round((races * PU_QUOTA) / 9));

/**
 * Cupo por elemento FIA según longitud de calendario y año:
 * - ICE, TC, EXH: 3+1 = 4 en 2026–2028 (temporada larga), 3 en 2029+ (Art. B8.2.2/B8.2.3a), 2 en temporada corta.
 * - ES, PU-CE, MGU-K: 2+1 = 3 en 2026–2028 (temporada larga), 2 en 2029+ (Art. B8.2.2/B8.2.3a), 2 en temporada corta.
 */
export function elemQuotaFor(key: PuElemKey, races: number, year?: number): number {
  if (races < 18) return 2;
  if (key === "ICE" || key === "TC" || key === "EXH") {
    return year !== undefined && year >= 2029 ? 3 : 4;
  }
  return year !== undefined && year >= 2029 ? 2 : 3;
}

/** Sincroniza el resumen legado `units`/`cur` a partir de `elements` (para compatibilidad con código/vistas antiguas). */
export function syncLegacyFromElements(p: PuState) {
  if (!p.elements) return;
  const maxKm = Math.max(...PU_ELEMENTS.map((k) => elemLife(k, p.elements![k].units[p.elements![k].cur].km) * PU_LIFE_KM));
  if (!p.units.length) p.units = [{ km: maxKm }];
  else p.units[p.cur] = { km: maxKm, ...(p.units[p.cur].broken ? { broken: true } : {}) };
}

/** Crea un `PuState` con los 6 elementos FIA inicializados por separado (2027+). */
export function newPuElements(races: number, year: number): PuState {
  const elements = {} as Record<PuElemKey, PuElemPool>;
  for (const k of PU_ELEMENTS) {
    elements[k] = { units: [{ km: 0 }], cur: 0, quota: elemQuotaFor(k, races, year), base: 1 };
  }
  return { units: [{ km: 0 }], cur: 0, quota: quotaFor(races, year), elements };
}

/** Garantiza que un `PuState` (nuevo o cargado de una temporada anterior) tenga `elements` poblado. */
export function ensurePuElements(p: PuState, races: number, year: number) {
  if (p.elements) return;
  const curUnit = p.units[p.cur] ?? { km: 0 };
  const elements = {} as Record<PuElemKey, PuElemPool>;
  for (const k of PU_ELEMENTS) {
    const q = elemQuotaFor(k, races, year);
    const km = Math.round(puLife(curUnit.km) * PU_ELEM_LIFE[k]);
    elements[k] = { units: [{ km, ...(curUnit.broken ? { broken: true } : {}) }], cur: 0, quota: q, base: 1 };
  }
  p.elements = elements;
}

export const clonePu = (p: Record<number, PuState>): Record<number, PuState> => JSON.parse(JSON.stringify(p));

/** Puestos de sanción que costaría estrenar la próxima unidad nueva en un pool genérico. */
function nextPenaltyInPool(pool: { units: PuUnit[]; base?: number }, q: number): number {
  const idx = pool.units.findIndex((u, i) => i >= (pool.base ?? pool.units.length) && !u.broken);
  const pos = idx >= 0 ? idx : pool.units.length;
  return pos === q ? PU_PENALTY : pos > q ? PU_PENALTY_NEXT : 0;
}

/** Puestos de sanción acumulados del fin de semana en un pool genérico. */
function penaltyInPool(pool: { units: PuUnit[]; base?: number }, q: number): number {
  let n = 0;
  for (let i = Math.max(q, pool.base ?? pool.units.length); i < pool.units.length; i++) n += i === q ? PU_PENALTY : PU_PENALTY_NEXT;
  return n;
}

/** Puestos de sanción que costaría estrenar la próxima unidad nueva en un pool (10 la primera, 5 las siguientes). */
export function nextPoolPenalty(pool: PuElemPool): number {
  return nextPenaltyInPool(pool, pool.quota);
}

/** Puestos de sanción del fin de semana en un pool concreto. */
export function poolPenalty(pool: PuElemPool): number {
  return penaltyInPool(pool, pool.quota);
}

/** Detalle de sanciones por elemento (solo los que suman puestos). */
export function puPenaltyDetails(p: PuState): { key: PuElemKey; places: number }[] {
  if (!p.elements) return [];
  const out: { key: PuElemKey; places: number }[] = [];
  for (const k of PU_ELEMENTS) {
    const n = poolPenalty(p.elements[k]);
    if (n > 0) out.push({ key: k, places: n });
  }
  return out;
}

/** Puestos de sanción que costaría estrenar la próxima unidad nueva fuera del cupo (10 la primera, 5 las siguientes). */
export function nextPuPenalty(p: PuState): number {
  return nextPenaltyInPool(p, quotaOf(p));
}

/** Puestos de sanción del fin de semana: 10 por la primera unidad fuera del cupo y 5 por cada adicional (Art. B8.2.6). */
export function puPenalty(p: PuState): number {
  if (p.elements) return PU_ELEMENTS.reduce((sum, k) => sum + poolPenalty(p.elements![k]), 0);
  return penaltyInPool(p, quotaOf(p));
}

/** La mejor unidad sana de un pool genérico (la de menos kilómetros), o -1. */
function bestSpareInPool(pool: { units: PuUnit[] }, lifeKm: number, maxLife = Infinity): number {
  let best = -1;
  pool.units.forEach((u, i) => { if (!u.broken && u.km / lifeKm < maxLife && (best < 0 || u.km < pool.units[best].km)) best = i; });
  return best;
}

/** La mejor unidad usada que sigue sana (la de menos kilómetros), o -1. */
export function bestSpare(p: PuState, maxLife = Infinity): number {
  return bestSpareInPool(p, PU_LIFE_KM, maxLife);
}

/** La mejor unidad sana de un pool concreto de elemento, o -1. */
export function bestSparePool(pool: PuElemPool, key: PuElemKey, maxLife = Infinity): number {
  return bestSpareInPool(pool, PU_ELEM_LIFE[key], maxLife);
}

function fitInPool(pool: { units: PuUnit[]; cur: number; base?: number }, choice: number | "new") {
  const base = pool.base ?? pool.units.length;
  const keep = (i: number) => i < base || pool.units[i].km > 0 || pool.units[i].broken;
  if (choice === "new") {
    const fresh = pool.units.findIndex((u, i) => i >= base && u.km === 0 && !u.broken);
    if (fresh >= 0) { pool.cur = fresh; return; }
    pool.units.push({ km: 0 });
    pool.cur = pool.units.length - 1;
    return;
  }
  pool.cur = choice;
  pool.units = pool.units.filter((_, i) => keep(i) || i === choice);
  if (pool.cur >= pool.units.length) pool.cur = pool.units.length - 1;
}

/** Monta una unidad: una existente (índice) o una nueva. Se puede deshacer mientras no haya rodado. */
export function fitUnit(p: PuState, choice: number | "new") {
  fitInPool(p, choice);
}

/** Monta una unidad de un elemento concreto (2027+). */
export function fitElem(p: PuState, key: PuElemKey, choice: number | "new") {
  if (!p.elements) return;
  fitInPool(p.elements[key], choice);
  syncLegacyFromElements(p);
}

/** Kilómetros (ponderados por el modo de motor) que gasta un fin de semana completo: ~23 % de la vida. */
export const PU_WEEKEND_KM = 650;
/** Fuera del cupo, hasta dónde se estira una unidad antes de aceptar la sanción por estrenar otra. */
const PU_STRETCH = 1.15;

function autoFitInPool(pool: { units: PuUnit[]; cur: number; base?: number }, quota: number, lifeKm: number, weekendKm = PU_WEEKEND_KM) {
  const w = weekendKm / lifeKm;
  const cur = pool.units[pool.cur];
  if (!cur.broken && cur.km / lifeKm + w <= 1) return;
  const spare = bestSpareInPool(pool, lifeKm, 1 - w);
  if (spare >= 0 && spare !== pool.cur) { fitInPool(pool, spare); return; }
  if (pool.units.length < quota) { fitInPool(pool, "new"); return; }
  const least = bestSpareInPool(pool, lifeKm, PU_STRETCH - w);
  if (least >= 0) { if (least !== pool.cur) fitInPool(pool, least); return; }
  fitInPool(pool, "new");
}

export function autoFitPool(pool: PuElemPool, key: PuElemKey, weekendKm = PU_WEEKEND_KM) {
  autoFitInPool(pool, pool.quota, PU_ELEM_LIFE[key], weekendKm);
}

/**
 * Lo que monta el equipo al empezar el fin de semana (la IA, y la propuesta para los tuyos, que
 * puedes cambiar antes de Libres 1). Se mira la vida que le quedará al ACABAR el fin de semana,
 * no la de ahora (antes una unidad al 81 % seguía y terminaba al 105 %):
 * 1. sigue con la que lleva si llega al final sin pasarse de su vida;
 * 2. si no, otra usada que sí llegue;
 * 3. si no, una nueva mientras quede cupo;
 * 4. sin cupo: la menos gastada si no se pasa demasiado; si ninguna aguanta (o está rota), una
 *    nueva aunque cueste la sanción.
 */
export function autoFit(p: PuState, weekendKm = PU_WEEKEND_KM) {
  if (p.elements) {
    for (const k of PU_ELEMENTS) autoFitPool(p.elements[k], k, weekendKm);
    syncLegacyFromElements(p);
    return;
  }
  autoFitInPool(p, quotaOf(p), PU_LIFE_KM, weekendKm);
}
