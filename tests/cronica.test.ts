// Crónica del gran premio y de la temporada (PLAN-PADDOCK-GP.md, fase 2): hechos de sesión, hilos de temporada,
// carácter de cada circuito y mundo de fuera.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import type { ResultRow, TeamDef } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";
import type { SeatAt } from "../src/sim/hitos";
import {
  actualizarCronica,
  hechosDelFinde,
  hilosAbiertos,
  hilosAhora,
  mundoDeFuera,
  rasgosCircuito,
  type ContextoCronica,
  type Hecho,
} from "../src/sim/cronica";

const teams = JSON.parse(readFileSync("data/equipos-2026.json", "utf8")).equipos as TeamDef[];
const seats = teams.flatMap((t) => t.pilotos.map((d) => ({ d, t })));
const EQUIPO = "ferrari";
const at: SeatAt = (_r, seat) => ({ nombre: seats[seat].d.nombre, equipo: seats[seat].t.nombre, mine: seats[seat].t.id === EQUIPO, debut: seats[seat].d.debut });
const MIOS = seats.map((x, i) => ({ x, i })).filter(({ x }) => x.t.id === EQUIPO).map(({ i }) => i); // [2, 3]
const LEC = seats[MIOS[0]].d.nombre, HAM = seats[MIOS[1]].d.nombre;
const limpio = (t: string) => t.length > 5 && !/undefined|NaN|null/.test(t);

test("cada circuito tiene su carácter, sin datos que falten", () => {
  const ids = readdirSync("data/circuitos").filter((f) => f.endsWith(".json") && !f.startsWith("LICENCIA"));
  assert.ok(ids.length >= 31);
  for (const f of ids) {
    const r = rasgosCircuito(JSON.parse(readFileSync(`data/circuitos/${f}`, "utf8")));
    assert.ok(r.frases.length >= 1 && r.frases.every(limpio), `${f}: ${r.frases.join(" · ")}`);
    assert.ok(r.lema, `${f}: tiene lema en data/cronica-circuitos.json`);
  }
  const mon = rasgosCircuito(JSON.parse(readFileSync("data/circuitos/monaco.json", "utf8")));
  assert.equal(mon.callejero, true);
  assert.equal(mon.adelantar, "muy_dificil");
});

test("la clasificación y la carrera dejan sus hechos en el fin de semana", () => {
  const def = JSON.parse(readFileSync("data/circuitos/silverstone.json", "utf8"));
  const track = buildTrack(def);
  const st = newWeekend(def.ronda, def, teams, 5);
  const wk = new Weekend(st, track, teams, EQUIPO);
  st.next = wk.sessions().indexOf("Q");
  for (const k of ["Q", "RACE"] as const) {
    const s = wk.build(k);
    s.autoPlayers = true;
    while (!s.finished && s.wall < 4 * 3600) s.step();
    wk.finish(s);
  }
  const q = st.hechos?.Q ?? [], race = st.hechos?.RACE ?? [];
  assert.ok(q.some((h) => h.tipo === "pole" || h.tipo === "pole_rival"), "la pole");
  assert.ok(q.some((h) => h.tipo === "companero"), "las décimas entre compañeros");
  for (const nombre of [LEC, HAM]) {
    assert.ok(race.some((h) => h.piloto === nombre && ["victoria", "podio", "puntos", "fuera_puntos", "abandono"].includes(h.tipo)), `el resultado de ${nombre}`);
  }
  const todos = hechosDelFinde(st.hechos);
  assert.ok(todos.every((h) => limpio(h.texto) && h.peso > 0 && h.peso <= 1), "textos completos y pesos de 0 a 1");
  assert.ok(todos.filter((h) => h.mio).every((h) => !h.piloto || [LEC, HAM].includes(h.piloto)), "los hechos tuyos son de tus pilotos");
});

/** Una carrera con tu mejor coche en `pos` (y el otro detrás) y el resto por orden de asiento. */
function carrera(round: number, posLec: number, posHam: number, otros?: { lec?: "out" }): { round: number; circuitId: string; race: ResultRow[] } {
  const ids = seats.map((_, i) => i).filter((i) => !MIOS.includes(i));
  const orden: number[] = [];
  for (let p = 1; p <= seats.length; p++) {
    if (p === posLec) orden.push(MIOS[0]);
    else if (p === posHam) orden.push(MIOS[1]);
    else orden.push(ids.shift()!);
  }
  const race = orden.map((id, i) => ({ id, pos: i + 1, best: 90, time: 5400 + i, laps: 57, status: id === MIOS[0] && otros?.lec === "out" ? "out" : "fin", stops: 1, grid: i + 1 }) as ResultRow);
  return { round, circuitId: "monza", race };
}

const ctx = (extra: Partial<ContextoCronica> = {}): ContextoCronica => ({ at, bandera: (n) => (n === LEC ? "🇲🇨" : "🇬🇧"), siguiente: null, esperado: 3, ...extra });

