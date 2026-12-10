// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Prueba lado a lado de los personajes (P2-P6 de PLAN-PERSONAJES.md, personajes.html): cada rol del paddock tal como
// lo monta el juego (izquierda; desde P6, ya con la ropa modular y sus accesorios) junto a su versión P3/P4 montada
// aquí o al original del paquete, en una fila y cara a cara a la altura de los ojos. Los .gltf originales están en /prueba-personajes/ (no se suben al repo), así que esta página
// solo funciona con `npm run dev`. No forma parte del juego ni de la compilación.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { crearRejilla } from "../paddock/navegacion";
import {
  ETIQUETA_ROL,
  GestorPersonajes,
  TODOS_LOS_ROLES,
  cargarRecursosPersonajes,
  type PersonajeInstancia,
  type RolPersonaje,
} from "../paddock/personajes";
import { atuendoPara, coloresPaleta, type Atuendo, type CasillaPaleta } from "../paddock/atuendos";
import { createDracoGltfLoader } from "./car3d";

const $ = (id: string) => document.getElementById(id)!;
const EQUIPO = "#e3261c", EQUIPO_2 = "#f4f4f4", OSCURO = "#23262d";
const OJOS = 1.65; // altura de la cámara en primera persona (m)
const SEP_PAR = 0.95; // distancia entre el personaje de ahora y el nuevo de cada pareja
const ESP_PAR = 3.2; // distancia entre parejas

/** Personaje nuevo: fichero, colores por material y mallas que sobran (armas). */
interface Nuevo { fichero: string; nombre: string; colores?: Record<string, string> }

/** El equivalente nuevo de cada rol, con el género de la muestra actual (i % 3 === 1 → mujer). */
const POR_ROL: Record<RolPersonaje, Nuevo> = {
  jefe: { fichero: "hombres/Suit", nombre: "Suit (corbata de equipo)", colores: { Tie: EQUIPO } },
  piloto: { fichero: "mujeres/Soldier", nombre: "Soldier (recoloreado de mono)", colores: { Swat: EQUIPO, Black: OSCURO } },
  ingeniero: { fichero: "hombres/Casual_2", nombre: "Casual_2 (polo de equipo)", colores: { LightBrown: EQUIPO, LightBlue: OSCURO } },
  mecanico: { fichero: "hombres/Worker", nombre: "Worker (recoloreado)", colores: { Worker_Vest: EQUIPO, Worker_Yellow: EQUIPO_2, LightBrown: EQUIPO_2, Brown: OSCURO, Brown2: OSCURO } },
  periodista: { fichero: "mujeres/Casual", nombre: "Casual (tal cual)" },
  fotografo: { fichero: "hombres/Casual_Hoodie", nombre: "Casual_Hoodie (tal cual)" },
  vip: { fichero: "mujeres/Formal", nombre: "Formal (vestido azul)", colores: { LimeGreen: "#1d2f5c", Red: "#161616" } },
  comisario: { fichero: "hombres/Swat", nombre: "Swat (recoloreado)", colores: { Swat: "#f2f2f2", Swat_Black: "#1b2a4a" } },
  fia: { fichero: "mujeres/Suit", nombre: "Suit (tal cual)" },
  aficionado: { fichero: "hombres/Casual_2", nombre: "Casual_2 (camiseta del equipo)", colores: { LightBrown: EQUIPO } },
};

/** P4: colores de equipo de prueba (botón «Equipo»). */
const EQUIPOS: [string, string][] = [
  ["#e3261c", "#f4f4f4"], ["#00a19c", "#1b1e24"], ["#ff8000", "#1e3a5f"], ["#00594f", "#cedc00"], ["#0067b9", "#ff87bc"],
];
let equipoIdx = 0;
const ROPAS_JEFE = ["chaqueta", "polo", "chaleco", "camisa"] as const;
/** Opciones de la persona de un rol: variante 0 es la de la pareja (mismo sexo que la muestra de ahora). */
function opcionesRol(i: number, variante: number) {
  const [color, color2] = EQUIPOS[equipoIdx];
  const genero = variante === 0 ? (i % 3 === 1 ? "mujer" : "hombre") : variante % 2 ? "mujer" : "hombre";
  return { rol: TODOS_LOS_ROLES[i], genero, color, color2, semilla: i * 10 + variante, ropaJefe: ROPAS_JEFE[variante % 4] } as const;
}

