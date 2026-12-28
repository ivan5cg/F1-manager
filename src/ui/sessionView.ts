import { precargarPiezas } from "./precarga3d";
import { $, esc, fmtLap, fmtStep, fmtStepRange, fmtClock, tyreHtml, setLabel, sheet, dirName, lifeLeft, wearColor, groupSets, keepAwake, setBack, closeTopSheet, closeAllSheets, anySheetOpen, haptic, HAPTIC, confirmSheet } from "./common";
import { setLastPhotos, type Photo } from "./photos";
import { CIRCUITS } from "./data";
import { puLife, puPowerLife } from "../sim/powerunit";
import "./carrera.css";
import { knowledgeTable, longRunsPanel, weekendLongRuns, setPills } from "./salas/garaje";
import { runToEnd } from "./simulate";
import { Weekend } from "../sim/weekend";
import { setupEstimate, setupHalfRange } from "../sim/setup";
import { Session, Car, RaceEvent, SESSION_NAMES, SessionKind, isRaceKind, isQualiKind, isPracticeKind, PUSH_NAMES, ENGINE_NAMES, ERS_NAMES, SOC_MAX, fmtMinSec, GRAIN_WORDS, PIT_MODE_NAMES, RISK_NAMES, PIT_DT, PIT_SG } from "../sim/session";
import { COMPOUNDS, Compound, DRY, ALL, setWear, baseWear, TyreSet, WET, trackGrip, compoundTag } from "../sim/tyres";
import { rainAt, forecast, RadarFrame, windNow, frameBetween, radarFrame } from "../sim/weather";
import { renderField, colorize, terrain, terrainRGB, paintBands, RADAR_STEPS, fmtHour } from "./radar";
import { RadarFrames } from "./radarAnim";
import { helmetSvg, reducedMotion, lightAt, skyIcon, driverFlag, luminance } from "./visual";

import { makeRun, planOptions, teamTakesOver, NOSE_TIME, ruleSatisfied, PREGUNTAS } from "../sim/strategy";
import { Rng } from "../sim/rng";
import { snapshotSession, SessionSnapshot } from "../sim/snapshot";
import { stopOptions, undercut, undercutFase, gapHistory, pitLoss, StopOption } from "../sim/pitwall";
import { filasTorre, filasQueCaben, tramosBandera, puestoReferencia, rivalesDirectos } from "./pantallaCarrera";
import { gearFor } from "./audio";
import { createLobato } from "./lobato";
import { createExperta, EXPERTA } from "./experta";
import { createVoces, voiceOf, Orden } from "./voces";
import { esIncidenteVisual } from "./map3d/danos";
import { moralLabel } from "../sim/morale";
declare const __BUILD__: string;
import { usaReconstruidos } from "./map3d/reconstruidos";
import { Registro, dispositivo, guardaJson } from "./map3d/diagnostico";
import { createAudio, type CarHeard, type PitStopHeard, type OnboardAudioFx } from "./audio";
import { saveSession, loadPrefs, savePrefs, setParked, PausePrefs, SPEEDS } from "./store";

type TowerMode = "int" | "gap" | "last" | "tyre";

/**
 * Pantalla de una sesión. `onFinish` se llama al terminar; `onExit`, si el jugador sale a medias
 * (la sesión queda guardada y se retoma después).
 */
/**
 * Modo escenario: la sesión llega ya preparada (a mitad de carrera), no se guarda nunca encima de la partida activa
 * y empieza con un aviso propio en vez de la previa de carrera.
 */
export interface SessionViewOpts { session: Session; intro: string; exitLabel: string; exitHint: string }

export function sessionView(wk: Weekend, kind: SessionKind, onFinish: (s: Session) => void, snap?: SessionSnapshot, onExit?: () => void, scn?: SessionViewOpts) {
  const app = document.getElementById("app")!;
  const def = CIRCUITS[wk.st.circuitId];
  const track = wk.track;
  const sess = scn ? scn.session : snap ? wk.restore(snap) : wk.build(kind);
  // Sesiones no de carrera nuevas: 90 s de semáforo rojo en el pit-lane para poder hacer cola si viene lluvia o quieres salir el primero
  if (!scn && !snap && !isRaceKind(kind) && sess.preOpen === 0 && sess.t === 0) sess.preOpen = 90;
  // en desarrollo, la sesión a mano desde la consola (para revisar avisos como el del plan B)
  if (import.meta.env?.DEV) (window as unknown as { __sesion?: typeof sess }).__sesion = sess;
  const race = isRaceKind(kind);
  const quali = isQualiKind(kind);
  const prefs = loadPrefs();
  sess.autoFight = prefs.pelea !== false;
  let speed = race ? prefs.velCarrera : prefs.velSesion;
  let paused = true;
  let mode: TowerMode = "int";
  let wide = false; // torre a pantalla completa con sectores
  let leftover = 0;
  let raf = 0;
  let lastUi = 0;
  let lastSheet = 0;
  let lastDraw = 0;
  let lastFly = 0;
  let sheetOpen = false;
  let skipping = false;
  let ended = false;
  /** «⏩ Hasta lo siguiente»: corre a toda velocidad y se para en cuanto pasa algo tuyo. */
  let ff = false;
  const FF_SPEED = 240;
  let toastTimer = 0;
  let lastSave = performance.now();
  let idleSave: { id: number; isRic: boolean } | null = null;
  let started = !!snap; // la carrera no cuenta hasta la salida
  /** En carrera, el neumático de salida de los rivales no se sabe hasta que se apagan los semáforos. */
  const tyreSeen = (c: Car) => !race || started || c.player;
  const cancelIdleSave = () => {
    if (!idleSave) return;
    const w = window as unknown as { cancelIdleCallback?: (id: number) => void };
    if (idleSave.isRic && w.cancelIdleCallback) w.cancelIdleCallback(idleSave.id);
    else clearTimeout(idleSave.id);
    idleSave = null;
  };
  /** Guarda la sesión a medias para poder retomarla si se cierra la app (un escenario no se guarda). */
  const persist = () => {
    cancelIdleSave();
    if (scn || ended || skipping || !started || sess.finished) return;
    lastSave = performance.now();
    saveSession(snapshotSession(sess, wk.st));
  };
  const schedulePersist = () => {
    if (idleSave || scn || ended || skipping || !started || sess.finished) return;
    lastSave = performance.now();
    const run = () => {
      idleSave = null;
      if (scn || ended || skipping || !started || sess.finished) return;
      saveSession(snapshotSession(sess, wk.st));
    };
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) idleSave = { id: w.requestIdleCallback(run, { timeout: 3000 }), isRic: true };
    else idleSave = { id: window.setTimeout(run, 0), isRic: false };
  };
  if (!scn) setParked(false); // está dentro de la sesión: si se cierra la app, al volver se retoma sola
  let ctxLost3d = false, ctxLostTimer = 0;
  // Medidas del 3D para el diagnóstico: solo se toman con el medidor de rendimiento encendido
  const registro3d = new Registro();
  let abre3d = 0, listo3d = 0, gesto3d = 0, espera3d = false, perdidas3d = 0;
  const onHide = () => {
    if (document.visibilityState === "hidden") { persist(); hush(); clearTimeout(ctxLostTimer); }
    else if (ctxLost3d) scheduleCtxFallback();
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", persist);
  const mine = () => sess.cars.filter((c) => c.player).sort((a, b) => a.id - b.id);
  const clean = (t: string) => t.replace(/^[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D\s]+/u, "");
  const TAB: Record<RaceEvent["kind"], string> = { radio: "Radio del equipo", control: "Dirección de carrera", pit: "Boxes", info: "Carrera", weather: "Meteo", incident: "Incidente" };
  /** Sonido (audio.ts): el AudioContext se crea con el primer toque en la velocidad, el 3D o la salida. */
  const audio = createAudio(prefs.sonido);
  const unlockAudio = () => audio.unlock();
  const buzz = (p: number | readonly number[]) => { if (prefs.haptica !== false && !skipping && !ended) haptic(p); };
  let unreadRadio = 0, radioOpen = false;
  /** Antonio Lobato comenta la sesión (solo interfaz: no cambia nada de la simulación). */
  const lob = createLobato(sess, def.gp ?? def.nombre, scn ? undefined : wk.st.memo);
  const LOB_TAB = "Antonio Lobato";
  const exp = createExperta(sess), EXP_TAB = EXPERTA;
  /** La radio de los pilotos, cada uno con su carácter, y las radios míticas (solo interfaz). */
  const voces = createVoces(sess);
  /** La respuesta del piloto a una orden del muro: sale en la radio como cualquier otro mensaje suyo. */
  const ordenRadio = (c: Car, o: Orden) => {
    const l = voces.responde(c, o);
    if (l) sess.log({ kind: "radio", carId: l.carId, text: l.text, important: l.important, voz: true });
  };
  /** Ritmo y motor: espera a que se dejen de tocar los botones y contesta al cambio que queda (apretar o ahorrar). */
  const ritmoAntes = new Map<number, { push: number; engine: number; timer: number }>();
  const ritmoOrden = (c: Car, change: () => void) => {
    const p = ritmoAntes.get(c.id) ?? { push: c.push, engine: c.engine, timer: 0 };
    clearTimeout(p.timer);
    change();
    if (!race) return;
    p.timer = window.setTimeout(() => {
      ritmoAntes.delete(c.id);
      const d = c.push - p.push + (c.engine - p.engine);
      if (d) ordenRadio(c, d > 0 ? "apretar" : "ahorrar");
    }, 1000);
    ritmoAntes.set(c.id, p);
  };
  /** Pestaña de un mensaje: las frases de los pilotos, con su abreviatura; las míticas, con estrella. */
  const tabOf = (e: RaceEvent) => (e.voz && e.carId !== undefined ? `${e.mitica ? "Radio mítica" : "Radio"} · ${sess.carById(e.carId).d.abrev}` : TAB[e.kind]);
  /** El original de una radio mítica, debajo. */
  const withOrig = (e: RaceEvent) => e.text + (e.mitica ? `<br><span class="dim small">${esc(e.mitica)}</span>` : "");
  const rmHtml = (tab: string, text: string, cls = "") => `<div class="rm ${cls}"><span class="tab">${tab}</span><div class="bar">${clean(text)}</div></div>`;

  app.innerHTML = `
  <div id="sess" class="pista">
    <div class="ctrl"><button id="menu" class="menu" title="Menú: simular hasta el final, datos, ajustes, salir" aria-label="Menú">☰</button><span class="gp" title="${esc(SESSION_NAMES[kind])} · ${esc(def.nombre)}"><b id="gpk" hidden></b><span class="gpn"><b id="gpnom">${esc(def.gp.replace(/^Gran Premio (de los |de la |del |de )?/, ""))}${kind === "RACE" ? "" : ` · ${esc(SESSION_NAMES[kind])}`}</b><small id="gpv"></small><i class="vlin" id="vlin" aria-hidden="true"></i></span></span><div class="speed" id="speed"></div></div>
    <div class="main"><div class="bigban" id="bigban" aria-live="polite"></div>
      <div class="leftcol"><div class="tower" id="tower"></div></div>
      <div class="side">
        <div class="mapbox"><canvas id="map" title="Toca un coche para seguirlo.${sess.aidShort ? ` Línea discontinua: zona de ${sess.aidShort === "DRS" ? "DRS" : "modo adelantamiento"} ·` : ""} naranja: frenada donde se adelanta${race ? " · círculo discontinuo: dónde estaría tu piloto si parase ahora" : ""}"></canvas><canvas id="map3d" hidden aria-label="Mapa 3D"></canvas><div class="carga3d" id="carga3d" role="status" hidden>Preparando el 3D<i></i></div><div class="lbl3d" id="lbl3d" hidden></div><div class="drvchips" id="drvchips"></div><div class="selchip" id="selchip"></div><div class="hudflag" id="hudflag" hidden></div><button class="perf3" id="perf3" hidden title="Rendimiento del mapa 3D. Toca para cambiar la calidad (automática, 0, 1, 2, 3)"></button>${race ? `<div class="flyov" id="flyov"></div>` : ""}<div class="hudbl"><div class="tvg" id="tvg" hidden></div><div class="tvmsg" id="tvmsg" hidden></div>${race ? "" : `<div class="flyov lanz" id="flyov"></div>`}</div><div class="hudial" id="hudial" hidden></div><div class="bighud" id="bighud" hidden><div class="minitower" id="minitower"></div><div class="bigbar" id="bigbar"></div></div><div class="obmini" id="obmini" hidden aria-hidden="true"></div><button class="camb" id="camb" title="Cámara: en 2D sigue al coche; en 3D abre el menú de cámaras" aria-label="Cámara" aria-expanded="false"><svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true"><rect x="1" y="3" width="13" height="10" rx="2" fill="currentColor"/><path d="M14.5 7 19 4.5v7L14.5 9z" fill="currentColor"/></svg><span id="camn"></span></button><div class="campop" id="campop" hidden role="menu" aria-label="Cámaras 3D"></div><div class="repwrap" id="repwrap" hidden><button type="button" class="repb" id="repb" title="Ver repetición a cámara lenta del último incidente" aria-label="Ver repetición"><span class="repb-dot" aria-hidden="true"></span><span class="repb-ico" aria-hidden="true">↺</span><span class="repb-txt">Repetición</span><span class="repb-tag" id="reptag"></span></button><button type="button" class="replistb" id="replistb" hidden title="Elegir entre los incidentes recientes" aria-label="Lista de repeticiones" aria-expanded="false"><span id="repcnt"></span>▾</button></div><div class="reppop" id="reppop" hidden role="menu" aria-label="Repeticiones recientes"></div><button class="m3b" id="m3b" title="Cambia entre el mapa 2D y el 3D" aria-label="Mapa en 3D" aria-pressed="false">3D</button><button class="bigb" id="bigb" title="Amplía el mapa sobre la clasificación" aria-label="Ampliar el mapa" aria-pressed="false"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></div>
        <canvas id="gapline" class="gapline" title="${race ? "Toda la parrilla en una vuelta: el líder a la izquierda; los tuyos, en blanco. El círculo es dónde saldría tu piloto si parase ahora. Toca un coche para seguirlo." : "Coches en pista alrededor de tu piloto (en el centro), o de la salida de boxes si los tuyos están en el garaje: los de delante a la derecha. Vivos, los que van lanzados; apagados, los lentos. Toca un coche para seguirlo."}"></canvas>
        <div class="wxbox" id="wx"></div>
      </div>
    </div>
    <div class="drivers" id="drivers"></div>
    <nav class="cnav"><button class="on" id="navses" aria-current="page">${race ? "Carrera" : isPracticeKind(kind) ? (kind === "TEST" ? "Test" : "Libres") : ""}</button>${race ? `<button data-s="muro">Muro<i class="sbadge pit" id="bdg-muro" hidden></i></button>` : `<button data-s="datos">Datos</button>`}<button data-s="tiempo">Radar<i class="sbadge wx" id="bdg-wx" hidden></i></button><button data-s="radio">Radio<i class="sbadge rad" id="bdg-rad" hidden></i></button></nav>
  </div>`;
  // el nombre del gran premio y la sesión entran siempre enteros: si no caben, baja la letra (otra vez al cargar la fuente)
  const cabeNombre = () => { const n = document.getElementById("gpnom"); if (n) for (let f = 16; f >= 9; f -= 0.5) { n.style.fontSize = `${f}px`; if (n.scrollWidth <= n.clientWidth) break; } };
  cabeNombre();
  void document.fonts?.ready.then(cabeNombre);

  // ------------------------------------------------------------- controles
  const spEl = $("#speed");
  const mainEl = document.querySelector<HTMLElement>(".main");
  const gpkEl = $("#gpk");
  const gpvEl = $("#gpv");
  const navsesEl = document.getElementById("navses");
  const hudflagEl = $("#hudflag");
  const vlinEl = $("#vlin");
  const tvmsgEl = $("#tvmsg");
  const drvchipsEl = document.getElementById("drvchips");
  const bighudEl = document.getElementById("bighud");
  const minitowerEl = document.getElementById("minitower");
  const bigbarEl = document.getElementById("bigbar");
  spEl.addEventListener("pointerdown", unlockAudio);
  // Controles compactos: pausa/seguir, velocidad con − y +, y «hasta lo siguiente». (⏭ simular hasta
  // el final vive en el menú ☰, donde no se pulsa sin querer.) Iconos en SVG: el emoji ⏸ no sale
  // igual en todos los móviles.
  const ICON = {
    play: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`,
    pause: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>`,
    ff: `<svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true"><path d="M1.5 2.5v11l7-5.5zM9 2.5v11l7-5.5z" fill="currentColor"/><path d="M16.5 2.5h2v11h-2z" fill="currentColor"/></svg>`,
  };
  const botonesVel = SPEEDS.map((v, i) => `<button data-v="${v}" class="sv" title="Velocidad ${v}× (tecla ${i + 1})" aria-label="Velocidad ${v} por">${v}×</button>`).join("");
  spEl.innerHTML = `<button data-v="0" class="pp" title="Pausa / seguir (espacio)" aria-label="Pausa o seguir"></button><button class="svb" data-abre="1" title="Velocidad de la sesión" aria-haspopup="true" aria-expanded="false"></button><div class="svpop" id="svpop" hidden>${botonesVel}</div><button data-ff="1" class="ffb" title="Hasta lo siguiente (F): avanza deprisa y se para en cuanto pasa algo de tus pilotos" aria-label="Avanzar hasta lo siguiente">${ICON.ff}</button>`;
  /** Cambia la velocidad (0 = pausar o reanudar). La elegida se recuerda para la próxima sesión del mismo tipo. */
  function setSpeed(s: number) {
    if (skipping || ended) return;
    ff = false;
    if (s === 0) paused = !paused;
    else {
      speed = s; paused = false;
      if (race) prefs.velCarrera = s; else prefs.velSesion = s;
      savePrefs(prefs);
    }
    started = true;
    hideToast();
    updSpeed();
    if (paused) persist();
  }
  /** − y +: la velocidad anterior o siguiente (y sigue corriendo). */
  function stepSpeed(d: number) {
    const i = Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + d));
    setSpeed(SPEEDS[i]);
  }
  // coches tuyos al empezar a avanzar: si cambia dónde está alguno (sale, vuelve, entra a boxes), se para
  const ffLoc = new Map<number, Car["loc"]>();
  function fastForward() {
    if (skipping || ended || sess.finished) return;
    if (ff) { stopFF(); return; }
    ff = true; paused = false; started = true;
    ffLoc.clear();
    for (const c of mine()) ffLoc.set(c.id, c.loc);
    hideToast();
    updSpeed();
  }
  /** Para el avance rápido (y la sesión), con el motivo si no lo cuenta ya un aviso. */
  function stopFF(why = "") {
    if (!ff) return;
    ff = false;
    paused = true;
    leftover = 0;
    updSpeed();
    if (why && !pend.left && !pend.right) showToast(`⏩ ${why}`, 5000, "Muro");
    persist();
  }
  // dónde está, a grandes rasgos: salir del pit-lane a la pista o del pit-lane al garaje es el mismo movimiento
  const zone = (l: Car["loc"]) => (l === "garage" || l === "lane_in" ? "box" : l === "lane_out" || l === "track" ? "pista" : l);
  const ZONE_TXT: Record<string, string> = { box: "vuelve al garaje", pista: "sale a pista", pit: "entra a boxes", out: "se ha quedado fuera", fin: "ha terminado" };
  /** ¿Ha cambiado dónde está alguno de tus pilotos desde que se empezó a avanzar? */
  function ffLocChange(): string {
    for (const c of mine()) {
      const was = ffLoc.get(c.id);
      if (was === undefined) continue;
      if (zone(was) !== zone(c.loc)) { ffLoc.set(c.id, c.loc); return `${c.d.abrev} ${ZONE_TXT[zone(c.loc)] ?? ""}`.trim(); }
      ffLoc.set(c.id, c.loc);
    }
    return "";
  }
  spEl.onclick = (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b) return;
    buzz(HAPTIC.tap);
    if (b.dataset.abre) { abreVel(!!document.getElementById("svpop")?.hidden); return; }
    abreVel(false);
    if (b.dataset.ff) fastForward();
    else setSpeed(Number(b.dataset.v));
  };
  /** Las seis velocidades van en un desplegable bajo su botón. */
  function abreVel(on: boolean) {
    const pop = document.getElementById("svpop");
    if (!pop || pop.hidden === !on) return;
    pop.hidden = !on;
    spEl.querySelector(".svb")?.setAttribute("aria-expanded", String(on));
  }
  $("#menu").onclick = () => menuSheet();
  document.querySelectorAll<HTMLElement>(".cnav button").forEach((b) => (b.onclick = () => {
    const w = b.dataset.s;
    if (w === "datos") dataSheet();
    if (w === "muro") muroSheet();
    if (w === "tiempo") weatherSheet();
    if (w === "radio") radioSheet();
  }));
  // tocar un aviso pendiente reanuda la sesión (salvo el botón directo de repetición)
  const resume = () => { hideToast(); paused = false; ff = false; started = true; updSpeed(); renderMessages(); };
  tvmsgEl.onclick = (e) => {
    const rb = (e.target as HTMLElement | null)?.closest("[data-replay]") as HTMLElement | null;
    if (rb) { e.stopPropagation(); launchReplay(Number(rb.dataset.replay)); return; }
    e.stopPropagation();
    if (pend.left || pend.right) resume();
  };
  function updSpeed() {
    spEl.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = skipping));
    const pp = spEl.querySelector<HTMLButtonElement>(".pp")!;
    pp.innerHTML = paused ? ICON.play : ICON.pause;
    pp.classList.toggle("go", paused); // en pausa, el botón de seguir destaca
    spEl.querySelectorAll<HTMLButtonElement>(".sv").forEach((b) => b.classList.toggle("on", !ff && Number(b.dataset.v) === speed));
    spEl.querySelector<HTMLButtonElement>(".ffb")!.classList.toggle("on", ff);
    const svb = spEl.querySelector<HTMLButtonElement>(".svb");
    if (svb) { svb.innerHTML = `${speed}×<small aria-hidden="true">▾</small>`; svb.classList.toggle("on", !ff); svb.setAttribute("aria-label", `Velocidad ${speed} por. Cambiar`); }
    // con la sesión corriendo, que el móvil no apague la pantalla
    keepAwake(!paused && !ended && !skipping);
    renderBigHud();
  }
  // ----------------------------------------------------------------- teclado (escritorio)
  // espacio: pausa · 1-6: velocidad · P/M/R/D: pilotos, muro, radar, radio · Esc: cierra la hoja
  const onKey = (e: KeyboardEvent) => {
    if (ended || e.ctrlKey || e.metaKey || e.altKey) return;
    unlockAudio();
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "Escape") {
      if (!document.getElementById("campop")?.hidden) { closeCamPop(); e.preventDefault(); return; }
      const box = document.querySelector<HTMLElement>(".mapbox");
      if (box?.classList.contains("hudclean")) { box.classList.remove("hudclean"); e.preventDefault(); return; }
      if (closeTopSheet()) e.preventDefault(); else if (selId !== null) select(null);
      return;
    }
    if (anySheetOpen()) return;
    const k = e.key.toLowerCase();
    if (k === " ") {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.(); // que el espacio no pulse además el botón con el foco
      if (pend.left || pend.right) resume(); else setSpeed(0);
    }
    else if (k >= "1" && k <= String(SPEEDS.length)) setSpeed(SPEEDS[Number(k) - 1]);
    else if (k === "f") fastForward();
    else if (k === "+" || k === "-") stepSpeed(k === "+" ? 1 : -1);
    else if (k === "p") pilotsSheet();
    else if (k === "m" && race) muroSheet();
    else if (k === "r") weatherSheet();
    else if (k === "d") radioSheet();
    else if (k === "t") { mode = (["int", "gap", "last", "tyre"] as TowerMode[])[((["int", "gap", "last", "tyre"] as TowerMode[]).indexOf(mode) + 1) % 4]; renderTower(); }
  };
  document.addEventListener("keydown", onKey);
  // Avisos. Izquierda: dirección de carrera y meteo. Derecha: lo de tus pilotos.
  // Un aviso «pendiente» ha parado la sesión y se reanuda al tocarlo; uno «temporal» se va solo.
  type Note = { html: string; tab: string; cls: string; until: number; inc?: boolean };
  const pend: { left: Note | null; right: Note | null } = { left: null, right: null };
  const temp: { left: Note | null; right: Note | null } = { left: null, right: null };
  const clsFor = (text: string, kind?: RaceEvent["kind"]) => (/BANDERA ROJA/.test(text) ? "red" : kind === "control" || kind === "weather" || /SEGURIDAD/.test(text) ? "ctl" : "");
  function showToast(html: string, ms = 0, tab = "Muro", hint = false, side: "left" | "right" = "right") {
    const n: Note = { html, tab, cls: clsFor(html), until: ms ? performance.now() + ms : Infinity };
    if (hint && !ms) pend[side] = n; else temp[side] = n;
    renderMessages();
  }
  function hideToast() { pend.left = pend.right = null; temp.left = temp.right = null; }
  const isMineEv = (e: RaceEvent) => {
    if (e.carId !== undefined && sess.carById(e.carId).player) return true;
    if (e.voz && e.mitica) return true; // las radios míticas de los rivales también se ven
    return mine().some((c) => new RegExp(`\\b${c.d.abrev}\\b`).test(e.text));
  };
  const _htmlCache = new WeakMap<Element, string>();
  const setHtml = (el: Element, h: string) => { if (_htmlCache.get(el) !== h) { _htmlCache.set(el, h); el.innerHTML = h; } };
  /**
   * Un solo rótulo de tele, pequeño, abajo a la izquierda del mapa. Manda lo que ha parado la sesión (se toca
   * para seguir), luego los avisos de tus órdenes y, si no hay, lo último que se ha dicho: tus pilotos y dirección de
   * carrera por delante de los comentaristas. Se va solo a los pocos segundos; todo queda en «Radio».
   */
  const lanzadas = new Set<number>(); // coches con su vuelta lanzada en el rótulo de tele (renderFly)
  let dicho: { tab: string; text: string; cls: string; hasta: number; desde: number; peso: number; inc?: boolean } | null = null;
  let vistoEv: RaceEvent | undefined = sess.events[sess.events.length - 1], vistoCom: object | undefined, tvMsgHtml = "";
  const msgTv = (tab: string, text: string, cls: string, sigue = false, repUid?: number) => `<div class="tvm ${cls}${sigue ? " pend" : ""}"><div class="tvm-h"><span class="tvm-t">${tab}</span>${/^Radio/.test(tab) ? `<span class="tvwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>` : ""}${repUid !== undefined ? `<button type="button" class="tvm-rep" data-replay="${repUid}">↺ Repetición</button>` : ""}${sigue ? `<span class="tvm-s">▶ Seguir</span>` : ""}</div><div class="tvm-b">${clean(text)}</div></div>`;
  function renderMessages() {
    const now = performance.now();
    for (const k of ["left", "right"] as const) if (temp[k] && temp[k]!.until < now) temp[k] = null;
    const di = (tab: string, text: string, cls: string, peso: number, inc = false) => {
      // un comentario no tapa lo de tus pilotos hasta que lleva unos segundos a la vista
      if (dicho && peso < dicho.peso && now - dicho.desde < 5000 && now < dicho.hasta) return;
      dicho = { tab, text, cls, desde: now, hasta: now + 7000, peso, inc };
    };
    const cl = prefs.lobato !== false ? lob.list[lob.list.length - 1] : undefined;
    const ce = prefs.experta !== false ? exp.list[exp.list.length - 1] : undefined;
    const com = cl && ce ? (ce.t > cl.t ? ce : cl) : cl ?? ce;
    // con una vuelta lanzada en pantalla, los comentaristas esperan
    if (com && com !== vistoCom) { vistoCom = com; if (!lanzadas.size) di(com === ce ? EXP_TAB : LOB_TAB, com.text, "com", 0); }
    const ult = sess.events[sess.events.length - 1];
    if (ult && ult !== vistoEv) {
      for (let i = sess.events.length - 1; i >= 0 && sess.events[i] !== vistoEv; i--) {
        const e = sess.events[i], dc = e.kind === "control" || e.kind === "weather";
        const esInc = esIncidenteVisual(e, e.carId !== undefined ? sess.carById(e.carId).fx?.k : undefined);
        if (!dc && !isMineEv(e) && !esInc) continue;
        di(tabOf(e), withOrig(e), e.mitica ? "mit" : clsFor(e.text, e.kind), esInc ? 2 : 1, esInc);
        break;
      }
      vistoEv = ult;
    }
    if (dicho && now > dicho.hasta && !paused) dicho = null;
    const p = pend.left ?? pend.right, a = p ?? temp.right ?? temp.left;
    const esIncVis = !!(a ? a.inc : dicho?.inc);
    const repUid = esIncVis && view3d && m3 && !m3.replaying()
      ? (m3.lastIncident() as { uid: number } | null)?.uid
      : undefined;
    const html = a ? msgTv(a.tab, a.html, a.cls, a === p, repUid) : dicho ? msgTv(dicho.tab, dicho.text, dicho.cls, false, repUid) : "";
    if (html === tvMsgHtml) return;
    tvMsgHtml = html;
    tvmsgEl.hidden = !html;
    tvmsgEl.innerHTML = html;
  }

  // ----------------------------------------------------- avisos grandes (como en la tele)
  // Una franja a todo el ancho que entra y sale: banderas, relanzada, pole, vuelta rápida y la
  // parada de tu piloto. De una en una; si se amontonan (a mucha velocidad), solo las últimas.
  type Ban = { cls: string; title: string; sub?: string; ms: number };
  const banQ: Ban[] = [];
  let banBusy = false;
  function banner(b: Ban) {
    if (skipping || ended) return;
    banQ.push(b);
    while (banQ.length > 2) banQ.shift();
    if (!banBusy) nextBanner();
  }
  function nextBanner() {
    const b = banQ.shift();
    const box = document.getElementById("bigban");
    if (!b || !box) { banBusy = false; return; }
    banBusy = true;
    const el = document.createElement("div");
    el.className = `bb ${b.cls}`;
    el.style.animationDuration = `${b.ms}ms`;
    el.innerHTML = `<b>${esc(b.title)}</b>${b.sub ? `<span>${esc(b.sub)}</span>` : ""}`;
    box.appendChild(el);
    setTimeout(() => { el.remove(); nextBanner(); }, b.ms);
  }
  const plain = (t: string) => clean(t).replace(/<[^>]*>/g, "");
  function bannerFor(e: RaceEvent) {
    const t = e.text;
    let m: RegExpMatchArray | null;
    if (e.kind === "control") {
      if ((m = t.match(/COCHE DE SEGURIDAD VIRTUAL — (.*)/))) return banner({ cls: "vsc", title: "Coche de seguridad virtual", sub: m[1], ms: 2800 });
      if ((m = t.match(/COCHE DE SEGURIDAD — (.*)/))) return banner({ cls: "sc", title: "Coche de seguridad", sub: m[1], ms: 3000 });
      if (/Salida detrás del coche de seguridad/.test(t)) return banner({ cls: "sc", title: "Salida tras el coche de seguridad", sub: "demasiada agua en pista", ms: 3000 });
      if ((m = t.match(/BANDERA ROJA — ([^.]*)/))) return banner({ cls: "red", title: "Bandera roja", sub: m[1], ms: 3200 });
      if (/Relanzada|Fin del coche de seguridad virtual|Se reanuda la sesión/.test(t)) return banner({ cls: "green", title: "Bandera verde", ms: 2200 });
      if (/Se reanuda la carrera/.test(t)) return banner({ cls: "sc", title: "Se reanuda", sub: "detrás del coche de seguridad", ms: 2600 });
      if ((m = t.match(/Empieza la (\S+)/))) return banner({ cls: "green", title: `Empieza la ${m[1]}`, ms: 2000 });
      if (/^🏁 Bandera a cuadros/.test(t)) return banner({ cls: "cuadros", title: "Bandera a cuadros", sub: plain(t).replace(/^Bandera a cuadros ?/, ""), ms: 2600 });
      if ((m = t.match(/POLE para (.+?) \((.+?)\) (\S+)/))) return banner({ cls: "pole", title: "Pole position", sub: `${m[1]} · ${m[3]}`, ms: 3400 });
      if ((m = t.match(/(\w+) descalificado/))) return banner({ cls: "red", title: `${m[1]} descalificado`, sub: "no ha usado dos compuestos", ms: 3000 });
    }
    if (e.kind === "pit" && (m = t.match(/Parada de (\w+): ([\d.]+) s/)) && e.carId !== undefined && sess.carById(e.carId).player) {
      const slow = (e.n ?? Number(m[2])) > 4; // `n`: lo que tardan los mecánicos, sin sanción ni morro
      const why = /\(([^)]*sanción[^)]*)\)/.exec(t)?.[1];
      banner({ cls: slow ? "pit slow" : "pit", title: `Parada · ${m[1]}`, sub: `${m[2].replace(".", ",")} s${slow ? " · problema en la parada" : why ? ` · ${why}` : ""}`, ms: 2200 });
    }
  }
  // vuelta rápida de la carrera: franja morada (como mucho una cada 40 s reales, salvo si es tuya)
  let lastBest = Infinity, lastFlBanner = -1e9;
  function fastestLapCheck() {
    if (!race || !started || sess.bestLap >= lastBest - 1e-6) return;
    const first = !isFinite(lastBest);
    lastBest = sess.bestLap;
    const c = sess.cars.find((x) => Math.abs(x.best - sess.bestLap) < 1e-9);
    if (!c || first || sess.leaderLap < 3) return;
    const now = performance.now();
    if (!c.player && now - lastFlBanner < 40000) return;
    lastFlBanner = now;
    banner({ cls: "vr", title: "Vuelta rápida", sub: `${c.d.abrev} · ${fmtLap(sess.bestLap)}`, ms: 2000 });
  }

  // ------------------------------------------------------------- rótulos de tele (3D)
  // Sobre el mapa 3D, con el estilo de la tele: récord del circuito, batallas, neumáticos de los primeros, la radio de
  // tus pilotos y, al acabar una vuelta de clasificación, los sectores frente a la pole. Se apagan en Ajustes.
  const tvOn = () => view3d && !!m3 && !wide && prefs.rotulos !== false;
  let tvCur: { html: string; until: number; prio: number } | null = null, tvShown = "";
  const tvQueue: { html: string; ms: number; prio: number }[] = [];
  function tvShow(html: string, ms: number, prio = 1) {
    if (!tvOn()) return;
    if (tvCur && tvCur.prio < prio) tvCur.until = 0; // lo más importante se ve antes
    tvQueue.push({ html, ms, prio });
    tvQueue.sort((a, b) => b.prio - a.prio);
    if (tvQueue.length > 4) tvQueue.length = 4;
  }
  const sgn = (x: number, d = 2) => `${x <= 0 ? "−" : "+"}${Math.abs(x).toFixed(d).replace(".", ",")}`;
  let tvLap = -1, tvTyreLap = -1, recordShown = false, lastBattle = -99;
  const battleSeen = new Map<string, number>();
  function tvTick(now: number) {
    const el = $("#tvg");
    const on = tvOn();
    if (el.hidden === on) el.hidden = !on;
    if (!on) { tvQueue.length = 0; tvCur = null; if (tvShown) { el.innerHTML = ""; tvShown = ""; } return; }
    // récord del circuito: mejor que la pole de referencia (la real)
    const rec = def.poleObjetivo as number | undefined;
    if (!recordShown && rec && sess.bestLap < rec) {
      const c = sess.cars.find((x) => Math.abs(x.best - sess.bestLap) < 1e-9);
      if (c) { recordShown = true; tvShow(`<div class="tvbox rec"><b class="tvdrv">${esc(c.d.abrev)}</b><span class="tvtab" title="Récord del circuito">Récord</span><span class="tvteam">${esc(c.team.nombre)}</span><span class="tvtime mono">${fmtLap(sess.bestLap)}</span><div class="tvsub">antes ${fmtLap(rec)}</div></div>`, 5000, 3); }
    }
    if (race && started && sess.leaderLap !== tvLap) {
      tvLap = sess.leaderLap;
      const ord = sess.order().filter((c) => c.loc === "track" || c.loc === "pit");
      // neumáticos de los cinco primeros, cada 10 vueltas
      if (tvLap >= 5 && tvLap % 10 === 0 && tvLap !== tvTyreLap && tvLap < sess.laps) {
        tvTyreLap = tvLap;
        tvShow(`<div class="tvbox"><span class="tvtab">Neumáticos · vuelta ${tvLap}</span>${ord.slice(0, 5).map((c, i) => `<div class="tvrow"><span class="tvpos${i === 0 ? " p1" : ""}">${i + 1}</span><i class="tvc" style="background:${c.team.color}"></i><b>${esc(c.d.abrev)}</b>${c.tyres ? `<span class="cmp fom-skew cmp-${c.tyres.c}" style="background:${COMPOUNDS[c.tyres.c].color}">${COMPOUNDS[c.tyres.c].name}</span><span class="mono tvlaps" title="Vueltas con este juego">${c.tyres.laps}</span>` : ""}</div>`).join("")}</div>`, 8000, 1);
      }
      // batalla: dos coches seguidos a menos de 0,5 s en meta tres vueltas seguidas
      const N = sess.N;
      let best: { a: Car; b: Car; gaps: number[]; pos: number; score: number; lap: number } | null = null;
      for (let i = 0; i + 1 < Math.min(ord.length, 14); i++) {
        const a = ord[i], b = ord[i + 1], done = Math.floor(Math.max(0, b.msK) / N);
        if (done < 4) continue;
        const gaps: number[] = [];
        for (let L = done - 2; L <= done; L++) { const ta = a.cross[L * N], tb = b.cross[L * N]; if (ta === undefined || tb === undefined) break; gaps.push(tb - ta); }
        if (gaps.length < 3 || gaps.some((g) => g <= 0 || g >= 0.5)) continue;
        const key = `${a.id}-${b.id}`;
        if (tvLap - (battleSeen.get(key) ?? -99) < 8) continue;
        const score = (a.player || b.player ? 100 : 0) - i;
        if (!best || score > best.score) best = { a, b, gaps, pos: i + 1, score, lap: done };
      }
      // como mucho una batalla cada 4 vueltas, salvo si es de tus pilotos
      if (best && (best.score >= 100 || tvLap - lastBattle >= 4)) {
        lastBattle = tvLap;
        battleSeen.set(`${best.a.id}-${best.b.id}`, tvLap);
        tvShow(`<div class="tvbox"><span class="tvtab">Batalla por la P${best.pos}</span><div class="tvrow"><span class="tvpos${best.pos === 1 ? " p1" : ""}">${best.pos}</span><i class="tvc" style="background:${best.a.team.color}"></i><b>${esc(best.a.d.abrev)}</b><span class="tvpos">${best.pos + 1}</span><i class="tvc" style="background:${best.b.team.color}"></i><b>${esc(best.b.d.abrev)}</b></div><div class="tvgaps mono">${best.gaps.map((g, k) => `<span class="tvgap fom-skew" title="Vuelta ${best.lap - best.gaps.length + 1 + k}">+${g.toFixed(2).replace(".", ",")}</span>`).join("")}</div></div>`, 7000, best.a.player || best.b.player ? 2 : 1);
      }
    }
    // el rótulo de ahora: dura lo suyo y pasa al siguiente
    if (tvCur && now > tvCur.until) tvCur = null;
    if (!tvCur && tvQueue.length) { const n = tvQueue.shift()!; tvCur = { html: n.html, until: now + n.ms, prio: n.prio }; }
    const html = tvCur ? tvCur.html : "";
    if (html !== tvShown) { el.innerHTML = html; tvShown = html; }
  }
  // ------------------------------------------------------------- semáforo
  /** Pre-Start azul (2027+, Art. B5.7.2b), cinco luces rojas una a una y apagado de golpe; luego, carrera. */
  function lightsOut(done: () => void) {
    const ov = document.createElement("div");
    ov.className = "lights";
    ov.innerHTML = `<div class="lbox"><div class="lrow">${Array.from({ length: 5 }, () => `<span class="lamp"><i></i><i></i></span>`).join("")}</div><div class="lmsg">Atentos al semáforo</div></div>`;
    document.getElementById("sess")!.appendChild(ov);
    const lamps = ov.querySelectorAll<HTMLElement>(".lamp");
    const msg = ov.querySelector(".lmsg")!;
    const step = reducedMotion() ? 350 : 900;
    let k = 0;
    const on = () => {
      if (ended) return ov.remove();
      if (k < 5) { lamps[k++].classList.add("on"); buzz(HAPTIC.light); setTimeout(on, step); return; }
      // espera variable antes de apagarse, como en la realidad
      setTimeout(() => {
        if (ended) return ov.remove();
        lamps.forEach((l) => l.classList.remove("on"));
        ov.classList.add("go");
        msg.textContent = "¡Salida!";
        buzz(HAPTIC.start);
        setTimeout(() => { ov.remove(); done(); }, 650);
      }, reducedMotion() ? 300 : 400 + Math.random() * 1800);
    };
    if (sess.preStartS() > 0) {
      ov.classList.add("pre");
      msg.textContent = "Pre-Start";
      const totalBlinks = reducedMotion() ? 4 : 10;
      let b = 0;
      const blink = () => {
        if (ended) return ov.remove();
        if (b < totalBlinks) {
          const onBlue = b % 2 === 0;
          lamps.forEach((l) => l.classList.toggle("blue", onBlue));
          b++;
          setTimeout(blink, reducedMotion() ? 180 : 300);
          return;
        }
        lamps.forEach((l) => l.classList.remove("blue"));
        ov.classList.remove("pre");
        msg.textContent = "Atentos al semáforo";
        setTimeout(on, 250);
      };
      setTimeout(blink, 150);
    } else {
      setTimeout(on, 400);
    }
  }

  sess.onEvent = (e: RaceEvent) => {
    if (skipping) return;
    // la voz del piloto: puede reescribir lo que dice él mismo y añadir frases (que llegan aquí como mensajes nuevos)
    const said = e.voz ? null : voces.onEvent(e);
    if (said?.replace) { e.text = said.replace.text; e.voz = true; if (said.replace.mitica) e.mitica = said.replace.mitica; }
    onEventShow(e);
    for (const l of said?.lines ?? []) sess.log({ kind: "radio", carId: l.carId, text: l.text, important: l.important, voz: true, mitica: l.mitica });
  };
  function onEventShow(e: RaceEvent) {
    bannerFor(e);
    if ((e.kind === "control" && /COCHE DE SEGURIDAD|BANDERA ROJA/.test(e.text)) || e.code === "gasolina") buzz(HAPTIC.alert);
    if (prefs.lobato !== false) lob.onEvent(e);
    if (prefs.experta !== false) exp.onEvent(e);
    soundEvent(e);
    const mineEv = isMineEv(e) && e.kind !== "control" && e.kind !== "weather";
    if (!radioOpen && (e.important || e.mitica) && (e.kind === "control" || e.kind === "weather" || mineEv)) unreadRadio++;
    // la meteo informa pero no para; dirección de carrera y lo de tus pilotos, sí, según lo que
    // el jugador haya dejado activado en Ajustes (cada tipo de aviso por separado)
    const cat: keyof PausePrefs = e.kind === "control" ? (/Empieza la|Eliminados en|POLE para/.test(e.text) ? "partes" : "control") : /Estratega/.test(e.text) ? "estratega" : "radio";
    const always = e.kind === "control" && /terminada|no se reanudará/.test(e.text); // el final siempre se enseña
    // avanzando a toda velocidad: se para con lo tuyo y con lo importante de dirección de carrera y meteo
    if (ff && (mineEv || (e.important && (e.kind === "control" || e.kind === "weather")))) stopFF(e.kind === "control" || e.kind === "weather" ? "" : e.text);
    if (e.pause && (always || prefs.pausas[cat]) && e.kind !== "weather" && (mineEv || e.kind === "control")) {
      paused = true;
      leftover = 0;
      const esInc = esIncidenteVisual(e, e.carId !== undefined ? sess.carById(e.carId).fx?.k : undefined);
      const n: Note = { html: e.text, tab: tabOf(e), cls: clsFor(e.text, e.kind), until: Infinity, inc: esInc };
      if (e.kind === "control") pend.left = n; else pend.right = n;
      updSpeed();
    }
    renderMessages();
    updateSideBadges();
  }


  // ------------------------------------------------------------- mapa 3D
  // El 2D es el mapa de siempre. El 3D (map3d.ts, con three.js) se descarga la primera vez que se
  // pulsa «3D» y ocupa el mismo recuadro; lo elegido se recuerda para la próxima sesión.
  type Map3d = ReturnType<typeof import("./map3d").createMap3d>;
  let view3d = false, m3: Map3d | null = null, m3busy = false;
  const CAM_SHORT: Record<string, string> = { circuito: "Circ.", seguir: "Seguir", tele: "Tele", abordo: "Bordo", piloto: "Halo", heli: "Heli", boxes: "Boxes", trasera: "Alerón", grua: "Grúa" };
  const DRAG_PX = 8;
  const ptrs = new Map<number, { x: number; y: number }>();
  let dragMode: "none" | "orbit" | "pinch" = "none";
  let dragLast = { x: 0, y: 0 }, downPos = { x: 0, y: 0 }, movedBeyond = false, prevPinch = 0;
  let lastTapAt = 0, lastTapPos = { x: 0, y: 0 }, suppressClickUntil = 0;
  function onMap3dClick(e: MouseEvent) {
    if (performance.now() < suppressClickUntil) return;
    if (!$("#campop").hidden) { closeCamPop(); return; }
    if (!$("#reppop").hidden) { closeRepPop(); return; }
    const box = document.querySelector<HTMLElement>(".mapbox")!;
    if (box.classList.contains("hudclean")) { box.classList.remove("hudclean"); return; }
    if (!m3) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const best = m3.pick(e.clientX - r.left, e.clientY - r.top) as number | null;
    if (best !== null) { select(best); return; }
    if (mainEl?.classList.contains("mapbig")) {
      box.classList.add("hudclean");
    } else if (selId !== null) {
      select(null);
    }
  }
  function bindMap3dInput(cv: HTMLCanvasElement) {
    cv.addEventListener("pointerdown", (e) => {
      if (!m3 || e.button > 0) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch { /* noop */ }
      if (ptrs.size === 1) {
        dragMode = "orbit";
        dragLast = { x: e.clientX, y: e.clientY };
        downPos = { x: e.clientX, y: e.clientY };
        movedBeyond = false;
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        dragMode = "pinch";
        prevPinch = Math.hypot(a.x - b.x, a.y - b.y);
        movedBeyond = true;
      }
    });
    cv.addEventListener("pointermove", (e) => {
      if (!m3 || !ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (prevPinch > 8 && dist > 8 && m3.canOrbit()) m3.zoomBy(prevPinch / dist);
        prevPinch = dist;
        movedBeyond = true;
        return;
      }
      if (dragMode !== "orbit") return;
      if (!movedBeyond && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) >= DRAG_PX) movedBeyond = true;
      if (movedBeyond && m3.canOrbit()) {
        const dx = e.clientX - dragLast.x, dy = e.clientY - dragLast.y;
        m3.orbit(dx * 0.0075, dy * 0.0055);
        if (!gesto3d) espera3d = true;
      }
      dragLast = { x: e.clientX, y: e.clientY };
    });
    const endPtr = (e: PointerEvent) => {
      const wasPinch = dragMode === "pinch" || ptrs.size > 1;
      const wasDrag = movedBeyond;
      ptrs.delete(e.pointerId);
      if (ptrs.size === 1) {
        const [rem] = [...ptrs.values()];
        dragMode = "orbit";
        dragLast = { x: rem.x, y: rem.y };
        prevPinch = 0;
        return;
      }
      if (ptrs.size === 0) {
        dragMode = "none";
        prevPinch = 0;
        if (wasDrag || wasPinch) {
          suppressClickUntil = performance.now() + 250;
          lastTapAt = 0;
          return;
        }
        if (e.type === "pointerup" && e.pointerType !== "mouse" && m3?.canOrbit()) {
          const now = performance.now();
          if (now - lastTapAt < 300 && Math.hypot(e.clientX - lastTapPos.x, e.clientY - lastTapPos.y) < 28) {
            m3.resetOrbit();
            suppressClickUntil = now + 350;
            lastTapAt = 0;
          } else {
            lastTapAt = now;
            lastTapPos = { x: e.clientX, y: e.clientY };
          }
        }
      }
    };
    cv.addEventListener("pointerup", endPtr);
    cv.addEventListener("pointercancel", endPtr);
    cv.addEventListener("wheel", (e) => {
      if (!m3 || !m3.canOrbit()) return;
      e.preventDefault();
      m3.zoomBy(Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    cv.addEventListener("dblclick", (e) => {
      if (!m3) return;
      if (m3.canOrbit()) {
        e.preventDefault();
        m3.resetOrbit();
        suppressClickUntil = performance.now() + 350;
      } else if (m3.cam() === "abordo" || m3.cam() === "piloto") {
        // doble toque en cámara a bordo alterna al instante entre T-Cam y Piloto / Halo
        e.preventDefault();
        const next = m3.cam() === "abordo" ? "piloto" : "abordo";
        m3.setCamera(next);
        cam3d(next);
        suppressClickUntil = performance.now() + 350;
      }
    });
    cv.addEventListener("click", onMap3dClick);
  }
  function scheduleCtxFallback() {
    clearTimeout(ctxLostTimer);
    if (!ctxLost3d) return;
    ctxLostTimer = window.setTimeout(() => {
      if (ended || !ctxLost3d || !m3 || document.visibilityState !== "visible") return;
      ctxLost3d = false;
      const dead = m3;
      m3 = null;
      void set3d(false, false);
      dead.dispose();
      // dispose() fuerza WebGLContextLost en el lienzo; sustituirlo por uno limpio permite reabrir el 3D luego
      const oldCv = document.getElementById("map3d");
      if (oldCv?.parentNode) {
        const freshCv = document.createElement("canvas");
        freshCv.id = "map3d";
        freshCv.hidden = true;
        freshCv.setAttribute("aria-label", "Mapa 3D");
        bindMap3dInput(freshCv);
        oldCv.parentNode.replaceChild(freshCv, oldCv);
      }
      showToast("El móvil pausó los gráficos 3D en segundo plano: sigues en 2D. Pulsa 3D para reabrirlo.", 5000, "Mapa");
    }, 1500);
  }
  function cam3d(id: string) {
    const popOpen = !document.getElementById("campop")?.hidden;
    $("#camn").textContent = view3d ? (CAM_SHORT[id] ?? id) : "";
    $("#camb").classList.toggle("on", view3d ? (id !== "circuito" && id !== "") || popOpen : camOn);
    $("#camb").setAttribute("aria-expanded", String(view3d && popOpen));
  }
  function closeCamPop() {
    const pop = document.getElementById("campop");
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    cam3d(view3d && m3 ? (m3.cam() as string) : "");
  }
  const layers3d = () => ({
    drs: !!prefs.capas3d?.drs,
    agua: !!prefs.capas3d?.agua,
    fantasma: prefs.capas3d?.fantasma !== false,
  });
  function openCamPop() {
    if (!view3d || !m3) return;
    closeRepPop();
    const pop = $("#campop");
    const list = m3.camList() as { id: string; name: string; more: boolean }[], cur = m3.cam() as string;
    const lay = layers3d();
    pop.innerHTML = `<div class="campop-grid">${list.map((c) => `<button type="button" data-cam="${c.id}" class="${c.id === cur ? "on" : ""}" aria-pressed="${c.id === cur}">${esc(c.name)}</button>`).join("")}</div>
      <label class="camopt"><input type="checkbox" id="cautotv" ${prefs.autoTv !== false ? "checked" : ""}><span><b>Auto-TV</b><small>Salida, boxes y peleas en Tele</small></span></label>
      <div class="camsec">Capas tácticas</div>
      ${sess.aidShort ? `<label class="camopt compact"><input type="checkbox" id="cldrs" ${lay.drs ? "checked" : ""}><span><b>Zonas ${esc(sess.aidShort)}</b><small>Resalta rectas y frenadas clave</small></span></label>` : ""}
      <label class="camopt compact"><input type="checkbox" id="clagua" ${lay.agua ? "checked" : ""}><span><b>Seco / mojado</b><small>Contraste de trazada y agua</small></span></label>
      ${race ? `<label class="camopt compact"><input type="checkbox" id="clghost" ${lay.fantasma ? "checked" : ""}><span><b>Fantasma de parada</b><small>Posición estimada tras boxes</small></span></label>` : ""}`;
    pop.hidden = false;
    pop.querySelectorAll<HTMLButtonElement>("[data-cam]").forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      buzz(HAPTIC.tap);
      m3?.setCamera(b.dataset.cam!);
      closeCamPop();
    }));
    const atv = pop.querySelector<HTMLInputElement>("#cautotv")!;
    atv.onchange = () => {
      buzz(HAPTIC.tap);
      prefs.autoTv = atv.checked;
      savePrefs(prefs);
      m3?.resetAutoTv();
    };
    const wireLayer = (id: string, key: "drs" | "agua" | "fantasma") => {
      const inp = pop.querySelector<HTMLInputElement>(id);
      if (!inp) return;
      inp.onchange = () => {
        buzz(HAPTIC.tap);
        prefs.capas3d = { ...(prefs.capas3d ?? {}), [key]: inp.checked };
        savePrefs(prefs);
        m3?.setLayers(layers3d());
      };
    };
    wireLayer("#cldrs", "drs");
    wireLayer("#clagua", "agua");
    wireLayer("#clghost", "fantasma");
    cam3d(cur);
  }
  const onDocDown = (e: PointerEvent) => {
    const t = e.target as Node | null;
    if (!spEl.contains(t)) abreVel(false);
    const rpop = document.getElementById("reppop");
    if (rpop && !rpop.hidden && !(t && (rpop.contains(t) || document.getElementById("replistb")?.contains(t)))) closeRepPop();
    const pop = document.getElementById("campop");
    if (!pop || pop.hidden) return;
    if (t && (pop.contains(t) || document.getElementById("camb")?.contains(t))) return;
    closeCamPop();
  };
  document.addEventListener("pointerdown", onDocDown);
  async function set3d(on: boolean, save = true) {
    if (m3busy) return;
    if (!on) { closeCamPop(); closeRepPop(); }
    if (on && !m3) {
      m3busy = true;
      $("#m3b").classList.add("busy");
      $("#carga3d").hidden = false;
      try {
        abre3d = performance.now();
        void precargarPiezas("kit");
        const mod = await import("./map3d");
        if (ended) return;
        const env = await mod.loadTrackEnv(track.id);
        if (ended) return;
        // El lienzo ocupa ya su sitio, para coger su tamaño, pero transparente: debajo se sigue viendo el 2D.
        $("#map3d").classList.add("preparando");
        $("#map3d").hidden = false;
        drawMap();
        // Construir la escena para la página un rato. Un solo fotograma de espera no basta: su función se llama antes de pintar.
        for (let i = 0; i < 2; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()));
        await new Promise<void>((r) => setTimeout(r, 30));
        if (ended) return;
        ctxLost3d = false;
        m3 = mod.createMap3d({
          canvas: $<HTMLCanvasElement>("#map3d"), labels: $("#lbl3d"), box: document.querySelector<HTMLElement>(".mapbox")!, sess, env,
          mine, selId: () => selId,
          alpha: () => (paused ? 1 : Math.min(1, leftover / sess.dt)),
          paused: () => paused, speed: () => (ff ? FF_SPEED : speed), quality: prefs.calidad3d, hd: !!prefs.hd3d,
          targetFps: () => (prefs.ahorro3d ? 30 : 60),
          autoTv: () => prefs.autoTv !== false,
          layers: layers3d(), medirGpu: !!prefs.rendimiento3d,
          onContextLost: () => {
            perdidas3d++;
            ctxLost3d = true;
            clearTimeout(ctxLostTimer);
            if (document.visibilityState === "visible") scheduleCtxFallback();
          },
          onContextRestored: () => {
            ctxLost3d = false;
            clearTimeout(ctxLostTimer);
          },
          ghosts: () => mine().flatMap((c) => { const gh = ghosts.get(c.id); const sNow = c.s + (paused ? 0 : c.v * leftover); return gh ? [{ s: sNow - metersBack(sNow, gh.loss), text: `${c.d.abrev} P${gh.pos}`, color: c.team.color }] : []; }),
        });
        await m3.warmUp?.();
        if (ended) { m3.dispose(); m3 = null; return; }
      } catch (err) {
        console.error(err);
        $("#map3d").hidden = true;
        showToast("Este dispositivo no puede abrir el mapa 3D: sigues con el 2D.", 4500, "Mapa");
        on = false;
      } finally {
        m3busy = false;
        document.getElementById("m3b")?.classList.remove("busy");
        const aviso = document.getElementById("carga3d");
        if (aviso) aviso.hidden = true;
      }
    }
    if (ended) return;
    view3d = on && !!m3;
    // el 2D se queda debajo hasta que acaba el fundido del 3D (.preparando en style.css)
    const funde = view3d && $("#map3d").classList.contains("preparando");
    $("#map3d").classList.remove("preparando");
    if (funde) setTimeout(() => { if (!ended && view3d) $("#map").hidden = true; }, 450);
    else $("#map").hidden = view3d;
    $("#map3d").hidden = !view3d; $("#lbl3d").hidden = !view3d;
    $("#m3b").classList.toggle("on", view3d); $("#m3b").setAttribute("aria-pressed", String(view3d));
    if (view3d) { m3!.setCamera("circuito"); m3!.resize(); m3!.idle(); cam3d("circuito"); } else { cam3d(""); drawMap(); }
    renderPerf();
    if (save) { prefs.mapa3d = view3d; savePrefs(prefs); }
  }
  $("#m3b").onclick = (e) => { e.stopPropagation(); closeCamPop(); unlockAudio(); buzz(HAPTIC.tap); void set3d(!view3d); };
  // medidor de rendimiento del 3D (se enciende en Ajustes): fps, calidad, resolución, llamadas y triángulos
  const QNAME = ["baja", "media", "alta", "máxima"];
  function renderPerf() {
    const el = $("#perf3"), on = view3d && !!m3 && !!prefs.rendimiento3d;
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    const st = m3!.stats() as { fps: number; q: number; scale: number; pr: number; calls: number; tris: number; fixed: boolean };
    const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n));
    el.innerHTML = `<b>${paused ? "pausa" : `${Math.round(st.fps)} fps`}</b>${prefs.ahorro3d ? " (30)" : ""} · C${st.q}${st.fixed ? "" : " auto"} · ×${(st.pr).toFixed(2).replace(".", ",")}${st.scale < 1 ? ` (${Math.round(st.scale * 100)} %)` : ""}<br>${k(st.tris)} triáng. · ${st.calls} llam.`;
  }
  /** Guarda en un JSON lo medido en esta sesión con el medidor encendido. No se envía a ningún sitio. */
  function exportaDiagnostico() {
    const escenas = registro3d.informe();
    if (!m3 || !escenas.length) { showToast("Aún no hay medidas: enciende el medidor y juega un rato en 3D.", 3500, "Mapa"); return; }
    guardaJson(`muro-3d-${track.id}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`, {
      tipo: "muro-sesion-3d", formato: 1, version: __BUILD__, fecha: new Date().toISOString(), circuito: track.id, semilla: wk.st.seed, ahorro30: !!prefs.ahorro3d,
      primerFotogramaMs: Math.round(listo3d), primerGestoMs: gesto3d ? Math.round(gesto3d) : null, perdidasContexto: perdidas3d,
      dispositivo: dispositivo($<HTMLCanvasElement>("#map3d").getContext("webgl2")), memoria: m3.memoria(), escenas,
    });
  }
  /** Calidad del 3D: undefined = automática. Se guarda y se aplica al momento. */
  function setQuality3d(v: number | undefined) {
    if (v === undefined) delete prefs.calidad3d; else prefs.calidad3d = v;
    savePrefs(prefs);
    m3?.setQuality(v);
    renderPerf();
  }
  // tocar el medidor pasa a la calidad siguiente: automática → 0 → 1 → 2 → 3 → automática
  $("#perf3").onclick = (e) => {
    e.stopPropagation();
    const c = prefs.calidad3d;
    setQuality3d(c === undefined ? 0 : c >= 3 ? undefined : c + 1);
    showToast(`Mapa 3D: calidad ${prefs.calidad3d === undefined ? "automática" : `${prefs.calidad3d} (${QNAME[prefs.calidad3d]})`}.`, 2000, "Mapa");
  };
  // repetición del último percance (solo en 3D): la sesión se para mientras se ve y luego sigue como estaba
  type RepInc = { uid: number; id: number; lap: number; label: string; short: string; detail: string; choque?: boolean; player?: boolean };
  let repWasPaused = true, lastRepUid = 0, repFreshTimer = 0;
  function closeRepPop() {
    const pop = document.getElementById("reppop");
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    document.getElementById("replistb")?.setAttribute("aria-expanded", "false");
  }
  function launchReplay(uid?: number) {
    closeCamPop();
    closeRepPop();
    if (!m3 || !view3d) return;
    if (m3.replaying() && uid === undefined) { m3.stopReplay(); return; }
    const incs = m3.incidents() as RepInc[];
    const tgt = uid !== undefined ? uid : incs[0]?.uid;
    if (tgt === undefined) return;
    if (!m3.replaying()) { repWasPaused = paused; paused = true; updSpeed(); }
    const ok = m3.replay(tgt, () => {
      paused = repWasPaused;
      updSpeed();
      $("#repb").classList.remove("on");
      renderReplayBtn();
      renderMessages();
    });
    if (!ok) {
      if (!m3.replaying()) { paused = repWasPaused; updSpeed(); }
      return;
    }
    $("#repb").classList.add("on");
    renderReplayBtn();
    renderMessages();
  }
  function renderReplayBtn() {
    const wrap = document.getElementById("repwrap");
    if (!wrap) return;
    const incs = view3d && m3 ? (m3.incidents() as RepInc[]) : [];
    const show = !!incs.length && !!m3 && !m3.replaying();
    if (wrap.hidden === show) wrap.hidden = !show;
    if (!show) { closeRepPop(); return; }
    const top = incs[0];
    const rb = document.getElementById("repb");
    const tag = document.getElementById("reptag");
    if (tag && tag.textContent !== top.short) tag.textContent = top.short;
    if (rb) rb.title = `Ver repetición: ${top.label}`;
    const lb = document.getElementById("replistb");
    const cnt = document.getElementById("repcnt");
    if (lb && cnt) {
      const multi = incs.length > 1;
      lb.hidden = !multi;
      if (multi) cnt.textContent = String(incs.length);
    }
    if (top.uid !== lastRepUid) {
      lastRepUid = top.uid;
      wrap.classList.remove("fresh");
      void wrap.offsetWidth;
      wrap.classList.add("fresh");
      clearTimeout(repFreshTimer);
      repFreshTimer = window.setTimeout(() => wrap.classList.remove("fresh"), 6000);
    }
  }
  function openRepPop() {
    if (!view3d || !m3) return;
    closeCamPop();
    const pop = $("#reppop");
    if (!pop.hidden) { closeRepPop(); return; }
    const incs = m3.incidents() as RepInc[];
    if (!incs.length) return;
    pop.innerHTML = `<div class="reppop-hd">Repeticiones recientes</div>${incs.map((ev) => `<button type="button" class="repitem${ev.choque ? " choque" : ""}${ev.player ? " mine" : ""}" data-rep-uid="${ev.uid}"><span class="ri-lap">V${ev.lap}</span><span class="ri-main"><b>${esc(ev.label)}</b><small>${esc(ev.detail)}</small></span><span class="ri-ico" aria-hidden="true">↺</span></button>`).join("")}`;
    pop.hidden = false;
    $("#replistb").setAttribute("aria-expanded", "true");
    pop.querySelectorAll<HTMLButtonElement>("[data-rep-uid]").forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      buzz(HAPTIC.tap);
      launchReplay(Number(b.dataset.repUid));
    }));
  }
  $("#repb").onclick = (e) => {
    e.stopPropagation();
    buzz(HAPTIC.tap);
    launchReplay();
  };
  $("#replistb").onclick = (e) => {
    e.stopPropagation();
    buzz(HAPTIC.tap);
    openRepPop();
  };
  function renderDrvChips() {
    if (!drvchipsEl) return;
    // con un coche seguido manda su rótulo (al tocarlo se pasa al siguiente de tus pilotos)
    const html = selCar() ? "" : mine().map((c) => `<button type="button" class="dchip${selId === c.id ? " on" : ""}${c.loc === "out" ? " out" : ""}" data-drv="${c.id}" aria-pressed="${selId === c.id}" title="Seguir a ${esc(c.d.abrev)}"><i style="background:${c.team.color}"></i><span>${esc(c.d.abrev)}</span></button>`).join("");
    setHtml(drvchipsEl, html);
  }
  drvchipsEl?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement | null)?.closest("[data-drv]") as HTMLElement | null;
    if (!b) return;
    e.stopPropagation();
    closeCamPop();
    buzz(HAPTIC.tap);
    select(Number(b.dataset.drv));
  });
  function renderBigHud(ordIn?: Car[]) {
    if (!bighudEl) return;
    const isBig = !!mainEl?.classList.contains("mapbig");
    if (!isBig) { if (!bighudEl.hidden) bighudEl.hidden = true; return; }
    if (bighudEl.hidden) bighudEl.hidden = false;
    const ord = ordIn ?? sess.order();
    const gapTxt = (c: Car, pos: number) => {
      if (c.loc === "out") return "OUT";
      if (!race) { const b = bestOf(c); return b !== undefined && isFinite(b) ? fmtLap(b) : "—"; }
      if (pos === 1) return "LÍD";
      const g = sess.gapBetween(ord[0], c);
      return isFinite(g) && g > 0 ? `+${g.toFixed(1)}` : "—";
    };
    const rowHtml = (c: Car, pos: number) => {
      const badge = c.loc === "out" ? `<span class="mt-st">OUT</span>` : c.loc === "pit" || c.loc === "lane_in" || c.loc === "lane_out" ? `<span class="mt-st pit">PIT</span>` : c.tyres && tyreSeen(c) ? tyreHtml(c.tyres.c) : "";
      return `<button type="button" class="mtr${pos === 1 ? " lead" : ""}${c.player ? " me" : ""}${selId === c.id ? " sel" : ""}" data-id="${c.id}"><b class="mt-p">${pos}</b><i class="mt-c" style="background:${c.team.color}"></i><span class="mt-n">${esc(c.d.abrev)}</span>${badge}<span class="mt-g mono">${gapTxt(c, pos)}</span></button>`;
    };
    let mtHtml = "";
    const topN = Math.min(3, ord.length);
    for (let i = 0; i < topN; i++) mtHtml += rowHtml(ord[i], i + 1);
    let extrasHtml = "";
    let needSep = false;
    for (let i = 3; i < ord.length; i++) {
      const c = ord[i];
      if (!c.player) continue;
      if (i > 3) needSep = true;
      extrasHtml += rowHtml(c, i + 1);
    }
    if (needSep) mtHtml += `<div class="mt-sep"></div>`;
    mtHtml += extrasHtml;
    if (minitowerEl) setHtml(minitowerEl, mtHtml);

    const myCars = mine();
    const sel = selCar();
    const tgt = (sel?.player ? sel : myCars.find((c) => c.loc === "track") ?? myCars[0]) ?? null;
    const red = sess.flag === "red";
    const boxDis = !tgt || (race && tgt.loc !== "track") || skipping;
    const boxCls = tgt && ((race && tgt.pitRequest) || (red && race && tgt.loc === "track")) ? " yellow" : "";
    const boxLabel = race ? (tgt?.pitRequest ? "BOX ✓" : `BOX · ${tgt?.d.abrev ?? ""}`) : "Pilotos";
    const barHtml = `<button type="button" id="bigpp" class="pp${paused ? " go" : ""}" aria-label="Pausa o seguir" ${skipping ? "disabled" : ""}>${paused ? ICON.play : ICON.pause}</button>`
      + `<button type="button" id="bigbox" class="bigbox${boxCls}" ${boxDis ? "disabled" : ""}>${esc(boxLabel)}</button>`;
    if (bigbarEl) setHtml(bigbarEl, barHtml);
  }
  minitowerEl?.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement | null)?.closest(".mtr[data-id]") as HTMLElement | null;
    if (!row) return;
    e.stopPropagation();
    closeCamPop();
    select(Number(row.dataset.id));
  });
  bigbarEl?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement | null)?.closest("button") as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    e.stopPropagation();
    closeCamPop();
    unlockAudio();
    if (b.id === "bigpp") { setSpeed(0); return; }
    if (b.id === "bigbox") {
      if (!race) { pilotsSheet(); return; }
      const myCars = mine(), sel = selCar();
      const tgt = (sel?.player ? sel : myCars.find((c) => c.loc === "track") ?? myCars[0]) ?? null;
      if (!tgt || tgt.loc !== "track") return;
      if (sess.flag === "red") { if (sess.redHeld(tgt)) redSheet(tgt); else showToast(`${tgt.d.abrev} va hacia el pit-lane: allí se podrá cambiar.`, 2500, "Bandera roja"); } else boxSheet(tgt);
    }
  });
  $("#bigb").onclick = (e) => {
    e.stopPropagation();
    closeCamPop();
    document.querySelector(".mapbox")?.classList.remove("hudclean");
    const on = mainEl!.classList.toggle("mapbig");
    $("#bigb").classList.toggle("on", on); $("#bigb").setAttribute("aria-pressed", String(on));
    renderBigHud();
    sizeMap(); m3?.resize();
  };
  $("#lbl3d").addEventListener("click", (e) => {
    const tag = (e.target as HTMLElement | null)?.closest(".lbl3[data-car]") as HTMLElement | null;
    if (!tag || !m3) return;
    e.stopPropagation();
    closeCamPop();
    select(Number(tag.dataset.car));
  });
  bindMap3dInput($<HTMLCanvasElement>("#map3d"));
  // Precarga discreta del módulo 3D y del entorno del circuito mientras el jugador mira el 2D
  if (!prefs.mapa3d && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) {
    const preload3d = () => {
      if (ended || m3 || m3busy) return;
      void precargarPiezas("kit");
      import("./map3d").then((mod) => { if (!ended && !m3) void mod.loadTrackEnv(track.id); }).catch(() => {});
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(preload3d, { timeout: 2500 }); else setTimeout(preload3d, 1800);
  }

  // ---------------------------------------------------------------- mapa
  // vista base (todo el circuito) y vista actual (con la cámara puede ir más cerca)
  const sessEl = document.getElementById("sess")!;
  const wxEl = document.getElementById("wx")!;
  const hudialEl = document.getElementById("hudial")!;
  const flyovEl = document.getElementById("flyov");
  const gaplineCv = document.getElementById("gapline") as HTMLCanvasElement | null;
  let gaplineW = 0, sessH = sessEl.clientHeight;
  const mapBgCv = document.createElement("canvas");
  let mapBgKey = "";
  let mapScale = 1, mapOx = 0, mapOy = 0;
  let bScale = 1, bOx = 0, bOy = 0;
  let trackBounds: { minx: number; maxx: number; miny: number; maxy: number } | null = null;
  function sizeMap() {
    sessH = sessEl.clientHeight;
    if (gaplineCv) gaplineW = gaplineCv.clientWidth;
    const cv = $<HTMLCanvasElement>("#map");
    if (!cv) return;
    const box = cv.parentElement!;
    if (box.clientWidth < 20 || box.clientHeight < 20) return; // oculto: se mantiene el tamaño anterior
    const w = box.clientWidth, h = Math.max(80, box.clientHeight);
    const dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.height = h + "px";
    if (!trackBounds) {
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
      trackBounds = { minx, maxx, miny, maxy };
    }
    const { minx, maxx, miny, maxy } = trackBounds;
    const pad = 10 * dpr, alto = 32 * dpr; // la fila de arriba es de los rótulos y los botones
    bScale = Math.min((cv.width - 2 * pad) / (maxx - minx), (cv.height - alto - 2 * pad) / (maxy - miny));
    bOx = (cv.width - (maxx - minx) * bScale) / 2 - minx * bScale;
    bOy = alto + (cv.height - alto - (maxy - miny) * bScale) / 2 + maxy * bScale;
    mapScale = bScale; mapOx = bOx; mapOy = bOy;
    camK = 1; camX = NaN;
    rainLayerT = -1;
    mapBgKey = "";
  }
  const mx = (x: number) => mapOx + x * mapScale;
  const my = (y: number) => mapOy - y * mapScale;
  // capa de lluvia del mapa (mismo campo que el radar), se recalcula cada pocos segundos de sesión
  const rainLayer = document.createElement("canvas");
  let rainLayerT = -1, rainLayerReal = 0, rainLayerOn = false, rainNow = 0;
  function updateRainLayer(cv: HTMLCanvasElement) {
    if (cv.width < 20 || cv.height < 20) { rainLayerOn = false; return; }
    const nowR = performance.now();
    if (rainLayerT >= 0 && (Math.abs(sess.wall - rainLayerT) < 4 || nowR - rainLayerReal < 400)) return;
    rainLayerT = sess.wall; rainLayerReal = nowR;
    const S = 110, H = Math.max(8, Math.round((S * cv.height) / cv.width));
    // siempre en la vista base: con la cámara se dibuja ampliada
    const R = cv.width / 2 / bScale / 1000; // km
    const cx = (cv.width / 2 - bOx) / bScale / 1000, cy = (bOy - cv.height / 2) / bScale / 1000;
    rainNow = sess.rainOnTrack();
    const field = renderField(sess.weather as unknown as RadarFrame, cx, cy, R, S, H);
    rainLayerOn = field.some((v) => v >= 0.1);
    if (!rainLayerOn) return;
    rainLayer.width = S; rainLayer.height = H;
    rainLayer.getContext("2d")!.putImageData(colorize(field, S, H, null, 105), 0, 0);
  }
  const themeVar = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const MAP = { track: themeVar("--map-track", "#6a6d74"), label: themeVar("--map-label", "#ffffff") };
  // ------------------------------------------- selección, fantasma de parada y tráfico
  /** Coche que el jugador sigue (tocándolo en el mapa, la franja o la torre). */
  let selId: number | null = null;
  const selCar = () => (selId === null ? null : sess.cars.find((c) => c.id === selId) ?? null);
  /** Tocar el mismo coche (o un sitio vacío) deja de seguirlo. */
  function select(id: number | null) {
    selId = id !== null && id === selId ? null : id;
    m3?.selChanged();
    renderSel(); renderDrvChips(); renderBigHud(); renderTower(); drawMap(); drawStrip("gapline");
  }
  const L = track.length;
  const modL = (s: number) => ((s % L) + L) % L;

  // Minimapa ligero en SVG solo para vistas a bordo (T-Cam / Piloto / Alerón):
  // trazado generado una sola vez; por fotograma solo mueve cx/cy del punto del piloto seguido.
  const obMiniEl = document.getElementById("obmini");
  let obMiniDot: SVGCircleElement | null = null;
  let obMiniRing: SVGCircleElement | null = null;
  let obMiniCol = "";
  if (obMiniEl && track.xs.length >= 4) {
    const xs = track.xs, ys = track.ys, nPts = xs.length;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < nPts; i++) {
      const x = xs[i], y = -ys[i];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const pad = span * 0.13;
    const sw = span * 0.036;
    const step = Math.max(1, Math.floor(nPts / 120));
    let d = "";
    for (let i = 0; i < nPts; i += step) {
      d += `${i === 0 ? "M" : "L"}${xs[i].toFixed(1)} ${(-ys[i]).toFixed(1)}`;
    }
    d += "Z";
    // Marca transversal en línea de meta
    const t0x = xs[1] - xs[0], t0y = -(ys[1] - ys[0]);
    const t0l = Math.hypot(t0x, t0y) || 1;
    const nx = (-t0y / t0l) * sw * 1.35, ny = (t0x / t0l) * sw * 1.35;
    const sfLine = `M${(xs[0] - nx).toFixed(1)} ${(-ys[0] - ny).toFixed(1)}L${(xs[0] + nx).toFixed(1)} ${(-ys[0] + ny).toFixed(1)}`;
    obMiniEl.innerHTML = `<svg viewBox="${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + pad * 2).toFixed(1)} ${(maxY - minY + pad * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet"><path d="${d}" fill="none" stroke="rgba(0,0,0,.65)" stroke-width="${(sw * 1.9).toFixed(1)}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="rgba(255,255,255,.68)" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/><path d="${sfLine}" stroke="#fff" stroke-width="${(sw * 0.85).toFixed(1)}" stroke-linecap="round"/><circle id="obmini-ring" r="${(sw * 2.15).toFixed(1)}" fill="none" stroke="#fff" stroke-width="${(sw * 0.55).toFixed(1)}" opacity=".85"/><circle id="obmini-dot" r="${(sw * 1.35).toFixed(1)}" fill="#ffd43b"/></svg>`;
    obMiniDot = obMiniEl.querySelector("#obmini-dot");
    obMiniRing = obMiniEl.querySelector("#obmini-ring");
  }
  /** Velocímetro de tele en las cámaras a bordo: velocidad, marcha y, por lo que acelera el coche, gas y freno. */
  const dial = {
    id: -1, v: 0, t: 0, gas: 0, freno: 0, marcha: 1, html: "",
    vEl: null as Element | null, kEl: null as Element | null, mEl: null as Element | null,
    gasEl: null as Element | null, freEl: null as Element | null,
    lastPon: "", lastKmh: "", lastM: "", lastGas: "", lastFre: "",
  };
  let obMiniLastX = "", obMiniLastY = "";
  function renderDial(in3d: boolean) {
    const cam = in3d && m3 ? m3.cam() : "";
    const c = cam === "abordo" || cam === "piloto" || cam === "trasera" ? camTarget() : null;
    if (hudialEl.hidden === !!c) hudialEl.hidden = !c;
    if (!c) return;
    if (dial.id !== c.id || sess.t < dial.t) Object.assign(dial, { id: c.id, v: c.v, t: sess.t, gas: 0, freno: 0, marcha: gearFor(c.v) });
    const dt = sess.t - dial.t;
    if (dt > 0.15) {
      const a = (c.v - dial.v) / dt;
      dial.freno = Math.max(0, Math.min(1, (-a - 5) / 25));
      dial.gas = a < -4 ? 0 : c.v > 78 ? 1 : Math.max(0, Math.min(1, 0.55 + a / 9));
      dial.marcha = gearFor(c.v, dial.marcha);
      dial.v = c.v; dial.t = sess.t;
    }
    const kmh = Math.round(c.v * 3.6), R = 32, LARGO = 2 * Math.PI * R * (240 / 360), pon = Math.min(1, kmh / 360) * LARGO, vuelta = 2 * Math.PI * R;
    if (!dial.html) {
      const cifras = [0, 1, 2, 3, 4, 5, 6].map((i) => { const g = ((i * 40 - 210) * Math.PI) / 180; return `<text class="n" x="${(42 + 25 * Math.cos(g)).toFixed(1)}" y="${(45 + 25 * Math.sin(g)).toFixed(1)}">${i * 60}</text>`; }).join("");
      const arco = `cx="42" cy="43" r="${R}" fill="none" stroke-width="5" transform="rotate(150 42 43)"`;
      dial.html = `<svg viewBox="0 0 84 80" width="84" height="80" role="img" aria-label="Velocímetro"><circle cx="42" cy="43" r="36" class="f"/><circle ${arco} class="p" stroke-dasharray="${LARGO} ${vuelta}"/><circle ${arco} class="v" stroke-dasharray="0 ${vuelta}"/>${cifras}<text class="k" x="42" y="48"></text><text class="n" x="42" y="54">km/h</text><text class="m" x="42" y="67"></text><path class="b" d="M14 70h26v5H14zM44 70h26v5H44z"/><rect class="gas" x="14" y="70" width="0" height="5"/><rect class="fre" x="44" y="70" width="0" height="5"/></svg>`;
      hudialEl.innerHTML = dial.html;
      dial.vEl = hudialEl.querySelector(".v");
      dial.kEl = hudialEl.querySelector(".k");
      dial.mEl = hudialEl.querySelector(".m");
      dial.gasEl = hudialEl.querySelector(".gas");
      dial.freEl = hudialEl.querySelector(".fre");
    }
    const ponStr = `${pon.toFixed(1)} ${vuelta}`;
    if (dial.lastPon !== ponStr) { dial.lastPon = ponStr; dial.vEl!.setAttribute("stroke-dasharray", ponStr); }
    const kmhStr = String(kmh);
    if (dial.lastKmh !== kmhStr) { dial.lastKmh = kmhStr; dial.kEl!.textContent = kmhStr; }
    const mStr = c.v < 1 ? "N" : String(dial.marcha);
    if (dial.lastM !== mStr) { dial.lastM = mStr; dial.mEl!.textContent = mStr; }
    const gasStr = (26 * dial.gas).toFixed(1);
    if (dial.lastGas !== gasStr) { dial.lastGas = gasStr; dial.gasEl!.setAttribute("width", gasStr); }
    const freStr = (26 * dial.freno).toFixed(1);
    if (dial.lastFre !== freStr) { dial.lastFre = freStr; dial.freEl!.setAttribute("width", freStr); }
  }
  const updateObMini = (in3d: boolean) => {
    if (!obMiniEl || !obMiniDot || !obMiniRing) return;
    const cam = in3d && m3 ? m3.cam() : "";
    const isOb = cam === "abordo" || cam === "piloto" || cam === "trasera";
    const tgt = isOb ? camTarget() : null;
    const show = isOb && !!tgt;
    if (obMiniEl.hidden === show) obMiniEl.hidden = !show;
    if (!show || !tgt) return;
    const sm = modL(tgt.s);
    const f = (sm / track.ds) % track.xs.length;
    const i0 = Math.floor(f), i1 = (i0 + 1) % track.xs.length, t = f - i0;
    const x = (track.xs[i0] + (track.xs[i1] - track.xs[i0]) * t).toFixed(1);
    const y = (-(track.ys[i0] + (track.ys[i1] - track.ys[i0]) * t)).toFixed(1);
    if (x !== obMiniLastX) {
      obMiniLastX = x;
      obMiniDot.setAttribute("cx", x);
      obMiniRing.setAttribute("cx", x);
    }
    if (y !== obMiniLastY) {
      obMiniLastY = y;
      obMiniDot.setAttribute("cy", y);
      obMiniRing.setAttribute("cy", y);
    }
    const col = tgt.team.color || "#ffd43b";
    if (obMiniCol !== col) {
      obMiniCol = col;
      obMiniDot.setAttribute("fill", col);
    }
  };
  // tiempo de referencia acumulado a lo largo de la vuelta: para pasar segundos de pérdida a metros de pista
  const NP = Math.min(track.xs.length, track.vref.length);
  const tCum = new Float64Array(NP + 1);
  for (let i = 0; i < NP; i++) tCum[i + 1] = tCum[i] + track.ds / Math.max(8, track.vref[i]);
  /** Metros por detrás de s que se recorren en `sec` segundos a ritmo de carrera. */
  function metersBack(s: number, sec: number): number {
    const Tl = tCum[NP];
    let tt = sec * (Tl / (sess.lapRefRace || Tl));
    const laps = Math.floor(tt / Tl);
    tt -= laps * Tl;
    const p = modL(s);
    const i = Math.min(NP - 1, Math.floor(p / track.ds));
    let target = tCum[i] - tt;
    if (target < 0) target += Tl;
    let lo = 0, hi = NP;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tCum[m] <= target) lo = m; else hi = m; }
    const sT = (lo + (target - tCum[lo]) / Math.max(1e-9, tCum[lo + 1] - tCum[lo])) * track.ds;
    return modL(p - sT) + laps * L;
  }
  /**
   * Fantasma de parada (carrera): dónde estaría ahora tu piloto si hubiera parado, es decir, la
   * pérdida en boxes convertida en metros por detrás de él, y la posición en la que saldría (la
   * misma cuenta que «Si para ahora» en el Muro).
   */
  type Ghost = { loss: number; pos: number; at: number };
  type IntervalRows = ReturnType<Session["intervals"]>;
  const ghosts = new Map<number, Ghost>();
  function updateGhosts(allRows?: IntervalRows) {
    ghosts.clear();
    if (!race || !started || sess.flag === "red" || sess.gridForm || sess.chequered) return;
    const rows = (allRows ?? sess.intervals()).filter((r) => r.car.loc !== "out" && r.car.loc !== "fin");
    for (const c of mine()) {
      if (c.loc !== "track" || !c.tyres) continue;
      const me = rows.find((r) => r.car === c);
      if (!me) continue;
      const loss = pitLoss(sess, c);
      const at = me.gap + loss;
      const pos = rows.filter((r) => r.car !== c && r.gap < at).length + 1;
      ghosts.set(c.id, { loss, pos, at });
    }
  }
  /** Libres y clasificación: va en vuelta rápida (lanzada o tanda larga), no de salida ni enfriando. */
  const hot = (c: Car) => c.loc === "track" && (c.run?.phase === "push" || c.run?.phase === "long");
  /** Coches lentos (no lanzados) a menos de 350 m por delante de uno de tus pilotos en vuelta lanzada. */
  function trafficIds(): Set<number> {
    const out = new Set<number>();
    if (race) return out;
    for (const c of mine()) {
      if (c.run?.phase !== "push" || c.loc !== "track") continue;
      for (const o of sess.cars) {
        if (o === c || o.loc !== "track" || hot(o)) continue;
        const d = modL(o.s - c.s);
        if (d > 0 && d < 350) out.add(o.id);
      }
    }
    return out;
  }
  /** Coche cuyos sectores se pintan en el mapa: el que sigues o, si no, tu piloto que lleva la vuelta más reciente. */
  function sectorCar(): Car | null {
    const s = selCar();
    if (s && s.loc !== "out") return s;
    return mine().filter((c) => c.loc === "track").sort((a, b) => (b.lapStart || 0) - (a.lapStart || 0))[0] ?? null;
  }
  const SEC_COL: Record<string, string> = { purple: "#b25cff", green: "#33e05f", yellow: "#ffd84a" };
  const sectorColor = (c: Car, j: number) => {
    const cur = c.secCur[j];
    const v = !isNaN(cur) ? cur : c.secLast[j];
    if (isNaN(v) || !isFinite(v)) return null;
    return { col: SEC_COL[tcls(v, c.secBest[j], sess.secBest[j])] ?? null, live: !isNaN(cur) };
  };
  /** Posiciones de los coches en el último dibujo del mapa (px del lienzo), para tocarlos. */
  let mapPts: { id: number; x: number; y: number }[] = [];
  /** Punto del trazado a la distancia s, con la dirección de marcha (px del lienzo); `side` lo aparta hacia el pit-lane. */
  const trackAt = (s: number, side = 0) => {
    const n = track.xs.length;
    const f = modL(s) / track.ds;
    const i = Math.min(n - 1, Math.floor(f)), j = (i + 1) % n, w = f - Math.floor(f);
    const k2 = (i + 3) % n;
    const x = mx(track.xs[i] + (track.xs[j] - track.xs[i]) * w), y = my(track.ys[i] + (track.ys[j] - track.ys[i]) * w);
    let dx = mx(track.xs[k2]) - mx(track.xs[i]), dy = my(track.ys[k2]) - my(track.ys[i]);
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    return { x: x - dy * side, y: y + dx * side, dx, dy };
  };
  /** Cuánto se engordan las líneas al acercar la cámara. */
  const zoomW = () => 1 + (camK - 1) * 0.4;
  const carXY = (s: number, pit: boolean, dpr: number) => {
    const p = trackAt(s, pit ? 8 * dpr * zoomW() : 0);
    return { x: p.x, y: p.y };
  };
  /** Recorre el trazado de un minisector (con el cierre de la vuelta en el último). */
  const msPath = (g: CanvasRenderingContext2D, m: (typeof track.ms)[number]) => {
    const i0 = Math.floor(m.s0 / track.ds), i1 = Math.min(track.xs.length - 1, Math.floor(m.s1 / track.ds));
    g.moveTo(mx(track.xs[i0]), my(track.ys[i0]));
    for (let i = i0 + 1; i <= i1 + 1 && i < track.xs.length; i++) g.lineTo(mx(track.xs[i]), my(track.ys[i]));
    if (m.i === track.ms.length - 1) g.lineTo(mx(track.xs[0]), my(track.ys[0]));
  };
  /** Raya corta perpendicular al trazado en la distancia s (salida, sectores). */
  const tick = (g: CanvasRenderingContext2D, s: number, len: number) => {
    const i = Math.min(track.xs.length - 2, Math.floor(modL(s) / track.ds));
    const x = mx(track.xs[i]), y = my(track.ys[i]);
    const dx = mx(track.xs[i + 1]) - x, dy = my(track.ys[i + 1]) - y, n = Math.hypot(dx, dy) || 1;
    g.beginPath(); g.moveTo(x - (dy / n) * len, y + (dx / n) * len); g.lineTo(x + (dy / n) * len, y - (dx / n) * len); g.stroke();
  };
  // --------------------------------------------- cámara que sigue
  // Acerca el mapa al coche que sigues (o a tu piloto en pista) y lo acompaña con suavidad.
  let camOn = false, camK = 1, camX = NaN, camY = NaN;
  const CAM_ZOOM = 3.4;
  function camTarget(): Car | null {
    const sel = selCar();
    const ok = (c: Car | null | undefined) => !!c && (c.loc === "track" || c.loc === "pit" || c.loc === "lane_out" || c.loc === "lane_in");
    if (ok(sel)) return sel;
    return mine().find((c) => ok(c)) ?? null;
  }
  function updateView(cv: HTMLCanvasElement) {
    const tgt = camOn ? camTarget() : null;
    const baseX = (cv.width / 2 - bOx) / bScale, baseY = (bOy - cv.height / 2) / bScale;
    let tx = baseX, ty = baseY, tk = 1;
    if (tgt) {
      const f = modL(tgt.s + (paused ? 0 : tgt.v * leftover)) / track.ds;
      const i = Math.min(track.xs.length - 1, Math.floor(f));
      tx = track.xs[i]; ty = track.ys[i]; tk = CAM_ZOOM;
    }
    if (isNaN(camX)) { camX = baseX; camY = baseY; }
    const a = reducedMotion() ? 1 : 0.18;
    camK += (tk - camK) * a;
    camX += (tx - camX) * a; camY += (ty - camY) * a;
    if (!tgt && Math.abs(camK - 1) < 0.01) { camK = 1; camX = baseX; camY = baseY; }
    mapScale = bScale * camK;
    mapOx = cv.width / 2 - camX * mapScale;
    mapOy = cv.height / 2 + camY * mapScale;
  }
  $("#camb").onclick = (e) => {
    e.stopPropagation();
    if (view3d && m3) {
      if ($("#campop").hidden) openCamPop(); else closeCamPop();
      return;
    }
    camOn = !camOn;
    cam3d("");
    if (camOn && !camTarget()) showToast("La cámara sigue a tu piloto cuando está en pista (o al coche que toques).", 3500, "Mapa");
    drawMap();
  };
  // gotas de lluvia sobre el mapa: posiciones relativas que caen con el tiempo real
  const drops = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6 }));
  let dropT = performance.now();
  function drawRain(g: CanvasRenderingContext2D, cv: HTMLCanvasElement, dpr: number) {
    const now = performance.now(), dtR = Math.min(0.1, (now - dropT) / 1000);
    dropT = now;
    if (rainNow < 0.3 || reducedMotion()) return;
    const n = Math.min(drops.length, Math.round(18 + rainNow * 10));
    const wn = windNow(sess.weather);
    const tilt = Math.max(-0.6, Math.min(0.6, (Math.cos(wn.dir) * wn.speed) / 60));
    g.save();
    g.strokeStyle = "rgba(185, 210, 255, .42)"; g.lineWidth = 1.1 * dpr; g.lineCap = "round";
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      if (!paused) { d.y += d.v * dtR * 1.4; d.x += tilt * dtR * 0.5; }
      if (d.y > 1) { d.y -= 1; d.x = Math.random(); }
      d.x = ((d.x % 1) + 1) % 1;
      const x = d.x * cv.width, y = d.y * cv.height, l = 9 * dpr;
      g.moveTo(x, y); g.lineTo(x + tilt * l, y + l);
    }
    g.stroke();
    g.restore();
  }
  /** Pit-lane: línea paralela al trazado desde la entrada hasta la salida. */
  function drawPitLane(g: CanvasRenderingContext2D, dpr: number) {
    const ent = track.pit.entry, ex = track.pit.exit + track.length;
    const side = 8 * dpr * zoomW();
    g.save();
    g.strokeStyle = "rgba(160, 166, 178, .55)"; g.lineWidth = 2.2 * dpr * zoomW();
    g.beginPath();
    for (let s = ent, k = 0; s <= ex; s += track.ds * 2, k++) { const p = trackAt(s, side); if (k) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }
    g.stroke();
    g.restore();
  }
  /** Coche: flecha con el color del equipo hacia donde va y, si va rápido, una estela corta detrás. */
  function drawCar(g: CanvasRenderingContext2D, c: Car, s: number, pit: boolean, r: number, dpr: number) {
    const side = pit ? 8 * dpr * zoomW() : 0;
    const p = trackAt(s, side);
    if (!pit && c.v > 35 && !reducedMotion()) {
      const len = Math.min(140, c.v * 0.9) * (camK > 1.5 ? 0.6 : 1.4);
      const t = trackAt(s - len, side);
      const grad = g.createLinearGradient(t.x, t.y, p.x, p.y);
      grad.addColorStop(0, c.team.color + "00"); grad.addColorStop(1, c.team.color + "aa");
      g.strokeStyle = grad; g.lineWidth = r * 0.95; g.lineCap = "round";
      g.beginPath();
      for (let d = len, k = 0; d >= 0; d -= track.ds * 2, k++) { const q = trackAt(s - d, side); if (k) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    const { dx, dy } = p;
    g.beginPath();
    g.moveTo(p.x + dx * r * 1.55, p.y + dy * r * 1.55);
    g.lineTo(p.x - dx * r * 0.9 - dy * r * 1.05, p.y - dy * r * 0.9 + dx * r * 1.05);
    g.lineTo(p.x - dx * r * 0.45, p.y - dy * r * 0.45);
    g.lineTo(p.x - dx * r * 0.9 + dy * r * 1.05, p.y - dy * r * 0.9 - dx * r * 1.05);
    g.closePath();
    g.fillStyle = c.team.color; g.fill();
    g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 0.9 * dpr; g.stroke();
    return p;
  }

  function drawMap() {
    const cv = $<HTMLCanvasElement>("#map");
    if (!cv || wide || cv.width < 20 || cv.height < 20) return;
    const g = cv.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    g.clearRect(0, 0, cv.width, cv.height);
    updateRainLayer(cv);
    updateView(cv);
    const zw = zoomW();
    const night = lightAt(sess.weather.clock) === "noche";
    if (rainLayerOn) {
      // la capa está calculada para la vista base: se amplía con la misma cámara que el trazado
      const k = mapScale / bScale;
      g.save();
      g.setTransform(k, 0, 0, k, mapOx - bOx * k, mapOy - bOy * k);
      g.imageSmoothingEnabled = true; g.drawImage(rainLayer, 0, 0, cv.width, cv.height);
      g.restore();
    }
    const sc = sectorCar();
    const secCols = sc ? [0, 1, 2].map((j) => { const c = sectorColor(sc, j); return c?.col ? `${c.col}${c.live ? "1" : "0"}` : ""; }).join("|") : "";
    let waterHash = 0;
    for (let i = 0; i < sess.water.length; i++) {
      const wb = sess.water[i] > 0.05 ? Math.min(20, Math.round(sess.water[i] * 10)) : 0;
      waterHash = (Math.imul(waterHash, 31) + wb) | 0;
    }
    const bgKey = `${cv.width}x${cv.height}|${mapScale.toFixed(3)}|${mapOx.toFixed(1)}|${mapOy.toFixed(1)}|${night ? 1 : 0}|${sess.aidShort ?? ""}|${secCols}|${waterHash}`;
    if (mapBgKey !== bgKey) {
      mapBgKey = bgKey;
      if (mapBgCv.width !== cv.width || mapBgCv.height !== cv.height) {
        mapBgCv.width = cv.width; mapBgCv.height = cv.height;
      }
      const bg = mapBgCv.getContext("2d")!;
      bg.clearRect(0, 0, mapBgCv.width, mapBgCv.height);
      bg.lineCap = "round"; bg.lineJoin = "round";
      drawPitLane(bg, dpr);
      // zonas de modo adelantamiento: línea discontinua por fuera del trazado
      bg.save();
      bg.strokeStyle = "rgba(255,255,255,.75)"; bg.lineWidth = 1.3 * dpr; bg.setLineDash([3 * dpr, 3 * dpr]);
      for (const m of track.ms) {
        if (!m.drs || !sess.aidShort) continue;
        const i0 = Math.floor(m.s0 / track.ds), i1 = Math.min(track.xs.length - 2, Math.floor(m.s1 / track.ds));
        bg.beginPath();
        for (let i = i0; i <= i1; i++) {
          const x = mx(track.xs[i]), y = my(track.ys[i]);
          const dx = mx(track.xs[i + 1]) - x, dy = my(track.ys[i + 1]) - y, n = Math.hypot(dx, dy) || 1;
          const ox = x - (dy / n) * 6 * dpr, oy = y + (dx / n) * 6 * dpr;
          if (i === i0) bg.moveTo(ox, oy); else bg.lineTo(ox, oy);
        }
        bg.stroke();
      }
      bg.restore();
      // de noche, el circuito iluminado por los focos: un halo cálido alrededor del asfalto
      if (night) {
        bg.save();
        bg.strokeStyle = "rgba(255, 236, 190, .16)"; bg.lineWidth = 13 * dpr * zw;
        bg.shadowColor = "rgba(255, 230, 170, .55)"; bg.shadowBlur = 14 * dpr;
        bg.beginPath(); for (const m of track.ms) msPath(bg, m); bg.stroke();
        bg.restore();
      }
      for (const m of track.ms) {
        const w = sess.water[m.i];
        bg.strokeStyle = w > 0.05 ? `rgba(70,150,240,${Math.min(1, 0.55 + w * 0.45)})` : night ? "#8c919b" : MAP.track;
        bg.lineWidth = 5 * dpr * zw;
        bg.beginPath(); msPath(bg, m); bg.stroke();
        // asfalto mojado: un brillo fino encima
        if (w > 0.2) { bg.strokeStyle = `rgba(220,235,255,${Math.min(0.45, 0.12 + w * 0.15)})`; bg.lineWidth = 1.3 * dpr * zw; bg.beginPath(); msPath(bg, m); bg.stroke(); }
      }
      // frenadas donde se adelanta (cuanto más fácil, más intenso)
      for (const m of track.ms) {
        if (m.overtake < 0.15) continue;
        bg.strokeStyle = `rgba(255,150,40,${Math.min(1, 0.45 + m.overtake)})`; bg.lineWidth = 5 * dpr * zw;
        bg.beginPath(); msPath(bg, m); bg.stroke();
      }
      // sectores del coche que sigues (o de tu piloto): morado, verde o amarillo, como los parciales
      if (sc) {
        for (const m of track.ms) {
          const col = sectorColor(sc, m.sector);
          if (!col?.col) continue;
          bg.globalAlpha = col.live ? 1 : 0.55;
          bg.strokeStyle = col.col; bg.lineWidth = 1.8 * dpr * zw;
          bg.beginPath(); msPath(bg, m); bg.stroke();
        }
        bg.globalAlpha = 1;
      }
      bg.strokeStyle = MAP.label; bg.lineWidth = 2 * dpr;
      tick(bg, 0, 6 * dpr);
      bg.lineWidth = 1.2 * dpr;
      for (const j of [1, 2]) tick(bg, track.ms[sess.secStart[j]]?.s0 ?? 0, 5 * dpr);
    }
    g.drawImage(mapBgCv, 0, 0);
    const traffic = trafficIds();
    const sel = selCar();
    // orden de dibujo: los que no van lanzados debajo, luego el resto, tus pilotos y el seguido encima
    const rank = (c: Car) => (c === sel ? 3 : c.player ? 2 : race || hot(c) ? 1 : 0);
    const cars = sess.cars.filter((c) => c.loc === "track" || c.loc === "pit").sort((a, b) => rank(a) - rank(b));
    const pts: typeof mapPts = [];
    g.font = `900 ${9 * dpr}px "Titillium Web", sans-serif`;
    for (const c of cars) {
      const s = c.s + (paused ? 0 : c.v * leftover);
      const slow = !race && !c.player && c !== sel && !hot(c);
      const r = (c.player || c === sel ? 5 : slow ? 2.8 : 3.6) * dpr * (camK > 1.5 ? 1.35 : 1);
      g.globalAlpha = slow ? 0.45 : 1;
      const { x, y } = drawCar(g, c, s, c.loc === "pit", r, dpr);
      g.globalAlpha = 1;
      pts.push({ id: c.id, x, y });
      if (traffic.has(c.id)) { g.strokeStyle = "#ffd84a"; g.lineWidth = 1.6 * dpr; g.beginPath(); g.arc(x, y, r + 2.5 * dpr, 0, 7); g.stroke(); }
      if (c.player || c === sel) {
        g.strokeStyle = c === sel ? "#ffd84a" : MAP.label; g.lineWidth = (c === sel ? 2 : 1.5) * dpr;
        g.beginPath(); g.arc(x, y, r + 2.2 * dpr, 0, 7); g.stroke();
        g.fillStyle = c === sel ? "#ffd84a" : MAP.label;
        g.fillText(c.d.abrev, x + 7 * dpr, y - 6 * dpr);
      } else if (camK > 1.8) {
        // con la cámara cerca se lee quién es cada uno
        g.fillStyle = "rgba(255,255,255,.85)";
        g.fillText(c.d.abrev, x + 6 * dpr, y - 5 * dpr);
      }
    }
    mapPts = pts;
    // fantasmas de parada: círculo discontinuo con la posición de salida (si los dos caen juntos,
    // la etiqueta del segundo va encima para que no se pisen)
    const labels: { x: number; y: number }[] = [];
    for (const c of mine()) {
      const gh = ghosts.get(c.id);
      if (!gh) continue;
      const sNow = c.s + (paused ? 0 : c.v * leftover);
      const { x, y } = carXY(sNow - metersBack(sNow, gh.loss), false, dpr);
      g.save();
      g.setLineDash([2.5 * dpr, 2 * dpr]);
      g.strokeStyle = c.team.color; g.lineWidth = 2 * dpr;
      g.fillStyle = "rgba(0,0,0,.55)";
      g.beginPath(); g.arc(x, y, 5.5 * dpr, 0, 7); g.fill(); g.stroke();
      g.restore();
      const t = `${c.d.abrev} P${gh.pos}`;
      g.font = `900 ${8.5 * dpr}px "Titillium Web", sans-serif`;
      const tw = g.measureText(t).width;
      let ly = y + 2 * dpr;
      while (labels.some((l) => Math.abs(l.x - x) < tw + 8 * dpr && Math.abs(l.y - ly) < 11 * dpr)) ly -= 12 * dpr;
      labels.push({ x, y: ly });
      g.fillStyle = "rgba(0,0,0,.75)"; g.fillRect(x + 6 * dpr, ly, tw + 4 * dpr, 10 * dpr);
      g.fillStyle = "#fff"; g.fillText(t, x + 8 * dpr, ly + 8 * dpr);
    }
    drawRain(g, cv, dpr);
  }
  $<HTMLCanvasElement>("#map").addEventListener("click", (e) => {
    const cv = e.currentTarget as HTMLCanvasElement;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * (cv.width / r.width), y = (e.clientY - r.top) * (cv.height / r.height);
    const dpr = window.devicePixelRatio || 1;
    let best: number | null = null, bd = (20 * dpr) ** 2;
    for (const p of mapPts) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p.id; } }
    if (best === null) { if (selId !== null) select(null); } else select(best);
  });

  // ---------------------------------------------------- franja de huecos (carrera)
  // Toda la parrilla en una vuelta, el líder a la izquierda: se ven los huecos libres y dónde
  // caería tu piloto si parase ahora (círculo discontinuo con la posición de salida).
  // En carrera hay dos: una línea fina bajo el mapa, sin rótulos, y la completa en el Muro.
  type StripPts = { id: number; x: number }[];
  const stripPts = new WeakMap<HTMLCanvasElement, StripPts>();
  /**
   * Libres y clasificación: los coches en pista alrededor de tu piloto (o del que sigues), en segundos de vuelta,
   * para encontrar huecos limpios. Delante a la derecha, detrás a la izquierda; con el circuito dando la vuelta entera.
   */
  function drawPosStrip(g: CanvasRenderingContext2D, W: number, H: number): StripPts {
    const sel = selCar();
    const ref = (sel && sel.loc === "track" ? sel : null) ?? mine().find((c) => c.loc === "track") ?? null;
    const lap = sess.lapRefRace || 90, L = track.length;
    const pad = 6, y0 = 4, y1 = 14, cx = W / 2;
    const X = (dt: number) => cx + (dt / lap) * (W - 2 * pad);
    g.fillStyle = "#15171b"; g.fillRect(0, y0 - 2, W, y1 - y0 + 4);
    g.strokeStyle = "#2c3038"; g.lineWidth = 1;
    for (let t = -Math.floor(lap / 20) * 10; t <= lap / 2; t += 10) { if (!t) continue; const x = Math.round(X(t)) + 0.5; g.beginPath(); g.moveTo(x, y0 - 2); g.lineTo(x, y1 + 2); g.stroke(); }
    // sin coche tuyo en pista, el centro es la salida del pit-lane: para elegir cuándo salir con la pista libre
    const refS = ref ? ref.s : track.pit.exit;
    const pts: StripPts = [];
    const mio = (c: Car, x: number) => { g.fillStyle = c === sel ? "#ffd84a" : "#fff"; g.fillRect(x - 2, 0, 4, H); g.fillStyle = c.team.color; g.fillRect(x - 1, 1, 2, H - 2); };
    for (const c of sess.cars) {
      if (c.loc !== "track" || c === ref) continue;
      let d = (((c.s - refS) / L) % 1 + 1) % 1; if (d >= 0.5) d -= 1;
      const x = X(d * lap);
      pts.push({ id: c.id, x });
      if (c.player || c === sel) { mio(c, x); continue; }
      g.globalAlpha = hot(c) ? 1 : 0.38;
      g.fillStyle = c.team.color; g.fillRect(x - 1.25, y0, 2.5, y1 - y0);
      g.globalAlpha = 1;
    }
    if (ref) { mio(ref, cx); pts.push({ id: ref.id, x: cx }); }
    else { g.save(); g.setLineDash([2, 2]); g.strokeStyle = "#ffd84a"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke(); g.restore(); }
    return pts;
  }
  function drawStrip(id: "gapstrip" | "gapline" = "gapstrip", allRows?: IntervalRows) {
    const fina = id === "gapline";
    const cv = fina ? gaplineCv : (document.getElementById(id) as HTMLCanvasElement | null);
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const W = fina ? gaplineW : cv.clientWidth, H = fina ? 18 : 34;
    if (W < 20) return; // oculta (torre o mapa ampliados)
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = H * dpr; }
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!race) { stripPts.set(cv, drawPosStrip(g, W, H)); return; }
    const rows = (allRows ?? sess.intervals()).filter((r) => r.car.loc !== "out" && r.car.loc !== "fin");
    const lead = rows[0]?.car;
    // la vuelta de referencia: la última normal del líder (tras una bandera roja, la que acaba nada más salir de la
    // parrilla dura unos segundos y repartía a toda la parrilla, que va junta, por toda la franja)
    const ref = sess.lapRefRace || 90;
    let lap = ref;
    if (lead) for (let i = lead.lapTimes.length - 1; i >= 0; i--) { const t = lead.lapTimes[i]; if (t > 0.85 * ref && t < 1.6 * ref) { lap = t; break; } }
    const pad = 6, y0 = fina ? 4 : 11, y1 = fina ? 14 : 23;
    const X = (t: number) => pad + ((((t % lap) + lap) % lap) / lap) * (W - 2 * pad);
    g.fillStyle = "#15171b"; g.fillRect(0, y0 - 2, W, y1 - y0 + 4);
    g.strokeStyle = "#2c3038"; g.lineWidth = 1;
    for (let t = 10; t < lap; t += 10) { const x = Math.round(X(t)) + 0.5; g.beginPath(); g.moveTo(x, y0 - 2); g.lineTo(x, y1 + 2); g.stroke(); }
    const sel = selCar();
    const pts: StripPts = [];
    const ordered = [...rows].sort((a, b) => Number(a.car.player || a.car === sel) - Number(b.car.player || b.car === sel));
    // etiquetas sin pisarse: si caen juntas, la siguiente se corre a la derecha
    const place = (used: number[], x: number, w: number) => {
      let lx = Math.max(w / 2, Math.min(W - w / 2, x));
      while (used.some((u) => Math.abs(u - lx) < w)) lx += w;
      if (lx > W - w / 2) { lx = Math.max(w / 2, Math.min(W - w / 2, x)); while (used.some((u) => Math.abs(u - lx) < w)) lx -= w; }
      used.push(lx);
      return lx;
    };
    const bottom: number[] = [], top: number[] = [];
    g.font = `900 9px "Titillium Web", sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic";
    for (const { car: c, gap } of ordered) {
      if (!isFinite(gap)) continue;
      const x = X(c === lead ? 0 : gap);
      pts.push({ id: c.id, x });
      const big = c.player || c === sel;
      g.globalAlpha = c.loc === "track" || big ? 1 : 0.45;
      g.fillStyle = c.team.color;
      g.fillRect(x - (big ? 2 : 1), big ? y0 - 3 : y0, big ? 4 : 2.5, big ? y1 - y0 + 6 : y1 - y0);
      g.globalAlpha = 1;
      if (fina && big) { g.fillStyle = c === sel ? "#ffd84a" : "#fff"; g.fillRect(x - 2, 0, 4, H); g.fillStyle = c.team.color; g.fillRect(x - 1, 1, 2, H - 2); }
      else if (big) { g.fillStyle = c === sel ? "#ffd84a" : "#fff"; g.fillText(c.d.abrev, place(bottom, x, 22), H - 1); }
    }
    stripPts.set(cv, pts);
    for (const c of mine()) {
      const gh = ghosts.get(c.id);
      if (!gh) continue;
      const x = X(gh.at);
      g.save(); g.setLineDash([2, 2]); g.strokeStyle = c.team.color; g.lineWidth = 1.6;
      g.beginPath(); g.arc(x, (y0 + y1) / 2, fina ? 5 : 4.5, 0, 7); g.stroke(); g.restore();
      if (fina) continue;
      g.fillStyle = "#fff"; g.font = `900 8.5px "Titillium Web", sans-serif`;
      g.fillText(`${c.d.abrev} P${gh.pos}`, place(top, x, 40), 8);
    }
  }
  app.addEventListener("click", (e) => {
    const cv = (e.target as HTMLElement | null)?.closest?.<HTMLCanvasElement>("#gapstrip, #gapline");
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    let best: number | null = null, bd = 10;
    for (const p of stripPts.get(cv) ?? []) { const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = p.id; } }
    if (best !== null) select(best);
  });

  // ------------------------------------------------- rótulo del coche que sigues
  function renderSel() {
    const el = document.getElementById("selchip");
    if (!el) return;
    const c = selCar();
    if (!c) { if (el.innerHTML) { el.innerHTML = ""; el.classList.remove("on"); } return; }
    const ord = sess.order();
    const pos = ord.indexOf(c) + 1;
    const fase = race || c.loc === "track" && !c.run ? "" : ` <small>${phaseName(c)}</small>`;
    el.classList.add("on");
    setHtml(el, `<span class="hp${pos === 1 ? " p1" : ""}">${pos}</span><i class="hc" style="background:${c.team.color}"></i><span class="hn">${esc(c.d.abrev)}${c.tyres && tyreSeen(c) ? tyreHtml(c.tyres.c) : ""}${fase}</span>`);
  }
  $("#selchip").onclick = () => {
    // el siguiente de tus pilotos que siga en pista; después del último, deja de seguir
    const own = mine().filter((c) => c.loc !== "out" && !c.eliminated), k = own.findIndex((c) => c.id === selId);
    select(own.length > 1 || k < 0 ? own[k + 1]?.id ?? null : null);
  };

  // --------------------------------------------------------------- torre
  const towerEl = $("#tower");
  towerEl.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest(".th button, .tc-pie button") as HTMLButtonElement | null;
    if (!b) {
      // tocar una fila: seguir a ese coche en el mapa
      const row = (e.target as HTMLElement).closest("[data-id]") as HTMLElement | null;
      if (row) select(Number(row.dataset.id));
      return;
    }
    if (b.dataset.w) { towerTops = new Map(); wide = !wide; mainEl!.classList.toggle("wide", wide); if (!wide) requestAnimationFrame(() => sizeMap()); }
    else { const order: TowerMode[] = ["int", "gap", "last", "tyre"]; mode = order[(order.indexOf(mode) + 1) % order.length]; }
    renderTower();
  });
  /** Al final de la fila: «P» si el coche está en boxes (garaje o pit-lane), una marca verde si está en pista. */
  function whereCell(c: Car): string {
    if (c.loc === "fin") return `<span class="lc chq" title="Ha visto la bandera a cuadros"></span>`;
    if (c.loc === "out") return `<span class="lc"></span>`;
    return c.loc === "track" ? `<span class="lc trk" title="En pista"></span>` : `<span class="lc pit" title="En boxes">P</span>`;
  }
  function statusFlag(c: Car): string {
    if (c.loc === "out") return `<span class="flag outl">OUT</span>`;
    if (c.loc === "pit" || c.loc === "lane_in" || c.loc === "lane_out") return `<span class="flag pit">PIT</span>`;
    if (!race && c.loc === "garage") return "";
    if (!race && c.run?.phase === "out") return `<span class="flag outl">OUT LAP</span>`;
    if (!race && c.run?.phase === "push" && c.loc === "track" && c.lapStart > 0) {
      // en vuelta lanzada: el color es el de su último parcial (morado, verde o amarillo)
      let k = "";
      for (let j = 0; j < 3; j++) if (!isNaN(c.secCur[j])) k = tcls(c.secCur[j], c.secBest[j], sess.secBest[j]);
      return `<span class="flag vl ${c.lapValid ? k : "bad"}" title="En vuelta lanzada: tócalo para ver su vuelta en el mapa">▶</span>`;
    }
    if (race && c.servePen) {
      const lbl = c.servePen.kind === "dt" ? "DT" : "SG 10s";
      return `<span class="flag pen" title="${c.servePen.kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"} pendiente (${c.servePen.lapsLeft} v en verde)">${lbl}</span>`;
    }
    if (race && c.penS) return `<span class="flag pen" title="Sanción pendiente: se cumple en la próxima parada o se suma al final">+${c.penS}s</span>`;
    if (c.drs) return `<span class="flag mo">${sess.aidShort ?? ""}</span>`;
    return "";
  }
  /** Libres y clasificación, en la torre comprimida: lanzada (con el color de su último parcial), saliendo o en boxes. */
  function marcaSesion(c: Car): string {
    if (c.loc === "out") return `<span class="marca">OUT</span>`;
    if (c.eliminated) return `<span class="marca"></span>`;
    if (c.loc !== "track") return `<span class="marca" title="En boxes">P</span>`;
    if (c.run?.phase !== "push" || !(c.lapStart > 0)) return `<span class="marca"></span>`;
    let k = "purple";
    for (let j = 0; j < 3; j++) if (!isNaN(c.secCur[j])) k = tcls(c.secCur[j], c.secBest[j], sess.secBest[j]);
    return `<span class="marca ${c.lapValid ? k : "redt"}" title="En vuelta lanzada">▶</span>`;
  }
  /** Color de un tiempo como en la tele: morado = mejor de la sesión, verde = mejor personal, amarillo = más lento. */
  const tcls = (t: number, own: number, all: number) => (!isFinite(t) ? "" : t <= all + 1e-6 ? "purple" : t <= own + 1e-6 ? "green" : "yellow");
  function sectorCells(c: Car) {
    if (c.loc === "out") return [0, 1, 2].map(() => `<span class="s mono dim"></span>`).join("");
    return [0, 1, 2].map((j) => {
      const cur = c.secCur[j];
      if (!isNaN(cur)) return `<span class="s mono ${tcls(cur, c.secBest[j], sess.secBest[j])}">${cur.toFixed(1)}</span>`;
      const last = c.secLast[j];
      return `<span class="s mono ${tcls(last, c.secBest[j], sess.secBest[j])}" style="opacity:.75">${isNaN(last) ? "" : last.toFixed(1)}</span>`;
    }).join("");
  }
  function lastLap(c: Car) {
    const t = c.lapTimes[c.lapTimes.length - 1];
    if (!t) return `<span class="dim">—</span>`;
    if (c.loc === "out") return `<span class="dim">${fmtLap(t)}</span>`;
    if (!race && !c.lastLapValid) return `<span class="dim" style="text-decoration:line-through">${fmtLap(t)}</span>`;
    return `<span class="${t <= sess.bestLap + 1e-6 ? "purple" : t <= c.best + 1e-6 ? "green" : ""}">${fmtLap(t)}</span>`;
  }
  /**
   * Tendencia de un hueco: se compara con el de hace unos segundos de carrera. `good` es el signo del
   * cambio que te conviene (-1: que baje, con el de delante; +1: que suba, con el de atrás). El color se
   * mantiene hasta que la tendencia cambia de verdad, para que no parpadee.
   */
  const trends = new Map<number, { rival: number | undefined; ref: number; t: number; cls: string }>();
  function gapTrend(key: number, rival: number | undefined, gap: number, good: number): string {
    let st = trends.get(key);
    if (!st || st.rival !== rival || !isFinite(gap) || !isFinite(st.ref)) { st = { rival, ref: gap, t: sess.t, cls: "" }; trends.set(key, st); return "flat"; }
    if (sess.t - st.t >= 4) {
      const d = (gap - st.ref) * good;
      if (d > 0.04) st.cls = "gain"; else if (d < -0.04) st.cls = "gold";
      st.ref = gap; st.t = sess.t;
    }
    return st.cls || "flat";
  }
  function renderTower(allRows?: IntervalRows) {
    const rows = allRows ?? sess.intervals();
    const part = sess.parts[sess.part];
    const sessBest = Math.min(...sess.cars.map((c) => (quali ? c.bestByPart[sess.part] ?? Infinity : c.best)));
    const names = race ? { int: "Intervalo", gap: "Líder", last: "Última", tyre: "Neumático" } : { int: "Tiempo", gap: "Dif.", last: "Última", tyre: "Neumático" };
    let head = "";
    if (race) head = `V${Math.min(sess.laps, sess.leaderLap + 1)}/${sess.laps}`; // corto: el contador grande ya está arriba
    else if (quali) head = `${part?.name ?? ""}`;
    else head = SESSION_NAMES[kind];
    // tema limpio, modo Neumático: sin pastilla; la ruedita enseña la vida que le queda (aro que se vacía) y
    // las vueltas se colorean solo en los extremos: verde recién puesto, naranja al final, rojo pasado el límite
    const tyreLaps = (c: Car) => { const v = tyreVida(c); return `<small class="tv ${v.cls}" title="${v.tip}">${c.tyres!.laps}</small>`; };
    const tyreRing = (c: Car) => { const t = c.tyres!, v = tyreVida(c); return `<span class="tyre tw" style="--tc:${COMPOUNDS[t.c].color};--v:${Math.round(v.frac * 100)}%" title="${v.tip}">${t.c}</span>`; };
    // neumático actual como en la tele: pastilla con el compuesto y las vueltas que lleva
    const tyreNow = (c: Car) => (c.tyres && tyreSeen(c) && (race || c.loc !== "garage") ? tyreLaps(c) : "");
    let html = `<div class="th"><span class="tab">${head}</span><span class="grow"></span>${wide ? "" : `<button>${names[mode]}</button>`}<button data-w="1">${wide ? "⤡ Mapa" : "⤢"}</button></div>`;
    if (wide) html += race
      ? `<div class="trh"><span class="p"></span><span class="n">Piloto</span><span class="w">Int.</span><span class="w">Líder</span><span class="l">Última</span><span class="s">S1</span><span class="s">S2</span><span class="s">S3</span><span class="t">Neu</span><span class="k">P</span></div>`
      : `<div class="trh"><span class="p"></span><span class="n">Piloto</span><span class="l">Mejor</span><span class="w">Dif.</span><span class="l">Última</span><span class="s">S1</span><span class="s">S2</span><span class="s">S3</span><span class="t">Neu</span><span class="k">V</span></div>`;
    const cutAt = quali && part?.advance ? part.advance : -1;
    // la torre comprimida (dos columnas con lo que te interesa); ampliada, la tabla de siempre
    const corta = !wide;
    const filas: string[] = [];
    // carrera: posiciones ganadas o perdidas desde la parrilla
    const gridPos = new Map<number, number>(race && started ? (sess.lapOrder[0] ?? []).map((id, k) => [id, k + 1] as [number, number]) : []);
    rows.forEach(({ car: c, gap, interval, lapsDown }, i) => {
      if (i === cutAt) html += `<div class="cut"></div>`;
      const seen = !!c.tyres && tyreSeen(c) && (race || c.loc !== "garage");
      const tyre = seen ? ((mode === "tyre" || wide) ? tyreRing(c) : tyreHtml(c.tyres!.c)) : "";
      // pelea: a menos de un segundo del de delante, los dos en pista y en la misma vuelta
      const prev = rows[i - 1];
      const fight = race && started && prev && c.loc === "track" && prev.car.loc === "track" && prev.lapsDown === lapsDown && interval > 0 && interval < 1;
      const cls = `tr${i === 0 ? " lead" : ""}${cutAt >= 0 && i >= cutAt ? " elim" : ""}${c.player ? " me" : ""}${c.loc === "out" || c.eliminated ? " out" : ""}${wide ? " wide" : ""}${fight ? " fight" : ""}${c.id === selId ? " sel" : ""}`;
      const gp = gridPos.get(c.id);
      const dl = gp && c.loc !== "out" && gp !== i + 1 ? `<span class="dl ${gp > i + 1 ? "upp" : "dn"}" title="Desde la parrilla (P${gp})">${gp > i + 1 ? "▲" : "▼"}${Math.abs(gp - i - 1)}</span>` : wide ? `<span class="dl"></span>` : ""; // en la tabla ancha siempre ocupa su sitio
      const pre = `<span class="p">${i + 1}</span><span class="c" style="background:${c.team.color}"></span><span class="body"><span class="n">${c.d.abrev}</span>${dl}${statusFlag(c)}`;
      if (wide) {
        let cells = "";
        if (race) {
          const iv = c.loc === "out" ? "OUT" : i === 0 ? "—" : lapsDown > 0 ? `+${lapsDown}V` : `+${Math.max(0, interval).toFixed(1)}`;
          const gp = c.loc === "out" || i === 0 ? "" : lapsDown > 0 ? `+${lapsDown}V` : `+${Math.max(0, gap).toFixed(1)}`;
          cells = `<span class="w mono">${iv}</span><span class="w mono">${gp}</span><span class="l mono">${lastLap(c)}</span>${sectorCells(c)}<span class="t">${tyre}${seen ? tyreLaps(c) : `<span class="small mono">${c.tyres ? c.tyres.laps : ""}</span>`}</span><span class="k mono">${c.stops}</span>`;
        } else {
          const b = quali ? c.bestByPart[c.eliminated ? c.elimPart! : sess.part] : c.best;
          const has = b !== undefined && isFinite(b);
          cells = `<span class="l mono ${has && b === sessBest ? "purple" : ""}">${has ? fmtLap(b) : "—"}</span><span class="w mono">${has && i > 0 && isFinite(gap) ? `+${gap.toFixed(3)}` : ""}</span><span class="l mono">${lastLap(c)}</span>${sectorCells(c)}<span class="t">${tyre}${seen ? tyreLaps(c) : `<span class="small mono">${c.tyres ? c.tyres.laps : ""}</span>`}</span><span class="k mono">${c.sessionLaps}</span>`;
        }
        html += `<div class="${cls}" data-id="${c.id}">${pre}${cells}</span>${whereCell(c)}</div>`;
        return;
      }
      let g = "";
      if (mode === "last") g = lastLap(c);
      else if (race) {
        if (c.loc === "out") g = "OUT";
        else if (mode === "tyre") g = tyreNow(c);
        else if (i === 0) g = c.loc === "fin" ? "🏁" : "líder";
        else if (lapsDown > 0) g = `+${lapsDown} V`;
        else g = `+${Math.max(0, mode === "int" ? interval : gap).toFixed(1)}`;
      } else {
        const b = quali ? c.bestByPart[c.eliminated ? c.elimPart! : sess.part] : c.best;
        if (mode === "tyre") g = tyreNow(c);
        else if (b === undefined || !isFinite(b)) g = c.eliminated ? "" : "—";
        else if (mode === "gap" && i > 0 && isFinite(gap)) g = `+${gap.toFixed(3)}`;
        else g = `<span class="${b === sessBest ? "purple" : ""}">${fmtLap(b)}</span>`;
        if (c.eliminated) g = `<span class="dim">${g}</span>`;
      }
      if (corta) {
        // libres y clasificación: el neumático con el que hizo su tiempo
        const bt = race || mode === "tyre" ? null : quali ? c.bestTyreByPart[c.eliminated ? c.elimPart! : sess.part] : c.bestTyre;
        const marca = race ? statusFlag(c) || dl : marcaSesion(c);
        filas.push(`<div class="fila${i === 0 ? " p1" : ""}${c.player ? " me" : ""}${c.id === selId ? " sel" : ""}${c.loc === "out" || c.eliminated ? " out" : ""}${fight ? " pelea" : ""}" data-id="${c.id}"><i>${i + 1}</i><u style="background:${c.team.color}"></u><b>${c.d.abrev}</b>${marca}<span class="g">${g.replace(/^\+/, "")}</span>${race || mode === "tyre" ? tyre : bt ? tyreHtml(bt) : `<span class="tyre nada"></span>`}</div>`);
      }
    });
    if (corta) html = torreCorta(rows.map((x) => x.car), filas, names[mode], cutAt);
    if (_htmlCache.get(towerEl) === html) return;
    _htmlCache.set(towerEl, html);
    towerEl.innerHTML = html;
    animateTower();
  }
  /** Torre comprimida: dos columnas con las filas elegidas, una línea fina donde se salta puestos y los botones en el último hueco. */
  function torreCorta(cars: Car[], filas: string[], modo: string, corte: number): string {
    const n = filasQueCaben(sessH || sessEl.clientHeight, mine().filter((c) => c.loc !== "out" && c.loc !== "fin" && !c.eliminated).length);
    const vivos = cars.filter((c) => c.loc !== "out").length;
    const clave = cars.flatMap((c, k) => ((c.player && c.loc !== "out") || c.id === selId ? [k + 1] : []));
    // en Q1 y Q2, siempre los dos que están a cada lado del corte
    const hayCorte = corte > 0 && corte < cars.length;
    if (hayCorte) clave.push(corte, corte + 1);
    const ver = filasTorre(clave, Math.max(vivos, Math.min(n, cars.length)), n);
    const celdas = ver.map((p, k) => {
      const a = k ? ver[k - 1] + 1 : 1, b = p - 1;
      const raya = hayCorte && p === corte + 1 ? `<div class="corte">corte · pasan ${corte}</div>` : "";
      return `${a <= b ? `<div class="salto">${a === b ? a : `${a} – ${b}`}</div>` : ""}${raya}${filas[p - 1]}`;
    });
    const izq = Math.ceil((celdas.length + 1) / 2);
    const pie = `<div class="tc-pie"><button title="Cambia lo que enseña la torre">${modo}</button><button data-w="1" title="Ver los ${cars.length} pilotos con todos los tiempos" aria-label="Ampliar la torre"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M9.500 2H14v4.500M14 2 9 7M6.500 14H2V9.500M2 14l5-5" fill="none" stroke="currentColor" stroke-width="1.800"/></svg></button></div>`;
    return `<div class="tc"><div>${celdas.slice(0, izq).join("")}</div><div>${celdas.slice(izq).join("")}${pie}</div></div>`;
  }
  // Torre animada (técnica FLIP): se mide dónde estaba cada fila antes de redibujar y, si ha
  // cambiado de puesto, se coloca donde estaba y se desliza a su sitio, con un destello verde si
  // gana posiciones y rojo si las pierde. Mientras se desliza no se redibuja (medio segundo).
  let towerTops = new Map<number, { x: number; y: number; p: number }>();
  let towerKey = "";
  let towerAnimUntil = 0;
  function animateTower() {
    const nodes = towerEl.querySelectorAll<HTMLElement>("[data-id],.salto,.corte,.cut");
    const parts: string[] = [wide ? "W" : "C"];
    nodes.forEach((el) => {
      if (el.dataset.id) parts.push(`${el.dataset.id}:${el.firstElementChild?.textContent ?? ""}`);
      else parts.push(`|${el.className}:${el.textContent ?? ""}`);
    });
    const cols = towerEl.querySelectorAll<HTMLElement>(".tc > div");
    cols.forEach((col) => parts.push(`#${col.children.length}`));
    const key = parts.join(",");
    if (key === towerKey && towerTops.size > 0) return;
    towerKey = key;
    const rows = towerEl.querySelectorAll<HTMLElement>("[data-id]");
    const tops = new Map<number, { x: number; y: number; p: number }>();
    rows.forEach((el) => tops.set(Number(el.dataset.id), { x: el.offsetLeft, y: el.offsetTop, p: Number(el.firstElementChild?.textContent) }));
    const prev = towerTops;
    towerTops = tops;
    if (!started || reducedMotion() || !prev.size) return;
    let moved = false;
    rows.forEach((el) => {
      const id = Number(el.dataset.id), was = prev.get(id), now = tops.get(id)!;
      if (was === undefined || Math.abs(was.y - now.y) + Math.abs(was.x - now.x) < 2) return;
      el.style.transform = `translate(${was.x - now.x}px, ${was.y - now.y}px)`;
      // el destello, solo si ha cambiado de puesto: en la torre comprimida una fila también se mueve al abrirse un salto
      if (was.p !== now.p) el.classList.add(was.p > now.p ? "gain" : "loss");
      moved = true;
    });
    if (!moved) return;
    void towerEl.offsetHeight; // aplica la posición de partida antes de animar
    rows.forEach((el) => { if (el.style.transform) { el.style.transition = "transform .45s cubic-bezier(.2,.8,.2,1)"; el.style.transform = ""; } });
    towerAnimUntil = performance.now() + 480;
  }

  // ------------------------------------------------- aviso de lluvia por sectores
  // La previsión de tu meteorólogo (con su error, la misma que en «Radar») para cada sector: cuándo
  // empezará a llover en uno que está seco o cuándo escampará. Se rehace cada 20 s de sesión y
  // como mucho cada 2 s reales (a 64× no se recalcula en cada refresco).
  const RAIN_H = [0, 2, 4, 6, 8, 10, 12, 15, 20, 25, 30];
  const secPts = [0, 1, 2].map((j) => track.ms.filter((m) => m.sector === j).filter((_, k) => k % 3 === 0).map((m) => [m.x / 1000, m.y / 1000] as [number, number]));
  // secH: minutos hasta que llueva en cada sector seco (Infinity si no se espera); lo usa la celda Cielo del tema limpio
  const rainAlert: { kind: "" | "start" | "stop"; text: string; minH: number; secH: number[]; wall: number; real: number; toastWall: number } = { kind: "", text: "", minH: Infinity, secH: [Infinity, Infinity, Infinity], wall: -1e9, real: 0, toastWall: -1e9 };
  function updateSideBadges() {
    const wx = document.getElementById("bdg-wx");
    if (wx) {
      const soon = rainAlert.kind === "start" && rainAlert.minH < 10;
      wx.hidden = !soon;
      wx.parentElement?.setAttribute("title", soon ? rainAlert.text : "Radar meteorológico");
    }
    const mu = document.getElementById("bdg-muro");
    if (mu) {
      const planBOn = race && mine().some((c) => c.loc === "track" && c.planB?.estado === "ofrecido");
      const adv = planBOn || (race && mine().some((c) => c.loc === "track" && !!c.advice && !c.pitRequest));
      mu.hidden = !adv;
      mu.parentElement?.setAttribute("title", planBOn ? "Plan B disponible en el Muro" : adv ? "El estratega recomienda parar" : "Muro de boxes");
    }
    const rd = document.getElementById("bdg-rad");
    if (rd) {
      const show = unreadRadio > 0;
      rd.hidden = !show;
      if (show) rd.textContent = unreadRadio > 9 ? "9+" : String(unreadRadio);
      rd.parentElement?.setAttribute("title", show ? `${unreadRadio} aviso${unreadRadio === 1 ? "" : "s"} sin leer` : "Radio y dirección de carrera");
    }
  }
  function updateRainAlert() {
    const w = sess.weather;
    const now = performance.now();
    if (Math.abs(sess.wall - rainAlert.wall) < 20 || now - rainAlert.real < 2000) return;
    rainAlert.wall = sess.wall; rainAlert.real = now;
    const before = rainAlert.kind;
    rainAlert.kind = ""; rainAlert.text = ""; rainAlert.minH = Infinity; rainAlert.secH = [Infinity, Infinity, Infinity];
    if (!w.cells.length && w.drizzle <= 0) { updateSideBadges(); return; }
    const team = wk.teams.find((t) => t.id === wk.playerTeam)!;
    const starts: { j: number; h: number }[] = [], stops: { j: number; h: number }[] = [];
    let wetSecs = 0;
    secPts.forEach((pts, j) => {
      if (!pts.length) return;
      const wetNow = Math.max(...pts.map(([x, y]) => rainAt(w, x, y))) > 0.3;
      // semilla propia: mirar la previsión no toca el azar de la simulación
      const f = forecast(w, team.meteo, new Rng(Math.floor(sess.wall) * 3 + j + 11), 16, RAIN_H, pts);
      if (wetNow) {
        wetSecs++;
        const k = f.horizons.findIndex((h, i) => h > 0 && f.prob[i] < 0.3);
        if (k >= 0) stops.push({ j, h: f.horizons[k] });
      } else {
        const k = f.horizons.findIndex((h, i) => h > 0 && f.prob[i] >= 0.5);
        if (k >= 0) { starts.push({ j, h: f.horizons[k] }); rainAlert.secH[j] = f.horizons[k]; }
      }
    });
    if (starts.length) {
      const h = Math.min(...starts.map((x) => x.h));
      const secs = starts.filter((x) => x.h <= h + 2).map((x) => `S${x.j + 1}`).join("·");
      rainAlert.kind = "start"; rainAlert.text = `Lluvia en ${secs} en ~${h}′`; rainAlert.minH = h;
      // aviso a la izquierda solo cuando aparece (no cada vez que la previsión baila)
      if (before !== "start" && sess.wall - rainAlert.toastWall > 300) {
        rainAlert.toastWall = sess.wall;
        showToast(`🌦️ Tu meteorólogo: lluvia en ${secs.replace(/·/g, ", ")} en unos ${h} min.`, 6000, "Meteo", false, "left");
      }
    } else if (wetSecs && stops.length === wetSecs) {
      rainAlert.kind = "stop"; rainAlert.text = `escampa ~${Math.max(...stops.map((x) => x.h))}′`;
    }
    updateSideBadges();
  }

  // ------------------------------------------------------------ cabecera
  /** Siglas de la sesión para la barra de arriba: FP1, Q2 (la parte en curso), S o R. */
  const sessTag = () => (kind === "RACE" ? "R" : kind === "SPRINT" ? "S" : quali ? sess.parts[sess.part]?.name ?? kind : kind);
  const gripMemo = new Map<string, { pct: number; best: Compound }>();
  const secMs = [0, 1, 2].map((j) => track.ms.filter((m) => m.sector === j));
  /**
   * Celda «Cielo» del tema limpio. Con lluvia a la vista no cabe la frase entera («Lluvia en S2 en ~6′»), así que
   * el rótulo dice cuándo y debajo van los tres sectores, en azul los que se mojarán. Lloviendo: los sectores con
   * agua y los mm/h; si va a escampar, el rótulo lo dice.
   */
  function cieloLimpio(rMax: number, rAvg: number, sw: number[], skyTxt: string): string {
    const strip = (on: boolean[]) => `<span class="wxs3">${[0, 1, 2].map((k) => `<span class="${on[k] ? "on" : ""}">${k + 1}</span>`).join("")}</span>`;
    if (rMax > 0.15) {
      const lab = rainAlert.kind === "stop" ? rainAlert.text.replace("escampa", "Escampa") : "Llueve";
      return `<div class="wxc wxr" title="Lluvia: ${rAvg.toFixed(1)} mm/h de media${rainAlert.kind === "stop" ? ` · ${rainAlert.text}` : ""}. En azul, los sectores con agua."><i>${lab}</i><b>${strip(sw.map((x) => x > 0.05))}<small>${rAvg.toFixed(1)}</small></b></div>`;
    }
    if (rainAlert.kind === "start") {
      const h = rainAlert.minH;
      return `<div class="wxc wxr" title="Tu meteorólogo: ${rainAlert.text}. En azul, los sectores donde llegará."><i>Lluvia ~${h}′</i><b>${strip(rainAlert.secH.map((x) => x <= h + 2))}</b></div>`;
    }
    return `<div class="wxc"><i>Cielo</i><b class="wxsky">${skyTxt}</b></div>`;
  }
  /** Libres y clasificación: la línea de arriba es el tiempo corrido; en clasificación, un trozo por parte, a escala. */
  function renderReloj() {
    const f = sess.inBreak > 0 ? 0 : 1 - sess.remaining() / Math.max(1, sess.durationS);
    if (quali) { setHtml(vlinEl, sess.parts.map((p, i) => `<span style="flex:${p.minutes}"><i style="width:${(100 * (i < sess.part ? 1 : i > sess.part ? 0 : f)).toFixed(1)}%"></i></span>`).join("")); return; }
    const pc = (t: number) => (100 * Math.max(0, Math.min(f, t / sess.durationS))).toFixed(1);
    setHtml(vlinEl, `<i style="width:${(100 * f).toFixed(1)}%"></i>${sess.flagLog.filter((x) => x.flag === "red").map((x) => `<i class="red" style="left:${pc(x.t0)}%;width:max(2px, ${(+pc(x.t1 ?? sess.t) - +pc(x.t0)).toFixed(1)}%)"></i>`).join("")}`);
  }
  /** Línea fina bajo «Vuelta»: verde lo corrido y, encima, los tramos con coche de seguridad, virtual o bandera roja. */
  function renderVueltas(ordIn?: Car[]) {
    if (!race) { renderReloj(); return; }
    const lead = (ordIn ?? sess.order())[0], N = sess.N;
    if (!lead || !started) { setHtml(vlinEl, ""); return; }
    const cruces: number[] = [0];
    for (let k = 1; lead.cross[k * N] !== undefined; k++) cruces.push(lead.cross[k * N]);
    const ahora = Math.min(sess.laps, Math.max(0, lead.msK) / N);
    const pc = (x: number) => (100 * x / sess.laps).toFixed(2);
    setHtml(vlinEl, `<i style="width:${pc(ahora)}%"></i>${tramosBandera(sess.flagLog, cruces, sess.t, ahora).map((x) => `<i class="${x.bandera}" style="left:${pc(x.desde)}%;width:${pc(x.hasta - x.desde)}%"></i>`).join("")}`);
  }
  function renderTop(ordIn?: Car[]) {
    const tag = sessTag();
    if (gpkEl.textContent !== tag) gpkEl.textContent = tag;
    let st = "", cls = "";
    const names: Record<string, string> = { vsc: "Coche de seguridad virtual", sc: "Coche de seguridad", sc_in: "El coche de seguridad entra", red: "Bandera roja" };
    if (sess.preOpen > 0) { st = `🔴 Semáforo rojo · ${fmtClock(sess.preOpen)} (toca para abrir)`; cls = "red"; }
    else if (sess.inBreak > 0) { st = `🔴 Semáforo rojo · ${sess.parts[sess.part]?.name ?? ""} en ${fmtClock(sess.inBreak)}`; cls = "red"; }
    else if (sess.flag !== "green") { st = names[sess.flag]; cls = sess.flag === "red" ? "red" : "sc"; }
    else if (sess.chequered) { st = "Bandera a cuadros"; cls = "chq"; }
    // el contador se tiñe con la bandera: roja, o amarilla (coche de seguridad, VSC o amarilla en alguna zona)
    const fl = sess.flag === "red" || sess.preOpen > 0 || sess.inBreak > 0 ? " fr" : sess.flag !== "green" || sess.yellows.some((y) => y.until > sess.t) ? " fy" : "";
    const parte = quali ? sess.parts[sess.part]?.name ?? "" : "", cl = fl.trim();
    setHtml(gpvEl, race ? `Vuelta <b class="${cl}">${Math.min(sess.laps, sess.leaderLap + 1)}</b> / ${sess.laps}`
      : sess.preOpen > 0 ? `${parte ? `${parte} · ` : ""}abre en <b class="fr">${fmtClock(sess.preOpen)}</b>`
      : sess.inBreak > 0 ? `${parte} · abre en <b class="fr">${fmtClock(sess.inBreak)}</b>` : `${parte ? `${parte} · quedan` : "Quedan"} <b class="${cl}">${fmtClock(sess.remaining())}</b>`);
    if (quali && navsesEl && navsesEl.textContent !== parte) navsesEl.textContent = parte;
    const hf = hudflagEl, amarilla = !st && !!fl, txt = amarilla ? "Bandera amarilla" : st;
    if (hf.hidden === !!txt) hf.hidden = !txt;
    hf.style.cursor = sess.preOpen > 0 ? "pointer" : "";
    hf.style.pointerEvents = sess.preOpen > 0 ? "auto" : "";
    if (!hf.dataset.bound) {
      hf.dataset.bound = "1";
      hf.addEventListener("click", () => { if (sess.preOpen > 0) { buzz(HAPTIC.tap); sess.openPitNow(); renderTop(); renderDrivers(); } });
    }
    if (txt) setHtml(hf, `<span class="${amarilla ? "sc" : cls}">${sess.flag === "vsc" && !sess.inBreak && sess.preOpen <= 0 ? "Seguridad virtual" : txt}</span>`);
    renderVueltas(ordIn);
    const w = sess.weather;
    // noche, tarde o día según la hora local de la sesión (Singapur y Baréin, de noche)
    const luz = lightAt(w.clock);
    if (sessEl && sessEl.dataset.luz !== luz) sessEl.dataset.luz = luz;
    const rMax = sess.maxRainOnTrack();
    const rAvg = sess.rainOnTrack();
    const sw = sess.sectorWater();
    const f1 = (x: number) => x.toFixed(x < 10 ? 1 : 0);
    const wn = windNow(w);
    // flecha: hacia dónde sopla, en el mismo sentido que el mapa (norte arriba), cuantizada a grados enteros
    const arrow = `<svg class="wind" viewBox="0 0 16 16" style="transform:rotate(${Math.round((-wn.dir * 180) / Math.PI)}deg)"><path d="M2 8h10M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    // agarre de la pista con el modelo de la simulación (trackGrip): agua de cada minisector, temperatura del asfalto
    // con el compuesto que mejor va y goma depositada; la media de la vuelta se pasa a segundos con secPerGrip
    const rub = Math.max(0, Math.min(1, sess.rubber));
    const T = Math.round(w.trackT);
    const tRub = `|${T}|${rub.toFixed(2)}`;
    const gripOf = (x: number) => { const k = `${x.toFixed(2)}${tRub}`; let r = gripMemo.get(k); if (!r) { r = trackGrip(x, T, rub); if (gripMemo.size > 4000) gripMemo.clear(); gripMemo.set(k, r); } return r; };
    const wMax = Math.max(...sw);
    let secPct: number[];
    let lapPct: number;
    let best: Compound;
    if (wMax === 0) {
      const g0 = gripOf(0);
      secPct = [g0.pct, g0.pct, g0.pct];
      lapPct = g0.pct;
      best = g0.best;
    } else {
      secPct = [1, 1, 1];
      let allSum = 0;
      let allN = 0;
      const water = sess.water;
      for (let j = 0; j < 3; j++) {
        const ms = secMs[j];
        const n = ms.length;
        if (!n) continue;
        let s = 0;
        for (let i = 0; i < n; i++) s += gripOf(water[ms[i].i]).pct;
        secPct[j] = s / n;
        allSum += s;
        allN += n;
      }
      lapPct = allN ? allSum / allN : 1;
      best = gripOf(wMax).best;
    }
    const lossS = Math.max(0, (1 - lapPct) * 100 * sess.secPerGrip);
    const wState = wMax > 1 ? "Encharcada" : wMax > 0.3 ? "Mojada" : wMax > 0.05 ? "Húmeda" : rub < 0.3 ? "Verde" : rub < 0.7 ? "Seca" : "Engomada";
    const pctTxt = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
    // color de cada sector por agarre: verde (≥ 98,5 %), amarillo, naranja y azul cuando ya manda el agua
    const segCol = (x: number, p: number) => x > 0.05 ? `rgba(58,139,232,${Math.min(1, 0.35 + x).toFixed(2)})` : p >= 0.985 ? "#3fb860" : p >= 0.975 ? "#a8c23a" : "#d9a32b";
    const sub = (t: string) => `<span class="small" style="text-transform:none">${t}</span>`;
    const skyTxt = rMax > 0.15
      ? rainAlert.kind === "stop" ? `Lluvia ${f1(rAvg)}${sub("&nbsp;mm/h")}&nbsp;<span class="yellow" title="Previsión de tu meteorólogo">· ${rainAlert.text}</span>` : `<span title="Lluvia media ${f1(rAvg)} mm/h · máxima ${f1(rMax)} mm/h">Lluvia ${f1(rAvg)}–${f1(rMax)}${sub("&nbsp;mm/h")}</span>`
      : rainAlert.kind === "start" ? `<span class="yellow" title="Previsión de tu meteorólogo">${rainAlert.text}</span>` : w.cloud > 0.6 ? "Cubierto" : w.cloud > 0.3 ? "Nubes" : "Sol";
    // tres filas cortas que caben en el lateral del móvil; lo que sobra (unidades, estado, segundos) solo con sitio (.wxw)
    const pistaHtml = `<span class="mono" title="Temperatura del asfalto">${T}°</span><span class="wxsec grow">${sw.map((x, k) => `<div title="S${k + 1}: ${x.toFixed(2)} mm · agarre ${pctTxt(secPct[k])}" style="background:${segCol(x, secPct[k])}">${x >= 0.005 ? x.toFixed(2) : ""}</div>`).join("")}</span><span class="mono small wxg${wMax > 0.05 ? " wet" : rub < 0.3 ? " verde" : ""}"><span class="wxw">${wState} </span>${pctTxt(lapPct)}${lossS >= 0.05 ? `<span class="wxw dim"> +${lossS.toFixed(1).replace(".", ",")}s</span>` : ""}</span>${wMax > 0.05 ? tyreHtml(best) : ""}`;
    const pistaTitle = `Agarre de la pista frente a la mejor posible (seca, a su temperatura y con toda la goma), con el compuesto que mejor va: ${COMPOUNDS[best].name.toLowerCase()}. ${wState}: ${lossS >= 0.05 ? `+${lossS.toFixed(1)} s por vuelta` : "lo mejor posible"}. Goma en la trazada: ${Math.round(rub * 100)} %. Asfalto a ${T} °C.`;
    // tema limpio: hora, aire y cielo en tres celdas con su rótulo encima, y la pista debajo a lo ancho
    setHtml(wxEl, `<div class="wxc"><i>Hora</i><b class="sky">${fmtHour(w.clock)}${skyIcon(w.cloud, rAvg, w.clock)}</b></div>
      <div class="wxc"><i>Aire</i><b class="sky" title="Temperatura del aire y viento">${w.airT.toFixed(0)}°<span class="dim">${arrow}${Math.round(wn.speed)}</span></b></div>
      ${cieloLimpio(rMax, rAvg, sw, skyTxt)}
      <div class="wxc wxp" title="${pistaTitle}"><i>Pista</i><b>${pistaHtml}</b></div>`);
  }

  // --------------------------------------------------------- tarjetas
  const drvEl = $("#drivers");
  const cardEls = new Map<number, HTMLElement>();
  function phaseName(c: Car) {
    if (c.loc === "garage") return c.eliminated ? "Eliminado" : !quali && !c.auto && c.queue.length ? `Garaje · sale ya` : "Garaje";
    if (c.loc === "lane_out") {
      if (c.lane?.waitLight) {
        const pos = sess.pitExitQueue().indexOf(c) + 1;
        return pos > 0 ? `En cola P${pos}` : "En cola";
      }
      return "Saliendo";
    }
    if (c.loc === "lane_in") return "Entrando";
    if (c.loc === "out") return "Fuera";
    if (c.loc === "fin") return "Meta";
    if (c.loc === "pit") return "En boxes";
    const ph = c.run?.phase;
    return ph === "out" ? "V. de salida" : ph === "push" ? "V. lanzada" : ph === "cool" ? "Enfriando" : ph === "in" ? "Entrando" : ph === "long" ? `Tanda ${c.run!.done}/${c.run!.pushLaps}` : PUSH_NAMES[c.push];
  }
  /** Color de la temperatura del neumático frente a su ventana: azul frío, verde bien, amarillo al borde, rojo caliente. */
  const tyreTempCol = (comp: Compound, v: number) => { const sp = COMPOUNDS[comp]; const d = v - sp.opt; return Math.abs(d) < sp.window * 0.5 ? "#33e05f" : d < -sp.window ? "#3a8be8" : d > sp.window ? "#ff5a50" : "#ffd84a"; };
  /**
   * Coche visto desde arriba (morro a la derecha) con sus cuatro ruedas: el color es la temperatura
   * frente a la ventana del compuesto y el relleno, la banda de rodadura que queda. La simulación
   * lleva delanteros y traseros por eje, así que las dos de cada eje van iguales.
   */
  function tyreCar(t: TyreSet) {
    const wheel = (x: number, y: number, w: number, a: TyreSet["F"]) => {
      const col = tyreTempCol(t.c, a.tBulk), left = Math.max(0, Math.min(1, 1 - a.wear));
      return `<rect x="${x}" y="${y}" width="${w}" height="4.8" rx="1.2" fill="#0d0f13" stroke="${col}" stroke-width="1"/><rect x="${x + 1}" y="${y + 1}" width="${((w - 2) * left).toFixed(1)}" height="2.8" rx=".4" fill="${col}"/>`;
    };
    const tip = `Delanteros ${t.F.tBulk.toFixed(0)}° · ${Math.round((1 - t.F.wear) * 100)} % de banda — Traseros ${t.R.tBulk.toFixed(0)}° · ${Math.round((1 - t.R.wear) * 100)} %`;
    return `<svg class="tcar" viewBox="0 0 44 16" role="img" aria-label="${tip}"><title>${tip}</title><path d="M9 5.3h9.5l2.5 1.1h6.5l11 1v1.2l-11 1H21l-2.5 1.1H9l-1-1.3V6.6z" fill="#687082"/><path d="M17.5 6.8h6.2c.8 0 .8 2.4 0 2.4h-6.2z" fill="#171a21"/><path d="M35.5 2.4h2.8l.9 5.6-.9 5.6h-2.8l.4-5.6z" fill="#525868"/><rect x="2" y="4.2" width="3.8" height="7.6" rx="1" fill="#525868"/><path d="M7.5 7.4h12" stroke="#8992a6" stroke-width=".6" opacity=".55"/>${wheel(5.5, .4, 9.2, t.R)}${wheel(5.5, 10.8, 9.2, t.R)}${wheel(27, .4, 8.2, t.F)}${wheel(27, 10.8, 8.2, t.F)}</svg>`;
  }
  // Tarjetas: cabecera, una línea de estado (con su barra), seis datos que cambian según la sesión y
  // los botones. La altura es la de siempre; lo que cambia es qué se enseña en cada momento.
  const PUSH_SHORT = ["Ahorro", "Gestión", "Normal", "Atacar", "Límite"];
  const PUSH_COL = ["#3a8be8", "#33e05f", "#9da3ad", "#ff8a1f", "#ff4d4d"];
  const RUN_SHORT: Record<string, string> = { inst: "Instalación", qsim: "Sim. clasif.", long: "Tanda larga", test: "Prueba piezas", quali: "Intento" };
  const PHASE_SHORT: Record<string, string> = { out: "Salida", push: "Lanzada", cool: "Enfriando", in: "Entrando", long: "Tanda" };
  const sumTo = (a: number[], j: number) => { let x = 0; for (let k = 0; k <= j; k++) x += a[k]; return x; };
  const signed3 = (d: number) => `${d < 0 ? "−" : "+"}${Math.abs(d).toFixed(3)}`;
  /** Error de lo que sabe el equipo de un compuesto (%, como en la radio de los ingenieros) y su color. */
  const knowPct = (c: Car, comp: Compound) => Math.round(c.e.knowledge.noise[comp] * 100);
  const knowCls = (p: number) => (p <= 8 ? "green" : p <= 16 ? "yellow" : "redt");
  /** Horquilla del reglaje en directo (libres, no test): suma las vueltas que lleva tu equipo en esta sesión,
   *  que el fin de semana solo apunta al terminarla. Null fuera de libres o en parque cerrado. */
  const setupLive = () => {
    const ss = wk.st.setup;
    if (!ss || ss.locked || !isPracticeKind(kind) || kind === "TEST" || scn) return null;
    const team = wk.teams.find((t) => t.id === wk.playerTeam)!;
    const now = sess.cars.reduce((n, c) => n + (c.team.id === team.id ? c.sessionLaps : 0), 0);
    const est = setupEstimate(ss, team, now);
    const laps = (ss.teams[team.id]?.laps ?? 0) + now;
    return { est, h: setupHalfRange(est.sigma), laps };
  };
  const setupCls = (h: number) => (h <= 0.6 ? "green" : h <= 1.1 ? "yellow" : "redt");
  const setupTip = (s: NonNullable<ReturnType<typeof setupLive>>) =>
    `Óptimo en seco según el ingeniero: carga ${fmtStepRange(s.est.a, s.h)}, altura ${fmtStepRange(s.est.r, s.h)} (${s.laps} vueltas de libres del equipo; cuantas más, más afina)`;
  /** Vuelta lanzada en curso: diferencia con su mejor al cerrar el último sector (null si no hay con qué comparar). */
  function liveDelta(c: Car): number | null {
    if (c.loc !== "track" || c.run?.phase !== "push" || !c.lapValid) return null;
    let j = -1;
    for (let k = 0; k < 3; k++) if (!Number.isNaN(c.secCur[k])) j = k;
    const ref = (sess.parts.length ? c.bestSecsByPart[sess.part] : c.bestSecs) ?? [];
    if (j < 0 || ref.length < 3 || !ref.slice(0, j + 1).every((x) => Number.isFinite(x))) return null;
    return sumTo(c.secCur, j) - sumTo(ref, j);
  }
  /** Clasificación con corte: si está dentro y el margen con el primero que cae (o lo que le falta para el último que pasa). */
  function cutInfo(c: Car): { inside: boolean; d: number | null } | null {
    const adv = sess.parts[sess.part]?.advance ?? null;
    if (!adv || c.eliminated) return null;
    const ord = sess.timingOrder().filter((x) => !x.eliminated);
    if (ord.length <= adv) return { inside: true, d: null };
    const mb = c.bestByPart[sess.part];
    if (mb === undefined || !isFinite(mb)) return { inside: false, d: null };
    const inside = ord.indexOf(c) < adv;
    const ot = (inside ? ord[adv] : ord[adv - 1])?.bestByPart[sess.part];
    return { inside, d: ot !== undefined && isFinite(ot) ? mb - ot : null };
  }
  /** Intentos que caben desde el garaje: salir y abrir vuelta antes de la bandera, y luego enfriar y otra lanzada. */
  function attempts(c: Car): number {
    const lap = isFinite(c.best) ? c.best : sess.lapRefRace;
    const out = lap * 1.25;
    const rem = sess.remaining();
    if (rem < out) return 0;
    return Math.min(3, Math.max(1, 1 + Math.floor((rem - out - lap) / (2 * lap))));
  }
  /** Carrera: el juego que toca según el plan para la próxima parada (null si el plan no dice nada o no queda). */
  function planBox(c: Car): { comp: Compound; set: TyreSet } | null {
    if (!c.tyres || !DRY.includes(c.tyres.c)) return null;
    const next = c.plan.stints[c.stops + 1];
    if (!next) return null;
    const set = c.e.sets.filter((s) => s.c === next.c && s !== c.tyres && !s.returned && !s.punctured).sort((a, b) => setWear(a) - setWear(b))[0];
    return set ? { comp: next.c, set } : null;
  }
  function requestBox(c: Car, set: TyreSet) {
    c.pitRequest = set.id;
    c.pitAt = undefined;
    buzz(HAPTIC.pit);
    showToast(`📻 "${c.d.abrev}, box, box. ${COMPOUNDS[set.c].name}${set.laps ? " usados" : ""}."`, 3000);
    ordenRadio(c, "box");
  }
  /** Deja la próxima parada programada para el final de una vuelta. */
  function programa(c: Car, lap: number, set: TyreSet) {
    c.pitRequest = null;
    const v = sess.programStop(c, lap, set);
    buzz(HAPTIC.tap);
    showToast(`📻 "${c.d.abrev}, paramos en la vuelta ${v} con ${COMPOUNDS[set.c].name.toLowerCase()}."`, 2500);
  }
  /** Orden de dejar pasar al compañero: puede negarse (moral); si obedece, lo dice por radio. */
  function letPass(c: Car) {
    const n = sess.orders.length;
    sess.letTeammatePass(c);
    const o = sess.orders.length > n ? sess.orders[n] : null;
    if (o && !o.obeyed) { showToast(`📻 ${c.d.abrev} se niega a dejar pasar a su compañero`, 2500); return; }
    const l = voces.responde(c, "dejarPasar");
    if (l) sess.log({ kind: "radio", carId: l.carId, text: l.text, important: l.important, voz: true });
    showToast(l ? l.text : `📻 ${c.d.abrev}: "Entendido, dejo pasar a mi compañero."`, 2500);
  }
  /**
   * Carrera: lo urgente de cada piloto. Si tiene arreglo es un botón con la orden (`act`), que ocupa la casilla del de
   * detrás hasta que se atiende: plan B, cuidar la avería o las gomas, parar ante el undercut, defender. Lo que solo hay
   * que saber (alerón, sanción, defensa ya pedida) es una nota corta en la cabecera (`nota`) y no tapa a nadie.
   * Se recalcula como mucho una vez por segundo.
   */
  type Aviso = { act: string; nota: string };
  const alertMemo = new Map<number, { t: number; a: Aviso }>();
  /** Coches a los que pediste defender desde la casilla: vuelven a «Auto» cuando pasa el peligro. */
  const defensaPedida = new Set<number>();
  function avisoDe(c: Car, behind: Car | undefined, gb: number, i: number): Aviso {
    const now = performance.now();
    const m = alertMemo.get(c.id);
    if (m && now - m.t < 1000) return m.a;
    const nota = (v: string, cls: string, tip: string): Aviso => ({ act: "", nota: `<span class="${cls}" title="${esc(tip)}">${v}</span>` });
    const act = (a: string, k: string, orden: string, tip: string): Aviso => ({ act: `<button class="ko urge" data-a="${a}" data-i="${i}" title="${esc(tip)}"><i>${k}</i><b>${orden}</b></button>`, nota: "" });
    // la defensa pedida desde aquí dura lo que dura el peligro (el de detrás a más de 2 s o ya delante)
    if (defensaPedida.has(c.id) && (!behind || behind.team === c.team || !isFinite(gb) || gb > 2)) {
      defensaPedida.delete(c.id);
      if (c.fight === "defend") c.fight = "auto";
    }
    const feel = c.tyreFeel && c.tyreFeel.set === c.tyres?.id ? c.tyreFeel : undefined;
    const cuidando = c.push <= 1;
    const a = ((): Aviso => {
      const nada: Aviso = { act: "", nota: "" };
      if (c.loc !== "track" || sess.flag === "red") return nada;
      const dry = !!c.tyres && DRY.includes(c.tyres.c);
      // primero lo que pide una orden
      if (c.planB?.estado === "ofrecido") return act("planb", "Plan B", "Activar", `Cambiar a ${c.planB.stops} parada(s): ${c.planB.stints.map((x) => COMPOUNDS[x.c].short).join("-")}`);
      if (c.fault && !(c.engine === 0 && c.push <= (c.fault.lvl > 0.7 ? 0 : 1)))
        return act("averia", `⚠ Avería ${Math.round(c.fault.lvl * 100)} %`, "Cuidar", `${c.fault.what}. Motor Ahorro y ritmo ${c.fault.lvl > 0.7 ? "Ahorro" : "Gestión"}: así aguanta mucho más`);
      // ampollas o banda muy caliente: lo que se rompe ahí no vuelve
      const quema = feel && (feel.blister.some((b) => b > 0) || feel.risk.some(Boolean));
      const que = !quema ? "" : feel!.blister.some((b) => b === 2) ? "Ampollas" : feel!.blister.some((b) => b > 0) ? "¿Ampollas?" : "Goma caliente";
      if (quema && !cuidando) return act("cuidar", que, "Cuidar", "Ritmo Gestión: las ampollas son para siempre (más desgaste y menos agarre)");
      // undercut del de detrás (si aún no ha parado)
      const mateBehind = !!behind && behind.team === c.team;
      const cercaParada = !!c.plan.stints[c.stops + 1] && c.plan.stints[c.stops].endLap - sess.lapsDone(c) <= 5; // solo si la parada ya tocaba
      const u = !c.pitRequest && dry ? undercut(sess, c).defend : undefined;
      if (u && !mateBehind && u.rival.loc === "track" && undercutFase(sess, u.rival) === "abierto" && cercaParada && u.gapNow < 30 && u.after < -0.5)
        return act("box", `Undercut −${(-u.after).toFixed(1)}`, "Parar", `Si ${u.rival.d.abrev} para ya y tú en la siguiente, te pasa por ${(-u.after).toFixed(1)} s`);
      // el de detrás, encima
      if (behind && !mateBehind && behind.loc === "track" && isFinite(gb) && gb < 1.2 && sess.fightMode(c) !== "defend") {
        const o = sess.passOutlook(behind, c);
        if (o && o.p >= 0.6) return act("defender", `▼ ${behind.d.abrev} ${gb.toFixed(1)}`, "Defender", `Te va a pasar: tiene ${o.adv.toFixed(1)} s/v de ventaja y hacen falta ~${o.need.toFixed(1)}. Defender gasta más las delanteras`);
      }
      const grano = feel ? Math.max(...feel.grain) : 0;
      if (grano >= 3 && !cuidando) return act("cuidar", "Graining", "Cuidar", `Graining ${GRAIN_WORDS[grano]}: ritmo Gestión unas vueltas para que se limpie la banda`);
      // y lo que solo hay que saber
      if (c.fault) return nota(`avería ${Math.round(c.fault.lvl * 100)} %`, "redt", `${c.fault.what}: motor en Ahorro y ritmo bajo para que aguante`);
      if (c.penS) return nota(`sanción +${c.penS} s`, "redt", "Se cumple en la próxima parada o se suma al final");
      if (c.wing > 0) return nota(`alerón −${sess.wingLoss(c).toFixed(1)} s`, "yellow", "Lo que cuesta por vuelta; se cambia en la parada");
      if (c.floor > 0) return nota(`fondo −${(c.floor * 100 * sess.secPerGrip).toFixed(1)} s`, "redt", "Lo que cuesta por vuelta. No se puede arreglar en boxes");
      if (quema) return nota(que.toLowerCase(), "yellow", "Ritmo bajo para que no vaya a más");
      if (grano >= 2) return nota("graining", "yellow", `Graining ${GRAIN_WORDS[grano]}: con ritmo Gestión unas vueltas se limpia la banda`);
      if (c.fight === "defend") return nota("defendiendo", "yellow", "Defender gasta más las gomas delanteras");
      return nada;
    })();
    alertMemo.set(c.id, { t: now, a });
    return a;
  }
  /** Cómo está el duelo con un rival, en una palabra (de color, según te convenga). Como mucho una cuenta por segundo. */
  const dueloMemo = new Map<number, { t: number; rival: number; html: string }>();
  function duelo(c: Car, o: Car, gap: number, ataque: boolean): string {
    const key = c.id * 2 + Number(ataque), now = performance.now(), m = dueloMemo.get(key);
    if (m && m.rival === o.id && now - m.t < 1000) return m.html;
    const w = (cls: string, t: string) => `<small class="${cls}">${t}</small>`;
    const html = (() => {
      if (o.loc !== "track") return w("dim", o.loc === "fin" ? "en meta" : "en boxes");
      if (o.team === c.team) return w("dim", "equipo");
      if (sess.flag !== "green" || !isFinite(gap) || c.v < 1) return ""; // en la parrilla aún no hay duelo
      if (gap > 4 || sess.lapsDone(o) !== sess.lapsDone(c)) return w("dim", "lejos");
      const x = ataque ? sess.passOutlook(c, o) : sess.passOutlook(o, c);
      if (!x) return "";
      if (ataque) return x.p >= 0.6 ? w("green", "probable") : x.p >= 0.3 ? w("yellow", "posible") : w("redt", "difícil");
      return x.p < 0.3 ? w("green", "aguantas") : x.p < 0.6 ? w("yellow", "peligro") : w("redt", "te pasa");
    })();
    dueloMemo.set(key, { t: now, rival: o.id, html });
    return html;
  }
  const ERS_CORTO = ["Recarga", "Equil.", "Ataque", "Máximo"];
  const pila = (f: number) => `<svg class="pila" width="17" height="9" viewBox="0 0 17 9" aria-hidden="true"><path d="M1.800.5h10.900a1.300 1.300 0 0 1 1.300 1.300v5.400a1.300 1.300 0 0 1-1.300 1.300H1.800A1.300 1.300 0 0 1 .5 7.200V1.800A1.300 1.300 0 0 1 1.800.5z" fill="none" stroke="currentColor"/><path d="M15 3h1.500v3H15z" fill="currentColor"/><rect x="2" y="2" width="${(10.5 * f).toFixed(1)}" height="5" rx=".8" fill="${f < 0.15 ? "#ff5a50" : f < 0.4 ? "#ffd84a" : "#33e05f"}"/></svg>`;
  const SURTIDOR = `<svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M1.300 0h3.400c.5 0 .8.3.8.8V9H6v1H0V9h.5V.8C.5.3.8 0 1.300 0zm.2 1.200v2.400h3V1.200z" fill="currentColor" fill-rule="evenodd"/><path d="M5.500 5h1v2.500a.7.700 0 0 0 1.400 0V3L6.500 1.300" fill="none" stroke="currentColor"/></svg>`;
  /** El plan de carrera en la cabecera de la tarjeta: las tandas a escala, con su color, y la marca de por dónde va. */
  function planMini(c: Car): string {
    const { segs, total } = planTramos(c);
    const v = Math.min(total, Math.max(0, c.msK) / sess.N);
    return `<span class="kpl">${segs.map((g) => { const f = (g.to - g.from) / total; return `<i style="flex:${g.to - g.from};background:${COMPOUNDS[g.c].color}" title="${COMPOUNDS[g.c].name}: vueltas ${g.from + 1}–${g.to}">${f > 0.13 ? `${g.c}${f > 0.32 && g.to < total ? ` v${g.to}` : ""}` : ""}</i>`; }).join("")}<em style="left:${(100 * v / total).toFixed(1)}%"></em></span>`;
  }
  /** Cabecera de la tarjeta, igual en todas las sesiones: puesto, abreviatura (abre la hoja de pilotos) y lo que toque. */
  const cabeceraTarjeta = (c: Car, i: number, pos: string, dentro: string) => `<div class="kh"><span class="kpos">${pos}</span><button class="knom" data-a="pil" data-i="${i}" title="${esc(c.d.nombre)}: todos sus datos y mandos">${esc(c.d.abrev)}</button>${dentro}</div>`;
  /** Carrera: la tarjeta de un piloto. Cabecera (goma, plan y última vuelta), datos y mandos, todo a un toque. */
  function tarjetaCarrera(c: Car, i: number, ord: Car[]): string {
    const pos = ord.indexOf(c) + 1, t = c.tyres;
    const cab = (dentro: string) => cabeceraTarjeta(c, i, c.loc === "out" ? "—" : String(pos), dentro);
    if (c.loc === "out") return cab(`<span class="kfin">Abandono · vuelta ${sess.lapsDone(c) + 1}${c.retireReason ? ` · ${esc(c.retireReason)}` : ""}</span>`);
    if (c.loc === "fin") return cab(`<span class="kfin">En meta · ${pos}.º · mejor ${fmtLap(c.best)}</span>`);
    const roja = sess.flag === "red";
    const ahead = ord[pos - 2], behind = ord[pos]?.loc === "out" ? undefined : ord[pos];
    const ga = ahead && c.loc === "track" ? sess.gapBetween(ahead, c) : NaN;
    const gb = behind && behind.loc === "track" ? sess.gapBetween(c, behind) : NaN;
    const f = (g: number) => (!isFinite(g) ? "—" : g > sess.lapRefRace * 0.95 ? "1V+" : g.toFixed(1));
    const av = avisoDe(c, behind, gb, i);
    const lt = c.lapTimes[c.lapTimes.length - 1];
    const ult = av.nota || `<span class="${!lt ? "dim" : lt <= sess.bestLap + 1e-6 ? "purple" : lt <= c.best + 1e-6 ? "green" : ""}" title="Última vuelta">${lt && isFinite(lt) ? fmtMinSec(lt, 1) : "—"}</span>`;
    const cabeza = cab(`${t ? `${tyreHtml(t.c)}<span class="kvida">${t.laps} v · <b class="${lifeLeft(t) < 25 ? "redt" : ""}">${lifeLeft(t)}%</b></span>` : ""}${planMini(c)}<span class="kult">${ult}</span>`);
    // rivales: verde si el hueco mejora (te acercas al de delante o te alejas del de atrás), amarillo si empeora
    const y2027 = (sess.opt.year ?? 2026) >= 2027;
    const aid = c.drs ? sess.aidShort ?? "" : sess.era.activeAero && c.xMode && !sess.xModeWetOff ? (y2027 ? "SM" : "X") : "";
    const tend = (cls: string) => (cls === "gain" ? "green" : cls === "gold" ? "yellow" : "");
    const rival = (s: string, o: Car | undefined, nadie: string, g: number, ataque: boolean) => !o ? `<div class="kd"><i>${s} ${nadie}</i><b class="dim">—</b></div>`
      : `<div class="kd"><i>${s} ${esc(o.d.abrev)}${o.tyres && tyreSeen(o) ? tyreHtml(o.tyres.c) : ""}${ataque && aid ? `<em>${aid}</em>` : ""}</i><b><span class="${tend(gapTrend(c.id * 2 + Number(!ataque), o.id, g, ataque ? -1 : 1))}">${f(g)}</span>${duelo(c, o, g, ataque)}</b></div>`;
    // el compañero justo detrás: la casilla es la orden de dejarle pasar
    const mate = behind && behind.team === c.team && behind.player && c.loc === "track" && isFinite(gb) && gb < 1.5 && !sess.autoPlayers ? behind : null;
    const detras = av.act ? av.act
      : mate && c.letPass === mate.id ? `<div class="kd"><i>▼ ${esc(mate.d.abrev)} ${f(gb)}</i><b class="green">Cediendo</b></div>`
      : mate ? `<button class="ko" data-a="let" data-i="${i}" title="Dejar pasar a ${esc(mate.d.abrev)}"><i>▼ ${esc(mate.d.abrev)} ${f(gb)}</i><b>Ceder</b></button>`
      : rival("▼", behind, "Último", gb, false);
    const ruedas = t ? `<div class="kd kr" title="Temperatura: traseras ${t.R.tBulk.toFixed(0)}°, delanteras ${t.F.tBulk.toFixed(0)}°"><i>${tyreCar(t)}</i><b><span>${t.R.tBulk.toFixed(0)}°</span><span>${t.F.tBulk.toFixed(0)}°</span></b></div>` : `<div class="kd kr"></div>`;
    // detrás del coche de seguridad, las ruedas son la orden de calentarlas o cuidarlas
    const calienta = sess.scWarming(c);
    const gomas = t && c.loc === "track" && (sess.flag === "sc" || sess.flag === "sc_in") && !sess.gridForm && !c.redQ && !sess.autoPlayers
      ? `<button class="ko" data-a="gomas" data-i="${i}" title="Gomas detrás del coche de seguridad: ${c.scTyres === "warm" ? "calentar (más agarre al relanzar, más desgaste y gasolina)" : c.scTyres === "care" ? "cuidar (duran más, pero se relanza con ellas frías)" : `automático: se calientan en la última vuelta${calienta ? " (ahora)" : ""}`}. Traseras ${t.R.tBulk.toFixed(0)}°, delanteras ${t.F.tBulk.toFixed(0)}°. Toca para cambiar"><i>Gomas<span>${Math.min(t.F.tBulk, t.R.tBulk).toFixed(0)}°</span></i><b>${c.scTyres === "warm" ? "Calentar" : c.scTyres === "care" ? "Cuidar" : "Auto"}</b></button>` : ruedas;
    // el motor, con la gasolina que cuesta: las vueltas de margen (o de déficit) en la meta con el ritmo de ahora
    const d = sess.fuelProjection(c), dv = `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`;
    const falta = sess.fuelAlert(c) && !(c.push === 0 && c.engine === 0);
    const motor = falta ? `<button class="ko urge" data-a="ahorro" data-i="${i}" title="Ritmo y motor en Ahorro (llegaría con ${sess.fuelProjection(c, true).toFixed(1)} v)"><i>Gasolina ${dv} v</i><b>Ahorrar</b></button>`
      : `<button class="ko" data-a="eng" data-i="${i}" title="Motor: ${ENGINE_NAMES[c.engine]}. Gasolina: ${dv} vueltas en la meta. Toca para cambiarlo"><i>Motor<span class="kgas ${d < 0 ? "redt" : d < 0.4 ? "yellow" : "green"}">${SURTIDOR}${dv}</span></i><b>${ENGINE_NAMES[c.engine]}</b></button>`;
    const soc = c.soc / SOC_MAX, ersN = c.autoErs ? "Auto" : ERS_CORTO[c.ers];
    const bat = sess.ersLabel ? `<button class="ko" data-a="ers" data-i="${i}" title="Batería al ${Math.round(soc * 100)} %, en ${c.autoErs ? "Auto" : ERS_NAMES[c.ers]}. Toca para cambiar: Auto, Ataque, Recargar"><i>${pila(soc)}<span>${Math.round(soc * 100)}%</span></i><b>${ersN}</b></button>` : "";
    const datos = `<div class="ki${bat ? "" : " sinbat"}">${rival("▲", ahead, "Líder", ga, true)}${detras}${gomas}${motor}${bat}</div>`;
    let mandos: string;
    if (roja) mandos = c.loc !== "track" ? `<button class="kancho" disabled>Bandera roja</button>` : sess.redHeld(c) ? `<button class="kancho go" data-a="red" data-i="${i}">Cambiar neumáticos${c.wing > 0 ? " y morro" : ""}</button>` : `<button class="kancho" disabled>Hacia el pit-lane…</button>`;
    else {
      const pads = PUSH_SHORT.map((n, k) => `<button class="kp${k === c.push ? " on" : ""}" style="--pc:${PUSH_COL[k]}" data-a="push" data-v="${k}" data-i="${i}" aria-label="Ritmo: ${n}" aria-pressed="${k === c.push}">${n}${k === c.push && c.autoPush ? `<small>auto</small>` : ""}</button>`).join("");
      const set = c.pitRequest ? c.e.sets.find((x) => x.id === c.pitRequest) : undefined, gh = ghosts.get(c.id);
      const toca = c.loc === "track" && !c.pitRequest && ((c.advice && sess.lapsDone(c) - c.advice.lap <= 1) || (c.plan.stints[c.stops + 1] && c.plan.stints[c.stops].endLap - sess.lapsDone(c) <= 1));
      const [b1, b2, cls] = c.loc !== "track" ? ["EN BOX", "", ""]
        : c.pitRequest === PIT_DT || c.pitRequest === PIT_SG ? ["BOX ✓", "sanción", " on"]
        : c.retiring ? ["BOX ✓", "se retira", " on"]
        : set ? ["BOX ✓", COMPOUNDS[set.c].name.toLowerCase(), " on"]
        : c.pitAt && !c.servePen ? [`BOX v${c.pitAt.lap}`, COMPOUNDS[c.e.sets.find((x) => x.id === c.pitAt!.setId)?.c ?? "M"].name.toLowerCase(), " on"]
        : c.servePen ? ["CUMPLIR", `sanción · ${c.servePen.lapsLeft} v`, " on"]
        : [`BOX`, toca ? "toca parar" : gh ? `sales P${gh.pos}` : "", toca ? " toca" : ""];
      mandos = `<div class="kpads" role="group" aria-label="Ritmo">${pads}</div><button class="kbox${cls}" data-a="box" data-i="${i}" ${c.loc === "track" ? "" : "disabled"} title="Parada: elegir neumáticos">${b1}${b2 ? `<small>${b2}</small>` : ""}</button>`;
    }
    return `${cabeza}${datos}<div class="kc">${mandos}</div>`;
  }
  const PREG_CORTA: Record<string, string> = { medio: "Medio", duro: "Duro", trafico: "Tráfico" };
  /** Libres y clasificación: la tarjeta de un piloto, con la misma forma que en carrera. */
  function tarjetaSesion(c: Car, i: number, ord: Car[]): string {
    const pos = ord.indexOf(c) + 1, t = c.tyres, r = c.run;
    const cab = (dentro: string) => cabeceraTarjeta(c, i, String(pos), dentro);
    const best = quali ? c.bestByPart[c.eliminated ? c.elimPart! : sess.part] : c.best, hay = best !== undefined && isFinite(best);
    if (c.eliminated) return cab(`<span class="kfin">Eliminado en ${esc(sess.parts[c.elimPart!]?.name ?? "")} · sale ${pos}.º${hay ? ` · ${fmtLap(best!)}` : ""}</span>`);
    if (c.loc === "out") return cab(`<span class="kfin">Fuera${c.retireReason ? ` · ${esc(c.retireReason)}` : ""}</span>`);
    const lanzado = c.loc === "track" && r?.phase === "push" && c.lapStart > 0;
    const lt = c.lapTimes[c.lapTimes.length - 1];
    // los sectores se quedan unos segundos al acabar la vuelta (también si enlaza otra, hasta su primer parcial)
    const fin = fly.get(c.id)?.result, reciente = !!fin && fin.part === sess.part && (performance.now() - fin.real < 9000 || sess.t - fin.t < 15);
    const enCurso = lanzado && (!reciente || c.secCur.some((x) => !isNaN(x)));
    // en medio de la cabecera: la tanda, los sectores de la vuelta lanzada o qué está haciendo
    let centro: string;
    if (c.loc === "track" && r && (r.kind === "long" || r.kind === "test")) {
      centro = `<span class="kprog"><i style="width:${((100 * r.done) / Math.max(1, r.pushLaps)).toFixed(1)}%"></i><span>${r.kind === "test" ? "Piezas" : "Larga"} ${r.done}/${r.pushLaps}</span></span>`;
    } else if (enCurso || reciente) {
      centro = `<span class="ksec">${[0, 1, 2].map((j) => { const v = (enCurso ? c.secCur : fin!.secs)[j]; return `<i class="${isNaN(v) ? "" : tcls(v, c.secBest[j], sess.secBest[j])}">${isNaN(v) ? "" : v.toFixed(3)}</i>`; }).join("")}</span>`;
    } else {
      let txt = c.loc === "track" && r ? (PHASE_SHORT[r.phase] ?? phaseName(c)) + (r.kind !== "quali" ? ` · ${(RUN_SHORT[r.kind] ?? "").toLowerCase()}` : "") : phaseName(c), goma = "";
      if (c.loc === "garage" && quali) { const n = attempts(c); txt = n === 0 ? "Garaje · ya no llega" : n === 1 ? "Garaje · último intento" : `Garaje · le da para ${n} intentos`; }
      else if (c.loc === "garage") {
        const q = c.queue[0], st = q ? c.e.sets.find((x) => x.id === q.setId) : undefined;
        txt = q ? `Garaje · luego ${(RUN_SHORT[q.kind] ?? "").toLowerCase()}${q.kind === "long" || q.kind === "test" ? ` ${q.pushLaps} v` : ""}` : c.auto ? "Garaje · sin más tandas" : "Garaje · elige tanda";
        if (st) goma = ` ${tyreHtml(st.c)}`;
      }
      centro = `<span class="kest">${txt}${goma}</span>`;
    }
    // a la derecha: la diferencia en la vuelta lanzada, el margen con el corte o la última vuelta
    const dl = liveDelta(c), ci = quali ? cutInfo(c) : null;
    const der = dl !== null ? `<span class="${dl < 0 ? "green" : "yellow"}" title="Contra su mejor vuelta">${signed3(dl)}</span>`
      : lt && isFinite(lt) ? `<span class="${!c.lastLapValid ? "dim" : lt <= sess.bestLap + 1e-6 ? "purple" : lt <= c.best + 1e-6 ? "green" : ""}" title="Última vuelta">${fmtLap(lt)}</span>` : "";
    const goma = t && c.loc !== "garage" ? `${tyreHtml(t.c)}<span class="kvida">${t.laps} v · <b class="${lifeLeft(t) < 25 ? "redt" : ""}">${lifeLeft(t)}%</b></span>` : "";
    const cabeza = cab(`${goma}${centro}<span class="kult">${der}</span>`);
    const cel = (k: string, v: string, tip = "", extra = "") => `<div class="kd"${tip ? ` title="${esc(tip)}"` : ""}><i>${k}${extra}</i><b>${v}</b></div>`;
    const mejor = cel("Mejor", hay ? `<span class="${best! <= sess.bestLap + 1e-6 ? "purple" : ""}">${fmtLap(best!)}</span>` : `<span class="dim">—</span>`);
    const ruedas = t ? `<div class="kd kr" title="Temperatura: traseras ${t.R.tBulk.toFixed(0)}°, delanteras ${t.F.tBulk.toFixed(0)}°"><i>${tyreCar(t)}</i><b><span>${t.R.tBulk.toFixed(0)}°</span><span>${t.F.tBulk.toFixed(0)}°</span></b></div>` : cel("Ruedas", `<span class="dim">—</span>`);
    const cerrado = sess.canQueueAtPitExit();
    const enColaLuz = c.loc === "lane_out" && !!c.lane?.waitLight;
    const puede = sess.remaining() > 0 && ((sess.flag !== "red" && !cerrado && (c.loc === "garage" || !quali)) || (cerrado && c.loc === "garage"));
    const boton = (a: string, txt: string, cls = "", on = true, tip = "") => `<button class="ks ${cls}" data-a="${a}" data-i="${i}" ${on ? "" : "disabled"}${tip ? ` title="${esc(tip)}"` : ""}>${txt}</button>`;
    const quien = `<div class="kq" role="group" aria-label="Quién lleva el programa"><button data-a="auto" data-v="1" data-i="${i}" class="${c.auto ? "on" : ""}" aria-pressed="${c.auto}" title="El equipo decide cuándo sale y con qué">Equipo</button><button data-a="auto" data-v="0" data-i="${i}" class="${c.auto ? "" : "on"}" aria-pressed="${!c.auto}" title="Tú decides cuándo sale y con qué">Yo</button></div>`;
    let datos: string, mandos: string;
    if (quali) {
      const pole = ord[0]?.bestByPart[sess.part], w = (cls: string, x: string) => `<small class="${cls}">${x}</small>`;
      const corte = ci ? cel("Corte", !hay ? `<span class="dim">—</span>${w("dim", "sin tiempo")}` : ci.d === null ? `<span class="green">dentro</span>` : `${ci.inside ? "−" : "+"}${Math.abs(ci.d).toFixed(3)}${w(!ci.inside ? "redt" : Math.abs(ci.d) < 0.1 ? "yellow" : "green", ci.inside ? (Math.abs(ci.d) < 0.1 ? "justo" : "dentro") : "fuera")}`, "Lo que le sobra con el primero que cae, o lo que le falta para el último que pasa")
        : cel("Pole", hay && pos === 1 ? `<span class="purple">es suya</span>` : hay && pole !== undefined && isFinite(pole) ? `+${(best! - pole).toFixed(3)}` : `<span class="dim">—</span>`);
      const comp = sess.parts[sess.part]?.compound ?? "S", nuevos = c.e.sets.filter((x) => x.c === comp && !x.returned && x.laps === 0).length;
      const n = attempts(c), enPista = c.loc === "track" && !!r;
      datos = `<div class="ki">${mejor}${corte}${ruedas}${cel(`${COMPOUNDS[comp].name}s`, `<span class="${nuevos ? "" : "redt"}">${nuevos}</span>${w("dim", nuevos === 1 ? "nuevo" : "nuevos")}`)}${enPista ? cel("Lanzada", `${Math.min(r!.done + 1, r!.pushLaps)} / ${r!.pushLaps}`) : cel("Intentos", `<span class="${n === 0 ? "redt" : n === 1 ? "yellow" : ""}">${n}</span>`)}</div>`;
      mandos = c.loc === "garage" ? boton("go", cerrado ? "🔴 A la cola del semáforo" : n === 0 ? "Salir" : n === 1 ? "Salir · último intento" : `Salir · ${n} intentos`, cerrado || !c.auto ? "go" : "", puede, cerrado ? "Saca el coche hasta el semáforo rojo del pit-lane para salir en cuanto se ponga verde" : "")
        : enColaLuz ? boton("unq", "Volver al garaje", "eq", true, "Retira el coche de la cola del semáforo rojo")
        : boton("in", lanzado ? "Abortar y entrar" : "Entrar", "", c.loc === "track" && r?.phase !== "in");
    } else {
      // libres: lo que sabe el equipo de cada compuesto es para lo que sirven
      const comp = t && DRY.includes(t.c) ? t.c : null, sl = setupLive();
      const sabe = comp ? cel(`Datos ${COMPOUNDS[comp].name.toLowerCase()}`, `<span class="${knowCls(knowPct(c, comp))}">±${knowPct(c, comp)} %</span>`, "Lo que se puede equivocar tu equipo con el desgaste de esa goma. Las tandas largas lo bajan")
        : cel("Datos", DRY.map((x) => `<span class="${knowCls(knowPct(c, x))}" title="${COMPOUNDS[x].name}: ±${knowPct(c, x)} %">${COMPOUNDS[x].short}</span>`).join(""));
      const regl = sl ? cel("Reglaje", `<span class="${setupCls(sl.h)}">±${fmtStep(sl.h).replace("+", "")}</span>`, setupTip(sl)) : cel("Vueltas", String(c.sessionLaps));
      datos = `<div class="ki">${cel("Última", lt ? `<span class="${c.lastLapValid ? "" : "dim"}">${fmtLap(lt)}</span>` : `<span class="dim">—</span>`, `Gasolina: ${c.fuel.toFixed(0)} kg`, `<span class="kgas">${SURTIDOR}${c.fuel.toFixed(0)}</span>`)}${mejor}${ruedas}${sabe}${regl}</div>`;
      const cola = c.auto ? 0 : c.queue.length;
      const preg = kind !== "TEST" ? boton("preg", `❓ ${c.pregunta ? PREG_CORTA[c.pregunta] : "Pregunta"}`, "eq", true, `Lo que quieres que respondan los libres${c.pregunta ? `: ${PREGUNTAS[c.pregunta]}` : ""}. Toca para cambiarla`) : "";
      mandos = (c.loc === "garage" ? boton("go", cerrado ? "🔴 A la cola del semáforo" : "Salir a pista", cerrado || !c.auto ? "go" : "", puede, cerrado ? "Lleva el coche hasta el semáforo rojo del pit-lane para salir en cuanto se ponga verde" : "")
        : enColaLuz ? boton("unq", "Volver al garaje", "eq", true, "Retira el coche de la cola del semáforo rojo")
        : boton("go", cola ? `En cola: ${cola}` : "Programar otra", "", puede, "Programar la siguiente tanda: sale en cuanto vuelva al garaje") + boton("in", "Entrar", "eq", c.loc === "track", "Cortar la tanda y volver al garaje")) + preg;
    }
    return `${cabeza}${datos}<div class="kc">${mandos}${quien}</div>`;
  }
  function renderDrivers(ordIn?: Car[]) {
    const ord = ordIn ?? (race ? sess.order() : sess.timingOrder()), cars = mine();
    if (!drvEl.dataset.built) {
      drvEl.dataset.built = "1";
      drvEl.innerHTML = cars.map((c) => `<section class="kcard" data-card="${c.id}" aria-label="${esc(c.d.nombre)}" style="--tc:${c.team.color};--tci:${luminance(c.team.color) > 0.5 ? "#0d1015" : "#ffffff"}"></section>`).join("");
      cardEls.clear();
      drvEl.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => cardEls.set(Number(el.dataset.card), el));
    }
    cars.forEach((c, i) => { if (race) anotaTanda(c); const el = cardEls.get(c.id); if (el) setHtml(el, race ? tarjetaCarrera(c, i, ord) : tarjetaSesion(c, i, ord)); });
  }
  drvEl.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    const c = mine()[Number(b.dataset.i)];
    if (!c) return;
    const a = b.dataset.a;
    if (a === "push") { buzz(HAPTIC.tap); ritmoOrden(c, () => { c.autoPush = false; c.push = Number(b.dataset.v); }); }
    if (a === "pil") pilotsSheet();
    if (a === "box") c.retiring ? pilotsSheet() : boxSheet(c);
    if (a === "let") letPass(c);
    if (a === "ahorro") { buzz(HAPTIC.tap); ritmoOrden(c, () => { c.autoPush = false; c.push = 0; c.engine = 0; }); }
    if (a === "averia" && c.fault) { buzz(HAPTIC.tap); const lim = c.fault.lvl > 0.7 ? 0 : 1; ritmoOrden(c, () => { c.autoPush = false; c.engine = 0; c.push = Math.min(c.push, lim); }); }
    if (a === "cuidar") { buzz(HAPTIC.tap); ritmoOrden(c, () => { c.autoPush = false; c.push = Math.min(c.push, 1); }); }
    if (a === "defender") { buzz(HAPTIC.tap); c.fight = "defend"; defensaPedida.add(c.id); ordenRadio(c, "defender"); }
    if (a === "planb") { buzz(HAPTIC.tap); if (sess.activatePlanB(c)) showToast(`📋 ${c.d.abrev}: Plan B activado`, 3000, "Muro"); }
    if (a === "eng") { buzz(HAPTIC.tap); c.engine = (c.engine + 1) % 3; }
    if (a === "ers") { buzz(HAPTIC.tap); if (c.autoErs) { c.autoErs = false; c.ers = 2; c.ersHasta = undefined; } else if (c.ers === 2) { c.ers = 0; } else { c.autoErs = true; c.ersHasta = undefined; } }
    if (a === "planb" || a === "averia" || a === "cuidar" || a === "defender" || a === "box") alertMemo.delete(c.id);
    if (a === "gomas") { buzz(HAPTIC.tap); c.scTyres = c.scTyres === undefined ? "warm" : c.scTyres === "warm" ? "care" : undefined; }
    if (a === "red") redSheet(c);
    if (a === "go") quali ? qualiSheet(c) : practiceSheet(c);
    if (a === "unq") { if (sess.cancelPitQueue(c)) showToast(`📻 ${c.d.abrev} vuelve al garaje.`, 2200); }
    if (a === "in") { sess.abortRun(c); showToast(`📻 ${c.d.abrev}: "Entendido, entro a boxes."`, 2500); }
    if (a === "preg") {
      const order: (Car["pregunta"])[] = [undefined, "medio", "duro", "trafico"];
      c.pregunta = order[(order.indexOf(c.pregunta) + 1) % order.length];
      // si lo lleva el equipo, rehace lo que queda del programa con la pregunta
      if (c.auto) { c.queue = []; teamTakesOver(sess, c); }
      showToast(c.pregunta ? `❓ ${c.d.abrev}: ${PREGUNTAS[c.pregunta]}${c.auto ? "" : " (el equipo la responde si le das el programa)"}` : `❓ ${c.d.abrev}: sin pregunta, el programa de siempre`, 3000);
    }
    if (a === "auto" && c.auto !== (b.dataset.v === "1")) {
      // al devolverle el programa al equipo, este lo rehace con lo que aún cabe en la sesión
      if (c.auto) { c.auto = false; c.queue = []; } else teamTakesOver(sess, c);
      showToast(c.auto ? `🤖 El equipo lleva el programa de ${c.d.abrev}` : `🎮 Tú llevas a ${c.d.abrev}`, 2500);
    }
    renderDrivers();
  });

  // --------------------------------------------------------------- hojas
  /** ¿Tiene sentido ahora un neumático de agua? Si no, intermedios y lluvia van plegados. */
  const wetNow = () => sess.avgWater() > WET.si * 0.4 || sess.maxRainOnTrack() > 0.3;
  /**
   * Juegos para elegir, agrupados: los iguales son un solo botón con su número (ocho blandos
   * nuevos no son ocho botones). Debajo de cada uno, la barra de goma que le queda, como en la
   * tarjeta del piloto. Con pista seca, los de agua quedan plegados al final.
   */
  function setButtons(c: Car, filter: (s: TyreSet) => boolean, selected?: string) {
    const sets = c.e.sets.filter((s) => !s.returned && !s.conditionalWet && filter(s)).sort((a, b) => ALL.indexOf(a.c) - ALL.indexOf(b.c) || setWear(a) - setWear(b));
    if (!sets.length) return `<div class="dim small" style="margin:8px 0">No quedan juegos.</div>`;
    const groups = groupSets(sets);
    const btn = (g: (typeof groups)[number]) => {
      const sel = g.sets.find((s) => s.id === selected);
      const s = sel ?? g.sets[0];
      return `<button data-set="${s.id}" class="${sel ? "on" : ""}">${tyreHtml(g.c, true)}<span>${COMPOUNDS[g.c].name}${compoundTag(g.c) ? ` <small class="dim">${compoundTag(g.c)}</small>` : ""}</span><span class="dim">${setLabel(s)}</span>${g.sets.length > 1 ? `<span class="cnt">×${g.sets.length}</span>` : ""}<i class="lifebar"><i style="width:${lifeLeft(s)}%;background:${wearColor(s)}"></i></i></button>`;
    };
    const fold = !wetNow();
    const main = groups.filter((g) => !fold || DRY.includes(g.c) || g.sets.some((s) => s.id === selected));
    const rest = groups.filter((g) => !main.includes(g));
    const nRest = rest.reduce((a, g) => a + g.sets.length, 0);
    return `<div class="opts">${main.map(btn).join("")}</div>${rest.length ? `<details class="fold"><summary>Intermedios y lluvia · ${nRest} juegos (la pista está seca)</summary><div class="opts">${rest.map(btn).join("")}</div></details>` : ""}`;
  }
  function open(html: string, wire: (el: HTMLElement, close: () => void) => void, onClosed?: () => void) {
    sheetOpen = true;
    const { el, close } = sheet(html, () => { sheetOpen = false; onClosed?.(); renderDrivers(); updateSideBadges(); });
    wire(el, close);
  }
  /**
   * Juegos para elegir en los menús de parada, de tanda y de salida: el mejor de cada compuesto que va con la pista, a la
   * vista; los demás usados y los de otra pista, plegados. `sub` cambia la línea pequeña de los nuevos.
   */
  function eligeGoma(sets: TyreSet[], sub?: (k: Compound) => string) {
    const grupos = groupSets([...sets].sort((a, b) => ALL.indexOf(a.c) - ALL.indexOf(b.c) || setWear(a) - setWear(b)));
    const agua = sess.avgWater(), vale = (k: Compound) => (wetNow() ? !DRY.includes(k) || agua < WET.si * 1.5 : DRY.includes(k));
    const cara = grupos.filter((g, k) => vale(g.c) && grupos.findIndex((x) => x.c === g.c) === k);
    const usados = grupos.filter((g) => vale(g.c) && !cara.includes(g)), otros = grupos.filter((g) => !vale(g.c));
    const html = (sel: string | undefined) => {
      const boton = (g: (typeof grupos)[number]) => {
        const x = g.sets.find((y) => y.id === sel) ?? g.sets[0];
        return `<button data-set="${x.id}" class="${x.id === sel ? "on" : ""}" aria-pressed="${x.id === sel}">${tyreHtml(g.c, true)}<b>${COMPOUNDS[g.c].name}</b><small>${x.laps ? setLabel(x) : sub?.(g.c) ?? `${g.sets.length} ${g.sets.length === 1 ? "nuevo" : "nuevos"}`}</small></button>`;
      };
      const mas = (t: string, gs: typeof grupos) => (gs.length ? `<details><summary>${t} (${gs.reduce((a, g) => a + g.sets.length, 0)})</summary><div class="bx-ty">${gs.map(boton).join("")}</div></details>` : "");
      return `${cara.length ? `<div class="bx-ty">${cara.map(boton).join("")}</div>` : `<div class="dim">No quedan juegos para esta pista.</div>`}<div class="bx-mas">${mas("Usados", usados)}${mas(wetNow() ? "De seco" : "Lluvia", otros)}</div>`;
    };
    return { cara, vale, html };
  }
  /** Marca en un menú la opción elegida de un grupo de botones. */
  const marcaOpcion = (el: HTMLElement, sel: string, on: (b: HTMLElement) => boolean) => el.querySelectorAll<HTMLElement>(sel).forEach((b) => { const v = on(b); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); });
  /**
   * Menú de parada (carrera): qué pasa si para, la goma, cómo parar y un botón para confirmar. Sale elegida la goma del
   * plan o la del consejo del estratega. De cada compuesto se enseña el juego nuevo; los usados y los que no van con la
   * pista de ahora quedan plegados.
   */
  function boxSheet(c: Car) {
    const left = sess.laps - sess.lapsDone(c);
    const sp = c.servePen, underSc = sess.flag === "sc" || sess.flag === "vsc" || sess.flag === "sc_in";
    const sets = c.e.sets.filter((x) => !x.returned && !x.conditionalWet && x !== c.tyres && !x.punctured);
    const { vale, html: gomas } = eligeGoma(sets);
    const adv = c.advice && sess.lapsDone(c) - c.advice.lap <= 1 ? c.advice.setId : undefined;
    const pide = sets.find((x) => x.id === c.pitRequest)?.id ?? sets.find((x) => x.id === adv)?.id ?? planBox(c)?.set.id;
    // cuándo: esta vuelta o una de más adelante (sale la programada, si la hay)
    const estaVuelta = () => sess.lapsDone(c) + 1, ultima = Math.max(estaVuelta(), sess.laps - 1);
    let cuando = c.pitAt && !c.pitRequest ? Math.max(estaVuelta(), c.pitAt.lap) : estaVuelta(), ahora = cuando <= estaVuelta();
    const vueltaPlan = () => (c.plan.stints[c.stops + 1] ? c.plan.stints[c.stops].endLap : 0);
    const previo = sets.find((x) => x.id === c.pitAt?.setId)?.id;
    let sel = previo && !c.pitRequest ? previo : pide && sets.some((x) => x.id === pide && (vale(x.c) || x.id === c.pitRequest)) ? pide : undefined;
    // qué pasa si para
    const o = stopOptions(sess, c)[0], pierde = `${n1(pitLoss(sess, c))} s`;
    const falta = kind === "RACE" && sess.avgWater() < WET.si && !ruleSatisfied(c);
    const sig = c.plan.stints[c.stops + 1];
    const plan = wetNow() || (c.tyres && !DRY.includes(c.tyres.c)) ? "la parada depende de la pista" : adv ? `<span class="yellow">el estratega pide parar</span>` : falta && !sig ? `<span class="yellow">te falta usar otro compuesto</span>` : sig ? `el plan es parar en la v${c.plan.stints[c.stops].endLap}` : "el plan es no parar";
    const quePasa = o ? `<div class="bx-res">Sales <b>P${o.pos}</b>${o.ahead ? `, a ${n1(o.ahead.gap)} s de ${esc(o.ahead.car.d.abrev)}${o.ahead.tyre ? ` ${tyreHtml(o.ahead.tyre)}` : ""}` : ", en cabeza"}<br><span class="redt">Pierdes ${pierde}</span> <span class="dim">· ${plan}</span></div>` : "";
    // normal o rápida, con el aviso que toque (tráfico a la salida, doble parada)
    if (c.pitMode === 0) c.pitMode = 1; // partidas de antes
    const mate = mine().find((x) => x !== c && (x.loc === "pit" || !!x.pitRequest)), gh = ghosts.get(c.id);
    const cerca = gh ? sess.intervals().filter((x) => x.car !== c && x.car.loc === "track" && Math.abs(x.gap - gh.at) < 1).sort((a, b) => Math.abs(a.gap - gh.at) - Math.abs(b.gap - gh.at))[0] : undefined;
    const modo = (k: number, t: string) => `<button data-pm="${k}" class="${(c.pitMode ?? 1) === k ? "on" : ""}"><b>${PIT_MODE_NAMES[k]}</b><small>${t}</small></button>`;
    const modos = `<div class="bx-modo">${modo(1, mate ? `doble parada con ${esc(mate.d.abrev)}` : "segura")}${modo(2, cerca ? `sales con ${esc(cerca.car.d.abrev)}: arriesgada` : "−0,25 s · falla casi el doble")}</div>`;
    const cumplir = sp ? `<button class="bx-pen" id="servepen"${underSc ? " disabled" : ""}>Cumplir ${sp.kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"}<small>${underSc ? "solo con bandera verde" : `quedan ${sp.lapsLeft} v · sin cambiar gomas`}</small></button>` : "";
    open(`<div class="bx"><div class="bx-h"><b>Parada de ${esc(c.d.abrev)}</b><span class="dim">quedan ${left} v</span></div>
      ${cumplir}${quePasa}
      ${gomas(sel)}
      <div class="bx-cuando"><button data-cv="-1" aria-label="Una vuelta antes">−</button><button data-cp title="Cambia entre esta vuelta y la del plan"><b id="bxv"></b><small id="bxs"></small></button><button data-cv="1" aria-label="Una vuelta después">+</button></div>
      ${modos}
      ${c.wing > 0 ? noseRow(c, left) : ""}
      <div class="bx-fin">${c.pitRequest || c.pitAt ? `<button id="cancel">Anular parada</button>` : ""}<button class="bx-ok" id="boxok"></button></div></div>`, (el, close) => {
      const ok = el.querySelector<HTMLButtonElement>("#boxok")!;
      const pinta = () => {
        el.querySelectorAll<HTMLElement>("[data-set]").forEach((b) => { const on = b.dataset.set === sel; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
        const x = sets.find((y) => y.id === sel);
        ok.disabled = !x;
        if (ahora || cuando <= estaVuelta()) { cuando = estaVuelta(); ahora = true; }
        el.querySelector("#bxv")!.textContent = ahora ? "Esta vuelta" : `Vuelta ${cuando}`;
        const enPlan = vueltaPlan(), faltan = cuando - estaVuelta();
        el.querySelector("#bxs")!.textContent = ahora ? (enPlan > cuando ? `toca para la del plan: v${enPlan}` : "entra al final de la vuelta") : `dentro de ${faltan} ${faltan === 1 ? "vuelta" : "vueltas"}${enPlan === cuando ? " · la del plan" : ""}`;
        el.querySelectorAll<HTMLButtonElement>("[data-cv]").forEach((b) => (b.disabled = b.dataset.cv === "-1" ? ahora : cuando >= ultima));
        ok.textContent = !x ? "Elige neumáticos" : ahora ? `${c.pitRequest === x.id ? "Mantener la parada con" : "Parar esta vuelta con"} ${COMPOUNDS[x.c].name.toLowerCase()}` : `Parar en la v${cuando} con ${COMPOUNDS[x.c].name.toLowerCase()}`;
      };
      el.querySelectorAll<HTMLButtonElement>("[data-cv]").forEach((b) => (b.onclick = () => {
        buzz(HAPTIC.tap);
        cuando = Math.min(ultima, Math.max(estaVuelta(), cuando + Number(b.dataset.cv)));
        ahora = cuando <= estaVuelta();
        pinta();
      }));
      el.querySelector<HTMLButtonElement>("[data-cp]")!.onclick = () => {
        buzz(HAPTIC.tap);
        cuando = ahora ? Math.min(ultima, Math.max(estaVuelta(), vueltaPlan())) : estaVuelta();
        ahora = cuando <= estaVuelta();
        pinta();
      };
      pinta();
      el.querySelectorAll<HTMLButtonElement>("[data-set]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); sel = b.dataset.set; pinta(); }));
      ok.onclick = () => {
        const x = sets.find((y) => y.id === sel);
        // mientras se elegía ha podido entrar a boxes o quedarse fuera
        if (x && c.loc === "track" && !ahora && cuando > estaVuelta()) programa(c, cuando, x);
        else if (x && c.loc === "track" && c.pitRequest !== x.id) requestBox(c, x);
        close();
      };
      const spb = el.querySelector<HTMLButtonElement>("#servepen");
      if (spb && sp) spb.onclick = () => { buzz(HAPTIC.tap); c.pitRequest = sp.kind === "dt" ? PIT_DT : PIT_SG; close(); };
      const cb = el.querySelector<HTMLButtonElement>("#cancel");
      if (cb) cb.onclick = () => { buzz(HAPTIC.tap); c.pitRequest = null; c.pitAt = undefined; ordenRadio(c, "anula"); close(); };
      el.querySelectorAll<HTMLButtonElement>("[data-pm]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); c.pitMode = Number(b.dataset.pm); el.querySelectorAll<HTMLElement>("[data-pm]").forEach((x) => x.classList.toggle("on", x === b)); }));
      el.querySelectorAll<HTMLButtonElement>("[data-nose]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); c.nose = b.dataset.nose as Car["nose"]; el.querySelectorAll<HTMLElement>("[data-nose]").forEach((x) => x.classList.toggle("on", x === b)); }));
    });
  }
  /** Alerón dañado: cambiar el morro en esta parada o no (el mismo mando que en la hoja de pilotos). */
  function noseRow(c: Car, left: number) {
    const loss = sess.wingLoss(c);
    const cur = c.nose ?? "auto";
    const autoDoes = loss * left > NOSE_TIME ? "lo cambia" : "no lo cambia";
    const opts: [NonNullable<Car["nose"]>, string][] = [["auto", "Auto"], ["yes", "Cambiar"], ["no", "Dejar"]];
    return `<div class="row small" style="gap:6px;margin:2px 0 4px"><span class="dim">Morro</span><div class="seg">${opts.map(([v, n]) => `<button data-nose="${v}" class="${cur === v ? "on" : ""}">${n}</button>`).join("")}</div></div><div class="small dim" style="margin-bottom:6px">Alerón dañado: <b class="yellow">−${loss.toFixed(1).replace(".", ",")} s</b> por vuelta (~${(loss * left).toFixed(0)} s hasta el final). Cambiar el morro suma ${String(NOSE_TIME).replace(".", ",")} s a la parada. En automático, el equipo ${autoDoes}.</div>`;
  }
  // bandera roja: con el coche parado en la fila del pit-lane, neumáticos y morro sin perder nada
  function redSheet(c: Car) {
    if (!sess.redHeld(c)) return;
    redOffered.add(c.id);
    const sw = sess.sectorWater();
    const left = sess.laps - sess.lapsDone(c);
    const nose = c.wing > 0
      ? `<div class="row" style="margin:8px 0;gap:8px"><span class="grow small">Alerón dañado: <b class="yellow">−${sess.wingLoss(c).toFixed(1)} s</b> por vuelta</span><button class="yellow" id="nose">Cambiar morro</button></div>`
      : `<div class="small dim" style="margin:6px 0">Morro en buen estado.</div>`;
    open(`<div class="row"><span class="tab">Bandera roja</span><b class="up grow">${esc(c.d.abrev)}</b><span class="dim small">quedan ${left} v</span></div>
      <div class="small dim" style="margin-top:4px">Parado en la fila del pit-lane. Se pueden cambiar neumáticos y el morro sin perder tiempo; al reanudarse sale detrás del coche de seguridad y, tras una vuelta, salida parada desde la parrilla. Agua S1·S2·S3: ${sw.map((x) => x.toFixed(2)).join(" · ")} mm. Lisos hasta ~0,15 mm, intermedios hasta ~1 mm.</div>
      ${nose}
      ${setButtons(c, (s) => !s.punctured, c.tyres?.id)}
      <button data-close style="width:100%">${c.wing > 0 ? "Seguir sin cambiar el morro" : "Mantener neumáticos"}</button>`, (el, close) => {
      const nb = el.querySelector<HTMLButtonElement>("#nose");
      if (nb) nb.onclick = () => {
        if (sess.redFlagNose(c)) { buzz(HAPTIC.pit); showToast(`${c.d.abrev}: morro nuevo.`, 2500, "Boxes"); }
        close();
        // y si quiere, también las gomas
        setTimeout(() => { if (sess.redHeld(c)) redSheet(c); }, 50);
      };
      el.querySelectorAll<HTMLButtonElement>("[data-set]").forEach((b) => (b.onclick = () => {
        if (b.dataset.set !== c.tyres?.id && sess.redFlagChange(c, b.dataset.set!)) { buzz(HAPTIC.pit); showToast(`${c.d.abrev}: neumáticos cambiados.`, 2500, "Boxes"); }
        close();
      }));
    }, () => setTimeout(offerRed, 300));
  }
  /** Al llegar cada uno de tus coches a la fila del pit-lane, se abre su menú (una vez por bandera roja). */
  const redOffered = new Set<number>();
  function offerRed() {
    if (!race) return;
    if (sess.flag !== "red") { redOffered.clear(); return; }
    if (sheetOpen || skipping) return;
    const c = mine().find((x) => sess.redHeld(x) && !redOffered.has(x.id));
    if (c) redSheet(c);
  }
  /** Clasificación: con qué goma y a cuántas lanzadas sale, y si da tiempo. */
  function qualiSheet(c: Car) {
    const part = sess.parts[sess.part], water = sess.avgWater();
    const seguidas = water > WET.si * 0.5; // en mojado se encadenan, sin vuelta de enfriamiento
    const lap = isFinite(c.best) ? c.best : sess.lapRefRace, out = lap * 1.25, cool = seguidas ? 0 : lap * 1.25;
    /** Margen (s) con que empezaría la última de n lanzadas; negativo: no da tiempo. */
    const fits = (n: number) => sess.remaining() - (out + (n - 1) * (lap + cool));
    const nuevoObl = (sess.opt.year ?? 2026) >= 2027 && sess.kind === "SQ" && part.compound === "M" && water <= WET.si;
    const sets = c.e.sets.filter((x) => !x.returned && !x.conditionalWet && !x.reservedQ3 && (!part.compound || water > WET.si || (x.c === part.compound && (!nuevoObl || x.laps === 0))));
    const { cara, html: gomas } = eligeGoma(sets);
    let laps = 1, sel: string | undefined = cara[0]?.sets[0].id;
    const ci = cutInfo(c), pos = sess.timingOrder().indexOf(c) + 1, best = c.bestByPart[sess.part], hay = best !== undefined && isFinite(best);
    const donde = !hay ? "Aún no tiene tiempo" : `Está <b>${pos}.º</b>${ci && ci.d !== null ? `, ${ci.inside ? "con" : "a"} <b>${n1000(ci.d)} s</b> ${ci.inside ? "de margen con el corte" : "del corte"}` : ""}`;
    const obl = part.compound && water <= WET.si ? `<br><span class="yellow">Obligatorio: ${COMPOUNDS[part.compound].name.toLowerCase()}${nuevoObl ? " nuevo" : ""}</span>` : "";
    const tiempo = (n: number) => { const m = fits(n); return m < 0 ? `<span class="redt">No da tiempo: la última empezaría con la bandera fuera</span>` : m < lap * 0.15 ? `<span class="yellow">Muy justo: sobran ${Math.round(m)} s</span>` : `<span class="green">Da tiempo</span> <span class="dim">· sobra ${fmtClock(m)}</span>`; };
    open(`<div class="bx"><div class="bx-h"><b>Salida de ${esc(c.d.abrev)}</b><span class="dim">${part.name} · ${fmtClock(sess.remaining())}</span></div>
      <div class="bx-res">${donde}<br><span id="cabe"></span>${obl}</div>
      <div id="gomas">${gomas(sel)}</div>
      <div class="bx-op">${[1, 2, 3].map((n) => `<button data-n="${n}"><b>${n} ${n === 1 ? "lanzada" : "lanzadas"}</b><small>${fits(n) < 0 ? "no da tiempo" : n === 1 ? "y a boxes" : seguidas ? "seguidas" : n === 2 ? "una de enfriar" : "dos de enfriar"}</small></button>`).join("")}</div>
      <div class="bx-fin"><button class="bx-ok" id="go"></button></div></div>`, (el, close) => {
      const ok = el.querySelector<HTMLButtonElement>("#go")!;
      const pinta = () => {
        marcaOpcion(el, "[data-set]", (b) => b.dataset.set === sel);
        marcaOpcion(el, "[data-n]", (b) => Number(b.dataset.n) === laps);
        el.querySelector("#cabe")!.innerHTML = tiempo(laps);
        const x = sets.find((y) => y.id === sel);
        const enCola = sess.canQueueAtPitExit();
        ok.disabled = !x;
        ok.textContent = x ? `${enCola ? "🔴 A la cola del semáforo" : "Salir"} con ${COMPOUNDS[x.c].name.toLowerCase()} ${x.laps ? "usado" : "nuevo"}` : "Elige neumáticos";
      };
      pinta();
      el.querySelectorAll<HTMLButtonElement>("[data-set]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); sel = b.dataset.set; pinta(); }));
      el.querySelectorAll<HTMLButtonElement>("[data-n]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); laps = Number(b.dataset.n); pinta(); }));
      ok.onclick = () => {
        c.auto = false;
        const enCola = sess.canQueueAtPitExit();
        const va = sess.startRun(c, { kind: "quali", setId: sel!, pushLaps: laps, fuel: 10 + laps * 2 * sess.fuelPerLap, cool: true });
        showToast(va ? (enCola ? `🔴 ${c.d.abrev} sale a hacer cola ante el semáforo rojo.` : `📻 ${c.d.abrev} sale a pista.`) : "No puede salir ahora.", 2500);
        close();
      };
    });
  }
  const n1000 = (x: number) => Math.abs(x).toFixed(3).replace(".", ",");
  /** Libres: qué tanda hace, cuántas vueltas y con qué goma. Sale marcada la que menos conoce el equipo. */
  function practiceSheet(c: Car) {
    type Tipo = "inst" | "qsim" | "long" | "test";
    let type: Tipo = "long", laps = 8;
    const inGarage = c.loc === "garage";
    const sets = c.e.sets.filter((x) => !x.returned && !x.conditionalWet);
    const { cara, html: gomas } = eligeGoma(sets, (k) => (DRY.includes(k) ? `datos ±${knowPct(c, k)} %` : "nuevo"));
    const duda = [...cara].sort((a, b) => (DRY.includes(b.c) ? knowPct(c, b.c) : 0) - (DRY.includes(a.c) ? knowPct(c, a.c) : 0))[0];
    let sel: string | undefined = duda?.sets[0].id;
    const nombre = (x: { kind: string; pushLaps: number }) => (x.kind === "long" ? `tanda de ${x.pushLaps} v` : x.kind === "test" ? `prueba de piezas de ${x.pushLaps} v` : x.kind === "qsim" ? "sim. de clasificación" : "instalación");
    // lo que ya está programado para después (solo si el programa lo llevas tú)
    const colaHtml = () => (!c.auto && c.queue.length ? `<div class="bx-cola">${c.queue.map((x, j) => { const st = c.e.sets.find((y) => y.id === x.setId); return `<button data-unq="${j}" title="Quitar de la cola">${st ? tyreHtml(st.c) : ""} ${nombre(x)} ✕</button>`; }).join("")}</div>` : "");
    // paquete aerodinámico nuevo: también se puede salir a probarlo (vueltas que lo validan y no dan datos de gomas)
    const tipos: [Tipo, string, string][] = [["long", "Larga", "mide el desgaste"], ["qsim", "Clasificación", "vuelta rápida"], ["inst", "Instalación", "una vuelta"]];
    if (sess.pkgTest) tipos.push(["test", "Piezas", "sin datos de goma"]);
    open(`<div class="bx"><div class="bx-h"><b>Tanda de ${esc(c.d.abrev)}</b><span class="dim">quedan ${fmtClock(sess.remaining())}</span></div>
      ${inGarage ? "" : `<div class="yellow">Está en pista: saldrá en cuanto vuelva al garaje.</div>`}<div id="qbox">${colaHtml()}</div>
      <div class="bx-op">${tipos.map(([k, a, b]) => `<button data-t="${k}"><b>${a}</b><small>${b}</small></button>`).join("")}</div>
      <div class="bx-op bajo" id="vueltas">${[5, 8, 12, 16].map((n) => `<button data-n="${n}"><b>${n} v</b></button>`).join("")}</div>
      ${gomas(sel)}
      <div class="bx-fin"><button class="bx-ok" id="go"></button></div></div>`, (el, close) => {
      const ok = el.querySelector<HTMLButtonElement>("#go")!;
      const pinta = () => {
        marcaOpcion(el, "[data-set]", (b) => b.dataset.set === sel);
        marcaOpcion(el, "[data-t]", (b) => b.dataset.t === type);
        marcaOpcion(el, "[data-n]", (b) => Number(b.dataset.n) === laps);
        const conVueltas = type === "long" || type === "test";
        el.querySelector<HTMLElement>("#vueltas")!.hidden = !conVueltas;
        const x = sets.find((y) => y.id === sel);
        const enCola = inGarage && sess.canQueueAtPitExit();
        ok.disabled = !x;
        ok.textContent = x ? `${enCola ? "🔴 Al semáforo rojo" : inGarage ? "Salir" : "Programar"}: ${conVueltas ? `${laps} vueltas` : type === "qsim" ? "clasificación" : "instalación"} con ${COMPOUNDS[x.c].name.toLowerCase()}` : "Elige neumáticos";
      };
      const cola = () => el.querySelectorAll<HTMLButtonElement>("[data-unq]").forEach((b) => (b.onclick = () => { c.queue.splice(Number(b.dataset.unq), 1); el.querySelector("#qbox")!.innerHTML = colaHtml(); cola(); }));
      pinta(); cola();
      el.querySelectorAll<HTMLButtonElement>("[data-t]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); type = b.dataset.t as Tipo; pinta(); }));
      el.querySelectorAll<HTMLButtonElement>("[data-n]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); laps = Number(b.dataset.n); pinta(); }));
      el.querySelectorAll<HTMLButtonElement>("[data-set]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); sel = b.dataset.set; pinta(); }));
      ok.onclick = () => {
        const set = sets.find((x) => x.id === sel)!;
        const run = makeRun(sess, c, type, set.c, type === "long" || type === "test" ? laps : type === "qsim" ? 2 : 1, 0, set.id);
        // al coger tú el programa se descarta el que tenía preparado el equipo
        if (c.auto) { c.auto = false; c.queue = []; }
        const enCola = inGarage && sess.canQueueAtPitExit();
        if (!run) showToast("No puede salir ahora.", 2500);
        else if (c.loc === "garage" && !c.queue.length) showToast(sess.startRun(c, run) ? (enCola ? `🔴 ${c.d.abrev} sale a hacer cola ante el semáforo rojo.` : `📻 ${c.d.abrev} sale a pista.`) : "No puede salir ahora.", 2500);
        else { c.queue.push(run); showToast(`📋 ${c.d.abrev}: ${nombre(run)} programada para cuando vuelva.`, 3000); }
        close();
      };
    });
  }
  /**
   * Graining y ampollas tal como los conoce el equipo: lo que dice el piloto y lo que ve la telemetría,
   * no el valor real (eso solo se sabe al quitar el juego y mirarlo).
   */
  /**
   * Confianza del piloto (`c.conf`, de −1 a 1): sube al adelantar y baja con los errores; cambia hasta un ±35 % la
   * probabilidad de error y algo el ritmo. Solo se enseña cuando se nota.
   */
  function confHtml(c: Car): string {
    const v = c.conf ?? 0;
    if (Math.abs(v) < 0.25) return "";
    const pct = Math.round(Math.abs(v) * 35);
    return v > 0 ? `<span class="green" title="Confiado: comete un ${pct} % menos de errores">😎</span>` : `<span class="redt" title="Nervioso: comete un ${pct} % más de errores">😬</span>`;
  }
  function feelHtml(c: Car, k: number) {
    const f = c.tyreFeel;
    if (!f || f.set !== c.tyres?.id) return "";
    let out = "";
    if (f.grain[k] > 0) out += `<div class="small yellow">graining ${GRAIN_WORDS[f.grain[k]]}</div>`;
    if (f.blister[k] === 2) out += `<div class="small redt">ampollas</div>`;
    else if (f.blister[k] === 1) out += `<div class="small redt">vibraciones: ¿ampollas?</div>`;
    else if (f.risk[k]) out += `<div class="small" style="color:#ff9a3c">banda muy caliente</div>`;
    return out;
  }
  /**
   * Hoja de tus pilotos, compacta para que los dos quepan en un móvil sin desplazarse: cabecera con
   * neumático y vueltas, los dos ejes en una fila, los datos en una rejilla y los mandos en filas con
   * su etiqueta al lado. Se actualiza sola mientras está abierta.
   */
  let sheetTick: (() => void) | null = null;
  // «Equilibrado» no cabe en un botón de un sexto de móvil
  const ERS_SHORT = ERS_NAMES.map((n) => (n === "Equilibrado" ? "Equilib." : n));
  /**
   * Mandos de la hoja de Pilotos en el tema limpio, compactos para ver los dos pilotos a la vez. Ritmo y motor
   * son barras de color de frío a caliente (el ritmo dice arriba cuál lleva y si es del ingeniero); la batería,
   * su modo, la carga y las órdenes de dos vueltas, con los modos fijos plegados en «Manual»; pelea y riesgo,
   * tres interruptores en una línea (sin ninguno puesto, decide el automático). Mismas órdenes que la hoja de siempre: los botones
   * llevan los mismos data-k / data-v y los atiende el mismo manejador.
   */
  const ersManual = new Set<number>(); // pilotos con los modos fijos de batería desplegados
  /**
   * Vida del neumático para la torre del tema limpio: lo que le queda hasta el punto en que cae de golpe
   * (cliff), de 1 (nuevo) a 0. De tus pilotos, el desgaste real (lo ve tu telemetría); de los rivales, una
   * estimación con lo que vería un muro de verdad: vueltas del juego × desgaste base del compuesto ×
   * abrasividad del circuito, corregida con lo que se gastan de verdad tus coches en seco.
   */
  function tyreVida(c: Car): { frac: number; cls: string; tip: string } {
    const t = c.tyres!, sp = COMPOUNDS[t.c];
    // corrección con tu telemetría: lo que se gastan de verdad tus coches frente a la fórmula (calor, carga, ritmo)
    let k = 1;
    const mios = mine().filter((m) => m.tyres && m.tyres.laps >= 3 && DRY.includes(m.tyres.c));
    if (mios.length) k = Math.max(0.6, Math.min(2, mios.reduce((acc, m) => acc + setWear(m.tyres!) / (m.tyres!.laps * baseWear(m.tyres!.c) * sess.track.abrasiveness), 0) / mios.length));
    const w = c.player ? setWear(t) : t.laps * baseWear(t.c) * sess.track.abrasiveness * k;
    const frac = Math.max(0, Math.min(1, 1 - w / sp.cliff));
    const cls = t.laps <= 2 ? "tv-nuevo" : w >= sp.cliff ? "tv-limite" : w >= sp.cliff - 0.12 ? "tv-gastado" : "";
    const tip = `${sp.name}, ${t.laps} v · ${cls === "tv-nuevo" ? "recién puesto" : cls === "tv-limite" ? "pasado el límite" : cls === "tv-gastado" ? "al final de su vida" : `le queda ${c.player ? "" : "≈ "}${Math.round(frac * 100)} % hasta el límite`}${c.player ? "" : " (estimado)"}`;
    return { frac, cls, tip };
  }
  const PUSH_INK = ["#3a8be8", "#33e05f", "#c9ced6", "#ff8a1f", "#ff4d4d"];
  const ENGINE_INK = ["#33e05f", "#c9ced6", "#ff4d4d"];
  /**
   * Tandas ya corridas de cada piloto (compuesto y vuelta de la parada), para dibujar la carrera entera en la
   * barra de estrategia. La simulación no las guarda: se anotan al ver cambiar el número de paradas. Si falta
   * alguna (una sesión retomada), se rellena con lo que decía el plan.
   */
  const stintsHechas = new Map<number, { c: Compound; endLap: number }[]>();
  const compAntes = new Map<number, Compound>();
  function anotaTanda(c: Car) {
    const done = stintsHechas.get(c.id) ?? [];
    const prev = compAntes.get(c.id);
    if (c.stops > done.length && prev && c.lastPitLap > 0) { done.push({ c: prev, endLap: c.lastPitLap }); stintsHechas.set(c.id, done); }
    if (c.tyres) compAntes.set(c.id, c.tyres.c);
  }
  /**
   * Estrategia en la hoja de Pilotos (tema limpio), como en la parrilla: una barra con las tandas a escala de la
   * carrera, cada una con el color de su compuesto. Lo corrido, apagado; la tanda de ahora, con lo que lleva
   * rellenado y la marca de la vuelta actual; lo que queda del plan, debajo las vueltas de parada.
   */
  function planTramos(c: Car) {
    const total = sess.laps, now = Math.min(total, sess.lapsDone(c));
    const done = (stintsHechas.get(c.id) ?? []).slice(0, c.stops);
    for (let k = done.length; k < c.stops; k++) { const p = c.plan.stints[k]; if (p) done.push({ c: p.c, endLap: p.endLap }); }
    const curStart = c.stops > 0 ? done[done.length - 1]?.endLap ?? Math.max(0, c.lastPitLap) : 0;
    const rest = c.plan.stints.slice(c.stops);
    const cur = { c: c.tyres?.c ?? rest[0]?.c ?? "M", endLap: Math.max(now, rest[0]?.endLap ?? total) };
    const segs: { c: Compound; from: number; to: number; st: "done" | "cur" | "next" }[] = [];
    let from = 0;
    for (const d of done) { segs.push({ c: d.c, from, to: d.endLap, st: "done" }); from = d.endLap; }
    segs.push({ c: cur.c, from: curStart, to: cur.endLap, st: "cur" });
    from = cur.endLap;
    for (const r of rest.slice(1)) { if (r.endLap > from) { segs.push({ c: r.c, from, to: r.endLap, st: "next" }); from = r.endLap; } }
    return { segs, total, now, rest };
  }
  function planBarLimpio(c: Car): string {
    anotaTanda(c);
    const { segs, total, now, rest } = planTramos(c);
    const pct = (x: number) => ((x / total) * 100).toFixed(2);
    const html = segs.map((g) => {
      const n = g.to - g.from;
      const fill = g.st === "cur" ? ` style="--tc:${COMPOUNDS[g.c].color};flex:${n};--f:${(((now - g.from) / Math.max(1, n)) * 100).toFixed(1)}%"` : ` style="--tc:${COMPOUNDS[g.c].color};flex:${n}"`;
      return `<i class="${g.st}"${fill} title="${COMPOUNDS[g.c].name}: vueltas ${g.from + 1}–${g.to}"><b>${g.c}</b><span>${n} v</span></i>`;
    }).join("");
    const marks = segs.slice(0, -1).map((g) => `<span style="left:${pct(g.to)}%">v${g.to}</span>`).join("");
    const paradas = rest.length - 1;
    return `<div class="pc-plan"><div class="pp-h"><span class="lc-t">Estrategia</span><span class="pp-s">${paradas > 0 ? `${paradas} ${paradas === 1 ? "parada" : "paradas"} más` : "sin más paradas"} · quedan ${total - now} v</span></div>
      <div class="pp-bar">${html}<em style="left:${pct(now)}%" title="Vuelta ${now}"></em></div><div class="pp-ax">${marks}</div></div>`;
  }
  /** Retirar el coche: hasta cuándo (ms) vale el segundo toque. */
  const retiroArmado = new Map<number, number>();
  function ctlLimpio(c: Car, idx: number): string {
    const autoSw = (k: string, on: boolean, tip: string) => `<button class="lc-auto${on ? " on" : ""}" data-k="${k}" data-i="${idx}" data-v="auto" title="${tip}">Auto</button>`;
    const bar = (k: string, names: string[], inks: string[], cur: number, auto: boolean) => `<div class="lc-bar" data-k="${k}" data-i="${idx}">${names.map((n, i) => `<button data-v="${i}" class="${i === cur ? (auto ? "cur" : "on") : ""}" style="--oc:${inks[i]}" title="${n}">${n}</button>`).join("")}</div>`;
    // una fila: a la izquierda el mando (y su Auto debajo), a la derecha el control
    const row = (ico: string, t: string, sw: string, body: string) => `<div class="lc-l"><span class="lc-t" data-ico="${ico}">${t}</span>${sw}</div><div class="lc-c">${body}</div>`;
    let out = row("push", "Ritmo", autoSw("push", c.autoPush, "El ingeniero lleva el ritmo vuelta a vuelta"), bar("push", PUSH_NAMES, PUSH_INK, c.push, c.autoPush));
    out += row("engine", "Motor", "", bar("engine", ENGINE_NAMES, ENGINE_INK, c.engine, false));
    // batería: modo en uso y carga; órdenes de dos vueltas; modos fijos plegados en «Manual»
    if (sess.ersLabel) {
      const tact = c.ersHasta !== undefined && !c.autoErs;
      const left = tact ? Math.max(1, c.ersHasta! - sess.lapsDone(c)) : 0;
      const soc = Math.round((c.soc / SOC_MAX) * 100);
      const manual = !c.autoErs && !tact;
      const open = manual || ersManual.has(idx);
      const sub = c.autoErs ? "auto" : tact ? `orden · ${left} v` : "fijo";
      out += row("erst", sess.ersLabel, autoSw("erst", c.autoErs, "El ingeniero decide en cada curva"),
        `<div class="lc-ord" data-k="erst" data-i="${idx}">`
        + `<span class="lc-batt" title="${ERS_NAMES[c.ers]} (${sub}) · carga ${soc} %"><b>${ERS_SHORT[c.ers]}</b><span class="lc-cell"><i style="width:${soc}%"></i></span><small class="mono">${soc}%</small></span>`
        + `<button data-v="guardar" class="${tact && c.ers === 0 ? "on" : ""}" title="Recargar dos vueltas y vuelta a Auto">${tact && c.ers === 0 ? `Guardar · ${left}` : "Guardar"}</button>`
        + `<button data-v="gastar" class="${tact && c.ers === 2 ? "on" : ""}" title="Ataque dos vueltas y vuelta a Auto">${tact && c.ers === 2 ? `Gastar · ${left}` : "Gastar"}</button>`
        + `<button class="lc-man${open ? " open" : ""}" data-k="ersman" data-i="${idx}" title="Modos fijos, hasta que los cambies" aria-label="Modos fijos"></button></div>`
        + (open ? bar("ers", ERS_SHORT, ["#3a8be8", "#c9ced6", "#ff8a1f", "#ff4d4d"], c.ers, !manual) : ""));
    }
    // actitud: pelea y riesgo como interruptores (otro toque en el mismo, vuelta a Auto o a limpio);
    // sin ninguno puesto decide el automático, y si ahora defiende, «Defender» lleva un filo
    const f = c.fight ?? "auto";
    const autoDef = f === "auto" && sess.fightMode(c) === "defend";
    const duro = c.risk === "duro";
    out += row("fight", "Actitud", "", `<div class="lc-chips">`
      + `<button class="lc-chip${f === "defend" ? " on" : autoDef ? " cur" : ""}" data-ico="fight" data-k="fight" data-i="${idx}" data-v="${f === "defend" ? "auto" : "0"}" title="Cierra la puerta: gasta más las gomas delanteras${autoDef ? " (ahora defiende en Auto)" : ""}">Defender</button>`
      + `<button class="lc-chip${f === "yield" ? " on" : ""}" data-ico="yield" data-k="fight" data-i="${idx}" data-v="${f === "yield" ? "auto" : "1"}" title="No se pelea con quien le alcanza">No pelear</button>`
      + `<button class="lc-chip risk${duro ? " on" : ""}" data-ico="risk" data-k="risk" data-i="${idx}" data-v="${duro ? "0" : "1"}" title="Adelanta y defiende al límite: más riesgo de toque">Duro</button></div>`);
    if (c.wing > 0) {
      const na = (c.nose ?? "auto") === "auto";
      out += row("nose", "Morro", autoSw("nose", na, "Lo decide el equipo en la próxima parada"), bar("nose", ["Cambiar", "Dejar"], ["#c9ced6", "#c9ced6"], c.nose === "no" ? 1 : 0, na));
    }
    // retirar el coche: dos toques, que no tiene vuelta atrás una vez en boxes
    if (c.loc === "track" && !sess.chequered && !sess.autoPlayers) {
      const armado = (retiroArmado.get(c.id) ?? 0) > performance.now();
      const pu = c.fault?.pu ? " Con esta avería, salvas la unidad de potencia." : "";
      out += row("nose", "Retirar", "", `<div class="lc-chips"><button class="lc-chip${c.retiring ? " on" : armado ? " risk on" : ""}" data-k="retiro" data-i="${idx}" data-v="1" title="Entra a boxes al final de la vuelta y abandona. Ahorra kilómetros de motor.${pu}">${c.retiring ? "Se retira al final de la vuelta · Anular" : armado ? "¿Seguro? Toca otra vez para abandonar" : "Retirar el coche"}</button></div>`);
    }
    return `<div class="pmandos">${out}</div>`;
  }
  function pilotsSheet() {
    const tempColor = (c: Compound, t: number) => { const sp = COMPOUNDS[c]; const d = t - sp.opt; return Math.abs(d) < sp.window * 0.5 ? "var(--green)" : d < -sp.window ? "var(--blue)" : d > sp.window ? "var(--red1)" : "var(--gold1)"; };
    const card = (c: Car, idx: number) => {
      const t = c.tyres;
      // eje: temperatura grande, una regla con la ventana buena del compuesto (núcleo = marca llena,
      // superficie = marca fina) y la goma que queda; los avisos del piloto solo si los hay
      const axle = (name: string, a: TyreSet["F"], k: number) => {
        const sp = COMPOUNDS[t!.c];
        const col = tempColor(t!.c, a.tBulk);
        const lo = sp.opt - 2 * sp.window, span = 4 * sp.window;
        const at = (x: number) => Math.max(0, Math.min(100, ((x - lo) / span) * 100)).toFixed(1);
        const life = Math.round((1 - a.wear) * 100);
        const feel = feelHtml(c, k);
        return `<div class="ax" style="--tc:${col}" title="Ventana buena ${sp.opt - sp.window}–${sp.opt + sp.window}°">
          <div class="ax-a"><span class="lb">${name}</span><b class="tt mono">${a.tBulk.toFixed(0)}°</b></div>
          <div class="gauge"><i class="g-s" style="left:${at(a.tSurf)}%"></i><i class="g-b" style="left:${at(a.tBulk)}%"></i></div>
          <div class="ax-b mono"><span>sup. ${a.tSurf.toFixed(0)}°</span><span class="${life < 30 ? "redt" : life < 50 ? "yellow" : ""}">goma ${life} %</span></div>
          ${feel ? `<div class="feel">${feel}</div>` : ""}
        </div>`;
      };
      // con Auto puesto, «autoCur» es la opción que está usando el automático (clase cur: el tema limpio la marca en suave)
      const seg = (key: string, label: string, names: string[], cur: number, auto?: boolean, autoCur?: number) => `<span class="sl" data-k="${key}">${label}</span><div class="seg" data-k="${key}" data-i="${idx}">${auto !== undefined ? `<button data-v="auto" class="${auto ? "on" : ""}">Auto</button>` : ""}${names.map((n, i) => `<button data-v="${i}" class="${!auto && cur === i ? "on" : auto && autoCur === i ? "cur" : ""}" title="${n}">${n}</button>`).join("")}</div>`;
      const fuelDelta = race ? sess.fuelProjection(c) : 0;
      const plan = race ? c.plan.stints.slice(c.stops).map((s, i, arr) => `${tyreHtml(s.c)}${i < arr.length - 1 ? ` v${s.endLap}` : ""}`).join(" → ") : "";
      const cell = (k: string, v: string, wide = false) => `<div class="${wide ? "w2" : ""}"><i>${k}</i><b class="mono">${v}</b></div>`;
      return `<div class="pcard">
        <div class="pc-h"><span class="teamdot" style="background:${c.team.color}"></span><span class="pnum mono" style="--tc:${c.team.color};--tci:${luminance(c.team.color) > 0.5 ? "#0d1015" : "#ffffff"}">${c.d.numero}</span><b class="nm">${esc(c.d.abrev)}</b>${c.moral !== undefined ? `<span title="Moral: ${moralLabel(c.moral).text} (${Math.round(c.moral)})">${moralLabel(c.moral).icon}</span>` : ""}${confHtml(c)}${t ? `<span class="tyl">${tyreHtml(t.c)}<span class="mono">${t.laps} v</span></span>` : `<span class="dim">en el garaje</span>`}${race ? `<button data-let="${idx}" title="Dejar pasar al compañero">Dejar pasar</button>` : ""}</div>
        <div class="pc-al">${c.wing > 0 ? `<span class="yellow" title="Lo que cuesta por vuelta">alerón −${sess.wingLoss(c).toFixed(1)} s</span>` : ""}${race && c.fault ? `<span class="redt" title="Motor en Ahorro y ritmo bajo para que aguante">⚠️ ${esc(c.fault.what)} ${Math.round(c.fault.lvl * 100)} %</span>` : ""}${c.floor > 0 ? `<span class="redt" title="No se puede arreglar en boxes">fondo −${(c.floor * 100 * sess.secPerGrip).toFixed(1)} s</span>` : ""}${race && c.servePen ? `<span class="redt" title="Cumplir en boxes con bandera verde (${c.servePen.why})">${c.servePen.kind === "dt" ? "DT" : "SG 10 s"} (${c.servePen.lapsLeft} v)</span>` : ""}${race && c.penS ? `<span class="redt" title="Se cumple en la próxima parada o se suma al final">+${c.penS} s</span>` : ""}${race && (c.tlStrikes ?? 0) >= 3 ? `<span class="dim" title="Bandera blanca y negra: límites de pista">🏁 ${c.tlStrikes}</span>` : ""}</div>
        ${t ? `<div class="pc-t">${axle("Del.", t.F, 0)}${axle("Tras.", t.R, 1)}</div>` : ""}
        <div class="pc-s">${cell("Última", fmtLap(c.lapTimes[c.lapTimes.length - 1]))}${cell("Mejor", fmtLap(c.best))}${t ? cell("Posible", fmtLap(sess.estLap(c))) : ""}${cell("Combust.", `${c.fuel.toFixed(1)} kg${race ? ` <small>${fuelDelta >= 0 ? "+" : ""}${fuelDelta.toFixed(1)} v</small>` : ""}`)}${sess.ersLabel && !race ? cell(sess.ersLabel, `${Math.round((c.soc / SOC_MAX) * 100)} %`) : ""}${c.e.pu ? cell("Motor", `${Math.round((c.e.pu.elems ? puPowerLife(c.e.pu.elems, c.puKm) : puLife(c.e.pu.km0 + c.puKm)) * 100)} % vida`) : ""}</div>
        ${race ? planBarLimpio(c) : ""}
        ${race ? ctlLimpio(c, idx) : ""}
      </div>`;
    };
    const body = () => mine().map(card).join("");
    open(`<div id="pbody" class="pcards">${body()}</div><button data-close class="pc-close">Cerrar</button>`, (el, close) => {
      const pb = el.querySelector<HTMLElement>("#pbody")!;
      // un solo manejador en el contenedor: así el contenido se puede redibujar sin perder los botones
      pb.onclick = (e) => {
        const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
        if (!b) return;
        if (b.dataset.let !== undefined) {
          letPass(mine()[Number(b.dataset.let)]);
          return;
        }
        const sg = b.closest<HTMLElement>("[data-k]");
        if (!sg) return;
        const c = mine()[Number(sg.dataset.i)];
        const k = sg.dataset.k;
        if (k === "push") {
          // «Auto»: el ingeniero lleva el ritmo vuelta a vuelta (gomas, gasolina, quién hay cerca) hasta que lo toques
          if (b.dataset.v === "auto") c.autoPush = true;
          else ritmoOrden(c, () => { c.autoPush = false; c.push = Number(b.dataset.v); });
        }
        if (k === "engine") ritmoOrden(c, () => (c.engine = Number(b.dataset.v)));
        if (k === "ers") { c.ersHasta = undefined; if (b.dataset.v === "auto") c.autoErs = true; else { const was = c.ers; c.autoErs = false; c.ers = Number(b.dataset.v); if (c.ers !== was) sess.ersOrder(c); } }
        if (k === "erst") { if (b.dataset.v === "auto") { c.ersHasta = undefined; c.autoErs = true; } else sess.ersTactic(c, b.dataset.v === "gastar" ? 2 : 0); }
        if (k === "fight") {
          const was = c.fight ?? "auto";
          defensaPedida.delete(c.id); // lo eliges aquí: ya no se quita solo
          c.fight = b.dataset.v === "auto" ? "auto" : b.dataset.v === "0" ? "defend" : "yield";
          if (c.fight !== was && c.fight !== "auto") ordenRadio(c, c.fight === "defend" ? "defender" : "noPelear");
        }
        if (k === "risk") {
          const was = c.risk ?? "limpio";
          c.risk = b.dataset.v === "1" ? "duro" : "limpio";
          if (c.risk !== was) ordenRadio(c, c.risk);
        }
        if (k === "retiro") {
          buzz(HAPTIC.tap);
          if (c.retiring) c.retiring = undefined;
          else if ((retiroArmado.get(c.id) ?? 0) > performance.now()) { retiroArmado.delete(c.id); c.retiring = true; c.pitRequest = null; c.pitAt = undefined; showToast(`📻 "${c.d.abrev}, box, box. Retiramos el coche."`, 3000); }
          else retiroArmado.set(c.id, performance.now() + 5000);
        }
        if (k === "ersman") { const i = Number(sg.dataset.i); if (ersManual.has(i)) ersManual.delete(i); else ersManual.add(i); }
        if (k === "nose") c.nose = b.dataset.v === "auto" ? "auto" : b.dataset.v === "0" ? "yes" : "no";
        pb.innerHTML = body();
      };
      el.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => (b.onclick = () => close()));
      // no se redibuja justo mientras se pulsa un botón (se perdería la pulsación)
      let holdUntil = 0;
      pb.onpointerdown = () => { holdUntil = performance.now() + 1200; };
      sheetTick = () => {
        if (!pb.isConnected) { sheetTick = null; return; }
        if (performance.now() > holdUntil) pb.innerHTML = body();
      };
    });
  }
  // ----------------------------------------- vuelta lanzada (como en la tele)
  // Durante la vuelta, solo el nombre y el tiempo corriendo. Al acercarse a cada punto de control (fin del
  // S1, del S2 y meta) aparece el parcial de la referencia (al día si alguien mejora): la vuelta más rápida
  // o, para el que está fuera del corte en Q1 y Q2, la del último que pasa;
  // al pasarlo, la diferencia (verde mejor, amarillo peor), y en meta el tiempo, la posición y la diferencia.
  type FlyRef = { car: Car; pos: number; time: number; splits: number[] } | null;
  type FlyState = { lapStart: number; laps: number; active: boolean; ref: FlyRef; splitN: number; splitReal: number; splitT: number; splitRef?: FlyRef; result?: { time: number; pos: number; ref: FlyRef; valid: boolean; real: number; t: number; part: number; secs: number[] }; secs?: number[] };
  const fly = new Map<number, FlyState>();
  const bestOf = (c: Car) => (sess.parts.length ? c.bestByPart[sess.part] : c.best);
  const splitsOf = (c: Car) => (sess.parts.length ? c.bestSecsByPart[sess.part] : c.bestSecs) ?? [];
  const cum = (a: number[], j: number) => { let x = 0; for (let i = 0; i <= j; i++) x += a[i]; return x; };
  const fmtRun = (t: number) => fmtMinSec(t, 1);
  const fmtSplit = (t: number) => (Math.round(t * 1000) >= 60000 ? fmtMinSec(t) : t.toFixed(3));
  const refBox = (r: FlyRef) => (r ? `<span class="fp">${r.pos}</span>` : "");
  const deltaBox = (d: number, best = false) => `<span class="fd mono ${best ? "best" : d <= 0 ? "fast" : "slow"}">${d <= 0 ? "−" : "+"}${Math.abs(d).toFixed(3)}</span>`;
  /** La referencia de un coche, con sus parciales: la vuelta más rápida (P1) o, si está fuera del corte, la del último que pasa. */
  function flyRef(c: Car, orden: Car[], tiempos: number[]): FlyRef {
    const i = puestoReferencia(orden.indexOf(c), tiempos, sess.parts[sess.part]?.advance ?? 0);
    return i < 0 ? null : { car: orden[i], pos: i + 1, time: tiempos[i], splits: splitsOf(orden[i]).slice() };
  }
  // Parada en carrera, como el «Pit Lane / Pit Stop» de la tele: tiempo en el pit-lane corriendo, tiempo
  // parado (cuando ya ha cambiado las ruedas), la posición y, al salir, unos segundos más a la vista.
  type PitFlySt = { lane: number; stop: number | null; pos: number; seen: number };
  const pitFly = new Map<number, PitFlySt>();
  function pitFlyHtml(): string {
    const now = performance.now();
    const sc = selCar();
    const out: string[] = [];
    for (const c of sc && !sc.player ? [sc, ...mine()] : mine()) {
      let st = pitFly.get(c.id);
      if (c.loc === "pit" && c.pit) {
        st = { lane: c.pit.t, stop: c.pit.changed ? c.pit.stationary : null, pos: sess.order().indexOf(c) + 1, seen: now };
        pitFly.set(c.id, st);
      } else if (!st || now - st.seen > 5000) { pitFly.delete(c.id); continue; }
      else if (c.loc === "track") st.pos = sess.order().indexOf(c) + 1;
      out.push(`<div class="fly pitb"><div class="fn">${esc(c.d.abrev)}</div><div class="pbr"><div class="pbrows"><div class="pbl"><span class="pk">Pit lane</span><span class="pv mono">${st.lane.toFixed(1)}</span></div><div class="pbl"><span class="pk">Parada</span><span class="pv stop mono">${st.stop === null ? "—" : st.stop.toFixed(1)}</span></div></div><span class="pbpos">${st.pos}</span></div></div>`);
    }
    return out.join("");
  }
  function renderFly() {
    const box = document.getElementById("flyov");
    if (!box) return;
    if (race) { setHtml(box, pitFlyHtml()); return; }
    // Vueltas lanzadas, en pequeño y en paralelo: las de tus pilotos, la del que sigues y, en clasificación, las de tus
    // rivales directos. Como mucho cuatro; la que ya está en pantalla se queda hasta que acaba, salvo que salga uno tuyo.
    const now = performance.now(), sc = selCar(), orden = sess.timingOrder().filter((x) => !x.eliminated);
    const tiempos = orden.map((x) => bestOf(x) ?? Infinity);
    const visibles = new Set<number>();
    for (const c of quali ? orden : sc && !sc.player ? [sc, ...mine()] : mine()) {
      const refAhora = flyRef(c, orden, tiempos);
      let st = fly.get(c.id);
      if (!st) { st = { lapStart: -1, laps: c.lapTimes.length, active: false, ref: null, splitN: 0, splitReal: 0, splitT: 0 }; fly.set(c.id, st); }
      // vuelta terminada: contra la referencia que tenía al cruzar la meta; si nadie tenía tiempo, contra la de ahora
      if (c.lapTimes.length > st.laps) {
        if (st.active) {
          const ref = st.ref ?? refAhora;
          st.result = { time: c.lapTimes[c.lapTimes.length - 1], pos: orden.indexOf(c) + 1, ref: ref && ref.car !== c ? ref : null, valid: c.lastLapValid, real: now, t: sess.t, part: sess.part, secs: (c.lastLapValid ? c.secLast : st.secs ?? c.secCur).slice() };
        }
        st.laps = c.lapTimes.length;
        st.active = false;
      }
      const done = c.secCur.filter((x) => !Number.isNaN(x)).length;
      const pushing = c.run?.phase === "push" && c.loc === "track" && c.lapStart > 0;
      if (pushing && st.lapStart !== c.lapStart) Object.assign(st, { lapStart: c.lapStart, active: true, ref: refAhora, splitN: 0, splitRef: undefined });
      if (!pushing) st.active = false;
      if (st.active) {
        st.secs = c.secCur; // si la vuelta se anula, la sesión no guarda sus sectores
        st.ref = refAhora ?? st.ref; // siempre contra la referencia del momento: alguien puede marcar tiempo durante la vuelta
        // al pasar el punto de control la referencia se queda fija: la diferencia no cambia aunque luego alguien mejore
        if (done > st.splitN) { st.splitN = done; st.splitReal = now; st.splitT = sess.t; st.splitRef = st.ref && { ...st.ref, splits: st.ref.splits.slice() }; }
      }
      if (st.active || (st.result && st.result.part === sess.part && (now - st.result.real < 4000 || sess.t - st.result.t < 10))) visibles.add(c.id);
    }
    const mios = mine().map((c) => c.id), directos = quali ? rivalesDirectos(orden.map((c) => c.id), mios, sess.parts[sess.part]?.advance ?? 0) : [];
    const fila = [...new Set([...mios, ...(sc ? [sc.id] : []), ...[...lanzadas].filter((id) => directos.includes(id)), ...directos])].filter((id) => visibles.has(id)).slice(0, 4);
    lanzadas.clear();
    fila.forEach((id) => lanzadas.add(id));
    // El rótulo de tele de siempre: nombre, tiempo y diferencia con la referencia
    const html = fila.map((id) => {
      const c = sess.carById(id), st = fly.get(id)!;
      // aquí sí va el apellido entero, como en la tele; los muy largos, con la letra algo más pequeña
      const ape = c.d.nombre.trim().split(/\s+/).slice(1).join(" ") || c.d.nombre;
      const name = `<div class="fn"${ape.length > 10 ? ` style="--k:${(10.6 / ape.length).toFixed(2)}"` : ""}>${esc(ape)}</div>`;
      // meta: tiempo, posición y la diferencia con la referencia que tenía durante la vuelta (en morado si mejora la P1)
      if (!st.active && st.result) {
        const x = st.result, d = x.valid && x.ref ? x.time - x.ref.time : null;
        return `<div class="fly">${name}<div class="ft"><span class="mono">${fmtLap(x.time)}</span>${x.valid ? `<span class="fpos">${x.pos}</span>` : ""}</div><div class="fr">${!x.valid ? `<span class="fd bad">Vuelta anulada</span>` : x.ref && d !== null ? `${refBox(x.ref)}${deltaBox(d, x.pos === 1 && d < 0)}` : ""}</div></div>`;
      }
      const ref = st.ref, sr = st.splitRef;
      const okSplits = (x: FlyRef) => !!x && x.splits.length === 3 && x.splits.every((y) => Number.isFinite(y));
      let time = fmtRun(Math.max(0, sess.t - c.lapStart)), row = "";
      if (!c.lapValid) row = `<span class="fd bad">Vuelta anulada</span>`;
      else if (st.splitN > 0 && st.splitN < 3 && (now - st.splitReal < 1500 || sess.t - st.splitT < 6)) {
        // acaba de pasar por el punto de control: su parcial y la diferencia (verde mejor, amarillo peor)
        const k = st.splitN - 1, suyo = cum(c.secCur, k);
        time = fmtSplit(suyo);
        if (sr && okSplits(sr)) row = `${refBox(sr)}${deltaBox(suyo - cum(sr.splits, k))}`;
      } else if (ref) {
        // llegando al siguiente punto de control: aparece el parcial de la referencia (al día si alguien mejora)
        const k = Math.min(2, st.splitN), LL = sess.L, pos = ((c.s % LL) + LL) % LL;
        const left = ((k < 2 ? sess.track.ms[sess.secStart[k + 1]].s0 : LL) - pos) / Math.max(20, c.v);
        if (left >= 0 && left < Math.max(5, Math.min(25, speed * 1.5)) && (k === 2 || okSplits(ref))) row = `${refBox(ref)}<span class="fd mono">${k < 2 ? fmtSplit(cum(ref.splits, k)) : fmtLap(ref.time)}</span>`;
      }
      return `<div class="fly">${name}<div class="ft"><span class="mono">${time}</span></div><div class="fr">${row}</div></div>`;
    }).join("");
    setHtml(box, html);
  }

  // ------------------------------------------------------- muro de boxes
  const SERIES = { ahead: "#bd860e", behind: "#3a8be8", mate: "#e94f8a" }; // validados para fondo oscuro y daltonismo
  const n1 = (x: number) => x.toFixed(1).replace(".", ",");
  const signed = (x: number) => `${x >= 0 ? "+" : "−"}${n1(Math.abs(x))}`;
  /** Compuestos que tiene sentido ofrecer con el agua que hay. */
  const fitsWater = (c: Compound) => { const w = sess.avgWater(); return w < WET.si * 0.6 ? DRY.includes(c) : w > WET.si * 1.5 ? !DRY.includes(c) : true; };
  /** Una opción de parada: compuesto, ritmo frente a seguir, si alcanza al de delante y el botón. */
  function optionLine(o: StopOption, planned: Compound | undefined) {
    const pace = !Number.isFinite(o.lapGain) ? `<span class="dim">sin estimación de ritmo con la pista mojada</span>`
      : Math.abs(o.lapGain) < 0.05 ? `<span class="dim">mismo ritmo que seguir</span>`
      : o.lapGain > 0 ? `<span class="green">▲ ${n1(o.lapGain)} s/v</span> <span class="dim">más rápido que seguir</span>`
      : `<span class="redt">▼ ${n1(-o.lapGain)} s/v</span> <span class="dim">más lento que seguir</span>`;
    const chip = !o.ahead ? "" : o.catchLaps !== null ? `<span class="mw-chip ok">alcanza a ${o.ahead.car.d.abrev} en ${o.catchLaps} v</span>` : Number.isFinite(o.lapGain) ? `<span class="mw-chip">no alcanza a ${o.ahead.car.d.abrev}</span>` : "";
    return `<div class="mw-opt${o.c === planned ? " plan" : ""}">${tyreHtml(o.c, true)}<div class="mw-od"><b>${COMPOUNDS[o.c].name}</b> <span class="dim small">${o.setLaps ? `usado ${o.setLaps} v` : "nuevo"}</span>${o.c === planned ? ` <span class="mw-chip plan">plan</span>` : ""}<div class="small">${pace}</div>${chip}</div><button data-stop="${o.setId}">Parar</button></div>`;
  }
  /** Dónde sale si para ahora: los coches de alrededor con su hueco y su neumático, y tú entre ellos. */
  function exitStrip(c: Car, pos: number) {
    const rows = sess.intervals().filter((r) => r.car.loc !== "out" && r.car.loc !== "fin");
    const mineR = rows.find((r) => r.car === c);
    if (!mineR) return "";
    const at = mineR.gap + pitLoss(sess, c);
    const others = rows.filter((r) => r.car !== c).sort((a, b) => a.gap - b.gap);
    const k = others.filter((r) => r.gap < at).length;
    const chip = (r: (typeof rows)[number]) => {
      const d = r.gap - at;
      return `<div class="mw-car${r.car.player ? " mate" : ""}"><span class="teamdot" style="background:${r.car.team.color}"></span><b>${r.car.d.abrev}</b>${r.car.tyres ? `<span>${tyreHtml(r.car.tyres.c)}${Math.max(0, r.car.tyres.laps - 1)}</span>` : ""}<em class="${Math.abs(d) < 1.5 ? "close" : ""}">${n1(Math.abs(d))} s</em></div>`;
    };
    const before = others.slice(Math.max(0, k - 2), k), after = others.slice(k, k + 2);
    return `<div class="mw-strip">${before.map(chip).join("")}<div class="mw-car me"><b>P${pos}</b><span>${esc(c.d.abrev)}</span><em>tú</em></div>${after.map(chip).join("")}</div>`;
  }
  /** Lo que haría el muro ahora: la parada pedida, el consejo del estratega o lo que dice el plan. */
  function verdictHtml(c: Car, idx: number) {
    const done = sess.lapsDone(c), left = sess.laps - done;
    const card = (cls: string, icon: string, title: string, sub: string, btn = "") => `<div class="mw-verdict ${cls}"><span class="mw-vi">${icon}</span><div class="grow"><b>${title}</b>${sub ? `<div class="small">${sub}</div>` : ""}</div>${btn}</div>`;
    const req = c.pitRequest ? c.e.sets.find((x) => x.id === c.pitRequest) : null;
    const isServeReq = c.pitRequest === PIT_DT || c.pitRequest === PIT_SG;
    // el plan B de la reunión de estrategia ha saltado: el estratega espera tu respuesta
    if (c.planB?.estado === "ofrecido" && !req && !isServeReq) return card("stop", "🅱️", `Salta el plan B: ${c.planB.stops} ${c.planB.stops === 1 ? "parada" : "paradas"}`, `${c.planB.motivo ? `${esc(c.planB.motivo.charAt(0).toUpperCase() + c.planB.motivo.slice(1))}. ` : ""}Lo hablado en la reunión.`, `<button class="red" data-planb="${idx}">Plan B</button><button data-plana="${idx}">Seguir el A</button>`);
    if (isServeReq) return card("pend", "⚖️", `${c.pitRequest === PIT_DT ? "Drive-Through" : "Stop-and-Go (10 s)"} pedido`, "Entra al final de esta vuelta (sin cambio de neumáticos).", `<button data-cancel="${idx}">Anular</button>`);
    if (c.retiring) return card("pend", "🔧", "Se retira", "Entra a boxes al final de esta vuelta y abandona.");
    if (req) return card("pend", "🟡", `Parada pedida: ${COMPOUNDS[req.c].name.toLowerCase()} ${req.laps ? "usados" : "nuevos"}`, "Entra al final de esta vuelta.", `<button data-cancel="${idx}">Anular</button>`);
    if (c.loc !== "track") return card("pend", "🔧", c.loc === "pit" ? "En boxes" : "En el pit-lane", "");
    if (c.servePen && sess.flag === "green") {
      const tok = c.servePen.kind === "dt" ? PIT_DT : PIT_SG;
      return card("stop", "⚖️", `Cumplir ${c.servePen.kind === "dt" ? "Drive-Through" : "Stop-and-Go (10 s)"}`, `${c.servePen.lapsLeft} ${c.servePen.lapsLeft === 1 ? "vuelta restante" : "vueltas restantes"} en bandera verde (${esc(c.servePen.why)}).`, `<button class="red" data-stop="${tok}">Entrar</button>`);
    }
    const adv = c.advice && done - c.advice.lap <= 1 ? c.e.sets.find((x) => x.id === c.advice!.setId && x !== c.tyres && !x.returned) : undefined;
    if (adv) return card("stop", "🔴", `Parar ya con ${COMPOUNDS[adv.c].name.toLowerCase()} ${adv.laps ? "usados" : "nuevos"}`, `El estratega lo recomienda${c.adviceWhy ? `: ${esc(c.adviceWhy)}` : "."}`, `<button class="red" data-stop="${adv.id}">Parar</button>`);
    // la parada programada: moverla una vuelta o anularla
    const mover = (v: number, d: number, ok: boolean) => `<button data-mover="${v + d}" ${ok ? "" : "disabled"} aria-label="Una vuelta ${d < 0 ? "antes" : "después"}">${d < 0 ? "−1" : "+1"}</button>`;
    const prog = c.pitAt && c.e.sets.find((x) => x.id === c.pitAt!.setId);
    if (prog) return card("pend", "🟡", `Parada programada: vuelta ${c.pitAt!.lap}`, `${tyreHtml(prog.c)} ${COMPOUNDS[prog.c].name} ${prog.laps ? "usados" : "nuevos"}, dentro de ${Math.max(0, c.pitAt!.lap - done)} v. Para solo.`, `<div class="mw-mv">${mover(c.pitAt!.lap, -1, c.pitAt!.lap - 1 > done + 1)}${mover(c.pitAt!.lap, 1, c.pitAt!.lap + 1 < sess.laps)}<button data-cancel="${idx}">Anular</button></div>`);
    const curSt = c.plan.stints[c.stops], next = c.plan.stints[c.stops + 1];
    if (!next) {
      if (kind === "RACE" && sess.avgWater() < WET.si && !ruleSatisfied(c)) return card("stop", "⛔", "Falta usar otro compuesto de seco", `Hay que parar antes de la meta o te descalifican. Quedan ${left} v.`);
      return card("go", "🟢", "Seguir hasta la meta", `Sin más paradas en el plan: ${left} v con estos ${COMPOUNDS[c.tyres?.c ?? "M"].name.toLowerCase()}s.`);
    }
    const inLaps = (curSt?.endLap ?? done) - done;
    const pb = planBox(c);
    if (inLaps <= 0) return card("stop", "🔴", `Toca parar: ${COMPOUNDS[next.c].name.toLowerCase()}`, "Es la vuelta del plan.", pb ? `<button class="red" data-stop="${pb.set.id}">Parar</button>` : "");
    return card("go", "🟢", "Seguir", `El plan es parar en la V${curSt.endLap} (dentro de ${inLaps} ${inLaps === 1 ? "vuelta" : "vueltas"}) a ${tyreHtml(next.c)} ${COMPOUNDS[next.c].name.toLowerCase()}.`, pb && inLaps > 1 ? `<div class="mw-mv">${mover(curSt.endLap, -1, inLaps > 2)}${mover(curSt.endLap, 1, curSt.endLap + 1 < sess.laps)}<button data-mover="${curSt.endLap}">Programar</button></div>` : "");
  }
  let muroCur = 0;
  function muroBody() {
    const cars = mine();
    muroCur = Math.min(muroCur, cars.length - 1);
    const tabs = cars.length > 1 ? `<div class="pr-tabs">${cars.map((c, i) => `<button data-mt="${i}" class="${i === muroCur ? "on" : ""}"><span class="pr-tp">P${sess.order().indexOf(c) + 1}</span><b>${esc(c.d.abrev)}</b>${c.tyres ? `${tyreHtml(c.tyres.c)}<span class="dim">${c.tyres.laps} v</span>` : ""}${c.pitRequest ? " 🟡" : ""}</button>`).join("")}</div>` : "";
    const c = cars[muroCur], idx = muroCur;
    if (c.loc === "out" || c.loc === "fin") return tabs + `<div class="mw-verdict"><span class="mw-vi">🏁</span><div class="grow"><b>${esc(c.d.abrev)}</b><div class="small">${c.loc === "fin" ? "Ha terminado." : "Fuera de carrera."}</div></div></div><button data-close style="width:100%">Cerrar</button>`;
    const opts = stopOptions(sess, c);
    const uc = undercut(sess, c);
    const planned = c.plan.stints[c.stops + 1]?.c;
    // duelos: una palabra grande (bien o mal) y las cifras debajo
    const duelCard = (title: string, ok: boolean, word: string, sub: string) => `<div class="mw-duel ${ok ? "ok" : "bad"}"><i>${title}</i><b>${word}</b><span>${sub}</span></div>`;
    const duels: string[] = [];
    const ordNow = sess.order();
    const i = ordNow.indexOf(c);
    for (const k of ["attack", "defend"] as const) {
      const o = k === "attack" ? ordNow[i - 1] : ordNow[i + 1];
      if (!o || o.loc !== "track" || sess.lapsDone(o) !== sess.lapsDone(c)) continue;
      const gap = k === "attack" ? sess.gapBetween(o, c) : sess.gapBetween(c, o);
      if (!(gap > 0) || gap > 4) continue;
      const out = k === "attack" ? sess.passOutlook(c, o) : sess.passOutlook(o, c);
      if (!out) continue;
      const adv = `${out.adv >= 0 ? "+" : "−"}${n1(Math.abs(out.adv))} s/v`;
      // con el duelo: la mejor frenada y, si no llegaría metido, el solape que le falta
      const donde = out.vertice === undefined ? "" : ` · mejor frenada, metro ${Math.round(out.vertice)}${(out.falta ?? 0) > 0.5 ? `: le faltan ${n1(out.falta!)} m de solape` : ""}`;
      if (k === "attack") duels.push(duelCard(`Adelantar a ${o.d.abrev}`, out.p >= 0.3, out.p < 0.08 ? "Muy difícil" : out.p < 0.3 ? "Difícil" : out.p < 0.6 ? "Posible" : "Probable", `a ${n1(gap)} s · llega con ${adv}, hacen falta ~${n1(out.need)}${donde}${sess.hard(c) ? " · en duro" : ""}`));
      else duels.push(duelCard(`Te ataca ${o.d.abrev}`, out.p < 0.3, out.p < 0.08 ? "Aguantas" : out.p < 0.3 ? "Puedes aguantar" : out.p < 0.6 ? "Te puede pasar" : "Te va a pasar", `a ${n1(gap)} s · llega con ${adv}, hacen falta ~${n1(out.need)}${donde}${sess.fightMode(c) === "yield" ? " · no peleas" : ""}`));
    }
    for (const k of ["attack", "defend"] as const) {
      const u = uc[k];
      if (!u || Math.max(0, u.gapNow) > 30) continue;
      const r = u.rival.d.abrev;
      const fase = undercutFase(sess, u.rival);
      if (fase === "pronto") continue;
      if (fase === "parado") { duels.push(duelCard(k === "attack" ? `Undercut a ${r}` : `Undercut de ${r}`, true, "Ya ha parado", `${r} acaba de parar: no hay undercut`)); continue; }
      if (k === "attack") duels.push(duelCard(`Undercut a ${r}`, u.after < 0, u.after < 0 ? `Le pasas` : "No le pasas", `si paras ya a ${tyreHtml(u.myTyre)} y ${r} (a ${n1(Math.max(0, u.gapNow))} s) en la siguiente: ${u.after < 0 ? "por" : "sigue delante por"} ${n1(Math.abs(u.after))} s`));
      else duels.push(duelCard(`Undercut de ${r}`, u.after > 0, u.after > 0 ? "Sigues delante" : "Te pasa", `si ${r} (a ${n1(Math.max(0, u.gapNow))} s) para ya a ${tyreHtml(u.rivalTyre)} y tú en la siguiente: por ${n1(Math.abs(u.after))} s`));
    }
    const flag = sess.flag === "sc" || sess.flag === "sc_in" ? " · coche de seguridad" : sess.flag === "vsc" ? " · VSC" : "";
    const fits = opts.filter((o) => fitsWater(o.c));
    return `${tabs}
      ${verdictHtml(c, idx)}
      <div class="mw-hd"><b>Si paras ahora</b><span>pierdes ${n1(pitLoss(sess, c))} s en boxes${flag}${opts[0] ? ` · sales <b>P${opts[0].pos}</b> (ahora P${i + 1}), entre estos coches:` : ""}</span></div>
      ${opts[0] ? exitStrip(c, opts[0].pos) : ""}
      <canvas id="gapstrip" class="gapstrip" title="Toda la parrilla en una vuelta: el líder a la izquierda. El círculo discontinuo es dónde saldría tu piloto si parase ahora."></canvas>
      <div data-car="${idx}">${fits.map((o) => optionLine(o, planned)).join("") || `<div class="dim small">Sin juegos para cambiar.</div>`}</div>
      ${duels.length ? `<div class="mw-hd"><b>Duelos</b><span>cómo están las peleas de ahora</span></div><div class="mw-duels">${duels.join("")}</div>` : ""}
      ${gapHistory(sess, c, [], 15).length >= 2 ? `<div class="mw-hd"><b>Huecos en meta</b><span>últimas 15 vueltas · ${esc(c.d.abrev)} en el 0 · arriba, los que van delante</span></div>
        <div class="mw-leg" id="leg${idx}"></div>
        <canvas class="gapchart" id="gc${idx}"></canvas>
        <div class="small dim" id="gt${idx}">Toca la gráfica para ver los huecos de una vuelta. P: vuelta en la que paró.</div>` : `<div class="small dim" style="margin-top:8px">La gráfica de huecos sale a partir de la segunda vuelta.</div>`}
      <div class="small dim" style="margin:10px 0 8px">Estimación del equipo: ritmo de las últimas vueltas, su modelo de neumáticos (con su error) y la pérdida en boxes del circuito. No sabe qué harán los rivales ni si saldrá el coche de seguridad.</div><button data-close style="width:100%">Cerrar</button>`;
  }
  /** Gráfica de huecos: una línea por coche (delante, detrás, compañero), tu piloto en el 0. */
  function drawGapChart(idx: number, me: Car) {
    const cv = document.getElementById(`gc${idx}`) as HTMLCanvasElement | null;
    if (!cv) return;
    const ord = sess.order().filter((x) => x.loc !== "out");
    const i = ord.indexOf(me);
    const series: { car: Car; color: string; role: string }[] = [];
    if (ord[i - 1]) series.push({ car: ord[i - 1], color: SERIES.ahead, role: "Delante" });
    if (ord[i + 1]) series.push({ car: ord[i + 1], color: SERIES.behind, role: "Detrás" });
    const mate = sess.cars.find((x) => x.player && x !== me && x.loc !== "out");
    if (mate && !series.some((sr) => sr.car === mate)) series.push({ car: mate, color: SERIES.mate, role: "Compañero" });
    const hist = gapHistory(sess, me, series.map((sr) => sr.car), 15);
    const leg = document.getElementById(`leg${idx}`);
    if (leg) leg.innerHTML = series.map((sr) => `<span><i style="background:${sr.color}"></i>${sr.role}: <b>${sr.car.d.abrev}</b></span>`).join("");
    const W = cv.clientWidth || 300, H = 132, dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = `${H}px`;
    const g = cv.getContext("2d")!;
    g.scale(dpr, dpr);
    g.fillStyle = "#161b22"; g.fillRect(0, 0, W, H);
    if (hist.length < 2) { g.fillStyle = "#9da3ad"; g.font = '600 12px "Titillium Web", sans-serif'; g.fillText("Hacen falta al menos dos vueltas.", 10, H / 2); return; }
    const vals = hist.flatMap((h) => h.gaps.filter((x): x is number => x !== null && Math.abs(x) < 120));
    // escala redonda: ±4, 10, 20, 30, 40, 60… (con marcas en la mitad)
    const want = Math.max(2, ...vals.map(Math.abs)) * 1.1;
    const lim = [4, 10, 20, 30, 40, 60, 80, 120].find((v) => v >= want) ?? 120;
    const padL = 32, padR = 66, padT = 8, padB = 18;
    const FONT = (w: number, px: number) => `${w} ${px}px "Titillium Web", "Arial Narrow", sans-serif`;
    const x = (k: number) => padL + ((W - padL - padR) * k) / (hist.length - 1);
    const y = (v: number) => padT + ((H - padT - padB) * (lim - v)) / (2 * lim);
    // rejilla discreta: el 0 (tu piloto) y dos marcas por lado
    g.font = FONT(600, 11); g.textAlign = "right"; g.textBaseline = "middle";
    for (const v of [-lim, -lim / 2, 0, lim / 2, lim]) {
      g.strokeStyle = v === 0 ? "#6b7583" : "#252c36"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(padL, y(v)); g.lineTo(W - padR, y(v)); g.stroke();
      g.fillStyle = "#9da3ad"; g.fillText(v === 0 ? me.d.abrev : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(0)}`, padL - 4, y(v));
    }
    // vueltas en las que paró cada uno (tú, en blanco): una P sobre la vuelta
    const lap0 = hist[0].lap, lapN = hist[hist.length - 1].lap;
    const who = [{ car: me, color: "#ffffff" }, ...series];
    let row = 0;
    for (const sw of who) {
      const laps = sess.events.filter((e) => e.kind === "pit" && e.carId === sw.car.id && /entra a boxes/.test(e.text) && e.lap >= lap0 && e.lap <= lapN).map((e) => e.lap);
      if (!laps.length) continue;
      for (const L of laps) {
        const xx = x(hist.findIndex((h) => h.lap >= L));
        g.strokeStyle = sw.color; g.globalAlpha = 0.45; g.setLineDash([3, 3]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(xx, padT); g.lineTo(xx, H - padB); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
        g.fillStyle = sw.color; g.fillRect(xx - 6, padT + row * 13, 12, 12);
        g.fillStyle = "#000"; g.font = FONT(900, 9); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("P", xx, padT + row * 13 + 6.5);
      }
      row++;
    }
    g.font = FONT(600, 11);
    g.textAlign = "center"; g.textBaseline = "top";
    for (let k = 0; k < hist.length; k += Math.max(1, Math.ceil(hist.length / 6))) g.fillText(`V${hist[k].lap}`, x(k), H - padB + 4);
    const ends: { j: number; k: number; y: number }[] = [];
    series.forEach((sr, j) => {
      g.strokeStyle = sr.color; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
      let started = false, lastK = -1;
      hist.forEach((h, k) => {
        const v = h.gaps[j];
        if (v === null || Math.abs(v) > 120) { started = false; return; }
        const vv = Math.max(-lim, Math.min(lim, v));
        if (!started) { g.moveTo(x(k), y(vv)); started = true; } else g.lineTo(x(k), y(vv));
        lastK = k;
      });
      g.stroke();
      if (lastK >= 0) {
        const v = Math.max(-lim, Math.min(lim, hist[lastK].gaps[j]!));
        g.fillStyle = sr.color; g.beginPath(); g.arc(x(lastK), y(v), 4, 0, Math.PI * 2); g.fill();
        ends.push({ j, k: lastK, y: y(v) });
      }
    });
    // etiquetas al final de cada línea, separadas para que no se pisen
    ends.sort((a, b) => a.y - b.y);
    for (let n = 1; n < ends.length; n++) ends[n].y = Math.max(ends[n].y, ends[n - 1].y + 13);
    g.font = FONT(700, 11); g.fillStyle = "#ffffff"; g.textAlign = "left"; g.textBaseline = "middle";
    for (const e of ends) g.fillText(`${series[e.j].car.d.abrev} ${signed(hist[e.k].gaps[e.j]!)}`, W - padR + 8, Math.min(H - padB, e.y));
    // tocar: huecos de esa vuelta
    cv.onclick = (ev) => {
      const r = cv.getBoundingClientRect();
      const k = Math.max(0, Math.min(hist.length - 1, Math.round(((ev.clientX - r.left - padL) / (W - padL - padR)) * (hist.length - 1))));
      const t = document.getElementById(`gt${idx}`);
      if (t) t.innerHTML = `V${hist[k].lap}: ` + series.map((sr, j) => `<b>${sr.car.d.abrev}</b> ${hist[k].gaps[j] === null ? "—" : `${signed(hist[k].gaps[j]!)} s`}`).join(" · ") + ` <span class="dim">(+: va delante de ${me.d.abrev})</span>`;
    };
  }
  function muroSheet() {
    open(`<span class="tab">Muro de boxes</span><div id="mbody">${muroBody()}</div>`, (el, close) => {
      const draw = () => {
        el.querySelector("#mbody")!.innerHTML = muroBody();
        mine().forEach((c, i) => drawGapChart(i, c));
        drawStrip();
        el.querySelectorAll<HTMLButtonElement>("[data-stop]").forEach((b) => (b.onclick = () => {
          const c = mine()[muroCur];
          if (!c || c.loc !== "track") return;
          c.pitRequest = b.dataset.stop!;
          c.pitAt = undefined;
          buzz(HAPTIC.pit);
          if (c.pitRequest === PIT_DT || c.pitRequest === PIT_SG) {
            showToast(`⚖️ "${c.d.abrev}, entra para cumplir ${c.pitRequest === PIT_DT ? "Drive-Through" : "Stop-and-Go (10 s)"}."`, 3000);
          } else {
            const set = c.e.sets.find((x) => x.id === c.pitRequest)!;
            showToast(`📻 "${c.d.abrev}, box, box. ${COMPOUNDS[set.c].name}${set.laps ? " usados" : ""}."`, 3000);
            ordenRadio(c, "box");
          }
          close();
        }));
        el.querySelectorAll<HTMLButtonElement>("[data-cancel]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); const c = mine()[Number(b.dataset.cancel)]; c.pitRequest = null; c.pitAt = undefined; ordenRadio(c, "anula"); draw(); updateSideBadges(); }));
        el.querySelectorAll<HTMLButtonElement>("[data-mover]").forEach((b) => (b.onclick = () => {
          const c = mine()[muroCur], set = c.pitAt ? c.e.sets.find((x) => x.id === c.pitAt!.setId) : planBox(c)?.set;
          if (set && c.loc === "track" && !c.pitRequest) programa(c, Number(b.dataset.mover), set);
          draw(); updateSideBadges();
        }));
        el.querySelectorAll<HTMLButtonElement>("[data-planb]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); const c = mine()[Number(b.dataset.planb)]; if (sess.activatePlanB(c)) showToast(`🅱️ ${c.d.abrev} pasa al plan B`, 2500); draw(); updateSideBadges(); }));
        el.querySelectorAll<HTMLButtonElement>("[data-plana]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); const c = mine()[Number(b.dataset.plana)]; sess.dismissPlanB(c); draw(); updateSideBadges(); }));
        el.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => (b.onclick = () => close()));
        el.querySelectorAll<HTMLButtonElement>("[data-mt]").forEach((b) => (b.onclick = () => { buzz(HAPTIC.tap); muroCur = Number(b.dataset.mt); draw(); }));
      };
      draw();
      // se refresca sola mientras está abierta (la carrera sigue)
      const timer = window.setInterval(() => { if (!el.isConnected) return window.clearInterval(timer); if (!paused) draw(); }, 2000);
    });
  }

  /** Fotogramas del radar ya dibujados (bandas de color), por vista e instante: sobreviven a cerrar y abrir la hoja. */
  const radarCache = new Map<string, Uint8Array>();
  function weatherSheet(onClosed?: () => void) {
    const team = wk.teams.find((t) => t.id === wk.playerTeam)!;
    const w = sess.weather;
    const pts = track.ms.filter((_, i) => i % 3 === 0).map((m) => [m.x / 1000, m.y / 1000] as [number, number]);
    // previsión y fotogramas: se rehacen mientras la hoja sigue abierta y la sesión corre (el de ahora cada 30 s de
    // reloj, la previsión cada minuto)
    const fcBars = () => {
      const f = forecast(w, team.meteo, new Rng(Math.floor(sess.wall) + 7), 30, [0, 5, 10, 15, 20, 25, 30, 40, 50, 60], pts);
      return f.horizons.map((h, i) => `<div><span>${Math.round(f.prob[i] * 100)}%</span><i style="height:${Math.max(2, f.prob[i] * 46)}px;opacity:${0.4 + Math.min(0.6, f.p50[i] / 8)}"></i><span>${h === 0 ? "ya" : "+" + h}</span></div>`).join("");
    };
    /** Paso de la animación (min de reloj): entre los fotogramas de cada minuto, los intermedios salen de frameBetween. */
    const STEP = 0.25;
    /** Velocidad de la animación: minutos de reloj por segundo (los 30 min en 5 s). */
    const SPEED = 6;
    // fotogramas guardados (uno por minuto, los últimos 30) + ahora, y los instantes de la animación
    let keys: RadarFrame[] = [], times: number[] = [], keyTimes = new Set<string>();
    const tk = (t: number) => t.toFixed(3);
    const buildFrames = () => {
      const now = radarFrame(w);
      keys = [...w.history.filter((h) => w.clock - h.clock <= 30.5 && w.clock - h.clock > 1e-6), now];
      times = [];
      for (let k = 0; k < keys.length - 1; k++) for (let t = keys[k].clock; t < keys[k + 1].clock - 1e-6; t += STEP) times.push(t);
      times.push(now.clock);
      keyTimes = new Set(keys.map((f) => tk(f.clock)));
    };
    buildFrames();
    const nowT = () => times[times.length - 1];
    /** El campo en el instante t: el fotograma guardado si lo hay; si no, reconstruido entre los dos que lo rodean. */
    const frameAt = (t: number): RadarFrame => {
      let k = keys.length - 1;
      while (k > 0 && keys[k].clock > t + 1e-6) k--;
      return Math.abs(keys[k].clock - t) < 1e-6 || k === keys.length - 1 ? keys[k] : frameBetween(keys[k], keys[k + 1], t);
    };
    const radarInfo = () => `Últimos ${Math.round(w.clock - keys[0].clock)} min: una imagen por minuto y los pasos intermedios cada 15 s. Viento en altura ${w.windSpeed.toFixed(0)} km/h hacia ${dirName(w.windDir)}.`;
    let fcClock = w.clock;
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
    const tcx = (minx + maxx) / 2000, tcy = (miny + maxy) / 2000;
    const views = {
      reg: { cx: 0, cy: 0, R: 40, rings: [10, 20, 30, 40], scale: 10, S: 240 },
      cir: { cx: tcx, cy: tcy, R: (Math.max(maxx - minx, maxy - miny) / 2000) * 1.7, rings: [] as number[], scale: 1, S: 160 },
    };
    let view: keyof typeof views = "reg";
    const ck = (t: number) => `${view}|${tk(t)}`;
    const job = (t: number) => { const v = views[view]; return { key: ck(t), frame: frameAt(t), cx: v.cx, cy: v.cy, R: v.R, S: v.S }; };
    // fondo de mapa y lienzo de cada vista, una vez
    const bgs: Partial<Record<keyof typeof views, { bg: Uint8ClampedArray; img: ImageData; cv: HTMLCanvasElement }>> = {};
    const layer = () => {
      const v = views[view];
      if (!bgs[view]) { const c = document.createElement("canvas"); c.width = c.height = v.S; bgs[view] = { bg: terrainRGB(v.cx, v.cy, v.R, v.S), img: new ImageData(v.S, v.S), cv: c }; }
      return bgs[view]!;
    };
    let cur = nowT();
    let playing = keys.length > 1;
    const legend = RADAR_STEPS.map(([v, col]) => `<div style="background:${col}"><span>${v}</span></div>`).join("");
    open(`<div class="row"><span class="tab">Radar meteorológico</span><span class="grow"></span><div class="seg" id="rv" style="margin:0"><button data-v="reg" class="on">40 km</button><button data-v="cir">Circuito</button></div></div>
      <canvas id="radar" class="radar" style="margin-top:6px"></canvas>
      <div class="row" style="margin-top:4px"><button id="rplay" style="min-width:44px">${playing ? "⏸" : "▶"}</button><input type="range" id="rslide" class="grow" min="${times[0]}" max="${nowT()}" step="any" value="${cur}"><span class="mono small" id="rlab"></span></div>
      <div class="rlegend">${legend}<em>mm/h</em></div>
      <div class="small dim" style="margin:4px 0" id="rinfo">${radarInfo()}</div>
      <h2>Previsión de tu meteorólogo (lluvia en algún punto del circuito)</h2>
      <div class="fc" id="rfc">${fcBars()}</div>
      <div class="small dim" style="margin:6px 0">Extrapola lo que ve el radar; no sabe qué chubascos nacerán ni cuándo se desharán. Lisos hasta ~0,15 mm de agua en pista, intermedios ~0,15–1 mm, lluvia por encima.</div>
      <button data-close style="width:100%">Cerrar</button>`, (el) => {
      const cv = el.querySelector<HTMLCanvasElement>("#radar")!;
      const slide = el.querySelector<HTMLInputElement>("#rslide")!;
      const lab = el.querySelector<HTMLElement>("#rlab")!;
      const playBtn = el.querySelector<HTMLButtonElement>("#rplay")!;
      let drawn = "";
      const painter = new RadarFrames(radarCache, (key) => { if (key.startsWith(view + "|")) drawn = ""; });
      /** Qué dibujar ahora: primero el instante que se ve, luego los fotogramas de cada minuto y al final los
       *  intermedios, de los más nuevos a los más viejos (la animación se va afinando mientras se mira). */
      painter.source(() => {
        const free = (t: number) => !radarCache.has(ck(t)) && !painter.pending(ck(t));
        const shown = times.reduce((b, t) => (Math.abs(t - cur) < Math.abs(b - cur) ? t : b), times[0]);
        if (free(shown)) return job(shown);
        for (let i = times.length - 1; i >= 0; i--) if (keyTimes.has(tk(times[i])) && free(times[i])) return job(times[i]);
        for (let i = times.length - 1; i >= 0; i--) if (free(times[i])) return job(times[i]);
        return null;
      });
      /** El fotograma más cercano a cur que ya está dibujado (antes que él, si lo hay). */
      const shownTime = () => {
        let best = -1;
        for (const t of times) if (radarCache.has(ck(t))) { if (t <= cur + 1e-6 || best < 0) best = t; if (t > cur + 1e-6) break; }
        return best;
      };
      const draw = (t: number) => {
        const dpr = window.devicePixelRatio || 1;
        const W = cv.clientWidth * dpr;
        if (cv.width !== W) { cv.width = W; cv.height = W; }
        const g = cv.getContext("2d")!;
        const v = views[view], L = layer();
        // nada dibujado aún en esta vista (al abrir o al cambiarla): el de ahora, ya, en este hilo
        if (t < 0) { t = nowT(); painter.now(job(t)); }
        L.cv.getContext("2d")!.putImageData(paintBands(radarCache.get(ck(t))!, L.img, L.bg), 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(L.cv, 0, 0, W, W);
        const k = W / (2 * v.R); // px por km
        const px = (x: number) => W / 2 + (x - v.cx) * k, py = (y: number) => W / 2 - (y - v.cy) * k;
        // anillos de distancia
        g.strokeStyle = "rgba(255,255,255,.22)"; g.lineWidth = 1 * dpr;
        g.fillStyle = "rgba(255,255,255,.55)"; g.font = `600 ${10 * dpr}px "Titillium Web", sans-serif`;
        for (const r of v.rings) { g.beginPath(); g.arc(px(0), py(0), r * k, 0, 7); g.stroke(); g.fillText(`${r} km`, px(0) + 3 * dpr, py(0) - r * k + 11 * dpr); }
        // circuito
        if (view === "cir") {
          g.lineJoin = "round"; g.lineCap = "round";
          for (const [col, lw] of [["rgba(0,0,0,.7)", 5], ["#fff", 2.2]] as const) {
            g.strokeStyle = col; g.lineWidth = lw * dpr; g.beginPath();
            for (let i = 0; i < track.xs.length; i += 3) { const x = px(track.xs[i] / 1000), y = py(track.ys[i] / 1000); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
            g.closePath(); g.stroke();
          }
        } else { g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(px(0), py(0), 4 * dpr, 0, 7); g.fill(); g.stroke(); }
        // norte y escala
        g.fillStyle = "#fff"; g.font = `900 ${11 * dpr}px "Titillium Web", sans-serif`; g.textAlign = "center";
        g.beginPath(); g.moveTo(W - 18 * dpr, 10 * dpr); g.lineTo(W - 23 * dpr, 24 * dpr); g.lineTo(W - 13 * dpr, 24 * dpr); g.closePath(); g.fill();
        g.fillText("N", W - 18 * dpr, 36 * dpr); g.textAlign = "left";
        const sl = v.scale * k;
        g.fillRect(10 * dpr, W - 14 * dpr, sl, 3 * dpr);
        g.font = `700 ${10 * dpr}px "Titillium Web", sans-serif`; g.fillText(`${v.scale} km`, 10 * dpr, W - 19 * dpr);
        // hora del fotograma (rótulo de tele)
        const live = w.clock - t < 0.01;
        const tag = live ? "AHORA" : `−${Math.max(1, Math.round(w.clock - t))} MIN`;
        g.font = `900 ${13 * dpr}px "Titillium Web", sans-serif`;
        const t1 = fmtHour(t), w1 = g.measureText(t1).width + 14 * dpr, w2 = g.measureText(tag).width + 14 * dpr;
        g.fillStyle = "rgba(0,0,0,.85)"; g.fillRect(8 * dpr, 8 * dpr, w1, 22 * dpr);
        g.fillStyle = live ? "#e3261c" : "#ffd84a"; g.fillRect(8 * dpr + w1, 8 * dpr, w2, 22 * dpr);
        g.fillStyle = "#fff"; g.fillText(t1, 15 * dpr, 24 * dpr);
        g.fillStyle = live ? "#fff" : "#000"; g.fillText(tag, 15 * dpr + w1, 24 * dpr);
        if (document.activeElement !== slide) slide.value = String(cur);
        lab.textContent = fmtHour(t);
        drawn = ck(t);
      };
      /** La sesión sigue corriendo con la hoja abierta: fotograma de ahora nuevo, y los del historial que entran y salen. */
      const refresh = () => {
        if (w.clock - nowT() < 0.5) return;
        const live = cur >= nowT() - 1e-6;
        buildFrames();
        const keep = new Set(times.map(tk));
        for (const key of [...radarCache.keys()]) if (!keep.has(key.slice(key.indexOf("|") + 1))) radarCache.delete(key);
        if (live) cur = nowT(); else cur = Math.max(cur, times[0]);
        slide.min = String(times[0]); slide.max = String(nowT());
        el.querySelector<HTMLElement>("#rinfo")!.textContent = radarInfo();
        if (w.clock - fcClock >= 1) { fcClock = w.clock; el.querySelector<HTMLElement>("#rfc")!.innerHTML = fcBars(); }
        drawn = "";
        painter.kick();
      };
      // animación: los 30 min en 5 s, con una pausa en «ahora»; solo se redibuja cuando cambia el fotograma
      let last = performance.now(), hold = 0, lastRefresh = last;
      const tick = (ts: number) => {
        if (!document.body.contains(cv)) { painter.dispose(); return; }
        const dt = Math.min(0.1, (ts - last) / 1000);
        last = ts;
        if (ts - lastRefresh > 500) { lastRefresh = ts; refresh(); }
        if (playing) {
          if (cur >= nowT() - 1e-6) { hold += dt; if (hold > 1.4) { hold = 0; cur = times[0]; painter.kick(); } }
          else cur = Math.min(nowT(), cur + dt * SPEED);
        }
        const t = shownTime();
        if (t < 0 || ck(t) !== drawn) draw(t);
        requestAnimationFrame(tick);
      };
      draw(shownTime());
      requestAnimationFrame(tick);
      playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? "⏸" : "▶"; };
      slide.oninput = () => { cur = Number(slide.value); playing = false; playBtn.textContent = "▶"; painter.kick(); };
      el.querySelectorAll<HTMLButtonElement>("#rv button").forEach((b) => (b.onclick = () => {
        view = b.dataset.v as keyof typeof views;
        el.querySelectorAll("#rv button").forEach((x) => x.classList.toggle("on", x === b));
        drawn = "";
        painter.kick();
      }));
    }, onClosed);
  }
  function radioSheet() {
    unreadRadio = 0;
    radioOpen = true;
    updateSideBadges();
    // mensajes y comentarios de Lobato, mezclados por orden (los más nuevos arriba)
    type Row = { t: number; lap: number; text: string; tab: string; cls: string };
    const rows: Row[] = sess.events.slice(-150).map((e) => ({ t: e.t, lap: e.lap, text: withOrig(e), tab: tabOf(e), cls: e.mitica ? "mit" : e.kind === "control" && /ROJA/.test(e.text) ? "red" : e.kind === "control" || e.kind === "weather" ? "ctl" : "" }));
    if (prefs.lobato !== false) for (const c of lob.list) rows.push({ t: c.t + 1e-6, lap: c.lap, text: c.text, tab: LOB_TAB, cls: "lob" });
    if (prefs.experta !== false) for (const c of exp.list) rows.push({ t: c.t + 2e-6, lap: c.lap, text: c.text, tab: EXP_TAB, cls: "exp" });
    rows.sort((a, b) => b.t - a.t);
    open(`<span class="tab">Radio y dirección de carrera</span><div style="margin:6px 0;display:flex;flex-direction:column;gap:3px">${rows.slice(0, 200).map((e) => rmHtml(`${race ? "V" + e.lap : fmtClock(e.t)} · ${e.tab}`, e.text, e.cls)).join("") || "<div class='dim'>Sin mensajes.</div>"}</div><button data-close style="width:100%">Cerrar</button>`, () => {}, () => { radioOpen = false; });
  }

  // ------------------------------------------------- menú, datos y ajustes
  /** Datos del fin de semana, a mano dentro de la sesión (y en la parrilla, que es cuando hacen falta). */
  function dataSheet(onClosed?: () => void) {
    const team = wk.teams.find((t) => t.id === wk.playerTeam)!;
    const me = mine();
    const runs = weekendLongRuns(wk.st).concat(sess.longRuns.map((r) => ({ kind, r })));
    open(`<div class="row"><span class="tab">Datos del fin de semana</span><span class="grow"></span><button data-close>Cerrar</button></div>
      <h2>Lo que saben tus ingenieros</h2>
      ${knowledgeTable(wk.st, track, team, me[0].d, sess.weather.trackT, sess.weather.airT, sess.rubber)}
      ${(() => { const s = setupLive(); return s ? `<h2>Reglaje</h2><div class="small">El ingeniero cree que el óptimo en seco está en carga <b>${fmtStepRange(s.est.a, s.h)}</b> y en altura <b>${fmtStepRange(s.est.r, s.h)}</b> <span class="${setupCls(s.h)}">(±${fmtStep(s.h).replace("+", "")})</span>, con ${s.laps} vueltas de libres del equipo. Cuantas más, más afina; el reglaje se cambia en el garaje entre sesiones.</div>` : ""; })()}
      <div class="insheet">${longRunsPanel(runs, wk.playerTeam) || `<h2>Tandas largas</h2><div class="dim small">Todavía no hay tandas largas en seco.</div>`}</div>
      <h2>Juegos de neumáticos</h2>
      ${me.map((c) => `<div style="margin-bottom:6px"><b>${esc(c.d.abrev)}</b><div class="row wrap small" style="gap:4px;margin-top:3px">${setPills(c.e.sets)}</div></div>`).join("")}
      <div class="small dim">El porcentaje es la goma que le queda a cada juego; tachados, los devueltos.</div>
      <button data-close style="width:100%;margin-top:8px">Cerrar</button>`, () => {}, onClosed);
  }
  /** Qué momentos paran la sesión sola, cada uno por separado. */
  function settingsSheet() {
    const items: [keyof PausePrefs, string, string][] = [
      ["control", "Dirección de carrera", "Coche de seguridad, VSC, banderas rojas y relanzadas."],
      ["estratega", "Consejos del estratega", "Cuando recomienda parar esta vuelta."],
      ["radio", "Radio de tus pilotos", "Neumáticos que se acaban, pista que se moja o se seca."],
      ["partes", "Partes de la clasificación", "Final y principio de cada parte (Q1, Q2, Q3)."],
      ["garaje", "Piloto sin programa", "En libres y clasificación, cuando uno que llevas tú vuelve al garaje sin nada programado."],
    ];
    open(`<div class="row"><span class="tab">Ajustes</span><span class="grow"></span><button data-close>Cerrar</button></div>
      <h2>La sesión se para sola con…</h2>
      ${items.map(([k, n, d]) => `<label class="optrow"><input type="checkbox" data-p="${k}" ${prefs.pausas[k] ? "checked" : ""}><span><b>${n}</b><br><span class="small dim">${d}</span></span></label>`).join("")}
      <div class="row" style="gap:4px;margin:8px 0"><button id="pall" class="grow">Todas</button><button id="pnone" class="grow">Ninguna</button></div>
      <h2>Retransmisión</h2>
      <label class="optrow"><input type="checkbox" id="plob" ${prefs.lobato !== false ? "checked" : ""}><span><b>Comentarios de Antonio Lobato</b><br><span class="small dim">Comenta adelantamientos, banderas, paradas, la pole y cómo va la carrera. Salen en la caja de la izquierda y en Radio.</span></span></label>
      <h2>Carrera</h2>
      <label class="optrow"><input type="checkbox" id="ppel" ${prefs.pelea !== false ? "checked" : ""}><span><b>Atacar solo en la pelea</b><br><span class="small dim">Con uno a menos de 0,7 s, tus pilotos suben el motor a Potencia y el ritmo a Atacar (si los llevabas en Normal y sobra gasolina), como hace la IA. Al alejarse vuelven a lo que tenías.</span></span></label>
      <label class="optrow"><input type="checkbox" id="prot" ${prefs.rotulos !== false ? "checked" : ""}><span><b>Rótulos de tele en 3D</b><br><span class="small dim">Sectores frente a la pole al acabar una vuelta de clasificación, récord del circuito, batallas, neumáticos de los cinco primeros y la radio de tus pilotos.</span></span></label>
      <h2>Sonido</h2>
      <label class="optrow"><input type="checkbox" id="psnd" ${prefs.sonido.sonido ? "checked" : ""}><span><b>Sonido</b><br><span class="small dim">Motores, público, lluvia, viento, paradas, semáforos y choques. Empieza al tocar la velocidad, el 3D o la salida.</span></span></label>
      <label class="optrow"><input type="checkbox" id="pvoz" ${prefs.sonido.voz ? "checked" : ""}><span><b>Voz en la radio</b><br><span class="small dim">Los mensajes importantes de tus pilotos y del ingeniero, en voz alta (uno cada 8 s como mucho), con la voz en español del dispositivo.${audio.hasVoice() ? "" : " <span class=\"yellow\">Este dispositivo no tiene voz en español: sin voz.</span>"}</span></span></label>
      <label class="optrow"><input type="checkbox" id="pexp" ${prefs.experta !== false ? "checked" : ""}><span><b>Comentarios del experto técnico</b><br><span class="small dim">${EXPERTA}, ingeniero y comentarista técnico, explica la estrategia: undercuts, paradas con coche de seguridad, gomas y lluvia. Habla menos que Lobato y con su propia voz.</span></span></label>
      <label class="optrow"><input type="checkbox" id="pvozl" ${prefs.sonido.vozLobato ? "checked" : ""}><span><b>Voz de Lobato</b><br><span class="small dim">Sus comentarios en voz alta, con otra voz.</span></span></label>
      ${([["volumen", "Volumen general"], ["motores", "Motores"], ["ambiente", "Ambiente"], ["radio", "Radio"]] as const).map(([k, n]) => `<label class="optrow volrow"><span class="grow">${n}</span><input type="range" min="0" max="100" step="5" data-vol="${k}" value="${Math.round(prefs.sonido[k] * 100)}" aria-label="${n}"></label>`).join("")}
      <h2>Vibración</h2>
      <label class="optrow"><input type="checkbox" id="phap" ${prefs.haptica !== false ? "checked" : ""}><span><b>Vibración háptica</b><br><span class="small dim">Toque suave en Android con los semáforos de salida, coche de seguridad, confirmación de parada y controles clave.</span></span></label>
      <h2>Mapa 3D</h2>
      <label class="optrow"><input type="checkbox" id="pperf" ${prefs.rendimiento3d ? "checked" : ""}><span><b>Mostrar rendimiento del 3D</b><br><span class="small dim">Fotogramas por segundo, calidad, resolución y triángulos, en una esquina del mapa. Tocándolo cambia la calidad.</span></span></label>
      <button type="button" id="pdiag" style="width:100%;margin:4px 0 8px">Guardar las medidas de esta sesión (JSON)</button>
      <label class="optrow"><input type="checkbox" id="pahorro" ${prefs.ahorro3d ? "checked" : ""}><span><b>Ahorro de batería (30 fps)</b><br><span class="small dim">Limita el mapa 3D a 30 fotogramas por segundo para gastar menos batería y evitar que el móvil se caliente.</span></span></label>
      <label class="optrow"><input type="checkbox" id="prec" ${prefs.reconstruidos !== false ? "checked" : ""}><span><b>Circuitos detallados</b><br><span class="small dim">La mayoría de los circuitos del calendario, dibujados sobre su foto aérea. Quítalo si ahí el mapa va a tirones. Se aplica al abrir la siguiente sesión.</span></span></label>
      <div class="optrow" style="display:block"><b>Calidad del 3D</b><br><span class="small dim">Automática: empieza alta y baja sola si el dispositivo no llega. 0: sin sombras ni efectos · 1: sombras · 2: resplandor · 3: oclusión ambiental y desenfoque.</span>
        <div class="row qsel" style="gap:4px;margin-top:6px">${[["auto", "Auto"], ["0", "0"], ["1", "1"], ["2", "2"], ["3", "3"]].map(([v, n]) => `<button class="grow${(prefs.calidad3d === undefined ? "auto" : String(prefs.calidad3d)) === v ? " on" : ""}" data-q="${v}">${n}</button>`).join("")}</div></div>
      <div class="small dim">Un aviso que para la sesión se reanuda tocándolo o con ▶. La velocidad que elijas se recuerda para la próxima sesión. ⏩ avanza a toda velocidad hasta que pasa algo de tus pilotos (sale o vuelve, marca tiempo, para, un aviso del ingeniero) o de dirección de carrera.<br>Teclado: espacio pausa, 1-6 o −/+ velocidad, F hasta lo siguiente, P pilotos, M muro, R radar, D radio, T columna de la torre, Esc cierra.</div>
      <button data-close style="width:100%;margin-top:8px">Cerrar</button>`, (el) => {
      const boxes = el.querySelectorAll<HTMLInputElement>("[data-p]");
      boxes.forEach((b) => (b.onchange = () => { prefs.pausas[b.dataset.p as keyof PausePrefs] = b.checked; savePrefs(prefs); }));
      const all = (v: boolean) => { boxes.forEach((b) => { b.checked = v; prefs.pausas[b.dataset.p as keyof PausePrefs] = v; }); savePrefs(prefs); };
      el.querySelector<HTMLButtonElement>("#pall")!.onclick = () => all(true);
      el.querySelector<HTMLButtonElement>("#pnone")!.onclick = () => all(false);
      const lb = el.querySelector<HTMLInputElement>("#plob")!;
      lb.onchange = () => { prefs.lobato = lb.checked; savePrefs(prefs); renderMessages(); };
      const pe = el.querySelector<HTMLInputElement>("#pexp")!;
      pe.onchange = () => { prefs.experta = pe.checked; savePrefs(prefs); renderMessages(); };
      const pp = el.querySelector<HTMLInputElement>("#ppel")!;
      pp.onchange = () => { prefs.pelea = pp.checked; sess.autoFight = pp.checked; savePrefs(prefs); };
      const pr = el.querySelector<HTMLInputElement>("#prot")!;
      pr.onchange = () => { prefs.rotulos = pr.checked; savePrefs(prefs); };
      const ps = el.querySelector<HTMLInputElement>("#psnd")!;
      ps.onchange = () => { prefs.sonido.sonido = ps.checked; if (ps.checked) unlockAudio(); soundPrefsChanged(); };
      const pv = el.querySelector<HTMLInputElement>("#pvoz")!, pvl = el.querySelector<HTMLInputElement>("#pvozl")!;
      pv.onchange = () => { prefs.sonido.voz = pv.checked; unlockAudio(); soundPrefsChanged(); };
      pvl.onchange = () => { prefs.sonido.vozLobato = pvl.checked; unlockAudio(); soundPrefsChanged(); };
      el.querySelectorAll<HTMLInputElement>("[data-vol]").forEach((r) => (r.oninput = () => { prefs.sonido[r.dataset.vol as "volumen"] = Number(r.value) / 100; soundPrefsChanged(); }));
      const ph = el.querySelector<HTMLInputElement>("#phap")!;
      ph.onchange = () => { prefs.haptica = ph.checked; savePrefs(prefs); if (ph.checked) haptic(HAPTIC.tap); };
      const pf = el.querySelector<HTMLInputElement>("#pperf")!;
      el.querySelector<HTMLButtonElement>("#pdiag")!.onclick = exportaDiagnostico;
      pf.onchange = () => { prefs.rendimiento3d = pf.checked; savePrefs(prefs); renderPerf(); };
      const pa = el.querySelector<HTMLInputElement>("#pahorro")!;
      pa.onchange = () => { prefs.ahorro3d = pa.checked; savePrefs(prefs); m3?.idle(); renderPerf(); };
      const prc = el.querySelector<HTMLInputElement>("#prec")!;
      prc.onchange = () => { prefs.reconstruidos = prc.checked; savePrefs(prefs); usaReconstruidos(prc.checked); };
      const qb = el.querySelectorAll<HTMLButtonElement>("[data-q]");
      qb.forEach((b) => (b.onclick = () => {
        setQuality3d(b.dataset.q === "auto" ? undefined : Number(b.dataset.q));
        qb.forEach((x) => x.classList.toggle("on", x === b));
      }));
    });
  }
  function menuSheet() {
    if (ended || skipping) return;
    open(`<div class="row"><span class="tab">${esc(SESSION_NAMES[kind])}</span><span class="grow"></span><button data-close>Cerrar</button></div>
      <div class="menulist">
        <button data-m="data"><b>Datos del fin de semana</b><span>Lo que saben tus ingenieros, tandas largas y juegos de neumáticos</span></button>
        <button data-m="skip"><b>⏭ Simular hasta el final</b><span>El equipo lleva a tus pilotos y se calcula lo que queda</span></button>
        <button data-m="settings"><b>Ajustes</b><span>Qué momentos paran la sesión sola · atajos de teclado</span></button>
        ${onExit ? `<button data-m="exit"><b>${scn ? esc(scn.exitLabel) : "Salir al fin de semana"}</b><span>${scn ? esc(scn.exitHint) : started ? "La sesión se guarda tal cual y se retoma con «Reanudar»" : "Aún no ha empezado: al volver se empieza de cero"}</span></button>` : ""}
      </div>`, (el, close) => {
      el.querySelectorAll<HTMLButtonElement>("[data-m]").forEach((b) => (b.onclick = () => {
        const m = b.dataset.m;
        close();
        if (m === "data") dataSheet();
        else if (m === "skip") skipToEnd();
        else if (m === "settings") settingsSheet();
        else if (m === "exit") exitSession();
      }));
    });
  }

  // -------------------------------------------------- previa de carrera
  /**
   * Parrilla: condiciones de pista (con el radar a un toque), y por piloto la estrategia, el neumático
   * de salida y el combustible. Con dos pilotos se ve uno cada vez, con una pestaña por piloto que ya
   * resume lo elegido (neumático y paradas), para no tener que bajar media pantalla hasta el segundo.
   */
  function preRace(start: () => void) {
    const me = mine();
    const team = wk.teams.find((t) => t.id === wk.playerTeam)!;
    // estrategias para elegir: las mejores distintas según lo que sabe el equipo
    const plansOf = new Map(me.map((c) => [c.id, planOptions(sess, c, c.e.knowledge, 3)]));
    const sigOf = (p: { stints: { c: string; endLap: number }[] }) => p.stints.map((x) => `${x.c}${x.endLap}`).join("-");
    // lo decidido en la reunión de estrategia (PLAN-PADDOCK-GP.md, fase 1): salir con otro plan baja el compromiso
    const reu = wk.st.reunion && !wk.st.reunion.auto ? wk.st.reunion : null;
    // (los planes de la reunión se reconocen por sus compuestos: al montar el neumático de salida cambian las vueltas)
    const seqOf = (p: { stints: { c: string }[] }) => p.stints.map((x) => x.c).join("");
    const reuOf = (c: Car) => reu?.pilotos.find((p) => p.carId === c.id);
    const comp0 = new Map(me.map((c) => [c.id, c.compromiso]));
    const grid = sess.order();
    let cur = 0;
    let showManual = !reu;

    // ---- condiciones: lo mismo que ve el meteorólogo en el radar, resumido
    const w = sess.weather;
    const raceMin = (sess.laps * track.refLap) / 60;
    const HZ = [0, 10, 20, 30, 45, 60, 90].filter((h, i, a) => i < 2 || a[i - 1] < raceMin);
    const pts = track.ms.filter((_, i) => i % 3 === 0).map((m) => [m.x / 1000, m.y / 1000] as [number, number]);
    // con su propio generador: mirar la previsión no puede cambiar la carrera
    const fc = forecast(w, team.meteo, new Rng(Math.floor(sess.wall) + 11), 30, HZ, pts);
    const lapAt = (min: number) => Math.min(sess.laps, Math.max(1, Math.round((min * 60) / track.refLap) + 1));
    const water = sess.avgWater(), rainNow = sess.rainOnTrack();
    const state = water > WET.iw ? ["Muy mojada", "W", "wet2"] : water > WET.si ? ["Mojada", "I", "wet1"] : water > 0.03 ? ["Húmeda", "", "damp"] : ["Seca", "", "dry"];
    const peak = fc.prob.reduce((k, p, i) => (p > fc.prob[k] ? i : k), 0);
    const dryFrom = fc.prob.findIndex((p) => p < 0.3);
    const outlook = fc.prob[peak] < 0.12 ? "Sin lluvia a la vista"
      : fc.prob[0] >= 0.5 ? (dryFrom > 0 && lapAt(HZ[dryFrom]) < sess.laps * 0.9 ? `Debería dejar de llover hacia la vuelta ${lapAt(HZ[dryFrom])}` : "Lluvia casi toda la carrera, si nada cambia")
      : `Puede llover hacia la vuelta ${lapAt(HZ[peak])} (${Math.round(fc.prob[peak] * 100)} %)`;
    const wind = windNow(w);
    const wxHtml = `<div class="pr-wx">
      <button class="pr-mini" id="preradar" title="Abrir el radar meteorológico"><canvas></canvas><span>Radar ›</span></button>
      <div class="pr-wxd">
        <div class="pr-st"><b class="pr-pill ${state[2]}">${state[0]}</b>${water > 0.03 ? `<span>${water.toFixed(2)} mm de agua</span>` : ""}${rainNow > 0.1 ? `<span>llueve ${rainNow.toFixed(1)} mm/h</span>` : ""}</div>
        <div class="pr-nums"><span><small>Asfalto</small>${w.trackT.toFixed(0)}°</span><span><small>Aire</small>${w.airT.toFixed(0)}°</span><span><small>Viento</small>${wind.speed.toFixed(0)} km/h ${dirName(wind.dir)}</span></div>
        <div class="pr-out">${outlook}</div>
        <div class="pr-fc" title="Probabilidad de lluvia en algún punto del circuito, según tu meteorólogo">${HZ.map((h, i) => `<div><b>${Math.round(fc.prob[i] * 100)}</b><i><i style="height:${Math.max(4, fc.prob[i] * 100)}%;opacity:${0.45 + Math.min(0.55, fc.p50[i] / 6)}"></i></i><span>${h === 0 ? "ya" : `+${h}′`}</span><span class="dim">v${lapAt(h)}</span></div>`).join("")}</div>
      </div>
    </div>`;

    // ---- estrategia: cada plan como una barra con sus tandas a escala
    const planBar = (stints: { c: Compound; endLap: number }[]) => {
      let from = 0;
      const segs = stints.map((x) => {
        const n = x.endLap - from;
        const seg = `<i style="flex:${n};--tc:${COMPOUNDS[x.c].color}"><b>${x.c}</b><span>${n} v</span></i>`;
        from = x.endLap;
        return seg;
      }).join("");
      const marks = stints.slice(0, -1).map((x) => `<span style="left:${(x.endLap / sess.laps) * 100}%">v${x.endLap}</span>`).join("");
      return `<div class="pr-bar">${segs}</div><div class="pr-ax">${marks}</div>`;
    };
    const riskOf = (x: number) => (x < 4 ? ["bajo", "ok"] : x < 9 ? ["medio", "mid"] : ["alto", "bad"]);
    const planCard = (c: Car, i: number) => {
      const opts = plansOf.get(c.id) ?? [];
      const sel = opts.findIndex((o) => sigOf(o.plan) === sigOf(c.plan));
      const cards = opts.map((o, j) => {
        const [rw, rc] = riskOf(o.ifWorse);
        const ru = reuOf(c);
        const tag = ru && seqOf(o.plan) === seqOf({ stints: ru.planA }) ? `<em class="pr-reu">Plan A</em>` : ru?.planB && seqOf(o.plan) === seqOf(ru.planB) ? `<em class="pr-reu b">Plan B</em>` : "";
        return `<button data-plan="${j}" class="pr-plan${j === sel ? " on" : ""}">
          <div class="pr-ph"><b>${o.stops} ${o.stops === 1 ? "parada" : "paradas"}${tag}</b><span class="${o.delta < 0.05 ? "best" : ""}">${o.delta < 0.05 ? "la más rápida" : `+${o.delta.toFixed(1)} s`}</span></div>
          ${planBar(o.plan.stints)}
          <div class="pr-risk ${rc}" title="Lo que perdería este plan si los neumáticos se gastan un 15 % más de lo que cree el equipo">Riesgo si gastan más: <b>${rw}</b> · +${o.ifWorse.toFixed(1)} s</div>
        </button>`;
      }).join("");
      // con un neumático de salida que no es el de ningún plan, el equipo rehace el plan: se ve aquí
      const ruO = reuOf(c);
      const ownTag = ruO && seqOf(c.plan) === seqOf({ stints: ruO.planA }) ? `<em class="pr-reu">Plan A</em>` : ruO?.planB && seqOf(c.plan) === seqOf(ruO.planB) ? `<em class="pr-reu b">Plan B</em>` : "";
      const own = sel < 0 && c.plan.stints.length ? `<div class="pr-plan on own"><div class="pr-ph"><b>${c.plan.stints.length - 1} ${c.plan.stints.length === 2 ? "parada" : "paradas"}${ownTag}</b><span>${ownTag ? "el de la reunión, con el neumático montado" : "el plan del equipo con el neumático montado"}</span></div>${planBar(c.plan.stints)}</div>` : "";
      return `<div class="pr-plans" data-plans="${i}">${own}${cards}</div>`;
    };

    // ---- neumático de salida y combustible
    const FUEL: [number, string, string][] = [
      [-1.2, "Muy justo", "Lo más ligero al salir, pero habrá que levantar el pie en las últimas vueltas."],
      [-0.5, "Justo", "Algo más ligero. Con un coche de seguridad (se gasta la mitad) suele llegar sin ahorrar."],
      [0, "Exacto", "Llega a ritmo normal. Si atacas o usas mucho motor, no sobra nada."],
      [0.6, "Con margen", "Más seguro para atacar y defender; pesa algo más al principio."],
    ];
    const wetStart = (c: Car) => {
      const sw = sess.startWater(c);
      if (sw <= WET.si) return "";
      const rc: Compound = sw > WET.iw * 1.05 ? "W" : "I";
      const has = c.tyres?.c === rc;
      const set = has ? undefined : c.e.sets.filter((s) => s.c === rc && !s.returned && !s.punctured).sort((a, b) => setWear(a) - setWear(b))[0];
      return `<div class="pr-wet">${tyreHtml(rc, true)}<div class="grow"><b>Salida en mojado</b><div class="small">Con ${sw.toFixed(2)} mm previstos al empezar, el equipo recomienda ${COMPOUNDS[rc].name.toLowerCase()}s. Las estrategias de abajo son para cuando se seque.</div></div>${set ? `<button data-wet="${set.id}">Montar</button>` : has ? `<span class="small green">Montados</span>` : ""}</div>`;
    };
    const driverHtml = (c: Car, i: number) => {
      const fm = sess.fuelMargin(c);
      const fsel = FUEL.find(([v]) => Math.abs(fm - v) < 0.05);
      return `<div class="pr-drv">
        ${wetStart(c)}
        <h2>Estrategia <span class="dim small">· toca una para elegirla</span></h2>
        ${reuOf(c) ? `<div class="small dim" style="margin:-2px 0 6px">${reunionNote(c)}</div>` : ""}
        ${planCard(c, i)}
        <h2>Neumático de salida <span class="dim small">· el % es la goma que queda</span></h2>
        <div data-start="${i}">${setButtons(c, (s) => !sess.mandatoryWetStart || s.c === "W", c.tyres?.id)}</div>
        <h2>Combustible <span class="dim small">· ${c.fuel.toFixed(0)} kg</span></h2>
        <div class="seg" data-fuel="${i}">${FUEL.map(([v, n]) => `<button data-v="${v}" class="${fsel?.[0] === v ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="small dim" style="margin-top:-4px">${fsel ? fsel[2] : ""}</div>
      </div>`;
    };
    /** Lo que se decidió en la reunión para este piloto y su compromiso. */
    const reunionNote = (c: Car) => {
      const ru = reuOf(c)!;
      const k = c.compromiso ?? 0;
      const comp = k >= 0.4 ? `<span class="green">compromiso alto</span>` : k >= -0.1 ? "compromiso normal" : `<span class="red">compromiso bajo: obedecerá peor al muro</span>`;
      const b = c.planB;
      const bTxt = !b ? "sin plan B" : b.estado === "activo" ? "plan B elegido ya" : `plan B ${b.disparador === "desgaste" ? "si gastan más" : b.disparador === "coche_seguridad" ? "con coche de seguridad" : "si pierde puestos"}`;
      const fuera = seqOf(c.plan) !== seqOf({ stints: ru.planA }) && (!ru.planB || seqOf(c.plan) !== seqOf(ru.planB));
      return `🧠 Reunión: ${bTxt} · ${comp}${fuera ? ` · <span class="yellow">otro plan que el de la reunión</span>` : ""}`;
    };
    const tabHtml = (c: Car, i: number) => {
      const stops = Math.max(0, c.plan.stints.length - 1);
      return `<button data-drv="${i}" class="${i === cur ? "on" : ""}"><span class="pr-tp">${c.pitStart ? "PIT" : `P${grid.indexOf(c) + 1}`}</span><b>${esc(c.d.abrev)}</b>${c.tyres ? tyreHtml(c.tyres.c) : ""}<span class="dim">${stops} ${stops === 1 ? "parada" : "paradas"}</span></button>`;
    };
    const html = () => `<div class="row"><b class="up grow">Parrilla · ${SESSION_NAMES[kind]} · ${sess.laps} vueltas</b><button id="predata" title="Lo que saben tus ingenieros, tandas largas y juegos">Datos</button></div>
      ${wxHtml}
      <div class="small dim" style="margin:6px 0 4px">${kind === "RACE" ? "En seco hay que usar dos compuestos distintos. " : "Sin parada obligatoria. "}Sin repostaje: el combustible que cargues es el que hay.</div>
      ${sess.flag === "sc" ? `<div class="small yellow" style="margin-top:4px">🟨 Salida detrás del coche de seguridad: hay demasiada agua (${water.toFixed(1)} mm).${sess.mandatoryWetStart ? " <b>Neumáticos de lluvia extrema (W) obligatorios.</b>" : ""} Sigue en pista hasta que se pueda correr.</div>` : ""}
      ${reu ? `<div class="panel" style="margin:6px 0"><div class="bd small"><div class="row"><b class="grow">📋 Plan acordado en la reunión</b><button type="button" class="small" id="pr-toggle-man">${showManual ? "Ocultar ajustes" : "Ajustar manualmente"}</button></div><div class="dim" style="margin-top:4px">${me.map((c) => `<div><b>${esc(c.d.abrev)}</b>: salida ${tyreHtml(c.tyres?.c ?? "M")}${reuOf(c)?.planB ? " · Plan B armado" : ""}</div>`).join("")}</div></div></div>` : ""}
      ${showManual ? `${me.length > 1 ? `<div class="pr-tabs">${me.map(tabHtml).join("")}</div>` : `<div class="pr-tabs one">${tabHtml(me[0], 0)}</div>`}${driverHtml(me[cur], cur)}` : ""}
      <details class="fold"><summary>Parrilla completa · ${grid.length} coches</summary>
        <table class="tv">${grid.map((c, i) => `<tr class="${c.player ? "me" : ""}"><td><span class="pos">${c.pitStart ? "PIT" : i + 1}</span></td><td><span class="teamdot" style="background:${c.team.color}"></span>${esc(c.d.nombre)}</td><td>${c.player && c.tyres ? tyreHtml(c.tyres.c) : ""}</td></tr>`).join("")}</table>
        <div class="small dim" style="padding:4px 2px">Con qué neumático sale cada rival no se sabe hasta que se apagan los semáforos.</div>
      </details>`;

    let miniCache: HTMLCanvasElement | null = null;
    /** Radar en pequeño: la lluvia de ahora alrededor del circuito, con el trazado y el viento. */
    const drawMini = () => {
      const cv = el.querySelector<HTMLCanvasElement>("#preradar canvas");
      if (!cv) return;
      if (miniCache) { cv.width = miniCache.width; cv.height = miniCache.height; cv.getContext("2d")!.drawImage(miniCache, 0, 0); return; }
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
      const cx = (minx + maxx) / 2000, cy = (miny + maxy) / 2000;
      const R = Math.max(8, (Math.max(maxx - minx, maxy - miny) / 2000) * 3);
      const S = 96;
      const now = radarFrame(w);
      const src = document.createElement("canvas");
      src.width = S; src.height = S;
      src.getContext("2d")!.putImageData(colorize(renderField(now, cx, cy, R, S), S, S, terrain(cx, cy, R, S)), 0, 0);
      const dpr = window.devicePixelRatio || 1;
      const Wp = Math.round(cv.clientWidth * dpr) || S;
      cv.width = Wp; cv.height = Wp;
      const g = cv.getContext("2d")!;
      g.imageSmoothingEnabled = true;
      g.drawImage(src, 0, 0, Wp, Wp);
      const k = Wp / (2 * R);
      const px = (x: number) => Wp / 2 + (x - cx) * k, py = (y: number) => Wp / 2 - (y - cy) * k;
      g.lineJoin = "round";
      for (const [col, lw] of [["rgba(0,0,0,.8)", 3.5], ["#fff", 1.6]] as const) {
        g.strokeStyle = col; g.lineWidth = lw * dpr; g.beginPath();
        for (let i = 0; i < track.xs.length; i += 4) { const x = px(track.xs[i] / 1000), y = py(track.ys[i] / 1000); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.closePath(); g.stroke();
      }
      // flecha del viento en altura (hacia dónde se mueven los chubascos)
      const ax = Wp - 14 * dpr, ay = 14 * dpr, L = 9 * dpr, ux = Math.cos(w.windDir), uy = -Math.sin(w.windDir);
      g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = 2 * dpr;
      g.beginPath(); g.moveTo(ax - ux * L, ay - uy * L); g.lineTo(ax + ux * L, ay + uy * L); g.stroke();
      g.beginPath(); g.moveTo(ax + ux * (L + 3 * dpr), ay + uy * (L + 3 * dpr)); g.lineTo(ax + ux * L - uy * 4 * dpr, ay + uy * L + ux * 4 * dpr); g.lineTo(ax + ux * L + uy * 4 * dpr, ay + uy * L - ux * 4 * dpr); g.closePath(); g.fill();
      g.font = `700 ${9 * dpr}px "Titillium Web", sans-serif`; g.fillStyle = "rgba(255,255,255,.8)";
      g.fillText(`${Math.round(R)} km`, 4 * dpr, 12 * dpr);
    };

    sheetOpen = true;
    // obligatoria: no se cierra tocando fuera ni con «atrás» (antes se podía cerrar sin dar la salida
    // y la carrera se quedaba muerta). La salida está siempre a la vista, en el pie.
    const { el, close } = sheet(`<div id="pre">${html()}</div>
      <div class="sheet-foot">${onExit ? `<button id="preexit">Volver</button>` : ""}<button class="red big-cta" id="lights">🚦 Salida</button></div>`, () => { sheetOpen = false; }, { modal: true });
    const rerender = () => {
      // al elegir algo se repinta la hoja: los plegables se quedan como estaban
      const opened = Array.from(el.querySelectorAll<HTMLDetailsElement>("#pre details"), (d) => d.open);
      el.querySelector("#pre")!.innerHTML = html();
      el.querySelectorAll<HTMLDetailsElement>("#pre details").forEach((d, i) => { d.open = !!opened[i]; });
      wire();
    };
    // las hojas que se abren encima (radar, datos) no cierran esta
    const reopen = () => { sheetOpen = true; };
    const wire = () => {
      const c = me[cur];
      const tmb = el.querySelector<HTMLButtonElement>("#pr-toggle-man");
      if (tmb) tmb.onclick = () => { showManual = !showManual; rerender(); };
      el.querySelectorAll<HTMLButtonElement>("[data-drv]").forEach((b) => (b.onclick = () => { cur = Number(b.dataset.drv); buzz(HAPTIC.tap); rerender(); }));
      el.querySelectorAll<HTMLButtonElement>("[data-plan]").forEach((b) => (b.onclick = () => {
        const o = plansOf.get(c.id)![Number(b.dataset.plan)];
        // en seco, se sale con el neumático del plan elegido (montarlo recalcula el plan: va antes)
        const first = o.plan.stints[0];
        if (sess.startWater(c) <= WET.si && first.setId && c.tyres?.c !== first.c) sess.setStartTyre(c, first.setId);
        c.plan = { stints: o.plan.stints.map((x) => ({ ...x })), total: o.plan.total };
        // con reunión: el plan B en la parrilla es el B ya elegido; otro plan que nadie habló baja el compromiso
        const ru = reuOf(c);
        if (ru) {
          const s0 = seqOf(o.plan);
          const esA = s0 === seqOf({ stints: ru.planA }), esB = !!ru.planB && s0 === seqOf(ru.planB);
          if (c.planB && (c.planB.estado === "armado" || c.planB.estado === "activo")) c.planB.estado = esB ? "activo" : "armado";
          const k0 = comp0.get(c.id);
          if (k0 !== undefined) c.compromiso = esA || esB ? k0 : Math.max(-1, k0 - 0.25);
        }
        rerender();
      }));
      el.querySelectorAll<HTMLButtonElement>("[data-start] [data-set], [data-wet]").forEach((b) => (b.onclick = () => {
        sess.setStartTyre(c, (b.dataset.set ?? b.dataset.wet)!);
        rerender();
      }));
      el.querySelectorAll<HTMLButtonElement>("[data-fuel] button").forEach((b) => (b.onclick = () => {
        sess.setFuel(c, Number(b.dataset.v));
        rerender();
      }));
      el.querySelector<HTMLButtonElement>("#predata")!.onclick = () => dataSheet(reopen);
      el.querySelector<HTMLButtonElement>("#preradar")!.onclick = () => weatherSheet(reopen);
      drawMini();
      if (!miniCache) { const src = el.querySelector<HTMLCanvasElement>("#preradar canvas"); if (src) { miniCache = document.createElement("canvas"); miniCache.width = src.width; miniCache.height = src.height; miniCache.getContext("2d")!.drawImage(src, 0, 0); } }
    };
    wire();
    el.querySelector<HTMLButtonElement>("#lights")!.onclick = () => { unlockAudio(); close(); lightsOut(start); };
    const ex = el.querySelector<HTMLButtonElement>("#preexit");
    if (ex) ex.onclick = () => { close(); exitSession(); };
  }

  // ---------------------------------------------------------- sonido
  // Desde dónde se oye: en 3D, la cámara (map3d.audioView); en 2D, el coche seguido (o tu primer piloto) y los que
  // tenga cerca en la pista. Los avisos de la sesión (adelantamientos, paradas, choques, semáforos) suenan aparte.
  const QUIET_FRAME = { running: false, speed: 1, simDt: 0, cars: [], crowd: 0, rain: 0, wind: 0, stops: [] };
  const hush = () => { audio.frame(QUIET_FRAME, performance.now()); audio.stopVoice(); };
  let lobSeen = lob.list.length, expSeen = exp.list.length, anthemDone = false;
  // el público: el piloto de casa es el que tiene la bandera del circuito
  const isLocal = (c: Car) => !!def.bandera && driverFlag(c.d.nombre) === def.bandera;
  const flagCode = (emoji: string) => [...emoji].map((ch) => ch.codePointAt(0)! - 0x1f1e6).filter((x) => x >= 0 && x < 26).map((x) => String.fromCharCode(97 + x)).join("");
  let lastLights = 0, wasChequered = sess.chequered;
  const fxSeen = new Map<number, unknown>(sess.cars.map((c) => [c.id, c.fx]));
  let heardNow: CarHeard[] = [];
  function soundEvent(e: RaceEvent) {
    if (!audio.ready()) return;
    // radio de tus pilotos y del ingeniero: clic y ruido; los importantes, en voz alta si está activado
    if (e.kind === "radio" && e.carId !== undefined && (sess.carById(e.carId).player || e.mitica)) {
      // las frases de los pilotos, con la voz de cada uno y sin su nombre delante
      const c = sess.carById(e.carId);
      const tone = e.voz ? voiceOf(c.d.nombre, /Ingeniero de/.test(e.text)) : undefined;
      audio.radio(e.voz ? plain(e.text).replace(/^[^:"]{1,40}:\s*/, "").replace(/"/g, "") : plain(e.text), !!(e.important || e.pause), tone);
    }
    if (e.kind === "info" && /adelanta a/.test(e.text)) {
      // el piloto de casa, con el público en pie (10.4)
      const c = e.carId !== undefined ? sess.carById(e.carId) : undefined;
      if (c && isLocal(c)) audio.cheer(1, 4);
      else audio.cheer(/P[1-3]\b/.test(e.text) ? 0.75 : 0.5);
    }
    else if (e.kind === "pit" && /entra a boxes/.test(e.text) && !view3d && e.carId !== undefined && sess.carById(e.carId).player) audio.pitIn();
  }
  function soundFrame(now: number, simDt: number) {
    if (!audio.ready()) return;
    const running = !paused && !skipping && !ended && document.visibilityState === "visible";
    if (audio.needsFrame(now, running)) {
      const w = sess.weather, wind = windNow(w).speed;
      let cars: CarHeard[] = [], stops: PitStopHeard[] = [], crowd = 0.25, rain = Math.min(1, sess.rainOnTrack() / 4), onboardFx: OnboardAudioFx | undefined;
      if (view3d && m3 && !wide) {
        const av = m3.audioView(now) as { cars: CarHeard[]; stops: PitStopHeard[]; crowd: number; rain: number; onboardFx?: OnboardAudioFx; thunders: { dist: number }[] };
        cars = av.cars; stops = av.stops; onboardFx = av.onboardFx;
        for (const th of av.thunders) audio.thunder(th.dist); crowd = 0.1 + 0.9 * av.crowd; rain = Math.max(rain * 0.5, av.rain);
      } else {
        // el coche seguido o tu primer piloto en pista; si no hay ninguno fuera, el primero que esté rodando
        const live = (c: Car | null | undefined) => !!c && (c.loc === "track" || c.loc === "pit" || c.loc === "lane_out" || c.loc === "lane_in");
        const me = [selCar(), ...mine()].find(live) ?? sess.order().find((c) => c.loc === "track");
        const L = track.length, sp = paused ? 0 : ff ? FF_SPEED : speed;
        if (me) {
          for (const c of sess.cars) {
            if (c.loc === "garage" || c.loc === "out" || c.loc === "fin") continue;
            let ds = ((c.s - me.s) % L + L) % L; if (ds > L / 2) ds -= L; // >0: va delante
            if (Math.abs(ds) > 250) continue;
            const dist = c === me ? 6 : Math.abs(ds) + 4;
            // se acerca si el de detrás va más rápido que el de delante
            const closing = c === me ? 0 : (ds > 0 ? me.v - c.v : c.v - me.v) * sp;
            cars.push({ id: c.id, dist, closing, pan: c === me ? 0 : Math.sign(ds) * Math.min(0.5, Math.abs(ds) / 80), v: c.v });
          }
        }
      }
      heardNow = cars;
      audio.frame({ running, speed: ff ? FF_SPEED : speed, simDt, cars, crowd, rain, wind, stops, onboardFx }, now);
    }
    // Lobato en voz alta (si está activado): su último comentario
    if (lob.list.length > lobSeen) { lobSeen = lob.list.length; if (prefs.lobato !== false) audio.lobato(plain(lob.list[lob.list.length - 1].text)); }
    if (exp.list.length > expSeen) { expSeen = exp.list.length; if (prefs.experta !== false) audio.experta(plain(exp.list[exp.list.length - 1].text)); }
    if (!running) return;
    // semáforos: un pitido por cada luz que se enciende; al apagarse, silencio y rugido
    const lights = sess.startLights();
    if (lights > lastLights) audio.light();
    else if (lastLights > 0 && lights === 0 && sess.t > 0) audio.lightsOut();
    lastLights = lights;
    if (sess.chequered && !wasChequered) {
      const w = race ? sess.order()[0] : undefined;
      audio.cheer(1, w && isLocal(w) ? 10 : 5); // si gana el de casa, el circuito se viene abajo
    }
    // al acabar la carrera, el himno (inventado) del país del ganador
    if (race && sess.finished && !anthemDone) {
      anthemDone = true;
      const code = flagCode(driverFlag(sess.order()[0]?.d.nombre ?? ""));
      if (code) setTimeout(() => audio.anthem(code), 1200);
    }
    wasChequered = sess.chequered;
    // choques: golpe seco y crujido, según lo lejos que pille
    for (const c of sess.cars) {
      if (fxSeen.get(c.id) === c.fx) continue;
      fxSeen.set(c.id, c.fx);
      if (c.fx?.k !== "crash") continue;
      const h = heardNow.find((x) => x.id === c.id);
      audio.crash(h ? h.dist : 180, h ? h.pan : 0);
    }
  }
  /** Ajustes de sonido cambiados: se aplican al momento. */
  function soundPrefsChanged() { savePrefs(prefs); audio.setPrefs(prefs.sonido); }

  // ---------------------------------------------------------- bucle
  /** Suelta todo lo que la pantalla tiene enganchado (al terminar o al salir). */
  function cleanup() {
    ended = true;
    cancelIdleSave();
    clearTimeout(ctxLostTimer);
    document.removeEventListener("visibilitychange", onHide);
    document.removeEventListener("pointerdown", onDocDown);
    window.removeEventListener("pagehide", persist);
    document.removeEventListener("keydown", onKey);
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", sizeMap);
    mapObs.disconnect();
    if (m3 && race) setLastPhotos(m3.photos() as Photo[]);
    m3?.dispose(); m3 = null;
    audio.dispose();
    keepAwake(false);
  }
  function finish() {
    if (ended) return;
    cleanup();
    setTimeout(() => { closeAllSheets(); onFinish(sess); }, skipping ? 0 : 1200);
  }
  /** Salir a medias: la sesión queda guardada (si ya había empezado) y se retoma desde el fin de semana. */
  function exitSession() {
    if (ended || skipping || !onExit) return;
    paused = true;
    persist();
    if (started && !scn) setParked(true);
    cleanup();
    closeAllSheets();
    onExit();
  }
  async function skipToEnd() {
    if (skipping || ended) return;
    if (!(await confirmSheet(race ? "¿Simular hasta el final? El equipo llevará a tus pilotos con la estrategia elegida (paradas, neumáticos y lluvia)." : "¿Simular hasta el final de la sesión? El equipo se hace cargo del programa de tus dos pilotos (la tanda que estén haciendo sigue).", "Simular"))) return;
    skipping = true;
    paused = true;
    updSpeed();
    // antes, un piloto mandado a mano se quedaba en el garaje el resto de la sesión
    if (race) sess.autoPlayers = true; else for (const c of mine()) teamTakesOver(sess, c);
    runToEnd(sess, wk, (p) => {
      showToast(`Simulando… ${Math.round(Math.min(1, p) * 100)} %<div class="progress"><i style="width:${Math.min(100, p * 100)}%"></i></div>`, 60000, "Muro", false, "left");
      renderTower(); renderTop();
    }, () => { hideToast(); renderTower(); renderTop(); finish(); });
  }

  // Un piloto que llevas tú vuelve al garaje y no tiene nada programado: se avisa (y, si está
  // activado en Ajustes, se para la sesión) en vez de dejar correr el reloj sin decir nada.
  const lastLoc = new Map<number, Car["loc"]>();
  function idleCheck() {
    for (const c of mine()) {
      const prev = lastLoc.get(c.id);
      lastLoc.set(c.id, c.loc);
      if (!prev || prev === "garage" || c.loc !== "garage") continue;
      if (c.auto || c.queue.length || c.eliminated || sess.flag === "red" || sess.remaining() < 150) continue;
      let text: string;
      if (quali) {
        const part = sess.parts[sess.part];
        const alive = sess.timingOrder().filter((x) => !x.eliminated);
        const pos = alive.indexOf(c) + 1;
        const cut = part?.advance ?? null;
        text = `${c.d.abrev} está en el garaje: P${pos}${cut ? (pos > cut ? `, fuera del corte` : pos > cut - 3 ? `, al borde del corte` : `, dentro`) : ""}. Quedan ${fmtClock(sess.remaining())} de ${part?.name ?? "sesión"}.`;
      } else text = `${c.d.abrev} está en el garaje sin nada programado. Quedan ${fmtClock(sess.remaining())}: «Salir a pista» o «Equipo».`;
      if (prefs.pausas.garaje) {
        paused = true;
        leftover = 0;
        pend.right = { html: text, tab: "Garaje", cls: "", until: Infinity };
        updSpeed();
      } else showToast(text, 6000, "Garaje");
      renderMessages();
      renderDrivers();
    }
  }

  sizeMap();
  window.addEventListener("resize", sizeMap);
  renderTower(); renderTop(); renderDrivers(); renderDrvChips(); renderBigHud(); updateSideBadges();
  const mapObs = new ResizeObserver(() => { sizeMap(); m3?.resize(); });
  mapObs.observe(document.querySelector(".mapbox")!);
  updSpeed();
  // «atrás» (móvil o navegador) abre el menú de la sesión en vez de sacarte de la app
  setBack(() => menuSheet());
  if (prefs.mapa3d) void set3d(true, false);
  let last = performance.now(), last3d = last, simAdv = 0, lastHapLights = sess.startLights();
  const loop = (now: number) => {
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (paused) ff = false;
    if (!paused && !sess.finished && !skipping) {
      leftover += real * (ff ? FF_SPEED : speed);
      let n = 0;
      simAdv = 0;
      // como mucho ~10 ms de simulación por fotograma: si el móvil no da para tanto, la sesión
      // va algo más lenta en vez de dar tirones (y no se acumula retraso)
      const budget = performance.now() + (ff ? 28 : 10);
      while (leftover >= sess.dt && n < 6000) {
        if (view3d && m3) m3.beforeStep();
        sess.step();
        leftover -= sess.dt;
        simAdv += sess.dt;
        n++;
        if (ff) { const why = ffLocChange(); if (why) stopFF(why); }
        if (paused) { leftover = 0; break; }
        if ((n & 15) === 0 && performance.now() > budget) { leftover = Math.min(leftover, sess.dt * 4); break; }
      }
    }
    try {
      if (!race && !skipping) idleCheck();
      // en pausa no cambia casi nada: se redibuja 4 veces por segundo en vez de 60 (batería)
      const busy = !paused;
      const in3d = view3d && !!m3 && !wide;
      // en pausa, el 3D se redibuja 4 veces por segundo como el 2D, salvo mientras la cámara cambia de sitio
      const due = busy || now - lastDraw > 250;
      const gap3d = prefs.ahorro3d ? 32 : 0;
      if (in3d && !skipping && (due || m3!.moving()) && (!gap3d || now - last3d >= gap3d)) {
        m3!.draw(Math.min(0.1, (now - last3d) / 1000), now);
        if (!listo3d) listo3d = performance.now() - abre3d;
        if (espera3d) { espera3d = false; gesto3d = performance.now() - abre3d; }
        if (prefs.rendimiento3d && busy) { const st = m3!.stats(); registro3d.fotograma(now, m3!.escena(), st.tris, st.calls); } else registro3d.corta();
        last3d = now;
      }
      if (!skipping && due) { lastDraw = now; if (!in3d) drawMap(); updateObMini(in3d); renderDial(in3d); }
      if (!race && !skipping && due && now - lastFly > 100) { lastFly = now; renderFly(); }
      if (now - lastUi > (busy ? 250 : 500) && !skipping) {
        lastUi = now;
        const rows = sess.intervals();
        const ord = rows.map((r) => r.car);
        updateGhosts(rows); updateRainAlert(); fastestLapCheck();
        if (started && !paused && prefs.lobato !== false) lob.tick();
        if (started && !paused && prefs.experta !== false) exp.tick();
        if (started && !paused) for (const l of voces.tick()) sess.log({ kind: "radio", carId: l.carId, text: l.text, important: l.important, voz: true, mitica: l.mitica });
        if (now >= towerAnimUntil) renderTower(rows);
        drawStrip("gapline", rows);
        if (race) renderFly();
        renderTop(ord); renderMessages(); renderSel(); renderDrvChips(); renderBigHud(ord); updateSideBadges();
        renderReplayBtn();
        renderPerf();
        tvTick(now);
        if (!sheetOpen) renderDrivers(ord);
        else if (sheetTick && now - lastSheet > 1000) { lastSheet = now; sheetTick(); }
        offerRed();
      }
      if (!paused && !skipping && !ended && document.visibilityState === "visible") {
        const hl = sess.startLights();
        if (hl > lastHapLights) buzz(HAPTIC.light);
        else if (lastHapLights > 0 && hl === 0 && sess.t > 0) buzz(HAPTIC.start);
        lastHapLights = hl;
      }
      soundFrame(now, simAdv);
      simAdv = 0;
    } catch (err) {
      console.error(err); // un fallo de dibujo no puede parar la sesión
    }
    if (!paused && now - lastSave > 30000) schedulePersist();
    if (sess.finished) return finish();
    raf = requestAnimationFrame(loop);
  };
  const begin = () => {
    if (snap) {
      const at = new Date(snap.savedAt);
      showToast(`Sesión recuperada tal como estaba a las ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}. Pulsa ▶ para seguir.`, 0, "Muro", true, "left");
      raf = requestAnimationFrame(loop);
      return;
    }
    // textos cortos: tienen que caber enteros en la caja de avisos de un móvil estrecho
    if (scn) showToast(scn.intro, 0, "Escenario", true, "left");
    else if (race) showToast("Pulsa ▶ para dar la salida.", 0, "Muro", true, "left");
    else showToast(quali ? "Pulsa ▶ para empezar. «Yo» para mandar tú a tu piloto; con «Equipo» decide el equipo." : "Pulsa ▶ para empezar. «Salir a pista» programa una tanda; con «Equipo» decide el equipo.", 0, "Muro", true, "left");
    raf = requestAnimationFrame(loop);
  };
  // tras el semáforo la carrera arranca sola, a la velocidad de siempre
  if (race && !snap && !scn) preRace(() => { begin(); setSpeed(speed); }); else begin();
}
