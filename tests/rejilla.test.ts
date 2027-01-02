// Mover la meta de un circuito no cambia dónde se adelanta, dónde se abre el Modo X ni dónde se mide el segundo
// (`rejilla` en data/circuitos/ID.json, `zonasDe` en src/sim/track.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { desfaseMeta, mueveAgua, origenDe, trasladaInstantanea } from "../src/sim/origen";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";
import { buildTrack, iniciosSector, limitesMs, type Track } from "../src/sim/track";
import { PERALTES } from "../src/sim/peraltes";
import { Weekend, newWeekend } from "../src/sim/weekend";

type Zonas = { adelanta: number[][]; x: number[][]; drs: number[][]; mo: number[]; det: number[]; sectores: number[]; frenadas: number[] };
/** Lo que había en main (ffc6650) antes de mover las seis metas, en metros desde la meta de entonces
 *  (actualizado en Yeda y Mónaco tras incorporar relieve y peraltes en lapSimRun en el Bloque 7). */
const ANTES: Record<string, Zonas> = {
  melbourne: {adelanta: [[150, 0.58], [300.1, 0.87], [903.2, 0.66], [1053.3, 0.78], [1803.4, 0.35], [4060, 0.66]], x: [[600.1, 753.2], [3459.8, 3609.9], [3759.9, 3910], [4813.2, 150]], drs: [[3459.8, 3609.9], [4813.2, 150]], mo: [4663.1], det: [3309.8, 4663.1], sectores: [1803.4, 3609.9], frenadas: [234, 957, 1152, 1365, 1761, 3199, 3361, 3994, 4291, 4522, 4699]},
  jeddah: {adelanta: [[303, 1], [453, 0.18], [905.9, 0.6], [2261.7, 0.45]], x: [[752.9, 905.9], [1958.8, 2261.8], [4523.5, 4673.5], [5579.4, 303]], drs: [[1958.8, 2261.8], [5579.4, 303]], mo: [5429.4], det: [1808.8, 5429.4], sectores: [2111.8, 4223.6], frenadas: [342, 474, 876, 1119, 1305, 1518, 1629, 2259, 2940, 4160, 4442, 5414]},
  mexico: {adelanta: [[762.2, 0.34], [915.3, 1], [1677.5, 1], [2289.6, 0.34], [3204.9, 0.21], [3357.9, 0.67]], x: [[459.1, 762.2], [1374.4, 1677.5], [2136.6, 2289.6], [3051.8, 3204.9], [3967.1, 306.1]], drs: [[459.1, 762.2], [4120.1, 306.1]], mo: [3967.1], det: [306.1, 3967.1], sectores: [1527.4, 2898.8], frenadas: [861, 1038, 1704, 1861, 1981, 2293, 2521, 2689, 3307, 3523, 3724]},
  baku: {adelanta: [[0, 0.91], [150, 1], [446.9, 0.25], [596.9, 0.1], [1193.8, 0.65], [1343.8, 1], [2240.7, 0.51], [2387.6, 0.58], [2987.6, 0.13], [3134.5, 0.35], [3584.5, 0.6], [3881.4, 0.38], [4328.4, 0.33]], x: [[300, 446.9], [596.9, 1193.8], [1643.8, 1790.7], [2090.7, 2240.7], [2837.6, 2987.6], [4181.4, 4328.4], [4628.3, 4778.3], [4928.3, 5525.2], [5672.2, 0]], drs: [[596.9, 1193.8], [4928.3, 5525.2]], mo: [446.9], det: [446.9, 4778.3], sectores: [2090.7, 4031.4], frenadas: [48, 423, 1263, 1533, 1854, 2292, 2529, 2652, 2730, 3087, 3506, 3857, 4325, 4499]},
  miami: {adelanta: [[150, 1], [903.2, 0.32], [2862.7, 0.78], [4669.2, 1]], x: [[753.2, 903.2], [1806.5, 1959.5], [2109.5, 2259.6], [2559.6, 2712.7], [3615.9, 4669.2], [5272.3, 150]], drs: [[3615.9, 4669.2], [5272.3, 150]], mo: [3462.9], det: [3462.9, 5122.3], sectores: [1806.5, 3615.9], frenadas: [150, 321, 429, 915, 1080, 1239, 1371, 2893, 3058, 3217, 3289, 3418, 4666]},
  monaco: {adelanta: [], x: [[302.9, 452.8], [1514.4, 1664.4], [3178.8, 0]], drs: [], mo: [3179.7], det: [], sectores: [1211.9, 2270.8], frenadas: [150, 501, 699, 840, 1092, 1248, 1347, 1431, 2040, 2349, 2517, 2682, 2877, 3009]},
};
const mod = (x: number, m: number) => ((x % m) + m) % m;
const def = (id: string) => structuredClone(circuit(id).def);
/** Las zonas de un circuito, con los metros contados desde `D` metros después de su meta. */
function zonas(t: Track, D: number): Zonas {
  const N = t.ms.length, m = (s: number) => mod(s - D, t.length);
  const tramos = (k: "xZone" | "drs") => t.ms.filter((x, i) => x[k] && !t.ms[(i - 1 + N) % N][k]).map((x) => {
    let q = x.i;
    while (t.ms[(q + 1) % N][k]) q++;
    return [m(x.s0), m(t.ms[q % N].s1)];
  });
  const en = (k: "moDetect" | "drsDetect") => t.ms.filter((x) => x[k]).map((x) => m(x.s0));
  return {
    adelanta: t.ms.filter((x) => x.overtake > 0 && !x.sigue).map((x) => [m(x.s0), x.overtake]), x: tramos("xZone"), drs: tramos("drs"),
    mo: en("moDetect"), det: en("drsDetect"), sectores: [1, 2].map((s) => m(t.ms.find((x) => x.sector === s)!.s0)), frenadas: t.curvas.map((c) => m(c.frena)),
  };
}
/** Las mismas marcas, cada una a menos de `tol` metros de la suya. `L`: por si una cae a cada lado de la meta. */
function iguales(a: number[], b: number[], L: number, tol: number, que: string) {
  assert.equal(a.length, b.length, `${que}: ${a.map(Math.round)} y eran ${b.map(Math.round)}`);
  for (const x of b) assert.ok(a.some((y) => Math.abs(mod(y - x + L / 2, L) - L / 2) <= tol), `${que}: falta ${x.toFixed(0)} en ${a.map(Math.round)}`);
}
function compara(id: string, a: Zonas, b: Zonas, L: number, tol = 1.5) {
  iguales(a.adelanta.map((x) => x[0]), b.adelanta.map((x) => x[0]), L, tol, `${id}, frenadas donde se adelanta`);
  for (const [s, k] of b.adelanta) assert.ok(a.adelanta.some(([s1, k1]) => Math.abs(mod(s1 - s + L / 2, L) - L / 2) <= tol && Math.abs(k1 - k) < 0.02), `${id}: ${k} en ${s}`);
  for (const i of [0, 1]) {
    iguales(a.x.map((x) => x[i]), b.x.map((x) => x[i]), L, tol, `${id}, Modo X`);
    iguales(a.drs.map((x) => x[i]), b.drs.map((x) => x[i]), L, tol, `${id}, DRS`);
  }
  iguales(a.mo, b.mo, L, tol, `${id}, detección`);
  iguales(a.det, b.det, L, tol, `${id}, detección del DRS`);
  iguales(a.sectores, b.sectores, L, tol, `${id}, sectores`);
  iguales(a.frenadas, b.frenadas, L, 7, `${id}, curvas`);
}

