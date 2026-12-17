import type { Track } from "../../sim/track";
import { esGradaOsmValida } from "../geometriaVisual";
import type {
  TrackBarrierZone,
  TrackGrandstandSpec,
  TrackGravelStrip,
  TrackGravelZone,
  TrackKerbZone,
  TrackPaintZone,
  TrackVisualProfile,
} from "../trackVisualsSchema";
import type { CurvaEditor } from "./datosCircuitosEditor";
import {
  CAPAS_MAP,
  clonarPerfil,
  guardarListaCapa,
  leerRangoElemento,
  normalizarGrava,
  normalizarTiraGrava,
  obtenerListaCapa,
  type CapaEditor,
  type RefElemento,
} from "./estado";

export type GradaOsm2D = readonly [number, number, number, number, number, string?];
export type EdificioOsm2D = readonly [number, number, number, number, number, number];

export interface ObstaculosEntorno2D {
  gradasOsm: GradaOsm2D[];
  edificiosOsm: EdificioOsm2D[];
}

export interface ResultadoDistanciaLibre {
  maxDistM: number | null;
  motivo: string | null;
}

export interface OpcionesEncaje {
  /** Si es true (p. ej. tecla Alt pulsada), devuelve el perfil sin modificar. */
  desactivado?: boolean;
  encajarExtremos?: boolean;
  encajarLateral?: boolean;
  fusionar?: boolean;
}

export interface ResultadoEncaje {
  perfil: TrackVisualProfile;
  refFinal: RefElemento | null;
  mensajes: string[];
}

const MARGEN_OBSTACULO_M = 2.5;
const TOL_EXTREMO_M = 14;
const HUECO_FUSION_M = 12;

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const rd = (v: number) => Math.round(v * 10) / 10;

export function muestrearTrack(track: Track, s: number): {
  x: number;
  y: number;
  tx: number;
  ty: number;
  rx: number;
  ry: number;
  hw: number;
} {
  const L = track.length;
  const ds = track.ds;
  const n = track.xs.length;
  const sm = mod(s, L);
  const f = sm / ds;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const x = track.xs[i0] + (track.xs[i1] - track.xs[i0]) * t;
  const y = track.ys[i0] + (track.ys[i1] - track.ys[i0]) * t;
  const ip = (i0 - 1 + n) % n;
  const inext = (i0 + 1) % n;
  const dx = track.xs[inext] - track.xs[ip];
  const dy = track.ys[inext] - track.ys[ip];
  const dl = Math.hypot(dx, dy) || 1;
  const tx = dx / dl;
  const ty = dy / dl;
  return {
    x,
    y,
    tx,
    ty,
    rx: ty,
    ry: -tx,
    hw: track.wReal * (track.wr[i0] + (track.wr[i1] - track.wr[i0]) * t),
  };
}

function expandir(a: number, b: number, L: number): [number, number][] {
  if (Math.abs(b - a) >= L) return [[0, L]];
  const ma = mod(a, L);
  const mb = mod(b, L);
  if (ma <= mb) return [[ma, mb]];
  return [[ma, L], [0, mb]];
}

function intervalosSolapan(a0: number, a1: number, b0: number, b1: number, L: number, tol = 0): boolean {
  const ia = expandir(a0 - tol, a1 + tol, L);
  const ib = expandir(b0, b1, L);
  for (const [x0, x1] of ia) {
    for (const [y0, y1] of ib) {
      if (Math.min(x1, y1) - Math.max(x0, y0) > 0.2) return true;
    }
  }
  return false;
}

