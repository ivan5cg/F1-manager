// PLAN-PADDOCK-REVISION M2 · Identidad por circuito: el horizonte que rodea el paddock.
//
// Más allá de los árboles del perímetro, cada circuito urbano o costero tiene su fondo: rascacielos en
// Singapur, Yeda o Shanghái, casinos en Las Vegas, piedra en Bakú y el puerto de Mónaco con yates y las
// casas subiendo por la ladera. Los circuitos de campo siguen con su vegetación y sus monumentos.
// Este módulo es puro y determinista; `fondo3d.ts` lo pinta en 3-4 draw calls sin sombras.
import { rngDe } from "./calle";

export type TipoFondo = "rascacielos" | "ciudad" | "casinos" | "puerto";
export type LadoMar = "sur" | "oeste" | "este";

export interface PerfilFondo {
  tipo: TipoFondo;
  /** Altura mínima y máxima de los edificios (m). */
  alturas: [number, number];
  /** Probabilidad de que cada hueco tenga edificio (0-1). */
  densidad: number;
  paleta: number[];
  /** Color de las ventanas encendidas de noche. */
  ventanas: number;
  /** Lados del horizonte que se rellenan de edificios (por defecto, todos menos el del mar). */
  lados?: ("norte" | "sur" | "oeste" | "este")[];
  mar?: LadoMar;
  yates?: number;
  /** Mónaco: las casas suben por la ladera y hay montañas detrás. */
  ladera?: boolean;
}

/** Fondo de cada circuito. Los que no salen aquí no tienen ciudad alrededor. */
export const FONDOS_PADDOCK: Record<string, PerfilFondo> = {
  singapur: { tipo: "rascacielos", alturas: [28, 105], densidad: 0.45, paleta: [0x8fa3b5, 0x6d8499, 0xb9c6d2, 0x52687c, 0xd7dde3], ventanas: 0xfff0c8, mar: "sur", yates: 4 },
  monaco: { tipo: "puerto", alturas: [9, 30], densidad: 0.9, paleta: [0xeadcc2, 0xe4c9a0, 0xd9a98a, 0xf1e7d3, 0xc9b49a, 0xe9d7b8], ventanas: 0xffd99a, mar: "sur", yates: 26, ladera: true },
  jeddah: { tipo: "rascacielos", alturas: [18, 85], densidad: 0.35, paleta: [0xe9e1cf, 0xd8ccb2, 0xbfc8cf, 0xf2efe6, 0x9fb0bd], ventanas: 0xfff1d0, mar: "oeste", yates: 8 },
  baku: { tipo: "ciudad", alturas: [12, 38], densidad: 0.8, paleta: [0xcdb99a, 0xbfa889, 0xd8c9ae, 0x9c8a73, 0xe1d5bf], ventanas: 0xffd99a, mar: "sur", yates: 5 },
  lasvegas: { tipo: "casinos", alturas: [25, 100], densidad: 0.45, paleta: [0xd9d2c4, 0x4a5262, 0xc4a06a, 0xe9e4dc, 0x8a72a6, 0x56657c], ventanas: 0xff7be0 },
  miami: { tipo: "ciudad", alturas: [14, 60], densidad: 0.45, paleta: [0xf2efe6, 0xd3e4ea, 0xe6d7c3, 0xbfe0e6], ventanas: 0xfff1d0, lados: ["norte", "oeste"] },
  melbourne: { tipo: "rascacielos", alturas: [40, 120], densidad: 0.5, paleta: [0x5c738a, 0x7b8fa3, 0xa6bacd, 0x46586b], ventanas: 0xfff0c8, lados: ["norte", "oeste"] },
  shanghai: { tipo: "rascacielos", alturas: [45, 140], densidad: 0.45, paleta: [0x7d8c9c, 0xa9b6c2, 0x5b6978, 0xc4ccd4], ventanas: 0xfff0c8, lados: ["norte", "este"] },
  montreal: { tipo: "ciudad", alturas: [18, 80], densidad: 0.4, paleta: [0x9aa6b2, 0xc2b8a8, 0x7f8a96, 0xb4bec8], ventanas: 0xfff0c8, lados: ["norte"] },
  mexico: { tipo: "ciudad", alturas: [8, 32], densidad: 0.7, paleta: [0xe0b7a0, 0xd8c39c, 0xc79a8a, 0xb8c4a8, 0xe9dcc6], ventanas: 0xffd99a },
  madrid: { tipo: "ciudad", alturas: [14, 45], densidad: 0.6, paleta: [0xe3d4bc, 0xd6b89a, 0xc9ab8c, 0xbac3cb], ventanas: 0xffe2b0 },
  yasmarina: { tipo: "ciudad", alturas: [10, 28], densidad: 0.3, paleta: [0xf2efe6, 0xe5dccb, 0xc9d3da], ventanas: 0xfff1d0, mar: "sur", yates: 14 },
};

export interface EdificioFondo {
  x: number;
  z: number;
  /** Altura de la base (0: todos arrancan del suelo). */
  y: number;
  ancho: number;
  fondo: number;
  alto: number;
  rotY: number;
  color: number;
}

export interface YateFondo {
  x: number;
  z: number;
  rotY: number;
  largo: number;
}

export interface PlanFondo {
  perfil: PerfilFondo;
  edificios: EdificioFondo[];
  yates: YateFondo[];
  /** Caja [x0, z0, x1, z1] del agua, si el circuito tiene mar. */
  agua: [number, number, number, number] | null;
  /** Montañas de fondo (Mónaco): centro, radio y altura. */
  montes: { x: number; z: number; radio: number; alto: number }[];
}

