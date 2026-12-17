// Crónica sin interfaz (PLAN-PADDOCK-GP.md, fase 2): corre varias carreras con tu equipo (fin de semana entero, la IA
// lleva a tus pilotos) y vuelca, por ronda, los hechos de cada sesión, los hilos de la temporada, el mundo de fuera y
// el carácter del circuito. Para revisar que haya variedad y que nada se repita.
// npx tsx scripts/cronica.ts [equipo] [carreras] [semilla]
import { readFileSync } from "fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import type { TeamDef } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";
import type { SeatAt } from "../src/sim/hitos";
import { carRank, expectedPos, moraleAfterRace, rivalsAfterRace } from "../src/sim/morale";
import { actualizarCronica, hechosDelFinde, hilosAbiertos, lineaHecho, lineaHilo, mundoDeFuera, rasgosCircuito, type ContextoCronica } from "../src/sim/cronica";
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
// (en la primera temporada los contratos de la parrilla de 2026: para el hilo del contrato, uno que acaba este año)
const s = { v: 1, playerTeam: team, seed, round: 0, rounds: [], year: 2026, contracts: Object.fromEntries(seats.filter((x) => x.t.id === team).map((x, i) => [x.d.nombre, 2026 + i])) } as unknown as SeasonState;
const esperado = expectedPos(carRank(teams, team));

for (let r = 0; r < n; r++) {
  const id = cal[r % cal.length];
  const d = def(id);
  const rs = rasgosCircuito(d);
  console.log(`\n== Ronda ${r + 1} · ${d.gp} · ${rs.frases.join(" · ")}`);
  const wk = new Weekend(newWeekend(r + 1, d, teams, seed * 31 + r), buildTrack(d), teams, team);
  let race: any = null;
  for (let k = wk.nextKind(); k; k = wk.nextKind()) {
    const sess = wk.build(k);
    sess.autoPlayers = true;
    while (!sess.finished && sess.wall < 4 * 3600) sess.step();
    if (k === "RACE") race = sess;
    wk.finish(sess);
  }
  for (const h of hechosDelFinde(wk.st.hechos)) console.log(`   ${h.sesion.padEnd(6)} ${lineaHecho(h)}`);
  s.rounds.push({ round: r + 1, circuitId: id, q: wk.st.results.Q, race: race.results() } as any);
  s.round = r + 1;
  const mine = race.cars.filter((c: any) => c.player).map((c: any) => ({ id: c.id, nombre: c.d.nombre }));
  moraleAfterRace(s, race.results(), mine, race.orders, esperado);
  rivalsAfterRace(s, Object.entries(race.duels as Record<string, { touch: number; passes: number }>).map(([k, v]) => { const [a, b] = k.split("-").map(Number); return { a: race.carById(a).d.nombre, b: race.carById(b).d.nombre, ...v }; }));
  const sig = cal[(r + 1) % cal.length];
  const ctx: ContextoCronica = { at, bandera: driverFlag, siguiente: r + 1 < n ? { id: sig, bandera: def(sig).bandera, gp: def(sig).gp } : null, esperado };
  actualizarCronica(s, hechosDelFinde(wk.st.hechos), ctx);
  const hilos = hilosAbiertos(s);
  console.log(`   Hilos (${hilos.length}):`);
  for (const h of s.cronica!.hilos) console.log(`     ${lineaHilo(h)}`);
  const mundo = mundoDeFuera(s, ctx);
  if (mundo.length) console.log(`   Mundo: ${mundo.map((x) => x.texto).join(" | ")}`);
}
