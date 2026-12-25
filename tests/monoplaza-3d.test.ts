import assert from "node:assert/strict";
import test from "node:test";
// @ts-ignore El proyecto usa Three sin declaraciones de tipos.
import * as THREE from "three";
import { carGeometry, extractCarFromGltf, wheelGeometry } from "../src/ui/car3d";
import { VINILOS } from "../src/ui/libreasReales";

test("los vinilos y los cuatro dorsales caben en la segunda lámina sin solaparse", () => {
  const rects = Object.entries(VINILOS);
  for (const [i, [nombre, [x, y, w, h]]] of rects.entries()) {
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1024 && y + h <= 512, nombre);
    for (const [otro, [u, v, ancho, alto]] of rects.slice(i + 1)) {
      assert.ok(x + w <= u || u + ancho <= x || y + h <= v || v + alto <= y, nombre + " y " + otro);
    }
  }
});

test("las ruedas conservan el presupuesto de triángulos y los atributos de carrera", () => {
  for (const hi of [false, true]) {
    const g = wheelGeometry(hi);
    const { position, normal, color, aBrake, aWheelFx } = g.attributes;
    assert.ok(position.count / 3 <= (hi ? 2400 : 432));
    for (const a of [normal, color, aBrake, aWheelFx]) {
      assert.equal(a.count, position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    if (hi) assert.ok(color.array.some((valor: number) => valor === -1), "disco de freno");
    g.dispose();
  }
});

test("el casco del modelo integrado solo está presente con piloto", () => {
  for (const piloto of [true, false]) {
    const g = carGeometry(false, piloto);
    assert.equal(Boolean(g.userData.helmPivot), piloto);
    g.dispose();
  }
});

test("la visera del GLB acompaña al casco sin arrastrar el carbono del habitáculo", () => {
  const raiz = new THREE.Group();
  const casco = new THREE.Mesh(new THREE.OctahedronGeometry(0.125));
  casco.name = "casco";
  raiz.add(casco);
  const carbono = new THREE.BufferGeometry();
  const x = Math.sqrt(0.125 ** 2 - 0.075 ** 2);
  carbono.setAttribute("position", new THREE.Float32BufferAttribute([
    0.125, 0, 0, x, 0.075, 0, x, 0, 0.075,
    0.125, 0, 0, 0.3, 0.1, 0, 0.3, 0, 0.1,
  ], 3));
  const pieza = new THREE.Mesh(carbono);
  pieza.name = "carbono";
  raiz.add(pieza);
  const { carBase } = extractCarFromGltf(raiz);
  const colores = carBase.attributes.color;
  for (let i = colores.count - 6; i < colores.count; i++) {
    assert.equal(colores.getY(i) > 1.5, i < colores.count - 3);
  }
  carBase.dispose();
  casco.geometry.dispose();
  casco.material.dispose();
  carbono.dispose();
  pieza.material.dispose();
});

test("el DRS del GLB respeta el plano fijo y mueve juntos los vértices de la junta", () => {
  const pieza = new THREE.BufferGeometry();
  pieza.setAttribute("position", new THREE.Float32BufferAttribute([
    -2.33, 0.92, 0, -2.23, 0.86, 0.2, -2.22, 0.85, 0,
    -2.23, 0.86, 0.2, -2.22, 0.85, 0, -2.13, 0.78, 0,
    -1.92, 0.87, 0.4, -1.91, 0.87, 0.42, -1.90, 0.86, 0.4,
    3, 0.1, 0, 3, 0.1, 0.1, 3, 0.1, -0.42,
  ], 3));
  const ala = new THREE.Mesh(pieza);
  const { carBase } = extractCarFromGltf(ala);
  assert.deepEqual(Array.from(carBase.attributes.aPart.array), [3, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0]);
  carBase.dispose();
  pieza.dispose();
  ala.material.dispose();
});
