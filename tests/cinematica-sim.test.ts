import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { applySnapshot, parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { PERALTES } from "../src/sim/peraltes";
import { REF_CAR, buildTrack, lapSim } from "../src/sim/track";
import { CIRCUITS } from "../src/ui/data";
import { getTrackVisual } from "../src/ui/trackVisuals";

test("continuidad longitudinal: sin saltos imposibles de velocidad ni retrocesos en percances", () => {
  const s = benchRace("silverstone", 42);
  const prevV = new Map<number, number>();
  const prevS = new Map<number, number>();
  const prevLoc = new Map<number, string>();
  let peorAccel = 0;
  let peorBrake = 0;
  let retrocesosFx = 0;
  let maxPass = 0;

  while (s.leaderLap < 8 && !s.finished) {
    s.step();
    if (s.flag !== "green" || s.t < 20) {
      prevV.clear(); prevS.clear(); prevLoc.clear();
      continue;
    }
    for (const c of s.cars) {
      const pLoc = prevLoc.get(c.id);
      if (c.loc === "track" && pLoc === "track") {
        const v0 = prevV.get(c.id)!;
        const s0 = prevS.get(c.id)!;
        const dvdt = (c.v - v0) / s.dt;
        if (v0 > 5 && c.v > 5) {
          peorAccel = Math.max(peorAccel, dvdt);
          peorBrake = Math.min(peorBrake, dvdt);
        }
        const enFx = c.fx && (c.fx.k === "off" || c.fx.k === "spin" || c.fx.k === "lock") && s.t - c.fx.t < 5;
        if (enFx && c.followGap > 0.4 && c.s < s0 - 0.5) retrocesosFx++;
        maxPass = Math.max(maxPass, Math.abs(c.s - s0));
      }
      prevV.set(c.id, c.v);
      prevS.set(c.id, c.s);
      prevLoc.set(c.id, c.loc);
    }
  }
  assert.ok(peorAccel <= 30, `aceleración excesiva: ${peorAccel.toFixed(1)} m/s²`);
  assert.ok(peorBrake >= -75, `frenada excesiva: ${peorBrake.toFixed(1)} m/s²`);
  assert.equal(retrocesosFx, 0, `retrocesos durante percances: ${retrocesosFx}`);
  assert.ok(maxPass < 10, `salto longitudinal irreal en 0,05 s: ${maxPass.toFixed(2)} m`);
});

test("modelo cinemático 2D (s, l, psi): rumbo continuo, tasa acotada, determinismo y snapshots", () => {
  const s1 = benchRace("silverstone", 7);
  const s2 = benchRace("silverstone", 7);
  const prevPsi = new Map<number, number>();
  const prevLoc = new Map<number, string>();
  let maxPsi = 0;
  let maxDPsiDt = 0;
  let conPsiNoCero = 0;

  while (s1.leaderLap < 3 && !s1.finished) {
    s1.step(); s2.step();
    for (const c of s1.cars) {
      if (c.loc === "track") {
        const psi = c.psi ?? 0;
        assert.ok(Number.isFinite(psi), "psi debe ser finito");
        maxPsi = Math.max(maxPsi, Math.abs(psi));
        if (Math.abs(psi) > 0.01) conPsiNoCero++;
        if (prevLoc.get(c.id) === "track" && prevPsi.has(c.id)) {
          maxDPsiDt = Math.max(maxDPsiDt, Math.abs(psi - prevPsi.get(c.id)!) / s1.dt);
        }
        prevPsi.set(c.id, psi);
      } else prevPsi.delete(c.id);
      prevLoc.set(c.id, c.loc);
    }
  }
  assert.ok(conPsiNoCero > 100, "la cinemática 2D debe producir cambios reales de rumbo psi");
  assert.ok(maxPsi <= 0.43, `psi fuera de cota: ${maxPsi.toFixed(3)}`);
  assert.ok(maxDPsiDt <= 4.0, `d(psi)/dt excesivo: ${maxDPsiDt.toFixed(2)} rad/s`);
  assert.deepEqual(
    s1.cars.map((c) => [c.s, c.latOff, c.psi]),
    s2.cars.map((c) => [c.s, c.latOff, c.psi]),
    "misma semilla produce idénticos (s, latOff, psi)"
  );

  // Instantánea con psi y compatibilidad con instantánea antigua sin psi
  const wkDummy = { round: 1, circuit: s1.track.def, days: [], knowledge: {}, next: 0, results: {}, grid: [], sprintGrid: [], parcFerme: false, seed: 7, year: 2026 } as any;
  const raw = snapshotSession(s1, wkDummy);
  const snapCon = parseSnapshot(raw)!;
  const r1 = benchRace("silverstone", 7);
  applySnapshot(r1, snapCon);
  assert.equal(r1.cars[0].psi, s1.cars[0].psi);

  const snapSin = parseSnapshot(raw)!;
  for (const c of snapSin.sess.cars as Record<string, unknown>[]) delete c.psi;
  const r2 = benchRace("silverstone", 7);
  applySnapshot(r2, snapSin);
  for (let i = 0; i < 40; i++) r2.step();
  assert.ok(r2.cars.every((c) => Number.isFinite(c.s) && Number.isFinite(c.latOff ?? 0) && Number.isFinite(c.psi ?? 0)));
});

test("cajas 2D y obstáculos: esquiva un coche accidentado, mantiene separación y evita toques fantasma lejanos", () => {
  const s = benchRace("silverstone", 42);
  while (s.leaderLap < 2 || s.flag !== "green" || s.t < 20) s.step();

  // 1) Esquiva de obstáculo accidentado en pista
  const obs = s.cars[0];
  const me = s.cars[1];
  obs.loc = "out"; obs.fx = { k: "crash", t: s.t }; obs.s = s.L * 3 + 500; obs.lat = 1.5;
  me.loc = "track"; me.s = s.L * 3 + 475; me.v = 60; me.lat = 1.4; me.latOff = 0.25; me.psi = 0;
  me.offWide = undefined; me.maneuver = undefined;
  for (const o of s.cars) if (o !== me && o !== obs) o.s = s.L * 2;
  const lat0 = me.latOff;
  for (let i = 0; i < 10; i++) s.step();
  assert.ok((me.latOff ?? 0) < lat0 - 0.15, `el coche debe desviarse a la izquierda del obstáculo (${lat0} → ${me.latOff})`);

  // 2) Toque fantasma lejano: si expira TOUCH_T lejos (>15 m), se cancela sin contacto
  const s2 = benchRace("silverstone", 12);
  while (s2.leaderLap < 2 || s2.flag !== "green" || s2.t < 20) s2.step();
  const c = s2.cars[0], a = s2.cars[1];
  c.loc = "track"; a.loc = "track";
  c.s = s2.L * 3 + 400; a.s = s2.L * 3 + 440;
  c.lat = -3; a.lat = 3;
  c.v = 50; a.v = 55;
  c.maneuver = { a: a.id, side: 1, outside: false, pass: false, cover: false, t0: s2.t - 10, touch: { byDef: false } };
  const cAntes = s2.stats.contacts;
  s2.step();
  assert.equal(s2.stats.contacts, cAntes, "no debe haber contacto fantasma a 40 m de distancia");
  assert.equal(c.maneuver, undefined, "la maniobra de toque expirada y lejana se cierra");
});

test("relieve y peraltes en track.ts: coincidencia con data/visuales, equivalencia plana y efecto físico", () => {
  for (const id of Object.keys(CIRCUITS)) {
    const vis = getTrackVisual(id).bankings;
    const sim = PERALTES[id];
    assert.deepEqual(sim, vis?.length ? vis : undefined, `${id}: PERALTES debe coincidir con data/visuales/${id}.json`);
  }

  // Equivalencia exacta en plano
  const n = 200;
  const ds = 5;
  const curv = new Float64Array(n).fill(-0.01);
  const cero = new Float32Array(n);
  const plano = lapSim(curv, ds, REF_CAR);
  const conCeros = lapSim(curv, ds, REF_CAR, undefined, cero, cero);
  assert.equal(conCeros.time, plano.time);

  // Peralte favorable a derecha (curv < 0, angle < 0) aumenta la velocidad en curva
  const bankFav = new Float32Array(n).fill(-0.18);
  const conPeralte = lapSim(curv, ds, REF_CAR, undefined, undefined, bankFav);
  assert.ok(conPeralte.time < plano.time, `el peralte favorable debe bajar el tiempo (${conPeralte.time.toFixed(2)} < ${plano.time.toFixed(2)})`);

  // Pendiente: subida reduce velocidad en recta respecto a bajada
  const recta = new Float64Array(n);
  const subida = new Float32Array(n).fill(0.08);
  const bajada = new Float32Array(n).fill(-0.08);
  const tSub = lapSim(recta, ds, REF_CAR, undefined, subida).time;
  const tBaj = lapSim(recta, ds, REF_CAR, undefined, bajada).time;
  assert.ok(tSub > tBaj, `subir (${tSub.toFixed(2)} s) debe ser más lento que bajar (${tBaj.toFixed(2)} s)`);

  // buildTrack mantiene la calibración en Zandvoort y Spa
  const zand = buildTrack(CIRCUITS.zandvoort);
  const spa = buildTrack(CIRCUITS.spa);
  assert.ok(Number.isFinite(zand.refLap) && zand.refLap > 50);
  assert.ok(Number.isFinite(spa.refLap) && spa.refLap > 80);
});

test("continuidad de boxes: al salir a pista el coche aparece en el lado de boxes con psi=0 y velocidad límite", () => {
  const s = benchRace("silverstone", 42);
  while (s.leaderLap < 3 || s.flag !== "green") s.step();
  const c = s.cars.find((x) => x.loc === "track")!;
  const ps1 = (s.track.def.boxes.ladoSalida ?? s.track.def.boxes.lado) === "izquierda" ? -1 : 1;
  c.pitRequest = c.e.sets.find((k) => k !== c.tyres && !k.returned && k.c === "H")!.id;
  while (c.loc !== "pit") s.step();
  while (c.loc === "pit") s.step();
  assert.equal(c.loc, "track");
  assert.ok(Math.abs(c.psi ?? 0) <= 0.11, `psi al salir (tras 1 paso de lateral): ${c.psi}`);
  assert.ok(Math.sign(c.latOff ?? 0) === ps1, `debe salir por el lado de boxes (${ps1}), sale en ${c.latOff}`);
  assert.ok(Math.abs(c.v - s.track.pit.limit) < 2, `velocidad de salida ${c.v.toFixed(1)} vs límite ${s.track.pit.limit.toFixed(1)}`);
});



