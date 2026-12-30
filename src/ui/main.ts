import { cargarPaddock3d, precargarPiezas } from "./precarga3d";
import { cancelarPrecargaSesion } from "./map3d/precargaSesion";
import "./style.css";
import "./salas/salas.css";
import "../paddock/paddock.css";
import { actualizarCronica, hechosDelFinde } from "../sim/cronica";
import { contextoCronica } from "./cronica";
import { prepararTrasCarrera, tocaTrasCarrera } from "../sim/despuesCarrera";
import "./tema-limpio.css";

// tema visual (las fichas de color están en style.css y tema-limpio.css); se elige en Ajustes
aplicaTema(loadPrefs().tema);
usaReconstruidos(loadPrefs().reconstruidos !== false);
recuerdaGente();

// Si hay un despliegue nuevo y un chunk dinámico antiguo ya no existe en el servidor, recargar una vez por versión: con
// varias publicaciones en la misma sesión hace falta más de una
window.addEventListener("vite:preloadError", (ev) => {
  try {
    if (sessionStorage.getItem("pdk_chunk_reload") === __BUILD__) return;
    sessionStorage.setItem("pdk_chunk_reload", __BUILD__);
    ev.preventDefault();
    location.reload();
  } catch { /* sin sessionStorage */ }
});
import { TEAMS, CIRCUITS, ROUNDS, DRIVERS, getTrack, useSeason, CALENDARS, circuitOf, calendarOf, gridOf, iniciarDesarrollo } from "./data";
import { yearOf, ajustaCalendario2027, necesitaReunion } from "./temporadaMeta";
import { loadSeason, saveSeason, saveRoundPhotos, loadSession, clearSession, isParked, setActiveSlot, deleteSlot, initStore, roomyStorage, askPersist, partidasGuardadas, anotaPalmares, loadPrefs, getActiveSlot, aplicaTema } from "./store";
import type { SessionSnapshot } from "../sim/snapshot";
import { startScreen, seasonScreen, weekendScreen, resultsScreen, teamPickerScreen, Nav } from "./hubs";
import { settlePkg } from "./tunel";
import { claimTab } from "./pestanas";
import type { GpPick } from "./grandPrix";
import type { CopaPick } from "./copa";
import { cerrarRonda } from "../sim/copaEspecial";
import { SeasonState, driverStandings, teamStandings, pointsFor, RACE_POINTS, SPRINT_POINTS } from "../sim/season";
import { newPreseasonWeekend, sessionsOf } from "../sim/weekendInfo";
import type { Weekend } from "../sim/weekend";
import { SESSION_NAMES, isRaceKind, type SessionKind } from "../sim/sessionMeta";
import type { Session } from "../sim/session";
import { takeLastPhotos } from "./photos";
import { moraleAfterRace, rivalsAfterRace, expectedPos, carRank } from "../sim/morale";
import { evaluarPromesasTrasCarrera } from "../sim/encuentros";
import { aplicarPatrocinio } from "../sim/patrocinio";
import { cajaCarreraHtml } from "./devPanel";
import { hitosAfterRace } from "../sim/hitos";
import { hitosHtml, seatAt, gpOf } from "./ritual";
import { esc, setBack } from "./common";
import { initPwa } from "./pwa";
import { jefeDeEquipo } from "../paddock/jefes";
import { usaReconstruidos } from "./map3d/reconstruidos";
import { recuerdaGente } from "../paddock/gente";

// las partidas se cargan de IndexedDB antes de pintar nada (ver initStore, al final)
let season: SeasonState | null = null;

/** La sesión guardada a medias, si es la que toca ahora en el fin de semana en curso. */
function pendingSnap(): SessionSnapshot | null {
  const cur = season?.weekend;
  if (!cur) return null;
  const p = loadSession();
  return p && p.weekend.round === cur.round && p.weekend.circuitId === cur.circuitId && p.weekend.next === cur.next ? p : null;
}

