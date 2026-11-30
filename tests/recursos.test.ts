// Piezas 3D de Blender (PLAN-BLENDER.md · CONTRATO-RECURSOS.md): los manifiestos apuntan a archivos que
// existen y cumplen lo básico del contrato. La comprobación completa es scripts/blender/comprueba.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd(); // npm test se lanza desde la raíz del proyecto
const PRESUPUESTO: Record<string, { tris: number; kb: number }> = {
  modulo: { tris: 3000, kb: 60 },
  edificio: { tris: 15000, kb: 250 },
  interior: { tris: 40000, kb: 600 },
  escena: { tris: 40000, kb: 600 },
  mueble: { tris: 1500, kb: 25 },
};
const ANCLA = /^(SIG|(PUERTA|USO|SITIO|CAM)_[a-z0-9_]+|COCHE_\d+)$/;

for (const grupo of ["kit", "paddock"]) {
  test(`manifiesto de piezas «${grupo}»: archivos, presupuestos y anclas`, () => {
    const dir = join(ROOT, "public", "assets", grupo);
    const ruta = join(dir, "manifest.json");
    assert.ok(existsSync(ruta), `falta ${ruta}`);
    const man = JSON.parse(readFileSync(ruta, "utf8"));
    assert.equal(typeof man.piezas, "object");
    for (const [clave, e] of Object.entries<any>(man.piezas)) {
      assert.match(clave, /^[a-z0-9_]+\/[a-z0-9_]+$/, `clave ${clave}`);
      const p = PRESUPUESTO[e.tipo];
      assert.ok(p, `${clave}: tipo ${e.tipo}`);
      const f = join(dir, e.glb);
      assert.ok(existsSync(f), `${clave}: falta ${e.glb}`);
      assert.ok(statSync(f).size / 1024 <= p.kb, `${clave}: pesa más de ${p.kb} KB`);
      assert.ok(e.tris <= p.tris, `${clave}: ${e.tris} triángulos`);
      if (e.lo) assert.ok(existsSync(join(dir, e.lo)), `${clave}: falta ${e.lo}`);
      for (const a of e.anclas) assert.match(a, ANCLA, `${clave}: ancla ${a}`);
      assert.equal(new Set(e.anclas).size, e.anclas.length, `${clave}: anclas repetidas`);
      if (e.tipo === "interior" || e.tipo === "escena") {
        assert.ok(e.nav, `${clave}: le falta el suelo transitable NAV`);
        assert.ok(e.anclas.some((a: string) => a.startsWith("PUERTA_")), `${clave}: le falta una PUERTA_`);
      }
      assert.equal(typeof e.hash, "string");
    }
  });
}

test("cada PUERTA_ del paddock lleva a una pieza que existe o al exterior", () => {
  const man = JSON.parse(readFileSync(join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"));
  const destinos = new Set(Object.keys(man.piezas).map((k) => k.split("/")[1]));
  for (const [clave, e] of Object.entries<any>(man.piezas)) {
    for (const a of e.anclas.filter((x: string) => x.startsWith("PUERTA_"))) {
      const d = a.slice("PUERTA_".length);
      assert.ok(d === "paddock" || d === "salida" || destinos.has(d), `${clave}: ${a} no lleva a ninguna pieza`);
    }
  }
});
