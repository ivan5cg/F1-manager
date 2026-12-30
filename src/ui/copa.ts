// Campeonato a medida: la pantalla para montarlo, la del campeonato en marcha (con su final) y el palmarés.
// Las reglas y lo que cambian en cada fin de semana están en sim/copa.ts.
import { BASE_TEAMS as BASE_TEAMS_2026, BASE_TEAMS_2027, CIRCUITS, CALENDARIO_2027, DRIVERS, TEAMS, calendarOf, circuitOf, person, whoAt } from "./data";
import { $, esc, flagHtml, fmtDate, setBack, sheet } from "./common";
import { helmetSvg, circuitSvg } from "./visual";
import { paddockPrevisto, prepararEntradaPaddock, type Nav } from "./hubs";
import { empezarFinDeSemana, roundSheet } from "./salas/comun";
import { abrirAjustes } from "./ajustes";
import { circuitIds, defaultSprint, GP_WEATHER } from "./grandPrix";
import { loadPalmares } from "./store";
import { PUNTOS, hayClasificacion, igualarCoches, lastreDe, mejorCoche, mezclarPilotos, type CaosId, type FichaPalmares, type InicioId, type TiempoCopa, type ParrillaId, type PuntosId, type ReglasCopa } from "../sim/copa";
import { driverStandings, isClassified, puntosExtra, teamStandings, type SeasonState } from "../sim/season";
import type { standingsHtml } from "./podium";

const app = () => document.getElementById("app")!;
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
  const base = mezclarPilotos(teamsForYear(p.year), p.pilotos);
  const c: ReglasCopa = { ...p.reglas, nombre: p.reglas.nombre.trim() || REGLAS.nombre };
  if (!hayClasificacion(c)) delete c.pole;
  if (p.carreras.length < 3) delete c.descarte;
  if (p.carreras.length < 2) delete c.lastre;
  return {
    v: 1, year: p.year, playerTeam: p.team, seed, round: 0, weekend: null, rounds: [],
    grid: c.coches === "iguales" ? igualarCoches(base) : base,
    calendar: p.carreras.map((x) => x.id),
    formatos: Object.fromEntries(p.carreras.map((x) => [x.id, x.sprint ? "sprint" : "normal"])),
    gp: { tiempo: c.tiempo === "sorpresa" ? "clima" : c.tiempo },
    copa: c,
  };
}

/** Lo elegido en un campeonato ya empezado (para repetirlo o cambiarlo). */
export function copaPickOf(s: SeasonState): CopaPick {
  const year = s.year === 2026 ? 2026 : 2027, pilotos = asientos(s.grid!);
  return { ...(pilotos.join() !== asientos(teamsForYear(year)).join() ? { pilotos } : {}), team: s.playerTeam, year, carreras: s.calendar!.map((id) => ({ id, sprint: circuitOf(s, id).formato === "sprint" })), reglas: { ...s.copa! } };
}

// ------------------------------------------------------------------ plantillas
const normales = (...ids: string[]) => ids.map((id) => ({ id, sprint: false }));
const alAzar = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
type Idea = Pick<CopaPick, "carreras" | "reglas"> & { mezcla?: boolean };
function sorpresa(): Idea {
  const ids = Object.keys(CIRCUITS), n = 3 + Math.floor(Math.random() * 4);
  const carreras = Array.from({ length: n }, () => ({ id: ids.splice(Math.floor(Math.random() * ids.length), 1)[0], sprint: Math.random() < 0.3 }));
  return { mezcla: Math.random() < 0.4, carreras, reglas: { ...REGLAS, nombre: "Sorpresa", lastre: Math.random() < 0.3, caos: alAzar(["poco", "normal", "normal", "mucho"]), puntos: alAzar(Object.keys(PUNTOS) as PuntosId[]), coches: alAzar(["reales", "iguales"]), parrilla: alAzar(Object.keys(PARRILLA) as ParrillaId[]), tiempo: alAzar(["clima", "variable", "lluvia", "sorpresa"]) } };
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
  { nombre: "🎲 Sorpréndeme", crea: sorpresa },
];

const extrasDe = (c: ReglasCopa) => [c.pole && "punto por la pole", c.vueltaRapida && "punto por la vuelta rápida", c.finalDoble && "final con puntos dobles", c.descarte && "sin el peor fin de semana"].filter(Boolean) as string[];
/** Las reglas en una línea. */
function reglasTxt(c: ReglasCopa): string {
  return [`Puntos: ${PUNTOS[c.puntos].nombre.toLowerCase()}`, ...extrasDe(c), `parrilla: ${PARRILLA[c.parrilla].nombre.toLowerCase()}`, INICIO[c.inicio].nombre.toLowerCase(), c.duracion && c.duracion < 100 && `al ${c.duracion} % de distancia`, c.lastre && "lastre de éxito", c.caos && c.caos !== "normal" && `${c.caos} caos`, `tiempo: ${TIEMPO[c.tiempo].name.toLowerCase()}`].filter(Boolean).join(" · ");
}

