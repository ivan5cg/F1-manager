/** Presupuesto de píxeles por fotograma. El HUD sigue a resolución CSS.
 * La escala se aplica también tras girar el móvil o cambiar de pantalla. */
export function densidadPaddock(q: number, ancho: number, alto: number, dpr: number, movil: boolean, escala = 1) {
  const maximo = q === 0 ? 1 : q === 1 ? 1.5 : 2;
  const nativa = Math.min(dpr, maximo);
  if (!movil) return nativa;
  const pixeles = [640000, 900000, 1350000, 1700000][q];
  return Math.min(nativa, Math.sqrt(pixeles / Math.max(1, ancho * alto))) * escala;
}
