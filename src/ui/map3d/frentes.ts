// Lo que hay pegado a la calle donde el terreno sube de golpe (Mónaco): edificios de apartamentos con balcones o un muro de
// mampostería con vegetación encima. Los estilos salen de fotos de la zona. Tapan el terreno, que ahí no se puede dibujar bien.
// Solo es geometría: el perfil del terreno lo da quien llama. Solo es dibujo.
// @ts-expect-error three no lleva tipos
import * as THREE from "three";
export const ESTILOS = ["marmol", "columnas", "corrido", "cristal", "crema", "hotel"] as const;
export interface Frente { s0: number; s1: number; side: -1 | 1; muro?: number; edificio?: Exclude<(typeof ESTILOS)[number], "hotel">; plantas?: number;
  /** Fachada recta entre s0 y s1, y qué parte ocupa (0–1): varios edificios pueden compartir la misma línea. */
  recto?: readonly [number, number];
  /** Con muro: metros de jardín arbolado detrás, haya ladera o no. */
  jardin?: number }
/** Un corte de la ladera: calle, sentido hacia fuera, metro desde el que se construye, altura del terreno sobre la calle y, si el corte acaba en otra calle, la de esa calle. */
export interface Corte { x: number; y: number; z: number; rx: number; rz: number; desde: number; alturas: number[]; otraCalle?: number }
export const PASO = 1; // m entre alturas del corte, empezando en «desde»
type P3 = number[];

const enVentana = (v: number[], r: number, f: (a: number[]) => number) => v.map((_, i) => f(v.slice(Math.max(0, i - r), i + r + 1)));
const media = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
/** Suaviza sin pasar nunca del valor de partida: la obra no puede dejar tierra por delante. */
export const suaveMenor = (v: number[], r: number) => enVentana(enVentana(v, r, (a) => Math.min(...a)), r, media);

/** Metros desde el eje de la calle a los que va la fachada o el muro (`linea`) y hasta donde se puede construir (`fin`). */
export function lineas(cortes: Corte[]) {
  // donde hay otra calle, nada pasa de su borde
  const fin = suaveMenor(cortes.map((c) => c.desde + (c.alturas.length - 1) * PASO), 3).map((d, i) => Math.max(cortes[i].desde + 0.5, d));
  // entre dos cortes la obra va recta: cada uno respeta también las defensas del de al lado
  const minimo = enVentana(cortes.map((c) => c.desde), 1, (a) => Math.max(...a));
  // un paso antes de donde empieza a subir la tierra
  const linea = suaveMenor(cortes.map((c) => { const j = c.alturas.findIndex((h) => h > 0.35); return c.desde + (j < 0 ? c.alturas.length - 1 : j - 1) * PASO; }), 3)
    .map((d, i) => Math.min(fin[i], Math.max(minimo[i], d)));
  return { linea, fin };
}
/** Altura del terreno a l metros del eje, mirando también alrededor para que nada asome. */
function terreno(cortes: Corte[], i: number, l: number) {
  let h = -9;
  for (let k = Math.max(0, i - 1); k <= Math.min(cortes.length - 1, i + 1); k++) for (const d of [-1, 0, 1]) {
    const c = cortes[k], j = Math.round((l + d - c.desde) / PASO);
    if (j >= 0 && j < c.alturas.length) h = Math.max(h, c.alturas[j]);
  }
  return h;
}

