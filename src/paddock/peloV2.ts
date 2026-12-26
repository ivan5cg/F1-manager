// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Pelo de los personajes v2, generado en el juego a medida de cada persona: tiras de mechones que nacen a partir de su
// línea del pelo y se peinan sobre su cráneo. La misma línea pinta en la piel la sombra de la raíz, así que la foto, la
// piel y el pelo casan. Medidas en metros sobre la cabeza del hombre; `u` es la altura sobre los ojos.
import * as THREE from "three";

export type EstiloPelo = "corto" | "lado" | "atras" | "tupe" | "raya" | "rizos" | "melena" | "trenzas" | "recogido" | "rapado" | "corona" | "calvo";
export interface CortePelo {
  estilo: EstiloPelo;
  /** Altura de la línea del pelo sobre los ojos, en el centro de la frente. */
  linea: number;
  /** Entradas: 0 ninguna, 1 muy marcadas. */
  entradas: number;
  /** Largo de los mechones arriba, a los lados y en la nuca. */
  largo: number; lados: number; nuca: number;
  /** Cuánto se levanta (0 pegado, 1 de punta), cuánto se riza y hacia qué lado se peina (-1 a 1). */
  volumen: number; rizo: number; sentido: number;
  /** Cuánto cae sobre la frente (0-1). */
  flequillo: number;
  /** Guías sobre la frente y las sienes. Raya en radianes desde el centro, caída y radio en metros. */
  ondas?: { raya: number; caida: number; radio: number; vueltas: number };
  /** Proporciones de canas en las sienes y de pelo conservado en la coronilla. */
  canas?: number;
  densidad?: number;
}

