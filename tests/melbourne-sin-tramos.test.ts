// Melbourne sin reconstrucción: las defensas medidas (`sinTramos`) mandan solo cuando no hay tramos.
import test from "node:test";
import assert from "node:assert/strict";
import { CIRCUITS } from "../src/ui/data";
import { buildTrack } from "../src/sim/track";
import { buildTrackData } from "../src/ui/map3d/trazado";
import { getTrackVisual, setTrackVisualOverride } from "../src/ui/trackVisuals";

test("las defensas medidas se aplican solo al circuito sin tramos", () => {
  const track = buildTrack(CIRCUITS.melbourne) as any, vis = getTrackVisual("melbourne");
  const conTramos = [{ tramo: {}, inicio: 0, fin: 0 }] as any;
  const distancia = (T: any, s: number, side: -1 | 1) => {
    const i = Math.floor(s / T.ds), O = side !== T.PS;
    return ((vis.shoulderBase! - 1.08) * track.wReal * T.wr[i]) + (O ? T.rO[i] + T.wOffO[i] : T.rP[i] + T.wOffP[i]);
  };
  const normal = buildTrackData(track, "melbourne", null) as any, reconstruido = buildTrackData(track, "melbourne", null, 2.15, conTramos) as any;
  // junto al lago la defensa está a un par de metros; en la trampa de la curva 12, a más de veinte
  assert.ok(distancia(normal, 2200, -1) < 3);
  assert.ok(distancia(normal, 4420, -1) > 20);
  setTrackVisualOverride("melbourne", { ...vis, sinTramos: undefined });
  try {
    const sin = buildTrackData(track, "melbourne", null, 2.15, conTramos) as any;
    for (const k of ["rO", "rP", "wOffO", "wOffP"]) assert.deepEqual(reconstruido[k], sin[k], k + " cambia con tramos");
  } finally { setTrackVisualOverride("melbourne", null); }
});
