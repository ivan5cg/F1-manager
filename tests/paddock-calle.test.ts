import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { construirPlanoRecinto, bloquearRecintoEnRejilla } from "../src/paddock/mundo";
import { crearRejilla, esTransitable, buscarCamino, bloquearPieza } from "../src/paddock/navegacion";
import { CAJAS_CALLE, FRACCION_MARCAS, aabbGirada, planificarCalle } from "../src/paddock/calle";
import { bloquearDetalles } from "../src/paddock/detalles3d";

const EQUIPOS = ["mercedes", "ferrari", "redbull", "mclaren", "astonmartin", "alpine", "williams", "haas", "audi", "racingbulls", "cadillac"].map(
  (id, i) => ({ id, nombre: id, color: `#${(0x203040 + i * 0x101010).toString(16)}` }),
);

describe("Paddock · M1 · vida en la calle", () => {
  it("es determinista: misma semilla, mismo paddock; otra semilla, otro", () => {
    const plano = construirPlanoRecinto(EQUIPOS, "ferrari");
    assert.deepEqual(planificarCalle(plano, 42), planificarCalle(plano, 42));
    assert.notDeepEqual(planificarCalle(plano, 42), planificarCalle(plano, 43));
  });

  it("pone de todo: maletas y carros delante de los garajes, cables, vallas, palés, scooters y marcas", () => {
    const plano = construirPlanoRecinto(EQUIPOS, "mclaren");
    const plan = planificarCalle(plano, 2026);
    const cuenta = (t: string) => plan.objetos.filter((o) => o.tipo === t).length;
    assert.ok(cuenta("maleta") >= 11, `maletas: ${cuenta("maleta")}`);
    for (const t of ["carro", "cable", "valla", "palet", "scooter"]) assert.ok(cuenta(t) > 0, `falta ${t}`);
    assert.ok(plan.marcas.length >= 60, `marcas: ${plan.marcas.length}`);
    // En q0 se pintan menos marcas que en q2.
    assert.ok(FRACCION_MARCAS[0] < FRACCION_MARCAS[2]);
  });

  it("no tapa la entrada de los garajes ni pisa los umbrales de las puertas", () => {
    for (const semilla of [1, 7, 2026]) {
      const plano = construirPlanoRecinto(EQUIPOS, "williams");
      const plan = planificarCalle(plano, semilla);
      for (const o of plan.objetos) {
        const caja = CAJAS_CALLE[o.tipo];
        if (!caja) continue;
        const b = aabbGirada(o.x, o.z, caja, o.rotY);
        for (const p of plano.puertas) {
          const dentro = p.umbral.x > b.minX - 0.6 && p.umbral.x < b.maxX + 0.6 && p.umbral.z > b.minZ - 0.6 && p.umbral.z < b.maxZ + 0.6;
          assert.ok(!dentro, `${o.tipo} en (${o.x.toFixed(1)}, ${o.z.toFixed(1)}) tapa la puerta ${p.id}`);
        }
      }
    }
  });

  it("con todo bloqueado en la rejilla A* se sigue llegando a todas las puertas", () => {
    for (const semilla of [3, 2026]) {
      const plano = construirPlanoRecinto(EQUIPOS, "alpine");
      const rejilla = crearRejilla(plano.ancho, plano.fondo, 1);
      bloquearRecintoEnRejilla(rejilla, plano);
      for (const o of planificarCalle(plano, semilla).objetos) {
        const caja = CAJAS_CALLE[o.tipo];
        if (caja && o.y === 0) bloquearPieza(rejilla, o.x, o.z, caja, o.rotY, 0.3);
      }
      // D1-D4: peana del coche de exposición, mástiles de las banderas y pilares del arco de entrada
      bloquearDetalles(rejilla, EQUIPOS.length);
      assert.ok(esTransitable(rejilla, plano.avatarInicio.x, plano.avatarInicio.z));
      for (const p of plano.puertas) {
        if (!p.sala) continue;
        assert.ok(buscarCamino(rejilla, plano.avatarInicio, p.umbral).length > 0, `sin camino a ${p.id} (semilla ${semilla})`);
      }
      for (const p of plano.puntosCharla) assert.ok(esTransitable(rejilla, p.x, p.z), `corrillo bloqueado en (${p.x}, ${p.z})`);
    }
  });
});
