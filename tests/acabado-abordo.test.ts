import assert from "node:assert/strict";
import test from "node:test";
import { calorDisco, pesoFoco, residuos } from "../src/ui/map3d/acabadoAbordo";

test("los discos retienen calor y se enfrían antes con aire y agua", () => {
  const caliente = calorDisco(0, 1, 80, 0, 1);
  assert.ok(caliente > 0.8 && caliente < 1);
  const seco = calorDisco(caliente, 0, 70, 0, 1);
  assert.ok(seco > 0 && seco < calorDisco(caliente, 0, 0, 0, 1));
  assert.ok(calorDisco(caliente, 0, 70, 1, 1) < seco);
  assert.equal(calorDisco(caliente, 0, 70, 1, 0), caliente);
});

test("la suciedad se acumula al salir de pista y la lluvia limpia", () => {
  const sucio = residuos(0, 1, 50, 0, 3);
  assert.ok(sucio > residuos(0, 0, 50, 0, 3));
  assert.equal(residuos(sucio, 0, 0, 0, 3), sucio);
  assert.ok(residuos(sucio, 0, 0, 2, 3) < sucio);
  assert.equal(residuos(sucio, 1, 50, 1, 0), sucio);
});

test("los filtros dan el mismo resultado a distinta cadencia", () => {
  for (const filtro of [calorDisco, residuos]) {
    let v = 0;
    for (let i = 0; i < 60; i++) v = filtro(v, 0.6, 55, 0.1, 1 / 60);
    assert.ok(Math.abs(v - filtro(0, 0.6, 55, 0.1, 1)) < 1e-10);
  }
});

test("un foco se desvanece antes de los 40 metros", () => {
  assert.equal(pesoFoco(0), 1);
  assert.ok(pesoFoco(400) > pesoFoco(900));
  assert.ok(pesoFoco(39.9 ** 2) < 0.0001);
  assert.equal(pesoFoco(1600), 0);
  assert.equal(pesoFoco(3600), 0);
});
