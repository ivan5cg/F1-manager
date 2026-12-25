import { TEAMS, BASE_TEAMS, MARKET, CIRCUITS, DRIVERS, getTrack, calendarOf, devContext, devBonuses, atrPlan, myAtr, ensureAeroPkgs, useSeason } from "../data";
import { rivalTechMult } from "../../sim/market";
import { DEV_AREAS, DEV_SIZES, motorCapFor, DevArea, DevSize, devLeft, devExpect, orderPart, isWorks, devGains, rivalDevAt, atrMult, atrMidRound } from "../../sim/development";
import { esc, fmtLap, flagHtml, sheet } from "../common";
import type { SeasonState } from "../../sim/season";
import { Weekend } from "../../sim/weekend";
import type { SessionKind, TeamDef } from "../../sim/session";
import { yearOf } from "../nextSeason";
import { saveSeason, hasSession, getActiveSlot } from "../store";
import { devPlanoHtml } from "../planos";
import { tunnelHtml, tunnelFacts, tunnelHelp, wireTunnel, pkgWeekendHtml, wirePkgWeekend, settlePkg, weekendPkg } from "../tunel";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, resultsTable } from "./comun";
import { longRunsPanel } from "./garaje";

// --------------------------------------------------------------- test de pretemporada (Barcelona 2026: 8 h, marzo; Baréin 2027+: 9 h, febrero)
const preInfo = (s: SeasonState) => (yearOf(s) >= 2027
  ? { flag: "🇧🇭", city: "Baréin", circuit: "Sakhir", month: "febrero", hours: 9, desc: "el calor seco típico de febrero en el desierto (~22–30 °C, asfalto abrasivo y viento)" }
  : { flag: "🇪🇸", city: "Barcelona", circuit: "Barcelona-Catalunya", month: "marzo", hours: 8, desc: "el tiempo típico de marzo (~8–16 °C, mañanas frescas y riesgo de chubasco)" });

export function preseasonPanel(s: SeasonState): string {
  if (s.gp) return "";
  if (s.weekend && !s.weekend.preseason) return "";
  const pre = s.preseason;
  const info = preInfo(s);
  if (s.round === 0 && !s.rounds.length && !pre?.done) {
    const paused = !!s.weekend?.preseason && hasSession(getActiveSlot());
    return `<div class="panel"><div class="hd"><span class="t">${flagHtml(info.flag)} Test de Pretemporada ${yearOf(s)} · ${info.city}</span><span class="small">${info.hours} h · ${info.month}</span></div><div class="bd">
      <div class="small" style="margin-bottom:8px">Jornada completa de ${info.hours} horas en ${info.circuit} con ${info.desc}. Sirve para rodar a fondo el coche de ${yearOf(s)}, medir las tandas largas de la parrilla y pulir fiabilidad (hasta <b>−5 % averías</b> al completar ≥ 160 vueltas).</div>
      <div class="btnrow" style="padding:0">
        <button class="red" id="preplay">${paused ? `Reanudar test (${info.hours} h)` : `Entrar al test (${info.hours} h)`}</button>
        ${paused ? "" : `<button id="presim">Simular test (${info.hours} h)</button>`}
        <button id="preskip">Saltar al GP 1</button>
      </div>
    </div></div>`;
  }
  if (pre?.done && !pre.skipped && pre.results?.length && s.round === 0) {
    const top = pre.results[0];
    const topD = DRIVERS[top.id];
    const fb = pre.fiabBonus ?? 0;
    return `<div class="panel"><div class="hd"><span class="t">${flagHtml(info.flag)} Test de ${info.city} ${yearOf(s)}</span><button id="preview">Ver datos</button></div><div class="bd small">
      Mejor tiempo: <b>${topD ? esc(topD.d.nombre) : ""}</b> (${fmtLap(top.best)}) · Tus pilotos: <b>${pre.myLaps ?? 0} vueltas</b>${fb > 0 ? ` · <span class="green">fiabilidad −${(fb * 100).toFixed(1).replace(".", ",")} %</span>` : ""}.
    </div></div>`;
  }
  return "";
}

