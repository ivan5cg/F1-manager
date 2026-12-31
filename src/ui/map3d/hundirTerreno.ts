// Las superficies de los tramos siguen la cota del eje, y el suelo real puede subir por encima de ellas lejos de la
// pista (la grava de la Goodyear Kehre del Nürburgring). Aquí se hunde la malla del terreno bajo sus vértices.

/** Holgura para que el terreno no parpadee contra la superficie que tiene encima. */
const HOLGURA = 0.1;

/**
 * `tp` son los vértices (x, y, z) de una rejilla rectilínea de (G+1)×(G+1), ordenada primero por x y después por z,
 * y `celda` da la celda (con decimales) de una coordenada. Se baja `tp` y también `alturas`, la altura de cada vértice
 * sin recortar. `puntos` son los de una malla (x, y, z seguidos) y `origen`, su posición en la escena.
 */
export function hundirTerreno(tp: Float32Array, alturas: Float32Array, G: number, celda: (v: number) => number,
  puntos: ArrayLike<number>, origen: { x: number; y: number; z: number }) {
  const x0 = tp[0], x1 = tp[G * (G + 1) * 3], z0 = tp[2], z1 = tp[G * 3 + 2];
  const baja = (v: number, tope: number) => {
    if (tp[v * 3 + 1] > tope) tp[v * 3 + 1] = tope;
    if (alturas[v] > tope) alturas[v] = tope;
  };
  for (let i = 0; i < puntos.length; i += 3) {
    const x = puntos[i] + origen.x, z = puntos[i + 2] + origen.z;
    if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
    const tope = puntos[i + 1] + origen.y - HOLGURA;
    const v0 = (celda(x) | 0) * (G + 1) + (celda(z) | 0);
    const u = (x - tp[v0 * 3]) / (tp[(v0 + G + 1) * 3] - tp[v0 * 3]), w = (z - tp[v0 * 3 + 2]) / (tp[(v0 + 1) * 3 + 2] - tp[v0 * 3 + 2]);
    // triángulo de la celda que cae bajo el punto: esquina o y sus vecinas en x (j) y en z (k)
    const primero = u + w <= 1;
    const o = primero ? v0 : v0 + G + 2, j = primero ? v0 + G + 1 : v0 + 1, k = primero ? v0 + 1 : v0 + G + 1;
    const fj = primero ? u : 1 - u, fk = primero ? w : 1 - w;
    if (tp[o * 3 + 1] * (1 - fj - fk) + tp[j * 3 + 1] * fj + tp[k * 3 + 1] * fk <= tope) continue;
    baja(o, tope); baja(j, tope); baja(k, tope);
  }
}
