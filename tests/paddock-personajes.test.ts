import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { TODOS_LOS_ROLES, ETIQUETA_ROL, paletaParaRol } from "../src/paddock/personajes";

const ROOT = process.cwd();
const DIR_PADDOCK = path.join(ROOT, "public", "assets", "paddock");
const DIR_PERS = path.join(DIR_PADDOCK, "personajes");

function tamanoTotalBytes(dir: string): number {
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    total += ent.isDirectory() ? tamanoTotalBytes(p) : fs.statSync(p).size;
  }
  return total;
}

describe("Bloque 2 · Personajes y animaciones CC0 del paddock", () => {
  it("existe la licencia CC0 de Quaternius en public/assets/", () => {
    const lic = path.join(ROOT, "public", "assets", "LICENCIA-QUATERNIUS-CC0.txt");
    assert.ok(fs.existsSync(lic), "Falta public/assets/LICENCIA-QUATERNIUS-CC0.txt");
    const txt = fs.readFileSync(lic, "utf8");
    assert.match(txt, /CC0 1\.0/);
    assert.match(txt, /Quaternius/);
  });

  it("manifest.json y los 4 .glb de personajes existen con hashes válidos y 1 solo primitivo por cuerpo", () => {
    const manPath = path.join(DIR_PERS, "manifest.json");
    assert.ok(fs.existsSync(manPath), "Falta manifest.json de personajes");
    const man = JSON.parse(fs.readFileSync(manPath, "utf8"));

    const entradas = [
      man.cuerpos.hombre,
      man.cuerpos.mujer,
      man.pelos,
      man.animaciones,
    ];
    for (const e of entradas) {
      const fpath = path.join(DIR_PERS, e.glb);
      assert.ok(fs.existsSync(fpath), `Falta ${e.glb}`);
      const buf = fs.readFileSync(fpath);
      assert.equal(buf.subarray(0, 4).toString("ascii"), "glTF", `${e.glb} no es un GLB válido`);
      const sha = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);
      assert.equal(e.hash, sha, `Hash desactualizado en ${e.glb}`);
    }

    // Cada cuerpo es un único SkinnedMesh (1 primitivo = 1 draw call) con 23 huesos canónicos
    assert.equal(man.cuerpos.hombre.primitivos, 1);
    assert.equal(man.cuerpos.mujer.primitivos, 1);
    assert.equal(man.cuerpos.hombre.huesos, 23);
    assert.equal(man.cuerpos.mujer.huesos, 23);
    assert.equal(man.cuerpos.hombre.zonas.length, 8);

    // Al menos 12 animaciones compartidas incluyendo las esenciales del paddock
    const clips = Object.keys(man.animaciones.clips);
    assert.ok(clips.length >= 12, `Se esperaban >= 12 clips, hay ${clips.length}`);
    for (const req of ["parado", "andar", "hablar", "sentado", "mecanico", "celebrar"]) {
      assert.ok(clips.includes(req), `Falta el clip esencial '${req}'`);
    }
  });

  it("el presupuesto total de public/assets/paddock/ no supera los 5 MB", () => {
    const bytes = tamanoTotalBytes(DIR_PADDOCK);
    const mb = bytes / (1024 * 1024);
    assert.ok(mb <= 5.0, `public/assets/paddock/ pesa ${mb.toFixed(2)} MB (> 5 MB)`);
  });

  it("todos los 9 roles tienen etiqueta en español y paleta UV válida de 8 colores", () => {
    assert.equal(TODOS_LOS_ROLES.length, 9);
    const hexRe = /^#[0-9a-f]{6}$/i;
    for (const rol of TODOS_LOS_ROLES) {
      assert.ok(ETIQUETA_ROL[rol]?.length > 0, `Falta etiqueta para ${rol}`);
      const p = paletaParaRol({ color: "#e3261c", color2: "#ffffff", rol });
      for (const [k, v] of Object.entries(p)) {
        assert.match(v, hexRe, `Color inválido en ${rol}.${k}: ${v}`);
      }
    }
    // Piloto lleva mono completo del color del equipo (manga larga y pantalón = color del equipo)
    const piloto = paletaParaRol({ color: "#00d7b6", color2: "#16181c", rol: "piloto" });
    assert.equal(piloto.equipo, "#00d7b6");
    assert.equal(piloto.mangaBaja, "#00d7b6");
    assert.equal(piloto.pantalon, "#00d7b6");

    // Ingeniero lleva polo de manga corta (mangaBaja = piel)
    const ing = paletaParaRol({ color: "#00d7b6", color2: "#16181c", piel: "#e3b28b", rol: "ingeniero" });
    assert.equal(ing.mangaBaja, "#e3b28b");
  });
});
