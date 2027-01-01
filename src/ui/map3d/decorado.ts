// Decorado de fuera del circuito (Yas Marina): agua, muelles, zonas verdes y aparcamientos de env-tracks/ID.json
// («decorado», lo escribe scripts/reconstruccion/decorado.py). Solo es dibujo. Los datos van en metros al este (x) y al
// norte (y) del centro; en la escena, el norte es -z. Aquí solo se calculan vértices; las mallas las monta map3d.ts.
import { Caras } from "./puerto";

/** Cada polígono: el anillo exterior (antihorario) y sus huecos (horarios), en listas planas x, y. */
export type Poligono = number[][];
export interface DatosDecorado {
  fuente: string;
  /** Cota del agua en la escena. El muelle queda 1,4 m por encima. */
  nivel: number;
  agua: Poligono[]; darsena: Poligono[]; pantalanes: Poligono[];
  verde: Poligono[]; golf: Poligono[]; manglar: Poligono[]; aparcamientos: Poligono[];
  /** x, y, eslora, rumbo (radianes desde el este) */
  barcos: number[][];
  /** x, y, rumbo */
  coches: number[][];
}

const CELDA = 4, MUELLE = 1.4;

/** Mapa de celdas con el agua, para preguntar en cualquier punto de la escena (x, z). */
export function creaDecorado(datos: DatosDecorado) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of datos.agua) for (let i = 0; i < p[0].length; i += 2) {
    x0 = Math.min(x0, p[0][i]); x1 = Math.max(x1, p[0][i]); y0 = Math.min(y0, p[0][i + 1]); y1 = Math.max(y1, p[0][i + 1]);
  }
  const nx = Math.ceil((x1 - x0) / CELDA) + 1, ny = Math.ceil((y1 - y0) / CELDA) + 1, celdas = new Uint8Array(nx * ny);
  for (const pol of datos.agua) for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * CELDA, cortes: number[] = [];
    for (const a of pol) for (let i = 0, k = a.length - 2; i < a.length; k = i, i += 2)
      if ((a[i + 1] > y) !== (a[k + 1] > y)) cortes.push(a[i] + (a[k] - a[i]) * (y - a[i + 1]) / (a[k + 1] - a[i + 1]));
    cortes.sort((p, q) => p - q);
    for (let c = 0; c + 1 < cortes.length; c += 2)
      for (let i = Math.max(0, Math.ceil((cortes[c] - x0) / CELDA - 0.5)); i < nx && x0 + (i + 0.5) * CELDA < cortes[c + 1]; i++) celdas[j * nx + i] = 1;
  }
  const hayAgua = (x: number, z: number) => {
    const i = Math.floor((x - x0) / CELDA), j = Math.floor((-z - y0) / CELDA);
    return i >= 0 && j >= 0 && i < nx && j < ny && celdas[j * nx + i] === 1;
  };
  return {
    datos, hayAgua,
    /** ¿Hay agua a unos r metros? */
    cercaAgua: (x: number, z: number, r: number) => hayAgua(x, z) ||
      [0, 1, 2, 3, 4, 5, 6, 7].some((k) => hayAgua(x + r * Math.cos(k * Math.PI / 4), z + r * Math.sin(k * Math.PI / 4))),
  };
}
export type Decorado = ReturnType<typeof creaDecorado>;

/** La rejilla del terreno: (G + 1)² vértices en `pos`, más juntos en el centro (x = ±R·|u|^PW). */
export interface Rejilla { pos: ArrayLike<number>; G: number; R: number; PW: number }

type P = [number, number];
/** Recorte de un polígono convexo por el semiplano a la izquierda (o derecha, según `signo`) de a-b. */
function recorta(p: P[], a: P, b: P, signo: number): P[] {
  const lado = (q: P) => signo * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
  const sale: P[] = [];
  for (let i = 0; i < p.length; i++) {
    const q = p[i], r = p[(i + 1) % p.length], lq = lado(q), lr = lado(r);
    if (lq >= 0) sale.push(q);
    if ((lq > 0 && lr < 0) || (lq < 0 && lr > 0)) { const t = lq / (lq - lr); sale.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); }
  }
  return sale;
}