/** Cierra una sesión terminada (jugada o simulada): guarda resultados y enseña la pantalla de resultados. */
async function finishSession(wk: Weekend, kind: SessionKind, sess: Session, simulada = false) {
  const s = season!;
  const st = wk.st;
  clearSession();
  wk.finish(sess);
  if (st.rookieCompleted && st.rookieCompleted.session === kind) {
    const rd: [number, number] = s.rookieDone ? [s.rookieDone[0], s.rookieDone[1]] : [0, 0];
    rd[st.rookieCompleted.seat]++;
    s.rookieDone = rd;
  }
  // tras el último libre: lo medido del paquete aerodinámico nuevo y, si no lo has decidido, si se monta
  if (!s.gp) settlePkg(s, wk);
  const raceKind = isRaceKind(kind);
  const fullRace = kind === "RACE" && !s.gp;
  const needRuns = (kind === "TEST" || kind.startsWith("FP")) && sess.longRuns.length > 0;
  const [podiumMod, summaryMod, prensaMod, nextMod, vestMod, garMod] = await Promise.all([
    import("./podium"),
    raceKind ? import("./summary") : Promise.resolve(null),
    raceKind && kind === "RACE" ? import("./prensa") : Promise.resolve(null),
    fullRace ? import("./nextSeason") : Promise.resolve(null),
    fullRace ? import("./vestuario") : Promise.resolve(null),
    needRuns ? import("./salas/garaje") : Promise.resolve(null),
  ]);
  const preVenue = yearOf(s) >= 2027 ? "Baréin" : "Barcelona";
  const gp = kind === "TEST" ? `Test de Pretemporada ${yearOf(s)} · ${preVenue}` : CIRCUITS[st.circuitId].gp;
  const sum = summaryMod ? summaryMod.buildSummary(sess) : null;
  const rows0 = sess.results();
  const promPre = fullRace
    ? evaluarPromesasTrasCarrera(s, rows0, sess.cars.filter((c) => c.player).map((c) => ({ id: c.id, nombre: c.d.nombre })), sess.orders)
    : { cumplidas: [], incumplidas: [], moralDelta: {} };
  // lo que dio que hablar en el paddock ese fin de semana (incluidas promesas rotas) sale en la portada del lunes
  if (sum && fullRace && s.paddock?.titulares.length) {
    sum.paddock = s.paddock.titulares.slice(-2);
    s.paddock.titulares = [];
  }
  if (sum) st.summaries = { ...st.summaries, [kind]: sum };
  let extra = "", hitos = "";
  if (kind === "TEST") {
    const myLaps = rows0.filter((r) => DRIVERS[r.id]?.team.id === s.playerTeam).reduce((a, r) => a + r.laps, 0);
    const fiabBonus = Math.min(0.05, Math.round((myLaps / 160) * 0.05 * 1000) / 1000);
    s.preseason = { done: true, results: rows0, longRuns: sess.longRuns, myLaps, fiabBonus };
    s.weekend = null;
    useSeason(s);
    const testH = yearOf(s) >= 2027 ? 9 : 8;
    extra = `<div class="panel"><div class="hd"><span class="t">Balance del test (${testH} h · ${preVenue})</span></div><div class="bd small">
      Tus pilotos han completado <b>${myLaps} vueltas</b> en la jornada de ${yearOf(s) >= 2027 ? "febrero en Baréin" : "marzo en Montmeló"}.${fiabBonus > 0 ? ` El rodaje ha permitido pulir detalles de fiabilidad: <b class="green">−${(fiabBonus * 100).toFixed(1).replace(".", ",")} % averías</b> para toda la temporada ${yearOf(s)}.` : ""}
    </div></div>` + (garMod ? garMod.longRunsPanel(sess.longRuns.map((r) => ({ kind, r })), s.playerTeam) : "");
  } else if (kind === "RACE" && s.gp) {
    // gran premio suelto y campeonato a medida: sin cambios de pilotos ni nada de la gestión
    s.rounds.push({ round: st.round, circuitId: st.circuitId, q: st.results.Q, sprint: st.results.SPRINT, race: st.results.RACE, raceTable: st.scoring?.RACE, sprintTable: st.scoring?.SPRINT, summary: st.summaries?.RACE, sprintSummary: st.summaries?.SPRINT });
    s.round++;
    s.weekend = null;
    if (s.copa) {
      const cm = await import("./copa");
      cm.anotaRonda(s, st, sess);
      s.gridPens = sess.gridPenaltiesNext().map((g) => ({ nombre: sess.carById(g.carId).d.nombre, places: g.places, why: g.why }));
      extra = cm.trasCarreraHtml(s, gp, podiumMod.standingsHtml);
    }
  } else if (kind === "RACE") {
    if (st.pu) s.pu = st.pu;
    s.rounds.push({ round: st.round, circuitId: st.circuitId, q: st.results.Q, sprint: st.results.SPRINT, race: st.results.RACE, raceTable: st.scoring?.RACE, sprintTable: st.scoring?.SPRINT, summary: st.summaries?.RACE, sprintSummary: st.summaries?.SPRINT });
    // lo que hace falta para la zona mixta y el debrief, que vienen tras los resultados (PLAN-PADDOCK-GP.md, fase 5)
    s.trasCarrera = prepararTrasCarrera(sess, st, s.round, simulada);
    s.round++;
    s.weekend = null;
    // cambios de piloto para la próxima carrera: lesiones tras un accidente y destituciones
    const mid = nextMod!.applyMidSeason(s);
    if (mid.length) extra += `<div class="panel"><div class="hd"><span class="t">Cambios de pilotos</span></div><div class="bd small">${mid.map((t) => `<div>${esc(t)}</div>`).join("")}</div></div>`;
    // el mundial tras la carrera: los cinco primeros, y tus pilotos y tu equipo estén donde estén
    const all = driverStandings(s, DRIVERS.length);
    const before = driverStandings({ ...s, rounds: s.rounds.slice(0, -1) }, DRIVERS.length);
    const ts = teamStandings(s, TEAMS);
    const tp = ts.findIndex((x) => x.team.id === s.playerTeam);
    // (los cambios de pilotos van después del mundial; antes se perdían al pintar el mundial)
    extra = podiumMod.standingsHtml(gp, before, all, s.playerTeam, `<div class="small dim" style="margin-top:6px">Constructores: ${esc(ts[tp].team.nombre)}, ${tp + 1}.º con ${ts[tp].points} pts.</div>`) + extra;
    // sanciones sin cumplir: pasan a la parrilla de la carrera siguiente (también las de los rivales)
    s.gridPens = sess.gridPenaltiesNext().map((g) => ({ nombre: sess.carById(g.carId).d.nombre, places: g.places, why: g.why }));
    if (s.gridPens.length) extra += `<div class="panel"><div class="hd"><span class="t">⚖️ Sanciones para la próxima carrera</span></div><div class="bd small">${s.gridPens.map((g) => `<div>${esc(g.nombre)}: <b>${g.places} puestos</b> en la parrilla (${esc(g.why)}).</div>`).join("")}</div></div>`;
    // hitos de tu equipo (primeras victorias, rachas, récords...): como rótulo, arriba del todo
    const hs = hitosAfterRace(s, seatAt(s), gpOf);
    if (hs.length) s.hitos = [...(s.hitos ?? []), ...hs].slice(-200);
    hitos = hitosHtml(hs);
    // el vestuario: la moral de tus pilotos y las rivalidades, de carrera en carrera
    const myCars = sess.cars.filter((c) => c.player).map((c) => ({ id: c.id, nombre: c.d.nombre }));
    // lo que se espera según lo bueno que era tu coche frente a la parrilla al empezar el año
    const changes = moraleAfterRace(s, rows0, myCars, sess.orders, expectedPos(carRank(gridOf(s, 0).teams, s.playerTeam)));
    const promRes = promPre;
    const born = rivalsAfterRace(s, Object.entries(sess.duels).map(([k, v]) => { const [a, b] = k.split("-").map(Number); return { a: sess.carById(a).d.nombre, b: sess.carById(b).d.nombre, ...v }; }));
    if (promRes.cumplidas.length || promRes.incumplidas.length) {
      const lineas = [
        ...promRes.cumplidas.map((t) => `<div>✅ ${esc(t)}</div>`),
        ...promRes.incumplidas.map((t) => `<div>💥 ${esc(t)}</div>`),
      ].join("");
      extra = `<div class="panel"><div class="hd"><span class="t">Palabra en el paddock</span></div><div class="bd small">${lineas}</div></div>` + extra;
    }
    // los patrocinadores pagan (o recortan) según la imagen del equipo
    aplicarPatrocinio(s, calendarOf(s).length);
    extra = vestMod!.vestuarioHtml(changes, born, s) + extra;
    // la crónica: lo destacado del gran premio y los hilos de la temporada al día (PLAN-PADDOCK-GP.md, fase 2)
    actualizarCronica(s, hechosDelFinde(st.hechos), contextoCronica(s, nextMod!.contratosDe(s)));
    // la parrilla de la siguiente ronda (con lo que ha desarrollado cada equipo) y las cuentas de la carrera
    useSeason(s);
    extra = cajaCarreraHtml(s) + extra;
  }
  if (kind.startsWith("FP") && garMod) extra = garMod.longRunsPanel(sess.longRuns.map((r) => ({ kind, r })), s.playerTeam) + extra;
  if (sess.shortened) {
    const t = sess.pointsTable();
    extra = `<div class="panel"><div class="hd"><span class="t">Carrera acortada</span></div><div class="bd small">Suspendida y no reanudada: cuenta la clasificación al final de la vuelta ${sess.shortened.laps} de ${sess.laps} (${Math.round((100 * sess.shortened.laps) / sess.laps)} %). ${!t ? "Puntos completos." : t.length ? `Puntos reducidos: ${t.join("-")}.` : "Sin puntos según la distancia y las vueltas en verde."}</div></div>` + extra;
  }
  // fotos de la carrera (si se vio en 3D): se guardan con su resumen (si hay sitio) para verlas desde el calendario
  const pics = sum ? takeLastPhotos().slice(0, 10) : [];
  if (pics.length) {
    extra = summaryMod!.photosHtml(pics) + extra;
    if (roomyStorage() && sum) {
      saveRoundPhotos(st.round, pics, kind);
      sum.photoCount = pics.length;
    }
  }
  if (sum) extra = summaryMod!.raceSummaryHtml(sum) + extra;
  // la portada del periódico del lunes
  if (sum && prensaMod) extra = prensaMod.portadaHtml(prensaMod.headlines(sum, sess.results(), gp, s.playerTeam, st.scoring?.RACE), "Edición del lunes") + extra;
  saveSeason(s);
  const rows = sess.results();
  // carrera o sprint: podio con confeti y la tarjeta para compartir
  let top = "";
  if (kind === "RACE" || kind === "SPRINT") {
    top = podiumMod.podiumHtml(rows, kind === "SPRINT" ? `Podio · Sprint de ${gp.replace("Gran Premio de ", "")}` : `Podio · ${gp}`, s.playerTeam)
      + hitos // los hitos de tu equipo, como rótulo justo bajo el podio
      + `<div style="padding:0 10px"><button class="big-cta" id="sharebtn">Compartir resultado</button></div>`;
  }
  resultsScreen(kind, rows, s, gp, extra, () => (kind === "RACE" || kind === "TEST" ? nav.season() : nav.weekend()), top);
  if (sum) requestAnimationFrame(() => summaryMod!.drawRaceSummary(sum));
  if (kind === "RACE" || kind === "SPRINT") podiumMod.montaPodio3d(rows, kind === "SPRINT" ? `Sprint · ${gp.replace("Gran Premio", "GP")}` : gp.replace("Gran Premio", "GP"), s.playerTeam, st.circuitId, s.seed + st.round);
  podiumMod.animateCounts();
  const sb = document.getElementById("sharebtn");
  if (sb && (kind === "RACE" || kind === "SPRINT")) sb.onclick = () => {
    const table = kind === "RACE" ? s.rounds[s.rounds.length - 1]?.raceTable ?? RACE_POINTS : st.scoring?.SPRINT ?? SPRINT_POINTS;
    const ds = driverStandings(s, DRIVERS.length);
    const myTeam = TEAMS.find((t) => t.id === s.playerTeam)!;
    void podiumMod.shareSheet({
      kind, year: s.year ?? 2026, circuitId: st.circuitId, rows, points: pointsFor(rows, table), sum, playerTeam: s.playerTeam, teamName: myTeam.nombre, teamColor: myTeam.color,
      standing: ds.map((x, i) => ({ id: x.id, pos: i + 1, points: x.points })).filter((x) => x.id < 1000 && DRIVERS[x.id].team.id === s.playerTeam),
    });
  };
  window.scrollTo(0, 0);
}

