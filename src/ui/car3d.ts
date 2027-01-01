// @ts-nocheck
// El monoplaza en 3D y su librea: geometría, textura de la decoración (dibujo y patrocinadores de cada equipo) y
// materiales. Lo usan el mapa 3D de la sesión (map3d.ts) y la vista previa del creador de equipo.
import { getSharedDracoGltfLoader } from "./draco";
import { jsonConReintentos } from "./reintentos";
export { createDracoGltfLoader, getSharedDracoGltfLoader } from "./draco";
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { BRANDS, FONT, LIV_STYLES } from "./livery";
import { REAL_LIVERIES, VINILOS, pintarAlas, pintarVinilos } from "./libreasReales";
export { BRANDS, FONT, LIV_STYLES, LIV_NAMES } from "./livery";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));


// ------------------------------------------------------------------ coche
// color de vértice: r = cuánto color del equipo, g = gris fijo, b = luz roja trasera
// color de vértice: r = cuánto color del equipo, g = gris fijo (−1 = luz roja trasera), b = cuánto del segundo color del equipo
const TEAM = [1, 0, 0], TEAM2 = [0.94, 0.01, 0], BLACK = [0, 0.04, 0], WHITE = [0, 0.85, 0], RED = [0, -1, 0];
const ACC = [0, 0, 1]; // línea de la decoración: el segundo color del equipo
// En el casco se guardan las coordenadas locales en el atributo de color. La
// componente verde queda entre 1,6 y 2,4. El valor 5 identifica la cámara en T.
const HELM = [0, 2, 0], TCAM = [0, 5, 0];
function prepararCasco(g, recuperarVisera) {
  // El exportador del GLB guarda la visera en la malla de carbono. Reconocer
  // solo triángulos completos sobre el elipsoide del casco para girarlos con él.
  const p = g.attributes.position, color = g.attributes.color;
  const caja = new THREE.Box3(), local = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if (color.getY(i) === HELM[1]) caja.expandByPoint(local.fromBufferAttribute(p, i));
  }
  if (caja.isEmpty()) return g;
  const centro = caja.getCenter(new THREE.Vector3()), radios = caja.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  if (Math.min(radios.x, radios.y, radios.z) <= 0) return g;
  const coord = i => local.fromBufferAttribute(p, i).sub(centro).divide(radios);
  const enVisera = i => coord(i).x > 0 && Math.abs(local.lengthSq() - 1) < 0.02;
  for (let i = 0; i < p.count; i += 3) {
    if (color.getY(i) !== HELM[1] &&
        !(recuperarVisera && color.getY(i) === Math.fround(BLACK[1]) && enVisera(i) && enVisera(i + 1) && enVisera(i + 2))) continue;
    for (let j = i; j < i + 3; j++) {
      coord(j);
      color.setXYZ(j, 0.5 + 0.5 * local.x, 2 + 0.4 * local.y, 0.5 + 0.5 * local.z);
      // Perfilar la mentonera sin añadir vértices ni mover el centro de giro.
      const menton = Math.max(0, local.x) * Math.max(0, 1 - Math.abs(local.y + 0.52) * 2.4);
      p.setX(j, p.getX(j) + radios.x * 0.22 * menton);
      local.divide(radios).normalize();
      g.attributes.normal.setXYZ(j, local.x, local.y, local.z);
    }
  }
  g.userData.helmPivot = centro.toArray();
  return g;
}
// equipos con pintura satinada/mate (el resto usa acabado metálico brillante)
export const MATTE_TEAMS = new Set(["redbull", "haas", "audi", "cadillac"]);
// segundo color de cada equipo (para la línea del costado y un plano del alerón); el resto usa un gris claro
export const SECOND = { mercedes: "#16181c", ferrari: "#f4f4f4", redbull: "#f0c020", mclaren: "#16181c", racingbulls: "#f4f4f4", alpine: "#f078b4", haas: "#d8242c", audi: "#c4c8cc", williams: "#f4f4f4", astonmartin: "#cfe22a", cadillac: "#16181c" };
export function collect() {
  const pos = [], nor = [], col = [], prt = [];
  return {
    /** Pieza a la que pertenece lo que se añade (1 = alerón delantero, que se puede romper o cambiar). */
    part: 0,
    add(g, c) {
      const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals();
      const p = n.attributes.position.array, qn = n.attributes.normal.array;
      for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(qn[i], qn[i + 1], qn[i + 2]); col.push(c[0], c[1], c[2]); prt.push(this.part); }
    },
    /** Con sus propias normales (superficies redondas: tubos, esferas, tornos) y un solo color. */
    keep(g, c) {
      const n = g.index ? g.toNonIndexed() : g, cl = new Float32Array(n.attributes.position.count * 3);
      for (let i = 0; i < cl.length; i += 3) cl.set(c, i);
      n.setAttribute("color", new THREE.BufferAttribute(cl, 3)); this.raw(n);
    },
    /** Geometría ya sin índices, con sus normales y colores de vértice. */
    raw(g) {
      const p = g.attributes.position.array, qn = g.attributes.normal.array, cc = g.attributes.color.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(qn[i]); col.push(cc[i]); }
      for (let i = 0; i < p.length; i += 3) prt.push(this.part);
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute("aPart", new THREE.Float32BufferAttribute(prt, 1));
      return g;
    },
  };
}
/**
 * Piel tendida entre anillos de puntos [x, y, z] (todos con el mismo número de puntos): carrocería, alerones…
 * col(u, r) da el color del punto u (0..1 alrededor del anillo) del anillo r. Las aristas vivas (borde de salida
 * de un alerón, tapas) se quedan vivas y el resto se sombrea suave.
 */
export function skin(c, rings, col, crease = 0.75) {
  const R = rings.length, N = rings[0].length, pos = [], colr = [], idx = [];
  for (let r = 0; r < R; r++) for (let j = 0; j < N; j++) { pos.push(...rings[r][j]); colr.push(...col(j / N, r, rings[r][j])); }
  for (let r = 0; r < R - 1; r++) for (let j = 0; j < N; j++) {
    const a = r * N + j, b = r * N + ((j + 1) % N), d = a + N, e = b + N;
    idx.push(a, b, d, b, e, d);
  }
  for (const r of [0, R - 1]) {
    const cI = pos.length / 3, m = [0, 0, 0];
    for (const p of rings[r]) { m[0] += p[0] / N; m[1] += p[1] / N; m[2] += p[2] / N; }
    pos.push(...m); colr.push(...col(0.5, r, m));
    for (let j = 0; j < N; j++) idx.push(cI, r * N + j, r * N + ((j + 1) % N));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  c.raw(toCreasedNormals(g, crease));
}
// Monoplaza genérico con las formas de los coches de 2026 (x hacia delante, y arriba, z a la derecha; metros): morro
// largo y bajo que se apoya en el alerón, piloto adelantado, pontones de boca alta que caen hacia atrás, aleta
// triangular y alerón trasero de tres planos. hi = malla fina (de cerca); si no, una ligera para verlo de lejos.
export function carGeometry(hi, piloto = true) {
  const c = collect(), DEG = Math.PI / 180;
  const NA = hi ? 36 : 14, PER = hi ? 4 : 1; // puntos alrededor de cada sección y secciones intermedias por tramo
  /** Caja que se estrecha hacia delante (f) o hacia atrás (r): [escala alto, escala ancho, desplazamiento en alto]. */
  const part = (lx, ly, lz, x, y, z, colr, f, r) => {
    const g = new THREE.BoxGeometry(lx, ly, lz), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = p.getX(i) > 0 ? f : r;
      if (s) { p.setY(i, p.getY(i) * s[0] + (s[2] || 0)); p.setZ(i, p.getZ(i) * s[1]); }
    }
    c.add(g.translate(x, y, z), colr);
  };
  /** Brazo de sección aplanada entre dos puntos (suspensión, soportes). */
  const strut = (a, b, t, colr) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(t * 0.75, t * 0.75, len, hi ? 10 : 5, 1).rotateZ(Math.PI / 2).scale(1, 0.4, 1);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize())));
    c.keep(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), colr);
  };
  const tube = (pts, rad, colr, closed = false) => c.keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), hi ? 56 : 16, rad, hi ? 12 : 6, closed), colr);
  const ball = (rx, ry, rz, x, y, z, colr) => c.keep(new THREE.SphereGeometry(1, hi ? 20 : 8, hi ? 14 : 6).scale(rx, ry, rz).translate(x, y, z), colr);
  /** Secciones intermedias suaves (Catmull-Rom) entre las que se dan a mano. */
  const resample = (secs, per = PER) => {
    if (per <= 1) return secs;
    const m = secs.length, at = (i) => secs[clamp(i, 0, m - 1)], out = [];
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < per; k++) {
      const t = k / per;
      out.push(at(i).map((p1, j) => { const p0 = at(i - 1)[j], p2 = at(i + 1)[j], p3 = at(i + 2)[j]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }));
    }
    out.push(secs[m - 1]);
    return out;
  };
  /** Sección de carrocería: superelipse con distinto alto por arriba (hT) y por abajo (hB). */
  const sec = (x, yc, zc, hw, hT, hB, e = 2.6, N = NA) => {
    const ring = [];
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2, cy = Math.cos(a), sz = Math.sin(a);
      const k = Math.pow(Math.pow(Math.abs(cy), e) + Math.pow(Math.abs(sz), e), -1 / e);
      ring.push([x, yc + (cy >= 0 ? hT : hB) * cy * k, zc + hw * sz * k]);
    }
    return ring;
  };
  const deg = (u) => { const a = u * 360; return a > 180 ? 360 - a : a; }; // 0 = arriba, 180 = abajo
  // decoración: arriba el color del equipo, una línea del segundo color a lo largo del coche, un tono más
  // oscuro por debajo y fibra de carbono vista en los bajos y en la zaga
  const livery = (a, x) => {
    const band = 72;
    if (a > 128 || (x < -0.9 && a > 98)) return BLACK;
    return a < band - 8 ? TEAM : a < band + 6 ? ACC : TEAM2;
  };
  /** Perfil de ala (cuerda 1 hacia atrás) y ala tendida entre estaciones [z, x del borde de ataque, y, cuerda, ángulo]. */
  const FOIL0 = [[0, 0], [0.04, 0.05], [0.22, 0.085], [0.52, 0.07], [0.82, 0.03], [1, 0], [0.82, -0.012], [0.52, -0.022], [0.22, -0.028], [0.04, -0.025]];
  const FOIL = hi ? [[0, 0], [0.012, 0.028], [0.04, 0.05], [0.11, 0.072], [0.22, 0.085], [0.37, 0.082], [0.52, 0.07], [0.68, 0.052], [0.82, 0.03], [0.93, 0.012], [1, 0],
    [0.93, -0.006], [0.82, -0.012], [0.68, -0.018], [0.52, -0.022], [0.37, -0.026], [0.22, -0.028], [0.11, -0.028], [0.04, -0.025], [0.012, -0.016]] : FOIL0;
  const wing = (st, colr) => skin(c, resample(st, hi ? 3 : 1).map(([z, x0, y0, ch, th]) => FOIL.map(([px, py]) => [x0 - px * ch * Math.cos(th), y0 + px * ch * Math.sin(th) + py * ch, z])), () => colr, 0.9);
  /** Chapa recortada: contorno en el plano x-y (a la altura z) o en planta x-z (a la altura y). round redondea las esquinas. */
  const outline = (pts, round) => new THREE.Shape(hi && round ? new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "catmullrom", round).getPoints(pts.length * 7).map((p) => new THREE.Vector2(p.x, p.y)) : pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const slab = (pts, t, round) => new THREE.ExtrudeGeometry(outline(pts, round), hi ? { depth: t * 0.6, bevelEnabled: true, bevelThickness: t * 0.2, bevelSize: t * 0.2, bevelSegments: 1 } : { depth: t, bevelEnabled: false });
  const plate = (pts, z, t, colr, round = 0) => c.add(slab(pts, t, round).translate(0, 0, z - (hi ? t * 0.3 : t / 2)), colr);
  const plateXZ = (pts, y, t, colr, round = 0) => c.add(slab(pts, t, round).rotateX(Math.PI / 2).translate(0, y + t, 0), colr);

  // casco: [x, y del centro, medio ancho, alto por arriba, alto por abajo]
  const spine = [[3.05, 0.15, 0.07, 0.03, 0.03], [2.9, 0.165, 0.1, 0.045, 0.04], [2.6, 0.2, 0.125, 0.06, 0.05], [2.2, 0.27, 0.15, 0.085, 0.07], [1.8, 0.37, 0.19, 0.15, 0.13],
    [1.4, 0.43, 0.25, 0.19, 0.18], [1.0, 0.46, 0.31, 0.22, 0.22], [0.6, 0.47, 0.37, 0.23, 0.26], [0.2, 0.48, 0.4, 0.24, 0.29], [-0.1, 0.5, 0.39, 0.3, 0.3],
    [-0.5, 0.52, 0.34, 0.33, 0.31], [-1.0, 0.5, 0.27, 0.3, 0.28], [-1.5, 0.45, 0.2, 0.24, 0.22], [-2.0, 0.4, 0.13, 0.17, 0.15], [-2.4, 0.37, 0.07, 0.1, 0.08]];
  // el hueco del habitáculo va en negro
  skin(c, resample(spine).map((q) => sec(q[0], q[1], 0, q[2], q[3], q[4])), (u, r, p) => (p[0] > 0.24 && p[0] < 1.04 && deg(u) < 42 - 55 * Math.abs(p[0] - 0.64) ** 2 ? BLACK : livery(deg(u), p[0])));
  // borde acolchado del habitáculo
  if (hi) tube([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => { const a = (k / 12) * Math.PI * 2, x = 0.62 + 0.44 * Math.cos(a); return [x, 0.705 - 0.03 * Math.cos(a) + 0.012, 0.215 * Math.sin(a)]; }), 0.024, BLACK, true);
  for (const s of [1, -1]) {
    // pontón: boca apaisada y alta, vientre recogido (se ve el suelo por debajo) y lomo que baja hasta el suelo
    const pod = [[0.72, 0.56, 0.52, 0.25, 0.085, 0.09], [0.66, 0.555, 0.52, 0.275, 0.1, 0.11], [0.35, 0.5, 0.53, 0.3, 0.15, 0.2], [-0.2, 0.43, 0.52, 0.3, 0.17, 0.2], [-0.8, 0.33, 0.45, 0.26, 0.14, 0.14], [-1.3, 0.24, 0.36, 0.18, 0.08, 0.07], [-1.7, 0.19, 0.28, 0.08, 0.04, 0.04]];
    skin(c, [pod[0], ...resample(pod.slice(1))].map((q) => sec(q[0], q[1], q[2] * s, q[3], q[4], q[5], 3.4, hi ? 28 : 12)), (u, r, p) => (r === 0 ? BLACK : livery(deg(u), p[0])));
    // deflectores tras la rueda delantera y aleta del borde del suelo
    plate([[1.36, 0.1], [1.36, 0.4], [1.0, 0.44], [0.9, 0.1]], 0.5 * s, 0.02, BLACK, 0.15);
    plate([[1.2, 0.1], [1.2, 0.3], [0.95, 0.3], [0.9, 0.1]], 0.66 * s, 0.018, BLACK, 0.15);
    plate([[0.9, 0.09], [0.86, 0.16], [-1.1, 0.14], [-1.2, 0.09]], 0.8 * s, 0.018, BLACK);
  }
  // toma de aire sobre el piloto, cámara de tele y aleta triangular de la tapa del motor
  const box = [[0.0, 0.98, 0.115, 0.11, 0.1], [-0.06, 0.985, 0.13, 0.12, 0.11], [-0.4, 0.99, 0.13, 0.11, 0.13], [-0.9, 0.9, 0.1, 0.09, 0.15], [-1.5, 0.74, 0.05, 0.05, 0.1]];
  skin(c, [box[0], ...resample(box.slice(1))].map((q) => sec(q[0], q[1], 0, q[2], q[3], q[4], 2.2, hi ? 24 : 10)), (u, r) => (r === 0 ? BLACK : TEAM));
  part(0.06, 0.09, 0.03, -0.3, 1.13, 0, BLACK);
  wing([-0.17, 0, 0.17].map((z) => [z, -0.18, 1.18, 0.24, 0]), TCAM); // cámara en T (negra piloto 1 / amarilla flúor piloto 2)
  plate([[-0.75, 0.6], [-0.6, 1.07], [-1.0, 1.05], [-1.82, 0.84], [-1.97, 0.5]], 0, 0.03, TEAM, 0.08);
  // fondo plano (con su forma en planta), difusor y estructura trasera con el escape y la luz de lluvia
  plateXZ([[1.78, 0.2], [1.3, 0.52], [1.0, 0.79], [-1.15, 0.8], [-1.32, 0.6], [-2.1, 0.56], [-2.1, -0.56], [-1.32, -0.6], [-1.15, -0.8], [1.0, -0.79], [1.3, -0.52], [1.78, -0.2]], 0.06, 0.035, BLACK, 0.12);
  part(0.7, 0.2, 1.1, -2.0, 0.17, 0, BLACK, [0.2, 1, -0.08], [1, 1]);
  for (const z of [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42]) plate([[-1.7, 0.08], [-2.34, 0.1], [-2.34, 0.27]], z, 0.014, BLACK); // aletas del difusor
  c.keep(new THREE.CylinderGeometry(0.07, 0.085, 0.5, hi ? 20 : 8).rotateZ(Math.PI / 2).translate(-2.4, 0.36, 0), BLACK);
  c.keep(new THREE.CylinderGeometry(0.05, 0.05, 0.22, hi ? 16 : 6, 1, true).rotateZ(Math.PI / 2).translate(-2.3, 0.5, 0), [0, 0.3, 0]);
  part(0.05, 0.11, 0.13, -2.67, 0.36, 0, RED);
  // habitáculo: casco del piloto con su visera espejo, halo y retrovisores
  if (piloto) {
    const casco = new THREE.SphereGeometry(0.135, hi ? 28 : 12, hi ? 20 : 8).toNonIndexed();
    c.keep(casco.translate(0.5, 0.79, 0), HELM);
  }
  tube([[-0.46, 0.62, 0.275], [-0.3, 0.77, 0.295], [-0.12, 0.875, 0.305], [0.2, 0.925, 0.305], [0.45, 0.93, 0.3], [0.68, 0.915, 0.265], [0.85, 0.88, 0.2], [0.98, 0.845, 0.1], [1.05, 0.82, 0], [0.98, 0.845, -0.1], [0.85, 0.88, -0.2], [0.68, 0.915, -0.265], [0.45, 0.93, -0.3], [0.2, 0.925, -0.305], [-0.12, 0.875, -0.305], [-0.3, 0.77, -0.295], [-0.46, 0.62, -0.275]], 0.04, TEAM2);
  tube([[1.05, 0.82, 0], [1.14, 0.75, 0], [1.24, 0.64, 0], [1.3, 0.57, 0]], 0.03, TEAM2);
  for (const s of [1, -1]) {
    ball(0.05, 0.05, 0.11, 0.95, 0.74, 0.66 * s, TEAM); ball(0.012, 0.042, 0.095, 0.915, 0.74, 0.66 * s, [0, 0.5, 0]);
    strut([0.95, 0.66, 0.36 * s], [0.95, 0.73, 0.58 * s], 0.025, BLACK);
  }
  if (hi) { c.keep(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6).translate(1.9, 0.63, 0), BLACK); c.keep(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6).translate(2.3, 0.4, 0.05), BLACK); } // antena y pitot
  c.part = 1;
  // alerón delantero: plano principal en V de lado a lado (el morro se apoya en él), tres flaps por lado y derivas con su aleta
  const fwX = (z) => 3.0 - 0.3 * Math.abs(z) / 0.95, fwY = (z) => 0.085 + 0.025 * Math.abs(z) / 0.95;
  wing([-0.95, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.95].map((z) => [z, fwX(z), fwY(z), 0.3, 4 * DEG]), TEAM);
  for (const s of [1, -1]) {
    wing([0.13, 0.4, 0.66, 0.93].map((z) => [z * s, fwX(z) - 0.24, fwY(z) + 0.045, 0.19, 13 * DEG]), TEAM2);
    wing([0.15, 0.42, 0.67, 0.93].map((z) => [z * s, fwX(z) - 0.39, fwY(z) + 0.095, 0.17, 22 * DEG]), BLACK);
    wing([0.17, 0.43, 0.68, 0.93].map((z) => [z * s, fwX(z) - 0.52, fwY(z) + 0.16, 0.15, 32 * DEG]), ACC);
    plate([[2.76, 0.05], [2.74, 0.19], [2.5, 0.32], [2.2, 0.39], [2.02, 0.39], [2.02, 0.05]], 0.945 * s, 0.02, TEAM, 0.12);
    wing([0.95, 1.0, 1.03].map((z) => [z * s, 2.55, 0.24, 0.34, 6 * DEG]), TEAM);  // aleta exterior de la deriva
    part(0.6, 0.016, 0.09, 2.36, 0.055, 0.99 * s, BLACK);
  }
  c.part = 0;
  // alerón trasero: plano principal fijo y dos planos superiores móviles (aPart = 2, DRS/MO) entre las dos derivas
  const spoon = (z) => 0.035 * (1 - (z / 0.6) ** 2);
  const span = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6];
  wing(span.map((z) => [z, -1.98, 0.81 - spoon(z), 0.38, 8 * DEG]), BLACK);
  c.part = 2;
  wing(span.map((z) => [z, -2.34, 0.865 - spoon(z) * 0.6, 0.2, 24 * DEG]), BLACK);
  wing(span.map((z) => [z, -2.5, 0.935 - spoon(z) * 0.3, 0.13, 38 * DEG]), TEAM);
  c.part = 0;
  if (hi) c.keep(new THREE.CapsuleGeometry(0.03, 0.2, 4, 10).rotateZ(Math.PI / 2).translate(-2.2, 0.9, 0), BLACK); // actuador del ala
  for (const s of [1, -1]) {
    plate([[-1.9, 0.56], [-1.88, 0.99], [-2.62, 1.04], [-2.66, 0.6], [-2.46, 0.3], [-2.22, 0.3]], 0.61 * s, 0.02, TEAM, 0.1);
    plate([[-1.84, 0.42], [-2.02, 0.81], [-2.15, 0.81], [-2.0, 0.42]], 0.07 * s, 0.02, BLACK, 0.1);
  }
  // suspensión: dos triángulos por rueda, tirante, barra de dirección o palier, y el portamanguetas con su conducto de freno
  for (const s of [1, -1]) {
    const fw = [1.8, 0.36, 0.7 * s], rw = [-1.7, 0.36, 0.68 * s];
    for (const y of [0.47, 0.27]) {
      strut([2.15, y - 0.06, 0.15 * s], [fw[0], y - 0.01, fw[2]], 0.035, BLACK); strut([1.35, y + 0.02, 0.24 * s], [fw[0], y - 0.01, fw[2]], 0.035, BLACK);
      strut([-1.25, y - 0.02, 0.22 * s], [rw[0], y - 0.03, rw[2]], 0.035, BLACK); strut([-2.05, y - 0.06, 0.12 * s], [rw[0], y - 0.03, rw[2]], 0.035, BLACK);
    }
    strut([1.6, 0.36, 0.2 * s], [1.72, 0.38, fw[2]], 0.025, BLACK);
    strut([1.75, 0.5, 0.2 * s], [1.8, 0.24, 0.62 * s], 0.03, BLACK);
    strut([-1.7, 0.36, 0.16 * s], rw, 0.045, BLACK);
    for (const w of [fw, rw]) c.keep(new THREE.CylinderGeometry(0.2, 0.2, 0.12, hi ? 24 : 8).rotateX(Math.PI / 2).translate(w[0], 0.36, w[2] - 0.05 * s), [0, 0.03, 0]);
  }
  const geo = c.done();
  return piloto ? prepararCasco(geo, false) : geo;
}
/** Trozo del coche que se arranca en un golpe, sacado de su propia malla: el alerón delantero o el trasero. */
export function piezaCoche(coche, cual) {
  const { position: p, normal: n, color: c, aPart: a } = coche.attributes, idx = coche.index, total = idx ? idx.count : p.count;
  const pos = [], nor = [], col = [], prt = [];
  for (let i = 0; i < total; i += 3) {
    const v = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
    // el corte del trasero es el mismo que hace el sombreador en el coche
    if (!v.every((j) => (cual === "morro" ? a.getX(j) > 0.5 && a.getX(j) < 1.5 : p.getX(j) < -1.86 && p.getY(j) > 0.52))) continue;
    for (const j of v) {
      pos.push(p.getX(j), p.getY(j), p.getZ(j)); nor.push(n.getX(j), n.getY(j), n.getZ(j));
      col.push(c.getX(j), c.getY(j), c.getZ(j)); prt.push(a.getX(j));
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [nombre, d, t] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["aPart", prt, 1]]) g.setAttribute(nombre, new THREE.Float32BufferAttribute(d, t));
  return g;
}
/**
 * Coche mínimo (unos 300 triángulos, ruedas incluidas) para la vista general, donde cada coche ocupa unos pocos
 * píxeles: casco, pontones, tapa del motor, casco del piloto, alerones, fondo y cuatro ruedas negras. La librea sale
 * igual que en los otros (se proyecta según la forma).
 */
