// Energía en ataque y defensa (bloque 6 de PLAN-REALISMO-EN-PISTA.md).
//   npx tsx scripts/energia.ts [semilla=42] [--pareja=ALB-SAI] [--hueco=0.45] [--bateria=0.6]
// Monza, dos coches solos desde la salida de Parabólica. El que va detrás (ALB) gasta la batería de distinta forma en la
// primera recta (Equilibrado, Ataque o Adelantar, y luego Equilibrado) y el de delante va en Equilibrado. Para cada caso,
// a lo largo de vuelta y media: MJ en la batería, velocidad al frenar en la primera variante y en Roggia, el metro en el
// que el morro llega al eje trasero del otro en cada recta, y la carga al volver a la recta de meta. Así se ve qué
// oportunidad posterior se pierde por gastar ahora. También comprueba las cuentas de la batería de los dos.
import { benchRace } from "./banco";
import { ERS_NAMES, SOC_MAX, type Car, type Session } from "../src/sim/session";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const seed = Number(args.find((a) => !a.startsWith("--")) ?? 42);
const [abA, abD] = (opt("pareja") ?? "ALB-SAI").toUpperCase().split("-");
const hueco = Number(opt("hueco") ?? 0.45);
const bat = Number(opt("bateria") ?? 0.6);
const CAR_LEN = 5.6, EJE = 0.9;

function correr(modo: number) {
  const s: Session = benchRace("monza", seed, true, false);
  while (!s.finished && (s.leaderLap < 3 || s.flag !== "green")) s.step();
  const tr = s.track, L = tr.length;
  const A = s.cars.find((c) => c.d.abrev === abA)!, D = s.cars.find((c) => c.d.abrev === abD)!;
  for (const c of s.cars) if (c !== A && c !== D) c.loc = "garage";
  s.autoFight = false; // solo la recta: sin intentos de adelantar que muevan el resultado
  const vAt = (p: number) => tr.vref[Math.min(tr.vref.length - 1, Math.floor((((p % L) + L) % L) / tr.ds))];
  const desde = 5450, sD = 4 * L + desde, sA = sD - hueco * vAt(desde);
  for (const [c, x] of [[D, sD], [A, sA]] as [Car, number][]) {
    c.loc = "track"; c.s = x; c.msK = Math.floor(x / L) * s.N + s.msIndexAt(x); c.v = vAt(x);
    c.fuel = A.fuel; c.push = 2; c.engine = 1; c.soc = bat * SOC_MAX; c.socAvg = c.soc; c.delay = 0; c.maneuver = undefined; c.pitRequest = null;
    c.player = true; c.autoErs = false; c.ers = 1; c.drsEligible = c === A; c.drs = false;
    c.ersSoc0 = undefined;
  }
  A.passedBy = { id: D.id, t: 1e9 }; // evita que overtakeCheck lance duelos sin quitar aire sucio ni rebufo
  A.ers = modo;
  const cv = tr.curvas, t1 = cv[0], rog = cv.find((k) => Math.abs(k.vertice - 2148) < 40) ?? cv[1];
  const at = (lap: number, p: number) => lap * L + p;
  const marks = [{ k: "frenada variante", s: at(5, t1.frena) }, { k: "frenada Roggia", s: at(5, rog.frena) }, { k: "meta (vuelta siguiente)", s: at(6, 0) }, { k: "frenada variante (2.ª)", s: at(6, t1.frena) }];
  const out: Record<string, { soc: number; v: number; vD: number; t: number }> = {};
  const t0 = s.t;
  const eje: number[] = [];
  let tramo = 0;
  for (let n = 0; n < 40000 && Object.keys(out).length < marks.length; n++) {
    s.step();
    for (const c of [A, D]) c.pitRequest = null;
    // tras la primera frenada, todos en Equilibrado
    if (A.ers !== 1 && A.s >= at(5, t1.frena)) A.ers = 1;
    for (const m of marks) if (!out[m.k] && A.s >= m.s) out[m.k] = { soc: A.soc, v: A.v * 3.6, vD: D.v * 3.6, t: s.t - t0 };
    // el morro al eje trasero del otro (una vez por recta)
    const recta = A.s < at(5, t1.frena) ? 0 : A.s < at(5, rog.frena) ? 1 : 2;
    if (recta !== tramo) tramo = recta;
    if (eje[recta] === undefined && A.s >= D.s - CAR_LEN + EJE) eje[recta] = ((A.s % L) + L) % L;
  }
  const bal = (c: Car) => (c.ersSoc0 ?? 0) + (c.ersRec ?? 0) - (c.ersDep ?? 0) - c.soc;
  return { out, eje, balA: bal(A), balD: bal(D), recA: A.ersRec ?? 0, depA: A.ersDep ?? 0, lostA: A.ersLost ?? 0, marks };
}

console.log(`Monza · semilla ${seed} · ${abA} sale ${hueco} s detrás de ${abD} desde Parabólica, los dos con la batería al ${Math.round(bat * 100)} %`);
for (const modo of [1, 2, 3]) {
  const r = correr(modo);
  console.log(`\n${abA} en ${ERS_NAMES[modo]} en la primera recta:`);
  for (const m of r.marks) { const o = r.out[m.k]; if (o) console.log(`  ${m.k.padEnd(24)} a los ${o.t.toFixed(2)} s · batería ${o.soc.toFixed(2)} MJ · ${o.v.toFixed(0)} km/h (${abD} ${o.vD.toFixed(0)} km/h)`); }
  console.log(`  morro al eje trasero de ${abD}: recta de meta ${r.eje[0]?.toFixed(0) ?? "no llega"} m · hasta Roggia ${r.eje[1]?.toFixed(0) ?? "no llega"} m · después ${r.eje[2]?.toFixed(0) ?? "no llega"} m`);
  console.log(`  cuentas: recuperado ${r.recA.toFixed(2)} MJ, entregado ${r.depA.toFixed(2)} MJ, perdido con la batería llena ${r.lostA.toFixed(2)} MJ · descuadre ${abA} ${r.balA.toExponential(1)}, ${abD} ${r.balD.toExponential(1)}`);
}
