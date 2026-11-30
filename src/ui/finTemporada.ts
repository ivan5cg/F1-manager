// Fuera de temporada (bloque 8 de PLAN-PADDOCK-3D.md): el paso de una temporada a la siguiente por las escenas 3D.
// 8a: la gala en 3D y, después, el fin de temporada de siempre (renovaciones, mercado e invierno). Sin WebGL2, o con
// el paddock en 2D en Ajustes, se va directamente al fin de temporada (la gala sale en la pantalla de la temporada).
import type { SeasonState } from "../sim/season";
import { driverStandings, teamStandings } from "../sim/season";
import { TEAMS, DRIVERS, who } from "./data";
import { galaOf } from "./ritual";
import { offSeasonScreen, yearOf } from "./nextSeason";
import { loadPrefs } from "./store";
import { jefeDelJugador } from "../paddock/jefes";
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

const equipoGala = (t: (typeof TEAMS)[number]): EquipoGala => ({ id: t.id, nombre: t.nombre, color: t.color, color2: t.librea?.color2 });

/** Los premios de la gala con el equipo de cada premiado (por su nombre, entre los pilotos de la temporada). */
export function premiosConEquipo(s: SeasonState): PremioGala[] {
  const equipoDe = new Map<string, string>();
  for (const x of driverStandings(s, DRIVERS.length)) {
    const w = who(s, x.id);
    if (!equipoDe.has(w.d.nombre)) equipoDe.set(w.d.nombre, w.team.id);
  }
  return galaOf(s).map((a) => ({ ...a, equipoId: equipoDe.get(a.who) }));
}

/** «Empezar la temporada siguiente»: la gala en 3D (si se puede) y después el fin de temporada. */
export function empezarFueraDeTemporada(nav: Nav, s: SeasonState) {
  const finTemporada = () => offSeasonScreen(s, (next) => nav.nextSeason(next), () => nav.season());
  if (!fueraDeTemporada3d()) {
    finTemporada();
    return;
  }
  const ts = teamStandings(s, TEAMS);
  const q = loadPrefs().calidad3d;
  void import("../paddock/fueraTemporada")
    .then((m) =>
      m.abrirGala3D({
        anio: yearOf(s),
        equipos: ts.map((r) => equipoGala(r.team)),
        equipoJugador: s.playerTeam,
        jefeJugador: jefeDelJugador(s).nombre,
        equipoPropio: s.equipo,
        premios: premiosConEquipo(s),
        constructores: ts[0] ? { equipo: equipoGala(ts[0].team), puntos: ts[0].points } : undefined,
        calidad: q === 0 || q === 1 || q === 2 ? q : 2,
        semilla: s.seed,
        onContinuar: finTemporada,
        onVolver: () => nav.season(),
      }),
    )
    .catch(() => finTemporada());
}
