// Conocimiento de neumáticos de cada equipo (separado de strategy.ts para no
// cargar el optimizador estratégico ni Session en el arranque inicial).
import { Rng } from "./rng";
import { Compound, HiddenTyre, WET } from "./tyres";
import type { Forecast } from "./weather";
import type { TeamDef } from "./sessionMeta";

export interface TeamKnowledge {
  hidden: HiddenTyre; // su estimación de lo oculto
  noise: Record<Compound, number>; // error relativo de su estimación por compuesto
  measured: Partial<Record<Compound, { perLap: number; laps: number }>>;
  /** Caché de perfiles de tanda, por compuesto, coche y temperatura (es una función pura de esas claves). */
  profile: Record<string, { dt: number[]; wear: number[]; trackT: number; cum?: number[] }>;
  wetIn: number;
  wetOut: number;
  quality: number; // meteorólogo
  strategy: number;
  fc: Forecast | null;
  fcT: number;
}

/** Calentar el juego nuevo en la vuelta de salida (s): los duros tardan más. */
export const WARM_UP: Record<Compound, number> = { S: 0.6, M: 0.9, H: 1.3, I: 0.5, W: 0.4 };

export function buildKnowledge(truth: HiddenTyre, team: TeamDef, rng: Rng): TeamKnowledge {
  const n0 = 0.06 + ((100 - team.estrategia) / 100) * 0.3;
  const noise = { S: n0, M: n0, H: n0, I: n0 * 1.3, W: n0 * 1.3 };
  return {
    hidden: {
      wearMult: { S: truth.wearMult.S * rng.logn(n0), M: truth.wearMult.M * rng.logn(n0), H: truth.wearMult.H * rng.logn(n0), I: truth.wearMult.I * rng.logn(n0), W: truth.wearMult.W * rng.logn(n0) },
      thermalOffset: truth.thermalOffset + rng.gauss(0, 1 + n0 * 12),
      grainProne: truth.grainProne * rng.logn(n0 * 2),
    },
    noise, measured: {}, profile: {},
    // cuándo pasa cada equipo de slicks a intermedios y vuelve: alrededor del punto de cruce, unos antes y otros tarde
    wetIn: WET.si * rng.range(0.9, 1.4), wetOut: WET.si * rng.range(0.6, 0.9),
    quality: team.meteo, strategy: team.estrategia, fc: null, fcT: -999,
  };
}
