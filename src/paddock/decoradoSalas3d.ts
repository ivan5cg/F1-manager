// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Decorado de las salas del paddock por dentro: techos, suelos, paredes del equipo, vistas al exterior y muebles que
// llenan los huecos. Se construye en el juego con las herramientas de edificios3d.ts, encima de las piezas de
// scripts/blender/interiores.py, sin descargar nada. Los techos solo tienen la cara de abajo: con la cámara por encima no se
// ven. Lo que estorba el paso está también en `obstaculos` de data/interiores.json.
import * as THREE from "three";
import type { InteriorId } from "./interiores";
import { ALUMINIO, Atlas, BLANCO, BLANCO_LISO, CHAPA, GRAFITO, LAMAS, LISO, LONA, LOSA, LOSAS, MADERA, MOQUETA, NEGRO, NOGAL, Obra, PARQUE, TARIMA, VERDE, acabado, levanta, materialesObra, mueble, type Acabado, type EdificioMundo, type Punto } from "./edificios3d";

export interface EquipoDecorado { id: string; nombre: string; color: string; color2?: string }
export interface DecoradoSala {
  grupo: THREE.Group;
  /** Paneles que se añaden a la sala antes de repartir las pantallas: enseñan lo mismo que las demás. */
  pantallas: THREE.Mesh[];
  /** Sitios de más para la gente: nombre del ancla, x, z y hacia dónde mira. */
  sitios: { nombre: string; x: number; z: number; yaw: number }[];
  /** Coches del equipo que añade: sitio, hacia dónde miran y escala. */
  coches: { x: number; y: number; z: number; yaw: number; escala: number }[];
  /** Trozos de la pieza original que se quitan porque aquí se rehacen: [x0, y0, z0, x1, y1, z1]. */
  quitar: number[][];
  dispose(): void;
}

/** Medidas de cada sala por dentro: medio ancho, medio fondo y alto. */
export const MEDIDAS_SALA: Record<InteriorId | "zona_mixta" | "fabrica" | "gala" | "mercado" | "presentacion", [number, number, number]> = {
  garaje: [9.8, 7.28, 5.5], hospitality_baja: [8.8, 5.8, 3.6], hospitality_terraza: [8.95, 5.9, 3.2], oficina_tecnica: [6.8, 3.8, 3.0], sala_prensa: [7.8, 5.8, 4.0], direccion_carrera: [5.8, 4.8, 3.2],
  zona_mixta: [4.78, 3.28, 3.6], fabrica: [11.78, 7.78, 5.4], gala: [14.78, 9.78, 6.0], mercado: [7.78, 5.78, 3.4], presentacion: [11.78, 8.78, 7.0],
};
/** Taburetes de la barra del hospitality: los usan también los puestos de la gente (interiores.ts). */
export const TABURETES_BARRA = { x: [-6.7, -5.5, -4.3], z: -3.35, alto: 0.72 };
const TEXTOS = ["RUEDA DE PRENSA", "DIRECCIÓN DE CARRERA", "TELEMETRÍA", "BOX 1", "BOX 2", "DESARROLLO", "BIENVENIDOS", "SALIDA", "RECAMBIOS", "NEUMÁTICOS", "SILENCIO", "EN DIRECTO", "ZONA MIXTA"];
const TEXTOS_FABRICA = ["TÚNEL DE VIENTO", "BANCO DE MOTOR", "TALLER", "DIRECCIÓN TÉCNICA", "AUTOCLAVE"];
const TEXTOS_MERCADO = ["GRAN HOTEL", "BAR", "SALIDA"];
const TEXTOS_GALA = ["FIN DE TEMPORADA", "CAMPEONES", "BIENVENIDOS"];

type Lado = "fondo" | "frente" | "izq" | "der";
interface Ctx { o: Obra; techo: Obra; atlas: Atlas; e: EquipoDecorado; W: number; D: number; H: number; EQ: Acabado; EQL: Acabado; EQ2: Acabado; oscuro: Acabado; pantallas: THREE.Mesh[]; sitios: DecoradoSala["sitios"]; coches: DecoradoSala["coches"]; quitar: number[][]; vecinos: EquipoDecorado[]; gp: string }

/** Trabaja con una pared de frente: x a lo largo (hacia la derecha de quien la mira), y arriba y z hacia la sala. */
function enPared({ o, W, D }: Ctx, lado: Lado, haz: () => void) {
  const M0 = o.M.clone(), [x, z, g] = ({ fondo: [0, -D, 0], frente: [0, D, Math.PI], izq: [-W, 0, Math.PI / 2], der: [W, 0, -Math.PI / 2] } as Record<Lado, number[]>)[lado];
  o.M.multiply(new THREE.Matrix4().makeRotationY(g).setPosition(x, 0, z));
  haz();
  o.M.copy(M0);
}
/** Franja en diagonal pintada en una pared. */
const banda = (o: Obra, x: number, ancho: number, y0: number, y1: number, z: number, m: Acabado, sube = 0.7) =>
  o.solido.cara(o.M, [x, y0, z], [x + ancho, y0, z], [x + ancho + (y1 - y0) * sube, y1, z], [x + (y1 - y0) * sube, y1, z], m.c, [m.r, m.m, m.t]);
/** Paño del equipo: fondo oscuro, franjas y el nombre en grande con su luz. */
function mural({ o, atlas, e, EQ, EQL, EQ2, oscuro }: Ctx, w: number, h: number, x: number, y: number) {
  o.caja(w, h, 0.03, x, y, 0.02, oscuro, "f"); o.caja(w, 0.05, 0.05, x, y - 0.05, 0.03, EQL, "ft");
  const L = h * 0.7, a = x - w / 2, b = x + w / 2;
  banda(o, b - L - w * 0.16, w * 0.16, y, y + h, 0.04, EQ); banda(o, b - L - w * 0.21, w * 0.028, y, y + h, 0.041, EQ2); banda(o, a, w * 0.05, y, y + h, 0.04, EQL);
  o.nombreGrande(w * 0.5, h * 0.32, x - w * 0.14, y + h * 0.34, 0.055, e.nombre, atlas); o.foco(w * 0.96, 0.025, 0.03, x, y + h + 0.02, 0.05);
}
/** Ventana con el paddock al otro lado. */
function ventanal({ o }: Ctx, w: number, h: number, x: number, y: number, repisa = true) {
  const luz = (ww: number, hh: number, xx: number, yy: number, z: number, c: number[]) => o.luzFija.cara(o.M, [xx - ww / 2, yy, z], [xx + ww / 2, yy, z], [xx + ww / 2, yy + hh, z], [xx - ww / 2, yy + hh, z], new THREE.Color(...c), []);
  o.caja(w + 0.14, h + 0.14, 0.05, x, y - 0.07, 0.025, GRAFITO, "f");
  luz(w, h * 0.42, x, y + h * 0.58, 0.056, [0.20, 0.33, 0.52]); luz(w, h * 0.26, x, y + h * 0.32, 0.056, [0.34, 0.46, 0.58]); luz(w, h * 0.32, x, y, 0.056, [0.16, 0.16, 0.165]);
  const tonos = [[0.30, 0.31, 0.33], [0.34, 0.05, 0.05], [0.04, 0.10, 0.28], [0.36, 0.17, 0.02], [0.03, 0.22, 0.20], [0.28, 0.29, 0.30]];
  for (let k = 0, a = x - w / 2; a < x + w / 2 - 0.05; k++) { const an = Math.min(0.34 + 0.18 * ((k * 5) % 3), x + w / 2 - a), al = h * (0.16 + 0.05 * ((k * 7) % 4)); luz(an - 0.03, al, a + an / 2, y + h * 0.31, 0.058, tonos[(k * 5) % 6]); luz(an - 0.1, al * 0.22, a + an / 2, y + h * 0.31 + al * 0.45, 0.06, [0.42, 0.44, 0.44]); a += an; }
  for (let xx = x - w / 2 + 1.1; xx < x + w / 2 - 0.4; xx += 1.1) o.caja(0.05, h, 0.07, xx, y, 0.06, GRAFITO, "f"); o.caja(w, 0.05, 0.07, x, y + h * 0.72, 0.06, GRAFITO, "f"); // la pared de delante se quita con la cámara fuera: ahí la repisa se quedaría flotando
  if (repisa) o.caja(w + 0.2, 0.04, 0.2, x, y - 0.11, 0.1, BLANCO_LISO, "tf");
}
const suelo = (o: Obra, w: number, d: number, x: number, z: number, m: Acabado, y = 0.014) => o.caja(w, 0.001, d, x, y, z, m, "t");
/** Techo: solo la cara de abajo, con sus vigas y sus luces. */
function techoLiso({ techo: t, W, D, H }: Ctx, m: Acabado, x = 0, z = 0, w = W * 2 + 0.1, d = D * 2 + 0.1, y = H) { t.caja(w, 0.02, d, x, y, z, m, "b"); }
const luzTecho = (t: Obra, w: number, d: number, x: number, y: number, z: number, marco: Acabado = GRAFITO) => { t.caja(w + 0.1, 0.05, d + 0.1, x, y - 0.03, z, marco, "b"); t.luzFija.cara(t.M, [x - w / 2, y - 0.035, z - d / 2], [x + w / 2, y - 0.035, z - d / 2], [x + w / 2, y - 0.035, z + d / 2], [x - w / 2, y - 0.035, z + d / 2], new THREE.Color(0.95, 0.93, 0.88), []); };
/** Lámpara colgada. */
const colgante = (o: Obra, x: number, z: number, y: number, H: number, m: Acabado) => { o.redondo(0.008, 0.008, H - y, x, y, z, NEGRO, 4, false); o.redondo(0.16, 0.05, 0.17, x, y, z, m, 10); o.foco(0.1, 0.02, 0.1, x, y - 0.01, z); };
/** Un panel más para las pantallas de la sala, en la pared o en una mesa. */
function pantalla(c: Ctx, w: number, h: number, x: number, y: number, z: number, giro: number) {
  const g = new THREE.BoxGeometry(w, h, 0.004), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: "PANTALLA" }));
  m.applyMatrix4(c.o.M.clone().multiply(new THREE.Matrix4().makeRotationY(giro).setPosition(x, y, z)));
  c.pantallas.push(m);
}
const RESINA = acabado("#b4b9bc", 0.55), ROBLE = acabado("#a98058", 0.5, 0, MADERA), CIELO_RASO = acabado("#cfd2d3", 0.9, 0, LOSA), TECHO_NEGRO = acabado("#1d2024", 0.9), ACUSTICO = acabado("#3a4049", 0.95, 0, CHAPA);

