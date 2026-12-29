// Tests del Reglamento Deportivo FIA 2027 (Sección B, Issue 02 del 10/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { circuit, TEAMS } from "../scripts/banco";
import { Weekend, newWeekend, raceLapsOf, newPreseasonWeekend, preparePu } from "../src/sim/weekend";
import { Q_PARTS, Q_PARTS_2027, ERS_CAP_2027, PIT_DT, PIT_SG } from "../src/sim/session";
import { quotaFor, elemQuotaFor, puPenalty, nextPuPenalty, newPuElements, fitElem, puPenaltyDetails, PU_ELEMENTS, type PuState } from "../src/sim/powerunit";
import { allocation, newSet, DRY, WET } from "../src/sim/tyres";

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

test("Bloque 4 · Energía 2027: tope por circuito (<5 MJ), +0,5 MJ con Overtake y Boost limitado en Low Grip", () => {
  assert.equal(Object.values(ERS_CAP_2027).filter((v) => v < 5).length, 4, "exactamente 4 circuitos < 5 MJ");
  assert.ok(Object.keys(ERS_CAP_2027).length <= 12, "como máximo 12 circuitos con tope reducido");

  const monza26 = buildSession("monza", "RACE", 2026).sess;
  const monza27 = buildSession("monza", "RACE", 2027).sess;
  assert.equal(monza26.ersCap, 8.5, "en 2026 sin tope reducido por circuito");
  assert.equal(monza27.ersCap, 4.5, "Monza 2027 limitado a 4,5 MJ");
  assert.ok(monza27.ersLap <= 4.5 + 1e-9);

  const monaco27 = buildSession("monaco", "RACE", 2027).sess;
  assert.equal(monaco27.ersCap, 8.5, "circuitos fuera de la lista mantienen 8,5 MJ");

  // +0,5 MJ extra en vueltas con Overtake Mode habilitado (ersOutlook)
  const c27 = monza27.cars[0];
  c27.drsEligible = false;
  const netOff = monza27.ersOutlook(c27, 1).net;
  c27.drsEligible = true;
  const netOn = monza27.ersOutlook(c27, 1).net;
  // net sube ~0.5 * eff y baja 0.35 por el uso de MO -> siempre mayor que netOff
  assert.ok(netOn > netOff, "en 2027 con Overtake activo se recarga +0,5 MJ frente a los 0,35 MJ de gasto");

  const c26 = monza26.cars[0];
  c26.drsEligible = false;
  const net26Off = monza26.ersOutlook(c26, 1).net;
  c26.drsEligible = true;
  const net26On = monza26.ersOutlook(c26, 1).net;
  assert.ok(net26On < net26Off, "en 2026 no hay +0,5 MJ extra");

  // Boost en Low Grip 2027+: no gana potencia sobre Equilibrado
  const m = monza27.track.ms[0];
  monza27.lowGrip = true;
  c27.soc = 3.5;
  c27.ers = 1;
  const tBal = monza27.msTime(c27, m, 0.3).t;
  c27.ers = 2;
  const tBoost = monza27.msTime(c27, m, 0.3).t;
  assert.equal(tBoost, tBal, "en Low Grip 2027+ Boost no da potencia extra sobre Equilibrado");
});

