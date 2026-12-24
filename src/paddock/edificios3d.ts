// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fachadas del paddock (hospitalities, sala de prensa, dirección de carrera y la trasera de los garajes), los camiones de los
// equipos y lo que hay en la plaza (quiosco, carritos aparcados y postes de señales). Se construyen en el
// juego, sin descargar nada, con las mismas medidas, puertas y huellas que las piezas de scripts/blender/exterior.py. Cada
// equipo lleva su estilo de fachada. Detrás de los cristales hay salas dibujadas en el sombreador, con fondo real al moverse.
import * as THREE from "three";

export interface EdificioMundo { id: string; clave: string; x: number; z: number; rotY: number; equipoId?: string; nombre: string; color: string; color2: string; /** Garaje sin el box por dentro (visto de lejos). */ soloFuera?: boolean }
export const ESTILOS_FACHADA = ["lamas", "marco", "celosia", "bandas"] as const;
export type EstiloFachada = (typeof ESTILOS_FACHADA)[number];

/** Estilo fijo de cada equipo; los que no están en la lista (tu equipo propio), por su nombre. */
const ESTILO: Record<string, EstiloFachada> = { ferrari: "marco", mclaren: "lamas", mercedes: "bandas", redbull: "celosia", astonmartin: "lamas", alpine: "celosia", williams: "marco", haas: "bandas", audi: "lamas", racingbulls: "bandas", cadillac: "marco" };
export function estiloDe(id: string): EstiloFachada {
  if (ESTILO[id]) return ESTILO[id];
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return ESTILOS_FACHADA[h % 4];
}

const MEDIDAS = { pequena: [12, 8, 1], mediana: [16, 9, 2], grande: [22, 12, 3] } as const;
/** Las piezas de exterior/ que levanta este módulo. */
export const esEdificioPropio = (clave: string) => /^exterior\/(hospitality_|sala_prensa$|direccion_carrera$|quiosco$|camion_equipo$|centro_medico$|carpa$|garaje_extremo_)/.test(clave);
/** Dónde está la puerta de cada pieza, en su propio espacio (las anclas de Blender). */
export function puertaDe(clave: string): { x: number; z: number } {
  const m = clave.match(/hospitality_(\w+)/)?.[1] as keyof typeof MEDIDAS | undefined;
  if (clave.endsWith("camion_equipo")) return { x: -3, z: 2.6 };
  return { x: 0, z: m ? MEDIDAS[m][1] / 2 + 0.5 : clave.endsWith("quiosco") ? 1.8 : 5.6 };
}

// ------------------------------------------------------------------ geometría
/** Acabados que pinta el sombreador de obra. */
export const LISO = 0, CHAPA = 1, MADERA = 2, LOSA = 3, SETO = 4, REJILLA = 5, ASFALTO = 6, MOQUETA = 7, PARQUE = 8;
export interface Acabado { c: THREE.Color; r: number; m: number; t: number }
export const acabado = (c: THREE.ColorRepresentation, r = 0.6, m = 0, t = LISO): Acabado => ({ c: new THREE.Color(c), r, m, t });
export const GRAFITO = acabado("#22272e", 0.45, 0.4), ALUMINIO = acabado("#a9b0b6", 0.35, 0.7), BLANCO = acabado("#d5d8da", 0.5, 0.05, CHAPA), BLANCO_LISO = acabado("#d5d8da", 0.5, 0.05), NOGAL = acabado("#8a5d3b", 0.65, 0, MADERA), TARIMA = acabado("#77695c", 0.8, 0, MADERA), LOSAS = acabado("#8c8e8f", 0.85, 0, LOSA), VERDE = acabado("#3f6b2c", 0.95, 0, SETO), NEGRO = acabado("#14171b", 0.6, 0.1), LAMAS = acabado("#6f777e", 0.5, 0.4, REJILLA), LONA = acabado("#e4e0d6", 0.85);

export type Punto = [number, number, number];
/** Junta piezas en una sola geometría, ya colocadas en el mundo. */
class Lote {
  pos: number[] = []; nor: number[] = []; col: number[] = []; ext: number[] = []; uv: number[] = [];
  constructor(private n: number) {}
  cara(M: THREE.Matrix4, a: Punto, b: Punto, c: Punto, d: Punto, col: THREE.Color, ext: number[], uvs?: number[]) {
    const P = [a, b, c, d].map((p) => new THREE.Vector3(...p).applyMatrix4(M)), n = new THREE.Vector3().subVectors(P[1], P[0]).cross(new THREE.Vector3().subVectors(P[2], P[0])).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(P[i].x, P[i].y, P[i].z); this.nor.push(n.x, n.y, n.z); this.col.push(col.r, col.g, col.b); this.ext.push(...ext);
      if (uvs) this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
    }
  }
  geometria(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry(), a = (n: string, v: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
    a("position", this.pos, 3); a("normal", this.nor, 3); a("color", this.col, 3);
    if (this.n) a("aExt", this.ext, this.n);
    if (this.uv.length) a("uv", this.uv, 2);
    return g;
  }
}

/** Los lotes de una zona del paddock y las herramientas para llenarlos. */
export class Obra {
  solido = new Lote(3); cristal = new Lote(4); vidrio = new Lote(0); luz = new Lote(0); rotulo = new Lote(0); charco = new Lote(0); luzFija = new Lote(0);
  /** Dentro de un garaje: las piezas reciben la luz del techo, de día y de noche, y sus focos no se apagan. */
  dentro = false;
  M = new THREE.Matrix4();
  constructor(readonly fino: boolean) {}

