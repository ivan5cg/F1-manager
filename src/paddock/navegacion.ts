// Navegación del paddock sobre cuadrícula de 1 m: obstáculos por huella (caja), A* en 8 direcciones,
// suavizado de camino por línea de visión y esquiva sencilla entre personajes. Sin dependencia de Three.js.

export interface Punto2D {
  x: number;
  z: number;
}

/** Triángulo proyectado en el plano XZ: [x0, z0, x1, z1, x2, z2]. */
export type Triangulo2D = readonly [number, number, number, number, number, number];

/** Caja 2D alineada con los ejes en el plano XZ: [minX, minZ, maxX, maxZ]. */
export type Obstaculo2D = readonly [number, number, number, number];

export interface RejillaNav {
  readonly minX: number;
  readonly minZ: number;
  readonly ancho: number;
  readonly fondo: number;
  readonly paso: number;
  readonly cols: number;
  readonly filas: number;
  /** 0 = transitable, 1 = bloqueada. */
  readonly celdas: Uint8Array;
}

/** Crea una cuadrícula transitable (por defecto, paso de 1 m centrado en el origen). */
export function crearRejilla(ancho: number, fondo: number, paso = 1, minX = -ancho / 2, minZ = -fondo / 2): RejillaNav {
  const cols = Math.max(1, Math.ceil(ancho / paso));
  const filas = Math.max(1, Math.ceil(fondo / paso));
  return { minX, minZ, ancho, fondo, paso, cols, filas, celdas: new Uint8Array(cols * filas) };
}

export function aCelda(r: RejillaNav, x: number, z: number): [number, number] {
  const c = Math.max(0, Math.min(r.cols - 1, Math.floor((x - r.minX) / r.paso)));
  const f = Math.max(0, Math.min(r.filas - 1, Math.floor((z - r.minZ) / r.paso)));
  return [c, f];
}

export function aMundo(r: RejillaNav, c: number, f: number): Punto2D {
  return { x: r.minX + (c + 0.5) * r.paso, z: r.minZ + (f + 0.5) * r.paso };
}

export function esTransitableCelda(r: RejillaNav, c: number, f: number): boolean {
  if (c < 0 || f < 0 || c >= r.cols || f >= r.filas) return false;
  return r.celdas[f * r.cols + c] === 0;
}

export function esTransitable(r: RejillaNav, x: number, z: number): boolean {
  if (x < r.minX || z < r.minZ || x > r.minX + r.ancho || z > r.minZ + r.fondo) return false;
  const [c, f] = aCelda(r, x, z);
  return r.celdas[f * r.cols + c] === 0;
}

/** Marca como bloqueado un rectángulo alineado con los ejes (con margen para el radio del personaje). */
export function bloquearCaja(r: RejillaNav, minX: number, minZ: number, maxX: number, maxZ: number, margen = 0.65) {
  const x0 = minX - margen, x1 = maxX + margen;
  const z0 = minZ - margen, z1 = maxZ + margen;
  const c0 = Math.max(0, Math.floor((x0 - r.minX) / r.paso));
  const c1 = Math.min(r.cols - 1, Math.floor((x1 - r.minX) / r.paso));
  const f0 = Math.max(0, Math.floor((z0 - r.minZ) / r.paso));
  const f1 = Math.min(r.filas - 1, Math.floor((z1 - r.minZ) / r.paso));
  for (let f = f0; f <= f1; f++) {
    const row = f * r.cols;
    for (let c = c0; c <= c1; c++) r.celdas[row + c] = 1;
  }
}

/**
 * Marca la huella (`caja` del manifiesto) de una pieza colocada en (cx, cz) y rotada `rotY` radianes
 * en el eje Y (convención Three.js: x' = x*cos + z*sin, z' = -x*sin + z*cos).
 */
