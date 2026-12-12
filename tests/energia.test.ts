// Energía en ataque y defensa (bloque 6 de PLAN-REALISMO-EN-PISTA.md): las cuentas de la batería cuadran (carga inicial
// + recuperado − entregado = carga final) con la batería casi vacía, casi llena y detrás del coche de seguridad, y se
// conservan al guardar y cargar.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { SOC_MAX, type Car, type Session } from "../src/sim/session";
import { newWeekend, Weekend } from "../src/sim/weekend";
import { parseSnapshot, snapshotSession } from "../src/sim/snapshot";

const descuadre = (c: Car) => (c.ersSoc0 ?? c.soc) + (c.ersRec ?? 0) - (c.ersDep ?? 0) - c.soc;
const cuadra = (s: Session, que: string) => {
  for (const c of s.cars) assert.ok(Math.abs(descuadre(c)) < 1e-9, `${que}: ${c.d.abrev} descuadra ${descuadre(c)} MJ`);
};
function lista(): Session {
  const s = benchRace("monza", 7);
  while (s.leaderLap < 3 || s.flag !== "green") s.step();
  return s;
}

test("batería casi vacía y casi llena: lo que no cabe se pierde y lo que no hay no se entrega", () => {
  const s = lista();
  const [vacia, llena] = s.cars.filter((c) => c.loc === "track");
  for (const c of [vacia, llena]) { c.ersSoc0 = undefined; c.player = true; c.autoErs = false; }
  vacia.soc = 0.05; vacia.ers = 3;
  llena.soc = SOC_MAX - 0.05; llena.ers = 0;
  const t0 = s.t;
  while (s.t - t0 < 60) s.step();
  cuadra(s, "un minuto después");
  assert.ok(vacia.soc >= 0 && llena.soc <= SOC_MAX);
  assert.ok((llena.ersLost ?? 0) > 0, "con la batería llena se pierde lo recuperado de más");
  // la vacía, en Adelantar, no entrega más de lo que ha recuperado
  assert.ok((vacia.ersDep ?? 0) <= (vacia.ersRec ?? 0) + 0.05 + 1e-9);
});

test("detrás del coche de seguridad: recarga y las cuentas cuadran", () => {
  const s = lista();
  const c = s.cars.find((x) => x.loc === "track")!;
  const soc0 = c.soc;
  s.deploy("sc", "prueba");
  const t0 = s.t;
  while (s.t - t0 < 40 && s.flag !== "green") s.step();
  cuadra(s, "con el coche de seguridad");
  assert.ok(c.soc >= Math.min(SOC_MAX, soc0) - 1e-9 || c.soc === SOC_MAX, "no gasta detrás del coche de seguridad");
});

test("una carrera entera: las cuentas cuadran en todos los coches", () => {
  const s = benchRace("silverstone", 3);
  while (!s.finished && s.wall < 4 * 3600) s.step();
  cuadra(s, "al final");
  const enPista = s.cars.filter((c) => (c.ersRec ?? 0) > 0);
  assert.ok(enPista.length > 10);
});

test("al guardar y cargar, la batería y sus cuentas se conservan", () => {
  const { def, track } = circuit("monza");
  const estado = newWeekend(def.ronda, def, TEAMS, 42);
  const finde = new Weekend(estado, track, TEAMS, "-");
  const original = finde.build("RACE");
  while (original.leaderLap < 3) original.step();
  const snap = parseSnapshot(snapshotSession(original, estado))!;
  const copia = new Weekend(snap.weekend, track, TEAMS, "-").restore(snap);
  for (const c of original.cars) {
    const k = copia.carById(c.id);
    assert.equal(k.soc, c.soc);
    assert.equal(k.ersRec, c.ersRec);
    assert.equal(k.ersDep, c.ersDep);
    assert.equal(k.ersSoc0, c.ersSoc0);
  }
  for (const s of [original, copia]) { const t0 = s.t; while (s.t - t0 < 30) s.step(); }
  cuadra(copia, "tras cargar");
  for (const c of original.cars) assert.equal(copia.carById(c.id).soc, c.soc, `${c.d.abrev}: la batería sigue igual que sin guardar`);
});

test("el ingeniero explica qué se pierde con una orden de atacar", () => {
  const s = lista();
  const c = s.cars.find((x) => x.loc === "track")!;
  c.player = true; c.autoErs = false; c.soc = 1.5; c.ers = 3;
  const antes = s.events.length;
  s.ersOrder(c);
  const msg = s.events.slice(antes).find((e) => e.kind === "radio");
  assert.ok(msg && /MJ por vuelta/.test(msg.text) && /sin batería/.test(msg.text), msg?.text);
  const o = s.ersOutlook(c);
  assert.ok(o.net < 0 && o.laps > 0 && o.laps < 5);
});