test("Bloque 4 · Sanciones graves: Drive-Through, Stop-and-Go 10 s, exención SC y conversión +20/+30 s", () => {
  const { sess } = buildSession("monza", "RACE", 2027, 12);
  const c0 = sess.cars[0];
  const c1 = sess.cars[1];
  sess.flag = "green";
  sess.t = 100;

  // Imposición normal -> 2 vueltas en verde
  sess.imposePitPenalty(c0, "dt", "prueba DT");
  assert.deepEqual(c0.servePen, { kind: "dt", lapsLeft: 2, why: "prueba DT" });

  // Bajo SC no se consume lapsLeft
  sess.flag = "sc";
  c0.s = sess.L + 10;
  c0.cross[sess.N] = sess.t;
  c0.lapStart = 0;
  (sess as unknown as { raceLine: (c: typeof c0, k: number, lap: number) => void }).raceLine(c0, sess.N, 1);
  assert.equal(c0.servePen?.lapsLeft, 2, "bajo SC no se descuenta lapsLeft");

  // En verde sí se descuenta
  sess.flag = "green";
  c0.s = 2 * sess.L + 10;
  c0.cross[2 * sess.N] = sess.t + 90;
  (sess as unknown as { raceLine: (c: typeof c0, k: number, lap: number) => void }).raceLine(c0, 2 * sess.N, 2);
  assert.equal(c0.servePen?.lapsLeft, 1, "en verde se descuenta lapsLeft");

  // Cumplimiento de DT: sin parar, sin cambiar neumáticos y sin sumar stops
  const startTyre = c0.tyres;
  c0.pitRequest = PIT_DT;
  (sess as unknown as { enterPit: (c: typeof c0, entryS: number) => void }).enterPit(c0, 2 * sess.L + 10);
  assert.equal(c0.servePen, undefined);
  assert.equal(c0.pit?.serve, "dt");
  assert.equal(c0.pit?.stationary, 0, "DT no se detiene");
  while (c0.loc === "pit") {
    sess.t += sess.dt;
    (sess as unknown as { pitStep: (c: typeof c0, dt: number) => void }).pitStep(c0, sess.dt);
  }
  assert.equal(c0.tyres, startTyre, "DT no cambia neumáticos");
  assert.equal(c0.stops, 0, "DT no cuenta como parada");

  // Cumplimiento de SG 10 s: parado exactamente 10 s, sin cambiar gomas ni sumar stops
  const c1Tyre = c1.tyres;
  sess.imposePitPenalty(c1, "sg", "salida insegura del box", "insegura");
  c1.pitRequest = PIT_SG;
  (sess as unknown as { enterPit: (c: typeof c1, entryS: number) => void }).enterPit(c1, 2 * sess.L + 10);
  assert.equal(c1.pit?.serve, "sg");
  assert.equal(c1.pit?.stationary, 10, "SG para exactamente 10 s");
  while (c1.loc === "pit") {
    sess.t += sess.dt;
    (sess as unknown as { pitStep: (c: typeof c1, dt: number) => void }).pitStep(c1, sess.dt);
  }
  assert.equal(c1.tyres, c1Tyre, "SG no cambia neumáticos");
  assert.equal(c1.stops, 0, "SG no cuenta como parada");

  // En las últimas 3 vueltas: DT → +20 s y SG → +30 s
  const c2 = sess.cars[2];
  const c3 = sess.cars[3];
  c2.s = (sess.laps - 2) * sess.L;
  c3.s = (sess.laps - 1) * sess.L;
  sess.imposePitPenalty(c2, "dt", "tardía DT");
  sess.imposePitPenalty(c3, "sg", "tardía SG");
  assert.equal(c2.servePen, undefined);
  assert.equal(c2.penS, 20);
  assert.equal(c3.servePen, undefined);
  assert.equal(c3.penS, 30);

  // Sin cumplir al llegar a meta -> se suma +20 s
  const c4 = sess.cars[4];
  c4.s = sess.L;
  sess.imposePitPenalty(c4, "dt", "sin cumplir");
  (sess as unknown as { finishCar: (c: typeof c4, t: number) => void }).finishCar(c4, 5000);
  assert.equal(c4.finishT, 5020);
  assert.equal(c4.penAdded, 20);
});

test("Bloque 4 · Salida desde Pit Lane y rotura voluntaria de Parque Cerrado", () => {
  const { wk, st } = buildSession("monza", "Q", 2027, 55);
  // Simular cierre de parque cerrado tras Q
  wk.build("Q");
  assert.equal(wk.setupLocked(), true);
  assert.ok(st.setup?.locked?.[0], "coche 0 bloqueado en parque cerrado");

  // Romper parque cerrado del coche 0
  assert.equal(wk.breakParcFerme(0), true);
  assert.equal(st.setup?.locked?.[0], undefined, "coche 0 desbloqueado");
  assert.equal(st.parcFermeBroken?.[0], true);
  assert.ok(st.pitLaneStart?.[0]);

  const grid = wk.grid("RACE");
  assert.equal(grid[grid.length - 1], 0, "coche de pit-lane va al final del orden");

  const race = wk.build("RACE");
  const c0 = race.carById(0);
  assert.equal(c0.loc, "lane_out", "coche 0 arranca en lane_out");
  assert.equal(c0.pitStart, true);

  // Avanzar la carrera hasta que salga del pit-lane
  for (let i = 0; i < 600 && c0.loc === "lane_out"; i++) race.step();
  assert.equal(c0.loc, "track", "coche 0 ya se incorporó a pista");
  assert.equal(c0.pitStart, undefined);
  assert.equal(race.lapsDone(c0), 0, "sale en vuelta 0 (NO con una vuelta de ventaja)");
  assert.ok(c0.s >= race.track.pit.exit && c0.s < race.L, "posición válida tras salida de boxes");
});

