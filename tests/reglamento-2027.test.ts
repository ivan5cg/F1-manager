// Tests del Reglamento Deportivo FIA 2027 (Sección B, Issue 02 del 10/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { circuit, TEAMS } from "../scripts/banco";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { Q_PARTS, Q_PARTS_2027 } from "../src/sim/session";
import { quotaFor, puPenalty, nextPuPenalty, type PuState } from "../src/sim/powerunit";
import { newSet } from "../src/sim/tyres";

function buildSession(circuitId: string, kind: "Q" | "SQ" | "SPRINT" | "RACE", year?: number, seed = 42) {
  const { def, track } = circuit(circuitId);
  const st = newWeekend(1, def, TEAMS, seed);
  if (kind === "SQ" || kind === "SPRINT") st.sprint = true;
  st.year = year;
  const wk = new Weekend(st, track, TEAMS, TEAMS[0].id);
  return { wk, st, sess: wk.build(kind) };
}

test("Bloque 1 · Clasificación 2027: Q3 de 13 min y pausas de 7 min en Q y SQ", () => {
  const q26 = buildSession("monza", "Q", 2026).sess;
  assert.deepEqual(q26.parts.map((p) => p.minutes), Q_PARTS.map((p) => p.minutes));
  assert.deepEqual(q26.breaks, [7, 8]);

  const q27 = buildSession("monza", "Q", 2027).sess;
  assert.deepEqual(q27.parts.map((p) => p.minutes), Q_PARTS_2027.map((p) => p.minutes));
  assert.equal(q27.parts[2].minutes, 13);
  assert.deepEqual(q27.breaks, [7, 7]);

  const sq26 = buildSession("silverstone", "SQ", 2026).sess;
  assert.deepEqual(sq26.breaks, [7, 5]);

  const sq27 = buildSession("silverstone", "SQ", 2027).sess;
  assert.deepEqual(sq27.breaks, [7, 7]);
});

test("Bloque 1 · Sprint: límite de duración de 1 h y ventana de 1,5 h con bandera roja", () => {
  const { sess } = buildSession("silverstone", "SPRINT", 2027);
  assert.ok(sess.laps > 5);
  sess.wall = 3601;
  sess.suspended = 0;
  (sess as unknown as { onLeaderLap: (lap: number) => void }).onLeaderLap(3);
  assert.equal(sess.laps, 3, "la sprint termina en la vuelta en que se supera 1 h");
  assert.ok(sess.chequered);

  const { sess: s2 } = buildSession("silverstone", "SPRINT", 2027);
  s2.flag = "red";
  s2.flagTimer = 0;
  s2.redReason = "crash";
  s2.wall = 5400 - 500;
  s2.step();
  assert.ok(s2.finished && s2.shortened !== null, "la sprint se suspende definitivamente al acercarse a 1,5 h");
});

test("Bloque 1 · Doble bandera amarilla anula la vuelta lanzada en LTCS desde 2027", () => {
  const run = (year: number) => {
    const { sess } = buildSession("monza", "Q", year);
    const c = sess.cars[0];
    c.loc = "track";
    c.tyres = c.e.sets[0];
    c.run = { kind: "quali", setId: c.e.sets[0].id, pushLaps: 1, fuel: 5, phase: "push", done: 0, startT: 0, lapsData: [] };
    c.lapValid = true;
    sess.flag = "green";
    sess.yellows = [{ ms: 5, until: 1000, double: true }];
    (sess as unknown as { onMsEnter: (car: typeof c, k: number) => void }).onMsEnter(c, 5);
    return c.lapValid;
  };
  assert.equal(run(2026), true, "en 2026 solo se penaliza con tiempo perdido");
  assert.equal(run(2027), false, "en 2027 la doble amarilla anula la vuelta");
});