  /** Caja apoyada en `y`, centrada en x y z. `caras`: cuáles se hacen (r l t b f a: derecha, izquierda, arriba, abajo, frente, atrás). */
  caja(w: number, h: number, d: number, x: number, y: number, z: number, a: Acabado, caras = "rltbfa") {
    this.prisma(this.solido, w, h, d, x, y, z, a.c, [a.r + (this.dentro ? 2 : 0), a.m, a.t], caras);
  }
  foco(w: number, h: number, d: number, x: number, y: number, z: number) { this.prisma(this.dentro ? this.luzFija : this.luz, w, h, d, x, y, z, new THREE.Color(1, 1, 1), [], "rltbfa"); }
  /** Pantalla encendida, con su gráfica y un par de líneas de datos, hacia la cara `cara` (f, r o l). */
  pantallita(w: number, h: number, x: number, y: number, z: number, cara: "f" | "r" | "l", i: number) {
    const c = [[0.03, 0.12, 0.24], [0.04, 0.17, 0.11], [0.05, 0.07, 0.10], [0.20, 0.05, 0.04]][i], de = cara === "f", s = cara === "l" ? -1 : 1;
    const p = (an: number, al: number, du: number, dy: number, sale: number, col: number[]) => this.prisma(this.luzFija, de ? an : 0.004, al, de ? 0.004 : an, x + (de ? du : s * sale), y + dy, z + (de ? sale : du), new THREE.Color(...col), [], cara);
    p(w, h, 0, 0, 0, c); p(w * 0.66, h * 0.07, -w * 0.1, h * 0.74, 0.004, [0.45, 0.5, 0.52]); p(w * 0.42, h * 0.07, -w * 0.2, h * 0.52, 0.004, [0.5, 0.36, 0.06]); p(w * 0.8, h * 0.05, 0, h * 0.24, 0.004, [0.08, 0.42, 0.2]);
  }
  baranda(w: number, h: number, d: number, x: number, y: number, z: number) { this.prisma(this.vidrio, w, h, d, x, y, z, new THREE.Color("#9fb9c4"), [], "rlfa"); }
  /** Paño de cristal con sala detrás. `tipo`: 0 hospitality, 1 redacción, 2 sala de control. */
  ventana(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.Color, tipo: number, caras: string, suelo = y, alto = h) {
    this.prisma(this.cristal, w, h, d, x, y, z, color, [suelo, alto, tipo, (Math.abs(x * 7.3 + z * 3.1 + this.M.elements[12]) % 17) + y], caras);
  }
  private prisma(l: Lote, w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, e: number[], caras: string) {
    const a = x - w / 2, b = x + w / 2, u = y + h, f = z + d / 2, t = z - d / 2, M = this.M;
    if (caras.includes("f")) l.cara(M, [a, y, f], [b, y, f], [b, u, f], [a, u, f], c, e);
    if (caras.includes("a")) l.cara(M, [b, y, t], [a, y, t], [a, u, t], [b, u, t], c, e);
    if (caras.includes("r")) l.cara(M, [b, y, f], [b, y, t], [b, u, t], [b, u, f], c, e);
    if (caras.includes("l")) l.cara(M, [a, y, t], [a, y, f], [a, u, f], [a, u, t], c, e);
    if (caras.includes("t")) l.cara(M, [a, u, f], [b, u, f], [b, u, t], [a, u, t], c, e);
    if (caras.includes("b") && y > 0.001) l.cara(M, [a, y, t], [b, y, t], [b, y, f], [a, y, f], c, e);
  }
  /** Barra cuadrada entre dos puntos. */
  viga(p: Punto, q: Punto, g: number, a: Acabado) {
    const P = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), eje = Q.clone().sub(P).normalize(), l = new THREE.Vector3().crossVectors(eje, Math.abs(eje.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(l, eje);
    const e = (o: THREE.Vector3, s: number, t: number): Punto => { const r = o.clone().addScaledVector(l, (s * g) / 2).addScaledVector(v, (t * g) / 2); return [r.x, r.y, r.z]; };
    for (const [s0, t0, s1, t1] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) this.solido.cara(this.M, e(P, s0, t0), e(P, s1, t1), e(Q, s1, t1), e(Q, s0, t0), a.c, [a.r + (this.dentro ? 2 : 0), a.m, a.t]);
  }
  /** Tronco de cono (o cilindro) vertical, con tapa. */
  redondo(r0: number, r1: number, h: number, x: number, y: number, z: number, a: Acabado, lados = 10, tapa = true) {
    const e = [a.r + (this.dentro ? 2 : 0), a.m, a.t], p = (i: number, r: number, yy: number): Punto => { const t = (i / lados) * Math.PI * 2; return [x + Math.sin(t) * r, yy, z + Math.cos(t) * r]; };
    for (let i = 0; i < lados; i++) {
      this.solido.cara(this.M, p(i, r0, y), p(i + 1, r0, y), p(i + 1, r1, y + h), p(i, r1, y + h), a.c, e);
      if (tapa && i % 2 === 0) this.solido.cara(this.M, [x, y + h, z], p(i, r1, y + h), p(i + 1, r1, y + h), p(i + 2, r1, y + h), a.c, e);
    }
  }
  /** Luz que sale por la fachada al suelo, de noche: `z` es la fachada. */
  /** Cilindro tumbado, con el eje en z: ruedas, toldos. */
  tumbado(r: number, d: number, x: number, y: number, z: number, a: Acabado, lados = 14) {
    const e = [a.r + (this.dentro ? 2 : 0), a.m, a.t], p = (i: number, zz: number): Punto => { const t = (i / lados) * Math.PI * 2; return [x + Math.cos(t) * r, y + Math.sin(t) * r, zz]; }, f = z + d / 2, t = z - d / 2;
    for (let i = 0; i < lados; i++) this.solido.cara(this.M, p(i, t), p(i + 1, t), p(i + 1, f), p(i, f), a.c, e);
    for (let i = 0; i < lados; i += 2) { this.solido.cara(this.M, [x, y, f], p(i, f), p(i + 1, f), p(i + 2, f), a.c, e); this.solido.cara(this.M, [x, y, t], p(i + 2, t), p(i + 1, t), p(i, t), a.c, e); }
  }
  charcoLuz(w: number, largo: number, z: number) {
    const y = 0.095, a = w / 2;
    this.charco.cara(this.M, [-a - largo * 0.35, y, z + largo], [a + largo * 0.35, y, z + largo], [a, y, z], [-a, y, z], new THREE.Color(1, 1, 1), [], [0, 0, 1, 0, 1, 1, 0, 1]);
  }
  /** El nombre lo más grande que quepa en w × h, recortando el aire de los lados del hueco. */
  nombreGrande(w: number, h: number, x: number, y: number, z: number, nombre: string, atlas: Atlas, giro = 0) {
    const [u0, v0, u1, v1] = atlas.nombre(nombre), f = Math.min(1, nombre.length * 0.057 + 0.05), k = Math.min(h, (w * 108) / (1024 * f)), m = (u0 + u1) / 2, a = ((u1 - u0) * f) / 2;
    this.cartel((k * 1024 * f) / 108, k, x, y + (h - k) / 2, z, [m - a, v0, m + a, v1], 1, giro);
  }
  /** Cartel: un hueco del atlas. */
  cartel(w: number, h: number, x: number, y: number, z: number, hueco: Hueco, brillo = 1, giro = 0) {
    const [u0, v0, u1, v1] = hueco, c = Math.cos(giro), s = Math.sin(giro), p = (dx: number, yy: number): Punto => [x + dx * c, yy, z - dx * s];
    this.rotulo.cara(this.M, p(-w / 2, y), p(w / 2, y), p(w / 2, y + h), p(-w / 2, y + h), new THREE.Color(brillo, brillo, brillo), [], [u0, v0, u1, v0, u1, v1, u0, v1]);
  }
}

// ------------------------------------------------------------------ carteles
type Hueco = [number, number, number, number];
const FUENTE = `"Titillium Web", "Arial Narrow", system-ui, sans-serif`;
/** Letreros pequeños de la plaza. */
const CHICOS = ["PADDOCK", "CAFÉ", "↑  BOXES", "↓  BOXES", "↑  HOSPITALITIES", "↓  HOSPITALITIES", "←  PRENSA", "PRENSA  →", "←  DIRECCIÓN", "DIRECCIÓN  →", "ESPRESSO", "CAPPUCCINO", "CENTRO MÉDICO", "URGENCIAS", "ESCALERA", "INVITADOS"] as const;
/** Un atlas con el nombre de cada edificio (letras sueltas), los letreros de la plaza y las pantallas de las fachadas. */
export class Atlas {
  readonly W = 1024; readonly H: number; private cv = document.createElement("canvas"); private g: CanvasRenderingContext2D; readonly tex: THREE.CanvasTexture;
  private lista: EdificioMundo[]; private textos: string[];
  constructor(todos: EdificioMundo[], private chicos: readonly string[] = CHICOS) {
    this.textos = [...new Set(todos.filter((e) => /hospitality|sala_prensa|direccion|camion|garaje/.test(e.clave) && e.nombre).map((e) => e.nombre))];
    this.lista = todos.filter((e) => e.clave.includes("hospitality"));
    this.H = this.textos.length * 112 + 256 + 300;
    this.cv.width = this.W; this.cv.height = this.H;
    this.g = this.cv.getContext("2d")!;
    this.pinta();
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    document.fonts?.ready.then(() => { this.pinta(); this.tex.needsUpdate = true; });
  }
  nombre(n: string): Hueco { const i = Math.max(0, this.textos.indexOf(n)); return [0, 1 - ((i + 1) * 112 - 2) / this.H, 1, 1 - (i * 112 + 2) / this.H]; }
  /** Letrero de la plaza, 4 por fila (proporción 4:1). */
  chico(t: string): Hueco { const i = Math.max(0, this.chicos.indexOf(t)), x = (i % 4) * 256, y = this.textos.length * 112 + Math.floor(i / 4) * 64; return [(x + 2) / this.W, 1 - (y + 62) / this.H, (x + 254) / this.W, 1 - (y + 2) / this.H]; }
  pantalla(id: string): Hueco { const i = Math.max(0, this.lista.findIndex((e) => e.id === id)), w = this.W / Math.max(1, this.lista.length); return [(i * w + 2) / this.W, 2 / this.H, ((i + 1) * w - 2) / this.W, 298 / this.H]; }
  private pinta() {
    const { g, W, H } = this;
    g.clearRect(0, 0, W, H);
    this.chicos.forEach((t, i) => {
      const x = (i % 4) * 256, y = this.textos.length * 112 + Math.floor(i / 4) * 64;
      g.fillStyle = "rgba(255,255,255,0.004)"; g.fillRect(x, y, 256, 64);
      g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `900 46px ${FUENTE}`;
      g.font = `900 ${Math.min(46, (46 * 240) / g.measureText(t).width)}px ${FUENTE}`;
      g.fillText(t, x + 128, y + 34);
    });
    this.textos.forEach((nombre, i) => {
      const y = i * 112;
      // mismo blanco transparente alrededor: al reducir, las letras no cogen borde negro
      g.fillStyle = "rgba(255,255,255,0.004)"; g.fillRect(0, y, W, 112);
      g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
      let px = 92;
      const texto = nombre.toUpperCase();
      g.font = `900 ${px}px ${FUENTE}`;
      px = Math.min(px, (px * (W - 40)) / g.measureText(texto).width);
      g.font = `900 ${px}px ${FUENTE}`;
      g.fillText(texto, W / 2, y + 60);
    });
    this.lista.forEach((e, i) => {
      const texto = e.nombre.toUpperCase();
      // pantalla vertical: color del equipo, trazos en diagonal y el nombre de lado
      const w = W / this.lista.length, x = i * w, y0 = H - 300;
      g.save();
      g.beginPath(); g.rect(x, y0, w, 300); g.clip();
      const f = g.createLinearGradient(x, y0, x + w, H), c = new THREE.Color(e.color), osc = `#${c.clone().multiplyScalar(0.12).getHexString()}`;
      f.addColorStop(0, osc); f.addColorStop(0.55, `#${c.clone().multiplyScalar(0.6).getHexString()}`); f.addColorStop(1, osc);
      g.fillStyle = f; g.fillRect(x, y0, w, 300);
      for (let k = 0; k < 7; k++) { g.fillStyle = k % 3 === 1 ? e.color2 : e.color; g.globalAlpha = 0.16 + 0.1 * (k % 3); g.beginPath(); const a = y0 + 40 + k * 46; g.moveTo(x, a + 60); g.lineTo(x + w, a - 40); g.lineTo(x + w, a - 40 + 7 + k * 2); g.lineTo(x, a + 67 + k * 2); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = "#ffffff";
      g.translate(x + w / 2, y0 + 150); g.rotate(-Math.PI / 2);
      g.font = `900 60px ${FUENTE}`;
      g.font = `900 ${Math.min(w * 0.5, (60 * 262) / g.measureText(texto).width)}px ${FUENTE}`;
      g.fillText(texto, 0, 3);
      g.restore();
    });
  }
}

// ------------------------------------------------------------------ edificios
const AP = 3.6, ZOC = 0.3, HV = 3.2; // alto de planta, zócalo y alto de cristal

/** Mueble de terraza: mesa alta con taburetes, sofá o sombrilla. */
export function mueble(o: Obra, tipo: number, x: number, y: number, z: number, color: Acabado) {
  if (tipo === 0) {
    o.redondo(0.035, 0.035, 1.05, x, y, z, GRAFITO, 6, false); o.redondo(0.34, 0.34, 0.04, x, y + 1.05, z, NOGAL, 12);
    for (const [dx, dz] of [[-0.62, 0.1], [0.6, -0.12]]) { o.redondo(0.025, 0.025, 0.74, x + dx, y, z + dz, GRAFITO, 5, false); o.redondo(0.17, 0.17, 0.06, x + dx, y + 0.74, z + dz, color, 8); }
  } else {
    o.caja(1.7, 0.26, 0.72, x, y + 0.14, z, LONA); o.caja(1.7, 0.42, 0.18, x, y + 0.36, z - 0.29, LONA);
    for (const s of [-1, 1]) { o.caja(0.16, 0.3, 0.72, x + s * 0.78, y + 0.36, z, LONA); o.caja(0.42, 0.34, 0.14, x + s * 0.44, y + 0.42, z - 0.14, color); }
  }
}

function sombrilla(o: Obra, x: number, y: number, z: number, color: Acabado) {
  o.redondo(0.035, 0.035, 2.55, x, y, z, ALUMINIO, 6, false); o.redondo(0.28, 0.28, 0.08, x, y, z, GRAFITO, 10);
  const r = 1.35, e = [color.r, 0, LISO];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, b = a + Math.PI / 2, R = r * Math.SQRT2, A: Punto = [x + Math.sin(a) * R, y + 2.2, z + Math.cos(a) * R], B: Punto = [x + Math.sin(b) * R, y + 2.2, z + Math.cos(b) * R], C: Punto = [x, y + 2.72, z];
    o.solido.cara(o.M, A, B, C, C, color.c, e); o.solido.cara(o.M, B, A, C, C, color.c.clone().multiplyScalar(0.7), e);
    o.solido.cara(o.M, [A[0], y + 2.02, A[2]], [B[0], y + 2.02, B[2]], B, A, LONA.c, e);
  }
}

/** Máquinas de aire, casetón y barandilla de una cubierta. */
function cubierta(o: Obra, ancho: number, fondo: number, y: number) {
  const hx = ancho / 2, hz = fondo / 2;
  o.caja(ancho - 0.4, 0.05, fondo - 0.4, 0, y, 0, acabado("#80858a", 0.9), "t");
  for (const x of [-hx * 0.55, hx * 0.1]) {
    o.caja(2.3, 1.0, 1.5, x, y + 0.12, -hz * 0.4, ALUMINIO); o.caja(2.1, 0.8, 0.04, x, y + 0.22, -hz * 0.4 + 0.77, LAMAS, "f");
    if (o.fino) for (const d of [-0.55, 0.55]) o.redondo(0.42, 0.42, 0.12, x + d, y + 1.12, -hz * 0.4, GRAFITO, 12);
  }
  o.caja(1.8, 1.25, 2.0, hx * 0.62, y, -hz * 0.35, BLANCO);
  if (!o.fino) return;
  // parabólicas de las teles y placas solares
  o.redondo(0.04, 0.04, 1.3, hx * 0.62, y + 1.25, -hz * 0.35, ALUMINIO, 6, false); o.redondo(0.1, 0.5, 0.16, hx * 0.62, y + 2.4, -hz * 0.35, BLANCO_LISO, 12);
  for (let x = -hx + 1.4; x < hx * 0.45; x += 1.75) o.caja(1.6, 0.05, 1.0, x, y + 0.25, hz * 0.35, acabado("#10203c", 0.15, 0.5));
}

function hospitality(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const [ancho, fondo, plantas] = MEDIDAS[e.clave.match(/hospitality_(\w+)/)![1] as keyof typeof MEDIDAS];
  const hx = ancho / 2, hz = fondo / 2, estilo = estiloDe(e.equipoId ?? e.id), tinte = new THREE.Color(e.color), pasos = o.fino ? 1 : 2;
  const EQ = acabado(tinte.clone().multiplyScalar(0.92), 0.36, 0.12, CHAPA), EQL = acabado(tinte, 0.36, 0.12), EQ2 = acabado(e.color2, 0.4, 0.1), oscuro = acabado(tinte.clone().multiplyScalar(0.10).addScalar(0.012), 0.4, 0.3, CHAPA);
  const alto = ZOC + plantas * AP;
  o.caja(ancho, ZOC, fondo, 0, 0, 0, LOSAS); o.caja(3.4, 0.15, 1.0, 0, 0, hz + 0.5, LOSAS);
  for (let p = 0; p < plantas; p++) {
    const y = ZOC + p * AP, retr = p ? 2 : 0, d = fondo - 0.6 - retr, zc = -retr / 2, zf = zc + d / 2, zb = zc - d / 2;
    o.ventana(ancho - 0.9, HV, d, 0, y, zc, tinte, 0, "f");
    // montantes finos, travesaño y zócalo
    const n = Math.round((ancho - 0.6) / 1.8);
    for (let k = 0; k <= n; k++) {
      const x = -(hx - 0.3) + (k * (ancho - 0.6)) / n;
      if (p || Math.abs(x) >= 1.4) o.caja(0.06, HV, 0.14, x, y, zf + 0.05, GRAFITO, "rlf");
    }
    o.caja(ancho - 0.6, 0.06, 0.12, 0, y + 2.6, zf + 0.05, GRAFITO); o.caja(ancho - 0.6, 0.1, 0.12, 0, y, zf + 0.05, GRAFITO);
    // costados: chapa del equipo con una ventana alta; atrás, chapa blanca con una franja de cristal
    for (const s of [-1, 1]) {
      const x = s * (hx - 0.3), cara = s > 0 ? "r" : "l";
      o.caja(0.3, HV, d + 0.1, x, y, zc, p && estilo === "bandas" ? BLANCO : p && estilo === "celosia" ? oscuro : EQ, "rlfa");
      o.ventana(0.02, 1.5, d * 0.42, s * (hx - 0.14), y + 0.95, zc - d * 0.12, tinte, 0, cara, y, HV);
      for (const t of [-1, 1]) { o.caja(0.06, 1.62, 0.06, s * (hx - 0.12), y + 0.89, zc - d * 0.12 + t * d * 0.21, GRAFITO); o.caja(0.06, 0.06, d * 0.42, s * (hx - 0.12), y + (t > 0 ? 2.45 : 0.89), zc - d * 0.12, GRAFITO); }
    }
    o.caja(ancho - 0.6, HV, 0.2, 0, y, zb + 0.05, BLANCO, "a"); o.ventana(ancho * 0.7, 1.1, 0.02, 0, y + 1.3, zb - 0.07, tinte, 0, "a", y, HV);
    // forjado volado: canto fino, techo de madera con focos y línea de luz
    const vuelo = p === 0 ? EQL : BLANCO_LISO;
    o.caja(ancho + 0.3, 0.4, fondo + 0.3, 0, y + HV, 0, vuelo, "rlfa"); o.caja(ancho + 0.3, 0.02, fondo + 0.3, 0, y + HV + 0.38, 0, LOSAS, "t"); o.caja(ancho + 0.3, 0.02, fondo + 0.3, 0, y + HV, 0, NOGAL, "b");
    o.foco(ancho + 0.1, 0.035, 0.03, 0, y + HV + 0.05, hz + 0.165);
    for (let k = 0; k < n; k += pasos) o.foco(0.13, 0.02, 0.13, -(hx - 1.2) + (k * (ancho - 2.4)) / (n - 1), y + HV - 0.012, p ? (zf + hz) / 2 : hz - 0.12);
    if (!p) continue;
    // terraza: tarima, barandilla de cristal con pasamanos, jardineras y muebles
    const zt = (hz + zf) / 2, ft = hz - zf;
    o.caja(ancho - 0.3, 0.1, ft, 0, y, zt, TARIMA, "tf");
    o.baranda(ancho - 0.6, 0.95, 0.03, 0, y + 0.12, hz - 0.08); o.caja(ancho - 0.55, 0.05, 0.08, 0, y + 1.08, hz - 0.08, ALUMINIO);
    for (const s of [-1, 1]) { o.baranda(0.03, 0.95, ft, s * (hx - 0.32), y + 0.12, zt); o.caja(0.08, 0.05, ft, s * (hx - 0.32), y + 1.08, zt, ALUMINIO); }
    for (let k = 0; k <= n; k += 2) o.caja(0.05, 1.0, 0.06, -(hx - 0.35) + (k * (ancho - 0.7)) / n, y + 0.1, hz - 0.08, ALUMINIO);
    for (const s of [-1, 1]) { o.caja(1.5, 0.45, 0.42, s * (hx - 1.3), y + 0.1, hz - 0.42, GRAFITO); o.caja(1.42, 0.45, 0.34, s * (hx - 1.3), y + 0.5, hz - 0.42, VERDE); }
    const m = Math.max(2, Math.floor((ancho - 5) / 3.4));
    for (let k = 0; k < m; k += pasos) mueble(o, (k + p) % 2, -(hx - 3.4) + (k * (ancho - 6.8)) / (m - 1), y + 0.1, zf + 0.95, EQ2);
  }
  // cubierta con peto y banderas
  o.caja(ancho + 0.3, 0.32, 0.14, 0, alto, hz + 0.08, BLANCO_LISO); o.caja(ancho + 0.3, 0.32, 0.14, 0, alto, -hz - 0.08, BLANCO_LISO);
  for (const s of [-1, 1]) o.caja(0.14, 0.32, fondo + 0.3, s * (hx + 0.08), alto, 0, BLANCO_LISO);
  cubierta(o, ancho, fondo, alto);

  o.charcoLuz(ancho, 7, hz + 0.55);

  // el estilo de cada equipo
  const y1 = ZOC + AP, yT = alto - 0.4, zF = hz + 0.02;
  if (estilo === "marco") {
    // un marco grueso y plegado del color del equipo abraza toda la fachada
    const g = 0.62, sal = 0.75;
    for (const s of [-1, 1]) o.caja(g, alto + 0.34 - (plantas > 1 ? 0 : 0.1), sal, s * (hx + g / 2 - 0.12), 0, hz - sal / 2 + 0.42, EQL);
    o.caja(ancho + g * 2 - 0.24, 0.62, sal, 0, alto - 0.28, hz - sal / 2 + 0.42, EQL);
    o.foco(ancho - 0.3, 0.03, 0.05, 0, alto - 0.3, hz + 0.3);
    for (const s of [-1, 1]) o.foco(0.03, alto - 0.6, 0.05, s * (hx - 0.14), 0.3, hz + 0.3);
  } else if (estilo === "lamas") {
    // lamas verticales de aluminio que se abren hacia el centro
    const yL = plantas > 1 ? y1 + 1.35 : y1 - 0.42, hL = plantas > 1 ? yT - yL : 0.95, paso = 0.42 * pasos;
    for (let x = -hx + 0.1; x <= hx - 0.05; x += paso) {
      const c = Math.abs(x) / hx, cuanto = plantas > 1 ? THREE.MathUtils.smoothstep(c, 0.30, 0.95) : 1;
      if (cuanto < 0.03) continue;
      o.caja(0.06, hL * cuanto, 0.26, x, plantas > 1 ? yT - hL * cuanto : yL, zF, c > 0.62 ? EQL : ALUMINIO);
    }
  } else if (estilo === "celosia") {
    // celosía en diagonal, como un chasis, delante de los pisos de arriba
    const y0 = plantas > 1 ? y1 : 0.3, y2 = plantas > 1 ? yT : ZOC + HV, k = Math.max(2, Math.round(ancho / (y2 - y0) / 0.9)), w = (ancho - 0.2) / k;
    for (let j = 0; j < k; j++) {
      const a = -hx + 0.1 + j * w, medio = a + w / 2;
      if (plantas === 1 && Math.abs(medio) < 2.2) continue;
      o.viga([a, y0, zF + 0.06], [medio, y2, zF + 0.06], 0.17, j % 2 ? EQL : BLANCO_LISO); o.viga([medio, y2, zF + 0.06], [a + w, y0, zF + 0.06], 0.17, j % 2 ? EQL : BLANCO_LISO);
    }
    if (plantas === 1) o.caja(ancho + 0.5, 0.5, 0.3, 0, alto - 0.1, hz + 0.1, EQL);
  } else {
    // bandas blancas con jardineras colgadas y testeros curvos
    for (let p = 0; p < plantas; p++) {
      const y = ZOC + p * AP + HV;
      o.caja(ancho + 0.1, 0.62, 0.24, 0, y - 0.05, hz + 0.24, p ? BLANCO_LISO : EQL); o.caja(ancho + 0.1, 0.05, 0.26, 0, y + 0.02, hz + 0.24, EQ2);
      for (const s of [-1, 1]) o.redondo(0.36, 0.36, 0.62, s * (hx + 0.06), y - 0.05, hz, p ? BLANCO_LISO : EQL, 14);
      if (p) for (let x = -hx + 1.6; x < hx - 1; x += 3.1 * pasos) o.caja(1.7, 0.42, 0.26, x, y - AP + 0.62, hz + 0.24, VERDE);
    }
  }

  // entrada: pórtico del segundo color, puertas de cristal con tiradores, marquesina y rótulo de letras sueltas
  const z0 = hz - 0.3;
  for (const s of [-1, 1]) {
    o.caja(0.16, 2.8, 0.75, s * 1.24, ZOC, z0 + 0.32, EQ2); o.caja(1.12, 2.66, 0.06, s * 0.57, ZOC, z0 + 0.05, NEGRO, "f"); o.ventana(0.94, 2.44, 0.02, s * 0.57, ZOC + 0.12, z0 + 0.085, tinte, 0, "f", ZOC, HV);
    o.caja(0.035, 1.1, 0.05, s * 0.13, ZOC + 0.75, z0 + 0.13, ALUMINIO);
  }
  o.caja(2.64, 0.16, 0.75, 0, ZOC + 2.7, z0 + 0.32, EQ2); o.foco(2.2, 0.03, 0.08, 0, ZOC + 2.675, z0 + 0.45);
  const wr = Math.min(ancho * 0.62, 11), hr = (wr * 108) / 1024, yr = ZOC + HV - 0.42, zr = hz + (estilo === "bandas" ? 0.42 : 0.40);
  o.caja(wr * 1.02, hr + 0.16, 0.12, 0, yr - 0.08, zr - 0.02, oscuro); o.cartel(wr * 0.94, hr * 0.94, 0, yr + hr * 0.03, zr + 0.075, atlas.nombre(e.nombre));
  // nombre grande en el costado y pantallas a los lados de la puerta
  for (const s of [-1, 1]) { const w = fondo * 0.62; o.cartel(w, (w * 108) / 1024, s * (hx + (plantas > 1 ? 0.02 : 0.02)), ZOC + HV * 0.80, 0.0, atlas.nombre(e.nombre), 1, s * Math.PI / 2); }
  const xp = ancho > 14 ? hx * 0.62 : hx * 0.66;
  for (const s of [-1, 1]) { o.caja(1.16, 2.62, 0.14, s * xp, ZOC + 0.14, hz - 0.12, NEGRO); o.cartel(1.04, 2.5, s * xp, ZOC + 0.2, hz - 0.04, atlas.pantalla(e.id), 1.25); }
  // setos a los lados de la entrada
  for (const s of [-1, 1]) { o.caja(2.1, 0.42, 0.55, s * 2.75, 0, hz + 0.42, GRAFITO); o.caja(2.0, 0.5, 0.46, s * 2.75, 0.4, hz + 0.42, VERDE); }
  // sombrillas en la azotea de los de una planta no caben: van en la terraza de arriba de los grandes
  if (plantas === 3 && o.fino) for (const s of [-1, 1]) sombrilla(o, s * hx * 0.72, alto + 0.05, hz * 0.45, EQL);
  // trasera de servicio
  o.caja(1.3, 2.3, 0.08, hx * 0.5, ZOC, -hz + 0.2, GRAFITO); for (const x of [-hx * 0.55, -hx * 0.15]) o.caja(1.7, 0.9, 0.1, x, ZOC + 0.15, -hz + 0.2, LAMAS);
}

function salaPrensa(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const rojo = acabado("#b3121f", 0.4, 0.1), tinte = new THREE.Color("#7d8894"), oscuro = acabado("#1b2027", 0.4, 0.3, CHAPA);
  o.caja(14.1, 0.3, 10.1, 0, 0, 0, LOSAS);
  o.caja(14, 5, 8.5, 0, 0, -0.75, BLANCO, "rlat");
  for (const s of [-1, 1]) {
    o.caja(5, 5, 1.5, s * 4.5, 0, 4.25, BLANCO, "rlf"); o.ventana(4.2, 2.5, 0.02, s * 4.5, 0.9, 5.02, tinte, 1, "f", 0.3, 3.4);
    for (let k = 0; k <= 4; k++) o.caja(0.06, 2.6, 0.16, s * 4.5 - 2.1 + k * 1.05, 0.85, 5.08, GRAFITO, "rlf");
    for (const y of [0.85, 3.4]) o.caja(4.26, 0.07, 0.2, s * 4.5, y, 5.09, GRAFITO);
    o.ventana(0.02, 2.0, 8.0, s * 7.02, 1.2, -0.5, tinte, 1, s > 0 ? "r" : "l", 0.3, 3.4);
    for (let k = 0; k <= 8; k++) o.caja(0.16, 2.1, 0.06, s * 7.07, 1.15, -4.5 + k, GRAFITO);
    for (const y of [1.13, 3.2]) o.caja(0.2, 0.07, 8.1, s * 7.08, y, -0.5, GRAFITO);
    // parasoles de lamas sobre las ventanas
    for (let k = 0; k < (o.fino ? 5 : 3); k++) o.caja(3.1, 0.04, 0.16, s * 5.3, 3.62 + k * 0.13, 5.2 + k * 0.02, rojo);
    o.caja(2.0, 0.42, 0.5, s * 3.2, 0, 5.45, GRAFITO); o.caja(1.9, 0.45, 0.42, s * 3.2, 0.4, 5.45, VERDE);
  }
  // porche forrado de madera con la entrada al fondo
  o.caja(4, 1.3, 1.5, 0, 3.7, 4.25, oscuro, "f"); o.caja(7.2, 0.95, 0.12, 0, 3.86, 5.08, oscuro); o.caja(4, 0.04, 1.5, 0, 3.68, 4.25, NOGAL, "b");
  for (const s of [-1, 1]) o.caja(0.04, 3.7, 1.5, s * 1.98, 0, 4.25, NOGAL, "rl");
  o.foco(3.0, 0.02, 0.1, 0, 3.66, 4.25); o.ventana(4, 3.4, 0.04, 0, 0.3, 3.54, tinte, 1, "f", 0.3, 3.4);
  for (const x of [-1.95, -0.62, 0, 0.62, 1.95]) o.caja(0.08, 3.4, 0.1, x, 0.3, 3.58, GRAFITO);
  o.caja(4, 0.08, 0.1, 0, 2.6, 3.58, GRAFITO); for (const s of [-1, 1]) o.caja(0.035, 1.0, 0.05, s * 0.12, 1.0, 3.66, ALUMINIO);
  o.charcoLuz(12, 5, 5.2);
  // cornisa, línea de luz y rótulo
  o.caja(14.5, 0.5, 10.5, 0, 5, 0, GRAFITO); o.foco(14.3, 0.035, 0.03, 0, 5.05, 5.265); o.caja(14.5, 0.12, 0.1, 0, 5.5, 5.2, rojo);
  o.cartel(6.4, 0.68, 0, 4.0, 5.165, atlas.nombre(e.nombre));
  cubierta(o, 14, 10, 5.5);
  if (o.fino) for (const x of [-5, -3.4]) { o.redondo(0.05, 0.05, 1.0, x, 5.5, 2.5, ALUMINIO, 6, false); o.redondo(0.12, 0.62, 0.22, x, 6.4, 2.5, BLANCO_LISO, 14); }
  o.caja(1.2, 2.3, 0.06, 3.5, 0.3, -5.02, GRAFITO); for (const x of [-4, -1.5]) o.caja(1.8, 1.0, 0.06, x, 3.2, -5.02, LAMAS);
}

function direccion(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const tinte = new THREE.Color("#5f7c96"), rojo = acabado("#b3121f", 0.4, 0.1), oscuro = acabado("#20262e", 0.42, 0.3, CHAPA);
  o.caja(10.1, 0.4, 10.1, 0, 0, 0, LOSAS); o.caja(10, 9, 10, 0, 0, 0, BLANCO, "rlfa");
  // cuatro caras: esquina oscura y ventanas por planta con su marco
  const M0 = o.M.clone();
  for (let c = 0; c < 4; c++) {
    o.M.copy(M0).multiply(new THREE.Matrix4().makeRotationY((c * Math.PI) / 2));
    o.caja(1.5, 9, 0.16, -4.32, 0, 5.02, oscuro); o.caja(0.16, 9, 0.2, -3.5, 0, 5.04, rojo);
    for (const y of [0.9, 5.2]) for (const x of c === 0 && y < 1 ? [2.9] : [-1.6, 0.65, 2.9]) {
      o.ventana(1.9, 2.7, 0.02, x, y, 5.02, tinte, 2, "f", y - 0.7, 3.8);
      for (const s of [-1, 1]) { o.caja(0.07, 2.8, 0.18, x + s * 0.95, y - 0.05, 5.06, GRAFITO); o.caja(1.97, 0.07, 0.18, x, y + (s > 0 ? 2.72 : -0.06), 5.06, GRAFITO); }
      o.caja(0.05, 2.7, 0.1, x, y, 5.05, GRAFITO);
    }
    o.caja(10.06, 0.16, 0.1, 0, 4.42, 5.02, GRAFITO);
    // cabina inclinada: cristal con la sala de control detrás, montantes y visera
    const a = 5.2, b = 5.5, y0 = 9.3, y1 = 12.9;
    o.cristal.cara(o.M, [-a, y0, a], [a, y0, a], [b, y1, b], [-b, y1, b], tinte, [y0, 3.6, 2, 3 + c]);
    for (const t of [-1, -0.5, 0, 0.5, 1]) o.viga([t * a, y0, a + 0.02], [t * b, y1, b + 0.02], 0.1, GRAFITO);
    o.foco(11.3, 0.035, 0.03, 0, 9.03, 5.715);
    // pasarela de mantenimiento con barandilla
    o.caja(12.4, 0.06, 0.62, 0, 8.98, 5.9, LAMAS);
    for (const y of [9.5, 9.95]) o.caja(12.4, 0.035, 0.035, 0, y, 6.18, ALUMINIO);
    for (let x = -6.18; x < 6.2; x += o.fino ? 1.545 : 3.09) o.caja(0.04, 1.0, 0.04, x, 9, 6.18, ALUMINIO);
  }
  o.M.copy(M0);
  // entrada con marquesina y rótulo
  o.caja(2.7, 3.1, 0.1, -0.9, 0.4, 5.03, GRAFITO); o.ventana(2.5, 2.9, 0.02, -0.9, 0.4, 5.1, tinte, 2, "f", 0.4, 3.4); o.caja(0.08, 2.9, 0.08, -0.9, 0.4, 5.12, GRAFITO);
  o.caja(3.4, 0.14, 1.0, -0.9, 3.5, 5.5, GRAFITO); o.foco(2.8, 0.02, 0.1, -0.9, 3.485, 5.6);
  o.caja(6.7, 0.9, 0.14, 0.95, 8.0, 5.08, oscuro); o.cartel(6.2, 0.66, 0.95, 8.12, 5.175, atlas.nombre(e.nombre));
  o.caja(11.2, 0.3, 11.2, 0, 9, 0, GRAFITO, "rlfab"); o.caja(11.8, 0.6, 11.8, 0, 13, 0, BLANCO_LISO); o.caja(11.82, 0.12, 11.82, 0, 13.3, 0, rojo, "rlfa");
  // antenas, radar meteorológico y baliza
  o.redondo(0.09, 0.05, 3.2, -3.2, 13.6, -2.5, ALUMINIO, 8); for (const y of [14.6, 15.3, 16]) o.caja(1.1, 0.04, 0.04, -3.2, y, -2.5, ALUMINIO);
  o.redondo(0.5, 0.5, 0.35, 2.4, 13.6, -1.5, BLANCO_LISO, 14); o.redondo(0.85, 0.62, 0.6, 2.4, 13.95, -1.5, BLANCO_LISO, 14, false); o.redondo(0.62, 0.12, 0.35, 2.4, 14.55, -1.5, BLANCO_LISO, 14);
  o.caja(2.2, 0.9, 1.4, -1, 13.6, 2.4, ALUMINIO); o.foco(0.12, 0.16, 0.12, -3.2, 16.8, -2.5);
}

// ------------------------------------------------------------------ materiales
function materialObra(uNoche: { value: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.name = "OBRA";
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aExt; flat varying vec3 vExt; varying vec3 vMundo, vCara;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvExt = aExt; vMundo = position; vCara = normal;");
    sh.uniforms.uNoche = uNoche;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uNoche; flat varying vec3 vExt; varying vec3 vMundo, vCara;
      float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float suaveR(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
      // raya fina que se desvanece de lejos en vez de parpadear
      float junta(float x, float paso, float g) { float d = abs(fract(x / paso + 0.5) - 0.5) * paso, w = fwidth(x) + 0.0005; return (1.0 - smoothstep(g, g + w, d)) * clamp(g * 3.0 / w, 0.0, 1.0); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 an = abs(vCara); vec2 q = an.y > 0.7 ? vMundo.xz : an.x > an.z ? vMundo.zy : vMundo.xy; float tipo = vExt.z, rugoso = 0.0, dentro = step(1.5, vExt.x);
        if (tipo > 7.5) { float fp = floor(q.y / 0.13); vec2 tp = vec2(floor(q.x / 1.15 + azar(vec2(fp, 3.0))), fp); float lp = min(fract(q.y / 0.13), 1.0 - fract(q.y / 0.13)) * 0.13; float cercaP = clamp(1.0 - fwidth(q.y) * 28.0, 0.0, 1.0); diffuseColor.rgb *= (0.86 + 0.26 * azar(tp)) * (0.94 + 0.12 * suaveR(vec2(q.x * 3.0, q.y * 60.0)) * cercaP) * (1.0 - 0.42 * cercaP * (1.0 - step(0.003, lp))); }
        else if (tipo > 6.5) { vec2 lo = q / 0.5; diffuseColor.rgb *= (0.93 + 0.12 * azar(floor(lo))) * (0.90 + 0.18 * suaveR(q * 70.0) * clamp(1.0 - fwidth(q.x) * 40.0, 0.0, 1.0)); }
        else if (tipo > 5.5) { diffuseColor.rgb *= (0.86 + 0.2 * suaveR(q * 0.35)) * (0.9 + 0.2 * suaveR(q * 38.0) * clamp(1.0 - fwidth(q.x) * 30.0, 0.0, 1.0)) * (1.0 - 0.22 * exp(-pow((abs(q.y + 67.2) - 1.1) * 1.1, 2.0))); }
        else if (tipo > 4.5) { float l = fract(q.y / 0.11), v = clamp(fwidth(q.y) * 12.0, 0.0, 1.0); diffuseColor.rgb *= mix(mix(0.22, 1.1, smoothstep(0.25, 0.9, l)), 0.66, v); }
        else if (tipo > 3.5) { float n = suaveR(q * 26.0) * 0.6 + suaveR(q * 61.0) * 0.4; diffuseColor.rgb *= mix(0.28, 1.5, n) * mix(vec3(0.9, 1.0, 0.8), vec3(1.15, 1.05, 0.7), suaveR(q * 5.0)); }
        else if (tipo > 2.5) { diffuseColor.rgb *= (0.92 + 0.12 * azar(floor(q / 0.6 + 0.5))) * (0.94 + 0.1 * suaveR(q * 9.0)) * (1.0 - 0.45 * max(junta(q.x, 0.6, 0.004), junta(q.y, 0.6, 0.004))); }
        else if (tipo > 1.5) { float f = floor(q.y / 0.115 + 0.5); diffuseColor.rgb *= (0.78 + 0.34 * azar(vec2(f, floor(q.x / 2.3 + azar(vec2(f, 3.0)))))) * (0.9 + 0.2 * suaveR(vec2(q.x * 3.0, q.y * 90.0))) * (1.0 - 0.72 * junta(q.y + 0.0575, 0.115, 0.007)); }
        else if (tipo > 0.5) { vec2 pan = vec2(1.2, 0.8); float t = azar(floor(q / pan + 0.5)); diffuseColor.rgb *= (0.955 + 0.07 * t) * (1.0 - 0.6 * max(junta(q.x + 0.6, 1.2, 0.007), junta(q.y + 0.4, 0.8, 0.007))); rugoso = 0.09 * (t - 0.5); }
        // suciedad junto al suelo y chorretones muy leves
        if (an.y < 0.7) diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.55, vMundo.y + 0.12 * suaveR(q * vec2(4.0, 1.0)))) * (0.96 + 0.05 * suaveR(q * vec2(6.0, 0.5)));`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vExt.x - 2.0 * dentro + rugoso, 0.05, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vExt.y;")
      // de noche, los focos de los vuelos y las propias salas bañan la fachada
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.80, 0.56) * uNoche * (1.0 - dentro) * (vCara.y < -0.5 ? 0.42 : vCara.y > 0.5 ? 0.12 : 0.24); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.98, 0.94) * dentro * (vCara.y > 0.5 ? 0.34 : vCara.y < -0.5 ? 0.12 : 0.20 + 0.12 * smoothstep(0.0, 4.0, vMundo.y));");
  };
  mat.customProgramCacheKey = () => "obra_v3";
  return mat;
}

/** Cristal opaco con una sala detrás: suelo, techo con luces, pared del fondo, gente y muebles en dos planos. */
function materialCristal(fino: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0, envMapIntensity: 2.6 });
  mat.name = "CRISTAL"; // de noche, aplicarMaterialesNoche le sube `emissive`: aquí es cuánto se encienden las salas
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aExt; flat varying vec4 vExt; flat varying vec3 vCam; varying vec3 vMundo, vCara;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vExt = aExt; vMundo = position; vCara = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      flat varying vec4 vExt; flat varying vec3 vCam; varying vec3 vMundo, vCara;
      float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bloque(vec2 p, vec2 c, vec2 m, float r) { vec2 d = abs(p - c) - m + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
      // gente y muebles recortados en un plano: color y opacidad
      vec4 figuras(vec2 p, float semilla, float tipo, vec3 equipo, float w) {
        vec4 c = vec4(0.0); float i = floor(p.x / 1.5), x = fract(p.x / 1.5) * 1.5 - 0.75, a = azar(vec2(i, semilla)), b = azar(vec2(i + 7.0, semilla * 1.7));
        #define PON(d, col) { float k = 1.0 - smoothstep(-w, w, d); c = vec4(mix(c.rgb, col, k), max(c.a, k)); }
        if (tipo > 0.5) {
          PON(bloque(vec2(x, p.y), vec2(0.0, 0.72), vec2(0.75, 0.03), 0.01), vec3(0.42, 0.40, 0.38));
          PON(bloque(vec2(abs(x), p.y), vec2(0.36, 1.02), vec2(0.27, 0.17), 0.015), mix(vec3(0.10, 0.32, 0.62), vec3(0.75, 0.80, 0.85), step(0.5, azar(vec2(i * 2.0 + step(0.0, x), semilla)))) * 1.5);
        } else if (a > 0.45) {
          PON(bloque(vec2(x, p.y), vec2(0.0, 0.74), vec2(0.42, 0.025), 0.01), vec3(0.55, 0.42, 0.30));
          PON(bloque(vec2(x, p.y), vec2(0.0, 0.36), vec2(0.03, 0.36), 0.01), vec3(0.08));
          PON(bloque(vec2(abs(x), p.y), vec2(0.60, 0.62), vec2(0.03, 0.36), 0.02), vec3(0.12));
        }
        if (b > 0.42) {
          float h = (tipo > 0.5 ? 1.28 : 1.72) + 0.12 * (a - 0.5), px = x - 0.3 * (a - 0.5) - (tipo > 0.5 ? 0.0 : 0.32); vec2 s = vec2(px, p.y - h);
          vec3 ropa = b > 0.72 ? equipo * 0.8 : b > 0.56 ? vec3(0.62) : vec3(0.07, 0.08, 0.11), piel = mix(vec3(0.55, 0.36, 0.26), vec3(0.24, 0.14, 0.10), step(0.75, a));
          PON(bloque(vec2(abs(s.x), s.y), vec2(0.085, -1.32), vec2(0.07, 0.42), 0.04), vec3(0.06, 0.07, 0.09));
          PON(bloque(s, vec2(0.0, -0.58), vec2(0.21, 0.34), 0.13), ropa);
          PON(length((s - vec2(0.0, -0.10)) * vec2(1.25, 1.0)) - 0.125, piel);
          PON(max(length((s - vec2(0.0, -0.075)) * vec2(1.2, 1.0)) - 0.135, -s.y - 0.09), vec3(0.09, 0.06, 0.045));
        }
        return c;
      }`)
      .replace("#include <color_fragment>", "vec3 equipo = vColor.rgb; diffuseColor.rgb = vec3(0.012, 0.016, 0.018);")
      .replace("#include <emissivemap_fragment>", `
        float noche = clamp(emissive.r * 1.9, 0.0, 1.0); totalEmissiveRadiance = vec3(0.0);
        {
          vec3 V = normalize(vMundo - vCam), an = abs(vCara); bool porX = an.x > an.z;
          float dv = max(0.06, -(porX ? V.x * sign(vCara.x) : V.z * sign(vCara.z))), du = porX ? V.z : V.x, u = porX ? vMundo.z : vMundo.x;
          float y = vMundo.y - vExt.x, H = vExt.y, tipo = vExt.z, D = tipo > 1.5 ? 4.2 : 5.5, W = 6.4, sala = floor(u / W);
          vec2 inc = vec2(du, V.y) / dv; // lo que se desplaza la vista por metro de fondo
          float s0 = azar(vec2(sala, floor(vExt.w))), fu = u - sala * W;
          float tY = V.y > 0.0 ? (H - y) / max(inc.y, 1e-4) : -y / min(inc.y, -1e-4), tU = du > 0.0 ? (W - fu) / max(inc.x, 1e-4) : -fu / min(inc.x, -1e-4), t = min(D, tY);
          bool tabique = s0 > 0.55 && tU < t; if (tabique) t = tU;
          vec2 p = vec2(u, y) + inc * t; vec3 c; float w = fwidth(p.x) + fwidth(p.y) + 0.004;
          float caida = 1.0 / (1.0 + t * 0.16);
          vec3 pared = mix(vec3(0.50, 0.48, 0.45), vec3(0.24, 0.25, 0.28), step(0.4, s0));
          if (t == tY && V.y > 0.0) { // techo con carriles de luz
            float carril = (1.0 - smoothstep(0.05, 0.05 + w, abs(fract(t / 1.4) - 0.5) * 1.4)) * step(0.12, fract(p.x / 1.6));
            c = vec3(0.42, 0.40, 0.37) * 0.7 + vec3(1.0, 0.90, 0.74) * carril * mix(1.5, 2.6, noche);
          } else if (t == tY) { // suelo de madera o moqueta, con el reflejo de las luces
            c = tipo > 0.5 ? vec3(0.10, 0.12, 0.15) : vec3(0.34, 0.24, 0.16) * (0.85 + 0.25 * azar(vec2(floor(t * 6.0), sala)));
            c += vec3(1.0, 0.9, 0.74) * 0.12 * (1.0 - smoothstep(0.1, 0.5, abs(fract(t / 1.4) - 0.5) * 1.4));
          } else if (tabique) c = mix(pared, equipo * 0.6 + 0.04, step(0.5, s0 * 7.0 - floor(s0 * 7.0)) * step(p.y, 1.1));
          else if (tipo > 1.5) { // control: muro de monitores
            vec2 m = vec2(p.x / 1.05, (p.y - 0.9) / 0.66), id = floor(m), f = abs(fract(m) - 0.5); float a = azar(id + 3.0);
            float marco = (1.0 - smoothstep(0.44, 0.44 + w, f.x)) * (1.0 - smoothstep(0.43, 0.43 + w, f.y)) * step(0.0, id.y) * step(id.y, 2.0);
            c = mix(vec3(0.05, 0.06, 0.08), mix(vec3(0.10, 0.30, 0.55), a > 0.5 ? vec3(0.30, 0.46, 0.34) : vec3(0.50, 0.48, 0.44), step(0.3, a)) * (0.7 + 0.8 * step(0.6, fract(m.y * 5.0 + a) * fract(m.x * 2.0 + a * 3.0) * 2.0)) * 1.7, marco);
          } else { // pared del fondo: panel del equipo, barra con botellas o pantalla
            c = pared * (0.75 + 0.35 * smoothstep(0.0, H, p.y)); float k = fract(s0 * 9.0), x = mod(p.x, W);
            float panel = 1.0 - smoothstep(0.0, w, bloque(vec2(x, p.y), vec2(W * 0.5, 1.65), vec2(1.9, 0.95), 0.02));
            vec3 dentro = k > 0.6 ? equipo * 1.1 * (0.6 + 0.5 * step(0.5, fract((x + p.y) * 0.8))) : k > 0.3 || tipo > 0.5 ? mix(vec3(0.05, 0.16, 0.30), equipo, step(0.55, fract(p.y * 1.4 + x * 0.3))) * 1.5 : mix(vec3(0.14, 0.09, 0.06), vec3(1.0, 0.72, 0.42) * 0.9, step(0.72, fract(p.y / 0.42)) * 0.35 + step(0.6, azar(vec2(floor(x * 9.0), floor(p.y / 0.42)))) * step(fract(p.y / 0.42), 0.62) * 0.5);
            c = mix(c, dentro, panel);
            c = mix(c, vec3(0.20, 0.13, 0.08), step(p.y, 1.08) * step(abs(x - W * 0.5), 2.2) * step(k, 0.3));
          }
          c *= caida * (0.75 + 0.5 * s0);
          // dos planos de gente y muebles, del fondo hacia fuera
          for (int j = ${fino ? 1 : 0}; j >= 0; j--) {
            float tp = j == 1 ? 3.3 : 1.25; if (tp >= t) continue;
            vec2 r = vec2(u, y) + inc * tp; vec4 f = figuras(r + vec2(j == 1 ? 0.7 : 0.0, 0.0), vExt.w + float(j) * 5.0, tipo, equipo, fwidth(r.x) * 0.8 + 0.003);
            c = mix(c, f.rgb / (1.0 + tp * 0.12), f.a);
          }
          // estores a media altura en alguna sala
          float estor = step(0.80, azar(vec2(floor(u / 1.8), vExt.w))) * smoothstep(-w, w, y - H * 0.62); c = mix(c, vec3(0.62, 0.60, 0.56) * 0.6, estor * step(tipo, 0.5));
          float fres = pow(1.0 - clamp(dv, 0.0, 1.0), 3.0);
          totalEmissiveRadiance = c * mix(vec3(0.86, 0.95, 0.93) * 0.42, vec3(1.0, 0.84, 0.64) * 0.85, noche) * (1.0 - 0.75 * fres);
        }`);
  };
  mat.customProgramCacheKey = () => `cristal_salas_v2_${fino}`;
  return mat;
}