function garaje(c: Ctx) {
  const { o, techo: t, atlas, e, EQ, EQL, EQ2, oscuro, W, H } = c;
  techoLiso(c, TECHO_NEGRO); for (let x = -8; x <= 8; x += 2) t.caja(0.12, 0.16, 14.6, x, H - 0.16, 0, GRAFITO, "b");
  for (const x of [-5, 5]) { for (const d of [-1.5, 1.5]) luzTecho(t, 0.18, 6.4, x + d, H - 0.18, 1.5); for (const z of [-1.7, 4.7]) luzTecho(t, 3.0, 0.18, x, H - 0.18, z); } for (const z of [-5.2, 0.2, 5.6]) luzTecho(t, 0.22, 1.8, 0, H - 0.18, z);
  // suelo de resina con calles pintadas, aviso en el portón y el nombre del equipo
  suelo(o, 19.2, 14.2, 0, 0, RESINA, 0.004); for (const x of [-2.6, 2.6]) suelo(o, 0.09, 11.8, x, 0.9, EQL, 0.0055); suelo(o, 5.2, 0.09, 0, -5.0, EQL, 0.0055);
  for (let k = 0; k < 20; k++) o.solido.cara(o.M, [-8 + k * 0.8, 0.006, 6.98], [-7.6 + k * 0.8, 0.006, 6.98], [-7.3 + k * 0.8, 0.006, 6.66], [-7.7 + k * 0.8, 0.006, 6.66], new THREE.Color(k % 2 ? "#1a1c1f" : "#d9b41f"), [0.7, 0, LISO]);
  const nombreSuelo = (x: number, z: number, w: number, h: number) => { const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).setPosition(x, 0.009, z)); o.nombreGrande(w, h, 0, 0, 0, e.nombre, atlas); o.M.copy(M0); };
  // se lee al entrar desde el paddock
  suelo(o, 4.4, 1.5, 0, -2.6, oscuro, 0.006); suelo(o, 4.4, 0.07, 0, -3.36, EQL, 0.007); nombreSuelo(0, -3.1, 4.0, 1.0);
  // paredes: zócalo oscuro, friso con el nombre y paneles; sin tapar estanterías ni armarios
  for (const l of ["izq", "der"] as const) enPared(c, l, () => {
    o.caja(14.4, 1.25, 0.02, 0, 0, 0.012, oscuro, "f"); o.caja(14.4, 0.06, 0.03, 0, 1.25, 0.016, EQL, "ft"); o.caja(14.4, 1.15, 0.02, 0, 4.3, 0.012, oscuro, "f"); o.caja(14.4, 0.07, 0.04, 0, 4.24, 0.02, EQL, "ft"); o.foco(14.2, 0.03, 0.03, 0, 4.2, 0.04);
    o.nombreGrande(6.5, 0.8, l === "izq" ? -1 : 1, 4.46, 0.03, e.nombre, atlas); for (const x of [-6.2, 5.2]) { banda(o, x, 0.5, 4.32, 5.44, 0.026, EQ); banda(o, x + 0.62, 0.1, 4.32, 5.44, 0.026, EQ2); }
    const s = l === "izq" ? 1 : -1;
    for (const [x, tx] of [[s * 5.6, "NEUMÁTICOS"], [s * -5.6, l === "izq" ? "BOX 1" : "BOX 2"]] as [number, string][]) { o.caja(1.7, 0.42, 0.03, x, 2.75, 0.02, EQL, "f"); o.cartel(1.55, 0.39, x, 2.765, 0.045, atlas.chico(tx)); }
  });
  enPared(c, "fondo", () => { o.nombreGrande(7.2, 0.72, 0, 3.64, 0.1, e.nombre, atlas); for (const s of [-1, 1]) { o.caja(5.4, 1.5, 0.02, s * 6.9, 3.9, 0.012, oscuro, "f"); banda(o, s * 6.9 - 1.2, 0.8, 3.9, 5.4, 0.03, EQ); banda(o, s * 6.9 - 0.2, 0.14, 3.9, 5.4, 0.03, EQ2); } o.caja(2.0, 0.36, 0.03, 6.2, 3.3, 0.05, EQL, "f"); o.cartel(1.4, 0.35, 6.2, 3.3, 0.07, atlas.chico("RECAMBIOS")); });
  // brazos con mangueras de aire y luces de trabajo junto a cada coche
  for (const x of [-5, 5]) for (const s of [-1, 1]) { o.viga([x + s * 1.9, 4.9, -0.6], [x + s * 1.9, 3.0, -0.4], 0.035, GRAFITO); o.redondo(0.16, 0.16, 0.12, x + s * 1.9, 2.9, -0.4, EQL, 12); o.viga([x + s * 1.9, 2.9, -0.4], [x + s * 1.95, 1.55, -0.3], 0.022, EQ2); o.caja(0.07, 0.2, 0.12, x + s * 1.95, 1.36, -0.3, NEGRO); }
  // extintor y baúles contra la pared derecha del fondo
  o.redondo(0.08, 0.08, 0.5, 9.55, 0.1, 5.9, acabado("#c21a1f", 0.35), 10); for (let k = 0; k < 2; k++) { o.caja(0.9, 0.62, 0.7, 9.2, 0.06 + k * 0.66, 6.6, k ? EQL : EQ); o.caja(0.94, 0.04, 0.74, 9.2, 0.68 + k * 0.66, 6.6, ALUMINIO); }
}

function hospitality(c: Ctx) {
  const { o, techo: t, atlas, e, EQL, EQ2, H } = c, tela = acabado(e.color, 0.8), gris = acabado("#8d9299", 0.9);
  techoLiso(c, CIELO_RASO); t.caja(6.4, 0.06, 5.0, -5.4, H - 0.1, -3.2, NOGAL, "b"); t.caja(5.6, 0.06, 4.4, 0.4, H - 0.1, 2.6, NOGAL, "b");
  for (const [x, z] of [[-7.4, 1.8], [-4.4, 1.8], [-1.6, -4.4], [1.6, -4.4], [6.2, -3.6], [6.4, 2.6], [-6.4, 4.4]]) luzTecho(t, 1.3, 0.16, x, H, z); for (const x of [-1.4, 0.4, 2.2]) luzTecho(t, 0.18, 3.6, x, H - 0.1, 2.6);
  // suelos: roble en la zona común, alfombra del equipo en la entrada y otra en cada salón
  suelo(o, 11.6, 7.4, -2.75, 1.75, ROBLE, 0.013); suelo(o, 2.2, 1.5, 0, 4.95, tela, 0.0145); suelo(o, 2.36, 0.06, 0, 4.17, EQ2, 0.0145);
  suelo(o, 3.6, 3.1, 6.55, 3.1, gris, 0.013); suelo(o, 3.6, 0.07, 6.55, 1.55, tela, 0.0145); suelo(o, 3.1, 2.6, -4.55, 3.7, gris, 0.0145); suelo(o, 3.1, 0.07, -4.55, 2.42, tela, 0.016);
  enPared(c, "fondo", () => { mural(c, 5.7, 2.5, 0.45, 0.55); o.caja(6.1, 0.45, 0.03, 0.45, 0, 0.02, NOGAL, "f"); });
  enPared(c, "izq", () => { // x local = -z de la sala: la barra queda a la derecha
    o.caja(3.4, 3.3, 0.03, 0.9, 0, 0.016, NOGAL, "f"); for (let k = 0; k < 3; k++) { o.caja(0.78, 1.05, 0.04, -0.15 + k * 1.05, 1.35, 0.035, NEGRO, "f"); o.cartel(0.7, 0.97, -0.15 + k * 1.05, 1.39, 0.06, atlas.pantalla("equipo"), 0.9); } o.foco(3.2, 0.025, 0.03, 0.9, 2.62, 0.05);
  });
  enPared(c, "der", () => { ventanal(c, 4.6, 1.75, 2.6, 0.95); });
  enPared(c, "frente", () => { for (const s of [-1, 1]) ventanal(c, 5.2, 2.1, s * 4.7, 0.65, false); o.caja(2.3, 0.44, 0.03, 0, 2.62, 0.02, EQL, "f"); o.cartel(1.7, 0.42, 0, 2.63, 0.04, atlas.chico("SALIDA")); });
  for (const [x, z] of [[-6, 0], [-2.5, -1.5], [1.5, 0.5]]) colgante(o, x, z, 2.35, H, acabado("#b08a4a", 0.35, 0.6)); for (let k = 0; k < 4; k++) colgante(o, -7 + k * 1.0, -3.9, 2.3, H, NEGRO);
  // sala de reuniones: moqueta, pared de nogal con la pantalla enmarcada en luz y pizarra con las estrategias
  suelo(o, 3.75, 4.65, 5.55, -3.42, acabado("#2f3743", 0.95, 0, MOQUETA), 0.013); suelo(o, 3.75, 0.07, 5.55, -1.16, EQL, 0.0145); luzTecho(t, 2.4, 0.2, 6.2, H, -3.6); luzTecho(t, 0.2, 2.6, 4.2, H, -3.6);
  enPared(c, "fondo", () => {
    o.caja(3.78, H, 0.02, 5.57, 0, 0.011, acabado("#7a5233", 0.45, 0, PARQUE), "f"); o.caja(3.78, 0.1, 0.03, 5.57, 0, 0.016, NEGRO, "ft"); o.caja(2.5, 1.65, 0.012, 5.7, 0.85, 0.026, c.oscuro, "f");
    for (const y of [0.85, 2.5]) o.foco(2.5, 0.02, 0.012, 5.7, y, 0.034); o.nombreGrande(1.5, 0.19, 5.7, 2.78, 0.03, e.nombre, atlas);
  });
  { const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(7.445, 0, -4.15)); // x local, a lo largo de la pared (hacia +z de la sala)
    o.caja(3.3, H, 0.012, 0, 0, 0.007, ACUSTICO, "f"); o.caja(3.3, 0.05, 0.02, 0, 0.8, 0.014, EQL, "ft");
    o.caja(2.3, 1.25, 0.02, 0, 1.0, 0.016, ALUMINIO); o.caja(2.22, 1.17, 0.004, 0, 1.04, 0.028, acabado("#eceff0", 0.25), "f"); o.caja(1.2, 0.03, 0.08, 0, 0.97, 0.06, ALUMINIO);
    const duro = acabado("#d9dde0", 0.6), medio = acabado("#e8b81f", 0.6), blando = acabado("#d02a26", 0.6), tinta = acabado("#25324a", 0.7), roja = acabado("#c0282d", 0.7);
    [[[0.42, medio], [0.62, duro], [0, duro]], [[0.3, blando], [0.4, medio], [0.34, duro]], [[0.55, duro], [0.26, medio], [0.23, blando]]].forEach((tandas, f) => { // tres planes de neumáticos
      const y = 1.92 - f * 0.17; let x = -0.72; o.caja(0.07, 0.07, 0.002, -0.9, y, 0.032, f ? tinta : roja, "f");
      for (const [w, m] of tandas as [number, Acabado][]) { if (!w) continue; o.caja(w - 0.012, 0.085, 0.002, x + w / 2, y - 0.005, 0.032, tinta, "f"); o.caja(w - 0.028, 0.069, 0.002, x + w / 2, y + 0.003, 0.034, m, "f"); x += w; }
    });
    for (let k = 0; k < 9; k++) { const x0 = -0.95 + k * 0.11, y = (n: number) => 1.18 + 0.14 * Math.abs(Math.sin(n * 0.9)) + 0.018 * n; o.viga([x0, y(k), 0.033], [x0 + 0.11, y(k + 1), 0.033], 0.008, roja); } o.caja(1.05, 0.008, 0.002, -0.45, 1.13, 0.032, tinta, "f"); o.caja(0.008, 0.42, 0.002, -0.97, 1.13, 0.032, tinta, "f");
    for (let k = 0; k < 5; k++) o.caja(0.62 - 0.13 * (k % 3), 0.014, 0.002, 0.62 - 0.065 * (k % 3), 1.42 - k * 0.075, 0.032, k === 2 ? roja : tinta, "f");
    o.M.copy(M0); }
  // en la mesa, dos portátiles abiertos y la jarra de agua
  for (const [x, z, g] of [[6.2, -4.02, Math.PI], [6.2, -3.2, 0]]) { const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeRotationY(g).setPosition(x, 0.765, z)); o.caja(0.32, 0.014, 0.22, 0, 0, 0, ALUMINIO); o.M.multiply(new THREE.Matrix4().makeRotationX(-0.32).setPosition(0, 0.012, -0.11)); o.caja(0.32, 0.21, 0.01, 0, 0, 0, GRAFITO); o.luzFija.cara(o.M, [-0.148, 0.012, 0.006], [0.148, 0.012, 0.006], [0.148, 0.198, 0.006], [-0.148, 0.198, 0.006], new THREE.Color(0.05, 0.16, 0.30), []); o.M.copy(M0); }
  // un taburete bajo cada uno de los que están sentados a la barra (la pieza solo trae los de los extremos, vacíos)
  for (const x of TABURETES_BARRA.x) { const z = TABURETES_BARRA.z, y = TABURETES_BARRA.alto; o.redondo(0.2, 0.2, 0.015, x, 0.013, z, ALUMINIO, 14); o.redondo(0.025, 0.025, y - 0.07, x, 0.02, z, ALUMINIO, 8, false); o.redondo(0.19, 0.19, 0.06, x, y - 0.06, z, NEGRO, 16); }
  // segundo salón: sofá con mesa baja, y jardinera que separa el rincón del otro
  mueble(o, 1, -4.55, 0.014, 4.72, tela);
  o.caja(1.1, 0.34, 0.6, -4.55, 0.014, 3.7, NOGAL); o.caja(1.14, 0.03, 0.64, -4.55, 0.35, 3.7, NEGRO); o.redondo(0.07, 0.09, 0.2, -4.75, 0.38, 3.7, EQ2, 8);
  o.caja(0.42, 0.55, 2.7, 4.05, 0, 3.2, GRAFITO); o.caja(0.34, 0.5, 2.6, 4.05, 0.5, 3.2, VERDE); o.caja(0.44, 0.04, 2.72, 4.05, 0.52, 3.2, EQL, "rlfa");
}

