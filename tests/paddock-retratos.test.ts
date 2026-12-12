import test from "node:test";
import assert from "node:assert/strict";
import fichas from "../data/jefes-aspecto.json";
import { PERIODISTAS } from "../src/sim/encuentros";
import { retratoDe } from "../src/paddock/retratos";
import { opcionesDePeriodista } from "../src/paddock/periodistas";
import { fichaVisualJefe } from "../src/paddock/jefes";
import { opcionesDeJefe, esCamarografo } from "../src/paddock/personajes";
import { rostro } from "../src/paddock/figura3d";

test("los entrevistadores llevan micrófono y los figurantes conservan su aspecto", () => {
  for (const nombre of PERIODISTAS) {
    const o = opcionesDePeriodista(nombre);
    assert.ok(o);
    assert.equal(o.nombre, nombre);
    assert.equal(esCamarografo(o), false);
    assert.equal(retratoDe("jefe", nombre), undefined);
  }
  assert.equal(opcionesDePeriodista("Prensa local"), undefined);
});

test("los once jefes y seis periodistas tienen retratos distintos y estables", () => {
  const personas = [
    ...Object.keys(fichas.jefes).map(n => opcionesDeJefe(fichaVisualJefe(n), "#ffffff")),
    ...PERIODISTAS.map(n => opcionesDePeriodista(n)!),
  ];
  const siluetas = new Set<string>();
  for (const o of personas) {
    assert.ok(retratoDe(o.rol, o.nombre), o.nombre);
    const g = rostro(o, false);
    const pos = g.attributes.position.array;
    siluetas.add(pos.slice(0, 720).join(","));
    assert.deepEqual(pos, rostro({ ...o, semilla: 99 }, false).attributes.position.array);
    for (const a of ["position", "normal", "color"]) assert.ok(g.attributes[a].array.every(Number.isFinite), o.nombre);
    assert.ok(g.index.count / 3 <= 2200, o.nombre + " " + g.index.count / 3);
  }
  assert.equal(siluetas.size, 17);
});
