import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FONDOS_PADDOCK, enElMar, planificarFondo } from "../src/paddock/fondo";
import { posicionesVegetacion } from "../src/paddock/entorno";

describe("Paddock · M2 · horizonte por circuito", () => {
  it("los circuitos de campo no tienen ciudad; los urbanos, sí", () => {
    assert.equal(planificarFondo("silverstone", 1), null);
    assert.equal(planificarFondo("spa", 1), null);
    for (const id of ["monaco", "singapur", "jeddah", "lasvegas", "baku"]) {
      const plan = planificarFondo(id, 1);
      assert.ok(plan && plan.edificios.length > 20, `${id}: ${plan?.edificios.length}`);
    }
  });

  it("es determinista", () => {
    assert.deepEqual(planificarFondo("monaco", 9), planificarFondo("monaco", 9));
  });

  it("Mónaco: puerto con yates al sur, montes detrás y ningún edificio en el agua", () => {
    const plan = planificarFondo("monaco", 2026)!;
    assert.ok(plan.agua && plan.yates.length >= 20);
    assert.ok(plan.montes.length > 0);
    for (const y of plan.yates) assert.ok(enElMar("monaco", y.x, y.z), `yate fuera del agua en (${y.x}, ${y.z})`);
    for (const e of plan.edificios) assert.ok(!enElMar("monaco", e.x, e.z), `edificio en el agua en (${e.x}, ${e.z})`);
  });

  it("los edificios quedan fuera del recinto y de la vegetación, y dejan ver los monumentos", () => {
    for (const id of Object.keys(FONDOS_PADDOCK)) {
      for (const e of planificarFondo(id, 5)!.edificios) {
        assert.ok(Math.abs(e.x) > 190 || e.z < -145 || e.z > 115, `${id}: edificio demasiado cerca en (${e.x.toFixed(0)}, ${e.z.toFixed(0)})`);
        // Hueco delante de los monumentos (x -64 y -12, z -102 y -124).
        assert.ok(!(Math.abs(e.x) < 70 && e.z > -190 && e.z < -140), `${id}: tapa los monumentos en (${e.x.toFixed(0)}, ${e.z.toFixed(0)})`);
      }
    }
  });

  it("en el mar no crecen árboles", () => {
    const arboles = posicionesVegetacion(2026, 90, [["palm", 1]]).filter((a) => !enElMar("monaco", a.x, a.z));
    assert.ok(arboles.every((a) => a.z < 63));
    assert.ok(arboles.length > 40);
  });
});
