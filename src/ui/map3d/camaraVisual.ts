// Cálculos puros de realización TV, inercia sutil de la cámara seguir y sensación de velocidad con DRS/Modo X.
// Sin dependencias de Three.js para poder probarlos directamente en Node.

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export interface DueloTv {
  pos: number;
  gap: number;
  esJugador: boolean;
  maniobra: boolean;
  dueloActivo: boolean;
  ritmoCierre?: number;
}

/** Puntuación de una batalla para la realización automática en cámara TV. */
export function puntuacionDueloTv(o: DueloTv): number {
  const jugador = o.esJugador ? 55 : 0;
  const podio = o.pos === 1 ? 12 : o.pos <= 3 ? 6 : 0;
  const posicion = Math.max(0, 24 - o.pos) * 1.1;
  const proximidad = Math.max(0, 0.85 - Math.max(0, o.gap)) * 18;
  const maniobra = o.maniobra ? 28 : 0;
  const duelo = o.dueloActivo ? 16 : 0;
  const cierre = clamp((o.ritmoCierre ?? 0) * 8, 0, 12);
  return jugador + podio + posicion + proximidad + maniobra + duelo + cierre;
}

export interface EntradaSeguir {
  v: number;
  acc: number;
  curv: number;
  kAhead: number;
  fast: number;
  reduced: boolean;
}

export interface InerciaSeguir {
  dDist: number;
  dFov: number;
  dLat: number;
  lookLat: number;
}

/** Inercia sutil de fuerzas G (distancia, FOV, deriva lateral y mirada al ápice) para la cámara seguir. */
export function inerciaSeguir(o: EntradaSeguir): InerciaSeguir {
  if (o.reduced) return { dDist: 0, dFov: 0, dLat: 0, lookLat: 0 };
  const vK = clamp((o.v - 18) / 70, 0, 1);
  const latG = clamp((o.v * o.v * o.curv) / 42, -1, 1);
  const dDist = clamp((o.acc / 32) * 1.8, -2.6, 1.8) * o.fast;
  const dFov = clamp(vK * 2.6 + (o.acc / 35) * 1.4, -1.0, 3.8);
  const dLat = clamp(-latG * 1.4, -1.4, 1.4);
  const lookLat = clamp(-o.kAhead * 110, -1, 1) * vK * 2.6;
  return { dDist, dFov, dLat, lookLat };
}

/** Aumento sutil de FOV en abordo/piloto al llevar abierto el DRS o el Modo X a alta velocidad. */
export function fovDrsVisual(drs: number, v: number, reduced: boolean): number {
  if (reduced) return 0;
  return clamp(drs, 0, 1) * clamp((v - 45) / 40, 0, 1) * 1.6;
}
