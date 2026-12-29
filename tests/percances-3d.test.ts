import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  AIRE_PASO,
  MARGEN_GIRO,
  duraPerdida,
  esquiva,
  marchaPercance,
  trompo,
  contenerEnMuro,
  limiteMuro,
  margenCocheMuro,
  objetivoPercance,
  perfilSalida,
  rumboSalida,
  suavizarLateral,
} from "../src/ui/map3d/percances";
import { buildTrack } from "../src/sim/track";
import { buildTrackData, lateralDe, sampleTrack } from "../src/ui/map3d/trazado";
import { crearTramo } from "../src/ui/map3d/tramoLocal";
import { distanciaDefensa, intervalos, medirCalzada } from "../src/ui/map3d/conjunto";
import { registro } from "../scripts/reconstruccion/registro";

test("contención estricta en muro reconstruido para todos los percances", () => {
  const cCentro = 0, wr = 1, sh = 1.4, rProc = 20, wReal = 6, W = 6, k = 1;
  for (const sg of [1, -1]) {
    const muroTramo = sg * 8.5; // p. ej. Melbourne: barrera real más cerca que rProc = 20
    const limLado = limiteMuro(cCentro, wr, sh, rProc, muroTramo, sg, wReal, W);
    assert.equal(limLado, muroTramo);

    for (const tipo of ["off", "spin", "arcen"] as const) {
      const yaw = tipo === "spin" ? Math.PI / 2 : 0.25;
      const obj = objetivoPercance({
        tipo,
        cCentro,
        medioW: W * wr,
        rProc,
        limLado,
        sg,
        street: false,
        k,
      });
      const limDer = sg > 0 ? limLado : 25;
      const limIzq = sg < 0 ? limLado : -25;
      const margen = tipo === "spin" ? MARGEN_GIRO * k : margenCocheMuro(yaw, k);
      const final = contenerEnMuro(obj, limDer, limIzq, margen);
      assert.ok(
        sg * final + margen <= sg * limLado + 1e-9,
        `${tipo} (lado ${sg}) invade el muro: ${final} vs ${limLado} (margen ${margen})`,
      );
      if (tipo === "off") {
        assert.ok(
          sg * obj + margenCocheMuro(yaw, k) <= sg * limLado + 1e-9,
          `objetivoPercance off (lado ${sg}) ya excedía la holgura del muro`,
        );
      }
      if (tipo === "spin") {
        assert.ok(
          sg * obj + MARGEN_GIRO * k <= sg * limLado + 1e-9,
          `objetivoPercance spin (lado ${sg}) no dejaba margen de giro completo`,
        );
      }
    }
  }
});

test("estrechamiento de barrera acerca el coche suavemente sin cruzar el muro", () => {
  const dt = 0.05, k = 1, maxVel = 6.2;
  const limIzq = -15;
  let l0 = 2; // en pista, lado derecho
  const margen = margenCocheMuro(0.25, k);
  for (let step = 0; step < 120; step++) {
    const f = step / 119;
    const muroDer = 16 - 8 * f; // se estrecha de 16 m a 8 m
    const objetivo = objetivoPercance({
      tipo: "off",
      cCentro: 0,
      medioW: 6,
      rProc: 18,
      limLado: muroDer,
      sg: 1,
      street: false,
      k,
    });
    const prev = l0;
    l0 = suavizarLateral(l0, objetivo, dt, maxVel);
    l0 = contenerEnMuro(l0, muroDer, limIzq, margen);
    assert.ok(l0 + margen <= muroDer + 1e-9, `paso ${step}: l0=${l0} cruza muro=${muroDer}`);
    if (step > 0 && prev + margen <= muroDer) {
      assert.ok(Math.abs(l0 - prev) <= maxVel * dt + 1e-6, `paso ${step}: salto brusco ${l0 - prev}`);
    }
  }
});

