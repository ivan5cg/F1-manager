// Pruebas unitarias del contrato de circuitos 3D (CONTRATO-CIRCUITOS-3D.md):
// coordenadas, validación de circuitos-src y meta.json, y muestreo exacto desde meta.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type CircuitoMeta,
  type CircuitoSrc,
  georefDesdePuntos,
  juegoA3d,
  mundo3dAJuego,
  validaCircuitoMeta,
  validaCircuitoSrc,
} from "../scripts/circuitos/esquema";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
// @ts-expect-error el proyecto usa three sin @types/three
import * as THREE from "three";
import {
  type Objeto3D,
  aplicaLodCircuito,
  construyeRealPitDesdeMeta,
  cotaYPeralteMeta,
  enlazaMaterialesCircuito,
  escalaMonoplazaAerea1a1,
  mideExplanadaGlb,
  muestreaPitMeta,
} from "../src/ui/map3d/circuitoGlb";
import { creaMaterialesCircuitoGlb } from "../src/ui/map3d/materialesGlb";
import { filtraYPreparaLindero, seleccionaLodLindero } from "../src/ui/map3d/bosqueLindero";
import { buildTrack } from "../src/sim/track";
import { buildTrackData } from "../src/ui/map3d/trazado";
import { generaVisualsCircuito } from "../scripts/circuitos/exporta_visuals";

function srcValido(): CircuitoSrc {
  return {
    version: 1,
    id: "monza",
    metadatos: {
      fuentes: ["TUMFTM", "OpenStreetMap"],
      licencias: ["LGPL-3.0", "ODbL"],
      errorEstimadoM: 0.5,
    },
    georef: { cx: 100, cy: -50, hMin: 170, longitud: 5790 },
    pista: { overrides: [{ s0: 880, s1: 1020, peralteRad: 0.02 }] },
    pitlane: {
      lado: 1,
      invertido: false,
      ancho: 9.5,
      polilinea: [[0, 0], [100, 0], [250, 5], [400, 0]],
      tramos: { entradaFin: 80, garajesIni: 110, garajesFin: 310, salidaIni: 340 },
      cajones: [{ indice: 0, u: 130, gx: 130, gy: 2, ang: 0 }],
      muro: { uIni: 90, uFin: 330, altura: 1.0, tipo: "concrete" },
    },
    pianos: [{ s0: 900, s1: 1000, lado: 1, estilo: "flat" }],
    escapatorias: [
      { id: "parabolica", poligono: [[0, 0], [40, 0], [40, 30]], material: "grava", prioridad: 1 },
    ],
    muros: [
      { id: "m1", polilinea: [[0, 0], [50, 0]], tipo: "tecpro", valla: true, publicidad: true },
    ],
    gradas: [
      { id: "centrale", gx: 20, gy: 30, ang: 0.2, largo: 120, fondo: 20, alto: 14, estilo: "principal" },
    ],
    edificios: [
      { id: "boxes", tipo: "boxes", gx: 10, gy: -20, ang: 0, largo: 200, fondo: 16, alto: 11 },
    ],
    entorno: {
      bosques: [{ poligono: [[10, 10], [80, 10], [80, 80]], alturaMedia: 18, densidad: 0.8 }],
      usosSuelo: [{ poligono: [[-20, -20], [50, -20], [50, 50]], tipo: "prado" }],
    },
    camarasTv: [{ s0: 800, s1: 1100, gx: 40, gy: 20, h: 8, fov: 28 }],
  };
}

function metaValido(): CircuitoMeta {
  const cotas = Array.from({ length: 64 }, (_, i) => i * 0.5);
  const peraltes = Array.from({ length: 64 }, (_, i) => (i === 0 ? 0.1 : 0));
  return {
    version: 1,
    id: "monza",
    hashGlb: "abcdef123456",
    bytesGlb: 1_500_000,
    triangulosLod0: 120_000,
    triangulosLod1: 35_000,
    drawCalls: 22,
    georef: { cx: 100, cy: -50, hMin: 170, longitud: 1000 },
    pista: { pasoM: 15.625, cotas, peraltes },
    pitlane: {
      longitud: 300,
      entradaS: 850,
      salidaS: 150,
      puntos: [
        [0, 1, 0, 950],
        [100, 1, 0, 50],
        [200, 1, 0, 150],
        [300, 1, 0, 250],
      ],
      cajones: [[150, 1, -5, 0]],
    },
    camarasTv: [{ s0: 800, s1: 1050, pos: [20, 8, -30], fov: 28 }],
    licencias: ["CC-BY-4.0"],
  };
}

