// Fuera de temporada (bloque 8 de PLAN-PADDOCK-3D.md): el paso de una temporada a la siguiente por las escenas 3D.
// 8a: la gala en 3D. 8c: la presentación del coche nuevo al empezar la temporada (con la librea que se puede retocar)
// y el test de Barcelona en el paddock, con poca gente y luz de marzo. 8b: el salón del mercado de fichajes (tus pilotos y los candidatos, con los que tanteaste durante
// el año delante) y, desde su mesa, el fin de temporada de siempre (renovaciones, fichajes, personal e invierno), del
// que se puede volver al salón. Sin WebGL2, o con el paddock en 2D en Ajustes, se va directamente al fin de temporada
// (la gala sale en la pantalla de la temporada).
import { cargarPaddock3d } from "./precarga3d";
import type { SeasonState } from "../sim/season";
import { driverStandings, teamStandings } from "../sim/season";
import { TEAMS, DRIVERS, who, useSeason } from "./data";
import { galaOf } from "./ritual";
import { offSeasonScreen, yearOf, mercadoDeInvierno } from "./nextSeason";
import { loadPrefs, saveSeason } from "./store";
import { abrirSala } from "./salas/barra";
import { PLAYER_TEAM_ID } from "../sim/market";
import { aplicarEncuentro } from "../sim/encuentros";
import { moralOf, rivalryOf } from "../sim/morale";
import { jefeDeEquipo, jefeDelJugador } from "../paddock/jefes";
import type { PremioGala, EquipoGala } from "../paddock/gala";
import type { Nav } from "./salas/comun";

