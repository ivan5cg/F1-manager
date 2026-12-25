// Cómo reacciona tu gente a tu último resultado: el recibimiento en el garaje, la postura de quien espera por el paddock
// y el ánimo de cada piloto en el debrief. Puro: sin DOM ni three. Solo se ve; no toca la simulación.
import { tonoDe, type TonoPartida } from "./partida";

export interface ReaccionEquipo {
  tono: TonoPartida;
  /** Lo que se dice al entrar en el garaje. */
  aviso: string;
  /** El piloto del resultado, si hay a quién abrazar o consolar. */
  piloto?: string;
}

export interface ResultadoPropio { nombre: string; /** null: no acabó. */ pos: number | null }

/**
 * El resultado más reciente del que hablar: la clasificación o la sprint de este fin de semana y, si aún no se ha salido a
 * pista, la última carrera. Tras los libres ya no hay recibimiento.
 */
export function reaccionDe(d: {
  posicionPropia: number;
  clasificacion?: ResultadoPropio[];
  sprint?: ResultadoPropio[];
  /** La carrera anterior, solo si este fin de semana no se ha rodado todavía. */
  carrera?: { gp: string; pilotos: ResultadoPropio[] };
}): ReaccionEquipo | null {
  const que = d.clasificacion?.length ? "clasi" : d.sprint?.length ? "sprint" : d.carrera?.pilotos.length ? "carrera" : null;
  if (!que) return null;
  const lista = [...(que === "clasi" ? d.clasificacion! : que === "sprint" ? d.sprint! : d.carrera!.pilotos)].sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
  const [mejor] = lista, pos = mejor.pos, ninguno = lista.every((p) => p.pos === null);
  const tono: TonoPartida = ninguno && que !== "clasi" ? "crisis" : tonoDe(pos, d.posicionPropia, null);
  if (tono === "normal") return null;
  const apellido = mejor.nombre.split(" ").slice(1).join(" ") || mejor.nombre;
  const donde = que === "clasi" ? "la clasificación" : que === "sprint" ? "la sprint" : d.carrera!.gp;
  const aviso = tono === "euforia"
    ? que === "clasi" ? `¡Pole de ${apellido}! El garaje es una fiesta` : que === "sprint" ? `¡${apellido} gana la sprint! El garaje es una fiesta` : `Tu equipo sigue celebrando la victoria de ${apellido} en ${donde}`
    : tono === "bien"
      ? `Buen ambiente en el garaje: ${apellido}, ${pos}.º en ${donde}`
      : ninguno ? `Caras largas en el garaje: ningún coche acabó en ${donde}` : `Caras largas en el garaje después de ${donde}`;
  return { tono, aviso, piloto: mejor.nombre };
}

export type GestoReaccion = "abrazo" | "festeja" | "festeja_puno" | "celebrar" | "puno" | "abatido" | "manos_cabeza" | "brazos_cruzados" | "parado";
export interface PuestoReaccion {
  /** Metros respecto al centro del garaje, entre los dos coches: x a la derecha, z hacia la puerta del pit lane. */
  x: number; z: number;
  /** Hacia dónde mira (0 = +z). */
  giro: number;
  gesto: GestoReaccion;
}

/** Distancia entre los pies de dos personas que se abrazan. */
export const HUECO_ABRAZO = 0.4;

/**
 * Dónde se pone cada uno en el recibimiento. El primer puesto es el del piloto; los demás, mecánicos. Los que no salen
 * aquí siguen trabajando.
 */
export function puestosReaccion(tono: TonoPartida): { piloto: PuestoReaccion | null; mecanicos: PuestoReaccion[] } {
  const alCentro = (x: number, z: number, gesto: GestoReaccion): PuestoReaccion => ({ x, z, giro: Math.atan2(-x, -z), gesto });
  if (tono === "euforia") return {
    // el piloto y un mecánico, abrazados; otra pareja al lado y el resto alrededor
    piloto: { x: -HUECO_ABRAZO / 2, z: 0, giro: Math.PI / 2, gesto: "abrazo" },
    mecanicos: [
      { x: HUECO_ABRAZO / 2, z: 0, giro: -Math.PI / 2, gesto: "abrazo" },
      alCentro(-0.95, 1.05, "festeja"), alCentro(1.0, 0.95, "festeja_puno"), alCentro(0.15, -1.35, "festeja"), alCentro(-1.15, -0.75, "celebrar"), alCentro(1.2, -0.7, "celebrar"),
    ],
  };
  if (tono === "bien") return {
    piloto: { x: 0, z: -0.2, giro: 0, gesto: "puno" },
    mecanicos: [alCentro(-0.95, 0.75, "celebrar"), alCentro(0.95, 0.7, "celebrar"), alCentro(1.15, -0.65, "festeja_puno")],
  };
  if (tono === "crisis") return {
    piloto: { x: 0, z: 0, giro: 0.5, gesto: "manos_cabeza" },
    mecanicos: [alCentro(-1.0, 0.5, "abatido"), alCentro(0.95, 0.65, "brazos_cruzados"), alCentro(-0.55, -1.2, "abatido"), alCentro(1.15, -0.8, "manos_cabeza")],
  };
  return {
    piloto: { x: 0, z: 0, giro: 0.4, gesto: "abatido" },
    mecanicos: [alCentro(0.95, 0.55, "brazos_cruzados"), alCentro(-1.0, 0.6, "abatido")],
  };
}

/** Lo que hace de pie alguien de tu equipo en un rato suelto, según el ánimo; null: lo de siempre. `azar` y `cual`, de 0 a 1. */
export function gestoSuelto(tono: TonoPartida, azar: number, cual: number): GestoReaccion | null {
  // la fiesta es en el garaje: por el paddock, un gesto suelto muy de vez en cuando y solo tras ganar
  if (tono === "euforia") return azar < 0.08 ? (cual < 0.5 ? "puno" : "celebrar") : null;
  if (tono === "mal") return azar < 0.35 ? (cual < 0.6 ? "abatido" : "brazos_cruzados") : null;
  if (tono === "crisis") return azar < 0.55 ? (cual < 0.55 ? "abatido" : cual < 0.8 ? "brazos_cruzados" : "manos_cabeza") : null;
  return null;
}

/** Expresión de la cara y cuánto baja la cabeza (radianes) con cada ánimo. */
export function semblante(tono: TonoPartida): { emocion: "neutra" | "sonrisa" | "seriedad"; cabizbajo: number } {
  if (tono === "euforia" || tono === "bien") return { emocion: "sonrisa", cabizbajo: 0 };
  if (tono === "mal") return { emocion: "seriedad", cabizbajo: 0.14 };
  if (tono === "crisis") return { emocion: "seriedad", cabizbajo: 0.26 };
  return { emocion: "neutra", cabizbajo: 0 };
}

/** Ánimo de un piloto al sentarse en el debrief, por cómo acabó. */
export function animoPiloto(p: { pos: number | null }, posicionEquipo: number): TonoPartida {
  return p.pos === null ? "crisis" : tonoDe(p.pos, posicionEquipo, null);
}
