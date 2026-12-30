import type { SessionSnapshot } from "../../sim/snapshot";
import { CIRCUITS, BASE_TEAMS, TEAMS, DRIVERS, calendarOf, circuitOf } from "../data";
import { confirmSheet, esc, fmtLap, fmtRace, flagHtml, sheet } from "../common";
import { isClassified, SeasonState, RoundResult, RaceSummary, RACE_POINTS, SPRINT_POINTS } from "../../sim/season";
import { newWeekend, preparePu, WeekendInfo } from "../../sim/weekendInfo";
import { quotaFor, puPenalty, puPenaltyDetails, PU_ELEM_SHORT } from "../../sim/powerunit";
import { SESSION_NAMES, SessionKind, ResultRow, isRaceKind, isQualiKind, type TeamDef, type DriverDef } from "../../sim/sessionMeta";
import { COMPOUNDS, DRY, type Compound, type TyreSet } from "../../sim/tyres";
import { yearOf } from "../temporadaMeta";
import { saveSeason, loadSeason, exportSlot, markExported } from "../store";
import { saveFile, helmetSvg, reducedMotion } from "../visual";
import { syncMood } from "../vestuario";
import { hitosHtml } from "../ritual";
import { prepararFindeCopa } from "../../sim/copa";
import { prepararEspeciales } from "../../sim/copaEspecial";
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
  gp(slot: number): void;
  /** Campeonato a medida: elegir carreras, equipo y reglas. */
  copa(slot: number): void;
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

/** Crea el fin de semana de la ronda actual si aún no existe. Devuelve si lo ha creado (sin guardar la partida). */
export function crearFinDeSemana(s: SeasonState): boolean {
  const cal = calendarOf(s);
  if (s.round >= cal.length || s.weekend?.round === s.round + 1) return false;
  s.weekend = newWeekend(s.round + 1, circuitOf(s, cal[s.round]), TEAMS, s.seed * 1000 + s.round * 97 + 1, yearOf(s));
  s.weekend.year = yearOf(s);
  // paquete aerodinámico nuevo: el programa de libres para probarlo (el último elegido, o equilibrado)
  if (s.dev?.aero?.pkgs.some((p) => p.ready === s.round)) s.weekend.pkgTest = s.dev.aero.pkgs.find((p) => p.ready === s.round)!.programa ?? "equilibrado";
  aplicarSetupTecnicoPaddock(s, s.weekend);
  if (s.copa) { prepararFindeCopa(s, s.weekend, TEAMS, cal.length); prepararEspeciales(s, s.weekend); }
  else syncMood(s);
  // sanciones sin cumplir de la carrera anterior: puestos en esta parrilla (por nombre: el asiento puede cambiar)
  if (s.gridPens?.length) {
    const gp: Record<number, { places: number; why: string }> = {};
    for (const x of s.gridPens) { const d = DRIVERS.find((dd) => dd.d.nombre === x.nombre); if (d) gp[d.id] = { places: x.places, why: x.why }; }
    s.weekend.gridPens = gp;
    s.gridPens = [];
  }
  if (s.equipo) preparePu(s.weekend, s.pu, DRIVERS.length, quotaFor(cal.length, yearOf(s)), cal.length);
  return true;
}

