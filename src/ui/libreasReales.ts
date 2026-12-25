// Libreas de los equipos reales de la parrilla de 2026, dibujadas a imitación de las de verdad (colores, reparto de
// zonas, emblemas, dorsales y fibra de carbono en los alerones). Coordenadas del coche: x hacia delante (−2,8 zaga a
// 3,15 punta del morro); en costados v es altura (0..1,3) y arriba v es el lado z (z > 0 derecha del piloto).

type G = CanvasRenderingContext2D;
type Pt = [number, number];

/** Polígono de bordes suaves (curvas por los puntos medios) o recto si sharp. */
function shape(g: G, pts: Pt[], fill: string | CanvasGradient, sharp = false) {
  g.fillStyle = fill; g.beginPath();
  if (sharp || pts.length < 3) pts.forEach(([x, v], i) => (i ? g.lineTo(x, v) : g.moveTo(x, v)));
  else {
    const n = pts.length, mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]); g.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], m[0], m[1]); }
  }
  g.closePath(); g.fill();
}
/** Línea suave por los puntos (franjas y filetes). */
function line(g: G, pts: Pt[], w: number, col: string) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = "butt"; g.lineJoin = "round"; g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const m: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; g.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
  const l = pts[pts.length - 1]; g.lineTo(l[0], l[1]); g.stroke();
}
const below = (cur: Pt[]): Pt[] => [[3.4, -0.4], ...cur, [cur[cur.length - 1][0], -0.4]];
const sym = (f: (s: number) => void) => { f(1); f(-1); };
const mir = (pts: Pt[], s: number): Pt[] => pts.map(([x, v]) => [x, v * s]);
const fwLE = (z: number) => 3.0 - 0.3 * Math.abs(z) / 0.95;
const gradX = (g: G, x0: number, c0: string, x1: number, c1: string) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };
const gradV = (g: G, v0: number, c0: string, v1: number, c1: string) => { const gr = g.createLinearGradient(0, v0, 0, v1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };
/** Fibra de carbono en los bajos del costado. */
const floorEdge = (g: G, top: boolean) => { if (!top) { g.fillStyle = "#101114"; g.fillRect(-4, -1, 8, 1.17); } };

/** En la vista superior, deja las láminas del alerón delantero en fibra de carbono vista (fuera del morro) con un acento opcional. */
function carbonFrontWing(g: G, top: boolean, accent?: string, tipCol?: string) {
  if (!top) return;
  sym((s) => {
    shape(g, mir([[3.3, 0.165], [3.3, 1.25], [2.05, 1.25], [2.05, 0.165]], s), "#131418", true);
    if (accent) line(g, [[fwLE(0.18), 0.18 * s], [fwLE(0.97), 0.97 * s]], 0.032, accent);
    if (tipCol) shape(g, mir([[2.95, 0.72], [2.95, 1.1], [2.1, 1.1], [2.1, 0.72]], s), tipCol, true);
  });
}

/** Alerones vistos desde arriba en las libreas con ficha: láminas delanteras, filete del borde y plano trasero. */
function alas(g: G, delante: string, filete: string, detras: string) {
  sym(s => {
    shape(g, mir([[3.3, 0.165], [3.3, 1.25], [2.05, 1.25], [2.05, 0.165]], s), delante, true);
    line(g, [[fwLE(0.18), 0.18 * s], [fwLE(0.97), 0.97 * s]], 0.032, filete);
  });
  // El color queda en el plano móvil. El fijo es de carbono y un corte a media pieza saldría mellado.
  g.fillStyle = "#101216"; g.fillRect(-2.8, -0.65, 0.92, 1.3);
  g.fillStyle = detras; g.fillRect(-2.8, -0.65, 0.5, 1.3);
}
/** Carbono del final de la carrocería, donde nacen los brazos de la suspensión trasera. */
const cola = (g: G) => shape(g, [[-1.16, 0.05], [-1.3, 0.56], [-1.95, 0.62], [-1.95, 0.05]], "#101216", true);

/** Dorsal de competición sobre el morro (arriba) o la aleta dorsal (costado). */
function raceNumber(g: G, top: boolean, num: string, col: string, outlineCol?: string) {
  g.save();
  if (top) {
    g.translate(1.9, 0); g.rotate(Math.PI / 2); g.scale(0.0016, 0.0016);
  } else {
    g.translate(-1.26, 0.87); g.scale(0.0018, -0.0018);
  }
  g.font = "italic 900 100px 'Titillium Web', 'Arial Narrow', sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  if (outlineCol) { g.lineWidth = 14; g.strokeStyle = outlineCol; g.strokeText(num, 0, 0); }
  g.fillStyle = col; g.fillText(num, 0, 0);
  g.restore();
}

/** Estrella de tres puntas (Mercedes). */
function drawStar(g: G, x: number, v: number, r: number, col: string) {
  g.fillStyle = col;
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
    g.beginPath(); g.moveTo(x + Math.cos(a) * r, v + Math.sin(a) * r);
    g.lineTo(x + Math.cos(a + 0.5) * r * 0.22, v + Math.sin(a + 0.5) * r * 0.22);
    g.lineTo(x + Math.cos(a - 0.5) * r * 0.22, v + Math.sin(a - 0.5) * r * 0.22);
    g.closePath(); g.fill();
  }
}

