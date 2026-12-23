// Tests del Reglamento Deportivo FIA 2027 (Sección B, Issue 02 del 10/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { circuit, TEAMS } from "../scripts/banco";
import { Weekend, newWeekend, raceLapsOf, newPreseasonWeekend } from "../src/sim/weekend";
import { Q_PARTS, Q_PARTS_2027 } from "../src/sim/session";
import { quotaFor, puPenalty, nextPuPenalty, type PuState } from "../src/sim/powerunit";
import { allocation, newSet, DRY } from "../src/sim/tyres";

function buildSession(circuitId: string, kind: "Q" | "SQ" | "SPRINT" | "RACE" | "FP1", year?: number, seed = 42) {
  const { def, track } = circuit(circuitId);
  const st = newWeekend(1, def, TEAMS, seed, year);
  if (kind === "SQ" || kind === "SPRINT") st.sprint = true;
  st.year = year;
  const wk = new Weekend(st, track, TEAMS, TEAMS[0].id);
  return { wk, st, track, def, sess: wk.build(kind) };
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
  s26.laps = s27.laps;
  assert.equal(s27.startHoldMax(), s26.startHoldMax() + 5);

  s27.startHold = 4.9;
  assert.equal(s27.isPreStart(), true);
  assert.equal(s27.startLights(), 0);

  s27.startHold = 6.1;
  assert.equal(s27.isPreStart(), false);
  assert.equal(s27.startLights(), 1);
});

test("Bloque 2 · Distancia de carrera: 290 km en 2027, 305 km en 2026/2028+ y Mónaco 260 km", () => {
  const { def, track } = circuit("monza");
  const l26 = raceLapsOf(def, track.length, 2026);
  const l27 = raceLapsOf(def, track.length, 2027);
  const l28 = raceLapsOf(def, track.length, 2028);
  assert.equal(l26, def.vueltas);
  assert.equal(l28, def.vueltas);
  assert.equal(l27, Math.ceil(290_000 / track.length));
  assert.ok(l27 < l26, `Monza 2027 (${l27}) debe tener menos vueltas que 2026 (${l26})`);

  const mon = circuit("monaco");
  assert.equal(raceLapsOf(mon.def, mon.track.length, 2027), Math.ceil(260_000 / mon.track.length));
});

test("Bloque 2 · Dotación de neumáticos 2027 y reserva de Q3 dentro de los 8 blandos", () => {
  const count = (sets: ReturnType<typeof allocation>, c: string) => sets.filter((s) => s.c === c).length;

  const n26 = allocation(false, 2026);
  assert.equal(count(n26, "I"), 4);
  assert.equal(count(n26, "W"), 3);
  assert.ok(n26.every((s) => !s.reservedQ3));

  const n27 = allocation(false, 2027);
  assert.equal(count(n27, "S"), 8);
  assert.equal(count(n27, "I"), 5);
  assert.equal(count(n27, "W"), 2);
  assert.equal(n27.find((s) => s.id === "S8")?.reservedQ3, true);

  const sp27 = allocation(true, 2027);
  assert.equal(count(sp27, "I"), 6);
  assert.equal(count(sp27, "W"), 2);
  assert.ok(sp27.every((s) => !s.reservedQ3));
});

