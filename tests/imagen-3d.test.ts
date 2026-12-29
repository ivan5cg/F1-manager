import test from "node:test";
import assert from "node:assert/strict";
import { salidaHDR } from "../src/ui/map3d/shaders";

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
