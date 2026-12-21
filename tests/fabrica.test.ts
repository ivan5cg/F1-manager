import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import { informeFabrica } from "../src/sim/fabrica";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;

describe("Fase 6 · La fábrica y activos de Blender (PLAN-PADDOCK-GP.md)", () => {
  it("genera informes de las 4 zonas atados al desarrollo y a los hilos de la crónica", () => {
    const ferrari = EQUIPOS.find((t) => t.id === "ferrari")!;
    const s: SeasonState = {
      v: 1,
      playerTeam: "ferrari",
      seed: 42,
      round: 5,
      weekend: null,
      rounds: [],
      grid: EQUIPOS,
      dev: {
        budget: 35,
        parts: [{ id: 1, area: "motor", size: 2, cost: 8, ordered: 4, ready: 6, expect: 0.2, real: 0.2 }],
      },
      cronica: {
        hilos: [
          { id: "no_rinde:0", tipo: "pieza_no_rinde", desde: 3, pilotos: [], intensidad: 0.7, datos: { area: "aero", rinde: 60 }, ultimo: "El paquete aerodinámico solo da el 60 % de lo que prometía el túnel." },
        ],
        rondas: [],
      },
    };
    const inf = informeFabrica(s, ferrari, ["bahrein", "jeddah", "melbourne", "suzuka", "imola", "monaco", "monza"], (r) => `GP ${r + 1}`);
    assert.equal(inf.piezasEnCurso, 1);
    assert.equal(inf.presupuestoLibre, 27);
    assert.equal(inf.zonas.tunel.alerta, "Correlación baja");
    assert.ok(inf.zonas.motor.mensaje.includes("GP 7"));
    assert.ok(inf.zonas.taller.mensaje.includes("GP 7"));
    assert.ok(inf.zonas.director.mensaje.includes("60 %"));
  });

  it("los nuevos activos de Blender (zona_mixta y fabrica) están en el manifiesto y existen en disco", () => {
    const manPath = path.resolve("public/assets/paddock/manifest.json");
    const man = JSON.parse(fs.readFileSync(manPath, "utf8"));
    for (const clave of ["escenas/zona_mixta", "escenas/fabrica"]) {
      const entry = man.piezas[clave];
      assert.ok(entry, `Falta ${clave} en manifest.json`);
      assert.ok(entry.kb > 0 && entry.kb <= 600, `${clave} fuera de presupuesto KB: ${entry.kb}`);
      assert.ok(entry.tris > 0 && entry.tris <= 40000, `${clave} fuera de presupuesto tris: ${entry.tris}`);
      const glbPath = path.resolve("public/assets/paddock", `${clave}.glb`);
      assert.ok(fs.existsSync(glbPath), `No existe el GLB en disco: ${glbPath}`);
    }
  });
});