export function carMinGeometry() {
  const c = collect();
  const box = (lx, ly, lz, x, y, z, colr, back = null) => {
    const g = new THREE.BoxGeometry(lx, ly, lz), p = g.attributes.position;
    if (back) for (let i = 0; i < p.count; i++) if (p.getX(i) < 0) { p.setY(i, p.getY(i) * back[0] + back[2]); p.setZ(i, p.getZ(i) * back[1]); }
    c.add(g.translate(x, y, z), colr);
  };
  // casco: seis puntos por sección y siete secciones, del morro a la caja de cambios
  const sec = (x, yc, hw, hT, hB) => [[x, yc + hT, 0], [x, yc + hT * 0.55, hw], [x, yc - hB * 0.6, hw * 0.9], [x, yc - hB, 0], [x, yc - hB * 0.6, -hw * 0.9], [x, yc + hT * 0.55, -hw]];
  const spine = [[3.05, 0.15, 0.07, 0.03, 0.03], [2.2, 0.27, 0.15, 0.085, 0.07], [1.4, 0.43, 0.25, 0.19, 0.18], [0.6, 0.47, 0.37, 0.23, 0.26], [-0.1, 0.5, 0.39, 0.3, 0.3], [-1.0, 0.5, 0.27, 0.3, 0.28], [-2.4, 0.37, 0.07, 0.1, 0.08]];
  skin(c, spine.map((q) => sec(q[0], q[1], q[2], q[3], q[4])), (u) => (u > 0.3 && u < 0.7 ? [0, 0.04, 0] : [1, 0, 0]), 0.6);
  for (const s of [1, -1]) box(2.2, 0.32, 0.36, -0.4, 0.38, 0.55 * s, [1, 0, 0], [0.5, 0.7, -0.1]); // pontones
  box(1.6, 0.34, 0.26, -0.6, 0.88, 0, [1, 0, 0], [0.4, 0.5, -0.12]); // tapa del motor
  box(0.26, 0.24, 0.24, 0.5, 0.79, 0, HELM); // casco del piloto
  box(4.2, 0.04, 1.5, -0.15, 0.06, 0, [0, 0.04, 0]); // fondo
  box(0.5, 0.26, 1.24, -2.35, 0.9, 0, [0, 0.04, 0]); // alerón trasero
  c.part = 1;
  box(0.34, 0.05, 1.95, 2.85, 0.1, 0, [1, 0, 0]); // alerón delantero (el que se rompe)
  c.part = 0;
  for (const [x, z] of [[1.8, 0.83], [1.8, -0.83], [-1.7, 0.82], [-1.7, -0.82]]) c.add(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 8).rotateX(Math.PI / 2).translate(x, 0.36, z), [0, 0.05, 0]);
  return c.done();
}
/** Rueda: neumático de flanco abombado, llanta de radios (de cerca) con disco de freno y banda del compuesto. */
export function wheelGeometry(hi) {
  const c = collect(), SEG = hi ? 40 : 16; // r = color del compuesto, g = gris fijo (−1 = disco de freno), b = metal
  const prof = (hi ? [[0.205, -0.165], [0.24, -0.172], [0.285, -0.176], [0.315, -0.172], [0.337, -0.16], [0.351, -0.14], [0.358, -0.115], [0.36, -0.07], [0.36, 0.07], [0.358, 0.115], [0.351, 0.14], [0.337, 0.16], [0.315, 0.172], [0.285, 0.176], [0.24, 0.172], [0.205, 0.165]]
    : [[0.2, -0.168], [0.295, -0.172], [0.34, -0.155], [0.36, -0.1], [0.36, 0.1], [0.34, 0.155], [0.295, 0.172], [0.2, 0.168]]).map(([r, a]) => new THREE.Vector2(r, a));
  c.keep(new THREE.LatheGeometry(prof, SEG).rotateX(Math.PI / 2), [0, 0.05, 0]);
  for (const sz of [1, -1]) {
    const face = (g) => (sz < 0 ? g.rotateY(Math.PI) : g);
    const aro = (r0, r1, z, color) => c.keep(face(new THREE.RingGeometry(r0, r1, SEG)).translate(0, 0, sz * z), color);
    aro(0.246, 0.302, 0.1765, [1, 0, 0]);
    if (hi) {
      // Labio mecanizado, garganta oscura y disco visible entre los radios.
      aro(0.19, 0.218, 0.171, [0, 0.32, 0.72]);
      aro(0.218, 0.226, 0.172, [0, 0.71, 0.68]);
      aro(0.072, 0.192, 0.14, [0, -1, 0]);
      const metal = [0, 0.46, 0.62];
      // Seis pares de radios que nacen juntos en el buje y se abren al llegar al aro.
      for (let k = 0; k < 6; k++) for (const lado of [-1, 1]) {
        const radio = new THREE.BoxGeometry(1, 1, 1), p = radio.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const fuera = p.getX(i) > 0, cara = p.getZ(i) > 0;
          p.setXYZ(i, fuera ? 0.19 : 0.055,
            lado * (fuera ? 0.046 : 0.009) + p.getY(i) * (cara ? 0.014 : 0.024),
            (fuera ? 0.165 : 0.177) + (cara ? 0.006 : -0.012));
        }
        c.add(face(radio.rotateZ(k * Math.PI / 3)), metal);
      }
      const cilindro = (r, fondo, z, segmentos, tono) => {
        const pieza = new THREE.CylinderGeometry(r, r, fondo, segmentos).rotateX(Math.PI / 2);
        c.keep(face(pieza).translate(0, 0, sz * z), [0, tono, 0.65]);
      };
      cilindro(0.074, 0.026, 0.161, 16, 0.25);
      cilindro(0.052, 0.018, 0.182, 6, 0.75);
      cilindro(0.029, 0.006, 0.193, 12, 0.17);
    } else {
      aro(0.194, 0.226, 0.17, [0, 0.55, 1]);
      c.keep(face(new THREE.ConeGeometry(0.2, 0.022, SEG, 1, true).rotateX(Math.PI / 2)).translate(0, 0, sz * 0.166), [0, 0.085, 0]);
      c.keep(face(new THREE.CylinderGeometry(0.045, 0.055, 0.03, 6).rotateX(Math.PI / 2)).translate(0, 0, sz * 0.178), [0, 0.45, 1]);
    }
  }
  const g = c.done();
  g.setAttribute("aBrake", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  g.setAttribute("aWheelFx", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
// ------------------------------------------------------------------ libreas
// Cada equipo tiene su dibujo (sale de sus colores) y tres patrocinadores inventados, pintados en una lámina de 4 × 4
// casillas de 512 px. En cada casilla: el costado derecho, el izquierdo (los rótulos van en espejo para leerse bien) y la
// vista de arriba. El sombreador proyecta la casilla sobre la carrocería según hacia dónde mira cada punto.
const LIV_X0 = -2.8, LIV_X1 = 3.15, LIV_Y1 = 1.3, LIV_Z = 1.1;
/** Reparto de la vista en planta de las libreas detalladas: hasta dónde llega la franja fina y hasta dónde el dibujo. */
const PLANTA = { dentro: 0.2, fuera: 0.85 };
const LIV_STYLE = { mercedes: "degradado", ferrari: "bandas", redbull: "rayo", mclaren: "aguja", racingbulls: "ondas", alpine: "partido", haas: "bloques", audi: "chevron", williams: "rayas", astonmartin: "puntos", cadillac: "llama" };
const THIRD = { mercedes: "#c9ced6", ferrari: "#ffd400", redbull: "#d8242c", mclaren: "#3a7be8", racingbulls: "#d8242c", alpine: "#ffffff", haas: "#16181c", audi: "#16181c", williams: "#0a2342", astonmartin: "#16181c", cadillac: "#c8a24a" };
const liveryCanvasCache = new Map();
// Una celda por equipo. Pintura arriba y vinilos debajo en las libreas detalladas.
// En móvil la parrilla completa cabe en 2048 × 1536. El visor usa la resolución original.
export function planLibreas(teams, size) {
  const lista = teams.slice(0, 16);
  const equipos = [], dorsales = [];
  let mascara = 0, halos = 0;
  lista.forEach((t, i) => {
    const numeros = REAL_LIVERIES[t.id]?.numeros;
    if (!numeros || t.librea?.estilo || t.librea?.marcas?.length) return;
    equipos.push(i);
    mascara |= 1 << i;
    if (REAL_LIVERIES[t.id].haloPintado) halos |= 1 << i;
    dorsales.push(numeros.map((n, j) => String(t.pilotos?.[j]?.numero ?? n)));
  });
  const indice = id => lista.findIndex((t, i) => t.id === id && equipos.includes(i));
  const columnas = Math.max(1, Math.min(4, lista.length));
  const tile = !equipos.length ? size / 4 : lista.length <= 2 ? 1024 : size > 1024 ? 768 : 512;
  const ancho = columnas * tile, alto = Math.max(1, Math.ceil(lista.length / columnas)) * tile;
  return { ferrari: indice("ferrari"), mclaren: indice("mclaren"), equipos, dorsales, tile, ancho, columnas, mascara, halos, alto };
}
export function liveryTexture(teams, size = 2048) {
  const { ferrari, mclaren, equipos, dorsales, tile, ancho, columnas, mascara, halos, alto } = planLibreas(teams, size);
  function textura(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    t.userData.atlas = new THREE.Vector4(ferrari, mclaren, tile / ancho, tile / (2 * alto));
    t.userData.rejilla = new THREE.Vector4(columnas, tile / ancho, tile / alto, mascara);
    t.userData.halos = halos;
    return t;
  }
  const sig = size + "|" + dorsales.join(",") + "|" + teams.slice(0, 16).map((tm) => `${tm.id}:${tm.color}:${tm.librea?.estilo || ""}:${tm.librea?.color2 || ""}:${(tm.librea?.marcas || []).join(",")}`).join(";");
  const cachedCv = liveryCanvasCache.get(sig);
  if (cachedCv) return textura(cachedCv);
  const cv = document.createElement("canvas"); cv.width = ancho; cv.height = alto;
  const g = cv.getContext("2d", { willReadFrequently: true });
  const SX = tile / (LIV_X1 - LIV_X0), REG = [[0, tile * 0.375], [tile * 0.375, tile * 0.375], [tile * 0.75, tile * 0.25]]; // [fila, alto] de cada vista
  const lum = (hex) => { const c = new THREE.Color(hex); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; };
  teams.forEach((tm, ti) => {
    if (ti >= 16) return;
    const bloque = equipos.indexOf(ti);
    if (bloque >= 0) {
      g.save(); g.translate((ti % columnas) * tile, Math.floor(ti / columnas) * tile); g.scale(tile / 1024, tile / 1024);
      const sx = 1024 / (LIV_X1 - LIV_X0);
      const vista = (fila, alto, sy, origen, top, lado) => {
        g.save(); g.beginPath(); g.rect(0, fila, 1024, alto); g.clip();
        g.transform(sx, 0, 0, sy, -LIV_X0 * sx, origen);
        REAL_LIVERIES[tm.id].paint(g, top, lado);
        paintCarDetails(g, top, false);
        if (!top) pintarAlas(g, tm.id, lado > 0);
        g.restore();
      };
      vista(0, 192, -192 / LIV_Y1, 192, false, 1);
      vista(192, 192, -192 / LIV_Y1, 384, false, -1);
      // Planta: la mitad de las filas son para el morro y la tapa (|z| < 0,2) y el resto para pontones y alas.
      const { dentro, fuera } = PLANTA, fino = 32 / dentro, grueso = 32 / (fuera - dentro);
      vista(416, 64, fino, 448, true, 1);
      vista(480, 32, grueso, 480 - dentro * grueso, true, 1);
      vista(384, 32, grueso, 416 + dentro * grueso, true, 1);
      g.translate(0, 512);
      pintarVinilos(g, dorsales[bloque], tm.id);
      g.restore();
      return;
    }
    const ox = (ti % columnas) * tile, oy = Math.floor(ti / columnas) * tile;
    const c1 = tm.color, c2 = tm.librea?.color2 || SECOND[tm.id] || (lum(c1) > 0.5 ? "#1b1d22" : "#eef0f3"), c3 = THIRD[tm.id] || (lum(c1) > 0.5 ? "#16181c" : "#f4f4f4");
    let h = 0; for (const ch of String(tm.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const lv = tm.librea || {};
    const st = lv.estilo || LIV_STYLE[tm.id] || LIV_STYLES[h % LIV_STYLES.length];
    const spIdx = lv.marcas?.length === 3 ? lv.marcas.map((m) => m % BRANDS.length) : [0, 7, 11].map((d) => (ti * 5 + d) % BRANDS.length);
    const sp = spIdx.map((idx) => [idx, BRANDS[idx]]);
    // los equipos reales llevan la librea a imitación de la de verdad (salvo que el jugador le haya puesto otra)
    const real = !lv.estilo ? REAL_LIVERIES[tm.id] : null;
    for (let reg = 0; reg < 3; reg++) {
      const [ry, rh] = REG[reg], top = reg === 2, SY = top ? rh / (2 * LIV_Z) : rh / LIV_Y1;
      g.save();
      g.beginPath(); g.rect(ox, oy + ry, tile, rh); g.clip();
      // coordenadas del coche: x hacia delante; v = altura (costados) o lado (arriba)
      if (top) g.setTransform(SX, 0, 0, SY, ox - LIV_X0 * SX, oy + ry + rh / 2);
      else g.setTransform(SX, 0, 0, -SY, ox - LIV_X0 * SX, oy + ry + rh);
      if (real) real.paint(g, top, reg === 1 ? -1 : 1);
      else paintDesign(g, st, top, c1, c2, c3);
      paintCarDetails(g, top);
      g.restore();
      // patrocinadores: [marca, x, v, ancho, alto, estilo] (estilo 0: letras del color que contrasta; 1: en su recuadro)
      let fg = lum(c1) > 0.55 ? "#121418" : "#ffffff";
      const put = ([bi, b], x, v, w, hh, boxed) => {
        const px = ox + (x - LIV_X0) * SX, py = top ? oy + ry + rh / 2 + v * SY : oy + ry + rh - v * SY;
        if (real) {
          // en las libreas reales, letras sueltas del color que contrasta con lo que haya debajo (como los vinilos de verdad)
          boxed = false;
          const d = g.getImageData(Math.round(px - w * SX * 0.4), Math.round(py - 1), Math.max(1, Math.round(w * SX * 0.8)), 3).data;
          let L = 0; for (let k = 0; k < d.length; k += 4) L += 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
          fg = L / (d.length / 4) > 140 ? "#121418" : "#ffffff";
        }
        g.save(); g.translate(px, py); g.scale((reg === 1 ? -1 : 1) * SX / 100, SY / 100);
        if (top && v < -0.1) g.rotate(Math.PI); // el de la izquierda se lee desde la izquierda
        const W = w * 100, H = hh * 100, ic = boxed ? b[2] : fg, ms = H * 0.66;
        if (boxed) { g.fillStyle = b[1]; g.beginPath(); g.roundRect(-W / 2, -H / 2, W, H, H * 0.2); g.fill(); }
        g.font = `${boxed ? "" : "italic "}900 ${H * 0.8}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle";
        const tw = g.measureText(b[0]).width, gap = H * 0.16, k = Math.min(1, Math.max(0.35, (W * 0.9 - ms - gap) / Math.max(1, tw)));
        const tot = ms + gap + tw * k, x0 = -tot / 2;
        g.save(); g.translate(x0 + ms * 0.5, 0); drawBrandMark(g, bi, ms, ic, boxed ? b[1] : c1); g.restore();
        g.save(); g.translate(x0 + ms + gap, H * 0.04); g.scale(k, 1);
        if (!boxed) { g.lineWidth = H * 0.12; g.strokeStyle = fg === "#ffffff" ? "rgba(0,0,0,.45)" : "rgba(255,255,255,.4)"; g.strokeText(b[0], 0, 0); }
        g.fillStyle = ic; g.fillText(b[0], 0, 0);
        g.restore();
        g.restore();
      };
      if (!top) {
        put(sp[0], 0.0, 0.47, 1.15, 0.17, false);   // pontón
        put(sp[0], -2.28, 0.8, 0.62, 0.15, false);  // deriva del alerón trasero
        put(sp[1], 1.85, 0.3, 0.55, 0.085, true);   // morro
        put(sp[2], -0.85, 0.8, 0.42, 0.1, true);    // aleta de la tapa del motor
      } else {
        for (const z of [0.55, -0.55]) put(sp[0], -0.15, z, 0.9, 0.2, false); // lomo de los pontones
        put(sp[1], -0.9, 0, 0.85, 0.13, true);      // tapa del motor
        put(sp[2], 1.5, 0, 0.42, 0.1, true);        // morro, delante del dorsal
      }
    }
  });
  if (liveryCanvasCache.size >= 4 || ancho * alto > 2048 * 1024) liveryCanvasCache.clear();
  liveryCanvasCache.set(sig, cv);
  return textura(cv);
}
/** Juntas de carrocería y branquias de refrigeración sobre la librea. */
function paintCarDetails(g, top, branquias = true) {
  g.save();
  const line = (pts, w = 0.012, col = "rgba(0,0,0,.32)") => {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); pts.forEach(([x, v], i) => (i ? g.lineTo(x, v) : g.moveTo(x, v))); g.stroke();
  };
  if (!top) {
    // corte del morro, división de la tapa del motor y branquias laterales en el pontón
    line([[2.18, 0.14], [2.14, 0.36]]);
    if (branquias) line([[0.32, 0.34], [0.2, 0.68], [-0.45, 0.72], [-1.5, 0.56]]);
    line([[-0.4, 0.72], [-0.4, 1.06]]);
    if (branquias) for (let k = 0; k < 8; k++) {
      const x = 0.28 - k * 0.11;
      line([[x, 0.58], [x - 0.05, 0.64]], 0.015, "rgba(10,12,16,.5)");
      line([[x + 0.01, 0.58], [x - 0.04, 0.64]], 0.005, "rgba(255,255,255,.1)");
    }
  } else {
    for (const s of [1, -1]) {
      line([[2.18, 0.02 * s], [2.14, 0.14 * s]]);
      line([[0.45, 0.3 * s], [-0.25, 0.42 * s], [-1.45, 0.26 * s]]);
      if (branquias) for (let k = 0; k < 8; k++) {
        const x = 0.24 - k * 0.1;
        line([[x, 0.48 * s], [x - 0.05, 0.61 * s]], 0.016, "rgba(10,12,16,.48)");
      }
    }
  }
  g.restore();
}
/** Isotipo geométrico de cada una de las 16 marcas ficticias. */
function drawBrandMark(g, idx, s, fg, bg) {
  const r = s * 0.44;
  g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = Math.max(1.5, s * 0.14);
  g.lineJoin = "round"; g.lineCap = "round";
  switch (idx % 16) {
    case 0: g.beginPath(); g.moveTo(-r, -r * 0.7); g.lineTo(0, r * 0.8); g.lineTo(r, -r * 0.7); g.lineTo(r * 0.45, -r * 0.7); g.lineTo(0, r * 0.15); g.lineTo(-r * 0.45, -r * 0.7); g.closePath(); g.fill(); break;
    case 1: g.beginPath(); g.arc(0, 0, r * 0.85, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-r * 0.35, -r * 0.7); g.lineTo(-r * 0.35, r * 0.7); g.moveTo(-r * 0.3, 0); g.lineTo(r * 0.55, -r * 0.6); g.moveTo(-r * 0.3, 0); g.lineTo(r * 0.55, r * 0.6); g.stroke(); break;
    case 2: g.beginPath(); g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, r * 0.32, 0, Math.PI * 2); g.fill(); break;
    case 3: g.beginPath(); g.moveTo(-r, r * 0.75); g.lineTo(0, -r * 0.85); g.lineTo(r, r * 0.75); g.lineTo(r * 0.35, r * 0.75); g.lineTo(0, 0); g.lineTo(-r * 0.35, r * 0.75); g.closePath(); g.fill(); break;
    case 4: g.beginPath(); g.arc(0, 0, r * 0.82, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.ellipse(0, 0, r, r * 0.36, -0.45, 0, Math.PI * 2); g.stroke(); break;
    case 5: g.beginPath(); g.moveTo(r * 0.3, -r); g.lineTo(-r * 0.7, r * 0.1); g.lineTo(r * 0.05, r * 0.1); g.lineTo(-r * 0.3, r); g.lineTo(r * 0.7, -r * 0.1); g.lineTo(-r * 0.05, -r * 0.1); g.closePath(); g.fill(); break;
    case 6: for (const dx of [-r * 0.42, r * 0.18]) { g.beginPath(); g.moveTo(dx - r * 0.45, -r * 0.7); g.lineTo(dx + r * 0.35, 0); g.lineTo(dx - r * 0.45, r * 0.7); g.stroke(); } break;
    case 7: g.beginPath(); g.moveTo(-r, -r * 0.6); g.lineTo(r, -r * 0.6); g.lineTo(-r, r * 0.6); g.lineTo(r, r * 0.6); g.stroke(); break;
    case 8: g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.32, 0, Math.PI * 2); g.fill(); break;
    case 9: g.fillRect(-r, -r * 0.7, r * 2, r * 0.36); g.fillRect(-r * 0.7, -r * 0.18, r * 1.7, r * 0.36); g.fillRect(-r * 0.4, r * 0.34, r * 1.4, r * 0.36); break;
    case 10: g.beginPath(); g.arc(0, r * 0.25, r * 0.8, Math.PI, 0); g.stroke(); g.beginPath(); g.moveTo(0, r * 0.25); g.lineTo(r * 0.55, -r * 0.55); g.stroke(); g.beginPath(); g.arc(0, r * 0.25, r * 0.24, 0, Math.PI * 2); g.fill(); break;
    case 11: g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(-r * 0.4, -r, 0, 0); g.quadraticCurveTo(r * 0.4, r, r, 0); g.stroke(); break;
    case 12: g.beginPath(); g.moveTo(-r, -r * 0.6); g.lineTo(r, -r * 0.6); g.moveTo(0, -r * 0.6); g.lineTo(0, r * 0.85); g.stroke(); break;
    case 13: g.beginPath(); g.moveTo(-r, r * 0.6); g.lineTo(0, -r * 0.85); g.lineTo(r, r * 0.6); g.closePath(); g.stroke(); g.fillRect(-r * 0.45, r * 0.15, r * 0.9, r * 0.25); break;
    case 14: g.beginPath(); g.moveTo(-r * 0.8, -r * 0.8); g.lineTo(r * 0.8, r * 0.8); g.moveTo(r * 0.8, -r * 0.8); g.lineTo(-r * 0.8, r * 0.8); g.stroke(); break;
    default: g.beginPath(); g.arc(0, 0, r * 0.85, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.85, r * 0.85); g.stroke(); break;
  }
}
/** Dibujo de la librea en coordenadas del coche (x, v). En la vista de arriba v es el lado (simétrico). */
export function paintDesign(g, st, top, c1, c2, c3) {
  const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, v], i) => (i ? g.lineTo(x, v) : g.moveTo(x, v))); g.closePath(); g.fill(); };
  const both = (f) => { if (top) { f(1); f(-1); } else f(1); }; // arriba se repite en los dos lados
  const V = (y, z, s) => (top ? z * s : y); // altura en el costado o lado arriba
  g.fillStyle = c1; g.fillRect(-4, -2, 8, 4);
  switch (st) {
    case "degradado": {
      const gr = g.createLinearGradient(1.4, 0, -1.8, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.fillRect(-4, -2, 8, 4);
      both((s) => poly([[3.2, V(0.33, 0.05, s)], [3.2, V(0.37, 0.08, s)], [-2.9, V(0.66, 0.52, s)], [-2.9, V(0.6, 0.46, s)]], c3));
      break;
    }
    case "bandas":
      both((s) => { poly([[-4, V(0.27, 0.15, s)], [4, V(0.27, 0.15, s)], [4, V(0.33, 0.21, s)], [-4, V(0.33, 0.21, s)]], c2);
        poly([[-4, V(0.355, 0.24, s)], [4, V(0.355, 0.24, s)], [4, V(0.375, 0.26, s)], [-4, V(0.375, 0.26, s)]], c3); });
      if (!top) poly([[-1.6, 1.4], [-2.9, 1.4], [-2.9, 0.55], [-1.9, 0.55]], c2);
      break;
    case "rayo":
      both((s) => { const pts = [], n = 9;
        for (let k = 0; k <= n; k++) { const x = 3.1 - (k / n) * 5.9; pts.push([x, V(k % 2 ? 0.62 : 0.4, k % 2 ? 0.55 : 0.2, s)]); }
        for (let k = n; k >= 0; k--) { const x = 3.1 - (k / n) * 5.9 - 0.25; pts.push([x, V(k % 2 ? 0.52 : 0.3, k % 2 ? 0.45 : 0.1, s)]); }
        poly(pts, c2); });
      if (!top) poly([[-2.9, 1.4], [-1.5, 1.4], [-1.9, 0.7], [-2.9, 0.75]], c3);
      break;
    case "aguja": {
      const pts = [];
      for (let k = 0; k <= 20; k++) { const v = top ? -1.2 + 2.4 * k / 20 : -0.1 + 1.5 * k / 20; pts.push([-0.3 + (top ? 1.3 * Math.abs(v) : 1.0 * Math.abs(v - 0.55)), v]); }
      poly([[-4, pts[0][1]], ...pts, [-4, pts[20][1]]], c2);
      both((s) => poly([[3.2, V(0.42, 0.0, s)], [-0.2, V(0.56, 0.05, s)], [-0.2, V(0.6, 0.09, s)], [3.2, V(0.46, 0.03, s)]], c3));
      break;
    }
    case "ondas":
      both((s) => { const a = [], b = [];
        for (let k = 0; k <= 40; k++) { const x = 3.2 - k * 6.2 / 40, w = 0.09 * Math.sin(x * 2.3); a.push([x, V(0.5 + w, 0.32 + w, s)]); b.unshift([x, V(0.38 + w, 0.2 + w, s)]); }
        poly([...a, ...b], c2);
        const d = a.map(([x, v]) => [x, v + (top ? 0.06 * s : 0.06)]), e = a.map(([x, v]) => [x, v + (top ? 0.03 * s : 0.03)]).reverse();
        poly([...d, ...e], c3); });
      break;
    case "partido":
      if (!top) { poly([[3.2, -1], [3.2, 0.24], [-2.9, 0.78], [-2.9, -1]], c2); poly([[3.2, 0.24], [3.2, 0.28], [-2.9, 0.82], [-2.9, 0.78]], c3); }
      else both((s) => { poly([[3.2, 0.3 * s], [-2.9, 0.18 * s], [-2.9, 1.3 * s], [3.2, 1.3 * s]], c2); poly([[3.2, 0.27 * s], [-2.9, 0.15 * s], [-2.9, 0.19 * s], [3.2, 0.31 * s]], c3); });
      break;
    case "bloques":
      both((s) => { poly([[0.8, V(0.62, 0.62, s)], [-0.2, V(0.62, 0.62, s)], [-0.7, V(0.32, 0.25, s)], [0.3, V(0.32, 0.25, s)]], c2);
        poly([[-0.9, V(1.2, 0.3, s)], [-1.6, V(1.2, 0.3, s)], [-2.1, V(0.55, 0.0, s)], [-1.4, V(0.55, 0.0, s)]], c2);
        poly([[2.6, V(0.25, 0.04, s)], [1.6, V(0.45, 0.12, s)], [1.4, V(0.45, 0.12, s)], [2.3, V(0.25, 0.04, s)]], c3); });
      break;
    case "chevron":
      for (const dx of [0, -1.5]) {
        if (!top) poly([[1.7 + dx, 0.55], [1.0 + dx, 1.1], [0.7 + dx, 1.1], [1.4 + dx, 0.55], [0.7 + dx, 0.0], [1.0 + dx, 0.0]], dx ? c3 : c2);
        else poly([[1.7 + dx, 0], [0.9 + dx, 1.2], [0.6 + dx, 1.2], [1.4 + dx, 0], [0.6 + dx, -1.2], [0.9 + dx, -1.2]], dx ? c3 : c2);
      }
      break;
    case "rayas":
      for (let k = 0; k < 7; k++) { const x = -0.4 - k * 0.36;
        if (!top) poly([[x, -0.2], [x - 0.16, -0.2], [x - 0.5, 1.4], [x - 0.34, 1.4]], k % 2 ? c3 : c2);
        else poly([[x, 0], [x - 0.16, 0], [x - 0.6, 1.2], [x - 0.44, 1.2], [x - 0.16, 0], [x - 0.6, -1.2], [x - 0.44, -1.2], [x, 0]], k % 2 ? c3 : c2); }
      break;
    case "puntos":
      g.fillStyle = c2;
      for (let x = -2.9; x < 3.2; x += 0.11) for (let v = top ? -1.15 : -0.1; v < (top ? 1.15 : 1.35); v += 0.11) {
        const r = 0.055 * clamp((0.9 - x) / 3.0, 0, 1);
        if (r > 0.006) { g.beginPath(); g.arc(x + (Math.round(v / 0.11) % 2) * 0.055, v, r, 0, Math.PI * 2); g.fill(); }
      }
      both((s) => poly([[3.2, V(0.4, 0.02, s)], [0.9, V(0.5, 0.12, s)], [0.9, V(0.54, 0.16, s)], [3.2, V(0.44, 0.05, s)]], c3));
      break;
    case "llama":
      both((s) => { for (let k = 0; k < 4; k++) {
        const v0 = top ? (0.08 + k * 0.17) * s : 0.25 + k * 0.13, L = 2.2 + 0.6 * Math.sin(k * 2.1), w = top ? 0.08 * s : 0.06;
        g.fillStyle = k % 2 ? c3 : c2; g.beginPath(); g.moveTo(3.2, v0 - w);
        g.bezierCurveTo(2.0, v0 - w, 3.1 - L * 0.6, v0 - w * 3, 3.1 - L, v0 + w * 2);
        g.bezierCurveTo(3.1 - L * 0.7, v0 + w * 0.5, 2.0, v0 + w * 1.2, 3.2, v0 + w); g.closePath(); g.fill(); } });
      break;
  }
}
const rectVinilo = id => "vec4(" + VINILOS[id].map(v => v.toFixed(1)).join(",") + ")";
export const LIV_GLSL = `
uniform sampler2D uLiv;
uniform vec4 uAtlas, uRejilla;
uniform float uHalos; // un bit por equipo, como la máscara de libreas detalladas
// Cada vinilo se proyecta en su propio plano. El ancho y el alto están en metros.
vec2 sello(vec2 local, vec2 tam, vec4 rect) {
  vec2 q = local / tam + 0.5;
  if (any(greaterThan(abs(q - 0.5), vec2(0.48)))) return vec2(-1.0);
  return rect.xy + q * rect.zw;
}
vec4 viniloDetalle(vec3 p, vec3 n, float lado, bool segundo, vec2 origen, vec2 escala, bool lateralLargo, bool ficha) {
  // El nivel de detalle depende de la superficie, no del salto de coordenadas
  // al cambiar de recuadro. Así no se mezclan las tintas de vinilos vecinos.
  float huella = max(length(dFdx(p)), length(dFdy(p)));
  if (huella > 0.095) return vec4(0.0);
  vec2 px;
  float z = abs(p.z);
  float cobertura = 1.0;
  // Evita que la proyección lateral se estire sobre la parte superior de la carrocería.
  // El pontón y la toma se inclinan más que la joroba y admiten un recorte más suave.
  float lateral = smoothstep(0.52, 0.74, abs(n.z)), suave = smoothstep(0.18, 0.4, abs(n.z));
  if (p.x > 0.74 && p.x < 1.2 && p.y > 0.4 && p.y < 0.6 && z > 0.14 && z < 0.36) {
    // Entre la boca del pontón y la varilla del flanco. Más adelante lo taparían la varilla y la rueda.
    cobertura = lateral;
    px = sello(vec2(lado * (p.x - 0.965), 0.505 - p.y), vec2(0.355, 0.105), ${rectVinilo("selna")});
  } else if (lateralLargo) {
    if (p.x > 1.28 && p.x < 3.06 && z < 0.14 && p.y > 0.12) {
      vec2 frente = vec2(-p.z, p.x);
      if (p.x < 1.65) px = sello(frente - vec2(0, 1.47), vec2(0.19), ${rectVinilo("azul")});
      else if (p.x < 2.11) px = sello(frente - vec2(0, 1.87), vec2(0.28, 0.27), segundo ? ${rectVinilo("frente2")} : ${rectVinilo("frente1")});
      else if (p.x < 2.76) px = sello(frente - vec2(0, 2.36), vec2(0.21, 0.079), ${rectVinilo("koru")});
      else px = sello(frente - vec2(0, 2.91), vec2(0.122), ${rectVinilo("sol")});
    } else if (p.y > 0.705 && p.x > -1.54 && p.x < 0.0 && z < 0.25) {
      cobertura = p.y > 0.932 ? suave : lateral;
      if (p.x < -1.14) px = sello(vec2(lado * (p.x + 1.387), 0.751 - p.y), vec2(0.212, 0.148), segundo ? ${rectVinilo("lado2")} : ${rectVinilo("lado1")});
      else if (p.y > 0.932) px = sello(vec2(lado * (p.x + 0.255), 0.972 - p.y), vec2(0.286, 0.076), ${rectVinilo("nimbo")});
      else if (p.x < -0.91) px = sello(vec2(lado * (p.x + 1.007), 0.804 - p.y), vec2(0.152), ${rectVinilo("sol")});
      else if (ficha) px = sello(vec2(lado * (p.x + 0.628), 0.816 - p.y), vec2(0.45, 0.16), ${rectVinilo("taiga")});
      else px = sello(vec2(lado * (p.x + 0.628), 0.816 - p.y), vec2(0.62, 0.146), ${rectVinilo("veltra")});
    } else if (p.x < -1.88 && p.y > 0.72 && z > 0.47) {
      cobertura = lateral;
      px = sello(vec2(lado * (p.x + 2.17), 0.81 - p.y), vec2(0.48, 0.132), ${rectVinilo("orvane")});
    } else if (p.x > -1.35 && p.x < 0.63 && p.y > 0.3 && p.y < 0.71) {
      if (p.x < -0.8 || (ficha && p.y < 0.57)) cobertura = suave;
      if (!ficha && p.x < -0.8) px = sello(vec2(lado * (p.x + 1.13), 0.504 - p.y), vec2(0.32, 0.094), ${rectVinilo("selna")});
      else if (p.y > 0.54 && z > 0.3) px = sello(vec2(lado * (p.x - 0.205), z - 0.56), vec2(0.324, 0.134), ${rectVinilo("taiga")});
      else if (ficha && p.x < 0.17) px = sello(vec2(lado * (p.x + 0.68), 0.468 - p.y), vec2(0.76, 0.176), ${rectVinilo("veltra")});
      else if (p.x < -0.2) px = sello(vec2(lado * (p.x + 0.408), 0.414 - p.y), vec2(0.196, 0.143), ${rectVinilo("sol")});
      else if (p.x < 0.17) px = sello(vec2(lado * (p.x - 0.012), 0.428 - p.y), vec2(0.31, 0.113), ${rectVinilo("nimbo")});
      else px = sello(vec2(lado * (p.x - 0.31), 0.512 - p.y), vec2(0.27, 0.097), ${rectVinilo("koru")});
    } else return vec4(0.0);
  } else if (p.x > 1.32 && p.x < 2.37 && z < 0.132 && p.y > 0.18) {
    vec2 frente = vec2(-p.z, p.x);
    if (p.x < 1.68) px = sello(frente - vec2(0, 1.48), vec2(0.207), ${rectVinilo("azul")});
    else if (p.x > 2.08) px = sello(frente - vec2(0, 2.23), vec2(0.147), ${rectVinilo("sol")});
    else px = sello(frente - vec2(0, 1.9), vec2(0.274, 0.211), segundo ? ${rectVinilo("frente2")} : ${rectVinilo("frente1")});
  } else if (p.y > 0.715 && p.x > -1.05 && p.x < -0.07 && z < 0.25) {
    cobertura = lateral;
    if (p.x < -0.69) px = sello(vec2(lado * (p.x + 0.845), 0.805 - p.y), vec2(0.283, 0.196), segundo ? ${rectVinilo("lado2")} : ${rectVinilo("lado1")});
    else if (p.x < -0.414) px = sello(vec2(lado * (p.x + 0.56), 0.846 - p.y), vec2(0.27, 0.101), ${rectVinilo("nimbo")});
    else px = sello(vec2(lado * (p.x + 0.25), 0.895 - p.y), vec2(0.239), ${rectVinilo("azul")});
  } else if (p.x > -1.1 && p.x < 0.56 && p.y > 0.32 && p.y < 0.7 && z > 0.24) {
    if (p.y < 0.568) cobertura = suave;
    if (p.y > 0.568 && p.x > -0.02) px = sello(vec2(lado * (p.x - 0.22), z - 0.54), vec2(0.467, 0.187), ${rectVinilo("taiga")});
    else if (p.x < -0.302) px = sello(vec2(lado * (p.x + 0.68), 0.485 - p.y), vec2(0.75, 0.188), ${rectVinilo("veltra")});
    else if (p.x < 0.093) px = sello(vec2(lado * (p.x + 0.12), 0.462 - p.y), vec2(0.238, 0.20), ${rectVinilo("sol")});
    else px = sello(vec2(lado * (p.x - 0.27), 0.5 - p.y), vec2(0.32, 0.12), ${rectVinilo("koru")});
  } else if (p.x < -1.88 && p.y > 0.72 && z > 0.47) {
    cobertura = lateral;
    px = sello(vec2(lado * (p.x + 2.17), 0.82 - p.y), vec2(0.484, 0.132), ${rectVinilo("orvane")});
  } else return vec4(0.0);
  if (px.x < 0.0) return vec4(0.0);
  vec2 inicio = origen + vec2(0.0, escala.y);
  vec2 uv = inicio + (px / vec2(1024, 512)) * escala;
  float nivel = clamp(log2(max(1.0, huella * 600.0)), 0.0, 3.0);
  vec4 tinta = textureLod(uLiv, vec2(uv.x, 1.0 - uv.y), nivel);
  tinta.a *= cobertura * (1.0 - smoothstep(0.035, 0.095, huella));
  return tinta;
}
bool enMascara(float mascara, float celda) {
  return mod(floor(mascara / exp2(celda) + 0.001), 2.0) > 0.5;
}
bool tieneVinilos(float celda) {
  return enMascara(uRejilla.w, celda);
}
// El halo está soldado a la carrocería del GLB: se reconoce por su perfil, sin coger el habitáculo.
bool enHalo(vec3 p) {
  float z = abs(p.z);
  if (p.x < -0.17 || p.x > 1.07 || p.y > 0.915) return false;
  if (p.x > 0.72 && z < 0.09) return p.y > 0.76 - 0.6 * (p.x - 0.8);
  if (p.x < 0.35) return z > 0.255 && z < 0.37 && p.y > 0.735 + 0.3 * max(0.0, p.x - 0.2);
  return p.x < 0.8 && z < 0.34 && p.y > min(0.78 + 0.16 * (p.x - 0.35), 0.82);
}
// El halo continúa el color del centro del morro, delante del habitáculo.
vec3 colorHalo(float celda) {
  vec2 origen = vec2(mod(celda, uRejilla.x), floor(celda / uRejilla.x)) * uRejilla.yz;
  vec2 punto = vec2(${((1.1 - LIV_X0) / (LIV_X1 - LIV_X0)).toFixed(4)}, 448.0 / 512.0);
  return textureLod(uLiv, vec2(origen.x + punto.x * uAtlas.z, 1.0 - origen.y - punto.y * uAtlas.w), 0.0).rgb;
}
vec3 liveryAt(vec3 p, vec3 n, float indice, out float vinilo){
  vinilo = 0.0;
  float cell = floor(indice + 0.1);
  vec2 c = vec2(mod(cell, uRejilla.x), floor(cell / uRejilla.x));
  float u = clamp((p.x - ${LIV_X0.toFixed(2)}) / ${(LIV_X1 - LIV_X0).toFixed(2)}, 0.002, 0.998);
  float left = (abs(p.z) > 0.03 ? p.z : n.z) < 0.0 ? 1.0 : 0.0; // por la posición: algunas pieles tienen la normal hacia dentro
  float ys = clamp(1.0 - p.y / ${LIV_Y1.toFixed(2)}, 0.004, 0.996) * 192.0 + left * 192.0;
  float yt = 384.0 + clamp(0.5 + p.z / ${(2 * LIV_Z).toFixed(2)}, 0.008, 0.992) * 128.0;
  bool papaya = abs(cell - uAtlas.y) < 0.5;
  bool detalle = tieneVinilos(cell);
  // Las libreas con ficha comparten el reparto de vinilos. Ferrari y McLaren tienen el suyo.
  bool ficha = detalle && !papaya && abs(cell - uAtlas.x) > 0.5;
  vec2 escala = uRejilla.yz;
  vec2 origen = c * escala;
  if (detalle) {
    escala = uAtlas.zw;
    float az = abs(p.z);
    float fila = az < ${PLANTA.dentro.toFixed(2)} ? az * ${(32 / PLANTA.dentro).toFixed(2)} : 32.0 + (az - ${PLANTA.dentro.toFixed(2)}) * ${(32 / (PLANTA.fuera - PLANTA.dentro)).toFixed(3)};
    yt = 448.0 + sign(p.z) * min(fila, 63.0);
  }
  // Los vinilos de las alas se leen en la dirección del espectador. Combinar
  // altura y profundidad sigue la inclinación del flap incluso con DRS abierto.
  float z = abs(p.z);
  bool trasero = detalle && p.x < -2.17 && p.y > 0.82 && z < 0.47;
  bool delantero = detalle && p.x > 2.23 && p.x < 2.76 && z > 0.18 && z < 0.74 && p.y < 0.4;
  if (trasero || delantero) {
    float rotuloX = trasero ? p.z * 2.6 : (0.45 - z) * 5.65 * sign(p.z);
    float rotuloY = trasero ? (p.y - 0.886 - (p.x + 2.306)) * 1.8
                            : (p.y - 0.234 - (p.x - 2.46) - 0.38 * (z - 0.45)) * 1.25;
    if (abs(rotuloY) < 0.108 && abs(rotuloX) < 1.13) {
      vec2 vinilo = vec2((4.675 + rotuloX) / 5.95, ((0.12 - rotuloY) / 1.3 + (trasero ? 0.0 : 1.0)) * 0.375);
      return texture2D(uLiv, vec2(origen.x, 1.0 - origen.y) + vinilo * vec2(escala.x, -escala.y)).rgb;
    }
  }
  vec2 uv = vec2(origen.x + u * escala.x, 1.0 - origen.y);
  vec3 side = texture2D(uLiv, uv - vec2(0.0, ys * escala.y / 512.0)).rgb;
  vec3 topc = texture2D(uLiv, uv - vec2(0.0, yt * escala.y / 512.0)).rgb;
  float peso = detalle ? smoothstep(0.54, 0.67, abs(n.y)) : smoothstep(0.5, 0.8, abs(n.y));
  if (detalle) {
    // La aleta y los flancos curvos llevan vinilos laterales. El lomo del
    // pontón y la nariz se leen desde arriba, incluso en los bordes redondeados.
    if (p.x < 0.0 && p.x > -1.32 && p.y > 0.71) peso = smoothstep(0.73, 0.93, abs(n.y));
    if (p.x > -1.2 && p.x < 0.62 && z > 0.32) peso = smoothstep(0.55, 0.61, p.y);
    if (p.x > 1.25 && z < 0.13) peso = 1.0;
    if (p.x > 2.16 && p.y < 0.4 && (z > 0.155 || p.y < 0.19)) {
      // Separar los soportes del morro de las láminas y sus derivas.
      peso = 1.0 - smoothstep(0.71, 0.75, z);
      if (!papaya && z > 0.155 && z < 0.71 && p.y < 0.27 && p.x < 2.76) {
        // Las láminas continúan el fondo de su rótulo (un punto libre a la izquierda del texto).
        return ficha ? texture2D(uLiv, vec2(origen.x, 1.0 - origen.y) + vec2(0.5815, -0.4096) * escala).rgb : vec3(0.009);
      }
    }
    if (p.x < -1.85 && z > 0.47 && p.y > 0.45 && n.z * p.z * (gl_FrontFacing ? 1.0 : -1.0) < -0.18) return vec3(0.009);
    if (p.x < -2.05 && z < 0.48 && p.y > 0.76) peso = 1.0;
    // Evitar que la pintura del morro y de la aleta tiña los brazos de suspensión.
    if (z > (p.x > 0.0 ? 0.228 - 0.1 * (p.x - 1.32) : 0.19) && p.y > 0.18 && p.y < 0.55 &&
        ((p.x > 1.32 && p.x < 2.13) || (p.x < -1.42 && p.x > -2.04))) return vec3(0.008);
  }
  if (!detalle) return mix(side, topc, peso);
  // Los perfiles finos se trazan sobre la chapa en metros. Suavizar el borde
  // según el tamaño de un píxel evita escalones en el morro y el pontón.
  if (papaya) {
    if (p.x > 2.2 && p.y < 0.38 && z > 0.155 && z < 0.71) {
      float linea = p.x + 0.46 * z;
      float aa = max(fwidth(linea), 0.002);
      float panel = smoothstep(2.58 - aa, 2.58 + aa, linea) * (1.0 - smoothstep(2.91 - aa, 2.91 + aa, linea));
      return mix(vec3(0.007), vec3(1.0, 0.216, 0.003), panel);
    }
    // La diagonal continúa por el lateral inclinado y el lomo del pontón.
    if (p.x > -1.78 && p.x < 0.76 && p.y > 0.18) {
      float d = p.x + 1.5 * p.y;
      float aa = max(fwidth(d), 0.002);
      vec3 naranja = vec3(1.0, 0.216, 0.0027);
      vec3 gris = vec3(0.015, 0.017, 0.022);
      float banda = smoothstep(-0.02 - aa, -0.02 + aa, d) * (1.0 - smoothstep(0.94 - aa, 0.94 + aa, d));
      side = mix(naranja, gris, banda);
      float cima = p.y - 0.94 + 0.08 * min(0.0, p.x + 0.35);
      side = mix(side, vec3(0.0, 0.13, 0.14), smoothstep(-0.008, 0.008, cima));
      float bajo = p.y - (0.32 + 0.115 * p.x);
      side = mix(vec3(0.006), side, smoothstep(-0.006, 0.006, bajo));
      float lomo = smoothstep(0.33, 0.43, z) * smoothstep(0.535, 0.571, p.y);
      side = mix(side, gris, lomo * (1.0 - smoothstep(0.68, 0.75, z)));
      peso = 0.0;
    }
  } else if (abs(cell - uAtlas.x) < 0.5) {
    vec3 blanco = vec3(0.956, 0.947, 0.913);
    vec3 rojo = vec3(0.761, 0.0024, 0.0116);
    if (p.x > 0.98 && p.x < 1.33 && z < 0.29) {
      float borde = p.x - 1.24 + 2.95 * z * z;
      float aa = max(fwidth(borde), 0.0005);
      vec3 arco = mix(blanco, rojo, smoothstep(-aa, aa, borde));
      arco = mix(arco, vec3(0.008), 1.0 - smoothstep(0.007 - aa, 0.007 + aa, abs(borde)));
      topc = mix(topc, arco, smoothstep(0.98, 1.1, p.x) * (1.0 - smoothstep(1.27, 1.33, p.x)));
    }
    if (p.x > 2.4 && p.x < 2.62 && z < 0.115) {
      float aa = max(0.0005, max(fwidth(p.x), fwidth(p.z)));
      float caja = max(abs(p.x - 2.5075) - 0.0275, z - 0.084);
      vec3 bandera = mix(vec3(0.0, 0.235, 0.091), blanco, smoothstep(-0.028 - aa, -0.028 + aa, p.z));
      bandera = mix(bandera, rojo, smoothstep(0.028 - aa, 0.028 + aa, p.z));
      topc = mix(topc, bandera, 1.0 - smoothstep(-aa, aa, caja));
    }
    if (p.x > -1.26 && p.x < 0.42 && p.y < 0.4) {
      float trazo = abs(p.y - 0.294 - 0.023 * (p.x + 1.26) * (p.x + 1.26));
      float aa = max(fwidth(trazo), 0.0005);
      side = mix(side, blanco, 1.0 - smoothstep(0.008 - aa, 0.008 + aa, trazo));
    }
  }
  if (ficha && p.x > -1.9 && p.x < 0.02 && z < 0.34) {
    // La tapa se pinta desde el lado. El hombro casi plano que une flanco y joroba estiraría el dibujo:
    // hasta el pliegue continúa el color del flanco y por encima empieza el de la joroba.
    peso = 0.0;
    if (p.y > 0.62 && p.y < 0.79) {
      float aa = max(fwidth(p.y), 0.0005);
      vec3 flanco = texture2D(uLiv, uv - vec2(0.0, (0.523077 + left) * 192.0 * escala.y / 512.0)).rgb;
      vec3 joroba = texture2D(uLiv, uv - vec2(0.0, (1.0 - max(p.y, 0.765) / 1.3 + left) * 192.0 * escala.y / 512.0)).rgb;
      // La aleta es vertical y conserva el color de la joroba hasta su base.
      side = z < 0.06 && abs(n.z) > 0.6 ? joroba : mix(flanco, joroba, smoothstep(0.728 - aa, 0.728 + aa, p.y));
    }
  }
  vec3 base = mix(side, topc, peso);
  vec4 tinta = viniloDetalle(p, n, 1.0 - 2.0 * left, indice - cell > 0.2, origen, escala, abs(cell - uAtlas.x) > 0.5, ficha);
  vinilo = tinta.a;
  // Los rótulos sin color propio salen en claro u oscuro según la chapa que tienen debajo.
  if (ficha && max(max(tinta.r, tinta.g), tinta.b) - min(min(tinta.r, tinta.g), tinta.b) < 0.09)
    tinta.rgb = dot(base, vec3(0.2126, 0.7152, 0.0722)) > 0.2 ? vec3(0.008, 0.009, 0.012) : vec3(0.95);
  return mix(base, tinta.rgb, tinta.a);
}`;
// Carrocería: pintura con barniz (dos capas de brillo) que refleja el cielo. La geometría mezcla pintura, fibra de
// carbono, casco y luz trasera: vPaint dice cuánto de pintura tiene cada punto y el resto sale mate y sin barniz.
/** Material de la carrocería; U aporta uFlood (luz de los focos) y uLight (luz de lluvia trasera). */
// color de cada coche (o de cada rueda: el compuesto); las mallas que aún no lo tienen (la fina con calidad baja, las
// ruedas sueltas antes de la primera parada) se compilan sin él: así no falla el sombreador
const INST_COL_DEF = "\n#ifdef USE_INSTANCING_COLOR\n#define INST_COL instanceColor.rgb\n#else\n#define INST_COL vec3(1.0)\n#endif\n";
// Gotas de lluvia sobre la carrocería: una rejilla de casillas de 5 cm en el plano al que más mira cada punto, con
// una gota redonda en algunas (más cuanto más moja, vHumedad). Devuelve (cuánto es gota, brillo de su reflejo). Solo de
// cerca: de lejos no se distinguen y se apagan.
const DROPS_GLSL = `
float dH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 dropsAt(vec3 p, vec3 n){
  vec3 a = abs(n); vec2 uv = a.y > max(a.x, a.z) ? p.xz : (a.z > a.x ? p.xy : p.zy);
  uv /= 0.05;
  float px = length(fwidth(uv));
  if (px > 0.8) return vec2(0.0);
  vec2 c = floor(uv), f = fract(uv) - 0.5;
  float h = dH(c), on = step(h, 0.25 + 0.45 * vHumedad);
  vec2 o = vec2(dH(c + 3.1), dH(c + 7.7)) - 0.5;
  float r = 0.12 + 0.2 * dH(c + 1.3), d = length(f - o * (0.9 - 2.0 * r));
  float drop = on * smoothstep(r, r * 0.7, d);
  // el reflejo: un punto claro arriba de cada gota
  float hl = on * smoothstep(r * 0.4, r * 0.15, length(f - o * (0.9 - 2.0 * r) - vec2(-0.3, 0.35) * r));
  // el reflejo, solo si la gota ocupa varios píxeles (si no, parece ruido); la gota, un poco más lejos
  return vec2(drop * (1.0 - smoothstep(0.35, 0.8, px)), hl * (1.0 - smoothstep(0.08, 0.18, px)));
}`;
const CARBON_GLSL = `
float carbonWeave(vec3 p, vec3 n, float closeBoost){
  vec3 a = abs(n);
  vec2 uv = a.y > max(a.x, a.z) ? p.xz : (a.z > a.x ? p.xy : p.zy);
  uv /= mix(0.0085, 0.0062, closeBoost);
  float px = length(fwidth(uv));
  if (px > 0.85) return 0.5;
  vec2 c = floor(uv);
  // sarga 2x2 de fibra de carbono con leve brillo diagonal en primer plano
  float diag = mod(c.x + c.y, 4.0);
  float w = step(2.0, diag);
  vec2 f = fract(uv) - 0.5;
  float fiber = 0.82 + 0.18 * (w > 0.5 ? cos(f.x * 6.28318) : cos(f.y * 6.28318));
  float twill = mix(0.18, 0.92, w) * mix(1.0, fiber, closeBoost);
  return mix(0.5, twill, 1.0 - smoothstep(0.24, 0.82, px));
}`;
export function makeCarMaterial(livTex, U) {
const uLiv = { value: livTex };
const CAR_MAT = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.30, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.28, side: THREE.DoubleSide });
CAR_MAT.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, {
    uFlood: U.uFlood,
    uAcabado: U.uAcabado || { value: new THREE.Vector4(0, 0, 0, 0) },
    uLight: U.uLight,
    uLiv,
    uAtlas: { get value() { return uLiv.value.userData.atlas; } },
    uRejilla: { get value() { return uLiv.value.userData.rejilla; } },
    uHalos: { get value() { return uLiv.value.userData.halos; } },
    uOnboard: U.uOnboard || { value: 0 },
    uOjos: U.uOjos || { value: 0 },
    uHeadYaw: U.uHeadYaw || { value: 0 },
    uFlexion: U.uFlexion || { value: new THREE.Vector4(0, 0, 0, 0) },
    uHelmPivot: U.uHelmPivot || { value: new THREE.Vector3(0.5, 0.79, 0) },
  });
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + INST_COL_DEF + "uniform float uLight, uOnboard, uHeadYaw; uniform vec4 uFlexion; uniform vec3 uHelmPivot; attribute vec3 aCol2, aHelm, aHelm2; attribute vec4 aCarData; attribute float aPart; varying float vPaint, vGlow, vShade, vLiv, vHelm, vMatte, vNearCar, vHumedad, vRotura; varying vec3 vLP, vLN, vFranja;")
    .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
      if (isHelmV > 0.5 && nearCarV > 0.01 && abs(uHeadYaw) > 0.001) {
        float hy = uHeadYaw * nearCarV, hc = cos(hy), hs = sin(hy);
        objectNormal.xz = vec2(objectNormal.x * hc - objectNormal.z * hs, objectNormal.x * hs + objectNormal.z * hc);
      }
      if (aPart > 1.5 && aCarData.z > 0.001) {
        float da = 0.50 * aCarData.z, dc = cos(da), ds = sin(da);
        objectNormal.xy = vec2(objectNormal.x * dc - objectNormal.y * ds, objectNormal.x * ds + objectNormal.y * dc);
      }`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      // giro ligero del casco del piloto hacia el vértice en curva (exclusivo del coche seguido a bordo)
      if (isHelmV > 0.5 && nearCarV > 0.01 && abs(uHeadYaw) > 0.001) {
        float hy = uHeadYaw * nearCarV, hc = cos(hy), hs = sin(hy);
        vec2 hp = transformed.xz - uHelmPivot.xz;
        transformed.xz = uHelmPivot.xz + vec2(hp.x * hc - hp.y * hs, hp.x * hs + hp.y * hc);
      }
      if (nearCarV > 0.01) {
        if (isHelmV > 0.5) {
          // Inercia breve del casco, con el cuello como referencia.
          float cuello = smoothstep(-0.15, 0.06, position.y - uHelmPivot.y);
          transformed.x += 0.032 * uFlexion.z * cuello * nearCarV;
          transformed.z += 0.018 * uFlexion.w * cuello * nearCarV;
        } else if (aPart > 0.5 && aPart < 2.5) {
          float punta = smoothstep(0.18, 0.94, abs(position.z));
          float ala = aPart < 1.5 ? 1.0 : 0.56;
          transformed.y -= nearCarV * punta * ala * (0.009 * uFlexion.x + 0.0018 * uFlexion.y);
        } else if (abs(position.z) > 0.5 && position.y > 0.65 && abs(position.x - 0.91) < 0.24) {
          transformed.y -= sign(position.z) * nearCarV * 0.0016 * uFlexion.y;
        }
      }
      // alerón delantero (aPart = 1): con daño (aCarData.y), el lado derecho se descuelga; sin él (cambio de morro), no se dibuja
      if (aPart > 0.5 && aPart < 1.5 && aCarData.y != 0.0) {
        if (aCarData.y < 0.0) transformed = vec3(2.6, 0.2, 0.0);
        else { // hasta 1 cuelga el lado derecho; de 1 a 2, el izquierdo
          float lado = aCarData.y > 1.0 ? -1.0 : 1.0;
          float k = smoothstep(0.05, 0.95, transformed.z * lado) * (aCarData.y > 1.0 ? aCarData.y - 1.0 : aCarData.y);
          transformed.y = max(0.012, transformed.y - 0.3 * k - 0.05 * k * (transformed.x - 2.4));
          // El extremo suelto se retuerce y deja expuesta la fibra.
          transformed.x -= (0.1 + 0.05 * smoothstep(0.55, 0.9, transformed.z * lado)) * k;
          vColor.rgb = mix(vColor.rgb, vec3(0.042, 0.044, 0.048), k * 0.85); }
      }
      // alerón trasero móvil (aPart = 2): el plano superior se abre alrededor del borde de salida con DRS / MO (aCarData.z)
      if (aPart > 1.5 && aCarData.z > 0.001) {
        float da = 0.50 * aCarData.z, dc = cos(da), ds = sin(da);
        // El borde de salida del GLB está más adelantado que el del modelo integrado.
        vec2 piv = aPart > 2.5 ? vec2(-2.345, 0.924) : vec2(-2.60, 0.99);
        vec2 rp = transformed.xy - piv;
        transformed.xy = piv + vec2(rp.x * dc - rp.y * ds, rp.x * ds + rp.y * dc);
      }`)
    .replace("#include <color_vertex>", `#ifdef USE_INSTANCING
        vec3 carOrigW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 carOrigW = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      float nearCarV = uOnboard * (1.0 - smoothstep(2.2, 4.4, distance(carOrigW, cameraPosition)));
      float isHelmV = step(1.5, color.g) * (1.0 - step(4.5, color.g));
      float kr = pow(color.r, 2.2), kb = pow(color.b, 2.2), red = step(color.g, -0.5);
      float tcam = step(4.5, color.g);
      float livFrac = aCarData.x - floor(aCarData.x);
      // Los múltiplos de 1/8 identifican el acabado y el piloto. El resto guarda el agua de este coche.
      vHumedad = clamp(mod(livFrac, 0.125) * 16.0, 0.0, 1.0);
      float isCar2 = step(0.20, livFrac);
      vMatte = step(0.08, mod(livFrac, 0.25));
      vHelm = isHelmV;
      vec3 tcamCol = mix(vec3(0.014, 0.016, 0.02), vec3(0.85, 0.98, 0.03), isCar2);
      vColor = vec4(INST_COL * kr + aCol2 * kb + vec3(pow(clamp(color.g, 0.0, 1.0), 2.2)) * (1.0 - tcam) + tcamCol * tcam + vec3(0.25, 0.0, 0.0) * red, 1.0);
      if (isHelmV > 0.5) vColor.rgb = aHelm;
      vFranja = aHelm2;
      vPaint = step(0.25, color.r + color.b) * (1.0 - isHelmV); vGlow = red * max(uLight, aCarData.w); vShade = max(kr, kb); vLiv = floor(aCarData.x) + 0.25 * isCar2; vLP = position;
      vLN = isHelmV > 0.5 ? (color - vec3(0.5, 2.0, 0.5)) * vec3(2.0, 2.5, 2.0) : normal; vNearCar = nearCarV; vRotura = aPart > 0.5 && aPart < 1.5 ? (aCarData.y > 1.0 ? 1.0 - aCarData.y : max(0.0, aCarData.y)) : aCarData.z < -0.5 ? 9.0 : 0.0; // negativo, el izquierdo; 9, sin alerón trasero`);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFlood, uOjos; uniform vec4 uAcabado; varying float vPaint, vGlow, vShade, vLiv, vHelm, vMatte, vNearCar, vHumedad, vRotura; varying vec3 vLP, vLN, vFranja;" + LIV_GLSL + DROPS_GLSL + CARBON_GLSL)
    .replace("#include <color_fragment>", `#include <color_fragment>
// Desde los ojos del piloto: sin su casco y sin la tapa plana que cierra el habitáculo (debajo va driverBodyGeometry).
if (uOjos > 0.5 && vNearCar > 0.5 && (vHelm > 0.5 || (vLP.y > 0.5 && vLP.y < 0.60 && vLP.x > -0.05 && vLP.x < 0.84 && abs(vLP.z) < 0.205))) discard;
vec3 nL = normalize(vLN);
float visor = 0.0;
if (vHelm > 0.5) {
  // Filetes, ceja y pantalla envolvente en coordenadas del casco. La decoración
  // acompaña al giro de la cabeza y no depende de la densidad de triángulos.
  float x = nL.x, y = nL.y, z = abs(nL.z);
  float aa = clamp(fwidth(y) + 0.4 * fwidth(x), 0.008, 0.12);
  float banda = min(abs(z - 0.38 + 0.15 * x), abs(y - 0.50 + 0.21 * x));
  banda = min(banda, abs(y + 0.53 - 0.13 * x));
  float filete = 1.0 - smoothstep(0.124 - aa, 0.124 + aa, banda);
  float franja = 1.0 - smoothstep(0.086 - aa, 0.086 + aa, banda);
  vec3 esmalte = mix(diffuseColor.rgb, vec3(0.018), filete);
  esmalte = mix(esmalte, vFranja, franja);
  float borde = max(abs(y - 0.085 - 0.07 * x) - 0.235, 0.03 - x);
  // Tomas de aire en el mentón y cierre lateral de la pantalla.
  float rejilla = max(z - 0.25, abs(y + 0.26) - 0.052);
  if (x > 0.75) esmalte = mix(esmalte, vec3(0.012), 1.0 - smoothstep(-aa, aa, rejilla));
  float anclaje = length(vec2(x + 0.075, y - 0.07));
  esmalte = mix(esmalte, vec3(0.018), 1.0 - smoothstep(0.088 - aa, 0.088 + aa, anclaje));
  esmalte = mix(esmalte, vec3(0.32), 1.0 - smoothstep(0.045 - aa, 0.045 + aa, anclaje));
  float marco = 1.0 - smoothstep(0.05 - aa, 0.05 + aa, borde);
  visor = 1.0 - smoothstep(-aa, aa, borde);
  vec3 cristal = mix(vec3(0.012, 0.026, 0.055), vec3(0.16, 0.32, 0.43), smoothstep(-0.09, 0.41, y));
  diffuseColor.rgb = mix(mix(esmalte, vec3(0.008), marco), cristal, visor);
}
float vinilo = 0.0;
if (vPaint > 0.5) diffuseColor.rgb = liveryAt(vLP, nL, vLiv, vinilo) * vShade;
if (vRotura > 5.0 && vLP.x < -1.86 && vLP.y > 0.52) discard;
if (vRotura != 0.0 && vRotura < 5.0 && vLP.z * sign(vRotura) > 0.32) {
  float rota = abs(vRotura), zr = abs(vLP.z);
  // La fractura avanza desde el extremo del ala. Marcas fijas en coordenadas locales.
  float corte = 1.04 - 0.37 * smoothstep(0.48, 1.0, rota)
    + 0.026 * sin(vLP.x * 91.0 + vLP.y * 55.0) + 0.013 * sin(vLP.x * 176.0);
  if (zr > corte) discard;
  float roce = smoothstep(0.31, 0.76, zr) * smoothstep(0.5, 0.94, sin(vLP.y * 310.0 + vLP.z * 82.0 + sin(vLP.x * 24.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.18, 0.16), max(roce * rota, smoothstep(corte - 0.016, corte, zr)));
}
isCarb = (1.0 - vPaint) * (1.0 - step(0.5, vHelm)) * (1.0 - step(0.06, diffuseColor.r + diffuseColor.g + diffuseColor.b));
float isHaloZone = step(0.76, vLP.y) * step(-0.45, vLP.x) * step(vLP.x, 1.32) * (1.0 - step(0.36, abs(vLP.z))) * (1.0 - step(0.5, vHelm));
float isPodCarb = step(-0.35, vLP.x) * step(vLP.x, 0.92) * step(0.32, abs(vLP.z)) * step(0.50, vLP.y) * (1.0 - step(0.5, vHelm));
// En el GLB la separación de carbono y pintura se hizo por triángulos. Cerrar
// las puntas sueltas alrededor del casco y dar acabado mate a las alas oscuras.
bool papaya = abs(vLiv - uAtlas.y) < 0.5;
bool detallado = tieneVinilos(floor(vLiv + 0.1));
if (vPaint > 0.5 && detallado) {
  bool cabina = vLP.x > -0.035 && vLP.x < 0.875 && abs(vLP.z) < 0.277 && vLP.y > 0.51 && vLP.y < 0.81;
  bool ala = (vLP.x > 2.15 || vLP.x < -1.85) && max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) < 0.023;
  if (cabina || ala) isCarb = 1.0;
}
float pintura = vPaint * (1.0 - isCarb);
// El pie del pilar es chapa en el GLB y también lleva el color del halo.
bool pilar = vLP.x > 0.72 && abs(vLP.z) < 0.05;
if ((vPaint < 0.5 || pilar) && vHelm < 0.5 && enMascara(uHalos, floor(vLiv + 0.1)) && enHalo(vLP)) {
  diffuseColor.rgb = colorHalo(floor(vLiv + 0.1));
  isCarb = 0.0;
  isHaloZone = 0.0;
  pintura = 1.0;
}
if (isCarb > 0.5) {
  cw = carbonWeave(vLP, nL, vNearCar);
  diffuseColor.rgb = mix(vec3(0.005), vec3(0.018 + 0.008 * vNearCar), cw);
} else if (vNearCar > 0.01 && (isHaloZone > 0.5 || isPodCarb > 0.5)) {
  // detalle cercano de trama de fibra de carbono en halo y bordes de pontones visibles desde a bordo
  cw = carbonWeave(vLP, nL, 1.0);
  float trimK = vNearCar * (isHaloZone > 0.5 ? 0.32 : 0.16);
  diffuseColor.rgb *= mix(1.0, 0.72 + 0.46 * cw, trimK);
  isCarb = max(isCarb, trimK * 0.65);
}
if (vPaint > 0.5) {
  // sombreado suave en los bajos y el socavado de los pontones para dar volumen sin cortes duros
  float lowAO = mix(0.76, 1.0, smoothstep(0.08, 0.34, vLP.y));
  float underCut = 1.0 - 0.16 * (1.0 - smoothstep(0.18, 0.38, vLP.y)) * step(0.30, abs(vLP.z)) * smoothstep(0.15, -0.35, nL.y);
  diffuseColor.rgb *= lowAO * underCut;
}
// Acabado local a bordo. Las manchas se fijan al coche y se filtran a distancia.
float polvo = 0.0, tornillo = 0.0;
if (vNearCar > 0.01 && vHelm < 0.5) {
  float detalle = 1.0 - smoothstep(0.004, 0.016, length(fwidth(vLP)));
  if (isCarb > 0.5 && abs(vLP.z) > 0.16 && abs(vLP.z) < 0.35 && vLP.y > 0.52 && vLP.y < 0.79) {
    // Anclajes empotrados del borde del habitáculo.
    vec2 local = vec2(abs(vLP.x - 0.43) - 0.27, abs(vLP.z) - 0.252);
    float radio = length(local);
    tornillo = (1.0 - smoothstep(0.006, 0.009, radio)) * detalle * vNearCar * abs(nL.y);
    float aro = smoothstep(0.002, 0.004, radio) * (1.0 - smoothstep(0.005, 0.007, radio));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014 + aro * 0.29), tornillo);
  }
  if (uAcabado.x > 0.001) {
    vec2 zona = vec2(vLP.x + 0.7 * vLP.y, vLP.z + 0.4 * vLP.y);
    float motas = smoothstep(0.72, 0.99, dH(floor(zona * vec2(76.0, 140.0))));
    polvo = uAcabado.x * vNearCar * (0.12 + 0.55 * motas * detalle) * (0.45 + 0.55 * abs(nL.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.106, 0.083, 0.058), polvo);
  }
  if (uAcabado.y > 0.001) {
    vec3 dirFoco = normalize(vec3(uAcabado.w, 1.0, uAcabado.z));
    float brillo = pow(max(0.0, dot(nL, dirFoco)), 9.0);
    float barniz = 0.35 + 0.35 * pintura + 0.3 * vHumedad;
    diffuseColor.rgb *= 1.0 + 0.18 * brillo * uAcabado.y * vNearCar;
    diffuseColor.rgb += vec3(0.075, 0.086, 0.1) * brillo * barniz * uAcabado.y * vNearCar * (1.0 - polvo);
  }
}
drop = vHumedad > 0.01 ? dropsAt(vLP, nL) * vHumedad : vec2(0.0); diffuseColor.rgb *= 1.0 - 0.3 * drop.x;`)
    .replace("#include <roughnessmap_fragment>", `
      // Pigmento, vinilo satinado y barniz transparente. El grano va fijado
      // al coche y se desvanece en cuanto la cámara deja de resolverlo.
      bool lacado = detallado && pintura > 0.5;
      float grano = 0.0;
      if (lacado) {
        float cerca = 1.0 - smoothstep(0.0015, 0.005, length(fwidth(vLP)));
        if (cerca > 0.0) {
          vec3 celda = floor(vLP * 480.0);
          grano = (dH(celda.xy + celda.z * vec2(0.37, 0.73)) - 0.5) * cerca * (1.0 - vinilo);
        }
        diffuseColor.rgb *= 1.0 + 0.055 * grano;
      }
      float pRough = lacado ? mix((papaya ? 0.39 : 0.32) + 0.055 * grano, 0.42, vinilo) : mix(0.14, 0.42, vMatte);
      float baseR = mix(mix(0.64, 0.50 + 0.16 * (1.0 - cw), isCarb), pRough, pintura);
      baseR = mix(baseR, 0.23, tornillo);
      baseR = mix(baseR, 0.84, polvo);
      baseR = mix(baseR, mix(0.12, 0.06, visor), step(0.5, vHelm));
      // Barniz húmedo continuo en las superficies superiores, además de las gotas individuales.
      float pelicula = vHumedad * pintura * smoothstep(-0.2, 0.8, nL.y);
      float roughnessFactor = mix(baseR * (1.0 - 0.18 * pelicula), 0.04, drop.x);`)
    .replace("#include <metalnessmap_fragment>", `
      float pMetal = lacado ? mix(0.085, 0.01, vinilo) : mix(0.20, 0.10, vMatte);
      float metalnessFactor = mix(max(max(pMetal * pintura, 0.08 * isCarb), 0.74 * tornillo), 0.85, visor);`)
    .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
      float pCoat = lacado ? mix(papaya ? 0.29 : 0.45, 0.21, vinilo) : mix(1.0, 0.22, vMatte);
      if (lacado) material.clearcoatRoughness = mix(mix(0.19 + 0.032 * grano, 0.24, vinilo), 0.04, drop.x);
      material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.075, 0.65 * pelicula);
      material.clearcoat *= max(mix((0.10 + 0.12 * vNearCar) * isCarb, pCoat, pintura), step(0.5, vHelm));`)
    .replace("vec3 totalEmissiveRadiance = emissive;", "vec2 drop = vec2(0.0); float isCarb = 0.0, cw = 0.5;\nvec3 totalEmissiveRadiance = emissive + vColor.rgb * uFlood * 0.17 + vec3(3.2, 0.16, 0.06) * vGlow;")
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * drop.y * (0.15 + 0.6 * uFlood);");
};
CAR_MAT.userData.uLiv = uLiv; // para cambiar la librea sin rehacer el material
return CAR_MAT;
}
// En los visores cada cuatro ruedas comparten un acabado. En carrera el tercer
// componente viaja junto a la velocidad y el desgaste en cada cambio de lote.
/** Dibujo del aro de la llanta: 1, los cuatro colores del McLaren; 2, el blanco del Cadillac; 0, metal. */
export const aroEquipo = equipo => equipo.id === "mclaren" ? 1 : equipo.id === "cadillac" ? 2 : 0;
export function llantasEstaticas(geo, equipos) {
  const datos = new Float32Array(equipos.length * 3);
  equipos.forEach((equipo, i) => { datos[i * 3 + 2] = aroEquipo(equipo); });
  geo.setAttribute("aWheelFx", new THREE.InstancedBufferAttribute(datos, 3, false, 4));
}
export function makeWheelMaterial(focos = { value: 0 }) {
const WHEEL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
WHEEL_MAT.onBeforeCompile = (sh) => {
  sh.uniforms.uFocosGoma = focos;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + INST_COL_DEF + "attribute float aBrake; attribute vec4 aWheelFx; varying vec3 vLP; varying float vMetal, vDisc, vBrake, vWetTyre, vSpd, vWear, vAro, vBarro, vGrain;")
    // Desgaste negativo en la instancia de la rueda pinchada. Aplanar la goma por abajo en el
    // sistema del suelo, aunque esté girando. El disco y el aro (hasta 0,226 m) siguen redondos.
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
      // Los componentes ausentes en las vistas estáticas llegan con w = 1.
      float estado = max(0.0, -aWheelFx.w);
      if (aWheelFx.y >= 0.0 && estado >= 64.0) {
        vec2 eje = vec2(instanceMatrix[0].y, instanceMatrix[1].y);
        vec2 arriba = eje / max(0.001, length(eje));
        float abajo = -dot(arriba, position.xy);
        float carga = floor(estado / 64.0) / 63.0;
        transformed.xy += arriba * max(0.0, abajo - (0.36 - 0.009 * carga));
        transformed.z *= 1.0 + 0.038 * carga * smoothstep(0.28, 0.36, abajo);
      }
      if (aWheelFx.y < 0.0) {
        vec2 arriba = normalize(vec2(instanceMatrix[0].y, instanceMatrix[1].y));
        float abajo = -dot(arriba, position.xy);
        transformed.xy += arriba * max(0.0, abajo - 0.24);
        transformed.z *= 1.0 + 0.26 * smoothstep(0.14, 0.29, abajo) * smoothstep(0.226, 0.28, length(position.xy));
      }
      #endif`)
    .replace("#include <color_vertex>", `float disc = step(color.g, -0.5);
      vColor = vec4(INST_COL * color.r + vec3(pow(max(color.g, 0.0), 2.2)) + vec3(0.05) * disc, 1.0);
      vMetal = color.b; vDisc = disc; vBrake = aBrake; vBarro = fract(max(0.0, -aWheelFx.w)) * 2.0; vGrain = mod(floor(max(0.0, -aWheelFx.w)), 64.0) / 63.0; vSpd = aWheelFx.x; vWear = abs(aWheelFx.y); vAro = aWheelFx.z; vLP = position;
      // En RGB lineal solo dominan el verde en I y el azul en W. El blanco de H es neutro.
      vWetTyre = INST_COL.b > max(INST_COL.r, INST_COL.g) + 0.15 ? 2.0 :
                 INST_COL.g > max(INST_COL.r, INST_COL.b) + 0.15 ? 1.0 : 0.0;`);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFocosGoma; varying vec3 vLP; varying float vMetal, vDisc, vBrake, vWetTyre, vSpd, vWear, vAro, vBarro, vGrain;")
    .replace("vec3 totalEmissiveRadiance = emissive;", "float groove = 0.0;\nvec3 totalEmissiveRadiance = emissive;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      float rad = length(vLP.xy), ang = atan(vLP.y, vLP.x);
      float blurK = smoothstep(0.12, 0.62, vSpd);
      float isSide = step(0.145, abs(vLP.z)) * step(0.22, rad) * (1.0 - vDisc);
      float isTread = (1.0 - step(0.145, abs(vLP.z))) * step(0.32, rad);
      if (isSide > 0.5 && rad > 0.245 && rad < 0.303) {
        // Dos filetes y marcas inclinadas. Al girar o alejarse se funden para evitar parpadeos.
        float d = abs(rad - 0.274);
        float aa = clamp(fwidth(rad), 0.0007, 0.01);
        float lejos = max(blurK, smoothstep(0.005, 0.01, aa));
        float a = abs(sin(ang * 2.0));
        float trazo = 1.0 - smoothstep(0.005 - aa, 0.005 + aa, abs(d - 0.018));
        float marca = smoothstep(-0.2, 0.2, cos(48.0 * ang + rad * 113.0)) * (1.0 - smoothstep(0.21, 0.27, a));
        float tinta = mix(marca, trazo, smoothstep(0.28, 0.34, a));
        diffuseColor.rgb = mix(vec3(0.006), diffuseColor.rgb, mix(tinta, 0.52 * (1.0 - smoothstep(0.011, 0.024, d)), lejos));
      }
      if (vAro > 0.5 && vMetal > 0.5 && rad > 0.188 && rad < 0.227) {
        // Medio aro azul y tres sectores de 60° en la otra mitad.
        // El desenfoque de giro converge al promedio ponderado de las cuatro pinturas.
        vec3 azul = vec3(0.054, 0.242, 0.905);
        vec3 rojo = vec3(0.823, 0.058, 0.035);
        vec3 amarillo = vec3(0.973, 0.503, 0.002);
        vec3 verde = vec3(0.034, 0.381, 0.080);
        vec3 sector = vLP.x >= 0.0 ? azul : abs(vLP.y) < 0.5 * rad ? amarillo : vLP.y > 0.0 ? rojo : verde;
        vec3 promedio = (3.0 * azul + rojo + amarillo + verde) / 6.0;
        diffuseColor.rgb = vAro > 1.5 ? vec3(0.86) : mix(sector, promedio, blurK) * 1.65;
      }
      if (vDisc > 0.5) {
        float ranura = smoothstep(0.54, 0.95, sin(ang * 32.0 + rad * 34.0));
        diffuseColor.rgb *= 0.52 + 0.18 * cos(rad * 230.0) - 0.25 * ranura * (1.0 - blurK);
      }
      // Filtrado por huella del píxel, también con el coche detenido lejos de la cámara.
      float pixelGoma = max(length(fwidth(vLP)), 0.0005);
      float detalleGoma = (1.0 - blurK) * (1.0 - smoothstep(0.005, 0.022, pixelGoma));
      float pulido = 0.0, veta = 0.0;
      if (isTread > 0.5) {
        float z = abs(vLP.z);
        float vueltas = ang / 6.2831853;
        float gr = fract(sin(mod(floor(vueltas * 120.0), 120.0) * 12.989 + floor(vLP.z * 155.0) * 78.233) * 43758.545);
        // Pulido longitudinal, abrasión irregular de los hombros y restos de goma.
        float bandas = 0.5 + 0.5 * sin(vLP.z * 235.0 + sin(vLP.z * 86.0));
        float hombro = smoothstep(0.075, 0.135, z);
        // El giro promedia las motas, pero conserva las estrías paralelas al avance.
        // Limitar la frecuencia según los metros por píxel evita que vibren en la toma de TV.
        float cercaGoma = 1.0 - smoothstep(0.005, 0.019, pixelGoma);
        float estrias = sin(vLP.z * 512.0 + 2.8 * sin(vLP.z * 154.0));
        veta = cercaGoma * (0.54 * (bandas - 0.5) + 0.19 * estrias + 0.17 * hombro);
        diffuseColor.rgb += vec3(0.011, 0.0105, 0.010) * cercaGoma * (1.0 + veta);
        pulido = smoothstep(0.04, 1.0, vWear) * (0.44 + 0.38 * bandas + 0.18 * hombro);
        float marcas = smoothstep(0.42, 0.98, vWear) * smoothstep(0.66, 0.94, gr) * detalleGoma;
        float raspado = smoothstep(0.25, 0.95, vWear) * (0.25 + 0.75 * hombro) * detalleGoma;
        diffuseColor.rgb += vec3(0.008, 0.0075, 0.007) * raspado * smoothstep(0.52, 0.91, gr + 0.12 * bandas);
        diffuseColor.rgb *= 1.0 + 0.16 * (gr - 0.5) * detalleGoma + 0.95 * pulido - marcas * (0.45 + 0.5 * hombro);
        float restos = mix(gr, 0.5, blurK);
        float grumos = smoothstep(0.52, 0.88, restos + 0.24 * bandas);
        diffuseColor.rgb *= 1.0 + vGrain * (0.46 * bandas - 0.83 * grumos);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.072, 0.033), vBarro * (0.25 + 0.7 * restos));
        if (vSpd < 0.0) diffuseColor.rgb += vec3(0.055) * smoothstep(0.4, 0.9, gr);
        if (vWetTyre > 0.5) {
          float aaGoma = min(0.016, pixelGoma * 0.42);
          float desfase = step(0.0, vLP.z) * 0.5;
          float longitudinal = 0.0;
          float ramal;
          if (vWetTyre > 1.5) {
            // Lluvia extrema: cuatro colectores y tacos cortos.
            float ancho = 0.0065 * (1.0 - 0.32 * pulido);
            float canal = min(abs(z - 0.026), abs(z - 0.089));
            longitudinal = 1.0 - smoothstep(ancho - aaGoma, ancho + aaGoma, canal);
            float fase = vueltas * 44.0 + z * (10.0 - 31.0 * z) + desfase;
            float distancia = abs(fract(fase) - 0.5) * (2.26 / 44.0);
            float corte = smoothstep(0.005, 0.014, z) * (1.0 - smoothstep(ancho - aaGoma, ancho + aaGoma, distancia));
            ramal = mix(0.21, corte, detalleGoma);
          } else {
            // Intermedio: arcos alternos que salen casi longitudinales y se abren al hombro.
            // La pendiente local mantiene el ancho perpendicular al surco.
            float u = z / 0.145;
            float arco = u * (2.35 - u * (1.85 - 0.55 * u));
            float pendienteArco = 2.35 - u * (3.70 - 1.65 * u);
            float fase = vueltas * 28.0 + arco * (0.145 * 28.0 / 2.26) + desfase;
            float distancia = abs(fract(fase) - 0.5) * (2.26 / 28.0) * inversesqrt(1.0 + pendienteArco * pendienteArco);
            float ancho = (0.0038 + 0.0016 * u) * (1.0 - 0.32 * pulido);
            float corte = smoothstep(0.002, 0.012, z) * (1.0 - smoothstep(ancho - aaGoma, ancho + aaGoma, distancia));
            ramal = mix(0.10, corte, detalleGoma);
          }
          groove = max(longitudinal, ramal) * (1.0 - 0.74 * smoothstep(0.1, 1.0, vWear));
          diffuseColor.rgb *= 1.0 - 0.86 * groove;
        }
      }`)
    .replace("#include <opaque_fragment>", `
      // Los focos blancos dominan el rebote naranja del entorno nocturno en la goma.
      // Se conserva el pigmento de los flancos, el barro y el brillo del disco.
      float luzGoma = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(luzGoma), uFocosGoma * isTread * (1.0 - vBarro) * 0.88);
      #include <opaque_fragment>`)
    .replace("#include <roughnessmap_fragment>", "float tyreR = vWetTyre > 0.5 ? mix(0.46, 0.72, vWear) : mix(0.68, 0.84, vWear); float roughnessFactor = mix(mix(tyreR + 0.14 * veta - 0.26 * pulido + 0.22 * groove, 0.3, vMetal), 0.45, vDisc);")
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      // Relieve en espacio de vista. La profundidad cae al gastarse la banda.
      vec2 pendiente = vec2(dFdx(groove), dFdy(groove)) * (0.0022 / pixelGoma);
      normal = normalize(normal + vec3(pendiente, 0.0));`)
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(vMetal * (1.0 - 0.78 * min(vAro, 1.0) * step(0.188, rad)), 0.7, vDisc);")
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if (vDisc > 0.0 && vBrake > 0.02) {
        float calor = smoothstep(0.02, 1.25, vBrake);
        vec3 incandescencia = mix(vec3(2.6, 0.1, 0.01), vec3(7.5, 1.95, 0.22), calor);
        totalEmissiveRadiance += incandescencia * vDisc * calor * (0.76 + 0.24 * smoothstep(0.08, 0.17, rad));
      }`);
};
return WHEEL_MAT;
}

/** Tubo de sección elíptica a lo largo de una curva suave; rad = [radio, achatamiento] en cada punto dado. */
function tubo(c, pts, rad, col, n, sides) {
  const cur = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.5);
  const P = cur.getPoints(n), rings = [], m = rad.length - 1;
  for (let i = 0; i <= n; i++) {
    const t = cur.getTangentAt(i / n), ref = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(t, ref).normalize(), v = new THREE.Vector3().crossVectors(t, u);
    const f = (i / n) * m, k = Math.min(m - 1, Math.floor(f)), w = f - k;
    const r = rad[k][0] + (rad[k + 1][0] - rad[k][0]) * w, fl = rad[k][1] + (rad[k + 1][1] - rad[k][1]) * w;
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      ring.push([P[i].x + u.x * Math.cos(a) * r + v.x * Math.sin(a) * r * fl, P[i].y + u.y * Math.cos(a) * r + v.y * Math.sin(a) * r * fl, P[i].z + u.z * Math.cos(a) * r + v.z * Math.sin(a) * r * fl]);
    }
    rings.push(ring);
  }
  skin(c, rings, () => col, 0.8);
}

