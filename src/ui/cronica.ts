// Crónica de la temporada (PLAN-PADDOCK-GP.md, fase 2): el contexto que necesita src/sim/cronica.ts desde la partida
// (quién ocupaba cada asiento, banderas, el próximo gran premio, lo que se espera del coche y el nivel de cada equipo).
import { CIRCUITS, DRIVERS, calendarOf, gridOf } from "./data";
import { seatAt } from "./ritual";
import { driverFlag } from "./visual";
import type { SeasonState } from "../sim/season";
import type { ContextoCronica } from "../sim/cronica";
import { carRank, expectedPos } from "../sim/morale";
import { carLevel } from "../sim/development";

/** `contratos`: hasta qué año llega cada piloto, por abreviatura (contratosDe, nextSeason.ts: el primer año no están guardados). */
export function contextoCronica(s: SeasonState, contratos = s.contracts): ContextoCronica {
  const cal = calendarOf(s);
  const sig = cal[s.round] ? CIRCUITS[cal[s.round]] : null;
  return {
    at: seatAt(s),
    bandera: driverFlag,
    siguiente: sig ? { id: sig.id, bandera: sig.bandera, gp: sig.gp } : null,
    esperado: expectedPos(carRank(gridOf(s, 0).teams, s.playerTeam)),
    contratoHasta: (nombre) => { const d = DRIVERS.find((x) => x.d.nombre === nombre); return d ? contratos?.[d.d.abrev] : undefined; },
    niveles: (round) => Object.fromEntries(gridOf(s, Math.min(round, cal.length - 1)).teams.map((t) => [t.id, { nombre: t.nombre, nivel: carLevel(t) }])),
  };
}
