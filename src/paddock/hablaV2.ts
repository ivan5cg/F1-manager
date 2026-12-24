// Cómo se mueven los labios al decir una frase en español. Lógica pura: del texto a una lista de sonidos con su duración y,
// en cada instante, cuánto baja la mandíbula y qué hacen los labios. La malla de la boca está en bocaV2.ts.

/** Pesos de las formas de la boca: mandíbula (A), labios estirados (E), redondos (O), cerrados (M) y labio bajo los dientes (F). */
export interface PesosBoca { A: number; E: number; O: number; M: number; F: number }
export interface Linea {
  /** Lo que dura la frase (s). */
  dur: number;
  /** Boca en el segundo `t` de la frase (cerrada antes y después). */
  en(t: number): PesosBoca;
}

type Sonido = [A: number, E: number, O: number, M: number, F: number, dur: number];
const CERRADA: Sonido = [0, 0, 0, 0, 0, 0];
const SONIDOS: Record<string, Sonido> = {
  a: [0.62, 0.2, 0, 0, 0, 0.105], e: [0.34, 0.5, 0, 0, 0, 0.095], i: [0.16, 0.85, 0, 0, 0, 0.085], o: [0.42, 0, 0.72, 0, 0, 0.1], u: [0.18, 0, 1, 0, 0, 0.09],
  m: [0, 0, 0, 1, 0, 0.08], b: [0, 0, 0, 0.95, 0, 0.065], p: [0, 0, 0, 1, 0, 0.075], f: [0.05, 0.1, 0, 0, 1, 0.09], v: [0, 0, 0, 0.9, 0, 0.065],
  s: [0.09, 0.45, 0, 0, 0, 0.085], z: [0.13, 0.25, 0, 0, 0, 0.08], c: [0.13, 0.25, 0, 0, 0, 0.07], t: [0.12, 0.2, 0, 0, 0, 0.06], d: [0.15, 0.2, 0, 0, 0, 0.055], n: [0.13, 0.2, 0, 0, 0, 0.06],
  l: [0.2, 0.25, 0, 0, 0, 0.06], r: [0.16, 0.15, 0.1, 0, 0, 0.055], g: [0.2, 0.1, 0.1, 0, 0, 0.06], j: [0.24, 0.1, 0.05, 0, 0, 0.075], k: [0.18, 0.15, 0, 0, 0, 0.06], q: [0.16, 0.1, 0.1, 0, 0, 0.055],
  ñ: [0.12, 0.4, 0, 0, 0, 0.075], y: [0.12, 0.4, 0, 0, 0, 0.065], x: [0.12, 0.35, 0, 0, 0, 0.09], w: [0.15, 0, 0.9, 0, 0, 0.07], C: [0.12, 0, 0.55, 0, 0, 0.085],
};
const PAUSAS: Record<string, number> = { " ": 0.02, ",": 0.2, ";": 0.26, ":": 0.26, ".": 0.38, "…": 0.45, "?": 0.38, "!": 0.36, "—": 0.24 };
const TILDES: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ú: "u", ü: "u" };
const CIFRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];

/** Frase dicha: se puede preguntar cómo está la boca en cualquier instante. */
export function pronuncia(texto: string): Linea {
  const t = texto.toLowerCase().replace(/\d/g, (d) => ` ${CIFRAS[+d]} `).replace(/ch/g, "C").replace(/ll/g, "y").replace(/rr/g, "r").replace(/qu/g, "k").replace(/gu(?=[eiéí])/g, "g").replace(/\s+/g, " ").trim();
  const sonidos: Sonido[] = [], fin: number[] = [];
  let dur = 0, silaba = 0;
  const mete = (s: Sonido, d: number) => { dur += d; sonidos.push(s); fin.push(dur); };
  for (const ch of t) {
    const tilde = TILDES[ch], s = SONIDOS[tilde ?? ch];
    if (s) {
      const vocal = "aeiou".includes(tilde ?? ch);
      if (vocal) silaba++;
      // las vocales con tilde, y una de cada dos o tres de las otras, se dicen con más fuerza
      const k = !vocal ? 1 : tilde ? 1.15 : (silaba * 7) % 5 < 2 ? 1 : 0.72;
      mete(vocal ? [s[0] * k, s[1] * k, s[2] * k, 0, 0, 0] : s, s[5] * (tilde ? 1.2 : 1));
    } else if (PAUSAS[ch] !== undefined) mete(CERRADA, PAUSAS[ch]);
  }
  const suelto = (x: number): Sonido => {
    if (x < 0 || x >= dur || !sonidos.length) return CERRADA;
    let a = 0, b = fin.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (fin[m] > x) b = m; else a = m + 1; }
    return sonidos[a];
  };
  return {
    dur,
    en(x) {
      // los labios no saltan de un sonido a otro: media de lo que rodea al instante
      const r = [0, 0, 0, 0, 0], pesos = [0.1, 0.2, 0.4, 0.2, 0.1];
      pesos.forEach((p, i) => { const s = suelto(x + (i - 2) * 0.024); for (let k = 0; k < 5; k++) r[k] += s[k] * p; });
      return { A: r[0], E: r[1], O: r[2], M: r[3], F: r[4] };
    },
  };
}

/** Lo que dicen quienes charlan sin texto propio: solo se les ve mover los labios. */
const CHARLA = [
  "Pues mira, ayer estuvimos hasta tarde con los datos y la verdad es que pinta bien.",
  "No lo sé, depende del viento. Si cambia después de comer, habrá que repetirlo todo.",
  "¿Has visto la última tanda? A mí me sorprendió mucho el ritmo.",
  "Eso mismo dije yo, pero nadie me hizo caso. Ya veremos el domingo.",
  "La parte de delante va mejor, aunque todavía falta un poco en las curvas lentas.",
  "Bueno, primero hay que acabar esto, y luego hablamos con calma de lo demás.",
  "Me lo contaron esta mañana en la entrada. Parece que va en serio.",
  "Buena pregunta. Yo esperaría un par de vueltas más antes de decidir nada.",
];
const lineas = new Map<string, Linea>();
/** Línea ya preparada de una frase (se guardan las últimas). */
export function lineaDe(texto: string): Linea {
  const hit = lineas.get(texto);
  if (hit) return hit;
  if (lineas.size > 60) lineas.clear();
  const l = pronuncia(texto);
  lineas.set(texto, l);
  return l;
}
/** Frase de relleno número `n` de una persona. */
export const lineaDeCharla = (semilla: number, n: number): Linea => lineaDe(CHARLA[(Math.abs(Math.floor(semilla)) * 5 + n * 3) % CHARLA.length]);

/** Balanceo de la cabeza de quien habla: cabeceo y giro (radianes), distintos en cada persona. */
export function cabezaAlHablar(t: number, semilla: number): { cabeceo: number; giro: number; ladeo: number } {
  const s = (semilla % 97) * 0.37;
  return {
    cabeceo: 0.028 * Math.sin(t * 2.3 + s) + 0.016 * Math.sin(t * 5.1 + s * 2),
    giro: 0.05 * Math.sin(t * 0.9 + s * 3) + 0.025 * Math.sin(t * 2.1 + s),
    ladeo: 0.035 * Math.sin(t * 0.7 + s * 1.7),
  };
}
