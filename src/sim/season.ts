// Minitemporada: calendario, puntos y clasificaciones de pilotos y constructores.
import type { TeamDef, ResultRow, DriverDef, LongRun, Librea } from "./session";
import type { SeasonRecord } from "./career";
import type { WeekendState } from "./weekend";
import type { Compound } from "./tyres";
import type { CustomTeam, CarryCoche } from "./market";
import type { PuState } from "./powerunit";
import type { DevState } from "./development";
import type { PaddockState } from "./encuentros";

export const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

/** Lo que hace falta para volver a dibujar el resumen de una carrera ya corrida (se guarda con la temporada). */
export interface RaceSummary {
  laps: number; // vueltas previstas
  lapOrder: number[][]; // orden (ids) al cerrar cada vuelta; [0] = parrilla
  order: number[]; // ids en orden de llegada
  stints: Record<number, { c: Compound; from: number }[]>;
  ends: Record<number, number>; // vuelta en la que acabó cada coche
  mine: number[]; // ids de los pilotos del jugador
  key: { lap: number; text: string }[]; // momentos clave
  fl?: { id: number; t: number; lap: number }; // vuelta rápida
  photos?: { src: string; text: string; lap: number }[];
  /** Número de fotos guardadas aparte en IndexedDB (para no serializar JPEGs base64 con cada clic). */
  photoCount?: number; // fotos del 3D (máx. 10), si se vio en 3D y hay sitio
  /** Titulares del paddock de ese fin de semana (plantón del jueves, encuentros), para la portada del lunes. */
  paddock?: string[];
}

export interface RoundResult {
  round: number;
  circuitId: string;
  q?: ResultRow[];
  sprint?: ResultRow[];
  race?: ResultRow[];
  raceTable?: number[]; // carrera acortada: tabla de puntos reducida
  sprintTable?: number[];
  summary?: RaceSummary;
  sprintSummary?: RaceSummary;
  /** Campeonato a medida: quién llevaba cada asiento (abreviaturas) y para qué equipo jugabas, si han cambiado luego. */
  asientos?: string[];
  miEquipo?: string;
  /** Cartas: por cuánto se multiplican los puntos de la carrera de cada asiento, y puntos sueltos. */
  multi?: Record<number, number>;
  bonus?: Record<number, number>;
  /** Modo traidor: órdenes desobedecidas y frenadas pasadas de largo de tus pilotos. */
  sospechas?: Record<number, { no: number; fallos: number }>;
}

