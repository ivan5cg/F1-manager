import { test } from "node:test";
import assert from "node:assert/strict";
import { aperturaBoca, asentirEscucha, golpeHabla, varianteClip, type ContextoGesto } from "../src/paddock/gestos";
import { rostro } from "../src/paddock/figura3d";

const base: ContextoGesto = {
  rol: "ingeniero", semilla: 7, tiempo: 0, paraguas: false, micro: false, camarografo: false, objeto: null, charlando: false,
};
const todos = () => true;
const ninguno = () => false;

test("gestos: lo que se lleva en las manos manda sobre el clip", () => {
  assert.equal(varianteClip("andar", { ...base, paraguas: true }, todos), "paraguas_andar");
  assert.equal(varianteClip("andar_formal", { ...base, paraguas: true }, todos), "paraguas_andar_formal");
  assert.equal(varianteClip("parado", { ...base, paraguas: true }, todos), "paraguas_parado");
  assert.equal(varianteClip("andar", { ...base, rol: "periodista", camarografo: true, paraguas: true }, todos), "camara_tv_andar");
  assert.equal(varianteClip("hablar", { ...base, rol: "periodista", micro: true }, todos), "micro_entrevista");
  assert.equal(varianteClip("parado", { ...base, rol: "periodista", micro: true }, todos), "micro_parado");
  // Sentarse no cambia aunque lleve paraguas
  assert.equal(varianteClip("sentado", { ...base, paraguas: true }, todos), "sentado");
});

test("gestos: sin los clips de Blender se queda el clip básico", () => {
  for (const anim of ["parado", "andar", "hablar", "andar_formal"]) {
    for (const c of [base, { ...base, paraguas: true }, { ...base, rol: "fotografo" }, { ...base, rol: "periodista", micro: true }]) {
      assert.equal(varianteClip(anim, c, ninguno), anim);
    }
  }
});

test("gestos: quien espera cambia de postura por tramos y es determinista", () => {
  const vistos = new Set<string>();
  for (let t = 0; t < 400; t += 3) {
    const a = varianteClip("parado", { ...base, rol: "jefe", tiempo: t }, todos);
    assert.equal(a, varianteClip("parado", { ...base, rol: "jefe", tiempo: t }, todos));
    vistos.add(a);
  }
  assert.ok(vistos.has("parado") && vistos.has("manos_atras"), [...vistos].join());
  const fotos = new Set<string>();
  for (let t = 0; t < 200; t += 1) fotos.add(varianteClip("parado", { ...base, rol: "fotografo", tiempo: t }, todos));
  assert.deepEqual([...fotos].sort(), ["foto_disparar", "foto_parado"]);
  // En charla con el avatar no se pone a mirar el móvil
  assert.equal(varianteClip("parado", { ...base, objeto: "movil", charlando: true, tiempo: 5 }, todos), "parado");
});

test("gestos: la boca abre por sílabas, con pausas, y los cabeceos son pequeños", () => {
  let abiertas = 0, cerradas = 0, max = 0;
  for (let t = 0; t < 30; t += 0.01) {
    const a = aperturaBoca(t, 12);
    assert.ok(a >= 0 && a <= 1);
    max = Math.max(max, a);
    if (a > 0.3) abiertas++;
    if (a === 0) cerradas++;
    assert.ok(Math.abs(golpeHabla(t, 12)) <= 0.05 && Math.abs(asentirEscucha(t, 12)) <= 0.09);
  }
  assert.ok(max > 0.8 && abiertas > 400 && cerradas > 300, `${max} ${abiertas} ${cerradas}`);
  assert.equal(aperturaBoca(3.3, 5), aperturaBoca(3.3, 5));
});

test("rostro: el morph de la boca baja el labio y el mentón sin tocar los ojos", () => {
  const g = rostro({ color: "#ff0000", semilla: 3, rol: "ingeniero" }, false);
  const [boca] = g.morphAttributes.position;
  assert.ok(g.morphTargetsRelative);
  assert.equal(boca.count, g.attributes.position.count);
  const pos = g.attributes.position;
  let bajan = 0;
  for (let i = 0; i < boca.count; i++) {
    const y = pos.getY(i), dy = boca.getY(i);
    if (y > 0.09) assert.equal(dy, 0, "por encima de la nariz no se mueve nada");
    if (dy < -0.003) bajan++;
  }
  assert.ok(bajan > 20, String(bajan));
});
