// El coche de seguridad sale de boxes, recoge al líder y va delante de él, sin tocar los resultados.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { SC_HUECO, sitioEspera } from "../src/sim/cocheSeguridad";

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Carrera en la vuelta 2 o después, con el líder en esa parte de la vuelta. */
function lista(id: string, parte: number) {
  const s = benchRace(id, 5) as any;
  while (s.leaderLap < 2 || s.flag !== "green" || Math.abs(mod(s.carById(s.leaderId).s, s.L) / s.L - parte) > 0.02) s.step();
  return s;
}

test("sale de boxes, espera al líder y no da saltos", () => {
  // (en Melbourne, al final de la vuelta ya no le da tiempo y espera a la siguiente)
  for (const [id, parte] of [["silverstone", 0.5], ["monaco", 0.97], ["melbourne", 0.97], ["spa", 0.03]] as const) {
    const s = lista(id, parte), donde = `${id} ${parte}`, t0 = s.t;
    s.deploy("sc", "prueba", 1);
    assert.equal(s.scCoche.fase, "boxes");
    assert.ok(Math.abs(s.scCoche.s - sitioEspera(s)) < 1e-9);
    let sale = -1, junto = -1, antes: any = null;
    while (junto < 0 || s.t < junto + 60) {
      s.step();
      const c = s.scCoche, hueco = c.s - s.carById(s.leaderId).s;
      if (c.fase !== "boxes") {
        if (sale < 0) sale = s.t;
        assert.ok(hueco > 30, `${donde}: a ${hueco.toFixed(0)} m del líder`);
        if (antes.fase !== "boxes") assert.ok(c.s >= antes.s && c.s - antes.s < 65 * s.dt, `${donde}: salta ${(c.s - antes.s).toFixed(1)} m`);
        if (junto < 0 && c.fase === "pista" && Math.abs(hueco - SC_HUECO) < 15) junto = s.t;
      }
      antes = { ...c };
      assert.ok(s.t - t0 < 1.8 * s.lapRefRace + 60, `${donde}: no recoge al líder (sale ${sale - t0})`);
    }
  }
});

test("no cambia la carrera, y en la salida con lluvia ya va delante", () => {
  const a = lista("silverstone", 0.5), b = lista("silverstone", 0.5);
  Object.defineProperty(b, "scCoche", { get: () => null, set: () => {} });
  for (const s of [a, b]) s.deploy("sc", "prueba", 0.5);
  for (let i = 0; i < 6000; i++) { a.step(); b.step(); }
  assert.ok(a.scCoche && !b.scCoche);
  assert.deepEqual(a.cars.map((c: any) => c.s), b.cars.map((c: any) => c.s));
  const s = lista("silverstone", 0.5);
  s.flag = "sc"; s.scLapsLeft = 2;
  s.step();
  assert.equal(s.scCoche.fase, "pista");
  s.redFlag("prueba"); s.step(); s.step();
  assert.equal(s.scCoche?.fase === "boxes", false);
});