test("Bloque 2 · Devoluciones 2027: reserva Q3 en normal y 1+1+3 en sprint", () => {
  // Normal: tras Q, top 10 devuelven 1 blando (S8) y quedan con 6 si hubo 6 en libres; los eliminados conservan S8 desbloqueado
  const { wk, st, sess: qSess } = buildSession("monza", "Q", 2027);
  qSess.cars.forEach((c, i) => {
    c.bestByPart[0] = 80 + i;
    if (i < 10) { c.bestByPart[2] = 79 + i; c.eliminated = false; }
    else { c.eliminated = true; c.elimPart = 1; }
  });
  qSess.part = 2;
  wk.finish(qSess);
  const topSets = st.sets[qSess.cars[0].id];
  const elimSets = st.sets[qSess.cars[15].id];
  assert.equal(topSets.find((s) => s.id === "S8")?.returned, true, "quien pasa a Q3 devuelve S8");
  assert.equal(elimSets.find((s) => s.id === "S8")?.returned, undefined, "el eliminado conserva S8");
  assert.equal(elimSets.find((s) => s.id === "S8")?.reservedQ3, false, "y queda desbloqueado");

  // Sprint: tras FP1 (1), Sprint (1 con más sprintLaps) y Q (3) quedan 7 de seco
  const { def, track } = circuit("interlagos");
  const stSp = newWeekend(1, def, TEAMS, 42, 2027);
  stSp.sprint = true;
  const wkSp = new Weekend(stSp, track, TEAMS, TEAMS[0].id);
  const fp1 = wkSp.build("FP1");
  wkSp.finish(fp1);
  const leftDry = () => stSp.sets[0].filter((s) => !s.returned && DRY.includes(s.c)).length;
  assert.equal(leftDry(), 11, "tras FP1 quedan 11 de seco");

  const sp = wkSp.build("SPRINT");
  const target = stSp.sets[0].find((s) => s.c === "M" && !s.returned)!;
  target.sprintLaps = 15;
  wkSp.finish(sp);
  assert.equal(target.returned, true, "tras la Sprint se devuelve el juego con más vueltas en Sprint");
  assert.equal(leftDry(), 10, "tras Sprint quedan 10 de seco");

  const qSp = wkSp.build("Q");
  wkSp.finish(qSp);
  assert.equal(leftDry(), 7, "tras Q de Sprint quedan 7 de seco");
});

test("Bloque 2 · SQ1/SQ2 2027 exige Medio nuevo y bloquea S8 reservado antes de Q3", () => {
  const { sess: q27 } = buildSession("monza", "Q", 2027);
  q27.water.fill(0);
  const c = q27.cars[0];
  assert.equal(q27.startRun(c, { kind: "quali", setId: "S8", pushLaps: 1, fuel: 5 }), false, "no se puede usar S8 antes de Q3");

  const { sess: sq27 } = buildSession("interlagos", "SQ", 2027);
  sq27.water.fill(0);
  const cs = sq27.cars[0];
  const m1 = cs.e.sets.find((s) => s.c === "M")!;
  m1.laps = 2;
  assert.equal(sq27.startRun(cs, { kind: "quali", setId: m1.id, pushLaps: 1, fuel: 5 }), false, "en SQ1 2027 no se permite Medio usado");
  const m2 = cs.e.sets.find((s) => s.c === "M" && s.laps === 0)!;
  assert.equal(sq27.startRun(cs, { kind: "quali", setId: m2.id, pushLaps: 1, fuel: 5 }), true, "en SQ1 2027 sí se permite Medio nuevo");
});

test("Bloque 2 · Overtake Mode 2027+ y Condiciones de Baja Adherencia (Low Grip)", () => {
  const { sess: q27 } = buildSession("monza", "Q", 2027);
  q27.water.fill(0.4);
  q27.flag = "green";
  (q27 as unknown as { weatherRadio: () => void }).weatherRadio();
  assert.equal(q27.lowGrip, true, "se declara Baja Adherencia con agua");
  assert.equal(q27.overtakeEnabled, false, "Overtake deshabilitado en Baja Adherencia");

  // Con <= 5 min restantes en Q no puede volver a adherencia normal (Art. B1.5.11b.i)
  q27.water.fill(0.05);
  q27.partT = q27.durationS - 200;
  (q27 as unknown as { weatherRadio: () => void }).weatherRadio();
  assert.equal(q27.lowGrip, true, "no se vuelve a normal con <= 5 min en Q");

  // Con > 5 min restantes sí puede volver a normal
  q27.partT = q27.durationS - 400;
  (q27 as unknown as { weatherRadio: () => void }).weatherRadio();
  assert.equal(q27.lowGrip, false, "vuelve a normal con > 5 min en Q");

  // Carrera: deshabilitado antes del 1.er cruce del líder por moDetect; habilitado al cruzar
  const { sess: r27, track } = buildSession("monza", "RACE", 2027);
  r27.water.fill(0);
  r27.flag = "green";
  r27.lowGrip = false;
  r27.leaderId = r27.cars[0].id;
  assert.equal(r27.overtakeEnabled, false, "Overtake deshabilitado antes del 1.er cruce de detección");
  const detIdx = track.ms.findIndex((m) => m.moDetect);
  assert.ok(detIdx >= 0);
  const lead = r27.cars[0];
  lead.loc = "track";
  lead.tyres = lead.e.sets[0];
  (r27 as unknown as { onMsEnter: (car: typeof lead, k: number) => void }).onMsEnter(lead, detIdx);
  assert.equal(r27.overtakeEnabled, true, "Overtake habilitado tras el 1.er cruce de detección del líder");
});

