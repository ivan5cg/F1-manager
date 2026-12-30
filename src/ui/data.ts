import teamsJson from "../../data/equipos-2026.json";
import teams2027Json from "../../data/equipos-2027.json";
import cal from "../../data/calendario.json";
import silverstone from "../../data/circuitos/silverstone.json";
import spa from "../../data/circuitos/spa.json";
import monza from "../../data/circuitos/monza.json";
import interlagos from "../../data/circuitos/interlagos.json";
import suzuka from "../../data/circuitos/suzuka.json";
import monaco from "../../data/circuitos/monaco.json";
import singapur from "../../data/circuitos/singapur.json";
import bahrein from "../../data/circuitos/bahrein.json";
import sepang from "../../data/circuitos/sepang.json";
import melbourne from "../../data/circuitos/melbourne.json";
import shanghai from "../../data/circuitos/shanghai.json";
import miami from "../../data/circuitos/miami.json";
import montreal from "../../data/circuitos/montreal.json";
import barcelona from "../../data/circuitos/barcelona.json";
import spielberg from "../../data/circuitos/spielberg.json";
import hungaroring from "../../data/circuitos/hungaroring.json";
import zandvoort from "../../data/circuitos/zandvoort.json";
import madrid from "../../data/circuitos/madrid.json";
import baku from "../../data/circuitos/baku.json";
import austin from "../../data/circuitos/austin.json";
import mexico from "../../data/circuitos/mexico.json";
import lasvegas from "../../data/circuitos/lasvegas.json";
import lusail from "../../data/circuitos/lusail.json";
import yasmarina from "../../data/circuitos/yasmarina.json";
import jeddah from "../../data/circuitos/jeddah.json";
import portimao from "../../data/circuitos/portimao.json";
import estambul from "../../data/circuitos/estambul.json";
import imola from "../../data/circuitos/imola.json";
import nurburgring from "../../data/circuitos/nurburgring.json";
import mugello from "../../data/circuitos/mugello.json";
import fuji from "../../data/circuitos/fuji.json";
import market from "../../data/mercado-2026.json";
import { buildTrack, Track } from "../sim/track";
import type { TeamDef, DriverDef } from "../sim/session";
import { buildGrid, GridChange, Market, PLAYER_TEAM_ID, costOf, rivalTechMult, trueTech } from "../sim/market";
import { applyDev, applyGridDev, rivalDevAt, AtrPlan, atrAt, atrCarOrder, atrMidRound, atrOrderByPoints, aeroPkgCount, aeroPkgRound, aeroPeriodLen, aeroPeriodOf, makeAeroPkg, conDinero, newDev, devLeft, carLevel, catchUpMult, aduoMult, isWorks } from "../sim/development";
import { type SeasonState, type SeatSwap, personId, teamStandings } from "../sim/season";
import { DINERO_K_INVIERNO, DINERO_TEMPORADA, asientosDe, cuentas, desvioDinero, focoEn, mediaCarrera, multDinero, nuevaEco, type Apunte } from "../sim/economia";
import { clamp } from "../sim/rng";
import { aplicarEfectosPaddockAEquipos } from "../sim/encuentros";

