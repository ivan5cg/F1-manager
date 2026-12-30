// Campeonato a medida: las reglas que elige el jugador (puntos, coches, parrilla, sesiones y tiempo) y lo que cambian
// en cada fin de semana. La partida es una temporada con `copa` (y con `gp`, que apaga desarrollo, dinero y fichajes).
import { Rng } from "./rng";
import { carLevel } from "./development";
import { applyDaysWeather } from "./climaElegido";
import { RACE_POINTS, SPRINT_POINTS, driverStandings, type GpWeather, type SeasonState } from "./season";
import type { SessionKind, TeamDef } from "./sessionMeta";
import type { WeekendState } from "./weekendInfo";

export type PuntosId = "actual" | "p2003" | "p1991" | "todos" | "victorias";
export type ParrillaId = "clasificacion" | "invertida" | "sorteo";
export type InicioId = "libres" | "Q" | "RACE";
export type CaosId = "poco" | "normal" | "mucho";
/** «sorpresa»: cada carrera tiene un tipo de tiempo al azar, y no se sabe hasta llegar. */
export type TiempoCopa = GpWeather | "sorpresa";

export interface ReglasCopa {
  nombre: string;
  puntos: PuntosId;
  /** Un punto por la pole y por la vuelta rápida de la carrera. */
  pole?: boolean;
  vueltaRapida?: boolean;
  /** La última carrera reparte el doble (no su sprint). */
  finalDoble?: boolean;
  /** Pilotos: no cuenta el peor fin de semana de cada uno, desde la tercera carrera. */
  descarte?: boolean;
  /** «reales»: rendimiento de fin de 2026. «iguales»: todos con el mejor coche. */
  coches: "reales" | "iguales";
  parrilla: ParrillaId;
  tiempo: TiempoCopa;
  /** Desde qué sesión se corre cada fin de semana. */
  inicio: InicioId;
  /** Parte de la distancia de carreras y sprints (sin ella, entera). Al 25 % no hay que usar dos compuestos. */
  duracion?: 100 | 50 | 25;
  /** Lastre de éxito: los siete primeros de la general corren el siguiente fin de semana con más peso. */
  lastre?: boolean;
  /** Averías, errores y accidentes (sin él, lo normal). */
  caos?: CaosId;
  // ---- modos especiales (ver copaEspecial.ts)
  /** Eliminación: cuántos pilotos corren la última carrera. */
  eliminacion?: 4 | 5 | 6;
  /** Rey de la pista: empiezas con el mejor coche y, cada vez que ganas, bajas al siguiente peor. */
  rey?: boolean;
  /** Si ganas, robas un piloto; si quedas último, te lo roban a ti. */
  robo?: boolean;
  /** Uno de tus pilotos ha firmado con un rival. */
  traidor?: boolean;
  /** Cada equipo, con su mejor piloto de hoy y una leyenda. */
  leyendas?: boolean;
  /** Antes de cada carrera, una carta a elegir de tres (ver cartas.ts). */
  cartas?: boolean;
  /** Las carreras se llevan sin tiempos ni previsión, solo con lo que cuentan tus pilotos. */
  ciegas?: boolean;
}

/** Quita lo que no puede ir junto o no cabe en `n` carreras. Devuelve unas reglas nuevas. */
export function normalizaReglas(r: ReglasCopa, n: number): ReglasCopa {
  const c = { ...r };
  if (!hayClasificacion(c)) delete c.pole;
  if (n < 3 || c.eliminacion) delete c.descarte;
  if (n < 2) { delete c.lastre; delete c.eliminacion; delete c.rey; delete c.robo; }
  // el rey cambia de equipo: hacen falta coches distintos, y sus pilotos no son suyos mucho tiempo
  if (c.rey) { c.coches = "reales"; delete c.robo; delete c.traidor; }
  if (n < 3) delete c.traidor;
  return c;
}

export const PUNTOS: Record<PuntosId, { nombre: string; que: string; carrera: number[]; sprint: number[] }> = {
  actual: { nombre: "Actual", que: "25-18-15-12-10-8-6-4-2-1", carrera: RACE_POINTS, sprint: SPRINT_POINTS },
  p2003: { nombre: "2003-2009", que: "10-8-6-5-4-3-2-1", carrera: [10, 8, 6, 5, 4, 3, 2, 1], sprint: [4, 3, 2, 1] },
  p1991: { nombre: "Años 90", que: "10-6-4-3-2-1", carrera: [10, 6, 4, 3, 2, 1], sprint: [3, 2, 1] },
  todos: {
    nombre: "Para todos", que: "30-25-22-20 y de uno en uno hasta el 22.º, que suma 1",
    carrera: [30, 25, 22, 20, ...Array.from({ length: 18 }, (_, i) => 18 - i)], sprint: Array.from({ length: 11 }, (_, i) => 11 - i),
  },
  victorias: { nombre: "Solo ganar", que: "1 punto por victoria y nada más; la sprint no puntúa", carrera: [1], sprint: [] },
};

/** Lo que copia un coche de otro: el coche, no el equipo (paradas, estrategia y meteorólogo siguen siendo de cada uno). */
const DEL_COCHE = ["agarre", "potencia", "potenciaErs", "resistencia", "desgaste", "curvas", "energia", "aireSucio", "ritmoCarrera", "consumo", "fiabilidad"] as const;

export const mejorCoche = (teams: TeamDef[]): TeamDef => teams.reduce((a, b) => (carLevel(b) > carLevel(a) ? b : a));

/** Los campos del coche de un equipo. */
export const cocheDe = (t: TeamDef): Partial<TeamDef> => Object.fromEntries(DEL_COCHE.map((k) => [k, t[k]]));

