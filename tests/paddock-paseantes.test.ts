// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// El paddock no se queda vacío alrededor del jugador: los figurantes lejanos y fuera de cámara vienen a cruzar su zona.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { PlanificadorAgenda } from "../src/paddock/agenda";
import { crearRejilla } from "../src/paddock/navegacion";
import { GestorPersonajes, TODOS_LOS_ROLES } from "../src/paddock/personajes";
import { construirPlanoRecinto } from "../src/paddock/mundo";

const EQUIPOS = ["ferrari", "mercedes", "redbull", "mclaren"].map((id) => ({ id, nombre: id, color: "#c02020" }));

function monta() {
  const rejilla = crearRejilla(250, 120, 1);
  const paletas = Array.from({ length: 40 }, (_, i) => ({ color: "#c02020", color2: "#ffffff", rol: TODOS_LOS_ROLES[i % TODOS_LOS_ROLES.length] }));
  const g = new GestorPersonajes(rejilla, { color: "#00a19c", rol: "jefe" }, paletas, 2026, { x: -95, z: 30 });
  g.fijarCantidad(40);
  g.fijarAgenda(new PlanificadorAgenda({ momento: "jueves", semilla: 7, lluvia: false, plano: construirPlanoRecinto(EQUIPOS as never, "mercedes") }));
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  cam.position.set(-95, 1.6, 30); cam.lookAt(-95, 1.6, -30); cam.updateMatrixWorld();
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return { g, cam, fr };
}

describe("Paseantes cerca del jugador", () => {
  it("llegan a una esquina apartada sin aparecer de golpe delante de la cámara", () => {
    const { g, cam, fr } = monta();
    const npcs = () => (g as unknown as { todos: { pos: { x: number; z: number } }[] }).todos.slice(1, 41).map((p) => p.pos);
    const cerca = () => npcs().filter((p) => Math.hypot(p.x + 95, p.z - 30) < 32).length;
    const antes = cerca(), esfera = new THREE.Sphere(new THREE.Vector3(), 0.3);
    let previas = npcs().map((p) => ({ x: p.x, z: p.z })), media = 0, pasos = 0;
    for (let i = 0; i < 900; i++) {
      g.actualizar(0.05, cam, fr);
      const ahora = npcs();
      ahora.forEach((p, k) => {
        if (Math.hypot(p.x - previas[k].x, p.z - previas[k].z) < 2) return;
        assert.equal(fr.intersectsSphere(esfera.set(new THREE.Vector3(p.x, 0.95, p.z), 0.3)), false, "un salto de sitio a la vista");
      });
      previas = ahora.map((p) => ({ x: p.x, z: p.z }));
      if (i > 400) { media += cerca(); pasos++; }
    }
    assert.ok(media / pasos >= antes + 3, `gente cerca: ${antes} al empezar, ${(media / pasos).toFixed(1)} de media`);
  });
});
