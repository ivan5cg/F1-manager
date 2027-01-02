// Herramientas del muro de boxes: dónde sale tu piloto si para ahora, quién puede hacerte el
// undercut (o a quién se lo puedes hacer tú) y la evolución de los huecos con los de alrededor.
// Son estimaciones del equipo: usan su modelo de neumáticos (con su error), el ritmo reciente de
// cada coche y la pérdida en boxes del circuito; no saben qué harán los rivales.
import type { Session, Car } from "./session";
import { Compound, DRY, WET, TyreSet, setWear } from "./tyres";
import type { Stint } from "./strategy";
import { stintProfile, availableSets, NOSE_TIME, pitLossUnder, WARM_UP } from "./strategy";

/** Pérdida total de una parada ahora mismo (calle de boxes + parada), según la bandera. */
export function pitLoss(sess: Session, c: Car): number {
  const def = sess.track.def;
  // la calle de boxes está medida para que la pérdida neta en carrera sea la del circuito con una parada de 2,4 s
  const nose = c.wing > 0 && (c.nose === "yes" || (c.nose !== "no" && sess.wingLoss(c) * (sess.laps - sess.lapsDone(c)) > NOSE_TIME));
  let loss = def.boxes.perdida + (c.team.boxes - 2.4);
  if (sess.flag === "sc" || sess.flag === "sc_in") loss *= pitLossUnder(sess, "sc");
  else if (sess.flag === "vsc") loss *= pitLossUnder(sess, "vsc");
  // el cambio de morro, la sanción y la cola en el cajón (si para también el compañero) se cumplen parados: la
  // neutralización no los acorta
  return loss + sess.ajusteParada(c) + (nose ? NOSE_TIME : 0) + (c.penS ?? 0) + sess.boxWait(c);
}

/**
 * Ritmo reciente: mediana de las últimas vueltas limpias. Fuera las de boxes y las lentas: se comparan
 * con su vuelta rápida de la carrera, para que las de detrás del coche de seguridad (o del VSC) no
 * cuenten como ritmo (antes, al relanzar, un coche con vueltas de 95 s se comparaba con otro de 132 s).
 */
function recentLap(sess: Session, c: Car): number {
  const best = Number.isFinite(c.best) && c.best > 0 ? c.best : Infinity;
  const all = c.lapTimes;
  const clean: number[] = [];
  for (let i = all.length - 1; i >= Math.max(0, all.length - 12) && clean.length < 3; i--) if (all[i] < best * 1.06) clean.push(all[i]);
  if (clean.length) return clean.sort((a, b) => a - b)[Math.floor(clean.length / 2)];
  return sess.estLap(c);
}

// perfiles de neumático calculados para el muro: caché propia, para que mirar el muro no cambie
// nada de lo que usa la simulación (la caché del equipo es por compuesto, no por coche)
const cache = new WeakMap<Session, Map<string, { dt: number[]; wear: number[]; last: number }>>();

/**
 * Estimador de vueltas de un coche con un compuesto y una edad, según lo que sabe tu equipo.
 * La edad de un juego es la que corresponde a su desgaste real (no a sus vueltas: un juego que ha
 * rodado tras el coche de seguridad, o con calma, está más entero), y no se pasa de la última vuelta
 * que el perfil calcula de verdad: después el planificador rellena con un coste de castigo (+5 s por
 * vuelta) que no es ritmo.
 */
function lapModel(sess: Session, me: Car) {
  const k = me.e.knowledge;
  let mine = cache.get(sess);
  if (!mine) { mine = new Map(); cache.set(sess, mine); }
  const store = mine;
  const prof = (c: Car, comp: Compound) => {
    const hw = Math.round((k.hidden.wearMult[comp] ?? 1) * 100);
    const key = `${c.id}:${comp}:${Math.round(sess.weather.trackT / 3)}:${Math.round(sess.weather.airT / 3)}:${Math.round(sess.rubber * 5)}:${hw}`;
    let p = store.get(key);
    if (!p) {
      const sp = stintProfile(sess, c, { ...k, profile: {} }, comp);
      const done = sp.wear.findIndex((w) => w > 0.985);
      p = { dt: sp.dt, wear: sp.wear, last: done < 0 ? sp.dt.length - 1 : done };
      store.set(key, p);
    }
    return p;
  };
  /** Edad equivalente de un juego: la vuelta del perfil con su mismo desgaste. */
  const setAge = (c: Car, set: TyreSet) => {
    if (!DRY.includes(set.c)) return Math.max(0, set.laps - 1);
    const w = setWear(set);
    if (w <= 0) return 0;
    const p = prof(c, set.c);
    let a = 0;
    while (a < p.last && p.wear[a] < w) a++;
    return a;
  };
  const age = (c: Car) => (c.tyres ? setAge(c, c.tyres) : 0);
  const dt = (c: Car, comp: Compound, a: number) => {
    if (!DRY.includes(comp)) return 0;
    const p = prof(c, comp);
    return p.dt[Math.min(p.last, Math.max(0, a))];
  };
  const base = (c: Car) => recentLap(sess, c) - (c.tyres ? dt(c, c.tyres.c, age(c)) : 0);
  return {
    age,
    setAge,
    /** vuelta de c con el compuesto comp y edad a */
    lap: (c: Car, comp: Compound, a: number) => base(c) + dt(c, comp, a),
    /** su próxima vuelta con lo que lleva puesto */
    next: (c: Car) => base(c) + (c.tyres ? dt(c, c.tyres.c, age(c) + 1) : 0),
  };
}

