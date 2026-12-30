// Ficha visual de cada piloto del paddock: reconocible por nombre (piel, pelo, barba, complexión) y siempre con el
// mono, la gorra y los colores de SU equipo. Es pura (sin Three.js). Los pilotos que no están en
// data/pilotos-aspecto.json (cantera, mercado, equipo propio) salen de un cálculo determinista por nombre.
// Los rasgos de los titulares se definen en retratos.ts.
import { sinAno } from "../sim/sessionMeta";
import equiposJson from "../../data/equipos-2027.json";
import aspectosJson from "../../data/pilotos-aspecto.json";
import { COMPLEXIONES, hashNombre, type ComplexionJefe } from "./jefes";
import type { OpcionesPersonaje } from "./personajes";

export interface AspectoPiloto {
  complexion: ComplexionJefe;
  pelo: "corto" | "rapado" | "largo" | "ninguno";
  peloColor: string;
  barba: boolean;
  gafas: "ninguna" | "vista" | "sol";
  piel: string;
}

const AJUSTES: Record<string, Partial<AspectoPiloto>> = (aspectosJson as { pilotos: Record<string, Partial<AspectoPiloto>> }).pilotos;
const EQUIPOS = (equiposJson as unknown as { equipos: { id: string; pilotos: { nombre: string }[] }[] }).equipos;

const PIELES = ["#f2c9a5", "#e3b28b", "#c99268", "#9c6b49", "#f6d7bd"];
const PELOS = ["#1f1916", "#3d2a1d", "#6e4c2e", "#b58b4c", "#1f1916", "#3d2a1d"];

/** Aspecto de un piloto: el de la ficha si existe y, si no, uno determinista por nombre. */
export function aspectoDePiloto(quien: string): AspectoPiloto {
  const nombre = sinAno(quien);
  const h = hashNombre(`piloto:${nombre}`);
  const base: AspectoPiloto = {
    complexion: COMPLEXIONES[h % COMPLEXIONES.length],
    pelo: "corto",
    peloColor: PELOS[(h >>> 4) % PELOS.length],
    barba: ((h >>> 9) % 4) === 0,
    gafas: "ninguna",
    piel: PIELES[(h >>> 12) % PIELES.length],
  };
  return { ...base, ...(AJUSTES[nombre.trim()] ?? {}) };
}

/** Opciones de un piloto 3D: hombre, con su aspecto y el mono y la gorra de su equipo. */
export function opcionesDePiloto(
  nombre: string,
  color: string,
  color2?: string,
  extra: Partial<OpcionesPersonaje> = {},
): OpcionesPersonaje {
  const a = aspectoDePiloto(nombre);
  return {
    color,
    color2,
    rol: "piloto",
    nombre,
    genero: "hombre",
    piel: a.piel,
    pelo: a.pelo,
    peloColor: a.peloColor,
    barba: a.barba,
    gafas: a.gafas,
    complexion: a.complexion,
    // misma semilla siempre → misma cabeza
    semilla: hashNombre(`cabeza:${nombre}`) % 10000,
    ...extra,
  };
}

/** Nombres de los pilotos titulares de un equipo según data/equipos-2027.json (vacío si no es un equipo real). */
export function pilotosDeEquipo(equipoId: string): string[] {
  return EQUIPOS.find((e) => e.id === equipoId)?.pilotos.map((p) => p.nombre) ?? [];
}
