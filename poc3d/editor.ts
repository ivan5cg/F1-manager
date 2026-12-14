// Calibrador 2D sobre mapa OSM / ortofoto abierta para editar `data/circuitos-src/<id>.json`.
// Servido por Vite dev en `/poc3d/editor.html?circuito=monza` (`&solo=1` para capturas limpias de auditoría).
import { buildTrack } from "../src/sim/track";
import { CIRCUITS } from "../src/ui/data";
import { getTrackVisual } from "../src/ui/trackVisuals";
import {
  type CircuitoSrc,
  ESTILOS_GRADA,
  MATERIALES_ESCAPATORIA,
  TIPOS_EDIFICIO,
  TIPOS_MURO,
  georefDesdePuntos,
  validaCircuitoSrc,
} from "../scripts/circuitos/esquema";

type Tool = "editar" | "medir" | "escapatoria" | "muro" | "grada" | "edificio";
type Sel =
  | { kind: "pit"; idx: number }
  | { kind: "esc"; itemIdx: number; ptIdx: number }
  | { kind: "muro"; itemIdx: number; ptIdx: number }
  | { kind: "grada"; idx: number; mode: "center" | "rot" }
  | { kind: "edificio"; idx: number; mode: "center" | "rot" }
  | { kind: "bosque"; itemIdx: number; ptIdx: number }
  | { kind: "uso"; itemIdx: number; ptIdx: number };

const params = new URLSearchParams(location.search);
const app = document.getElementById("app")!;
if (params.get("solo") === "1") app.classList.add("solo");

const cv = document.getElementById("cv") as HTMLCanvasElement;
const ctx = cv.getContext("2d")!;

const selCircuito = document.getElementById("selCircuito") as HTMLSelectElement;
const badgeEl = document.getElementById("badge")!;
const erroresEl = document.getElementById("errores")!;
const inspectorEl = document.getElementById("inspector")!;
const hudCoord = document.getElementById("hudCoord")!;
const hudZoom = document.getElementById("hudZoom")!;
const hudMeasure = document.getElementById("hudMeasure")!;
const hudAttr = document.getElementById("hudAttr")!;

const bgModeEl = document.getElementById("bgMode") as HTMLSelectElement;
const bgAlphaEl = document.getElementById("bgAlpha") as HTMLInputElement;
const bgScaleEl = document.getElementById("bgScale") as HTMLInputElement;
const bgDxEl = document.getElementById("bgDx") as HTMLInputElement;
const bgDyEl = document.getElementById("bgDy") as HTMLInputElement;
const bgRotEl = document.getElementById("bgRot") as HTMLInputElement;
const osmZEl = document.getElementById("osmZ") as HTMLInputElement;

let curId = CIRCUITS[params.get("circuito") || ""] ? (params.get("circuito") as string) : "monza";
let tr = buildTrack(CIRCUITS[curId]);
let doc: CircuitoSrc;
let tool: Tool = "editar";
let sel: Sel | null = null;
let undoStack: string[] = [];
let measurePts: [number, number][] = [];
let draftPoly: [number, number][] = [];

// Cámara 2D: centro en coordenadas del juego (gx, gy) y escala px/m
let camX = 0;
let camY = 0;
let camScale = 1;
let panMode = false;
let spaceDown = false;
let drag: { sx: number; sy: number; cx: number; cy: number; kind: "pan" | "sel" } | null = null;

// Fondo local o teselas OSM abiertas
let bgImg: HTMLImageElement | null = null;
const osmTiles = new Map<string, HTMLImageElement | "loading" | "err">();

const layers: Record<string, boolean> = {
  pista: true,
  pitlane: true,
  escapatorias: true,
  muros: true,
  gradas: true,
  edificios: true,
  bosques: true,
  usos: true,
};

for (const [id, c] of Object.entries(CIRCUITS).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es"))) {
  selCircuito.add(new Option(`${c.nombre} (${id})`, id, false, id === curId));
}

function pushUndo() {
  undoStack.push(JSON.stringify(doc));
  if (undoStack.length > 40) undoStack.shift();
}

function worldToScreen(gx: number, gy: number): [number, number] {
  const w = cv.clientWidth || 1;
  const h = cv.clientHeight || 1;
  return [w * 0.5 + (gx - camX) * camScale, h * 0.5 - (gy - camY) * camScale];
}

function screenToWorld(sx: number, sy: number): [number, number] {
  const w = cv.clientWidth || 1;
  const h = cv.clientHeight || 1;
  return [camX + (sx - w * 0.5) / camScale, camY - (sy - h * 0.5) / camScale];
}

function fitTrack() {
  const g = doc.georef;
  camX = g.cx;
  camY = g.cy;
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (let i = 0; i < tr.xs.length; i++) {
    minx = Math.min(minx, tr.xs[i]); maxx = Math.max(maxx, tr.xs[i]);
    miny = Math.min(miny, tr.ys[i]); maxy = Math.max(maxy, tr.ys[i]);
  }
  const span = Math.max(maxx - minx, maxy - miny, 200);
  const w = cv.clientWidth || window.innerWidth;
  const h = cv.clientHeight || window.innerHeight;
  camScale = Math.min(w, h) * 0.78 / span;
}

