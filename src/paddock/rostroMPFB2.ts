// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fase 2 de PLAN-PERSONAJES-V2.md:
//  - Proyección facial por 4 hitos (ojos, nariz, labios y mentón) de cualquier piloto, jefe o periodista
//    (`FichaCabeza` de rostrosPaddock.ts) sobre la cabeza y cuello continuos de MPFB2, sin efecto careta.
//  - Tinte vivo del color del equipo sobre las prendas PBR desaturadas de MakeHuman usando `COLOR_0`
//    (solo la prenda superior lleva color de equipo; pantalones/vaqueros y cinturón se quedan oscuros
//    conservando todas las costuras, botones y normal maps).
import * as THREE from "three";
import { fichasDelRol, type FichaCabeza } from "./cabezaPaddock3d";
import { retratoDe } from "./retratos";
import { primerosPlanos } from "./primerosPlanos3d";
import { rostrosPilotos } from "./rostrosPilotos";
import { rostrosJefes } from "./rostrosJefes";
import { rostrosPrensa } from "./rostrosPrensa";
import { rutaRostro } from "./rostrosPaddock";

const pilotoPrimerPlano = fichasDelRol("piloto");
// Los 3 pilotos de `primerosPlanos3d.ts` (textura 1254 px en `/assets/paddock/<id>.webp`)
// convertidos a hitos equivalentes en escala 768 px para la proyección MPFB2.
const FICHAS_PRIMEROS_PLANOS: FichaCabeza[] = [
  pilotoPrimerPlano("alonso", "Fernando Alonso", [395, 484, 331, 451, 549, 721, 159], [580, 395], [520, 420], [450, 110], "#b67e60", [160, 16, 2, 75, -.2], [3, -2, 0, 0]),
  pilotoPrimerPlano("hamilton", "Lewis Hamilton", [389, 480, 331, 451, 549, 721, 159], [580, 395], [520, 420], [450, 110], "#7c4e38", [160, 15, 2, 75, 0], [3, -2, 0, 0]),
  pilotoPrimerPlano("max", "Max Verstappen", [389, 495, 340, 456, 551, 718, 173], [580, 395], [520, 420], [450, 110], "#c69278", [170, 13, 4, 65, .2], [2, -2, 0, 0]),
];

/** Hitos faciales medidos sobre la cabeza MPFB2 (metros desde la coronilla yMax). */
export const HITOS_MPFB2 = {
  menton: 0.238,
  labios: 0.186,
  nariz: 0.158,
  ojos: 0.116,
  frente: 0.052,
  dxIris: 0.0312,
} as const;

export interface OpcionRostroV2 {
  clave: string;
  etiqueta: string;
  ficha: FichaCabeza;
}

export interface EstiloPeloMPFB2 {
  malla: "Pelo_calvo" | "Pelo_corto" | "Pelo_medio" | "Pelo_despeinado";
  mostrarCasquete: boolean;
  tintePelo: string;
}

/** Deduce el peinado MPFB2 (incluyendo calvos y canosos) a partir de la ficha real y `retratos.ts`. */
export function estiloPeloMPFB2(ficha: FichaCabeza): EstiloPeloMPFB2 {
  const ret = retratoDe(ficha.rol, ficha.nombre);
  const peinado = ret?.peinado ?? "corto";
  const volumen = ficha.corte[1];
  if (peinado === "calvo" || volumen <= 2.0) {
    return { malla: "Pelo_calvo", mostrarCasquete: false, tintePelo: "#ffffff" };
  }
  if (peinado === "plata") {
    return { malla: "Pelo_medio", mostrarCasquete: true, tintePelo: "#d4d8df" };
  }
  if (peinado === "canas") {
    return { malla: "Pelo_corto", mostrarCasquete: true, tintePelo: "#a4a8b0" };
  }
  if (peinado === "rizos" || peinado === "melena" || peinado === "nuca") {
    return { malla: "Pelo_medio", mostrarCasquete: true, tintePelo: "#ffffff" };
  }
  if (peinado === "raya") {
    return { malla: "Pelo_medio", mostrarCasquete: true, tintePelo: "#ffffff" };
  }
  return { malla: "Pelo_corto", mostrarCasquete: true, tintePelo: "#ffffff" };
}

/** Lista ordenada de todos los pilotos, jefes y periodistas con ficha facial real. */
export function listarRostrosV2(): OpcionRostroV2[] {
  const mk = (lista: FichaCabeza[], pref: string) =>
    lista.map((f) => ({ clave: `${f.rol}:${f.id}`, etiqueta: `${pref} ${f.nombre}`, ficha: f }));
  const pilotos = [...rostrosPilotos, ...FICHAS_PRIMEROS_PLANOS].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );
  return [
    ...mk(pilotos, "🏎️"),
    ...mk(rostrosJefes, "👔"),
    ...mk(rostrosPrensa, "🎙️"),
  ];
}

/**
 * Proyecta la textura fotográfica de `ficha` sobre los vértices frontales de `Cabeza_base` (MPFB2),
 * alineando ojos, nariz, labios y mentón tramo a tramo y fundiendo mandíbula, laterales y frente
 * hacia `ficha.tono` para que no exista borde de careta.
 */
