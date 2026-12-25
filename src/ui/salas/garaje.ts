import { CIRCUITS, TEAMS, DRIVERS, getTrack, calendarOf, marketOf, baseTeamsOf } from "../data";
import { esc, fmtLap, tyreHtml, setLabel, groupSets, fmtStep, fmtStepRange, confirmSheet } from "../common";
import type { SeasonState } from "../../sim/season";
import { Weekend, WeekendState, raceLapsOf } from "../../sim/weekend";
import { puPenalty } from "../../sim/powerunit";
import { publicDriver } from "../../sim/market";
import { academyAffinity, rating } from "../../sim/career";
import { SESSION_NAMES, SessionKind, isRaceKind, isQualiKind, Car, Session, LongRun, TeamDef, DriverDef } from "../../sim/session";
import { COMPOUNDS, DRY, ALL, setWear, Compound, TyreSet, compoundTag } from "../../sim/tyres";
import { stintProfile } from "../../sim/strategy";
import { setupEstimate, setupHalfRange, carSetup, proposedSetup, WET_SHIFT, SETUP_MIN, SETUP_MAX, type Setup } from "../../sim/setup";
import { msTimeAtGrip, type Track } from "../../sim/track";
import { SCENARIO_NAMES } from "../../sim/weather";
import { forecastIcon } from "../visual";
import { puSummary, puPanel, wirePu, PLAYER_TEAM_ID } from "../teamBuilder";
import { setupPlanoHtml } from "../planos";
import { saveSeason } from "../store";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, empezarFinDeSemana, flagOf, lanzarConGuarda, resultsSheet } from "./comun";

/** Novatos elegibles (≤ 2 GPs) con respaldo en el mercado si `s.pool` aún no existe; prioriza academia propia y socia. */
function eligibleRookiesOf(s: SeasonState, year: number): DriverDef[] {
  const taken = new Set(TEAMS.flatMap((t) => t.pilotos.map((p) => p.abrev)));
  const mk = marketOf(s), bt = baseTeamsOf(s);
  const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
  const rawPool = s.pool ?? mk.pilotos.filter((x) => x.rol !== "titular").map((x) => publicDriver(mk, bt, x.abrev));
  const rank = (d: DriverDef) => { const a = academyAffinity(d, myId); return a === "propia" ? 2 : a === "socia" ? 1 : 0; };
  return rawPool
    .filter((d) => !taken.has(d.abrev) && (!d.debut || year - d.debut <= 0))
    .sort((a, b) => rank(b) - rank(a) || rating(b) - rating(a));
}

// ------------------------------------------------------------ juegos y lo que sabe el equipo
/** Los juegos de un piloto, agrupados (los iguales, en una sola etiqueta con su número). */
export function setPills(sets: TyreSet[]): string {
  const sorted = [...sets].sort((a, b) => Number(!!a.returned) - Number(!!b.returned) || ALL.indexOf(a.c) - ALL.indexOf(b.c) || setWear(a) - setWear(b));
  return groupSets(sorted).map((g) => {
    const s0 = g.sets[0];
    const sty = s0.returned ? "opacity:.35;text-decoration:line-through" : s0.conditionalWet ? "opacity:.5;border-style:dashed" : "";
    const tit = s0.conditionalWet ? ` title="Intermedio condicional (solo si llueve)"` : "";
    return `<span class="pill" style="${sty}"${tit}>${tyreHtml(g.c)} ${setLabel(s0)}${g.sets.length > 1 ? ` <b>×${g.sets.length}</b>` : ""}${s0.conditionalWet ? " *" : ""}</span>`;
  }).join("");
}

