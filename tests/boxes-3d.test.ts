// Paso por boxes en 3D: el recorrido, las velocidades y las fases (src/ui/map3d/boxes.ts) sobre la simulación de verdad.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CIRCUITS, TEAMS } from "../src/ui/data";
import { buildTrack } from "../src/sim/track";
import { FILA_GARAJES, repartoBoxes } from "../src/sim/cajones";
import { Weekend, newWeekend } from "../src/sim/weekend";
import type { SessionKind } from "../src/sim/session";
import { arrAt, buildTrackData, lateralDe, sitioCoche } from "../src/ui/map3d/trazado";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { MARGEN_BOCA, medirBoca } from "../scripts/reconstruccion/boca";
import { getTrackVisual } from "../src/ui/trackVisuals";
import { avanceSonido, empujadores, enGatos, estadoGato, mecanicos, mecanicosGaraje, ruedaEn, semaforo, sinMorro, tiemposParada } from "../src/ui/map3d/parada";
import { PasoBoxes, T_ESPERA, alzaCalle, calleReal, calleSintetica, crearRecorrido, crearPlan, pistaDe, planoBoxes, cuandoPasa, distanciaCalle, duracion, ejeInterior, enPlan, esperaLibre, estadoSemaforoSalida, parcFermeActivo, planLlegada, planSalida, plazasParcFerme, puntoDe, recorridoDe, seTocan, seguir, top3ParcFerme } from "../src/ui/map3d/boxes";

const IDS = Object.keys(CIRCUITS), N = TEAMS.length;
/** El carril de OSM del circuito, como lo muestrea el mapa. */
function calleOsm(T: any, track: any) {
  // los que rodean una curva por dentro llevan su propio carril (Madrid y Melbourne), como en el mapa
  const pit: number[][] = T.pitInterior ? ejeInterior(T, track).map(([x, z]) => [x + T.cx, T.cy - z]) : T.env.pitPts, acum = [0];
  for (let k = 1; k < pit.length; k++) acum.push(acum[k - 1] + Math.hypot(pit[k][0] - pit[k - 1][0], pit[k][1] - pit[k - 1][1]));
  const total = acum.at(-1)!;
  return calleReal(T, (u, _W, o) => {
    let k = 1; while (k < pit.length - 1 && acum[k] < u * total) k++;
    const f = Math.min(1, (u * total - acum[k - 1]) / (acum[k] - acum[k - 1])), dx = pit[k][0] - pit[k - 1][0], dy = pit[k][1] - pit[k - 1][1], h = Math.hypot(dx, dy);
    const x = pit[k - 1][0] + dx * f, y = pit[k - 1][1] + dy * f;
    let i = 0, d2 = Infinity;
    for (let j = 0; j < track.xs.length; j++) { const q = (track.xs[j] - x) ** 2 + (track.ys[j] - y) ** 2; if (q < d2) { d2 = q; i = j; } }
    return Object.assign(o, { x: x - T.cx, y: 0, z: -(y - T.cy), rx: dy / h, rz: dx / h, s: i * track.ds });
  }, total);
}
/** Circuito con la calle paralela a la recta o, con `mapa`, con el entorno que descarga el juego y el carril que sale de él. */
function monta(id: string, sesion: SessionKind = "RACE", semilla = 42, mapa = false) {
  const def = JSON.parse(JSON.stringify(CIRCUITS[id])), track = buildTrack(def) as any;
  const st = newWeekend(1, def, TEAMS, semilla);
  for (const d of st.days as any[]) d.scenario = "seco";
  const wk = new Weekend(st, track, TEAMS, "-");
  st.next = wk.sessions().indexOf(sesion);
  const sess = wk.build(sesion) as any, T = buildTrackData(track, id, mapa ? JSON.parse(readFileSync(`public/assets/env-tracks/${id}.json`, "utf8")) : null) as any, R = crearRecorrido(T, track, mapa && T.hasRealPit ? calleOsm(T, track) : calleSintetica(T, track));
  const largo = T.L - track.pit.entry + track.pit.exit, hueco = (T.pitBoxB - T.pitBoxA) / N;
  const fracciones = new Map<string, number>(TEAMS.map((t, k) => [t.id, (T.pitBoxA + (k + 0.5) * hueco) / largo]));
  return { track, T, R, sess, st, wk, hueco, fracciones, paso: new PasoBoxes({ T, track, sess, R, fracciones, hueco }) };
}

test("la fila visual conserva los garajes de la simulación salvo ajuste explícito", () => {
  for (const id of IDS) {
    assert.ok(getTrackVisual(id).pitLimites, id + ": faltan las líneas de limitación");
    assert.deepEqual(FILA_GARAJES[id], getTrackVisual(id).pitBoxRange, `${id}: si cambias pitBoxRange, copia el valor en src/sim/cajones.ts (mueve los resultados)`);
    const track = buildTrack(CIRCUITS[id]) as any, T = buildTrackData(track, id, null) as any;
    const visual = getTrackVisual(id).pitBoxVisual;
    if (visual) {
      const dCirc = (a: number, b: number) => Math.min(Math.abs(((a - b) % T.L + T.L) % T.L), Math.abs(((b - a) % T.L + T.L) % T.L));
      assert.ok(dCirc(track.pit.entry + T.pitBoxA, visual[0]) < .01, id);
      assert.ok(dCirc(track.pit.entry + T.pitBoxB, visual[1]) < .01, id);
    } else assert.ok(Math.abs(track.pit.zona.boxA - T.pitBoxA) < 0.01 && Math.abs(track.pit.zona.boxB - T.pitBoxB) < 0.01, id);
  }
});

test("el tiempo del pit-lane se reparte entero y a velocidades creíbles", () => {
  for (const id of IDS) {
    const { pit, length } = buildTrack(CIRCUITS[id]) as any, total = pit.laneLength / pit.limit;
    const r = repartoBoxes(pit.zona, length - pit.entry + pit.exit, total, pit.limit);
    assert.ok(Math.abs(r.entra + (pit.zona.boxB - pit.zona.boxA) / r.v + r.sale - total) < 1e-6, id);
    assert.ok(r.entra > 1 && r.sale > 1, `${id}: ${r.entra.toFixed(1)} / ${r.sale.toFixed(1)} s`);
    assert.ok(r.v / pit.limit > 0.79 && r.v / pit.limit < 1.16, `${id}: ${(r.v * 3.6).toFixed(0)} km/h`);
  }
});

test("el recorrido es continuo, sin quiebros, y pasa por la calle", () => {
  const a: any = {}, b: any = {};
  // los que se juegan con esta calle: los demás llevan la de OSM, y la paralela se pliega en alguna curva (Austin)
  for (const id of ["monaco", "baku", "jeddah", "lasvegas", "interlagos", "yasmarina", "silverstone", "suzuka", "spa"]) {
    const { R, T } = monta(id);
    for (let d = 1; d < R.largo; d++) {
      puntoDe(R, d - 1, R.W, a); puntoDe(R, d, R.W, b);
      const p = Math.hypot(b.x - a.x, b.z - a.z);
      assert.ok(p > 0.5 && p < 1.5, `${id} d=${d}: avanza ${p.toFixed(2)} m`);
    }
    assert.ok(R.lineaEntrada > 0 && R.lineaEntrada < R.dA && R.dB < R.lineaSalida && R.lineaSalida < R.largo, id);
    if (id === "suzuka") assert.ok(R.dSalida - R.lineaSalida > 150, "el semáforo queda antes de la incorporación en la curva 1");
    assert.ok(R.dEntrada < R.dA && R.dA < R.dB && R.dB < R.dSalida && R.dSalida < R.largo, id);
    assert.equal(R.lado, (T.pitInv ? -1 : 1) * T.PS);
    puntoDe(R, (R.dA + R.dB) / 2, R.W, a);
    assert.ok(distanciaCalle(R, a.x, a.z) < 1.1);
    assert.ok(Math.abs(recorridoDe(R, R.sIni - 50) + 50) < 1e-6 && Math.abs(recorridoDe(R, R.sFin + 50) - R.largo - 50) < 1e-3);
  }
});

test("el editor sitúa ambas líneas sobre el recorrido de los coches", () => {
  for (const id of IDS) {
    const { R, T } = monta(id);
    const plano = planoBoxes(R, T.cx, T.cy);
    assert.ok(plano.eje.length > 2 && R.lineaEntrada < R.dA && R.lineaSalida > R.dB, id);
    for (const [i, d] of [R.lineaEntrada, R.lineaSalida].entries()) {
      const [a, b] = plano.lineas[i], q = puntoDe(R, d, R.W, {});
      assert.ok(Math.hypot((a[0] + b[0]) / 2 - T.cx - q.x, (a[1] + b[1]) / 2 - T.cy + q.z) < .001, id);
    }
    if (id === "melbourne") {
      assert.ok(Math.abs(R.sFin - R.posterior - T.L - 158) < 1);
      assert.ok(R.lineaSalida > R.dB && R.lineaSalida < R.dSalida && R.dSalida < R.largo);
    }
  }
});

