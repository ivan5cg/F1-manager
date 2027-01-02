// La meta y la línea de salida pueden ser dos líneas (México), y los metros de vuelta se renumeran al mover la meta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { readdirSync, readFileSync } from "node:fs";
import { moverBoxes, moverVisuales } from "../scripts/reconstruccion/referencias";
import { registro } from "../scripts/reconstruccion/registro";
import { buildTrack } from "../src/sim/track";
import jeddah from "../data/circuitos/jeddah.json";
import mexico from "../data/circuitos/mexico.json";
import silverstone from "../data/circuitos/silverstone.json";

test("México sale 231 m después de la meta, y los demás desde ella", () => {
  assert.equal(buildTrack(mexico).salida, 231);
  assert.equal(buildTrack(silverstone).salida, 0);
  const s = benchRace("mexico", 3), enParrilla = s.order();
  enParrilla.forEach((c, i) => assert.equal(c.s, 231 - 12 - i * 8, `${c.d.abrev} en su casilla`));
  while (s.leaderLap < 2) s.step();
  // la primera vuelta no recorre los metros que hay entre las dos líneas
  const lider = s.order()[0];
  assert.equal(s.lapsDone(lider), 2);
  assert.ok(lider.lapTimes.length >= 2);
});

test("México: con bandera roja se vuelve a la misma parrilla y la carrera da las vueltas justas", () => {
  const s = benchRace("mexico", 3), L = s.L;
  while (s.leaderLap < 12) s.step();
  s.redFlag("prueba");
  for (let n = 0; !(s as unknown as { restartHold: boolean }).restartHold && n < 60000; n++) s.step();
  const fila = s.order().filter((c) => c.loc === "track");
  const meta = Math.round((fila[0].s - 231 + 12) / L) * L;
  assert.ok(Math.abs(fila[0].s - (meta + 231 - 12)) < 0.6, `${fila[0].d.abrev} en la pole`);
  fila.forEach((c) => {
    const dist = meta + 231 - 12 - c.s;
    const slot = Math.round(dist / 8);
    assert.ok(slot >= 0 && slot < s.cars.length && Math.abs(dist - slot * 8) < 0.6, `${c.d.abrev} en su casilla`);
  });
  assert.equal(s.leaderLap, meta / L);
  while (!s.finished) s.step();
  assert.equal(s.results()[0].laps, s.laps);
});

test("mover la meta: los intervalos que la cruzan se siguen dibujando", () => {
  const v = moverVisuales({
    kerbZones: [{ s0: 3900, s1: 4100 }, { s0: 100, s1: 200 }], grandstands: [{ s0: -50, s1: 80 }], bridges: [{ s: 4000 }],
    noTreeZones: [[3900, 4100, 1, 30]], forestCorridors: [[3900, 4100]], pitBoxRange: [3950, 150], pitInterior: [178, 51, 36],
  }, { metro: (s) => s + 200, L: 4200 });
  assert.deepEqual(v.kerbZones, [{ s0: -100, s1: 100 }, { s0: 300, s1: 400 }]);
  assert.deepEqual(v.grandstands, [{ s0: 150, s1: 280 }]);
  assert.deepEqual(v.bridges, [{ s: 0 }]);
  assert.deepEqual(v.noTreeZones, [[4100, 100, 1, 30]]);
  assert.deepEqual(v.forestCorridors, [[4100, 4200], [0, 100]]);
  assert.deepEqual(v.pitBoxRange, [4150, 350]);
  assert.deepEqual(v.pitInterior, [378, 51, 36]);
});

test("mover la meta: la boca del carril sigue en el mismo sitio de la pista", () => {
  let con = 0;
  for (const f of readdirSync("data/circuitos").filter((f) => f.endsWith(".json"))) {
    const def = JSON.parse(readFileSync(`data/circuitos/${f}`, "utf8")), p = buildTrack(def), L = p.length, mod = (x: number) => ((x % L) + L) % L;
    if (def.boxes.boca) con++;
    for (const S of [-60, -24.6, 41.3, 140]) {
      const boxes = moverBoxes(def.boxes, S);
      assert.equal(boxes.boca, def.boxes.boca, `${f}: la boca se cuenta desde la entrada`);
      // la meta se atrasa S: lo que estaba en el metro s pasa a s + S (y se redondea al metro)
      const q = buildTrack({ ...def, boxes }), d = mod(q.pit.entry - q.pit.boca - (p.pit.entry - p.pit.boca + S) + L / 2) - L / 2;
      assert.ok(Math.abs(d) <= 0.51, `${f}: con ${S} m, la boca se mueve ${d.toFixed(2)} m`);
    }
  }
  assert.equal(con, 12);
});

test("México empieza en la meta nueva y no pierde piezas al partir el tramo", () => {
  const t = Object.values(registro("mexico"));
  assert.equal(t[0].desde, 0);
  assert.equal(t.length, 11);
  assert.equal(t.reduce((a, d) => a + d.pianos.length, 0), 38);
  assert.equal(t.reduce((a, d) => a + d.defensas.length, 0), 54);
});

