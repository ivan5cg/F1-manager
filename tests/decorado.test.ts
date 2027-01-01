import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { buildTrackData, sampleTrack } from "../src/ui/map3d/trazado";
import { creaDecorado, pega, type Rejilla } from "../src/ui/map3d/decorado";

const json = (ruta: string) => JSON.parse(readFileSync(ruta, "utf8").replace(/^\uFEFF/, ""));
const CON = readdirSync("public/assets/env-tracks").filter((f) => f.endsWith(".json") && json("public/assets/env-tracks/" + f).decorado).map((f) => f.slice(0, -5));

test("el agua del decorado no llega a la pista ni queda por encima de ella", () => {
  assert.ok(CON.includes("yasmarina"));
  for (const id of CON) {
    const T: any = buildTrackData(buildTrack(json(`data/circuitos/${id}.json`)), id, json(`public/assets/env-tracks/${id}.json`));
    const deco = T.env.deco;
    assert.ok(deco.datos.nivel < Math.min(...T.H), id + ": el agua, por debajo del punto más bajo");
    const q: any = {};
    for (let s = 0; s < T.L; s += 4) {
      sampleTrack(T, s, q);
      for (const l of [-9, 0, 9]) assert.ok(!deco.hayAgua(q.x + q.rx * l, q.z + q.rz * l), `${id}: agua en la pista, metro ${s}`);
    }
  }
});

test("el agua del decorado respeta islas y orientación", () => {
  const vacio = { fuente: "", nivel: -1, darsena: [], pantalanes: [], verde: [], golf: [], manglar: [], aparcamientos: [], barcos: [], coches: [] };
  const d = creaDecorado({ ...vacio, agua: [[[0, 0, 100, 0, 100, 100, 0, 100], [40, 40, 40, 60, 60, 60, 60, 40]]] });
  assert.ok(d.hayAgua(20, -20), "el norte de los datos es -z en la escena");
  assert.ok(!d.hayAgua(20, 20));
  assert.ok(!d.hayAgua(50, -50), "la isla");
  assert.ok(d.cercaAgua(-5, -50, 8));
});

test("el suelo pegado al terreno sigue su altura y conserva el área", () => {
  // un plano inclinado: y = x / 10
  const G = 8, R = 400, PW = 1.65, pos: number[] = [];
  const warp = (u: number) => Math.sign(u) * Math.abs(u) ** PW * R;
  for (let a = 0; a <= G; a++) for (let b = 0; b <= G; b++) { const x = warp((a / G) * 2 - 1); pos.push(x, x / 10, warp((b / G) * 2 - 1)); }
  const r: Rejilla = { pos, G, R, PW };
  let area = 0;
  const v: number[][] = [];
  pega(r, [[-120, -90], [150, -40], [10, 130]], 0.2, (x, y, z) => { assert.ok(Math.abs(y - x / 10 - 0.2) < 1e-6); v.push([x, z]); });
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = v.slice(i, i + 3), giro = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(giro < 0, "cara hacia arriba");
    area -= giro / 2;
  }
  const entera = Math.abs((150 + 120) * (130 + 90) - (10 + 120) * (-40 + 90)) / 2;
  assert.ok(Math.abs(area - entera) / entera < 0.01);
});