function terraza(c: Ctx) {
  const { o, techo: t, atlas, e, EQL, EQ2, H } = c, tela = acabado(e.color, 0.8);
  techoLiso(c, CIELO_RASO, 0, -3.25, 18, 5.5, H); t.caja(7.5, 0.06, 3.6, 0, H - 0.08, -3.4, NOGAL, "b"); for (const x of [-7, -4.6, 4.6, 7]) luzTecho(t, 0.18, 3.2, x, H, -3.3); for (const z of [-4.6, -2.2]) luzTecho(t, 5.6, 0.16, 0, H - 0.08, z);
  suelo(o, 17.4, 4.9, 0, -3.2, ROBLE, 0.013); suelo(o, 5.4, 2.9, 0, -3.2, acabado("#8d9299", 0.9, 0, MOQUETA), 0.0145); suelo(o, 17.8, 5.9, 0, 2.75, TARIMA, 0.006);
  o.M.setPosition(0, 0, -5.95); for (const s of [-1, 1]) { const x = s * 5.35; c.o.caja(5.6, 2.7, 0.02, x, 0.2, 0.012, acabado(new THREE.Color(e.color).multiplyScalar(0.1).addScalar(0.014), 0.4, 0.3, CHAPA), "f"); banda(o, x - 1.9, 0.9, 0.2, 2.9, 0.03, EQL); banda(o, x - 0.8, 0.14, 0.2, 2.9, 0.03, EQ2); o.nombreGrande(2.6, 0.5, x + 0.9, 0.75, 0.04, e.nombre, atlas); } o.M.identity();
  // guirnaldas entre la fachada y la barandilla, macetones y dos rincones de sofá junto a las mamparas
  for (const x of [-8.6, -4.3, 0, 4.3, 8.6]) { o.redondo(0.03, 0.03, 2.9, x, 1.0, 5.86, ALUMINIO, 6, false); for (let k = 1; k < 9; k++) { const f = k / 9; o.luzFija.cara(o.M, [x - 0.035, 3.2 + 0.7 * f - 0.5 * Math.sin(f * Math.PI), -0.4 + 6.2 * f], [x + 0.035, 3.2 + 0.7 * f - 0.5 * Math.sin(f * Math.PI), -0.4 + 6.2 * f], [x + 0.035, 3.28 + 0.7 * f - 0.5 * Math.sin(f * Math.PI), -0.4 + 6.2 * f], [x - 0.035, 3.28 + 0.7 * f - 0.5 * Math.sin(f * Math.PI), -0.4 + 6.2 * f], new THREE.Color(1, 0.8, 0.5), []); } o.viga([x, 3.2, -0.45], [x, 2.92, 2.6], 0.012, NEGRO); o.viga([x, 2.92, 2.6], [x, 3.88, 5.86], 0.012, NEGRO); }
  for (const s of [-1, 1]) { o.caja(0.5, 0.62, 0.5, s * 8.6, 0, 0.15, GRAFITO); o.caja(0.42, 0.8, 0.42, s * 8.6, 0.6, 0.15, VERDE); }
  for (const x of [-5, 5]) colgante(o, x, -3.2, 2.2, H, acabado("#b08a4a", 0.35, 0.6));
}

/** Plano enmarcado en una pared: el perfil del coche en azul. */
function plano(o: Obra, x: number) { o.caja(1.3, 0.92, 0.04, x, 1.35, 0.03, BLANCO_LISO, "f"); o.luzFija.cara(o.M, [x - 0.6, 1.4, 0.055], [x + 0.6, 1.4, 0.055], [x + 0.6, 2.22, 0.055], [x - 0.6, 2.22, 0.055], new THREE.Color(0.015, 0.07, 0.20), []);
      const P: [number, number][] = [[-0.5, 0.14], [-0.42, 0.2], [-0.2, 0.24], [-0.05, 0.36], [0.08, 0.36], [0.14, 0.44], [0.3, 0.34], [0.42, 0.28], [0.46, 0.5], [0.52, 0.5], [0.52, 0.14], [-0.5, 0.14]], rr = (cx: number) => Array.from({ length: 13 }, (_, k) => [cx + 0.1 * Math.cos((k / 6) * Math.PI), 0.2 + 0.1 * Math.sin((k / 6) * Math.PI)] as [number, number]);
      for (const linea of [P, rr(-0.32), rr(0.36)]) for (let k = 1; k < linea.length; k++) { const [a, b] = [linea[k - 1], linea[k]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * 0.005, ny = (dx / l) * 0.005, q = (p: number[], s: number): Punto => [x + p[0] + nx * s, 1.45 + p[1] + ny * s, 0.058]; o.luzFija.cara(o.M, q(a, -1), q(b, -1), q(b, 1), q(a, 1), new THREE.Color(0.5, 0.62, 0.75), []); } }
function oficina(c: Ctx) {
  const { o, techo: t, atlas, EQ, EQL, EQ2, oscuro, H } = c, moqueta = acabado("#4a5058", 0.95, 0, MOQUETA);
  techoLiso(c, CIELO_RASO); for (const x of [-4.6, -1.5, 1.6]) luzTecho(t, 0.22, 5.4, x, H, 0); luzTecho(t, 1.6, 0.22, 5.5, H, 2.0); t.caja(13.6, 0.1, 0.3, 0, H - 0.12, -3.5, EQL, "b");
  suelo(o, 10.2, 6.9, -1.55, 0, moqueta, 0.013); suelo(o, 2.6, 3.5, 5.45, 1.95, ROBLE, 0.013); suelo(o, 0.08, 6.9, -3.75, 0, EQL, 0.0145); suelo(o, 4.2, 2.6, -1.5, 0, acabado("#2c3138", 0.95, 0, MOQUETA), 0.0145);
  enPared(c, "fondo", () => { // mural entre la mesa de telemetría y la pantalla del túnel
    mural(c, 4.3, 1.75, -1.0, 0.6); o.caja(1.7, 0.42, 0.03, -5.0, 1.95, 0.02, EQL, "f"); o.cartel(1.55, 0.39, -5.0, 1.965, 0.04, atlas.chico("TELEMETRÍA"));
  });
  enPared(c, "izq", () => { o.caja(1.7, 0.42, 0.03, 0, 2.2, 0.03, EQL, "f"); o.cartel(1.55, 0.39, 0, 2.215, 0.05, atlas.chico("DESARROLLO")); o.caja(1.6, 1.1, 0.03, 2.7, 1.0, 0.02, NEGRO, "f"); pantalla(c, 1.5, 0.94, 2.7, 1.55, 0.045, 0); });
  enPared(c, "der", () => { // planos enmarcados: el perfil del coche en azul
    for (const x of [1.5, 3.1]) plano(o, x);
  });
  enPared(c, "frente", () => { ventanal(c, 2.6, 1.0, -1.9, 1.35, false); ventanal(c, 2.6, 1.0, 5.1, 1.35, false); });
  // peana con un alerón en pruebas, entre la mesa de planos y los puestos
  o.caja(1.7, 0.1, 0.8, 1.5, 0.013, 0.95, GRAFITO); o.caja(1.5, 0.7, 0.6, 1.5, 0.1, 0.95, oscuro); o.caja(1.54, 0.04, 0.64, 1.5, 0.8, 0.95, EQL); o.redondo(0.03, 0.03, 0.2, 1.2, 0.84, 0.95, ALUMINIO, 8, false); o.redondo(0.03, 0.03, 0.2, 1.8, 0.84, 0.95, ALUMINIO, 8, false);
  for (let k = 0; k < 4; k++) o.caja(1.42 - k * 0.06, 0.018, 0.13, 1.5, 1.02 + k * 0.055, 1.08 - k * 0.1, k % 2 ? EQ2 : EQ); for (const s of [-1, 1]) o.caja(0.02, 0.3, 0.52, 1.5 + s * 0.72, 0.96, 0.94, EQL); o.caja(0.16, 0.12, 0.5, 1.5, 1.06, 0.82, EQ);
}

function prensa(c: Ctx) {
  const { o, techo: t, atlas, H } = c, rojo = acabado("#b3121f", 0.5), azul = acabado("#2f3743", 0.95, 0, MOQUETA);
  techoLiso(c, TECHO_NEGRO); for (let x = -6; x <= 6; x += 3) for (let z = -3; z <= 4.5; z += 2.5) t.caja(2.3, 0.08, 1.5, x, H - 0.25, z, acabado("#30353c", 0.95), "b"); for (const x of [-4.5, -1.5, 1.5, 4.5]) luzTecho(t, 0.18, 8.2, x, H - 0.05, 0.6);
  suelo(o, 15, 8.9, 0, 1.2, azul, 0.013); suelo(o, 1.0, 6.4, 0, 0.6, rojo, 0.0145); suelo(o, 9.6, 0.9, 0, -2.75, rojo, 0.0145); suelo(o, 7.9, 2.4, 0, -4.6, ROBLE, 0.404);
  // paneles acústicos en los costados, con su línea roja y sus carteles
  for (const l of ["izq", "der"] as const) enPared(c, l, () => {
    const s = l === "izq" ? -1 : 1; o.caja(11.4, 0.05, 0.03, 0, 3.05, 0.03, rojo, "ft");
    for (let k = 0; k < 7; k++) { const x = -4.8 + k * 1.6; if (l === "izq" && x < -2.4) continue; o.caja(1.5, 2.1, 0.06, x, 0.85, 0.035, k % 2 ? ACUSTICO : acabado("#464d58", 0.95), "ftrl"); }
    o.caja(1.6, 0.4, 0.04, s * -4.6 * (l === "izq" ? 1 : -1), 3.2, 0.03, rojo, "f"); o.cartel(1.5, 0.375, s * -4.6 * (l === "izq" ? 1 : -1), 3.21, 0.055, atlas.chico("SILENCIO"));
  });
  // fondo del estrado: el gran premio, sin patrocinadores, y dos pantallas a los lados
  const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeTranslation(0, 0.4, -5.5));
  o.caja(5.9, 2.5, 0.02, 0, 0.1, -0.005, acabado("#141a24", 0.6), "f"); for (const [x, w, m] of [[-2.94, 0.36, rojo], [-2.5, 0.09, BLANCO_LISO]] as [number, number, Acabado][]) banda(o, x, w, 0.1, 2.6, 0.012, m, 0.2);
  o.nombreGrande(4.4, 0.62, 0.45, 1.75, 0.025, c.gp, atlas); o.cartel(2.0, 0.5, 0.45, 1.3, 0.025, atlas.chico("RUEDA DE PRENSA"), 0.75); o.foco(5.8, 0.03, 0.03, 0, 2.62, 0.03); o.M.copy(M0);
  enPared(c, "fondo", () => { o.caja(15.5, 3.6, 0.02, 0, 0.2, 0.012, ACUSTICO, "f"); for (const s of [-1, 1]) { o.caja(2.5, 1.5, 0.06, s * 5.6, 1.75, 0.05, NEGRO); pantalla(c, 2.4, 1.38, s * 5.6, 2.5, 0.09, 0); } });
  enPared(c, "frente", () => { o.caja(15.5, 2.4, 0.02, 0, 0.6, 0.012, ACUSTICO, "f"); o.caja(2.2, 0.44, 0.03, -5.5, 3.0, 0.03, rojo, "f"); o.cartel(1.7, 0.42, -5.5, 3.01, 0.05, atlas.chico("SALIDA")); o.caja(2.4, 0.5, 0.03, 1.5, 3.0, 0.03, rojo, "f"); o.cartel(1.9, 0.47, 1.5, 3.01, 0.05, atlas.chico("EN DIRECTO")); });
}

/** Silla de oficina que mira hacia -z (o hacia +z con `gira`); el asiento, a 0,53 m. */
function silla(o: Obra, x: number, z: number, tela: Acabado, gira = false) {
  const g = gira ? -1 : 1;
  o.caja(0.5, 0.09, 0.48, x, 0.44, z, NEGRO); o.caja(0.48, 0.62, 0.08, x, 0.56, z + g * 0.24, tela); o.redondo(0.03, 0.03, 0.34, x, 0.1, z, ALUMINIO, 6, false);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; o.viga([x, 0.09, z], [x + 0.28 * Math.sin(a), 0.05, z + 0.28 * Math.cos(a)], 0.035, NEGRO); }
}

function direccion(c: Ctx) {
  const { o, techo: t, atlas, H } = c, azul = acabado("#262d37", 0.95, 0, MOQUETA), rojo = acabado("#b3121f", 0.5), blanco = acabado("#c9cdd1", 0.35), neon = new THREE.Color(0.12, 0.42, 0.85);
  techoLiso(c, TECHO_NEGRO); for (const z of [-3.0, -0.2, 2.6]) luzTecho(t, 7.6, 0.14, 0, H - 0.02, z); for (const x of [-5.2, 5.2]) t.luzFija.cara(t.M, [x - 0.03, H - 0.06, -4.6], [x + 0.03, H - 0.06, -4.6], [x + 0.03, H - 0.06, 4.6], [x - 0.03, H - 0.06, 4.6], neon, []);
  suelo(o, 11.2, 9.2, 0, 0, azul, 0.013); suelo(o, 1.7, 5.4, 0, 1.9, acabado("#39424f", 0.95, 0, MOQUETA), 0.0145); for (const x of [-0.88, 0.88]) suelo(o, 0.05, 5.4, x, 1.9, rojo, 0.016);
  for (const l of ["izq", "der"] as const) enPared(c, l, () => { o.caja(9.4, 1.0, 0.02, 0, 0, 0.012, ACUSTICO, "f"); o.caja(9.4, 0.04, 0.03, 0, 1.0, 0.016, rojo, "ft"); o.caja(9.4, 0.5, 0.02, 0, 2.65, 0.012, ACUSTICO, "f"); });
  enPared(c, "izq", () => { o.caja(2.1, 1.32, 0.05, 1.9, 1.16, 0.03, NEGRO, "f"); pantalla(c, 2.0, 1.2, 1.9, 1.82, 0.06, 0); });
  enPared(c, "frente", () => { o.caja(11.4, 1.0, 0.02, 0, 0, 0.012, ACUSTICO, "f"); for (const s of [-1, 1]) ventanal(c, 3.4, 1.2, s * 3.4, 1.3, false); o.caja(3.3, 0.46, 0.03, 0, 2.62, 0.03, rojo, "f"); o.cartel(1.76, 0.44, 0, 2.63, 0.05, atlas.chico("DIRECCIÓN DE CARRERA")); });
  // segunda fila de operadores: dos mesas con tres monitores cada una, cara al muro de pantallas
  for (const x of [-2.9, 2.45]) {
    const w = 2.7; o.caja(w, 0.05, 0.8, x, 0.72, 1.15, blanco); o.caja(w, 0.68, 0.05, x, 0.04, 0.8, GRAFITO); for (const s of [-1, 1]) o.caja(0.06, 0.72, 0.76, x + s * (w / 2 - 0.03), 0, 1.15, GRAFITO); o.caja(w, 0.02, 0.02, x, 0.6, 0.77, rojo);
    for (let k = 0; k < 3; k++) { const mx = x - 0.88 + k * 0.88; o.caja(0.06, 0.2, 0.05, mx, 0.77, 0.98, NEGRO); o.caja(0.26, 0.02, 0.18, mx, 0.77, 0.98, NEGRO); o.caja(0.78, 0.46, 0.035, mx, 0.92, 0.98, NEGRO); pantalla(c, 0.73, 0.41, mx, 1.15, 1.0, 0); }
    for (const s of [-1, 1]) {
      const sx = x + s * 0.62, sz = 2.0; silla(o, sx, sz, acabado("#3b2023", 0.8));
      o.caja(0.44, 0.02, 0.15, sx, 0.77, 1.33, NEGRO); c.sitios.push({ nombre: `SITIO_comisario_op${c.sitios.length + 1}`, x: sx, z: sz, yaw: Math.PI });
    }
  }
}

