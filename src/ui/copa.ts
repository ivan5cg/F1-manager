// Campeonato a medida: la pantalla para montarlo, la del campeonato en marcha (con su final) y el palmarés.
// Las reglas y lo que cambian en cada fin de semana están en sim/copa.ts.
import { BASE_TEAMS as BASE_TEAMS_2026, BASE_TEAMS_2027, CIRCUITS, CALENDARIO_2027, DRIVERS, TEAMS, calendarOf, circuitOf, person, useSeason, whoAt } from "./data";
import { $, confirmSheet, esc, flagHtml, fmtDate, setBack, sheet } from "./common";
import { helmetSvg, circuitSvg } from "./visual";
import { paddockPrevisto, prepararEntradaPaddock, type Nav } from "./hubs";
import { empezarFinDeSemana, roundSheet } from "./salas/comun";
import { abrirAjustes } from "./ajustes";
import { circuitIds, defaultSprint, GP_WEATHER } from "./grandPrix";
import { loadPalmares, saveSeason } from "./store";
import { CARTAS } from "../sim/cartas";
import { acusar, caidosTras, cartasDeRonda, conLeyendas, eligeCarta, escalera, misPilotos, nuevoTraidor, resuelveApuesta, robables, robar, sinPilotos, textoCarta } from "../sim/copaEspecial";
import type { Session } from "../sim/session";
import type { WeekendState } from "../sim/weekendInfo";
import { PUNTOS, hayClasificacion, igualarCoches, lastreDe, mejorCoche, mezclarPilotos, normalizaReglas, type CaosId, type FichaPalmares, type InicioId, type TiempoCopa, type ParrillaId, type PuntosId, type ReglasCopa } from "../sim/copa";
import { driverStandings, isClassified, puntosExtra, teamStandings, type SeasonState } from "../sim/season";
import type { standingsHtml } from "./podium";

const app = () => document.getElementById("app")!;
/** Los equipos con los que se empieza: los de ese año y, si se pide, con leyendas. */
const equiposBase = (year: 2026 | 2027, leyendas?: boolean) => (leyendas ? conLeyendas(teamsForYear(year)) : teamsForYear(year));
const short = (gp: string) => gp.replace("Gran Premio de ", "").replace("Gran Premio del ", "").replace(/^(los|la) /, "").replace(/ \(.*\)$/, "");
const teamsForYear = (year: 2026 | 2027) => (year === 2026 ? BASE_TEAMS_2026 : BASE_TEAMS_2027);
const ord = (n: number) => `${n}.º`;

export interface CopaPick { team: string; year: 2026 | 2027; carreras: { id: string; sprint: boolean }[]; reglas: ReglasCopa;
  /** Abreviaturas de los pilotos asiento a asiento, si no van con sus equipos. */
  pilotos?: string[] }

const REGLAS: ReglasCopa = { nombre: "Mi campeonato", puntos: "actual", coches: "reales", parrilla: "clasificacion", tiempo: "clima", inicio: "libres" };
const PARRILLA: Record<ParrillaId, { nombre: string; que: string }> = {
  clasificacion: { nombre: "Clasificación", que: "Como siempre: sales donde te clasificas" },
  invertida: { nombre: "Invertida", que: "Sin clasificación: el líder del campeonato sale último. En la primera carrera, los favoritos detrás" },
  sorteo: { nombre: "Sorteo", que: "Sin clasificación: cada carrera se sortea la parrilla" },
};
const INICIO: Record<InicioId, { nombre: string; que: string }> = {
  libres: { nombre: "Completo", que: "Con los libres" },
  Q: { nombre: "Sin libres", que: "Directo a lo que cuenta" },
  RACE: { nombre: "Solo carrera", que: "Sin libres ni clasificación" },
};

