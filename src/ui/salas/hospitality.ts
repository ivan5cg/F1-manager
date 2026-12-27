import { TEAMS, DRIVERS, calendarOf, useSeason } from "../data";
import { closeAllSheets, esc } from "../common";
import { necesitaReunion } from "../reunion";
import { SeasonState, driverStandings } from "../../sim/season";
import { myTeamPanel } from "../teamBuilder";
import { yearOf } from "../temporadaMeta";
import { saveSeason } from "../store";
import { helmetSvg, teamCrest } from "../visual";
import { moodPanel } from "../vestuario";
import { galaHtml, galaOf, trophyRoomHtml } from "../ritual";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, lanzarConGuarda, ord } from "./comun";

/** Tarjeta de tus pilotos para equipos reales (en «crear equipo» ya está `myTeamPanel`). */
function realTeamDriversPanel(s: SeasonState): string {
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const ds = driverStandings(s, DRIVERS.length);
  const mine = DRIVERS.filter((d) => d.team.id === s.playerTeam);
  return `<div class="panel"><div class="hd"><span class="t">${esc(team.nombre)} · Tus pilotos</span><span class="small dim">motor ${esc(team.motor)}</span></div><div class="bd">
    ${mine.map((d) => {
      const pos = ds.findIndex((x) => x.id === d.id);
      const pts = pos >= 0 ? ds[pos].points : 0;
      return `<div class="row" style="gap:8px;margin:4px 0">${helmetSvg(team.color, d.d.numero, d.d.abrev, 32, d.d.nombre)}<div class="grow"><b>#${d.d.numero} ${esc(d.d.nombre)}</b><br><span class="small dim">Ritmo ${d.d.ritmo} · Neumáticos ${d.d.neumaticos} · Lluvia ${d.d.lluvia}</span></div>${!s.gp && s.rounds.length && pos >= 0 ? `<span class="small mono"><b>${ord(pos + 1)}</b> (${pts} pts)</span>` : ""}</div>`;
    }).join("")}
  </div></div>`;
}

// ------------------------------------------------------------ sala: hospitality del equipo
export function abrir(nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  // antes de la carrera, la reunión de estrategia (PLAN-PADDOCK-GP.md, fase 1): se abre al ir a la carrera
  const reunionHtml = () => (!opts.pending && necesitaReunion(s)
    ? `<div class="panel"><div class="hd"><span class="t">🧠 Reunión de estrategia</span></div><div class="bd small">Antes de la carrera, con el estratega, tus pilotos y sus ingenieros: el plan A y el plan B de cada piloto y las reglas entre ellos.<div style="margin-top:8px"><button class="red" id="h-reunion" style="width:100%">Empezar la reunión</button></div></div></div>`
    : "");

  const render = () => {
    if (s.gp) {
      return `<div class="sala-sec" data-sec="mesa_reunion">${reunionHtml()}${realTeamDriversPanel(s)}</div>
        <div class="sala-sec" data-sec="vitrina_trofeos"><div class="panel"><div class="hd"><span class="t">🏆 Sala de trofeos</span></div><div class="bd small dim">La moral del vestuario, los fichajes y la sala de trofeos se acumulan en el modo temporada.</div></div></div>`;
    }
    const cal = calendarOf(s);
    const done = s.round >= cal.length;
    const canSwap = !done && !!s.dev && !(s.weekend && s.weekend.next > 0);
    const trophies = trophyRoomHtml(s).replace(/^<details /, "<details open ");

    return `
      <div class="sala-sec" data-sec="mesa_reunion">
        ${reunionHtml()}
        ${done ? galaHtml(galaOf(s), yearOf(s)) : moodPanel(s)}
        ${s.equipo ? myTeamPanel(s, TEAMS) : realTeamDriversPanel(s)}
        ${canSwap ? `<div style="margin:0 0 10px"><button id="h-swapbtn" style="width:100%">Cambiar un piloto (libres, F2 u otro equipo)</button></div>` : ""}
      </div>
      <div class="sala-sec" data-sec="vitrina_trofeos">
        ${trophies || `<div class="panel"><div class="hd"><span class="t">🏆 Sala de trofeos</span></div><div class="bd small dim">Todavía no hay podios ni hitos en la vitrina. Tu primer podio aparecerá aquí.</div></div>`}
      </div>`;
  };

  const wire = (root: HTMLElement, redraw: () => void) => {
    const rb = root.querySelector<HTMLButtonElement>("#h-reunion");
    if (rb) rb.onclick = () => { closeAllSheets(); lanzarConGuarda(() => nav.session("RACE")); };
    const sb = root.querySelector<HTMLButtonElement>("#h-swapbtn");
    if (sb) sb.onclick = () => { void import("../nextSeason").then((m) => m.swapSheet(s, () => { saveSeason(s); useSeason(s); redraw(); })); };
  };

  return abrirSalaHoja("Hospitality", s.equipo ? teamCrest(s.equipo, 18) : "🥂", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    onClose: opts.onClose,
    subtitulo: `${team.nombre} · Vestuario y trofeos`,
  });
}