/** Zona mixta: una carpa abierta al paddock, con el corralito de la prensa y la valla sin patrocinadores. */
function zonaMixta(c: Ctx) {
  const { o, techo: t, atlas, EQ, EQL, EQ2, oscuro, W, D, H } = c, azul = acabado("#2f3743", 0.95, 0, MOQUETA), pared = acabado("#d5d9dc", 0.8), rojo = acabado("#b3121f", 0.5);
  techoLiso(c, LONA); for (const x of [-3.6, -1.2, 1.2, 3.6]) t.caja(0.1, 0.14, D * 2, x, H - 0.14, 0, ALUMINIO, "brl"); for (const z of [-2.2, 1.6]) luzTecho(t, 7.4, 0.16, 0, H - 0.16, z);
  suelo(o, 9.5, 6.5, 0, 0, azul, 0.016); suelo(o, 7.4, 2.3, 0, -1.2, oscuro, 0.018); suelo(o, 7.4, 0.07, 0, -0.08, EQL, 0.0195); suelo(o, 2.2, 1.6, 0, 2.55, rojo, 0.018);
  // paredes: zócalo oscuro con su línea, y una pantalla donde la pieza llevaba un rótulo
  for (const l of ["izq", "der"] as const) enPared(c, l, () => {
    o.caja(D * 2, H, 0.02, 0, 0, 0.012, pared, "f"); o.caja(D * 2, 0.8, 0.03, 0, 0, 0.02, oscuro, "f"); o.caja(D * 2, 0.05, 0.04, 0, 0.8, 0.025, EQL, "ft");
    const x = l === "izq" ? 0.8 : -0.8; o.caja(2.74, 1.98, 0.13, x, 0.88, 0.07, NEGRO); pantalla(c, 2.6, 1.46, x, 1.86, 0.14, 0);
    o.caja(1.5, 0.36, 0.03, x, 3.0, 0.03, rojo, "f"); o.cartel(1.36, 0.34, x, 3.01, 0.05, atlas.chico(l === "izq" ? "ZONA MIXTA" : "EN DIRECTO"));
  });
  enPared(c, "fondo", () => { o.caja(W * 2, H, 0.02, 0, 0, 0.012, ACUSTICO, "f"); for (const s of [-1, 1]) { banda(o, s * 4.1 - 0.75, 0.5, 0.2, 3.4, 0.03, EQ, 0.25); banda(o, s * 4.1 - 0.1, 0.09, 0.2, 3.4, 0.03, EQ2, 0.25); } });
  // salida al paddock: marco del equipo y una ventana a cada lado
  enPared(c, "frente", () => {
    for (const s of [-1, 1]) { o.caja(W - 1.1, H, 0.02, s * (W + 1.1) / 2, 0, 0.012, pared, "f"); o.caja(W - 1.1, 0.8, 0.03, s * (W + 1.1) / 2, 0, 0.02, oscuro, "f"); ventanal(c, 2.7, 1.35, s * 3.0, 1.1, false); o.caja(0.12, 2.5, 0.1, s * 1.16, 0, 0.05, EQL, "frl"); }
    o.caja(2.44, H - 2.4, 0.02, 0, 2.4, 0.012, pared, "f"); o.caja(2.44, 0.12, 0.1, 0, 2.4, 0.05, EQL, "fb"); o.caja(1.8, 0.44, 0.03, 0, 2.8, 0.03, rojo, "f"); o.cartel(1.7, 0.42, 0, 2.81, 0.05, atlas.chico("SALIDA"));
  });
  // la valla lleva el gran premio por los dos lados
  o.caja(7.3, 0.78, 0.1, 0, 0.19, 0.12, oscuro); o.caja(7.32, 0.04, 0.11, 0, 0.97, 0.12, EQL);
  for (const g of [0, Math.PI]) { const M0 = o.M.clone(); o.M.multiply(new THREE.Matrix4().makeRotationY(g).setPosition(0, 0, g ? 0.062 : 0.178)); o.nombreGrande(2.9, 0.46, 0, 0.35, 0, c.gp, atlas); for (const s of [-1, 1]) o.cartel(1.7, 0.42, s * 2.55, 0.37, 0, atlas.chico("ZONA MIXTA"), 0.6); o.M.copy(M0); }
  // cajas de transporte de las teles junto a la pared
  for (const [x, z, k] of [[-4.4, 2.6, 0], [-4.4, 1.7, 1], [4.4, 2.6, 0]]) { o.caja(0.7, 0.5, 0.75, x, 0.06, z, k ? GRAFITO : NEGRO); o.caja(0.73, 0.04, 0.78, x, 0.36, z, ALUMINIO); }
}