test("conversión exacta ida y vuelta entre juego (gx, gy) y glTF (x, y, z)", () => {
  const georef = georefDesdePuntos([-10, 210], [-30, 70], 5000);
  assert.equal(georef.cx, 100);
  assert.equal(georef.cy, 20);
  const [x, y, z] = juegoA3d(142.5, -15.25, 3.5, georef);
  assert.deepEqual([x, y, z], [42.5, 3.5, 35.25]);
  const [gx, gy] = mundo3dAJuego(x, z, georef);
  assert.equal(gx, 142.5);
  assert.equal(gy, -15.25);
});

test("validaCircuitoSrc acepta un circuito completo y rechaza errores clave", () => {
  assert.equal(validaCircuitoSrc(srcValido()).ok, true);

  const vMal = srcValido() as unknown as Record<string, unknown>;
  vMal.version = 2;
  assert.equal(validaCircuitoSrc(vMal).ok, false);

  const pitCorto = srcValido();
  pitCorto.pitlane.polilinea = [[0, 0], [10, 0], [20, 0]];
  assert.equal(validaCircuitoSrc(pitCorto).ok, false);

  const escMala = srcValido();
  escMala.escapatorias[0].poligono = [[0, 0], [10, 0]];
  assert.equal(validaCircuitoSrc(escMala).ok, false);

  const googleMal = srcValido();
  googleMal.metadatos.fuentes.push("Google Satellite");
  const rGoogle = validaCircuitoSrc(googleMal);
  assert.equal(rGoogle.ok, false);
  assert.ok(rGoogle.errores.some((e) => e.includes("Google")));

  const gradaMala = srcValido();
  gradaMala.gradas[0].largo = 0;
  assert.equal(validaCircuitoSrc(gradaMala).ok, false);

  const expOk = srcValido();
  expOk.pitlane.anchoExplanada = 8.0;
  assert.equal(validaCircuitoSrc(expOk).ok, true);

  const expBaja = srcValido();
  expBaja.pitlane.anchoExplanada = 1.5;
  assert.equal(validaCircuitoSrc(expBaja).ok, false);
});

test("validaCircuitoMeta valida presupuesto y licencias", () => {
  assert.equal(validaCircuitoMeta(metaValido()).ok, true);

  const grande = metaValido();
  grande.bytesGlb = 6 * 1024 * 1024;
  assert.equal(validaCircuitoMeta(grande).ok, false);

  const muchosTris = metaValido();
  muchosTris.triangulosLod0 = 300_000;
  assert.equal(validaCircuitoMeta(muchosTris).ok, false);

  const muchasCalls = metaValido();
  muchasCalls.drawCalls = 45;
  assert.equal(validaCircuitoMeta(muchasCalls).ok, false);

  const conBosque = metaValido();
  conBosque.bosque = { borde: [[10, 2, -20, 16], [18, 2.2, -24, 19]] };
  assert.equal(validaCircuitoMeta(conBosque).ok, true);

  const bordeCorto = metaValido();
  bordeCorto.bosque = { borde: [[10, 2, -20] as unknown as [number, number, number, number]] };
  assert.equal(validaCircuitoMeta(bordeCorto).ok, false);

  const bordeAltCero = metaValido();
  bordeAltCero.bosque = { borde: [[10, 2, -20, 0]] };
  assert.equal(validaCircuitoMeta(bordeAltCero).ok, false);
});

test("cotaYPeralteMeta interpola circularmente al cruzar meta", () => {
  const m = metaValido();
  // En s = 0 estamos exactamente en cotas[0] = 0 y peraltes[0] = 0.1
  const enMeta = cotaYPeralteMeta(m, 0);
  assert.ok(Math.abs(enMeta.y - 0) < 1e-6);
  assert.ok(Math.abs(enMeta.peralte - 0.1) < 1e-6);

  // Justo a mitad entre la muestra 63 (31.5) y la 0 (0)
  const sMedio = (63.5 / 64) * m.georef.longitud;
  const medio = cotaYPeralteMeta(m, sMedio);
  assert.ok(Math.abs(medio.y - 15.75) < 1e-6);
  assert.ok(Math.abs(medio.peralte - 0.05) < 1e-6);
});

