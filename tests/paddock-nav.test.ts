// Tests del bloque 1 del paddock: cuadrícula de 1 m, bloqueo por huella de pieza (rotada y sin rotar),
// búsqueda de caminos A*, suavizado por línea de visión, esquiva entre personajes y rendimiento.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  crearRejilla,
  bloquearCaja,
  bloquearPieza,
  esTransitable,
  tieneLineaLibre,
  buscarCamino,
  esquivarVecinos,
  puntoAleatorioTransitable,
} from "../src/paddock/navegacion";

test("cuadrícula de 250 × 120 m a 1 m y bloqueo por caja/pieza rotada", () => {
  const r = crearRejilla(250, 120, 1);
  assert.equal(r.cols, 250);
  assert.equal(r.filas, 120);
  assert.equal(r.celdas.length, 30000);
  assert.equal(esTransitable(r, 0, 0), true);

  // Pieza rectangular 16 × 4 m en (20, 10) rotada 90° (pasa a medir 4 m en X y 16 m en Z)
  bloquearPieza(r, 20, 10, [[-8, 0, -2], [8, 4, 2]], Math.PI / 2, 0.5);
  assert.equal(esTransitable(r, 20, 10), false);
  assert.equal(esTransitable(r, 20, 17), false, "debe bloquear a lo largo de Z tras rotar 90°");
  assert.equal(esTransitable(r, 27, 10), true, "no debe bloquear a 7 m en X tras rotar 90°");
});

test("A* encuentra camino suave rodeando edificios y sin atravesar obstáculos", () => {
  const r = crearRejilla(250, 120, 1);
  // Edificio largo en el centro bloqueando el paso directo de z = -10 a z = +10
  bloquearCaja(r, -12, -3, 12, 3, 0.5);

  const origen = { x: 0, z: -12 };
  const destino = { x: 0, z: 12 };
  const camino = buscarCamino(r, origen, destino);
  assert.ok(camino.length >= 2, "debe rodear el edificio con al menos un vértice intermedio");

  // Cada segmento del camino suavizado debe ser completamente transitable
  let prev = origen;
  for (const pt of camino) {
    assert.equal(esTransitable(r, pt.x, pt.z), true, `punto (${pt.x}, ${pt.z}) debe ser transitable`);
    assert.equal(tieneLineaLibre(r, prev, pt), true, "el tramo suavizado no debe cortar obstáculos");
    prev = pt;
  }
  assert.equal(prev.x, destino.x);
  assert.equal(prev.z, destino.z);

  // Camino despejado se reduce a 1 único punto directo
  const directo = buscarCamino(r, { x: -40, z: -20 }, { x: -20, z: -10 });
  assert.equal(directo.length, 1);
});

test("tocar dentro de un edificio acerca el destino a la celda transitable más próxima", () => {
  const r = crearRejilla(100, 100, 1);
  bloquearCaja(r, -5, -5, 5, 5, 0.5);
  const camino = buscarCamino(r, { x: 0, z: 20 }, { x: 0, z: 0 });
  assert.ok(camino.length >= 1, "debe devolver un camino hasta el borde del obstáculo");
  const fin = camino[camino.length - 1];
  assert.equal(esTransitable(r, fin.x, fin.z), true);
  assert.ok(Math.hypot(fin.x, fin.z) <= 8.5, "debe parar junto al edificio");
});

test("40 búsquedas A* simultáneas en 250 × 120 m son rápidas y esquivarVecinos separa personajes", () => {
  const r = crearRejilla(250, 120, 1);
  // Simula fila de garajes y varios edificios
  bloquearCaja(r, -59, -48, 59, -28, 0.65);
  bloquearCaja(r, -55, 20, -29, 34, 0.65);
  bloquearCaja(r, -13, 20, 13, 34, 0.65);
  bloquearCaja(r, 29, 20, 55, 34, 0.65);

  let seed = 7;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const t0 = performance.now();
  for (let i = 0; i < 40; i++) {
    const a = puntoAleatorioTransitable(r, rng, 5)!;
    const b = puntoAleatorioTransitable(r, rng, 5)!;
    assert.ok(a && b);
    const cam = buscarCamino(r, a, b);
    assert.ok(cam.length >= 1, `camino ${i} debe existir`);
  }
  const ms = performance.now() - t0;
  assert.ok(ms < 400, `40 búsquedas A* tardaron ${ms.toFixed(1)} ms`);

  const sep = esquivarVecinos({ x: 0, z: 0 }, [{ x: 0.4, z: 0 }, { x: 5, z: 5 }], 0.9);
  assert.ok(sep.x < 0, "debe empujar en sentido contrario al vecino cercano");
  assert.equal(sep.z, 0);
});
