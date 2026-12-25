// Modo gran premio: eliges equipo (parrilla 2027), circuito, formato y tiempo, y disputas ese fin de semana
// entero (libres, clasificación, sprint si lo hay y carrera). Se guarda aparte (GP_SLOT), sin tocar las partidas.
import { BASE_TEAMS as BASE_TEAMS_2026, BASE_TEAMS_2027, CIRCUITS, CALENDARIO_2027 } from "./data";
import { $, esc, flagHtml, fmtDate, setBack } from "./common";
import { helmetSvg, circuitSvg } from "./visual";
import { resultsTable, mineHeadline, prepararEntradaPaddock, type Nav } from "./hubs";
import { podiumHtml, montaPodio3d } from "./podium";
import { raceSummaryHtml, drawRaceSummary, photosHtml } from "./summary";
import { headlines, portadaHtml } from "./prensa";
import { newWeekend, type WeekendState } from "../sim/weekend";
import type { SeasonState, GpWeather } from "../sim/season";
import type { Scenario } from "../sim/weather";

const app = () => document.getElementById("app")!;
const short = (gp: string) => gp.replace("Gran Premio de ", "").replace(/^(los|la) /, "");
const teamsForYear = (year: 2026 | 2027) => (year === 2026 ? BASE_TEAMS_2026 : BASE_TEAMS_2027);

export const GP_WEATHER: Record<GpWeather, { name: string; what: string }> = {
  clima: { name: "Su clima", what: "Lo normal en ese circuito y esa fecha" },
  seco: { name: "Estable", what: "Los tres días con tiempo estable: casi seguro, en seco" },
  variable: { name: "Chubascos", what: "Chubascos los tres días: van y vienen, y pueden caer en cualquier sesión" },
  lluvia: { name: "Lluvia", what: "Cubierto y lloviendo casi todo el fin de semana" },
};

/** Lo que tienes que elegir para un gran premio (y lo que se recuerda para «Repetir»). */
export interface GpPick { team: string; circuit: string; sprint: boolean; tiempo: GpWeather; year?: 2026 | 2027; startAt?: "libres" | "Q" | "RACE" }

/** Circuitos ordenados por su fecha del calendario. */
const circuitIds = () => Object.keys(CIRCUITS).sort((a, b) => String(CIRCUITS[a].fecha).localeCompare(String(CIRCUITS[b].fecha)));

/** Temporada de un solo gran premio (2026 o 2027), lista para empezar. */
export function gpSeason(p: GpPick): SeasonState {
  const year = p.year ?? 2027;
  const def = CIRCUITS[p.circuit];
  const sprint = p.sprint;
  const s: SeasonState = {
    v: 1,
    year,
    grid: teamsForYear(year),
    playerTeam: p.team,
    seed: Math.floor(Math.random() * 1e6),
    round: 0,
    weekend: null,
    rounds: [],
    calendar: [p.circuit],
    gp: { tiempo: p.tiempo, ...(p.startAt && p.startAt !== "libres" ? { startAt: p.startAt } : {}) } as SeasonState["gp"],
  };
  if (sprint !== (def.formato === "sprint")) s.formatos = { [p.circuit]: sprint ? "sprint" : "normal" };
  return s;
}

/** El tiempo elegido sustituye al que había salido para cada día (las semillas de cada día se mantienen). */
export function applyGpWeather(st: WeekendState, tiempo: GpWeather) {
  const plan: Record<Exclude<GpWeather, "clima">, Scenario[]> = {
    seco: ["seco", "seco", "seco"],
    variable: ["chubascos", "chubascos", "chubascos"],
    lluvia: ["llovizna", "llovizna", "llovizna"],
  };
  if (tiempo === "clima") return;
  st.days.forEach((d, i) => (d.scenario = plan[tiempo][i]));
}

