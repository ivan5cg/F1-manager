import assert from "node:assert/strict";
import test from "node:test";
import { alturaResto, cargaAero, latigazo, muelle } from "../src/ui/map3d/movimientoAbordo";

test("cada rueda conserva su recorrido y la pausa congela el muelle", () => {
  const ms = new Float32Array(8);
  const x = muelle(ms, 2, 0.08, 0.016);
  assert.ok(x > 0 && x < 0.08);
  const v = ms[6];
  assert.equal(muelle(ms, 2, 0, 0), x);
  assert.equal(ms[6], v);
  assert.equal(muelle(ms, 3, 0, 0.016), 0);
  assert.ok(Math.abs(muelle(ms, 2, 0, 1)) < 0.00001);
});

test("el apoyo al salir del piano coincide a 30, 60 y 120 Hz", () => {
  const valores = [];
  for (const hz of [30, 60, 120]) {
    const ms = new Float32Array(8);
    for (let i = 0; i < hz / 5; i++) muelle(ms, 0, i < hz / 10 ? 0.08 : 0, 1 / hz);
    valores.push(ms[0]);
  }
  assert.ok(Math.max(...valores) - Math.min(...valores) < 1e-6);
});

test("la flexión crece con el cuadrado de la velocidad y tiene tope", () => {
  assert.equal(cargaAero(0), 0);
  assert.equal(cargaAero(45), 0.25);
  assert.equal(cargaAero(105), 1);
});

test("el casco vuelve al reposo y las piezas rebotan sin hundirse", () => {
  assert.equal(latigazo(-1), 0);
  assert.ok(latigazo(0.06) > 0 && latigazo(0.22) < 0);
  assert.equal(latigazo(1.1), 0);
  const vuelo = 0.8;
  assert.equal(alturaResto(vuelo, vuelo), 0);
  const primero = alturaResto(vuelo * 1.21, vuelo);
  const segundo = alturaResto(vuelo * 1.5082, vuelo);
  assert.ok(primero > segundo && segundo > 0);
  assert.equal(alturaResto(2, vuelo), 0);
  for (let i = 0; i < 200; i++) assert.ok(alturaResto(i / 100, vuelo) >= 0);
});