/** La fábrica: túnel de viento con una maqueta, el coche del año al fondo, banco de motor, taller y dirección técnica. */
function fabrica(c: Ctx) {
  const { o, techo: t, atlas, EQ, EQL, EQ2, oscuro, W, D, H } = c, gris = acabado("#8b9198", 0.5, 0.3), claro = acabado("#d9dcde", 0.6), calle = acabado("#3a4048", 0.7), azul = acabado("#2f3743", 0.95, 0, MOQUETA), carbono = acabado("#16181b", 0.32, 0.3), aviso = acabado("#d9b41f", 0.6);
  const conM = (m: THREE.Matrix4, haz: () => void) => { const M0 = o.M.clone(); o.M.multiply(m); haz(); o.M.copy(M0); };
  const enSuelo = (t2: string, x: number, z: number, w = 2.8) => conM(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, 0.024, z), () => o.cartel(w, w / 4, 0, -w / 8, 0, atlas.chico(t2), 0.5));
  // cubierta de chapa con vigas y tiras de luz
  techoLiso(c, acabado("#a9aeb3", 0.8, 0, CHAPA)); for (let x = -10; x <= 10; x += 4) t.caja(0.22, 0.24, D * 2, x, H - 0.24, 0, GRAFITO, "b"); for (const z of [-6, -2.2, 2.2, 6]) for (const x of [-8, 0, 8]) luzTecho(t, 3.0, 0.24, x, H - 0.03, z);
  // suelo de resina, calles con sus líneas y el nombre de cada zona
  suelo(o, 23.5, 15.5, 0, 0, acabado("#b4b9bc", 0.55), 0.016); suelo(o, 2.6, 15.5, 0, 0, calle, 0.018); suelo(o, 23.5, 2.0, 0, 0, calle, 0.0185);
  for (const s of [-1, 1]) { for (const q of [-1, 1]) { suelo(o, 0.08, 6.7, s * 1.3, q * 4.4, EQL, 0.021); suelo(o, 10.4, 0.08, s * 6.5, q * 1.0, EQL, 0.021); } }
  enSuelo("TÚNEL DE VIENTO", -6.4, -0.5); enSuelo("TALLER", -6.4, 0.5); enSuelo("BANCO DE MOTOR", 6.8, -0.5); enSuelo("DIRECCIÓN TÉCNICA", 6.8, 0.5);
  // paredes: zócalo, línea del equipo y friso con el nombre
  for (const l of ["izq", "der", "fondo"] as const) enPared(c, l, () => {
    const w = (l === "fondo" ? W : D) * 2;
    // a la derecha, el zócalo se interrumpe en el puesto de pantallas de la dirección técnica
    for (const [a, b] of l === "der" ? [[-D, 3.1], [6.1, D]] : [[-w / 2, w / 2]]) { o.caja(b - a, 1.1, 0.02, (a + b) / 2, 0, 0.012, oscuro, "f"); o.caja(b - a, 0.06, 0.03, (a + b) / 2, 1.1, 0.016, EQL, "ft"); }
    o.caja(w, 1.2, 0.02, 0, 4.15, 0.012, oscuro, "f"); o.caja(w, 0.06, 0.03, 0, 4.1, 0.016, EQL, "ft");
    if (l !== "fondo") o.nombreGrande(6.4, 0.8, l === "izq" ? -3 : 3.2, 4.34, 0.03, c.e.nombre, atlas);
  });
  // el coche del año, al fondo del pasillo, sobre su tarima y con el mural detrás
  enPared(c, "fondo", () => mural(c, 4.1, 3.0, 0, 1.0));
  o.caja(2.7, 0.14, 6.0, 0, 0.016, -4.6, GRAFITO); o.caja(2.5, 0.01, 5.8, 0, 0.156, -4.6, carbono, "t"); for (const s of [-1, 1]) o.foco(0.03, 0.03, 5.9, s * 1.36, 0.07, -4.6); o.foco(2.7, 0.03, 0.03, 0, 0.07, -1.59);
  c.coches.push({ x: 0, y: 0.17, z: -4.6, yaw: 0, escala: 1 });
  for (const s of [-1, 1]) { o.redondo(0.12, 0.12, 0.03, s * 1.55, 0.016, -1.3, ALUMINIO, 12); o.redondo(0.02, 0.02, 0.95, s * 1.55, 0.04, -1.3, ALUMINIO, 8); } o.viga([-1.55, 0.95, -1.3], [0, 0.78, -1.3], 0.03, EQL); o.viga([0, 0.78, -1.3], [1.55, 0.95, -1.3], 0.03, EQL);

  // ---- túnel de viento: la pieza traía un bloque macizo; aquí es una cámara con ventana, ventilador, cinta y maqueta
  c.quitar.push([-11.3, 0.013, -7.1, -2.15, 3.7, -3.3]);
  for (const z of [-4.5, 0, 4.5]) c.quitar.push([-11.85, 4.6, z - 0.6, 11.85, 5.5, z + 0.6]); // cerchas: cruzaban por delante en la vista general
  const X0 = -11, X1 = -2.2, xc = (X0 + X1) / 2, L = X1 - X0;
  o.caja(L, 0.34, 3.7, xc, 0, -5.2, gris); o.caja(L, 0.3, 3.7, xc, 3.2, -5.2, gris); o.caja(L, 0.05, 3.72, xc, 3.5, -5.2, EQL, "rlfa"); o.caja(L, 2.9, 0.1, xc, 0.34, -7.0, claro, "f");
  for (const x of [X0 + 0.1, -8.7, -4.4, X1 - 0.1]) o.caja(0.16, 2.9, 0.16, x, 0.34, -3.44, GRAFITO); o.caja(L, 0.08, 0.2, xc, 0.34, -3.42, GRAFITO); o.caja(L, 0.12, 0.2, xc, 3.1, -3.42, GRAFITO);
  o.caja(0.12, 2.9, 3.5, X1 - 0.06, 0.34, -5.2, gris, "rl"); o.caja(0.04, 0.6, 3.6, X1 + 0.01, 1.5, -5.2, oscuro, "r"); conM(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(X1 + 0.04, 0, -5.2), () => o.cartel(2.2, 0.55, 0, 1.52, 0, atlas.chico("TÚNEL DE VIENTO")));
  for (let k = 0; k < 6; k++) o.caja(L - 0.4, 0.02, 0.02, xc, 0.7 + k * 0.42, -6.93, acabado("#aeb4b9", 0.6), "f"); o.foco(L - 1, 0.05, 0.1, xc, 3.16, -6.5); o.foco(L - 1, 0.05, 0.1, xc, 3.16, -4.0);
  o.caja(5.4, 0.03, 2.0, -6.2, 0.34, -5.2, carbono); for (const s of [-1, 1]) o.caja(5.4, 0.035, 0.05, -6.2, 0.34, -5.2 + s * 1.02, aviso, "tfa");
  // ventilador a un lado y tobera al otro
  conM(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-10.3, 1.75, -5.2), () => {
    o.tumbado(1.38, 0.1, 0, 0, -0.35, NEGRO, 28); for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2, b = ((k + 1) / 28) * Math.PI * 2; o.viga([1.36 * Math.cos(a), 1.36 * Math.sin(a), 0.1], [1.36 * Math.cos(b), 1.36 * Math.sin(b), 0.1], 0.12, EQL); }
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, p = (r: number, d: number, z: number): Punto => [r * Math.cos(a + d), r * Math.sin(a + d), z]; for (const cara of [[p(0.25, -0.2, 0), p(1.28, -0.04, 0), p(1.28, 0.24, 0.12), p(0.25, 0.3, 0.12)]]) o.solido.cara(o.M, cara[0], cara[1], cara[2], cara[3], ALUMINIO.c, [ALUMINIO.r, ALUMINIO.m, LISO]); }
    o.tumbado(0.3, 0.3, 0, 0, 0.05, GRAFITO, 16);
  });
  for (let k = 0; k < 7; k++) { o.caja(0.5, 0.03, 3.3, -2.65, 0.62 + k * 0.38, -5.2, ALUMINIO, "tbl"); o.caja(0.5, 2.6, 0.03, -2.65, 0.4, -6.6 + k * 0.47, ALUMINIO, "lfa"); }
  // maqueta al 60 % colgada de su brazo, con las líneas de humo
  c.coches.push({ x: -6.3, y: 0.38, z: -5.2, yaw: Math.PI / 2, escala: 0.6 });
  o.viga([-6.6, 3.2, -5.2], [-6.6, 1.0, -5.2], 0.09, ALUMINIO); o.caja(0.3, 0.16, 0.3, -6.6, 3.05, -5.2, NEGRO);
  for (let k = 0; k < 7; k++) { const z = -5.95 + k * 0.25, y0 = 0.72 + (k % 3) * 0.16; let a: Punto | null = null; for (let i = 0; i <= 22; i++) { const x = -3.1 - i * 0.3, f = Math.exp(-(((x + 6.6) / 1.5) ** 2)), q: Punto = [x, y0 + f * (0.42 + 0.06 * k * 0.5) + (x < -8.2 ? 0.05 * Math.sin(x * 5 + k) : 0), z]; if (a) o.luzFija.cara(o.M, [q[0], q[1] - 0.011, z], [a[0], a[1] - 0.011, z], [a[0], a[1] + 0.011, z], [q[0], q[1] + 0.011, z], new THREE.Color(0.03, 0.30, 0.75), []); a = q; } }
  // servidores de cálculo junto a la pared
  for (let k = 0; k < 3; k++) { const z = -2.7 + k * 0.72; o.caja(0.8, 2.1, 0.68, -11.3, 0.016, z, NEGRO); for (let i = 0; i < 9; i++) { o.caja(0.01, 0.13, 0.58, -10.9, 0.2 + i * 0.2, z, GRAFITO, "r"); o.foco(0.012, 0.02, 0.05, -10.892, 0.26 + i * 0.2, z - 0.2 + ((i * 5 + k) % 4) * 0.12); } }

  // ---- banco de motor: cabina insonorizada con freno, escapes y armario de herramienta
  suelo(o, 9.2, 5.9, 6.95, -4.7, acabado("#5b626a", 0.6), 0.021); for (const s of [-1, 1]) { suelo(o, 3.6, 0.09, 7.0, -5.0 + s * 1.15, aviso, 0.0225); suelo(o, 0.09, 2.39, 7.0 + s * 1.8, -5.0, aviso, 0.0225); }
  enPared(c, "fondo", () => { for (let k = 0; k < 6; k++) if (k !== 4) o.caja(1.42, 2.6, 0.08, 3.1 + k * 1.52, 1.3, 0.05, k % 2 ? ACUSTICO : acabado("#464d58", 0.95), "ftrl"); o.cartel(1.7, 0.42, 6.9, 4.5, 0.04, atlas.chico("BANCO DE MOTOR")); });
  o.caja(0.95, 0.9, 1.1, 5.3, 0.016, -5.1, EQL); o.caja(1.0, 0.06, 1.15, 5.3, 0.9, -5.1, NEGRO); conM(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(5.6, 1.12, -5.1), () => { o.tumbado(0.3, 0.5, 0, 0, 0, ALUMINIO, 18); o.tumbado(0.08, 0.9, 0, 0, 0.4, GRAFITO, 10); });
  for (const s of [-1, 1]) { o.viga([7.7, 0.95, -5 + s * 0.3], [8.5, 1.3, -5.3 + s * 0.2], 0.1, acabado("#8a6a4a", 0.35, 0.7)); o.viga([8.5, 1.3, -5.3 + s * 0.2], [9.35, 2.2, -6.0], 0.1, acabado("#8a6a4a", 0.35, 0.7)); }
  o.caja(0.6, 1.0, 3.4, 11.4, 0.016, -4.4, EQ); for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { o.caja(0.02, 0.2, 0.78, 11.09, 0.1 + i * 0.23, -5.7 + k * 0.85, oscuro, "l"); o.caja(0.03, 0.02, 0.4, 11.07, 0.24 + i * 0.23, -5.7 + k * 0.85, ALUMINIO, "ltb"); } o.caja(0.64, 0.05, 3.44, 11.4, 1.016, -4.4, GRAFITO);
  o.caja(1.3, 0.12, 1.0, 10.0, 0.016, -2.6, NOGAL); o.caja(0.9, 0.42, 0.5, 10.0, 0.14, -2.6, ALUMINIO); o.caja(0.5, 0.18, 0.3, 10.0, 0.56, -2.6, carbono); o.tumbado(0.13, 0.16, 10.5, 0.4, -2.35, ALUMINIO, 14);

  // ---- taller: autoclave redondo, alerón en caballetes, moldes y pieza de carbono
  c.quitar.push([-10.95, 0.013, 3.75, -6.2, 2.5, 5.85]);
  conM(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-8.7, 1.45, 4.8), () => {
    o.tumbado(1.08, 3.9, 0, 0, 0, acabado("#b9bec3", 0.3, 0.5), 28); for (const z of [-1.3, 0, 1.3]) o.tumbado(1.12, 0.1, 0, 0, z, GRAFITO, 28); o.tumbado(1.2, 0.2, 0, 0, 2.05, EQL, 28); o.tumbado(1.0, 0.1, 0, 0, 2.2, GRAFITO, 28); o.tumbado(0.16, 0.2, 0, 0, 2.3, ALUMINIO, 14);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; o.tumbado(0.045, 0.08, 1.1 * Math.cos(a), 1.1 * Math.sin(a), 2.18, ALUMINIO, 6); } for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; o.viga([0, 0, 2.38], [0.5 * Math.cos(a), 0.5 * Math.sin(a), 2.38], 0.05, aviso); }
  });
  for (const x of [-10, -7.4]) o.caja(0.3, 0.6, 1.7, x, 0.016, 4.8, GRAFITO); o.redondo(0.09, 0.09, 1.6, -9.4, 2.4, 4.8, ALUMINIO, 10, false); o.caja(0.5, 1.3, 0.35, -6.2, 0.016, 6.15, oscuro); o.foco(0.06, 0.04, 0.02, -6.05, 1.1, 5.96); { conM(new THREE.Matrix4().makeTranslation(-8.7, 0, 5.92), () => o.cartel(1.5, 0.375, 0, 1.25, 0, atlas.chico("AUTOCLAVE"))); }
  for (const s of [-1, 1]) { const x = -4.0 + s * 0.75; for (const q of [-1, 1]) { o.viga([x, 0.8, 6.0], [x, 0.02, 6.0 + q * 0.35], 0.05, NOGAL); } o.caja(0.1, 0.06, 0.8, x, 0.8, 6.0, NOGAL); }
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) o.caja(0.8 - k * 0.03, 0.014, 0.12, -4.0 + s * 0.52, 0.87 + k * 0.045, 6.24 - k * 0.135, k === 3 ? EQL : carbono); o.caja(0.3, 0.02, 0.5, -4.0, 0.87, 6.04, carbono); for (const s of [-1, 1]) { o.caja(0.015, 0.24, 0.56, -4.0 + s * 0.93, 0.86, 6.04, EQ); o.caja(0.12, 0.012, 0.56, -4.0 + s * 0.98, 0.86, 6.04, carbono); }
  // morro: secciones que se van ensanchando hacia atrás
  const morro = [[6.26, 0.05, 0.9, 0.95], [6.18, 0.08, 0.89, 0.99], [5.95, 0.11, 0.89, 1.05], [5.88, 0.115, 0.89, 1.06], [5.2, 0.19, 0.92, 1.24]];
  const seccion = ([z, w, y0, y1]: number[]): Punto[] => [[-w, y0], [w, y0], [w, y1 - w * 0.5], [w * 0.45, y1], [-w * 0.45, y1], [-w, y1 - w * 0.5]].map(([x, y]) => [-4.0 + x, y, z]);
  for (let k = 0; k < morro.length; k++) {
    const p = seccion(morro[k]), m = k === 2 ? EQ2 : EQ, datos = [m.r, m.m, m.t];
    if (k + 1 < morro.length) { const q = seccion(morro[k + 1]); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; o.solido.cara(o.M, p[i], q[i], q[j], p[j], m.c, datos); o.solido.cara(o.M, p[j], q[j], q[i], p[i], m.c, datos); } }
    if (k === 0) { o.solido.cara(o.M, p[0], p[1], p[2], p[5], m.c, datos); o.solido.cara(o.M, p[5], p[2], p[3], p[4], m.c, datos); }
  }
  for (const [y, n] of [[0.67, 3], [1.37, 4], [2.07, 3]]) for (let k = 0; k < n; k++) o.caja(0.42, 0.26 + 0.06 * (k % 2), 0.55, -11.35, y, 2.6 + k * (2.6 / n) + 0.2, k % 3 ? carbono : EQ2);
  for (const [x, z, y] of [[-2.2, 7.1, 0], [-2.2, 7.1, 0.62], [-3.1, 7.2, 0]]) { o.caja(0.8, 0.56, 0.7, x, 0.03 + y, z, y ? EQL : NEGRO); o.caja(0.83, 0.04, 0.73, x, 0.4 + y, z, ALUMINIO); }

  // ---- dirección técnica: suelo de roble, planos, sillas y su sitio de reunión
  suelo(o, 9.2, 5.8, 6.95, 4.8, ROBLE, 0.021); suelo(o, 4.6, 3.6, 6.8, 4.6, azul, 0.0225); suelo(o, 4.6, 0.07, 6.8, 2.8, EQL, 0.024);
  for (const x of [6.1, 7.5]) { silla(o, x, 3.6, oscuro, true); silla(o, x, 5.6, oscuro); }
  enPared(c, "der", () => { for (const x of [2.3, 6.9]) plano(o, x); o.caja(2.2, 0.5, 0.03, 4.6, 2.75, 0.02, EQL, "f"); o.cartel(1.9, 0.47, 4.6, 2.76, 0.045, atlas.chico("DIRECCIÓN TÉCNICA")); });
  for (let k = 0; k < 3; k++) colgante(o, 5.7 + k * 1.1, 4.6, 2.5, 4.9, acabado("#b08a4a", 0.35, 0.6));
  o.caja(1.8, 0.8, 0.42, 9.2, 0.016, 2.15, NOGAL); for (const x of [8.7, 9.2, 9.7]) { o.redondo(0.07, 0.1, 0.06, x, 0.82, 2.15, NEGRO, 10); o.redondo(0.13, 0.04, 0.22, x, 0.9, 2.15, acabado("#c9a24a", 0.25, 0.8), 12); }
}

