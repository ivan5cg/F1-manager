// Pantalla de carrera: qué enseña la torre comprimida y los tramos de color de la línea de vueltas.
import test from "node:test";
import assert from "node:assert/strict";
import { filasTorre, filasQueCaben, tramosBandera, rivalesDirectos, puestoReferencia } from "../src/ui/pantallaCarrera";

test("la torre enseña al líder, a tus pilotos y a sus vecinos, y abre alrededor con lo que sobra", () => {
  assert.deepEqual(filasTorre([11, 14], 22, 13), [1, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  // muy separados, en un móvil pequeño: los dos con sus vecinos aunque haya dos cortes
  assert.deepEqual(filasTorre([5, 18], 22, 7), [1, 4, 5, 6, 17, 18, 19]);
});

test("la torre en los extremos: primero y último, dos primeros, uno solo o ninguno", () => {
  assert.deepEqual(filasTorre([3, 22], 22, 7), [1, 2, 3, 4, 5, 21, 22]);
  for (const [ps, total, n] of [[[1, 2], 22, 13], [[22], 22, 13], [[], 22, 13], [[1, 22], 22, 7], [[2], 5, 13]] as [number[], number, number][]) {
    const f = filasTorre(ps, total, n);
    assert.equal(f.length, Math.min(n, total));
    assert.equal(f[0], 1);
    for (const p of ps) assert.ok(f.includes(p));
    assert.equal(new Set(f).size, f.length);
    assert.ok(f.every((p) => p >= 1 && p <= total));
  }
});

test("las filas de la torre van con el alto de la pantalla, siempre impares y entre 7 y 13", () => {
  assert.equal(filasQueCaben(850, 2), 13);
  assert.equal(filasQueCaben(660, 2), 7);
  for (let h = 500; h < 1400; h += 37) { const n = filasQueCaben(h, 2); assert.ok(n >= 7 && n <= 13 && n % 2 === 1); }
});

test("la línea de vueltas pasa los tiempos de las banderas a vueltas del líder", () => {
  const cruces = [0, 100, 200, 300];
  const t = tramosBandera([{ flag: "yellow", t0: 10, t1: 50 }, { flag: "sc", t0: 150, t1: 250 }, { flag: "vsc", t0: 330 }], cruces, 350, 3.5);
  assert.equal(t.length, 2, "las amarillas de un sector no pintan la vuelta");
  assert.deepEqual(t[0], { desde: 1.5, hasta: 2.5, bandera: "sc" });
  assert.equal(t[1].bandera, "vsc");
  assert.ok(Math.abs(t[1].desde - 3.3) < 1e-9 && t[1].hasta === 3.5, "una bandera abierta llega hasta ahora");
  // la roja se pinta la última, encima
  assert.equal(tramosBandera([{ flag: "red", t0: 10, t1: 20 }, { flag: "sc", t0: 50, t1: 60 }], cruces, 350, 3.5).at(-1)!.bandera, "red");
});

test("rivales directos en clasificación: los de alrededor y los del corte, nunca los tuyos", () => {
  const orden = Array.from({ length: 16 }, (_, k) => 100 + k); // 100 es el primero
  assert.deepEqual(rivalesDirectos(orden, [100], 0).slice(0, 4), [101, 102, 103, 104]);
  // P7 con el corte en P10: entran también los de la línea, por delante de los que están igual de lejos
  const r = rivalesDirectos(orden, [106], 10);
  assert.ok([108, 109, 110, 111].every((id) => r.includes(id)));
  assert.ok(!r.includes(106) && !r.includes(100));
  assert.ok(r.indexOf(111) < r.indexOf(102), "el del corte pesa más que uno a cuatro puestos");
  assert.deepEqual(rivalesDirectos(orden, [999], 10), [], "sin pilotos tuyos en liza no hay rivales");
});

test("vuelta lanzada: fuera del corte se compara con el último que pasa, y dentro con el primero", () => {
  const t = [80.4, 80.9, 81.4, 81.7, 82.1];
  assert.equal(puestoReferencia(4, t, 3), 2);
  assert.equal(puestoReferencia(3, t, 3), 2);
  assert.equal(puestoReferencia(2, t, 3), 0); // el último que pasa está dentro
  assert.equal(puestoReferencia(0, t, 3), 0);
  assert.equal(puestoReferencia(4, t, 0), 0); // Q3 y libres: sin corte
  // sin bastantes tiempos para llenar el corte, contra el primero; sin ninguno, contra nadie
  assert.equal(puestoReferencia(4, [80.4, 80.9, Infinity, Infinity, Infinity], 3), 0);
  assert.equal(puestoReferencia(1, [Infinity, Infinity], 1), -1);
});