/** Mandos del volante: [alto, lado, color, rótulo]. El lado positivo es la derecha del piloto. */
const BOTONES = [
  [0.050, -0.076, [0.90, 0.15, 0.10], "PIT"], [0.027, -0.076, [0.15, 0.55, 0.95], "BEBER"], [0.004, -0.076, [0.95, 0.78, 0.10], "−10"], [-0.019, -0.076, [0.88, 0.89, 0.92], "OK"],
  [0.038, -0.097, [0.15, 0.78, 0.35], "N"], [0.012, -0.097, [0.92, 0.42, 0.08], "SC"],
  [0.050, 0.076, [0.15, 0.78, 0.35], "RADIO"], [0.027, 0.076, [0.72, 0.25, 0.85], "ADEL"], [0.004, 0.076, [0.95, 0.78, 0.10], "+10"], [-0.019, 0.076, [0.88, 0.89, 0.92], "PANT"],
  [0.038, 0.097, [0.15, 0.55, 0.95], "ERS"], [0.012, 0.097, [0.90, 0.15, 0.10], "LLU"],
];
/** Ruletas de abajo: [lado, color del capuchón, rótulo, posición de la aguja (rad)]. */
const RULETAS = [[-0.047, [0.90, 0.15, 0.10], "MOTOR", -0.7], [0, [0.95, 0.78, 0.10], "DIF", 0.35], [0.047, [0.15, 0.55, 0.95], "FRENO", 0.9]];
const RULETA_Y = -0.041;