/** La gala de fin de año: salón con telas y dorados, un estandarte por equipo y el coche campeón. Sin patrocinadores. */
function gala(c: Ctx) {
  const { o, atlas, W, D } = c, oro = acabado("#c79a3e", 0.3, 0.75), vino = acabado("#4a1019", 0.9, 0, CHAPA), noche = acabado("#161b2c", 0.95, 0, MOQUETA), rojo = acabado("#8e1220", 0.95, 0, MOQUETA), piano = acabado("#0b0c10", 0.16, 0.2), loza = acabado("#e9e7e1", 0.3), luzOro = new THREE.Color(1, 0.72, 0.34);
  const conM = (m: THREE.Matrix4, haz: () => void) => { const M0 = o.M.clone(); o.M.multiply(m); haz(); o.M.copy(M0); };
  const tira = (w: number, h: number, x: number, y: number, z: number) => o.luzFija.cara(o.M, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], luzOro, []);
  // fuera las cerchas que cruzaban por delante del escenario y los rótulos de marcas de la tarima
  c.quitar.push([-15, 4.9, -7.3, 15, 6.6, -5.9], [-15, 4.9, 0.3, 15, 6.6, 1.7], [-15, 4.9, 5.8, 15, 6.6, 7.2], [-5.9, 0.1, -5.255, 5.9, 0.7, -5.2]);
  // moqueta, alfombra roja en forma de U entre las mesas y un círculo bajo cada una
  suelo(o, W * 2, D * 2, 0, 0, noche, 0.014);
  const via = (w: number, d: number, x: number, z: number) => { suelo(o, w, d, x, z, rojo, 0.0165); };
  via(2.4, 2.9, 0, 8.3); via(6.2, 0.9, 0, 6.9); for (const s of [-1, 1]) { via(0.9, 9.8, s * 2.5, 1.6); for (const q of [-1, 1]) suelo(o, 0.05, 9.8, s * 2.5 + q * 0.47, 1.6, oro, 0.018); } via(6.2, 1.1, 0, -3.8); for (const s of [-1, 1]) suelo(o, 0.05, 2.5, s * 1.22, 8.55, oro, 0.018);
  for (let fila = 0; fila < 2; fila++) for (let col = 0; col < 5; col++) {
    const x = -10 + col * 5, z = -1 + fila * 5.5;
    o.redondo(1.98, 1.98, 0.001, x, 0.0195, z, oro, 36); o.redondo(1.92, 1.92, 0.001, x, 0.022, z, acabado("#232a40", 0.95, 0, MOQUETA), 36);
    o.redondo(0.955, 0.955, 0.04, x, 0.7, z, oro, 24, false);
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, u = Math.cos(a), v = Math.sin(a); o.redondo(0.14, 0.14, 0.012, x + u * 0.68, 0.761, z + v * 0.68, loza, 12); o.redondo(0.09, 0.09, 0.006, x + u * 0.68, 0.774, z + v * 0.68, oro, 10); o.redondo(0.02, 0.035, 0.13, x + Math.cos(a + 0.32) * 0.56, 0.761, z + Math.sin(a + 0.32) * 0.56, ALUMINIO, 6); }
  }
  // paredes: zócalo de nogal, tela con pilastras doradas y su luz
  for (const l of ["izq", "der", "fondo"] as const) enPared(c, l, () => {
    const w = (l === "fondo" ? W : D) * 2, n = l === "fondo" ? 0 : 5;
    o.caja(w, 1.1, 0.03, 0, 0, 0.018, NOGAL, "f"); o.caja(w, 0.06, 0.05, 0, 1.1, 0.03, oro, "ft"); o.caja(w, 4.8, 0.02, 0, 1.16, 0.012, vino, "f"); o.caja(w, 0.14, 0.08, 0, 5.8, 0.05, oro, "ft"); tira(w, 0.03, 0, 5.72, 0.06);
    for (let k = 0; k <= n; k++) { if (!n) break; const x = -w / 2 + 0.6 + (k * (w - 1.2)) / n; o.caja(0.34, 4.7, 0.07, x, 1.16, 0.04, oro, "frl"); o.caja(0.22, 4.4, 0.02, x, 1.3, 0.08, piano, "f"); tira(0.05, 3.9, x, 1.5, 0.095); }
  });
  // un estandarte por equipo a los lados del escenario
  enPared(c, "fondo", () => {
    const todos = [c.e, ...c.vecinos], mitad = Math.ceil(todos.length / 2);
    todos.forEach((q, i) => {
      const s = i < mitad ? -1 : 1, x = s * (7.55 + (i < mitad ? i : i - mitad) * 1.32), m = acabado(q.color, 0.75);
      o.caja(1.16, 0.06, 0.06, x, 5.2, 0.2, oro); o.caja(1.06, 3.5, 0.02, x, 1.7, 0.18, m, "f"); o.solido.cara(o.M, [x - 0.53, 1.7, 0.19], [x, 1.35, 0.19], [x + 0.53, 1.7, 0.19], [x, 1.7, 0.19], m.c, [m.r, m.m, m.t]);
      const m2 = acabado(q.color2 ?? "#f0f0f0", 0.75); banda(o, x - 0.53, 0.2, 1.7, 2.6, 0.195, m2, 0.55); o.caja(0.5, 3.0, 0.01, x, 2.05, 0.196, piano, "f"); conM(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 3.55, 0.21), () => o.nombreGrande(2.9, 0.3625, 0, -0.18, 0, q.nombre, atlas));
    });
  });
  // escenario: suelo de piano con filos de luz, marco dorado de la pantalla y columnas luminosas
  o.caja(12.02, 0.012, 4.5, 0, 0.8, -7.5, piano, "t"); o.caja(12.04, 0.05, 0.05, 0, 0.77, -5.24, oro); for (const s of [-1, 1]) o.caja(0.05, 0.05, 4.5, s * 6.0, 0.77, -7.5, oro);
  conM(new THREE.Matrix4().makeTranslation(0, 0, -5.235), () => { o.caja(11.98, 0.66, 0.02, 0, 0.08, 0.0, piano, "f"); o.nombreGrande(3.6, 0.45, 0, 0.18, 0.02, c.gp, atlas); for (const s of [-1, 1]) o.cartel(1.5, 0.375, s * 2.85, 0.21, 0.02, atlas.chico("FIN DE TEMPORADA"), 0.8); tira(11.9, 0.025, 0, 0.71, 0.02); tira(11.9, 0.025, 0, 0.08, 0.02); });
  for (const z of [-9.4]) { for (const y of [1.36, 5.56]) o.caja(10.7, 0.12, 0.2, 0, y, z, oro); for (const s of [-1, 1]) o.caja(0.12, 4.3, 0.2, s * 5.29, 1.36, z, oro); }
  for (const s of [-1, 1]) for (const [x, h] of [[6.55, 3.6], [6.55 - 0.0, 0]]) { if (!h) continue; o.caja(0.5, h, 0.5, s * x, 0.02, -5.7, piano); for (const g of [0, Math.PI / 2, -Math.PI / 2]) conM(new THREE.Matrix4().makeRotationY(g).setPosition(s * x, 0, -5.7), () => tira(0.07, h - 0.3, 0, 0.17, 0.256)); o.caja(0.58, 0.07, 0.58, s * x, h + 0.02, -5.7, oro); }
  // la copa grande, junto a la mesa de los trofeos
  { const x = -5.2, z = -7.3; o.redondo(0.42, 0.36, 0.7, x, 0.81, z, piano, 20); o.redondo(0.37, 0.37, 0.04, x, 1.51, z, oro, 20); let y = 1.55; for (const [r0, r1, h] of [[0.2, 0.08, 0.12], [0.06, 0.06, 0.2], [0.07, 0.28, 0.2], [0.28, 0.34, 0.36], [0.36, 0.36, 0.04]]) { o.redondo(r0, r1, h, x, y, z, oro, 20); y += h; } for (const s of [-1, 1]) { o.viga([x + s * 0.32, 2.42, z], [x + s * 0.52, 2.3, z], 0.05, oro); o.viga([x + s * 0.52, 2.3, z], [x + s * 0.28, 2.1, z], 0.05, oro); } }
  // a la izquierda, el coche del campeón en su tarima; a la derecha, el rincón de las fotos
  conM(new THREE.Matrix4().makeRotationY(0.62).setPosition(-10.6, 0, -6.7), () => { o.caja(2.6, 0.16, 5.9, 0, 0.014, 0, piano); for (const s of [-1, 1]) { o.caja(0.04, 0.04, 5.94, s * 1.31, 0.14, 0, oro); o.foco(0.03, 0.03, 5.8, s * 1.315, 0.06, 0); } o.caja(2.66, 0.04, 0.04, 0, 0.14, 2.96, oro); o.foco(2.5, 0.03, 0.03, 0, 0.06, 2.97); });
  c.coches.push({ x: -10.6, y: 0.175, z: -6.7, yaw: 0.62, escala: 1 });
  conM(new THREE.Matrix4().makeRotationY(-0.55).setPosition(10.9, 0, -7.4), () => {
    o.caja(4.4, 2.7, 0.08, 0, 0.1, 0, piano); o.caja(4.5, 0.06, 0.12, 0, 2.8, 0, oro); for (const s of [-1, 1]) o.caja(0.06, 2.8, 0.12, s * 2.23, 0.05, 0, oro); o.caja(3.6, 0.002, 2.0, 0, 0.02, 1.1, rojo, "t");
    for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) { const x = -1.4 + k * 1.4 + (f % 2 ? 0.35 : -0.15), y = 0.4 + f * 0.47; if ((f + k) % 2) o.cartel(1.15, 0.29, x, y, 0.05, atlas.chico("CAMPEONES"), 0.75); else o.nombreGrande(1.2, 0.15, x, y + 0.07, 0.05, c.gp, atlas); }
    for (const s of [-1, 1]) { o.redondo(0.14, 0.14, 0.03, s * 1.9, 0.02, 1.9, oro, 12); o.redondo(0.025, 0.025, 0.95, s * 1.9, 0.04, 1.9, oro, 8); } for (const [a, b] of [[-1.9, -0.95], [-0.95, 0], [0, 0.95], [0.95, 1.9]] as [number, number][]) { const f = (x: number) => 0.9 - 0.18 * (1 - (x / 1.9) ** 2); o.viga([a, f(a), 1.9], [b, f(b), 1.9], 0.045, rojo); }
  });
}