export function bloquearPieza(
  r: RejillaNav,
  cx: number,
  cz: number,
  caja: [[number, number, number], [number, number, number]],
  rotY = 0,
  margen = 0.65,
) {
  const [lo, hi] = caja;
  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  const corners: [number, number][] = [
    [lo[0], lo[2]],
    [hi[0], lo[2]],
    [hi[0], hi[2]],
    [lo[0], hi[2]],
  ];
  let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    if (wx < wMinX) wMinX = wx;
    if (wx > wMaxX) wMaxX = wx;
    if (wz < wMinZ) wMinZ = wz;
    if (wz > wMaxZ) wMaxZ = wz;
  }
  const c0 = Math.max(0, Math.floor((wMinX - margen - r.minX) / r.paso));
  const c1 = Math.min(r.cols - 1, Math.floor((wMaxX + margen - r.minX) / r.paso));
  const f0 = Math.max(0, Math.floor((wMinZ - margen - r.minZ) / r.paso));
  const f1 = Math.min(r.filas - 1, Math.floor((wMaxZ + margen - r.minZ) / r.paso));
  const lx0 = lo[0] - margen, lx1 = hi[0] + margen;
  const lz0 = lo[2] - margen, lz1 = hi[2] + margen;
  for (let f = f0; f <= f1; f++) {
    const wz = r.minZ + (f + 0.5) * r.paso;
    const dz = wz - cz;
    const row = f * r.cols;
    for (let c = c0; c <= c1; c++) {
      const wx = r.minX + (c + 0.5) * r.paso;
      const dx = wx - cx;
      // rotación inversa (−rotY) al espacio local de la pieza
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (lx >= lx0 && lx <= lx1 && lz >= lz0 && lz <= lz1) r.celdas[row + c] = 1;
    }
  }
}

/** Busca la celda transitable más cercana a (x, z) en un radio máximo de celdas. */
export function celdaTransitableCercana(r: RejillaNav, x: number, z: number, maxRadio = 16): [number, number] | null {
  const [c0, f0] = aCelda(r, x, z);
  if (esTransitableCelda(r, c0, f0)) return [c0, f0];
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let rad = 1; rad <= maxRadio; rad++) {
    for (let df = -rad; df <= rad; df++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dc) !== rad && Math.abs(df) !== rad) continue;
        const c = c0 + dc, f = f0 + df;
        if (!esTransitableCelda(r, c, f)) continue;
        const d = dc * dc + df * df;
        if (d < bestD) { bestD = d; best = [c, f]; }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Comprueba si el segmento en línea recta entre dos puntos pasa solo por celdas transitables. */
export function tieneLineaLibre(r: RejillaNav, a: Punto2D, b: Punto2D): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return esTransitable(r, a.x, a.z);
  const pasos = Math.max(2, Math.ceil(dist / (r.paso * 0.45)));
  for (let i = 1; i < pasos; i++) {
    const t = i / pasos;
    if (!esTransitable(r, a.x + dx * t, a.z + dz * t)) return false;
  }
  return esTransitable(r, b.x, b.z);
}

/** Montículo binario mínimo para la lista abierta de A*. */
class MinHeap {
  private idx: number[] = [];
  private pri: number[] = [];
  get size() { return this.idx.length; }
  push(node: number, f: number) {
    let i = this.idx.length;
    this.idx.push(node);
    this.pri.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.pri[p] <= f) break;
      this.idx[i] = this.idx[p];
      this.pri[i] = this.pri[p];
      i = p;
    }
    this.idx[i] = node;
    this.pri[i] = f;
  }
  pop(): number {
    const top = this.idx[0];
    const lastN = this.idx.pop()!;
    const lastF = this.pri.pop()!;
    if (this.idx.length > 0) {
      let i = 0;
      const n = this.idx.length;
      while (true) {
        let l = (i << 1) + 1, r = l + 1, s = i;
        if (l < n && this.pri[l] < lastF) s = l;
        if (r < n && this.pri[r] < (s === i ? lastF : this.pri[s])) s = r;
        if (s === i) break;
        this.idx[i] = this.idx[s];
        this.pri[i] = this.pri[s];
        i = s;
      }
      this.idx[i] = lastN;
      this.pri[i] = lastF;
    }
    return top;
  }
}

