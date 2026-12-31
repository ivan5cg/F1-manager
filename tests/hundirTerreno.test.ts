import test from "node:test";
import assert from "node:assert/strict";
import { hundirTerreno } from "../src/ui/map3d/hundirTerreno";

// Rejilla de 2×2 celdas de 10 m, de -10 a 10, a 5 m de altura
const G = 2, celda = (v: number) => (v + 10) / 10;
const rejilla = () => {
  const tp = new Float32Array(27), alturas = new Float32Array(9).fill(5);
  for (let a = 0; a <= G; a++) for (let b = 0; b <= G; b++) tp.set([a * 10 - 10, 5, b * 10 - 10], (a * 3 + b) * 3);
  return { tp, alturas };
};
const bajados = (tp: Float32Array) => [...Array(9).keys()].filter((v) => tp[v * 3 + 1] < 5);
const cero = { x: 0, y: 0, z: 0 };

test("hunde solo el triángulo que taparía la superficie", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, celda, [-8, 2, -8], cero);
  assert.deepEqual(bajados(tp), [0, 1, 3]);
  assert.ok(Math.abs(tp[1] - 1.9) < 1e-5);
  assert.equal(alturas[0], tp[1]);
});

test("en la otra mitad de la celda hunde el otro triángulo, contando la posición de la malla", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, celda, [-12, 0, -12], { x: 10, y: 2, z: 10 });
  assert.deepEqual(bajados(tp), [1, 3, 4]);
});

test("no toca nada si la superficie queda por encima o fuera de la rejilla", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, celda, [-8, 7, -8, 40, 0, 0], cero);
  assert.deepEqual(bajados(tp), []);
});