/** Deja activa una partida y carga su temporada (y su parrilla). */
function activate(slot: number) {
  setActiveSlot(slot);
  season = loadSeason();
  if (ajustaCalendario2027(season, !!loadSession())) saveSeason(season!);
  useSeason(season);
}

/** Entra en la partida activa: la sesión a medias si la hay, si no la temporada (o el inicio). */
function enter() {
  // si se cerró la app a mitad de una sesión, se retoma donde estaba
  // (salvo que el jugador saliera de ella a propósito: entonces espera en el fin de semana)
  const pending = pendingSnap();
  if (pending && !isParked()) nav.session(pending.kind, pending);
  else if (pending) (pending.kind === "TEST" ? nav.season() : nav.weekend());
  else {
    if (loadSession()) clearSession();
    if (season) nav.season(); else nav.home();
  }
}

/** Gran premio o campeonato a medida nuevo en su partida: lo que hubiera en ella se borra. */
function empezarSuelto(slot: number, s: SeasonState) {
  if (!partidasGuardadas().length) askPersist();
  deleteSlot(slot);
  setActiveSlot(slot);
  season = s;
  useSeason(s);
  saveSeason(s);
  nav.season();
}
const startGp = (slot: number) => (p: GpPick) => void import("./grandPrix").then((m) => empezarSuelto(slot, m.gpSeason(p)));
const startCopa = (slot: number) => (p: CopaPick) => void import("./copa").then((m) => empezarSuelto(slot, m.copaSeason(p)));

