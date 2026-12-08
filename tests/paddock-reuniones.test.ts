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

import { encuentrosDe } from "../src/sim/encuentros";
import { resolverDialogo, replicaDe } from "../src/paddock/dialogos";

describe("Paddock · J7 · invitados VIP", () => {
  const st = (circuitId: string) => ({ circuitId, results: {} }) as unknown as import("../src/sim/weekend").WeekendState;

  it("viene un invitado el domingo antes de la carrera, y solo entonces", () => {
    for (const m of ["jueves", "antes_libres", "despues_libres", "antes_clasi", "despues_clasi", "despues_carrera"] as const) {
      assert.ok(!encuentrosDe(temporada(), m, 3, EQUIPOS).some((e) => e.tipo === "invitado_vip"), m);
    }
    const vip = encuentrosDe(temporada(), "antes_carrera", 3, EQUIPOS, st("monaco")).filter((e) => e.tipo === "invitado_vip");
    assert.equal(vip.length, 1);
    assert.equal(vip[0].rolNpc, "vip");
    assert.equal(vip[0].obligatorio, false);
  });

  it("el tipo de invitado depende del circuito y no lleva nombres de personas reales", () => {
    const tema = (c: string) => encuentrosDe(temporada(), "antes_carrera", 3, EQUIPOS, st(c)).find((e) => e.tipo === "invitado_vip")!.tema;
    assert.equal(tema("monaco"), "vip_estrella");
    assert.equal(tema("silverstone"), "vip_leyenda");
    assert.equal(tema("madrid"), "vip_deportista");
    for (const c of ["monaco", "silverstone", "madrid", "bahrein"]) {
      const e = encuentrosDe(temporada(), "antes_carrera", 3, EQUIPOS, st(c)).find((x) => x.tipo === "invitado_vip")!;
      assert.ok(!/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(e.quien), `parece un nombre propio: ${e.quien}`);
    }
  });

  it("sin dinero: atenderlo da prensa y moral o un rumor; darle plantón, titular y prensa −3", () => {
    const e = encuentrosDe(temporada(), "antes_carrera", 3, EQUIPOS, st("silverstone")).find((x) => x.tipo === "invitado_vip")!;
    const garaje = e.opciones.find((o) => o.id === "garaje")!;
    assert.ok((garaje.efecto.repPrensa ?? 0) > 0 && garaje.efecto.moral);
    const contactos = e.opciones.find((o) => o.id === "contactos")!;
    assert.ok(contactos.efecto.rumor, "contactos deja un rumor de mercado");
    assert.equal(e.alIgnorar.repPrensa, -3);
    assert.ok(e.alIgnorar.titular);
    const d = resolverDialogo(e, new Set());
    assert.ok(d.linea.length > 20);
    e.opciones.forEach((_, i) => assert.ok(replicaDe(e, i)));
    assert.ok(replicaDe(e, -1));
    assert.ok(/[A-Z]/.test(replicaDe(e, e.opciones.indexOf(contactos))!), "la réplica de contactos nombra al piloto");
  });
});
