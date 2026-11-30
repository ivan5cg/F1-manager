// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Personajes provisionales del paddock (bloque 1): malla estilizada con esqueleto real (SkinnedMesh),
// AnimationMixer con dos clips ("parado" y "andar"), recorte por frustum y bajada de frecuencia a distancia.
import * as THREE from "three";
import {
  RejillaNav,
  Punto2D,
  buscarCamino,
  esTransitable,
  esquivarVecinos,
  puntoAleatorioTransitable,
} from "./navegacion";

export type RolPersonaje = "jefe" | "piloto" | "ingeniero" | "mecanico" | "periodista" | "vip";

export interface OpcionesPersonaje {
  color: string;
  color2?: string;
  piel?: string;
  pantalon?: string;
  rol?: RolPersonaje;
  esJugador?: boolean;
  semilla?: number;
}

export interface EstadisticasPersonajes {
  activos: number;
  visibles: number;
  animados: number;
}

export interface PersonajeInstancia {
  readonly id: number;
  readonly esJugador: boolean;
  readonly grupo: THREE.Group;
  pos: Punto2D;
  yaw: number;
  camino: Punto2D[];
  velocidad: number;
  espera: number;
  estado: "parado" | "andar";
  mixer: THREE.AnimationMixer;
  acciones: { parado: THREE.AnimationAction; andar: THREE.AnimationAction };
  acumDt: number;
  visible: boolean;
}

// Índices de los huesos del esqueleto compartido (8 huesos, todos los personajes usan el mismo)
const B_RAIZ = 0;
const B_CADERA = 1;
const B_TORSO = 2;
const B_CABEZA = 3;
const B_BRAZO_I = 4;
const B_BRAZO_D = 5;
const B_PIERNA_I = 6;
const B_PIERNA_D = 7;

const PIELES = ["#f2c9a5", "#e3b28b", "#c99268", "#9c6b49", "#f6d7bd"];
const PANTALONES = ["#1b1e24", "#242934", "#2f333b", "#17191f"];

/** Crea la jerarquía de 8 huesos en pose neutra (pies en y = 0, frente hacia +Z). */
function crearHuesos(): THREE.Bone[] {
  const raiz = new THREE.Bone(); raiz.name = "raiz"; raiz.position.set(0, 0, 0);
  const cadera = new THREE.Bone(); cadera.name = "cadera"; cadera.position.set(0, 0.90, 0);
  const torso = new THREE.Bone(); torso.name = "torso"; torso.position.set(0, 0.14, 0);
  const cabeza = new THREE.Bone(); cabeza.name = "cabeza"; cabeza.position.set(0, 0.44, 0);
  const brazoI = new THREE.Bone(); brazoI.name = "brazoI"; brazoI.position.set(-0.26, 0.36, 0);
  const brazoD = new THREE.Bone(); brazoD.name = "brazoD"; brazoD.position.set(0.26, 0.36, 0);
  const piernaI = new THREE.Bone(); piernaI.name = "piernaI"; piernaI.position.set(-0.11, -0.02, 0);
  const piernaD = new THREE.Bone(); piernaD.name = "piernaD"; piernaD.position.set(0.11, -0.02, 0);

  raiz.add(cadera);
  cadera.add(torso, piernaI, piernaD);
  torso.add(cabeza, brazoI, brazoD);

  return [raiz, cadera, torso, cabeza, brazoI, brazoD, piernaI, piernaD];
}

