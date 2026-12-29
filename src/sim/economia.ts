// El dinero de los equipos: sale de la pista y paga el desarrollo del coche. Puro y determinista.
//
// Tras cada carrera cada equipo cobra un fijo, el premio por los puestos de sus dos coches y una prima (o un recorte) de
// los patrocinadores según hayan acabado mejor o peor de lo que se esperaba de su coche al empezar el año; y paga lo que
// rompe. Los rivales, con las mismas cuentas. Las cuentas salen de los resultados guardados (s.rounds): no hay estado.
//
// Lo que cuenta para el coche no es cuánto dinero tienes, sino cuánto más (o menos) del que se esperaba de tu equipo: a
// los grandes, el techo de gasto y la cuota de túnel (ATR) ya les frenan. Con eso, cada mejora rinde más o menos
// (multDinero). No hay tienda de piezas: el dinero del periodo va entero a la mejora que toca, y tú eliges en qué se
// trabaja (Foco) una vez por periodo de túnel.
import { clamp } from "./rng";
import type { ResultRow, TeamDef } from "./session";

/** En qué se trabaja en un periodo: ya este coche, que no se rompa o el del año que viene. */
export type Foco = "coche" | "fiab" | "futuro";
export const FOCOS: Record<Foco, { nombre: string; icono: string; que: string }> = {
  coche: { nombre: "Este coche", icono: "🚀", que: "Todo a ir más rápido ya: carga y motor." },
  fiab: { nombre: "Que no se rompa", icono: "🔧", que: "Media mejora de ritmo y muchas menos averías." },
  futuro: { nombre: "El del año que viene", icono: "🔭", que: "Casi nada ahora; un paso mayor en invierno." },
};
/** Qué parte de la mejora normal da cada foco: aerodinámica y motor ahora, averías que quita y aerodinámica para el invierno. */
export const FOCO_K: Record<Foco, { aero: number; motor: number; fiab: number; futuro: number }> = {
  coche: { aero: 1.15, motor: 1, fiab: 0.15, futuro: 0 },
  fiab: { aero: 0.7, motor: 0.6, fiab: 1, futuro: 0 },
  futuro: { aero: 0.35, motor: 0.5, fiab: 0.15, futuro: 1.1 },
};

/** Lo que mueve de media un equipo en una temporada (M). Con más carreras, cada una paga menos. */
export const DINERO_TEMPORADA = 40;
export const mediaCarrera = (carreras: number) => DINERO_TEMPORADA / Math.max(1, carreras);
/** Reparto de una carrera media: fijo, premio por puestos (dos coches) y prima por cada puesto de más o de menos. */
const CERCA_DEL_CENTRO = 0.8;
const FIJO = 0.1, PREMIO = 0.9, PRIMA = 0.05, PRIMA_MAX = 6;
/** Lo que cuesta un coche destrozado y uno tocado, en carreras medias. */
export const DANOS = { accidente: 0.7, toque: 0.35 };
/** Un 10 % más de dinero que el esperado, una mejora un 10 % mayor (sobre lo que mueve un equipo medio). */
export const DINERO_K = 1;
/** En el paso del invierno, que es mayor, pesa menos. */
export const DINERO_K_INVIERNO = 0.55;
export const MULT_MIN = 0.6, MULT_MAX = 2;

