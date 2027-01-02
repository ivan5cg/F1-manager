// Contrato tipado de lectura entre la simulación (Session/Car) y el visor 3D (map3d.ts).
// Si algún campo de Session o Car cambia de nombre o tipo, tsc --noEmit falla aquí al instante.
import type { Car, Era, FlagState, Loc, RaceEvent, Session } from "../../sim/session";
import type { CocheSeguridad } from "../../sim/cocheSeguridad";
import type { Track } from "../../sim/track";
import type { Compound, TyreSet } from "../../sim/tyres";
import type { WeatherState } from "../../sim/weather";

export interface EstadoCocheVisual {
  readonly id: number;
  readonly loc: Loc;
  readonly s: number;
  readonly gridS: number;
  readonly gridSide?: number;
  readonly v: number;
  readonly lat?: number;
  readonly latOff?: number;
  readonly psi?: number;
  readonly wing: number;
  readonly floor: number;
  readonly delay: number;
  readonly slowPuncture: boolean;
  readonly tyres: TyreSet | null;
  readonly pit?: Car["pit"];
  readonly lane?: Car["lane"];
  readonly fx?: Car["fx"];
  readonly offWide?: Car["offWide"];
  readonly maneuver?: Car["maneuver"];
  readonly duelDe?: number;
  readonly followGap: number;
  readonly push: number;
  readonly ers: number;
  readonly drs: boolean;
  readonly xMode?: boolean;
  readonly unlap?: boolean;
  readonly finishT: number;
  readonly pitOutT?: number;
  readonly unsafeReleaseT?: number;
  readonly lapTimes: readonly number[];
  readonly player: boolean;
  readonly d: Car["d"];
  readonly team: Car["team"];
  readonly e: Car["e"];
}

export interface EstadoSesionVisual {
  readonly t: number;
  readonly wall: number;
  readonly dt: number;
  readonly L: number;
  readonly flag: FlagState;
  readonly redWall: number;
  readonly laps: number;
  readonly leaderLap: number;
  readonly leaderId: number;
  readonly chequered: boolean;
  readonly scCoche: CocheSeguridad | null;
  readonly weather: WeatherState;
  readonly water: Float64Array;
  readonly waterOff: Float64Array;
  readonly rubber: number;
  readonly era: Era;
  readonly cars: readonly EstadoCocheVisual[];
  readonly track: Track;
  readonly yellows: readonly { ms: number; until: number; double: boolean }[];
  readonly debris: readonly { ms: number; until: number; t0: number }[];
  readonly events: readonly RaceEvent[];
  lineFactor(s: number): number;
  startLights(): number;
}

/** Aserciones estáticas sin coste en ejecución: garantizan compatibilidad de Session/Car con el 3D. */
export const comoSesionVisual = (s: Session): EstadoSesionVisual => s;
export const comoCocheVisual = (c: Car): EstadoCocheVisual => c;

/** Compuesto montado actualmente en el coche (o null si no lleva juego). */
export const compuestoActual = (c: Pick<EstadoCocheVisual, "tyres">): Compound | null => c.tyres?.c ?? null;

/** Desgaste máximo entre eje delantero y trasero (0..1). */
export const desgasteMax = (c: Pick<EstadoCocheVisual, "tyres">): number =>
  Math.max(c.tyres?.F?.wear ?? 0, c.tyres?.R?.wear ?? 0);

/** Indica si el coche está rodando en pista para la lógica visual. */
export const enPistaVisual = (c: Pick<EstadoCocheVisual, "loc">): boolean => c.loc === "track";

/** Indica si el coche se dibuja dentro del garaje (parado o abandonado por avería). */
export const enGarajeVisual = (c: Pick<EstadoCocheVisual, "loc" | "fx">, wreck: boolean): boolean =>
  c.loc === "garage" || (c.loc === "out" && !wreck && c.fx?.k !== "crash");

/** Indica si el coche está entrando o saliendo por el carril de boxes (libres/Q o salida desde pit-lane). */
export const enCalleBoxesVisual = (c: Pick<EstadoCocheVisual, "loc">): boolean =>
  c.loc === "lane_out" || c.loc === "lane_in";
