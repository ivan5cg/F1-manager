import type { WeekendInfo, WeekendState } from "../../sim/weekendInfo";
import type { SessionKind } from "../../sim/sessionMeta";
import type { Prefs } from "../store";
import { precargarPiezas } from "../precarga3d";
import { pideTramos } from "./reconstruidos";

type Mapa = ReturnType<typeof import("../map3d").createMap3d>;
interface Reserva {
  st: WeekendState;
  tipo: SessionKind;
  ajustes: string;
  solicitada: boolean;
  carga?: Promise<Mapa | null>;
  mapa?: Mapa;
  fase?: (texto: string) => void;
}

// Un único propietario del contexto. Al entregarlo pasa a ser responsabilidad
// de sessionView. Nunca se conserva una escena por circuito o por sesión.
let reserva: Reserva | undefined;

function ajustes(st: WeekendState, p: Prefs) {
  return JSON.stringify([p.calidad3d, !!p.hd3d, !!p.rendimiento3d, pideTramos(st.circuitId)]);
}

export function cancelarPrecargaSesion() {
  const anterior = reserva;
  reserva = undefined;
  anterior?.mapa?.dispose();
}

/** Deja libre el procesador para abrir el paddock: un montaje a medias se abandona y uno terminado se conserva. */
export function cederAlPaddock() {
  if (reserva && !reserva.mapa) cancelarPrecargaSesion();
}

export function prepararSesion3d(wk: WeekendInfo, tipo: SessionKind, p: Prefs) {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  const clave = ajustes(wk.st, p);
  if (!p.mapa3d || nav.connection?.saveData || (nav.deviceMemory ?? Infinity) <= 2) {
    cancelarPrecargaSesion();
    return;
  }
  if (reserva?.st === wk.st && reserva.tipo === tipo && reserva.ajustes === clave) return;
  cancelarPrecargaSesion();
  const r: Reserva = { st: wk.st, tipo, ajustes: clave, solicitada: false };
  reserva = r;
  const empezar = () => {
    if (reserva !== r) return;
    if (document.hidden) {
      document.addEventListener("visibilitychange", empezar, { once: true });
      return;
    }
    r.carga = montar(r, wk, p).catch(() => {
      // Si falla la preparación, la sesión conserva el arranque normal.
      if (reserva === r) cancelarPrecargaSesion();
      return null;
    });
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(empezar, { timeout: 500 });
  else setTimeout(empezar, 80);
}

async function montar(r: Reserva, wk: WeekendInfo, p: Prefs) {
  const cancelada = () => reserva !== r;
  void precargarPiezas("kit");
  void import("../sessionView").catch(() => {});
  const [mod, { Weekend }] = await Promise.all([import("../map3d"), import("../../sim/weekend")]);
  if (cancelada()) return null;
  const env = await mod.loadTrackEnv(wk.st.circuitId);
  if (cancelada()) return null;
  // La simulación de verdad se crea al entrar, con las decisiones que se
  // hayan tomado entretanto. No tocar los juegos de neumáticos ni el reglaje.
  const copia = new Weekend(structuredClone(wk.st), wk.track, structuredClone(wk.teams), wk.playerTeam);
  const sess = copia.build(r.tipo);
  const canvas = document.createElement("canvas");
  if (import.meta.env.DEV) window.dispatchEvent(new CustomEvent("mapa3d-montando", { detail: canvas }));
  const mapa = await mod.crearMapaPorTandas({
    canvas, labels: document.createElement("div"),
    // Un dibujo pequeño basta para compilar y subir las mallas. No hay bucle
    // de animación ni búferes de pantalla completa mientras se ve el paddock.
    box: { clientWidth: 240, clientHeight: 140 }, sess, env,
    quality: p.calidad3d, hd: !!p.hd3d, medirGpu: !!p.rendimiento3d,
    mine: () => sess.cars.filter(c => c.player), selId: () => null,
    alpha: () => 1, paused: () => true, speed: () => 1,
    enPaddock: () => !r.solicitada, fase: (texto: string) => r.fase?.(texto),
    onContextLost: () => { if (!cancelada()) cancelarPrecargaSesion(); },
  }, cancelada);
  if (!mapa) return null;
  if (cancelada()) { mapa.dispose(); return null; }
  r.mapa = mapa;
  r.fase?.("Ajustando la iluminación");
  await mapa.warmUp();
  if (!cancelada() && import.meta.env.DEV) window.dispatchEvent(new Event("mapa3d-preparado"));
  return cancelada() ? null : mapa;
}

export async function tomarPrecargaSesion(st: WeekendState, tipo: SessionKind, p: Prefs, fase: (texto: string) => void) {
  const r = reserva;
  if (!r?.carga || r.st !== st || r.tipo !== tipo || r.ajustes !== ajustes(st, p)) {
    cancelarPrecargaSesion();
    return null;
  }
  r.solicitada = true;
  r.fase = fase;
  const mapa = await r.carga;
  if (reserva !== r) return null;
  reserva = undefined;
  return mapa;
}