/** La parrilla con todos los equipos en el mejor coche. */
export function igualarCoches(teams: TeamDef[]): TeamDef[] {
  const m = mejorCoche(teams);
  return teams.map((t) => {
    const x: Record<string, unknown> = { ...t };
    for (const k of DEL_COCHE) { if (m[k] === undefined) delete x[k]; else x[k] = m[k]; }
    return x as unknown as TeamDef;
  });
}

/** Tablas de puntos de la carrera y la sprint en una ronda. */
export function puntosDeRonda(c: ReglasCopa, ultima: boolean): { RACE: number[]; SPRINT: number[] } {
  const p = PUNTOS[c.puntos];
  return { RACE: c.finalDoble && ultima ? p.carrera.map((x) => x * 2) : [...p.carrera], SPRINT: [...p.sprint] };
}

/** Kilos del lastre de éxito por puesto en la general. */
export const LASTRE = [10, 8, 6, 4, 3, 2, 1];
/** El lastre de cada coche en el próximo fin de semana (nada antes de la primera carrera ni con cero puntos). */
export function lastreDe(s: SeasonState, nDrivers: number): Record<number, number> {
  if (!s.copa?.lastre || !s.rounds.length) return {};
  return Object.fromEntries(driverStandings(s, nDrivers).slice(0, LASTRE.length).flatMap((x, i) => (x.points > 0 ? [[x.id, LASTRE[i]]] : [])));
}

/** Cuánto se multiplican las averías y los errores de los pilotos. */
export const CAOS: Record<CaosId, { averias: number; errores: number } | undefined> = {
  poco: { averias: 0.25, errores: 0.4 }, normal: undefined, mucho: { averias: 3, errores: 4 },
};

/** Los mismos equipos con otros pilotos: `orden` son las abreviaturas asiento a asiento. Si no cuadra, se quedan los suyos. */
export function mezclarPilotos(teams: TeamDef[], orden?: string[]): TeamDef[] {
  const todos = new Map(teams.flatMap((t) => t.pilotos).map((d) => [d.abrev, d]));
  if (!orden || orden.length !== todos.size || new Set(orden).size !== todos.size || orden.some((a) => !todos.has(a))) return teams;
  let i = 0;
  return teams.map((t) => ({ ...t, pilotos: t.pilotos.map(() => todos.get(orden[i++])!) }));
}

/** ¿Se corre la clasificación de la carrera? (si no, no hay pole que premiar) */
export const hayClasificacion = (c: Pick<ReglasCopa, "parrilla" | "inicio">) => c.parrilla === "clasificacion" && c.inicio !== "RACE";

function sesionesFuera(c: ReglasCopa): SessionKind[] {
  const out: SessionKind[] = [];
  if (c.inicio !== "libres") out.push("FP1", "FP2", "FP3");
  if (c.inicio === "RACE") out.push("SQ");
  if (!hayClasificacion(c)) out.push("Q");
  return out;
}

/** Parrilla sin clasificación: por sorteo, al revés que el campeonato o, sin nada de eso, por nivel de coche y piloto. */
function parrillaFijada(s: SeasonState, teams: TeamDef[], rng: Rng): number[] {
  const c = s.copa!;
  const nivel = teams.flatMap((t) => t.pilotos.map((d) => ({ t, d })))
    .map(({ t, d }, id) => ({ id, x: t.agarre * 1.1 + t.potencia * 0.25 + (d.ritmo - 80) * 0.12 + rng.gauss(0, 0.3) }))
    .sort((a, b) => b.x - a.x).map((x) => x.id);
  if (c.parrilla === "sorteo") {
    const ids = nivel.slice().sort((a, b) => a - b);
    for (let i = ids.length - 1; i > 0; i--) { const j = rng.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids;
  }
  if (c.parrilla === "invertida") return s.rounds.length ? driverStandings(s, nivel.length).map((x) => x.id).reverse() : nivel.reverse();
  return nivel;
}

/** Aplica las reglas del campeonato a un fin de semana recién creado. */
export function prepararFindeCopa(s: SeasonState, st: WeekendState, teams: TeamDef[], total: number): void {
  const c = s.copa!;
  applyDaysWeather(st, c.tiempo === "sorpresa" ? new Rng(st.seed ^ 0x71e3).pick<GpWeather>(["seco", "variable", "lluvia"]) : c.tiempo);
  if (c.duracion && c.duracion < 100) st.distancia = c.duracion / 100;
  if (c.lastre) st.lastre = lastreDe(s, teams.reduce((a, t) => a + t.pilotos.length, 0));
  if (c.caos && CAOS[c.caos]) st.caos = CAOS[c.caos];
  st.puntos = puntosDeRonda(c, s.round === total - 1);
  const fuera = sesionesFuera(c);
  if (!fuera.length) return;
  st.omitidas = fuera;
  const rng = new Rng(st.seed ^ 0x2c09a);
  if (fuera.includes("Q")) {
    st.parrillas = { RACE: parrillaFijada(s, teams, rng) };
    // el juego que se guarda para la Q3 queda libre para la carrera
    for (const sets of Object.values(st.sets)) for (const x of sets) if (x.reservedQ3) x.reservedQ3 = false;
  }
  if (st.sprint && fuera.includes("SQ")) st.parrillas = { ...st.parrillas, SPRINT: parrillaFijada(s, teams, rng) };
}

export interface FichaPalmares {
  fecha: string;
  nombre: string;
  equipo: string;
  color: string;
  carreras: number;
  campeon: string;
  constructores: string;
  /** El mejor de tus pilotos y tu equipo, en la general. */
  piloto: { nombre: string; pos: number };
  pos: number;
  coches: ReglasCopa["coches"];
  puntos: PuntosId;
  /** Rey de la pista: con cuántos equipos has ganado. */
  rey?: number;
}
