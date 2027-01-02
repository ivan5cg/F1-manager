// Paso por boxes en 3D: por dónde va el coche (recorrido), a qué velocidad (planes) y en qué fase está (PasoBoxes).
// Solo dibujo: la simulación marca los instantes y aquí se decide cómo se ve. No usa three.js ni la escena, así que
// se prueba entero en Node (tests/boxes-3d.test.ts). El formato del recorrido, en docs/RECORRIDO-BOXES.md.
import { salidaInterior } from "../salidaBoxes";
import { repartoBoxes } from "../../sim/cajones";
import { cotaPeralte } from "../geometriaVisual";
import { LADO_PISTA, arrAt, lateralDe, pitCocheOf, pitCorridoOf, pitDesnivelOf, pitLadoOf, sampleTrack } from "./trazado";

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Curva de quinto grado: dirección recta y curvatura nula al empezar y terminar la maniobra. */
function maniobra(a: number, b: number, d: number): number {
  const t = clamp((d - a) / (b - a), 0, 1);
  return t * t * t * (10 + t * (6 * t - 15));
}

// ------------------------------------------------------------------ recorrido
/** Punto de la calle antes de remuestrear. Posición = ancla + derecha · (latU · W + latM), con W la media anchura
 *  dibujada de la pista: así la calle se abre con ella al alejar la cámara. */
export interface PuntoCalle { x: number; y: number; z: number; rx: number; rz: number; latU: number; latM: number; s: number }

const PASO = 2;             // m entre nodos
const LADO = LADO_PISTA;    // por dónde va en la pista antes de entrar y al salir (en medias anchuras)
const PREVIO = 60, POSTERIOR = 140; // m de pista que se añaden para dejar y recuperar la trazada (como mucho)
const LAT_CAJON = 0.82;             // del centro de la calle al cajón
const LAT_RAPIDO = -0.2, LAT_INTERIOR = 0.2; // carril rápido (de los que pasan) y el de los que salen de su cajón
const LAT_TERCERA = 0.6;            // con bandera roja, el que pasa a uno parado en el carril interior
const LAT_CUARTA = 0.85;            // con bandera roja, un doblado cuando las tres primeras filas están ocupadas
const LAT_RAMAL = 0.5;               // dónde para el que va al garaje: al empujarlo, el morro no invade el carril rápido
const LAT_MURO = 0.25;                // lo mismo, si tiene que esperar antes del primer garaje
const HUECO_COLA = 8.5;     // m entre el que espera y el cajón

export interface Recorrido {
  n: number; paso: number; largo: number;
  ax: Float32Array; ay: Float32Array; az: Float32Array; rx: Float32Array; rz: Float32Array;
  latU: Float32Array; latM: Float32Array;
  /** Metro de pista más cercano, sin dar la vuelta en meta. */
  s: Float32Array;
  wr: Float32Array;
  /** Parte de trazada (1) o de calle (0): solo en los extremos, para dejar la pista y volver a ella. */
  mezcla: Float32Array;
  /** Dirección de marcha en cada nodo, con la anchura real. */
  tx: Float32Array; tz: Float32Array;
  /** Curvatura con signo (+ a la izquierda) y velocidad a la que se puede pasar por cada nodo. */
  curva: Float32Array; tope: Float32Array;
  sIni: number; sFin: number;
  /** Metros de pista añadidos al final para recuperar la trazada. */
  posterior: number;
  /** Líneas de limitación de velocidad en la calle dibujada. */
  lineaEntrada: number; lineaSalida: number;
  /** Dónde quedan en el recorrido la entrada y la salida de la simulación, el primero de la fila de la bandera roja, y el principio y el fin de los garajes. */
  dEntrada: number; dSalida: number; dFila: number; dA: number; dB: number;
  /** Lado de los garajes respecto a la marcha: 1 derecha, -1 izquierda. */
  lado: number;
  W: number; L: number;
  /** Del centro de la calle al cajón, en medias anchuras: en las pistas estrechas, lo justo para que quepan los mecánicos. */
  cajon: number;
  anclas: [number, number][];
}

/** Carril hasta los garajes y arco independiente hasta la reincorporación. */
export function ejeInterior(T: any, track: any): number[][] {
  const inicio = T.pitInterior[0], fin = track.pit.exit + T.pitExitExt;
  const muestra = (s: number) => {
    const o = sampleTrack(T, s, {});
    return { x: o.x, y: -o.z, tx: o.tx, ty: -o.tz, rx: o.rx, ry: -o.rz, hw: T.W_REAL * arrAt(T, T.wr, s) };
  };
  const pts: number[][] = [];
  for (let s = track.pit.entry - T.pitLead; s < T.L + inicio; s += PASO) {
    const p = muestra(s), lat = T.PS * T.pitOff * p.hw * sstep(0, T.pitRampIn, s - track.pit.entry + T.pitLead);
    pts.push([p.x + p.rx * lat, -p.y - p.ry * lat]);
  }
  for (const [x, y] of salidaInterior(T.pitInterior, fin, T.PS, T.pitOff, muestra)) pts.push([x, -y]);
  return pts;
}

export function calleSintetica(T: any, track: any): PuntoCalle[] {
  const o: any = {}, ini = track.pit.entry - (T.pitLead ?? 0);
  const fin = T.pitTunnel ? T.pitTunnel.sMerge : track.pit.exit + (T.pitExitExt ?? 0);
  const n = Math.ceil(mod(fin - ini, T.L) / PASO), r: PuntoCalle[] = [];
  for (let i = 0; i <= n; i++) {
    const s = ini + (mod(fin - ini, T.L) * i) / n, wr = arrAt(T, T.wr, s);
    sampleTrack(T, s, o);
    const lat = T.PS * (pitCocheOf(T, track, s) * wr + pitCorridoOf(T, track, s) / T.W_REAL);
    r.push({ x: o.x, y: o.y + cotaPeralte(lat * T.W_REAL, T.W_REAL * wr, arrAt(T, T.bank, s)) + pitDesnivelOf(T, s), z: o.z, rx: o.rx, rz: o.rz, latU: lat, latM: 0, s });
  }
  // En curvas muy cerradas (ej. entrada de Yas Marina), desplazar la calle hacia el interior puede plegar o comprimir los nodos.
  const px = (p: PuntoCalle) => p.x + p.rx * p.latU * T.W_REAL;
  const pz = (p: PuntoCalle) => p.z + p.rz * p.latU * T.W_REAL;
  const pliegues: [number, number][] = [];
  for (let i = 1; i < r.length; i++) {
    const dxT = r[i].x - r[i - 1].x, dzT = r[i].z - r[i - 1].z;
    const dxO = px(r[i]) - px(r[i - 1]), dzO = pz(r[i]) - pz(r[i - 1]);
    const lenT = Math.hypot(dxT, dzT), lenO = Math.hypot(dxO, dzO);
    if (lenT > 1e-4 && (dxO * dxT + dzO * dzT <= 0 || lenO < 0.30 * lenT)) {
      const a = Math.max(0, i - 8), b = Math.min(r.length - 1, i + 8);
      const prev = pliegues[pliegues.length - 1];
      if (prev && a <= prev[1]) prev[1] = Math.max(prev[1], b);
      else pliegues.push([a, b]);
    }
  }
  for (const [a, b] of pliegues) {
    if (b - a < 2) continue;
    const pa = r[a], pb = r[b];
    const axW = px(pa), azW = pz(pa), bxW = px(pb), bzW = pz(pb);
    for (let i = a + 1; i < b; i++) {
      const f = (i - a) / (b - a);
      const rx0 = pa.rx + (pb.rx - pa.rx) * f, rz0 = pa.rz + (pb.rz - pa.rz) * f;
      const h = Math.hypot(rx0, rz0) || 1;
      const rx = rx0 / h, rz = rz0 / h;
      const latU = pa.latU + (pb.latU - pa.latU) * f;
      const latM = pa.latM + (pb.latM - pa.latM) * f;
      const wx = axW + (bxW - axW) * f, wz = azW + (bzW - azW) * f;
      const off = latU * T.W_REAL + latM;
      r[i] = {
        x: wx - rx * off,
        y: pa.y + (pb.y - pa.y) * f,
        z: wz - rz * off,
        rx,
        rz,
        latU,
        latM,
        s: pa.s + (pb.s - pa.s) * f,
      };
    }
  }
  return r;
}

/**
 * Cuánto subir o bajar la calle paralela a la recta, por muestra del eje. Donde rodea una curva por dentro recorre mucho
 * menos que el eje y copiaba toda su bajada en unos metros (Estambul, casi un 20 %): aquí se reparte a lo largo de la
 * calle. Ni en los garajes ni donde toca la pista cambia. `null` si no hace falta o si la calle va en túnel, que ya
 * tiene su perfil.
 */
export function alzaCalle(T: any, track: any): Float32Array | null {
  if (T.pitTunnel) return null;
  const c = calleSintetica(T, track), n = c.length, d = [0];
  const x = (p: PuntoCalle) => p.x + p.rx * p.latU * T.W_REAL, z = (p: PuntoCalle) => p.z + p.rz * p.latU * T.W_REAL;
  for (let i = 1; i < n; i++) d.push(d[i - 1] + Math.hypot(x(c[i]) - x(c[i - 1]), z(c[i]) - z(c[i - 1])));
  // más del 10 % en unos 10 m
  if (!c.some((p, i) => i > 9 && Math.abs(p.y - c[i - 10].y) > 0.1 * (d[i] - d[i - 10]))) return null;
  const metro = (s: number) => mod(s - c[0].s, T.L), a = metro(track.pit.entry + T.pitBoxA), b = metro(track.pit.entry + T.pitBoxB);
  const dDe = (m: number) => d[Math.min(n - 1, c.findIndex((p) => p.s - c[0].s >= m))] ?? d[n - 1], dA = dDe(a), dB = dDe(b);
  const alza = c.map((p, i) => {
    let suma = 0, pesos = 0;
    for (let j = 0; j < n; j++) { const e = (d[j] - d[i]) / 20; if (Math.abs(e) < 3) { const w = Math.exp(-0.5 * e * e); suma += w * c[j].y; pesos += w; } }
    const libre = Math.max(1 - sstep(dA - 30, dA, d[i]), sstep(dB, dB + 30, d[i]));
    return (suma / pesos - p.y) * libre * sstep(0, 40, d[i]) * sstep(0, 40, d[n - 1] - d[i]);
  });
  const r = new Float32Array(T.n), paso = mod(c[n - 1].s - c[0].s, T.L) / (n - 1);
  for (let i = 0; i < T.n; i++) {
    const f = metro(i * T.ds) / paso, j = Math.floor(f);
    if (j < n - 1) r[i] = alza[j] + (alza[j + 1] - alza[j]) * (f - j);
  }
  return r;
}

/** Calle trazada sobre OSM (o sobre la foto): `muestra(u, W)` da el punto con cada anchura de pista. */
export function calleReal(T: any, muestra: (u: number, W: number, o: any) => any, total: number): PuntoCalle[] {
  const n = Math.ceil(total / PASO), a: any = {}, b: any = {}, q: any = {}, r: PuntoCalle[] = [];
  let sPrev = NaN;
  for (let i = 0; i <= n; i++) {
    muestra(i / n, T.W_REAL, a); muestra(i / n, T.W_REAL + 1, b);
    // lo que se aparta por cada metro de anchura de pista
    const latU = (b.x - a.x) * a.rx + (b.z - a.z) * a.rz;
    const s = isNaN(sPrev) ? a.s : sPrev + (mod(a.s - sPrev + T.L / 2, T.L) - T.L / 2);
    sPrev = s;
    let { x, z } = a;
    // OSM empieza y acaba en el eje de la pista: dentro de la calzada se va por el lado de boxes
    const borde = lateralDe(T, s, T.PS * LADO, T.W_REAL) * T.PS;
    sampleTrack(T, s, q);
    const dx = x - q.x, dz = z - q.z, lat = (dx * q.rx + dz * q.rz) * T.PS;
    let mueve = Math.hypot(dx, dz) < borde + 4 && lat < borde ? borde - lat : 0;
    if (T.centro) {
      // La calzada medida no va por el eje: el carril sale de ella y vuelve a ella poco a poco
      const d = (i / n) * total, w = Math.max(1 - sstep(10, 80, d), sstep(total - 80, total - 10, d));
      mueve += (borde - lat - mueve) * w * (1 - sstep(6, 14, Math.abs(borde - lat)));
    }
    x += q.rx * T.PS * mueve; z += q.rz * T.PS * mueve;
    r.push({ x: x - a.rx * latU * T.W_REAL, y: a.y - 0.04, z: z - a.rz * latU * T.W_REAL, rx: a.rx, rz: a.rz, latU, latM: 0, s });
  }
  return r;
}

/**
 * Aparta la calle de las defensas medidas sobre la foto (segmentos x0, z0, x1, z1): el carril de OSM pasa a veces a
 * menos de medio coche de ellas. Solo las que van a su lado: si una la cruza, no hay lado bueno.
 */
