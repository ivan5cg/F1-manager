// Campeonato a medida: reglas, puntos, parrillas, sesiones y partidas guardadas por modo.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as datos from "../src/ui/data";
import { copaSeason, copaPickOf, fichaPalmares } from "../src/ui/copa";
import { crearFinDeSemana } from "../src/ui/salas/comun";
import * as store from "../src/ui/store";
import { CAOS, PUNTOS, igualarCoches, lastreDe, mejorCoche, mezclarPilotos } from "../src/sim/copa";
import { driverStandings, teamStandings, puntosExtra } from "../src/sim/season";
import { carLevel } from "../src/sim/development";
import { Weekend, sessionsOf } from "../src/sim/weekend";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { montarReunion } from "../src/sim/reunion";
import type { CopaPick } from "../src/ui/copa";
import type { ReglasCopa } from "../src/sim/copa";
import type { ResultRow } from "../src/sim/sessionMeta";

// (los módulos solo miran localStorage al usarlo, ya con esto puesto)
const caja = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => caja.get(k) ?? null, setItem: (k: string, v: string) => void caja.set(k, v), removeItem: (k: string) => void caja.delete(k) } });
const reglas = (x: Partial<ReglasCopa> = {}): ReglasCopa => ({ nombre: "Prueba", puntos: "actual", coches: "reales", parrilla: "clasificacion", tiempo: "seco", inicio: "libres", ...x });
const pick = (x: Partial<ReglasCopa> = {}, carreras: CopaPick["carreras"] = [{ id: "spa", sprint: false }, { id: "fuji", sprint: true }, { id: "monza", sprint: false }]): CopaPick => ({ team: "ferrari", year: 2027, carreras, reglas: reglas(x) });
const filas = (ids: number[], rapido = -1): ResultRow[] => ids.map((id, i) => ({ id, pos: i + 1, best: id === rapido ? 80 : 90, time: 0, laps: 50, status: "fin", stops: 1 }) as ResultRow);
const orden = (primero: number) => [primero, ...Array.from({ length: 22 }, (_, i) => i).filter((i) => i !== primero)];
const finde = (s: ReturnType<typeof copaSeason>) => { datos.useSeason(s); crearFinDeSemana(s); return s.weekend!; };

test("coches iguales: todos con el mejor, sin tocar los datos reales ni lo que es del equipo", () => {
  for (const base of [datos.BASE_TEAMS, datos.BASE_TEAMS_2027]) {
    const antes = structuredClone(base), m = mejorCoche(base), g = igualarCoches(base);
    assert.equal(m.id, "mercedes");
    assert.ok(g.every((t) => carLevel(t) === carLevel(m) && t.fiabilidad === m.fiabilidad && t.aireSucio === m.aireSucio));
    assert.deepEqual(g.map((t) => [t.boxes, t.estrategia, t.pilotos]), base.map((t) => [t.boxes, t.estrategia, t.pilotos]));
    assert.deepEqual(base, antes);
  }
});

test("los coches no cambian de una carrera a otra y se puede repetir el mismo campeonato", () => {
  const s = copaSeason(pick({ coches: "iguales" }), 5);
  assert.deepEqual(datos.gridOf(s, 0).teams, datos.gridOf(s, 2).teams);
  assert.deepEqual(copaPickOf(s), pick({ coches: "iguales" }));
});

test("cada opción quita sus sesiones y el formato sprint vale en cualquier circuito", () => {
  const ver = (x: Partial<ReglasCopa>, ronda = 0) => { const s = copaSeason(pick(x), 5); s.round = ronda; return sessionsOf(finde(s)).join(); };
  assert.equal(ver({}), "FP1,FP2,FP3,Q,RACE");
  assert.equal(ver({}, 1), "FP1,SQ,SPRINT,Q,RACE");
  assert.equal(ver({ inicio: "Q" }, 1), "SQ,SPRINT,Q,RACE");
  assert.equal(ver({ inicio: "RACE" }), "RACE");
  assert.equal(ver({ inicio: "RACE" }, 1), "SPRINT,RACE");
  assert.equal(ver({ parrilla: "invertida" }), "FP1,FP2,FP3,RACE");
});

