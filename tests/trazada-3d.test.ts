import test from "node:test";
import assert from "node:assert/strict";
import { buildTrack } from "../src/sim/track";
import { CIRCUITS } from "../src/ui/data";
import { intervalos, type medirCalzada } from "../src/ui/map3d/conjunto";
import { tramosMonza } from "../src/ui/map3d/monza";
import { arrSuave, buildTrackData, lateralCoche, sitioCoche, suavizaLado } from "../src/ui/map3d/trazado";
import { MEDIO_COCHE, variacionTrazada } from "../src/ui/map3d/trazada";
import { Paralelos } from "../src/ui/map3d/paralelos";
import { chispasFondo, puntoDeToque, ruedaPinchada } from "../src/ui/map3d/danos";

type Pista = ReturnType<typeof buildTrackData> & Partial<ReturnType<typeof medirCalzada>>;

/** Curvatura al cuadrado integrada sobre la trayectoria dibujada, incluida la unión en meta. */
function coste(t: Pista, linea: ArrayLike<number>) {
  const puntos = Array.from({ length: t.n }, (_, i) => {
    const p = { x: 0, z: 0 };
    const m = t.medio?.[i] ?? t.W_REAL * t.wr[i];
    sitioCoche(t, i * t.ds, (t.centro?.[i] ?? 0) + m * linea[i], p);
    return p;
  });
  const tramos = puntos.map((p, i) => {
    const q = puntos[(i + 1) % puntos.length], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
    return { x: dx / l, z: dz / l, l };
  });
  return tramos.reduce((suma, a, i) => {
    const b = tramos[(i + 1) % tramos.length];
    return suma + 2 * ((a.x - b.x) ** 2 + (a.z - b.z) ** 2) / (a.l + b.l);
  }, 0);
}

for (const id of ["monza", "fuji"]) test(`trazada visual de ${id}: independiente, dentro de la calzada y con menos curvatura`, () => {
  const tr = buildTrack(CIRCUITS[id]), inicial = tr.line.slice();
  const { lista } = intervalos(id === "monza" ? tramosMonza() : [], id, tr.xs.length, tr.ds);
  const t: Pista = buildTrackData(tr, id, null, 2.15, lista);
  assert.notEqual(t.line, tr.line);
  assert.deepEqual(tr.line, inicial);
  assert.equal(!!t.centro, id === "monza");
  assert.ok(coste(t, t.line) < coste(t, tr.line) * 0.8);
  assert.ok(Math.max(...t.line) > 0.82 && Math.min(...t.line) < -0.82);
  let sobrePiano = 0;
  for (let i = 0; i < t.n; i++) {
    const centro = t.centro?.[i] ?? 0, medio = t.medio?.[i] ?? t.W_REAL * t.wr[i];
    const x = centro + medio * t.line[i];
    const izq = Math.max(centro - medio, t.bordes?.[0][i] ?? -Infinity);
    const der = Math.min(centro + medio, t.bordes?.[1][i] ?? Infinity);
    assert.ok(t.line[i] >= t.limiteIzq[i] && t.line[i] <= t.limiteDer[i]);
    const libre = Math.min(x - izq, der - x) - MEDIO_COCHE;
    assert.ok(libre > -0.241, `rueda fuera en ${i * t.ds} m`);
    if (libre < -0.05) sobrePiano++;
    assert.ok(t.ds + t.avance[(i + 1) % t.n] - t.avance[i] > 0, "avance continuo también en meta");
  }
  assert.ok(sobrePiano > 0);
});

// Recta de doce metros de ancho. La coordenada x permite enfrentar también a dos doblados.
const pista = {
  L: 1000, W_REAL: 6, n: 10, ds: 100, wr: new Float32Array(10).fill(1),
  line: new Float32Array(10), margenIzq: new Float32Array(10).fill(-5.04), margenDer: new Float32Array(10).fill(5.04),
};
function coche(id: number, x: number, z: number) {
  return { c: { id, loc: "track" }, s: x, metro: x, w: 1, lat: 0, l0: z, px: x, py: 0, pz: z,
    vDib: 45, bank: 0, rx: 0, rz: 1, sx: 0, sz: 1, yaw: 0, enBoxes: false, fxK: null as string | null };
}

