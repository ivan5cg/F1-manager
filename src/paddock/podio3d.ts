// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Podio en 3D tras la carrera o la sprint: la ceremonia rodada como en la tele. El ganador levanta su trofeo, después el
// segundo y el tercero, champán y confeti, con su equipo abajo junto al coche. Va dentro de la pantalla de resultados
// (podium.ts), que conserva el podio dibujado si esto no se puede montar.
//
// El decorado, los trofeos y la botella salen de scripts/blender/podio.py (assets/podio/podio.glb); la gorra, de caras.py.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { esperaGpu, esperaShaders } from "../ui/precompila";
import { getSharedDracoGltfLoader, loadCarAssets } from "../ui/car3d";
import { FONT } from "../ui/livery";
import { reducedMotion } from "../ui/visual";
import { monoplazasEstaticos } from "./garajes3d";
import { crearRejilla } from "./navegacion";
import { GestorPersonajes, type AnimacionPersonaje } from "./personajes";
import { cargarRecursosV2 } from "./personajesV2";
import { ponComplemento } from "./carasV2";
import { equipacionDe, luminanciaHex } from "./equipaciones";
import { opcionesDePiloto } from "./pilotos";
import { crearPostPaddock } from "./post3d";

export interface EquipoPodio { id: string; nombre: string; color: string; color2?: string; librea?: unknown }

export interface OpcionesPodio3D {
  contenedor: HTMLElement;
  /** Primero, segundo y tercero; `bandera` es el código de su país («es»), si se conoce. */
  pilotos: { nombre: string; equipo: EquipoPodio; bandera?: string }[];
  /** De qué equipo es la gente de abajo. */
  aficion: EquipoPodio;
  /** Rótulo del frente: «GP de Italia». */
  titulo: string;
  /** Silueta del circuito, para el relieve del muro. */
  trazado: [number, number][];
  calidad: 0 | 1 | 2 | 3;
  semilla: number;
}

/** Cajones del 1.º, 2.º y 3.º (los mismos que en podio.py) y alturas de referencia. */
const CAJONES = [{ x: 0, alto: 0.8 }, { x: -1.86, alto: 0.52 }, { x: 1.86, alto: 0.32 }];
const CALLE = -2.7, Z_PILOTO = -0.42;
const arco = (x: number, flecha: number) => flecha * (1 - (x / 5.5) ** 2);

/** Guion, en segundos. A partir de T_FIN se repite desde T_BUCLE. */
const T_TROFEO = [3.4, 8.2, 11.4], T_CHAMPAN = 17.5, T_FIN_CHAMPAN = 28, T_BUCLE = 12.5, T_FIN = 36;

/** Un plano: qué mira, cuántos metros tienen que caber y cómo se mueve la cámara alrededor (radianes) mientras dura. */
interface Plano { t: number; mira: number[]; hasta?: number[]; ancho: number; alto: number; giro: [number, number]; pica: [number, number]; aire?: [number, number] }
const PLANOS: Plano[] = [
  { t: 0, mira: [0, -0.7, 0.6], hasta: [0, 1.0, 0], ancho: 5.4, alto: 5.0, giro: [0.34, 0.1], pica: [-0.02, 0.05], aire: [1.18, 1] },
  { t: T_TROFEO[0] - 0.2, mira: [0, 2.45, Z_PILOTO], hasta: [0, 2.62, Z_PILOTO], ancho: 1.3, alto: 1.95, giro: [-0.34, -0.12], pica: [-0.1, -0.06], aire: [1.12, 1] },
  { t: T_TROFEO[1] - 0.3, mira: [-1.86, 2.32, Z_PILOTO], ancho: 1.3, alto: 1.9, giro: [0.12, 0.34], pica: [-0.05, -0.09] },
  { t: T_TROFEO[2] - 0.3, mira: [1.86, 1.72, Z_PILOTO], hasta: [1.86, 1.82, Z_PILOTO], ancho: 1.2, alto: 1.6, giro: [-0.12, -0.34], pica: [-0.05, -0.09] },
  { t: 14.4, mira: [0, 1.15, 0], ancho: 5.8, alto: 5.3, giro: [-0.16, 0.08], pica: [0.03, 0.06] },
  { t: 21, mira: [-0.2, 1.75, Z_PILOTO], ancho: 3.1, alto: 2.4, giro: [0.62, 0.42], pica: [-0.05, 0.02] },
  { t: 25, mira: [0, 1.15, 0], ancho: 5.8, alto: 5.3, giro: [0.26, 0], pica: [0.12, 0.05] },
  { t: 30, mira: [0, 2.6, Z_PILOTO], ancho: 1.3, alto: 1.95, giro: [0.3, 0.12], pica: [-0.08, -0.04] },
  { t: 33, mira: [0, 1.15, 0], ancho: 5.8, alto: 5.3, giro: [0.1, 0.02], pica: [0.05, 0.05] },
];

