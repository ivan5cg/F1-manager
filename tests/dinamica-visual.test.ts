import test from "node:test";
import assert from "node:assert/strict";
import { apoyoPiano, avanzaRueda, giroDireccion, giroGrabado, planoDuelo, recorridoBuje, rumboDesplazamiento } from "../src/ui/map3d/dinamicaVisual";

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

test("rumboDesplazamiento sigue la velocidad lateral y se apaga en boxes, parado, curvas cerradas o percances", () => {
  assert.equal(rumboDesplazamiento(5, 60, true, null), 0);
  assert.equal(rumboDesplazamiento(5, 60, false, "crash"), 0);
  assert.equal(rumboDesplazamiento(5, 60, false, "spin"), 0);
  assert.equal(rumboDesplazamiento(5, 60, false, "off"), 0);
  assert.equal(rumboDesplazamiento(5, 2, false, null), 0);
  const dDer = rumboDesplazamiento(4, 60, false, null);
  const dIzq = rumboDesplazamiento(-4, 60, false, null);
  const dLock = rumboDesplazamiento(4, 60, false, "lock");
  assert.ok(dDer > 0.05 && dDer < 0.09);
  assert.equal(dIzq, -dDer);
  assert.equal(dLock, dDer);
  assert.ok(rumboDesplazamiento(2, 20, false, null, 0.05) < rumboDesplazamiento(2, 20, false, null, 0) * 0.4);
  assert.equal(rumboDesplazamiento(50, 15, false, null), 0.14);
  assert.equal(rumboDesplazamiento(-50, 15, false, null), -0.14);
});

test("giroDireccion combina curvatura (izq +) y cambio de carril (deriva der +) dentro de los topes", () => {
  assert.equal(giroDireccion(0, 0), 0);
  assert.ok(giroDireccion(0, 0.1) < 0);
  assert.ok(giroDireccion(0, -0.1) > 0);
  assert.ok(giroDireccion(0, 0.05, 0.5) < giroDireccion(0, 0.05, 0));
  assert.equal(giroDireccion(1, -0.3, -1), 0.55);
  assert.equal(giroDireccion(-1, 0.3, 1), -0.55);
});