test("muestreaPitMeta interpola posición, tangente y sCercano cruzando meta", () => {
  const m = metaValido();
  // En u = 1/6 estamos a la mitad entre [0,1,0,950] y [100,1,0,50] (L=1000 -> sCercano debe pasar por 0)
  const res = muestreaPitMeta(m, 1 / 6);
  assert.ok(Math.abs(res.x - 50) < 1e-5);
  assert.ok(Math.abs(res.y - 1) < 1e-5);
  assert.ok(Math.abs(res.tx - 1) < 1e-5);
  assert.ok(Math.abs(res.tz) < 1e-5);
  assert.ok(res.sCercano < 1e-4 || Math.abs(res.sCercano - 1000) < 1e-4);
});

test("construyeRealPitDesdeMeta adapta muestra, uOfS cruzando meta y distancia lateral", () => {
  const m = metaValido();
  m.pitlane.puntos = [
    [0, 1, 0, 960],
    [20, 1, 0, 980],
    [40, 1, 0, 0],
    [60, 1, 0, 20],
    [80, 1, 0, 40],
  ];
  m.pitlane.cajones = [
    [30, 1, -3, 0],
    [60, 1, -3, 0],
  ];
  m.pitlane.entradaS = 960;
  m.pitlane.salidaS = 40;
  const X = new Float32Array([0, 40, 80, 120]);
  const Z = new Float32Array([6, 6, 6, 6]);
  const wr = new Float32Array([1, 1, 1, 1]);
  const rp = construyeRealPitDesdeMeta(m, { L: 1000, X, Z, n: 4, W_REAL: 6, wr });

  const out = { x: 0, y: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0, ty: 0, s: 0 };
  rp.sample(0, 20, out);
  assert.equal(out.x, 0);
  assert.equal(out.y, 1.04);
  assert.equal(out.z, 0);
  assert.ok(Math.abs(out.tx * out.rx + out.tz * out.rz) < 1e-6);

  rp.sample(1, 20, out);
  assert.equal(out.x, 80);
  assert.equal(out.s, 40);

  const uCero = rp.uOfS(0);
  assert.ok(Math.abs(uCero - 0.5) < 1e-5, `esperado uCero=0.5, recibido ${uCero}`);
  assert.equal(rp.dist(40, 3), 3);
  assert.equal(rp.pitNear[1], 1);

  assert.equal(rp.cajonU.length, 2);
  assert.ok(Math.abs(rp.cajonDist[0] - 30) < 1e-5);
  assert.ok(Math.abs(rp.cajonDist[1] - 60) < 1e-5);
  assert.equal(rp.boxSlotDist, 30);
  assert.equal(rp.boxIniDist, 15);
  rp.asignaEquipos(["ferrari", "mercedes"]);
  assert.equal(rp.uDeEquipo("ferrari"), rp.cajonU[0]);
  assert.equal(rp.uDeEquipo("mercedes"), rp.cajonU[1]);
  assert.equal(rp.uDeEquipo("desconocido"), null);
  assert.equal(rp.cajonesReal.length, 2);
  const cFer = rp.cajonDeEquipo("ferrari");
  assert.ok(cFer && Math.abs(cFer.x - 30) < 1e-6 && Math.abs(cFer.z - -3) < 1e-6);
  assert.ok(cFer && Math.abs(cFer.lat - -3) < 1e-5);
  assert.ok(cFer && Math.abs(cFer.tx - 1) < 1e-6 && Math.abs(cFer.tz) < 1e-6);
  assert.equal(rp.cajonDeEquipo("desconocido"), null);
});