/** Zonas del horizonte: más allá de la vegetación del perímetro (ver `posicionesVegetacion`). */
const BANDAS = {
  norte: { x: [-290, 290], z: [-245, -152] },
  sur: { x: [-290, 290], z: [122, 235] },
  oeste: { x: [-285, -198], z: [-150, 120] },
  este: { x: [198, 285], z: [-150, 120] },
} as const;

/** Caja del agua según el lado del mar: desde el muro del recinto hasta el horizonte. */
const AGUA: Record<LadoMar, [number, number, number, number]> = {
  sur: [-420, 63, 420, 420],
  oeste: [-420, -300, -128, 300],
  este: [128, -300, 420, 300],
};

/** true si el punto (fuera del recinto) cae en el mar de ese circuito: ahí no van árboles ni edificios. */
export function enElMar(circuitoId: string, x: number, z: number): boolean {
  const lado = FONDOS_PADDOCK[circuitoId]?.mar;
  if (!lado) return false;
  const [x0, z0, x1, z1] = AGUA[lado];
  return x > x0 && x < x1 && z > z0 && z < z1;
}

export function planificarFondo(circuitoId: string, semilla: number): PlanFondo | null {
  const perfil = FONDOS_PADDOCK[circuitoId];
  if (!perfil) return null;
  const rnd = rngDe((semilla ^ 0x7f4a7c15) >>> 0);
  const U = (a: number, b: number) => a + (b - a) * rnd();
  const lados = perfil.lados ?? (["norte", "sur", "oeste", "este"] as const).filter((l) => l !== perfil.mar);
  const edificios: EdificioFondo[] = [];
  const [hMin, hMax] = perfil.alturas;

  for (const lado of lados) {
    const b = BANDAS[lado];
    const horizontal = lado === "norte" || lado === "sur";
    // Recorre la banda en filas paralelas al recinto; las filas lejanas, más altas.
    const largo0 = horizontal ? b.x[0] : b.z[0];
    const largo1 = horizontal ? b.x[1] : b.z[1];
    const prof0 = horizontal ? b.z[0] : b.x[0];
    const prof1 = horizontal ? b.z[1] : b.x[1];
    const cercaEsMin = lado === "sur" || lado === "este";
    for (let p = prof0 + 6; p < prof1 - 4; p += U(15, 24)) {
      const lejania = cercaEsMin ? (p - prof0) / (prof1 - prof0) : (prof1 - p) / (prof1 - prof0);
      for (let l = largo0 + 4; l < largo1 - 4; l += U(11, 21)) {
        if (rnd() > perfil.densidad) continue;
        const x = horizontal ? l + U(-2, 2) : p + U(-3, 3);
        const z = horizontal ? p + U(-3, 3) : l + U(-2, 2);
        if (enElMar(circuitoId, x, z)) continue;
        // En el norte, el hueco central deja ver los monumentos del circuito.
        if (lado === "norte" && Math.abs(x) < 80 && lejania < 0.45) continue;
        let ancho = U(9, 17);
        let fondo = U(8, 15);
        let alto = hMin + (hMax - hMin) * Math.pow(rnd(), 1.6) * (0.55 + 0.45 * lejania);
        if (perfil.tipo === "rascacielos" && rnd() < 0.3) {
          ancho = U(10, 14);
          fondo = U(10, 14);
          alto = hMax * U(0.7, 1);
        } else if (perfil.tipo === "casinos" && rnd() < 0.45) {
          ancho = U(28, 46);
          fondo = U(12, 18);
          alto = hMax * U(0.45, 0.95);
        }
        // Ladera de Mónaco: cuanto más lejos, más arriba (el edificio baja hasta el suelo para no flotar).
        const ladera = perfil.ladera ? lejania * 34 + U(0, 3) : 0;
        edificios.push({
          x,
          z,
          y: 0,
          ancho,
          fondo,
          alto: Math.max(hMin, alto) + ladera,
          rotY: (horizontal ? 0 : Math.PI / 2) + U(-0.08, 0.08),
          color: perfil.paleta[Math.floor(rnd() * perfil.paleta.length)],
        });
      }
    }
  }

  // Yates amarrados en el puerto, de popa al muelle, y alguno fondeado más lejos.
  const yates: YateFondo[] = [];
  if (perfil.mar && perfil.yates) {
    for (let i = 0; i < perfil.yates; i++) {
      const largo = U(12, 42) * (rnd() < 0.15 ? 1.6 : 1);
      const fila = rnd() < 0.7 ? 0 : 1;
      const t = U(-140, 140);
      const prof = (fila === 0 ? 10 : U(45, 110)) + largo / 2;
      const giro = fila === 0 ? 0 : U(-0.8, 0.8);
      if (perfil.mar === "sur") yates.push({ x: t, z: 63 + prof, rotY: giro, largo });
      else if (perfil.mar === "oeste") yates.push({ x: -128 - prof, z: t * 0.8, rotY: Math.PI / 2 + giro, largo });
      else yates.push({ x: 128 + prof, z: t * 0.8, rotY: Math.PI / 2 + giro, largo });
    }
  }

  const montes = perfil.ladera
    ? Array.from({ length: 7 }, (_, i) => ({ x: -300 + i * 100 + U(-30, 30), z: U(-340, -300), radio: U(90, 140), alto: U(70, 115) }))
    : [];

  return { perfil, edificios, yates, agua: perfil.mar ? AGUA[perfil.mar] : null, montes };
}