test("dos coches junto al piano mantienen su lado al cruzar la meta aunque el motor lo intercambie", () => {
  const grupo = new Paralelos(), a = coche(0, -0.5, 4.7), b = coche(1, 0.5, 5);
  a.s += 2 * pista.L;
  grupo.escalonar(pista, [a, b]);
  grupo.colocar(pista, [a, b], 6);
  assert.ok(b.pz - a.pz >= 1.9 && b.pz <= 5.05);
  const anterior = [a.pz, b.pz];
  Object.assign(a, { l0: 4.7, pz: 4.7 });
  Object.assign(b, { l0: 5, pz: 5 });
  grupo.colocar(pista, [a, b], 6);
  assert.deepEqual([a.pz, b.pz], anterior, "una foto en pausa no los mueve");
  Object.assign(a, { w: 1.05, pz: 4.9, l0: 4.9 });
  Object.assign(b, { w: 1.05, pz: 4.3, l0: 4.3 });
  grupo.colocar(pista, [b, a], 6);
  assert.ok(b.pz - a.pz >= 1.9 && b.pz <= 5.05);
});

test("al alejar la cámara se reserva el ancho de la maqueta, incluido el margen junto al piano", () => {
  const grupo = new Paralelos(), a = coche(0, 0, 7.3), b = coche(1, 0, 7.5);
  grupo.colocar(pista, [a, b], 9, 2);
  assert.ok(b.pz - a.pz >= 2 * 1.9);
  assert.ok(b.pz + 2 * MEDIO_COCHE <= 9);
  assert.equal(a.px, b.px);
});

test("separación de tres en paralelo, de una fila que no cabe y de dos salidas de pista juntas", () => {
  const grupo = new Paralelos(), coches = [0, 1, 2, 3].map(i => coche(i, 0, -4.8));
  grupo.escalonar(pista, coches);
  for (const p of coches) p.px = p.s;
  grupo.colocar(pista, coches, 6);
  assert.ok(coches[3].px < -5.4);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(coches[i].pz) <= 5.05);
    if (i) assert.ok(coches[i].pz - coches[i - 1].pz >= 1.9);
  }
  const fuera = [coche(4, 20, 12), coche(5, 20, 12)];
  for (const p of fuera) { p.fxK = "off"; p.yaw = 0.15; }
  grupo.colocar(pista, fuera, 6);
  assert.ok(fuera[1].pz <= 12 && fuera[1].pz - fuera[0].pz > 2.5);
});

test("en una curva, separar a uno del que va detrás sin empujarlo contra el de delante", () => {
  // Solo quedan tres metros para los centros. La normal en la curva desplaza el coche central
  // también a lo largo, así que abrir dos metros a cada lado a la vez sería imposible.
  const estrecha = { ...pista, margenIzq: new Float32Array(10).fill(-1.5), margenDer: new Float32Array(10).fill(1.5) };
  const a = coche(0, 5.52, -1.5), b = coche(1, 0, 0), c = coche(2, -5.52, 1.5);
  b.rx = -0.55; b.rz = Math.sqrt(1 - b.rx ** 2);
  new Paralelos().colocar(estrecha, [a, b, c], 6);
  assert.ok(a.px - b.px >= 5.4 - 0.001 && b.px - c.px >= 5.4 - 0.001);
  assert.ok(a.pz >= -1.5 && c.pz <= 1.5);
});

test("una fila de rivales lentos no bloquea la representación de un adelantamiento", () => {
  const grupo = new Paralelos(), a = coche(0, 110, 0), b = coche(1, 108, 0), c = coche(2, 80, 0);
  const estrecha = { ...pista, W_REAL: 5 };
  a.vDib = b.vDib = 25; c.vDib = 55;
  for (let k = 0; k < 100; k++) {
    const t = k * 0.05;
    a.s = 110 + t * a.vDib; b.s = 108 + t * b.vDib; c.s = 80 + t * c.vDib;
    a.w = b.w = c.w = t;
    grupo.escalonar(estrecha, [a, b, c]);
  }
  assert.ok(c.s > a.s + 100);
});

test("al recolocar la simulación un coche siete metros atrás, frena sin retroceder y recupera su posición", () => {
  const grupo = new Paralelos(), a = coche(0, 100, 0);
  a.vDib = 58;
  grupo.escalonar(pista, [a]);
  let anterior = a.s, velocidad = a.vDib;
  for (let paso = 1; paso <= 40; paso++) {
    a.w = 1 + paso * 0.05;
    a.s = 100 + paso * 0.05 * a.vDib - 7;
    grupo.escalonar(pista, [a]);
    const v = (a.s - anterior) / 0.05;
    assert.ok(v > 0 && Math.abs(v - velocidad) < 6);
    anterior = a.s; velocidad = v;
  }
  assert.ok(Math.abs(a.s - (100 + 2 * a.vDib - 7)) < 0.05);
});

test("el pinchazo se representa siempre en la misma rueda del coche, hasta cambiarla", () => {
  for (let id = 0; id < 22; id++) {
    const c = { id, tyres: { punctured: false }, slowPuncture: false };
    assert.equal(ruedaPinchada(c), -1);
    c.slowPuncture = true;
    const rueda = ruedaPinchada(c);
    assert.ok(rueda >= 0 && rueda < 4);
    c.slowPuncture = false; c.tyres.punctured = true;
    assert.equal(ruedaPinchada(c), rueda);
    c.tyres.punctured = false;
    assert.equal(ruedaPinchada(c), -1);
  }
});

