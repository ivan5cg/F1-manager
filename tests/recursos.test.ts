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

// Las piezas buenas que sustituyen a las provisionales mantienen la clave, las medidas y las anclas del bloque 0, para
// que el paddock cambie de aspecto sin tocar su código (CONTRATO-RECURSOS.md).
const DEL_BLOQUE_0: Record<string, { tam: number[]; anclas: string[] }> = {
  "exterior/garaje_modulo": { tam: [10, 6.1, 20.05], anclas: ["COCHE_1", "COCHE_2", "PUERTA_garaje", "SIG"] },
  "exterior/garaje_extremo_izq": { tam: [4, 6.6, 20.1], anclas: ["SIG"] },
  "exterior/garaje_extremo_der": { tam: [4, 6.6, 20.1], anclas: [] },
  "exterior/camion_equipo": { tam: [16.4, 4, 3.38], anclas: ["PUERTA_oficina_tecnica"] },
};
test("las piezas buenas del paddock mantienen las medidas y las anclas de las provisionales", () => {
  const man = JSON.parse(readFileSync(join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"));
  for (const [clave, ref] of Object.entries(DEL_BLOQUE_0)) {
    const e = man.piezas[clave];
    assert.ok(e, `falta ${clave}`);
    e.tam.forEach((v: number, k: number) => assert.ok(Math.abs(v - ref.tam[k]) <= 0.02, `${clave}: tam ${e.tam} (era ${ref.tam})`));
    assert.deepEqual(e.anclas, ref.anclas, `${clave}: anclas`);
  }
});

// Muebles (P2), interiores (P3), exterior (P1) y escenas (P4): las piezas buenas mantienen las medidas, las anclas (nombre, posición y
// giro) y el NAV de las provisionales del bloque 0, guardados en scripts/blender/referencia_bloque0.json. Las del exterior
// mantienen además la caja, que data/paddock.json copia para apartar su huella de la navegación.
function leeGlb(ruta: string): any {
  const b = readFileSync(ruta);
  const n = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + n).toString("utf8"));
}
/** Anclas de un .glb: nombre → [x, y, z, giro en grados alrededor de y del eje +Z del ancla]. */
function anclasGlb(j: any): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const nd of j.nodes ?? []) {
    if (!ANCLA.test(nd.name ?? "")) continue;
    const [x, y, z, w] = nd.rotation ?? [0, 0, 0, 1];
    const grados = (Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI;
    const giro = (Math.round(grados) + 360) % 360;
    out[nd.name] = [...(nd.translation ?? [0, 0, 0]), giro];
  }
  return out;
}
function navGlb(j: any): { caja: number[][]; tris: number } | null {
  const nd = (j.nodes ?? []).find((n: any) => n.name === "NAV");
  if (!nd) return null;
  const pr = j.meshes[nd.mesh].primitives[0];
  const pa = j.accessors[pr.attributes.POSITION];
  return { caja: [pa.min, pa.max], tris: j.accessors[pr.indices].count / 3 };
}
const cerca = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;

