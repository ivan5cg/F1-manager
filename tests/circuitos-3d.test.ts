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
import { cotaYPeralteMeta, muestreaPitMeta } from "../src/ui/map3d/circuitoGlb";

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