/** Los 11 equipos reales de 2026 (compatibilidad con partidas guardadas de 2026 y escenarios). */
export const BASE_TEAMS = teamsJson.equipos as unknown as TeamDef[];
/** Los 11 equipos reales de 2027 con rendimiento de cierre de 2026 (base del arranque post-Abu Dhabi 2026). */
export const BASE_TEAMS_2027 = teams2027Json.equipos as unknown as TeamDef[];
/** Clasificación final real de constructores 2026 (fija las cuotas FIA ATR para el invierno 2026→2027). */
export const ATR_2026: string[] = teams2027Json.atr2026;
export const MARKET = market as unknown as Market;
/** Mercado adaptado a 2027: motores con ICE/ERS de cierre 2026 y alineación 2027 (Câmara titular en Haas, Ocon libre). */
export const MARKET_2027: Market = (() => {
  const byMotor = new Map<string, TeamDef>();
  for (const t of BASE_TEAMS_2027) if (!byMotor.has(t.motor)) byMotor.set(t.motor, t);
  const titulares27 = new Map<string, string>();
  for (const t of BASE_TEAMS_2027) for (const d of t.pilotos) titulares27.set(d.abrev, t.id);
  const pilotos = MARKET.pilotos.map((p) => {
    const eq27 = titulares27.get(p.abrev);
    if (eq27) return { ...p, equipo: eq27, rol: "titular" as const };
    if (p.rol === "titular") return { ...p, equipo: null, rol: "libre" as const };
    return p;
  });
  const motores = MARKET.motores.map((e) => {
    const ref = byMotor.get(e.nombre);
    if (!ref) return e;
    return { ...e, potencia: ref.potencia, ...(ref.potenciaErs !== undefined ? { potenciaErs: ref.potenciaErs } : {}) };
  });
  return { ...MARKET, pilotos, motores };
})();
export const baseTeamsOf = (s?: { year?: number } | null): TeamDef[] => ((s?.year ?? 2026) >= 2027 ? BASE_TEAMS_2027 : BASE_TEAMS);
export const marketOf = (s?: { year?: number } | null): Market => ((s?.year ?? 2026) >= 2027 ? MARKET_2027 : MARKET);
/** Parrilla de la temporada en curso: la real, o la que sale de tus fichajes (cambia con el desarrollo). */
export let TEAMS: TeamDef[] = BASE_TEAMS;
/** Quién ha tenido que cubrir a quién por tus fichajes. */
export let GRID_CHANGES: GridChange[] = [];
export const CIRCUITS: Record<string, any> = {
  silverstone, spa, monza, interlagos, suzuka, monaco, singapur, bahrein, sepang, melbourne, shanghai, miami, montreal, barcelona, spielberg, hungaroring, zandvoort, madrid, baku, austin, mexico, lasvegas, lusail, yasmarina,
  jeddah, portimao, estambul, imola, nurburgring, mugello, fuji,
};
/** Calendario corto (el de siempre, 9 carreras): el de las temporadas nuevas si no se elige el completo. */
export const ROUNDS: string[] = cal.rondas;
type CalEntry = string | { id: string; formato?: "normal" | "sprint" };
/** Los dos calendarios: ids en orden y el formato de los que no corren con el de su circuito. */
export const CALENDARS: Record<"corta" | "completa", { ids: string[]; formatos: Record<string, "normal" | "sprint"> }> = {
  corta: { ids: cal.rondas, formatos: {} },
  completa: {
    ids: (cal.completa as CalEntry[]).map((e) => (typeof e === "string" ? e : e.id)),
    formatos: Object.fromEntries((cal.completa as CalEntry[]).filter((e): e is { id: string; formato: "normal" | "sprint" } => typeof e !== "string" && !!e.formato).map((e) => [e.id, e.formato])),
  },
};
/** El calendario oficial de 2027 (24 carreras, 10 sprints, con sus fechas): lo usan las partidas de calendario completo. */
export const CALENDARIO_2027: { ids: string[]; formatos: Record<string, "normal" | "sprint">; fechas: Record<string, string> } = {
  ids: cal.completa2027.map((e) => e.id),
  formatos: Object.fromEntries(cal.completa2027.map((e) => [e.id, e.formato as "normal" | "sprint"])),
  fechas: Object.fromEntries(cal.completa2027.map((e) => [e.id, e.fecha])),
};
/**
 * Calendario de una temporada: las empezadas antes de ampliar el calendario siguen con el suyo (las primeras, de 4
 * carreras). Se quitan los circuitos que ya no están en el juego (Sierra Norte, el ficticio de las primeras versiones).
 */
export function calendarOf(s: { calendar?: string[] } | null | undefined): string[] {
  return (s?.calendar ?? (s ? cal.rondasV1 : cal.rondas)).filter((id) => id in CIRCUITS);
}
/** Datos de un circuito tal como corre en esa temporada (el formato puede no ser el suyo). */
export function circuitOf(s: { formatos?: Record<string, string>; fechas?: Record<string, string> } | null | undefined, id: string): any {
  const def = CIRCUITS[id];
  const f = s?.formatos?.[id];
  const fecha = s?.fechas?.[id];
  if ((!f || f === def.formato) && !fecha) return def;
  return { ...def, ...(f ? { formato: f } : {}), ...(fecha ? { fecha } : {}) };
}
/** Cuánto de una temporada de evoluciones se ha hecho tras `round` rondas: la temporada corta tiene 8 rondas de
 *  evoluciones y una larga reparte las mismas entre todas sus carreras. */