/** Tabla «lo que saben tus ingenieros»: ritmo, caída y vida de cada compuesto, con su error. */
export function knowledgeTable(st: WeekendState, track: Track, team: TeamDef, driver: DriverDef, trackT: number, airT: number, rubber = 0.6): string {
  const k = st.knowledge[team.id];
  // un «Session» mínimo con lo que lee stintProfile (sin `rubber` salía NaN en toda la tabla)
  const spg = (() => { let a = 0, b = 0; for (const m of track.ms) { a += msTimeAtGrip(m, 1); b += msTimeAtGrip(m, 0.99); } return b - a; })();
  const fakeSess = { track, weather: { trackT, airT }, rubber, lapRefRace: track.refLap, secPerGrip: spg } as unknown as Session;
  const fakeCar = { id: 0, d: driver, wearMult: team.desgaste * (1.18 - driver.neumaticos * 0.002) } as unknown as Car;
  const kk = { ...k, profile: {} };
  const profM = stintProfile(fakeSess, fakeCar, kk, "M");
  const rows = DRY.map((c) => {
    const p = stintProfile(fakeSess, fakeCar, kk, c);
    const life = p.wear.findIndex((w) => w > COMPOUNDS[c].cliff);
    const pace = p.dt[1] - profM.dt[1];
    const deg = (p.dt[10] - p.dt[2]) / 8;
    const n = k.noise[c];
    const meas = k.measured[c];
    return `<tr><td>${tyreHtml(c)} ${COMPOUNDS[c].name}${compoundTag(c) ? ` <span class="dim">${compoundTag(c)}</span>` : ""}</td><td class="mono">${pace >= 0 ? "+" : ""}${pace.toFixed(2)} s</td><td class="mono">+${deg.toFixed(2)} s</td><td class="mono">${life < 0 ? "60+" : `${Math.round(life * (1 - n))}–${Math.round(life * (1 + n))}`}</td><td class="mono ${n < 0.05 ? "green" : n > 0.12 ? "redt" : ""}">±${Math.round(n * 100)} %${meas ? " 📊" : ""}</td></tr>`;
  }).join("");
  return `<table class="tv"><tr><th>Compuesto</th><th>Nuevo</th><th>Pierde/v</th><th>Vida (v)</th><th>Error</th></tr>${rows}</table>
    <div class="small dim" style="padding:6px 10px">Cada tanda larga en libres mide el desgaste real y reduce el error (📊 = ya medido). El desgaste puede salir mayor o menor de lo previsto.</div>`;
}

/** Todas las tandas largas del fin de semana, listas para `longRunsPanel`. */
export const weekendLongRuns = (st: WeekendState) => Object.entries(st.longRuns ?? {}).flatMap(([kind, rs]) => (rs ?? []).map((r) => ({ kind: kind as SessionKind, r })));

/**
 * Tandas largas de libres, por compuesto y de más rápida a más lenta. El ritmo está corregido a
 * depósito vacío para poder comparar tandas con distinta carga; la caída es lo que pierde por vuelta.
 */
export function longRunsPanel(runs: { kind: SessionKind; r: LongRun }[], playerTeam: string): string {
  const dry = runs.filter((x) => !x.r.wet);
  if (!dry.length) return "";
  const rows = (["S", "M", "H"] as Compound[]).map((c) => {
    const list = dry.filter((x) => x.r.c === c).sort((a, b) => a.r.avg - b.r.avg);
    if (!list.length) return "";
    const best = list[0].r.avg;
    return list.map((x, i) => {
      const dd = DRIVERS[x.r.id];
      return `<tr class="${dd.team.id === playerTeam ? "me" : ""}"><td>${i === 0 ? tyreHtml(c) : ""}</td><td><span class="teamdot" style="background:${dd.team.color}"></span>${esc(dd.d.abrev)} <span class="dim small">${SESSION_NAMES[x.kind].replace("Libres ", "L")}</span></td><td class="mono">${x.r.n}</td><td class="mono">${fmtLap(x.r.avg)}</td><td class="mono">${i === 0 ? "" : `+${(x.r.avg - best).toFixed(2)}`}</td><td class="mono ${x.r.deg > 0.12 ? "redt" : ""}">${x.r.deg >= 0 ? "+" : "−"}${Math.abs(x.r.deg).toFixed(2)}</td></tr>`;
    }).join("");
  }).join("");
  return `<div class="panel"><div class="hd"><span class="t">Tandas largas</span></div><div class="bd" style="padding:0">
    <table class="tv"><tr><th></th><th>Piloto</th><th>V</th><th>Ritmo</th><th>Dif.</th><th>Caída/v</th></tr>${rows}</table>
    <div class="small dim" style="padding:6px 10px">Ritmo medio corregido a depósito vacío (para comparar tandas con distinta carga). Caída/v: lo que pierde por vuelta con el desgaste. En rojo, las que caen mucho.</div>
  </div></div>`;
}

// ------------------------------------------------------------ consejos del fin de semana
/**
 * «¿Y ahora qué?»: hasta tres consejos para la próxima sesión, con lo que ya sabe el juego (lo que
 * han medido tus ingenieros, los juegos que quedan, la previsión, la parrilla y las unidades de
 * potencia). Lo primero, lo que cuesta caro si se pasa por alto.
 */
