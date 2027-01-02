// Partidas guardadas antes de mover la meta de un circuito (src/sim/origen.ts): se abren con cada coche donde estaba.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { buildTrack, limitesMs, type Track } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { desfaseMeta, mueveAgua, origenDe, trasladaInstantanea, type Origen } from "../src/sim/origen";
import { buildTrackData, scEnBoxes } from "../src/ui/map3d/trazado";

const MOMENTOS = ["parrilla", "salida", "entre-metas", "lider-entre-metas", "boxes", "roja", "a-la-parrilla", "parrilla-tras-roja", "relanzada", "cuadros", "lluvia", "clasificacion"];
const carpeta = (id: string) => `tests/instantaneas-${id}/`;
const lee = (n: string, id = "mexico") => gunzipSync(readFileSync(`${carpeta(id)}${n}.json.gz`)).toString();
const abre = (raw: string, track: Track) => { const p = parseSnapshot(raw)!; return new Weekend(p.weekend, track, TEAMS, "-").restore(p) as any; };
const mexico = circuit("mexico").track, L = mexico.length, N = mexico.ms.length, D = desfaseMeta(mexico);
const mod = (x: number, m: number) => ((x % m) + m) % m;
const punto = (t: Track, s: number) => { const i = Math.floor(mod(s, t.length) / t.ds) % t.xs.length, j = (i + 1) % t.xs.length, w = mod(s, t.length) / t.ds - i; return [t.xs[i] + (t.xs[j] - t.xs[i]) * w, t.ys[i] + (t.ys[j] - t.ys[i]) * w]; };
/** Límites (m) de los minisectores de las partidas de main: iguales y contados desde la meta de entonces. */
const msDeMain = (t: Track) => limitesMs(t.xs.length, t.celdas, 0).lim.map((x) => x * t.ds);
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
  for (const id of ["silverstone", "montreal", "suzuka"]) assert.equal(desfaseMeta(circuit(id).track), 0, id);
});

test("Bakú: la meta de antes está 147 m después de la de ahora, y la salida, 36 m después de la de ahora", () => {
  const { track } = circuit("baku"), d = desfaseMeta(track);
  assert.ok(Math.abs(d - 146.98) < 0.05, String(d));
  assert.equal(track.salida, 111);
  assert.equal(desfaseMeta(track, origenDe(track)), 0);
});

test("Miami: la meta de antes está 156 m después de la de ahora, y la salida no se ha movido", () => {
  const { track } = circuit("miami"), d = desfaseMeta(track);
  assert.ok(Math.abs(d - 156.04) < 0.05, String(d));
  assert.equal(track.salida, 156);
  assert.equal(desfaseMeta(track, origenDe(track)), 0);
});

test("Mónaco: la meta de antes está 24 m antes que la de ahora, y la salida va con ella", () => {
  const { track } = circuit("monaco"), d = desfaseMeta(track);
  assert.ok(Math.abs(d + 24) < 0.05, String(d));
  assert.equal(track.salida, 0);
  assert.equal(desfaseMeta(track, origenDe(track)), 0);
});

test("Melbourne: la meta de antes está 48 m después de la de ahora, y la salida va con ella", () => {
  const { track } = circuit("melbourne"), d = desfaseMeta(track);
  assert.ok(Math.abs(d - 48.01) < 0.05, String(d));
  assert.equal(track.salida, 0);
  assert.equal(desfaseMeta(track, origenDe(track)), 0);
});

test("Yeda: la meta de antes está 72 m después de la de ahora, y la salida, 178 m antes que la de ahora", () => {
  const { track } = circuit("jeddah"), d = desfaseMeta(track);
  assert.ok(Math.abs(d - 71.99) < 0.05, String(d));
  assert.equal(track.salida, 250);
  assert.equal(desfaseMeta(track, origenDe(track)), 0);
});

/** La meta que guardaban las partidas de #492 y #497, que ya llevaban la referencia. */
const META_GUARDADA: Record<string, Origen> = {
  baku: { x: 1063.576472, y: 413.730576, L: 5972.113430825314 },
  miami: { x: 37.946799999999996, y: 163.17124, L: 5422.367034237538, salida: 0 },
  monaco: { x: -320.1, y: -260.6, L: 3329.6540465371004, salida: 0 },
  melbourne: { x: -152.47665899999998, y: -428.06943899999993, L: 5263.282460334753, salida: 0 },
  jeddah: { x: 242.1981, y: -873.6075500000001, L: 6182.345882071821, salida: 0 },
};

