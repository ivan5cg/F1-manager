// Jugabilidad del paddock · J1: los encuentros vienen a buscarte (PLAN-PADDOCK-JUGABILIDAD.md, punto 4).
// Director puro y determinista, sin DOM ni Three.js: decide quién sale a buscarte y cuándo, cuándo te llama,
// cuándo te para (se abre el diálogo), cuánto insiste si le dices «Ahora no» o te alejas y cuándo se va.
// La escena solo le da la distancia entre cada NPC y el avatar, y si el juego está en pausa (menú abierto,
// interior, transición). Nunca hay dos personas buscándote a la vez.

/** Fases de un abordaje. «cola»: aún no sale; «busca»: viene andando; «llama»: te ha llamado a voces;
 *  «aborda»: te ha parado y el diálogo está abierto; «insiste»: le has dado largas y te sigue;
 *  «atendido» y «perdido» son finales. */
export type FaseAbordaje = "cola" | "busca" | "llama" | "aborda" | "insiste" | "atendido" | "perdido";

export interface EventoAbordaje {
  tipo: "sale" | "llama" | "aborda" | "insiste" | "perdido";
  id: string;
}

/** Distancias (m) y tiempos (s) del abordaje. */
export const ABORDAJE = {
  /** A esta distancia te llama por tu nombre. */
  distLlamar: 8,
  /** A esta distancia te para y se abre el diálogo. */
  distAbordar: 2.2,
  /** Si al acabar de insistir estás más lejos que esto, se va. */
  distPerder: 6,
  /** Lo que insiste tras llamarte o tras un «Ahora no». */
  tInsistir: 10,
  /** Espera antes del primer abordaje del momento. */
  esperaPrimero: 3,
  /** Hueco entre un abordaje y el siguiente: entre min y max según la semilla. */
  huecoMin: 20,
  huecoMax: 40,
  /** «Ahora no» que aguanta antes de irse. */
  maxAplazamientos: 1,
} as const;

interface EstadoUno {
  fase: FaseAbordaje;
  t: number;
  aplazamientos: number;
}

export interface DirectorAbordajes {
  readonly orden: string[];
  readonly estados: Map<string, EstadoUno>;
  espera: number;
  semilla: number;
  terminados: number;
}

/** Entorno de cada paso: distancia NPC-avatar (null si el NPC no está en escena) y si el juego está en pausa. */
export interface EntornoAbordaje {
  distancia: (id: string) => number | null;
  pausado: boolean;
}

function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Hueco determinista entre abordajes (s). */
export function huecoEntreAbordajes(semilla: number, indice: number): number {
  return ABORDAJE.huecoMin + (ABORDAJE.huecoMax - ABORDAJE.huecoMin) * hash(semilla * 31 + indice * 7919);
}

/** Crea el director con los encuentros que van a salir a buscarte, en el orden en que saldrán. */
export function crearDirector(ids: string[], semilla: number): DirectorAbordajes {
  const estados = new Map<string, EstadoUno>();
  for (const id of ids) estados.set(id, { fase: "cola", t: 0, aplazamientos: 0 });
  return { orden: [...ids], estados, espera: ABORDAJE.esperaPrimero, semilla, terminados: 0 };
}

export function faseDe(dir: DirectorAbordajes, id: string): FaseAbordaje | undefined {
  return dir.estados.get(id)?.fase;
}

/** El abordaje en marcha (busca, llama, aborda o insiste), si lo hay. */
export function abordajeActivo(dir: DirectorAbordajes): string | null {
  for (const id of dir.orden) {
    const f = dir.estados.get(id)!.fase;
    if (f === "busca" || f === "llama" || f === "aborda" || f === "insiste") return id;
  }
  return null;
}

/** Cuántos quedan por resolver (en marcha o en cola). */
export function pendientes(dir: DirectorAbordajes): number {
  let n = 0;
  for (const e of dir.estados.values()) if (e.fase !== "atendido" && e.fase !== "perdido") n++;
  return n;
}

