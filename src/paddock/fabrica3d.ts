// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// La fábrica en 3D (PLAN-PADDOCK-GP.md, fase 6): carga la nave paddock/escenas/fabrica construida con Blender
// y ofrece plano general + 4 vistas fijas por zona (túnel, motor, taller, director técnico), sin paseo libre.
import * as THREE from "three";
import { esperaShaders } from "../ui/precompila";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { reducedMotion } from "../ui/visual";
import { montarInterior3D, type InteriorMontado } from "./interiores";
import { type AnimacionPersonaje, type RolPersonaje } from "./personajes";
import type { FichaVisualJefe } from "./jefes";
import type { EquipoPaddock } from "./escena";
import type { ZonaFabrica } from "../sim/fabrica";

export interface FabricaEscena3D {
  enfocarZona(zona: ZonaFabrica | null): void;
  dispose(): void;
}

interface Puesto {
  id: ZonaFabrica;
  x: number;
  y: number;
  z: number;
  yaw: number;
  rol: RolPersonaje;
  genero: "hombre" | "mujer";
}

export async function montarFabrica3D(o: {
  contenedor: HTMLElement;
  equipo: EquipoPaddock;
  fichaJefe: FichaVisualJefe;
  calidad: 0 | 1 | 2;
  semilla: number;
}): Promise<FabricaEscena3D | null> {
  let vivo = true;
  const montado: InteriorMontado | null = await montarInterior3D({
    id: "fabrica",
    equipoJugador: o.equipo,
    fichaAvatar: o.fichaJefe,
    calidad: o.calidad,
    envTex: null,
    semilla: o.semilla,
    estaVivo: () => vivo,
    sinPoblar: true,
  });
  if (!montado) return null;

  const sitio = (n: string, fb: { x: number; z: number; yaw: number }) =>
    montado.sitios.find((s) => s.nombre === n) ?? { x: fb.x, y: 0, z: fb.z, yaw: fb.yaw };

  const sAero = sitio("SITIO_aero", { x: -6.4, z: -1.4, yaw: Math.PI });
  const sMotor = sitio("SITIO_motor", { x: 5.4, z: -2.8, yaw: 2.3 });
  const sTaller = sitio("SITIO_taller", { x: -4.2, z: 4.3, yaw: Math.PI });
  const sDir = sitio("SITIO_director", { x: 6.8, z: 5.8, yaw: Math.PI });

  const puestos: Puesto[] = [
    { id: "tunel", x: sAero.x, y: sAero.y ?? 0, z: sAero.z, yaw: sAero.yaw, rol: "ingeniero", genero: "mujer" },
    { id: "motor", x: sMotor.x, y: sMotor.y ?? 0, z: sMotor.z, yaw: sMotor.yaw, rol: "ingeniero", genero: "hombre" },
    { id: "taller", x: sTaller.x, y: sTaller.y ?? 0, z: sTaller.z, yaw: sTaller.yaw, rol: "mecanico", genero: "hombre" },
    { id: "director", x: sDir.x, y: sDir.y ?? 0, z: sDir.z, yaw: sDir.yaw, rol: "jefe", genero: "hombre" },
  ];

  /** El del taller trabaja en su mesa mientras no hablas con él. */
  const reposo = (z: ZonaFabrica): AnimacionPersonaje => (z === "taller" ? "mecanico" : "parado");
  const color = o.equipo.color;
  const color2 = o.equipo.color2 ?? "#f4f4f4";
  montado.personajes.colocarEnSitios(
    puestos.map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      rol: p.rol,
      animacion: reposo(p.id),
      color,
      color2,
      genero: p.genero,
    })),
  );
  montado.personajes.situarAvatar({ x: 0, z: 14 });
  montado.personajes.avatar.grupo.visible = false;
  const indice = new Map(puestos.map((p, i) => [p.id, i] as [ZonaFabrica, number]));

  const renderer = new THREE.WebGLRenderer({ antialias: o.calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = o.calidad > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.calidad === 0 ? 1 : o.calidad === 1 ? 1.5 : 2));
  renderer.domElement.className = "pdk-canvas";
  o.contenedor.appendChild(renderer.domElement);
  montado.aplicarCalidad(o.calidad, o.calidad > 0 ? entornoDeSala(renderer) : null);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.2, 160);
  let rehacer: (() => void) | null = null;
  const redimensionar = () => {
    const w = o.contenedor.clientWidth || 1;
    const h = o.contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
    const lateral = w >= 700 && w > h;
    camera.aspect = (lateral ? w * 1.4 : w) / h;
    if (lateral) camera.setViewOffset(w * 1.4, h, w * 0.4, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(() => {
    redimensionar();
    if (typeof rehacer === "function") rehacer();
  });
  ro.observe(o.contenedor);
  redimensionar();

  type Plano = { pos: THREE.Vector3; mira: THREE.Vector3; fov: number };
  const general = (): Plano => ({
    pos: new THREE.Vector3(0, 11.2, 14.5),
    mira: new THREE.Vector3(0, 0.4, -0.4),
    fov: camera.aspect < 1 ? 62 : 48,
  });

  const planoZona = (z: ZonaFabrica): Plano => {
    const fov = camera.aspect < 1 ? 58 : 46;
    if (z === "tunel") return { pos: new THREE.Vector3(-2.4, 2.5, 1.3), mira: new THREE.Vector3(-6.8, 1.0, -4.6), fov };
    if (z === "motor") return { pos: new THREE.Vector3(2.4, 2.4, 0.8), mira: new THREE.Vector3(6.8, 1.0, -4.6), fov };
    if (z === "taller") return { pos: new THREE.Vector3(-1.4, 2.6, 7.2), mira: new THREE.Vector3(-6.8, 1.0, 3.8), fov };
    return { pos: new THREE.Vector3(3.2, 2.4, 7.8), mira: new THREE.Vector3(7.4, 1.0, 4.6), fov };
  };

  let zonaActual: ZonaFabrica | null = null;
  let objetivo = general();
  const camPos = objetivo.pos.clone();
  const camMira = objetivo.mira.clone();
  camera.fov = objetivo.fov;
  camera.updateProjectionMatrix();
  rehacer = () => {
    objetivo = zonaActual ? planoZona(zonaActual) : general();
  };

  const frustum = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  let ultimo = performance.now();
  let raf = 0;
  const bucle = () => {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
    const ahora = performance.now();
    const dt = Math.min(0.1, (ahora - ultimo) / 1000);
    ultimo = ahora;
    const k = reducedMotion() ? 1 : 1 - Math.exp(-dt * 4.5);
    camPos.lerp(objetivo.pos, k);
    camMira.lerp(objetivo.mira, k);
    if (Math.abs(camera.fov - objetivo.fov) > 0.05) {
      camera.fov += (objetivo.fov - camera.fov) * k;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(camPos);
    camera.lookAt(camMira);
    camera.updateMatrixWorld();
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    montado.actualizarMuroFrente(camera.position);
    montado.personajes.actualizar(dt, camera, frustum, false);
    renderer.render(montado.scene, camera);
  };
  camera.position.copy(camPos);
  camera.lookAt(camMira);
  void esperaShaders(renderer, () => renderer.compile(montado.scene, camera), () => vivo, 8000).then((sigue) => {
    if (sigue) raf = requestAnimationFrame(bucle);
  });

  return {
    enfocarZona(z) {
      if (zonaActual && indice.has(zonaActual)) montado.personajes.animarNpc(indice.get(zonaActual)!, reposo(zonaActual));
      zonaActual = z;
      objetivo = z ? planoZona(z) : general();
      if (z && indice.has(z)) montado.personajes.animarNpc(indice.get(z)!, "hablar");
    },
    dispose() {
      vivo = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      montado.dispose();
      sueltaEntornoDeSala(renderer);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
