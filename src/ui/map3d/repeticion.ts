// Gestión pura de clips de repetición 3D: recorte, ventana (con extrapolación post-pausa), interpolación y anclaje de toques.
import { puntoDeToque } from "./danos";

export const REC_T = 45;
export const CLIP_PRE = 3.2;
export const CLIP_POST = 5.4;
export const CLIP_POST_PAUSA = 4.4;
export const MAX_CLIPS = 8;

export type RecBox = { d: number; lat: number; giro: number; curva: number; gar: number } | null;

/**
 * Tupla compacta por coche en un fotograma grabado:
 * [0:s, 1:lNorm, 2:yaw, 3:fxCode, 4:fxTau, 5:gnd, 6:fxSide, 7:fxW, 8:fxH, 9:yUpNorm,
 *  10:box, 11:pinchada, 12:fondo, 13:vDib, 14:sGolpe,
 *  15:acc, 16:roll, 17:kap, 18:spin, 19:spinD, 20:spinI,
 *  21:wing, 22:enPista]
 */
export type RecCar = [
  number, number, number, number, number, number, number, number, number, number,
  RecBox, number, number, number, number,
  number, number, number, number, number, number,
  number, number,
];

export interface RecFrame {
  t: number;
  cars: Map<number, RecCar>;
}

export interface PuntoToque {
  s: number;
  lado: number;
  v: number;
  /** Dónde estaba el segundo coche respecto al primero (m hacia delante y hacia la derecha) y a cuánto se acercaban (m/s). */
  ds?: number;
  dl?: number;
  dv?: number;
}

/** Recorta una copia independiente de los fotogramas alrededor del instante del incidente. */
export function recortarClip(rec: RecFrame[], tInc: number, pre = CLIP_PRE, post = CLIP_POST): RecFrame[] {
  const minT = tInc - pre - 0.15;
  const maxT = tInc + post + 0.15;
  const out: RecFrame[] = [];
  for (const f of rec) {
    if (f.t < minT) continue;
    if (f.t > maxT) break;
    out.push({ t: f.t, cars: new Map(f.cars) });
  }
  return out;
}

/** Ventana [t0, t1] reproducible de un incidente; permite extrapolar si la pausa automática cortó la grabación justo al chocar. */
export function ventanaReplay(frames: RecFrame[], tInc: number, extrapolar: boolean): { t0: number; t1: number } | null {
  if (!frames.length) return null;
  const tFirst = frames[0].t;
  const tLast = frames[frames.length - 1].t;
  let t0 = Math.max(tFirst, tInc - CLIP_PRE);
  const t1 = extrapolar && tLast < tInc + 1.5
    ? Math.max(tLast, tInc + CLIP_POST_PAUSA)
    : Math.min(tLast, tInc + CLIP_POST);
  if (t1 - t0 < 0.8) t0 = Math.max(tFirst, t1 - 3.5);
  if (t1 - t0 < 0.5) return null;
  return { t0, t1 };
}

/** Devuelve el par de fotogramas que rodea `t`, o el último fotograma con `extraDt > 0` para extrapolación post-pausa. */
export function interpolarFrame(
  frames: RecFrame[],
  t: number,
): { a: RecFrame; b: RecFrame; w: number; extraDt: number } | null {
  const n = frames.length;
  if (!n) return null;
  if (n === 1) return { a: frames[0], b: frames[0], w: 0, extraDt: Math.max(0, t - frames[0].t) };
  const last = frames[n - 1];
  if (t >= last.t) return { a: last, b: last, w: 0, extraDt: t - last.t };
  if (t <= frames[0].t) return { a: frames[0], b: frames[0], w: 0, extraDt: 0 };
  // Búsqueda binaria del primer fotograma con f.t > t
  let lo = 1, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t > t) hi = mid;
    else lo = mid + 1;
  }
  const a = frames[lo - 1], b = frames[lo];
  const dt = b.t - a.t;
  const w = dt > 0 ? Math.max(0, Math.min(1, (t - a.t) / dt)) : 0;
  return { a, b, w, extraDt: 0 };
}

/** Resuelve el punto de impacto en coordenadas reales de pista a partir de la grabación (útil a alta velocidad o en replay). */
export function resolverPuntoDesdeRec(
  frames: RecFrame[],
  t: number,
  id: number,
  otro: number | null,
  L: number,
  wReal: number,
  wrAt: (s: number) => number,
): PuntoToque | null {
  if (!frames.length) return null;
  let best = frames[0], bestD = Math.abs(best.t - t);
  for (let i = 1; i < frames.length; i++) {
    const d = Math.abs(frames[i].t - t);
    if (d < bestD) { best = frames[i]; bestD = d; }
    else if (frames[i].t > t) break;
  }
  const a = best.cars.get(id);
  if (!a) return null;
  const la = a[1] * wReal * wrAt(a[0]);
  const va = a[13] ?? 0;
  const b = otro !== null ? best.cars.get(otro) : undefined;
  if (!b) return { s: a[0], lado: la, v: va };
  const lb = b[1] * wReal * wrAt(b[0]);
  const vb = b[13] ?? va;
  return puntoDeToque(
    { s: a[0], l0: la, vDib: va },
    { s: b[0], l0: lb, vDib: vb },
    L,
    1,
    0,
  );
}