export function wirePreseason(root: HTMLElement, nav: Nav, s: SeasonState, redraw: () => void, beforeLeave?: () => void) {
  const info = preInfo(s);
  const play = root.querySelector<HTMLButtonElement>("#preplay");
  if (play) play.onclick = () => { beforeLeave?.(); nav.preseason(false); };
  const sim = root.querySelector<HTMLButtonElement>("#presim");
  if (sim) sim.onclick = () => {
    if (confirm(`¿Simular la jornada completa de ${info.hours} horas de test en ${info.city}? El equipo completará el programa de correlación, tandas largas y vueltas rápidas.`)) {
      beforeLeave?.();
      nav.preseason(true);
    }
  };
  const skip = root.querySelector<HTMLButtonElement>("#preskip");
  if (skip) skip.onclick = () => {
    s.preseason = { done: true, skipped: true };
    if (s.weekend?.preseason) s.weekend = null;
    saveSeason(s);
    redraw();
  };
  const view = root.querySelector<HTMLButtonElement>("#preview");
  if (view && s.preseason?.results) view.onclick = () => {
    const pre = s.preseason!;
    const lr = pre.longRuns?.length ? longRunsPanel(pre.longRuns.map((r) => ({ kind: "TEST" as SessionKind, r })), s.playerTeam) : "";
    sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${flagHtml(info.flag)} Test de Pretemporada ${yearOf(s)} · ${info.city}</h1><button data-close>Cerrar</button></div>
      ${resultsTable("TEST", pre.results!, s.playerTeam)}
      ${lr}
      <button data-close style="width:100%;margin-top:10px">Cerrar</button>`);
  };
}

// --------------------------------------------------------------- desarrollo
const AERO_S = 0.98, POWER_S = 0.22;
const fmtS = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x).toFixed(2).replace(".", ",")} s`;
function devGainText(area: DevArea, x: number): string {
  if (area === "aero") return `${fmtS(x * AERO_S)}/vuelta`;
  if (area === "motor") return `${fmtS(x * POWER_S)}/vuelta`;
  return `−${Math.round(x * 100)} % averías`;
}

function devPanel(s: SeasonState, team: TeamDef, cal: string[], done: boolean, hasWeekendPkg: boolean): string {
  const d = s.dev;
  if (!d) return "";
  const ctx = devContext(s), left = devLeft(d);
  const { topPotencia, motorK } = devBonuses(s);
  const gp = (r: number) => (r < cal.length ? esc(CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "")) : "después de la última carrera");
  const atrNow = myAtr(s, s.round), aeroK = atrMult(atrNow);
  const midR = atrMidRound(cal.length);
  const atrNext = midR !== null && s.round < midR ? null : atrNow;
  const atrText = `Tu cuota ATR de túnel de viento y CFD: <b>${atrNow} %</b> (las piezas aerodinámicas rinden ×${aeroK.toFixed(2).replace(".", ",")}). ${
    midR === null ? "" : atrNext === null ? `Se revisa con la clasificación de constructores tras el ${gp(midR - 1)}: cuanto peor vayas, más túnel.` : "Revisada a mitad de año con la clasificación de constructores."}`;
  const cap = motorCapFor(team, topPotencia);
  const now = devGains(d, s.round, isWorks(team), cap);
  const ICON: Record<DevArea, string> = { aero: "🌀", motor: "⚡", fiab: "🔧" };
  const order = done ? "" : `<div class="devorder">${(Object.keys(DEV_AREAS) as DevArea[]).filter((a) => !(d.aero && a === "aero")).map((a) => `<div class="devrow"><div class="dv-h"><span class="dv-i">${ICON[a]}</span><b>${DEV_AREAS[a].name}</b><span class="dim small">${a === "motor" ? `tope ${devGainText("motor", cap)}${isWorks(team) ? "" : " · cliente"}${motorK > 1.01 ? ` · <span class="green">ADUO ×${motorK.toFixed(2).replace(".", ",")}</span>` : ""}` : DEV_AREAS[a].what}</span></div><div class="seg">${([1, 2, 3] as DevSize[]).map((z) => {
    const sz = DEV_SIZES[z], ready = s.round + sz.delay, ok = left >= sz.cost && ready < cal.length;
    return `<button data-dev="${a}" data-size="${z}"${ok ? "" : " disabled"} title="${sz.name}: ${sz.cost} M, llega para el ${gp(ready)}">${sz.name}<br><span class="small">${sz.cost} M · ${devGainText(a, devExpect(a, z, ctx.pubK, aeroK, motorK))}</span></button>`;
  }).join("")}</div></div>`).join("")}</div>`;
  const parts = d.parts.slice().sort((a, b) => b.id - a.id);
  const partsHtml = parts.length ? `<div class="dv-parts">${parts.map((p) => {
    const arrived = p.ready <= s.round, k = p.real / Math.max(1e-9, p.expect);
    const [icon, val, cls, note] = !arrived ? ["🏭", devGainText(p.area, p.expect), "dim", `en fábrica · llega al ${gp(p.ready)}`]
      : k < 0.75 ? ["⚠️", devGainText(p.area, p.real), "redt", `decepciona · esperado ${devGainText(p.area, p.expect)}`]
      : ["✓", devGainText(p.area, p.real), k > 1.12 ? "green" : "", k > 1.12 ? `mejor de lo esperado (${devGainText(p.area, p.expect)})` : "montada"];
    return `<div class="dv-part"><span class="dv-i">${ICON[p.area]}</span><span class="grow"><b>${DEV_AREAS[p.area].name}</b> <span class="dim small">${DEV_SIZES[p.size].name.toLowerCase()}</span><br><small class="dim">${note}</small></span><b class="${cls}">${icon} ${val}</b></div>`;
  }).join("")}</div>` : "";

  // rivales: lo que llega esta ronda y cuánto ha avanzado cada uno (barras)
  let rivalHtml = "";
  if (cal.length > 1) {
    const base = s.grid ?? BASE_TEAMS;
    const seed = s.equipo ? (s.trueSeed ?? s.seed) : s.seed;
    const techM = s.equipo ? rivalTechMult(base, MARKET, s.equipo, seed) : undefined;
    const rMap = rivalDevAt(base, seed, Math.min(s.round, cal.length - 1), cal.length, techM, atrPlan(s));
    const rivals = [...rMap.values()].filter((x) => x.teamId !== s.playerTeam);
    const arrivals = rivals.flatMap((x) => x.arrivals);
    const gainOf = (x: (typeof rivals)[number]) => x.aero * AERO_S + x.motor * POWER_S;
    const byGain = rivals.slice().sort((a, b) => gainOf(b) - gainOf(a));
    const news = arrivals.map((p) => {
      const icon = p.area === "motor" ? "⚡" : p.verdict === "salto" ? "🚀" : p.verdict === "fallo" ? "⚠️" : "📦";
      const label = p.area === "motor" ? "mejora de unidad de potencia" : p.pulled ? "paquete que no funciona: no lo montan" : p.verdict === "salto" ? "gran salto aerodinámico" : p.verdict === "fallo" ? "paquete que decepciona" : "paquete aerodinámico";
      return `<div class="dv-news">${icon} <b>${esc(p.team)}</b> <span class="grow">${label}</span>${p.pulled ? "" : `<b>${devGainText(p.area, p.real)}</b>`}</div>`;
    });
    const maxG = Math.max(1e-6, ...byGain.map(gainOf));
    const colorOf = (id: string) => (s.grid ?? BASE_TEAMS).find((t) => t.id === id)?.color ?? "#888";
    const bars = s.round > 0 && byGain.length ? `<div class="dv-sub">Lo que han avanzado los rivales <span class="dim">(ATR)</span></div><div class="dv-bars">${byGain.map((x) => `<div class="dv-bar"><span class="nm">${esc(x.team)}</span><i><i style="width:${(Math.max(0, gainOf(x)) / maxG) * 100}%;background:${colorOf(x.teamId)}"></i></i><b>${fmtS(gainOf(x))}</b><span class="dim small">${x.atr}%</span></div>`).join("")}</div>` : "";
    rivalHtml = news.length || bars ? `<div class="dv-sec"><div class="dv-sub">En el paddock · ${gp(Math.min(s.round, cal.length - 1))}</div>${news.length ? news.join("") : `<div class="dim small">Nadie estrena piezas esta ronda.</div>`}${bars}</div>` : "";
  }

  // resumen arriba: presupuesto, cuota ATR y lo que viene del túnel
  const tf = d.aero ? tunnelFacts(s) : null;
  const atrShow = tf ? tf.atr : atrNow;
  const tile = (k: string, v: string, sub: string, extra = "") => `<div class="dv-tile"><i>${k}</i><b>${v}</b>${extra}<span>${sub}</span></div>`;
  const tiles = `<div class="dv-tiles">
    ${tile("Presupuesto", `${String(left).replace(".", ",")} M`, d.aero ? `libres de ${d.budget} M (${d.aero.reserva} M al túnel)` : `libres de ${d.budget} M`, `<em class="meter"><em style="width:${Math.max(0, Math.min(100, (left / d.budget) * 100))}%"></em></em>`)}
    ${cal.length > 1 ? tile("Túnel · ATR", `${atrShow} %`, midR !== null && s.round < midR ? `se revisa tras el ${gp(midR - 1)}` : "revisada a mitad de año", `<em class="meter atr"><em style="left:${((atrShow - 70) / 50) * 100}%"></em></em>`) : ""}
    ${tf ? tile(tf.nextGp ? "Próximo paquete" : "Año que viene", `${tf.fmtExp}`, tf.nextGp ? `llega al ${esc(tf.nextGp)}` : "las horas de este periodo") : ""}
  </div>`;
  const installed = now.aero || now.motor || now.fiab ? `<div class="dv-chips"><span class="dim small">Ya en el coche</span>${[now.aero ? `🌀 ${devGainText("aero", now.aero)}` : "", now.motor ? `⚡ ${devGainText("motor", now.motor)}` : "", now.fiab ? `🔧 ${devGainText("fiab", now.fiab)}` : ""].filter(Boolean).map((x) => `<span class="chip">${x}</span>`).join("")}</div>` : "";
  const help = `<details class="fold dv-help"><summary>¿Cómo funciona?</summary><div class="small">
    ${d.aero ? tunnelHelp(s) : `<p>${atrText}</p>`}
    <p>${d.aero ? `Motor y fiabilidad se compran con el presupuesto (la fabricación de los paquetes aerodinámicos ya se lleva ${d.aero.reserva} M)` : "Las piezas se piden con el presupuesto de la temporada"}: las pequeñas y medianas tardan 2 rondas en llegar y las grandes, 3. ${d.aero ? "Una de cada ocho" : "Una de cada cuatro"} rinde menos de lo que esperaban tus ingenieros.</p>
    <p>${s.equipo ? "Los rivales traen paquetes según su director técnico y su cuota ATR (70–120 %)." : "Los rivales traen paquetes a lo largo del año según su cuota ATR (70–120 %): unos aciertan grandes saltos y otros tropiezan."}</p>
  </div></details>`;

  return `<div class="panel"><div class="hd"><span class="t">Desarrollo del coche</span></div><div class="bd">
    ${tiles}
    ${d.aero ? `<div${hasWeekendPkg ? "" : ` class="sala-sec" data-sec="tunel_viento"`}>${tunnelHtml(s, done)}</div>` : ""}
    <div class="sala-sec" data-sec="mesa_planos">
      <div class="tun-hd" style="margin-top:10px"><b>Piezas</b><span>${d.aero ? "motor y fiabilidad · " : ""}pequeñas y medianas en 2 rondas, grandes en 3</span></div>
      ${devPlanoHtml(d, s.round, (r) => (r < cal.length ? CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "") : "después de la última carrera"))}
      ${installed}
      ${order}
      ${partsHtml}
      ${rivalHtml}
    </div>
    ${help}
  </div></div>`;
}

function wireDev(root: HTMLElement, s: SeasonState, redraw: () => void) {
  if (!s.dev) return;
  const ctx = devContext(s);
  const { motorK } = devBonuses(s);
  root.querySelectorAll<HTMLButtonElement>("[data-dev]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.dev as DevArea, z = Number(b.dataset.size) as DevSize, sz = DEV_SIZES[z];
    if (!confirm(`¿Pedir una pieza ${sz.name.toLowerCase()} de ${DEV_AREAS[a].name.toLowerCase()} por ${sz.cost} M? Llega en ${sz.delay} rondas.`)) return;
    if (orderPart(s.dev!, a, z, s.round, s.seed, ctx.pubK, ctx.realK, atrMult(myAtr(s, s.round)), motorK)) { saveSeason(s); redraw(); }
  }));
}