const HOLGURA = 2.1;
function separar(v: number[][], px: (a: number[]) => number, pz: (a: number[]) => number, defensas: number[][]): void {
  const cerca = defensas.filter(([a, b, c, d]) => v.some((p) => Math.min(Math.hypot(px(p) - a, pz(p) - b), Math.hypot(px(p) - c, pz(p) - d)) < 60));
  if (!cerca.length) return;
  const mueve = v.map((p) => {
    let m = 0;
    for (const [a, b, c, d] of cerca) {
      const e = c - a, f = d - b, x = px(p), z = pz(p), t = clamp(((x - a) * e + (z - b) * f) / (e * e + f * f || 1), 0, 1);
      const dx = x - a - t * e, dz = z - b - t * f, h = Math.hypot(dx, dz);
      if (h < HOLGURA && h > 0.25) { const s = Math.sign(dx * p[3] + dz * p[4]) * (HOLGURA - h); if (Math.abs(s) > Math.abs(m)) m = s; }
    }
    return m;
  });
  // el empujón entra y sale poco a poco
  for (let i = 0; i < v.length; i++) {
    let s = 0;
    for (let k = -14; k <= 14; k++) { const q = (mueve[i + k] ?? 0) * (1 - sstep(3, 14, Math.abs(k))); if (Math.abs(q) > Math.abs(s)) s = q; }
    v[i] = v[i].slice(); v[i][6] += s;
  }
}
/** Une la pista, la calle y la pista en una sola curva con los nodos a la misma distancia. */
export function crearRecorrido(T: any, track: any, calle: PuntoCalle[], defensas: number[][] = []): Recorrido {
  const lado = (T.pitInv ? -1 : 1) * T.PS;
  const W = T.W_REAL, o: any = {};
  const enPista = (s: number): PuntoCalle => {
    sampleTrack(T, s, o);
    const m = lateralDe(T, s, T.PS * pitLadoOf(T, s) * LADO, W);
    return { x: o.x, y: o.y + cotaPeralte(m, W * arrAt(T, T.wr, s), arrAt(T, T.bank, s)), z: o.z, rx: o.rx, rz: o.rz, latU: m / W, latM: 0, s };
  };
  const s0 = calle[0].s, s1 = calle[calle.length - 1].s, pts: PuntoCalle[] = [];
  // Si acabaría en plena horquilla, se recupera antes de llegar a ella: por dentro se recorre mucho menos que por la
  // trazada, y al pasar de una a otra el coche daba un salto (Nürburgring). Si no hay sitio antes, se queda como está.
  // Si el carril acaba antes que en la simulación, conservar recorrido hasta rebasar su salida.
  const margen = Math.max(0, -(T.pitExitExt ?? 0));
  let posterior = POSTERIOR + Math.ceil(margen / PASO) * PASO;
  const curva = (d: number) => Math.abs(arrAt(T, track.curv, s1 + d));
  if (curva(posterior) > 0.03) {
    let d = posterior;
    while (d > 0 && curva(d) > 0.008) d -= PASO;
    if (d > margen + 90) posterior = d - 5;
  }
  for (let d = PREVIO; d > 0.5; d -= PASO) pts.push(enPista(s0 - d));
  pts.push(...calle);
  for (let d = PASO; d <= posterior; d += PASO) pts.push(enPista(s1 + d));
  const CAMPOS = ["x", "y", "z", "rx", "rz", "latU", "latM", "s"] as const;
  let v = pts.map((p) => CAMPOS.map((k) => p[k]));
  const px = (a: number[]) => a[0] + a[3] * (a[5] * W + a[6]), pz = (a: number[]) => a[2] + a[4] * (a[5] * W + a[6]);
  const uniforme = (a: number[][]) => {
    const c = [0];
    for (let i = 1; i < a.length; i++) c.push(c[i - 1] + Math.hypot(px(a[i]) - px(a[i - 1]), pz(a[i]) - pz(a[i - 1])));
    const total = c[c.length - 1], n = Math.round(total / PASO), r: number[][] = [];
    for (let i = 0, j = 0; i <= n; i++) {
      const d = (total * i) / n;
      while (j < c.length - 2 && c[j + 1] < d) j++;
      const f = (d - c[j]) / Math.max(1e-6, c[j + 1] - c[j]);
      const q = a[j].map((x, k) => x + (a[j + 1][k] - x) * f), h = Math.hypot(q[3], q[4]) || 1;
      q[3] /= h; q[4] /= h;
      r.push(q);
    }
    return { r, total };
  };
  // sin quiebros: media móvil sobre nodos equidistantes (los extremos, en la pista, no se mueven)
  v = uniforme(v).r;
  separar(v, px, pz, defensas);
  for (let k = 0; k < 8; k++) v = v.map((a, i) => (i === 0 || i === v.length - 1 ? a : a.map((x, j) => (v[i - 1][j] + 2 * x + v[i + 1][j]) / 4)));
  const u = uniforme(v), n = u.r.length, f = (k: number) => Float32Array.from(u.r, (a) => a[k]);
  const R = {
    n, paso: u.total / (n - 1), largo: u.total, ax: f(0), ay: f(1), az: f(2), rx: f(3), rz: f(4), latU: f(5), latM: f(6), s: f(7),
    wr: Float32Array.from(u.r, (a) => arrAt(T, T.wr, a[7])), mezcla: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n), curva: new Float32Array(n), tope: new Float32Array(n),
    sIni: u.r[0][7], sFin: u.r[n - 1][7], posterior, lineaEntrada: 0, lineaSalida: 0, dEntrada: 0, dSalida: 0, dFila: 0, dA: 0, dB: 0, lado, W, L: T.L, cajon: LAT_CAJON, anclas: [],
  } as Recorrido;
  for (let i = 0; i < n; i++) {
    const d = i * R.paso;
    R.mezcla[i] = Math.max(1 - sstep(0, PREVIO, d), sstep(R.largo - posterior, R.largo, d));
    const p = u.r[Math.max(0, i - 1)], q = u.r[Math.min(n - 1, i + 1)], h = Math.hypot(px(q) - px(p), pz(q) - pz(p)) || 1;
    R.tx[i] = (px(q) - px(p)) / h; R.tz[i] = (pz(q) - pz(p)) / h;
    const a = u.r[Math.max(0, i - 3)], b = u.r[i], c = u.r[Math.min(n - 1, i + 3)];
    const ux = px(b) - px(a), uz = pz(b) - pz(a), wx = px(c) - px(b), wz = pz(c) - pz(b), l = (Math.hypot(ux, uz) + Math.hypot(wx, wz)) / 2;
    R.curva[i] = i < 3 || i > n - 4 ? 0 : -Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz) / Math.max(0.5, l);
    // dentro de la pista manda la velocidad de la simulación
    R.tope[i] = R.mezcla[i] > 0.5 ? 120 : Math.max(9, Math.sqrt(24 / Math.max(1e-4, Math.abs(R.curva[i]))));
  }
  const dDeNodo = (s: number) => proyectado(R, s);
  const base = R.sIni, abs = (s: number) => base + mod(s - base, T.L);
  const sA = abs(track.pit.entry + T.pitBoxA), sB = abs(track.pit.entry + T.pitBoxB);
  R.dA = dDeNodo(sA); R.dB = dDeNodo(sB);
  // Sin referencias propias usamos los extremos del ensanche de los garajes.
  const [antes, despues] = T.pitLimites ?? [32, 32];
  R.lineaEntrada = dDeNodo(Math.max(s0, sA - antes));
  R.lineaSalida = dDeNodo(Math.min(s1, sB + despues));
  R.cajon = Math.max(LAT_CAJON, 4.6 / (W * nodo(R, R.wr, (R.dA + R.dB) / 2)));
  // metro de pista → recorrido: exacto en los extremos y en los garajes, y proporcional en medio (el carril puede
  // rodear una horquilla y proyectar cada metro lo dejaría parado)
  R.anclas = [[R.sIni, 0], [s0, dDeNodo(s0)], [sA, R.dA], [sB, R.dB], [s1, dDeNodo(s1)], [R.sFin, R.largo]];
  // la entrada simulada puede quedar antes de que empiece el carril dibujado (Spa)
  R.dEntrada = recorridoDe(R, base + mod(track.pit.entry - base + T.L / 2, T.L) - T.L / 2); R.dSalida = recorridoDe(R, abs(track.pit.exit)); R.dFila = recorridoDe(R, abs(track.pit.exit - (track.pit.fila ?? 25)));
  return R;
}

/** Punto del recorrido que queda enfrente de un metro de pista (delante de los garajes, donde van en paralelo). */
export function proyectado(R: Recorrido, s: number): number {
  let i = 0;
  while (i < R.n - 2 && R.s[i + 1] < s) i++;
  return (i + clamp((s - R.s[i]) / Math.max(1e-3, R.s[i + 1] - R.s[i]), 0, 1)) * R.paso;
}

/** Del metro de pista (sin dar la vuelta, como `Recorrido.s`) al metro del recorrido. Fuera de él sigue 1 a 1. */
export function recorridoDe(R: Recorrido, s: number): number {
  const a = R.anclas;
  if (s <= a[0][0]) return s - a[0][0];
  for (let i = 1; i < a.length; i++) if (s <= a[i][0]) return a[i - 1][1] + ((s - a[i - 1][0]) * (a[i][1] - a[i - 1][1])) / Math.max(1e-3, a[i][0] - a[i - 1][0]);
  return R.largo + s - a[a.length - 1][0];
}
/** Metros de recorrido por cada metro de pista simulado: menos de 1 si el carril ataja (La Source). */
export function escalaDe(R: Recorrido, d: number): number {
  const a = R.anclas;
  for (let i = 1; i < a.length; i++) if (d > a[i - 1][1] && d <= a[i][1]) return (a[i][1] - a[i - 1][1]) / Math.max(1e-3, a[i][0] - a[i - 1][0]);
  return 1;
}
/** Metro de pista en el que la simulación tiene al coche dibujado en `d` (inversa de `recorridoDe`). */
function simuladoDe(R: Recorrido, d: number): number {
  const a = R.anclas;
  if (d <= 0) return R.sIni + d;
  for (let i = 1; i < a.length; i++) if (d <= a[i][1]) return a[i - 1][0] + ((d - a[i - 1][1]) * (a[i][0] - a[i - 1][0])) / Math.max(1e-3, a[i][1] - a[i - 1][1]);
  return R.sFin + d - R.largo;
}
/** Metro de pista más cercano a un punto del recorrido. */
export function pistaDe(R: Recorrido, d: number): number {
  if (d <= 0) return R.sIni + d;
  if (d >= R.largo) return R.sFin + d - R.largo;
  return nodo(R, R.s, d);
}
export function nodo(R: Recorrido, a: Float32Array, d: number): number {
  const f = clamp(d / R.paso, 0, R.n - 1), i = Math.min(R.n - 2, Math.floor(f));
  return a[i] + (a[i + 1] - a[i]) * (f - i);
}
/** Punto de la calle a `d` metros, con la pista dibujada a una media anchura W. Escribe en `o`. */
export function puntoDe(R: Recorrido, d: number, W: number, o: any): any {
  const f = clamp(d / R.paso, 0, R.n - 1), i = Math.min(R.n - 2, Math.floor(f)), t = f - i, j = i + 1;
  const m = (a: Float32Array) => a[i] + (a[j] - a[i]) * t;
  const h = Math.hypot(m(R.rx), m(R.rz)) || 1, l = m(R.latU) * W + m(R.latM);
  o.rx = m(R.rx) / h; o.rz = m(R.rz) / h; o.x = m(R.ax) + o.rx * l; o.z = m(R.az) + o.rz * l; o.y = m(R.ay);
  o.wr = m(R.wr); o.mezcla = m(R.mezcla); o.s = m(R.s); o.tx = m(R.tx); o.tz = m(R.tz);
  return o;
}

/** Eje y líneas reglamentarias en las coordenadas del plano 2D (este, norte). */
export function planoBoxes(R: Recorrido, cx: number, cy: number) {
  const punto = (d: number): [number, number] => {
    const p = puntoDe(R, d, R.W, {});
    return [cx + p.x, cy - p.z];
  };
  const inicio = R.anclas[1][1], fin = R.anclas[4][1];
  const eje: [number, number][] = [];
  for (let d = inicio; d < fin; d += R.paso) eje.push(punto(d));
  eje.push(punto(fin));
  const lineas = [R.lineaEntrada, R.lineaSalida].map(d => {
    const [x, y] = punto(d), [a, b] = punto(d - 2.5), [c, e] = punto(d + 2.5);
    const escala = 3.5 / (Math.hypot(c - a, e - b) || 1);
    const dx = (e - b) * escala, dy = (a - c) * escala;
    return [[x - dx, y - dy], [x + dx, y + dy]] as const;
  });
  return { eje, lineas };
}

/** Distancia de un punto del suelo a la calle (con la anchura real de la pista). */
export function distanciaCalle(R: Recorrido, x: number, z: number): number {
  let d2 = 1e12;
  for (let i = 0; i < R.n; i++) {
    const l = R.latU[i] * R.W + R.latM[i], q = (R.ax[i] + R.rx[i] * l - x) ** 2 + (R.az[i] + R.rz[i] * l - z) ** 2;
    if (q < d2) d2 = q;
  }
  return Math.sqrt(d2);
}

// ------------------------------------------------------------------ ramal al garaje
/** Del garaje (e = largo, de frente a la calle) al carril interior (e = 0, en el sentido de la marcha). */
export interface Ramal { d: number; largo: number; x: Float32Array; y: Float32Array; giro: Float32Array; lat: number }
export function crearRamal(R: Recorrido, dGaraje: number): Ramal {
  const wr = nodo(R, R.wr, dGaraje), lat = 1.65 + 3.9 / (R.W * wr), alto = (lat - LAT_RAMAL) * R.W * wr;
  // curva con el volante girando poco a poco, y recto hasta el fondo del garaje
  const N = 48, forma = (t: number) => (Math.PI / 2) * sstep(0, 1, t);
  let yU = 0; for (let i = 0; i < 200; i++) yU += Math.sin(forma((i + 0.5) / 200)) / 200;
  const curva = Math.min(15, (alto - 2) / yU), largo = curva + alto - curva * yU, x = new Float32Array(N + 1), y = x.slice(), giro = x.slice();
  for (let i = 1; i <= N; i++) for (let k = 0; k < 8; k++) {
    const h = largo / N / 8, a = forma(((i - 1) * 8 + k + 0.5) * h / curva);
    x[i] += (k ? 0 : x[i - 1]) + Math.cos(a) * h; y[i] += (k ? 0 : y[i - 1]) + Math.sin(a) * h; giro[i] = forma((i * largo) / N / curva);
  }
  for (let i = 0; i <= N; i++) y[i] /= alto;
  return { d: dGaraje + x[N], largo, x, y, giro, lat };
}

// ------------------------------------------------------------------ velocidad
const acelera = (v: number) => clamp(900 / Math.max(1, v) - 0.0016 * v * v, 0.5, 12); // m/s², como un F1 saliendo de boxes
const frena = (v: number) => Math.min(42, 11 + 0.42 * v);
const FRENADA_CAJON = 10;

/** Movimiento ya resuelto: velocidad e instante en puntos equidistantes. */
export interface Plan { d0: number; paso: number; v: Float32Array; t: Float32Array }

