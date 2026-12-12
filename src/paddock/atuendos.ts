// Ropa por oficio (P4 de PLAN-PERSONAJES.md): qué 4 piezas de ropa_<sexo>.glb y qué colores lleva cada persona del
// paddock según su rol, su equipo y su semilla. Es puro (sin Three.js) para poder probarlo con node --test.
//
// Piezas: `<Personaje>_<Head|Body|Legs|Feet>` de los paquetes modulares de Quaternius (ver ropa.json). Dentro de un
// mismo sexo todas comparten esqueleto, así que se pueden mezclar cabeza, torso, piernas y pies de personajes distintos.
//
// Colores: claves «Parte:Material» (solo esa prenda, p. ej. "Body:Suit") o «Material» (todas las prendas con ese
// material, p. ej. "Skin"). Lo que no se pinta conserva el color original del paquete.
import type { GeneroPersonaje, OpcionesPersonaje, RolPersonaje } from "./personajes";

export type ParteRopa = "Head" | "Body" | "Legs" | "Feet";
export const PARTES_ROPA: readonly ParteRopa[] = ["Head", "Body", "Legs", "Feet"];

export interface Atuendo {
  sexo: GeneroPersonaje;
  /** Cabeza, torso, piernas y pies, en ese orden. */
  piezas: [string, string, string, string];
  colores: Record<string, string>;
}

export const PIELES = ["#f2c9a5", "#e3b28b", "#c99268", "#9c6b49", "#f6d7bd", "#6f4a33"];
export const COLORES_PELO = ["#1f1916", "#3d2a1d", "#6e4c2e", "#b58b4c", "#4b4b52", "#8a8e94"];
/** Pelo de los figurantes: sobre todo castaño, moreno o rubio; canas, de vez en cuando. */
const PELO_FIGURANTES = ["#1f1916", "#3d2a1d", "#6e4c2e", "#b58b4c", "#1f1916", "#3d2a1d", "#6e4c2e", "#8a8e94"];

/** Colores de calle para periodistas, fotógrafos e invitados (camisetas, sudaderas, camisas). */
const CALLE = ["#2b323e", "#3d5a80", "#6b705c", "#8d99ae", "#7f5539", "#e9e4d8", "#264653", "#9e2a2b", "#5c4d7d", "#d4a373"];
const VAQUEROS = ["#2c3e57", "#1f2a3a", "#3b4d66", "#22252b", "#4a4e57"];
const OSCUROS = ["#1b1e24", "#242934", "#2f333b", "#17191f"];
const ZAPATOS = ["#16181d", "#2a201b", "#3a3a3a", "#e8e8e8"];
const ELEGANTES = ["#1d2f5c", "#161616", "#5b1a2b", "#e5e0d5", "#2f4f4f", "#6d1f3a"];
/** M4: camisas claras de los jefes (no todas blancas) y pantalones de vestir o chinos. */
const CAMISAS = ["#e9edf2", "#cfe0f2", "#f0e2dc", "#dfe3e8", "#d8e6d6", "#c7d3e6", "#f3efe4"];
const PANTALON_JEFE = ["#1d222b", "#2b3140", "#3a3f4a", "#a89a80", "#1f2a3d", "#4a4036"];

/** Materiales de pelo de las cabezas (en la de hombre de Adventurer, `Hair` incluye la barba). */
const PELO = ["Hair", "Hair_Brown", "Hair_Blond", "Hair_Black", "Moustache"];
/** Cabezas cuyo pelo lleva otro nombre de material. */
const PELO_ESPECIAL: Record<string, string> = { Formal_Head: "Red" };

// Cabezas sin casco ni gorro (las de Farmer, Swat, Worker y Punk llevan sombrero, casco o cresta)
const CABEZAS: Record<GeneroPersonaje, string[]> = {
  hombre: ["Suit_Head", "Casual_2_Head", "Casual_Hoodie_Head", "Beach_Head"],
  mujer: ["Suit_Head", "Casual_Head", "Formal_Head", "Soldier_Head", "Adventurer_Head"],
};
const CABEZA_BARBA = "Adventurer_Head"; // solo hombre

function rngDe(semilla: number): () => number {
  let t = (semilla >>> 0) + 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mezcla un color hacia negro (f < 1) o hacia blanco (f > 1). */
export function matizar(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)),
  );
  return "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