const TIEMPO: Record<TiempoCopa, { name: string; what: string }> = { ...GP_WEATHER, sorpresa: { name: "Sorpresa", what: "Cada carrera, un tiempo al azar: estable, chubascos o lluvia. No lo sabes hasta llegar" } };
const CAOS_TXT: Record<CaosId, { nombre: string; que: string }> = {
  poco: { nombre: "Poco", que: "Casi todos acaban" },
  normal: { nombre: "Normal", que: "Averías y errores como en la realidad" },
  mucho: { nombre: "Mucho", que: "Muchas averías, trompos y accidentes, y con ellos más coches de seguridad" },
};
const DURACION: [string, string][] = [["100", "Entera"], ["50", "La mitad"], ["25", "Un cuarto"]];
const asientos = (teams: { pilotos: { abrev: string }[] }[]) => teams.flatMap((t) => t.pilotos.map((d) => d.abrev));
const barajar = (xs: string[]) => { const o = xs.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

/** Campeonato nuevo, listo para empezar. */
export function copaSeason(p: CopaPick, seed = Math.floor(Math.random() * 1e6)): SeasonState {
  const c = normalizaReglas({ ...p.reglas, nombre: p.reglas.nombre.trim() || REGLAS.nombre }, p.carreras.length);
  const base = mezclarPilotos(equiposBase(p.year, c.leyendas), p.pilotos);
  const grid = c.coches === "iguales" ? igualarCoches(base) : base;
  // el rey de la pista empieza en lo más alto
  const team = c.rey ? mejorCoche(grid).id : p.team;
  const s: SeasonState = {
    v: 1, year: p.year, playerTeam: team, seed, round: 0, weekend: null, rounds: [], grid,
    calendar: p.carreras.map((x) => x.id),
    formatos: Object.fromEntries(p.carreras.map((x) => [x.id, x.sprint ? "sprint" : "normal"])),
    gp: { tiempo: c.tiempo === "sorpresa" ? "clima" : c.tiempo },
    copa: c,
    copaEstado: { inicio: { team, pilotos: asientos(grid) }, eliminados: [], noticias: [], victorias: [], cartas: [] },
  };
  if (c.traidor) s.copaEstado!.traidor = nuevoTraidor(s, p.carreras.length);
  return s;
}

/** Lo elegido en un campeonato ya empezado (para repetirlo o cambiarlo): con los equipos como estaban al principio. */
export function copaPickOf(s: SeasonState): CopaPick {
  const year = s.year === 2026 ? 2026 : 2027, pilotos = s.copaEstado?.inicio.pilotos ?? asientos(s.grid!);
  return { ...(pilotos.join() !== asientos(equiposBase(year, s.copa!.leyendas)).join() ? { pilotos } : {}), team: s.copaEstado?.inicio.team ?? s.playerTeam, year, carreras: s.calendar!.map((id) => ({ id, sprint: circuitOf(s, id).formato === "sprint" })), reglas: { ...s.copa! } };
}

/** Apunta en la ronda recién corrida quién llevaba cada asiento y lo que dejan las cartas, y deja pendiente el cierre. */
export function anotaRonda(s: SeasonState, st: WeekendState, sess: Session): void {
  const e = s.copaEstado;
  if (!e) return;
  const r = s.rounds[s.rounds.length - 1], bonus = resuelveApuesta(s, st);
  r.asientos = asientos(s.grid!);
  r.miEquipo = s.playerTeam;
  if (st.multi) r.multi = st.multi;
  if (bonus) r.bonus = bonus;
  if (st.traidor !== undefined) r.sospechas = sess.sospechas;
  e.porCerrar = true;
}

// ------------------------------------------------------------------ plantillas
const normales = (...ids: string[]) => ids.map((id) => ({ id, sprint: false }));
const alAzar = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
type Idea = Pick<CopaPick, "carreras" | "reglas"> & { mezcla?: boolean };
function sorpresa(): Idea {
  const ids = Object.keys(CIRCUITS), n = 3 + Math.floor(Math.random() * 4);
  const carreras = Array.from({ length: n }, () => ({ id: ids.splice(Math.floor(Math.random() * ids.length), 1)[0], sprint: Math.random() < 0.3 }));
  const pieza = alAzar(["eliminacion", "rey", "robo", "traidor", "leyendas", "cartas", "ciegas", ""]);
  return { mezcla: Math.random() < 0.4, carreras, reglas: { ...REGLAS, nombre: "Sorpresa", ...(pieza ? { [pieza]: pieza === "eliminacion" ? 5 : true } : {}), lastre: Math.random() < 0.3, caos: alAzar(["poco", "normal", "normal", "mucho"]), puntos: alAzar(Object.keys(PUNTOS) as PuntosId[]), coches: alAzar(["reales", "iguales"]), parrilla: alAzar(Object.keys(PARRILLA) as ParrillaId[]), tiempo: alAzar(["clima", "variable", "lluvia", "sorpresa"]) } };
}
const PLANTILLAS: { nombre: string; crea: () => Idea }[] = [
  { nombre: "🌧️ Lluvia total", crea: () => ({ carreras: normales("silverstone", "spa", "suzuka", "sepang", "interlagos"), reglas: { ...REGLAS, nombre: "Lluvia total", tiempo: "lluvia" } }) },
  { nombre: "🏛️ Clásicos europeos", crea: () => ({ carreras: normales("imola", "monaco", "silverstone", "nurburgring", "spa", "monza"), reglas: { ...REGLAS, nombre: "Clásicos europeos" } }) },
  { nombre: "⚡ Todo sprints", crea: () => ({ carreras: ["shanghai", "miami", "spielberg", "austin", "interlagos"].map((id) => ({ id, sprint: true })), reglas: { ...REGLAS, nombre: "Todo sprints", inicio: "Q" } }) },
  { nombre: "🗺️ Fuera de calendario", crea: () => ({ carreras: normales(...circuitIds().filter((id) => !CALENDARIO_2027.ids.includes(id))), reglas: { ...REGLAS, nombre: "Fuera de calendario" } }) },
  { nombre: "🏎️ Copa de pilotos", crea: () => ({ carreras: normales("barcelona", "silverstone", "monza", "suzuka", "austin"), reglas: { ...REGLAS, nombre: "Copa de pilotos", coches: "iguales" } }) },
  { nombre: "🔄 Remontadas", crea: () => ({ carreras: normales("bahrein", "spielberg", "spa", "monza", "interlagos"), reglas: { ...REGLAS, nombre: "Remontadas", parrilla: "invertida", inicio: "Q" } }) },
  { nombre: "🔀 Baraja de pilotos", crea: () => ({ mezcla: true, carreras: normales("melbourne", "bahrein", "silverstone", "monza", "singapur"), reglas: { ...REGLAS, nombre: "Baraja de pilotos" } }) },
  { nombre: "💥 Caos total", crea: () => ({ carreras: normales("baku", "jeddah", "monaco", "montreal", "singapur"), reglas: { ...REGLAS, nombre: "Caos total", caos: "mucho", tiempo: "sorpresa", parrilla: "sorteo", inicio: "Q" } }) },
  { nombre: "⏱️ En una tarde", crea: () => ({ carreras: normales("monza", "spa", "suzuka", "interlagos"), reglas: { ...REGLAS, nombre: "En una tarde", duracion: 25, inicio: "Q", lastre: true } }) },
  { nombre: "❌ Eliminación", crea: () => ({ carreras: normales("silverstone", "bahrein", "monza", "suzuka", "interlagos", "yasmarina"), reglas: { ...REGLAS, nombre: "Eliminación", eliminacion: 5, puntos: "todos", inicio: "Q" } }) },
  { nombre: "👑 Rey de la pista", crea: () => ({ carreras: normales("melbourne", "spielberg", "silverstone", "spa", "monza", "singapur", "austin", "yasmarina"), reglas: { ...REGLAS, nombre: "Rey de la pista", rey: true, inicio: "Q" } }) },
  { nombre: "🏛️ Leyendas", crea: () => ({ carreras: normales("spa", "suzuka", "monaco", "silverstone", "interlagos"), reglas: { ...REGLAS, nombre: "Leyendas", leyendas: true, coches: "iguales" } }) },
  { nombre: "🃏 Cartas y puñales", crea: () => ({ carreras: normales("baku", "montreal", "spa", "monza", "singapur", "lasvegas"), reglas: { ...REGLAS, nombre: "Cartas y puñales", cartas: true, robo: true, traidor: true, inicio: "Q" } }) },
  { nombre: "🎲 Sorpréndeme", crea: sorpresa },
];

/** Los modos especiales puestos, en pocas palabras. */
const especialesDe = (c: ReglasCopa) => [c.eliminacion && `eliminación, final de ${c.eliminacion}`, c.rey && "rey de la pista", c.robo && "robo de pilotos", c.traidor && "un traidor", c.leyendas && "leyendas", c.cartas && "cartas de caos", c.ciegas && "a ciegas"].filter(Boolean) as string[];
const extrasDe = (c: ReglasCopa) => [c.pole && "punto por la pole", c.vueltaRapida && "punto por la vuelta rápida", c.finalDoble && "final con puntos dobles", c.descarte && "sin el peor fin de semana"].filter(Boolean) as string[];
/** Las reglas en una línea. */
function reglasTxt(c: ReglasCopa): string {
  return [...especialesDe(c).map((x, i) => (i ? x : x[0].toUpperCase() + x.slice(1))), `${especialesDe(c).length ? "puntos" : "Puntos"}: ${PUNTOS[c.puntos].nombre.toLowerCase()}`, ...extrasDe(c), `parrilla: ${PARRILLA[c.parrilla].nombre.toLowerCase()}`, INICIO[c.inicio].nombre.toLowerCase(), c.duracion && c.duracion < 100 && `al ${c.duracion} % de distancia`, c.lastre && "lastre de éxito", c.caos && c.caos !== "normal" && `${c.caos} caos`, `tiempo: ${TIEMPO[c.tiempo].name.toLowerCase()}`].filter(Boolean).join(" · ");
}

// ------------------------------------------------------------------ montar
export function copaSetupScreen(nav: Nav, onStart: (p: CopaPick) => void, prev?: CopaPick) {
  let team: string | null = prev?.team ?? null;
  let year: 2026 | 2027 = prev?.year ?? 2027;
  let carreras = prev?.carreras.map((x) => ({ ...x })) ?? [];
  let pilotos = prev?.pilotos;
  let cogido: number | null = null; // asiento elegido para cambiarlo por otro
  let r: ReglasCopa = { ...(prev?.reglas ?? REGLAS) };
  const abiertos: Record<string, boolean> = { circuitos: !carreras.length, reglas: false, pilotos: false, especiales: !!prev && especialesDe(prev.reglas).length > 0 };
  const ids = circuitIds();
  const seg = <K extends string>(attr: string, opts: [K, string][], on: K) => `<div class="seg${opts.length > 4 && attr === "wx" ? " copa-seg3" : ""}">${opts.map(([k, n]) => `<button type="button" data-${attr}="${k}" class="${on === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
  const check = (k: "pole" | "vueltaRapida" | "finalDoble" | "descarte" | "lastre" | "rey" | "robo" | "traidor" | "leyendas" | "cartas" | "ciegas", n: string, que: string, vale = true) =>
    `<label class="optrow"${vale ? "" : ` style="opacity:.5"`}><input type="checkbox" data-ex="${k}" ${r[k] && vale ? "checked" : ""} ${vale ? "" : "disabled"}><span><b>${n}</b><br><span class="small dim">${que}</span></span></label>`;
  const render = () => {
    const y = window.scrollY, teams = mezclarPilotos(equiposBase(year, r.leyendas), pilotos), n = carreras.length;
    if (r.rey) { r.coches = "reales"; team = mejorCoche(teams).id; }
    const t = teams.find((x) => x.id === team);
    const sprints = carreras.filter((x) => x.sprint).length, mejor = mejorCoche(teams);
    app().innerHTML = `<div style="padding-bottom:8px">
      <div class="panel"><div class="hd"><span class="t">Campeonato a medida</span><button id="back">Volver</button></div><div class="bd small">
        Empieza con una idea hecha o elige tú las carreras.
        <div class="copa-ideas">${PLANTILLAS.map((p, i) => `<button type="button" data-idea="${i}">${p.nombre}</button>`).join("")}</div>
        <label class="copa-nombre"><span class="dim">Nombre</span><input id="cnom" type="text" maxlength="32" value="${esc(r.nombre)}"></label>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">1 · Carreras</span><span class="small">${n ? `${n}${sprints ? ` · ${sprints} con sprint` : ""}` : ""}</span></div><div class="bd" style="padding:0">
        ${carreras.map((x, i) => `<div class="list-item copa-carr"><span class="pos">${i + 1}</span><b class="grow">${flagHtml(CIRCUITS[x.id].bandera)} ${esc(short(CIRCUITS[x.id].gp))}</b>
          <button type="button" data-spr="${i}" class="${x.sprint ? "on" : ""}" aria-pressed="${x.sprint}">Sprint</button>
          <button type="button" data-sube="${i}" ${i ? "" : "disabled"} aria-label="Correr antes">↑</button><button type="button" data-baja="${i}" ${i < n - 1 ? "" : "disabled"} aria-label="Correr después">↓</button><button type="button" data-quita="${i}" aria-label="Quitar">✕</button></div>`).join("")}
        <details class="fold" data-fold="circuitos" ${abiertos.circuitos ? "open" : ""} style="margin:8px"><summary>${n ? "Añadir o quitar circuitos" : "Elige los circuitos, en el orden en que quieras correrlos"}</summary>
          <div class="gpgrid">${ids.map((id) => {
            const d = CIRCUITS[id], k = carreras.findIndex((x) => x.id === id);
            return `<button type="button" class="calcard${k >= 0 ? " next" : ""}" data-circ="${id}" aria-pressed="${k >= 0}">
              <div class="cc-top">${k >= 0 ? `<span class="cc-n">${k + 1}</span>` : ""}${flagHtml(d.bandera)}</div>
              <div class="cc-sil">${circuitSvg(d, 104, 60, k >= 0 ? "#ffffff" : "#c9ccd2", 2.2)}</div>
              <b class="cc-gp">${esc(short(d.gp))}</b><span class="cc-date">${esc(d.nombre)}</span></button>`;
          }).join("")}</div>
        </details>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">2 · Coches</span></div><div class="bd">
        ${seg("coches", [["reales", "Fin de 2026"], ["iguales", "Todos iguales"]], r.coches)}
        <div class="small dim">${r.coches === "iguales" ? `Los 11 equipos con el coche del ${esc(mejor.nombre)}, el mejor. Deciden los pilotos, las paradas y tu estrategia.` : "Cada equipo con el rendimiento real con el que acabó 2026."}${r.rey ? " El rey de la pista se juega con coches distintos." : ""}</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">3 · Equipo</span>${t ? `<span class="small">${esc(t.nombre)}</span>` : ""}</div><div class="bd" style="padding:0">
        ${teams.map((x) => `<div class="list-item${team === x.id ? " sel" : ""}" ${r.rey ? "" : `data-team="${x.id}"`} style="${r.rey ? (team === x.id ? "" : "opacity:.45") : "cursor:pointer"}">
          <span class="teamdot" style="background:${x.color};height:34px;width:6px"></span>
          <span class="hpair">${x.pilotos.map((p) => helmetSvg(x.color, p.numero, p.abrev, 26, p.nombre)).join("")}</span>
          <div class="grow"><b class="up">${esc(x.nombre)}</b><br><span class="small dim">${x.pilotos.map((p) => esc(p.nombre)).join(" · ")}</span></div>
          <span class="small" style="width:14px">${team === x.id ? "✔" : ""}</span></div>`).join("")}
        <details class="fold" data-fold="pilotos" ${abiertos.pilotos ? "open" : ""} style="margin:8px"><summary>${pilotos ? "Pilotos mezclados" : "Mezclar los pilotos"}</summary>
          <div class="row" style="gap:6px;margin:6px 0"><button type="button" class="grow" data-baraja="1">🔀 Sortear</button><button type="button" class="grow" data-suyos="1" ${pilotos ? "" : "disabled"}>Cada uno en su equipo</button></div>
          <div class="small dim">O a mano: toca un piloto y después otro, y se cambian el asiento.</div>
          <div class="copa-asientos">${teams.map((x, i) => `<div><span class="teamdot" style="background:${x.color}"></span><span class="small">${esc(x.nombre)}</span>${x.pilotos.map((d, k) => `<button type="button" data-asiento="${i * 2 + k}" class="${cogido === i * 2 + k ? "on" : ""}" aria-label="${esc(d.nombre)}, ${esc(x.nombre)}">${esc(d.abrev)}</button>`).join("")}</div>`).join("")}</div>
        </details>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">4 · Modos especiales</span></div><div class="bd">
        <div class="small dim">${especialesDe(r).length ? esc(especialesDe(normalizaReglas(r, n)).join(" · ").replace(/^./, (x) => x.toUpperCase())) : "Ninguno. Se pueden mezclar."}</div>
        <details class="fold" data-fold="especiales" ${abiertos.especiales ? "open" : ""}><summary>Elegir modos</summary>
          <div class="small"><b>❌ Eliminación</b></div>
          <div class="small dim">${n < 2 ? "Hacen falta al menos dos carreras." : `Tras cada carrera caen los últimos de la general. ${r.eliminacion ? `En ${n} carreras: quedan ${Array.from({ length: n - 1 }, (_, k) => 22 - caidosTras(k + 1, n, 22, r.eliminacion!)).join(", ")}.` : "¿Cuántos llegan a la última?"}`}</div>
          ${n < 2 ? "" : seg("elim", [["0", "No"], ["4", "Final de 4"], ["5", "De 5"], ["6", "De 6"]], String(r.eliminacion ?? 0))}
          ${check("rey", "👑 Rey de la pista", n < 2 ? "Hacen falta al menos dos carreras." : "Empiezas con el mejor coche. Cada vez que ganas, bajas al siguiente peor. ¿Hasta dónde llegas?", n >= 2)}
          ${check("robo", "🫳 Robo de pilotos", r.rey ? "No va con el rey de la pista: cambias de pilotos con cada equipo." : n < 2 ? "Hacen falta al menos dos carreras." : "Si ganas, le quitas un piloto a otro equipo. Si tu equipo queda último, te quitan a ti al mejor.", n >= 2 && !r.rey)}
          ${check("traidor", "🕵️ El traidor", r.rey ? "No va con el rey de la pista: cambias de pilotos con cada equipo." : n < 3 ? "Hacen falta al menos tres carreras." : "Uno de los tuyos ha firmado con un rival. Desobedece y se cuela en las frenadas. Cázalo antes de que se vaya.", n >= 3 && !r.rey)}
          ${check("leyendas", "🏛️ Leyendas", "Alonso 2012, Vettel 2011, Hamilton 2020, Schumacher… Una en cada equipo, junto a su mejor piloto de hoy.")}
          ${check("cartas", "🃏 Cartas de caos", `Antes de cada carrera eliges una de tres. Hay ${Object.keys(CARTAS).length}.`)}
          ${check("ciegas", "🙈 Muro a ciegas", "En carrera, ni tiempos, ni puestos, ni radar: solo lo que te cuentan tus pilotos por radio.")}
        </details>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">5 · Reglas</span></div><div class="bd">
        <div class="small dim">${esc(reglasTxt(r))}</div>
        <details class="fold" data-fold="reglas" ${abiertos.reglas ? "open" : ""}><summary>Cambiar las reglas</summary>
          <div class="small dim">Puntuación</div>
          ${seg("puntos", (Object.keys(PUNTOS) as PuntosId[]).map((k) => [k, PUNTOS[k].nombre]), r.puntos)}
          <div class="small dim copa-que">${PUNTOS[r.puntos].que}.${PUNTOS[r.puntos].sprint.length ? ` Sprint: ${r.puntos === "todos" ? "de 11 a 1" : PUNTOS[r.puntos].sprint.join("-")}.` : ""}</div>
          ${check("pole", "Punto por la pole", hayClasificacion(r) ? "Para el más rápido de la clasificación." : "Con estas reglas no hay clasificación.", hayClasificacion(r))}
          ${check("vueltaRapida", "Punto por la vuelta rápida", "De la carrera, si acaba clasificado.")}
          ${check("finalDoble", "Final con puntos dobles", "La última carrera vale el doble.")}
          ${check("descarte", "Descartar el peor fin de semana", r.eliminacion ? "No va con la eliminación." : n < 3 ? "Hacen falta al menos tres carreras." : "Solo para pilotos, desde la tercera carrera.", n >= 3 && !r.eliminacion)}
          <div class="small dim" style="margin-top:8px">Parrilla</div>
          ${seg("parrilla", (Object.keys(PARRILLA) as ParrillaId[]).map((k) => [k, PARRILLA[k].nombre]), r.parrilla)}
          <div class="small dim copa-que">${PARRILLA[r.parrilla].que}.</div>
          <div class="small dim">Fin de semana</div>
          ${seg("inicio", (Object.keys(INICIO) as InicioId[]).map((k) => [k, INICIO[k].nombre]), r.inicio)}
          <div class="small dim copa-que">${INICIO[r.inicio].que}${r.inicio === "RACE" && r.parrilla === "clasificacion" ? ": la parrilla sale del nivel de coches y pilotos" : ""}.</div>
          <div class="small dim">Distancia</div>
          ${seg("dur", DURACION, String(r.duracion ?? 100))}
          ${(r.duracion ?? 100) < 100 ? `<div class="small dim copa-que">${r.duracion === 25 ? "Carreras y sprints muy cortas, sin obligación de parar" : "Media carrera y media sprint, con los dos compuestos obligatorios"}.</div>` : ""}
          <div class="small dim">Averías y accidentes</div>
          ${seg("caos", (Object.keys(CAOS_TXT) as CaosId[]).map((k) => [k, CAOS_TXT[k].nombre]), r.caos ?? "normal")}
          <div class="small dim copa-que">${CAOS_TXT[r.caos ?? "normal"].que}.</div>
          ${check("lastre", "Lastre de éxito", n < 2 ? "Hacen falta al menos dos carreras." : "Los siete primeros de la general llevan de 10 a 1 kg de más en la siguiente.", n >= 2)}
          <div class="small dim" style="margin-top:8px">Tiempo</div>
          ${seg("wx", (Object.keys(TIEMPO) as TiempoCopa[]).map((k) => [k, TIEMPO[k].name]), r.tiempo)}
          <div class="small dim copa-que">${esc(TIEMPO[r.tiempo].what)}.</div>
          <div class="small dim">Pilotos y reglamento</div>
          ${seg("yr", [["2027", "2027"], ["2026", "2026"]], String(year) as "2026" | "2027")}
        </details>
      </div></div>
      <div class="sticky-cta"><button class="red big-cta" id="go" ${t && n ? "" : "disabled"}>${!n ? "Elige al menos una carrera" : !t ? "Elige un equipo" : `Empezar con ${esc(t.nombre)} · ${n} ${n === 1 ? "carrera" : "carreras"}`}</button></div>
    </div>`;
    window.scrollTo(0, y);
    const cada = (attr: string, fn: (v: string) => void) => document.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach((el) => (el.onclick = () => { fn(el.getAttribute(`data-${attr}`)!); render(); }));
    cada("idea", (v) => { const p = PLANTILLAS[Number(v)].crea(); carreras = p.carreras; r = p.reglas; abiertos.circuitos = false; abiertos.especiales = especialesDe(r).length > 0; cogido = null; pilotos = p.mezcla ? barajar(asientos(equiposBase(year, r.leyendas))) : undefined; });
    cada("elim", (v) => { r.eliminacion = v === "0" ? undefined : (Number(v) as 4 | 5 | 6); });
    cada("circ", (v) => { const k = carreras.findIndex((x) => x.id === v); if (k >= 0) carreras.splice(k, 1); else carreras.push({ id: v, sprint: defaultSprint(v, year) }); });
    cada("spr", (v) => { carreras[Number(v)].sprint = !carreras[Number(v)].sprint; });
    const cambia = (a: number, b: number) => { [carreras[a], carreras[b]] = [carreras[b], carreras[a]]; };
    cada("sube", (v) => cambia(Number(v), Number(v) - 1));
    cada("baja", (v) => cambia(Number(v), Number(v) + 1));
    cada("quita", (v) => { carreras.splice(Number(v), 1); });
    cada("coches", (v) => { r.coches = v as ReglasCopa["coches"]; if (r.coches === "iguales") r.rey = undefined; });
    cada("team", (v) => { team = v; });
    cada("puntos", (v) => { r.puntos = v as PuntosId; });
    cada("parrilla", (v) => { r.parrilla = v as ParrillaId; });
    cada("inicio", (v) => { r.inicio = v as InicioId; });
    cada("wx", (v) => { r.tiempo = v as TiempoCopa; });
    cada("dur", (v) => { r.duracion = Number(v) as 100 | 50 | 25; });
    cada("caos", (v) => { r.caos = v as CaosId; });
    cada("baraja", () => { pilotos = barajar(asientos(teams)); cogido = null; });
    cada("suyos", () => { pilotos = undefined; cogido = null; });
    cada("asiento", (v) => {
      const b = Number(v), a = cogido;
      if (a === null) { cogido = b; return; }
      cogido = null;
      const o = asientos(teams);
      [o[a], o[b]] = [o[b], o[a]];
      pilotos = o.join() === asientos(equiposBase(year, r.leyendas)).join() ? undefined : o;
    });
    cada("yr", (v) => { year = Number(v) as 2026 | 2027; pilotos = undefined; cogido = null; });
    document.querySelectorAll<HTMLInputElement>("[data-ex]").forEach((el) => (el.onchange = () => {
      const k = el.dataset.ex as "pole";
      r[k] = el.checked;
      // con otros pilotos, el reparto a mano ya no vale; y las leyendas se miden con el mismo coche
      if ((k as string) === "leyendas") { pilotos = undefined; cogido = null; if (el.checked && !r.rey) r.coches = "iguales"; }
      render();
    }));
    document.querySelectorAll<HTMLDetailsElement>("[data-fold]").forEach((el) => (el.ontoggle = () => { abiertos[el.dataset.fold!] = el.open; }));
    $<HTMLInputElement>("#cnom").oninput = (e) => { r.nombre = (e.target as HTMLInputElement).value; };
    $("#back").onclick = () => nav.home();
    $("#go").onclick = () => { if (team && carreras.length) onStart({ team, year, carreras, reglas: r, ...(pilotos ? { pilotos } : {}) }); };
  };
  setBack(() => nav.home());
  window.scrollTo(0, 0);
  render();
}

// ------------------------------------------------------------------ en marcha y final
export function copaScreen(nav: Nav, s: SeasonState, again: () => void, other: () => void, resto: () => void) {
  const e = s.copaEstado, fueraYo = sinPilotos(s);
  const cal = calendarOf(s), done = s.round >= cal.length, c = s.copa!;
  const ds = driverStandings(s, DRIVERS.length), ts = teamStandings(s, TEAMS);
  const campeon = person(ds[0].id), sig = done ? null : circuitOf(s, cal[s.round]);
  const empezado = !!s.weekend && s.weekend.next > 0;
  const kg = done ? {} : lastreDe(s, DRIVERS.length);
  const cartas = !done && !fueraYo ? cartasDeRonda(s) : null, robo = !done && !!e?.robo;
  if (cartas) saveSeason(s);
  const actual = e?.cartas.find((x) => x.ronda === s.round && x.elegida), abrevs = asientos(TEAMS);
  const caido = (id: number) => !!e?.eliminados.includes(abrevs[id]);
  const noticias = (e?.noticias ?? []).filter((x) => x.ronda === s.rounds.length), viejas = (e?.noticias ?? []).filter((x) => x.ronda < s.rounds.length).reverse();
  const nota = (x: { icono: string; texto: string }) => `<div class="copa-nota"><span>${x.icono}</span><span>${esc(x.texto)}</span></div>`;
  const mio = (id: string) => (id === s.playerTeam ? "me" : "");
  const fila = (x: (typeof ds)[number], i: number) => { const d = person(x.id); return `<tr class="${mio(d.team.id)}${caido(x.id) ? " copa-caido" : ""}"><td class="mono"><span class="pos">${i + 1}</span></td><td class="hcell">${helmetSvg(d.team.color, d.d.numero, d.d.abrev, 24, d.d.nombre)}${esc(d.d.nombre)}${kg[x.id] ? ` <span class="small dim">+${kg[x.id]} kg</span>` : ""}</td><td class="mono" style="text-align:right">${x.points}</td></tr>`; };
  const cabeza = ds.map((x, i) => ({ x, i })).filter(({ x, i }) => i < 6 || person(x.id).team.id === s.playerTeam);
  app().innerHTML = `<div style="padding-bottom:8px">
    <div class="panel"><div class="hd"><span class="t">${esc(c.nombre)}</span><button id="caj" title="Ajustes" aria-label="Ajustes">⚙️</button><button id="home" style="margin-left:4px">Inicio</button></div><div class="bd">
      ${done
        ? `<div class="champ">${helmetSvg(campeon.team.color, campeon.d.numero, campeon.d.abrev, 72, campeon.d.nombre)}<div><span class="kick">Campeón</span><h1>🏆 ${esc(campeon.d.nombre)}</h1><div class="dim">${esc(campeon.team.nombre)} · ${ds[0].points} ${ds[0].points === 1 ? "punto" : "puntos"}</div></div></div>
           <div class="small" style="margin-top:8px">Constructores: <b>${esc(ts[0].team.nombre)}</b>. Tu equipo acaba ${ord(ts.findIndex((x) => x.team.id === s.playerTeam) + 1)}.</div>`
        : fueraYo ? `<div class="small" style="margin-bottom:8px">Tus dos pilotos están eliminados. Se acabó para ti, pero el campeonato sigue.</div><button class="red big-cta" id="resto" style="width:100%">Ver quién gana</button>`
        : robo || cartas ? `<div class="small">${robo ? "Has ganado: elige a quién robas antes de seguir." : `Elige una carta para ${esc(short(sig.gp))}.`}</div>`
        : `<button class="red big-cta" id="go" style="width:100%">${flagHtml(sig.bandera)} ${empezado ? "Seguir en" : "Ir a"} ${esc(short(sig.gp))}</button>
           <div class="small dim" style="margin-top:6px">Carrera ${s.round + 1} de ${cal.length}${sig.formato === "sprint" ? " · con sprint" : ""}${c.finalDoble && s.round === cal.length - 1 ? ` · <span class="yellow">puntos dobles</span>` : ""}${actual ? ` · ${CARTAS[actual.elegida!].icono} ${esc(CARTAS[actual.elegida!].nombre)}` : ""}</div>`}
      ${c.rey && e ? `<div class="copa-rey">${escalera(s).map((t) => `<span class="${t.id === s.playerTeam ? "yo" : e.victorias.includes(t.id) ? "ok" : ""}" title="${esc(t.nombre)}"><i style="background:${t.color}"></i>${esc(t.nombre)}${e.victorias.includes(t.id) ? " ✓" : ""}</span>`).join("")}</div><div class="small dim">${e.victorias.length ? `Has ganado con ${e.victorias.length} ${e.victorias.length === 1 ? "equipo" : "equipos"}.` : "Gana una carrera para bajar al siguiente coche."}</div>` : ""}
    </div></div>
    ${noticias.length ? `<div class="panel"><div class="hd"><span class="t">Qué ha pasado</span></div><div class="bd small">${noticias.map(nota).join("")}</div></div>` : ""}
    ${robo ? `<div class="panel"><div class="hd"><span class="t">🫳 ¿A quién robas?</span></div><div class="bd">
      <div class="small dim">Das a cambio</div><div class="seg">${misPilotos(s).slice().reverse().map((d, i) => `<button type="button" data-doy="${esc(d.abrev)}" class="${i ? "" : "on"}">${esc(d.nombre)}</button>`).join("")}</div>
      <div class="copa-robo">${robables(s).map(({ d, t }) => `<button type="button" data-robo="${esc(d.abrev)}"><i style="background:${t.color}"></i><span><b>${esc(d.nombre)}</b><small>${esc(t.nombre)}</small></span></button>`).join("")}</div>
      <button id="norobo" style="width:100%;margin-top:8px">No robar a nadie</button></div></div>` : ""}
    ${cartas && !robo ? `<div class="copa-cartas">${cartas.opciones.map((id) => `<button type="button" data-carta="${id}"><span class="ci">${CARTAS[id].icono}</span><b>${esc(CARTAS[id].nombre)}</b><span>${esc(textoCarta(s, id))}</span></button>`).join("")}</div>` : ""}
    ${!done && !s.weekend && e?.traidor && !e.traidor.fuera && s.rounds.length ? `<div class="panel"><div class="hd"><span class="t">🕵️ Hay un traidor</span></div><div class="bd small">${e.traidor.acusado ? "Ya gastaste tu acusación. Se irá cuando le convenga." : `Solo puedes acusar una vez. Si aciertas, se va ya y te quedas con el mejor piloto de su nuevo equipo. Si esperas o fallas, te quedarás con el peor piloto de la parrilla.<div class="row" style="gap:6px;margin-top:8px">${TEAMS.find((t) => t.id === s.playerTeam)!.pilotos.map((d) => `<button type="button" class="grow" data-acusa="${esc(d.abrev)}">Acusar a ${esc(d.nombre)}</button>`).join("")}</div>`}</div></div>` : ""}
    ${s.rounds.length ? `<div class="panel"><div class="hd"><span class="t">Pilotos</span></div><div class="bd" style="padding:0">
      <table class="tv">${cabeza.map(({ x, i }) => fila(x, i)).join("")}</table>
      <details class="fold" style="margin:8px"><summary>Clasificación completa</summary><table class="tv">${ds.map(fila).join("")}</table></details>
    </div></div>
    <div class="panel"><div class="hd"><span class="t">Constructores</span></div><div class="bd" style="padding:0">
      <table class="tv">${ts.map((x, i) => `<tr class="${mio(x.team.id)}"><td class="mono"><span class="pos">${i + 1}</span></td><td><span class="teamdot" style="background:${x.team.color}"></span>${esc(x.team.nombre)}</td><td class="mono" style="text-align:right">${x.points}</td></tr>`).join("")}</table>
    </div></div>` : ""}
    <div class="panel"><div class="hd"><span class="t">Carreras</span><span class="small dim">${s.rounds.length}/${cal.length}</span></div><div class="bd" style="padding:0">
      ${cal.map((id, i) => {
        const d = circuitOf(s, id), rr = s.rounds[i], g = rr?.race?.find(isClassified), gana = g && whoAt(s, i, g.id);
        return `<div class="list-item${i === s.round ? " next" : ""}"><span class="pos">${i + 1}</span><div class="grow"><b>${flagHtml(d.bandera)} ${esc(short(d.gp))}</b>${d.formato === "sprint" ? ' <span class="cc-spr">Sprint</span>' : ""}${gana ? `<br><span class="small dim">Gana ${esc(gana.d.nombre)}</span>` : ""}</div>${rr ? `<button data-ronda="${i}">Ver</button>` : ""}</div>`;
      }).join("")}
    </div></div>
    <div class="panel"><div class="hd"><span class="t">Reglas</span></div><div class="bd small">${c.coches === "iguales" ? "Todos con el mismo coche" : "Coches de fin de 2026"}${copaPickOf(s).pilotos ? " · pilotos mezclados" : ""} · ${esc(reglasTxt(c))}.</div></div>
    ${viejas.length ? `<details class="fold panel"><summary>Lo que pasó antes</summary><div class="small" style="padding:8px 10px">${viejas.map((x) => nota({ icono: x.icono, texto: `Carrera ${x.ronda}. ${x.texto}` })).join("")}</div></details>` : ""}
    ${done ? `<div class="sticky-cta row"><button id="other">Montar otro</button><button class="red big-cta grow" id="again">Repetir</button></div>` : ""}
  </div>`;
  $("#home").onclick = () => nav.home();
  $("#caj").onclick = () => abrirAjustes();
  document.querySelectorAll<HTMLElement>("[data-ronda]").forEach((b) => (b.onclick = () => {
    // con los pilotos donde estaban entonces; al cerrar, los de ahora
    const rr = s.rounds[Number(b.dataset.ronda)];
    if (!rr.asientos) return roundSheet(rr, s.playerTeam);
    useSeason({ ...s, copaEstado: undefined, playerTeam: rr.miEquipo ?? s.playerTeam, grid: mezclarPilotos(s.grid!, rr.asientos) });
    roundSheet(rr, rr.miEquipo ?? s.playerTeam, undefined, () => useSeason(s));
  }));
  const repinta = () => { saveSeason(s); useSeason(s); copaScreen(nav, s, again, other, resto); };
  let doy = misPilotos(s).at(-1)?.abrev ?? "";
  document.querySelectorAll<HTMLElement>("[data-doy]").forEach((b) => (b.onclick = () => { doy = b.dataset.doy!; document.querySelectorAll("[data-doy]").forEach((x) => x.classList.toggle("on", x === b)); }));
  document.querySelectorAll<HTMLElement>("[data-robo]").forEach((b) => (b.onclick = async () => {
    const x = robables(s).find((y) => y.d.abrev === b.dataset.robo)!, yo = misPilotos(s).find((d) => d.abrev === doy)!;
    if (await confirmSheet(`¿Robar a ${x.d.nombre} (${x.t.nombre}) y dar a cambio a ${yo.nombre}?`, "Robar")) { robar(s, x.d.abrev, yo.abrev); repinta(); }
  }));
  const nr = document.getElementById("norobo");
  if (nr) nr.onclick = () => { e!.robo = undefined; repinta(); };
  document.querySelectorAll<HTMLElement>("[data-carta]").forEach((b) => (b.onclick = async () => {
    const id = b.dataset.carta!;
    if (await confirmSheet(`¿Jugar «${CARTAS[id].nombre}» en esta carrera? ${textoCarta(s, id)}`, "Jugarla")) { eligeCarta(s, id); repinta(); }
  }));
  document.querySelectorAll<HTMLElement>("[data-acusa]").forEach((b) => (b.onclick = async () => {
    const d = misPilotos(s).find((x) => x.abrev === b.dataset.acusa)!;
    if (await confirmSheet(`¿Acusar a ${d.nombre}? No habrá otra oportunidad.`, "Acusar")) { acusar(s, d.abrev); repinta(); }
  }));
  const re = document.getElementById("resto");
  if (re) re.onclick = resto;
  if (done) { $("#again").onclick = again; $("#other").onclick = other; }
  else if (document.getElementById("go")) {
    prepararEntradaPaddock($("#go"), () => paddockPrevisto(s));
    $("#go").onclick = () => empezarFinDeSemana(nav, s);
  }
  setBack(() => nav.home());
  window.scrollTo(0, 0);
}

/** Lo que se añade a los resultados de la carrera: la general, los puntos sueltos y las sanciones que quedan. */
export function trasCarreraHtml(s: SeasonState, gp: string, tabla: typeof standingsHtml): string {
  const r = s.rounds[s.rounds.length - 1], ts = teamStandings(s, TEAMS), tp = ts.findIndex((x) => x.team.id === s.playerTeam);
  const extra = puntosExtra(s, r).map((x) => `+1 por la ${x.por}: ${DRIVERS[x.id].d.nombre}`);
  if (r.multi) for (const [k, x] of new Map(Object.entries(r.multi).map(([id, m]) => [m, id]))) void x, extra.push(`puntos ×${String(k).replace(".", ",")} para ${Object.entries(r.multi).filter(([, m]) => m === k).map(([id]) => DRIVERS[Number(id)].d.nombre).join(" y ")}`);
  for (const [id, p] of Object.entries(r.bonus ?? {})) extra.push(`carta: ${p > 0 ? "+" : "−"}${Math.abs(p)} para ${DRIVERS[Number(id)].d.nombre}`);
  const pie = `<div class="small dim" style="margin-top:6px">${extra.length ? `${esc(extra.join(" · "))}.<br>` : ""}Constructores: ${esc(ts[tp].team.nombre)}, ${ord(tp + 1)} con ${ts[tp].points} pts.</div>`;
  return tabla(gp, driverStandings({ ...s, rounds: s.rounds.slice(0, -1) }, DRIVERS.length), driverStandings(s, DRIVERS.length), s.playerTeam, pie, s.copa!.nombre)
    + (s.gridPens?.length && s.round < calendarOf(s).length ? `<div class="panel"><div class="hd"><span class="t">⚖️ Sanciones para la próxima carrera</span></div><div class="bd small">${s.gridPens.map((g) => `<div>${esc(g.nombre)}: <b>${g.places} puestos</b> en la parrilla (${esc(g.why)}).</div>`).join("")}</div></div>` : "");
}

// ------------------------------------------------------------------ palmarés
export function fichaPalmares(s: SeasonState): FichaPalmares {
  const ds = driverStandings(s, DRIVERS.length), ts = teamStandings(s, TEAMS), k = ds.findIndex((x) => person(x.id).team.id === s.playerTeam);
  const t = TEAMS.find((x) => x.id === s.playerTeam)!;
  return {
    fecha: new Date().toISOString().slice(0, 10), nombre: s.copa!.nombre, equipo: t.nombre, color: t.color, carreras: s.rounds.length,
    campeon: person(ds[0].id).d.nombre, constructores: ts[0].team.nombre, piloto: { nombre: person(ds[k].id).d.nombre, pos: k + 1 },
    pos: ts.findIndex((x) => x.team.id === s.playerTeam) + 1, coches: s.copa!.coches, puntos: s.copa!.puntos,
    ...(s.copa!.rey ? { rey: s.copaEstado?.victorias.length ?? 0 } : {}),
  };
}

export function palmaresSheet() {
  sheet(`<div class="row"><b class="up grow">🏆 Palmarés</b><button data-close>Cerrar</button></div>
    ${loadPalmares().map((f) => `<div class="slotrow"><span class="teamdot" style="background:${esc(f.color)};height:40px"></span><div class="grow" style="min-width:0">
      <b>${f.piloto.pos === 1 ? "🏆 " : ""}${f.pos === 1 ? "🛠️ " : ""}${esc(f.nombre)}</b> <span class="small dim">· ${f.carreras} ${f.carreras === 1 ? "carrera" : "carreras"} · ${fmtDate(f.fecha)}</span><br>
      <span class="small">${esc(f.equipo)}: ${esc(f.piloto.nombre)} ${ord(f.piloto.pos)}, equipo ${ord(f.pos)}${f.piloto.pos === 1 ? "" : ` · campeón, ${esc(f.campeon)}`}${f.rey !== undefined ? ` · 👑 ganó con ${f.rey} ${f.rey === 1 ? "equipo" : "equipos"}` : ""}</span></div></div>`).join("")}
    <div class="small dim" style="margin-top:8px">🏆 título de pilotos · 🛠️ título de constructores</div>`);
}