/** Toro embistiendo (Red Bull). */
function drawBull(g: G, cx: number, cy: number, sc: number, dir: number, col: string) {
  g.save(); g.translate(cx, cy); g.scale(sc * dir, sc);
  shape(g, [[0.14, -0.02], [0.16, 0.05], [0.06, 0.1], [-0.06, 0.09], [-0.14, 0.04], [-0.19, -0.02], [-0.11, -0.06], [0.02, -0.04]], col);
  shape(g, [[-0.12, 0.03], [-0.2, 0.06], [-0.26, 0.12], [-0.18, 0.02]], col, true);
  shape(g, [[0.12, -0.02], [0.19, -0.11], [0.14, -0.11], [0.07, -0.03]], col, true);
  shape(g, [[-0.08, -0.04], [-0.15, -0.11], [-0.19, -0.09], [-0.12, -0.02]], col, true);
  line(g, [[0.15, 0.04], [0.23, 0.09], [0.27, 0.05]], 0.022, col);
  g.restore();
}

function rotulo(g: G, nombre: string, ancho: number, color = "#fffefa") {
  return () => {
    g.fillStyle = color;
    g.font = (nombre === "VELTRA" ? "italic 900 " : "bold ") + "100px Arial, sans-serif";
    g.textBaseline = "middle"; g.textAlign = "center";
    g.scale(ancho / g.measureText(nombre).width, 0.013);
    g.fillText(nombre, 0, 4);
  };
}

/** Vinilos propios para las marcas del juego. Cada dibujo ocupa una unidad de alto. */
export function pintarVinilos(g: G, dorsales: string[], equipo: string) {
  const papaya = equipo === "mclaren", ficha = REAL_LIVERIES[equipo].vinilos;
  const blanco = "#fffefa", azul = "#0063b1", tinta = "#131821";
  function nimbo() {
    g.fillStyle = azul; g.beginPath(); g.arc(0, 0, 0.5, 0, 2 * Math.PI); g.fill();
    // Tres estelas horizontales recortadas en forma de ala.
    for (let i = 0; i < 3; i++) {
      const y = i * 0.155 - 0.205, x = i * 0.09 - 0.36;
      shape(g, [[x, y], [0.35 - i * 0.09, y], [0.25 - i * 0.09, y + 0.1], [x + 0.06, y + 0.1]], blanco, true);
    }
  }
  function lumen() {
    // Sol de ocho facetas con centro rojo.
    for (let i = 0; i < 8; i++) {
      shape(g, [[0.08, 0.16], [0.19, 0.42], [-0.08, 0.5], [-0.05, 0.21]], "#ffdc35", true);
      g.rotate(Math.PI / 4);
    }
  }
  // Segunda mitad del atlas. Dejar un margen transparente en cada recuadro
  // para el filtrado entre niveles. Los dos pilotos comparten todos los rótulos.
  function sello(id: keyof typeof VINILOS, dibujar: () => void, alto: number) {
    const [x, y, w, h] = VINILOS[id];
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x + w / 2, y + h / 2); g.scale(alto, alto);
    dibujar(); g.restore();
  }
  function numero(num: string, frontal: boolean) {
    g.font = "italic 900 144px 'Titillium Web', 'Arial Narrow', sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.scale(Math.min(1, 202 / g.measureText(num).width), 1);
    if (!ficha && frontal && !papaya) {
      g.lineWidth = 18; g.lineJoin = "round"; g.strokeStyle = tinta;
      g.strokeText(num, 0, 7);
    }
    g.fillStyle = ficha ? ficha.numero : papaya ? tinta : frontal ? blanco : "#e50920";
    g.fillText(num, 0, 7);
  }
  dorsales.forEach((num, i) => {
    sello(i ? "frente2" : "frente1", () => numero(num, true), 1);
    sello(i ? "lado2" : "lado1", () => numero(num, false), 1);
  });
  if (ficha) {
    const { marcas, acento, tintas } = ficha;
    const campos = ["veltra", "nimbo", "koru", "taiga", "orvane", "selna"] as const;
    campos.forEach((campo, i) => {
      sello(campo, rotulo(g, marcas[i], [4.9, 4.1, 3.8, 3.9, 4.75, 4.3][i], tintas?.[i] ?? blanco), [92, 54, 60, 72, 64, 66][i]);
    });
    for (const id of ["sol", "azul"] as const) sello(id, () => {
      g.fillStyle = acento;
      ficha.emblema(g);
    }, 166);
    return;
  }
  if (papaya) {
    // Mosaico y aspas de color originales para los patrocinios del MCL40.
    sello("azul", () => {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = tinta;
        g.fillRect(-0.45 + i * 0.32, -0.34 + i * 0.13, 0.25, 0.56);
      }
    }, 170);
    sello("sol", () => {
      for (const color of ["#ff4157", "#ffd428", "#00caab", "#318bff"]) {
        shape(g, [[-0.1, -0.48], [0.23, -0.36], [0.04, -0.04], [-0.16, -0.14]], color, true);
        g.rotate(Math.PI / 2);
      }
    }, 176);
    sello("veltra", rotulo(g, "ZEFIR", 4.65), 92);
    sello("nimbo", rotulo(g, "KAIVO", 4.2), 53);
    sello("koru", rotulo(g, "QORA", 3.65, tinta), 60);
    sello("taiga", rotulo(g, "OSTRA", 3.8), 72);
    sello("orvane", rotulo(g, "TRUMEO", 4.65, tinta), 64);
    sello("selna", rotulo(g, "BRISKA", 4.1, tinta), 66);
    return;
  }
  sello("azul", nimbo, 176);
  sello("sol", lumen, 176);
  sello("veltra", rotulo(g, "VELTRA", 5.15), 88);
  sello("nimbo", rotulo(g, "NIMBO", 4, tinta), 54);
  sello("koru", rotulo(g, "KORU", 3.65), 60);
  sello("taiga", rotulo(g, "TAIGA", 3.8), 72);
  sello("orvane", rotulo(g, "ORVANE", 4.65), 64);
  sello("selna", rotulo(g, "SELNA", 4.1), 66);
}