test("mideExplanadaGlb mide ancho de BOXES_EXPLANADA y u transversal del cajón", () => {
  const m = metaValido();
  m.pitlane.puntos = [
    [0, 0, 100, 5600],
    [0, 0, 50, 5700],
    [0, 0, 0, 0],
  ];
  m.pitlane.cajones = [
    [8.75, 0, 75, 1.5707963],
    [8.75, 0, 50, 1.5707963],
    [8.75, 0, 25, 1.5707963],
  ];
  const geo = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  for (let v = 0; v <= 100; v += 10) {
    pos.push(4.75, 0, 100 - v, 12.75, 0, 100 - v);
    uv.push(0, v, 1, v);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const meshExp: Objeto3D = {
    name: "BOXES_EXPLANADA",
    visible: true,
    isMesh: true,
    geometry: geo as Objeto3D["geometry"],
    traverse(cb) { cb(this); },
  };
  const raiz: Objeto3D = {
    name: "CIRCUITO",
    visible: true,
    traverse(cb) { cb(this); meshExp.traverse(cb); },
  };
  const { anchoExp, cajonU } = mideExplanadaGlb(raiz, m);
  assert.ok(Math.abs(anchoExp - 8.0) < 0.05, `anchoExp=${anchoExp}`);
  assert.ok(Math.abs(cajonU - 0.5) < 0.02, `cajonU=${cajonU}`);
  geo.dispose();
});

test("escalaMonoplazaAerea1a1 mantiene 1:1 de cerca y crece de forma comedida en vista aérea", () => {
  assert.equal(escalaMonoplazaAerea1a1(6, 6, 30), 1);
  assert.equal(escalaMonoplazaAerea1a1(4, 6, 30), 1);
  const kMedio = escalaMonoplazaAerea1a1(18, 6, 30);
  const kAereo = escalaMonoplazaAerea1a1(30, 6, 30);
  assert.ok(kMedio > 1 && kMedio < kAereo);
  assert.ok(kAereo > 8 && kAereo < 30 / 2.3);
});

test("aplicaLodCircuito y enlazaMaterialesCircuito conmutan mallas y materiales del contrato", () => {
  const matPistaVivo = { name: "VIVO_PISTA" };
  const matMuroVivo = { name: "VIVO_MURO" };
  const nodoLod0: Objeto3D = {
    name: "GRADAS_LOD0",
    visible: false,
    isMesh: true,
    material: { name: "MAT_GRADA" },
    traverse(cb) { cb(this); },
  };
  const nodoLod1: Objeto3D = {
    name: "GRADAS_LOD1",
    visible: true,
    isMesh: true,
    material: [{ name: "MAT_PISTA" }, { name: "DESCONOCIDO" }],
    traverse(cb) { cb(this); },
  };
  const raiz: Objeto3D = {
    name: "CIRCUITO",
    visible: true,
    traverse(cb) {
      cb(this);
      nodoLod0.traverse(cb);
      nodoLod1.traverse(cb);
    },
  };

  aplicaLodCircuito(raiz, false);
  assert.equal(nodoLod0.visible, true);
  assert.equal(nodoLod1.visible, false);

  aplicaLodCircuito(raiz, true);
  assert.equal(nodoLod0.visible, false);
  assert.equal(nodoLod1.visible, true);

  enlazaMaterialesCircuito(raiz, { MAT_PISTA: matPistaVivo, MAT_MURO: matMuroVivo });
  assert.equal((nodoLod0.material as { name: string }).name, "MAT_GRADA");
  assert.deepEqual(nodoLod1.material, [matPistaVivo, { name: "DESCONOCIDO" }]);
});

test("monza.json guarda cajones y boxes_principal paralelos al pit-lane en plano 2D", () => {
  const monza = JSON.parse(
    readFileSync(resolve("data/circuitos-src/monza.json"), "utf8"),
  ) as CircuitoSrc;
  const pol = monza.pitlane.polilinea;
  const boxes = monza.edificios.find((e) => e.id === "boxes_principal");
  assert.ok(boxes, "falta boxes_principal en monza.json");

  let bx = pol[pol.length - 1][0] - pol[0][0];
  let by = pol[pol.length - 1][1] - pol[0][1];
  const bl = Math.hypot(bx, by) || 1;
  bx /= bl;
  by /= bl;

  const dotBoxes = Math.abs(Math.cos(boxes.ang) * bx + Math.sin(boxes.ang) * by);
  assert.ok(dotBoxes > 0.95, `boxes_principal desalineado: dot=${dotBoxes}`);

  const c0 = monza.pitlane.cajones[0];
  const dotCajon = Math.cos(c0.ang) * bx + Math.sin(c0.ang) * by;
  assert.ok(dotCajon > 0.95, `cajon 0 apunta en sentido incorrecto: dot=${dotCajon}`);
});

function segCruzan(a: number[], b: number[], c: number[], d: number[]): boolean {
  const cross = (p: number[], q: number[], r: number[]) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const enCaja = (p: number[], q: number[], r: number[]) =>
    r[0] <= Math.max(p[0], q[0]) + 1e-9 &&
    r[0] >= Math.min(p[0], q[0]) - 1e-9 &&
    r[1] <= Math.max(p[1], q[1]) + 1e-9 &&
    r[1] >= Math.min(p[1], q[1]) - 1e-9;
  const c1 = cross(a, b, c), c2 = cross(a, b, d), c3 = cross(c, d, a), c4 = cross(c, d, b);
  if (((c1 > 1e-9 && c2 < -1e-9) || (c1 < -1e-9 && c2 > 1e-9)) &&
      ((c3 > 1e-9 && c4 < -1e-9) || (c3 < -1e-9 && c4 > 1e-9))) return true;
  if (Math.abs(c1) <= 1e-9 && enCaja(a, b, c)) return true;
  if (Math.abs(c2) <= 1e-9 && enCaja(a, b, d)) return true;
  if (Math.abs(c3) <= 1e-9 && enCaja(c, d, a)) return true;
  if (Math.abs(c4) <= 1e-9 && enCaja(c, d, b)) return true;
  return false;
}

function puntoEnPoligono(p: number[], poly: number[][]): boolean {
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi + 1e-18) + xi) {
      dentro = !dentro;
    }
  }
  return dentro;
}