for (const id of Object.keys(ANTES)) test(`${id}: las zonas siguen donde estaban antes de mover la meta`, () => {
  const d = def(id), t = buildTrack(d), D = desfaseMeta(t); // de la meta de ahora a la de entonces
  assert.ok(Math.abs(D - d.rejilla) < 0.1, `el ancla está en la meta de entonces: ${D} y ${d.rejilla}`);
  compara(id, zonas(t, D), ANTES[id], t.length);
  // y sin el ancla, no
  if (id !== "baku") assert.throws(() => { const s = buildTrack({ ...d, rejilla: undefined }); compara(id, zonas(s, D), ANTES[id], s.length); });
});

/**
 * El mismo circuito con la meta `m` metros más atrás (negativo: más adelante), como lo deja trasladar-meta.ts: la misma
 * línea, empezada en otro punto. Volver a muestrearla no valdría: hay frenadas en el umbral justo (México, Bakú).
 */
function mueve(id: string, m: number) {
  const d = def(id), t = buildTrack(structuredClone(d)), S = Math.round(m / t.ds) * t.ds, corte = mod(-S, t.length);
  const p: number[][] = d.puntos.map((q: number[]) => q.map((x) => x * (d.escala ?? 1)));
  assert.ok(t.length / p.length < 15, `${id}: hace falta un eje denso`);
  let i = 0, s = 0;
  const largo = (k: number) => Math.hypot(p[(k + 1) % p.length][0] - p[k][0], p[(k + 1) % p.length][1] - p[k][1]);
  while (s + largo(i) <= corte) s += largo(i++);
  const f = (corte - s) / largo(i), q = p[(i + 1) % p.length], meta = [0, 1].map((e) => p[i][e] + (q[e] - p[i][e]) * f);
  d.puntos = [meta, ...p.slice(i + 1), ...p.slice(0, f > 1e-9 ? i + 1 : i)];
  d.escala = 1; delete d.ancho;
  if (Array.isArray(d.relieve?.m)) d.relieve = { ...d.relieve, m: d.relieve.m.map((_: number, k: number, a: number[]) => { const x = mod(k - (S / t.length) * a.length, a.length), i0 = Math.floor(x); return a[i0] + (a[(i0 + 1) % a.length] - a[i0]) * (x - i0); }) };
  if (PERALTES[id]) d.peraltes = PERALTES[id].map((b) => ({ ...b, s0: mod(b.s0 + S, t.length), s1: mod(b.s1 + S, t.length) }));
  d.boxes = { ...d.boxes, entrada: d.boxes.entrada - S, salida: d.boxes.salida + S };
  d.rejilla = (d.rejilla ?? 0) + S;
  return { t: buildTrack(d), S, antes: t };
}

