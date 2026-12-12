// Duelo en tres zonas (bloque 3 de PLAN-REALISMO-EN-PISTA.md): el mapa de curvas, que sin el duelo no cambia nada y
// que con él la carrera se repite igual con la misma semilla.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace, circuit } from "../scripts/banco";
import type { Session } from "../src/sim/session";

const curva = (id: string, vertice: number) => circuit(id).track.curvas.find((c) => Math.abs(c.vertice - vertice) < 30);

test("las curvas de las tres zonas: frenada, vértice y lado de dentro", () => {
  const sd = curva("monaco", 243)!;
  assert.ok(sd, "Santa Devota");
  assert.ok(Math.abs(sd.frena - 150) < 15 && sd.interior === 1 && sd.r < 40, `Santa Devota: ${JSON.stringify(sd)}`);
  // primera variante de Monza: se frena desde el final de la recta (no desde la mitad de la chicane) y el primer
  // vértice, el que decide quién va por dentro, es a derechas
  const v1 = curva("monza", 975)!;
  assert.ok(v1 && v1.frena > 700 && v1.frena < 850 && v1.interior === 1, `variante: ${JSON.stringify(v1)}`);
  // Brooklands (izquierda) y, justo detrás, Luffield (derecha)
  const tr = circuit("silverstone").track;
  const bk = tr.curvas.findIndex((c) => Math.abs(c.vertice - 2007) < 30);
  assert.ok(bk >= 0 && tr.curvas[bk].frena < 1900 && tr.curvas[bk].interior === -1, "Brooklands");
  const lf = tr.curvas[bk + 1];
  assert.ok(lf.interior === 1 && lf.frena - tr.curvas[bk].salida < 250, `Luffield: ${JSON.stringify(lf)}`);
  // ninguna frenada repetida
  for (const id of ["monaco", "monza", "silverstone"]) {
    const fr = circuit(id).track.curvas.map((c) => Math.round(c.frena));
    assert.equal(new Set(fr).size, fr.length, `${id}: frenadas repetidas`);
  }
});

const huella = (s: Session) => JSON.stringify({ r: s.results().map((r) => [r.id, r.pos, r.time, r.laps, r.status]), n: s.passCount, st: s.stats });
function correr(duelo: boolean, vueltas: number) {
  const s = benchRace("silverstone", 42);
  s.duelo = duelo;
  while (!s.finished && s.leaderLap < vueltas) s.step();
  return s;
}

test("con el duelo, misma semilla, misma carrera; y hay duelos que acaban en pase", () => {
  const a = correr(true, 12), b = correr(true, 12);
  assert.equal(huella(a), huella(b));
  assert.ok(a.stats.duelo > 0, "algún duelo");
  assert.ok(a.stats.dueloPase > 0 && a.stats.dueloPase <= a.stats.duelo, "algún duelo con pase");
  // sin el duelo no se decide nada antes de las frenadas
  const c = correr(false, 4);
  assert.equal(c.stats.duelo + c.stats.dueloEspera, 0);
});

test("el muro, con el duelo: la previsión de adelantar mira dónde llegaría metido y sube con la ventaja", () => {
  const s = benchRace("monza", 7);
  while (s.leaderLap < 5 || s.flag !== "green") s.step();
  const ord = s.order().filter((c) => c.loc === "track");
  const [a, c] = [ord[3], ord[4]];
  const o = s.passOutlook(c, a)!;
  assert.ok(o.vertice !== undefined && o.p >= 0 && o.p <= 1, JSON.stringify(o));
  // con las gomas del de delante gastadas, más ventaja y más probabilidad
  const w = a.tyres!.F.wear, wr = a.tyres!.R.wear;
  a.tyres!.F.wear = a.tyres!.R.wear = Math.min(0.9, w + 0.5);
  const o2 = s.passOutlook(c, a)!;
  a.tyres!.F.wear = w; a.tyres!.R.wear = wr;
  assert.ok(o2.adv > o.adv && o2.p >= o.p, `${o.p.toFixed(3)} → ${o2.p.toFixed(3)}`);
  // sin el duelo, la de antes (sin curva)
  s.duelo = false;
  assert.equal(s.passOutlook(c, a)!.vertice, undefined);
  s.duelo = true;
  // no cambia nada de la carrera
  const h = JSON.stringify(s.cars.map((x) => [x.s, x.v, x.followGap]));
  s.passOutlook(c, a);
  assert.equal(JSON.stringify(s.cars.map((x) => [x.s, x.v, x.followGap])), h);
});
