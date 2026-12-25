// Qué personajes salen en el paddock: los nuevos (v2). Los antiguos quedan de respaldo si no se pueden cargar, y se
// pueden pedir en un dispositivo con ?gente=antigua (se recuerda; ?gente=nueva lo deshace).
const CLAVE = "muro-gente";

/** Guarda lo que pida la URL. Se llama al arrancar, antes de que nadie cambie la dirección. */
export function recuerdaGente() {
  const pide = new URLSearchParams(location.search).get("gente");
  try { if (pide === "nueva" || pide === "antigua") localStorage.setItem(CLAVE, pide); } catch { /* sin almacenamiento */ }
}

export function genteNueva(): boolean {
  let elegida = new URLSearchParams(globalThis.location?.search).get("gente");
  try { elegida ??= localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
  return elegida !== "antigua";
}
