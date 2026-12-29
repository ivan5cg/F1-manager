import test from "node:test";
import assert from "node:assert/strict";
import { pancartas, centroTela } from "../src/ui/map3d/aficion";

test("las pancartas usan la parrilla actual sin sobrescribir los garajes", () => {
  const coches = ["rojo", "rojo", "azul"].map((id, i) => ({
    team: { id, nombre: id, color: id }, d: { nombre: "Ana Pérez", numero: 10 + i }, player: i === 2,
  }));
  assert.deepEqual(pancartas(coches, 3).map(p => p.texto), ["PÉREZ 12", "AZUL", "PÉREZ 10"]);
  assert.equal(pancartas(coches, 12).length, 4);
  assert.equal(pancartas(coches, 0).length, 0);
  assert.equal(coches[0].team.id, "rojo");
});

test("las telas caben en su módulo sin cruzar un pasillo", () => {
  assert.equal(centroTela(1, 0, 0, 4.8), null);
  for (const ancho of [1.65, 2.75, 4.8]) for (let k = 0; k < 60; k++) {
    const u = k * 10, x = centroTela(5, u, 3, ancho);
    if (x === null) continue;
    assert.ok(Math.abs(x) + ancho / 2 <= 5);
    const centro = (u + x + 3 * 3.1) % 14;
    assert.ok(centro >= 1.3 + ancho / 2 - 1e-8 && centro + ancho / 2 <= 14 + 1e-8);
  }
  assert.notEqual(centroTela(5, 6, 0, 4.8), null);
});
