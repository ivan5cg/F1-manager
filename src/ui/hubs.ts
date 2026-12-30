import { cargarPaddock3d, precargarPiezas } from "./precarga3d";
import { montarPaddockPrevio, tomarPaddockPrevio } from "./paddockPrevio";
import type { DatosPaddock } from "../paddock/prueba";
import { empiezaCarga } from "./tiemposCarga";
import { cederAlPaddock, prepararSesion3d } from "./map3d/precargaSesion";
import { reaccionDe, type ResultadoPropio } from "../paddock/reacciones";
import type { SessionSnapshot } from "../sim/snapshot";
import { TEAMS, BASE_TEAMS, BASE_TEAMS_2027, ATR_2026, CIRCUITS, ROUNDS, DRIVERS, getTrack, calendarOf, ensureAeroPkgs, CALENDARS, CALENDARIO_2027, person, useSeason, conTemporada, circuitOf } from "./data";
import { $, esc, fmtDate, sheet, flagHtml, setBack, confirmSheet, alertSheet, hayWebGL2 } from "./common";
import { abrirAjustes } from "./ajustes";
import { isClassified, SeasonState, driverStandings, teamStandings, personId } from "../sim/season";
import { construirContextoPartida, type ContextoPartida } from "../paddock/partida";
import { WeekendInfo, sprintLapsOf } from "../sim/weekendInfo";
import {
  asegurarEstadoPaddock,
  momentoDe,
  charlasDelMomento,
  aplicarEncuentro,
  aplicarSetupTecnicoPaddock,
  asomarseGarajeRival,
  charlarConIngeniero,
  animarMecanicos,
  charlarConPiloto,
  escucharCorrillo,
  fotografiarCocheRival,
  citarParaTantear,
  type Encuentro,
} from "../sim/encuentros";
import { yearOf, gpWhere, copaWhere, fueraDeTemporada3d, necesitaReunion } from "./temporadaMeta";
import { canInstall, onInstallChange, promptInstall } from "./pwa";
import { helmetSvg, skyGradient, lightAt, reducedMotion, forecastIcon, teamCrest } from "./visual";
import { jefeDelJugador } from "../paddock/jefes";
import { SESSION_NAMES, isRaceKind, type SessionKind, type ResultRow, type TeamDef } from "../sim/sessionMeta";
import { saveSeason, loadSeason, partidasGuardadas, huecosDe, numeroDe, modoDe, type Modo, getActiveSlot, deleteSlot, checkImport, importInto, loadPalmares, storageUse, installed, isSafariLike, exportDue, loadPrefs, savePrefs } from "./store";
import { promesasHtml, syncMood } from "./vestuario";
import { galaHtml, galaOf } from "./ritual";
import { settlePkg } from "./tunel";
import { saltarRuedaSiNoToca, tocaRuedaPrensa } from "../sim/ruedaPrensa";
import {
  type Nav,
  type SalaId,
  crearFinDeSemana,
  empezarFinDeSemana,
  fijarGuardaSesion,
  lanzarConGuarda,
  simularConGuarda,
  exportarPartida,
  seasonTeam,
  resultsTable,
  mineHeadline,
  resultsSheet,
  nextSteps,
} from "./salas/comun";
import {
  resumenSalas,
  tarjetasSalasHtml,
  wireTarjetasSalas,
  barraRapidaHtml,
  wireBarraRapida,
  abrirSala,
} from "./salas/barra";

export type { Nav };
export { resultsTable, mineHeadline, resultsSheet };

const app = () => document.getElementById("app")!;
const flagOf = (id: string) => flagHtml(CIRCUITS[id].bandera);
const ord = (n: number) => `${n}.º`;

// ------------------------------------------------------------------ inicio
/** La marca del equipo en la lista de partidas: el escudo si es propio; si es real, su color (sin logos). */
function seasonMark(s: SeasonState, h: number): string {
  if (s.equipo) return `<span class="crestmark">${teamCrest(s.equipo, Math.round(h * 0.8))}</span>`;
  return `<span class="teamdot" style="background:${seasonTeam(s).color};height:${h}px"></span>`;
}

/** Dónde va una partida nueva (o importada): la primera vacía de su modo o, si están llenas, la que elija el jugador. */
function chooseSlot(modo: Modo, what: string, onPick: (slot: number) => void) {
  const list = huecosDe(modo);
  const empty = list.find((x) => !x.season);
  if (empty) return onPick(empty.slot);
  const { el, close } = sheet(`<div class="row"><b class="up grow">${esc(what)}</b><button data-close>Cancelar</button></div>
    <div class="small dim" style="margin:4px 0 8px">Las ${list.length} partidas de este modo están ocupadas. ¿Cuál sustituyes? Se borra entera (si la quieres guardar, expórtala antes).</div>
    ${list.map(({ slot, season }) => { const t = seasonTeam(season!); return `<div class="slotrow"><span class="slotn">${numeroDe(slot)}</span>${seasonMark(season!, 28)}<div class="grow"><b>${esc(t.name)}</b><br><span class="small dim">${partidaWhere(season!, false)}</span></div><button data-over="${slot}">Sustituir</button></div>`; }).join("")}`);
  el.querySelectorAll<HTMLButtonElement>("[data-over]").forEach((b) => (b.onclick = async () => {
    const n = Number(b.dataset.over);
    if (!(await confirmSheet(`¿Borrar la partida ${numeroDe(n)} (${seasonTeam(list.find((x) => x.slot === n)!.season!).name})?`, "Sustituir"))) return;
    close();
    onPick(n);
  }));
}

/** Por dónde va una partida de cualquier modo. */
function partidaWhere(s: SeasonState, midSession: boolean): string {
  if (s.copa) return copaWhere(s) + (midSession ? ` · <span class="yellow">sesión a medias</span>` : "");
  return s.gp ? gpWhere(s, midSession) : slotWhere(s) + (midSession ? ` · <span class="yellow">sesión a medias</span>` : "");
}
const MODO_NOMBRE: Record<Modo, string> = { temporada: "Temporada", gp: "Gran premio", copa: "Campeonato" };

/** Por dónde va una temporada guardada. */
function slotWhere(s: SeasonState): string {
  const cal = calendarOf(s);
  if (s.round >= cal.length) return `Temporada ${yearOf(s)} terminada`;
  const c = CIRCUITS[cal[s.round]];
  return `${yearOf(s)} · Ronda ${s.round + 1}/${cal.length} · ${flagHtml(c.bandera)} ${esc(c.gp.replace("Gran Premio de ", "GP de "))}`;
}

