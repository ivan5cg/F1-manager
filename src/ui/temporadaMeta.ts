// Utilidades ligeras de temporada que no necesitan cargar las pantallas pesadas
// (nextSeason, grandPrix, finTemporada) en el paquete inicial.
import type { SeasonState } from "../sim/season";
import { FIRST_YEAR } from "../sim/career";
import { nextKindOf } from "../sim/weekendInfo";
import { BASE_TEAMS as BASE_TEAMS_2026, BASE_TEAMS_2027, CIRCUITS, CALENDARIO_2027, DRIVERS, calendarOf } from "./data";
import { esc, flagHtml, hayWebGL2 } from "./common";
import { loadPrefs } from "./store";

export const yearOf = (s: SeasonState) => s.year ?? FIRST_YEAR;

/** ¿Toca la reunión? Antes de la carrera de un fin de semana (no en la pretemporada), si aún no se ha hecho. */
export function necesitaReunion(s: SeasonState | null | undefined): boolean {
  const st = s?.weekend;
  return !!s && !!st && !st.preseason && !st.reunion && !st.ciegas && !(s.copaEstado && !DRIVERS.some((d) => d.team.id === s.playerTeam && !st.fuera?.includes(d.id))) && nextKindOf(st) === "RACE";
}

/**
 * Partidas ya empezadas: si una temporada 2027 de calendario completo no lleva el calendario oficial (se generó con
 * la rotación de antes), lo cambia. Se quedan como estaban las carreras ya corridas y el fin de semana en curso si
 * ya ha empezado; el resto pasa a ser el oficial, en su orden, sin repetir circuito. Devuelve true si ha cambiado algo (hay que guardar).
 */
export function ajustaCalendario2027(s: SeasonState | null, sesionEnCurso = false): boolean {
  if (!s || s.gp || yearOf(s) !== 2027) return false;
  const cal = calendarOf(s);
  if (cal.length < 12) return false;
  const oficial = CALENDARIO_2027.ids;
  if (cal.length === oficial.length && cal.every((id, i) => id === oficial[i]) && s.fechas) return false;
  // el fin de semana en curso se queda si ya tiene alguna sesión (hecha o a medias); si no, se tira y se empieza el nuevo
  const empezado = !!s.weekend && (sesionEnCurso || Object.keys(s.weekend.results ?? {}).length > 0);
  const hechas = cal.slice(0, s.round + (empezado ? 1 : 0));
  const resto = oficial.filter((id) => !hechas.includes(id));
  const nuevo = [...hechas, ...resto];
  const formatos: Record<string, "normal" | "sprint"> = {};
  const fechas: Record<string, string> = {};
  for (const id of hechas) { const f = s.formatos?.[id]; if (f) formatos[id] = f; const d = s.fechas?.[id]; if (d) fechas[id] = d; }
  for (const id of resto) { formatos[id] = CALENDARIO_2027.formatos[id]; fechas[id] = CALENDARIO_2027.fechas[id]; }
  if (s.weekend && !empezado && nuevo[s.round] !== cal[s.round]) s.weekend = null;
  s.calendar = nuevo;
  s.formatos = formatos;
  s.fechas = fechas;
  return true;
}

/** Las temporadas anteriores, para la pantalla de temporada. */
export function historyPanel(s: SeasonState): string {
  const h = s.history ?? [];
  if (!h.length) return "";
  return `<div class="panel"><div class="hd"><span class="t">Temporadas anteriores</span></div><div class="bd" style="padding:0">
    <table class="tv"><tr><th>Año</th><th>Campeón</th><th>Constructores</th><th>Tú</th></tr>
    ${h.slice().reverse().map((r) => `<tr><td class="mono">${r.year}</td><td>${esc(r.champion.nombre)}</td><td>${esc(r.constructores.equipo)}</td><td class="mono">${r.mine.pos}.º</td></tr>`).join("")}
    </table></div></div>`;
}

/** Lo que pasó en el invierno antes de esta temporada (desarrollo y mercado). */
export function newsPanel(s: SeasonState): string {
  if (!s.news?.length || s.rounds.length) return "";
  return `<div class="panel"><div class="hd"><span class="t">Invierno y pretemporada ${yearOf(s)}</span></div><div class="bd small">${s.news.map((n) => `<div>${esc(n)}</div>`).join("")}</div></div>`;
}

/** Los cambios de piloto de esta temporada, para la pantalla de temporada. */
export function swapsPanel(s: SeasonState): string {
  const sw = s.swaps ?? [];
  if (!sw.length) return "";
  const cal = calendarOf(s);
  return `<div class="panel"><div class="hd"><span class="t">Cambios de pilotos</span></div><div class="bd small">${sw.map((x) => `<div>R${x.round + 1} · ${esc(x.in.nombre)} por ${esc(x.out.nombre)} <span class="dim">(${esc(x.why)}${x.round >= s.round && x.round < cal.length ? ", próxima" : ""})</span></div>`).join("")}</div></div>`;
}

const shortGp = (gp: string) => gp.replace("Gran Premio de ", "").replace(/^(los|la) /, "");
const teamsForYear = (year: 2026 | 2027) => (year === 2026 ? BASE_TEAMS_2026 : BASE_TEAMS_2027);

/** Por dónde va un gran premio guardado (para la pantalla de inicio). */
export function gpWhere(s: SeasonState, midSession: boolean): string {
  const id = s.calendar![0], c = CIRCUITS[id];
  const team = teamsForYear(s.year === 2026 ? 2026 : 2027).find((t) => t.id === s.playerTeam);
  const st = s.weekend;
  const state = s.rounds.length ? "terminado" : st && st.next > 0 ? `${st.next} ${st.next === 1 ? "sesión hecha" : "sesiones hechas"}` : "sin empezar";
  return `${flagHtml(c.bandera)} ${esc(shortGp(c.gp))} · ${esc(team?.nombre ?? s.playerTeam)} · ${state}${midSession ? ` · <span class="yellow">sesión a medias</span>` : ""}`;
}

/** Por dónde va un campeonato a medida guardado. */
export function copaWhere(s: SeasonState): string {
  const cal = calendarOf(s), c = CIRCUITS[cal[Math.min(s.round, cal.length - 1)]];
  return `${esc(s.copa!.nombre)} · ${s.round >= cal.length ? "terminado" : `carrera ${s.round + 1}/${cal.length} · ${flagHtml(c.bandera)} ${esc(shortGp(c.gp))}`}`;
}

/** Si el paso de temporada se hace por las escenas 3D (el ajuste «Paddock 3D o salas 2D» y WebGL2). */
export function fueraDeTemporada3d(): boolean {
  return (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2();
}