/** Construye una geometría de personaje low-poly con pesos de esqueleto y colores de vértice. */
function construirGeometriaPersonaje(
  colEquipo: string,
  colSec: string,
  colPiel: string,
  colPantalon: string,
  conGorra: boolean,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const sIdx: number[] = [];
  const sWgt: number[] = [];
  const tmpC = new THREE.Color();

  const parte = (geo: THREE.BufferGeometry, x: number, y: number, z: number, hex: string, hueso: number) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x, y, z);
    g.computeVertexNormals();
    tmpC.set(hex);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const count = g.attributes.position.count;
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos.push(p[k], p[k + 1], p[k + 2]);
      nor.push(n[k], n[k + 1], n[k + 2]);
      col.push(tmpC.r, tmpC.g, tmpC.b);
      sIdx.push(hueso, 0, 0, 0);
      sWgt.push(1, 0, 0, 0);
    }
    g.dispose();
  };

  // Pelvis / cadera
  parte(new THREE.BoxGeometry(0.34, 0.16, 0.21), 0, 0.90, 0, colPantalon, B_CADERA);
  // Torso (polo/chaqueta del equipo + franja en hombros)
  parte(new THREE.BoxGeometry(0.40, 0.44, 0.23), 0, 1.22, 0, colEquipo, B_TORSO);
  parte(new THREE.BoxGeometry(0.42, 0.08, 0.24), 0, 1.40, 0, colSec, B_TORSO);
  // Cuello y cabeza
  parte(new THREE.CylinderGeometry(0.06, 0.07, 0.10, 6), 0, 1.48, 0, colPiel, B_CABEZA);
  parte(new THREE.BoxGeometry(0.24, 0.26, 0.24), 0, 1.64, 0, colPiel, B_CABEZA);
  // Pelo o gorra (frente hacia +Z: la visera apunta hacia +Z)
  if (conGorra) {
    parte(new THREE.BoxGeometry(0.255, 0.10, 0.255), 0, 1.75, 0, colEquipo, B_CABEZA);
    parte(new THREE.BoxGeometry(0.22, 0.03, 0.12), 0, 1.71, 0.15, colSec, B_CABEZA);
  } else {
    parte(new THREE.BoxGeometry(0.255, 0.09, 0.255), 0, 1.76, -0.01, "#2a231e", B_CABEZA);
  }
  // Brazos (manga del equipo + antebrazo/mano)
  for (const [lado, hueso] of [[-1, B_BRAZO_I], [1, B_BRAZO_D]] as const) {
    const bx = lado * 0.27;
    parte(new THREE.BoxGeometry(0.12, 0.30, 0.13), bx, 1.26, 0, colEquipo, hueso);
    parte(new THREE.BoxGeometry(0.10, 0.28, 0.11), bx, 0.98, 0, colPiel, hueso);
  }
  // Piernas y zapatillas (la puntera apunta a +Z)
  for (const [lado, hueso] of [[-1, B_PIERNA_I], [1, B_PIERNA_D]] as const) {
    const px = lado * 0.11;
    parte(new THREE.BoxGeometry(0.14, 0.78, 0.15), px, 0.49, 0, colPantalon, hueso);
    parte(new THREE.BoxGeometry(0.14, 0.10, 0.24), px, 0.05, 0.04, "#15171c", hueso);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(sIdx, 4));
  out.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sWgt, 4));
  // Esfera envolvente amplia para que el recorte por frustum no corte al moverse los brazos/piernas
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);
  return out;
}

