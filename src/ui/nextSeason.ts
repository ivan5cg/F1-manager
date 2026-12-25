// Fin de temporada y paso a la siguiente: lo que ha pasado, tus pilotos (renovar o cambiar) y el
// mercado de los demás (career.ts).
import { BASE_TEAMS, BASE_TEAMS_2027, ATR_2026, MARKET, MARKET_2027, DRIVERS, TEAMS, CALENDARS, CALENDARIO_2027, CIRCUITS, calendarOf, gridOf, who, atrPlan, devContext, baseTeamsOf, marketOf } from "./data";
import { $, esc, setBack, sheet } from "./common";
import type { SeasonState, SeatSwap } from "../sim/season";
import { driverStandings, teamStandings, pointsFor, RACE_POINTS, SPRINT_POINTS } from "../sim/season";
import { devLeft, atrAt, atrPercent, lastAeroPeriodRound, AERO_BANDS, splitAt, aeroPeriodOf, aduoMult, isWorks } from "../sim/development";
import { MORAL0, moralOf, moralLabel, wantsRenew, expectedPos, carRank } from "../sim/morale";
import { recordExtras } from "../sim/hitos";
import { seatAt, gpOf, galaOf } from "./ritual";
import { offSeason, initialContracts, rating, ageOf, FIRST_YEAR, SeasonRecord, MAX_AGE, salaryFor, clauseFor, midSeason, SeatNow, WinterPlan, DEFAULT_WINTER, developPlayerWinter, normalizeGridScale, academyAffinity, driverWillingness, signingCost, projectionLabel } from "../sim/career";
import { clamp, Rng } from "../sim/rng";
import { publicDriver, trueTech, NEW_TEAM, PLAYER_TEAM_ID, clauseOf, buildGrid, carryCocheDe, type CustomTeam } from "../sim/market";
import { saveSeason } from "./store";
import type { DriverDef, TeamDef } from "../sim/session";
import { tanteosVivos, ordenarCandidatos, factorClausulaTanteo, type CandidatoMercado } from "../paddock/mercado";

export const yearOf = (s: SeasonState) => s.year ?? FIRST_YEAR;
const app = () => document.getElementById("app")!;

/** Lo que se guarda de la temporada que acaba. */
export function seasonRecord(s: SeasonState): SeasonRecord {
  const ds = driverStandings(s, DRIVERS.length), ts = teamStandings(s, TEAMS);
  const ch = who(s, ds[0].id);
  const tp = ts.findIndex((x) => x.team.id === s.playerTeam);
  return {
    year: yearOf(s),
    champion: { nombre: ch.d.nombre, equipo: ch.team.nombre, puntos: ds[0].points },
    constructores: { equipo: ts[0].team.nombre, puntos: ts[0].points },
    mine: {
      equipo: ts[tp].team.nombre, pos: tp + 1, puntos: ts[tp].points,
      pilotos: ds.map((x, i) => ({ x, i })).filter(({ x }) => x.id < 1000 && DRIVERS[x.id].team.id === s.playerTeam).map(({ x, i }) => ({ nombre: DRIVERS[x.id].d.nombre, pos: i + 1, puntos: x.points })),
    },
    carreras: calendarOf(s).length,
    ...recordExtras(s, seatAt(s), gpOf),
    gala: galaOf(s),
  };
}

/** Cómo es ahora un piloto (por su abreviatura), esté donde esté. */
function driverNow(s: SeasonState, abrev: string): DriverDef {
  for (const t of s.grid ?? []) { const d = t.pilotos.find((p) => p.abrev === abrev); if (d) return d; }
  const m = s.misPilotos?.find((p) => p.abrev === abrev) ?? s.pool?.find((p) => p.abrev === abrev)
    ?? s.swaps?.map((x) => (x.in.abrev === abrev ? x.in : x.out.abrev === abrev ? x.out : null)).find((d) => d);
  return m ?? publicDriver(MARKET, BASE_TEAMS, abrev);
}

/**
 * El dueño de cada asiento (quien lo empezó, o quien entró por un fichaje o una destitución) y si sigue lesionado, con
 * los cambios hasta la ronda `upTo` (índice; sin ella, todos). Los sustitutos no son dueños: si el sustituto de un
 * lesionado también se lesiona y vuelve, el asiento sigue siendo del primero.
 */
function seatOwners(s: SeasonState, upTo = Infinity): Map<number, { owner: DriverDef; hurt: boolean; holder: DriverDef }> {
  const m = new Map<number, { owner: DriverDef; hurt: boolean; holder: DriverDef }>();
  for (const x of s.swaps ?? []) {
    if (x.round > upTo) continue;
    const o = m.get(x.seat) ?? { owner: x.out, hurt: false, holder: x.out };
    if (/^lesión/.test(x.why)) { if (x.out.abrev === o.owner.abrev) o.hurt = true; }
    else if (/^vuelve/.test(x.why)) { if (x.in.abrev === o.owner.abrev) o.hurt = false; }
    else { o.owner = x.in; o.hurt = false; }
    o.holder = x.in;
    m.set(x.seat, o);
  }
  return m;
}

/**
 * Lesionados que siguen de baja al acabar la temporada (la baja iba más allá de la última carrera, así que no hay
 * «vuelve»): se curan en invierno y recuperan su asiento. Por asiento, el lesionado y quien lo ocupa ahora.
 */
export function healedOverWinter(s: SeasonState): Map<number, { out: DriverDef; sub: DriverDef }> {
  const m = new Map<number, { out: DriverDef; sub: DriverDef }>();
  for (const [seat, o] of seatOwners(s)) if (o.hurt && o.holder.abrev !== o.owner.abrev) m.set(seat, { out: o.owner, sub: o.holder });
  return m;
}

/** Los pilotos de la temporada que acaba: los de la IA (por equipo) y los tuyos, con sus valores de ese año (los
 *  lesionados que no habían vuelto, otra vez en su asiento). */
function rosters(s: SeasonState): { ai: TeamDef[]; mine: DriverDef[]; fin: TeamDef[] } {
  const races = calendarOf(s).length;
  const healed = healedOverWinter(s);
  let seat = 0;
  const fin = gridOf(s, races).teams.map((t) => ({ ...t, pilotos: t.pilotos.map((d) => healed.get(seat++)?.out ?? d) }));
  const custom = !!s.equipo;
  const base = s.grid ?? BASE_TEAMS;
  const ai = fin.filter((t) => t.id !== (custom ? PLAYER_TEAM_ID : s.playerTeam)).map((t) => {
    const b = base.find((x) => x.id === t.id) ?? t;
    return { ...b, pilotos: t.pilotos.map((d) => driverNow(s, d.abrev)) };
  });
  // «crear equipo»: tus pilotos están en s.equipo, que ya tiene al sustituto (syncMine)
  const back = new Map([...healed.values()].map((x) => [x.sub.abrev, x.out.abrev]));
  const mine = custom ? s.equipo!.pilotos.map((a) => driverNow(s, back.get(a) ?? a)) : (fin.find((t) => t.id === s.playerTeam)?.pilotos ?? []).map((d) => driverNow(s, d.abrev));
  return { ai, mine, fin };
}

/** Pilotos libres: el grupo de la temporada o, en la primera, los reservas y libres del mercado. */
function poolOf(s: SeasonState, taken: Set<string>): DriverDef[] {
  const mk = marketOf(s), bt = baseTeamsOf(s);
  const p = s.pool ?? mk.pilotos.filter((x) => x.rol !== "titular").map((x) => publicDriver(mk, bt, x.abrev));
  return p.filter((d) => !taken.has(d.abrev));
}

/** Salarios de la temporada: los guardados o, en la primera, los del mercado (y si no está, lo que pediría). */
function salariesOf(s: SeasonState, drivers: DriverDef[]): Record<string, number> {
  if (s.salaries) return s.salaries;
  const out: Record<string, number> = {};
  for (const d of drivers) out[d.abrev] = marketOf(s).pilotos.find((p) => p.abrev === d.abrev)?.salario ?? salaryFor(d);
  return out;
}

/** Lo que cuesta cambiar a uno de tus pilotos por otro (cláusula saliente + cláusula entrante + prima + academia). */
function swapCost(s: SeasonState, out: DriverDef, inAbrev: string | undefined, contracts: Record<string, number>, sal: Record<string, number>, ai: TeamDef[], pool: DriverDef[] = []): number {
  const y = yearOf(s) + 1;
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  let c = clauseFor(sal[out.abrev] ?? salaryFor(out), contracts[out.abrev] ?? y - 1, y);
  const inTeam = ai.find((t) => t.pilotos.some((d) => d.abrev === inAbrev));
  const other = inTeam?.pilotos.find((d) => d.abrev === inAbrev) ?? pool.find((d) => d.abrev === inAbrev);
  if (other) {
    const sc = signingCost({
      driver: other,
      targetTeamId: myId,
      currentTeamId: inTeam?.id ?? null,
      salary: sal[other.abrev] ?? salaryFor(other),
      contractUntil: contracts[other.abrev] ?? y - 1,
      year: y,
      tanteo: tanteosVivos(s.paddock?.rumores).get(other.nombre),
    });
    c += sc.total;
  }
  return Math.round(c * 10) / 10;
}

/** Calcula el bonus/penalización de desarrollo por rendimiento en pista durante la temporada que acaba (por abrev). */
function perfByDriverOf(s: SeasonState, fin: TeamDef[]): Record<string, number> {
  const out: Record<string, number> = {};
  const ds = driverStandings(s, DRIVERS.length);
  const posBySeat = new Map<number, number>();
  ds.forEach((x, i) => posBySeat.set(x.id, i + 1));
  const ptsBySeat = new Map<number, number>();
  ds.forEach((x) => ptsBySeat.set(x.id, x.points));
  let seat = 0;
  for (const t of fin) {
    const exp = expectedPos(carRank(fin, t.id));
    const seats = t.pilotos.map((d) => ({ d, id: seat++ }));
    for (let i = 0; i < seats.length; i++) {
      const me = seats[i], mate = seats[1 - i];
      const myPos = posBySeat.get(me.id);
      if (!myPos) continue;
      const myPts = ptsBySeat.get(me.id) ?? 0;
      const matePts = mate ? (ptsBySeat.get(mate.id) ?? 0) : myPts;
      const vsExp = clamp((exp - myPos) * 0.08, -0.35, 0.45);
      const vsMate = mate ? clamp((myPts - matePts) / Math.max(20, myPts + matePts) * 0.25, -0.2, 0.25) : 0;
      out[me.d.abrev] = Math.round(clamp(vsExp + vsMate, -0.5, 0.7) * 100) / 100;
    }
  }
  return out;
}

