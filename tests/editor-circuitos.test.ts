import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { CIRCUITS } from "../src/ui/data";
import { getTrackVisual, setTrackVisualOverride } from "../src/ui/trackVisuals";
import { validarTrackVisualProfile } from "../src/ui/trackVisualsSchema";
import { buildTrackData } from "../src/ui/map3d/trazado";
import { detectarCurvas, GEOREF_BASE } from "../src/ui/editor/datosCircuitosEditor";
import {
  convertirGradasOsmAManuales,
  distanciaLibreObstaculos,
  encajarAlSoltar,
  type ObstaculosEntorno2D,
} from "../src/ui/editor/encaje";
import {
  aplicarCambioEnLote,
  borrarElementos,
  calcularAlineacionSimilitud,
  clonarPerfil,
  duplicarElementos,
  moverElemento,
  PilaHistorial,
  resumenCambios,
} from "../src/ui/editor/estado";
import { esOrigenPermitido } from "../src/ui/editor/origenDev";
import { analizarAvisos } from "../src/ui/editor/validacionViva";

const monzaDef = JSON.parse(readFileSync("data/circuitos/monza.json", "utf8"));
const monzaTrack = buildTrack(monzaDef);

test("detectarCurvas identifica curvas reales en Monza", () => {
  const curvas = detectarCurvas(monzaTrack, "monza");
  assert.ok(curvas.length >= 7, `Se esperaban >= 7 curvas en Monza, hay ${curvas.length}`);
  const nombres = curvas.map((c) => c.nombre).join(" | ");
  assert.ok(nombres.includes("Rettifilo"), `Falta Rettifilo en: ${nombres}`);
  assert.ok(nombres.includes("Roggia"), `Falta Roggia en: ${nombres}`);
  assert.ok(nombres.includes("Parabolica"), `Falta Parabolica en: ${nombres}`);
  for (const c of curvas) {
    assert.ok(c.inicio >= 0 && c.inicio <= monzaTrack.length);
    assert.ok(c.vertice >= 0 && c.vertice <= monzaTrack.length);
    assert.ok(c.salida >= 0 && c.salida <= monzaTrack.length);
  }
});

test("estado: deshacer/rehacer, duplicar, espejo, lote, borrar y resumenCambios", () => {
  const base = clonarPerfil(getTrackVisual("monza"));
  const hist = new PilaHistorial();

  hist.registrar(base);
  const { perfil: p1, nuevos } = duplicarElementos(base, [{ capa: "tirasGrava", indice: 0 }], true, 0);
  assert.equal(nuevos.length, 1);
  assert.equal((p1.gravelStrips ?? []).length, (base.gravelStrips ?? []).length + 1);

  const p2 = aplicarCambioEnLote(p1, [nuevos[0]], { width: 4.5 });
  const gCopia = p2.gravelStrips![nuevos[0].indice] as { side?: number; width?: number };
  assert.equal(gCopia.width, 4.5);

  const resumen = resumenCambios(base, p2);
  assert.ok(resumen.some((r) => r.seccion === "Tiras de grava" && r.detalle.includes("añadido")));

  const undo = hist.deshacer(p2);
  assert.ok(undo);
  assert.deepStrictEqual(undo, base);

  const redo = hist.rehacer(undo!);
  assert.ok(redo);
  assert.deepStrictEqual(redo, p2);

  const p3 = borrarElementos(p2, [nuevos[0]]);
  assert.equal((p3.gravelStrips ?? []).length, (base.gravelStrips ?? []).length);
});

test("calcularAlineacionSimilitud recupera escala, giro y traslación con 2 y 3 puntos", () => {
  const s = 1.4;
  const ang = (25 * Math.PI) / 180;
  const dx = 42;
  const dy = -18;
  const transf = (x: number, y: number) => ({
    srcX: x,
    srcY: y,
    dstX: s * (x * Math.cos(ang) - y * Math.sin(ang)) + dx,
    dstY: s * (x * Math.sin(ang) + y * Math.cos(ang)) + dy,
  });

  const fit2 = calcularAlineacionSimilitud([transf(100, 0), transf(-50, 120)]);
  assert.ok(fit2);
  assert.ok(Math.abs(fit2.scale - s) < 1e-3);
  assert.ok(Math.abs(fit2.rot - 25) < 0.05);
  assert.ok(Math.abs(fit2.dx - dx) < 0.1);
  assert.ok(Math.abs(fit2.dy - dy) < 0.1);

  const fit3 = calcularAlineacionSimilitud([transf(100, 0), transf(-50, 120), transf(20, -90)]);
  assert.ok(fit3);
  assert.ok(Math.abs(fit3.scale - s) < 1e-3);
  assert.ok(Math.abs(fit3.rot - 25) < 0.05);

  // Modo rígido (fijarEscala = true): mantiene scale = 1 aunque haya ruido en los clics
  const rAng = (-12 * Math.PI) / 180;
  const rigido = calcularAlineacionSimilitud(
    [
      { srcX: 200, srcY: 0, dstX: 200 * Math.cos(rAng) + 15, dstY: 200 * Math.sin(rAng) - 8 },
      { srcX: -180, srcY: 50, dstX: -180 * Math.cos(rAng) - 50 * Math.sin(rAng) + 18, dstY: -180 * Math.sin(rAng) + 50 * Math.cos(rAng) - 5 },
    ],
    true,
  );
  assert.ok(rigido);
  assert.equal(rigido.scale, 1);
  assert.ok(Math.abs(rigido.rot + 12) < 1.5);
});

