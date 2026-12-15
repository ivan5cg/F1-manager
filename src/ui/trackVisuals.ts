// Perfiles visuales 3D por circuito (solo apariencia, sin efecto alguno en la simulación).
// Los datos viven en `data/visuales/<id>.json` y se validan al cargar contra el esquema.
import melbourne from "../../data/visuales/melbourne.json";
import shanghai from "../../data/visuales/shanghai.json";
import suzuka from "../../data/visuales/suzuka.json";
import sepang from "../../data/visuales/sepang.json";
import singapur from "../../data/visuales/singapur.json";
import bahrein from "../../data/visuales/bahrein.json";
import lusail from "../../data/visuales/lusail.json";
import yasmarina from "../../data/visuales/yasmarina.json";
import monaco from "../../data/visuales/monaco.json";
import barcelona from "../../data/visuales/barcelona.json";
import spielberg from "../../data/visuales/spielberg.json";
import silverstone from "../../data/visuales/silverstone.json";
import spa from "../../data/visuales/spa.json";
import hungaroring from "../../data/visuales/hungaroring.json";
import zandvoort from "../../data/visuales/zandvoort.json";
import monza from "../../data/visuales/monza.json";
import madrid from "../../data/visuales/madrid.json";
import baku from "../../data/visuales/baku.json";
import miami from "../../data/visuales/miami.json";
import montreal from "../../data/visuales/montreal.json";
import austin from "../../data/visuales/austin.json";
import mexico from "../../data/visuales/mexico.json";
import interlagos from "../../data/visuales/interlagos.json";
import lasvegas from "../../data/visuales/lasvegas.json";
import jeddah from "../../data/visuales/jeddah.json";
import portimao from "../../data/visuales/portimao.json";
import estambul from "../../data/visuales/estambul.json";
import imola from "../../data/visuales/imola.json";
import nurburgring from "../../data/visuales/nurburgring.json";
import mugello from "../../data/visuales/mugello.json";
import fuji from "../../data/visuales/fuji.json";

import {
  assertTrackVisualProfile,
  type TrackVisualProfile,
} from "./trackVisualsSchema";

export * from "./trackVisualsSchema";

export const DEFAULT_TRACK_VISUAL: TrackVisualProfile = {
  biome: "bosque",
  kerbs: [0xc21f24, 0xdeddd8],
  runoff: { mode: "grava", color: 0xc2b28b },
};

const RAW_VISUALS: Record<string, unknown> = {
  melbourne,
  shanghai,
  suzuka,
  sepang,
  singapur,
  bahrein,
  lusail,
  yasmarina,
  monaco,
  barcelona,
  spielberg,
  silverstone,
  spa,
  hungaroring,
  zandvoort,
  monza,
  madrid,
  baku,
  miami,
  montreal,
  austin,
  mexico,
  interlagos,
  lasvegas,
  jeddah,
  portimao,
  estambul,
  imola,
  nurburgring,
  mugello,
  fuji,
};

export const TRACK_VISUALS: Record<string, TrackVisualProfile> = Object.fromEntries(
  Object.entries(RAW_VISUALS).map(([id, raw]) => [id, assertTrackVisualProfile(raw, id)]),
);

/** Circuitos con rejilla de entorno 3D bajo demanda en public/assets/env-tracks/<id>.json. */
export const ENV_TRACK_IDS = new Set<string>(Object.keys(TRACK_VISUALS));

// Sobreescrituras temporales en memoria para el editor de desarrollo (vacío en producción).
const visualOverrides = new Map<string, TrackVisualProfile>();

/** Fija o limpia un perfil visual temporal en memoria (solo editor en desarrollo). */
export function setTrackVisualOverride(id: string, profile: TrackVisualProfile | null): void {
  if (!profile) {
    visualOverrides.delete(id);
  } else {
    visualOverrides.set(id, assertTrackVisualProfile(profile, id));
  }
}

/** Devuelve el perfil visual del circuito (o el estándar si el id no está registrado). */
export function getTrackVisual(id: string): TrackVisualProfile {
  return visualOverrides.get(id) ?? TRACK_VISUALS[id] ?? DEFAULT_TRACK_VISUAL;
}
