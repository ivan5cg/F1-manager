import test from "node:test";
import assert from "node:assert/strict";
import { aspectoDePiloto, opcionesDePiloto, pilotosDeEquipo } from "../src/paddock/pilotos";
import { atuendoPara } from "../src/paddock/atuendos";
import equipos from "../data/equipos-2026.json";

const TODOS = (equipos as unknown as { equipos: { id: string; pilotos: { nombre: string }[] }[] }).equipos
  .flatMap((e) => e.pilotos.map((p) => ({ equipo: e.id, nombre: p.nombre })));

test("los 22 pilotos de 2026 son hombres, con su equipo y su ficha propia", () => {
  assert.equal(TODOS.length, 22);
  for (const p of TODOS) {
    const o = opcionesDePiloto(p.nombre, "#123456", "#fedcba");
    const a = atuendoPara(o);
    assert.equal(a.sexo, "hombre", p.nombre);
    assert.equal(o.rol, "piloto");
    // el mono lleva el color del equipo (nunca azul SciFi al azar)
    assert.equal(a.colores["Body:Purple"], "#123456", p.nombre);
  }
});

test("Hamilton se reconoce: piel oscura, pelo negro corto y perilla", () => {
  const a = aspectoDePiloto("Lewis Hamilton");
  assert.equal(a.piel, "#6f4a33");
  assert.equal(a.peloColor, "#1f1916");
  assert.equal(a.barba, true);
  const at = atuendoPara(opcionesDePiloto("Lewis Hamilton", "#e8002d"));
  assert.equal(at.piezas[0], "Adventurer_Head"); // la cabeza con barba
  assert.equal(at.colores.Skin, "#6f4a33");
  assert.equal(at.colores["Head:Hair"], "#1f1916");
});

test("la ficha es estable y los pilotos no se confunden entre sí", () => {
  assert.deepEqual(opcionesDePiloto("Lando Norris", "#ff8000"), opcionesDePiloto("Lando Norris", "#ff8000"));
  const firmas = new Set(TODOS.map((p) => {
    const a = aspectoDePiloto(p.nombre);
    return [a.piel, a.peloColor, a.barba, a.complexion].join("|");
  }));
  assert.ok(firmas.size >= 12, `solo ${firmas.size} combinaciones distintas`);
});

test("un piloto sin ficha (cantera, mercado) sale siempre igual y es hombre", () => {
  const o = opcionesDePiloto("Piloto Desconocido", "#0a0a0a");
  assert.deepEqual(o, opcionesDePiloto("Piloto Desconocido", "#0a0a0a"));
  assert.equal(atuendoPara(o).sexo, "hombre");
});

test("pilotosDeEquipo devuelve los titulares de un equipo real", () => {
  assert.deepEqual(pilotosDeEquipo("ferrari"), ["Charles Leclerc", "Lewis Hamilton"]);
  assert.deepEqual(pilotosDeEquipo("inexistente"), []);
});
