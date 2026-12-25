// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fase 2 de PLAN-PERSONAJES-V2.md:
//  - Proyección facial por 4 hitos (ojos, nariz, labios y mentón) de cualquier piloto, jefe o periodista
//    (`FichaCabeza` de rostrosPaddock.ts) sobre la cabeza y cuello continuos de MPFB2, sin efecto careta.
//  - Tinte vivo del color del equipo sobre las prendas PBR desaturadas de MakeHuman usando `COLOR_0`
//    (solo la prenda superior lleva color de equipo; pantalones/vaqueros y cinturón se quedan oscuros
//    conservando todas las costuras, botones y normal maps).
import * as THREE from "three";
import { moldeaCabeza } from "./rasgosV2";
import { cabezaDe, detallePiel, normalesUnidas, sombraRaiz } from "./carasV2";
import { lineaDeFoto, type Aspecto } from "./aspectosV2";
import type { TintePelo } from "./peloV2";
import { fichasDelRol, type FichaCabeza } from "./cabezaPaddock3d";
import { retratoDe } from "./retratos";
import { primerosPlanos } from "./primerosPlanos3d";
import { rostrosPilotos } from "./rostrosPilotos";
import { rostrosJefes } from "./rostrosJefes";
import { rostrosPrensa } from "./rostrosPrensa";
import { urlTextura } from "./rostrosPaddock";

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

/** Un tono de piel medido en una foto con mala luz sale rosa o naranja: se lleva a uno posible. */
export function pielNatural(tono: string): string {
  const c = new THREE.Color(tono), h = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  return `#${c.setHSL(THREE.MathUtils.clamp(h.h, 0.056, 0.074), Math.min(h.s, 0.34), Math.min(h.l, 0.62), THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace)}`;
}

