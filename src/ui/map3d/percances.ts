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
export function margenCocheMuro(yaw: number, k: number, holgura = 0.35): number {
  return (0.95 * Math.abs(Math.cos(yaw)) + 2.7 * Math.abs(Math.sin(yaw)) + holgura) * k;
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
}

/**
 * Calcula la coordenada lateral objetivo para un percance respetando siempre el muro real del lado `sg`.
 * Nunca devuelve una posición más allá de `limLado - sg * margen`.
 */
export function objetivoPercance(opts: OpcionesObjetivoPercance): number {
  const { tipo, cCentro, medioW, limLado, sg, street, k } = opts;
  const lado = sg >= 0 ? 1 : -1;
  const bordeAsfalto = cCentro + lado * medioW;
  const espacioLibre = Math.max(0, lado * (limLado - bordeAsfalto));
  const limitar = (val: number, maxTope: number): number => {
    const dist = lado * (val - cCentro);
    const distMax = Math.max(0, lado * (maxTope - cCentro));
    return cCentro + lado * Math.min(Math.max(0, dist), distMax);
  };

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

// ------------------------------------------------------------------ velocidad y giro de un trompo o una salida
/** Parte de la velocidad que le deja la simulación mientras pierde tiempo. */
const RITMO_SIM = 0.4, PASOS = 60;
interface Frenada { ritmo: Float32Array; hueco: Float32Array }
/** Cae entre 0 y `baja`, se queda y remonta desde `sube`. Por término medio va al ritmo de la simulación. */
function tablaFrenada(baja: number, sube: number): Frenada {
  const pozo = (x: number): number => sstep(0, baja, x) * (1 - sstep(sube, 1, x));
  const ritmo = new Float32Array(PASOS + 1), hueco = new Float32Array(PASOS + 1);
  let area = 0;
  for (let i = 0; i < PASOS; i++) area += (pozo(i / PASOS) + pozo((i + 1) / PASOS)) / 2 / PASOS;
  const k = (1 - RITMO_SIM) / area;
  for (let i = 0; i <= PASOS; i++) {
    ritmo[i] = 1 - k * pozo(i / PASOS);
    if (i) hueco[i] = hueco[i - 1] + ((ritmo[i] + ritmo[i - 1]) / 2 - RITMO_SIM) / PASOS;
  }
  return { ritmo, hueco };
}
const FRENADAS = { spin: tablaFrenada(0.3, 0.6), off: tablaFrenada(0.18, 0.8) };

/** Segundos que tarda la simulación en cobrar `perdida` segundos. */
export const duraPerdida = (perdida: number): number => Math.max(0.5, perdida / (1 - RITMO_SIM));

/**
 * La simulación le quita de golpe el 60 % de la velocidad y se la devuelve de golpe. Aquí frena, casi se para y
 * vuelve a acelerar. `ritmo`: parte de su velocidad que lleva; `adelanto`: metros por delante (o por detrás) de donde
 * lo tiene la simulación. Al acabar está en su sitio.
 */
export function marchaPercance(tipo: "spin" | "off", v: number, t: number, dura: number): { ritmo: number; adelanto: number } {
  if (t <= 0 || t >= dura) return { ritmo: 1, adelanto: 0 };
  const x = (t / dura) * PASOS, i = Math.floor(x), f = x - i, { ritmo, hueco } = FRENADAS[tipo];
  return { ritmo: ritmo[i] + (ritmo[i + 1] - ritmo[i]) * f, adelanto: v * dura * (hueco[i] + (hueco[i + 1] - hueco[i]) * f) };
}

/**
 * Un trompo, según `h` (0 a 1, fijo para cada uno). Unos dan la vuelta entera del tirón; otros se quedan mirando hacia
 * atrás y la completan acelerando; a mucha velocidad, alguno da dos. `giro` en radianes, `patina` si las ruedas echan
 * humo, `fuera` de 0 a 1: cuánto se ha ido hacia la escapatoria.
 */
export function trompo(t: number, dura: number, h: number, v: number, lado: number): { giro: number; patina: boolean; fuera: number } {
  const x = clamp(t / dura, 0, 1), sentido = (h * 7) % 1 < 0.7 ? -lado : lado, vuelta = Math.PI * 2 * sentido;
  const fuera = sstep(0.02, 0.32, x) * (1 - sstep(0.62, 1, x));
  if (h < 0.45) { // media vuelta, parado y la otra media con el gas
    return { giro: vuelta * (0.5 * (1 - (1 - clamp(x / 0.3, 0, 1)) ** 2) + 0.5 * sstep(0.52, 0.74, x)), patina: x < 0.3 || (x > 0.52 && x < 0.76), fuera };
  }
  const n = v > 62 && h > 0.8 ? 2 : 1, fin = n === 2 ? 0.46 : 0.38;
  return { giro: vuelta * n * (1 - (1 - clamp(x / fin, 0, 1)) ** 2), patina: x < fin, fuera };
}

// ------------------------------------------------------------------ pasar junto a un coche parado
export interface Obstaculo {
  id: number;
  /** Metro de la vuelta, medio largo y lo que ocupa a lo ancho (m desde el eje, derecha +). */
  s: number;
  medio: number;
  min: number;
  max: number;
  /** Por qué lado se le pasa: 1 derecha. */
  paso: number;
}
/** Lo que un coche se separa del otro al pasar, de centro a borde (m). */
export const AIRE_PASO = 1.4;

/**
 * Lateral (m) de un coche que iría por `l` y tiene un obstáculo a `ds` metros (positivo, delante). Empieza a abrirse
 * `antes` metros antes y vuelve a su línea después de pasarlo; `izq` y `der` son hasta donde cabe.
 */
export function esquiva(l: number, ds: number, o: Obstaculo, izq: number, der: number, antes = 60): number {
  const lejos = Math.abs(ds) - o.medio - 4;
  const peso = 1 - sstep(0, ds > 0 ? antes : 32, lejos);
  if (peso <= 0) return l;
  const meta = o.paso > 0 ? Math.max(l, Math.min(der, o.max + AIRE_PASO)) : Math.min(l, Math.max(izq, o.min - AIRE_PASO));
  return l + (meta - l) * peso;
}
