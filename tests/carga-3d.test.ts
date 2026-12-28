import { test } from "node:test";
import assert from "node:assert/strict";
import { completar, porTandas } from "../src/ui/map3d/tandas";
import { esperaShaders } from "../src/ui/precompila";

test("el montaje por tandas conserva el orden y el resultado del editor", async () => {
  function* montar() {
    const capas = ["pista"];
    yield;
    capas.push("gradas");
    yield;
    return capas;
  }
  assert.deepEqual(await porTandas(montar(), () => false), completar(montar()));
});

test("cerrar la sesión entre tandas interrumpe el montaje y libera el contexto", async () => {
  let cerrado = false, liberado = false;
  function* montar() {
    try {
      queueMicrotask(() => { cerrado = true; });
      while (!cerrado) yield;
      assert.fail("se reanudó una sesión cerrada");
    } finally {
      liberado = true;
    }
  }
  assert.equal(await porTandas(montar(), () => cerrado), null);
  assert.ok(liberado);
});

test("no se espera un programa retirado al sustituir una malla provisional", async () => {
  let lecturas = 0;
  const retirado = { isReady() { assert.fail("programa ya retirado"); } };
  const actual = {
    isReady: () => true,
    getUniforms() { lecturas++; renderer.info.programs.pop(); },
  };
  const renderer = { info: { programs: [actual, retirado] } };
  assert.ok(await esperaShaders(renderer, () => {}, () => true));
  assert.equal(lecturas, 1);
});
