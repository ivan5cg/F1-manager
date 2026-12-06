// Una sola pestaña juega a la vez.
//
// Cada pestaña carga las partidas a memoria al arrancar (store.ts) y escribe sin mirar a las demás: con dos
// abiertas, la que se quedó atrás pisaría lo que se ha jugado en la otra. Para evitarlo, la pestaña que juega
// tiene un candado del navegador (Web Locks). Si se abre otra, esa pregunta antes de cargar nada; si el jugador
// dice «Jugar aquí», le quita el candado a la primera, que deja de guardar y pasa a la misma pantalla de aviso.
// Sin Web Locks (navegadores antiguos), todo sigue como antes.

const LOCK = "muro-partida";

/** La pestaña perdió el candado: ya no guarda nada (store.ts lo mira antes de cada escritura). */
let blocked = false;
export const tabBlocked = () => blocked;

type Locks = { request: (name: string, opts: { ifAvailable?: boolean; steal?: boolean }, cb: (lock: unknown) => Promise<void>) => Promise<void> };
const locks = (): Locks | null => (typeof navigator !== "undefined" && (navigator as Navigator & { locks?: Locks }).locks) || null;

/**
 * Pide el candado y lo guarda mientras viva la pestaña. true si lo tiene; false si otra pestaña lo tiene.
 * Si después otra pestaña se lo quita, esta deja de guardar y enseña el aviso.
 */
function hold(steal: boolean): Promise<boolean> {
  const l = locks()!;
  return new Promise((resolve) => {
    l.request(LOCK, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(false); return Promise.resolve(); }
      resolve(true);
      return new Promise<void>(() => { /* se guarda hasta cerrar la pestaña */ });
    }).catch(() => lost()); // otra pestaña lo ha robado (AbortError)
  });
}

/** Otra pestaña ha pasado a jugar: esta deja de guardar y se recarga en la pantalla de aviso. */
function lost() {
  blocked = true;
  location.reload();
}

/**
 * Antes de cargar las partidas: si otra pestaña está jugando, se avisa y se espera a que el jugador decida.
 * Se resuelve cuando esta pestaña puede jugar.
 */
export async function claimTab(): Promise<void> {
  if (!locks()) return;
  try {
    if (await hold(false)) return;
  } catch {
    return; // el navegador no deja usar candados (p. ej. un iframe sin permiso): como antes
  }
  await new Promise<void>((resolve) => {
    const app = document.getElementById("app")!;
    app.innerHTML = `<div class="tab-otra">
      <div class="tab-otra-c">
        <b class="up">El juego está abierto en otra pestaña</b>
        <p>Solo puede jugar una pestaña a la vez: si las dos guardaran, una pisaría la partida de la otra.</p>
        <p class="dim small">Si juegas aquí, la otra pestaña deja de guardar y se queda en este aviso.</p>
        <button class="red big-cta" id="tab-aqui">Jugar aquí</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("#tab-aqui")!.onclick = async (ev) => {
      (ev.currentTarget as HTMLButtonElement).disabled = true;
      await hold(true);
      // la otra pestaña puede tener escrituras en camino: un momento antes de leer las partidas
      await new Promise((r) => setTimeout(r, 300));
      app.innerHTML = "";
      resolve();
    };
  });
}
