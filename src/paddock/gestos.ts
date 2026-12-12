// Gestos de los personajes del paddock: qué clip toca según lo que llevan en las manos (los clips de
// sujetar el paraguas, el micro o la cámara se hacen en Blender, scripts/blender/gestos.py), la boca al
// hablar y los cabeceos. Todo es determinista con el reloj de la escena y la semilla de cada persona.

const hash = (n: number) => {
  let x = Math.imul(n | 0, 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};

/**
 * Apertura de la boca (0 cerrada, 1 abierta del todo) de alguien que habla: sílabas de 0,18-0,26 s con
 * intensidad distinta, alguna sílaba muda y pausas entre frases. La misma semilla da el mismo ritmo.
 */
export function aperturaBoca(t: number, semilla: number): number {
  const s = (semilla % 997) * 0.731;
  // Frases de unos 2,4 s; una de cada cinco es silencio (respira o deja hablar al otro).
  const frase = Math.floor(t / 2.4 + s);
  if (hash(frase * 7 + 3) < 0.2) return 0;
  const ritmo = 4.1 + hash(semilla + 11) * 1.4;
  const x = t * ritmo + s * 3;
  const i = Math.floor(x);
  const f = x - i;
  const fuerza = hash(i * 13 + semilla);
  if (fuerza < 0.12) return 0;
  // Fin de frase: las dos últimas sílabas se apagan.
  const enFrase = (t / 2.4 + s) % 1;
  const final = enFrase > 0.86 ? 1 - (enFrase - 0.86) / 0.14 : 1;
  return Math.pow(Math.sin(Math.PI * f), 1.4) * (0.35 + 0.65 * fuerza) * final;
}

/** Cabeceo pequeño que acompaña a las sílabas con más fuerza (en radianes, positivo hacia abajo). */
export function golpeHabla(t: number, semilla: number): number {
  const x = t * 1.7 + (semilla % 89) * 0.41;
  const i = Math.floor(x);
  const f = x - i;
  return hash(i * 5 + semilla) > 0.55 ? 0.05 * Math.sin(Math.PI * f) ** 2 : 0;
}

/** Quien escucha asiente de vez en cuando (radianes). */
export function asentirEscucha(t: number, semilla: number): number {
  const x = t / 3.1 + (semilla % 53) * 0.27;
  const i = Math.floor(x);
  const f = (x - i) * 3.1;
  if (hash(i * 3 + semilla) < 0.45 || f > 0.9) return 0;
  return 0.09 * Math.sin((f / 0.9) * Math.PI * 2) * Math.sin((f / 0.9) * Math.PI);
}

// ---------------------------------------------------------------- clips de gestos (scripts/blender/gestos.py)

/** Clips hechos en Blender que sustituyen a los básicos según lo que lleva o hace cada persona. */
export type ClipGesto =
  | "paraguas_parado" | "paraguas_andar" | "paraguas_andar_formal"
  | "micro_parado" | "micro_entrevista" | "camara_tv" | "camara_tv_andar"
  | "foto_parado" | "foto_disparar" | "hablar_explica" | "hablar_enfatico"
  | "brazos_cruzados" | "manos_atras" | "movil_llamada" | "mirar_movil";

export interface ContextoGesto {
  rol?: string;
  semilla: number;
  /** Segundos de escena (los cambios de postura van por tramos de este reloj). */
  tiempo: number;
  paraguas: boolean;
  /** Periodista con micro de mano. */
  micro: boolean;
  /** Periodista con la cámara de TV al hombro. */
  camarografo: boolean;
  /** Lo que lleva en la mano derecha (móvil, café, tableta, carpeta). */
  objeto: string | null;
  /** Habla con el avatar (encuentro abierto). */
  charlando: boolean;
}

const MARCHA = new Set(["andar", "andar_formal", "trotar"]);

/** Tramo de `dur` segundos del reloj, desfasado por persona, y un número 0-1 estable para ese tramo. */
function tramo(c: ContextoGesto, dur: number, sal: number) {
  const x = c.tiempo / dur + hash(c.semilla * 31 + sal) * 7;
  const i = Math.floor(x);
  return { i, azar: hash(i * 977 + c.semilla * 13 + sal) };
}

/**
 * Clip real para la animación pedida. Lo que se lleva en las manos manda (paraguas, cámaras, micro); si las
 * manos están libres, quien espera de pie cambia de postura cada pocos segundos y quien habla gesticula.
 * `hay` dice si el clip está cargado: sin los gestos de Blender se queda el clip básico.
 */
export function varianteClip(anim: string, c: ContextoGesto, hay: (clip: string) => boolean): string {
  const elige = (clip: string) => (hay(clip) ? clip : anim);
  const quieto = anim === "parado" || anim === "hablar";
  if (c.camarografo) {
    if (quieto) return elige("camara_tv");
    if (MARCHA.has(anim)) return elige("camara_tv_andar");
    return anim;
  }
  if (c.paraguas) {
    if (quieto) return elige("paraguas_parado");
    if (anim === "andar_formal") return elige("paraguas_andar_formal");
    if (MARCHA.has(anim)) return elige("paraguas_andar");
    return anim;
  }
  if (c.rol === "fotografo" && quieto) {
    // Tramos de 5 s (lo que dura el disparo): dos de cada cinco levanta la cámara y dispara.
    return tramo(c, 5, 1).azar < 0.4 ? elige("foto_disparar") : elige("foto_parado");
  }
  if (c.micro && quieto) return elige(anim === "hablar" || c.charlando ? "micro_entrevista" : "micro_parado");
  if (anim === "hablar") {
    if (c.objeto && c.objeto !== "movil") return anim;
    const { azar } = tramo(c, 2.93 * 2, 2);
    return azar < 0.34 ? anim : azar < 0.7 ? elige("hablar_explica") : elige("hablar_enfatico");
  }
  if (anim === "parado" && !c.charlando) {
    const { azar } = tramo(c, 9, 3);
    if (c.objeto === "movil") return azar < 0.35 ? elige("mirar_movil") : azar < 0.6 ? elige("movil_llamada") : anim;
    if (c.objeto) return anim;
    const formal = c.rol === "jefe" || c.rol === "fia" || c.rol === "comisario" || c.rol === "vip";
    if (azar < 0.5) return anim;
    if (formal) return azar < 0.8 ? elige("manos_atras") : elige("brazos_cruzados");
    return azar < 0.8 ? elige("brazos_cruzados") : elige("manos_atras");
  }
  return anim;
}

const suave = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Morph «boca» de las cabezas con fotografía (en milímetros, cara hacia +Z): baja la mandíbula y el labio
 * de abajo por debajo de la comisura `labioY`. Devuelve el desplazamiento en metros [dx, dy, dz].
 */
export function bajaMandibula(x: number, y: number, z: number, labioY: number): [number, number, number] {
  const w = suave(z, 40, 80) * (1 - suave(Math.abs(x), 26, 46)) * (1 - suave(y, labioY - 2.5, labioY + 1)) * suave(y, -30, -6);
  return [0, -0.0085 * w, -0.001 * w];
}