/** Lo más deprisa que se puede ir de d0 a d1 sin pasar del tope de cada punto. */
export function crearPlan(d0: number, v0: number, d1: number, v1: number, tope: (d: number) => number, frenada = frena, paso = PASO, frenaMax = 48): Plan {
  const n = Math.max(2, Math.ceil((d1 - d0) / paso)), h = (d1 - d0) / n, v = new Float32Array(n + 1), t = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) v[i] = tope(d0 + i * h);
  v[n] = Math.min(v[n], v1);
  for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * h * frenada(v[i + 1])));
  v[0] = v0;
  for (let i = 1; i <= n; i++) {
    const q = v[i - 1] ** 2;
    v[i] = Math.min(v[i], Math.sqrt(q + 2 * h * acelera(v[i - 1])));
    // si llega pasado de velocidad, frena lo que puede
    v[i] = Math.max(v[i], Math.sqrt(Math.max(0, q - 2 * h * frenaMax)));
    if (i === n) v[i] = Math.min(v[i], v1);
    t[i] = t[i - 1] + (2 * h) / Math.max(1e-3, v[i - 1] + v[i]);
  }
  return { d0, paso: h, v, t };
}
const finDe = (p: Plan) => p.d0 + p.paso * (p.t.length - 1);
export const duracion = (p: Plan) => p.t[p.t.length - 1];
/** Dónde está y a qué velocidad va a los `t` segundos (aceleración constante entre nodos). */
export function enPlan(p: Plan, t: number): { d: number; v: number } {
  const n = p.t.length - 1;
  if (t <= 0) return { d: p.d0 + t * p.v[0], v: p.v[0] };
  if (t >= p.t[n]) return { d: p.d0 + n * p.paso, v: p.v[n] };
  let a = 0, b = n;
  while (b - a > 1) { const m = (a + b) >> 1; if (p.t[m] <= t) a = m; else b = m; }
  const T = p.t[b] - p.t[a], u = t - p.t[a], ac = (p.v[b] - p.v[a]) / T;
  return { d: p.d0 + a * p.paso + p.v[a] * u + (ac * u * u) / 2, v: p.v[a] + ac * u };
}
/** Cuándo pasa por `d` (s de su plan). Antes de su salida, el instante en que arranca. */
export function cuandoPasa(p: Plan, d: number): number {
  const n = p.t.length - 1, f = clamp((d - p.d0) / p.paso, 0, n), i = Math.min(n - 1, Math.floor(f));
  return p.t[i] + (p.t[i + 1] - p.t[i]) * (f - i);
}
/**
 * Lo menos que hay que esperar, desde `h0`, para no cruzarse con nadie. Cada `choque` es el adelanto del otro (s) en
 * varios puntos del trozo de calle que comparten: con la misma espera se iría encima, o lo adelantaría por dentro.
 */
export function esperaLibre(h0: number, choques: number[][], margen: number): number {
  let h = h0;
  const c = choques.map((x) => [Math.min(...x) - margen, Math.max(...x) + margen]).sort((x, y) => x[0] - y[0]);
  for (const [a, b] of c) if (h > a && h < b) h = b;
  return h;
}
/** x en [a, b] con f(x) = 0; f crece. Fuera del intervalo devuelve el extremo. */
function raiz(f: (x: number) => number, a: number, b: number): number {
  if (f(a) >= 0) return a;
  if (f(b) <= 0) return b;
  for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; }
  return (a + b) / 2;
}

/** Lo que hay que saber del circuito para resolver las velocidades: v(s) de la simulación y el límite de la calle. */
export interface Marcha { R: Recorrido; vPista: (s: number) => number; limite: number; limiteSenal: number }
const enCalle = (M: Marcha, d: number, k: number) => {
  // en la pista, lo que hace la simulación; en la calle, lo que dejen las curvas
  const { R } = M, pista = d <= Math.max(R.dEntrada, PREVIO) || d >= R.largo - R.posterior / 2;
  // Los dos nodos que encierran cada línea respetan el valor de la señal.
  const enLinea = Math.abs(d - R.lineaEntrada) <= PASO || Math.abs(d - R.lineaSalida) <= PASO;
  return Math.min(enLinea ? M.limiteSenal : 200, pista ? k * M.vPista(pistaDe(R, d)) : 95, d > 0 && d < R.largo ? nodo(R, R.tope, d) : 200);
};
/** Velocidad de la simulación, medida sobre el recorrido. */
const vSim = (M: Marcha, d: number, k: number) => Math.max(8, k * M.vPista(simuladoDe(M.R, d))) * escalaDe(M.R, d);
/** Desde dónde se prepara la entrada: siempre antes de que empiece el recorrido. */
export const inicioAprox = (R: Recorrido) => Math.min(R.dEntrada - 300, -10);

export interface Llegada { plan: Plan; T: number; dSim: number; linea: number; crucero: number; k: number; t0: number; desvio: number; ts: Float32Array }
/**
 * De la pista al punto donde para, en `T` segundos desde que la simulación lo mete en boxes. Va al ritmo de la pista,
 * frena y sigue al límite: el tiempo se cuadra moviendo el punto de frenada (`linea`) y, si no basta, la velocidad de
 * crucero. `dSim` es dónde lo tiene la simulación, si el dibujo no va a la par; `desvio`, lo que no se ha podido cuadrar (s).
 */
export function planLlegada(M: Marcha, dFin: number, T: number, k: number, d0: number, v0?: number, dSim = d0): Llegada {
  const R = M.R, n = Math.max(1, Math.ceil((R.dEntrada - dSim) / PASO)), h = (R.dEntrada - dSim) / n, ts = new Float32Array(n + 1);
  // lo que tarda la simulación desde d0 hasta la entrada
  for (let i = n - 1; i >= 0; i--) ts[i] = ts[i + 1] - h / vSim(M, dSim + (i + 0.5) * h, k);
  const t0 = ts[0], v = v0 ?? k * M.vPista(pistaDe(R, d0));
  const haz = (linea: number, crucero: number) => crearPlan(d0, v, dFin, 0,
    (d) => (d < linea ? enCalle(M, d, k) : Math.min(crucero, enCalle(M, d, k))), (x) => (x < crucero - 0.01 ? FRENADA_CAJON : frena(x)));
  const objetivo = T - t0, tarde = Math.max(d0 + 5, Math.min(R.lineaEntrada, R.dA - 12, dFin - 30)), pronto = Math.max(d0 + 5, R.dEntrada - 40);
  // Primero se intenta cuadrar el tiempo sin superar la señal en ningún punto.
  let crucero = Math.min(M.limite, M.limiteSenal);
  const linea = raiz((x) => objetivo - duracion(haz(x, crucero)), pronto, tarde);
  let plan = haz(linea, crucero);
  if (Math.abs(duracion(plan) - objetivo) > 0.03) {
    // Si la calle dibujada es más larga de lo que permite el reloj, agotar primero
    // el desfase que admite la animación antes de aumentar el crucero interior.
    const max = duracion(haz(linea, M.limiteSenal)) > objetivo + 1.5 ? M.limite * 1.2 : M.limiteSenal;
    const margen = max > M.limiteSenal ? 1.5 : 0;
    crucero = raiz((c) => objetivo + margen - duracion(haz(linea, c)), M.limite * 0.35, max);
    plan = haz(linea, crucero);
  }
  return { plan, T, dSim, linea, crucero, k, t0, desvio: duracion(plan) - objetivo, ts };
}
/** Instante de la aproximación (negativo: aún no ha entrado) según dónde lo tiene la simulación. */
export function tiempoAntes(M: Marcha, l: Llegada, d: number): number {
  const n = l.ts.length - 1, f = clamp((d - l.dSim) / Math.max(1e-3, M.R.dEntrada - l.dSim), 0, 1) * n, i = Math.min(n - 1, Math.floor(f));
  return l.ts[i] + (l.ts[i + 1] - l.ts[i]) * (f - i);
}

export interface Marchada { plan: Plan; linea: number; crucero: number; desvio: number }
/**
 * De parado a la pista: acelera hasta el límite, lo mantiene hasta `linea` y sale acelerando. La simulación pasa del
 * límite al ritmo de pista de golpe; aquí se elige `linea` para alcanzarla cuando los dos van ya igual de deprisa.
 * `desvio`: segundos que lleva de retraso al alcanzar el ritmo de la pista (negativo, de adelanto).
 */
export function planSalida(M: Marcha, d0: number, T: number, k: number, rampa?: { d: number; v: number }): Marchada {
  const R = M.R, fin = R.dSalida + 700;
  let tSim = T;
  for (let d = R.dSalida; d < fin; d += PASO) tSim += PASO / vSim(M, d + PASO / 2, k);
  const haz = (linea: number, crucero: number) => crearPlan(d0, 0, fin, 200, (d) => Math.min(rampa && d < rampa.d ? rampa.v : 200, d < linea ? crucero : 200, enCalle(M, d, k)));
  const pronto = Math.max(d0 + 5, R.lineaSalida), tarde = Math.max(pronto + 1, R.dSalida + 20);
  let crucero = Math.min(M.limite, M.limiteSenal);
  if (!rampa && M.limite > crucero && duracion(haz(pronto, crucero)) > tSim + 2.1) {
    crucero = raiz(c => tSim + 2.1 - duracion(haz(pronto, c)), crucero, M.limite);
  }
  const linea = raiz((x) => duracion(haz(x, crucero)) - tSim, pronto, tarde);
  let plan = haz(linea, crucero);
  if (duracion(plan) < tSim - 0.03) {
    crucero = raiz((c) => tSim - duracion(haz(linea, c)), M.limite * 0.35, crucero);
    plan = haz(linea, crucero);
  }
  return { plan, linea, crucero, desvio: duracion(plan) - tSim };
}

/**
 * Sigue a la simulación sin saltos: acelera o frena lo que puede un coche hasta ponerse en `objetivo`. `empuje` es la
 * aceleración que se le permite además de la de salir de boxes: a 300 km/h esa es casi nula, y en la pista no lo alcanzaría.
 * `margen`: cuántos m/s más rápido puede ir para alcanzarlo.
 */
export function seguir(e: { d: number; v: number }, objetivo: { d: number; v: number }, dt: number, tope = 200, ganancia = 0.6, empuje = 0, margen = 3): void {
  const n = Math.max(1, Math.min(60, Math.ceil(dt / 0.05))), h = dt / n;
  for (let i = 0; i < n; i++) {
    const falta = objetivo.d - objetivo.v * (dt - i * h) - e.d;
    // recupera como mucho un 12 % más deprisa; si va por delante, espera
    let v = objetivo.v + clamp(falta * ganancia, -objetivo.v, objetivo.v * 0.12 + margen);
    if (falta > 0) v = Math.min(v, Math.sqrt(objetivo.v ** 2 + 2 * 8 * falta));
    v = Math.min(v, tope);
    e.v = clamp(v, e.v - frena(e.v) * h, e.v + Math.max(acelera(e.v), empuje) * h);
    e.d += e.v * h;
  }
}

// ------------------------------------------------------------------ cada coche
/** Lo que se dibuja de un coche en boxes. Con `pista`, va por la pista en el metro `s` (aún no ha llegado o ya ha salido). */
export interface PoseBoxes {
  pista: boolean; s: number; v: number;
  d: number;      // metro del recorrido
  lat: number;    // del centro de la calle hacia los garajes, en medias anchuras de pista
  giro: number;   // del coche respecto a la calle (rad, + a la derecha)
  curva: number;  // de las ruedas delanteras (1/m, + a la izquierda)
  gar: number;    // 0 en la calle, 1 dentro del garaje
  pf: number; pA: number; pB: number; // avance de la parada (0..1) y entre qué dos puntos está en el cajón
  lado: number;   // de más respecto a la trazada (medias anchuras), para no ir uno encima de otro
  cose: number;   // cambia cuando pasa de un sitio a otro sin maniobra: el dibujo reparte la diferencia
  metrosRamal?: number; // distancia desde la calle para acompasar las botas al coche
  empuja: number; // s desde que paró delante del garaje para que lo metan (−1: no)
  arcen: number;  // 0..1: apartado fuera de la pista (avería)
}
type Modo = "pista" | "aprox" | "pit" | "sale" | "roja" | "vuelve" | "garaje" | "saleGaraje" | "regreso" | "averia";
interface Estado extends PoseBoxes {
  modo: Modo; w: number; vSim: number; sSim: number; k: number;
  de: "cajon" | "garaje" | "";       // de dónde salió: por dónde va por la calle
  pit?: object; llegada?: Llegada; corta?: Plan; avance?: Plan; salida?: Marchada; w0: number; w1: number;
  id: number; equipo: string; dt: number; ap: number; vAp: number; wLat: number; // hueco lateral con el que va cerca
  persigue: boolean;                 // aún no ha alcanzado su plan
  par: number;                       // lado al que se aparta en la vuelta de honor
  act?: { plan: Plan; t: number };   // plan que sigue ahora y por dónde va: para que los demás sepan dónde estará
  tSale: number; tPara: number;                     // cuándo lo sueltan (s desde que entra); 0, sin decidir
  deCalle: boolean;                  // empezó el regreso dentro de la calle
  dSale: number;                     // de dónde salió, para seguir por su carril
  dFin: number;                      // dónde para delante del garaje (para dejar de apartarse)
  fuera: number;                     // cuándo espera salir a la pista (reloj de la sesión)
  wAv: number;                       // cuándo avanza desde detrás del compañero hasta su garaje
  wEsp: number;                      // desde cuándo espera a que le dejen sitio
  wCorta: number;                    // cuándo cambió de plan para esperar detrás de uno que salía (0: no ha cambiado)
  parc: boolean;                     // va a su plaza de Parc Fermé
  saleW: number;                     // cuándo salió de su garaje hacia la plaza (0: no ha salido de él)
  dLat: number;                      // dónde acaba de meterse en la fila de Parc Fermé
  dPF: number; latPF: number;        // desde dónde va hacia ella y cuánto se apartaba entonces de ese camino
  sR: number; esq: number; signo: number;          // dónde va en la pista y cuánto se abre para no ir encima de otro
  fila: number; latFila: number;     // con bandera roja, en qué fila para (0 en el carril rápido, 1 en el interior, 2 junto a los cajones) y por dónde va
  libre: number;                     // cuándo le deja sitio el compañero (s desde que entra)
  enPistaS: boolean;                 // sigue a la simulación por la pista, no por la calle
}
export interface OpcionesPaso { T: any; track: any; sess: any; R: Recorrido; fracciones: Map<string, number>; hueco: number }
export const T_ESPERA = 1.6;
const V_EMPUJE = 2.1, T_AVERIA = 90;
const MARGEN_COCHE = 0.5;             // m entre dos coches que maniobran a la vez
const COLA = 8.3;                     // m entre dos que esperan en fila
const ANTES_GARAJE = 6.8;             // m antes de la puerta donde no estorba al que sale de ese garaje
const TURNO_PF = [0, 17, 26];         // m antes de su plaza donde espera el que aún tiene que dejar pasar a otro: cabe la maniobra entera

/** Sitio de un coche en la calle: metro, metros hacia los garajes (y `lat`, en medias anchuras) y giro (rad, + hacia ellos). */
interface Sitio { d: number; l: number; giro: number; lat: number }
/** Dos coches se tocan, o casi, en el plano de la calle. */
export function seTocan(a: Omit<Sitio, "lat">, b: Omit<Sitio, "lat">, margen = MARGEN_COCHE): boolean {
  const dx = b.d - a.d, dy = b.l - a.l, L = 2.7 + margen / 2, A = 0.95 + margen / 2;
  if (dx * dx + dy * dy > 4 * (L * L + A * A)) return false;
  const ca = Math.cos(a.giro), sa = Math.sin(a.giro), cb = Math.cos(b.giro), sb = Math.sin(b.giro), c = Math.abs(ca * cb + sa * sb), s = Math.abs(ca * sb - sa * cb);
  const l = L + L * c + A * s, w = A + L * s + A * c;
  return Math.abs(dx * ca + dy * sa) < l && Math.abs(dy * ca - dx * sa) < w && Math.abs(dx * cb + dy * sb) < l && Math.abs(dy * cb - dx * sb) < w;
}

