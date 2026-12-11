import test from "node:test";
import assert from "node:assert/strict";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { driverStandings, teamStandings, type SeasonState, pointsFor, RACE_POINTS, SPRINT_POINTS } from "../src/sim/season";
import type { Car } from "../src/sim/session";

test("la clasificación oficial usa vueltas y cruce de meta; el abandono se conserva", () => {
  const s = benchRace("monza", 42);
  s.finished = true;
  function situar(c: Car, vueltas: number, tiempo: number, loc: Car["loc"]) {
    c.loc = loc;
    c.s = (vueltas + 0.1) * s.L;
    c.cross[vueltas * s.N] = tiempo;
    c.finishT = loc === "fin" ? tiempo : 0;
    c.usedCompounds = new Set(["M", "H"]);
  }
  s.cars.forEach((c, i) => situar(c, i < 9 ? 60 : 52, 5500 + i, "fin"));
  const [retirado, fuera, llegada, dns, dsq, sancionado] = s.cars.slice(9);
  situar(retirado, 54, 5300, "out");
  situar(fuera, 53, 5200, "out");
  situar(llegada, 53, 5210, "fin");
  situar(dns, 0, 0, "out");
  dns.retireReason = "no sale";
  situar(dsq, 60, 5400, "fin");
  dsq.usedCompounds = new Set(["M"]);
  situar(sancionado, 54, 5298, "fin");
  sancionado.penAdded = 5;
  sancionado.finishT += 5;
  const rows = s.results();
  const row = (c: Car) => rows.find((r) => r.id === c.id)!;
  assert.equal(row(retirado).pos, 10);
  assert.equal(row(retirado).status, "out");
  assert.equal(row(retirado).classified, true);
  assert.equal(pointsFor(rows, RACE_POINTS).get(retirado.id), 1);
  assert.equal(row(sancionado).pos, 11);
  assert.equal(row(llegada).status, "fin");
  assert.equal(row(fuera).classified, false);
  assert.equal(row(llegada).classified, false);
  assert.equal(row(dns).status, "dns");
  assert.equal(row(dsq).status, "dsq");
  assert.equal(row(dsq).classified, false);

  const temporada: SeasonState = {
    v: 1, playerTeam: retirado.team.id, seed: 42, round: 1, weekend: null,
    rounds: [{ round: 1, circuitId: "monza", race: rows }],
  };
  const pilotos = driverStandings(temporada, s.cars.length);
  assert.equal(pilotos.find((p) => p.id === retirado.id)?.points, 1);
  const equipo = teamStandings(temporada, TEAMS).find((t) => t.team.id === retirado.team.id)!;
  const companero = s.cars.find((c) => c.team.id === retirado.team.id && c !== retirado)!;
  assert.equal(equipo.points, 1 + (pointsFor(rows, RACE_POINTS).get(companero.id) ?? 0));

  // Un histórico sin el campo nuevo debe seguir otorgando los puntos originales.
  const antiguas = rows.map(({ classified, ...r }) => r);
  assert.equal(pointsFor(antiguas, RACE_POINTS).has(retirado.id), false);
});

test("sprint suspendida: distancia válida, umbral del 90 % y tabla por distancia", () => {
  const s = benchRace("monza", 13);
  s.kind = "SPRINT";
  s.laps = 20;
  s.greenLeaderLaps = 4;
  s.redLap = 12;
  const [lider, doblado, retirado] = s.cars;
  for (const c of s.cars) { c.s = 0; c.msK = 0; }
  for (const [c, vueltas] of [[lider, 12], [doblado, 10], [retirado, 9]] as const) {
    c.s = (vueltas + 0.1) * s.L;
    c.msK = vueltas * s.N;
    for (let i = 1; i <= vueltas; i++) c.cross[i * s.N] = i * 80 + (c === doblado ? 85 : 0);
  }
  retirado.loc = "out";
  // Activar la suspensión definitiva por la entrada normal del reloj de carrera.
  s.flag = "red";
  s.wall = 3 * 3600;
  s.flagTimer = 0;
  s.step();
  assert.ok(s.finished);
  const rows = s.results();
  assert.equal(rows[0].laps, 10);
  assert.equal(rows.find((r) => r.id === doblado.id)?.laps, 9);
  assert.equal(rows.find((r) => r.id === retirado.id)?.classified, true);
  assert.equal(s.pointsTable(), null);
  assert.equal(pointsFor(rows, SPRINT_POINTS).get(lider.id), 8);
  s.laps = 21;
  assert.deepEqual(s.pointsTable(), []);
});

test("una sprint guardada en marcha conserva clasificación y puntos al reanudarla", () => {
  const { def, track } = circuit("miami");
  const estado = newWeekend(def.ronda, def, TEAMS, 42);
  estado.sprint = true;
  const finde = new Weekend(estado, track, TEAMS, "-");
  const original = finde.build("SPRINT");
  original.laps = 4;
  while (!original.finished && original.leaderLap < 2 && original.wall < 4 * 3600) original.step();
  assert.equal(original.leaderLap, 2);
  const snap = parseSnapshot(snapshotSession(original, estado))!;
  const copia = new Weekend(snap.weekend, track, TEAMS, "-").restore(snap);
  for (const s of [original, copia]) {
    while (!s.finished && s.wall < 4 * 3600) s.step();
    assert.ok(s.finished);
  }
  const resultado = (s: typeof original) => s.results().map(({ id, pos, laps, status, classified }) => ({ id, pos, laps, status, classified }));
  assert.deepEqual(resultado(copia), resultado(original));
  assert.deepEqual(pointsFor(copia.results(), SPRINT_POINTS), pointsFor(original.results(), SPRINT_POINTS));
});