const TODOS_NUEVOS = [
  "hombres/Adventurer", "hombres/Beach", "hombres/Casual_2", "hombres/Casual_Hoodie", "hombres/Farmer", "hombres/King",
  "hombres/Punk", "hombres/Spacesuit", "hombres/Suit", "hombres/Swat", "hombres/Worker",
  "mujeres/Adventurer", "mujeres/Casual", "mujeres/Formal", "mujeres/Medieval", "mujeres/Punk", "mujeres/SciFi",
  "mujeres/Soldier", "mujeres/Suit", "mujeres/Witch", "mujeres/Worker",
];
const SOBRAN = /^(Pistol|Sword)$/;

// ---------- escena, como el paddock (escena.ts): ACES, cielo + sol, sombras y HDR de día ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
(window as any).__escenaPrueba = scene; // para inspeccionar desde la consola (página de prueba)
scene.background = new THREE.Color(0xa9c3de);
scene.add(new THREE.HemisphereLight(0xddeeff, 0x3b3d42, 0.95));
const sol = new THREE.DirectionalLight(0xfff8ec, 1.75);
sol.position.set(18, 26, 15);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
sol.shadow.bias = -0.0005;
scene.add(sol);
new HDRLoader().load(`${import.meta.env.BASE_URL}assets/env/dia.hdr`, (tex: THREE.DataTexture) => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
});

const suelo = new THREE.Mesh(
  new THREE.PlaneGeometry(120, 120),
  new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.92 }),
);
suelo.rotation.x = -Math.PI / 2;
suelo.receiveShadow = true;
scene.add(suelo);

const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
const controles = new OrbitControls(camera, renderer.domElement);
controles.enableDamping = true;

function ajustarTamano() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", ajustarTamano);
ajustarTamano();

// ---------- personajes nuevos ----------
const loader = new GLTFLoader();
const cacheGltf = new Map<string, Promise<GLTF>>();
const cargarGltf = (f: string) => {
  let p = cacheGltf.get(f);
  if (!p) cacheGltf.set(f, (p = loader.loadAsync(`/prueba-personajes/${f}.gltf`)));
  return p;
};

interface InstNueva { raiz: THREE.Object3D; mixer: THREE.AnimationMixer; parado: THREE.AnimationAction; andar: THREE.AnimationAction; clips?: THREE.AnimationClip[] }

/** Altura a la que se escalan los nuevos (la media de los de ahora, medida al cargar). */
let alturaObjetivo = 0;
const alturaPropia = new Map<string, number>();

async function crearNuevo(n: Nuevo, x: number, z: number): Promise<InstNueva> {
  const g = await cargarGltf(n.fichero);
  const raiz = cloneSkinned(g.scene);
  raiz.traverse((o) => {
    if (SOBRAN.test(o.name)) o.visible = false; // el arma puede ser un grupo con varias mallas
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.frustumCulled = false;
    m.userData.geoPlana = m.geometry;
    if (suavizado) m.geometry = geoSuave(m.geometry);
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mat) => {
      const c = (mat as THREE.MeshStandardMaterial).clone();
      c.roughness = 0.72; // como el material de paleta de los de ahora
      c.metalness = 0.08;
      const hex = n.colores?.[mat.name];
      if (hex) c.color.set(hex);
      return c;
    });
    m.material = Array.isArray(m.material) ? mats : mats[0];
  });
  if (!alturaPropia.has(n.fichero)) {
    raiz.updateMatrixWorld(true);
    alturaPropia.set(n.fichero, new THREE.Box3().setFromObject(raiz, true).max.y);
  }
  if (alturaObjetivo > 0) raiz.scale.setScalar(alturaObjetivo / alturaPropia.get(n.fichero)!);
  raiz.position.set(x, 0, z);
  scene.add(raiz);
  const mixer = new THREE.AnimationMixer(raiz);
  const clip = (nom: string) => g.animations.find((a) => a.name === nom)!;
  const parado = mixer.clipAction(clip("Idle_Neutral"));
  const andar = mixer.clipAction(clip("Walk"));
  parado.time = Math.random() * 1.5;
  parado.play();
  return { raiz, mixer, parado, andar };
}

