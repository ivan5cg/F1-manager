// Regresiones y garantías de la Ola 3 (física en pista, IA estratégica, muro y reglamento).
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { applyNomination, newSet, setGrip, type Compound } from "../src/sim/tyres";
import { planStrategy } from "../src/sim/strategy";
import { undercut, undercutFase } from "../src/sim/pitwall";

test("applyNomination reinicia gripRef al cambiar la nominación de compuestos", () => {
  applyNomination(["C1", "C2", "C3"]);
  const s1 = setGrip(newSet("S"), 0);
  applyNomination(["C3", "C4", "C5"]);
  const s2 = setGrip(newSet("S"), 0);
  // C5 es más blando y tiene distinto agarre de referencia relativo que C3; restaurar por defecto
  applyNomination(["C1", "C2", "C3"]);
  const s3 = setGrip(newSet("S"), 0);
  assert.ok(Number.isFinite(s1) && Number.isFinite(s2) && Number.isFinite(s3));
  assert.equal(s1, s3, "volver a la nominación original debe reproducir exactamente el agarre");
  assert.notEqual(s1, s2, "cambiar nominación no debe arrastrar un gripRef obsoleto");
});

test("mount (vía redFlagChange) conserva flatSpot en un juego reutilizado", () => {
  const s = benchRace("silverstone", 42);
  while (s.leaderLap < 2 || s.flag !== "green") s.step();
  const c = s.cars[0];
  const spare = c.e.sets.find((x) => x !== c.tyres && !x.returned && !x.conditionalWet)!;
  assert.ok(spare);
  spare.flatSpot = 0.45;
  (s as any).redFlag("prueba de plano");
  assert.equal(s.flag, "red");
  c.redQ!.held = true;
  const ok = s.redFlagChange(c, spare.id);
  assert.equal(ok, true);
  assert.equal(c.tyres, spare);
  assert.equal(c.tyres!.flatSpot, 0.45);
});

test("playerFight respeta modos conservadores elegidos por el jugador (engine=0 o push<=1)", () => {
  const s = benchRace("monza", 7);
  while (s.leaderLap < 3 || s.flag !== "green") s.step();
  const ord = s.order().filter((x) => x.loc === "track");
  const ahead = ord[2], me = ord[3];
  ahead.s = me.s + 20;
  me.player = true;
  me.autoPush = false;
  me.aheadId = ahead.id;
  me.followGap = 0.4;
  me.fightBoost = undefined;
  me.fuel = (s as any).fuelLap(me) * (s.laps + 2);
  s.autoFight = true;

  // engine === 0 no se debe tocar aunque push === 2
  me.engine = 0; me.push = 2;
  (s as any).playerFight(me);
  assert.equal(me.engine, 0);
  assert.equal(me.push, 2);

  // push <= 1 no se debe tocar aunque engine === 1
  me.engine = 1; me.push = 1;
  (s as any).playerFight(me);
  assert.equal(me.engine, 1);
  assert.equal(me.push, 1);

  // Normal/Normal sí activa el empujón de pelea
  me.engine = 1; me.push = 2;
  (s as any).playerFight(me);
  assert.equal(me.engine, 2);
  assert.equal(me.push, 3);
});

test("muestra de combustible FIA (< 0,25 kg) descalifica en ruleBreakers() y results()", () => {
  const s = benchRace("silverstone", 11);
  while (s.leaderLap < 3) s.step();
  const c = s.cars[0];
  c.loc = "fin";
  c.finishT = s.t;
  c.usedCompounds = new Set<Compound>(["M", "H"]);
  c.fuel = 0.1;
  const dsq = s.ruleBreakers();
  assert.ok(dsq.has(c.id), "debe descalificar con menos de 0,25 kg");
  const row = s.results().find((r) => r.id === c.id)!;
  assert.equal(row.status, "dsq");
  assert.match(row.reason ?? "", /combustible/i);

  c.fuel = 0.5;
  assert.ok(!s.ruleBreakers().has(c.id), "con 0,5 kg pasa la muestra");
});

test("planStrategy maneja ausencia en lapOrder[0] (indexOf === -1) sin fallar", () => {
  const s = benchRace("monza", 3);
  const c = s.cars[0];
  s.lapOrder[0] = [];
  const plan = planStrategy(s, c, c.e.knowledge, 0, c.tyres!.c, c.tyres!.laps, null);
  assert.ok(plan.stints.length >= 2, "debe devolver una estrategia válida");
  assert.ok(Number.isFinite(plan.total ?? 0));
});

test("pitwall.undercut no lee el plan secreto del rival", () => {
  const s = benchRace("silverstone", 19);
  while (s.leaderLap < 5 || s.flag !== "green") s.step();
  const ord = s.order().filter((x) => x.loc === "track");
  const ahead = ord[2], me = ord[3], behind = ord[4];
  const u1 = undercut(s, me);

  // Cambiar radicalmente los planes secretos de los rivales no debe cambiar la estimación
  ahead.plan = { stints: [{ c: ahead.tyres!.c, endLap: 20 }, { c: "S", endLap: 52 }], total: 0 };
  behind.plan = { stints: [{ c: behind.tyres!.c, endLap: 20 }, { c: "H", endLap: 52 }], total: 0 };
  const u2 = undercut(s, me);

  assert.equal(u1.attack?.rivalTyre, u2.attack?.rivalTyre);
  assert.equal(u1.attack?.after, u2.attack?.after);
  assert.equal(u1.defend?.rivalTyre, u2.defend?.rivalTyre);
  assert.equal(u1.defend?.after, u2.defend?.after);
});