test("los planes cumplen los tiempos sin aceleraciones imposibles", () => {
  for (const id of IDS) {
    const { paso, sess, R, track } = monta(id), total = track.pit.laneLength / track.pit.limit;
    for (const c of [sess.cars[0], sess.cars.at(-1)]) {
      const dC = paso.cajon(c.team.id), T = sess.tiempoCajon(c), l = planLlegada(paso.M, dC, T, 1, Math.min(R.dEntrada - 300, -10)), s = planSalida(paso.M, dC, total - T, 1);
      // Se permite compensar la longitud visual únicamente si ya se agotó el margen del reloj.
      if (l.crucero > track.pit.limit + .01) assert.ok(l.desvio >= 1.49, id);
      if (s.crucero > track.pit.limit + .01) assert.ok(s.desvio >= 2.09, id);
      assert.ok(l.linea <= R.lineaEntrada && s.linea >= R.lineaSalida, id);
      for (const [plan, linea] of [[l.plan, R.lineaEntrada], [s.plan, R.lineaSalida]] as const) {
        const v = enPlan(plan, cuandoPasa(plan, linea)).v;
        assert.ok(v <= track.pit.limit + .01, `${id} cruza a ${v * 3.6} km/h`);
      }
      assert.ok(Math.abs(enPlan(l.plan, 1e9).d - dC) < 1e-3 && l.plan.v.at(-1) === 0, `${id}: para en su cajón`);
      assert.ok(l.desvio < 1.6 && l.desvio > -0.05, `${id} ${c.team.id}: llega ${l.desvio.toFixed(2)} s tarde`);
      assert.ok(Math.abs(s.desvio) < 2.2, `${id} ${c.team.id}: vuelve a la pista con ${s.desvio.toFixed(2)} s`);
      for (const p of [l.plan, s.plan]) for (let i = 1; i < p.t.length; i++) {
        const a = (p.v[i] - p.v[i - 1]) / Math.max(1e-6, p.t[i] - p.t[i - 1]);
        assert.ok(a < 13 && a > -49, `${id}: ${a.toFixed(0)} m/s²`);
      }
      assert.ok(duracion(l.plan) > 0);
    }
  }
});

test("seguir alcanza al objetivo sin pasarse de aceleración", () => {
  const e = { d: 0, v: 22 }; let obj = 0, antes = e.v;
  for (let t = 0; t < 60; t += 0.05) { obj += 70 * 0.05; seguir(e, { d: obj, v: 70 }, 0.05); assert.ok(Math.abs(e.v - antes) < 2.2); antes = e.v; }
  assert.ok(Math.abs(e.d - obj) < 0.5, `queda a ${(obj - e.d).toFixed(1)} m`);
});

/** Corre la sesión y mide lo que avanza cada coche entre dos pasos mientras está en boxes. */
function sigueBoxes(id: string, sesion: SessionKind, hasta: (s: any) => boolean, prepara?: (s: any) => void) {
  const { sess, paso, R } = monta(id, sesion), antes = new Map<number, any>(), o: any = {};
  let salto = 0, paradas = 0, peor = "", movido = 0;
  for (let n = 0; n < 200000 && !hasta(sess); n++) {
    prepara?.(sess);
    sess.step();
    for (const c of sess.cars) {
      const b = paso.coche(c, c.s, sess.wall, 0), a = antes.get(c.id);
      if (!b || b.pista) { antes.delete(c.id); continue; }
      puntoDe(R, b.d, R.W, o);
      const l = b.lat * R.lado * R.W * o.wr, x = o.x + o.rx * l, z = o.z + o.rz * l;
      if (a && a.cose === b.cose) { const v = Math.hypot(x - a.x, z - a.z) / sess.dt; if (Math.abs(v - a.v) > salto && a.v >= 0) { salto = Math.abs(v - a.v); peor = `${c.d.abrev} ${a.loc}>${c.loc} d=${b.d.toFixed(0)}`; } a.v = v; Object.assign(a, { x, z, loc: c.loc }); }
      else antes.set(c.id, { x, z, v: -1, loc: c.loc, cose: b.cose });
      if (c.pit && b.pf > b.pA + 0.012 && b.pf < b.pB - 0.005) { movido = Math.max(movido, Math.abs(b.v)); paradas++; }
    }
  }
  return { salto, peor, paradas, movido, sess };
}

test("carrera: entra, para quieto y sale sin saltos, también en la cola del compañero", () => {
  for (const id of ["silverstone", "monaco"]) {
    const dobles = new Set<string>();
    let espera = 0;
    const r = sigueBoxes(id, "RACE", (s) => s.leaderLap >= 12, (s) => {
      for (const c of s.cars) if (c.pit?.wait > 0) espera = Math.max(espera, c.pit.wait);
      if (s.leaderLap < 3) return;
      // paran los dos de tres equipos, cada uno cuando van juntos y lejos de la entrada: en una vuelta fija, que coincidan es azar
      for (const { id: equipo } of TEAMS) {
        const par = s.cars.filter((c: any) => c.team.id === equipo), falta = (c: any) => (((s.track.pit.entry - c.s) % s.L) + s.L) % s.L;
        if (dobles.size >= 3 || dobles.has(equipo) || par.some((c: any) => c.loc !== "track" || c.pitRequest || falta(c) < 400) || Math.abs(par[0].s - par[1].s) > 40) continue;
        dobles.add(equipo);
        for (const c of par) c.pitRequest = c.e.sets.find((k: any) => k !== c.tyres && !k.returned && (k.c === "M" || k.c === "H"))!.id;
      }
    });
    assert.ok(r.paradas > 50, `${id}: hay paradas`);
    assert.ok(r.salto < 6, `${id}: salto de ${r.salto.toFixed(1)} m/s (${r.peor})`);
    assert.ok(r.movido < 0.1, `${id}: se mueve en el cajón a ${r.movido.toFixed(2)} m/s`);
    assert.ok(espera > 1, `${id}: alguno espera en la cola (${espera.toFixed(1)} s)`);
  }
});

test("libres: sale del garaje y vuelve a él sin saltos", () => {
  let salen = 0, dentro = 0;
  const r = sigueBoxes("interlagos", "FP1", (s) => s.partT > 1500, (s) => { for (const c of s.cars) { if (c.loc === "lane_out") salen++; if (c.loc === "lane_in") dentro++; } });
  assert.ok(salen > 0 && dentro > 0);
  assert.ok(r.salto < 6, `salto de ${r.salto.toFixed(1)} m/s (${r.peor})`);
});

test("parada: baja de los gatos con las cuatro ruedas puestas y antes de salir", () => {
  for (const [dura, pen, morro] of [[1.9, 0, false], [2.4, 0, false], [7, 0, false], [7.4, 5, false], [10, 0, true], [1.2, 5, false]] as [number, number, boolean][]) {
    const T = tiemposParada(dura, pen, morro, 0.6), que = `${dura} s, sanción ${pen}, morro ${morro}`;
    assert.equal(enGatos(T, 0), 0, que); assert.equal(enGatos(T, dura - 0.1), 0, que);
    assert.equal(semaforo(T, dura - 0.2), "ambar", que); assert.equal(semaforo(T, dura), "verde", que);
    for (let i = 0; i < 4; i++) {
      const r = T.ruedas[i];
      assert.ok(r.every((x, k) => !k || x >= r[k - 1]) && r[0] >= T.empieza && r[4] <= T.baja + 1e-6, `${que}: rueda ${i} ${r.map((x) => x.toFixed(2))}`);
      assert.ok(ruedaEn(T, i, -1, 1).puesta && ruedaEn(T, i, T.baja, 1).puesta && !ruedaEn(T, i, (r[1] + r[3]) / 2, 1).puesta, que);
      assert.ok(enGatos(T, r[1]) > 0.5 || pen > dura, `${que}: quita la rueda sin levantarlo`);
    }
    assert.equal(sinMorro(T, dura - 0.3), false, que);
    assert.ok(avanceSonido(T, T.ruedas[0][0] + 0.01) >= 0.12 && avanceSonido(T, T.ruedas[0][3] + 0.01) >= 0.52);
  }
});

