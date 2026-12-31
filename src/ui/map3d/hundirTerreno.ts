// Las superficies de los tramos siguen la cota del eje, y el suelo real puede subir por encima de ellas lejos de la
// pista (la grava de la Goodyear Kehre del Nürburgring). Aquí se hunde la malla del terreno bajo sus vértices.
//
// Son unos dos millones de vértices al abrir el 3D y casi todos quedan por encima del suelo: se descartan con una
// sola lectura en una tabla de alturas máximas, sin potencias ni búsqueda de celda.

/** Holgura para que el terreno no parpadee contra la superficie que tiene encima. */
const HOLGURA = 0.1;
/** Trozos por eje de la tabla de alturas máximas. */
const TROZOS = 512;

interface Malla {
  geometry: { attributes: { position: { array: ArrayLike<number> } } };
  /** Posición de la malla en la escena. */
  position: { x: number; y: number; z: number };
}

/** Celda de un eje de líneas crecientes en la que cae `v`. */
function celda(lineas: Float64Array, v: number) {
  let a = 0, b = lineas.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (v >= lineas[m]) a = m; else b = m;
  }
  return a;
}

/** Primera y última celda que toca cada trozo de un eje, con algo de margen por el redondeo. */
function tramosDe(lineas: Float64Array) {
  const desde = lineas[0], paso = (lineas[lineas.length - 1] - desde) / TROZOS;
  return Array.from({ length: TROZOS }, (_, t) => [celda(lineas, desde + (t - 0.01) * paso), celda(lineas, desde + (t + 1.01) * paso)]);
}

/**
 * `tp` son los vértices (x, y, z) de una rejilla rectilínea de (G+1)×(G+1), ordenada primero por x y después por z.
 * Se baja `tp` y también `alturas`, la altura de cada vértice sin recortar, bajo los vértices de `mallas`.
 */
export function hundirTerreno(tp: Float32Array, alturas: Float32Array, G: number, mallas: readonly Malla[]) {
  const N = G + 1, xs = new Float64Array(N), zs = new Float64Array(N);
  for (let a = 0; a < N; a++) { xs[a] = tp[a * N * 3]; zs[a] = tp[a * 3 + 2]; }
  const x0 = xs[0], x1 = xs[G], z0 = zs[0], z1 = zs[G], porX = TROZOS / (x1 - x0), porZ = TROZOS / (z1 - z0);
  // altura máxima en cada trozo: como el terreno solo baja, sigue valiendo mientras se recorre
  const techo = new Float32Array(TROZOS * TROZOS), enX = tramosDe(xs), enZ = tramosDe(zs);
  const columna = new Float32Array(N); // máximo de cada línea de z en el trozo de x
  for (let t = 0; t < TROZOS; t++) {
    columna.fill(-Infinity);
    for (let a = enX[t][0]; a <= enX[t][1] + 1; a++) for (let b = 0; b < N; b++) columna[b] = Math.max(columna[b], tp[(a * N + b) * 3 + 1]);
    for (let s = 0; s < TROZOS; s++) {
      let max = -Infinity;
      for (let b = enZ[s][0]; b <= enZ[s][1] + 1; b++) max = Math.max(max, columna[b]);
      techo[t * TROZOS + s] = max;
    }
  }
  const baja = (v: number, tope: number) => {
    if (tp[v * 3 + 1] > tope) tp[v * 3 + 1] = tope;
    if (alturas[v] > tope) alturas[v] = tope;
  };
  for (const { geometry, position } of mallas) {
    const puntos = geometry.attributes.position.array, ox = position.x, oy = position.y, oz = position.z;
    for (let i = 0; i < puntos.length; i += 3) {
      const x = puntos[i] + ox, z = puntos[i + 2] + oz;
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      const tope = puntos[i + 1] + oy - HOLGURA;
      if (techo[(((x - x0) * porX) | 0) * TROZOS + (((z - z0) * porZ) | 0)] <= tope) continue;
      const a = celda(xs, x), b = celda(zs, z), v0 = a * N + b;
      const u = (x - xs[a]) / (xs[a + 1] - xs[a]), w = (z - zs[b]) / (zs[b + 1] - zs[b]);
      // triángulo de la celda que cae bajo el punto: esquina o y sus vecinas en x (j) y en z (k)
      const primero = u + w <= 1;
      const o = primero ? v0 : v0 + G + 2, j = primero ? v0 + G + 1 : v0 + 1, k = primero ? v0 + 1 : v0 + G + 1;
      const fj = primero ? u : 1 - u, fk = primero ? w : 1 - w;
      if (tp[o * 3 + 1] * (1 - fj - fk) + tp[j * 3 + 1] * fj + tp[k * 3 + 1] * fk <= tope) continue;
      baja(o, tope); baja(j, tope); baja(k, tope);
    }
  }
}