/** Fin de semana del gran premio (el único de su «temporada»). */
export function gpWeekend(s: SeasonState, def: any, teams: Parameters<typeof newWeekend>[2]): WeekendState {
  const st = newWeekend(1, def, teams, s.seed * 1000 + 1);
  st.year = s.year ?? 2027;
  applyGpWeather(st, s.gp?.tiempo ?? "clima");
  const startAt = (s.gp as { startAt?: "libres" | "Q" | "RACE" } | undefined)?.startAt;
  if (startAt === "Q" || startAt === "RACE") {
    const seq = st.sprint ? ["FP1", "SQ", "SPRINT", "Q", "RACE"] : ["FP1", "FP2", "FP3", "Q", "RACE"];
    const targetIdx = seq.indexOf(startAt);
    if (targetIdx > 0) {
      st.next = targetIdx;
      // dar algo de conocimiento de libres/reglaje para que el salto no empiece completamente a ciegas
      if (st.setup) for (const k of Object.values(st.setup.teams)) k.laps += 25;
      if (startAt === "RACE") {
        // parrilla rápida por nivel de coche/piloto si se salta directamente a carrera
        const order = teams.flatMap((t, ti) => t.pilotos.map((d, di) => ({
          id: ti * 2 + di,
          score: t.agarre * 1.1 + t.potencia * 0.25 + (d.ritmo - 80) * 0.12,
        }))).sort((a, b) => b.score - a.score);
        st.results.Q = order.map((x, i) => ({
          id: x.id,
          pos: i + 1,
          best: 85 + i * 0.18,
          time: 0,
          laps: 6,
          status: "fin",
          stops: 0,
          part: i < 10 ? "Q3" : i < 15 ? "Q2" : "Q1",
        }));
      }
    }
  }
  return st;
}

/** Formato oficial de 2027 del circuito (o el de su ficha si no está en el calendario 2027). */
const defaultSprint = (id: string, year: 2026 | 2027 = 2027) =>
  year === 2026
    ? CIRCUITS[id].formato === "sprint"
    : (CALENDARIO_2027.formatos[id] ? CALENDARIO_2027.formatos[id] === "sprint" : CIRCUITS[id].formato === "sprint");

