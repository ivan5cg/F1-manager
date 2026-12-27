// Utilidades puras de presentación para salidas de pista, trompos, accidentes y averías en 3D.
// No dependen de Three.js ni del DOM y no alteran la simulación ni su azar.

const sstep = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)));
  return t * t * (3 - 2 * t);
};

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

/** Margen transversal mínimo (m para k = 1) para cubrir media longitud (2,7 m) + holgura en trompos de 360°. */
export const MARGEN_GIRO = 3.15;

/** Proyección transversal de la huella del monoplaza (5,4 m × 1,9 m) rotado `yaw` radianes más holgura de seguridad. */
export function margenCocheMuro(yaw: number, k: number): number {
  return (0.95 * Math.abs(Math.cos(yaw)) + 2.7 * Math.abs(Math.sin(yaw)) + 0.35) * k;
}

/**
 * Coordenada lateral con signo (en unidades `W`, derecha +, izquierda −) de la barrera en el lado `sg` (1 o −1).
 * Usa la defensa real medida del tramo reconstruido (`muroTramo`, coordenada lateral en m `W_REAL`) si es finita;
 * en caso contrario, recurre a la escapatoria procedural del circuito.
 */
export function limiteMuro(
  cCentro: number,
  wr: number,
  sh: number,
  rProc: number,
  muroTramo: number,
  sg: number,
  wReal: number,
  W: number,
): number {
  if (Number.isFinite(muroTramo)) {
    return muroTramo * Math.max(1, W / wReal);
  }
  return cCentro + sg * ((sh - 0.08) * W * wr + rProc);
}

/**
 * Acota estrictamente `l0` dentro de `[limIzq + margen, limDer - margen]`.
 * Si el paso entre ambas barreras es más estrecho que el doble del margen, sitúa el coche en el punto medio.
 */
export function contenerEnMuro(l0: number, limDer: number, limIzq: number, margen: number): number {
  const minL = limIzq + margen;
  const maxL = limDer - margen;
  if (minL > maxL) return (limIzq + limDer) * 0.5;
  return clamp(l0, minL, maxL);
}

export interface OpcionesObjetivoPercance {
  tipo: string;
  cCentro: number;
  medioW: number;
  rProc: number;
  limLado: number;
  sg: number;
  street: boolean;
  k: number;
  yawObjetivo?: number;
}

/**
 * Calcula la coordenada lateral objetivo para un percance respetando siempre el muro real del lado `sg`.
 * Nunca devuelve una posición más allá de `limLado - sg * margen`.
 */
export function objetivoPercance(opts: OpcionesObjetivoPercance): number {
  const { tipo, cCentro, medioW, limLado, sg, street, k, yawObjetivo } = opts;
  const lado = sg >= 0 ? 1 : -1;
  const bordeAsfalto = cCentro + lado * medioW;
  const espacioLibre = Math.max(0, lado * (limLado - bordeAsfalto));
  const limitar = (val: number, maxTope: number): number => {
    const dist = lado * (val - cCentro);
    const distMax = Math.max(0, lado * (maxTope - cCentro));
    return cCentro + lado * Math.min(Math.max(0, dist), distMax);
  };

  if (tipo === "crash") {
    const margen = margenCocheMuro(yawObjetivo ?? 0.65, k);
    const maxTope = limLado - lado * margen;
    return lado * (maxTope - cCentro) < 0 ? cCentro : maxTope;
  }

  if (tipo === "spin") {
    const margen = MARGEN_GIRO * k;
    const maxTope = limLado - lado * margen;
    let deseado: number;
    if (street) {
      deseado = cCentro + lado * 0.84 * medioW;
    } else if (espacioLibre > margen + 0.6 * k) {
      deseado = bordeAsfalto + lado * Math.min(espacioLibre - margen, Math.max(1.8 * k, Math.min(espacioLibre * 0.52, 9.5 * k)));
    } else {
      deseado = maxTope;
    }
    return limitar(deseado, maxTope);
  }

  if (tipo === "arcen") {
    const margen = 1.45 * k;
    const maxTope = limLado - lado * margen;
    const deseado = espacioLibre > margen + 0.5 * k
      ? bordeAsfalto + lado * Math.min(espacioLibre - margen, Math.max(1.5 * k, 3.2 * k))
      : maxTope;
    return limitar(deseado, maxTope);
  }

  // "off" y cualquier otro caso por defecto
  const margen = margenCocheMuro(0.25, k);
  const maxTope = limLado - lado * margen;
  let deseado: number;
  if (street) {
    deseado = cCentro + lado * 0.84 * medioW;
  } else if (espacioLibre > margen + 0.5 * k) {
    const excursion = Math.min(espacioLibre - margen, Math.max(2.0 * k, Math.min(espacioLibre * 0.58, 11.0 * k)));
    deseado = bordeAsfalto + lado * excursion;
  } else {
    deseado = maxTope;
  }
  return limitar(deseado, maxTope);
}

/**
 * Perfil temporal C¹ suave y asimétrico (0..1) para una salida de pista (`off`).
 * Evita el tirón lateral rápido y la meseta rígida: salida natural, breve apoyo y regreso progresivo.
 */
export function perfilSalida(t: number, dur: number): number {
  if (t <= 0 || t >= dur || dur <= 0) return 0;
  const tPico = Math.min(dur * 0.42, Math.max(1.15, dur * 0.32));
  const tVuelta = Math.min(dur - 0.8, tPico + Math.min(0.9, dur * 0.14));
  if (tVuelta <= tPico) {
    return sstep(0, tPico, t) * (1 - sstep(tPico, dur, t));
  }
  return sstep(0, tPico, t) * (1 - sstep(tVuelta, dur, t));
}

/**
 * Acerca `actual` hacia `objetivo` acotando la velocidad lateral máxima (`maxVel`, en unidades `W`/s).
 * Evita saltos bruscos si la distancia al muro cambia a lo largo del trazado.
 */
export function suavizarLateral(actual: number, objetivo: number, dt: number, maxVel: number): number {
  if (!Number.isFinite(actual) || dt <= 0 || dt > 0.5) return objetivo;
  const pasoMax = Math.max(0, maxVel * dt);
  const dif = objetivo - actual;
  const suave = dif * (1 - Math.exp(-dt / 0.18));
  return actual + clamp(suave, -pasoMax, pasoMax);
}

/**
 * Ángulo de guiñada (`yaw`, rad) alineado con el vector de velocidad real durante una salida de pista.
 * Convención de `map3d.ts`: `yaw > 0` gira el morro hacia la derecha (`+rx`, `+l0`); `yaw < 0` hacia la izquierda.
 * Añade una ligera corrección amortiguada cuando pisa grava o hierba (`gnd > 0`), sin contradecir el rumbo.
 */
export function rumboSalida(
  vLat: number,
  vLong: number,
  gnd: number,
  sg: number,
  t: number,
  dur: number,
): number {
  const rumboVia = Math.atan2(vLat, Math.max(vLong, 8));
  const env = sstep(0, 0.35, t) * (1 - sstep(Math.max(0.4, dur - 1.0), dur, t));
  const desliz = gnd > 0 ? Math.min(1, gnd) * env * 0.08 * Math.sin(t * 3.2) * Math.sign(sg || 1) : 0;
  return clamp(rumboVia + desliz, -0.46, 0.46);
}