for (const id of ["mexico", "baku", "miami", "monaco", "melbourne", "jeddah"]) for (const n of [...MOMENTOS, ...(id === "mexico" ? [] : ["llegando-a-la-parrilla"]), ...(id === "mexico" || id === "baku" ? [] : ["espera-en-parrilla"]), ...(id === "monaco" || id === "melbourne" || id === "jeddah" ? ["fila-roja"] : []), ...(id === "melbourne" || id === "jeddah" ? ["tras-la-espera"] : [])]) test(`${id}, instantánea de main «${n}»: cada coche donde estaba, con sus vueltas y sus tiempos`, () => {
  const { track } = circuit(id), L = track.length, N = track.ms.length, NA = track.celdas, D = desfaseMeta(track); // (NA: los minisectores de main)
  // las casillas van con la línea de salida: en México y Miami no se movió, y en Bakú, Mónaco, Melbourne y Yeda sí
  const G = id === "baku" || id === "monaco" || id === "melbourne" || id === "jeddah" ? track.salida : D;
  const horas = JSON.parse(readFileSync(carpeta(id) + "horas.json", "utf8")) as Record<string, Record<string, Record<string, number>>>;
  const raw = lee(n, id), p = parseSnapshot(raw)!, a = p.sess as any, s = abre(raw, track), carrera = p.kind === "RACE";
  assert.equal(p.origen, undefined, "las de main no llevan referencia");
  const vivos = (xs: any[]) => xs.filter((c) => c.loc !== "out" && c.loc !== "garage").sort((x, y) => y.s - x.s).map((c) => c.id);
  assert.deepEqual(vivos(s.cars), vivos(a.cars), "mismo orden en pista");
  const cierran = new Set(trasladaInstantanea(p, track).cruces.map((x) => x.id));
  // en Miami la vuelta mide 0,4 m menos al volver a medir el eje, y en Mónaco, 0,9: los metros acumulados se pasan en proporción
  const k = id === "miami" || id === "monaco" || id === "melbourne" || id === "jeddah" ? L / META_GUARDADA[id].L : 1;
  let entreMetas = 0; // con la meta más adelante (Mónaco): los que ya habían cerrado la vuelta y no han llegado a la de ahora
  for (const guardado of a.cars) {
    const o = { ...guardado, s: guardado.s * k, gridS: guardado.gridS * k };
    for (const [obj, campos] of [["pit", ["entryS"]], ["redQ", ["entry", "at"]]] as const) if (o[obj]) o[obj] = { ...o[obj], ...Object.fromEntries(campos.map((q) => [q, o[obj][q] * k])) };
    if (o.gridAt !== undefined) o.gridAt *= k;
    const c = s.carById(o.id), quien = `${c.d.abrev} (${o.loc})`;
    // parado en la parrilla, en su casilla de ahora; si iba hacia ella y ya la ha pasado, también; si no, donde estaba
    const parado = ["parrilla", "parrilla-tras-roja", "espera-en-parrilla"].includes(n) && o.loc === "track";
    const vueltas = Math.floor(o.s / L), entre = D < 0 && !parado && o.msK >= 0 && o.s >= 0 && o.s + D < vueltas * L, corre = o.loc !== "fin" && o.loc !== "out";
    if (entre && !corre) { // ya no corre: en la meta, que es lo que cuenta sus vueltas
      assert.ok(c.s >= vueltas * L && c.s < vueltas * L + 0.1 && s.lapsDone(c) === vueltas && c.cerradas === undefined, quien);
      assert.deepEqual(c.lapTimes, o.lapTimes, quien);
      continue;
    }
    if (entre) entreMetas++;
    assert.equal(c.cerradas, entre ? vueltas : undefined, quien);
    const sitio = parado ? o.s + G : o.gridAt !== undefined ? Math.min(o.s + D, o.gridAt + G) : o.s + D;
    assert.ok(Math.abs(c.s - sitio) < 1e-6, `${quien}: a ${c.s - sitio} m de su sitio`);
    // lo que ya tenía cerrado no cambia; el que está entre las dos metas cierra una vuelta más
    assert.deepEqual(c.lapTimes.slice(0, o.lapTimes.length), o.lapTimes, quien);
    assert.equal(c.lapTimes.length - o.lapTimes.length <= (cierran.has(o.id) ? 1 : 0), true, quien);
    if (o.msK < 0) continue;
    assert.equal(c.msK, entre ? vueltas * N : Math.floor(c.s / L) * N + s.msIndexAt(c.s), quien);
    if (entre) { // la vuelta está cerrada, a su hora si está parado o, si va en marcha, a la que pasará por la de ahora
      const cerro = o.crossArr[vueltas * NA - o.crossFrom], x = c.cross[vueltas * N];
      assert.ok(s.lapsDone(c) === vueltas && c.lapStart === (o.lapStart > 0 ? x : 0), quien);
      assert.ok(o.pit || o.redQ ? x === cerro : x > cerro && x < a.t + 1.2, `${quien}: ${x}, y cerró a las ${cerro}`);
    }
    if (carrera && o.loc !== "out") assert.equal(c.lapTimes.length, s.lapsDone(c), `${quien}: tantos tiempos como vueltas`);
    if (o.pit) assert.ok(Math.abs(c.s - (c.pit?.entryS ?? c.s) - (o.s - o.pit.entryS)) < 1e-6, `${quien}: mismo sitio del pit-lane`);
    if (o.redQ) for (const k of ["entry", "at"]) assert.ok(Math.abs(c.redQ[k] - o.redQ[k] - D) < 1e-6, quien);
    if (o.gridAt !== undefined) assert.ok(Math.abs(c.gridAt - o.gridAt - G) < 1e-6, quien);
    if (n !== "parrilla" && parado) assert.ok(Math.abs(c.gridS - o.gridS - G) < 1e-6 && c.v === 0, quien);
    // la hora a la que pasó por la meta nueva, frente a la medida en aquella carrera
    for (const [v, t] of Object.entries(horas[n]?.[o.id] ?? {})) {
      const x = c.cross[+v * N];
      if (x !== undefined && +v * NA > o.crossFrom) assert.ok(Math.abs(x - t) < 2.5, `${quien}, vuelta ${v}: ${x} y pasó a las ${t}`);
      if (n === "entre-metas" && cierran.has(o.id) && +v === s.lapsDone(c)) assert.ok(Math.abs(x - t) < 0.05 && c.lapStart === x, `${quien}: cierra la vuelta a su hora`);
    }
  }
  if (id === "monaco" && ["lider-entre-metas", "entre-metas", "boxes", "fila-roja", "clasificacion"].includes(n)) assert.ok(entreMetas >= ({ "entre-metas": 2, "fila-roja": 3 }[n] ?? 1), `solo ${entreMetas} entre las dos metas`);
  if (carrera && a.flag !== "red") assert.equal(s.leaderLap, Math.max(a.leaderLap, ...s.cars.filter((c: any) => c.loc !== "out").map((c: any) => s.lapsDone(c))));
  assert.equal(s.msParada, benchRace(id, 3).msParada, "el punto donde se decide parar es el de este circuito");
  const media = (w: ArrayLike<number>, lim: number[]) => Array.from(w).reduce((x, y, i) => x + y * (lim[i + 1] - lim[i]), 0) / L;
  const lim0 = msDeMain(track), lim1 = [...track.ms.map((m) => m.s0), L];
  assert.ok(Math.abs(media(s.water, lim1) - media(a.water, lim0)) < 1e-9 && Math.abs(media(s.waterOff, lim1) - media(a.waterOff, lim0)) < 1e-9, "la misma agua");

  // una partida ya pasada a la meta de ahora no se vuelve a mover
  const otra = parseSnapshot(snapshotSession(s, p.weekend))!;
  assert.equal(trasladaInstantanea(otra, track).snap, otra);
  assert.deepEqual(abre(snapshotSession(s, p.weekend), track).cars.map((c: any) => [c.s, c.msK]), s.cars.map((c: any) => [c.s, c.msK]));
  // las que ya guardaban dónde estaba la meta se abren igual
  if (META_GUARDADA[id]) {
    const con = { ...p, origen: META_GUARDADA[id] };
    assert.deepEqual(trasladaInstantanea(con, track), trasladaInstantanea(p, track));
  }
  // y abrir dos veces la misma da lo mismo: la guardada no se toca
  assert.deepEqual(new Weekend(p.weekend, track, TEAMS, "-").restore(p).cars.map((c) => c.s), s.cars.map((c: any) => c.s));
});

