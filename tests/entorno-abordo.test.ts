import test from "node:test";
import assert from "node:assert/strict";
import { enEspejo, rocio, nivelLente, suciedad, volumenRival } from "../src/ui/map3d/entornoAbordo";

test("cada espejo cubre su lado y los dos comparten el centro", () => {
  for (const derecha of [false, true]) {
    const lado = derecha ? 2 : -2;
    assert.ok(enEspejo(9, lado, derecha));
    assert.ok(!enEspejo(9, -lado, derecha));
    assert.ok(enEspejo(9, 0, derecha));
    assert.ok(!enEspejo(-1, lado, derecha));
    assert.ok(!enEspejo(43, lado, derecha));
  }
});
test("la estela cae con la separación y no llega desde detrás ni desde una pista paralela", () => {
  assert.ok(rocio(7, 0, 1) > rocio(22, 0, 1));
  assert.ok(rocio(7, 1, 1) < rocio(7, 0, 1));
  assert.equal(rocio(-4, 0, 1), 0);
  assert.equal(rocio(10, 5, 1), 0);
  assert.equal(rocio(7, 0, 0), 0);
});
test("las gotas respetan la pausa y se evacúan antes a alta velocidad", () => {
  assert.equal(nivelLente(0.7, 0, 60, 0), 0.7);
  assert.ok(nivelLente(0.7, 0, 90, 1) < nivelLente(0.7, 0, 15, 1));
  assert.ok(nivelLente(0, 1, 60, 0.3) > 0.8);
});
test("la goma recoge tierra y se limpia progresivamente, más rápido en mojado", () => {
  const tierra = suciedad(0, 1, 0, 40, 1);
  assert.ok(tierra > 0.7 && tierra < 1);
  assert.equal(suciedad(tierra, 0, 1, 0, 1), tierra);
  assert.ok(suciedad(tierra, 0, 1, 40, 2) < suciedad(tierra, 0, 0, 40, 2));
});
test("el rival cercano no tapa el motor propio y se silencia al alejarse", () => {
  assert.ok(volumenRival(0) < 0.5);
  assert.ok(volumenRival(5) > volumenRival(20));
  assert.equal(volumenRival(42), 0);
  assert.equal(volumenRival(100), 0);
});