test("el fondo dañado añade chispas solo en rectas a velocidad suficiente", () => {
  assert.equal(chispasFondo(0, 85, 0), 0);
  assert.equal(chispasFondo(0.01, 20, 0), 0);
  assert.equal(chispasFondo(0.01, 75, -0.02), 0);
  assert.ok(chispasFondo(0.005, 60, 0) > 0);
  assert.ok(chispasFondo(0.02, 60, 0) > chispasFondo(0.005, 60, 0));
});

test("el toque entre doblados se ancla entre sus carrocerías, también al cambiar el zoom", () => {
  const a = coche(0, 999, -2), b = coche(1, 1, 0);
  const punto = puntoDeToque(a, b, pista.L, 1, 0);
  assert.deepEqual([punto.s, punto.lado, punto.v, punto.ds, punto.dl], [1000, -1, 45, 2, 2]);
  a.l0 *= 2; b.l0 *= 2;
  assert.deepEqual(puntoDeToque(a, b, pista.L, 2, 0), punto);
  assert.equal(puntoDeToque(a, b, pista.L, 2, 0.1).s, 995.5);
});

test("el coche que pelea cambia de lado sin temblar ni arrancar de golpe", () => {
  // la simulación oscila un par de centésimas de media anchura en cada paso
  const tiembla = { lat: 0.2, latV: 0 };
  let peor = 0;
  for (let k = 0; k < 60; k++) {
    const antes = tiembla.latV;
    suavizaLado(tiembla, 0.2 + [0, 0.025, 0.012][k % 3], 0.05, 0.8);
    peor = Math.max(peor, Math.abs(tiembla.latV - antes));
  }
  assert.ok(peor < 0.12, `cambios de ${peor.toFixed(2)} medias anchuras por segundo`);
  // de un lado al otro llega sin pasarse, y da igual con cuántos fotogramas se dibuje
  const llega = (dt: number) => {
    const p = { lat: -0.5, latV: 0 };
    let maximo = -1;
    for (let t = 0; t < 1 - 1e-9; t += dt) { suavizaLado(p, 0, dt, 9); maximo = Math.max(maximo, p.lat); }
    assert.ok(maximo <= 1e-9 && p.lat > -0.01);
    return p.lat;
  };
  assert.ok(Math.abs(llega(0.05) - llega(1 / 120)) < 1e-3);
});

test("el dibujo reparte los cambios de velocidad de golpe, también con una rueda bloqueada", () => {
  for (const fxK of [null, "lock"]) {
    const grupo = new Paralelos(), p = coche(0, 100, 0);
    p.fxK = fxK; p.vDib = 80;
    let sim = 100, antes = 0, v = 80;
    for (let k = 0; k < 60; k++) {
      // a los 10 pasos lo devuelve cuatro metros; a los 30, pierde 20 m/s de una vez
      if (k === 30) v = 60;
      sim += v * 0.05 - (k === 10 ? 4 : 0);
      const previo = (p as any).filaS ?? sim - 4;
      p.w = 1 + k * 0.05; p.vDib = v; p.s = sim;
      grupo.escalonar(pista, [p]);
      const vista = (p.s - previo) / 0.05;
      assert.ok(vista > 20, `${fxK}: a ${vista.toFixed(0)} m/s en el paso ${k}`);
      if (k > 1) assert.ok(Math.abs(vista - antes) < 6, `${fxK}: de ${antes.toFixed(0)} a ${vista.toFixed(0)} m/s en el paso ${k}`);
      antes = vista;
    }
    assert.ok(Math.abs(p.s - sim) < 0.5, "y acaba en su sitio");
  }
});

test("el coche no da volantazos entre muestra y muestra en los quiebros del eje", () => {
  const T: any = buildTrackData(buildTrack(CIRCUITS.singapur as any), "singapur", null), o = { x: 0, z: 0 };
  let peor = 0, donde = 0, antes: number[] | null = null, rumbo: number | null = null;
  for (let s = 0; s < T.L; s += 1) {
    sitioCoche(T, s, lateralCoche(T, s, arrSuave(T, T.line, s), T.W_REAL), o);
    if (antes) {
      const r = Math.atan2(o.z - antes[1], o.x - antes[0]);
      if (rumbo !== null) { const g = Math.abs(Math.atan2(Math.sin(r - rumbo), Math.cos(r - rumbo))) * 57.3; if (g > peor) { peor = g; donde = s; } }
      rumbo = r;
    }
    antes = [o.x, o.z];
  }
  assert.ok(peor < 7, `gira ${peor.toFixed(1)}° en un metro, en ${donde} m`);
});

