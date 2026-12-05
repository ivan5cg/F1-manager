// Vida de cada compuesto en cada circuito: vueltas hasta llegar al precipicio, con el modelo de neumáticos de la
// carrera (el mismo perfil que usa la IA, con el desgaste real del fin de semana y un coche medio), a ritmo normal y en
// seco. Sirve para calibrar el desgaste (DESGASTE_2027) contra las vidas objetivo.
//   npx tsx scripts/vida.ts [circuito ...] [--semilla=1]
import { readdirSync } from "fs";
import { benchRace } from "./banco";
import { stintProfile } from "../src/sim/strategy";
import { COMPOUNDS, DRY } from "../src/sim/tyres";

const args = process.argv.slice(2);
const seed = Number(args.find((a) => a.startsWith("--semilla="))?.split("=")[1] ?? 1);
let ids = args.filter((a) => !a.startsWith("--"));
if (!ids.length) ids = readdirSync("data/circuitos").filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""));
const tot: Record<string, number[]> = { S: [], M: [], H: [] };
console.log("circuito       abr  gama        asfalto   S    M    H   S/H");
for (const id of ids) {
  const s = benchRace(id, seed, true, false);
  // el coche que menos se aparta de la media en desgaste, con lo que de verdad gasta este fin de semana
  const car = [...s.cars].sort((a, b) => Math.abs(a.wearMult - 1) - Math.abs(b.wearMult - 1))[0];
  const k = { ...car.e.knowledge, profile: {}, hidden: { ...s.hidden, wearMult: { ...s.hidden.wearMult, S: 1, M: 1, H: 1 } } };
  const life: Record<string, number> = {};
  for (const c of DRY) {
    const p = stintProfile(s, car, k as any, c);
    const i = p.wear.findIndex((w) => w >= COMPOUNDS[c].cliff);
    life[c] = i < 0 ? 70 : i;
    tot[c].push(life[c]);
  }
  const gama = DRY.map((c) => COMPOUNDS[c].pirelli ?? "-").reverse().join("-");
  console.log(`${id.padEnd(13)} ${String(s.track.abrasiveness).padEnd(4)} ${gama.padEnd(11)} ${s.weather.trackT.toFixed(0).padStart(4)}°  ${String(life.S).padStart(4)} ${String(life.M).padStart(4)} ${String(life.H).padStart(4)}  ${(life.H / life.S).toFixed(2)}`);
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
console.log(`\nmedia  S ${mean(tot.S).toFixed(1)}  M ${mean(tot.M).toFixed(1)}  H ${mean(tot.H).toFixed(1)}  · mediana S ${med(tot.S)} M ${med(tot.M)} H ${med(tot.H)} · H/S ${(mean(tot.H) / mean(tot.S)).toFixed(2)}`);