/** Nombre corto de una escudería a partir de su id. */
const acadNameOf = (s: SeasonState, teamId: string | undefined): string => {
  if (!teamId) return "";
  if (s.equipo && teamId === PLAYER_TEAM_ID) return s.equipo.nombre;
  return baseTeamsOf(s).find((t) => t.id === teamId)?.nombre ?? BASE_TEAMS.find((t) => t.id === teamId)?.nombre ?? teamId;
};

/** La temporada siguiente, con tus decisiones sobre tus pilotos. */
/** Cambios de personal entre temporadas en «crear equipo»: jefe de equipo, director técnico y motor. */
export interface StaffChoice { jefe: string; tecnico: string; motor: string }
/** Lo que cuesta del presupuesto de desarrollo: la cláusula del jefe y del técnico nuevos si vienen de otro equipo. */
export function staffCost(s: SeasonState, st: StaffChoice): number {
  const e = s.equipo;
  if (!e) return 0;
  let c = 0;
  if (st.jefe !== e.jefe) { const j = MARKET.jefes.find((x) => x.nombre === st.jefe); if (j) c += clauseOf(j); }
  if (st.tecnico !== e.tecnico) { const t = MARKET.tecnicos.find((x) => x.nombre === st.tecnico); if (t) c += clauseOf(t); }
  return Math.round(c * 10) / 10;
}

/** Orden maestro geográfico de los 31 circuitos para mantener siempre la estructura de las giras en 2027+. */
const MASTER_CALENDAR = [
  "melbourne", "shanghai", "suzuka", "bahrein", "jeddah",
  "miami", "montreal",
  "imola", "monaco", "portimao", "barcelona", "spielberg", "silverstone", "nurburgring", "spa", "hungaroring", "zandvoort", "monza", "mugello", "madrid",
  "baku", "estambul", "sepang", "fuji", "singapur",
  "austin", "mexico", "interlagos", "lasvegas",
  "lusail", "yasmarina",
] as const;

const FIXED_CALENDAR = [
  "melbourne", "suzuka", "bahrein", "jeddah", "miami", "montreal", "monaco", "silverstone", "spa",
  "monza", "madrid", "singapur", "austin", "mexico", "interlagos", "lasvegas", "lusail", "yasmarina",
] as const;

const ROTATION_BLOCKS: readonly { ids: readonly string[]; slots: number }[] = [
  // Bloque europeo (9 circuitos → 5 plazas)
  { ids: ["imola", "portimao", "barcelona", "spielberg", "nurburgring", "hungaroring", "zandvoort", "mugello", "estambul"], slots: 5 },
  // Bloque Eurasia/Asia (4 circuitos → 2 plazas)
  { ids: ["shanghai", "baku", "sepang", "fuji"], slots: 2 },
];

function shuffleWithRng<T>(arr: readonly T[], rng: Rng): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Calendario de una temporada: 2026 (y el calendario corto de 9 carreras) se mantienen intactos. En 2027, el
 * calendario completo es el oficial (24 carreras, `CALENDARIO_2027`). Desde 2028 pasa a 25 carreras conservando la
 * estructura por giras, con rotación determinista a partir del año anterior.
 */
export function calendarForSeason(prevCal: string[], year: number, seed: number): { ids: string[]; added: string[]; dropped: string[] } {
  if (prevCal.length < 12 || year < 2027) return { ids: [...prevCal], added: [], dropped: [] };
  const prevSet = new Set(prevCal);
  let ids: string[];
  if (year === 2027) ids = [...CALENDARIO_2027.ids];
  else {
    const rng = new Rng(((seed * 31) ^ (year * 977) ^ 0x2027) >>> 0);
    const picked = new Set<string>(FIXED_CALENDAR);
    for (const blk of ROTATION_BLOCKS) {
      const rested = shuffleWithRng(blk.ids.filter((id) => !prevSet.has(id)), rng);
      const active = shuffleWithRng(blk.ids.filter((id) => prevSet.has(id)), rng);
      for (const id of [...rested, ...active].slice(0, blk.slots)) picked.add(id);
    }
    ids = MASTER_CALENDAR.filter((id) => picked.has(id));
  }
  const nextSet = new Set(ids);
  const added = ids.filter((id) => !prevSet.has(id));
  const dropped = prevCal.filter((id) => !nextSet.has(id));
  return { ids, added, dropped };
}

/**
 * Partidas ya empezadas: si una temporada 2027 de calendario completo no lleva el calendario oficial (se generó con
 * la rotación de antes), lo cambia. Se quedan como estaban las carreras ya corridas y el fin de semana en curso si
 * ya ha empezado; el resto pasa a ser el oficial, en su orden, sin repetir circuito. Devuelve true si ha cambiado algo (hay que guardar).
 */
export function ajustaCalendario2027(s: SeasonState | null, sesionEnCurso = false): boolean {
  if (!s || s.gp || yearOf(s) !== 2027) return false;
  const cal = calendarOf(s);
  if (cal.length < 12) return false;
  const oficial = CALENDARIO_2027.ids;
  if (cal.length === oficial.length && cal.every((id, i) => id === oficial[i]) && s.fechas) return false;
  // el fin de semana en curso se queda si ya tiene alguna sesión (hecha o a medias); si no, se tira y se empieza el nuevo
  const empezado = !!s.weekend && (sesionEnCurso || Object.keys(s.weekend.results ?? {}).length > 0);
  const hechas = cal.slice(0, s.round + (empezado ? 1 : 0));
  const resto = oficial.filter((id) => !hechas.includes(id));
  const nuevo = [...hechas, ...resto];
  const formatos: Record<string, "normal" | "sprint"> = {};
  const fechas: Record<string, string> = {};
  for (const id of hechas) { const f = s.formatos?.[id]; if (f) formatos[id] = f; const d = s.fechas?.[id]; if (d) fechas[id] = d; }
  for (const id of resto) { formatos[id] = CALENDARIO_2027.formatos[id]; fechas[id] = CALENDARIO_2027.fechas[id]; }
  if (s.weekend && !empezado && nuevo[s.round] !== cal[s.round]) s.weekend = null;
  s.calendar = nuevo;
  s.formatos = formatos;
  s.fechas = fechas;
  return true;
}

/** Sortea los fines de semana sprint de una temporada desde 2027 (10 al azar en calendario completo; proporcional en corto). */
export function randomSprintsFor(cal: string[], year: number, seed: number): { formatos: Record<string, "normal" | "sprint">; sprintIds: string[] } {
  const n = cal.length >= 12 ? Math.min(10, cal.length) : Math.min(cal.length, Math.max(2, Math.round((10 * cal.length) / 23)));
  const rng = new Rng(((seed * 19) ^ (year * 313) ^ 0x5a17) >>> 0);
  const pool = [...cal];
  // Fisher-Yates determinista
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = new Set(pool.slice(0, n));
  const sprintIds = cal.filter((id) => picked.has(id));
  const formatos: Record<string, "normal" | "sprint"> = Object.fromEntries(cal.map((id) => [id, picked.has(id) ? "sprint" : "normal"]));
  return { formatos, sprintIds };
}

