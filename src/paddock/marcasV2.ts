// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Atlas RGBA de emblemas geométricos, patrocinadores ficticios y cinturón de piloto para personajes v2.
// Todos los patrocinadores y emblemas son originales del juego (coherentes con `libreasReales.ts`), sin derechos ©.
//
// Disposición del lienzo (1024×512 en mono, 512×512 en ropa de equipo; flipY = true en CanvasTexture):
//   - Q1 (izq-arriba,  u ∈ [0.0, 0.5], v ∈ [0.5, 1.0]): pecho y abdomen
//   - Q2 (der-arriba,  u ∈ [0.5, 1.0], v ∈ [0.5, 1.0]): espalda
//   - Q3 (izq-abajo,   u ∈ [0.0, 0.5], v ∈ [0.0, 0.5]): mangas (cara exterior de ambos brazos)
//   - Q4 (der-abajo,   u ∈ [0.5, 1.0], v ∈ [0.0, 0.5]): muslos (v ∈ [0.15, 0.5]) y bordado del cinturón (v ∈ [0.01, 0.135])
import * as THREE from "three";
import {
  equipacionDe,
  etiquetaCinturon,
  luminanciaHex,
  tintaSobre,
  type EquipacionEquipo,
  type TipografiaEquipo,
  type TipoPrendaV2,
} from "./equipaciones";
import { hashNombre } from "./jefes";

export interface OpcionesMarcasV2 {
  equipoId?: string;
  color?: string;
  color2?: string;
  prenda?: TipoPrendaV2;
  /** Nombre del piloto para bordar el apellido en el cinturón del mono. */
  piloto?: string;
}

const cache = new Map<string, THREE.CanvasTexture>();
const MAX_CACHE = 48;