for (const id of ["mexico", "baku", "miami", "monaco", "melbourne", "jeddah"]) test(`${id}, con partidas de main: la carrera acaba con sus vueltas y las llegadas en orden`, () => {
  for (const n of ["parrilla", "roja", "parrilla-tras-roja", "cuadros", ...(id === "monaco" || id === "melbourne" || id === "jeddah" ? ["entre-metas", "boxes", "fila-roja"] : [])]) {
    const s = abre(lee(n, id), circuit(id).track), acaban = s.order().filter((c: any) => c.loc === "fin");
    // (en Yeda, un doblado ya ha llegado: queda detrás de los que siguen en la vuelta del ganador)
    const antes = acaban.filter((c: any) => s.lapsDone(c) === s.lapsDone(acaban[0])).map((c: any) => c.id);
    if (n === "cuadros") {
      assert.equal(antes[0], (parseSnapshot(lee(n, id))!.sess as any).cars.filter((c: any) => c.loc === "fin").sort((x: any, y: any) => x.finishT - y.finishT)[0].id, "el ganador sigue siendo el que ya había llegado");
      assert.ok(antes.length > 1);
    }
    while (!s.finished) s.step();
    for (const c of s.cars as any[]) if (c.loc === "fin") assert.equal(c.lapTimes.length, s.lapsDone(c), `${n}: ${c.d.abrev}, ni una vuelta de más ni de menos`);
    const r = s.results();
    const meta = { mexico: 71, baku: 51, miami: 57, monaco: 78, melbourne: 58, jeddah: 50 }[id]!;
    if (s.flag === "red") assert.ok(r[0].laps > 0 && r[0].laps <= meta && r[0].laps <= s.leaderLap, n);
    else assert.equal(r[0].laps, meta, n);
    assert.deepEqual(r.slice(0, antes.length).map((x: any) => x.id), antes, n);
  }
});

