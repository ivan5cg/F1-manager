// El dinero de los equipos (src/sim/economia.ts): sale de la pista, con las mismas reglas para todos, y cambia lo que
// rinde cada mejora. Y la única decisión de desarrollo: en qué se trabaja.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ResultRow } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";
import { DANOS, FOCOS, MULT_MAX, MULT_MIN, cuentas, desvioDinero, focoEn, mediaCarrera, multDinero, nuevaEco, type Foco } from "../src/sim/economia";
import { aeroPkgCount, conDinero, devGains, devLeft, makeAeroPkg, newAeroPlan, newDev, orderPart } from "../src/sim/development";
import { BASE_TEAMS, CALENDARS, cuentasDe, ensureAeroPkgs, gridOf, iniciarDesarrollo, tuDinero, useSeason } from "../src/ui/data";
import { aplicarPatrocinio } from "../src/sim/patrocinio";

const EQ = Array.from({ length: 11 }, (_, i) => `e${i}`);
const ASIENTOS = EQ.flatMap((e) => [e, e]);
/** Una carrera en el orden esperado, con algunos asientos movidos o fuera. */
const carrera = (orden: number[], fuera: Record<number, string> = {}): ResultRow[] =>
  [...orden.filter((id) => !fuera[id]), ...orden.filter((id) => fuera[id])].map((id) => ({ id, status: fuera[id] ? "out" : "fin", reason: fuera[id] })) as unknown as ResultRow[];
const NORMAL = Array.from({ length: 22 }, (_, i) => i);
const mult = (rs: ResultRow[][], e: string) => multDinero(desvioDinero(cuentas(rs, ASIENTOS, EQ, 24), e, 0, rs.length, 24));

test("acabar donde se espera del coche deja el desarrollo en lo normal, sea grande o pequeño", () => {
  assert.ok(Math.abs(mult([carrera(NORMAL)], "e5") - 1) < 0.05);
  // (al mejor se le esperan un 3.º y un 4.º de media, no el doblete siempre; al peor, tampoco los dos últimos puestos)
  assert.ok(Math.abs(mult([carrera([2, 3, 0, 1, ...NORMAL.slice(4)])], "e0") - 1) < 0.12);
  assert.ok(Math.abs(mult([carrera([...NORMAL.slice(0, 18), 20, 21, 18, 19])], "e10") - 1) < 0.12);
  // la media de la parrilla no se mueve: el dinero reparte, no acelera a todos
  const libro = cuentas([carrera([...NORMAL].reverse(), { 4: "accidente" })], ASIENTOS, EQ, 24);
  assert.ok(Math.abs(EQ.reduce((a, e) => a + desvioDinero(libro, e, 0, 1, 24), 0)) < 1e-9);
});

test("un equipo pequeño que supera lo esperado desarrolla más; el grande que falla, menos", () => {
  const sorpresa = [0, 1, 2, 3, 20, 21, ...NORMAL.slice(4, 20)];
  assert.ok(mult([carrera(sorpresa)], "e10") > 1.3);
  const batacazo = [...NORMAL.slice(2), 0, 1];
  assert.ok(mult([carrera(batacazo)], "e0") < 0.8);
  assert.ok(MULT_MIN > 0 && mult([carrera(batacazo, { 0: "accidente", 1: "accidente" })], "e0") >= MULT_MIN && mult([carrera(sorpresa)], "e10") <= MULT_MAX);
});

test("romper el coche se paga; una avería, no", () => {
  const de = (why: string) => cuentas([carrera(NORMAL, { 8: why })], ASIENTOS, EQ, 24).get("e4")![0].danos;
  assert.equal(de("accidente"), Math.round(DANOS.accidente * mediaCarrera(24) * 100) / 100);
  assert.ok(de("daños tras el toque") > 0 && de("daños tras el toque") < de("accidente"));
  assert.equal(de("avería (motor)"), 0);
});

test("la única decisión: cada opción da algo que las otras no", () => {
  const base = makeAeroPkg(newAeroPlan(40), 0, 24, 5, 95)!;
  const p = Object.fromEntries((Object.keys(FOCOS) as Foco[]).map((f) => [f, conDinero(base, 24, f, 1)]));
  assert.ok(p.coche.expect > p.fiab.expect && p.fiab.expect > p.futuro.expect);
  assert.ok(p.fiab.fiab! > 3 * p.coche.fiab!);
  assert.ok(p.futuro.futuro! > 0 && !p.coche.futuro);
  // lo que ya no da ahora se compensa con creces en invierno, pero poco
  const luego = p.futuro.expect + p.futuro.futuro!;
  assert.ok(luego > p.coche.expect && luego < 1.3 * p.coche.expect);
  assert.ok(Math.abs(conDinero(base, 24, "coche", 1.5).real - 1.5 * p.coche.real) < 1e-9);
  assert.equal(focoEn(nuevaEco(), 3), "coche");
  assert.equal(focoEn({ ...nuevaEco(), foco: { 1: "fiab" } }, 3), "fiab");
});