/** Busca las cejas en la foto: su altura sobre los ojos (en medias distancias entre iris) y cuánto se notan (0-1). */
function mideCejas(imagen: any, f: FichaCabeza): { alto: number; cuerpo: number } {
  const nada = { alto: 0.52, cuerpo: 0 }, g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!g || !imagen?.width) return nada;
  const e = imagen.width / 768, d = Math.abs(f.iris[0] - f.eje), N = 40, filas = new Float32Array(N);
  g.canvas.width = 24; g.canvas.height = N;
  for (const l of [-1, 1]) {
    g.drawImage(imagen, (f.eje + l * d - d * 0.42) * e, (f.iris[1] - d * 1.0) * e, d * 0.84 * e, d * 0.8 * e, 0, 0, 24, N);
    const px = g.getImageData(0, 0, 24, N).data;
    for (let i = 0; i < px.length; i += 4) filas[Math.floor(i / 4 / 24)] += (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 48;
  }
  // la fila más oscura respecto a la piel de justo encima y justo debajo, entre 0,34 y 0,80 sobre el iris
  let mejor = nada;
  for (let y = 10; y < N - 6; y++) {
    const alto = 1 - (y / N) * 0.8;
    if (alto < 0.28 || alto > 0.80) continue;
    const arriba = Math.max(...filas.subarray(Math.max(0, y - 11), y - 3)), abajo = Math.max(...filas.subarray(y + 4, Math.min(N, y + 11)));
    const cuerpo = 1 - filas[y] / Math.max(1, Math.min(arriba, abajo));
    if (cuerpo > mejor.cuerpo) mejor = { alto, cuerpo };
  }
  return mejor;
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

/** Los hitos están medidos en la cabeza de hombre (coronilla a 1,83 m); la de mujer es un 11 % más pequeña. */
const escalaCabeza = (yMax: number) => (yMax < 1.65 ? 0.886 : 1);

/**
 * Proyecta la textura fotográfica de `ficha` sobre los vértices frontales de `Cabeza_base` (MPFB2),
 * alineando ojos, nariz, labios y mentón tramo a tramo y fundiendo mandíbula, laterales y frente
 * hacia `ficha.tono` para que no exista borde de careta.
 */
export function proyectarRostroMPFB2(
  mesh: THREE.Mesh,
  ficha: FichaCabeza,
  texLoader: THREE.TextureLoader,
  aspecto: Aspecto,
  tinte: TintePelo,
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

  const k = escalaCabeza(yMax);
  const yMenton = yMax - HITOS_MPFB2.menton * k;
  const yLabios = yMax - HITOS_MPFB2.labios * k;
  const yNariz = yMax - HITOS_MPFB2.nariz * k;
  const yOjos = yMax - HITOS_MPFB2.ojos * k;
    const hitosY = [yMenton, yLabios, yNariz, yOjos];
  const hitosV = [
    1 - ficha.menton / 768,
    1 - ficha.labios / 768,
    1 - ficha.nariz / 768,
    1 - ficha.iris[1] / 768,
  ];

  const eje = ficha.eje / 768;
  const dxIris = Math.abs(ficha.iris[0] - ficha.eje) / 768;
  const escalaX = dxIris / (HITOS_MPFB2.dxIris * k);

  const mapV = (y: number) => {
    if (y <= hitosY[0]) return hitosV[0];
    // por encima de los ojos, a la escala de la foto: estirada hasta la frente, bajaba las cejas
    if (y > yOjos) return hitosV[3] + (y - yOjos) * escalaX;
    for (let j = 0; j < hitosY.length - 1; j++) {
      if (y <= hitosY[j + 1]) {
        const t = (y - hitosY[j]) / Math.max(1e-4, hitosY[j + 1] - hitosY[j]);
        return hitosV[j] + t * (hitosV[j + 1] - hitosV[j]);
      }
    }
    return hitosV[hitosV.length - 1];
  };

  const uvs = new Float32Array(pos.count * 2);
  const cols = new Float32Array(pos.count * 3);
  const nor = geo.attributes.normal;
  // la foto llega hasta poco antes de donde empieza el pelo en ella: el pelo pintado no se queda en la frente
  const finFoto = THREE.MathUtils.clamp(lineaDeFoto(ficha, HITOS_MPFB2.dxIris) - 0.014, 0.0205, aspecto.corte.flequillo > 0.3 ? 0.0205 : ficha.rol === "piloto" ? 0.0235 : 0.044) * k, yFinCejas = yOjos + finFoto;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    uvs[i * 2] = THREE.MathUtils.clamp(eje + x * escalaX, 0.02, 0.98);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp(mapV(y), 0.02, 0.98);
    const front = THREE.MathUtils.smoothstep(z, 0.018 * k, k < 1 ? 0.05 : 0.068);
    const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.045 * k, 0.070 * k);
    // con flequillo, la foto acaba antes entre las cejas: ahí caía pintado un mechón
    const finAqui = yFinCejas - (aspecto.corte.flequillo > 0.3 ? 0.0085 * k * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.009 * k, 0.017 * k)) : 0);
    const alto =
      THREE.MathUtils.smoothstep(y, yMenton - 0.005, yMenton + 0.025) *
      (1 - THREE.MathUtils.smoothstep(y, finAqui, finAqui + 0.009));
    // donde la cara gira hacia el lado, la foto se estiraba en rayas: ahí manda la piel
    const deFrente = nor ? THREE.MathUtils.smoothstep(nor.getZ(i), 0.18, 0.55) : 1;
    const m = THREE.MathUtils.clamp(front * ancho * alto * deFrente, 0, 1);
    cols[i * 3] = m;
    cols[i * 3 + 1] = m;
    cols[i * 3 + 2] = m;
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  // la cabeza deja de ser la misma para todos: con la foto ya repartida, se le dan sus proporciones
  const rasgos = retratoDe(ficha.rol, ficha.nombre);
  if (rasgos) {
    const H = HITOS_MPFB2;
    geo.setAttribute("position", pos.clone());
    moldeaCabeza(geo.attributes.position, ficha, rasgos, { nariz: H.nariz - H.ojos, labios: H.labios - H.ojos, menton: H.menton - H.ojos, dxIris: H.dxIris }, yOjos, k);
    geo.setAttribute("normal", geo.attributes.normal.clone());
    normalesUnidas(geo);
  }

  const esPrimerPlano = primerosPlanos.has(ficha.nombre as any);
  const urlTex = urlTextura(esPrimerPlano ? { id: ficha.id } : { id: ficha.id, ficha }, true);
  const ceja = { uFoto: { value: 0 }, uCeja: { value: new THREE.Vector4(eje, 1 - ficha.iris[1] / 768, dxIris, 0) }, uAltoCeja: { value: 0.52 }, uColorCeja: { value: new THREE.Color(aspecto.cejas) } };
  // donde la foto casi no enseña las cejas (canosas, tapadas, quemadas) se completan, a su altura
  const tex = texLoader.load(urlTex, (t: any) => {
    ceja.uFoto.value = 1;
    const m = mideCejas(t.image, ficha);
    ceja.uAltoCeja.value = m.cuerpo > 0.3 ? m.alto : 0.50;
    ceja.uCeja.value.w = THREE.MathUtils.clamp((aspecto.cuerpoCejas - m.cuerpo) * 1.9, 0, 0.9);
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  const tono = pielNatural(ficha.tono), baseCol = new THREE.Color(tono), cab = cabezaDe(geo, k < 1 ? "mujer" : "hombre", ficha.id);
  // orejas, cuello y nuca: poros y sombras de una piel fotografiada, llevada al tono de la foto
  const detalle = detallePiel(geo, `${import.meta.env?.BASE_URL ?? "/"}assets/paddock/personajes/v2/`, tono, k < 1);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.0,
    map: tex,
    vertexColors: false,
  });
  mat.onBeforeCompile = (sh: any) => {
    sh.uniforms.uSkin = { value: baseCol };
    Object.assign(sh.uniforms, ceja, { uBarba: { value: new THREE.Vector4(...new THREE.Color(aspecto.colorBarba).toArray(), aspecto.barba) }, uCab: { value: new THREE.Vector3(cab.yOjos, cab.centro.z, cab.k) } });
    if (detalle) { sh.uniforms.uPiel = { value: detalle.mapa }; sh.uniforms.uTonoPiel = { value: detalle.tono }; }
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec3 color;\nvarying float vMask; varying vec3 vReposo;${detalle ? "\nattribute vec2 uvPiel; varying vec2 vUvPiel;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvMask = color.r; vReposo = position;${detalle ? " vUvPiel = uvPiel;" : ""}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vMask; varying vec3 vReposo;\nuniform vec3 uSkin; uniform vec4 uCeja, uBarba; uniform float uAltoCeja, uFoto; uniform vec3 uColorCeja, uCab;${detalle ? "\nuniform sampler2D uPiel; uniform vec3 uTonoPiel; varying vec2 vUvPiel;" : ""}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec3 pielBase = uSkin${detalle ? " * clamp(texture2D(uPiel, vUvPiel).rgb / uTonoPiel, 0.25, 1.35)" : ""};
        // la foto trae su propia luz: se le quita buena parte (lo que cambia despacio) y se lleva al tono de la piel
        vec3 luzFoto = max(textureLod(map, vMapUv, 5.2).rgb, vec3(0.02));
        diffuseColor.rgb = mix(diffuseColor.rgb, clamp(diffuseColor.rgb / luzFoto, 0.0, 1.5) * uSkin, 0.5);
        diffuseColor.rgb = mix(pielBase, diffuseColor.rgb, vMask * uFoto); // hasta que llega la foto, piel lisa
        {
          // cejas: arco con pelillos inclinados hacia fuera
          vec2 q = vec2(abs(vMapUv.x - uCeja.x), vMapUv.y - uCeja.y) / uCeja.z;
          float t = (q.x - 0.42) / 1.22;
          float eje = uAltoCeja - 0.03 + 0.10 * sin(clamp(t, 0.0, 1.0) * 2.5) - 0.05 * t, gordo = mix(0.19, 0.08, clamp(t, 0.0, 1.0));
          float pelillos = 0.86 + 0.14 * sin((q.x * 0.75 - q.y) * 42.0 + sin(q.x * 17.0) * 1.4);
          float forma = (1.0 - smoothstep(gordo * 0.35, gordo, abs(q.y - eje))) * smoothstep(-0.03, 0.12, t) * (1.0 - smoothstep(0.82, 1.04, t));
          diffuseColor.rgb = mix(diffuseColor.rgb, uColorCeja * 0.8, forma * pelillos * uCeja.w * step(0.04, vReposo.z));
          // barba y sombra de la barba por los lados, donde la foto ya no llega: de la patilla al mentón
          vec3 b = vec3(abs(vReposo.x), vReposo.y - uCab.x, vReposo.z - uCab.y) / uCab.z;
          float az = degrees(atan(b.x, b.z)), borde = mix(-0.055, -0.012, smoothstep(42.0, 80.0, az));
          float zona = (1.0 - smoothstep(borde - 0.016, borde + 0.006, b.y)) * smoothstep(-0.140, -0.108, b.y) * (1.0 - smoothstep(84.0, 97.0, az)) * smoothstep(18.0, 40.0, az);
          float puntos = 0.90 + 0.10 * sin(vReposo.y * 1100.0 + sin(vReposo.z * 800.0) * 2.0) * sin(vReposo.z * 950.0 + vReposo.x * 700.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uBarba.rgb, zona * puntos * uBarba.w * (1.0 - 0.75 * vMask));
        }`);
    sombraRaiz(sh, aspecto.corte, tinte, cab);
  };
  mat.customProgramCacheKey = () => (detalle ? "mpfb2_cara_piel3" : "mpfb2_cara3");
  mesh.material = mat;
}

const cacheTexGenerica = new Map<string, THREE.CanvasTexture>();

function crearTexturaRostroGenerico(opts: {
  tonoPiel: string;
  peloColor: string;
  barba: boolean;
  genero: "hombre" | "mujer";
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const clave = `${opts.tonoPiel}|${opts.peloColor}|${opts.barba ? 1 : 0}|${opts.genero}`;
  const hit = cacheTexGenerica.get(clave);
  if (hit) return hit;

  const S = 256;
  const cv = document.createElement("canvas");
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;

  const piel = new THREE.Color(opts.tonoPiel);
  const pelo = new THREE.Color(opts.peloColor || "#2a201a");
  // Si el pelo es muy claro/blanco, usar cejas ligeramente más oscuras para que se lean bien
  const lumPelo = pelo.r * 0.299 + pelo.g * 0.587 + pelo.b * 0.114;
  const ceja = lumPelo > 0.65 ? pelo.clone().multiplyScalar(0.62) : pelo.clone().multiplyScalar(0.82);
  // el lienzo va en sRGB y THREE.Color guarda valores lineales: sin convertir, todo salía mucho más oscuro
  const canal = new THREE.Color();
  const toRgb = (c: THREE.Color, a = 1) => {
    c.getRGB(canal, THREE.SRGBColorSpace);
    return `rgba(${Math.round(canal.r * 255)}, ${Math.round(canal.g * 255)}, ${Math.round(canal.b * 255)}, ${a})`;
  };

  // Base de piel cálida
  ctx.fillStyle = `#${piel.getHexString()}`;
  ctx.fillRect(0, 0, S, S);

  // Sombreado facial sutil (mejillas, puente nasal, sienes y barbilla) para quitar aspecto de maniquí
  const sombra = piel.clone().multiplyScalar(0.76);
  const luz = piel.clone().lerp(new THREE.Color(0xffffff), 0.14);
  const rubor = piel.clone().lerp(new THREE.Color(0xc8645a), opts.genero === "mujer" ? 0.24 : 0.14);

  const rad = (x: number, y: number, r: number, color: THREE.Color, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    // a transparente del mismo color: hacia el negro dejaba un cerco oscuro
    g.addColorStop(0, toRgb(color, a));
    g.addColorStop(1, toRgb(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // Mejillas y puente de nariz
  rad(84, 138, 30, rubor, 0.35);
  rad(172, 138, 30, rubor, 0.35);
  rad(128, 126, 22, luz, 0.25);
  // Sombra suave bajo la nariz, cuenca ocular y bajo el labio inferior
  rad(128, 149, 16, sombra, 0.36);
  rad(98, 104, 22, sombra, 0.26);
  rad(158, 104, 22, sombra, 0.26);
  rad(128, 184, 16, sombra, 0.32);

  // Barba / sombra de afeitado suave en hombres con barba
  if (opts.barba && opts.genero === "hombre") {
    // Difuminado con la sombra del canvas en vez de `ctx.filter` (que Safari no siempre soporta): las formas se
    // dibujan fuera del lienzo y solo cae dentro su sombra desenfocada. shadowBlur = 2σ, así que 8 equivale al
    // desenfoque gaussiano de 4 px de antes. No hay transformaciones en este contexto, así que el desplazamiento
    // de la sombra (en píxeles del lienzo) devuelve las formas justo a su sitio.
    const fuera = S * 2;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.shadowColor = toRgb(ceja, 0.24);
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = fuera;
    ctx.beginPath();
    ctx.ellipse(128 - fuera, 198, 48, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bigote sutil
    ctx.beginPath();
    ctx.ellipse(128 - fuera, 161, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cejas naturales y suaves (trazo afinado, sin efecto rotulador)
  const grosorCeja = opts.genero === "mujer" ? 3.2 : 4.6;
  const arcoY = opts.genero === "mujer" ? 80 : 83.5;
  ctx.save();
  ctx.lineCap = "round";
  for (const lado of [-1, 1]) {
    const xIn = 128 + lado * 14;
    const xMid = 128 + lado * 30;
    const xOut = 128 + lado * 45;
    ctx.strokeStyle = toRgb(ceja, 0.24);
    ctx.lineWidth = grosorCeja + 3.2;
    ctx.beginPath();
    ctx.moveTo(xIn, 86.5);
    ctx.quadraticCurveTo(xMid, arcoY, xOut, 87.5);
    ctx.stroke();
    ctx.strokeStyle = toRgb(ceja, 0.56);
    ctx.lineWidth = grosorCeja;
    ctx.beginPath();
    ctx.moveTo(xIn, 86.5);
    ctx.quadraticCurveTo(xMid, arcoY + 0.5, xOut, 87.5);
    ctx.stroke();
  }
  ctx.restore();

  // Sombra y línea sutil de pestañas superiores para enmarcar los ojos 3D reales (`Ojos_base`)
  ctx.save();
  ctx.strokeStyle = toRgb(ceja.clone().multiplyScalar(0.5), 0.58);
  ctx.lineWidth = opts.genero === "mujer" ? 2.6 : 1.9;
  ctx.lineCap = "round";
  for (const lado of [-1, 1]) {
    const ex = 128 + lado * 30;
    const ey = 104;
    ctx.beginPath();
    ctx.moveTo(ex - 13, ey + 0.5);
    ctx.quadraticCurveTo(ex, ey - 7.5, ex + 13, ey + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // Labios naturales
  const labio = piel.clone().lerp(new THREE.Color(opts.genero === "mujer" ? 0xb84c52 : 0x9c4d46), opts.genero === "mujer" ? 0.52 : 0.36);
  ctx.save();
  ctx.fillStyle = toRgb(labio, 0.82);
  // Labio superior
  ctx.beginPath();
  ctx.moveTo(104, 172);
  ctx.quadraticCurveTo(118, 165, 128, 168);
  ctx.quadraticCurveTo(138, 165, 152, 172);
  ctx.quadraticCurveTo(128, 175, 104, 172);
  ctx.fill();
  // Labio inferior
  ctx.fillStyle = toRgb(labio.clone().multiplyScalar(1.06), 0.78);
  ctx.beginPath();
  ctx.moveTo(106, 172);
  ctx.quadraticCurveTo(128, 184, 150, 172);
  ctx.quadraticCurveTo(128, 175, 106, 172);
  ctx.fill();
  // Comisura central suave
  ctx.strokeStyle = toRgb(labio.clone().multiplyScalar(0.55), 0.7);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(105, 172);
  ctx.quadraticCurveTo(128, 174, 151, 172);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cacheTexGenerica.set(clave, tex);
  return tex;
}

/**
 * Proyecta un rostro procedural natural (cejas, pestañas, labios, sombreado facial y barba opcional)
 * sobre `Cabeza_base` de un NPC genérico MPFB2 para que no tenga aspecto de maniquí liso.
 */
export function proyectarRostroGenericoMPFB2(
  mesh: THREE.Mesh,
  opts: { tonoPiel: string; peloColor: string; barba?: boolean; genero?: "hombre" | "mujer" },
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

  const k = escalaCabeza(yMax);
  const yMenton = yMax - HITOS_MPFB2.menton * k;
  const yLabios = yMax - HITOS_MPFB2.labios * k;
  const yNariz = yMax - HITOS_MPFB2.nariz * k;
  const yOjos = yMax - HITOS_MPFB2.ojos * k;
    const hitosY = [yMenton, yLabios, yNariz, yOjos];
  const hitosV = [1 - 222 / 256, 1 - 172 / 256, 1 - 144 / 256, 1 - 104 / 256, 1 - 46 / 256];
  const escalaX = (30 / 256) / (HITOS_MPFB2.dxIris * k);

  const mapV = (y: number) => {
    if (y <= hitosY[0]) return hitosV[0];
    // por encima de los ojos, a la escala de la foto: estirada hasta la frente, bajaba las cejas
    if (y > yOjos) return hitosV[3] + (y - yOjos) * escalaX;
    for (let j = 0; j < hitosY.length - 1; j++) {
      if (y <= hitosY[j + 1]) {
        const t = (y - hitosY[j]) / Math.max(1e-4, hitosY[j + 1] - hitosY[j]);
        return hitosV[j] + t * (hitosV[j + 1] - hitosV[j]);
      }
    }
    return hitosV[hitosV.length - 1];
  };

  const uvs = new Float32Array(pos.count * 2);
  const cols = new Float32Array(pos.count * 3);
  const yFinCejas = yOjos + 0.032;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    uvs[i * 2] = THREE.MathUtils.clamp(0.5 + x * escalaX, 0.02, 0.98);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp(mapV(y), 0.02, 0.98);
    const front = THREE.MathUtils.smoothstep(z, 0.015 * k, k < 1 ? 0.046 : 0.062);
    const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.056 * k, 0.088 * k);
    const alto =
      THREE.MathUtils.smoothstep(y, yMenton - 0.006, yMenton + 0.022) *
      (1 - THREE.MathUtils.smoothstep(y, yFinCejas, yFinCejas + 0.025));
    const m = THREE.MathUtils.clamp(front * ancho * alto, 0, 1);
    cols[i * 3] = m;
    cols[i * 3 + 1] = m;
    cols[i * 3 + 2] = m;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));

  const tex = crearTexturaRostroGenerico({
    tonoPiel: opts.tonoPiel,
    peloColor: opts.peloColor,
    barba: !!opts.barba,
    genero: opts.genero ?? "hombre",
  });
  const baseCol = new THREE.Color(opts.tonoPiel);
  const mat = new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : baseCol,
    roughness: 0.68,
    metalness: 0.0,
    map: tex,
    vertexColors: false,
  });
  if (tex) {
    mat.onBeforeCompile = (sh: any) => {
      sh.uniforms.uSkin = { value: baseCol };
    Object.assign(sh.uniforms, ceja, { uBarba: { value: new THREE.Vector4(...new THREE.Color(aspecto.colorBarba).toArray(), aspecto.barba) }, uCab: { value: new THREE.Vector3(cab.yOjos, cab.centro.z, cab.k) } });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying float vMask; varying vec3 vReposo;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = color.r; vReposo = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vMask; varying vec3 vReposo;\nuniform vec3 uSkin; uniform vec4 uCeja, uBarba; uniform float uAltoCeja, uFoto; uniform vec3 uColorCeja, uCab;`)
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(uSkin, diffuseColor.rgb, vMask);");
    };
    mat.customProgramCacheKey = () => "mpfb2_cara";
  }
  mesh.material = mat;
}

let trama: THREE.Texture | null = null;
/** Relieve de la trama de los tejidos, compartido por todas las prendas (null fuera del navegador). */
export function tramaTejido(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  if (!trama) {
    trama = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? "/"}assets/paddock/personajes/v2/trama.webp`);
    trama.wrapS = trama.wrapT = THREE.RepeatWrapping;
    trama.anisotropy = 4;
  }
  return trama;
}

/** La cabeza sin los trapecios, que asoman por encima de los hombros del mono: el cuello ya los tapa. */
export function sinTrapecios(geo: THREE.BufferGeometry, altura: number): THREE.BufferGeometry {
  if (!geo.index) return geo;
  const g = new THREE.BufferGeometry(), p = geo.attributes.position, de = geo.index, idx: number[] = [];
  for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a as THREE.BufferAttribute);
  g.morphAttributes = geo.morphAttributes; g.morphTargetsRelative = geo.morphTargetsRelative;
  for (let i = 0; i < de.count; i += 3) {
    const t = [de.getX(i), de.getX(i + 1), de.getX(i + 2)];
    if (t.every((v) => p.getY(v) > altura)) idx.push(...t);
  }
  g.setIndex(idx);
  g.boundingSphere = geo.boundingSphere?.clone() ?? null;
  return g;
}

let geoCuello: THREE.BufferGeometry | null = null;
/**
 * Cuello alto y cerrado del mono de piloto, en coordenadas del cuerpo del hombre en reposo. Va fijo al hueso del pecho
 * y tapa el pico de la camisa, que el shader del mono recorta.
 */
export function cuelloMono(color: string): THREE.Mesh {
  if (!geoCuello) {
    // anillos: altura, semieje lateral, semieje de fondo y adelanto (el cuello se inclina hacia delante)
    const anillos = [[1.462, 0.176, 0.106, -0.012], [1.500, 0.166, 0.110, -0.006], [1.528, 0.137, 0.102, 0.003], [1.548, 0.0900, 0.0845, 0.014], [1.568, 0.0770, 0.0800, 0.021],
      [1.590, 0.0745, 0.0785, 0.026], [1.595, 0.0720, 0.0760, 0.0265], [1.590, 0.0695, 0.0735, 0.026], [1.545, 0.0695, 0.0735, 0.016]];
    const N = 40, pos: number[] = [], idx: number[] = [], uv: number[] = [];
    anillos.forEach(([y, a, b, dz], j) => {
      for (let i = 0; i <= N; i++) {
        const g = (i / N) * Math.PI * 2, delante = Math.max(0, Math.cos(g));
        // por delante el borde baja un poco y deja sitio a la nuez
        pos.push(Math.sin(g) * a, y - (j >= 4 && j <= 7 ? 0.014 * delante * delante : 0), Math.cos(g) * b + dz);
        uv.push(i / N * 4, j / 4);
      }
    });
    for (let j = 0; j < anillos.length - 1; j++) for (let i = 0; i < N; i++) {
      const p = j * (N + 1) + i;
      idx.push(p, p + 1, p + N + 1, p + 1, p + N + 2, p + N + 1);
    }
    geoCuello = new THREE.BufferGeometry();
    geoCuello.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geoCuello.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geoCuello.setIndex(idx);
    geoCuello.computeVertexNormals();
  }
  const m = new THREE.Mesh(geoCuello, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, normalMap: tramaTejido() }));
  if (m.material.normalMap) m.material.normalScale.set(0.7, 0.7);
  m.name = "Cuello_mono";
  return m;
}

/**
 * Aplica un tinte de color de equipo vivo sobre la prenda PBR (camisa/chaqueta por encima de la cintura
 * en color de equipo; pantalón/vaquero por debajo en gris oscuro), desaturando y realzando la luminancia
 * en el shader para que cualquier color de equipo brille natural conservando botones, pliegues y normal maps.
 */
export function aplicarTinteEquipoPBR(
  mat: any,
  colorHex: string,
  opts: {
    todoMono?: boolean; colorPantalonHex?: string; cinturaY?: number;
    /** Tamaño del cuerpo respecto al del hombre, para colocar vivos y escudos. */
    escala?: number;
    /** Color secundario: vivos del mono. */
    color2Hex?: string;
    /** Escudos y patrocinadores (marcasV2.ts). */
    marcas?: THREE.Texture | null;
  } = {},
): void {
  if (!mat) return;
  mat.vertexColors = false;
  mat.transparent = false;
  mat.depthWrite = true;
  mat.depthTest = true;
  mat.opacity = 1;
  mat.color.set(0xffffff);
  const cEq = new THREE.Color(colorHex), cVivo = new THREE.Color(opts.color2Hex ?? "#f4f4f4");
  const claro = cEq.r * 0.2126 + cEq.g * 0.7152 + cEq.b * 0.0722 > 0.42;
  const cTinta = new THREE.Color(claro ? 0x10151c : 0xf9fbff);
  // un secundario casi igual que el principal no se vería
  if (Math.abs(cEq.r - cVivo.r) + Math.abs(cEq.g - cVivo.g) + Math.abs(cEq.b - cVivo.b) < 0.24) cVivo.copy(cTinta);
  const valores: Record<string, unknown> = {
    uTintEq: cEq,
    uTintPant: new THREE.Color(opts.colorPantalonHex ?? "#23272f"),
    uTodoMono: opts.todoMono ? 1 : 0,
    uCintura: opts.cinturaY ?? 1.045,
    uEscala: opts.escala ?? 1,
    uVivo: cVivo,
    uTinta: cTinta,
    uMarcas: opts.marcas ?? null,
    uConMarcas: opts.marcas ? 1 : 0,
  };
  if (mat.userData.tinte) {
    for (const [k, v] of Object.entries(valores)) mat.userData.tinte[k].value = v;
    return;
  }
  const u = mat.userData.tinte = Object.fromEntries(Object.entries(valores).map(([k, value]) => [k, { value }]));
  // trama del tejido (fotografiada): se suma al relieve de los pliegues; de lejos la promedian los mipmaps
  const tejido = tramaTejido();
  mat.userData.tejido = !!tejido;
  mat.onBeforeCompile = (sh: any) => {
    Object.assign(sh.uniforms, u, { uTrama: { value: tejido } });
    if (tejido) sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uTrama;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        { vec3 h = texture2D(uTrama, vNormalMapUv * 26.0).xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(h.xy * 0.75, 0.0)); }
        #endif`);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vReposo; varying vec3 vNReposo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvReposo = position; vNReposo = normal;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vReposo; varying vec3 vNReposo;
        uniform vec3 uTintEq, uTintPant, uVivo, uTinta; uniform float uTodoMono, uCintura, uConMarcas, uEscala; uniform sampler2D uMarcas;`)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          float lumPbr = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float tela = clamp(pow(max(lumPbr, 0.001), 0.55) * 1.15, 0.15, 1.0);
          vec3 q = vReposo; float x = abs(q.x), aa = clamp(fwidth(q.y), 0.001, 0.01);
          bool frente = vNReposo.z > 0.0;
          if (uTodoMono > 0.5) {
            // mono de piloto: la camisa, la camiseta y el pantalón vaquero de debajo pasan a ser una sola prenda técnica.
            // Medidas del cuerpo del hombre en reposo (brazos caídos hacia fuera); uEscala las lleva a la mujer.
            vec3 r = q / uEscala; float rx = abs(r.x);
            // el pico del cuello de la camisa se quita: lo cierra el cuello del mono (cuelloMono)
            if (r.y > 1.548 && rx < 0.098) discard;
            tela = mix(0.80, 1.0, smoothstep(0.25, 0.95, tela));
            vec3 c = uTintEq;
            float brazo = step(0.225 + max(0.0, 1.47 - r.y) * 0.24, rx) * step(0.95, r.y);
            float borde;
            if (brazo > 0.5) {
              // manga: banda por fuera, del hombro al puño
              vec2 m = vec2(rx - 0.19, r.y - 1.453);
              // el canesú remata en la cabeza de la manga y de él baja la banda
              borde = max(dot(m, vec2(0.745, 0.667)) - 0.012, 0.075 - dot(m, vec2(0.667, -0.745)));
            } else if (r.y < uCintura / uEscala - 0.03) {
              // pierna: franja lateral que se ensancha hacia el muslo
              float eje = r.y > 0.52 ? mix(0.154, 0.111, (r.y - 0.52) / 0.455) : mix(0.203, 0.154, (r.y - 0.075) / 0.445);
              borde = rx - eje - mix(0.030, 0.056, smoothstep(0.10, 0.85, r.y));
            } else {
              // costado que sube en curva y se une al canesú
              float lateral = rx - mix(0.118, 0.152, smoothstep(1.04, 1.36, r.y));
              float canesu = r.y - 1.415 + 0.30 * max(0.0, 0.12 - rx) - 0.05 * rx;
              borde = max(lateral, canesu);
            }
            float af = clamp(fwidth(borde), 0.0006, 0.01);
            c = mix(c, uVivo, smoothstep(-af, af, borde));
            // ribete fino a lo largo de la unión y su pespunte
            c = mix(c, uTinta, (1.0 - smoothstep(0.0022, 0.0022 + af * 1.5, abs(borde + 0.004))) * 0.9);
            tela *= 1.0 - 0.22 * (1.0 - smoothstep(0.001, 0.001 + af * 1.5, abs(borde + 0.013)));
            // paneles elásticos acanalados: codos, rodillas y riñones
            float panel = brazo > 0.5 ? smoothstep(0.055, 0.045, abs(r.y - 1.255)) : max(smoothstep(0.075, 0.065, abs(r.y - 0.52)), smoothstep(0.045, 0.035, abs(r.y - 1.105)) * (frente ? 0.0 : 1.0));
            float canal = sin(r.y * 6.28318 / 0.011), nitido = 1.0 - smoothstep(0.0015, 0.005, fwidth(r.y));
            tela *= 1.0 - panel * (0.06 + 0.16 * nitido * (0.5 + 0.5 * canal));
            // puños y bajos
            if ((brazo > 0.5 && r.y < 1.135) || r.y < 0.115) c = mix(c, uVivo, 0.0) * 0.72;
            // cinturón con su hebilla
            float cinto = abs(r.y - uCintura / uEscala + 0.03);
            c = mix(c, vec3(0.035, 0.038, 0.046), (1.0 - smoothstep(0.021, 0.021 + aa, cinto)) * (1.0 - brazo));
            if (frente && cinto < 0.016 && rx < 0.026) c = vec3(0.42, 0.43, 0.45) * (rx < 0.017 && cinto < 0.009 ? 0.35 : 1.0);
            // solapa y cremallera
            if (frente && brazo < 0.5 && r.y > uCintura / uEscala - 0.005) {
              tela *= 1.0 - 0.28 * (1.0 - smoothstep(0.0008, 0.0025 + aa, abs(rx - 0.017)));
              if (rx < 0.0035) c = mix(vec3(0.05), vec3(0.45), step(0.5, fract(r.y / 0.006)) * nitido);
            }
            diffuseColor.rgb = c * tela;
          } else {
            float esArriba = smoothstep(uCintura - 0.015, uCintura + 0.025, q.y);
            diffuseColor.rgb = mix(uTintPant * (0.45 + 0.75 * tela), uTintEq * tela, esArriba);
          }
          if (uConMarcas > 0.5) {
            // 34 cm de ancho a la altura del pecho; el texto se lee desde fuera por los dos lados
            vec2 uv = vec2((frente ? q.x : -q.x) / (0.34 * uEscala) + 0.5, (q.y / uEscala - 1.17) / 0.255);
            if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 && abs(vNReposo.z) > 0.25) {
              float m = texture2D(uMarcas, vec2(uv.x, uv.y * 0.5 + (frente ? 0.5 : 0.0))).a;
              diffuseColor.rgb = mix(diffuseColor.rgb, uTinta * mix(0.8, 1.0, tela), m);
            }
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `mpfb2_team_tint_v5_${mat.userData.tejido ? 1 : 0}`;
  mat.needsUpdate = true;
}