test("GEOREF_BASE cubre los 31 circuitos con rotación y escala válidas", () => {
  const ids = readdirSync("data/circuitos")
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""));
  assert.equal(ids.length, 31);
  for (const id of ids) {
    const g = GEOREF_BASE[id];
    assert.ok(g, `Falta GEOREF_BASE para ${id}`);
    assert.ok(Number.isFinite(g.lat) && Math.abs(g.lat) <= 90, `lat inválida en ${id}`);
    assert.ok(Number.isFinite(g.lon) && Math.abs(g.lon) <= 180, `lon inválida en ${id}`);
    assert.ok(typeof g.rot === "number" && Number.isFinite(g.rot), `rot faltante en ${id}`);
    assert.ok(typeof g.scale === "number" && g.scale > 0.8 && g.scale < 1.2, `scale fuera de rango en ${id}: ${g.scale}`);
  }
});

test("analizarAvisos detecta grava bajo grada, barrera en pista, solape y fuera de rango", () => {
  const p = clonarPerfil(getTrackVisual("monza"));
  p.grandstands = [{ s0: 980, s1: 1050, side: 1, depth: 16, height: 12 }]; // solapa con tira de grava [970, 1055] lado +1
  p.wallMargins = [{ s0: 100, s1: 200, side: 1, margin: -10 }]; // acerca barrera sobre pista
  p.kerbZones = [
    ...(p.kerbZones ?? []),
    { s0: 910, s1: 980, side: -1, style: "flat" }, // solapa con Rettifilo [895, 1020]
    { s0: 9900, s1: 10100, side: 1, style: "flat" }, // fuera de rango
  ];

  const avisos = analizarAvisos(p, monzaTrack);
  assert.ok(avisos.some((a) => a.tipo === "grava_grada"), "Debe avisar grava bajo grada");
  assert.ok(avisos.some((a) => a.tipo === "barrera_pista"), "Debe avisar barrera que cruza pista");
  assert.ok(avisos.some((a) => a.tipo === "solape"), "Debe avisar solape de tramos");
  assert.ok(avisos.some((a) => a.tipo === "rango"), "Debe avisar valores fuera de rango");
});

test("la defensa en la franja del piano avisa sin impedir guardar; sobre el asfalto, lo impide", () => {
  const track = buildTrack(CIRCUITS.melbourne);
  const barrera = (margin: number) => {
    const p = clonarPerfil(getTrackVisual("melbourne"));
    p.wallMargins = [{ s0: 1993, s1: 2876, side: 0, margin }];
    return analizarAvisos(p, track).find((a) => a.tipo === "barrera_pista")?.severidad;
  };
  assert.equal(barrera(-1), undefined);
  assert.equal(barrera(-1.6), "aviso");
  assert.equal(barrera(-2.5), "error");
  const errores = analizarAvisos(getTrackVisual("melbourne"), track).filter((a) => a.severidad === "error");
  assert.deepEqual(errores.map((a) => a.mensaje), [], "Melbourne no se puede guardar desde el editor");
});

