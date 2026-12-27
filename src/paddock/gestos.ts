// Gestos de los personajes del paddock: qué clip toca según lo que llevan en las manos (los clips de
// sujetar el paraguas, el micro o la cámara se hacen en Blender, scripts/blender/gestos.py), la boca al
// hablar y los cabeceos. Todo es determinista con el reloj de la escena y la semilla de cada persona.

import type { TonoPartida } from "./partida";
import { gestoSuelto } from "./reacciones";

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
  return (0.045 + 0.024 * hash(i + semilla)) * Math.sin(Math.PI * (f / 0.9) ** 0.75) ** 2;
}

// ---------------------------------------------------------------- clips de gestos (scripts/blender/gestos.py)

/** Clips hechos en Blender que sustituyen a los básicos según lo que lleva o hace cada persona. */
export type ClipGesto =
  | "paraguas_parado" | "paraguas_andar" | "paraguas_andar_formal"
  | "micro_parado" | "micro_entrevista" | "camara_tv" | "camara_tv_andar"
  | "foto_parado" | "foto_disparar" | "hablar_explica" | "hablar_enfatico"
  | "brazos_cruzados" | "manos_atras" | "movil_llamada" | "mirar_movil"
  | "micro_andar" | "foto_andar" | "puno" | "celebrar" | "abatido" | "manos_cabeza";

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
  /** Cómo están los de tu equipo tras el último resultado (reacciones.ts). */
  animo?: TonoPartida;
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
  if (MARCHA.has(anim) && (c.micro || c.rol === "fotografo")) return elige(c.micro ? "micro_andar" : "foto_andar");
  // Solo tiende el micro a alguien: sin nadie delante, espera con él en la mano
  if (c.micro && quieto) return elige(c.charlando ? "micro_entrevista" : "micro_parado");
  if (anim === "hablar") {
    if (c.objeto && c.objeto !== "movil") return anim;
    const { azar } = tramo(c, 2.93 * 2, 2);
    return azar < 0.34 ? anim : azar < 0.7 ? elige("hablar_explica") : elige("hablar_enfatico");
  }
  if (anim === "parado" && !c.charlando) {
    const { azar } = tramo(c, 9, 3);
    const suelto = c.animo && !c.objeto ? gestoSuelto(c.animo, tramo(c, 6, 5).azar, tramo(c, 6, 6).azar) : null;
    if (suelto && hay(suelto)) return suelto;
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

// ---------------------------------------------------------------- conversaciones

/** Duración de un turno de palabra en un corrillo (s). */
export const TURNO_CORRILLO = 3.6;

/**
 * Turnos de palabra de un corrillo de `n` personas: quién habla ahora (`habla`) y a quién mira mientras
 * (`mira`, cambia a mitad de turno si hay más de un oyente). Todos los miembros comparten el mismo reloj,
 * así que solo habla uno a la vez y nunca repite turno seguido. Con menos de dos personas no habla nadie.
 */
export function turnoCorrillo(t: number, corrillo: number, n: number): { habla: number; mira: number } {
  if (n < 2) return { habla: -1, mira: -1 };
  const x = t / TURNO_CORRILLO + hash(corrillo * 41 + 5) * 9;
  const i = Math.floor(x);
  // Por bloques de n turnos: en cada bloque hablan todos una vez, en un orden barajado por bloque; si el
  // primero del bloque es el último del anterior, se cambia por el segundo (nunca repite seguido). Entre dos, se alternan.
  const orden = (b: number) => {
    const o = Array.from({ length: n }, (_, k) => k);
    for (let k = n - 1; k > 0; k--) {
      const j = Math.floor(hash(b * 7919 + k * 131 + corrillo * 31) * (k + 1));
      [o[k], o[j]] = [o[j], o[k]];
    }
    return o;
  };
  let habla = (i + corrillo) % 2;
  if (n > 2) {
    const b = Math.floor(i / n);
    const o = orden(b);
    if (o[0] === orden(b - 1)[n - 1]) [o[0], o[1]] = [o[1], o[0]];
    habla = o[i - b * n];
  }
  const mitad = x - i < 0.5 ? 0 : 1;
  const salto = 1 + Math.floor(hash(i * 13 + mitad * 3 + corrillo) * (n - 1));
  return { habla, mira: (habla + salto) % n };
}

/** Al perder de vista al interlocutor, tanto ojos como cabeza vuelven al frente. */
export function atencionLateral(angulo: number): number {
  const a = Math.abs(Math.atan2(Math.sin(angulo), Math.cos(angulo)));
  const t = Math.max(0, Math.min(1, (a - 1.35) / 0.85));
  return 1 - t * t * (3 - 2 * t);
}

/** Los ojos cubren los primeros grados y el cuello se acerca suavemente a su límite de 35°. */
export function giroCabeza(angulo: number): number {
  const a = Math.atan2(Math.sin(angulo), Math.cos(angulo));
  return 0.61 * Math.tanh(1.15 * a) * atencionLateral(a);
}

/** Momentos del clip foto_disparar (fracción de su duración) en que salta el flash. */
const DISPAROS = [0.3, 0.4, 0.62, 0.74];

/** Intensidad del flash (0-1) del clip foto_disparar en el segundo `t` de un clip de `dur` segundos. */
export function destelloFlash(t: number, dur: number): number {
  if (!(dur > 0)) return 0;
  const f = ((t % dur) + dur) % dur;
  let v = 0;
  for (const d of DISPAROS) {
    const dt = f - d * dur;
    if (dt >= 0 && dt < 0.09) v = Math.max(v, 1 - dt / 0.09);
  }
  return v;
}

/**
 * Posición de los ojos (morph «mirar», de −1 a 1) para mirar algo que queda `resto` rad a un lado de donde apunta
 * la cabeza: los ojos llegan antes que la cabeza y cubren lo que a esta le falta girar (hasta unos 0,42 rad).
 */
export function giroOjos(resto: number): number {
  const a = Math.atan2(Math.sin(resto), Math.cos(resto));
  return Math.max(-1, Math.min(1, a / 0.42));
}

/** Vistazos sueltos de quien no mira a nadie: cada 1,6-2,6 s los ojos se van un poco a un lado o vuelven al centro. */
export function ojeada(t: number, semilla: number): number {
  const dur = 1.6 + hash(semilla * 3 + 1) * 1.0;
  const i = Math.floor(t / dur + hash(semilla + 77) * 5);
  const h = hash(i * 211 + semilla * 17);
  if (h < 0.55) return 0;
  return (hash(i * 97 + semilla) - 0.5) * 0.8;
}
