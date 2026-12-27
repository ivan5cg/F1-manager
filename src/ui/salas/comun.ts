import type { SessionSnapshot } from "../../sim/snapshot";
import { CIRCUITS, BASE_TEAMS, TEAMS, DRIVERS, calendarOf, circuitOf } from "../data";
import { esc, fmtLap, fmtRace, flagHtml, sheet } from "../common";
import { isClassified, SeasonState, RoundResult, RaceSummary, RACE_POINTS, SPRINT_POINTS } from "../../sim/season";
import { newWeekend, preparePu } from "../../sim/weekend";
import { quotaFor } from "../../sim/powerunit";
import { SESSION_NAMES, SessionKind, ResultRow, isRaceKind, isQualiKind } from "../../sim/session";
import { yearOf } from "../temporadaMeta";
import { saveSeason, loadSeason, exportSlot, markExported } from "../store";
import { saveFile, helmetSvg, reducedMotion } from "../visual";
import { raceSummaryHtml, drawRaceSummary, photosHtml } from "../summary";
import { headlines, portadaHtml } from "../prensa";
import { syncMood } from "../vestuario";
import { hitosHtml } from "../ritual";
import { aplicarSetupTecnicoPaddock } from "../../sim/encuentros";

export interface Nav {
  home(): void;
  /** Sigue una partida guardada (la deja como activa). */
  open(slot: number): void;
  /** Temporada nueva con un equipo real: elegir equipo. */
  pickTeam(slot: number): void;
  startReal(slot: number, team: string): void;
  season(): void;
  weekend(): void;
  session(kind: SessionKind, snap?: SessionSnapshot): void;
  /** Pantalla de fichajes del modo «crear equipo» (la temporada irá a esa partida). */
  build(slot: number): void;
  /** Simula la sesión entera sin entrar en ella (el equipo lleva a tus pilotos). */
  simulate(kind: SessionKind): void;
  /** Empieza la temporada siguiente en la misma partida. */
  nextSeason(next: SeasonState): void;
  /** Test de pretemporada de 8 h en Barcelona (marzo) antes de la Ronda 1. */
  preseason(simulate?: boolean): void;
  /** Modo escenario: momentos reales de 2010 en adelante (no toca las partidas). */
  scenarios(): void;
  /** Modo gran premio: elegir equipo, circuito y tiempo para un fin de semana suelto. */
  gp(): void;
  /** Sigue el gran premio guardado. */
  openGp(): void;
}

export type SalaId = "garaje" | "oficina" | "hospitality" | "prensa" | "tablon" | "direccion" | "salida";

export interface SalaOpciones {
  /** Sesión a medias en curso (si la hay, para bloquear cambios o ofrecer «Reanudar»). */
  pending?: SessionSnapshot | null;
  /** Sección concreta a la que desplazar al abrir (coincide con los anclas USO_* del contrato). */
  seccion?: string;
  /** Aviso al contenedor cuando cambia algo dentro de la sala (refresca tarjetas y barra rápida). */
  onChange?: () => void;
  /** Aviso al contenedor cuando se cierra la hoja de la sala. */
  onClose?: () => void;
}

export interface SalaHandle {
  el: HTMLElement;
  close: () => void;
  redraw: () => void;
}

/** Relación entre los anclas `USO_*` de CONTRATO-RECURSOS.md y cada sala/sección. */
export const USO_A_SALA: Record<string, { sala: SalaId; seccion: string }> = {
  USO_coche: { sala: "garaje", seccion: "coche" },
  USO_pizarra_reglajes: { sala: "garaje", seccion: "pizarra_reglajes" },
  USO_carro_neumaticos: { sala: "garaje", seccion: "carro_neumaticos" },
  USO_banco_motores: { sala: "garaje", seccion: "banco_motores" },
  USO_pantallas_muro: { sala: "garaje", seccion: "pantallas_muro" },
  USO_mesa_planos: { sala: "oficina", seccion: "mesa_planos" },
  USO_tunel_viento: { sala: "oficina", seccion: "tunel_viento" },
  USO_mesa_reunion: { sala: "hospitality", seccion: "mesa_reunion" },
  USO_vitrina_trofeos: { sala: "hospitality", seccion: "vitrina_trofeos" },
  USO_atril: { sala: "prensa", seccion: "atril" },
  USO_expositor_portadas: { sala: "prensa", seccion: "expositor_portadas" },
  USO_mesa_comisarios: { sala: "direccion", seccion: "mesa_comisarios" },
  USO_parrilla: { sala: "direccion", seccion: "parrilla" },
  USO_pantalla_crono: { sala: "tablon", seccion: "pantalla_crono" },
  USO_tablon: { sala: "tablon", seccion: "tablon" },
  USO_salida: { sala: "salida", seccion: "salida" },
};