test("rumboSalida alinea el morro con la trayectoria de salida y regreso", () => {
  // Saliendo hacia la derecha (+1, vLat > 0) -> yaw > 0
  const yOutR = rumboSalida(4, 25, 0, 1, 0.8, 5);
  assert.ok(yOutR > 0.05, `esperado yaw > 0 saliendo a la derecha, obtenido ${yOutR}`);
  // Volviendo a pista desde la derecha (+1, vLat < 0) -> yaw < 0
  const yInR = rumboSalida(-4, 25, 0, 1, 3.8, 5);
  assert.ok(yInR < -0.05, `esperado yaw < 0 volviendo desde la derecha, obtenido ${yInR}`);

  // Simetría izquierda (-1)
  const yOutL = rumboSalida(-4, 25, 0, -1, 0.8, 5);
  const yInL = rumboSalida(4, 25, 0, -1, 3.8, 5);
  assert.ok(yOutL < -0.05 && Math.abs(yOutL + yOutR) < 1e-9);
  assert.ok(yInL > 0.05 && Math.abs(yInL + yInR) < 1e-9);

  // Acotado incluso con velocidad lateral extrema o mucha grava
  assert.ok(Math.abs(rumboSalida(40, 8, 1, 1, 1.5, 5)) <= 0.46 + 1e-9);
  assert.ok(Math.abs(rumboSalida(-40, 8, 1, -1, 1.5, 5)) <= 0.46 + 1e-9);
});

test("perfilSalida es continuo, vale 0 en extremos y alcanza el pico en el tramo inicial", () => {
  const dur = 5.5;
  assert.equal(perfilSalida(0, dur), 0);
  assert.equal(perfilSalida(dur, dur), 0);
  let maxVal = -1, maxT = 0, prev = 0;
  for (let t = 0.05; t <= dur; t += 0.05) {
    const v = perfilSalida(t, dur);
    assert.ok(v >= 0 && v <= 1, `valor fuera de rango en t=${t}: ${v}`);
    assert.ok(Math.abs(v - prev) < 0.09, `salto brusco en t=${t}: ${v - prev}`);
    if (v > maxVal) { maxVal = v; maxT = t; }
    prev = v;
  }
  assert.ok(maxVal > 0.9, `pico demasiado bajo: ${maxVal}`);
  assert.ok(maxT >= dur * 0.25 && maxT <= dur * 0.55, `pico fuera de ventana esperada: ${maxT}/${dur}`);
});

test("limiteMuro recurre a la escapatoria procedural cuando no hay defensa real", () => {
  const cCentro = 1.2, wr = 1.05, sh = 1.4, rProc = 14, wReal = 6, W = 6;
  const der = limiteMuro(cCentro, wr, sh, rProc, NaN, 1, wReal, W);
  const izq = limiteMuro(cCentro, wr, sh, rProc, NaN, -1, wReal, W);
  assert.equal(der, cCentro + ((sh - 0.08) * W * wr + rProc));
  assert.equal(izq, cCentro - ((sh - 0.08) * W * wr + rProc));

  // Con muro real y cámara alejada (W > W_REAL), escala con W / W_REAL
  assert.equal(limiteMuro(cCentro, wr, sh, rProc, 9, 1, 6, 12), 18);
  assert.equal(limiteMuro(cCentro, wr, sh, rProc, -9, -1, 6, 12), -18);
});

