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

/** Carga y cachea los 11 clips mocap base de `/assets/paddock/personajes/v2/animaciones.glb`. */
export function cargarAnimacionesV2(): Promise<Map<string, THREE.AnimationClip>> {
  if (!promesaClips) {
    promesaClips = (async () => {
      const loader = await getSharedDracoGltfLoader();
      const gltf = await loader.loadAsync(`${import.meta.env?.BASE_URL ?? "/"}assets/paddock/personajes/v2/animaciones.glb`);
      const mapa = new Map<string, THREE.AnimationClip>();
      for (const clip of gltf.animations ?? []) {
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
    })();
  }
  return promesaClips;
}

/** Clips en los que se camina o se está sentado: conservan las piernas de la captura. */
const CON_PIERNAS = /andar|trotar|sentado/;
/** Altura de la pelvis en los clips sentados, para que el cuerpo quede sobre el asiento, y la del hombre en reposo. */
const PELVIS_SENTADO = 0.71, PELVIS_REF = 0.979;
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
  const tronco = [pelvis, h("spine_01")];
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
  const firme = lados.map((x) => ({ muslo: x.muslo.quaternion.clone(), pierna: x.pierna.quaternion.clone() }));
  const recto = tronco.map((o) => o.quaternion.clone());
  const centro0 = pos(lados[0].pie).add(pos(lados[1].pie)).multiplyScalar(0.5);
  const alPadre = pelvis.parent.matrixWorld.clone().invert();

  const out = new Map<string, THREE.AnimationClip>();
  for (const [nombre, clip] of clips) {
    const c = clip.clone();
    const mx = new THREE.AnimationMixer(g);
    mx.clipAction(clip).play();
    const sentado = nombre.startsWith("sentado"), dePie = !CON_PIERNAS.test(nombre);
    const n = dePie ? Math.max(2, Math.ceil(clip.duration * 10)) + 1 : 0;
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
    } else {
      const tiempos = new Float32Array(n), pistas = new Map<any, number[]>(), sitio: number[] = [];
      const guarda = (o: any) => { const q = o.quaternion, l = pistas.get(o) ?? pistas.set(o, []).get(o); l.push(q.x, q.y, q.z, q.w); };
      for (let i = 0; i < n; i++) {
        tiempos[i] = (clip.duration * i) / (n - 1);
        // el último fotograma es el primero, para que el bucle no dé un salto
        mx.setTime(i === n - 1 ? 0 : tiempos[i]);
        tronco.forEach((o, k) => o.quaternion.slerp(recto[k], 0.55));
        g.updateMatrixWorld(true);
        lados.forEach((x, k) => {
          x.muslo.quaternion.copy(firme[k].muslo.clone().slerp(x.muslo.quaternion, RESTO_PIERNAS));
          x.pierna.quaternion.copy(firme[k].pierna.clone().slerp(x.pierna.quaternion, RESTO_PIERNAS));
          x.muslo.updateWorldMatrix(false, true);
          gira(x.pie, giroPie[k]);
        });
        // los pies no patinan ni se despegan: se mueve la pelvis
        const [a, b] = lados.map((x) => pos(x.pie)), p = pos(pelvis);
        p.x += centro0.x - (a.x + b.x) / 2; p.z += centro0.z - (a.z + b.z) / 2; p.y += yPie - Math.min(a.y, b.y);
        p.applyMatrix4(alPadre).toArray(sitio, i * 3);
        for (const o of [...tronco, ...lados.flatMap((x) => [x.muslo, x.pierna, x.pie])]) guarda(o);
      }
      const nuevas = [...pistas].map(([o, v]) => new THREE.QuaternionKeyframeTrack(`${o.name}.quaternion`, tiempos, v));
      nuevas.push(new THREE.VectorKeyframeTrack("pelvis.position", tiempos, sitio));
      const cambia = new Set(nuevas.map((t: any) => t.name));
      c.tracks = [...c.tracks.filter((t: any) => !cambia.has(t.name)), ...nuevas];
    }
    mx.stopAllAction();
    mx.uncacheRoot(g);
    out.set(nombre, c);
  }
  return out;
}
