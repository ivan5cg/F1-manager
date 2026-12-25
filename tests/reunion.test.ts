// Reunión de estrategia antes de la carrera (PLAN-PADDOCK-GP.md, fase 1): datos deterministas, la decisión llega a la
// carrera (plan A, plan B y compromiso) y sin reunión la carrera es la de siempre.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend, type WeekendState } from "../src/sim/weekend";
import type { Session, TeamDef } from "../src/sim/session";
import {
  compromisoDe,
  decidirReunion,
  lineasApertura,
  lineasCierre,
  lineasPiloto,
  prepararReunion,
  reunionAutomatica,
  sugerirPlanB,
  MAX_DELTA,
  type EleccionPiloto,
  type ReunionState,
} from "../src/sim/reunion";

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

test("la reunión da opciones y preferencias deterministas y no toca el fin de semana", () => {
  const st = antesDeCarrera();
  const antes = JSON.stringify(st);
  const d1 = prepararReunion(st, track, teams, EQUIPO)!;
  assert.equal(JSON.stringify(st), antes, "preparar la reunión no cambia el estado");
  const d2 = prepararReunion(st, track, teams, EQUIPO)!;
  assert.deepEqual(d1, d2);
  assert.equal(d1.pilotos.length, 2);
  for (const p of d1.pilotos) {
    assert.ok(p.opciones.length >= 1, `${p.abrev}: al menos una estrategia`);
    assert.ok(p.opciones.every((o) => o.delta <= MAX_DELTA), `${p.abrev}: ninguna estrategia absurda`);
    assert.ok(p.recomendada < p.opciones.length && p.prefPiloto < p.opciones.length && p.prefIngeniero < p.opciones.length);
    assert.ok(p.motivoPiloto && p.motivoIngeniero && p.motivoEstratega);
    assert.equal(p.opciones[0].delta, 0);
  }
  const lineas = [...lineasApertura(d1, "GP de Gran Bretaña"), ...d1.pilotos.flatMap(lineasPiloto)];
  assert.ok(lineas.every((l) => l.texto.length > 5 && !l.texto.includes("undefined") && !l.texto.includes("NaN")));
});

test("no prepara reunión si lo siguiente no es la carrera", () => {
  const st = newWeekend(def.ronda, def, teams, 7);
  assert.equal(prepararReunion(st, track, teams, EQUIPO), null);
});

test("el plan A, el plan B y el compromiso llegan a la carrera", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const el: EleccionPiloto[] = d.pilotos.map((p) => {
    const planA = p.opciones.length - 1; // la última: no la de por defecto
    const b = sugerirPlanB(p, planA);
    return { carId: p.carId, planA, planB: b.planB, disparador: b.disparador };
  });
  st.reunion = decidirReunion(d, el, "congeladas", d.pilotos[0].carId);
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  for (const p of d.pilotos) {
    const c = sess.carById(p.carId);
    const reu: ReunionState = st.reunion!;
    const r = reu.pilotos.find((x) => x.carId === p.carId)!;
    assert.equal(seq(c.plan.stints), seq(r.planA), `${p.abrev}: sale con el plan A (sus compuestos)`);
    if (sess.startWater(c) <= 0.1) assert.equal(c.tyres?.c, r.planA[0].c, `${p.abrev}: con el neumático del plan A`);
    assert.equal(c.compromiso, r.compromiso);
    if (r.planB) assert.equal(c.planB?.estado, "armado");
  }
});

test("pasar al plan B rehace el plan con sus paradas", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const p = d.pilotos[0];
  const a = p.opciones.findIndex((o) => o.stops === 1);
  const b = p.opciones.findIndex((o) => o.stops === 2);
  if (a < 0 || b < 0) return; // (sin una de 1 y otra de 2 paradas no hay nada que probar)
  st.reunion = decidirReunion(d, [{ carId: p.carId, planA: a, planB: b, disparador: "desgaste" }], "libres");
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  sess.autoPlayers = true;
  const c = sess.carById(p.carId);
  while (sess.lapsDone(c) < 6) sess.step();
  assert.ok(sess.activatePlanB(c));
  assert.equal(c.planB!.estado, "activo");
  assert.equal(c.plan.stints.length - 1, 2, "dos paradas desde aquí");
});