/** Serigrafía del volante: rótulos, escalas de las ruletas y tornillos. Va sobre el frontal, detrás de los botones. */
export const SERIGRAFIA = { ancho: 0.264, alto: 0.15 };
export function dibujaSerigrafia(g, W, H) {
  const m = W / SERIGRAFIA.ancho, px = (z) => W / 2 + z * m, py = (y) => H / 2 - y * m;
  g.clearRect(0, 0, W, H);
  g.textAlign = "center"; g.textBaseline = "middle";
  const rotulo = (t, z, y, alto, color) => { g.font = `700 ${Math.round(alto * m)}px 'Titillium Web', sans-serif`; g.fillStyle = color; g.fillText(t, px(z), py(y)); };
  for (const [y, z, col, t] of BOTONES) {
    g.strokeStyle = `rgb(${col.map((v) => Math.round(v * 255)).join(",")})`; g.lineWidth = 0.0009 * m;
    g.beginPath(); g.arc(px(z), py(y), 0.0091 * m, 0, 2 * Math.PI); g.stroke();
    rotulo(t, z, y - 0.0117, 0.0043, "#e8ebf0");
  }
  for (const [z, , t] of RULETAS) {
    for (let i = 0; i < 11; i++) {
      const a = (-130 + 26 * i) * Math.PI / 180, r0 = 0.0132, r1 = i % 5 ? 0.0150 : 0.0160;
      g.strokeStyle = i > 8 ? "#ff5a48" : "#e8ebf0"; g.lineWidth = 0.0008 * m;
      g.beginPath(); g.moveTo(px(z + Math.sin(a) * r0), py(RULETA_Y + Math.cos(a) * r0)); g.lineTo(px(z + Math.sin(a) * r1), py(RULETA_Y + Math.cos(a) * r1)); g.stroke();
    }
    rotulo(t, z, RULETA_Y - 0.0168, 0.0046, "#e8ebf0");
  }
  // tornillos del marco de la pantalla
  for (const z of [-0.0648, 0.0648]) for (const y of [-0.0225, 0.0615]) {
    g.fillStyle = "#8d939d"; g.beginPath(); g.arc(px(z), py(y), 0.0014 * m, 0, 2 * Math.PI); g.fill();
    g.fillStyle = "#23262c"; g.beginPath(); g.arc(px(z), py(y), 0.0006 * m, 0, 2 * Math.PI); g.fill();
  }
}

