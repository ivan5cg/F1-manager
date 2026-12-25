// @ts-nocheck
// Mónaco HD: balcones, toldos y azoteas sobre las manzanas que ya hay, y vida en las aceras y jardines en las laderas.
// Los edificios no se mueven ni cambian de volumen: las piezas se apoyan en la retícula de ventanas de su fachada.
import * as THREE from "three";
import { Sectores } from "../sectores";
import { Molde, pon } from "./base";
import { PLANO, materialFoto } from "./bosque";

const BAJO = 4, PISO = 3.1, VANO = 2.7; // la misma retícula que dibuja el shader de fachadas mediterráneas

function geoBalcon() {
  const m = new Molde(), W = 0xffffff;
  m.caja(-0.5, 0.5, -0.16, 0, 0, 1.05, W, 0, true);
  m.cara([-0.5, 0, 1.0], [0.5, 0, 1.0], [0.5, 1.0, 1.0], [-0.5, 1.0, 1.0], W, 1);
  for (const x of [-0.499, 0.499]) m.cara([x, 0, 0], [x, 0, 1.0], [x, 1.0, 1.0], [x, 1.0, 0], W, 2);
  return m.geo();
}
/** Barandilla de barrotes, calculada en metros. De lejos se funde en un velo para que no parpadee. */
function matBalcon() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aParte; varying vec3 vBar;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBar = vec3(aParte > 1.5 ? position.z : position.x * length(instanceMatrix[0].xyz), position.y, aParte);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vBar;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (vBar.z > 0.5) {
          float paso = 0.14, w = fwidth(vBar.x) / paso, b = abs(fract(vBar.x / paso) - 0.5);
          float barra = max(1.0 - smoothstep(0.13, 0.13 + max(w, 0.05), b), max(step(0.94, vBar.y), step(vBar.y, 0.06)));
          if (w > 0.7) barra = max(step(0.9, vBar.y), step(0.62, fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453)));
          if (barra < 0.4) discard;
          diffuseColor.rgb = vec3(0.07, 0.075, 0.08);
        }`);
  };
  m.customProgramCacheKey = () => "hd-balcon";
  return m;
}
const geoToldo = () => { const m = new Molde(), W = 0xffffff, G = 0xc9c9c9; m.cara([-0.5, 0, 0.02], [0.5, 0, 0.02], [0.5, -0.55, 1.35], [-0.5, -0.55, 1.35], W); m.cara([-0.5, -0.78, 1.35], [0.5, -0.78, 1.35], [0.5, -0.55, 1.35], [-0.5, -0.55, 1.35], G);
  for (const x of [-0.5, 0.5]) m.tri([x, 0, 0.02], [x, -0.55, 0.02], [x, -0.55, 1.35], G); return m.geo(); };
const geoCaja = () => { const m = new Molde(); m.caja(-0.5, 0.5, 0, 1, -0.5, 0.5, 0xffffff); return m.geo(); };
const geoSombrilla = (mesa: boolean) => { const m = new Molde(), W = 0xffffff, P = 0x55585c, M = 0xd9d4c8, n = 8, r = 1.45, p = (k) => [r * Math.sin(k / n * 6.2832), 2.25, r * Math.cos(k / n * 6.2832)];
  m.caja(-0.025, 0.025, 0, 2.3, -0.025, 0.025, P);
  for (let k = 0; k < n; k++) { m.tri(p(k), p(k + 1), [0, 2.75, 0], k % 2 ? W : 0xe4e4e4); }
  if (mesa) { m.caja(-0.42, 0.42, 0.7, 0.75, -0.42, 0.42, M); for (const [x, z] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) { m.caja(x - 0.21, x + 0.21, 0.4, 0.46, z - 0.21, z + 0.21, 0x7b5a3a); const s = Math.sign(x || z); if (x) m.caja(x + s * 0.17, x + s * 0.21, 0.46, 0.9, -0.2, 0.2, 0x7b5a3a); else m.caja(-0.2, 0.2, 0.46, 0.9, z + s * 0.17, z + s * 0.21, 0x7b5a3a); } }
  return m.geo(); };
const geoMoto = () => { const m = new Molde(), W = 0xffffff, N = 0x101113; for (const z of [-0.6, 0.6]) m.caja(-0.05, 0.05, 0, 0.46, z - 0.23, z + 0.23, N);
  m.tronco(0.25, [-0.16, 0.16, -0.75, -0.05], 0.72, [-0.13, 0.13, -0.8, -0.05], W); m.caja(-0.14, 0.14, 0.72, 0.8, -0.8, -0.02, N); m.caja(-0.15, 0.15, 0.22, 0.3, -0.05, 0.45, W); m.tronco(0.25, [-0.17, 0.17, 0.4, 0.5], 0.95, [-0.12, 0.12, 0.3, 0.38], W); m.caja(-0.32, 0.32, 0.98, 1.02, 0.28, 0.32, N); return m.geo(); };
const geoJardinera = () => { const m = new Molde(); m.tronco(0, [-0.55, 0.55, -0.55, 0.55], 0.62, [-0.65, 0.65, -0.65, 0.65], 0xffffff); m.caja(-0.57, 0.57, 0.62, 0.66, -0.57, 0.57, 0x2b2017); return m.geo(); };
const geoFarola = () => { const m = new Molde(), N = 0x23282c; m.tronco(0, [-0.11, 0.11, -0.11, 0.11], 0.7, [-0.06, 0.06, -0.06, 0.06], N); m.caja(-0.04, 0.04, 0.7, 4.3, -0.04, 0.04, N); m.caja(-0.5, 0.5, 4.1, 4.16, -0.03, 0.03, N); for (const x of [-0.5, 0.5]) m.bola(x, 4.4, 0, 0.17, 0.2, 0.17, 6, 0xfff3d8); return m.geo(); };
const geoKiosco = () => { const m = new Molde(), W = 0xffffff, V = 0x1d2a26; m.caja(-1.5, 1.5, 0, 2.5, -1.1, 1.1, W); m.caja(-1.3, 1.3, 1.0, 2.1, 1.1, 1.13, V); m.tronco(2.5, [-1.8, 1.8, -1.4, 1.9], 3.1, [-0.4, 0.4, -0.3, 0.3], 0xd6d6d6); return m.geo(); };
const geoCoche = () => { const m = new Molde(), W = 0xffffff, V = 0x1b222b, N = 0x0c0d0f; m.tronco(0.28, [-0.88, 0.88, -2.1, 2.1], 0.82, [-0.84, 0.84, -2.05, 2.0], W); m.tronco(0.82, [-0.78, 0.78, -1.6, 1.0], 1.32, [-0.6, 0.6, -1.1, 0.3], V); m.caja(-0.58, 0.58, 1.32, 1.35, -1.08, 0.28, W); for (const z of [-1.3, 1.3]) m.caja(-0.9, 0.9, 0, 0.62, z - 0.32, z + 0.32, N); return m.geo(); };

const TELAS = [0xb3282d, 0x1f4f7f, 0xe9dfc6, 0x2f6b4a, 0xd98a2b, 0xf2efe6, 0x7f1f35], de = (c, l) => l[Math.floor(c.rnd() * l.length)];

/** Fachadas y azoteas de las manzanas cercanas. Devuelve listas de piezas y la gente asomada a los balcones. */
async function relieve(c, L, gente) {
  const { rnd } = c, REJA = 40, reja = new Map(), kv = (x, z) => (Math.floor(x / REJA) + 4096) * 8192 + Math.floor(z / REJA) + 4096;
  for (const m of c.manzanas) { const k = kv(m.b[0], m.b[2]); (reja.get(k) ?? reja.set(k, []).get(k)).push(m); }
  const tapado = (x, y, z, yo) => { // si el punto cae dentro de otra manzana, esa cara no se ve
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of reja.get(kv(x + a * REJA, z + b * REJA)) ?? []) {
      if (m === yo) continue; const [bx, by, bz, w, h, d, g] = m.b, dx = x - bx, dz = z - bz, ca = Math.cos(g), sa = Math.sin(g);
      if (Math.abs(dx * ca - dz * sa) < w / 2 && Math.abs(dx * sa + dz * ca) < d / 2 && y < by + h) return true;
    }
    return false;
  };
  // Las siluetas tienen entrantes: se mide a qué profundidad está la pared.
  const rayo = new THREE.Raycaster(), malla = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ori = new THREE.Vector3(), dir = new THREE.Vector3();
  const hondura = (geo, cara, u, y) => { if (!geo) return 0; malla.geometry = geo; const [nx, nz] = cara; ori.set(nx * 0.8 + nz * u, y, nz * 0.8 - nx * u); dir.set(-nx, 0, -nz); rayo.set(ori, dir); const t = rayo.intersectObject(malla)[0]; return t ? t.distance - 0.3 : null; };
  /** Altura del tejado de una silueta en un punto de su planta (de -0,5 a 0,5), o null si ahí no hay. */
  const techo = (geo, u, v) => { if (!geo) return 1; malla.geometry = geo; ori.set(u, 1.5, v); dir.set(0, -1, 0); rayo.set(ori, dir); const t = rayo.intersectObject(malla)[0]; return t ? 1.5 - t.distance : null; };
  const col = new THREE.Color(), ZOC = c.zocalo;
  const mete = (k, x, y, z, g, ex, ey, ez, color, tam, aerea = false) => L[k].push({ matriz: pon(x, y, z, g, ex, ey, ez), x, y, z, radio: Math.max(ex, ez) * 0.6, alto: ey + 1, tam, color: new THREE.Color(color), aerea });
  let casas = 0;
  for (const m of c.manzanas) {
    const [x, y0, z, w, h, d, a, color, holgura] = m.b;
    if (holgura > 230 || h < 7.5) continue;
    if (!await c.respira()) return null;
    casas++;
    const tipo = rnd(), pisos = Math.floor((h - BAJO - 0.6) / PISO), claro = col.setHex(color).lerp(new THREE.Color(0xffffff), 0.12).getHex(), tela = de(c, TELAS);
    for (const [lx, lz, ancho, fondo] of [[0, 1, w, d], [0, -1, w, d], [1, 0, d, w], [-1, 0, d, w]]) {
      const nx = lx * Math.cos(a) + lz * Math.sin(a), nz = -lx * Math.sin(a) + lz * Math.cos(a), g = Math.atan2(nx, nz), tx = Math.cos(g), tz = -Math.sin(g);
      if (ancho < 5 || tapado(x + nx * (fondo / 2 + 2), y0 + 3, z + nz * (fondo / 2 + 2), m)) continue;
      const sitio = (u, y, sale = 0) => [x + nx * (fondo / 2 + sale) + tx * u, y0 + y, z + nz * (fondo / 2 + sale) + tz * u];
      const prof = (u, y) => { const q = hondura(m.geo, [lx, lz], u / ancho, (y + ZOC) / (h + ZOC)); return q === null ? null : -q * fondo; };
      for (let f = 0; f < pisos; f++) {
        const y = BAJO + f * PISO + 0.42, j0 = Math.ceil(-ancho / 2 / VANO - 0.5 + 0.38), j1 = Math.floor(ancho / 2 / VANO - 0.5 - 0.38);
        if (j1 < j0 || (f === 0 && tipo > 0.8)) continue;
        const corrido = tipo < 0.42 || (tipo < 0.7 && f === pisos - 1), tramos = [];
        if (corrido) tramos.push([(j0 + j1 + 1) / 2 * VANO, (j1 - j0 + 1) * VANO - 0.3]);
        else for (let j = j0; j <= j1; j++) if (tipo < 0.7 ? (j - j0) % 2 === 0 : (j + f) % 3 === 0) tramos.push([(j + 0.5) * VANO, 2.0]);
        for (const [u, largo] of tramos) {
          const P = [u - largo * 0.42, u, u + largo * 0.42].map((q) => prof(q, y + 0.5));
          if (P.some((q) => q === null) || Math.max(...P) - Math.min(...P) > 0.35) continue;
          const [px, py, pz] = sitio(u, y, P[1]);
          mete("balcon", px, py, pz, g, largo, 1, 1, claro, 2.4);
          if (rnd() < 0.16 && largo > 3) mete("toldo", px, py + 2.15, pz, g, Math.min(largo, 4.6), 1, 0.85, tela, 1.6);
          if (holgura < 90) for (let k = 0; k < largo / 6; k++) if (rnd() < 0.42) { const v = u + (rnd() - 0.5) * (largo - 0.8), [gx, gy, gz] = sitio(v, y, P[1] + 0.62); gente.push([gx, gy, gz, g + (rnd() - 0.5) * 0.8]); }
        }
      }
      if (tipo > 0.25 && holgura < 150) for (let u = -ancho / 2 + 2.6; u < ancho / 2 - 2; u += 5) {
        const p = prof(u, 3); if (p === null || rnd() < 0.35) continue;
        const [px, py, pz] = sitio(u, 3.55, p); if (py < c.suelo(px + nx, pz + nz) + 2.2) continue;
        mete("toldo", px, py, pz, g, 3.9, 1, 1.15, tela, 2);
      }
    }
    const e = (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v], alto = y0 + h;
    if (m.teja) { for (let k = 0; k < 2; k++) { const [px, pz] = e((rnd() - 0.5) * w * 0.7, (rnd() - 0.5) * d * 0.5); mete("caja", px, alto + 0.2, pz, a, 0.7, 2.4, 0.9, 0xc9a58a, 2, true); } continue; }
    // azotea: peto, máquinas de aire, y en algunas sombrillas, plantas y una piscina
    // solo donde el tejado de la silueta es plano y llega al borde; si no, se queda como está
    const T4 = [[-0.48, -0.48], [0.48, -0.48], [0.48, 0.48], [-0.48, 0.48], [0, 0.48], [0, -0.48], [0, 0], [-0.2, 0.2], [0.2, -0.2]].map(([u, v]) => techo(m.geo, u, v));
    if (T4.some((t) => t === null || Math.abs(t - 1) * (h + ZOC) > 0.4)) continue;
    for (const [u, v, ex, ez] of [[0, d / 2 - 0.12, w, 0.24], [0, 0.12 - d / 2, w, 0.24], [w / 2 - 0.12, 0, 0.24, d], [0.12 - w / 2, 0, 0.24, d]]) { const [px, pz] = e(u, v); mete("caja", px, alto - 0.05, pz, a, ex, 0.95, ez, claro, 1.6, true); }
    const lujo = rnd() < 0.4 && w > 11 && d > 9;
    if (lujo) { const [px, pz] = e(-w * 0.2, d * 0.18); mete("caja", px, alto, pz, a, Math.min(9, w * 0.4), 0.45, 4, 0xe8e4da, 3, true); mete("caja", px, alto + 0.42, pz, a, Math.min(8, w * 0.4 - 1), 0.08, 3, 0x2fa9c9, 3, true); }
    for (let k = 0; k < (lujo ? 5 : 3); k++) { const [px, pz] = e((rnd() - 0.5) * w * 0.8, (0.05 + rnd() * 0.4) * -d); if (lujo) L.sombrilla.push({ matriz: pon(px, alto, pz, rnd() * 6, 1), x: px, y: alto, z: pz, radio: 2, alto: 3, tam: 2.8, color: new THREE.Color(tela), aerea: true }); else mete("caja", px, alto, pz, a, 1.1, 0.95, 0.8, 0xb9bdbf, 1.6, true); }
  }
  malla.geometry = null; malla.material.dispose();
  return casas;
}

/** Terrazas, quioscos, motos, coches y jardineras en las explanadas llanas que quedan libres. */
async function aceras(c, L, plantas, gente) {
  const { rnd, T, E } = c, hechos = [], suelta = (k, x, z, g, r, color, tam) => {
    if (!c.libre(x, z, r)) return false; const y = c.suelo(x, z); c.ocupa(x, z, r); c.contacto.marca(x, z, r, r, g, 2.5, 0.35);
    L[k].push({ matriz: pon(x, y, z, g), x, y, z, radio: 3, alto: 5, tam, color: new THREE.Color(color), aerea: c.trackDist(x, z) > T.SH * T.Wov + 8 }); return true;
  };
  const llano = (x, z, r) => { const h = c.suelo(x, z); return [0, 1, 2, 3].every((k) => Math.abs(c.suelo(x + r * Math.cos(k * 1.571), z + r * Math.sin(k * 1.571)) - h) < r * 0.09); };
  const paso = Math.max(1, Math.round(9 / T.ds));
  for (let i = 0; i < T.n; i += paso) for (const lado of [-1, 1]) for (const extra of [7, 17, 30, 46, 66]) {
    if (!await c.respira()) return null;
    const b = c.borde(i * T.ds, lado); if (!b) continue;
    const lat = b.lat + extra + rnd() * 6, x = b.x + b.rx * lado * lat, z = b.z + b.rz * lado * lat;
    if (rnd() > 0.72 || !c.libre(x, z, 4) || !llano(x, z, 5) || hechos.some(([a, q]) => (a - x) ** 2 + (q - z) ** 2 < 95)) continue;
    hechos.push([x, z]);
    const g = Math.atan2(b.tx, b.tz), en = (u, v) => [x + Math.sin(g) * u + Math.cos(g) * v, z + Math.cos(g) * u - Math.sin(g) * v], t = rnd();
    if (t < 0.27) { const tela = de(c, TELAS); for (const u of [-3.4, 0, 3.4]) for (const v of [-1.8, 1.8]) { const [px, pz] = en(u, v); if (suelta("terraza", px, pz, rnd() * 6, 1.4, tela, 2.8)) for (let k = 0; k < 2; k++) { const f = rnd() * 6.283; gente.push([px + 1.5 * Math.sin(f), c.suelo(px, pz), pz + 1.5 * Math.cos(f), f + 3.1]); } } }
    else if (t < 0.42) for (let k = -5; k <= 5; k++) { const [px, pz] = en(k * 0.95, 0); suelta("moto", px, pz, g + 1.57 + 0.2 * rnd(), 0.4, de(c, [0xe9e9e6, 0x23262b, 0x9b1c20, 0x3e6c7c, 0xd7c9a2]), 1.2); }
    else if (t < 0.56) for (let k = -2; k <= 2; k++) { const [px, pz] = en(k * 2.7, 0); suelta("coche", px, pz, g + 1.57, 1.3, de(c, [0xe8e9ea, 0x16181c, 0x5c6268, 0x8d1b1f, 0x1d3556, 0xb9bdc0]), 3.5); }
    else if (t < 0.64) { suelta("kiosco", x, z, g + 1.57, 2, de(c, [0x2f5d50, 0xf0ece0, 0x8c2f39]), 3.2); }
    else for (const u of [-5.5, 0, 5.5]) { const [px, pz] = en(u, 0); if (suelta("jardinera", px, pz, g, 0.8, 0xd8d3c6, 1.4)) plantas.push([px, c.suelo(px, pz) + 0.55, pz, t < 0.86 ? "palm" : "leaf", t < 0.86 ? 5.5 + 2.5 * rnd() : 2.6 + rnd()]); }
    { const [px, pz] = en(6.6, 3); suelta("farola", px, pz, g, 0.4, 0xffffff, 4); }
    for (let k = 0; k < 3; k++) { const [px, pz] = en((rnd() - 0.5) * 14, (rnd() - 0.5) * 8); if (c.libre(px, pz, 0.35)) gente.push([px, c.suelo(px, pz), pz, rnd() * 6.283]); }
  }
  return hechos.length;
}

/** Pinos, setos y monte bajo en laderas y parques. */
async function jardines(c, plantas, matas) {
  const { rnd, E, vnoise } = c, R = E * 0.62, sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let a = -R; a < R; a += 4.2) { if (!await c.respira()) return null; for (let b = -R; b < R; b += 4.2) {
    const x = a + (rnd() - 0.5) * 5, z = b + (rnd() - 0.5) * 5, u = rnd(), d = c.lejos(x, z);
    if (d < 13 || d > 620) continue;
    const h = c.suelo(x, z), pend = Math.hypot(c.suelo(x + 5, z) - h, c.suelo(x, z + 5) - h) / 5;
    const verde = Math.max(sst(0.09, 0.27, pend), 0.8 * sst(0.26, 0.16, vnoise(x / 240 + 5, z / 240 + 9))) * (0.35 + vnoise(x / 32, z / 32));
    if (verde < 0.12 || u > verde * 1.5 || !c.libre(x, z, 1.3)) continue;
    if (u < verde * 0.24 && d > 18 && !c.tapa(x, z) && c.libre(x, z, 3)) plantas.push([x, h - 0.4, z, rnd() < 0.55 ? "pine" : "leaf", 5.5 + 6 * rnd()]);
    else matas.push([x, h, z, 1.5 + 2.6 * rnd()]);
  } }
  return true;
}

export async function engalana(c) {
  const L = Object.fromEntries(["balcon", "toldo", "caja", "sombrilla", "terraza", "moto", "coche", "kiosco", "jardinera", "farola"].map((k) => [k, []])), gente = [], plantas = [], matas = [], usar = [], sectores = [];
  const casas = await relieve(c, L, gente); if (casas === null) return null;
  const plazas = await aceras(c, L, plantas, gente); if (plazas === null) return null;
  if (!await jardines(c, plantas, matas)) return null;
  c.paseantes = gente; c.plantas = plantas; c.matas = matas;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02, side: THREE.DoubleSide }), barr = matBalcon(); usar.push(mat, barr);
  for (const [k, f, lado, minPx, m = mat] of [["balcon", geoBalcon, 90, 6, barr], ["toldo", geoToldo, 90, 5], ["caja", geoCaja, 160, 3], ["sombrilla", () => geoSombrilla(false), 160, 4], ["terraza", () => geoSombrilla(true), 60, 7], ["moto", geoMoto, 60, 6], ["coche", geoCoche, 90, 5], ["kiosco", geoKiosco, 120, 4], ["jardinera", geoJardinera, 90, 5], ["farola", geoFarola, 90, 9]]) {
    if (!L[k].length) continue;
    const geo = f(); usar.push(geo);
    sectores.push({ sec: new Sectores("ciudad-hd", L[k], [{ geo, mat: m, tintable: true }], null, 0, { lado, minPx, soloVista: k === "caja" || k === "farola", aRatos: 10 }), arbol: false });
  }
  return { sectores, mallas: [], usar, datos: { casas, plazas, ...Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.length])), asomados: gente.length, plantas: plantas.length, matas: matas.length } };
}

/** Las plantas de engalana(), con los árboles del juego de cerca y su foto de lejos. */
export function ajardina(c, foto, plantillas) {
  const plano = PLANO(), usar = [plano], sectores = [], col = new THREE.Color(), tono = () => col.setRGB(0.55 + 0.3 * c.rnd(), 0.62 + 0.28 * c.rnd(), 0.62).clone(), aerea = c.T.SH * c.T.Wov + 14;
  const uno = (i, x, y, z, alto) => { const e = foto.especies[i], s = alto / (2 * Math.sqrt(Math.max(0.01, (e.h / 1.01) ** 2 - e.r ** 2))); return { matriz: pon(x, y - 0.05, z, c.rnd() * 6.283, s), x, y, z, radio: alto * 0.7, alto: alto * 1.2, tam: alto, color: tono(), aerea: c.lejos(x, z) > aerea }; };
  plantillas.forEach((p, i) => {
    const lista = c.plantas.filter((t) => t[3] === p.clave).map(([x, y, z, , alto]) => uno(i, x, y, z, alto)); if (!lista.length) return;
    const mat = materialFoto(foto, i); usar.push(mat);
    sectores.push({ sec: new Sectores("plantas-hd", lista, p.hi, [{ geo: plano, mat, tintable: true, sinSombra: true }], p.clave === "palm" ? 150 : 105, { lado: 60, minPx: 4, aRatos: 8 }), arbol: true });
  });
  const hoja = Math.max(0, plantillas.findIndex((p) => p.clave === "leaf")), mat = materialFoto(foto, hoja); usar.push(mat);
  if (c.matas.length) sectores.push({ sec: new Sectores("matas-hd", c.matas.map(([x, y, z, alto]) => uno(hoja, x, y - alto * 0.62, z, alto * 1.65)), [{ geo: plano, mat, tintable: true, sinSombra: true }], null, 0, { lado: 100, minPx: 3, soloVista: true, aRatos: 10 }), arbol: true });
  return { sectores, mallas: [], usar };
}
