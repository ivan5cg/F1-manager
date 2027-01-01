// Boxes por fases y dobles paradas (bloque 5 de PLAN-REALISMO-EN-PISTA.md): el segundo coche solo espera si el cajón
// sigue ocupado cuando llega, y la espera es la misma que calcula el muro (`Session.boxWait()`).
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { pitLoss } from "../src/sim/pitwall";
import { type Car, type Session, esperaTrafico, riesgoParada, velocidadEntrada } from "../src/sim/session";

interface Medida { s: Session; A: Car; B: Car; tA: number; tB: number; waitB: number; arriveB: number; svcEndA: number; statA: number; aviso: number; laneT: number }

/** Dos compañeros llegan a la entrada del pit-lane separados por `gap` s y paran los dos. `atasco`: s de más para A. */
function doble(gap: number, atasco = 0): Medida {
  const s = benchRace("silverstone", 41); // con esta semilla la parada de A es normal (con la 42 tarda 7 s)
  while (s.leaderLap < 5 || s.flag !== "green") s.step();
  const tr = s.track, L = s.L;
  const A = s.cars.find((c) => c.d.abrev === "ALB")!, B = s.cars.find((c) => c.d.abrev === "SAI")!;
  const base = (s.lapsDone(A) + 1) * L + tr.pit.entry - 150;
  const vAt = (x: number) => tr.vref[Math.floor((((x % L) + L) % L) / tr.ds)];
  for (const [c, x] of [[A, base], [B, base - gap * vAt(base)]] as [Car, number][]) {
    c.loc = "track"; c.s = x; c.msK = Math.floor(x / L) * s.N + s.msIndexAt(x); c.v = vAt(x); c.delay = 0;
    c.pitRequest = c.e.sets.find((k) => k !== c.tyres && !k.returned && (k.c === "M" || k.c === "H"))!.id;
  }
  // el muro, justo antes: lo que esperaría B si entra (con A ya pidiendo parar)
  let aviso = NaN, tA = NaN, tB = NaN, waitB = NaN, arriveB = NaN, svcEndA = NaN, statA = NaN, atascado = false;
  const t0 = s.t;
  for (let n = 0; n < 4000 && (isNaN(tA) || isNaN(tB)); n++) {
    s.step();
    if (A.loc === "pit" && atasco && !atascado) { atascado = true; A.pit!.stationary += atasco; A.pit!.total += atasco; A.pit!.svcEnd! += atasco; }
    if (A.loc === "pit" && isNaN(svcEndA)) { svcEndA = A.pit!.svcEnd!; statA = A.pit!.stationary; }
    if (A.loc === "pit" && B.loc === "track" && isNaN(aviso)) aviso = s.boxWait(B);
    if (B.loc === "pit" && isNaN(waitB)) { waitB = B.pit!.wait!; arriveB = s.t + B.pit!.inT!; }
    if (isNaN(tA) && A.loc === "track" && A.stops > 0 && A.pitOutT !== undefined) tA = A.pitOutT - t0;
    if (isNaN(tB) && B.loc === "track" && B.stops > 0 && B.pitOutT !== undefined) tB = B.pitOutT - t0;
  }
  if (atasco) svcEndA = A.pit?.svcEnd ?? svcEndA;
  return { s, A, B, tA, tB, waitB, arriveB, svcEndA, statA, aviso, laneT: s.track.pit.laneLength / s.track.pit.limit };
}