export function buildNextSeason(s: SeasonState, choices: { keep: boolean; sign?: string }[], opts: { staff?: StaffChoice; winter?: WinterPlan; academySponsors?: string[]; academyDrop?: string[] } = {}): SeasonState {
  const y = yearOf(s) + 1;
  const { ai, mine, fin } = rosters(s);
  const taken = new Set([...ai.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...mine.map((d) => d.abrev)]);
  const allTeams = [...ai, { ...ai[0], id: "_mios", pilotos: mine }];
  const contracts = s.contracts ?? initialContracts(allTeams, yearOf(s), s.seed);
  const salaries = salariesOf(s, allTeams.flatMap((t) => t.pilotos));
  const baseNext = baseTeamsOf({ year: y });
  const mktNext = marketOf({ year: y });
  const meanAgarre = baseNext.reduce((a, t) => a + t.agarre, 0) / baseNext.length;
  const meanPotencia = baseNext.reduce((a, t) => a + t.potencia, 0) / baseNext.length;
  const meanResistencia = baseNext.reduce((a, t) => a + t.resistencia, 0) / baseNext.length;
  // los que han salido de un asiento este año (y los sustitutos de los lesionados que vuelven) quedan libres
  const departed = (s.swaps ?? []).flatMap((x) => [x.out, x.in]).filter((d, i, a) => !taken.has(d.abrev) && a.findIndex((z) => z.abrev === d.abrev) === i);
  const basePool = poolOf(s, taken);
  const pool0 = [...basePool, ...departed.filter((d) => !basePool.some((p) => p.abrev === d.abrev))];
  const races = calendarOf(s).length;
  const plan = atrPlan(s);
  const r0 = lastAeroPeriodRound(races);
  const atrByTeam = Object.fromEntries(fin.map((t) => [t.id, atrAt(plan, t.id, r0)]));
  const vivos = tanteosVivos(s.paddock?.rumores);
  const clauseFactor: Record<string, number> = {};
  for (const [nombre, r] of vivos) { const f = factorClausulaTanteo(r); if (f < 1) clauseFactor[nombre] = f; }
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const perfByDriver = s.rounds.length ? perfByDriverOf(s, fin) : undefined;
  const out = offSeason({
    year: y, seed: s.seed, final: fin, base: ai, meanAgarre, meanPotencia, atrByTeam, pool: pool0, contracts, salaries,
    mine: mine.map((d, i) => ({ d, keep: choices[i]?.keep ?? true, sign: choices[i]?.sign })),
    clauseFactor,
    playerTeamId: myId,
    perfByDriver,
    academySponsors: opts.academySponsors,
    academyDrop: opts.academyDrop,
  });

  // Desarrollo invernal del coche del jugador (100 % orgánico desde cómo acabó su coche + plan invernal elegido)
  const myFin = fin.find((t) => t.id === myId)!;
  const lastPer = aeroPeriodOf(Math.max(0, races - 1), races);
  const defaultSplit = s.dev?.aero ? splitAt(s.dev.aero, lastPer) : DEFAULT_WINTER.aeroSplit;
  const winterPlan: WinterPlan = opts.winter ?? {
    aeroSplit: [defaultSplit[0], defaultSplit[1], defaultSplit[2], defaultSplit[3]],
    factoryFocus: [...DEFAULT_WINTER.factoryFocus],
  };
  const myAtrW = atrByTeam[myId] ?? 95;
  const devK = devContext(s).realK;
  const wRes = developPlayerWinter(myFin, fin, myAtrW, winterPlan, s.seed, y, devK);
  const myNextCar: TeamDef = { ...wRes.team, pilotos: out.mine };

  const sec = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x * 0.98).toFixed(2).replace(".", ",")} s`;
  const winterNews: string[] = [
    `🏭 Desarrollo de invierno ${y} (ATR ${myAtrW} %): túnel ${sec(wRes.summary.aero)}/vuelta, motor −${(wRes.summary.motor * 0.22).toFixed(2).replace(".", ",")} s/vuelta${wRes.summary.energiaCut > 0.004 ? `, eficiencia ERS +${Math.round(wRes.summary.energiaCut * 100)} %` : ""}${wRes.summary.fiabCut > 0.01 ? `, fiabilidad −${Math.round(wRes.summary.fiabCut * 100)} %` : ""}${wRes.summary.aireSucioCut > 0.004 ? `, estela −${Math.round(wRes.summary.aireSucioCut * 100)} %` : ""}.`,
  ];
  // el coche nuevo: casi siempre un paso grande, a veces un acierto enorme y alguna vez nada o algo peor
  const k = wRes.summary.concept;
  if (k >= 1.6) winterNews.push("🚀 El coche nuevo es un acierto: un paso enorme sobre el del año pasado.");
  else if (k < 0) winterNews.push("😬 El concepto nuevo no funciona: el coche es algo peor que el del año pasado.");
  else if (k < 0.35) winterNews.push("😐 El coche nuevo apenas mejora el del año pasado.");

  const rec = seasonRecord(s);
  const seed = (s.seed * 7 + 13) % 1_000_000;
  const baseCal = s.calendar ? [...s.calendar] : [...CALENDARS.corta.ids];
  const calRes = calendarForSeason(baseCal, y, seed);
  const cal = calRes.ids;
  if (calRes.added.length || calRes.dropped.length) {
    const gpShort = (id: string) => CIRCUITS[id]?.gp.replace("Gran Premio de ", "").replace("Gran Premio del ", "").replace(/ \(.*\)$/, "") ?? id;
    const alt = calRes.added.length ? `entran ${calRes.added.map(gpShort).join(", ")}` : "";
    const baj = calRes.dropped.length ? `salen ${calRes.dropped.map(gpShort).join(", ")}` : "";
    winterNews.push(`🗺️ Calendario ${y} (${cal.length} carreras): ${[alt, baj].filter(Boolean).join("; ")}.`);
  }
  // 2026 mantiene los 6 sprints reales; 2027 (calendario completo), los 10 oficiales; si no, se sortean 10 al azar
  // (proporcional en el calendario corto)
  const oficial27 = y === 2027 && cal.length >= 12;
  const spr = oficial27
    ? { formatos: Object.fromEntries(cal.map((id) => [id, CALENDARIO_2027.formatos[id]])) as Record<string, "normal" | "sprint">, sprintIds: cal.filter((id) => CALENDARIO_2027.formatos[id] === "sprint") }
    : y >= 2027 ? randomSprintsFor(cal, y, seed) : null;
  if (spr) {
    const names = spr.sprintIds.map((id) => CIRCUITS[id]?.gp.replace("Gran Premio de ", "").replace(/ \(.*\)$/, "") ?? id);
    winterNews.push(`📅 Sprints ${y} (${spr.sprintIds.length}${oficial27 ? ", los del calendario oficial" : " al azar"}): ${names.join(", ")}.`);
  }
  let rookieFine = 0;
  if (y - 1 >= 2027) {
    const prevCalLen = (s.calendar ?? CALENDARS.corta.ids).length;
    const target = prevCalLen >= 18 ? 2 : 1;
    const rd = s.rookieDone ?? [0, 0];
    const missed = Math.max(0, target - rd[0]) + Math.max(0, target - rd[1]);
    if (missed > 0) {
      rookieFine = missed * 0.5;
      winterNews.push(`⚖️ Multa FIA (Art. B1.7.3): faltaron ${missed} ${missed === 1 ? "sesión" : "sesiones"} obligatorias de novato en ${y - 1} (−${rookieFine.toFixed(1)} M€ del presupuesto de desarrollo).`);
    }
  }

  const standPrev = teamStandings(s, fin);
  const myRankPrev = Math.max(0, standPrev.findIndex((x) => x.team.id === s.playerTeam));
  const prizeM = Math.round(8 * (1 - myRankPrev / Math.max(1, standPrev.length - 1)));
  const rpPrev = s.paddock?.repPrensa ?? 50;
  const sponsorM = rpPrev >= 88 ? 3 : rpPrev >= 75 ? 2 : rpPrev >= 60 ? 1 : 0;
  if (prizeM > 0 || sponsorM > 0) winterNews.push(`💰 Ingresos de cierre ${y - 1}: +${prizeM} M por constructores (${myRankPrev + 1}.º)${sponsorM ? ` y +${sponsorM} M de patrocinadores por imagen en prensa` : ""}.`);

  const next: SeasonState = {
    v: 1, playerTeam: s.playerTeam, seed, round: 0, weekend: null, rounds: [],
    calendar: cal,
    ...(spr ? { formatos: spr.formatos } : s.formatos ? { formatos: { ...s.formatos } } : {}),
    ...(oficial27 ? { fechas: { ...CALENDARIO_2027.fechas } } : {}),
    year: y, trueSeed: s.trueSeed ?? s.seed, pool: out.pool, contracts: out.contracts, salaries: out.salaries, news: [...winterNews, ...out.news],
    history: [...(s.history ?? []), rec],
    // el reparto ATR del año que viene sale de la clasificación de constructores de este
    atrOrder: teamStandings(s, fin).map((x) => x.team.id),
    // premios de constructores (+8..0 M) y patrocinadores por imagen de prensa (+1..+3 M), menos cláusulas y multas
    devBonus: Math.round((prizeM + sponsorM - out.cost - rookieFine) * 10) / 10,
    // la moral vuelve a medias hacia lo normal en invierno; las rivalidades se enfrían, pero no se olvidan
    ...(s.moral ? { moral: Object.fromEntries(Object.entries(s.moral).map(([n, m]) => [n, Math.round((MORAL0 + (m - MORAL0) * 0.5) * 10) / 10])) } : {}),
    ...(s.hitos ? { hitos: s.hitos } : {}),
    ...(s.records ? { records: s.records } : {}),
    ...(s.rivals ? { rivals: s.rivals.map((r) => ({ ...r, k: Math.round(r.k * 0.6 * 100) / 100 })).filter((r) => r.k >= 0.15) } : {}),
    ...(s.paddock ? { paddock: {
      ...s.paddock,
      rondaActual: 0,
      repPrensa: Math.round(50 + (s.paddock.repPrensa - 50) * 0.5),
      repRivales: Object.fromEntries(Object.entries(s.paddock.repRivales).map(([k2, v]) => [k2, Math.round(50 + (v - 50) * 0.5)])),
      resueltos: {},
      promesas: (s.paddock.promesas ?? []).filter((p) => p.estado === "pendiente").map((p) => ({ ...p, ronda: 0 })),
      alianzas: (s.paddock.alianzas ?? []).filter((a) => a.hastaRonda >= races).map((a) => ({ ...a, hastaRonda: 4 })),
      titulares: [],
      denuncias: [],
      directivasFia: [],
      prensaJuevesHecha: false,
      prensaJuevesFaltaAplicada: false,
      ruedaCerrada: false,
      ajusteTecnico: undefined,
      acciones: [],
      notasEspionaje: [],
      pistasGaraje: [],
      garajesVistos: [],
      anclasRonda: {},
    } } : {}),
  };
  if (s.equipo) {
    const nextEquipo = { ...s.equipo, pilotos: out.mine.map((d) => d.abrev), ...(opts.staff ?? {}) };
    next.equipo = nextEquipo;
    // un jefe o un técnico de otro equipo se paga con su cláusula, del presupuesto de desarrollo
    if (opts.staff) next.devBonus = Math.round(((next.devBonus ?? 0) - staffCost(s, opts.staff)) * 10) / 10;
    const normAll = normalizeGridScale([...out.base, myNextCar], meanAgarre, meanPotencia, meanResistencia);
    next.grid = normAll.slice(0, out.base.length);
    const myNorm = normAll[normAll.length - 1];
    next.misPilotos = out.mine;
    // lo que conserva tu coche frente al diseño base del técnico NUEVO y la parrilla del año NUEVO (sin sumar +0,30 cada invierno)
    const tech = mktNext.tecnicos.find((x) => x.nombre === nextEquipo.tecnico);
    const design = (tech ? trueTech(tech, s.trueSeed ?? s.seed).diseno : 0) + NEW_TEAM.agarre;
    next.carry = Math.round((myNorm.agarre - design) * 100) / 100;
    const nuevo = buildGrid(baseNext, mktNext, nextEquipo, s.trueSeed ?? s.seed, 0, true, { agarre: 0, extra: out.mine }).teams.find((t) => t.id === PLAYER_TEAM_ID);
    if (nuevo) next.carryCoche = carryCocheDe(myNorm, nuevo);
  } else {
    const rawGrid = (s.grid ?? BASE_TEAMS).map((t) => (t.id === s.playerTeam ? myNextCar : out.base.find((b) => b.id === t.id)!));
    next.grid = normalizeGridScale(rawGrid, meanAgarre, meanPotencia, meanResistencia);
  }
  return next;
}

/**
 * El mercado de invierno para la escena 3D (bloque 8b) y para el orden de las listas del fin de temporada: los
 * candidatos (libres, de la F2 y de otros equipos) con lo que piden, su cláusula y si los tanteaste durante el año, y
 * tus pilotos con su contrato y su moral. No cambia nada de la temporada.
 */
export function mercadoDeInvierno(s: SeasonState, n = 20): {
  candidatos: CandidatoMercado[];
  mios: { abrev: string; nombre: string; edad: number; ritmo: number; contratoHasta: number; acaba: boolean; seRetira: boolean; noRenueva: boolean; moral: number }[];
} {
  const y = yearOf(s);
  const { ai, mine, fin } = rosters(s);
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const myRank = carRank(fin, myId);
  const taken = new Set([...ai.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...mine.map((d) => d.abrev)]);
  const contracts = s.contracts ?? initialContracts([...ai, { ...ai[0], id: "_mios", pilotos: mine }], y, s.seed);
  const sal = salariesOf(s, [...ai.flatMap((t) => t.pilotos), ...mine]);
  const tanteos = tanteosVivos(s.paddock?.rumores);
  const teamOf = new Map(ai.flatMap((t) => t.pilotos.map((d) => [d.abrev, t] as [string, TeamDef])));
  const libres = poolOf(s, taken).sort((a, b) => rating(b) - rating(a)).slice(0, n);
  const otros = ai.flatMap((t) => t.pilotos);
  const cand = (d: DriverDef): CandidatoMercado => {
    const t = teamOf.get(d.abrev);
    const tq = tanteos.get(d.nombre);
    const sc = signingCost({
      driver: d,
      targetTeamId: myId,
      currentTeamId: t?.id ?? null,
      salary: sal[d.abrev] ?? salaryFor(d),
      contractUntil: contracts[d.abrev] ?? y,
      year: y + 1,
      tanteo: tq,
    });
    const w = driverWillingness({
      driver: d,
      targetTeamId: myId,
      targetCarRank: myRank,
      totalTeams: fin.length,
      currentTeamId: t?.id ?? null,
      currentCarRank: t ? carRank(fin, t.id) : undefined,
      year: y + 1,
      tanteo: tq,
      contractEnds: !!t && (contracts[d.abrev] ?? y) <= y,
      academyTeamName: acadNameOf(s, d.academia),
    });
    const proj = projectionLabel(d, y + 1, s.seed);
    return {
      abrev: d.abrev, nombre: d.nombre, edad: ageOf(d, y + 1), ritmo: d.ritmo,
      equipo: t?.nombre ?? null, equipoId: t?.id ?? null, serie: d.serie,
      pide: salaryFor(d),
      clausula: sc.clause,
      prima: sc.fee,
      valoracion: Math.round(rating(d) * 10) / 10,
      tanteo: tq,
      proyeccion: proj.label,
      proyeccionCls: proj.cls,
      academia: d.academia ?? null,
      afinidad: academyAffinity(d, myId),
      acepta: w.willing,
      motivoRechazo: w.willing ? undefined : w.reason,
    };
  };
  const candidatos = ordenarCandidatos([...libres, ...otros].map(cand));
  const mios = mine.map((d) => {
    const hasta = contracts[d.abrev] ?? y;
    const retira = ageOf(d, y + 1) > MAX_AGE;
    return {
      abrev: d.abrev, nombre: d.nombre, edad: ageOf(d, y + 1), ritmo: d.ritmo, contratoHasta: hasta, acaba: hasta <= y,
      seRetira: retira, noRenueva: retira || (hasta <= y && !wantsRenew(s, d.nombre)), moral: Math.round(moralOf(s, d.nombre)),
    };
  });
  return { candidatos, mios };
}

/** Pantalla de fin de temporada: lo que ha pasado y tus pilotos para el año que viene. */
export function offSeasonScreen(s: SeasonState, onDone: (next: SeasonState) => void, onBack: () => void, etiquetaVolver = "Temporada") {
  const y = yearOf(s);
  const rec = seasonRecord(s);
  const { ai, mine, fin } = rosters(s);
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const myRank = carRank(fin, myId);
  const taken = new Set([...ai.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...mine.map((d) => d.abrev)]);
  const contracts = s.contracts ?? initialContracts([...ai, { ...ai[0], id: "_mios", pilotos: mine }], y, s.seed);
  const sal = salariesOf(s, [...ai.flatMap((t) => t.pilotos), ...mine]);
  // a quién se puede fichar: los libres (con los de la F2) y los de los demás equipos (con filtro de interés y prima)
  const fullPool = poolOf(s, taken);
  const pool = fullPool.slice().sort((a, b) => rating(b) - rating(a)).slice(0, 20);
  const teamOf = new Map(ai.flatMap((t) => t.pilotos.map((d) => [d.abrev, t] as [string, TeamDef])));
  const others = ai.flatMap((t) => t.pilotos).sort((a, b) => rating(b) - rating(a));
  // los que tanteaste durante el año (encuentros del paddock), los primeros de la lista y marcados
  const tanteos = tanteosVivos(s.paddock?.rumores);
  const tanteado = (d: DriverDef) => tanteos.get(d.nombre);
  const willOf = (d: DriverDef) => {
    const t = teamOf.get(d.abrev);
    return driverWillingness({
      driver: d,
      targetTeamId: myId,
      targetCarRank: myRank,
      totalTeams: fin.length,
      currentTeamId: t?.id ?? null,
      currentCarRank: t ? carRank(fin, t.id) : undefined,
      year: y + 1,
      tanteo: tanteado(d),
      contractEnds: !!t && (contracts[d.abrev] ?? y) <= y,
      academyTeamName: acadNameOf(s, d.academia),
    });
  };
  const costOfCand = (d: DriverDef) => {
    const t = teamOf.get(d.abrev);
    return signingCost({
      driver: d,
      targetTeamId: myId,
      currentTeamId: t?.id ?? null,
      salary: sal[d.abrev] ?? salaryFor(d),
      contractUntil: contracts[d.abrev] ?? y,
      year: y + 1,
      tanteo: tanteado(d),
    });
  };
  const options = [...pool, ...others].map((d, i) => ({ d, i, w: willOf(d) })).sort((a, b) => {
    if (a.w.willing !== b.w.willing) return a.w.willing ? -1 : 1;
    const ta = tanteado(a.d), tb = tanteado(b.d);
    const pa = ta ? (ta.estado === "tanteado" ? 2000 : 1000) + ta.interes : 0, pb = tb ? (tb.estado === "tanteado" ? 2000 : 1000) + tb.interes : 0;
    return pb - pa || a.i - b.i;
  }).map((x) => x.d);
  // academia del jugador (hasta 2 jóvenes libres apadrinados)
  const academyDrop = new Set<string>();
  const academySponsors = new Set<string>();
  const myJuniorsBase = fullPool.filter((d) => d.academia === myId);
  const freeJuniors = fullPool.filter((d) => !d.academia && ageOf(d, y + 1) <= 23).sort((a, b) => rating(b) - rating(a));
  // con la moral por los suelos, alguno no quiere renovar: hay que buscarle sustituto
  // y con más de MAX_AGE años se retira: también hay que buscarle sustituto
  const retires = mine.map((d) => ageOf(d, y + 1) > MAX_AGE);
  const refuses = mine.map((d, i) => retires[i] || ((contracts[d.abrev] ?? y) <= y && !wantsRenew(s, d.nombre)));
  const choices = mine.map(() => ({ keep: true, sign: undefined as string | undefined }));
  const firstWilling = (exclude: (abrev: string) => boolean) => options.find((p) => willOf(p).willing && !exclude(p.abrev))?.abrev;
  refuses.forEach((no, i) => { if (no) { choices[i].keep = false; choices[i].sign = firstWilling((ab) => choices.some((o) => !o.keep && o.sign === ab)); } });
  const optLabel = (p: DriverDef) => {
    const t = teamOf.get(p.abrev);
    const tq = tanteado(p);
    const w = willOf(p);
    const sc = costOfCand(p);
    const aff = academyAffinity(p, myId);
    const proj = projectionLabel(p, y + 1, s.seed);
    const rebaja = factorClausulaTanteo(tq);
    const acadStr = aff === "propia" ? "🎓 Tu academia" : aff === "socia" ? "🎓 Socio" : aff === "rival" ? `🎓 ${esc(acadNameOf(s, p.academia))}` : "";
    const costParts: string[] = [];
    if (sc.clause) costParts.push(`cláusula ${sc.clause} M${rebaja < 1 ? " reb." : ""}`);
    if (sc.fee) costParts.push(`prima ${sc.fee} M`);
    if (sc.academyFee) costParts.push(`academia ${sc.academyFee} M`);
    const costStr = costParts.length ? costParts.join(" + ") : (aff === "propia" || aff === "socia" ? "0 M · tu academia" : (t ? "acaba contrato" : "0 M"));
    return `${tq ? (tq.estado === "tanteado" ? "🤝 " : "💬 ") : ""}${esc(p.nombre)} · ${ageOf(p, y + 1)}a · rit ${p.ritmo} · ${esc(proj.label)}${acadStr ? ` · ${acadStr}` : ""} · ${t ? esc(t.nombre) : p.serie ? esc(p.serie) : "libre"} (${costStr})${!w.willing ? ` — No interesado (${esc(w.reason)})` : ""}`;
  };
  const card = (d: DriverDef, i: number) => {
    const until = contracts[d.abrev] ?? y;
    const ends = until <= y;
    const c = choices[i];
    const out = clauseFor(sal[d.abrev] ?? salaryFor(d), until, y + 1);
    const ml = moralLabel(moralOf(s, d.nombre));
    const proj = projectionLabel(d, y + 1, s.seed);
    return `<div class="list-item" style="display:block">
      <div class="row"><b class="grow">${esc(d.nombre)}</b><span class="small dim">${ageOf(d, y + 1)} años en ${y + 1} · ritmo ${d.ritmo} · <span class="${proj.cls}">${esc(proj.label)}</span> · ${sal[d.abrev] ?? salaryFor(d)} M/año</span></div>
      <div class="small"><span class="${ml.cls}">${ml.icon} ${ml.text}</span> <span class="dim">(moral ${Math.round(moralOf(s, d.nombre))})</span></div>
      <div class="small ${refuses[i] ? "redt" : ends ? "yellow" : "dim"}">${retires[i] ? `Se retira: en ${y + 1} tendría ${ageOf(d, y + 1)} años (como mucho se corre con ${MAX_AGE}).` : refuses[i] ? "Se le acaba el contrato y no quiere renovar: está harto del equipo." : ends ? `Se le acaba el contrato (renovar: pide ${salaryFor(d)} M/año).` : `Con contrato hasta ${until}: romperlo cuesta ${out} M.`}</div>
      <div class="seg" style="margin-top:4px">${refuses[i] ? "" : `<button data-keep="${i}" class="${c.keep ? "on" : ""}">${ends ? "Renovar" : "Seguir"}</button>`}<button data-swap="${i}" class="${c.keep ? "" : "on"}">Cambiar</button></div>
      ${c.keep ? "" : `<select data-sign="${i}" style="width:100%">${options.filter((p) => !choices.some((o, j) => j !== i && !o.keep && o.sign === p.abrev)).map((p) => { const w = willOf(p); return `<option value="${p.abrev}"${c.sign === p.abrev ? " selected" : ""}${w.willing ? "" : " disabled"}>${optLabel(p)}</option>`; }).join("")}</select>
      <div class="small dim">Cuesta ${swapCost(s, d, c.sign, contracts, sal, ai, fullPool)} M del presupuesto de desarrollo de ${y + 1}.</div>`}
    </div>`;
  };
  // «crear equipo»: el equipo técnico para el año que viene (jefe, director técnico y motor)
  const staff: StaffChoice | null = s.equipo ? { jefe: s.equipo.jefe, tecnico: s.equipo.tecnico, motor: s.equipo.motor } : null;
  const teamName = (id: string | null) => (id ? BASE_TEAMS.find((t) => t.id === id)?.nombre ?? id : "");
  // desarrollo de invierno (entre la última carrera de este año y el test de pretemporada del siguiente)
  const myFin = fin.find((t) => t.id === myId)!;
  const races = calendarOf(s).length;
  const lastPer = aeroPeriodOf(Math.max(0, races - 1), races);
  const initSp = s.dev?.aero ? splitAt(s.dev.aero, lastPer) : DEFAULT_WINTER.aeroSplit;
  const winter: WinterPlan = {
    aeroSplit: [initSp[0], initSp[1], initSp[2], initSp[3]],
    factoryFocus: [...DEFAULT_WINTER.factoryFocus],
  };
  const topPot = Math.max(...fin.map((t) => t.potencia));
  const aduoK = aduoMult(myFin.potencia, topPot, isWorks(myFin));
  const myAtrW = atrAt(atrPlan(s), myId, lastAeroPeriodRound(races));
  const pctW = (x: number) => `${Math.round(x * 100)} %`;
  const FACT_AREAS = [
    { name: "Chasis, estela y neumáticos", what: `agarre base, estabilidad en aire sucio (×${(myFin.aireSucio ?? 1).toFixed(2).replace(".", ",")}) y desgaste (×${myFin.desgaste.toFixed(2).replace(".", ",")})` },
    { name: "Unidad de potencia y ERS", what: `potencia y despliegue energético en carrera (×${(myFin.energia ?? 1).toFixed(2).replace(".", ",")})${aduoK > 1.01 ? ` · ADUO ×${aduoK.toFixed(2).replace(".", ",")}` : ""}` },
    { name: "Fiabilidad", what: `reducir averías (actual ×${myFin.fiabilidad.toFixed(2).replace(".", ",")})` },
  ];
  const winterPanel = () => {
    const cv = myFin.curvas ?? [0, 0, 0];
    const fmtC = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2).replace(".", ",")}`;
    return `<div class="panel"><div class="hd"><span class="t">Desarrollo de invierno (${y} → ${y + 1})</span><span class="small">ATR ${myAtrW} %</span></div><div class="bd">
      <div class="small dim" style="margin-bottom:6px">Todo lo ganado este año se conserva, y el invierno es cuando más cambian los coches: el nuevo suele dar un paso grande (más que todo un año de evoluciones), a veces un acierto enorme y, alguna vez, no mejora o sale algo peor. Reparte el trabajo de fábrica entre la última carrera de ${y} y los test de pretemporada de ${y + 1} en Barcelona. Carácter actual: lenta ${fmtC(cv[0])} · media ${fmtC(cv[1])} · rápida ${fmtC(cv[2])} · resistencia ${fmtC(myFin.resistencia)}.</div>
      <div class="small" style="font-weight:700;margin:6px 0 4px">Túnel de viento invernal</div>
      ${AERO_BANDS.map((b, i) => `<div class="tunrow"><div><b>${b.name}</b> <span class="mono">${pctW(winter.aeroSplit[i])}</span><br><span class="small dim">${b.what}</span></div>
        <div class="seg"><button data-wa="${i}" data-d="-1"${winter.aeroSplit[i] > 0.001 ? "" : " disabled"}>−</button><button data-wa="${i}" data-d="1"${winter.aeroSplit[i] < 0.999 ? "" : " disabled"}>+</button></div></div>`).join("")}
      <div class="small" style="font-weight:700;margin:8px 0 4px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">Enfoque de fábrica en invierno</div>
      ${FACT_AREAS.map((f, i) => `<div class="tunrow"><div><b>${f.name}</b> <span class="mono">${pctW(winter.factoryFocus[i])}</span><br><span class="small dim">${f.what}</span></div>
        <div class="seg"><button data-wf="${i}" data-d="-1"${winter.factoryFocus[i] > 0.051 ? "" : " disabled"}>−</button><button data-wf="${i}" data-d="1"${winter.factoryFocus[i] < 0.899 ? "" : " disabled"}>+</button></div></div>`).join("")}
    </div></div>`;
  };
  const shiftVec = (arr: number[], i: number, delta: number, minV = 0) => {
    const take = Math.max(minV - arr[i], Math.min(delta, 1 - minV * (arr.length - 1) - arr[i]));
    if (Math.abs(take) < 1e-6) return;
    arr[i] += take;
    const others = arr.map((x, k) => (k === i ? 0 : Math.max(0, x - minV)));
    const sum = others.reduce((x, y) => x + y, 0);
    for (let k = 0; k < arr.length; k++) if (k !== i) arr[k] = sum > 1e-9 ? Math.max(minV, arr[k] - (take * others[k]) / sum) : (1 - arr[i]) / (arr.length - 1);
    const tot = arr.reduce((x, y) => x + y, 0);
    for (let k = 0; k < arr.length; k++) arr[k] = Math.round((arr[k] / tot) * 1000) / 1000;
  };
  const staffPanel = () => {
    if (!staff) return "";
    const opt = (sel: string, val: string, label: string) => `<option value="${esc(val)}"${sel === val ? " selected" : ""}>${esc(label)}</option>`;
    const who = (x: { nombre: string; equipo: string | null; salario: number }, extra: string) => `${x.nombre} · ${x.equipo ? `${teamName(x.equipo)}, cláusula ${clauseOf(x)} M` : "libre"} · ${x.salario} M/año · ${extra}`;
    const sc = staffCost(s, staff);
    return `<div class="panel"><div class="hd"><span class="t">Tu equipo técnico para ${y + 1}</span></div><div class="bd small">
      <div style="margin:2px 0">Jefe de equipo <select data-staff="jefe" style="width:100%">${marketOf(s).jefes.map((j) => opt(staff.jefe, j.nombre, who(j, `estrategia ${j.estrategia}, meteo ${j.meteo}`))).join("")}</select></div>
      <div style="margin:2px 0">Director técnico <select data-staff="tecnico" style="width:100%">${marketOf(s).tecnicos.map((t) => opt(staff.tecnico, t.nombre, who(t, `diseño ${t.diseno > 0 ? "+" : ""}${t.diseno}, desarrollo ${t.desarrollo}`))).join("")}</select></div>
      <div style="margin:2px 0">Motor <select data-staff="motor" style="width:100%">${marketOf(s).motores.map((e) => opt(staff.motor, e.id, `${e.nombre} · potencia ${e.potencia > 0 ? "+" : ""}${e.potencia} · fiabilidad ${e.fiabilidad} · ${e.precio} M/año`)).join("")}</select></div>
      <div class="dim" style="margin-top:4px">Fichar a un jefe o un técnico de otro equipo cuesta su cláusula${sc ? `: <b class="redt">−${sc} M</b> del presupuesto de desarrollo de ${y + 1}` : ""}; su equipo se queda con un interino. Los salarios y el motor cuentan en el techo de gasto del año que viene (lo que quede, para desarrollar). Lo que valen de verdad no se sabe hasta verlos trabajar.</div>
    </div></div>`;
  };
  const academyPanel = () => {
    const active = [
      ...myJuniorsBase.filter((d) => !academyDrop.has(d.abrev)),
      ...freeJuniors.filter((d) => academySponsors.has(d.abrev)),
    ];
    const slotsLeft = Math.max(0, 2 - active.length);
    const available = freeJuniors.filter((d) => !academySponsors.has(d.abrev));
    return `<div class="panel"><div class="hd"><span class="t">Tu academia de jóvenes (${active.length}/2)</span><span class="small dim">Sin coste</span></div><div class="bd small">
      ${active.length ? active.map((d) => {
        const proj = projectionLabel(d, y + 1, s.seed);
        return `<div class="row" style="margin-bottom:4px"><span class="grow">🎓 <b>${esc(d.nombre)}</b> · ${ageOf(d, y + 1)}a · rit ${d.ritmo} · <span class="${proj.cls}">${esc(proj.label)}</span></span><button data-acad-drop="${esc(d.abrev)}">Soltar</button></div>`;
      }).join("") : `<div class="dim" style="margin-bottom:4px">No tienes jóvenes apadrinados todavía.</div>`}
      ${slotsLeft > 0 && available.length ? `<div class="row wrap" style="gap:6px;margin-top:6px"><select id="acad-pick" class="grow">${available.map((d) => {
        const proj = projectionLabel(d, y + 1, s.seed);
        return `<option value="${esc(d.abrev)}">${esc(d.nombre)} · ${ageOf(d, y + 1)}a · rit ${d.ritmo} · ${esc(proj.label)}${d.serie ? ` (${esc(d.serie)})` : ""}</option>`;
      }).join("")}</select><button id="acad-add">Apadrinar</button></div>` : ""}
      <div class="dim" style="margin-top:4px">Subir a un piloto de tu academia o equipo socio siempre es gratis y siempre acepta.</div>
    </div></div>`;
  };
  const render = () => {
    const clausesTotal = choices.reduce((acc, c, i) => acc + (c.keep ? 0 : swapCost(s, mine[i], c.sign, contracts, sal, ai, fullPool)), 0) + (staff ? staffCost(s, staff) : 0);
    const overDev = s.dev ? (s.dev.budget - clausesTotal) < 10 : clausesTotal > 35;
    const mkNow = marketOf(s);
    const customOverCap = (() => {
      if (!s.equipo || !staff) return false;
      const engCost = mkNow.motores.find((e) => e.id === staff.motor)?.precio ?? 0;
      const jefeCost = mkNow.jefes.find((j) => j.nombre === staff.jefe)?.salario ?? 0;
      const tecCost = mkNow.tecnicos.find((t) => t.nombre === staff.tecnico)?.salario ?? 0;
      const drvCost = mine.reduce((acc, d, i) => {
        const ch = choices[i];
        const picked = ch.keep ? d : ([...pool, ...others].find((x) => x.abrev === ch.sign) ?? d);
        return acc + (sal[picked.abrev] ?? salaryFor(picked));
      }, 0);
      return engCost + jefeCost + tecCost + drvCost > mkNow.techo;
    })();
    const blocked = overDev || customOverCap;
    app().innerHTML = `<div style="padding-bottom:16px">
      <div class="panel"><div class="hd"><span class="t">Fin de la temporada ${y}</span><button id="back">${esc(etiquetaVolver)}</button></div><div class="bd">
        <div>🏆 Campeón: <b>${esc(rec.champion.nombre)}</b> (${esc(rec.champion.equipo)}, ${rec.champion.puntos} pts) · constructores: <b>${esc(rec.constructores.equipo)}</b></div>
        <div class="small" style="margin-top:4px">${esc(rec.mine.equipo)}: ${rec.mine.pos}.º de constructores · ${rec.mine.pilotos.map((p) => `${esc(p.nombre)} ${p.pos}.º`).join(" · ")}</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">Tus pilotos para ${y + 1}</span></div><div class="bd" style="padding:0">${mine.map(card).join("")}
        <div class="small dim" style="padding:6px 10px">Los pilotos deciden si aceptan según el nivel de tu coche, su academia y tus tanteos del paddock. Las estrellas libres o al acabar contrato piden una prima de fichaje; subir a un piloto de tu academia o equipo socio siempre acepta y cuesta 0 M. Los jóvenes progresan según su techo y su rendimiento en pista.</div>
      </div></div>
      ${academyPanel()}
      ${staffPanel()}
      ${winterPanel()}
      ${blocked ? `<div class="notice" style="margin:6px 10px"><div class="small redt">${customOverCap ? `⚠️ Superas el techo de gasto (${mkNow.techo} M) con salarios y motor.` : `⚠️ Las cláusulas (${clausesTotal.toFixed(1)} M) dejan el presupuesto de desarrollo por debajo del mínimo operativo (10 M).`}</div></div>` : ""}
      <div class="sticky-cta"><button class="red big-cta" id="go"${blocked ? " disabled" : ""}>Empezar la temporada ${y + 1}</button></div>
    </div>`;
    setBack(onBack);
    $("#back").onclick = onBack;
    document.querySelectorAll<HTMLElement>("[data-keep]").forEach((b) => (b.onclick = () => { choices[Number(b.dataset.keep)].keep = true; render(); }));
    document.querySelectorAll<HTMLElement>("[data-swap]").forEach((b) => (b.onclick = () => {
      const c = choices[Number(b.dataset.swap)];
      c.keep = false;
      c.sign = firstWilling((ab) => choices.some((o) => o !== c && !o.keep && o.sign === ab));
      render();
    }));
    document.querySelectorAll<HTMLSelectElement>("[data-sign]").forEach((el) => (el.onchange = () => { choices[Number(el.dataset.sign)].sign = el.value; render(); }));
    document.querySelectorAll<HTMLButtonElement>("[data-acad-drop]").forEach((b) => (b.onclick = () => {
      const ab = b.dataset.acadDrop!;
      if (academySponsors.has(ab)) academySponsors.delete(ab);
      else academyDrop.add(ab);
      render();
    }));
    const acadAdd = document.querySelector<HTMLButtonElement>("#acad-add");
    if (acadAdd) acadAdd.onclick = () => {
      const sel = document.querySelector<HTMLSelectElement>("#acad-pick");
      if (sel?.value) { academySponsors.add(sel.value); render(); }
    };
    document.querySelectorAll<HTMLSelectElement>("[data-staff]").forEach((el) => (el.onchange = () => { if (staff) { staff[el.dataset.staff as keyof StaffChoice] = el.value; render(); } }));
    document.querySelectorAll<HTMLButtonElement>("[data-wa]").forEach((b) => (b.onclick = () => { shiftVec(winter.aeroSplit, Number(b.dataset.wa), Number(b.dataset.d) * 0.1, 0); render(); }));
    document.querySelectorAll<HTMLButtonElement>("[data-wf]").forEach((b) => (b.onclick = () => { shiftVec(winter.factoryFocus, Number(b.dataset.wf), Number(b.dataset.d) * 0.1, 0.05); render(); }));
    $("#go").onclick = () => onDone(buildNextSeason(s, choices, {
      ...(staff ? { staff } : {}),
      winter,
      ...(academySponsors.size ? { academySponsors: [...academySponsors] } : {}),
      ...(academyDrop.size ? { academyDrop: [...academyDrop] } : {}),
    }));
    window.scrollTo(0, 0);
  };
  render();
}