test("un traslado futuro, hacia atrás o hacia delante, no pierde ni duplica zonas", () => {
  for (const id of ["melbourne", "mexico", "miami", "baku", "silverstone", "austin", "spa", "suzuka"]) for (const m of [-150, -90, -24, 30, 75, 160]) {
    const { t, S, antes } = mueve(id, m), a = zonas(t, S), b = zonas(antes, 0), quien = `${id} ${m}`;
    // (la suma, con holgura: Bakú tiene una frenada en un umbral justo, y el último decimal del paso del eje la cambia 0,13)
    const suma = (z: Zonas) => z.adelanta.reduce((x, y) => x + y[1], 0);
    assert.equal(a.adelanta.length, b.adelanta.length, quien);
    assert.ok(Math.abs(suma(a) - suma(b)) < (id === "baku" ? 0.15 : 0.02), `${quien}: ${suma(a)} y eran ${suma(b)}`);
    iguales(a.adelanta.map((x) => x[0]), b.adelanta.map((x) => x[0]), t.length, 1.5, `${quien}, frenadas donde se adelanta`);
    for (const k of ["mo", "det"] as const) iguales(a[k], b[k], t.length, 1.5, `${quien}, ${k}`);
    for (const k of ["x", "drs"] as const) for (const i of [0, 1]) iguales(a[k].map((x) => x[i]), b[k].map((x) => x[i]), t.length, 1.5, `${quien}, ${k}`);
    iguales(a.sectores, b.sectores, t.length, 1.5, `${quien}, sectores`);
    iguales(a.frenadas, b.frenadas, t.length, 7, `${quien}, curvas`);
  }
});

test("los minisectores cubren la vuelta y empiezan en la meta, y la celda que esta parte sigue siendo una", () => {
  for (const id of ["silverstone", "mexico", "monaco"]) {
    const { def: d } = circuit(id);
    for (let r = -300; r <= 300; r += 7) {
      const t = buildTrack({ ...d, rejilla: r }), N = t.ms.length, C = t.celdas, celda = t.length / C;
      assert.ok(t.ms[0].s0 === 0 && Math.abs(t.ms[N - 1].s1 - t.length) < 1e-6);
      t.ms.forEach((m, i) => {
        assert.ok(i === 0 || m.s0 === t.ms[i - 1].s1);
        assert.ok(m.s1 - m.s0 > 2.9 && m.s1 - m.s0 < celda + 3, `${id} ${r}: ${m.i} mide ${m.s1 - m.s0}`);
        assert.ok(Number.isFinite(m.throttle) && Number.isFinite(m.cornerSens));
      });
      assert.equal(t.ms.filter((m) => m.moDetect).length, 1);
      const a = t.ms[0], b = t.ms[N - 1];
      assert.equal(N, a.sigue ? C + 1 : C);
      if (!a.sigue) assert.ok(t.ms.every((m) => m.parte === undefined));
      else {
        assert.ok(Math.abs(a.parte! + b.parte! - 1) < 1e-9 && Math.abs(a.s1 + t.length - b.s0 - celda) < 3.1, `${id} ${r}`);
        for (const k of ["vAvg", "throttle", "overtake", "xZone", "drs", "cornerSens", "aero", "x", "y"] as const) assert.equal(a[k], b[k]);
        assert.ok(Math.abs(a.tByGrip[12] / a.parte! - b.tByGrip[12] / b.parte!) < 1e-9);
      }
      assert.deepEqual([...new Set(t.ms.map((m) => m.sector))], [0, 1, 2]);
    }
  }
  assert.deepEqual(limitesMs(100, 4, 0), { lim: [0, 25, 50, 75, 100], primera: 0, desde: [0, 25, 50, 75, 100] });
  assert.deepEqual(limitesMs(100, 4, 10), { lim: [0, 10, 35, 60, 85, 100], primera: 3, desde: [-15, 10, 35, 60, 85] });
  assert.deepEqual(limitesMs(100, 4, -10), { lim: [0, 15, 40, 65, 90, 100], primera: 0, desde: [-10, 15, 40, 65, 90] });
  assert.deepEqual(limitesMs(100, 4, 25).lim, [0, 25, 50, 75, 100]);
  assert.deepEqual(iniciosSector(35, 0), [12, 24]);
  assert.deepEqual(iniciosSector(35, 34), [13, 25]);
  assert.deepEqual(iniciosSector(30, 12), [10, 20], "la meta, más allá de la primera línea: tercios de la vuelta");
});

