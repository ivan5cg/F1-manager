// Libres orientados a preguntas (bloque 9 de PLAN-REALISMO-EN-PISTA.md).
//   npx tsx scripts/libres.ts [circuito=barcelona] [--semillas=401-406] [--equipo=williams] [--clima]
// Para el equipo elegido (los dos coches), compara cuánto sabe del medio después de los libres:
// - fin de semana normal, programa delegado (lo de siempre) frente a uno que dedica la FP2 a «¿Cuánto dura el medio?»;
// - fin de semana sprint (un solo libre), delegado frente a la FP1 dedicada al medio.
// De cada caso: error de su estimación del desgaste del medio (frente al de verdad), las vueltas que cree que dura
// frente a las que dura de verdad (a la temperatura de la última sesión de libres) y las respuestas de las tandas.
import { circuit, TEAMS } from "./banco";
import { newWeekend, Weekend } from "../src/sim/weekend";
import { stintProfile, teamTakesOver } from "../src/sim/strategy";
import { COMPOUNDS } from "../src/sim/tyres";
import type { Session, Pregunta } from "../src/sim/session";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const id = args.find((a) => !a.startsWith("--")) ?? "barcelona";
const [s0, s1] = (opt("semillas") ?? "401-406").split("-").map(Number);
const teamId = opt("equipo") ?? "williams";
const clima = args.includes("--clima");
const { def, track } = circuit(id);

function life(sess: Session, car: Session["cars"][number], hidden: typeof sess.hidden): number {
  const k = { ...car.e.knowledge, hidden, profile: {} };
  const p = stintProfile(sess, car, k, "M"), cliff = COMPOUNDS.M.cliff;
  const i = p.wear.findIndex((w) => w > cliff);
  return i < 0 ? p.wear.length : i;
}

function weekend(seed: number, sprint: boolean, ask: { kind: string; q: Pregunta } | null) {
  const st = newWeekend(def.ronda, def, TEAMS, seed);
  st.sprint = sprint;
  if (!clima) for (const d of st.days) d.scenario = "seco";
  const wk = new Weekend(st, track, TEAMS, teamId);
  const practice = wk.sessions().filter((k) => k.startsWith("FP"));
  let last: Session | null = null;
  const answers: string[] = [];
  for (const kind of practice) {
    st.next = wk.sessions().indexOf(kind);
    const s = wk.build(kind);
    for (const c of s.cars.filter((x) => x.player)) { if (ask && ask.kind === kind) c.pregunta = ask.q; c.queue = []; teamTakesOver(s, c); }
    while (!s.finished && s.wall < 3 * 3600) s.step();
    for (const a of s.answers.filter((x) => s.carById(x.carId).player)) answers.push(`${kind} ${s.carById(a.carId).d.abrev} ${a.c}${a.pregunta ? ` [${a.pregunta}]` : ""}: ${a.text}`);
    wk.finish(s);
    last = s;
  }
  const s = last!;
  const car = s.cars.find((c) => c.player)!;
  const k = car.e.knowledge;
  const err = Math.abs(Math.log(k.hidden.wearMult.M / s.hidden.wearMult.M));
  return { noise: k.noise.M, err, est: life(s, car, k.hidden), real: life(s, car, s.hidden), answers };
}

console.log(`${def.nombre} · ${teamId} · semillas ${s0}-${s1} · ${clima ? "con el tiempo de cada semilla" : "en seco"}`);
const casos: { nombre: string; sprint: boolean; ask: { kind: string; q: Pregunta } | null }[] = [
  { nombre: "normal, delegado", sprint: false, ask: null },
  { nombre: "normal, FP2 al medio", sprint: false, ask: { kind: "FP2", q: "medio" } },
  { nombre: "sprint, delegado", sprint: true, ask: null },
  { nombre: "sprint, FP1 al medio", sprint: true, ask: { kind: "FP1", q: "medio" } },
];
for (const caso of casos) {
  const rs: ReturnType<typeof weekend>[] = [];
  for (let seed = s0; seed <= s1; seed++) rs.push(weekend(seed, caso.sprint, caso.ask));
  const m = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  console.log(`\n${caso.nombre}: error que cree tener ±${(m((r) => r.noise) * 100).toFixed(0)} % · error real ${(m((r) => r.err) * 100).toFixed(0)} % · vida del medio: cree ${m((r) => r.est).toFixed(1)} v, de verdad ${m((r) => r.real).toFixed(1)} v (error medio ${m((r) => Math.abs(r.est - r.real)).toFixed(1)} v)`);
  for (const a of rs[0].answers) console.log(`  · ${a}`);
}
