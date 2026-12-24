// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// La boca de los personajes v2. La malla de MPFB2 ya trae el hueco por dentro, pero las formas del .glb se calcularon 8 mm por
// encima de los labios y al hablar estiraban el de arriba. Aquí se rehacen con la línea de los labios de cada cara: la
// mandíbula gira por su bisagra, el interior se pinta oscuro y detrás hay dientes y lengua.
import * as THREE from "three";
import { cuelgaDeCabeza } from "./carasV2";

/** De la coronilla a la línea de los labios en la cabeza sin deformar (m). La de mujer no es la de hombre encogida. */
const bajoCoronilla = (k: number) => (k < 1 ? 0.1591 : 0.1945);
/** Giro de la mandíbula con la forma A al máximo (radianes). Hablando se usa hasta la mitad. */
const GIRO_MAX = 0.21;
const suave = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const campana = (x: number) => Math.exp(-x * x);

/** Qué vértices son del labio de abajo y la mandíbula: los que están más cerca, andando por la malla, del mentón que de la nariz. */
function deAbajo(g: THREE.BufferGeometry, yBoca: number, k: number): Uint8Array {
  const p = g.attributes.position, n = p.count, idx = g.index, por = new Map<string, number>(), rep = new Int32Array(n);
  for (let i = 0; i < n; i++) { const c = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; if (!por.has(c)) por.set(c, i); rep[i] = por.get(c)!; }
  const veci: number[][] = Array.from({ length: n }, () => []);
  const total = idx ? idx.count : n, v = (t: number) => rep[idx ? idx.getX(t) : t];
  for (let t = 0; t < total; t += 3) for (let j = 0; j < 3; j++) { const a = v(t + j), b = v(t + ((j + 1) % 3)); if (a !== b) { veci[a].push(b); veci[b].push(a); } }
  const semilla = (y: number) => { let m = -1, d = 9; for (let i = 0; i < n; i++) { const q = Math.hypot(p.getX(i), p.getY(i) - y, p.getZ(i) - 0.17 * k); if (rep[i] === i && q < d) { d = q; m = i; } } return m; };
  const lejos = (de: number) => {
    const d = new Float64Array(n).fill(Infinity), cola: number[] = [de], dentro = new Uint8Array(n);
    d[de] = 0; dentro[de] = 1;
    while (cola.length) {
      const a = cola.shift()!; dentro[a] = 0;
      for (const b of veci[a]) { const q = d[a] + Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)); if (q < d[b] - 1e-7) { d[b] = q; if (!dentro[b]) { dentro[b] = 1; cola.push(b); } } }
    }
    return d;
  };
  const arriba = lejos(semilla(yBoca + 0.015 * k)), abajo = lejos(semilla(yBoca - 0.016 * k)), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = abajo[rep[i]] < arriba[rep[i]] ? 1 : 0;
  return out;
}

export interface MedidasBoca { geometria: THREE.BufferGeometry; y: number; z: number; k: number }
/** Lo que depende solo de la malla y no de cada cara: qué es de la mandíbula y qué queda por dentro. Se mide en la cabeza sin deformar. */
const topologias = new Map<string, { baja: Uint8Array; dentro: Float32Array }>(), hechas = new WeakMap<THREE.BufferGeometry, MedidasBoca | null>();

