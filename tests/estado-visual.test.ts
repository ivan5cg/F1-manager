import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { applySnapshot, parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import {
  comoCocheVisual,
  comoSesionVisual,
  compuestoActual,
  desgasteMax,
  enCalleBoxesVisual,
  enGarajeVisual,
  enPistaVisual,
} from "../src/ui/map3d/estadoVisual";

test("estadoVisual expone contrato válido en directo y tras restaurar instantánea", () => {
  const s = benchRace("silverstone", 42);
  for (let i = 0; i < 100; i++) s.step();

  const sv = comoSesionVisual(s);
  assert.equal(sv.cars.length, s.cars.length);
  assert.ok(sv.L > 1000 && sv.dt > 0);
  assert.equal(typeof sv.lineFactor(0), "number");
  assert.equal(typeof sv.startLights(), "number");

  for (const c of s.cars) {
    const cv = comoCocheVisual(c);
    assert.equal(cv.id, c.id);
    assert.equal(enPistaVisual(cv), c.loc === "track");
    assert.equal(enCalleBoxesVisual(cv), c.loc === "lane_in" || c.loc === "lane_out");
    assert.equal(enGarajeVisual(cv, false), c.loc === "garage" || (c.loc === "out" && c.fx?.k !== "crash"));
    assert.equal(compuestoActual(cv), c.tyres?.c ?? null);
    const d = desgasteMax(cv);
    assert.ok(d >= 0 && d <= 1);
  }

  // Comprobar también tras guardar y restaurar una instantánea
  const raw = snapshotSession(s, {
    round: 1,
    circuit: s.track.def,
    days: [],
    knowledge: {},
    next: 0,
    results: {},
    grid: [],
    sprintGrid: [],
    parcFerme: false,
    seed: 42,
    year: 2026,
  } as any);
  const snap = parseSnapshot(raw)!;
  const s2 = benchRace("silverstone", 42);
  applySnapshot(s2, snap);
  const sv2 = comoSesionVisual(s2);
  assert.equal(sv2.t, sv.t);
  assert.equal(sv2.cars[0].s, sv.cars[0].s);
});