test("Miami, casilla 19: el que espera justo encima de la meta la pasa al colocarse la parrilla, no al llegar", () => {
  const { track } = circuit("miami"), PER = 20, V = 16;
  const horas = JSON.parse(readFileSync(carpeta("miami") + "horas.json", "utf8"));
  // en «espera-en-parrilla» lleva 23,5 s parado cuando llega el último; en la otra, él es de los últimos en llegar
  for (const n of ["parrilla-tras-roja", "espera-en-parrilla"]) {
    const real = horas[n][PER][V], raw = lee(n, "miami");
    const bien = (s: any, cuando: string) => {
      const c = s.carById(PER), x = c.cross[V * s.N];
      assert.equal(c.d.abrev, "PER");
      assert.ok(Math.abs(x - real) < 0.05 && Math.abs(c.lapStart - real) < 0.05, `${n}, ${cuando}: ${x} y pasó a las ${real}`);
      // pasa después que todos los que tiene delante
      for (const o of s.cars) if (o.loc === "track" && o.s > c.s) assert.ok(o.cross[V * s.N] < x, `${n}, ${cuando}: ${o.d.abrev}`);
    };
    const s = abre(raw, track), t = s.t;
    assert.ok(s.restartHold && Math.abs(s.carById(PER).s - V * s.L) < 0.1);
    bien(s, "en los semáforos");
    // el reloj no corre durante los semáforos, así que da igual en qué momento se guardara
    while (s.restartHold) s.step();
    assert.equal(s.t, t);
    bien(s, "al apagarse");
    // guardada con los semáforos recién apagados, antes de moverse
    const p = parseSnapshot(raw)!;
    Object.assign(p.sess, { restartHold: false, launchT: p.sess.t });
    bien(new Weekend(p.weekend, track, TEAMS, "-").restore(p), "guardada al apagarse");
  }
});