test("parrilla invertida: al revés que la general; por sorteo: repetible y distinta cada carrera", () => {
  const s = copaSeason(pick({ parrilla: "invertida", inicio: "Q" }), 5);
  s.rounds.push({ round: 1, circuitId: "spa", race: filas(orden(7)) });
  s.round = 2;
  const wk = new Weekend(finde(s), datos.getTrack("monza"), datos.TEAMS, "ferrari");
  assert.deepEqual(wk.grid("RACE"), driverStandings(s, 22).map((x) => x.id).reverse());
  assert.equal(wk.grid("RACE")[21], 7);
  assert.ok(Object.values(s.weekend!.sets).flat().every((x) => !x.reservedQ3));
  const sorteo = (ronda: number) => { const z = copaSeason(pick({ parrilla: "sorteo" }), 9); z.round = ronda; return finde(z).parrillas!.RACE!; };
  assert.deepEqual(sorteo(0), sorteo(0));
  assert.notDeepEqual(sorteo(0), sorteo(2));
  assert.equal(new Set(sorteo(0)).size, 22);
});

test("puntos: tabla elegida, final doble, pole, vuelta rápida y descarte", () => {
  const s = copaSeason(pick({ puntos: "p1991", finalDoble: true, pole: true, vueltaRapida: true, descarte: true }), 5);
  s.round = 2;
  const st = finde(s);
  assert.deepEqual(st.puntos!.RACE, [20, 12, 8, 6, 4, 2]);
  assert.deepEqual(st.puntos!.SPRINT, [3, 2, 1]);
  const T = PUNTOS.p1991.carrera, r = (round: number, gana: number) => ({ round, circuitId: "spa", q: filas(orden(3)), race: filas(orden(gana), 4), raceTable: T });
  s.rounds = [r(1, 0), r(2, 0)];
  assert.deepEqual(puntosExtra(s, s.rounds[0]).map((x) => x.id), [3, 4]);
  const de = (id: number) => driverStandings(s, 22).find((x) => x.id === id)!.points;
  assert.equal(de(0), 20);
  assert.equal(de(3), 2 * (3 + 1)); // cuarto y la pole
  s.rounds.push(r(3, 9)); // 0 acaba segundo (6): es su peor fin de semana
  assert.equal(de(0), 20);
  assert.equal(de(9), 10);
  assert.equal(teamStandings(s, datos.TEAMS).reduce((a, x) => a + x.points, 0), 3 * (26 + 2)); // al equipo no se le descarta nada
  assert.equal(fichaPalmares(s).campeon, datos.DRIVERS[0].d.nombre);
});

test("sin clasificación no hay punto por la pole, ni descarte con dos carreras", () => {
  const c = copaSeason(pick({ parrilla: "sorteo", pole: true, descarte: true }, [{ id: "spa", sprint: false }, { id: "monza", sprint: false }])).copa!;
  assert.ok(!c.pole && !c.descarte);
});

test("una sprint y una carrera de verdad reparten los puntos elegidos, y una acortada solo una parte", () => {
  const s = copaSeason(pick({ puntos: "todos", inicio: "RACE", parrilla: "sorteo" }, [{ id: "spielberg", sprint: true }]), 5);
  const wk = new Weekend(finde(s), datos.getTrack("spielberg"), datos.TEAMS, "ferrari");
  for (const k of ["SPRINT", "RACE"] as const) {
    const ses = wk.build(k);
    ses.autoPlayers = true;
    assert.equal(ses.puestosConPuntos(), k === "RACE" ? 22 : 11);
    while (!ses.finished && ses.wall < 4 * 3600) ses.step();
    assert.ok(ses.finished);
    wk.finish(ses);
    assert.deepEqual(wk.st.scoring![k], PUNTOS.todos[k === "RACE" ? "carrera" : "sprint"]);
    if (k === "RACE") {
      ses.shortened = { ...(ses.shortened ?? {}), laps: Math.round(ses.laps * 0.6), order: [] } as unknown as typeof ses.shortened;
      ses.greenLeaderLaps = 10;
      assert.equal(ses.pointsTable()![0], Math.ceil((30 * 19) / 25));
      assert.equal(ses.pointsTable()!.length, 22);
    }
  }
  assert.equal(wk.nextKind(), null);
});