/**
 * Pega un triángulo plano (x, z) al terreno, recortándolo por los triángulos de la rejilla: así va exactamente por
 * encima, sin hundirse ni flotar aunque los vértices del terreno estén a 40 m unos de otros.
 */
export function pega(r: Rejilla, tri: P[], alza: number, pon: (x: number, y: number, z: number) => void) {
  const { pos, G, R, PW } = r;
  const celda = (v: number) => Math.max(0, Math.min(G - 1, Math.floor((1 + Math.sign(v) * Math.pow(Math.min(1, Math.abs(v) / R), 1 / PW)) * G / 2)));
  const a0 = celda(Math.min(tri[0][0], tri[1][0], tri[2][0])), a1 = celda(Math.max(tri[0][0], tri[1][0], tri[2][0]));
  const b0 = celda(Math.min(tri[0][1], tri[1][1], tri[2][1])), b1 = celda(Math.max(tri[0][1], tri[1][1], tri[2][1]));
  const giro = Math.sign((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]));
  if (!giro) return;
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
    const p = a * (G + 1) + b;
    for (const ids of [[p, p + 1, p + G + 1], [p + 1, p + G + 2, p + G + 1]]) {
      const v = ids.map((k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]]);
      let poli = v.map((q): P => [q[0], q[2]]);
      for (let i = 0; i < 3 && poli.length; i++) poli = recorta(poli, tri[i], tri[(i + 1) % 3], giro);
      if (poli.length < 3) continue;
      const [A, B, C] = v, det = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      const alto = ([x, z]: P) => {
        const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / det;
        const w = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / det;
        return u * A[1] + w * B[1] + (1 - u - w) * C[1] + alza;
      };
      for (let i = 1; i + 1 < poli.length; i++) {
        let t = [poli[0], poli[i], poli[i + 1]];
        const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
        if (Math.abs(area) < 6) continue; // las astillas del recorte no se ven
        if (area > 0) t = [t[0], t[2], t[1]]; // cara hacia arriba
        for (const q of t) pon(q[0], alto(q), q[1]);
      }
    }
  }
}

/** Altura de la malla del terreno en (x, z). */
export function altoTerreno(r: Rejilla, x: number, z: number) {
  let y = 0;
  pega(r, [[x - 1, z - 1], [x + 1, z - 1], [x, z + 1]], 0, (_, h) => { y = h; });
  return y;
}

const COCHES = [0xe6e8ea, 0xe6e8ea, 0x9ba0a7, 0x2c3036, 0xa62a30, 0x2f5089];
const SUELOS = [["manglar", 0x2a4a2b, 0.12], ["golf", 0x47702f, 0.14], ["verde", 0x55783a, 0.18], ["aparcamientos", 0x6a6c70, 0.16]] as const;

/**
 * Verdes, aparcamientos y coches en triángulos con color (para el material del terreno), repartidos en hasta nueve
 * zonas para que a bordo no se dibuje lo que queda fuera de cámara. `triangula` parte un polígono con huecos y `rgb` pasa un color a los componentes de la escena.
 */