test("Mónaco, tras la bandera roja: ninguna casilla cae cerca de la meta nueva, y esperar más no cambia las vueltas", () => {
  const { track } = circuit("monaco"), D = desfaseMeta(track);
  // la hora de paso solo es dudosa si la meta cae justo antes de una casilla (Miami, la 19): aquí la primera queda a 36 m
  const falta = Array.from({ length: 22 }, (_, i) => -12 - 8 * i + D);
  assert.ok(falta.every((x) => Math.abs(x) > 35), falta.join(" "));
  for (const n of ["parrilla-tras-roja", "espera-en-parrilla"]) {
    const raw = lee(n, "monaco"), a = parseSnapshot(raw)!.sess as any, s = abre(raw, track), t = s.t;
    assert.ok(s.restartHold && a.restartHold);
    const fila = s.order().filter((c: any) => c.loc === "track"), meta = Math.round((fila[0].s + 12) / s.L) * s.L;
    fila.forEach((c: any, i: number) => assert.ok(Math.abs(c.s - (meta - 12 - i * 8)) < 0.6, `${n}: ${c.d.abrev} en su casilla`));
    const horas = new Map(s.cars.map((c: any) => [c.id, [c.lapStart, c.lapTimes.length]]));
    while (s.restartHold) s.step();
    assert.equal(s.t, t, "el reloj no corre con los semáforos");
    for (const c of fila) assert.deepEqual([c.lapStart, c.lapTimes.length], horas.get(c.id), `${n}: ${c.d.abrev}`);
    // al arrancar, cada uno cierra la vuelta al pasar por la meta, en orden y con su tiempo
    while (fila.some((c: any) => c.loc === "track" && c.s < meta + 100)) s.step();
    for (const c of fila) if (c.loc === "track") {
      const [antes, vueltas] = horas.get(c.id) as number[], k = Math.round(meta / s.L) * s.N;
      assert.ok(c.lapTimes.length === vueltas + 1 && c.cross[k] > t && Math.abs(c.lapTimes.at(-1) - (c.cross[k] - antes)) < 1e-6, `${n}: ${c.d.abrev}`);
    }
  }
});

test("agua, amarillas y restos se quedan en su sitio de la pista", () => {
  const p = parseSnapshot(lee("lluvia"))!, a = p.sess as any, { snap } = trasladaInstantanea(p, mexico), b = snap.sess as any;
  assert.ok(a.yellows.length > 0);
  const lim = msDeMain(mexico);
  a.yellows.forEach((y: any, i: number) => {
    const centro = mod((lim[y.ms] + lim[y.ms + 1]) / 2 + D, L), z = mexico.ms[b.yellows[i].ms];
    assert.ok(centro >= z.s0 && centro < z.s1);
    assert.equal(b.yellows[i].until, y.until);
  });
  const charco = Array.from({ length: mexico.celdas }, (_, i) => (i === 0 ? 1 : 0)), movido = mueveAgua(mexico, charco, D);
  // los minisectores no se mueven con la meta: el primero de entonces es, entero, el tercero de ahora (el primero de
  // ahora es lo que queda, tras la meta, del que esta parte)
  assert.deepEqual(movido, mexico.ms.map((m) => (m.i === 2 ? 1 : 0)));
  // la pista que dejó la sesión anterior del día
  const { def } = circuit("mexico"), st = newWeekend(def.ronda, def, TEAMS, 1);
  for (const d of st.days) d.scenario = "seco";
  st.cierre = { kind: "FP1", day: 0, clock: 13 * 60, water: charco, waterOff: charco, rubber: 0.3 };
  const moja = (t: Track) => new Weekend(st, t, TEAMS, "-").conditions(0, 13 * 60).water.map((x) => x > 0.01);
  assert.deepEqual(moja(mexico).slice(0, 4), [false, false, true, false]);
  const partida = mexico.ms.map((m) => (m.parte ? 1 : 0));
  Object.assign(st.cierre, { origen: origenDe(mexico), water: partida, waterOff: partida });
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
        // (el que ya no corre se deja en la meta, que es lo que cuenta sus vueltas)
        if (m > 0 || mod(c.s, s.L) > 200 || c.loc === "track" || c.loc === "pit") assert.ok(Math.hypot(x1 - x0, y1 - y0) < 0.5, `${id} ${m} ${c.d.abrev} ${c.loc} ${c.s} → ${y.s} (${otro.D}), a ${Math.hypot(x1 - x0, y1 - y0)} m`);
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