const limita = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const suave = (x: number, a: number, b: number) => { const t = limita((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const BASE: CortePelo = { estilo: "corto", linea: 0.068, entradas: 0.25, largo: 0.028, lados: 0.011, nuca: 0.012, volumen: 0.35, rizo: 0, sentido: 0.3, flequillo: 0 };
const ESTILOS: Record<EstiloPelo, Partial<CortePelo>> = {
  corto: {}, lado: { largo: 0.045, lados: 0.013, volumen: 0.3 }, atras: { largo: 0.062, lados: 0.018, volumen: 0.18, nuca: 0.02 }, tupe: { largo: 0.058, lados: 0.013, volumen: 0.36 },
  raya: { largo: 0.062, lados: 0.017, volumen: 0.26 }, rizos: { largo: 0.055, lados: 0.022, volumen: 0.6, rizo: 0.9, nuca: 0.022 }, melena: { largo: 0.085, lados: 0.06, nuca: 0.075, volumen: 0.22 },
  trenzas: {}, recogido: { largo: 0.1, lados: 0.1, nuca: 0.09, volumen: 0.02 }, rapado: { largo: 0, lados: 0 }, corona: { largo: 0.012, lados: 0.012, nuca: 0.012, volumen: 0.25 }, calvo: { largo: 0, lados: 0 },
};
export const corteDe = (estilo: EstiloPelo, propio: Partial<CortePelo> = {}): CortePelo => ({ ...BASE, ...ESTILOS[estilo], ...propio, estilo });

// ------------------------------------------------------------------ línea del pelo
/** Azimut (grados desde la frente) de los puntos que definen la línea. */
export const AZIMUTS = [0, 20, 38, 52, 66, 84, 94, 116, 124, 146, 180] as const;
/** Altura de la línea en cada azimut: frente, entradas, sien, patilla, por encima de la oreja, detrás y nuca. */
export function lineaPelo(c: Pick<CortePelo, "linea" | "entradas">): number[] {
  const { linea: L, entradas: e } = c;
  return [L, L - 0.001 + e * 0.006, L - 0.011 + e * 0.026, L - 0.030 + e * 0.022, -0.010, -0.018, 0.022, 0.022, -0.026, -0.062, -0.070];
}
export function alturaLinea(h: readonly number[], azimut: number): number {
  const a = Math.min(180, Math.abs(azimut));
  let i = 0;
  while (i < AZIMUTS.length - 2 && a > AZIMUTS[i + 1]) i++;
  const t = (a - AZIMUTS[i]) / (AZIMUTS[i + 1] - AZIMUTS[i]);
  return h[i] + (h[i + 1] - h[i]) * t * t * (3 - 2 * t);
}
/** Hasta qué altura hay pelo con «corona»: los lados y la nuca, y la coronilla calva. */
const TECHO_CORONA = 0.052;

/** GLSL: cuánto pelo nace en un punto de la cabeza en reposo (0-1). */
export const GLSL_LINEA = `
  uniform float uLinea[${AZIMUTS.length}]; uniform vec4 uCabezaPelo; uniform float uTechoPelo, uFiloPelo;
  float raizPelo(vec3 p) {
    float az = degrees(atan(abs(p.x), p.z - uCabezaPelo.y)), u = (p.y - uCabezaPelo.x) / uCabezaPelo.z, h = uLinea[${AZIMUTS.length - 1}];
    ${AZIMUTS.slice(0, -1).map((a, i) => `if (az >= ${a.toFixed(1)} && az < ${AZIMUTS[i + 1].toFixed(1)}) h = mix(uLinea[${i}], uLinea[${i + 1}], smoothstep(${a.toFixed(1)}, ${AZIMUTS[i + 1].toFixed(1)}, az));`).join("\n    ")}
    float grano = sin(p.x * 1900.0) * sin(p.y * 2300.0 + p.z * 1700.0) * 0.0014 + sin(az * 0.72) * 0.0012;
    return smoothstep(-0.007 * uFiloPelo, 0.010 * uFiloPelo, u - h + grano) * (1.0 - smoothstep(uTechoPelo - 0.014, uTechoPelo + 0.012, u));
  }`;
export const uniformesLinea = (c: CortePelo, cab: MedidasCabeza) => ({
  uLinea: { value: lineaPelo(c) }, uCabezaPelo: { value: new THREE.Vector4(cab.yOjos, cab.centro.z, cab.k, 1 - (c.densidad ?? 1)) }, uFiloPelo: { value: c.estilo === "rapado" ? 2 : 1 }, uTechoPelo: { value: c.estilo === "corona" ? TECHO_CORONA : 9 },
});

// ------------------------------------------------------------------ cráneo
export interface MedidasCabeza { yOjos: number; k: number; centro: THREE.Vector3; radio: Float32Array }
const NA = 72, NE = 40, EL0 = -60; // malla de radios: 5° en azimut y 3,75° en elevación
const cabezas = new WeakMap<THREE.BufferAttribute, MedidasCabeza>(), porClave = new Map<string, MedidasCabeza>();

/** Radio del cráneo en cada dirección, sin las orejas: para apoyar el pelo sin buscar triángulos. `clave`: la de una cabeza que se rehace igual. */
export function mideCabeza(geo: THREE.BufferGeometry, ojosDesdeArriba: number, tamano: number, clave?: string): MedidasCabeza {
  const p = geo.attributes.position, id = clave && `${clave}|${p.count}`, hit = cabezas.get(p) ?? (id ? porClave.get(id) : undefined);
  if (hit) { cabezas.set(p, hit); return hit; }
  let alto = -9;
  for (let i = 0; i < p.count; i++) alto = Math.max(alto, p.getY(i));
  const k = tamano, centro = new THREE.Vector3(0, alto - 0.098 * k, 0.040 * k), radio = new Float32Array(NA * NE);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3();
  const n = geo.index ? geo.index.count : p.count, idx = (i: number) => (geo.index ? geo.index.getX(i) : i);
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, idx(i)); b.fromBufferAttribute(p, idx(i + 1)); c.fromBufferAttribute(p, idx(i + 2));
    const bajo = alto - (a.y + b.y + c.y) / 3;
    if (Math.abs(a.x + b.x + c.x) / 3 > 0.0735 * k && bajo > 0.092 * k && bajo < 0.19 * k) continue; // orejas
    if (bajo > 0.225 * k) continue; // cuello y hombros
    const m = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (0.006 * k)));
    for (let s = 0; s <= m; s++) for (let t = 0; t <= m - s; t++) {
      v.copy(a).multiplyScalar(1 - (s + t) / m).addScaledVector(b, s / m).addScaledVector(c, t / m).sub(centro);
      const r = v.length(), el = (Math.asin(v.y / r) * 180) / Math.PI, ie = Math.round((el - EL0) / 3.75);
      if (ie < 0 || ie >= NE) continue;
      const ia = ((Math.round((Math.atan2(v.x, v.z) * NA) / (2 * Math.PI)) % NA) + NA) % NA;
      if (r < 0.14 * k) radio[ie * NA + ia] = Math.max(radio[ie * NA + ia], r);
    }
  }
  // los huecos (orejas y polo) se rellenan con la media de alrededor
  for (let pasada = 0; pasada < 14; pasada++) {
    const antes = radio.slice();
    for (let e = 0; e < NE; e++) for (let g = 0; g < NA; g++) {
      if (antes[e * NA + g]) continue;
      let s = 0, m = 0;
      for (const [de, dg] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const w = antes[limita(e + de, 0, NE - 1) * NA + ((g + dg + NA) % NA)]; if (w) { s += w; m++; } }
      if (m) radio[e * NA + g] = s / m;
    }
  }
  const out = { yOjos: alto - ojosDesdeArriba * k, k, centro, radio };
  cabezas.set(p, out);
  if (id) porClave.set(id, out);
  return out;
}
/** Radio del cráneo hacia `d` (unitario), interpolado. */
function radioEn(cab: MedidasCabeza, d: THREE.Vector3): number {
  const e = limita(((Math.asin(limita(d.y, -1, 1)) * 180) / Math.PI - EL0) / 3.75, 0, NE - 1.001), g = (((Math.atan2(d.x, d.z) * NA) / (2 * Math.PI)) % NA + NA) % NA;
  const e0 = Math.floor(e), g0 = Math.floor(g), fe = e - e0, fg = g - g0, r = (i: number, j: number) => cab.radio[i * NA + (j % NA)] || 0.1 * cab.k;
  return (r(e0, g0) * (1 - fg) + r(e0, g0 + 1) * fg) * (1 - fe) + (r(e0 + 1, g0) * (1 - fg) + r(e0 + 1, g0 + 1) * fg) * fe;
}