function topologia(g: THREE.BufferGeometry, k: number) {
  const p = g.attributes.position, N = g.attributes.normal, n = p.count;
  let yMax = -Infinity;
  for (let i = 0; i < n; i++) yMax = Math.max(yMax, p.getY(i));
  const y = yMax - bajoCoronilla(k), baja = deAbajo(g, y, k), dentro = new Float32Array(n), centro = new THREE.Vector3(0, y + 0.002 * k, 0.135 * k), v = new THREE.Vector3(), nn = new THREE.Vector3();
  let zs = 0;
  for (let i = 0; i < n; i++) if (baja[i] && Math.abs(p.getX(i)) < 0.007 * k && Math.abs(p.getY(i) - y) < 0.004 * k) zs = Math.max(zs, p.getZ(i) / k);
  const fondo = zs ? zs - 0.1596 : 0;
  centro.z += fondo * k;
  for (let i = 0; i < n; i++) {
    const X = Math.abs(p.getX(i)) / k, Y = (p.getY(i) - y) / k, Z = p.getZ(i) / k - fondo;
    // por dentro: mira hacia el centro de la boca y está por detrás del borde de los labios
    if (X < 0.036 && Y < 0.044 && Y > (Z < 0.098 ? -0.046 : -0.034) && Z > 0.03 && Z < 0.1575 - 9 * X * X) dentro[i] = suave(nn.fromBufferAttribute(N, i).dot(v.copy(centro).sub(new THREE.Vector3().fromBufferAttribute(p, i)).normalize()), -0.1, 0.3);
  }
  return { baja, dentro };
}

/** Geometría de la cabeza con las formas de la boca rehechas. null si la malla no trae formas (la de lejos). */
export function bocaDe(geo: THREE.BufferGeometry, sexo: "hombre" | "mujer", nombres: Record<string, number> | undefined, comun: THREE.BufferGeometry = geo): MedidasBoca | null {
  if (hechas.has(geo)) return hechas.get(geo)!;
  const formas = geo.morphAttributes.position;
  if (!formas?.length || nombres?.visema_A === undefined) { hechas.set(geo, null); return null; }
  const k = sexo === "mujer" ? 0.886 : 1, p = geo.attributes.position, n = p.count;
  let yMax = -Infinity;
  for (let i = 0; i < n; i++) yMax = Math.max(yMax, comun.attributes.position.getY(i));
  const clave = `${sexo}|${n}`;
  if (!topologias.has(clave)) topologias.set(clave, topologia(comun, k));
  const { baja, dentro: interior } = topologias.get(clave)!;
  // la línea de los labios de esta cara: entre lo más alto del de abajo y lo más bajo del de arriba, delante y en el centro
  let y0 = -Infinity, y1 = Infinity, zs = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(p.getX(i)) > 0.007 * k || p.getZ(i) < 0.138 * k || Math.abs(p.getY(i) - (yMax - bajoCoronilla(k))) > 0.02 * k) continue;
    if (baja[i]) { if (p.getY(i) > y0) { y0 = p.getY(i); zs = p.getZ(i); } } else y1 = Math.min(y1, p.getY(i));
  }
  const y = (y0 + y1) / 2;
  if (!Number.isFinite(y)) { hechas.set(geo, null); return null; }
  const g = geo.clone(), dif: Record<string, Float32Array> = {}, dentro = new Float32Array(n * 2);
  for (const f of ["visema_A", "visema_E", "visema_O", "visema_M", "visema_F"]) dif[f] = new Float32Array(n * 3);
  // las distancias hacia dentro se miden desde los labios de esta cara
  const fondo = zs / k - 0.1576, s = Math.sin(GIRO_MAX), c = Math.cos(GIRO_MAX);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i) / k, X = Math.abs(x), Y = (p.getY(i) - y) / k, Z = p.getZ(i) / k - fondo, b = baja[i], signo = Math.sign(x);
    const pon = (f: string, dx: number, dy: number, dz: number) => { dif[f][i * 3] += dx * k; dif[f][i * 3 + 1] += dy * k; dif[f][i * 3 + 2] += dz * k; };
    // mandíbula: gira por delante de la oreja; en las comisuras y las mejillas, de más a menos
    const lado = suave(X, 0.015, 0.027), cede = b * (1 - lado) + (1 - suave(Y, -0.016, 0.010)) * lado;
    // el labio de abajo cae en curva, más por el centro
    const w = cede * (1 - 0.42 * Math.min(1, X / 0.026) ** 2 * suave(Y, -0.03, -0.008) * (1 - lado)) * suave(Z, 0.066, 0.112) * suave(Y, -0.085, -0.045) * (1 - 0.6 * suave(X, 0.035, 0.065));
    const ry = Y - 0.022, rz = Z - 0.07;
    pon("visema_A", 0, w * (ry * c - rz * s - ry), w * (ry * s + rz * c - rz));
    const delante = suave(Z, 0.126, 0.144), sup = (1 - b) * campana(X / 0.018) * campana((Y - 0.004) / 0.009) * delante, inf = b * campana(X / 0.02) * campana((Y + 0.005) / 0.010) * delante;
    const com = campana((X - 0.024) / 0.012) * campana(Y / 0.013) * delante, labios = campana(X / 0.027) * campana(Y / 0.016) * delante;
    pon("visema_A", 0, 0.0016 * sup, 0);
    pon("visema_E", signo * 0.0045 * com, 0.0024 * sup - 0.0034 * inf, -0.0015 * com);
    pon("visema_O", -x * 0.3 * labios, 0.0014 * sup - 0.0026 * inf, 0.0065 * labios);
    pon("visema_M", 0, -0.0010 * sup + 0.0014 * inf, -0.0016 * (sup + inf));
    pon("visema_F", 0, 0.0016 * sup + 0.0030 * inf, -0.0042 * inf);
    dentro[i * 2] = interior[i];
    dentro[i * 2 + 1] = Math.max(0, 0.1576 - Z);
  }
  g.morphAttributes.position = formas.map((a, j) => { const f = Object.keys(dif).find((q) => nombres[q] === j); return f ? new THREE.BufferAttribute(dif[f], 3) : a.clone(); });
  g.setAttribute("aBoca", new THREE.BufferAttribute(dentro, 2));
  const m = { geometria: g, y, z: zs, k };
  hechas.set(geo, m);
  return m;
}

