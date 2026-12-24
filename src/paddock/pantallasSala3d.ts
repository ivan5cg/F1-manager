// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Pantallas de las salas cerradas: el mundial, el circuito, la vuelta y tu equipo, en un solo atlas de textura (una
// textura y un material por sala). Las piezas de Blender traen las UV a escala del mundo, así que cada pantalla enseñaba
// un trozo ampliado de la imagen: aquí se le da a cada una su recuadro entero.
import * as THREE from "three";
import { BRANDS, FONT } from "../ui/livery";
import { pintarPantallaCrono, type InfoPantallaCrono } from "./pantallas3d";

export interface InfoPantallasSala {
  equipo: { nombre: string; color: string; color2?: string };
  /** Datos del gran premio y del mundial. Sin ellos (escenas de fuera de temporada) todas enseñan el equipo. */
  crono?: InfoPantallaCrono;
  /** Nombre del gran premio, si no hay `crono`. */
  gp?: string;
  /** Trazado del circuito [x, y] en metros. */
  trazado?: number[][];
}

const ANCHO = 512, ALTO = 288, COLS = 2, FILAS = 3;
type Contenido = "crono" | "pilotos" | "circuito" | "vuelta" | "equipo" | "marcas";
const CELDAS: Contenido[] = ["crono", "pilotos", "circuito", "vuelta", "equipo", "marcas"];

/** Qué se ve en cada pantalla de la sala, en orden y repitiendo. */
const POR_SALA: Record<string, Contenido[]> = {
  garaje: ["vuelta", "crono", "circuito"],
  oficina_tecnica: ["vuelta", "circuito", "equipo"],
  direccion_carrera: ["circuito", "crono", "vuelta", "pilotos"],
  sala_prensa: ["crono", "circuito"],
  hospitality_baja: ["equipo", "crono", "circuito"],
  hospitality_terraza: ["pilotos", "equipo"],
  fabrica: ["vuelta", "circuito", "equipo"],
  zona_mixta: ["circuito", "equipo"],
  gala: ["marcas"],
  mercado: ["equipo"],
  presentacion: ["equipo"],
};

type Ctx = CanvasRenderingContext2D;
const fondo = (g: Ctx) => { g.fillStyle = "#070b12"; g.fillRect(0, 0, ANCHO, ALTO); };
const cabecera = (g: Ctx, titulo: string, color: string) => {
  fondo(g);
  g.fillStyle = color; g.fillRect(0, 0, ANCHO, 8);
  g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; g.font = `900 24px ${FONT}`;
  g.fillText(titulo.toUpperCase(), 18, 32, ANCHO - 36);
};

function pintaEquipo(g: Ctx, e: InfoPantallasSala["equipo"]) {
  g.fillStyle = e.color; g.fillRect(0, 0, ANCHO, ALTO);
  g.fillStyle = "rgba(0,0,0,.28)";
  g.beginPath(); g.moveTo(ANCHO * 0.62, 0); g.lineTo(ANCHO, 0); g.lineTo(ANCHO, ALTO); g.lineTo(ANCHO * 0.42, ALTO); g.fill();
  g.fillStyle = e.color2 ?? "#fff"; g.fillRect(0, ALTO - 26, ANCHO, 10);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `italic 900 84px ${FONT}`;
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 12;
  g.fillText(e.nombre.toUpperCase(), ANCHO / 2, ALTO / 2 - 6, ANCHO - 60);
  g.shadowBlur = 0;
}

function pintaMarcas(g: Ctx) {
  g.fillStyle = "#e9edf2"; g.fillRect(0, 0, ANCHO, ALTO);
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = `italic 900 34px ${FONT}`;
  for (let i = 0; i < 12; i++) {
    const x = (i % 3) * 170 + 86, y = Math.floor(i / 3) * 72 + 36, [nombre, a, b] = BRANDS[(i * 5) % BRANDS.length];
    g.fillStyle = a; g.fillRect(x - 78, y - 28, 156, 56);
    g.fillStyle = b; g.fillText(nombre, x, y + 2, 140);
  }
}

/** Encaja el trazado en un recuadro y devuelve sus puntos en píxeles. */
function encaja(tr: number[][], x: number, y: number, w: number, h: number): [number, number][] {
  const xs = tr.map((p) => p[0]), ys = tr.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min(w / (x1 - x0 || 1), h / (y1 - y0 || 1));
  return tr.map((p) => [x + w / 2 + (p[0] - (x0 + x1) / 2) * k, y + h / 2 - (p[1] - (y0 + y1) / 2) * k]);
}

function pintaCircuito(g: Ctx, info: InfoPantallasSala) {
  cabecera(g, info.crono?.gp ?? info.gp ?? "Circuito", info.equipo.color);
  const pts = encaja(info.trazado!, 40, 56, ANCHO - 80, ALTO - 76);
  const traza = (color: string, ancho: number) => {
    g.strokeStyle = color; g.lineWidth = ancho; g.lineJoin = "round";
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  };
  traza("#2c3a55", 13); traza("#f4f6fa", 5);
  g.fillStyle = "#e10600"; g.beginPath(); g.arc(pts[0][0], pts[0][1], 8, 0, 7); g.fill();
}