test("variacionTrazada es determinista, continua en meta, diferente por piloto y sensible a push/desgaste", () => {
  const L = 5000;
  const a1 = variacionTrazada(1, 0, 1200, L, 0, 0.1, 2);
  const a2 = variacionTrazada(1, 0, 1200, L, 0, 0.1, 2);
  const b = variacionTrazada(2, 0, 1200, L, 0, 0.1, 2);
  assert.equal(a1, a2);
  assert.notEqual(a1, b);
  // Continuidad al cruzar la meta (L - 0.1 vs L + 0.1, aunque lap suba)
  const antesMeta = variacionTrazada(3, 0, L - 0.1, L, 0, 0.2, 2);
  const trasMeta = variacionTrazada(3, 1, L + 0.1, L, 0, 0.2, 2);
  assert.ok(Math.abs(trasMeta - antesMeta) < 0.002, `salto en meta: ${Math.abs(trasMeta - antesMeta)}`);
  // Acotación en todos los casos
  for (let id = 0; id < 22; id++) for (const curv of [-0.04, 0, 0.04]) for (const wear of [0, 0.95]) for (const push of [0, 4]) {
    const v = variacionTrazada(id, id, id * 250, L, curv, wear, push);
    assert.ok(Math.abs(v) <= 0.320001, `fuera de cota: ${v}`);
  }
  // En curva a izquierdas (curv > 0, interior negativo): atacar muerde dentro; desgaste abre fuera
  const normal = variacionTrazada(4, 1, 800, L, 0.025, 0.1, 2);
  const ataca = variacionTrazada(4, 1, 800, L, 0.025, 0.1, 4);
  const gastada = variacionTrazada(4, 1, 800, L, 0.025, 0.9, 2);
  assert.ok(ataca < normal, "atacando se acerca al vértice interior");
  assert.ok(gastada > normal, "con goma gastada se abre hacia fuera");
});

test("paralelos: la anticipación antes de solaparse se reparte gradualmente sin saltar en un paso", () => {
  const grupo = new Paralelos();
  const a = coche(0, 100, -0.2), b = coche(1, 108, 0.2);
  a.vDib = 45; b.vDib = 30;
  grupo.colocar(pista, [a, b], 6);
  const prevA = a.pz, prevB = b.pz;
  // Paso de 0,05 s: se acercan sin llegar a solaparse longitudinalmente todavía
  Object.assign(a, { w: 1.05, s: 102.25, px: 102.25, pz: -0.2, l0: -0.2 });
  Object.assign(b, { w: 1.05, s: 109.5, px: 109.5, pz: 0.2, l0: 0.2 });
  grupo.colocar(pista, [a, b], 6);
  assert.ok(Math.abs(a.pz - prevA) <= 0.24, `a saltó ${Math.abs(a.pz - prevA).toFixed(3)} m`);
  assert.ok(Math.abs(b.pz - prevB) <= 0.24, `b saltó ${Math.abs(b.pz - prevB).toFixed(3)} m`);
  // Cuando ya se solapan físicamente, garantiza que no se monten uno encima del otro
  Object.assign(a, { w: 1.1, s: 108, px: 108, pz: -0.2, l0: -0.2 });
  Object.assign(b, { w: 1.1, s: 109, px: 109, pz: 0.2, l0: 0.2 });
  grupo.colocar(pista, [a, b], 6);
  assert.ok(Math.abs(b.pz - a.pz) >= 1.9, `solape al emparejarse: ${Math.abs(b.pz - a.pz).toFixed(3)} m`);
});

test("escalonar: absorbe un hueco en fila sin detener un coche de golpe en 0,05 s", () => {
  const grupo = new Paralelos();
  const estrecha = {
    ...pista,
    medio: new Float32Array(10).fill(5.0),
  };
  const c0 = coche(0, 120, 0), c1 = coche(1, 118, 0), c2 = coche(2, 110, 0);
  c0.vDib = 30; c1.vDib = 30; c2.vDib = 30;
  grupo.escalonar(estrecha, [c0, c1, c2]);
  const s2Prev = c2.s;
  // Paso de 0,05 s: c2 avanza pero queda muy cerca de c0 en pista estrecha
  c0.w = c1.w = c2.w = 1.05;
  c0.s = 120.5; c1.s = 118.5; c2.s = 113.5;
  grupo.escalonar(estrecha, [c0, c1, c2]);
  const vMedia = (c2.s - s2Prev) / 0.05;
  assert.ok(vMedia >= 26, `frenazo excesivo: ${vMedia.toFixed(1)} m/s`);
});


