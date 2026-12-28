// Tests del banco por circuito: cada fichero banco-*.test.ts llama a esto con sus circuitos (se ejecutan en paralelo).
import { test } from "node:test";
import assert from "node:assert/strict";
import { circuitStats, around } from "./comun";

export interface CircuitRef {
  id: string;
  /** Adelantamientos por carrera sin la primera vuelta (rapida.ts, semillas 1-2, diciembre de 2026, con la gama de 2027 y el duelo en tres zonas). */
  pass: number;
  /** Cuántas semillas (1 a n) si con dos no basta: una carrera suelta saca la media del margen. `pass`, medido con las mismas. */
  seeds?: number;
}

const SEEDS = [1, 2];
/** Margen de los adelantamientos: con dos carreras hay ruido (±35 %), pero no deja pasar un circuito que se descalibra
 *  (Mónaco pasó de 7,3 a 3,3 por carrera sin que nada avisara). */
const PASS_K = 0.35;

export function benchCircuits(refs: CircuitRef[]) {
  for (const ref of refs) {
    test(`banco: ${ref.id}`, async (t) => {
      const st = circuitStats(ref.id, ref.seeds ? Array.from({ length: ref.seeds }, (_, i) => i + 1) : SEEDS);
      await t.test("adelantamientos dentro de su calibración", () => {
        const [lo, hi] = around(ref.pass, PASS_K);
        assert.ok(st.pass >= lo && st.pass <= hi, `${st.pass.toFixed(1)} adelantamientos por carrera; se esperaban entre ${lo.toFixed(1)} y ${hi.toFixed(1)}`);
      });
      await t.test("nadie descalificado (regla de los dos compuestos)", () => assert.equal(st.dsq, 0));
      // el mínimo cuenta también los cambios con bandera roja: con una o dos rojas muchos cumplen la regla de los dos
      // compuestos sin parar (Las Vegas, semilla 2: dos rojas y 0,17 paradas por coche, pero 1,22 cambios). El máximo,
      // que vigila el desgaste, solo las paradas: hasta 2,6 desde la gama de 2027, que se gasta más (la mayoría de carreras
      // son a dos paradas y en las pistas más duras algunos hacen tres). Las rojas no dicen nada del desgaste: Spa, semilla
      // 1, en seco y con dos rojas por accidentes, da 2,00 paradas y 3,47 cambios
      await t.test("neumáticos por coche: al menos 0,9 cambios (paradas y con bandera roja) y hasta 2,6 paradas", () => assert.ok(st.changes >= 0.9 && st.stops <= 2.6, `${st.changes.toFixed(2)} cambios (${st.stops.toFixed(2)} paradas)`));
      await t.test("doblados por carrera entre 0 y 14", () => assert.ok(st.lapped >= 0 && st.lapped <= 14, `${st.lapped} doblados`));
      await t.test("acaban al menos 12 coches", () => assert.ok(st.finished >= 12, `acaban ${st.finished}`));
    });
  }
}