export function proyectarRostroMPFB2(
  mesh: THREE.Mesh,
  ficha: FichaCabeza,
  texLoader: THREE.TextureLoader,
): void {
  const geo = mesh.geometry;
  if (!geo.userData.origUv && geo.attributes.uv) {
    geo.userData.origUv = geo.attributes.uv.clone();
  }
  const pos = geo.attributes.position;
  let yMax = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > yMax) yMax = y;
  }

  const yMenton = yMax - HITOS_MPFB2.menton;
  const yLabios = yMax - HITOS_MPFB2.labios;
  const yNariz = yMax - HITOS_MPFB2.nariz;
  const yOjos = yMax - HITOS_MPFB2.ojos;
  const yFrente = yMax - HITOS_MPFB2.frente;
  const hitosY = [yMenton, yLabios, yNariz, yOjos, yFrente];
  const hitosV = [
    1 - ficha.menton / 768,
    1 - ficha.labios / 768,
    1 - ficha.nariz / 768,
    1 - ficha.iris[1] / 768,
    1 - ficha.frente / 768,
  ];

  const eje = ficha.eje / 768;
  const dxIris = Math.abs(ficha.iris[0] - ficha.eje) / 768;
  const escalaX = dxIris / HITOS_MPFB2.dxIris;

  const mapV = (y: number) => {
    if (y <= hitosY[0]) return hitosV[0];
    for (let k = 0; k < hitosY.length - 1; k++) {
      if (y <= hitosY[k + 1]) {
        const t = (y - hitosY[k]) / Math.max(1e-4, hitosY[k + 1] - hitosY[k]);
        return hitosV[k] + t * (hitosV[k + 1] - hitosV[k]);
      }
    }
    return hitosV[hitosV.length - 1];
  };

  const uvs = new Float32Array(pos.count * 2);
  const cols = new Float32Array(pos.count * 3);
  const yFinCejas = yOjos + 0.026;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    uvs[i * 2] = THREE.MathUtils.clamp(eje + x * escalaX, 0.02, 0.98);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp(mapV(y), 0.02, 0.98);
    const front = THREE.MathUtils.smoothstep(z, 0.018, 0.068);
    const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.052, 0.084);
    const alto =
      THREE.MathUtils.smoothstep(y, yMenton - 0.005, yMenton + 0.025) *
      (1 - THREE.MathUtils.smoothstep(y, yFinCejas, yFinCejas + 0.022));
    const m = THREE.MathUtils.clamp(front * ancho * alto, 0, 1);
    cols[i * 3] = m;
    cols[i * 3 + 1] = m;
    cols[i * 3 + 2] = m;
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));

  const esPrimerPlano = primerosPlanos.has(ficha.nombre as any);
  const urlTex = rutaRostro(esPrimerPlano ? { id: ficha.id } : { id: ficha.id, ficha }, true);
  const tex = texLoader.load(urlTex);
  tex.colorSpace = THREE.SRGBColorSpace;
  const baseCol = new THREE.Color(ficha.tono);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.0,
    map: tex,
    vertexColors: false,
  });
  mat.onBeforeCompile = (sh: any) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying float vMask;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = color.r;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vMask;\nconst vec3 uSkin = vec3(${baseCol.r.toFixed(4)}, ${baseCol.g.toFixed(4)}, ${baseCol.b.toFixed(4)});`)
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(uSkin, diffuseColor.rgb, vMask);");
  };
  mat.customProgramCacheKey = () => `mpfb2_face_${ficha.tono}`;
  mesh.material = mat;
}

/**
 * Aplica un tinte de color de equipo vivo sobre la prenda PBR (camisa/chaqueta por encima de la cintura
 * en color de equipo; pantalón/vaquero por debajo en gris oscuro), desaturando y realzando la luminancia
 * en el shader para que cualquier color de equipo brille natural conservando botones, pliegues y normal maps.
 */
export function aplicarTinteEquipoPBR(
  mat: any,
  colorHex: string,
  opts: { todoMono?: boolean; colorPantalonHex?: string; cinturaY?: number } = {},
): void {
  if (!mat) return;
  const cEq = new THREE.Color(colorHex);
  const cPant = new THREE.Color(opts.colorPantalonHex ?? "#23272f");
  const todo = opts.todoMono ? 1.0 : 0.0;
  const cintura = opts.cinturaY ?? 1.045;
  mat.vertexColors = false;
  mat.transparent = false;
  mat.depthWrite = true;
  mat.depthTest = true;
  mat.opacity = 1;
  mat.color.set(0xffffff);
  if (!mat.userData.uTintEq) {
    mat.userData.uTintEq = { value: cEq.clone() };
    mat.userData.uTintPant = { value: cPant.clone() };
    mat.userData.uTodoMono = { value: todo };
    mat.userData.uCintura = { value: cintura };
    mat.onBeforeCompile = (sh: any) => {
      sh.uniforms.uTintEq = mat.userData.uTintEq;
      sh.uniforms.uTintPant = mat.userData.uTintPant;
      sh.uniforms.uTodoMono = mat.userData.uTodoMono;
      sh.uniforms.uCintura = mat.userData.uCintura;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vAlt;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlt = position.y;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vAlt;\nuniform vec3 uTintEq;\nuniform vec3 uTintPant;\nuniform float uTodoMono;\nuniform float uCintura;")
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float lumPbr = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float tela = clamp(pow(max(lumPbr, 0.001), 0.55) * 1.15, 0.15, 1.0);
          float esArriba = max(uTodoMono, smoothstep(uCintura - 0.015, uCintura + 0.025, vAlt));
          diffuseColor.rgb = mix(uTintPant * (0.45 + 0.75 * tela), uTintEq * tela, esArriba);`,
        );
    };
    mat.customProgramCacheKey = () => "mpfb2_team_tint_v3";
    mat.needsUpdate = true;
  } else {
    mat.userData.uTintEq.value.copy(cEq);
    mat.userData.uTintPant.value.copy(cPant);
    mat.userData.uTodoMono.value = todo;
    mat.userData.uCintura.value = cintura;
  }
}
