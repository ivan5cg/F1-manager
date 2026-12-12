import { test } from "node:test";
import assert from "node:assert/strict";
import { crearRuidoNubes, LADO_NUBES as n } from "../src/ui/nubes3d";

test("la densidad de nubes se reutiliza y ocupa como máximo 256 KiB", () => {
  const campo = crearRuidoNubes();
  assert.equal(campo.length, n ** 3);
  assert.ok(campo.byteLength <= 256 * 1024);
  assert.equal(crearRuidoNubes(), campo);
  const media = campo.reduce((a, b) => a + b, 0) / campo.length;
  assert.ok(media > 115 && media < 140);
});

test("repetir el volumen en cada eje conserva transiciones suaves", () => {
  const campo = crearRuidoNubes();
  for (const salto of [1, n, n * n]) {
    let borde = 0, interior = 0;
    for (let i = 0; i < campo.length; i++) {
      if (Math.floor(i / salto) % n === n - 1) {
        borde += Math.abs(campo[i] - campo[i - (n - 1) * salto]);
      } else {
        interior += Math.abs(campo[i] - campo[i + salto]);
      }
    }
    const media = interior / (n * n * (n - 1));
    assert.ok(media > 1 && media < 12);
    assert.ok(borde / (n * n) < media * 1.6, "costura en eje de paso " + salto);
  }
});