// Píxeles dentro de la lámina de 1024 × 512. La misma tabla alimenta Canvas y GLSL.
export const VINILOS = {
  frente1: [0, 0, 256, 192], frente2: [256, 0, 256, 192],
  lado1: [512, 0, 256, 192], lado2: [768, 0, 256, 192],
  azul: [0, 192, 192, 192], sol: [192, 192, 192, 192],
  veltra: [384, 192, 512, 128], nimbo: [384, 320, 256, 96], koru: [640, 320, 256, 96],
  taiga: [0, 384, 320, 128], orvane: [320, 416, 352, 96], selna: [672, 416, 320, 96],
} as const;

export interface RealLivery {
  paint(g: G, top: boolean, side: number): void;
  noPod?: boolean;
  numeros?: [number, number];
  vinilos?: {
    /** Los colores grises, blancos y negros los ajusta el sombreador al fondo. Los demás salen tal cual. */
    numero: string;
    acento: string;
    /** Pontón, toma de aire, morro, tapa del motor, deriva trasera y flancos. */
    marcas: [string, string, string, string, string, string];
    tintas?: Partial<Record<number, string>>;
    /** Fondo y tinta de los rótulos del alerón trasero y del delantero. */
    alas?: { trasera?: [string, string]; delantera?: [string, string] };
    emblema(g: G): void;
  };
}

// Espacio reservado en las dos vistas laterales para los rótulos de las alas.
export function pintarAlas(g: G, equipo: string, trasera: boolean) {
  const ficha = REAL_LIVERIES[equipo].vinilos;
  if (!ficha) return;
  g.save();
  const [fondo, tinta] = (trasera ? ficha.alas?.trasera : ficha.alas?.delantera) ?? ["#14161b", "#fffefa"];
  g.fillStyle = fondo; g.fillRect(0.65, 1.06, 2.45, 0.24);
  g.translate(1.875, 1.18); g.scale(0.16, -0.145);
  rotulo(g, ficha.marcas[trasera ? 0 : 4], trasera ? 11.6 : 9.6, tinta)();
  g.restore();
}