/** Lo que tienen en común todos: piel, ojos, pelo y cejas, según la cabeza elegida. */
function cuerpo(cabeza: string, piel: string, pelo: string): Record<string, string> {
  const c: Record<string, string> = { Skin: piel, Skin_Darker: matizar(piel, 0.88), Eyebrows: matizar(pelo, 0.8) };
  for (const m of PELO) c[`Head:${m}`] = pelo;
  if (PELO_ESPECIAL[cabeza]) c[`Head:${PELO_ESPECIAL[cabeza]}`] = pelo;
  return c;
}

/**
 * Las 4 piezas y los colores de una persona. Con la misma semilla sale siempre lo mismo.
 * `o.genero` decide el sexo (si falta, por semilla); `o.color` y `o.color2` son los colores del equipo.
 */
export function atuendoPara(o: OpcionesPersonaje): Atuendo {
  const rol: RolPersonaje = o.rol ?? "piloto";
  const r = rngDe((o.semilla ?? 0) * 7919 + rol.length * 131);
  const elegir = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
  const sexo: GeneroPersonaje = o.genero ?? (r() < 0.3 ? "mujer" : "hombre");
  const h = sexo === "hombre";
  const eq1 = o.color || "#e3261c";
  const eq2 = o.color2 ?? "#f4f4f4";
  const piel = o.piel ?? elegir(PIELES);
  const pelo = o.peloColor ?? elegir(PELO_FIGURANTES);
  let cabeza = elegir(CABEZAS[sexo]);
  if (h && o.barba) cabeza = CABEZA_BARBA;
  const base = cuerpo(cabeza, piel, pelo);
  const vestir = (cuerpoPiernasPies: [string, string, string], colores: Record<string, string>): Atuendo => ({
    sexo,
    piezas: [cabeza, ...cuerpoPiernasPies],
    colores: { ...base, ...colores },
  });

  switch (rol) {
    case "piloto":
      // Mono del equipo de manga larga: sudadera y pantalón en el color del equipo (hombre) o el traje SciFi (mujer)
      return h
        ? vestir(["Casual_Hoodie_Body", "Casual_2_Legs", "Casual_2_Feet"], { // Casual_Hoodie_Legs son bermudas
          "Body:Purple": eq1, "Legs:LightBlue": eq1, "Feet:Red_Dark": eq2, "Feet:White": "#16181d",
        })
        : vestir(["SciFi_Body", "SciFi_Legs", "SciFi_Feet"], {
          "Body:Blue": eq1, "Body:LightBlue": eq1, "Body:Metal": eq2, "Body:Black": matizar(eq1, 0.55),
          "Legs:LightBlue": eq1, "Legs:Metal": eq2, "Legs:Black": matizar(eq1, 0.55), "Feet:Black": "#16181d", "Feet:Metal": eq2,
        });
    case "mecanico":
      // Ropa de boxes: camisa y chaleco del equipo con franjas en el color secundario, pantalón oscuro
      return vestir(["Worker_Body", "Worker_Legs", "Worker_Feet"], h
        ? { "Body:LightBrown": eq1, "Body:Worker_Vest": eq1, "Body:Worker_Yellow": eq2,
          "Legs:Brown": "#181b21", "Legs:Brown2": "#22262e", "Feet:Black": "#14161a", "Feet:Grey": "#2a2d33" }
        : { "Body:White": eq1, "Body:Worker_Vest": eq1, "Body:Worker_Yellow": eq2,
          "Legs:Brown2": "#181b21", "Legs:Brown_02": "#22262e", "Feet:Black": "#14161a" });
    case "ingeniero": {
      // Polo del equipo y pantalón técnico oscuro
      const pant = o.pantalon ?? elegir(OSCUROS);
      return h
        ? vestir(["Casual_2_Body", "Suit_Legs", "Suit_Feet"], { "Body:LightBrown": eq1, "Legs:Suit": pant, "Feet:Black": "#17191f" })
        : vestir(["Casual_Body", "Suit_Legs", "Suit_Feet"], { "Body:White": eq1, "Legs:Black": pant, "Feet:Black": "#17191f" });
    }
    case "jefe": {
      const ropa = o.ropaJefe ?? "chaqueta";
      if (ropa === "polo" || ropa === "camisa") {
        const top = ropa === "polo" ? eq1 : elegir(CAMISAS);
        const pant = elegir(PANTALON_JEFE);
        return h
          ? vestir(["Casual_2_Body", "Suit_Legs", "Suit_Feet"], { "Body:LightBrown": top, "Legs:Suit": pant, "Feet:Black": "#181a20" })
          : vestir(["Casual_Body", "Suit_Legs", "Suit_Feet"], { "Body:White": top, "Legs:Black": pant, "Feet:Black": "#181a20" });
      }
      // chaqueta del equipo, o chaleco: traje oscuro con corbata del equipo
      const chaqueta = ropa === "chaleco" ? "#1e232c" : eq1;
      return h
        ? vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], {
          "Body:Suit": chaqueta, "Body:Tie": ropa === "chaleco" ? eq1 : eq2, "Body:White": "#e9edf2",
          "Legs:Suit": "#161920", "Feet:Black": "#141518",
        })
        : vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], {
          "Body:Black": chaqueta, "Body:White": "#e9edf2", "Legs:Black": "#161920", "Feet:Black": "#141518",
        });
    }
    case "periodista":
    case "fotografo": {
      // Ropa de calle variada; el fotógrafo lleva a menudo el chaleco de bolsillos (Adventurer)
      const top = elegir(CALLE);
      const vaq = elegir(VAQUEROS);
      const zap = elegir(ZAPATOS);
      const chaleco = rol === "fotografo" && r() < 0.7;
      if (h) {
        if (chaleco) return vestir(["Adventurer_Body", "Adventurer_Legs", "Adventurer_Feet"], {});
        const cuerpoH = elegir(["Casual_2_Body", "Casual_Hoodie_Body", "Beach_Body", "Suit_Body"] as const);
        const ropaH: Record<string, string> = cuerpoH === "Casual_2_Body" ? { "Body:LightBrown": top }
          : cuerpoH === "Casual_Hoodie_Body" ? { "Body:Purple": top }
          : cuerpoH === "Beach_Body" ? { "Body:LightBrown": top }
          : { "Body:Suit": elegir(OSCUROS), "Body:Tie": top, "Body:White": "#e9edf2" };
        return vestir([cuerpoH, "Casual_2_Legs", "Casual_2_Feet"], {
          ...ropaH, "Legs:LightBlue": vaq, "Feet:Red_Dark": zap, "Feet:White": "#e8e8e8",
        });
      }
      if (chaleco) // chaleco de bolsillos con vaqueros (el pantalón corto de Adventurer parece de excursión)
        return vestir(["Adventurer_Body", "Casual_Legs", "Casual_Feet"], { "Legs:Orange": vaq, "Feet:Grey": zap });
      const cuerpoM = elegir(["Casual_Body", "Suit_Body"] as const);
      return vestir([cuerpoM, cuerpoM === "Suit_Body" ? "Suit_Legs" : "Casual_Legs", "Casual_Feet"], {
        ...(cuerpoM === "Casual_Body" ? { "Body:White": top, "Legs:Orange": vaq } : { "Body:Black": elegir(OSCUROS), "Legs:Black": vaq }),
        "Feet:Grey": zap,
      });
    }
    case "vip": {
      // Elegante; en la mujer, vestido. Un detalle con el color del equipo anfitrión
      const tono = elegir(ELEGANTES);
      if (h)
        return vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], {
          "Body:Suit": tono, "Body:Tie": eq1, "Body:White": "#f2f2f2", "Legs:Suit": tono === "#e5e0d5" ? "#e5e0d5" : "#1a1c22",
          "Feet:Black": "#2a201b",
        });
      return r() < 0.7
        ? vestir(["Formal_Body", "Formal_Legs", "Formal_Feet"], {
          "Body:LimeGreen": tono, "Legs:LimeGreen": tono, "Body:Gold": "#c9a54a", "Feet:Red": "#161616",
        })
        : vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], { "Body:Black": tono, "Legs:Black": "#1a1c22" });
    }
    case "comisario":
      // Mono de alta visibilidad naranja con franjas reflectantes
      return vestir(["Worker_Body", "Worker_Legs", "Worker_Feet"], h
        ? { "Body:LightBrown": "#f26419", "Body:Worker_Vest": "#f26419", "Body:Worker_Yellow": "#e8ff3b",
          "Legs:Brown": "#1b2845", "Legs:Brown2": "#22304f", "Feet:Black": "#15171c" }
        : { "Body:White": "#f26419", "Body:Worker_Vest": "#f26419", "Body:Worker_Yellow": "#e8ff3b",
          "Legs:Brown2": "#1b2845", "Legs:Brown_02": "#22304f", "Feet:Black": "#15171c" });
    case "fia":
      // Chaqueta azul marino de la FIA con corbata celeste
      return h
        ? vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], {
          "Body:Suit": "#14316b", "Body:Tie": "#d8e6ff", "Body:White": "#f2f2f2", "Legs:Suit": "#171b24", "Feet:Black": "#14161a",
        })
        : vestir(["Suit_Body", "Suit_Legs", "Suit_Feet"], { "Body:Black": "#14316b", "Legs:Black": "#171b24", "Feet:Black": "#14161a" });
    case "aficionado": {
      // Camiseta o sudadera del equipo al que anima, vaqueros y zapatillas
      const vaq = elegir(VAQUEROS);
      const zap = elegir(ZAPATOS);
      if (h) {
        const sudadera = r() < 0.4;
        return sudadera
          ? vestir(["Casual_Hoodie_Body", "Casual_2_Legs", "Casual_2_Feet"], { "Body:Purple": eq1, "Legs:LightBlue": vaq, "Feet:Red_Dark": zap, "Feet:White": "#e8e8e8" })
          : vestir(["Casual_2_Body", "Casual_2_Legs", "Casual_2_Feet"], { "Body:LightBrown": eq1, "Legs:LightBlue": vaq, "Feet:Red_Dark": zap, "Feet:White": "#e8e8e8" });
      }
      return vestir(["Casual_Body", "Casual_Legs", "Casual_Feet"], { "Body:White": eq1, "Legs:Orange": vaq, "Feet:Grey": zap });
    }
  }
}