/** Quiosco de café: caseta de madera con toldo a rayas, cafetera, tazas, pizarra y taburetes. */
function quiosco(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const vivo = acabado(e.color2, 0.55), crema = acabado("#e9e2d2", 0.7), pizarra = acabado("#1c211f", 0.9), acero = acabado("#b9bec2", 0.25, 0.85);
  o.caja(3, 0.1, 3, 0, 0, 0, GRAFITO);
  o.caja(3, 2.5, 0.12, 0, 0.1, -1.44, NOGAL); for (const s of [-1, 1]) o.caja(0.12, 2.5, 3, s * 1.44, 0.1, 0, NOGAL);
  o.caja(3, 1.0, 0.12, 0, 0.1, 1.44, NOGAL); o.caja(3, 0.1, 0.14, 0, 0.1, 1.45, vivo); o.caja(3.24, 0.06, 0.62, 0, 1.08, 1.42, acabado("#d9d4c8", 0.3));
  for (const s of [-1, 1]) o.caja(0.12, 1.45, 0.12, s * 1.44, 1.12, 1.44, GRAFITO);
  // por dentro: pared clara, estantes con botes, cafetera con sus mandos y molinillo
  o.caja(2.7, 2.4, 0.02, 0, 0.1, -1.36, crema, "f"); o.caja(2.6, 0.92, 0.5, 0, 0.1, -1.1, GRAFITO); o.caja(2.66, 0.04, 0.54, 0, 1.02, -1.1, acero);
  for (const y of [1.62, 1.98]) { o.caja(2.3, 0.03, 0.2, 0, y, -1.24, NOGAL); for (let k = 0; k < 9; k++) o.caja(0.12, 0.15 + 0.05 * ((k * 7) % 3), 0.12, -1.04 + k * 0.26, y + 0.03, -1.24, [vivo, crema, GRAFITO, acabado("#8c3b26", 0.6)][(k + (y > 1.8 ? 1 : 0)) % 4]); }
  o.caja(0.78, 0.44, 0.4, 0.62, 1.14, 1.02, acero); o.caja(0.8, 0.05, 0.42, 0.62, 1.58, 1.02, GRAFITO); o.caja(0.74, 0.03, 0.18, 0.62, 1.2, 0.76, GRAFITO);
  for (const x of [0.44, 0.8]) o.redondo(0.04, 0.04, 0.12, x, 1.36, 0.8, GRAFITO, 8);
  o.redondo(0.07, 0.05, 0.3, 1.18, 1.14, 1.05, GRAFITO, 10); o.redondo(0.06, 0.1, 0.16, 1.18, 1.44, 1.05, vivo, 10);
  for (let k = 0; k < 4; k++) o.redondo(0.035, 0.045, 0.1 + 0.07 * (k % 3), 0.38 + k * 0.13, 1.63, 1.02, BLANCO_LISO, 8);
  o.caja(0.62, 0.26, 0.4, -0.75, 1.14, 1.3, acabado("#cfd9dc", 0.15)); for (let k = 0; k < 3; k++) o.redondo(0.07, 0.06, 0.06, -0.93 + k * 0.18, 1.4, 1.3, acabado("#b9803f", 0.8), 8);
  // techo con canto, foco y toldo a rayas
  o.caja(3.4, 0.16, 3.4, 0, 2.6, 0, GRAFITO); o.foco(2.6, 0.02, 0.08, 0, 2.57, 0.9);
  for (let k = 0; k < 10; k++) {
    const a = -1.7 + k * 0.34, b = a + 0.34, c = k % 2 ? vivo : crema, x = [c.r, 0, LISO];
    o.solido.cara(o.M, [a, 2.28, 2.35], [b, 2.28, 2.35], [b, 2.66, 1.62], [a, 2.66, 1.62], c.c, x); o.solido.cara(o.M, [b, 2.27, 2.35], [a, 2.27, 2.35], [a, 2.65, 1.62], [b, 2.65, 1.62], c.c, x); o.solido.cara(o.M, [a, 2.1, 2.35], [b, 2.1, 2.35], [b, 2.28, 2.35], [a, 2.28, 2.35], c.c, x);
  }
  o.caja(1.9, 0.52, 0.08, 0, 2.76, 1.6, pizarra); o.cartel(1.8, 0.45, 0, 2.8, 1.645, atlas.chico("CAFÉ"));
  // pizarra de precios en la jamba y taburetes
  for (const s of [-1, 1]) { o.caja(0.03, 1.1, 1.7, s * 1.515, 1.05, 0.1, pizarra); o.cartel(1.3, 0.325, s * 1.535, 1.62, 0.1, atlas.chico("ESPRESSO"), 0.8, (s * Math.PI) / 2); o.cartel(1.3, 0.325, s * 1.535, 1.24, 0.1, atlas.chico("CAPPUCCINO"), 0.8, (s * Math.PI) / 2); }
  for (const x of [-0.95, 0, 0.95]) { o.redondo(0.17, 0.17, 0.02, x, 0, 1.98, GRAFITO, 10); o.redondo(0.025, 0.025, 0.72, x, 0, 1.98, acero, 6, false); o.redondo(0.17, 0.17, 0.07, x, 0.72, 1.98, vivo, 12); }
  o.charcoLuz(3, 3.2, 1.5);
}

