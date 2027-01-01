import test from "node:test";
import assert from "node:assert/strict";
import { deLenteTv, escalaLente, salidaHDR } from "../src/ui/map3d/shaders";

test("la versión de Three instalada admite el ajuste HDR antes de la conversión sRGB", () => {
  const salida = salidaHDR();
  try {
    const programa = salida.material.fragmentShader;
    const ajuste = programa.indexOf("NeutralToneMapping(hdr * escala)");
    assert.ok(ajuste > programa.indexOf("#elif defined( NEUTRAL_TONE_MAPPING )") && ajuste >= 0);
    assert.ok(programa.indexOf("sRGBTransferOETF(") > ajuste);
  } finally {
    salida.dispose();
  }
});

test("los rótulos caen sobre su coche con la lente de la imagen de TV", () => {
  for (const asp of [16 / 9, 412 / 800]) for (const [x, y] of [[0, 0], [0.3, -0.2], [-0.8, 0.5], [1, 1]]) {
    const v = { x, y };
    deLenteTv(v, asp);
    const k = escalaLente(v.x, v.y, asp);
    assert.ok(Math.hypot(v.x * k - x, v.y * k - y) < 1e-4, `${asp}: ${x}, ${y}`);
  }
});
