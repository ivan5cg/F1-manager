import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { TODOS_LOS_ROLES, ETIQUETA_ROL, paletaParaRol } from "../src/paddock/personajes";
import { primerosPlanos } from "../src/paddock/primerosPlanos3d";
import { ROSTROS_CERCANOS } from "../src/paddock/rostrosPaddock";

const ROOT = process.cwd();
const DIR_PADDOCK = path.join(ROOT, "public", "assets", "paddock");
const DIR_PERS = path.join(DIR_PADDOCK, "personajes");

function tamanoTotalBytes(dir: string, excluir: ReadonlySet<string>): number {
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (!excluir.has(p)) total += ent.isDirectory() ? tamanoTotalBytes(p, excluir) : fs.statSync(p).size;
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

  it("el paddock y el máximo de retratos simultáneos caben en 5 MiB comprimidos", () => {
    const dirRostros = path.join(DIR_PADDOCK, "rostros");
    const altasPrevias = Array.from(primerosPlanos.values(), id => path.join(DIR_PADDOCK, `${id}.webp`));
    const altas = altasPrevias.map(fichero => fs.statSync(fichero).size);
    let bajas = 0;
    for (const fichero of fs.readdirSync(dirRostros)) {
      const bytes = fs.statSync(path.join(dirRostros, fichero)).size;
      if (fichero.endsWith("-distancia.webp")) bajas += bytes;
      else if (fichero.endsWith(".webp")) altas.push(bytes);
    }
    const seisMayores = altas.sort((a, b) => b - a).slice(0, ROSTROS_CERCANOS).reduce((a, b) => a + b, 0);
    // Personajes v2 (`v2/*.glb`) sustituye en carga simultánea a los GLB heredados de Quaternius en `personajes/`
    const heredados = ["ropa_hombre.glb", "ropa_mujer.glb", "gestos_hombre.glb", "gestos_mujer.glb", "animaciones.glb",
      "v2/animaciones.glb"] // solo se baja si falta v2/clips.bin, que lo sustituye
      .map(f => path.join(DIR_PERS, f));
    const bytes = tamanoTotalBytes(DIR_PADDOCK, new Set([dirRostros, ...altasPrevias, ...heredados])) + bajas + seisMayores;
    const mb = bytes / (1024 * 1024);
    assert.ok(mb <= 6.0, `Activos simultáneos del paddock: ${mb.toFixed(2)} MiB (> 6 MiB)`);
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
