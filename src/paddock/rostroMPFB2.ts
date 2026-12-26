// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
//  - Proyección facial según los centros y anchuras medidos en los retratos de pilotos, jefes o periodistas
//    (`FichaCabeza` de rostrosPaddock.ts) sobre la cabeza y cuello continuos de MPFB2, sin efecto careta.
//  - Tinte vivo del color del equipo sobre las prendas PBR desaturadas de MakeHuman usando `COLOR_0`
//    (solo la prenda superior lleva color de equipo; pantalones/vaqueros y cinturón se quedan oscuros
//    conservando todas las costuras, botones y normal maps).
import * as THREE from "three";
import { PATRON_ID, PRENDA_ID, type PatronEquipacion, type TipoPrendaV2 } from "./equipaciones";
import { medidasDe, moldeaCabeza } from "./rasgosV2";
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
  labios: 0.191, // centro del hueco visible entre los bordes de los labios (189 y 193 mm)
  nariz: 0.166, // base, no punta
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
  const medidas = medidasDe(ficha, HITOS_MPFB2.dxIris);
  const foto = medidas?.ficha ?? ficha;
  const hitosY = [yMenton, yLabios, yNariz, yOjos];
  const hitosV = [
    1 - foto.menton / 768,
    1 - foto.labios / 768,
    1 - foto.nariz / 768,
    1 - foto.iris[1] / 768,
  ];

  const eje = foto.eje / 768;
  const dxIris = Math.abs(foto.iris[0] - foto.eje) / 768;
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
  const limiteFrente = aspecto.corte.flequillo > 0.3 ? 0.023 : ficha.rol === "piloto" ? 0.026 : 0.046;
  const yFinCejas = yOjos + THREE.MathUtils.clamp(lineaDeFoto(foto, HITOS_MPFB2.dxIris) - 0.016, 0.022, limiteFrente) * k;
  const suave = THREE.MathUtils.smoothstep;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Enderezar los dos iris y seguir el centro real de nariz, boca y mentón.
    // La anchura se mide sobre la malla neutra, antes de esculpirla.
    let u = eje + x * escalaX, v = mapV(y);
    if (medidas) {
      const nariz = 1 - suave(y, yNariz, yOjos - 0.008 * k);
      const boca = 1 - suave(y, yLabios, yNariz);
      const menton = 1 - suave(y, yMenton, yLabios);
      const centro = (medidas.xn - foto.eje) * nariz + (medidas.xb - medidas.xn) * boca + (medidas.xm - medidas.xb) * menton;
      const labios = (1 - suave(Math.abs(y - yLabios) / k, 0.006, 0.026)) * (1 - suave(Math.abs(x) / k, 0.022, 0.047));
      u += centro / 768 + x * escalaX * labios * THREE.MathUtils.clamp(medidas.aBoca / 0.049 - 1, -0.15, 0.18);
      v -= x * escalaX * medidas.inclinacion * (1 - nariz);
    }
    uvs[i * 2] = THREE.MathUtils.clamp(u, 0.02, 0.98);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp(v, 0.02, 0.98);
    const front = THREE.MathUtils.smoothstep(z, 0.018 * k, k < 1 ? 0.05 : 0.068);
    const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.045 * k, 0.070 * k);
    // con flequillo, la foto acaba antes entre las cejas: ahí caía pintado un mechón
    const finAqui = yFinCejas - (aspecto.corte.flequillo > 0.3 ? 0.0085 * k * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.009 * k, 0.017 * k)) : 0);
    const alto =
      THREE.MathUtils.smoothstep(y, yMenton - 0.009, yMenton + 0.016) *
      (1 - THREE.MathUtils.smoothstep(y, finAqui - 0.008, finAqui + 0.012));
    // donde la cara gira hacia el lado, la foto se estiraba en rayas: ahí manda la piel
    const bordeCara = Math.max(suave(Math.abs(x) / k, 0.033, 0.067), 1 - suave(y, yMenton, yMenton + 0.026 * k));
    const deFrente = nor ? 1 - bordeCara * (1 - suave(nor.getZ(i), 0.08, 0.54)) : 1;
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
    moldeaCabeza(geo.attributes.position, ficha, rasgos, { nariz: H.nariz - H.ojos, labios: H.labios - H.ojos, menton: H.menton - H.ojos, dxIris: H.dxIris }, yOjos, k, aspecto.parpado);
    geo.setAttribute("normal", geo.attributes.normal.clone());
    normalesUnidas(geo);
  }

  const esPrimerPlano = primerosPlanos.has(ficha.nombre as any);
  const urlTex = urlTextura(esPrimerPlano ? { id: ficha.id } : { id: ficha.id, ficha }, true);
  const ceja = { uFoto: { value: 0 }, uCeja: { value: new THREE.Vector4(eje, hitosV[3], dxIris, 0) }, uAltoCeja: { value: 0.52 }, uColorCeja: { value: new THREE.Color(aspecto.cejas) } };
  // donde la foto casi no enseña las cejas (canosas, tapadas, quemadas) se completan, a su altura
  const tex = texLoader.load(urlTex, (t: any) => {
    ceja.uFoto.value = 1;
    const m = mideCejas(t.image, foto);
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
        vec3 pielBase = uSkin${detalle ? " * mix(vec3(1.0), clamp(texture2D(uPiel, vUvPiel).rgb / uTonoPiel, 0.25, 1.35), 0.62)" : ""};
        // la foto trae su propia luz: se le quita buena parte (lo que cambia despacio) y se lleva al tono de la piel
        vec3 luzFoto = max(textureLod(map, vMapUv, 5.2).rgb, vec3(0.02));
        vec3 detalleFoto = clamp(diffuseColor.rgb / luzFoto, 0.0, 1.7);
        diffuseColor.rgb = mix(detalleFoto * uSkin, diffuseColor.rgb, 0.50 * smoothstep(0.1, 0.95, vMask));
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
          // La mandíbula da sombra al cuello. El hélix de la oreja deja pasar más luz roja.
          float cuello = (1.0 - smoothstep(-0.15, -0.09, b.y)) * smoothstep(-0.055, 0.06, b.z);
          float oreja = smoothstep(0.069, 0.081, b.x) * (1.0 - smoothstep(0.025, 0.046, abs(b.y + 0.017))) * (1.0 - smoothstep(0.014, 0.036, abs(b.z - 0.01)));
          diffuseColor.rgb *= (1.0 - 0.32 * cuello) * mix(vec3(1.0), vec3(1.18, 0.91, 0.88), oreja);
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
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying float vMask;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = color.r;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vMask;\nuniform vec3 uSkin;")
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
 * Cuello alto y cerrado del mono de piloto, en coordenadas del cuerpo del hombre en reposo. Va fijo al hueso del pecho,
 * tapa el pico de la camisa (que el shader del mono recorta) y dibuja el ribete superior y la solapa de velcro frontal.
 */
export function cuelloMono(color: string, acento?: string, mono?: { patron: PatronEquipacion; base: string; panel: string }): THREE.Mesh {
  if (!geoCuello) {
    // anillos: altura, semieje lateral, semieje de fondo y adelanto (el cuello se inclina hacia delante)
    const anillos = [[1.462, 0.130, 0.104, 0.004], [1.500, 0.142, 0.113, 0.008], [1.534, 0.129, 0.102, 0.010], [1.556, 0.105, 0.086, 0.014], [1.568, 0.0770, 0.0800, 0.021],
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
  const cBase = new THREE.Color(color);
  // El borde inferior se solapa con el canesú. Usar su color hasta que empieza el cuello.
  const canesu = mono && ["yugo", "flancos", "partido"].includes(mono.patron) ? mono.panel : mono?.base;
  const cVivo = new THREE.Color(acento ?? "#f4f4f4");
  const mat = new THREE.MeshStandardMaterial({ color: cBase, roughness: 0.85, side: THREE.DoubleSide, normalMap: tramaTejido() });
  if (mat.normalMap) mat.normalScale.set(0.7, 0.7);
  mat.onBeforeCompile = (sh: any) => {
    sh.uniforms.uVivoCuello = { value: cVivo };
    sh.uniforms.uCanesu = { value: new THREE.Color(canesu ?? color) };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCuelloPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCuelloPos = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCuelloPos; uniform vec3 uVivoCuello, uCanesu;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          // Ribete fino en el borde superior del cuello ignífugo y lengüeta de velcro frontal
          float angulo = atan(vCuelloPos.x, vCuelloPos.z - 0.026);
          float altura = vCuelloPos.y + 0.014 * pow(max(0.0, cos(angulo)), 2.0);
          float aa = clamp(fwidth(altura), 0.0004, 0.003);
          float vivo = 1.0 - smoothstep(0.002, 0.002 + aa, abs(altura - 1.589));
          float hilo = 1.0 - smoothstep(0.0005, 0.0005 + aa, abs(altura - 1.582));
          float puntada = 0.5 + 0.5 * sin(angulo * 132.0) * (1.0 - smoothstep(0.006, 0.024, fwidth(angulo)));
          diffuseColor.rgb = mix(uCanesu * 0.87, diffuseColor.rgb, smoothstep(1.542, 1.557, altura));
          diffuseColor.rgb = mix(diffuseColor.rgb, uVivoCuello, vivo * 0.9 + hilo * puntada * 0.45);
          // Lengüeta redondeada y pespunte interior.
          vec2 solapa = abs(vec2(angulo * 0.076 - 0.011, altura - 1.562)) - vec2(0.037, 0.009);
          float d = length(max(solapa, 0.0)) + min(max(solapa.x, solapa.y), 0.0) - 0.006;
          diffuseColor.rgb *= 0.78 + 0.22 * smoothstep(-aa, aa, d);
          diffuseColor.rgb = mix(diffuseColor.rgb, uVivoCuello, 0.58 * (1.0 - smoothstep(0.0006, 0.0006 + aa, abs(d + 0.002))));
        }`);
  };
  mat.customProgramCacheKey = () => "cuello_mono_v2";
  const m = new THREE.Mesh(geoCuello, mat);
  m.name = "Cuello_mono";
  return m;
}

export interface OpcionesTinteEquipoPBR {
  todoMono?: boolean;
  /** Prenda técnica a dibujar: mono, polo, chaqueta, chaleco, camisa o mecanico. */
  prenda?: TipoPrendaV2;
  /** Corte geométrico de equipo (6 patrones realistas). */
  patron?: PatronEquipacion;
  colorPantalonHex?: string;
  cinturaY?: number;
  /** Tamaño del cuerpo respecto al del hombre, para colocar vivos y escudos. */
  escala?: number;
  /** Color de panel secundario del mono o de la ropa de equipo. */
  color2Hex?: string;
  /** Color de acento vivo (ribetes, cremalleras, filetes). */
  acentoHex?: string;
  /** Color del cinturón y puños en el mono ignífugo. */
  cinturonHex?: string;
  punoHex?: string;
  /** Atlas RGBA de escudos, patrocinadores y cinturón (marcasV2.ts). */
  marcas?: THREE.Texture | null;
}

/**
 * Aplica la equipación PBR realista de un equipo sobre la malla vestida de MPFB2:
 * - Monos de piloto con 6 cortes diferenciados por equipo, charreteras de extracción en hombros, acolchado Nomex,
 *   paneles elásticos acanalados en codos/rodillas/lumbares, cinturón bordado y patrocinadores en pecho/espalda/mangas/muslos.
 * - Ropa de equipo (polo 1/4-zip, chaqueta softshell con cremallera sellada y bolsillos, chaleco acolchado sobre manga larga,
 *   camisa ejecutiva de botones y equipación de mecánico) + pantalones técnicos con cinturón.
 */
export function aplicarTinteEquipoPBR(
  mat: any,
  colorHex: string,
  opts: OpcionesTinteEquipoPBR = {},
): void {
  if (!mat) return;
  mat.vertexColors = false;
  mat.transparent = false;
  mat.depthWrite = true;
  mat.depthTest = true;
  mat.opacity = 1;
  mat.color.set(0xffffff);

  const prenda: TipoPrendaV2 = opts.prenda ?? (opts.todoMono ? "mono" : "polo");
  const patron: PatronEquipacion = opts.patron ?? "flancos";
  mat.roughness = prenda === "chaqueta" || prenda === "chaleco" ? 0.56 : prenda === "mono" ? 0.85 : 0.82;
  mat.metalness = 0.0;

  const cEq = new THREE.Color(colorHex);
  const cPanel = new THREE.Color(opts.color2Hex ?? "#1a1e26");
  const claro = cEq.r * 0.2126 + cEq.g * 0.7152 + cEq.b * 0.0722 > 0.42;
  const cTinta = new THREE.Color(claro ? 0x10151c : 0xf9fbff);
  const cVivo = new THREE.Color(opts.acentoHex ?? opts.color2Hex ?? "#f4f4f4");
  if (Math.abs(cEq.r - cVivo.r) + Math.abs(cEq.g - cVivo.g) + Math.abs(cEq.b - cVivo.b) < 0.18) cVivo.copy(cTinta);

  const valores: Record<string, unknown> = {
    uTintEq: cEq,
    uPanel: cPanel,
    uTintPant: new THREE.Color(opts.colorPantalonHex ?? "#1d2129"),
    uCinturon: new THREE.Color(opts.cinturonHex ?? "#14171d"),
    uPuno: new THREE.Color(opts.punoHex ?? "#14171d"),
    uPrenda: PRENDA_ID[prenda],
    uPatron: PATRON_ID[patron],
    uCintura: opts.cinturaY ?? 1.045,
    uEscala: opts.escala ?? 1,
    uVivo: cVivo,
    uTinta: cTinta,
    uMarcas: opts.marcas ?? null,
    uConMarcas: opts.marcas ? 1 : 0,
  };
  if (mat.userData.tinte) {
    for (const [k, v] of Object.entries(valores)) {
      if (mat.userData.tinte[k]) mat.userData.tinte[k].value = v;
    }
    mat.needsUpdate = true;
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
        { vec3 h = texture2D(uTrama, vNormalMapUv * 28.0).xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(h.xy * 0.72, 0.0)); }
        #endif`);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vReposo; varying vec3 vNReposo;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvReposo = position; vNReposo = normal;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vReposo; varying vec3 vNReposo;
        uniform vec3 uTintEq, uPanel, uTintPant, uCinturon, uPuno, uVivo, uTinta;
        uniform float uPrenda, uPatron, uCintura, uConMarcas, uEscala;
        uniform sampler2D uMarcas;`)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          float lumPbr = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float tela = clamp(pow(max(lumPbr, 0.001), 0.55) * 1.15, 0.16, 1.0);
          vec3 q = vReposo;
          vec3 r = q / uEscala;
          float rx = abs(r.x);
          float aa = clamp(fwidth(r.y), 0.001, 0.01);
          float nitido = 1.0 - smoothstep(0.0018, 0.006, fwidth(r.y));
          bool frente = vNReposo.z > 0.0;
          float brazo = step(0.222 + max(0.0, 1.47 - r.y) * 0.24, rx) * step(0.95, r.y);
          vec2 mArm = vec2(rx - 0.19, r.y - 1.453);
          float armT = dot(mArm, vec2(0.667, -0.745));
          float armS = dot(mArm, vec2(0.745, 0.667));
          float ejeP = r.y > 0.52 ? mix(0.154, 0.111, (r.y - 0.52) / 0.455) : mix(0.203, 0.154, (r.y - 0.075) / 0.445);
          float beltY = 1.015;

          if (uPrenda < 0.5) {
            // ======================== MONO DE PILOTO IGNÍFUGO ========================
            // El cuello abierto de la camisa base se recorta para dejar limpio el cuello ignífugo cerrado (cuelloMono)
            if (r.y > 1.548 && rx < 0.092) discard;
            if (r.y > 1.526 && rx < 0.098 && r.z > 0.015) discard;
            tela = mix(0.78, 1.0, smoothstep(0.22, 0.95, tela));
            vec3 c = uTintEq;
            float enPierna = step(r.y, beltY - 0.025);
            float panelMask = 0.0;
            float ribete = 0.0;
            float costura = 0.0;

            if (uPatron < 0.5) {
              // 0 · YUGO (Ferrari, Haas): canesú estilizado en hombros altos + fina banda lateral en costado, manga y pierna
              float yugo = r.y - (1.418 + 0.032 * smoothstep(0.0, 0.16, rx));
              float flanco = rx - mix(0.146, 0.172, smoothstep(1.03, 1.38, r.y));
              float pierna = rx - ejeP - mix(0.048, 0.068, smoothstep(0.12, 0.88, r.y));
              float manga = max(armS - 0.038, 0.055 - armT);
              float b = brazo > 0.5 ? manga : (enPierna > 0.5 ? pierna : max(yugo, flanco));
              float af = clamp(fwidth(b), 0.0008, 0.01);
              panelMask = smoothstep(-af, af, b);
              ribete = 1.0 - smoothstep(0.0028, 0.0028 + af * 1.4, abs(b + 0.003));
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(b + 0.011));
            } else if (uPatron < 1.5) {
              // 1 · HOMBRO RAYAS (Mercedes): tres cortes plateados en hombros + filete vivo continuo de costado y pierna
              float enHombro = smoothstep(1.30, 1.32, r.y) * (1.0 - smoothstep(1.48, 1.50, r.y)) * smoothstep(0.085, 0.10, rx) * (1.0 - smoothstep(0.245, 0.265, rx));
              float diag = (r.y - 1.335) * 0.72 + (rx - 0.115) * 0.69;
              float r1 = 1.0 - smoothstep(0.009, 0.011 + aa, abs(diag - 0.025));
              float r2 = 1.0 - smoothstep(0.009, 0.011 + aa, abs(diag - 0.064));
              float r3 = 1.0 - smoothstep(0.009, 0.011 + aa, abs(diag - 0.103));
              panelMask = enHombro * max(r1, max(r2, r3));
              float linea = brazo > 0.5
                ? (armS - 0.024)
                : (enPierna > 0.5 ? (rx - ejeP - mix(0.042, 0.062, smoothstep(0.12, 0.88, r.y))) : (rx - mix(0.132, 0.160, smoothstep(1.03, 1.38, r.y))));
              float af = clamp(fwidth(linea), 0.0008, 0.01);
              ribete = 1.0 - smoothstep(0.0052, 0.0052 + af * 1.4, abs(linea));
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(linea + 0.012));
            } else if (uPatron < 2.5) {
              // 2 · FLANCOS (Red Bull, Aston Martin): costados estilizados en curva (mangas y hombros en color base) + franja en pierna
              float flanco = rx - mix(0.132, 0.164, smoothstep(1.04, 1.36, r.y));
              float canesu = r.y - 1.462 + 0.14 * max(0.0, 0.10 - rx);
              float pierna = rx - ejeP - mix(0.040, 0.062, smoothstep(0.10, 0.86, r.y));
              float manga = armS - 0.036;
              float b = brazo > 0.5 ? manga : (enPierna > 0.5 ? pierna : max(flanco, canesu));
              float af = clamp(fwidth(b), 0.0008, 0.01);
              panelMask = smoothstep(-af, af, b);
              ribete = 1.0 - smoothstep(0.0036, 0.0036 + af * 1.4, abs(b + 0.003));
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(b + 0.012));
            } else if (uPatron < 3.5) {
              // 3 · DIAGONAL (McLaren, Audi, Alpine): corte diagonal en pecho/espalda, mangas y piernas en panel oscuro
              float corte = (1.175 + 0.44 * (frente ? -r.x : r.x)) - r.y;
              float b = brazo > 0.5 ? (armT - 0.085) : (enPierna > 0.5 ? 0.1 : corte);
              float af = clamp(fwidth(b), 0.0008, 0.01);
              panelMask = smoothstep(-af, af, b);
              float ribPierna = enPierna * (1.0 - smoothstep(0.0055, 0.0055 + aa * 1.4, abs(rx - ejeP - mix(0.040, 0.060, smoothstep(0.12, 0.88, r.y)))));
              float ribManga = brazo * (1.0 - smoothstep(0.0045, 0.0045 + aa * 1.4, abs(armS - 0.024)));
              ribete = max(1.0 - smoothstep(0.0055, 0.0055 + af * 1.5, abs(b)), max(ribPierna, ribManga));
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(b + 0.014));
            } else if (uPatron < 4.5) {
              // 4 · OLA (Williams, Racing Bulls): transición curva en cadera/flancos hacia panel inferior
              float ola = (1.085 + 0.065 * sin(rx * 15.0)) - r.y;
              float flanco = rx - mix(0.130, 0.162, smoothstep(1.03, 1.38, r.y));
              float pierna = enPierna > 0.5 ? max(0.54 - r.y, rx - ejeP - mix(0.036, 0.058, smoothstep(0.12, 0.86, r.y))) : -1.0;
              float manga = armS - 0.032;
              float b = brazo > 0.5 ? manga : (enPierna > 0.5 ? pierna : max(ola, flanco));
              float af = clamp(fwidth(b), 0.0008, 0.01);
              panelMask = smoothstep(-af, af, b);
              ribete = 1.0 - smoothstep(0.0038, 0.0038 + af * 1.4, abs(b + 0.003));
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(b + 0.013));
            } else {
              // 5 · PARTIDO (Cadillac): canesú simétrico en galón V arquitectónico + bandas laterales perladas con ribete champán
              float galon = r.y - (1.422 + 0.14 * rx);
              float flanco = rx - mix(0.140, 0.168, smoothstep(1.03, 1.38, r.y));
              float pierna = rx - ejeP - mix(0.044, 0.066, smoothstep(0.12, 0.88, r.y));
              float manga = max(armS - 0.036, 0.056 - armT);
              float b = brazo > 0.5 ? manga : (enPierna > 0.5 ? pierna : max(galon, flanco));
              float af = clamp(fwidth(b), 0.0008, 0.01);
              panelMask = smoothstep(-af, af, b);
              float rib1 = 1.0 - smoothstep(0.0030, 0.0030 + af * 1.4, abs(b + 0.003));
              float rib2 = (1.0 - brazo) * (1.0 - enPierna) * (1.0 - smoothstep(0.0020, 0.0020 + af * 1.4, abs(galon + 0.015)));
              ribete = max(rib1, rib2 * 0.78);
              costura = 1.0 - smoothstep(0.0012, 0.0012 + af * 1.4, abs(b + 0.011));
            }

            c = mix(c, uPanel, panelMask);
            c = mix(c, uVivo, ribete * 0.94);
            tela *= 1.0 - 0.20 * costura;

            // Charreteras de extracción en hombros (obligatorias en monos reales de F1)
            float enCharretera = smoothstep(1.462, 1.472, r.y) * smoothstep(0.092, 0.100, rx) * (1.0 - smoothstep(0.205, 0.215, rx)) * (1.0 - smoothstep(0.036, 0.044, abs(r.z - 0.012)));
            if (enCharretera > 0.01) {
              float bordeCh = max(smoothstep(0.030, 0.037, abs(r.z - 0.012)), max(smoothstep(0.198, 0.206, rx), 1.0 - smoothstep(0.094, 0.102, rx)));
              c = mix(c, mix(uPanel, uVivo, bordeCh * 0.88), enCharretera * 0.92);
              tela *= 1.0 - 0.12 * enCharretera * bordeCh;
            }

            // Acolchado horizontal sutil de Nomex (desaparece suave con la distancia para evitar moiré)
            float zonaNomex = (1.0 - brazo) * smoothstep(0.14, 0.18, r.y) * (1.0 - smoothstep(1.44, 1.47, r.y));
            float canalNomex = 1.0 - smoothstep(0.0016, 0.0035, abs(fract(r.y / 0.052) - 0.5) * 0.052);
            tela *= 1.0 - zonaNomex * canalNomex * 0.095 * nitido;

            // Paneles elásticos acanalados en codos, rodillas y zona lumbar
            float panelElastico = brazo > 0.5
              ? smoothstep(0.054, 0.044, abs(r.y - 1.255))
              : max(smoothstep(0.074, 0.062, abs(r.y - 0.52)), smoothstep(0.048, 0.036, abs(r.y - 1.105)) * (frente ? 0.0 : 1.0));
            float canal = sin(r.y * 6.28318 / 0.010);
            tela *= 1.0 - panelElastico * (0.08 + 0.16 * nitido * (0.5 + 0.5 * canal));

            // Puños y bajos elásticos acanalados
            if ((brazo > 0.5 && armT > 0.368) || r.y < 0.118) {
              float ribPuno = 0.92 + 0.08 * sin((brazo > 0.5 ? rx : r.x) * 420.0) * nitido;
              c = uPuno * ribPuno;
            }

            // Cinturón ignífugo con cierre de velcro y doble pespunte
            float dCinto = abs(r.y - beltY);
            float enCinto = (1.0 - smoothstep(0.021, 0.021 + aa, dCinto)) * (1.0 - brazo);
            if (enCinto > 0.01) {
              vec3 cCinto = uCinturon;
              float pespunte = 1.0 - smoothstep(0.0012, 0.0012 + aa, abs(dCinto - 0.016));
              cCinto = mix(cCinto, uVivo, pespunte * 0.35);
              // Solapa de velcro en el lado izquierdo del piloto
              if (frente && r.x > 0.072 && r.x < 0.105 && dCinto < 0.018) cCinto *= 0.72;
              c = mix(c, cCinto, enCinto);
            }

            // Tapeta frontal oculta de cremallera
            if (frente && brazo < 0.5 && r.y > beltY + 0.022 && r.y < 1.535) {
              tela *= 1.0 - 0.24 * (1.0 - smoothstep(0.0008, 0.0024 + aa, abs(rx - 0.016)));
              if (rx < 0.0032) c = mix(vec3(0.04), vec3(0.32), step(0.5, fract(r.y / 0.006)) * nitido);
            }
            diffuseColor.rgb = c * tela;
          } else {
            // ======================== ROPA DE EQUIPO DE PADDOCK ========================
            float esArriba = smoothstep(uCintura - 0.015, uCintura + 0.025, q.y);
            // Pantalón técnico de paddock (costura lateral, bolsillo y cinturón si la prenda va por dentro)
            vec3 cPant = uTintPant * (0.48 + 0.68 * tela);
            float cosPant = 1.0 - smoothstep(0.0014, 0.0032 + aa, abs(rx - ejeP - mix(0.046, 0.068, smoothstep(0.12, 0.90, r.y))));
            cPant *= 1.0 - 0.14 * cosPant * nitido;
            if (uPrenda > 4.5 && uPrenda < 5.5) {
              // Mecánico: refuerzo más oscuro en rodillas y bolsillo cargo lateral
              float rod = smoothstep(0.085, 0.068, abs(r.y - 0.52));
              float cargo = smoothstep(0.08, 0.065, abs(r.y - 0.74)) * smoothstep(0.045, 0.062, rx - ejeP);
              cPant *= 1.0 - 0.24 * max(rod, cargo);
            }
            // Cinturón de vestir/técnico cuando la prenda superior acaba en la cintura (polo, camisa, mecánico)
            if (uPrenda < 1.5 || (uPrenda > 3.5 && uPrenda < 5.5)) {
              float dC = abs(q.y - uCintura + 0.018 * uEscala);
              float cintoP = (1.0 - smoothstep(0.015 * uEscala, 0.018 * uEscala, dC)) * (1.0 - brazo);
              cPant = mix(cPant, vec3(0.03, 0.032, 0.038), cintoP);
              if (frente && cintoP > 0.5 && rx < 0.024) {
                cPant = vec3(0.45, 0.47, 0.50) * (rx < 0.015 && dC < 0.008 * uEscala ? 0.30 : 1.0);
              }
            }

            // Prenda superior según tipo: 1=polo, 2=chaqueta, 3=chaleco, 4=camisa, 5=mecanico, 6=civil
            vec3 cTop = uTintEq;
            float tTop = mix(0.68, 1.0, smoothstep(0.18, 0.95, tela));

            if (uPrenda > 5.5) {
              // 6 · CIVIL (prensa, VIP, FIA, ropa de calle): prenda lisa y natural sin cortes de equipo
              tTop = tela;
            } else if (uPrenda > 3.5 && uPrenda < 4.5) {
              // 4 · CAMISA EJECUTIVA DE PADDOCK (Toto Wolff, Adrian Newey, Flavio Briatore…)
              // Interior del cuello con fino ribete del equipo + tapeta con botones discretos
              if (r.y > 1.495 && rx < 0.115) {
                float bordeC = 1.0 - smoothstep(0.003, 0.007 + aa, abs(r.y - 1.505));
                cTop = mix(cTop, uVivo, bordeC * 0.55);
              }
              if (frente && brazo < 0.5 && r.y > 1.04 && r.y < 1.495) {
                float tapeta = 1.0 - smoothstep(0.011, 0.014 + aa, rx);
                tTop *= 1.0 - 0.10 * tapeta;
                float boton = 1.0 - smoothstep(0.0032, 0.0045, length(vec2(r.x, mod(r.y - 1.07, 0.075) - 0.0375)));
                cTop = mix(cTop, uTintPant * 0.65, boton * 0.78 * nitido);
              }
              if (brazo > 0.5 && armT > 0.375) {
                tTop *= 0.90;
                float bordeP = 1.0 - smoothstep(0.002, 0.004 + aa, abs(armT - 0.375));
                cTop = mix(cTop, uVivo, bordeP * 0.45);
              }
            } else if (uPrenda > 2.5 && uPrenda < 3.5) {
              // 3 · CHALECO ACOLCHADO SOBRE PRENDA DE MANGA LARGA (Komatsu, Permane, Lowdon…)
              if (brazo > 0.5) {
                // Mangas de la camiseta/polo interior oscura
                cTop = mix(uTintPant, vec3(0.07, 0.08, 0.10), 0.45);
                float ribP = 1.0 - smoothstep(0.003, 0.006 + aa, abs(armT - 0.372));
                cTop = mix(cTop, uVivo, ribP * 0.85);
              } else {
                // Cuerpo acolchado horizontal del chaleco + canesú superior en panel secundario
                float yugoCh = smoothstep(1.385 - aa, 1.385 + aa, r.y);
                cTop = mix(cTop, uPanel, yugoCh * 0.85);
                float ribY = 1.0 - smoothstep(0.003, 0.003 + aa * 1.4, abs(r.y - 1.385));
                cTop = mix(cTop, uVivo, ribY * 0.90);
                // Costuras horizontales acolchadas (cada 5,8 cm)
                float acolch = sin((r.y - 0.88) * 6.28318 / 0.058);
                tTop *= 0.86 + 0.16 * (0.5 + 0.5 * acolch) * (1.0 - yugoCh * 0.6);
                float surco = 1.0 - smoothstep(0.0018, 0.0042, abs(fract((r.y - 0.88) / 0.058) - 0.5) * 0.058);
                tTop *= 1.0 - surco * 0.24 * nitido * (1.0 - yugoCh);
                // Ribete en sisas y bajo del chaleco
                float sisa = 1.0 - smoothstep(0.005, 0.011, abs(rx - (0.205 + max(0.0, 1.45 - r.y) * 0.16)));
                cTop = mix(cTop, vec3(0.04, 0.045, 0.055), sisa * 0.85);
                // Cremallera central completa con cinta viva + bolsillos laterales
                if (frente) {
                  if (rx < 0.011) cTop = mix(vec3(0.035, 0.04, 0.05), uVivo, step(0.0055, rx) * 0.75);
                  if (rx < 0.0028) cTop = vec3(0.36);
                  float bols = smoothstep(0.92, 0.94, r.y) * (1.0 - smoothstep(1.09, 1.11, r.y)) * (1.0 - smoothstep(0.003, 0.006 + aa, abs(rx - 0.108 - (1.04 - r.y) * 0.22)));
                  cTop = mix(cTop, vec3(0.04), bols * 0.85);
                }
              }
            } else {
              // 1 · POLO TÉCNICO  |  2 · CHAQUETA SOFTSHELL  |  5 · MECÁNICO DE BOXES
              bool esChaq = uPrenda > 1.5 && uPrenda < 2.5;
              bool esMec = uPrenda > 4.5;

              // Paneles de hombro y costados según el patrón del equipo (mangas limpias en color principal)
              float flanco = rx - mix(0.142, 0.172, smoothstep(0.96, 1.38, r.y));
              float hombro = r.y - 1.448 - 0.08 * rx;
              float diag = (1.16 + 0.42 * (frente ? -r.x : r.x)) - r.y;
              float bPanel = 0.0;
              if (uPatron < 0.5) bPanel = brazo > 0.5 ? (armS - 0.042) : max(r.y - 1.425, flanco);
              else if (uPatron < 1.5) bPanel = brazo > 0.5 ? (armS - 0.042) : hombro;
              else if (uPatron < 2.5) bPanel = brazo > 0.5 ? (armS - 0.042) : max(flanco, hombro);
              else if (uPatron < 3.5) bPanel = brazo > 0.5 ? (armS - 0.026) : max(flanco, -diag - 0.22);
              else bPanel = brazo > 0.5 ? (armS - 0.042) : max(flanco, r.y - 1.445);

              float af = clamp(fwidth(bPanel), 0.001, 0.012);
              float mPanel = smoothstep(-af, af, bPanel);
              float mRib = 1.0 - smoothstep(0.0030, 0.0030 + af * 1.4, abs(bPanel));
              cTop = mix(cTop, uPanel, mPanel * (esChaq ? 0.86 : 0.92));
              cTop = mix(cTop, uVivo, mRib * 0.90);

              // Tres barras diagonales de hombro en Mercedes también en ropa de equipo
              if (uPatron > 0.5 && uPatron < 1.5) {
                float zH = smoothstep(1.33, 1.35, r.y) * (1.0 - smoothstep(1.48, 1.50, r.y)) * smoothstep(0.09, 0.11, rx) * (1.0 - smoothstep(0.24, 0.26, rx));
                float dH = (r.y - 1.35) * 0.72 + (rx - 0.12) * 0.69;
                float rayas = max(1.0 - smoothstep(0.007, 0.009 + aa, abs(dH - 0.025)), max(1.0 - smoothstep(0.007, 0.009 + aa, abs(dH - 0.060)), 1.0 - smoothstep(0.007, 0.009 + aa, abs(dH - 0.095))));
                cTop = mix(cTop, uVivo, zH * rayas * 0.85);
              }

              // Puños con banda técnica y ribete del equipo
              if (brazo > 0.5 && armT > 0.365) {
                cTop = mix(uTintPant, vec3(0.05, 0.055, 0.07), 0.5);
                float lineaP = 1.0 - smoothstep(0.0025, 0.005 + aa, abs(armT - 0.368));
                cTop = mix(cTop, uVivo, lineaP);
              }
              // Mecánico: refuerzos oscuros en codos
              if (esMec && brazo > 0.5 && abs(r.y - 1.255) < 0.048) {
                cTop = mix(cTop, vec3(0.045, 0.05, 0.062), 0.90);
              }
              // Cuello de polo / cuello alzado de softshell con ribete vivo
              if (r.y > 1.492 && rx < 0.125) {
                cTop = mix(cTop, mix(uPanel, vec3(0.04, 0.045, 0.055), 0.45), 0.85);
                float bordeC = 1.0 - smoothstep(0.0025, 0.0055 + aa, abs(r.y - 1.502));
                cTop = mix(cTop, uVivo, bordeC * 0.90);
              }

              if (esChaq) {
                // Chaqueta softshell: cremallera frontal sellada, bolsillo pecho y bolsillos de cadera + bajo oscuro
                if (q.y < uCintura + 0.032 * uEscala) cTop = mix(cTop, vec3(0.04, 0.045, 0.055), 0.85);
                if (frente && brazo < 0.5) {
                  if (rx < 0.0115) cTop = mix(vec3(0.035, 0.04, 0.05), uVivo, step(0.006, rx) * 0.82);
                  if (rx < 0.0025) cTop = vec3(0.38);
                  if (rx < 0.006 && r.y > 1.43 && r.y < 1.475) cTop = uVivo;
                  // Bolsillo de pecho sellado (costado derecho) y bolsillos de mano
                  float bPecho = smoothstep(1.25, 1.26, r.y) * (1.0 - smoothstep(1.36, 1.37, r.y)) * (1.0 - smoothstep(0.0025, 0.005 + aa, abs(r.x + 0.095)));
                  float bCad = smoothstep(0.91, 0.93, r.y) * (1.0 - smoothstep(1.07, 1.09, r.y)) * (1.0 - smoothstep(0.003, 0.006 + aa, abs(rx - 0.112 - (1.03 - r.y) * 0.24)));
                  cTop = mix(cTop, vec3(0.04, 0.045, 0.055), max(bPecho, bCad) * 0.88);
                }
              } else if (frente && brazo < 0.5 && r.y > 1.32 && r.y < 1.505) {
                // Polo / Mecánico: cremallera 1/4-zip en pecho superior con tirador
                if (rx < 0.0085) cTop = mix(vec3(0.04, 0.045, 0.055), uVivo, step(0.0042, rx) * 0.85);
                if (rx < 0.0022) cTop = vec3(0.42);
                if (rx < 0.0055 && r.y > 1.445 && r.y < 1.475) cTop = vec3(0.62);
              }
            }

            diffuseColor.rgb = mix(cPant, cTop * tTop, esArriba);
          }

          // Pliegues de compresión que se abren desde el costado hacia el centro del talle
          // y desde la corva hacia la rodilla. Las zonas de sombra siguen a la tela.
          float talle = (1.0 - smoothstep(0.025, 0.125, abs(r.y - 1.088))) * smoothstep(0.04, 0.15, rx) * (1.0 - brazo);
          float rodilla = (1.0 - smoothstep(0.018, 0.105, abs(r.y - 0.51))) * smoothstep(0.015, 0.067, abs(rx - ejeP));
          float fase = 148.0 * r.y + sin(46.0 * r.y + 9.0 * r.x) * 1.8 + 30.0 * rx + 26.0 * r.z;
          float pliegue = sin(fase) - 0.42 * cos(2.0 * fase);
          diffuseColor.rgb *= 1.0 + (0.105 * talle + 0.14 * rodilla) * pliegue * nitido;
          // ======================== ATLAS RGBA DE ESCUDOS Y PATROCINADORES ========================
          if (uConMarcas > 0.5) {
            vec4 sello = vec4(0.0);
            bool arribaOk = uPrenda < 0.5 || q.y > uCintura + 0.015;
            if (arribaOk && brazo < 0.5 && abs(vNReposo.z) > 0.24) {
              if (frente) {
                // Q1: pecho y abdomen (u ∈ [0, 0.5], v ∈ [0.5, 1.0])
                vec2 uvP = vec2(r.x / 0.31 + 0.5, (r.y - 1.10) / 0.34);
                if (uvP.x > 0.01 && uvP.x < 0.99 && uvP.y > 0.01 && uvP.y < 0.99) {
                  sello = texture2D(uMarcas, vec2(uvP.x * 0.5, 0.5 + uvP.y * 0.5));
                }
              } else {
                // Q2: espalda (u ∈ [0.5, 1.0], v ∈ [0.5, 1.0])
                vec2 uvE = vec2(-r.x / 0.34 + 0.5, (r.y - 1.10) / 0.35);
                if (uvE.x > 0.01 && uvE.x < 0.99 && uvE.y > 0.01 && uvE.y < 0.99) {
                  sello = texture2D(uMarcas, vec2(0.5 + uvE.x * 0.5, 0.5 + uvE.y * 0.5));
                }
              }
            } else if (arribaOk && brazo > 0.5 && abs(vNReposo.x) > 0.34) {
              // Q3: mangas por fuera (u ∈ [0, 0.5], v ∈ [0, 0.5])
              float su = (r.x > 0.0 ? -(r.z - 0.03) : (r.z - 0.03)) / 0.13 + 0.5;
              float sv = 1.0 - (armT - 0.05) / 0.29;
              if (su > 0.02 && su < 0.98 && sv > 0.02 && sv < 0.98) {
                sello = texture2D(uMarcas, vec2(su * 0.5, sv * 0.5));
              }
            }

            if (uPrenda < 0.5 && sello.a < 0.02) {
              // Q4a: muslos frontales del mono (u ∈ [0.5, 1.0], v ∈ [0.16, 0.48])
              if (frente && vNReposo.z > 0.38 && r.y > 0.64 && r.y < 0.86) {
                float lu = (r.x - sign(r.x) * ejeP) / 0.13 + 0.5;
                float lv = (r.y - 0.64) / 0.22;
                if (lu > 0.03 && lu < 0.97 && lv > 0.02 && lv < 0.98) {
                  sello = texture2D(uMarcas, vec2(0.5 + lu * 0.5, 0.16 + lv * 0.32));
                }
              }
              // Q4b: bordado del cinturón con el apellido del piloto (u ∈ [0.5, 1.0], v ∈ [0.01, 0.133])
              if (frente && brazo < 0.5 && vNReposo.z > 0.35 && abs(r.y - beltY) < 0.020 && rx < 0.125) {
                float bu = r.x / 0.25 + 0.5;
                float bv = (r.y - (beltY - 0.020)) / 0.040;
                if (bu > 0.01 && bu < 0.99 && bv > 0.01 && bv < 0.99) {
                  sello = texture2D(uMarcas, vec2(0.5 + bu * 0.5, 0.01 + bv * 0.123));
                }
              }
            }

            if (sello.a > 0.01) {
              diffuseColor.rgb = mix(diffuseColor.rgb, sello.rgb * mix(0.84, 1.0, tela), sello.a);
            }
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `mpfb2_team_tint_v6_${mat.userData.tejido ? 1 : 0}`;
  mat.needsUpdate = true;
}