// ------------------------------------------------------------ sala: oficina técnica
export function abrir(nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const pending = opts.pending ?? null;

  const makeWk = () => {
    const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
    if (!st) return null;
    const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
    if (!s.gp && settlePkg(s, wk)) saveSeason(s);
    return wk;
  };

  const render = () => {
    if (s.gp) {
      return `<div class="panel"><div class="hd"><span class="t">Oficina técnica</span></div><div class="bd small dim">El desarrollo por piezas, el túnel de viento y el test de Barcelona se gestionan en el modo temporada.</div></div>`;
    }
    if (ensureAeroPkgs(s)) { saveSeason(s); useSeason(s); }
    const cal = calendarOf(s);
    const done = s.round >= cal.length;
    const team = TEAMS.find((t) => t.id === s.playerTeam)!;
    const wk = makeWk();
    const hasPkg = !!(wk && weekendPkg(s));
    const pre = preseasonPanel(s);
    const enFinde = !!(s.weekend && !s.weekend.preseason);
    if (enFinde) {
      return `
        ${hasPkg ? `<div class="sala-sec" data-sec="tunel_viento">${pkgWeekendHtml(s, wk!, !!pending)}</div>` : `<div class="panel"><div class="hd"><span class="t">📐 Oficina técnica · en el circuito</span></div><div class="bd small dim">No hay ningún paquete nuevo pendiente de medir o montar este fin de semana. El túnel de viento, el banco de motor y los pedidos de fábrica se gestionan en <b>La fábrica</b> entre carreras.</div></div>`}
        <details class="panel fold"><summary>Ver resumen de desarrollo de la fábrica</summary><div class="bd" style="padding:6px 0 0">${devPanel(s, team, cal, done, hasPkg)}</div></details>`;
    }
    return `
      ${pre ? `<div class="sala-sec" data-sec="pretemporada">${pre}</div>` : ""}
      ${hasPkg ? `<div class="sala-sec" data-sec="tunel_viento">${pkgWeekendHtml(s, wk!, !!pending)}</div>` : ""}
      ${devPanel(s, team, cal, done, hasPkg)}`;
  };

  const wire = (root: HTMLElement, redraw: () => void, close: () => void) => {
    if (s.gp) return;
    const wk = makeWk();
    wirePreseason(root, nav, s, redraw, close);
    wireDev(root, s, redraw);
    wireTunnel(s, redraw);
    if (wk) wirePkgWeekend(s, wk, () => { saveSeason(s); redraw(); });
  };

  return abrirSalaHoja("Oficina técnica", "📐", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    subtitulo: "Desarrollo, túnel de viento y test",
  });
}