test("los demás circuitos no llevan ancla y sus minisectores son los de siempre", () => {
  for (const id of ["silverstone", "zandvoort", "spa"]) {
    const { track: t } = circuit(id), n = t.xs.length, N = t.ms.length;
    assert.ok(t.rejilla === 0 && t.celdas === N && !("sigue" in t.ms[0]) && !("parte" in t.ms[0]));
    t.ms.forEach((m, k) => assert.ok(m.s0 === Math.round((k * n) / N) * t.ds && m.sector === Math.min(2, Math.floor((3 * k) / N))));
    assert.equal("rejilla" in origenDe(t), false);
  }
});

test("en carrera, el DRS de México y el Modo X de Miami se abren donde en main, y cruzar la meta a media celda solo cambia de vuelta", () => {
  // principio de la recta de meta, en metros desde la meta de main (ANTES)
  for (const [id, year, campo, abre] of [["mexico", 2025, "drs", 4120.1], ["miami", 2026, "xMode", 5272.3]] as const) {
    const s = benchRace(id, 3, true, false, year) as any, t = s.track as Track, D = desfaseMeta(t), L = t.length, fin = t.ms[t.ms.length - 1];
    assert.ok(t.ms[0].sigue && fin.parte);
    let abiertos = 0, cruces = 0;
    while (s.leaderLap < 9 || (cruces <= 100 && s.leaderLap < 20)) {
      const antes = s.cars.map((c: any) => ({ s: c.s, abierto: c[campo], ruido: c.noise - (c.lapNoise ?? 0), v: c.v, k: c.msK }));
      s.step();
      s.cars.forEach((c: any, i: number) => {
        const a = antes[i];
        if (c.loc !== "track" || a.k < 1 || s.flag !== "green") return;
        const p = mod(c.s - D, L);
        if (c[campo] && !a.abierto && p > abre - 300 && p < abre + 300) { abiertos++; assert.ok(p >= abre - 1.5 && p < abre + 12, `${id}, ${c.d.abrev}: se abre en ${p.toFixed(0)}`); }
        if (Math.floor(c.s / L) === Math.floor(a.s / L) || c.msK % s.N) return;
        cruces++;
        assert.equal(c[campo], a.abierto, "sigue como iba");
        assert.ok(Math.abs(c.noise - (c.lapNoise ?? 0) - a.ruido) < 1e-12, "sin otra tirada de ruido");
        const h = c.cross, m = s.lapsDone(c) * s.N;
        if (m >= 2 * s.N) {
          const x = [m - s.N, m - s.N + s.secStart[1], m - s.N + s.secStart[2], m].map((k) => h[k]);
          assert.ok(x.every((y, j) => !j || y > x[j - 1]));
          for (const j of [0, 1, 2]) assert.ok(Math.abs(c.secLast[j] - (x[j + 1] - x[j])) < 1e-9, `${id}, ${c.d.abrev}: sector ${j + 1}`);
          assert.ok(Math.abs(c.secLast[0] + c.secLast[1] + c.secLast[2] - c.lapTimes.at(-1)) < 1e-6, "los tres sectores suman la vuelta");
        }
      });
      assert.equal(s.water[0], s.water[s.N - 1]);
    }
    assert.ok(abiertos > 5 && cruces > 100, `${id}: ${abiertos} y ${cruces}`);
    // lo que se reparte en la vuelta sigue sumando lo mismo, y los dos trozos gastan y cargan al mismo ritmo
    for (const k of ["ersIn", "ersOut"]) {
      assert.ok(Math.abs(s[k].reduce((a: number, b: number) => a + b, 0) - 1) < 1e-9);
      assert.ok(Math.abs(s[k][0] / s.tRef[0] - s[k][s.N - 1] / s.tRef[s.N - 1]) < 1e-9);
    }
  }
});

