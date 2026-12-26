// Fase 2 (toques y daños): daño al defensor en toques de alerón, carambolas en vuelta 1, pinchazos por restos e instantáneas.
import test from "node:test";
import assert from "node:assert/strict";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { snapshotSession, parseSnapshot } from "../src/sim/snapshot";
import { newWeekend, Weekend } from "../src/sim/weekend";
import type { Car, Session } from "../src/sim/session";

type Priv = {
  contact: (c: Car, a: Car, sev?: number, byDef?: boolean) => void;
  incident: (c: Car, why: string, severity: number, kind?: "crash" | "failure" | "debris") => void;
  onMsEnter: (c: Car, k: number) => void;
  meatballCheck: (c: Car, lap: number) => void;
  changeNose: (c: Car) => boolean;
  applySlowPuncture: (c: Car) => boolean;
  onTrack: Car[];
};
const priv = (s: Session) => s as unknown as Priv;

function carreraEnVuelta(vuelta: number, seed = 1): Session {
  const s = benchRace("silverstone", seed, true, false);
  while (s.leaderLap < vuelta || s.flag !== "green" || s.t < 15) s.step();
  return s;
}

test("toques de alerón: el atacante siempre daña el morro y el defensor puede sufrir fondo o pinchazo lento", () => {
  const s = benchRace("silverstone", 1, true, false);
  s.t = 120; s.flag = "green";
  const c = s.cars[0], a = s.cars[1];
  let aleron = 0, defFondo = 0, defPinchazo = 0;
  for (let i = 0; i < 120; i++) {
    c.loc = "track"; a.loc = "track";
    c.s = s.L * 2 + 500; a.s = s.L * 2 + 503;
    c.wing = 0; c.floor = 0; c.slowPuncture = false; c.pitRequest = null;
    a.wing = 0; a.floor = 0; a.slowPuncture = false; a.pitRequest = null;
    s.flag = "green";
    priv(s).contact(c, a, 0.25, false);
    if (c.wing > 0) {
      aleron++;
      if (a.floor > 0) defFondo++;
      if (a.slowPuncture) {
        defPinchazo++;
        assert.ok(a.pitRequest !== null, "el defensor con pinchazo lento pide parada");
      }
    }
  }
  assert.ok(aleron >= 20, `suficientes toques de alerón (${aleron})`);
  assert.ok(defFondo >= 3, `el defensor daña el fondo en parte de los toques de alerón (${defFondo}/${aleron})`);
  assert.ok(defPinchazo >= 2, `el defensor sufre pinchazo lento en parte de los toques de alerón (${defPinchazo}/${aleron})`);
});

test("carambola en vuelta 1: arrastra a un tercer coche pegado, pero no si está lejos o en vuelta 2", () => {
  const s = benchRace("silverstone", 2, true, false);
  const c = s.cars[0], a = s.cars[1], t = s.cars[2];

  const reset = (lap: number, tLat: number) => {
    s.t = lap === 0 ? 12 : 120;
    s.flag = "green";
    s.events = [];
    for (const x of [c, a, t]) {
      x.loc = "track"; x.wing = 0; x.floor = 0; x.slowPuncture = false; x.pitRequest = null; x.delay = 0;
    }
    c.s = lap * s.L + 300; a.s = lap * s.L + 303; t.s = lap * s.L + 295;
    c.lat = 0; a.lat = 1.2; t.lat = tLat;
    priv(s).onTrack = [a, c, t];
  };

  let carambolas = 0;
  for (let i = 0; i < 80; i++) {
    reset(0, 0.5);
    priv(s).contact(c, a, 0.4, false);
    if (s.events.some((e) => e.code === "carambola" && e.carId === t.id)) carambolas++;
  }
  assert.ok(carambolas >= 5 && carambolas <= 45, `carambolas con tercer coche pegado en vuelta 1 (${carambolas}/80)`);

  // lejos a lo ancho: nunca hay carambola
  let lejosLat = 0;
  for (let i = 0; i < 40; i++) {
    reset(0, 7.0);
    priv(s).contact(c, a, 0.4, false);
    if (s.events.some((e) => e.code === "carambola")) lejosLat++;
  }
  assert.equal(lejosLat, 0, "no hay carambola si el tercer coche va apartado a lo ancho");

  // en vuelta 2: nunca hay carambola
  let vuelta2 = 0;
  for (let i = 0; i < 40; i++) {
    reset(1, 0.5);
    priv(s).contact(c, a, 0.4, false);
    if (s.events.some((e) => e.code === "carambola")) vuelta2++;
  }
  assert.equal(vuelta2, 0, "no hay carambola a partir de la vuelta 2");
});

