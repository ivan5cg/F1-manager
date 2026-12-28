// Descargas del 3D que no se rinden a la primera. Un fallo suelto de la red (un túnel, cambiar de wifi a datos, abrir el
// juego mientras se publica una versión) dejaba los modelos de repuesto hasta recargar la página.

/** Lo que se espera antes de cada reintento (ms). */
const ESPERAS = [500, 2000, 5000];

/** El servidor ha contestado que ese fichero no existe: insistir no sirve. */
const noExiste = (e: unknown) => {
  const s = (e as { response?: { status?: number } })?.response?.status;
  return s !== undefined && s >= 400 && s < 500 && s !== 408 && s !== 429;
};

/** Repite `f` si falla. Sin conexión no espera: lo que haya en la caché ya habría contestado. */
export async function conReintentos<T>(f: () => Promise<T>, esperas: readonly number[] = ESPERAS): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await f(); } catch (e) {
      if (i >= esperas.length || noExiste(e) || (typeof navigator !== "undefined" && navigator.onLine === false)) throw e;
      await new Promise((r) => setTimeout(r, esperas[i]));
    }
  }
}

/** Un JSON con reintentos. null si no existe o no hay forma de bajarlo. */
export const jsonConReintentos = <T = any>(url: string, init?: RequestInit): Promise<T | null> =>
  conReintentos(async () => {
    const r = await fetch(url, init);
    if (!r.ok) throw Object.assign(new Error(`${url}: ${r.status}`), { response: r });
    return r.json() as Promise<T>;
  }).catch(() => null);
