import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";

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
