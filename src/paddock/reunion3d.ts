// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Reunión de estrategia en 3D (PLAN-PADDOCK-GP.md, fase 1): la sala de reuniones acristalada de la planta baja del
// hospitality con el reparto sentado alrededor de la mesa y cámaras fijas (un plano general y uno por persona).
//
// Reparto: tus pilotos sentados de cara a la pantalla, tú (el jefe) sentado enfrente, cada ingeniero de pista de pie
// detrás de su piloto y el estratega de pie en la cabecera. Las posiciones salen de las cuatro anclas SITIO_sentado de
// la mesa de reuniones (las más cercanas a USO_mesa_reunion): no hace falta tocar la pieza de Blender.
// El guion y el panel de diálogo los lleva src/ui/reunion.ts: aquí solo se monta la escena y se mueve la cámara.
import * as THREE from "three";
import { esperaShaders } from "../ui/precompila";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { reducedMotion } from "../ui/visual";
import { montarInterior3D, type InteriorMontado, type SitioMundo } from "./interiores";
import { opcionesDeJefe, type AnimacionPersonaje, type OpcionesPersonaje, type RolPersonaje } from "./personajes";
import { opcionesDePiloto } from "./pilotos";
import type { TonoPartida } from "./partida";
import { semblante } from "./reacciones";
import type { EquipoPaddock } from "./escena";
import type { FichaVisualJefe } from "./jefes";

export type RolReunion = "piloto" | "ingeniero" | "estratega" | "jefe";

export interface ReunionEscena3D {
  /** Lleva la cámara a quien habla (por su id) o al plano general (null). */
  enfocar(id: string | null): void;
  /** Quien habla mueve la boca y gesticula; los demás escuchan (null: nadie). */
  hablar(id: string | null, texto?: string): void;
  dispose(): void;
}

interface Puesto {
  id: string;
  sentado: boolean;
  x: number;
  z: number;
  /** Hacia dónde mira (vector unitario en el suelo). */
  fx: number;
  fz: number;
  yaw: number;
  rol: RolPersonaje;
  opciones?: Partial<OpcionesPersonaje>;
  color: string;
  color2: string;
}

/** Alturas de los ojos (m): sentado y de pie. */
const OJOS_SENTADO = 1.18, OJOS_DE_PIE = 1.6;

