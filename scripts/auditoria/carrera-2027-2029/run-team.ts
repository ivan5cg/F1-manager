// Arnés autónomo de auditoría (solo lectura sobre el repo; vive en scratch/).
// Simula una carrera completa de 3 temporadas (2027–2029) con equipo real arrancando igual que hoy
// (buildInitial2027Season), con física real 0,05 s en todas las sesiones, test de 9 h en Baréin,
// fábrica/túnel/invierno, mercado activo, novatos Art. B1.7.3 y bucle completo de Paddock.
//
// Uso:
//   npx tsx run-team.ts <team> <seed> <profile> <outJson> [--seasons=3] [--rounds=N]
import { writeFileSync, mkdirSync } from "fs";
import { dirname } from "path";

import { TEAMS, DRIVERS, CIRCUITS, MARKET, MARKET_2027, getTrack, useSeason, gridOf, devContext, devBonuses, ensureAeroPkgs, myAtr, circuitOf, calendarOf, atrPlan, baseTeamsOf, marketOf } from "../../../src/ui/data";
import { buildInitial2027Season, buildNextSeason, applyMidSeason, yearOf, seasonRecord, staffCost } from "../../../src/ui/nextSeason";
import { settlePkg } from "../../../src/ui/tunel";
import { syncMood } from "../../../src/ui/vestuario";
import { buildSummary } from "../../../src/ui/summary";
import { seatAt, gpOf } from "../../../src/ui/ritual";
import { contextoCronica } from "../../../src/ui/cronica";
import { Weekend, newWeekend, newPreseasonWeekend } from "../../../src/sim/weekend";
import { isRaceKind, type ResultRow, type SessionKind, type TeamDef, type DriverDef, type Session } from "../../../src/sim/session";
import { driverStandings, teamStandings, pointsFor, RACE_POINTS, SPRINT_POINTS, type SeasonState } from "../../../src/sim/season";
import { newDev, newAeroPlan, devLeft, orderPart, atrMult, atrAt, lastAeroPeriodRound, aeroPeriodOf, splitAt, carLevel, isWorks, MOTOR_CAP, MAX_CONCURRENT_PARTS, DEV_SIZES, type DevArea, type DevSize } from "../../../src/sim/development";
import { moraleAfterRace, rivalsAfterRace, expectedPos, carRank, wantsRenew, moralOf } from "../../../src/sim/morale";
import { hitosAfterRace } from "../../../src/sim/hitos";
import { rating, ageOf, initialContracts, salaryFor, clauseFor, MAX_AGE, DEFAULT_WINTER, type WinterPlan } from "../../../src/sim/career";
import { publicDriver } from "../../../src/sim/market";
import { Rng } from "../../../src/sim/rng";
import { actualizarCronica, hechosDelFinde, hilosAbiertos } from "../../../src/sim/cronica";
import {
  asegurarEstadoPaddock,
  encuentrosDe,
  aplicarEncuentro,
  aplicarSetupTecnicoPaddock,
  evaluarPromesasTrasCarrera,
  cerrarRuedaPrensa,
  asomarseGarajeRival,
  fotografiarCocheRival,
  charlarConIngeniero,
  animarMecanicos,
  charlarConPiloto,
  escucharCorrillo,
  citarParaTantear,
} from "../../../src/sim/encuentros";
import { tocaRuedaPrensa, ruedaDePrensa } from "../../../src/sim/ruedaPrensa";
import { prepararTrasCarrera, zonaMixta, debrief } from "../../../src/sim/despuesCarrera";
import { prepararReunion, decidirReunion, moralDeReunion, type ReglaEquipo, type EleccionPiloto } from "../../../src/sim/reunion";
import { jefesDeParrilla } from "../../../src/paddock/jefes";
import { tanteosVivos, factorClausulaTanteo } from "../../../src/paddock/mercado";
import { resolverDialogo } from "../../../src/paddock/dialogos";

void MARKET; void MARKET_2027; void staffCost;

const STEP_LIMIT: Partial<Record<SessionKind, number>> = {
  TEST: 12 * 3600,
  FP1: 2 * 3600,
  FP2: 2 * 3600,
  FP3: 2 * 3600,
  SQ: 3 * 3600,
  Q: 3 * 3600,
  SPRINT: 3 * 3600,
  RACE: 5 * 3600,
};

type Profile = "equilibrado" | "cazatalentos" | "chasis" | "motor" | "fiabilidad" | "cantera";

const r1 = (x: number) => Math.round(x * 10) / 10;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const stats = (a: number[]) => ({
  mean: r1(mean(a)),
  min: a.length ? r1(Math.min(...a)) : 0,
  max: a.length ? r1(Math.max(...a)) : 0,
});

const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith("--"));
const val = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const teamId = pos[0] ?? "williams";
const seed = Number(pos[1] ?? 909);
const profile = (pos[2] ?? "equilibrado") as Profile;
const outJson = pos[3] ?? `/tmp/audit-${teamId}.json`;
const nSeasons = Number(val("seasons") ?? 3);
const maxRounds = val("rounds") ? Number(val("rounds")) : undefined;

const t00 = Date.now();
const problems: { where: string; severity: "bug" | "anomaly" | "exception"; msg: string; stack?: string }[] = [];
const fail = (where: string, msg: string, severity: "bug" | "anomaly" | "exception" = "bug", stack?: string) => {
  problems.push({ where, severity, msg, ...(stack ? { stack } : {}) });
};

function normSplit(a: number[]): [number, number, number, number] {
  const s = a.reduce((x, y) => x + Math.max(0.05, y), 0);
  return [
    Math.max(0.05, a[0]) / s,
    Math.max(0.05, a[1]) / s,
    Math.max(0.05, a[2]) / s,
    Math.max(0.05, a[3]) / s,
  ];
}
function norm3(a: number[]): [number, number, number] {
  const s = a.reduce((x, y) => x + Math.max(0.1, y), 0);
  return [Math.max(0.1, a[0]) / s, Math.max(0.1, a[1]) / s, Math.max(0.1, a[2]) / s];
}

