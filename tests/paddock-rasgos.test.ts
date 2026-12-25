// Rasgos propios de las caras v2 (rasgosV2.ts): proporciones de la foto, color de ojos y caras a medida.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { alturasPropias, caraAMedida, irisDe } from "../src/paddock/rasgosV2";
import { HITOS_MPFB2 as H, listarRostrosV2 } from "../src/paddock/rostroMPFB2";
import { aspectoDe, tieneAspecto } from "../src/paddock/aspectosV2";
import { corteDe, generaPelo, mideCabeza } from "../src/paddock/peloV2";
// @ts-ignore (three no trae tipos)
import * as THREE from "three";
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

  it("los ojos de quien no tiene foto son fijos por persona", () => {
    assert.equal(irisDe("h_claro_1", 9), irisDe("h_claro_1", 9));
    assert.ok(new Set(Array.from({ length: 40 }, (_, i) => irisDe("h_claro_1", i))).size > 3);
  });

  it("todas las caras con foto tienen su corte, y nadie se queda sin cejas", () => {
    for (const { ficha } of listarRostrosV2()) {
      assert.ok(tieneAspecto(ficha.nombre), `${ficha.nombre} sin aspecto`);
      const { corte } = aspectoDe(ficha, H.dxIris);
      assert.ok(corte.linea >= 0.055 && corte.linea <= 0.085, `${ficha.nombre}: línea del pelo a ${corte.linea}`);
    }
    // sus fotos casi no las enseñan
    for (const n of ["Fred Vasseur", "Adrian Newey", "Alan Permane"]) assert.ok(aspectoDe(listarRostrosV2().find((r) => r.ficha.nombre === n)!.ficha, H.dxIris).cuerpoCejas >= 0.5, n);
  });

  it("el pelo nace en su línea, es ligero de lejos y siempre igual", () => {
    const craneo = new THREE.SphereGeometry(0.105, 40, 40);
    const cab = mideCabeza(craneo, 0.116, 1);
    for (const estilo of ["corto", "lado", "atras", "tupe", "raya", "rizos", "melena", "trenzas", "recogido", "corona"] as const) {
      const corte = corteDe(estilo), cerca = generaPelo(corte, cab, true, 3)!, lejos = generaPelo(corte, cab, false, 3)!;
      const tri = (g: any) => g.index.count / 3;
      assert.ok(tri(cerca) < 16000 && tri(lejos) < 1700, `${estilo}: ${tri(cerca)} y ${tri(lejos)} triángulos`);
      assert.deepEqual(generaPelo(corte, cab, false, 3)!.attributes.position.array, lejos.attributes.position.array);
      for (const v of cerca.attributes.position.array) assert.ok(Math.abs(v) < 0.3, `${estilo}: mechón suelto`);
    }
    assert.equal(generaPelo(corteDe("rapado"), cab, true, 3), null);
  });
});
