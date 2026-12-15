// Auditoría meteorológica: ¿se comporta la lluvia como lo haría de verdad? Juega días de cada tipo en un circuito y mide:
// - tormentas (núcleos de más de 15 mm/h) en el radar por la tarde, por tipo de día: en llovizna o bajo un frente
//   cálido no debería haber ninguna;
// - el paso de los frentes por el circuito: cuánto llueve, cuánto y cómo (de golpe o poco a poco), y qué cambia al pasar
//   (temperatura del aire, giro del viento en superficie, rachas, nubes);
// - de dónde llegan los frentes (debería ser del viento dominante del lugar).
//   npx tsx scripts/auditoria/meteo.ts [circuito=silverstone] [días=150]
import { readFileSync } from "fs";
import { Rng } from "../../src/sim/rng";
import { createDayWeather, stepWeather, rainAt, cellRain, windNow, Scenario, Cell } from "../../src/sim/weather";

const [cid = "silverstone", nS = "150"] = process.argv.slice(2);
const N = Number(nS);
const clima = JSON.parse(readFileSync(`data/circuitos/${cid}.json`, "utf8")).clima;
const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))] : NaN);
const f1 = (x: number) => x.toFixed(1);
/** Lluvia máxima en el núcleo de una célula (muestrea su interior). */
const core = (c: Cell) => { let m = 0; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) m = Math.max(m, cellRain(c, c.x + i * c.sigma * 0.25, c.y + j * c.sigma * 0.25)); return m; };
/** De dónde viene (grados, rosa de los vientos) un viento que sopla hacia el ángulo a (rad, matemático). */
const fromDeg = (a: number) => ((((-90 - (a * 180) / Math.PI) % 360) + 720) % 360);

console.log(`${cid}: viento dominante ${clima.vientoDominante ?? "—"}° ± ${clima.vientoDispersion ?? "—"}°, pequeños ${clima.pequenas}, tardes ${clima.tardeConvectiva}`);
console.log("\nTormentas en el radar (núcleos > 15 mm/h a menos de 40 km), de 12 a 18 h:");
for (const sc of ["seco", "chubascos", "llovizna", "frente"] as Scenario[]) {
  const by: Record<string, { n: number; storm: number; near: number }> = {};
  for (let s = 0; s < N; s++) {
    const w = createDayWeather(new Rng(100 + s), clima, sc, 0, 9 * 60);
    const k = sc === "frente" ? `frente ${w.frontKind}` : sc;
    let storm = false, near = false;
    // bajo el frente cálido, solo mientras llueve el escudo (antes de que pase)
    while (w.clock < 18 * 60) {
      stepWeather(w, 1);
      if (w.clock < 12 * 60 || w.clock % 10) continue;
      if (sc === "frente" && w.frontKind === "calido" && w.frontPassed) continue;
      for (const c of w.cells) if (Math.hypot(c.x, c.y) < 40 && core(c) > 15) { storm = true; if (Math.hypot(c.x, c.y) < 15) near = true; }
    }
    const b = (by[k] ??= { n: 0, storm: 0, near: 0 });
    b.n++; if (storm) b.storm++; if (near) b.near++;
  }
  for (const [k, b] of Object.entries(by)) console.log(`  ${k.padEnd(14)} ${b.n} días: con tormentas ${f1((100 * b.storm) / b.n)} %, a menos de 15 km ${f1((100 * b.near) / b.n)} %`);
}

console.log("\nPaso de los frentes por el circuito (de 6 h antes a 4 h después):");
for (const kind of ["frio", "calido"]) {
  const dur: number[] = [], onset: number[] = [], peak: number[] = [], dT: number[] = [], turn: number[] = [], gust: number[] = [], cloud: number[] = [], from: number[] = [];
  let tries = 0;
  for (let s = 0; dur.length < N && tries < N * 4; s++, tries++) {
    const w = createDayWeather(new Rng(5000 + s), clima, "frente", 0, 9 * 60);
    // (los que pasan antes de las 10 h no tienen la hora de antes que se compara)
    if (w.frontKind !== kind || w.frontAt < 10 * 60 || w.frontAt > 20 * 60) continue;
    from.push(fromDeg(w.windDir));
    let wet = 0, first = NaN, pk = 0, t0 = NaN, d0 = NaN, g0 = NaN, gMax = 0, c1 = NaN;
    while (w.clock < w.frontAt + 240) {
      stepWeather(w, 1);
      const r = rainAt(w, 0, 0);
      if (w.clock >= w.frontAt - 360) { if (r > 0.3) { wet++; if (isNaN(first)) first = w.clock; } pk = Math.max(pk, r); }
      if (Math.abs(w.clock - (w.frontAt - 60)) < 0.5) { t0 = w.airT; d0 = windNow(w).dir; g0 = windNow(w).speed; }
      if (w.clock > w.frontAt && w.clock < w.frontAt + 60) gMax = Math.max(gMax, w.surfaceWind + (w.gustBoost ?? 0));
    }
    c1 = w.baseCloud;
    dur.push(wet); peak.push(pk); onset.push(isNaN(first) ? NaN : w.frontAt - first);
    dT.push(w.airT - t0); cloud.push(c1);
    let dd = ((windNow(w).dir - d0) * 180) / Math.PI; dd = ((dd + 540) % 360) - 180; turn.push(dd);
    gust.push(gMax - g0);
  }
  console.log(`  frente ${kind} (${dur.length} días):`);
  console.log(`    llueve ${q(dur, 0.5)} min (p10 ${q(dur, 0.1)}, p90 ${q(dur, 0.9)}); empieza ${f1(q(onset.filter((x) => !isNaN(x)), 0.5) / 60)} h antes de que pase; máximo ${f1(q(peak, 0.5))} mm/h (p90 ${f1(q(peak, 0.9))})`);
  console.log(`    de 1 h antes a 4 h después: aire ${f1(q(dT, 0.5))} °C, el viento gira ${f1(q(turn, 0.5))}° (negativo: a la derecha), rachas +${f1(q(gust, 0.5))} km/h al pasar, nubes ${f1(q(cloud, 0.5))}`);
  console.log(`    llega del ${f1(q(from, 0.5))}° (mediana; p10 ${f1(q(from, 0.1))}°, p90 ${f1(q(from, 0.9))}°)`);
}
