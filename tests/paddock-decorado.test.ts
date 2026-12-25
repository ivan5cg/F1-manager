// Decorado de las salas del paddock (decoradoSalas3d.ts): cabe en cada sala, en el presupuesto del móvil y no estorba.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import interiores from "../data/interiores.json";
import { MEDIDAS_SALA, decorarSala } from "../src/paddock/decoradoSalas3d";
import { TODOS_LOS_INTERIORES } from "../src/paddock/interiores";

const equipo = { id: "mclaren", nombre: "McLaren", color: "#ff8000", color2: "#111111" };
const vecinos = ["Ferrari", "Mercedes", "Alpine", "Audi"].map((nombre) => ({ id: nombre.toLowerCase(), nombre, color: "#aa2222" }));
const previo = (globalThis as any).document;

describe("Decorado de las salas", () => {
  // un lienzo de mentira: aquí solo importa la geometría
  before(() => {
    const ctx = new Proxy({}, { set: () => true, get: (_, k) => (k === "measureText" ? () => ({ width: 100 }) : String(k).startsWith("create") ? () => ({ addColorStop() {} }) : () => {}) });
    (globalThis as any).document = { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) };
  });
  after(() => { (globalThis as any).document = previo; });

  it("las seis salas, la zona mixta, la fábrica, la gala, el mercado y la presentación lo llevan, dentro de sus paredes y sin pasarse de triángulos", () => {
    for (const id of [...TODOS_LOS_INTERIORES, "zona_mixta", "fabrica", "gala", "mercado", "presentacion"] as const) for (const fino of [true, false]) {
      const d = decorarSala(id, equipo, { fino, gp: "GP de Prueba", vecinos })!, [W, D, H] = MEDIDAS_SALA[id];
      let tri = 0;
      d.grupo.traverse((m: any) => {
        if (!m.isMesh) return;
        tri += m.geometry.attributes.position.count / 3;
        if (m.name.startsWith("decorado_fuera")) return;
        m.geometry.computeBoundingBox();
        const { min, max } = m.geometry.boundingBox;
        assert.ok(min.x > -W - 0.2 && max.x < W + 0.2 && min.z > -D - 0.2 && max.z < D + 0.2 && min.y >= -0.01 && max.y < H + 1, `${id} ${m.name}: ${JSON.stringify([min, max])}`);
      });
      assert.ok(tri > 200 && tri < 25000, `${id}: ${tri} triángulos`);
      d.dispose();
    }
    assert.equal(decorarSala("otra", equipo, { fino: true }), null);
  });

  it("los operadores de dirección de carrera se sientan dentro de un obstáculo, no en medio del paso", () => {
    const { sitios } = decorarSala("direccion_carrera", equipo, { fino: true })!, obs = interiores.salas.direccion_carrera.obstaculos;
    assert.equal(sitios.length, 4);
    for (const s of sitios) assert.ok(obs.some(([x0, z0, x1, z1]) => s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1), JSON.stringify(s));
  });
});
