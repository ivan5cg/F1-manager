// Melbourne sin reconstrucción: las defensas medidas (`sinTramos`) mandan solo cuando no hay tramos.
import test from "node:test";
import assert from "node:assert/strict";
import { CIRCUITS } from "../src/ui/data";
import { buildTrack } from "../src/sim/track";
import { buildTrackData } from "../src/ui/map3d/trazado";
import { getTrackVisual, setTrackVisualOverride } from "../src/ui/trackVisuals";
import { cambiosSinTramos } from "../src/ui/map3d/sinTramos";
import { aplicarCambioEnLote, guardarListaCapa } from "../src/ui/editor/estado";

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

/** Construye el circuito sin tramos con ese perfil, pasado antes por JSON como al guardarlo y recargarlo. */
function conPerfil(perfil: unknown) {
  const track = buildTrack(CIRCUITS.melbourne) as any;
  setTrackVisualOverride("melbourne", JSON.parse(JSON.stringify(perfil)));
  try { return buildTrackData(track, "melbourne", null) as any; }
  finally { setTrackVisualOverride("melbourne", null); }
}
const marcados = (T: any) => (T.sueloEditado as Uint8Array[]).map((m) => Array.from(m, (x, i) => (x ? Math.round(i * T.ds) : -1)).filter((s) => s >= 0));

test("sin cambios en las capas mandan las medidas en toda la vuelta", () => {
  const vis = getTrackVisual("melbourne"), T = conPerfil(vis);
  assert.deepEqual(marcados(T), [[], []]);
  assert.equal(T.escapatoriaBaseEditada, false);
});

test("cambiar una escapatoria en el editor se ve sin tramos, solo en su trecho, y sigue tras recargar", () => {
  const vis = getTrackVisual("melbourne"), antes = conPerfil(vis);
  // la primera de 24 m; sus metros se leen de ella, que trasladar la meta los cambia
  const i = vis.runoffZones!.findIndex((z) => z[3] === 24), [s0, s1] = vis.runoffZones![i];
  const editado = aplicarCambioEnLote(vis, [{ capa: "escapatorias", indice: i }], { width: 2 });
  const T = conPerfil(editado), en = (T0: any, s: number) => T0.rO[Math.floor(s / T0.ds)] + T0.rP[Math.floor(s / T0.ds)];
  const [izq, der] = marcados(T);
  assert.ok(izq.some((s) => Math.abs(s - (s0 + s1) / 2) < 4));
  assert.ok(izq.every((s) => s > s0 - 20 && s < s1 + 20));
  assert.deepEqual(der, []);
  assert.notDeepEqual([...T.rO, ...T.rP], [...antes.rO, ...antes.rP]);
  for (const s of [200, 2200, 4420]) assert.equal(en(T, s), en(antes, s), "cambia lejos de lo editado, en " + s);
  // deshacer el cambio devuelve las medidas
  assert.deepEqual(marcados(conPerfil(aplicarCambioEnLote(editado, [{ capa: "escapatorias", indice: i }], { width: 24 }))), [[], []]);
});

test("cambiar, borrar o añadir grava en el editor marca su trecho; la defensa medida no se mueve", () => {
  const vis = getTrackVisual("melbourne"), antes = conPerfil(vis), lista = [...vis.gravelZones!];
  for (const nueva of [lista.slice(1), [{ ...(lista[0] as object), startOffset: 12 }, ...lista.slice(1)], [...lista, { s0: 2200, s1: 2300, side: 1 }]]) {
    const T = conPerfil(guardarListaCapa(vis, "grava", nueva));
    assert.ok(marcados(T).flat().length > 10);
    for (const k of ["rO", "rP", "wOffO", "wOffP"]) assert.deepEqual(T[k], antes[k], k);
  }
});

test("cambiar el color de la escapatoria base se enseña", () => {
  const vis = getTrackVisual("melbourne");
  assert.equal(conPerfil({ ...vis, runoff: { ...vis.runoff, color: 0x224466 } }).escapatoriaBaseEditada, true);
});

test("una escapatoria partida por la meta al trasladarla no cuenta como cambio", () => {
  const vis = getTrackVisual("melbourne"), L = 5278.4, z = { s0: 5200, s1: 60, side: -1 as const, w: 9 };
  const base = { runoff: vis.runoff, runoffZones: [z] };
  const perfil = { ...vis, gravelZones: undefined, wallMargins: undefined, sinTramos: { ...vis.sinTramos!, base },
    runoffZones: [[5200, 5278, -1, 9], [0, 60, -1, 9]] as [number, number, -1, number][] };
  assert.deepEqual(cambiosSinTramos(perfil, L).defensa, []);
});
test("lo medido sigue en su sitio del plano, esté donde esté la meta", () => {
  // el metro 0 ha cambiado una vez (31-12-2026): si los metros no se renumeran, o se renumeran dos veces, esto se va 48 m
  const { xs, ys, ds } = buildTrack(CIRCUITS.melbourne) as any, vis = getTrackVisual("melbourne"), { grava, muro, base } = vis.sinTramos!;
  const cerca = (s: number, x: number, y: number, que: string) => {
    const i = Math.round(s / ds) % xs.length, d = Math.hypot(xs[i] - x, ys[i] - y);
    assert.ok(d < 4, `${que}: a ${d.toFixed(1)} m`);
  };
  cerca(grava![0].puntos[3].s, -373.9, -162.4, "trampa de la curva 1");
  cerca(muro.find((p) => p.side === -1 && p.d === 54)!.s, -377.8, -170.5, "defensa de la curva 1");
  for (const [que, z] of [["la del editor", vis.gravelZones![0]], ["la de referencia", base.gravelZones![0]]] as const) cerca((z as { s0: number }).s0, -358.5, -218.2, `grava, ${que}`);
});

test("la defensa se abre como la medida en las trampas de grava y no hace picos por dentro de las curvas", () => {
  const T = conPerfil(getTrackVisual("melbourne")), vis = getTrackVisual("melbourne");
  const d = (side: number, s: number) => {
    const i = Math.round(s / T.ds) % T.n, P = side === T.PS;
    return (vis.shoulderBase! - 1.08) * T.W_REAL * T.wr[i] + (P ? T.rP[i] + T.wOffP[i] : T.rO[i] + T.wOffO[i]);
  };
  for (const z of vis.sinTramos!.grava) {
    const p = z.puntos.reduce((a, b) => (b.hasta > a.hasta ? b : a));
    assert.ok(d(z.side, p.s) > p.hasta * 0.7, `grava de ${p.s} m: llega a ${d(z.side, p.s).toFixed(0)} de ${p.hasta} m`);
  }
  for (const side of [-1, 1]) for (let s = 0; s < T.L; s += 3) {
    const pico = Math.min(d(side, (s + T.L - 12) % T.L), d(side, (s + 12) % T.L)) - d(side, s);
    assert.ok(pico < 3, `pico de ${pico.toFixed(1)} m en ${s} m`);
  }
});
