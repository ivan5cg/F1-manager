// El podio 3D de los resultados: lo que descarga cabe en su presupuesto y trae las piezas que usa podio3d.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const GLB = "public/assets/podio/podio.glb";

describe("Podio 3D", () => {
  it("pesa menos de 1,6 MiB y tiene su licencia", () => {
    const mb = fs.statSync(GLB).size / (1024 * 1024);
    assert.ok(mb <= 1.6, `podio.glb: ${mb.toFixed(2)} MiB`);
    assert.ok(fs.existsSync("public/assets/LICENCIA-PODIO.txt"));
  });

  it("trae las piezas y los materiales que busca la escena, comprimidos", () => {
    const b = fs.readFileSync(GLB), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
    const nodos = new Set(json.nodes.map((n: { name: string }) => n.name));
    for (const n of ["VALLA", "TABLON_1", "TABLON_2", "TABLON_3", "TROFEO_1", "TROFEO_2", "TROFEO_3", "BOTELLA", "GORRA", "DECORADO_muro"]) assert.ok(nodos.has(n), `falta ${n}`);
    const mats = new Set(json.materials.map((m: { name: string }) => m.name));
    for (const m of ["EQUIPO_1", "EQUIPO_2", "EQUIPO_3", "LUZ", "ANTRACITA"]) assert.ok(mats.has(m), `falta el material ${m}`);
    assert.ok(json.extensionsUsed.includes("KHR_draco_mesh_compression"));
    assert.ok(json.images.every((i: { mimeType: string }) => i.mimeType === "image/webp"));
  });
});
