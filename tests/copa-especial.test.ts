// Campeonato a medida: eliminación, rey de la pista, robo de pilotos, traidor, leyendas, cartas y carreras a ciegas.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as datos from "../src/ui/data";
import { copaPickOf } from "../src/ui/copa";
import { crearFinDeSemana } from "../src/ui/salas/comun";
import { acusar, caidosTras, cartasDeRonda, eligeCarta, escalera, LEYENDAS, misPilotos, robables, robar, sinPilotos } from "../src/sim/copaEspecial";
import { mejorCoche, normalizaReglas } from "../src/sim/copa";
import { driverStandings, teamStandings, type SeasonState } from "../src/sim/season";
import { Weekend } from "../src/sim/weekend";
import { abrevs, asiento, corre, falsa, mios, nueva, reglas, ronda } from "./copaComun";

test("reglas que no pueden ir juntas o no caben", () => {
  const r = normalizaReglas(reglas({ rey: true, robo: true, traidor: true, coches: "iguales", eliminacion: 5, descarte: true }), 6);
  assert.deepEqual([r.coches, r.robo, r.traidor, r.descarte, r.eliminacion], ["reales", undefined, undefined, undefined, 5]);
  const una = normalizaReglas(reglas({ rey: true, robo: true, traidor: true, eliminacion: 4, lastre: true }), 1);
  assert.ok(!una.rey && !una.robo && !una.traidor && !una.eliminacion && !una.lastre);
  assert.ok(!normalizaReglas(reglas({ traidor: true }), 2).traidor);
});

test("eliminación: el reparto llega siempre justo a la final, sea cual sea el calendario", () => {
  for (const q of [4, 5, 6]) for (let N = 2; N <= 31; N++) {
    let antes = 0;
    for (let k = 1; k < N; k++) { const c = caidosTras(k, N, 22, q); assert.ok(c >= antes); antes = c; }
    assert.equal(antes, 22 - q);
    assert.equal(caidosTras(N, N, 22, q), 22 - q);
  }
});

test("eliminación: caen los últimos, no vuelven a correr y quedan detrás en la general", () => {
  const s = nueva({ eliminacion: 5, puntos: "victorias" }, 4);
  falsa(s, [0, 1, 2, 3], [20, 21]);
  const e = s.copaEstado!.eliminados;
  assert.equal(e.length, 6);
  assert.ok(e.includes(abrevs(s)[21]) && e.includes(abrevs(s)[20]));
  assert.deepEqual(driverStandings(s, 22).slice(-6).map((x) => abrevs(s)[x.id]).sort(), [...e].sort());
  falsa(s, [0]); falsa(s, [0]);
  assert.equal(22 - s.copaEstado!.eliminados.length, 5);
  datos.useSeason(s); crearFinDeSemana(s);
  const wk = new Weekend(s.weekend!, datos.getTrack(s.weekend!.circuitId), datos.TEAMS, "ferrari");
  assert.equal(wk.grid("RACE").length, 5);
  assert.equal(wk.entrants().length, 5);
  const ses = wk.build("RACE");
  corre(ses);
  assert.equal(ses.results().length, 5);
});

test("eliminación con clasificación: con pocos coches también se corta en cada parte", () => {
  const s = nueva({ eliminacion: 6, inicio: "Q" }, 2);
  falsa(s, [2]);
  datos.useSeason(s); crearFinDeSemana(s);
  const q = new Weekend(s.weekend!, datos.getTrack(s.weekend!.circuitId), datos.TEAMS, "ferrari").build("Q");
  assert.deepEqual(q.parts.map((p) => p.advance), [5, 3, null]);
  corre(q);
  assert.equal(q.results().length, 6);
});

test("rey de la pista: se empieza arriba y cada victoria baja un coche", () => {
  const s = nueva({ rey: true, coches: "iguales" }, 5), esc = escalera(s).map((t) => t.id);
  assert.equal(s.playerTeam, mejorCoche(s.grid!).id);
  falsa(s, mios(s));
  assert.equal(s.playerTeam, esc[1]);
  falsa(s, [], mios(s)); // sin ganar, te quedas
  assert.equal(s.playerTeam, esc[1]);
  falsa(s, mios(s));
  assert.deepEqual([s.playerTeam, s.copaEstado!.victorias], [esc[2], esc.slice(0, 2)]);
  assert.equal(s.rounds[2].miEquipo, esc[1]);
  assert.equal(copaPickOf(s).team, esc[0]);
});

