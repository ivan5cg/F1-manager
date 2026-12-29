// Reunión de estrategia antes de la carrera: propuestas con sentido y deterministas, la decisión llega a la carrera (plan
// A, plan B, órdenes y compromiso) y sin reunión la carrera es la de siempre.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend, type WeekendState } from "../src/sim/weekend";
import type { Car, Session, TeamDef } from "../src/sim/session";
import { compromisoDe, decidirReunion, montarReunion, prepararReunion, reunionAutomatica, sugerirPlanB, ANTES, type EleccionPiloto, type Ordenes } from "../src/sim/reunion";

const def = JSON.parse(readFileSync("data/circuitos/silverstone.json", "utf8"));
const teams = JSON.parse(readFileSync("data/equipos-2026.json", "utf8")).equipos as TeamDef[];
const track = buildTrack(def);
const EQUIPO = "ferrari";

/** Un fin de semana parado justo antes de la carrera (sin clasificación: parrilla por orden de inscripción). */
function antesDeCarrera(seed = 7): WeekendState {
  const st = newWeekend(def.ronda, def, teams, seed);
  const wk = new Weekend(st, track, teams, EQUIPO);
  st.next = wk.sessions().indexOf("RACE");
  return st;
}

const seq = (s: { c: string }[]) => s.map((x) => x.c).join("");

const elige = (carId: number, planA: EleccionPiloto["planA"], mas: Partial<EleccionPiloto> = {}): EleccionPiloto => ({ carId, planA, planB: null, disparador: "desgaste", ...mas });

test("la reunión da opciones y preferencias deterministas y no toca el fin de semana", () => {
  const st = antesDeCarrera();
  const antes = JSON.stringify(st);
  const d1 = prepararReunion(st, track, teams, EQUIPO)!;
  assert.equal(JSON.stringify(st), antes, "preparar la reunión no cambia el estado");
  assert.deepEqual(prepararReunion(st, track, teams, EQUIPO)!, d1);
  assert.equal(d1.pilotos.length, 2);
  for (const p of d1.pilotos) {
    assert.ok(p.opciones.length >= 2, `${p.abrev}: hay con qué comparar`);
    assert.ok(p.recomendada < p.opciones.length && p.prefPiloto < p.opciones.length);
    assert.ok(p.motivoPiloto && p.motivoEstratega && !/undefined|NaN/.test(p.motivoPiloto + p.motivoEstratega));
    assert.ok(Math.abs(Math.min(...p.opciones.map((o) => o.delta))) < 1e-9, "la diferencia es con la más rápida");
  }
});

test("las propuestas son estrategias de verdad: sin tandas ridículas, con la regla cumplida y una alternativa con otras paradas", () => {
  for (const id of ["silverstone", "imola", "singapur", "miami", "monza", "austin"]) {
    const df = JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8")), tr = buildTrack(df);
    const st = newWeekend(df.ronda, df, teams, 5);
    st.next = new Weekend(st, tr, teams, EQUIPO).sessions().indexOf("RACE");
    const mesa = montarReunion(st, tr, teams, EQUIPO)!;
    for (const p of mesa.datos.pilotos) {
      for (const o of p.opciones) {
        assert.equal(mesa.invalido(p.carId, o.stints), null, `${id}: ${o.nombre}`);
        const cortas = o.stints.map((x, i) => x.endLap - (i ? o.stints[i - 1].endLap : 0));
        assert.ok(Math.min(...cortas) >= 8, `${id}: ninguna tanda de ${Math.min(...cortas)} vueltas (${o.nombre})`);
        assert.equal(o.salidas.length, o.stops);
      }
      assert.ok(new Set(p.opciones.map((o) => o.stops)).size > 1, `${id}: se puede comparar con otro número de paradas`);
    }
  }
});

