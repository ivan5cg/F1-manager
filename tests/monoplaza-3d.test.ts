import assert from "node:assert/strict";
import test from "node:test";
// @ts-ignore El proyecto usa Three sin declaraciones de tipos.
import * as THREE from "three";
import { carGeometry, extractCarFromGltf, llantasEstaticas, makeWheelMaterial, planLibreas, wheelGeometry } from "../src/ui/car3d";
import { REAL_LIVERIES, VINILOS } from "../src/ui/libreasReales";
import datos from "../data/equipos-2026.json";

test("Ferrari y McLaren comparten textura móvil y respetan el orden de los pilotos", () => {
  const equipos = Array.from({ length: 11 }, (_, i) => ({ id: String(i) }));
  equipos[3] = { id: "ferrari" };
  const mclaren = { id: "mclaren", pilotos: [{ numero: 81 }, { numero: 1 }] };
  equipos[0] = mclaren;
  const atlas = planLibreas(equipos, 1024);
  assert.deepEqual(atlas.equipos, [0, 3]);
  assert.deepEqual(atlas.dorsales, [["81", "1"], ["16", "44"]]);
  assert.equal(atlas.columnas * atlas.tile, atlas.ancho);
  assert.equal(atlas.mascara, 9);
  assert.deepEqual([atlas.ancho, atlas.alto], [2048, 1536]);
});

test("toda la parrilla de 2026 lleva librea detallada con los dorsales de sus pilotos", () => {
  const { equipos } = datos;
  const atlas = planLibreas(equipos, 1024);
  assert.equal(atlas.equipos.length, equipos.length);
  assert.deepEqual([atlas.ancho, atlas.alto], [2048, 1536]);
  assert.deepEqual(equipos.filter((_, i) => atlas.halos & (1 << i)).map(e => e.id).sort(), ["alpine", "cadillac"]);
  for (const e of equipos) {
    assert.deepEqual(REAL_LIVERIES[e.id].numeros, e.pilotos.map(p => p.numero), e.id);
  }
});

test("el McLaren de exposición tiene dorsales propios y admite libreas personalizadas", () => {
  const equipo = { id: "mclaren" };
  const solo = planLibreas([equipo], 2048);
  assert.deepEqual(solo.dorsales, [["1", "81"]]);
  assert.deepEqual([solo.mascara, solo.ancho, solo.alto], [1, 1024, 1024]);
  for (const librea of [{ estilo: "franja" }, { marcas: ["Propia"] }]) {
    const propio = planLibreas([{ ...equipo, librea }], 1024);
    assert.equal(propio.mclaren, -1);
    assert.equal(propio.mascara, 0);
  }
});

test("cada equipo lleva su aro en las cuatro ruedas: multicolor el McLaren y blanco el Cadillac", () => {
  const geo = wheelGeometry(true);
  llantasEstaticas(geo, [{ id: "ferrari" }, { id: "mclaren" }, { id: "mercedes" }, { id: "cadillac" }]);
  const fx = geo.attributes.aWheelFx;
  assert.equal(fx.meshPerAttribute, 4);
  assert.deepEqual([0, 1, 2, 3].map(i => fx.getZ(i)), [0, 1, 0, 2]);
  geo.dispose();
});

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

test("el neumático sigue los focos de la sesión y la vista estática queda neutra", () => {
  const focos = { value: 0 };
  for (const enPista of [true, false]) {
    const material = makeWheelMaterial(enPista ? focos : undefined);
    const programa = { ...THREE.ShaderLib.standard, uniforms: { uFocosGoma: { value: -1 } } };
    material.onBeforeCompile(programa);
    focos.value = 0.8;
    assert.equal(programa.uniforms.uFocosGoma.value, enPista ? 0.8 : 0);
    assert.ok(programa.fragmentShader.includes("uFocosGoma * isTread"));
    material.dispose();
  }
});