/** Los que van por el carril hacia su garaje, uno detrás de otro. */
const ENTRAN: Modo[] = ["aprox", "vuelve"];

export class PasoBoxes {
  readonly M: Marcha;
  private e = new Map<number, Estado>();
  private llegan: { id: number; t0: number; t: number; enPista: boolean }[] = [];
  private largoCajon: number;
  private ramales = new Map<string, Ramal>();
  private podio = { w: NaN, ids: [] as number[] };
  constructor(readonly o: OpcionesPaso) {
    const { track, T } = o;
    const { pit } = track, len = T.L - pit.entry + pit.exit;
    // delante de los garajes, la velocidad con la que la simulación reparte el tiempo (el límite, en casi todos)
    this.M = { R: o.R, limiteSenal: pit.limit, limite: pit.zona ? repartoBoxes(pit.zona, len, pit.laneLength / pit.limit, pit.limit).v : pit.limit, vPista: (s) => arrAt(T, track.vref, s) };
    this.largoCajon = clamp(o.hueco * 0.85, 15, 24);
  }
  /** Metro del recorrido del cajón de un equipo. */
  cajon(equipo: string): number {
    const { T, track, R } = this.o, ini = track.pit.entry, largo = T.L - track.pit.entry + track.pit.exit;
    return proyectado(R, R.sIni + mod(ini + largo * (this.o.fracciones.get(equipo) ?? 0.5) - R.sIni, T.L));
  }
  ramal(c: any): Ramal {
    const mates = this.o.sess.cars.filter((x: any) => x.team === c.team), k = mates.indexOf(c) === 0 ? -1 : 1, id = c.team.id + k;
    let r = this.ramales.get(id);
    if (!r) this.ramales.set(id, (r = crearRamal(this.o.R, this.cajon(c.team.id) + k * Math.min(4.2, this.o.hueco * 0.22))));
    return r;
  }
  /** Para comprobaciones: medidas del recorrido y velocidades de cada equipo. */
  resumen() {
    const { R, sess } = this.o, r1 = (x: number) => Math.round(x * 10) / 10, equipos = new Map<string, any>(sess.cars.map((c: any) => [c.team.id, c]));
    const total = this.o.track.pit.laneLength / this.o.track.pit.limit;
    return { largo: r1(R.largo), entrada: r1(R.dEntrada), garajes: [r1(R.dA), r1(R.dB)], salida: r1(R.dSalida), crucero: r1(this.M.limite * 3.6), equipos: [...equipos.values()].map((c) => {
      const dC = this.cajon(c.team.id), T = sess.tiempoCajon(c), l = planLlegada(this.M, dC, T, 1, inicioAprox(R)), s = planSalida(this.M, dC, total - T, 1);
      return { id: c.team.id, cajon: r1(dC), frena: r1(l.linea - R.dEntrada), entra: r1(l.crucero * 3.6), tarde: Math.round(l.desvio * 100) / 100, sale: r1(s.crucero * 3.6), retraso: Math.round(s.desvio * 100) / 100 };
    }) };
  }
  /** Al cruzar la línea de entrada: sigue el plan de la aproximación o, si no lo había, uno desde donde va. */
  private llegadaDe(e: Estado, antes: Modo, corte: boolean, dFin: number, T: number): Llegada {
    const { R } = this.o; 
    e.persigue = false;
    if (corte) return planLlegada(this.M, dFin, T, 1, inicioAprox(R));
    const sR = R.sIni + mod(e.sSim - R.sIni + R.L / 2, R.L) - R.L / 2, d = Math.min(recorridoDe(R, sR), R.dEntrada - 0.5);
    let l = e.llegada;
    if (antes !== "aprox") e.cose++;
    if (antes !== "aprox" || !l || Math.abs(l.T - T) > 0.05) {
      const k = clamp(e.vSim / Math.max(8, this.M.vPista(e.sSim)), 0.3, 1.15);
      l = planLlegada(this.M, dFin, T, k, d, Math.max(10, e.vSim));
    }
    // la simulación cruza la línea a mitad de un paso y el dibujo puede ir algo atrás: lo alcanza rodando (enPlanDe)
    if (antes !== "aprox") { e.d = d; e.v = Math.max(10, e.vSim); }
    e.persigue = true;
    return l;
  }
  /** Dónde va según su plan. Recién entrado en la calle, se acerca a él acelerando y frenando como un coche. */
  private enPlanDe(e: Estado): { d: number; v: number } {
    const q = enPlan(e.act!.plan, e.act!.t);
    // y si lleva a otro justo delante en el carril de salida, detrás de él
    const sale = e.modo === "saleGaraje" || (e.modo === "pit" && e.act!.plan === e.salida?.plan);
    const llega = e.modo === "pit" && !sale;
    const tope = sale && e.d > this.o.R.dB ? this.enFila(e) : e.modo === "vuelve" ? this.enFila(e, ENTRAN) : e.modo === "pit" ? this.trasOtro(e, q.d, sale) : 200;
    if (tope < q.v) e.persigue = true;
    if (!e.persigue) return q;
    const p = { d: e.d, v: e.v };
    const { R } = this.o;
    const limitado = e.d >= R.lineaEntrada && e.d <= R.lineaSalida;
    seguir(p, q, e.dt, limitado ? Math.min(tope, Math.max(q.v, this.M.limiteSenal)) : tope, 3, 0, e.modo === "vuelve" || llega ? clamp((q.d - e.d) * 0.8, 3, 15) : 3);
    if (Math.abs(p.d - q.d) < 0.06 && Math.abs(p.v - q.v) < 0.6) { e.persigue = false; return q; }
    return p;
  }
  olvida(id: number) { this.e.delete(id); }