/** Las temporadas anteriores, para la pantalla de temporada. */
export function historyPanel(s: SeasonState): string {
  const h = s.history ?? [];
  if (!h.length) return "";
  return `<div class="panel"><div class="hd"><span class="t">Temporadas anteriores</span></div><div class="bd" style="padding:0">
    <table class="tv"><tr><th>Año</th><th>Campeón</th><th>Constructores</th><th>Tú</th></tr>
    ${h.slice().reverse().map((r) => `<tr><td class="mono">${r.year}</td><td>${esc(r.champion.nombre)}</td><td>${esc(r.constructores.equipo)}</td><td class="mono">${r.mine.pos}.º</td></tr>`).join("")}
    </table></div></div>`;
}

/** Lo que pasó en el invierno antes de esta temporada (desarrollo y mercado). */
export function newsPanel(s: SeasonState): string {
  if (!s.news?.length || s.rounds.length) return "";
  return `<div class="panel"><div class="hd"><span class="t">Invierno y pretemporada ${yearOf(s)}</span></div><div class="bd small">${s.news.map((n) => `<div>${esc(n)}</div>`).join("")}</div></div>`;
}

/** Calendario de 2027 según la preferencia del jugador (corto: 9 GP; completo: 24 GP oficiales con 10 sprints). */
function calendar2027For(calPref: "corta" | "completa", seed: number): { calendar: string[]; formatos: Record<string, "normal" | "sprint">; fechas?: Record<string, string>; sprintIds: string[]; oficial: boolean } {
  if (calPref === "completa") {
    const calendar = [...CALENDARIO_2027.ids];
    const formatos = Object.fromEntries(calendar.map((id) => [id, CALENDARIO_2027.formatos[id]])) as Record<string, "normal" | "sprint">;
    const sprintIds = calendar.filter((id) => formatos[id] === "sprint");
    return { calendar, formatos, fechas: { ...CALENDARIO_2027.fechas }, sprintIds, oficial: true };
  }
  const calendar = [...CALENDARS.corta.ids];
  const spr = randomSprintsFor(calendar, 2027, seed);
  return { calendar, formatos: spr.formatos, sprintIds: spr.sprintIds, oficial: false };
}

