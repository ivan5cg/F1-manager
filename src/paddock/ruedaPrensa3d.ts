// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Rueda de prensa del jueves en 3D (PLAN-PADDOCK-GP.md, fase 4): la sala de prensa de la FIA con tú y dos jefes
// rivales en las tres sillas de ponente de la tarima (tú en el centro), la moderadora en el atril y los periodistas en
// sus filas (los habituales, delante). Cámaras fijas: un plano general desde la sala y uno por quien habla.
// Las posiciones salen de las anclas de la pieza de Blender (SITIO_ponente, USO_atril, SITIO_periodista): no hace falta
// pieza nueva. El guion y el panel los lleva src/ui/ruedaPrensa.ts.
import * as THREE from "three";
import { esperaShaders } from "../ui/precompila";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { reducedMotion } from "../ui/visual";
import { montarInterior3D, type InteriorMontado, type SitioMundo } from "./interiores";
import { opcionesDeJefe, type AnimacionPersonaje, type OpcionesPersonaje, type RolPersonaje } from "./personajes";
import { opcionesDePeriodista } from "./periodistas";
import type { EquipoPaddock } from "./escena";
import type { FichaVisualJefe } from "./jefes";

export interface RuedaEscena3D {
  /** Lleva la cámara a quien habla (su id: «tu», «r:<equipo>», «mod», «per:<nombre>») o al plano general (null). */
  enfocar(id: string | null): void;
  /** Quien habla mueve la boca y gesticula (null: nadie). */
  hablar(id: string | null): void;
  dispose(): void;
}

interface Puesto {
  id: string;
  sentado: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Hacia dónde mira. */
  fx: number;
  fz: number;
  rol: RolPersonaje;
  opciones?: Partial<OpcionesPersonaje>;
  color: string;
  color2: string;
  genero?: "hombre" | "mujer";
}

/** Altura de los ojos sobre el suelo que pisa cada uno (m). */
const OJOS_SENTADO = 1.18, OJOS_DE_PIE = 1.6;

