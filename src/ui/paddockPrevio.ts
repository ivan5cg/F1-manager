// El paddock 3D se monta mientras estás en el menú o viendo los resultados, para que al pulsar ya esté.
// Se calcula sobre una copia de la partida lo que se va a ver y, al entrar, solo se usa si coincide con lo de verdad:
// si has cambiado algo entre medias, se tira y se carga como siempre. Nunca hay más de uno.
import { hayWebGL2 } from "./common";
import { loadPrefs } from "./store";
import type { DatosPaddock, PaddockPrevio } from "../paddock/prueba";

interface Reserva { clave: string; boton: HTMLElement; vivo: boolean; previo?: PaddockPrevio | null; vigia: number }
let reserva: Reserva | null = null;
let pedido = 0;

/** Lo que decide cómo es el paddock. El medidor de rendimiento cambia los botones de la pantalla. */
export const claveDe = (d: DatosPaddock) => JSON.stringify([d, !!loadPrefs().rendimiento3d]);

export function soltarPaddockPrevio() {
  pedido++;
  const r = reserva;
  reserva = null;
  if (!r) return;
  r.vivo = false;
  window.clearInterval(r.vigia);
  r.previo?.soltar();
}

/**
 * Monta el paddock mientras `boton` (el que lleva a él) siga en pantalla. `calcula` da lo que se va a ver, o null si
 * no se va a entrar directamente. Llamarla otra vez con lo mismo conserva lo que ya hay.
 */
export function montarPaddockPrevio(boton: HTMLElement, calcula: () => DatosPaddock | null) {
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.deviceMemory ?? Infinity) <= 2 || (loadPrefs().paddock ?? "3d") !== "3d" || !hayWebGL2()) return;
  const mio = ++pedido;
  if (reserva) reserva.boton = boton;
  const empezar = () => {
    if (mio !== pedido || !boton.isConnected) return;
    if (document.hidden) { document.addEventListener("visibilitychange", empezar, { once: true }); return; }
    let datos: DatosPaddock | null = null;
    try { datos = calcula(); } catch (e) { console.warn("Paddock: no se puede adelantar", e); }
    if (!datos) { soltarPaddockPrevio(); return; }
    const clave = claveDe(datos);
    if (reserva?.clave === clave) return;
    soltarPaddockPrevio();
    const r: Reserva = { clave, boton, vivo: true, vigia: 0 };
    reserva = r;
    // al salir a otra pantalla deja de hacer falta: se libera la memoria
    r.vigia = window.setInterval(() => { if (reserva === r && !r.boton.isConnected) soltarPaddockPrevio(); }, 1000);
    void import("../paddock/prueba").then((m) => m.prepararPaddock(datos, () => r.vivo)).then((previo) => {
      if (!r.vivo) { previo?.soltar(); return; }
      r.previo = previo;
    }).catch((e) => { console.warn("Paddock: no se ha podido adelantar", e); if (reserva === r) soltarPaddockPrevio(); });
  };
  // Un respiro: en el gran premio suelto cada opción que tocas cambia el paddock
  window.setTimeout(() => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(empezar, { timeout: 1500 });
    else empezar();
  }, 700);
}

/** El paddock ya montado, si es justo el que se va a abrir. Quien lo toma se encarga de soltarlo. */
export function tomarPaddockPrevio(datos: DatosPaddock): PaddockPrevio | null {
  const r = reserva;
  if (!r?.previo || r.clave !== claveDe(datos)) { soltarPaddockPrevio(); return null; }
  pedido++;
  reserva = null;
  window.clearInterval(r.vigia);
  return r.previo;
}