export async function montarReunion3D(o: {
  contenedor: HTMLElement;
  equipo: EquipoPaddock;
  fichaJefe: FichaVisualJefe;
  /** Tus pilotos: id en el guion (p. ej. «p3») y nombre (para su cara). */
  pilotos: { id: string; nombre: string; ingeniero: string }[];
  calidad: 0 | 1 | 2;
  semilla: number;
  /** Cómo llega cada uno (por su id): en el debrief, según acabó su carrera. */
  animos?: Record<string, TonoPartida>;
  /** Gran premio y trazado, para la pantalla de la sala. */
  gp?: string;
  trazado?: number[][];
}): Promise<ReunionEscena3D | null> {
  let vivo = true;
  const montado: InteriorMontado | null = await montarInterior3D({
    id: "hospitality_baja",
    equipoJugador: o.equipo,
    fichaAvatar: o.fichaJefe,
    calidad: o.calidad,
    envTex: null,
    semilla: o.semilla,
    estaVivo: () => vivo,
    sinPoblar: true,
    gp: o.gp,
    pantallas: { trazado: o.trazado },
  });
  if (!montado) return null;

  // ---------------------------------------------------------------- la mesa: sus cuatro sillas y sus ejes
  const uso = montado.anclaMundo("USO_mesa_reunion");
  const sillas = uso
    ? montado.sitios
        .filter((s) => s.nombre.startsWith("SITIO_sentado"))
        .map((s) => ({ s, d: Math.hypot(s.x - uso.x, s.z - uso.z) }))
        .filter((x) => x.d < 3.2)
        .sort((a, b) => a.d - b.d)
        .map((x) => x.s)
    : [];
  if (sillas.length < 4) { montado.dispose(); return null; }
  const [c0, c1, c2, c3] = sillas;
  const centro = { x: (c0.x + c1.x + c2.x + c3.x) / 4, z: (c0.z + c1.z + c2.z + c3.z) / 4 };
  const cerca = [c0, c1], lejos = [c2, c3]; // las dos del lado del USO (pilotos) y las dos de enfrente (el jefe)
  const mid = (a: SitioMundo, b: SitioMundo) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  const norm = (x: number, z: number) => { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
  const mc = mid(cerca[0], cerca[1]), ml = mid(lejos[0], lejos[1]);
  const v = norm(mc.x - ml.x, mc.z - ml.z); // de tu lado al de los pilotos
  let u = norm(lejos[1].x - lejos[0].x, lejos[1].z - lejos[0].z); // a lo largo de la mesa
  // el estratega va de pie en la cabecera libre (en la planta baja, la del cristal: la otra da a la escalera)
  const libre = (k: number) => montado.personajes.transitable({ x: centro.x - u.x * k, z: centro.z - u.z * k });
  if (!libre(1.8) && libre(-1.8)) u = { x: -u.x, z: -u.z };
  const enU = (s: SitioMundo) => (s.x - centro.x) * u.x + (s.z - centro.z) * u.z;
  cerca.sort((a, b) => enU(a) - enU(b));
  lejos.sort((a, b) => enU(a) - enU(b));
  // convenio de giro de las anclas: la silla mira hacia la mesa
  const ang = (x: number, z: number) => Math.atan2(x, z);
  const off = Math.abs(Math.atan2(Math.sin(cerca[0].yaw - ang(-v.x, -v.z)), Math.cos(cerca[0].yaw - ang(-v.x, -v.z)))) > Math.PI / 2 ? Math.PI : 0;
  const yawDe = (fx: number, fz: number) => ang(fx, fz) + off;

  const color = o.equipo.color, color2 = o.equipo.color2 ?? "#f4f4f4";
  const puestos: Puesto[] = [];
  o.pilotos.slice(0, 2).forEach((p, i) => {
    const s = cerca[i];
    puestos.push({ id: p.id, sentado: true, x: s.x, z: s.z, fx: -v.x, fz: -v.z, yaw: s.yaw, rol: "piloto", color, color2, opciones: opcionesDePiloto(p.nombre, color, color2, { equipoId: o.equipo.id }) });
  });
  o.pilotos.slice(0, 2).forEach((p, i) => {
    const s = cerca[i];
    const x = s.x + v.x * 0.78, z = s.z + v.z * 0.78;
    puestos.push({ id: p.ingeniero, sentado: false, x, z, fx: -v.x, fz: -v.z, yaw: yawDe(-v.x, -v.z), rol: "ingeniero", color, color2 });
  });
  {
    const x = centro.x - u.x * 1.8, z = centro.z - u.z * 1.8;
    puestos.push({ id: "estratega", sentado: false, x, z, fx: u.x, fz: u.z, yaw: yawDe(u.x, u.z), rol: "ingeniero", color, color2 });
  }
  {
    const s = lejos[1];
    puestos.push({ id: "jefe", sentado: true, x: s.x, z: s.z, fx: v.x, fz: v.z, yaw: s.yaw, rol: "jefe", color, color2, opciones: opcionesDeJefe(o.fichaJefe, color, color2, { equipoId: o.equipo.id }) });
  }
  const animoDe = (p: Puesto) => o.animos?.[p.id] ?? "normal";
  const reposo = (p: Puesto): AnimacionPersonaje => (p.sentado ? "sentado" : animoDe(p) === "crisis" ? "abatido" : animoDe(p) === "mal" ? "brazos_cruzados" : "parado");
  const charla = (p: Puesto): AnimacionPersonaje => (p.sentado ? "sentado_hablar" : "hablar");
  montado.personajes.colocarEnSitios(puestos.map((p, i) => ({
    x: p.x, y: 0, z: p.z, yaw: p.yaw, rol: p.rol, animacion: reposo(p), color: p.color, color2: p.color2,
    genero: p.rol === "ingeniero" && i % 2 === 1 ? "mujer" : "hombre", alturaAsiento: 0.52, opciones: p.opciones,
  })));
  puestos.forEach((p, i) => { const { emocion, cabizbajo } = semblante(animoDe(p)); if (emocion !== "neutra") montado.personajes.expresionDeSitio(i, emocion, reposo(p) === "abatido" ? 0 : cabizbajo * 1.3); });
  // el avatar no sale: tú eres el jefe sentado a la mesa
  montado.personajes.situarAvatar({ x: centro.x - u.x * 6, z: centro.z - u.z * 6 });
  montado.personajes.avatar.grupo.visible = false;
  const indice = new Map(puestos.map((p, i) => [p.id, i] as [string, number]));

  // ---------------------------------------------------------------- render y cámaras fijas
  const renderer = new THREE.WebGLRenderer({ antialias: o.calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3; // la sala de reuniones queda en penumbra con la luz de la planta baja
  renderer.shadowMap.enabled = o.calidad > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.calidad === 0 ? 1 : o.calidad === 1 ? 1.5 : 2));
  renderer.domElement.className = "pdk-canvas";
  o.contenedor.appendChild(renderer.domElement);
  montado.aplicarCalidad(o.calidad, o.calidad > 0 ? entornoDeSala(renderer) : null);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.2, 120);
  let rehacer: (() => void) | null = null;
  const redimensionar = () => {
    const w = o.contenedor.clientWidth || 1, h = o.contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
    // en horizontal ancho el panel va a la derecha (paddock.css): el centro de la imagen se lleva a la parte libre
    const lateral = w >= 700 && w > h;
    camera.aspect = (lateral ? w * 1.4 : w) / h;
    if (lateral) camera.setViewOffset(w * 1.4, h, w * 0.4, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(() => { redimensionar(); if (typeof rehacer === "function") rehacer(); });
  ro.observe(o.contenedor);
  redimensionar();

  /** Un plano: dónde está la cámara, a qué mira y su campo vertical (más abierto en vertical, que el móvil es estrecho). */
  type Plano = { pos: THREE.Vector3; mira: THREE.Vector3; fov: number };
  // el panel tapa la parte de abajo: se mira un poco más abajo para que las caras queden arriba
  const bajar = () => (camera.aspect < 1 ? 0.27 : 0.16);
  // plano general: picado desde detrás de tu silla, con los pilotos y sus ingenieros de cara (en horizontal, también
  // el estratega). En vertical, centrado y más abierto: si no, solo cabe una pareja.
  const general = (): Plano => camera.aspect < 1
    ? {
      pos: new THREE.Vector3(centro.x - v.x * 1.95, 2.9, centro.z - v.z * 1.95),
      mira: new THREE.Vector3(centro.x + v.x * 0.3, 0.25, centro.z + v.z * 0.3),
      fov: 76,
    }
    : {
      pos: new THREE.Vector3(centro.x - v.x * 1.95 + u.x * 0.35, 2.75, centro.z - v.z * 1.95 + u.z * 0.35),
      mira: new THREE.Vector3(centro.x + v.x * 0.85 - u.x * 0.25, 0.55, centro.z + v.z * 0.85 - u.z * 0.25),
      fov: 52,
    };
  const planoDe = (id: string): Plano => {
    const p = puestos[indice.get(id) ?? -1];
    if (!p) return general();
    const ojos = p.sentado ? OJOS_SENTADO : OJOS_DE_PIE;
    const lado = { x: p.fz, z: -p.fx };
    const d = 1.75, l = 0.5;
    return {
      pos: new THREE.Vector3(p.x + p.fx * d + lado.x * l, ojos + 0.12, p.z + p.fz * d + lado.z * l),
      mira: new THREE.Vector3(p.x, ojos - 0.05 - bajar(), p.z),
      fov: camera.aspect < 1 ? 46 : 36,
    };
  };
  let objetivo = general();
  const camPos = objetivo.pos.clone(), camMira = objetivo.mira.clone();
  camera.fov = objetivo.fov;
  camera.updateProjectionMatrix();
  let enfocado: string | null = null;
  rehacer = () => { objetivo = enfocado ? planoDe(enfocado) : general(); };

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
    if (Math.abs(camera.fov - objetivo.fov) > 0.05) { camera.fov += (objetivo.fov - camera.fov) * k; camera.updateProjectionMatrix(); }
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

  // para revisar el encuadre desde la consola (solo en desarrollo)
  if (import.meta.env?.DEV) (window as any).__reunion3d = { renderer, scene: montado.scene, camera, centro, u, v, puestos, sillas, camara: () => camera.position.toArray(), mira: () => camMira.toArray() };
  return {
    enfocar(id) {
      enfocado = id;
      objetivo = id ? planoDe(id) : general();
    },
    hablar(id, texto) {
      if (id && indice.has(id)) montado.personajes.diceSitio(indice.get(id)!, texto, charla(puestos[indice.get(id)!]), reposo(puestos[indice.get(id)!]));
      else montado.personajes.callaSitios();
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
