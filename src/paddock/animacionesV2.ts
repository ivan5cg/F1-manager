// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fase 3 de PLAN-PERSONAJES-V2.md:
// Cargador compartido de animaciones mocap (CMU BVH retargeteadas al esqueleto MPFB2 game_engine)
// con adaptación automática de la altura de pelvis para hombre y mujer.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { getSharedDracoGltfLoader } from "../ui/car3d";

export const CLIPS_BASE_V2 = [
  "parado",
  "parado_formal",
  "andar",
  "andar_formal",
  "hablar",
  "escuchar",
  "sentado",
  "sentado_hablar",
  "brazos_cruzados",
  "asentir",
  "aplaudir",
] as const;

export const CLIPS_ACCESORIOS_V2 = [
  "micro_parado",
  "micro_entrevista",
  "paraguas_parado",
  "paraguas_andar",
  "camara_tv",
  "camara_tv_andar",
  "foto_parado",
  "foto_disparar",
  "movil_mirar",
  "movil_llamar",
] as const;

export const CLIPS_V2 = [...CLIPS_BASE_V2, ...CLIPS_ACCESORIOS_V2] as const;

export type NombreClipV2 = (typeof CLIPS_V2)[number];

let promesaClips: Promise<Map<string, THREE.AnimationClip>> | null = null;

/** Los clips de la captura por su nombre, solo con las pistas que se usan. */
export function ordenaCaptura(animaciones: THREE.AnimationClip[]): Map<string, THREE.AnimationClip> {
  const mapa = new Map<string, THREE.AnimationClip>();
  for (const clip of animaciones) {
    // Quitar pistas de escala y pistas de traslación de huesos que no sean pelvis
    clip.tracks = clip.tracks.filter((t: any) => {
      const n = String(t.name);
      if (n.endsWith(".scale")) return false;
      if (n.endsWith(".position") && n !== "pelvis.position") return false;
      return true;
    });
    mapa.set(clip.name, clip);
  }
  // El clip que se grabó como «andar_formal» es un trote: rodillas a 76° y los dos pies en el aire
  const trote = mapa.get("andar_formal"), andar = mapa.get("andar");
  if (trote) mapa.set("trotar", trote);
  if (andar) mapa.set("andar_formal", andar);
  return mapa;
}

/** Carga y cachea los 11 clips mocap base de `/assets/paddock/personajes/v2/animaciones.glb`. */
export function cargarAnimacionesV2(): Promise<Map<string, THREE.AnimationClip>> {
  if (!promesaClips) {
    promesaClips = (async () => {
      const loader = await getSharedDracoGltfLoader();
      const gltf = await loader.loadAsync(`${import.meta.env?.BASE_URL ?? "/"}assets/paddock/personajes/v2/animaciones.glb`);
      return ordenaCaptura(gltf.animations ?? []);
    })();
    promesaClips.catch(() => { promesaClips = null; });
  }
  return promesaClips;
}

/** Brazos libres, que se dejan caer relajados: cuánto se corrige la captura (1 = del todo). */
const BRAZOS_LIBRES: Record<string, [izquierdo: number, derecho: number]> = {
  trofeo: [0.85, 0.85], trofeo_una: [0.85, 0.85], trofeo_pecho: [0.85, 0.85], champan: [0.85, 0.85], festeja: [0.85, 0.85], festeja_puno: [0.85, 0.85], puno: [0.85, 0.85], saluda_publico: [0.85, 0.85],
  aplaudir: [0.85, 0.85], abrazo: [0.85, 0.85], abatido: [0.95, 0.95], manos_cabeza: [0.85, 0.85],
  parado: [0.85, 0.85], parado_formal: [0.85, 0.85], escuchar: [0.8, 0.8], asentir: [0.85, 0.85], hablar: [0.45, 0.3],
  hablar_explica: [0.85, 0.85], hablar_enfatico: [0.85, 0.85],
  micro_parado: [0.85, 0], micro_entrevista: [0.85, 0], paraguas_parado: [0.85, 0], movil_mirar: [0.85, 0], movil_llamar: [0.85, 0],
};
/** Manos que agarran algo y conservan los dedos cerrados de la captura. */
const AGARRE: [RegExp, string][] = [[/^(micro|paraguas|movil|camara_tv|foto)_?/, "r"], [/^(camara_tv|foto)/, "l"]];
/** Clips en los que la cabeza baja a mirar lo que se tiene en la mano. */
const MIRA_LA_MANO = /^(movil_mirar|foto)/;
/** Cuánto se cierra cada falange con la mano en reposo (rad). */
const DEDOS: Record<string, [number, number, number]> = {
  index: [0.22, 0.34, 0.22], middle: [0.32, 0.42, 0.28], ring: [0.40, 0.48, 0.32], pinky: [0.46, 0.50, 0.34], thumb: [0.05, 0.15, 0.2],
};

/** Otras posturas de la mano: el puño, alrededor de la base de un trofeo, alrededor de una botella y abierta para saludar. */
const POSTURAS: Record<string, Record<string, [number, number, number]>> = {
  puno: { index: [1.25, 1.55, 1.0], middle: [1.3, 1.6, 1.0], ring: [1.35, 1.6, 1.0], pinky: [1.4, 1.55, 1.0], thumb: [0.35, 0.75, 0.75] },
  base: { index: [0.30, 0.45, 0.45], middle: [0.34, 0.50, 0.48], ring: [0.40, 0.55, 0.5], pinky: [0.48, 0.60, 0.5], thumb: [0.05, 0.25, 0.35] },
  botella: { index: [0.75, 0.95, 0.6], middle: [0.8, 1.0, 0.65], ring: [0.85, 1.05, 0.7], pinky: [0.9, 1.05, 0.7], thumb: [0.2, 0.5, 0.5] },
  abierta: { index: [0.04, 0.06, 0.04], middle: [0.05, 0.06, 0.04], ring: [0.07, 0.08, 0.05], pinky: [0.09, 0.1, 0.06], thumb: [0, 0.03, 0.05] },
};
/** Postura de la mano izquierda y de la derecha en los clips que no la llevan relajada. */
const MANOS: Record<string, [string, string]> = {
  trofeo: ["base", "base"], trofeo_una: ["puno", "botella"], trofeo_pecho: ["base", "base"], champan: ["botella", "botella"],
  festeja: ["puno", "puno"], festeja_puno: ["", "puno"], puno: ["puno", "puno"], saluda_publico: ["", "abierta"],
  aplaudir: ["abierta", "abierta"], abrazo: ["base", "base"], abatido: ["", ""], manos_cabeza: ["base", "base"],
};