test("doble parada: el segundo solo espera si el cajón sigue ocupado cuando llega", () => {
  const w: Record<string, number> = {};
  const wn: Record<string, number> = {};
  for (const gap of [1, 3, 6]) {
    const m = doble(gap);
    assert.ok(!isNaN(m.tA) && !isNaN(m.tB), `separados ${gap} s: los dos paran y salen`);
    // la espera es lo que le queda a A de servicio cuando B llega a su cajón (los dos van al mismo)
    assert.ok(Math.abs(m.waitB - Math.max(0, m.svcEndA - m.arriveB)) < 0.06, `separados ${gap} s: espera ${m.waitB.toFixed(2)} s`);
    // el muro lo veía venir: misma cuenta, con A ya en el pit-lane
    assert.ok(Math.abs(m.aviso - m.waitB) < 0.6, `separados ${gap} s: el muro decía ${m.aviso.toFixed(2)} s, espera ${m.waitB.toFixed(2)} s`);
    w[gap] = m.waitB;
    wn[gap] = Math.max(0, m.svcEndA - m.statA + 2.4 - m.arriveB);
  }
  assert.ok(w[1] > 0.5, `a 1 s espera (${w[1].toFixed(2)} s)`);
  assert.equal(w[6], 0, "a 6 s el cajón ya está libre");
  assert.ok(wn[1] >= wn[3] && wn[3] >= wn[6], `espera normalizada a 2,4 s: ${wn[1].toFixed(2)} >= ${wn[3].toFixed(2)} >= ${wn[6].toFixed(2)}`);
});

test("doble parada con una rueda atascada: el retraso del primero pasa al segundo solo si llega con el cajón ocupado", () => {
  const n1 = doble(1), a1 = doble(1, 4);
  // B, a 1 s, espera los 4 s de más de A (llega con el cajón ocupado)
  assert.ok(Math.abs(a1.waitB - n1.waitB - 4) < 0.1, `a 1 s: ${n1.waitB.toFixed(2)} → ${a1.waitB.toFixed(2)} s`);
  // a 6 s, con 4 s de más, solo espera lo que aún le quede a A cuando llega
  const a6 = doble(6, 4);
  assert.ok(Math.abs(a6.waitB - Math.max(0, a6.svcEndA - a6.arriveB)) < 0.06 && a6.waitB < 4, `a 6 s: espera ${a6.waitB.toFixed(2)} s`);
});

test("una parada sola: pit-lane a su límite más el servicio, y el coche está parado durante el servicio", () => {
  const s = benchRace("silverstone", 42);
  while (s.leaderLap < 5 || s.flag !== "green") s.step();
  const c = s.cars.find((x) => x.d.abrev === "ALB")!;
  c.pitRequest = c.e.sets.find((k) => k !== c.tyres && !k.returned && k.c === "H")!.id;
  let parado = 0, p: NonNullable<Car["pit"]> | undefined;
  for (let n = 0; n < 6000 && !(p && c.loc === "track"); n++) { s.step(); if (c.loc === "pit") { p = c.pit; if (c.v === 0) parado += s.dt; } }
  assert.ok(p, "ha parado");
  const lane = s.track.pit.laneLength / s.track.pit.limit;
  assert.ok(Math.abs(p!.total - (lane + p!.stationary + (p!.wait ?? 0))) < 1e-9);
  assert.ok(Math.abs(parado - p!.stationary - (p!.wait ?? 0)) < 0.11, `parado ${parado.toFixed(2)} s, servicio ${p!.stationary.toFixed(2)} s`);
});

test("una parada empezada en una partida antigua (sin fases) termina con los tiempos que tenía", () => {
  const s = benchRace("silverstone", 42);
  while (s.leaderLap < 5 || s.flag !== "green") s.step();
  const c = s.cars.find((x) => x.d.abrev === "ALB")!;
  c.pitRequest = c.e.sets.find((k) => k !== c.tyres && !k.returned && k.c === "H")!.id;
  while (c.loc !== "pit") s.step();
  // como la guardaba la versión anterior: sin inT, wait, svcEnd ni box
  const p = c.pit!;
  delete p.inT; delete p.wait; delete p.svcEnd; delete p.box;
  const t0 = s.t - p.t, total = p.total;
  let movio = true, s0 = c.s;
  while (c.loc === "pit") { s.step(); if (c.loc === "pit" && c.s <= s0) movio = false; s0 = c.s; }
  assert.ok(movio, "cruza el pit-lane a velocidad constante, como antes");
  assert.ok(Math.abs(c.pitOutT! - t0 - total) < 0.06, `sale a los ${(c.pitOutT! - t0).toFixed(2)} s de ${total.toFixed(2)}`);
  assert.equal(c.stops, 1);
});

