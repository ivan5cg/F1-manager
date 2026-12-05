// Tandas y paradas en carreras en seco (parrilla por ritmo, como realismo.ts --rapido): por compuesto, cuánto duran
// las tandas que acaban en boxes (la «vida» que se usa de verdad), y cuántos coches paran 0, 1, 2 o 3 veces.
// Sirve para calibrar el desgaste contra las vidas y las paradas objetivo.
//   npx tsx scripts/tandas.ts [circuito ...] [--carreras=4] [--semilla=1]
import { readdirSync } from "fs";
import { benchRace } from "./banco";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const n = Number(opt("carreras") ?? 4), seed0 = Number(opt("semilla") ?? 1);
let ids = args.filter((a) => !a.startsWith("--"));
if (!ids.length) ids = readdirSync("data/circuitos").filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "–");
console.log("circuito      vueltas  tanda S  tanda M  tanda H   paradas  0/1/2/3+ (%)        estrategias más usadas");
for (const id of ids) {
  const len: Record<string, number[]> = { S: [], M: [], H: [] };
  const stops: number[] = [];
  const strat: Record<string, number> = {};
  let laps = 0;
  for (let r = 0; r < n; r++) {
    const s = benchRace(id, seed0 + r, true, false);
    while (!s.finished && s.wall < 4 * 3600) s.step();
    laps = s.laps;
    for (const row of s.results()) {
      if (row.status !== "fin") continue;
      const c = s.carById(row.id);
      stops.push(row.stops);
      const log = c.stintLog;
      for (let i = 0; i + 1 < log.length; i++) if (len[log[i].c] && !log[i].used) len[log[i].c].push(log[i + 1].from - log[i].from);
      const sig = log.map((x) => x.c).join("");
      strat[sig] = (strat[sig] ?? 0) + 1;
    }
  }
  const dist = [0, 1, 2, 3].map((k) => (100 * stops.filter((x) => (k < 3 ? x === k : x >= 3)).length) / stops.length);
  const top = Object.entries(strat).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${Math.round((100 * v) / stops.length)}%`).join(" · ");
  console.log(`${id.padEnd(13)} ${String(laps).padStart(5)}   ${f1(mean(len.S)).padStart(6)}   ${f1(mean(len.M)).padStart(6)}   ${f1(mean(len.H)).padStart(6)}   ${mean(stops).toFixed(2).padStart(6)}   ${dist.map((x) => x.toFixed(0)).join("/").padEnd(14)}  ${top}`);
  console.log("JSON " + JSON.stringify({ id, S: len.S, M: len.M, H: len.H, stops }));
}