  /** Carril: el rápido o el interior, solo a la altura de los garajes. */
  private carril(d: number, cual: number): number {
    const { dA, dB } = this.o.R;
    return cual * sstep(dA - 70, dA - 25, d) * (1 - sstep(dB + 8, dB + 48, d));
  }
  private latLlegada(d: number, dFin: number, garaje: boolean): number {
    const l = this.carril(d, LAT_RAPIDO);
    // antes del primer garaje no se puede arrimar tanto: ahí hay muro. Se mete del todo al avanzar.
    const dA = this.o.R.dA, para = LAT_MURO * sstep(dA - 42, dA - 14, dFin) + (LAT_RAMAL - LAT_MURO) * sstep(dA + 2, dA + 12, dFin), lat = para + (LAT_RAMAL - para) * sstep(dFin, dFin + 12, d);
    return garaje ? l + (lat - l) * sstep(dFin - 21, dFin - 6, d) : l + (this.o.R.cajon - l) * maniobra(dFin - this.largoCajon, dFin - 0.4, d);
  }
  private latSalida(d: number, dIni: number, de: Estado["de"]): number {
    const l = this.carril(d, de ? LAT_INTERIOR : LAT_RAPIDO);
    if (de === "garaje") return LAT_RAMAL + (this.carril(d, LAT_RAPIDO) - LAT_RAMAL) * sstep(dIni + 1, dIni + 30, d);
    return de === "cajon" ? this.o.R.cajon + (l - this.o.R.cajon) * maniobra(dIni + 0.4, dIni + this.largoCajon, d) : l;
  }
  /** Dónde estará un coche dentro de `x` segundos si sigue con lo que hace. Null si no estorba (en el garaje o en la pista).
   *  Los que aún no han entrado en la calle no cuentan: les toca a ellos mirar a los demás cuando entren. */
  private futuro(o: Estado, x: number): Sitio | null {
    if (o.parc) {
      if (o.saleW && o.act && o.modo === "vuelve") {
        const r = this.ramalDe(o), { d } = enPlan(o.act.plan, o.w + x - o.saleW);
        if (d < r.d) return this.sitioRamal(r, r.d - d);
      }
      if (o.gar > 0) return null;
      const d = Math.min(Math.max(o.d, o.dFin), o.d + o.v * x), pf = plazasParcFerme(this.o.R)[Math.max(0, this.enPodio().indexOf(o.id))], lat = o.v < 0.5 ? o.lat : this.latParcFerme(o, d, pf);
      return { d, l: lat * this.o.R.W * nodo(this.o.R, this.o.R.wr, d), lat, giro: 0 };
    }
    if (!o.act || (o.modo !== "vuelve" && o.modo !== "saleGaraje" && o.modo !== "regreso")) return null;
    const r = this.ramalDe(o);
    if (o.modo === "saleGaraje") return this.enSalida(o.act.plan, o.act.t + x, r, o.dSale);
    if (o.w1) return this.enEmpuje(r, o.w + x - o.w1);
    const avanza = !!o.wAv && !!o.avance, plan = avanza ? o.avance! : o.act.plan, para = finDe(plan);
    const t = (avanza ? o.w - o.wAv : o.act.t - this.retraso(o, plan, o.act.t)) + x, q = enPlan(plan, t).d;
    if (t < duracion(plan) || (o.corta && !o.wAv)) return this.enLlegada(Math.min(q, para), o.corta ? finDe(o.corta) : para);
    return this.enEmpuje(r, t - duracion(plan));
  }
  /** Segundos que va por detrás de su plan: al límite de la calle ya no los recupera. */
  private retraso(e: Estado, plan: Plan, t: number): number {
    const q = enPlan(plan, t);
    return Math.max(0, q.d - e.d) / Math.max(10, Math.min(q.v, e.v));
  }
  private ramalDe(o: Estado): Ramal { return this.ramal(this.o.sess.cars.find((c: any) => c.id === o.id)); }
  private enLlegada(d: number, para: number): Sitio {
    const l = this.latLlegada(d, para, true), m = this.o.R.W * nodo(this.o.R, this.o.R.wr, d);
    return { d, l: l * m, lat: l, giro: Math.atan((l - this.latLlegada(d - 1, para, true)) * m) };
  }
  private enEmpuje(r: Ramal, t: number): Sitio | null {
    const x = this.empuje(t, r);
    return x >= r.largo * 0.98 ? null : this.sitioRamal(r, x);
  }
  private enSalida(plan: Plan, t: number, r: Ramal, dSale: number): Sitio | null {
    const { d } = enPlan(plan, Math.max(0, t));
    if (d < dSale) return r.d - d >= r.largo * 0.98 ? null : this.sitioRamal(r, r.d - d);
    const l = this.latSalida(d, dSale, "garaje"), m = this.o.R.W * nodo(this.o.R, this.o.R.wr, d);
    return { d, l: l * m, lat: l, giro: Math.atan((this.latSalida(d + 1, dSale, "garaje") - l) * m) };
  }
  private sitioRamal(r: Ramal, x: number): Sitio {
    const f = clamp(x / r.largo, 0, 1) * (r.x.length - 1), i = Math.min(r.x.length - 2, Math.floor(f)), t = f - i, m = (a: Float32Array) => a[i] + (a[i + 1] - a[i]) * t, d = r.d - m(r.x);
    const lat = LAT_RAMAL + (r.lat - LAT_RAMAL) * m(r.y);
    return { d, l: lat * this.o.R.W * nodo(this.o.R, this.o.R.wr, d), lat, giro: -m(r.giro) };
  }
  /** Con quién se cruzaría un coche que estará en `sitio(x)` dentro de x segundos, desde `x0` hasta `x1`. Dos que
   *  van por el carril rápido no cuentan (de esos se encargan `esperaLibre` y `enFila`), salvo si van a menos de `trafico` m. */
  private seCruza(e: Estado, sitio: (x: number) => Sitio | null, x0: number, x1: number, sinDentro = false, trafico = 0): Estado | undefined {
    const otros = [...this.e.values()].filter((o) => o !== e && Math.abs(e.w - o.w) < 0.3 && (["vuelve", "saleGaraje", "regreso"].includes(o.modo) || o.parc) && !(sinDentro && this.dentro(o, e)));
    if (otros.length) for (let x = x0; x <= x1; x += 0.1) {
      const a = sitio(x);
      if (a) for (const o of otros) { const b = this.futuro(o, x + e.w - o.w); if (b && (Math.max(a.lat, b.lat) > LAT_INTERIOR + 0.1 ? seTocan(a, b) : Math.abs(a.d - b.d) < trafico)) return o; }
    }
    return undefined;
  }
  /** El que viene hacia su garaje: dónde tiene que parar para no ir encima de otro que está maniobrando (en `r.d`, si no hay nadie). */
  private dondePara(e: Estado, r: Ramal, haz: (para: number) => Plan, ahora: number): number {
    const t = ahora - this.retraso(e, haz(r.d), ahora);
    let para = r.d;
    for (let i = 0; i < 6; i++) {
      const plan = haz(para), T = duracion(plan) - t, hasta = para;
      const o = this.seCruza(e, (x) => (x < T ? this.enLlegada(enPlan(plan, t + x).d, hasta) : hasta === r.d ? this.enEmpuje(r, x - T) : this.enLlegada(hasta, hasta)), Math.max(0, T - 5), T + (para === r.d ? 10 : 3));
      if (!o) break;
      const antes = this.trasDe(e, o, para - COLA);
      // sin sitio para frenar, sigue con lo que tenía
      if (antes < enPlan(plan, t).d + (e.v > 22 ? 24 + (e.v * e.v - 484) / 60 : (e.v * e.v) / 20)) break;
      para = antes;
    }
    return para;
  }
  /** Sitio para esperar detrás de `o`, y de los que ya esperan ahí. */
  private trasDe(e: Estado, o: Estado, tope: number): number {
    const ro = this.ramalDe(o), puerta = (q: Ramal) => q.d - q.x[q.x.length - 1];
    let d = Math.min(tope, o.modo !== "saleGaraje" && o.corta && !o.wAv ? finDe(o.corta) - COLA : puerta(ro) - ANTES_GARAJE);
    for (let i = 0; i < 6; i++) {
      const otro = [...this.e.values()].find((q) => q !== e && q.modo === "vuelve" && !q.parc && q.gar < 0.5 && Math.abs(q.w - e.w) < 0.3 && Math.abs((q.corta ? finDe(q.corta) : q.d) - d) < COLA - 0.05);
      if (!otro) break;
      d = (otro.corta ? finDe(otro.corta) : otro.d) - COLA;
    }
    return d;
  }
  /** Aún no ha empezado a salir, y puede dejar que salga antes `e`: está dentro de su garaje o detrás de él. */
  private dentro(o: Estado, e: Estado): boolean {
    return o !== e && o.modo === "saleGaraje" && !!o.act && o.act.t < 0 && (o.gar >= 0.98 || o.d < e.d) && Math.abs(o.w - e.w) < 0.3;
  }
  /** Cuánto espera desde que la simulación lo suelta (al menos `h0`) para salir sin cruzarse con nadie. Han pasado `t` segundos. */
  private esperaSalida(e: Estado, r: Ramal, plan: Plan, t: number, h0: number): number {
    const { R } = this.o, choques: number[][] = [], visto = e.gar < 0.98;
    // (cada uno sabe por dónde irán los demás: se compara cuándo pasan todos por el trozo que comparten)
    for (const o of this.e.values()) {
      if (o === e || !o.act || !["pit", "aprox", "vuelve", "saleGaraje", "sale"].includes(o.modo) || Math.abs(o.w - e.w) > 0.3 || (visto && this.dentro(o, e))) continue;
      const op = o.act.plan, fin = finDe(op), a = Math.max(e.dSale, o.modo === "saleGaraje" ? o.dSale : op.d0), b = Math.min(R.dSalida, fin - 1);
      if (b <= a || o.d > b) continue;
      const faltaD = (d: number) => cuandoPasa(op, d) - o.act!.t + t - cuandoPasa(plan, d);
      // el que se incorpora va despacio: se mira antes, al entrar y cuando ya ha cogido velocidad
      choques.push([a - 6, a, Math.min(a + 30, b), b].map(faltaD));
    }
    let h = esperaLibre(h0, choques, 0.8);
    for (let i = 0; i < 70; i++) {
      const o = this.seCruza(e, (x) => this.enSalida(plan, t + x - h, r, e.dSale), Math.max(0, h - t), h - t + 7, visto);
      if (!o) break;
      if (!this.cedePaso(o, e)) h = esperaLibre(h + 0.25, choques, 0.8);
    }
    return h;
  }
  /** Uno sale de su garaje y este venía a parar delante: si aún puede frenar, espera antes y le deja salir. */
  private cedePaso(o: Estado, e: Estado): boolean {
    if (o.modo !== "vuelve" || o.corta || o.w1 || o.parc || o.v < 1) return false;
    const d = this.trasDe(o, e, this.ramalDe(o).d - 2);
    if (d - o.d < (o.v * o.v) / 24 + 1) return false;
    const v = o.v;
    o.corta = crearPlan(o.d, v, d, 0, () => Math.max(v, 3), () => 12, 0.5);
    o.wCorta = o.w; o.act = { plan: o.corta, t: 0 }; o.persigue = false; o.wAv = 0;
    return true;
  }
  /** Proyectar los dos coches al primer tramo compartido. El interior de una curva
   * y el túnel pueden ahorrar cientos de metros respecto al eje de la pista. */
  private alcanzaPorPista(e: Estado): boolean {
    const { R } = this.o, union = R.largo - R.posterior;
    if (e.d < R.lineaSalida || e.d >= union + 35 || e.v < 5) return false;
    const hasta = union + 35 - e.d, t = hasta / e.v;
    if (t > 1.8) return false;
    const destino = pistaDe(R, union + 35);
    for (const o of this.e.values()) {
      const edad = e.w - o.w;
      if (o === e || o.modo !== "pista" || Math.abs(edad) > 0.3 || o.v <= e.v + 2) continue;
      const falta = mod(destino - o.sR + R.L / 2, R.L) - R.L / 2 - edad * o.v;
      if (falta > hasta && Math.abs(falta - o.v * t) < 10 + 0.25 * o.v) return true;
    }
    return false;
  }
  /** En la pista, recién salido o a punto de entrar: se abre hacia los boxes para no ir encima de otro. */
  private esquiva(e: Estado, sR: number, dt: number, cede: boolean): void {
    const { T } = this.o, L = this.o.R.L, m = this.o.R.W * nodo(this.o.R, this.o.R.wr, clamp(e.d, 0, this.o.R.largo));
    let quiere = cede ? 0.6 : 0;
    // Una vez incorporado se separa como los demás coches en pista.
    if (e.d < this.o.R.largo) for (const o of this.e.values()) {
      if (o === e || Math.abs(o.w - e.w) > 0.3 || o.gar > 0 || (!o.pista && o.modo !== "sale")) continue;
      const falta = mod(o.sR - sR + L / 2, L) - L / 2;
      if (falta < 10 + 0.9 * Math.max(0, e.v - o.v) && falta > -9 && !(o.esq > 0.3 && e.esq < 0.05)) { quiere = 0.6; break; }
    }
    const pend = clamp(((quiere - e.esq) * m) / 10, -0.12, 0.12);
    e.esq = clamp(e.esq + (pend * e.v * clamp(dt, 0, 0.5)) / m, 0, 0.6);
    // por el lado contrario a la trazada; aún en la calle, siempre por el de boxes
    if (e.esq < 0.02) {
      const PS = T.PS * pitLadoOf(T, sR);
      e.signo = e.d < this.o.R.largo - 70 || arrAt(T, T.line, sR + 50) * PS < 0.15 ? PS : -PS;
    }
    e.lado = e.esq * e.signo;
  }
  /** Cuándo sueltan al coche del cajón: si pasa otro por delante, espera hasta 1,8 s a que haya hueco (en modo rápido apura más). */
  private soltar(e: Estado, dC: number, sale: number, ahora: number, rapida = false): number {
    const lim = Math.min(this.M.limite, this.M.limiteSenal), tL = lim / 11;
    const margenMax = rapida ? 0.6 : 1.8;
    return sale + this.hueco(e, ahora - sale, margenMax, (x) => { const d = dC + (x < tL ? 5.5 * x * x : 5.5 * tL * tL + lim * (x - tL)); return x > 3.2 || d < dC + 3.5 ? null : d; });
  }
  /** Lo que hay que esperar (hasta `max` s) para no salir encima de otro. `sitio(x)`: dónde estaría x s después de arrancar. */
  private hueco(e: Estado, ahora: number, max: number, sitio: (x: number) => number | null, tope = 3.2): number {
    const otros = [...this.e.values()].filter((o) => o !== e && o.act && !o.pista && ["pit", "aprox", "vuelve", "saleGaraje"].includes(o.modo) && Math.abs(o.w - e.w) < 0.3);
    if (!otros.length) return 0;
    const libre = (h: number) => {
      for (let x = 0; x < tope; x += 0.2) {
        const d = sitio(x);
        if (d !== null) for (const o of otros) {
          const q = enPlan(o.act!.plan, o.act!.t + h + x - ahora);
          // (si va detrás de su plan, por ir en fila, seguirá detrás)
          if (q.v > 1 && Math.abs(q.d + o.d - enPlan(o.act!.plan, o.act!.t).d - d) < 7.5) return false;
        }
      }
      return true;
    };
    for (let i = 0; i * 0.2 < max; i++) if (libre(i * 0.2)) return i * 0.2;
    // Si no apareció un hueco, aprovechar toda la espera y salir detrás de la cola.
    return max;
  }
  /** Hay un coche delante de los garajes, o yendo a parar ahí: por el carril interior no se pasa. */
  private hayParado(e: Estado, d: number): boolean {
    for (const o of this.e.values()) if (o !== e && o.lat > LAT_MURO - 0.03 && o.gar < 0.6 && !o.pista && Math.abs(o.w - e.w) < 0.3 && o.d > d - 8 && o.d < d + 45) return true;
    return false;
  }
  /** Hueco lateral para no ir encima del que rueda justo delante (dos que entran o salen casi a la vez). */
  private aparta(e: Estado, d: number, lat: number): void {
    const dt = clamp(e.dt, 0, 0.5);
    let quiere = 0;
    // parado en su cajón o yendo a él, no se aparta nadie
    // (ni el que va a esperar antes del primer garaje: por el carril interior rozaría el muro)
    if (e.modo !== "roja" && !(e.corta && e.dFin < this.o.R.dA + 12) && lat < LAT_INTERIOR + 0.05 && d > this.o.R.dA - 60 && d < this.o.R.dB + 12) for (const o of this.e.values()) {
      if (o === e || o.pista || o.gar > 0 || Math.abs(o.w - e.w) > 0.3 || o.lat > LAT_INTERIOR + 0.3 || (e.parc && o.d > e.dFin)) continue;
      const falta = o.d - d;
      if (falta > 9 + 1.4 * Math.max(0, e.v - o.v) || falta < -7.5 || (falta < 0 && o.ap !== 0) || (falta === 0 && o.id < e.id)) continue;
      // el de delante sigue por donde va; el de detrás coge el otro carril
      // (el que va a parar ya delante de su garaje se mete hacia él: se le pasa por el carril rápido)
      if (falta > 0 || Math.abs(e.ap) > 0.01) quiere = (o.lat > 0.02 || (o.modo === "vuelve" && o.dFin - o.d < 45) || this.hayParado(e, d) ? this.carril(d, LAT_RAPIDO) : LAT_INTERIOR) - lat;
    }
    // cambia de carril girando las ruedas: cuanto más despacio va, menos se mueve de lado
    const m = this.o.R.W * nodo(this.o.R, this.o.R.wr, d), pend = clamp(((quiere - e.ap) * m) / 9, -0.13, 0.13);
    e.vAp += clamp(pend - e.vAp, -0.4 * dt, 0.4 * dt);
    if (e.v < 0.3) e.vAp = 0;
    e.ap += (e.vAp * e.v * dt) / m;
    if (lat > this.o.R.cajon - 0.01) e.ap = e.vAp = 0;
  }
  private enCarril(e: Estado, d: number, v: number, lat: (d: number) => number): Estado {
    const R = this.o.R, a = lat(d - 0.6), b = lat(d), c = lat(d + 0.6), m = R.W * nodo(R, R.wr, d);
    const meno = clamp((R.cajon - b) / (R.cajon - LAT_INTERIOR), 0, 1) * (1 - sstep(e.dFin - 21, e.dFin - 6, d));
    this.aparta(e, d, b);
    e.pista = d <= 0 || d >= R.largo; e.d = d; e.v = v; e.lat = b + e.ap * meno; e.gar = 0; e.wLat = e.w;
    e.giro = R.lado * (Math.atan(((c - a) * m) / 1.2) + Math.atan(e.vAp * meno));
    e.curva = nodo(R, R.curva, d) - (R.lado * (a - 2 * b + c) * m) / 0.36;
    return e;
  }
  private enRamal(e: Estado, r: Ramal, x: number, v: number): Estado {
    const f = clamp(x / r.largo, 0, 1) * (r.x.length - 1), i = Math.min(r.x.length - 2, Math.floor(f)), t = f - i, m = (a: Float32Array) => a[i] + (a[i + 1] - a[i]) * t;
    const lado = this.o.R.lado;
    e.metrosRamal = x;
    e.pista = false; e.d = r.d - m(r.x); e.lat = LAT_RAMAL + (r.lat - LAT_RAMAL) * m(r.y); e.giro = -lado * m(r.giro); e.v = v;
    e.curva = (-lado * (r.giro[i + 1] - r.giro[i])) / (r.largo / (r.x.length - 1)); e.gar = clamp(x / r.largo, 0, 1);
    return e;
  }