test("Bloque 4 · Salida tras Safety Car en lluvia extrema: W obligatorio y reducción de vueltas en 2027+", () => {
  const makeWetRace = (year: number) => {
    const { def, track } = circuit("monza");
    const st = newWeekend(1, def, TEAMS, 33, year);
    const wk = new Weekend(st, track, TEAMS, TEAMS[0].id);
    const baseLaps = raceLapsOf(def, track.length, year);
    const sess = wk.build("RACE");
    // Forzar agua extrema antes de re-ejecutar setupRace
    const wetWk = new Weekend(st, track, TEAMS, TEAMS[0].id);
    const origCond = wetWk.conditions.bind(wetWk);
    wetWk.conditions = (day, clock) => {
      const c = origCond(day, clock);
      return { ...c, water: c.water.map(() => 1.8), waterOff: c.water.map(() => 1.8) };
    };
    const wetSess = wetWk.build("RACE");
    return { baseLaps, dryLaps: sess.laps, wetSess };
  };

  const r26 = makeWetRace(2026);
  assert.equal(r26.wetSess.flag, "sc");
  assert.equal(r26.wetSess.mandatoryWetStart, false, "en 2026 no se activa mandatoryWetStart");
  assert.equal(r26.wetSess.laps, r26.baseLaps, "en 2026 no reduce vueltas");

  const r27 = makeWetRace(2027);
  assert.equal(r27.wetSess.flag, "sc");
  assert.equal(r27.wetSess.mandatoryWetStart, true, "en 2027+ activa mandatoryWetStart");
  assert.equal(r27.wetSess.laps, r27.baseLaps - 1, "reduce scFormationLaps - 1 vueltas");
  for (const c of r27.wetSess.cars) assert.equal(c.tyres?.c, "W", `${c.d.abrev} sale con W`);
  const c0 = r27.wetSess.cars[0];
  const sSet = c0.e.sets.find((s) => s.c === "S" && !s.returned)!;
  r27.wetSess.setStartTyre(c0, sSet.id);
  assert.equal(c0.tyres?.c, "W", "setStartTyre rechaza cambiar fuera de W");
});

test("Bloque 4 · Neumáticos de lluvia condicionales: I6 en sprint y devoluciones en normal 2027+", () => {
  // 1) Sprint 2027+: I6 condicional bloqueado hasta sesión mojada
  const sprintSets = allocation(true, 2027);
  const i6 = sprintSets.find((s) => s.id === "I6");
  assert.ok(i6, "Sprint 2027+ incluye I6");
  assert.equal(i6?.conditionalWet, true, "I6 nace condicional");

  const { def, track } = circuit("silverstone");
  const stSp = newWeekend(1, { ...def, formato: "sprint" }, TEAMS, 88, 2027);
  const wkSp = new Weekend(stSp, track, TEAMS, TEAMS[0].id);
  const fp1Sp = wkSp.build("FP1");
  assert.equal(fp1Sp.startRun(fp1Sp.cars[0], { kind: "inst", setId: "I6", pushLaps: 1, fuel: 10 }), false, "no permite montar I6 condicional");
  fp1Sp.sessionWet = true;
  stSp.sets[0].find((s) => s.id === "I1")!.laps = 5;
  wkSp.finish(fp1Sp);
  const i6After = stSp.sets[0].find((s) => s.id === "I6")!;
  assert.equal(i6After.conditionalWet, false, "I6 desbloqueado tras FP1 mojado");
  assert.equal(stSp.sets[0].find((s) => s.id === "I1")!.returned, true, "se devuelve 1 intermedio usado");

  // 2) Normal 2027+: FP1 + FP2 mojados -> devuelve 1 seco tras FP2, 3 tras FP3 y 1 intermedio tras FP3
  const stNm = newWeekend(1, { ...def, formato: "normal" }, TEAMS, 89, 2027);
  const wkNm = new Weekend(stNm, track, TEAMS, TEAMS[0].id);
  const countDryRet = () => stNm.sets[0].filter((s) => s.returned && DRY.includes(s.c)).length;

  const fp1 = wkNm.build("FP1");
  fp1.sessionWet = true;
  wkNm.finish(fp1);
  assert.equal(countDryRet(), 2, "tras FP1 devuelve 2 secos");

  const fp2 = wkNm.build("FP2");
  fp2.sessionWet = true;
  wkNm.finish(fp2);
  assert.equal(countDryRet(), 3, "con FP1+FP2 mojados, tras FP2 solo devuelve 1 seco (total 3)");

  const fp3 = wkNm.build("FP3");
  wkNm.finish(fp3);
  assert.equal(countDryRet(), 6, "tras FP3 devuelve 3 secos (total 6)");
  assert.equal(stNm.sets[0].filter((s) => s.returned && s.c === "I").length, 1, "tras FP3 devuelve 1 intermedio por haber habido libres mojados");
  assert.ok(WET.si > 0);
});