test("parada: nadie en el camino del coche cuando entra ni cuando sale", () => {
  const T = tiemposParada(2.4);
  for (const lado of [1, -1]) {
    // el coche entra y sale en diagonal desde el lado de la calle (el contrario al garaje)
    const cruza = (t: number, x: number, z: number) => {
      const s = t < 0 ? -5 * t * t : t < T.dura ? 0 : 5.5 * (t - T.dura) ** 2, f = Math.min(1, Math.abs(s) / 20), l = -lado * 5.5 * f * f * (3 - 2 * f);
      return Math.abs(x - s) < 2.75 && Math.abs(z - l) < 0.95;
    };
    for (let t = -2.2; t < 6; t += 0.02) {
      if (t > 0 && t < T.dura) continue;
      for (const m of mecanicos(T, t, lado, lado * 7)) assert.ok(!cruza(t, m.x, m.z), `lado ${lado} t=${t.toFixed(2)}: (${m.x.toFixed(1)}, ${m.z.toFixed(1)})`);
    }
    assert.equal(mecanicos(T, -7, lado, lado * 7).length, 0);
    assert.equal(mecanicos(T, 1, lado, lado * 7).length, 17);
  }
});

test("esperaLibre deja pasar a los que vienen y no se mete entre dos si no cabe", () => {
  assert.equal(esperaLibre(0, [], 0.8), 0);
  assert.equal(esperaLibre(0, [[5, 5, 5]], 0.8), 0);
  assert.ok(Math.abs(esperaLibre(0, [[0.3, 0.3, 0.3]], 0.8) - 1.1) < 1e-9);
  assert.ok(Math.abs(esperaLibre(0, [[1.8, 1.8], [0.3, 0.3]], 0.8) - 2.6) < 1e-9);
  // sale delante, pero el otro lo alcanzaría antes del final
  assert.ok(esperaLibre(0, [[2, -1]], 0.8) >= 2.8);
});

test("clasificación: salen todos a la vez y ninguno va encima de otro en la calle", () => {
  const { sess, paso, R } = monta("interlagos", "Q"), solapes = new Set<string>();
  let salen = 0;
  while (sess.partT < 700 && sess.parts.length) {
    sess.step();
    const v = sess.cars.map((c: any) => [c, paso.coche(c, c.s, sess.wall, 0)]).filter(([c, b]: any) => b && !b.pista && b.gar === 0 && c.loc !== "track") as [any, any][];
    salen = Math.max(salen, sess.cars.filter((c: any) => c.loc === "lane_out").length);
    for (const [c, a] of v) for (const [o, b] of v) if (c.id < o.id && Math.abs(a.d - b.d) < 5 && Math.abs(a.lat - b.lat) * R.W < 1.5) solapes.add(`${c.d.abrev}-${o.d.abrev}`);
  }
  assert.ok(salen >= 5, `coinciden ${salen} en la calle`);
  assert.ok(solapes.size <= 1, `se solapan ${[...solapes].join(", ")}`);
});

test("clasificación: en el garaje y en Parc Fermé nadie se mete en otro ni aparece de golpe", () => {
  // (con estas semillas, el compañero salía por donde esperaba el otro y el de la pole cruzaba por encima del segundo)
  for (const [id, semilla] of [["sepang", 42], ["nurburgring", 42], ["monza", 7]] as const) {
    const { sess, paso, R } = monta(id, "Q", semilla), choques = new Set<string>(), antes = new Map<number, { d: number; lat: number }>();
    while (!sess.finished) {
      sess.step();
      const v: any[] = [];
      for (const c of sess.cars) {
        const b = paso.coche(c, c.s, sess.wall, 0), a = antes.get(c.id);
        if (!b || b.pista) { antes.delete(c.id); continue; }
        const m = R.W * R.wr[Math.max(0, Math.min(R.n - 1, Math.round(b.d / R.paso)))];
        if (a && c.loc === "garage") assert.ok(Math.hypot(b.d - a.d, (b.lat - a.lat) * m) < 3, `${id}: ${c.d.abrev} salta en ${sess.wall.toFixed(1)}`);
        antes.set(c.id, { d: b.d, lat: b.lat });
        if (b.gar < 0.98 && c.loc !== "track") v.push({ c, d: b.d, l: b.lat * m, giro: b.giro * R.lado });
      }
      for (let i = 0; i < v.length; i++) for (let k = 0; k < i; k++) if (seTocan(v[i], v[k], 0)) choques.add(`${v[k].c.d.abrev}-${v[i].c.d.abrev}`);
    }
    assert.deepEqual([...choques], [], id);
    const plazas = plazasParcFerme(R), [uno] = top3ParcFerme(sess), cUno = sess.carById(uno);
    let p = paso.coche(cUno, 0, sess.wall, 0)!;
    for (let k = 0; k < 800 && Math.abs(p.d - plazas[0].dCoche) >= 20 && p.gar <= 0.9; k++) {
      sess.wall += sess.dt;
      p = paso.coche(cUno, 0, sess.wall, 0)!;
    }
    assert.ok(Math.abs(p.d - plazas[0].dCoche) < 20 || p.gar > 0.9, `${id}: el de la pole acaba en su plaza o de camino (d=${p.d.toFixed(1)}, plaza=${plazas[0].dCoche.toFixed(1)})`);
  }
});

test("clasificación: en la simulación los coches no van uno encima de otro por la pista", () => {
  let solape = 0, vueltas = 0;
  for (const id of ["monaco", "singapur"]) {
    const { sess } = monta(id, "Q"), L = sess.L;
    while (!sess.finished && sess.t < 9000) {
      sess.step();
      const on = sess.onTrack.filter((c: any) => c.loc === "track");
      for (let i = 0; i < on.length; i++) for (let k = 1; k < Math.min(4, on.length); k++) {
        const b = on[i], a = on[(i - k + on.length) % on.length], hueco = (((a.s - b.s) % L) + L) % L;
        if (hueco < 5.2 && Math.abs(a.lat - b.lat) < 1.85) solape += 0.05;
      }
    }
    vueltas += sess.cars.reduce((n: number, c: any) => n + c.lapTimes.length, 0);
  }
  assert.ok(vueltas > 120, `${vueltas} vueltas`);
  assert.ok(solape < 3, `${solape.toFixed(1)} s solapados`); // eran decenas
});

for (const enPistaS of [false, true]) test(`segunda parada desde metros de ${enPistaS ? "pista" : "calle"}: entra por el carril sin saltar a los garajes`, () => {
  const { R, T, sess, paso } = monta("estambul"), c = sess.cars[0], dt = 0.05, v = 40;
  Object.assign(c, { loc: "track", pitRequest: true, pitHold: false, v });
  let s = R.sIni - 150, w = 100;
  paso.coche(c, s, w, 0);
  // como queda tras una parada: aún «sale» y va 8 m por detrás
  const e = (paso as any).e.get(c.id);
  Object.assign(e, { modo: "sale", enPistaS, d: (enPistaS ? s : recorridoDe(R, s)) - 8, v, dSale: (R.dA + R.dB) / 2, de: "cajon", esq: 0 });
  let antes = recorridoDe(R, s) - 8, dentro = 0;
  while (recorridoDe(R, s) < R.dEntrada - 2) {
    s += v * dt; w += dt;
    const p = paso.coche(c, s, w, 0)!;
    assert.ok(p, "se sigue dibujando desde aquí");
    assert.equal(e.enPistaS, false);
    assert.ok(p.d - antes > 0 && p.d - antes < v * dt * 1.5, `avanza ${(p.d - antes).toFixed(2)} m`);
    antes = p.d;
    if (p.d > 0) { dentro++; assert.ok(Math.abs(p.lat) < 0.3, `a ${p.d.toFixed(0)} m va a ${p.lat.toFixed(2)} del centro del carril`); }
  }
  assert.ok(dentro > 5 && T.L > 0);
});

test("al cambiar de vuelta de referencia tras salir de boxes no se pierde el atajo de la calle", () => {
  const { R, sess, paso } = monta("spa"), c = sess.cars[0], v = 50;
  const s = R.sIni + R.L / 2 - 1;
  Object.assign(c, { loc: "track", pitRequest: null, s, v });
  paso.coche(c, s, 100, 0);
  const e = (paso as any).e.get(c.id);
  Object.assign(e, { modo: "sale", enPistaS: false, d: recorridoDe(R, s) - 12, v, de: "cajon" });
  c.s += v * 0.05;
  const p = paso.coche(c, c.s, 100.05, 0)!;
  assert.ok(p?.pista && Math.abs(p.s - (c.s - 12)) < 0.3);
});