test("Yeda: la meta y la salida cambian de sitio, y la física y las piezas son las de antes", () => {
  const t = Object.values(registro("jeddah")), pista = buildTrack(jeddah);
  assert.equal(t[0].desde, 0);
  assert.equal(t.length, 16);
  assert.equal(t.reduce((a, d) => a + d.pianos.length, 0), 41);
  assert.equal(t.reduce((a, d) => a + d.defensas.length, 0), 63);
  // el eje se guardaba con 151 puntos y ahora con 2061: sin `suavizado`, la curvatura y el agarre serían otros
  // (actualizado de 2.788 a 2.628 tras incorporar relieve y peralte de C13 en track.ts, misma poleObjetivo)
  assert.ok(Math.abs(pista.car.mu - 2.628) < 0.005, String(pista.car.mu));
  // (el peralte real de C13 suaviza una frenada rápida por debajo de CV_DROP = 8 m/s)
  assert.equal(pista.curvas.length, 12);
  assert.ok(Math.abs(pista.curvas[0].r - 20.1) < 0.3, String(pista.curvas[0].r));
  // la parrilla entera, entre la meta y la salida
  const fila = benchRace("jeddah", 3).order();
  assert.equal(fila.length, 22);
  fila.forEach((c, i) => assert.equal(c.s, 250 - 12 - i * 8, `${c.d.abrev} en su casilla`));
  assert.ok(fila[21].s > 0);
});

test("Miami empieza en la meta nueva y no pierde piezas al partir el tramo", () => {
  const t = Object.values(registro("miami"));
  assert.equal(t[0].desde, 0);
  assert.equal(t.length, 14);
  assert.equal(t.reduce((a, d) => a + d.pianos.length, 0), 30);
  assert.equal(t.reduce((a, d) => a + d.defensas.length, 0), 93);
});

test("Miami: la meta cae en la casilla 19 de la parrilla, y todos dan las mismas vueltas", () => {
  const s = benchRace("miami", 3), L = s.L, enParrilla = s.order();
  enParrilla.forEach((c, i) => assert.equal(c.s, 156 - 12 - i * 8, `${c.d.abrev} en su casilla`));
  assert.ok(enParrilla[17].s > 0 && enParrilla[18].s === 0 && enParrilla[19].s < 0);
  const iguales = () => assert.deepEqual(s.cars.filter((c) => c.loc === "track" && c.lapTimes.length !== s.lapsDone(c)).map((c) => c.d.abrev), []);
  while (s.leaderLap < 12) s.step();
  iguales();
  s.redFlag("prueba");
  for (let n = 0; !(s as unknown as { restartHold: boolean }).restartHold && n < 60000; n++) s.step();
  const fila = s.order().filter((c) => c.loc === "track"), meta = Math.round((fila[0].s - 144) / L) * L;
  assert.ok(fila.length >= 19, "la fila llega hasta la meta");
  fila.forEach((c, i) => assert.ok(Math.abs(c.s - (meta + 144 - i * 8)) < 0.6, `${c.d.abrev} en su casilla`));
  const vuelta = Math.round(meta / L);
  assert.equal(s.leaderLap, vuelta);
  while (s.leaderLap < vuelta + 3) s.step();
  iguales();
  while (!s.finished) s.step();
  const r = s.results();
  assert.equal(r[0].laps, s.laps);
  const misma = r.filter((x) => x.status === "fin" && x.laps === s.laps).map((x) => s.carById(x.id).finishT);
  assert.ok(misma.length > 5);
  assert.deepEqual(misma, [...misma].sort((a, b) => a - b));
});

test("Mónaco adelanta la meta 24 m con la salida, y no pierde piezas al partir el tramo", () => {
  const t = Object.values(registro("monaco"));
  assert.equal(t[0].desde, 0);
  assert.equal(t.length, 13);
  assert.equal(Object.keys(registro("monaco")).at(-1), "monaco-13", "lo que queda antes de la meta va detrás del último");
  assert.equal(t.reduce((a, d) => a + d.pianos.length, 0), 18);
  assert.equal(t.reduce((a, d) => a + d.defensas.length, 0), 53);
  const s = benchRace("monaco", 3);
  s.order().forEach((c, i) => assert.equal(c.s, -12 - i * 8, `${c.d.abrev} en su casilla`));
  while (s.leaderLap < 5) s.step();
  for (const c of s.cars) if (c.loc === "track") assert.equal(c.lapTimes.length, s.lapsDone(c), c.d.abrev);
});

test("Bakú: la meta cruza la parrilla, y todos dan las mismas vueltas", () => {
  const s = benchRace("baku", 3), L = s.L, enParrilla = s.order();
  enParrilla.forEach((c, i) => assert.equal(c.s, 111 - 12 - i * 8, `${c.d.abrev} en su casilla`));
  assert.ok(enParrilla[12].s > 0 && enParrilla[13].s < 0);
  while (s.leaderLap < 12) s.step();
  const mal = s.cars.filter((c) => c.loc === "track" && c.lapTimes.length !== s.lapsDone(c));
  assert.deepEqual(mal.map((c) => c.d.abrev), []);
  s.redFlag("prueba");
  for (let n = 0; !(s as unknown as { restartHold: boolean }).restartHold && n < 60000; n++) s.step();
  const fila = s.order().filter((c) => c.loc === "track"), meta = Math.round((fila[0].s - 99) / L) * L;
  assert.ok(Math.abs(fila[0].s - (meta + 99)) < 0.6, `${fila[0].d.abrev} en la pole`);
  fila.forEach((c) => {
    const dist = meta + 99 - c.s;
    const slot = Math.round(dist / 8);
    assert.ok(slot >= 0 && slot < s.cars.length && Math.abs(dist - slot * 8) < 0.6, `${c.d.abrev} en su casilla`);
  });
  assert.equal(s.leaderLap, meta / L);
  while (!s.finished) s.step();
  const r = s.results();
  assert.equal(r[0].laps, s.laps);
  // los que han quedado en la vuelta del ganador llegan en orden de tiempo
  const misma = r.filter((x) => x.status === "fin" && x.laps === s.laps).map((x) => s.carById(x.id).finishT);
  assert.ok(misma.length > 5);
  assert.deepEqual(misma, [...misma].sort((a, b) => a - b));
});
