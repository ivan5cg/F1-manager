// Dónde se separa de la pista el carril de boxes dibujado. De aquí sale `boxes.boca` (data/circuitos/ID.json): los metros
// antes de la línea de entrada en los que un coche que va por la pista ya no puede entrar sin atravesar lo que los separa.
// La simulación solo lee ese número, con el que decide quién da otra vuelta al salir la bandera roja.
import { arrAt, lateralDe, sampleTrack, sitioCoche } from "../../src/ui/map3d/trazado";
import { puntoDe, recorridoDe, type Recorrido } from "../../src/ui/map3d/boxes";

const PASO = 1, SIN_ASFALTO = 2; // m fuera de la pista y del carril a partir de los que se cruza lo que los separa
/** Margen (m) que lleva `boxes.boca` sobre lo medido: un paso de simulación a la velocidad de la entrada. */
export const MARGEN_BOCA = 3;
const mod = (a: number, n: number) => ((a % n) + n) % n;
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Metros antes de la línea de entrada (`entrada`, en metros de vuelta) desde los que ya no se cabe; 0 si siempre se cabe. */
export function medirBoca(T: any, R: Recorrido, entrada: number): number {
  const W = R.W, larga = mod(entrada - R.sIni + T.L / 2, T.L) - T.L / 2, pista: number[][] = [], carril: number[][] = [], q: any = {}, p: any = {};
  for (let s = R.sIni - 20; s < R.anclas[2][0] + 100; s += PASO) { sampleTrack(T, s, q); pista.push([q.x, q.z, W * arrAt(T, T.wr, s)]); }
  for (let x = 0; x < R.dA + 100; x += PASO) { puntoDe(R, x, W, q); carril.push([q.x, q.z, 2]); }
  const fuera = (l: number[][], x: number, z: number) => Math.min(...l.map((c) => Math.hypot(c[0] - x, c[1] - z) - c[2]));
  /** ¿Pasa de la pista al carril desde `sR` sin salirse de los dos? Con la maniobra del mapa (`coser`). */
  const cabe = (sR: number) => {
    const d = recorridoDe(R, sR), lat = lateralDe(T, sR, arrAt(T, T.line, sR), W);
    // el principio del recorrido se funde con la pista, como en `baseBoxes`
    const enCarril = (x: number) => {
      puntoDe(R, d + x, W, q);
      sitioCoche(T, q.s + (R.sIni + d + x - q.s) * q.mezcla, lat, p);
      q.x += (p.x - q.x) * q.mezcla; q.z += (p.z - q.z) * q.mezcla;
    };
    enCarril(0); sitioCoche(T, sR, lat, p);
    const dx = p.x - q.x, dz = p.z - q.z, largo = Math.max(20, 4.5 * Math.hypot(dx, dz));
    for (let x = 0; x < largo; x += PASO) {
      enCarril(x);
      const f = 1 - sstep(0, largo, x), X = q.x + dx * f, Z = q.z + dz * f;
      if (Math.min(fuera(pista, X, Z), fuera(carril, X, Z)) > SIN_ASFALTO) return false;
    }
    return true;
  };
  for (let d = 5; d < larga; d++) if (!cabe(R.sIni + d)) return larga - d;
  return 0;
}
