// Diagnóstico: blandos nuevos de cada piloto al empezar cada parte de la clasificación, cuántos hacen peor tiempo
// en Q3 que en Q2 y cuántos de los 10 coches más rápidos caen antes de Q3 (solo fines de semana sin sprint).
// npx tsx scripts/diag-neumaticos-q.ts [circuito,circuito] [semillas]
import { readFileSync } from "fs";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { TeamDef } from "../src/sim/session";
const ids = (process.argv[2] ?? "silverstone,bahrein,monza,hungria").split(",");
const nSeeds = Number(process.argv[3] ?? 4);
const teams = JSON.parse(readFileSync("data/equipos-2026.json", "utf8")).equipos as TeamDef[];
const hist: Record<string, Record<number, number>> = {};
let q3worse = 0, q3n = 0, q1top = 0, notQ3top = 0;
for (const id of ids) for (let seed = 1; seed <= nSeeds; seed++) {
  const def = JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8"));
  const st = newWeekend(def.ronda, def, teams, seed);
  if (st.sprint) continue;
  const wk = new Weekend(st, buildTrack(def), teams, "-");
  for (let k = wk.nextKind(); k; k = wk.nextKind()) {
    const s = wk.build(k);
    let lastPart = -1;
    let wet = false;
    const snap = () => {
      const name = s.parts[s.part]?.name;
      for (const c of s.cars) {
        if (c.eliminated) continue;
        const fresh = c.e.sets.filter((x) => x.c === "S" && x.laps === 0 && !x.returned).length;
        (hist[`${name} al empezar`] ??= {})[fresh] = (hist[`${name} al empezar`][fresh] ?? 0) + 1;
      }
    };
    while (!s.finished && s.wall < 4 * 3600) {
      if (k === "Q" && s.part !== lastPart) { lastPart = s.part; snap(); }
      if (s.avgWater() > 0.05) wet = true;
      s.step();
    }
    if (k === "Q" && !wet) {
      const byPace = [...s.cars].sort((a, b) => b.pace - a.pace);
      for (const r of s.results()) { const rank = byPace.findIndex((c) => c.id === r.id); if (rank < 10 && r.part === "Q1") q1top++; if (rank < 10 && r.part !== "Q3") notQ3top++; }
      for (const c of s.cars) {
        const b3 = c.bestByPart[2], b2 = c.bestByPart[1];
        if (b3 !== undefined && isFinite(b3)) { q3n++; if (b2 !== undefined && b3 > b2) q3worse++; }
      }
    }
    wk.finish(s);
  }
}
for (const [k, v] of Object.entries(hist)) console.log(k.padEnd(16), Object.entries(v).map(([n, c]) => `${n} nuevos: ${c}`).join(" · "));
console.log(`Q3 en seco: ${q3worse}/${q3n} pilotos hacen peor tiempo que en Q2`);
console.log(`De los 10 coches más rápidos: ${q1top} caen en Q1 y ${notQ3top} no llegan a Q3`);
