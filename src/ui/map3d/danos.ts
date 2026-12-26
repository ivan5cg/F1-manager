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
