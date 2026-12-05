// Tests rápidos del modelo de neumáticos: la gama de Pirelli de 2027 (C1 a C6) y la nominación de cada circuito.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "fs";
import { COMPOUNDS, RANGE, PIRELLI, applyNomination } from "../src/sim/tyres";

const DEFS = readdirSync("data/circuitos").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`data/circuitos/${f}`, "utf8")));

test("gama 2027: el C6 agarra más que el C5, con la ventana más baja y más estrecha, más graining y menos ampollas", () => {
  const { C4, C5, C6 } = RANGE;
  assert.deepEqual(PIRELLI, ["C1", "C2", "C3", "C4", "C5", "C6"]);
  assert.ok(C6.base > C5.base, "más agarre que el C5");
  // el escalón C5-C6 es menor que el C4-C5 (y este, que uno normal de ~1,2 %)
  assert.ok(C6.base - C5.base < C5.base - C4.base, `C5→C6 ${(C6.base - C5.base).toFixed(3)} frente a C4→C5 ${(C5.base - C4.base).toFixed(3)}`);
  assert.ok(C6.base - C5.base >= 0.004, "pero se nota (~0,2 s)");
  assert.ok(C6.opt >= 78 && C6.opt <= 82 && C6.opt < C5.opt, `óptima ${C6.opt} °C`);
  assert.ok(C6.window < C5.window, "ventana más estrecha");
  assert.ok(C6.grainK > C5.grainK, "más graining");
  assert.ok(C6.blisterK < C5.blisterK, "menos ampollas");
  // la gama entera va en orden: cada escalón más blando agarra más y trabaja más frío
  for (let i = 1; i < PIRELLI.length; i++) {
    const a = RANGE[PIRELLI[i - 1]], b = RANGE[PIRELLI[i]];
    assert.ok(b.base > a.base && b.opt < a.opt && b.grainK > a.grainK && b.blisterK < a.blisterK, `${PIRELLI[i - 1]} → ${PIRELLI[i]}`);
  }
});

test("nominación: la terna C4-C5-C6 pone el C6 de blando, sin mover el agarre del blando (la pole)", () => {
  try {
    applyNomination(["C3", "C4", "C5"]);
    const s5 = { ...COMPOUNDS.S }, m4 = { ...COMPOUNDS.M };
    applyNomination(["C4", "C5", "C6"]);
    assert.equal(COMPOUNDS.S.pirelli, "C6");
    assert.equal(COMPOUNDS.M.pirelli, "C5");
    assert.equal(COMPOUNDS.H.pirelli, "C4");
    // el blando del circuito es la referencia de la pole: sigue en 1
    assert.equal(COMPOUNDS.S.base, 1);
    assert.equal(s5.base, 1);
    // medio y duro, por debajo, con el escalón corto entre C5 y C6
    assert.ok(COMPOUNDS.M.base < 1 && COMPOUNDS.M.base > m4.base, `medio ${COMPOUNDS.M.base.toFixed(4)}`);
    assert.ok(COMPOUNDS.H.base < COMPOUNDS.M.base);
    // la ventana se corre con el medio (C5: +7,5 °C) y queda más fría que la de la C3-C4-C5
    assert.equal(COMPOUNDS.S.opt, RANGE.C6.opt + 7.5);
    assert.ok(COMPOUNDS.S.opt < s5.opt && COMPOUNDS.M.opt < m4.opt);
    assert.ok(COMPOUNDS.S.grainK > s5.grainK, "el blando C6 se rasga más que el C5");
    // lo que dura cada papel no depende del compuesto: el desgaste es el del blando genérico
    assert.equal(COMPOUNDS.S.wear, s5.wear);
    assert.equal(COMPOUNDS.S.cliff, s5.cliff);
    // en otro orden, lo mismo; con un compuesto que no existe, los genéricos
    applyNomination(["C6", "C4", "C5"]);
    assert.equal(COMPOUNDS.S.pirelli, "C6");
    assert.equal(COMPOUNDS.H.pirelli, "C4");
    applyNomination(["C5", "C6", "C7"]);
    assert.equal(COMPOUNDS.S.pirelli, undefined);
  } finally {
    applyNomination(null);
  }
});

test("nominación de los circuitos: tres compuestos seguidos de la gama; el C6, solo en pistas poco abrasivas", () => {
  const c6: string[] = [];
  for (const d of DEFS) {
    const cs: string[] = d.compuestos;
    assert.equal(cs.length, 3, d.id);
    const i = cs.map((x) => PIRELLI.indexOf(x as never));
    assert.ok(i[0] >= 0 && i[1] === i[0] + 1 && i[2] === i[1] + 1, `${d.id}: ${cs.join("-")}`);
    if (cs.includes("C6")) {
      c6.push(d.id);
      assert.ok(d.abrasividad <= 0.9, `${d.id}: abrasividad ${d.abrasividad}`);
    }
  }
  assert.deepEqual(c6.sort(), ["baku", "hungaroring", "lasvegas", "monaco", "singapur"]);
});
