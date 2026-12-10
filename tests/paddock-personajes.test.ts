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

  it("ropa.json y los 2 .glb de ropa existen con hashes válidos, esqueleto de 62 huesos y los clips esenciales", () => {
    // P6 de PLAN-PERSONAJES.md: personajes vestidos de los paquetes modulares (antes: manifest.json y 4 .glb)
    const ropaPath = path.join(DIR_PERS, "ropa.json");
    assert.ok(fs.existsSync(ropaPath), "Falta ropa.json de personajes");
    const ropa = JSON.parse(fs.readFileSync(ropaPath, "utf8"));

    for (const sexo of ["hombre", "mujer"]) {
      const e = ropa[sexo];
      const fpath = path.join(DIR_PERS, e.glb);
      assert.ok(fs.existsSync(fpath), `Falta ${e.glb}`);
      const buf = fs.readFileSync(fpath);
      assert.equal(buf.subarray(0, 4).toString("ascii"), "glTF", `${e.glb} no es un GLB válido`);
      const sha = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);
      assert.equal(e.hash, sha, `Hash desactualizado en ${e.glb}`);
      assert.equal(e.huesos, 62, `${sexo}: esqueleto de ${e.huesos} huesos`);
      for (const parte of ["Head", "Body", "Legs", "Feet"])
        assert.ok(e.piezas.some((p: { parte: string }) => p.parte === parte), `${sexo}: no hay piezas ${parte}`);
      for (const req of ["parado", "andar", "hablar", "sentado", "mecanico", "celebrar"]) {
        assert.ok(e.clips.includes(req), `${sexo}: falta el clip esencial '${req}'`);
      }
    }
    // animaciones.glb se conserva como fuente de los clips (scripts/prepara_personajes_modulares.py)
    assert.ok(fs.existsSync(path.join(DIR_PERS, "animaciones.glb")), "Falta animaciones.glb");
  });

  it("el presupuesto total de public/assets/paddock/ no supera los 5 MB", () => {
    const bytes = tamanoTotalBytes(DIR_PADDOCK);
    const mb = bytes / (1024 * 1024);
    assert.ok(mb <= 5.0, `public/assets/paddock/ pesa ${mb.toFixed(2)} MB (> 5 MB)`);
  });

  it("todos los 10 roles tienen etiqueta en español y paleta UV válida de 8 colores", () => {
    assert.equal(TODOS_LOS_ROLES.length, 10);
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