const temporada = (extra: Partial<SeasonState> = {}): SeasonState =>
  ({ v: 1, playerTeam: "haas", seed: 11, round: 0, weekend: null, rounds: [], calendar: [...CALENDARS.completa.ids], ...extra }) as SeasonState;
const corre = (s: SeasonState, n: number, delante: boolean) => {
  const mios = BASE_TEAMS.flatMap((t) => t.pilotos.map(() => t.id)).map((id, i) => ({ id, i })).filter((x) => x.id === s.playerTeam).map((x) => x.i);
  const resto = NORMAL.filter((i) => !mios.includes(i));
  for (let k = 0; k < n; k++) { s.rounds.push({ round: s.round + 1, circuitId: "monza", race: carrera(delante ? [...mios, ...resto] : [...resto, ...mios]) } as any); s.round++; }
};

test("en la temporada: mejores carreras, mejora mayor; y lo que se elige llega al coche", () => {
  const real = (delante: boolean, foco: Foco) => {
    const s = temporada();
    iniciarDesarrollo(s); useSeason(s);
    s.dev!.eco!.foco[0] = foco;
    corre(s, 4, delante);
    assert.ok(ensureAeroPkgs(s));
    return s.dev!.aero!.pkgs[0];
  };
  assert.ok(real(true, "coche").expect > 1.4 * real(false, "coche").expect);
  assert.ok(real(true, "fiab").fiab! > real(true, "coche").fiab!);
  assert.deepEqual(real(true, "coche"), real(true, "coche"), "mismos resultados, misma mejora");
  useSeason(null);
});

test("los rivales, con las mismas reglas: romper coches les frena", () => {
  const agarre = (roto: boolean) => {
    const s = temporada();
    iniciarDesarrollo(s); useSeason(s);
    for (let k = 0; k < 23; k++) { s.rounds.push({ round: k + 1, circuitId: "monza", race: carrera(NORMAL, roto ? { 0: "accidente", 1: "accidente" } : {}) } as any); s.round++; }
    const id = BASE_TEAMS[0].id, t = gridOf(s, 23).teams.find((x) => x.id === id)!;
    useSeason(null);
    return t.agarre;
  };
  assert.ok(agarre(true) < agarre(false));
});

test("un fichaje caro se paga con mejoras más pequeñas, poco a poco", () => {
  const s = temporada({ devBonus: -12 });
  iniciarDesarrollo(s); useSeason(s);
  const { rinde, parteSaldo } = tuDinero(s, 0);
  assert.ok(rinde < 1 && parteSaldo < 0 && parteSaldo > -12);
  assert.ok(devLeft(s.dev!) === 8, "lo que aún se puede adelantar para fichajes");
  useSeason(null);
});

test("la imagen del equipo se cobra en la carrera que se acaba de correr", () => {
  const s = temporada();
  iniciarDesarrollo(s); useSeason(s);
  s.paddock = { repPrensa: 100 } as any;
  corre(s, 1, true);
  const x = aplicarPatrocinio(s, 24);
  assert.ok(x > 0);
  assert.equal(cuentasDe(s).get("haas")![0].imagen, x);
  useSeason(null);
});

test("una partida empezada con el presupuesto fijo sigue: conserva sus piezas y no rehace lo ya corrido", () => {
  const s = temporada();
  s.dev = newDev(null);
  s.dev.aero = newAeroPlan(40);
  orderPart(s.dev, "motor", 2, 0, 11);
  corre(s, 6, true);
  useSeason(s);
  assert.equal(s.dev!.eco!.desde, 6);
  assert.ok(Math.abs(s.dev!.eco!.saldo) <= 15);
  assert.ok(devGains(s.dev, 6, false).motor > 0, "la pieza pedida sigue en el coche");
  ensureAeroPkgs(s);
  assert.ok(s.dev!.aero!.pkgs.every((p) => p.ready >= 6), "no aparecen de golpe las mejoras de antes");
  const saldo = s.dev!.eco!.saldo;
  useSeason(s);
  assert.equal(s.dev!.eco!.saldo, saldo, "solo se pasa una vez");
  assert.equal(aeroPkgCount(24), 5);
  useSeason(null);
});