/** Cuotas FIA ATR reales de cierre 2026 (70 % Mercedes → 120 % Cadillac). */
function atr2026Map(): Record<string, number> {
  return Object.fromEntries(ATR_2026.map((id, i) => [id, atrPercent(i, ATR_2026.length)]));
}

/**
 * Arranca una nueva carrera con equipo real desde el invierno técnico post-Abu Dhabi 2026:
 * parte de los coches reales de la 2.ª mitad de 2026 (`BASE_TEAMS_2027`), aplica el recorte aero de 2027 y
 * el desarrollo invernal con las cuotas ATR reales de 2026, manteniendo cerrada la parrilla oficial de 2027.
 */
export function buildInitial2027Season(playerTeam: string, seed: number, calPref: "corta" | "completa", winterPlan: WinterPlan = DEFAULT_WINTER): SeasonState {
  const atrByTeam = atr2026Map();
  const base27 = BASE_TEAMS_2027;
  const meanAgarre = base27.reduce((a, t) => a + t.agarre, 0) / base27.length;
  const meanPotencia = base27.reduce((a, t) => a + t.potencia, 0) / base27.length;
  const meanResistencia = base27.reduce((a, t) => a + t.resistencia, 0) / base27.length;
  const myFin = base27.find((t) => t.id === playerTeam) ?? base27[0];
  const ai = base27.filter((t) => t.id !== myFin.id);

  // Invierno técnico 2026→2027 en los rivales IA (parrilla 2027 cerrada: se conservan exactamente los pilotos oficiales)
  const lockedContracts = Object.fromEntries(base27.flatMap((t) => t.pilotos.map((d) => [d.abrev, 2029])));
  const out = offSeason({
    year: 2027, seed, final: base27, base: ai, meanAgarre, meanPotencia, atrByTeam,
    pool: [], contracts: lockedContracts, salaries: {}, mine: [],
  });
  const aiClosed: TeamDef[] = out.base.map((b) => {
    const orig = ai.find((t) => t.id === b.id)!;
    return { ...b, pilotos: orig.pilotos.map((d) => ({ ...d })) };
  });

  // Desarrollo invernal del equipo del jugador
  const myAtrW = atrByTeam[myFin.id] ?? 95;
  const wRes = developPlayerWinter(myFin, base27, myAtrW, winterPlan, seed, 2027, 1);
  const myNextCar: TeamDef = { ...wRes.team, pilotos: myFin.pilotos.map((d) => ({ ...d })) };

  const rawGrid = base27.map((t) => (t.id === myFin.id ? myNextCar : aiClosed.find((b) => b.id === t.id)!));
  const grid = normalizeGridScale(rawGrid, meanAgarre, meanPotencia, meanResistencia);

  const sec = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x * 0.98).toFixed(2).replace(".", ",")} s`;
  const winterNews: string[] = [
    `🏭 Invierno 2026 → 2027 (${myFin.nombre}, ATR ${myAtrW} %): túnel ${sec(wRes.summary.aero)}/vuelta, motor −${(wRes.summary.motor * 0.22).toFixed(2).replace(".", ",")} s/vuelta${wRes.summary.energiaCut > 0.004 ? `, eficiencia ERS +${Math.round(wRes.summary.energiaCut * 100)} %` : ""}${wRes.summary.fiabCut > 0.01 ? `, fiabilidad −${Math.round(wRes.summary.fiabCut * 100)} %` : ""}${wRes.summary.aireSucioCut > 0.004 ? `, estela −${Math.round(wRes.summary.aireSucioCut * 100)} %` : ""}.`,
    "⚖️ Reglamento 2027 en vigor: reparto 58 % ICE / 42 % ERS (420/300 kW), cosecha 375 kW, recorte de suelo/alerón trasero y carreras a 290 km.",
  ];
  const k = wRes.summary.concept;
  if (k >= 1.35) winterNews.push("🚀 El coche de 2027 nace muy fuerte: gran paso adelante en fábrica.");
  else if (k < 0.55) winterNews.push("😬 El concepto de 2027 ha costado más de lo esperado en el túnel.");

  const cal = calendar2027For(calPref, seed);
  const names = cal.sprintIds.map((id) => CIRCUITS[id]?.gp.replace("Gran Premio de ", "").replace("Gran Premio del ", "").replace(/ \(.*\)$/, "") ?? id);
  winterNews.push(`📅 Sprints 2027 (${cal.sprintIds.length}${cal.oficial ? ", calendario oficial" : " al azar"}): ${names.join(", ")}.`);

  const contracts = initialContracts(grid, 2027, seed);
  const salaries = Object.fromEntries(grid.flatMap((t) => t.pilotos.map((d) => [d.abrev, salaryFor(d)])));
  const taken = new Set(grid.flatMap((t) => t.pilotos.map((d) => d.abrev)));
  const pool = MARKET_2027.pilotos.filter((p) => !taken.has(p.abrev)).map((p) => publicDriver(MARKET_2027, base27, p.abrev));

  return {
    v: 1,
    playerTeam: myFin.id,
    seed,
    round: 0,
    weekend: null,
    rounds: [],
    year: 2027,
    calendar: cal.calendar,
    formatos: cal.formatos,
    ...(cal.fechas ? { fechas: cal.fechas } : {}),
    grid,
    atrOrder: [...ATR_2026],
    contracts,
    salaries,
    pool,
    news: winterNews,
  };
}

/**
 * Arranca una nueva carrera en modo «crear equipo» en 2027: los 11 rivales vienen del invierno técnico 2026→2027
 * y el equipo nuevo del jugador entra con la cuota ATR más alta (12.º).
 */
export function buildInitial2027CustomSeason(spec: CustomTeam, seed: number, calPref: "corta" | "completa"): SeasonState {
  const atrByTeam = atr2026Map();
  const base27 = BASE_TEAMS_2027;
  const meanAgarre = base27.reduce((a, t) => a + t.agarre, 0) / base27.length;
  const meanPotencia = base27.reduce((a, t) => a + t.potencia, 0) / base27.length;
  const meanResistencia = base27.reduce((a, t) => a + t.resistencia, 0) / base27.length;
  const lockedContracts = Object.fromEntries(base27.flatMap((t) => t.pilotos.map((d) => [d.abrev, 2029])));
  const out = offSeason({
    year: 2027, seed, final: base27, base: base27, meanAgarre, meanPotencia, atrByTeam,
    pool: [], contracts: lockedContracts, salaries: {}, mine: [],
  });
  const aiClosed = normalizeGridScale(
    out.base.map((b) => {
      const orig = base27.find((t) => t.id === b.id)!;
      return { ...b, pilotos: orig.pilotos.map((d) => ({ ...d })) };
    }),
    meanAgarre,
    meanPotencia,
    meanResistencia,
  );
  const cal = calendar2027For(calPref, seed);
  const taken = new Set([...aiClosed.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...spec.pilotos]);
  const contracts = {
    ...initialContracts(aiClosed, 2027, seed),
    ...Object.fromEntries(spec.pilotos.map((a) => [a, 2028])),
  };
  const myDrivers = MARKET_2027.pilotos.filter((p) => spec.pilotos.includes(p.abrev)).map((p) => publicDriver(MARKET_2027, base27, p.abrev));
  const salaries = Object.fromEntries(
    [...aiClosed.flatMap((t) => t.pilotos), ...myDrivers].map((d) => [d.abrev, MARKET_2027.pilotos.find((p) => p.abrev === d.abrev)?.salario ?? salaryFor(d)]),
  );
  const pool = MARKET_2027.pilotos.filter((p) => !taken.has(p.abrev)).map((p) => publicDriver(MARKET_2027, base27, p.abrev));
  return {
    v: 1,
    playerTeam: PLAYER_TEAM_ID,
    seed,
    trueSeed: seed,
    round: 0,
    weekend: null,
    rounds: [],
    year: 2027,
    calendar: cal.calendar,
    formatos: cal.formatos,
    ...(cal.fechas ? { fechas: cal.fechas } : {}),
    equipo: spec,
    grid: aiClosed,
    atrOrder: [...ATR_2026, PLAYER_TEAM_ID],
    contracts,
    salaries,
    pool,
    news: [
      `🏁 Tu escudería ${spec.nombre} debuta en la temporada 2027 con reglamento 58/42 ICE/ERS, gama Pirelli C1–C6 y carreras de 290 km.`,
    ],
  };
}

/**
 * Pantalla de invierno técnico inicial (post-Abu Dhabi 2026 → 2027) para partidas con equipo real:
 * sin mercado de pilotos (parrilla 2027 cerrada); el jugador reparte túnel de viento y enfoque de fábrica
 * con la cuota FIA ATR real que obtuvo su equipo al cierre de 2026.
 */
export function initialWinter2027Screen(
  teamId: string,
  seed: number,
  calPref: "corta" | "completa",
  onDone: (next: SeasonState) => void,
  onBack: () => void,
) {
  const base27 = BASE_TEAMS_2027;
  const myFin = base27.find((t) => t.id === teamId) ?? base27[0];
  const pos26 = ATR_2026.indexOf(myFin.id) + 1;
  const myAtrW = atrPercent(Math.max(0, pos26 - 1), ATR_2026.length);
  const topPot = Math.max(...base27.map((t) => t.potencia));
  const aduoK = aduoMult(myFin.potencia, topPot, isWorks(myFin));
  const winter: WinterPlan = {
    aeroSplit: [...DEFAULT_WINTER.aeroSplit],
    factoryFocus: [...DEFAULT_WINTER.factoryFocus],
  };
  const pctW = (x: number) => `${Math.round(x * 100)} %`;
  const fmtC = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2).replace(".", ",")}`;
  const shiftVec = (arr: number[], i: number, delta: number, minV = 0) => {
    const take = Math.max(minV - arr[i], Math.min(delta, 1 - minV * (arr.length - 1) - arr[i]));
    if (Math.abs(take) < 1e-6) return;
    arr[i] += take;
    const others = arr.map((x, k) => (k === i ? 0 : Math.max(0, x - minV)));
    const sum = others.reduce((x, y) => x + y, 0);
    for (let k = 0; k < arr.length; k++) if (k !== i) arr[k] = sum > 1e-9 ? Math.max(minV, arr[k] - (take * others[k]) / sum) : (1 - arr[i]) / (arr.length - 1);
    const tot = arr.reduce((x, y) => x + y, 0);
    for (let k = 0; k < arr.length; k++) arr[k] = Math.round((arr[k] / tot) * 1000) / 1000;
  };
  const FACT_AREAS = [
    { name: "Chasis, estela y neumáticos", what: `agarre base, aire sucio (×${(myFin.aireSucio ?? 1).toFixed(2).replace(".", ",")}) y desgaste (×${myFin.desgaste.toFixed(2).replace(".", ",")})` },
    { name: "Unidad de potencia y ERS", what: `ICE ${fmtC(myFin.potencia)} / ERS ${fmtC(myFin.potenciaErs ?? myFin.potencia)} y eficiencia carrera (×${(myFin.energia ?? 1).toFixed(2).replace(".", ",")})${aduoK > 1.01 ? ` · ADUO ×${aduoK.toFixed(2).replace(".", ",")}` : ""}` },
    { name: "Fiabilidad", what: `reducir averías (actual ×${myFin.fiabilidad.toFixed(2).replace(".", ",")})` },
  ];
  const cv = myFin.curvas ?? [0, 0, 0];

  const render = () => {
    app().innerHTML = `<div style="padding-bottom:16px">
      <div class="panel"><div class="hd"><span class="t">Post-Abu Dabi 2026 · Invierno hacia 2027</span><button id="back">Volver</button></div><div class="bd">
        <div><b class="up">${esc(myFin.nombre)}</b> <span class="small dim">· ${pos26}.º en Constructores 2026 · cuota FIA ATR <b>${myAtrW} %</b></span></div>
        <div class="small" style="margin-top:4px">Pilotos confirmados 2027: <b>${myFin.pilotos.map((p) => esc(p.nombre)).join(" · ")}</b> <span class="dim">(parrilla cerrada; el mercado se abre al acabar 2027)</span>.</div>
        <div class="small dim" style="margin-top:6px">Reglamento 2027: reparto de potencia 58 % ICE / 42 % ERS (420/300 kW), cosecha 375 kW, recorte en borde del suelo y alerón trasero (más exigente en curva rápida) y carreras a 290 km.</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">Plan de desarrollo de invierno (2026 → 2027)</span><span class="small">ATR ${myAtrW} %</span></div><div class="bd">
        <div class="small dim" style="margin-bottom:6px">Base real al cierre de 2026: agarre ${fmtC(myFin.agarre)} (lenta ${fmtC(cv[0])} · media ${fmtC(cv[1])} · rápida ${fmtC(cv[2])}) · drag ${fmtC(myFin.resistencia)} % · ICE ${fmtC(myFin.potencia)} · ERS ${fmtC(myFin.potenciaErs ?? myFin.potencia)}.</div>
        <div class="small" style="font-weight:700;margin:6px 0 4px">Túnel de viento invernal</div>
        ${AERO_BANDS.map((b, i) => `<div class="tunrow"><div><b>${b.name}</b> <span class="mono">${pctW(winter.aeroSplit[i])}</span><br><span class="small dim">${b.what}</span></div>
          <div class="seg"><button data-wa="${i}" data-d="-1"${winter.aeroSplit[i] > 0.001 ? "" : " disabled"}>−</button><button data-wa="${i}" data-d="1"${winter.aeroSplit[i] < 0.999 ? "" : " disabled"}>+</button></div></div>`).join("")}
        <div class="small" style="font-weight:700;margin:8px 0 4px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">Enfoque de fábrica en invierno</div>
        ${FACT_AREAS.map((f, i) => `<div class="tunrow"><div><b>${f.name}</b> <span class="mono">${pctW(winter.factoryFocus[i])}</span><br><span class="small dim">${f.what}</span></div>
          <div class="seg"><button data-wf="${i}" data-d="-1"${winter.factoryFocus[i] > 0.051 ? "" : " disabled"}>−</button><button data-wf="${i}" data-d="1"${winter.factoryFocus[i] < 0.899 ? "" : " disabled"}>+</button></div></div>`).join("")}
      </div></div>
      <div class="sticky-cta"><button class="red big-cta" id="go">Construir coche 2027 y empezar</button></div>
    </div>`;
    setBack(onBack);
    $("#back").onclick = onBack;
    document.querySelectorAll<HTMLButtonElement>("[data-wa]").forEach((b) => (b.onclick = () => { shiftVec(winter.aeroSplit, Number(b.dataset.wa), Number(b.dataset.d) * 0.1, 0); render(); }));
    document.querySelectorAll<HTMLButtonElement>("[data-wf]").forEach((b) => (b.onclick = () => { shiftVec(winter.factoryFocus, Number(b.dataset.wf), Number(b.dataset.d) * 0.1, 0.05); render(); }));
    $("#go").onclick = () => onDone(buildInitial2027Season(myFin.id, seed, calPref, winter));
    window.scrollTo(0, 0);
  };
  render();
}