export function startScreen(nav: Nav, notice = "") {
  const list = partidasGuardadas();
  const active = getActiveSlot();
  const any = list.length > 0;
  const palmares = loadPalmares(), titulos = palmares.filter((x) => x.piloto.pos === 1 || x.pos === 1).length;
  app().innerHTML = `
  <div style="padding-bottom:16px">
    <div class="hero"><canvas id="herocv" aria-hidden="true"></canvas>
      <div class="herolive" id="herolive"></div>
      <div class="herotxt"><span class="kick">Temporada 2027</span><h1>Muro de Boxes</h1><div>${ROUNDS.length} o ${CALENDARIO_2027.ids.length} grandes premios. Tú decides en el muro.</div></div>
    </div>
    <div id="instslot"></div>
    ${any && isSafariLike() && !installed() && !loadPrefs().sinAvisoSafari ? `<div class="notice" id="safari"><div class="grow small">Instala el juego en la pantalla de inicio (Compartir → «Añadir a pantalla de inicio») o exporta la partida: Safari borra los datos de las webs que no se usan en 7 días.</div><button id="safarix" aria-label="No volver a mostrar">✕</button></div>` : ""}
    ${any ? `<div class="panel"><div class="hd"><span class="t">Tus partidas</span></div><div class="bd" style="padding:0">
      ${list.map(({ slot, season, midSession }) => {
        const t = seasonTeam(season);
        return `<div class="slotrow${slot === active ? " on" : ""}">${seasonMark(season, 34)}
          <div class="grow" style="min-width:0"><b class="up">${esc(t.name)}</b> <span class="small dim">· ${MODO_NOMBRE[modoDe(slot)]} ${numeroDe(slot)}${season.equipo ? " · equipo propio" : ""}</span><br><span class="small">${partidaWhere(season, midSession)}</span></div>
          <button data-more="${slot}" aria-label="Más opciones: ${MODO_NOMBRE[modoDe(slot)].toLowerCase()} ${numeroDe(slot)}">⋯</button><button class="${slot === active ? "red" : ""}" data-open="${slot}">${season.gp && season.round >= calendarOf(season).length ? "Ver" : "Seguir"}</button></div>`;
      }).join("")}
      ${notice ? `<div class="small green" style="padding:6px 10px">${notice}</div>` : ""}
      <div class="small dim" style="padding:6px 10px">Las partidas se guardan en este navegador. Para no perderlas o llevarlas a otro dispositivo, expórtalas (⋯) e impórtalas allí.<span id="stuse"></span></div>
    </div></div>` : ""}
    <div class="panel"><div class="hd"><span class="t">Nueva temporada</span></div><div class="bd">
      <div class="row small" style="gap:6px;margin-bottom:4px"><span class="dim">Calendario</span><div class="seg grow" id="calseg" style="margin:0">${(["corta", "completa"] as const).map((k) => `<button data-cal="${k}" class="${(loadPrefs().calendario ?? "corta") === k ? "on" : ""}">${k === "corta" ? `Corto · ${ROUNDS.length} GP` : `Completo · ${CALENDARIO_2027.ids.length} GP`}</button>`).join("")}</div></div>
      <div class="small dim" style="margin-bottom:8px">El corto es una minitemporada de ${ROUNDS.length} carreras; el completo, el calendario oficial de 2027 (${CALENDARIO_2027.ids.length} GP, 10 sprints). Arrancas en el invierno post-Abu Dabi 2026.</div>
      <div class="newcards">
        <button class="newcard" id="real"><b>Equipo real</b><span>Uno de los 11 equipos de 2027, partiendo de su rendimiento real al cierre de 2026 y su cuota ATR.</span></button>
        <button class="newcard" id="build"><b>Crea tu equipo</b><span>Ficha pilotos, jefe, técnico y motor con 100 M de techo de gasto, y gestiona las unidades de potencia.</span></button>
      </div>
    </div></div>
    <div class="panel"><div class="hd"><span class="t">Campeonato a medida</span></div><div class="bd">
      <button class="newcard wide" id="copanew"><b>Monta tu campeonato</b><span>De una carrera a ${Object.keys(CIRCUITS).length}, con sprint donde quieras. Tú pones la puntuación, la parrilla y el tiempo, y si los coches son los reales o todos iguales.</span></button>
      ${palmares.length ? `<button id="palmares" style="width:100%;margin-top:8px">🏆 Palmarés · ${titulos} ${titulos === 1 ? "título" : "títulos"} en ${palmares.length} ${palmares.length === 1 ? "campeonato" : "campeonatos"}</button>` : ""}
    </div></div>
    <div class="panel"><div class="hd"><span class="t">Gran premio</span></div><div class="bd">
      <button class="newcard wide gpcard" id="gpnew"><b>Gran premio suelto</b><span>Eliges equipo, circuito y tiempo, y disputas un fin de semana entero: libres, clasificación, sprint si lo hay y carrera.</span></button>
    </div></div>
    <div class="panel"><div class="hd"><span class="t">Modo escenario</span></div><div class="bd">
      <button class="newcard wide" id="scen"><b>Escenarios</b><span>Once carreras reales de 2010 a 2024, a mitad de carrera y con la parrilla de aquel año. Te toca decidir en el muro: Abu Dabi 2010, Canadá 2011, Mónaco 2016, Abu Dabi 2021...</span></button>
    </div></div>
    <div style="padding:0 10px"><button id="import" style="width:100%">Importar partida desde un archivo</button><input type="file" id="importf" accept=".json,application/json" hidden></div>
  </div>`;
  $("#real").onclick = () => chooseSlot("temporada", "Nueva temporada", (slot) => nav.pickTeam(slot));
  document.querySelectorAll<HTMLButtonElement>("[data-cal]").forEach((b) => (b.onclick = () => {
    const p = loadPrefs(); p.calendario = b.dataset.cal as "corta" | "completa"; savePrefs(p);
    document.querySelectorAll<HTMLElement>("[data-cal]").forEach((x) => x.classList.toggle("on", x === b));
  }));
  const sx = document.getElementById("safarix");
  if (sx) sx.onclick = () => { const p = loadPrefs(); p.sinAvisoSafari = true; savePrefs(p); document.getElementById("safari")?.remove(); };
  const renderInstall = () => {
    const slot = document.getElementById("instslot");
    if (!slot) return false;
    if (!canInstall() || installed() || loadPrefs().sinAvisoInstalar) { slot.innerHTML = ""; return true; }
    slot.innerHTML = `<div class="notice" id="instban"><div class="grow small">Instala Muro de Boxes en el móvil para abrirlo a pantalla completa y jugar sin conexión.</div><button class="yellow" id="instgo">Instalar</button><button id="instx" aria-label="No volver a mostrar">✕</button></div>`;
    document.getElementById("instgo")!.onclick = () => { void promptInstall(); };
    document.getElementById("instx")!.onclick = () => { const p = loadPrefs(); p.sinAvisoInstalar = true; savePrefs(p); slot.innerHTML = ""; };
    return true;
  };
  renderInstall();
  const offInstall = onInstallChange(() => { if (!renderInstall()) offInstall(); });
  $("#build").onclick = () => chooseSlot("temporada", "Nueva temporada", (slot) => nav.build(slot));
  $("#scen").onclick = () => nav.scenarios();
  $("#gpnew").onclick = () => chooseSlot("gp", "Gran premio suelto", (slot) => nav.gp(slot));
  $("#copanew").onclick = () => chooseSlot("copa", "Campeonato a medida", (slot) => nav.copa(slot));
  const pal = document.getElementById("palmares");
  if (pal) pal.onclick = () => void import("./copa").then((m) => m.palmaresSheet());
  const gpo = list.find((x) => x.slot === active && x.season.gp && !x.season.copa && !x.season.rounds.length);
  if (gpo) prepararEntradaPaddock($(`[data-open="${active}"]`));
  document.querySelectorAll<HTMLElement>("[data-open]").forEach((b) => (b.onclick = () => nav.open(Number(b.dataset.open))));
  document.querySelectorAll<HTMLElement>("[data-more]").forEach((b) => (b.onclick = () => slotSheet(nav, Number(b.dataset.more))));
  const inp = $<HTMLInputElement>("#importf");
  $("#import").onclick = () => inp.click();
  inp.onchange = async () => {
    const f = inp.files?.[0];
    inp.value = "";
    if (!f) return;
    const chk = checkImport(await f.text());
    if (!chk.ok) { void alertSheet(chk.why); return; }
    const t = seasonTeam(chk.season);
    chooseSlot(chk.season.copa ? "copa" : chk.season.gp ? "gp" : "temporada", "Importar partida", (slot) => {
      if (!importInto(slot, chk.file)) { void alertSheet("No se ha podido guardar: el navegador no deja más espacio."); return; }
      startScreen(nav, `Importada: ${esc(t.name)}, ${partidaWhere(chk.season, false)}.`);
    });
  };
  // espacio que ocupa el juego (se sabe un poco después)
  void storageUse().then((u) => {
    const el = document.getElementById("stuse");
    if (!u || !el) return;
    const mb = u.used / 1048576;
    el.textContent = ` Ocupan ${mb < 0.1 ? "menos de 0,1" : mb.toFixed(1).replace(".", ",")} MB${u.persisted ? "; el navegador no las borrará por su cuenta" : ""}.`;
  });
  const cur = list.find((x) => x.slot === active);
  setBack(cur ? () => nav.open(active) : null);
  // la carrera de fondo se monta después de pintar la pantalla (tarda unas décimas)
  setTimeout(() => {
    const cv = document.getElementById("herocv") as HTMLCanvasElement | null;
    if (cv) void import("./attract").then((m) => { if (document.getElementById("herocv") === cv) m.startAttract(cv, $("#herolive")); });
  }, 80);
}

