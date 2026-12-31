// Partidas guardadas antes de mover la meta de un circuito (src/sim/origen.ts): se abren con cada coche donde estaba.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { buildTrack, type Track } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { desfaseMeta, mueveAgua, origenDe, trasladaInstantanea } from "../src/sim/origen";
import { buildTrackData, scEnBoxes } from "../src/ui/map3d/trazado";

const DIR = "tests/instantaneas-mexico/", MOMENTOS = ["parrilla", "salida", "entre-metas", "lider-entre-metas", "boxes", "roja", "a-la-parrilla", "parrilla-tras-roja", "relanzada", "cuadros", "lluvia", "clasificacion"];
const horas = JSON.parse(readFileSync(DIR + "horas.json", "utf8")) as Record<string, Record<string, Record<string, number>>>;
const lee = (n: string) => gunzipSync(readFileSync(`${DIR}${n}.json.gz`)).toString();
const abre = (raw: string, track: Track) => { const p = parseSnapshot(raw)!; return new Weekend(p.weekend, track, TEAMS, "-").restore(p) as any; };
const mexico = circuit("mexico").track, L = mexico.length, N = mexico.ms.length, D = desfaseMeta(mexico);
const mod = (x: number, m: number) => ((x % m) + m) % m;
const punto = (t: Track, s: number) => { const i = Math.floor(mod(s, t.length) / t.ds) % t.xs.length, j = (i + 1) % t.xs.length, w = mod(s, t.length) / t.ds - i; return [t.xs[i] + (t.xs[j] - t.xs[i]) * w, t.ys[i] + (t.ys[j] - t.ys[i]) * w]; };
/** El mismo circuito con la meta `m` metros más atrás (o más adelante, en negativo). */
function conMetaEn(id: string, m: number) {
  const { def, track: t } = circuit(id), n = t.xs.length, k = Math.round(m / t.ds), d = structuredClone(def);
  d.puntos = Array.from({ length: n }, (_, i) => [t.xs[mod(i - k, n)], t.ys[mod(i - k, n)]]);
  d.escala = 1; delete d.ancho; delete d.relieve;
  d.boxes = { ...def.boxes, entrada: def.boxes.entrada - k * t.ds, salida: def.boxes.salida + k * t.ds };
  return { track: buildTrack(d), D: k * t.ds };
}

test("México: la meta de antes está 231 m después de la de ahora", () => {
  assert.ok(Math.abs(D - 231.06) < 0.05, String(D));
  assert.equal(desfaseMeta(mexico, origenDe(mexico)), 0);
  for (const id of ["silverstone", "baku", "monaco", "miami", "melbourne"]) assert.equal(desfaseMeta(circuit(id).track), 0, id);
});