test("el compromiso sigue al piloto: hacerle caso sube, contradecir a un volcánico baja", () => {
  const st = antesDeCarrera();
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const lec = d.pilotos.find((p) => p.nombre === "Charles Leclerc")!;
  const otra = lec.opciones.findIndex((_, i) => i !== lec.prefPiloto && i !== lec.prefIngeniero);
  const si = compromisoDe(lec, { carId: lec.carId, planA: lec.prefPiloto, planB: null, disparador: "desgaste" }, "libres", undefined, d.pilotos);
  assert.ok(si >= 0.5);
  if (otra >= 0) {
    const no = compromisoDe(lec, { carId: lec.carId, planA: otra, planB: null, disparador: "desgaste" }, "libres", undefined, d.pilotos);
    assert.ok(no < 0, `contradecir a Leclerc baja su compromiso (${no})`);
  }
  const r = decidirReunion(d, d.pilotos.map((p) => ({ carId: p.carId, planA: p.prefPiloto, planB: null, disparador: "desgaste" })), "libres");
  assert.ok(lineasCierre(d, r).length >= 3);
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
  const p = d.pilotos[0];
  const b = sugerirPlanB(p, 0);
  if (b.planB === null) return;
  st.reunion = decidirReunion(d, [{ carId: p.carId, planA: 0, planB: b.planB, disparador: "coche_seguridad" }], "libres");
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

test("la crónica entra en la reunión: la tanda larga, la clasificación, el circuito y la tensión", () => {
  const st = antesDeCarrera();
  st.hechos = {
    FP2: [{ tipo: "tanda_larga", sesion: "FP2", piloto: "Charles Leclerc", n: 0.14, ref: 0.1, c: "M", mio: true, peso: 0.6, texto: "" }],
    Q: [{ tipo: "molestado", sesion: "Q", piloto: "Charles Leclerc", otro: "Lando Norris", mio: true, peso: 0.6, texto: "" }],
  };
  const hilos = [{ id: "x", tipo: "pique_companeros" as const, desde: 2, pilotos: ["Charles Leclerc", "Lewis Hamilton"], intensidad: 0.6, datos: {}, ultimo: "Se tocaron en Monza." }];
  // (de Silverstone no hay nada especial que decir; de Baréin, el asfalto)
  assert.equal(prepararReunion(st, track, teams, EQUIPO, { def })!.circuito, undefined);
  const bahrein = JSON.parse(readFileSync("data/circuitos/bahrein.json", "utf8"));
  const d = prepararReunion(st, track, teams, EQUIPO, { hilos, def: bahrein })!;
  const lec = d.pilotos.find((p) => p.nombre === "Charles Leclerc")!;
  assert.match(lec.dato ?? "", /Libres 2 perdió 0,140 s por vuelta con el medio, más que la media/);
  assert.match(lec.motivoPiloto, /^Lo de Norris en la clasificación/);
  assert.match(d.circuito ?? "", /gomas/);
  assert.match(d.tension ?? "", /Leclerc y Hamilton hay tensión de verdad/);
  assert.match(lineasApertura(d, "GP").map((l) => l.texto).join(" "), /Sin tandas largas en los libres/);
  assert.ok(lineasPiloto(lec)[0].texto.includes(lec.dato!));
});

test("la prioridad elegida en la reunión llega a Session.reunionPrioridad", () => {
  const st = antesDeCarrera(23);
  const d = prepararReunion(st, track, teams, EQUIPO)!;
  const [p0, p1] = d.pilotos;
  st.reunion = decidirReunion(
    d,
    [
      { carId: p0.carId, planA: 0, planB: null, disparador: "desgaste" },
      { carId: p1.carId, planA: 0, planB: null, disparador: "desgaste" },
    ],
    "libres",
    p1.carId,
  );
  const sess = new Weekend(st, track, teams, EQUIPO).build("RACE");
  assert.equal(sess.reunionPrioridad, p1.carId, "Session debe exponer la prioridad elegida en la reunión");
});