/** Lo que pasa entre carreras en un campeonato a medida (eliminados, robos, cambios de equipo), una vez y al salir de los resultados. */
function cierraCopa(m: typeof import("./copa"), s: SeasonState) {
  if (!s.copaEstado?.porCerrar) return;
  cerrarRonda(s, calendarOf(s).length);
  useSeason(s);
  if (s.round >= calendarOf(s).length) anotaPalmares(m.fichaPalmares(s));
  saveSeason(s);
}
/** Con tus dos pilotos eliminados: se corren solas las carreras que quedan. */
function simulaResto(s: SeasonState) {
  setBack(() => {});
  const ov = document.createElement("div");
  ov.className = "simov";
  ov.innerHTML = `<div class="simbox"><span class="tab">Simulando</span><div class="bar"><b class="up">Lo que queda de campeonato</b><div id="restop" class="small"></div><div class="progress"><i id="restob" style="width:0"></i></div></div></div>`;
  document.body.appendChild(ov);
  void Promise.all([import("../sim/weekend"), import("./simulate"), import("./copa"), import("./salas/comun"), import("./summary")]).then(async ([wm, sm, cm, cs, sum]) => {
    const total = calendarOf(s).length;
    while (s.round < total && season === s) {
      cs.crearFinDeSemana(s);
      const st = s.weekend!, wk = new wm.Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
      ov.querySelector("#restop")!.textContent = `${CIRCUITS[st.circuitId].gp} · carrera ${s.round + 1} de ${total}`;
      for (let k = wk.nextKind(); k; k = wk.nextKind()) {
        const sess = wk.build(k);
        if (isRaceKind(k)) sess.autoPlayers = true;
        await new Promise<void>((listo) => sm.runToEnd(sess, wk, (p) => { const b = ov.querySelector<HTMLElement>("#restob"); if (b) b.style.width = `${Math.round(p * 100)}%`; }, listo));
        wk.finish(sess);
        if (isRaceKind(k)) st.summaries = { ...st.summaries, [k]: sum.buildSummary(sess) };
        if (k !== "RACE") continue;
        s.rounds.push({ round: st.round, circuitId: st.circuitId, q: st.results.Q, sprint: st.results.SPRINT, race: st.results.RACE, raceTable: st.scoring?.RACE, sprintTable: st.scoring?.SPRINT, summary: st.summaries?.RACE, sprintSummary: st.summaries?.SPRINT });
        s.round++;
        s.weekend = null;
        cm.anotaRonda(s, st, sess);
        s.gridPens = sess.gridPenaltiesNext().map((g) => ({ nombre: sess.carById(g.carId).d.nombre, places: g.places, why: g.why }));
        cierraCopa(cm, s);
      }
    }
  }).catch((e) => console.error(e)).finally(() => { ov.remove(); clearSession(); nav.season(); });
}

/** Temporada nueva en una partida: lo que hubiera en ella se borra. */
function newSeason(slot: number, s: SeasonState) {
  iniciarDesarrollo(s); // el dinero sale de la pista (economia.ts) y paga una mejora por periodo de túnel
  // la primera partida: se pide al navegador que no borre los datos por su cuenta
  if (!partidasGuardadas().length) askPersist();
  deleteSlot(slot);
  setActiveSlot(slot);
  season = s;
  saveSeason(s);
  useSeason(s);
  nav.season();
}