export async function montarRuedaPrensa3D(o: {
  contenedor: HTMLElement;
  /** Tu equipo (para la sala y tu ropa). */
  equipo: EquipoPaddock;
  fichaJefe: FichaVisualJefe;
  /** Los dos jefes rivales: el primero a tu izquierda (desde la sala), el segundo a tu derecha. */
  rivales: { id: string; ficha: FichaVisualJefe; color: string; color2?: string }[];
  /** Los periodistas que preguntan (se sientan delante). */
  periodistas: string[];
  calidad: 0 | 1 | 2;
  semilla: number;
  /** Nombre del gran premio y trazado, para el fondo y las pantallas de la sala. */
  gp?: string;
  trazado?: number[][];
}): Promise<RuedaEscena3D | null> {
  let vivo = true;
  const montado: InteriorMontado | null = await montarInterior3D({
    id: "sala_prensa",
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

  // ---------------------------------------------------------------- la tarima, la sala y sus ejes
  const sillas = montado.sitios.filter((s) => s.nombre.startsWith("SITIO_ponente"));
  const butacas = montado.sitios.filter((s) => s.nombre.startsWith("SITIO_periodista"));
  if (sillas.length < 3 || !butacas.length) { montado.dispose(); return null; }
  const media = (xs: SitioMundo[]) => ({ x: xs.reduce((a, s) => a + s.x, 0) / xs.length, z: xs.reduce((a, s) => a + s.z, 0) / xs.length });
  const mesa = media(sillas), sala = media(butacas);
  const norm = (x: number, z: number) => { const l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
  const f = norm(sala.x - mesa.x, sala.z - mesa.z); // de la tarima a la sala
  const u = { x: f.z, z: -f.x }; // a lo largo de la mesa
  const enU = (s: { x: number; z: number }) => (s.x - mesa.x) * u.x + (s.z - mesa.z) * u.z;
  const enF = (s: { x: number; z: number }) => (s.x - mesa.x) * f.x + (s.z - mesa.z) * f.z;
  sillas.sort((a, b) => enU(a) - enU(b));
  const yawHacia = (fx: number, fz: number) => Math.atan2(fx, fz);
  const yawMesa = yawHacia(f.x, f.z);

  const puestos: Puesto[] = [];
  const ponente = (id: string, s: SitioMundo, ficha: FichaVisualJefe, color: string, color2: string, equipoId: string, esJugador = false) =>
    puestos.push({
      id, sentado: true, x: s.x, y: Math.max(s.y, 0.42), z: s.z, yaw: yawMesa, fx: f.x, fz: f.z, rol: "jefe", color, color2,
      opciones: opcionesDeJefe(ficha, color, color2, { equipoId, ...(esJugador ? { esJugador: true } : {}) }),
    });
  // (desde la sala: un rival a la izquierda, tú en el centro y el otro a la derecha)
  const [izq, centro, der] = [sillas[0], sillas[Math.floor(sillas.length / 2)], sillas[sillas.length - 1]];
  const col2 = o.equipo.color2 ?? "#f4f4f4";
  ponente("tu", centro, o.fichaJefe, o.equipo.color, col2, o.equipo.id);
  const [ra, rb] = o.rivales;
  if (ra) ponente(`r:${ra.id}`, izq, ra.ficha, ra.color, ra.color2 ?? "#f4f4f4", ra.id);
  if (rb) ponente(`r:${rb.id}`, der, rb.ficha, rb.color, rb.color2 ?? "#f4f4f4", rb.id);
  // la moderadora, de pie tras el atril (si la pieza no lo trae, al lado de la mesa)
  const atril = montado.anclaMundo("USO_atril");
  const pm = atril ?? { x: mesa.x + u.x * 3.2 + f.x * 0.6, y: 0.4, z: mesa.z + u.z * 3.2 + f.z * 0.6 };
  puestos.push({ id: "mod", sentado: false, x: pm.x, y: Math.max(pm.y ?? 0.4, 0.4), z: pm.z, yaw: yawMesa, fx: f.x, fz: f.z, rol: "fia", color: "#1f2b4a", color2: "#e8ecf1", genero: "mujer" });
  // los periodistas: los que preguntan en la primera fila, cerca del centro; el resto, de relleno según la calidad
  const filas = [...butacas].sort((a, b) => enF(a) - enF(b) || Math.abs(enU(a)) - Math.abs(enU(b)));
  const cuantos = Math.min(filas.length, [8, 14, 20][o.calidad]);
  filas.slice(0, cuantos).forEach((s, i) => {
    const nombre = o.periodistas[i];
    puestos.push({
      id: nombre ? `per:${nombre}` : `per#${i}`, sentado: true, x: s.x, y: s.y, z: s.z, yaw: s.yaw, fx: -f.x, fz: -f.z,
      rol: "periodista", color: "#354258", color2: "#e8ecf1", opciones: nombre ? opcionesDePeriodista(nombre) : undefined, genero: i % 3 === 1 ? "mujer" : "hombre",
    });
  });
  const reposo = (p: Puesto): AnimacionPersonaje => (p.sentado ? "sentado" : "parado");
  const charla = (p: Puesto): AnimacionPersonaje => (p.sentado ? "sentado_hablar" : "hablar");
  montado.personajes.colocarEnSitios(puestos.map((p) => ({
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, rol: p.rol, animacion: reposo(p), color: p.color, color2: p.color2,
    genero: p.genero ?? "hombre", alturaAsiento: 0.5, opciones: p.opciones,
  })));
  // el avatar no sale: tú estás sentado en la tarima
  montado.personajes.situarAvatar({ x: mesa.x - f.x * 6, z: mesa.z - f.z * 6 });
  montado.personajes.avatar.grupo.visible = false;
  const indice = new Map(puestos.map((p, i) => [p.id, i] as [string, number]));

  // ---------------------------------------------------------------- render y cámaras fijas
  const renderer = new THREE.WebGLRenderer({ antialias: o.calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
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

  type Plano = { pos: THREE.Vector3; mira: THREE.Vector3; fov: number };
  // el panel tapa la parte de abajo: se mira un poco más abajo para que las caras queden arriba
  const bajar = () => (camera.aspect < 1 ? 0.4 : 0.14);
  const alto = (p: Puesto) => p.y + (p.sentado ? OJOS_SENTADO : OJOS_DE_PIE);
  // plano general: desde la sala, por encima de las primeras filas, con la tarima entera (en vertical, más abierto)
  const general = (): Plano => {
    const d = camera.aspect < 1 ? 6.4 : 5.2;
    return {
      pos: new THREE.Vector3(mesa.x + f.x * d, 2.7, mesa.z + f.z * d),
      mira: new THREE.Vector3(mesa.x + f.x * 0.6, camera.aspect < 1 ? 0.55 : 1.0, mesa.z + f.z * 0.6),
      fov: camera.aspect < 1 ? 72 : 46,
    };
  };
  const planoDe = (id: string): Plano => {
    const p = puestos[indice.get(id) ?? -1];
    if (!p) return general();
    const ojos = alto(p);
    const d = p.rol === "periodista" ? 1.7 : 2.1;
    // (a la moderadora se la mira desde el lado de la mesa: por fuera, el foco del borde de la tarima la tapa)
    const lado = p.rol === "periodista" ? 0.45 : p.id === "mod" ? -Math.sign(enU(p) || 1) * 1.1 : 0.35;
    return {
      pos: new THREE.Vector3(p.x + p.fx * d + u.x * lado, ojos + 0.12, p.z + p.fz * d + u.z * lado),
      mira: new THREE.Vector3(p.x, ojos - 0.05 - bajar(), p.z),
      fov: camera.aspect < 1 ? 58 : 42,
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
  if (import.meta.env?.DEV) (window as any).__rueda3d = { mesa, sala, f, u, puestos, camara: () => camera.position.toArray(), mira: () => camMira.toArray() };
  let hablando: string | null = null;
  return {
    enfocar(id) {
      enfocado = id && indice.has(id) ? id : null;
      objetivo = enfocado ? planoDe(enfocado) : general();
    },
    hablar(id) {
      if (hablando && indice.has(hablando)) montado.personajes.animarNpc(indice.get(hablando)!, reposo(puestos[indice.get(hablando)!]));
      hablando = id;
      if (id && indice.has(id)) montado.personajes.animarNpc(indice.get(id)!, charla(puestos[indice.get(id)!]));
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
