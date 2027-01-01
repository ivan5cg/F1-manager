// Cartas de caos del campeonato a medida: el reparto, lo que cambia cada una y una carrera entera con cada carta.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as datos from "../src/ui/data";
import { crearFinDeSemana } from "../src/ui/salas/comun";
import { CARTAS, destapa, reparteCartas } from "../src/sim/cartas";
import { cartasDeRonda, textoCarta } from "../src/sim/copaEspecial";
import { cocheDe } from "../src/sim/copa";
import { Weekend } from "../src/sim/weekend";
import { juega, nueva, ronda } from "./copaComun";

test("cartas: tres de familias distintas, sin repetir las recientes, y las mismas con la misma semilla", () => {
  assert.ok(Object.keys(CARTAS).length >= 30);
  for (let k = 0; k < 300; k++) {
    const a = reparteCartas(k, ["nube", "doble", "polo"], k % 2 === 0, k % 3 === 0);
    assert.deepEqual(a, reparteCartas(k, ["nube", "doble", "polo"], k % 2 === 0, k % 3 === 0));
    assert.equal(new Set(a.map((id) => CARTAS[id].familia)).size, 3);
    assert.ok(!a.includes("nube") && !(k % 2 === 0 && a.some((id) => CARTAS[id].soloReales)));
    assert.ok(CARTAS[destapa(k, false, false)]);
  }
});

test("cartas de parrilla y de coche: hacen lo que dicen", () => {
  const monta = (id: string) => { const s = juega(id); crearFinDeSemana(s); return { s, wk: new Weekend(s.weekend!, datos.getTrack("monza"), datos.TEAMS, s.playerTeam) }; };
  const base = new Weekend((() => { const s = nueva({ parrilla: "sorteo" }, 3); crearFinDeSemana(s); return s.weekend!; })(), datos.getTrack("monza"), datos.TEAMS, "ferrari").grid("RACE");
  assert.deepEqual(monta("reves").wk.grid("RACE"), base.slice().reverse());
  const pole = monta("pole").wk.grid("RACE");
  assert.deepEqual([datos.DRIVERS[pole[0]].team.id, datos.DRIVERS[pole[21]].team.id], ["ferrari", "ferrari"]);
  assert.deepEqual(new Set(monta("remontada").wk.grid("RACE").slice(-2)), new Set([2, 3]));
  for (const id of ["reves", "pole", "bombo", "fondo", "remontada", "espia"]) assert.equal(new Set(monta(id).wk.grid("RACE")).size, 22, id);
  const c = monta("cambiazo"), otro = c.wk.entrants().find((x) => c.s.weekend!.coches![x.team.id] && x.team.id !== "ferrari")!.team;
  const [a, b] = c.wk.entrants().slice(2, 4);
  assert.deepEqual(cocheDe(a.team), cocheDe(datos.TEAMS.find((t) => t.id === otro.id)!));
  assert.equal(a.team, b.team); // compañeros: el mismo objeto
});

test("cada carta se corre entera, y la lluvia, el coche de seguridad y la roja llegan cuando toca", () => {
  for (const id of Object.keys(CARTAS)) {
    const s = juega(id, 7, id === "nube" || id === "diluvio" ? { duracion: 100 } : {});
    assert.ok(!/\{/.test(textoCarta(s, id)), id);
    const ses = ronda(s), hay = (f: RegExp) => ses.events.some((e) => e.kind === "control" && f.test(e.text)); // (`flagLog` no apunta la bandera con la que acaba la carrera)
    if (id === "safety" || id === "sprintfinal") assert.ok(hay(/COCHE DE SEGURIDAD — restos en la pista/), id);
    if (id === "roja") assert.ok(ses.stats.red > 0 && ses.events.some((e) => /BANDERA ROJA — restos/.test(e.text)), id);
    if (id === "virtual") assert.ok(hay(/COCHE DE SEGURIDAD VIRTUAL — restos en la pista/), id);
    if (id === "nube" || id === "diluvio") assert.ok(ses.cars.some((c) => c.usedCompounds.has("I") || c.usedCompounds.has("W")), id);
    if (id === "expres") assert.ok(ses.laps < 20);
    if (id === "apuesta" || id === "duelo") assert.ok(s.rounds[0].bonus, id);
    if (id === "tapada") assert.ok(s.copaEstado!.noticias.some((x) => x.icono === "🃏"));
    assert.equal(cartasDeRonda(s)!.opciones.includes(id), false, id);
  }
});