for (const n of MOMENTOS) test(`instantánea de main «${n}»: cada coche donde estaba, con sus vueltas y sus tiempos`, () => {
  const raw = lee(n), p = parseSnapshot(raw)!, a = p.sess as any, s = abre(raw, mexico), carrera = p.kind === "RACE";
  assert.equal(p.origen, undefined, "las de main no llevan referencia");
  const vivos = (xs: any[]) => xs.filter((c) => c.loc !== "out" && c.loc !== "garage").sort((x, y) => y.s - x.s).map((c) => c.id);
  assert.deepEqual(vivos(s.cars), vivos(a.cars), "mismo orden en pista");
  const cierran = new Set(trasladaInstantanea(p, mexico).cruces.map((x) => x.id));
  for (const o of a.cars) {
    const c = s.carById(o.id), quien = `${c.d.abrev} (${o.loc})`;
    assert.ok(Math.abs(c.s - o.s - D) < 1e-6, `${quien}: a ${c.s - 231 - o.s} m de donde estaba`);
    // lo que ya tenía cerrado no cambia; el que está entre las dos metas cierra una vuelta más
    assert.deepEqual(c.lapTimes.slice(0, o.lapTimes.length), o.lapTimes, quien);
    assert.equal(c.lapTimes.length - o.lapTimes.length <= (cierran.has(o.id) ? 1 : 0), true, quien);
    if (o.msK < 0) continue;
    assert.equal(c.msK, Math.floor(c.s / L) * N + s.msIndexAt(c.s), quien);
    if (carrera && o.loc !== "out") assert.equal(c.lapTimes.length, s.lapsDone(c), `${quien}: tantos tiempos como vueltas`);
    if (o.pit) assert.ok(Math.abs(c.s - (c.pit?.entryS ?? c.s) - (o.s - o.pit.entryS)) < 1e-6, `${quien}: mismo sitio del pit-lane`);
    if (o.redQ) for (const k of ["entry", "at"]) assert.ok(Math.abs(c.redQ[k] - o.redQ[k] - D) < 1e-6, quien);
    if (o.gridAt !== undefined) assert.ok(Math.abs(c.gridAt - o.gridAt - D) < 1e-6, quien);
    if (n === "parrilla-tras-roja") assert.ok(Math.abs(c.gridS - o.gridS - D) < 1e-6 && c.v === 0, quien);
    // la hora a la que pasó por la meta nueva, frente a la medida en aquella carrera
    for (const [v, t] of Object.entries(horas[n]?.[o.id] ?? {})) {
      const x = c.cross[+v * N];
      if (x !== undefined && +v * N > o.crossFrom) assert.ok(Math.abs(x - t) < 2.5, `${quien}, vuelta ${v}: ${x} y pasó a las ${t}`);
      if (n === "entre-metas" && cierran.has(o.id) && +v === s.lapsDone(c)) assert.ok(Math.abs(x - t) < 0.05 && c.lapStart === x, `${quien}: cierra la vuelta a su hora`);
    }
  }
  if (carrera && a.flag !== "red") assert.equal(s.leaderLap, Math.max(a.leaderLap, ...s.cars.filter((c: any) => c.loc !== "out").map((c: any) => s.lapsDone(c))));
  assert.equal(s.msParada, benchRace("mexico", 3).msParada, "el punto donde se decide parar es el de este circuito");
  const media = (w: ArrayLike<number>) => Array.from(w).reduce((x, y, i) => x + y * (mexico.ms[i].s1 - mexico.ms[i].s0), 0) / L;
  assert.ok(Math.abs(media(s.water) - media(a.water)) < 1e-9 && Math.abs(media(s.waterOff) - media(a.waterOff)) < 1e-9, "la misma agua");

  // una partida ya pasada a la meta de ahora no se vuelve a mover
  const otra = parseSnapshot(snapshotSession(s, p.weekend))!;
  assert.equal(trasladaInstantanea(otra, mexico).snap, otra);
  assert.deepEqual(abre(snapshotSession(s, p.weekend), mexico).cars.map((c: any) => [c.s, c.msK]), s.cars.map((c: any) => [c.s, c.msK]));
  // y abrir dos veces la misma da lo mismo: la guardada no se toca
  assert.deepEqual(new Weekend(p.weekend, mexico, TEAMS, "-").restore(p).cars.map((c) => c.s), s.cars.map((c: any) => c.s));
});

test("México, con partidas de main: la carrera acaba con sus vueltas y las llegadas en orden", () => {
  for (const n of ["roja", "parrilla-tras-roja", "cuadros"]) {
    const s = abre(lee(n), mexico), antes = s.order().filter((c: any) => c.loc === "fin").map((c: any) => c.id);
    if (n === "cuadros") {
      assert.equal(antes[0], (parseSnapshot(lee(n))!.sess as any).cars.find((c: any) => c.loc === "fin").id, "el ganador sigue siendo el que ya había llegado");
      assert.ok(antes.length > 1);
    }
    while (!s.finished) s.step();
    const r = s.results();
    assert.equal(r[0].laps, 71, n);
    assert.deepEqual(r.slice(0, antes.length).map((x: any) => x.id), antes, n);
  }
});

test("agua, amarillas y restos se quedan en su sitio de la pista", () => {
  const p = parseSnapshot(lee("lluvia"))!, a = p.sess as any, { snap } = trasladaInstantanea(p, mexico), b = snap.sess as any;
  assert.ok(a.yellows.length > 0);
  a.yellows.forEach((y: any, i: number) => {
    const m = mexico.ms[y.ms], centro = mod((m.s0 + m.s1) / 2 + D, L), z = mexico.ms[b.yellows[i].ms];
    assert.ok(centro >= z.s0 && centro < z.s1);
    assert.equal(b.yellows[i].until, y.until);
  });
  const charco = mexico.ms.map((m) => (m.i === 0 ? 1 : 0)), movido = mueveAgua(mexico, charco, D);
  assert.ok(movido[0] === 0 && movido[1] > 0.4 && movido[2] > 0.4 && movido.slice(3).every((x) => x === 0), movido.join(" "));
  // la pista que dejó la sesión anterior del día
  const { def } = circuit("mexico"), st = newWeekend(def.ronda, def, TEAMS, 1);
  for (const d of st.days) d.scenario = "seco";
  st.cierre = { kind: "FP1", day: 0, clock: 13 * 60, water: charco, waterOff: charco, rubber: 0.3 };
  const moja = (t: Track) => new Weekend(st, t, TEAMS, "-").conditions(0, 13 * 60).water.map((x) => x > 0.01);
  assert.deepEqual(moja(mexico).slice(0, 4), [false, true, true, false]);
  st.cierre.origen = origenDe(mexico);
  assert.deepEqual(moja(mexico).slice(0, 4), [true, false, false, false]);
});