export function devRounds(s: { calendar?: string[] } | null | undefined, round: number): number {
  const n = calendarOf(s).length;
  return n > 9 ? (round * 8) / (n - 1) : round;
}

export let DRIVERS: { id: number; d: DriverDef; team: TeamDef }[] = [];
function setTeams(teams: TeamDef[]) {
  TEAMS = teams;
  const ds: typeof DRIVERS = [];
  let id = 0;
  for (const t of teams) for (const d of t.pilotos) ds.push({ id: id++, d, team: t });
  DRIVERS = ds;
}
setTeams(BASE_TEAMS);

/** Modo escenario: la parrilla de aquel año sustituye a la de la partida mientras se juega (al salir, useSeason). */
export function useGrid(teams: TeamDef[]) {
  CUR = null;
  GRID_CHANGES = [];
  setTeams(teams);
}

/** Parrilla de una temporada tras `round` carreras. */
export function gridOf(s: SeasonState | null, round = s?.round ?? 0): { teams: TeamDef[]; changes: GridChange[] } {
  if (!s) return { teams: BASE_TEAMS, changes: [] };
  const g = gridBase(s, round);
  let teams = s.swaps?.length ? applySwaps(g.teams, s.swaps, round) : g.teams;
  // bonus de fiabilidad por rodaje en el test de pretemporada de Barcelona
  const fb = s.preseason?.fiabBonus;
  if (fb && fb > 0) {
    const myId = myTeamId(s);
    teams = teams.map((t) => (t.id === myId ? { ...t, fiabilidad: Math.round(t.fiabilidad * (1 - fb) * 1000) / 1000 } : t));
  }
  // efectos vivos del paddock (ajuste técnico y directivas FIA)
  teams = aplicarEfectosPaddockAEquipos(s, teams, round);
  // la librea retocada en la presentación del coche (equipos reales): solo cambia cómo se dibuja
  if (s.libreaPropia && !s.equipo) {
    const myId = myTeamId(s);
    const lv = s.libreaPropia;
    teams = teams.map((t) => (t.id === myId ? { ...t, librea: lv } : t));
  }
  return { ...g, teams };
}

/** Cambios de piloto a mitad de temporada hasta esa ronda: el asiento (id del coche) pasa a llevarlo otro. */
function applySwaps(teams: TeamDef[], swaps: SeatSwap[], round: number): TeamDef[] {
  const out = teams.map((t) => ({ ...t, pilotos: [...t.pilotos] }));
  for (const x of swaps) {
    if (x.round > round) continue;
    let id = 0;
    for (const t of out) for (let k = 0; k < t.pilotos.length; k++, id++) if (id === x.seat) t.pilotos[k] = x.in;
  }
  return out;
}

/** Quién es un piloto del mundial (id de asiento o, si ya no corre, 1000 + el cambio en el que salió). */
export function who(s: SeasonState | null, id: number): { id: number; d: DriverDef; team: TeamDef } {
  if (id < 1000 || !s?.swaps) return DRIVERS[id];
  const x = s.swaps[id - 1000];
  return { id, d: x.out, team: DRIVERS[x.seat].team };
}

/** Quién llevaba un asiento en una ronda (índice, 0 la primera). */
export function whoAt(s: SeasonState | null, round: number, seat: number): { id: number; d: DriverDef; team: TeamDef } {
  return s ? who(s, personId(s, round, seat)) : DRIVERS[seat];
}

function gridBase(s: SeasonState, round: number): { teams: TeamDef[]; changes: GridChange[] } {
  const calLen = calendarOf(s).length;
  const r = Math.min(round, calLen - 1);
  // temporadas siguientes: los equipos tal como empiezan ese año (career.ts)
  const base = s.grid ?? baseTeamsOf(s);
  if (!s.equipo) {
    // equipo real: con desarrollo por piezas, el tuyo evoluciona con lo que pidas y los rivales con curvas ATR + paquetes
    if (!s.dev) return { teams: base, changes: [] };
    return { teams: applyGridDev(base, s.seed, r, calLen, s.playerTeam, s.dev, atrPlan(s)), changes: [] };
  }
  const mkt = marketOf(s);
  const g = buildGrid(base, mkt, s.equipo, s.trueSeed ?? s.seed, s.dev ? r : devRounds(s, r), !!s.dev, s.grid ? { agarre: s.carry ?? 0, extra: s.misPilotos, ...(s.carryCoche ? { coche: s.carryCoche } : {}) } : undefined, s.dev ? calLen : undefined, s.dev ? atrPlan(s) : undefined);
  const topPot = Math.max(...g.teams.map((t) => t.potencia));
  if (s.dev) g.teams = g.teams.map((t) => (t.id === PLAYER_TEAM_ID ? applyDev(t, s.dev, r, topPot) : t));
  return g;
}

