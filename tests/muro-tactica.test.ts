import test from "node:test";
import assert from "node:assert/strict";
import { avisoUndercutAtaque, resumenTraficoSalida } from "../src/ui/muroTactica";

test("resumenTraficoSalida distingue aire limpio, justo y tráfico real ignorando compañeros", () => {
  assert.deepEqual(resumenTraficoSalida(10, []), { tipo: "limpio", etiqueta: "Aire limpio" });
  assert.deepEqual(
    resumenTraficoSalida(10, [{ abrev: "COM", gap: 9.5, player: true }, { abrev: "NOR", gap: 11 }]),
    { tipo: "limpio", etiqueta: "Aire limpio" },
  );
  const traf = resumenTraficoSalida(10, [{ abrev: "VER", gap: 9.1 }, { abrev: "LEC", gap: 7.0 }]);
  assert.equal(traf.tipo, "trafico");
  assert.equal(traf.etiqueta, "Tráfico tras VER");
  const justo = resumenTraficoSalida(10, [{ abrev: "LEC", gap: 7.5 }]);
  assert.equal(justo.tipo, "justo");
  assert.equal(justo.etiqueta, "Sale justo tras LEC");
  const limpio = resumenTraficoSalida(10, [{ abrev: "LEC", gap: 6.0 }]);
  assert.equal(limpio.tipo, "limpio");
  assert.equal(limpio.etiqueta, "Aire limpio");
});

test("avisoUndercutAtaque solo se activa cuando todas las condiciones tácticas se cumplen", () => {
  const base = {
    yaPidioParada: false,
    seco: true,
    tieneParada: true,
    vueltasHastaPlan: 3,
    rivalEnPista: true,
    fase: "abierto",
    gapNow: 18,
    after: 1.2,
  };
  assert.equal(avisoUndercutAtaque(base), true);
  assert.equal(avisoUndercutAtaque({ ...base, yaPidioParada: true }), false);
  assert.equal(avisoUndercutAtaque({ ...base, seco: false }), false);
  assert.equal(avisoUndercutAtaque({ ...base, tieneParada: false }), false);
  assert.equal(avisoUndercutAtaque({ ...base, vueltasHastaPlan: 6 }), false);
  assert.equal(avisoUndercutAtaque({ ...base, rivalEnPista: false }), false);
  assert.equal(avisoUndercutAtaque({ ...base, fase: "cerrado" }), false);
  assert.equal(avisoUndercutAtaque({ ...base, gapNow: 26 }), false);
  assert.equal(avisoUndercutAtaque({ ...base, after: 0.5 }), false);
});
