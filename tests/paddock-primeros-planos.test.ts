import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Three.js se instala sin declaraciones de tipos.
import * as T from "three";
import { cabezaPiloto, animarRetrato, materialRetrato, primerosPlanos } from "../src/paddock/primerosPlanos3d";

for (const [nombre, id] of primerosPlanos) test(nombre + " conserva la expresión y una sola malla al cambiar de distancia", () => {
  const mapa = new T.Texture();
  const material = materialRetrato(mapa);
  const cerca = cabezaPiloto(id), lejos = cabezaPiloto(id, false);
  const malla = new T.Mesh(cerca, material);
  for (const g of [cerca, lejos]) {
    malla.geometry = g;
    assert.equal(g.groups.length, 0);
    for (const a of [...Object.values(g.attributes), ...g.morphAttributes.position]) {
      assert.equal(a.count, g.attributes.position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    assert.ok(g.index.array.every((i: number) => i < g.attributes.position.count));
    assert.ok(g.attributes.uv.array.every((v: number) => v >= 0 && v <= 1));
    animarRetrato(malla, 2.73, true);
    assert.equal(malla.morphTargetInfluences[0], 1);
    assert.ok(malla.morphTargetInfluences[1] > .3);
    animarRetrato(malla, 0, false);
    assert.equal(malla.morphTargetInfluences[0], 0);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.y < .24 && g.boundingBox.min.y < -.09);
  }
  assert.ok(lejos.index.count < cerca.index.count / 5);
  assert.ok(lejos.index.count / 3 <= 3000);
  assert.ok(cerca.index.count / 3 <= 20000);
});
