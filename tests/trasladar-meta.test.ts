// Mover la meta no puede cambiar la física. Se compara cada circuito con su original y se pasa por la herramienta de verdad.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { buildTrack } from "../src/sim/track";

const RAIZ = path.resolve("."), TSX = pathToFileURL(createRequire(path.join(RAIZ, "package.json")).resolve("tsx")).href;
const HERRAMIENTA = "scripts/reconstruccion/trasladar-meta.ts";
/** Los datos de antes de mover la meta: eje, decorado y tramos, tal como estaban en `main`. */
const originales = (id: string) => JSON.parse(gunzipSync(readFileSync(path.join(RAIZ, `tests/originales-meta/${id}.json.gz`))).toString()) as Record<string, string>;
const ahora = (id: string) => JSON.parse(readFileSync(path.join(RAIZ, `data/circuitos/${id}.json`), "utf8"));
const antes = (id: string) => JSON.parse(originales(id)[`data/circuitos/${id}.json`]);

/** Ejecuta la herramienta con `args` en una copia con los datos originales. `cambia` retoca antes su código. */
function traslada(id: string, args: string[], cambia = (codigo: string) => codigo) {
  const dir = mkdtempSync(path.join(tmpdir(), "meta-"));
  try {
    for (const [ruta, texto] of Object.entries(originales(id))) { mkdirSync(path.dirname(path.join(dir, ruta)), { recursive: true }); writeFileSync(path.join(dir, ruta), texto); }
    for (const ruta of ["src/sim/cajones.ts", "src/ui/landmarks.ts", "src/ui/editor/datosCircuitosEditor.ts"]) cpSync(path.join(RAIZ, ruta), path.join(dir, ruta));
    // el código se lee aquí, pero lo que importa sigue siendo lo del repositorio
    const codigo = cambia(readFileSync(path.join(RAIZ, HERRAMIENTA), "utf8"))
      .replace(/from "(\.[^"]+)"/g, (_, r) => `from ${JSON.stringify(path.resolve(RAIZ, path.dirname(HERRAMIENTA), r))}`);
    writeFileSync(path.join(dir, "herramienta.ts"), codigo);
    const salida = execFileSync(process.execPath, ["--import", TSX, "herramienta.ts", id, ...args, "--aplicar"], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    return { salida, def: JSON.parse(readFileSync(path.join(dir, `data/circuitos/${id}.json`), "utf8")) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const CASOS = [
  { id: "miami", nombre: "Miami", args: ["156", "--salida-fija"], pasos: 52, mu: 2.367, curvas: 13, r0: 22.8 },
  { id: "monaco", nombre: "Mónaco", args: ["-24"], pasos: -8, mu: 2.349, curvas: 14, r0: 19.8 },
];

for (const { id, nombre, args, pasos, mu, curvas, r0 } of CASOS) {
  test(`${nombre}: con la meta movida, la curvatura, el agarre y las curvas son los del original`, () => {
    const a = buildTrack(antes(id)), b = buildTrack(ahora(id)), n = a.curv.length;
    assert.equal(b.curv.length, n);
    let peor = 0;
    for (let i = 0; i < n; i++) peor = Math.max(peor, Math.abs(a.curv[(i - pasos + n) % n] - b.curv[i]));
    assert.ok(peor < 0.002, `la curvatura cambia ${peor.toFixed(4)} 1/m`);
    assert.ok(Math.abs(b.car.mu - mu) < 0.005, `agarre ${b.car.mu}`);
    assert.ok(Math.abs(b.car.mu / a.car.mu - 1) < 0.002, `agarre ${a.car.mu} → ${b.car.mu}`);
    assert.ok(Math.abs(b.refLap - a.refLap) < 0.005, `vuelta de referencia ${a.refLap} → ${b.refLap}`);
    assert.equal(a.curvas.length, curvas);
    assert.equal(b.curvas.length, curvas);
    const radios = (t: typeof a) => t.curvas.map((c) => c.r).sort((x, y) => x - y);
    radios(a).forEach((r, i) => assert.ok(Math.abs(radios(b)[i] - r) < 0.05 * r, `radio ${r} → ${radios(b)[i]}`));
    assert.ok(b.curvas.some((c) => Math.abs(c.r - r0) < 0.3), `falta la curva de ${r0} m`);
  });

  test(`${nombre}: el dato sin suavizado daría otra física`, () => {
    const d = ahora(id); assert.equal(d.suavizado, 12); delete d.suavizado;
    assert.ok(buildTrack(d).car.mu < 0.95 * mu);
  });

  test(`${nombre}: trasladar-meta.ts lleva el original al dato de ahora, con su suavizado`, () => {
    const { salida, def } = traslada(id, args), dato = ahora(id);
    assert.match(salida, /física: curvatura hasta 0\.000/);
    assert.equal(def.suavizado, 12);
    for (const k of ["puntos", "suavizado", "salida", "ancho", "relieve"]) assert.deepEqual(def[k], dato[k], k);
    assert.deepEqual([def.boxes.entrada, def.boxes.salida], [dato.boxes.entrada, dato.boxes.salida]);
  });

  test(`${nombre}: trasladar-meta.ts se para si la física cambia`, () => {
    const sin = (c: string) => { const r = c.replace(/^if\(curvo\)nuevo\.suavizado=.*$/m, ""); assert.notEqual(r, c); return r; };
    assert.throws(() => traslada(id, args, sin), (e: any) => /Cambiaría la física: curvatura/.test(String(e.stderr)));
  });
}