function chooseWinterPlan(myFin: TeamDef, allFin: TeamDef[], prof: Profile): WinterPlan {
  const cv = myFin.curvas ?? [0, 0, 0];
  const avgPot = mean(allFin.map((t) => t.potencia));
  const avgFiab = mean(allFin.map((t) => t.fiabilidad));
  const weakC = cv.map((v) => Math.max(0.15, 0.28 - v * 0.4));
  const dragW = myFin.resistencia > 0.5 ? 0.36 : myFin.resistencia < -0.5 ? 0.18 : 0.26;
  let aeroSplit = normSplit([weakC[0], weakC[1], weakC[2], dragW]);

  let ch = 0.45, mo = 0.35, fi = 0.20;
  if (myFin.potencia < avgPot - 0.5) { mo += 0.12; ch -= 0.06; fi -= 0.06; }
  if (myFin.fiabilidad > avgFiab + 0.08) { fi += 0.12; ch -= 0.07; mo -= 0.05; }
  if (prof === "chasis") { ch += 0.14; mo -= 0.07; fi -= 0.07; aeroSplit = normSplit([aeroSplit[0] * 1.15, aeroSplit[1] * 1.15, aeroSplit[2] * 1.25, aeroSplit[3] * 0.8]); }
  else if (prof === "motor") { mo += 0.15; ch -= 0.10; fi -= 0.05; aeroSplit = normSplit([aeroSplit[0] * 0.9, aeroSplit[1] * 0.9, aeroSplit[2] * 0.9, aeroSplit[3] * 1.4]); }
  else if (prof === "fiabilidad") { fi += 0.15; mo -= 0.08; ch -= 0.07; }
  else if (!isWorks(myFin)) { mo -= 0.04; ch += 0.04; }

  return { aeroSplit, factoryFocus: norm3([ch, mo, fi]) };
}

function eligibleRookiesOf(s: SeasonState, year: number): DriverDef[] {
  const taken = new Set(TEAMS.flatMap((t) => t.pilotos.map((p) => p.abrev)));
  const mk = marketOf(s), bt = baseTeamsOf(s);
  const rawPool = s.pool ?? mk.pilotos.filter((x) => x.rol !== "titular").map((x) => publicDriver(mk, bt, x.abrev));
  return rawPool.filter((d) => !taken.has(d.abrev) && (!d.debut || year - d.debut <= 0));
}

function adjustTunnelSplit(s: SeasonState, myTeam: TeamDef) {
  const a = s.dev?.aero;
  if (!a) return;
  const cal = calendarOf(s).length;
  const per = aeroPeriodOf(Math.min(s.round, cal - 1), cal);
  const cv = myTeam.curvas ?? [0, 0, 0];
  const raw = [
    Math.max(0.1, 0.25 - cv[0] * 0.35),
    Math.max(0.1, 0.25 - cv[1] * 0.35),
    Math.max(0.1, 0.25 - cv[2] * 0.35),
    myTeam.resistencia > 0.4 ? 0.35 : 0.25,
  ];
  const sp = normSplit(raw);
  // AeroPlan guarda el reparto por periodo en `reparto`
  a.reparto[per] = sp;
}

function developRound(s: SeasonState, myTeam: TeamDef, prof: Profile, devLog: { tried: number; ok: number; motorCapBlocked: number; concurrentBlocked: number; budgetBlocked: number }) {
  const d = s.dev;
  if (!d) return;
  const n = calendarOf(s).length;
  if (s.round > n - 3) return;
  const inFlight = d.parts.filter((p) => p.ready > s.round).length;
  if (inFlight >= MAX_CONCURRENT_PARTS) {
    devLog.concurrentBlocked++;
    return;
  }
  const left = devLeft(d);
  if (left < DEV_SIZES[1].cost) {
    devLog.budgetBlocked++;
    return;
  }
  const ctx = devContext(s);
  const { motorK } = devBonuses(s);
  const works = isWorks(myTeam);
  const motorSpent = d.parts.filter((p) => p.area === "motor").reduce((a, p) => a + p.real, 0);
  const motorCap = works ? MOTOR_CAP.works : MOTOR_CAP.client;
  const motorParts = d.parts.filter((p) => p.area === "motor").length;
  const fiabParts = d.parts.filter((p) => p.area === "fiab").length;

  let area: DevArea;
  if (prof === "fiabilidad" && fiabParts <= motorParts) area = "fiab";
  else if (motorCap - motorSpent > 0.04 && (prof === "motor" || motorParts <= fiabParts + (works ? 1 : 0))) area = "motor";
  else area = "fiab";

  // Evitar pedir demasiado pronto una pieza de motor si ya roza el tope
  if (area === "motor" && motorCap - motorSpent <= 0.02) {
    devLog.motorCapBlocked++;
    area = "fiab";
  }
  if (area === "fiab" && fiabParts >= 4 && left >= DEV_SIZES[1].cost) {
    if (d.parts.filter((p) => p.area === "aero").length < 2) area = "aero";
    else return;
  }

  let size: DevSize = left >= 22 && s.round < n - 8 ? 3 : left >= 10 ? 2 : 1;
  // Con clientes y poco margen de motor, mejor no pedir pieza grande de motor
  if (area === "motor" && !works && size === 3) size = 2;
  if (left < DEV_SIZES[size].cost) size = left >= DEV_SIZES[2].cost ? 2 : 1;

  // Respetar tope de piezas: si ya hay 3 de fiab y no se quiere gastar demasiado pronto, espaciar
  if (d.parts.length >= (prof === "chasis" ? 5 : 7)) return;

  devLog.tried++;
  const ok = orderPart(d, area, size, s.round, s.seed, ctx.pubK, ctx.realK, atrMult(myAtr(s, s.round)), motorK);
  if (ok) devLog.ok++;
  else if (area === "motor") devLog.motorCapBlocked++;
}

function runSession(wk: Weekend, kind: SessionKind): Session {
  const sess = wk.build(kind);
  if (isRaceKind(kind)) sess.autoPlayers = true;
  const lim = STEP_LIMIT[kind] ?? 5 * 3600;
  while (!sess.finished && sess.wall < lim) sess.step();
  return sess;
}

const NUMERIC = ["agarre", "potencia", "fiabilidad", "desgaste", "resistencia", "boxes"] as const;
const teamSnapshot = (teams: TeamDef[], year: number) => Object.fromEntries(teams.map((t) => [t.id, {
  nombre: t.nombre,
  carLevel: r3(carLevel(t)),
  agarre: r3(t.agarre),
  potencia: r3(t.potencia),
  resistencia: r3(t.resistencia),
  fiabilidad: r3(t.fiabilidad),
  desgaste: r3(t.desgaste),
  energia: r3(t.energia ?? 1),
  aireSucio: r3(t.aireSucio ?? 1),
  curvas: t.curvas ? [r3(t.curvas[0]), r3(t.curvas[1]), r3(t.curvas[2])] : null,
  works: isWorks(t),
  pilotos: t.pilotos.map((d) => ({ abrev: d.abrev, nombre: d.nombre, edad: ageOf(d, year), rating: r1(rating(d)) })),
}]));

