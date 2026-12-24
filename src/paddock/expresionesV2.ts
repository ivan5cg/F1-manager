// Fase 6 de PLAN-PERSONAJES-V2.md:
// Motor puro de expresiones faciales, parpadeo natural y visemas básicos (A/E/O/M/F) sincronizados
// con texto en español para los shape keys de `Cabeza_base` (MPFB2).

import type { PesosBoca } from "./hablaV2";

export const SHAPE_KEYS_V2 = [
  "parpadeo",
  "visema_A",
  "visema_E",
  "visema_O",
  "visema_M",
  "visema_F",
  "sonrisa",
  "enfado",
] as const;

export type NombreShapeKeyV2 = (typeof SHAPE_KEYS_V2)[number];
export type VisemaV2 = "A" | "E" | "O" | "M" | "F" | null;
export type EmocionFacialV2 = "neutra" | "sonrisa" | "seriedad" | "enfado";

export interface EstadoFacialV2 {
  parpadeo: number;
  visema_A: number;
  visema_E: number;
  visema_O: number;
  visema_M: number;
  visema_F: number;
  sonrisa: number;
  enfado: number;
}

/** Convierte un texto en español a una secuencia de visemas básicos (A/E/O/M/F y pausas null). */
export function textoAVisemas(texto: string): VisemaV2[] {
  const limpio = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const out: VisemaV2[] = [];
  for (const ch of limpio) {
    if (ch === "a") out.push("A");
    else if (ch === "e" || ch === "i") out.push("E");
    else if (ch === "o" || ch === "u") out.push("O");
    else if (ch === "m" || ch === "b" || ch === "p") out.push("M");
    else if (ch === "f" || ch === "v") out.push("F");
    else if (ch === " " || ch === "," || ch === "." || ch === ";" || ch === "?" || ch === "!") {
      if (out.length && out[out.length - 1] !== null) out.push(null);
    }
  }
  return out;
}

/**
 * Parpadeo natural determinista por personaje: un parpadeo rápido (~0,16 s) cada 3,2–5,1 s,
 * con un doble parpadeo ocasional para evitar aspecto robótico.
 */
export function parpadeoNatural(tiempo: number, semilla: number): number {
  const periodo = 3.2 + ((Math.abs(semilla) * 0.6180339) % 1) * 1.9;
  const fase = (tiempo + Math.abs(semilla) * 1.37) % periodo;
  const pulso = (t: number, centro: number) => {
    const d = Math.abs(t - centro);
    if (d > 0.09) return 0;
    const x = 1 - d / 0.09;
    return x * x * (3 - 2 * x);
  };
  let p = pulso(fase, 0.25);
  // Doble parpadeo cada 3 ciclos
  if (Math.floor((tiempo + Math.abs(semilla) * 1.37) / periodo) % 3 === 0) {
    p = Math.max(p, pulso(fase, 0.52) * 0.85);
  }
  return p;
}

/**
 * Calcula los pesos de los 8 shape keys en el instante `tiempo`:
 * - Si `habla` y hay `texto`, recorre `textoAVisemas(texto)` a ~10 fonemas/s; si no hay texto pero
 *   `apertura > 0`, alterna visemas naturales A/E/O/M con la cadencia de `apertura`.
 * - Aplica `emocion` (`sonrisa`, `seriedad`, `enfado` o `neutra`) y `parpadeoNatural`.
 */
export function calcularEstadoFacialV2(opts: {
  tiempo: number;
  semilla: number;
  habla: boolean;
  apertura?: number;
  texto?: string;
  emocion?: EmocionFacialV2;
  /** Boca de lo que está diciendo (hablaV2.ts): manda sobre `texto` y `apertura`. */
  boca?: PesosBoca;
}): EstadoFacialV2 {
  const e: EstadoFacialV2 = {
    parpadeo: parpadeoNatural(opts.tiempo, opts.semilla),
    visema_A: 0,
    visema_E: 0,
    visema_O: 0,
    visema_M: 0,
    visema_F: 0,
    sonrisa: 0,
    enfado: 0,
  };

  if (opts.boca) {
    for (const k of ["A", "E", "O", "M", "F"] as const) e[`visema_${k}`] = opts.boca[k];
  } else if (opts.habla) {
    const amp = Math.max(0, Math.min(1, opts.apertura ?? 0.85));
    const visemas = opts.texto ? textoAVisemas(opts.texto) : [];
    if (visemas.length > 0) {
      const idx = Math.floor(opts.tiempo * 10.5) % visemas.length;
      const v = visemas[idx];
      if (v) e[`visema_${v}`] = 0.85 * amp;
    } else if (amp > 0.04) {
      const ciclo: VisemaV2[] = ["A", "E", "O", "M", "A", "F", "E", "O"];
      const v = ciclo[Math.floor(opts.tiempo * 8.5 + Math.abs(opts.semilla)) % ciclo.length];
      if (v) e[`visema_${v}`] = amp;
    }
  }

  // nadie mira con los ojos como platos: el párpado baja un poco siempre
  e.parpadeo = Math.max(e.parpadeo, 0.12);

  switch (opts.emocion) {
    case "sonrisa":
      e.sonrisa = 0.85;
      break;
    case "enfado":
      e.enfado = 0.9;
      break;
    case "seriedad":
      e.enfado = 0.35;
      e.visema_M = Math.max(e.visema_M, 0.25);
      break;
    default:
      // en reposo, gesto amable: con la boca recta parecían todos enfadados
      e.sonrisa = 0.38;
      break;
  }

  // hablando, la sonrisa se recoge: con las comisuras fijas los labios casi no se movían
  if (opts.boca) e.sonrisa *= 0.6;
  return e;
}

/** Aplica suavemente `EstadoFacialV2` a los `morphTargetInfluences` de `Cabeza_base`. */
export function aplicarExpresionMPFB2(
  cabeza: { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] } | null | undefined,
  estado: EstadoFacialV2,
  suavizado = 0.35,
): void {
  if (!cabeza?.morphTargetDictionary || !cabeza.morphTargetInfluences) return;
  const dict = cabeza.morphTargetDictionary;
  const inf = cabeza.morphTargetInfluences;
  for (const clave of SHAPE_KEYS_V2) {
    const idx = dict[clave];
    if (idx === undefined) continue;
    const prev = inf[idx] ?? 0;
    const obj = estado[clave];
    inf[idx] = prev + (obj - prev) * suavizado;
  }
}