function poly(g: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

/** Dibuja un emblema geométrico original del equipo centrado en (0, 0) dentro de un cuadrado de lado `s`. */
function dibujarEmblema(
  g: CanvasRenderingContext2D,
  emblema: string,
  s: number,
  acento: string,
  tinta: string,
  panel: string,
  semilla = 0,
) {
  g.save();
  g.scale(s, s);
  switch (emblema) {
    case "mercedes":
      g.fillStyle = acento;
      g.beginPath();
      g.moveTo(0.32, -0.46);
      g.quadraticCurveTo(-0.68, 0.04, -0.16, 0.42);
      g.lineTo(0.22, -0.14);
      g.lineTo(0.0, 0.44);
      g.quadraticCurveTo(0.50, 0.36, 0.32, -0.46);
      g.fill();
      g.strokeStyle = "#d9e0e6";
      g.lineWidth = 0.06;
      g.beginPath();
      g.arc(0, 0, 0.46, 0, Math.PI * 2);
      g.stroke();
      break;
    case "ferrari":
      // Escudo amarillo de competición con galón oscuro y tres filetes superiores (diseño original sin marcas).
      poly(g, [[-0.36, -0.44], [0.36, -0.44], [0.36, 0.08], [0, 0.48], [-0.36, 0.08]], "#f5c814");
      g.strokeStyle = "#14161a";
      g.lineWidth = 0.055;
      g.stroke();
      g.fillStyle = "#108040"; g.fillRect(-0.32, -0.40, 0.21, 0.09);
      g.fillStyle = "#f7f6f2"; g.fillRect(-0.11, -0.40, 0.22, 0.09);
      g.fillStyle = "#d80a1f"; g.fillRect(0.11, -0.40, 0.21, 0.09);
      poly(g, [[-0.22, 0.14], [0, -0.20], [0.22, 0.14], [0.11, 0.14], [0, -0.02], [-0.11, 0.14]], "#14161a");
      break;
    case "mclaren":
      // Mosaico de cuatro aspas en color, coherente con el MCL40.
      for (const col of ["#ff4157", "#ffd428", "#00caab", "#318bff"]) {
        poly(g, [[-0.10, -0.46], [0.22, -0.34], [0.04, -0.04], [-0.15, -0.14]], col);
        g.rotate(Math.PI / 2);
      }
      break;
    case "redbull":
      g.fillStyle = "#f6be0e";
      g.beginPath();
      g.arc(0, 0, 0.42, 0, Math.PI * 2);
      g.fill();
      poly(g, [[-0.46, 0.20], [0.46, -0.44], [0.18, 0.10], [-0.10, 0.06], [-0.28, 0.40]], "#dc1434");
      break;
    case "racingbulls":
      poly(g, [[-0.46, 0], [0, -0.46], [0, -0.10], [-0.20, 0.10], [0, 0.46]], "#1533a8");
      poly(g, [[0.46, 0], [0, 0.46], [0, 0.10], [0.20, -0.10], [0, -0.46]], "#e41d34");
      break;
    case "alpine":
      for (let i = 0; i < 3; i++) {
        poly(
          g,
          [[-0.42 + i * 0.27, 0.40], [-0.10 + i * 0.27, -0.44], [0.08 + i * 0.27, -0.44], [-0.24 + i * 0.27, 0.40]],
          i === 1 ? "#ff5fae" : tinta,
        );
      }
      break;
    case "haas":
      g.lineWidth = 0.18;
      g.strokeStyle = "#e00e1c";
      g.lineJoin = "miter";
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * 0.37, py = Math.sin(a) * 0.37;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
      break;
    case "audi":
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i === 2 ? "#ff3a12" : tinta;
        g.fillRect(-0.44 + i * 0.30, 0.38 - 0.28 * (i + 1), 0.22, 0.28 * (i + 1));
      }
      break;
    case "williams":
      poly(g, [[-0.42, 0.42], [-0.02, -0.44], [0.02, 0.42]], "#f2f5f8");
      poly(g, [[0.08, 0.42], [0.08, -0.16], [0.42, 0.42]], "#38b6f5");
      break;
    case "astonmartin":
      for (const [x, giro] of [[-0.20, -0.48], [0, 0], [0.20, 0.48]] as const) {
        g.save();
        g.translate(x, 0.05);
        g.rotate(giro);
        poly(g, [[-0.06, 0.40], [-0.11, -0.10], [0, -0.46], [0.11, -0.10], [0.06, 0.40]], "#d3ea1f");
        g.restore();
      }
      break;
    case "cadillac":
      for (let i = 0; i < 3; i++) {
        poly(
          g,
          [[-0.40, -0.36 + i * 0.25], [0, -0.12 + i * 0.25], [0.40, -0.36 + i * 0.25],
            [0.40, -0.22 + i * 0.25], [0, 0.02 + i * 0.25], [-0.40, -0.22 + i * 0.25]],
          i === 1 ? "#cfb26e" : tinta,
        );
      }
      break;
    default: {
      // Escudo geométrico para equipo propio
      const variante = Math.abs(semilla) % 3;
      if (variante === 0) {
        poly(g, [[0, -0.46], [0.44, 0], [0, 0.46], [-0.44, 0]], acento);
        poly(g, [[0, -0.24], [0.22, 0], [0, 0.24], [-0.22, 0]], panel);
      } else if (variante === 1) {
        for (let i = 0; i < 3; i++) {
          poly(g, [[-0.40 + i * 0.28, 0.36], [-0.14 + i * 0.28, -0.38], [0.04 + i * 0.28, -0.38], [-0.22 + i * 0.28, 0.36]], i === 1 ? acento : tinta);
        }
      } else {
        g.strokeStyle = acento;
        g.lineWidth = 0.11;
        g.beginPath();
        g.arc(0, 0, 0.38, 0, Math.PI * 2);
        g.stroke();
        poly(g, [[-0.24, 0.22], [0, -0.28], [0.24, 0.22], [0.10, 0.22], [0, -0.02], [-0.10, 0.22]], tinta);
      }
      break;
    }
  }
  g.restore();
}