test("Bloque 3 · Alerta de calor (> 31 °C) y lastre de +0,5 kg sin chaleco", () => {
  const { def, track } = circuit("bahrein");
  const hotDef = { ...def, clima: { ...def.clima, maxima: 40, dispersion: 0 } };
  const st26 = newWeekend(1, hotDef, TEAMS, 1, 2026);
  assert.equal(st26.heatHazard, undefined, "en 2026 no se activa Heat Hazard");

  const st27 = newWeekend(1, hotDef, TEAMS, 1, 2027);
  assert.equal(st27.heatHazard, true, "en 2027 se activa Heat Hazard con >= 31 °C");
  st27.coolingVest = { 0: false, 1: true };
  const wk = new Weekend(st27, track, TEAMS, TEAMS[0].id);
  const sess = wk.build("RACE");
  assert.ok(sess.events.some((e) => e.text.includes("Alerta de calor")), "aviso en dirección de carrera");

  const cNoVest = sess.cars[0];
  const cVest = sess.cars[1];
  cNoVest.tyres = cNoVest.e.sets[0];
  cVest.tyres = cVest.e.sets[0];
  cNoVest.fuel = 50;
  cVest.fuel = 50;
  const m = track.ms.find((x) => x.dMass > 0)!;
  const tNo = sess.msTime(cNoVest, m, 0).t;
  const tYes = sess.msTime(cVest, m, 0).t;
  assert.ok(tNo > tYes - 0.01 || cNoVest.d.ritmo <= cVest.d.ritmo);
  // Comparar el mismo coche con y sin chaleco para aislar exactamente los +0,5 kg
  st27.coolingVest = { 0: true };
  const tWithVest = wk.build("RACE").msTime(cNoVest, m, 0).t;
  assert.ok(tNo - tWithVest > 0, `sin chaleco debe pesar +0,5 kg (${tNo} vs ${tWithVest})`);
});

test("Bloque 3 · Sesión obligatoria de novato en FP1/FP2 conservando neumáticos y UP", () => {
  const { def, track } = circuit("monza");
  const st = newWeekend(1, def, TEAMS, 42, 2027);
  const rookie = { nombre: "Piloto Novato", abrev: "NOV", numero: 99, ritmo: 78, regularidad: 78, neumaticos: 78, lluvia: 78, ataque: 75, defensa: 75, agresividad: 60, salida: 75, debut: 2027 };
  st.rookieRun = { seat: 1, session: "FP1", driver: rookie };
  const wk = new Weekend(st, track, TEAMS, TEAMS[0].id);

  const fp1Ents = wk.entrants("FP1");
  const playerOrig = TEAMS[0].pilotos[1];
  assert.equal(fp1Ents[1].d.abrev, "NOV", "el novato corre en FP1 en el coche 2");
  assert.equal(fp1Ents[1].sets, st.sets[1], "conserva los neumáticos del titular");
  assert.equal(wk.entrants("FP2")[1].d.abrev, playerOrig.abrev, "en FP2 vuelve el titular");
  assert.equal(wk.entrants("RACE")[1].d.abrev, playerOrig.abrev, "en carrera corre el titular");

  const fp1 = wk.build("FP1");
  fp1.cars[1].sessionLaps = 3;
  wk.finish(fp1);
  assert.deepEqual(st.rookieCompleted, { seat: 1, session: "FP1", driver: "Piloto Novato" });
});