/** Volante de F1 detallado en carbono con levas, ruletas metálicas, guantes cosidos y mangas ignífugas. */
export function steerGeometry() {
  const c = collect();
  const s = new THREE.Shape();
  s.moveTo(-0.142, -0.056); s.lineTo(-0.132, 0.056); s.lineTo(-0.075, 0.080);
  s.lineTo(0.075, 0.080); s.lineTo(0.132, 0.056); s.lineTo(0.142, -0.056);
  s.lineTo(0.082, -0.078); s.lineTo(0.060, -0.064); s.lineTo(-0.060, -0.064); s.lineTo(-0.082, -0.078);
  s.closePath();
  // cuerpo principal en fibra de carbono (aPart = 3)
  c.part = 3;
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.0045, bevelSize: 0.0045, bevelSegments: 2 });
  body.rotateY(Math.PI / 2).translate(-0.011, 0, 0);
  c.add(body, [0.10, 0.105, 0.115]);
  c.part = 4;
  // levas de cambio en carbono detrás del volante
  for (const sg of [1, -1]) {
    c.add(new THREE.BoxGeometry(0.006, 0.028, 0.052).translate(0.018, 0.006, 0.078 * sg), [0.09, 0.095, 0.105]);
    c.add(new THREE.BoxGeometry(0.005, 0.020, 0.044).translate(0.018, -0.024, 0.072 * sg), [0.09, 0.095, 0.105]);
  }
  c.part = 0;
  // marco de pantalla, visera superior de LEDs y botones de colores
  c.add(new THREE.BoxGeometry(0.014, 0.076, 0.126).translate(-0.014, 0.014, 0), [0.02, 0.022, 0.028]);
  c.add(new THREE.BoxGeometry(0.016, 0.009, 0.116).translate(-0.016, 0.056, 0), [0.025, 0.028, 0.034]);
  // cada pieza mira al piloto (−x)
  const disco = (r0, r1, alto, x, y, z, col, lados = 12) => c.keep(new THREE.CylinderGeometry(r1, r0, alto, lados).rotateZ(Math.PI / 2).translate(x, y, z), col);
  for (const [y, z, col] of BOTONES) {
    disco(0.0084, 0.0080, 0.005, -0.0178, y, z, [0.03, 0.032, 0.038]); // aro protector
    disco(0.0066, 0.0066, 0.006, -0.0200, y, z, col);
    disco(0.0066, 0.0048, 0.0016, -0.0238, y, z, col.map((v) => Math.min(1, v * 1.12))); // canto biselado
  }
  // ruletas: base y corona de aluminio moleteado (aPart = 2), capuchón de color y aguja
  for (const [z, col, , a] of RULETAS) {
    c.part = 2;
    disco(0.0118, 0.0118, 0.004, -0.0172, RULETA_Y, z, [0.34, 0.36, 0.40], 16);
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2;
      c.add(new THREE.BoxGeometry(0.009, 0.0028, 0.0034).rotateX(-t).translate(-0.0232, RULETA_Y + Math.cos(t) * 0.0094, z + Math.sin(t) * 0.0094), [0.72, 0.75, 0.80]);
    }
    c.part = 0;
    disco(0.0090, 0.0086, 0.010, -0.0235, RULETA_Y, z, [0.05, 0.054, 0.062], 16);
    disco(0.0058, 0.0052, 0.0016, -0.0292, RULETA_Y, z, col);
    c.add(new THREE.BoxGeometry(0.0012, 0.0082, 0.0017).translate(0, 0.0052, 0).rotateX(a).translate(-0.0303, RULETA_Y, z), [0.96, 0.97, 1]);
  }
  c.part = 2;
  // ruletas de pulgar en aluminio
  for (const sg of [1, -1]) {
    c.keep(new THREE.CylinderGeometry(0.012, 0.012, 0.009, 10).translate(-0.005, 0.050, 0.102 * sg), [0.78, 0.80, 0.84]);
  }
  c.part = 0;
  // brazos: manga ignífuga Nomex que se afina hacia la muñeca, puño acanalado, guante cosido con nudillos y velcro
  const blob = (r, x, y, z, col) => c.keep(new THREE.SphereGeometry(1, 10, 8).scale(r[0], r[1], r[2]).translate(x, y, z), col);
  const loft = (pts, rad, col, n = 10, sides = 12) => tubo(c, pts, rad, col, n, sides);
  const SUIT = [0.76, 0.77, 0.80], SUIT2 = [0.60, 0.62, 0.66], CUFF = [0.85, 0.86, 0.89], GLOVE = [0.055, 0.06, 0.072], GLOVE2 = [0.11, 0.12, 0.14], GRIP = [0.16, 0.17, 0.20], SEAM = [0.90, 0.91, 0.94];
  for (const sg of [1, -1]) {
    const hz = 0.136 * sg;
    // brazo entero (aPart = 1 para teñir el mono ignífugo con el color del equipo y textura Nomex en map3d.ts)
    c.part = 1;
    loft([[-0.60, 0.045, 0.235 * sg], [-0.49, -0.005, 0.252 * sg], [-0.37, -0.098, 0.244 * sg]], [[0.060, 0.94], [0.053, 0.94], [0.046, 0.98]], SUIT, 8, 14);
    blob([0.052, 0.048, 0.048], -0.37, -0.098, 0.244 * sg, SUIT2); // pliegue del codo
    loft([[-0.37, -0.098, 0.244 * sg], [-0.27, -0.088, 0.224 * sg], [-0.16, -0.054, 0.184 * sg], [-0.076, -0.020, 0.148 * sg]], [[0.045, 0.98], [0.048, 0.91], [0.039, 0.89], [0.028, 0.92]], SUIT, 14, 14);
    c.part = 0;
    // costura / ribete exterior a lo largo del antebrazo
    loft([[-0.35, -0.088, 0.276 * sg], [-0.24, -0.076, 0.252 * sg], [-0.11, -0.034, 0.186 * sg]], [[0.007, 0.8], [0.0065, 0.8], [0.0055, 0.8]], SEAM, 8, 6);
    // Puño elástico del mono, guante y su correa: cada capa nace dentro de la anterior y sube a un radio claramente
    // mayor. Con radios casi iguales las caras se cruzaban y el borde salía dentado.
    const capa = (x0, x1, r, col) => {
      const p = (x) => { const t = (x + 0.088) / 0.066; return [x, -0.026 + 0.026 * t, (0.153 - 0.017 * t) * sg]; };
      loft([p(x0), p(x0 + 0.002), p(x1 - 0.002), p(x1)], [[0.024, 0.92], [r, 0.92], [r, 0.92], [0.024, 0.92]], col, 12, 20);
    };
    capa(-0.094, -0.050, 0.0345, CUFF);
    capa(-0.062, -0.020, 0.0370, GLOVE);
    capa(-0.050, -0.039, 0.0390, GLOVE2);
    // dorso de la mano con refuerzo de nudillos y empuñadura del volante
    blob([0.041, 0.044, 0.034], -0.02, 0.004, hz, GLOVE);
    blob([0.012, 0.036, 0.022], -0.028, 0.005, hz + 0.016 * sg, GLOVE2);
    blob([0.015, 0.036, 0.026], 0.0, 0.0, hz + 0.014 * sg, GRIP);
    for (let i = 0; i < 4; i++) {
      const y = 0.036 - i * 0.021, rr = 0.0108 - i * 0.0004;
      blob([0.013, 0.012, 0.012], -0.028, y, hz + 0.004 * sg, GLOVE2); // nudillo reforzado
      c.part = i < 2 ? 5 + i : 0; // índice y corazón
      loft([[-0.032, y, 0.12 * sg], [-0.03, y, 0.152 * sg], [-0.002, y, 0.162 * sg], [0.026, y, 0.152 * sg], [0.032, y, 0.126 * sg]], [[rr, 1], [rr, 1], [rr * 0.9, 1], [rr * 0.82, 1]], GLOVE, 8, 8);
    }
    // Ribete claro del guante y banda de agarre sobre la correa.
    capa(-0.0615, -0.0555, 0.0385, SEAM);
    loft([[-0.061, 0.006, hz], [-0.059, 0.018, hz], [-0.053, 0.027, hz]], [[0.003, 0.8], [0.003, 0.8]], GRIP, 3, 6);
    // pulgar en dos falanges apoyado en la cara trasera del volante
    loft([[-0.04, 0.055, 0.13 * sg], [-0.03, 0.062, 0.108 * sg], [-0.016, 0.07, 0.092 * sg]], [[0.013, 1], [0.0115, 1], [0.0095, 1]], GLOVE, 5, 8);
  }
  return c.done();
}