export interface Apunte {
  /** Ronda (índice). */
  ronda: number;
  fijo: number;
  premio: number;
  prima: number;
  danos: number;
  /** Solo en tu equipo: lo que mueve la imagen (patrocinio.ts). */
  imagen: number;
  /** Lo que se esperaba ingresar con este coche. */
  esperado: number;
  total: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/** El puesto que se espera de cada uno de los dos coches de un equipo por su orden en la parrilla (0, el mejor). */
export function puestosEsperados(orden: number, coches = 22): [number, number] {
  // (ni el mejor gana siempre ni el peor acaba siempre el último: lo esperado se acerca algo al centro)
  const medio = (coches + 1) / 2, f = (p: number) => medio + (p - medio) * CERCA_DEL_CENTRO;
  return [f(2 * orden + 1), f(2 * orden + 2)];
}
const valor = (pos: number, coches: number) => (coches - pos) / Math.max(1, coches - 1);

/** Lo que cuesta reparar un coche tras una carrera, en carreras medias. */
export function danosDe(r: Pick<ResultRow, "status" | "reason">): number {
  if (r.status !== "out") return 0;
  if (/accidente/.test(r.reason ?? "")) return DANOS.accidente;
  return /toque|daños/.test(r.reason ?? "") ? DANOS.toque : 0;
}

/**
 * Las cuentas de todos los equipos en cada carrera. `asientos`: el equipo de cada asiento (id de coche); `orden`: los
 * equipos por lo que se esperaba de su coche al empezar el año (el mejor, primero).
 */
export function cuentas(rondas: (ResultRow[] | undefined)[], asientos: string[], orden: string[], carreras: number, imagen?: { equipo: string; porRonda: Record<number, number> }): Map<string, Apunte[]> {
  const m = mediaCarrera(carreras), n = asientos.length;
  const out = new Map<string, Apunte[]>(orden.map((id) => [id, []]));
  rondas.forEach((filas, ronda) => {
    if (!filas?.length) return;
    const suma = new Map<string, { premio: number; prima: number; danos: number; k: number }>(orden.map((id) => [id, { premio: 0, prima: 0, danos: 0, k: 0 }]));
    // (de mejor a peor: el primer coche de un equipo se compara con lo que se esperaba del primero)
    for (const [i, f] of filas.entries()) {
      const id = asientos[f.id], x = suma.get(id);
      if (!x) continue;
      const pos = f.status === "fin" ? i + 1 : n;
      const esp = puestosEsperados(orden.indexOf(id), n)[Math.min(1, x.k++)];
      x.premio += valor(pos, n);
      x.prima += clamp(esp - pos, -PRIMA_MAX, PRIMA_MAX);
      x.danos += danosDe(f);
    }
    for (const [id, x] of suma) {
      const espV = puestosEsperados(orden.indexOf(id), n).reduce((a, p) => a + valor(Math.min(n, p), n), 0);
      const im = imagen?.equipo === id ? (imagen.porRonda[ronda] ?? 0) : 0;
      const a: Apunte = { ronda, fijo: r2(FIJO * m), premio: r2(PREMIO * x.premio * m), prima: r2(PRIMA * x.prima * m), danos: r2(x.danos * m), imagen: im, esperado: r2((FIJO + PREMIO * espV) * m), total: 0 };
      a.total = r2(a.fijo + a.premio + a.prima + a.imagen - a.danos);
      out.get(id)!.push(a);
    }
  });
  return out;
}

/** De más (o de menos) sobre lo esperado, por carrera y en carreras medias, frente a la media de la parrilla. */
export function desvioDinero(libro: Map<string, Apunte[]>, equipo: string, desde: number, hasta: number, carreras: number): number {
  const m = mediaCarrera(carreras);
  let mio = 0, todos = 0, n = 0;
  for (const [id, xs] of libro) {
    const ys = xs.filter((a) => a.ronda >= desde && a.ronda < hasta);
    const d = ys.length ? ys.reduce((s, a) => s + a.total - a.esperado, 0) / ys.length / m : 0;
    if (id === equipo) mio = d;
    todos += d;
    n++;
  }
  return n ? mio - todos / n : 0;
}

/** Lo que rinde una mejora (1, lo normal) con ese desvío. */
export const multDinero = (desvio: number, k = DINERO_K): number => clamp(1 + k * desvio, MULT_MIN, MULT_MAX);

export interface EcoState {
  /** Desde qué ronda valen estas cuentas (0; más, en una partida empezada con el sistema anterior). */
  desde: number;
  /** Dinero extraordinario que aún no se ha repartido (M): cláusulas, primas y multas del invierno, fichajes a mitad de año. */
  saldo: number;
  /** Lo que mueve la imagen del equipo tras cada carrera (M). */
  imagen: Record<number, number>;
  /** El foco de cada periodo (el último elegido vale para los siguientes). */
  foco: Record<number, Foco>;
}
export const nuevaEco = (saldo = 0, desde = 0): EcoState => ({ desde, saldo: r2(saldo), imagen: {}, foco: {} });

/** El foco vigente en un periodo. */
export function focoEn(e: EcoState | undefined, periodo: number): Foco {
  for (let p = periodo; p >= 0; p--) if (e?.foco[p]) return e.foco[p];
  return "coche";
}

/** Lo que se puede adelantar para fichajes: se paga recortando las mejoras siguientes. */
export const CREDITO = 20;

/** Equipos en el orden de los asientos y por lo que se espera de su coche. */
export const asientosDe = (teams: Pick<TeamDef, "id" | "pilotos">[]): string[] => teams.flatMap((t) => t.pilotos.map(() => t.id));