/** Opciones de una partida guardada: exportarla a un archivo o borrarla. */
function slotSheet(nav: Nav, slot: number) {
  const s = loadSeason(slot);
  if (!s) return;
  const t = seasonTeam(s);
  const { el, close } = sheet(`<div class="row"><b class="up grow">${MODO_NOMBRE[modoDe(slot)]} ${numeroDe(slot)} · ${esc(t.name)}</b><button data-close>Cerrar</button></div>
    <div class="small dim" style="margin:2px 0 8px">${partidaWhere(s, false)}</div>
    <div class="menulist">
      <button data-m="export"><b>Exportar a un archivo</b><span>Una copia de seguridad, o para seguirla en otro dispositivo con «Importar partida»</span></button>
      <button data-m="delete"><b>Borrar partida</b><span>No se puede deshacer</span></button>
    </div>`);
  el.querySelector<HTMLButtonElement>('[data-m="export"]')!.onclick = () => { exportarPartida(slot); close(); };
  el.querySelector<HTMLButtonElement>('[data-m="delete"]')!.onclick = async () => {
    if (!(await confirmSheet(`¿Borrar esta partida (${MODO_NOMBRE[modoDe(slot)].toLowerCase()} ${numeroDe(slot)}, ${t.name})? No se puede deshacer.`, "Borrar"))) return;
    deleteSlot(slot);
    close();
    nav.home();
  };
}

/** Elegir equipo real para una temporada nueva (arranque post-Abu Dhabi 2026 → 2027). */
export function teamPickerScreen(nav: Nav, slot: number) {
  let pick: string | null = null;
  const BT = BASE_TEAMS_2027;
  const rank = (key: "agarre" | "potencia", t: TeamDef) => 1 + BT.filter((o) => o[key] > t[key]).length;
  const gMin = Math.min(...BT.map((t) => t.agarre)), gMax = Math.max(...BT.map((t) => t.agarre));
  const atrOf = (id: string) => Math.round(70 + (50 * Math.max(0, ATR_2026.indexOf(id))) / Math.max(1, ATR_2026.length - 1));
  const level = (t: TeamDef) => { const r = rank("agarre", t); return r <= 2 ? "Aspira a ganar" : r <= 4 ? "Podios a tiro" : r <= 7 ? "Zona de puntos" : r <= 9 ? "Puntuar es un premio" : "Farolillo rojo"; };
  const render = () => {
    const y = window.scrollY;
    const chosen = BT.find((t) => t.id === pick);
    app().innerHTML = `
    <div style="padding-bottom:8px">
      <div class="panel"><div class="hd"><span class="t">Elige equipo · Post-Abu Dabi 2026</span><button id="back">Volver</button></div><div class="bd small">
        Partes con el rendimiento real de cierre de 2026 y la cuota FIA ATR que obtuvo el equipo en Constructores 2026 para diseñar el coche de 2027 en invierno.
      </div></div>
      <div class="panel"><div class="bd" style="padding:0">
        ${BT.map((t) => `<div class="list-item${pick === t.id ? " sel" : ""}" data-team="${t.id}" style="cursor:pointer">
          <span class="teamdot" style="background:${t.color};height:40px;width:6px"></span>
          <span class="hpair">${t.pilotos.map((p) => helmetSvg(t.color, p.numero, p.abrev, 30, p.nombre)).join("")}</span>
          <div class="grow"><b class="up">${esc(t.nombre)}</b> <span class="dim small">· motor ${esc(t.motor)} · ATR ${atrOf(t.id)} %</span><br><span class="small">${t.pilotos.map((p) => `#${p.numero} ${esc(p.nombre)}`).join(" · ")}</span>
            <div class="row small" style="gap:6px;margin-top:3px"><span class="lvl"><i style="width:${Math.round(12 + (88 * (t.agarre - gMin)) / (gMax - gMin))}%"></i></span><span class="dim">coche ${ord(rank("agarre", t))} · ICE ${ord(rank("potencia", t))} · <span class="${rank("agarre", t) <= 4 ? "green" : rank("agarre", t) >= 8 ? "yellow" : ""}">${level(t)}</span></span></div></div>
          <span class="small" style="width:14px">${pick === t.id ? "✔" : ""}</span></div>`).join("")}
      </div></div>
      <div class="sticky-cta"><button class="red big-cta" id="go" ${chosen ? "" : "disabled"}>${chosen ? `Planificar invierno 2027 con ${esc(chosen.nombre)}` : "Elige un equipo"}</button></div>
    </div>`;
    window.scrollTo(0, y);
    document.querySelectorAll<HTMLElement>("[data-team]").forEach((el) => (el.onclick = () => { pick = el.dataset.team!; render(); }));
    $("#back").onclick = () => nav.home();
    $("#go").onclick = () => { if (pick) nav.startReal(slot, pick); };
  };
  setBack(() => nav.home());
  window.scrollTo(0, 0);
  render();
}

