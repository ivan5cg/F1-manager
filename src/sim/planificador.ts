// Estrategias que propone el estratega a tus pilotos (reunión y parrilla). La cuenta de siempre (`enumeratePlans`) solo
// mira tus gomas y suma un coste fijo por parada, así que proponía tandas de cuatro vueltas y dos paradas que te dejaban
// en mitad del pelotón. Tampoco sabía que el piloto levanta para que las gomas duren: una parada menos en Austin le
// costaba 200 s sobre el papel y 2 en la pista. Aquí las tandas largas se hacen gestionando y cada plan se corre vuelta a vuelta contra la parrilla que se espera: dónde sales tras cada
// parada, detrás de quién te quedas y si le puedes pasar. Sin azar. Solo para el jugador: los rivales deciden como siempre.
import type { Car, Session } from "./session";
import { COMPOUNDS, DRY, setWear, type Compound, type TyreSet } from "./tyres";
import { enumeratePlans, pitLoss, stintProfile, type Plan, type Stint, type TeamKnowledge } from "./strategy";

/** Hueco (s) con el que se sigue a uno al que no se puede pasar, y lo que cuesta pasar a otro y que te pasen. */
const HUECO = 0.9, PASAR = 0.25, PASADO = 0.4;
/** Lo que separa cada puesto de la parrilla tras la primera vuelta (s). */
const PUESTO_S = 0.45;
/** Sin tiempos con los que comparar: lo que se supone que pierde por vuelta cada puesto de la parrilla (s). */
const RITMO_PUESTO = 0.055;
/** Cuánto pesa el riesgo (s perdidos si las gomas se gastan un 15 % más) al recomendar un plan. */
const PESO_RIESGO = 0.3;
/** Vueltas mínimas de una tanda para proponerla (fracción de la carrera, y al menos MIN_TANDA). */
const MIN_FRAC = 0.15, MIN_TANDA = 8;
/**
 * Lo que vale la posición en pista: s de más por parada y por cada punto de `passHard` por encima de POSICION_0. Medido
 * corriendo carreras sin neutralizaciones (28-12-2026): donde casi no se adelanta (Mónaco, Singapur, Lusail, Madrid, Yas
 * Marina), una parada acaba 2-3 puestos mejor que dos; en Silverstone y Suzuka, 4-7 peor.
 */
const POSICION_K = 20, POSICION_0 = 2.4;
/** Lo que puede variar cada parada (s) en las carreras con las que se promedia un plan. */
const SUERTES = [-3, -2, -1, 0, 1, 2, 3];
/** Gestionar las gomas: lo que se gastan y lo que se pierde (% de agarre) en Normal, Gestionar y Conservar (como en session.ts). */
const GESTION: [number, number][] = [[1, 0], [0.8, 0.8], [0.617, 1.7]];

export interface Estimacion {
  /** Tiempo total estimado (s, para comparar planes del mismo coche). */
  total: number;
  /** Puesto en meta si los demás hacen lo que se espera. */
  pos: number;
  /** Vueltas detrás de alguien a quien no puede pasar. */
  trafico: number;
  /** Puesto al que sale tras cada parada. */
  salidas: number[];
}
export interface PlanEstimado extends Estimacion { stints: Stint[]; stops: number; ifWorse: number }

export interface Planificador {
  /** Cuenta de un plan cualquiera (los del editor también). */
  estima: (stints: Stint[]) => PlanEstimado;
  /** Las mejores distintas; la primera es la recomendada. */
  propuestas: (n?: number) => PlanEstimado[];
  /** Las mejores de cada orden de compuestos con esos números de paradas, de mejor a peor. */
  familias: (paradas: number[]) => PlanEstimado[];
}

/** Por qué no vale un plan (null: vale). Los juegos se asignan solos, del más nuevo al más usado. */
export function planInvalido(sess: Session, car: Car, stints: { c: Compound; endLap: number }[]): string | null {
  if (!stints.length || stints[stints.length - 1].endLap !== sess.laps) return "El plan no llega a la meta.";
  let from = 0;
  for (const s of stints) { if (s.endLap <= from) return "Hay una tanda sin vueltas."; from = s.endLap; }
  if (sess.kind === "RACE" && !car.sinRegla && stints.every((s) => DRY.includes(s.c)) && new Set(stints.map((s) => s.c)).size < 2) return "Hay que usar dos compuestos de seco.";
  for (const c of new Set(stints.map((s) => s.c))) {
    const pide = stints.filter((s) => s.c === c).length, hay = juegos(car, c).length;
    if (pide > hay) return hay ? `Solo ${hay === 1 ? "queda un juego" : `quedan ${hay} juegos`} de ${COMPOUNDS[c].name.toLowerCase()}.` : `No quedan juegos de ${COMPOUNDS[c].name.toLowerCase()}.`;
  }
  return null;
}