test("restos en pista: pinchan con probabilidad baja hasta que se limpian o sale bandera roja", () => {
  const s = carreraEnVuelta(2, 7);
  const c = s.cars.find((x) => x.loc === "track")!;
  const ms = s.msIndexAt(c.s);
  const k = s.N * 2 + ms;
  priv(s).incident(c, "restos de prueba", 0.2, "debris");
  assert.ok(s.debris.length > 0, "el incidente deja restos activos");
  const until = s.debris[0].until;

  // al pasar múltiples coches tras el margen inicial, alguno pincha
  s.t += 3;
  let pinchazos = 0;
  for (let i = 0; i < 500; i++) {
    const x = s.cars[i % s.cars.length];
    x.loc = "track"; x.slowPuncture = false;
    if (x.tyres) x.tyres.punctured = false;
    priv(s).onMsEnter(x, k);
    if (x.slowPuncture) pinchazos++;
  }
  assert.ok(pinchazos >= 1 && pinchazos <= 25, `pinchazos por restos en 500 pasos (${pinchazos})`);
  assert.ok(s.events.some((e) => e.code === "pinchazoRestos"), "emite evento pinchazoRestos");

  // una vez limpiados (t >= until), ya no pincha nadie
  s.t = until + 1;
  let trasLimpiar = 0;
  for (let i = 0; i < 300; i++) {
    const x = s.cars[i % s.cars.length];
    x.loc = "track"; x.slowPuncture = false;
    priv(s).onMsEnter(x, k);
    if (x.slowPuncture) trasLimpiar++;
  }
  assert.equal(trasLimpiar, 0, "tras limpiarse los restos no hay más pinchazos");
  assert.equal(s.debris.length, 0, "los restos caducados se purgan");

  // bandera roja limpia los restos activos
  priv(s).incident(c, "restos antes de roja", 0.2, "debris");
  assert.ok(s.debris.length > 0);
  s.redFlag("prueba de limpieza");
  assert.equal(s.debris.length, 0, "la bandera roja limpia los restos");
});

test("instantáneas antiguas sin campo debris cargan con valor por defecto vacío", () => {
  const { def, track } = circuit("silverstone");
  const estado = newWeekend(def.ronda, def, TEAMS, 42);
  const s1 = new Weekend(estado, track, TEAMS, "-").build("RACE");
  for (let i = 0; i < 400; i++) s1.step();
  const raw = snapshotSession(s1, estado);
  const snap = parseSnapshot(raw)!;
  delete snap.sess.debris;

  const s2 = new Weekend(snap.weekend, track, TEAMS, "-").restore(snap);
  assert.deepEqual(s2.debris, []);
  for (let i = 0; i < 50; i++) { s1.step(); s2.step(); }
  assert.equal(Math.round(s2.cars[0].s * 100), Math.round(s1.cars[0].s * 100), "la simulación restaurada sigue el mismo paso");
});

test("bandera negra y naranja: obliga a cambiar el morro y descalifica si se ignora 3 vueltas", () => {
  const s = benchRace("silverstone", 9, true, false);
  const c = s.cars[0];
  c.player = true; s.autoPlayers = false;
  c.loc = "track"; c.wing = 0.035; c.nose = "no"; c.meatball = undefined;
  let lap = 5;
  while (!c.meatball && lap < 20) priv(s).meatballCheck(c, lap++);
  const mb = c.meatball as { dueLap: number } | undefined;
  assert.ok(mb, "saca bandera negra y naranja con alerón muy dañado");
  assert.ok(s.events.some((e) => e.code === "negraNaranja" && e.carId === c.id), "emite evento negraNaranja");
  assert.equal(priv(s).changeNose(c), true, "con bandera negra y naranja es obligatorio cambiar el morro aunque el jugador eligiera 'no'");
  // si llega a la vuelta límite sin entrar a boxes, descalifica
  priv(s).meatballCheck(c, mb.dueLap);
  assert.equal(c.loc, "out", "descalificado al ignorar la bandera negra y naranja");
  assert.ok(s.events.some((e) => e.code === "descalificado" && e.carId === c.id));
});

test("restos en pista: avisar al jugador y conservar ritmo reduce el riesgo frente a apretar", () => {
  const s = carreraEnVuelta(2, 11);
  const p = s.cars[0];
  p.player = true; s.autoPlayers = false; p.loc = "track";
  const ms = s.msIndexAt(p.s);
  const k = s.N * 2 + ms;
  priv(s).incident(p, "restos de prueba", 0.2, "debris");
  assert.ok(s.events.some((e) => e.code === "restosAviso" && e.carId === p.id), "avisa por radio al jugador de restos en pista");

  s.t += 3;
  let con = 0, apr = 0;
  for (let i = 0; i < 1500; i++) {
    p.loc = "track"; p.slowPuncture = false; p.push = 0;
    if (p.tyres) p.tyres.punctured = false;
    priv(s).onMsEnter(p, k);
    if (p.slowPuncture) con++;

    p.loc = "track"; p.slowPuncture = false; p.push = 2;
    if (p.tyres) p.tyres.punctured = false;
    priv(s).onMsEnter(p, k);
    if (p.slowPuncture) apr++;
  }
  assert.ok(apr > con, `apretar pincha más con restos (${apr}) que conservar (${con})`);
});

test("pinchazo lento en la última vuelta no pide parada automática", () => {
  const s = benchRace("silverstone", 5, true, false);
  const c = s.cars[0];
  c.loc = "track"; c.slowPuncture = false; c.pitRequest = null;
  c.s = (s.laps - 1) * s.L + 1000; // última vuelta
  priv(s).applySlowPuncture(c);
  assert.equal(c.slowPuncture, true);
  assert.equal(c.pitRequest, null, "en la última vuelta cruza cojeando sin pedir boxes");

  // en una vuelta anterior sí pide boxes
  const c2 = s.cars[1];
  c2.loc = "track"; c2.slowPuncture = false; c2.pitRequest = null;
  c2.s = 2 * s.L + 1000;
  priv(s).applySlowPuncture(c2);
  assert.equal(c2.slowPuncture, true);
  assert.ok(c2.pitRequest !== null, "en vueltas anteriores sí pide parada");
});
