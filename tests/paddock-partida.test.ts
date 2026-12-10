import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { construirPlanoRecinto } from "../src/paddock/mundo";
import { PlanificadorAgenda } from "../src/paddock/agenda";
import { construirContextoPartida, tonoDe, type TonoPartida } from "../src/paddock/partida";

const EQUIPOS = [
  { id: "mercedes", nombre: "Mercedes", color: "#00d7b6" },
  { id: "ferrari", nombre: "Ferrari", color: "#e3261c" },
  { id: "redbull", nombre: "Red Bull", color: "#2246a8" },
  { id: "mclaren", nombre: "McLaren", color: "#ff8000" },
  { id: "alpine", nombre: "Alpine", color: "#0090ff" },
];
const PLANO = construirPlanoRecinto(EQUIPOS, "alpine");

describe("Paddock · P2 · la partida en el paddock", () => {
  it("el tono sale de la última carrera, lo esperado y la moral", () => {
    assert.equal(tonoDe(1, 5, 70), "euforia");
    assert.equal(tonoDe(3, 5, 70), "bien");
    assert.equal(tonoDe(8, 5, 70), "normal"); // 5.º de constructores: se espera hasta el 11.º
    assert.equal(tonoDe(6, 1, 70), "mal"); // el líder no puede acabar 6.º
    assert.equal(tonoDe(null, 3, 70), "mal"); // ninguno acabó
    assert.equal(tonoDe(null, 3, 25), "crisis"); // y la moral está por los suelos
    assert.equal(tonoDe(undefined, 0, 70), "normal"); // aún no hay carreras
    assert.equal(tonoDe(4, 1, 70), "bien"); // el líder con un resultado normal sigue bien
  });

  it("resume el mundial: tu puesto, el líder y el rival directo", () => {
    const c = construirContextoPartida({
      rondas: 4,
      pilotos: [{ nombre: "A", equipoId: "mercedes", puntos: 90 }],
      constructores: EQUIPOS.map((e, i) => ({ equipoId: e.id, nombre: e.nombre, color: e.color, puntos: 200 - i * 30 })),
      equipoJugador: "redbull",
      ultimaCarrera: { gp: "GP", ganador: "A", ganadorEquipoId: "mercedes", mejorPropio: 2 },
      moral: [{ nombre: "X", moral: 70 }],
    });
    assert.equal(c.posicionPropia, 3);
    assert.equal(c.liderEquipoId, "mercedes");
    assert.equal(c.rivalEquipoId, "ferrari");
    assert.equal(c.tono, "bien");
  });

  it("con noticia en tu equipo, la prensa hace guardia en tu garaje; sin ella, apenas", () => {
    const enGaraje = (tono: TonoPartida) => {
      const ag = new PlanificadorAgenda({ momento: "antes_carrera", semilla: 7, lluvia: false, plano: PLANO, equipoJugador: "alpine", tono });
      let n = 0;
      for (let id = 1; id <= 60; id++) {
        for (let k = 0; k < 4; k++) if (ag.siguienteDestino(id, "periodista").zona === "prensa_garaje_jugador") n++;
      }
      return n;
    };
    const euforia = enGaraje("euforia");
    const normal = enGaraje("normal");
    assert.ok(euforia > normal * 2, `euforia ${euforia} frente a normal ${normal}`);
    assert.ok(enGaraje("crisis") > normal * 2);
  });
});