test("Bloque 4 · Elementos de Unidad de Potencia por separado (cupos, sanciones 10/5 y rotura aislada)", () => {
  // Cupos temporada completa (>= 18 carreras)
  assert.equal(elemQuotaFor("ICE", 24, 2027), 4);
  assert.equal(elemQuotaFor("TC", 24, 2027), 4);
  assert.equal(elemQuotaFor("EXH", 24, 2027), 4);
  assert.equal(elemQuotaFor("ES", 24, 2027), 3);
  assert.equal(elemQuotaFor("CE", 24, 2027), 3);
  assert.equal(elemQuotaFor("MGUK", 24, 2027), 3);
  assert.equal(elemQuotaFor("ICE", 24, 2029), 3);
  assert.equal(elemQuotaFor("ES", 24, 2029), 2);
  assert.equal(elemQuotaFor("MGUK", 24, 2029), 2);

  // Sanciones 10/5 independientes por elemento acumuladas
  const p = newPuElements(24, 2027);
  // Pre-poblar ICE hasta el cupo (4) y ES hasta el cupo (3)
  p.elements!.ICE.units = [{ km: 1000 }, { km: 1000 }, { km: 1000 }, { km: 1000 }];
  p.elements!.ICE.base = 4;
  p.elements!.ES.units = [{ km: 1000 }, { km: 1000 }, { km: 1000 }];
  p.elements!.ES.base = 3;
  // Estrenar 1 ICE extra (+10) y 1 ES extra (+10) en el mismo GP -> 20 puestos (>15 al fondo)
  fitElem(p, "ICE", "new");
  fitElem(p, "ES", "new");
  assert.equal(puPenalty(p), 20);
  assert.deepEqual(puPenaltyDetails(p), [{ key: "ICE", places: 10 }, { key: "ES", places: 10 }]);

  // Rotura aislada de un único elemento en Weekend.finish
  const { def, track } = circuit("monza");
  const st = newWeekend(1, def, TEAMS, 90, 2027);
  preparePu(st, undefined, TEAMS.length * 2, quotaFor(24, 2027), 24);
  assert.ok(st.pu?.[0].elements, "preparePu inicializa los 6 elementos en 2027+");
  const wk = new Weekend(st, track, TEAMS, TEAMS[0].id);
  const fp1 = wk.build("FP1");
  fp1.cars[0].puBroken = true;
  fp1.cars[0].puBrokenElem = "TC";
  wk.finish(fp1);
  assert.equal(st.pu![0].elements!.TC.units[0].broken, true, "TC marcado como roto");
  assert.equal(st.pu![0].elements!.TC.cur, 1, "TC sustituido por nueva unidad");
  for (const k of PU_ELEMENTS) {
    if (k === "TC") continue;
    assert.equal(st.pu![0].elements![k].units[0].broken, undefined, `${k} sigue intacto`);
  }

  // Compatibilidad legada 2026
  const st26 = newWeekend(1, def, TEAMS, 91, 2026);
  preparePu(st26, undefined, TEAMS.length * 2, quotaFor(24, 2026), 24);
  assert.equal(st26.pu![0].elements, undefined, "en 2026 se conserva el formato legado");
});

test("Suzuka: una roja en la última vuelta cierra la sprint o carrera sin otra salida", () => {
  for (const kind of ["SPRINT", "RACE"] as const) {
    const { sess: s } = buildSession("suzuka", kind, 2027);
    s.leaderLap = s.laps - 1;
    s.greenLeaderLaps = s.leaderLap;
    const corte = s.laps - 2;
    for (const [i, c] of s.cars.entries()) {
      c.loc = "track";
      c.s = (s.leaderLap + 0.93) * s.L - i * 10;
      c.cross[corte * s.N] = corte * 100 + i;
      c.cross[s.leaderLap * s.N] = s.leaderLap * 100 + i;
      c.fuel = 0.8;
    }
    const antes = s.cars.map(c => [c.s, c.fuel]);
    s.redFlag("prueba de última vuelta", kind === "RACE");
    s.step();
    assert.ok(s.finished && s.chequered);
    assert.equal(s.shortened?.laps, corte);
    assert.deepEqual(s.cars.map(c => [c.s, c.fuel]), antes);
    assert.ok(s.results().every(r => r.status === "fin" && r.laps === corte && Number.isFinite(r.time)));
    assert.equal(s.pointsTable(), null);
  }
});