/** El mercado de fichajes: salón de un gran hotel con chimenea, piano, butacas y la ciudad al anochecer. */
function mercado(c: Ctx) {
  const { o, atlas, W, D, H, EQ, EQ2 } = c, oro = acabado("#b98f3c", 0.32, 0.75), verde = acabado("#1f4038", 0.85), verde2 = acabado("#28503f", 0.85), marmol = acabado("#d8d4cb", 0.22, 0, LOSA), parque = acabado("#8a5c38", 0.38, 0, PARQUE), nogal = acabado("#5f3a22", 0.42, 0, PARQUE), cuero = acabado("#6b3a22", 0.45), piano = acabado("#0a0b0d", 0.12, 0.2), crema = acabado("#d9cfb8", 0.95, 0, MOQUETA), azul = acabado("#22304a", 0.95, 0, MOQUETA);
  const conM = (m: THREE.Matrix4, haz: () => void) => { const M0 = o.M.clone(); o.M.multiply(m); haz(); o.M.copy(M0); };
  const en = (x: number, z: number, giro: number, haz: () => void) => conM(new THREE.Matrix4().makeRotationY(giro).setPosition(x, 0, z), haz);
  const luz = (x0: number, y0: number, x1: number, y1: number, z: number, k: number[]) => o.luzFija.cara(o.M, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], new THREE.Color(k[0], k[1], k[2]), []);
  // los cuadros y el letrero de la barra traían marcas
  c.quitar.push([4.5, 1.0, -5.9, 7.1, 2.7, -5.6], [-7.9, 0.85, 0.0, -7.6, 2.4, 2.0], [-6.85, 1.8, -5.85, -4.65, 2.3, -5.6]);
  // suelo: parqué, paso de mármol junto a la puerta y alfombras con cenefa
  suelo(o, W * 2, D * 2, 0, 0, parque, 0.013); suelo(o, W * 2, 1.05, 0, 5.2, marmol, 0.0145); suelo(o, W * 2, 0.06, 0, 4.66, oro, 0.016);
  const alfombra = (x: number, z: number, w: number, d: number, m: Acabado) => { suelo(o, w, d, x, z, m, 0.016); for (const s of [-1, 1]) { suelo(o, w - 0.3, 0.06, x, z + s * (d / 2 - 0.18), oro, 0.0175); suelo(o, 0.06, d - 0.3, x + s * (w / 2 - 0.18), z, oro, 0.0175); } };
  alfombra(1.5, -1.5, 5.4, 4.2, azul); alfombra(-5.5, 3.1, 4.3, 2.6, crema); alfombra(5.7, -3.7, 3.6, 2.6, crema);
  // paredes: zócalo de nogal, papel verde con molduras, cornisa y apliques
  for (const l of ["izq", "der", "fondo", "frente"] as const) enPared(c, l, () => {
    const w = (l === "izq" || l === "der" ? D : W) * 2, tramos = l === "frente" ? [[-W, 4.15], [5.85, W]] : [[-w / 2, w / 2]]; // la puerta, a x = -5 de la sala
    for (const [a, b] of tramos) {
      const an = b - a, xc = (a + b) / 2, n = Math.max(1, Math.round(an / 1.5));
      o.caja(an, 1.0, 0.02, xc, 0, 0.011, nogal, "f"); o.caja(an, 0.05, 0.05, xc, 1.0, 0.025, oro, "ft"); o.caja(an, H - 1.05, 0.01, xc, 1.05, 0.006, verde, "f"); o.caja(an, 0.12, 0.08, xc, H - 0.14, 0.04, BLANCO_LISO, "fb"); o.caja(an, 0.03, 0.09, xc, H - 0.17, 0.045, oro, "f");
      for (let k = 0; k < n; k++) { const x = a + ((k + 0.5) * an) / n, m = an / n - 0.24; o.caja(m, 1.85, 0.006, x, 1.22, 0.014, verde2, "f"); o.caja(m, 0.72, 0.006, x, 0.14, 0.024, acabado("#4a2c19", 0.45, 0, PARQUE), "f"); }
      // apliques donde no hay barra, pantalla, cuadro ni espejo
      const libre = (x: number) => (l === "fondo" ? (x > -3.5 && x < -0.4) || (x > 3.4 && x < 4.6) || x > 7.1 : l === "izq" ? Math.abs(x + 1) > 1.2 : true);
      if (l !== "der") for (let k = 1; k < n; k++) { const x = a + (k * an) / n; if (!libre(x)) continue; o.caja(0.07, 0.16, 0.09, x, 1.72, 0.06, oro); luz(x - 0.06, 1.9, x + 0.06, 2.14, 0.115, [1, 0.72, 0.36]); luz(x - 0.09, 2.2, x + 0.09, 2.6, 0.018, [0.34, 0.33, 0.16]); }
    }
  });
  // ventanal: la bahía al anochecer, con las torres encendidas
  enPared(c, "der", () => {
    const X = 1.2, a = X - 2.98, b = X + 2.98, cielo: [number, number[]][] = [[0.62, [0.05, 0.07, 0.13]], [1.15, [0.62, 0.30, 0.16]], [1.45, [0.46, 0.24, 0.27]], [1.8, [0.23, 0.19, 0.36]], [2.2, [0.11, 0.13, 0.30]], [2.72, [0.05, 0.08, 0.20]]];
    for (let k = 1; k < cielo.length; k++) luz(a, cielo[k - 1][0], b, cielo[k][0], 0.035, k === 1 ? [0.05, 0.08, 0.14] : cielo[k][1]);
    for (let k = 0, x = a; x < b - 0.12; k++) { const w = Math.min(0.24 + 0.09 * ((k * 5) % 4), b - x), h = 0.3 + 0.16 * ((k * 7) % 6); luz(x, 1.12, x + w - 0.03, 1.12 + h, 0.037, [0.035, 0.04, 0.075]); for (let i = 0; i < Math.floor(h / 0.09); i++) for (let j = 0; j < 3; j++) if ((i * 5 + j * 3 + k) % 4 < 2) luz(x + 0.03 + j * ((w - 0.08) / 3), 1.15 + i * 0.09, x + 0.065 + j * ((w - 0.08) / 3), 1.19 + i * 0.09, 0.039, [1, 0.74, 0.34]); luz(x + 0.02, 0.9 - 0.05 * (k % 3), x + 0.06, 1.1, 0.037, [0.42, 0.26, 0.12]); x += w; }
    for (const s of [-1, 1]) { const x = X + s * 3.2; for (let k = 0; k < 5; k++) o.caja(0.1, 2.75, 0.06 + 0.04 * (k % 2), x - 0.2 + k * 0.1, 0.05, 0.08, acabado("#7a2230", 0.9), "frl"); o.caja(0.56, 0.05, 0.16, x, 1.15, 0.09, oro); } o.redondo(0.001, 0.001, 0.001, X, 2.86, 0.1, oro, 4); o.caja(7.0, 0.05, 0.06, X, 2.84, 0.12, oro);
  });
  // chimenea de mármol encendida, con espejo encima
  enPared(c, "izq", () => {
    const x = -1.0; o.caja(1.9, 1.15, 0.34, x, 0, 0.17, marmol); o.caja(2.1, 0.08, 0.44, x, 1.15, 0.22, marmol); o.caja(1.1, 0.78, 0.02, x, 0.04, 0.345, NEGRO, "f"); o.caja(1.24, 0.05, 0.05, x, 0.82, 0.35, oro); for (const s of [-1, 1]) o.caja(0.05, 0.82, 0.05, x + s * 0.6, 0.02, 0.35, oro); o.caja(2.0, 0.03, 0.6, x, 0.013, 0.62, piano, "tfrl");
    for (let k = 0; k < 7; k++) { const fx = x - 0.36 + k * 0.12, h = 0.2 + 0.09 * ((k * 5) % 4), col: number[] = k % 2 ? [1, 0.42, 0.06] : [1, 0.72, 0.2]; o.luzFija.cara(o.M, [fx - 0.075, 0.14, 0.36 + 0.002 * k], [fx + 0.075, 0.14, 0.36 + 0.002 * k], [fx + 0.015, 0.14 + h, 0.36 + 0.002 * k], [fx - 0.015, 0.14 + h, 0.36 + 0.002 * k], new THREE.Color(...col), []); }
    for (const q of [-0.12, 0.12]) o.viga([x - 0.38, 0.1, 0.38 + q * 0.3], [x + 0.38, 0.13, 0.38 - q * 0.3], 0.08, NOGAL);
    o.caja(1.5, 1.25, 0.04, x, 1.45, 0.04, oro); o.caja(1.36, 1.11, 0.01, x, 1.52, 0.066, acabado("#9fb0b8", 0.06, 0.9), "f"); for (const s of [-0.75, 0.75]) { o.redondo(0.06, 0.05, 0.05, x + s, 1.23, 0.24, oro, 8); o.redondo(0.025, 0.025, 0.2, x + s, 1.28, 0.24, BLANCO_LISO, 8); luz(x + s - 0.015, 1.48, x + s + 0.015, 1.55, 0.24, [1, 0.8, 0.4]); }
  });
  // pared del fondo: marco de la pantalla, letrero de la barra y cuadro con los colores del equipo
  enPared(c, "fondo", () => {
    for (const y of [0.68, 2.62]) o.caja(3.3, 0.07, 0.1, 1.5, y, 0.05, oro); for (const s of [-1, 1]) o.caja(0.07, 2.0, 0.1, 1.5 + s * 1.62, 0.68, 0.05, oro);
    o.caja(1.5, 0.36, 0.02, -5.75, 1.84, 0.12, piano, "f"); o.cartel(1.2, 0.3, -5.75, 1.87, 0.135, atlas.chico("GRAN HOTEL"), 0.95);
    o.caja(2.0, 1.4, 0.04, 5.8, 1.3, 0.04, oro); o.caja(1.86, 1.26, 0.01, 5.8, 1.37, 0.066, crema, "f"); banda(o, 4.95, 0.35, 1.37, 2.63, 0.075, EQ, 0.7); banda(o, 5.4, 0.1, 1.37, 2.63, 0.075, piano, 0.7); banda(o, 5.6, 0.2, 1.37, 2.63, 0.075, EQ2, 0.45);
  });
  // rincón de butacas en el centro del salón, con velador
  const butaca = (tela: Acabado) => { o.caja(0.78, 0.3, 0.74, 0, 0.1, 0, tela); o.caja(0.56, 0.12, 0.6, 0, 0.36, 0.05, tela); o.caja(0.78, 0.55, 0.16, 0, 0.36, -0.32, tela); for (const s of [-1, 1]) { o.caja(0.13, 0.24, 0.7, s * 0.34, 0.38, 0, tela); for (const q of [-1, 1]) o.caja(0.05, 0.1, 0.05, s * 0.32, 0.013, q * 0.3, oro); } };
  o.redondo(1.75, 1.75, 0.001, -2.7, 0.0185, 1.75, oro, 40); o.redondo(1.68, 1.68, 0.001, -2.7, 0.0205, 1.75, acabado("#5b1f2b", 0.95, 0, MOQUETA), 40);
  for (const [x, giro] of [[-3.75, Math.PI / 2], [-1.65, -Math.PI / 2]]) en(x, 1.75, giro, () => butaca(cuero));
  o.redondo(0.05, 0.04, 0.5, -2.7, 0.03, 1.75, oro, 10, false); o.redondo(0.24, 0.2, 0.03, -2.7, 0.018, 1.75, oro, 20); o.redondo(0.42, 0.42, 0.035, -2.7, 0.52, 1.75, marmol, 28); for (const s of [-1, 1]) { o.redondo(0.075, 0.075, 0.008, -2.7 + s * 0.2, 0.556, 1.75, BLANCO_LISO, 12); o.redondo(0.03, 0.045, 0.06, -2.7 + s * 0.2, 0.563, 1.75, BLANCO_LISO, 10); }
  c.sitios.push({ nombre: "SITIO_agente_1", x: -3.6, z: 1.75, yaw: Math.PI / 2 }, { nombre: "SITIO_agente_2", x: -1.8, z: 1.75, yaw: -Math.PI / 2 });
  // piano de cola con la tapa abierta
  en(4.7, 3.0, -0.35, () => {
    const P: [number, number][] = [[-0.75, 0.7], [0.75, 0.7], [0.75, -0.1], [0.62, -0.55], [0.35, -0.85], [0.1, -1.25], [-0.25, -1.45], [-0.6, -1.4], [-0.75, -1.1]];
    const tapa = (y: number, alza = 0) => { const q = ([x, z]: number[]): Punto => [x - (alza ? (x + 0.75) * (1 - Math.cos(alza)) : 0), y + (alza ? (x + 0.75) * Math.sin(alza) : 0), z]; for (let k = 1; k < P.length - 1; k++) { o.solido.cara(o.M, q(P[0]), q(P[k]), q(P[k + 1]), q(P[k + 1]), piano.c, [piano.r, piano.m, LISO]); o.solido.cara(o.M, q(P[k + 1]), q(P[k]), q(P[0]), q(P[0]), piano.c, [piano.r, piano.m, LISO]); } };
    for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; for (const [p, q] of [[a, b], [b, a]]) o.solido.cara(o.M, [p[0], 0.62, p[1]], [q[0], 0.62, q[1]], [q[0], 0.92, q[1]], [p[0], 0.92, p[1]], piano.c, [piano.r, piano.m, LISO]); }
    tapa(0.62); tapa(0.9); conM(new THREE.Matrix4().makeScale(0.93, 1, 0.93), () => o.caja(1.2, 0.01, 1.2, -0.05, 0.905, -0.1, oro, "t")); tapa(0.93, 0.62); o.viga([0.6, 0.92, -0.2], [0.42, 1.62, -0.2], 0.025, oro);
    o.caja(1.5, 0.1, 0.32, 0, 0.62, 0.84, piano); o.caja(1.3, 0.02, 0.17, 0, 0.72, 0.87, BLANCO_LISO); for (let k = 0; k < 35; k++) if (![2, 6].includes(k % 7)) o.caja(0.018, 0.018, 0.1, -0.62 + k * 0.037, 0.735, 0.83, piano); o.caja(0.7, 0.3, 0.02, 0, 0.94, 0.55, piano);
    for (const [x, z] of [[-0.62, 0.6], [0.62, 0.6], [-0.3, -1.15]]) { o.redondo(0.05, 0.07, 0.6, x, 0.03, z, piano, 10); o.redondo(0.05, 0.05, 0.03, x, 0.014, z, oro, 10); }
    o.caja(0.75, 0.09, 0.34, 0, 0.42, 1.45, cuero); for (const s of [-1, 1]) for (const q of [-1, 1]) o.caja(0.05, 0.42, 0.05, s * 0.32, 0.013, 1.45 + q * 0.12, piano);
  });
  // carrito de maletas junto a la entrada
  en(1.2, 5.0, 0.12, () => {
    o.caja(1.05, 0.06, 0.58, 0, 0.16, 0, acabado("#6d1c28", 0.9)); for (const s of [-1, 1]) for (const q of [-1, 1]) { o.redondo(0.06, 0.06, 0.05, s * 0.42, 0.05, q * 0.2, NEGRO, 10); o.viga([s * 0.48, 0.2, q * 0.25], [s * 0.48, 1.45, q * 0.25], 0.03, oro); o.viga([s * 0.48, 1.45, q * 0.25], [0, 1.78, 0], 0.03, oro); }
    o.caja(0.5, 0.56, 0.26, -0.2, 0.22, 0.08, cuero); o.caja(0.4, 0.42, 0.22, 0.25, 0.22, -0.05, azul); o.caja(0.42, 0.24, 0.28, -0.18, 0.78, 0.06, EQ); for (const y of [0.36, 0.62]) o.caja(0.51, 0.025, 0.27, -0.2, y, 0.08, oro);
  });
}

