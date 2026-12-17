// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Zona mixta en 3D (PLAN-PADDOCK-GP.md, fase 5): tú, de pie delante de un fondo de patrocinadores, y los periodistas al
// otro lado de una valla, con sus micrófonos. Cámaras fijas: un plano general y uno por quien habla.
//
// Provisional, sin pieza de Blender: se monta en el hueco libre de la sala de prensa de la FIA, entre la última fila de
// sillas y la pared de la puerta, y la valla y el fondo se hacen aquí con cajas y una textura dibujada. La pieza
// prevista (vallas, fondo y micros junto al centro de medios) queda pendiente (PENDIENTES.md).
import * as THREE from "three";
import { reducedMotion } from "../ui/visual";
import { montarInterior3D, type InteriorMontado } from "./interiores";
import { opcionesDeJefe, type AnimacionPersonaje, type OpcionesPersonaje, type RolPersonaje } from "./personajes";
import { opcionesDePeriodista } from "./periodistas";
import type { EquipoPaddock } from "./escena";
import type { FichaVisualJefe } from "./jefes";

export interface ZonaMixtaEscena3D {
  /** Lleva la cámara a quien habla («tu» o «per:<nombre>») o al plano general (null). */
  enfocar(id: string | null): void;
  hablar(id: string | null): void;
  dispose(): void;
}

interface Puesto { id: string; x: number; z: number; yaw: number; fz: number; rol: RolPersonaje; opciones?: Partial<OpcionesPersonaje>; color: string; color2: string; genero?: "hombre" | "mujer" }