export interface SeasonState {
  v: number;
  playerTeam: string;
  seed: number;
  round: number; // índice de la ronda en curso
  calendar?: string[]; // ids de los circuitos, en orden (las temporadas antiguas no lo tienen: 5 carreras)
  /** Formato de los fines de semana que no corren con el de su circuito (calendario completo: Silverstone sprint, Interlagos normal). */
  formatos?: Record<string, "normal" | "sprint">;
  /** Fecha (domingo de carrera) de los circuitos que no corren en la suya de 2026 (calendario oficial de 2027). */
  fechas?: Record<string, string>;
  weekend: WeekendState | null;
  rounds: RoundResult[];
  /** Modo «crear equipo»: lo que fichó el jugador (su equipo es el último de la parrilla). */
  equipo?: CustomTeam;
  /** Modo «crear equipo»: unidades de potencia de cada piloto tras la última carrera. */
  pu?: Record<number, PuState>;
  /** Desarrollo del coche por piezas (las temporadas de antes no lo tienen: su coche mejora solo, como entonces). */
  dev?: DevState;
  // ---- varias temporadas (career.ts): las de la primera temporada no tienen nada de esto (es 2026)
  /** Año de la temporada (sin él, 2026). */
  year?: number;
  /** Moral de tus pilotos (por nombre, 0 a 100) y rivalidades entre pilotos (ver morale.ts). */
  moral?: Record<string, number>;
  rivals?: { a: string; b: string; k: number }[];
  /** Hitos de tu equipo en la partida (todas las temporadas) y el mejor tiempo de cada circuito (ver hitos.ts). */
  hitos?: { year: number; round: number; circuitId: string; gp: string; icon: string; text: string }[];
  records?: Record<string, { t: number; nombre: string; year: number }>;
  /** Sanciones sin cumplir de la última carrera (el sancionado abandonó): puestos en la parrilla de la siguiente. */
  gridPens?: { nombre: string; places: number; why: string }[];
  /** «Crear equipo»: semilla de los valores reales (ocultos) de pilotos, jefes, técnicos y motores: la de la primera
   *  temporada, para que no cambien de un año a otro (sin ella, la de la temporada). */
  trueSeed?: number;
  /** Equipos de la temporada (coches y pilotos) si ya no son los de 2026: con equipo real, los 11; en «crear
   *  equipo», los de la IA. */
  grid?: TeamDef[];
  /** «Crear equipo»: tus pilotos tal como son esta temporada (con su edad) y lo que conserva tu coche del año pasado. */
  misPilotos?: DriverDef[];
  carry?: number;
  /** El resto de lo que conserva tu coche (motor, fiabilidad, batería, estela, curvas): ver CarryCoche en market.ts. */
  carryCoche?: CarryCoche;
  /** Pilotos sin equipo (libres, reservas y novatos) y hasta qué año tiene contrato cada piloto. */
  pool?: DriverDef[];
  contracts?: Record<string, number>;
  /** Salario de cada piloto con contrato (M por temporada; en «crear equipo», los tuyos cuentan en el techo de gasto). */
  salaries?: Record<string, number>;
  /** Temporadas anteriores, lo que ha pasado en el mercado antes de esta y lo que cambia el presupuesto. */
  history?: SeasonRecord[];
  news?: string[];
  devBonus?: number;
  /** Cambios de piloto a mitad de temporada (lesiones, destituciones, tus fichajes), en orden. */
  swaps?: SeatSwap[];
  /** Reparto ATR de túnel de viento y CFD con el que empieza la temporada: ids de equipo en el orden de la
   *  clasificación de constructores del año anterior (en la primera, sin él: por nivel del coche). */
  atrOrder?: string[];
  /** Modo gran premio: un solo fin de semana (calendario de un circuito), con el tiempo que se eligió. */
  gp?: { tiempo: GpWeather };
  /** Campeonato a medida: sus reglas (ver copa.ts). Lleva también `gp`, que apaga desarrollo, dinero y fichajes. */
  copa?: import("./copa").ReglasCopa;
  /** Lo que ha ido pasando en los modos especiales del campeonato a medida (ver copaEspecial.ts). */
  copaEstado?: import("./copaEspecial").CopaEstado;
  /** Test de pretemporada de 8 horas en Barcelona (marzo), antes de la Ronda 1 de cada temporada. */
  /** Librea retocada en la presentación del coche (equipos reales; en «crear equipo» va en equipo.librea). Solo se
   *  usa para dibujar el coche: no cambia nada de la simulación. */
  libreaPropia?: Librea;
  preseason?: {
    done: boolean;
    skipped?: boolean;
    results?: ResultRow[];
    longRuns?: LongRun[];
    myLaps?: number;
    /** Reducción de tasa de averías por rodaje en test (hasta 0,05 = −5 % al completar ≥ 160 vueltas). */
    fiabBonus?: number;
  };
  /** Estado del paddock 3D: encuentros resueltos en el fin de semana, reputación, rumores y pistas de garajes rivales. */
  paddock?: PaddockState;
  /** Crónica de la temporada (PLAN-PADDOCK-GP.md, fase 2): hilos y lo destacado de cada gran premio (ver cronica.ts). */
  cronica?: import("./cronica").CronicaState;
  /** Lo que queda por hacer después de la última carrera: la zona mixta y el debrief (PLAN-PADDOCK-GP.md, fase 5). */
  trasCarrera?: import("./despuesCarrera").TrasCarrera;
  /** Sesiones obligatorias de novatos completadas por cada coche del jugador en la temporada (Art. B1.7.3). */
  rookieDone?: [number, number];
}

/** Tiempo de un gran premio suelto: el del clima del circuito, o forzado. */
export type GpWeather = "clima" | "seco" | "variable" | "lluvia";

/** Un cambio de piloto a mitad de temporada: desde la ronda `round` (índice, 0 la primera), en el asiento `seat` (el id
 *  del coche), corre `in` en lugar de `out`. */
export interface SeatSwap { round: number; seat: number; in: DriverDef; out: DriverDef; why: string }

/** Id de la persona que llevaba un asiento en una ronda: el del asiento si es quien lo lleva ahora; si no, 1000 + el
 *  índice del cambio en el que salió (así el mundial cuenta por piloto aunque haya cambios). */
export function personId(s: SeasonState, round: number, seat: number): number {
  // campeonato a medida: los pilotos se cambian entre ellos, así que cada uno es el asiento que ocupa ahora
  const de = s.copa ? s.rounds[round]?.asientos?.[seat] : undefined;
  if (de) {
    let id = 0;
    for (const t of s.grid ?? []) for (const d of t.pilotos) { if (d.abrev === de) return id; id++; }
    return seat;
  }
  const sw = (s.swaps ?? []).filter((x) => x.seat === seat);
  if (!sw.length) return seat;
  let holder = sw[0].out;
  for (const x of sw) if (x.round <= round) holder = x.in;
  if (holder.abrev === sw[sw.length - 1].in.abrev) return seat;
  return 1000 + (s.swaps ?? []).findIndex((x) => x.seat === seat && x.out.abrev === holder.abrev);
}

