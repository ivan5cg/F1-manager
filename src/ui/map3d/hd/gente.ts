// @ts-nocheck
// Público, fotógrafos, comisarios y zonas de aficionados (aparcamientos, acampadas, carpas) de la capa HD.
import * as THREE from "three";
import { Sectores } from "../sectores";
import { Molde, pon } from "./base";

// Partes: 0 camiseta (toma el color de cada persona), 1 piel, 2 pantalón, 3 gorra o pelo, 4 brazos.
function persona(sentada: boolean) {
  const m = new Molde(), B = 0xffffff, b = sentada ? 0.42 : 0.84;
  m.tronco(b, [-0.17, 0.17, -0.11, 0.11], b + 0.56, [-0.21, 0.21, -0.12, 0.12], B, 0);
  m.bola(0, b + 0.76, 0.01, 0.105, 0.14, 0.12, 5, B, 1, B, 3);
  if (sentada) {
    m.caja(-0.17, 0.17, b - 0.08, b + 0.1, 0.08, 0.5, B, 2);
    m.caja(-0.15, 0.15, 0, b - 0.02, 0.38, 0.5, B, 2);
  } else for (const s of [-1, 1]) m.tronco(0, [s * 0.1 - 0.07, s * 0.1 + 0.07, -0.08, 0.1], b, [s * 0.085 - 0.085, s * 0.085 + 0.085, -0.1, 0.1], B, 2);
  for (const s of [-1, 1]) m.tronco(b + 0.08, [s * 0.26 - 0.045, s * 0.26 + 0.045, 0.02, 0.12], b + 0.54, [s * 0.24 - 0.055, s * 0.24 + 0.055, -0.06, 0.06], B, 4);
  return m.geo();
}
function silueta(sentada: boolean) {
  const m = new Molde(), B = 0xffffff, b = sentada ? 0.42 : 0.84;
  for (const s of [-1, 1]) {
    const q = (x0, x1, y0, y1, p) => { const f = (x) => [x * 0.8, 0, 0], P = (x, y) => [f(x)[0], y, 0.1 - Math.abs(x) * 0.6]; m.cara(P(s > 0 ? 0 : -x1, y0), P(s > 0 ? x1 : 0, y0), P(s > 0 ? x1 : 0, y1), P(s > 0 ? 0 : -x1, y1), B, p); };
    q(0, 0.3, b, b + 0.56, 0); q(0, 0.13, b + 0.58, b + 0.9, 1); q(0, 0.2, sentada ? 0.05 : 0, b, 2);
  }
  return m.geo();
}

