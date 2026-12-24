// Aspecto propio de cada persona con foto: corte y color de pelo, cejas, barba y gafas. La foto solo es de frente; esto es lo
// que hace reconocible la cabeza por los lados y de lejos. Los colores van a mano: medidos en la foto salían quemados.
import type { FichaCabeza } from "./cabezaPaddock3d";
import { corteDe, type CortePelo, type EstiloPelo } from "./peloV2";

export type Gafas = "finas" | "redondas" | "gruesas" | "sol";
export interface Aspecto {
  corte: CortePelo;
  pelo: string;
  /** Color y cuerpo mínimo de las cejas (0-1): donde la foto casi no las enseña, se dibujan. */
  cejas: string; cuerpoCejas: number;
  /** Barba en los lados de la mandíbula, donde ya no llega la foto (0-1), y su color. */
  barba: number; colorBarba: string;
  gafas?: Gafas; cascos?: boolean;
}
type Extra = Partial<Pick<Aspecto, "cejas" | "cuerpoCejas" | "barba" | "colorBarba" | "gafas" | "cascos">>;
const a = (pelo: string, estilo: EstiloPelo, propio: Partial<CortePelo> = {}, extra: Extra = {}) => ({ pelo, estilo, propio, extra });

const ASPECTOS: Record<string, ReturnType<typeof a>> = {
  // pilotos
  "George Russell": a("#4a3222", "tupe", { sentido: -0.6, entradas: 0.3, largo: 0.058 }),
  "Kimi Antonelli": a("#2b1d15", "rizos", { sentido: -0.6, flequillo: 0.45, largo: 0.058, lados: 0.026, volumen: 0.75 }, { cuerpoCejas: 0.55 }),
  "Charles Leclerc": a("#38271c", "tupe", { sentido: 0.5, flequillo: 0.15, entradas: 0.1, largo: 0.062, lados: 0.017 }, { barba: 0.22 }),
  "Lewis Hamilton": a("#17110f", "trenzas", { entradas: 0.15 }, { barba: 0.4 }),
  "Max Verstappen": a("#5b4630", "lado", { sentido: 0.35, largo: 0.034, lados: 0.012, entradas: 0.35, volumen: 0.4 }, { barba: 0.16 }),
  "Isack Hadjar": a("#17110e", "rizos", { largo: 0.026, lados: 0.010, volumen: 0.5, entradas: 0.1, nuca: 0.01 }, { barba: 0.1 }),
  "Lando Norris": a("#35241a", "rizos", { sentido: 0.2, flequillo: 0.12, largo: 0.055, lados: 0.018, volumen: 0.7 }, { barba: 0.12 }),
  "Oscar Piastri": a("#4a3324", "lado", { sentido: 0.45, largo: 0.045, flequillo: 0.12, entradas: 0.05, volumen: 0.45 }, { cuerpoCejas: 0.6 }),
  "Liam Lawson": a("#6b4d32", "rizos", { sentido: -0.7, flequillo: 0.4, rizo: 0.35, largo: 0.062, lados: 0.03, nuca: 0.03 }, { barba: 0.12 }),
  "Arvid Lindblad": a("#1c1410", "rizos", { sentido: 0.6, flequillo: 0.4, rizo: 0.6, largo: 0.055, lados: 0.022 }),
  "Pierre Gasly": a("#4b3524", "tupe", { sentido: -0.4, entradas: 0.4, largo: 0.05, lados: 0.010 }, { barba: 0.25 }),
  "Franco Colapinto": a("#34231a", "tupe", { sentido: -0.7, flequillo: 0.12, largo: 0.066, lados: 0.022, entradas: 0.1 }),
  "Esteban Ocon": a("#1f1612", "tupe", { sentido: 0.4, largo: 0.05, lados: 0.012, entradas: 0.2 }, { barba: 0.2 }),
  "Oliver Bearman": a("#3f2b1e", "rizos", { sentido: 0.8, flequillo: 0.5, rizo: 0.3, largo: 0.058, lados: 0.026 }),
  "Nico Hülkenberg": a("#6a5138", "tupe", { sentido: 0.6, entradas: 0.4, largo: 0.048, lados: 0.012 }, { cejas: "#5f4730", cuerpoCejas: 0.5, barba: 0.16 }),
  "Gabriel Bortoleto": a("#2a1c14", "rizos", { rizo: 0.6, sentido: -0.4, flequillo: 0.1, largo: 0.052, lados: 0.018, volumen: 0.65 }),
  "Carlos Sainz": a("#1d1411", "tupe", { sentido: -0.7, largo: 0.06, lados: 0.018, entradas: 0.15, volumen: 0.36, nuca: 0.022 }, { barba: 0.25 }),
  "Alexander Albon": a("#1a1310", "lado", { sentido: 0.35, largo: 0.036, lados: 0.011, entradas: 0.15, volumen: 0.5 }, { cuerpoCejas: 0.6 }),
  "Fernando Alonso": a("#33241a", "atras", { sentido: -0.2, largo: 0.058, lados: 0.022, entradas: 0.45, nuca: 0.03, volumen: 0.24 }, { barba: 0.5 }),
  "Lance Stroll": a("#1f1511", "rizos", { rizo: 0.2, sentido: -0.8, flequillo: 0.4, largo: 0.056, lados: 0.022 }, { barba: 0.14 }),
  "Sergio Pérez": a("#1d1411", "lado", { sentido: 0.6, largo: 0.036, lados: 0.011, entradas: 0.4 }, { barba: 0.18 }),
  "Valtteri Bottas": a("#8a6a45", "atras", { sentido: -0.3, largo: 0.055, lados: 0.018, nuca: 0.085, entradas: 0.55 }, { cejas: "#7a5a3a", cuerpoCejas: 0.5 }),
  // jefes
  "Adrian Newey": a("#a8a29a", "corona", { largo: 0.006, lados: 0.006, nuca: 0.006 }, { cejas: "#8d8074", cuerpoCejas: 0.5 }),
  "Alan Permane": a("#54433a", "corto", { entradas: 0.8, largo: 0.02, lados: 0.009 }, { cejas: "#5a4336", cuerpoCejas: 0.55 }),
  "Andrea Stella": a("#5d564f", "corto", { entradas: 0.45, largo: 0.022, lados: 0.010 }, { cejas: "#2a211c", barba: 0.45, colorBarba: "#5f5750" }),
  "Ayao Komatsu": a("#15110f", "corto", { entradas: 0.15, largo: 0.036, lados: 0.013, volumen: 0.5 }, { cuerpoCejas: 0.6 }),
  "Flavio Briatore": a("#b9b5ae", "atras", { largo: 0.08, lados: 0.032, nuca: 0.05, entradas: 0.4, volumen: 0.14 }, { cejas: "#8b8279", cuerpoCejas: 0.6, barba: 0.2, colorBarba: "#a39c93", gafas: "sol" }),
  "Fred Vasseur": a("#564e47", "rapado", { entradas: 0.75 }, { cejas: "#3d3028", cuerpoCejas: 0.72, barba: 0.3, colorBarba: "#7b7067" }),
  "Graeme Lowdon": a("#6d5a49", "raya", { sentido: 0.6, largo: 0.05, entradas: 0.4 }, { cejas: "#6b5240", cuerpoCejas: 0.55 }),
  "James Vowles": a("#2e221b", "raya", { sentido: 0.7, largo: 0.055, entradas: 0.35 }, { barba: 0.15, cuerpoCejas: 0.5 }),
  "Jonathan Wheatley": a("#8a7a69", "corto", { entradas: 0.75, largo: 0.02, lados: 0.010 }, { cejas: "#75604c", cuerpoCejas: 0.6, barba: 0.4, colorBarba: "#94836f" }),
  "Laurent Mekies": a("#2c211b", "melena", { rizo: 0.35, largo: 0.07, lados: 0.04, nuca: 0.05, volumen: 0.4, entradas: 0.3 }, { barba: 0.4, gafas: "redondas" }),
  "Toto Wolff": a("#231a16", "raya", { sentido: 0.6, largo: 0.055, entradas: 0.3, volumen: 0.32 }, { barba: 0.1, cuerpoCejas: 0.55 }),
  // prensa
  "Albert Fábrega": a("#4a4039", "corto", { entradas: 0.35, largo: 0.024, lados: 0.010 }, { barba: 0.4, colorBarba: "#5d5148" }),
  "Antonio Lobato": a("#6b625b", "corona", { largo: 0.004, lados: 0.004, nuca: 0.004 }, { cejas: "#3d302a", barba: 0.25, colorBarba: "#857a72" }),
  "Carlos Miquel": a("#241b17", "lado", { sentido: 0.4, entradas: 0.8, largo: 0.03 }, { barba: 0.15, gafas: "gruesas" }),
  "Marc Gené": a("#2a201a", "lado", { sentido: -0.4, entradas: 0.4, largo: 0.032 }, { barba: 0.2 }),
  "Pedro de la Rosa": a("#3a2d25", "raya", { sentido: -0.6, largo: 0.052, entradas: 0.3 }),
  "Ted Kravitz": a("#5a4a3d", "corto", { entradas: 0.8, largo: 0.022, lados: 0.012 }, { cejas: "#5f4a3b", cuerpoCejas: 0.6, gafas: "redondas", cascos: true }),
};

/** Altura de la línea del pelo de la foto sobre los ojos, en metros de la cabeza común. */
export const lineaDeFoto = (f: Pick<FichaCabeza, "iris" | "eje" | "frente">, dxIris: number) => ((f.iris[1] - f.frente) / (Math.abs(f.iris[0] - f.eje) || 1)) * dxIris;

export function aspectoDe(ficha: FichaCabeza, dxIris: number): Aspecto {
  const { pelo, estilo, propio, extra } = ASPECTOS[ficha.nombre] ?? a("#33251c", "corto");
  // con flequillo, la foto marca dónde acaba el pelo, no dónde nace: la raíz queda más arriba
  const linea = lineaDeFoto(ficha, dxIris) + (propio.flequillo ?? 0) * 0.03;
  return {
    corte: corteDe(estilo, { linea: Math.min(0.082, Math.max(0.058, linea)), ...propio }), pelo,
    cejas: pelo, cuerpoCejas: 0, barba: 0, colorBarba: pelo, ...extra,
  };
}
export const tieneAspecto = (nombre: string) => nombre in ASPECTOS;