const SQRT2 = Math.SQRT2;
const VECINOS: readonly [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

/**
 * Busca el camino más corto en la cuadrícula de 1 m (A* en 8 direcciones sin cortar esquinas)
 * y lo suaviza eliminando puntos intermedios con línea de visión despejada.
 */
export function buscarCamino(r: RejillaNav, desde: Punto2D, hasta: Punto2D): Punto2D[] {
  const ini = celdaTransitableCercana(r, desde.x, desde.z);
  const fin = celdaTransitableCercana(r, hasta.x, hasta.z);
  if (!ini || !fin) return [];
  const destinoFinal = esTransitable(r, hasta.x, hasta.z) ? { x: hasta.x, z: hasta.z } : aMundo(r, fin[0], fin[1]);

  if (ini[0] === fin[0] && ini[1] === fin[1]) return [destinoFinal];
  if (esTransitable(r, desde.x, desde.z) && tieneLineaLibre(r, desde, destinoFinal)) return [destinoFinal];

  const total = r.cols * r.filas;
  const gScore = new Float32Array(total).fill(Infinity);
  const padre = new Int32Array(total).fill(-1);
  const cerrado = new Uint8Array(total);
  const startId = ini[1] * r.cols + ini[0];
  const goalId = fin[1] * r.cols + fin[0];

  const heur = (c: number, f: number) => {
    const dx = Math.abs(c - fin[0]), df = Math.abs(f - fin[1]);
    return dx + df + (SQRT2 - 2) * Math.min(dx, df);
  };

  const open = new MinHeap();
  gScore[startId] = 0;
  open.push(startId, heur(ini[0], ini[1]));

  let found = false;
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goalId) { found = true; break; }
    if (cerrado[cur]) continue;
    cerrado[cur] = 1;

    const cc = cur % r.cols;
    const cf = (cur - cc) / r.cols;
    const baseG = gScore[cur];

    for (let i = 0; i < 8; i++) {
      const [dc, df, coste] = VECINOS[i];
      const nc = cc + dc, nf = cf + df;
      if (!esTransitableCelda(r, nc, nf)) continue;
      // Sin atravesar esquinas en diagonal
      if (dc !== 0 && df !== 0 && (!esTransitableCelda(r, cc + dc, cf) || !esTransitableCelda(r, cc, cf + df))) continue;
      const nid = nf * r.cols + nc;
      if (cerrado[nid]) continue;
      const ng = baseG + coste;
      if (ng < gScore[nid]) {
        gScore[nid] = ng;
        padre[nid] = cur;
        open.push(nid, ng + heur(nc, nf));
      }
    }
  }

  if (!found) return [];

  const bruto: Punto2D[] = [];
  let k = goalId;
  while (k !== -1 && k !== startId) {
    const c = k % r.cols;
    const f = (k - c) / r.cols;
    bruto.push(aMundo(r, c, f));
    k = padre[k];
  }
  bruto.reverse();
  bruto[bruto.length - 1] = destinoFinal;

  return suavizarCamino(r, esTransitable(r, desde.x, desde.z) ? desde : aMundo(r, ini[0], ini[1]), bruto);
}

/** Elimina puntos intermedios innecesarios manteniendo línea de visión limpia entre tramos. */
export function suavizarCamino(r: RejillaNav, origen: Punto2D, camino: Punto2D[]): Punto2D[] {
  if (camino.length <= 1) return camino;
  const out: Punto2D[] = [];
  let ancla = origen;
  let i = 0;
  while (i < camino.length) {
    let lejos = i;
    for (let j = camino.length - 1; j > i; j--) {
      if (tieneLineaLibre(r, ancla, camino[j])) { lejos = j; break; }
    }
    out.push(camino[lejos]);
    ancla = camino[lejos];
    i = lejos + 1;
  }
  return out;
}

/** Devuelve un punto transitable al azar dentro del recinto (null si no encuentra tras varios intentos). */
export function puntoAleatorioTransitable(r: RejillaNav, rng: () => number = Math.random, margenBorde = 3): Punto2D | null {
  const cMin = Math.min(r.cols - 1, Math.max(0, Math.floor(margenBorde / r.paso)));
  const cMax = Math.max(cMin, r.cols - 1 - cMin);
  const fMin = Math.min(r.filas - 1, Math.max(0, Math.floor(margenBorde / r.paso)));
  const fMax = Math.max(fMin, r.filas - 1 - fMin);
  for (let i = 0; i < 64; i++) {
    const c = cMin + Math.floor(rng() * (cMax - cMin + 1));
    const f = fMin + Math.floor(rng() * (fMax - fMin + 1));
    if (esTransitableCelda(r, c, f)) return aMundo(r, c, f);
  }
  return null;
}