// ---------- P3: piezas de ropa_<sexo>.glb fundidas en 1 malla con paleta ----------
interface RopaJson { anchoPaleta: number; hombre: { glb: string; hash: string; paleta: CasillaPaleta[] }; mujer: RopaJson["hombre"] }
let ropa: RopaJson;
const gltfRopa: Partial<Record<"hombre" | "mujer", GLTF>> = {};
const cacheFundidas = new Map<string, THREE.BufferGeometry>();

async function cargarRopa() {
  const base = `${import.meta.env.BASE_URL}assets/paddock/personajes/`;
  ropa = await (await fetch(`${base}ropa.json`, { cache: "no-cache" })).json();
  const { loader: draco } = await createDracoGltfLoader();
  for (const sexo of ["hombre", "mujer"] as const)
    gltfRopa[sexo] = await draco.loadAsync(`${base}${ropa[sexo].glb}?v=${ropa[sexo].hash}`);
}

function texturaPaleta(a: Atuendo): THREE.DataTexture {
  const ancho = ropa.anchoPaleta;
  const datos = new Uint8Array(ancho * 4);
  const c = new THREE.Color();
  coloresPaleta(ropa[a.sexo].paleta, a).forEach((hex, i) => {
    c.setStyle(hex, THREE.NoColorSpace); // en sRGB, como una textura de color
    datos.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
  });
  const tex = new THREE.DataTexture(datos, ancho, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function crearModular(m: Atuendo, x: number, z: number): InstNueva {
  const g = gltfRopa[m.sexo]!;
  const raiz = cloneSkinned(g.scene);
  const mallas: Record<string, THREE.SkinnedMesh> = {};
  raiz.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mallas[o.name] = o as THREE.SkinnedMesh; });
  const clave = `${m.sexo}|${m.piezas.join("|")}`;
  let geo = cacheFundidas.get(clave);
  if (!geo) {
    geo = mergeGeometries(m.piezas.map((p) => { if (!mallas[p]) throw new Error(`No hay pieza ${p}`); return mallas[p].geometry; }));
    geo.computeBoundingSphere();
    cacheFundidas.set(clave, geo!);
  }
  const base = mallas[m.piezas[1]];
  for (const malla of Object.values(mallas)) if (malla !== base) malla.removeFromParent();
  base.geometry = geo;
  base.material = new THREE.MeshStandardMaterial({ map: texturaPaleta(m), roughness: 0.72, metalness: 0.08 });
  base.castShadow = true;
  base.frustumCulled = false;
  raiz.updateMatrixWorld(true);
  const alto = new THREE.Box3().setFromObject(raiz, true).max.y;
  if (alturaObjetivo > 0 && alto > 0) raiz.scale.setScalar(alturaObjetivo / alto);
  raiz.position.set(x, 0, z);
  scene.add(raiz);
  const mixer = new THREE.AnimationMixer(raiz);
  const clip = (nom: string) => g.animations.find((a) => a.name === nom)!;
  const parado = mixer.clipAction(clip("parado")); // P5: los clips del juego, pasados a este esqueleto
  const andar = mixer.clipAction(clip("andar"));
  parado.time = Math.random() * 1.5;
  const inst = { raiz, mixer, parado, andar, clips: g.animations };
  if (clipActual) mixer.clipAction(clip(clipActual)).play();
  else if (andando) andar.play();
  else parado.play();
  return inst;
}

/** Personas de P3/P4: las 9 de las parejas, 3 variantes por rol detrás y la carga. Se rehacen al cambiar de equipo. */
const especP3: { i: number; variante: number; x: number; z: number }[] = [];
function rehacerModulares() {
  for (const m of modulares) m.raiz.removeFromParent();
  modulares.length = 0;
  for (const e of especP3) modulares.push(crearModular(atuendoPara(opcionesRol(e.i, e.variante)), e.x, e.z));
}

// ---------- montaje ----------
const modulares: InstNueva[] = [];
let verP3 = true;
const nuevos: InstNueva[] = [];
let actuales: PersonajeInstancia[] = [];
let gestor: GestorPersonajes;
const xPar = (i: number) => (i - (TODOS_LOS_ROLES.length - 1) / 2) * ESP_PAR;