/** La presentación del coche: plató oscuro con suelo de luces, tótems del equipo, cascos expuestos y barra para la prensa. */
function presentacion(c: Ctx) {
  const { o, atlas, e, W, D, EQ, EQL, EQ2, oscuro } = c, brillo = acabado("#0e1014", 0.2, 0.2), telon = acabado("#15171c", 0.95, 0, CHAPA), lona = acabado("#e6e4df", 0.8), tinte = new THREE.Color(e.color), tenue = tinte.clone().multiplyScalar(0.55), blanca = new THREE.Color(0.9, 0.92, 0.95);
  const conM = (m: THREE.Matrix4, haz: () => void) => { const M0 = o.M.clone(); o.M.multiply(m); haz(); o.M.copy(M0); };
  // las torres y cerchas cruzaban por delante del coche; las tres pantallas pasan a ser un muro continuo (fueraTemporada.ts)
  for (const x of [-7.5, 7.5]) { for (const z of [-6.6, 0.6]) c.quitar.push([x - 0.48, -0.005, z - 0.48, x + 0.48, 6.9, z + 0.48]); c.quitar.push([x - 0.4, 5.6, -7.2, x + 0.4, 6.9, 1.2]); }
  for (const z of [-6.6, 0.6]) c.quitar.push([-8.1, 5.6, z - 0.5, 8.1, 6.9, z + 0.5]);
  c.quitar.push([-11.75, 0.2, -8.885, 11.75, 6.8, -8.5]);
  // suelo brillante con anillos y rayos de luz alrededor de la plataforma
  suelo(o, W * 2, D * 2, 0, 0, brillo, 0.014);
  const anillo = (r0: number, r1: number, col: THREE.Color, y: number, n = 64) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, p = (r: number, t: number): Punto => [r * Math.sin(t), y, -3 + r * Math.cos(t)]; o.luzFija.cara(o.M, p(r0, a), p(r1, a), p(r1, b), p(r0, b), col, []); } };
  anillo(3.55, 3.62, blanca, 0.017); anillo(4.15, 4.32, tinte, 0.017); anillo(5.2, 5.24, tenue, 0.017);
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2 + 0.13, d = 0.012, p = (r: number, t: number): Punto => [r * Math.sin(t), 0.0165, -3 + r * Math.cos(t)]; o.luzFija.cara(o.M, p(4.5, a - d), p(5.0, a - d), p(5.0, a + d), p(4.5, a + d), k % 2 ? tenue : blanca, []); }
  suelo(o, 2.4, 2.9, 0, 7.35, EQ, 0.016); for (const s of [-1, 1]) suelo(o, 0.06, 2.9, s * 1.23, 7.35, EQ2, 0.0175);
  // paredes: telón negro plisado con columnas de luz y el nombre del equipo
  for (const l of ["izq", "der"] as const) enPared(c, l, () => {
    o.caja(D * 2, 6.8, 0.02, 0, 0, 0.012, telon, "f"); o.caja(D * 2, 0.05, 0.05, 0, 0.35, 0.03, EQL, "ft");
    for (let k = 0; k <= 6; k++) { const x = -8.1 + k * 2.7; if (k === 2 || k === 4) continue; o.caja(0.24, 6.2, 0.12, x, 0.2, 0.06, brillo, "frl"); o.luzFija.cara(o.M, [x - 0.03, 0.4, 0.125], [x + 0.03, 0.4, 0.125], [x + 0.03, 6.2, 0.125], [x - 0.03, 6.2, 0.125], k % 2 ? tinte : blanca, []); }
  });
  enPared(c, "fondo", () => {
    o.caja(W * 2, 6.8, 0.02, 0, 0, 0.012, telon, "f"); o.caja(23.0, 0.12, 0.3, 0, 1.2, 0.15, GRAFITO); o.caja(23.0, 0.12, 0.3, 0, 5.86, 0.15, GRAFITO); for (const y of [1.17, 5.99]) o.luzFija.cara(o.M, [-11.5, y, 0.31], [11.5, y, 0.31], [11.5, y + 0.03, 0.31], [-11.5, y + 0.03, 0.31], tinte, []);
    for (let k = 0; k < 9; k++) { const x = -10 + k * 2.5; o.caja(0.26, 0.3, 0.3, x, 6.25, 0.35, NEGRO); o.foco(0.2, 0.22, 0.02, x, 6.28, 0.52); }
  });
  // tótems a los lados del muro, con el nombre en vertical
  for (const s of [-1, 1]) conM(new THREE.Matrix4().makeRotationY(-s * 0.5).setPosition(s * 9.7, 0, -5.9), () => {
    o.caja(1.5, 0.12, 0.8, 0, 0.014, 0, GRAFITO); o.caja(1.2, 4.6, 0.4, 0, 0.13, 0, oscuro); banda(o, -0.6, 0.35, 0.13, 1.2, 0.205, EQ, 0.6); banda(o, -0.16, 0.07, 0.13, 1.2, 0.205, EQ2, 0.6); o.caja(1.24, 0.06, 0.44, 0, 4.73, 0, EQL);
    for (const q of [-1, 1]) o.luzFija.cara(o.M, [q * 0.57 - 0.02, 0.2, 0.207], [q * 0.57 + 0.02, 0.2, 0.207], [q * 0.57 + 0.02, 4.65, 0.207], [q * 0.57 - 0.02, 4.65, 0.207], tinte, []);
    conM(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.02, 3.0, 0.215), () => o.nombreGrande(3.0, 0.62, 0, -0.31, 0, e.nombre, atlas));
  });
  // los cascos de los pilotos en sus peanas
  for (const s of [-1, 1]) {
    const x = s * 5.7, z = -1.4; o.redondo(0.34, 0.3, 0.95, x, 0.014, z, oscuro, 20); o.redondo(0.31, 0.31, 0.03, x, 0.96, z, EQL, 20);
    const perfil: [number, number][] = [[0.105, 0], [0.135, 0.05], [0.15, 0.12], [0.147, 0.18], [0.125, 0.235], [0.085, 0.272], [0.03, 0.288]];
    for (let k = 1; k < perfil.length; k++) o.redondo(perfil[k - 1][0], perfil[k][0], perfil[k][1] - perfil[k - 1][1], x, 1.0 + perfil[k - 1][1], z, k === 5 ? EQ2 : k > 4 ? (s > 0 ? EQ2 : EQ) : EQ, 20);
    for (let k = -5; k < 5; k++) { const p = (i: number, y: number, r: number): Punto => [x + r * Math.sin(i * 0.17), y, z + r * Math.cos(i * 0.17)]; o.solido.cara(o.M, p(k, 1.115, 0.156), p(k + 1, 1.115, 0.156), p(k + 1, 1.19, 0.152), p(k, 1.19, 0.152), NEGRO.c, [0.08, 0.3, LISO]); }
  }
  // barra para la prensa a un lado y mesa de dosieres al otro
  o.caja(0.8, 0.9, 3.6, -11.1, 0.014, 0.4, lona); o.caja(0.86, 0.04, 3.66, -11.1, 0.914, 0.4, BLANCO_LISO); o.caja(0.02, 0.5, 3.6, -10.69, 0.2, 0.4, EQ, "r");
  for (let k = 0; k < 18; k++) o.redondo(0.022, 0.04, 0.16, -11.2 + (k % 3) * 0.16, 0.955, -0.9 + Math.floor(k / 3) * 0.2, ALUMINIO, 7); for (let k = 0; k < 6; k++) { o.redondo(0.045, 0.045, 0.2, -11.3 + (k % 2) * 0.15, 0.955, 1.0 + Math.floor(k / 2) * 0.16, VERDE, 8); o.redondo(0.045, 0.016, 0.12, -11.3 + (k % 2) * 0.15, 1.155, 1.0 + Math.floor(k / 2) * 0.16, VERDE, 8); }
  o.caja(0.8, 0.9, 3.0, 11.1, 0.014, 0.4, oscuro); o.caja(0.86, 0.04, 3.06, 11.1, 0.914, 0.4, EQL); for (let k = 0; k < 8; k++) { o.caja(0.24, 0.03 + 0.02 * (k % 3), 0.32, 10.95 + (k % 2) * 0.32, 0.955, -0.8 + Math.floor(k / 2) * 0.7, k % 3 ? BLANCO_LISO : EQ); }
}

const SALAS: Partial<Record<string, (c: Ctx) => void>> = { garaje, hospitality_baja: hospitality, hospitality_terraza: terraza, oficina_tecnica: oficina, sala_prensa: prensa, direccion_carrera: direccion, zona_mixta: zonaMixta, fabrica, gala, mercado, presentacion };

/** Lo que se ve fuera: el pit lane desde tu garaje y la plaza desde la terraza. */
function exterior(sala: string, e: EquipoDecorado, vecinos: EquipoDecorado[], fino: boolean, atlas: Atlas): { obra: Obra; y: number } | null {
  if (sala !== "garaje" && sala !== "hospitality_terraza" && sala !== "zona_mixta") return null;
  const obra = new Obra(fino), fila = [vecinos[1], vecinos[0], e, vecinos[2] ?? vecinos[0], vecinos[3] ?? vecinos[1]];
  const pieza = (clave: string, x: number, z: number, rotY: number, q?: EquipoDecorado): EdificioMundo => ({ id: clave, clave, x, z, rotY, equipoId: q?.id, nombre: q?.nombre ?? "", color: q?.color ?? "#ffffff", color2: q?.color2 ?? "#1c222a", soloFuera: true });
  if (sala === "garaje") {
    fila.forEach((q, i) => q && levanta(obra, pieza("plaza/muro", (i - 2) * 13, 21, Math.PI, q), atlas));
    levanta(obra, pieza("plaza/recta", 0, 29.9, Math.PI), atlas);
    obra.M.identity(); for (let x = -40; x < 40; x += 6) obra.caja(3, 0.002, 0.18, x, 0, 18.7, BLANCO_LISO, "t"); obra.caja(90, 0.002, 0.2, 0, 0, 14.2, BLANCO_LISO, "t");
    return { obra, y: 0 };
  }
  if (sala === "zona_mixta") {
    fila.forEach((q, i) => q && levanta(obra, pieza("plaza/garaje", (i - 2) * 13, 27, Math.PI, q), atlas));
    levanta(obra, pieza("plaza/carrito", -3.5, 15, 0.5, vecinos[0]), atlas);
    obra.M.identity(); obra.caja(120, 0.02, 60, 0, -0.03, 33.6, LOSAS, "t"); for (const x of [-9, 4.5, 12]) { obra.caja(1.4, 0.6, 1.4, x, 0, 17, GRAFITO); obra.caja(1.2, 1.3, 1.2, x, 0.55, 17, VERDE); }
    return { obra, y: 0 };
  }
  fila.forEach((q, i) => q && levanta(obra, pieza("plaza/garaje", (i - 2) * 13, 33, Math.PI, q), atlas));
  levanta(obra, pieza("exterior/quiosco", 17, 17, 0, { id: "q", nombre: "", color: "#e9e2d2", color2: "#ffd84a" }), atlas);
  for (const [x, z, g] of [[-15, 12, 0.4], [9, 20, -0.5]]) levanta(obra, pieza("plaza/carrito", x, z, g, vecinos[0]), atlas);
  obra.M.identity(); obra.caja(120, 0.02, 60, 0, -0.03, 24, LOSAS, "t"); for (const x of [-20, -8, 6, 22]) { obra.caja(1.4, 0.6, 1.4, x, 0, 13, GRAFITO); obra.caja(1.2, 1.3, 1.2, x, 0.55, 13, VERDE); }
  return { obra, y: -3.9 };
}

/** Decorado de una sala, o null si no lleva (escenas de fuera de temporada). */
export function decorarSala(sala: string, e: EquipoDecorado, o: { fino: boolean; gp?: string; vecinos?: EquipoDecorado[] }): DecoradoSala | null {
  const haz = SALAS[sala];
  if (!haz || typeof document === "undefined") return null;
  const [W, D, H] = MEDIDAS_SALA[sala as InteriorId], gp = o.gp || "GRAN PREMIO", vecinos = (o.vecinos ?? []).filter((v) => v.id !== e.id).slice(0, sala === "gala" ? 11 : 4);
  const ficha = (clave: string, id: string, nombre: string, color: string, color2: string): EdificioMundo => ({ id, clave, x: 0, z: 0, rotY: 0, nombre, color, color2 });
  const atlas = new Atlas([ficha("hospitality", "equipo", e.nombre, e.color, e.color2 ?? "#ffffff"), ficha("sala_prensa", "gp", gp, "#ffffff", "#ffffff"), ...vecinos.map((v) => ficha("garaje", v.id, v.nombre, v.color, v.color2 ?? "#ffffff"))].map((x) => ({ ...x, clave: `exterior/${x.clave}` })), sala === "fabrica" ? TEXTOS_FABRICA : sala === "gala" ? TEXTOS_GALA : sala === "mercado" ? TEXTOS_MERCADO : [...TEXTOS, "CAFÉ", "ESPRESSO", "CAPPUCCINO"]);
  const tinte = new THREE.Color(e.color), obra = new Obra(o.fino), techo = new Obra(o.fino);
  techo.dentro = true;
  const c: Ctx = { o: obra, techo, atlas, e, W, D, H, gp, pantallas: [], sitios: [], coches: [], quitar: [], vecinos,
    EQ: acabado(tinte.clone().multiplyScalar(0.9), 0.38, 0.1), EQL: acabado(tinte, 0.36, 0.1), EQ2: acabado(e.color2 ?? "#e8e8e8", 0.45, 0.05), oscuro: acabado(tinte.clone().multiplyScalar(0.10).addScalar(0.014), 0.42, 0.25, CHAPA) };
  haz(c);
  const fuera = exterior(sala, e, vecinos, o.fino, atlas), { mats } = materialesObra(atlas.tex, o.fino), grupo = new THREE.Group();
  mats.luz.emissive.setHex(0xfff1dc); mats.luz.emissiveIntensity = 1.1; // dentro, las luces están siempre encendidas
  grupo.name = "decorado_sala";
  for (const [nombre, q, y] of [["sala", obra, 0], ["techo", techo, 0], ["fuera", fuera?.obra, fuera?.y ?? 0]] as const) for (const k of ["solido", "cristal", "luz", "luzFija", "rotulo", "vidrio"] as const) {
    const g = q?.[k].geometria();
    if (!g) continue;
    const m = new THREE.Mesh(g, mats[k]);
    m.name = `decorado_${nombre}_${k}`; m.position.y = y;
    m.userData.sinSombra = nombre !== "sala" || k !== "solido";
    m.castShadow = !m.userData.sinSombra; m.receiveShadow = nombre !== "techo";
    grupo.add(m);
  }
  return { grupo, pantallas: c.pantallas, sitios: c.sitios, coches: c.coches, quitar: c.quitar, dispose() { grupo.traverse((m) => m.geometry?.dispose()); for (const m of Object.values(mats)) m.dispose(); atlas.tex.dispose(); } };
}
