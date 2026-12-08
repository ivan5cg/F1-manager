// Bloque 9 · Ficha visual de cada jefe de equipo (determinista a partir del nombre, igual que helmetDesign,
// y ajustable a mano en data/jefes-aspecto.json) y resolución del jefe real de cada equipo desde mercado-2026.json.
// Siempre estilizados (estilo muñeco low-poly) y sin parecido físico con personas reales.
import mercadoJson from "../../data/mercado-2026.json";
import aspectosJson from "../../data/jefes-aspecto.json";
import { PLAYER_TEAM_ID, type CustomTeam, type Market } from "../sim/market";
import type { GeneroPersonaje, PeloPersonaje } from "./personajes";

export type ComplexionJefe = "delgada" | "media" | "ancha" | "alta";
export type GafasJefe = "ninguna" | "vista" | "sol";
export type RopaJefe = "chaqueta" | "polo" | "chaleco" | "camisa";

export interface FichaVisualJefe {
  nombre: string;
  complexion: ComplexionJefe;
  pelo: PeloPersonaje;
  peloColor: string;
  barba: boolean;
  gafas: GafasJefe;
  ropa: RopaJefe;
  piel: string;
  genero: GeneroPersonaje;
}

export type AjusteJefeJson = Partial<Omit<FichaVisualJefe, "nombre">>;

export interface JefeResuelto {
  nombre: string;
  equipoId: string;
  esInterino: boolean;
  ficha: FichaVisualJefe;
}

export const COMPLEXIONES: readonly ComplexionJefe[] = ["delgada", "media", "ancha", "alta"] as const;
export const PELOS_JEFE: readonly PeloPersonaje[] = ["corto", "rapado", "largo", "ninguno"] as const;
export const GAFAS_JEFE: readonly GafasJefe[] = ["ninguna", "vista", "sol"] as const;
export const ROPAS_JEFE: readonly RopaJefe[] = ["chaqueta", "polo", "chaleco", "camisa"] as const;

const PIELES_JEFE = ["#f2c9a5", "#e3b28b", "#c99268", "#9c6b49", "#f6d7bd"] as const;
const COLORES_PELO_JEFE = [
  "#1f1916", // negro suave
  "#3d2a1d", // castaño oscuro
  "#6e4c2e", // castaño medio
  "#9a7848", // rubio oscuro
  "#626670", // gris pizarra
  "#a4a9b2", // canoso claro
] as const;

/** Escala (X, Y, Z) estilizada del cuerpo 3D según la complexión del jefe. */
export const ESCALA_COMPLEXION: Record<ComplexionJefe, [number, number, number]> = {
  delgada: [0.92, 0.99, 0.93],
  media: [1.0, 1.0, 1.0],
  ancha: [1.06, 0.99, 1.06],
  alta: [1.02, 1.09, 1.02],
};

const MERCADO_BASE = mercadoJson as unknown as Pick<Market, "jefes">;
const AJUSTES_BASE: Record<string, AjusteJefeJson> =
  ((aspectosJson as { jefes?: Record<string, AjusteJefeJson> }).jefes ?? {});