async function montar() {
  await cargarRecursosPersonajes();
  const rejilla = crearRejilla(120, 120);
  gestor = new GestorPersonajes(rejilla, { color: EQUIPO, color2: EQUIPO_2, rol: "jefe" }, [], 7, { x: 0, z: -50 });
  gestor.avatar.grupo.visible = false;
  scene.add(gestor.raiz);
  actuales = gestor.crearMuestraRoles(EQUIPO, EQUIPO_2);
  actuales.forEach((p, i) => {
    p.pos = { x: xPar(i) - SEP_PAR / 2, z: 0 };
    p.grupo.position.set(p.pos.x, 0, p.pos.z);
  });
  gestor.fijarSombras(true);

  // la altura de los de ahora, para que los nuevos midan lo mismo
  gestor.actualizar(0.016, camera, new THREE.Frustum(), true);
  gestor.raiz.updateMatrixWorld(true);
  const alturas = actuales.map((p) => new THREE.Box3().setFromObject(p.grupo, true).max.y).filter((h) => h > 1);
  const medH = alturas.reduce((a, b) => a + b, 0) / Math.max(1, alturas.length);

  // los nuevos se cargan antes de escalarlos, para medir su altura propia
  await Promise.all(TODOS_NUEVOS.map(cargarGltf));
  for (const f of TODOS_NUEVOS) {
    const r = (await cargarGltf(f)).scene;
    r.updateMatrixWorld(true);
    alturaPropia.set(f, new THREE.Box3().setFromObject(r, true).max.y);
  }
  const propiasPares = TODOS_LOS_ROLES.map((r) => alturaPropia.get(POR_ROL[r].fichero)!);
  alturaObjetivo = medH;
  console.log("[personajes] altura de los de ahora (m):", alturas.map((h) => h.toFixed(2)).join(" "), "media", medH.toFixed(2));
  console.log("[personajes] altura propia de los nuevos (m):", [...alturaPropia].map(([f, h]) => `${f} ${h.toFixed(2)}`).join(", "));
  console.log("[personajes] pares:", propiasPares.map((h) => h.toFixed(2)).join(" "));

  for (let i = 0; i < TODOS_LOS_ROLES.length; i++)
    nuevos.push(await crearNuevo(POR_ROL[TODOS_LOS_ROLES[i]], xPar(i) + SEP_PAR / 2, 0));
  // al fondo, los 21 tal cual
  for (let i = 0; i < TODOS_NUEVOS.length; i++)
    nuevos.push(await crearNuevo({ fichero: TODOS_NUEVOS[i], nombre: TODOS_NUEVOS[i] }, (i - 10) * 1.3, -6));
  await cargarRopa();
  for (let i = 0; i < TODOS_LOS_ROLES.length; i++) especP3.push({ i, variante: 0, x: xPar(i) + SEP_PAR / 2, z: 0 });
  for (let i = 0; i < TODOS_LOS_ROLES.length; i++)
    for (let v = 1; v <= 3; v++) especP3.push({ i, variante: v, x: xPar(i) + (v - 2) * 0.85, z: -3 });
  rehacerModulares();
  aplicarFuente();
  vista("fila");
}

/** Muestra en las parejas los nuevos de P3 (1 malla con paleta) o los originales (4 mallas, varios materiales). */
function aplicarFuente() {
  $("fuente").textContent = verP3 ? "Nuevos: P3" : "Nuevos: originales";
  $("fuente").classList.toggle("on", verP3);
  for (let i = 0; i < TODOS_LOS_ROLES.length; i++) {
    modulares[i].raiz.visible = verP3;
    nuevos[i].raiz.visible = !verP3;
  }
  medirCoste();
  if (modo !== "fila") vista(modo);
}
$("fuente").onclick = () => { verP3 = !verP3; aplicarFuente(); };
$("equipo").onclick = () => {
  equipoIdx = (equipoIdx + 1) % EQUIPOS.length;
  $("equipo").style.borderColor = EQUIPOS[equipoIdx][0];
  rehacerModulares();
  aplicarFuente();
};