// --------------------------------------------------------------- a mitad de temporada
/** Los asientos de la última carrera (o de la próxima), con quién los lleva. */
function seatsAt(s: SeasonState, round: number): SeatNow[] {
  const teams = gridOf(s, round).teams;
  const out: SeatNow[] = [];
  let id = 0;
  for (const t of teams) {
    const first = id;
    t.pilotos.forEach((d, k) => out.push({ seat: id++, d, teamId: t.id, team: t.nombre, player: t.id === s.playerTeam, mate: first + (k === 0 ? 1 : 0) }));
  }
  return out;
}

/** Puntos de cada asiento esta temporada. */
function seatPointsOf(s: SeasonState): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of s.rounds) {
    for (const [id, p] of pointsFor(r.race, r.raceTable ?? RACE_POINTS)) m.set(id, (m.get(id) ?? 0) + p);
    for (const [id, p] of pointsFor(r.sprint, r.sprintTable ?? SPRINT_POINTS)) m.set(id, (m.get(id) ?? 0) + p);
  }
  return m;
}

/** Tras una carrera: lesiones y destituciones para la próxima (las guarda en la temporada). Devuelve las noticias. */
export function applyMidSeason(s: SeasonState): string[] {
  const last = s.rounds[s.rounds.length - 1];
  if (!last?.race) return [];
  const seats = seatsAt(s, s.round - 1);
  const taken = new Set(seatsAt(s, s.round).map((x) => x.d.abrev));
  for (const x of s.swaps ?? []) if (x.round >= s.round) taken.add(x.out.abrev);
  const reserves: Record<string, string[]> = {};
  for (const p of MARKET.pilotos) if (p.rol === "reserva" && p.equipo) (reserves[p.equipo] ??= []).push(p.abrev);
  const out = midSeason({
    next: s.round, rounds: calendarOf(s).length, year: yearOf(s), seed: s.seed, seats,
    race: last.race.map((r) => ({ seat: r.id, status: r.status, reason: r.reason })), points: seatPointsOf(s),
    pool: poolOf(s, taken), reserves, swaps: s.swaps ?? [],
  });
  if (out.swaps.length) {
    s.swaps = [...(s.swaps ?? []), ...out.swaps];
    s.pool = out.pool;
    syncMine(s);
  }
  return out.news;
}