function borradorDesdeJuego(id: string, env: any): CircuitoSrc {
  const def = CIRCUITS[id];
  const track = buildTrack(def);
  const vis = getTrackVisual(id);
  const rel: number[] = Array.isArray(def.relieve?.m) ? def.relieve.m : [];
  const hMin = rel.length ? Math.min(...rel) : 0;
  const georef = georefDesdePuntos(track.xs, track.ys, track.length, hMin);
  const lado: -1 | 1 = def.boxes?.lado === "izquierda" ? -1 : 1;
  const invertido = Boolean(def.boxes?.invertido);
  const L = track.length;
  const mod = (a: number, n: number) => ((a % n) + n) % n;

  let polilinea: [number, number][] = [];
  if (Array.isArray(env?.pit) && env.pit.length >= 6) {
    polilinea = env.pit.map((p: number[]) => [Number(p[0].toFixed(2)), Number(p[1].toFixed(2))]);
  } else {
    const span = mod(track.pit.exit - track.pit.entry, L);
    const m = 18;
    for (let k = 0; k <= m; k++) {
      const u = k / m;
      const s = mod(track.pit.entry + u * span, L);
      const i = Math.floor(s / track.ds) % track.xs.length;
      const i1 = (i + 1) % track.xs.length;
      const dx = track.xs[i1] - track.xs[i];
      const dy = track.ys[i1] - track.ys[i];
      const dl = Math.hypot(dx, dy) || 1;
      const nx = (dy / dl) * lado;
      const ny = (-dx / dl) * lado;
      const ramp = Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) * 5) * Math.PI * 0.5);
      const d = track.wReal * (0.7 + 1.6 * ramp);
      polilinea.push([Number((track.xs[i] + nx * d).toFixed(2)), Number((track.ys[i] + ny * d).toFixed(2))]);
    }
  }

  return {
    version: 1,
    id,
    metadatos: {
      fuentes: [def.fuenteTrazado ?? "Trazado del juego", "borrador-editor"],
      licencias: ["LGPL-3.0", "MIT"],
      errorEstimadoM: 3,
    },
    georef,
    pista: { overrides: [] },
    pitlane: {
      lado,
      invertido,
      ancho: track.street ? 8.0 : 9.5,
      polilinea,
      tramos: { entradaFin: 80, garajesIni: 110, garajesFin: 310, salidaIni: 340 },
      cajones: [],
      muro: { uIni: 70, uFin: 350, altura: 1.0, tipo: "concrete" },
    },
    pianos: [],
    escapatorias: [],
    muros: [],
    gradas: Array.isArray(env?.gradas)
      ? env.gradas.map((g: any[], idx: number) => ({
          id: `osm_${idx}`,
          nombre: String(g[5] ?? `Grada ${idx + 1}`),
          gx: g[0],
          gy: g[1],
          ang: g[4],
          largo: Math.max(8, g[2]),
          fondo: Math.max(8, g[3]),
          alto: 12,
          estilo: (vis.gradas ?? "clasica") as any,
          colorIdx: idx % 6,
        }))
      : [],
    edificios: [],
    entorno: { bosques: [], usosSuelo: [] },
    camarasTv: [],
  };
}

