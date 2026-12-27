import test from "node:test";
import assert from "node:assert/strict";
import { apoyoPiano, avanzaRueda, giroGrabado, planoDuelo, recorridoBuje } from "../src/ui/map3d/dinamicaVisual";

test("el apoyo termina al salir del piano y cambia de lado con el coche", () => {
  const apoyo = (l: number) => apoyoPiano(l, 6, 0.83, 1, 0.075, 1);
  assert.equal(apoyo(5), 0);
  assert.equal(apoyo(6.4), 0);
  assert.equal(apoyo(5.6), 0.075);
  assert.equal(apoyo(-5.6), -apoyo(5.6));
  assert.equal(apoyoPiano(5.6, 6, 0.83, 0, 0.075, 1), 0);
});

test("la transferencia de carga mantiene el apoyo de las cuatro ruedas", () => {
  for (const x of [1.8, -1.7]) for (const z of [-0.83, 0.83]) {
    const apoyo = x > 0 ? 0.08 : 0;
    for (const giro of [-0.016, 0, 0.016]) {
      const altura = 0.012 - x * 0.01 - z * giro + recorridoBuje(x, z, apoyo, 0.012, -0.01, giro);
      assert.ok(Math.abs(altura - (z > 0 ? apoyo : 0)) < 1e-8);
    }
  }
});

test("TV abre el encuadre con la distancia entre rivales y en vertical", () => {
  assert.ok(planoDuelo(50, 20, 1.6) > planoDuelo(50, 0, 1.6));
  assert.ok(planoDuelo(50, 12, 0.55) > planoDuelo(50, 12, 1.6));
});

test("las repeticiones respetan el bloqueo y el giro al cruzar cero", () => {
  assert.equal(giroGrabado(2, 2, 0.4), 2);
  assert.ok(Math.abs(giroGrabado(2 * Math.PI - 0.1, 0.1, 0.5) - 2 * Math.PI) < 1e-8);
});

test("una sola rueda se bloquea y las demás siguen girando", () => {
  for (const w of [0, 1, 2, 3]) {
    assert.equal(avanzaRueda(1, 0.25, w, 1), w === 1 ? 1 : 1.25);
    assert.equal(avanzaRueda(1, 0, w, -1), 1);
  }
});