export function nextSteps(wk: Weekend, team: TeamDef, mine: { id: number; d: DriverDef; sets: TyreSet[] }[], outlook: { kind: SessionKind; rain: number }[], rookieWarn?: string): string[] {
  const st = wk.st;
  const next = wk.nextKind();
  if (!next) return [];
  const nameLow = SESSION_NAMES[next];
  const out: string[] = [];
  if (rookieWarn) out.push(rookieWarn);
  // unidad de potencia fuera del cupo (antes de Libres 1 o tras romper parque cerrado)
  if (st.pu) for (const e of mine) {
    if (st.next !== 0 && !st.parcFermeBroken?.[e.id]) continue;
    const p = st.pu[e.id];
    if (p && puPenalty(p)) out.push(`<b>${esc(e.d.abrev)}</b> estrena una unidad de potencia fuera del cupo: <span class="redt">${puPenalty(p)} puestos de sanción</span> en la carrera. Puedes cambiarla abajo, en «Unidades de potencia».`);
  }
  // sanción de la carrera anterior sin cumplir: puestos en la parrilla de esta
  for (const e of mine) { const g = st.gridPens?.[e.id]; if (g) out.push(`<b>${esc(e.d.abrev)}</b> arrastra <span class="redt">${g.places} puestos de sanción</span> en la parrilla de la carrera: ${esc(g.why)} en la carrera anterior.`); }
  const ol = outlook.find((o) => o.kind === next);
  if (ol && ol.rain >= 0.4) {
    const pct = Math.round(ol.rain * 100);
    const what = next.startsWith("FP") ? "las tandas en seco pueden quedarse sin hacer: aprovecha los ratos secos" : isQualiKind(next) ? "conviene marcar tiempo pronto, por si empeora" : "en la parrilla verás con qué neumático recomienda salir el equipo";
    // el intermedio que ha traído Pirelli: el cálido dura más, pero con mucha agua agarra menos (el de lluvia compensa antes)
    const inter = COMPOUNDS.I.variante === "cálido" ? " Pirelli ha traído el <b>intermedio cálido</b>: dura más y aguanta mejor una pista que se seca, pero con mucha agua agarra menos." : "";
    out.push(`Tu meteorólogo da un <b>${pct} %</b> de lluvia en ${nameLow}: ${what}.${inter}`);
  }
  const k = st.knowledge[team.id];
  const fresh = (c: Compound) => Math.min(...mine.map((e) => e.sets.filter((x) => x.c === c && x.laps === 0 && !x.returned && !x.reservedQ3 && !x.conditionalWet).length));
  const pctErr = (c: Compound) => `±${Math.round(k.noise[c] * 100)} %`;
  const cname = (c: Compound) => COMPOUNDS[c].name.toLowerCase();
  if (next.startsWith("FP")) {
    const unknown = DRY.filter((c) => !k.measured[c] && k.noise[c] > 0.08).sort((a, b) => k.noise[b] - k.noise[a]);
    if (unknown.length) out.push(`Tus ingenieros aún no han medido el desgaste del ${unknown.map(cname).join(" ni del ")} (error ${pctErr(unknown[0])}). Una <b>tanda larga</b> de 8 vueltas o más en ${nameLow} lo reduce y afina la estrategia de la carrera.`);
    else out.push(`Ya tenéis medidos los compuestos de seco: en ${nameLow} puedes centrarte en <b>simular la clasificación</b> con blandos.`);
    const reserve = st.sprint ? 3 : 4;
    const s = fresh("S");
    if (s <= reserve) out.push(`Quedan <b>${s} blandos nuevos</b> por piloto: guárdalos para la clasificación (cada salida buena gasta uno).`);
  } else if (isQualiKind(next)) {
    const medTxt = (st.year ?? 2026) >= 2027 ? "medios nuevos" : "medios";
    if (next === "SQ") out.push(`Clasificación sprint: <b>${medTxt}</b> en SQ1 y SQ2 y <b>blandos</b> en SQ3. Te quedan ${fresh("M")} medios y ${fresh("S")} blandos nuevos por piloto.`);
    else out.push(`Te quedan <b>${fresh("S")} blandos nuevos</b> por piloto para Q1, Q2 y Q3: cada salida gasta uno. En Q1 y Q2 mira el corte, no el primer puesto.`);
  } else {
    const grid = wk.grid(next);
    const pen = next === "RACE" ? wk.penalties() : {};
    out.push(`Salís <b>${mine.map((e) => `${esc(e.d.abrev)} ${st.pitLaneStart?.[e.id] ? "PIT" : `P${grid.indexOf(e.id) + 1}`}${pen[e.id] ? ` (sanción de ${pen[e.id]} puestos)` : ""}`).join(" y ")}</b>. En la parrilla eliges estrategia, neumático de salida y gasolina: con «Exacto» no sobra nada si atacas; «Con margen» es más seguro.`);
    const worst = DRY.filter((c) => k.noise[c] > 0.1).sort((a, b) => k.noise[b] - k.noise[a])[0];
    if (next === "RACE" && worst) out.push(`Con el ${cname(worst)} tus ingenieros aún tienen un error de ${pctErr(worst)}: si lo usas, vigila cuánto cae en las primeras vueltas y replanifica en el Muro.`);
  }
  return out.slice(0, 3);
}