/** Carrito eléctrico aparcado, a lo largo de x. */
function carrito(o: Obra, e: EdificioMundo) {
  const chapa = acabado(e.color, 0.28, 0.1), asiento = acabado("#c9b79c", 0.75), goma = acabado("#15171a", 0.9);
  o.caja(2.1, 0.12, 1.1, 0, 0.26, 0, GRAFITO);
  // morro redondeado en tres tramos, zócalo, asientos y zaga con bolsas
  o.caja(0.5, 0.3, 1.14, 0.82, 0.36, 0, chapa); o.caja(0.4, 0.16, 1.08, 0.76, 0.66, 0, chapa); o.tumbado(0.15, 1.14, 1.05, 0.5, 0, chapa, 12); o.caja(0.1, 0.34, 1.0, 0.58, 0.66, 0, GRAFITO);
  o.caja(0.95, 0.05, 1.06, 0.16, 0.38, 0, acabado("#3a3e43", 0.95));
  o.caja(0.5, 0.34, 1.14, -0.42, 0.38, 0, chapa); o.caja(0.5, 0.13, 1.06, -0.40, 0.72, 0, asiento);
  for (const s of [-1, 1]) { o.caja(0.12, 0.44, 0.5, -0.68, 0.88, s * 0.27, asiento); o.caja(0.42, 0.04, 0.05, -0.42, 1.0, s * 0.55, GRAFITO); }
  o.caja(0.55, 0.26, 1.14, -0.92, 0.38, 0, chapa); o.caja(0.5, 0.05, 1.04, -0.92, 0.66, 0, GRAFITO); o.caja(0.34, 0.3, 0.46, -0.92, 0.71, 0.22, acabado("#30465f", 0.7)); o.caja(0.3, 0.22, 0.38, -0.92, 0.71, -0.26, acabado("#a5772f", 0.8));
  // techo curvado, montantes, parabrisas, volante, faros y ruedas con tapacubos
  for (const s of [-1, 1]) { o.viga([0.60, 0.95, s * 0.52], [0.42, 1.76, s * 0.52], 0.045, GRAFITO); o.viga([-0.74, 0.9, s * 0.52], [-0.80, 1.76, s * 0.52], 0.045, GRAFITO); }
  o.caja(1.6, 0.05, 1.22, -0.18, 1.76, 0, BLANCO_LISO); o.caja(1.3, 0.05, 1.0, -0.18, 1.81, 0, BLANCO_LISO); o.caja(1.62, 0.05, 1.24, -0.18, 1.72, 0, chapa, "rlfa");
  o.vidrio.cara(o.M, [0.61, 0.98, 0.5], [0.61, 0.98, -0.5], [0.44, 1.72, -0.5], [0.44, 1.72, 0.5], new THREE.Color("#9fb9c4"), []);
  o.viga([0.52, 0.85, 0.27], [0.32, 1.05, 0.27], 0.035, GRAFITO); o.caja(0.04, 0.26, 0.28, 0.30, 0.95, 0.27, GRAFITO);
  for (const s of [-1, 1]) {
    o.foco(0.03, 0.08, 0.2, 1.19, 0.5, s * 0.38);
    for (const x of [0.72, -0.76]) { o.tumbado(0.23, 0.17, x, 0.23, s * 0.52, goma, 14); o.tumbado(0.12, 0.185, x, 0.23, s * 0.52, ALUMINIO, 8); }
  }
}