export class Obra {
  muro: number[] = []; muroUv: number[] = [];
  pared: number[] = []; paredUv: number[] = [];
  liso: number[] = []; lisoColor: number[] = [];
  jardin: number[] = [];
  plantas: [number, number, number, number][] = [];
  private cuadro(v: number[], a: P3, b: P3, c: P3, d: P3) { v.push(...a, ...b, ...c, ...a, ...c, ...d); }
  private plano(a: P3, b: P3, c: P3, d: P3, color: P3) { this.cuadro(this.liso, a, b, c, d); for (let k = 0; k < 6; k++) this.lisoColor.push(...color); }
  /** Un trozo de la lámina de fachadas: estilo, si es planta baja, de u0 a u1 (0–1 en un módulo de 12 m). */
  private tela(a: P3, b: P3, c: P3, d: P3, estilo: number, baja: boolean, u0: number, u1: number) {
    this.cuadro(this.pared, a, b, c, d);
    const U = (u: number) => (baja ? 0.5 : 0) + (0.004 + 0.992 * u) / 2, v0 = 1 - (estilo + 0.985) / ESTILOS.length, v1 = 1 - (estilo + 0.015) / ESTILOS.length;
    this.paredUv.push(U(u0), v0, U(u1), v0, U(u1), v1, U(u0), v0, U(u1), v1, U(u0), v1);
  }

  frente(f: Frente, cortes: Corte[]) {
    const { linea, fin } = lineas(cortes), n = cortes.length;
    if (f.jardin) for (let i = 0; i < n; i++) { linea[i] = cortes[i].desde; fin[i] = Math.min(fin[i], linea[i] + f.jardin); }
    const p = (i: number, l: number, h: number): P3 => { const c = cortes[i]; return [c.x + c.rx * l, c.y + h, c.z + c.rz * l]; };
    const alto = f.edificio ? 0 : f.muro ?? 7, FILAS = 6;
    // el muro no sube más que la tierra que sujeta
    const cresta = cortes.map((_, i) => { let m = 0.9; for (let l = linea[i]; l <= fin[i]; l++) m = Math.max(m, terreno(cortes, i, l)); return m; });
    // donde la calle de arriba está pegada, el muro llega hasta ella
    const muro = enVentana(cresta.map((h, i) => Math.min(alto, Math.max(h + 0.2, fin[i] - linea[i] < 6 ? cortes[i].otraCalle ?? 0 : 0))), 2, media);
    // ladera con vegetación, por encima del terreno
    const ladera = (i: number, k: number) => {
      const l = linea[i] + 0.5 + (fin[i] - linea[i] - 0.5) * k / FILAS;
      return p(i, l, k ? Math.max(muro[i] * (f.edificio ? 0 : 1) - (k > 3 ? 99 : 0), terreno(cortes, i, l) + 0.25) : muro[i]);
    };
    let u = 0;
    for (let i = 0; i + 1 < n; i++) {
      const j = i + 1;
      // en el interior de una curva los cortes se cruzan: ahí se acaba la ladera, o saldrían picos sobre la calle
      const pie = [p(i, linea[i], 0), p(j, linea[j], 0)], cruza = (l: number) => { const a = p(i, Math.min(l, fin[i]), 0), b = p(j, Math.min(l, fin[j]), 0); return (b[0] - a[0]) * (pie[1][0] - pie[0][0]) + (b[2] - a[2]) * (pie[1][2] - pie[0][2]) <= 0; };
      for (let k = 0; k < FILAS && !cruza(Math.max(linea[i], linea[j]) + (fin[i] - linea[i]) * (k + 1) / FILAS); k++) this.cuadro(this.jardin, ladera(i, k), ladera(j, k), ladera(j, k + 1), ladera(i, k + 1));
      if (f.edificio) continue;
      const a = p(i, linea[i], -0.8), b = p(j, linea[j], -0.8), c = p(j, linea[j], muro[j]), d = p(i, linea[i], muro[i]), u1 = u + Math.hypot(b[0] - a[0], b[2] - a[2]);
      this.cuadro(this.muro, a, b, c, d);
      const V = 6; // m por repetición
      this.muroUv.push(u / V, 0, u1 / V, 0, u1 / V, muro[j] / V, u / V, 0, u1 / V, muro[j] / V, u / V, muro[i] / V);
      u = u1;
      const PRETIL = [0.8, 0.76, 0.66]; // piedra clara
      const q = (m: number, l: number, h: number) => p(m, linea[m] + l, muro[m] + h);
      this.plano(q(i, -0.15, -0.2), q(j, -0.15, -0.2), q(j, -0.15, 0.55), q(i, -0.15, 0.55), PRETIL);
      this.plano(q(i, -0.15, 0.55), q(j, -0.15, 0.55), q(j, 0.4, 0.55), q(i, 0.4, 0.55), PRETIL);
      this.plano(q(i, 0.4, 0.55), q(j, 0.4, 0.55), q(j, 0.4, -0.2), q(i, 0.4, -0.2), PRETIL);
      // copas apretadas: setos junto al pretil y árboles detrás
      for (let k = 0; k < 9; k++) {
        const az = Math.abs(Math.sin(i * 12.9898 + k * 78.233 + f.s0) * 43758.5453) % 1, l = linea[i] + 1.4 + (fin[i] - linea[i] - 3.4) * ((k + az) / 9);
        if (l < linea[i] + 1.3 || l > fin[i] - 1.8 || cruza(l + 2) || (!f.jardin && terreno(cortes, i, l) < 0.6)) continue;
        const [x, y, z] = p(i, l, Math.max(terreno(cortes, i, l), k < 2 ? muro[i] : 0)); this.plantas.push([x, y, z, az]);
      }
    }
    if (f.edificio) this.edificio(f, cortes, linea, fin);
  }

