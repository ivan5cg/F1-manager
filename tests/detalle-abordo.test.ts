import assert from "node:assert/strict";
import test from "node:test";
import { gearFor } from "../src/ui/audio";
import { driverBodyGeometry, steerGeometry } from "../src/ui/car3d";
import { avisoCoche, cargaRueda, estadoGoma, pulsacionLeva } from "../src/ui/map3d/detalleAbordo";

test("ambas manos tienen leva, índice y corazón independientes", () => {
  const geo = steerGeometry();
  const { position, aPart } = geo.attributes;
  const piezas = new Set<number>();
  for (let i = 0; i < position.count; i++) piezas.add(Math.sign(position.getZ(i)) * aPart.getX(i));
  for (const id of [4, 5, 6]) assert.ok(piezas.has(id) && piezas.has(-id));
  geo.dispose();
});

test("el cuerpo del piloto cabe en el habitáculo y no asoma por encima del volante", () => {
  const geo = driverBodyGeometry();
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  assert.ok(Math.max(-min.z, max.z) <= 0.24 && max.y < 0.65, `${max.y}`);
  assert.ok(geo.attributes.position.count / 3 < 5000);
  geo.dispose();
});

test("subir y reducir accionan lados opuestos y vuelven al reposo", () => {
  assert.equal(pulsacionLeva(1, 0), 0);
  assert.equal(pulsacionLeva(1, 0.045), 1);
  assert.equal(pulsacionLeva(-2, 0.045), -1);
  assert.equal(pulsacionLeva(0, 0.045), 0);
  assert.equal(pulsacionLeva(1, 0.18), 0);
});

test("la transferencia de carga invierte el apoyo al cambiar de curva", () => {
  const exterior = cargaRueda(0, 0.6, 1, 0.7);
  assert.equal(exterior, cargaRueda(0, -0.6, -1, 0.7));
  assert.ok(exterior > cargaRueda(0, 0.6, -1, 0.7));
  assert.ok(exterior < cargaRueda(1, 0.6, 1, 0.7));
  assert.equal(cargaRueda(1, 1, 1, 1), 1);
});

test("la GPU puede separar tierra, graining y carga incluso en los extremos", () => {
  for (let a = 0; a <= 63; a++) for (let b = 0; b <= 63; b++) {
    for (const tierra of [0, 0.34, 1]) {
      const dato = -Math.fround(estadoGoma(a / 63, b / 63, tierra));
      assert.equal(Math.floor(dato / 64), a);
      assert.equal(Math.floor(dato) % 64, b);
      assert.ok(Math.abs((dato % 1) * 2 - tierra) < 0.001);
    }
  }
});

test("el aviso prioriza pinchazo, ala y desgaste", () => {
  assert.equal(avisoCoche(0.02, true, 1), "PIN");
  assert.equal(avisoCoche(0.02, false, 1), "ALA");
  assert.equal(avisoCoche(0, false, 0.85), "GOM");
  assert.equal(avisoCoche(0, false, 0), "");
});

test("una caída brusca de velocidad no deja el motor en séptima", () => {
  const septima = gearFor(70);
  assert.equal(septima, 7);
  assert.equal(gearFor(21, septima), 2);
  assert.equal(gearFor(21, 2), 2);
  assert.equal(gearFor(21, 1), 1);
  assert.equal(gearFor(0, septima), 1);
});