function poligonosSolapan(a: number[][], b: number[][]): boolean {
  for (let i = 0; i < a.length; i++) {
    const a0 = a[i], a1 = a[(i + 1) % a.length];
    if (puntoEnPoligono(a0, b)) return true;
    for (let j = 0; j < b.length; j++) {
      if (segCruzan(a0, a1, b[j], b[(j + 1) % b.length])) return true;
    }
  }
  return b.some((pt) => puntoEnPoligono(pt, a));
}

function distPuntoSeg(p: number[], a: number[], b: number[]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
}

function distSegSeg(a: number[], b: number[], c: number[], d: number[]): number {
  if (segCruzan(a, b, c, d)) return 0;
  return Math.min(distPuntoSeg(a, c, d), distPuntoSeg(b, c, d), distPuntoSeg(c, a, b), distPuntoSeg(d, a, b));
}

function huellaRect(g: { gx: number; gy: number; ang: number; largo: number; fondo: number }): number[][] {
  const ex = Math.cos(g.ang), ey = Math.sin(g.ang);
  const fx = -ey, fy = ex;
  const ax = ex * g.largo * 0.5, ay = ey * g.largo * 0.5;
  const bx = fx * g.fondo * 0.5, by = fy * g.fondo * 0.5;
  return [
    [g.gx - ax - bx, g.gy - ay - by],
    [g.gx + ax - bx, g.gy + ay - by],
    [g.gx + ax + bx, g.gy + ay + by],
    [g.gx - ax + bx, g.gy - ay + by],
  ];
}

test("monza.json cumple modo estricto: muros sin bucles ni gradas en escapatorias/barreras (< 3 m)", () => {
  const monza = JSON.parse(
    readFileSync(resolve("data/circuitos-src/monza.json"), "utf8"),
  ) as CircuitoSrc;
  const espesor: Record<string, number> = { concrete: 0.24, armco: 0.14, tecpro: 0.55, tyres: 0.65 };

  for (const m of monza.muros) {
    const p = m.polilinea;
    for (let i = 0; i < p.length - 1; i++) {
      for (let j = i + 2; j < p.length - 1; j++) {
        if (i === 0 && j === p.length - 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1.0) {
          continue;
        }
        assert.equal(segCruzan(p[i], p[i + 1], p[j], p[j + 1]), false, `bucle en ${m.id} (${i}-${j})`);
      }
    }
  }

  const huellasGradas = monza.gradas.map((g) => ({ id: g.id, poly: huellaRect(g) }));
  const huellasEdif = monza.edificios.map((e) => ({ id: e.id, poly: huellaRect(e) }));

  for (const g of huellasGradas) {
    for (const esc of monza.escapatorias) {
      assert.equal(poligonosSolapan(g.poly, esc.poligono), false, `${g.id} invade ${esc.id}`);
    }
    for (const m of monza.muros) {
      const mw = espesor[m.tipo] ?? 0.24;
      for (let i = 0; i < g.poly.length; i++) {
        const ga = g.poly[i], gb = g.poly[(i + 1) % g.poly.length];
        for (let k = 0; k < m.polilinea.length - 1; k++) {
          const distExterior = distSegSeg(ga, gb, m.polilinea[k], m.polilinea[k + 1]) - mw;
          assert.ok(distExterior >= 3.0, `${g.id} a ${distExterior.toFixed(2)} m de ${m.id}`);
        }
      }
    }
    for (const ed of huellasEdif) {
      assert.equal(poligonosSolapan(g.poly, ed.poly), false, `${g.id} solapa con ${ed.id}`);
    }
  }

  for (let i = 0; i < huellasGradas.length; i++) {
    for (let j = i + 1; j < huellasGradas.length; j++) {
      assert.equal(
        poligonosSolapan(huellasGradas[i].poly, huellasGradas[j].poly),
        false,
        `solape entre ${huellasGradas[i].id} y ${huellasGradas[j].id}`,
      );
    }
  }
});

