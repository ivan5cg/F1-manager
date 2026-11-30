// La gala de fin de temporada en 3D (bloque 8 de PLAN-PADDOCK-3D.md): reparto de mesas por equipo, orden de la
// ceremonia y quién se sienta en cada silla. Funciones puras, sin Three.js, para poder probarlas.

export interface EquipoGala {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
}

/** Un premio tal como sale de galaOf() (src/sim/hitos.ts), con el equipo del premiado si se sabe. */
export interface PremioGala {
  icon: string;
  title: string;
  who: string;
  detail: string;
  equipoId?: string;
}

export interface PasoGala {
  icono: string;
  titulo: string;
  quien: string;
  detalle: string;
  equipoId?: string;
  /** El premio es para alguien de tu equipo. */
  esTuyo: boolean;
  /** Lo que dice el presentador al darlo. */
  frase: string;
}

/** Mesas de la escena escenas/gala: 2 filas de 5 (la 0 es la más cercana al escenario) con 6 sillas cada una. */
export const MESAS_GALA = 10;
export const SILLAS_POR_MESA = 6;

/**
 * Orden de las mesas de más a menos importante: el centro de la primera fila, luego hacia fuera, y después la segunda
 * fila. Índice de mesa = fila * 5 + columna (el mismo orden que las anclas SITIO_sentado de la escena).
 */
export const ORDEN_MESAS: readonly number[] = [2, 1, 3, 0, 4, 7, 6, 8, 5, 9];

/**
 * Qué equipo se sienta en cada mesa: por la clasificación de constructores (el campeón en el centro de la primera
 * fila). Tu equipo siempre tiene mesa: si no cabe (hay más equipos que mesas), ocupa la última.
 * Devuelve un array de MESAS_GALA posiciones con el equipo de cada mesa (o null si sobran mesas).
 */
export function mesasGala(ordenEquipos: readonly EquipoGala[], equipoJugador: string): (EquipoGala | null)[] {
  const lista = ordenEquipos.slice(0, MESAS_GALA);
  if (!lista.some((e) => e.id === equipoJugador)) {
    const mio = ordenEquipos.find((e) => e.id === equipoJugador);
    if (mio && lista.length) lista[lista.length - 1] = mio;
  }
  const mesas: (EquipoGala | null)[] = new Array(MESAS_GALA).fill(null);
  lista.forEach((e, i) => { mesas[ORDEN_MESAS[i]] = e; });
  return mesas;
}

/** Nombre del ancla de la silla `silla` (0-5) de la mesa `mesa` (0-9): SITIO_sentado_1 … SITIO_sentado_60. */
export function sillaGala(mesa: number, silla: number): string {
  return `SITIO_sentado_${mesa * SILLAS_POR_MESA + silla + 1}`;
}

/**
 * En qué orden se ocupan las sillas cuando no cabe todo el mundo (según la calidad): primero una por mesa, para que
 * todas tengan gente, y luego se van llenando por el lado que mira al escenario. La silla 0 de cada mesa es la del
 * protagonista de su equipo (el que sube si gana un premio).
 */
export function ordenSillasGala(): string[] {
  const out: string[] = [];
  for (const silla of [0, 3, 1, 5, 2, 4]) for (const mesa of ORDEN_MESAS) out.push(sillaGala(mesa, silla));
  return out;
}

const FRASES = [
  "Y el premio es para…",
  "Con todos ustedes…",
  "Un aplauso para…",
  "Esta temporada ha sido suya:",
  "El jurado lo tenía claro:",
];

/**
 * Los pasos de la ceremonia: el campeón de constructores abre y el piloto del año cierra, como en una gala de verdad;
 * en medio, el resto de premios en el orden de galaOf().
 */
export function pasosGala(
  premios: readonly PremioGala[],
  equipoJugador: string,
  constructores?: { equipo: EquipoGala; puntos: number },
): PasoGala[] {
  const out: PasoGala[] = [];
  const mk = (p: PremioGala): PasoGala => ({
    icono: p.icon,
    titulo: p.title,
    quien: p.who,
    detalle: p.detail,
    equipoId: p.equipoId,
    esTuyo: !!p.equipoId && p.equipoId === equipoJugador,
    frase: "",
  });
  if (constructores) {
    out.push({
      icono: "🏆",
      titulo: "Campeón de constructores",
      quien: constructores.equipo.nombre,
      detalle: `${constructores.puntos} puntos`,
      equipoId: constructores.equipo.id,
      esTuyo: constructores.equipo.id === equipoJugador,
      frase: "",
    });
  }
  const [primero, ...resto] = premios;
  for (const p of resto) out.push(mk(p));
  if (primero) out.push(mk(primero));
  out.forEach((p, i) => {
    p.frase = i === out.length - 1 && primero ? "Y para terminar, el gran premio de la noche…" : FRASES[i % FRASES.length];
  });
  return out;
}
