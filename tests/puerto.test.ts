import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { buildTrackData, sampleTrack } from "../src/ui/map3d/trazado";
import { creaPuerto, cruzaPista, muelles } from "../src/ui/map3d/puerto";

const p = creaPuerto(JSON.parse(readFileSync("public/assets/env-tracks/monaco.json", "utf8")).puerto, 0, 0);
const centro = (a: number[][]) => [0, 1].map((k) => a.reduce((s, q) => s + q[k], 0) / a.length) as [number, number];

test("los barcos del puerto flotan: ninguno amarrado en tierra", () => {
  assert.ok(p.barcos.length > 300);
  // los tres de 50 m o más están fondeados fuera de la bocana, en mar abierto
  const secos = p.barcos.filter(([x, z, eslora]) => eslora < 50 && !p.hayAgua(x, z));
  assert.equal(secos.length, 0, `${secos.length} barcos fuera del agua`);
});
test("no hay casas en el agua, en el muelle ni en la explanada de la piscina", () => {
  assert.ok(!p.casa(...centro(p.agua)));
  for (const [x, z] of p.agua) assert.ok(!p.casa(x, z));
  const piscina = centro(p.piscina!);
  assert.ok(!p.casa(...piscina));
  assert.ok(!p.hayAgua(...piscina), "la piscina está en tierra, no en la dársena");
  assert.ok(p.casa(5000, 5000), "lejos del puerto sí hay casas");
});
test("el muelle rodea el agua y se abre en la bocana", () => {
  const cerrado = muelles(p, 1.5, 0, () => false).pos, abierto = muelles(p, 1.5, 0, () => true).pos;
  assert.equal(cerrado.length, p.agua.length * 2 * 18);
  assert.equal(abierto.length, 0);
  assert.ok(cerrado.every(Number.isFinite));
});
test("el muelle no cruza por encima de otra parte de la pista", () => {
  const T: any = buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/monaco.json", "utf8"))), "monaco", null);
  const hacia = (s: number, otro: number) => {
    const a: any = { ...sampleTrack(T, s, {}) }, b: any = { ...sampleTrack(T, otro, {}) };
    return cruzaPista(T, s, [a.x, a.z], [b.x, b.z]);
  };
  // la recta de meta y la bajada a Tabac van en paralelo, a pocos metros
  let cerca = 0, d = 1e9;
  const q: any = { ...sampleTrack(T, 2360, {}) };
  for (let i = 0; i < T.n; i++) { const m = Math.hypot(T.X[i] - q.x, T.Z[i] - q.z), v = Math.abs(i * T.ds - 2360); if (Math.min(v, T.L - v) > 200 && m < d) { d = m; cerca = i * T.ds; } }
  assert.ok(d < 60);
  assert.ok(hacia(cerca, 2360), "desde la recta de arriba se taparía la de abajo");
  assert.ok(!hacia(2360, 2375), "por su propio lado, no");
});