/** Las rondas archivadas antes del criterio del 90 % conservan los puntos originales. */
export function isClassified(row: ResultRow | undefined): boolean {
  return row?.classified ?? (row?.status === "fin");
}

export function pointsFor(rows: ResultRow[] | undefined, table: number[]): Map<number, number> {
  const m = new Map<number, number>();
  if (!rows) return m;
  rows.forEach((r, i) => { if (isClassified(r) && i < table.length) m.set(r.id, table[i]); });
  return m;
}

export interface Standing { id: number; points: number; wins: number; best: number }

/** Campeonato a medida: puntos sueltos de una ronda (pole y vuelta rápida de la carrera), por asiento. */
export function puntosExtra(s: Pick<SeasonState, "copa">, r: RoundResult): { id: number; por: "pole" | "vuelta rápida" }[] {
  const out: { id: number; por: "pole" | "vuelta rápida" }[] = [];
  if (s.copa?.pole && r.q?.length) out.push({ id: r.q[0].id, por: "pole" });
  if (s.copa?.vueltaRapida) {
    let vr: ResultRow | undefined;
    for (const row of r.race ?? []) if (isClassified(row) && row.best > 0 && Number.isFinite(row.best) && (!vr || row.best < vr.best)) vr = row;
    if (vr) out.push({ id: vr.id, por: "vuelta rápida" });
  }
  return out;
}

export function driverStandings(s: SeasonState, nDrivers: number): Standing[] {
  const by = new Map<number, Standing>();
  for (let id = 0; id < nDrivers; id++) by.set(id, { id, points: 0, wins: 0, best: 99 });
  const at = (round: number, seat: number) => { const k = personId(s, round, seat); let x = by.get(k); if (!x) by.set(k, (x = { id: k, points: 0, wins: 0, best: 99 })); return x; };
  const descarta = !!s.copa?.descarte && s.rounds.length >= 3;
  const peor = new Map<number, number>();
  s.rounds.forEach((r, ri) => {
    const antes = descarta ? new Map([...by].map(([k, x]) => [k, x.points])) : undefined;
    for (const [id, p] of pointsFor(r.race, r.raceTable ?? RACE_POINTS)) at(ri, id).points += p * (r.multi?.[id] ?? 1);
    for (const [id, p] of Object.entries(r.bonus ?? {})) at(ri, Number(id)).points += p;
    for (const [id, p] of pointsFor(r.sprint, r.sprintTable ?? SPRINT_POINTS)) at(ri, id).points += p;
    for (const x of puntosExtra(s, r)) at(ri, x.id).points++;
    if (antes) for (const [k, x] of by) peor.set(k, Math.min(peor.get(k) ?? Infinity, x.points - (antes.get(k) ?? 0)));
    r.race?.forEach((row, i) => {
      const x = at(ri, row.id);
      if (i === 0 && isClassified(row)) x.wins++;
      if (isClassified(row)) x.best = Math.min(x.best, i + 1);
    });
  });
  for (const [k, p] of peor) by.get(k)!.points -= p;
  // los eliminados, detrás de los que siguen: el último en caer, el primero de ellos
  const caidos = s.copaEstado?.eliminados;
  const abrevs = caidos?.length ? (s.grid ?? []).flatMap((t) => t.pilotos.map((d) => d.abrev)) : [];
  const vida = (id: number) => { const i = caidos?.length ? caidos.indexOf(abrevs[id]) : -1; return i < 0 ? Infinity : i; };
  return [...by.values()].sort((a, b) => (vida(a.id) === vida(b.id) ? 0 : vida(b.id) - vida(a.id)) || b.points - a.points || b.wins - a.wins || a.best - b.best);
}

/** Puntos de cada asiento (para constructores: el coche suma aunque cambie el piloto). */
function seatPoints(s: SeasonState): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of s.rounds) {
    for (const [id, p] of pointsFor(r.race, r.raceTable ?? RACE_POINTS)) m.set(id, (m.get(id) ?? 0) + p * (r.multi?.[id] ?? 1));
    for (const [id, p] of Object.entries(r.bonus ?? {})) m.set(Number(id), (m.get(Number(id)) ?? 0) + p);
    for (const [id, p] of pointsFor(r.sprint, r.sprintTable ?? SPRINT_POINTS)) m.set(id, (m.get(id) ?? 0) + p);
    for (const x of puntosExtra(s, r)) m.set(x.id, (m.get(x.id) ?? 0) + 1);
  }
  return m;
}

export function teamStandings(s: SeasonState, teams: TeamDef[]): { team: TeamDef; points: number }[] {
  const byId = seatPoints(s);
  let id = 0;
  return teams.map((t) => {
    let p = 0;
    for (const _ of t.pilotos) p += byId.get(id++) ?? 0;
    return { team: t, points: p };
  }).sort((a, b) => b.points - a.points);
}