/** Id de tu equipo en la parrilla (en «crear equipo», el del equipo propio). */
export const myTeamId = (s: SeasonState) => (s.equipo ? PLAYER_TEAM_ID : s.playerTeam);

/**
 * Reparto ATR de la temporada (development.ts): empieza con la clasificación de constructores del año anterior (en
 * la primera, por nivel del coche, y en «crear equipo» tu equipo nuevo el último) y se revisa con la clasificación
 * tras ~el 45 % del calendario, en cuanto se han corrido esas carreras.
 */
export function atrPlan(s: SeasonState): AtrPlan {
  const base = s.grid ?? baseTeamsOf(s);
  const start = s.atrOrder?.length ? s.atrOrder : atrCarOrder(base, s.equipo ? [PLAYER_TEAM_ID] : []);
  const mid = atrMidRound(calendarOf(s).length);
  const v2 = { ...(s.dev?.aero ? { v2: true } : {}), ...(s.dev?.eco ? { dinero: (id: string, hasta: number) => dineroRinde(s, id, Math.max(0, hasta - aeroPeriodLen(calendarOf(s).length)), hasta) } : {}) };
  if (mid === null || s.rounds.length < mid) return { start, ...v2 };
  // los asientos van en el orden de la parrilla (en «crear equipo», el tuyo al final)
  const seats = (s.equipo ? [...base, { ...base[0], id: PLAYER_TEAM_ID, pilotos: s.equipo.pilotos.map(() => base[0].pilotos[0]) }] : base) as TeamDef[];
  const pts = new Map(teamStandings({ ...s, rounds: s.rounds.slice(0, mid) }, seats).map((x) => [x.team.id, x.points]));
  return { start, mid: { round: mid, order: atrOrderByPoints(pts, start) }, ...v2 };
}

/** Los equipos por lo que se esperaba de su coche al empezar el año (en «crear equipo», el tuyo donde acabó; el primer año, el último). */
function ordenEsperado(s: SeasonState): string[] {
  const o = (s.grid ?? baseTeamsOf(s)).slice().sort((a, b) => carLevel(b) - carLevel(a)).map((t) => t.id);
  if (!s.equipo) return o;
  const i = s.atrOrder?.indexOf(PLAYER_TEAM_ID) ?? -1;
  o.splice(i < 0 ? o.length : i, 0, PLAYER_TEAM_ID);
  return o;
}
/** Las cuentas de todos los equipos en lo que va de temporada (economia.ts). */
export function cuentasDe(s: SeasonState): Map<string, Apunte[]> {
  const base = s.grid ?? baseTeamsOf(s);
  const asientos = [...asientosDe(base), ...(s.equipo ? s.equipo.pilotos.map(() => PLAYER_TEAM_ID) : [])];
  return cuentas(s.rounds.map((r) => r.race), asientos, ordenEsperado(s), calendarOf(s).length, { equipo: myTeamId(s), porRonda: s.dev?.eco?.imagen ?? {} });
}
/** Lo que rinde el dinero de un equipo por lo ingresado en las rondas [desde, hasta): 1, lo normal. */
function dineroRinde(s: SeasonState, equipo: string, desde: number, hasta: number, extra = 0, k?: number, de?: number): number {
  const ini = Math.max(desde, s.dev?.eco?.desde ?? 0);
  const corridas = Math.min(hasta, s.rounds.length) - ini;
  // (`de`: las carreras que tiene el periodo; las que faltan por correr cuentan como normales)
  return multDinero((corridas > 0 ? desvioDinero(cuentasDe(s), equipo, ini, hasta, calendarOf(s).length) * (de ? corridas / de : 1) : 0) + extra, k);
}
/** Lo tuyo en el periodo en curso (o en el que acaba de cerrar, con `periodo`), con la parte que toca del saldo extraordinario. */
export function tuDinero(s: SeasonState, periodo = aeroPeriodOf(Math.min(s.round, calendarOf(s).length - 1), calendarOf(s).length)): { rinde: number; parteSaldo: number } {
  const cal = calendarOf(s).length, L = aeroPeriodLen(cal);
  const quedan = Math.max(1, Math.ceil(cal / L) - periodo);
  const parteSaldo = Math.round(((s.dev?.eco?.saldo ?? 0) / quedan) * 100) / 100;
  return { rinde: dineroRinde(s, myTeamId(s), periodo * L, (periodo + 1) * L, parteSaldo / (L * mediaCarrera(cal)), undefined, L), parteSaldo };
}
/** Lo que ha rendido el dinero en toda la temporada, para el coche del año que viene. */
export function dineroDelAno(s: SeasonState): Record<string, number> | undefined {
  if (!s.dev?.eco) return undefined;
  const n = calendarOf(s).length;
  const ids = [...cuentasDe(s).keys()];
  return Object.fromEntries(ids.map((id) => [id, dineroRinde(s, id, 0, n, id === myTeamId(s) ? s.dev!.eco!.saldo / (n * mediaCarrera(n)) : 0, DINERO_K_INVIERNO)]));
}

