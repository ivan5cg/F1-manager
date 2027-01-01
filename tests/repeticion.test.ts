import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import { DURA_TOQUE, esIncidenteVisual, papelToque, reaccionToque } from "../src/ui/map3d/danos";
import {
  CLIP_POST_PAUSA,
  interpolarFrame,
  recortarClip,
  resolverPuntoDesdeRec,
  ventanaReplay,
  type RecCar,
  type RecFrame,
} from "../src/ui/map3d/repeticion";
import { Paralelos } from "../src/ui/map3d/paralelos";

function recCar(s: number, lNorm: number, v = 60, wing = 0, enPista = 1): RecCar {
  return [s, lNorm, 0, 0, 0, 0, 1, 0, 0, 0, null, -1, 0, v, s, 0, 0, 0, 0, 0, 0, wing, enPista];
}

function frame(t: number, entries: [number, RecCar][]): RecFrame {
  return { t, cars: new Map(entries) };
}

test("esIncidenteVisual solo admite incidentes visuales reales y excluye averías o garaje", () => {
  for (const code of ["toque", "carambola", "pinchazo", "pinchazoRestos", "trompo", "salida"]) {
    assert.equal(esIncidenteVisual({ kind: "incident", code }), true, `debe incluir ${code}`);
  }
  assert.equal(esIncidenteVisual({ kind: "incident", code: "abandono", choque: true }), true);
  assert.equal(esIncidenteVisual({ kind: "incident", code: "abandono" }, "crash"), true);
  assert.equal(esIncidenteVisual({ kind: "incident", code: "abandono" }, null), false);
  assert.equal(esIncidenteVisual({ kind: "incident", code: "abandono", choque: false }), false);
  assert.equal(esIncidenteVisual({ kind: "radio", code: "toque" }), false);
  assert.equal(esIncidenteVisual({ kind: "control", code: "negraNaranja" }), false);
});

test("cada coche reacciona según cómo se dan, y vuelve a su sitio sin saltos", () => {
  assert.equal(papelToque(5.5, 0.2), "embiste");
  assert.equal(papelToque(-5.5, 0.2), "embestido");
  assert.equal(papelToque(3, 1.9), "monta");
  assert.equal(papelToque(-3, 1.9), "lado");
  assert.equal(papelToque(0.4, -2), "lado");
  for (const papel of ["embiste", "embestido", "monta", "lado"] as const) for (const f of [0.7, 1, 1.7]) {
    const claves = ["dS", "dLat", "yaw", "cabeceo", "alabeo", "salto"] as const, tope = { dS: 0.35, dLat: 0.3, yaw: 0.09, cabeceo: 0.05, alabeo: 0.09, salto: 0.1 };
    let antes = reaccionToque(papel, 0, 1, f);
    for (let t = 0; t <= DURA_TOQUE + 0.1; t += 1 / 60) {
      const r = reaccionToque(papel, t, 1, f), espejo = reaccionToque(papel, t, -1, f);
      for (const k of claves) assert.ok(Math.abs(r[k] - antes[k]) < tope[k], `${papel} ${k} salta en ${t.toFixed(2)}: ${r[k] - antes[k]}`);
      assert.equal(r.dLat, -espejo.dLat || 0); assert.equal(r.dS, espejo.dS); assert.ok(r.salto >= 0);
      antes = r;
    }
    for (const k of claves) assert.equal(antes[k], 0);
  }
  // al que embisten sale empujado hacia delante; el que embiste se queda
  assert.ok(reaccionToque("embestido", 0.2, 1).dS > 0 && reaccionToque("embiste", 0.2, 1).dS < 0);
});

test("recortarClip clona los mapas y limita la ventana alrededor del incidente", () => {
  const rec: RecFrame[] = [];
  for (let i = 0; i <= 20; i++) {
    rec.push(frame(i, [[1, recCar(100 + i * 50, 0)]]));
  }
  const clip = recortarClip(rec, 10, 3, 4);
  assert.ok(clip.length >= 7 && clip.every((f) => f.t >= 6.8 && f.t <= 14.2));
  // Mutar el recorte original no altera el clip congelado
  rec[10].cars.delete(1);
  assert.ok(clip.find((f) => f.t === 10)?.cars.has(1));
});

test("ventanaReplay extiende la cola tras una auto-pausa cuando extrapolar está activo", () => {
  const rec: RecFrame[] = [
    frame(7, [[1, recCar(100, 0)]]),
    frame(8, [[1, recCar(150, 0)]]),
    frame(9, [[1, recCar(200, 0)]]),
    frame(10, [[1, recCar(250, 0)]]),
  ];
  const sinExt = ventanaReplay(rec, 10, false)!;
  assert.equal(sinExt.t1, 10);
  const conExt = ventanaReplay(rec, 10, true)!;
  assert.equal(conExt.t1, 10 + CLIP_POST_PAUSA);
  assert.ok(conExt.t0 >= 7 && conExt.t0 < 10);
});