export interface Neighbor { car: Car; gap: number; tyre: Compound | null; age: number }

export interface StopOption {
  setId: string;
  c: Compound;
  setLaps: number; // vueltas que ya lleva el juego (0 = nuevo)
  pos: number; // posición al salir
  ahead?: Neighbor; // con quién sale detrás (hueco positivo)
  behind?: Neighbor; // quién sale detrás (hueco positivo)
  catchLaps: number | null; // vueltas para alcanzar al de delante (null: no le alcanza en 15)
  lapGain: number; // s por vuelta que gana con ese juego frente a seguir
}

/** Coches en carrera con su tiempo respecto al líder (s), sin los que han abandonado. */
function field(sess: Session) {
  return sess.intervals().filter((r) => r.car.loc !== "out" && r.car.loc !== "fin");
}

const neighbor = (sess: Session, c: Car, gap: number): Neighbor => ({ car: c, gap, tyre: c.tyres?.c ?? null, age: Math.max(0, (c.tyres?.laps ?? 1) - 1) });

/** Si para ahora: posición y huecos al salir con cada compuesto disponible (el mejor juego de cada uno). */
export function stopOptions(sess: Session, me: Car): StopOption[] {
  const rows = field(sess);
  const mine = rows.find((r) => r.car === me);
  if (!mine || !me.tyres) return [];
  const loss = pitLoss(sess, me);
  const at = mine.gap + loss;
  const others = rows.filter((r) => r.car !== me).sort((a, b) => a.gap - b.gap);
  const ahead = [...others].reverse().find((r) => r.gap < at);
  const behind = others.find((r) => r.gap >= at);
  const pos = others.filter((r) => r.gap < at).length + 1;
  const m = lapModel(sess, me);
  const wet = sess.avgWater() > WET.si * 0.6;
  const keep = m.next(me);
  const avail = availableSets(me);
  const out: StopOption[] = [];
  for (const comp of ["S", "M", "H", "I", "W"] as Compound[]) {
    const set = avail[comp][0];
    if (!set) continue;
    const a0 = m.setAge(me, set);
    const myLap = m.lap(me, comp, a0);
    let catchLaps: number | null = null;
    if (ahead && !wet) {
      // hueco al salir + calentar el neumático; luego se recorta lo que va más rápido
      let gap = at - ahead.gap + WARM_UP[comp];
      const rival = ahead.car;
      for (let l = 1; l <= 15; l++) {
        gap -= m.lap(rival, rival.tyres?.c ?? "M", m.age(rival) + l) - m.lap(me, comp, a0 + l);
        if (gap <= 0.3) { catchLaps = l; break; }
      }
    }
    out.push({
      setId: set.id, c: comp, setLaps: set.laps, pos,
      ahead: ahead ? neighbor(sess, ahead.car, at - ahead.gap) : undefined,
      behind: behind ? neighbor(sess, behind.car, behind.gap - at) : undefined,
      catchLaps,
      lapGain: wet ? NaN : keep - myLap,
    });
  }
  return out;
}

export interface UndercutCase {
  rival: Car;
  gapNow: number; // hueco actual (s)
  /** Hueco tras las dos paradas: >0 sigues delante (o el rival sigue delante en "attack"). */
  after: number;
  rivalTyre: Compound;
  myTyre: Compound;
}

/** ¿La próxima parada la marca la pista y no el plan? El plan solo cuenta con seco: con gomas de agua, o con la pista mojada, no vale. */
export function paradaSegunPista(sess: Session, c: Car): boolean {
  return !!c.tyres && (!DRY.includes(c.tyres.c) || sess.avgWater() > WET.si);
}