/** Clips en los que se camina o se está sentado: conservan las piernas de la captura. */
const CON_PIERNAS = /andar|trotar|sentado/;
/** Altura de la pelvis en los clips sentados, para que el cuerpo quede sobre el asiento, y la del hombre en reposo. */
const PELVIS_SENTADO = 0.71, PELVIS_REF = 0.979;
/** Cuánto se abre la zancada respecto a la captura. */
export const PASO = 0.88;
/** Cuánto queda del balanceo de la captura en las piernas de quien está de pie, y separación de los pies (m). */
const RESTO_PIERNAS = 0.18, SEPARACION_PIES = 0.24;

/**
 * Prepara los clips para un cuerpo MPFB2 (hombre o mujer): lleva la pelvis a su altura y rehace las piernas de quien
 * está de pie. La captura trae las rodillas flexionadas 25-39° y los pies a medio metro, como en guardia.
 * `alturaSentado`: a qué altura del modelo tiene que quedar la pelvis al sentarse.
 */
export function prepararClipsV2(
  clips: Map<string, THREE.AnimationClip>,
  plantilla: THREE.Object3D,
  alturaSentado = PELVIS_SENTADO,
): Map<string, THREE.AnimationClip> {
  const g = cloneSkinned(plantilla) as THREE.Object3D;
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1);
  const h = (n: string) => g.getObjectByName(n);
  const pelvis = h("pelvis");
  if (!pelvis) return clips;
  g.updateMatrixWorld(true);
  const lados = ["l", "r"].map((l) => ({ muslo: h(`thigh_${l}`), pierna: h(`calf_${l}`), pie: h(`foot_${l}`) }));
  const tronco = [pelvis, h("spine_01"), h("spine_02"), h("spine_03")];
  const pos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const giro = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
  /** Pone la rotación de mundo de un hueso. */
  const gira = (o: THREE.Object3D, q: THREE.Quaternion) => { o.quaternion.copy(giro(o.parent).invert().multiply(q)); o.updateWorldMatrix(false, true); };

  // postura de pie: la de reposo con los pies juntos bajo la cadera
  const giroPie = lados.map((x) => giro(x.pie)), yPie = pos(lados[0].pie).y, yPelvis = pos(pelvis).y;
  const sep = SEPARACION_PIES * (yPelvis / PELVIS_REF);
  lados.forEach((x, i) => {
    const cadera = pos(x.muslo), pie = pos(x.pie), lado = Math.sign(pie.x) || 1;
    const angulo = Math.atan2(pie.x - cadera.x, cadera.y - pie.y) - Math.atan2((lado * sep) / 2 - cadera.x, cadera.y - pie.y);
    gira(x.muslo, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -angulo).multiply(giro(x.muslo)));
    gira(x.pie, giroPie[i]);
  });
  // ---- manos en reposo: dedos juntos y algo cerrados. La captura los trae abiertos y rígidos.
  const X = new THREE.Vector3(1, 0, 0), qv = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
  const brazos = ["l", "r"].map((l) => {
    const mano = h(`hand_${l}`), medio = h(`middle_01_${l}`), signo = Math.sign(pos(mano).x) || 1;
    // la palma mira hacia abajo y hacia el cuerpo en la pose de reposo
    const palma = pos(h(`index_01_${l}`)).sub(pos(mano)).cross(pos(h(`pinky_01_${l}`)).sub(pos(mano))).normalize();
    if (palma.dot(new THREE.Vector3(-signo, -1, 0)) < 0) palma.negate();
    const alMedio = pos(h(`middle_02_${l}`)).sub(pos(medio)).normalize();
    const cierra = (tabla: typeof DEDOS) => {
     const dedos: { hueso: THREE.Object3D; q: THREE.Quaternion }[] = [];
     for (const [dedo, angulos] of Object.entries(tabla)) angulos.forEach((angulo, k) => {
      const hueso = h(`${dedo}_0${k + 1}_${l}`), sig = h(`${dedo}_0${k + 2}_${l}`);
      if (!hueso) return;
      if (sig) hueso.userData.dir = pos(sig).sub(pos(hueso)).normalize();
      const dir: THREE.Vector3 = hueso.userData.dir ?? h(`${dedo}_0${k}_${l}`).userData.dir;
      const eje = dir.clone().cross(palma).normalize().applyQuaternion(giro(hueso).invert());
      const q = hueso.quaternion.clone();
      if (k === 0 && dedo !== "thumb") { // junta los dedos
        const junto = qv(dir, dir.clone().lerp(alMedio, 0.6)).multiply(giro(hueso));
        q.copy(giro(hueso.parent).invert().multiply(junto));
      }
      dedos.push({ hueso, q: q.multiply(new THREE.Quaternion().setFromAxisAngle(eje, angulo)) });
     });
     return dedos;
    };
    const palmaLocal = palma.clone().applyQuaternion(giro(mano).invert());
    return { l, signo, clavicula: h(`clavicle_${l}`), brazo: h(`upperarm_${l}`), antebrazo: h(`lowerarm_${l}`), mano, medio, palmaLocal, dedos: cierra(DEDOS), posturas: new Map(Object.entries(POSTURAS).map(([n, t]) => [n, cierra(t)])) };
  });
  /** Orienta un hueso para que apunte a `destino`, en la proporción `k`. */
  const apunta = (o: THREE.Object3D, hijo: THREE.Object3D, destino: THREE.Vector3, k: number) =>
    gira(o, new THREE.Quaternion().slerp(qv(pos(hijo).sub(pos(o)), destino), k).multiply(giro(o)));
  /** Deja caer el brazo junto al cuerpo, con el codo suelto y la palma hacia el muslo. */
  const relaja = (b: (typeof brazos)[number], k: number) => {
    b.clavicula.quaternion.slerp(claviculas.get(b.clavicula)!, k);
    b.clavicula.updateWorldMatrix(false, true);
    apunta(b.brazo, b.antebrazo, new THREE.Vector3(b.signo * 0.17, -1, -0.02), k);
    apunta(b.antebrazo, b.mano, new THREE.Vector3(b.signo * 0.03, -1, 0.26), k);
    apunta(b.mano, b.medio, new THREE.Vector3(-b.signo * 0.04, -1, 0.2), k);
    // el giro de la palma se reparte entre antebrazo y muñeca, para no retorcer la manga
    for (const [o, parte] of [[b.antebrazo, 0.5], [b.mano, 1]] as const) {
      const eje = pos(b.medio).sub(pos(b.mano)).normalize();
      const n = b.palmaLocal.clone().applyQuaternion(giro(b.mano)).projectOnPlane(eje).normalize();
      const meta = X.clone().multiplyScalar(-b.signo).add(new THREE.Vector3(0, 0, -0.35)).projectOnPlane(eje).normalize();
      const angulo = Math.atan2(n.clone().cross(meta).dot(eje), n.dot(meta));
      gira(o, new THREE.Quaternion().setFromAxisAngle(eje, angulo * parte * k).multiply(giro(o)));
    }
  };
  const ventana = (f: number, inicio: number, sube: number, baja: number, fin: number) =>
    THREE.MathUtils.smoothstep(f, inicio, sube) * (1 - THREE.MathUtils.smoothstep(f, baja, fin));

  /**
   * Gestos de charla, que la captura casi no trae: el antebrazo sube, marca el ritmo y vuelve a caer. `f` es el avance
   * del clip (0-1); empieza y acaba con los brazos abajo. «explica» usa la derecha y «enfatico», las dos.
   */
  const gesticula = (b: (typeof brazos)[number], f: number, enfatico: boolean) => {
    if (!enfatico && b.l === "l") return;
    // La izquierda entra después. Entre las dos ideas el brazo descansa sin caer del todo.
    const u = f - (b.l === "l" ? 0.055 : 0);
    const sube = ventana(u, 0.03, 0.18, 0.74, 0.94) * (1 - 0.38 * ventana(u, 0.32, 0.43, 0.48, 0.61));
    const fase = u * Math.PI * 2 * (enfatico ? 3 : 2);
    const ritmo = Math.sin(fase), vaiven = Math.sin(fase * 0.5);
    apunta(b.brazo, b.antebrazo, new THREE.Vector3(b.signo * (0.24 + 0.05 * vaiven), -1, 0.22), sube);
    apunta(b.antebrazo, b.mano, new THREE.Vector3(b.signo * (enfatico ? -0.12 : 0.12 + 0.28 * vaiven), 0.12 + 0.16 * ritmo, 1), sube);
    apunta(b.mano, b.medio, new THREE.Vector3(b.signo * (enfatico ? -0.2 : 0.1 + 0.2 * vaiven), 0.14 + 0.19 * Math.sin(fase - 0.38), 1), sube);
    // palma hacia dentro y algo hacia arriba
    const eje = pos(b.medio).sub(pos(b.mano)).normalize();
    const n = b.palmaLocal.clone().applyQuaternion(giro(b.mano)).projectOnPlane(eje).normalize();
    const meta = new THREE.Vector3(-b.signo, enfatico ? 0.15 : 0.8, 0).projectOnPlane(eje).normalize();
    const angulo = Math.atan2(n.clone().cross(meta).dot(eje), n.dot(meta)) * sube;
    gira(b.antebrazo, new THREE.Quaternion().setFromAxisAngle(eje, angulo * 0.5).multiply(giro(b.antebrazo)));
    gira(b.mano, new THREE.Quaternion().setFromAxisAngle(eje, angulo * 0.5).multiply(giro(b.mano)));
  };
  const EJE_X = new THREE.Vector3(1, 0, 0);
  const inclina = (o: THREE.Object3D, angulo: number) => gira(o, new THREE.Quaternion().setFromAxisAngle(EJE_X, angulo).multiply(giro(o)));
  /** Lleva el extremo de una pierna o un brazo a `destino` doblando la rodilla o el codo hacia `hacia`. */
  const alcanza = (alto: THREE.Object3D, medio: THREE.Object3D, fin: THREE.Object3D, destino: THREE.Vector3, hacia: THREE.Vector3) => {
    const a = pos(alto), l1 = a.distanceTo(pos(medio)), l2 = pos(medio).distanceTo(pos(fin));
    const dir = destino.clone().sub(a), d = Math.min(dir.length(), (l1 + l2) * 0.995);
    dir.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), alza = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const lado = hacia.clone().projectOnPlane(dir).normalize();
    const codo = a.clone().addScaledVector(dir, x).addScaledVector(lado, alza);
    apunta(alto, medio, codo.sub(a), 1);
    apunta(medio, fin, a.addScaledVector(dir, d).sub(pos(medio)), 1);
  };
  /**
   * Mecánicos trabajando, que la captura no trae. «mecanico»: de pie e inclinado, con las dos manos en el coche.
   * «agachado»: rodilla en tierra a la altura de la rueda, con la pistola en la derecha. `f` es el avance del clip (0-1).
   */
  const trabaja = (f: number, agachado: boolean) => {
    const e = yPelvis / PELVIS_REF, w = f * Math.PI * 2, [izq, der] = lados[0].muslo && pos(lados[0].pie).x > 0 ? [0, 1] : [1, 0];
    // Acerca la herramienta, aprieta dos veces y retírala para comprobar el ajuste.
    const contacto = ventana(f, 0.06, 0.23, 0.72, 0.9);
    const fuerza = ventana(f, 0.24, 0.33, 0.36, 0.46) + 0.75 * ventana(f, 0.49, 0.58, 0.63, 0.72);
    const p = agachado ? new THREE.Vector3(0, 0.51 * e, -0.02) : new THREE.Vector3(0.015 * Math.sin(w), 0.9 * e, -0.1);
    p.applyMatrix4(alPadre);
    pelvis.position.copy(p);
    g.updateMatrixWorld(true);
    inclina(pelvis, agachado ? 0.34 : 0.42);
    tronco.slice(1).forEach((o) => inclina(o, (agachado ? 0.17 : 0.13) + 0.011 * contacto + 0.006 * fuerza));
    // la cabeza mira a las manos
    gira(cabeza, new THREE.Quaternion().setFromAxisAngle(EJE_X, agachado ? 0.45 : 0.55).multiply(cabezaRecta));
    inclina(cabeza, 0.035 * ventana(f, 0, 0.14, 0.75, 0.96));
    const delante = new THREE.Vector3(0, 0.1, 1);
    lados.forEach((x, k) => {
      const s = Math.sign(pos(x.muslo).x) || 1;
      if (agachado && k === der) { // rodilla en tierra y el pie estirado detrás
        apunta(x.muslo, x.pierna, new THREE.Vector3(s * 0.12, -1, 0.02), 1);
        apunta(x.pierna, x.pie, new THREE.Vector3(0, 0.02, -1), 1);
        gira(x.pie, new THREE.Quaternion().setFromAxisAngle(EJE_X, 1.25).multiply(giroPie[k]));
        return;
      }
      const pie = agachado ? new THREE.Vector3(s * 0.16 * e, yPie, 0.33 * e) : new THREE.Vector3(s * 0.17 * e, yPie, (k === izq ? 0.14 : -0.12) * e);
      alcanza(x.muslo, x.pierna, x.pie, pie, delante);
      gira(x.pie, giroPie[k]);
    });
    brazos.forEach((b) => {
      const s = b.signo, esDer = b.l === "r";
      // La izquierda sostiene la pieza mientras la derecha trabaja.
      const meta = agachado
        ? new THREE.Vector3(s * (esDer ? 0.05 : 0.17), esDer ? 0.42 + 0.03 * contacto : 0.5,
            esDer ? 0.49 + 0.08 * contacto - 0.009 * fuerza : 0.54)
        : new THREE.Vector3(s * (esDer ? 0.16 - 0.045 * fuerza : 0.15),
            esDer ? 0.89 - 0.034 * contacto - 0.018 * fuerza : 0.86,
            esDer ? 0.46 + 0.055 * contacto : 0.5);
      alcanza(b.brazo, b.antebrazo, b.mano, meta.multiplyScalar(e), new THREE.Vector3(s * 0.9, -0.7, -0.4));
      apunta(b.mano, b.medio, new THREE.Vector3(-s * 0.12, agachado ? -0.05 : -0.45 + (esDer ? 0.18 * fuerza : 0), 1), 1);
    });
  };
  /** Altura de los hombros respecto a la del hombre: con ella se miden los gestos de brazos (la cadera de ella queda más baja). */
  const eBrazos = pos(brazos[0].brazo).y / 1.453;
  /**
   * Orienta la mano: los dedos hacia `dedos` y la palma hacia `meta`. Medio giro lo hace el antebrazo, siempre sobre su propio
   * eje: girándolo sobre el de la mano, la muñeca se iba de su sitio y el puño acababa detrás de la cabeza.
   */
  const encara = (b: (typeof brazos)[number], dedos: THREE.Vector3, meta: THREE.Vector3) => {
    const giraPalma = (o: THREE.Object3D, eje: THREE.Vector3, parte: number) => {
      const n = b.palmaLocal.clone().applyQuaternion(giro(b.mano)).projectOnPlane(eje).normalize(), m = meta.clone().projectOnPlane(eje).normalize();
      gira(o, new THREE.Quaternion().setFromAxisAngle(eje, Math.atan2(n.clone().cross(m).dot(eje), n.dot(m)) * parte).multiply(giro(o)));
    };
    giraPalma(b.antebrazo, pos(b.mano).sub(pos(b.antebrazo)).normalize(), 0.5);
    apunta(b.mano, b.medio, dedos, 1);
    giraPalma(b.mano, pos(b.medio).sub(pos(b.mano)).normalize(), 1);
  };
  /**
   * Gestos de celebración; `f` es el avance del clip (0-1).
   * Pilotos: «trofeo» (en alto con las dos manos), «trofeo_una» (en alto con la derecha y el puño izquierdo), «trofeo_pecho»
   * (lo sujeta delante y lo mira), «champan», «puno» y «saluda_publico». Equipo: «festeja» (los dos puños, dando botes) y
   * «festeja_puno» (solo el derecho).
   */
  const celebra = (nombre: string, f: number, dura: number) => {
    const e = yPelvis / PELVIS_REF, w = f * Math.PI * 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    if (nombre.startsWith("festeja")) {
      const bote = 0.06 * e * (0.5 - 0.5 * Math.cos(w * 5)), p = V(0, yPelvis - 0.02 * e - bote, 0);
      pelvis.position.copy(p.applyMatrix4(alPadre));
      g.updateMatrixWorld(true);
      lados.forEach((x, k) => {
        const s = Math.sign(pos(x.muslo).x) || 1;
        alcanza(x.muslo, x.pierna, x.pie, V(s * 0.15 * e, yPie, 0), V(0, 0, 1));
        gira(x.pie, giroPie[k]);
      });
    }
    // el cuerpo acompaña: se balancea, se echa atrás al levantar los brazos y saca un hombro
    const [ladea, tumba, vuelve, mirada] = ({
      trofeo: [0.035 * Math.sin(w), -0.035, 0, -0.12], trofeo_una: [0.05 + 0.03 * Math.sin(w * 2), -0.03, 0.10, -0.08], trofeo_pecho: [0.02 * Math.sin(w), 0.02, 0, 0.26 - 0.16 * Math.max(0, Math.sin(w))],
      champan: [0.03 * Math.sin(w * 3), 0.05, 0.08 * Math.sin(w), 0], puno: [0.02 * Math.sin(w * 2), 0.04, 0.09, 0.04], aplaudir: [0.02 * Math.sin(w), 0.03, 0.04 * Math.sin(w), 0.02], saluda_publico: [0.03 * Math.sin(w), 0, 0.12 * Math.sin(w), -0.04],
      abrazo: [0.05 * Math.sin(w), 0.13, 0.10, 0.10], abatido: [0.015 * Math.sin(w), 0.24, 0, 0.55 + 0.05 * Math.sin(w)], manos_cabeza: [0.03 * Math.sin(w), 0.06, 0.06 * Math.sin(w), 0.22],
      festeja: [0.03 * Math.sin(w * 2), -0.04, 0, -0.14], festeja_puno: [0.05 * Math.sin(w), -0.02, 0.12, -0.10],
    } as Record<string, number[]>)[nombre];
    const giroCuerpo = new THREE.Quaternion().setFromEuler(new THREE.Euler(tumba / 3, vuelve / 3, ladea / 3));
    tronco.slice(1).forEach((o) => gira(o, giroCuerpo.clone().multiply(giro(o))));
    gira(cabeza, new THREE.Quaternion().setFromEuler(new THREE.Euler(mirada, vuelve * 0.4, ladea * 0.6)).multiply(cabezaRecta));
    const rebota = 0.5 - 0.5 * Math.cos(w * 5), aprieta = Math.pow(0.5 - 0.5 * Math.cos(w * 3), 2);
    // unas 2,3 palmadas por segundo; las manos se abren despacio y se juntan de golpe
    const palmada = Math.pow(0.5 - 0.5 * Math.cos(w * Math.max(1, Math.round(dura * 2.3)) + Math.PI), 1.4);
    brazos.forEach((b) => {
      const s = b.signo, der = b.l === "r", fuera = V(s, 0.1, 0.25), abajo = V(s * 0.8, -0.7, -0.2), dentro = V(-s, 0, 0), publico = V(0, 0, 1);
      // [dónde va la muñeca, hacia dónde el codo, hacia dónde los dedos, hacia dónde la palma]; null: el brazo cae relajado
      const gesto: Record<string, [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] | null> = {
        trofeo: [V(s * 0.118, 1.93 + 0.04 * Math.sin(w * 2), 0.16), fuera, V(-s * 0.05, 1, 0.05), dentro],
        trofeo_una: der ? [V(s * 0.20, 1.97 + 0.03 * Math.sin(w * 2), 0.14), fuera, V(-s * 0.25, 1, 0.12), V(-s, 0, 0.5)]
          : [V(s * 0.36, 1.50 + 0.13 * Math.sin(w * 4), 0.24), abajo, V(-s * 0.1, 1, 0.1), V(-s * 0.4, 0, -1)],
        trofeo_pecho: [V(s * 0.120, 1.10 + 0.10 * Math.max(0, Math.sin(w)), 0.33), abajo, V(-s * 0.15, 0.55, 0.85), dentro],
        champan: [V(s * (der ? 0.05 : 0.02), (der ? 1.12 : 1.27) + 0.045 * Math.sin(w * 9), (der ? 0.34 : 0.44) + 0.03 * Math.sin(w * 9)), V(s, -0.6, -0.3), V(-s * 0.7, 0.2, 0.7), V(-s * 0.4, 0.2, -1)],
        // el puño delante del pecho, a la altura de la barbilla, apretando hacia abajo
        puno: der ? [V(s * 0.20, 1.44 - 0.13 * aprieta, 0.33 - 0.03 * aprieta), V(s * 0.35, -1, -0.1), V(-s * 0.15, 1, 0.12), V(-s * 0.5, 0, -1)] : null,
        aplaudir: [V(s * (0.045 + 0.10 * palmada), 1.20 + (der ? 0.02 : 0), 0.33), V(s * 0.6, -1, -0.15), V(-s * (0.10 - 0.05 * palmada), 0.62, 0.8), dentro],
        saluda_publico: der ? [V(s * (0.40 + 0.13 * Math.sin(w * 4)), 1.80 - 0.05 * Math.abs(Math.sin(w * 4)), 0.16), abajo, V(s * 0.35 * Math.sin(w * 4), 1, 0.05), publico] : null,
        festeja: [V(s * (0.32 + 0.05 * Math.sin(w * 5 + s)), 1.86 - 0.12 * (0.5 - 0.5 * Math.cos(w * 5 + (der ? 0 : 1.2))), 0.12), fuera, V(-s * 0.1, 1, 0.05), V(-s * 0.5, 0, 1)],
        // la derecha por encima del hombro del otro, dando palmadas; la izquierda, por la cintura
        abrazo: der ? [V(s * 0.10, 1.44 + 0.02 * Math.max(0, Math.sin(w * 6)), 0.44 + 0.03 * Math.sin(w * 6)), V(s, 0.25, -0.1), V(-s * 0.75, -0.35, 0.45), V(0, -0.2, -1)]
          : [V(s * 0.17, 1.14, 0.42), V(s, -0.35, -0.1), V(-s * 0.85, 0.1, 0.35), V(0, 0, -1)],
        abatido: null,
        manos_cabeza: [V(s * 0.165, 0.085, 0.02), /* respecto a la cabeza */ V(s, 0.1, 0.35), V(-s * 0.72, 0.42, -0.5), V(-s * 0.6, -0.6, -0.2)],
        festeja_puno: der ? [V(s * 0.26, 1.90 - 0.22 * rebota, 0.14), abajo, V(-s * 0.05, 1, 0.1), V(-s * 0.4, 0, -1)] : null,
      };
      const paso = gesto[nombre];
      if (!paso) return;
      alcanza(b.brazo, b.antebrazo, b.mano, nombre === "manos_cabeza" ? pos(cabeza).add(paso[0].multiplyScalar(eBrazos)) : paso[0].multiplyScalar(eBrazos), paso[1]);
      apunta(b.mano, b.medio, paso[2], 1);
      encara(b, paso[2], paso[3]);
    });
  };
  /**
   * La captura anda a zancadas de casi 80 cm, con la pierna de atrás muy estirada: se cierran los muslos alrededor de su
   * postura media y se baja la pelvis lo que haga falta para que el pie de apoyo siga en el suelo.
   */
  const acortaPaso = (c: THREE.AnimationClip, mx: THREE.AnimationMixer, dura: number) => {
    const n = Math.max(8, Math.round(dura * 24)) + 1, t = new Float32Array(n), q = lados.map(() => [[], [], []] as THREE.Quaternion[][]), alto: number[] = [], sitio: THREE.Vector3[] = [], pies: THREE.Quaternion[][] = [];
    for (let i = 0; i < n; i++) {
      t[i] = (dura * i) / (n - 1);
      mx.setTime(i === n - 1 ? 0 : t[i]);
      g.updateMatrixWorld(true);
      lados.forEach((x, k) => { q[k][0].push(x.muslo.quaternion.clone()); q[k][1].push(x.pierna.quaternion.clone()); });
      pies.push(lados.map((x) => giro(x.pie)));
      alto.push(Math.min(pos(lados[0].pie).y, pos(lados[1].pie).y)); sitio.push(pelvis.position.clone());
    }
    const media = q.map(([m]) => m.slice(1).reduce((a, b, i) => a.slerp(b, 1 / (i + 2)), m[0].clone())), pel = c.tracks.find((x: any) => x.name === "pelvis.position"), subida: number[] = [];
    for (let i = 0; i < n; i++) {
      mx.setTime(i === n - 1 ? 0 : t[i]);
      lados.forEach((x, k) => x.muslo.quaternion.copy(media[k].clone().slerp(q[k][0][i], PASO)));
      g.updateMatrixWorld(true);
      lados.forEach((x, k) => { gira(x.pie, pies[i][k]); q[k][2].push(x.pie.quaternion.clone()); q[k][0][i] = x.muslo.quaternion.clone(); });
      const p = pos(pelvis); p.y += alto[i] - Math.min(pos(lados[0].pie).y, pos(lados[1].pie).y);
      // la altura de la pelvis ya viene escalada a este cuerpo en su pista: solo se le suma la diferencia
      subida.push(p.applyMatrix4(alPadre).sub(sitio[i]).length() * Math.sign(alto[i] - Math.min(pos(lados[0].pie).y, pos(lados[1].pie).y)));
    }
    const arriba = new THREE.Vector3(0, 1, 0).transformDirection(alPadre), nombres = new Set(lados.flatMap((x) => [`${x.muslo.name}.quaternion`, `${x.pie.name}.quaternion`]));
    if (pel) {
      const lee = pel.createInterpolant(), vals: number[] = [];
      for (let i = 0; i < n; i++) vals.push(...new THREE.Vector3().fromArray(lee.evaluate(t[i])).addScaledVector(arriba, subida[i]).toArray());
      c.tracks = [...c.tracks.filter((x: any) => x !== pel), new THREE.VectorKeyframeTrack("pelvis.position", t, vals)];
    }
    c.tracks = [...c.tracks.filter((x: any) => !nombres.has(x.name)), ...lados.flatMap((x, k) => [[x.muslo, 0], [x.pie, 2]].map(([o, w]: any) => new THREE.QuaternionKeyframeTrack(`${o.name}.quaternion`, t, q[k][w].flatMap((z: THREE.Quaternion) => z.toArray()))))];
  };
  const claviculas = new Map(brazos.map((b) => [b.clavicula, b.clavicula.quaternion.clone()]));
  const cuello = h("neck_01"), cabeza = h("head"), cuelloRecto = cuello.quaternion.clone(), cabezaRecta = giro(cabeza);

  const firme = lados.map((x) => ({ muslo: x.muslo.quaternion.clone(), pierna: x.pierna.quaternion.clone() }));
  const recto = tronco.map((o) => o.quaternion.clone());
  const centro0 = pos(lados[0].pie).add(pos(lados[1].pie)).multiplyScalar(0.5);
  const alPadre = pelvis.parent.matrixWorld.clone().invert();

  const out = new Map<string, THREE.AnimationClip>();
  const fuentes = new Map(clips), quietud = clips.get("parado_formal");
  if (quietud) for (const n of ["hablar_explica", "hablar_enfatico"]) fuentes.set(n, quietud);
  if (quietud) for (const n of ["mecanico", "agachado", ...Object.keys(MANOS)]) fuentes.set(n, quietud);
  for (const [nombre, clip] of fuentes) {
    const c = clip.clone();
    c.name = nombre;
    const mx = new THREE.AnimationMixer(g);
    mx.clipAction(clip).play();
    const sentado = nombre.startsWith("sentado"), dePie = !CON_PIERNAS.test(nombre);
    const n = dePie ? Math.max(2, Math.ceil(clip.duration * (nombre === "aplaudir" ? 24 : MANOS[nombre] ? 15 : 10))) + 1 : 0;
    if (!dePie) {
      // La altura es la coordenada de la pelvis que apunta hacia arriba en el mundo (el esqueleto viene con el eje Z arriba)
      const tr = c.tracks.find((t: any) => t.name === "pelvis.position");
      if (tr) {
        const v = new THREE.Vector3(), vals = tr.values.slice(), k = yPelvis / PELVIS_REF;
        for (let i = 0; i < vals.length; i += 3) {
          v.fromArray(vals, i).applyMatrix4(pelvis.parent.matrixWorld);
          v.y = sentado ? alturaSentado + (v.y - PELVIS_SENTADO) * k : v.y * k;
          v.applyMatrix4(alPadre).toArray(vals, i);
        }
        tr.values = vals;
      }
      if (!sentado) acortaPaso(c, mx, clip.duration);
      // Conserva la oposición brazo-pierna de la captura, con menos vuelo en la marcha formal.
      if (nombre === "andar" || nombre === "andar_formal") {
        for (const b of brazos) {
          const pista = c.tracks.find((t: any) => t.name === `${b.brazo.name}.quaternion`);
          if (!pista) continue;
          const v = pista.values, centro = new THREE.Quaternion().fromArray(v), q = new THREE.Quaternion();
          for (let i = 4; i < v.length - 4; i += 4) centro.slerp(q.fromArray(v, i), 4 / (i + 4));
          for (let i = 0; i < v.length; i += 4) {
            q.fromArray(v, i).slerp(centro, nombre === "andar_formal" ? 0.32 : 0.12).toArray(v, i);
          }
        }
      }
    } else {
      const tiempos = new Float32Array(n), pistas = new Map<any, number[]>(), sitio: number[] = [];
      const guarda = (o: any) => { const q = o.quaternion, l = pistas.get(o) ?? pistas.set(o, []).get(o); l.push(q.x, q.y, q.z, q.w); };
      for (let i = 0; i < n; i++) {
        tiempos[i] = (clip.duration * i) / (n - 1);
        // el último fotograma es el primero, para que el bucle no dé un salto
        mx.setTime(i === n - 1 ? 0 : tiempos[i]);
        tronco.forEach((o, k) => o.quaternion.slerp(recto[k], 0.8));
        g.updateMatrixWorld(true);
        lados.forEach((x, k) => {
          x.muslo.quaternion.copy(firme[k].muslo.clone().slerp(x.muslo.quaternion, RESTO_PIERNAS));
          x.pierna.quaternion.copy(firme[k].pierna.clone().slerp(x.pierna.quaternion, RESTO_PIERNAS));
          x.muslo.updateWorldMatrix(false, true);
          gira(x.pie, giroPie[k]);
        });
        if (!MIRA_LA_MANO.test(nombre)) {
          cuello.quaternion.slerp(cuelloRecto, 0.7);
          cuello.updateWorldMatrix(false, true);
          gira(cabeza, giro(cabeza).slerp(cabezaRecta, 0.75));
        }
        const libres = BRAZOS_LIBRES[nombre];
        if (libres) brazos.forEach((b, k) => relaja(b, libres[k]));
        if (nombre.startsWith("hablar_")) brazos.forEach((b) => gesticula(b, i / (n - 1), nombre === "hablar_enfatico"));
        const [a, b] = lados.map((x) => pos(x.pie)), p = pos(pelvis);
        if (nombre === "mecanico" || nombre === "agachado") {
          brazos.forEach((x) => relaja(x, 0.85));
          trabaja(i / (n - 1), nombre === "agachado");
          p.copy(pos(pelvis));
        } else if (nombre.startsWith("festeja")) {
          celebra(nombre, i / (n - 1), clip.duration);
          p.copy(pos(pelvis));
        } else {
          if (MANOS[nombre]) celebra(nombre, i / (n - 1), clip.duration);
          // los pies no patinan ni se despegan: se mueve la pelvis
          p.x += centro0.x - (a.x + b.x) / 2; p.z += centro0.z - (a.z + b.z) / 2; p.y += yPie - Math.min(a.y, b.y);
        }
        p.applyMatrix4(alPadre).toArray(sitio, i * 3);
        for (const o of [...tronco, cuello, cabeza, ...brazos.flatMap((b) => [b.clavicula, b.brazo, b.antebrazo, b.mano]), ...lados.flatMap((x) => [x.muslo, x.pierna, x.pie])]) guarda(o);
      }
      const nuevas = [...pistas].map(([o, v]) => new THREE.QuaternionKeyframeTrack(`${o.name}.quaternion`, tiempos, v));
      nuevas.push(new THREE.VectorKeyframeTrack("pelvis.position", tiempos, sitio));
      const cambia = new Set(nuevas.map((t: any) => t.name));
      c.tracks = [...c.tracks.filter((t: any) => !cambia.has(t.name)), ...nuevas];
    }
    // manos libres en reposo
    const cerrada = new Set(AGARRE.filter(([r]) => r.test(nombre)).map(([, l]) => l));
    const sueltos = brazos.filter((b) => !cerrada.has(b.l)).flatMap((b, k) => b.posturas.get(MANOS[nombre]?.[k] ?? "") ?? b.dedos);
    const nombres = new Set(sueltos.map((d) => `${d.hueso.name}.quaternion`));
    c.tracks = [...c.tracks.filter((t: any) => !nombres.has(t.name)), ...sueltos.map((d) => new THREE.QuaternionKeyframeTrack(`${d.hueso.name}.quaternion`, [0], d.q.toArray()))];
    mx.stopAllAction();
    mx.uncacheRoot(g);
    out.set(nombre, c);
  }
  // Andar con algo en las manos: las piernas de «andar» y los brazos del clip parado que lo sujeta
  const andar = out.get("andar");
  for (const [nuevo, base, lado] of [["micro_andar", "micro_parado", "_r"], ["foto_andar", "foto_parado", "_[lr]"]]) {
    const quieto = out.get(base);
    if (!andar || !quieto) continue;
    const delBrazo = new RegExp(`^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)\\w*${lado}\\.`);
    const c = andar.clone();
    c.name = nuevo;
    c.tracks = [...c.tracks.filter((t: any) => !delBrazo.test(t.name)),
      ...quieto.tracks.filter((t: any) => delBrazo.test(t.name)).map((t: any) => new THREE.QuaternionKeyframeTrack(t.name, [0], [...t.values.slice(0, 4)]))];
    out.set(nuevo, c);
  }
  return out;
}