function distPuntoPolilinea(p: number[], poly: number[][]): number {
  let d = Infinity;
  for (let k = 0; k < poly.length - 1; k++) {
    d = Math.min(d, distPuntoSeg(p, poly[k], poly[k + 1]));
  }
  return d;
}

test("monza.json sitúa cajones en la explanada, muro limpio en Rettifilo, bosques OSM y usos del suelo", () => {
  const monza = JSON.parse(
    readFileSync(resolve("data/circuitos-src/monza.json"), "utf8"),
  ) as CircuitoSrc;

  const ancho = monza.pitlane.ancho;
  const anchoExp = monza.pitlane.anchoExplanada ?? 0;
  assert.ok(anchoExp >= 6.0, `anchoExplanada inesperado: ${anchoExp}`);

  const targetCajon = ancho * 0.5 + anchoExp * 0.5;
  for (const c of monza.pitlane.cajones) {
    const d = distPuntoPolilinea([c.gx, c.gy], monza.pitlane.polilinea);
    assert.ok(d > ancho * 0.5 + 1.0, `cajón ${c.indice} dentro de calle rápida (d=${d.toFixed(2)})`);
    assert.ok(Math.abs(d - targetCajon) < 0.25, `cajón ${c.indice} fuera del centro de explanada (${d.toFixed(2)} vs ${targetCajon})`);
  }

  const boxes = monza.edificios.find((e) => e.id === "boxes_principal");
  assert.ok(boxes, "falta boxes_principal");
  const dFachada = distPuntoPolilinea([boxes.gx, boxes.gy], monza.pitlane.polilinea) - boxes.fondo * 0.5 - ancho * 0.5;
  assert.ok(dFachada >= anchoExp - 0.3, `explanada delante de boxes demasiado estrecha (${dFachada.toFixed(2)} m)`);

  for (const m of monza.muros) {
    const pts = m.polilinea;
    for (let i = 2; i < pts.length; i++) {
      const v1x = pts[i - 1][0] - pts[i - 2][0], v1y = pts[i - 1][1] - pts[i - 2][1];
      const v2x = pts[i][0] - pts[i - 1][0], v2y = pts[i][1] - pts[i - 1][1];
      const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
      const giroDeg = (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)))) * 180) / Math.PI;
      assert.ok(giroDeg < 75, `${m.id} tiene quiebro brusco de ${giroDeg.toFixed(1)}° en vértice ${i - 1}`);
    }
  }

  assert.ok(monza.entorno.bosques.length >= 20, "faltan polígonos reales de bosque OSM");
  for (const b of monza.entorno.bosques) {
    const p = b.poligono;
    const xs = new Set(p.map((q) => q[0]));
    const ys = new Set(p.map((q) => q[1]));
    const esRectEjes = p.length === 4 && xs.size === 2 && ys.size === 2;
    assert.equal(esRectEjes, false, "bosque no debe ser un rectángulo envolvente de rejilla");
  }

  const tiposUso = new Set(monza.entorno.usosSuelo.map((u) => u.tipo));
  for (const req of ["paddock", "aparcamiento", "camino", "prado"] as const) {
    assert.ok(tiposUso.has(req), `falta usoSuelo de tipo ${req}`);
  }
});