test("bandera roja mantiene pinchazo hasta cambiar gomas y conserva penS", () => {
  const s = benchRace("monza", 5);
  while (s.leaderLap < 3 || s.flag !== "green") s.step();
  const c = s.cars[0];
  c.slowPuncture = true;
  c.tyres!.punctured = true;
  c.penS = 5;
  (s as any).redFlag("prueba de bandera roja");
  assert.equal(c.slowPuncture, true);
  assert.equal(c.tyres!.punctured, true);
  assert.equal(c.penS, 5);

  c.redQ!.held = true;
  const spare = c.e.sets.find((x) => x !== c.tyres && !x.returned && !x.conditionalWet)!;
  assert.equal(s.redFlagChange(c, spare.id), true);
  assert.equal(c.slowPuncture, false);
  assert.equal(c.tyres!.punctured, false);
  assert.equal(c.penS, 5);
});

test("undercutFase: en la vuelta 1 nadie «ha parado», aunque lleve gomas nuevas", () => {
  const s = benchRace("bahrein", 42);
  while (s.t < 40) s.step();
  const enPista = s.cars.filter((c) => c.stops === 0 && c.loc === "track");
  assert.ok(enPista.length > 10);
  for (const c of enPista) assert.equal(undercutFase(s, c), "pronto");
  // y quien para de verdad sí lo dice, hasta dos vueltas después
  while (!s.cars.some((c) => c.stops > 0 && c.loc === "track") && s.leaderLap < s.laps) s.step();
  const p = s.cars.find((c) => c.stops > 0 && c.loc === "track")!;
  assert.ok(p, "alguien tiene que parar en la carrera");
  assert.equal(undercutFase(s, p), "parado");
  while (p.loc === "track" && s.lapsDone(p) - p.lastPitLap <= 2) s.step();
  if (p.loc === "track") assert.equal(undercutFase(s, p), "abierto");
});

/** Carrera con bandera roja al 60 %: avanza hasta que la fila está formada y devuelve cuánto tarda y el hueco mínimo al cruzar la entrada. */
function filaRoja(id: string, seed: number) {
  const s = benchRace(id, seed, true, false) as any;
  while (s.flag !== "green" || s.leaderLap < Math.round(s.laps * 0.6)) s.step();
  s.redFlag("prueba");
  const t0 = s.wall, antes = new Map<number, number>();
  let hueco = Infinity;
  const van = () => s.cars.filter((c: any) => c.loc === "track" && c.redQ), va = (c: any) => c.s - c.redQ.entry;
  while (van().some((c: any) => !c.redQ.held) && s.wall - t0 < 600) {
    s.step();
    for (const c of van()) {
      if ((antes.get(c.id) ?? 0) < 0 && va(c) >= 0) for (const o of van()) if (o !== c) hueco = Math.min(hueco, Math.abs(va(o) - va(c)));
      antes.set(c.id, va(c));
    }
  }
  return { tarda: s.wall - t0, hueco };
}

test("bandera roja: en Montreal entran a boxes guardando distancia, sin pisarse en la chicane", () => {
  const { tarda, hueco } = filaRoja("montreal", 11);
  assert.ok(tarda < 400, `la fila tarda ${tarda.toFixed(0)} s`);
  assert.ok(hueco > 5.8, `hueco mínimo en la entrada: ${hueco.toFixed(1)} m`);
});

test("bandera roja: el que estaba en su parada no deja a otro sin llegar a su sitio de la fila", () => {
  for (const id of ["austin", "sepang"]) assert.ok(filaRoja(id, 11).tarda < 400, id);
});

test("al que adelantan no cae encima del tercero: los tres siguen en orden y sin pisarse", () => {
  const s = benchRace("monza", 3, true, false) as any;
  while (s.leaderLap < 4 || s.flag !== "green") s.step();
  const [a, b, c] = s.order().filter((x: any) => x.loc === "track").slice(-3);
  // `a` acaba de pasar a `b`, y `c` viene a 6 m de él
  const base = Math.floor(b.s / s.L) * s.L + 300;
  for (const [x, d] of [[a, 0.5], [b, 0], [c, -6]] as const) { x.s = base + d; x.v = 70; x.lat = 0; x.latWant = 0; x.delay = 0; x.maneuver = undefined; x.grant = -1; x.pitRequest = null; }
  for (let i = 0; i < 4; i++) {
    s.step();
    assert.ok(a.s - b.s > 5.6 && b.s - c.s > 5.6, `paso ${i}: ${(a.s - b.s).toFixed(1)} y ${(b.s - c.s).toFixed(1)} m`);
  }
});