/** Mini isotipo geométrico de patrocinador (6 variantes limpias). */
function miniIcono(g: CanvasRenderingContext2D, idx: number, x: number, y: number, r: number, col: string) {
  g.save();
  g.translate(x, y);
  g.fillStyle = col;
  g.strokeStyle = col;
  g.lineWidth = Math.max(1.5, r * 0.28);
  switch (idx % 6) {
    case 0:
      g.beginPath();
      g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0);
      g.closePath(); g.fill();
      break;
    case 1:
      g.beginPath(); g.arc(0, 0, r * 0.85, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(0, 0, r * 0.32, 0, Math.PI * 2); g.fill();
      break;
    case 2:
      g.fillRect(-r, -r * 0.72, r * 2, r * 0.34);
      g.fillRect(-r * 0.65, -r * 0.16, r * 1.65, r * 0.34);
      g.fillRect(-r * 0.3, r * 0.40, r * 1.3, r * 0.34);
      break;
    case 3:
      g.beginPath();
      g.moveTo(-r, r * 0.75); g.lineTo(0, -r * 0.88); g.lineTo(r, r * 0.75);
      g.closePath(); g.stroke();
      break;
    case 4:
      g.beginPath();
      g.moveTo(-r * 0.8, -r * 0.75); g.lineTo(r * 0.25, 0); g.lineTo(-r * 0.8, r * 0.75);
      g.moveTo(-r * 0.15, -r * 0.75); g.lineTo(r * 0.9, 0); g.lineTo(-r * 0.15, r * 0.75);
      g.stroke();
      break;
    default:
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.stroke();
      break;
  }
  g.restore();
}

const FUENTE_LIMPIA = "'Titillium Web', 'Segoe UI', system-ui, sans-serif";
const FUENTE_TECNICA = "'Roboto Condensed', 'Titillium Web', system-ui, sans-serif";
const FUENTE_EDITORIAL = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";

function fuenteDeEquipo(tipo: TipografiaEquipo, tam: number): { font: string; tracking: number } {
  switch (tipo) {
    case "editorial":
      // Serif elegante en espalda/grande y sans geométrica limpia en rótulos pequeños para evitar pixelado en 3D
      return tam >= 22
        ? { font: `700 ${tam}px ${FUENTE_EDITORIAL}`, tracking: 0.20 }
        : { font: `600 ${tam}px ${FUENTE_LIMPIA}`, tracking: 0.22 };
    case "geometrica":
      return { font: `600 ${tam}px ${FUENTE_LIMPIA}`, tracking: 0.20 };
    case "escuderia":
      return { font: `700 ${tam}px ${FUENTE_LIMPIA}`, tracking: 0.14 };
    case "tecnica":
      return { font: `700 ${tam}px ${FUENTE_TECNICA}`, tracking: 0.12 };
  }
}

/**
 * Dibuja texto recto y profesional con tracking óptico real (compatible en todos los navegadores móviles),
 * sin falsas cursivas ni contornos gruesos que engorden las letras.
 */
function textoConTracking(
  g: CanvasRenderingContext2D,
  txt: string,
  x: number,
  y: number,
  tam: number,
  maxAncho: number,
  color: string,
  sombra: string,
  fontStr: string,
  trackingEm: number,
  escalaX: number,
) {
  const chars = Array.from(txt);
  if (!chars.length) return;
  g.save();
  g.font = fontStr;
  g.textAlign = "left";
  g.textBaseline = "middle";
  const paso = tam * trackingEm;
  const anchos = chars.map((ch) => g.measureText(ch).width);
  const anchoNatural = anchos.reduce((a, b) => a + b, 0) + paso * Math.max(0, chars.length - 1);
  const sx = escalaX * Math.min(1, maxAncho / Math.max(1, anchoNatural * escalaX));

  g.translate(x, y);
  g.scale(sx, 1);
  g.fillStyle = color;
  if (sombra) {
    g.shadowColor = sombra;
    g.shadowBlur = Math.max(1.5, tam * 0.08);
    g.shadowOffsetX = 0;
    g.shadowOffsetY = 0.6;
  }
  let cx = -anchoNatural / 2;
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], cx, 0);
    cx += anchos[i] + paso;
  }
  g.restore();
}

/** Nombre corporativo del equipo con su estilo tipográfico propio (sin faux-italic ni trazo grueso). */
function rotuloEquipo(
  g: CanvasRenderingContext2D,
  txt: string,
  x: number,
  y: number,
  tam: number,
  maxAncho: number,
  color: string,
  sombra: string,
  tipo: TipografiaEquipo,
  escalaX: number,
) {
  const { font, tracking } = fuenteDeEquipo(tipo, tam);
  textoConTracking(g, txt, x, y, tam, maxAncho, color, sombra, font, tracking, escalaX);
}