function checkSeasonStart(s: SeasonState, Y: number, prevPaddock: { repPrensa: number; repRivales: Record<string, number> } | null) {
  const w = `${Y} inicio`;
  if (TEAMS.length !== 11) fail(w, `${TEAMS.length} equipos en la parrilla (esperados 11)`);
  if (!TEAMS.some((t) => t.id === s.playerTeam)) fail(w, `tu equipo (${s.playerTeam}) no está en la parrilla`);
  if (DRIVERS.length !== 22) fail(w, `${DRIVERS.length} pilotos para 11 equipos`);
  const ab = DRIVERS.map((d) => d.d.abrev), names = DRIVERS.map((d) => d.d.nombre);
  const dup = ab.filter((a, i) => ab.indexOf(a) !== i), dupN = names.filter((a, i) => names.indexOf(a) !== i);
  if (dup.length) fail(w, `pilotos repetidos en la parrilla: ${dup.join(", ")}`);
  if (dupN.length) fail(w, `nombres repetidos en la parrilla: ${dupN.join(", ")}`);
  const nums = DRIVERS.map((d) => d.d.numero), dupNum = nums.filter((a, i) => nums.indexOf(a) !== i);
  if (dupNum.length) fail(w, `dorsales repetidos: ${dupNum.join(", ")}`);
  for (const t of TEAMS) {
    if (t.pilotos.length !== 2) fail(w, `${t.nombre} tiene ${t.pilotos.length} pilotos`);
    for (const f of NUMERIC) {
      const v = (t as unknown as Record<string, number>)[f];
      if (v !== undefined && !Number.isFinite(v)) fail(w, `${t.nombre}.${f} = ${v}`);
    }
    if (!(t.fiabilidad > 0.2 && t.fiabilidad < 3)) fail(w, `${t.nombre}: fiabilidad ${t.fiabilidad}`);
    for (const d of t.pilotos) {
      for (const f of ["ritmo", "regularidad", "neumaticos", "lluvia", "ataque", "defensa"] as const) {
        const v = d[f];
        if (!Number.isFinite(v) || v < 40 || v > 100) fail(w, `${d.nombre} (${t.nombre}): ${f} = ${v}`);
      }
      const age = ageOf(d, Y);
      if (age < 16 || age > MAX_AGE) fail(w, `${d.nombre} tiene ${age} años (tope ${MAX_AGE})`);
    }
  }
  if (s.pool) {
    const all = [...nums, ...s.pool.map((d) => d.numero)];
    const dupAll = [...new Set(all.filter((a, i) => all.indexOf(a) !== i))];
    if (dupAll.length && !dupNum.length) fail(w, `dorsales repetidos parrilla/pool: ${dupAll.join(", ")}`);
    const onGrid = new Set(ab);
    const inPool = s.pool.filter((d) => onGrid.has(d.abrev)).map((d) => d.abrev);
    if (inPool.length) fail(w, `en parrilla y también en pool: ${inPool.join(", ")}`);
  }
  if (s.contracts) {
    for (const d of DRIVERS) {
      const c = s.contracts[d.d.abrev];
      if (c !== undefined && c < Y) fail(w, `${d.d.nombre} corre con contrato vencido hasta ${c}`);
    }
  }
  if (!s.dev || !(s.dev.budget >= 15)) fail(w, `presupuesto inválido ${s.dev?.budget}`);
  if (prevPaddock && s.paddock) {
    const expPrensa = Math.round(50 + (prevPaddock.repPrensa - 50) * 0.5);
    if (s.paddock.repPrensa !== expPrensa) fail(w, `paddock.repPrensa no enfrió correctamente: ${prevPaddock.repPrensa} -> ${s.paddock.repPrensa} (esperado ${expPrensa})`);
  }
}

function checkRound(s: SeasonState, r: number, race: ResultRow[], sprint: ResultRow[] | undefined, where: string) {
  const n = DRIVERS.length;
  for (const [name, rows] of [["carrera", race], ["sprint", sprint]] as const) {
    if (!rows) continue;
    if (rows.length !== n) fail(where, `${name}: ${rows.length} filas para ${n} coches`);
    const ids = rows.map((x) => x.id).sort((a, b) => a - b);
    if (ids.some((x, i) => x !== i)) fail(where, `${name}: ids inválidos (${ids.join(",")})`);
    let seenOut: ResultRow | null = null;
    for (const x of rows) {
      if (x.status !== "fin") seenOut ??= x;
      else if (seenOut && seenOut.laps < x.laps) {
        fail(where, `${name}: coche acabado detrás de uno retirado/dsq con menos vueltas`);
        break;
      }
    }
    for (const x of rows) if (x.status === "fin" && !Number.isFinite(x.time)) fail(where, `${name}: tiempo no finito ${x.time}`);
    const fin = rows.filter((x) => x.status === "fin");
    if (fin.length < 10) fail(where, `${name}: solo acaban ${fin.length} coches`, "anomaly");
  }
  const ri = s.rounds[s.rounds.length - 1];
  if (!ri || ri.round !== r + 1) fail(where, `ronda guardada ${ri?.round} != ${r + 1}`);
  const pts = [...pointsFor(race, ri.raceTable ?? RACE_POINTS).values()].reduce((a, b) => a + b, 0);
  const full = (ri.raceTable ?? RACE_POINTS).reduce((a, b) => a + b, 0);
  if (race.filter((x) => x.status === "fin").length >= 10 && pts !== full) fail(where, `repartidos ${pts} pts en carrera (esperados ${full})`);
  if (sprint) {
    const sp = [...pointsFor(sprint, ri.sprintTable ?? SPRINT_POINTS).values()].reduce((a, b) => a + b, 0);
    const fullS = (ri.sprintTable ?? SPRINT_POINTS).reduce((a, b) => a + b, 0);
    if (sprint.filter((x) => x.status === "fin").length >= 8 && sp !== fullS) fail(where, `repartidos ${sp} pts en sprint (esperados ${fullS})`);
  }
}

function checkStandings(s: SeasonState, ds: ReturnType<typeof driverStandings>, ts: ReturnType<typeof teamStandings>, where: string) {
  const dSum = ds.reduce((a, x) => a + x.points, 0), tSum = ts.reduce((a, x) => a + x.points, 0);
  if (dSum !== tSum) fail(where, `pilotos suman ${dSum} y equipos ${tSum}`);
  let total = 0;
  for (const r of s.rounds) {
    total += [...pointsFor(r.race, r.raceTable ?? RACE_POINTS).values()].reduce((a, b) => a + b, 0);
    total += [...pointsFor(r.sprint, r.sprintTable ?? SPRINT_POINTS).values()].reduce((a, b) => a + b, 0);
  }
  if (total !== dSum) fail(where, `mundial suma ${dSum} y carreras ${total}`);
  for (let i = 1; i < ds.length; i++) if (ds[i].points > ds[i - 1].points) { fail(where, "mundial de pilotos mal ordenado"); break; }
  const wins = ds.reduce((a, x) => a + x.wins, 0);
  const races = s.rounds.filter((r) => r.race?.[0]?.status === "fin").length;
  if (wins !== races) fail(where, `${wins} victorias en ${races} carreras`);
  if (ts.length !== 11) fail(where, `${ts.length} equipos en constructores`);
}

