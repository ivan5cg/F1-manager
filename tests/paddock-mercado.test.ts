// Bloque 8b del paddock: el mercado de fichajes de fuera de temporada (src/paddock/mercado.ts, mercadoDeInvierno de
// src/ui/nextSeason.ts y la escena escenas/mercado).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { tanteosVivos, ordenarCandidatos, repartoMercado, SITIOS_CANDIDATOS, SITIOS_MESA, type CandidatoMercado } from "../src/paddock/mercado";
import { configInterior } from "../src/paddock/interiores";
import { crearRejillaDesdeNav, buscarCamino, type Triangulo2D } from "../src/paddock/navegacion";
import { mercadoDeInvierno } from "../src/ui/nextSeason";
import { CALENDARS, DRIVERS, useSeason } from "../src/ui/data";
import type { SeasonState } from "../src/sim/season";

const ROOT = process.cwd();
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"));

const c = (abrev: string, valoracion: number, tanteo?: CandidatoMercado["tanteo"]): CandidatoMercado => ({
  abrev, nombre: abrev, edad: 25, ritmo: 85, equipo: null, equipoId: null, pide: 3, clausula: 0, valoracion, tanteo,
});

describe("mercado: tanteos y orden de los candidatos", () => {
  it("los tanteos vivos se quedan con el de más interés y los enfriados no cuentan", () => {
    const m = tanteosVivos([
      { piloto: "A", equipoOrigen: "x", interes: 40, estado: "rumor" },
      { piloto: "A", equipoOrigen: "x", interes: 30, estado: "tanteado" },
      { piloto: "B", equipoOrigen: "y", interes: 90, estado: "enfriado" },
    ]);
    assert.deepEqual(m.get("A"), { estado: "tanteado", interes: 30 });
    assert.ok(!m.has("B"));
    assert.equal(tanteosVivos(undefined).size, 0);
  });
  it("primero los tanteados, luego los rumores y después por valoración", () => {
    const o = ordenarCandidatos([c("X", 90), c("R", 70, { estado: "rumor", interes: 80 }), c("T", 60, { estado: "tanteado", interes: 20 }), c("Y", 95)]);
    assert.deepEqual(o.map((x) => x.abrev), ["T", "R", "Y", "X"]);
  });
  it("en el salón caben siete candidatos, los primeros del orden", () => {
    const r = repartoMercado(Array.from({ length: 12 }, (_, i) => c(`P${i}`, 100 - i)));
    assert.equal(r.length, SITIOS_CANDIDATOS.length);
    assert.equal(r[0].c.abrev, "P0");
    assert.equal(new Set(r.map((x) => x.sitio)).size, r.length);
  });
});

describe("mercado: mercadoDeInvierno", () => {
  const temporada = (): SeasonState => {
    const s: SeasonState = { v: 1, playerTeam: "williams", seed: 9, round: 9, weekend: null, rounds: [], calendar: [...CALENDARS.corta.ids] };
    useSeason(s);
    return s;
  };
  it("pone delante a quien tanteaste durante el año y no cambia la temporada", () => {
    const s = temporada();
    const rival = DRIVERS.find((d) => d.team.id === "ferrari")!.d;
    s.paddock = {
      rondaActual: 9, repPrensa: 50, repRivales: {}, resueltos: {}, prensaJuevesHecha: false, prensaJuevesFaltaAplicada: false,
      titulares: [], rumores: [{ ronda: 5, piloto: rival.nombre, equipoOrigen: "Ferrari", interes: 60, estado: "tanteado" }],
      pistasGaraje: [], garajesVistos: [], denuncias: [], dialogosUsados: [],
    };
    const antes = JSON.stringify(s);
    const { candidatos, mios } = mercadoDeInvierno(s);
    assert.equal(JSON.stringify(s), antes, "mercadoDeInvierno no toca la temporada");
    assert.equal(candidatos[0].abrev, rival.abrev);
    assert.equal(candidatos[0].tanteo?.estado, "tanteado");
    assert.ok(candidatos[0].clausula >= 0 && candidatos[0].equipo, "es de otro equipo");
    assert.equal(mios.length, 2);
    assert.ok(mios.every((m) => DRIVERS.some((d) => d.d.abrev === m.abrev && d.team.id === "williams")));
    assert.ok(!candidatos.some((x) => mios.some((m) => m.abrev === x.abrev)), "tus pilotos no son candidatos");
  });
});

describe("mercado: escena escenas/mercado", () => {
  const cfg = configInterior("mercado");
  const e = MANIFEST.piezas[cfg.clave];
  it("las anclas que usa la escena existen", () => {
    for (const a of [...SITIOS_CANDIDATOS, ...SITIOS_MESA.pilotos, ...SITIOS_MESA.agentes, "SITIO_camarero_1", ...Object.keys(cfg.usos), ...Object.keys(cfg.puertas)]) {
      assert.ok(e.anclas.includes(a), `falta ${a}`);
    }
  });
  it("desde la puerta se llega a la mesa de negociación", () => {
    const rects: [number, number, number, number][] = [[-7.8, -3.5, 7.8, 5.8], [-1.5, -5.8, 7.8, -3.5]];
    const tris: Triangulo2D[] = rects.flatMap(([x0, z0, x1, z1]) => [[x0, z0, x1, z0, x1, z1], [x0, z0, x1, z1, x0, z1]] as Triangulo2D[]);
    const r = crearRejillaDesdeNav(tris, 0.5, cfg.obstaculos, 0.2, [{ x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }]);
    assert.ok(buscarCamino(r, { x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }, { x: 1.5, z: 0.4 }).length > 0);
  });
});