async function cargaCircuito(id: string) {
  curId = id;
  tr = buildTrack(CIRCUITS[id]);
  sel = null;
  undoStack = [];
  draftPoly = [];
  measurePts = [];
  const [srcRes, envRes] = await Promise.all([
    fetch(`../data/circuitos-src/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(`../assets/env-tracks/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  doc = srcRes && srcRes.version === 1 ? srcRes : borradorDesdeJuego(id, envRes);
  fitTrack();
  actualizaEstado();
  renderInspector();
  draw();
}

function actualizaEstado() {
  const val = validaCircuitoSrc(doc);
  if (val.ok) {
    badgeEl.textContent = val.avisos.length ? `OK (${val.avisos.length} aviso)` : "OK";
    badgeEl.className = "status-ok";
  } else {
    badgeEl.textContent = `${val.errores.length} error(es)`;
    badgeEl.className = "status-err";
  }
  const lineas = [...val.errores.map((e) => `ERR: ${e}`), ...val.avisos.map((a) => `Aviso: ${a}`)];
  erroresEl.hidden = lineas.length === 0;
  erroresEl.textContent = lineas.join("\n");
}

function colorEscapatoria(mat: string): string {
  if (mat === "grava") return "rgba(210, 180, 140, 0.48)";
  if (mat === "asfalto_pintado") return "rgba(44, 108, 172, 0.45)";
  if (mat === "asfalto") return "rgba(95, 105, 118, 0.45)";
  if (mat === "hierba") return "rgba(74, 130, 62, 0.42)";
  return "rgba(148, 112, 74, 0.45)";
}

function colorMuro(tipo: string): string {
  if (tipo === "tecpro") return "#ef5350";
  if (tipo === "tyres") return "#f59e0b";
  if (tipo === "armco") return "#94a3b8";
  return "#e2e8f0";
}

function drawOsmFondo() {
  if (bgModeEl.value !== "osm") return;
  const lat0 = doc.georef.lat0;
  const lon0 = doc.georef.lon0;
  if (lat0 === undefined || lon0 === undefined) {
    hudAttr.textContent = "Este circuito aún no tiene lat0/lon0 en georef; usa imagen local o extrae con caché.";
    return;
  }
  hudAttr.textContent = "© OpenStreetMap contributors";
  const z = Math.max(14, Math.min(18, Math.round(Number(osmZEl.value) || 16)));
  const n = 2 ** z;
  const lon2x = (lon: number) => ((lon + 180) / 360) * n;
  const lat2y = (lat: number) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const x0 = lon2x(lon0);
  const y0 = lat2y(lat0);
  const mPerTile = (40075016.686 * Math.cos((lat0 * Math.PI) / 180)) / n;
  const txC = Math.floor(x0);
  const tyC = Math.floor(y0);
  const dx = Number(bgDxEl.value) || 0;
  const dy = Number(bgDyEl.value) || 0;

  ctx.save();
  ctx.globalAlpha = Number(bgAlphaEl.value) || 0.55;
  for (let ox = -2; ox <= 2; ox++) {
    for (let oy = -2; oy <= 2; oy++) {
      const tx = txC + ox;
      const ty = tyC + oy;
      const key = `${z}/${tx}/${ty}`;
      let img = osmTiles.get(key);
      if (!img) {
        osmTiles.set(key, "loading");
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => { osmTiles.set(key, im); draw(); };
        im.onerror = () => osmTiles.set(key, "err");
        im.src = `https://tile.openstreetmap.org/${key}.png`;
        continue;
      }
      if (img === "loading" || img === "err") continue;
      const gx0 = doc.georef.cx + (tx - x0) * mPerTile + dx;
      const gy0 = doc.georef.cy - (ty - y0) * mPerTile + dy;
      const [sx0, sy0] = worldToScreen(gx0, gy0);
      const pxSize = mPerTile * camScale;
      ctx.drawImage(img, sx0, sy0, pxSize, pxSize);
    }
  }
  ctx.restore();
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || 1;
  const h = cv.clientHeight || 1;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#10141c";
  ctx.fillRect(0, 0, w, h);

  // Fondo imagen local
  if (bgModeEl.value === "imagen" && bgImg) {
    const scale = Math.max(0.01, Number(bgScaleEl.value) || 0.5);
    const dx = Number(bgDxEl.value) || 0;
    const dy = Number(bgDyEl.value) || 0;
    const rot = ((Number(bgRotEl.value) || 0) * Math.PI) / 180;
    const [cxS, cyS] = worldToScreen(doc.georef.cx + dx, doc.georef.cy + dy);
    ctx.save();
    ctx.globalAlpha = Number(bgAlphaEl.value) || 0.55;
    ctx.translate(cxS, cyS);
    ctx.rotate(-rot);
    const mw = bgImg.width * scale * camScale;
    const mh = bgImg.height * scale * camScale;
    ctx.drawImage(bgImg, -mw * 0.5, -mh * 0.5, mw, mh);
    ctx.restore();
  } else if (bgModeEl.value === "osm") {
    drawOsmFondo();
  } else {
    hudAttr.textContent = "";
  }

  // Rejilla métrica
  const stepM = camScale > 2.5 ? 20 : camScale > 0.6 ? 50 : 200;
  const [wx0, wy1] = screenToWorld(0, 0);
  const [wx1, wy0] = screenToWorld(w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.floor(wx0 / stepM) * stepM; x <= wx1; x += stepM) {
    const [sx] = worldToScreen(x, 0);
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
  }
  for (let y = Math.floor(wy0 / stepM) * stepM; y <= wy1; y += stepM) {
    const [, sy] = worldToScreen(0, y);
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
  }
  ctx.stroke();

  // Bosques y usos del suelo
  if (layers.bosques) {
    for (let bi = 0; bi < doc.entorno.bosques.length; bi++) {
      const b = doc.entorno.bosques[bi];
      drawPoly(b.poligono, "rgba(47, 107, 60, 0.25)", "#3e8b50");
      b.poligono.forEach((pt, pi) => drawHandle(pt[0], pt[1], sel?.kind === "bosque" && sel.itemIdx === bi && sel.ptIdx === pi, "#58b66f"));
    }
  }
  if (layers.usos) {
    for (let ui = 0; ui < doc.entorno.usosSuelo.length; ui++) {
      const u = doc.entorno.usosSuelo[ui];
      drawPoly(u.poligono, "rgba(110, 150, 90, 0.2)", "#7fa66a");
      u.poligono.forEach((pt, pi) => drawHandle(pt[0], pt[1], sel?.kind === "uso" && sel.itemIdx === ui && sel.ptIdx === pi, "#95c27b"));
    }
  }

  // Escapatorias
  if (layers.escapatorias) {
    const orden = doc.escapatorias.map((e, idx) => ({ e, idx })).sort((a, b) => a.e.prioridad - b.e.prioridad);
    for (const { e, idx } of orden) {
      drawPoly(e.poligono, colorEscapatoria(e.material), "#e5c07b");
      e.poligono.forEach((pt, pi) => drawHandle(pt[0], pt[1], sel?.kind === "esc" && sel.itemIdx === idx && sel.ptIdx === pi, "#f3c64f"));
    }
  }

  // Pista 1:1
  if (layers.pista) {
    const n = tr.xs.length;
    const izq: [number, number][] = [];
    const der: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n;
      const dx = tr.xs[i1] - tr.xs[i];
      const dy = tr.ys[i1] - tr.ys[i];
      const dl = Math.hypot(dx, dy) || 1;
      const nx = dy / dl;
      const ny = -dx / dl;
      const hw = tr.wReal * tr.wr[i];
      izq.push([tr.xs[i] - nx * hw, tr.ys[i] - ny * hw]);
      der.push([tr.xs[i] + nx * hw, tr.ys[i] + ny * hw]);
    }
    ctx.fillStyle = "rgba(56, 66, 82, 0.85)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    izq.forEach(([gx, gy], k) => {
      const [sx, sy] = worldToScreen(gx, gy);
      if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    for (let k = der.length - 1; k >= 0; k--) {
      const [sx, sy] = worldToScreen(der[k][0], der[k][1]);
      if (k === der.length - 1) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill("evenodd");
    ctx.stroke();

    // Línea de meta y marcas cada 250 m
    const [mx0, my0] = worldToScreen(izq[0][0], izq[0][1]);
    const [mx1, my1] = worldToScreen(der[0][0], der[0][1]);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx0, my0);
    ctx.lineTo(mx1, my1);
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "10px system-ui,sans-serif";
    const stepS = 250;
    for (let s = stepS; s < tr.length; s += stepS) {
      const i = Math.floor(s / tr.ds) % n;
      const [sx, sy] = worldToScreen(tr.xs[i], tr.ys[i]);
      ctx.fillText(`${s}`, sx + 4, sy - 4);
    }
  }

  // Pit-lane
  if (layers.pitlane && doc.pitlane.polilinea.length >= 2) {
    ctx.strokeStyle = "#f3c64f";
    ctx.lineWidth = Math.max(2, doc.pitlane.ancho * camScale * 0.45);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    doc.pitlane.polilinea.forEach(([gx, gy], k) => {
      const [sx, sy] = worldToScreen(gx, gy);
      if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    doc.pitlane.polilinea.forEach(([gx, gy], k) => drawHandle(gx, gy, sel?.kind === "pit" && sel.idx === k, "#fde047"));
  }

  // Muros
  if (layers.muros) {
    for (let mi = 0; mi < doc.muros.length; mi++) {
      const m = doc.muros[mi];
      ctx.strokeStyle = colorMuro(m.tipo);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      m.polilinea.forEach(([gx, gy], k) => {
        const [sx, sy] = worldToScreen(gx, gy);
        if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      m.polilinea.forEach(([gx, gy], pi) => drawHandle(gx, gy, sel?.kind === "muro" && sel.itemIdx === mi && sel.ptIdx === pi, "#ff7b72"));
    }
  }

  // Gradas y Edificios
  if (layers.gradas) {
    doc.gradas.forEach((g, idx) => drawBoxItem(g, "rgba(92,157,237,0.45)", "#5c9ded", sel?.kind === "grada" && sel.idx === idx));
  }
  if (layers.edificios) {
    doc.edificios.forEach((ed, idx) => drawBoxItem(ed, "rgba(156,163,175,0.45)", "#d1d5db", sel?.kind === "edificio" && sel.idx === idx));
  }

  // Borrador de polígono / polilínea en creación
  if (draftPoly.length) {
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    draftPoly.forEach(([gx, gy], k) => {
      const [sx, sy] = worldToScreen(gx, gy);
      if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    draftPoly.forEach(([gx, gy]) => drawHandle(gx, gy, true, "#38bdf8"));
  }

  // Regla de distancia
  if (measurePts.length === 2) {
    const [a, b] = measurePts;
    const [ax, ay] = worldToScreen(a[0], a[1]);
    const [bx, by] = worldToScreen(b[0], b[1]);
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    hudMeasure.textContent = `Distancia: ${d.toFixed(2)} m`;
  } else {
    hudMeasure.textContent = draftPoly.length ? `Vértices: ${draftPoly.length} (doble clic o Enter para cerrar)` : "";
  }

  hudZoom.textContent = `${camScale.toFixed(2).replace(".", ",")} px/m`;
}

function drawPoly(pts: [number, number][], fill: string, stroke: string) {
  if (pts.length < 3) return;
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  pts.forEach(([gx, gy], k) => {
    const [sx, sy] = worldToScreen(gx, gy);
    if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawBoxItem(item: { gx: number; gy: number; ang: number; largo: number; fondo: number }, fill: string, stroke: string, selected: boolean) {
  const [sx, sy] = worldToScreen(item.gx, item.gy);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-item.ang);
  const w = item.largo * camScale;
  const d = item.fondo * camScale;
  ctx.fillStyle = fill;
  ctx.strokeStyle = selected ? "#f3c64f" : stroke;
  ctx.lineWidth = selected ? 2.5 : 1.3;
  ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
  ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
  // Manija de rotación frontal
  const hy = -d * 0.5 - 12;
  ctx.beginPath();
  ctx.moveTo(0, -d * 0.5);
  ctx.lineTo(0, hy);
  ctx.stroke();
  ctx.fillStyle = selected ? "#f3c64f" : stroke;
  ctx.beginPath();
  ctx.arc(0, hy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHandle(gx: number, gy: number, active: boolean, col: string) {
  const [sx, sy] = worldToScreen(gx, gy);
  ctx.fillStyle = active ? "#ffffff" : col;
  ctx.strokeStyle = "#0b0e14";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(sx, sy, active ? 5.5 : 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function hitTest(sx: number, sy: number): Sel | null {
  const distSq = (gx: number, gy: number) => {
    const [px, py] = worldToScreen(gx, gy);
    return (px - sx) ** 2 + (py - sy) ** 2;
  };
  const thr = 100;

  if (layers.pitlane) {
    for (let i = 0; i < doc.pitlane.polilinea.length; i++) {
      const [gx, gy] = doc.pitlane.polilinea[i];
      if (distSq(gx, gy) <= thr) return { kind: "pit", idx: i };
    }
  }
  if (layers.muros) {
    for (let mi = 0; mi < doc.muros.length; mi++) {
      for (let pi = 0; pi < doc.muros[mi].polilinea.length; pi++) {
        const [gx, gy] = doc.muros[mi].polilinea[pi];
        if (distSq(gx, gy) <= thr) return { kind: "muro", itemIdx: mi, ptIdx: pi };
      }
    }
  }
  if (layers.escapatorias) {
    for (let ei = 0; ei < doc.escapatorias.length; ei++) {
      for (let pi = 0; pi < doc.escapatorias[ei].poligono.length; pi++) {
        const [gx, gy] = doc.escapatorias[ei].poligono[pi];
        if (distSq(gx, gy) <= thr) return { kind: "esc", itemIdx: ei, ptIdx: pi };
      }
    }
  }
  if (layers.gradas) {
    for (let i = 0; i < doc.gradas.length; i++) {
      const g = doc.gradas[i];
      const [cx, cy] = worldToScreen(g.gx, g.gy);
      const rotDist = g.fondo * 0.5 * camScale + 12;
      const hx = cx - Math.sin(g.ang) * rotDist;
      const hy = cy - Math.cos(g.ang) * rotDist;
      if ((hx - sx) ** 2 + (hy - sy) ** 2 <= thr) return { kind: "grada", idx: i, mode: "rot" };
      if ((cx - sx) ** 2 + (cy - sy) ** 2 <= thr * 1.4) return { kind: "grada", idx: i, mode: "center" };
    }
  }
  if (layers.edificios) {
    for (let i = 0; i < doc.edificios.length; i++) {
      const ed = doc.edificios[i];
      const [cx, cy] = worldToScreen(ed.gx, ed.gy);
      const rotDist = ed.fondo * 0.5 * camScale + 12;
      const hx = cx - Math.sin(ed.ang) * rotDist;
      const hy = cy - Math.cos(ed.ang) * rotDist;
      if ((hx - sx) ** 2 + (hy - sy) ** 2 <= thr) return { kind: "edificio", idx: i, mode: "rot" };
      if ((cx - sx) ** 2 + (cy - sy) ** 2 <= thr * 1.4) return { kind: "edificio", idx: i, mode: "center" };
    }
  }
  if (layers.bosques) {
    for (let bi = 0; bi < doc.entorno.bosques.length; bi++) {
      for (let pi = 0; pi < doc.entorno.bosques[bi].poligono.length; pi++) {
        const [gx, gy] = doc.entorno.bosques[bi].poligono[pi];
        if (distSq(gx, gy) <= thr) return { kind: "bosque", itemIdx: bi, ptIdx: pi };
      }
    }
  }
  return null;
}

function renderInspector() {
  if (!sel) {
    inspectorEl.innerHTML = `<div class="small">Nada seleccionado. Clic en un vértice o centro de grada/edificio. Con <b>Alt+clic</b> en un tramo de pit-lane o muro insertas un vértice.</div>`;
    return;
  }
  if (sel.kind === "esc") {
    const e = doc.escapatorias[sel.itemIdx];
    inspectorEl.innerHTML = `
      <div><b>Escapatoria:</b> ${e.id}</div>
      <div class="grid2">
        <label>Material
          <select id="insMat">${MATERIALES_ESCAPATORIA.map((m) => `<option value="${m}" ${m === e.material ? "selected" : ""}>${m}</option>`).join("")}</select>
        </label>
        <label>Prioridad <input type="number" id="insPri" value="${e.prioridad}"></label>
      </div>
      <div class="row" style="margin-top:6px"><button class="danger" id="insDel">Eliminar escapatoria</button></div>`;
    (document.getElementById("insMat") as HTMLSelectElement).onchange = (ev) => { pushUndo(); e.material = (ev.target as HTMLSelectElement).value as any; actualizaEstado(); draw(); };
    (document.getElementById("insPri") as HTMLInputElement).onchange = (ev) => { pushUndo(); e.prioridad = Number((ev.target as HTMLInputElement).value) || 1; actualizaEstado(); draw(); };
    document.getElementById("insDel")!.onclick = () => { pushUndo(); doc.escapatorias.splice(sel!.kind === "esc" ? sel!.itemIdx : 0, 1); sel = null; actualizaEstado(); renderInspector(); draw(); };
    return;
  }
  if (sel.kind === "muro") {
    const m = doc.muros[sel.itemIdx];
    inspectorEl.innerHTML = `
      <div><b>Muro:</b> ${m.id}</div>
      <div class="grid2">
        <label>Tipo
          <select id="insTipo">${TIPOS_MURO.map((t) => `<option value="${t}" ${t === m.tipo ? "selected" : ""}>${t}</option>`).join("")}</select>
        </label>
        <label class="chk"><input type="checkbox" id="insVal" ${m.valla ? "checked" : ""}> Valla</label>
      </div>
      <div class="row" style="margin-top:6px"><button class="danger" id="insDel">Eliminar muro</button></div>`;
    (document.getElementById("insTipo") as HTMLSelectElement).onchange = (ev) => { pushUndo(); m.tipo = (ev.target as HTMLSelectElement).value as any; actualizaEstado(); draw(); };
    (document.getElementById("insVal") as HTMLInputElement).onchange = (ev) => { pushUndo(); m.valla = (ev.target as HTMLInputElement).checked; draw(); };
    document.getElementById("insDel")!.onclick = () => { pushUndo(); doc.muros.splice(sel!.kind === "muro" ? sel!.itemIdx : 0, 1); sel = null; actualizaEstado(); renderInspector(); draw(); };
    return;
  }
  if (sel.kind === "grada") {
    const g = doc.gradas[sel.idx];
    inspectorEl.innerHTML = `
      <div><b>Grada:</b> ${g.nombre || g.id}</div>
      <div class="grid2">
        <label>Largo (m) <input type="number" id="insL" value="${g.largo}"></label>
        <label>Fondo (m) <input type="number" id="insF" value="${g.fondo}"></label>
        <label>Alto (m) <input type="number" id="insH" value="${g.alto}"></label>
        <label>Estilo <select id="insSt">${ESTILOS_GRADA.map((s) => `<option value="${s}" ${s === g.estilo ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      </div>
      <div class="row" style="margin-top:6px"><button class="danger" id="insDel">Eliminar grada</button></div>`;
    (document.getElementById("insL") as HTMLInputElement).onchange = (ev) => { pushUndo(); g.largo = Math.max(4, Number((ev.target as HTMLInputElement).value) || 20); actualizaEstado(); draw(); };
    (document.getElementById("insF") as HTMLInputElement).onchange = (ev) => { pushUndo(); g.fondo = Math.max(4, Number((ev.target as HTMLInputElement).value) || 12); actualizaEstado(); draw(); };
    (document.getElementById("insH") as HTMLInputElement).onchange = (ev) => { pushUndo(); g.alto = Math.max(3, Number((ev.target as HTMLInputElement).value) || 10); actualizaEstado(); draw(); };
    (document.getElementById("insSt") as HTMLSelectElement).onchange = (ev) => { pushUndo(); g.estilo = (ev.target as HTMLSelectElement).value as any; actualizaEstado(); draw(); };
    document.getElementById("insDel")!.onclick = () => { pushUndo(); doc.gradas.splice(sel!.kind === "grada" ? sel!.idx : 0, 1); sel = null; actualizaEstado(); renderInspector(); draw(); };
    return;
  }
  if (sel.kind === "edificio") {
    const ed = doc.edificios[sel.idx];
    inspectorEl.innerHTML = `
      <div><b>Edificio:</b> ${ed.id}</div>
      <div class="grid2">
        <label>Tipo <select id="insT">${TIPOS_EDIFICIO.map((t) => `<option value="${t}" ${t === ed.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>Largo (m) <input type="number" id="insL" value="${ed.largo}"></label>
        <label>Fondo (m) <input type="number" id="insF" value="${ed.fondo}"></label>
        <label>Alto (m) <input type="number" id="insH" value="${ed.alto}"></label>
      </div>
      <div class="row" style="margin-top:6px"><button class="danger" id="insDel">Eliminar edificio</button></div>`;
    (document.getElementById("insT") as HTMLSelectElement).onchange = (ev) => { pushUndo(); ed.tipo = (ev.target as HTMLSelectElement).value as any; actualizaEstado(); draw(); };
    (document.getElementById("insL") as HTMLInputElement).onchange = (ev) => { pushUndo(); ed.largo = Math.max(4, Number((ev.target as HTMLInputElement).value) || 20); actualizaEstado(); draw(); };
    (document.getElementById("insF") as HTMLInputElement).onchange = (ev) => { pushUndo(); ed.fondo = Math.max(4, Number((ev.target as HTMLInputElement).value) || 12); actualizaEstado(); draw(); };
    (document.getElementById("insH") as HTMLInputElement).onchange = (ev) => { pushUndo(); ed.alto = Math.max(3, Number((ev.target as HTMLInputElement).value) || 10); actualizaEstado(); draw(); };
    document.getElementById("insDel")!.onclick = () => { pushUndo(); doc.edificios.splice(sel!.kind === "edificio" ? sel!.idx : 0, 1); sel = null; actualizaEstado(); renderInspector(); draw(); };
    return;
  }
  if (sel.kind === "pit") {
    inspectorEl.innerHTML = `<div><b>Pit-lane vértice #${sel.idx}</b> (${doc.pitlane.polilinea[sel.idx].join(", ")} m). Pulsa Supr para borrarlo (mín. 4).</div>`;
  }
}

function cierraBorrador() {
  if (tool === "escapatoria" && draftPoly.length >= 3) {
    pushUndo();
    doc.escapatorias.push({ id: `esc_${doc.escapatorias.length + 1}`, poligono: draftPoly, material: "grava", prioridad: 2 });
  } else if (tool === "muro" && draftPoly.length >= 2) {
    pushUndo();
    doc.muros.push({ id: `muro_${doc.muros.length + 1}`, polilinea: draftPoly, tipo: "tecpro", valla: true, publicidad: false });
  }
  draftPoly = [];
  tool = "editar";
  syncToolButtons();
  actualizaEstado();
  draw();
}

function syncToolButtons() {
  document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
}

// Eventos de UI
selCircuito.onchange = () => cargaCircuito(selCircuito.value);
document.getElementById("btnCentrar")!.onclick = () => { fitTrack(); draw(); };
document.getElementById("btnDeshacer")!.onclick = () => { const prev = undoStack.pop(); if (prev) { doc = JSON.parse(prev); sel = null; actualizaEstado(); renderInspector(); draw(); } };
document.getElementById("btnDescargar")!.onclick = () => {
  const blob = new Blob([JSON.stringify(doc, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${doc.id}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
document.getElementById("btnCopiar")!.onclick = async () => {
  await navigator.clipboard.writeText(JSON.stringify(doc, null, 2) + "\n");
};

const fileJson = document.getElementById("fileJson") as HTMLInputElement;
document.getElementById("btnCargar")!.onclick = () => fileJson.click();
fileJson.onchange = async () => {
  const f = fileJson.files?.[0];
  if (!f) return;
  const parsed = JSON.parse(await f.text());
  pushUndo();
  doc = parsed;
  actualizaEstado();
  renderInspector();
  fitTrack();
  draw();
};

const fileImg = document.getElementById("fileImg") as HTMLInputElement;
document.getElementById("btnImagen")!.onclick = () => fileImg.click();
fileImg.onchange = () => {
  const f = fileImg.files?.[0];
  if (!f) return;
  const im = new Image();
  im.onload = () => { bgImg = im; bgModeEl.value = "imagen"; draw(); };
  im.src = URL.createObjectURL(f);
};

[bgModeEl, bgAlphaEl, bgScaleEl, bgDxEl, bgDyEl, bgRotEl, osmZEl].forEach((el) => {
  el.oninput = () => draw();
});

document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((b) => {
  b.onclick = () => {
    draftPoly = [];
    measurePts = [];
    tool = (b.dataset.tool as Tool) || "editar";
    syncToolButtons();
    draw();
  };
});

document.querySelectorAll<HTMLInputElement>("#layers input").forEach((chk) => {
  chk.onchange = () => { layers[chk.dataset.layer!] = chk.checked; draw(); };
});

// Eventos del lienzo
cv.oncontextmenu = (e) => e.preventDefault();

cv.onmousedown = (e) => {
  const rect = cv.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const [gx, gy] = screenToWorld(sx, sy);

  if (e.button === 2 || spaceDown || panMode) {
    drag = { sx: e.clientX, sy: e.clientY, cx: camX, cy: camY, kind: "pan" };
    return;
  }

  if (tool === "medir") {
    measurePts = measurePts.length >= 2 ? [[gx, gy]] : [...measurePts, [gx, gy]];
    draw();
    return;
  }

  if (tool === "escapatoria" || tool === "muro") {
    draftPoly.push([Number(gx.toFixed(2)), Number(gy.toFixed(2))]);
    draw();
    return;
  }

  if (tool === "grada") {
    pushUndo();
    doc.gradas.push({ id: `grada_${doc.gradas.length + 1}`, gx: Number(gx.toFixed(2)), gy: Number(gy.toFixed(2)), ang: 0, largo: 60, fondo: 16, alto: 12, estilo: "clasica" });
    sel = { kind: "grada", idx: doc.gradas.length - 1, mode: "center" };
    tool = "editar";
    syncToolButtons();
    actualizaEstado();
    renderInspector();
    draw();
    return;
  }

  if (tool === "edificio") {
    pushUndo();
    doc.edificios.push({ id: `edif_${doc.edificios.length + 1}`, tipo: "edificio", gx: Number(gx.toFixed(2)), gy: Number(gy.toFixed(2)), ang: 0, largo: 40, fondo: 18, alto: 12 });
    sel = { kind: "edificio", idx: doc.edificios.length - 1, mode: "center" };
    tool = "editar";
    syncToolButtons();
    actualizaEstado();
    renderInspector();
    draw();
    return;
  }

  // Alt+clic sobre el pit-lane inserta vértice en la arista más cercana
  if (e.altKey && layers.pitlane) {
    let bestI = -1, bestD = 12 / camScale;
    const pol = doc.pitlane.polilinea;
    for (let i = 0; i < pol.length - 1; i++) {
      const ax = pol[i][0], ay = pol[i][1], bx = pol[i + 1][0], by = pol[i + 1][1];
      const len2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((gx - ax) * (bx - ax) + (gy - ay) * (by - ay)) / len2));
      const d = Math.hypot(gx - (ax + t * (bx - ax)), gy - (ay + t * (by - ay)));
      if (d < bestD) { bestD = d; bestI = i + 1; }
    }
    if (bestI >= 0) {
      pushUndo();
      pol.splice(bestI, 0, [Number(gx.toFixed(2)), Number(gy.toFixed(2))]);
      sel = { kind: "pit", idx: bestI };
      actualizaEstado();
      renderInspector();
      draw();
      return;
    }
  }

  sel = hitTest(sx, sy);
  renderInspector();
  if (sel) {
    pushUndo();
    drag = { sx: e.clientX, sy: e.clientY, cx: camX, cy: camY, kind: "sel" };
  } else {
    drag = { sx: e.clientX, sy: e.clientY, cx: camX, cy: camY, kind: "pan" };
  }
  draw();
};

window.onmousemove = (e) => {
  const rect = cv.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const [gx, gy] = screenToWorld(sx, sy);
  hudCoord.textContent = `${gx.toFixed(1)}, ${gy.toFixed(1)} m`;

  if (!drag) return;
  if (drag.kind === "pan") {
    camX = drag.cx - (e.clientX - drag.sx) / camScale;
    camY = drag.cy + (e.clientY - drag.sy) / camScale;
    draw();
    return;
  }
  if (!sel) return;
  const rx = Number(gx.toFixed(2));
  const ry = Number(gy.toFixed(2));
  if (sel.kind === "pit") doc.pitlane.polilinea[sel.idx] = [rx, ry];
  else if (sel.kind === "esc") doc.escapatorias[sel.itemIdx].poligono[sel.ptIdx] = [rx, ry];
  else if (sel.kind === "muro") doc.muros[sel.itemIdx].polilinea[sel.ptIdx] = [rx, ry];
  else if (sel.kind === "bosque") doc.entorno.bosques[sel.itemIdx].poligono[sel.ptIdx] = [rx, ry];
  else if (sel.kind === "uso") doc.entorno.usosSuelo[sel.itemIdx].poligono[sel.ptIdx] = [rx, ry];
  else if (sel.kind === "grada") {
    const g = doc.gradas[sel.idx];
    if (sel.mode === "center") { g.gx = rx; g.gy = ry; }
    else g.ang = Number(Math.atan2(-(gx - g.gx), gy - g.gy).toFixed(4));
  } else if (sel.kind === "edificio") {
    const ed = doc.edificios[sel.idx];
    if (sel.mode === "center") { ed.gx = rx; ed.gy = ry; }
    else ed.ang = Number(Math.atan2(-(gx - ed.gx), gy - ed.gy).toFixed(4));
  }
  draw();
};

window.onmouseup = () => {
  if (drag?.kind === "sel") {
    actualizaEstado();
    renderInspector();
  }
  drag = null;
};

cv.ondblclick = () => {
  if (tool === "escapatoria" || tool === "muro") cierraBorrador();
};

cv.onwheel = (e) => {
  e.preventDefault();
  const rect = cv.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const [wx0, wy0] = screenToWorld(sx, sy);
  const k = e.deltaY < 0 ? 1.15 : 1 / 1.15;
  camScale = Math.max(0.08, Math.min(20, camScale * k));
  const [wx1, wy1] = screenToWorld(sx, sy);
  camX += wx0 - wx1;
  camY += wy0 - wy1;
  draw();
};

window.onkeydown = (e) => {
  if (e.code === "Space") spaceDown = true;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    const prev = undoStack.pop();
    if (prev) { doc = JSON.parse(prev); sel = null; actualizaEstado(); renderInspector(); draw(); }
  }
  if (e.key === "Enter" && (tool === "escapatoria" || tool === "muro")) cierraBorrador();
  if (e.key === "Escape") { draftPoly = []; measurePts = []; tool = "editar"; syncToolButtons(); draw(); }
  if (e.key === "Delete" && sel) {
    if (sel.kind === "pit" && doc.pitlane.polilinea.length > 4) {
      pushUndo();
      doc.pitlane.polilinea.splice(sel.idx, 1);
      sel = null;
      actualizaEstado();
      renderInspector();
      draw();
    } else if (sel.kind === "esc" && doc.escapatorias[sel.itemIdx].poligono.length > 3) {
      pushUndo();
      doc.escapatorias[sel.itemIdx].poligono.splice(sel.ptIdx, 1);
      sel = null;
      actualizaEstado();
      draw();
    }
  }
};

window.onkeyup = (e) => { if (e.code === "Space") spaceDown = false; };
window.onresize = () => draw();

cargaCircuito(curId);