// ------------------------------------------------------------ reglajes
const SETUP_ROWS: { k: keyof Setup; name: string; lo: string; hi: string }[] = [
  { k: "a", name: "Carga aerodinámica", lo: "Menos", hi: "Más" },
  { k: "r", name: "Altura", lo: "Baja", hi: "Alta" },
];

/** Carga y altura de tus coches, con lo que cree el ingeniero. Desde la primera clasificación, parque cerrado. */
function setupPanel(wk: Weekend, team: TeamDef, mine: { id: number; name: string }[], pending: boolean): string {
  const ss = wk.st.setup;
  if (!ss) return "";
  const locked = wk.setupLocked(), est = setupEstimate(ss, team), prop = proposedSetup(ss, team);
  const next = wk.nextKind();
  const laps = ss.teams[team.id]?.laps ?? 0, h = setupHalfRange(est.sigma);
  const range = (x: number) => fmtStepRange(x, h);
  const steps = Array.from({ length: SETUP_MAX - SETUP_MIN + 1 }, (_, i) => SETUP_MIN + i);
  const anyCan = !pending && (!locked || mine.some(({ id }) => !!wk.st.parcFermeBroken?.[id]));
  return `<div class="panel"><div class="hd"><span class="t">Reglajes</span>${locked ? `<span class="small yellow">Parque cerrado</span>` : ""}</div><div class="bd">
    <div class="small" style="margin-bottom:6px">El ingeniero cree que el óptimo en seco está en carga <b>${range(est.a)}</b> y en altura <b>${range(est.r)}</b> (${laps ? `${laps} vueltas de libres` : "sin vueltas de libres todavía"}; cuantas más, más afina). Con la pista mojada pide más carga (unos ${fmtStep(WET_SHIFT.a)}) y más altura (${fmtStep(WET_SHIFT.r)}).</div>
    ${mine.map(({ id, name }) => {
      const broken = !!wk.st.parcFermeBroken?.[id];
      const can = (!locked || broken) && !pending;
      const cur = carSetup(ss, id, team, true);
      const breakBtn = locked && !pending && next && isRaceKind(next) && !broken
        ? `<div style="margin-top:4px"><button class="small red" data-bpf="${id}">Romper Parque Cerrado (salir desde Pit Lane)</button></div>`
        : broken ? `<div class="small redt" style="margin-top:4px">Parque cerrado roto · Salida desde Pit Lane (reglaje y UP desbloqueados)</div>` : "";
      return `<div class="setrow"><b>${esc(name)}</b><div class="pl-set">${setupPlanoHtml(cur.a, cur.r, `ps${id}`)}</div>${SETUP_ROWS.map(({ k, name: n, lo, hi }) => `<div class="setline"><span class="small dim">${n}</span><span class="small dim">${lo}</span><div class="seg">${steps.map((v) =>
        `<button data-su="${id}" data-k="${k}" data-v="${v}" class="${cur[k] === v ? "on" : ""}${prop[k] === v ? " prop" : ""}"${can ? "" : " disabled"}>${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}</button>`).join("")}</div><span class="small dim">${hi}</span></div>`).join("")}${breakBtn}</div>${cur.r < est.r - 0.5 ? `<div class="small redt" style="margin-top:2px">Más baja de lo que cree el ingeniero: gana en las curvas rápidas, pero en carrera los bordillos pueden dañar el fondo, y eso no se arregla en boxes.</div>` : ""}`;
    }).join("")}
    ${anyCan && mine.some(({ id }) => ss.cars[id]) ? `<button id="suprop" style="width:100%">Volver a lo que propone el ingeniero</button>` : ""}
    <div class="small dim" style="margin-top:6px">${locked ? "Desde la clasificación el coche no se toca salvo rompiendo el parque cerrado (Art. B3.5.3 / B5.3), lo que obliga a salir desde el Pit Lane." : pending ? "Termina la sesión a medias para cambiar el reglaje." : "El punto marca la propuesta del ingeniero. Más carga: más paso por curva y menos punta, gasta menos goma y sufre más detrás de otro. Más baja: más agarre en las curvas rápidas, pero toca el suelo en las lentas y gasta más. Al acabar cada libre el ingeniero vuelve a montar su propuesta con lo aprendido. Se fija al empezar la clasificación."}</div>
  </div></div>`;
}