/**
 * Torso superior del piloto fijo al chasis (no gira con el volante): hombros con charreteras FIA, pecho del mono
 * ignífugo, cuello con pasamontañas, collarín HANS de carbono y arneses de 6 puntos con hebillas metálicas.
 * Usa el mismo sistema de coordenadas que steerGeometry() (origen en steerPos con mTilt y DASH_K a bordo).
 */
export function driverTorsoGeometry() {
  const c = collect();
  const blob = (r, x, y, z, col) => c.keep(new THREE.SphereGeometry(1, 16, 12).scale(r[0], r[1], r[2]).translate(x, y, z), col);
  const loft = (pts, rad, col, n = 10, sides = 12) => tubo(c, pts, rad, col, n, sides);
  const SUIT = [0.76, 0.77, 0.80], SUIT_D = [0.58, 0.60, 0.64], EPAUL = [0.90, 0.91, 0.94];
  const BALA = [0.04, 0.042, 0.05], CARBON = [0.10, 0.105, 0.118], BELT = [0.14, 0.15, 0.17], BELT_R = [0.76, 0.08, 0.07], METAL = [0.78, 0.80, 0.84];

  // pecho y hombros en tejido Nomex del color del equipo (aPart = 1), siempre por debajo del casco
  c.part = 1;
  blob([0.14, 0.095, 0.21], -0.52, -0.155, 0, SUIT);
  blob([0.13, 0.085, 0.17], -0.40, -0.215, 0, SUIT_D);
  for (const sg of [1, -1]) {
    blob([0.075, 0.062, 0.088], -0.54, -0.065, 0.215 * sg, SUIT); // deltoides/hombro alineado con el brazo
  }

  // charreteras FIA de extracción sobre los hombros (aPart = 0)
  c.part = 0;
  for (const sg of [1, -1]) {
    c.add(new THREE.BoxGeometry(0.095, 0.010, 0.032).rotateZ(-0.22).translate(-0.535, -0.012, 0.212 * sg), EPAUL);
  }

  // collarín HANS de fibra de carbono (aPart = 3): yugo curvo bajo la base del casco, apoyado sobre los hombros
  c.part = 3;
  loft([
    [-0.39, -0.095, 0.142], [-0.47, -0.042, 0.140], [-0.56, -0.018, 0.125],
    [-0.63, -0.012, 0.070], [-0.65, -0.010, 0.0],
    [-0.63, -0.012, -0.070], [-0.56, -0.018, -0.125], [-0.47, -0.042, -0.140], [-0.39, -0.095, -0.142],
  ], [[0.013, 1.8], [0.016, 1.8], [0.017, 1.6], [0.018, 1.3], [0.018, 1.2], [0.018, 1.3], [0.017, 1.6], [0.016, 1.8], [0.013, 1.8]], CARBON, 18, 10);

  // arneses de 6 puntos (cintas sobre el HANS bajando por el pecho) + almohadillas rojas FIA
  c.part = 0;
  for (const sg of [1, -1]) {
    loft([[-0.56, -0.010, 0.122 * sg], [-0.47, -0.032, 0.132 * sg], [-0.38, -0.105, 0.118 * sg], [-0.30, -0.195, 0.068 * sg]], [[0.011, 2.4], [0.012, 2.4], [0.011, 2.3], [0.010, 2.1]], BELT, 12, 8);
    // almohadilla roja de hombro sobre la cinta
    loft([[-0.51, -0.016, 0.128 * sg], [-0.42, -0.065, 0.128 * sg]], [[0.014, 2.3], [0.014, 2.3]], BELT_R, 5, 8);
  }

  // reguladores metálicos de los arneses y cierre central giratorio (aPart = 2)
  c.part = 2;
  for (const sg of [1, -1]) {
    c.add(new THREE.BoxGeometry(0.024, 0.010, 0.048).rotateZ(-0.55).translate(-0.395, -0.092, 0.122 * sg), METAL);
  }
  c.keep(new THREE.CylinderGeometry(0.028, 0.030, 0.014, 14).rotateZ(-0.75).translate(-0.295, -0.215, 0), METAL);

  return c.done();
}

