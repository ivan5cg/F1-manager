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
  return { s, lado, v };
}

/** Reacción visual amortiguada de carrocería y suspensión tras un toque o choque. */
export function sacudidaToque(edad: number, lado: number, fuerza = 1): { dLat: number; yaw: number; cabeceo: number } {
  if (edad < 0 || edad >= 1.15) return { dLat: 0, yaw: 0, cabeceo: 0 };
  const env = Math.sin(Math.min(1, edad / 0.14) * (Math.PI / 2)) * Math.exp(-edad * 3.1);
  return {
    dLat: lado * 0.48 * fuerza * env,
    yaw: lado * 0.16 * fuerza * Math.sin(edad * 13.5) * Math.exp(-edad * 3.4),
    cabeceo: -0.024 * fuerza * Math.exp(-edad * 5.5),
  };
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