export const flagOf = (id: string) => flagHtml(CIRCUITS[id].bandera);
export const ord = (n: number) => `${n}.º`;

/** Nombre y color del equipo de una partida guardada. */
export function seasonTeam(s: SeasonState): { name: string; color: string } {
  if (s.equipo) return { name: s.equipo.nombre, color: s.equipo.color };
  const t = BASE_TEAMS.find((x) => x.id === s.playerTeam);
  return { name: t?.nombre ?? s.playerTeam, color: t?.color ?? "#888" };
}

/**
 * Abre una sala como hoja independiente que se vuelve a dibujar ella sola (conservando el scroll),
 * sin redibujar toda la pantalla subyacente.
 */
export function abrirSalaHoja(
  titulo: string,
  icono: string,
  renderBody: () => string,
  wire: (root: HTMLElement, redraw: () => void, close: () => void) => void,
  opts: { seccion?: string; onChange?: () => void; onClose?: () => void; subtitulo?: string } = {},
): SalaHandle {
  const { el, close } = sheet(
    `<div class="sala-hd row"><div class="grow" style="min-width:0"><b class="up">${icono} ${esc(titulo)}</b>${opts.subtitulo ? `<div class="small dim">${esc(opts.subtitulo)}</div>` : ""}</div><button data-close>Cerrar</button></div>
    <div class="sala-body"></div>`,
    opts.onClose,
  );
  const panel = el.querySelector<HTMLElement>(".sheet")!;
  const body = el.querySelector<HTMLElement>(".sala-body")!;
  const paint = (notify: boolean) => {
    const y = panel.scrollTop;
    body.innerHTML = renderBody();
    body.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => (b.onclick = close));
    wire(body, redraw, close);
    panel.scrollTop = y;
    if (notify) opts.onChange?.();
  };
  const redraw = () => paint(true);
  paint(false);
  if (opts.seccion) {
    requestAnimationFrame(() => {
      const target = body.querySelector<HTMLElement>(`[data-sec="${opts.seccion}"]`);
      if (target) target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    });
  }
  return { el, close, redraw };
}

/** Inicia o retoma el fin de semana de la ronda actual y navega a él. */
export function empezarFinDeSemana(nav: Nav, s: SeasonState) {
  const cal = calendarOf(s);
  if (s.round >= cal.length) return;
  if (!s.weekend || s.weekend.round !== s.round + 1) {
    s.weekend = newWeekend(s.round + 1, circuitOf(s, cal[s.round]), TEAMS, s.seed * 1000 + s.round * 97 + 1, yearOf(s));
    s.weekend.year = yearOf(s);
    // paquete aerodinámico nuevo: el programa de libres para probarlo (el último elegido, o equilibrado)
    if (s.dev?.aero?.pkgs.some((p) => p.ready === s.round)) s.weekend.pkgTest = s.dev.aero.pkgs.find((p) => p.ready === s.round)!.programa ?? "equilibrado";
    aplicarSetupTecnicoPaddock(s, s.weekend);
    syncMood(s);
    // sanciones sin cumplir de la carrera anterior: puestos en esta parrilla (por nombre: el asiento puede cambiar)
    if (s.gridPens?.length) {
      const gp: Record<number, { places: number; why: string }> = {};
      for (const x of s.gridPens) { const d = DRIVERS.find((dd) => dd.d.nombre === x.nombre); if (d) gp[d.id] = { places: x.places, why: x.why }; }
      s.weekend.gridPens = gp;
      s.gridPens = [];
    }
    if (s.equipo) preparePu(s.weekend, s.pu, DRIVERS.length, quotaFor(cal.length, yearOf(s)), cal.length);
    saveSeason(s);
  }
  nav.weekend();
}

/** Guarda una partida en un archivo (y lo anota, para no recordarlo hasta dentro de dos carreras). */
export function exportarPartida(slot: number) {
  const s = loadSeason(slot), txt = exportSlot(slot);
  if (!s || !txt) return;
  const t = seasonTeam(s);
  const base = t.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "equipo";
  void saveFile(new File([txt], `muro-de-boxes-${base}-ronda-${Math.min(s.round + 1, calendarOf(s).length)}.json`, { type: "application/json" }));
  markExported(slot, s.rounds.length);
}

