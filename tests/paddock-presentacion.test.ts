// Bloque 8c del paddock: la presentación del coche (escena escenas/presentacion) y la librea retocada.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { configInterior } from "../src/paddock/interiores";
import { crearRejillaDesdeNav, buscarCamino, type Triangulo2D } from "../src/paddock/navegacion";
import { CALENDARS, TEAMS, gridOf, useSeason } from "../src/ui/data";
import type { SeasonState } from "../src/sim/season";

const ROOT = process.cwd();
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"));

describe("presentación: escena escenas/presentacion", () => {
  const cfg = configInterior("presentacion");
  const e = MANIFEST.piezas[cfg.clave];
  it("las anclas que usa la escena existen", () => {
    const usadas = ["COCHE_1", "SITIO_piloto_1", "SITIO_piloto_2", ...Array.from({ length: 14 }, (_, i) => `SITIO_periodista_${i + 1}`)];
    for (const a of [...usadas, ...Object.keys(cfg.usos), ...Object.keys(cfg.puertas)]) assert.ok(e.anclas.includes(a), `falta ${a}`);
  });
  it("desde la puerta se llega a la plataforma del coche", () => {
    const tris: Triangulo2D[] = [[-11.8, -8.6, 11.8, -8.6, 11.8, 8.8], [-11.8, -8.6, 11.8, 8.8, -11.8, 8.8]];
    const r = crearRejillaDesdeNav(tris, 0.5, cfg.obstaculos, 0.2, [{ x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }]);
    assert.ok(buscarCamino(r, { x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }, { x: 0, z: 1.5 }).length > 0);
  });
});

describe("presentación: la librea retocada", () => {
  const temporada = (): SeasonState => {
    const s: SeasonState = { v: 1, playerTeam: "williams", seed: 9, round: 0, weekend: null, rounds: [], calendar: [...CALENDARS.corta.ids] };
    useSeason(s);
    return s;
  };
  it("solo cambia la librea de tu coche, y nada de lo que se simula", () => {
    const s = temporada();
    const antes = gridOf(s).teams;
    s.libreaPropia = { estilo: "llama", color2: "#E10600", marcas: [] };
    const despues = gridOf(s).teams;
    for (const [a, b] of antes.map((t, i) => [t, despues[i]] as const)) {
      if (a.id === "williams") assert.deepEqual(b.librea, s.libreaPropia);
      else assert.deepEqual(b.librea, a.librea);
      const { librea: _la, ...ra } = a;
      const { librea: _lb, ...rb } = b;
      assert.deepEqual(rb, ra, `${a.id}: cambia algo más que la librea`);
    }
    useSeason(s);
    assert.equal(TEAMS.find((t) => t.id === "williams")!.librea?.estilo, "llama");
    useSeason(null);
  });
});
