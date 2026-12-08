import { describe, it } from "node:test";
import assert from "node:assert/strict";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import type { WeekendState } from "../src/sim/weekend";
import { moralOf } from "../src/sim/morale";
import {
  MORAL_ANIMAR_MECANICOS,
  MORAL_CHARLA_PILOTO,
  RIESGO_CORRILLO,
  RIESGO_FOTO,
  VUELTAS_CHARLA_INGENIERO,
  animarMecanicos,
  asegurarEstadoPaddock,
  charlarConIngeniero,
  charlarConPiloto,
  escucharCorrillo,
  fotografiarCocheRival,
} from "../src/sim/encuentros";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;
const MI = EQUIPOS.find((t) => t.id === "ferrari")!;
const RIVAL = EQUIPOS.find((t) => t.id === "mclaren")!;

function temporada(round = 2): SeasonState {
  return { v: 1, playerTeam: MI.id, seed: 42, round, weekend: null, rounds: [], grid: EQUIPOS } as SeasonState;
}

function finde(locked = false): WeekendState {
  return {
    setup: {
      opt: { a: 0.5, r: -0.3 },
      teams: { [MI.id]: { za: 1, zr: -1, laps: 0 } },
      cars: {},
      locked: locked ? { 0: { a: 0, r: 0 } } : undefined,
    },
  } as unknown as WeekendState;
}

describe("Paddock · J5 · charlar con tu gente", () => {
  it("el ingeniero afina el reglaje una vez por momento y no con el parque cerrado", () => {
    const s = temporada();
    const st = finde();
    const r1 = charlarConIngeniero(s, MI, st, "antes_libres");
    assert.equal(r1.hecha, true);
    assert.equal(st.setup!.teams[MI.id].laps, VUELTAS_CHARLA_INGENIERO);
    assert.equal(charlarConIngeniero(s, MI, st, "antes_libres").hecha, false, "dos veces en el mismo momento, no");
    assert.equal(st.setup!.teams[MI.id].laps, VUELTAS_CHARLA_INGENIERO);
    charlarConIngeniero(s, MI, st, "despues_libres");
    assert.equal(st.setup!.teams[MI.id].laps, VUELTAS_CHARLA_INGENIERO * 2, "en otro momento, sí");

    const cerrado = finde(true);
    charlarConIngeniero(temporada(), MI, cerrado, "antes_carrera");
    assert.equal(cerrado.setup!.teams[MI.id].laps, 0, "con el parque cerrado no toca el reglaje");
  });

  it("animar a los mecánicos sube la moral de tus dos pilotos una vez por ronda", () => {
    const s = temporada();
    const [a, b] = MI.pilotos;
    const ma = moralOf(s, a.nombre);
    const mb = moralOf(s, b.nombre);
    assert.equal(animarMecanicos(s, MI).hecha, true);
    assert.equal(moralOf(s, a.nombre), ma + MORAL_ANIMAR_MECANICOS);
    assert.equal(moralOf(s, b.nombre), mb + MORAL_ANIMAR_MECANICOS);
    assert.equal(animarMecanicos(s, MI).hecha, false);
    assert.equal(moralOf(s, a.nombre), ma + MORAL_ANIMAR_MECANICOS);
  });

  it("hablar con un piloto: +2 de moral una vez por ronda y piloto; en la ronda siguiente, otra vez", () => {
    const s = temporada();
    const [a, b] = MI.pilotos;
    const m0 = moralOf(s, a.nombre);
    assert.equal(charlarConPiloto(s, MI, 0).hecha, true);
    assert.equal(charlarConPiloto(s, MI, 0).hecha, false);
    assert.equal(moralOf(s, a.nombre), m0 + MORAL_CHARLA_PILOTO);
    assert.equal(charlarConPiloto(s, MI, 1).hecha, true, "el otro piloto es otra charla");
    assert.ok(moralOf(s, b.nombre) > 0);
    s.round = 3;
    asegurarEstadoPaddock(s);
    assert.equal(charlarConPiloto(s, MI, 0).hecha, true, "nueva ronda, nueva charla");
  });
});

describe("Paddock · J5 · espiar", () => {
  it("escuchar un corrillo es determinista y, si te pillan, baja la reputación con ese rival", () => {
    const a = temporada();
    const b = temporada();
    const ra = escucharCorrillo(a, MI, RIVAL, 7, "antes_clasi");
    const rb = escucharCorrillo(b, MI, RIVAL, 7, "antes_clasi");
    assert.deepEqual(ra, rb);
    assert.equal(escucharCorrillo(a, MI, RIVAL, 7, "antes_clasi").hecha, false, "una vez por ronda y equipo");
    if (ra.pillado) assert.equal(a.paddock!.repRivales[RIVAL.id], 47);
    else assert.equal(a.paddock!.notasEspionaje!.length, 1);
  });

  it("los riesgos rondan lo previsto (30 % en corrillos y 40 % en fotos)", () => {
    let pilladosC = 0;
    let pilladosF = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      if (escucharCorrillo(temporada(), MI, RIVAL, 1000 + i, "antes_libres").pillado) pilladosC++;
      if (fotografiarCocheRival(temporada(), MI, RIVAL, 1000 + i, "antes_libres").pillado) pilladosF++;
    }
    assert.ok(Math.abs(pilladosC / N - RIESGO_CORRILLO) < 0.07, `corrillos: ${pilladosC / N}`);
    assert.ok(Math.abs(pilladosF / N - RIESGO_FOTO) < 0.07, `fotos: ${pilladosF / N}`);
  });

  it("una foto que sale bien deja una pista fiable que sustituye a la de asomarse", () => {
    for (let semilla = 1; semilla < 50; semilla++) {
      const s = temporada();
      asegurarEstadoPaddock(s).pistasGaraje.push({
        ronda: 2, equipoId: RIVAL.id, equipoNombre: RIVAL.nombre, ritmoEstimado: 0, reglajeEstimado: "equilibrado", error: 0.5, fiable: false, nota: "vieja",
      });
      const r = fotografiarCocheRival(s, MI, RIVAL, semilla, "antes_libres");
      if (r.pillado) {
        assert.ok(s.paddock!.repRivales[RIVAL.id] <= 45);
        continue;
      }
      const pistas = s.paddock!.pistasGaraje.filter((p) => p.equipoId === RIVAL.id);
      assert.equal(pistas.length, 1);
      assert.equal(pistas[0].fiable, true);
      assert.ok(pistas[0].error < 0.3);
      return;
    }
    assert.fail("ninguna foto salió bien en 49 semillas");
  });
});