  /**
   * El hotel de la horquilla, encima del túnel: bajo acristalado, cuatro plantas de terrazas tras una retícula de hormigón y ático.
   * `calle` es la cota de su entrada y `pie(x, z)` hasta dónde baja cada fachada (sobre el túnel, solo hasta su techo).
   */
  hotel(planta: [number, number][], calle: number, pie: (x: number, z: number) => number) {
    const e = ESTILOS.indexOf("hotel"), n = planta.length, BAJO = 4.6, PLANTA = 3.05, PLANTAS = 4, HORMIGON = [0.9, 0.82, 0.68], CANTO = [1, 0.93, 0.79], SOMBRA = [0.5, 0.46, 0.39];
    const area = planta.reduce((s, a, i) => { const b = planta[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), sg = Math.sign(area), techo = calle + BAJO + PLANTAS * PLANTA;
    planta.forEach((a, i) => {
      const b = planta[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], fx = t[1] * sg, fz = -t[0] * sg;
      const vanos = Math.max(1, Math.round(L / 3.6)), en = (u: number, fuera: number, y: number): P3 => [a[0] + t[0] * L * u + fx * fuera, y, a[1] + t[1] * L * u + fz * fuera];
      for (let k = 0; k < vanos; k++) {
        const u0 = k / vanos, u1 = (k + 1) / vanos, m = en((u0 + u1) / 2, 0, 0), y0 = Math.min(calle, pie(m[0], m[2])), c0 = (k % 3) / 3, c1 = c0 + 1 / 3;
        if (y0 < calle - 0.1) this.plano(en(u0, 0, y0), en(u1, 0, y0), en(u1, 0, calle), en(u0, 0, calle), HORMIGON);
        this.tela(en(u0, -0.4, calle), en(u1, -0.4, calle), en(u1, -0.4, calle + BAJO), en(u0, -0.4, calle + BAJO), e, true, c0, c1);
        for (let q = 0; q <= PLANTAS; q++) {
          const y = calle + BAJO + q * PLANTA, alto = q === PLANTAS ? 0.95 : 0.22;
          this.plano(en(u0, 1.3, y - 0.3), en(u1, 1.3, y - 0.3), en(u1, 1.3, y + alto), en(u0, 1.3, y + alto), CANTO);
          this.plano(en(u0, -0.4, y - 0.3), en(u1, -0.4, y - 0.3), en(u1, 1.3, y - 0.3), en(u0, 1.3, y - 0.3), SOMBRA);
          this.plano(en(u0, -0.4, y + 0.02), en(u1, -0.4, y + 0.02), en(u1, 1.3, y + 0.02), en(u0, 1.3, y + 0.02), CANTO);
          if (q === PLANTAS) continue;
          this.tela(en(u0, -0.4, y), en(u1, -0.4, y), en(u1, -0.4, y + PLANTA), en(u0, -0.4, y + PLANTA), e, false, c0, c1);
          // pilar entre vanos, a ras del canto
          const w = 0.17 / L;
          this.plano(en(u0 - w, 1.32, y), en(u0 + w, 1.32, y), en(u0 + w, 1.32, y + PLANTA), en(u0 - w, 1.32, y + PLANTA), CANTO);
          for (const v of [u0 - w, u0 + w]) this.plano(en(v, 1.32, y), en(v, -0.4, y), en(v, -0.4, y + PLANTA), en(v, 1.32, y + PLANTA), HORMIGON);
        }
      }
    });
    // azotea, y un ático más pequeño encogido hacia el centro
    const c = [0, 1].map((k) => planta.reduce((s, p) => s + p[k], 0) / n), atico = planta.map((p) => [c[0] + (p[0] - c[0]) * 0.8, c[1] + (p[1] - c[1]) * 0.86]);
    const tapa = (f: number[][], y: number, color: P3) => { for (const t of triangula(f)) { for (const k of t) { this.liso.push(f[k][0], y, f[k][1]); this.lisoColor.push(...color); } } };
    tapa(planta, techo, [0.6, 0.57, 0.52]); tapa(atico, techo + 3.3, CANTO); tapa(planta, Math.min(calle, techo) - 0.05, SOMBRA);
    atico.forEach((a, i) => { const b = atico[(i + 1) % n]; this.tela([a[0], techo, a[1]], [b[0], techo, b[1]], [b[0], techo + 3.3, b[1]], [a[0], techo + 3.3, a[1]], e, false, 0, Math.min(1, Math.max(0.33, Math.hypot(b[0] - a[0], b[1] - a[1]) / 12))); });
  }

  private edificio(f: Frente, cortes: Corte[], linea: number[], fin: number[]) {
    const e = ESTILOS.indexOf(f.edificio!), plantas = f.plantas ?? 6, bajo = e === 0 ? 8.4 : 4.6, PLANTA = 3.2;
    const y0 = Math.min(...cortes.map((c) => c.y)), techo = y0 + bajo + plantas * PLANTA;
    const fondo = Math.max(3, Math.min(14, ...cortes.map((c, i) => (c.otraCalle === undefined ? 14 : fin[i] - linea[i] - 2))));
    // la fachada, a pasos de un octavo de módulo
    const eje = cortes.map((c, i) => [c.x + c.rx * linea[i], c.z + c.rz * linea[i], c.rx, c.rz]), largo = [0];
    for (let i = 1; i < eje.length; i++) largo.push(largo[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
    const L = largo.at(-1)!, modulos = Math.max(1, Math.round(L / 12)), N = modulos * 8;
    const en = (k: number, fuera: number, y: number): P3 => { // fuera: metros hacia la calle
      const d = L * k / N; let i = 0; while (i + 2 < eje.length && largo[i + 1] < d) i++;
      const t = (d - largo[i]) / Math.max(0.01, largo[i + 1] - largo[i]), m = (q: number) => eje[i][q] + (eje[i + 1][q] - eje[i][q]) * t;
      return [m(0) - m(2) * fuera, y, m(1) - m(3) * fuera];
    };
    // vuelo de la pared (miradores) y de los balcones en cada octavo del módulo
    const mirador = [[0, 0, 0, 0, 0, 0, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]][e];
    const balcon = [[1.2, 1.75, 2, 2, 1.75, 1.2, 1.35, 1.35, 1.2], [1.7, 1.7, 1.7, 1.7, 0.6, 0.6, 0.6, 1.7, 1.7], [1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7], [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3], [1.1, 1.1, 1.1, 0.25, 0.25, 0.25, 1.1, 1.1, 1.1]][e];
    const CLARO = [[0.86, 0.83, 0.77], [0.8, 0.7, 0.54], [0.67, 0.57, 0.46], [0.86, 0.87, 0.86], [0.83, 0.76, 0.63]][e], SOMBRA = CLARO.map((v) => v * 0.6), peto = e === 3 ? 0.35 : 0.95;
    for (let k = 0; k < N; k++) {
      const m = k % 8, a = m / 8, b = (m + 1) / 8;
      this.tela(en(k, 0, y0 - 1), en(k + 1, 0, y0 - 1), en(k + 1, 0, y0 + bajo), en(k, 0, y0 + bajo), e, true, a, b);
      for (let q = 0; q <= plantas; q++) {
        const y = y0 + bajo + q * PLANTA, w0 = mirador[m], w1 = mirador[m + 1], v0 = balcon[m], v1 = balcon[m + 1], sube = q === plantas ? 0.5 : peto;
        if (q < plantas) this.tela(en(k, w0, y), en(k + 1, w1, y), en(k + 1, w1, y + PLANTA), en(k, w0, y + PLANTA), e, false, a, b);
        // en el mirador no hay peto: solo el canto del forjado
        const h = e === 0 && m > 5 && q < plantas ? 0.12 : sube;
        this.plano(en(k, v0, y - 0.35), en(k + 1, v1, y - 0.35), en(k + 1, v1, y + h), en(k, v0, y + h), CLARO);
        this.plano(en(k, 0, y - 0.35), en(k + 1, 0, y - 0.35), en(k + 1, v1, y - 0.35), en(k, v0, y - 0.35), SOMBRA);
        this.plano(en(k, v0, y + h), en(k + 1, v1, y + h), en(k + 1, v1 - 0.18, y + h), en(k, v0 - 0.18, y + h), CLARO);
      }
      this.plano(en(k, balcon[m], techo), en(k + 1, balcon[m + 1], techo), en(k + 1, -fondo, techo), en(k, -fondo, techo), [0.62, 0.58, 0.52]);
      // por detrás, hacia la calle de arriba
      for (let q = 0; q < plantas; q++) { const y = y0 + bajo + q * PLANTA; this.tela(en(k, -fondo, y), en(k + 1, -fondo, y), en(k + 1, -fondo, y + PLANTA), en(k, -fondo, y + PLANTA), 4, false, a, b); }
    }
    for (const k of [0, N]) this.plano(en(k, 0, y0 - 1), en(k, -fondo, y0 - 1), en(k, -fondo, techo), en(k, 0, techo), CLARO.map((v) => v * 0.93));
    // ático retranqueado
    const atico = Math.min(fondo - 1.5, 8), A = [N * 0.12, N * 0.88];
    if (atico > 3) {
      const yb = techo + 3, c = (k: number, l: number, y: number) => en(k, -l, y);
      for (let k = Math.ceil(A[0]); k < Math.floor(A[1]); k++) {
        this.tela(c(k, 2.2, techo), c(k + 1, 2.2, techo), c(k + 1, 2.2, yb), c(k, 2.2, yb), 4, false, (k % 8) / 8, (k % 8 + 1) / 8);
        this.plano(c(k, 1.6, yb), c(k + 1, 1.6, yb), c(k + 1, atico, yb), c(k, atico, yb), CLARO);
        this.plano(c(k, atico, techo), c(k + 1, atico, techo), c(k + 1, atico, yb), c(k, atico, yb), CLARO);
      }
      for (const k of [Math.ceil(A[0]), Math.floor(A[1])]) this.plano(c(k, 2.2, techo), c(k, atico, techo), c(k, atico, yb), c(k, 2.2, yb), CLARO);
    }
  }
}

const triangula = (f: number[][]) => THREE.ShapeUtils.triangulateShape(f.map(([x, z]) => new THREE.Vector2(x, z)), []);
const lienzo = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const azar = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** Mampostería irregular de la bajada del Loews, 6 × 6 m, con matas que cuelgan. */
export function lienzoMuro(): HTMLCanvasElement {
  const c = lienzo(512, 512), g = c.getContext("2d")!, az = azar(9);
  g.fillStyle = "#ab9a82"; g.fillRect(0, 0, 512, 512);
  // mampuestos de 15 a 45 cm, de cantos desiguales, casi del color del mortero
  for (let y = 0; y < 512; y += 16) for (let x = -20 + az() * 16; x < 512;) {
    const w = 13 + az() * 24, h = 11 + az() * 5, l = 168 + az() * 46, y1 = y + az() * 3, q = () => (az() - 0.5) * 5;
    g.fillStyle = `rgb(${l},${l * (0.88 + az() * 0.04)},${l * (0.74 + az() * 0.06)})`;
    g.beginPath(); g.moveTo(x + 2 + q(), y1 + q() * 0.4); g.lineTo(x + w * 0.6, y1 + q() * 0.4); g.lineTo(x + w - 2, y1 + 2 + q() * 0.4); g.lineTo(x + w - 1 + q() * 0.4, y1 + h * 0.7); g.lineTo(x + w * 0.7, y1 + h); g.lineTo(x + 2, y1 + h - 1 + q() * 0.4); g.closePath(); g.fill();
    if (az() < 0.3) { g.fillStyle = "rgba(60,46,32,.45)"; g.fillRect(x + w - 1, y1 + 3, 2, h - 4); }
    x += w + 1;
  }
  for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(70,58,44,${0.05 + az() * 0.09})`; const x = az() * 512; g.fillRect(x, 0, 6 + az() * 26, 512); } // churretes
  for (let m = 0; m < 5; m++) { const x0 = az() * 480 + 16, y0 = az() * 460 + 20; for (let k = 0; k < 34; k++) { const v = 58 + az() * 50; g.fillStyle = `rgb(${v * 0.7},${v},${v * 0.45})`; g.beginPath(); g.arc(x0 + (az() - 0.5) * 24, y0 + az() * 34, 2 + az() * 3, 0, 7); g.fill(); } }
  return c;
}

/** Lámina de fachadas: una fila por estilo; a la izquierda, una planta (12 × 3,2 m), y a la derecha, el bajo. */
export function lienzoFachadas(): HTMLCanvasElement {
  const W = 512, H = 192, c = lienzo(W * 2, H * ESTILOS.length), g = c.getContext("2d")!, az = azar(5);
  const r = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const ventana = (x: number, y: number, w: number, h: number, vidrio: string, marco: string) => { r(x - 4, y - 4, w + 8, h + 8, marco); const d = g.createLinearGradient(x, y, x + w, y + h); d.addColorStop(0, vidrio); d.addColorStop(1, "#1d262c"); g.fillStyle = d; g.fillRect(x, y, w, h); r(x + w / 2 - 2, y, 4, h, marco); };
  // 0 · Quai Kennedy: terrazas hondas con techo de madera y miradores turquesa; bajo de mármol gris a vetas
  let y = 0;
  r(0, y, W, H, "#2e1d17"); r(0, y, 400, 46, "#4a2a1e"); for (let x = 0; x < 400; x += 14) r(x, y, 3, 46, "#3a2018");
  for (const x of [22, 146, 270]) ventana(x, y + 58, 104, 134, "#4b5a5c", "#6d5142");
  r(384, y, 128, H, "#e6dfd0"); const t = g.createLinearGradient(392, 0, 504, 0); t.addColorStop(0, "#4f9d97"); t.addColorStop(0.5, "#9ad6cd"); t.addColorStop(1, "#4f9d97"); g.fillStyle = t; g.fillRect(394, y + 14, 108, 164); for (const x of [428, 464]) r(x, y + 14, 3, 164, "#dfe7e2");
  for (let k = 0; k < H; k += 3) { const l = 158 + az() * 44; r(W, y + k, W, 3, `rgb(${l},${l + 2},${l + 6})`); }
  for (const x of [96, 352]) { g.fillStyle = "#e4e6e6"; g.beginPath(); g.arc(W + x, y + 58, 46, Math.PI, 0); g.rect(W + x - 46, y + 58, 92, 134); g.fill(); g.fillStyle = "#2c3338"; g.beginPath(); g.arc(W + x, y + 58, 38, Math.PI, 0); g.rect(W + x - 38, y + 58, 76, 134); g.fill(); r(W + x - 2, y + 20, 4, 172, "#d5d8d8"); r(W + x - 38, y + 58, 76, 4, "#d5d8d8"); r(W + x - 38, y + 120, 76, 4, "#d5d8d8"); }
  g.fillStyle = "#e4e6e6"; g.beginPath(); g.arc(W + 224, y + 52, 21, 0, 7); g.fill(); g.fillStyle = "#30383d"; g.beginPath(); g.arc(W + 224, y + 52, 16, 0, 7); g.fill();
  // 1 · Portobello: crema tostado, balaustradas y bajo de columnas
  y = H; r(0, y, W, H, "#cbb48d"); r(0, y, W, 16, "#a8926e"); for (const x of [30, 160, 300, 410]) ventana(x, y + 46, 78, 146, "#5a5c55", "#efe3c8");
  r(W, y, W, H, "#4b3f33"); r(W, y, W, 34, "#d6c19a"); for (const x of [0, 128, 256, 384]) { r(W + x + 6, y + 34, 34, 158, "#dcc9a5"); r(W + x + 32, y + 34, 8, 158, "#b39f7c"); r(W + x, y + 34, 46, 12, "#e6d6b6"); }
  // 2 · Castellara: balcones corridos, pared parda en sombra y toldos
  y = 2 * H; r(0, y, W, H, "#6f5a48"); for (const x of [14, 140, 266, 392]) ventana(x, y + 40, 106, 152, "#4d4a45", "#8a745d"); r(140, y, 106, 44, "#b9a88c"); r(392, y, 106, 34, "#a39274");
  r(W, y, W, H, "#8d7963"); for (const x of [20, 190, 360]) ventana(W + x, y + 40, 130, 152, "#3b3f41", "#5c4c3e");
  // 3 · cristal azul con retícula blanca
  y = 3 * H; r(0, y, W, H, "#e4e6e4"); for (let x = 8; x < W; x += 84) ventana(x, y + 12, 72, 168, (x / 84 | 0) % 3 === 1 ? "#7fd0de" : "#2d93b5", "#f0f1ee");
  r(W, y, W, H, "#cfd2cf"); for (const x of [16, 184, 352]) ventana(W + x, y + 30, 144, 162, "#35535f", "#eceeec");
  // 4 · crema liso, también para las traseras
  y = 4 * H; r(0, y, W, H, "#d3c4a5"); for (const x of [40, 170, 300, 420]) { ventana(x, y + 48, 60, 144, "#6a6d68", "#f1e8d4"); r(x - 22, y + 48, 16, 100, "#7d9094"); }
  r(W, y, W, H, "#b8a88b"); for (const x of [40, 210, 380]) ventana(W + x, y + 50, 96, 142, "#454a4b", "#e2d5b8");
  // 5 · hotel de la horquilla: cristaleras hondas con barandilla de vidrio; abajo, el vestíbulo
  y = 5 * H; r(0, y, W, H, "#8c8270"); for (let x = 0; x < 3; x++) { const x0 = x * W / 3; ventana(x0 + 12, y + 22, W / 3 - 24, 170, x === 1 ? "#a3aeaa" : "#7f8c8a", "#b5aa94"); r(x0 + 8, y + 120, W / 3 - 16, 72, "rgba(150,170,168,.45)"); r(x0 + 8, y + 116, W / 3 - 16, 5, "#c9c5b8"); }
  r(W, y, W, H, "#2b3130"); for (let x = 0; x < W; x += 64) { ventana(W + x + 4, y + 62, 56, 130, "#6d7f7c", "#454b48"); } r(W, y, W, 40, "#4f7f74"); for (let x = 0; x < W; x += 32) r(W + x, y, 3, 40, "#86b3a6"); r(W, y + 40, W, 8, "#b9b4a4");
  return c;
}
