// @ts-nocheck
// Biomas del terreno/arbolado, texturas procedurales de respaldo, utilidades de ruido y atlas de publicidad FIA.
import * as THREE from "three";
import { FONT } from "../car3d";

const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function blur(src, win, n) {
  const out = new Float32Array(n);
  let acc = 0;
  for (let k = -win; k <= win; k++) acc += src[mod(k, n)];
  for (let i = 0; i < n; i++) {
    out[i] = acc / (2 * win + 1);
    acc += src[mod(i + win + 1, n)] - src[mod(i - win, n)];
  }
  return out;
}

const detailDataCache = new Map();
export function detailTex(kind, maxAniso = 8) {
  const N = 64;
  let out = detailDataCache.get(kind);
  if (!out) {
    // Textura procedural de respaldo mientras llegan las KTX2/WebP reales: 64×64 basta y evita bloquear el arranque
    const H = new Float32Array(N * N), A = new Float32Array(N * N);
    out = new Uint8Array(N * N * 4);
    const lat = (x, y, per, sd) => hash2(mod(x, per) * 1.37 + sd, mod(y, per) * 1.91 - sd);
    const tn = (x, y, per, sd) => {
      const fx = (x / N) * per, fy = (y / N) * per, xi = Math.floor(fx), yi = Math.floor(fy), xf = fx - xi, yf = fy - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = lat(xi, yi, per, sd), b = lat(xi + 1, yi, per, sd), c = lat(xi, yi + 1, per, sd), d = lat(xi + 1, yi + 1, per, sd);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, sp = hash2(x * 3.1 + 5, y * 2.7 + 9);
      if (kind === "asfalto") {
        const h = 0.42 * tn(x, y, 32, 1) + 0.3 * tn(x, y, 16, 2) + 0.18 * tn(x, y, 8, 3) + 0.1 * tn(x, y, 4, 4);
        H[i] = h; A[i] = 0.5 + (h - 0.5) * 0.9 + (sp > 0.94 ? 0.3 : sp < 0.05 ? -0.22 : 0);
      } else if (kind === "hierba") {
        const h = 0.34 * tn(x, y, 32, 5) + 0.3 * tn(x, y, 16, 6) + 0.22 * tn(x, y, 8, 7) + 0.14 * tn(x, y, 4, 8);
        H[i] = h; A[i] = 0.5 + (h - 0.5) * 1.5 + (sp - 0.5) * 0.3;
      } else {
        const r = 1 - Math.abs(tn(x, y, 24, 9) - 0.5) * 2, r2 = 1 - Math.abs(tn(x, y, 12, 10) - 0.5) * 2;
        H[i] = 0.6 * r + 0.4 * r2; A[i] = 0.5 + (tn(x, y, 24, 11) - 0.5) * 1.1 + (sp - 0.5) * 0.35;
      }
    }
    const K = kind === "asfalto" ? 2.2 : kind === "hierba" ? 3.2 : 4.5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, dx = (H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)]) * K, dz = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * K;
      const l = Math.hypot(dx, 1, dz);
      out[i * 4] = clamp(A[i], 0, 1) * 255; out[i * 4 + 1] = (0.5 - 0.5 * dx / l) * 255; out[i * 4 + 2] = (0.5 - 0.5 * dz / l) * 255; out[i * 4 + 3] = clamp(0.5 + (H[i] - 0.5) * 0.8, 0, 1) * 255;
    }
    detailDataCache.set(kind, out);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(8, maxAniso); t.needsUpdate = true;
  return t;
}

// Biomas del terreno y arbolado (seleccionados por circuito desde trackVisuals.ts)
export const BIOMES = {
  alpino:       { grass: 0x447439, gravel: 0xc2b28b, cA: 0x2b5b2a, cB: 0x3e7337, cC: 0x528744, slope: 0x5f6354, dry: 0.22, mow: 1.0, treeA: 0x1d4725, treeB: 0x3f7539, tintA: 0x9ac692, tintB: 0xd8ecc4, species: [["pine", 0.78], ["leaf", 0.22]], maxT: 950, arid: false, sea: 0x0b2b36 },
  bosque:       { grass: 0x456e3a, gravel: 0xc2b28b, cA: 0x2f562b, cB: 0x406a37, cC: 0x4e7941, slope: 0x575247, dry: 0.35, mow: 1.0, treeA: 0x28512c, treeB: 0x4e8042, tintA: 0xbad6a8, tintB: 0xe6f2d8, species: [["leaf", 0.58], ["pine", 0.42]], maxT: 800, arid: false, sea: 0x0b2b36 },
  tropical:     { grass: 0x3e6d34, gravel: 0xc2b086, cA: 0x295627, cB: 0x3a6b32, cC: 0x4b7b3e, slope: 0x6b533e, dry: 0.20, mow: 1.0, treeA: 0x225429, treeB: 0x47823f, tintA: 0xaad29c, tintB: 0xdcf4c8, species: [["leaf", 0.55], ["palm", 0.45]], maxT: 800, arid: false, sea: 0x092838 },
  seco:         { grass: 0x697442, gravel: 0xc9b489, cA: 0x566638, cB: 0x747b47, cC: 0x8b8352, slope: 0x867861, dry: 0.65, mow: 0.5, treeA: 0x31522b, treeB: 0x5a703a, tintA: 0xd2c998, tintB: 0xeee2b2, species: [["leaf", 0.65], ["pine", 0.35]], maxT: 560, arid: false, sea: 0x0c3448 },
  mediterraneo: { grass: 0x6b7248, gravel: 0xc8b896, cA: 0x656c54, cB: 0x7d8068, cC: 0x8a8c84, slope: 0x8b8170, dry: 0.50, mow: 0.3, treeA: 0x2f5932, treeB: 0x557a44, tintA: 0xc4d6a8, tintB: 0xeaeec8, species: [["leaf", 0.45], ["pine", 0.30], ["palm", 0.25]], maxT: 450, arid: false, sea: 0x0d425c },
  dunas:        { grass: 0x6b7c4d, gravel: 0xd5c69f, cA: 0x5d6e45, cB: 0x968e68, cC: 0xb9aa82, slope: 0xaa9a76, dry: 0.75, mow: 0.4, treeA: 0x345835, treeB: 0x547444, tintA: 0xc8d0a2, tintB: 0xe8e2bc, species: [["pine", 0.55], ["leaf", 0.45]], maxT: 360, arid: false, sea: 0x0e3446 },
  desierto:     { grass: 0xa68e6d, gravel: 0xc8b28a, cA: 0x998161, cB: 0xb59c78, cC: 0xc3ab87, slope: 0x7e684e, dry: 0.15, mow: 0.0, treeA: 0x3c5930, treeB: 0x577140, tintA: 0xdcd4ac, tintB: 0xf6ecc8, species: [["palm", 1.0]], maxT: 160, arid: true,  sea: 0x0d3d52 },
};

