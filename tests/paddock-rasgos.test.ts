// Rasgos propios de las caras v2 (rasgosV2.ts): proporciones de la foto, ojos y pelo.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { alturasPropias, irisDe, medidasDe, moldeaCabeza } from "../src/paddock/rasgosV2";
import { ajustarPrenda, constitucionDe } from "../src/paddock/constitucionV2";
import { HITOS_MPFB2 as H, listarRostrosV2 } from "../src/paddock/rostroMPFB2";
import { aspectoDe, tieneAspecto } from "../src/paddock/aspectosV2";
import { corteDe, generaPelo, mideCabeza } from "../src/paddock/peloV2";
// @ts-ignore (three no trae tipos)
import * as THREE from "three";
import { retratoDe } from "../src/paddock/retratos";

const comun = { nariz: H.nariz - H.ojos, labios: H.labios - H.ojos, menton: H.menton - H.ojos, dxIris: H.dxIris };

describe("Rasgos de las caras v2", () => {
  it("encaja las medidas de los dos iris y del perfil en cada retrato sin mover la base del cuello", () => {
    const perfiles = new Set<string>();
    for (const { ficha } of listarRostrosV2()) {
      const m = medidasDe(ficha, H.dxIris);
      assert.ok(m, ficha.nombre);
      assert.ok(Math.abs(m.inclinacion) < 0.1);
      assert.ok(m.apertura > 0.003 && m.apertura < 0.014);
      assert.ok(m.pomulos > m.quijada && m.quijada > m.barbilla);
      assert.ok(m.aNariz < m.aBoca);
      const a = alturasPropias(m.ficha, comun);
      assert.ok(a.nariz + 0.01 < a.labios && a.labios + 0.02 < a.menton);
      const p = new THREE.Float32BufferAttribute([0, 0.04, -0.05, 0.083, -0.015, 0.048, 0, -0.04, 0.175, 0.05, -0.2, 0.03], 3);
      const base = p.array.slice(-3);
      moldeaCabeza(p, ficha, retratoDe(ficha.rol, ficha.nombre)!, comun, 0, 1, aspectoDe(ficha, H.dxIris).parpado);
      assert.ok(p.array.every(Number.isFinite));
      assert.deepEqual(p.array.slice(-3), base);
      perfiles.add(p.array.slice(0, 9).join(","));
    }
    assert.equal(perfiles.size, listarRostrosV2().length);
  });

  it("ajusta las prendas de todos los protagonistas conservando puños, tobillos y cuello", () => {
    const nombres = listarRostrosV2().map(r => r.ficha.nombre);
    for (const nombre of nombres) {
      const c = constitucionDe(nombre);
      assert.ok(c, nombre);
      assert.equal(c, constitucionDe(" " + nombre.toUpperCase()));
      for (const punto of [[0.51, 1.10, 0.22], [0.20, 0.11, 0.04], [0.065, 1.56, 0.03]] as const) {
        assert.deepEqual(ajustarPrenda(punto[0], punto[1], punto[2], c), punto);
      }
      for (let y = 0.2; y <= 1.55; y += 0.025) {
        const [x, h, z] = ajustarPrenda(0.16, y, 0.13, c);
        assert.deepEqual(ajustarPrenda(-0.16, y, 0.13, c), [-x, h, z]);
        assert.ok(Math.abs(x - 0.16) < 0.04 && Math.abs(z - 0.13) < 0.05);
      }
    }
    assert.equal(constitucionDe("Figurante"), undefined);
    const cintura = (nombre: string) => ajustarPrenda(0.15, 1.08, 0.14, constitucionDe(nombre)!)[0];
    assert.ok(cintura("Fred Vasseur") > cintura("George Russell") + 0.03);
  });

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

  it("conserva los ocho peinados propios en ambos niveles de detalle dentro del presupuesto", () => {
    const cab = mideCabeza(new THREE.SphereGeometry(0.105, 40, 40), 0.116, 1);
    const nombres = ["James Vowles", "Pedro de la Rosa", "Marc Gené", "Oscar Piastri", "Rafael Câmara", "Gabriel Bortoleto", "Kimi Antonelli", "Sergio Pérez"];
    const fichas = listarRostrosV2().map(r => r.ficha);
    for (const cerca of [true, false]) {
      const peinados = new Set<string>();
      for (const nombre of nombres) {
        const ficha = fichas.find(f => f.nombre === nombre);
        assert.ok(ficha, nombre);
        const { corte, parpado } = aspectoDe(ficha, H.dxIris);
        assert.ok(parpado && parpado < 0.5, nombre);
        const g = generaPelo(corte, cab, cerca, 3)!;
        const p = g.attributes.position.array;
        assert.ok(g.index.count / 3 < (cerca ? 16000 : 1700), nombre);
        assert.ok(p.every((v: number) => Math.abs(v) < 0.3), nombre);
        assert.equal(g.attributes.normal.count, g.attributes.position.count, nombre);
        assert.ok(g.attributes.normal.array.every(Number.isFinite), nombre);
        assert.deepEqual(p, generaPelo(corte, cab, cerca, 3)!.attributes.position.array);
        peinados.add(p.slice(-30).join(","));
      }
      assert.equal(peinados.size, nombres.length);
    }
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