/** Velocidad aproximada a lo largo de la vuelta, a partir del radio de cada curva y de lo que se puede acelerar y frenar. */
function velocidades(tr: number[][], n = 160): number[] {
  const p = Array.from({ length: n }, (_, i) => tr[Math.floor((i * tr.length) / n)]);
  const largo = tr.reduce((s, a, i) => { const b = tr[(i + 1) % tr.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0), ds = largo / n;
  const v = p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n];
    const giro = Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]));
    return Math.min(92, Math.max(17, Math.sqrt((34 * ds) / Math.max(1e-3, Math.abs(giro)))));
  });
  for (let i = 0; i < 2 * n; i++) { const a = i % n, b = (i + 1) % n; v[b] = Math.min(v[b], Math.sqrt(v[a] ** 2 + 2 * 9 * ds)); }
  for (let i = 2 * n; i > 0; i--) { const a = i % n, b = (i - 1) % n; v[b] = Math.min(v[b], Math.sqrt(v[a] ** 2 + 2 * 38 * ds)); }
  return v.map((x) => x * 3.6);
}

function pintaVuelta(g: Ctx, info: InfoPantallasSala) {
  cabecera(g, "Velocidad en una vuelta", info.equipo.color);
  const v = velocidades(info.trazado!), y = (k: number) => 268 - ((k - 50) / 300) * 200;
  g.font = `700 15px ${FONT}`; g.lineWidth = 1;
  for (const k of [100, 200, 300]) {
    g.strokeStyle = "rgba(150,180,220,.22)"; g.beginPath(); g.moveTo(52, y(k)); g.lineTo(ANCHO - 14, y(k)); g.stroke();
    g.fillStyle = "#9fb0c6"; g.fillText(String(k), 16, y(k));
  }
  g.strokeStyle = "#38d9ff"; g.lineWidth = 4; g.lineJoin = "round"; g.beginPath();
  v.forEach((k, i) => { const x = 52 + (i / (v.length - 1)) * (ANCHO - 66); if (i) g.lineTo(x, y(k)); else g.moveTo(x, y(k)); });
  g.stroke();
}

function pintaPilotos(g: Ctx, info: InfoPantallasSala) {
  cabecera(g, "Mundial de pilotos", info.equipo.color);
  info.crono!.pilotos!.slice(0, 5).forEach((p, i) => {
    const y = 56 + i * 45;
    g.fillStyle = "#1a2232"; g.fillRect(18, y, ANCHO - 36, 39);
    g.fillStyle = p.color; g.fillRect(18, y, 8, 39);
    g.font = `800 24px ${FONT}`; g.fillStyle = "#fff"; g.textAlign = "left";
    g.fillText(String(i + 1), 38, y + 21); g.fillText(p.nombre.toUpperCase(), 72, y + 21, 330);
    g.fillStyle = "#ffd84a"; g.textAlign = "right"; g.fillText(String(p.puntos), ANCHO - 30, y + 21);
  });
}

/** Cartel de la gala: su nombre en dorado con una copa. */
function pintaGala(g: Ctx, titulo: string) {
  const c = g.createLinearGradient(0, 0, 0, ALTO);
  c.addColorStop(0, "#1b2036"); c.addColorStop(1, "#090b14");
  g.fillStyle = c; g.fillRect(0, 0, ANCHO, ALTO);
  g.strokeStyle = "#c79a3e"; g.lineWidth = 5; g.strokeRect(14, 14, ANCHO - 28, ALTO - 28);
  g.textAlign = "center"; g.fillStyle = "#e7bd62";
  g.font = `64px ${FONT}`; g.fillText("🏆", ANCHO / 2, 108);
  g.font = `900 66px ${FONT}`; g.fillText(titulo.toUpperCase(), ANCHO / 2, 190);
  g.font = `700 24px ${FONT}`; g.fillStyle = "#f3ead6"; g.fillText("FIN DE TEMPORADA", ANCHO / 2, 232);
  g.textAlign = "left";
}

/** Lo que se puede pintar con los datos que hay; lo demás enseña el equipo. */
const disponible = (c: Contenido, info: InfoPantallasSala): boolean =>
  c === "equipo" || c === "marcas" ||
  (c === "circuito" || c === "vuelta" ? !!info.trazado?.length : !!info.crono && (c === "crono" || !!info.crono.pilotos?.length));

