// Caras sin foto de los personajes v2 (scripts/blender/caras.py): los datos cuadran y cada semilla tiene su cara.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { eligeCara, eligePeinado, leeFormas, matizPiel } from "../src/paddock/carasV2";
import { listarRostrosV2, peinadoDeFicha } from "../src/paddock/rostroMPFB2";

const DIR = "public/assets/paddock/personajes/v2/";
const indice = JSON.parse(fs.readFileSync(`${DIR}caras.json`, "utf8"));

describe("Caras de los personajes v2", () => {
  it("cada piel tiene su textura y el binario de formas, el tamaño que dice el índice", () => {
    for (const p of Object.keys(indice.pieles)) assert.ok(fs.existsSync(`${DIR}pieles/${p}.webp`), p);
    const b = fs.readFileSync(`${DIR}formas.bin`), f = leeFormas(indice, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    for (const g of ["hombre", "mujer"] as const) {
      const { puntos, escalas } = indice.cabezas[g];
      assert.equal(f[g].puntos.length, puntos * 3);
      assert.equal(f[g].difs.length, indice.formas.length);
      assert.equal(escalas.length, indice.formas.length);
      assert.ok(Math.max(...escalas) < 0.02, "ninguna forma mueve la cara más de 2 cm");
    }
  });

  it("la misma semilla da siempre la misma cara y entre muchas hay variedad", () => {
    const o = { genero: "hombre" as const, piel: "#e3b28b", semilla: 17 };
    assert.deepEqual(eligeCara(indice, o), eligeCara(indice, o));
    const distintas = new Set(Array.from({ length: 40 }, (_, semilla) => { const c = eligeCara(indice, { ...o, semilla }); return `${c.piel}|${c.forma}`; }));
    assert.ok(distintas.size > 20, `${distintas.size} caras en 40 personas`);
  });

  it("respeta el tono de piel, el género y la barba de la ficha", () => {
    for (let semilla = 0; semilla < 30; semilla++) {
      assert.match(eligeCara(indice, { genero: "hombre", piel: "#6b4430", semilla }).piel, /^h_oscuro/);
      assert.match(eligeCara(indice, { genero: "mujer", piel: "#f2c9a5", semilla }).piel, /^m_/);
      const barba = eligeCara(indice, { genero: "hombre", piel: "#f2c9a5", barba: true, semilla }).piel;
      assert.match(barba, /^h_(barba|asia)/);
    }
  });

  it("las pieles oscuras no se apagan", () => {
    assert.ok(matizPiel("#4a3023").r > 0.95);
    assert.ok(matizPiel("#dba07d").r < 0.85);
  });

  it("cada peinado que se puede elegir está en pelo.glb, con su versión ligera", () => {
    const b = fs.readFileSync(`${DIR}pelo.glb`), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
    const nodos = new Set(json.nodes.map((n: { name: string }) => n.name));
    const pedidos = new Set<string>(listarRostrosV2().map((r) => peinadoDeFicha(r.ficha)));
    for (let i = 0; i < 80; i++) for (const p of [eligePeinado("hombre", "h_claro_1", i, false), eligePeinado("hombre", "h_oscuro_1", i, false), eligePeinado("mujer", "m_claro_1", i, true)]) if (p) pedidos.add(p);
    assert.ok(pedidos.size >= 8, [...pedidos].join(", "));
    for (const p of pedidos) if (p.startsWith("Pelo_")) for (const n of [p, `${p}_lo`]) assert.ok(nodos.has(n), n);
    assert.ok(fs.existsSync(`${DIR}cuero.webp`));
  });
});