test("bandera roja: el que ya había dejado la calle de su parada entra por el carril, no pegado a los garajes", () => {
  const { R, sess, paso } = monta("barcelona"), c = sess.cars[0], dt = 0.05, v = 30;
  Object.assign(c, { loc: "track", pitRequest: null, v });
  let s = R.sIni - 100, w = 100;
  paso.coche(c, s, w, 0);
  // una vuelta después de su parada todavía «sale», unos metros por detrás de la simulación
  Object.assign((paso as any).e.get(c.id), { modo: "sale", enPistaS: false, d: recorridoDe(R, s) - 8, v, dSale: (R.dA + R.dB) / 2, de: "cajon", esq: 0 });
  c.redQ = { entry: s, at: s + 600, held: false };
  c.s = s;
  let dentro = 0;
  while (recorridoDe(R, s) < R.dA - 80) {
    s += v * dt; w += dt; c.s = s;
    const p = paso.coche(c, s, w, 0);
    if (p && p.d > 0) { dentro++; assert.ok(Math.abs(p.lat) < 0.3, `a ${p.d.toFixed(0)} m va a ${p.lat.toFixed(2)} del centro del carril`); }
  }
  assert.ok(dentro > 5);
});

test("bandera roja: el que ya ha pasado la boca del carril da otra vuelta de verdad y nadie atraviesa el muro", () => {
  // En Mónaco el carril se separa de la pista antes de la línea de entrada de la simulación, y hay un muro en medio.
  const corre = (dibuja: boolean, recarga = false) => {
    let { sess, paso, R, T, track, hueco, fracciones, st, wk } = monta("monaco", "RACE", 42, true);
    const L = sess.L, boca = track.pit.boca, falta = (c: any) => (((track.pit.entry - c.s) % L) + L) % L, coche = (id: number) => sess.cars.find((c: any) => c.id === id);
    const o: any = {}, antes = new Map<number, { x: number; z: number; v: number; pista: boolean }>(), fuera = new Set<number>(), llega = new Map<number, number>();
    let t0 = 0, salto = 0, peor = "", quieto = 0;
    while (!t0 || sess.wall < t0 + 200) {
      if (!t0 && sess.leaderLap >= 4 && sess.flag === "green" && sess.cars.some((c: any) => c.loc === "track" && !c.pitRequest && falta(c) > 15 && falta(c) < 40)) {
        t0 = sess.wall;
        for (const c of sess.cars) if (c.loc === "track" && !c.pitRequest && falta(c) > 0 && falta(c) < boca) fuera.add(c.id);
        sess.redFlag("prueba");
        for (const id of fuera) assert.ok(coche(id).redQ.extra, "la simulación también lo manda a dar otra vuelta");
      }
      sess.step();
      if (recarga && t0 && sess.wall > t0 + 40) {
        // se cierra y se abre a mitad de esa vuelta
        recarga = false;
        sess = wk.restore(parseSnapshot(snapshotSession(sess, st))!) as any;
        for (const id of fuera) assert.ok(coche(id).redQ.extra && !coche(id).redQ.held, "al recargar sigue dando su vuelta");
        paso = new PasoBoxes({ T, track, sess, R, fracciones, hueco });
      }
      for (const c of sess.cars) if (fuera.has(c.id) && c.redQ?.held && !llega.has(c.id)) llega.set(c.id, sess.wall - t0);
      if (dibuja) for (const c of sess.cars) {
        const p = paso.coche(c, c.s, sess.wall, 0);
        if (c.loc !== "track") { antes.delete(c.id); continue; }
        if (p && !p.pista) { puntoDe(R, p.d, R.W, o); const l = p.lat * R.lado * R.W * o.wr; o.x += o.rx * l; o.z += o.rz * l; }
        else { const s = p ? p.s : c.s; sitioCoche(T, s, lateralDe(T, s, arrAt(T, T.line, s), R.W), o); }
        // de la pista al carril, lo que el mapa tendría que coser en unos metros
        const a = antes.get(c.id), v = p ? p.v : c.v, d = a ? Math.hypot(o.x - a.x, o.z - a.z) - Math.max(v, a.v) * sess.dt : 0;
        if (t0 && d > salto) { salto = d; peor = c.d.abrev; }
        // la simulación lo da por parado y aquí sigue rodando
        if (t0 && c.redQ?.held && v > 1) quieto += sess.dt;
        antes.set(c.id, { x: o.x, z: o.z, v, pista: !p || p.pista });
      }
    }
    assert.ok(fuera.size > 0, "alguno había pasado la boca");
    for (const id of fuera) assert.ok(llega.get(id)! > 45, `da la vuelta entera: ${llega.get(id)?.toFixed(0)} s`);
    if (dibuja) {
      assert.ok(salto < 6, `${peor} pasa de la pista al carril de un salto de ${salto.toFixed(1)} m`);
      assert.ok(quieto / sess.cars.length < 5, `la simulación los da por parados y se dibujan rodando ${quieto.toFixed(0)} s`);
      for (const c of sess.cars) if (c.redQ) {
        const e = (paso as any).e.get(c.id);
        assert.ok(c.redQ.held && e.modo === "roja" && e.v < 0.5, `${c.d.abrev} no ha llegado a la fila`);
      }
    }
    return JSON.stringify(sess.cars.map((c: any) => [c.id, c.s, c.v, c.loc, c.redQ, c.lapTimes]));
  };
  const sinDibujo = corre(false);
  assert.equal(corre(true), sinDibujo, "dibujar no cambia la simulación");
  assert.equal(corre(true, true), sinDibujo, "ni cerrar y abrir a mitad de esa vuelta");
});

test("bandera roja: el que va hacia la fila se dibuja en su sitio, el mismo en el que aparece al abrir la partida", () => {
  // (el que ya iba por el carril al salir la bandera sí tiene que ir quedándose atrás: no cuenta)
  let vistos = 0;
  for (const semilla of [9, 12]) {
    const { sess, paso, R, T, track, hueco, fracciones } = monta("monaco", "RACE", semilla, true);
    const dentro = new Map<number, boolean>();
    let t0 = 0;
    while (!t0 || sess.wall < t0 + 90) {
      if (!t0 && sess.leaderLap >= 3 && sess.flag === "green") { t0 = sess.wall; sess.redFlag("prueba"); }
      sess.step();
      const nuevo = t0 && Math.round((sess.wall - t0) / sess.dt) % 20 === 0 ? new PasoBoxes({ T, track, sess, R, fracciones, hueco }) : null;
      for (const c of sess.cars) {
        paso.coche(c, c.s, sess.wall, 0);
        const e = (paso as any).e.get(c.id);
        if (c.redQ && e.modo === "roja" && !dentro.has(c.id)) dentro.set(c.id, e.d > 5);
        if (!nuevo || dentro.get(c.id) !== false || e.modo !== "roja") continue;
        nuevo.coche(c, c.s, sess.wall, 0);
        const x = (nuevo as any).e.get(c.id);
        if (x.modo !== "roja") continue;
        vistos++;
        assert.ok(Math.abs(e.d - x.d) < 2, `semilla ${semilla}, ${c.d.abrev}: desfase de ${(e.d - x.d).toFixed(1)} m respecto a su sitio`);
      }
    }
  }
  assert.ok(vistos > 100, String(vistos));
});

test("bandera roja: la fila se para tras los garajes (`boxes.fila`), no al final de la línea de salida", () => {
  for (const id of IDS) {
    const { sess, track, R } = monta(id), { entry, exit, fila } = track.pit, def = (CIRCUITS[id] as any).boxes.fila;
    assert.equal(fila, def ?? 25, id);
    sess.redFlag("prueba");
    const primero = Math.max(...sess.cars.filter((c: any) => c.redQ).map((c: any) => c.redQ.at - c.redQ.entry));
    assert.ok(Math.abs(primero - (track.length - entry + exit - fila)) < 0.01, `${id}: el primero para a ${primero.toFixed(1)} m de la entrada`);
    // la fila queda después de los garajes y antes de que el carril dibujado vuelva a la pista
    if (def) assert.ok(R.dFila > R.dB - 6 && R.dFila < R.largo - R.posterior, id);
    // si queda mucho más allá, el dibujo la retrasa hasta los garajes y los coches se amontonan en la entrada
    assert.ok(R.dFila - R.dB < 110, `${id}: la fila acaba ${(R.dFila - R.dB).toFixed(0)} m después de los garajes`);
  }
});

test("bandera roja: el que iba a parar y ya va por el carril entra; sin esa distancia, manda la línea", () => {
  for (const [id, boca] of [["monaco", CIRCUITS.monaco.boxes.boca], ["bahrein", 0]] as const) for (const pide of [true, false]) {
    const { sess, track } = monta(id), c = sess.cars[0];
    assert.equal(track.pit.boca, boca);
    while (sess.leaderLap < 2) sess.step();
    c.s = Math.floor(c.s / sess.L) * sess.L + track.pit.entry - 20; c.v = track.pit.limit; c.pitHold = undefined;
    c.pitRequest = pide ? c.e.sets.find((k: any) => k !== c.tyres && !k.returned).id : null;
    sess.redFlag("prueba");
    assert.equal(c.redQ.extra, boca > 20 && !pide, `${id}, ${pide ? "iba a parar" : "seguía en pista"}`);
  }
});

