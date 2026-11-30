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
import { tunnelHtml, wireTunnel, pkgWeekendHtml, wirePkgWeekend, settlePkg, weekendPkg } from "../tunel";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, resultsTable } from "./comun";
import { longRunsPanel } from "./garaje";

// --------------------------------------------------------------- test de pretemporada (Barcelona, 8 h, marzo)
export function preseasonPanel(s: SeasonState): string {
  if (s.gp) return "";
  if (s.weekend && !s.weekend.preseason) return "";
  const pre = s.preseason;
  if (s.round === 0 && !s.rounds.length && !pre?.done) {
    const paused = !!s.weekend?.preseason && hasSession(getActiveSlot());
    return `<div class="panel"><div class="hd"><span class="t">${flagHtml("🇪🇸")} Test de Pretemporada ${yearOf(s)} · Barcelona</span><span class="small">8 h · marzo</span></div><div class="bd">
      <div class="small" style="margin-bottom:8px">Jornada completa de 8 horas (09:00–17:00) en Barcelona-Catalunya con el tiempo típico de marzo (~8–16 °C, mañanas frescas y riesgo de chubasco). Sirve para rodar a fondo el coche de ${yearOf(s)}, medir las tandas largas de la parrilla y pulir fiabilidad (hasta <b>−5 % averías</b> al completar ≥ 160 vueltas).</div>
      <div class="btnrow" style="padding:0">
        <button class="red" id="preplay">${paused ? "Reanudar test (8 h)" : "Entrar al test (8 h)"}</button>
        ${paused ? "" : `<button id="presim">Simular test (8 h)</button>`}
        <button id="preskip">Saltar al GP 1</button>
      </div>
    </div></div>`;
  }
  if (pre?.done && !pre.skipped && pre.results?.length && s.round === 0) {
    const top = pre.results[0];
    const topD = DRIVERS[top.id];
    const fb = pre.fiabBonus ?? 0;
    return `<div class="panel"><div class="hd"><span class="t">${flagHtml("🇪🇸")} Test de Barcelona ${yearOf(s)}</span><button id="preview">Ver datos</button></div><div class="bd small">
      Mejor tiempo: <b>${topD ? esc(topD.d.nombre) : ""}</b> (${fmtLap(top.best)}) · Tus pilotos: <b>${pre.myLaps ?? 0} vueltas</b>${fb > 0 ? ` · <span class="green">fiabilidad −${(fb * 100).toFixed(1).replace(".", ",")} %</span>` : ""}.
    </div></div>`;
  }
  return "";
}