/** Rótulo de patrocinador o subtítulo técnico: recto, nítido y bien proporcionado. */
function rotulo(
  g: CanvasRenderingContext2D,
  txt: string,
  x: number,
  y: number,
  tam: number,
  maxAncho: number,
  color: string,
  sombra: string,
  estilo: "bold" | "sub" | "tecnico" = "bold",
  escalaX = 1,
) {
  const font = estilo === "sub"
    ? `400 ${tam}px ${FUENTE_LIMPIA}`
    : estilo === "tecnico"
      ? `700 ${tam}px ${FUENTE_TECNICA}`
      : `700 ${tam}px ${FUENTE_LIMPIA}`;
  const tracking = estilo === "sub" ? 0.28 : estilo === "tecnico" ? 0.10 : 0.12;
  textoConTracking(g, txt, x, y, tam, maxAncho, color, sombra, font, tracking, escalaX);
}

function pintarAtlas(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  eq: EquipacionEquipo,
  prenda: TipoPrendaV2,
  pilotoTag: string,
) {
  g.clearRect(0, 0, W, H);
  // Coordenadas normalizadas sobre 1024×512 (si el lienzo es 512×512, escalamos en X e Y).
  g.save();
  g.scale(W / 1024, H / 512);

  const esMono = prenda === "mono";
  const esCamisa = prenda === "camisa";
  const tieneCremalleraCentro = prenda === "chaqueta" || prenda === "chaleco";
  const pal = esMono ? eq.mono : eq.ropa;
  const fondoBase = esCamisa ? eq.ropa.camisa : pal.base;
  const tintaBase = tintaSobre(fondoBase);
  const oscuroBase = luminanciaHex(fondoBase) < 0.36;
  const sombraBase = oscuroBase ? "rgba(6,8,12,0.55)" : "";
  const fondoAlto = esMono && eq.mono.patron === "yugo" ? eq.mono.base : fondoBase;
  const tintaAlto = tintaSobre(fondoAlto);
  const sombraAlto = luminanciaHex(fondoAlto) < 0.36 ? "rgba(6,8,12,0.55)" : "";
  const acento = pal.acento;
  const textoEquipo = eq.nombre.replace(/[_-]/g, " ").trim().toUpperCase();
  const cortoEquipo = textoEquipo.replace(/\s+RACING$/i, "").trim() || textoEquipo;
  const hNom = hashNombre(eq.nombre);

  // Relaciones reales canvas→3D (para que las letras y emblemas salgan 1:1 sin achatarse):
  // Q1 pecho: ~2.10 | Q2 espalda: ~2.00 | Q3 mangas: ~3.80 | Q4a muslos: ~4.40 | Q4b cinturón: ~1.25
  const KX_PECHO = 2.05;
  const KX_ESPALDA = 2.00;
  const KX_MANGA = 3.70;
  const KX_MUSLO = 4.40;
  const KX_CINTO = 1.25;

  // =========================================================================
  // Q1 (0..512, 0..256): PECHO Y ABDOMEN
  // =========================================================================
  if (esMono) {
    // Pecho derecho (x≈148): proveedor técnico + patrocinador secundario
    rotulo(g, eq.proveedor, 148, 36, 13, 152, tintaAlto, sombraAlto, "sub", KX_PECHO);
    g.fillStyle = acento;
    g.fillRect(94, 49, 108, 2);
    rotulo(g, eq.marcas[5], 148, 65, 14, 152, tintaAlto, sombraAlto, "tecnico", KX_PECHO);

    // Pecho izquierdo / corazón (x≈356): emblema geométrico + nombre profesional del equipo
    g.save();
    g.translate(298, 52);
    g.scale(KX_PECHO, 1);
    dibujarEmblema(g, eq.emblema, 26, acento, tintaAlto, pal.panel, hNom);
    g.restore();
    rotuloEquipo(g, cortoEquipo, 384, 46, 14.5, 126, tintaAlto, sombraAlto, eq.tipografia, KX_PECHO);
    rotulo(g, "MOTORSPORT", 384, 63, 8.2, 120, acento, sombraAlto, "sub", KX_PECHO);

    // Patrocinador principal impreso directo sobre el Nomex
    g.save();
    g.translate(106, 112);
    g.scale(KX_PECHO, 1);
    miniIcono(g, hNom, 0, 0, 10, acento);
    g.restore();
    rotulo(g, eq.marcas[0], 280, 112, 26, 308, tintaBase, sombraBase, "bold", KX_PECHO);
    g.fillStyle = acento;
    g.fillRect(96, 134, 320, 2.5);

    // Fila media de abdomen (y≈164): dos socios equilibrados
    g.save(); g.translate(88, 164); g.scale(KX_PECHO, 1); miniIcono(g, hNom + 1, 0, 0, 7.5, acento); g.restore();
    rotulo(g, eq.marcas[1], 172, 164, 16, 140, tintaBase, sombraBase, "tecnico", KX_PECHO);
    g.save(); g.translate(284, 164); g.scale(KX_PECHO, 1); miniIcono(g, hNom + 2, 0, 0, 7.5, acento); g.restore();
    rotulo(g, eq.marcas[2], 368, 164, 16, 140, tintaBase, sombraBase, "tecnico", KX_PECHO);

    // Fila baja sobre el cinturón (y≈208) + código técnico ignífugo genérico
    rotulo(g, eq.marcas[3], 158, 208, 15, 150, tintaBase, sombraBase, "bold", KX_PECHO);
    rotulo(g, eq.marcas[4], 354, 208, 15, 150, tintaBase, sombraBase, "bold", KX_PECHO);
    rotulo(g, "SPEC 8856-PRO", 256, 238, 8.5, 190, tintaBase, sombraBase, "sub", KX_PECHO);
  } else if (esCamisa) {
    // Camisa ejecutiva de jefe de equipo: sobria y elegante
    const tintaCam = tintaSobre(eq.ropa.camisa);
    const sombraCam = luminanciaHex(eq.ropa.camisa) < 0.36 ? "rgba(6,8,12,0.5)" : "";
    g.save();
    g.translate(314, 56);
    g.scale(KX_PECHO, 1);
    dibujarEmblema(g, eq.emblema, 25, acento, tintaCam, eq.ropa.panel, hNom);
    g.restore();
    rotuloEquipo(g, cortoEquipo, 398, 51, 14, 126, tintaCam, sombraCam, eq.tipografia, KX_PECHO);
    rotulo(g, "RACING TEAM", 398, 67, 7.5, 120, acento, sombraCam, "sub", KX_PECHO);
    rotulo(g, eq.marcas[0], 148, 56, 15, 148, tintaCam, sombraCam, "bold", KX_PECHO);
  } else if (tieneCremalleraCentro) {
    // Chaqueta softshell / chaleco acolchado: cremallera central -> logos limpios a ambos lados
    rotulo(g, eq.marcas[0], 144, 52, 17, 152, tintaBase, sombraBase, "bold", KX_PECHO);
    g.fillStyle = acento;
    g.fillRect(88, 68, 112, 2);
    rotulo(g, eq.marcas[1], 144, 92, 14, 146, tintaBase, sombraBase, "tecnico", KX_PECHO);
    rotulo(g, eq.marcas[2], 144, 126, 13.5, 142, tintaBase, sombraBase, "tecnico", KX_PECHO);

    g.save();
    g.translate(310, 54);
    g.scale(KX_PECHO, 1);
    dibujarEmblema(g, eq.emblema, 26, acento, tintaBase, eq.ropa.panel, hNom);
    g.restore();
    rotuloEquipo(g, cortoEquipo, 398, 48, 14.5, 126, tintaBase, sombraBase, eq.tipografia, KX_PECHO);
    rotulo(g, eq.proveedor, 398, 66, 9, 116, acento, sombraBase, "sub", KX_PECHO);
    rotulo(g, eq.marcas[3], 366, 96, 14, 146, tintaBase, sombraBase, "tecnico", KX_PECHO);
    rotulo(g, eq.marcas[4], 366, 130, 13.5, 142, tintaBase, sombraBase, "tecnico", KX_PECHO);
  } else {
    // Polo de equipo / equipación de mecánico
    rotulo(g, eq.proveedor, 144, 42, 12, 144, tintaBase, sombraBase, "sub", KX_PECHO);
    rotulo(g, eq.marcas[1], 144, 67, 15, 148, tintaBase, sombraBase, "tecnico", KX_PECHO);

    g.save();
    g.translate(310, 54);
    g.scale(KX_PECHO, 1);
    dibujarEmblema(g, eq.emblema, 27, acento, tintaBase, eq.ropa.panel, hNom);
    g.restore();
    rotuloEquipo(g, cortoEquipo, 398, 48, 15, 128, tintaBase, sombraBase, eq.tipografia, KX_PECHO);
    rotulo(g, "RACING TEAM", 398, 66, 8, 120, acento, sombraBase, "sub", KX_PECHO);

    g.save(); g.translate(114, 118); g.scale(KX_PECHO, 1); miniIcono(g, hNom, 0, 0, 10, acento); g.restore();
    rotulo(g, eq.marcas[0], 280, 118, 25, 272, tintaBase, sombraBase, "bold", KX_PECHO);
    g.fillStyle = acento;
    g.fillRect(114, 140, 284, 2.5);

    rotulo(g, eq.marcas[2], 162, 172, 15, 146, tintaBase, sombraBase, "tecnico", KX_PECHO);
    rotulo(g, eq.marcas[3], 350, 172, 15, 146, tintaBase, sombraBase, "tecnico", KX_PECHO);
    if (prenda === "mecanico") {
      rotulo(g, eq.marcas[4], 256, 208, 16, 210, tintaBase, sombraBase, "bold", KX_PECHO);
    }
  }

  // =========================================================================
  // Q2 (512..1024, 0..256): ESPALDA
  // =========================================================================
  if (esCamisa) {
    const tintaCam = tintaSobre(eq.ropa.camisa);
    const sombraCam = luminanciaHex(eq.ropa.camisa) < 0.36 ? "rgba(6,8,12,0.5)" : "";
    g.save();
    g.translate(768, 42);
    g.scale(KX_ESPALDA, 1);
    dibujarEmblema(g, eq.emblema, 27, acento, tintaCam, eq.ropa.panel, hNom);
    g.restore();
    rotuloEquipo(g, textoEquipo, 768, 86, 22, 410, tintaCam, sombraCam, eq.tipografia, KX_ESPALDA);
  } else {
    g.save();
    g.translate(768, 38);
    g.scale(KX_ESPALDA, 1);
    dibujarEmblema(g, eq.emblema, 30, acento, tintaAlto, pal.panel, hNom);
    g.restore();
    rotuloEquipo(g, textoEquipo, 768, 90, 32, 438, tintaAlto, sombraAlto, eq.tipografia, KX_ESPALDA);
    g.fillStyle = acento;
    g.fillRect(584, 122, 368, 3);
    rotulo(g, eq.marcas[0], 768, 160, 30, 396, tintaBase, sombraBase, "bold", KX_ESPALDA);
    if (esMono) {
      rotulo(g, eq.marcas[2], 768, 212, 20, 320, tintaBase, sombraBase, "tecnico", KX_ESPALDA);
    } else {
      rotulo(g, "MOTORSPORT", 768, 212, 13.5, 360, tintaBase, sombraBase, "sub", KX_ESPALDA);
    }
  }

  // =========================================================================
  // Q3 (0..512, 256..512): MANGAS (cara exterior de ambos brazos)
  // =========================================================================
  const fondoManga = esCamisa
    ? eq.ropa.camisa
    : prenda === "chaleco"
      ? "#1b1f27"
      : esMono && eq.mono.patron === "diagonal"
        ? eq.mono.panel
        : pal.base;
  const tintaManga = tintaSobre(fondoManga);
  const sombraManga = luminanciaHex(fondoManga) < 0.36 ? "rgba(6,8,12,0.55)" : "";
  if (esCamisa) {
    rotulo(g, eq.marcas[1], 256, 314, 14, 380, tintaManga, sombraManga, "tecnico", KX_MANGA);
  } else {
    g.save();
    g.translate(106, 310);
    g.scale(KX_MANGA, 1);
    dibujarEmblema(g, eq.emblema, 17, acento, tintaManga, pal.panel, hNom);
    g.restore();
    rotulo(g, eq.marcas[4], 308, 310, 14.5, 300, tintaManga, sombraManga, "tecnico", KX_MANGA);
    g.fillStyle = acento;
    g.fillRect(76, 336, 360, 2.5);
    rotulo(g, eq.marcas[5], 256, 372, 15, 390, tintaManga, sombraManga, "bold", KX_MANGA);
    if (esMono || prenda === "chaqueta" || prenda === "mecanico") {
      rotulo(g, eq.marcas[1], 256, 432, 14.5, 370, tintaManga, sombraManga, "tecnico", KX_MANGA);
    }
  }

  // =========================================================================
  // Q4 (512..1024, 256..512): MUSLOS (arriba) + CINTURÓN DEL PILOTO (abajo)
  // =========================================================================
  if (esMono) {
    const fondoMuslo = eq.mono.patron === "diagonal" ? eq.mono.panel : eq.mono.base;
    const tintaMuslo = tintaSobre(fondoMuslo);
    const sombraMuslo = luminanciaHex(fondoMuslo) < 0.36 ? "rgba(6,8,12,0.55)" : "";

    rotulo(g, eq.marcas[2], 768, 308, 14, 430, tintaMuslo, sombraMuslo, "bold", KX_MUSLO);
    g.fillStyle = acento;
    g.fillRect(584, 338, 368, 2.5);
    rotulo(g, eq.marcas[3], 768, 374, 13.5, 420, tintaMuslo, sombraMuslo, "tecnico", KX_MUSLO);

    // Q4b: bordado del cinturón (y: 444..506 -> v: 0.01..0.133)
    const tintaCinto = tintaSobre(eq.mono.cinturon);
    const tag = pilotoTag || cortoEquipo;
    g.fillStyle = acento;
    g.fillRect(558, 469, 54, 12);
    g.fillRect(924, 469, 54, 12);
    rotulo(g, tag, 768, 475, 30, 296, tintaCinto, "rgba(0,0,0,0.45)", "bold", KX_CINTO);
  }

  g.restore();
}