test("el editor calcula cualquier plan y dice por qué uno no vale", () => {
  const m = montarReunion(antesDeCarrera(), track, teams, EQUIPO)!, id = m.datos.pilotos[0].carId, L = m.datos.vueltas;
  assert.match(m.invalido(id, [{ c: "M", endLap: 20 }, { c: "M", endLap: L }])!, /dos compuestos/);
  assert.match(m.invalido(id, [{ c: "M", endLap: 20 }])!, /meta/);
  assert.match(m.invalido(id, [{ c: "M", endLap: 20 }, { c: "H", endLap: 20 }, { c: "H", endLap: L }])!, /sin vueltas/);
  assert.match(m.invalido(id, [10, 20, 30, L].map((endLap, i) => ({ c: i ? "H" as const : "M" as const, endLap })))!, /juego/);
  const bien = m.estima(id, [{ c: "M", endLap: 22 }, { c: "H", endLap: L }]), mal = m.estima(id, [{ c: "M", endLap: 4 }, { c: "H", endLap: L }]);
  assert.ok(bien.total < mal.total && bien.stints.every((s) => s.setId), "parar en la vuelta 4 sale peor");
});

test("la previsión de la reunión es de hora y media antes y cubre la carrera", () => {
  const st = antesDeCarrera(), wk = new Weekend(st, track, teams, EQUIPO);
  const a = wk.previsionReunion(80, ANTES, 92);
  assert.equal(a.salida - a.hora, 90);
  assert.ok(Math.abs(a.weather.clock - a.hora) < 1.01);
  assert.equal(a.tramos.length, 7);
  assert.ok(a.tramos.every((x) => x.prob >= 0 && x.prob <= 1));
  assert.deepEqual(wk.previsionReunion(80, ANTES, 92).tramos, a.tramos);
});

test("no prepara reunión si lo siguiente no es la carrera", () => {
  const st = newWeekend(def.ronda, def, teams, 7);
  assert.equal(prepararReunion(st, track, teams, EQUIPO), null);
});

test("el plan (también uno del editor), el plan B, las órdenes y el compromiso llegan a la carrera", () => {
  const st = antesDeCarrera();
  const m = montarReunion(st, track, teams, EQUIPO)!, d = m.datos;
  const el = d.pilotos.map((p, i) => {
    const planA = i ? p.opciones[p.opciones.length - 1].stints : m.estima(p.carId, [{ c: "H", endLap: 31 }, { c: "M", endLap: d.vueltas }]).stints;
    return elige(p.carId, planA, { planB: sugerirPlanB(p, planA), ordenes: i ? undefined : { sc: true } });
  });
  st.reunion = decidirReunion(d, el, "congeladas", d.pilotos[0].carId);
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  for (const r of st.reunion.pilotos) {
    const c = sess.carById(r.carId);
    assert.deepEqual(c.plan.stints, r.planA, `${c.d.abrev}: sale con el plan tal cual`);
    if (sess.startWater(c) <= 0.1) assert.equal(c.tyres?.c, r.planA[0].c);
    assert.equal(c.compromiso, r.compromiso);
    if (r.planB) assert.equal(c.planB?.estado, "armado");
  }
  assert.deepEqual(sess.carById(d.pilotos[0].carId).ordenes, { sc: true });
});

test("pasar al plan B rehace el plan con sus paradas", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const p = d.pilotos[0];
  const a = p.opciones.find((o) => o.stops === 1)!, b = p.opciones.find((o) => o.stops === 2)!;
  st.reunion = decidirReunion(d, [elige(p.carId, a.stints, { planB: b.stints })], "libres");
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  sess.autoPlayers = true;
  const c = sess.carById(p.carId);
  while (sess.lapsDone(c) < 6) sess.step();
  assert.ok(sess.activatePlanB(c));
  assert.equal(c.planB!.estado, "activo");
  assert.equal(c.plan.stints.length - 1, 2, "dos paradas desde aquí");
});

test("el compromiso sigue al piloto: hacerle caso sube, contradecir a un volcánico baja", () => {
  const d = prepararReunion(antesDeCarrera(), track, teams, EQUIPO)!;
  const lec = d.pilotos.find((p) => p.nombre === "Charles Leclerc")!, pide = lec.opciones[lec.prefPiloto];
  const k = (s: EleccionPiloto["planA"]) => compromisoDe(lec, elige(lec.carId, s), "libres", undefined, d.pilotos);
  assert.ok(k(pide.stints) >= 0.5);
  // moverle una parada un par de vueltas no es llevarle la contraria
  assert.equal(k(pide.stints.map((x, i, l) => (i < l.length - 1 ? { ...x, endLap: x.endLap + 2 } : x))), k(pide.stints));
  const otra = lec.opciones.find((o) => o.stops !== pide.stops)!;
  assert.ok(k(otra.stints) < 0);
});