test("muebles, interiores, exterior y escenas buenos: mismas medidas, caja, anclas y NAV que las provisionales", () => {
  const dir = join(ROOT, "public", "assets", "paddock");
  const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const ref = JSON.parse(readFileSync(join(ROOT, "scripts", "blender", "referencia_bloque0.json"), "utf8")).piezas;
  for (const [clave, r] of Object.entries<any>(ref)) {
    const e = man.piezas[clave];
    assert.ok(e, `falta ${clave}`);
    e.tam.forEach((v: number, k: number) => assert.ok(cerca(v, r.tam[k]), `${clave}: tam ${e.tam} (era ${r.tam})`));
    if (r.caja) {
      e.caja.flat().forEach((v: number, k: number) => assert.ok(cerca(v, r.caja.flat()[k]), `${clave}: caja ${JSON.stringify(e.caja)} (era ${JSON.stringify(r.caja)})`));
    }
    assert.ok(!e.provisional, `${clave}: sigue siendo provisional`);
    const j = leeGlb(join(dir, e.glb));
    const an = anclasGlb(j);
    assert.deepEqual(Object.keys(an).sort(), Object.keys(r.anclas).sort(), `${clave}: anclas`);
    for (const [n, v] of Object.entries<number[]>(r.anclas)) {
      const w = an[n];
      assert.ok(cerca(w[0], v[0]) && cerca(w[1], v[1]) && cerca(w[2], v[2]), `${clave}: ${n} en ${w.slice(0, 3)} (era ${v.slice(0, 3)})`);
      const dg = Math.abs(w[3] - v[3]) % 360;
      assert.ok(Math.min(dg, 360 - dg) <= 1, `${clave}: ${n} gira ${w[3]}° (era ${v[3]}°)`);
    }
    const nav = navGlb(j);
    assert.equal(!!nav, !!r.nav, `${clave}: NAV`);
    if (nav && r.nav) {
      assert.equal(nav.tris, r.nav.tris, `${clave}: triángulos del NAV`);
      nav.caja.flat().forEach((v: number, k: number) => assert.ok(cerca(v, r.nav.caja.flat()[k]), `${clave}: caja del NAV`));
    }
    if (!e.provisional && (e.tipo === "interior" || e.tipo === "escena")) {
      // sombras de contacto horneadas en los colores de vértice
      const conColor = j.meshes.some((m: any) => m.name !== "NAV" && m.primitives.some((p: any) => "COLOR_0" in p.attributes));
      assert.ok(conColor, `${clave}: sin sombras horneadas (COLOR_0)`);
    }
  }
});

// Bloque 3: edificios de ciudad. Cada estilo urbano tiene sus piezas y, las que no son torres, la altura de los forjados
// que dibuja el sombreador (planta baja de 4 m y pisos de 3,1 m), porque el juego no las estira en alto.
test("edificios de ciudad: unas quince piezas por estilo y alturas de forjado", () => {
  const man = JSON.parse(readFileSync(join(ROOT, "public", "assets", "kit", "manifest.json"), "utf8"));
  for (const estilo of ["mediterraneo", "bahia", "piedra", "neones"]) {
    const ps = Object.entries<any>(man.piezas).filter(([k]) => k.startsWith(`ciudad/${estilo}_`));
    assert.ok(ps.length >= 12, `${estilo}: ${ps.length} piezas`);
    for (const [k, e] of ps) {
      assert.equal(e.tipo, "modulo", k);
      assert.ok(e.datos?.H > 0 && e.datos?.L > 0 && e.datos?.D > 0, `${k}: datos`);
      assert.ok(e.materiales.includes("ACENTO"), `${k}: el color del edificio va en ACENTO`);
      if (!e.datos.torre) {
        const pisos = (e.datos.H - 4) / 3.1;
        assert.ok(Math.abs(pisos - Math.round(pisos)) < 0.01, `${k}: ${e.datos.H} m no cuadra con los forjados`);
      }
    }
  }
});

// Bloque 3b: siluetas de las manzanas lejanas, en la caja de referencia que el juego normaliza a 1 × 1 × 1.
test("siluetas lejanas: varias por estilo, ligeras y dentro de su caja", () => {
  const man = JSON.parse(readFileSync(join(ROOT, "public", "assets", "kit", "manifest.json"), "utf8"));
  for (const estilo of ["mediterraneo", "bahia", "piedra", "neones"]) {
    const ps = Object.entries<any>(man.piezas).filter(([k]) => k.startsWith(`ciudad/lejana_${estilo}_`));
    assert.ok(ps.length >= 3, `${estilo}: ${ps.length} siluetas`);
    for (const [k, e] of ps) {
      assert.ok(e.tris <= 60, `${k}: ${e.tris} triángulos`);
      const { L, H, D } = e.datos;
      const [[x0, y0, z0], [x1, y1, z1]] = e.caja;
      assert.ok(x0 >= -L / 2 - 0.01 && x1 <= L / 2 + 0.01 && z0 >= -D / 2 - 0.01 && z1 <= D / 2 + 0.01, `${k}: se sale de la caja`);
      assert.ok(Math.abs(y0) < 0.01 && Math.abs(y1 - H) < 0.01, `${k}: alto ${y0}..${y1} (debe ir de 0 a ${H})`);
    }
  }
});
