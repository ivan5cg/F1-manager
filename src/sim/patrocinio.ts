// Los patrocinadores: lo que pagan o recortan tras cada carrera según la imagen del equipo (`repPrensa`, 0 a 100), que
// sale de lo que contestas a la prensa y de las promesas que cumples. Va al presupuesto de desarrollo. Con una imagen
// normal (40 a 60) no pasa nada; en los extremos, unos 4 M en toda la temporada, dure las carreras que dure.
import { clamp } from "./rng";
import { devLeft } from "./development";
import type { SeasonState } from "./season";

/** Lo que mueve la imagen en una temporada entera, como mucho (M). */
export const PATROCINIO_TEMPORADA = 4;
const MARGEN = 10;

/** Lo que pagan (o recortan) en una carrera, en M. */
export function patrocinioPorCarrera(imagen: number, carreras: number): number {
  const d = imagen - 50;
  const k = Math.sign(d) * clamp((Math.abs(d) - MARGEN) / (50 - MARGEN), 0, 1);
  return Math.round((k * PATROCINIO_TEMPORADA * 100) / Math.max(1, carreras)) / 100;
}

/** Apunta lo de esta carrera en el presupuesto (nunca quita más de lo que queda). Devuelve lo que cambia. */
export function aplicarPatrocinio(s: SeasonState, carreras: number): number {
  if (!s.dev || s.gp || !s.paddock) return 0;
  if (s.dev.eco) {
    // (se apunta en la ronda que se acaba de correr: s.round ya es la siguiente)
    const y = patrocinioPorCarrera(s.paddock.repPrensa, carreras);
    if (y) s.dev.eco.imagen[Math.max(0, s.round - 1)] = y;
    return y;
  }
  const x = Math.max(patrocinioPorCarrera(s.paddock.repPrensa, carreras), -Math.max(0, devLeft(s.dev)));
  if (x) s.dev.budget = Math.round((s.dev.budget + x) * 100) / 100;
  return x;
}
