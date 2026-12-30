// Cuánto tarda cada fase al entrar al paddock 3D en un fin de semana. Se guardan las últimas entradas y se ven en Ajustes:
// es la forma de medirlo en un móvil de verdad.

export const FASES = ["Código", "Escenario", "Personajes", "Shaders", "Primera imagen"] as const;
export type FaseCarga = (typeof FASES)[number];
export interface EntradaPaddock {
  /** Hora del reloj (ms). */
  cuando: number;
  /** Primera entrada desde que se abrió el juego, o vuelta al paddock. */
  primera: boolean;
  calidad: number;
  /** Se había montado, entero o en parte, mientras estabas en el menú. */
  previo?: boolean;
  /** Duración de cada fase (ms), en el orden de FASES. */
  fases: number[];
}

const CLAVE = "muro-tiempos-paddock", MAX = 6;
let enCurso: { marcas: number[]; previo?: boolean } | null = null;
let entradas = 0;

const descarta = () => { enCurso = null; document.removeEventListener("visibilitychange", descarta); };

/** Empieza a contar. Con la pestaña oculta el navegador frena la carga: esa medida no vale y se descarta. */
export function empiezaCarga() {
  descarta();
  if (document.hidden) return;
  enCurso = { marcas: [performance.now()] };
  document.addEventListener("visibilitychange", descarta);
}

/** Lo que se abre ya venía montado del menú. */
export function cargaPrevia() { if (enCurso) enCurso.previo = true; }

/** Termina una fase, en el orden de FASES. Sin una carga en curso no hace nada. */
export function acabaFase(fase: FaseCarga, calidad = 0) {
  if (!enCurso || FASES[enCurso.marcas.length - 1] !== fase) return;
  const { marcas, previo } = enCurso;
  marcas.push(performance.now());
  if (marcas.length <= FASES.length) return;
  descarta();
  const nueva: EntradaPaddock = { cuando: Date.now(), primera: entradas++ === 0, calidad, ...(previo ? { previo } : {}), fases: FASES.map((_, i) => Math.round(marcas[i + 1] - marcas[i])) };
  try { localStorage.setItem(CLAVE, JSON.stringify([nueva, ...tiemposPaddock()].slice(0, MAX))); } catch { /* sin sitio: se pierde la medida */ }
}

export function tiemposPaddock(): EntradaPaddock[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(l) ? l.filter((e) => Array.isArray(e?.fases) && e.fases.length === FASES.length) : [];
  } catch { return []; }
}

const seg = (ms: number) => (ms / 1000).toFixed(1).replace(".", ",");
/** Una entrada en texto: «Primera entrada · 4,2 s · calidad 2» y el reparto por fases. */
export function resumenEntrada(e: EntradaPaddock): [titulo: string, detalle: string] {
  return [
    `${e.primera ? "Primera entrada" : "Vuelta al paddock"} · ${seg(e.fases.reduce((a, b) => a + b, 0))} s · calidad ${e.calidad}${e.previo ? " · montado desde el menú" : ""}`,
    FASES.map((f, i) => `${f} ${seg(e.fases[i])}`).join(" · "),
  ];
}
