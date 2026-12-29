// Encuentros con contexto sin interfaz (PLAN-PADDOCK-GP.md, fase 3): corre varias carreras con tu equipo (fin de
// semana entero, la IA lleva a tus pilotos) y, en cada momento del paddock, vuelca los encuentros que salen, de qué
// hecho o hilo salen y lo que dicen. Responde siempre con una opción que va rotando, para que los hilos avancen y los
// personajes te recuerden lo que dijiste. Para revisar que cada charla tenga un dato concreto y que nada se repita.
// npx tsx scripts/encuentros.ts [equipo] [carreras] [semilla]
import { readFileSync } from "fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import type { TeamDef } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";
import type { SeatAt } from "../src/sim/hitos";
import { carRank, expectedPos, moraleAfterRace, rivalsAfterRace } from "../src/sim/morale";
import { actualizarCronica, hechosDelFinde, lineaHilo, type ContextoCronica } from "../src/sim/cronica";
import { saltarRuedaSiNoToca } from "../src/sim/ruedaPrensa";
import { aplicarEncuentro, asegurarEstadoPaddock, cerrarRuedaPrensa, charlasDelMomento, evaluarPromesasTrasCarrera, momentoDe } from "../src/sim/encuentros";
import { resolverDialogo } from "../src/paddock/dialogos";
import { driverFlag } from "../src/ui/visual";

const team = process.argv[2] ?? "ferrari";
const n = Number(process.argv[3] ?? 4);
const seed = Number(process.argv[4] ?? 3);
const teams = JSON.parse(readFileSync("data/equipos-2026.json", "utf8")).equipos as TeamDef[];
const seats = teams.flatMap((t) => t.pilotos.map((d) => ({ d, t })));
const at: SeatAt = (_r, seat) => ({ nombre: seats[seat].d.nombre, equipo: seats[seat].t.nombre, mine: seats[seat].t.id === team, debut: seats[seat].d.debut });
const cal = ["bahrein", "monza", "monaco", "spa", "suzuka", "interlagos", "singapur", "silverstone", "hungaroring"];
const defs: Record<string, any> = {};
const def = (id: string) => (defs[id] ??= JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8")));
const s = {
  v: 1, playerTeam: team, seed, round: 0, rounds: [], year: 2026, grid: teams, calendar: cal.slice(0, n),
  contracts: Object.fromEntries(seats.filter((x) => x.t.id === team).map((x, i) => [x.d.nombre, 2026 + i])),
} as unknown as SeasonState;
const esperado = expectedPos(carRank(teams, team));
let respuesta = 0;
let total = 0, sinAncla = 0;

for (let r = 0; r < n; r++) {
  const id = cal[r % cal.length];
  const d = def(id);
  console.log(`\n== Ronda ${r + 1} · ${d.gp}`);
  const wk = new Weekend(newWeekend(r + 1, d, teams, seed * 31 + r), buildTrack(d), teams, team);
  const pdk = asegurarEstadoPaddock(s);
  const usados = new Set<string>(pdk.dialogosUsados);
  const paddock = () => {
    const m = momentoDe(wk.st, pdk);
    const lista = charlasDelMomento(s, m, wk.st.seed, teams, wk.st, { def: d });
    console.log(`  · ${m}`);
    for (const e of lista) {
      if (e.resuelto !== undefined) continue;
      total++;
      if (!e.ancla && !e.obligatorio) sinAncla++;
      const dlg = resolverDialogo(e, usados);
      const k = e.obligatorio ? 0 : respuesta++ % e.opciones.length;
      const a = e.ancla ? `${e.ancla.fuente}:${e.ancla.tema}` : "—";
      console.log(`    [${e.tipo} · ${a}] ${e.quien}: ${dlg.linea}`);
      console.log(`       → ${dlg.opciones[k].texto}`);
      aplicarEncuentro(s, e, k, wk.st.seed);
    }
    pdk.dialogosUsados = [...usados];
  };
  saltarRuedaSiNoToca(Object.assign(s, { weekend: wk.st }), pdk);
  if (!pdk.ruedaCerrada) { paddock(); cerrarRuedaPrensa(s, [], wk.st.seed); } // jueves, si te convocan
  paddock(); // antes de los libres (ya sin la rueda de prensa)
  let race: any = null;
  for (let k = wk.nextKind(); k; k = wk.nextKind()) {
    const sess = wk.build(k);
    sess.autoPlayers = true;
    while (!sess.finished && sess.wall < 4 * 3600) sess.step();
    if (k === "RACE") race = sess;
    wk.finish(sess);
    paddock();
  }
  s.rounds.push({ round: r + 1, circuitId: id, q: wk.st.results.Q, race: race.results() } as any);
  const mine = race.cars.filter((c: any) => c.player).map((c: any) => ({ id: c.id, nombre: c.d.nombre }));
  moraleAfterRace(s, race.results(), mine, race.orders, esperado);
  evaluarPromesasTrasCarrera(s, race.results(), mine, race.orders);
  rivalsAfterRace(s, Object.entries(race.duels as Record<string, { touch: number; passes: number }>).map(([k, v]) => { const [a, b] = k.split("-").map(Number); return { a: race.carById(a).d.nombre, b: race.carById(b).d.nombre, ...v }; }));
  s.round = r + 1;
  const sig = cal[(r + 1) % cal.length];
  const ctx: ContextoCronica = { at, bandera: driverFlag, siguiente: r + 1 < n ? { id: sig, bandera: def(sig).bandera, gp: def(sig).gp } : null, esperado };
  actualizarCronica(s, hechosDelFinde(wk.st.hechos), ctx);
  for (const h of s.cronica!.hilos) console.log(`   hilo ${lineaHilo(h)}${h.respuestas?.length ? ` · respuestas: ${h.respuestas.map((x) => x.tono).join(", ")}` : ""}`);
}
console.log(`\n${total} encuentros, ${sinAncla} sin ancla (fuera de la rueda de prensa del jueves).`);