// ------------------------------------------------------------------ elegir
export function gpSetupScreen(nav: Nav, onStart: (p: GpPick) => void, prev?: Partial<GpPick>) {
  const ids = circuitIds();
  let year: 2026 | 2027 = prev?.year ?? 2027;
  let team: string | null = prev?.team ?? null;
  let circuit: string | null = prev?.circuit ?? null;
  let sprint = circuit ? defaultSprint(circuit, year) : false;
  if (prev?.sprint !== undefined && circuit) sprint = prev.sprint;
  let tiempo: GpWeather = prev?.tiempo ?? "clima";
  let startAt: "libres" | "Q" | "RACE" = prev?.startAt ?? "libres";
  const render = () => {
    const BASE_TEAMS = teamsForYear(year);
    const y = window.scrollY;
    const t = BASE_TEAMS.find((x) => x.id === team);
    if (team && !t) team = null;
    const c = circuit ? CIRCUITS[circuit] : null;
    const isSprint = c ? sprint : false;
    app().innerHTML = `<div style="padding-bottom:8px">
      <div class="panel"><div class="hd"><span class="t">Gran premio</span><button id="back">Volver</button></div><div class="bd small">
        Un fin de semana suelto: eliges reglamento (2026/2027), equipo, circuito, tiempo y desde qué sesión empezar. No toca tus partidas.
        <div class="seg" style="margin-top:8px">${([2026, 2027] as const).map((yr) => `<button type="button" data-yr="${yr}" class="${year === yr ? "on" : ""}">Parrilla ${yr}</button>`).join("")}</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">1 · Equipo</span>${t ? `<span class="small">${esc(t.nombre)}</span>` : ""}</div><div class="bd" style="padding:0">
        ${BASE_TEAMS.map((x) => `<div class="list-item" data-team="${x.id}" style="cursor:pointer;${team === x.id ? "background:rgba(225,6,0,.22)" : ""}">
          <span class="teamdot" style="background:${x.color};height:34px;width:6px"></span>
          <span class="hpair">${x.pilotos.map((p) => helmetSvg(x.color, p.numero, p.abrev, 26, p.nombre)).join("")}</span>
          <div class="grow"><b class="up">${esc(x.nombre)}</b><br><span class="small dim">${x.pilotos.map((p) => esc(p.nombre)).join(" · ")}</span></div>
          <span class="small" style="width:14px">${team === x.id ? "✔" : ""}</span></div>`).join("")}
      </div></div>
      <div class="panel"><div class="hd"><span class="t">2 · Circuito</span>${c ? `<span class="small">${flagHtml(c.bandera)} ${esc(short(c.gp))}</span>` : ""}</div><div class="bd">
        <div class="gpgrid">${ids.map((id) => {
          const d = CIRCUITS[id];
          return `<button class="calcard${circuit === id ? " next" : ""}" data-circ="${id}">
            <div class="cc-top">${flagHtml(d.bandera)}${defaultSprint(id, year) ? '<span class="cc-spr">Sprint</span>' : ""}</div>
            <div class="cc-sil">${circuitSvg(d, 104, 60, circuit === id ? "#ffffff" : "#c9ccd2", 2.2)}</div>
            <b class="cc-gp">${esc(short(d.gp).replace(/ \(.*\)$/, ""))}</b>
            <span class="cc-date">${esc(d.nombre)}</span>
          </button>`;
        }).join("")}</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">3 · Fin de semana</span></div><div class="bd">
        <div class="small dim">Formato</div>
        ${c
          ? `<div class="seg">${[false, true].map((v) => `<button data-fmt="${v ? 1 : 0}" class="${isSprint === v ? "on" : ""}">${v ? "Sprint" : "Normal"}</button>`).join("")}</div>
             <div class="small dim" style="margin:-2px 0 8px">${isSprint ? "Sprint: libres 1, clasificación sprint, sprint, clasificación y carrera." : "Normal: tres libres, clasificación y carrera."}${defaultSprint(circuit!, year) !== isSprint ? ` En ${year} aquí es ${defaultSprint(circuit!, year) ? "sprint" : "normal"}.` : ""}</div>`
          : `<div class="small" style="margin:3px 0 8px">Elige un circuito.</div>`}
        <div class="small dim">Empezar en</div>
        <div class="seg" style="margin-bottom:8px">${([["libres", "Completo"], ["Q", "Clasificación"], ["RACE", "Carrera"]] as const).map(([k, lab]) => `<button type="button" data-start="${k}" class="${startAt === k ? "on" : ""}">${lab}</button>`).join("")}</div>
        <div class="small dim">Tiempo</div>
        <div class="seg">${(Object.keys(GP_WEATHER) as GpWeather[]).map((k) => `<button data-wx="${k}" class="${tiempo === k ? "on" : ""}">${GP_WEATHER[k].name}</button>`).join("")}</div>
        <div class="small dim">${esc(GP_WEATHER[tiempo].what)}${tiempo === "clima" && c ? ` (${esc(c.nombre)}, ${fmtDate(c.fecha)})` : ""}.</div>
      </div></div>
      <div class="sticky-cta"><button class="red big-cta" id="go" ${t && c ? "" : "disabled"}>${t && c ? `${flagHtml(c.bandera)} ${esc(short(c.gp))} con ${esc(t.nombre)} (${year})` : !t ? "Elige un equipo" : "Elige un circuito"}</button></div>
    </div>`;
    window.scrollTo(0, y);
    document.querySelectorAll<HTMLElement>("[data-yr]").forEach((el) => (el.onclick = () => { year = Number(el.dataset.yr) as 2026 | 2027; if (circuit) sprint = defaultSprint(circuit, year); render(); }));
    document.querySelectorAll<HTMLElement>("[data-team]").forEach((el) => (el.onclick = () => { team = el.dataset.team!; render(); }));
    document.querySelectorAll<HTMLElement>("[data-circ]").forEach((el) => (el.onclick = () => { circuit = el.dataset.circ!; sprint = defaultSprint(circuit, year); render(); }));
    document.querySelectorAll<HTMLElement>("[data-fmt]").forEach((el) => (el.onclick = () => { sprint = el.dataset.fmt === "1"; render(); }));
    document.querySelectorAll<HTMLElement>("[data-start]").forEach((el) => (el.onclick = () => { startAt = el.dataset.start as "libres" | "Q" | "RACE"; render(); }));
    document.querySelectorAll<HTMLElement>("[data-wx]").forEach((el) => (el.onclick = () => { tiempo = el.dataset.wx as GpWeather; render(); }));
    $("#back").onclick = () => nav.home();
    prepararEntradaPaddock($("#go"));
    $("#go").onclick = () => { if (team && circuit) onStart({ team, circuit, sprint: isSprint, tiempo, year, startAt }); };
  };
  setBack(() => nav.home());
  window.scrollTo(0, 0);
  render();
}

