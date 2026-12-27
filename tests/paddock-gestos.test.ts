import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aperturaBoca, asentirEscucha, destelloFlash, giroCabeza, giroOjos, golpeHabla, ojeada, turnoCorrillo, varianteClip, TURNO_CORRILLO, type ContextoGesto,
} from "../src/paddock/gestos";
import { rostro, sinBoca } from "../src/paddock/figura3d";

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
  assert.equal(varianteClip("hablar", { ...base, rol: "periodista", micro: true, charlando: true }, todos), "micro_entrevista");
  // sin nadie delante no entrevista al aire
  assert.equal(varianteClip("hablar", { ...base, rol: "periodista", micro: true }, todos), "micro_parado");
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

test("gestos: en un corrillo habla uno a la vez, se turnan y quien habla mira a otro", () => {
  for (const n of [2, 3, 4]) {
    const hablan = new Set<number>();
    let previo = -1;
    let repetidos = 0;
    for (let k = 0; k < 200; k++) {
      const t = (k + 0.25) * TURNO_CORRILLO;
      const { habla, mira } = turnoCorrillo(t, 5, n);
      assert.ok(habla >= 0 && habla < n);
      assert.ok(mira >= 0 && mira < n && mira !== habla);
      // Determinista: todos los miembros calculan lo mismo con el mismo reloj
      assert.deepEqual(turnoCorrillo(t, 5, n), { habla, mira });
      if (habla === previo) repetidos++;
      previo = habla;
      hablan.add(habla);
    }
    assert.equal(hablan.size, n, `en un corrillo de ${n} hablan todos alguna vez`);
    assert.equal(repetidos, 0, "nunca repite turno seguido");
  }
  assert.deepEqual(turnoCorrillo(3, 1, 1), { habla: -1, mira: -1 });
});

test("gestos: la cabeza busca al interlocutor sin pasarse ni mirar hacia atrás", () => {
  assert.equal(giroCabeza(0), 0);
  assert.ok(giroCabeza(0.5) > 0.25 && giroCabeza(0.5) < 0.35);
  for (let a = 0; a <= Math.PI; a += 0.01) {
    assert.ok(Math.abs(giroCabeza(a)) <= 0.61);
    assert.ok(Math.abs(giroCabeza(a) + giroCabeza(-a)) < 1e-9);
    assert.ok(Math.abs(giroCabeza(a) - giroCabeza(a + 0.01)) < 0.012);
  }
  assert.equal(giroCabeza(Math.PI), 0);
  // Ángulos fuera de ±π se normalizan
  assert.ok(Math.abs(giroCabeza(0.5 + Math.PI * 2) - giroCabeza(0.5)) < 1e-9);
});

test("gestos: el flash salta unas pocas veces por disparo y muy poco tiempo", () => {
  const dur = 5;
  let encendido = 0;
  let destellos = 0;
  let antes = 0;
  for (let t = 0; t < dur; t += 0.01) {
    const v = destelloFlash(t, dur);
    assert.ok(v >= 0 && v <= 1);
    if (v > 0) encendido += 0.01;
    if (v > 0 && antes === 0) destellos++;
    antes = v;
  }
  assert.equal(destellos, 4);
  assert.ok(encendido < 0.5);
  assert.equal(destelloFlash(0, 0), 0);
  assert.equal(destelloFlash(1.5, dur), destelloFlash(1.5 + dur, dur));
});

test("rostro: el morph «mirar» mueve solo iris, pupila y brillo hacia un lado", () => {
  for (const o of [{ color: "#ff0000", semilla: 3, rol: "ingeniero" as const }, { color: "#ff0000", semilla: 8, rol: "jefe" as const, nombre: "Toto Wolff" }]) {
    const g = rostro(o, false);
    assert.equal(g.morphAttributes.position.length, 2);
    const [, mirar] = g.morphAttributes.position;
    const pos = g.attributes.position;
    let mueven = 0;
    for (let i = 0; i < mirar.count; i++) {
      const dx = mirar.getX(i);
      if (!dx && !mirar.getY(i) && !mirar.getZ(i)) continue;
      mueven++;
      assert.ok(dx > 0.003 && dx < 0.006, "se desplaza unos milímetros hacia +X");
      assert.equal(mirar.getY(i), 0);
      // Solo en la zona de los ojos, delante de la cara
      assert.ok(Math.abs(pos.getY(i) - 0.11) < 0.012 && pos.getZ(i) > 0.1, `${pos.getY(i)} ${pos.getZ(i)}`);
    }
    assert.ok(mueven > 40, String(mueven));
  }
  // Las piezas que se funden con la cara llevan los mismos dos morphs, vacíos
  const gorra = sinBoca({ attributes: { position: { count: 8 } }, morphAttributes: {} } as never) as unknown as {
    morphAttributes: { position: { count: number; array: Float32Array }[] };
  };
  assert.equal(gorra.morphAttributes.position.length, 2);
  for (const m of gorra.morphAttributes.position) {
    assert.equal(m.count, 8);
    assert.ok(m.array.every((v) => v === 0));
  }
});

test("gestos: los ojos se adelantan a la cabeza y, sin nadie a quien mirar, echan vistazos", () => {
  assert.equal(giroOjos(0), 0);
  assert.ok(Math.abs(giroOjos(0.21) - 0.5) < 1e-9);
  assert.equal(giroOjos(1), 1);
  assert.equal(giroOjos(-1), -1);
  let quietos = 0;
  let cambios = 0;
  let antes = ojeada(0, 4);
  for (let t = 0; t < 120; t += 0.05) {
    const v = ojeada(t, 4);
    assert.ok(Math.abs(v) <= 0.4);
    if (v === 0) quietos++;
    if (v !== antes) cambios++;
    antes = v;
  }
  assert.ok(quietos > 800 && quietos < 2100, `casi siempre al frente, a ratos a un lado (${quietos})`);
  assert.ok(cambios > 15 && cambios < 120, String(cambios));
  assert.equal(ojeada(7.3, 4), ojeada(7.3, 4));
});