// --------------------------------------------------------------- resultados y hojas compartidas
const pointsOf = (kind: SessionKind, table?: number[]) => table ?? (kind === "RACE" ? RACE_POINTS : kind === "SPRINT" ? SPRINT_POINTS : []);

/** Plazas ganadas o perdidas desde la parrilla: ▲3, ▼2 o =. */
function gainHtml(r: ResultRow, pos: number): string {
  if (!r.grid) return "";
  const d = r.grid - pos;
  return d > 0 ? `<span class="green">▲${d}</span>` : d < 0 ? `<span class="redt">▼${-d}</span>` : `<span class="dim">=</span>`;
}

export function resultsTable(kind: SessionKind, rows: ResultRow[], playerTeam: string, table?: number[]): string {
  const race = isRaceKind(kind);
  const pts = pointsOf(kind, table);
  const lead = rows[0];
  const bestLap = rows.reduce((b, r) => Math.min(b, r.best ?? Infinity), Infinity);
  const hasGrid = race && rows.some((r) => r.grid);
  return `<table class="tv"><tr><th>#</th><th>Piloto</th><th>${race ? "Tiempo" : "Mejor"}</th>${race ? `${hasGrid ? `<th title="Plazas ganadas o perdidas desde la parrilla">±</th>` : ""}<th title="Paradas">Par.</th><th>Pts</th>` : "<th>V</th>"}</tr>
    ${rows.map((r, i) => {
      const d = DRIVERS[r.id];
      const t = race
        ? r.status === "out" || r.status === "dns" || r.status === "dsq" ? `<span class="redt">${esc(r.reason ?? "abandono")}</span>` : (i === 0 ? fmtRace(r.time) : r.laps < lead.laps ? `+${lead.laps - r.laps} v` : `+${(r.time - lead.time).toFixed(3)}`) + (r.pen ? ` <span class="redt small" title="Sanción sumada al tiempo">(+${r.pen} s)</span>` : "")
        : `${fmtLap(r.best)} <span class="dim small">${r.part ?? ""}</span>`;
      const p = race && isClassified(r) ? pts[i] ?? "" : "";
      return `<tr class="${d.team.id === playerTeam ? "me" : ""}"><td><span class="pos">${r.classified === false ? "—" : i + 1}</span></td><td class="nm"><span class="teamdot" style="background:${d.team.color}"></span>${esc(d.d.nombre)}${r.best === bestLap && isFinite(bestLap) && race ? ' <span class="purple">⏱</span>' : ""}</td><td class="mono">${t}${r.classified === false && r.status !== "dns" && r.status !== "dsq" ? " · sin clasificar" : ""}</td>${race ? `${hasGrid ? `<td class="mono small">${gainHtml(r, i + 1)}</td>` : ""}<td class="mono">${r.stops}</td><td class="mono"><b>${p}</b></td>` : `<td class="mono">${r.laps}</td>`}</tr>`;
    }).join("")}</table>`;
}

/** Cómo les ha ido a tus dos pilotos, arriba del todo: lo primero que se quiere saber. */
export function mineHeadline(kind: SessionKind, rows: ResultRow[], playerTeam: string, table?: number[]): string {
  const race = isRaceKind(kind);
  const pts = pointsOf(kind, table);
  const lines = rows.map((r, i) => ({ r, i })).filter(({ r }) => DRIVERS[r.id].team.id === playerTeam).map(({ r, i }) => {
    const d = DRIVERS[r.id];
    let detail: string;
    if (race) {
      const out = r.status === "out" || r.status === "dns" || r.status === "dsq";
      const p = isClassified(r) ? pts[i] ?? 0 : 0;
      detail = `${out ? `<span class="redt">${esc(r.reason ?? "abandono")}</span>` : r.grid ? `salía P${r.grid} ${gainHtml(r, i + 1)}` : ""} · <b class="${p ? "yellow" : "dim"}">${p ? `+${p} pts` : "sin puntos"}</b>`;
    } else if (isQualiKind(kind)) {
      detail = `${fmtLap(r.best)} · ${r.part && !/3$/.test(r.part) ? `<span class="redt">eliminado en ${r.part}</span>` : `<span class="green">en ${r.part ?? "la última parte"}</span>`}`;
    } else {
      detail = `${fmtLap(r.best)}${i > 0 && isFinite(r.best) && isFinite(rows[0].best) ? ` (+${(r.best - rows[0].best).toFixed(3)})` : ""} · ${r.laps} v`;
    }
    return `<div class="row mineline"><span class="posbox mono">${r.classified === false ? "—" : i + 1}</span>${helmetSvg(d.team.color, d.d.numero, d.d.abrev, 30, d.d.nombre)}<b class="up">${esc(d.d.nombre)}</b><span class="grow small" style="text-align:right">${detail}</span></div>`;
  });
  return lines.length ? `<div class="panel"><div class="hd"><span class="t">Tus pilotos</span></div><div class="bd">${lines.join("")}</div></div>` : "";
}

