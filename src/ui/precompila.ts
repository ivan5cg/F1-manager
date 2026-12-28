// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Compilar los shaders antes del primer fotograma sin parar la página (mapa 3D, paddock y escenas).
// Los shaders dependen del búfer de destino, las luces y el entorno: hay que pedirlos con los mismos con que se va a
// dibujar. Con otros se compila una tanda que nadie usa y el primer fotograma se para a compilar la buena.

import * as THREE from "three";

/** Pide los shaders de las pasadas de un EffectComposer: las `intermedias` van a su búfer y la `final`, a pantalla. */
export function compilaEfectos(renderer: THREE.WebGLRenderer, composer: any, intermedias: THREE.Material[], final: THREE.Material, camera: THREE.Camera) {
  // sin normales, como el triángulo de FullScreenQuad: con ellas el shader ya es otro
  const plano = new THREE.PlaneGeometry(2, 2).deleteAttribute("normal");
  const pantalla = (mats: THREE.Material[]) => {
    const g = new THREE.Group();
    for (const m of mats) g.add(new THREE.Mesh(plano, m));
    return g;
  };
  renderer.setRenderTarget(composer.renderTarget1);
  renderer.compile(pantalla(intermedias), camera);
  renderer.setRenderTarget(null);
  renderer.compile(pantalla([final]), camera);
  plano.dispose();
}

/**
 * Pide los shaders con `pide` y espera a que estén. Se repite mientras aparezcan nuevos (modelos que llegan entre medias).
 * Devuelve false si `vivo` deja de cumplirse. Pasado `ms` deja de esperar: el resto se compila al dibujar.
 */
export async function esperaShaders(renderer: THREE.WebGLRenderer, pide: () => void, vivo: () => boolean, ms = 20000): Promise<boolean> {
  const respira = (t: number) => new Promise((r) => setTimeout(r, t));
  const limite = performance.now() + ms, vistos = new Set();
  for (let nuevos = true; nuevos && vivo() && performance.now() < limite;) {
    pide();
    nuevos = false;
    await respira(0);
    let t = performance.now();
    for (const p of [...renderer.info.programs]) {
      if (vistos.has(p)) continue;
      vistos.add(p); nuevos = true;
      // Al sustituir un modelo provisional, Three puede retirar su programa
      // durante una espera. Un programa eliminado ya no llegará a estar listo.
      while (vivo() && renderer.info.programs.includes(p) && !p.isReady() && performance.now() < limite) { await respira(8); t = performance.now(); }
      if (!vivo()) return false;
      // Leer los uniformes obliga a acabar el shader. Sin KHR_parallel_shader_compile es aquí donde se espera: de uno en
      // uno, dejando respirar a la página entre medias, en vez de todos de golpe en el primer fotograma.
      if (renderer.info.programs.includes(p)) p.getUniforms();
      if (performance.now() - t > 12) { await respira(0); if (!vivo()) return false; t = performance.now(); }
    }
  }
  return vivo();
}

/** Espera a que la GPU acabe lo pedido, preguntándole de vez en cuando: pedirle otra cosa pararía la página. */
export async function esperaGpu(renderer: THREE.WebGLRenderer, vivo: () => boolean, ms = 20000): Promise<void> {
  const gl = renderer.getContext(), limite = performance.now() + ms, valla = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (valla && vivo() && performance.now() < limite && gl.clientWaitSync(valla, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((r) => setTimeout(r, 16));
  if (valla) gl.deleteSync(valla);
}