test("bandera roja: en los 12 circuitos con boca, da otra vuelta el que la ha pasado y entra el que aún puede", () => {
  const con = IDS.filter((id) => CIRCUITS[id].boxes.boca);
  assert.equal(con.length, 12);
  for (const id of con) {
    const { sess, track } = monta(id), { entry, boca, limit } = track.pit;
    while (sess.leaderLap < 2) sess.step();
    const [pasa, cabe, para] = sess.cars.filter((c: any) => c.loc === "track");
    for (const [c, m] of [[pasa, boca - 2], [cabe, boca + 2], [para, boca - 2]] as const) {
      c.s = Math.floor(c.s / sess.L) * sess.L + entry - m; c.v = limit; c.pitHold = undefined; c.pitRequest = null;
    }
    para.pitRequest = para.e.sets.find((k: any) => k !== para.tyres && !k.returned).id;
    sess.redFlag("prueba");
    assert.deepEqual([pasa, cabe, para].map((c) => c.redQ.extra), [true, false, false], id);
    // el que da la vuelta no se da por parado hasta que llega
    const t0 = sess.wall;
    while (!cabe.redQ.held || !para.redQ.held) sess.step();
    assert.ok(!pasa.redQ.held, `${id}: aún está dando la vuelta`);
    while (!pasa.redQ.held && sess.wall < t0 + 400) sess.step();
    assert.ok(pasa.redQ.held && sess.wall - t0 > 45, `${id}: llega a los ${(sess.wall - t0).toFixed(0)} s`);
  }
});

test("los 31 circuitos: `boxes.boca` cubre justo el trozo en el que el carril ya va separado, o está apuntado que falta", () => {
  const base = JSON.parse(readFileSync("scripts/reconstruccion/control-base.json", "utf8"));
  for (const id of IDS) {
    const { T, R, track } = monta(id, "RACE", 42, true), mide = medirBoca(T, R, track.pit.entry), { boca } = track.pit;
    if (base[id]?.boca) {
      assert.ok(boca === 0 && Math.abs(mide - base[id].boca) < 3, `${id}: apuntados ${base[id].boca} m sin poner; pone ${boca} y mide ${mide.toFixed(1)}`);
      continue;
    }
    assert.ok(mide <= boca, `${id}: se separa ${mide.toFixed(0)} m antes de la entrada y pone ${boca}`);
    assert.ok(boca <= (mide && mide + MARGEN_BOCA + 6), `${id}: pone ${boca} m, y hasta ${mide.toFixed(0)} aún se cabe`);
  }
});

test("al salir de boxes, la trazada no se recupera en plena horquilla si hay sitio antes", () => {
  for (const id of Object.keys(CIRCUITS)) {
    const { R, track } = monta(id), s1 = R.sFin - R.posterior;
    const curva = (d: number) => Math.abs(track.curv[Math.floor(((s1 + d) % track.length) / track.ds) % track.curv.length]);
    // Si la incorporación visual se adelanta, medir la recuperación desde la salida simulada.
    const hastaSalida = Math.max(0, track.length + track.pit.exit - s1);
    const recuperacion = R.posterior - hastaSalida;
    assert.ok(recuperacion > 80 && recuperacion <= (hastaSalida > 0 ? 142 : 141), `${id}: ${recuperacion} m`);
    if (recuperacion < 138) assert.ok(curva(R.posterior) < 0.015 && curva(hastaSalida + 140) > 0.025, `${id}: solo se acorta para no acabar en la curva`);
  }
});

test("el que una vuelta después de parar no ha alcanzado a la simulación pasa la entrada por la pista", () => {
  const { R, sess, paso } = monta("spielberg"), c = sess.cars[0], dt = 0.05, v = 50;
  Object.assign(c, { loc: "track", pitRequest: null, v });
  let s = R.sIni - 60, w = 100;
  paso.coche(c, s, w, 0);
  Object.assign((paso as any).e.get(c.id), { modo: "sale", enPistaS: false, d: recorridoDe(R, s) - 50, v, dSale: (R.dA + R.dB) / 2, de: "cajon", esq: 0 });
  for (let k = 0; k < 60; k++) {
    s += v * dt; w += dt; c.s = s;
    const p = paso.coche(c, s, w, 0);
    assert.ok(!p || p.pista, `a ${(s - R.sIni).toFixed(0)} m de la entrada va por la calle de boxes`);
  }
});

test("tampoco entra en boxes el que, una vuelta después, va dibujado por delante de la simulación", () => {
  // En Suzuka, un metro de ventaja al llegar a la entrada lo metía en la calle: acababa 900 m por detrás y saltaba a su sitio.
  for (const ventaja of [-3, 1, 4]) {
    const { R, sess, paso } = monta("suzuka"), c = sess.cars[0], dt = 0.05, v = 50;
    Object.assign(c, { loc: "track", pitRequest: null, v });
    let s = R.sIni - 200, w = 100;
    paso.coche(c, s, w, 0);
    Object.assign((paso as any).e.get(c.id), { modo: "sale", enPistaS: false, d: recorridoDe(R, s) + ventaja, v, dSale: (R.dA + R.dB) / 2, de: "cajon", esq: 0 });
    for (let k = 0; k < 200; k++) {
      s += v * dt; w += dt; c.s = s;
      const p = paso.coche(c, s, w, 0);
      assert.ok(!p || (p.pista && Math.abs(p.s - s) < 5), `con ${ventaja} m, a ${(s - R.sIni).toFixed(0)} m de la entrada`);
    }
  }
});

test("el que sale de boxes por detrás de la simulación la alcanza en una recta larga", () => {
  // En Monza se quedaba 100 m atrás toda la carrera: a 300 km/h apenas podía acelerar.
  const { R, sess, paso } = monta("monza"), c = sess.cars[0], dt = 0.05;
  Object.assign(c, { loc: "track", pitRequest: null, v: 60 });
  let s = R.sFin + 200, w = 100, v = 60, p: any;
  paso.coche(c, s, w, 0);
  Object.assign((paso as any).e.get(c.id), { modo: "sale", enPistaS: true, d: s - 100, v, dSale: (R.dA + R.dB) / 2, de: "cajon", esq: 0 });
  for (let k = 0; k < 30 / dt; k++) {
    v = Math.min(95, v + 6 * dt); s += v * dt; w += dt; Object.assign(c, { s, v });
    p = paso.coche(c, s, w, 0);
  }
  assert.ok(!p || s - p.s < 20, `tras 30 s sigue a ${(s - p?.s).toFixed(0)} m`);
});

test("la salida de boxes de Estambul reparte la bajada de la curva 1, y las calles sin rampa excesiva no cambian", () => {
  const rampa = (T: any, track: any) => {
    const R = crearRecorrido(T, track, calleSintetica(T, track)), a: any = {}, b: any = {};
    let peor = 0;
    for (let d = 0; d + 8 < R.largo; d++) peor = Math.max(peor, Math.abs(puntoDe(R, d + 8, R.W, b).y - puntoDe(R, d, R.W, a).y) / 8);
    return peor;
  };
  const { T, track } = monta("estambul"), antes = rampa(T, track);
  (T as any).pitAlza = alzaCalle(T, track);
  assert.ok(antes > 0.15 && rampa(T, track) < 0.1, `de ${antes.toFixed(3)} a ${rampa(T, track).toFixed(3)}`);
  for (const s of [track.pit.entry + T.pitBoxA + 5, track.pit.entry + T.pitBoxB - 5]) assert.equal((T as any).pitAlza[Math.floor((s % T.L) / T.ds)], 0, "los garajes no se mueven");
  const z = monta("zandvoort");
  assert.equal(alzaCalle(z.T, z.track), null);
});