/** «Crear equipo»: tus pilotos de ahora en el equipo que fichaste (para la temporada siguiente). */
function syncMine(s: SeasonState) {
  if (!s.equipo) return;
  // el sustituto de un lesionado no es un fichaje: el lesionado sigue siendo tuyo (si no, su equipo de antes lo
  // recuperaría en la parrilla mientras está de baja, y su reserva desaparecería)
  const owners = seatOwners(s, s.round);
  const mine = seatsAt(s, s.round).filter((x) => x.player).map((x) => { const o = owners.get(x.seat); return o?.hurt ? o.owner : x.d; });
  s.equipo = { ...s.equipo, pilotos: mine.map((d) => d.abrev) };
  if (s.misPilotos) s.misPilotos = mine.map((d) => s.misPilotos!.find((m) => m.abrev === d.abrev) ?? d);
}

/** Lo que cuesta cambiar a uno de tus pilotos a mitad de temporada (cláusula saliente + cláusula entrante + prima + academia). */
function midSwapCost(s: SeasonState, out: DriverDef, inn: DriverDef, fromTeamId: string | null): number {
  const y = yearOf(s);
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const contracts = s.contracts ?? {};
  const sal = s.salaries ?? {};
  const mk = (d: DriverDef) => marketOf(s).pilotos.find((p) => p.abrev === d.abrev)?.salario ?? salaryFor(d);
  let c = clauseFor(sal[out.abrev] ?? mk(out), contracts[out.abrev] ?? y, y);
  const sc = signingCost({
    driver: inn,
    targetTeamId: myId,
    currentTeamId: fromTeamId,
    salary: sal[inn.abrev] ?? mk(inn),
    contractUntil: contracts[inn.abrev] ?? y,
    year: y,
    tanteo: tanteosVivos(s.paddock?.rumores).get(inn.nombre),
  });
  c += sc.total;
  return Math.round(c * 10) / 10;
}

