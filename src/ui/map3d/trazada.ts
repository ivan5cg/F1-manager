// Solo dibujo. Las coordenadas del optimizador están en metros, su salida en medias anchuras (derecha positiva).
import type { intervalos } from "./conjunto";
import { blur } from "./biomas";

type Muestras = ArrayLike<number>;
interface Calzada {
  n: number; ds: number; X: Muestras; Z: Muestras; perpX: Muestras; perpZ: Muestras;
  W_REAL: number; wr: Muestras; PS: number; kWP: Muestras; kWO: Muestras;
  centro?: Muestras; medio?: Muestras; bordes?: Muestras[];
}

export const MEDIO_COCHE = 0.95;
const PISADA = 0.24; // solo el neumático exterior puede pasar de la línea blanca, donde hay piano

/** Mínima curvatura en una vuelta cerrada. Se empieza con pocos puntos para que la entrada de una curva
 * influya en toda la recta. En cada refinamiento se interpola la solución anterior, también al pasar por meta.
 * Cada punto solo se puede mover por la normal que usa sitioCoche y hasta el límite de su lado. */
function minimizar(t: Calzada, nx: Float64Array, nz: Float64Array, izq: Float32Array, der: Float32Array) {
  const { n, X, Z } = t;
  const lateral = new Float64Array(n), impulso = new Float64Array(n), indices = new Int32Array(n);
  const x = new Float64Array(n), z = new Float64Array(n), largo = new Float64Array(n);
  const gx = new Float64Array(n), gz = new Float64Array(n);
  for (const paso of [8, 4, 2, 1]) {
    const m = Math.min(n, Math.max(3, Math.round(n / paso)));
    for (let j = 0; j < m; j++) indices[j] = Math.round(j * n / m);
    impulso.fill(0);
    for (let vuelta = 0; vuelta < (paso === 8 ? 80 : 32); vuelta++) {
      // Tangentes unitarias de los segmentos.
      for (let j = 0; j < m; j++) {
        const a = indices[j], b = indices[(j + 1) % m];
        const dx = X[b] - X[a] + nx[b] * lateral[b] - nx[a] * lateral[a];
        const dz = Z[b] - Z[a] + nz[b] * lateral[b] - nz[a] * lateral[a];
        const l = Math.sqrt(dx * dx + dz * dz) || 1;
        largo[j] = l; x[j] = dx / l; z[j] = dz / l;
      }
      // Integral de curvatura al cuadrado ≈ suma de |tangente saliente − entrante|² / longitud media.
      // Derivada respecto a cada segmento: cambio de dirección y cambio de longitud.
      for (let j = 0; j < m; j++) {
        const a = (j + m - 1) % m, b = (j + 1) % m;
        const u = 1 / (largo[a] + largo[j]), v = 1 / (largo[j] + largo[b]);
        const dx = -2 * (u * x[a] + v * x[b]), dz = -2 * (u * z[a] + v * z[b]);
        const giro = (x[j] * dz - z[j] * dx) / largo[j];
        const estira = 2 * ((1 - x[a] * x[j] - z[a] * z[j]) * u * u + (1 - x[b] * x[j] - z[b] * z[j]) * v * v);
        gx[j] = -z[j] * giro - x[j] * estira;
        gz[j] = x[j] * giro - z[j] * estira;
      }
      for (let j = 0; j < m; j++) {
        const i = indices[j], a = (j + m - 1) % m, h = Math.min(largo[a], largo[j]);
        const pendiente = (gx[a] - gx[j]) * nx[i] + (gz[a] - gz[j]) * nz[i];
        const delta = 0.78 * impulso[i] - 0.055 * h * h * h * pendiente;
        const l = Math.max(izq[i], Math.min(der[i], lateral[i] + delta));
        impulso[i] = l - lateral[i]; lateral[i] = l;
      }
    }
    for (let j = 0; j < m; j++) {
      const a = indices[j], b = j + 1 < m ? indices[j + 1] : n;
      for (let i = a + 1; i < b; i++) lateral[i] = lateral[a] + (lateral[b % n] - lateral[a]) * (i - a) / (b - a);
    }
  }
  return lateral;
}

/** Un metro de eje puede ser mucho menos en el interior de una horquilla. Repartir esa diferencia a lo
 * largo de la curva evita que el coche dibujado frene y acelere de golpe. El desfase es local y periódico. */
function avanceVisual(t: Calzada, nx: Muestras, nz: Muestras, lateral: Muestras) {
  const { n, X, Z, ds } = t, arco = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    arco[i + 1] = arco[i] + Math.hypot(X[j] - X[i] + nx[j] * lateral[j] - nx[i] * lateral[i],
      Z[j] - Z[i] + nz[j] * lateral[j] - nz[i] * lateral[i]);
  }
  const paso = arco[n] / n, radio = Math.round(32 / ds);
  const delta = Float32Array.from({ length: n }, (_, i) => arco[i] - i * paso);
  const suave = blur(blur(delta, radio, n), radio, n);
  return suave.map((d, i) => {
    // Invertir la longitud acumulada, prolongándola por los dos extremos al cruzar la meta.
    const objetivo = i * paso + d;
    const distancia = (j: number) => arco[(j + n) % n] + Math.floor(j / n) * arco[n];
    let j = i;
    while (distancia(j) > objetivo) j--;
    while (distancia(j + 1) < objetivo) j++;
    return ds * (j - i + (objetivo - distancia(j)) / (distancia(j + 1) - distancia(j) || 1));
  });
}