/**
 * Lo que ve el piloto al bajar la vista: piernas con el mono del equipo, cinturones y el interior del habitáculo.
 * En ejes del coche (x hacia delante, y hacia arriba). Solo se dibuja en el coche propio con la cámara de piloto,
 * donde se abre la tapa de carbono con la que el modelo cierra el habitáculo (`uOjos` en makeCarMaterial).
 */
export function driverBodyGeometry() {
  const c = collect();
  const loft = (pts, rad, col, n = 10, sides = 12) => tubo(c, pts, rad, col, n, sides);
  const caja = (x0, x1, y0, y1, z0, z1, col) => c.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), col);
  const SUIT = [0.76, 0.77, 0.80], SUIT_D = [0.56, 0.58, 0.62], SEAM = [0.90, 0.91, 0.94], FOAM = [0.075, 0.08, 0.092], FOAM2 = [0.11, 0.116, 0.13];
  const BELT = [0.14, 0.15, 0.17], BELT_R = [0.76, 0.08, 0.07], METAL = [0.78, 0.80, 0.84], CARBON = [0.10, 0.105, 0.118];
  // bañera de carbono: suelo, costados y mamparo
  c.part = 3;
  for (const sg of [1, -1]) caja(-0.1, 1.25, 0.26, 0.60, sg > 0 ? 0.205 : -0.225, sg > 0 ? 0.225 : -0.205, CARBON);
  caja(1.25, 1.27, 0.26, 0.64, -0.24, 0.24, CARBON);
  // acolchado de los costados, en tres piezas con su junta
  c.part = 0;
  caja(-0.1, 1.25, 0.26, 0.28, -0.24, 0.24, [0.012, 0.012, 0.014]);
  for (const sg of [1, -1]) for (const [x0, x1] of [[0.10, 0.37], [0.38, 0.62], [0.63, 0.84]]) {
    loft([[x0, 0.575, 0.196 * sg], [(x0 + x1) / 2, 0.578, 0.194 * sg], [x1, 0.575, 0.196 * sg]], [[0.022, 1.5], [0.024, 1.5], [0.022, 1.5]], FOAM2, 2, 8);
    caja(x0, x1, 0.40, 0.56, sg > 0 ? 0.190 : -0.206, sg > 0 ? 0.206 : -0.190, FOAM);
  }
  // abdomen, muslos que suben a las rodillas y espinillas que se pierden bajo el salpicadero
  c.part = 1;
  c.keep(new THREE.SphereGeometry(1, 10, 6).scale(0.17, 0.10, 0.165).translate(0.27, 0.42, 0), SUIT);
  for (const sg of [1, -1]) {
    loft([[0.26, 0.385, 0.085 * sg], [0.46, 0.445, 0.100 * sg], [0.64, 0.500, 0.108 * sg], [0.76, 0.522, 0.108 * sg]], [[0.085, 0.95], [0.080, 0.95], [0.070, 0.95], [0.062, 0.98]], SUIT, 10, 14);
    c.keep(new THREE.SphereGeometry(1, 12, 8).scale(0.070, 0.061, 0.061).translate(0.775, 0.520, 0.108 * sg), SUIT);
    loft([[0.78, 0.515, 0.108 * sg], [0.98, 0.440, 0.100 * sg], [1.20, 0.350, 0.090 * sg]], [[0.060, 0.98], [0.052, 1], [0.042, 1]], SUIT_D, 5, 10);
  }
  c.part = 0;
  for (const sg of [1, -1]) {
    // franja clara del mono por encima del muslo y la espinilla, entre dos pespuntes, y refuerzo de la rodilla
    const arriba = [[0.36, 0.494], [0.50, 0.535], [0.64, 0.570], [0.76, 0.584], [0.84, 0.566], [0.96, 0.502], [1.08, 0.448]];
    loft(arriba.map(([x, y]) => [x, y - 0.002, 0.100 * sg]), [[0.0100, 0.32], [0.0100, 0.32]], SEAM, 14, 6);
    for (const dz of [-0.017, 0.017]) loft(arriba.map(([x, y]) => [x, y - 0.0035, (0.100 + dz) * sg]), [[0.0014, 1], [0.0014, 1]], SEAM, 14, 4);
    c.keep(new THREE.SphereGeometry(1, 14, 10).scale(0.052, 0.020, 0.040).rotateZ(-0.12).translate(0.775, 0.5635, 0.108 * sg), [0.13, 0.14, 0.16]);
    // rodillera de espuma contra el costado
    caja(0.70, 0.84, 0.47, 0.57, sg > 0 ? 0.166 : -0.192, sg > 0 ? 0.192 : -0.166, FOAM2);
    // cinturón de la cadera y cinta de la entrepierna
    loft([[0.28, 0.505, 0.030 * sg], [0.31, 0.490, 0.100 * sg], [0.27, 0.420, 0.172 * sg]], [[0.021, 0.38], [0.023, 0.38], [0.021, 0.38]], BELT_R, 8, 8);
    loft([[0.31, 0.512, 0.018 * sg], [0.42, 0.455, 0.022 * sg], [0.52, 0.380, 0.026 * sg]], [[0.017, 0.4], [0.017, 0.4], [0.017, 0.4]], BELT, 8, 8);
  }
  // cierre giratorio del arnés
  c.part = 2;
  c.keep(new THREE.CylinderGeometry(0.030, 0.032, 0.014, 16).rotateZ(-0.35).translate(0.295, 0.522, 0), METAL);
  return c.done();
}