test("encajarAlSoltar recorta escapatoria de Campsa (Barcelona) antes de Tribuna N", () => {
  const bcnDef = JSON.parse(readFileSync("data/circuitos/barcelona.json", "utf8"));
  const bcnTrack = buildTrack(bcnDef);
  const bcnEnv = JSON.parse(readFileSync("public/assets/env-tracks/barcelona.json", "utf8"));
  const obs: ObstaculosEntorno2D = { gradasOsm: bcnEnv.gradas ?? [], edificiosOsm: bcnEnv.edificios ?? [] };
  const curvas = detectarCurvas(bcnTrack, "barcelona");
  const perfil = clonarPerfil(getTrackVisual("barcelona"));
  // Tramo de runoffZones de Campsa (alrededor de s0=2690, lado -1)
  const idxCampsa = (perfil.runoffZones ?? []).findIndex((r) => r[0] >= 2650 && r[0] <= 2760 && r[2] === -1);
  assert.ok(idxCampsa >= 0, "Falta escapatoria de Campsa en barcelona.json");
  const anchoInicial = perfil.runoffZones![idxCampsa][3];

  const res = encajarAlSoltar(perfil, { capa: "escapatorias", indice: idxCampsa }, bcnTrack, curvas, obs);
  const nueva = res.perfil.runoffZones![idxCampsa];
  assert.ok(nueva[3] < anchoInicial, `Se esperaba ancho recortado antes de Tribuna N, salió ${nueva[3]}`);
  assert.ok(res.mensajes.some((m) => m.includes("Tribuna N")), `Falta aviso de Tribuna N: ${res.mensajes.join(" | ")}`);

  // Con desactivado (Alt) no toca el perfil
  const libre = encajarAlSoltar(perfil, { capa: "escapatorias", indice: idxCampsa }, bcnTrack, curvas, obs, {
    desactivado: true,
  });
  assert.equal(libre.perfil.runoffZones![idxCampsa][3], anchoInicial);
  assert.equal(libre.mensajes.length, 0);
});

test("encajarAlSoltar ajusta grava al borde del piano y fusiona tramos contiguos", () => {
  const obs: ObstaculosEntorno2D = { gradasOsm: [], edificiosOsm: [] };
  const curvas = detectarCurvas(monzaTrack, "monza");
  const p = clonarPerfil(getTrackVisual("monza"));
  p.kerbZones = [{ s0: 500, s1: 600, side: 1, style: "sawtooth", width: 1.5, astroturf: true }];
  p.gravelZones = [
    { s0: 500, s1: 545, side: 1, startOffset: 0.5 }, // pisa piano (1.5 + 1.35 = 2.85)
    { s0: 552, s1: 600, side: 1, startOffset: 2.9 }, // hueco de 7 m respecto al anterior
  ];
  const res = encajarAlSoltar(p, { capa: "grava", indice: 0 }, monzaTrack, curvas, obs);
  assert.equal(res.perfil.gravelZones!.length, 1, "Debe fusionar ambos tramos de grava en uno");
  const g = res.perfil.gravelZones![0] as { s0: number; s1: number; startOffset?: number };
  assert.ok((g.startOffset ?? 0) >= 2.8, `startOffset esperado >= 2.8, salió ${g.startOffset}`);
  assert.ok(res.mensajes.some((m) => m.includes("piano")));
  assert.ok(res.mensajes.some((m) => m.includes("cerrado") || m.includes("unido")));
});

test("moverElemento desplaza sin cambiar longitud ni cruzar fuera de rango", () => {
  const p = clonarPerfil(getTrackVisual("monza"));
  const baseCount = p.gravelStrips!.length;
  const r0 = p.gravelStrips![0] as { s0: number; s1: number; side?: number };
  const span0 = r0.s1 - r0.s0;
  const pMov = moverElemento(p, { capa: "tirasGrava", indice: 0 }, 30, monzaTrack.length, -1);
  assert.equal(pMov.gravelStrips!.length, baseCount);
  const r1 = pMov.gravelStrips![0] as { s0: number; s1: number; side?: number };
  assert.ok(Math.abs(r1.s1 - r1.s0 - span0) < 0.25);
  assert.equal(r1.side, -1);
});

test("esOrigenPermitido valida Origin contra Host en el endpoint de desarrollo", () => {
  assert.equal(esOrigenPermitido("http://localhost:5173", "localhost:5173"), true);
  assert.equal(esOrigenPermitido("http://127.0.0.1:4173", "127.0.0.1:4173"), true);
  assert.equal(esOrigenPermitido(undefined, "localhost:5173"), false);
  assert.equal(esOrigenPermitido("https://evil.example", "localhost:5173"), false);
  assert.equal(esOrigenPermitido("http://localhost:9999", "localhost:5173"), false);
  assert.equal(esOrigenPermitido("file://", "localhost:5173"), false);
});

test("TrackGrandstandSpec valida campo opcional offset y ajusta distancia libre de obstáculos", () => {
  const base = clonarPerfil(getTrackVisual("monza"));
  base.grandstands = [{ s0: 400, s1: 520, side: -1, offset: 22.5, depth: 18, height: 12 }];
  assert.equal(validarTrackVisualProfile(base).ok, true);

  const neg = clonarPerfil(base);
  neg.grandstands = [{ s0: 400, s1: 520, side: -1, offset: -2 }];
  assert.equal(validarTrackVisualProfile(neg).ok, false);

  const lejos = clonarPerfil(base);
  lejos.grandstands = [{ s0: 400, s1: 520, side: -1, offset: 200 }];
  assert.equal(validarTrackVisualProfile(lejos).ok, false);

  const libre = distanciaLibreObstaculos(monzaTrack, base, { gradasOsm: [], edificiosOsm: [] }, 420, 500, -1);
  assert.equal(libre.maxDistM, 20);
  assert.ok(libre.motivo?.includes("grada #1"));
});

