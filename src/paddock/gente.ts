// Qué personajes salen en el paddock. Los nuevos (v2) no han llegado nunca a la web publicada y falta medirlos en
// móviles, así que allí siguen los antiguos salvo en el dispositivo que los pida: ?gente=nueva los enciende y
// ?gente=antigua los apaga (se recuerda). En desarrollo salen los nuevos.
const CLAVE = "muro-gente";

/** Guarda lo que pida la URL. Se llama al arrancar, antes de que nadie cambie la dirección. */
export function recuerdaGente() {
  const pide = new URLSearchParams(location.search).get("gente");
  try { if (pide === "nueva" || pide === "antigua") localStorage.setItem(CLAVE, pide); } catch { /* sin almacenamiento */ }
}

export function genteNueva(): boolean {
  let elegida = new URLSearchParams(globalThis.location?.search).get("gente");
  try { elegida ??= localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
  return elegida === "nueva" || (elegida !== "antigua" && !!import.meta.env?.DEV);
}