const nav: Nav = {
  home() { cancelarPrecargaSesion(); startScreen(nav); window.scrollTo(0, 0); },
  open(slot: number) { activate(slot); enter(); },
  pickTeam(slot: number) { teamPickerScreen(nav, slot); },
  startReal(slot: number, team: string) {
    const seed = Math.floor(Math.random() * 1e6);
    const calPref = loadPrefs().calendario ?? "corta";
    void import("./nextSeason").then((m) => {
      m.initialWinter2027Screen(team, seed, calPref, (next) => newSeason(slot, next), () => nav.pickTeam(slot));
      window.scrollTo(0, 0);
    });
  },
  build(slot: number) {
    void import("./teamBuilder").then((m) => {
      m.builderScreen(() => nav.home(), (spec) => {
        const seed = Math.floor(Math.random() * 1e6);
        const calPref = loadPrefs().calendario ?? "corta";
        void import("./nextSeason").then((ns) => newSeason(slot, ns.buildInitial2027CustomSeason(spec, seed, calPref)));
      });
      window.scrollTo(0, 0);
    });
  },
  season() {
    cancelarPrecargaSesion();
    const s = season;
    if (s?.copa) {
      void import("./copa").then((m) => {
        if (season !== s) return;
        cierraCopa(m, s);
        const slot = getActiveSlot(), pick = m.copaPickOf(s);
        m.copaScreen(nav, s, () => startCopa(slot)(pick), () => m.copaSetupScreen(nav, startCopa(slot), pick), () => simulaResto(s));
      });
      return;
    }
    if (s?.gp) {
      void import("./grandPrix").then((m) => {
        if (season !== s) return;
        // gran premio suelto: el fin de semana, o el resultado si ya se corrió
        if (s.rounds.length) {
          const pick = m.gpPickOf(s), slot = getActiveSlot();
          m.gpDoneScreen(nav, s, () => startGp(slot)(pick), () => m.gpSetupScreen(nav, startGp(slot), pick));
          return;
        }
        if (!s.weekend) {
          s.weekend = m.gpWeekend(s, circuitOf(s, s.calendar![0]), TEAMS);
          saveSeason(s);
        }
        nav.weekend();
      });
      return;
    }
    // después de la carrera: la zona mixta y, si se corrió, el debrief (PLAN-PADDOCK-GP.md, fase 5)
    if (s && tocaTrasCarrera(s)) { void import("./despuesCarrera").then((m) => m.abrirTrasCarrera(s, () => nav.season())); return; }
    if (s) seasonScreen(nav, s); else nav.home();
    window.scrollTo(0, 0);
  },
  gp(slot: number) { void import("./grandPrix").then((m) => m.gpSetupScreen(nav, startGp(slot))); },
  copa(slot: number) { void import("./copa").then((m) => m.copaSetupScreen(nav, startCopa(slot))); },
  nextSeason(next: SeasonState) { newSeason(getActiveSlot(), next); },
  preseason(sim = false) {
    const s = season!;
    const pend = pendingSnap();
    if (!s.weekend || !s.weekend.preseason) {
      const y = yearOf(s);
      const testCirc = y >= 2027 ? CIRCUITS.bahrein : CIRCUITS.barcelona;
      s.weekend = newPreseasonWeekend(testCirc, TEAMS, s.seed * 1000 + 7, y);
      saveSeason(s);
    }
    if (sim) nav.simulate("TEST");
    else nav.session("TEST", pend && pend.kind === "TEST" ? pend : undefined);
  },
  weekend() {
    if (season?.weekend && !season.weekend.preseason) {
      weekendScreen(nav, season, pendingSnap());
    } else nav.season();
    window.scrollTo(0, 0);
  },
  session(kind: SessionKind, snap?: SessionSnapshot) {
    const s = season!;
    // antes de la carrera, la reunión de estrategia en el hospitality (PLAN-PADDOCK-GP.md, fase 1)
    if (!snap && kind === "RACE" && !loadPrefs().modoRapido && necesitaReunion(s)) { void import("./reunion").then((m) => m.abrirReunion(s, () => nav.session(kind), () => nav.weekend())); return; }
    // al retomar una sesión a medias, el fin de semana es el de la instantánea (neumáticos ya usados, etc.)
    if (snap) s.weekend = snap.weekend;
    const st = s.weekend!;
    // salir a medias: la sesión queda guardada y se retoma con «Reanudar»
    void Promise.all([import("../sim/weekend"), import("./sessionView")]).then(([wm, sv]) => {
      const wk = new wm.Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
      sv.sessionView(wk, kind, (sess) => { void finishSession(wk, kind, sess); }, snap, () => (kind === "TEST" ? nav.season() : nav.weekend()));
    });
  },
  scenarios() {
    // al volver, la parrilla vuelve a ser la de la partida activa
    void import("./scenarios").then((m) => m.scenariosScreen({ home: () => { useSeason(season); nav.home(); } }));
  },
  simulate(kind: SessionKind) {
    cancelarPrecargaSesion();
    const s = season!;
    // en simulación directa el estratega elige automáticamente sin forzar la reunión
    const st = s.weekend!;
    setBack(() => {});
    const ov = document.createElement("div");
    ov.className = "simov";
    ov.innerHTML = `<div class="simbox"><span class="tab">Simulando</span><div class="bar"><b class="up">${esc(SESSION_NAMES[kind])}</b> · <span id="simp">0 %</span><div class="progress"><i id="simb" style="width:0"></i></div></div></div>`;
    document.body.appendChild(ov);
    void Promise.all([import("../sim/weekend"), import("./simulate")]).then(([wm, sm]) => {
      const wk = new wm.Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
      const sess = wk.build(kind);
      if (isRaceKind(kind)) sess.autoPlayers = true; // en libres y clasificación todos salen ya en automático
      sm.runToEnd(sess, wk, (p) => {
        const pct = Math.round(Math.min(1, p) * 100);
        const a = ov.querySelector<HTMLElement>("#simp"), b = ov.querySelector<HTMLElement>("#simb");
        if (a) a.textContent = `${pct} %`;
        if (b) b.style.width = `${pct}%`;
      }, () => { ov.remove(); void finishSession(wk, kind, sess, true); });
    });
  },
};