/** Poste de señales: qué hay hacia cada lado, por las dos caras. */
function poste(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const rojo = acabado("#c8141f", 0.35, 0.1), cuerpo = acabado("#1b2027", 0.38, 0.4);
  o.caja(1.05, 0.1, 0.42, 0, 0, 0, LOSAS); o.caja(0.86, 2.7, 0.16, 0, 0.1, 0, cuerpo); o.caja(0.08, 2.86, 0.22, -0.45, 0.1, 0, rojo); o.caja(0.94, 0.05, 0.22, 0.04, 2.8, 0, ALUMINIO);
  for (const cara of [1, -1]) {
    // de frente al norte (cara +z) el oeste queda a la izquierda; de frente al sur, a la derecha
    const lado = (xDestino: number) => (xDestino > e.x) === (cara > 0), z = cara * 0.086, giro = cara > 0 ? 0 : Math.PI;
    o.cartel(0.74, 0.185, 0.03, 2.5, z, atlas.chico("PADDOCK"), 1.2, giro); o.foco(0.72, 0.018, 0.012, 0.03, 2.42, z);
    const filas = [cara > 0 ? "↑  BOXES" : "↑  HOSPITALITIES", lado(23.5) ? "PRENSA  →" : "←  PRENSA", lado(-34) ? "DIRECCIÓN  →" : "←  DIRECCIÓN", cara > 0 ? "↓  HOSPITALITIES" : "↓  BOXES"] as const;
    filas.forEach((t, k) => { o.caja(0.74, 0.012, 0.008, 0.03, 1.84 - k * 0.3, z, GRAFITO); o.cartel(0.74, 0.185, 0.03, 2.0 - k * 0.3 - 0.06, z, atlas.chico(t), 0.95, giro); });
  }
}

/** Trasera de un garaje, la que da al paddock: 10 m de ancho y 6 de alto, con el origen en el centro de la pared. */
function garaje(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const estilo = estiloDe(e.equipoId ?? e.id), tinte = new THREE.Color(e.color), claro = estilo === "marco" || estilo === "bandas", paso = o.fino ? 1 : 2;
  const EQ = acabado(tinte.clone().multiplyScalar(0.9), 0.36, 0.12, CHAPA), EQL = acabado(tinte, 0.34, 0.12), EQ2 = acabado(e.color2, 0.4, 0.1), oscuro = acabado(tinte.clone().multiplyScalar(0.10).addScalar(0.014), 0.4, 0.3, CHAPA);
  // planta baja: chapa, puerta doble de cristal con pórtico y marquesina de madera
  o.caja(9.9, 3.0, 0.06, 0, 0, 0.03, claro ? EQ : oscuro, "f"); o.caja(9.9, 0.32, 0.14, 0, 0, 0.07, LOSAS);
  o.caja(2.5, 2.72, 0.12, 0, 0, 0.09, NEGRO); o.ventana(2.2, 2.5, 0.02, 0, 0.08, 0.16, tinte, 1, "f", 0, 3.2);
  for (const x of [-1.12, 0, 1.12]) o.caja(0.07, 2.6, 0.07, x, 0.05, 0.18, GRAFITO, "rlf"); for (const s of [-1, 1]) { o.caja(0.035, 1.0, 0.05, s * 0.12, 0.75, 0.23, ALUMINIO); o.caja(0.14, 2.82, 0.5, s * 1.32, 0, 0.25, EQ2); }
  o.caja(6.0, 0.14, 1.4, 0, 2.82, 0.72, GRAFITO, "rlft"); o.caja(6.0, 0.02, 1.4, 0, 2.8, 0.72, NOGAL, "b"); o.caja(6.04, 0.07, 0.04, 0, 2.87, 1.43, EQL); o.foco(5.6, 0.025, 0.05, 0, 2.785, 1.2);
  for (const x of [-2.4, 0, 2.4]) o.foco(0.12, 0.02, 0.12, x, 2.785, 0.6);
  // a un lado, la persiana del almacén; al otro, la ventana del taller con su banco
  o.caja(2.3, 2.5, 0.1, -3.35, 0, 0.08, GRAFITO); o.caja(2.05, 2.32, 0.04, -3.35, 0.02, 0.14, LAMAS, "f"); o.caja(2.05, 0.1, 0.06, -3.35, 0.02, 0.15, acabado("#d8b21c", 0.6));
  o.caja(2.5, 1.7, 0.1, 3.35, 0.72, 0.08, GRAFITO); o.ventana(2.3, 1.5, 0.02, 3.35, 0.82, 0.14, tinte, 1, "f", 0, 3.2); for (const x of [2.75, 3.95]) o.caja(0.05, 1.5, 0.06, x, 0.82, 0.15, GRAFITO);
  for (const s of [-1, 1]) { o.caja(0.14, 0.3, 0.12, s * 1.85, 2.15, 0.12, GRAFITO); o.foco(0.1, 0.03, 0.08, s * 1.85, 2.12, 0.13); }
  if (o.fino) { // extintor, lector de la puerta y bolardos
    o.caja(0.2, 0.34, 0.08, 1.72, 1.1, 0.1, NEGRO); o.foco(0.1, 0.02, 0.01, 1.72, 1.36, 0.145); o.redondo(0.07, 0.07, 0.46, -1.75, 0.7, 0.16, acabado("#c21a1f", 0.35), 6);
    for (const x of [-4.62, -2.1]) o.redondo(0.07, 0.07, 0.85, x, 0, 0.55, acabado("#d8b21c", 0.6), 8);
  }
  // oficinas de los ingenieros: ventana corrida con los monitores dentro
  o.ventana(9.5, 1.5, 0.02, 0, 3.08, 0.05, tinte, 2, "f", 2.3, 3.0);
  for (let k = 0; k <= 8; k++) o.caja(0.06, 1.5, 0.14, -4.75 + k * 1.1875, 3.08, 0.08, GRAFITO, "rlf");
  for (const y of [3.0, 4.56]) o.caja(9.9, 0.09, 0.24, 0, y, 0.12, estilo === "bandas" ? EQL : ALUMINIO);
  if (estilo === "lamas") for (let x = -4.8; x <= 4.81; x += 0.4 * paso) { const c = Math.abs(x) / 4.8; if (c > 0.45) o.caja(0.05, 1.5 * Math.min(1, (c - 0.35) * 1.7), 0.2, x, 4.56 - 1.5 * Math.min(1, (c - 0.35) * 1.7), 0.26, c > 0.7 ? EQL : ALUMINIO); }
  if (estilo === "celosia") for (let k = 0; k < 4; k++) { const a = -4.8 + k * 2.4; o.viga([a, 3.05, 0.24], [a + 1.2, 4.55, 0.24], 0.1, k % 2 ? EQL : BLANCO_LISO); o.viga([a + 1.2, 4.55, 0.24], [a + 2.4, 3.05, 0.24], 0.1, k % 2 ? EQL : BLANCO_LISO); }
  // friso con el nombre y línea de luz, pilastras y coronación
  o.caja(9.9, 1.36, 0.08, 0, 4.64, 0.05, oscuro, "f"); o.nombreGrande(8.6, 1.05, 0, 4.78, 0.14, e.nombre, atlas); o.foco(9.7, 0.03, 0.03, 0, 4.67, 0.24);
  const P = estilo === "marco" ? EQL : GRAFITO, g = estilo === "marco" ? 0.42 : 0.2;
  for (const s of [-1, 1]) o.caja(g, 6.05, estilo === "marco" ? 0.5 : 0.26, s * (4.99 - g / 2), 0, estilo === "marco" ? 0.24 : 0.12, P); o.caja(10, 0.2, estilo === "marco" ? 0.56 : 0.36, 0, 5.96, estilo === "marco" ? 0.22 : 0.12, P);
  // cubierta: climatizadoras, barandilla y antenas
  for (const x of [-2.7, 2.7]) { o.caja(2.4, 1.0, 1.9, x, 6.02, -3, ALUMINIO); o.caja(2.2, 0.8, 0.04, x, 6.12, -2.03, LAMAS, "f"); if (o.fino) for (const d of [-0.55, 0.55]) o.redondo(0.42, 0.42, 0.1, x + d, 7.02, -3, GRAFITO, 6); }
  for (const y of [6.55, 7.0]) o.caja(9.8, 0.04, 0.04, 0, y, -0.4, ALUMINIO); for (let k = 0; k <= 5; k++) o.caja(0.045, 1.0, 0.045, -4.85 + k * 1.94, 6.03, -0.4, ALUMINIO);
  o.redondo(0.035, 0.02, 1.9, 0.4, 6.02, -2.4, ALUMINIO, 6, false); o.redondo(0.08, 0.42, 0.14, -0.6, 6.7, -2.6, BLANCO_LISO, 8); o.redondo(0.03, 0.03, 0.7, -0.6, 6.02, -2.6, ALUMINIO, 6, false);
  // costados que dan a los pasillos: zócalo oscuro, chapa clara y una línea de luz
  for (const l of [-1, 1]) { const c = l > 0 ? "r" : "l"; o.caja(0.02, 3.3, 19.6, l * 4.98, 0, -10, oscuro, c); o.caja(0.02, 2.7, 19.6, l * 4.98, 3.3, -10, BLANCO, c); o.caja(0.06, 0.1, 19.2, l * 4.99, 3.24, -9.9, EQL); o.foco(0.03, 0.03, 19.2, l * 5.02, 3.2, -9.9); }
  o.caja(10, 0.02, 20, 0, 5.98, -10, BLANCO, "t");
  o.charcoLuz(9, 5, 0.3);
  if (!e.soloFuera) box(o, e, atlas, { EQ, EQL, EQ2, oscuro });
}

