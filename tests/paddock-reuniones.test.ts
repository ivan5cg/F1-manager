import { describe, it } from "node:test";
import assert from "node:assert/strict";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import { moralOf } from "../src/sim/morale";
import { RIESGO_FILTRACION_REUNION, asegurarEstadoPaddock, citarParaTantear } from "../src/sim/encuentros";
import { factorClausulaTanteo, tanteosVivos } from "../src/paddock/mercado";
import { construirPlanoRecinto, bloquearRecintoEnRejilla } from "../src/paddock/mundo";
import { crearRejilla, buscarCamino } from "../src/paddock/navegacion";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;
const MI = EQUIPOS.find((t) => t.id === "ferrari")!;
const RIVAL = EQUIPOS.find((t) => t.id === "mclaren")!;
const PILOTO = RIVAL.pilotos[0].nombre;

function temporada(round = 3): SeasonState {
  return { v: 1, playerTeam: MI.id, seed: 9, round, weekend: null, rounds: [], grid: EQUIPOS } as SeasonState;
}

describe("Paddock · J6 · reuniones discretas de mercado", () => {
  it("citar a un piloto rival sube su interés y lo deja tanteado; una reunión por ronda", () => {
    const s = temporada();
    const r = citarParaTantear(s, MI, RIVAL, PILOTO, 5, "despues_libres");
    assert.equal(r.hecha, true);
    assert.equal(r.interesAntes, 40);
    assert.ok(r.interesDespues! > 40 && r.interesDespues! <= 70);
    const t = tanteosVivos(s.paddock!.rumores).get(PILOTO);
    assert.equal(t?.estado, "tanteado");
    assert.equal(t?.interes, r.interesDespues);
    const otra = citarParaTantear(s, MI, RIVAL, RIVAL.pilotos[1].nombre, 5, "despues_clasi");
    assert.equal(otra.hecha, false, "solo una reunión por fin de semana");
    s.round = 4;
    asegurarEstadoPaddock(s);
    const sig = citarParaTantear(s, MI, RIVAL, PILOTO, 5, "despues_libres");
    assert.equal(sig.hecha, true, "en la ronda siguiente, otra");
    assert.equal(sig.interesAntes, r.interesDespues, "el interés se acumula");
  });

  it("es determinista y rechaza a un piloto que no corre en ese equipo", () => {
    assert.deepEqual(
      citarParaTantear(temporada(), MI, RIVAL, PILOTO, 77, "jueves"),
      citarParaTantear(temporada(), MI, RIVAL, PILOTO, 77, "jueves"),
    );
    assert.equal(citarParaTantear(temporada(), MI, RIVAL, MI.pilotos[0].nombre, 1, "jueves").hecha, false);
  });

  it("se filtra más o menos una de cada cuatro veces, con su coste", () => {
    let filtradas = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const s = temporada();
      const r = citarParaTantear(s, MI, RIVAL, PILOTO, 500 + i, "antes_clasi");
      if (r.filtrada) {
        filtradas++;
        assert.equal(s.paddock!.repRivales[RIVAL.id], 46);
        assert.equal(moralOf(s, MI.pilotos[0].nombre), moralOf(temporada(), MI.pilotos[0].nombre) - 2);
        assert.ok(s.paddock!.titulares.some((x) => x.includes("Reunión secreta")));
      }
    }
    assert.ok(Math.abs(filtradas / N - RIESGO_FILTRACION_REUNION) < 0.07, `filtradas: ${filtradas / N}`);
  });

  it("la cláusula baja solo si lo tanteaste y quiere venir", () => {
    assert.equal(factorClausulaTanteo(undefined), 1);
    assert.equal(factorClausulaTanteo({ estado: "rumor", interes: 95 }), 1);
    assert.equal(factorClausulaTanteo({ estado: "tanteado", interes: 60 }), 1);
    assert.equal(factorClausulaTanteo({ estado: "tanteado", interes: 70 }), 0.8);
    assert.equal(factorClausulaTanteo({ estado: "tanteado", interes: 85 }), 0.6);
  });

  it("el rincón discreto existe y se llega andando desde el inicio", () => {
    const plano = construirPlanoRecinto(EQUIPOS.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color })), MI.id);
    const rincon = plano.puertas.find((p) => p.reunion);
    assert.ok(rincon, "falta el rincón discreto");
    const rejilla = crearRejilla(plano.ancho, plano.fondo, 1);
    bloquearRecintoEnRejilla(rejilla, plano);
    assert.ok(buscarCamino(rejilla, plano.avatarInicio, rincon!.umbral).length > 0);
  });
});