/** Hash FNV-1a de 32 bits (mismo algoritmo que `helmetDesign` en src/ui/visual.ts). */
export function hashNombre(s: string): number {
  const norm = s.trim().toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h = Math.imul(h ^ norm.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Calcula la ficha visual determinista pura a partir del nombre (sin aplicar el JSON manual). */
export function fichaVisualCalculada(nombre: string): FichaVisualJefe {
  const limpio = nombre.trim() || "Jefe de equipo";
  const h1 = hashNombre(limpio);
  const h2 = hashNombre(`ficha:${limpio}`);

  const complexion = COMPLEXIONES[h1 % COMPLEXIONES.length];
  const pelo = PELOS_JEFE[(h1 >>> 3) % PELOS_JEFE.length];
  const peloColor = COLORES_PELO_JEFE[(h1 >>> 6) % COLORES_PELO_JEFE.length];
  const gafas = GAFAS_JEFE[(h1 >>> 10) % GAFAS_JEFE.length];
  const ropa = ROPAS_JEFE[(h1 >>> 13) % ROPAS_JEFE.length];
  const piel = PIELES_JEFE[h2 % PIELES_JEFE.length];
  const barba = ((h2 >>> 4) % 3) === 0;
  const genero: GeneroPersonaje = "hombre";

  return {
    nombre: limpio,
    complexion,
    pelo,
    peloColor,
    barba,
    gafas,
    ropa,
    piel,
    genero,
  };
}

/**
 * Devuelve la ficha visual de un jefe de equipo:
 * 1) calcula una ficha determinista a partir de su nombre;
 * 2) aplica encima los ajustes manuales de `data/jefes-aspecto.json` (o `ajustes` si se pasan),
 *    que siempre mandan sobre lo calculado.
 */
export function fichaVisualJefe(
  nombre: string,
  ajustes: Record<string, AjusteJefeJson> = AJUSTES_BASE,
): FichaVisualJefe {
  const calc = fichaVisualCalculada(nombre);
  const exacto = ajustes[calc.nombre];
  if (!exacto) return calc;

  const out: FichaVisualJefe = { ...calc };
  if (exacto.complexion && COMPLEXIONES.includes(exacto.complexion)) out.complexion = exacto.complexion;
  if (exacto.pelo && PELOS_JEFE.includes(exacto.pelo)) out.pelo = exacto.pelo;
  if (typeof exacto.peloColor === "string" && /^#[0-9a-f]{6}$/i.test(exacto.peloColor)) out.peloColor = exacto.peloColor;
  if (typeof exacto.barba === "boolean") out.barba = exacto.barba;
  if (exacto.gafas && GAFAS_JEFE.includes(exacto.gafas)) out.gafas = exacto.gafas;
  if (exacto.ropa && ROPAS_JEFE.includes(exacto.ropa)) out.ropa = exacto.ropa;
  if (typeof exacto.piel === "string" && /^#[0-9a-f]{6}$/i.test(exacto.piel)) out.piel = exacto.piel;
  if (exacto.genero === "hombre" || exacto.genero === "mujer") out.genero = exacto.genero;
  return out;
}

/**
 * Resuelve quién es el jefe real de un equipo (leyendo de mercado-2026.json sin modificar market.ts).
 * - En «crear equipo» (`equipoId === "propio"`), devuelve el jefe fichado en `equipoPropio.jefe`.
 * - Si el jugador fichó al jefe de un equipo real, ese equipo pasa a llevar un jefe interino
 *   (igual que hace `buildGrid` en `src/sim/market.ts`), con nombre determinista propio para el equipo.
 */
export function jefeDeEquipo(
  equipoId: string,
  opts: {
    equipoPropio?: Pick<CustomTeam, "jefe"> | null;
    jefeOverride?: string | null;
    mercado?: Pick<Market, "jefes">;
    ajustes?: Record<string, AjusteJefeJson>;
  } = {},
): JefeResuelto {
  const mercado = opts.mercado ?? MERCADO_BASE;
  const ajustes = opts.ajustes ?? AJUSTES_BASE;

  if (opts.jefeOverride && opts.jefeOverride.trim()) {
    const nombre = opts.jefeOverride.trim();
    return {
      nombre,
      equipoId,
      esInterino: /interin/i.test(nombre),
      ficha: fichaVisualJefe(nombre, ajustes),
    };
  }

  if (equipoId === PLAYER_TEAM_ID) {
    const fichado = opts.equipoPropio?.jefe?.trim();
    if (fichado) {
      return {
        nombre: fichado,
        equipoId,
        esInterino: false,
        ficha: fichaVisualJefe(fichado, ajustes),
      };
    }
    const nombre = "Jefe interino";
    return { nombre, equipoId, esInterino: true, ficha: fichaVisualJefe(nombre, ajustes) };
  }

  const real = mercado.jefes.find((j) => j.equipo === equipoId);
  const fichadoPorJugador = opts.equipoPropio?.jefe?.trim();

  if (real) {
    if (fichadoPorJugador && real.nombre === fichadoPorJugador) {
      const interino = `Interino (${equipoId})`;
      return {
        nombre: interino,
        equipoId,
        esInterino: true,
        ficha: fichaVisualJefe(interino, ajustes),
      };
    }
    return {
      nombre: real.nombre,
      equipoId,
      esInterino: false,
      ficha: fichaVisualJefe(real.nombre, ajustes),
    };
  }

  const interino = `Interino (${equipoId})`;
  return {
    nombre: interino,
    equipoId,
    esInterino: true,
    ficha: fichaVisualJefe(interino, ajustes),
  };
}

/** Resuelve el jefe actual que encarna el avatar del jugador en la temporada `s`. */
export function jefeDelJugador(
  s: { playerTeam: string; equipo?: Pick<CustomTeam, "jefe"> | null } | null | undefined,
  opts: {
    jefeOverride?: string | null;
    mercado?: Pick<Market, "jefes">;
    ajustes?: Record<string, AjusteJefeJson>;
  } = {},
): JefeResuelto {
  const eqId = s?.playerTeam ?? "mercedes";
  return jefeDeEquipo(eqId, {
    equipoPropio: s?.equipo ?? null,
    jefeOverride: opts.jefeOverride,
    mercado: opts.mercado,
    ajustes: opts.ajustes,
  });
}

/** Devuelve el mapa equipoId → JefeResuelto para toda la parrilla (tu equipo y todos los rivales). */
export function jefesDeParrilla(
  equipos: readonly { id: string }[],
  opts: {
    equipoPropio?: Pick<CustomTeam, "jefe"> | null;
    jefesPorEquipo?: Record<string, string>;
    mercado?: Pick<Market, "jefes">;
    ajustes?: Record<string, AjusteJefeJson>;
  } = {},
): Map<string, JefeResuelto> {
  const out = new Map<string, JefeResuelto>();
  for (const eq of equipos) {
    out.set(
      eq.id,
      jefeDeEquipo(eq.id, {
        equipoPropio: opts.equipoPropio,
        jefeOverride: opts.jefesPorEquipo?.[eq.id] ?? null,
        mercado: opts.mercado,
        ajustes: opts.ajustes,
      }),
    );
  }
  return out;
}

/** Lista completa de jefes conocidos en mercado-2026.json (titulares y libres). */
export function catalogoJefes(mercado: Pick<Market, "jefes"> = MERCADO_BASE): string[] {
  return mercado.jefes.map((j) => j.nombre);
}
