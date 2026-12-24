import test from "node:test";
import assert from "node:assert/strict";
import { creaContacto } from "../src/ui/map3d/contacto";

test("La oclusión del terreno ocupa 256 KiB y las marcas no se suman", () => {
  const { datos: data, lado: width, marca, escalaUV } = creaContacto(409.6);

  assert.equal(data.byteLength, 256 * 1024);
  assert.equal(escalaUV, 1 / width);
  const centro = 256 * width + 256;
  marca(0.5, 0.5, 0, 0, 0, 8, 0.6);
  assert.equal(data[centro], 153);
  assert.ok(data[centro + 4] > 0 && data[centro + 4] < 153);
  assert.equal(data[centro + 8], 0);
  marca(0.5, 0.5, 0, 0, 0, 8, 0.4);
  assert.equal(data[centro], 153);
});

test("La planta gira con el edificio y no se prolonga fuera de los límites", () => {
  const { datos: data, lado: width, marca } = creaContacto(409.6);

  marca(0.5, 0.5, 40, 4, Math.PI / 2, 3, 0.5);
  const centro = 256 * width + 256;
  assert.equal(data[centro + 15], 0);
  assert.equal(data[centro + 15 * width], 128);
  marca(-256, -256, 20, 20, 0, 5, 0.5);
  assert.equal(data[width + 1], 128);
  assert.equal(data[width], 0);
  assert.equal(data[1], 0);
});