  /**
   * Coloca un coche. `s`: metro de la simulación, ya interpolado; `w`: reloj de la sesión (corre también con bandera
   * roja); `falta`: segundos hasta el último paso de la simulación. Devuelve null si va por la pista como siempre.
   */
  coche(c: any, s: number, w: number, falta: number): PoseBoxes | null {
    const { R, sess, track } = this.o, L = R.L;
    let e = this.e.get(c.id);
    if (!e) this.e.set(c.id, (e = { pista: true, s, v: 0, d: 0, lat: 0, giro: 0, curva: 0, gar: 0, pf: -1, pA: 0, pB: 0, lado: 0, empuja: -1, arcen: 0, modo: "pista", w: -1e9, vSim: 0, sSim: s, k: 1, de: "", w0: 0, w1: 0, libre: 0, persigue: false, par: 1, cose: 0, id: c.id, equipo: c.team.id, dt: 0, ap: 0, vAp: 0, wLat: 0, fila: 0, latFila: LAT_RAPIDO, sR: 0, esq: 0, signo: 1, tSale: 0, dSale: 0, deCalle: false, fuera: 0, tPara: 0, wAv: 0, wEsp: 0, wCorta: 0, parc: false, saleW: 0, dLat: 0, dPF: -1e9, latPF: 0, dFin: 1e9, enPistaS: false }));
    // al reanudar tras una pausa, el reloj interpolado retrocede menos de un paso: no es un corte
    if (w < e.w && w > e.w - 0.1) w = e.w;
    const wAntes = e.w, dt = w - wAntes, corte = !(dt >= 0 && dt < 2.5), antes = corte ? "pista" : e.modo;
    if (corte || w - e.wLat > 1) e.ap = e.vAp = 0;
    e.w = w; e.dt = dt; e.dFin = 1e9; e.pf = -1; e.empuja = -1; e.arcen = 0; e.lado = 0;
    const sR = R.sIni + mod(s - R.sIni + L / 2, L) - L / 2, dSim = recorridoDe(R, sR);
    const conS = () => { e!.s = s + pistaDe(R, e!.d) - sR; return e!; };

    if (c.loc === "pit" && c.pit) {
      const P = c.pit, dC = this.cajon(c.team.id), total = P.total;
      // una parada empezada en una partida antigua no lleva las fases
      const inT = P.inT ?? total * 0.4, espera = P.wait ?? 0, servicio = P.inT === undefined ? total * 0.2 : P.stationary, A = inT + espera, B = A + servicio + (P.releaseWait ?? 0);
      if (e.pit !== P || corte) {
        const l = this.llegadaDe(e, antes, corte, dC, inT);
        e.enPistaS = false;
        e.tPara = 0; e.pit = P; e.llegada = l; e.k = clamp(l.k, 0.75, 1.1); e.salida = undefined; e.de = "cajon"; e.tSale = 0;
        // si el compañero acaba de salir (o no ha salido) del cajón, no puede llegar rodando hasta él: para antes y avanza
        const otro = sess.cars.find((o: any) => o !== c && o.team === c.team && o.loc === "pit" && o.pit?.svcEnd !== undefined);
        const libre = otro ? otro.pit.svcEnd - (P.svcEnd - B) : -9, cola = espera > 0 || libre + 1.9 > A;
        e.libre = Math.max(A * Number(espera > 0), libre) + 0.3;
        // en la cola: mismo recorrido, pero para antes; al quedar libre el cajón avanza hasta él
        e.corta = cola ? llegadaHasta(this.M, l, dC - HUECO_COLA) : undefined;
        e.avance = cola ? crearPlan(dC - HUECO_COLA, 0, dC, 0, () => 8, () => 9, 0.25) : undefined;
      }
      if (e.avance && espera > 0) e.libre = Math.max(e.libre, A + .3);
      const t = P.t - falta;
      // en la doble parada, no avanza hasta que el compañero se ha ido del cajón
      if (e.avance && e.d < dC - HUECO_COLA + 0.5) for (const o of this.e.values()) if (o !== e && o.equipo === e.equipo && o.modo === "pit" && Math.abs(o.w - e.w) < 0.3 && o.d > e.d + 1 && o.d < dC + 0.3) e.libre = Math.max(e.libre, t + 0.1);
      const tIni = Math.max(e.libre, e.corta ? e.llegada!.t0 + duracion(e.corta) : 0), llega = e.llegada!.t0 + duracion(e.llegada!.plan), plan = e.avance ? tIni + duracion(e.avance) : Math.max(A, llega);
      // Si llega tarde por ir detrás de otro, la parada empieza cuando de verdad está en su sitio.
      if (corte) e.tPara = plan;
      else if (!e.tPara && antes === "pit" && t >= plan && e.d > dC - 0.3 && e.v < 0.5) e.tPara = t;
      const para = e.tPara || Math.max(plan, t >= plan ? t + 0.05 : 0);
      // Con cola o llegada tardía, reservar tiempo para los mecánicos antes de buscar hueco.
      const listo = Math.max(B, para + Math.min(servicio, 1.4));
      // La simulación ya espera a que haya hueco, pero los coches dibujados van algo desfasados de ella: justo antes de
      // soltarlo, y hasta que arranca, se mira si pasa otro por delante. Como mucho espera 1,8 s más.
      if (P.releaseWait !== undefined) { if (!e.salida && t >= listo - 0.5) e.tSale = Math.min(listo + 1.8, this.soltar(e, dC, Math.max(listo, e.tSale), t, P.mode === 2)); }
      else if (!e.tSale && t >= Math.min(para, listo - 0.5)) e.tSale = this.soltar(e, dC, listo, t, P.mode === 2);
      const sale = P.releaseWait !== undefined ? Math.max(e.tSale, listo) : e.tSale || listo;
      e.modo = "pit"; e.pf = clamp(t / total, 0, 1); e.pA = para / total; e.pB = sale / total;
      if (t < sale) {
        e.act = e.avance && t >= tIni ? { plan: e.avance, t: t - tIni } : { plan: e.corta ?? e.llegada!.plan, t: t - e.llegada!.t0 };
        const q = this.enPlanDe(e);
        // en la cola se mete del todo hacia los garajes, para no estorbar a los que pasan
        this.enCarril(e, q.d, q.v, (d) => this.latLlegada(d, e.corta ? dC - HUECO_COLA + 1 : dC, false));
      } else {
        if (!e.salida) {
          e.salida = planSalida(this.M, dC, total - sale, e.k);
          e.persigue = false;
        }
        e.act = { plan: e.salida.plan, t: t - sale };
        const q = this.enPlanDe(e);
        this.enCarril(e, q.d, q.v, (d) => this.latSalida(d, dC, "cajon"));
      }
      e.dSale = dC;
      return conS();
    }
    if (c.loc === "lane_in" && c.lane) {
      const r = this.ramal(c), nuevo = antes !== "vuelve", plaza = nuevo || e.parc ? this.plazaPF(c) : null;
      if (nuevo) { e.parc = !!plaza; e.dPF = -1e9; e.wCorta = e.wAv = e.wEsp = e.saleW = 0; e.corta = undefined; }
      const pf = e.parc ? plaza : null, dObj = pf ? pf.dCoche : r.d;
      if (nuevo) {
        const l = (e.llegada = this.llegadaDe(e, antes, corte, dObj, c.lane.total));
        // si en su sitio aún están metiendo a otro, o tiene que pasar uno que aparca más adelante, espera antes
        const para = pf ? (this.turnoPF(c.id) ? dObj : dObj - TURNO_PF[pf.pos - 1]) : this.dondePara(e, r, (d) => (d === r.d ? l.plan : llegadaHasta(this.M, l, d)), c.lane.t - falta - l.t0);
        e.dLat = para;
        if (para < dObj - 1) e.corta = llegadaHasta(this.M, l, para);
      }
      e.modo = "vuelve"; e.w1 = 0;
      const para = (e.dFin = e.corta ? finDe(e.corta) : dObj); // si espera, ya apartado del carril
      e.act = { plan: e.corta ?? e.llegada!.plan, t: e.wCorta ? w - e.wCorta : c.lane.t - falta - e.llegada!.t0 };
      const q = this.enPlanDe(e);
      this.enCarril(e, q.d, q.v, (d) => (pf ? this.latParcFerme(e!, d, pf) : this.latLlegada(d, para, true)));
      return conS();
    }
    if (c.loc === "lane_out" && c.lane) {
      const r = this.ramal(c), t = c.lane.t - falta;
      const cerrado = !!c.lane.waitLight && !!sess.pitExitClosed?.();
      if (antes !== "saleGaraje") {
        // si aún lo estaban metiendo (o no habían empezado), sale desde donde está
        const enCalle = antes === "vuelve" && e.gar === 0, x = antes === "vuelve" ? e.gar * r.largo : r.largo, ini = enCalle ? e.d : r.d - x;
        e.dSale = enCalle ? e.d : r.d; e.parc = false;
        const rampa = { d: e.dSale - 2, v: 5.5 };
        e.fuera = w + c.lane.total - t;
        // si se le ve, porque aún no lo habían metido, se va cuanto antes y por la calle va más despacio: ahí estorba
        const total = c.lane.total, visto = !corte && !cerrado && antes === "vuelve", ya = visto ? planSalida(this.M, ini, total, 1, rampa) : undefined;
        const plan = ya?.plan ?? planSalida(this.M, ini, 0, 1, rampa).plan;
        // si sobra tiempo, espera dentro; y sale cuando no pasa nadie por delante
        const h0 = corte || cerrado || visto ? 0 : Math.max(0, total - cuandoPasa(plan, R.dSalida) - 0.2);
        e.modo = "saleGaraje";
        const h = corte ? 0 : this.esperaSalida(e, r, plan, t, h0);
        e.salida = ya ?? planSalida(this.M, ini, Math.max(0, total - h), 1, rampa); e.tSale = h; e.k = 1; e.d = ini; e.v = 0; e.persigue = cerrado;
        e.act = { plan: e.salida.plan, t: t - h };
        // los que aún esperan salen después de este, que está en medio
        if (visto) for (const o of this.e.values()) if (this.dentro(o, e)) {
          const to = o.act!.t + o.tSale;
          o.tSale = this.esperaSalida(o, this.ramalDe(o), o.act!.plan, to, Math.max(o.tSale, to)); o.act!.t = to - o.tSale;
        }
      }
      e.modo = "saleGaraje"; e.de = "garaje";
      e.act = { plan: e.salida!.plan, t: t - e.tSale };
      let q: { d: number; v: number };
      if (cerrado && corte) {
        // el mapa se abre (o vuelve) con el coche ya de camino: donde toque según el tiempo que lleva y su puesto en la cola
        const puesto = Math.max(0, sess.pitExitQueue().indexOf(c)), tope = Math.max(e.dSale + 1.5, R.lineaSalida - 4.5 - puesto * 8);
        q = enPlan(e.salida!.plan, t - e.tSale);
        if (q.d >= tope) q = { d: tope, v: 0 };
      } else if (cerrado) {
        // Cola ante el semáforo rojo del pit-lane: rueda al límite y frena suave hasta detenerse detrás del coche de delante
        const dStop = Math.max(e.dSale + 1.5, R.lineaSalida - 4.5);
        const faltaStop = Math.max(0, dStop - e.d);
        const vMaxRampa = e.d < e.dSale - 1.5 ? 5.5 : Math.min(this.M.limite, this.M.limiteSenal);
        const vFreno = faltaStop < 0.08 ? 0 : Math.sqrt(2 * 8.5 * faltaStop);
        const tope = Math.min(vMaxRampa, vFreno, e.d >= e.dSale - 2 ? this.enFila(e) : 200);
        q = { d: e.d, v: e.v };
        if (dt > 0) {
          const n = Math.max(1, Math.min(60, Math.ceil(dt / 0.05))), h = dt / n;
          for (let i = 0; i < n; i++) {
            q.v = clamp(tope, Math.max(0, q.v - frena(q.v) * h), q.v + acelera(q.v) * h);
            q.d += q.v * h;
          }
        }
        if (q.d >= dStop) { q.d = dStop; q.v = 0; }
        e.persigue = true;
      } else if (c.lane.waitLight) {
        // El semáforo acaba de ponerse verde: acelera desde su sitio en la cola respetando al de delante
        const vMaxRampa = e.d < e.dSale - 1.5 ? 5.5 : Math.min(this.M.limite, this.M.limiteSenal);
        const tope = Math.min(vMaxRampa, e.d >= e.dSale - 2 ? this.enFila(e) : 200);
        q = { d: e.d, v: e.v };
        if (dt > 0) {
          const n = Math.max(1, Math.min(60, Math.ceil(dt / 0.05))), h = dt / n;
          for (let i = 0; i < n; i++) {
            q.v = clamp(tope, Math.max(0, q.v - frena(q.v) * h), q.v + acelera(q.v) * h);
            q.d += q.v * h;
          }
        }
        e.persigue = true;
      } else {
        q = this.enPlanDe(e);
        // al final de la calle se sale de uno en uno: si le hacen esperar, frena antes de la línea de salida
        if (w > e.fuera + 0.1 && t > c.lane.total && e.d >= e.dSale) {
          const dTope = Math.max(e.d, R.lineaSalida - 3.5);
          const tope = Math.min(this.M.limiteSenal, this.M.limite, Math.sqrt(2 * 9 * Math.max(0, dTope - e.d)), this.enFila(e));
          q = { d: e.d, v: e.v };
          if (dt > 0) seguir(q, { d: dTope, v: 0 }, dt, tope);
        }
      }
      const desde = e.dSale;
      if (q.d < desde) this.enRamal(e, r, r.d - q.d, q.v); else this.enCarril(e, q.d, q.v, (d) => this.latSalida(d, desde, "garaje"));
      return conS();
    }
    if (c.loc === "garage" || c.loc === "out" || c.loc === "fin") return this.fuera(c, e, antes, sR, w, wAntes, corte);

    // en la pista
    // ya en la pista, puede acelerar lo que su coche en la simulación y algo más, para recuperar lo que lleva perdido
    const empuje = dt > 0 && dt < 0.5 ? clamp((c.v - e.vSim) / dt, 0, 15) + 3 : 0;
    e.vSim = c.v; e.sSim = s; e.sR = sR;
    const race = sess.kind === "RACE" || sess.kind === "SPRINT", yendo = race ? !!c.pitRequest && !c.pitHold : c.run?.phase === "in";
    if (c.redQ) {
      // ya va por el carril (o entrando en él); el que ha pasado la entrada da antes una vuelta por la pista
      const dentro = c.s >= c.redQ.entry - Math.max(0, R.sIni + mod(track.pit.entry - R.sIni + L / 2, L) - L / 2 - R.sIni);
      const libre = antes === "pista" || antes === "garaje" || antes === "regreso" || antes === "averia";
      // iba a pasar la entrada por la pista, pero ahora le toca boxes: si aún no ha llegado al muro, entra
      if (e.enPistaS && antes === "sale" && dentro && recorridoDe(R, e.d) < R.dEntrada) { e.d = recorridoDe(R, e.d); e.enPistaS = false; e.de = ""; e.cose++; }
      // ya había dejado la calle de su parada: entra como los demás, no pegado a su garaje
      if (antes === "sale" && !e.enPistaS && e.d < e.dSale - 1) e.de = "";
      if (libre) { e.fila = 0; e.latFila = LAT_RAPIDO; }
      if (libre && !dentro) { e.modo = "pista"; return null; }
      // La fila de la simulación acaba junto a la salida, donde solo caben dos coches a lo ancho: mientras dura la
      // bandera roja se dibuja unos metros más atrás, delante de los garajes. Al reanudar, alcanzan a la simulación.
      const cola = dentro && sess.flag === "red" ? Math.min(Math.max(0, R.dFila - (R.dB - 6)), R.dA * 0.4) : 0, atras = cola * sstep(0, R.dA, dSim);
      // Mientras se va quedando atrás, su sitio avanza más despacio que la simulación. Si se le siguiera a la velocidad de
      // esta, iría unos 8 m por delante de su sitio, y al abrir la partida daría un salto.
      const u = clamp(dSim / R.dA, 0, 1), vSitio = c.v * (1 - (cola * 6 * u * (1 - u)) / R.dA);
      // (al abrir una partida o volver a la sesión, cada uno aparece ya en su sitio)
      if (libre) { e.d = corte ? dSim - atras : dSim; e.v = (corte ? vSitio : c.v) * escalaDe(R, dSim); e.de = ""; e.enPistaS = false; } else if (antes === "vuelve" || (antes === "pit" && e.d < e.dSale - 0.5)) { e.de = ""; e.cose++; } else if (antes === "aprox" && (dentro || e.d > PREVIO)) { e.de = ""; if (dentro) e.cose++; } else if (antes === "aprox" && !dentro) { e.modo = "sale"; e.enPistaS = true; e.d = pistaDe(R, e.d); }
      if (!e.enPistaS) {
        if (!libre && antes !== "roja") e.cose++;
        if (!libre) this.sigue(e, dSim - atras, vSitio, dt, false, 0, dSim);
        e.modo = "roja";
        if ((e.d <= 0 || e.d >= R.largo) && Math.abs(e.d - dSim) < 0.1) { e.modo = "pista"; return null; }
        // si para llegar a su sitio tiene que pasar a otros ya parados, va por la primera fila libre (hasta 4 filas)
        const sitio = (o: any) => o.redQ.at - o.redQ.entry, va = (o: any) => o.s - o.redQ.entry;
        if (va(c) > -30) {
          let ocupadas = 0;
          for (const o of sess.cars as any[]) {
            if (o === c || !o.redQ) continue;
            const delante = sitio(o) < sitio(c) - 1 && va(o) > va(c) + 3 && va(o) < sitio(o) + 1;
            const junto = Math.abs(va(o) - va(c)) < 9 && sitio(o) < sitio(c) - 1;
            if (delante || junto) ocupadas |= 1 << (this.e.get(o.id)?.fila ?? 0);
          }
          if (ocupadas & (1 << e.fila)) {
            let libre = 3;
            for (let f = 0; f < 4; f++) if (!(ocupadas & (1 << f))) { libre = f; break; }
            e.fila = Math.max(e.fila, libre);
          }
        }
        const meta = [LAT_RAPIDO, LAT_INTERIOR, LAT_TERCERA, LAT_CUARTA][e.fila];
        // si cambia de fila por el camino, se abre en unos 25 m
        e.latFila = e.d < R.dA - 70 ? meta : e.latFila + clamp(meta - e.latFila, -0.016 * e.v * clamp(dt, 0, 0.5), 0.016 * e.v * clamp(dt, 0, 0.5));
        const ini = e.dSale, de = e.de, fila = e.latFila;
        // las filas extra solo se abren delante de los garajes y se mantienen hasta pasada la fila de espera
        const dFinFila = Math.min(R.dSalida - 25, Math.max(R.dB, R.dFila) + 4);
        const ancho = (d: number) => Math.min(fila, LAT_INTERIOR) * sstep(R.dA - 70, R.dA - 25, d) + Math.max(0, fila - LAT_INTERIOR) * sstep(R.dA - 8, R.dA + 27, d) * (1 - sstep(dFinFila, dFinFila + 24, d));
        const carril = (d: number) => ancho(d) * (1 - sstep(R.dSalida - 15, R.dSalida + 30, d));
        this.enCarril(e, e.d, e.v, (d) => (de === "cajon" ? R.cajon + (carril(d) - R.cajon) * sstep(ini + 0.4, ini + this.largoCajon, d) : carril(d)));
        return conS();
      }
      return this.porPista(e, sR, s, c.v, dt, empuje);
    }
    // el que salió de una parada puede no haber alcanzado aún a la simulación al volver a la entrada: ya no sale, entra
    const vuelveAEntrar = antes === "sale" && (e.enPistaS || e.d <= 0);
    if (yendo && dSim < R.dEntrada && dSim > inicioAprox(R) && (antes !== "sale" || vuelveAEntrar) && antes !== "roja") {
      // Si aún seguía a la simulación por la pista, pasar también su posición a metros de la calle.
      if (e.enPistaS) e.d = recorridoDe(R, e.d);
      const k = clamp(c.v / Math.max(8, this.M.vPista(s)), 0.3, 1.15), dFin = race ? this.cajon(c.team.id) : this.ramal(c).d;
      // si el ritmo cambia por el camino (tráfico, coche de seguridad), se rehace desde donde va
      const nuevo = antes !== "aprox", rehace = !nuevo && Math.abs(k / e.k - 1) > 0.08 && dSim < R.dEntrada - 12 && w - e.w0 > 0.3;
      if (nuevo || rehace) {
        e.llegada = planLlegada(this.M, dFin, sess.tiempoCajon(c), k, nuevo && !vuelveAEntrar ? dSim : e.d + e.v * dt, nuevo && !vuelveAEntrar ? c.v : e.v, dSim);
        e.k = k; e.w0 = w;
      }
      e.modo = "aprox"; e.enPistaS = false;
      e.act = { plan: e.llegada!.plan, t: tiempoAntes(this.M, e.llegada!, dSim) - e.llegada!.t0 };
      const q = enPlan(e.act.plan, e.act.t);
      // la simulación reparte a tirones el tiempo que pierde en el tráfico: aquí se suaviza
      if (vuelveAEntrar && e.esq > 0.01) { e.esq = 0; e.cose++; }
      if (nuevo && !vuelveAEntrar) { e.d = q.d; e.v = q.v; } else seguir(e, q, dt, race ? this.trasOtro(e, q.d) : this.enFila(e, ENTRAN));
      if (e.d <= 0) { e.pista = true; return conS(); }
      this.enCarril(e, e.d, e.v, (d) => this.latLlegada(d, dFin, !race));
      return conS();
    }
    if (antes === "pista" || antes === "garaje" || antes === "regreso" || antes === "averia") { e.modo = "pista"; e.enPistaS = false; e.v = c.v; e.pista = true; e.gar = 0; e.esq = 0; return null; }
    // al final no ha entrado: alcanza a la simulación por la pista
    if (antes === "aprox") { e.enPistaS = true; e.d = pistaDe(R, e.d); }
    if (antes === "saleGaraje" && e.act && e.salida) {
      // la simulación ya lo tiene en la pista y aquí aún está saliendo del garaje: termina la maniobra
      const r = this.ramal(c), t = e.act.t + dt, q = enPlan(e.salida.plan, t);
      if (q.d < e.dSale) { e.act = { plan: e.salida.plan, t }; return this.enRamal(e, r, r.d - q.d, q.v), conS(); }
    }
    if (antes === "roja") e.cose++;
    e.modo = "sale";
    // Una vuelta después de su parada (o de la bandera roja) aún no coincide con la simulación: sigue por la pista. Si no,
    // al llegar a la entrada recorría la calle él solo y acababa un kilómetro por detrás.
    if (antes === "sale" && !e.enPistaS && e.d <= 0) { e.enPistaS = true; e.d = pistaDe(R, e.d); }
    if (e.enPistaS) return this.porPista(e, sR, s, c.v, dt, empuje);
    const cede = this.alcanzaPorPista(e);
    this.sigue(e, dSim, c.v, dt, cede, e.d >= R.largo ? empuje : 0);
    // Preparar el lado de salida sin cruzar la línea. El visor aplica el desplazamiento
    // solo donde la calle ya se funde con la pista.
    if (cede || e.esq > 0 || e.d > R.largo - R.posterior) {
      e.sR = pistaDe(R, e.d);
      if (e.d < R.largo || e.esq > 0) this.esquiva(e, e.sR, dt, cede);
    }
    if (e.d >= R.largo || e.d < 0) {
      if (Math.abs(e.d - dSim) < 0.05 && e.esq < 0.01) { e.modo = "pista"; return null; }
      if (Math.abs(e.d - dSim) > 600) { e.modo = "pista"; return null; }
      e.pista = true;
      return conS();
    }
    const ini = e.dSale, de = e.de;
    this.enCarril(e, e.d, e.v, (d) => this.latSalida(d, ini, de));
    return conS();
  }
  /** Se queda en la pista: alcanza a la simulación sin saltos. */
  private porPista(e: Estado, sR: number, s: number, v: number, dt: number, empuje: number): PoseBoxes | null {
    const L = this.o.R.L;
    if (e.d > sR + L / 2) e.d -= L; else if (e.d < sR - L / 2) e.d += L;
    if (dt > 0) seguir(e, { d: sR, v }, dt, 200, 0.6, empuje);
    if (Math.abs(e.d - sR) < 0.05) { e.modo = "pista"; e.enPistaS = false; return null; }
    e.pista = true; e.gar = 0; e.s = s + e.d - sR;
    return e;
  }
  /** Carrera: los que entran a parar o salen de su cajón casi a la vez van en fila, y no cada uno con su plan encima del
   * otro. Mientras uno está en su cajón, o metiéndose en él, el carril queda libre. `d`: dónde tendría que ir según su
   * plan. Si se queda muy atrás deja de esperar: no llegaría a su parada. Devuelve la velocidad máxima. */
  private trasOtro(e: Estado, d: number, sale = false): number {
    let v = 200;
    if (e.d > -300 && d - e.d < (sale ? 20 : 60) && e.lat <= LAT_INTERIOR + 0.2) for (const o of this.e.values()) {
      if (o === e || Math.abs(o.w - e.w) > 0.3 || o.gar > 0 || o.enPistaS || !["pit", "aprox", "sale"].includes(o.modo) || o.lat > LAT_INTERIOR + 0.2) continue;
      if (o.modo !== "sale" && o.act?.plan !== o.salida?.plan && this.cajon(o.equipo) - o.d < 4) continue;
      const falta = o.d - e.d;
      if (!(falta > 0 || (falta === 0 && o.id < e.id)) || falta > 120) continue;
      // a 8 m, a su misma velocidad; más cerca, deja que se abra hueco; más lejos, lo que le dé tiempo a frenar
      const libre = falta - 8;
      v = Math.min(v, Math.max(o.v * 0.6, libre < 0 ? o.v + libre * 1.1 : Math.min(Math.sqrt(o.v * o.v + 2 * 18 * libre), o.v + libre * 1.6)));
    }
    return v;
  }
  /** En el carril de salida no caben dos: va detrás del que lleva delante hasta que en la pista se abre para pasarlo. */
  private enFila(e: Estado, modos: Modo[] = ["sale", "saleGaraje", "pit"]): number {
    let v = 200;
    if (e.d < this.o.R.largo - this.o.R.posterior || e.esq < 0.45) for (const o of this.e.values()) {
      if (o === e || Math.abs(o.w - e.w) > 0.3 || o.gar > 0 || o.enPistaS || !modos.includes(o.modo) || o.lat > LAT_INTERIOR + 0.2 || (o.corta && o.modo === "vuelve" && o.lat > LAT_MURO - 0.03)) continue;
      const falta = o.d - e.d;
      // (el que llega a la entrada a 280 km/h tiene que ver antes al que ya frena, y también frena más)
      const deprisa = modos === ENTRAN && e.v > 30;
      if ((falta > 0 || (falta === 0 && o.id < e.id)) && falta < (deprisa ? 120 : 45)) {
        const libre = Math.max(0, falta - 7.6);
        const vParo = o.v < 0.2 && falta < 8.3 ? 0 : Math.sqrt(o.v * o.v + 2 * (deprisa ? 18 : 8.5) * libre);
        v = Math.min(v, Math.max(0, Math.min(vParo, o.v + (falta - 8.0) * 1.1)));
      }
    }
    return v;
  }
  private sigue(e: Estado, d: number, v: number, dt: number, cede = false, empuje = 0, dEscala = d) {
    const R = this.o.R;
    // d sigue en metros del recorrido de boxes hasta alcanzar a la simulación. Si cambia la vuelta de
    // referencia, restar la longitud de la pista daría un salto de todo lo que ataja la calle.
    const vuelta = R.largo + R.L - (R.sFin - R.sIni);
    if (e.d > d + vuelta / 2) e.d -= vuelta; else if (e.d < d - vuelta / 2) e.d += vuelta;
    if (dt <= 0) return;
    // La simulación puede haberlo devuelto a pista antes de que el dibujo cruce la señal.
    const limite = e.d >= R.lineaEntrada && e.d <= R.lineaSalida ? this.M.limiteSenal : 200;
    const tope = e.d > 0 && e.d < R.largo ? Math.min(cede ? Math.max(5, e.v - 3 * dt) : 200, limite, nodo(R, R.tope, e.d), e.modo === "roja" ? 200 : this.enFila(e)) : 200;
    seguir(e, { d, v: v * escalaDe(R, dEscala) }, dt, tope, 0.6, empuje);
  }