test("interpolarFrame interpola entre tomas y devuelve extraDt al superar la última", () => {
  const rec: RecFrame[] = [
    frame(1, [[1, recCar(10, 0)]]),
    frame(3, [[1, recCar(30, 0)]]),
  ];
  const mid = interpolarFrame(rec, 2)!;
  assert.equal(mid.a.t, 1);
  assert.equal(mid.b.t, 3);
  assert.equal(mid.w, 0.5);
  assert.equal(mid.extraDt, 0);

  const post = interpolarFrame(rec, 4.5)!;
  assert.equal(post.a.t, 3);
  assert.equal(post.extraDt, 1.5);
});

test("resolverPuntoDesdeRec ancla el toque en coordenadas reales aunque haya cruce de meta", () => {
  const rec: RecFrame[] = [
    frame(10, [
      [1, recCar(999, -0.15, 50)],
      [2, recCar(1, 0.15, 50)],
    ]),
  ];
  const pt = resolverPuntoDesdeRec(rec, 10, 1, 2, 1000, 6, () => 1)!;
  assert.equal(pt.s, 1000);
  assert.ok(Math.abs(pt.lado) < 1e-6);
  assert.equal(pt.v, 50);
});

test("Paralelos.colocar elimina la holgura lateral durante maneuver.touch sin invadir carrocerías", () => {
  const pista = {
    L: 1000, W_REAL: 6, n: 10, ds: 100, wr: new Float32Array(10).fill(1),
    line: new Float32Array(10), margenIzq: new Float32Array(10).fill(-5.04), margenDer: new Float32Array(10).fill(5.04),
  };
  const mk = (id: number, z: number, touch: boolean) => ({
    c: { id, loc: "track", maneuver: touch ? { a: id === 0 ? 1 : 0, touch: {} } : undefined },
    s: 100, metro: 100, w: 1, lat: 0, l0: z, px: 100, py: 0, pz: z,
    vDib: 50, bank: 0, rx: 0, rz: 1, sx: 0, sz: 1, yaw: 0, enBoxes: false, fxK: null as string | null,
  });

  const n1 = mk(0, -0.5, false), n2 = mk(1, 0.5, false);
  new Paralelos().colocar(pista, [n1, n2], 6);
  const sepNormal = n2.pz - n1.pz;

  const t1 = mk(0, -0.5, true), t2 = mk(1, 0.5, true);
  new Paralelos().colocar(pista, [t1, t2], 6);
  const sepToque = t2.pz - t1.pz;

  assert.ok(sepNormal >= 1.9, `separación normal con holgura (${sepNormal})`);
  assert.ok(sepToque < sepNormal && sepToque >= 1.79, `roce en maneuver.touch (${sepToque} vs ${sepNormal})`);
});

test("Session.retire marca choque y rival en accidentes, y no en averías ni retiradas en boxes", () => {
  const s = benchRace("silverstone", 3, true, false);
  const [c, a, g] = s.cars;

  s.retire(c, "accidente con rival", 0.8, "crash", a.id);
  const evChoque = s.events.find((e) => e.code === "abandono" && e.carId === c.id)!;
  assert.equal(evChoque.code, "abandono");
  assert.equal(evChoque.choque, true);
  assert.equal(evChoque.other, a.id);

  s.retire(a, "avería (motor)", 0.5, "failure");
  const evAveria = s.events.find((e) => e.code === "abandono" && e.carId === a.id)!;
  assert.equal(evAveria.code, "abandono");
  assert.equal(evAveria.choque, undefined);
  assert.equal(evAveria.other, undefined);

  s.retire(g, "daños tras el toque", 0, "garage");
  const evGaraje = s.events.find((e) => e.code === "abandono" && e.carId === g.id)!;
  assert.equal(evGaraje.code, "abandono");
  assert.equal(evGaraje.choque, undefined);
});

test("la simulación con los metadatos de choque sigue siendo determinista", () => {
  const a = benchRace("silverstone", 12, true, false);
  const b = benchRace("silverstone", 12, true, false);
  for (let i = 0; i < 600; i++) { a.step(); b.step(); }
  assert.deepEqual(
    a.cars.map((c) => [c.id, Math.round(c.s * 1000), c.loc]),
    b.cars.map((c) => [c.id, Math.round(c.s * 1000), c.loc]),
  );
});
