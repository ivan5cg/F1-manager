// El paddock que se monta desde el menú se calcula en una copia: ni la partida ni la parrilla en uso pueden cambiar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { paddockPrevisto } from "../src/ui/hubs";
import { gpSeason, gpWeekend } from "../src/ui/grandPrix";
import * as datos from "../src/ui/data";

const pick = { team: "ferrari", circuit: "spa", sprint: false, tiempo: "seco", year: 2027, semilla: 1234 } as const;

test("calcular el paddock de un gran premio no toca la partida ni la parrilla", () => {
  const s = gpSeason(pick), antes = structuredClone(s), equipos = datos.TEAMS, pilotos = datos.DRIVERS;
  const crea = (x: typeof s) => { x.weekend = gpWeekend(x, datos.circuitOf(x, "spa"), datos.TEAMS); };
  const previsto = paddockPrevisto(s, crea);
  assert.deepEqual(s, antes);
  assert.equal(datos.TEAMS, equipos);
  assert.equal(datos.DRIVERS, pilotos);
  assert.equal(previsto?.equipoJugador, "ferrari");
  // la misma semilla da el mismo paddock: es lo que permite usarlo al entrar
  assert.equal(JSON.stringify(paddockPrevisto(gpSeason(pick), crea)), JSON.stringify(previsto));
});

test("en temporada no se adelanta si antes toca la rueda de prensa", () => {
  const s = { ...gpSeason(pick), gp: undefined, calendar: ["spa", "monza"] };
  const antes = structuredClone(s);
  assert.equal(paddockPrevisto(s), null); // la primera carrera siempre la tiene
  assert.deepEqual(s, antes);
});