/** Centro médico: 10 × 8 m, con la entrada de ambulancias bajo una marquesina y la cruz en la fachada. */
function centroMedico(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const rojo = acabado("#c4161c", 0.4, 0.05), tinte = new THREE.Color("#8fb3bd"), claro = acabado("#dfe3e4", 0.45, 0.05, CHAPA);
  o.caja(10, 0.3, 8, 0, 0, 0, LOSAS); o.caja(9.8, 3.5, 7.8, 0, 0.1, 0, claro, "rlfa"); o.caja(9.86, 0.34, 7.86, 0, 2.9, 0, rojo, "rlfa"); o.caja(10.1, 0.42, 8.1, 0, 3.55, 0, BLANCO_LISO); o.foco(9.9, 0.03, 0.03, 0, 3.6, 4.065);
  // puertas correderas anchas y marquesina con sus pilares
  o.caja(3.3, 2.66, 0.1, -2.2, 0.28, 3.92, GRAFITO); o.ventana(3.1, 2.46, 0.02, -2.2, 0.34, 3.99, tinte, 1, "f", 0.3, 3.0); for (const x of [-3.72, -2.2, -0.68]) o.caja(0.06, 2.5, 0.06, x, 0.32, 4.0, GRAFITO, "rlf"); for (const s of [-1, 1]) o.caja(0.035, 0.7, 0.05, -2.2 + s * 0.13, 1.0, 4.03, ALUMINIO);
  o.caja(4.4, 0.16, 2.0, -2.2, 3.02, 4.9, rojo); o.caja(4.3, 0.02, 1.9, -2.2, 3.0, 4.9, BLANCO_LISO, "b"); o.foco(3.6, 0.02, 0.1, -2.2, 2.985, 4.9); for (const s of [-1, 1]) o.redondo(0.07, 0.07, 3.02, -2.2 + s * 2.0, 0, 5.7, ALUMINIO, 10, false);
  // ventanas de las consultas, cruz en relieve y rótulo
  o.caja(2.5, 1.4, 0.08, 3.35, 1.15, 3.92, GRAFITO); o.ventana(2.3, 1.2, 0.02, 3.35, 1.25, 3.97, tinte, 1, "f", 0.3, 3.0); o.caja(0.05, 1.2, 0.05, 3.35, 1.25, 3.99, GRAFITO);
  o.caja(0.95, 0.95, 0.1, 1.2, 1.35, 3.94, BLANCO_LISO); o.caja(0.7, 0.22, 0.06, 1.2, 1.71, 4.0, rojo); o.caja(0.22, 0.7, 0.06, 1.2, 1.47, 4.0, rojo);
  o.caja(3.4, 0.6, 0.12, 2.6, 2.42, 3.97, rojo); o.cartel(3.0, 0.75, 2.6, 2.34, 4.04, atlas.chico("CENTRO MÉDICO")); o.cartel(2.2, 0.55, -2.2, 3.18, 5.905, atlas.chico("URGENCIAS"), 1); o.caja(2.4, 0.58, 0.06, -2.2, 3.16, 5.86, rojo);
  for (const s of [-1, 1]) for (const z of [-2.2, 1.4]) { const c = s > 0 ? "r" : "l"; o.caja(0.08, 1.3, 2.4, s * 4.9, 1.2, z, GRAFITO); o.ventana(0.02, 1.1, 2.2, s * 4.95, 1.3, z, tinte, 1, c, 0.3, 3.0); }
  o.caja(1.1, 2.2, 0.06, -3, 0.3, -3.92, GRAFITO); for (const x of [1, 3]) o.caja(1.4, 0.9, 0.06, x, 1.6, -3.92, LAMAS);
  // helipuerto pintado en la cubierta, climatizadora y botiquín de fuera
  o.caja(9.7, 0.02, 7.7, 0, 3.97, 0, acabado("#6d7377", 0.9), "t"); o.caja(1.9, 0.9, 1.3, 3.2, 3.97, -2.3, ALUMINIO); o.caja(1.7, 0.7, 0.04, 3.2, 4.07, -1.63, LAMAS, "f"); o.redondo(0.12, 0.12, 0.3, -4.5, 3.97, 3.6, rojo, 10); o.foco(0.14, 0.12, 0.14, -4.5, 4.27, 3.6);
  for (const x of [0.4, 4.6]) { o.caja(1.0, 0.42, 0.5, x, 0, 4.35, GRAFITO); o.caja(0.92, 0.42, 0.42, x, 0.4, 4.35, VERDE); }
  o.charcoLuz(9, 4, 4.1);
}

/** Carpa de invitados: 6 × 6 m, con lona tensada, faldón, guirnaldas de luz, sofás y barra. */
function carpa(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const lona = acabado("#efece4", 0.8), tela = acabado(e.color2, 0.6), oro = acabado("#b08a4a", 0.35, 0.6);
  o.caja(6, 0.1, 6, 0, 0, 0, TARIMA);
  for (const x of [-2.88, 2.88]) for (const z of [-2.88, 2.88]) { o.redondo(0.055, 0.055, 2.9, x, 0.1, z, ALUMINIO, 8, false); o.caja(0.34, 0.12, 0.34, x, 0.1, z, GRAFITO); }
  // tejado en dos tramos, que cae desde un mástil central, y faldón ondulado
  const R = [[3.1, 2.86], [1.5, 3.3], [0.12, 4.25]], q = (i: number, r: number, y: number): Punto => { const a = (i * Math.PI) / 2 + Math.PI / 4; return [Math.sin(a) * r * Math.SQRT2, y, Math.cos(a) * r * Math.SQRT2]; };
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 2; k++) { const [r0, y0] = R[k], [r1, y1] = R[k + 1], P = [q(i, r0, y0), q(i + 1, r0, y0), q(i + 1, r1, y1), q(i, r1, y1)] as [Punto, Punto, Punto, Punto]; o.solido.cara(o.M, ...P, lona.c, [lona.r, 0, LISO]); o.solido.cara(o.M, P[1], P[0], P[3], P[2], lona.c.clone().multiplyScalar(0.72), [lona.r, 0, LISO]); }
    const A = q(i, 3.1, 2.86), B = q(i + 1, 3.1, 2.86), n = 10;
    for (let k = 0; k < n; k++) { const m = (t: number, y: number): Punto => [A[0] + (B[0] - A[0]) * t, y, A[2] + (B[2] - A[2]) * t], a = k / n, b = (k + 1) / n, c = k % 2 ? tela : lona, F = [m(a, 2.62), m(b, 2.62), m(b, 2.86), m(a, 2.86)] as [Punto, Punto, Punto, Punto]; o.solido.cara(o.M, ...F, c.c, [0.8, 0, LISO]); o.solido.cara(o.M, F[1], F[0], F[3], F[2], c.c, [0.8, 0, LISO]); }
    if (o.fino) for (let k = 1; k < 9; k++) { const t = k / 9, y = 2.62 - 0.3 * Math.sin(t * Math.PI); o.foco(0.05, 0.07, 0.05, A[0] * 0.93 + (B[0] - A[0]) * 0.93 * t, y, A[2] * 0.93 + (B[2] - A[2]) * 0.93 * t); }
  }
  o.redondo(0.05, 0.02, 0.5, 0, 4.2, 0, oro, 8);
  // barra al fondo, sofás enfrentados, mesa baja y mesas altas en la entrada
  o.caja(2.8, 1.02, 0.55, 0, 0.1, -2.3, NOGAL); o.caja(3.0, 0.06, 0.7, 0, 1.12, -2.28, acabado("#2a2d30", 0.2)); o.foco(2.7, 0.02, 0.03, 0, 1.08, -2.0); for (let k = 0; k < 7; k++) o.redondo(0.035, 0.02, 0.26, -1.1 + k * 0.36, 1.18, -2.4, k % 2 ? acabado("#1f3b26", 0.15) : oro, 6);
  for (const s of [-1, 1]) mueble(o, 1, s * 1.75, 0.1, -0.55 + s * 0.1, tela);
  o.caja(0.95, 0.36, 0.6, 0, 0.1, -0.3, NOGAL); o.redondo(0.1, 0.13, 0.2, 0, 0.46, -0.3, oro, 8); for (const s of [-1, 1]) mueble(o, 0, s * 1.6, 0.1, 1.75, tela);
  for (const s of [-1, 1]) { o.redondo(0.24, 0.3, 0.5, s * 2.45, 0.1, 2.5, GRAFITO, 10); o.caja(0.5, 0.75, 0.5, s * 2.45, 0.6, 2.5, VERDE); }
  o.caja(1.7, 0.42, 0.05, 0, 2.86, 3.08, tela); o.cartel(1.6, 0.4, 0, 2.87, 3.11, atlas.chico("INVITADOS"));
  o.charcoLuz(5, 3, 3);
}

/** Cierre de la fila de garajes: 4 × 20 m, con la escalera acristalada por la cara de fuera. x de 0 a 4, frente al pit lane en +z. */
function extremo(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const izq = e.clave.endsWith("izq"), s = izq ? -1 : 1, xo = izq ? 0 : 4, tinte = new THREE.Color("#7d8894"), oscuro = acabado("#1b2027", 0.4, 0.3, CHAPA), rojo = acabado("#b3121f", 0.4, 0.1), c = izq ? "l" : "r";
  o.caja(4, 6.0, 20, 2, 0, 0, BLANCO, "rlfa"); o.caja(4.04, 0.6, 20.1, 2, 6.0, 0, GRAFITO); o.caja(4.08, 0.1, 20.14, 2, 6.35, 0, rojo, "rlfa");
  for (const z of [-1, 1]) { // las dos puntas: puerta de cristal alta, faja oscura y luz
    const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeTranslation(2, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(z > 0 ? 0 : Math.PI));
    o.caja(3.96, 1.1, 0.06, 0, 4.9, 10.0, oscuro, "f"); o.caja(3.0, 4.5, 0.1, 0, 0, 9.98, GRAFITO); o.ventana(2.8, 4.3, 0.02, 0, 0.1, 10.04, tinte, 1, "f", 0, 4.4); for (const x of [-0.7, 0.7]) o.caja(0.06, 4.3, 0.07, x, 0.1, 10.06, GRAFITO); o.caja(2.8, 0.07, 0.07, 0, 2.5, 10.06, GRAFITO);
    o.foco(3.9, 0.03, 0.03, 0, 4.86, 10.05); o.cartel(2.2, 0.55, 0, 5.16, 10.04, atlas.chico(z > 0 ? "PADDOCK" : "ESCALERA")); o.M.copy(M0);
  }
  // escalera a la vista: tres paños altos y, detrás, los tramos en diagonal
  o.caja(0.1, 5.5, 9.4, xo + s * 0.0, 0.25, 0, GRAFITO); o.ventana(0.02, 5.2, 9.1, xo + s * 0.06, 0.4, 0, tinte, 1, c, 0.3, 5.4);
  for (const z of [-3.04, 0, 3.04]) o.caja(0.08, 5.3, 0.07, xo + s * 0.08, 0.35, z, GRAFITO); for (const y of [2.1, 3.85]) o.caja(0.08, 0.07, 9.2, xo + s * 0.08, y, 0, GRAFITO);
  for (const [z0, y0, z1, y1] of [[-4.4, 0.5, 0, 3.0], [4.4, 5.4, 0, 3.0]]) o.viga([xo + s * 0.12, y0, z0], [xo + s * 0.12, y1, z1], 0.14, rojo);
  for (const z of [-7.6, 7.6]) { o.caja(0.04, 1.9, 2.4, xo + s * 0.02, 1.2, z, LAMAS, c); }
  o.caja(0.05, 0.5, 20, xo + s * 0.01, 0, 0, oscuro, c); o.caja(2.2, 0.9, 3, 2, 6.6, -3, ALUMINIO); o.caja(2.0, 0.7, 0.04, 2, 6.7, -1.48, LAMAS, "f");
}