// ---------- vistas y botones ----------
let modo: "fila" | "cara" | "var" | "anim" = "fila";
let par = 0;
let andando = false;
/** P5: clip que se está probando con el botón «Clip» (todos a la vez, los de ahora y los nuevos de P3). */
const CLIPS_JUEGO = ["parado", "andar", "andar_formal", "trotar", "hablar", "sentarse", "sentado", "sentado_hablar",
  "levantarse", "mecanico", "agachado", "interactuar", "celebrar"] as const;
let clipActual: (typeof CLIPS_JUEGO)[number] | null = null;
let cargaPuesta = false;

function vista(m: "fila" | "cara" | "var" | "anim") {
  modo = m;
  $("v-fila").classList.toggle("on", m === "fila");
  $("v-cara").classList.toggle("on", m === "cara");
  $("v-var").classList.toggle("on", m === "var");
  if (m === "anim") { // cuerpo entero de la pareja, algo de lado, para revisar los clips
    const x = xPar(par);
    camera.position.set(x + 1.6, 1.25, 3.6);
    controles.target.set(x, 0.85, 0);
    $("par").innerHTML = `<b>${ETIQUETA_ROL[TODOS_LOS_ROLES[par]]}</b> · ${clipActual ?? "parado"}<br>izq.: juego · dcha.: nuevo`;
    controles.update();
    return;
  }
  if (m === "var") {
    const x = xPar(par);
    camera.position.set(x, 1.55, -0.4);
    controles.target.set(x, 1.05, -3);
    const pzs = [1, 2, 3].map((v) => atuendoPara(opcionesRol(par, v)).piezas[1].replace("_Body", "")).join(" · ");
    $("par").innerHTML = `<b>${ETIQUETA_ROL[TODOS_LOS_ROLES[par]]}</b>: 3 variantes<br>${pzs}`;
    controles.update();
    return;
  }
  if (m === "fila") {
    camera.position.set(0, OJOS, 12);
    controles.target.set(0, 1.1, 0);
    $("par").textContent = "Delante: rol a rol, ahora (izq.) y nuevo (dcha.). Al fondo: los 21 tal cual.";
  } else {
    const x = xPar(par);
    camera.position.set(x, OJOS, 1.9);
    controles.target.set(x, 1.45, 0);
    const rol = TODOS_LOS_ROLES[par];
    const piezas = atuendoPara(opcionesRol(par, 0)).piezas.join(" + ");
    $("par").innerHTML = `<b>${ETIQUETA_ROL[rol]}</b><br>izq.: juego · dcha.: ${verP3 ? piezas : POR_ROL[rol].nombre}<br>detrás: 3 variantes`;
  }
  controles.update();
}

$("v-fila").onclick = () => vista("fila");
$("v-cara").onclick = () => vista("cara");
$("v-var").onclick = () => vista("var");
$("ant").onclick = () => { par = (par + TODOS_LOS_ROLES.length - 1) % TODOS_LOS_ROLES.length; vista(modo === "fila" ? "cara" : modo); };
$("sig").onclick = () => { par = (par + 1) % TODOS_LOS_ROLES.length; vista(modo === "fila" ? "cara" : modo); };
$("anim").onclick = () => {
  andando = !andando;
  $("anim").textContent = andando ? "Parado" : "Andar";
  for (const p of actuales) gestor.reproducirAnimacion(p, andando ? "andar" : "parado");
  for (const n of [...nuevos, ...modulares]) {
    const [de, a] = andando ? [n.parado, n.andar] : [n.andar, n.parado];
    a.reset().play();
    de.crossFadeTo(a, 0.25, false);
  }
};
$("clip").onclick = () => {
  const k = clipActual ? CLIPS_JUEGO.indexOf(clipActual) + 1 : 0;
  clipActual = CLIPS_JUEGO[k % CLIPS_JUEGO.length];
  $("clip").textContent = `Clip: ${clipActual}`;
  $("clip").classList.add("on");
  vista("anim");
  for (const p of actuales) gestor.reproducirAnimacion(p, clipActual);
  for (const n of modulares) {
    const c = n.clips?.find((x) => x.name === clipActual);
    if (!c) continue;
    n.mixer.stopAllAction();
    n.mixer.clipAction(c).reset().play();
  }
};
/** Prueba de carga: 36 de ahora más y 40 nuevos más, al fondo, para ver llamadas de dibujo y triángulos. */
$("carga").onclick = async () => {
  if (cargaPuesta) return;
  cargaPuesta = true;
  $("carga").classList.add("on");
  for (let k = 0; k < 4; k++) actuales.push(...gestor.crearMuestraRoles(EQUIPO, EQUIPO_2, { x: -12, z: -12 - k * 2.5 }));
  for (let i = 0; i < 40; i++) {
    const x = 4 + (i % 10) * 2.1, z = -12 - Math.floor(i / 10) * 2.5;
    if (verP3) {
      especP3.push({ i: i % TODOS_LOS_ROLES.length, variante: 4 + i, x, z });
      modulares.push(crearModular(atuendoPara(opcionesRol(i % TODOS_LOS_ROLES.length, 4 + i)), x, z));
    }
    else nuevos.push(await crearNuevo({ fichero: TODOS_NUEVOS[i % TODOS_NUEVOS.length], nombre: "" }, x, z));
  }
};