/**
 * Textura RGBA de emblemas, patrocinadores y bordados de un equipo.
 * Compatible con la firma previa `marcasEquipo(nombre, mono)` y con el objeto de opciones completo.
 */
export function marcasEquipo(
  nombre: string,
  monoOrOpts: boolean | OpcionesMarcasV2 = false,
): THREE.Texture | null {
  if (typeof document === "undefined" || !nombre) return null;
  const opts: OpcionesMarcasV2 = typeof monoOrOpts === "boolean"
    ? { prenda: monoOrOpts ? "mono" : "polo" }
    : monoOrOpts;
  const prenda: TipoPrendaV2 = opts.prenda ?? "polo";
  const eq = equipacionDe(opts.equipoId, opts.color, opts.color2, nombre);
  const pilotoTag = prenda === "mono" ? etiquetaCinturon(opts.piloto) : "";
  const clave = `${prenda}|${eq.id}|${eq.nombre}|${eq.mono.base}|${eq.mono.panel}|${pilotoTag}`;
  const hit = cache.get(clave);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = prenda === "mono" ? 1024 : 512;
  c.height = 512;
  const g = c.getContext("2d")!;
  const dibuja = () => pintarAtlas(g, c.width, c.height, eq, prenda, pilotoTag);
  dibuja();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  // La fuente web puede llegar tras el primer fotograma: repintamos en cuanto esté cargada.
  if (document.fonts?.load) {
    void Promise.all([
      document.fonts.load(`600 40px 'Titillium Web'`),
      document.fonts.load(`700 40px 'Titillium Web'`),
      document.fonts.load(`700 40px 'Roboto Condensed'`),
    ]).then(() => {
      dibuja();
      tex.needsUpdate = true;
    }).catch(() => {});
  }

  if (cache.size >= MAX_CACHE) {
    const primera = cache.keys().next().value;
    if (primera) {
      cache.get(primera)?.dispose();
      cache.delete(primera);
    }
  }
  cache.set(clave, tex);
  return tex;
}
