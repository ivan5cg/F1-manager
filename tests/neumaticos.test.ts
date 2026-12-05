// Tests rápidos del modelo de neumáticos: la gama de Pirelli de 2027 (C1 a C6), la nominación de cada circuito, el
// desgaste de 2027 y los dos intermedios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "fs";
import {
  COMPOUNDS, RANGE, PIRELLI, DRY, DESGASTE_2027, WET, INTERMEDIO_CALIDO_T, applyNomination, baseWear, compoundTag, newSet, setWear,
  steadyGrip, updateSet, waterGrip, waterWear,
} from "../src/sim/tyres";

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

test("desgaste de 2027: un factor global sobre los tres de seco; los de agua y el agarre con goma nueva, igual", () => {
  assert.ok(DESGASTE_2027 >= 1.3 && DESGASTE_2027 <= 1.5, `×${DESGASTE_2027}`);
  for (const c of DRY) assert.equal(baseWear(c), COMPOUNDS[c].wear * DESGASTE_2027, c);
  assert.equal(baseWear("I"), COMPOUNDS.I.wear);
  assert.equal(baseWear("W"), COMPOUNDS.W.wear);
  // la ficha de cada compuesto no cambia: la vuelta rápida con goma nueva (la pole) es la de siempre
  assert.deepEqual([COMPOUNDS.S.base, COMPOUNDS.S.opt, COMPOUNDS.S.window, COMPOUNDS.S.slope], [1, 95, 12, 0.068]);
});

test("desgaste de 2027: vidas hasta el precipicio en un circuito medio (C2-C4, abrasividad 1, asfalto a 34 °C)", () => {
  const hidden = { wearMult: { S: 1, M: 1, H: 1, I: 1, W: 1 }, thermalOffset: 0, grainProne: 1 };
  const life = (c: "S" | "M" | "H", trackT: number) => {
    const t = newSet(c);
    let laps = 0;
    while (setWear(t) < COMPOUNDS[c].cliff && laps < 100) {
      for (let i = 0; i < 180; i++) updateSet(t, { trackT, airT: 24, water: 0, eF: 1, eR: 1, push: 1, carWear: 1, abrasiveness: 1, rubber: 1 }, 0.5, 90, hidden);
      laps++;
    }
    return laps;
  };
  try {
    applyNomination(["C2", "C3", "C4"]);
    const [s, m, h] = (["S", "M", "H"] as const).map((c) => life(c, 34));
    // con el desgaste de 2026 eran 21 / 39 / 55: ~28 % menos en los tres hasta el precipicio (en las tandas de carrera,
    // que es lo que se calibró con los datos de 2026, el blando un 18 % y el duro un 10 %: ver DESGASTE_2027)
    assert.ok(s >= 13 && s <= 17, `blando ${s} vueltas`);
    assert.ok(m >= 24 && m <= 32, `medio ${m} vueltas`);
    assert.ok(h >= 35 && h <= 45, `duro ${h} vueltas`);
    // el duro dura más que el medio, pero no tanto como para barrerlo en las tandas largas
    assert.ok(h / s >= 2.2 && h / s <= 3.2 && h > m * 1.2, `duro/blando ${(h / s).toFixed(2)}`);
    // con calor, menos; con frío, más
    assert.ok(life("S", 45) < s && life("S", 25) > s);
  } finally {
    applyNomination(null);
  }
});

test("intermedios: Pirelli lleva el fresco o el cálido; el cálido trabaja más caliente, dura más y con mucha agua agarra menos", () => {
  try {
    applyNomination(["C2", "C3", "C4"]);
    const f = { ...COMPOUNDS.I, si: WET.si, iw: WET.iw, dryWear: waterWear("I", 0.05) };
    assert.equal(compoundTag("I"), "fresco");
    applyNomination(["C2", "C3", "C4"], "calido");
    const c = COMPOUNDS.I;
    assert.equal(compoundTag("I"), "cálido");
    assert.equal(c.name, f.name, "sigue siendo el intermedio («I»): ni la estrategia ni las partidas cambian");
    assert.ok(c.opt >= 94 && c.opt <= 98, `óptima ${c.opt} °C`);
    assert.ok(Math.abs(c.wear / f.wear - 0.7) < 0.03, `desgaste ×${(c.wear / f.wear).toFixed(2)}`);
    // con poca agua, igual; con mucha, menos
    assert.equal(waterGrip("I", 0.2), interpFresco(f.water, 0.2));
    assert.ok(waterGrip("I", 2) < interpFresco(f.water, 2) * 0.99, "con 2 mm agarra menos");
    // se recalienta menos en una pista que se seca
    assert.ok(waterWear("I", 0.05) < f.dryWear, "menos desgaste en pista casi seca");
    // los cruces se recalculan: el de lluvia compensa antes; el paso de slicks a intermedios, casi igual
    assert.ok(WET.iw < f.iw - 0.1 && WET.iw > 0.7, `intermedio → lluvia con ${WET.iw.toFixed(2)} mm (fresco: ${f.iw.toFixed(2)})`);
    assert.ok(Math.abs(WET.si - f.si) < 0.03, `slick → intermedio con ${WET.si.toFixed(3)} mm (fresco: ${f.si.toFixed(3)})`);
    // con calor y poca agua no pierde nada frente al fresco
    applyNomination(["C2", "C3", "C4"]);
    const hotF = steadyGrip("I", 0.2, 45);
    applyNomination(["C2", "C3", "C4"], "calido");
    assert.ok(steadyGrip("I", 0.2, 45) >= hotF, "con calor, al menos igual");
    // y se vuelve al fresco sin arrastrar nada
    applyNomination(["C2", "C3", "C4"], "fresco");
    assert.equal(COMPOUNDS.I.opt, f.opt);
    assert.equal(COMPOUNDS.I.wear, f.wear);
    assert.equal(WET.iw, f.iw);
  } finally {
    applyNomination(null);
  }
});

test("intermedio de cada circuito: el cálido donde la máxima media llega a 28 °C; si no, el fresco (sin campo)", () => {
  const warm: string[] = [];
  for (const d of DEFS) {
    if (d.intermedio !== undefined) assert.equal(d.intermedio, "calido", d.id);
    assert.equal(d.intermedio === "calido", d.clima.maxima >= INTERMEDIO_CALIDO_T, `${d.id}: máxima ${d.clima.maxima} °C`);
    if (d.intermedio) warm.push(d.id);
  }
  assert.deepEqual(warm.sort(), ["bahrein", "hungaroring", "jeddah", "lusail", "miami", "sepang", "singapur"]);
});

function interpFresco(pts: readonly (readonly [number, number])[], x: number) {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return pts[pts.length - 1][1];
}
