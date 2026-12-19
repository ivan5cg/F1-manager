// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fase 3 de PLAN-PERSONAJES-V2.md:
// Cargador compartido de animaciones mocap (CMU BVH retargeteadas al esqueleto MPFB2 game_engine)
// con adaptación automática de la altura de pelvis para hombre y mujer.
import * as THREE from "three";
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
let pelvisRestRefY = 0.979;

/** Carga y cachea los 11 clips mocap base de `/assets/paddock/personajes/v2/animaciones.glb`. */
export function cargarAnimacionesV2(): Promise<Map<string, THREE.AnimationClip>> {
  if (!promesaClips) {
    promesaClips = (async () => {
      const loader = await getSharedDracoGltfLoader();
      const gltf = await loader.loadAsync("/assets/paddock/personajes/v2/animaciones.glb");
      const pelvisRef = gltf.scene?.getObjectByName("pelvis");
      if (pelvisRef) pelvisRestRefY = pelvisRef.position.y;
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
      return mapa;
    })();
  }
  return promesaClips;
}

/**
 * Adapta un clip retargeteado sobre el esqueleto de referencia (hombre) a cualquier otro
 * esqueleto MPFB2 (por ejemplo mujer, con piernas más cortas), desplazando la pista
 * `pelvis.position` a la altura en reposo real del personaje para que los pies pisen el suelo.
 */
export function adaptarClipAEsqueleto(
  clip: THREE.AnimationClip,
  raiz: THREE.Object3D,
): THREE.AnimationClip {
  const pelvis = raiz.getObjectByName("pelvis");
  if (!pelvis) return clip;
  const restY: number = pelvis.userData.restPosY ?? pelvis.position.y;
  pelvis.userData.restPosY = restY;
  const deltaY = restY - pelvisRestRefY;
  if (Math.abs(deltaY) < 0.005) return clip;

  const escala = restY / Math.max(0.3, pelvisRestRefY);
  const clon = clip.clone();
  for (const tr of clon.tracks) {
    if (tr.name === "pelvis.position") {
      const vals = tr.values.slice();
      for (let i = 1; i < vals.length; i += 3) {
        const dz = (vals[i] - pelvisRestRefY) * escala;
        vals[i] = restY + dz;
      }
      tr.values = vals;
    }
  }
  return clon;
}