test("exporta_visuals.ts exporta cotas y peraltes idénticos a buildTrackData (Monza, Suzuka, Zandvoort)", () => {
  for (const cid of ["monza", "suzuka", "zandvoort"]) {
    const visOut = generaVisualsCircuito(cid);
    const def = JSON.parse(readFileSync(resolve("data/circuitos", `${cid}.json`), "utf8"));
    const tr = buildTrack(def);
    const td = buildTrackData(tr, cid, null);

    assert.equal(visOut.pista.cotas.length, td.H.length, `${cid}: longitud de cotas`);
    assert.equal(visOut.pista.peraltes.length, td.bank.length, `${cid}: longitud de peraltes`);
    for (let i = 0; i < td.H.length; i++) {
      assert.ok(Math.abs(visOut.pista.cotas[i] - td.H[i]) < 1e-6, `${cid}: cota[${i}] distinta`);
      assert.ok(Math.abs(visOut.pista.peraltes[i] - td.bank[i]) < 1e-6, `${cid}: peralte[${i}] distinto`);
    }
    if (cid === "suzuka") {
      assert.ok(Math.max(...visOut.pista.cotas) > 35, "suzuka debe incluir el paso elevado de trazado.ts");
    }
    if (cid === "zandvoort") {
      assert.ok(Math.min(...visOut.pista.peraltes) < -0.3 && Math.max(...visOut.pista.peraltes) > 0.3, "zandvoort debe incluir los peraltes de trazado.ts");
    }
  }
});

test("materialesGlb inyecta declaraciones GLSL antes de su uso en los 24 MAT_*", () => {
  const uDummy = () => ({ value: null });
  const U = Object.fromEntries(
    [
      "uW", "uDetail", "uL", "uFlood", "uTexR", "uTime", "uNL", "uNT", "uLampK",
      "uDry", "uMow", "uTacDrs", "uTacWet", "uYel", "uSlopeCol", "uKerbN",
      "uKerbA", "uKerbB", "uKerbC", "uBarA", "uBarB", "uRunAcc", "uRunPat",
      "uCloudShade", "uLamps", "uTails", "uCloud",
    ].map((k) => [k, uDummy()]),
  );
  const DET_U = { asfalto: uDummy(), hormigon: uDummy(), grava: uDummy(), hierba: uDummy(), fachada: uDummy() };
  const skyU = { uNight: { value: 0 }, uZen: uDummy(), uHor: uDummy(), uSun: uDummy(), uSunCol: uDummy(), uCloudCol: uDummy() };
  const FAN_U = { tex: uDummy(), k: { value: 0 } };
  const T = {
    n: 4, L: 1000, ds: 250, line: new Float32Array(4), wr: new Float32Array([1, 1, 1, 1]),
    pitBoxA: 100, pitBoxB: 200, pitInv: false, street: false,
  };
  const track = {
    curv: new Float32Array(4),
    msOfPoint: [0, 0, 0, 0],
    ms: [{ i: 0, s0: 0, s1: 1000, drs: true, overtake: 0.5 }],
    pit: { entry: 900, exit: 100 },
  };
  const sess = { cars: [{ team: { id: "ferrari" } }] };

  const glb = creaMaterialesCircuitoGlb({
    THREE, U, DET_U, skyU, FAN_U, adTex: null, vis: {}, bio: { grass: 0x3b6e38 }, T, track, sess, W_REAL: 6,
  });

  const mapa = glb.mapa as Record<
    string,
    { onBeforeCompile: (sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }) => void }
  >;
  const nombres = Object.keys(mapa);
  assert.equal(nombres.length, 24);

  const stdVert = THREE.ShaderLib.standard.vertexShader;
  const stdFrag = THREE.ShaderLib.standard.fragmentShader;

  for (const matName of nombres) {
    const mat = mapa[matName];
    const sh = { vertexShader: stdVert, fragmentShader: stdFrag, uniforms: {} as Record<string, unknown> };
    mat.onBeforeCompile(sh);

    const frag = sh.fragmentShader;
    assert.ok(sh.vertexShader.includes("varying vec2 vGlbUv;"), `${matName}: falta varying vGlbUv`);
    assert.ok(sh.vertexShader.includes("vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"), `${matName}: falta vWPos en vertex`);

    const iEmisInit = frag.indexOf("vec3 totalEmissiveRadiance = emissive;");
    const iColorFrag = frag.indexOf("#include <color_fragment>");
    const iRoughUse = frag.indexOf("float roughnessFactor = clamp(rough, 0.04, 1.0);");
    const iMetalUse = frag.indexOf("float metalnessFactor = metal;");
    const iNormalUse = frag.indexOf("normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, dnY, dn.y));");
    const iEmisMap = frag.indexOf("#include <emissivemap_fragment>");
    const iEmisAdd = frag.indexOf("totalEmissiveRadiance += col *");

    assert.ok(iEmisInit >= 0, `${matName}: falta vec3 totalEmissiveRadiance = emissive;`);
    assert.ok(iColorFrag > iEmisInit, `${matName}: orden inesperado color_fragment`);
    assert.ok(iRoughUse > iColorFrag, `${matName}: falta roughnessFactor después de color_fragment`);
    assert.ok(iMetalUse > iColorFrag, `${matName}: falta metalnessFactor después de color_fragment`);
    assert.ok(iNormalUse > iColorFrag, `${matName}: falta perturbación de normal después de color_fragment`);
    assert.ok(iEmisMap > iNormalUse, `${matName}: falta emissivemap_fragment`);
    assert.ok(iEmisAdd > iEmisMap, `${matName}: totalEmissiveRadiance += debe ir después de emissivemap_fragment`);

    for (const declRe of [/\bvec3 col\s*=/, /\brough\s*=/, /\bmetal\s*=/, /\bvec2 dn\s*=/, /\bdnY\s*=/, /\bglow\s*=/, /\bvec3 refC\s*=/]) {
      const m = declRe.exec(frag);
      assert.ok(m, `${matName}: falta declaración ${declRe}`);
      assert.ok(m.index > iColorFrag && m.index < iEmisAdd, `${matName}: declaración ${declRe} fuera de orden`);
    }

    if (matName === "MAT_PIT") {
      assert.ok(frag.includes("uYel"), "MAT_PIT debe aplicar uYel para la bandera amarilla");
      assert.ok(!frag.includes("float cajon ="), "MAT_PIT no debe pintar los cajones de parada");
    }
    if (matName === "MAT_HORMIGON_BOXES") {
      assert.ok(frag.includes("float cajon =") && frag.includes("uPitCajonU") && frag.includes("uPitExpW"), "MAT_HORMIGON_BOXES debe pintar los cajones centrados en la explanada");
    }
    if (matName === "MAT_BOSQUE") {
      assert.ok(sh.vertexShader.includes("varying vec3 vWNorm;"), "MAT_BOSQUE debe recibir vWNorm");
      for (const sym of ["uGroundTex", "uCloudAmt", "uWarm", "uSkySun", "diffuseColor.rgb", "baseAO"]) {
        assert.ok(frag.includes(sym), `MAT_BOSQUE debe usar ${sym}`);
      }
    }
  }

  glb.dispose();
});

