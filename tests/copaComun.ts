// Lo común de los tests de los modos especiales del campeonato a medida.
import assert from "node:assert/strict";
import * as datos from "../src/ui/data";
import { anotaRonda, copaSeason, type CopaPick } from "../src/ui/copa";
import { crearFinDeSemana } from "../src/ui/salas/comun";
import { cartasDeRonda, cerrarRonda, eligeCarta, misPilotos } from "../src/sim/copaEspecial";
import type { ReglasCopa } from "../src/sim/copa";
import type { SeasonState } from "../src/sim/season";
import { Weekend } from "../src/sim/weekend";
import type { Session } from "../src/sim/session";
import type { ResultRow } from "../src/sim/sessionMeta";

export const IDS = ["monza", "spa", "spielberg", "austin", "suzuka", "interlagos", "bahrein"];
export const reglas = (x: Partial<ReglasCopa> = {}): ReglasCopa => ({ nombre: "P", puntos: "actual", coches: "reales", parrilla: "clasificacion", tiempo: "seco", inicio: "RACE", duracion: 25, ...x });
export const nueva = (x: Partial<ReglasCopa>, n = 6, seed = 5, y: Partial<CopaPick> = {}) => {
  const s = copaSeason({ team: "ferrari", year: 2027, carreras: IDS.slice(0, n).map((id) => ({ id, sprint: false })), reglas: reglas(x), ...y }, seed);
  datos.useSeason(s);
  return s;
};
export const abrevs = (s: SeasonState) => s.grid!.flatMap((t) => t.pilotos.map((d) => d.abrev));
export const n = (s: SeasonState) => s.calendar!.length;
export const corre = (ses: Session) => { ses.autoPlayers = true; while (!ses.finished && ses.wall < 4 * 3600) ses.step(); assert.ok(ses.finished); };
/** Corre de verdad la ronda que toca y la cierra. */
export function ronda(s: SeasonState): Session {
  datos.useSeason(s);
  crearFinDeSemana(s);
  const st = s.weekend!, wk = new Weekend(st, datos.getTrack(st.circuitId), datos.TEAMS, s.playerTeam), ses = wk.build("RACE");
  corre(ses);
  wk.finish(ses);
  apunta(s, st, ses);
  return ses;
}
function apunta(s: SeasonState, st: NonNullable<SeasonState["weekend"]>, ses: Session) {
  s.rounds.push({ round: st.round, circuitId: st.circuitId, race: st.results.RACE, raceTable: st.scoring?.RACE });
  s.round++;
  s.weekend = null;
  anotaRonda(s, st, ses);
  cerrarRonda(s, n(s));
}
/** Una ronda inventada: gana el asiento `primero` y el resto llega en orden, con `ultimos` al final. */
export function falsa(s: SeasonState, primeros: number[], ultimos: number[] = [], sospechas: Session["sospechas"] = {}) {
  datos.useSeason(s);
  crearFinDeSemana(s);
  const st = s.weekend!, vivos = Array.from({ length: 22 }, (_, i) => i).filter((i) => !st.fuera?.includes(i));
  const ids = [...primeros, ...vivos.filter((i) => !primeros.includes(i) && !ultimos.includes(i)), ...ultimos].filter((i) => vivos.includes(i));
  st.results.RACE = ids.map((id, i) => ({ id, pos: i + 1, best: 90, time: 0, laps: 50, status: "fin", stops: 1 }) as ResultRow);
  st.scoring = { RACE: st.puntos!.RACE };
  apunta(s, st, { sospechas } as Session);
}
export const asiento = (s: SeasonState, abrev: string) => abrevs(s).indexOf(abrev);
export const mios = (s: SeasonState) => misPilotos(s).map((d) => asiento(s, d.abrev));

export const juega = (id: string, seed = 5, x: Partial<ReglasCopa> = {}) => {
  const s = nueva({ cartas: true, parrilla: "sorteo", duracion: 50, ...x }, 3, seed), c = cartasDeRonda(s)!;
  c.opciones[0] = id;
  eligeCarta(s, id);
  return s;
};