test("los hilos salen de la temporada: pique, contrato, promesa, pieza, racha, GP de casa y primera victoria", () => {
  const s = {
    v: 1, playerTeam: EQUIPO, seed: 1, year: 2026, round: 4, weekend: null,
    rounds: [carrera(1, 2, 6), carrera(2, 3, 5), carrera(3, 2, 4), carrera(4, 3, 7)],
    rivals: [{ a: LEC, b: HAM, k: 0.45 }, { a: HAM, b: seats[0].d.nombre, k: 0.5 }],
    contracts: { [LEC]: 2026, [HAM]: 2027 },
    paddock: { promesas: [{ id: "p1", ronda: 3, tipo: "podio", origen: "prensa", estado: "pendiente" }] },
    dev: { budget: 10, parts: [
      { id: 1, area: "aero", size: 2, cost: 5, ordered: 2, ready: 4, expect: 1, real: 1 },
      { id: 2, area: "motor", size: 1, cost: 3, ordered: 0, ready: 3, expect: 1, real: 0.4 },
    ] },
  } as unknown as SeasonState;
  const hilos = hilosAhora(s, ctx({ siguiente: { id: "monaco", bandera: "🇲🇨", gp: "Gran Premio de Mónaco" } }));
  const tipos = new Set(hilos.map((h) => h.tipo));
  for (const t of ["pique_companeros", "pique_rival", "contrato", "promesa", "pieza_en_camino", "pieza_no_rinde", "racha_buena", "gp_casa", "primera_victoria"] as const)
    assert.ok(tipos.has(t), `falta el hilo «${t}»: ${[...tipos].join(", ")}`);
  assert.ok(hilos.every((h) => limpio(h.ultimo) && h.intensidad > 0 && h.intensidad <= 1));
  assert.equal(hilos.find((h) => h.tipo === "pieza_en_camino")!.datos.faltan, 0, "la pieza llega para la próxima");
});

test("los hilos conservan cuándo empezaron y se cierran cuando se acaban", () => {
  const s = { v: 1, playerTeam: EQUIPO, seed: 1, year: 2026, round: 1, weekend: null, rounds: [carrera(1, 4, 9)], rivals: [{ a: LEC, b: HAM, k: 0.4 }] } as unknown as SeasonState;
  const hecho: Hecho = { tipo: "podio", sesion: "RACE", piloto: LEC, mio: true, peso: 0.8, texto: "Leclerc, 3.º: podio." };
  actualizarCronica(s, [hecho], ctx());
  const pique = hilosAbiertos(s).find((h) => h.tipo === "pique_companeros")!;
  assert.equal(pique.desde, 1);
  assert.equal(s.cronica!.rondas[0].hechos[0].texto, hecho.texto, "guarda lo destacado del gran premio");
  // otra carrera con el pique vivo: sigue siendo el mismo hilo
  s.rounds.push(carrera(2, 5, 8)); s.round = 2;
  actualizarCronica(s, [], ctx());
  assert.equal(hilosAbiertos(s).find((h) => h.tipo === "pique_companeros")!.desde, 1);
  // se apaga la rivalidad: el hilo se cierra con su frase
  s.rivals = [{ a: LEC, b: HAM, k: 0.1 }];
  s.rounds.push(carrera(3, 6, 7)); s.round = 3;
  actualizarCronica(s, [], ctx());
  assert.ok(!hilosAbiertos(s).some((h) => h.tipo === "pique_companeros"));
  const cerrado = s.cronica!.hilos.find((h) => h.tipo === "pique_companeros")!;
  assert.equal(cerrado.hasta, 2);
  assert.match(cerrado.ultimo, /hacha/);
  assert.equal(s.cronica!.rondas.length, 3);
});

test("mala racha y el mundo de fuera", () => {
  const s = {
    v: 1, playerTeam: EQUIPO, seed: 1, year: 2026, round: 3, weekend: null,
    rounds: [carrera(1, 12, 15), carrera(2, 14, 16, { lec: "out" }), carrera(3, 11, 13)],
    gridPens: [{ nombre: "Max Verstappen", places: 5, why: "unidad de potencia fuera del cupo" }],
  } as unknown as SeasonState;
  assert.ok(hilosAhora(s, ctx()).some((h) => h.tipo === "racha_mala"));
  const niveles = (r: number) => ({ mclaren: { nombre: "McLaren", nivel: r >= 3 ? 1.2 : 1.0 } });
  const m = mundoDeFuera(s, ctx({ niveles }));
  assert.ok(m.some((x) => /ganó la última carrera/.test(x.texto)));
  assert.ok(m.some((x) => /Verstappen saldrá 5 puestos atrás/.test(x.texto)));
  assert.ok(m.some((x) => /McLaren trae mejoras/.test(x.texto)));
});