export const REAL_LIVERIES: Record<string, RealLivery> = {
  // Mercedes W17. Negro casi completo, filete turquesa del morro al pontón y tres cortes plateados en el hombro.
  mercedes: {
    numeros: [63, 12],
    vinilos: {
      numero: "#fffefa", acento: "#00cdb8",
      marcas: ["AEROLIQ", "VANTA", "EONIX", "SOLVANE", "NORDEN", "VANTA"],
      emblema(g) {
        g.beginPath(); g.moveTo(0.34, -0.49); g.quadraticCurveTo(-0.74, 0.04, -0.17, 0.42);
        g.lineTo(0.24, -0.16); g.lineTo(0, 0.46); g.quadraticCurveTo(0.53, 0.39, 0.34, -0.49); g.fill();
      },
    },
    paint(g, top) {
      const negro = "#15171a", plata = "#c3c9cf", turquesa = "#00c9b7";
      g.fillStyle = negro; g.fillRect(-4, -2, 8, 4);
      if (top) {
        // La plata del morro se apaga hacia el habitáculo.
        shape(g, [[3.4, -0.2], [3.4, 0.2], [1.2, 0.2], [1.2, -0.2]], gradX(g, 3.1, plata, 1.5, negro), true);
        sym(s => {
          line(g, mir([[3.1, 0.06], [2.2, 0.1], [1.3, 0.17], [0.7, 0.3]], s), 0.03, turquesa);
          line(g, mir([[0.62, 0.37], [0.1, 0.42], [-0.5, 0.4], [-1.2, 0.36]], s), 0.026, turquesa);
        });
        // Tres cortes plateados en el hombro del pontón.
        sym(s => {
          for (let i = 0; i < 3; i++) {
            const x = -0.12 - i * 0.15;
            shape(g, mir([[x, 0.33], [x - 0.075, 0.33], [x - 0.235, 0.8], [x - 0.16, 0.8]], s), ["#e6eaee", plata, "#8d959d"][i], true);
          }
        });
        alas(g, negro, turquesa, negro);
      } else {
        // Trama de rombos que se pierde hacia la aleta.
        for (let i = 0; i < 26; i++) {
          const x = -0.72 - (i % 9) * 0.085, v = 0.7 + Math.floor(i / 9) * 0.075 + (i % 2) * 0.03, t = 0.02 - (i % 9) * 0.0012;
          shape(g, [[x - t, v], [x, v + t], [x + t, v], [x, v - t]], "#41474e", true);
        }
        line(g, [[2.1, 0.33], [1.2, 0.5], [0.7, 0.57], [0.2, 0.572], [-0.6, 0.57], [-1.2, 0.6], [-1.9, 0.63]], 0.026, turquesa);
        line(g, [[0.5, 0.29], [-0.3, 0.27], [-1.3, 0.33]], 0.012, plata);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = turquesa; g.fillRect(-2.8, 0.7, 0.92, 0.02);
      }
    },
  },

  // SF-26 de presentación. Decoración propia con patrocinadores ficticios.
  ferrari: {
    numeros: [16, 44],
    paint(g, top, side) {
      const rojo = "#e2081c", blanco = "#faf9f5", carbono = "#141519";
      g.fillStyle = rojo; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym((s) => {
          const borde = mir([[-1.85, 0.045], [-1.12, 0.115], [-0.36, 0.19], [0.12, 0.32],
            [0.54, 0.345], [0.96, 0.29], [1.19, 0.135], [1.24, 0]], s);
          shape(g, [[-1.85, -0.02 * s], ...borde, [1.24, -0.02 * s]], blanco, true);
          line(g, borde, 0.016, carbono);
          // Filete que sigue el estrechamiento del morro y remata en la punta.
          line(g, mir([[1.25, 0.218], [1.78, 0.168], [2.4, 0.121], [2.9, 0.076]], s), 0.014, blanco);
          line(g, mir([[0.63, 0.73], [0.28, 0.78], [-0.35, 0.74], [-1.18, 0.49]], s), 0.022, "#a3081a");
        });
        g.fillStyle = carbono; g.fillRect(-2.8, -0.65, 0.92, 1.3);
        g.fillStyle = rojo; g.fillRect(-2.55, -0.56, 0.37, 1.12);
        carbonFrontWing(g, top, rojo);
        sym(s => {
          line(g, mir([[2.59, 0.18], [2.4, 0.44], [2.33, 0.71]], s), 0.023, rojo);
          line(g, mir([[2.99, 0.19], [2.88, 0.45], [2.79, 0.72]], s), 0.012, blanco);
        });
      } else {
        const borde: Pt[] = [[-1.88, 0.61], [-1.22, 0.705], [-0.32, 0.76], [0.13, 0.635],
          [0.64, 0.56], [1.03, 0.58], [1.24, 0.67]];
        shape(g, [[-1.88, 1.4], ...borde, [1.24, 1.4]], blanco, true);
        line(g, borde, 0.018, carbono);
        line(g, [[1.12, 0.49], [1.85, 0.31], [2.9, 0.16]], 0.014, blanco);
        const bajos: Pt[] = [[-1.84, 0.27], [-1.1, 0.22], [-0.5, 0.225], [0.23, 0.31], [0.68, 0.44]];
        shape(g, [...bajos, [0.68, 0], [-1.84, 0]], carbono, true);
        line(g, bajos, 0.016, "#ff5860");
        floorEdge(g, false);
        g.fillStyle = carbono; g.fillRect(-2.8, 0.42, 0.9, 0.8);
        g.fillStyle = rojo; g.fillRect(-2.8, 0.89, 0.9, 0.2);
        line(g, [[-2.45, 0.68], [-2.16, 0.69], [-1.87, 0.76]], 0.024, rojo);
        shape(g, [[2.08, 0.03], [2.32, 0.365], [2.74, 0.25], [3.1, 0.15], [3.1, 0.03]], carbono, true);
        line(g, [[2.34, 0.29], [2.62, 0.215], [2.99, 0.143]], 0.029, rojo);
        // Vinilos de los alerones en el espacio libre sobre el morro.
        g.save();
        g.fillStyle = side > 0 ? "#da0e23" : "#12141a";
        g.fillRect(0.65, 1.06, 2.45, 0.24);
        g.translate(1.875, 1.18); g.scale(0.16, side > 0 ? -0.134 : -0.148);
        rotulo(g, side > 0 ? "VELTRA" : "KORU", side > 0 ? 11.6 : 10)();
        g.restore();
      }
    },
  },

  // Red Bull RB22. Azul brillante, tapa amarilla con cuña roja y morro a juego.
  redbull: {
    numeros: [3, 6],
    vinilos: {
      numero: "#fffefa", acento: "#ed2548",
      marcas: ["VORTEX", "NAVYX", "KILOX", "TORVA", "SCANDRA", "AXION"],
      alas: { delantera: ["#102a86", "#fffefa"] },
      emblema(g) {
        g.beginPath(); g.arc(0, 0, 0.41, 0, Math.PI * 2); g.fillStyle = "#ffcf14"; g.fill();
        shape(g, [[-0.47, 0.2], [0.49, -0.46], [0.18, 0.1], [-0.12, 0.06], [-0.29, 0.4]], "#ef153d", true);
      },
    },
    paint(g, top) {
      const azul = "#102a86", noche = "#0a1230", rojo = "#d9102f", oro = "#ffbe0a", blanco = "#fffefa";
      g.fillStyle = azul; g.fillRect(-4, -2, 8, 4);
      if (top) {
        alas(g, azul, rojo, noche);
        shape(g, [[3.4, -0.165], [3.4, 0.165], [2.42, 0.165], [2.24, 0], [2.42, -0.165]], oro, true);
        // Dos rayos rojos que se cruzan con el amarillo.
        sym(s => shape(g, mir([[2.72, 0.02], [2.46, 0.17], [2.05, 0.17], [2.3, 0.05]], s), rojo, true));
      } else {
        g.fillStyle = gradV(g, 0.5, azul, 0.24, noche); g.fillRect(-2, 0, 2.7, 0.5);
        shape(g, [[0.1, 1.3], [-0.95, 1.3], [-1.02, 0.73], [-0.3, 0.7], [0.1, 0.76]], oro, true);
        const rayo: Pt[] = [[-0.3, 1.3], [-1.3, 1.3], [-1.86, 0.72], [-1.3, 0.76], [-1.18, 0.7], [-0.72, 0.725], [-0.42, 0.78], [-0.5, 0.86]];
        shape(g, rayo, rojo, true);
        line(g, [[-1.86, 0.71], [-1.3, 0.748], [-1.18, 0.688], [-0.72, 0.712], [-0.41, 0.77]], 0.014, blanco);
        line(g, [[0.6, 0.3], [-0.3, 0.27], [-1.3, 0.33], [-1.9, 0.4]], 0.018, rojo);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = noche; g.fillRect(-2.8, 0.42, 0.92, 0.3);
      }
    },
  },

  // MCL40 de presentación. La banda antracita cruza la tapa y cae sobre el pontón.
  mclaren: {
    numeros: [1, 81],
    paint(g, top, side) {
      const papaya = "#ff8009", antracita = "#212329", carbono = "#101217", verde = "#006569";
      g.fillStyle = papaya; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym(s => {
          shape(g, mir([[-1.9, 0.42], [-1.4, 0.29], [-0.97, 0.24], [-0.55, 0.34],
            [0.18, 0.42], [0.7, 0.46], [0.73, 0.66], [0.24, 0.78], [-0.64, 0.68], [-1.9, 0.5]], s), antracita);
          shape(g, mir([[-1.48, 0], [-1.29, 0.16], [-0.46, 0.28], [0.12, 0.1], [0.16, 0]], s), antracita, true);
          shape(g, mir([[-0.74, 0], [-0.54, 0.14], [-0.04, 0.15], [0.06, 0]], s), verde, true);
          line(g, mir([[0.65, 0.69], [0.34, 0.8], [-0.18, 0.79], [-1.13, 0.5]], s), 0.036, papaya);
          line(g, mir([[1.05, 0.254], [1.71, 0.19], [2.78, 0.1]], s), 0.019, antracita);
        });
        carbonFrontWing(g, true, papaya);
        sym(s => shape(g, mir([[2.29, 0.69], [2.57, 0.19], [2.83, 0.2], [2.66, 0.69]], s), papaya, true));
        g.fillStyle = carbono; g.fillRect(-2.8, -0.63, 0.93, 1.26);
        g.fillStyle = papaya; g.fillRect(-2.35, -0.5, 0.46, 1.0);
      } else {
        shape(g, [[-1.6, 1.22], [-0.54, 1.22], [0.17, 0.66], [0.54, 0.55],
          [-0.39, 0.29], [-0.98, 0.69]], antracita, true);
        shape(g, [[-1.4, 0.18], [-0.45, 0.36], [0.5, 0.47], [0.68, 0.55],
          [0.62, 0.26], [-0.36, 0.15]], antracita, true);
        shape(g, [[-0.84, 1.19], [0.06, 1.19], [0.06, 0.94], [-0.42, 0.95]], verde, true);
        shape(g, [[-1.9, 0.27], [-0.58, 0.18], [0.55, 0.35], [1.14, 0.46],
          [2.84, 0.16], [3.15, 0.1], [3.15, 0], [-1.9, 0]], carbono, true);
        floorEdge(g, false);
        g.fillStyle = carbono; g.fillRect(-2.8, 0.25, 0.95, 0.42);
        g.fillStyle = carbono; g.fillRect(2.07, 0.01, 1.08, 0.38);
        shape(g, [[2.3, 0.34], [2.86, 0.185], [2.94, 0.12], [2.62, 0.12]], papaya, true);
        // Reserva superior para leer los rótulos en el sentido de cada ala.
        g.save();
        g.fillStyle = papaya; g.fillRect(0.65, 1.06, 2.45, 0.24);
        g.translate(1.875, 1.18); g.scale(0.16, -0.14);
        rotulo(g, side > 0 ? "KAIVO" : "OSTRA", side > 0 ? 11 : 9.5, carbono)();
        g.restore();
      }
      g.fillStyle = antracita; g.fillRect(2.79, top ? -0.15 : 0, 0.45, 0.3);
    },
  },

  // Racing Bulls VCARB 03. Blanco con barrido azul en la zaga, tapa amarilla y roja y bajos negros.
  racingbulls: {
    numeros: [30, 41],
    vinilos: {
      numero: "#1431a6", acento: "#e8203a",
      marcas: ["NUVIA", "PAYLO", "KORDA", "TORVA", "FINTRA", "HELIX"],
      tintas: { 5: "#e8203a" },
      alas: { trasera: ["#e9ebee", "#1431a6"], delantera: ["#e6e8eb", "#e8203a"] },
      emblema(g) {
        // Dos cuñas enfrentadas dentro de un rombo.
        shape(g, [[-0.46, 0], [0, -0.46], [0, -0.1], [-0.2, 0.1], [0, 0.46]], "#1431a6", true);
        shape(g, [[0.46, 0], [0, 0.46], [0, 0.1], [0.2, -0.1], [0, -0.46]], "#e8203a", true);
      },
    },
    paint(g, top) {
      const blanco = "#e6e8eb", negro = "#101216", azul = "#1431a6", rojo = "#e01b2f", oro = "#ffc010";
      g.fillStyle = blanco; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym(s => {
          shape(g, mir([[-0.75, 0.3], [-0.4, 0.72], [-0.6, 1.2], [-1.9, 1.2], [-1.9, 0.2]], s), azul, true);
          line(g, mir([[1.3, 0.2], [0.95, 0.27], [0.6, 0.33]], s), 0.03, azul);
        });
        alas(g, blanco, azul, "#e9ebee");
        shape(g, [[3.4, -0.165], [3.4, 0.165], [2.58, 0.165], [2.42, 0], [2.58, -0.165]], oro, true);
        sym(s => shape(g, mir([[2.8, 0.03], [2.6, 0.17], [2.22, 0.17], [2.45, 0.05]], s), rojo, true));
      } else {
        shape(g, [[-0.62, 0.1], [-0.98, 0.42], [-1.12, 0.6], [-1.35, 0.71], [-1.95, 0.71], [-1.95, 0.1]], azul, true);
        shape(g, [[0.1, 1.3], [-0.95, 1.3], [-1.0, 0.73], [-0.3, 0.7], [0.1, 0.76]], oro, true);
        shape(g, [[-0.3, 1.3], [-1.2, 1.3], [-1.2, 0.71], [-0.72, 0.725], [-0.42, 0.78], [-0.5, 0.86]], rojo, true);
        // Bajos negros del chasis y del pontón.
        shape(g, [[2.16, 0.05], [2.16, 0.3], [1.3, 0.41], [0.66, 0.42], [0.45, 0.29], [-0.4, 0.23], [-1.95, 0.29], [-1.95, 0.05]], negro, true);
        line(g, [[2.16, 0.31], [1.3, 0.42], [0.66, 0.43]], 0.018, azul);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = negro; g.fillRect(-2.8, 0.3, 0.92, 0.9);
      }
    },
  },

  // Alpine A526. Azul metalizado que cae a negro, zaga y derivas rosas y morro rosa por dentro.
  alpine: {
    numeros: [10, 43],
    vinilos: {
      numero: "#fffefa", acento: "#ff5fae",
      marcas: ["LYMA", "ARVEN", "OSMO", "CIRRUS", "VELIA", "MARE"],
      tintas: { 0: "#ff5fae" },
      alas: { trasera: ["#101a3c", "#ff5fae"], delantera: ["#12151f", "#fffefa"] },
      emblema(g) {
        // Gota partida en tres láminas.
        for (let i = 0; i < 3; i++) shape(g, [[-0.42 + i * 0.27, 0.4], [-0.1 + i * 0.27, -0.44], [0.08 + i * 0.27, -0.44], [-0.24 + i * 0.27, 0.4]], "#ff5fae", true);
      },
    },
    paint(g, top) {
      const azul = "#0d53d8", noche = "#0a1433", rosa = "#ff5fae", negro = "#101319";
      g.fillStyle = azul; g.fillRect(-4, -2, 8, 4);
      if (top) {
        // Banda rosa del habitáculo al morro con la punta azul.
        shape(g, [[2.72, 0], [2.3, 0.075], [1.2, 0.13], [0.8, 0.2], [0.8, -0.2], [1.2, -0.13], [2.3, -0.075]], rosa, true);
        sym(s => {
          shape(g, mir([[-0.72, 0.3], [-1.0, 0.8], [-1.95, 0.8], [-1.95, 0.2]], s), rosa, true);
          line(g, mir([[0.6, 0.37], [0.1, 0.42], [-0.6, 0.4]], s), 0.02, rosa);
        });
        alas(g, negro, rosa, noche);
      } else {
        g.fillStyle = gradV(g, 0.62, azul, 0.26, noche); g.fillRect(-2, 0, 4.2, 0.62);
        // Corte rosa de la zaga, con dos láminas sueltas por delante.
        shape(g, [[-1.06, 0.1], [-1.25, 0.72], [-1.29, 0.95], [-1.95, 0.95], [-1.95, 0.1]], rosa, true);
        for (let i = 0; i < 2; i++) {
          const x = -1.0 + i * 0.065, w = 0.045 - i * 0.017;
          shape(g, [[x, 0.1], [x + w, 0.1], [x + w - 0.19, 0.72], [x - 0.19, 0.72]], rosa, true);
        }
        cola(g);
        floorEdge(g, false);
        g.fillStyle = rosa; g.fillRect(2.16, 0, 1.2, 0.42);
        g.fillStyle = rosa; g.fillRect(-2.8, 0.4, 0.92, 0.8);
      }
    },
  },

  // Haas VF-26. Blanco con toma y alerón rojos, corte negro en la tapa y bajos en carbono.
  haas: {
    numeros: [31, 87],
    vinilos: {
      numero: "#141820", acento: "#e10a17",
      marcas: ["GRANTEK", "RUVO", "MODEX", "TAIRO", "CASTELL", "ORBIS"],
      alas: { trasera: ["#d90b18", "#fffefa"], delantera: ["#e6e6e7", "#d90b18"] },
      emblema(g) {
        // Tuerca abierta con una muesca diagonal.
        g.lineWidth = 0.2; g.strokeStyle = "#e10a17"; g.beginPath();
        for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i * Math.PI / 3) * 0.36, Math.sin(i * Math.PI / 3) * 0.36);
        g.stroke();
      },
    },
    paint(g, top) {
      const blanco = "#e6e6e7", negro = "#121316", rojo = "#e10a17";
      g.fillStyle = blanco; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym(s => {
          line(g, mir([[3.1, 0.085], [2.2, 0.128], [1.35, 0.185]], s), 0.03, rojo);
          shape(g, mir([[1.35, 0.17], [1.0, 0.13], [0.8, 0.3], [1.1, 0.3]], s), negro, true);
          shape(g, mir([[-0.95, 0.3], [-1.2, 0.8], [-1.95, 0.8], [-1.95, 0.2]], s), negro, true);
        });
        shape(g, [[3.4, -0.165], [3.4, 0.165], [2.92, 0.165], [2.8, 0], [2.92, -0.165]], rojo, true);
        alas(g, blanco, rojo, rojo);
      } else {
        g.fillStyle = rojo; g.fillRect(-0.42, 0.92, 0.6, 0.4);
        // Corte negro diagonal con remate rojo detrás.
        shape(g, [[-0.4, 1.3], [-0.62, 1.3], [-1.02, 0.9], [-0.42, 0.93]], negro, true);
        shape(g, [[-1.0, 1.0], [-1.2, 1.0], [-1.95, 0.74], [-1.95, 0.6], [-1.28, 0.68]], rojo, true);
        // Cuña roja que nace en el habitáculo y se abre hacia la zaga.
        shape(g, [[0.02, 0.69], [-1.0, 0.655], [-1.95, 0.56], [-1.95, 0.45], [-1.2, 0.575], [-0.4, 0.655]], rojo, true);
        shape(g, [[2.16, 0.05], [2.16, 0.27], [1.3, 0.4], [0.68, 0.4], [0.45, 0.28], [-0.5, 0.23], [-1.1, 0.29], [-1.95, 0.42], [-1.95, 0.05]], negro, true);
        line(g, [[2.16, 0.285], [1.3, 0.415], [0.68, 0.415]], 0.024, rojo);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = negro; g.fillRect(-2.8, 0.3, 0.92, 0.36);
      }
    },
  },

  // Audi R26. Titanio satinado delante, corte rojo lava en el pontón y zaga en carbono.
  audi: {
    numeros: [27, 5],
    vinilos: {
      numero: "#ff3a12", acento: "#ff3a12",
      marcas: ["REVANT", "KINO", "QUARZ", "OLMEC", "FERRUM", "NEXIA"],
      alas: { trasera: ["#121316", "#ff3a12"], delantera: ["#aaa9a4", "#141820"] },
      emblema(g) {
        // Tres barras escalonadas.
        for (let i = 0; i < 3; i++) g.fillRect(-0.44 + i * 0.3, 0.38 - 0.28 * (i + 1), 0.22, 0.28 * (i + 1));
      },
    },
    paint(g, top) {
      const titanio = "#b4b3ae", humo = "#85847f", negro = "#121316", lava = "#ff3a12", ambar = "#ff8a1c";
      g.fillStyle = titanio; g.fillRect(-4, -2, 8, 4);
      if (top) {
        g.fillStyle = negro; g.fillRect(-4, -2, 2.95, 4);
        sym(s => shape(g, mir([[-0.62, 0.3], [-0.72, 0.8], [-1.15, 0.8], [-1.15, 0.3]], s), gradX(g, -0.65, lava, -1.1, ambar), true));
        alas(g, "#aaa9a4", humo, negro);
      } else {
        g.fillStyle = gradV(g, 0.66, titanio, 0.24, humo); g.fillRect(-2, 0, 4.2, 0.66);
        // La tapa cambia a negro detrás de la toma. El corte baja en diagonal hasta el suelo.
        shape(g, [[-0.4, 1.3], [-0.34, 0.9], [-0.42, 0.7], [-0.62, 0.62], [-0.78, 0.4], [-0.66, 0.05], [-2, 0.05], [-2, 1.3]], negro, true);
        shape(g, [[-0.62, 0.62], [-0.78, 0.4], [-0.66, 0.05], [-1.0, 0.05], [-1.16, 0.42], [-1.02, 0.66]], gradX(g, -0.66, lava, -1.1, ambar), true);
        g.fillStyle = lava; g.fillRect(-0.09, 0.92, 0.3, 0.3);
        shape(g, [[2.16, 0.05], [2.16, 0.24], [1.3, 0.35], [0.68, 0.36], [0.4, 0.28], [-0.5, 0.24], [-0.7, 0.05]], negro, true);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = humo; g.fillRect(2.16, 0, 1.2, 0.42);
        g.fillStyle = negro; g.fillRect(-2.8, 0.3, 0.92, 0.9);
        g.fillStyle = lava; g.fillRect(-2.8, 1.0, 0.92, 0.025);
      }
    },
  },

  // Williams FW48. Azul brillante, pontón con ola celeste y blanca y toma negra y cobre.
  williams: {
    numeros: [55, 23],
    vinilos: {
      numero: "#fffefa", acento: "#38b6f5",
      marcas: ["KOMETA", "VOLTIA", "BARLEN", "ATLYS", "KRONA", "STENMAR"],
      alas: { trasera: ["#111317", "#fffefa"], delantera: ["#f3f5f8", "#1546d2"] },
      emblema(g) {
        // Dos velas superpuestas.
        shape(g, [[-0.42, 0.42], [-0.02, -0.46], [0.02, 0.42]], "#fffefa", true);
        shape(g, [[0.08, 0.42], [0.08, -0.16], [0.42, 0.42]], "#38b6f5", true);
      },
    },
    paint(g, top) {
      const azul = "#1546d2", negro = "#111317", celeste = "#38b6f5", blanco = "#f3f5f8", cobre = "#c9762c";
      g.fillStyle = azul; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym(s => {
          line(g, mir([[2.95, 0.085], [2.2, 0.125], [1.3, 0.19], [0.8, 0.29]], s), 0.018, celeste);
          shape(g, mir([[0.62, 0.72], [0.2, 0.76], [-0.5, 0.62], [-1.2, 0.42], [-1.2, 0.8], [0.62, 0.85]], s), celeste, true);
        });
        alas(g, blanco, azul, negro);
      } else {
        // La pila de la toma: cabeza de cobre y cuerpo negro.
        g.fillStyle = negro; g.fillRect(-0.6, 0.93, 0.8, 0.4);
        g.fillStyle = cobre; g.fillRect(-0.16, 0.93, 0.4, 0.4);
        // Ola del pontón: celeste delante, blanca detrás y suelo negro.
        shape(g, [[0.66, 0.56], [0.2, 0.555], [-0.4, 0.56], [-1.0, 0.6], [-1.5, 0.66], [-1.95, 0.66], [-1.95, 0.05], [0.66, 0.05]], celeste);
        shape(g, [[0.12, 0.54], [-0.4, 0.555], [-1.0, 0.585], [-1.5, 0.64], [-1.95, 0.64], [-1.95, 0.05], [-0.4, 0.05], [-0.1, 0.3]], blanco);
        shape(g, [[2.16, 0.05], [2.16, 0.24], [1.3, 0.35], [0.68, 0.36], [0.3, 0.3], [-0.5, 0.25], [-1.95, 0.31], [-1.95, 0.05]], negro, true);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = negro; g.fillRect(2.16, 0, 1.2, 0.42);
        g.fillStyle = blanco; g.fillRect(-2.8, 0.42, 0.92, 0.3);
      }
    },
  },

  // Aston Martin AMR26. Verde satinado, bajos negros, filete lima y plano trasero celeste.
  astonmartin: {
    numeros: [14, 18],
    vinilos: {
      numero: "#fffefa", acento: "#d3ea1f",
      marcas: ["ARGENTO", "COREA", "NEXUM", "MADERA", "COBALT", "BASTION"],
      alas: { trasera: ["#3aa6de", "#fffefa"] },
      emblema(g) {
        // Tres plumas en abanico.
        for (const [x, giro] of [[-0.2, -0.5], [0, 0], [0.2, 0.5]]) {
          g.save(); g.translate(x, 0.05); g.rotate(giro);
          shape(g, [[-0.06, 0.4], [-0.11, -0.1], [0, -0.48], [0.11, -0.1], [0.06, 0.4]], "#d3ea1f", true);
          g.restore();
        }
      },
    },
    paint(g, top) {
      const verde = "#00705f", hondo = "#01483f", negro = "#101314", lima = "#d3ea1f";
      g.fillStyle = verde; g.fillRect(-4, -2, 8, 4);
      if (top) {
        sym(s => {
          // Destello lima en el hombro del pontón.
          shape(g, mir([[-0.12, 0.42], [-0.45, 0.7], [-1.2, 0.62], [-1.2, 0.36]], s), gradX(g, -0.15, lima, -0.95, verde), true);
          line(g, mir([[2.7, 0.092], [2.2, 0.128], [1.3, 0.19]], s), 0.018, lima);
        });
        alas(g, negro, lima, "#3aa6de");
      } else {
        g.fillStyle = gradV(g, 0.7, verde, 0.3, hondo); g.fillRect(-2, 0, 4.2, 0.7);
        shape(g, [[2.16, 0.05], [2.16, 0.27], [1.3, 0.38], [0.68, 0.38], [0.45, 0.31], [-0.4, 0.27], [-1.0, 0.31], [-1.95, 0.42], [-1.95, 0.05]], negro, true);
        line(g, [[2.16, 0.285], [1.3, 0.395], [0.68, 0.395], [0.45, 0.325], [-0.4, 0.285], [-1.0, 0.325], [-1.95, 0.435]], 0.018, lima);
        g.fillStyle = lima; g.fillRect(-0.1, 0.92, 0.05, 0.4);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = hondo; g.fillRect(-2.8, 0.42, 0.92, 0.8);
        g.fillStyle = lima; g.fillRect(-2.8, 0.7, 0.92, 0.018);
      }
    },
  },

  // Cadillac. Un costado blanco y otro negro: cada lado se funde hacia la zaga con el color del contrario.
  cadillac: {
    numeros: [11, 77],
    vinilos: {
      numero: "#fffefa", acento: "#c6a765",
      marcas: ["TRIGON", "HUDSON", "SIERRA", "COREVA", "IVERS", "LARKIN"],
      emblema(g) {
        // Galones apilados.
        for (let i = 0; i < 3; i++) shape(g, [[-0.4, -0.38 + i * 0.26], [0, -0.14 + i * 0.26], [0.4, -0.38 + i * 0.26], [0.4, -0.24 + i * 0.26], [0, i * 0.26], [-0.4, -0.24 + i * 0.26]], "#c6a765", true);
      },
    },
    paint(g, top, side) {
      const blanco = "#e2e4e7", negro = "#111215", cromo = "#a5abb2";
      if (top) {
        g.fillStyle = negro; g.fillRect(-4, 0, 8, 2);
        g.fillStyle = blanco; g.fillRect(-4, -2, 8, 2);
        alas(g, negro, cromo, negro);
        line(g, [[3.4, 0], [2.06, 0]], 0.02, cromo);
      } else {
        const base = side < 0 ? blanco : negro, contra = side < 0 ? negro : blanco;
        g.fillStyle = base; g.fillRect(-4, -2, 8, 4);
        // Lamas que se ensanchan hasta cubrir la zaga.
        for (let i = 0; i < 9; i++) {
          const x = -0.98 - i * 0.1, w = 0.012 + i * 0.011;
          shape(g, [[x, 0.05], [x - w, 0.05], [x - w - 0.14, 0.67], [x - 0.14, 0.67]], contra, true);
        }
        line(g, [[2.1, 0.33], [1.2, 0.49], [0.7, 0.55]], 0.016, cromo);
        shape(g, [[2.16, 0.05], [2.16, 0.24], [1.3, 0.35], [0.68, 0.36], [0.4, 0.28], [-0.5, 0.24], [-1.95, 0.3], [-1.95, 0.05]], "#111215", true);
        line(g, [[0.68, 0.375], [0.4, 0.295], [-0.5, 0.255], [-1.95, 0.315]], 0.012, cromo);
        cola(g);
        floorEdge(g, false);
        g.fillStyle = base; g.fillRect(-2.8, 0.42, 0.92, 0.8);
      }
    },
  },
};