function rayoContraObb(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  halfU: number,
  halfV: number,
  ang: number,
  maxT: number,
): number | null {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const vx = -uy;
  const vy = ux;
  const rx = ox - cx;
  const ry = oy - cy;
  const pU = rx * ux + ry * uy;
  const dU = dx * ux + dy * uy;
  const pV = rx * vx + ry * vy;
  const dV = dx * vx + dy * vy;

  let tmin = 0;
  let tmax = maxT;

  const clip = (p: number, d: number, half: number): boolean => {
    if (Math.abs(d) < 1e-6) return Math.abs(p) <= half;
    let t1 = (-half - p) / d;
    let t2 = (half - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };

  if (!clip(pU, dU, halfU)) return null;
  if (!clip(pV, dV, halfV)) return null;
  return tmin >= 0 && tmin <= maxT ? tmin : null;
}

/**
 * Calcula la anchura libre máxima desde el borde del asfalto sin invadir gradas OSM,
 * edificios OSM, gradas manuales ni el pit-lane.
 */
export function distanciaLibreObstaculos(
  track: Track,
  perfil: TrackVisualProfile,
  obstaculos: ObstaculosEntorno2D,
  s0: number,
  s1: number,
  side: -1 | 0 | 1,
  excluirRef?: RefElemento,
): ResultadoDistanciaLibre {
  const L = track.length;
  const span = mod(s1 - s0, L);
  const steps = Math.max(3, Math.min(48, Math.ceil(span / 6)));
  const lados: (-1 | 1)[] = side === 0 ? [-1, 1] : [side];
  let best: number | null = null;
  let motivo: string | null = null;

  const considerar = (distM: number, razon: string) => {
    const segura = Math.max(2, rd(distM));
    if (best === null || segura < best) {
      best = segura;
      motivo = razon;
    }
  };

  for (let i = 0; i <= steps; i++) {
    const s = mod(s0 + (span * i) / steps, L);
    const p = muestrearTrack(track, s);
    for (const sd of lados) {
      const ex = p.x + p.rx * sd * p.hw;
      const ey = p.y + p.ry * sd * p.hw;
      const nx = p.rx * sd;
      const ny = p.ry * sd;

      if (!perfil.ignoreOsmGradas) {
        for (const [gx, gy, glen, gdep, ang, gname] of obstaculos.gradasOsm) {
          const halfU = glen * 0.5 + MARGEN_OBSTACULO_M;
          const halfV = clamp(gdep, 12, 30) * 0.5 + MARGEN_OBSTACULO_M;
          const t = rayoContraObb(ex, ey, nx, ny, gx, gy, halfU, halfV, ang, 85);
          if (t !== null) {
            considerar(t, gname ? `ajustado a ${gname}` : "ajustado a la grada");
          }
        }
      }

      for (const [gx, gy, w, d, , ang] of obstaculos.edificiosOsm) {
        const halfU = w * 0.5 + MARGEN_OBSTACULO_M;
        const halfV = d * 0.5 + MARGEN_OBSTACULO_M;
        const t = rayoContraObb(ex, ey, nx, ny, gx, gy, halfU, halfV, ang, 85);
        if (t !== null) {
          considerar(t, "ajustado al edificio");
        }
      }
    }
  }

  // Gradas manuales del perfil
  (perfil.grandstands ?? []).forEach((gr, gi) => {
    if (excluirRef?.capa === "gradas" && excluirRef.indice === gi) return;
    if (side !== 0 && gr.side !== side) return;
    if (intervalosSolapan(s0, s1, gr.s0, gr.s1, L, 2)) {
      considerar((gr.offset ?? 14) - MARGEN_OBSTACULO_M, `ajustado a grada #${gi + 1}`);
    }
  });

  // Pit-lane en el lado de boxes
  const pitSide: -1 | 1 = track.def.boxes.lado === "izquierda" ? -1 : 1;
  if (side === 0 || side === pitSide) {
    const pitEnt = mod(track.pit.entry - (perfil.pitEntryLead ?? 0), L);
    const pitSal = mod(track.pit.exit + (perfil.pitExitExtend ?? 0), L);
    if (intervalosSolapan(s0, s1, pitEnt, pitSal, L, 0)) {
      considerar(2.2, "ajustado al pit-lane");
    }
  }

  return { maxDistM: best, motivo };
}

/** Devuelve la anchura exterior del piano (incluido astroturf si aplica) que cubre el tramo dado. */
export function anchoPianoEnTramo(
  perfil: TrackVisualProfile,
  s0: number,
  s1: number,
  side: -1 | 0 | 1,
  L: number,
): number {
  let maxK = 0;
  for (const kz of perfil.kerbZones ?? []) {
    if (side !== 0 && kz.side !== 0 && kz.side !== side) continue;
    if (!intervalosSolapan(s0, s1, kz.s0, kz.s1, L, 0)) continue;
    const w = kz.width ?? perfil.kerbWidth ?? 1.35;
    const astro =
      typeof kz.astroturf === "number"
        ? kz.astroturf
        : kz.astroturf === false
          ? 0
          : kz.astroturf || perfil.kerbAstroturf
            ? 1.35
            : 0;
    maxK = Math.max(maxK, w + astro);
  }
  return maxK;
}

/** Calcula el candidato de imán más cercano a `s` (curvas, extremos de otros tramos o marcas de 10 m). */
export function encajarEstacion(
  sRaw: number,
  track: Track,
  perfil: TrackVisualProfile,
  curvas: CurvaEditor[],
  ignorar?: RefElemento,
  toleranciaM = TOL_EXTREMO_M,
): { s: number; motivo: string | null } {
  const L = track.length;
  const s = mod(sRaw, L);
  let bestS = s;
  let bestD = toleranciaM;
  let motivo: string | null = null;

  const probar = (cand: number, lbl: string) => {
    const c = mod(cand, L);
    const d = Math.min(mod(c - s, L), mod(s - c, L));
    if (d < bestD) {
      bestD = d;
      bestS = c;
      motivo = lbl;
    }
  };

  for (const c of curvas) {
    probar(c.inicio, `inicio de ${c.nombre}`);
    probar(c.vertice, `vértice de ${c.nombre}`);
    probar(c.salida, `salida de ${c.nombre}`);
  }

  for (const capa of ["pianos", "grava", "tirasGrava", "pintura", "escapatorias", "barreras", "gradas"] as CapaEditor[]) {
    const lista = obtenerListaCapa(perfil, capa);
    for (let i = 0; i < lista.length; i++) {
      if (ignorar && ignorar.capa === capa && ignorar.indice === i) continue;
      const r = leerRangoElemento(perfil, { capa, indice: i });
      if (!r) continue;
      probar(r.s0, `extremo de ${CAPAS_MAP[capa].nombre.toLowerCase()}`);
      if (!r.esPuntual) probar(r.s1, `extremo de ${CAPAS_MAP[capa].nombre.toLowerCase()}`);
    }
  }

  const m10 = Math.round(s / 10) * 10;
  if (Math.min(mod(m10 - s, L), mod(s - m10, L)) < Math.min(bestD, 3.5)) {
    bestS = mod(m10, L);
    motivo = null; // la rejilla de 10 m es silenciosa para no saturar el aviso
  }

  return { s: rd(bestS), motivo };
}

function sonCompatiblesParaFusion(capa: CapaEditor, a: unknown, b: unknown): boolean {
  if (capa === "pianos") {
    const ka = a as TrackKerbZone;
    const kb = b as TrackKerbZone;
    return ka.side === kb.side && (ka.style ?? "sawtooth") === (kb.style ?? "sawtooth");
  }
  if (capa === "grava") {
    const ga = normalizarGrava(a as readonly [number, number] | TrackGravelZone);
    const gb = normalizarGrava(b as readonly [number, number] | TrackGravelZone);
    return (ga.side ?? 0) === (gb.side ?? 0) && Math.abs((ga.startOffset ?? 0) - (gb.startOffset ?? 0)) <= 3;
  }
  if (capa === "tirasGrava") {
    const ga = normalizarTiraGrava(a as readonly [number, number] | TrackGravelStrip);
    const gb = normalizarTiraGrava(b as readonly [number, number] | TrackGravelStrip);
    return (ga.side ?? 0) === (gb.side ?? 0) && Math.abs((ga.width ?? 2.8) - (gb.width ?? 2.8)) <= 1;
  }
  if (capa === "pintura") {
    const pa = a as TrackPaintZone;
    const pb = b as TrackPaintZone;
    return pa.side === pb.side && pa.color === pb.color && (pa.pattern ?? 0) === (pb.pattern ?? 0);
  }
  if (capa === "escapatorias") {
    const ea = a as readonly [number, number, -1 | 0 | 1, number];
    const eb = b as readonly [number, number, -1 | 0 | 1, number];
    return ea[2] === eb[2] && Math.abs(ea[3] - eb[3]) <= 4;
  }
  if (capa === "barreras") {
    const ba = a as TrackBarrierZone;
    const bb = b as TrackBarrierZone;
    return ba.side === bb.side && ba.type === bb.type;
  }
  return false;
}

function fusionarDosElementos(capa: CapaEditor, a: unknown, b: unknown, s0: number, s1: number): unknown {
  if (capa === "escapatorias") {
    const ea = a as readonly [number, number, -1 | 0 | 1, number];
    const eb = b as readonly [number, number, -1 | 0 | 1, number];
    return [rd(s0), rd(s1), ea[2], rd(Math.min(ea[3], eb[3]))] as const;
  }
  if (capa === "grava") {
    const ga = normalizarGrava(a as readonly [number, number] | TrackGravelZone);
    const gb = normalizarGrava(b as readonly [number, number] | TrackGravelZone);
    return { ...ga, s0: rd(s0), s1: rd(s1), startOffset: rd(Math.max(ga.startOffset ?? 0, gb.startOffset ?? 0)) };
  }
  if (capa === "tirasGrava") {
    const ga = normalizarTiraGrava(a as readonly [number, number] | TrackGravelStrip);
    return { ...ga, s0: rd(s0), s1: rd(s1) };
  }
  const obj = { ...(a as Record<string, unknown>) };
  obj.s0 = rd(s0);
  obj.s1 = rd(s1);
  return obj;
}

/**
 * Aplica encaje automático al soltar un elemento arrastrado:
 * 1) Pega extremos s0/s1 a curvas o tramos contiguos.
 * 2) Limita el borde exterior frente a gradas OSM/manuales, edificios, pit-lane o barreras.
 * 3) Ajusta el inicio de grava al borde exterior del piano.
 * 4) Une tramos contiguos o separados por <= 12 m del mismo tipo y lado.
 */
export function encajarAlSoltar(
  perfilIn: TrackVisualProfile,
  ref: RefElemento,
  track: Track,
  curvas: CurvaEditor[],
  obstaculos: ObstaculosEntorno2D,
  opts: OpcionesEncaje = {},
): ResultadoEncaje {
  if (opts.desactivado) {
    return { perfil: perfilIn, refFinal: ref, mensajes: [] };
  }

  let perfil = clonarPerfil(perfilIn);
  const L = track.length;
  const mensajes: string[] = [];
  const addMsg = (m: string | null) => {
    if (m && !mensajes.includes(m)) mensajes.push(m);
  };

  let rango = leerRangoElemento(perfil, ref);
  if (!rango) return { perfil: perfilIn, refFinal: ref, mensajes: [] };

  const encajarExt = opts.encajarExtremos !== false;
  const encajarLat = opts.encajarLateral !== false;
  const fusionar = opts.fusionar !== false;

  // 1. Extremos longitudinales
  if (encajarExt) {
    const snap0 = encajarEstacion(rango.s0, track, perfil, curvas, ref, 11);
    if (rango.esPuntual) {
      if (snap0.s !== rango.s0) {
        rango.s0 = snap0.s;
        if (snap0.motivo) addMsg(`pegado a ${snap0.motivo}`);
      }
    } else {
      const snap1 = encajarEstacion(rango.s1, track, perfil, curvas, ref, 11);
      if (snap0.s !== rango.s0 && mod(snap1.s - snap0.s, L) >= 4) {
        rango.s0 = snap0.s;
        if (snap0.motivo) addMsg(`s0 pegado a ${snap0.motivo}`);
      }
      if (snap1.s !== rango.s1 && mod(snap1.s - rango.s0, L) >= 4) {
        rango.s1 = snap1.s;
        if (snap1.motivo) addMsg(`s1 pegado a ${snap1.motivo}`);
      }
    }
  }

  // 2. Borde exterior contra obstáculos y pianos
  if (encajarLat && !rango.esPuntual) {
    if (ref.capa === "escapatorias" && rango.lateralM !== undefined) {
      const libre = distanciaLibreObstaculos(track, perfil, obstaculos, rango.s0, rango.s1, rango.side, ref);
      if (libre.maxDistM !== null && rango.lateralM > libre.maxDistM) {
        rango.lateralM = libre.maxDistM;
        addMsg(libre.motivo);
      }
      // Si hay un margen de muro más cercano en ese tramo y lado, ajustarse a él
      for (const wm of perfil.wallMargins ?? []) {
        if (rango.side !== 0 && wm.side !== 0 && wm.side !== rango.side) continue;
        if (!intervalosSolapan(rango.s0, rango.s1, wm.s0, wm.s1, L, 0)) continue;
        const limBarrera = Math.max(2, rd(5 + wm.margin));
        if (rango.lateralM > limBarrera) {
          rango.lateralM = limBarrera;
          addMsg("ajustado a la barrera");
        }
      }
    } else if (ref.capa === "grava" && rango.lateralM !== undefined) {
      const wPiano = anchoPianoEnTramo(perfil, rango.s0, rango.s1, rango.side, L);
      if (wPiano > 0 && rango.lateralM > 0 && rango.lateralM < wPiano - 0.15) {
        rango.lateralM = rd(wPiano);
        addMsg("ajustado al borde del piano");
      }
    } else if (ref.capa === "tirasGrava" && rango.lateralM !== undefined) {
      const libre = distanciaLibreObstaculos(track, perfil, obstaculos, rango.s0, rango.s1, rango.side, ref);
      if (libre.maxDistM !== null && 1.2 + rango.lateralM > libre.maxDistM) {
        rango.lateralM = Math.max(0.5, rd(libre.maxDistM - 1.2));
        addMsg(libre.motivo);
      }
    } else if (ref.capa === "gradas" && rango.lateralM !== undefined) {
      for (const gs of perfil.gravelZones ?? []) {
        const g = normalizarGrava(gs);
        if (g.side !== 0 && g.side !== rango.side) continue;
        if (intervalosSolapan(rango.s0, rango.s1, g.s0, g.s1, L, 0)) {
          addMsg("aviso: sigue solapando con grava");
          break;
        }
      }
    }
  }

  // Persistir ajustes longitudinales y laterales al elemento antes de intentar fusionar
  {
    const lista = obtenerListaCapa(perfil, ref.capa);
    const el = lista[ref.indice];
    if (el !== undefined) {
      if (ref.capa === "escapatorias") {
        const arr = [...(el as readonly [number, number, -1 | 0 | 1, number])] as [number, number, -1 | 0 | 1, number];
        arr[0] = rango.s0;
        arr[1] = rango.s1;
        if (rango.lateralM !== undefined) arr[3] = rango.lateralM;
        lista[ref.indice] = arr;
      } else if (ref.capa === "grava") {
        const g = normalizarGrava(el as readonly [number, number] | TrackGravelZone);
        g.s0 = rango.s0;
        g.s1 = rango.s1;
        if (rango.lateralM !== undefined) g.startOffset = rango.lateralM;
        lista[ref.indice] = g;
      } else if (ref.capa === "tirasGrava") {
        const g = normalizarTiraGrava(el as readonly [number, number] | TrackGravelStrip);
        g.s0 = rango.s0;
        g.s1 = rango.s1;
        if (rango.lateralM !== undefined) g.width = rango.lateralM;
        lista[ref.indice] = g;
      } else if (ref.capa === "salchichas" || ref.capa === "vallas") {
        const obj = { ...(el as Record<string, unknown>) };
        obj.s = rango.s0;
        lista[ref.indice] = obj;
      } else if (el && typeof el === "object") {
        const obj = { ...(el as Record<string, unknown>) };
        obj.s0 = rango.s0;
        obj.s1 = rango.s1;
        if (ref.capa === "pianos" && rango.lateralM !== undefined) obj.width = rango.lateralM;
        if (ref.capa === "margenMuro" && rango.lateralM !== undefined) obj.margin = rango.lateralM;
        if (ref.capa === "gradas" && rango.lateralM !== undefined) obj.depth = rango.lateralM;
        if (ref.capa === "gradas" && rango.offsetM !== undefined) obj.offset = rango.offsetM;
        lista[ref.indice] = obj;
      }
      perfil = guardarListaCapa(perfil, ref.capa, lista);
    }
  }

  // 3. Fusión de tramos contiguos / cierre de huecos pequeños (<= 12 m)
  let refFinal: RefElemento = { ...ref };
  if (fusionar && !rango.esPuntual && ref.capa !== "gradas" && ref.capa !== "margenMuro") {
    let fusionado = true;
    while (fusionado) {
      fusionado = false;
      const lista = obtenerListaCapa(perfil, refFinal.capa);
      const actualEl = lista[refFinal.indice];
      const rA = leerRangoElemento(perfil, refFinal);
      if (!rA || actualEl === undefined) break;
      const a0 = mod(rA.s0, L);
      const a1 = mod(rA.s1, L);
      if (a0 > a1) break; // no fusionar tramos que envuelven la meta de forma automática

      for (let j = 0; j < lista.length; j++) {
        if (j === refFinal.indice) continue;
        const rB = leerRangoElemento(perfil, { capa: refFinal.capa, indice: j });
        if (!rB || rB.esPuntual) continue;
        const b0 = mod(rB.s0, L);
        const b1 = mod(rB.s1, L);
        if (b0 > b1) continue;
        if (!sonCompatiblesParaFusion(refFinal.capa, actualEl, lista[j])) continue;

        const gap = Math.max(a0, b0) - Math.min(a1, b1);
        if (gap <= HUECO_FUSION_M) {
          const ns0 = Math.min(a0, b0);
          const ns1 = Math.max(a1, b1);
          const merged = fusionarDosElementos(refFinal.capa, actualEl, lista[j], ns0, ns1);
          const nuevoIdx = j < refFinal.indice ? refFinal.indice - 1 : refFinal.indice;
          lista[refFinal.indice] = merged;
          const filtrada = lista.filter((_, idx) => idx !== j);
          perfil = guardarListaCapa(perfil, refFinal.capa, filtrada);
          refFinal = { capa: refFinal.capa, indice: nuevoIdx };
          addMsg(gap > 0.5 ? `hueco cerrado con el tramo #${j + 1}` : `unido con el tramo #${j + 1}`);
          fusionado = true;
          break;
        }
      }
    }
  }

  return { perfil, refFinal, mensajes };
}

/**
 * Convierte las gradas válidas de OSM (`env.gradas`) en entradas editables `TrackGrandstandSpec`
 * calculando su tramo [s0, s1], lado, profundidad, altura y distancia al borde del asfalto (`offset`).
 */
export function convertirGradasOsmAManuales(
  osmGradas: readonly GradaOsm2D[],
  track: Track,
): TrackGrandstandSpec[] {
  const n = track.xs.length;
  const ds = track.ds;
  const L = track.length;
  const PS = track.def.boxes.lado === "izquierda" ? -1 : 1;

  // Identificar la grada principal (enfrente de boxes, cerca de meta y paralela a la recta)
  let osmMain = -1;
  let bestMainD2 = 280 * 280;
  const p0 = muestrearTrack(track, 0);
  osmGradas.forEach(([gx, gy, , , ang], ci) => {
    const lat0 = (gx - p0.x) * p0.rx + (gy - p0.y) * p0.ry;
    if (lat0 * PS >= 0 || Math.abs(lat0) > 75) return;
    const align = Math.abs(Math.cos(ang) * p0.tx + Math.sin(ang) * p0.ty);
    if (align < 0.85) return;
    const d2 = (gx - p0.x) ** 2 + (gy - p0.y) ** 2;
    if (d2 < bestMainD2) {
      bestMainD2 = d2;
      osmMain = ci;
    }
  });

  const resultado: TrackGrandstandSpec[] = [];
  osmGradas.forEach(([gx, gy, glen, gdep, ang, gname], ci) => {
    let bestI = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const dx = gx - track.xs[i];
      const dy = gy - track.ys[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestI = i;
      }
    }
    const distPista = Math.sqrt(bestD2);
    const ip = (bestI - 1 + n) % n;
    const inext = (bestI + 1) % n;
    const tdx = track.xs[inext] - track.xs[ip];
    const tdy = track.ys[inext] - track.ys[ip];
    const tl = Math.hypot(tdx, tdy) || 1;
    const tx = tdx / tl;
    const ty = tdy / tl;
    const rx = ty;
    const ry = -tx;

    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const angTrk = Math.acos(clamp(Math.abs(ux * tx + uy * ty), 0, 1)) * (180 / Math.PI);
    if (!esGradaOsmValida(distPista, angTrk, gname || "")) return;

    const latSigned = (gx - track.xs[bestI]) * rx + (gy - track.ys[bestI]) * ry;
    const side: -1 | 1 = latSigned >= 0 ? 1 : -1;
    const hw = track.wReal * track.wr[bestI];

    const nl = (gname || "").toLowerCase();
    const isMitte = nl.includes("mitte");
    const depth = rd(isMitte ? Math.min(gdep, 17) : clamp(gdep, 12, 30));
    const height = rd(clamp(depth * 0.56, 9.5, 16.5));
    const offset = rd(clamp(Math.abs(latSigned) - hw - depth * 0.5, 2, 120));

    const sMid = bestI * ds;
    const halfLen = clamp(glen, 12, 320) * 0.5;
    let s0 = rd(sMid - halfLen);
    let s1 = rd(sMid + halfLen);
    if (s1 > L) {
      s0 = rd(s0 - L);
      s1 = rd(s1 - L);
    }

    const spec: TrackGrandstandSpec = {
      s0,
      s1,
      side,
      offset,
      depth,
      height,
      colorIdx: ci % 6,
    };
    if (ci === osmMain) spec.main = true;
    resultado.push(spec);
  });

  return resultado;
}
