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
  tiempo: GpWeather;
  /** Desde qué sesión se corre cada fin de semana. */
  inicio: InicioId;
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
  applyDaysWeather(st, c.tiempo);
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
}
