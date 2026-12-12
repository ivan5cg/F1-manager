// Libres orientados a preguntas (bloque 9 de PLAN-REALISMO-EN-PISTA.md): la conclusión de una tanda sale de sus datos,
// corregidos por combustible y goma y sin las vueltas que no sirven, con su incertidumbre; sin datos, se dice qué falta.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { analyzeRun, learnFromRun, practiceProgram } from "../src/sim/strategy";
import { newWeekend, Weekend } from "../src/sim/weekend";
import type { LapInfo, Run, Session } from "../src/sim/session";
import { rubberGrip } from "../src/sim/tyres";

const s: Session = benchRace("barcelona", 9);
const car = s.cars[0];
const kgSens = s.track.ms.reduce((a, m) => a + m.dMass, 0);

/** Una tanda de mentira: 12 vueltas con degradación `deg`, gastando 1,6 kg y ganando goma en cada una. */
function tanda(deg: number, extra: (i: number, x: LapInfo) => void = () => {}): Run & { lapsData: number[]; lapsInfo: LapInfo[] } {
  const info: LapInfo[] = [];
  const g0 = rubberGrip(0.3);
  for (let i = 0; i < 12; i++) {
    const fuel = 40 - 1.6 * i, rubber = 0.3 + 0.02 * i;
    // el tiempo de verdad: base + degradación − lo que se gana por ir más ligero y con más goma
    const t = 80 + deg * i - kgSens * (40 - fuel) - s.secPerGrip * 100 * (rubberGrip(rubber) / g0 - 1);
    const x: LapInfo = { t, traffic: false, error: false, wet: false, fuel, rubber, tBulk: 70 + 6 * i };
    extra(i, x);
    info.push(x);
  }
  return { kind: "long", setId: "M1", pushLaps: 12, fuel: 40, lapsData: info.map((x) => x.t), lapsInfo: info };
}

test("la degradación sale de los datos, descontando combustible y goma", () => {
  const a = analyzeRun(s, car, tanda(0.08), "M");
  assert.equal(a.valid, 11, "la primera vuelta lanzada no cuenta (aún calienta)");
  assert.ok(Math.abs(a.deg - 0.08) < 1e-6, `degradación ${a.deg}`);
  assert.ok(a.se < 1e-6);
});

test("fuera las vueltas que no sirven, y el tráfico se mide aparte", () => {
  const a = analyzeRun(s, car, tanda(0.08, (i, x) => {
    if (i === 3 || i === 7) { x.traffic = true; x.t += 0.6; }
    if (i === 5) { x.error = true; x.t += 3; }
  }), "M");
  assert.deepEqual(a.why, { traffic: 2, error: 1, wet: 0, out: 1 });
  assert.equal(a.valid, 8);
  assert.ok(Math.abs(a.deg - 0.08) < 1e-6, "las vueltas malas no mueven la degradación");
  assert.ok(Math.abs(a.trafficCost - 0.6) < 1e-6, `con tráfico, ${a.trafficCost} s por vuelta`);
});

test("cuánto tarda en calentar: vueltas hasta la ventana", () => {
  const a = analyzeRun(s, car, tanda(0.05), "H");
  // carcasa a 70 + 6·i; el duro (óptima ~110) entra a menos de 8 °C hacia la vuelta 6
  assert.ok(a.warm >= 5 && a.warm <= 7, `vueltas ${a.warm}`);
});

test("sin vueltas limpias suficientes o con agua no hay respuesta, y se dice qué falta", () => {
  car.player = true; car.pregunta = "medio";
  car.tyres = car.e.sets.find((x) => x.c === "M")!;
  const before = car.e.knowledge.noise.M;
  const n0 = s.answers.length;
  learnFromRun(s, car, tanda(0.08, (i, x) => { if (i > 2) x.traffic = true; }));
  const r1 = s.answers[n0];
  assert.ok(r1 && !r1.ok && /hacen falta 4/.test(r1.text), r1?.text);
  assert.ok(car.e.knowledge.noise.M > before * 0.9, "la horquilla sigue ancha");
  learnFromRun(s, car, tanda(0.08, (_i, x) => { x.wet = true; }));
  const r2 = s.answers[n0 + 1];
  assert.ok(r2 && !r2.ok && /mojada/.test(r2.text), r2?.text);
  // con datos: respuesta, con la vida del medio en una horquilla, y menos error
  const b2 = car.e.knowledge.noise.M;
  learnFromRun(s, car, tanda(0.08));
  const r3 = s.answers[n0 + 2];
  assert.ok(r3 && r3.ok && r3.pregunta === "medio" && r3.lo! <= r3.life! && r3.life! <= r3.hi!, r3?.text);
  assert.ok(car.e.knowledge.noise.M < b2);
});

test("la pregunta cambia el programa: la tanda larga principal pasa a responderla", () => {
  const { def, track } = circuit("barcelona");
  const st = newWeekend(def.ronda, def, TEAMS, 11);
  for (const d of st.days) d.scenario = "seco";
  const wk = new Weekend(st, track, TEAMS, "williams");
  st.next = wk.sessions().indexOf("FP2");
  const fp2 = wk.build("FP2");
  const c = fp2.cars.find((x) => x.player)!;
  c.pregunta = "medio";
  const runs = practiceProgram(fp2, c);
  const largas = runs.filter((r) => r.kind === "long");
  assert.ok(largas.some((r) => c.e.sets.find((x) => x.id === r.setId)?.c === "M" && r.pushLaps >= 14), JSON.stringify(largas));
  c.pregunta = "duro";
  assert.ok(practiceProgram(fp2, c).some((r) => r.kind === "long" && c.e.sets.find((x) => x.id === r.setId)?.c === "H"));
});