/** Prepara el desarrollo de una temporada nueva: el saldo con el que se empieza y el túnel. */
export function iniciarDesarrollo(s: SeasonState): void {
  const d = newDev(devContext(s).left);
  // (en «crear equipo», lo que sobró del techo de gasto; siempre, lo que costó el invierno)
  d.eco = nuevaEco(Math.max(-25, d.budget - DINERO_TEMPORADA + (s.devBonus ?? 0)));
  d.aero = { reserva: 0, reparto: {}, pkgs: [] };
  s.dev = d;
}

/**
 * Una temporada empezada con el presupuesto fijo pasa al dinero de la pista: lo corrido y las piezas pedidas se quedan
 * como están, y lo que quedaba por gastar (frente a lo que tocaría a estas alturas) pasa al saldo.
 */
function pasarADineroDePista(s: SeasonState): void {
  const d = s.dev;
  if (!d || d.eco || s.gp) return;
  const libre = d.budget - (d.aero?.reserva ?? 0), n = calendarOf(s).length;
  d.eco = nuevaEco(clamp(devLeft(d) - libre * (1 - Math.min(1, s.round / n)), -15, 15), s.round);
  d.aero ??= { reserva: 0, reparto: {}, pkgs: [] };
}

/** Quién estrena mejoras en esta ronda: tú (si las llevas) y los rivales, con lo bien que les ha salido. */
export function estrenosDe(s: SeasonState): { equipo: string; mio: boolean; salto: boolean }[] {
  const n = calendarOf(s).length;
  if (!s.dev?.eco || n < 2 || s.round >= n) return [];
  const mio = s.dev.aero?.pkgs.find((p) => p.ready === s.round && p.montar !== false);
  const base = s.grid ?? baseTeamsOf(s);
  const tecnicos = s.equipo ? rivalTechMult(base, marketOf(s), s.equipo, s.trueSeed ?? s.seed) : undefined;
  const riv = [...rivalDevAt(base, s.equipo ? (s.trueSeed ?? s.seed) : s.seed, s.round, n, tecnicos, atrPlan(s)).values()]
    .filter((x) => x.teamId !== s.playerTeam).flatMap((x) => x.arrivals.filter((a) => a.area === "aero" && !a.pulled))
    .sort((a, b) => b.real - a.real);
  const yo = TEAMS.find((t) => t.id === myTeamId(s));
  return [...(mio && yo ? [{ equipo: yo.nombre, mio: true, salto: false }] : []), ...riv.map((a) => ({ equipo: a.team, mio: false, salto: a.verdict === "salto" }))];
}

/** Tu cuota ATR (%) en una ronda. */
export const myAtr = (s: SeasonState, round: number) => atrAt(atrPlan(s), myTeamId(s), round);

/** Desarrollo: lo que queda del techo de gasto («crear equipo»; null con un equipo real) y el ritmo de tu director
 *  técnico frente al medio (lo publicado, para lo que se espera; lo real, para lo que rinde). */