/** Pinta el interior de la boca sobre el material que ya lleve la cabeza. */
function pintaInterior(mat: THREE.MeshStandardMaterial) {
  const antes = mat.onBeforeCompile, clave = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    antes?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aBoca; varying vec2 vBoca;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBoca = aBoca;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vBoca;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.20, 0.050, 0.045), vec3(0.018, 0.004, 0.004), smoothstep(0.004, 0.022, vBoca.y)), smoothstep(0.30, 0.72, vBoca.x));")
      // ahí dentro no llega la luz del entorno: sin esto brillaba en gris
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, diffuseColor.rgb * 0.55, smoothstep(0.30, 0.72, vBoca.x) * smoothstep(0.0015, 0.008, vBoca.y));");
  };
  mat.customProgramCacheKey = () => `${clave ? clave() : ""}+boca`;
}

// ------------------------------------------------------------------ dientes y lengua
let piezas: { arriba: THREE.BufferGeometry; abajo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } | null = null;
/** Dientes de arriba, y los de abajo con la lengua, en metros desde el centro de los labios. */
function dentadura() {
  if (piezas) return piezas;
  const hecho = (arriba: boolean) => {
    const pos: number[] = [], col: number[] = [], nor: number[] = [];
    const tri = (a: number[][], cs: number[][], ns: number[][]) => a.forEach((q, i) => { pos.push(...q); col.push(...cs[i]); nor.push(...ns[i]); });
    const Z0 = arriba ? -0.0062 : -0.0088, arco = (x: number) => Z0 - 36 * x * x;
    const anchos = arriba ? [0.0082, 0.0064, 0.0070, 0.0062] : [0.0054, 0.0056, 0.0064, 0.0062], alto = arriba ? [0.0092, 0.0080, 0.0088, 0.0072] : [0.0074, 0.0074, 0.0080, 0.0068];
    for (const s of [-1, 1]) {
      let x = 0;
      anchos.forEach((w, d) => {
        const N = 4, u0 = x + 0.00018, u1 = x + w - 0.00018; x += w;
        const q = (i: number, j: number): [number[], number[], number[]] => {
          const f = i / N, X = u0 + (u1 - u0) * f, comba = 0.0008 * (1 - (2 * f - 1) ** 2), borde = Math.abs(2 * f - 1);
          const filo = arriba ? -0.0012 : -0.0034, h = alto[d] * (1 - (j ? 0 : 0.07 * borde ** 3)), Y = j ? (arriba ? filo + alto[d] : filo - alto[d]) : arriba ? filo + (alto[d] - h) : filo - (alto[d] - h);
          const luz = (1 - 0.42 * borde ** 4) * (1 - 0.10 * d), enc = j ? 0.35 : 0;
          return [[s * X, Y, arco(X) + comba], [0.52 * luz * (1 - enc * 0.2), 0.485 * luz * (1 - enc * 0.6), 0.41 * luz * (1 - enc * 0.6)], [s * (X * 45 + (2 * f - 1) * 0.35), 0, 1]];
        };
        for (let i = 0; i < N; i++) { const a = q(i, 0), b = q(i + 1, 0), e = q(i + 1, 1), g = q(i, 1), gira = (s > 0) === arriba; for (const t of gira ? [[a, b, e], [a, e, g]] : [[a, e, b], [a, g, e]]) tri(t.map((r) => r[0]), t.map((r) => r[1]), t.map((r) => r[2])); }
      });
    }
    if (!arriba) { // lengua: lomo aplastado que asoma entre los dientes
      const L = (i: number, j: number) => { const a = (i / 8) * Math.PI, f = j / 5, r = Math.sqrt(1 - Math.min(1, f) ** 2.4); return [[Math.cos(a) * 0.0125 * r, -0.0115 + Math.sin(a) * 0.0060 * (0.5 + 0.5 * r), -0.034 + 0.0215 * f], [0.33 - 0.12 * (1 - f), 0.095, 0.09], [Math.cos(a) * 0.5, Math.sin(a), f * 0.8]]; };
      for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const a = L(i, j), b = L(i + 1, j), e = L(i + 1, j + 1), g = L(i, j + 1); for (const t of [[a, e, b], [a, g, e]]) tri(t.map((r) => r[0]), t.map((r) => r[1]), t.map((r) => r[2])); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return g;
  };
  return (piezas = { arriba: hecho(true), abajo: hecho(false), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.25 }) });
}

