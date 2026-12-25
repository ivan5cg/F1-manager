// @ts-nocheck
// Piezas comunes de la capa HD: azar propio (nunca el de la simulación), ocupación del suelo, alturas y geometrías ligeras.
import * as THREE from "three";

export type Azar = () => number;
export function azar(texto: string): Azar {
  let s = 2166136261;
  for (const c of texto) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Suelo ya ocupado por lo que hay en la escena, en casillas. Ante la duda, una casilla cuenta como ocupada. */
export class Ocupacion {
  private casillas = new Set<number>();
  constructor(readonly paso = 1.5) {}
  private k(a: number, b: number) { return (a + 16384) * 32768 + (b + 16384); }
  marca(x: number, z: number, r = 0) {
    const p = this.paso;
    for (let a = Math.floor((x - r) / p); a <= Math.floor((x + r) / p); a++)
      for (let b = Math.floor((z - r) / p); b <= Math.floor((z + r) / p); b++) this.casillas.add(this.k(a, b));
  }
  libre(x: number, z: number, r: number) {
    const p = this.paso;
    for (let a = Math.floor((x - r) / p); a <= Math.floor((x + r) / p); a++)
      for (let b = Math.floor((z - r) / p); b <= Math.floor((z + r) / p); b++) if (this.casillas.has(this.k(a, b))) return false;
    return true;
  }
  /** Marca lo que pisa un triángulo, muestreado más fino que la casilla. */
  triangulo(a: number[], b: number[], c: number[]) {
    const l = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(a[0] - c[0], a[2] - c[2]), Math.hypot(b[0] - c[0], b[2] - c[2]));
    const n = Math.min(120, Math.max(1, Math.ceil(l / (this.paso * 0.8))));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      this.marca(a[0] * w + b[0] * u + c[0] * v, a[2] * w + b[2] * u + c[2] * v);
    }
  }
  get tamano() { return this.casillas.size; }
}

/** Altura del terreno medido (mallas de los tramos) por casillas de 2 m. Devuelve null donde no llega. */
export function alturas(geometrias: THREE.BufferGeometry[], paso = 2) {
  const caja = new THREE.Box3();
  for (const g of geometrias) { g.computeBoundingBox(); caja.union(g.boundingBox); }
  if (caja.isEmpty()) return () => null;
  const x0 = caja.min.x, z0 = caja.min.z, nx = Math.ceil((caja.max.x - x0) / paso) + 1, nz = Math.ceil((caja.max.z - z0) / paso) + 1;
  const h = new Float32Array(nx * nz).fill(NaN);
  for (const g of geometrias) {
    const p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, v = (i: number) => (idx ? idx.getX(i) : i);
    for (let t = 0; t < n; t += 3) {
      const a = v(t), b = v(t + 1), c = v(t + 2);
      const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c);
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-6) continue;
      const i1 = Math.floor((Math.max(ax, bx, cx) - x0) / paso), j1 = Math.floor((Math.max(az, bz, cz) - z0) / paso);
      for (let i = Math.ceil((Math.min(ax, bx, cx) - x0) / paso); i <= i1; i++) for (let j = Math.ceil((Math.min(az, bz, cz) - z0) / paso); j <= j1; j++) {
        const x = x0 + i * paso, z = z0 + j * paso;
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, q = 1 - u - w;
        if (u < -1e-4 || w < -1e-4 || q < -1e-4) continue;
        const y = u * p.getY(a) + w * p.getY(b) + q * p.getY(c), k = j * nx + i;
        if (!(h[k] > y)) h[k] = y;
      }
    }
  }
  return (x: number, z: number): number | null => {
    const fx = (x - x0) / paso, fz = (z - z0) / paso, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return null;
    const a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
    if (Number.isNaN(a + b + c + d)) return null;
    const u = fx - i, w = fz - j;
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
  };
}

/** Constructor de geometrías de pocos triángulos, con color por vértice y una etiqueta por pieza (parte). */
export class Molde {
  private p: number[] = []; private c: number[] = []; private t: number[] = [];
  private col = new THREE.Color();
  tri(a: number[], b: number[], c: number[], color: number, parte = 0) {
    this.p.push(...a, ...b, ...c); this.col.setHex(color);
    for (let i = 0; i < 3; i++) { this.c.push(this.col.r, this.col.g, this.col.b); this.t.push(parte); }
  }
  cara(a: number[], b: number[], c: number[], d: number[], color: number, parte = 0) { this.tri(a, b, c, color, parte); this.tri(a, c, d, color, parte); }
  /** Caja entre dos rectángulos, el de abajo y el de arriba: [x0, x1, z0, z1] a cada altura. */
  tronco(y0: number, r0: number[], y1: number, r1: number[], color: number, parte = 0, fondo = false) {
    const A = [[r0[0], y0, r0[2]], [r0[1], y0, r0[2]], [r0[1], y0, r0[3]], [r0[0], y0, r0[3]]], B = [[r1[0], y1, r1[2]], [r1[1], y1, r1[2]], [r1[1], y1, r1[3]], [r1[0], y1, r1[3]]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.cara(A[j], A[i], B[i], B[j], color, parte); }
    this.cara(B[3], B[2], B[1], B[0], color, parte);
    if (fondo) this.cara(A[0], A[1], A[2], A[3], color, parte);
  }
  caja(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, parte = 0, fondo = false) {
    this.tronco(y0, [x0, x1, z0, z1], y1, [x0, x1, z0, z1], color, parte, fondo);
  }
  /** Bola achatada de pocas caras. */
  bola(x: number, y: number, z: number, rx: number, ry: number, rz: number, lados: number, color: number, parte = 0, colorArriba = color, parteArriba = parte) {
    const pt = (f: number, k: number) => [x + rx * Math.sin(f) * Math.sin(k / lados * 2 * Math.PI), y + ry * Math.cos(f), z + rz * Math.sin(f) * Math.cos(k / lados * 2 * Math.PI)];
    const F = [0, 1.15, 2.1, Math.PI];
    for (let k = 0; k < lados; k++) {
      this.tri(pt(F[0], 0), pt(F[1], k), pt(F[1], k + 1), colorArriba, parteArriba);
      this.cara(pt(F[1], k), pt(F[2], k), pt(F[2], k + 1), pt(F[1], k + 1), color, parte);
      this.tri(pt(F[2], k), pt(F[3], 0), pt(F[2], k + 1), color, parte);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aParte", new THREE.Float32BufferAttribute(this.t, 1));
    g.computeVertexNormals();
    return g;
  }
}
const _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
/** Matriz de una pieza de pie: giro sobre la vertical y escala. */
export const pon = (x: number, y: number, z: number, giro: number, ex = 1, ey = ex, ez = ex) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromAxisAngle(_y, giro), new THREE.Vector3(ex, ey, ez));