export function resultsSheet(kind: SessionKind, rows: ResultRow[], playerTeam: string, table?: number[], sum?: RaceSummary) {
  const { el } = sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${SESSION_NAMES[kind]}</h1><button data-close>Cerrar</button></div>${resultsTable(kind, rows, playerTeam, table)}${sum ? `<div class="sumwrap">${raceSummaryHtml(sum)}</div>` : ""}<button data-close style="width:100%;margin-top:10px">Cerrar</button>`);
  if (sum) requestAnimationFrame(() => drawRaceSummary(sum, el));
}

/** Un gran premio ya corrido: carrera (con su resumen si se guardó), sprint y clasificación. */
export function roundSheet(r: RoundResult, playerTeam: string, hitosOf?: SeasonState["hitos"]) {
  const c = CIRCUITS[r.circuitId];
  const block = (kind: SessionKind, rows: ResultRow[] | undefined, table?: number[], sum?: RaceSummary) => !rows ? "" :
    `<h2 style="margin-top:14px">${SESSION_NAMES[kind]}</h2>${resultsTable(kind, rows, playerTeam, table)}${sum ? `<div class="sumwrap" data-sumwrap="${kind}">${sum.photos?.length ? photosHtml(sum.photos) : sum.photoCount ? `<div data-photos="${kind}"></div>` : ""}${raceSummaryHtml(sum)}</div>` : ""}`;
  const { el } = sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${flagHtml(c.bandera)} ${esc(c.gp)}</h1><button data-close>Cerrar</button></div>
    ${hitosHtml((hitosOf ?? []).filter((h) => h.round === r.round && h.circuitId === r.circuitId))}
    ${r.summary ? portadaHtml(headlines(r.summary, r.race, c.gp, playerTeam, r.raceTable), "Edición del lunes") : ""}
    ${block("RACE", r.race, r.raceTable, r.summary)}${block("SPRINT", r.sprint, r.sprintTable, r.sprintSummary)}${block("Q", r.q)}
    ${!r.summary ? `<div class="small dim" style="margin-top:8px">De esta carrera no se guardaron las gráficas (se corrió con una versión anterior).</div>` : ""}
    <button data-close style="width:100%;margin-top:10px">Cerrar</button>`);
  requestAnimationFrame(() => {
    for (const [kind, sum] of [["RACE", r.summary], ["SPRINT", r.sprintSummary]] as const) {
      const root = el.querySelector<HTMLElement>(`[data-sumwrap="${kind}"]`);
      if (root && sum) drawRaceSummary(sum, root);
      const ph = el.querySelector<HTMLElement>(`[data-photos="${kind}"]`);
      if (ph && sum?.photoCount) {
        void import("../store").then((m) => m.loadRoundPhotos(r.round, kind)).then((pics) => {
          if (ph.isConnected && pics.length) ph.innerHTML = photosHtml(pics);
        });
      }
    }
  });
}

// ------------------------------------------------------- guarda al lanzar una sesión (paddock · J1)
// El paddock 3D la fija mientras hay gente que quiere hablar contigo: antes de lanzar o simular la sesión
// pregunta y, si sigues, esos encuentros se pierden (se aplica su efecto de ignorarlos).
let guardaSesion: ((lanzar: () => void) => void) | null = null;

/** Fija (o quita, con null) la guarda que se consulta antes de lanzar o simular la siguiente sesión. */
export function fijarGuardaSesion(fn: ((lanzar: () => void) => void) | null): void {
  guardaSesion = fn;
}

/** Lanza la sesión pasando por la guarda del paddock, si la hay. */
export function lanzarConGuarda(lanzar: () => void): void {
  const g = guardaSesion;
  if (g) g(lanzar);
  else lanzar();
}