/**
 * Las tandas que quedan, con la de ahora la primera. Con intermedios o de lluvia no se enseña el plan de seco: se
 * sigue con ellos hasta que la pista pida otra cosa, salvo que tengas una parada programada.
 */
export function tandasPendientes(sess: Session, c: Car): Stint[] {
  if (!c.tyres || DRY.includes(c.tyres.c)) return c.plan.stints.slice(c.stops);
  const set = c.pitAt && c.e.sets.find((x) => x.id === c.pitAt!.setId);
  return set ? [{ c: c.tyres.c, endLap: c.pitAt!.lap }, { c: set.c, endLap: sess.laps }] : [{ c: c.tyres.c, endLap: sess.laps }];
}

/**
 * ¿Tiene sentido hablar de undercut con este rival? «parado»: está en boxes o cambió gomas hace dos vueltas o menos.
 * «pronto»: aún lleva las de la salida casi nuevas, así que nadie gana nada parando. No basta con mirar las vueltas
 * del juego: en la vuelta 1 todos lo llevan nuevo sin haber parado.
 */
export function undercutFase(sess: Session, rival: Car): "parado" | "pronto" | "abierto" {
  if (rival.loc === "pit") return "parado";
  if (rival.stops > 0 && sess.lapsDone(rival) - rival.lastPitLap <= 2) return "parado";
  return rival.stops === 0 && (rival.tyres?.laps ?? 99) <= 2 ? "pronto" : "abierto";
}

/** El de detrás para ahora y tú respondes en la vuelta siguiente: ¿te pasa? (y lo mismo al revés con el de delante). */
export function undercut(sess: Session, me: Car): { defend?: UndercutCase; attack?: UndercutCase } {
  if (sess.avgWater() > WET.si * 0.6 || !me.tyres) return {};
  const ord = field(sess).filter((r) => r.car.loc === "track" || r.car === me);
  const i = ord.findIndex((r) => r.car === me);
  if (i < 0) return {};
  const m = lapModel(sess, me);
  const nextComp = (c: Car, isMine: boolean): Compound => {
    const avail = availableSets(c);
    if (isMine) {
      const planned = c.plan.stints[c.stops + 1]?.c;
      if (planned && avail[planned].length) return planned;
    }
    // sin espiar el plan secreto del rival: inferir por compuestos disponibles y regla de dos compuestos
    return (["M", "H", "S"] as Compound[]).find((x) => avail[x].length && x !== c.tyres?.c)
      ?? (["M", "H", "S"] as Compound[]).find((x) => avail[x].length) ?? "M";
  };
  const res: { defend?: UndercutCase; attack?: UndercutCase } = {};
  const behind = ord[i + 1];
  if (behind && behind.lapsDown === ord[i].lapsDown && behind.car.tyres) {
    const b = behind.car, gapNow = behind.gap - ord[i].gap;
    const xb = nextComp(b, false), xm = nextComp(me, true);
    const after = gapNow + pitLoss(sess, b) - pitLoss(sess, me)
      + m.lap(b, xb, 0) - m.next(me)
      + m.lap(b, xb, 1) - m.lap(me, xm, 0);
    res.defend = { rival: b, gapNow, after, rivalTyre: xb, myTyre: xm };
  }
  const ahead = ord[i - 1];
  if (ahead && ahead.lapsDown === ord[i].lapsDown && ahead.car.tyres) {
    const a = ahead.car, gapNow = ord[i].gap - ahead.gap;
    const xa = nextComp(a, false), xm = nextComp(me, true);
    const after = gapNow + pitLoss(sess, me) - pitLoss(sess, a)
      + m.lap(me, xm, 0) - m.next(a)
      + m.lap(me, xm, 1) - m.lap(a, xa, 0);
    res.attack = { rival: a, gapNow, after, rivalTyre: xa, myTyre: xm };
  }
  return res;
}

/** Huecos (s) de tu piloto con otros coches al pasar por meta en sus últimas vueltas. >0: el otro va delante. */
export function gapHistory(sess: Session, me: Car, others: Car[], laps = 15): { lap: number; gaps: (number | null)[] }[] {
  const N = sess.N;
  const done = Math.floor(Math.max(0, me.msK) / N);
  const out: { lap: number; gaps: (number | null)[] }[] = [];
  for (let L = Math.max(1, done - laps + 1); L <= done; L++) {
    const k = L * N;
    const tm = me.cross[k];
    if (tm === undefined) continue;
    out.push({ lap: L, gaps: others.map((o) => (o.cross[k] === undefined ? null : tm - o.cross[k])) });
  }
  return out;
}