/** Llamadas de dibujo (mallas × materiales visibles) y triángulos de un personaje, sin contar sombras. */
function coste(raiz: THREE.Object3D): { llamadas: number; tris: number } {
  let llamadas = 0, tris = 0;
  raiz.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const n = g.index ? g.index.count : g.attributes.position.count;
    llamadas += Array.isArray(m.material) ? Math.max(1, g.groups.length) : 1;
    tris += n / 3;
  });
  return { llamadas, tris };
}
let textoCoste = "";
function medirCoste() {
  const media = (xs: { llamadas: number; tris: number }[]) => ({
    llamadas: xs.reduce((a, c) => a + c.llamadas, 0) / xs.length,
    tris: xs.reduce((a, c) => a + c.tris, 0) / xs.length,
  });
  const a = media(actuales.slice(0, TODOS_LOS_ROLES.length).map((p) => coste(p.grupo)));
  const n = media((verP3 ? modulares : nuevos).slice(0, TODOS_LOS_ROLES.length).map((p) => coste(p.raiz)));
  textoCoste = `\npor persona · juego: ${a.llamadas.toFixed(1)} llamadas, ${(a.tris / 1000).toFixed(1)} k tri` +
    ` · nuevos: ${n.llamadas.toFixed(1)} llamadas, ${(n.tris / 1000).toFixed(1)} k tri`;
}

/** Normales suavizadas (sin cambiar triángulos), respetando las aristas de más de ANGULO_ARISTA. */
const ANGULO_ARISTA = (70 * Math.PI) / 180;
const cacheSuave = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
function geoSuave(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let s = cacheSuave.get(g);
  if (!s) cacheSuave.set(g, (s = toCreasedNormals(g, ANGULO_ARISTA)));
  return s;
}
let suavizado = false;
$("suave").onclick = () => {
  suavizado = !suavizado;
  $("suave").classList.toggle("on", suavizado);
  for (const n of nuevos)
    n.raiz.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.geoPlana) m.geometry = suavizado ? geoSuave(m.userData.geoPlana) : m.userData.geoPlana;
    });
};

// ---------- bucle ----------
const reloj = new THREE.Clock();
const frustum = new THREE.Frustum();
const tmpM = new THREE.Matrix4();
let fpsAcum = 0, fpsN = 0, fps = 0;

function bucle() {
  const dt = Math.min(0.1, reloj.getDelta());
  controles.update();
  if (gestor) {
    tmpM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(tmpM);
    gestor.actualizar(dt, camera, frustum, true);
  }
  for (const n of nuevos) n.mixer.update(dt);
  for (const n of modulares) n.mixer.update(dt);
  renderer.render(scene, camera);
  fpsAcum += dt; fpsN++;
  if (fpsAcum >= 0.5) { fps = fpsN / fpsAcum; fpsAcum = 0; fpsN = 0; }
  const inf = renderer.info.render;
  $("hud").textContent =
    `${fps.toFixed(0)} fps · ${inf.calls} llamadas · ${(inf.triangles / 1000).toFixed(0)} k triángulos\n` +
    `ahora: ${actuales.length} · nuevos: ${nuevos.length} originales + ${modulares.length} P3${cargaPuesta ? " (con carga)" : ""}` + textoCoste;
  requestAnimationFrame(bucle);
}

montar().catch((e) => { $("hud").textContent = `Error: ${e?.message ?? e}`; console.error(e); });
bucle();