export function devContext(s: SeasonState): { left: number | null; pubK: number; realK: number } {
  if (!s.equipo) return { left: null, pubK: 1, realK: 1 };
  const mkt = marketOf(s);
  const tech = mkt.tecnicos.find((x) => x.nombre === s.equipo!.tecnico);
  const pub = tech?.desarrollo ?? 0.06, real = tech ? trueTech(tech, s.trueSeed ?? s.seed).desarrollo : pub;
  // temporadas siguientes: el techo lo gastan los salarios de ese año (tus pilotos, jefe y técnico) y el motor;
  // las cláusulas de la primera ya se pagaron
  let spent = costOf(mkt, s.equipo);
  if (s.salaries) {
    const e = s.equipo;
    spent = (mkt.jefes.find((x) => x.nombre === e.jefe)?.salario ?? 0) + (tech?.salario ?? 0) + (mkt.motores.find((x) => x.id === e.motor)?.precio ?? 0)
      + e.pilotos.reduce((a, p) => a + (s.salaries![p] ?? 0), 0);
  }
  return { left: mkt.techo - spent, pubK: pub / 0.06, realK: real / 0.06 };
}
/** Referencias de desarrollo del jugador: rendimientos decrecientes del reglamento (`catchUpK`) y concesiones ADUO (`motorK`). */
export function devBonuses(s: SeasonState): { catchUpK: number; topPotencia: number; motorK: number } {
  const base = s.grid ?? baseTeamsOf(s);
  const topLevel = Math.max(...base.map(carLevel));
  const topPotencia = Math.max(...base.map((t) => t.potencia));
  const mine = s.equipo ? gridOf(s, 0).teams.find((t) => t.id === PLAYER_TEAM_ID) : base.find((t) => t.id === s.playerTeam);
  if (!mine) return { catchUpK: 1, topPotencia, motorK: 1 };
  return {
    catchUpK: catchUpMult(carLevel(mine), topLevel),
    topPotencia,
    motorK: aduoMult(mine.potencia, topPotencia, isWorks(mine)),
  };
}

/**
 * Túnel de viento: hace los paquetes de los periodos ya terminados (al llegar a la ronda en que se estrenan). Devuelve
 * true si ha hecho alguno (hay que guardar la temporada). Lo que se mide en libres y la decisión de montarlo van aparte.
 */
export function ensureAeroPkgs(s: SeasonState): boolean {
  const a = s.dev?.aero;
  if (!a) return false;
  const cal = calendarOf(s).length, ctx = devContext(s);
  const { catchUpK, motorK } = devBonuses(s);
  let made = false;
  for (let p = 0; p < aeroPkgCount(cal); p++) {
    const ready = aeroPkgRound(p, cal);
    if (ready === null || ready > s.round || a.pkgs.some((x) => x.period === p) || ready < (s.dev!.eco?.desde ?? 0)) continue;
    const pk = makeAeroPkg(a, p, cal, s.equipo ? (s.trueSeed ?? s.seed) : s.seed, myAtr(s, p * aeroPeriodLen(cal)), ctx.pubK, ctx.realK, catchUpK);
    if (!pk) continue;
    const eco = s.dev!.eco;
    if (eco) {
      const { rinde, parteSaldo } = tuDinero(s, p);
      eco.saldo = Math.round((eco.saldo - parteSaldo) * 100) / 100;
      a.pkgs.push(conDinero(pk, cal, focoEn(eco, p), rinde, motorK));
    } else a.pkgs.push(pk);
    made = true;
  }
  return made;
}

let CUR: SeasonState | null = null;
/** Quién es un piloto del mundial de la temporada activa (con los que ya no corren). */
export const person = (id: number) => who(CUR, id);
/** Deja como activa la parrilla de la temporada (llamar al cargarla y al pasar de ronda). */
export function useSeason(s: SeasonState | null) {
  if (s) pasarADineroDePista(s);
  CUR = s;
  const g = gridOf(s);
  GRID_CHANGES = g.changes;
  setTeams(g.teams);
}

/** Calcula algo con la parrilla de otra partida (o de una copia) y deja la que había. */
export function conTemporada<T>(s: SeasonState, fn: () => T): T {
  const [cur, cambios, equipos, pilotos] = [CUR, GRID_CHANGES, TEAMS, DRIVERS];
  try {
    useSeason(s);
    return fn();
  } finally {
    CUR = cur; GRID_CHANGES = cambios; TEAMS = equipos; DRIVERS = pilotos;
  }
}

const cache = new Map<string, Track>();
export function getTrack(id: string): Track {
  let t = cache.get(id);
  if (!t) {
    t = buildTrack(JSON.parse(JSON.stringify(CIRCUITS[id])));
    cache.set(id, t);
  }
  return t;
}
