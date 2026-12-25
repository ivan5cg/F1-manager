// @ts-nocheck (three no trae tipos en este proyecto)
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Molde, Ocupacion, alturas, azar, pon } from "../src/ui/map3d/hd/base";
import { Sectores } from "../src/ui/map3d/sectores";

test("capa HD: su azar se repite y no depende de otro", () => {
  const a = azar("hd-spa"), b = azar("hd-spa"), c = azar("hd-monaco");
  const l = Array.from({ length: 50 }, a);
  assert.deepEqual(l, Array.from({ length: 50 }, b));
  assert.ok(l.every((x) => x >= 0 && x < 1));
  assert.notEqual(l[0], c());
});

test("capa HD: no hay hueco libre encima ni al borde de lo ya construido", () => {
  const o = new Ocupacion(1.5);
  o.triangulo([0, 0, 0], [30, 0, 0], [0, 0, 30]);
  assert.equal(o.libre(5, 5, 0), false);
  assert.equal(o.libre(-2, 5, 2.5), false, "el círculo entero cuenta, no solo el centro");
  for (let x = 1; x < 28; x += 0.5) assert.equal(o.libre(x, 1, 0), false, "sin agujeros por el muestreo");
  assert.equal(o.libre(40, 40, 3), true);
});

test("capa HD: altura del terreno medido, y null donde no llega", () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 40, 4, 0, 0, 0, 40, 40, 4, 0, 40, 4, 40, 0, 0, 40], 3));
  const y = alturas([g]);
  assert.ok(Math.abs(y(20.5, 13.2) - 2.05) < 1e-4);
  assert.equal(y(-5, 3), null); assert.equal(y(100, 3), null);
  assert.equal(alturas([])(0, 0), null);
});

test("capa HD: por debajo del tamaño mínimo la celda no se dibuja, y no parpadea en el límite", () => {
  const geo = new Molde(); geo.caja(-1, 1, 0, 1, -1, 1, 0xffffff);
  const s = new Sectores("x", [{ matriz: pon(0, 0, 0, 0), x: 0, y: 0, z: 0, radio: 1, alto: 2, tam: 2 }], [{ geo: geo.geo(), mat: new THREE.MeshBasicMaterial() }], null, 0, { lado: 30, minPx: 4, soloVista: true });
  assert.equal(s.mallas.length, 1, "soloVista no crea mallas de sombra");
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000), f = new THREE.Frustum();
  const ve = (d) => { cam.position.set(0, 1, d); cam.updateMatrixWorld(); f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); s.actualiza({ camara: f, sombras: [f], posicion: cam.position, pxPorMetro: 400, aerea: false }); return s.mallas[0].count; };
  assert.equal(ve(100), 1); // 8 px
  assert.equal(ve(210), 1, "3,8 px: ya estaba y se queda");
  assert.equal(ve(300), 0);
  assert.equal(ve(210), 0, "3,8 px: no estaba y no vuelve");
  assert.equal(ve(150), 1);
});

test("capa HD: repasar las celdas a ratos no deja huecos con el coche en marcha, y rehace mucho menos", () => {
  const g = new THREE.BoxGeometry(), mat = new THREE.MeshBasicMaterial(), lista = [];
  for (let x = -600; x <= 600; x += 12) for (let z = -600; z <= 600; z += 12) lista.push({ matriz: pon(x, 0, z, 0), x, y: 0, z, radio: 1, alto: 2, tam: 2 });
  const crea = (op) => new Sectores("x", lista, [{ geo: g, mat }], null, 0, { lado: 26, soloVista: true, ...op });
  const aRatos = crea({ aRatos: 10 }), siempre = crea({});
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000), f = new THREE.Frustum(), p = new THREE.Vector3();
  let rumbo = 0, cambiosA = 0, cambiosB = 0;
  cam.position.set(-300, 3, 0);
  for (let i = 0; i < 400; i++) {
    rumbo += 0.7 * Math.sin(i / 40) * (Math.PI / 180); // hasta 42° por segundo
    cam.position.x += 1.4 * Math.cos(rumbo); cam.position.z += 1.4 * Math.sin(rumbo); // 300 km/h
    cam.lookAt(p.set(cam.position.x + Math.cos(rumbo), 3, cam.position.z + Math.sin(rumbo))); cam.updateMatrixWorld();
    f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const v = { camara: f, sombras: [], posicion: cam.position, pxPorMetro: 400, aerea: false };
    if (aRatos.actualiza(v)) cambiosA++;
    if (siempre.actualiza(v)) cambiosB++;
    const m = aRatos.mallas[0], hay = new Set();
    for (let k = 0; k < m.count; k++) hay.add(m.instanceMatrix.array[k * 16 + 12] + "," + m.instanceMatrix.array[k * 16 + 14]);
    for (const o of lista) if (p.set(o.x, 0.5, o.z).distanceTo(cam.position) < 150 && f.containsPoint(p)) assert.ok(hay.has(o.x + "," + o.z), `falta una pieza a la vista en el fotograma ${i}`);
  }
  assert.ok(cambiosA < cambiosB / 3, `${cambiosA} frente a ${cambiosB}`);
});

test("capa HD: los circuitos de la tabla existen, se ven reconstruidos y tienen máscara de bosque o ciudad", async () => {
  const { HD } = await import("../src/ui/map3d/hd/circuitos"), { ACTIVADOS } = await import("../src/ui/map3d/reconstruidos"), { readFileSync } = await import("node:fs");
  for (const [id, c] of Object.entries(HD)) {
    assert.ok(ACTIVADOS.includes(id), `${id} no está activado`);
    const env = JSON.parse(readFileSync(`public/assets/env-tracks/${id}.json`, "utf8"));
    assert.ok(c.ciudad ? env.edificios?.length : env.bosque, `${id} no tiene con qué montar la capa`);
    assert.ok(c.ropa.length > 3 && c.asientos > 0);
  }
});