/** El box por dentro y su frente al pit lane. Aquí x va de 0 a 10 y z de -4 (fondo) a 10 (portón), como en la pieza de Blender. */
function box(o: Obra, e: EdificioMundo, atlas: Atlas, { EQ, EQL, EQ2, oscuro }: Record<string, Acabado>) {
  const M0 = o.M.clone(), fino = o.fino, HP = 4.4;
  o.M.multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-5, 0, 10));
  const resina = acabado("#a9adb0", 0.16, 0), pared = acabado("#c9cdd0", 0.45, 0.05, CHAPA), techo = acabado("#2a2e33", 0.8), tapa = acabado("#d3d6d8", 0.3, 0.1), goma = acabado("#17191c", 0.9), acero = acabado("#aeb4b9", 0.25, 0.8), negro = acabado("#101316", 0.5, 0.2);
  o.dentro = true;
  // suelo de resina con las plazas de los coches, techo registrable y paredes
  o.caja(9.4, 0.02, 14, 5, 0, 3, resina, "t"); o.caja(9.4, 0.004, 0.22, 5, 0.02, 9.6, EQL, "t");
  for (const x of [3, 7]) { for (const d of [-1.3, 1.3]) o.caja(0.07, 0.006, 6.2, x + d, 0.02, 4.2, EQL, "t"); o.caja(2.67, 0.006, 0.07, x, 0.02, 1.1, EQL, "t"); }
  o.caja(9.4, 0.02, 14, 5, HP, 3, techo, "b");
  for (const l of [0, 1]) {
    const s = l ? -1 : 1, x = l ? 9.7 : 0.3, c = l ? "l" : "r", en = (d: number) => x + s * d;
    o.caja(0.02, HP, 14, x, 0, 3, pared, c); o.caja(0.02, 0.5, 14, en(0.012), 0, 3, oscuro, c); o.caja(0.02, 0.34, 14, en(0.012), 3.25, 3, EQL, c); o.caja(0.02, 0.05, 14, en(0.016), 3.17, 3, EQ2, c);
    // banco de trabajo con cajoneras, panel de herramientas y pantalla
    o.caja(0.62, 0.9, 5.2, en(0.33), 0.05, 5.7, EQ); o.caja(0.66, 0.05, 5.26, en(0.34), 0.95, 5.7, acero); o.caja(0.6, 0.06, 5.2, en(0.31), 0, 5.7, negro);
    for (let k = 0; k < 5; k++) { const z = 3.62 + k * 1.04; for (let h = 0; h < (fino ? 4 : 2); h++) { const q = fino ? 1 : 2; o.caja(0.02, 0.17 * q, 0.96, en(0.645), 0.12 + h * 0.2 * q, z, k % 2 ? EQL : oscuro, c); o.caja(0.03, 0.02, 0.5, en(0.66), 0.25 * q + h * 0.2 * q, z, acero, c + "t"); } }
    o.caja(0.05, 1.15, 5.0, en(0.04), 1.45, 5.7, negro, c + "t"); o.foco(0.05, 0.03, 4.8, en(0.12), 2.66, 5.7);
    if (fino) {
      for (let k = 0; k < 12; k++) o.caja(0.03, 0.2 + 0.09 * ((k * 5) % 4), 0.035 + 0.03 * (k % 2), en(0.085), 1.62 + 0.38 * (k % 2), 3.5 + k * 0.38, k % 4 === 1 ? EQL : acero, c + "t");
      for (const [z, h, a] of [[4.0, 0.22, EQL], [5.1, 0.3, negro], [6.4, 0.18, acero], [7.5, 0.26, EQ2]] as [number, number, Acabado][]) o.caja(0.34, h, 0.42, en(0.3), 1.0, z, a);
    }
    // estantería con las ruedas de reserva, en sus mantas
    for (const z of [-3.75, -1.95, -0.15, 1.65]) o.caja(0.9, 2.55, 0.06, en(0.47), 0, z, GRAFITO); for (const y of [0.12, 1.32, 2.5]) o.caja(0.9, 0.06, 5.4, en(0.47), y, -1.05, GRAFITO);
    for (let k = 0; k < 3; k++) for (const y of [0.18, 1.38]) for (const d of fino ? [-0.42, 0.42] : [0]) { const z = -2.85 + k * 1.8 + d; o.redondo(0.35, 0.35, 1.0, en(0.48), y, z, goma, fino ? 8 : 6); o.redondo(0.362, 0.362, 0.24, en(0.48), y + 0.4, z, (k + (y > 1 ? 1 : 0)) % 2 ? EQL : EQ2, fino ? 8 : 6, false); }
  }
  // fondo: panel del equipo con su nombre, pantallas y el puesto de los ingenieros
  o.caja(9.4, HP, 0.02, 5, 0, -4, oscuro, "f"); o.caja(5.9, 2.0, 0.05, 5, 1.9, -3.99, EQ, "f"); o.nombreGrande(5.2, 0.62, 5, 3.12, -3.93, e.nombre, atlas); o.foco(5.9, 0.03, 0.03, 5, 3.92, -3.93);
  for (const x of [3.2, 6.8]) o.caja(1.62, 0.95, 0.05, x, 1.95, -3.965, negro, "f");
  o.caja(1.0, 2.2, 0.04, 5, 0, -3.97, negro, "f"); o.caja(0.05, 0.5, 0.06, 5.36, 0.9, -3.94, acero, "f");
  o.caja(1.05, 0.06, 3.0, 5, 0.94, 0.9, tapa); for (const z of [-0.45, 2.25]) o.caja(0.95, 0.94, 0.06, 5, 0, z, EQ); o.caja(0.7, 0.8, 2.6, 5, 0.06, 0.9, oscuro);
  for (const z of [-0.05, 0.9, 1.85]) for (const s of [-1, 1]) { o.caja(0.03, 0.36, 0.62, 5 + s * 0.14, 1.12, z, negro, "rlt"); o.pantallita(0.56, 0.3, 5 + s * 0.158, 1.15, z, s > 0 ? "r" : "l", Math.round(z + s + 2) % 4); }
  if (fino) for (const [x, z] of [[4.2, 0.2], [5.8, 1.6]]) { o.redondo(0.02, 0.02, 0.62, x, 0.02, z, acero, 5, false); o.redondo(0.17, 0.17, 0.06, x, 0.64, z, negro, 8); }
  // sobre cada coche: marco de luz, brazo con mangueras de aire y pantalla (las pinta garajesDetalle3d.ts)
  for (const x of [3, 7]) {
    for (const d of [-1.15, 1.15]) { o.caja(0.16, 0.08, 6.0, x + d, HP - 0.1, 4.2, negro); o.foco(0.1, 0.02, 5.9, x + d, HP - 0.12, 4.2); } for (const z of [1.25, 7.15]) o.foco(2.2, 0.02, 0.1, x, HP - 0.12, z);
    o.caja(0.1, 0.1, 5.2, x, 3.5, 4.4, acero); for (const z of [2.2, 6.6]) o.caja(0.06, 0.8, 0.06, x, 3.58, z, acero); o.caja(1.2, 0.76, 0.05, x, 2.97, 1.0, negro); o.caja(0.05, 0.7, 0.05, x, 3.7, 0.99, acero);
    if (fino) for (const [d, z] of [[-0.9, 3.0], [0.9, 5.8]]) { o.viga([x, 3.5, z], [x + d, 3.3, z], 0.04, acero); o.viga([x + d, 3.3, z], [x + d * 1.05, 1.5, z + 0.15], 0.03, EQL); o.caja(0.07, 0.2, 0.12, x + d * 1.05, 1.32, z + 0.15, negro); }
  }
  o.dentro = false;
  // frente al pit lane: pilares, dintel, friso con el nombre y tambor de la persiana
  for (const l of [0, 1]) { const x = l ? 9.75 : 0.25; o.caja(0.5, 6, 0.5, x, 0, 9.76, oscuro); o.caja(0.2, HP - 0.5, 0.03, x, 0.4, 10.02, EQL, "f"); o.caja(0.52, 0.4, 0.54, x, 0, 9.76, EQ2); o.foco(0.03, HP - 0.7, 0.02, x + (l ? -0.17 : 0.17), 0.5, 10.03); }
  o.caja(9.0, 1.6, 0.4, 5, HP, 9.8, oscuro); o.caja(10, 0.22, 0.1, 5, HP - 0.02, 10.02, EQL); o.caja(9.0, 0.34, 0.5, 5, HP - 0.34, 9.6, LAMAS); o.nombreGrande(8.2, 1.12, 5, HP + 0.32, 10.015, e.nombre, atlas); o.caja(10.02, 0.16, 0.5, 5, 5.92, 9.82, GRAFITO); o.foco(9.0, 0.03, 0.03, 5, 5.88, 10.04);
  // en el suelo del pit lane, el nombre del equipo delante de su puesto
  const w = Math.min(5.6, e.nombre.length * 0.5 + 1), [u0, v0, u1, v1] = atlas.nombre(e.nombre), f = Math.min(1, e.nombre.length * 0.057 + 0.05), um = (u0 + u1) / 2, ua = ((u1 - u0) * f) / 2, h = Math.min(1.1, (w * 108) / (1024 * f));
  o.rotulo.cara(o.M, [5 - w / 2, 0.035, 11.2 + h], [5 + w / 2, 0.035, 11.2 + h], [5 + w / 2, 0.035, 11.2], [5 - w / 2, 0.035, 11.2], new THREE.Color(0.8, 0.8, 0.8), [], [um - ua, v0, um + ua, v0, um + ua, v1, um - ua, v1]);
  o.M.copy(M0);
}

/** La recta de meta, detrás del muro: asfalto con la parrilla pintada, la línea y el muro del otro lado. Origen en su eje. */
function recta(o: Obra) {
  const L = 370, A = 14.4, y = -0.1, asfalto = acabado("#4a4d52", 0.88, 0, ASFALTO), blanco = acabado("#d9dbdb", 0.7), rojo = acabado("#b8121c", 0.6);
  const raya = (w: number, d: number, x: number, z: number, m = blanco) => o.caja(w, 0.012, d, x, y, z, m, "t");
  o.caja(L, 0.004, A, 0, y, 0, asfalto, "t");
  for (const s of [-1, 1]) raya(L, 0.16, 0, s * (A / 2 - 0.35));
  raya(0.5, A - 0.9, 8, 0);
  for (let k = 0; k < 22; k++) { const x = -k * 8, z = k % 2 ? 2.9 : -2.9; raya(0.16, 2.5, x, z); for (const s of [-1, 1]) raya(1.1, 0.12, x - 0.5, z + s * 1.25); }
  o.caja(L, 1.0, 0.4, 0, y, -A / 2 - 0.5, acabado("#b9bbb9", 0.85, 0, LOSA), "tf"); o.caja(L, 0.18, 0.02, 0, 0.45, -A / 2 - 0.29, rojo, "f");
  for (let x = -L / 2; x <= L / 2; x += o.fino ? 6 : 12) o.caja(0.08, 2.2, 0.08, x, 0.9, -A / 2 - 0.6, ALUMINIO, "rlf"); for (const h of [1.6, 2.3, 3.0]) o.caja(L, 0.03, 0.03, 0, h, -A / 2 - 0.6, ALUMINIO, "f");
}

/** Muro de boxes: un tramo de hormigón con su valla y el puesto de mando de un equipo. El frente (+z) mira a los garajes. */
function muroBoxes(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const L = 13, hormigon = acabado("#b9bbb9", 0.85, 0, LOSA), negro = acabado("#111417", 0.45, 0.2), acero = acabado("#aeb4b9", 0.25, 0.8);
  o.caja(L, 1.05, 0.5, 0, 0, -0.75, hormigon); o.caja(L, 0.12, 0.56, 0, 1.05, -0.75, acabado("#e8e8e6", 0.6)); o.caja(L, 0.16, 0.02, 0, 0.62, -0.49, acabado("#c8141f", 0.5), "f");
  for (let x = -L / 2; x < L / 2; x += 3.25) o.caja(0.07, 2.1, 0.07, x, 1.15, -0.9, acero); for (const y of [1.6, 2.4, 3.2]) o.caja(L, 0.03, 0.03, 0, y, -0.9, acero); o.baranda(L, 1.9, 0.01, 0, 1.25, -0.92);
  if (!e.nombre) return;
  const tinte = new THREE.Color(e.color), EQL = acabado(tinte, 0.34, 0.12), EQ2 = acabado(e.color2, 0.4, 0.1), oscuro = acabado(tinte.clone().multiplyScalar(0.10).addScalar(0.014), 0.4, 0.3);
  // plataforma, mesa con monitores hacia el pit lane, taburetes y techo con el nombre
  o.caja(5.6, 0.22, 1.5, 0, 0, 0.25, GRAFITO); o.caja(5.6, 0.03, 0.06, 0, 0.19, 0.99, EQL); o.caja(5.3, 0.95, 0.5, 0, 0.22, -0.22, oscuro); o.caja(5.4, 0.05, 0.66, 0, 1.17, -0.16, acero);
  for (let k = 0; k < 6; k++) { const x = -2.2 + k * 0.88; for (const y of [1.3, 1.78]) { o.caja(0.8, 0.44, 0.04, x, y, -0.36, negro); o.pantallita(0.74, 0.38, x, y + 0.03, -0.335, "f", (k * 3 + (y > 1.5 ? 1 : 0)) % 4); } if (o.fino || k % 2 === 0) { o.redondo(0.022, 0.022, 0.6, x, 0.22, 0.45, acero, 5, false); o.redondo(0.17, 0.15, 0.08, x, 0.82, 0.45, k % 2 ? EQL : negro, 6); o.caja(0.32, 0.28, 0.04, x, 0.92, 0.62, k % 2 ? EQL : negro); } }
  for (const s of [-1, 1]) { o.caja(0.1, 2.7, 0.1, s * 2.72, 0.22, -0.4, GRAFITO); o.viga([s * 2.72, 2.4, -0.4], [s * 2.72, 2.85, 0.9], 0.07, GRAFITO); }
  o.caja(5.9, 0.1, 1.9, 0, 2.9, 0.2, oscuro); o.caja(5.9, 0.5, 0.06, 0, 2.95, 1.14, EQL); o.caja(5.9, 0.06, 0.08, 0, 2.9, 1.15, EQ2); o.nombreGrande(5.4, 0.42, 0, 2.99, 1.175, e.nombre, atlas); o.foco(5.2, 0.02, 0.08, 0, 2.885, 0.3);
  o.redondo(0.03, 0.02, 1.4, 2.4, 3.0, -0.2, acero, 5, false); o.redondo(0.06, 0.34, 0.12, -2.3, 3.4, -0.2, BLANCO_LISO, 10); o.redondo(0.025, 0.025, 0.45, -2.3, 3.0, -0.2, acero, 5, false);
}