test("Bloque 1 · Parrilla: > 15 puestos al fondo y compactación de sanciones temporales", () => {
  const { wk, st } = buildSession("monza", "RACE", 2027);
  const ids = wk.entrants().map((e) => e.id);
  st.results.Q = ids.map((id, i) => ({ id, pos: i + 1, best: 80 + i, time: 0, laps: 5, status: "ok" as const, stops: 0 }));
  // P1 (+20 -> fondo), P2 (+2 -> temporal 4), P3 (+1 -> temporal 4, más lento que P2 así que P3 conserva la 4 y P2 va delante)
  st.gridPens = {
    [ids[0]]: { places: 20, why: "motor" },
    [ids[1]]: { places: 2, why: "toque" },
    [ids[2]]: { places: 1, why: "impedir" },
  };
  const g = wk.grid("RACE");
  assert.equal(g.length, ids.length);
  assert.equal(g[g.length - 1], ids[0], "más de 15 puestos sale el último");
  assert.ok(g.indexOf(ids[1]) < g.indexOf(ids[2]), "a igual posición temporal, el más rápido en Q va delante");
  assert.equal(g[0], ids[3], "los no sancionados suben a ocupar los huecos libres");
  assert.equal(g[1], ids[4]);
  assert.equal(g[2], ids[1]);
  assert.equal(g[3], ids[2]);
});

test("Bloque 1 · Unidades de potencia: sanción progresiva 10/5 y cupo 3 en 2029+", () => {
  assert.equal(quotaFor(24, 2026), 5); // fórmula existente escalada (24*2/9 = 5.33 -> 5)
  assert.equal(quotaFor(24, 2028), 5);
  assert.equal(quotaFor(24, 2029), 3, "desde 2029 se quita la unidad extra en calendario completo");
  assert.equal(quotaFor(9, 2029), 2, "la temporada corta sigue escalada");

  const p1: PuState = { quota: 4, base: 4, cur: 4, units: [{ km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }] };
  assert.equal(puPenalty(p1), 10, "primera unidad extra: 10 puestos");
  assert.equal(nextPuPenalty({ ...p1, base: 5 }), 5, "siguiente unidad extra costaría 5 puestos");

  const p2: PuState = { quota: 4, base: 4, cur: 5, units: [{ km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }] };
  assert.equal(puPenalty(p2), 15, "dos unidades extra en el mismo GP: 10 + 5");

  const p3: PuState = { quota: 4, base: 5, cur: 5, units: [{ km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }, { km: 0 }] };
  assert.equal(puPenalty(p3), 5, "segunda unidad extra en un GP posterior: 5 puestos");
});

test("Bloque 1 · Carrera suspendida sin 2 compuestos: +30 s en 2027+", () => {
  const run = (year: number) => {
    const { sess } = buildSession("monza", "RACE", year);
    sess.cars.forEach((c) => {
      c.loc = "track";
      c.cross = Array.from({ length: 10 * sess.N + 1 }, (_, k) => k * 2 + c.id * 0.1);
      c.msK = 10 * sess.N;
      c.usedCompounds = new Set(["M"]);
    });
    // Solo el primer coche ha cumplido la regla de 2 compuestos
    sess.cars[0].usedCompounds = new Set(["M", "H"]);
    sess.redLap = 10;
    (sess as unknown as { abandon: (why: string) => void }).abandon("lluvia");
    return sess.results();
  };

  const r26 = run(2026);
  assert.equal(r26[1].pen, undefined, "en 2026 no se suman 30 s");

  const r27 = run(2027);
  assert.equal(r27[0].pen, undefined, "quien usó 2 compuestos no recibe +30 s");
  assert.equal(r27[1].pen, 30, "quien no usó 2 compuestos recibe +30 s");
  assert.ok(r27.every((r) => r.status !== "dsq"), "no se descalifica en carrera suspendida");
  // verificar que setear una goma S no afecta a la importación de newSet
  assert.equal(newSet("S", "S1").c, "S");
});

test("Bloque 1 · Secuencia de salida Pre-Start de 5 s desde 2027", () => {
  const s26 = buildSession("monza", "RACE", 2026).sess;
  assert.equal(s26.preStartS(), 0);
  assert.equal(s26.isPreStart(), false);

  const s27 = buildSession("monza", "RACE", 2027).sess;
  assert.equal(s27.preStartS(), 5);
  assert.equal(s27.isPreStart(), true);
  assert.equal(s27.startLights(), 0);
  assert.equal(s27.startHoldMax(), s26.startHoldMax() + 5);

  s27.startHold = 4.9;
  assert.equal(s27.isPreStart(), true);
  assert.equal(s27.startLights(), 0);

  s27.startHold = 6.1;
  assert.equal(s27.isPreStart(), false);
  assert.equal(s27.startLights(), 1);
});