export type AccesorioV2 = "trofeo" | "trofeo_una" | "trofeo_pecho" | "botella" | "pistola" | "micro" | "paraguas" | "camara_foto" | "movil" | "camara_tv" | "plano" | "pase";
export type SitiosAccesoriosV2 = Map<AccesorioV2, { hueso: string; matriz: THREE.Matrix4 }>;

/**
 * Dónde va cada accesorio respecto a su hueso, con la postura del clip que lo sujeta. Los objetos tienen el origen en
 * el punto de agarre, +Y hacia arriba y +Z hacia su frente (los mismos que usan los personajes antiguos).
 */
export function sitiosAccesoriosV2(clips: Map<string, THREE.AnimationClip>, plantilla: THREE.Object3D): SitiosAccesoriosV2 {
  const out: SitiosAccesoriosV2 = new Map();
  const g = cloneSkinned(plantilla) as THREE.Object3D;
  g.position.set(0, 0, 0); g.scale.setScalar(1);
  g.updateMatrixWorld(true);
  const pos = (n: string) => g.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  // hueco de la mano cerrada, entre los nudillos y el pulgar
  const palma = (l: string) => pos(`middle_01_${l}`).add(pos(`middle_02_${l}`)).multiplyScalar(0.5).lerp(pos(`thumb_02_${l}`), 0.35);
  const talla = pos("pelvis").y / PELVIS_REF;
  const pon = (acc: AccesorioV2, clip: string | null, f: number, hueso: string, sitio: () => { p: THREE.Vector3; arriba: THREE.Vector3; frente: THREE.Vector3 }) => {
    const c = clip && clips.get(clip);
    if (clip && !c) return;
    const mx = new THREE.AnimationMixer(g);
    if (c) { mx.clipAction(c).play(); mx.setTime(c.duration * f); }
    g.updateMatrixWorld(true);
    const { p, arriba, frente } = sitio(), y = arriba.normalize(), z = frente.addScaledVector(y, -frente.dot(y)).normalize();
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(p);
    out.set(acc, { hueso, matriz: g.getObjectByName(hueso).matrixWorld.clone().invert().multiply(m) });
    mx.stopAllAction(); mx.uncacheRoot(g);
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  pon("pase", null, 0, "spine_03", () => ({ p: v(0, 1.25 * talla, 0.05 * talla), arriba: v(0, 1, 0), frente: v(0, 0, 1) }));
  pon("micro", "micro_entrevista", 0.5, "hand_r", () => ({ p: palma("r"), arriba: v(0, 0.86, 0.5), frente: v(0, -0.5, 0.86) }));
  pon("paraguas", "paraguas_parado", 0, "hand_r", () => ({ p: palma("r"), arriba: v(0, 1, -0.06), frente: v(0, 0, 1) }));
  pon("camara_foto", "foto_disparar", 0.5, "hand_r", () => ({ p: palma("r").lerp(palma("l"), 0.5).add(v(0, 0, -0.05)), arriba: v(0, 1, 0), frente: v(0, 0, 1) }));
  pon("movil", "movil_mirar", 0.5, "hand_r", () => { const p = palma("r"), alOjo = pos("head").add(v(0, 0.1, 0.08)).sub(p); return { p: p.add(v(0, 0.04, 0)), arriba: v(0, 1, 0.35), frente: alOjo }; });
  pon("camara_tv", "camara_tv", 0, "spine_03", () => ({ p: pos("upperarm_r").add(v(0.187, 0.02, 0.06)), arriba: v(0, 1, 0), frente: v(0, 0, 1) }));
  // podio: la copa entre las dos manos, y la botella en la derecha con la boca hacia delante
  pon("trofeo", "trofeo", 0, "hand_r", () => ({ p: palma("r").lerp(palma("l"), 0.5), arriba: v(0, 1, 0.05), frente: v(0, 0, 1) }));
  pon("trofeo_pecho", "trofeo_pecho", 0, "hand_r", () => ({ p: palma("r").lerp(palma("l"), 0.5), arriba: v(0, 1, 0.05), frente: v(0, 0, 1) }));
  pon("trofeo_una", "trofeo_una", 0, "hand_r", () => ({ p: palma("r"), arriba: v(0.06, 1, 0.05), frente: v(0, 0, 1) }));
  pon("botella", "champan", 0, "hand_r", () => ({ p: palma("r"), arriba: palma("l").sub(palma("r")).setX(0).normalize().add(v(0, 0.1, 0.5)), frente: v(0, -0.7, 0.7) }));
  // pistola de ruedas: agarrada desde arriba, con la boca a la altura de la tuerca
  pon("pistola", "agachado", 0, "hand_r", () => ({ p: palma("r"), arriba: v(0, -1, 0), frente: v(0, 0, 1) }));
  // tableta o carpeta colgando del brazo relajado: se agarra por el canto de arriba
  pon("plano", "parado", 0, "hand_r", () => ({ p: palma("r").add(v(0, 0.03, 0)), arriba: v(0, -1, 0.15), frente: v(1, 0, 0) }));
  return out;
}