test("la salida de Yas Marina cruza por debajo de la pista y acaba al otro lado", () => {
  const { T, R } = monta("yasmarina"), boxes = CIRCUITS.yasmarina.boxes as any, pt = T.pitTunnel, o: any = {};
  assert.deepEqual([boxes.lado, boxes.ladoSalida], ["derecha", "izquierda"]);
  assert.ok(pt.cruce, "si ladoSalida es el otro lado, el túnel tiene que cruzar");
  const lateral = (s: number) => { puntoDe(R, recorridoDe(R, s < 1000 && s < R.sIni ? s + T.L : s), T.W_REAL, o); const i = Math.round((o.s % T.L) / T.ds) % T.n; return { l: (o.x - T.X[i]) * o.rx + (o.z - T.Z[i]) * o.rz, y: o.y - T.H[i], W: T.W_REAL * T.wr[i] }; };
  assert.ok(lateral(pt.s0).l > 10, "baja por la derecha");
  assert.ok(lateral(pt.s1).l < -10, "sube por la izquierda");
  let debajo = 0;
  for (let i = 0; i < R.n; i++) {
    const s = R.s[i] % T.L; if (s < pt.s0 || s > pt.s1) continue;
    const l = R.latU[i] * R.W + R.latM[i], k = Math.round(s / T.ds) % T.n;
    // media calle más un metro de piano: ahí el techo tiene que caber entre el coche y la calzada
    if (Math.abs(l) < T.W_REAL * T.wr[k] + 1.9) { debajo++; assert.ok(R.ay[i] - T.H[k] < -1.9, `a ${s.toFixed(0)} m va a ${(R.ay[i] - T.H[k]).toFixed(1)} m de la pista`); }
  }
  assert.ok(debajo > 5, "pasa por debajo de la calzada");
});

test("bandera roja en Yas Marina: la fila para antes del túnel de salida", () => {
  const { T, track, sess, R } = monta("yasmarina");
  while (sess.leaderLap < 3) sess.step();
  sess.redFlag("prueba");
  const cola = sess.cars.filter((c: any) => c.redQ);
  assert.ok(cola.length > 15);
  for (const c of cola) assert.ok(c.redQ.at - c.redQ.entry <= T.L - track.pit.entry + T.pitTunnel.s0, `${c.d.abrev} queda dentro del túnel`);
  assert.ok(R.dFila < R.dSalida);
});

test("3D: cola ante el semáforo rojo del pit-lane sin solapes y arranque en orden al ponerse verde", () => {
  const { sess, paso, R } = monta("silverstone", "Q");
  sess.preOpen = 75;
  assert.equal(estadoSemaforoSalida(sess).rojo, true);
  const elegidos = [sess.cars[0], sess.cars[2], sess.cars[4], sess.cars[6]];
  for (const c of sess.cars) c.auto = false;
  const runDe = (c: any) => ({ kind: "quali", setId: c.e.sets.find((x: any) => x.c === "S" && !x.returned)!.id, pushLaps: 1, fuel: 15 });
  for (let idx = 0; idx < elegidos.length; idx++) {
    assert.equal(sess.startRun(elegidos[idx], runDe(elegidos[idx])), true);
    for (let k = 0; k < 40; k++) { sess.step(); for (const c of elegidos) paso.coche(c, c.s, sess.wall, 0); }
  }
  // Avanzar hasta que los 4 estén parados en la cola antes de abrirse el semáforo
  while (sess.preOpen > 5) {
    sess.step();
    for (const c of elegidos) paso.coche(c, c.s, sess.wall, 0);
  }
  const poses = elegidos.map((c) => paso.coche(c, c.s, sess.wall, 0)!).sort((a, b) => b.d - a.d);
  for (let i = 0; i < poses.length; i++) {
    assert.ok(poses[i].d < R.lineaSalida, `coche ${i} parado antes de la línea de salida`);
    assert.ok(poses[i].v < 0.2, `coche ${i} detenido en el semáforo rojo (${poses[i].v.toFixed(2)} m/s)`);
    if (i > 0) assert.ok(poses[i - 1].d - poses[i].d >= 6.0, `separación limpia entre ${i - 1} y ${i}: ${(poses[i - 1].d - poses[i].d).toFixed(1)} m`);
  }
  // Abrir el semáforo y comprobar que se pone verde y salen todos
  sess.openPitNow();
  assert.equal(estadoSemaforoSalida(sess).verde, true);
  for (let k = 0; k < 300; k++) {
    sess.step();
    for (const c of elegidos) paso.coche(c, c.s, sess.wall, 0);
  }
  assert.ok(elegidos.every((c) => c.loc === "track"), "todos los coches de la cola salen a pista tras el verde");
});

test("3D: pausar en la cola del semáforo no devuelve el coche al garaje, y al abrir el mapa sale en su puesto", () => {
  const { sess, paso, R, T, track, hueco, fracciones } = monta("miami", "FP1");
  sess.preOpen = 60;
  for (const c of sess.cars) c.auto = false;
  const cola = [sess.cars[0], sess.cars[2]];
  const pasos = (n: number) => { for (let k = 0; k < n; k++) { sess.step(); for (const c of cola) paso.coche(c, c.s, sess.wall, 0); } };
  for (const c of cola) {
    assert.equal(sess.startRun(c, { kind: "long", setId: c.e.sets.find((x: any) => x.c === "M").id, pushLaps: 3, fuel: 20 }), true);
    pasos(80);
  }
  pasos(300);
  const antes = cola.map((c) => paso.coche(c, c.s, sess.wall, 0)!.d);
  // al reanudar, la interpolación empieza al principio del paso ya dibujado
  cola.forEach((c, i) => assert.ok(Math.abs(paso.coche(c, c.s, sess.wall - sess.dt, sess.dt)!.d - antes[i]) < 0.1, "sigue en su sitio de la cola"));
  const otro = new PasoBoxes({ T, track, sess, R, fracciones, hueco });
  cola.forEach((c, i) => {
    const p = otro.coche(c, c.s, sess.wall, 0)!;
    assert.ok(Math.abs(p.d - antes[i]) < 1.5 && p.v === 0, `puesto ${i}: ${p.d.toFixed(1)} y no ${antes[i].toFixed(1)}`);
  });
});

test("3D: roles articulados de parada, gatos y cinco empujadores sincronizados", () => {
  const T = tiemposParada(2.4);
  const crew = mecanicos(T, 1.0, 1, 7);
  const roles = new Set(crew.map((m) => m.rol));
  for (const r of ["pistola", "vieja", "nueva", "gato_del", "gato_tras", "estabilizador", "spotter"]) {
    assert.ok(roles.has(r as any), `falta rol ${r}`);
  }
  const egSubido = estadoGato(T, 1.0, 1), egRetiro = estadoGato(T, T.dura + 0.1, 1);
  assert.ok(egSubido.palanca > 0.9 && egRetiro.retiroDel > 0.8 && Math.abs(egRetiro.giroDel) > 0.8);
  const emp = empujadores(T_ESPERA + 1.0, T_ESPERA, 1, true);
  assert.equal(emp.length, 5, "cuatro empujadores + guía delantero");
  assert.ok(emp.every((m) => m.accion === 1 && m.v > 1.5), "empujan activamente caminando al ritmo del coche");
});

test("3D: geometrías de mecánico articulado, carrito de doble parada, pizarra y brillo de lluvia", async () => {
  const { crearGeometriaMecanico, crearGeometriaPistola, crearGeometriaCarrito, crearGeometriaPizarra, crearMaterialMecanico } = await import("../src/ui/map3d/mecanico3d");
  const gMec = crearGeometriaMecanico();
  assert.ok(gMec.attributes.position.count / 3 <= 1080, "presupuesto de triángulos por mecánico");
  assert.ok(gMec.attributes.position.count > 900 && gMec.attributes.aBone.count === gMec.attributes.position.count, "mecánico anatómico con huesos");
  assert.ok(crearGeometriaPistola().attributes.position.count > 60);
  assert.ok(crearGeometriaCarrito().attributes.position.count > 100);
  assert.ok(crearGeometriaPizarra().attributes.position.count > 40);
  const mat = crearMaterialMecanico();
  assert.equal(mat.userData.uWet.value, 0, "uniforme de lluvia en mecánicos");
  gMec.dispose();
  mat.dispose();
});

