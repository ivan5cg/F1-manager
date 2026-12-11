import { CIRCUITS, TEAMS, getTrack } from "../data";
import { esc, flagHtml } from "../common";
import type { SeasonState } from "../../sim/season";
import { Weekend } from "../../sim/weekend";
import { newsPanel, swapsPanel, yearOf } from "../nextSeason";
import { saveSeason } from "../store";
import { headlines, portadaHtml } from "../prensa";
import { prensaHtml, wirePrensa } from "../vestuario";
import { previaHtml } from "../ritual";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja } from "./comun";

// ------------------------------------------------------------ sala: sala de prensa (FIA)
export function abrir(_nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
  const pending = opts.pending ?? null;

  const render = () => {
    let atrilHtml = "";
    if (st) {
      const track = getTrack(st.circuitId);
      const team = TEAMS.find((t) => t.id === s.playerTeam)!;
      const wk = new Weekend(st, track, TEAMS, s.playerTeam);
      const next = wk.nextKind();
      const raceRain = wk.outlook(team.meteo).find((o) => o.kind === "RACE")?.rain;
      const press = next === "RACE" && !pending && !s.gp ? prensaHtml(s, st) : "";
      const prev = previaHtml(s, st, raceRain);
      atrilHtml = `${press}${prev}${!press && !s.gp ? `<div class="panel"><div class="hd"><span class="t">🎙️ Rueda de prensa</span></div><div class="bd small dim">${pending ? "Termina la sesión a medias para atender a la prensa." : "La rueda de prensa del equipo se abre antes de la carrera."}</div></div>` : ""}`;
    } else if (!s.gp) {
      atrilHtml = `<div class="panel"><div class="hd"><span class="t">🎙️ Rueda de prensa</span></div><div class="bd small dim">Al llegar al circuito podrás ver la previa del gran premio y responder a los periodistas antes de la carrera.</div></div>`;
    }

    // Portadas de las carreras ya disputadas (de la más reciente a la primera)
    const withPortada = s.rounds.filter((r) => r.summary).slice().reverse();
    let portadasHtml = "";
    if (withPortada.length) {
      const latest = withPortada[0];
      const c0 = CIRCUITS[latest.circuitId];
      const older = withPortada.slice(1);
      portadasHtml = `
        ${portadaHtml(headlines(latest.summary!, latest.race, c0.gp, s.playerTeam, latest.raceTable), `Edición del lunes · ${c0.gp.replace("Gran Premio de ", "GP de ")}`)}
        ${older.length ? `<details class="panel fold"><summary>📰 Portadas anteriores (${older.length})</summary><div class="bd" style="padding:6px 0 0">${older.map((r) => {
          const c = CIRCUITS[r.circuitId];
          return `<div style="margin-bottom:8px">${portadaHtml(headlines(r.summary!, r.race, c.gp, s.playerTeam, r.raceTable), `${flagHtml(c.bandera)} Ronda ${r.round} · ${c.gp.replace("Gran Premio de ", "GP de ")}`)}</div>`;
        }).join("")}</div></details>` : ""}`;
    }

    // Noticias del mercado (newsPanel solo sale antes de la ronda 1; si ya se corrió, se conserva plegado)
    const newsNow = newsPanel(s);
    const newsArchive = !newsNow && s.news?.length
      ? `<details class="panel fold"><summary>Mercado de pilotos ${yearOf(s)}</summary><div class="bd small">${s.news.map((n) => `<div>${esc(n)}</div>`).join("")}</div></details>`
      : "";
    const swaps = swapsPanel(s);

    const expositorBody = `${portadasHtml}${newsNow}${newsArchive}${swaps}`;
    return `
      <div class="sala-sec" data-sec="atril">${atrilHtml}</div>
      <div class="sala-sec" data-sec="expositor_portadas">
        ${expositorBody || `<div class="panel"><div class="hd"><span class="t">📰 Portadas y noticias</span></div><div class="bd small dim">Todavía no hay portadas ni noticias esta temporada. La primera edición saldrá el lunes tras la carrera.</div></div>`}
      </div>`;
  };

  const wire = (_root: HTMLElement, redraw: () => void) => {
    if (st && !s.gp) wirePrensa(s, st, () => { saveSeason(s); redraw(); });
  };

  return abrirSalaHoja("Sala de prensa (FIA)", "🎙️", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    subtitulo: "Rueda de prensa, previa y portadas",
  });
}