test("cola ante el semáforo rojo del pit-lane: salen al ponerse verde por orden de llegada", async () => {
  const { CIRCUITS, TEAMS } = await import("../src/ui/data");
  const { buildTrack } = await import("../src/sim/track");
  const { Weekend, newWeekend } = await import("../src/sim/weekend");
  const def = JSON.parse(JSON.stringify(CIRCUITS["silverstone"]));
  const track = buildTrack(def);
  const st = newWeekend(1, def, TEAMS, 42);
  const wk = new Weekend(st, track, TEAMS, "-");
  st.next = wk.sessions().indexOf("Q");
  const s = wk.build("Q");
  s.preOpen = 60;
  assert.equal(s.pitExitClosed(), true, "semáforo rojo antes de abrir la sesión");
  assert.equal(s.canQueueAtPitExit(), true, "se puede hacer cola en el semáforo rojo");
  const c1 = s.cars[0], c2 = s.cars[2], c3 = s.cars[4];
  for (const c of s.cars) c.auto = false;
  const runDe = (c: Car) => ({ kind: "quali" as const, setId: c.e.sets.find((x) => x.c === "S" && !x.returned)!.id, pushLaps: 1, fuel: 15 });
  assert.equal(s.startRun(c1, runDe(c1)), true);
  for (let i = 0; i < 60; i++) s.step(); // 3 s
  assert.equal(s.startRun(c2, runDe(c2)), true);
  for (let i = 0; i < 60; i++) s.step();
  assert.equal(s.startRun(c3, runDe(c3)), true);
  // Avanzar hasta que los 3 lleguen al semáforo rojo (aún cerrado)
  while (s.preOpen > 5) s.step();
  const ordenCola = s.pitExitQueue().map((c) => c.id);
  assert.equal(ordenCola.length, 3, "los 3 coches están en la cola del semáforo rojo");
  const primero = s.carById(ordenCola[0]);
  assert.equal(primero.loc, "lane_out");
  assert.equal(primero.v, 0, "el primero espera parado ante el semáforo rojo");
  const tAntes = primero.tyres!.F.tBulk;
  for (let i = 0; i < 60; i++) s.step(); // 3 s más parado
  assert.ok(primero.tyres!.F.tBulk < tAntes, "los neumáticos se enfrían ligeramente esperando en el semáforo");
  // Se abre el semáforo (verde)
  const salidaOrden: number[] = [];
  for (let i = 0; i < 400 && salidaOrden.length < 3; i++) {
    s.step();
    for (const c of [c1, c2, c3]) if (c.loc === "track" && !salidaOrden.includes(c.id)) salidaOrden.push(c.id);
  }
  assert.equal(s.pitExitClosed(), false, "semáforo verde");
  assert.deepEqual(salidaOrden, ordenCola, "salen a pista en el orden exacto de llegada a la cola");
});

test("el margen de salida cubre trenes de coches y depende del modo", () => {
  assert.equal(esperaTrafico([], 1), 0);
  assert.equal(esperaTrafico([-2, 1.2], 2), 0);
  assert.ok(esperaTrafico([1.2], 0) > 1.7);
  assert.equal(esperaTrafico([1.5, 0, 4], 1), 1.95);
  assert.ok(riesgoParada(2.2, 1, false) < riesgoParada(2.5, 1, false));
  assert.ok(riesgoParada(2.4, 2, true) > riesgoParada(2.4, 2, false));
  assert.ok(riesgoParada(2.4, 0, false) < riesgoParada(2.4, 1, false));
});