function lienzo(w: number, h: number, pinta: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pinta(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Quita el casco del coche: su piloto está en el podio. La malla lo marca en el verde del color (entre 1,5 y 4,5). */
function vaciaCabina(g: THREE.BufferGeometry) {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) if (c.getY(i) >= 1.5 && c.getY(i) < 4.5) p.setXYZ(i, 0, 0.3, 0);
  p.needsUpdate = true;
}

let decoradoP: Promise<THREE.Group> | null = null;
/** Plantilla del decorado (se carga una vez). */
function cargaDecorado(): Promise<THREE.Group> {
  decoradoP ??= getSharedDracoGltfLoader()
    .then((l) => l.loadAsync(`${import.meta.env.BASE_URL}assets/podio/podio.glb`))
    .then((g) => g.scene)
    .catch((e) => { decoradoP = null; throw e; });
  return decoradoP;
}
const cargaCielo = (): Promise<THREE.DataTexture | null> =>
  new Promise((ok) => new HDRLoader().load(`${import.meta.env.BASE_URL}assets/env/tarde.hdr`, ok, undefined, () => ok(null)));

const cargaBandera = (codigo?: string): Promise<HTMLImageElement | null> => new Promise((ok) => {
  if (!codigo) { ok(null); return; }
  const im = new Image();
  im.onload = () => ok(im); im.onerror = () => ok(null);
  im.src = `${import.meta.env.BASE_URL}assets/flags/${codigo}.svg`;
});

export async function montarPodio3D(o: OpcionesPodio3D): Promise<{ dispose(): void } | null> {
  if (o.pilotos.length < 3) return null;
  const pilotos = o.pilotos.slice(0, 3);
  const [recursos, plantilla, cielo, ...banderas] = await Promise.all([
    cargarRecursosV2(), cargaDecorado(), cargaCielo(), ...pilotos.map((p) => cargaBandera(p.bandera)),
    document.fonts?.load(`italic 900 40px ${FONT}`).catch(() => null),
  ]);
  if (!o.contenedor.isConnected) { cielo?.dispose(); return null; }
  const quieto = reducedMotion(), q = o.calidad, sombras = q > 0;
  const escritorio = !matchMedia("(pointer: coarse)").matches;
  let vivo = true;
  const sueltos: { dispose(): void }[] = [];
  const guarda = <T extends { dispose(): void }>(x: T): T => { sueltos.push(x); return x; };

  const renderer = new THREE.WebGLRenderer({ antialias: q === 1, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  renderer.shadowMap.enabled = sombras;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const densidad = Math.min(window.devicePixelRatio || 1, [1, 1.5, 2, 2][q]);
  renderer.setPixelRatio(densidad);
  renderer.domElement.className = "podio3d-lienzo";
  o.contenedor.appendChild(renderer.domElement);
  const post = crearPostPaddock(renderer, escritorio);
  post.fijarAmbiente({ calido: 0.25, gris: 0, noche: 0 });
  post.fijarCalidad(q);

  // ---------------------------------------------------------------- luz y cielo
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fb4d8);
  if (cielo) {
    cielo.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer), rt = guarda(pm.fromEquirectangular(cielo));
    pm.dispose();
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.3;
    scene.background = guarda(cielo);
    scene.backgroundBlurriness = 0.02;
    scene.backgroundIntensity = 0.5;
  }
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6b5f55, cielo ? 0.2 : 0.85));
  const sol = new THREE.DirectionalLight(0xffe2bd, 1.25);
  sol.position.set(-7.5, 8.4, 13);
  sol.target.position.set(0, 0.6, 0.5);
  sol.castShadow = sombras;
  Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 7, bottom: -6, near: 1, far: 34 });
  sol.shadow.mapSize.setScalar(q >= 2 ? 2048 : 1024);
  sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.025;
  sol.shadow.radius = 2.5;
  scene.add(sol, sol.target);
  // contra desde atrás y arriba: despega a los pilotos del muro
  const contra = new THREE.DirectionalLight(0xbfd6ff, 0.55);
  contra.position.set(5, 7, -6);
  scene.add(contra);

  // ---------------------------------------------------------------- decorado
  const color = (c: string) => new THREE.Color(c);
  const colorVivo = (e: EquipoPodio) => color(e.color), ganador = pilotos[0].equipo;
  const decorado = plantilla.clone(true);
  const piezas: Record<string, THREE.Object3D> = {};
  const mats = new Map<THREE.Material, THREE.Material>();
  const sinSombra = new Map<THREE.Material, THREE.Material>();
  const matPropio = (m: THREE.Material) => {
    if (!mats.has(m)) {
      const c = guarda(m.clone());
      for (const k of ["map", "normalMap", "roughnessMap"]) if (c[k]) c[k].anisotropy = 8;
      const n = /^EQUIPO_(\d)/.exec(c.name);
      if (n) c.color.copy(colorVivo(pilotos[+n[1] - 1].equipo));
      if (c.name === "LUZ") { c.emissive.set(0xffe6c4); c.emissiveIntensity = 1.75; }
      if (c.name === "CRISTAL") { c.envMapIntensity = 1.6; c.color.set(0x0c1519); }
      if (["ORO", "PLATA", "BRONCE", "ACERO", "ALUMINIO"].includes(c.name)) {
        c.envMapIntensity = 1.5;
        if (!cielo) c.metalness = 0.3;
      }
      mats.set(m, c);
    }
    return mats.get(m)!;
  };
  decorado.traverse((m) => {
    if (!m.isMesh) return;
    m.material = matPropio(m.material);
    if (m.material.aoMap && !m.geometry.attributes.uv1) {
      // las piezas sueltas comparten material con el decorado, pero no tienen sombras horneadas
      if (!sinSombra.has(m.material)) { const c = guarda(m.material.clone()); c.aoMap = null; sinSombra.set(m.material, c); }
      m.material = sinSombra.get(m.material);
    }
    if (/muro/.test(m.name + m.parent?.name) && m.material.name === "ANTRACITA") {
      // baño de luz de las dos tiras del muro: cálida desde arriba y del color del ganador desde abajo
      const mat = m.material = guarda(m.material.clone()), u = { uBano: { value: colorVivo(ganador).lerp(color("#ffffff"), 0.15) } };
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMuro; varying float vCara;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMuro = position; vCara = normal.z;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMuro; varying float vCara; uniform vec3 uBano;")
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            totalEmissiveRadiance += (uBano * 0.34 * exp(-max(0.0, vMuro.y) * 1.05) + vec3(1.0, 0.80, 0.58) * 0.30 * exp(-max(0.0, 5.05 - vMuro.y) * 1.25)) * (0.18 + 0.82 * vCara * vCara);`);
      };
      mat.customProgramCacheKey = () => "podio_muro";
    }
    const luz = m.material.name === "LUZ";
    m.castShadow = sombras && !luz && m.material.name !== "CRISTAL";
    m.receiveShadow = sombras && !luz;
  });
  for (const n of ["VALLA", "TABLON_1", "TABLON_2", "TABLON_3", "TROFEO_1", "TROFEO_2", "TROFEO_3", "BOTELLA"]) {
    piezas[n] = decorado.getObjectByName(n)!;
    piezas[n]?.removeFromParent();
  }
  scene.add(decorado);

  // vallas a los lados del equipo y carteles del parque cerrado
  const instancias = (obj: THREE.Object3D, sitios: { x: number; z: number; giro: number }[]) => {
    obj.updateMatrixWorld(true);
    obj.traverse((m) => {
      if (!m.isMesh) return;
      const im = guarda(new THREE.InstancedMesh(m.geometry, m.material, sitios.length));
      sitios.forEach((s, i) => im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(s.giro).setPosition(s.x, CALLE, s.z).multiply(m.matrixWorld)));
      im.castShadow = im.receiveShadow = sombras;
      im.computeBoundingSphere();
      scene.add(im);
    });
  };
  if (piezas.VALLA) instancias(piezas.VALLA, [
    ...[-1, 1].flatMap((s) => [3.3, 5.5, 7.7].map((z) => ({ x: s * 4.35, z, giro: Math.PI / 2 }))),
    ...[-1, 1].flatMap((s) => [5.45, 7.65, 9.85, 12.05].map((x) => ({ x: s * x, z: 2.95, giro: 0 }))),
  ]);
  [0, -6.4, 6.4].forEach((x, i) => { if (piezas[`TABLON_${i + 1}`]) instancias(piezas[`TABLON_${i + 1}`], [{ x: x + 1.02, z: 8.35, giro: 0.12 }]); });

  // rótulo del gran premio, luminoso, siguiendo la curva del frente
  const curvo = (ancho: number, alto: number, x0: number, y: number, z: (x: number) => number, mat: THREE.Material) => {
    const g = guarda(new THREE.PlaneGeometry(ancho, alto, 40, 1)), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, z(p.getX(i) + x0));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(x0, y, 0);
    scene.add(m);
    return m;
  };
  const rotulo = guarda(lienzo(2048, 256, (g) => {
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
    g.font = `italic 900 190px ${FONT}`;
    g.fillText(o.titulo.toUpperCase(), 1024, 136, 1960);
  }));
  curvo(7.4, 0.925, 0, -1.08, (x) => 1.775 + arco(x, 0.55), guarda(new THREE.MeshStandardMaterial({ map: rotulo, alphaMap: null, transparent: true, emissive: 0xffffff, emissiveMap: rotulo, emissiveIntensity: 0.35, roughness: 0.4, depthWrite: false })));

  // el trazado del circuito en relieve sobre las lamas, con su luz por detrás
  if (o.trazado.length > 8) {
    const xs = o.trazado.map((p) => p[0]), ys = o.trazado.map((p) => p[1]);
    const [ax, bx, ay, by] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const e = Math.min(5.6 / (bx - ax), 2.7 / (by - ay));
    const puntos = o.trazado.map(([x, y]) => {
      const px = (x - (ax + bx) / 2) * e;
      return new THREE.Vector3(px, 2.35 + (y - (ay + by) / 2) * e, -2.36 - arco(px, 0.4));
    });
    const linea = new THREE.CatmullRomCurve3(puntos, true);
    const relieve = new THREE.Mesh(guarda(new THREE.TubeGeometry(linea, 420, 0.03, 8, true)), guarda(new THREE.MeshStandardMaterial({ color: 0x7d848f, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.6 })));
    relieve.castShadow = sombras;
    const halo = new THREE.Mesh(guarda(new THREE.TubeGeometry(linea, 420, 0.018, 5, true)), guarda(new THREE.MeshBasicMaterial({ color: colorVivo(pilotos[0].equipo).lerp(color("#ffffff"), 0.35).multiplyScalar(1.5) })));
    halo.position.z = -0.045;
    scene.add(relieve, halo);
  }

  // ---------------------------------------------------------------- banderas
  const ondea = { value: 0 };
  const telas: { malla: THREE.Mesh; y: number }[] = [];
  const cuelga = [{ x: 0, a: 1.74 }, { x: -2.05, a: 1.5 }, { x: 2.05, a: 1.5 }];
  pilotos.forEach((p, i) => {
    const im = banderas[i];
    if (!im) return;
    const { x, a } = cuelga[i], alto = a * 0.66;
    const mat = guarda(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.82, map: guarda(lienzo(768, 512, (g) => g.drawImage(im, 0, 0, 768, 512))) }));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = ondea;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;")
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          float cae = 0.5 - uv.y * 0.5; float f1 = position.x * 5.2 - uT * 2.1 + uv.y * 1.6 + ${(i * 1.7).toFixed(1)}, f2 = position.x * 11.0 + uT * 1.3 - uv.y * 3.0;
          objectNormal = normalize(vec3(-(cos(f1) * 0.34 + cos(f2) * 0.13) * (0.25 + cae), 0.0, 1.0));`)
        .replace("#include <begin_vertex>", "vec3 transformed = position; transformed.z += (sin(f1) * 0.062 + sin(f2) * 0.012) * (0.25 + cae * 1.5);");
    };
    mat.customProgramCacheKey = () => `bandera${i}`;
    const m = new THREE.Mesh(guarda(new THREE.PlaneGeometry(a, alto, 36, 16)), mat);
    m.castShadow = sombras;
    m.position.set(x, 0, -2.16);
    scene.add(m);
    telas.push({ malla: m, y: 4.66 - alto / 2 });
  });

  // ---------------------------------------------------------------- coches en el parque cerrado
  const coches = guarda(monoplazasEstaticos([0, -6.4, 6.4].map((x, i) => ({ equipo: pilotos[i].equipo, color: pilotos[i].equipo.color, pos: { x, y: CALLE, z: 5.45 }, rotY: 0 })), true));
  for (const m of coches.mallas) { m.castShadow = sombras; m.frustumCulled = false; scene.add(m); }
  if (q > 0) loadCarAssets(({ carGeo, wheelGeo, carLoGeo }) => {
    carLoGeo?.dispose();
    if (!vivo) { carGeo?.dispose(); wheelGeo?.dispose(); return; }
    const [carro, ruedas] = coches.mallas;
    if (carGeo) {
      vaciaCabina(carGeo);
      for (const n of ["aCol2", "aCarData", "aHelm", "aHelm2"]) carGeo.setAttribute(n, carro.geometry.attributes[n]);
      carro.geometry.dispose(); carro.geometry = carGeo;
    }
    if (wheelGeo) { ruedas.geometry.dispose(); ruedas.geometry = wheelGeo; }
  });

  // ---------------------------------------------------------------- gente
  const equipos = [...pilotos.map((p) => p.equipo), o.aficion];
  const gente = new GestorPersonajes(crearRejilla(40, 40, 1), { color: o.aficion.color, rol: "jefe", esJugador: true, equipoId: o.aficion.id }, [], o.semilla, { x: 0, z: 19 },
    undefined, new Map(equipos.map((e) => [e.id, e.nombre])));
  gente.avatar.grupo.visible = false;
  gente.fijarSombras(sombras);
  scene.add(gente.raiz);
  await Promise.resolve(); // que el gestor recoja los modelos ya cargados
  const abajo = [4, 8, 12, 16][q];
  const sitioAbajo = (i: number) => {
    // a los dos lados del coche del ganador, en filas desordenadas
    const lado = i % 2 ? 1 : -1, k = i >> 1, fila = k % 3, col = Math.floor(k / 3);
    return { x: lado * (1.42 + fila * 0.82 + (col % 2) * 0.3), z: 4.1 + col * 1.15 + ((i * 7) % 5) * 0.12 };
  };
  gente.colocarEnSitios([
    ...pilotos.map((p, i) => ({
      x: CAJONES[i].x, y: CAJONES[i].alto, z: Z_PILOTO, yaw: 0, rol: "piloto" as const, animacion: "celebrar" as AnimacionPersonaje, color: p.equipo.color, color2: p.equipo.color2,
      opciones: opcionesDePiloto(p.nombre, p.equipo.color, p.equipo.color2 ?? "#f4f4f4", { equipoId: p.equipo.id }),
    })),
    ...Array.from({ length: abajo }, (_, i) => ({
      ...sitioAbajo(i), y: CALLE, yaw: Math.PI + (((i * 37) % 11) - 5) * 0.05 + (i % 2 ? 0.2 : -0.2),
      rol: i % 4 === 1 ? "ingeniero" as const : "mecanico" as const, genero: i % 3 === 1 ? "mujer" as const : "hombre" as const,
      animacion: "celebrar" as AnimacionPersonaje, color: o.aficion.color, color2: o.aficion.color2, opciones: { equipoId: o.aficion.id, semilla: o.semilla + i * 17 },
    })),
  ]);
  const nuevos = gente.tieneClip(0, "trofeo");
  /** Clip del podio o, con los personajes antiguos, el de celebrar. */
  const clip = (c: AnimacionPersonaje): AnimacionPersonaje => (nuevos ? c : "celebrar");

  // trofeos, botellas y gorras; con los personajes antiguos, el trofeo se queda en el cajón
  const copas: THREE.Object3D[] = [], botellas: THREE.Object3D[] = [];
  const sitios = recursos?.accesorios.hombre, enMano = nuevos && !!sitios;
  const ESCALA = [1.2, 1.18, 1.12];
  // cómo celebra cada uno: antes de recibirlo, con el trofeo en la mano y cuánto queda este por encima del agarre
  const ANTES = ["puno", "saluda_publico", "celebrar"] as const, CON_TROFEO = ["trofeo", "trofeo_una", "trofeo_pecho"] as const;
  const ALZA = [0.17 * ESCALA[0], 0.085 * ESCALA[1], 0.15 * ESCALA[2]];
  for (let i = 0; i < 3; i++) {
    const c = piezas[`TROFEO_${i + 1}`].clone(), b = piezas.BOTELLA.clone();
    c.scale.setScalar(ESCALA[i]);
    if (enMano) { c.position.y = ALZA[i]; botellas.push(b); b.visible = false; }
    else { c.position.set(CAJONES[i].x + 0.55, CAJONES[i].alto + 0.245 * ESCALA[i], 0); scene.add(c); }
    copas.push(c);
  }
  /** Gorra del equipo, con el número del puesto (pilotos) o lisa (gente del equipo). */
  const gorra = (modelo: THREE.Object3D, sexo: "hombre" | "mujer", e: EquipoPodio, puesto = 0) => {
    const eq = equipacionDe(e.id, e.color, e.color2, e.nombre);
    const colGorra = eq.ropa.gorra;
    const m = ponComplemento(modelo, "Gorra", sexo, (x) => {
      x.material = guarda(new THREE.MeshStandardMaterial({ color: color(colGorra), roughness: 0.82, side: THREE.DoubleSide }));
      x.castShadow = sombras; x.receiveShadow = sombras;
    });
    if (m) modelo.userData.bajoGorra?.();
    if (!m || !puesto) return !!m;
    // el número del puesto, bordado en el frontal
    const claro = luminanciaHex(colGorra) > 0.42;
    const mapa = guarda(lienzo(128, 128, (x) => { x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `italic 900 118px ${FONT}`; x.fillText(String(puesto), 60, 70); }));
    // se pega al frontal lanzando rayos desde delante, sea como sea la gorra
    const geo = guarda(new THREE.PlaneGeometry(0.052, 0.052, 8, 8)), p = geo.attributes.position, rayo = new THREE.Raycaster();
    m.geometry.computeBoundingBox();
    const caja = m.geometry.boundingBox, y0 = caja.min.y + (caja.max.y - caja.min.y) * 0.56, suelta = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + (caja.min.x + caja.max.x) / 2, y = p.getY(i) + y0;
      rayo.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
      const z = rayo.intersectObject(suelta)[0]?.point.z ?? caja.max.z;
      p.setXYZ(i, x, y, z + 0.0012);
    }
    suelta.material.dispose();
    geo.computeVertexNormals();
    m.add(new THREE.Mesh(geo, guarda(new THREE.MeshStandardMaterial({ map: mapa, color: claro ? 0x10151c : 0xffffff, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4 }))));
    return true;
  };
  // el gestor cambia el modelo al variar el detalle: se cuelgan otra vez del nuevo
  const colgados: (THREE.Object3D | undefined)[] = [];
  const cuelgaCosas = () => {
    if (!enMano) return;
    for (let i = 0; i < 3 + abajo; i++) {
      const modelo = gente.modeloDeSitio(i);
      if (!modelo || modelo === colgados[i]) continue;
      colgados[i] = modelo;
      const pon = (malla: THREE.Object3D, sitio) => {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false; g.matrix.copy(sitio.matriz); g.add(malla);
        modelo.getObjectByName(sitio.hueso)?.add(g);
      };
      if (i < 3) { pon(copas[i], sitios.get(CON_TROFEO[i])); pon(botellas[i], sitios.get("botella")); }
      if (i < 3) { if (gorra(modelo, "hombre", pilotos[i].equipo, i + 1)) recortaPelo(modelo); }
      else if (i % 2 && gorra(modelo, (i - 3) % 3 === 1 ? "mujer" : "hombre", o.aficion)) recortaPelo(modelo);
    }
  };
  /** Recorta el pelo que asomaría por encima de la gorra. */
  const recortaPelo = (modelo: THREE.Object3D) => {
    let piel: THREE.SkinnedMesh | null = null;
    modelo.traverse((m) => { if (m.isSkinnedMesh && !piel) piel = m; });
    const k = piel?.skeleton.bones.findIndex((b) => b.name === "head") ?? -1;
    if (k < 0) return;
    const cabeza = new THREE.Vector3().setFromMatrixPosition(piel.skeleton.boneInverses[k].clone().invert()), corte = cabeza.y * (1 + 0.088 / 1.66);
    modelo.traverse((m) => {
      if (!m.isMesh || !/^(Mat_Pelo_|Pelo_base)/.test(m.material?.name ?? "")) return;
      const de = m.material, mat = m.material = guarda(de.clone()), antes = de.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => {
        antes?.call(mat, sh, r);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vAltoPelo;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAltoPelo = position.y;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAltoPelo;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nif (vAltoPelo > ${corte.toFixed(4)}) discard;`);
      };
      const clave = de.customProgramCacheKey();
      mat.customProgramCacheKey = () => `pelo_gorra_${corte.toFixed(3)}_${clave.length < 60 ? clave : ""}`;
    });
  };
  for (let i = 0; i < 3 + abajo; i++) gente.expresionDeSitio?.(i, "sonrisa");

  // ---------------------------------------------------------------- confeti
  const rnd = ((h) => () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296))(o.semilla + 11);
  const nConf = quieto ? 0 : [140, 420, 900, 1400][q];
  const confMat = guarda(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.32, metalness: 0.35 }));
  const confeti = guarda(new THREE.InstancedMesh(guarda(new THREE.PlaneGeometry(0.022, 0.05)), confMat, Math.max(1, nConf)));
  confeti.count = nConf; confeti.frustumCulled = false;
  // sale disparado de dos cañones a los lados del muro, cae planeando y una parte se queda en el suelo
  const trozos = Array.from({ length: nConf }, (_, i) => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), f: rnd() * 7, g: 2.5 + rnd() * 5, llueve: i % 5 === 4, sale: i % 5 === 4 ? T_TROFEO[0] + 1.5 + rnd() * 8 : (i % 5 < 3 ? T_TROFEO[0] : T_CHAMPAN + 7.5) + rnd() * 1.6, quieto: true, lado: i % 2 ? 1 : -1 }));
  const tonos = [pilotos[0].equipo.color, "#e8b83a", "#f6f6f6", pilotos[0].equipo.color2 ?? "#e8b83a", "#e8b83a"];
  trozos.forEach((_, i) => confeti.setColorAt(i, color(tonos[(i * 7 + (i >> 3)) % tonos.length])));
  scene.add(confeti);
  const pieza = new THREE.Object3D();
  const sueloEn = (p: THREE.Vector3) => {
    if (Math.abs(p.x) < 5.4 && p.z > -2.4 && p.z < 1.75 + arco(p.x, 0.55)) {
      const c = CAJONES.find((k) => Math.abs(p.x - k.x) < 0.85 && Math.abs(p.z + 0.55) < 0.75);
      return c ? c.alto : 0;
    }
    return CALLE;
  };
  const mueveConfeti = (dt: number, t: number) => {
    trozos.forEach((c, i) => {
      if (t >= c.sale && t - dt < c.sale) {
        c.p.set(c.lado * 4.6, 0.3, 0.9);
        c.v.set(-c.lado * (1.2 + rnd() * 6), 5 + rnd() * 11, (rnd() - 0.35) * 5);
        if (c.llueve) { c.p.set((rnd() - 0.5) * 9, 5.5, 1.8 + (rnd() - 0.7) * 3.4); c.v.set(0, -0.5, 0); }
        c.quieto = false;
      }
      if (!c.quieto) {
        const roza = Math.exp(-dt * 1.9);
        c.v.x = c.v.x * roza; c.v.z = c.v.z * roza;
        c.v.y = Math.max(-0.55 - (i % 7) * 0.05, c.v.y * roza - 3.4 * dt);
        c.p.addScaledVector(c.v, dt);
        c.p.x += Math.sin(t * c.g * 0.6 + c.f) * 0.35 * dt; c.p.z += Math.cos(t * c.g * 0.5 + c.f) * 0.3 * dt;
        if (c.p.y > 5.75 && c.p.z < 1.7) { c.p.y = 5.75; c.v.y = Math.min(0, c.v.y); }
        const s = sueloEn(c.p) + 0.006;
        if (c.v.y < 0 && c.p.y < s) { c.p.y = s; if (c.llueve && t < T_FIN_CHAMPAN + 4) c.p.y = 5.5; else c.quieto = true; }
        pieza.rotation.set(c.quieto ? -Math.PI / 2 : t * c.g + c.f, c.quieto ? 0 : t * c.g * 0.6, c.f);
        pieza.position.copy(c.p); pieza.scale.setScalar(1);
      } else if (c.p.y < -90) { pieza.position.copy(c.p); pieza.scale.setScalar(0.0001); } else return;
      pieza.updateMatrix();
      confeti.setMatrixAt(i, pieza.matrix);
    });
    confeti.instanceMatrix.needsUpdate = true;
  };

  // ---------------------------------------------------------------- champán: gotas que se estiran con la velocidad y bruma
  const nGotas = quieto || !botellas.length ? 0 : [200, 600, 1300, 2000][q];
  const gotas = { p: new Float32Array(nGotas * 3), v: new Float32Array(nGotas * 3), d: new Float32Array(nGotas * 2) }; // d: vida y tamaño
  const geoGotas = guarda(new THREE.InstancedBufferGeometry());
  geoGotas.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geoGotas.setIndex([0, 1, 2, 0, 2, 3]);
  const aP = new THREE.InstancedBufferAttribute(gotas.p, 3), aV = new THREE.InstancedBufferAttribute(gotas.v, 3), aD = new THREE.InstancedBufferAttribute(gotas.d, 2);
  geoGotas.setAttribute("aP", aP); geoGotas.setAttribute("aV", aV); geoGotas.setAttribute("aD", aD);
  geoGotas.instanceCount = nGotas;
  const matGotas = guarda(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aP, aV; attribute vec2 aD; varying vec2 vQ; varying float vA;
      void main(){
        vQ = position.xy; float bruma = step(0.03, aD.y); float edad = clamp(1.0 - aD.x, 0.0, 1.0);
        vec4 c = viewMatrix * vec4(aP, 1.0); vec2 dir = (viewMatrix * vec4(aV, 0.0)).xy; float vel = length(dir);
        vec2 u = vel > 0.01 ? dir / vel : vec2(0.0, 1.0); float r = aD.y * mix(1.0, 1.0 + edad * 2.4, bruma);
        c.xy += u * position.y * (r + vel * 0.013 * (1.0 - bruma)) + vec2(u.y, -u.x) * position.x * r;
        vA = aD.x <= 0.0 ? 0.0 : mix(0.8, 0.035 * (1.0 - edad), bruma) * smoothstep(0.0, 0.25, aD.x);
        gl_Position = aD.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vQ; varying float vA;
      void main(){ float d = dot(vQ, vQ); if (d > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.965, 0.87) * 1.15, vA * (1.0 - d * d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const espuma = new THREE.Mesh(geoGotas, matGotas);
  espuma.frustumCulled = false; espuma.renderOrder = 5;
  if (nGotas) scene.add(espuma);
  const boca = new THREE.Vector3(), eje = new THREE.Vector3(), giroB = new THREE.Quaternion();
  let siguiente = 0, resto = 0;
  const mueveGotas = (dt: number, t: number, champan: boolean) => {
    if (!nGotas) return;
    for (let i = 0; i < nGotas; i++) {
      if (gotas.d[i * 2] <= 0) continue;
      const bruma = gotas.d[i * 2 + 1] > 0.03;
      gotas.d[i * 2] -= dt * (bruma ? 1.1 : 0.85);
      gotas.v[i * 3 + 1] -= (bruma ? 1.2 : 9) * dt;
      const roza = Math.exp(-dt * (bruma ? 3.2 : 0.5));
      for (let k = 0; k < 3; k++) { gotas.v[i * 3 + k] *= roza; gotas.p[i * 3 + k] += gotas.v[i * 3 + k] * dt; }
    }
    resto += champan ? nGotas * dt * 0.95 : 0;
    for (; resto >= 1; resto--) {
      const n = siguiente % botellas.length, b = botellas[n], i = siguiente++ % nGotas;
      b.localToWorld(boca.set(0, 0.262, 0));
      b.getWorldQuaternion(giroB);
      const bruma = i % 7 === 0, abre = bruma ? 0.3 : 0.15, fuerza = (4.6 + rnd() * 2.4) * (0.72 + 0.28 * Math.sin(t * 9 + n * 2));
      eje.set((rnd() - 0.5) * abre * 2, 1, (rnd() - 0.5) * abre * 2).applyQuaternion(giroB);
      // el chorro sale hacia delante y hacia los compañeros, aunque la botella apunte alto
      eje.x += [Math.sin(t * 0.9) * 0.4, 0.35, -0.35][n]; eje.z += 0.35;
      eje.normalize().multiplyScalar(bruma ? fuerza * 0.5 : fuerza);
      gotas.p.set([boca.x, boca.y, boca.z], i * 3); gotas.v.set([eje.x, eje.y, eje.z], i * 3);
      gotas.d[i * 2] = 1; gotas.d[i * 2 + 1] = bruma ? 0.045 + rnd() * 0.045 : 0.0016 + rnd() * 0.0036;
    }
    aP.needsUpdate = aV.needsUpdate = aD.needsUpdate = true;
  };

  // ---------------------------------------------------------------- cámara y guion
  const camera = new THREE.PerspectiveCamera(28, 1, 0.3, 160);
  const redimensionar = () => {
    const w = o.contenedor.clientWidth || 1, h = o.contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
    post.fijarTamano(w * densidad, h * densidad);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(o.contenedor);
  redimensionar();
  let visible = true;
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; });
  io.observe(o.contenedor);
  const mira = new THREE.Vector3(), otra = new THREE.Vector3();
  const planifica = (t: number) => {
    // con «movimiento reducido», el plano general y quieto
    const n = quieto ? 8 : PLANOS.findLastIndex((p) => t >= p.t), p = PLANOS[Math.max(0, n)];
    const x = quieto ? 1 : THREE.MathUtils.clamp((t - p.t) / ((PLANOS[n + 1]?.t ?? T_FIN) - p.t), 0, 1), s = x * x * (3 - 2 * x);
    mira.fromArray(p.mira);
    if (p.hasta) mira.lerp(otra.fromArray(p.hasta), s);
    const tg = Math.tan((camera.fov * Math.PI) / 360), mezcla = (r?: [number, number]) => (r ? r[0] + (r[1] - r[0]) * s : 1);
    const d = Math.max(p.alto / 2 / tg, p.ancho / 2 / (tg * camera.aspect)) * mezcla(p.aire);
    const giro = mezcla(p.giro), pica = mezcla(p.pica);
    camera.position.set(mira.x + Math.sin(giro) * Math.cos(pica) * d, mira.y + Math.sin(pica) * d, mira.z + Math.cos(giro) * Math.cos(pica) * d);
    // pulso de cámara al hombro, muy leve
    if (!quieto) camera.position.add(otra.set(Math.sin(t * 1.1) + Math.sin(t * 2.3) * 0.4, Math.sin(t * 1.4 + 1) + Math.sin(t * 2.9) * 0.3, 0).multiplyScalar(d * 0.0012));
    camera.lookAt(mira);
    camera.updateMatrixWorld();
  };
  const estados: (AnimacionPersonaje | null)[] = [];
  const pon = (i: number, c: AnimacionPersonaje) => { if (estados[i] !== c) { estados[i] = c; gente.animarNpc(i, clip(c)); } };
  const guion = (t: number) => {
    const champan = !quieto && t >= T_CHAMPAN && t < T_FIN_CHAMPAN;
    T_TROFEO.forEach((t0, i) => {
      const conTrofeo = quieto || t >= t0, c = champan ? "champan" : conTrofeo ? CON_TROFEO[i] : ANTES[i];
      pon(i, c);
      if (enMano) { copas[i].visible = !champan && conTrofeo; botellas[i].visible = c === "champan"; }
    });
    for (let i = 0; i < abajo; i++) pon(3 + i, (["festeja", "festeja_puno", "festeja", "celebrar"] as const)[(i + Math.floor(t / 5)) % 4]);
    // las banderas suben mientras se presenta a los tres
    const sube = quieto ? 1 : THREE.MathUtils.smootherstep(t, 0, 14);
    for (const f of telas) f.malla.position.y = f.y - (1 - sube) * 1.15;
    ondea.value = quieto ? 1.3 : t;
    return champan && t > T_CHAMPAN + 0.7;
  };

  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4();
  let t = 0, ultimo = performance.now(), raf = 0, primera = true;
  const avanza = (dt: number) => {
    t += dt;
    if (t > T_FIN) { t = T_BUCLE; primera = false; }
    if (!primera && t < 14.4) t = 14.4; // al repetir se entra por el plano general
    const champan = guion(t);
    planifica(t);
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    gente.actualizar(quieto ? 0.0001 : dt, camera, frustum, false);
    cuelgaCosas();
    scene.updateMatrixWorld();
    mueveConfeti(dt, t);
    mueveGotas(dt, t, champan);
  };
  const dispose = () => {
    if (!vivo) return;
    vivo = false;
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    gente.dispose();
    for (const x of sueltos) x.dispose();
    // las mallas del decorado se guardan para la próxima vez; en esta tarjeta gráfica ya no hacen falta
    plantilla.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
    sol.shadow.map?.dispose();
    post.dispose();
    renderer.dispose(); renderer.forceContextLoss();
    renderer.domElement.remove();
  };
  const bucle = (ahora: number) => {
    if (!vivo) return;
    // la pantalla de resultados se cambia por otra sin avisar
    if (!o.contenedor.isConnected) { dispose(); return; }
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(0.1, Math.max(0, (ahora - ultimo) / 1000));
    ultimo = ahora;
    if (!visible || document.visibilityState !== "visible") return;
    avanza(dt);
    post.render(scene, camera);
  };
  cuelgaCosas();
  avanza(0);
  const sigueVivo = () => vivo && o.contenedor.isConnected;
  if (!(await esperaShaders(renderer, () => post.compila(scene, camera), sigueVivo, 12000))) { dispose(); return null; }
  post.render(scene, camera);
  await esperaGpu(renderer, sigueVivo, 5000);
  ultimo = performance.now();
  raf = requestAnimationFrame(bucle);
  // para las capturas de prueba: ir a un segundo concreto del guion
  if (import.meta.env.DEV || location.search.includes("podio=prueba")) (window as any).__podio = { ir: (s: number) => { while (t < s) avanza(1 / 30); }, info: () => post.infoEscena() };
  return { dispose };
}