test("Bloque 3 · Regla del 107 % en Q1/SQ1 seco desde 2027 (exenta en mojado)", () => {
  const run = (year: number, wet: boolean) => {
    const { sess } = buildSession("monza", "Q", year);
    sess.q1Wet = wet;
    sess.part = 0;
    sess.cars.forEach((c, i) => {
      c.bestByPart[0] = 80 + i * 0.1;
      if (i >= 16) { c.eliminated = true; c.elimPart = 0; }
    });
    // Coche 20 supera el 107 % (80 * 1.07 = 85.6); coche 21 sin tiempo
    sess.cars[20].bestByPart[0] = 87;
    sess.cars[21].bestByPart[0] = Infinity;
    return sess.results();
  };

  const r26 = run(2026, false);
  assert.equal(r26.find((r) => r.id === 20)?.classified, undefined, "en 2026 no se marca no clasificado");

  const r27Wet = run(2027, true);
  assert.equal(r27Wet.find((r) => r.id === 20)?.classified, undefined, "en Q1 mojada no se aplica el 107 %");

  const r27Dry = run(2027, false);
  assert.equal(r27Dry.find((r) => r.id === 20)?.classified, false, "> 107 % en seco queda no clasificado");
  assert.equal(r27Dry.find((r) => r.id === 20)?.reason, "107 %");
  assert.equal(r27Dry.find((r) => r.id === 21)?.classified, false, "sin tiempo queda no clasificado");
  assert.equal(r27Dry.find((r) => r.id === 21)?.reason, "sin tiempo");
});

test("Bloque 3 · Test de pretemporada: 8 h en 2026 y 9 h en 2027+", () => {
  const { def, track } = circuit("barcelona");
  const st26 = newPreseasonWeekend(def, TEAMS, 1, 2026);
  const s26 = new Weekend(st26, track, TEAMS, TEAMS[0].id).build("TEST");
  assert.equal(s26.durationS, 480 * 60);

  const st27 = newPreseasonWeekend(def, TEAMS, 1, 2027);
  const s27 = new Weekend(st27, track, TEAMS, TEAMS[0].id).build("TEST");
  assert.equal(s27.durationS, 540 * 60);
});

test("Bloque 3 · Parrilla: no clasificados (107 %) detrás de sanciones >15 puestos y ordenados por últimos libres", () => {
  const { wk, st } = buildSession("monza", "Q", 2027, 77);
  const ids = wk.entrants().map((e) => e.id);
  const makeRow = (id: number, pos: number, classified?: boolean) => ({
    id, pos, best: 80 + pos * 0.1, time: 0, laps: 5, status: "ok" as const, stops: 0, classified,
  });
  // Q: coches 0 y 1 no clasificados (en orden Q: 0 antes que 1); coche 2 con 20 puestos de sanción
  st.results.Q = ids.map((id, i) => makeRow(id, i + 1, i === 0 || i === 1 ? false : undefined));
  // FP3: coche 1 fue más rápido que coche 0 → en parrilla 1 debe salir delante de 0
  st.results.FP3 = [...ids].reverse().map((id, i) => makeRow(id, i + 1));
  st.gridPens = { 2: { places: 20, why: "prueba >15" } };

  const grid = wk.grid("RACE");
  assert.equal(grid.length, ids.length);
  assert.equal(grid[grid.length - 3], 2, "sancionado con >15 puestos delante de los no clasificados");
  assert.equal(grid[grid.length - 2], 1, "no clasificado mejor en FP3 sale primero de los no clasificados");
  assert.equal(grid[grid.length - 1], 0, "no clasificado peor en FP3 sale último");

  // En Sprint se ordenan por FP1 (sin sanciones de parrilla)
  st.sprint = true;
  st.results.SQ = ids.map((id, i) => makeRow(id, i + 1, i === 3 || i === 4 ? false : undefined));
  st.results.FP1 = ids.map((id, i) => makeRow(id, i + 1)); // en FP1: 3 antes que 4
  const sGrid = wk.grid("SPRINT");
  assert.equal(sGrid[sGrid.length - 2], 3, "en Sprint, no clasificados ordenados por FP1");
  assert.equal(sGrid[sGrid.length - 1], 4);
});
