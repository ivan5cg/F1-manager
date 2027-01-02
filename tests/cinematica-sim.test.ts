import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { applySnapshot, parseSnapshot, snapshotSession } from "../src/sim/snapshot";

test("continuidad longitudinal: sin saltos imposibles de velocidad ni retrocesos en percances", () => {
  const s = benchRace("silverstone", 42);
  const prevV = new Map<number, number>();
  const prevS = new Map<number, number>();
  const prevLoc = new Map<number, string>();
  let peorAccel = 0;
  let peorBrake = 0;
  let retrocesosFx = 0;
  let maxPass = 0;

  while (s.leaderLap < 8 && !s.finished) {
    s.step();
    if (s.flag !== "green" || s.t < 20) {
      prevV.clear(); prevS.clear(); prevLoc.clear();
      continue;
    }
    for (const c of s.cars) {
      const pLoc = prevLoc.get(c.id);
      if (c.loc === "track" && pLoc === "track") {
        const v0 = prevV.get(c.id)!;
        const s0 = prevS.get(c.id)!;
        const dvdt = (c.v - v0) / s.dt;
        if (v0 > 5 && c.v > 5) {
          peorAccel = Math.max(peorAccel, dvdt);
          peorBrake = Math.min(peorBrake, dvdt);
        }
        const enFx = c.fx && (c.fx.k === "off" || c.fx.k === "spin" || c.fx.k === "lock") && s.t - c.fx.t < 5;
        if (enFx && c.s < s0 - 0.5) retrocesosFx++;
        maxPass = Math.max(maxPass, Math.abs(c.s - s0));
      }
      prevV.set(c.id, c.v);
      prevS.set(c.id, c.s);
      prevLoc.set(c.id, c.loc);
    }
  }
  assert.ok(peorAccel <= 30, `aceleración excesiva: ${peorAccel.toFixed(1)} m/s²`);
  assert.ok(peorBrake >= -75, `frenada excesiva: ${peorBrake.toFixed(1)} m/s²`);
  assert.equal(retrocesosFx, 0, `retrocesos durante percances: ${retrocesosFx}`);
  assert.ok(maxPass < 10, `salto longitudinal irreal en 0,05 s: ${maxPass.toFixed(2)} m`);
});

test("modelo cinemático 2D (s, l, psi): rumbo continuo, tasa acotada, determinismo y snapshots", () => {
  const s1 = benchRace("silverstone", 7);
  const s2 = benchRace("silverstone", 7);
  const prevPsi = new Map<number, number>();
  const prevLoc = new Map<number, string>();
  let maxPsi = 0;
  let maxDPsiDt = 0;
  let conPsiNoCero = 0;

  while (s1.leaderLap < 3 && !s1.finished) {
    s1.step(); s2.step();
    for (const c of s1.cars) {
      if (c.loc === "track") {
        const psi = c.psi ?? 0;
        assert.ok(Number.isFinite(psi), "psi debe ser finito");
        maxPsi = Math.max(maxPsi, Math.abs(psi));
        if (Math.abs(psi) > 0.01) conPsiNoCero++;
        if (prevLoc.get(c.id) === "track" && prevPsi.has(c.id)) {
          maxDPsiDt = Math.max(maxDPsiDt, Math.abs(psi - prevPsi.get(c.id)!) / s1.dt);
        }
        prevPsi.set(c.id, psi);
      } else prevPsi.delete(c.id);
      prevLoc.set(c.id, c.loc);
    }
  }
  assert.ok(conPsiNoCero > 100, "la cinemática 2D debe producir cambios reales de rumbo psi");
  assert.ok(maxPsi <= 0.43, `psi fuera de cota: ${maxPsi.toFixed(3)}`);
  assert.ok(maxDPsiDt <= 4.0, `d(psi)/dt excesivo: ${maxDPsiDt.toFixed(2)} rad/s`);
  assert.deepEqual(
    s1.cars.map((c) => [c.s, c.latOff, c.psi]),
    s2.cars.map((c) => [c.s, c.latOff, c.psi]),
    "misma semilla produce idénticos (s, latOff, psi)"
  );

  // Instantánea con psi y compatibilidad con instantánea antigua sin psi
  const wkDummy = { round: 1, circuit: s1.track.def, days: [], knowledge: {}, next: 0, results: {}, grid: [], sprintGrid: [], parcFerme: false, seed: 7, year: 2026 } as any;
  const raw = snapshotSession(s1, wkDummy);
  const snapCon = parseSnapshot(raw)!;
  const r1 = benchRace("silverstone", 7);
  applySnapshot(r1, snapCon);
  assert.equal(r1.cars[0].psi, s1.cars[0].psi);

  const snapSin = parseSnapshot(raw)!;
  for (const c of snapSin.sess.cars as Record<string, unknown>[]) delete c.psi;
  const r2 = benchRace("silverstone", 7);
  applySnapshot(r2, snapSin);
  for (let i = 0; i < 40; i++) r2.step();
  assert.ok(r2.cars.every((c) => Number.isFinite(c.s) && Number.isFinite(c.latOff ?? 0) && Number.isFinite(c.psi ?? 0)));
});