test("3D: Parc Fermé al acabar carrera y Q3: los tres primeros aparcan delante de los carteles 1, 2 y 3", () => {
  // Las tres plazas caben antes de la salida del pit-lane en todos los circuitos
  for (const id of ["monaco", "silverstone", "monza", "interlagos", "spa"]) {
    const { R } = monta(id, "RACE");
    const plazas = plazasParcFerme(R);
    assert.equal(plazas.length, 3);
    assert.ok(plazas[0].dCoche > plazas[1].dCoche && plazas[1].dCoche > plazas[2].dCoche, `${id}: P1 delante de P2 y P3`);
    assert.ok(plazas[0].dCartel < R.lineaSalida, `${id}: cartel 1 antes de la salida del pit-lane`);
  }
  // En carrera terminada, los tres primeros aparcan en su plaza sin meterse al garaje; el 4.º va al garaje
  const { sess, paso, R } = monta("silverstone", "RACE");
  sess.chequered = true;
  sess.t = 5400;
  for (let i = 0; i < 4; i++) {
    sess.cars[i].loc = "fin";
    sess.cars[i].finishT = 5000 + i * 2;
  }
  assert.equal(parcFermeActivo(sess), true);
  assert.deepEqual(top3ParcFerme(sess), [sess.cars[0].id, sess.cars[1].id, sess.cars[2].id]);
  const plazas = plazasParcFerme(R);
  // Al llegar al final de su vuelta de honor (w muy avanzado), los 3 primeros quedan parados en su plaza de Parc Fermé
  for (let i = 0; i < 3; i++) {
    const p = paso.coche(sess.cars[i], sess.cars[i].s, 5400, 0)!;
    assert.ok(Math.abs(p.d - plazas[i].dCoche) < 0.05, `P${i + 1} aparca delante del cartel ${i + 1}`);
    assert.equal(p.gar, 0, `P${i + 1} no se mete en el garaje`);
    assert.equal(p.empuja, -1, `P${i + 1} no es empujado al garaje`);
  }
  const p4 = paso.coche(sess.cars[3], sess.cars[3].s, 5400, 0)!;
  assert.ok(p4.gar > 0.9, "P4 sí entra en su garaje");
  // En Q3 terminada, los 3 mejores tiempos también aparcan en Parc Fermé
  const q = monta("silverstone", "Q");
  q.sess.part = q.sess.parts.length - 1;
  q.sess.chequered = true;
  q.sess.cars[0].bestByPart[q.sess.part] = 86.1;
  q.sess.cars[1].bestByPart[q.sess.part] = 86.3;
  q.sess.cars[2].bestByPart[q.sess.part] = 86.5;
  q.sess.cars[3].bestByPart[q.sess.part] = 86.8;
  assert.equal(parcFermeActivo(q.sess), true);
  assert.deepEqual(top3ParcFerme(q.sess), [q.sess.cars[0].id, q.sess.cars[1].id, q.sess.cars[2].id]);
  const qPlazas = plazasParcFerme(q.R);
  const qp1 = q.paso.coche(q.sess.cars[0], 0, 1000, 0)!;
  assert.ok(Math.abs(qp1.d - qPlazas[0].dCoche) < 0.05 && qp1.gar === 0, "poleman aparca delante del cartel 1 en Q3");
  const qp4 = q.paso.coche(q.sess.cars[3], 0, 1000, 0)!;
  assert.ok(qp4.gar > 0.9, "P4 en Q3 se queda en su garaje");
});

test("3D: interior de garaje vivo (caballetes, sopladores, carro y mecánicos trabajando)", async () => {
  const { crearGeometriaEquipoGaraje } = await import("../src/ui/map3d/mecanico3d");
  const gRig = crearGeometriaEquipoGaraje();
  assert.ok(gRig.attributes.position.count > 400, "equipo completo de garaje");
  gRig.dispose();
  const full = mecanicosGaraje(12.5, 1, 3, true);
  const lite = mecanicosGaraje(12.5, 1, 3, false);
  assert.equal(full.length, 3, "dos mecánicos y el ingeniero en la pantalla de telemetría");
  assert.equal(lite.length, 2, "dos mecánicos para garajes lejanos");
  assert.ok(full.some((m) => m.rol === "pistola" && m.agachado) && full.some((m) => m.rol === "spotter"));
});

test("3D: el equipo conserva el agarre y señala progresivamente en ambos lados del pit", async () => {
  const { poseDeMecanico } = await import("../src/ui/map3d/mecanico3d");
  const T = tiemposParada(2.4);
  for (const lado of [-1, 1]) {
    const equipo = (t: number) => mecanicos(T, t, lado, lado * 7);
    for (const m of equipo(-4.8).filter(m => m.rol === "nueva")) {
      assert.ok(m.corre && m.accion === 1);
      assert.equal(poseDeMecanico(m)[0], 3);
    }
    const pistola = (t: number) => equipo(t).find(m => m.rol === "pistola")!;
    const flexion = poseDeMecanico(pistola(-0.1))[3];
    assert.ok(flexion > 0 && flexion < 1);
    const fin = T.ruedas[0][4];
    assert.equal(pistola(fin).accion, 1);
    assert.ok(Math.abs(pistola(fin + 0.14).accion + 0.5) < 1e-6);
    assert.equal(pistola(fin + 0.3).accion, -1);
    const jefe = equipo(T.dura - 0.17).find(m => m.rol === "spotter")!;
    assert.ok(Math.abs(jefe.accion - 0.5) < 1e-6);
  }
});

test("3D: el guía señala al piloto al colocarse delante del morro", async () => {
  const { poseDeMecanico } = await import("../src/ui/map3d/mecanico3d");
  for (const lado of [-1, 1]) {
    const equipo = empujadores(T_ESPERA + 1, T_ESPERA, lado, true);
    for (const m of equipo) {
      const [pose, , , guia] = poseDeMecanico(m);
      assert.equal(pose, 6);
      assert.equal(guia, m.rol === "guia" ? 1 : 0);
    }
  }
});

test("la salida anticipa al coche rápido en la pista sin abandonar el carril antes de la unión", () => {
  for (const id of ["miami", "jeddah", "suzuka", "yasmarina"]) {
    const { R, sess, paso } = monta(id);
    const [sale, rival] = sess.cars, union = R.largo - R.posterior;
    const d = union - 12, v = 36, encuentro = pistaDe(R, union + 35);
    const prueba = (distancia: number) => {
      Object.assign(sale, { loc: "track", pitRequest: null, v });
      Object.assign(rival, { loc: "track", pitRequest: null, v: 65 });
      const s = R.sFin - R.posterior + 15;
      paso.coche(sale, s, 100, 0);
      Object.assign((paso as any).e.get(sale.id), { modo: "sale", d, v, dSale: R.dB, de: "cajon", esq: 0 });
      paso.coche(rival, (encuentro - distancia) % R.L, 100.1, 0);
      const b = paso.coche(sale, s, 100.1, 0)!;
      assert.ok(b.d < union && puntoDe(R, b.d, R.W, {}).mezcla === 0, id);
      paso.olvida(sale.id); paso.olvida(rival.id);
      return b;
    };
    const libre = prueba(260), cede = prueba(65 * 47 / v);
    assert.ok(cede.v < libre.v && Math.abs(cede.lado) > 0 && libre.lado === 0, id);
  }
});

test("sin hueco libre se agota la espera y se guarda distancia en la fila de carrera", () => {
  const { paso, R, sess } = monta("suzuka"), [a, b] = sess.cars;
  for (const c of [a, b]) paso.coche(c, 0, 10, 0);
  const motor = paso as any, e = motor.e.get(a.id), otro = motor.e.get(b.id);
  const d = R.dB + 5, plan = crearPlan(d, 10, d + 100, 10, () => 10);
  Object.assign(otro, { modo: "pit", pista: false, d: d + 8, v: 0, act: { plan, t: 0 } });
  assert.equal(motor.hueco(e, 0, 1.8, () => d + 20), 1.8);
  assert.equal(motor.hueco(e, 0, 1.8, () => d - 15), 0);
  Object.assign(e, { modo: "pit", pista: false, d, v: 0, dt: 0.1, salida: { plan }, act: { plan, t: 1 } });
  assert.deepEqual(motor.enPlanDe(e), { d, v: 0 });
  otro.v = 10;
  assert.ok(motor.enPlanDe(e).d > d);
});

test("el jefe mira la calle y se aparta al dar paso en ambos lados del coche", () => {
  const T = tiemposParada(2.6);
  for (const lado of [-1, 1]) {
    const jefe = (t: number) => mecanicos(T, t, lado, lado * 7).find(m => m.rol === "spotter")!;
    const espera = jefe(1), mira = jefe(T.baja), paso = jefe(T.dura + .25);
    assert.ok(lado * (mira.giro - espera.giro) > .4);
    assert.ok(lado * (paso.z - espera.z) > .4);
    assert.equal(mira.accion, 0);
    assert.equal(paso.accion, 1);
  }
});

test("el coche entra y sale alineado con la pintura de cada cajón de los 31 circuitos", () => {
  for (const id of IDS) {
    const { paso, R } = monta(id);
    for (const equipo of TEAMS) {
      const d = paso.cajon(equipo.id);
      assert.ok(d - 3.14 > R.lineaEntrada && d + 3.14 < R.lineaSalida, id);
      for (const signo of [-1, 1]) {
        const lat = (m: number) => signo < 0 ? (paso as any).latLlegada(d - m, d, false) : (paso as any).latSalida(d + m, d, "cajon");
        assert.ok(Math.abs(lat(0) - R.cajon) < 1e-6, id);
        assert.ok(Math.abs(lat(.6) - R.cajon) < .0001, id);
        assert.ok(lat(8) < lat(.6) && lat(25) < lat(8), id);
      }
    }
  }
});