// --------------------------------------------------------------- temporada (respaldo 2D por salas)
export function seasonScreen(nav: Nav, s: SeasonState) {
  // túnel de viento: el paquete del periodo que acaba de terminar
  if (ensureAeroPkgs(s)) { saveSeason(s); useSeason(s); }
  const ROUNDS_S = calendarOf(s);
  const done = s.round >= ROUNDS_S.length;
  const ds = driverStandings(s, DRIVERS.length);
  const ts = teamStandings(s, TEAMS);
  const champ = done ? person(ds[0].id) : null;
  const myTeam = TEAMS.find((t) => t.id === s.playerTeam)!;
  const myPos = ts.findIndex((x) => x.team.id === s.playerTeam) + 1;
  const mine = ds.map((x, i) => ({ x, i })).filter(({ x }) => x.id < 1000 && DRIVERS[x.id].team.id === s.playerTeam);
  const preReady = s.round === 0 && !s.rounds.length && !s.preseason?.done;

  app().innerHTML = `
  <div class="has-qbar">
    <div class="panel"><div class="hd"><span class="t">${s.equipo ? teamCrest(s.equipo, 18) + " " : ""}Temporada ${yearOf(s)} · ${esc(myTeam.nombre)}</span><button id="sea-aj" title="Ajustes">⚙️</button><button id="home" style="margin-left:4px">Inicio</button></div><div class="bd">
      ${done ? `<div class="champ">${helmetSvg(champ!.team.color, champ!.d.numero, champ!.d.abrev, 72, champ!.d.nombre)}<div><span class="kick">Campeón del mundo</span><h1>🏆 ${esc(champ!.d.nombre)}</h1><div class="dim">${esc(champ!.team.nombre)} · ${ds[0].points} puntos</div></div></div>` : `<div style="display:grid;gap:8px"><button class="red big-cta" id="go">${flagOf(ROUNDS_S[s.round])} ${s.weekend && s.weekend.round === s.round + 1 && s.weekend.next > 0 ? "Seguir en el" : "Ir al"} ${esc(CIRCUITS[ROUNDS_S[s.round]].gp)}</button>${!s.gp ? `<button id="fab-go">🏭 Ir a la fábrica (túnel, motor y taller)</button>` : ""}</div>`}
      ${s.rounds.length ? `<div class="small" style="margin-top:8px">${esc(myTeam.nombre)}: <b>${ord(myPos)}</b> de constructores con ${ts[myPos - 1].points} pts · ${mine.map(({ x, i }) => `${esc(DRIVERS[x.id].d.abrev)} ${ord(i + 1)} (${x.points})`).join(" · ")}</div>` : `<div class="small dim" style="margin-top:6px">Ronda ${Math.min(s.round + 1, ROUNDS_S.length)} de ${ROUNDS_S.length} · ${esc(myTeam.nombre)}</div>`}
    </div></div>
    ${preReady ? `<div class="notice" id="prenote"><div class="grow small">${flagHtml(yearOf(s) >= 2027 ? "🇧🇭" : "🇪🇸")} <b>Test de Pretemporada · ${yearOf(s) >= 2027 ? "Baréin (9 h)" : "Barcelona (8 h)"}</b> listo en la Oficina técnica antes del GP 1.</div>${fueraDeTemporada3d() ? `<button id="pre3d" title="Ir al paddock del test">Paddock 3D</button>` : ""}<button class="yellow" id="preopen">Abrir</button></div>` : ""}
    ${exportDue(getActiveSlot(), s.rounds.length) ? `<div class="notice" id="expnote"><div class="grow small">Llevas ${s.rounds.length} carreras sin copia de seguridad. Como el juego no está instalado, el navegador podría borrar la partida: expórtala a un archivo.</div><button id="expnow">Exportar</button><button id="expx" title="No volver a recordarlo" aria-label="No volver a recordarlo">✕</button></div>` : ""}
    <div id="salas-host"></div>
    ${done ? `${galaHtml(galaOf(s), yearOf(s))}<div style="padding:0 10px 8px;display:grid;gap:8px"><button class="red big-cta" id="nextyear">Empezar la temporada ${yearOf(s) + 1}</button><button id="again">Otra partida</button></div>` : ""}
  </div>
  <div id="qbar-host"></div>`;

  const refreshHub = () => {
    const host = document.getElementById("salas-host");
    const qhost = document.getElementById("qbar-host");
    if (!host || !qhost) return;
    if (s.preseason?.done) document.getElementById("prenote")?.remove();
    if (!exportDue(getActiveSlot(), s.rounds.length)) document.getElementById("expnote")?.remove();
    const res = resumenSalas(s, "temporada");
    host.innerHTML = tarjetasSalasHtml(s, "temporada", null, res);
    wireTarjetasSalas(host, nav, s, null, refreshHub);
    qhost.innerHTML = barraRapidaHtml(s, "temporada", null, res);
    wireBarraRapida(qhost, nav, s, "temporada", null, refreshHub);
  };
  refreshHub();

  setBack(() => nav.home());
  $("#home").onclick = () => nav.home();
  const sa = document.getElementById("sea-aj"); if (sa) sa.onclick = () => abrirAjustes();
  if (!done) {
    prepararEntradaPaddock($("#go"), () => paddockPrevisto(s));
    $("#go").onclick = () => empezarFinDeSemana(nav, s);
  }
  const fg = document.getElementById("fab-go");
  if (fg) fg.onclick = () => void import("./fabrica").then((m) => m.abrirFabrica(nav, s, () => nav.season()));
  else {
    $("#again").onclick = () => nav.home();
    const ny = document.getElementById("nextyear");
    if (ny) ny.onclick = () => void import("./finTemporada").then((m) => m.empezarFueraDeTemporada(nav, s));
  }
  const p3 = document.getElementById("pre3d");
  if (p3) p3.onclick = () => void import("./finTemporada").then((m) => m.abrirTestBarcelona(nav, s));
  const po = document.getElementById("preopen");
  if (po) po.onclick = () => abrirSala("oficina", nav, s, { seccion: "pretemporada", onChange: refreshHub });
  const en = document.getElementById("expnow");
  if (en) en.onclick = () => { exportarPartida(getActiveSlot()); document.getElementById("expnote")?.remove(); refreshHub(); };
  const ex = document.getElementById("expx");
  if (ex) ex.onclick = async () => { if (!(await confirmSheet("¿No volver a recordar que exportes las partidas?", "Ocultar aviso"))) return; const p = loadPrefs(); p.sinRecordatorio = true; savePrefs(p); document.getElementById("expnote")?.remove(); refreshHub(); };
}

// -------------------------------------------------------------- fin de semana (paddock 3D o respaldo 2D por salas)
// Al elegir el GP, preparar la ronda o acabar una sesión: adelantar la descarga y, con `previsto`, montar el paddock.
export function prepararEntradaPaddock(boton: HTMLElement, previsto?: () => DatosPaddock | null) {
  const red = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (red?.saveData || red?.effectiveType?.endsWith("2g") || typeof WebGL2RenderingContext === "undefined") return;
  const preparar = () => {
    if (!boton.isConnected || document.hidden || loadPrefs().paddock === "2d") return;
    void cargarPaddock3d().catch(() => {});
  };
  if (window.requestIdleCallback) window.requestIdleCallback(preparar, { timeout: 2000 });
  else setTimeout(preparar, 900);
  if (previsto) montarPaddockPrevio(boton, previsto);
}

function soportaWebGL2Rapido(): boolean {
  try {
    const cv = document.createElement("canvas");
    return !!cv.getContext("webgl2");
  } catch {
    return false;
  }
}