test("sin reunión (o saltándola) la carrera es la de siempre", () => {
  const corre = (st: WeekendState) => {
    const s: Session = new Weekend(st, track, teams, EQUIPO).build("RACE");
    s.autoPlayers = true;
    while (s.leaderLap < 12 && !s.finished) s.step();
    return s.cars.map((c) => `${c.id}:${c.s.toFixed(3)}:${c.stops}`).join("|");
  };
  const a = antesDeCarrera(11);
  const b = antesDeCarrera(11);
  b.reunion = reunionAutomatica();
  assert.equal(corre(a), corre(b));
});

test("el coche de seguridad hace saltar el plan B: el estratega lo propone y se puede descartar", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const p = d.pilotos[0], a = p.opciones[0].stints;
  st.reunion = decidirReunion(d, [elige(p.carId, a, { planB: sugerirPlanB(p, a), disparador: "coche_seguridad" })], "libres");
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  const avisos: string[] = [];
  sess.onEvent = (e) => { if (e.code === "planB") avisos.push(e.text); };
  const c = sess.carById(p.carId);
  while (sess.lapsDone(c) < 8) sess.step();
  assert.equal(c.planB!.estado, "armado");
  sess.deploy("sc", "prueba");
  assert.equal(c.planB!.estado, "ofrecido");
  assert.ok(avisos.some((t) => /plan B/.test(t)), "el estratega lo dice por radio");
  sess.dismissPlanB(c);
  assert.equal(c.planB!.estado, "descartado");
});

test("con gomas de agua el plan B no salta, y el que estaba ofrecido se retira", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const p = d.pilotos[0], a = p.opciones[0].stints;
  st.reunion = decidirReunion(d, [elige(p.carId, a, { planB: sugerirPlanB(p, a), disparador: "coche_seguridad" })], "libres");
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  const c = sess.carById(p.carId);
  const pon = (k: "I" | "M") => sess.mount(c, c.e.sets.find((x) => x.c === k && x !== c.tyres && !x.returned)!);
  const vuelta = () => { const v = sess.lapsDone(c); while (sess.lapsDone(c) === v) sess.step(); };
  while (sess.lapsDone(c) < 8) sess.step();
  pon("I");
  sess.deploy("sc", "prueba");
  assert.equal(c.planB!.estado, "armado", "con intermedios no se propone");
  // ofrecido en seco y sin contestar cuando llega el agua: no se puede activar y al cerrar la vuelta se retira
  const plan = structuredClone(c.plan.stints);
  c.planB!.estado = "ofrecido";
  assert.equal(sess.activatePlanB(c), false);
  assert.deepEqual(c.plan.stints, plan);
  assert.equal(c.planB!.estado, "armado");
  c.planB!.estado = "ofrecido";
  vuelta();
  assert.equal(c.planB!.estado, "armado");
  // de vuelta en seco, sigue disponible
  pon("M");
  while (sess.flag !== "green") sess.step();
  sess.deploy("sc", "prueba");
  assert.equal(c.planB!.estado, "ofrecido");
});

/** Carrera con una orden puesta al primer piloto, parada en la vuelta `v` con bandera verde. */
function conOrden(ordenes: Ordenes, v: number, parada = 24): { s: Session; c: Car } {
  const st = antesDeCarrera(9);
  const m = montarReunion(st, track, teams, EQUIPO)!, id = m.datos.pilotos[0].carId;
  st.reunion = decidirReunion(m.datos, [elige(id, m.estima(id, [{ c: "M", endLap: parada }, { c: "H", endLap: m.datos.vueltas }]).stints, { ordenes })], "libres");
  const s = new Weekend(st, track, teams, EQUIPO).build("RACE"), c = s.carById(id);
  (s as unknown as { checkReliability: () => void }).checkReliability = () => {};
  while (s.lapsDone(c) < v || s.flag !== "green") s.step();
  return { s, c };
}

