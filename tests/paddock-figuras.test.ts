import { describe, it, test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Three.js se instala sin declaraciones de tipos en el proyecto.
import * as T from "three";
// @ts-expect-error Three.js se instala sin declaraciones de tipos en el proyecto.
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { apoyoSentado, apoyoSentadoV2, modelarCuerpo, perfilCuerpo, rostro } from "../src/paddock/figura3d";
import { volumenesPlanta, follajeInterior } from "../src/paddock/plantasEdificios";

test("El asiento centra la cadera y separa el torso del respaldo al variar la escala", () => {
  for (const mujer of [false, true]) {
    for (const escala of [0.91, 1, 1.12]) {
      const zCadera = mujer ? -0.221 : -0.206;
      const base = mujer ? 0.533 : 0.503;
      const apoyo = apoyoSentado(mujer, escala, escala, 0.52, 1);
      assert.ok(Math.abs(apoyo.z + escala * zCadera) < 0.001);
      assert.ok(Math.abs(apoyo.y + escala * base - 0.52) < 0.001);
      // En ambos GLB la parte posterior del torso alcanza -0.321 m y el respaldo empieza en -0.19.
      assert.ok(apoyo.z - 0.321 * escala > -0.19);
      const medio = apoyoSentado(mujer, escala, escala, 0.52, 0.5);
      assert.equal(medio.z, apoyo.z / 2);
      assert.equal(apoyoSentado(mujer, escala, escala, 0.52, 0).z, 0);
    }
  }
});

test("Las siluetas varían sin modificar el apoyo de los pies", () => {
  const perfiles = new Set<number>();
  for (let semilla = 1; semilla < 40; semilla++)
    perfiles.add(perfilCuerpo({ color: "#111111", semilla, rol: "periodista" }));
  assert.equal(perfiles.size, 5);
  const anchos = new Set<number>();
  for (const perfil of perfiles) {
    const geo = new T.BoxGeometry(0.3, 1.1, 0.2).translate(0, 0.55, 0);
    modelarCuerpo(geo, perfil);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.01) assert.ok(Math.abs(Math.abs(p.getX(i)) - 0.15) < 0.00001);
      else anchos.add(Math.abs(p.getX(i)));
    }
    geo.dispose();
  }
  assert.ok(anchos.size >= 4);
});

test("Los rostros son deterministas y se mantienen por debajo de 2200 triángulos", () => {
  for (const pelo of ["corto", "largo", "rapado", "ninguno"] as const) {
    const o = { color: "#eee", semilla: 8, pelo, barba: true };
    const g = rostro(o, false),
      g2 = rostro(o, false);
    assert.deepEqual(g.attributes.position.array, g2.attributes.position.array);
    for (const a of ["position", "normal", "color"]) assert.ok(g.attributes[a].array.every(Number.isFinite));
    assert.ok(g.index.count / 3 <= 2200);
    g.dispose();
    g2.dispose();
  }
});

test("Separa copas y arbustos de terraza aunque compartan una sola malla", () => {
  const g = mergeGeometries([
    new T.IcosahedronGeometry(0.42).translate(-1, 0.9, 0),
    new T.BoxGeometry(0.4, 0.35, 0.36).toNonIndexed().translate(1, 0.675, 0),
  ]);
  const cajas = volumenesPlanta(g);
  assert.equal(cajas.length, 2);
  const hojas = follajeInterior(cajas, false);
  hojas.computeBoundingBox();
  assert.ok(hojas.boundingBox.min.x < -0.9 && hojas.boundingBox.max.x > 0.9);
  assert.ok(hojas.attributes.normal.array.every(Number.isFinite));
  assert.ok(hojas.index.count / 3 < 1600);
  g.dispose();
  hojas.dispose();
});

describe("Cuerpos nuevos sentados", () => {
  it("la pelvis queda a la misma distancia del asiento en cualquier silla y talla, y de pie no se mueven", () => {
    for (const mujer of [true, false]) for (const escala of [0.95, 1, 1.05]) for (const altura of [0.44, 0.5, 0.52]) {
      const pelvis = (mujer ? 0.67 : 0.71) * escala + apoyoSentadoV2(mujer, escala, altura, 1).y;
      assert.ok(Math.abs(pelvis - altura - 0.155) < 1e-9);
      assert.equal(Math.abs(apoyoSentadoV2(mujer, escala, altura, 0).y), 0);
    }
  });
});