test("convertirGradasOsmAManuales convierte Tribuna N en Barcelona y se puede deshacer", () => {
  const bcnDef = JSON.parse(readFileSync("data/circuitos/barcelona.json", "utf8"));
  const bcnTrack = buildTrack(bcnDef);
  const bcnEnv = JSON.parse(readFileSync("public/assets/env-tracks/barcelona.json", "utf8"));
  const gradas = convertirGradasOsmAManuales(bcnEnv.gradas ?? [], bcnTrack);
  assert.ok(gradas.length >= 2, `Se esperaban >= 2 gradas convertidas en Barcelona, hay ${gradas.length}`);
  const tribunaN = gradas.find((g) => g.s0 <= 2850 && g.s1 >= 2730 && g.side === -1);
  assert.ok(tribunaN, "Falta Tribuna N convertida en Campsa");
  assert.ok(tribunaN.s1 > tribunaN.s0);
  assert.ok(typeof tribunaN.offset === "number" && tribunaN.offset > 5 && tribunaN.offset < 40);

  const base = clonarPerfil(getTrackVisual("barcelona"));
  const hist = new PilaHistorial();
  hist.registrar(base);
  const editado = clonarPerfil(base);
  editado.grandstands = gradas;
  editado.ignoreOsmGradas = true;
  assert.equal(validarTrackVisualProfile(editado).ok, true);
  assert.deepStrictEqual(hist.deshacer(editado), base);
});

test("los puentes admiten pilares medidos, juntos y con su ángulo", () => {
  const con = (b: object) => validarTrackVisualProfile({ ...clonarPerfil(getTrackVisual("austin")), bridges: [{ s: 1139, brand: 1, ...b }] }).ok;
  assert.equal(con({}), true);
  assert.equal(con({ right: 27, left: 42, angle: -8, cantilever: 1 }), true);
  assert.equal(con({ right: 27, left: 42, cantilever: 1, cantileverNormal: -1 }), true);
  assert.equal(con({ cantileverNormal: -1 }), false);
  assert.equal(con({ right: 27 }), false);
  assert.equal(con({ right: 27, left: 0 }), false);
  assert.equal(con({ right: 27, left: 42, angle: 80 }), false);
  assert.equal(con({ angle: 8 }), false);
});

test("buildTrackData respeta runoffZones estrechas por debajo de la escapatoria automática", () => {
  const bcnDef = JSON.parse(readFileSync("data/circuitos/barcelona.json", "utf8"));
  const bcnTrack = buildTrack(bcnDef);
  const bcnEnv = JSON.parse(readFileSync("public/assets/env-tracks/barcelona.json", "utf8"));
  const p = clonarPerfil(getTrackVisual("barcelona"));
  const idxCampsa = (p.runoffZones ?? []).findIndex((r) => r[0] >= 2650 && r[0] <= 2760 && r[2] === -1);
  assert.ok(idxCampsa >= 0);
  p.runoffZones = p.runoffZones!.map((r, idx) => (idx === idxCampsa ? [2690, 2930, -1, 15.1] : r));
  setTrackVisualOverride("barcelona", p);
  try {
    const T = buildTrackData(bcnTrack, "barcelona", bcnEnv, 2.15);
    const iApex = Math.round(2810 / T.ds);
    assert.ok(T.rO[iApex] <= 16.5 && T.rO[iApex] >= 13.5, `rO en Campsa esperado ~15.1 m, salió ${T.rO[iApex]}`);
  } finally {
    setTrackVisualOverride("barcelona", null);
  }
});

test("noTreeZones admite [s0, s1, lado, metros] y rechaza lo demás", () => {
  const con = (noTreeZones: unknown) => validarTrackVisualProfile({ ...clonarPerfil(getTrackVisual("austin")), noTreeZones }).ok;
  assert.equal(con([[900, 1250, 0, 50], [5400, 100, -1, 20]]), true);
  assert.equal(con([[900, 1250, 2, 50]]), false);
  assert.equal(con([[900, 1250, 0]]), false);
  assert.equal(con([900, 1250, 0, 50]), false);
});

test("ningún circuito publicado tiene errores que impidan guardar en el editor", () => {
  const malos = Object.keys(CIRCUITS).flatMap((id) =>
    analizarAvisos(getTrackVisual(id), buildTrack(CIRCUITS[id as keyof typeof CIRCUITS]))
      .filter((a) => a.severidad === "error")
      .map((a) => `${id}: ${a.mensaje}`));
  assert.equal(Object.keys(CIRCUITS).length, 31);
  assert.deepEqual(malos, []);
});