// ------------------------------------------------------------------ modelos externos (.glb + Draco)
let glbCache = null; // Promise<{ carBase, wheelBase } | null>

function normName(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function classifyMesh(name) {
  if (/rueda|wheel|tyre|tire|rim|llanta/.test(name)) return { wheel: true };
  if (/aleron_del|front_wing|frontwing|ala_del/.test(name)) return { part: 1, col: TEAM };
  if (/luz|rain_light|taillight|tail_light|brake_light/.test(name)) return { part: 0, col: RED };
  if (/casco|helmet|driver|piloto/.test(name)) return { part: 0, col: HELM };
  if (/carbono|carbon|suelo|floor|difusor|diffuser|halo|susp|wishbone|brake|freno|cockpit|seat|escape|exhaust/.test(name)) return { part: 0, col: BLACK };
  if (/acento|accent|secundario|stripe|franja/.test(name)) return { part: 0, col: ACC };
  return { part: 0, col: TEAM };
}

function normalizeCarBounds(g) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  if (!b || b.isEmpty()) return;
  const sz = new THREE.Vector3(), ctr = new THREE.Vector3();
  b.getSize(sz); b.getCenter(ctr);
  const s = sz.x < 4.5 || sz.x > 6.5 ? 5.6 / Math.max(0.01, sz.x) : 1;
  const dx = sz.x < 4.5 || sz.x > 6.5 ? 0.25 - ctr.x * s : 0;
  const dy = b.min.y * s < -0.08 || b.min.y * s > 0.25 ? 0.04 - b.min.y * s : 0;
  const dz = Math.abs(ctr.z * s) > 0.15 ? -ctr.z * s : 0;
  if (s !== 1 || dx || dy || dz) g.applyMatrix4(new THREE.Matrix4().makeScale(s, s, s).setPosition(dx, dy, dz));
}

function normalizeWheelBounds(g) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  if (!b || b.isEmpty()) return;
  const sz = new THREE.Vector3(), ctr = new THREE.Vector3();
  b.getSize(sz); b.getCenter(ctr);
  const rad = Math.max(sz.x, sz.y) * 0.5;
  const s = rad > 0.01 ? 0.36 / rad : 1;
  g.applyMatrix4(new THREE.Matrix4().makeTranslation(-ctr.x, -ctr.y, -ctr.z));
  if (s !== 1) g.scale(s, s, s);
}

/** Convierte una escena glTF al formato de atributos y colores de vértice de CAR_MAT y WHEEL_MAT. */
export function extractCarFromGltf(root, separateWheel = false) {
  const carC = collect(), whlC = collect();
  let hasCar = false, hasWhl = false;
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const tag = classifyMesh(normName(`${o.name} ${o.material?.name || ""}`));
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const ni = g.index ? g.toNonIndexed() : g;
    if (!ni.attributes.normal) ni.computeVertexNormals();
    if (tag.wheel) {
      if (separateWheel && !hasWhl) { whlC.keep(ni, [0, 0.05, 0]); hasWhl = true; }
      return;
    }
    carC.part = tag.part;
    carC.keep(ni, tag.col);
    hasCar = true;
  });
  let carBase = null, wheelBase = null;
  if (hasCar) {
    carBase = carC.done();
    normalizeCarBounds(carBase);
    prepararCasco(carBase, true);
    // etiquetar la cámara en T (parte superior de la toma de aire) y el plano superior del alerón trasero (DRS/MO)
    const pos = carBase.attributes.position, prt = carBase.attributes.aPart, colAttr = carBase.attributes.color;
    if (pos && colAttr) {
      let mx = 0, my = 0, mz = 0, mn = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (y > 1.07 && x > -0.68 && x < 0.18 && Math.abs(z) < 0.26) colAttr.setXYZ(i, TCAM[0], TCAM[1], TCAM[2]);
        if (x > 0.62 && x < 1.15 && y > 0.66 && y < 0.86 && z > 0.48 && z < 0.84) { mx += x; my += y; mz += z; mn++; }
      }
      colAttr.needsUpdate = true;
      if (mn > 4) carBase.userData.mirrorPos = [mx / mn - 0.055, my / mn + 0.032, mz / mn];
    }
    if (pos && prt) {
      let hasFlap = false;
      for (let i = 0; i < prt.count; i++) if (prt.getX(i) > 1.5) { hasFlap = true; break; }
      if (!hasFlap) {
        // Los vértices repetidos de una misma junta deben girar juntos para
        // evitar grietas. El labio del plano fijo también supera los 85 cm.
        for (let i = 0; i < pos.count; i++) {
          if (pos.getX(i) < -2.18 && pos.getY(i) > 0.82 && Math.abs(pos.getZ(i)) < 0.51) prt.setX(i, 3);
        }
        prt.needsUpdate = true;
      }
    }
  }
  if (hasWhl) {
    wheelBase = whlC.done();
    normalizeWheelBounds(wheelBase);
    wheelBase.setAttribute("aBrake", new THREE.BufferAttribute(new Float32Array(wheelBase.attributes.position.count), 1));
    wheelBase.setAttribute("aWheelFx", new THREE.BufferAttribute(new Float32Array(wheelBase.attributes.position.count * 2), 2));
  }
  return { carBase, wheelBase };
}

/** Carga de forma asíncrona el monoplaza .glb (con Draco) si existe en assets/models/manifest.json. */
export function loadCarAssets(onReady) {
  if (!glbCache) {
    glbCache = (async () => {
      try {
        const base = `${import.meta.env.BASE_URL}assets/models/`;
        const man = await jsonConReintentos(`${base}manifest.json`);
        if (!man?.car && !man?.wheel) return null;
        const loader = await getSharedDracoGltfLoader();
        const resolveUrl = (p) => (/^(https?:)?\//.test(p) ? p : p.startsWith("assets/") ? `${import.meta.env.BASE_URL}${p}` : `${base}${p}`);
        let carBase = null, wheelBase = null;
        if (man.car) {
          const gltf = await loader.loadAsync(resolveUrl(man.car));
          ({ carBase, wheelBase } = extractCarFromGltf(gltf.scene, !man.wheel));
        }
        if (man.wheel) {
          const gltf = await loader.loadAsync(resolveUrl(man.wheel));
          const wC = collect();
          let ok = false;
          gltf.scene.updateWorldMatrix(true, true);
          gltf.scene.traverse((o) => {
            if (!o.isMesh || !o.geometry) return;
            const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
            const ni = g.index ? g.toNonIndexed() : g;
            if (!ni.attributes.normal) ni.computeVertexNormals();
            wC.keep(ni, [0, 0.05, 0]); ok = true;
          });
          if (ok) {
            wheelBase = wC.done();
            normalizeWheelBounds(wheelBase);
            wheelBase.setAttribute("aBrake", new THREE.BufferAttribute(new Float32Array(wheelBase.attributes.position.count), 1));
            wheelBase.setAttribute("aWheelFx", new THREE.BufferAttribute(new Float32Array(wheelBase.attributes.position.count * 2), 2));
          }
        }
        const steer = Array.isArray(man.steer) && man.steer.length === 3 ? man.steer.map(Number) : null;
        const cam = Array.isArray(man.cam) && man.cam.length === 2 ? man.cam.map(Number) : null;
        // versión ligera opcional (resto de la parrilla y calidad baja): si falla, se queda la integrada
        let carLoBase = null;
        if (man.carLo) {
          try {
            const gltf = await loader.loadAsync(resolveUrl(man.carLo));
            carLoBase = extractCarFromGltf(gltf.scene, false).carBase;
          } catch { carLoBase = null; }
        }
        return carBase || wheelBase || carLoBase ? { carBase, wheelBase, carLoBase, steer, cam } : null;
      } catch (error) {
        console.warn("No se pudo cargar el monoplaza GLB. Se usa el modelo de respaldo.", error);
        return null;
      }
    })();
  }
  const pedido = glbCache;
  pedido.then((res) => {
    // si no ha llegado, la próxima pantalla lo vuelve a pedir
    if (!res) { if (glbCache === pedido) glbCache = null; return; }
    onReady({
      carGeo: res.carBase ? res.carBase.clone() : null,
      wheelGeo: res.wheelBase ? res.wheelBase.clone() : null,
      carLoGeo: res.carLoBase ? res.carLoBase.clone() : null,
      steer: res.steer,
      cam: res.cam,
      helmPivot: res.carBase?.userData?.helmPivot ?? null,
      mirrorPos: res.carBase?.userData?.mirrorPos ?? null,
    });
  });
}



/**
 * Vista previa del coche (creador de equipo): el monoplaza girando despacio en un estudio; se puede arrastrar para
 * girarlo. update(team) cambia color y librea; se para y libera la GPU solo cuando el lienzo sale de la página.
 */
export function createCarPreview(canvas, team) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  // un estudio sencillo para los reflejos de la pintura: cielo claro arriba, suelo oscuro abajo
  const pm = new THREE.PMREMGenerator(renderer), envS = new THREE.Scene();
  envS.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP; void main(){ float y = normalize(vP).y; gl_FragColor = vec4(mix(vec3(0.06), vec3(1.2, 1.18, 1.15), smoothstep(-0.2, 0.6, y)) + vec3(2.5) * smoothstep(0.9, 0.97, y), 1.0); }" })));
  let envRT = pm.fromScene(envS, 0.02); scene.environment = envRT.texture;
  new HDRLoader().load(`${import.meta.env.BASE_URL}assets/env/estudio.hdr`, (hdr) => {
    if (!alive) { hdr.dispose(); return; }
    const rt = pm.fromEquirectangular(hdr);
    hdr.dispose();
    const old = envRT; envRT = rt;
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.15;
    old.dispose();
  }, undefined, () => { /* respaldo procedural */ });
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 4); scene.add(sun);
  const U = { uFlood: { value: 0 }, uLight: { value: 0 } };
  let tex = liveryTexture([team]);
  const mat = makeCarMaterial(tex, U), wmat = makeWheelMaterial();
  let geo = carGeometry(true), wgeo = wheelGeometry(true);
  geo.setAttribute("aCol2", new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
  geo.setAttribute("aCarData", new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
  // casco de la vista previa: blanco con la franja del color del equipo
  const col = new THREE.Color();
  geo.setAttribute("aHelm", new THREE.InstancedBufferAttribute(new Float32Array(col.set("#eceef2").toArray()), 3));
  geo.setAttribute("aHelm2", new THREE.InstancedBufferAttribute(new Float32Array(col.set(team.color).toArray()), 3));
  const car = new THREE.InstancedMesh(geo, mat, 1);
  car.setMatrixAt(0, new THREE.Matrix4()); car.setColorAt(0, col.set(team.color));
  llantasEstaticas(wgeo, [team]);
  const wheels = new THREE.InstancedMesh(wgeo, wmat, 4), m = new THREE.Matrix4();
  [[1.8, 0.83, 0.92], [1.8, -0.83, 0.92], [-1.7, 0.82, 1.18], [-1.7, -0.82, 1.18]].forEach(([x, z, w], i) => { wheels.setMatrixAt(i, m.makeScale(1, 1, w).setPosition(x, 0.36, z)); wheels.setColorAt(i, col.set("#e8452c")); });
  loadCarAssets(({ carGeo, wheelGeo, carLoGeo }) => {
    carLoGeo?.dispose(); // la vista previa siempre se ve de cerca: solo usa la fina
    if (!alive) { carGeo?.dispose(); wheelGeo?.dispose(); return; }
    if (carGeo) {
      for (const a of ["aCol2", "aCarData", "aHelm", "aHelm2"]) carGeo.setAttribute(a, geo.attributes[a]);
      car.geometry = carGeo; geo.dispose(); geo = carGeo;
    }
    if (wheelGeo) {
      wheelGeo.setAttribute("aWheelFx", wgeo.attributes.aWheelFx);
      wheels.geometry = wheelGeo; wgeo.dispose(); wgeo = wheelGeo;
    }
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40).rotateX(-Math.PI / 2).scale(1.1, 1, 0.5), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.position.y = 0.005;
  const group = new THREE.Group(); group.add(car, wheels, shadow); scene.add(group);
  const camera = new THREE.PerspectiveCamera(26, 2, 0.5, 100);
  camera.position.set(0, 2.1, 8.4); camera.lookAt(0, 0.4, 0);
  let yaw = -1.25, drag = null, alive = true, last = performance.now();
  canvas.addEventListener("pointerdown", (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (drag !== null) { yaw += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  canvas.addEventListener("pointerup", () => { drag = null; });
  const loop = (now) => {
    if (!alive) return;
    if (!canvas.isConnected) { dispose(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w > 0 && h > 0 && (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio()))) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    if (drag === null) yaw += (now - last) * 0.00025;
    last = now;
    group.rotation.y = yaw;
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  function dispose() {
    alive = false;
    tex.dispose(); geo.dispose(); wgeo.dispose(); mat.dispose(); wmat.dispose(); envRT.dispose(); pm.dispose();
    renderer.dispose();
  }
  return {
    canvas,
    update(t) {
      const old = tex; tex = liveryTexture([t]); mat.userData.uLiv.value = tex; old.dispose();
      wgeo.attributes.aWheelFx.setZ(0, aroEquipo(t)); wgeo.attributes.aWheelFx.needsUpdate = true;
      car.setColorAt(0, col.set(t.color)); car.instanceColor.needsUpdate = true;
      const h2 = car.geometry.attributes.aHelm2; h2.array.set(col.toArray()); h2.needsUpdate = true;
    },
    dispose,
  };
}