/** P2: resumen de la temporada para el paddock (solo lectura). */
function contextoPartidaDe(s: SeasonState): ContextoPartida {
  const pilotos = driverStandings(s, DRIVERS.length)
    .slice(0, 10)
    .map((x) => {
      const p = person(x.id);
      return { nombre: p.d.nombre, equipoId: p.team.id, puntos: x.points };
    });
  const constructores = teamStandings(s, TEAMS).map((x) => ({ equipoId: x.team.id, nombre: x.team.nombre, color: x.team.color, puntos: x.points }));
  const ri = s.rounds.length - 1;
  const ultima = ri >= 0 ? s.rounds[ri] : undefined;
  let ultimaCarrera: ContextoPartida["ultimaCarrera"];
  if (ultima?.race?.length) {
    const g = person(personId(s, ri, ultima.race[0].id));
    const propios = ultima.race.filter((r) => DRIVERS[r.id]?.team.id === s.playerTeam && (isClassified(r) || r.status === "ok"));
    ultimaCarrera = {
      gp: CIRCUITS[ultima.circuitId]?.gp ?? "",
      ganador: g.d.nombre,
      ganadorEquipoId: g.team.id,
      mejorPropio: propios.length ? Math.min(...propios.map((r) => r.pos)) : null,
    };
  }
  const moral = DRIVERS.filter((d) => d.team.id === s.playerTeam).map((d) => ({
    nombre: d.d.nombre,
    moral: s.weekend?.moral?.[d.id] ?? 60,
  }));
  const partida = construirContextoPartida({ rondas: s.rounds.length, pilotos, constructores, equipoJugador: s.playerTeam, ultimaCarrera, moral });
  // lo último que ha pasado en pista: la clasificación o la sprint de este fin de semana o, recién llegados, la carrera anterior
  const st = s.weekend;
  const mios = (rows: ResultRow[] | undefined, nombre: (id: number) => string): ResultadoPropio[] => (rows ?? [])
    .filter((r) => DRIVERS[r.id]?.team.id === s.playerTeam)
    .map((r) => ({ nombre: nombre(r.id), pos: isClassified(r) || r.status === "ok" ? r.pos : null }));
  partida.reaccion = reaccionDe({
    posicionPropia: partida.posicionPropia,
    clasificacion: mios(st?.results.Q, (id) => DRIVERS[id].d.nombre),
    sprint: mios(st?.results.SPRINT, (id) => DRIVERS[id].d.nombre),
    carrera: ultima?.race?.length && !st?.next ? { gp: (CIRCUITS[ultima.circuitId]?.gp ?? "").replace("Gran Premio de ", ""), pilotos: mios(ultima.race, (id) => person(personId(s, ri, id)).d.nombre) } : undefined,
  });
  return partida;
}

/** Lo que decide cómo es el paddock en este momento del fin de semana. */
function datosPaddock(s: SeasonState): DatosPaddock {
  const st = s.weekend!, def = CIRCUITS[st.circuitId], pdk = asegurarEstadoPaddock(s);
  const wk = new WeekendInfo(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
  const next = wk.nextKind();
  const horaMin = next ? wk.when(next).clock : 14 * 60;
  const luz = lightAt(horaMin);
  const cond = wk.conditions(next ? wk.when(next).day : Math.min(2, st.days.length - 1), horaMin);
  const aguaPista = cond.water.length ? cond.water.reduce((a, b) => a + b, 0) / cond.water.length : 0;
  const lluviaPrevista = wk.outlook(TEAMS.find((t) => t.id === s.playerTeam)!.meteo).find((o) => o.kind === next)?.rain ?? 0;
  const momento = momentoDe(st, pdk);
  const p = loadPrefs(), q = p.calidad3d;
  return {
    equipos: TEAMS.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, librea: t.librea, color2: t.librea?.color2 })),
    equipoJugador: s.playerTeam,
    jefeJugador: jefeDelJugador(s).nombre,
    equipoPropio: s.equipo,
    ordenConstructores: s.rounds.length ? teamStandings(s, TEAMS).map((r) => r.team.id) : TEAMS.map((t) => t.id),
    partida: contextoPartidaDe(s),
    circuitoId: st.circuitId,
    circuitoNombre: def.gp.replace("Gran Premio de ", "GP de "),
    hora: luz === "noche" ? "noche" : luz === "tarde" ? "tarde" : "dia",
    horaMin,
    momento,
    sesionSiguiente: next ? SESSION_NAMES[next] : undefined,
    lluvia: aguaPista >= 0.35 || (next ? lluviaPrevista : 0) >= 0.45,
    weather: cond.weather,
    aguaPista,
    calidadInicial: q === 0 || q === 1 || q === 2 || q === 3 ? q : 2,
    semilla: st.seed,
    encuentros: charlasDelMomento(s, momento, st.seed, TEAMS, st, { def }),
    vistaInicial: p.camaraPaddock ?? "primera",
    sensibilidad: p.sensibilidadPaddock ?? 1,
  };
}

/** Lo que se ajusta en la partida al llegar al fin de semana. Devuelve si hay que guardarla. */
function alLlegarAlFinDeSemana(s: SeasonState, pending: boolean): boolean {
  const st = s.weekend!, sinMoral = !s.gp && !st.moral;
  if (sinMoral) syncMood(s);
  if (!pending) {
    saltarRuedaSiNoToca(s, asegurarEstadoPaddock(s));
    aplicarSetupTecnicoPaddock(s, st); // (lo que se acordó en el debrief de la carrera anterior)
  }
  return sinMoral;
}

/**
 * El paddock que se verá al entrar en el fin de semana, calculado en una copia: la partida no se toca. null si antes
 * hay rueda de prensa. `crea` prepara la copia si todavía no hay fin de semana.
 */
export function paddockPrevisto(s0: SeasonState, crea: (s: SeasonState) => void = crearFinDeSemana): DatosPaddock | null {
  const s = structuredClone(s0);
  return conTemporada(s, () => {
    crea(s);
    if (!s.weekend || s.weekend.preseason) return null;
    alLlegarAlFinDeSemana(s, false);
    if (tocaRuedaPrensa(s)) return null;
    if (!s.gp) settlePkg(s, new WeekendInfo(s.weekend, getTrack(s.weekend.circuitId), TEAMS, s.playerTeam));
    return datosPaddock(s);
  });
}