export interface CasillaPaleta { pieza: string; material: string; color: string }

/**
 * Colores de la paleta de un sexo para un atuendo, casilla a casilla (en el orden de ropa.json). Cada casilla toma,
 * por este orden, el color de «Parte:Material», el de «Material» o el original.
 */
export function coloresPaleta(paleta: readonly CasillaPaleta[], a: Atuendo): string[] {
  return paleta.map((c) => {
    const parte = c.pieza.slice(c.pieza.lastIndexOf("_") + 1);
    return a.colores[`${parte}:${c.material}`] ?? a.colores[c.material] ?? c.color;
  });
}

export type PrendaEquipo = "camiseta" | "sudadera" | "chaqueta";
export type ClimaRopa = { aire: number; vientoKmh: number; llueve: boolean };

/** Umbrales de vestuario, independientes de la física del fin de semana. */
export function prendaExterior({ aire, vientoKmh, llueve }: ClimaRopa): PrendaEquipo {
  const temperatura = Number.isFinite(aire) ? aire : 20;
  const sensacion = temperatura - Math.min(4, Math.max(0, vientoKmh - 15) / 6);
  if (llueve || sensacion < 14) return "chaqueta";
  return sensacion < 22 ? "sudadera" : "camiseta";
}

export function visteEquipo(rol: RolPersonaje | undefined) {
  return rol === "piloto" || rol === "jefe" || rol === "ingeniero" || rol === "mecanico";
}

/** El cambio de tiempo conserva cara, pantalón, calzado y accesorios. */
export function atuendoDelDia(o: OpcionesPersonaje, prenda?: PrendaEquipo): Atuendo {
  const base = atuendoPara(o);
  if (!prenda || !visteEquipo(o.rol)) return base;
  const hombre = base.sexo === "hombre";
  const color = o.color;
  const manga = prenda === "camiseta";
  const pecho = hombre ? (manga ? "Casual_2_Body" : "Casual_Hoodie_Body")
    : (manga ? "Casual_Body" : "Suit_Body");
  const colores = Object.fromEntries(Object.entries(base.colores).filter(([k]) => !k.startsWith("Body:")));
  if (hombre) colores[manga ? "Body:LightBrown" : "Body:Purple"] = color;
  else if (manga) colores["Body:White"] = color;
  else Object.assign(colores, {
    "Body:White": color, "Body:Black": color,
  });
  const [, , pantalon, pies] = base.piezas;
  if (o.rol === "piloto") {
    colores["Legs:LightBlue"] = "#20252d";
    if (!hombre) colores["Legs:Metal"] = "#303844";
  }
  return { sexo: base.sexo, piezas: [base.piezas[0], pecho, pantalon, pies], colores };
}