test("pilotos mezclados: se cambian de equipo, se recuerdan al repetir y una lista mala no rompe nada", () => {
  const base = datos.BASE_TEAMS_2027, ids = base.flatMap((t) => t.pilotos.map((d) => d.abrev)), otro = [ids[21], ...ids.slice(1, 21), ids[0]];
  const s = copaSeason({ ...pick(), pilotos: otro }, 5);
  datos.useSeason(s);
  assert.deepEqual(datos.DRIVERS.map((d) => d.d.abrev), otro);
  assert.equal(datos.DRIVERS[0].team.id, base[0].id);
  assert.deepEqual(copaPickOf(s).pilotos, otro);
  assert.equal(copaPickOf(copaSeason(pick(), 5)).pilotos, undefined);
  for (const mala of [[], ids.slice(1), ids.map(() => ids[0]), ["XXX", ...ids.slice(1)]]) assert.equal(mezclarPilotos(base, mala), base);
});

test("lastre de éxito: los siete primeros con puntos, y nada en la primera carrera", () => {
  const s = copaSeason(pick({ lastre: true, puntos: "p1991" }), 5);
  assert.deepEqual(finde(s).lastre, {});
  s.rounds.push({ round: 1, circuitId: "spa", race: filas(orden(7)), raceTable: PUNTOS.p1991.carrera });
  s.round = 1; s.weekend = null;
  assert.deepEqual(finde(s).lastre, { 7: 10, 0: 8, 1: 6, 2: 4, 3: 3, 4: 2 }); // solo puntúan seis
  assert.deepEqual(lastreDe(copaSeason(pick()), 22), {});
});

test("tiempo sorpresa y caos: repetibles con la misma semilla", () => {
  const dias = (seed: number) => finde(copaSeason(pick({ tiempo: "sorpresa" }), seed)).days.map((d) => d.scenario).join();
  assert.equal(dias(3), dias(3));
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => dias(i))).size === 3);
  assert.deepEqual(finde(copaSeason(pick({ caos: "mucho" }), 5)).caos, CAOS.mucho);
  assert.equal(finde(copaSeason(pick({ caos: "normal" }), 5)).caos, undefined);
});

test("al 25 % se corre un cuarto, sin obligación de dos compuestos, y una sesión a medias se retoma igual", () => {
  const s = copaSeason(pick({ duracion: 25, inicio: "RACE", lastre: true, caos: "poco" }, [{ id: "monza", sprint: true }]), 5);
  const st = finde(s), wk = new Weekend(st, datos.getTrack("monza"), datos.TEAMS, "ferrari");
  assert.equal(wk.vueltasDe("SPRINT"), 5);
  st.next = 1;
  const ses = wk.build("RACE");
  ses.autoPlayers = true;
  assert.equal(ses.laps, 13);
  const mesa = montarReunion(st, datos.getTrack("monza"), datos.TEAMS, "ferrari")!;
  for (const p of mesa.datos.pilotos) assert.equal(p.opciones[p.recomendada].stops, 0, "el estratega no manda parar sin necesidad");
  while (ses.leaderLap < 4) ses.step();
  const snap = parseSnapshot(snapshotSession(ses, st))!;
  const otra = new Weekend(snap.weekend, datos.getTrack("monza"), datos.TEAMS, "ferrari").restore(snap);
  for (const x of [ses, otra]) while (!x.finished && x.wall < 2 * 3600) x.step();
  assert.deepEqual(otra.results().map((r) => [r.id, r.time]), ses.results().map((r) => [r.id, r.time]));
  assert.ok(ses.results().every((r) => r.status !== "dsq"));
  assert.ok(ses.results().filter((r) => r.stops === 0).length > 10, "sin parada obligatoria");
});

test("dos partidas por modo, las claves de siempre y la tercera temporada antigua", () => {
  caja.clear();
  const s = copaSeason(pick(), 5), guarda = (n: number) => { store.setActiveSlot(n); store.saveSeason(s); };
  for (const n of [1, 3, 0, 10, 20, 21]) guarda(n);
  for (const k of ["muro-temporada-2026", "muro-temporada-2026-3", "muro-gp-temporada", "muro-gp-temporada-2", "muro-copa-temporada", "muro-copa-temporada-2"]) assert.ok(caja.has(k), k);
  assert.deepEqual(store.partidasGuardadas().map((x) => x.slot), [1, 3, 20, 21, 0, 10]);
  assert.deepEqual(store.huecosDe("temporada").map((x) => [x.slot, !!x.season]), [[1, true], [2, false]]);
  store.deleteSlot(3);
  assert.ok(!store.partidasGuardadas().some((x) => x.slot === 3));
  assert.equal(store.getActiveSlot(), 21);
});
