import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { cotaPeralte, escalaMonoplaza, espacioLateral, fraccionBoxes, perfilPiano, suavizarMuro } from "../src/ui/geometriaVisual";
import { TRACK_VISUALS } from "../src/ui/trackVisuals";

test("la escala de cerca conserva el tamaño del coche en pistas anchas y estrechas", () => {
  for (const w of [4.6, 6, 8.5]) {
    assert.equal(escalaMonoplaza(w, w, 25), 1);
    assert.equal(escalaMonoplaza(25, w, 25), 25 / 2.3);
    assert.ok(escalaMonoplaza(w + .01, w, 25) < 1.01);
  }
});

test("peralte del 24 % a ambos lados y cota constante tras el arcén", () => {
  const b = TRACK_VISUALS.madrid.bankings![0].angle;
  const altura = (d: number) => cotaPeralte(d, 6, b);
  assert.ok(Math.abs(altura(-6) - altura(6) - 2.88) < 1e-6);
  assert.equal(altura(9), altura(30));
  assert.equal(altura(-9), altura(-30));
});

test("el piano enlaza con la pintura, culmina a su altura y termina tras el césped", () => {
  for (const tipo of [0, 1, 2]) {
    const perfil = perfilPiano(tipo, 1.3, .075, 1.4);
    assert.equal(perfil[0][1], .031);
    assert.equal(Math.max(...perfil.map(p => p[1])), .031 + .075);
    assert.equal(perfil.at(-1)![0], 1.3 + 1.4);
    assert.ok(perfil.every(([d], i) => !i || d >= perfil[i - 1][0]));
    assert.ok(perfilPiano(tipo, 0, 0, 0).every(([d]) => d === 0));
  }
});

test("la proyección del pit lane interpola al cruzar meta y evita ramas alejadas", () => {
  const s = Float32Array.of(998, 1, 4, 998, 1);
  const d = Float32Array.of(11, 12, 13, 60, 60);
  assert.equal(fraccionBoxes(0, 1000, s, d), 1/6);
  assert.equal(fraccionBoxes(2.5, 1000, s, d), 1.5/4);
  assert.equal(fraccionBoxes(1000, 1000, s, d), fraccionBoxes(0, 1000, s, d));
});

test("el muro respeta el radio interior de una curva y el exterior queda libre", () => {
  const n = 120;
  const x = Float32Array.from({ length: n }, (_, i) => Math.cos(i * 2 * Math.PI / n) * 25);
  const z = Float32Array.from(x, (_, i) => Math.sin(i * 2 * Math.PI / n) * 25);
  const r = espacioLateral(x, z, 50 * Math.PI / n);
  assert.ok(r.der.every(d => Math.abs(d - 25) < .01));
  assert.ok(r.izq.every(d => d === 100));
});

test("un puente permite solapar tramos a distinta altura", () => {
  const x = Float32Array.of(-10, 0, 10, 10, 0, -10);
  const z = Float32Array.of(0, 0, 0, 6, 6, 6);
  assert.equal(espacioLateral(x, z, 50).der[1], 3);
  assert.ok(espacioLateral(x, z, 50, { sOver: 50, sUnder: 200 }).der[1] > 3);
});

test("el suavizado respeta los topes de espacio también junto a meta", () => {
  const limites = Float32Array.of(1, 40, 45, 50, 20, 42, 42, 40);
  const muro = limites.slice();
  suavizarMuro(muro, 3);
  assert.ok(muro.every((v, i) => v <= limites[i] && Math.abs(v - muro[(i + 1) % muro.length]) <= .72 * 3 + 1e-5));
});

test("todas las pistas generan límites laterales finitos y positivos a ambos lados", () => {
  for (const [id, perfil] of Object.entries(TRACK_VISUALS)) {
    const pista = buildTrack(JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8")));
    const x = Float32Array.from(pista.xs), z = Float32Array.from(pista.ys, y => -y);
    const r = espacioLateral(x, z, pista.ds, perfil.overpass);
    for (const lado of [r.izq, r.der]) {
      assert.equal(lado.length, x.length);
      assert.ok(lado.every(d => Number.isFinite(d) && d > 0 && d <= 100), id);
    }
  }
});
