// Tests del Bloque 1 de balanceo: normalización de resistencia, carLevel, ritmo de desarrollo IA,
// redondeo de devBonus, y recalibrado de moral y reputación de prensa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_TEAMS_2027, CALENDARS, useSeason } from "../src/ui/data";
import { buildInitial2027Season, buildNextSeason } from "../src/ui/nextSeason";
import { normalizeGridScale } from "../src/sim/career";
import { carLevel, applyGridDev, rivalDevAt } from "../src/sim/development";
import { moraleAfterRace, moralOf } from "../src/sim/morale";
import { asegurarEstadoPaddock, evaluarPromesasTrasCarrera } from "../src/sim/encuentros";
import type { ResultRow, TeamDef } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";

test("normalizeGridScale re-centra resistencia sin alterar diferencias entre equipos", () => {
  const sunk: TeamDef[] = BASE_TEAMS_2027.map((t, i) => ({
    ...t,
    resistencia: -6.0 - i * 0.15,
  }));
  const refAg = BASE_TEAMS_2027.reduce((a, t) => a + t.agarre, 0) / BASE_TEAMS_2027.length;
  const refPot = BASE_TEAMS_2027.reduce((a, t) => a + t.potencia, 0) / BASE_TEAMS_2027.length;
  const refRes = BASE_TEAMS_2027.reduce((a, t) => a + t.resistencia, 0) / BASE_TEAMS_2027.length;
  const diffBefore = sunk[0].resistencia - sunk[1].resistencia;

  const norm = normalizeGridScale(sunk, refAg, refPot, refRes);
  const meanAfter = norm.reduce((a, t) => a + t.resistencia, 0) / norm.length;
  const diffAfter = norm[0].resistencia - norm[1].resistencia;

  assert.ok(meanAfter > -1.0, `media resistencia debe re-centrarse cerca de ref (${refRes}): ${meanAfter}`);
  assert.ok(Math.abs(diffAfter - diffBefore) < 0.02, `no debe alterar huecos: ${diffBefore} vs ${diffAfter}`);
});

test("carLevel da peso moderado (0,12) a resistencia y no infla coches con mal agarre", () => {
  const base = BASE_TEAMS_2027[0];
  const lessDrag = { ...base, resistencia: base.resistencia - 5 };
  const diff = carLevel(lessDrag) - carLevel(base);
  assert.ok(Math.abs(diff - 0.6) < 0.01, `5 puntos de drag deben aportar 0.6 a carLevel, obtenido ${diff}`);
});

test("applyGridDev mejora resistencia de rivales durante la temporada", () => {
  const dev = rivalDevAt(BASE_TEAMS_2027, 42, 12, 24);
  const sample = dev.get("mercedes")!;
  assert.ok(sample.aero > 0 && sample.drag > 0, `rival debe ganar aero y drag: aero=${sample.aero}, drag=${sample.drag}`);
  const after = applyGridDev(BASE_TEAMS_2027, 42, 12, 24, "ferrari");
  const merc0 = BASE_TEAMS_2027.find((t) => t.id === "mercedes")!;
  const merc1 = after.find((t) => t.id === "mercedes")!;
  assert.ok(merc1.resistencia < merc0.resistencia, `resistencia IA debe mejorar: ${merc0.resistencia} → ${merc1.resistencia}`);
});

test("devBonus queda redondeado a décimas sin ruido de coma flotante", () => {
  const s = buildInitial2027Season("alpine", 606, "corta");
  useSeason(s);
  s.round = s.calendar!.length;
  const next = buildNextSeason(s, [{ keep: true }, { keep: true }]);
  assert.equal(next.devBonus, Math.round((next.devBonus ?? 0) * 10) / 10);
});

test("moraleAfterRace castiga quedar muy por debajo de lo esperado y el paddock enfría repPrensa", () => {
  const s: SeasonState = {
    v: 1, playerTeam: "mercedes", seed: 1, round: 0, weekend: null, rounds: [],
    calendar: [...CALENDARS.corta.ids],
    moral: { "Piloto A": 90, "Piloto B": 60 },
  };
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: i, status: "fin" })) as unknown as ResultRow[];
  // Piloto A espera P1 (expect=1) y acaba P9 (p > expect + 3)
  moraleAfterRace(s, rows, [{ id: 8, nombre: "Piloto A" }, { id: 0, nombre: "Piloto B" }], [], 1);
  assert.ok(moralOf(s, "Piloto A") < 85, `moral debe bajar fuerte por quedar P9 esperando P1: ${moralOf(s, "Piloto A")}`);

  // Enfriamiento de repPrensa al cambiar de ronda
  s.paddock = {
    rondaActual: 0, repPrensa: 90, repRivales: {}, resueltos: {},
    prensaJuevesHecha: false, prensaJuevesFaltaAplicada: false,
    titulares: [], rumores: [], pistasGaraje: [], garajesVistos: [],
    denuncias: [], dialogosUsados: [],
    promesas: [{ id: "p1", ronda: 0, tipo: "podio", origen: "prensa", estado: "pendiente" }],
  };
  // Promesa rota castiga fuerte moral (-8 equipo) y repPrensa (-9)
  evaluarPromesasTrasCarrera(s, rows, [{ id: 8, nombre: "Piloto A" }, { id: 9, nombre: "Piloto B" }]);
  assert.equal(s.paddock.repPrensa, 81);
  // Al avanzar a ronda 1 se enfría hacia 50
  s.round = 1;
  asegurarEstadoPaddock(s);
  assert.ok(s.paddock.repPrensa < 81, `repPrensa debe enfriarse al cambiar de ronda: ${s.paddock.repPrensa}`);
});