test("salidas de pista en Melbourne real quedan siempre dentro de las defensas medidas", () => {
  const ruta = "data/circuitos/melbourne.json";
  if (!fs.existsSync(ruta)) return;
  const pista = buildTrack(JSON.parse(fs.readFileSync(ruta, "utf8")));
  const T: any = buildTrackData(pista, "melbourne", null);
  const tramosRaw = Object.values(registro("melbourne")).map(crearTramo);
  const { lista } = intervalos(tramosRaw, "melbourne", T.n, T.ds);
  Object.assign(T, medirCalzada(lista, T, pista.curv));
  const tramos = tramosRaw.map((tramo) => ({ tramo }));

  const q: any = {};
  let comprobados = 0;
  for (let i = 0; i < T.n; i += 4) {
    const s = i * T.ds;
    sampleTrack(T, s, q);
    const c = T.centro ? T.centro[i] : 0;
    const qCentro = { ...q, x: q.x + c * q.rx, z: q.z + c * q.rz };
    for (const sg of [1, -1]) {
      const d = distanciaDefensa(tramos, qCentro, sg);
      if (!(d < 80)) continue;
      comprobados++;
      const muroTramo = c + sg * d;
      const lim = limiteMuro(c, T.wr[i], T.SH, 20, muroTramo, sg, T.W_REAL, T.W_REAL);
      const medioW = lateralDe(T, s, 1, T.W_REAL) - c;
      const obj = objetivoPercance({
        tipo: "off",
        cCentro: c,
        medioW,
        rProc: 20,
        limLado: lim,
        sg,
        street: false,
        k: 1,
      });
      const limDer = sg > 0 ? lim : Infinity;
      const limIzq = sg < 0 ? lim : -Infinity;
      const margen = margenCocheMuro(0.25, 1);
      const final = contenerEnMuro(obj, limDer, limIzq, margen);
      assert.ok(
        sg * (final - c) + margen <= sg * (lim - c) + 1e-6,
        `Melbourne s=${Math.round(s)} lado=${sg}: coche=${final.toFixed(2)} cruza muro=${lim.toFixed(2)}`,
      );
    }
  }
  assert.ok(comprobados > 100, `muy pocas defensas comprobadas en Melbourne: ${comprobados}`);
});

test("trompos y salidas frenan y vuelven a acelerar sin ir hacia atrás, y acaban donde los tiene la simulación", () => {
  for (const tipo of ["spin", "off"] as const) for (const v of [20, 45, 70]) for (const perdida of [1.8, 3.6, 6]) {
    const D = duraPerdida(perdida);
    let antes = 0;
    for (let t = 1 / 60; t < D; t += 1 / 60) {
      const m = marchaPercance(tipo, v, t, D), avance = (m.adelanto - antes) * 60 + 0.4 * v;
      assert.ok(avance > -0.01 && avance < v * 1.01, `${tipo} ${v} ${perdida}: ${avance.toFixed(1)} m/s en ${t.toFixed(2)}`);
      assert.ok(Math.abs(avance - m.ritmo * v) < 0.12 * v);
      antes = m.adelanto;
    }
    assert.ok(Math.abs(antes) < 1.5, `acaba a ${antes} m`);
    assert.deepEqual(marchaPercance(tipo, v, D, D), { ritmo: 1, adelanto: 0 });
  }
});

test("cada trompo gira a su manera, sin saltos, y termina mirando hacia delante", () => {
  const vistos = new Set<string>();
  for (let h = 0.02; h < 1; h += 0.07) for (const lado of [1, -1]) for (const v of [40, 75]) {
    let g = trompo(0, 8, h, v, lado);
    assert.ok(g.giro === 0 && g.fuera === 0);
    for (let t = 0; t <= 8; t += 1 / 60) {
      const n = trompo(t, 8, h, v, lado);
      assert.ok(Math.abs(n.giro - g.giro) < 0.16 && Math.abs(n.fuera - g.fuera) < 0.02);
      g = n;
    }
    assert.ok(Math.abs(Math.sin(g.giro)) < 1e-6 && Math.cos(g.giro) > 0.99);
    vistos.add(`${Math.round(g.giro)} ${trompo(3.4, 8, h, v, lado).giro.toFixed(1)}`);
  }
  assert.ok(vistos.size >= 5);
});

test("al rodear a un coche parado se deja aire y se vuelve a la línea sin saltos", () => {
  const o = { id: 1, s: 0, medio: 2, min: 1, max: 6, paso: -1 };
  let antes = 2;
  for (let ds = 90; ds > -60; ds -= 0.5) {
    const l = esquiva(2, ds, o, -6, 6);
    if (Math.abs(ds) < 5) assert.equal(l, 1 - AIRE_PASO);
    assert.ok(Math.abs(l - antes) < 0.1);
    antes = l;
  }
  assert.equal(antes, 2);
  // el que ya va por el lado bueno no se mueve, y nadie pasa del límite
  assert.equal(esquiva(-3, 0, o, -6, 6), -3);
  assert.equal(esquiva(2, 0, { ...o, min: -5.5 }, -6, 6), -6);
});
