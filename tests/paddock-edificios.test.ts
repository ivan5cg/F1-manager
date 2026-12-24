// Fachadas del paddock construidas en el juego (edificios3d.ts): no invaden el paso y caben en el presupuesto del móvil.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import paddockJson from "../data/paddock.json";
import equiposJson from "../data/equipos-2026.json";
import { bloquearRecintoEnRejilla, construirPlanoRecinto, murosDeBoxes } from "../src/paddock/mundo";
import { buscarCamino, crearRejilla } from "../src/paddock/navegacion";
import { ESTILOS_FACHADA, esEdificioPropio, estiloDe, mideEdificio, puertaDe } from "../src/paddock/edificios3d";

const equipos = equiposJson.equipos;
const sitios = [...paddockJson.hospitalities, ...paddockJson.edificios, paddockJson.camionPlantilla as unknown as { clave: string; caja: number[][] }].filter((s) => esEdificioPropio(s.clave));
const edificio = (s: { clave: string }, equipoId = "mclaren") => ({ id: s.clave, clave: s.clave, x: 0, z: 0, rotY: 0, equipoId, nombre: "Equipo", color: "#ff8000", color2: "#111111" });

describe("Edificios del paddock", () => {
  it("son las hospitalities, la sala de prensa, dirección de carrera, el quiosco, el centro médico, la carpa y el camión", () => assert.equal(sitios.length, paddockJson.hospitalities.length + 5 + 1));

  it("con cualquier estilo, no salen de la huella que respeta la navegación", () => {
    const porEstilo = ESTILOS_FACHADA.map((e) => equipos.find((q) => estiloDe(q.id) === e)!.id);
    for (const s of sitios) for (const id of porEstilo) {
      const { caja, paso } = mideEdificio(edificio(s, id), true), [lo, hi] = s.caja;
      const nota = `${s.clave} ${estiloDe(id)}: ${JSON.stringify(paso)}`;
      assert.ok(paso.min.x > lo[0] - 0.45 && paso.max.x < hi[0] + 0.45, nota);
      assert.ok(paso.max.z < Math.max(hi[2], puertaDe(s.clave).z) + 0.65 && paso.min.z > lo[2] - 0.55, nota);
      assert.ok(caja.min.y >= -0.01 && caja.max.x < hi[0] + 0.7, nota);
    }
  });

  it("todos juntos caben en 85.000 triángulos, y en calidad baja son menos", () => {
    const todos = [...sitios, ...Array(4).fill({ clave: "exterior/camion_equipo" }), ...Array(paddockJson.garajes.maxEquipos).fill({ clave: "plaza/garaje" }), ...Array(paddockJson.garajes.maxEquipos).fill({ clave: "plaza/muro" })];
    const suma = (fino: boolean) => todos.reduce((n, s) => n + mideEdificio(edificio(s), fino).triangulos, 0);
    assert.ok(suma(true) < 85000, String(suma(true)));
    assert.ok(suma(false) < suma(true) * 0.85, `${suma(false)} de ${suma(true)}`);
  });

  it("el muro de boxes deja paso por el pit lane", () => {
    const equiposMundo = equipos.map((e, i) => ({ id: e.id, nombre: e.nombre, color: e.color, posicion: i + 1 }));
    const plano = construirPlanoRecinto(equiposMundo as never, "ferrari"), muros = murosDeBoxes(plano), rejilla = crearRejilla(plano.ancho, plano.fondo, 1);
    bloquearRecintoEnRejilla(rejilla, plano);
    assert.equal(muros.length, 11);
    for (const m of muros) assert.ok(m.z < -57 && m.z > -59.5, String(m.z));
    // de punta a punta de la calle de boxes, por delante de los garajes
    assert.ok(buscarCamino(rejilla, { x: -70, z: -53 }, { x: 70, z: -53 }).length > 0);
  });

  it("cada equipo tiene siempre el mismo estilo y se usan los cuatro", () => {
    assert.equal(new Set(equipos.map((e) => estiloDe(e.id))).size, 4);
    assert.equal(estiloDe("mi-equipo"), estiloDe("mi-equipo"));
  });
});
