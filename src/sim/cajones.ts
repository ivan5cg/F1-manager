// Dónde están los garajes de cada circuito: metro de pista en el que empieza y acaba la fila. Es la misma que se dibuja
// (`pitBoxRange` en data/visuales/), copiada aquí porque de ella salen los tiempos de la parada: cambiarla mueve los
// resultados con la misma semilla. Un test comprueba que las dos coinciden.
export const FILA_GARAJES: Record<string, [number, number]> = {
  austin: [5410, 290], bahrein: [5243, 360], baku: [5872, 262], barcelona: [4410, 215], estambul: [5047, 165],
  fuji: [4225, 220], hungaroring: [4235, 200], imola: [4665, 200], interlagos: [4198, 250], jeddah: [6181, 281],
  lasvegas: [5963, 78], lusail: [5065, 255], madrid: [5165, 120], melbourne: [5015, 213], mexico: [6, 307],
  miami: [5401, 301], monaco: [3141, 91], montreal: [4015, 145], monza: [5685, 250], mugello: [5125, 210],
  nurburgring: [4841, 175], portimao: [4355, 195], sepang: [5395, 220], shanghai: [5425, 325], silverstone: [5880, 218],
  singapur: [4533, 115], spa: [6925, 315], spielberg: [4140, 175], suzuka: [5765, 395], yasmarina: [5135, 195],
  zandvoort: [4025, 165],
};

export interface ZonaGarajes {
  /** Metros desde la entrada del pit-lane hasta el principio y el fin de los garajes. */
  boxA: number; boxB: number;
  /** Segundos de más que pide la salida si no es recta, como la del túnel de Yas Marina (`boxes.salidaLenta`). */
  lenta?: number;
}

/** Garajes medidos desde la entrada, con los mismos topes que el dibujo (`buildTrackData`). Sin datos, null. */
export function zonaGarajes(id: string, length: number, entry: number, exit: number, lenta?: number): ZonaGarajes | null {
  const f = FILA_GARAJES[id];
  if (!f) return null;
  const mod = (a: number) => ((a % length) + length) % length, len = length - entry + exit;
  const lim = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  // en Singapur la fila empieza un poco antes de la entrada
  const a = mod(f[0] - entry + length / 2) - length / 2, boxA = lim(a, 42, Math.max(42, len - 180));
  return { boxA, boxB: lim(a + mod(f[1] - f[0]), boxA + 140, Math.max(boxA + 140, len - 42)), ...(lenta ? { lenta } : {}) };
}

/** Cómo se reparte el tiempo del pit-lane: hasta el primer garaje, a la velocidad `v` delante de ellos, y hasta la pista. */
export interface RepartoBoxes { entra: number; v: number; sale: number }

/**
 * Reparte los `total` s que cuesta cruzar el pit-lane (de `len` metros) de forma que un coche pueda hacerlo: frena al
 * entrar, va al límite delante de los garajes y acelera al salir. El total sale de la pérdida real del circuito y no de
 * la distancia, así que en unos sobra tiempo y en otros falta: lo absorben la entrada y la salida y, si no basta, la
 * velocidad delante de los garajes (de un 20 % menos a un 15 % más que el límite). Es igual para todos los equipos.
 */
export function repartoBoxes(z: ZonaGarajes, len: number, total: number, limit: number): RepartoBoxes {
  const fila = z.boxB - z.boxA, fin = len - z.boxB, lenta = z.lenta ?? 0;
  // lo justo (frenando y acelerando lo más tarde y lo antes posible) y lo cómodo (todo al límite)
  const e0 = 2.6 + z.boxA / 50, s0 = 3.5 + fin / 130 + lenta, e1 = Math.max(e0 + 0.1, 1.7 + z.boxA / limit), s1 = Math.max(s0 + 0.1, 4.3 + fin / 60 + lenta);
  const t = Math.max(fila / limit / 1.15, Math.min(fila / limit / 0.8, Math.min(Math.max(fila / limit, total - e1 - s1), total - e0 - s0)));
  const k = (total - t - e0 - s0) / (e1 + s1 - e0 - s0);
  const entra = Math.max(1, e0 + k * (e1 - e0));
  return { entra, v: fila / t, sale: total - t - entra };
}

/** Libres y clasificación: lo que se tarda en sacar el coche del garaje (s) y cada cuánto sale uno a la pista (s). */
export const SALE_GARAJE = 3.5, SALIDA_CADA = 1.6;