/** Camión de un equipo: remolque con la oficina técnica (la puerta, en la cara +z) y cabeza tractora hacia +x. */
function camion(o: Obra, e: EdificioMundo, atlas: Atlas) {
  const tinte = new THREE.Color(e.color), EQ = acabado(tinte.clone().multiplyScalar(0.95), 0.22, 0.12), EQ2 = acabado(e.color2, 0.25, 0.12), oscuro = acabado(tinte.clone().multiplyScalar(0.10).addScalar(0.014), 0.3, 0.3), luna = acabado("#0c1115", 0.06, 0.4), goma = acabado("#131518", 0.92), cromo = acabado("#c3c8cc", 0.2, 0.9);
  const cara = (a: Punto, b: Punto, c: Punto, d: Punto, m: Acabado) => o.solido.cara(o.M, a, b, c, d, m.c, [m.r, m.m, m.t]);
  const rueda = (x: number, z: number, d: number) => { o.tumbado(0.5, d, x, 0.5, z, goma, o.fino ? 14 : 10); o.tumbado(0.29, d + 0.02, x, 0.5, z, cromo, 8); if (o.fino) o.tumbado(0.1, d + 0.08, x, 0.5, z, GRAFITO, 6); };
  // remolque: caja, techo, perfiles de aluminio y faldones con cajones
  o.caja(13.6, 2.7, 2.5, -1.4, 1.14, 0, EQ, "rlfab"); o.caja(13.64, 0.1, 2.54, -1.4, 3.82, 0, BLANCO_LISO); o.caja(13.64, 0.07, 2.54, -1.4, 1.1, 0, cromo);
  for (const x of [-8.17, 5.37]) for (const z of [-1.24, 1.24]) o.caja(0.08, 2.78, 0.08, x, 1.12, z, cromo);
  for (const s of [-1, 1]) { o.caja(6.2, 0.62, 0.06, -0.6, 0.46, s * 1.16, oscuro); for (let k = 0; k < 4; k++) o.caja(0.02, 0.56, 0.07, -3.0 + k * 1.6, 0.49, s * 1.165, cromo); o.foco(13.2, 0.025, 0.02, -1.4, 1.075, s * 1.265); }
  o.caja(13, 0.24, 1.0, -1.4, 0.86, 0, NEGRO);
  for (const x of [-7.0, -5.75, -4.5]) for (const s of [-1, 1]) { rueda(x, s * 1.02, 0.36); o.caja(1.12, 0.05, 0.46, x, 1.03, s * 1.0, NEGRO); }
  for (const s of [-1, 1]) { o.caja(0.14, 0.95, 0.14, 2.9, 0.05, s * 0.8, ALUMINIO); o.caja(0.34, 0.05, 0.34, 2.9, 0, s * 0.8, ALUMINIO); }
  // decoración: franjas en diagonal y el nombre, a los dos lados
  for (const s of [-1, 1]) {
    const z = s * 1.256, p = (x: number, y: number): Punto => [x, y, z], q = (x0: number, x1: number, sube: number, m: Acabado) => (s > 0 ? cara(p(x0, 1.18), p(x1, 1.18), p(x1 + sube, 3.8), p(x0 + sube, 3.8), m) : cara(p(x1, 1.18), p(x0, 1.18), p(x0 + sube, 3.8), p(x1 + sube, 3.8), m));
    q(3.4, 4.4, 0.85, oscuro); q(2.95, 3.25, 0.85, EQ2); if (s < 0) q(-8.0, -7.1, 0.85, oscuro); if (s < 0) q(-6.95, -6.65, 0.85, EQ2);
    o.nombreGrande(s > 0 ? 4.9 : 8.6, s > 0 ? 0.95 : 1.5, s > 0 ? 0.55 : -1.6, s > 0 ? 2.1 : 1.75, z + s * 0.012, e.nombre, atlas, s > 0 ? 0 : Math.PI);
  }
  // cara de la oficina: puerta con escalera y barandilla, ventanas con los monitores dentro y toldo
  o.caja(1.16, 2.34, 0.08, -3, 1.16, 1.27, GRAFITO); o.ventana(0.94, 2.14, 0.02, -3, 1.26, 1.32, tinte, 2, "f", 1.2, 2.7); o.caja(0.04, 0.5, 0.05, -2.66, 2.0, 1.35, cromo);
  o.caja(2.7, 1.12, 0.06, -5.6, 1.96, 1.26, GRAFITO); o.ventana(2.54, 0.96, 0.02, -5.6, 2.04, 1.3, tinte, 2, "f", 1.2, 2.7); for (const x of [-6.03, -5.17]) o.caja(0.04, 0.98, 0.04, x, 2.03, 1.3, GRAFITO);
  for (let k = 0; k < 4; k++) o.caja(1.1, 0.05, 0.24, -3, 1.0 - k * 0.27, 1.38 + k * 0.21, ALUMINIO);
  for (const s of [-1, 1]) { o.viga([-3 + s * 0.56, 0.95, 1.3], [-3 + s * 0.56, 0.1, 2.05], 0.06, GRAFITO); o.viga([-3 + s * 0.56, 1.95, 1.34], [-3 + s * 0.56, 1.1, 2.05], 0.04, cromo); o.viga([-3 + s * 0.56, 0.1, 2.05], [-3 + s * 0.56, 1.1, 2.05], 0.04, cromo); }
  const T = (z: number, y: number, x: number): Punto => [x, y, z]; // toldo recogible sobre la puerta y las ventanas
  cara(T(2.7, 3.12, -7.2), T(2.7, 3.12, -2.2), T(1.27, 3.6, -2.2), T(1.27, 3.6, -7.2), EQ2); cara(T(2.7, 3.1, -2.2), T(2.7, 3.1, -7.2), T(1.27, 3.58, -7.2), T(1.27, 3.58, -2.2), LONA); cara(T(2.7, 2.95, -7.2), T(2.7, 2.95, -2.2), T(2.7, 3.12, -2.2), T(2.7, 3.12, -7.2), EQ2);
  o.caja(5.1, 0.14, 0.12, -4.7, 3.56, 1.3, cromo); for (const x of [-7.15, -2.25]) o.viga([x, 2.6, 1.28], [x, 3.08, 2.66], 0.045, cromo); o.foco(4.6, 0.02, 0.03, -4.7, 3.5, 1.32);
  // trasera: portones con sus barras y pilotos
  for (const s of [-1, 1]) { o.caja(0.03, 2.5, 1.14, -8.17, 1.22, s * 0.6, EQ); for (const d of [0.25, 0.85]) o.caja(0.05, 2.5, 0.035, -8.19, 1.22, s * d, cromo); o.caja(0.05, 0.12, 0.34, -8.17, 0.92, s * 0.95, acabado("#c4161c", 0.3)); } o.caja(0.1, 0.16, 2.4, -8.12, 0.66, 0, NEGRO);
  // techo: climatizadoras, claraboyas, parabólica y barandilla
  for (const x of [-6.4, 1.6]) { o.caja(1.5, 0.34, 1.5, x, 3.92, 0, ALUMINIO); if (o.fino) o.redondo(0.48, 0.48, 0.06, x, 4.26, 0, GRAFITO, 8); } o.caja(1.6, 0.08, 1.1, -2.2, 3.92, 0, luna); o.redondo(0.05, 0.05, 0.5, 3.8, 3.92, 0, cromo, 6, false); o.redondo(0.1, 0.55, 0.18, 3.8, 4.38, 0, BLANCO_LISO, 14);

  // cabeza tractora: chasis, ruedas, depósitos y cabina de perfil inclinado
  o.caja(3.6, 0.26, 0.95, 6.2, 0.78, 0, NEGRO); for (const s of [-1, 1]) { rueda(5.15, s * 1.0, 0.4); rueda(7.45, s * 1.05, 0.32); o.caja(0.95, 0.5, 0.42, 6.32, 0.4, s * 0.98, cromo); o.caja(0.5, 0.05, 0.3, 6.35, 0.96, s * 1.05, GRAFITO); }
  const perfil: [number, number][] = [[5.85, 1.0], [8.08, 1.0], [8.16, 1.35], [8.16, 2.02], [7.78, 3.14], [7.45, 3.55], [6.75, 3.76], [5.85, 3.76]], hz = 1.22, Pf = (k: number, z: number): Punto => [perfil[k][0], perfil[k][1], z];
  for (let k = 0; k < perfil.length; k++) { const n = (k + 1) % perfil.length; cara(Pf(k, hz), Pf(k, -hz), Pf(n, -hz), Pf(n, hz), k === 3 ? luna : EQ2); }
  for (let k = 1; k < perfil.length - 1; k++) { cara(Pf(0, hz), Pf(k, hz), Pf(k + 1, hz), Pf(k + 1, hz), EQ2); cara(Pf(0, -hz), Pf(k + 1, -hz), Pf(k, -hz), Pf(k, -hz), EQ2); }
  for (const s of [-1, 1]) {
    const z = s * (hz + 0.008), w = (a: [number, number], b: [number, number], c: [number, number], d: [number, number], m: Acabado, zz = z) => { const [A, B, C, D] = [a, b, c, d].map(([x, y]): Punto => [x, y, zz]); if (s > 0) cara(A, B, C, D, m); else cara(B, A, D, C, m); };
    w([6.75, 2.1], [8.0, 2.1], [7.68, 3.0], [6.75, 3.0], luna); w([5.85, 1.0], [6.35, 1.0], [6.35, 3.74], [5.85, 3.74], EQ); w([6.62, 1.05], [6.65, 1.05], [6.65, 3.05], [6.62, 3.05], NEGRO, z + s * 0.004);
    o.caja(0.22, 0.05, 0.05, 6.86, 1.9, s * (hz + 0.03), cromo); o.caja(0.12, 0.5, 0.2, 7.88, 2.3, s * 1.4, NEGRO); o.caja(0.05, 0.05, 0.22, 7.84, 2.74, s * 1.3, NEGRO);
    o.caja(0.42, 0.06, 0.24, 6.95, 0.62, s * 1.1, cromo); o.caja(1.15, 0.12, 0.1, 7.45, 1.02, s * 1.2, NEGRO);
    o.foco(0.03, 0.14, 0.42, 8.175, 1.16, s * 0.9); o.foco(0.03, 0.03, 0.62, 8.18, 1.36, s * 0.82);
  }
  o.caja(0.03, 0.56, 1.5, 8.17, 1.42, 0, NEGRO); for (let k = 0; k < 4; k++) o.caja(0.03, 0.04, 1.44, 8.185, 1.5 + k * 0.13, 0, cromo); o.caja(0.14, 0.3, 2.36, 8.1, 0.62, 0, NEGRO);
  o.caja(0.32, 0.05, 2.2, 7.9, 3.16, 0, luna); for (const z of [-0.8, -0.27, 0.27, 0.8]) o.foco(0.03, 0.05, 0.16, 7.62, 3.42, z);
  o.charcoLuz(12, 3.2, 1.3);
}

export function levanta(o: Obra, e: EdificioMundo, atlas: Pick<Atlas, "nombre" | "pantalla" | "chico">) {
  o.M.makeRotationY(e.rotY).setPosition(e.x, 0, e.z);
  const como = { "exterior/sala_prensa": salaPrensa, "exterior/direccion_carrera": direccion, "exterior/quiosco": quiosco, "exterior/camion_equipo": camion, "plaza/garaje": garaje, "plaza/muro": muroBoxes, "plaza/recta": recta, "exterior/centro_medico": centroMedico, "exterior/carpa": carpa, "exterior/garaje_extremo_izq": extremo, "exterior/garaje_extremo_der": extremo, "plaza/carrito": carrito, "plaza/poste": poste }[e.clave] ?? hospitality;
  como(o, e, atlas as Atlas);
}
/** Un edificio suelto, sin carteles: para comprobar medidas y triángulos. */
export function mideEdificio(e: EdificioMundo, fino: boolean): { caja: THREE.Box3; paso: THREE.Box3; triangulos: number } {
  const o = new Obra(fino), h = (): Hueco => [0, 0, 1, 1];
  levanta(o, e, { nombre: h, pantalla: h, chico: h });
  const caja = new THREE.Box3(), paso = new THREE.Box3(), v = new THREE.Vector3(); // `paso`: lo que hay a la altura de la gente
  for (const l of [o.solido, o.cristal]) for (let i = 0; i < l.pos.length; i += 3) { caja.expandByPoint(v.fromArray(l.pos, i)); if (v.y < 2.3) paso.expandByPoint(v); }
  return { caja, paso, triangulos: [o.solido, o.cristal, o.vidrio, o.luz, o.luzFija, o.rotulo, o.charco].reduce((n, l) => n + l.pos.length / 9, 0) };
}

/** Los materiales de una obra; `tex` es la de sus carteles. */
export function materialesObra(tex: THREE.Texture, fino: boolean) {
  const uNoche = { value: 0 };
  const mats = {
    solido: materialObra(uNoche), cristal: materialCristal(fino),
    charco: new THREE.ShaderMaterial({
      name: "CHARCO", uniforms: { uNoche }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vUv; uniform float uNoche; void main() { float b = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x)); gl_FragColor = vec4(vec3(1.0, 0.74, 0.46) * 0.55 * uNoche * b * vUv.y * vUv.y, 1.0); }",
    }),
    vidrio: new THREE.MeshStandardMaterial({ name: "BARANDA", vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.6 }),
    luzFija: new THREE.MeshBasicMaterial({ name: "LUZ_FIJA", vertexColors: true, color: new THREE.Color(1.7, 1.66, 1.58) }),
    luz: new THREE.MeshStandardMaterial({ name: "LUZ", color: 0xfff4e2, roughness: 0.5 }),
    rotulo: new THREE.MeshStandardMaterial({ name: "ROTULOS", vertexColors: true, map: tex, transparent: true, alphaTest: 0.05, depthWrite: false, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }),
  };
  return { mats, uNoche };
}

/** Levanta todos los edificios propios: tres zonas (para no dibujar las que no se ven) de siete materiales. */
export function montarEdificios(edificios: EdificioMundo[], fino: boolean): { grupo: THREE.Group; dispose(): void } {
  const grupo = new THREE.Group();
  grupo.name = "edificios_propios";
  if (!edificios.length || typeof document === "undefined") return { grupo, dispose() {} };
  const atlas = new Atlas(edificios), zonas = new Map<number, Obra>();
  edificios.forEach((e) => {
    const z = e.x < -30 ? 0 : e.x < 36 ? 1 : 2, o = zonas.get(z) ?? new Obra(fino);
    zonas.set(z, o);
    levanta(o, e, atlas);
  });
  const { mats, uNoche } = materialesObra(atlas.tex, fino);
  const charcos: THREE.Mesh[] = [];
  for (const [z, o] of zonas) for (const k of ["solido", "cristal", "luz", "luzFija", "rotulo", "vidrio", "charco"] as const) {
    const g = o[k].geometria();
    if (!g) continue;
    const m = new THREE.Mesh(g, mats[k]);
    m.name = `edificios_${k}_${z}`;
    m.userData.sinSombra = k !== "solido" && k !== "cristal";
    if (k === "charco") m.visible = false;
    m.castShadow = !m.userData.sinSombra; m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    if (k === "charco") charcos.push(m);
    // la noche la pone aplicarMaterialesNoche en el cristal: el resto la copia de ahí
    if (k === "cristal") m.onBeforeRender = () => { uNoche.value = Math.min(1, mats.cristal.emissive.r * mats.cristal.emissiveIntensity * 1.9); for (const c of charcos) c.visible = uNoche.value > 0.02; };
    grupo.add(m);
  }
  return { grupo, dispose() { grupo.traverse((m) => m.geometry?.dispose()); for (const m of Object.values(mats)) m.dispose(); atlas.tex.dispose(); } };
}
