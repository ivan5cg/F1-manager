// P2 · Resumen de la partida para el paddock: mundial, última carrera, moral de tus pilotos y el «tono» con el que
// llega tu equipo. Es solo lectura (se construye desde la temporada en `src/ui/hubs.ts`) y no toca la simulación.

export type TonoPartida = "euforia" | "bien" | "normal" | "mal" | "crisis";

export interface PilotoMundial {
  nombre: string;
  equipoId: string;
  puntos: number;
}

export interface EquipoMundial {
  equipoId: string;
  nombre: string;
  color: string;
  puntos: number;
}

export interface ContextoPartida {
  /** Carreras disputadas en la temporada. */
  rondas: number;
  /** Mundial de pilotos, en orden. */
  pilotos: PilotoMundial[];
  /** Mundial de constructores, en orden. */
  constructores: EquipoMundial[];
  /** Tu posición en constructores (1 = líder); 0 si aún no hay carreras. */
  posicionPropia: number;
  ultimaCarrera?: {
    gp: string;
    ganador: string;
    ganadorEquipoId: string;
    /** Mejor posición de tus pilotos; null si ninguno acabó. */
    mejorPropio: number | null;
  };
  /** Moral de tus pilotos (0-100). */
  moral: { nombre: string; moral: number }[];
  tono: TonoPartida;
  /** Cómo reacciona tu equipo a tu resultado más reciente (reacciones.ts); null si no hay nada que celebrar ni lamentar. */
  reaccion?: import("./reacciones").ReaccionEquipo | null;
  /** Equipo líder del mundial de constructores. */
  liderEquipoId?: string;
  /** Equipo inmediatamente por delante (o por detrás si vas líder) en constructores. */
  rivalEquipoId?: string;
}

/**
 * Cómo llega tu equipo al fin de semana, según la última carrera, lo que se espera de él (su puesto en constructores)
 * y la moral de sus pilotos.
 */
export function tonoDe(mejorPropio: number | null | undefined, posicionPropia: number, moralMedia: number | null): TonoPartida {
  if (mejorPropio === undefined) return moralMedia !== null && moralMedia < 30 ? "mal" : "normal";
  const esperado = posicionPropia > 0 ? Math.max(4, posicionPropia * 2 + 1) : 10;
  let tono: TonoPartida;
  if (mejorPropio === 1) tono = "euforia";
  else if (mejorPropio !== null && mejorPropio <= 3) tono = "bien";
  else if (mejorPropio !== null && mejorPropio <= esperado) tono = "normal";
  else tono = "mal";
  if (tono === "mal" && moralMedia !== null && moralMedia < 35) tono = "crisis";
  if (tono === "normal" && posicionPropia === 1) tono = "bien";
  return tono;
}

export function construirContextoPartida(d: {
  rondas: number;
  pilotos: PilotoMundial[];
  constructores: EquipoMundial[];
  equipoJugador: string;
  ultimaCarrera?: ContextoPartida["ultimaCarrera"];
  moral: { nombre: string; moral: number }[];
}): ContextoPartida {
  const pos = d.rondas ? d.constructores.findIndex((e) => e.equipoId === d.equipoJugador) + 1 : 0;
  const media = d.moral.length ? d.moral.reduce((s, m) => s + m.moral, 0) / d.moral.length : null;
  const rival = pos > 1 ? d.constructores[pos - 2] : pos === 1 ? d.constructores[1] : undefined;
  return {
    rondas: d.rondas,
    pilotos: d.pilotos,
    constructores: d.constructores,
    posicionPropia: pos,
    ultimaCarrera: d.ultimaCarrera,
    moral: d.moral,
    tono: tonoDe(d.rondas ? (d.ultimaCarrera ? d.ultimaCarrera.mejorPropio : null) : undefined, pos, media),
    liderEquipoId: d.rondas ? d.constructores[0]?.equipoId : undefined,
    rivalEquipoId: rival?.equipoId,
  };
}

/** Cuánto atrae tu garaje a la prensa según el tono (0-1): más si hay noticia, buena o mala. */
export function interesPrensa(tono: TonoPartida): number {
  return tono === "euforia" ? 0.8 : tono === "crisis" ? 0.75 : tono === "mal" ? 0.5 : tono === "bien" ? 0.4 : 0.1;
}
