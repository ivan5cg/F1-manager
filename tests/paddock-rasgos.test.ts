// Rasgos propios de las caras v2 (rasgosV2.ts): proporciones de la foto, color de ojos y caras a medida.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { alturasPropias, caraAMedida, cejasDeApoyo, irisDe } from "../src/paddock/rasgosV2";
import { HITOS_MPFB2 as H, listarRostrosV2 } from "../src/paddock/rostroMPFB2";
import { retratoDe } from "../src/paddock/retratos";

const comun = { nariz: H.nariz - H.ojos, labios: H.labios - H.ojos, menton: H.menton - H.ojos, dxIris: H.dxIris };
const caras = JSON.parse(fs.readFileSync("public/assets/paddock/personajes/v2/caras.json", "utf8"));

describe("Rasgos de las caras v2", () => {
  it("cada cara con foto tiene sus proporciones, en orden y sin deformarse", () => {
    const largos = new Set<string>();
    for (const { ficha } of listarRostrosV2()) {
      const a = alturasPropias(ficha, comun);
      assert.ok(a.nariz < a.labios - 0.01 && a.labios < a.menton - 0.02, `${ficha.nombre}: ${JSON.stringify(a)}`);
      for (const k of ["nariz", "labios", "menton"] as const) assert.ok(a[k] / comun[k] >= 0.79 && a[k] / comun[k] <= 1.13, `${ficha.nombre} ${k}`);
      assert.ok(retratoDe(ficha.rol, ficha.nombre), `${ficha.nombre} sin ficha de rasgos`);
      largos.add(a.menton.toFixed(3));
    }
    assert.ok(largos.size > 8, "las cabezas no son todas iguales");
  });

  it("Rafael Câmara tiene su cara, hecha con piezas que existen", () => {
    const c = caraAMedida("Rafael Câmara")!;
    assert.ok(caras.pieles[c.piel]);
    assert.ok(caras.formas.includes(c.forma));
    assert.equal(caraAMedida("Otro Piloto"), undefined);
  });

  it("las cejas de apoyo son de pilotos con foto y los ojos, fijos por persona", () => {
    const conFoto = listarRostrosV2().filter((r) => r.ficha.rol === "piloto").map((r) => r.ficha.nombre);
    assert.equal(conFoto.filter((n) => cejasDeApoyo(n)).length, 3);
    assert.equal(irisDe("h_claro_1", 9), irisDe("h_claro_1", 9));
    assert.ok(new Set(Array.from({ length: 40 }, (_, i) => irisDe("h_claro_1", i))).size > 3);
  });
});
