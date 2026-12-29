// Órdenes de carrera del jugador: gomas detrás del coche de seguridad, parada programada y retirar el coche.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import type { Car, Session } from "../src/sim/session";
import { paradaSegunPista, tandasPendientes } from "../src/sim/pitwall";

/** Carrera en marcha con un coche llevado por el jugador, en verde. */
function lista(vuelta = 8, id = "silverstone"): { s: Session; c: Car } {
  const s = benchRace(id, 5);
  while (s.leaderLap < vuelta || s.flag !== "green") s.step();
  const c = s.order().filter((x) => x.loc === "track" && !x.fault && !x.pitRequest && x.wing === 0)[4];
  c.player = true;
  c.moral = 90;
  return { s, c };
}
const hasta = (s: Session, fin: () => boolean, max = 1500) => { const t0 = s.t; while (!fin() && s.t - t0 < max) s.step(); return fin(); };

test("detrás del coche de seguridad: calentar da más temperatura y gasta más; cuidar, al revés", () => {
  const corre = (orden: "warm" | "care" | undefined) => {
    const { s, c } = lista();
    const w0 = c.tyres!.R.wear;
    s.deploy("sc", "prueba", 0.8, 150);
    c.scTyres = orden;
    assert.ok(hasta(s, () => s.flag === "sc_in"));
    assert.ok(hasta(s, () => s.scGo?.t != null));
    return { t: c.tyres!.F.tBulk, w: c.tyres!.R.wear - w0, s, c };
  };
  const cal = corre("warm"), cui = corre("care"), auto = corre(undefined);
  assert.ok(cal.t > cui.t + 15, `calentando ${cal.t.toFixed(0)}°, cuidando ${cui.t.toFixed(0)}°`);
  assert.ok(cal.w > cui.w * 1.2, "calentar gasta más");
  assert.ok(auto.t > cui.t + 12 && auto.w < cal.w, "en automático, calientes con menos desgaste");
  // con la verde, la orden se borra
  assert.ok(hasta(cal.s, () => cal.s.flag === "green"));
  assert.equal(cal.c.scTyres, undefined);
  assert.equal(cal.s.scWarming(cal.c), false);
});

test("parada programada: para sola en su vuelta y el plan queda cuadrado", () => {
  const { s, c } = lista();
  const set = s.bestSetFor(c, "H")!, stops = c.stops, lap = s.lapsDone(c) + 4;
  assert.equal(s.programStop(c, lap, set), lap);
  assert.equal(c.plan.stints[c.stops].endLap, lap);
  assert.equal(c.plan.stints[c.stops + 1].c, "H");
  assert.equal(c.plan.stints[c.plan.stints.length - 1].endLap, s.laps);
  assert.ok(c.plan.stints.every((x, i, a) => i === 0 || x.endLap > a[i - 1].endLap), JSON.stringify(c.plan.stints));
  // moverla una vuelta
  s.programStop(c, lap + 1, set);
  assert.ok(hasta(s, () => c.stops > stops), "para");
  assert.equal(c.lastPitLap, lap + 1);
  assert.equal(c.tyres!.id, set.id);
  assert.equal(c.pitAt, undefined);
});

test("parada programada: no se sale de la carrera y se anula si la pista ya no está para esas gomas", () => {
  const { s, c } = lista();
  const set = s.bestSetFor(c, "H")!;
  assert.equal(s.programStop(c, 999, set), s.laps - 1);
  assert.equal(s.programStop(c, 0, set), s.lapsDone(c) + 1);
  const lap = s.programStop(c, s.lapsDone(c) + 2, set), stops = c.stops;
  assert.ok(hasta(s, () => {
    s.water.fill(1.2);
    return c.pitAt === undefined;
  }));
  assert.equal(c.pitRequest ?? null, null);
  assert.equal(c.stops, stops);
  assert.ok(s.lapsDone(c) + 1 >= lap);
});

test("retirar el coche: abandona al llegar a boxes, sin neutralizar, y salva el motor averiado", () => {
  const { s, c } = lista();
  c.fault = { what: "motor", pu: true, lvl: 0.5, warned: 1 } as Car["fault"];
  c.retiring = true;
  const lap = s.lapsDone(c), nota = s.flagLog.length;
  (s as unknown as { checkReliability: () => void }).checkReliability = () => {}; // que no se rompa antes, ni él ni los demás
  assert.ok(hasta(s, () => c.loc === "out", 300));
  assert.ok(s.lapsDone(c) <= lap + 1);
  assert.match(c.retireReason!, /decisión del equipo/);
  assert.ok(!c.puBroken, "la unidad de potencia se salva");
  assert.ok(!s.flagLog.slice(nota).some((x) => x.cause.includes(c.d.abrev)), "no deja el coche en la pista");
});

test("anular la retirada a tiempo: sigue en carrera", () => {
  const { s, c } = lista();
  c.retiring = true;
  for (let i = 0; i < 20; i++) s.step();
  c.retiring = undefined;
  const lap = s.lapsDone(c);
  assert.ok(hasta(s, () => s.lapsDone(c) >= lap + 2));
  assert.equal(c.loc, "track");
});

test("con intermedios, el plan de seco deja de contar; al volver a slicks se rehace", () => {
  const { s, c } = lista();
  assert.ok(c.plan.stints.length > c.stops + 1, "tenía una parada en el plan");
  assert.equal(paradaSegunPista(s, c), false);
  assert.deepEqual(tandasPendientes(s, c), c.plan.stints.slice(c.stops));
  const para = (comp: "I" | "S") => {
    const n = c.stops;
    c.pitRequest = s.bestSetFor(c, comp)!.id;
    assert.ok(hasta(s, () => c.stops > n && c.loc === "track"), `para a ${comp}`);
  };
  para("I");
  assert.equal(paradaSegunPista(s, c), true);
  assert.deepEqual(tandasPendientes(s, c), [{ c: "I", endLap: s.laps }]);
  // una parada programada por el jugador sí se enseña
  const lap = s.programStop(c, s.lapsDone(c) + 5, s.bestSetFor(c, "S")!);
  assert.deepEqual(tandasPendientes(s, c), [{ c: "I", endLap: lap }, { c: "S", endLap: s.laps }]);
  c.pitAt = undefined;
  para("S");
  assert.equal(paradaSegunPista(s, c), false);
  const t = tandasPendientes(s, c);
  assert.equal(t[0].c, "S");
  assert.equal(t[t.length - 1].endLap, s.laps);
});
