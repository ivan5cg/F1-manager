import { test } from "node:test";
import assert from "node:assert/strict";
import { geometriaVegetal } from "../src/paddock/vegetacion3d";
import { densidadPaddock } from "../src/paddock/rendimiento";

for (const especie of ["olivo", "pine", "leaf", "palm"] as const) {
  test("Malla vegetal completa y acotada para móvil · " + especie, () => {
    const geo = geometriaVegetal(especie);
    const n = geo.attributes.position.count;
    for (const atributo of ["position", "normal", "color"]) {
      assert.equal(geo.attributes[atributo].count, n);
      assert.ok(geo.attributes[atributo].array.every(Number.isFinite));
    }
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox.min.y < 0.01);
    assert.ok(geo.boundingBox.max.y > (especie === "olivo" ? 2 : 5));
    assert.ok(n / 3 <= (especie === "olivo" ? 3600 : 1500));
    geo.dispose();
  });
}

test("El giro del móvil mantiene el presupuesto de píxeles y la escala adaptativa", () => {
  for (const [q, tope] of [640000, 900000, 1350000, 1700000].entries()) {
    const d = densidadPaddock(q, 1080, 540, 3, true);
    assert.equal(d, densidadPaddock(q, 540, 1080, 3, true));
    assert.ok(1080 * 540 * d * d <= tope + 1);
    assert.equal(densidadPaddock(q, 1080, 540, 3, true, 0.76), 0.76 * d);
  }
  assert.equal(densidadPaddock(3, 1920, 1080, 3, false), 2);
});