/** Separa las pantallas de una malla (cada una es una caja suelta) y pone a cada una el recuadro que le toca. */
function reparteUv(malla: THREE.Mesh, siguiente: () => Contenido): THREE.BufferGeometry {
  const g = malla.geometry.clone(), p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count;
  const padre = Array.from({ length: p.count }, (_, i) => i);
  const raiz = (i: number): number => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; };
  const porSitio = new Map<string, number>(), v = new THREE.Vector3();
  // los vértices de las distintas caras de una caja coinciden en las esquinas
  const mundo = Array.from({ length: p.count }, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(malla.matrixWorld).clone());
  mundo.forEach((q, i) => {
    const k = `${Math.round(q.x * 500)},${Math.round(q.y * 500)},${Math.round(q.z * 500)}`, j = porSitio.get(k);
    if (j === undefined) porSitio.set(k, i); else padre[raiz(i)] = raiz(j);
  });
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k));
    padre[raiz(b)] = raiz(a); padre[raiz(c)] = raiz(a);
  }
  const grupos = new Map<number, number[]>();
  for (let i = 0; i < p.count; i++) { const r = raiz(i); (grupos.get(r) ?? grupos.set(r, []).get(r)!).push(i); }
  const uv = new Float32Array(p.count * 2), nm = new THREE.Matrix3().getNormalMatrix(malla.matrixWorld), nor = g.attributes.normal;
  // de izquierda a derecha y de arriba abajo, para que el reparto no dependa del orden de la malla
  const cajas = [...grupos.values()].map((ids) => ({ ids, caja: new THREE.Box3().setFromPoints(ids.map((i) => mundo[i])) }))
    .sort((a, b) => b.caja.max.y - a.caja.max.y || a.caja.min.x - b.caja.min.x || a.caja.min.z - b.caja.min.z);
  for (const { ids, caja } of cajas) {
    const tam = caja.getSize(new THREE.Vector3()), porZ = tam.x < tam.z, celda = CELDAS.indexOf(siguiente());
    const u0 = (celda % COLS) / COLS, v0 = 1 - (Math.floor(celda / COLS) + 1) / FILAS;
    // en los rótulos muy alargados se recorta en vez de aplastar la imagen
    const aspecto = (porZ ? tam.z : tam.x) / (tam.y || 1) / (ANCHO / ALTO);
    const ku = aspecto < 0.6 ? aspecto : 1, kv = aspecto > 1.7 ? 1 / aspecto : 1;
    for (const i of ids) {
      const q = mundo[i], o = v.fromBufferAttribute(nor, i).applyMatrix3(nm);
      let a = porZ ? (q.z - caja.min.z) / (tam.z || 1) : (q.x - caja.min.x) / (tam.x || 1);
      if (porZ ? o.x > 0 : o.z < 0) a = 1 - a; // que se lea desde el lado al que mira la cara
      const b = (q.y - caja.min.y) / (tam.y || 1);
      uv[i * 2] = u0 + (0.5 + (a - 0.5) * 0.992 * ku) / COLS;
      uv[i * 2 + 1] = v0 + (0.5 + (b - 0.5) * 0.988 * kv) / FILAS;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Pinta las pantallas de `raiz`: materiales PANTALLA y, si `paneles`, también los rótulos en blanco. */
export function montarPantallasSala(raiz: THREE.Object3D, sala: string, info: InfoPantallasSala, paneles: boolean): { dispose(): void } {
  if (typeof document === "undefined") return { dispose() {} };
  const cv = document.createElement("canvas");
  cv.width = ANCHO * COLS; cv.height = ALTO * FILAS;
  const g = cv.getContext("2d");
  if (!g) return { dispose() {} };
  const pinta: Record<Contenido, () => void> = {
    crono: () => pintarPantallaCrono(g, ANCHO, ALTO, info.crono!),
    pilotos: () => pintaPilotos(g, info), circuito: () => pintaCircuito(g, info), vuelta: () => pintaVuelta(g, info),
    equipo: () => pintaEquipo(g, info.equipo), marcas: () => (sala === "gala" ? pintaGala(g, info.gp ?? "Gala") : pintaMarcas(g)),
  };
  const dibuja = () => CELDAS.forEach((c, i) => {
    g.save();
    g.beginPath(); g.rect((i % COLS) * ANCHO, Math.floor(i / COLS) * ALTO, ANCHO, ALTO); g.clip();
    g.translate((i % COLS) * ANCHO, Math.floor(i / COLS) * ALTO);
    pinta[disponible(c, info) ? c : "equipo"]();
    g.restore();
  });
  dibuja();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let vivo = true;
  void document.fonts?.load(`900 40px ${FONT}`).then(() => { if (vivo) { dibuja(); tex.needsUpdate = true; } }).catch(() => {});
  const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.95, roughness: 0.35 });
  mat.name = "PANTALLA_SALA";
  const lista = (POR_SALA[sala] ?? ["equipo", "marcas"]).filter((c) => disponible(c, info));
  let k = 0;
  const siguiente = () => lista[k++ % lista.length] ?? "equipo";
  const geos: THREE.BufferGeometry[] = [], mallas: THREE.Mesh[] = [];
  raiz.updateMatrixWorld(true);
  raiz.traverse((o) => {
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && m && !Array.isArray(m) && (m.name === "PANTALLA" || (paneles && m.name === "RÓTULO_1"))) mallas.push(o);
  });
  for (const o of mallas) { o.geometry = reparteUv(o, siguiente); o.material = mat; geos.push(o.geometry); }
  return { dispose() { vivo = false; for (const x of geos) x.dispose(); mat.dispose(); tex.dispose(); } };
}
