// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Los clips de los personajes ya ajustados a cada cuerpo (personajes/v2/clips.bin). Ajustarlos al entrar al paddock
// paraba el móvil más de un segundo y siempre da lo mismo, así que se hace una vez con `npx tsx scripts/clips-paddock.ts`.
// Hay que repetirlo al cambiar prepararClipsV2, sitiosAccesoriosV2, animaciones.glb o el esqueleto (lo vigila un test).
//
// Formato: «CLP1», longitud del índice (uint32), índice JSON relleno hasta múltiplo de 4, y los datos. Cada pista apunta
// al sitio de sus tiempos y de sus valores, contado en float32 desde el principio de los datos; las iguales se comparten.
// Los giros van en int16 (un paso son 0,003°) y la pelvis en float32.
import * as THREE from "three";
import { cargarAnimacionesV2, prepararClipsV2, sitiosAccesoriosV2, type SitiosAccesoriosV2 } from "./animacionesV2";
import { conReintentos } from "../ui/reintentos";
import type { GeneroPersonaje } from "./personajes";

export interface ClipsListos {
  clips: Record<GeneroPersonaje, Map<string, THREE.AnimationClip>>;
  accesorios: Record<GeneroPersonaje, SitiosAccesoriosV2>;
}
/** [hueso, n.º de fotogramas, sitio de los tiempos, sitio de los valores]; la pelvis lleva también su posición. */
type Pista = [nombre: string, n: number, tiempos: number, valores: number];
interface Indice {
  clips: Record<GeneroPersonaje, [nombre: string, dura: number, pistas: Pista[]][]>;
  accesorios: Record<GeneroPersonaje, [nombre: string, hueso: string, matriz: number[]][]>;
}

const SEXOS: GeneroPersonaje[] = ["hombre", "mujer"];
const MARCA = 0x31504c43; // «CLP1»
const esGiro = (nombre: string) => nombre.endsWith(".quaternion");
/** Sentada, la pelvis de ella queda casi a la misma altura del asiento que la de él (0,67 m entre su ESCALA_V2). */
const SENTADA = 0.67 / 1.135;

/** Ajusta los clips de la captura a los dos cuerpos. Es lo que guarda clips.bin. */
export function ajustaClips(captura: Map<string, THREE.AnimationClip>, hombre: THREE.Object3D, mujer: THREE.Object3D): ClipsListos {
  const h = prepararClipsV2(captura, hombre), m = prepararClipsV2(captura, mujer, SENTADA);
  return { clips: { hombre: h, mujer: m }, accesorios: { hombre: sitiosAccesoriosV2(h, hombre), mujer: sitiosAccesoriosV2(m, mujer) } };
}
export const preparaClips = async (hombre: THREE.Object3D, mujer: THREE.Object3D) => ajustaClips(await cargarAnimacionesV2(), hombre, mujer);

export function empaquetaClips({ clips, accesorios }: ClipsListos): Uint8Array {
  const trozos: Uint8Array[] = [], sitios = new Map<string, number>();
  let fin = 0;
  const guarda = (v: Float32Array | Int16Array) => {
    const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), clave = Array.from(v).join();
    let sitio = sitios.get(clave);
    if (sitio === undefined) {
      sitios.set(clave, sitio = fin);
      trozos.push(b);
      fin += b.length / 4;
    }
    return sitio;
  };
  const indice: Indice = { clips: {}, accesorios: {} };
  for (const s of SEXOS) {
    indice.clips[s] = [...clips[s]].map(([nombre, c]) => [nombre, c.duration, c.tracks.map((t) => [
      t.name, t.times.length, guarda(Float32Array.from(t.times)),
      guarda(esGiro(t.name) ? Int16Array.from(t.values, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)) : Float32Array.from(t.values)),
    ])]);
    indice.accesorios[s] = [...accesorios[s]].map(([n, a]) => [n, a.hueso, a.matriz.elements.map((x) => +x.toFixed(6))]);
  }
  let texto = new TextEncoder().encode(JSON.stringify(indice));
  const relleno = new Uint8Array(Math.ceil(texto.length / 4) * 4).fill(32);
  relleno.set(texto);
  const out = new Uint8Array(8 + relleno.length + fin * 4);
  new Uint32Array(out.buffer, 0, 2).set([MARCA, relleno.length]);
  out.set(relleno, 8);
  let p = 8 + relleno.length;
  for (const b of trozos) { out.set(b, p); p += b.length; }
  return out;
}

export function leeClips(datos: ArrayBuffer): ClipsListos {
  const [marca, largo] = new Uint32Array(datos, 0, 2);
  if (marca !== MARCA) throw new Error("clips.bin: formato desconocido");
  const indice: Indice = JSON.parse(new TextDecoder().decode(new Uint8Array(datos, 8, largo))), base = 8 + largo;
  const leidos = new Map<string, Float32Array>();
  const decimales = (sitio: number, n: number) => {
    const clave = `f${sitio}`;
    return leidos.get(clave) ?? leidos.set(clave, new Float32Array(datos, base + sitio * 4, n)).get(clave);
  };
  const giros = (sitio: number, n: number) => {
    const clave = `q${sitio}`;
    let v = leidos.get(clave);
    if (!v) {
      const q = new Int16Array(datos, base + sitio * 4, n);
      leidos.set(clave, v = new Float32Array(n));
      for (let i = 0; i < n; i++) v[i] = q[i] / 32767;
    }
    return v;
  };
  const out: ClipsListos = { clips: {}, accesorios: {} };
  for (const s of SEXOS) {
    out.clips[s] = new Map(indice.clips[s].map(([nombre, dura, pistas]) => [nombre, new THREE.AnimationClip(nombre, dura, pistas.map(([p, n, t, v]) =>
      esGiro(p) ? new THREE.QuaternionKeyframeTrack(p, decimales(t, n), giros(v, n * 4)) : new THREE.VectorKeyframeTrack(p, decimales(t, n), decimales(v, n * 3))))]));
    out.accesorios[s] = new Map(indice.accesorios[s].map(([n, hueso, m]) => [n, { hueso, matriz: new THREE.Matrix4().fromArray(m) }]));
  }
  return out;
}

/** Los clips ya ajustados, o null si no se pueden leer. */
export async function cargarClipsListos(): Promise<ClipsListos | null> {
  try {
    return leeClips(await conReintentos(() => fetch(`${import.meta.env?.BASE_URL ?? "/"}assets/paddock/personajes/v2/clips.bin`).then((r) => {
      if (!r.ok) throw new Error(`clips.bin ${r.status}`);
      return r.arrayBuffer();
    })));
  } catch (e) {
    console.warn("clips del paddock (se ajustan al entrar):", e);
    return null;
  }
}