  /** Plaza de Parc Fermé (P1, P2 o P3) si la sesión ha terminado con bandera a cuadros y el coche está en el podio/top 3. */
  private plazaPF(c: any): PlazaParcFerme | null {
    const idx = this.enPodio().indexOf(c.id);
    return idx >= 0 ? plazasParcFerme(this.o.R)[idx] : null;
  }
  /** Los tres de Parc Fermé: se ordenan una vez por fotograma, no una por coche. */
  private enPodio(): number[] {
    const { sess } = this.o;
    if (this.podio.w !== sess.wall) this.podio = { w: sess.wall, ids: top3ParcFerme(sess) };
    return this.podio.ids;
  }
  /** Le toca aparcar: los que van más adelante ya están en su plaza, y no tiene que pasarle nadie. */
  private turnoPF(id: number, corte = false): boolean {
    const ids = this.enPodio(), plazas = plazasParcFerme(this.o.R);
    return ids.slice(0, ids.indexOf(id)).every((k, i) => {
      const o = this.e.get(k), c = this.o.sess.cars.find((x: any) => x.id === k);
      return c?.loc === "out" || (corte && c?.loc !== "track" && c?.loc !== "lane_in") || (!!o && o.modo === "garaje" && o.gar === 0 && Math.abs(o.d - plazas[i].dCoche) < 0.2);
    });
  }
  /** Hacia su plaza. Si antes espera a que pasen los otros, lo hace pegado a los garajes para dejarles sitio. */
  private latParcFerme(e: Estado, d: number, pf: PlazaParcFerme): number {
    const l = this.carril(d, LAT_RAPIDO), espera = e.dLat < pf.dCoche - 1, hasta = espera ? e.dLat : pf.dCoche, lat = espera ? LAT_RAMAL : pf.lat;
    return l + (lat - l) * sstep(hasta - 19, hasta - 1.5, d) + (espera ? (pf.lat - lat) * sstep(hasta, pf.dCoche - 1.5, d) : 0) + e.latPF * (1 - sstep(e.dPF, Math.min(e.dPF + 25, Math.max(e.dPF + 8, pf.dCoche - 1.5)), d));
  }
  private enParcFerme(e: Estado, pf: PlazaParcFerme): Estado {
    e.parc = true; e.dFin = pf.dCoche;
    this.enCarril(e, pf.dCoche, 0, () => pf.lat);
    e.giro = this.o.R.lado * 0.14;
    e.curva = 0; e.gar = 0; e.empuja = -1;
    return e;
  }

