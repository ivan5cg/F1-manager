import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-expect-error El proyecto usa Three.js sin @types/three.
import * as THREE from "three";
import { buildTrack } from "../src/sim/track";
import { buildTrackData, sampleTrack } from "../src/ui/map3d/trazado";
import { rettifilo } from "../src/ui/editor/rettifilo";

test("Rettifilo conserva dos metros libres sobre el eje entre las dos costuras", () => {
  const pista = buildTrack(JSON.parse(readFileSync("data/circuitos/monza.json", "utf8")));
  const t = buildTrackData(pista, "monza", null);
  const extremo = (s: number) => {
    const i = Math.round(s / t.ds);
    return { ...sampleTrack(t, i*t.ds, {}), ancho: t.W_REAL*t.wr[i], izquierdo: 9, derecho: 9 };
  };
  const capas = new Map<string, any>();
  rettifilo.montar(THREE, objeto => {
    assert.ok(objeto.geometry.attributes.position.array.every(Number.isFinite));
    capas.set(objeto.userData.editorLayer, objeto);
  }, t.cx, t.cy, extremo(rettifilo.desde), extremo(rettifilo.hasta), {});
  const rayo = new THREE.Raycaster();
  rayo.ray.direction.set(0,-1,0);
  const obstaculos = ["barreras","pianos","vallas"].map(c => capas.get(c));
  for (let s = rettifilo.desde+0.5; s < rettifilo.hasta; s++) {
    const q = sampleTrack(t, s, {});
    for (const d of [-1,0,1]) {
      rayo.ray.origin.set(q.x+d*q.rx, q.y+10, q.z+d*q.rz);
      assert.ok(rayo.intersectObject(capas.get("pista")).length, `Sin pista en s=${s}, lateral=${d}`);
      assert.equal(rayo.intersectObjects(obstaculos).length, 0, `Obstáculo en s=${s}, lateral=${d}`);
    }
  }
});