test("una partida con la meta en su sitio y los minisectores de antes se pasa a los de ahora", () => {
  const { def: d, track } = circuit("melbourne"), viejo = buildTrack({ ...structuredClone(d), rejilla: undefined });
  const st = newWeekend(d.ronda, d, TEAMS, 9);
  for (const x of st.days) x.scenario = "seco";
  const wk = new Weekend(st, viejo, TEAMS, "-");
  st.results.Q = wk.entrants().map((e, i) => ({ id: e.id, pos: i + 1, best: 90, time: 0, laps: 0, status: "ok", stops: 0 }) as any);
  st.next = wk.sessions().indexOf("RACE");
  const s = wk.build("RACE") as any;
  while (s.leaderLap < 3) s.step();
  const p = parseSnapshot(snapshotSession(s, st))!, x = new Weekend(p.weekend, track, TEAMS, "-").restore(p) as any;
  assert.equal(p.origen!.rejilla, undefined);
  assert.equal(trasladaInstantanea(p, track).cruces.length, 0);
  for (const c of s.cars) {
    const y = x.carById(c.id);
    assert.equal(y.s, c.s);
    assert.deepEqual(y.lapTimes, c.lapTimes);
    if (c.loc === "track") assert.equal(y.msK, Math.floor(y.s / x.L) * x.N + x.msIndexAt(y.s), c.d.abrev);
    // el paso por la meta, a su hora; y los demás, en orden
    if (c.loc === "track") {
      const k = s.lapsDone(c) * s.N, q0 = s.lapsDone(c) * x.N;
      assert.ok(Math.abs(y.cross[q0] - c.cross[k]) < 2e-3, `${c.d.abrev}: ${y.cross[q0]} y ${c.cross[k]}`);
      for (let q = q0 - x.N + 1; q <= y.msK; q++) assert.ok(y.cross[q] > y.cross[q - 1], `${c.d.abrev} ${q}`);
    }
  }
  for (let i = 0; i < 3000; i++) x.step();
  const otra = parseSnapshot(snapshotSession(x, p.weekend))!;
  assert.deepEqual(otra.origen!.rejilla, track.rejilla);
  assert.equal(trasladaInstantanea(otra, track).snap, otra, "con la rejilla de ahora no se toca");
  // un charco se queda en su sitio
  const charco = viejo.ms.map((m) => +(m.i === 20)), agua = mueveAgua(track, charco, 0), en = viejo.ms[20];
  track.ms.forEach((m) => assert.equal(agua[m.i] > 0, m.s0 < en.s1 - 1 && m.s1 > en.s0 + 1 || !!m.parte && agua[0] > 0));
});

test("en clasificación, cruzar la meta en celda partida activa el ERS de vuelta lanzada desde ms[0]", () => {
  for (const id of ["baku", "monaco"]) {
    const { def: d, track } = circuit(id);
    const st = newWeekend(d.ronda, d, TEAMS, 42);
    for (const x of st.days) x.scenario = "seco";
    const wk = new Weekend(st, track, TEAMS, "-");
    st.next = wk.sessions().indexOf("Q");
    const s = wk.build("Q") as any, fase = new Map<number, string>();
    let lanzadas = 0;
    while (!s.finished && s.wall < 600) {
      s.step();
      for (const c of s.cars) {
        const ph = c.run?.phase ?? "";
        if (ph === "push" && fase.get(c.id) !== "push" && c.msK % s.N === 0) {
          lanzadas++;
          assert.ok(c.ers > 0, `${id}, ${c.d.abrev}: arrancó vuelta lanzada en ms[0] con ers=${c.ers}`);
        }
        fase.set(c.id, ph);
      }
    }
    assert.ok(lanzadas >= 10, `${id}: solo ${lanzadas} vueltas lanzadas`);
  }
});