/** Juegos disponibles de un compuesto antes de la carrera (cuenta el montado), del menos al más gastado. */
export const juegos = (car: Car, c: Compound): TyreSet[] =>
  car.e.sets.filter((s) => s.c === c && !s.returned && !s.conditionalWet && !s.punctured).sort((a, b) => setWear(a) - setWear(b));

/** Pone a cada tanda el juego que le toca: los más nuevos, a las tandas más largas. */
export function asignaJuegos(car: Car, stints: Stint[]): Stint[] {
  const out = stints.map((s) => ({ c: s.c, endLap: s.endLap }) as Stint);
  for (const c of new Set(out.map((s) => s.c))) {
    const libres = juegos(car, c);
    const largo = (i: number) => out[i].endLap - (i ? out[i - 1].endLap : 0);
    out.map((_, i) => i).filter((i) => out[i].c === c).sort((a, b) => largo(b) - largo(a) || a - b).forEach((i, k) => { if (libres[k]) out[i].setId = libres[k].id; });
  }
  return out;
}

/** `ritmos`: s por vuelta de cada coche frente a una referencia común, según libres y clasificación. */
export function planificador(sess: Session, car: Car, k: TeamKnowledge, ritmos?: Map<number, number>): Planificador {
  const L = sess.laps, loss = pitLoss(sess) + car.team.boxes;
  const grid = sess.lapOrder[0]?.length ? sess.lapOrder[0] : sess.cars.map((c) => c.id);
  const miPos = Math.max(0, grid.indexOf(car.id));
  const ritmo = (id: number) => ritmos?.get(id) ?? grid.indexOf(id) * RITMO_PUESTO;
  const mio = ritmo(car.id);
  const peor: TeamKnowledge = { ...k, profile: {}, hidden: { ...k.hidden, wearMult: Object.fromEntries(Object.entries(k.hidden.wearMult).map(([c, v]) => [c, (v as number) * 1.15])) as TeamKnowledge["hidden"]["wearMult"] } };
  // hace falta sacarle esto por vuelta a otro para pasarle en este circuito
  const necesita = 0.2 + 0.4 * sess.passHard, posicion = POSICION_K * Math.max(0, sess.passHard - POSICION_0);

  const edadMemo = new Map<string, number>();
  const edad = (kk: TeamKnowledge, c: Compound, setId?: string) => {
    const key = `${kk === k ? "" : "p"}${setId}`, hit = edadMemo.get(key);
    if (hit !== undefined) return hit;
    const set = setId ? car.e.sets.find((x) => x.id === setId) : undefined, w = set ? setWear(set) : 0;
    let a = 0;
    if (w > 0) { const p = stintProfile(sess, car, kk, c); while (a < p.wear.length - 1 && p.wear[a] < w) a++; }
    edadMemo.set(key, a);
    return a;
  };
  /** Lo que pierde cada vuelta de una tanda (s): si las gomas no llegan a ritmo normal, el piloto gestiona lo justo. */
  const tandaMemo = new Map<string, number[]>();
  const tanda = (kk: TeamKnowledge, c: Compound, a0: number, n: number): number[] => {
    const key = `${kk === k ? "" : "p"}${c}${a0}:${n}`, hit = tandaMemo.get(key);
    if (hit) return hit;
    const p = stintProfile(sess, car, kk, c), tope = COMPOUNDS[c].cliff - 0.02, fin = p.wear.length - 1;
    const at = (a: number[], x: number) => { const q = Math.min(fin, x), f = Math.floor(q); return a[f] + (a[Math.min(fin, f + 1)] - a[f]) * (q - f); };
    // la edad (a ritmo normal) a la que llega al precipicio: de ahí, lo que tiene que estirarlas
    let vida = p.wear.findIndex((w) => w > tope);
    if (vida < 0) vida = fin + 1;
    const pide = Math.max(1, vida - a0) / n, g = Math.max(GESTION[GESTION.length - 1][0], Math.min(1, pide));
    let coste = 0;
    for (let i = 1; i < GESTION.length; i++) {
      const [g0, c0] = GESTION[i - 1], [g1, c1] = GESTION[i];
      if (g < g0) coste = c0 + (c1 - c0) * Math.min(1, (g0 - g) / (g0 - g1));
    }
    const out: number[] = [];
    let antes = 0;
    for (let l = 0; l < n; l++) {
      const e = a0 + l * g, w = at(p.wear, e);
      // ni conservando llegan: lo que pasa del precipicio cuesta mucho
      const castigo = Math.max(0, w - tope) * 85 + Math.max(0, w - 0.93) * 400 + Math.max(0, e - fin) * 60;
      out.push(at(p.dt, e) + coste * sess.secPerGrip + Math.max(0, castigo - antes));
      antes = castigo;
    }
    tandaMemo.set(key, out);
    return out;
  };
  /** Salir con duro: peor tracción y gomas frías, y más caro cuanto más adelante se sale. */
  const salida = (c: Compound) => (c === "H" ? 1.8 + 4.5 * Math.max(0, 1 - miPos / 10) : 0);
  /** Lo que pierde cada vuelta de un plan por las gomas (s), con lo que cree el equipo. */
  const gomas = (kk: TeamKnowledge, stints: Stint[]): number[] => {
    const out: number[] = [];
    let from = 0;
    stints.forEach((st, i) => {
      const ls = tanda(kk, st.c, edad(kk, st.c, st.setId), Math.max(1, st.endLap - from));
      ls.forEach((x, l) => out.push(i === 0 && l === 0 ? x + salida(st.c) : x));
      from = st.endLap;
    });
    return out;
  };

  // la parrilla que se espera: cada uno a su ritmo con las estrategias normales aquí, algo movidas entre ellos
  const limpios = enumeratePlans(sess, car, k, 0, null, 0, 25).filter((p) => razonable(p.stints, L));
  const base = limpios.length ? limpios : enumeratePlans(sess, car, k, 0, null, 0, 60);
  const tipo = [base[0], base.find((p) => p.stints.map((x) => x.c).join("") !== base[0]?.stints.map((x) => x.c).join("")) ?? base[0]].filter(Boolean) as Plan[];
  const rivales = grid.filter((id) => id !== car.id).map((id, n) => {
    const plan = tipo[n % 3 === 2 ? 1 : 0];
    if (!plan) return null;
    const mueve = ((n * 7) % 5) - 2;
    const st = plan.stints.map((s, i) => (i === plan.stints.length - 1 ? s : { ...s, endLap: s.endLap + mueve }));
    const g = gomas(k, st), paradas = new Set(st.slice(0, -1).map((s) => s.endLap));
    const t = new Float64Array(L + 1);
    t[0] = grid.indexOf(id) * PUESTO_S;
    for (let l = 1; l <= L; l++) t[l] = t[l - 1] + ritmo(id) - mio + (g[l - 1] ?? 0) + (paradas.has(l) ? loss : 0);
    return t;
  }).filter((x): x is Float64Array => !!x);

  const corre1 = (g: number[], stints: Stint[], suerte: number): Estimacion => {
    const paradas = new Set(stints.slice(0, -1).map((s) => s.endLap));
    let t = miPos * PUESTO_S, trafico = 0;
    const salidas: number[] = [];
    for (let l = 1; l <= L; l++) {
      const libre = g[l - 1], para = paradas.has(l);
      let n = t + libre;
      // los de delante a los que alcanza en esta vuelta: les pasa si es bastante más rápido; si no, detrás
      let tapon = -Infinity;
      for (const r of rivales) {
        if (r[l - 1] > t && r[l] < n && !para) { n += PASADO; continue; }
        if (r[l - 1] >= t || r[l] + HUECO <= n) continue;
        if (r[l] - r[l - 1] - libre >= necesita) n += r[l] - r[l - 1] > loss * 0.6 ? 0 : PASAR;
        else if (r[l] + HUECO > tapon) tapon = r[l] + HUECO;
      }
      if (tapon > n) { n = tapon; trafico++; }
      t = n + (para ? loss + suerte : 0);
      if (para) salidas.push(1 + rivales.filter((r) => r[l] < t).length);
    }
    return { total: t - suerte * (stints.length - 1), pos: 1 + rivales.filter((r) => r[L] < t).length, trafico, salidas };
  };
  /** La media de varias carreras en las que las paradas salen algo mejor o peor: salir justo por delante de uno no es un plan. */
  const corre = (stints: Stint[]): Estimacion => {
    const g = gomas(k, stints), es = SUERTES.map((x) => corre1(g, stints, x)), m = (f: (e: Estimacion) => number) => es.reduce((a, e) => a + f(e), 0) / es.length;
    return { total: m((e) => e.total), pos: Math.round(m((e) => e.pos)), trafico: Math.round(m((e) => e.trafico)), salidas: es[0].salidas.map((_, i) => Math.round(m((e) => e.salidas[i]))) };
  };
  const suma = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const estima = (sts: Stint[]): PlanEstimado => {
    const stints = asignaJuegos(car, sts);
    const e = corre(stints);
    return { ...e, total: e.total + posicion * (stints.length - 1), stints, stops: stints.length - 1, ifWorse: suma(gomas(peor, stints)) - suma(gomas(k, stints)) };
  };

  /** Las mejores de cada orden de compuestos en aire limpio, y de esas, cómo quedan con el tráfico y el riesgo. */
  const nota = (p: PlanEstimado) => p.total + PESO_RIESGO * p.ifWorse;
  const familias = (paradas: number[]): PlanEstimado[] => {
    const min = minTanda(L), costes = new Map<string, number>();
    const coste = (c: Compound, a0: number, n: number) => {
      const key = `${c}${a0}:${n}`;
      let v = costes.get(key);
      if (v === undefined) costes.set(key, (v = suma(tanda(k, c, a0, n))));
      return v;
    };
    const edades = Object.fromEntries(DRY.map((c) => [c, juegos(car, c).map((s) => edad(k, c, s.id))])) as Record<Compound, number[]>;
    const vale = (cs: Compound[]) => (sess.kind !== "RACE" || car.sinRegla || new Set(cs).size > 1) && cs.every((c) => cs.filter((x) => x === c).length <= edades[c].length);
    const out: PlanEstimado[] = [];
    const mira = (cs: Compound[], cortes: number[][]) => {
      if (!vale(cs)) return;
      const lista = cortes.map((fin) => {
        // (los juegos se reparten igual que en asignaJuegos: el más nuevo, a la tanda más larga)
        const st = cs.map((c, i) => ({ c, n: fin[i] - (i ? fin[i - 1] : 0), i }));
        let t = salida(cs[0]);
        for (const x of st) t += coste(x.c, edades[x.c][st.filter((y) => y.c === x.c && (y.n > x.n || (y.n === x.n && y.i < x.i))).length], x.n);
        return { fin, t };
      }).sort((a, b) => a.t - b.t).slice(0, 40);
      const mejor = lista.map((x) => estima(cs.map((c, i) => ({ c, endLap: x.fin[i] })))).sort((a, b) => nota(a) - nota(b))[0];
      if (mejor) out.push(mejor);
    };
    for (const n of paradas) {
      if (n === 0) for (const a of DRY) mira([a], [[L]]);
      if (n === 1) {
        const cortes: number[][] = [];
        for (let x = min; x <= L - min; x++) cortes.push([x, L]);
        for (const a of DRY) for (const b of DRY) mira([a, b], cortes);
      }
      if (n === 2) {
        const cortes: number[][] = [];
        for (let x = min; x <= L - 2 * min; x += 2) for (let y = x + min; y <= L - min; y += 2) cortes.push([x, y, L]);
        for (const a of DRY) for (const b of DRY) for (const c of DRY) mira([a, b, c], cortes);
      }
    }
    return out.sort((a, b) => nota(a) - nota(b));
  };

  const propuestas = (n = 3): PlanEstimado[] => {
    const mejores = familias(sess.kind === "RACE" && !car.sinRegla ? [1, 2] : [0, 1]);
    if (!mejores.length) return [];
    const out = [mejores[0]];
    const mezcla = (p: PlanEstimado) => p.stints.map((x) => x.c).sort().join("");
    // la mejor con otro número de paradas, si no es un disparate, y otra distinta
    const otra = mejores.find((p) => p.stops !== out[0].stops && nota(p) - nota(out[0]) < 90);
    if (otra) out.push(otra);
    for (const p of mejores) { if (out.length >= n) break; if (nota(p) - nota(out[0]) < 25 && !out.some((x) => x === p || (mezcla(x) === mezcla(p) && x.stints[0].c === p.stints[0].c))) out.push(p); }
    return out;
  };
  return { estima, propuestas, familias };
}

/** Lo mínimo (vueltas) que dura una tanda en una propuesta. */
const minTanda = (laps: number) => Math.min(Math.max(MIN_TANDA, Math.round(laps * MIN_FRAC)), Math.floor(laps / 3));
/** ¿Tandas de una longitud que haría un equipo de verdad? */
function razonable(stints: { endLap: number }[], laps: number): boolean {
  return stints.every((s, i) => s.endLap - (i ? stints[i - 1].endLap : 0) >= minTanda(laps));
}
