// Tests del Bloque 3 de balanceo: túnel de viento (paquetes malos más distinguibles y descarte por defecto),
// aplicación de setup técnico del paddock y rotación LRU de diálogos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_TEAMS, CALENDARS, CIRCUITS, getTrack, useSeason } from "../src/ui/data";
import { newDev, newAeroPlan, aeroPosterior, makeAeroPkg, measurePkg, type AeroPkg } from "../src/sim/development";
import { newWeekend, Weekend } from "../src/sim/weekend";
import { settlePkg } from "../src/ui/tunel";
import { aplicarSetupTecnicoPaddock, CARRERAS_SIN_REPETIR, MEMORIA_DIALOGOS, type Encuentro } from "../src/sim/encuentros";
import { resolverDialogo } from "../src/paddock/dialogos";
import type { SeasonState } from "../src/sim/season";

test("settlePkg descarta por defecto un paquete con medición negativa / probPos < 0,55 y monta uno bueno", () => {
  const mkSeason = (pkg: AeroPkg) => {
    const s: SeasonState = {
      v: 1, playerTeam: "williams", seed: 12, round: 3, weekend: null, rounds: [],
      calendar: [...CALENDARS.corta.ids],
      dev: newDev(40),
    };
    s.dev!.aero = newAeroPlan(40);
    s.dev!.aero.pkgs = [pkg];
    s.weekend = newWeekend(4, CIRCUITS[CALENDARS.corta.ids[3]], BASE_TEAMS, 99, 2027);
    s.weekend.next = 3; // ya en Q
    s.weekend.pkgLaps = { test: 35, other: 15 };
    useSeason(s);
    const wk = new Weekend(s.weekend, getTrack(s.weekend.circuitId), BASE_TEAMS, "williams");
    settlePkg(s, wk);
    return pkg;
  };

  const bad = mkSeason({ period: 0, ready: 3, split: [0.25, 0.25, 0.25, 0.25], atr: 100, expect: 0.12, real: -0.09 });
  const postBad = aeroPosterior(bad);
  assert.ok(postBad.mean <= 0 || postBad.probPos < 0.55, `paquete malo esperado <=0 o probPos<0.55: ${JSON.stringify(postBad)}`);
  assert.equal(bad.montar, false);

  const good = mkSeason({ period: 0, ready: 3, split: [0.25, 0.25, 0.25, 0.25], atr: 100, expect: 0.12, real: 0.14 });
  assert.equal(good.montar, true);
});

test("aplicarSetupTecnicoPaddock aplica vueltas extra una sola vez cuando existe s.weekend", () => {
  const s: SeasonState = {
    v: 1, playerTeam: "williams", seed: 5, round: 1, weekend: null, rounds: [],
    calendar: [...CALENDARS.corta.ids],
    paddock: {
      rondaActual: 1, repPrensa: 50, repRivales: {}, resueltos: {},
      prensaJuevesHecha: false, prensaJuevesFaltaAplicada: false,
      titulares: [], rumores: [], pistasGaraje: [], garajesVistos: [],
      denuncias: [], dialogosUsados: [],
      ajusteTecnico: { ronda: 1, modo: "validar", deltaAgarre: 0, multFiab: 1, vueltasSetup: 6 },
    },
  };
  s.weekend = newWeekend(2, CIRCUITS[CALENDARS.corta.ids[1]], BASE_TEAMS, 77, 2027);
  s.weekend.setup = { opt: { a: 0, r: 0 }, teams: { williams: { za: 1, zr: 1, laps: 2 } }, cars: {} } as any;
  const laps0 = s.weekend.setup!.teams["williams"].laps;

  assert.equal(aplicarSetupTecnicoPaddock(s, s.weekend), true);
  assert.equal(s.weekend.setup!.teams["williams"].laps, laps0 + 6);
  // Segunda llamada es idempotente
  assert.equal(aplicarSetupTecnicoPaddock(s, s.weekend), false);
  assert.equal(s.weekend.setup!.teams["williams"].laps, laps0 + 6);
});

test("MEMORIA_DIALOGOS ampliado y resolverDialogo rota con LRU", () => {
  assert.equal(MEMORIA_DIALOGOS, 260);
  assert.equal(CARRERAS_SIN_REPETIR, 3);

  const enc: Encuentro = {
    id: "enc_lru",
    tipo: "periodista",
    momento: "antes_libres",
    prioridad: 2,
    obligatorio: false,
    icono: "🎤",
    rolNpc: "periodista",
    quien: "Periodista",
    tema: "jueves_expectativas",
    variante: 1,
    contexto: { pilotoPropio: "Carlos Sainz" },
    opciones: [
      { id: "a", claveTexto: "op_a", tono: "diplomatico", efecto: {} },
      { id: "b", claveTexto: "op_b", tono: "cercano", efecto: {} },
    ],
    alIgnorar: {},
  };
  const usados = new Set<string>();
  const vistas: string[] = [];
  for (let i = 0; i < 6; i++) vistas.push(resolverDialogo(enc, usados).linea);
  assert.ok(new Set(vistas).size >= 2, `debe rotar entre varias líneas en vez de repetir siempre la primera: ${vistas.join(" | ")}`);
  // Con LRU, tras agotar las variantes no debería salir la misma frase dos veces seguidas si hay ≥ 2
  let consec = 0;
  for (let i = 1; i < vistas.length; i++) if (vistas[i] === vistas[i - 1]) consec++;
  assert.equal(consec, 0, `no debería repetir la misma frase de forma consecutiva: ${vistas.join(" | ")}`);
});

test("túnel de viento: validar en libres detecta la mayoría de paquetes malos con pocos falsos descartes", () => {
  const plan = newAeroPlan(40);
  let badN = 0, badCaught = 0, goodN = 0, goodDropped = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const p = makeAeroPkg(plan, 0, 24, seed, 95)!;
    p.laps = 36;
    p.otherLaps = 20;
    measurePkg(p, seed);
    const post = aeroPosterior(p);
    const mount = post.mean > 0 && post.probPos >= 0.55;
    if (p.real < -0.02) {
      badN++;
      if (!mount) badCaught++;
    } else if (p.real > p.expect * 0.7) {
      goodN++;
      if (!mount) goodDropped++;
    }
  }
  assert.ok(badN >= 25, `muestra suficiente de paquetes malos: ${badN}`);
  const catchRate = badCaught / badN;
  const falseDrop = goodDropped / goodN;
  assert.ok(catchRate >= 0.5, `debe detectar >= 50 % de paquetes malos al validar: ${(catchRate * 100).toFixed(1)} % (${badCaught}/${badN})`);
  assert.ok(falseDrop < 0.05, `falsos descartes de buenos < 5 %: ${(falseDrop * 100).toFixed(1)} % (${goodDropped}/${goodN})`);
});
