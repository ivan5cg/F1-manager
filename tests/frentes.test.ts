import test from "node:test";
import assert from "node:assert/strict";
import { relieveComun } from "../src/ui/map3d/conjunto";
import { lineas, Obra, type Corte } from "../src/ui/map3d/frentes";

// calle recta hacia +z con la ladera a la derecha (+x), que empieza a subir a `pie` metros
const cortes = (pie: (i: number) => number, otraCalle?: number, largo = 40): Corte[] => Array.from({ length: 25 }, (_, i) => ({
  x: 0, y: 2, z: i * 4, rx: 1, rz: 0, desde: 6, otraCalle, alturas: Array.from({ length: largo }, (_, j) => Math.max(0, (6 + j - pie(i)) * 1.5)),
}));
const xs = (v: number[]) => v.filter((_, k) => k % 3 === 0);

test("la fachada va por delante de la tierra y por detrás de las defensas", () => {
  const pie = (i: number) => 14 + 5 * Math.sin(i), { linea } = lineas(cortes(pie));
  linea.forEach((l, i) => { assert.ok(l >= 6); assert.ok(l <= Math.max(6, pie(i) + 1), `corte ${i}: ${l}`); });
});
test("nada pasa del borde de la calle de arriba ni invade la de abajo", () => {
  for (const f of [{ muro: 7 }, { edificio: "marmol" as const, plantas: 7 }]) {
    const c = cortes(() => 12, 20, 18), o = new Obra(); // la otra calle, a 23 m del eje
    o.frente({ s0: 0, s1: 96, side: 1, ...f }, c);
    const todo = [o.muro, o.pared, o.liso, o.jardin].flatMap(xs);
    assert.ok(todo.length > 100 && todo.every(Number.isFinite));
    assert.ok(Math.max(...todo) <= 23.01, `llega a ${Math.max(...todo)}`);
    assert.ok(Math.min(...todo) >= 3.9, `vuela hasta ${Math.min(...todo)}`);
    assert.equal(o.pared.length / 3, o.paredUv.length / 2);
    assert.equal(o.muro.length / 3, o.muroUv.length / 2);
    assert.equal(o.liso.length, o.lisoColor.length);
  }
});
test("delante de los edificios el suelo no trepa hacia la calle de arriba", () => {
  // dos calles paralelas a 50 m, la segunda 30 m más alta
  const n = 80, X = Array.from({ length: n }, (_, i) => (i < 40 ? 0 : 50)), Z = Array.from({ length: n }, (_, i) => -(i < 40 ? i : 79 - i) * 10), H = X.map((x) => (x ? 30 : 0)), t = { X, Z, H, n };
  const antes = relieveComun(t, true), ahora = relieveComun(t, true, undefined, undefined, undefined, false, (k) => (k < 40 ? 22 : 12));
  assert.ok(antes.altura(18, 200) > 1);
  assert.ok(Math.abs(ahora.altura(11, 200)) < 0.01 && ahora.altura(18, 200) < antes.altura(18, 200));
  assert.equal(ahora.altura(50, 200), antes.altura(50, 200));
});
test("el hotel de la horquilla deja libre el túnel que pasa por debajo", () => {
  const o = new Obra(), planta: [number, number][] = [[0, 0], [60, 0], [60, 40], [0, 40]];
  // el túnel cruza por x = 30, con el techo a 14 m; el resto baja hasta el suelo
  o.hotel(planta, 18, (x) => (Math.abs(x - 30) < 12 ? 14 : 5));
  const todo = [...o.pared, ...o.liso];
  assert.ok(todo.length > 1000 && todo.every(Number.isFinite));
  assert.equal(o.pared.length / 3, o.paredUv.length / 2);
  assert.equal(o.liso.length, o.lisoColor.length);
  for (let k = 0; k < todo.length; k += 3) if (Math.abs(todo[k] - 30) < 8) assert.ok(todo[k + 1] >= 14 - 1e-6, `baja a ${todo[k + 1]}`);
  assert.ok(Math.min(...todo.filter((_, k) => k % 3 === 1)) < 6);
});
