// Daños de presentación. No se guarda nada en el coche ni se consume azar de la sesión.
interface Coche {
  id: number;
  slowPuncture: boolean;
  tyres?: { punctured?: boolean } | null;
}

export function ruedaPinchada(c: Coche): number {
  return c.slowPuncture || c.tyres?.punctured ? c.id & 3 : -1;
}

/** Chispas adicionales por segundo cuando el fondo arrastra en una recta. */
export function chispasFondo(dano: number, velocidad: number, curvatura: number): number {
  if (!(dano > 0) || velocidad <= 38 || Math.abs(curvatura) >= 0.003) return 0;
  return (18 + 42 * Math.min(1, dano / 0.02)) * Math.min(1, (velocidad - 38) / 22)
    * Math.min(1, (0.003 - Math.abs(curvatura)) / 0.0015);
}

interface Posicion { s: number; l0: number; vDib: number }

/** El evento solo trae los dos coches. Fijar el impacto entre las dos carrocerías, también en meta.
 * Si el otro ya se ha separado (p. ej. al saltar varios pasos), quedarse en el borde del primero. */
export function puntoDeToque(a: Posicion, b: Posicion, largo: number, escala: number, retraso: number) {
  const ds = b.s - a.s, cerca = ds - Math.round(ds / largo) * largo;
  const dl = (b.l0 - a.l0) / escala;
  const v = (a.vDib + b.vDib) / 2;
  const s = a.s + Math.max(-2.7, Math.min(2.7, cerca / 2)) - v * Math.max(0, retraso);
  const lado = a.l0 / escala + Math.max(-1, Math.min(1, dl / 2));
  return { s, lado, v, ds: cerca, dl, dv: Math.abs(a.vDib - b.vDib) };
}

/** Lo que le toca a cada coche en un toque: `embiste` por detrás, le `embisten`, se `monta` en la rueda del otro o se rozan de `lado`. */
export type PapelToque = "embiste" | "embestido" | "monta" | "lado";

/** `ds` y `dl`: dónde está el otro coche (m hacia delante y hacia la derecha). */
export function papelToque(ds: number, dl: number): PapelToque {
  const lejos = Math.abs(ds);
  if (lejos >= 4.2 || (Math.abs(dl) < 1.2 && lejos > 1.3)) return ds > 0 ? "embiste" : "embestido";
  // rueda con rueda, el de detrás se sube a la del otro
  return lejos > 1.3 && ds > 0 ? "monta" : "lado";
}

export interface Reaccion { dS: number; dLat: number; yaw: number; cabeceo: number; alabeo: number; salto: number }
export const DURA_TOQUE = 1.9;

/** Cómo se mueve un coche tras un toque. `lado`: hacia dónde lo aparta el otro (1 derecha). Empieza y acaba en cero. */
export function reaccionToque(papel: PapelToque, edad: number, lado: number, fuerza = 1): Reaccion {
  const r: Reaccion = { dS: 0, dLat: 0, yaw: 0, cabeceo: 0, alabeo: 0, salto: 0 };
  if (edad <= 0 || edad >= DURA_TOQUE) return r;
  // sube en una décima, se amortigua y se apaga del todo al final
  const sube = Math.sin(Math.min(1, edad / 0.1) * (Math.PI / 2)), fin = Math.min(1, (DURA_TOQUE - edad) / 0.4);
  const amort = (k: number): number => fuerza * sube * fin * Math.exp(-edad * k);
  const empuja = Math.sin(Math.min(1, edad / 0.28) * (Math.PI / 2)) ** 2 * fuerza * fin * Math.exp(-edad * 1.5);
  // la zaga culebrea y el piloto la va corrigiendo
  const vaiven = (hz: number): number => Math.sin(edad * hz);
  if (papel === "embiste") {
    r.dS = -0.7 * empuja; r.dLat = lado * 0.2 * amort(2.2); r.yaw = lado * 0.07 * vaiven(12) * amort(2.4);
    r.cabeceo = -0.045 * amort(5) * Math.cos(edad * 14);
  } else if (papel === "embestido") {
    r.dS = 0.9 * empuja; r.dLat = lado * 0.35 * amort(1.7); r.yaw = lado * 0.3 * vaiven(7) * amort(1.7);
    r.cabeceo = 0.035 * amort(5) * Math.cos(edad * 14);
  } else if (papel === "monta") {
    const vuelo = 0.42 + 0.1 * fuerza, x = edad / vuelo;
    r.salto = x < 1 ? 0.34 * fuerza * 4 * x * (1 - x) : x < 1.4 ? 0.05 * fuerza * Math.sin(((x - 1) / 0.4) * Math.PI) : 0;
    r.alabeo = lado * 0.2 * amort(3); r.cabeceo = 0.06 * amort(4.5);
    r.dLat = lado * 0.7 * amort(1.6); r.yaw = lado * 0.16 * vaiven(8) * amort(2);
  } else {
    r.dLat = lado * 0.55 * amort(1.8); r.yaw = lado * 0.13 * vaiven(9) * amort(2.2); r.alabeo = lado * 0.05 * amort(4);
  }
  return r;
}

/** Filtra los sucesos que merecen repetición visual (excluye averías mecánicas, sin combustible, DSQ y garaje). */
export function esIncidenteVisual(ev: { kind: string; code?: string; choque?: boolean }, fxK?: string | null): boolean {
  if (ev.kind !== "incident") return false;
  switch (ev.code) {
    case "toque":
    case "carambola":
    case "pinchazo":
    case "pinchazoRestos":
    case "trompo":
    case "salida":
      return true;
    case "abandono":
      return ev.choque === true || fxK === "crash";
    default:
      return false;
  }
}