function pickWinterChoices(s: SeasonState, prof: Profile) {
  const y = yearOf(s);
  const fin = gridOf(s, calendarOf(s).length).teams;
  const mine = fin.find((t) => t.id === s.playerTeam)!.pilotos;
  const ai = fin.filter((t) => t.id !== s.playerTeam);
  const taken = new Set([...ai.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...mine.map((d) => d.abrev)]);
  const contracts = s.contracts ?? initialContracts([...ai, { ...ai[0], id: "_mios", pilotos: mine }], y, s.seed);
  const sal: Record<string, number> = {};
  for (const d of [...ai.flatMap((t) => t.pilotos), ...mine]) {
    sal[d.abrev] = s.salaries?.[d.abrev] ?? marketOf({ year: y }).pilotos.find((p) => p.abrev === d.abrev)?.salario ?? salaryFor(d);
  }
  const pool = (s.pool ?? []).filter((d) => !taken.has(d.abrev));
  const others = ai.flatMap((t) => t.pilotos);
  const vivos = tanteosVivos(s.paddock?.rumores);

  // Presupuesto estimado antes de cláusulas (como offSeasonScreen)
  const standPrev = teamStandings(s, fin);
  const myRankPrev = Math.max(0, standPrev.findIndex((x) => x.team.id === s.playerTeam));
  const prizeM = Math.round(8 * (1 - myRankPrev / Math.max(1, standPrev.length - 1)));
  const rpPrev = s.paddock?.repPrensa ?? 50;
  const sponsorM = rpPrev >= 88 ? 3 : rpPrev >= 75 ? 2 : rpPrev >= 60 ? 1 : 0;
  const prevCalLen = calendarOf(s).length;
  const target = prevCalLen >= 18 ? 2 : 1;
  const rd = s.rookieDone ?? [0, 0];
  const missed = Math.max(0, target - rd[0]) + Math.max(0, target - rd[1]);
  const rookieFine = missed * 0.5;
  let availForClauses = 40 + prizeM + sponsorM - rookieFine - 15;

  const swapCostEst = (outD: DriverDef, cand: DriverDef) => {
    let c = clauseFor(sal[outD.abrev] ?? salaryFor(outD), contracts[outD.abrev] ?? y, y + 1);
    const inAi = others.some((x) => x.abrev === cand.abrev);
    if (inAi) {
      const f = factorClausulaTanteo(vivos.get(cand.nombre));
      c += clauseFor(sal[cand.abrev] ?? salaryFor(cand), contracts[cand.abrev] ?? y, y + 1) * f;
    }
    return Math.round(c * 10) / 10;
  };

  const out = mine.map(() => ({ keep: true, sign: undefined as string | undefined }));
  const picked = new Set<string>();
  const allCands = [...pool, ...others];

  const rankCands = (outD: DriverDef, force: boolean) => {
    return allCands
      .filter((p) => !picked.has(p.abrev))
      .map((p) => {
        const isPool = pool.some((x) => x.abrev === p.abrev);
        const age = ageOf(p, y + 1);
        const t = vivos.get(p.nombre);
        const cl = swapCostEst(outD, p);
        let score = rating(p);
        if (prof === "cantera" && isPool && age <= 24) score += 6;
        if (prof === "cazatalentos" && t?.estado === "tanteado") score += 4;
        if (age >= 35) score -= 2.5;
        return { p, score, cl, isPool, tanteado: t?.estado === "tanteado" };
      })
      .filter((x) => force || x.cl <= availForClauses)
      .sort((a, b) => b.score - a.score || a.cl - b.cl);
  };

  const marketLog: { seat: number; out: string; in?: string; why: string; cost: number; tanteado?: boolean; fromPool?: boolean }[] = [];
  for (let i = 0; i < mine.length; i++) {
    const d = mine[i];
    const retires = ageOf(d, y + 1) > MAX_AGE;
    const ends = (contracts[d.abrev] ?? y) <= y;
    const refuses = retires || (ends && !wantsRenew(s, d.nombre));
    if (refuses) {
      const cands = rankCands(d, false);
      const best = cands[0] ?? rankCands(d, true)[0];
      if (best) {
        out[i] = { keep: false, sign: best.p.abrev };
        picked.add(best.p.abrev);
        availForClauses -= best.cl;
        marketLog.push({ seat: i, out: d.abrev, in: best.p.abrev, why: retires ? "retirada" : "no_renueva", cost: best.cl, tanteado: best.tanteado, fromPool: best.isPool });
      }
      continue;
    }
    // Fichaje activo si hay mejora clara asumible (acaba contrato, o perfil cazatalentos con tanteo, o cantera)
    const wantUpgrade = ends || (prof === "cazatalentos" && availForClauses >= 10) || (prof === "cantera" && ageOf(d, y + 1) >= 32);
    if (wantUpgrade) {
      const myR = rating(d);
      const cands = rankCands(d, false).filter((x) => {
        const minGain = ends ? 1.5 : prof === "cazatalentos" && x.tanteado ? 0.5 : 3.5;
        return x.score >= myR + minGain && x.cl <= Math.min(availForClauses, ends ? 18 : 14);
      });
      if (cands[0]) {
        const best = cands[0];
        out[i] = { keep: false, sign: best.p.abrev };
        picked.add(best.p.abrev);
        availForClauses -= best.cl;
        marketLog.push({ seat: i, out: d.abrev, in: best.p.abrev, why: ends ? "mejora_fin_contrato" : "clausula_activa", cost: best.cl, tanteado: best.tanteado, fromPool: best.isPool });
      }
    }
  }
  return { choices: out, marketLog, prizeM, sponsorM, rookieFine };
}

// ========================================================================= EJECUCIÓN
const base27 = baseTeamsOf({ year: 2027 });
const myBase27 = base27.find((t) => t.id === teamId);
if (!myBase27) throw new Error(`Equipo desconocido: ${teamId}`);
const initWinter = chooseWinterPlan(myBase27, base27, profile);
let s: SeasonState = buildInitial2027Season(teamId, seed, "completa", initWinter);
const seasonLogs: any[] = [];
let prevPaddock: { repPrensa: number; repRivales: Record<string, number> } | null = null;
let prevTransfers: any[] = [];

console.log(`[${teamId} #${seed} ${profile}] inicio 2027 (${nSeasons} temp, ${maxRounds ?? "completo"} rondas)`);

