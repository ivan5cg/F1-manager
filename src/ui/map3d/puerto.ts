// Puerto a escala real (Mónaco): orilla, pantalanes y amarres de env-tracks/ID.json («puerto», lo escribe scripts/puerto.ts).
// La rejilla de alturas del entorno es demasiado gruesa para una dársena junto a la pista. Solo es dibujo.
export interface DatosPuerto { agua: number[]; pantalanes: number[][]; barcos: number[][]; sinCasas: number[]; piscina?: number[]; hotel?: number[] }
type P2 = [number, number];
const CELDA = 2.5, AGUA = 1, SIN_CASAS = 2, HOTEL = 4, MUELLE = 24; // m sin edificios junto al agua

/** Mapa de celdas con el agua y la explanada, para preguntar en cualquier punto de la escena (x, z). */
export function creaPuerto(d: DatosPuerto, cx: number, cy: number) {
  const anillo = (p: number[]): P2[] => Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i] - cx, cy - p[2 * i + 1]]);
  const agua = anillo(d.agua), explanada = anillo(d.sinCasas), hotel = d.hotel ? anillo(d.hotel) : null, todos = agua.concat(explanada, hotel ?? []);
  const x0 = Math.min(...todos.map((p) => p[0])) - 5, z0 = Math.min(...todos.map((p) => p[1])) - 5;
  const nx = Math.ceil((Math.max(...todos.map((p) => p[0])) + 5 - x0) / CELDA), nz = Math.ceil((Math.max(...todos.map((p) => p[1])) + 5 - z0) / CELDA);
  const celdas = new Uint8Array(nx * nz);
  const pinta = (a: P2[], bit: number) => {
    for (let j = 0; j < nz; j++) {
      const z = z0 + (j + 0.5) * CELDA, cortes: number[] = [];
      for (let i = 0, k = a.length - 1; i < a.length; k = i++) if ((a[i][1] > z) !== (a[k][1] > z)) cortes.push(a[i][0] + (a[k][0] - a[i][0]) * (z - a[i][1]) / (a[k][1] - a[i][1]));
      cortes.sort((p, q) => p - q);
      for (let c = 0; c + 1 < cortes.length; c += 2) for (let i = Math.max(0, Math.ceil((cortes[c] - x0) / CELDA - 0.5)); i < nx && x0 + (i + 0.5) * CELDA < cortes[c + 1]; i++) celdas[j * nx + i] |= bit;
    }
  };
  pinta(agua, AGUA); pinta(explanada, SIN_CASAS); if (hotel) pinta(hotel, HOTEL);
  const en = (x: number, z: number) => {
    const i = Math.floor((x - x0) / CELDA), j = Math.floor((z - z0) / CELDA);
    return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : celdas[j * nx + i];
  };
  const hayAgua = (x: number, z: number) => (en(x, z) & AGUA) > 0;
  /** ¿Hay agua a menos de r metros? */
  const cercaAgua = (x: number, z: number, r: number) => {
    for (let q = r; q > 0; q -= 6) for (let k = 0; k < 8; k++) if (hayAgua(x + q * Math.cos(k * Math.PI / 4), z + q * Math.sin(k * Math.PI / 4))) return true;
    return hayAgua(x, z);
  };
  return {
    agua, hayAgua, cercaAgua,
    enExplanada: (x: number, z: number) => (en(x, z) & SIN_CASAS) > 0,
    /** Ni en la explanada, ni en el muelle, ni en el hotel hay casas. */
    casa: (x: number, z: number) => !(en(x, z) & (SIN_CASAS | HOTEL)) && !cercaAgua(x, z, MUELLE),
    pantalanes: d.pantalanes.map(anillo),
    piscina: d.piscina ? anillo(d.piscina) : null,
    hotel, enHotel: (x: number, z: number) => (en(x, z) & HOTEL) > 0,
    /** [x, z, eslora, ángulo sobre el eje Y] */
    barcos: d.barcos.map(([x, y, l, a]) => [x - cx, cy - y, l, a]),
  };
}
export type Puerto = ReturnType<typeof creaPuerto>;

/** ¿Pasa otra parte de la pista a menos de `r` m del segmento a-b que sale del metro s? El muelle la taparía. */
export function cruzaPista(T: { X: ArrayLike<number>; Z: ArrayLike<number>; n: number; ds: number; L: number }, s: number, a: P2, b: P2, r = 9) {
  const ux = b[0] - a[0], uz = b[1] - a[1], l2 = ux * ux + uz * uz || 1;
  for (let i = 0; i < T.n; i++) {
    const d = Math.abs(i * T.ds - s) % T.L;
    if (Math.min(d, T.L - d) < 25) continue; // la propia calle
    const x = T.X[i] - a[0], z = T.Z[i] - a[1], t = Math.max(0, Math.min(1, (x * ux + z * uz) / l2));
    if (Math.hypot(x - ux * t, z - uz * t) < r) return true;
  }
  return false;
}

/** Triángulos sueltos: posiciones de caras de cuatro esquinas, vistas por las dos caras. */
export class Caras {
  pos: number[] = [];
  cuadro(a: number[], b: number[], c: number[], d: number[]) { this.pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
}
/**
 * Muelles del puerto: un borde de piedra de `ancho` metros a `y` alrededor del agua, con su pared hasta debajo del mar.
 * `abierto(x, z)` dice si al otro lado de la orilla sigue el mar (la bocana): ahí no hay muelle.
 */
export function muelles(p: Puerto, y: number, mar: number, abierto: (x: number, z: number) => boolean, ancho = 14): Caras {
  const g = new Caras(), a = p.agua, n = a.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const b = a[(i + 1) % n]; area += a[i][0] * b[1] - b[0] * a[i][1]; }
  const sg = Math.sign(area);
  const fuera = a.map((q, i): P2 => {
    const o = a[(i + n - 1) % n], b = a[(i + 1) % n], u = [q[0] - o[0], q[1] - o[1]], v = [b[0] - q[0], b[1] - q[1]], lu = Math.hypot(u[0], u[1]) || 1, lv = Math.hypot(v[0], v[1]) || 1;
    const nx = (u[1] / lu + v[1] / lv) * sg, nz = -(u[0] / lu + v[0] / lv) * sg, l = Math.max(0.7, Math.hypot(nx, nz));
    return [q[0] + (nx / l) * ancho, q[1] + (nz / l) * ancho];
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, q = a[i], r = a[j], fq = fuera[i], fr = fuera[j];
    if (abierto((q[0] + r[0]) / 2 + (fq[0] - q[0] + fr[0] - r[0]), (q[1] + r[1]) / 2 + (fq[1] - q[1] + fr[1] - r[1]))) continue;
    g.cuadro([q[0], y, q[1]], [r[0], y, r[1]], [fr[0], y, fr[1]], [fq[0], y, fq[1]]);
    g.cuadro([q[0], y, q[1]], [r[0], y, r[1]], [r[0], mar - 2, r[1]], [q[0], mar - 2, q[1]]);
  }
  return g;
}