test("3D: el lote de contacto conserva las herramientas y sigue solo las botas visibles", async () => {
  const { crearContactosBoxes, completarContactosBoxes } = await import("../src/ui/map3d/mecanico3d");
  const sombras = crearContactosBoxes(4), equipo = crearContactosBoxes(2);
  const poses = sombras.geometry.attributes.aPose;
  sombras.count = 2;
  poses.setXYZW(0, -1, 0.36, 0, 0);
  poses.setXYZW(1, -2, 0, 0, 0);
  equipo.count = 1;
  equipo.instanceMatrix.array[12] = 3.5;
  equipo.geometry.attributes.aPose.setXYZW(0, 1, 2.5, 1, 0.75);
  completarContactosBoxes(sombras, equipo);
  assert.equal(sombras.count, 3);
  assert.equal(poses.getX(0), -1);
  assert.equal(poses.getX(1), -2);
  assert.deepEqual(Array.from(poses.array.slice(8, 12)), [1, 2.5, 1, 0.75]);
  assert.equal(sombras.instanceMatrix.array[2 * 16 + 12], 3.5);
  assert.equal(poses.updateRanges[0].count, 12);
  sombras.count = equipo.count = 0;
  completarContactosBoxes(sombras, equipo);
  assert.equal(sombras.visible, false);
  for (const m of [sombras, equipo]) {
    m.geometry.dispose();
    m.material.dispose();
    m.dispose();
  }
});

test("los 9 pit lanes actualizados usan polilínea real (incluido Mónaco invertido) y Singapur limita a 80 km/h", () => {
  const { readFileSync } = require("node:fs");
  for (const id of ["shanghai", "portimao", "estambul", "lusail", "baku", "lasvegas", "madrid", "monaco", "melbourne"]) {
    const env = JSON.parse(readFileSync(`public/assets/env-tracks/${id}.json`, "utf8"));
    assert.ok(Array.isArray(env.pit) && env.pit.length >= 12, `${id}: falta polilínea real env.pit`);
    const def = CIRCUITS[id], vis = getTrackVisual(id);
    if (def.urbano === true) assert.equal(vis.useOsmPit, true, `${id}: urbano requiere useOsmPit`);
    if (id === "monaco") assert.equal(def.boxes.invertido, true, "monaco debe seguir invertido");
  }
  assert.equal(CIRCUITS.singapur.boxes.limite, 80, "singapur debe limitar a 80 km/h (FIA 2025/2026)");
});

test("3D: el equipo mantiene su talla y ajusta la zancada al avance real al empujar", async () => {
  const { tallaMecanico } = await import("../src/ui/map3d/mecanico3d");
  const equipo = (t: number, metros: number) => empujadores(T_ESPERA + t, T_ESPERA, 1, true, metros);
  const a = equipo(1, 0.6), b = equipo(2, 0.6), paso = equipo(2, 1.32);
  const tallas = a.map((_, i) => tallaMecanico(12, i));
  assert.equal(new Set(tallas.map(t => t.y)).size, 5);
  for (const [i, m] of a.entries()) {
    assert.equal(tallas[i], tallaMecanico(12, i));
    assert.equal(m.fase, b[i].fase);
    const sentido = m.rol === "guia" ? -1 : 1;
    assert.ok(Math.abs(paso[i].fase - m.fase - sentido * Math.PI) < 1e-6);
  }
  assert.equal(equipo(0, 0)[0].accion, 0.5);
  assert.equal(a[0].accion, 1);
});

test("carrera: dos que entran a boxes casi a la vez van en fila por la calle, no uno dentro del otro", () => {
  for (const id of ["baku", "fuji"]) {
    const { sess, paso } = monta(id) as any;
    while (sess.leaderLap < 6 || sess.flag !== "green") { sess.step(); for (const c of sess.cars) paso.coche(c, c.s, sess.wall, 0); }
    // el primero y el último de la calle, seguidos y pidiendo parar
    const [x, y] = [sess.cars.find((c: any) => c.team.id === TEAMS[3].id && c.loc === "track"), sess.cars.find((c: any) => c.team.id === TEAMS[8].id && c.loc === "track")];
    y.s = x.s - 12; y.v = x.v;
    for (const c of [x, y]) c.pitRequest = c.e.sets.find((k: any) => k !== c.tyres && !k.returned && (k.c === "M" || k.c === "H")).id;
    let juntos = 0, minimo = 99;
    for (let i = 0; i < 4000 && juntos < 2000; i++) {
      sess.step();
      const q = sess.cars.map((c: any) => [c, paso.coche(c, c.s, sess.wall, 0)]), p = [x, y].map((c) => q.find((k: any) => k[0] === c)[1]);
      if (p.some((e: any) => !e || e.pista) || p.some((e: any) => e.lat > 0.25)) continue; // los dos por el carril, ninguno metiéndose en su cajón
      juntos++; minimo = Math.min(minimo, Math.abs(p[0].d - p[1].d));
    }
    assert.ok(juntos > 50, `${id}: ${juntos} pasos juntos`);
    assert.ok(minimo > 5.4, `${id}: a ${minimo.toFixed(1)} m`);
  }
});

test("carrera: nadie sale de su cajón encima del que pasa ni alcanza al que frena en la entrada", () => {
  const choques: string[] = [];
  for (const id of ["singapur", "interlagos", "baku"]) {
    const { sess, paso, R } = monta(id) as any, vistos = new Set<string>();
    const planta = (b: any) => ({ d: b.d, l: b.lat * R.W * R.wr[Math.max(0, Math.min(R.n - 1, Math.round(b.d / 2)))], giro: b.giro * R.lado });
    while (!sess.finished) {
      sess.step();
      const v = sess.cars.map((c: any) => [c, paso.coche(c, c.s, sess.wall, 0)]).filter(([c, b]: any) => b && !b.pista && c.loc === "pit");
      for (let i = 0; i < v.length; i++) for (let k = 0; k < i; k++) if (seTocan(planta(v[i][1]), planta(v[k][1]), 0)) vistos.add(`${id} ${v[k][0].d.abrev}-${v[i][0].d.abrev}`);
    }
    choques.push(...vistos);
  }
  assert.ok(choques.length <= 1, choques.join(", "));
});

test("3D: cola de bandera roja elige la cuarta fila cuando las tres primeras están ocupadas", () => {
  const { sess, paso, R } = monta("madrid") as any;
  while (sess.leaderLap < 2 || sess.flag !== "green") { sess.step(); for (const c of sess.cars) paso.coche(c, c.s, sess.wall, 0); }
  sess.redFlag("prueba");
  const entry = sess.track.pit.entry;
  const parados = sess.cars.slice(0, 3);
  const doblado = sess.cars[3];
  for (const c of sess.cars) if (!parados.includes(c) && c !== doblado) c.redQ = undefined;
  const sCola = entry + (R.dA + R.dB) / 2;
  parados.forEach((c: any, idx: number) => {
    c.loc = "track";
    c.redQ = { entry, at: sCola - 15 - idx * 2 };
    c.s = c.redQ.at;
    c.v = 0;
    const e = (paso as any).e.get(c.id) ?? {};
    e.modo = "roja"; e.fila = idx; e.latFila = [-0.2, 0.2, 0.6][idx]; e.d = (R.dA + R.dB) / 2; e.v = 0; e.enPistaS = false; e.de = "";
    (paso as any).e.set(c.id, e);
  });
  doblado.loc = "track";
  doblado.redQ = { entry, at: sCola + 30 };
  doblado.s = sCola - 22;
  doblado.v = 12;
  const b = paso.coche(doblado, doblado.s, sess.wall, 0.05);
  assert.ok(b && !b.pista, "el doblado va por la calle de boxes");
  assert.equal((paso as any).e.get(doblado.id)?.fila, 3, "ocupa la cuarta fila al estar libres 0..2 ocupadas");
});

test("3D: entrada de boxes de Yas Marina sin quiebros bruscos tras suavizar pliegues", () => {
  const { R, T } = monta("yasmarina") as any;
  let maxAng = 0, donde = 0;
  for (let i = 1; i < R.n; i++) {
    const s = ((R.s[i] % T.L) + T.L) % T.L;
    if (s < 4970 || s > 5030) continue;
    const dot = Math.max(-1, Math.min(1, R.tx[i] * R.tx[i - 1] + R.tz[i] * R.tz[i - 1]));
    const ang = Math.acos(dot) * 180 / Math.PI;
    if (ang > maxAng) { maxAng = ang; donde = s; }
  }
  assert.ok(maxAng < 12, `quiebro de ${maxAng.toFixed(1)}° en s=${donde.toFixed(1)} m`);
});