test("robo: al ganar eliges, los puntos se van con el piloto y los del equipo se quedan", () => {
  const s = nueva({ robo: true }, 4), [mio] = misPilotos(s), otro = misPilotos(s)[1];
  falsa(s, [asiento(s, mio.abrev), 0]);
  assert.ok(s.copaEstado!.robo);
  const presa = robables(s)[0], de = presa.t.id;
  const antes = new Map(driverStandings(s, 22).map((x) => [abrevs(s)[x.id], x.points])), eq = teamStandings(s, s.grid!).map((x) => [x.team.id, x.points]);
  robar(s, presa.d.abrev, otro.abrev);
  assert.ok(misPilotos(s).some((d) => d.abrev === presa.d.abrev));
  assert.ok(s.grid!.find((t) => t.id === de)!.pilotos.some((d) => d.abrev === otro.abrev));
  assert.deepEqual(new Map(driverStandings(s, 22).map((x) => [abrevs(s)[x.id], x.points])), antes);
  assert.deepEqual(teamStandings(s, s.grid!).map((x) => [x.team.id, x.points]), eq);
  assert.equal(s.copaEstado!.robo, undefined);
  assert.deepEqual(copaPickOf(s).pilotos, undefined); // se repite como empezó
});

test("robo: si quedas último te quitan al mejor, y nunca sales ganando con el cambio", () => {
  for (const team of datos.BASE_TEAMS_2027.map((t) => t.id)) {
    const z = nueva({ robo: true }, 4, 5, { team }), ritmo = () => misPilotos(z).reduce((a, d) => a + d.ritmo, 0), antes = ritmo();
    falsa(z, [team === "mercedes" ? 4 : 0], mios(z));
    assert.ok(ritmo() < antes || z.copaEstado!.noticias.some((x) => x.icono === "😅"), team);
  }
  const s = nueva({ robo: true }, 4), mejor = misPilotos(s)[0];
  falsa(s, [6], mios(s));
  assert.ok(!misPilotos(s).some((d) => d.abrev === mejor.abrev));
  assert.equal(new Set(abrevs(s)).size, 22);
  falsa(s, [6]); // con uno de los tuyos en mitad de la tabla no pasa nada
  assert.equal(s.copaEstado!.noticias.filter((x) => x.icono === "😱").length, 1);
});

test("traidor: si lo cazas te quedas con el mejor de su equipo; si no, se va con el que firmó y te toca el peor de la parrilla", () => {
  const caza = nueva({ traidor: true }, 5), t = caza.copaEstado!.traidor!, d = caza.grid!.find((x) => x.id === t.destino)!;
  const nivel = d.pilotos.slice().sort((a, b) => b.ritmo - a.ritmo);
  assert.notEqual(t.destino, "ferrari");
  assert.ok(acusar(caza, t.abrev));
  assert.ok(caza.grid!.find((x) => x.id === t.destino)!.pilotos.some((p) => p.abrev === t.abrev));
  assert.ok(misPilotos(caza).some((p) => p.abrev === nivel[0].abrev));
  const s = nueva({ traidor: true }, 5), t2 = s.copaEstado!.traidor!, bueno = misPilotos(s).find((x) => x.abrev !== t2.abrev)!;
  assert.ok(!acusar(s, bueno.abrev));
  for (let i = 0; i < t2.sale; i++) falsa(s, [0, 2, 4, 6, 8, 10]);
  assert.ok(t2.fuera && s.rounds.length < 5);
  assert.ok(s.grid!.find((x) => x.id === t2.destino)!.pilotos.some((p) => p.abrev === t2.abrev));
  assert.ok(misPilotos(s).some((p) => p.abrev === bueno.abrev));
  const nuevo = misPilotos(s).find((p) => p.abrev !== bueno.abrev)!;
  assert.equal(nuevo.ritmo, Math.min(...s.grid!.flatMap((t) => t.pilotos).filter((p) => p.abrev !== bueno.abrev && p.abrev !== t2.abrev).map((p) => p.ritmo)));
  assert.equal(new Set(abrevs(s)).size, 22);
});

