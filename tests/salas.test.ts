// Tests del bloque 0 del paddock: salas independientes, anclas USO_, tarjetas 2D y barra rápida.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEAMS, DRIVERS, CIRCUITS, CALENDARS, useSeason } from "../src/ui/data";
import { newDev, newAeroPlan } from "../src/sim/development";
import { newWeekend } from "../src/sim/weekend";
import type { SeasonState } from "../src/sim/season";
import {
  garaje,
  oficina,
  hospitality,
  prensa,
  tablon,
  direccion,
  salida,
  USO_A_SALA,
  resumenSalas,
  ordenSalas2D,
  tarjetasSalasHtml,
  barraRapidaHtml,
  sancionesPendientes,
  type SalaId,
} from "../src/ui/salas";

function makeSeason(overrides: Partial<SeasonState> = {}): SeasonState {
  const dev = newDev(40);
  dev.aero = newAeroPlan(dev.budget);
  const s: SeasonState = {
    v: 1,
    playerTeam: "ferrari",
    seed: 42,
    round: 0,
    weekend: null,
    rounds: [],
    calendar: [...CALENDARS.corta.ids],
    dev,
    ...overrides,
  };
  useSeason(s);
  return s;
}

test("las 7 salas exportan abrir() y cubren todos los anclas USO_ del contrato", () => {
  const modulos: Record<SalaId, { abrir: unknown }> = { garaje, oficina, hospitality, prensa, tablon, direccion, salida };
  for (const [id, m] of Object.entries(modulos)) {
    assert.equal(typeof m.abrir, "function", `la sala ${id} debe exportar abrir`);
  }
  const usosPaddock = [
    "USO_coche",
    "USO_pizarra_reglajes",
    "USO_carro_neumaticos",
    "USO_banco_motores",
    "USO_pantallas_muro",
    "USO_mesa_planos",
    "USO_tunel_viento",
    "USO_mesa_reunion",
    "USO_vitrina_trofeos",
    "USO_atril",
    "USO_expositor_portadas",
    "USO_mesa_comisarios",
    "USO_parrilla",
    "USO_pantalla_crono",
    "USO_tablon",
    "USO_salida",
  ];
  for (const u of usosPaddock) {
    const dest = USO_A_SALA[u];
    assert.ok(dest, `falta el ancla ${u} en USO_A_SALA`);
    assert.ok(dest.sala in modulos, `sala inválida ${dest.sala} para ${u}`);
    assert.ok(dest.seccion.length > 0, `sección vacía para ${u}`);
  }
});

test("resumenSalas en temporada avisa del test de Barcelona, sanciones y fin de temporada", () => {
  const s = makeSeason();
  const r0 = resumenSalas(s, "temporada", null, false);
  assert.equal(r0.oficina.aviso, "Test 8 h");
  assert.equal(r0.salida.aviso, undefined);

  // Con copia de seguridad pendiente y sanción arrastrada de uno de tus pilotos
  const myDriver = DRIVERS.find((d) => d.team.id === s.playerTeam)!;
  s.gridPens = [{ nombre: myDriver.d.nombre, places: 5, why: "toque" }];
  const r1 = resumenSalas(s, "temporada", null, true);
  assert.equal(r1.direccion.aviso, "Sanción");
  assert.equal(r1.direccion.urgente, true);
  assert.equal(r1.salida.aviso, "Exportar");
  assert.equal(sancionesPendientes(s).length, 1);

  // Fin de temporada: Gala y aviso para la temporada siguiente
  s.round = s.calendar!.length;
  const rDone = resumenSalas(s, "temporada", null, false);
  assert.equal(rDone.hospitality.aviso, "Gala");
  assert.equal(rDone.salida.urgente, true);
});

test("resumenSalas en fin de semana: antes de la carrera la sala de prensa es la previa (la prensa pasó a la zona mixta)", () => {
  const s = makeSeason({ preseason: { done: true, skipped: true } });
  const cid = s.calendar![0];
  const wk = newWeekend(1, CIRCUITS[cid], TEAMS, 1234);
  // Situamos el fin de semana justo antes de la carrera (índice de RACE)
  wk.next = wk.sprint ? 4 : 4;
  s.weekend = wk;

  const r = resumenSalas(s, "finde", null, false);
  // (PLAN-PADDOCK-GP.md, fase 5: las preguntas de antes de la carrera son ahora las de la zona mixta, después)
  assert.equal(r.prensa.aviso, undefined, "ya no hay preguntas pendientes antes de la carrera");
  assert.equal(r.prensa.urgente, false);
  assert.ok(barraRapidaHtml(s, "finde").includes("data-qsim"), "la barra del fin de semana deja simular la sesión siguiente");
  assert.match(r.prensa.resumen, /Previa/);
  assert.match(r.garaje.resumen, /Carrera/);

  // Dentro de un fin de semana de GP ya no debe ofrecer el test de pretemporada
  const sPre = makeSeason();
  sPre.weekend = newWeekend(1, CIRCUITS[cid], TEAMS, 1234);
  assert.equal(oficina.preseasonPanel(sPre), "");
  assert.notEqual(resumenSalas(sPre, "finde", null, false).oficina.aviso, "Test 8 h");
});

test("tarjetasSalasHtml y barraRapidaHtml incluyen las salas, CTA y botón «⋯»", () => {
  const s = makeSeason();
  const ordenTemp = ordenSalas2D(s, "temporada");
  assert.equal(ordenTemp.length, 7);
  const cards = tarjetasSalasHtml(s, "temporada", null);
  for (const id of ordenTemp) assert.ok(cards.includes(`data-sala="${id}"`), `falta tarjeta para ${id}`);

  const bar = barraRapidaHtml(s, "temporada", null);
  assert.ok(bar.includes('data-qcta="gp"'));
  for (const id of ["garaje", "oficina", "prensa", "tablon"]) {
    assert.ok(bar.includes(`data-qsala="${id}"`), `falta botón rápido para ${id}`);
  }
  assert.ok(bar.includes("data-qmore"), "falta el botón «⋯» en la barra rápida");
  assert.ok(!bar.includes("data-qsim"), "fuera del fin de semana no hay sesión que simular");

  // Modo gran premio suelto oculta oficina en la cuadrícula 2D
  const gpS = makeSeason({ gp: { tiempo: "seco" } });
  const ordenGp = ordenSalas2D(gpS, "finde");
  assert.ok(!ordenGp.includes("oficina"));
  assert.equal(ordenGp.length, 6);
});