/** Material de la gente. El balanceo y los brazos en alto salen de la posición de cada persona: no se toca nada por fotograma. */
function materialGente(uTime) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute float aParte; uniform float uTime; varying vec3 vRopa;
      float az(float n){ return fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)) + n) * 43758.5453); }`)
      .replace("#include <begin_vertex>", `vec3 transformed = position;
        float ga = az(1.7), ola = uTime * (3.2 + 2.6 * ga) + ga * 40.0;
        float grupo = sin(dot(instanceMatrix[3].xz, vec2(0.05, 0.034)) + uTime * 0.35);
        float anima = smoothstep(0.35, 0.95, grupo * 0.5 + 0.5 * ga + 0.3 * sin(uTime * 0.21 + ga * 20.0));
        transformed.y += abs(sin(ola)) * 0.07 * anima * step(0.3, position.y);
        transformed.x += sin(ola * 0.5) * 0.035 * position.y;
        if (aParte > 3.5) { // brazos: abajo, o en alto aplaudiendo y saludando
          float hombro = position.y > 0.0 ? 1.0 : 0.0, alto = anima * step(0.45, az(5.1)) * (0.75 + 0.25 * sin(ola));
          float yh = ${"instHombro"};
          float dy = yh - position.y;
          transformed.y = mix(transformed.y, yh + dy * 0.95, alto); transformed.z += alto * dy * 0.45; transformed.x += alto * dy * 0.25 * sign(position.x) * sin(ola);
        }
        vec3 piel = mix(vec3(0.62, 0.36, 0.24), vec3(0.16, 0.075, 0.045), pow(az(3.3), 2.4));
        float gorra = az(6.6);
        vRopa = aParte < 0.5 || (aParte > 3.5 && az(8.2) < 0.55 && position.y > yManga) ? instanceColor.rgb
          : aParte < 1.5 || aParte > 3.5 ? piel
          : aParte < 2.5 ? mix(vec3(0.012, 0.018, 0.035), vec3(0.22, 0.19, 0.14), step(0.55, az(2.2)) * az(4.4))
          : gorra < 0.45 ? instanceColor.rgb * 0.8 : mix(vec3(0.012, 0.008, 0.006), vec3(0.2, 0.12, 0.05), az(9.1) * step(0.7, gorra));`
        .replace("float yh = instHombro;", "float yh = uHombro;").replace("yManga", "uHombro - 0.2"))
      .replace("uniform float uTime; varying vec3 vRopa;", "uniform float uTime, uHombro; varying vec3 vRopa;")
      .replace("#include <color_vertex>", "");
    sh.uniforms.uHombro = { value: m.userData.hombro };
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRopa;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vRopa;");
  };
  m.customProgramCacheKey = () => "hd-gente";
  return m;
}

const CAMISETAS = {
  spa: [[0xff6a00, 24], [0xc8102e, 14], [0xf5f5f2, 14], [0x15203c, 11], [0x101114, 9], [0xff8000, 5], [0x00a19b, 4], [0xe8c52a, 5], [0x4f6d8c, 4]],
  monaco: [[0xc8102e, 17], [0xf5f5f2, 27], [0x15203c, 13], [0x9cc4dc, 8], [0x101114, 6], [0xe7d7b8, 8], [0xff8000, 4], [0xe39aa6, 4], [0x00a19b, 3]],
};
function ropa(c) {
  const lista = CAMISETAS[c.id] ?? CAMISETAS.monaco, suma = lista.reduce((a, [, p]) => a + p, 0), col = new THREE.Color();
  return (x, z) => {
    // la afición de un equipo se sienta junta
    let r = (c.rnd() < 0.45 ? c.vnoise(x / 11 + 40, z / 11 + 4) : c.rnd()) * suma, k = lista[0][0];
    for (const [h, p] of lista) { r -= p; if (r <= 0) { k = h; break; } }
    return col.setHex(k).multiplyScalar(0.72 + 0.28 * c.rnd()).clone();
  };
}
const yo = (x, y, z, giro, k, color) => ({ matriz: pon(x, y, z, giro, k), x, y, z, radio: 1, alto: 2, tam: 1.7, color, aerea: false });

/** Asientos: los triángulos con dibujo de público de las gradas que ya hay, recorridos por filas. */
function gradas(c, color, tope) {
  const sitios = [], A = c.props.geometry.attributes, P = A.position, An = A.aAnc, Sd = A.aSd, Lw = A.aLw, Pt = A.aPat;
  const p = (i) => { const l = c.W_REAL * Lw.getX(i); return [An.getX(i) + Sd.getX(i) * l + P.getX(i), An.getY(i) + Sd.getY(i) * l + P.getY(i), An.getZ(i) + Sd.getZ(i) * l + P.getZ(i)]; };
  const FILA = 0.86, HUECO = 0.6;
  for (let i = 0; i < P.count; i += 3) {
    if (Math.abs(Pt.getX(i) - 1) > 0.4) continue;
    const a = p(i), b = p(i + 1), d = p(i + 2), n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    if (Math.abs(n.y) < 0.35) continue;
    const l = Math.hypot(Sd.getX(i), Sd.getZ(i)); if (l < 0.01) continue;
    let fx = -Sd.getX(i) / l, fz = -Sd.getZ(i) / l; // hacia la pista
    const h = Math.hypot(n.x, n.z);
    if (h > 0.15) { const s = Math.sign(n.y); fx = n.x * s / h; fz = n.z * s / h; }
    const tx = -fz, tz = fx, uv = [a, b, d].map((q) => [q[0] * tx + q[2] * tz, q[0] * fx + q[2] * fz]);
    const [[u0, v0], [u1, v1], [u2, v2]] = uv, det = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(det) < 1e-4) continue;
    for (let v = Math.ceil(Math.min(v0, v1, v2) / FILA); v * FILA < Math.max(v0, v1, v2); v++) for (let u = Math.ceil(Math.min(u0, u1, u2) / HUECO); u * HUECO < Math.max(u0, u1, u2); u++) {
      const U = u * HUECO, V = v * FILA, w0 = ((v1 - v2) * (U - u2) + (u2 - u1) * (V - v2)) / det, w1 = ((v2 - v0) * (U - u2) + (u0 - u2) * (V - v2)) / det, w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 <= 0) continue;
      sitios.push([U * tx + V * fx, w0 * a[1] + w1 * b[1] + w2 * d[1], U * tz + V * fz, Math.atan2(fx, fz)]);
    }
  }
  const llena = Math.min(0.8, tope / Math.max(1, sitios.length)), sentados = [], depie = [];
  for (const [x, y, z, g] of sitios) {
    if (c.rnd() > llena * (0.75 + 0.5 * c.vnoise(x / 9, z / 9))) continue;
    const dx = (c.rnd() - 0.5) * 0.18, r = c.rnd();
    (r < 0.14 ? depie : sentados).push(yo(x + dx * Math.cos(g), y, z - dx * Math.sin(g), g + (c.rnd() - 0.5) * 0.7, 0.9 + 0.16 * c.rnd(), color(x, z)));
  }
  return { sentados, depie, plazas: sitios.length };
}

/** Gente de pie detrás de la primera defensa, en corros, y comisarios y fotógrafos cada cierto trecho. */
async function valla(c, color, tope) {
  const out = [], { T, rnd, vnoise } = c, naranja = new THREE.Color(0xff5a00), chaleco = new THREE.Color(0xd8f02a), negro = new THREE.Color(0x15171c);
  for (const lado of [-1, 1]) {
    for (let s = 0; s < T.L && out.length < tope; s += 0.75) {
      if (!await c.respira()) return [];
      const corro = vnoise(s / 38 + (lado > 0 ? 50 : 0), 3.3);
      if (corro < 0.53) continue;
      const hondo = 1 + Math.floor((corro - 0.5) * (c.id === "spa" ? 26 : 12));
      for (let f = 0; f < hondo; f++) {
        if (rnd() > 0.62) continue;
        const b = c.borde(s, lado); if (!b) break;
        const lat = b.lat + 3.4 + f * 1.05 + rnd() * 0.6, x = b.x + b.rx * lado * lat, z = b.z + b.rz * lado * lat;
        if (!c.libre(x, z, 0.8)) continue;
        out.push(yo(x, c.suelo(x, z), z, Math.atan2(-b.rx * lado, -b.rz * lado) + (rnd() - 0.5) * 0.9, 0.92 + 0.16 * rnd(), color(x, z)));
      }
    }
    for (let s = 60 + 40 * lado; s < T.L; s += 150 + rnd() * 70) {
      const tipo = rnd(), n = tipo < 0.5 ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const b = c.borde(s + k * 1.3, lado); if (!b) break;
        const lat = b.lat + 1.35 + 0.4 * rnd(), x = b.x + b.rx * lado * lat, z = b.z + b.rz * lado * lat;
        if (!c.libre(x, z, 0.3)) continue;
        out.push(yo(x, c.suelo(x, z), z, Math.atan2(-b.rx * lado, -b.rz * lado) + (rnd() - 0.5) * 0.5, 1, tipo < 0.5 ? naranja : k === 1 ? chaleco : negro));
      }
    }
  }
  return out;
}

const VEHICULO = () => { const m = new Molde(), W = 0xffffff, V = 0x1b222b, N = 0x0c0d0f;
  m.tronco(0.28, [-0.86, 0.86, -2.1, 2.1], 0.86, [-0.82, 0.82, -2.05, 2.0], W); m.tronco(0.86, [-0.78, 0.78, -1.75, 1.05], 1.42, [-0.62, 0.62, -1.3, 0.35], V); m.caja(-0.6, 0.6, 1.42, 1.45, -1.28, 0.33, W);
  for (const z of [-1.3, 1.3]) m.caja(-0.89, 0.89, 0, 0.6, z - 0.31, z + 0.31, N); return m.geo(); };
const CARAVANA = () => { const m = new Molde(), W = 0xffffff, V = 0x222a33, N = 0x0c0d0f;
  m.caja(-1.1, 1.1, 0.55, 2.9, -3.2, 1.7, W); m.tronco(0.45, [-1.0, 1.0, 1.7, 3.0], 1.5, [-1.0, 1.0, 1.7, 2.7], W); m.tronco(1.5, [-0.98, 0.98, 1.7, 2.68], 2.3, [-0.95, 0.95, 1.7, 1.95], V);
  for (const s of [-1, 1]) { m.caja(s * 1.11 - 0.01, s * 1.11 + 0.01, 1.6, 2.2, -2.4, -1.2, V); m.caja(s * 1.11 - 0.01, s * 1.11 + 0.01, 0.95, 1.12, -3.1, 1.6, 0x9a3324); }
  for (const z of [-1.9, 2.0]) m.caja(-1.04, 1.04, 0, 0.74, z - 0.37, z + 0.37, N); return m.geo(); };
const TIENDA = () => { const m = new Molde(), W = 0xffffff, G = 0xb8b8b8; const a = [-1.3, 0, -1.6], b = [1.3, 0, -1.6], c = [1.3, 0, 1.6], d = [-1.3, 0, 1.6], t0 = [-0.1, 1.45, -0.7], t1 = [0.1, 1.45, 0.7];
  m.tri(a, t0, b, G); m.cara(b, t0, t1, c, W); m.tri(c, t1, d, 0x3a3f46); m.cara(d, t1, t0, a, W); return m.geo(); };
const CARPA = () => { const m = new Molde(), W = 0xffffff, P = 0x8c9299, e = 2.5, h = 2.4, t = [0, 4.1, 0], A = [[-e, h, -e], [e, h, -e], [e, h, e], [-e, h, e]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, bj = (q) => [q[0], h - 0.35, q[2]]; m.tri(A[j], A[i], t, W); m.cara(bj(A[j]), bj(A[i]), A[i], A[j], W); const [x, , z] = A[i], k = 0.94; m.caja(x * k - 0.05, x * k + 0.05, 0, h, z * k - 0.05, z * k + 0.05, P); }
  return m.geo(); };
const CAMION = () => { const m = new Molde(), W = 0xffffff, V = 0x1b222b, N = 0x0c0d0f;
  m.caja(-1.25, 1.25, 1.0, 4.0, -7.4, 5.0, W); m.caja(-1.2, 1.2, 0.5, 2.1, 5.4, 7.6, W); m.tronco(2.1, [-1.2, 1.2, 5.4, 7.6], 3.5, [-1.15, 1.15, 5.4, 7.1], V); m.caja(-1.1, 1.1, 0.7, 1.0, -7, 5.6, N);
  for (const z of [-6.2, -5, -3.8, 4.6, 6.6]) m.caja(-1.22, 1.22, 0, 0.95, z - 0.47, z + 0.47, N); return m.geo(); };

const PINTURA = [0xe9ebec, 0xe9ebec, 0x1c1f24, 0x3b4047, 0x8f959b, 0xb9bec3, 0x8a1c1c, 0x1f3f6d, 0x2d5a86, 0x31453a];
const LONAS = [0x2f6fa8, 0xd9772b, 0x4b8a4a, 0xc23b34, 0x7a8790, 0xe0c23c, 0x4a5a78, 0x9a6b3c];

/** Aparcamientos, acampadas y plazas de carpas en prados libres, llanos y a la vista de la pista. */
async function campas(c, gente, color, maximo) {
  const { rnd, T, E } = c, L = { coche: [], caravana: [], tienda: [], carpa: [], camion: [] }, sitios = [];
  const mete = (k, x, z, g, r, hex, mancha = 0.4) => {
    if (!c.libre(x, z, r)) return false;
    const d = c.trackDist(x, z), y = c.suelo(x, z) - 0.05;
    c.ocupa(x, z, r); c.contacto.marca(x, z, r * 1.2, r * 1.2, g, 3, mancha);
    L[k].push({ matriz: pon(x, y, z, g), x, y, z, radio: 8, alto: 5, tam: k === "camion" ? 9 : 4.4, color: new THREE.Color(hex), aerea: d > T.SH * T.Wov + 14 });
    return true;
  };
  for (let t = 0; t < 26000 && sitios.length < maximo; t++) {
    if (!(t & 15) && !await c.respira()) return null;
    const x = (rnd() * 2 - 1) * E * 0.62, z = (rnd() * 2 - 1) * E * 0.62, d = c.trackDist(x, z), i = c.cercano();
    if (d < 48 || d > 330 || T.env.forest(x, z) > 0.3 || sitios.some(([a, b]) => Math.hypot(a - x, b - z) < 105)) continue;
    if (![0, 1, 2, 3, 4, 5, 6, 7].every((k) => c.libre(x + 19 * Math.cos(k * 0.785), z + 19 * Math.sin(k * 0.785), 2)) || !c.libre(x, z, 8)) continue;
    const h = c.suelo(x, z), pend = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(c.suelo(x + 18 * Math.cos(k * 1.571), z + 18 * Math.sin(k * 1.571)) - h) / 18));
    if (pend > 0.11) continue;
    const g = Math.atan2(T.X[(i + 3) % T.n] - T.X[i], T.Z[(i + 3) % T.n] - T.Z[i]), ux = Math.sin(g), uz = Math.cos(g), en = (a, b) => [x + ux * a + uz * b, z + uz * a - ux * b], tipo = sitios.length % 3;
    sitios.push([x, z]);
    if (tipo === 0) for (let f = -4; f <= 4; f++) for (let k = -9; k <= 9; k++) {
      if (rnd() < 0.14) continue;
      const [px, pz] = en(k * 2.75 + (rnd() - 0.5) * 0.3, f * 6.2 + (f % 2 ? 1.1 : 0));
      mete("coche", px, pz, g + Math.PI / 2 + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - 0.5) * 0.08, 1.35, PINTURA[Math.floor(rnd() * PINTURA.length)]);
    } else if (tipo === 1) for (let k = 0; k < 130; k++) {
      const a = rnd() * 6.283, r = 30 * Math.sqrt(rnd()), [px, pz] = en(Math.cos(a) * r * 1.3, Math.sin(a) * r), u = rnd();
      if (u < 0.24) mete("caravana", px, pz, a + 0.4 * rnd(), 3.4, 0xf0efe9); else if (u < 0.42) mete("coche", px, pz, a, 2.2, PINTURA[Math.floor(rnd() * PINTURA.length)]);
      else if (u < 0.86) mete("tienda", px, pz, rnd() * 6.283, 1.9, LONAS[Math.floor(rnd() * LONAS.length)]); else mete("carpa", px, pz, g, 3, 0xf3f1ea);
    } else {
      for (let k = -3; k <= 3; k++) for (const f of [-1, 1]) { const [px, pz] = en(k * 6.6, f * 10); mete("carpa", px, pz, g, 2.7, k % 3 === 0 ? 0xc8242a : k % 3 === 1 || k % 3 === -2 ? 0xf6f4ee : 0x24508c); }
      for (const k of [-1, 1]) { const [px, pz] = en(k * 11, 19); mete("camion", px, pz, g, 2.6, k > 0 ? 0xf2f2ee : 0x23314a); }
    }
    for (let k = 0; k < (tipo === 2 ? 95 : 26); k++) {
      const [px, pz] = en((rnd() - 0.5) * 48, (rnd() - 0.5) * (tipo === 2 ? 15 : 44));
      if (c.libre(px, pz, 0.35)) gente.push(yo(px, c.suelo(px, pz), pz, rnd() * 6.283, 0.92 + 0.16 * rnd(), color(px, pz)));
    }
  }
  return { L, sitios: sitios.length };
}

export async function puebla(c) {
  const color = ropa(c), usar = [], sectores = [], g = gradas(c, color, c.id === "spa" ? 15000 : 13000), depie = [...g.depie];
  const z = c.id === "spa" ? await campas(c, depie, color, 24) : null;
  if (!await c.respira()) return null;
  const v = await valla(c, color, 4200); depie.push(...v, ...(c.paseantes ?? []).map(([x, y, zz, a]) => yo(x, y, zz, a, 0.92 + 0.16 * c.rnd(), color(x, zz))));
  for (const [lista, sentada] of [[g.sentados, true], [depie, false]]) {
    if (!lista.length) continue;
    const mat = materialGente(c.U.uTime), cerca = persona(sentada), lejos = silueta(sentada);
    mat.userData.hombro = (sentada ? 0.42 : 0.84) + 0.54; usar.push(mat, cerca, lejos);
    sectores.push({ sec: new Sectores("publico-hd", lista, [{ geo: cerca, mat, tintable: true }], [{ geo: lejos, mat, tintable: true, sinSombra: true }], 24, { lado: 26, minPx: 2.2, soloVista: sentada, aRatos: 10 }), arbol: false });
  }
  if (z) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }); usar.push(mat);
    for (const [k, f] of [["coche", VEHICULO], ["caravana", CARAVANA], ["tienda", TIENDA], ["carpa", CARPA], ["camion", CAMION]]) {
      if (!z.L[k].length) continue;
      const geo = f(); usar.push(geo);
      sectores.push({ sec: new Sectores("campa-hd", z.L[k], [{ geo, mat, tintable: true }], null, 0, { lado: 120, minPx: 3, aRatos: 10 }), arbol: false });
    }
  }
  return { sectores, usar, mallas: [], datos: { plazas: g.plazas, sentados: g.sentados.length, depie: depie.length, valla: v.length, campas: z?.sitios ?? 0, coches: z?.L.coche.length ?? 0 } };
}