/** Comprueba si el punto (px, pz) cae dentro del triángulo 2D (con tolerancia para aristas compartidas). */
function puntoEnTriangulo2D(px: number, pz: number, t: Triangulo2D): boolean {
  const [x0, z0, x1, z1, x2, z2] = t;
  const d1 = (px - x1) * (z0 - z1) - (x0 - x1) * (pz - z1);
  const d2 = (px - x2) * (z1 - z2) - (x1 - x2) * (pz - z2);
  const d3 = (px - x0) * (z2 - z0) - (x2 - x0) * (pz - z0);
  const eps = 1e-4;
  const hasNeg = d1 < -eps || d2 < -eps || d3 < -eps;
  const hasPos = d1 > eps || d2 > eps || d3 > eps;
  return !(hasNeg && hasPos);
}

/**
 * Construye una rejilla de navegación a partir de los triángulos XZ de la malla `NAV` de un interior,
 * descontando las cajas de los muebles fijos (`obstaculos`) y garantizando accesibles los puntos `libres`.
 */
export function crearRejillaDesdeNav(
  triangulos: readonly Triangulo2D[],
  paso = 0.5,
  obstaculos: readonly Obstaculo2D[] = [],
  margenObstaculo = 0.22,
  libres: readonly Punto2D[] = [],
): RejillaNav {
  if (!triangulos.length) return crearRejilla(12, 10, paso);

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x0, z0, x1, z1, x2, z2] of triangulos) {
    if (x0 < minX) minX = x0; if (x0 > maxX) maxX = x0;
    if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
    if (x2 < minX) minX = x2; if (x2 > maxX) maxX = x2;
    if (z0 < minZ) minZ = z0; if (z0 > maxZ) maxZ = z0;
    if (z1 < minZ) minZ = z1; if (z1 > maxZ) maxZ = z1;
    if (z2 < minZ) minZ = z2; if (z2 > maxZ) maxZ = z2;
  }

  const ancho = Math.max(paso, maxX - minX);
  const fondo = Math.max(paso, maxZ - minZ);
  const r = crearRejilla(ancho, fondo, paso, minX, minZ);
  // Por defecto todo bloqueado; solo las celdas cuyo centro cae dentro de la malla NAV son transitables
  r.celdas.fill(1);

  for (let f = 0; f < r.filas; f++) {
    const wz = r.minZ + (f + 0.5) * r.paso;
    const row = f * r.cols;
    for (let c = 0; c < r.cols; c++) {
      const wx = r.minX + (c + 0.5) * r.paso;
      for (let i = 0; i < triangulos.length; i++) {
        if (puntoEnTriangulo2D(wx, wz, triangulos[i])) {
          r.celdas[row + c] = 0;
          break;
        }
      }
    }
  }

  const enNav = new Uint8Array(r.celdas);
  for (const [ox0, oz0, ox1, oz1] of obstaculos) {
    bloquearCaja(r, ox0, oz0, ox1, oz1, margenObstaculo);
  }

  // Asegurar que las puertas y puntos de uso dentro del NAV no queden sellados por el margen de un mueble vecino
  for (const p of libres) {
    const [c, f] = aCelda(r, p.x, p.z);
    if (enNav[f * r.cols + c] === 0) r.celdas[f * r.cols + c] = 0;
  }

  return r;
}

/** Vector de separación suave para que dos personajes que se cruzan se esquiven sin atravesarse. */
export function esquivarVecinos(pos: Punto2D, vecinos: readonly Punto2D[], radio = 0.9): Punto2D {
  let sx = 0, sz = 0;
  const r2 = radio * radio;
  for (let i = 0; i < vecinos.length; i++) {
    const o = vecinos[i];
    const dx = pos.x - o.x;
    const dz = pos.z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1e-6 || d2 >= r2) continue;
    const d = Math.sqrt(d2);
    const f = (radio - d) / radio;
    sx += (dx / d) * f;
    sz += (dz / d) * f;
  }
  return { x: sx, z: sz };
}
