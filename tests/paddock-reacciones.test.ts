// Reacciones de tu equipo a tu último resultado (reacciones.ts).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HUECO_ABRAZO, animoPiloto, gestoSuelto, puestosReaccion, reaccionDe } from "../src/paddock/reacciones";

describe("Reacciones al resultado", () => {
  const carrera = (a: number | null, b: number | null) => ({ gp: "Italia", pilotos: [{ nombre: "Ana Uno", pos: a }, { nombre: "Luis Dos", pos: b }] });

  it("una victoria se celebra y un doble abandono se lamenta", () => {
    const gana = reaccionDe({ posicionPropia: 3, carrera: carrera(8, 1) })!;
    assert.equal(gana.tono, "euforia");
    assert.equal(gana.piloto, "Luis Dos");
    assert.match(gana.aviso, /victoria de Dos en Italia/);
    const nada = reaccionDe({ posicionPropia: 3, carrera: carrera(null, null) })!;
    assert.equal(nada.tono, "crisis");
    assert.match(nada.aviso, /ningún coche acabó/);
  });

  it("manda lo más reciente: la clasificación antes que la sprint y la carrera anterior", () => {
    const pole = reaccionDe({ posicionPropia: 3, carrera: carrera(null, null), sprint: [{ nombre: "Ana Uno", pos: 15 }], clasificacion: [{ nombre: "Ana Uno", pos: 1 }] })!;
    assert.equal(pole.tono, "euforia");
    assert.match(pole.aviso, /Pole de Uno/);
  });

  it("sin resultados, o con uno de lo más normal, no hay recibimiento", () => {
    assert.equal(reaccionDe({ posicionPropia: 0 }), null);
    assert.equal(reaccionDe({ posicionPropia: 4, carrera: carrera(7, 9) }), null);
  });

  it("los que se abrazan están frente a frente y nadie pisa a otro ni a los coches", () => {
    for (const tono of ["euforia", "bien", "mal", "crisis"] as const) {
      const { piloto, mecanicos } = puestosReaccion(tono), todos = [piloto!, ...mecanicos];
      for (const [i, a] of todos.entries()) {
        assert.ok(Math.abs(a.x) < 1.4 && Math.abs(a.z) < 1.5, `${tono}: caben entre los dos coches`);
        for (const b of todos.slice(i + 1)) {
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (a.gesto === "abrazo" && b.gesto === "abrazo") {
            assert.ok(Math.abs(d - HUECO_ABRAZO) < 1e-9);
            assert.ok(Math.abs(Math.cos(a.giro - b.giro) + 1) < 1e-9, "se miran");
          } else assert.ok(d > 0.75, `${tono}: ${d.toFixed(2)} m`);
        }
      }
    }
  });

  it("los gestos sueltos acompañan al ánimo", () => {
    assert.equal(gestoSuelto("normal", 0, 0), null);
    assert.equal(gestoSuelto("crisis", 0.1, 0.1), "abatido");
    assert.equal(gestoSuelto("euforia", 0.05, 0.1), "puno");
    assert.equal(gestoSuelto("euforia", 0.3, 0.1), null, "por el paddock no se va celebrando todo el rato");
    assert.equal(gestoSuelto("bien", 0.01, 0.1), null);
    assert.equal(animoPiloto({ pos: null }, 5), "crisis");
    assert.equal(animoPiloto({ pos: 1 }, 5), "euforia");
  });
});