/** Inicia o retoma el fin de semana de la ronda actual y navega a él. */
export function empezarFinDeSemana(nav: Nav, s: SeasonState) {
  if (s.round >= calendarOf(s).length) return;
  if (crearFinDeSemana(s)) saveSeason(s);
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
  const { el } = sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${SESSION_NAMES[kind]}</h1><button data-close>Cerrar</button></div>${resultsTable(kind, rows, playerTeam, table)}${sum ? `<div class="sumwrap" data-sumwrap="1"></div>` : ""}<button data-close style="width:100%;margin-top:10px">Cerrar</button>`);
  if (sum) {
    void import("../summary").then((sm) => {
      if (!el.isConnected) return;
      const root = el.querySelector<HTMLElement>(`[data-sumwrap="1"]`);
      if (!root) return;
      root.innerHTML = sm.raceSummaryHtml(sum);
      requestAnimationFrame(() => { if (root.isConnected) sm.drawRaceSummary(sum, root); });
    });
  }
}

/** Un gran premio ya corrido: carrera (con su resumen si se guardó), sprint y clasificación. */
export function roundSheet(r: RoundResult, playerTeam: string, hitosOf?: SeasonState["hitos"], alCerrar?: () => void) {
  const c = CIRCUITS[r.circuitId];
  const block = (kind: SessionKind, rows: ResultRow[] | undefined, table?: number[], sum?: RaceSummary) => !rows ? "" :
    `<h2 style="margin-top:14px">${SESSION_NAMES[kind]}</h2>${resultsTable(kind, rows, playerTeam, table)}${sum ? `<div class="sumwrap" data-sumwrap="${kind}">${sum.photoCount ? `<div data-photos="${kind}"></div>` : ""}</div>` : ""}`;
  const { el } = sheet(`<div class="row"><h1 class="grow" style="font-size:18px">${flagHtml(c.bandera)} ${esc(c.gp)}</h1><button data-close>Cerrar</button></div>
    ${hitosHtml((hitosOf ?? []).filter((h) => h.round === r.round && h.circuitId === r.circuitId))}
    ${r.summary ? `<div data-portada="1"></div>` : ""}
    ${block("RACE", r.race, r.raceTable, r.summary)}${block("SPRINT", r.sprint, r.sprintTable, r.sprintSummary)}${block("Q", r.q)}
    ${!r.summary ? `<div class="small dim" style="margin-top:8px">De esta carrera no se guardaron las gráficas (se corrió con una versión anterior).</div>` : ""}
    <button data-close style="width:100%;margin-top:10px">Cerrar</button>`, alCerrar);
  if (r.summary || r.sprintSummary) {
    void Promise.all([
      import("../summary"),
      r.summary ? import("../prensa") : Promise.resolve(null),
    ]).then(([sm, pr]) => {
      if (!el.isConnected) return;
      if (r.summary && pr) {
        const port = el.querySelector<HTMLElement>(`[data-portada="1"]`);
        if (port) port.innerHTML = pr.portadaHtml(pr.headlines(r.summary, r.race, c.gp, playerTeam, r.raceTable), "Edición del lunes");
      }
      for (const [kind, sum] of [["RACE", r.summary], ["SPRINT", r.sprintSummary]] as const) {
        const root = el.querySelector<HTMLElement>(`[data-sumwrap="${kind}"]`);
        if (!root || !sum) continue;
        root.innerHTML = `${sum.photos?.length ? sm.photosHtml(sum.photos) : sum.photoCount ? `<div data-photos="${kind}"></div>` : ""}${sm.raceSummaryHtml(sum)}`;
        requestAnimationFrame(() => { if (root.isConnected) sm.drawRaceSummary(sum, root); });
        const ph = root.querySelector<HTMLElement>(`[data-photos="${kind}"]`);
        if (ph && sum.photoCount) {
          void import("../store").then((m) => m.loadRoundPhotos(r.round, kind)).then((pics) => {
            if (ph.isConnected && pics.length) ph.innerHTML = sm.photosHtml(pics);
          });
        }
      }
    });
  }
}

export interface PendingPen {
  nombre: string;
  teamColor: string;
  mine: boolean;
  places: number;
  why: string;
  pitLane?: boolean;
}

/** Recoge todas las sanciones pendientes de parrilla (arrastradas, unidad de potencia y pit-lane). */
export function sancionesPendientes(s: SeasonState): PendingPen[] {
  const out: PendingPen[] = [];
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
  if (st) {
    for (const [idStr, pls] of Object.entries(st.pitLaneStart ?? {})) {
      const d = DRIVERS[Number(idStr)];
      if (!d) continue;
      out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: 0, why: pls.why, pitLane: true });
    }
    for (const [idStr, g] of Object.entries(st.gridPens ?? {})) {
      const d = DRIVERS[Number(idStr)];
      if (!d) continue;
      out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: g.places, why: `${g.why} (carrera anterior)` });
    }
    if (st.pu) {
      for (const d of DRIVERS) {
        const p = st.pu[d.id];
        const pen = p ? puPenalty(p) : 0;
        if (pen > 0) {
          const det = p.elements ? puPenaltyDetails(p).map((x) => `${PU_ELEM_SHORT[x.key]} +${x.places}`).join(", ") : "";
          out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: pen, why: det ? `unidad de potencia (${det})` : "unidad de potencia fuera del cupo" });
        }
      }
    }
  } else {
    for (const g of s.gridPens ?? []) {
      const d = DRIVERS.find((x) => x.d.nombre === g.nombre);
      out.push({ nombre: g.nombre, teamColor: d?.team.color ?? "#888", mine: d?.team.id === s.playerTeam, places: g.places, why: g.why });
    }
  }
  return out;
}

/**
 * Qué hacer en la siguiente sesión (máx. 3 líneas cortas: lluvia, desgaste desconocido, blandos, unidad de
 * potencia). Lo primero, lo que cuesta caro si se pasa por alto.
 */
export function nextSteps(wk: WeekendInfo, team: TeamDef, mine: { id: number; d: DriverDef; sets: TyreSet[] }[], outlook: { kind: SessionKind; rain: number }[], rookieWarn?: string): string[] {
  const st = wk.st;
  const next = wk.nextKind();
  if (!next) return [];
  const nameLow = SESSION_NAMES[next];
  const out: string[] = [];
  if (rookieWarn) out.push(rookieWarn);
  if (st.pu) for (const e of mine) {
    if (st.next !== 0 && !st.parcFermeBroken?.[e.id]) continue;
    const p = st.pu[e.id];
    if (p && puPenalty(p)) out.push(`<b>${esc(e.d.abrev)}</b> estrena una unidad de potencia fuera del cupo: <span class="redt">${puPenalty(p)} puestos de sanción</span> en la carrera. Puedes cambiarla abajo, en «Unidades de potencia».`);
  }
  for (const e of mine) { const g = st.gridPens?.[e.id]; if (g) out.push(`<b>${esc(e.d.abrev)}</b> arrastra <span class="redt">${g.places} puestos de sanción</span> en la parrilla de la carrera: ${esc(g.why)} en la carrera anterior.`); }
  const ol = outlook.find((o) => o.kind === next);
  if (ol && ol.rain >= 0.4) {
    const pct = Math.round(ol.rain * 100);
    const what = next.startsWith("FP") ? "las tandas en seco pueden quedarse sin hacer: aprovecha los ratos secos" : isQualiKind(next) ? "conviene marcar tiempo pronto, por si empeora" : "en la parrilla verás con qué neumático recomienda salir el equipo";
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

/** Pregunta antes de simular la sesión entera y, si sigues, la simula pasando por la guarda del paddock. */
export function simularConGuarda(kind: SessionKind, simular: () => void): void {
  const what = isRaceKind(kind)
    ? `¿Simular ${SESSION_NAMES[kind].toLowerCase()} sin entrar? El equipo elige la estrategia y lleva a tus pilotos (paradas, neumáticos y lluvia).`
    : `¿Simular ${SESSION_NAMES[kind].toLowerCase()} sin entrar? El equipo lleva el programa de tus pilotos.`;
  void confirmSheet(what, "Simular").then((ok) => { if (ok) lanzarConGuarda(simular); });
}