test("orden «parar con coche de seguridad»: entra solo si las gomas ya llevan vueltas", () => {
  const si = conOrden({ sc: true }, 12);
  si.s.deploy("sc", "prueba", 0.8, 200);
  assert.equal(si.c.e.sets.find((x) => x.id === si.c.pitRequest)?.c, "H", "pide el duro del plan");
  const pronto = conOrden({ sc: true }, 3);
  pronto.s.deploy("sc", "prueba", 0.8, 200);
  assert.equal(pronto.c.pitRequest, null, "con tres vueltas no");
  const sin = conOrden({}, 12);
  sin.s.deploy("sc", "prueba", 0.8, 200);
  assert.equal(sin.c.pitRequest, null, "sin la orden, decides tú");
});

test("orden «cubrir el undercut»: responde al que le sigue de cerca, no al que va lejos", () => {
  for (const cerca of [true, false]) {
    const { s, c } = conOrden({ cubrir: true }, 16);
    while (!s.cars.some((x) => x.team !== c.team && x.loc === "track" && s.lapsDone(x) === s.lapsDone(c)) || s.track.pit.entry - (c.s % s.L) < 500) s.step();
    const r = s.cars.find((x) => x.team !== c.team && x.loc === "track" && s.lapsDone(x) === s.lapsDone(c))!;
    r.stops = c.stops;
    s.gapBetween = () => (cerca ? 1.5 : 9);
    r.pitRequest = s.bestSetFor(r, "H")!.id;
    const stops = r.stops, t0 = s.t;
    while (r.loc === "track" && r.stops === stops && s.t - t0 < 200) s.step();
    assert.equal(!!c.pitRequest, cerca);
  }
});

test("orden «parar en la vuelta del plan»: entra en la vuelta prevista", () => {
  const { s, c } = conOrden({ plan: true }, 10, 14);
  const t0 = s.t;
  while (!c.stops && s.t - t0 < 900) s.step();
  assert.ok(Math.abs(c.lastPitLap - 14) <= 1, `paró en la ${c.lastPitLap}`);
});

test("la crónica entra en la reunión: la tanda larga, el circuito y la tensión", () => {
  const st = antesDeCarrera();
  st.hechos = { FP2: [{ tipo: "tanda_larga", sesion: "FP2", piloto: "Charles Leclerc", n: 0.14, ref: 0.1, c: "M", mio: true, peso: 0.6, texto: "" }] };
  const hilos = [{ id: "x", tipo: "pique_companeros" as const, desde: 2, pilotos: ["Charles Leclerc", "Lewis Hamilton"], intensidad: 0.6, datos: {}, ultimo: "Se tocaron en Monza." }];
  // (de Silverstone no hay nada especial que decir; de Baréin, el asfalto)
  assert.equal(prepararReunion(st, track, teams, EQUIPO, { def })!.circuito, undefined);
  const bahrein = JSON.parse(readFileSync("data/circuitos/bahrein.json", "utf8"));
  const d = prepararReunion(st, track, teams, EQUIPO, { hilos, def: bahrein })!;
  const lec = d.pilotos.find((p) => p.nombre === "Charles Leclerc")!;
  assert.match(lec.dato ?? "", /Libres 2 perdió 0,140 s por vuelta con el medio, más que la media/);
  assert.match(d.circuito ?? "", /gomas/);
  assert.match(d.tension ?? "", /Leclerc y Hamilton hay tensión de verdad/);
});

test("la prioridad elegida en la reunión llega a Session.reunionPrioridad", () => {
  const st = antesDeCarrera(23);
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  st.reunion = decidirReunion(d, d.pilotos.map((p) => elige(p.carId, p.opciones[0].stints)), "libres", d.pilotos[1].carId);
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  assert.equal(sess.reunionPrioridad, d.pilotos[1].carId, "Session debe exponer la prioridad elegida en la reunión");
});