function conTrafico(modo: number, year = 2026) {
  const s = benchRace("suzuka", 42, true, false, year);
  const c = s.cars.slice().sort((a, b) => s.tiempoCajon(a) - s.tiempoCajon(b))[0];
  const rival = s.cars.find(o => o.team !== c.team && s.tiempoCajon(o) > s.tiempoCajon(c) + 2)!;
  const mate = s.cars.find(o => o !== c && o.team === c.team)!;
  c.loc = "track";
  c.pitRequest = c.e.sets.find(k => k !== c.tyres && !k.returned && k.c === "H")!.id;
  (s as any).enterPit(c, s.track.pit.entry);
  const p = c.pit!;
  p.mode = modo;
  p.t = p.inT! + p.stationary - .01;
  s.t = p.svcEnd!;
  s.pitOutS = 7; // la primera tirada es menor que el riesgo de una parada rápida
  const tramo = s.tiempoCajon(rival) - p.inT!;
  rival.loc = "pit";
  rival.pit = { ...p, inT: p.inT! + tramo, t: p.inT!, svcEnd: s.t + tramo + p.stationary };
  const avanza = (dt: number) => (s as any).pitStep(c, dt);
  return { s, c, p, mate, rival, avanza };
}

test("el tráfico retiene al coche ya atendido y retrasa solo la parte solapada del segundo servicio", () => {
  const { c, p, mate, avanza } = conTrafico(0);
  const fin = p.svcEnd!, total = p.total, servicio = p.stationary;
  mate.loc = "pit";
  mate.pit = { ...p, svcEnd: fin + .2 + servicio };
  avanza(.02);
  assert.equal(p.releaseWait, .55);
  assert.equal(p.stationary, servicio);
  assert.equal(c.v, 0);
  assert.ok(p.changed && c.stops === 1);
  assert.equal(p.total, total + .55);
  assert.equal(p.svcEnd, fin + .55);
  assert.ok(Math.abs(mate.pit.wait! - .35) < 1e-6);
  avanza(.3);
  assert.equal(c.v, 0);
  avanza(.3);
  assert.ok(c.v > 0);
  assert.equal(p.total, total + .55);
  assert.equal(c.stops, 1);
});

test("la salida insegura se sanciona en el cajón y solo una vez según la temporada", () => {
  for (const year of [2026, 2027]) {
    const { c, s, p, avanza } = conTrafico(2, year);
    const antes = s.stats.pens;
    avanza(.02);
    assert.equal(p.releaseWait, 0);
    assert.equal(c.unsafeReleaseT, s.t);
    if (year === 2026) assert.equal(c.penS, 5);
    else assert.equal(c.servePen?.kind, "sg");
    avanza(p.total);
    assert.equal(s.stats.pens, antes + 1);
  }
  const { c, rival, avanza } = conTrafico(2);
  rival.loc = "track";
  avanza(.02);
  assert.equal(c.unsafeReleaseT, undefined);
});

test("el límite se controla con la regularidad y el ritmo de entrada, independientemente del equipo", () => {
  assert.equal(velocidadEntrada(80, 95, 0, .003), 80);
  assert.ok(velocidadEntrada(80, 70, 4, .003) > 80);
  const s = benchRace("monaco", 42), c = s.cars[0];
  c.player = true;
  c.loc = "track";
  c.pitMode = 0;
  const segura = pitLoss(s, c);
  c.pitMode = 2;
  assert.ok(Math.abs(segura - pitLoss(s, c) - .65) < 1e-6);
  c.pitRequest = c.e.sets.find(k => k !== c.tyres && !k.returned)!.id;
  s.rng.next = () => .0001;
  (s as any).enterPit(c, s.track.pit.entry);
  assert.ok(c.pit!.entryKmh! > s.track.pit.limit * 3.6);
  assert.equal(c.penS, 5);
  assert.equal(c.pit!.pen, 0);
});