declare const __BUILD__: string;
initPwa(__BUILD__);
void claimTab().then(initStore).then(() => {
  season = loadSeason();
  if (ajustaCalendario2027(season, !!loadSession())) saveSeason(season!);
  useSeason(season);
  if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  // Prueba del podio 3D: ?podio=prueba (&equipo=<id> del ganador, &circuito=<id>)
  if (params.get("podio") === "prueba") {
    const cid = CIRCUITS[params.get("circuito") ?? ""] ? params.get("circuito")! : "monza";
    const eqP = TEAMS.find((x) => x.id === params.get("equipo")) ?? TEAMS[1];
    const gana = DRIVERS.findIndex((d) => d.team.id === eqP.id);
    const ids = [gana, ...DRIVERS.map((_, i) => i).filter((i) => i !== gana && i % 4 === 1)].slice(0, 3);
    const gp = String(CIRCUITS[cid].gp);
    void import("./podium").then((m) => {
      const rows = ids.map((id) => ({ id, status: "fin", laps: 50 })) as unknown as Parameters<typeof m.podiumHtml>[0];
      document.getElementById("app")!.innerHTML = m.podiumHtml(rows, `Podio · ${gp}`, eqP.id);
      m.montaPodio3d(rows, gp.replace("Gran Premio", "GP"), eqP.id, cid);
    });
    return;
  }
  // Prueba de la presentación del coche 3D (bloque 8c): ?presentacion=prueba (&q=0|1|2, &equipo=<id>)
  if (params.get("presentacion") === "prueba") {
    const qp = params.get("q");
    const eqP = params.get("equipo");
    const t = TEAMS.find((x) => x.id === eqP) ?? TEAMS.find((x) => x.id === season?.playerTeam) ?? TEAMS[0];
    const pruebaVolver = () => { history.replaceState(null, "", location.pathname); enter(); };
    void import("../paddock/fueraTemporada").then((m) =>
      m.abrirPresentacion3D({
        anio: (season?.year ?? 2026) + 1,
        equipo: { id: t.id, nombre: t.nombre, color: t.color, color2: t.librea?.color2 },
        equipoId: t.id,
        equipoPropio: season?.equipo,
        pilotos: t.pilotos.map((d) => ({ nombre: d.nombre, abrev: d.abrev })),
        librea: t.librea ?? null,
        calidad: qp === "0" ? 0 : qp === "1" ? 1 : 2,
        semilla: 2028,
        onLibrea: () => {},
        onSeguir: pruebaVolver,
      }),
    );
    return;
  }
  // Prueba de la reunión de estrategia (PLAN-PADDOCK-GP.md, fase 1): ?reunion=prueba (&equipo=<id>, &circuito=<id>,
  // &semilla=<n>). Un gran premio suelto parado antes de la carrera; no se guarda nada.
  if (params.get("reunion") === "prueba") {
    const t = TEAMS.find((x) => x.id === params.get("equipo")) ?? TEAMS[1];
    const cid = CIRCUITS[params.get("circuito") ?? ""] ? params.get("circuito")! : "bahrein";
    void Promise.all([import("./grandPrix"), import("./reunion")]).then(([gp, rm]) => {
      const sp = gp.gpSeason({ team: t.id, circuit: cid, sprint: false, tiempo: "seco" });
      sp.seed = Number(params.get("semilla") ?? 7);
      sp.weekend = gp.gpWeekend(sp, CIRCUITS[cid], TEAMS);
      sp.weekend.next = sessionsOf(sp.weekend).indexOf("RACE");
      const otra = () => location.reload();
      rm.abrirReunion(sp, otra, otra, { prueba: true });
    });
    return;
  }
  // Prueba de la rueda de prensa del jueves (PLAN-PADDOCK-GP.md, fase 4): ?rueda=prueba (&equipo=<id>, &circuito=<id>,
  // &semilla=<n>, &modo=2d). Una temporada de ejemplo en la ronda 3, con crónica; no se guarda nada.
  if (params.get("rueda") === "prueba") {
    const t = TEAMS.find((x) => x.id === params.get("equipo")) ?? TEAMS[1];
    const cid = CIRCUITS[params.get("circuito") ?? ""] ? params.get("circuito")! : "monza";
    void Promise.all([import("./grandPrix"), import("../sim/anclas"), import("./ruedaPrensa")]).then(([gp, an, rm]) => {
      const sp = gp.gpSeason({ team: t.id, circuit: cid, sprint: false, tiempo: "seco" });
      sp.gp = undefined;
      sp.round = 2;
      sp.seed = Number(params.get("semilla") ?? 7);
      sp.weekend = gp.gpWeekend(sp, CIRCUITS[cid], TEAMS);
      sp.weekend.next = 0;
      sp.weekend.preseason = false;
      sp.cronica = an.cronicaDePrueba(t, TEAMS);
      const otra = () => location.reload();
      rm.abrirRuedaPrensa(sp, otra, { prueba: true, modo: params.get("modo") === "2d" ? "2d" : undefined });
    });
    return;
  }
  // Prueba de después de la carrera (PLAN-PADDOCK-GP.md, fase 5): ?trascarrera=prueba (&equipo=<id>, &circuito=<id>,
  // &modo=2d, &simulada=1 para ver solo la zona mixta). Una carrera de ejemplo; no se guarda nada.
  if (params.get("trascarrera") === "prueba") {
    const t = TEAMS.find((x) => x.id === params.get("equipo")) ?? TEAMS[1];
    const cid = CIRCUITS[params.get("circuito") ?? ""] ? params.get("circuito")! : "monza";
    void Promise.all([import("./grandPrix"), import("../sim/anclas"), import("../sim/despuesCarrera"), import("./despuesCarrera")]).then(([gp, an, dc, dc2]) => {
      const sp = gp.gpSeason({ team: t.id, circuit: cid, sprint: false, tiempo: "seco" });
      sp.gp = undefined;
      sp.round = 3;
      sp.seed = Number(params.get("semilla") ?? 7);
      sp.weekend = null;
      sp.cronica = an.cronicaDePrueba(t, TEAMS);
      sp.trasCarrera = dc.trasCarreraDePrueba(t, TEAMS, 2, cid, params.get("simulada") === "1");
      dc2.abrirTrasCarrera(sp, () => location.reload(), { prueba: true, modo: params.get("modo") === "2d" ? "2d" : undefined });
    });
    return;
  }
  // Prueba de la fábrica 3D (PLAN-PADDOCK-GP.md, fase 6): ?fabrica=prueba (&equipo=<id>, &modo=2d)
  if (params.get("fabrica") === "prueba") {
    const t = TEAMS.find((x) => x.id === params.get("equipo")) ?? TEAMS[1];
    void Promise.all([import("./grandPrix"), import("../sim/anclas"), import("./fabrica")]).then(([gp, an, fb]) => {
      const sp = gp.gpSeason({ team: t.id, circuit: "monza", sprint: false, tiempo: "seco" });
      sp.gp = undefined;
      sp.dev = { budget: 35, parts: [] };
      sp.cronica = an.cronicaDePrueba(t, TEAMS);
      const otra = () => location.reload();
      fb.abrirFabrica(nav, sp, otra, { prueba: true, modo: params.get("modo") === "2d" ? "2d" : undefined });
    });
    return;
  }
  // Visor interactivo de Personajes v2 MPFB2 (PLAN-PERSONAJES-V2.md, fase 1): ?personajes=v2
  if (params.get("personajes") === "v2") {
    void import("../paddock/visorPersonajesV2").then((m) => m.abrirVisorPersonajesV2(() => { history.replaceState(null, "", location.pathname); enter(); }));
    return;
  }
  // Prueba del mercado de fichajes 3D (bloque 8b): ?mercado=prueba (&q=0|1|2, &equipo=<id>)
  if (params.get("mercado") === "prueba") {
    const qm = params.get("q");
    const eqM = params.get("equipo");
    const jug = eqM && TEAMS.some((t) => t.id === eqM) ? eqM : (season?.playerTeam ?? TEAMS[0].id);
    const eqs = TEAMS.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, color2: t.librea?.color2 }));
    const otros = eqs.filter((e) => e.id !== jug);
    const cand = (abrev: string, nombre: string, i: number, extra: object = {}) => ({
      abrev, nombre, edad: 22 + i, ritmo: 88 - i, equipo: otros[i % otros.length].nombre, equipoId: otros[i % otros.length].id,
      pide: 6 - (i % 4), clausula: 4 + i, valoracion: 85 - i, ...extra,
    });
    const pruebaVolver = () => { history.replaceState(null, "", location.pathname); enter(); };
    void import("../paddock/fueraTemporada").then((m) =>
      m.abrirMercado3D({
        anio: season?.year ?? 2026,
        equipos: eqs,
        equipoJugador: jug,
        equipoPropio: season?.equipo,
        mios: [
          { abrev: "UNO", nombre: "Tu primer piloto", edad: 27, ritmo: 87, contratoHasta: 2027, acaba: false, seRetira: false, noRenueva: false, moral: 62 },
          { abrev: "DOS", nombre: "Tu segundo piloto", edad: 31, ritmo: 83, contratoHasta: 2026, acaba: true, seRetira: false, noRenueva: true, moral: 18 },
        ],
        candidatos: [
          cand("AAA", "Piloto tanteado", 0, { tanteo: { estado: "tanteado", interes: 75 } }),
          cand("BBB", "Rumor del año", 1, { tanteo: { estado: "rumor", interes: 55 } }),
          cand("CCC", "Promesa de la F2", 2, { equipo: null, equipoId: null, serie: "F2", clausula: 0 }),
          cand("DDD", "Veterano libre", 3, { equipo: null, equipoId: null, clausula: 0 }),
          cand("EEE", "Otro rival", 4),
          cand("FFF", "Otro más", 5),
        ],
        calidad: qm === "0" ? 0 : qm === "1" ? 1 : 2,
        semilla: 2027,
        onNegociar: pruebaVolver,
        onVolver: pruebaVolver,
      }),
    );
    return;
  }
  // Prueba de la gala 3D de fin de temporada (bloque 8): ?gala=prueba (&q=0|1|2, &equipo=<id>)
  if (params.get("gala") === "prueba") {
    const qg = params.get("q");
    const eqG = params.get("equipo");
    const jug = eqG && TEAMS.some((t) => t.id === eqG) ? eqG : (season?.playerTeam ?? TEAMS[0].id);
    const eqs = TEAMS.map((t) => ({
      id: t.id,
      nombre: t.nombre,
      color: t.color,
      color2: t.librea?.color2,
      jefe: jefeDeEquipo(t.id, { equipoPropio: season?.equipo }).nombre,
      pilotos: t.pilotos.map((d) => ({ nombre: d.nombre, abrev: d.abrev })),
    }));
    const mio = eqs.find((e) => e.id === jug)!;
    void import("../paddock/fueraTemporada").then((m) =>
      m.abrirGala3D({
        anio: season?.year ?? 2026,
        equipos: eqs,
        equipoJugador: jug,
        equipoPropio: season?.equipo,
        premios: [
          { icon: "👑", title: "Piloto del año", who: eqs[0].pilotos[0]?.nombre ?? "Piloto de prueba", detail: "campeón con 412 puntos", equipoId: eqs[0].id },
          { icon: "🚀", title: "Remontada del año", who: eqs[4]?.pilotos[0]?.nombre ?? "Otro piloto", detail: "de 18.º a 4.º en Mónaco", equipoId: eqs[4].id },
          { icon: "⭐", title: "El mejor de tu equipo", who: mio.pilotos[0]?.nombre ?? "Tu piloto", detail: "7.º del mundial", equipoId: mio.id },
        ],
        constructores: { equipo: eqs[0], puntos: 702 },
        calidad: qg === "0" ? 0 : qg === "1" ? 1 : 2,
        semilla: 2026,
        onContinuar: () => { history.replaceState(null, "", location.pathname); enter(); },
        onVolver: () => { history.replaceState(null, "", location.pathname); enter(); },
      }),
    );
    return;
  }
  if (params.get("paddock") === "prueba" || location.hash === "#paddock-prueba") {
    const circId = params.get("circuito") ?? "silverstone";
    const circDef = CIRCUITS[circId];
    const gpCorto = circDef ? circDef.gp.replace("Gran Premio de ", "GP de ") : circId;
    const horaParam = params.get("hora") ?? "";
    let horaMin: number | undefined;
    let hora: "dia" | "tarde" | "noche" = "dia";
    if (horaParam === "noche" || horaParam === "tarde" || horaParam === "dia") {
      hora = horaParam;
    } else if (/^\d{1,2}:\d{2}$/.test(horaParam)) {
      const [hh, mm] = horaParam.split(":").map(Number);
      horaMin = hh * 60 + mm;
      hora = horaMin < 7 * 60 || horaMin >= 19.25 * 60 ? "noche" : horaMin >= 17 * 60 ? "tarde" : "dia";
    }
    const llParam = params.get("lluvia");
    const lluviaInt = llParam === "true" ? 0.75 : llParam ? Number(llParam) : 0;
    const qParam = params.get("q");
    const cal = qParam === "0" ? 0 : qParam === "1" ? 1 : qParam === "3" ? 3 : 2;
    const momParam = params.get("momento") as
      | "jueves" | "antes_libres" | "despues_libres" | "antes_clasi" | "despues_clasi" | "antes_carrera" | "despues_carrera"
      | null;
    const eqParam = params.get("equipo");
    const jefeParam = params.get("jefe") ?? undefined;
    const modoAPie = params.get("modo") === "apie";
    const vistaPrueba = params.get("modo") === "primera" ? "primera" as const : params.get("modo") === "tercera" ? "tercera" as const : undefined;
    const muestraJefes = params.get("muestra") === "jefes";
    const interiorParam = params.get("interior") as
      | "garaje" | "hospitality_baja" | "hospitality_terraza" | "oficina_tecnica" | "sala_prensa" | "direccion_carrera"
      | null;
    const equipoPrueba = eqParam && TEAMS.some((t) => t.id === eqParam) ? eqParam : (season?.playerTeam ?? TEAMS[0].id);
    const semillaPrueba = Number(params.get("semilla") ?? 2026) || 2026;
    // ?encuentros=1: encuentros reales del momento con una temporada de prueba (para probar los abordajes, J1), con una
    // crónica de ejemplo para que haya de qué hablar (PLAN-PADDOCK-GP.md, fase 3).
    const encuentrosPrueba = params.get("encuentros") === "1"
      ? Promise.all([import("../sim/encuentros"), import("../sim/anclas")]).then(([e, an]) =>
          e.encuentrosDe(
            {
              v: 1, playerTeam: equipoPrueba, seed: semillaPrueba, round: 2, weekend: null, rounds: [], grid: TEAMS,
              cronica: an.cronicaDePrueba(TEAMS.find((t) => t.id === equipoPrueba) ?? TEAMS[0], TEAMS),
            } as unknown as SeasonState,
            momParam ?? "antes_carrera",
            semillaPrueba,
            TEAMS,
            { circuitId: circId, results: {} } as unknown as import("../sim/weekend").WeekendState,
            { def: circDef },
          ))
      : Promise.resolve(undefined);
    void Promise.all([cargarPaddock3d(), encuentrosPrueba]).then(([m, encuentros]) =>
      m.abrirPruebaPaddock({
        encuentros,
        semilla: semillaPrueba,
        equipos: TEAMS.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, librea: t.librea, color2: t.librea?.color2 })),
        equipoJugador: equipoPrueba,
        jefeJugador: jefeParam,
        equipoPropio: season?.equipo,
        modoAPieInicial: modoAPie,
        vistaInicial: vistaPrueba,
        muestraJefesInicial: muestraJefes,
        interiorInicial: interiorParam ?? undefined,
        titulo: `Paddock 3D · ${gpCorto}`,
        circuitoId: circId,
        circuitoNombre: gpCorto,
        hora,
        horaMin,
        momento: momParam ?? "antes_carrera",
        sesionSiguiente: params.get("sesion") ?? "Carrera",
        lluvia: lluviaInt >= 0.2,
        lluviaIntensidad: Number.isFinite(lluviaInt) ? lluviaInt : 0,
        calidadInicial: cal,
        mostrarBench: params.get("bench") === "1",
        // ?partida=euforia|bien|normal|mal|crisis: temporada de prueba (P2) con tu equipo 3.º de constructores
        partida: (() => {
          const tono = params.get("partida");
          if (!tono) return undefined;
          const mejor = tono === "euforia" ? 1 : tono === "bien" ? 3 : tono === "normal" ? 7 : null;
          const orden = [...TEAMS].sort((a, b) => (a.id === equipoPrueba ? 2 : 0) - (b.id === equipoPrueba ? 2 : 0));
          return {
            rondas: 6,
            pilotos: DRIVERS.slice(0, 5).map((d, i) => ({ nombre: d.d.nombre, equipoId: d.team.id, puntos: 120 - i * 17 })),
            constructores: orden.map((t, i) => ({ equipoId: t.id, nombre: t.nombre, color: t.color, puntos: 210 - i * 19 })),
            posicionPropia: orden.findIndex((t) => t.id === equipoPrueba) + 1,
            ultimaCarrera: { gp: gpCorto, ganador: DRIVERS[0].d.nombre, ganadorEquipoId: DRIVERS[0].team.id, mejorPropio: mejor },
            moral: [{ nombre: "Piloto", moral: tono === "crisis" ? 20 : 65 }],
            tono: tono as "euforia" | "bien" | "normal" | "mal" | "crisis",
            reaccion: tono === "normal" ? null : {
              tono: tono as "euforia" | "bien" | "mal" | "crisis",
              piloto: DRIVERS.find((d) => d.team.id === equipoPrueba)?.d.nombre,
              aviso: tono === "euforia" ? "Tu equipo sigue celebrando la victoria" : tono === "bien" ? "Buen ambiente en el garaje" : "Caras largas en el garaje",
            },
            liderEquipoId: orden[0].id,
            rivalEquipoId: orden[1].id,
          };
        })(),
        onVolver: () => {
          history.replaceState(null, "", location.pathname);
          enter();
        },
      }),
    );
    return;
  }
  if (params.get("circuito3d") === "prueba") {
    const qParam = params.get("q");
    const qVal = qParam === "0" ? 0 : qParam === "1" ? 1 : qParam === "2" ? 2 : 3;
    const sVal = Number(params.get("s") ?? 250);
    const nParam = params.get("nubes");
    const nNum = nParam !== null && nParam !== "" ? Number(nParam) : NaN;
    const nubesVal = Number.isFinite(nNum) ? Math.max(0, Math.min(1, nNum)) : null;
    void precargarPiezas("kit");
    void import("./visor3d").then((m) =>
      m.abrirVisorCircuitos3D({
        circuito: params.get("circuito") ?? "melbourne",
        cam: params.get("cam") ?? "abordo",
        s: Number.isFinite(sVal) ? sVal : 250,
        q: qVal,
        hora: params.get("hora"),
        nubes: nubesVal,
        bandera: params.get("bandera"),
        pausa: params.get("pausa") !== "0",
        hud: params.get("hud") !== "0",
        pit: params.get("pit"),
        onVolver: () => {
          history.replaceState(null, "", location.pathname);
          enter();
        },
      }),
    );
    return;
  }
  }
  enter();
});
