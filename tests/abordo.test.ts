import test from "node:test";
import assert from "node:assert/strict";
import { Amortiguador, Vibracion, velocidadVisual, alcanceCabina, recorteCabina } from "../src/ui/map3d/abordo";

test("el cuello amortigua la frenada igual a 30 y 120 Hz sin rebasar el objetivo", () => {
  function frenar(hz: number) {
    const cuello = new Amortiguador();
    for (let i = 0; i < hz / 3; i++) {
      const anterior = cuello.valor;
      const actual = cuello.mover(-0.085, 1 / hz, 16);
      assert.ok(actual <= anterior && actual >= -0.085);
    }
    const final = cuello.valor;
    assert.ok(final < -0.075);
    assert.ok(Math.abs(cuello.mover(0.03, 0, 16) - final) < 1e-12);
    assert.equal(cuello.mover(0, 0, 16, true), 0);
    return final;
  }
  assert.ok(Math.abs(frenar(30) - frenar(120)) < 1e-10);
});

test("el relieve responde al eje y la vibración se detiene en pausa y en parado", () => {
  const v = new Vibracion();
  v.actualizar(62, 0.075, 0.04, 0, 0.016, true);
  const y = v.vertical, z = v.lateral;
  v.actualizar(62, 0.075, 0.04, 0, 0, false);
  assert.equal(v.vertical, y);
  assert.equal(v.lateral, z);
  const liso = new Vibracion();
  liso.actualizar(62, 0, 0, 0, 0.016, true);
  assert.ok(y > liso.vertical);
  v.actualizar(0, 0.075, 0.04, 1, 0.016, false);
  assert.ok(v.vertical === 0 && v.lateral === 0);
});

test("la perspectiva crece de forma continua dentro del margen de velocidad", () => {
  assert.equal(velocidadVisual(-3), 0);
  assert.equal(velocidadVisual(53), 0.5);
  assert.equal(velocidadVisual(130), 1);
  for (let i = 1; i < 120; i++) assert.ok(velocidadVisual(i) >= velocidadVisual(i - 1));
});

test("el volante de los rivales se simplifica antes que el torso", () => {
  for (const q of [0, 1, 2, 3]) {
    assert.ok(alcanceCabina(q, true) < alcanceCabina(q, false));
    assert.ok(alcanceCabina(q, false) < 35);
  }
  assert.ok(alcanceCabina(0, true) < alcanceCabina(2, true));
});

test("el descenso a bordo conserva la profundidad de la pista y el detalle del volante", () => {
  for (const piloto of [true, false]) {
    const cerca = piloto ? 0.14 : 0.22;
    assert.equal(recorteCabina(piloto, -2), cerca);
    assert.equal(recorteCabina(piloto, 5), cerca);
    for (const h of [100, 800, 2000]) {
      const plano = recorteCabina(piloto, h);
      assert.ok(plano < h / 10);
      // A 24 bits, una diferencia de un centímetro sigue siendo distinguible.
      assert.ok(h * h / (plano * (2 ** 24 - 1)) < 0.01);
    }
  }
});