test("bosqueLindero prepara árboles deterministas del bioma y reparte LOD por distancia", () => {
  const bio = { species: [["leaf", 0.58], ["pine", 0.42]] as [string, number][], tintA: 0xbad6a8, tintB: 0xe6f2d8 };
  const borde: [number, number, number, number][] = [
    [10, 5, 0, 18],
    [35, 5, 0, 16],
    [110, 5, 0, 20],
    [290, 5, 0, 17],
    [12, 5, 4, -3], // inválido por altura <= 0
  ];
  const a1 = filtraYPreparaLindero(borde, bio, 2, -4);
  const a2 = filtraYPreparaLindero(borde, bio, 2, -4);
  assert.equal(a1.length, 4);
  assert.deepEqual(a1, a2, "la preparación de árboles debe ser determinista");
  assert.equal(a1[0].x, 12);
  assert.equal(a1[0].z, -4);
  assert.ok(a1.every((t) => t.especie === "leaf" || t.especie === "pine"));
  assert.ok(a1.some((t, i) => i > 0 && t.giro !== a1[0].giro), "debe variar el giro entre árboles");

  // Cámara en (12, 5, -4): los 2 primeros <= 78 m -> hi, el de 100 m -> imp, el de 280 m -> fuera
  const lod = seleccionaLodLindero(a1, 12, 5, -4, { rHi: 78, rImp: 260, maxHi: 10, esAerea: false });
  assert.deepEqual(lod.hi, [0, 1]);
  assert.deepEqual(lod.imp, [2]);

  // Con maxHi=1 el excedente cercano pasa a impostor sin desaparecer
  const lodCap = seleccionaLodLindero(a1, 12, 5, -4, { rHi: 78, rImp: 260, maxHi: 1, esAerea: false });
  assert.deepEqual(lodCap.hi, [0]);
  assert.deepEqual(lodCap.imp, [2, 1]);

  // En vista aérea todo pasa a impostor
  const lodAereo = seleccionaLodLindero(a1, 12, 5, -4, { rHi: 78, rImp: 260, maxHi: 10, esAerea: true });
  assert.deepEqual(lodAereo.hi, []);
  assert.deepEqual(lodAereo.imp, [0, 1, 2, 3]);
});
