import test from "node:test";
import assert from "node:assert/strict";
import { ReflejosCercanos, aguaBajoCoche, caudalVisual, humedadCarroceria, particulasEstela, inclinacionLluvia, sombraLocal, pasoNube } from "../src/ui/map3d/climaVisual";

test("los reflejos conservan los más cercanos en orden, incluidos empates y cambios de cámara", () => {
  const focos = Array.from({ length: 240 }, (_, i) => ({ x: i % 12, z: (i * 13) % 70, id: i }));
  for (const limite of [6, 16]) {
    const seleccion = new ReflejosCercanos(limite);
    const reservas = new Set(seleccion.luces);
    for (const centro of [{ x: 0, z: 0 }, { x: 12, z: 32 }, { x: -7, z: 64 }]) {
      seleccion.cantidad = 0;
      const d = (f: typeof focos[number]) => (f.x - centro.x) ** 2 + (f.z - centro.z) ** 2;
      for (const f of focos) seleccion.incluir(centro, f.x, 16, f.z, f.id);
      assert.equal(seleccion.cantidad, limite);
      assert.deepEqual(seleccion.luces.map(l => l.valor), [...focos].sort((a,b) => d(a) - d(b)).slice(0, limite).map(f => f.id));
      assert.deepEqual(new Set(seleccion.luces), reservas);
    }
    seleccion.cantidad = 0;
    seleccion.incluir({x:0,z:0}, 3, 5, 6, 9);
    assert.equal(seleccion.cantidad, 1);
    assert.equal(seleccion.luces[0].valor, 9);
  }
});

test("el agua aumenta al salir del carril seco por cualquiera de los lados", () => {
  assert.equal(aguaBajoCoche(0.1, 0.9, 0), 0.1);
  assert.equal(aguaBajoCoche(0.1, 0.9, -0.16), 0.5);
  assert.equal(aguaBajoCoche(0.1, 0.9, 0.16), 0.5);
  assert.equal(aguaBajoCoche(0.1, 0.9, 1), 0.9);
  assert.equal(aguaBajoCoche(0.4, 0.3, 1), 0.4);
});

test("la estela depende de la velocidad, el compuesto, el agua y el nivel de detalle", () => {
  assert.equal(caudalVisual("W", 0, 60), 0);
  assert.equal(caudalVisual("W", 1, 0), 0);
  assert.ok(caudalVisual("W", 0.25, 50) > caudalVisual("I", 0.25, 50));
  assert.ok(caudalVisual("I", 0.25, 50) > caudalVisual("M", 0.25, 50));
  assert.ok(caudalVisual("I", 0.25, 50) > caudalVisual("I", 0.25, 30));
  assert.equal(particulasEstela(0, 0), 0);
  assert.equal(particulasEstela(1, 0), 12);
  assert.equal(particulasEstela(2, 0), 20);
  assert.equal(particulasEstela(2, 150 ** 2), 8);
  assert.equal(particulasEstela(3, 300 ** 2), 4);
});

test("la humedad permanece en la carrocería al cambiar de cámara y se evapora al salir de la lluvia", () => {
  const mojado = humedadCarroceria(undefined, 2, 0);
  assert.equal(mojado, 1);
  assert.equal(humedadCarroceria(mojado, 0, 0), mojado);
  const a = humedadCarroceria(mojado, 0, 30);
  assert.ok(a > 0.7 && a < 0.8);
  assert.ok(Math.abs(humedadCarroceria(a, 0, 30) - humedadCarroceria(mojado, 0, 60)) < 1e-10);
  assert.ok(humedadCarroceria(0, 1.5, 30) > 0.95);
});

test("la lluvia cae vertical en calma y se inclina con el viento sin volverse horizontal", () => {
  assert.equal(inclinacionLluvia(0), 0);
  assert.equal(inclinacionLluvia(14.4), 0.5);
  assert.ok(inclinacionLluvia(20) > inclinacionLluvia(10));
  assert.equal(inclinacionLluvia(120), 0.85);
});

test("la sombra usa los centros y bordes de la textura sin mezclar la lluvia", () => {
  const mapa = new Uint8Array([255,0,0,255, 0,100,0,255, 0,200,0,255, 0,240,0,255]);
  assert.equal(sombraLocal(mapa, 2, 100, -50, -50), 0);
  assert.equal(sombraLocal(mapa, 2, 100, 0, 0), 135 / 255);
  assert.equal(sombraLocal(mapa, 2, 100, -500, 300), 200 / 255);
});

test("la transición es independiente de los FPS y respeta los extremos de cobertura", () => {
  const mitad = pasoNube(0, 1, .5, .5);
  assert.ok(mitad > 0 && mitad < 1);
  assert.ok(Math.abs(pasoNube(mitad, 1, .5, .5) - pasoNube(0, 1, .5, 1)) < 1e-10);
  for (const cobertura of [0, 1]) assert.equal(pasoNube(1, 1, cobertura, Infinity), 0);
});
