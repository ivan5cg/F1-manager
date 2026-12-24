import test from "node:test";
import assert from "node:assert/strict";
import { ejesBarrio } from "../src/ui/map3d/barrio";

test("Sin edificios el pavimento usa los ejes locales", () => {
  assert.deepEqual(ejesBarrio([]), [1, 0, 0, 0]);
});

test("Fachadas perpendiculares comparten orientación sin mover los edificios", () => {
  const giro = 0.38;
  const casas = [[12, 0, -30, 20, 6, 8, giro], [-17, 0, 38, 15, 5, 5, giro + Math.PI / 2]];
  const copia = structuredClone(casas);
  const [c, s, x, z] = ejesBarrio(casas);
  assert.ok(Math.abs(c - Math.cos(giro)) < 1e-8 && Math.abs(s - Math.sin(giro)) < 1e-8);
  assert.deepEqual(casas, copia);
  assert.deepEqual(ejesBarrio(casas), [c, s, x, z]);
});

test("Los ejes buscan huecos entre huellas, también con coordenadas negativas", () => {
  const [,, x, z] = ejesBarrio([[-64, 0, -88, 12, 4, 20, 0]]);
  assert.ok(x >= 12 && x <= 52);
  assert.ok(z >= 16 && z <= 72);
});
