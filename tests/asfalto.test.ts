// Asfalto entre sesiones (bloque 7 de PLAN-REALISMO-EN-PISTA.md): la sesión siguiente del mismo día parte de cómo quedó
// la pista al cerrar la anterior (agua en la trazada y fuera, y goma), y solo evoluciona el tiempo entre las dos.
import test from "node:test";
import assert from "node:assert/strict";
import { circuit, TEAMS } from "../scripts/banco";
import { newWeekend, Weekend, stripForSave } from "../src/sim/weekend";

const { def, track } = circuit("silverstone");
const media = (a: ArrayLike<number>) => Array.from(a).reduce((x, y) => x + y, 0) / a.length;

/** Una FP3 en seco que empieza con la pista mojada (acaba de pasar un chaparrón) y dura `minutos`. */
function fp3(minutos: number) {
  // (semilla de un día seco sin chubascos sueltos: en el ~5 % de los días «Estable» cae alguno, y aquí se mide cómo se seca)
  const st = newWeekend(def.ronda, def, TEAMS, 43);
  for (const d of st.days) d.scenario = "seco";
  const wk = new Weekend(st, track, TEAMS, "-");
  st.next = wk.sessions().indexOf("FP3");
  const s = wk.build("FP3");
  s.water.fill(1.4); s.waterOff.fill(1.4);
  const t0 = s.t;
  while (!s.finished && s.t - t0 < minutos * 60) s.step();
  wk.finish(s);
  return { st, wk, s };
}

test("la sesión siguiente parte de la pista como quedó, y la huella se va con el tiempo entre las dos", () => {
  const trafico = fp3(60), corta = fp3(8);
  for (const { st, s } of [trafico, corta]) {
    const c = st.cierre!;
    assert.equal(c.kind, "FP3");
    assert.equal(c.clock, s.weather.clock);
    assert.deepEqual(c.water, Array.from(s.water));
    assert.deepEqual(c.waterOff, Array.from(s.waterOff));
  }
  // a los 5 minutos: lo que quedó, algo más seco; la interrumpida, más mojada (con tráfico se secó en la sesión)
  const k = (x: typeof trafico, dm: number) => x.wk.conditions(x.st.cierre!.day, x.st.cierre!.clock + dm);
  const a5 = k(trafico, 5), b5 = k(corta, 5);
  assert.ok(media(b5.water) > 0.2 && media(b5.water) < media(corta.st.cierre!.water), `interrumpida, +5 min: ${media(b5.water).toFixed(3)} mm`);
  assert.ok(media(a5.water) < media(b5.water));
  assert.ok(b5.waterOff && media(b5.waterOff) >= media(b5.water) - 1e-9, "fuera de la trazada no está más seco que en ella");
  // con tráfico se pone más goma
  assert.ok(trafico.st.cierre!.rubber > corta.st.cierre!.rubber);
  // en seco, a la clasificación (tres horas y media después) ya no queda agua en ninguna de las dos
  const q = trafico.wk.when("Q");
  assert.ok(media(trafico.wk.conditions(q.day, q.clock).water) < 1e-3);
  assert.ok(media(corta.wk.conditions(q.day, q.clock).water) < 1e-3);
});

test("consultarla dos veces, o tras guardar y cargar, da lo mismo; sin cierre, el cálculo de antes", () => {
  const { st, wk } = fp3(8);
  const c = st.cierre!, when = c.clock + 10;
  const a = wk.conditions(c.day, when), b = wk.conditions(c.day, when);
  assert.deepEqual(a.water, b.water);
  assert.deepEqual(a.waterOff, b.waterOff);
  assert.deepEqual(st.cierre!.water, c.water, "la consulta no cambia el cierre");
  const cargado = new Weekend(JSON.parse(JSON.stringify(stripForSave(st))), track, TEAMS, "-");
  assert.deepEqual(cargado.conditions(c.day, when).water, a.water);
  assert.deepEqual(cargado.conditions(c.day, when).waterOff, a.waterOff);
  // un fin de semana guardado antes de esto (sin cierre): el agua del tiempo del día, sin la de fuera de la trazada
  const viejo = JSON.parse(JSON.stringify(stripForSave(st)));
  delete viejo.cierre;
  const v = new Weekend(viejo, track, TEAMS, "-").conditions(c.day, when);
  assert.equal(v.waterOff, undefined);
  assert.equal(media(v.water), 0, "en seco y sin el chaparrón de la FP3, la pista seca");
  // otro día: tampoco cuenta el cierre
  const r = wk.when("RACE");
  assert.ok(r.day !== c.day);
  assert.equal(wk.conditions(r.day, r.clock).waterOff, undefined);
});