  /** En el garaje, de vuelta a él sin que la simulación lo lleve (bandera a cuadros, roja o abandono) o averiado. */
  private fuera(c: any, e: Estado, antes: Modo, sR: number, w: number, wAntes: number, corte: boolean): PoseBoxes | null {
    const { R, sess } = this.o, r = this.ramal(c), venia = ["pista", "aprox", "sale", "saleGaraje", "roja", "pit"].includes(antes);
    let pf = this.plazaPF(c);
    const conS = () => { e.s = pistaDe(R, e.d); return e; };
    if (antes === "saleGaraje" && !corte && e.gar > 0) {
      antes = "vuelve"; e.corta = undefined; e.act = undefined; e.parc = false;
      e.w1 = w; while (e.gar * r.largo > this.empuje(w - e.w1, r) + 0.02 && w - e.w1 < 30) e.w1 -= 0.05;
    }
    // Sale del garaje cuando ya están en su sitio los que aparcan por delante. Al que estaban metiendo, terminan de meterlo.
    // (al abrir el mapa, en su plaza solo si a los de delante no les falta por llegar)
    const enCasa = corte || (antes === "garaje" && e.gar > 0);
    if (pf && ((enCasa && c.loc !== "fin" && !this.turnoPF(c.id, corte)) || (!corte && antes === "vuelve" && !e.parc && (e.gar > 0 || e.d > pf.dCoche - TURNO_PF[pf.pos - 1] - 3)))) pf = null;
    if (pf && !corte && antes === "garaje" && e.gar > 0 && pf.dCoche > r.d + 12) {
      const plan = crearPlan(r.d - r.largo, 0, pf.dCoche, 0, (d) => (d < r.d - 2 ? 5.5 : this.M.limite), () => 8.5);
      if (this.seCruza(e, (x) => this.enSalida(plan, x, r, r.d), 0, 9, false, 12)) pf = null;
      else { e.parc = true; e.saleW = w; e.act = { plan, t: 0 }; e.modo = antes = "vuelve"; e.dLat = pf.dCoche; e.latPF = 0; e.dPF = r.d; e.latPF = LAT_RAMAL - this.latParcFerme(e, r.d, pf); }
    }
    const para = pf ? pf.dCoche : antes === "vuelve" && e.corta ? finDe(e.corta) : r.d;
    if (antes === "vuelve") {
      if (pf) {
        // En clasificación (Q3/SQ3), los 3 primeros aparcan delante de sus carteles 1, 2, 3 en vez de meterse al garaje
        if (!e.parc) { e.parc = true; e.dLat = pf.dCoche - TURNO_PF[pf.pos - 1]; e.dPF = e.d; e.latPF = 0; e.latPF = e.lat - e.ap - this.latParcFerme(e, e.d, pf); }
        if (e.saleW && e.act) {
          const q = enPlan(e.act.plan, w - e.saleW);
          e.dFin = pf.dCoche;
          if (q.d < r.d) return this.enRamal(e, r, r.d - q.d, q.v), conS();
          if (q.d < pf.dCoche - 0.15) return this.enCarril(e, q.d, q.v, (d) => this.latParcFerme(e, d, pf!)), conS();
        }
        const meta = this.turnoPF(c.id) ? pf.dCoche : Math.min(pf.dCoche, Math.max(e.dLat, e.d));
        e.dFin = meta;
        const faltaPF = Math.max(0, meta - e.d), q = { d: e.d, v: e.v };
        const tope = Math.min(this.M.limite, faltaPF < 0.08 ? 0 : Math.sqrt(2 * 8.5 * faltaPF));
        if (e.dt > 0) {
          const n = Math.max(1, Math.min(60, Math.ceil(e.dt / 0.05))), h = e.dt / n;
          for (let i = 0; i < n; i++) { q.v = clamp(tope, Math.max(0, q.v - frena(q.v) * h), q.v + acelera(q.v) * h); q.d += q.v * h; }
        }
        if (q.d >= pf.dCoche - 0.15) { e.modo = "garaje"; return this.enParcFerme(e, pf), conS(); }
        e.modo = "vuelve";
        return this.enCarril(e, q.d, q.v, (d) => this.latParcFerme(e, d, pf!)), conS();
      }
      if (!e.w1 && !e.wAv && e.act && e.d < para - 0.1) {
        // iba detrás de otro y aún no ha llegado: termina de llegar
        e.dFin = para; e.act = { plan: e.act.plan, t: e.act.t + e.dt }; e.persigue = true;
        const q = this.enPlanDe(e);
        return this.enCarril(e, Math.min(q.d, para), q.v, (d) => this.latLlegada(d, para, true)), conS();
      }
      // los mecánicos lo empujan marcha atrás por donde salió
      e.dFin = para;
      if (e.corta) {
        if (!e.wAv) {
          e.wEsp ||= w;
          const avance = crearPlan(para, 0, r.d, 0, () => 6, () => 6, 0.25), T = duracion(avance);
          // avanza cuando ya no se cruza con nadie (y si dos se esperasen el uno al otro, al cabo de un rato)
          const libre = w - e.wEsp > 45 || !this.seCruza(e, (x) => (x < T ? this.enLlegada(enPlan(avance, x).d, para) : this.enEmpuje(r, x - T)), 0.4, T + 12);
          if (!libre) return this.enCarril(e, para, 0, (d) => this.latLlegada(d, para, true)), conS();
          e.wAv = w; e.avance = avance;
        }
        const q = enPlan(e.avance!, w - e.wAv);
        if (w - e.wAv < duracion(e.avance!)) return this.enCarril(e, q.d, q.v, (d) => this.latLlegada(d, para, true)), conS();
        e.corta = undefined;
      }
      e.w1 ||= w;
      const x = this.empuje((e.empuja = w - e.w1), r);
      e.modo = x >= r.largo ? "garaje" : "vuelve";
      return this.enRamal(e, r, x, 0), conS();
    }
    if (c.loc === "fin" || antes === "regreso" || (venia && !corte && (e.vSim > 5 || antes === "saleGaraje"))) {
      if (antes !== "regreso") {
        // se retira con el coche rodando y vuelve al garaje, o se para fuera de la pista
        if (c.loc === "out" && !/en boxes/.test(c.retireReason ?? "")) { if (antes === "sale") e.sSim = e.s; e.modo = "averia"; e.w0 = w; e.w1 = e.vSim; e.cose++; return this.averia(e, w); }
        const fin = c.loc === "fin";
        const salia = antes === "saleGaraje" ? r.d : this.cajon(c.team.id);
        if (fin && corte) { e.w0 = w - Math.max(0, sess.t - c.finishT); e.vSim = this.M.vPista(0); sR = R.L; }
        else { e.w0 = wAntes; sR = R.sIni + mod(e.sSim - R.sIni + R.L / 2, R.L) - R.L / 2; }
        // desde donde está hasta la siguiente entrada (si ya la ha pasado, la de la vuelta siguiente)
        // (contado hacia atrás desde el principio del recorrido; `vuelta` es lo que mide una vuelta pasando por boxes)
        const vuelta = R.largo + R.L - (R.sFin - R.sIni), sigue = !corte && antes !== "pista" && !e.enPistaS, enSuCalle = sigue && !e.pista;
        const dSim = sigue ? e.d : recorridoDe(R, sR), antesDe = enSuCalle ? e.d < r.d - 12 && e.de !== "garaje" : dSim < inicioAprox(R) + 50 || (antes === "aprox" && e.d <= 0);
        const d0 = antesDe ? dSim : sigue ? dSim - vuelta : sR - R.L - R.sIni;
        e.deCalle = enSuCalle;
        if (enSuCalle) e.vSim = Math.max(e.v, 3);
        e.par = this.llegan.length % 2 ? -1 : 1;
        e.salida = this.planRegreso(c.id, d0, e.vSim, pf ? pf.dCoche : r.d, e.w0);
        e.corta = undefined; e.wAv = e.w1 = e.wEsp = 0; e.parc = !!pf; e.dLat = 1e9; e.dPF = -1e9;
        if (!pf && !corte) {
          const haz = (d: number) => (d === r.d ? e.salida!.plan : this.planRegreso(c.id, d0, e.vSim, d, e.w0).plan), hasta = this.dondePara(e, r, haz, w - e.w0);
          if (hasta < r.d - 1) e.salida = { ...e.salida, plan: (e.corta = haz(hasta)) };
        }
        e.modo = "regreso"; e.dSale = salia; if (!enSuCalle) e.cose++;
      }
      const t = w - e.w0, T = duracion(e.salida!.plan);
      e.act = { plan: e.salida!.plan, t };
      if (t < T) {
        const q = enPlan(e.salida!.plan, t);
        e.lado = 0.32 * e.par * sstep(0, 3, t) * (1 - sstep(-200, -60, q.d));
        const atras = q.d + R.largo + R.L - (R.sFin - R.sIni); // aún en la calle de la que salía
        if (e.deCalle && atras < R.largo) { const ini = e.dSale, de = e.de; this.enCarril(e, atras, q.v, (d) => this.latSalida(d, ini, de)); return conS(); }
        if (q.d <= 0) { e.pista = true; e.d = q.d; e.v = q.v; e.gar = 0; e.lat = 0; e.giro = 0; return conS(); }
        return this.enCarril(e, q.d, q.v, (d) => (pf ? this.latParcFerme(e, d, pf) : this.latLlegada(d, e.corta ? finDe(e.corta) : r.d, true))), conS();
      }
      if (pf) return this.enParcFerme(e, pf), conS();
      if (e.corta) { e.modo = "vuelve"; const hasta = finDe(e.corta); return this.enCarril(e, hasta, 0, (d) => this.latLlegada(d, hasta, true)), conS(); }
      const x = this.empuje((e.empuja = t - T), r);
      return this.enRamal(e, r, x, 0), conS();
    }
    if (antes === "averia") { if (w - e.w0 < T_AVERIA) return this.averia(e, w); }
    e.modo = "garaje";
    if (pf) return this.enParcFerme(e, pf), conS();
    return this.enRamal(e, r, r.largo, 0), conS();
  }
  private empuje(t: number, r: Ramal): number { return r.largo * sstep(0, (1.5 * r.largo) / V_EMPUJE, t - T_ESPERA); }
  /** Avería: levanta el pie, se echa fuera de la pista y se queda parado hasta que lo retiran. */
  private averia(e: Estado, w: number): PoseBoxes {
    const t = w - e.w0, v0 = e.w1, a = 5, T = v0 / a, u = Math.min(t, T);
    e.pista = true; e.v = Math.max(0, v0 - a * t); e.s = e.sSim + v0 * u - (a * u * u) / 2; e.arcen = sstep(0.8, Math.max(3, T * 0.8), t); e.gar = 0; e.giro = 0; e.lat = 0;
    return e;
  }
  /** Vuelta lenta hasta el garaje o la plaza de Parc Fermé. Los que llegarían pegados a otro van un poco más despacio. */
  private planRegreso(id: number, d0: number, v0: number, dFin: number, w0: number): Marchada {
    const { R } = this.o, linea = R.lineaEntrada, paso = 4;
    // levanta el pie poco a poco, pero en las curvas va como un coche de calle rápido
    const ritmo = (d: number, f: number) => Math.min(Math.max(46 * f, v0 - 0.06 * (d - d0)), Math.max(0.62 * f, 1 - (d - d0) / 700) * this.M.vPista(pistaDe(R, d)));
    const vuelta = R.largo + R.L - (R.sFin - R.sIni);
    const haz = (f: number) => crearPlan(d0, v0, dFin, 0, (d) => (d >= linea || d + vuelta < R.dB ? this.M.limite : Math.min(ritmo(d, f), enCalle(this.M, d + vuelta < R.largo ? d + vuelta : d, 1))),
      (v) => (v < this.M.limite ? 6 : 14), paso, 16);
    const en = (p: Plan, d: number) => { let i = 0; while (i < p.t.length - 1 && d0 + i * p.paso < d) i++; return w0 + p.t[i]; };
    const enPista = d0 < 0;
    let f = 1, plan = haz(f), t0 = en(plan, 0), t = en(plan, linea);
    this.llegan = this.llegan.filter((x) => x.id !== id && x.t > w0 - 10);
    // separa tanto en la boca del carril (d = 0) como en la línea del límite y evita que se crucen entre ambos puntos
    const choca = (a: number, b: number) =>
      this.llegan.some((x) => Math.abs(x.t - b) < 1.5 || (enPista && x.enPista && (Math.abs(x.t0 - a) < 1.5 || (x.t0 - a) * (x.t - b) <= 0)));
    for (let i = 0; i < 60 && choca(t0, t); i++) { plan = haz((f *= 0.985)); t0 = en(plan, 0); t = en(plan, linea); }
    this.llegan.push({ id, t0, t, enPista });
    return { plan, linea, crucero: this.M.limite, desvio: 0 };
  }
}
/** La misma llegada, pero parando antes (en la cola del cajón). */
function llegadaHasta(M: Marcha, l: Llegada, dFin: number): Plan {
  return crearPlan(l.plan.d0, l.plan.v[0], dFin, 0, (d) => (d < l.linea ? enCalle(M, d, l.k) : Math.min(l.crucero, enCalle(M, d, l.k))), (x) => (x < l.crucero - 0.01 ? FRENADA_CAJON : frena(x)));
}

/** Estado del semáforo 3D de salida del pit-lane: rojo (cerrado), verde (abierto) y azul (coche pasando por pista). */
export function estadoSemaforoSalida(sess: any): { rojo: boolean; verde: boolean; azul: boolean } {
  const rojo = !!sess?.pitExitClosed?.();
  const verde = !rojo;
  const azul = verde && !!sess?.pasaPorLaSalida?.();
  return { rojo, verde, azul };
}

export interface PlazaParcFerme { pos: 1 | 2 | 3; dCoche: number; dCartel: number; lat: number }

/** ¿Está activo el Parc Fermé con los carteles 1, 2, 3? Al acabar carrera/sprint o la parte final de clasificación (Q3/SQ3). */
export function parcFermeActivo(sess: any): boolean {
  if (!sess || !(sess.chequered || sess.finished)) return false;
  if (sess.kind === "RACE" || sess.kind === "SPRINT") return true;
  if ((sess.kind === "Q" || sess.kind === "SQ") && sess.parts?.length > 0 && sess.part === sess.parts.length - 1) return true;
  return false;
}

/** IDs de los tres primeros que aparcan delante de los carteles 1, 2 y 3 en Parc Fermé. En clasificación, cuando ya
 *  nadie puede mejorar: si no, el que aparca en el 1 podría tener que pasar luego al 2. */
export function top3ParcFerme(sess: any): number[] {
  if (!parcFermeActivo(sess)) return [];
  if (sess.kind === "RACE" || sess.kind === "SPRINT") {
    return (sess.cars as any[])
      .filter((c) => c.loc === "fin" && isFinite(c.finishT))
      .sort((a, b) => a.finishT - b.finishT)
      .slice(0, 3)
      .map((c) => c.id);
  }
  if ((sess.cars as any[]).some((c) => c.loc === "track" && c.run?.phase === "push")) return [];
  const ord = typeof sess.timingOrder === "function" ? sess.timingOrder() : sess.cars;
  return (ord as any[])
    .filter((c) => !c.eliminated && isFinite(c.bestByPart?.[sess.part] ?? c.best))
    .slice(0, 3)
    .map((c) => c.id);
}

/** Las tres plazas de Parc Fermé (P1 delante, P2 en medio, P3 detrás) y la posición de su cartel (3,2 m delante del morro). */
export function plazasParcFerme(R: Recorrido): PlazaParcFerme[] {
  const dBase = Math.max(R.dA + 12, Math.min(R.dB + 6, R.lineaSalida - 28));
  return [
    { pos: 1, dCoche: dBase + 16, dCartel: dBase + 19.2, lat: 0.28 },
    { pos: 2, dCoche: dBase + 8, dCartel: dBase + 11.2, lat: 0.28 },
    { pos: 3, dCoche: dBase, dCartel: dBase + 3.2, lat: 0.28 },
  ];
}