/** Lo elegido en un gran premio ya empezado (para «Repetir» u «Otro gran premio»). */
export function gpPickOf(s: SeasonState): GpPick {
  const id = s.calendar![0];
  const f = s.formatos?.[id] ?? CIRCUITS[id].formato;
  const startAt = (s.gp as { startAt?: "libres" | "Q" | "RACE" } | undefined)?.startAt;
  return { team: s.playerTeam, circuit: id, sprint: f === "sprint", tiempo: s.gp?.tiempo ?? "clima", year: s.year === 2026 ? 2026 : 2027, startAt };
}

// ------------------------------------------------------------------ terminado
export function gpDoneScreen(nav: Nav, s: SeasonState, again: () => void, other: () => void) {
  const r = s.rounds[0];
  const c = CIRCUITS[r.circuitId];
  const team = teamsForYear(s.year === 2026 ? 2026 : 2027).find((t) => t.id === s.playerTeam)!;
  const rows = r.race ?? [];
  app().innerHTML = `<div style="padding-bottom:8px">
    <div class="panel"><div class="hd"><span class="t">${flagHtml(c.bandera)} ${esc(c.gp)} · ${esc(team.nombre)}</span><button id="home">Inicio</button></div><div class="bd small dim">
      Fin de semana terminado · ${esc(GP_WEATHER[s.gp?.tiempo ?? "clima"].name.toLowerCase())}${r.sprint ? " · con sprint" : ""}.
    </div></div>
    ${rows.length ? podiumHtml(rows, `Podio · ${short(c.gp)}`, s.playerTeam) : ""}
    ${rows.length ? mineHeadline("RACE", rows, s.playerTeam, r.raceTable) : ""}
    ${rows.length ? `<div class="panel"><div class="hd"><span class="t">🏁 Carrera</span></div><div class="bd" style="padding:0">${resultsTable("RACE", rows, s.playerTeam, r.raceTable)}</div></div>` : ""}
    ${r.summary ? portadaHtml(headlines(r.summary, rows, c.gp, s.playerTeam, r.raceTable), "Edición del lunes") : ""}
    ${r.summary ? `<div class="sumwrap" id="gpsum">${r.summary.photos?.length ? photosHtml(r.summary.photos) : ""}${raceSummaryHtml(r.summary)}</div>` : ""}
    ${r.sprint ? `<details class="fold panel"><summary>Sprint</summary>${resultsTable("SPRINT", r.sprint, s.playerTeam, r.sprintTable)}</details>` : ""}
    ${r.q ? `<details class="fold panel"><summary>Clasificación</summary>${resultsTable("Q", r.q, s.playerTeam)}</details>` : ""}
    <div class="sticky-cta row"><button id="other">Otro gran premio</button><button class="red big-cta grow" id="again">Repetir</button></div>
  </div>`;
  if (r.summary) requestAnimationFrame(() => drawRaceSummary(r.summary!, document.getElementById("gpsum") ?? undefined));
  montaPodio3d(rows, c.gp.replace("Gran Premio", "GP"), s.playerTeam, r.circuitId, s.seed);
  $("#home").onclick = () => nav.home();
  $("#again").onclick = again;
  $("#other").onclick = other;
  setBack(() => nav.home());
  window.scrollTo(0, 0);
}

/** Por dónde va un gran premio guardado (para la pantalla de inicio). */
export function gpWhere(s: SeasonState, midSession: boolean): string {
  const id = s.calendar![0], c = CIRCUITS[id];
  const team = teamsForYear(s.year === 2026 ? 2026 : 2027).find((t) => t.id === s.playerTeam);
  const st = s.weekend;
  const state = s.rounds.length ? "terminado" : st && st.next > 0 ? `${st.next} ${st.next === 1 ? "sesión hecha" : "sesiones hechas"}` : "sin empezar";
  return `${flagHtml(c.bandera)} ${esc(short(c.gp))} · ${esc(team?.nombre ?? s.playerTeam)} · ${state}${midSession ? ` · <span class="yellow">sesión a medias</span>` : ""}`;
}