function quatTrack(nombre: string, tiempos: number[], eulers: [number, number, number][]): THREE.QuaternionKeyframeTrack {
  const vals: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, "XYZ");
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    vals.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nombre}.quaternion`, tiempos, vals);
}

/** Clips de animación compartidos por todos los personajes: "parado" y "andar". */
function crearClips(): { parado: THREE.AnimationClip; andar: THREE.AnimationClip } {
  const parado = new THREE.AnimationClip("parado", 2.4, [
    new THREE.VectorKeyframeTrack("cadera.position", [0, 1.2, 2.4], [0, 0.90, 0, 0, 0.92, 0, 0, 0.90, 0]),
    quatTrack("torso", [0, 1.2, 2.4], [[0, -0.02, 0], [0.02, 0.02, 0], [0, -0.02, 0]]),
    quatTrack("cabeza", [0, 0.8, 1.6, 2.4], [[0, 0, 0], [0.02, 0.07, 0], [-0.01, -0.06, 0], [0, 0, 0]]),
    quatTrack("brazoI", [0, 1.2, 2.4], [[0.04, 0, 0.05], [-0.02, 0, 0.08], [0.04, 0, 0.05]]),
    quatTrack("brazoD", [0, 1.2, 2.4], [[-0.02, 0, -0.05], [0.04, 0, -0.08], [-0.02, 0, -0.05]]),
    quatTrack("piernaI", [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    quatTrack("piernaD", [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
  ]);

  const T = [0, 0.18, 0.36, 0.54, 0.72];
  const andar = new THREE.AnimationClip("andar", 0.72, [
    new THREE.VectorKeyframeTrack("cadera.position", T, [
      0, 0.90, 0,
      0, 0.945, 0,
      0, 0.90, 0,
      0, 0.945, 0,
      0, 0.90, 0,
    ]),
    quatTrack("torso", T, [[0.06, 0.06, 0], [0.04, 0, 0], [0.06, -0.06, 0], [0.04, 0, 0], [0.06, 0.06, 0]]),
    quatTrack("cabeza", T, [[-0.03, -0.04, 0], [-0.02, 0, 0], [-0.03, 0.04, 0], [-0.02, 0, 0], [-0.03, -0.04, 0]]),
    quatTrack("piernaI", T, [[0.52, 0, 0], [0, 0, 0], [-0.52, 0, 0], [0, 0, 0], [0.52, 0, 0]]),
    quatTrack("piernaD", T, [[-0.52, 0, 0], [0, 0, 0], [0.52, 0, 0], [0, 0, 0], [-0.52, 0, 0]]),
    quatTrack("brazoI", T, [[-0.42, 0, 0.06], [0, 0, 0.05], [0.42, 0, 0.06], [0, 0, 0.05], [-0.42, 0, 0.06]]),
    quatTrack("brazoD", T, [[0.42, 0, -0.06], [0, 0, -0.05], [-0.42, 0, -0.06], [0, 0, -0.05], [0.42, 0, -0.06]]),
  ]);
  return { parado, andar };
}

/** Genera un anillo dorado y un rombo flotante al estilo Sims para distinguir el avatar del jugador. */
function crearMarcaJugador(color: string): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.62, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.name = "anillo_jugador";

  const rombo = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.20, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.25 }),
  );
  rombo.scale.set(0.85, 1.35, 0.85);
  rombo.position.y = 2.28;
  rombo.name = "rombo_jugador";

  g.add(ring, rombo);
  return g;
}

/** Generador determinista ligero para los destinos y aspecto de la prueba de carga. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gestiona el avatar del jugador y hasta 40 personajes con animación de esqueleto en el paddock.
 * Aplica recorte por frustum y bajada de frecuencia de animación con la distancia (15 / 10 fps).
 */
export class GestorPersonajes {
  readonly raiz = new THREE.Group();
  readonly avatar: PersonajeInstancia;
  private todos: PersonajeInstancia[] = [];
  private activos = 1;
  private geoCache = new Map<string, THREE.BufferGeometry>();
  private material: THREE.MeshStandardMaterial;
  private clips: { parado: THREE.AnimationClip; andar: THREE.AnimationClip };
  private rng: () => number;
  private rejilla: RejillaNav;
  private paletas: { color: string; color2: string; rol: RolPersonaje }[];
  private stats: EstadisticasPersonajes = { activos: 1, visibles: 1, animados: 1 };
  private tiempo = 0;
  private tmpPos = new THREE.Vector3();
  private tmpSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  private marcasExtra: THREE.Group | null = null;

  constructor(
    rejilla: RejillaNav,
    avatarOpts: OpcionesPersonaje,
    paletas: { color: string; color2: string; rol: RolPersonaje }[],
    semilla = 2026,
  ) {
    this.rejilla = rejilla;
    this.paletas = paletas.length ? paletas : [{ color: "#e3261c", color2: "#ffffff", rol: "piloto" }];
    this.rng = mulberry32(semilla);
    this.clips = crearClips();
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.raiz.name = "paddock_personajes";
    this.avatar = this.crearInstancia(0, { ...avatarOpts, esJugador: true }, { x: 0, z: 4 });
    this.todos.push(this.avatar);
    this.raiz.add(this.avatar.grupo);
  }

  private geometriaPara(o: OpcionesPersonaje): THREE.BufferGeometry {
    const col1 = o.color;
    const col2 = o.color2 ?? "#f4f4f4";
    const piel = o.piel ?? PIELES[Math.floor(this.rng() * PIELES.length)];
    const pant = o.pantalon ?? PANTALONES[Math.floor(this.rng() * PANTALONES.length)];
    const gorra = o.rol === "piloto" || o.rol === "mecanico" || o.esJugador === true;
    const key = `${col1}|${col2}|${piel}|${pant}|${gorra ? 1 : 0}`;
    let g = this.geoCache.get(key);
    if (!g) {
      g = construirGeometriaPersonaje(col1, col2, piel, pant, gorra);
      this.geoCache.set(key, g);
    }
    return g;
  }

  private crearInstancia(id: number, o: OpcionesPersonaje, inicio: Punto2D): PersonajeInstancia {
    const grupo = new THREE.Group();
    grupo.name = o.esJugador ? "avatar_jugador" : `npc_${id}`;
    grupo.position.set(inicio.x, 0, inicio.z);

    const huesos = crearHuesos();
    const geo = this.geometriaPara(o);
    const mesh = new THREE.SkinnedMesh(geo, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.add(huesos[B_RAIZ]);
    const esqueleto = new THREE.Skeleton(huesos);
    mesh.bind(esqueleto);
    grupo.add(mesh);

    if (o.esJugador) {
      this.marcasExtra = crearMarcaJugador(o.color);
      grupo.add(this.marcasExtra);
    }

    const mixer = new THREE.AnimationMixer(mesh);
    const parado = mixer.clipAction(this.clips.parado);
    const andar = mixer.clipAction(this.clips.andar);
    parado.play();
    // Desfase inicial para que los 40 personajes no respiren ni anden al unísono
    mixer.update(this.rng() * 2.4);

    return {
      id,
      esJugador: !!o.esJugador,
      grupo,
      pos: { x: inicio.x, z: inicio.z },
      yaw: this.rng() * Math.PI * 2,
      camino: [],
      velocidad: o.esJugador ? 3.6 : 1.65 + this.rng() * 0.55,
      espera: o.esJugador ? 0 : this.rng() * 2.2,
      estado: "parado",
      mixer,
      acciones: { parado, andar },
      acumDt: 0,
      visible: true,
    };
  }

  /** Ajusta cuántos personajes (avatar incluido) están activos en escena (entre 1 y 40). */
  fijarCantidad(n: number) {
    const objetivo = Math.max(1, Math.min(40, Math.round(n)));
    while (this.todos.length < objetivo) {
      const idx = this.todos.length;
      const pal = this.paletas[(idx - 1) % this.paletas.length];
      const p = puntoAleatorioTransitable(this.rejilla, this.rng, 6) ?? { x: (this.rng() - 0.5) * 40, z: (this.rng() - 0.5) * 20 };
      const inst = this.crearInstancia(idx, {
        color: pal.color,
        color2: pal.color2,
        rol: pal.rol,
        piel: PIELES[idx % PIELES.length],
        pantalon: PANTALONES[idx % PANTALONES.length],
      }, p);
      this.todos.push(inst);
      this.raiz.add(inst.grupo);
    }
    this.activos = objetivo;
    for (let i = 0; i < this.todos.length; i++) {
      this.todos[i].grupo.visible = i < objetivo;
    }
  }

  /** Activa o desactiva la proyección de sombras en todos los personajes (q0 sin sombras). */
  fijarSombras(on: boolean) {
    for (const p of this.todos) {
      p.grupo.traverse((o: any) => { if (o.isSkinnedMesh) o.castShadow = on; });
    }
  }

  /** Ordena al avatar del jugador caminar hasta `destino` por A*. Devuelve el camino calculado. */
  irA(destino: Punto2D): Punto2D[] {
    const camino = buscarCamino(this.rejilla, this.avatar.pos, destino);
    this.avatar.camino = camino;
    return camino;
  }

  private fijarEstado(p: PersonajeInstancia, nuevo: "parado" | "andar") {
    if (p.estado === nuevo) return;
    const prev = p.acciones[p.estado];
    const next = p.acciones[nuevo];
    next.reset().setEffectiveTimeScale(nuevo === "andar" ? p.velocidad / 1.9 : 1).setEffectiveWeight(1).play();
    prev.crossFadeTo(next, 0.18, false);
    p.estado = nuevo;
  }

  /** Avanza movimiento, A* de NPCs, esquiva y mezcla de animaciones con LOD por distancia y frustum. */
  actualizar(dt: number, camara: THREE.Camera, frustum: THREE.Frustum) {
    const step = Math.min(0.1, Math.max(0, dt));
    this.tiempo += step;

    // Lista de posiciones activas para esquiva ligera
    const posiciones: Punto2D[] = new Array(this.activos);
    for (let i = 0; i < this.activos; i++) posiciones[i] = this.todos[i].pos;

    let visibles = 0;
    let animados = 0;
    const camPos = camara.position;

    for (let i = 0; i < this.activos; i++) {
      const p = this.todos[i];

      // 1. Movimiento a lo largo del camino
      if (p.camino.length > 0) {
        const meta = p.camino[0];
        let dx = meta.x - p.pos.x;
        let dz = meta.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        const paso = p.velocidad * step;

        if (dist <= Math.max(0.18, paso)) {
          p.pos.x = meta.x;
          p.pos.z = meta.z;
          p.camino.shift();
          if (p.camino.length === 0) {
            this.fijarEstado(p, "parado");
            if (!p.esJugador) p.espera = 1.2 + this.rng() * 3.0;
          }
        } else {
          let vx = dx / dist;
          let vz = dz / dist;
          // Esquiva suave respecto a otros personajes cercanos
          const sep = esquivarVecinos(p.pos, posiciones, 0.95);
          vx += sep.x * 0.65;
          vz += sep.z * 0.65;
          const vlen = Math.hypot(vx, vz) || 1;
          vx /= vlen;
          vz /= vlen;

          const nx = p.pos.x + vx * paso;
          const nz = p.pos.z + vz * paso;
          if (esTransitable(this.rejilla, nx, nz)) {
            p.pos.x = nx;
            p.pos.z = nz;
          } else {
            // Si la esquiva empuja a una pared, sigue la dirección directa del tramo A*
            p.pos.x += (dx / dist) * paso;
            p.pos.z += (dz / dist) * paso;
          }

          // Giro suave hacia el sentido de la marcha (+Z = frente)
          const targetYaw = Math.atan2(vx, vz);
          let diff = targetYaw - p.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.yaw += diff * Math.min(1, step * 11);
          this.fijarEstado(p, "andar");
        }
      } else if (!p.esJugador) {
        this.fijarEstado(p, "parado");
        p.espera -= step;
        if (p.espera <= 0) {
          const dest = puntoAleatorioTransitable(this.rejilla, this.rng, 6);
          if (dest) p.camino = buscarCamino(this.rejilla, p.pos, dest);
          if (!p.camino.length) p.espera = 1.5;
        }
      } else {
        this.fijarEstado(p, "parado");
      }

      p.grupo.position.set(p.pos.x, 0, p.pos.z);
      p.grupo.rotation.y = p.yaw;

      // 2. Recorte por frustum + frecuencia adaptativa del AnimationMixer según distancia
      this.tmpSphere.center.set(p.pos.x, 0.95, p.pos.z);
      const enCamara = frustum.intersectsSphere(this.tmpSphere);
      p.visible = enCamara;
      if (!enCamara) {
        p.acumDt = 0;
        continue;
      }
      visibles++;

      this.tmpPos.set(p.pos.x, 0.95, p.pos.z);
      const dCam = camPos.distanceTo(this.tmpPos);
      const intervalo = p.esJugador || dCam < 35 ? 0 : dCam < 65 ? 1 / 15 : 1 / 10;
      p.acumDt += step;
      if (p.acumDt >= intervalo) {
        p.mixer.update(p.acumDt);
        p.acumDt = 0;
        animados++;
      }
    }

    // Flotación suave del marcador del jugador
    if (this.marcasExtra) {
      const rombo = this.marcasExtra.getObjectByName("rombo_jugador");
      if (rombo) {
        rombo.position.y = 2.28 + Math.sin(this.tiempo * 3.2) * 0.09;
        rombo.rotation.y = this.tiempo * 1.4;
      }
    }

    this.stats = { activos: this.activos, visibles, animados };
  }

  estadisticas(): EstadisticasPersonajes {
    return this.stats;
  }

  dispose() {
    for (const p of this.todos) p.mixer.stopAllAction();
    for (const g of this.geoCache.values()) g.dispose();
    this.geoCache.clear();
    this.material.dispose();
    if (this.marcasExtra) {
      this.marcasExtra.traverse((o: any) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          o.material?.dispose();
        }
      });
    }
  }
}
