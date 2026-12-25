// Cuentas de la pantalla de carrera que no dependen del DOM: qué filas enseña la torre comprimida y de qué color va
// cada tramo de la línea de vueltas. La pantalla las dibuja en sessionView.ts y su estilo está en carrera.css.

/**
 * Puestos que enseña la torre comprimida: siempre el líder, tus pilotos y los que tienen justo delante y detrás. Con el
 * sitio que quede se abre alrededor de ellos, de los más cercanos a los más lejanos, y si aún sobra, desde la cabeza.
 * `clave`: puestos de tus pilotos en carrera (y del coche que sigues). `total`: coches que se pueden enseñar. `n`: filas.
 */
export function filasTorre(clave: number[], total: number, n: number): number[] {
  const s = new Set<number>();
  const mete = (p: number) => { if (p >= 1 && p <= total && s.size < n) s.add(p); };
  mete(1);
  clave.forEach(mete);
  for (let d = 1; s.size < n && d < total; d++) for (const p of clave) { mete(p - d); mete(p + d); }
  for (let p = 2; s.size < n && p <= total; p++) mete(p);
  return [...s].sort((a, b) => a - b);
}

/** Filas que caben en la torre según el alto de la pantalla: el 3D se queda al menos con un tercio. Siempre impar: el último hueco es de los botones. */
export function filasQueCaben(alto: number, tarjetas: number): number {
  const sitio = alto - 162 - 122 * tarjetas - 0.34 * alto;
  return Math.max(7, Math.min(13, 2 * Math.floor(sitio / 20.5) - 1));
}

export type BanderaVuelta = "sc" | "vsc" | "red";
export interface TramoVueltas { desde: number; hasta: number; bandera: BanderaVuelta }

/**
 * Tramos de la carrera (en vueltas del líder, con decimales) corridos con coche de seguridad, virtual o bandera roja.
 * `cruces[k]` es el instante en que el líder acabó la vuelta k (cruces[0], la salida); `ahora`, por dónde va.
 */
export function tramosBandera(log: { flag: string; t0: number; t1?: number }[], cruces: number[], t: number, ahora: number): TramoVueltas[] {
  const vueltaEn = (x: number) => {
    if (x >= t) return ahora;
    let k = 0;
    while (k + 1 < cruces.length && cruces[k + 1] <= x) k++;
    const t0 = cruces[k] ?? 0, t1 = cruces[k + 1] ?? t, v1 = k + 1 < cruces.length ? k + 1 : ahora;
    return t1 > t0 ? k + (v1 - k) * Math.max(0, Math.min(1, (x - t0) / (t1 - t0))) : k;
  };
  const out: TramoVueltas[] = [];
  for (const e of log) {
    if (e.flag !== "sc" && e.flag !== "vsc" && e.flag !== "red") continue;
    const desde = vueltaEn(e.t0), hasta = vueltaEn(e.t1 ?? t);
    if (hasta > desde) out.push({ desde, hasta, bandera: e.flag });
  }
  // la roja, encima de lo demás: es lo que más cuenta
  return out.sort((a, b) => Number(a.bandera === "red") - Number(b.bandera === "red") || a.desde - b.desde);
}