/** El fondo de patrocinadores: el nombre de tu equipo y rótulos genéricos en damero, sobre su color. */
function texturaFondo(equipo: EquipoPaddock): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = 640;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#0d1424";
  g.fillRect(0, 0, cv.width, cv.height);
  const rotulos = [equipo.nombre.toUpperCase(), "FORMULA 1", "PADDOCK", "ZONA MIXTA"];
  const cols = 3, filas = 5, w = cv.width / cols, h = cv.height / filas;
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    const k = (f + c) % rotulos.length;
    g.fillStyle = k === 0 ? equipo.color : "#e8ecf1";
    g.font = `bold ${k === 0 ? 54 : 46}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(rotulos[k], c * w + w / 2 + (f % 2 ? w / 4 : 0) - w / 8, f * h + h / 2, w * 0.92);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function montarZonaMixta3D(o: {
  contenedor: HTMLElement;
  equipo: EquipoPaddock;
  fichaJefe: FichaVisualJefe;
  /** Los periodistas que preguntan (2 o 3). */
  periodistas: string[];
  calidad: 0 | 1 | 2;
  semilla: number;
}): Promise<ZonaMixtaEscena3D | null> {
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
  });
  if (!montado) return null;

  // ---------------------------------------------------------------- dónde: entre la última fila de sillas y la pared
  const butacas = montado.sitios.filter((s) => s.nombre.startsWith("SITIO_periodista"));
  if (!butacas.length) { montado.dispose(); return null; }
  const zFila = Math.max(...butacas.map((s) => s.z));
  const xs = butacas.map((s) => s.x);
  // (el hueco, a la izquierda del centro: lejos de la puerta y entre las dos cámaras de tele de la pieza)
  const cx = Math.min(...xs) / 2;
  const zPerio = zFila + 0.95, zValla = zFila + 1.45, zTu = zFila + 1.95, zFondo = zFila + 2.4;

  // la valla (postes, barandilla y faldón) y el fondo de patrocinadores
  const props = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.35 });
  const faldon = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.equipo.color), roughness: 0.8 });
  const ancho = 3.6;
  const caja = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    me.position.set(x, y, z);
    me.castShadow = o.calidad > 0;
    props.add(me);
  };
  caja(ancho, 0.05, 0.05, cx, 1.02, zValla, metal);
  caja(ancho, 0.04, 0.04, cx, 0.55, zValla, metal);
  for (let i = 0; i <= 4; i++) caja(0.05, 1.05, 0.05, cx - ancho / 2 + (ancho * i) / 4, 0.52, zValla, metal);
  caja(ancho, 0.42, 0.02, cx, 0.78, zValla + 0.03, faldon);
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), new THREE.MeshStandardMaterial({ map: texturaFondo(o.equipo), roughness: 0.9 }));
  fondo.position.set(cx, 1.4, zFondo);
  fondo.rotation.y = Math.PI;
  props.add(fondo);
  caja(4.3, 0.06, 0.08, cx, 2.73, zFondo + 0.02, metal);
  montado.scene.add(props);

  // ---------------------------------------------------------------- reparto
  const col2 = o.equipo.color2 ?? "#f4f4f4";
  const puestos: Puesto[] = [{ id: "tu", x: cx, z: zTu, yaw: Math.PI, fz: -1, rol: "jefe", color: o.equipo.color, color2: col2, opciones: opcionesDeJefe(o.fichaJefe, o.equipo.color, col2, { equipoId: o.equipo.id }) }];
  const n = Math.max(2, Math.min(3, o.periodistas.length));
  for (let i = 0; i < n; i++) {
    const nombre = o.periodistas[i];
    const x = cx + (i - (n - 1) / 2) * 1.05;
    puestos.push({ id: nombre ? `per:${nombre}` : `per#${i}`, x, z: zPerio, yaw: 0, fz: 1, rol: "periodista", color: "#354258", color2: "#e8ecf1", opciones: nombre ? opcionesDePeriodista(nombre) : undefined, genero: i === 1 ? "mujer" : "hombre" });
  }
  // un cámara de tele detrás, para que se vea que es la zona mixta
  if (o.calidad > 0) puestos.push({ id: "camara", x: cx + 1.9, z: zPerio - 0.6, yaw: -0.5, fz: 1, rol: "fotografo", color: "#2b2b2b", color2: "#cccccc" });
  const reposo = (): AnimacionPersonaje => "parado";
  const charla = (): AnimacionPersonaje => "hablar";
  montado.personajes.colocarEnSitios(puestos.map((p) => ({
    x: p.x, y: 0, z: p.z, yaw: p.yaw, rol: p.rol, animacion: reposo(), color: p.color, color2: p.color2, genero: p.genero ?? "hombre", opciones: p.opciones,
  })));
  montado.personajes.situarAvatar({ x: cx - 6, z: zFila - 6 });
  montado.personajes.avatar.grupo.visible = false;
  const indice = new Map(puestos.map((p, i) => [p.id, i] as [string, number]));

  // ---------------------------------------------------------------- render y cámaras fijas
  const renderer = new THREE.WebGLRenderer({ antialias: o.calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = o.calidad > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.calidad === 0 ? 1 : o.calidad === 1 ? 1.5 : 2));
  renderer.domElement.className = "pdk-canvas";
  o.contenedor.appendChild(renderer.domElement);
  montado.aplicarCalidad(o.calidad, null);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
  let rehacer: (() => void) | null = null;
  const redimensionar = () => {
    const w = o.contenedor.clientWidth || 1, h = o.contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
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
  const bajar = () => (camera.aspect < 1 ? 0.38 : 0.12);
  // general: desde la sala, por detrás de los periodistas, contigo de frente ante el fondo
  const general = (): Plano => ({
    pos: new THREE.Vector3(cx + 0.9, 1.9, zPerio - (camera.aspect < 1 ? 3.2 : 2.4)),
    mira: new THREE.Vector3(cx, camera.aspect < 1 ? 0.95 : 1.25, zTu),
    fov: camera.aspect < 1 ? 70 : 48,
  });
  const planoDe = (id: string): Plano => {
    const p = puestos[indice.get(id) ?? -1];
    if (!p) return general();
    if (p.id === "tu") {
      // (entre dos periodistas, por encima de la valla)
      return { pos: new THREE.Vector3(cx + 0.55, 1.7, zPerio - 0.4), mira: new THREE.Vector3(cx, 1.55 - bajar(), zTu), fov: camera.aspect < 1 ? 56 : 40 };
    }
    // a un periodista, desde detrás de la valla y a un lado (para que no le tape tu cabeza)
    const lado = p.x >= cx ? 0.75 : -0.75;
    return { pos: new THREE.Vector3(p.x + lado, 1.62, zFondo - 0.1), mira: new THREE.Vector3(p.x, 1.45 - bajar() * 0.6, p.z), fov: camera.aspect < 1 ? 62 : 46 };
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
  raf = requestAnimationFrame(bucle);
  if (import.meta.env?.DEV) (window as any).__zona3d = { cx, zFila, puestos, camara: () => camera.position.toArray() };

  let hablando: string | null = null;
  return {
    enfocar(id) {
      enfocado = id && indice.has(id) ? id : null;
      objetivo = enfocado ? planoDe(enfocado) : general();
    },
    hablar(id) {
      if (hablando && indice.has(hablando)) montado.personajes.animarNpc(indice.get(hablando)!, reposo());
      hablando = id;
      if (id && indice.has(id)) montado.personajes.animarNpc(indice.get(id)!, charla());
    },
    dispose() {
      vivo = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      props.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } });
      montado.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
