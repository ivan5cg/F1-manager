// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Rasgos propios de cada cara de los personajes v2: proporciones de la cabeza a partir de su foto y de su ficha
// (retratos.ts), color de los ojos y caras hechas a medida para quien no tiene foto.
import * as THREE from "three";
import type { FichaCabeza } from "./cabezaPaddock3d";
import type { Peinado } from "./carasV2";

/** Lo que se usa de la ficha de retratos.ts. */
export interface RasgosRetrato { ancho: number; mandibula: number; menton: number; nariz: number; punta: number; iris: number }
/** Alturas de la cabeza común, en metros desde los ojos hacia abajo. */
export interface AlturasCabeza { nariz: number; labios: number; menton: number; dxIris: number }

const limita = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const suave = (x: number, a: number, b: number) => { const t = limita((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const campana = (x: number) => Math.exp(-x * x);

/**
 * Dónde quedan la nariz, los labios y el mentón de esta persona (metros bajo los ojos). La foto se mide en distancias
 * entre iris; se aplica casi toda la diferencia con la cabeza común, sin pasarse para no deformarla.
 */
export function alturasPropias(ficha: Pick<FichaCabeza, "iris" | "eje" | "nariz" | "labios" | "menton">, comun: AlturasCabeza): Omit<AlturasCabeza, "dxIris"> {
  const d = Math.abs(ficha.iris[0] - ficha.eje) || 1;
  const de = (px: number, base: number) => base * limita(1 + (((px - ficha.iris[1]) / d) * (comun.dxIris / base) - 1) * 0.85, 0.8, 1.12);
  return { nariz: de(ficha.nariz, comun.nariz), labios: de(ficha.labios, comun.labios), menton: de(ficha.menton, comun.menton) };
}

/** Da a una cabeza común las proporciones de la ficha. Modifica las posiciones; `yOjos` y `k` (tamaño), de esa malla. */
export function moldeaCabeza(p: THREE.BufferAttribute, ficha: FichaCabeza, r: RasgosRetrato, comun: AlturasCabeza, yOjos: number, k: number) {
  const propias = alturasPropias(ficha, comun);
  const base = [0, comun.nariz, comun.labios, comun.menton, comun.menton + 0.06], meta = [0, propias.nariz, propias.labios, propias.menton, comun.menton + 0.06];
  // la oreja en la foto también dice lo ancha que es la cara, pero depende del giro de la cabeza: cuenta poco
  const oreja = Math.abs(ficha.oreja[0] - ficha.eje) / (Math.abs(ficha.iris[0] - ficha.eje) || 1);
  const ancho = limita((r.ancho - 1) * 0.9 + (oreja / 2.3 - 1) * 0.12, -0.06, 0.06), quijada = limita((r.mandibula - 0.98) * 0.95 + ancho * 0.3, -0.1, 0.1);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / k, z = p.getZ(i) / k;
    const b = (yOjos - p.getY(i)) / k, lado = Math.abs(x); // metros bajo los ojos
    let baja = b;
    if (b > 0 && b < base[4]) {
      let j = 0;
      while (j < 3 && b > base[j + 1]) j++;
      baja = b + (meta[j] + ((b - base[j]) / (base[j + 1] - base[j])) * (meta[j + 1] - meta[j]) - b) * suave(z, -0.03, 0.045);
    }
    // ancho de la cara a la altura de los pómulos y de la mandíbula; arriba y en el cuello, el de siempre
    const abajo = suave(b, 0.03, 0.105), sx = (ancho * (1 - abajo) + quijada * abajo) * suave(b, -0.045, -0.015) * (1 - suave(b, comun.menton, comun.menton + 0.045));
    x *= 1 + sx * suave(lado, 0.018, 0.05) * suave(z, -0.075, -0.02);
    // nariz: lo que sobresale y lo ancha que es
    const n = campana(x / 0.02) * campana((baja - propias.nariz + 0.010) / 0.02) * suave(z, 0.09, 0.125);
    z += (r.punta - 15.5) * 0.0008 * n;
    x *= 1 + (r.nariz - 14.6) * 0.045 * n;
    // mentón más o menos marcado
    z += (r.menton - 17.5) * 0.0006 * campana(x / 0.026) * campana((baja - propias.menton + 0.012) / 0.022) * suave(z, 0.06, 0.1);
    p.setXYZ(i, x * k, yOjos - baja * k, z * k);
  }
  p.needsUpdate = true;
}

// ------------------------------------------------------------------ ojos
/** Centro de cada ojo (|x|, y, z) en una malla de ojos, y su radio. */
function medidasOjos(geo: THREE.BufferGeometry): { centro: THREE.Vector3; radio: number } {
  if (!geo.userData.ojos) {
    const p = geo.attributes.position, a = new THREE.Vector3(9, 9, 9), b = new THREE.Vector3(-9, -9, -9), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) { v.fromBufferAttribute(p, i); a.min(v); b.max(v); }
    geo.userData.ojos = { centro: a.clone().add(b).multiplyScalar(0.5), radio: (b.y - a.y) / 2 };
  }
  return geo.userData.ojos;
}

const IRIS_CLARO = ["#4a2f1f", "#3a2417", "#5f4a2c", "#4f6b78", "#56705a", "#3f2a1c", "#6b5a3a"], IRIS_OSCURO = ["#2c1a11", "#3a2417", "#24150e"];
/** Color de ojos de alguien sin foto, fijo por semilla y acorde con su piel. */
export const irisDe = (piel: string, semilla: number) => { const l = /_claro|_barba/.test(piel) ? IRIS_CLARO : IRIS_OSCURO; return l[(Math.imul(semilla + 13, 2654435761) >>> 9) % l.length]; };

/** Ojo pintado por el sombreador: iris con fibras y anillo oscuro, pupila, blanco no del todo blanco y sombra del párpado. */
export function materialOjos(geo: THREE.BufferGeometry, iris: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  const { centro, radio } = medidasOjos(geo);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.09, metalness: 0, envMapIntensity: 1.15 });
  mat.name = "Mat_Ojos";
  const u = { uIris: { value: new THREE.Color(iris) }, uCentroOjo: { value: new THREE.Vector4(centro.x, centro.y, centro.z, radio) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOjo;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOjo = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vOjo; uniform vec3 uIris; uniform vec4 uCentroOjo;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec2 q = vec2(abs(vOjo.x) - uCentroOjo.x, vOjo.y - uCentroOjo.y) / uCentroOjo.w;
          float r = length(q), a = atan(q.y, q.x), aa = fwidth(r) + 0.01;
          vec3 blanco = vec3(0.60, 0.56, 0.53) * mix(1.0, 0.72, smoothstep(0.45, 1.0, r));
          blanco = mix(blanco, vec3(0.50, 0.30, 0.27), 0.35 * smoothstep(0.62, 1.05, abs(q.x)));
          float fibras = 0.5 + 0.5 * sin(a * 23.0 + sin(a * 7.0) * 2.0) * sin(a * 41.0 + r * 9.0);
          vec3 iris = mix(vec3(dot(uIris, vec3(0.3, 0.59, 0.11))), uIris, 0.72) * mix(0.55, 1.05, fibras * smoothstep(0.12, 0.30, r)) * mix(1.15, 0.7, smoothstep(0.14, 0.40, r));
          iris *= 1.0 - 0.75 * smoothstep(0.34, 0.41, r);                 // anillo oscuro del borde
          vec3 c = mix(iris, blanco, smoothstep(0.405 - aa, 0.405 + aa, r));
          c *= smoothstep(0.150 - aa, 0.150 + aa, r) * 0.97 + 0.03;         // pupila
          c *= mix(0.50, 1.0, smoothstep(0.42, 0.02, q.y));                 // sombra del párpado de arriba
          diffuseColor.rgb = c;
        }`);
  };
  mat.customProgramCacheKey = () => "ojos_v2";
  return mat;
}

/** Pilotos cuyo flequillo tapa o difumina las cejas en la foto: se les ponen encima unas de verdad. */
const CEJAS_DE_APOYO: Record<string, string> = { "Kimi Antonelli": "Cejas_h2", "Oliver Bearman": "Cejas_h2", "Oscar Piastri": "Cejas_h2" };
export const cejasDeApoyo = (nombre: string): string | undefined => CEJAS_DE_APOYO[nombre];

// ------------------------------------------------------------------ caras a medida
export interface CaraAMedida { piel: string; forma: string; fuerza: number; cejas: string; iris: string; peinado: Peinado; pelo: string }
/** Pilotos sin foto con una cara hecha con las piezas del juego, en vez de la que les tocaría por su semilla. */
const A_MEDIDA: Record<string, CaraAMedida> = {
  "Rafael Câmara": { piel: "h_claro_2", forma: "aguilena", fuerza: 0.6, cejas: "Cejas_h3", iris: "#3a2417", peinado: "Pelo_ondas", pelo: "#231914" },
};
export const caraAMedida = (nombre?: string): CaraAMedida | undefined => A_MEDIDA[nombre?.trim() ?? ""];
