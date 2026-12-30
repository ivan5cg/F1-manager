// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// V1 · Posprocesado del paddock, como el del mapa 3D (`src/ui/map3d.ts`):
//  - q2: escena en búfer HDR, resplandor de las luces de verdad y gradación de color (curva suave, tinte por hora y
//    clima, viñeta muy ligera).
//  - q3: además, oclusión ambiental (GTAO) a media resolución: contacto bajo coches, gente, cajas y aleros.
// Si el dispositivo no puede dibujar en un búfer HDR, se desactiva solo y se sigue dibujando directo.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { TexturePass } from "three/addons/postprocessing/TexturePass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { compilaEfectos } from "../ui/precompila";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const GRADO_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uCalido: { value: 0 },
    uGris: { value: 0 },
    uNoche: { value: 0 },
    uVinieta: { value: 0.22 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uCalido, uGris, uNoche, uVinieta; varying vec2 vUv;
    void main(){
      vec2 p = vUv * 2.0 - 1.0;
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = clamp(tex.rgb, 0.0, 1.0);
      // curva S suave: más cuerpo en sombras y luces sin quemar los colores de los equipos
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.16 + 0.06 * uNoche);
      // tinte: dorado al atardecer, pizarra con lluvia o muy nublado, azul de noche
      vec3 tinte = vec3(1.0);
      tinte = mix(tinte, vec3(1.045, 1.0, 0.93), uCalido);
      tinte = mix(tinte, vec3(0.95, 0.985, 1.035), uGris * 0.8);
      tinte = mix(tinte, vec3(0.93, 0.97, 1.06), uNoche * 0.6);
      c *= tinte;
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(luma), c, 1.08 - 0.12 * uGris);
      // viñeta de objetivo, muy ligera
      c *= 1.0 - uVinieta * smoothstep(0.55, 1.45, dot(p, p));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), tex.a);
    }`,
};

export interface AmbientePost {
  /** 0-1: luz dorada de atardecer. */
  calido: number;
  /** 0-1: lluvia o cielo cubierto. */
  gris: number;
  /** 0-1: noche. */
  noche: number;
}

export interface PostPaddock {
  /** ¿Dibuja con efectos (q2 o más y el dispositivo lo admite)? */
  activo(): boolean;
  fijarCalidad(q: number): void;
  fijarTamano(anchoPx: number, altoPx: number): void;
  fijarAmbiente(a: AmbientePost): void;
  /** Llamadas de dibujo y triángulos del último dibujo de la escena (sin contar las pasadas de efectos). */
  infoEscena(): { llamadas: number; triangulos: number };
  /** Dibuja la escena con efectos; si no hay efectos, directo a pantalla. */
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  /** Pide los shaders de la escena para el destino en que se va a dibujar, sin esperarlos (ver precompila.ts).
   *  `soloVisible`: menos los de lo que está oculto. La gente (`userData.preparaOculto`) va entera: se esconde y sale al girar la cámara. */
  compila(scene: THREE.Scene, camera: THREE.Camera, soloVisible?: boolean): void;
  dispose(): void;
}

/** Como traverse, sin lo oculto; lo marcado con `preparaOculto` va entero. */
export function recorreVisible(o: THREE.Object3D, f: (o: THREE.Object3D) => void) {
  if (o.userData.preparaOculto) { o.traverse(f); return; }
  if (!o.visible) return;
  f(o);
  for (const h of o.children) recorreVisible(h, f);
}

export function crearPostPaddock(renderer: THREE.WebGLRenderer, escritorio: boolean): PostPaddock {
  let puede = renderer.capabilities.isWebGL2
    && (renderer.extensions.has("EXT_color_buffer_half_float") || renderer.extensions.has("EXT_color_buffer_float"));
  let q = 0;
  let ancho = 2;
  let alto = 2;
  let p: null | {
    rt: THREE.WebGLRenderTarget; composer: EffectComposer; ao: GTAOPass; bloom: UnrealBloomPass; grado: ShaderPass; comprobado: boolean;
  } = null;
  const ambiente: AmbientePost = { calido: 0, gris: 0, noche: 0 };
  const info = { llamadas: 0, triangulos: 0 };
  const anotar = () => {
    info.llamadas = renderer.info.render.calls;
    info.triangulos = renderer.info.render.triangles;
  };
  // En móvil la oclusión va a un tercio de resolución y con menos muestras (en escritorio, a la mitad)
  const escalaAo = escritorio ? 0.5 : 0.34;

  const crear = () => {
    const prof = new THREE.DepthTexture(2, 2, THREE.FloatType);
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: escritorio ? 4 : 2, depthTexture: prof });
    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }));
    // La escena y la cámara del GTAO se cambian en cada render (paddock o interior)
    const ao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 2, 2, { depthTexture: prof });
    ao.blendIntensity = 1.0;
    ao.updateGtaoMaterial({ samples: escritorio ? 12 : 6, distanceExponent: 1.4, distanceFallOff: 1, thickness: 1.2, scale: 1.35, radius: 1.8, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: escritorio ? 8 : 5 });
    // Umbral alto: solo resplandecen luces de verdad (pantallas, focos, ventanas de noche), no la pintura blanca
    const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.32, 0.5, 1.6);
    bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
      "vec4 texel = texture2D( tDiffuse, vUv );",
      "vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = clamp(texel.rgb, 0.0, 32.0); if (texel.r != texel.r || texel.g != texel.g || texel.b != texel.b) texel.rgb = vec3(0.0);",
    );
    const grado = new ShaderPass(GRADO_SHADER);
    for (const pase of [new TexturePass(rt.texture), ao, bloom, new OutputPass(), grado]) composer.addPass(pase);
    return { rt, composer, ao, bloom, grado, comprobado: false };
  };

  const ajustarTamano = () => {
    if (!p) return;
    p.rt.setSize(ancho, alto);
    p.composer.setSize(ancho, alto);
    // GTAO a resolución reducida (mitad en escritorio, un tercio en móvil) con el filtro bilateral manteniendo el contacto suave
    p.ao.setSize(Math.max(2, Math.floor(ancho * escalaAo)), Math.max(2, Math.floor(alto * escalaAo)));
  };

  const desactivar = (motivo: string, e?: unknown) => {
    console.warn(`Paddock: sin posprocesado (${motivo})`, e ?? "");
    puede = false;
    liberar();
  };

  const liberar = () => {
    if (!p) return;
    p.rt.depthTexture?.dispose();
    p.rt.dispose();
    p.composer.dispose?.();
    p.ao.dispose?.();
    p.bloom.dispose?.();
    p = null;
  };

  return {
    activo: () => puede && q >= 2,
    fijarCalidad(nq: number) {
      q = nq;
      if (q >= 2 && puede && !p) {
        try {
          p = crear();
          ajustarTamano();
        } catch (e) {
          desactivar("no se pudo crear", e);
        }
      }
    },
    fijarTamano(a: number, h: number) {
      ancho = Math.max(2, Math.floor(a));
      alto = Math.max(2, Math.floor(h));
      ajustarTamano();
    },
    fijarAmbiente(a: AmbientePost) {
      Object.assign(ambiente, a);
    },
    render(scene, camera) {
      if (!puede || q < 2 || !p) {
        renderer.render(scene, camera);
        anotar();
        return;
      }
      renderer.setRenderTarget(p.rt);
      renderer.render(scene, camera);
      anotar();
      if (!p.comprobado) {
        // Hay móviles que no dibujan en un búfer HDR con suavizado: no da error, se nota aquí
        p.comprobado = true;
        const gl = renderer.getContext();
        if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          renderer.setRenderTarget(null);
          desactivar("búfer HDR no admitido");
          renderer.render(scene, camera);
          return;
        }
      }
      renderer.setRenderTarget(null);
      p.ao.enabled = q >= 3;
      if (p.ao.enabled) {
        p.ao.scene = scene;
        p.ao.camera = camera;
      }
      const u = p.grado.uniforms;
      u.uCalido.value = ambiente.calido;
      u.uGris.value = ambiente.gris;
      u.uNoche.value = ambiente.noche;
      p.bloom.strength = 0.26 + 0.1 * ambiente.noche;
      p.composer.render();
    },
    compila(scene, camera, soloVisible = false) {
      try {
        const efectos = puede && q >= 2 ? p : null;
        renderer.setRenderTarget(efectos ? efectos.rt : null);
        // compile recorre también lo oculto: se le da un recorrido que se lo salta, con las luces de la escena
        if (soloVisible) renderer.compile({ traverse: (f) => recorreVisible(scene, f), traverseVisible() {} }, camera, scene);
        else renderer.compile(scene, camera);
        if (efectos) compilaEfectos(renderer, efectos.composer, [
          efectos.composer.passes[0].material, efectos.bloom.materialHighPassFilter, ...efectos.bloom.separableBlurMaterials,
          efectos.bloom.compositeMaterial, efectos.bloom.blendMaterial,
          ...(q >= 3 ? [efectos.ao.gtaoMaterial, efectos.ao.pdMaterial, efectos.ao.copyMaterial, efectos.ao.blendMaterial] : []),
        ], efectos.grado.material, camera);
      } finally { renderer.setRenderTarget(null); }
    },
    infoEscena: () => info,
    dispose: liberar,
  };
}