for (let k = 0; k < nSeasons; k++) {
  const Y = yearOf(s);
  s.dev = newDev(devContext(s).left);
  if (s.devBonus) s.dev.budget = Math.max(15, s.dev.budget + s.devBonus);
  s.dev.aero = newAeroPlan(s.dev.budget);
  useSeason(s);
  ensureAeroPkgs(s);
  checkSeasonStart(s, Y, prevPaddock);

  const calFull = calendarOf(s);
  const calIds = maxRounds ? calFull.slice(0, maxRounds) : calFull;
  const expect = expectedPos(carRank(gridOf(s, 0).teams, s.playerTeam));
  const snap0 = teamSnapshot(TEAMS, Y);
  const devLog = { tried: 0, ok: 0, motorCapBlocked: 0, concurrentBlocked: 0, budgetBlocked: 0 };
  const paddockStats = {
    pressConfs: 0,
    pressQuestions: 0,
    encounters: 0,
    encByType: {} as Record<string, number>,
    actions: { garaje: 0, foto: 0, corrillo: 0, charlarPiloto: 0, animarMec: 0, charlarIng: 0, tanteo: 0, tanteoFiltrada: 0, spyPillado: 0, setupTecnicoAplicado: 0 },
    meetings: 0,
    meetingsPrioridad: 0,
    zonaMixta: 0,
    zonaQuestions: 0,
    debriefs: 0,
    debriefQuestions: 0,
    promFulfilled: 0,
    promBroken: 0,
    dialogosMax: 0,
    repetidosDetectados: 0,
  };
  const fpqIssues: any[] = [];
  const races: any[] = [];
  const noRookieRounds: string[] = [];

  // Test de pretemporada 9 h en Baréin
  let preseason: any = null;
  try {
    const t0 = Date.now();
    s.weekend = newPreseasonWeekend(CIRCUITS.bahrein, TEAMS, s.seed * 1000 + 7, Y);
    const wk = new Weekend(s.weekend, getTrack("bahrein"), TEAMS, s.playerTeam);
    const kind = wk.nextKind();
    if (kind !== "TEST") fail(`${Y} test`, `sesión de test inesperada: ${kind}`);
    const sess = runSession(wk, "TEST");
    wk.finish(sess);
    const rows0 = sess.results();
    const myLaps = rows0.filter((r) => DRIVERS[r.id]?.team.id === s.playerTeam).reduce((a, r) => a + r.laps, 0);
    const fiabBonus = Math.min(0.05, Math.round((myLaps / 160) * 0.05 * 1000) / 1000);
    s.preseason = { done: true, results: rows0, longRuns: sess.longRuns, myLaps, fiabBonus };
    s.weekend = null;
    useSeason(s);
    if (!sess.finished) fail(`${Y} test`, "test de Baréin no termina");
    if (myLaps <= 0) fail(`${Y} test`, "0 vueltas en test de Baréin");
    preseason = { venue: "bahrein", hours: 9, laps: myLaps, fiabBonus, secs: r1((Date.now() - t0) / 1000) };
  } catch (err: any) {
    fail(`${Y} test`, String(err?.message ?? err), "exception", err?.stack);
    s.preseason = { done: true, skipped: true };
    s.weekend = null;
  }

  for (let r = 0; r < calIds.length; r++) {
    const cid = calIds[r];
    const where = `${Y} R${r + 1} ${cid}`;
    const rt0 = Date.now();
    try {
      ensureAeroPkgs(s);
      const myT0 = TEAMS.find((t) => t.id === s.playerTeam)!;
      adjustTunnelSplit(s, myT0);
      developRound(s, myT0, profile, devLog);

      s.weekend = newWeekend(s.round + 1, circuitOf(s, cid), TEAMS, s.seed * 1000 + r * 97 + 1, s.year);
      s.weekend.year = Y;
      const arriving = s.dev?.aero?.pkgs.find((p) => p.ready === s.round);
      if (arriving) {
        const progs = ["equilibrado", "validar", "neumaticos"] as const;
        s.weekend.pkgTest = progs[r % progs.length];
      }
      syncMood(s);
      if (s.gridPens?.length) {
        const gp: Record<number, { places: number; why: string }> = {};
        for (const x of s.gridPens) {
          const d = DRIVERS.find((dd) => dd.d.nombre === x.nombre);
          if (d) gp[d.id] = { places: x.places, why: x.why };
        }
        s.weekend.gridPens = gp;
        s.gridPens = [];
      }
      const st = s.weekend;

      // Sesiones de novato obligatorias (Art. B1.7.3) en fines de semana no sprint
      const rookieTarget = calFull.length >= 18 ? 2 : 1;
      const rd = s.rookieDone ?? [0, 0];
      if (!st.sprint && (rd[0] < rookieTarget || rd[1] < rookieTarget)) {
        const elig = eligibleRookiesOf(s, Y);
        if (elig.length) {
          const seat = rd[0] <= rd[1] && rd[0] < rookieTarget ? 0 : 1;
          st.rookieRun = { seat, session: "FP1", driver: elig[(r + seed) % elig.length] };
        } else {
          noRookieRounds.push(where);
        }
      }

      // Paddock: rueda de prensa del jueves, encuentros y acciones variadas
      const pdk = asegurarEstadoPaddock(s);
      const jefes = Object.fromEntries([...jefesDeParrilla(TEAMS).entries()].map(([id, j]) => [id, j.nombre]));
      const myTeam = TEAMS.find((t) => t.id === s.playerTeam)!;
      const rivals = TEAMS.filter((t) => t.id !== s.playerTeam);
      const rival = rivals[(r + seed) % rivals.length];

      if (tocaRuedaPrensa(s)) {
        const rp = ruedaDePrensa(s, st.seed, TEAMS, st, { def: CIRCUITS[cid], jefes });
        paddockStats.pressConfs++;
        const usadosRp = new Set<string>(pdk.dialogosUsados);
        for (const e of rp.encuentros) {
          resolverDialogo(e, usadosRp);
          const optIdx = (r + seed + paddockStats.pressQuestions) % Math.max(1, e.opciones.length);
          aplicarEncuentro(s, e, optIdx, st.seed);
          paddockStats.pressQuestions++;
        }
        pdk.dialogosUsados = [...usadosRp];
        cerrarRuedaPrensa(s, rp.encuentros, st.seed);
      }

      const encs = encuentrosDe(s, "antes_libres", st.seed, TEAMS, st, { def: CIRCUITS[cid], jefes });
      for (const e of encs) {
        // Alternar opciones incluyendo promesas, protestas FIA, diplomacia y respuestas duras
        const optIdx = (r + seed + paddockStats.encounters) % Math.max(1, e.opciones.length);
        const usados = new Set<string>(pdk.dialogosUsados);
        const antesLen = usados.size;
        const dRes = resolverDialogo(e, usados);
        if (usados.size === antesLen) paddockStats.repetidosDetectados++;
        pdk.dialogosUsados = [...usados];
        void dRes;
        aplicarEncuentro(s, e, optIdx, st.seed);
        paddockStats.encounters++;
        paddockStats.encByType[e.tipo] = (paddockStats.encByType[e.tipo] ?? 0) + 1;
      }

      // Acciones del paddock rotando por ronda
      if (r % 3 === 0) {
        asomarseGarajeRival(s, rival, myTeam, st.seed);
        paddockStats.actions.garaje++;
      } else if (r % 3 === 1) {
        const fr = fotografiarCocheRival(s, myTeam, rival, st.seed, "antes_libres");
        paddockStats.actions.foto++;
        if (fr.pillado) paddockStats.actions.spyPillado++;
      } else {
        const cr = escucharCorrillo(s, myTeam, rival, st.seed, "antes_libres");
        paddockStats.actions.corrillo++;
        if (cr.pillado) paddockStats.actions.spyPillado++;
      }
      if (aplicarSetupTecnicoPaddock(s, st)) paddockStats.actions.setupTecnicoAplicado++;
      charlarConPiloto(s, myTeam, r % 2);
      paddockStats.actions.charlarPiloto++;
      animarMecanicos(s, myTeam);
      paddockStats.actions.animarMec++;
      charlarConIngeniero(s, myTeam, st, "antes_libres");
      paddockStats.actions.charlarIng++;
      if (profile === "cazatalentos" ? r % 2 === 0 : r % 5 === 2) {
        const targetDrv = rivals
          .flatMap((t) => t.pilotos.map((p) => ({ t, p })))
          .sort((a, b) => rating(b.p) - rating(a.p))[r % 6];
        if (targetDrv) {
          const tr = citarParaTantear(s, myTeam, targetDrv.t, targetDrv.p.nombre, st.seed, "antes_libres");
          if (tr.hecha) {
            paddockStats.actions.tanteo++;
            if (tr.filtrada) paddockStats.actions.tanteoFiltrada++;
          }
        }
      }
      useSeason(s);
      syncMood(s);

      // Sesiones del fin de semana
      const swapsBefore = s.swaps?.length ?? 0;
      const pensIn = s.gridPens?.length ?? 0;
      const kinds: SessionKind[] = [];
      let wetAny = false;
      let raceRec: any = null;
      let reunionPrioridad: number | undefined;
      let reunionRegla: ReglaEquipo | undefined;

      for (;;) {
        if (!st.moral) syncMood(s);
        settlePkg(s, new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam));
        const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
        const kind = wk.nextKind();
        if (!kind) break;
        kinds.push(kind);
        if (kinds.length > 6) { fail(where, `demasiadas sesiones: ${kinds.join(",")}`); break; }

        if (kind === "RACE" && !st.reunion) {
          const datos = prepararReunion(st, getTrack(st.circuitId), TEAMS, s.playerTeam, { hilos: hilosAbiertos(s), def: CIRCUITS[cid] });
          if (datos?.pilotos.length) {
            const promPrio = (s.paddock?.promesas ?? []).find((p) => p.estado === "pendiente" && p.tipo === "prioridad");
            const reglas: ReglaEquipo[] = ["libres", "sin_riesgo", "congeladas"];
            const regla: ReglaEquipo = promPrio ? "congeladas" : reglas[r % reglas.length];
            let prioridad: number | undefined;
            if (promPrio || r % 3 === 2) {
              const target = promPrio ? datos.pilotos.find((p) => p.nombre === promPrio.piloto) : datos.pilotos[r % datos.pilotos.length];
              prioridad = target?.carId ?? datos.pilotos[0].carId;
              paddockStats.meetingsPrioridad++;
            }
            const elecciones: EleccionPiloto[] = datos.pilotos.map((p) => ({
              carId: p.carId,
              planA: p.prefPiloto,
              planB: p.opciones.length > 1 ? (p.prefPiloto + 1) % p.opciones.length : null,
              disparador: "coche_seguridad",
            }));
            st.reunion = decidirReunion(datos, elecciones, regla, prioridad);
            reunionRegla = regla;
            reunionPrioridad = prioridad;
            paddockStats.meetings++;
            const dm = moralDeReunion(datos, st.reunion);
            if (Object.keys(dm).length) {
              s.moral ??= {};
              for (const [nm, dv] of Object.entries(dm)) s.moral[nm] = Math.max(0, Math.min(100, (s.moral[nm] ?? 50) + dv));
              syncMood(s);
            }
          }
        }

        const sess = runSession(wk, kind);
        if (!sess.finished) fail(where, `${kind} no termina (${(sess.wall / 60).toFixed(0)} min)`);
        const avgW = sess.avgWater();
        if (avgW > 0.2) wetAny = true;
        const rows0 = sess.results();

        if (!isRaceKind(kind)) {
          const outs = rows0.filter((x) => x.status === "out");
          const dnq107 = kind === "Q" || kind === "SQ" ? rows0.filter((x) => x.reason?.includes("107")).length : 0;
          if (outs.length || dnq107) {
            fpqIssues.push({ round: r + 1, circuitId: cid, kind, outs: outs.map((x) => ({ reason: x.reason, drv: sess.carById(x.id).d.abrev })), dnq107 });
          }
        }

        wk.finish(sess);
        if (st.rookieCompleted && st.rookieCompleted.session === kind) {
          const nrd: [number, number] = s.rookieDone ? [s.rookieDone[0], s.rookieDone[1]] : [0, 0];
          nrd[st.rookieCompleted.seat]++;
          s.rookieDone = nrd;
        }
        settlePkg(s, wk);

        const sum = isRaceKind(kind) ? buildSummary(sess) : null;
        if (kind === "RACE") {
          const myCars = sess.cars.filter((c) => c.player).map((c) => ({ id: c.id, nombre: c.d.nombre }));
          const promRes = evaluarPromesasTrasCarrera(s, rows0, myCars);
          paddockStats.promFulfilled += promRes.cumplidas.length;
          paddockStats.promBroken += promRes.incumplidas.length;
          if (sum && s.paddock?.titulares.length) {
            sum.paddock = s.paddock.titulares.slice(-2);
            s.paddock.titulares = [];
          }
          if (sum) st.summaries = { ...st.summaries, [kind]: sum };

          const riDraft = { round: st.round, circuitId: st.circuitId, q: st.results.Q, sprint: st.results.SPRINT, race: st.results.RACE, raceTable: st.scoring?.RACE, sprintTable: st.scoring?.SPRINT, summary: st.summaries?.RACE, sprintSummary: st.summaries?.SPRINT };
          s.rounds.push(riDraft);
          s.trasCarrera = prepararTrasCarrera(sess, st, s.round, false);
          s.round++;
          s.weekend = null;

          const mid = applyMidSeason(s);
          s.gridPens = sess.gridPenaltiesNext().map((g) => ({ nombre: sess.carById(g.carId).d.nombre, places: g.places, why: g.why }));
          const hs = hitosAfterRace(s, seatAt(s), gpOf);
          if (hs.length) s.hitos = [...(s.hitos ?? []), ...hs].slice(-200);
          moraleAfterRace(s, rows0, myCars, sess.orders, expect);
          rivalsAfterRace(s, Object.entries(sess.duels).map(([key, v]) => {
            const [a, b] = key.split("-").map(Number);
            return { a: sess.carById(a).d.nombre, b: sess.carById(b).d.nombre, ...v };
          }));
          actualizarCronica(s, hechosDelFinde(st.hechos), contextoCronica(s));

          // Post-carrera: zona mixta + debrief
          const tc = s.trasCarrera;
          if (tc) {
            const usadosPost = new Set<string>(pdk.dialogosUsados);
            const zm = zonaMixta(s, tc, s.seed + tc.ronda * 7, TEAMS);
            if (zm.encuentros.length) {
              paddockStats.zonaMixta++;
              for (const [zi, ze] of zm.encuentros.entries()) {
                resolverDialogo(ze, usadosPost);
                aplicarEncuentro(s, ze, (r + zi) % Math.max(1, ze.opciones.length), s.seed);
                paddockStats.zonaQuestions++;
              }
            }
            tc.zonaHecha = true;
            const db = debrief(s, tc, s.seed + tc.ronda * 11);
            if (db.pilotos.length) {
              paddockStats.debriefs++;
              for (const [di, dp] of db.pilotos.entries()) {
                resolverDialogo(dp.encuentro, usadosPost);
                aplicarEncuentro(s, dp.encuentro, (r + di) % Math.max(1, dp.encuentro.opciones.length), s.seed);
                paddockStats.debriefQuestions++;
              }
            }
            pdk.dialogosUsados = [...usadosPost];
            tc.debriefHecho = true;
            s.trasCarrera = undefined;
          }
          useSeason(s);

          // Telemetría rica de la carrera
          const finRows = rows0.filter((x) => x.status === "fin");
          const dsqRows = rows0.filter((x) => x.status === "dsq");
          const outRows = rows0.filter((x) => x.status === "out");
          const leadLaps = finRows[0]?.laps ?? 0;
          const finCars = sess.cars.filter((c) => c.loc === "fin");
          const minFinishFuel = finCars.length ? Math.min(...finCars.map((c) => c.fuel)) : NaN;
          const stopsHist: Record<number, number> = {};
          const compCounts: Record<string, number> = {};
          for (const fr of finRows) {
            stopsHist[fr.stops] = (stopsHist[fr.stops] ?? 0) + 1;
            const car = sess.carById(fr.id);
            for (const sl of car.stintLog) compCounts[sl.c] = (compCounts[sl.c] ?? 0) + 1;
          }
          const dnfReasons: Record<string, number> = {};
          for (const x of outRows) {
            const k2 = x.reason ?? "?";
            dnfReasons[k2] = (dnfReasons[k2] ?? 0) + 1;
          }
          const table = st.scoring?.RACE ?? RACE_POINTS;
          const pts = pointsFor(rows0, table);
          const spts = pointsFor(st.results.SPRINT, st.scoring?.SPRINT ?? SPRINT_POINTS);
          const at = seatAt(s);
          const win = finRows[0];
          const winnerObj = win ? at(r, win.id) : { nombre: "-", equipo: "-" };
          const poleRow = st.results.Q?.[0];
          const poleObj = poleRow ? at(r, poleRow.id) : undefined;
          const mine = rows0.map((x, idx) => ({ x, idx })).filter(({ x }) => at(r, x.id).mine).map(({ x, idx }) => ({
            nombre: at(r, x.id).nombre,
            grid: x.grid,
            pos: idx + 1,
            status: x.status,
            reason: x.reason,
            stops: x.stops,
            fuel: r3(sess.carById(x.id).fuel),
            points: (pts.get(x.id) ?? 0) + (spts.get(x.id) ?? 0),
          }));
          const sameLap = finRows.filter((x) => x.laps === leadLaps);

          if (dsqRows.length) {
            fail(where, `${dsqRows.length} DSQ: ${dsqRows.map((x) => `${sess.carById(x.id).d.abrev}(${x.reason}, fuel=${sess.carById(x.id).fuel.toFixed(3)})`).join(", ")}`, "anomaly");
          }
          if (Number.isFinite(minFinishFuel) && minFinishFuel < 0.25) {
            fail(where, `coche acabado con < 0,25 kg combustible: ${minFinishFuel.toFixed(3)} kg`, "anomaly");
          }

          raceRec = {
            round: r + 1,
            circuitId: cid,
            sprint: !!st.results.SPRINT,
            wetAny,
            wetRace: avgW > 0.2,
            lowGrip: !!sess.lowGrip,
            heatHazard: !!st.heatHazard,
            shortened: !!st.scoring?.RACE,
            passesTotal: sess.passCount,
            passesNoLap1: sess.passCount - sess.passLap1,
            passLap1: sess.passLap1,
            stats: { ...sess.stats },
            stopsAvg: r3(mean(finRows.map((x) => x.stops))),
            stopsHist,
            compounds: compCounts,
            dnfs: outRows.length,
            dnfReasons,
            dsq: dsqRows.length,
            dsqReasons: dsqRows.map((x) => x.reason ?? "?"),
            minFinishFuel: Number.isFinite(minFinishFuel) ? r3(minFinishFuel) : null,
            finished: finRows.length,
            lapped: finRows.filter((x) => x.laps < leadLaps).length,
            winner: winnerObj.nombre,
            winnerTeam: winnerObj.equipo,
            winnerGrid: win?.grid ?? null,
            pole: poleObj?.nombre ?? null,
            poleWin: !!(poleRow && win && poleRow.id === win.id),
            marginP2: sameLap[1] && win ? r3(sameLap[1].time - win.time) : null,
            gapP10: sameLap[9] && win ? r3(sameLap[9].time - win.time) : null,
            gridPens: pensIn,
            midSwaps: mid,
            swapsLogged: (s.swaps ?? []).slice(swapsBefore).map((x) => `${x.out.abrev}→${x.in.abrev}(${x.why})`),
            reunionRegla,
            reunionPrioridad,
            mine,
            secs: r1((Date.now() - rt0) / 1000),
          };
          checkRound(s, r, st.results.RACE ?? rows0, st.results.SPRINT, where);
          break;
        }
        if (sum) st.summaries = { ...st.summaries, [kind]: sum };
      }
      const expectKinds = st.sprint ? ["FP1", "SQ", "SPRINT", "Q", "RACE"] : ["FP1", "FP2", "FP3", "Q", "RACE"];
      if (kinds.join(",") !== expectKinds.join(",")) fail(where, `sesiones ${kinds.join(",")} (esperadas ${expectKinds.join(",")})`);
      if (raceRec) races.push(raceRec);
      paddockStats.dialogosMax = Math.max(paddockStats.dialogosMax, pdk.dialogosUsados.length);
    } catch (err: any) {
      fail(where, String(err?.message ?? err), "exception", err?.stack);
      // Recuperar mínimo para poder seguir con la siguiente ronda si no se guardó
      if (s.rounds.length === r) {
        s.weekend = null;
        s.round = r + 1;
      }
    }
  }

  // Fin de temporada
  useSeason(s);
  const finTeams = gridOf(s, calIds.length).teams;
  const snapEnd = teamSnapshot(finTeams, Y);
  const ds = driverStandings(s, DRIVERS.length);
  const ts = teamStandings(s, TEAMS);
  if (!maxRounds) checkStandings(s, ds, ts, `${Y} fin`);
  const rec = seasonRecord(s);
  const tp = ts.findIndex((x) => x.team.id === s.playerTeam);
  const myDrivers = DRIVERS.filter((d) => d.team.id === s.playerTeam).map((d) => {
    const i = ds.findIndex((x) => x.id === d.id);
    return { nombre: d.d.nombre, abrev: d.d.abrev, pos: i + 1, puntos: ds[i]?.points ?? 0, edad: ageOf(d.d, Y), rating: r1(rating(d.d)), moral: r1(moralOf(s, d.d.nombre)) };
  });
  const winsByDrv: Record<string, number> = {};
  for (const rl of races) winsByDrv[rl.winner] = (winsByDrv[rl.winner] ?? 0) + 1;

  const pdkEnd = s.paddock;
  const sl = {
    year: Y,
    teamId,
    teamName: TEAMS.find((t) => t.id === s.playerTeam)?.nombre ?? teamId,
    profile,
    seed: s.seed,
    calendar: calIds,
    sprints: calIds.filter((id) => circuitOf(s, id).formato === "sprint"),
    budget: s.dev.budget,
    devBonus: s.devBonus ?? 0,
    devLeftEnd: devLeft(s.dev),
    devLog,
    parts: s.dev.parts.map((p) => ({ area: p.area, size: p.size, cost: p.cost, ordered: p.ordered, ready: p.ready, expect: r3(p.expect), real: r3(p.real) })),
    aeroPkgs: (s.dev.aero?.pkgs ?? []).map((p) => ({ period: p.period, ready: p.ready, expect: r3(p.expect), real: r3(p.real), medido: p.medido === undefined ? undefined : r3(p.medido), montar: p.montar, laps: p.laps ?? 0 })),
    preseason,
    rookieDone: s.rookieDone ?? [0, 0],
    rookieTarget: calFull.length >= 18 ? 2 : 1,
    noRookieRounds,
    fpqIssues,
    expectedPos: expect,
    teams0: snap0,
    teamsEnd: snapEnd,
    champion: rec.champion,
    constructors: ts.map((x) => ({ id: x.team.id, nombre: x.team.nombre, puntos: x.points })),
    myPos: tp + 1,
    myPoints: ts[tp]?.points ?? 0,
    myDrivers,
    winsByDrv,
    winnersDistinct: Object.keys(winsByDrv).length,
    teamsWinning: new Set(races.map((x) => x.winnerTeam)).size,
    swaps: (s.swaps ?? []).map((x) => ({ round: x.round + 1, out: x.out.abrev, in: x.in.abrev, why: x.why })),
    hitos: (s.hitos ?? []).filter((h) => h.year === Y).length,
    rivals: s.rivals?.length ?? 0,
    agesGrid: stats(DRIVERS.map((d) => ageOf(d.d, Y))),
    ratingsGrid: stats(DRIVERS.map((d) => rating(d.d))),
    poolSize: s.pool?.length ?? 0,
    agesPool: stats((s.pool ?? []).map((d) => ageOf(d, Y))),
    ratingsPool: stats((s.pool ?? []).map((d) => rating(d))),
    newsIn: s.news ?? [],
    playerTransfersOut: prevTransfers,
    paddockEnd: pdkEnd ? {
      repPrensa: pdkEnd.repPrensa,
      repRivales: { ...pdkEnd.repRivales },
      promesasPending: (pdkEnd.promesas ?? []).filter((p) => p.estado === "pendiente").length,
      promesasTotal: pdkEnd.promesas?.length ?? 0,
      alianzas: pdkEnd.alianzas?.length ?? 0,
      notasEspionaje: pdkEnd.notasEspionaje?.length ?? 0,
      dialogosUsados: pdkEnd.dialogosUsados.length,
      tanteos: pdkEnd.rumores.length,
    } : null,
    paddockStats,
    races,
  };
  seasonLogs.push(sl);
  console.log(`[${teamId} #${seed}] ${Y} FIN: ${sl.myPos}.º (${sl.myPoints} pts) · campeón ${sl.champion.nombre} (${sl.champion.equipo}) · ${races.length} GPs · ${problems.length} problemas · ${((Date.now() - t00) / 60000).toFixed(1)} min`);

  if (k < nSeasons - 1) {
    prevPaddock = s.paddock ? { repPrensa: s.paddock.repPrensa, repRivales: { ...s.paddock.repRivales } } : null;
    const myFin = finTeams.find((t) => t.id === s.playerTeam)!;
    const winter = chooseWinterPlan(myFin, finTeams, profile);
    const { choices, marketLog, prizeM, sponsorM, rookieFine } = pickWinterChoices(s, profile);
    prevTransfers = marketLog;
    s = buildNextSeason(s, choices, { winter });
    console.log(`[${teamId} #${seed}] -> ${Y + 1}: premio +${prizeM}M, prensa +${sponsorM}M, multa novatos -${rookieFine}M, fichajes: ${marketLog.length}`);
  }
}

const out = {
  teamId,
  seed,
  profile,
  secs: r1((Date.now() - t00) / 1000),
  problems,
  seasons: seasonLogs,
};
mkdirSync(dirname(outJson), { recursive: true });
writeFileSync(outJson, JSON.stringify(out, null, 2));
console.log(`[${teamId} #${seed}] LISTO en ${(out.secs / 60).toFixed(1)} min · problemas: ${problems.length}`);