export const F1_TRACK_ADS = [
  ["ARAMCO", "#003c71", "#ffffff", "#00a651", "bar"],
  ["PIRELLI", "#ffd200", "#d61f26", "#d61f26", "pirelli"],
  ["ROLEX", "#006039", "#ffffff", "#e5c158", "gold"],
  ["DHL", "#ffcc00", "#d40511", "#d40511", "italic"],
  ["HEINEKEN 0.0", "#0073b8", "#ffffff", "#e11b22", "bar"],
  ["QATAR AIRWAYS", "#5c0632", "#ffffff", "#d9b8c8", "clean"],
  ["AWS", "#161e2d", "#ffffff", "#ff9900", "smile"],
  ["TAG HEUER", "#12151a", "#ffffff", "#00853f", "shield"],
  ["LENOVO", "#e2231a", "#ffffff", "#ffffff", "clean"],
  ["MSC CRUISES", "#0b2447", "#ffffff", "#3bb4e5", "bar"],
  ["CRYPTO.COM", "#0a1931", "#ffffff", "#2896ff", "bar"],
  ["SALESFORCE", "#00a1e0", "#ffffff", "#ffffff", "clean"],
  ["LVMH", "#101216", "#e6d2a2", "#e6d2a2", "gold"],
  ["SANTANDER", "#ec0000", "#ffffff", "#ffffff", "clean"],
  ["P ZERO", "#121418", "#ffd200", "#d61f26", "pirelli"],
  ["FORMULA 1", "#15151e", "#ffffff", "#e10600", "italic"],
];

export function drawF1AdPanel(g, x, y, w, h, spec) {
  const [txt, bg, fg, acc, sty] = spec;
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(10,12,16,0.45)";
  g.fillRect(x, y, w, 5);
  g.fillRect(x, y + h - 5, w, 5);
  if (sty === "pirelli") {
    g.fillStyle = acc;
    g.fillRect(x + 12, y + 10, w - 24, 10);
    g.fillRect(x + 12, y + h - 20, w - 24, 10);
  } else if (sty === "gold") {
    g.fillStyle = acc;
    g.fillRect(x + 16, y + 12, w - 32, 4);
    g.fillRect(x + 16, y + h - 16, w - 32, 4);
  } else if (sty === "smile") {
    g.strokeStyle = acc;
    g.lineWidth = Math.max(5, h * 0.055);
    g.beginPath();
    g.moveTo(x + w * 0.28, y + h * 0.78);
    g.quadraticCurveTo(x + w * 0.5, y + h * 0.90, x + w * 0.72, y + h * 0.76);
    g.stroke();
  } else if (sty === "shield") {
    g.fillStyle = "#00853f";
    g.fillRect(x + 12, y + 12, 18, h * 0.36);
    g.fillStyle = "#e31837";
    g.fillRect(x + 12, y + 12 + h * 0.36, 18, h * 0.36);
    g.fillStyle = "#e31837";
    g.fillRect(x + 12, y + h - 16, w - 24, 6);
  } else if (sty === "bar") {
    g.fillStyle = acc;
    g.fillRect(x + 12, y + h - 18, w - 24, 8);
  }
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fontSize = Math.round(h * (txt.length > 10 ? 0.36 : txt.length > 7 ? 0.44 : 0.54));
  const italic = sty === "italic" || sty === "pirelli" ? "italic " : "";
  g.font = `${italic}900 ${fontSize}px ${FONT}`;
  g.fillText(txt, x + w * 0.5 + (sty === "shield" ? 8 : 0), y + h * (sty === "smile" ? 0.46 : 0.51), w - (sty === "shield" ? 46 : 26));
}
