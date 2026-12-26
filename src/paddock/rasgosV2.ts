// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Rasgos propios de cada cara de los personajes v2: proporciones de la cabeza a partir de su foto y de su ficha
// (retratos.ts), color de los ojos y caras hechas a medida para quien no tiene foto.
import * as THREE from "three";
import type { FichaCabeza } from "./cabezaPaddock3d";
import { corteDe, type CortePelo } from "./peloV2";
import medidas from "./medidasRetratos.json";

/** Lo que se usa de la ficha de retratos.ts. */
export interface RasgosRetrato { ancho: number; mandibula: number; menton: number; nariz: number; punta: number; iris: number }
/** Alturas de la cabeza común, en metros desde los ojos hacia abajo. */
export interface AlturasCabeza { nariz: number; labios: number; menton: number; dxIris: number }

const limita = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const suave = (x: number, a: number, b: number) => { const t = limita((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const campana = (x: number) => Math.exp(-x * x);

/** scripts/blender/medir_retratos.py. Los centros se usan en píxeles para las UV.
 * Las anchuras y la apertura se llevan a metros con la distancia entre pupilas. */
export function medidasDe(f: FichaCabeza, dxIris: number) {
  const fila = (medidas as Record<string, number[]>)[f.id];
  if (!fila) return null;
  const [xi, yi, xd, yd, xn, nariz, xb, labios, xm, menton, aNariz, aBoca, pomulos, quijada, barbilla, apertura] = fila;
  const k = 2 * dxIris / (xd - xi);
  return {
    ficha: { ...f, eje: (xi + xd) / 2, iris: [xd, (yi + yd) / 2] as [number, number], nariz, labios, menton },
    xn, xb, xm, inclinacion: (yd - yi) / (xd - xi),
    aNariz: aNariz * k, aBoca: aBoca * k, pomulos: pomulos * k,
    quijada: quijada * k, barbilla: barbilla * k, apertura: apertura * k,
  };
}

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
  const m = medidasDe(ficha, comun.dxIris);
  const propias = alturasPropias(m?.ficha ?? ficha, comun);
  const base = [0, comun.nariz, comun.labios, comun.menton, comun.menton + 0.06], meta = [0, propias.nariz, propias.labios, propias.menton, comun.menton + 0.06];
  // la oreja en la foto también dice lo ancha que es la cara, pero depende del giro de la cabeza: cuenta poco
  const oreja = Math.abs(ficha.oreja[0] - ficha.eje) / (Math.abs(ficha.iris[0] - ficha.eje) || 1);
  const ancho = limita((r.ancho - 1) * 0.8 + (oreja / 2.3 - 1) * 0.12 + ((m?.pomulos ?? 0.138) / 0.138 - 1) * 0.46, -0.075, 0.085);
  const quijada = limita((r.mandibula - 0.98) * 0.8 + ((m?.quijada ?? 0.111) / 0.111 - 1) * 0.58, -0.11, 0.13);
  const barbilla = limita(((m?.barbilla ?? 0.063) / 0.063 - 1) * 0.75, -0.13, 0.14);
  const [punta, menton, nuca, orejas] = ficha.relieve;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / k, z = p.getZ(i) / k;
    const b = (yOjos - p.getY(i)) / k, lado = Math.abs(x); // metros bajo los ojos
    let baja = b;
    if (b > 0 && b < base[4]) {
      let j = 0;
      while (j < 3 && b > base[j + 1]) j++;
      baja = b + (meta[j] + ((b - base[j]) / (base[j + 1] - base[j])) * (meta[j + 1] - meta[j]) - b) * suave(z, -0.03, 0.045);
    }
    // La anchura también cambia en las sienes y la bóveda. No arrastrar los ojos ni el cuello.
    const abajo = suave(b, 0.025, 0.083), barb = suave(b, 0.084, 0.117);
    const sx = (ancho * (1 - abajo) + quijada * abajo) * (1 - barb) + barbilla * barb;
    x *= 1 + sx * suave(lado, 0.038 - 0.03 * abajo, 0.067 - 0.029 * abajo) * (1 - suave(b, 0.115, 0.146));
    const posterior = (1 - suave(z, 0.01, 0.092)) * (1 - suave(b, 0.045, 0.124));
    z -= (nuca * 0.0014 + ancho * 0.042) * posterior;
    const orejaReal = suave(lado, 0.067, 0.081) * campana((z - 0.048) / 0.029) * campana((b - 0.018) / 0.045);
    x += Math.sign(x) * orejas * 0.001 * orejaReal;
    baja += (b - 0.016) * orejaReal * limita((ficha.oreja[1] - ficha.iris[1]) / 300 - 0.17, -0.14, 0.18);
    // Arco superciliar, párpados y pómulos. El globo ocular se queda en su sitio.
    const frente = suave(z, 0.098, 0.142);
    const orbita = campana((lado - comun.dxIris) / 0.017) * frente;
    baja += b * orbita * campana(b / 0.011) * limita(((m?.apertura ?? 0.008) - 0.009) * 58, -0.21, 0.1);
    z += orbita * campana((b + 0.016) / 0.012) * (0.0015 + (r.punta - 15) * 0.00035);
    z += frente * campana((lado - 0.045) / 0.022) * campana((b - 0.027) / 0.024) * (0.002 + ancho * 0.036);
    // nariz: lo que sobresale y lo ancha que es
    const n = campana(x / 0.02) * campana((baja - propias.nariz + 0.010) / 0.02) * suave(z, 0.09, 0.125);
    z += ((r.punta - 15.5) * 0.0009 + punta * 0.00065) * n;
    x *= 1 + ((r.nariz - 14.6) * 0.034 + limita(((m?.aNariz ?? 0.034) / 0.034 - 1), -0.15, 0.15)) * n;
    const boca = campana((b - comun.labios) / 0.015) * campana(lado / 0.034) * frente;
    x *= 1 + limita((m?.aBoca ?? 0.049) / 0.049 - 1, -0.16, 0.18) * boca;
    // mentón más o menos marcado
    const puntaMenton = campana(x / 0.03) * campana((baja - propias.menton + 0.012) / 0.022) * suave(z, 0.06, 0.1);
    z += (r.menton - 17.5) * 0.001 * puntaMenton;
    baja += menton * 0.00055 * puntaMenton;
    p.setXYZ(i, x * k, yOjos - baja * k, z * k);
  }
  p.needsUpdate = true;
}

// ------------------------------------------------------------------ ojos
/** Centro de cada ojo (|x|, y, z) en una malla de ojos, y su radio. */
export function medidasOjos(geo: THREE.BufferGeometry): { centro: THREE.Vector3; radio: number } {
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
          q.y += 0.105;
          float r = length(q), a = atan(q.y, q.x), aa = fwidth(r) + 0.01;
          vec3 blanco = vec3(0.50, 0.465, 0.44) * mix(1.0, 0.72, smoothstep(0.45, 1.0, r));
          blanco = mix(blanco, vec3(0.50, 0.30, 0.27), 0.35 * smoothstep(0.62, 1.05, abs(q.x)));
          float fibras = 0.5 + 0.5 * sin(a * 23.0 + sin(a * 7.0) * 2.0) * sin(a * 41.0 + r * 9.0);
          vec3 iris = mix(vec3(dot(uIris, vec3(0.3, 0.59, 0.11))), uIris, 0.58) * mix(0.55, 1.05, fibras * smoothstep(0.15, 0.34, r)) * mix(1.15, 0.7, smoothstep(0.17, 0.46, r));
          iris *= 1.0 - 0.75 * smoothstep(0.40, 0.475, r);                 // anillo oscuro del borde
          vec3 c = mix(iris, blanco, smoothstep(0.470 - aa, 0.470 + aa, r));
          c *= smoothstep(0.185 - aa, 0.185 + aa, r) * 0.97 + 0.03;         // pupila
          c *= mix(1.0, 0.45, smoothstep(0.02, 0.42, q.y));                 // sombra del párpado de arriba
          // El mismo reflejo en las dos córneas, incluso bajo luz ambiente.
          float brillo = length(vec2(q.x * sign(vOjo.x), q.y) - vec2(-0.15, 0.11));
          diffuseColor.rgb = c + vec3(0.35) * (1.0 - smoothstep(0.025, 0.085 + aa, brillo));
        }`);
  };
  mat.customProgramCacheKey = () => "ojos_v2";
  return mat;
}

// ------------------------------------------------------------------ caras a medida
export interface CaraAMedida { piel: string; forma: string; fuerza: number; cejas: string; iris: string; corte: CortePelo; pelo: string }
/** Pilotos sin foto con una cara hecha con las piezas del juego, en vez de la que les tocaría por su semilla. */
const A_MEDIDA: Record<string, CaraAMedida> = {
  "Rafael Câmara": { piel: "h_claro_2", forma: "aguilena", fuerza: 0.35, cejas: "Cejas_h2", iris: "#331e14", corte: corteDe("raya", { sentido: -0.06, largo: 0.076, lados: 0.032, nuca: 0.034, linea: 0.065, entradas: 0.06, flequillo: 0.36, rizo: 0.26, volumen: 0.49 }), pelo: "#191311" },
};
export const caraAMedida = (nombre?: string): CaraAMedida | undefined => A_MEDIDA[nombre?.trim() ?? ""];
