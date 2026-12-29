import { TEAMS, BASE_TEAMS, MARKET, CIRCUITS, DRIVERS, getTrack, calendarOf, devBonuses, atrPlan, ensureAeroPkgs, useSeason } from "../data";
import { rivalTechMult } from "../../sim/market";
import { motorCapFor, isWorks, devGains, rivalDevAt, atrMidRound } from "../../sim/development";
import { AERO_S, POWER_S, fmtDevS as fmtS, devGainText, focoHtml, wireFoco, cuentasHtml, misCuentas, mejoraEnCurso, ritmoDinero, segundosMejora, fmtM } from "../devPanel";
import { esc, fmtLap, flagHtml, sheet, confirmSheet } from "../common";
import type { SeasonState } from "../../sim/season";
import { WeekendInfo } from "../../sim/weekendInfo";
import type { SessionKind, TeamDef } from "../../sim/sessionMeta";
import { yearOf } from "../temporadaMeta";
import { saveSeason, hasSession, getActiveSlot } from "../store";
import { devPlanoHtml } from "../planos";
import { mejorasHtml, tunnelFacts, tunnelHelp, pkgWeekendHtml, wirePkgWeekend, settlePkg, weekendPkg } from "../tunel";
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
  if (sim) sim.onclick = async () => {
    if (await confirmSheet(`¿Simular la jornada completa de ${info.hours} horas de test en ${info.city}? El equipo completará el programa de correlación, tandas largas y vueltas rápidas.`, "Simular test")) {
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
// devGainText, AERO_S, POWER_S, fmtS vienen de ../devPanel

function devPanel(s: SeasonState, team: TeamDef, cal: string[], done: boolean, hasWeekendPkg: boolean): string {
  const d = s.dev;
  if (!d) return "";
  const { topPotencia } = devBonuses(s);
  const gp = (r: number) => (r < cal.length ? esc(CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "")) : "después de la última carrera");
  const midR = atrMidRound(cal.length);
  const now = devGains(d, s.round, isWorks(team), motorCapFor(team, topPotencia));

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

  // resumen arriba: la mejora que viene, el dinero que lleva y la cuota de túnel
  const m = mejoraEnCurso(s), dinero = ritmoDinero(m.rinde), ultima = misCuentas(s).at(-1);
  const tf = tunnelFacts(s);
  const tile = (k: string, v: string, sub: string, extra = "") => `<div class="dv-tile"><i>${k}</i><b>${v}</b>${extra}<span>${sub}</span></div>`;
  const tiles = `<div class="dv-tiles">
    ${m.gp ? tile("Próxima mejora", fmtS(segundosMejora(m.de(m.foco))), `por vuelta · ${esc(m.gp)}`) : tile("Año que viene", "🔭", "se trabaja en el coche nuevo")}
    ${tile("Dinero", ultima ? fmtM(ultima.total) : "—", `${ultima ? "última carrera · " : ""}<span class="${dinero.cls}">${dinero.txt}</span>`)}
    ${cal.length > 1 ? tile("Túnel · ATR", `${tf.atr} %`, midR !== null && s.round < midR ? `se revisa tras el ${gp(midR - 1)}` : "revisada a mitad de año", `<em class="meter atr"><em style="left:${((tf.atr - 70) / 50) * 100}%"></em></em>`) : ""}
  </div>`;
  const installed = now.aero || now.motor || now.fiab ? `<div class="dv-chips"><span class="dim small">Ya en el coche</span>${[now.aero ? `🌀 ${devGainText("aero", now.aero)}` : "", now.motor ? `⚡ ${devGainText("motor", now.motor)}` : "", now.fiab ? `🔧 ${devGainText("fiab", now.fiab)}` : ""].filter(Boolean).map((x) => `<span class="chip">${x}</span>`).join("")}</div>` : "";
  const help = `<details class="fold dv-help"><summary>¿Cómo funciona?</summary><div class="small">${tunnelHelp(s)}</div></details>`;

  return `<div class="panel"><div class="hd"><span class="t">Desarrollo del coche</span></div><div class="bd">
    ${tiles}
    <div${hasWeekendPkg ? "" : ` class="sala-sec" data-sec="tunel_viento"`}>${done ? "" : focoHtml(s, false)}</div>
    ${cuentasHtml(s)}
    <div class="sala-sec" data-sec="mesa_planos">
      ${mejorasHtml(s)}
      ${installed}
      ${d.parts.length || d.aero?.pkgs.length ? devPlanoHtml(d, s.round, (x) => gp(x)) : ""}
      ${rivalHtml}
    </div>
    ${help}
  </div></div>`;
}

// ------------------------------------------------------------ sala: oficina técnica
export function abrir(nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const pending = opts.pending ?? null;

  const makeWk = () => {
    const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
    if (!st) return null;
    const wk = new WeekendInfo(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
    if (!s.gp && settlePkg(s, wk)) saveSeason(s);
    return wk;
  };

  const render = () => {
    if (s.gp) {
      return `<div class="panel"><div class="hd"><span class="t">Oficina técnica</span></div><div class="bd small dim">El desarrollo del coche y el test de Barcelona se gestionan en el modo temporada.</div></div>`;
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
    wireFoco(root, s, redraw);
    if (wk) wirePkgWeekend(s, wk, () => { saveSeason(s); redraw(); });
  };

  return abrirSalaHoja("Oficina técnica", "📐", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    onClose: opts.onClose,
    subtitulo: "Desarrollo, túnel de viento y test",
  });
}