test("traidor en pista: se cuela y desobedece bastante más que el inocente, y sin él no cambia nada", () => {
  const suma = { malo: 0, bueno: 0 };
  for (let k = 0; k < 6; k++) {
    const s = nueva({ traidor: true, duracion: 50 }, 5, k * 13 + 1), malo = asiento(s, s.copaEstado!.traidor!.abrev);
    const ses = ronda(s);
    for (const c of ses.cars.filter((x) => x.player)) suma[c.id === malo ? "malo" : "bueno"] += ses.sospechas[c.id]?.fallos ?? 0;
  }
  assert.ok(suma.malo > suma.bueno * 1.5 && suma.malo >= 9, JSON.stringify(suma));
});

test("leyendas: una por equipo, nadie repetido, y el casco y la cara de siempre", async () => {
  const s = nueva({ leyendas: true, coches: "iguales" }, 3);
  assert.equal(new Set(abrevs(s)).size, 22);
  assert.ok(s.grid!.every((t) => t.pilotos.length === 2 && LEYENDAS.includes(t.pilotos[1])));
  const { helmetDesign, driverFlag } = await import("../src/ui/visual");
  assert.deepEqual(helmetDesign("Fernando Alonso 2012"), helmetDesign("Fernando Alonso"));
  assert.equal(driverFlag("Fernando Alonso 2012"), driverFlag("Fernando Alonso"));
  assert.equal(copaPickOf(s).pilotos, undefined);
  ronda(s);
});

test("puntos de cartas: multiplicados y sueltos, para el piloto y para su equipo", () => {
  const s = nueva({}, 3);
  falsa(s, [2]);
  s.rounds[0].multi = { 2: 3 };
  s.rounds[0].bonus = { 2: 10, 0: -5 };
  const de = (id: number) => driverStandings(s, 22).find((x) => x.id === id)!.points;
  assert.deepEqual([de(2), de(0)], [85, 13]);
  assert.equal(teamStandings(s, s.grid!).find((x) => x.team.id === "mercedes")!.points, 13 + 15);
});

test("a ciegas: tus pilotos cuentan cómo van y el resultado es el mismo que mirando", () => {
  const a = nueva({ ciegas: true }, 3), b = nueva({}, 3), ra = ronda(a), rb = ronda(b);
  assert.ok(ra.events.filter((e) => /Creo que voy|Voy primero/.test(e.text)).length >= 4);
  assert.deepEqual(ra.results().map((r) => [r.id, r.time]), rb.results().map((r) => [r.id, r.time]));
});

test("campeonatos enteros con todo mezclado: nadie se pierde y siempre hay final", () => {
  for (let seed = 1; seed <= 4; seed++) {
    const s = nueva({ eliminacion: ([4, 5, 6] as const)[seed % 3], robo: true, traidor: true, cartas: true, leyendas: seed % 2 === 0, lastre: true }, 5, seed * 17);
    while (s.round < 5) {
      const c = sinPilotos(s) ? null : cartasDeRonda(s);
      if (c) eligeCarta(s, c.opciones[seed % 3]);
      const ses = ronda(s);
      assert.equal(ses.cars.length, 22 - (s.rounds.length === 1 ? 0 : caidosTras(s.rounds.length - 1, 5, 22, s.copa!.eliminacion!)));
      if (s.copaEstado!.robo) robar(s, robables(s)[0].d.abrev, misPilotos(s)[1].abrev);
      assert.equal(new Set(abrevs(s)).size, 22);
      const copia = JSON.parse(JSON.stringify(s)) as SeasonState;
      assert.deepEqual(driverStandings(copia, 22), driverStandings(s, 22));
    }
    assert.equal(s.copaEstado!.eliminados.length, 22 - s.copa!.eliminacion!);
    assert.ok(!s.copaEstado!.eliminados.includes(abrevs(s)[driverStandings(s, 22)[0].id]));
  }
});
