import test from "node:test";
import assert from "node:assert/strict";
import { fovDrsVisual, inerciaSeguir, puntuacionDueloTv } from "../src/ui/map3d/camaraVisual";

test("puntuacionDueloTv prioriza jugador, maniobra activa, podio y ritmo de cierre", () => {
  const base = puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: false, maniobra: false, dueloActivo: false });
  const maniobra = puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: false, maniobra: true, dueloActivo: false });
  const duelo = puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: false, maniobra: false, dueloActivo: true });
  const podio = puntuacionDueloTv({ pos: 1, gap: 0.5, esJugador: false, maniobra: false, dueloActivo: false });
  const jugador = puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: true, maniobra: false, dueloActivo: false });
  const cierre = puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: false, maniobra: false, dueloActivo: false, ritmoCierre: 1.5 });
  assert.ok(maniobra > duelo && duelo > base);
  assert.ok(podio > base);
  assert.ok(jugador > maniobra);
  assert.ok(cierre > base);
  assert.equal(
    puntuacionDueloTv({ pos: 10, gap: 0.5, esJugador: false, maniobra: false, dueloActivo: false, ritmoCierre: 10 }) - base,
    12,
    "el bonus de cierre queda acotado a 12",
  );
});

test("inerciaSeguir respeta movimiento reducido y acota desplazamientos G", () => {
  assert.deepEqual(
    inerciaSeguir({ v: 90, acc: 40, curv: 0.05, kAhead: 0.05, fast: 2, reduced: true }),
    { dDist: 0, dFov: 0, dLat: 0, lookLat: 0 },
  );
  const frena = inerciaSeguir({ v: 60, acc: -90, curv: 0.08, kAhead: 0.05, fast: 1, reduced: false });
  const acelera = inerciaSeguir({ v: 95, acc: 80, curv: -0.08, kAhead: -0.05, fast: 1, reduced: false });
  assert.equal(frena.dDist, -2.6);
  assert.equal(acelera.dDist, 1.8);
  assert.ok(frena.dFov >= -1.0 && acelera.dFov <= 3.8);
  assert.equal(frena.dLat, -1.4);
  assert.equal(acelera.dLat, 1.4);
  assert.ok(frena.lookLat < 0 && acelera.lookLat > 0);
  assert.ok(Math.abs(frena.lookLat) <= 2.6 && Math.abs(acelera.lookLat) <= 2.6);
});

test("fovDrsVisual solo añade sensación a alta velocidad y con movimiento completo", () => {
  assert.equal(fovDrsVisual(1, 90, true), 0);
  assert.equal(fovDrsVisual(1, 40, false), 0);
  assert.equal(fovDrsVisual(0, 90, false), 0);
  const medio = fovDrsVisual(1, 65, false);
  const max = fovDrsVisual(1, 95, false);
  assert.ok(Math.abs(medio - 0.8) < 1e-6);
  assert.ok(Math.abs(max - 1.6) < 1e-6);
});
