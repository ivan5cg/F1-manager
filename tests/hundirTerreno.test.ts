import test from "node:test";
import assert from "node:assert/strict";
import { hundirTerreno } from "../src/ui/map3d/hundirTerreno";

// Rejilla de 2×2 celdas de 10 m, de -10 a 10, a 5 m de altura
const G = 2;
const rejilla = () => {
  const tp = new Float32Array(27), alturas = new Float32Array(9).fill(5);
  for (let a = 0; a <= G; a++) for (let b = 0; b <= G; b++) tp.set([a * 10 - 10, 5, b * 10 - 10], (a * 3 + b) * 3);
  return { tp, alturas };
};
const bajados = (tp: Float32Array) => [...Array(9).keys()].filter((v) => tp[v * 3 + 1] < 5);
const malla = (puntos: number[], position = { x: 0, y: 0, z: 0 }) => ({ geometry: { attributes: { position: { array: puntos } } }, position });

test("hunde solo el triángulo que taparía la superficie", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, [malla([-8, 2, -8])]);
  assert.deepEqual(bajados(tp), [0, 1, 3]);
  assert.ok(Math.abs(tp[1] - 1.9) < 1e-5);
  assert.equal(alturas[0], tp[1]);
});

test("en la otra mitad de la celda hunde el otro triángulo, contando la posición de la malla", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, [malla([-12, 0, -12], { x: 10, y: 2, z: 10 })]);
  assert.deepEqual(bajados(tp), [1, 3, 4]);
});

test("no toca nada si la superficie queda por encima o fuera de la rejilla", () => {
  const { tp, alturas } = rejilla();
  hundirTerreno(tp, alturas, G, [malla([-8, 7, -8, 40, 0, 0])]);
  assert.deepEqual(bajados(tp), []);
});

test("con celdas de anchos muy distintos encuentra la que toca, también pegada a una línea", () => {
  const G = 8, N = G + 1, linea = (i: number) => Math.sign(i - 4) * Math.pow(Math.abs(i - 4) / 4, 1.65) * 100;
  for (let c = 0; c < G; c++) for (const x of [linea(c) + 0.001, (linea(c) + linea(c + 1)) / 2, linea(c + 1) - 0.001]) {
    const tp = new Float32Array(N * N * 3), alturas = new Float32Array(N * N).fill(5);
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) tp.set([linea(a), 5, linea(b)], (a * N + b) * 3);
    // pegado a la primera línea en z: siempre cae en el primer triángulo de su celda
    hundirTerreno(tp, alturas, G, [malla([x, 2, linea(0) + 0.00005])]);
    const esperado = [c * N, c * N + 1, (c + 1) * N];
    assert.deepEqual([...Array(N * N).keys()].filter((v) => tp[v * 3 + 1] < 5).sort((a, b) => a - b), esperado.sort((a, b) => a - b), `x = ${x}`);
  }
});