export function weekendScreen(nav: Nav, s: SeasonState, pending: SessionSnapshot | null = null, forzar2d = false) {
  const st = s.weekend!;
  if (alLlegarAlFinDeSemana(s, !!pending)) saveSeason(s);
  // el jueves, antes de nada, la rueda de prensa con dos jefes rivales (PLAN-PADDOCK-GP.md, fase 4): parada obligatoria
  if (!pending) {
    if (tocaRuedaPrensa(s)) {
      const modo = forzar2d || (loadPrefs().paddock ?? "3d") !== "3d" || !soportaWebGL2Rapido() ? "2d" as const : undefined;
      void import("./ruedaPrensa").then((m) => m.abrirRuedaPrensa(s, () => weekendScreen(nav, s, pending, forzar2d), { modo, alTerminar: (boton) => { if (!forzar2d) prepararEntradaPaddock(boton, () => paddockPrevisto(s)); } }));
      return;
    }
  }
  const def = CIRCUITS[st.circuitId];
  const track = getTrack(st.circuitId);
  // tras los libres: lo medido del paquete aerodinámico nuevo (y la parrilla con o sin él)
  if (!s.gp && settlePkg(s, new WeekendInfo(st, track, TEAMS, s.playerTeam))) saveSeason(s);
  const wk = new WeekendInfo(st, track, TEAMS, s.playerTeam);
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const next = wk.nextKind();
  const outlook = wk.outlook(team.meteo);
  const sessions = wk.sessions();
  const heroClock = next ? wk.when(next).clock : 14 * 60;
  const heroGloom = Math.min(1, (outlook.find((o) => o.kind === next)?.rain ?? 0) * 1.2);
  const nextOl = next ? outlook.find((o) => o.kind === next) : undefined;
  // El circuito se prepara cuando el paddock ya se ve: a la vez, se quitan el procesador y los descodificadores.
  const preparar = () => {
    if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) {
      const bajar = () => {
        if (s.weekend !== st) return;
        precargarPiezas("kit");
        void import("./map3d").then((m) => m.loadTrackEnv(st.circuitId)).catch(() => {});
      };
      if (window.requestIdleCallback) window.requestIdleCallback(bajar, { timeout: 2000 });
      else setTimeout(bajar, 900);
    }
    if (next && !pending && s.weekend === st && wk.nextKind() === next) prepararSesion3d(wk, next, loadPrefs());
  };

  // J1: si alguien sigue queriendo hablar contigo al lanzar la sesión, se pregunta y, si sigues, se pierde.
  const avisarCharlasPendientes = (charlas: () => Encuentro[], alPerder?: () => void) => fijarGuardaSesion((lanzar) => {
    const seguir = () => { fijarGuardaSesion(null); lanzar(); };
    const quedan = charlas().filter((e) => !e.obligatorio && e.resuelto === undefined);
    if (!quedan.length) { seguir(); return; }
    const nombres = quedan.map((e) => e.quien).join(", ");
    const texto = quedan.length === 1
      ? `${nombres} quiere hablar contigo. Si lanzas la sesión ahora, esa charla se pierde. ¿Lanzar igualmente?`
      : `${nombres} quieren hablar contigo. Si lanzas la sesión ahora, esas charlas se pierden. ¿Lanzar igualmente?`;
    void confirmSheet(texto, "Lanzar sesión").then((ok) => {
      if (!ok) return;
      for (const e of quedan) aplicarEncuentro(s, e, -1, st.seed);
      alPerder?.();
      syncMood(s);
      saveSeason(s);
      seguir();
    });
  });
  /** Quién quiere hablar contigo ahora, en las salas 2D (con una sesión a medias, nadie). */
  const charlas2d = () => (pending ? [] : charlasDelMomento(s, momentoDe(st, s.paddock), st.seed, TEAMS, st, { def })
    .filter((e) => !e.obligatorio && e.resuelto === undefined && !(s.gp && e.tipo === "jefe_rival")));

  const abrirPaddock3d = () => {
    empiezaCarga();
    cederAlPaddock();
    let qhostRef: HTMLElement | null = null;
    const refrescarBarra = () => {
      if (!qhostRef || !qhostRef.isConnected) return;
      qhostRef.innerHTML = barraRapidaHtml(s, "finde", pending);
      wireBarraRapida(qhostRef, nav, s, "finde", pending, refrescarBarra);
    };
    const pdk = asegurarEstadoPaddock(s);
    const momento = momentoDe(st, pdk);
    const datos = datosPaddock(s);
    const encuentros = datos.encuentros ?? [];
    const previo = tomarPaddockPrevio(datos);
    const dialogosUsados = new Set<string>(pdk.dialogosUsados);
    avisarCharlasPendientes(() => encuentros, () => { pdk.dialogosUsados = [...dialogosUsados]; });
    void cargarPaddock3d()
      .then((m) => {
        try { sessionStorage.removeItem("pdk_chunk_reload"); } catch { /* noop */ }
        return m.abrirPruebaPaddock({
        onPaddockListo: preparar,
        ...datos,
        previo,
        titulo: datos.circuitoNombre,
        dialogosUsados,
        onCambioVista: (vista) => {
          const pr = loadPrefs();
          pr.camaraPaddock = vista;
          savePrefs(pr);
        },
        avisoInicial: necesitaReunion(s) ? "Antes de la carrera: el equipo te espera en el hospitality para la reunión de estrategia" : undefined,
        // la reunión de estrategia empieza al entrar en el hospitality (o al pulsar «Carrera»)
        alEntrarInterior: (id) => (id === "hospitality_baja" && necesitaReunion(s)
          ? () => { fijarGuardaSesion(null); void import("./reunion").then((m) => m.abrirReunion(s, () => nav.session("RACE"), () => weekendScreen(nav, s, pending))); }
          : null),
        onResolverEncuentro: (enc, opcionIdx) => {
          const res = aplicarEncuentro(s, enc, opcionIdx, st.seed);
          aplicarSetupTecnicoPaddock(s, s.weekend);
          if (res.efectoAplicado.ajusteTecnico || (res.denuncia && res.denuncia.resultado !== "desestimada")) {
            useSeason(s);
          }
          pdk.dialogosUsados = [...dialogosUsados];
          syncMood(s);
          saveSeason(s);
          refrescarBarra();
          return res;
        },
        onCharla: (tipo, indicePiloto) => {
          const res = tipo === "ingeniero"
            ? charlarConIngeniero(s, team, s.weekend, momento)
            : tipo === "mecanicos"
              ? animarMecanicos(s, team)
              : charlarConPiloto(s, team, indicePiloto);
          syncMood(s);
          saveSeason(s);
          refrescarBarra();
          return res.mensaje;
        },
        onEspiarCorrillo: (equipoId) => {
          const rival = TEAMS.find((t) => t.id === equipoId);
          if (!rival) return "No reconoces a nadie en ese corrillo.";
          const res = escucharCorrillo(s, team, rival, st.seed, momento);
          saveSeason(s);
          return res.mensaje;
        },
        datosReunion: () => {
          const pdkAhora = asegurarEstadoPaddock(s);
          const rumores = new Map(pdkAhora.rumores.map((r) => [r.piloto, r]));
          return {
            usada: (pdkAhora.acciones ?? []).includes("reunion"),
            candidatos: TEAMS.filter((t) => t.id !== s.playerTeam).flatMap((t) =>
              t.pilotos.map((p) => {
                const r = rumores.get(p.nombre);
                return { nombre: p.nombre, equipoId: t.id, equipoNombre: t.nombre, ritmo: p.ritmo, interes: r?.interes, tanteado: r?.estado === "tanteado" };
              })),
          };
        },
        onCitar: (nombre, equipoId) => {
          const rival = TEAMS.find((t) => t.id === equipoId);
          if (!rival) return "No encuentras a nadie con ese nombre.";
          if (s.gp) return "Los tanteos de mercado solo están disponibles en el modo temporada.";
          const res = citarParaTantear(s, team, rival, nombre, st.seed, momento);
          syncMood(s);
          saveSeason(s);
          refrescarBarra();
          return res.mensaje;
        },
        onFotografiarCoche: (equipoId) => {
          const rival = TEAMS.find((t) => t.id === equipoId);
          if (!rival) return "No hay coche que fotografiar.";
          const res = fotografiarCocheRival(s, team, rival, st.seed, momento);
          saveSeason(s);
          refrescarBarra();
          return res.mensaje;
        },
        onAsomarseGaraje: (equipoId) => {
          const rival = TEAMS.find((t) => t.id === equipoId);
          if (!rival) return "No se puede ver el interior de este garaje.";
          const res = asomarseGarajeRival(s, rival, team, st.seed);
          saveSeason(s);
          return res.mensaje;
        },
        onVolver: () => {
          fijarGuardaSesion(null);
          weekendScreen(nav, s, pending, true);
        },
        barraHtml: () => barraRapidaHtml(s, "finde", pending),
        wireBarra: (qhost) => {
          qhostRef = qhost;
          wireBarraRapida(qhost, nav, s, "finde", pending, refrescarBarra);
        },
        obtenerAvisos: () => {
          const res = resumenSalas(s, "finde", pending);
          const out: Partial<Record<SalaId, { icono: string; titulo: string; aviso?: string; urgente?: boolean }>> = {};
          for (const id of Object.keys(res) as SalaId[]) {
            out[id] = { icono: res[id].icono, titulo: res[id].corto, aviso: res[id].aviso, urgente: res[id].urgente };
          }
          return out;
        },
        onAbrirSala: (sala, seccion, onClose) => {
          abrirSala(sala, nav, s, {
            pending,
            seccion,
            onChange: () => { refrescarBarra(); },
            onClose: () => { refrescarBarra(); onClose?.(); },
          });
        },
      });
      })
      .catch(() => {
        previo?.soltar();
        try {
          if (sessionStorage.getItem("pdk_chunk_reload") !== "1") {
            sessionStorage.setItem("pdk_chunk_reload", "1");
            location.reload();
            return;
          }
          sessionStorage.removeItem("pdk_chunk_reload");
        } catch { /* sin sessionStorage */ }
        weekendScreen(nav, s, pending, true);
      });
  };

  // Respetar el ajuste «Paddock 3D o salas 2D» al entrar al fin de semana
  if (!forzar2d && (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2()) {
    abrirPaddock3d();
    return;
  }

  app().innerHTML = `
  <div class="has-qbar">
    <div class="panel"><div class="hd"><span class="t">${s.gp && !s.copa ? "Gran premio" : `Ronda ${st.round}`} · ${flagHtml(def.bandera)} ${esc(def.pais)}</span><button id="wk-aj" title="Ajustes">⚙️</button><button id="wk-pdk3d" title="Abrir el paddock 3D" style="margin-left:4px">Paddock 3D</button><button id="back" style="margin-left:4px">${s.copa ? "Campeonato" : s.gp ? "Inicio" : "Temporada"}</button></div><div class="bd gphero${lightAt(heroClock) === "noche" ? " night" : ""}" style="background:${skyGradient(heroClock, heroGloom)}">
      <canvas id="mini"></canvas>
      <div class="gpt"><h1>${esc(def.gp)}</h1>
      <div>${esc(def.nombre)} · ${(track.length / 1000).toFixed(3)} km · ${def.vueltas} vueltas${st.sprint ? ` · <span class="yellow">sprint (${sprintLapsOf(def, track.length)} v)</span>` : ""} · ${fmtDate(circuitOf(s, st.circuitId).fecha)}</div></div>
      ${next ? `<div class="gpnext">${forecastIcon(nextOl?.rain ?? 0, heroClock)}<span><b>${wk.dayName(wk.when(next).day)} ${String(Math.floor(heroClock / 60)).padStart(2, "0")}:${String(heroClock % 60).padStart(2, "0")}</b> · ${SESSION_NAMES[next]}</span></div>` : ""}
      <div class="tline">${sessions.map((k, i) => {
        const res = st.results[k];
        const best = res ? res.map((r, j) => ({ r, j })).filter(({ r }) => DRIVERS[r.id].team.id === s.playerTeam).map(({ j }) => j + 1).sort((a, b) => a - b)[0] : undefined;
        const SHORT: Record<SessionKind, string> = { TEST: "T", FP1: "L1", FP2: "L2", FP3: "L3", SQ: "QS", SPRINT: "S", Q: "Q", RACE: "C" };
        return `<div class="tn${res ? " done" : i === st.next ? " now" : ""}"><i></i><b>${SHORT[k]}</b><span>${wk.dayName(wk.when(k).day).slice(0, 3)}</span>${best ? `<em>P${best}</em>` : ""}</div>`;
      }).join("")}</div>
    </div></div>
    ${next ? `<div class="panel"><div class="hd"><span class="t">${SESSION_NAMES[next]}</span>${nextOl ? `<span class="small dim">${forecastIcon(nextOl.rain, heroClock)}lluvia ${Math.round(nextOl.rain * 100)} % · ${nextOl.air[0].toFixed(0)}–${nextOl.air[1].toFixed(0)} °C</span>` : ""}</div><div class="bd wk-nextbar">
      <div class="wk-btns">
        ${pending
          ? `<button class="red" id="resume">Reanudar ${SESSION_NAMES[pending.kind]}</button>`
          : `<button id="sim" title="El equipo lleva a tus pilotos y se calcula la sesión entera">Simular</button><button class="red" id="play">Empezar ${SESSION_NAMES[next]}</button>`}
      </div>
    </div></div>` : ""}
    <div id="wk-tips-host"></div>
    <div id="wk-pdk2d-host"></div>
    <div id="salas-host"></div>
  </div>
  <div id="qbar-host"></div>`;

  drawMini($<HTMLCanvasElement>("#mini"), track, true, lightAt(heroClock) === "noche");

  const refreshHub = () => {
    const tipsHost = document.getElementById("wk-tips-host");
    const host = document.getElementById("salas-host");
    const qhost = document.getElementById("qbar-host");
    if (!host || !qhost) return;
    if (tipsHost) {
      const wkNow = new WeekendInfo(st, track, TEAMS, s.playerTeam);
      const tips = nextSteps(wkNow, team, wkNow.entrants().filter((e) => e.player), wkNow.outlook(team.meteo));
      tipsHost.innerHTML = tips.length ? `<div class="panel"><div class="hd"><span class="t">¿Y ahora qué?</span></div><div class="bd small">${tips.map((t) => `<div class="tip">${t}</div>`).join("")}</div></div>` : "";
    }
    const p2dHost = document.getElementById("wk-pdk2d-host");
    if (p2dHost) {
      const mom = momentoDe(st, s.paddock);
      const encs = charlas2d();
      p2dHost.innerHTML = `<div class="panel"><div class="hd"><span class="t">🏁 Paddock (2D)</span><span class="small dim">${encs.length ? `${encs.length} charla${encs.length > 1 ? "s" : ""}` : "al día"}</span></div><div class="bd">
        ${encs.map((e, i) => `<button type="button" class="p2d-charla" data-charla="${i}" style="width:100%;margin-bottom:8px;text-align:left">${e.icono} <b>${esc(e.quien)}</b> quiere hablar contigo</button>`).join("")}
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <button type="button" class="small" data-p2d="ing">📐 Ingeniero</button>
          <button type="button" class="small" data-p2d="mec">🔧 Mecánicos</button>
          <button type="button" class="small" data-p2d="p0">🧢 ${esc(team.pilotos[0]?.abrev ?? "P1")}</button>
          ${team.pilotos[1] ? `<button type="button" class="small" data-p2d="p1">🧢 ${esc(team.pilotos[1].abrev)}</button>` : ""}
          ${!s.gp ? `<button type="button" class="small" data-p2d="tan">🤝 Tantear rival</button>` : ""}
        </div>
        <div class="small">${s.gp ? "" : promesasHtml(s)}</div>
        <div id="p2d-msg" class="small dim" style="margin-top:6px"></div>
      </div></div>`;
      p2dHost.querySelectorAll<HTMLButtonElement>("[data-charla]").forEach((b) => (b.onclick = () => {
        const enc = encs[Number(b.dataset.charla)];
        void import("./charla2d").then((m) => m.abrirCharla2d(enc, asegurarEstadoPaddock(s).dialogosUsados, (opcion, usados) => {
          const res = aplicarEncuentro(s, enc, opcion, st.seed);
          asegurarEstadoPaddock(s).dialogosUsados = usados;
          aplicarSetupTecnicoPaddock(s, st);
          if (res.efectoAplicado.ajusteTecnico || (res.denuncia && res.denuncia.resultado !== "desestimada")) useSeason(s);
          syncMood(s);
          saveSeason(s);
          refreshHub();
          return res;
        }));
      }));
      const say2d = (m: string) => { const el = document.getElementById("p2d-msg"); if (el) el.textContent = m; };
      p2dHost.querySelectorAll<HTMLButtonElement>("[data-p2d]").forEach((b) => (b.onclick = () => {
        const k = b.dataset.p2d!;
        if (k === "ing") { const r = charlarConIngeniero(s, team, s.weekend, mom); saveSeason(s); say2d(r.mensaje); }
        else if (k === "mec") { const r = animarMecanicos(s, team); syncMood(s); saveSeason(s); say2d(r.mensaje); }
        else if (k === "p0" || k === "p1") { const r = charlarConPiloto(s, team, k === "p1" ? 1 : 0); syncMood(s); saveSeason(s); say2d(r.mensaje); }
        else if (k === "tan" && !s.gp) {
          const rv = TEAMS.find((t) => t.id !== team.id);
          const pil = rv?.pilotos[0];
          if (rv && pil) { const r = citarParaTantear(s, team, rv, pil.nombre, st.seed, mom); saveSeason(s); say2d(r.mensaje); }
        }
      }));
    }
    host.innerHTML = tarjetasSalasHtml(s, "finde", pending);
    wireTarjetasSalas(host, nav, s, pending, refreshHub);
    qhost.innerHTML = barraRapidaHtml(s, "finde", pending);
    wireBarraRapida(qhost, nav, s, "finde", pending, refreshHub);
  };
  refreshHub();

  avisarCharlasPendientes(charlas2d);
  const volver = () => { fijarGuardaSesion(null); if (s.gp && !s.copa) nav.home(); else nav.season(); };
  setBack(volver);
  preparar();
  $("#back").onclick = volver;
  $("#wk-pdk3d").onclick = abrirPaddock3d;
  const wkAj = document.getElementById("wk-aj");
  if (wkAj) wkAj.onclick = () => abrirAjustes(() => {
    if ((loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2()) abrirPaddock3d();
    else { refreshHub(); preparar(); }
  });
  if (next && pending) $("#resume").onclick = () => nav.session(pending.kind, pending);
  else if (next) {
    $("#play").onclick = () => lanzarConGuarda(() => nav.session(next));
    $("#sim").onclick = () => simularConGuarda(next, () => nav.simulate(next));
  }
}

/** El circuito de la portada: se dibuja solo de la salida a la meta (y, de noche, con el halo de los focos). */
export function drawMini(cv: HTMLCanvasElement, track: ReturnType<typeof getTrack>, animate = false, night = false) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext("2d")!;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
  const pad = 12 * dpr;
  const sc = Math.min((cv.width - 2 * pad) / (maxx - minx), (cv.height - 2 * pad) / (maxy - miny));
  const ox = (cv.width - (maxx - minx) * sc) / 2 - minx * sc, oy = (cv.height - (maxy - miny) * sc) / 2 + maxy * sc;
  const pts: [number, number][] = [];
  for (let i = 0; i < track.xs.length; i += 2) pts.push([ox + track.xs[i] * sc, oy - track.ys[i] * sc]);
  pts.push(pts[0]);
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  const frame = (k: number) => {
    g.clearRect(0, 0, cv.width, cv.height);
    g.lineJoin = "round"; g.lineCap = "round";
    g.setLineDash([total * k, total]);
    g.save();
    g.strokeStyle = night ? "rgba(255,236,190,.35)" : "rgba(255,255,255,.22)"; g.lineWidth = 12 * dpr;
    g.shadowColor = night ? "rgba(255,225,160,.8)" : "rgba(0,0,0,.35)"; g.shadowBlur = 14 * dpr;
    path(); g.stroke();
    g.restore();
    g.setLineDash([total * k, total]);
    g.strokeStyle = "#f2f3f5"; g.lineWidth = 4.5 * dpr; path(); g.stroke();
    g.setLineDash([]);
    g.fillStyle = "#e10600"; g.beginPath(); g.arc(pts[0][0], pts[0][1], 6 * dpr, 0, 7); g.fill();
    if (k < 1) { const p = pointAt(total * k); g.fillStyle = "#ffd84a"; g.beginPath(); g.arc(p[0], p[1], 5 * dpr, 0, 7); g.fill(); }
  };
  const pointAt = (d: number): [number, number] => {
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d <= l) { const t = d / (l || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; }
      d -= l;
    }
    return pts[0];
  };
  if (!animate || reducedMotion()) return frame(1);
  const t0 = performance.now(), dur = 1500;
  const tick = (now: number) => {
    if (!cv.isConnected) return;
    const k = Math.min(1, (now - t0) / dur);
    frame(1 - Math.pow(1 - k, 2.2));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function resultsScreen(kind: SessionKind, rows: ResultRow[], s: SeasonState, gp: string, extra: string, onContinue: () => void, top = "") {
  const table = s.weekend?.scoring?.[kind] ?? (kind === "RACE" ? s.rounds[s.rounds.length - 1]?.raceTable : undefined);
  app().innerHTML = `<div style="padding-bottom:8px">
    ${top}
    ${mineHeadline(kind, rows, s.playerTeam, table)}
    <div class="panel"><div class="hd"><span class="t">🏁 ${SESSION_NAMES[kind]} · ${esc(gp)}</span></div><div class="bd" style="padding:0">${resultsTable(kind, rows, s.playerTeam, table)}</div></div>
    ${extra}
    <div class="sticky-cta"><button class="red big-cta" id="cont">Continuar</button></div></div>`;
  setBack(onContinue);
  if (kind !== "RACE" && kind !== "TEST") prepararEntradaPaddock($("#cont"), kind === "SPRINT" ? undefined : () => paddockPrevisto(s)); // (tras la sprint ya está el podio en 3D)
  $("#cont").onclick = onContinue;
}