/** Cuánto se puede apartar un coche de la trazada por cada lado, en metros. El límite medido salta más de un metro entre
 * muestras (acaba un piano, se estrecha la calzada), y al que va pegado a él le daba volantazos: este va por dentro y es
 * liso. Se mide desde la trazada porque el eje tiene quiebros, y desde ella no se notan. */
function margenLiso(line: Float32Array, limite: Float32Array, medio: (i: number) => number, lado: number, n: number): Float32Array {
  const V = 2, libre = limite.map((v, i) => Math.max(0, lado * (v - line[i]) * medio(i)));
  const dentro = libre.map((_, i) => { let v = Infinity; for (let k = -V; k <= V; k++) v = Math.min(v, libre[(i + k + n) % n]); return v; });
  return blur(blur(dentro, V, n), 2, n).map((v: number, i: number) => lado * Math.min(v, libre[i]));
}

/** Calculada una vez tras medir la calzada. Los bordes sin suavizar también acotan los estrechamientos. */
export function trazadaVisual(t: Calzada, tramos: ReturnType<typeof intervalos>["lista"]) {
  const { n, X, Z } = t, nx = new Float64Array(n), nz = new Float64Array(n);
  const izq = new Float32Array(n), der = new Float32Array(n);
  const medio = (i: number) => t.medio?.[i] ?? t.wr[i] * t.W_REAL;
  for (let i = 0; i < n; i++) {
    const h = Math.hypot(t.perpX[i], t.perpZ[i]) || 1;
    nx[i] = t.perpX[i] / h; nz[i] = t.perpZ[i] / h;
    const c = t.centro?.[i] ?? 0, m = medio(i);
    const tramo = tramos.find(r => i >= r.inicio && i < r.fin)?.tramo;
    for (const lado of [-1, 1]) {
      const borde = t.bordes?.[lado < 0 ? 0 : 1][i] ?? c + lado * m;
      const rueda = borde + lado * PISADA;
      const piano = tramo ? tramo.hayPiano(X[i] + nx[i] * rueda, Z[i] + nz[i] * rueda)
        : (lado === t.PS ? t.kWP : t.kWO)[i] >= PISADA;
      const libre = Math.min(m, lado * (borde - c)) - MEDIO_COCHE + (piano ? PISADA : 0);
      (lado < 0 ? izq : der)[i] = c + lado * Math.max(0, libre);
    }
  }
  const metros = minimizar(t, nx, nz, izq, der), line = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = t.centro?.[i] ?? 0, m = medio(i);
    line[i] = (metros[i] - c) / m;
    izq[i] = (izq[i] - c) / m; der[i] = (der[i] - c) / m;
  }
  return {
    line, limiteIzq: izq, limiteDer: der, avance: avanceVisual(t, nx, nz, metros),
    margenIzq: margenLiso(line, izq, medio, -1, n), margenDer: margenLiso(line, der, medio, 1, n),
    // del centro de la calzada a la trazada, en metros y sin los picos del eje
    desvioLiso: blur(blur(line.map((v, i) => v * medio(i)), 3, n), 3, n),
  };
}

/**
 * Pequeña variación lateral determinista (m, derecha +) por piloto y punto de pista para romper
 * el efecto de «tren clónico». Estrictamente continua en meta al depender solo de `s` (sin saltos
 * al incrementar `lap`), y acotada en [-0.32, 0.32] m.
 */
export function variacionTrazada(carId: number, _lap: number, s: number, L: number, curv: number, wear: number, push: number): number {
  const len = L > 1 ? L : 5000;
  const h1 = ((Math.imul(carId + 1, 2654435761) >>> 0) / 4294967296) * 2 * Math.PI;
  const h2 = ((Math.imul(carId + 17, 2246822519) >>> 0) / 4294967296) * 2 * Math.PI;
  const onda = Math.sin((2 * Math.PI * s) / len + h1) * 0.14 + Math.sin((2 * Math.PI * s) / (2.7 * len) + h2) * 0.08;
  // En curva (curv > 0 izquierda, interior = −1): atacando muerde más el vértice; con goma gastada se abre más.
  const k = Math.tanh(curv / 0.012);
  const atk = push >= 3 ? -0.10 * Math.min(1, (push - 2) * 0.6) * k : 0;
  const desg = wear > 0.45 ? 0.12 * Math.min(1, (wear - 0.45) / 0.4) * k : 0;
  const total = onda + atk + desg;
  return Math.max(-0.32, Math.min(0.32, total));
}