function hayWebGL2(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/** Si el paso de temporada se hace por las escenas 3D (el ajuste «Paddock 3D o salas 2D» y WebGL2). */
export function fueraDeTemporada3d(): boolean {
  return (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2();
}

const equipoGala = (t: (typeof TEAMS)[number], s?: SeasonState): EquipoGala => ({
  id: t.id,
  nombre: t.nombre,
  color: t.color,
  color2: t.librea?.color2,
  jefe: s && t.id === s.playerTeam ? jefeDelJugador(s).nombre : jefeDeEquipo(t.id, { equipoPropio: s?.equipo }).nombre,
  pilotos: t.pilotos.map((d) => ({ nombre: d.nombre, abrev: d.abrev })),
});

/** Los premios de la gala con el equipo de cada premiado (por su nombre, entre los pilotos de la temporada). */
export function premiosConEquipo(s: SeasonState): PremioGala[] {
  const equipoDe = new Map<string, string>();
  for (const x of driverStandings(s, DRIVERS.length)) {
    const w = who(s, x.id);
    if (!equipoDe.has(w.d.nombre)) equipoDe.set(w.d.nombre, w.team.id);
  }
  return galaOf(s).map((a) => ({ ...a, equipoId: equipoDe.get(a.who) }));
}

/** «Empezar la temporada siguiente»: la gala y el mercado en 3D (si se puede) y después el fin de temporada. */
export function empezarFueraDeTemporada(nav: Nav, s: SeasonState) {
  if (!fueraDeTemporada3d()) {
    offSeasonScreen(s, (next) => nav.nextSeason(next), () => nav.season());
    return;
  }
  const ts = teamStandings(s, TEAMS);
  const q = loadPrefs().calidad3d;
  const calidad = q === 0 || q === 1 || q === 2 ? q : 2;
  // la mesa del mercado: el fin de temporada de siempre, y «volver» lleva otra vez al salón
  const finTemporada = () => offSeasonScreen(s, (next) => { nav.nextSeason(next); abrirPresentacion(nav, next, calidad); }, () => abrirMercado(nav, s, calidad), "← Salón");
  void import("../paddock/fueraTemporada")
    .then((m) =>
      m.abrirGala3D({
        anio: yearOf(s),
        equipos: ts.map((r) => equipoGala(r.team, s)),
        equipoJugador: s.playerTeam,
        jefeJugador: jefeDelJugador(s).nombre,
        equipoPropio: s.equipo,
        premios: premiosConEquipo(s),
        constructores: ts[0] ? { equipo: equipoGala(ts[0].team, s), puntos: ts[0].points } : undefined,
        calidad,
        semilla: s.seed,
        moralDe: (nombre) => moralOf(s, nombre),
        rivalidadDe: (a, b) => rivalryOf(s, a, b),
        repRivalDe: (equipoId) => s.paddock?.repRivales?.[equipoId] ?? 50,
        resueltos: s.paddock?.resueltos,
        onResolverEncuentro: (enc, idx) => {
          const res = aplicarEncuentro(s, enc, idx, s.seed);
          saveSeason(s);
          return res;
        },
        onContinuar: () => abrirMercado(nav, s, calidad),
        onVolver: () => nav.season(),
      }),
    )
    .catch(() => finTemporada());
}

/** El salón del mercado de fichajes (8b); su mesa lleva al fin de temporada. */
export function abrirMercado(nav: Nav, s: SeasonState, calidad: 0 | 1 | 2) {
  const finTemporada = () => offSeasonScreen(s, (next) => { nav.nextSeason(next); abrirPresentacion(nav, next, calidad); }, () => abrirMercado(nav, s, calidad), "← Salón");
  const { candidatos, mios } = mercadoDeInvierno(s);
  void import("../paddock/fueraTemporada")
    .then((m) =>
      m.abrirMercado3D({
        anio: yearOf(s),
        equipos: teamStandings(s, TEAMS).map((r) => equipoGala(r.team)),
        equipoJugador: s.playerTeam,
        jefeJugador: jefeDelJugador(s).nombre,
        equipoPropio: s.equipo,
        mios,
        candidatos,
        calidad,
        semilla: s.seed + 1,
        onNegociar: finTemporada,
        onVolver: () => nav.season(),
      }),
    )
    .catch(() => finTemporada());
}

/** Si toca el test de pretemporada (temporada sin empezar y sin el test hecho ni saltado). */
const testPendiente = (s: SeasonState) => !s.gp && s.round === 0 && !s.rounds.length && !s.preseason?.done;

/** La presentación del coche nuevo (8c), al empezar la temporada; después, el test de Barcelona si toca. */
export function abrirPresentacion(nav: Nav, s: SeasonState, calidad: 0 | 1 | 2) {
  const seguir = () => (testPendiente(s) ? abrirTestBarcelona(nav, s) : nav.season());
  const team = TEAMS.find((t) => t.id === s.playerTeam);
  if (!team) { nav.season(); return; }
  const librea = s.equipo?.librea ?? s.libreaPropia ?? null;
  void import("../paddock/fueraTemporada")
    .then((m) =>
      m.abrirPresentacion3D({
        anio: yearOf(s),
        equipo: equipoGala(team),
        equipoId: team.id,
        jefeJugador: jefeDelJugador(s).nombre,
        equipoPropio: s.equipo,
        pilotos: team.pilotos.map((d) => ({ nombre: d.nombre, abrev: d.abrev })),
        librea,
        calidad,
        semilla: s.seed + 2,
        onLibrea: (l) => {
          // «crear equipo»: la librea es la del equipo; equipos reales: la retocada en la presentación
          if (s.equipo && s.playerTeam === PLAYER_TEAM_ID) s.equipo.librea = { ...l, estilo: l.estilo || s.equipo.librea?.estilo || "aguja" };
          else s.libreaPropia = l;
          saveSeason(s);
          useSeason(s);
        },
        onSeguir: seguir,
      }),
    )
    .catch(() => nav.season());
}

/**
 * El test de pretemporada en el paddock 3D (8c): Barcelona con poca gente y la luz de una mañana de marzo. El coche del
 * garaje (y la oficina técnica) abren el test de siempre (wirePreseason); «← 2D» vuelve a la temporada.
 */
export function abrirTestBarcelona(nav: Nav, s: SeasonState) {
  const q = loadPrefs().calidad3d;
  const calidad = q === 0 || q === 1 || q === 2 || q === 3 ? q : 2;
  void cargarPaddock3d()
    .then((m) =>
      m.abrirPruebaPaddock({
        equipos: TEAMS.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, color2: t.librea?.color2 })),
        equipoJugador: s.playerTeam,
        jefeJugador: jefeDelJugador(s).nombre,
        equipoPropio: s.equipo,
        ordenConstructores: TEAMS.map((t) => t.id),
        titulo: `Test de pretemporada ${yearOf(s)} · Barcelona`,
        circuitoId: "barcelona",
        circuitoNombre: "Barcelona",
        hora: "dia",
        horaMin: 9 * 60 + 40,
        momento: "antes_libres",
        sesionSiguiente: "Test de pretemporada",
        nubosidad: 0.45,
        calidadInicial: calidad,
        cantidadInicial: calidad === 0 ? 6 : calidad === 1 ? 9 : 12,
        semilla: s.seed * 1000 + 7,
        onVolver: () => nav.season(),
        onAbrirSala: (sala, seccion, onClose) => {
          // el coche del garaje (y la oficina técnica) llevan al test de pretemporada de siempre
          const alTest = (sala === "garaje" && seccion === "coche") || sala === "oficina";
          const handle = abrirSala(alTest ? "oficina" : sala, nav, s, { seccion: alTest ? "pretemporada" : seccion });
          const obs = new MutationObserver(() => {
            if (!handle.el.isConnected) { obs.disconnect(); onClose?.(); }
          });
          obs.observe(document.body, { childList: true });
        },
      }),
    )
    .catch(() => nav.season());
}