export function wirePreseason(root: HTMLElement, nav: Nav, s: SeasonState, redraw: () => void, beforeLeave?: () => void) {
  const play = root.querySelector<HTMLButtonElement>("#preplay");
  if (play) play.onclick = () => { beforeLeave?.(); nav.preseason(false); };
  const sim = root.querySelector<HTMLButtonElement>("#presim");
  if (sim) sim.onclick = () => {
    if (confirm(`¿Simular la jornada completa de 8 horas de test en Barcelona? El equipo completará el programa de correlación, tandas largas y vueltas rápidas.`)) {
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
    sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${flagHtml("🇪🇸")} Test de Pretemporada ${yearOf(s)} · Barcelona</h1><button data-close>Cerrar</button></div>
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
  const aduoNote = motorK > 1.01 ? ` · <span class="green">ADUO ×${motorK.toFixed(2).replace(".", ",")}</span>` : "";
  const order = done ? "" : `<div class="devorder">${(Object.keys(DEV_AREAS) as DevArea[]).filter((a) => !(d.aero && a === "aero")).map((a) => `<div class="devrow"><div><b>${DEV_AREAS[a].name}</b><br><span class="small dim">${DEV_AREAS[a].what}${a === "motor" ? ` (tope de la temporada: ${devGainText("motor", cap)}${isWorks(team) ? "" : ", eres cliente"}${aduoNote})` : ""}</span></div><div class="seg">${([1, 2, 3] as DevSize[]).map((z) => {
    const sz = DEV_SIZES[z], ready = s.round + sz.delay, ok = left >= sz.cost && ready < cal.length;
    return `<button data-dev="${a}" data-size="${z}"${ok ? "" : " disabled"} title="${sz.name}: ${sz.cost} M, llega para el ${gp(ready)}">${sz.name}<br><span class="small">${sz.cost} M · ${devGainText(a, devExpect(a, z, ctx.pubK, aeroK, motorK))}</span></button>`;
  }).join("")}</div></div>`).join("")}</div>`;
  const parts = d.parts.slice().sort((a, b) => b.id - a.id);
  let rivalHtml = "";
  if (cal.length > 1) {
    const base = s.grid ?? BASE_TEAMS;
    const seed = s.equipo ? (s.trueSeed ?? s.seed) : s.seed;
    const techM = s.equipo ? rivalTechMult(base, MARKET, s.equipo, seed) : undefined;
    const rMap = rivalDevAt(base, seed, Math.min(s.round, cal.length - 1), cal.length, techM, atrPlan(s));
    const rivals = [...rMap.values()].filter((x) => x.teamId !== s.playerTeam);
    const arrivals = rivals.flatMap((x) => x.arrivals);
    const byGain = rivals.slice().sort((a, b) => (b.aero * AERO_S + b.motor * POWER_S) - (a.aero * AERO_S + a.motor * POWER_S));
    const news = arrivals.map((p) => {
      const icon = p.area === "motor" ? "⚡" : p.verdict === "salto" ? "🚀" : p.verdict === "fallo" ? "⚠️" : "📦";
      const label = p.area === "motor" ? "mejora de unidad de potencia" : p.pulled ? "paquete aerodinámico que no funciona: no lo montan" : p.verdict === "salto" ? "gran salto aerodinámico" : p.verdict === "fallo" ? "paquete aerodinámico que decepciona" : "paquete aerodinámico";
      return `${icon} <b>${esc(p.team)}</b>: ${label}${p.pulled ? "" : ` (${devGainText(p.area, p.real)})`}`;
    });
    const top = byGain.slice(0, 3).map((x) => `${esc(x.team)} (${fmtS(x.aero * AERO_S + x.motor * POWER_S)} · ATR ${x.atr}%)`);
    const tail = byGain.slice(-1)[0];
    rivalHtml = `<div class="small" style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">
      ${news.length ? `<div style="margin-bottom:4px"><b>En el paddock (${gp(Math.min(s.round, cal.length - 1))}):</b><br>${news.join("<br>")}</div>` : ""}
      ${s.round > 0 && byGain.length ? `<div class="dim"><b>Evolución rival (ATR):</b> más avanzan ${top.join(", ")}${tail ? ` · rezagado: ${esc(tail.team)} (${fmtS(tail.aero * AERO_S + tail.motor * POWER_S)} · ATR ${tail.atr}%)` : ""}.</div>` : ""}
    </div>`;
  }
  const tunnelBlock = d.aero
    ? `<div${hasWeekendPkg ? "" : ` class="sala-sec" data-sec="tunel_viento"`}>${tunnelHtml(s, done)}</div><div class="small" style="margin:8px 0 6px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">Motor y fiabilidad se compran con el presupuesto (la fabricación de los paquetes aerodinámicos ya se lleva ${d.aero.reserva} M): las piezas pequeñas y medianas tardan 2 rondas en llegar y las grandes, 3.</div>`
    : `<div class="small" style="margin-bottom:6px">Pide piezas con el presupuesto de la temporada: las pequeñas y medianas tardan 2 rondas en llegar y las grandes, 3. Una de cada cuatro rinde menos de lo que esperaban tus ingenieros. ${cal.length > 1 ? atrText + " " : ""}${s.equipo ? "Los rivales traen paquetes discretos según su director técnico y su cuota ATR de túnel de viento (70–120 %)." : "Los rivales traen paquetes discretos a lo largo del año según su cuota ATR de túnel de viento (70–120 %): unos aciertan grandes saltos y otros tropiezan."}</div>`;

  return `<div class="panel"><div class="hd"><span class="t">Desarrollo del coche</span><span class="small">Quedan <b>${String(left).replace(".", ",")} M</b> de ${d.budget} M</span></div><div class="bd">
    ${tunnelBlock}
    <div class="sala-sec" data-sec="mesa_planos">
      ${devPlanoHtml(d, s.round, (r) => (r < cal.length ? CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "") : "después de la última carrera"))}
      ${now.aero || now.motor || now.fiab ? `<div class="small" style="margin-bottom:6px">Ya en el coche: ${[now.aero ? `aerodinámica ${devGainText("aero", now.aero)}` : "", now.motor ? `motor ${devGainText("motor", now.motor)}` : "", now.fiab ? `fiabilidad ${devGainText("fiab", now.fiab)}` : ""].filter(Boolean).join(" · ")}.</div>` : ""}
      ${order}
      ${parts.length ? `<div class="devparts">${parts.map((p) => {
        const arrived = p.ready <= s.round, k = p.real / Math.max(1e-9, p.expect);
        const verdict = !arrived ? `<span class="dim">en fábrica: llega al ${gp(p.ready)}</span>` : `montada: <b class="${k < 0.75 ? "red" : k > 1.12 ? "green" : ""}">${devGainText(p.area, p.real)}</b>${k < 0.75 ? " (decepciona)" : k > 1.12 ? " (mejor de lo esperado)" : ""}`;
        return `<div class="devpart"><b>${DEV_AREAS[p.area].name}</b> <span class="dim">· ${DEV_SIZES[p.size].name.toLowerCase()} · se esperaba ${devGainText(p.area, p.expect)}</span><br><span class="small">${verdict}</span></div>`;
      }).join("")}</div>` : ""}
      ${rivalHtml}
    </div>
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
