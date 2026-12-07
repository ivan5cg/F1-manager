// Auditoría del muro de boxes: compara lo que predice el muro (src/sim/pitwall.ts) con lo que pasa de verdad.
// Para cada parada en seco de cualquier coche, en el momento en que su equipo la pide:
//   - pérdida en boxes prevista frente a la real (vuelta de entrada + de salida frente a su ritmo),
//   - puesto y hueco con el de delante al salir,
//   - ritmo frente a seguir (lapGain) frente a lo que cambia de verdad el ritmo tras la parada,
//   - vueltas para alcanzar al de delante.
// Además, en cada vuelta de cada coche, los valores fuera de rango (ritmos absurdos, huecos negativos, NaN en seco).
//   npx tsx scripts/muro.ts [--carreras=12] [--circuitos=barcelona,monza,...]
import { benchRace } from "./banco";
import { stopOptions, undercut, pitLoss, StopOption } from "../src/sim/pitwall";
import type { Car } from "../src/sim/session";
import { DRY, setWear } from "../src/sim/tyres";

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const N = Number(arg("carreras") ?? 12);
const CIRCS = (arg("circuitos") ?? "barcelona,monza,silverstone,bahrein,hungaroring,suzuka,spa,zandvoort").split(",");

interface Pend {
  car: Car; lap: number; opt: StopOption; loss: number; pos0: number;
  before: number[]; // vueltas limpias antes de la parada
  near: { id: number; stops: number }[]; // los de alrededor al pedirla (si paran entre medias, el puesto no vale)
  atExit?: { pos: number; gap: number; clean: boolean };
  exitLap?: number; posOut?: number; gapOut?: number; aheadId?: number; aheadStops?: number; caught?: number | null;
  after: number[];
}
const rows: { circ: string; d: Pend }[] = [];
const outliers: string[] = [];
let checks = 0;

/** Hueco de b detrás de a (s), negativo si b va por delante: con los huecos al líder, como el muro. */
const signedGap = (s: { intervals: () => { car: Car; gap: number }[] }, a: Car, b: Car) => {
  const iv = s.intervals();
  const ga = iv.find((r) => r.car === a)?.gap, gb = iv.find((r) => r.car === b)?.gap;
  return ga === undefined || gb === undefined ? NaN : gb - ga;
};
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };

for (let n = 0; n < N; n++) {
  const circ = CIRCS[n % CIRCS.length];
  const s = benchRace(circ, 1 + Math.floor(n / CIRCS.length));
  const pend = new Map<number, Pend>();
  const lapsSeen = new Map<number, number>();
  const prevReq = new Map<number, string | null>();
  const prevLoc = new Map<number, string>();
  const L = s.lapRefRace;
  while (!s.finished && s.wall < 4 * 3600) {
    s.step();
    for (const c of s.cars) {
      if (c.loc === "out" || c.loc === "fin") continue;
      // la parada se pide: lo que diría el muro en ese momento
      const req = c.pitRequest ?? null;
      if (req && !prevReq.get(c.id) && c.loc === "track" && s.flag === "green" && s.avgWater() < 0.05 && c.tyres && DRY.includes(c.tyres.c)) {
        const set = c.e.sets.find((x) => x.id === req);
        const opt = set && stopOptions(s, c).find((o) => o.c === set.c);
        if (opt && s.lapsDone(c) > 2 && s.laps - s.lapsDone(c) > 6) {
          const clean = c.lapTimes.slice(-4).filter((x) => x < Math.min(...c.lapTimes.slice(-4)) * 1.02);
          const iv = s.intervals(), mineG = iv.find((r) => r.car === c)!.gap, loss = pitLoss(s, c);
          const near = iv.filter((r) => r.car !== c && r.gap > mineG - 3 && r.gap < mineG + loss + 8).map((r) => ({ id: r.car.id, stops: r.car.stops }));
          pend.set(c.id, { car: c, lap: s.lapsDone(c), opt, loss, pos0: s.order().indexOf(c) + 1, before: clean, after: [], near });
        }
      }
      prevReq.set(c.id, req);
      const pe = pend.get(c.id);
      if (pe && !pe.atExit && c.loc === "track" && prevLoc.get(c.id) === "pit") {
        const ord = s.order(), ahead = pe.opt.ahead?.car;
        const clean = pe.near.every((x) => s.carById(x.id).stops === x.stops && s.carById(x.id).loc !== "out");
        pe.atExit = { pos: ord.indexOf(c) + 1, gap: ahead && ahead.loc === "track" ? signedGap(s, ahead, c) : NaN, clean };
      }
      prevLoc.set(c.id, c.loc);
      // cada vuelta: valores fuera de rango
      const nl = c.lapTimes.length;
      if (nl !== lapsSeen.get(c.id)) {
        lapsSeen.set(c.id, nl);
        if (c.loc === "track" && c.tyres && s.avgWater() < 0.05 && nl > 2) {
          checks++;
          for (const o of stopOptions(s, c)) {
            if (!DRY.includes(o.c)) continue;
            const why: string[] = [];
            if (!Number.isFinite(o.lapGain)) why.push("lapGain no finito en seco");
            else if (Math.abs(o.lapGain) > 4) why.push(`lapGain ${o.lapGain.toFixed(1)}`);
            if (o.ahead && o.ahead.gap < -0.01) why.push(`hueco delante negativo ${o.ahead.gap.toFixed(2)}`);
            if (o.behind && o.behind.gap < -0.01) why.push(`hueco detrás negativo ${o.behind.gap.toFixed(2)}`);
            if (why.length && outliers.length < 400) outliers.push(`${circ} V${s.lapsDone(c)} ${c.d.abrev} ${c.tyres.c}${c.tyres.laps} (desgaste ${(setWear(c.tyres) * 100).toFixed(0)} %, última ${c.lapTimes[nl - 1].toFixed(1)}) → ${o.c}: ${why.join(", ")}`);
          }
          const u = undercut(s, c);
          for (const k of ["attack", "defend"] as const) {
            const x = u[k];
            if (x && (!Number.isFinite(x.after) || Math.abs(x.after - x.gapNow) > 40)) outliers.push(`${circ} V${s.lapsDone(c)} ${c.d.abrev} undercut ${k} contra ${x.rival.d.abrev}: después ${x.after.toFixed(1)} (ahora ${x.gapNow.toFixed(1)}, bandera ${s.flag}, rival ${x.rival.loc} ${x.rival.tyres?.c}${x.rival.tyres?.laps}, últimas ${c.lapTimes.slice(-3).map((t) => t.toFixed(0)).join("/")} · rival ${x.rival.lapTimes.slice(-3).map((t) => t.toFixed(0)).join("/")})`);
          }
        }
        // seguimiento de las paradas
        const p = pend.get(c.id);
        if (p) {
          if (p.exitLap === undefined && nl === p.lap + 2 && p.atExit) {
            // primera vuelta completa tras salir (la de salida): puesto y hueco con el de delante
            p.exitLap = s.lapsDone(c);
            const ord = s.order();
            p.posOut = ord.indexOf(c) + 1;
            const ahead = p.opt.ahead?.car;
            p.aheadId = ahead?.id;
            p.aheadStops = ahead?.stops;
            p.gapOut = ahead && ahead.loc === "track" ? signedGap(s, ahead, c) : NaN;
            // limpia si ninguno de alrededor ha parado desde que se pidió
            if (p.atExit) p.atExit.clean = p.atExit.clean && p.near.every((x) => s.carById(x.id).stops === x.stops && s.carById(x.id).loc === "track");
            p.caught = null;
          } else if (p.exitLap !== undefined) {
            const k = s.lapsDone(c) - p.exitLap;
            if (k >= 1 && k <= 4) p.after.push(c.lapTimes[nl - 1]);
            const ahead = p.aheadId !== undefined ? s.carById(p.aheadId) : null;
            if (p.caught === null && ahead && k <= 15) {
              if (ahead.stops !== p.aheadStops || ahead.loc !== "track") p.caught = -1; // el de delante para: no vale
              else if (s.order().indexOf(c) < s.order().indexOf(ahead) || s.gapBetween(ahead, c) <= 0.3) p.caught = k;
            }
            if (k > 15 || c.loc !== "track") { rows.push({ circ, d: p }); pend.delete(c.id); }
          }
        }
      }
    }
  }
  for (const p of pend.values()) if (p.exitLap !== undefined) rows.push({ circ, d: p });
  process.stderr.write(`${circ} (${n + 1}/${N}) `);
}
process.stderr.write("\n");

const fmt = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(2) : "—");
const stats = (name: string, err: number[]) => {
  const e = err.filter(Number.isFinite);
  if (!e.length) return console.log(`${name}: sin datos`);
  const mean = e.reduce((a, b) => a + b, 0) / e.length;
  const abs = e.map(Math.abs).sort((a, b) => a - b);
  console.log(`${name}: n=${e.length} · error medio ${fmt(mean)} · mediana |error| ${abs[Math.floor(abs.length / 2)].toFixed(2)} · p90 |error| ${abs[Math.floor(abs.length * 0.9)].toFixed(2)} · máx ${abs[abs.length - 1].toFixed(2)}`);
};