// ------------------------------------------------------------------ mechones
const azar = (semilla: number) => { let a = semilla | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Hacia dónde se peina el pelo en `q` (respecto al centro del cráneo, en metros de hombre). */
function peine(c: CortePelo, q: THREE.Vector3, out: THREE.Vector3) {
  const s = c.sentido, frente = suave(q.z, 0.02, 0.09), atras = suave(-q.z, 0, 0.07);
  switch (c.estilo) {
    case "corto": out.set(s * 0.6 + q.x * 3, -0.25, 0.75 - atras * 1.1); break;
    case "lado": out.set(s * 1.1 + q.x * 2, -0.25, 0.35 - atras * 1.1); break;
    case "tupe": out.set(s * 0.55 + q.x * 2, -0.1 - atras * 0.7, -0.8); break;
    case "atras": out.set(s * 0.25 + q.x * 1.5, -0.12 - atras * 1.1, -1 + atras * 0.7); break;
    case "raya": {
      const raya = -s * 0.052;
      out.set(q.x > raya ? 1 : -1, -0.22 - atras * 0.5, -0.3 + frente * c.flequillo);
      break;
    }
    case "rizos": out.set(q.x * 4 + s * 0.2, -0.15 - atras * 0.4, q.z * 2 + 0.3); break;
    case "melena": out.set(q.x * 1.4 + s * 0.2, -0.3 - atras * 1.5, -0.8 * (1 - atras)); break;
    case "recogido": out.set(-q.x, 0.040 - q.y, -0.118 - q.z).normalize().multiplyScalar(1.6); break;
    default: out.set(q.x * 2, -0.5, -0.2);
  }
  if (c.flequillo) out.lerp(new THREE.Vector3(s * 1.1 + q.x * 2, -0.5, 0.75), c.flequillo * frente);
}

interface Tiras { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
function tira(t: Tiras, pts: THREE.Vector3[], lados: THREE.Vector3[], nor: THREE.Vector3[], ancho: number, sombra: number, columna: number) {
  const b = t.pos.length / 3, m = pts.length - 1, v = new THREE.Vector3();
  pts.forEach((p, s) => {
    const f = s / m, w = (ancho / 2) * (0.50 + 0.50 * suave(f, 0, 0.32)) * (1 - 0.68 * f * f);
    for (const g of [-1, 1]) {
      v.copy(p).addScaledVector(lados[s], g * w); t.pos.push(v.x, v.y, v.z);
      v.copy(nor[s]).addScaledVector(lados[s], g * 0.25).normalize(); t.nor.push(v.x, v.y, v.z);
      t.uv.push((columna + (g < 0 ? 0.03 : 0.97)) / 4, 0.01 + 0.98 * f);
      const c = sombra * (0.34 + 0.66 * suave(f, 0, 0.64)); t.col.push(c, c, c);
    }
    if (s) { const i = b + 2 * (s - 1); t.idx.push(i, i + 1, i + 3, i, i + 3, i + 2); }
  });
}

function trenzas(t: Tiras, c: CortePelo, cab: MedidasCabeza, filas: number, caras: number) {
  const h = lineaPelo(c), d = new THREE.Vector3(), tg = new THREE.Vector3(), l = new THREE.Vector3(), o = new THREE.Vector3(), k = cab.k;
  for (let i = 0; i < filas; i++) {
    const x = (i / (filas - 1) - 0.5) * 2, pts: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
    const paso = caras > 3 ? 1 : 2; // de lejos, la mitad de nudos
    for (let j = 0; j < 60; j += paso) {
      const a = ((20 + j * 3.4) * Math.PI) / 180;
      d.set(Math.sin(x * 1.12), Math.sin(a) * Math.cos(x), Math.cos(a) * Math.cos(x * 0.9)).normalize();
      const p = d.clone().multiplyScalar(radioEn(cab, d) + 0.001 * k).add(cab.centro), u = (p.y - cab.yOjos) / k, az = (Math.atan2(Math.abs(d.x), d.z) * 180) / Math.PI;
      if (u < alturaLinea(h, az)) { if (pts.length) break; else continue; }
      pts.push({ p, d: d.clone() });
    }
    if (pts.length < 6) continue;
    // Las trenzas exteriores se juntan hacia la nuca y terminan escalonadas.
    for (let s = 0; s < 6; s++) {
      const q = pts[pts.length - 1];
      pts.push({ p: q.p.clone().add(new THREE.Vector3(-0.004 * x, -0.009 + 0.002 * Math.sin(i * 3.6), -0.003 - 0.005 * x * x).multiplyScalar(k)), d: q.d });
    }
    const b = t.pos.length / 3;
    pts.forEach(({ p, d: n }, j) => {
      tg.copy(pts[Math.min(j + 1, pts.length - 1)].p).sub(pts[Math.max(j - 1, 0)].p).normalize(); l.crossVectors(tg, n).normalize();
      const r = (0.0054 + 0.0009 * Math.sin(j * 2.1)) * k * (0.22 + 0.78 * suave(j, 0, 4)) * (1 - 0.65 * suave(j, pts.length - 6, pts.length - 1));
      for (let g = 0; g < caras; g++) {
        const a = (2 * Math.PI * g) / caras + 0.41 * j;
        o.copy(l).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a) * 0.8);
        t.pos.push(p.x + o.x * r, p.y + o.y * r, p.z + o.z * r); o.normalize(); t.nor.push(o.x, o.y, o.z);
        t.uv.push(0.06 + (0.16 * g) / caras, 0.22 + 0.10 * (j % 2));
        const s = 0.5 + 0.5 * suave(Math.sin(a) + 0.5 * Math.sin(j * 2.1), -0.6, 1); t.col.push(s, s, s);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let g = 0; g < caras; g++) {
      const a = b + j * caras + g, e = b + j * caras + ((g + 1) % caras);
      t.idx.push(a, e, e + caras, a, e + caras, a + caras);
    }
  }
}

/** Mechones que comparten una curva de la raya hacia la sien. En el pelo rizado
 * giran alrededor de la guía y en el liso se abren en dos ondas a cada lado.
 * La silueta se conserva al alejarse reduciendo las tiras de cada mechón. */
function ondular(t: Tiras, c: CortePelo, cab: MedidasCabeza, cerca: boolean, semilla: number) {
  const { raya, caida, radio, vueltas } = c.ondas!;
  const rizos = c.estilo === "rizos", k = cab.k;
  const grupos = 40, tiras = cerca ? 3 : 1, pasos = cerca ? (rizos ? 10 : 9) : 6;
  const d = new THREE.Vector3(), lateral = new THREE.Vector3(), tangente = new THREE.Vector3();
  for (let i = 0; i < grupos; i++) {
    const rnd = azar(semilla * 3571 + i * 983);
    const lado = i % 2 ? 1 : -1;
    const u = (Math.floor(i / 2) + rnd()) / (grupos / 2);
    const sien = suave(u, 0.46, 0.95), capa = rnd();
    const inicio = raya + lado * u * (rizos ? 1.56 : 0.62);
    const fin = raya * (1 - sien) + lado * (rizos ? 1.64 * u : 0.47 + 1.19 * u);
    const elevacion = 0.59 + capa * 0.68 - 0.23 * sien;
    const angulo = rnd() * Math.PI * 2;
    const caidaFinal = caida * (0.74 + 0.42 * rnd()) + (c.estilo === "atras" ? 0.012 : 0.035) * sien;
    const altura = c.linea - caidaFinal - (cab.centro.y - cab.yOjos) / k;
    const relieve = (0.012 + c.volumen * 0.028) * (0.65 + 0.40 * capa) * (1 - 0.60 * sien);
    for (let j = 0; j < tiras; j++) {
      const pts = [], nor = [], lados = [];
      const offset = (rnd() - 0.5) * 0.12, fase = angulo + (rnd() - 0.5) * 0.52;
      const amplitud = radio * (0.8 + rnd() * 0.4);
      for (let s = 0; s <= pasos; s++) {
        const f = s / pasos, arco = Math.sin(Math.PI * f), giro = fase + lado * f * vueltas * Math.PI * 2;
        const avance = 1 - (1 - f) ** (rizos ? 1.14 : 1.36);
        const curva = amplitud * suave(f, 0, 0.36);
        // El flequillo liso se abre hacia fuera y vuelve a subir sobre la sien.
        const barrido = rizos || c.estilo === "atras" ? f : f * f;
        const vuelta = rizos ? 0 : caida * 4 * suave(f, 0.74, 1);
        const az = inicio + (fin - inicio) * barrido + offset + curva * Math.cos(giro) * (rizos ? 11 : 4);
        const el = elevacion + (altura / 0.113 - elevacion) * avance + curva * Math.sin(giro) * 8 + vuelta;
        d.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
        const alza = relieve * (arco + 0.24 * f) * (cerca ? 1 : 0.82) + curva * Math.cos(giro) * 0.52 - 0.003 * (1 - f);
        const r = radioEn(cab, d) + k * alza;
        pts.push(d.clone().multiplyScalar(r).add(cab.centro));
        nor.push(d.clone());
      }
      for (let s = 0; s <= pasos; s++) {
        tangente.subVectors(pts[Math.min(pasos, s + 1)], pts[Math.max(0, s - 1)]);
        lateral.crossVectors(tangente, nor[s]).normalize();
        // Evitar que las dos orillas de la tira se crucen al volver el rizo.
        if (s && lateral.dot(lados[s - 1]) < 0) lateral.negate();
        lados.push(lateral.clone());
      }
      tira(t, pts, lados, nor, (cerca ? 0.021 : 0.037) * k, 0.71 + rnd() * 0.43, i % 4);
    }
  }
}

/** Malla del pelo en coordenadas de la cabeza en reposo (null si el corte no lleva mechones). */
export function generaPelo(c: CortePelo, cab: MedidasCabeza, cerca: boolean, semilla: number): THREE.BufferGeometry | null {
  // con los lados casi al cero, los mechones quedaban en puntitos sueltos: ahí basta la raíz pintada
  if (c.estilo === "rapado" || c.estilo === "calvo" || (c.estilo === "corona" && c.largo < 0.008)) return null;
  const t: Tiras = { pos: [], nor: [], uv: [], col: [], idx: [] }, k = cab.k, rnd = azar(semilla * 7919 + 17);
  const normal = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.0;
  if (c.estilo === "trenzas") trenzas(t, c, cab, cerca ? 11 : 8, cerca ? 5 : 3);
  else {
    const h = lineaPelo(c), corta = c.largo < 0.03 && c.estilo !== "corona";
    // Reservar parte del presupuesto de la base para la capa ondulada.
    const total = c.ondas ? (cerca ? 1110 : 320) : cerca ? (corta ? 2400 : 1500) : 380;
    const segs = cerca ? (!corta && (c.rizo || c.largo > 0.05) ? 5 : 3) : c.ondas ? 3 : 2;
    const ancho0 = (cerca ? 0.011 : c.ondas ? 0.028 : 0.021) * k;
    const d = new THREE.Vector3(), q = new THREE.Vector3(), dir = new THREE.Vector3(), tan = new THREE.Vector3(), n = new THREE.Vector3(), ruido = new THREE.Vector3(), lado = new THREE.Vector3(), rel = new THREE.Vector3();
    for (let i = 0; i < total; i++) {
      // reparto uniforme de direcciones (espiral de Fibonacci), con algo de desorden
      const y = 1 - (2 * (i + 0.5)) / total, r = Math.sqrt(1 - y * y), a = i * 2.399963 + normal() * 0.03;
      d.set(Math.cos(a) * r, y + normal() * 0.012, Math.sin(a) * r).normalize();
      q.copy(d).multiplyScalar(radioEn(cab, d)).add(cab.centro);
      const u = (q.y - cab.yOjos) / k, az = (Math.atan2(Math.abs(q.x), q.z - cab.centro.z) * 180) / Math.PI, borde = u - alturaLinea(h, az);
      if (borde < rnd() * 0.004 - 0.001 || (c.estilo === "corona" && u > TECHO_CORONA - rnd() * 0.008)) continue;
      const arriba = suave(d.y, 0.18, 0.62), detras = suave(az, 112, 150) * (1 - arriba), frente = suave(d.z, 0.35, 0.75) * suave(d.y, 0.2, 0.5);
      if (c.densidad && rnd() < arriba * (1 - c.densidad)) continue;
      let largo = c.lados + (c.largo - c.lados) * arriba;
      largo += (c.nuca - largo) * detras;
      // en el borde nacen mechones más cortos y finos: la línea no queda a tijera
      const fino = 0.45 + 0.55 * suave(borde, 0, 0.014);
      // En la malla de lejos las tiras están más separadas. Cubrir la raíz con las
      // vecinas evitando que las patillas se vean como escamas aisladas.
      if (!cerca) largo = Math.max(largo, 0.024 * fino);
      largo *= k * (c.flequillo && frente > 0.3 ? 0.5 + rnd() * 0.75 : 0.84 + rnd() * 0.3) * (c.flequillo && frente > 0.3 ? 1 : 0.6 + 0.4 * suave(borde, 0, 0.012));
      // De lejos la guía conserva el volumen. Las tiras cortas cierran la base
      // sin sobresalir en picos cuando hay pocos segmentos para seguir un rizo.
      if (!cerca && c.ondas) largo = Math.min(largo, 0.035 * k);
      const alza = c.volumen * (c.estilo === "tupe" ? 0.55 + 0.52 * frente : 1) * (1 - 0.55 * (1 - arriba));
      ruido.set(normal(), normal(), normal()).multiplyScalar(c.estilo === "recogido" ? 0.03 : 0.10);
      const pts = [], lados = [], nor = [], fase = rnd() * 6.283, ancho = Math.min(ancho0, cerca ? largo * 0.62 + 0.002 * k : 9) * (0.8 + rnd() * 0.4) * fino;
      q.addScaledVector(d, (cerca ? -0.0012 : -0.003) * k);
      n.copy(d);
      peine(c, rel.copy(q).sub(cab.centro).divideScalar(k), tan); tan.addScaledVector(n, -tan.dot(n));
      dir.copy(n).multiplyScalar(0.12 + alza).add(tan.normalize()).add(ruido).normalize();
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        n.copy(q).sub(cab.centro).normalize();
        lado.crossVectors(dir, n); if (lado.lengthSq() < 1e-6) lado.set(1, 0, 0); lado.normalize();
        pts.push(q.clone()); lados.push(lado.clone()); nor.push(n.clone().addScaledVector(dir, 0.12).normalize());
        peine(c, rel.copy(q).sub(cab.centro).divideScalar(k), tan); tan.addScaledVector(n, -tan.dot(n)); if (tan.lengthSq() > 1e-6) tan.normalize();
        dir.multiplyScalar(0.55).addScaledVector(n, alza * (1 - f) * 0.45).addScaledVector(tan, 0.6).addScaledVector(ruido, 0.3);
        dir.y -= (0.10 + 0.25 * (1 - c.volumen) + (c.estilo === "melena" ? 0.25 : 0)) * (0.3 + f) * 0.6;
        dir.normalize();
        if (c.rizo) { const g = fase + f * 10; dir.addScaledVector(lado, Math.cos(g) * c.rizo).addScaledVector(n, Math.sin(g) * c.rizo).normalize(); }
        else dir.addScaledVector(lado, Math.sin(fase + f * 5) * 0.08).normalize();
        // La punta se curva hacia el cráneo en vez de continuar recta fuera del peinado.
        if (c.estilo !== "rizos") dir.addScaledVector(n, -0.54 * f * f).normalize();
        q.addScaledVector(dir, largo / segs);
        // apoyado en el cráneo, nunca por dentro; cada mechón a su altura, para que haya capas
        n.copy(q).sub(cab.centro); const lejos = n.length(); n.divideScalar(lejos);
        const minimo = radioEn(cab, n) + (0.0008 + 0.0055 * alza + 0.0022 * ((i * 0.618) % 1)) * k;
        // ni por encima de lo que da su volumen: el pelo peinado hacia atrás no se queda de punta
        const maximo = minimo + 0.003 * k + alza * largo * (c.ondas && c.estilo === "rizos" ? 0.51 : 0.95);
        if (lejos < minimo) q.copy(cab.centro).addScaledVector(n, minimo);
        else if (lejos > maximo) q.copy(cab.centro).addScaledVector(n, maximo);
      }
      const cana = c.canas && rnd() < c.canas * (1 - arriba * 0.65) ? 1.85 : 1;
      tira(t, pts, lados, nor, ancho, cana * (0.84 + rnd() * 0.16), Math.floor(rnd() * 4));
    }
    if (c.ondas) ondular(t, c, cab, cerca, semilla);
    if (c.estilo === "recogido") {
      const C = new THREE.Vector3(0, 0.040, -0.128).multiplyScalar(k).add(cab.centro), R = 0.034 * k, U = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3();
      for (let i = 0; i < (cerca ? 70 : 20); i++) {
        E.set(normal(), normal(), normal() + 1.6).normalize(); U.set(E.y, -E.x, 0.01).normalize(); W.crossVectors(E, U);
        const a0 = rnd() * 6.283, hh = rnd() * 1.5 - 0.75, r = R * (0.86 + rnd() * 0.2), pts = [], lados = [], nor = [];
        for (let s = 0; s < 7; s++) { const a = a0 + s * 0.42, m = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(W, Math.sin(a)).multiplyScalar(Math.sqrt(1 - hh * hh)).addScaledVector(E, hh); pts.push(C.clone().addScaledVector(m, r)); nor.push(m.normalize()); lados.push(E.clone()); }
        tira(t, pts, lados, nor, (cerca ? 0.018 : 0.034) * k, 0.85 + rnd() * 0.15, Math.floor(rnd() * 4));
      }
    }
  }
  if (!t.idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(t.nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(t.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(t.col, 3));
  g.setIndex(t.idx);
  return g;
}

// ------------------------------------------------------------------ material
let mechones: THREE.CanvasTexture | null = null;
/** Cuatro columnas de mechones finos: nacen a distinta altura y acaban en punta. Se dibuja una vez. */
function texturaMechones(): THREE.CanvasTexture {
  if (mechones) return mechones;
  const px = 1024, cv = document.createElement("canvas"), rnd = azar(5);
  cv.width = cv.height = px;
  const g = cv.getContext("2d")!, w = px / 4;
  g.lineCap = "round";
  // un fondo muy transparente del mismo gris, para que al reducir no salgan bordes negros
  g.fillStyle = "rgba(150,150,150,0.004)"; g.fillRect(0, 0, px, px);
  for (let c = 0; c < 4; c++) for (let i = 0; i < [62, 50, 40, 56][c]; i++) {
    const u0 = 0.08 + rnd() * 0.84, u1 = 0.5 + (u0 - 0.5) * (0.35 + rnd() * 0.65) + (rnd() - 0.5) * 0.08, nace = rnd() * 0.16, muere = 0.62 + rnd() * 0.36, onda = rnd() * 0.02, fase = rnd() * 6.28;
    const gris = Math.round(140 + rnd() * 95), gordo = 2.2 + rnd() * 3.6;
    g.strokeStyle = `rgb(${gris},${gris},${gris})`;
    for (let s = 0; s < 22; s++) {
      const P = (t: number) => [w * (c + u0 + (u1 - u0) * t + onda * Math.sin(fase + 7 * t)), px * (1 - nace - t * (muere - nace))] as const, a = s / 22, b = (s + 1) / 22;
      g.lineWidth = Math.max(0.5, gordo * Math.min(1, 0.08 + a * 3.4) * (1 - a ** 2.4));
      g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke();
    }
  }
  mechones = new THREE.CanvasTexture(cv);
  mechones.colorSpace = THREE.SRGBColorSpace;
  mechones.anisotropy = 4;
  return mechones;
}

/** Color del pelo de una cabeza: lo comparten los mechones y la sombra de la raíz. */
export type TintePelo = { value: THREE.Color };
/** Material de los mechones. `fleco`: la segunda pasada, solo las puntas finas, fundidas con lo de detrás. */
export function materialMechones(tinte: TintePelo, fleco: boolean, cerca: boolean, techo: { value: number }, ondas = false): THREE.MeshStandardMaterial {
  // De lejos hay una sola pasada. Fundir también la raíz en ella: un recorte duro
  // separaba las puntas del cuero cabelludo en los mechones de dos segmentos.
  const fundir = fleco || !cerca;
  const mat = new THREE.MeshStandardMaterial({ map: texturaMechones(), vertexColors: true, side: THREE.DoubleSide, roughness: 0.79, metalness: 0, envMapIntensity: 0.5,
    alphaTest: fundir ? 0.04 : 0.45, transparent: fundir, depthWrite: !fleco });
  mat.name = "Mat_Pelo_tiras";
  // El fleco ya recorre ambas caras y se ilumina con la normal exterior en las dos.
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTinte = tinte;
    // De lejos una sola tira representa tres superpuestas.
    sh.uniforms.uCapas = { value: !cerca && ondas ? 3 : 1 };
    // con gorra, solo asoma el pelo de los lados y la nuca
    sh.uniforms.uTechoGorra = techo;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vAlto;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlto = position.y;");
    // Las dos caras de cada tira comparten la normal del cráneo. Invertirla por detrás
    // producía rectángulos negros entre las mechas iluminadas.
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal *= faceDirection;")
      .replace("#include <common>", "#include <common>\nuniform vec3 uTinte; uniform float uTechoGorra, uCapas; varying float vAlto;")
      .replace("#include <color_fragment>", `
        if (vAlto > uTechoGorra) discard;
        if (uCapas > 1.0) {
          float hueco = 1.0 - diffuseColor.a;
          diffuseColor.a = 1.0 - hueco * hueco * hueco;
        }
        float hebra = diffuseColor.r;
        diffuseColor.rgb = uTinte * mix(0.66, 1.32, smoothstep(0.22, 0.80, hebra)) * mix(0.52, 1.0, vColor.r);`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        reflectedLight.directSpecular *= 0.34;
        reflectedLight.indirectSpecular *= 0.45;
        #if NUM_DIR_LIGHTS > 0
        {
          // brillo alargado a lo largo del mechón (Kajiya-Kay), con la luz principal
          vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition); vec2 dtx = dFdx(vMapUv), dty = dFdy(vMapUv);
          vec3 T = dpy * dtx.x - dpx * dty.x; float lt = length(T);
          if (lt > 1e-9) {
            T = normalize(T / lt + normal * (hebra - 0.6) * 0.35);
            vec3 L = directionalLights[0].direction, H = normalize(L + normalize(vViewPosition));
            float th = dot(T, H), s = sqrt(max(0.0, 1.0 - th * th));
            float luz = smoothstep(-0.1, 0.5, dot(normal, L)) * vColor.r;
            reflectedLight.directSpecular += directionalLights[0].color * luz * (pow(s, 70.0) * 0.009 + pow(s, 18.0) * uTinte * 0.20);
          }
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => "mechones_v2";
  return mat;
}