function cerrar(dir: DirectorAbordajes, e: EstadoUno, fase: "atendido" | "perdido") {
  e.fase = fase;
  e.t = 0;
  dir.espera = huecoEntreAbordajes(dir.semilla, dir.terminados);
  dir.terminados++;
}

/** Avanza el director `dt` segundos. Devuelve los eventos para la escena y la interfaz. */
export function pasoDirector(dir: DirectorAbordajes, dt: number, entorno: EntornoAbordaje): EventoAbordaje[] {
  const ev: EventoAbordaje[] = [];
  if (entorno.pausado || dt <= 0) return ev;
  const id = abordajeActivo(dir);
  if (!id) {
    dir.espera -= dt;
    if (dir.espera > 0) return ev;
    const sig = dir.orden.find((x) => dir.estados.get(x)!.fase === "cola");
    if (sig) {
      const e = dir.estados.get(sig)!;
      e.fase = "busca";
      e.t = 0;
      ev.push({ tipo: "sale", id: sig });
    }
    return ev;
  }
  const e = dir.estados.get(id)!;
  const d = entorno.distancia(id);
  e.t += dt;
  switch (e.fase) {
    case "busca":
      if (d !== null && d <= ABORDAJE.distLlamar) {
        e.fase = "llama";
        e.t = 0;
        ev.push({ tipo: "llama", id });
        if (d <= ABORDAJE.distAbordar) {
          e.fase = "aborda";
          ev.push({ tipo: "aborda", id });
        }
      }
      break;
    case "llama":
      if (d !== null && d <= ABORDAJE.distAbordar) {
        e.fase = "aborda";
        e.t = 0;
        ev.push({ tipo: "aborda", id });
      } else if (e.t >= ABORDAJE.tInsistir && (d === null || d > ABORDAJE.distPerder)) {
        cerrar(dir, e, "perdido");
        ev.push({ tipo: "perdido", id });
      }
      break;
    case "insiste":
      if (e.t >= ABORDAJE.tInsistir) {
        if (d === null || d > ABORDAJE.distPerder) {
          cerrar(dir, e, "perdido");
          ev.push({ tipo: "perdido", id });
        } else {
          e.fase = "aborda";
          e.t = 0;
          ev.push({ tipo: "aborda", id });
        }
      }
      break;
    case "aborda":
      // Espera a que el jugador conteste (atendido) o diga «Ahora no».
      break;
  }
  return ev;
}

/** El jugador abre a mano el diálogo de un encuentro (tocando su burbuja o el contador): pasa a «aborda». */
export function abordarYa(dir: DirectorAbordajes, id: string): boolean {
  const e = dir.estados.get(id);
  if (!e || e.fase === "atendido" || e.fase === "perdido") return false;
  const activo = abordajeActivo(dir);
  if (activo && activo !== id) {
    // El que estaba en marcha vuelve a la cola, sin perder nada.
    const a = dir.estados.get(activo)!;
    if (a.fase !== "aborda") {
      a.fase = "cola";
      a.t = 0;
    }
  }
  e.fase = "aborda";
  e.t = 0;
  return true;
}

/** «Ahora no»: insiste un rato o, si ya le diste largas antes, se va. Devuelve true si se ha perdido. */
export function ahoraNo(dir: DirectorAbordajes, id: string): boolean {
  const e = dir.estados.get(id);
  if (!e || e.fase === "atendido" || e.fase === "perdido") return false;
  if (e.aplazamientos >= ABORDAJE.maxAplazamientos) {
    cerrar(dir, e, "perdido");
    return true;
  }
  e.aplazamientos++;
  e.fase = "insiste";
  e.t = 0;
  return false;
}

/** El jugador ha contestado (o ignorado a propósito) el encuentro. */
export function marcarAtendido(dir: DirectorAbordajes, id: string): void {
  const e = dir.estados.get(id);
  if (!e || e.fase === "atendido" || e.fase === "perdido") return;
  cerrar(dir, e, "atendido");
}