console.log(`\n${rows.length} paradas en seco seguidas, ${checks} comprobaciones por vuelta.\n`);
// pérdida en boxes: (vuelta de entrada + vuelta de salida) − 2 × ritmo de antes, menos lo que se gana con goma nueva en la de salida
stats("Pérdida en boxes (real − prevista, s)", rows.map(({ d }) => {
  const c = d.car, i = d.lap; // lapTimes[i] es la vuelta i+1 (la de entrada)
  const inL = c.lapTimes[i], outL = c.lapTimes[i + 1];
  const ref = median(d.before);
  return inL && outL && ref ? inL + outL - 2 * ref - d.loss : NaN;
}));
const limpias = rows.filter(({ d }) => d.atExit?.clean);
console.log(`Al salir del pit-lane (solo las ${limpias.length} paradas sin nadie de alrededor parando entre medias):`);
stats("  · puesto (real − previsto)", limpias.map(({ d }) => d.atExit!.pos - d.opt.pos));
console.log(`  · aciertos exactos del puesto: ${limpias.filter(({ d }) => d.atExit!.pos === d.opt.pos).length}/${limpias.length}; a ±1: ${limpias.filter(({ d }) => Math.abs(d.atExit!.pos - d.opt.pos) <= 1).length}`);
stats("  · hueco con el de delante justo al salir (real − previsto, s)", limpias.map(({ d }) => (d.opt.ahead ? d.atExit!.gap - d.opt.ahead.gap : NaN)));
if (process.argv.includes("--detalle")) for (const { circ, d } of limpias.slice(0, 15)) {
  const c = d.car, i = d.lap;
  console.log(`   ${circ} ${c.d.abrev} V${d.lap} → ${d.opt.c}: delante ${d.opt.ahead?.car.d.abrev} previsto ${d.opt.ahead?.gap.toFixed(2)} · al salir ${d.atExit!.gap.toFixed(2)} · fin v. salida ${d.gapOut?.toFixed(2)} | pérdida prev ${d.loss.toFixed(1)} · in ${c.lapTimes[i]?.toFixed(1)} out ${c.lapTimes[i + 1]?.toFixed(1)} ref ${median(d.before).toFixed(1)} · lapGain ${d.opt.lapGain.toFixed(2)} | delante vueltas ${d.opt.ahead ? d.opt.ahead.car.lapTimes.slice(i - 1, i + 3).map((x) => x.toFixed(1)).join(" ") : ""} · mías ${c.lapTimes.slice(i - 1, i + 3).map((x) => x.toFixed(1)).join(" ")}`);
}
// al cerrar la vuelta de salida: el hueco previsto más el calentamiento menos lo que se espera ganar en esa vuelta
const OUT: Record<string, number> = { S: 0.6, M: 0.9, H: 1.3 };
stats("  · hueco con el de delante al cerrar la vuelta de salida (real − previsto, s)", limpias.map(({ d }) => (d.opt.ahead && Number.isFinite(d.opt.lapGain) ? (d.gapOut ?? NaN) - (d.opt.ahead.gap + OUT[d.opt.c] - d.opt.lapGain) : NaN)));
// sin las paradas con coche de seguridad o VSC alrededor: sus vueltas no dicen nada del ritmo
const lento = (d: Pend) => { const all = [...d.before, ...d.after]; return Math.max(...all) > Math.min(...all) * 1.08; };
stats("Ritmo frente a seguir (real − previsto, s/v, sin neutralizaciones)", rows.filter(({ d }) => !lento(d)).map(({ d }) => {
  const b = median(d.before), a = median(d.after);
  return Number.isFinite(b) && Number.isFinite(a) && Number.isFinite(d.opt.lapGain) ? (b - a) - d.opt.lapGain : NaN;
}));
const catches = rows.filter(({ d }) => d.opt.ahead && d.caught !== -1 && d.caught !== undefined);
const said = catches.filter(({ d }) => d.opt.catchLaps !== null), notSaid = catches.filter(({ d }) => d.opt.catchLaps === null);
console.log(`Alcanzar al de delante: dijo que sí ${said.length} veces (lo alcanzó en 15 v: ${said.filter(({ d }) => d.caught !== null).length}); dijo que no ${notSaid.length} (lo alcanzó igualmente: ${notSaid.filter(({ d }) => d.caught !== null).length})`);
stats("  · vueltas para alcanzarle (real − previstas)", said.filter(({ d }) => d.caught !== null).map(({ d }) => d.caught! - d.opt.catchLaps!));

const peores = rows.filter(({ d }) => !lento(d)).map(({ circ, d }) => ({ circ, d, e: (median(d.before) - median(d.after)) - d.opt.lapGain })).filter((x) => Number.isFinite(x.e)).sort((a, b) => Math.abs(b.e) - Math.abs(a.e)).slice(0, 5);
console.log("  · los peores:", peores.map(({ circ, d, e }) => `${circ} ${d.car.d.abrev} V${d.lap} → ${d.opt.c} (previsto ${d.opt.lapGain.toFixed(2)}, antes ${d.before.map((x) => x.toFixed(1)).join("/")}, después ${d.after.map((x) => x.toFixed(1)).join("/")}, error ${e.toFixed(1)})`).join("\n    "));
console.log(`\nValores fuera de rango: ${outliers.length}`);
for (const o of outliers.slice(0, 40)) console.log("  " + o);
