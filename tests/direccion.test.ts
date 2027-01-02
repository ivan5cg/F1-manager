// Dirección de carrera (bloque 8 de PLAN-REALISMO-EN-PISTA.md): dónde se para el coche y qué hay que hacer para despejar
// la pista deciden la bandera y lo que dura; con dos incidentes no se quita una protección que siga haciendo falta.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import type { Car, Session } from "../src/sim/session";

function lista(id = "silverstone"): Session {
  const s = benchRace(id, 5);
  while (s.leaderLap < 4 || s.flag !== "green") s.step();
  return s;
}
/** Pone el coche en el metro `p` de la vuelta en la que va. */
function aqui(s: Session, c: Car, p: number) {
  const x = Math.floor(c.s / s.L) * s.L + p;
  c.s = x; c.msK = Math.floor(x / s.L) * s.N + s.msIndexAt(x);
}
/** Un punto en curva con mucha escapatoria y otro sin ella (curva ciega, contra el muro). */
function puntos(s: Session) {
  const tr = s.track;
  let abierto = -1, ciego = -1;
  for (let i = 0; i < tr.runoff.length; i++) {
    if (Math.abs(tr.curv[i]) < 0.004) continue;
    if (abierto < 0 && tr.runoff[i] >= 25) abierto = i;
    if (ciego < 0 && tr.runoff[i] < 3) ciego = i;
  }
  return { abierto: abierto * tr.ds, ciego: ciego * tr.ds };
}

test("la misma avería junto a una apertura y en una curva ciega", () => {
  const s = lista();
  const { abierto, ciego } = puntos(s);
  assert.ok(abierto >= 0 && ciego >= 0, "hay de los dos sitios");
  const c = s.cars.find((x) => x.loc === "track")!;
  aqui(s, c, abierto);
  const a = s.incidentSite(c, "failure", 0.5);
  aqui(s, c, ciego);
  const b = s.incidentSite(c, "failure", 0.5);
  assert.equal(a.blocks, false, "junto a una apertura se aparta de la trazada");
  assert.equal(b.blocks, true, "contra el muro se queda en la trazada");
  const total = (x: typeof a) => x.tasks.reduce((k, t) => k + t.secs, 0);
  assert.ok(total(b) > total(a) + 60, `retirarlo cuesta más en la curva ciega (${total(a)} frente a ${total(b)} s)`);
  assert.match(b.tasks[0].what, /grúa/);
  // un golpe fuerte contra el muro: también hay que reparar las barreras
  assert.ok(s.incidentSite(c, "crash", 0.8).tasks.some((t) => /barreras/.test(t.what)));
});

test("con el coche en la trazada no bastan las amarillas, y la bandera guarda su causa", () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = benchRace("silverstone", seed);
    while (s.leaderLap < 4 || s.flag !== "green") s.step();
    const c = s.cars.find((x) => x.loc === "track")!;
    aqui(s, c, puntos(s).ciego);
    s.retire(c, "avería (prueba)", 0.5, "failure");
    const f = s.flag as string;
    assert.ok(f === "vsc" || f === "sc" || f === "red", `semilla ${seed}: ${f}`);
    const e = s.flagLog[s.flagLog.length - 1];
    assert.ok(e && e.cause.includes(c.d.abrev) && e.blocks && e.tasks.length > 0, JSON.stringify(e));
    // se cierra en el registro al volver la verde, y no antes de acabar las tareas
    const t0 = s.t;
    while ((s.flag as string) !== "green" && s.t - t0 < 3000) s.step();
    assert.ok(e.t1 !== undefined && e.t1 - e.t0 >= e.tasks.reduce((k, t) => k + t.secs, 0) - 1, `semilla ${seed}: ${e.flag} de ${e.t0.toFixed(0)} a ${e.t1?.toFixed(0)} s`);
  }
});

test("el virtual dura lo que las tareas; otro virtual encima lo alarga", () => {
  const s = lista();
  s.deploy("vsc", "prueba", 0.5, 200);
  const t0 = s.t;
  s.deploy("vsc", "otra", 0.5, 300); // otro incidente con más trabajo
  while (s.flag === "vsc" && s.t - t0 < 1000) s.step();
  const d = s.t - t0;
  assert.ok(d >= 60 + 300 - 1 && d < 60 + 300 + 60, `duró ${d.toFixed(0)} s`);
});

test("dos incidentes con el coche de seguridad: no se retira mientras haga falta, y se escala del virtual", () => {
  const s = lista();
  s.deploy("vsc", "avería", 0.4, 100);
  assert.equal(s.flag, "vsc");
  s.deploy("sc", "accidente", 0.8, 150);
  assert.equal(s.flag, "sc", "del virtual al coche de seguridad");
  const n0 = s.scLapsLeft;
  s.deploy("sc", "otro accidente", 0.8, 600);
  assert.ok(s.scLapsLeft > n0, `más vueltas con el segundo incidente (${n0} → ${s.scLapsLeft})`);
  // con tareas pendientes en pista, no entra
  s.clearAt = s.t + 2000;
  const t0 = s.t;
  let entra = false;
  while (s.t - t0 < 900 && s.flag === "sc") { s.step(); if (s.flag === "sc_in" as string) entra = true; }
  assert.equal(entra, false, "no se retira con tareas para más de una vuelta");
});

test("con el coche de seguridad y pista libre se va a por el grupo, salvo en la doble amarilla del incidente", () => {
  const s = lista();
  while (s.leaderLap < 12 || s.flag !== "green") s.step();
  s.deploy("sc", "accidente", 0.8, 500);
  const N = s.N, vref = s.track.vref;
  const zona = s.msIndexAt(vref.indexOf(Math.max(...vref)) * s.track.ds);
  s.yellows = [{ ms: zona, until: s.t + 900, double: true }];
  const t0 = s.t;
  const libre = [0, 0], grupo = [0, 0]; // metros y segundos
  let enZona = 0, muestras = 0, juntos = -1;
  while (s.t - t0 < 700 && (s.flag as string) === "sc" && juntos < 0) {
    s.step();
    const pista = s.cars.filter((c) => c.loc === "track");
    const solos = pista.filter((c) => c.id !== s.leaderId && !c.unlap && !c.slowPuncture && !c.tyres?.punctured && c.followGap > 3);
    for (const c of solos) {
      const d = Math.abs(((s.msIndexAt(c.s) - zona + N * 1.5) % N) - N / 2);
      // al desplegar el SC, un coche que ya iba a fondo dentro de la zona necesita ~1,2 s para frenar a SC_BRAKE
      if (d === 0 && s.t - t0 > 3) { enZona = Math.max(enZona, c.v); muestras++; } else if (d > 1) { libre[0] += c.v; libre[1]++; }
    }
    grupo[0] += s.carById(s.leaderId).v; grupo[1]++;
    if (s.t - t0 > 60 && !solos.length && pista.length === s.cars.filter((c) => c.loc !== "out").length) juntos = s.t - t0;
  }
  const vl = libre[0] / libre[1], vg = grupo[0] / grupo[1];
  assert.ok(vl > vg * 1.12, `con pista libre van bastante más deprisa que el líder (${(vl * 3.6).toFixed(0)} frente a ${(vg * 3.6).toFixed(0)} km/h)`);
  assert.ok(muestras > 0 && enZona <= s.neutralCap.sc * 1.05, `en la doble amarilla, sin pasar del ritmo del grupo (${(enZona * 3.6).toFixed(0)} km/h)`);
  assert.ok(juntos > 0, "todos alcanzan al grupo");
});
