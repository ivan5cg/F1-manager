import { hashNombre } from "./jefes";
import type { OpcionesPersonaje } from "./personajes";

const aspectos = new Map<string, Partial<OpcionesPersonaje>>([
  ["Albert Fábrega", { piel: "#e3b28b", peloColor: "#51483f", barba: true }],
  ["Antonio Lobato", { piel: "#d59e76", peloColor: "#48382e", pelo: "ninguno" }],
  ["Carlos Miquel", { piel: "#f2c9a5", peloColor: "#554940", gafas: "vista", complexion: "ancha" }],
  ["Marc Gené", { piel: "#dfad87", peloColor: "#302522", barba: true }],
  ["Pedro de la Rosa", { piel: "#e3b28b", peloColor: "#413730", complexion: "delgada" }],
  ["Ted Kravitz", { piel: "#f2c2a4", peloColor: "#62534b", complexion: "ancha" }],
]);

export function opcionesDePeriodista(nombre: string): OpcionesPersonaje | undefined {
  nombre = nombre.trim();
  const aspecto = aspectos.get(nombre);
  if (!aspecto) return undefined;
  return {
    nombre, rol: "periodista", genero: "hombre", color: "#354258", color2: "#e8ecf1",
    pelo: "corto", barba: false, gafas: "ninguna", complexion: "media",
    // Semilla par para llevar el micrófono durante la entrevista.
    semilla: hashNombre(nombre) & 0x7ffffffe,
    ...aspecto,
  };
}