function wireSetup(root: HTMLElement, wk: Weekend, team: TeamDef, redraw: () => void) {
  const ss = wk.st.setup;
  if (!ss) return;
  root.querySelectorAll<HTMLButtonElement>("[data-su]").forEach((b) => (b.onclick = () => {
    const id = Number(b.dataset.su), k = b.dataset.k as keyof Setup;
    const cur = { ...carSetup(ss, id, team, true) };
    cur[k] = Number(b.dataset.v);
    ss.cars[id] = cur;
    (ss.manual ??= {})[id] = true;
    redraw();
  }));
  root.querySelectorAll<HTMLButtonElement>("[data-bpf]").forEach((b) => (b.onclick = async () => {
    const id = Number(b.dataset.bpf);
    if (await confirmSheet("¿Romper el parque cerrado de este coche? Desbloqueará su reglaje y sus elementos de UP, pero obligará a salir desde el Pit Lane.", "Romper parque cerrado")) {
      wk.breakParcFerme(id);
      redraw();
    }
  }));
  const rp = root.querySelector<HTMLButtonElement>("#suprop");
  if (rp) rp.onclick = () => { ss.cars = {}; ss.manual = {}; redraw(); };
}

// ------------------------------------------------------------ sala: garaje y pit lane
export function abrir(nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
  const pending = opts.pending ?? null;

  const render = () => {
    const team = TEAMS.find((t) => t.id === s.playerTeam)!;
    if (!st) {
      const cal = calendarOf(s);
      const done = s.round >= cal.length;
      const nextId = done ? null : cal[s.round];
      const minePu = s.equipo && s.pu ? DRIVERS.filter((d) => d.team.id === PLAYER_TEAM_ID) : [];
      return `
        <div class="sala-sec" data-sec="coche">
          <div class="panel"><div class="hd"><span class="t">Próxima cita</span></div><div class="bd">
            ${done
              ? `<div class="small dim">Temporada terminada. Los mecánicos están embalando el garaje para el año que viene.</div>`
              : `<div class="small" style="margin-bottom:8px">Al llegar al circuito podrás ajustar los reglajes, gestionar los juegos de neumáticos, revisar lo que saben tus ingenieros y lanzar las sesiones.</div>
                <button class="red big-cta" id="g-gogp">${flagOf(nextId!)} Ir al ${esc(CIRCUITS[nextId!].gp)}</button>`}
          </div></div>
        </div>
        ${minePu.length ? `<div class="sala-sec" data-sec="banco_motores"><div class="panel"><div class="hd"><span class="t">Unidades de potencia</span></div><div class="bd">${puSummary(s.pu, minePu.map((d) => d.id), minePu.map((d) => d.d.abrev))}<div class="small dim" style="margin-top:4px">Porcentaje de vida gastada de cada unidad (en amarillo, la montada; tachadas, las rotas).</div></div></div></div>` : ""}`;
    }

    const def = CIRCUITS[st.circuitId];
    const track = getTrack(st.circuitId);
    const wk = new Weekend(st, track, TEAMS, s.playerTeam);
    const next = wk.nextKind();
    const outlook = wk.outlook(team.meteo);
    const mine = wk.entrants().filter((e) => e.player);
    const sessions = wk.sessions();
    const nextDay = wk.when(sessions[st.next] ?? "RACE").day;
    const past = st.days.map((d, i) => ({ d, i })).filter(({ i }) => i < nextDay);
    const y2027 = (st.year ?? 2026) >= 2027;
    const cal = calendarOf(s);
    const rookieTarget = cal.length >= 18 ? 2 : 1;
    const rd = s.rookieDone ?? [0, 0];
    const eligibleRookies = eligibleRookiesOf(s, st.year ?? 2027);
    const missingRookies = Math.max(0, rookieTarget - rd[0]) + Math.max(0, rookieTarget - rd[1]);
    const roundsLeft = cal.length - s.round;
    const rookieWarn = y2027 && !s.gp && (next === "FP1" || next === "FP2") && !st.rookieRun && missingRookies > 0 && roundsLeft <= missingRookies + 2
      ? `<b>Sesiones de novatos</b>: faltan <span class="yellow">${missingRookies} ${missingRookies === 1 ? "sesión" : "sesiones"}</span> obligatorias y solo quedan ${roundsLeft} GPs (multa FIA al final del año si no se cumplen).`
      : undefined;
    const tips = nextSteps(wk, team, mine, outlook, rookieWarn);
    const showRookiePanel = y2027 && (next === "FP1" || next === "FP2") && !pending && !s.gp && eligibleRookies.length > 0;
    const heatPanel = st.heatHazard && !st.results.RACE
      ? `<div class="panel"><div class="hd"><span class="t">Alerta de calor</span><span class="small yellow">&gt; 31 °C</span></div><div class="bd small">
          <div style="margin-bottom:6px">Dirección de carrera ha declarado <b>Alerta de calor</b> (Art. B1.5.10). El sistema de refrigeración es obligatorio; si un piloto renuncia al chaleco lleva <b>+0,5 kg de lastre</b> en cabina y más fatiga térmica en el tramo final.</div>
          ${mine.map((e) => {
            const on = st.coolingVest?.[e.id] !== false;
            return `<div class="row" style="margin-top:4px"><b class="grow">${esc(e.d.nombre)}</b><button data-vest="${e.id}" data-on="${on ? "0" : "1"}" class="${on ? "on" : ""}">${on ? "Chaleco sí" : "Sin chaleco (+0,5 kg)"}</button></div>`;
          }).join("")}
        </div></div>`
      : "";
    const rookiePanel = showRookiePanel
      ? `<div class="panel"><div class="hd"><span class="t">Sesiones de novatos</span><span class="small dim">${rd[0]}/${rookieTarget} · ${rd[1]}/${rookieTarget}</span></div><div class="bd small">
          <div style="margin-bottom:6px">Reglamento 2027 (Art. B1.7.3): cada coche debe ceder ${rookieTarget} ${rookieTarget === 1 ? "sesión" : "sesiones"} de FP1 o FP2 a un novato (≤ 2 GPs). Conserva los neumáticos y la UP del titular.</div>
          <div class="row wrap" style="gap:6px">
            <select id="rk-seat"><option value="0">Coche 1 · ${esc(mine[0].d.abrev)} (${rd[0]}/${rookieTarget})</option><option value="1">Coche 2 · ${esc(mine[1].d.abrev)} (${rd[1]}/${rookieTarget})</option></select>
            <select id="rk-drv">${eligibleRookies.map((d) => {
              const myId = s.equipo ? PLAYER_TEAM_ID : s.playerTeam;
              const aff = academyAffinity(d, myId);
              const tag = aff === "propia" ? " · 🎓 Academia" : aff === "socia" ? " · 🎓 Socio" : "";
              return `<option value="${esc(d.abrev)}"${st.rookieRun?.driver.abrev === d.abrev ? " selected" : ""}>${esc(d.nombre)} (${esc(d.abrev)})${tag}</option>`;
            }).join("")}</select>
            <button id="rk-set"${st.rookieRun?.session === next ? ` class="on"` : ""}>${st.rookieRun?.session === next ? "Cambiar" : `Poner en ${next}`}</button>
            ${st.rookieRun?.session === next ? `<button id="rk-clr">Quitar</button>` : ""}
          </div>
          ${st.rookieRun?.session === next ? `<div class="green" style="margin-top:4px">Programado: <b>${esc(st.rookieRun.driver.nombre)}</b> en el coche ${st.rookieRun.seat + 1} para ${next}.</div>` : ""}
        </div></div>`
      : "";
    const allocText = y2027
      ? (st.sprint ? "Sprint: 12 de seco (6 blandos, 4 medios, 2 duros), 6 intermedios y 2 de lluvia." : "13 de seco (8 blandos, 3 medios, 2 duros; S8 reservado para Q3), 5 intermedios y 2 de lluvia.")
      : (st.sprint ? "Sprint: 12 de seco (6 blandos, 4 medios, 2 duros), 6 intermedios y 3 de lluvia." : "13 de seco (8 blandos, 3 medios, 2 duros), 4 intermedios y 3 de lluvia.");

    return `
      <div class="sala-sec" data-sec="coche">
        ${tips.length ? `<div class="panel"><div class="hd"><span class="t">¿Y ahora qué?</span></div><div class="bd small">${tips.map((t) => `<div class="tip">${t}</div>`).join("")}</div></div>` : ""}
        ${heatPanel}
        ${rookiePanel}
        <div class="panel"><div class="hd"><span class="t">Programa y previsión</span></div><div class="bd" style="padding:0">
          ${sessions.map((kind, i) => {
            const w = wk.when(kind);
            const res = st.results[kind];
            const isNext = i === st.next;
            const ol = outlook.find((o) => o.kind === kind);
            const top = res?.[0];
            const myRes = res ? res.map((r, k) => ({ r, k })).filter(({ r }) => DRIVERS[r.id].team.id === s.playerTeam).map(({ r, k }) => `${DRIVERS[r.id].d.abrev} P${k + 1}`).join(" · ") : "";
            return `<div class="list-item${isNext ? " next" : ""}">
              <div style="width:62px" class="small dim up">${wk.dayName(w.day).slice(0, 3)} ${String(Math.floor(w.clock / 60)).padStart(2, "0")}:${String(w.clock % 60).padStart(2, "0")}</div>
              <div class="grow"><b class="up">${SESSION_NAMES[kind]}</b><br><span class="small dim">${res ? `🏁 ${esc(DRIVERS[top!.id].d.abrev)} ${isRaceKind(kind) ? "" : fmtLap(top!.best)} · <span class="yellow">${myRes}</span>` : ol ? `${forecastIcon(ol.rain, w.clock)}lluvia ${Math.round(ol.rain * 100)} % · ${ol.air[0].toFixed(0)}–${ol.air[1].toFixed(0)} °C · asfalto ~${ol.track.toFixed(0)} °C` : ""}</span></div>
              ${res ? `<button data-res="${kind}">Ver</button>` : isNext ? (pending ? `<button class="red" id="g-resume">Reanudar</button>` : `<button id="g-sim" title="El equipo lleva a tus pilotos y se calcula la sesión entera">Simular</button><button class="red" id="g-play">Empezar</button>`) : ""}
            </div>`;
          }).join("")}
          <div class="small dim" style="padding:6px 10px">${next ? `Previsión de tu meteorólogo (fiabilidad ${team.meteo}/100): probabilidad de lluvia durante la sesión y temperaturas. ` : ""}Clima típico: ${esc(def.clima.fuente)}.${past.length ? ` Hasta ahora: ${past.map(({ d, i }) => `${wk.dayName(i).toLowerCase()}, ${SCENARIO_NAMES[d.scenario].toLowerCase()}`).join("; ")}.` : ""}${pending ? ` <span class="yellow">Tienes ${SESSION_NAMES[pending.kind].toLowerCase()} a medias: «Reanudar» la retoma donde la dejaste.</span>` : ""}</div>
        </div></div>
      </div>
      <div class="sala-sec" data-sec="pizarra_reglajes">
        ${setupPanel(wk, team, mine.map((e) => ({ id: e.id, name: e.d.nombre })), !!pending)}
      </div>
      ${st.pu ? `<div class="sala-sec" data-sec="banco_motores">${puPanel(st, mine.map((e) => e.id), mine.map((e) => e.d.nombre), team, raceLapsOf(def, track.length, st.year), track.length / 1000)}</div>` : ""}
      <div class="sala-sec" data-sec="pantallas_muro">
        ${longRunsPanel(weekendLongRuns(st), s.playerTeam)}
        <div class="panel"><div class="hd"><span class="t">Lo que saben tus ingenieros</span></div><div class="bd" style="padding:0">
          ${knowledgeTable(st, track, team, mine[0].d, outlook[0]?.track ?? 30, outlook[0]?.air[1] ?? 20)}
          ${(s.paddock?.rondaActual === (s.round ?? 0) && (s.paddock.pistasGaraje.length || s.paddock.notasEspionaje?.length))
            ? `<div style="padding:6px 10px;border-top:1px solid rgba(255,255,255,.08)" class="small"><b>Pistas de los rivales</b>${s.paddock.pistasGaraje.map((p) => `<div style="margin-top:3px">${p.nota.startsWith("📷") ? "" : "👀 "}${esc(p.nota)}</div>`).join("")}${(s.paddock.notasEspionaje ?? []).map((n) => `<div style="margin-top:3px">${esc(n)}</div>`).join("")}</div>`
            : ""}
        </div></div>
      </div>
      <div class="sala-sec" data-sec="carro_neumaticos">
        <div class="panel"><div class="hd"><span class="t">Tus juegos de neumáticos</span></div><div class="bd">
          ${mine.map((e) => `<div style="margin-bottom:6px"><b>${esc(e.d.nombre)}</b><div class="row wrap small" style="gap:4px;margin-top:3px">${setPills(e.sets)}</div></div>`).join("")}
          <div class="small dim">El porcentaje es la goma que le queda a cada juego; tachados, los devueltos. ${allocText} Tras cada libre se devuelven los más gastados. En carrera en seco hay que usar dos compuestos.</div>
        </div></div>
      </div>`;
  };

  const wire = (root: HTMLElement, redraw: () => void, close: () => void) => {
    if (!st) {
      const go = root.querySelector<HTMLButtonElement>("#g-gogp");
      if (go) go.onclick = () => { close(); empezarFinDeSemana(nav, s); };
      return;
    }
    const team = TEAMS.find((t) => t.id === s.playerTeam)!;
    const track = getTrack(st.circuitId);
    const wk = new Weekend(st, track, TEAMS, s.playerTeam);
    const next = wk.nextKind();
    const saveAndRedraw = () => { saveSeason(s); redraw(); };

    wirePu(st, saveAndRedraw);
    wireSetup(root, wk, team, saveAndRedraw);
    root.querySelectorAll<HTMLButtonElement>("[data-vest]").forEach((b) => (b.onclick = () => {
      const id = Number(b.dataset.vest);
      st.coolingVest = { ...(st.coolingVest ?? {}), [id]: b.dataset.on === "1" };
      saveAndRedraw();
    }));
    const rkSet = root.querySelector<HTMLButtonElement>("#rk-set");
    if (rkSet && (next === "FP1" || next === "FP2")) {
      rkSet.onclick = () => {
        const seat = Number(root.querySelector<HTMLSelectElement>("#rk-seat")!.value) as 0 | 1;
        const abrev = root.querySelector<HTMLSelectElement>("#rk-drv")!.value;
        const driver = eligibleRookiesOf(s, st.year ?? 2027).find((d) => d.abrev === abrev);
        if (driver) { st.rookieRun = { seat, session: next, driver }; saveAndRedraw(); }
      };
    }
    const rkClr = root.querySelector<HTMLButtonElement>("#rk-clr");
    if (rkClr) rkClr.onclick = () => { st.rookieRun = undefined; saveAndRedraw(); };

    const resume = root.querySelector<HTMLButtonElement>("#g-resume");
    if (resume && next && pending) resume.onclick = () => { close(); nav.session(pending.kind, pending); };
    const play = root.querySelector<HTMLButtonElement>("#g-play");
    if (play && next) play.onclick = () => lanzarConGuarda(() => { close(); nav.session(next); });
    const sim = root.querySelector<HTMLButtonElement>("#g-sim");
    if (sim && next) sim.onclick = () => {
      const what = isRaceKind(next)
        ? `¿Simular ${SESSION_NAMES[next].toLowerCase()} sin entrar? El equipo elige la estrategia y lleva a tus pilotos (paradas, neumáticos y lluvia).`
        : `¿Simular ${SESSION_NAMES[next].toLowerCase()} sin entrar? El equipo lleva el programa de tus pilotos.`;
      void confirmSheet(what, "Simular").then((ok) => { if (ok) lanzarConGuarda(() => { close(); nav.simulate(next); }); });
    };
    root.querySelectorAll<HTMLElement>("[data-res]").forEach((b) => (b.onclick = () => {
      const kind = b.dataset.res as SessionKind;
      resultsSheet(kind, st.results[kind]!, s.playerTeam, st.scoring?.[kind], st.summaries?.[kind]);
    }));
  };

  return abrirSalaHoja("Garaje y pit lane", "🔧", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    onClose: opts.onClose,
    subtitulo: st ? CIRCUITS[st.circuitId].gp : "Preparación entre carreras",
  });
}