/** Hoja para cambiar a uno de tus pilotos entre carreras: un libre, uno de la F2 o uno de otro equipo (con filtro de interés y prima). */
export function swapSheet(s: SeasonState, onDone: (news: string) => void) {
  const seats = seatsAt(s, s.round);
  const teamsNow = gridOf(s, s.round).teams;
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const myRank = carRank(teamsNow, myId);
  const mine = seats.filter((x) => x.player);
  const taken = new Set(seats.map((x) => x.d.abrev));
  const pool = poolOf(s, taken).sort((a, b) => rating(b) - rating(a)).slice(0, 20);
  const others = seats.filter((x) => !x.player).sort((a, b) => rating(b.d) - rating(a.d));
  const tanteos = tanteosVivos(s.paddock?.rumores);
  const left = s.dev ? devLeft(s.dev) : 0;
  const willOf = (d: DriverDef, t: SeatNow | null) => driverWillingness({
    driver: d,
    targetTeamId: myId,
    targetCarRank: myRank,
    totalTeams: teamsNow.length,
    currentTeamId: t?.teamId ?? null,
    currentCarRank: t ? carRank(teamsNow, t.teamId) : undefined,
    year: yearOf(s),
    tanteo: tanteos.get(d.nombre),
    contractEnds: false,
    academyTeamName: acadNameOf(s, d.academia),
  });
  const options = () => [...pool.map((d) => ({ d, team: null as SeatNow | null })), ...others.map((x) => ({ d: x.d, team: x }))]
    .map((o) => ({ ...o, w: willOf(o.d, o.team) }))
    .sort((a, b) => (a.w.willing === b.w.willing ? 0 : a.w.willing ? -1 : 1));
  let pick = 0, inAb = options().find((x) => x.w.willing)?.d.abrev ?? pool[0]?.abrev ?? "";
  const body = () => {
    const opts = options();
    const o = opts.find((x) => x.d.abrev === inAb) ?? opts[0];
    const cost = o ? midSwapCost(s, mine[pick].d, o.d, o.team?.teamId ?? null) : 0;
    const canSign = !!o && o.w.willing && cost <= left;
    return `<div class="row"><b class="up grow">Cambiar un piloto</b><span class="small dim">desde la próxima carrera</span></div>
      <div class="seg">${mine.map((x, i) => `<button data-who="${i}" class="${i === pick ? "on" : ""}">${esc(x.d.nombre)}</button>`).join("")}</div>
      <select id="swin" style="width:100%">${opts.map((x) => {
        const proj = projectionLabel(x.d, yearOf(s), s.seed);
        const aff = academyAffinity(x.d, myId);
        const acadStr = aff === "propia" ? " · 🎓 Tu academia" : aff === "socia" ? " · 🎓 Socio" : "";
        return `<option value="${x.d.abrev}"${x.d.abrev === inAb ? " selected" : ""}${x.w.willing ? "" : " disabled"}>${esc(x.d.nombre)} · ${ageOf(x.d, yearOf(s))}a · rit ${x.d.ritmo} · ${esc(proj.label)}${acadStr} · ${x.team ? esc(x.team.team) : x.d.serie ? esc(x.d.serie) : "libre"}${!x.w.willing ? ` — No interesado (${esc(x.w.reason)})` : ""}</option>`;
      }).join("")}</select>
      <div class="small" style="margin:6px 0">Cuesta <b>${cost} M</b> del presupuesto de desarrollo (quedan ${left} M): romper el contrato de ${esc(mine[pick].d.nombre)}${o?.team ? ` y fichar a ${esc(o.d.nombre)} de ${esc(o.team.team)}, que pondrá a otro` : ""}.${o && !o.w.willing ? ` <span class="redt">${esc(o.w.reason)}.</span>` : ""}</div>
      <div class="btnrow" style="padding:0"><button data-close>Cancelar</button><button class="red" id="swok" ${canSign ? "" : "disabled"}>Cambiar</button></div>`;
  };
  const { el, close } = sheet(`<div id="swb">${body()}</div>`);
  const wire = () => {
    el.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => (b.onclick = () => close()));
    el.querySelectorAll<HTMLElement>("[data-who]").forEach((b) => (b.onclick = () => { pick = Number(b.dataset.who); redraw(); }));
    el.querySelector<HTMLSelectElement>("#swin")!.onchange = (e) => { inAb = (e.target as HTMLSelectElement).value; redraw(); };
    const ok = el.querySelector<HTMLButtonElement>("#swok");
    if (ok) ok.onclick = () => {
      const o = options().find((x) => x.d.abrev === inAb)!;
      if (!o.w.willing) return;
      const out = mine[pick];
      const cost = midSwapCost(s, out.d, o.d, o.team?.teamId ?? null);
      if (s.dev) s.dev.budget = Math.round((s.dev.budget - cost) * 10) / 10;
      let rest = poolOf(s, taken).filter((d) => d.abrev !== o.d.abrev);
      const swaps: SeatSwap[] = [{ round: s.round, seat: out.seat, in: o.d, out: out.d, why: "fichaje" }];
      let txt = `✍️ Fichas a ${o.d.nombre}${o.team ? ` de ${o.team.team}` : ""} en lugar de ${out.d.nombre} (${cost} M).`;
      if (o.team) {
        // su equipo pone al mejor libre que quede
        const sub = rest.sort((a, b) => rating(b) - rating(a))[0];
        if (sub) { swaps.push({ round: s.round, seat: o.team.seat, in: sub, out: o.d, why: "sustituto" }); rest = rest.filter((d) => d !== sub); txt += ` ${o.team.team} sube a ${sub.nombre}.`; }
      }
      rest.push(out.d);
      s.swaps = [...(s.swaps ?? []), ...swaps];
      s.pool = rest;
      if (s.contracts) s.contracts[o.d.abrev] = Math.max(s.contracts[o.d.abrev] ?? 0, yearOf(s));
      if (s.salaries) s.salaries[o.d.abrev] = salaryFor(o.d);
      syncMine(s);
      close();
      onDone(txt);
    };
  };
  const redraw = () => { el.querySelector("#swb")!.innerHTML = body(); wire(); };
  wire();
}

/** Los cambios de piloto de esta temporada, para la pantalla de temporada. */
export function swapsPanel(s: SeasonState): string {
  const sw = s.swaps ?? [];
  if (!sw.length) return "";
  const cal = calendarOf(s);
  return `<div class="panel"><div class="hd"><span class="t">Cambios de pilotos</span></div><div class="bd small">${sw.map((x) => `<div>R${x.round + 1} · ${esc(x.in.nombre)} por ${esc(x.out.nombre)} <span class="dim">(${esc(x.why)}${x.round >= s.round && x.round < cal.length ? ", próxima" : ""})</span></div>`).join("")}</div></div>`;
}