export function suelos(d: DatosDecorado, r: Rejilla, triangula: (pol: P[][]) => { puntos: P[]; caras: number[][] }, rgb: (hex: number) => number[]) {
  const zonas = new Map<number, { pos: number[]; color: number[] }>();
  const zona = (x: number, z: number) => {
    const k = (x < -300 ? 0 : x < 300 ? 1 : 2) * 3 + (z < -300 ? 0 : z < 400 ? 1 : 2);
    let v = zonas.get(k);
    if (!v) zonas.set(k, v = { pos: [], color: [] });
    return v;
  };
  for (const [nombre, hex, alza] of SUELOS) {
    const c = rgb(hex);
    for (const pol of d[nombre]) {
      const { puntos, caras } = triangula(pol.map((a) => Array.from({ length: a.length / 2 }, (_, i): P => [a[2 * i], -a[2 * i + 1]])));
      for (const cara of caras) {
        const v = zona(puntos[cara[0]][0], puntos[cara[0]][1]);
        pega(r, cara.map((k) => puntos[k]), alza, (x, y, z) => { v.pos.push(x, y, z); v.color.push(c[0], c[1], c[2]); });
      }
    }
  }
  d.coches.forEach(([x, y, a], k) => {
    const c = rgb(COCHES[(k * 7) % COCHES.length]), g = new Caras(), ux = Math.cos(a) * 2.3, uz = -Math.sin(a) * 2.3, vx = -uz * 0.43, vz = ux * 0.43;
    const h = altoTerreno(r, x, -y) + 0.16, t = h + 1.35;
    const e = [[x - ux - vx, -y - uz - vz], [x + ux - vx, -y + uz - vz], [x + ux + vx, -y + uz + vz], [x - ux + vx, -y - uz + vz]];
    g.cuadro([e[0][0], t, e[0][1]], [e[3][0], t, e[3][1]], [e[2][0], t, e[2][1]], [e[1][0], t, e[1][1]]);
    for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4]; g.cuadro([p[0], h, p[1]], [p[0], t, p[1]], [q[0], t, q[1]], [q[0], h, q[1]]); }
    const v = zona(x, -y);
    for (let i = 0; i < g.pos.length; i += 3) { v.pos.push(g.pos[i], g.pos[i + 1], g.pos[i + 2]); v.color.push(c[0], c[1], c[2]); }
  });
  return [...zonas.values()];
}

/** Muelles (el borde de la dársena, ancho), la orilla del mar (un murete) y los pantalanes. */
export function muelles(d: DatosDecorado): number[] {
  const g = new Caras(), y = d.nivel + MUELLE, bajo = d.nivel - 1.5;
  const enDarsena = (x: number, z: number) => d.darsena.some((p) => {
    for (let i = 0; i < p[0].length; i += 2) if (Math.hypot(p[0][i] - x, -p[0][i + 1] - z) < 14) return true;
    return false;
  });
  const limite = [0, 1].map((k) => {
    const v = d.agua.flatMap((p) => p[0].filter((_, i) => i % 2 === k));
    return [Math.min(...v), Math.max(...v)];
  });
  for (const pol of d.agua) for (const a of pol) {
    const n = a.length / 2, q = (i: number): P => [a[2 * ((i + n) % n)], a[2 * ((i + n) % n) + 1]];
    // el otro borde del muelle, a `ancho` metros hacia tierra (a la derecha del sentido del anillo)
    const fuera = (i: number, ancho: number): P => {
      const [ox, oy] = q(i - 1), [x, yy] = q(i), [bx, by] = q(i + 1), la = Math.hypot(x - ox, yy - oy) || 1, lb = Math.hypot(bx - x, by - yy) || 1;
      const nx = (yy - oy) / la + (by - yy) / lb, ny = -(x - ox) / la - (bx - x) / lb, l = Math.max(0.7, Math.hypot(nx, ny));
      return [x + (nx / l) * ancho, yy + (ny / l) * ancho];
    };
    for (let i = 0; i < n; i++) {
      const p = q(i), s = q(i + 1);
      // donde el agua se corta por el borde de los datos no hay orilla, y a más de 1,3 km no se distingue
      if ([0, 1].some((k) => limite[k].some((v) => Math.abs(p[k] - v) < 1 && Math.abs(s[k] - v) < 1))) continue;
      if (Math.hypot((p[0] + s[0]) / 2, (p[1] + s[1]) / 2) > 1300) continue;
      const ancho = enDarsena((p[0] + s[0]) / 2, -(p[1] + s[1]) / 2) ? 12 : 4;
      const f = fuera(i, ancho), h = fuera(i + 1, ancho);
      g.cuadro([p[0], y, -p[1]], [s[0], y, -s[1]], [h[0], y, -h[1]], [f[0], y, -f[1]]);
      g.cuadro([p[0], y, -p[1]], [s[0], y, -s[1]], [s[0], bajo, -s[1]], [p[0], bajo, -p[1]]);
      if (ancho > 4) g.cuadro([f[0], y, -f[1]], [h[0], y, -h[1]], [h[0], bajo, -h[1]], [f[0], bajo, -f[1]]);
    }
  }
  return g.pos;
}
