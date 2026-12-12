// Sonda de adelantamientos (bloque 2 de PLAN-REALISMO-EN-PISTA.md): no cambia la carrera y explica el contador.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace } from "../scripts/banco";
import type { Session, SondaEvento } from "../src/sim/session";

function correr(conSonda: boolean) {
  const s = benchRace("monaco", 45);
  const ev: SondaEvento[] = [];
  if (conSonda) s.sonda = (e) => ev.push(e);
  while (!s.finished && s.wall < 4 * 3600) s.step();
  return { s, ev };
}
const huella = (s: Session) => JSON.stringify({ r: s.results().map((r) => [r.id, r.pos, r.time, r.laps, r.status]), n: s.passCount, st: s.stats });

test("la sonda no cambia la carrera y cada pase del contador tiene su origen", () => {
  const sin = correr(false), con = correr(true);
  assert.equal(huella(con.s), huella(sin.s), "con la sonda, la carrera debe ser la misma");
  const conf = con.ev.filter((e) => e.fase === "confirma");
  assert.equal(conf.length, con.s.passCount, "un aviso de confirmación por cada pase contado");
  assert.ok(conf.length > 0);
  for (const x of conf) {
    // el último aviso de la pareja antes de confirmarlo dice de dónde viene el pase
    // (con el duelo, el pase se confirma al acabar el duelo: hasta 12 s después de comprometerse)
    const o = con.ev.filter((e) => e.t <= x.t && e.c === x.c && e.a === x.a && ["pasa", "cede", "orden", "lento", "duelo"].includes(e.fase)).pop();
    assert.ok(o, `pase sin origen en t=${x.t}`);
    assert.ok(x.t - o!.t < (o!.fase === "duelo" ? 14 : 12), `confirmado demasiado tarde (${(x.t - o!.t).toFixed(1)} s)`);
  }
  // los avisos de una maniobra con pase llevan el lado, y los de un coche lento, la causa
  for (const e of con.ev.filter((e) => e.fase === "pasa" || e.fase === "duelo")) assert.equal(typeof e.datos?.fuera, "boolean");
  for (const e of con.ev.filter((e) => e.fase === "lento")) assert.equal(typeof e.datos?.demora, "number");
});
