import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { Session, ERA_2026, ERA_2027, eraOf, type TeamDef, type DriverDef } from "../src/sim/session";
import { createDayWeather } from "../src/sim/weather";
import { Rng } from "../src/sim/rng";
import { developPlayerWinter, DEFAULT_WINTER, offSeason, REG_2027_AERO_CUT } from "../src/sim/career";
import { carLevel, teamPowerVal } from "../src/sim/development";
import { newSet, type HiddenTyre } from "../src/sim/tyres";
import { buildInitial2027Season, buildInitial2027CustomSeason } from "../src/ui/nextSeason";
import { BASE_TEAMS_2027, ATR_2026, MARKET_2027, gridOf } from "../src/ui/data";
import { gpSeason } from "../src/ui/grandPrix";

const loadTrack = (id: string) => buildTrack(JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8")));
const HIDDEN: HiddenTyre = { wearMult: { S: 1, M: 1, H: 1, I: 1, W: 1 }, thermalOffset: 0, grainProne: 1 };
const KNOW = {
  hidden: HIDDEN,
  noise: { S: 0.05, M: 0.05, H: 0.05, I: 0.05, W: 0.05 },
  measured: {},
  profile: {},
  wetIn: 0.5,
  wetOut: 0.4,
  quality: 85,
  strategy: 85,
  fc: null,
  fcT: -999,
};
const mkSession = (kind: "RACE" | "Q", track: ReturnType<typeof loadTrack>, entrants: any[], year: number, seed = 1) => {
  const s = new Session({
    kind,
    track,
    entrants: entrants.map((e) => ({ ...e, sets: [newSet("S", "S1"), newSet("M", "M1"), newSet("H", "H1")], knowledge: KNOW })),
    seed,
    year,
    weather: createDayWeather(new Rng(seed), track.def.clima, "seco", 0),
    water: new Array(track.ms.length).fill(0),
    rubber: 0.7,
    hidden: HIDDEN,
    sprintWeekend: false,
  });
  for (const c of s.cars) if (!c.tyres) c.tyres = newSet("S", "S1");
  return s;
};

const drv = (abrev: string, num: number): DriverDef => ({
  nombre: abrev,
  abrev,
  numero: num,
  ritmo: 90,
  regularidad: 90,
  neumaticos: 88,
  lluvia: 88,
  ataque: 88,
  defensa: 88,
  agresividad: 65,
  salida: 85,
  nacimiento: 2000,
  debut: 2023,
});

const mkTeam = (id: string, overrides: Partial<TeamDef> = {}): TeamDef => ({
  id,
  nombre: id,
  motor: "Mercedes",
  color: "#00D7B6",
  agarre: 1.5,
  potencia: 1.0,
  potenciaErs: 1.0,
  resistencia: 0,
  desgaste: 0.98,
  energia: 1.0,
  aireSucio: 1.0,
  boxes: 2.3,
  fiabilidad: 0.95,
  estrategia: 85,
  meteo: 85,
  curvas: [0, 0, 0],
  pilotos: [drv(`${id.slice(0, 2).toUpperCase()}1`, 11), drv(`${id.slice(0, 2).toUpperCase()}2`, 22)],
  ...overrides,
});

describe("Reglamento y modelo de rendimiento 2027", () => {
  it("eraOf(2027) devuelve ERA_2027 y mantiene ERA_2026 para 2026", () => {
    assert.deepEqual(eraOf(2026), ERA_2026);
    assert.deepEqual(eraOf(2027), ERA_2027);
    assert.equal(ERA_2027.iceShare, 0.58);
    assert.equal(ERA_2027.ersShare, 0.42);
    assert.equal(ERA_2027.harvestKw, 375);
    assert.equal(ERA_2027.raceKm, 290);
    assert.equal(ERA_2027.wetNoMo, true);
  });

  it("la distancia de GP en 2027 se acorta a 290 km (2-3 vueltas menos), salvo Mónaco que ya es <290 km", () => {
    const monza = loadTrack("monza");
    const monaco = loadTrack("monaco");
    const t = mkTeam("a");
    const entrants = t.pilotos.map((d, i) => ({ id: i, d, team: t, grid: i + 1 }));

    const r26 = mkSession("RACE", monza, entrants, 2026, 1);
    const r27 = mkSession("RACE", monza, entrants, 2027, 1);
    assert.ok(r27.laps < r26.laps && r26.laps - r27.laps >= 2 && r26.laps - r27.laps <= 4, `Monza 2026=${r26.laps} 2027=${r27.laps}`);
    assert.ok(r27.fuelPerLap > r26.fuelPerLap * 1.04, "flujo de combustible +5 % en 2027");

    const m26 = mkSession("RACE", monaco, entrants, 2026, 1);
    const m27 = mkSession("RACE", monaco, entrants, 2027, 1);
    assert.equal(m27.laps, m26.laps, "Mónaco conserva sus 78 vueltas (~260 km)");
  });

  it("el reparto 58/42 ICE/ERS en 2027 beneficia a un motor fuerte en ICE frente a uno fuerte en ERS", () => {
    const monza = loadTrack("monza");
    const iceCar = mkTeam("ice", { potencia: 1.4, potenciaErs: 0.4 });
    const ersCar = mkTeam("ers", { potencia: 0.4, potenciaErs: 1.4 });
    const entrants = [
      { id: 0, d: iceCar.pilotos[0], team: iceCar, grid: 1 },
      { id: 1, d: ersCar.pilotos[0], team: ersCar, grid: 2 },
    ];
    const lapOf = (year: number) => {
      const s = mkSession("Q", monza, entrants, year, 7);
      return s.cars.map((c) => monza.ms.reduce((acc, m) => acc + s.msTime(c, m, 0).t, 0));
    };
    const [ice26, ers26] = lapOf(2026);
    const [ice27, ers27] = lapOf(2027);
    // En 2027 el peso ICE sube de 53% a 58% -> el coche ICE gana ventaja relativa frente al coche ERS
    const delta26 = ers26 - ice26;
    const delta27 = ers27 - ice27;
    assert.ok(delta27 > delta26 + 0.015, `delta26=${delta26.toFixed(4)}s delta27=${delta27.toFixed(4)}s`);
    assert.ok(teamPowerVal(iceCar) > teamPowerVal(ersCar));
  });

  it("el drag (resistencia) en % físico marca ~0,25-0,35 s en Monza y apenas pesa en Mónaco", () => {
    const monza = loadTrack("monza");
    const monaco = loadTrack("monaco");
    const slippery = mkTeam("slip", { resistencia: -1.6 });
    const draggy = mkTeam("drag", { resistencia: 1.6 });
    const entrants = [
      { id: 0, d: slippery.pilotos[0], team: slippery, grid: 1 },
      { id: 1, d: draggy.pilotos[0], team: draggy, grid: 2 },
    ];
    const gapOn = (track: ReturnType<typeof loadTrack>) => {
      const s = mkSession("Q", track, entrants, 2027, 3);
      const [t0, t1] = s.cars.map((c) => track.ms.reduce((acc, m) => acc + s.msTime(c, m, 0).t, 0));
      return t1 - t0;
    };
    const gapMonza = gapOn(monza);
    const gapMonaco = gapOn(monaco);
    assert.ok(gapMonza >= 0.2 && gapMonza <= 0.4, `gapMonza=${gapMonza.toFixed(3)}s`);
    assert.ok(gapMonaco < gapMonza * 0.4, `gapMonaco=${gapMonaco.toFixed(3)}s debería ser mucho menor que Monza`);
  });

  it("el invierno 2026→2027 aplica el recorte aero reglamentario, preserva potenciaErs y respeta drag ampliado", () => {
    const tA = mkTeam("a", { resistencia: -1.4, potencia: 1.1, potenciaErs: 0.9 });
    const tB = mkTeam("b", { resistencia: 1.2, potencia: 0.2, potenciaErs: 0.0 });
    const res = developPlayerWinter(tA, [tA, tB], 75, DEFAULT_WINTER, 42, 2027);
    assert.ok(res.team.potenciaErs !== undefined && res.team.potenciaErs > 0.9);
    assert.ok(res.team.resistencia < -0.55, `resistencia=${res.team.resistencia} no debe quedar recortada a -0.55`);
    assert.ok(carLevel(res.team) > 0);
    assert.equal(REG_2027_AERO_CUT[2] < REG_2027_AERO_CUT[0], true, "el recorte de suelo 2027 pesa más en curva rápida");

    const os = offSeason({
      base: [tA, tB],
      final: [tA, tB],
      pool: [],
      contracts: { A1: 2028, A2: 2028, B1: 2028, B2: 2028 },
      salaries: {},
      year: 2027,
      seed: 42,
      mine: [],
      meanAgarre: 1.0,
    });
    assert.ok(os.base[0].potenciaErs !== undefined);
    assert.ok(os.base[0].resistencia < -0.55);
  });

  it("arranque post-Abu Dhabi 2026 (equipo real): cuotas ATR 2026, parrilla 2027 cerrada y calendario oficial", () => {
    const s = buildInitial2027Season("ferrari", 77, "completa", DEFAULT_WINTER);
    assert.equal(s.year, 2027);
    assert.equal(s.calendar?.length, 24);
    assert.equal(Object.values(s.formatos ?? {}).filter((f) => f === "sprint").length, 10);
    assert.deepEqual(s.atrOrder, ATR_2026);
    assert.equal(s.grid?.length, 11);
    const haas = s.grid!.find((t) => t.id === "haas")!;
    assert.ok(haas.pilotos.some((d) => d.abrev === "CAM"), "Rafael Câmara corre en Haas en 2027");
    for (const t of s.grid!) {
      const ref = BASE_TEAMS_2027.find((x) => x.id === t.id)!;
      assert.deepEqual(t.pilotos.map((d) => d.abrev), ref.pilotos.map((d) => d.abrev), `parrilla cerrada en ${t.id}`);
      assert.ok(t.potenciaErs !== undefined, `${t.id} conserva potenciaErs`);
    }
    assert.ok(Object.keys(s.contracts ?? {}).length >= 22, "contratos iniciales listos para el mercado de fin de 2027");
  });

  it("arranque 2027 en «crear equipo» y «gran premio suelto» usa equipos-2027 y MARKET_2027", () => {
    const spec = {
      nombre: "Ibérica F1",
      color: "#FFD60A",
      pilotos: ["SAI", "CAM"],
      jefe: MARKET_2027.jefes[4].nombre,
      tecnico: MARKET_2027.tecnicos[4].nombre,
      motor: "mercedes",
    };
    const sc = buildInitial2027CustomSeason(spec, 99, "corta");
    assert.equal(sc.year, 2027);
    assert.equal(sc.calendar?.length, 9);
    assert.equal(sc.atrOrder?.[sc.atrOrder.length - 1], "propio");
    const g = gridOf(sc, 0).teams;
    assert.equal(g.length, 12);
    const mine = g.find((t) => t.id === "propio")!;
    assert.ok(mine.potenciaErs !== undefined, "equipo propio hereda potenciaErs del motorista 2027");

    const gp = gpSeason({ team: "mercedes", circuit: "bahrein", sprint: true, tiempo: "seco" });
    assert.equal(gp.year, 2027);
    assert.equal(gp.grid?.length, 11);
  });
});