// ------------------------------------------------------------------ montar
export function copaSetupScreen(nav: Nav, onStart: (p: CopaPick) => void, prev?: CopaPick) {
  let team: string | null = prev?.team ?? null;
  let year: 2026 | 2027 = prev?.year ?? 2027;
  let carreras = prev?.carreras.map((x) => ({ ...x })) ?? [];
  let pilotos = prev?.pilotos;
  let cogido: number | null = null; // asiento elegido para cambiarlo por otro
  let r: ReglasCopa = { ...(prev?.reglas ?? REGLAS) };
  const abiertos: Record<string, boolean> = { circuitos: !carreras.length, reglas: false, pilotos: false };
  const ids = circuitIds();
  const seg = <K extends string>(attr: string, opts: [K, string][], on: K) => `<div class="seg${opts.length > 4 && attr === "wx" ? " copa-seg3" : ""}">${opts.map(([k, n]) => `<button type="button" data-${attr}="${k}" class="${on === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
  const check = (k: "pole" | "vueltaRapida" | "finalDoble" | "descarte" | "lastre", n: string, que: string, vale = true) =>
    `<label class="optrow"${vale ? "" : ` style="opacity:.5"`}><input type="checkbox" data-ex="${k}" ${r[k] && vale ? "checked" : ""} ${vale ? "" : "disabled"}><span><b>${n}</b><br><span class="small dim">${que}</span></span></label>`;
  const render = () => {
    const y = window.scrollY, teams = mezclarPilotos(teamsForYear(year), pilotos), t = teams.find((x) => x.id === team);
    const n = carreras.length, sprints = carreras.filter((x) => x.sprint).length, mejor = mejorCoche(teams);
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
        <div class="small dim">${r.coches === "iguales" ? `Los 11 equipos con el coche del ${esc(mejor.nombre)}, el mejor. Deciden los pilotos, las paradas y tu estrategia.` : "Cada equipo con el rendimiento real con el que acabó 2026."}</div>
      </div></div>
      <div class="panel"><div class="hd"><span class="t">3 · Equipo</span>${t ? `<span class="small">${esc(t.nombre)}</span>` : ""}</div><div class="bd" style="padding:0">
        ${teams.map((x) => `<div class="list-item${team === x.id ? " sel" : ""}" data-team="${x.id}" style="cursor:pointer">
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
      <div class="panel"><div class="hd"><span class="t">4 · Reglas</span></div><div class="bd">
        <div class="small dim">${esc(reglasTxt(r))}</div>
        <details class="fold" data-fold="reglas" ${abiertos.reglas ? "open" : ""}><summary>Cambiar las reglas</summary>
          <div class="small dim">Puntuación</div>
          ${seg("puntos", (Object.keys(PUNTOS) as PuntosId[]).map((k) => [k, PUNTOS[k].nombre]), r.puntos)}
          <div class="small dim copa-que">${PUNTOS[r.puntos].que}.${PUNTOS[r.puntos].sprint.length ? ` Sprint: ${r.puntos === "todos" ? "de 11 a 1" : PUNTOS[r.puntos].sprint.join("-")}.` : ""}</div>
          ${check("pole", "Punto por la pole", hayClasificacion(r) ? "Para el más rápido de la clasificación." : "Con estas reglas no hay clasificación.", hayClasificacion(r))}
          ${check("vueltaRapida", "Punto por la vuelta rápida", "De la carrera, si acaba clasificado.")}
          ${check("finalDoble", "Final con puntos dobles", "La última carrera vale el doble.")}
          ${check("descarte", "Descartar el peor fin de semana", n < 3 ? "Hacen falta al menos tres carreras." : "Solo para pilotos, desde la tercera carrera.", n >= 3)}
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
    cada("idea", (v) => { const p = PLANTILLAS[Number(v)].crea(); carreras = p.carreras; r = p.reglas; abiertos.circuitos = false; cogido = null; pilotos = p.mezcla ? barajar(asientos(teamsForYear(year))) : undefined; });
    cada("circ", (v) => { const k = carreras.findIndex((x) => x.id === v); if (k >= 0) carreras.splice(k, 1); else carreras.push({ id: v, sprint: defaultSprint(v, year) }); });
    cada("spr", (v) => { carreras[Number(v)].sprint = !carreras[Number(v)].sprint; });
    const cambia = (a: number, b: number) => { [carreras[a], carreras[b]] = [carreras[b], carreras[a]]; };
    cada("sube", (v) => cambia(Number(v), Number(v) - 1));
    cada("baja", (v) => cambia(Number(v), Number(v) + 1));
    cada("quita", (v) => { carreras.splice(Number(v), 1); });
    cada("coches", (v) => { r.coches = v as ReglasCopa["coches"]; });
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
      pilotos = o.join() === asientos(teamsForYear(year)).join() ? undefined : o;
    });
    cada("yr", (v) => { year = Number(v) as 2026 | 2027; pilotos = undefined; cogido = null; });
    document.querySelectorAll<HTMLInputElement>("[data-ex]").forEach((el) => (el.onchange = () => { r[el.dataset.ex as "pole"] = el.checked; render(); }));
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
export function copaScreen(nav: Nav, s: SeasonState, again: () => void, other: () => void) {
  const cal = calendarOf(s), done = s.round >= cal.length, c = s.copa!;
  const ds = driverStandings(s, DRIVERS.length), ts = teamStandings(s, TEAMS);
  const campeon = person(ds[0].id), sig = done ? null : circuitOf(s, cal[s.round]);
  const empezado = !!s.weekend && s.weekend.next > 0;
  const kg = done ? {} : lastreDe(s, DRIVERS.length);
  const mio = (id: string) => (id === s.playerTeam ? "me" : "");
  const fila = (x: (typeof ds)[number], i: number) => { const d = person(x.id); return `<tr class="${mio(d.team.id)}"><td class="mono"><span class="pos">${i + 1}</span></td><td class="hcell">${helmetSvg(d.team.color, d.d.numero, d.d.abrev, 24, d.d.nombre)}${esc(d.d.nombre)}${kg[x.id] ? ` <span class="small dim">+${kg[x.id]} kg</span>` : ""}</td><td class="mono" style="text-align:right">${x.points}</td></tr>`; };
  const cabeza = ds.map((x, i) => ({ x, i })).filter(({ x, i }) => i < 6 || person(x.id).team.id === s.playerTeam);
  app().innerHTML = `<div style="padding-bottom:8px">
    <div class="panel"><div class="hd"><span class="t">${esc(c.nombre)}</span><button id="caj" title="Ajustes" aria-label="Ajustes">⚙️</button><button id="home" style="margin-left:4px">Inicio</button></div><div class="bd">
      ${done
        ? `<div class="champ">${helmetSvg(campeon.team.color, campeon.d.numero, campeon.d.abrev, 72, campeon.d.nombre)}<div><span class="kick">Campeón</span><h1>🏆 ${esc(campeon.d.nombre)}</h1><div class="dim">${esc(campeon.team.nombre)} · ${ds[0].points} ${ds[0].points === 1 ? "punto" : "puntos"}</div></div></div>
           <div class="small" style="margin-top:8px">Constructores: <b>${esc(ts[0].team.nombre)}</b>. Tu equipo acaba ${ord(ts.findIndex((x) => x.team.id === s.playerTeam) + 1)}.</div>`
        : `<button class="red big-cta" id="go" style="width:100%">${flagHtml(sig.bandera)} ${empezado ? "Seguir en" : "Ir a"} ${esc(short(sig.gp))}</button>
           <div class="small dim" style="margin-top:6px">Carrera ${s.round + 1} de ${cal.length}${sig.formato === "sprint" ? " · con sprint" : ""}${c.finalDoble && s.round === cal.length - 1 ? ` · <span class="yellow">puntos dobles</span>` : ""}</div>`}
    </div></div>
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
    ${done ? `<div class="sticky-cta row"><button id="other">Montar otro</button><button class="red big-cta grow" id="again">Repetir</button></div>` : ""}
  </div>`;
  $("#home").onclick = () => nav.home();
  $("#caj").onclick = () => abrirAjustes();
  document.querySelectorAll<HTMLElement>("[data-ronda]").forEach((b) => (b.onclick = () => roundSheet(s.rounds[Number(b.dataset.ronda)], s.playerTeam)));
  if (done) { $("#again").onclick = again; $("#other").onclick = other; }
  else {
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
  };
}

export function palmaresSheet() {
  sheet(`<div class="row"><b class="up grow">🏆 Palmarés</b><button data-close>Cerrar</button></div>
    ${loadPalmares().map((f) => `<div class="slotrow"><span class="teamdot" style="background:${esc(f.color)};height:40px"></span><div class="grow" style="min-width:0">
      <b>${f.piloto.pos === 1 ? "🏆 " : ""}${f.pos === 1 ? "🛠️ " : ""}${esc(f.nombre)}</b> <span class="small dim">· ${f.carreras} ${f.carreras === 1 ? "carrera" : "carreras"} · ${fmtDate(f.fecha)}</span><br>
      <span class="small">${esc(f.equipo)}: ${esc(f.piloto.nombre)} ${ord(f.piloto.pos)}, equipo ${ord(f.pos)}${f.piloto.pos === 1 ? "" : ` · campeón, ${esc(f.campeon)}`}</span></div></div>`).join("")}
    <div class="small dim" style="margin-top:8px">🏆 título de pilotos · 🛠️ título de constructores</div>`);
}
