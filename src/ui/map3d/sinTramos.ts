// Qué se ha cambiado respecto a lo que había al medir `sinTramos`. Ahí mandan las capas del perfil (lo que se ve y se
// toca en el editor); en el resto de la vuelta, las formas medidas.
import type { TrackSinTramos, TrackVisualProfile } from "../trackVisualsSchema";

export interface ZonaEditada { s0: number; s1: number; side: -1 | 0 | 1 }

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Los metros se guardan enteros y trasladar la meta los redondea: hasta aquí es el mismo sitio. */
const HOLGURA = 1.01;

type Pieza = { a: number; largo: number; side: -1 | 0 | 1; v: string };

function piezas(zonas: readonly { s0: number; s1: number; side: -1 | 0 | 1; v: unknown }[], L: number): Pieza[] {
  const ps: Pieza[] = zonas.map((z) => ({ a: mod(z.s0, L), largo: mod(z.s1 - z.s0, L), side: z.side, v: JSON.stringify(z.v) }));
  // al mover la meta, una escapatoria que la cruza queda partida en dos
  for (const p of [...ps]) {
    if (p.a > HOLGURA) continue;
    const q = ps.find((x) => x !== p && x.side === p.side && x.v === p.v && Math.abs(x.a + x.largo - L) <= HOLGURA + 1);
    if (q) { q.largo += p.largo + mod(p.a - q.a - q.largo, L); ps.splice(ps.indexOf(p), 1); }
  }
  return ps;
}

function distintas(antes: Pieza[], ahora: Pieza[], L: number): ZonaEditada[] {
  const cerca = (x: number, y: number) => Math.min(mod(x - y, L), mod(y - x, L)) <= HOLGURA;
  const quedan = [...antes], nuevas = ahora.filter((p) => {
    const i = quedan.findIndex((q) => q.side === p.side && q.v === p.v && cerca(q.a, p.a) && cerca(q.a + q.largo, p.a + p.largo));
    if (i >= 0) quedan.splice(i, 1);
    return i < 0;
  });
  return [...quedan, ...nuevas].map((p) => ({ s0: p.a, s1: mod(p.a + p.largo, L), side: p.side }));
}

/** Las capas del perfil que `sinTramos` sustituye, todas como zonas {s0, s1, side, v}. */
function capas(p: Pick<TrackVisualProfile, "runoffZones" | "wallMargins" | "gravelZones"> | TrackSinTramos["base"]) {
  return {
    escapatorias: (p.runoffZones ?? []).map((z) => ("s0" in z ? { s0: z.s0, s1: z.s1, side: z.side, v: z.w } : { s0: z[0], s1: z[1], side: z[2], v: z[3] })),
    muro: (p.wallMargins ?? []).map((z) => ({ s0: z.s0, s1: z.s1, side: z.side, v: z.margin })),
    grava: (p.gravelZones ?? []).map((z) => {
      const g = "s0" in z ? z : { s0: z[0], s1: z[1] } as { s0: number; s1: number; side?: -1 | 0 | 1; startOffset?: number; color?: number };
      return { s0: g.s0, s1: g.s1, side: g.side ?? 0, v: [g.startOffset ?? 0, g.color ?? null] };
    }),
  };
}

export function cambiosSinTramos(vis: TrackVisualProfile, L: number) {
  const base = vis.sinTramos!.base, a = capas(base), b = capas(vis);
  const dif = (k: keyof typeof a) => distintas(piezas(a[k], L), piezas(b[k], L), L);
  const escapatorias = dif("escapatorias");
  return {
    /** donde la defensa vuelve a salir de `runoffZones` y `wallMargins` */
    defensa: [...escapatorias, ...dif("muro")],
    /** donde se vuelven a pintar `runoffZones` y `gravelZones` */
    suelo: [...escapatorias, ...dif("grava")],
    /** se ha cambiado el tipo o el color de la escapatoria base */
    escapatoriaBase: vis.runoff.mode !== base.runoff.mode || vis.runoff.color !== base.runoff.color,
  };
}

/** Cuánto cuenta una zona en el metro `s` de ese lado: 1 dentro, y baja a 0 en `rampa` metros. */
export function peso(zonas: readonly ZonaEditada[], side: -1 | 1, s: number, L: number, rampa: number): number {
  let k = 0;
  for (const z of zonas) {
    if (z.side !== 0 && z.side !== side) continue;
    const largo = mod(z.s1 - z.s0, L), x = mod(s - z.s0, L);
    const fuera = x <= largo ? 0 : Math.min(x - largo, L - x), t = Math.max(0, 1 - fuera / Math.max(1e-6, rampa));
    k = Math.max(k, t * t * (3 - 2 * t));
  }
  return k;
}
