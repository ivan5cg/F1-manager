// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Luz ambiente de las salas cerradas: una habitación neutra con focos en el techo, la misma de día y de noche. Con el
// cielo del paddock las mesas blancas se quemaban de día, y las escenas sin entorno se quedaban casi a oscuras.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const porRenderer = new WeakMap<THREE.WebGLRenderer, THREE.WebGLRenderTarget>();

/** Entorno de sala de este renderer (se genera una vez y se comparte entre salas). */
export function entornoDeSala(renderer: THREE.WebGLRenderer): THREE.Texture {
  let rt = porRenderer.get(renderer);
  if (!rt) {
    const sala = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
    rt = pmrem.fromScene(sala, 0.04);
    porRenderer.set(renderer, rt);
    sala.dispose();
    pmrem.dispose();
  }
  return rt.texture;
}

/** Al cerrar la escena, antes de renderer.dispose(). */
export function sueltaEntornoDeSala(renderer: THREE.WebGLRenderer) {
  porRenderer.get(renderer)?.dispose();
  porRenderer.delete(renderer);
}
