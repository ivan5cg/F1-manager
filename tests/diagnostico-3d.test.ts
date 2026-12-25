// @ts-nocheck (three no trae tipos en este proyecto)
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Registro, bytesTextura, percentil, resume, cuentaGpu } from "../src/ui/map3d/diagnostico";
import { Sectores, lejosDe } from "../src/ui/map3d/sectores";

test("diagnóstico: percentiles, pausas y escenas", () => {
  const ms = [...Array(98).fill(16), 40, 150];
  assert.equal(percentil(ms, 0.5), 16);
  assert.equal(percentil(ms, 0.99), 40);
  const r = resume(ms);
  assert.equal(r.pausas, 1); assert.equal(r.peor, 150); assert.equal(r.p95, 16);
  assert.equal(resume([]).fps, 0);
  const g = new Registro();
  for (const t of [100, 116, 132]) g.fotograma(t, { cam: "tele" }, 1000, 10);
  g.corta(); // el hueco de una pausa no cuenta como fotograma lento
  g.fotograma(9000, { cam: "tele" }, 1000, 10); g.fotograma(9016, { cam: "abordo" }, 500, 5);
  const i = g.informe() as any[];
  assert.deepEqual(i.map((e) => [e.cam, e.fotogramas, e.pausas, e.triangulos]), [["tele", 2, 0, 1000], ["abordo", 1, 0, 500]]);
});

test("diagnóstico: memoria de GPU por formato, niveles y liberación", () => {
  assert.equal(bytesTextura(4, 3, 4, 4), 4 * (16 + 4 + 1));
  assert.equal(bytesTextura(1, 1, 8, 8, 6), 384);
  let tex: object | null = {};
  const gl: any = {
    TEXTURE_2D: 1, TEXTURE_BINDING_2D: 2, RGBA8: 3, ARRAY_BUFFER: 4, ARRAY_BUFFER_BINDING: 5, drawingBufferWidth: 0, drawingBufferHeight: 0,
    getParameter: () => tex, getExtension: () => null, getContextAttributes: () => ({}), texStorage2D() {}, framebufferTexture2D() {}, deleteTexture() {}, bufferData() {},
  };
  const c = cuentaGpu(gl), a = tex;
  gl.texStorage2D(1, 1, 3, 16, 16);
  assert.equal(c.lee().texturas, 1024);
  gl.framebufferTexture2D(0, 0, 1, a, 0);
  assert.deepEqual([c.lee().texturas, c.lee().superficies], [0, 1024]);
  tex = {}; gl.bufferData(4, new Float32Array(10));
  assert.equal(c.lee().geometria, 40);
  gl.deleteTexture(a);
  assert.equal(c.lee().total, 40); assert.equal(c.lee().pico, 1064);
});

test("sectores: solo lo visible, un nivel cada vez y sin parpadeo en el límite", () => {
  assert.equal(lejosDe(45, 46, null), true);
  assert.equal(lejosDe(48, 46, true), true); // cerca del límite conserva el que tenía
  assert.equal(lejosDe(44, 46, false), false);
  assert.equal(lejosDe(60, 46, true), false);
  const pieza = [{ geo: new THREE.BoxGeometry(), mat: new THREE.MeshBasicMaterial() }];
  const lista = [[0, -50], [0, -1500], [0, 900], [10, -60]].map(([x, z], i) => ({ matriz: new THREE.Matrix4().makeTranslation(x, 0, z), x, y: 0, z, radio: 5, alto: 10, tam: 10, aerea: i !== 3 }));
  const s = new Sectores("arboles", lista, pieza, pieza, 46);
  const cam = new THREE.PerspectiveCamera(50, 1, 1, 5000); cam.updateMatrixWorld();
  const camara = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const v = { camara, sombras: [] as any[], posicion: cam.position, pxPorMetro: 900, aerea: false };
  const cuenta = () => s.mallas.map((m: any) => m.count); // cerca: vista, ambas, solo sombra; lejos: igual
  assert.equal(s.actualiza(v), true);
  assert.deepEqual(cuenta(), [2, 0, 0, 1, 0, 0]);
  assert.equal(s.actualiza(v), false);
  const detras = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, new THREE.Matrix4().makeRotationY(Math.PI)));
  s.actualiza({ ...v, sombras: [detras] });
  assert.equal(cuenta().reduce((a: number, b: number) => a + b, 0), 4); // el de detrás solo da sombra
  assert.equal(cuenta()[2] + cuenta()[5], 1);
  s.actualiza({ ...v, aerea: true });
  assert.deepEqual(cuenta(), [0, 0, 0, 2, 0, 0]); // sin el que pisaría la pista ensanchada
});