/** Monta la boca en una cabeza de cerca. Devuelve cómo moverla (los dientes de abajo van con la mandíbula). */
export function montaBoca(modelo: THREE.Object3D, cabeza: THREE.Mesh, sexo: "hombre" | "mujer", comun?: THREE.BufferGeometry) {
  const b = bocaDe(cabeza.geometry, sexo, cabeza.morphTargetDictionary, comun);
  if (!b) return;
  cabeza.geometry = b.geometria;
  for (const m of [].concat(cabeza.material)) pintaInterior(m);
  const d = dentadura(), grupo = new THREE.Group(), bisagra = new THREE.Group();
  const arriba = new THREE.Mesh(d.arriba, d.mat), abajo = new THREE.Mesh(d.abajo, d.mat);
  arriba.position.set(0, b.y, b.z); arriba.scale.setScalar(b.k);
  bisagra.position.set(0, b.y + 0.022 * b.k, 0.07 * b.k);
  abajo.position.set(0, -0.022 * b.k, b.z - 0.07 * b.k); abajo.scale.setScalar(b.k);
  bisagra.add(abajo); grupo.add(arriba, bisagra);
  grupo.name = "Dentadura"; grupo.visible = false;
  cuelgaDeCabeza(modelo, grupo);
  /** `a`: apertura de la mandíbula ya aplicada a la cara; `asoma`: si los labios dejan ver algo. */
  modelo.userData.mueveBoca = (a: number, asoma: boolean) => { grupo.visible = asoma; bisagra.rotation.x = a * GIRO_MAX; };
}