test("instantáneas nuevas: guardan su meta, siguen igual y se abren si otro circuito mueve la suya", () => {
  for (const id of ["mexico", "silverstone"]) {
    const { def, track } = circuit(id), st = newWeekend(def.ronda, def, TEAMS, 9);
    for (const d of st.days) d.scenario = "seco";
    const wk = new Weekend(st, track, TEAMS, "-");
    st.results.Q = wk.entrants().map((e, i) => ({ id: e.id, pos: i + 1, best: 90, time: 0, laps: 0, status: "ok", stops: 0 }) as any);
    st.next = wk.sessions().indexOf("RACE");
    const s = wk.build("RACE") as any;
    while (s.leaderLap < 3) s.step();
    // con los coches repartidos alrededor de la meta
    while (mod(s.order()[0].s, s.L) < 150) s.step();
    const raw = snapshotSession(s, st), p = parseSnapshot(raw)!;
    assert.deepEqual(p.origen, origenDe(track));
    assert.equal(trasladaInstantanea(p, track).snap, p, "misma meta: ni se copia");
    // las de antes de los demás circuitos no llevan referencia y tampoco se mueven
    if (id === "silverstone") assert.equal(trasladaInstantanea({ ...p, origen: undefined }, track).cruces.length, 0);
    const igual = abre(raw, track);
    for (const m of [200, -200]) {
      const otro = conMetaEn(id, m), x = abre(raw, otro.track);
      assert.ok(Math.abs(desfaseMeta(otro.track, p.origen) - otro.D) < 0.1);
      for (const c of s.cars) {
        const y = x.carById(c.id), [x0, y0] = punto(track, c.s), [x1, y1] = punto(otro.track, y.s);
        // (con la meta más adelante, el que ya había cerrado la vuelta espera en ella: no la pierde)
        if (m > 0 || mod(c.s, s.L) > 200) assert.ok(Math.hypot(x1 - x0, y1 - y0) < 0.5, `${id} ${m} ${c.d.abrev} ${c.loc} ${c.s} → ${y.s} (${otro.D}), a ${Math.hypot(x1 - x0, y1 - y0)} m`);
        if (c.loc !== "out") assert.equal(y.lapTimes.length, x.lapsDone(y), `${id} ${m} ${c.d.abrev}`);
      }
    }
    for (let i = 0; i < 2000; i++) { s.step(); igual.step(); }
    assert.deepEqual(igual.cars.map((c: any) => c.s), s.cars.map((c: any) => c.s));
  }
});

test("tras la bandera roja, el coche de seguridad entra en boxes y no vuelve a salir a la pista", () => {
  for (const id of ["mexico", "silverstone"]) {
    const s = benchRace(id, 3) as any, T = buildTrackData(s.track, id, null) as any;
    while (s.leaderLap < 12) s.step();
    s.redFlag("prueba");
    let dentro = false, visto = 0;
    for (let i = 0; i < 60000 && !s.restartHold; i++) {
      s.step();
      if (s.flag !== "sc" || !s.gridForm) continue;
      const lider = s.carById(s.leaderId), { r, oculto } = scEnBoxes(T, s.track, s, lider, lider.s + 47);
      if (oculto) dentro = true; else { assert.ok(!dentro, `${id}: vuelve a verse con el líder a ${(lider.gridAt - lider.s).toFixed(0)} m de su casilla`); visto++; }
      if (r > 0) assert.ok(mod(lider.s + 47, s.L) > s.track.pit.entry - 200 || dentro);
    }
    assert.ok(dentro && visto > 100, id);
    // en una relanzada lanzada, recién dada la orden (líder en la meta) aún va por la pista
    const L = s.L, orden = { flag: "sc_in", gridForm: false, leaderLap: 20 };
    assert.equal(scEnBoxes(T, s.track, orden, { s: 20 * L - 0.5 }, 20 * L + 46.5).oculto, false);
    assert.equal(scEnBoxes(T, s.track, orden, { s: 21 * L - 20 }, 21 * L + 27).oculto, true);
  }
});
