import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { aficiones, avanceComisario, animacionGrada, exposicion, sombraEn } from "../src/ui/map3d/ambienteCircuito";

test("cada circuito tiene sus colores de grada", () => {
  for (const archivo of readdirSync("data/circuitos").filter(f => f.endsWith(".json"))) {
    assert.ok(aficiones[archivo.slice(0, -5)], archivo);
  }
});

test("la sombra cruza la meta y dos cubiertas no suman oscuridad", () => {
  const tramo = { centro: 2, radio: 10, margen: 2, sombra: 1 };
  const luz = (s: number) => sombraEn(s, 100, [tramo, { ...tramo, sombra: 0.6 }]);
  assert.equal(luz(99), 1);
  assert.equal(luz(-1), luz(99));
  assert.equal(luz(12), 0.5);
  assert.equal(luz(14), 0);
  assert.ok(exposicion(0, 1, 1) > exposicion(1, 1, 1));
  assert.equal(exposicion(1, 1, 0), exposicion(0, 0, 0));
});

test("la celebración de meta dura más que un adelantamiento", () => {
  assert.equal(animacionGrada(-1, true), 0);
  assert.equal(animacionGrada(1, false), 1);
  assert.equal(animacionGrada(4, false), 0);
  assert.ok(animacionGrada(4, true) > 0);
  assert.equal(animacionGrada(6, true), 0);
});

test("los comisarios salen escalonados y se detienen", () => {
  assert.equal(avanceComisario(6, 0), 0);
  assert.ok(avanceComisario(9, 0) > avanceComisario(9, 2));
  assert.equal(avanceComisario(15, 2), 1);
});
