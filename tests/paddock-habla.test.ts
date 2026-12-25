// Los labios siguen lo que se dice (hablaV2.ts) y la cara lo aplica (expresionesV2.ts).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cabezaAlHablar, lineaDeCharla, pronuncia } from "../src/paddock/hablaV2";
import { calcularEstadoFacialV2 } from "../src/paddock/expresionesV2";

const maximo = (texto: string, k: "A" | "E" | "O" | "M" | "F") => {
  const l = pronuncia(texto);
  let m = 0;
  for (let t = 0; t < l.dur; t += 0.005) m = Math.max(m, l.en(t)[k]);
  return m;
};

describe("Habla de los personajes", () => {
  it("cada sonido pone su boca: la «a» abre, la «u» redondea, la «m» cierra y la «f» muerde el labio", () => {
    assert.ok(maximo("aaa", "A") > 0.4 && maximo("mmm", "A") === 0);
    assert.ok(maximo("uuu", "O") > 0.6 && maximo("iii", "O") === 0);
    assert.ok(maximo("mamá", "M") > 0.5 && maximo("fofo", "F") > 0.5);
  });

  it("dura lo que se tarda en decirlo, con pausas en los signos, y acaba con la boca cerrada", () => {
    const l = pronuncia("Hoy, abandono de Hamilton en la vuelta 23 por los daños del toque. ¿Cuánto os ha costado?");
    assert.ok(l.dur > 4 && l.dur < 9, `${l.dur} s`);
    assert.ok(pronuncia("sí, sí, sí").dur > pronuncia("sisisi").dur + 0.3);
    for (const t of [-1, l.dur + 0.1]) assert.deepEqual(Object.values(l.en(t)).map((x) => Math.round(x * 100)), [0, 0, 0, 0, 0]);
    assert.equal(pronuncia("").dur, 0);
  });

  it("los labios no dan saltos entre fotogramas ni se pasan de su recorrido", () => {
    const l = lineaDeCharla(7, 2);
    let antes = l.en(0);
    for (let t = 1 / 60; t < l.dur; t += 1 / 60) {
      const b = l.en(t);
      for (const k of ["A", "E", "O", "M", "F"] as const) assert.ok(Math.abs(b[k] - antes[k]) < 0.45 && b[k] >= 0 && b[k] <= 1.2, `${k} en ${t.toFixed(2)}`);
      antes = b;
    }
  });

  it("la cara usa la boca de la frase y la cabeza acompaña sin exagerar", () => {
    const e = calcularEstadoFacialV2({ tiempo: 1, semilla: 3, habla: true, boca: { A: 0.5, E: 0.1, O: 0.2, M: 0, F: 0 } });
    assert.equal(e.visema_A, 0.5); assert.equal(e.visema_O, 0.2);
    for (let t = 0; t < 30; t += 0.1) { const c = cabezaAlHablar(t, 11); assert.ok(Math.abs(c.cabeceo) < 0.06 && Math.abs(c.giro) < 0.09 && Math.abs(c.ladeo) < 0.05); }
  });
});
