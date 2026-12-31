import type { Track } from "../../sim/track";
import { validarTrackVisualProfile, type TrackVisualProfile } from "../trackVisualsSchema";
import {
  normalizarGrava,
  normalizarTiraGrava,
  obtenerListaCapa,
  leerRangoElemento,
  type CapaEditor,
  type RefElemento,
} from "./estado";

export type SeveridadAviso = "error" | "aviso";

export interface AvisoEditor {
  severidad: SeveridadAviso;
  tipo: "grava_grada" | "barrera_pista" | "solape" | "rango" | "esquema";
  mensaje: string;
  ref?: RefElemento;
  s?: number;
  side?: -1 | 0 | 1;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

function expandirIntervalos(s0: number, s1: number, L: number): [number, number][] {
  const a = mod(s0, L);
  const b = mod(s1, L);
  if (Math.abs(s1 - s0) >= L) return [[0, L]];
  if (s0 < 0 && s1 >= 0) return [[mod(s0, L), L], [0, mod(s1, L)]];
  if (a <= b) return [[a, b]];
  return [[a, L], [0, b]];
}

function intervalosSolapan(a0: number, a1: number, b0: number, b1: number, L: number): number | null {
  const ia = expandirIntervalos(a0, a1, L);
  const ib = expandirIntervalos(b0, b1, L);
  for (const [x0, x1] of ia) {
    for (const [y0, y1] of ib) {
      const lo = Math.max(x0, y0);
      const hi = Math.min(x1, y1);
      if (hi - lo > 0.5) return (lo + hi) * 0.5;
    }
  }
  return null;
}

function ladosCompatibles(a: -1 | 0 | 1, b: -1 | 0 | 1): boolean {
  return a === 0 || b === 0 || a === b;
}

/** Analiza en vivo posibles problemas geométricos o de esquema en el perfil visual. */
export function analizarAvisos(perfil: TrackVisualProfile, track: Track): AvisoEditor[] {
  const avisos: AvisoEditor[] = [];
  const L = track.length;

  // 1. Validación estricta del esquema
  const val = validarTrackVisualProfile(perfil);
  if (!val.ok) {
    for (const err of val.errores) {
      avisos.push({ severidad: "error", tipo: "esquema", mensaje: err });
    }
  }

  // 2. Grava bajo una grada (solape en s y mismo lado)
  const gravas = [
    ...(perfil.gravelZones ?? []).map((g, i) => ({ ...normalizarGrava(g), capa: "grava" as CapaEditor, idx: i })),
    ...(perfil.gravelStrips ?? []).map((g, i) => ({ ...normalizarTiraGrava(g), capa: "tirasGrava" as CapaEditor, idx: i })),
    ...(perfil.runoff.mode === "grava"
      ? (perfil.runoffZones ?? []).map((r, i) => ({ s0: r[0], s1: r[1], side: r[2], capa: "escapatorias" as CapaEditor, idx: i }))
      : []),
  ];
  const gradas = perfil.grandstands ?? [];
  for (let gi = 0; gi < gradas.length; gi++) {
    const gr = gradas[gi];
    for (const gv of gravas) {
      const sideG = gv.side ?? 0;
      if (!ladosCompatibles(sideG, gr.side)) continue;
      const sHit = intervalosSolapan(gv.s0, gv.s1, gr.s0, gr.s1, L);
      if (sHit === null) continue;
      if (gr.offset !== undefined) {
        // Si la grada tiene distancia explícita y ninguna escapatoria/tira solapada llega hasta ella, no invade
        if (gv.capa === "tirasGrava") {
          const wTira = 1.2 + ((gv as { width?: number }).width ?? 2.8);
          if (wTira <= gr.offset - 0.5) continue;
        } else {
          const escapes = (perfil.runoffZones ?? []).filter(
            (rz) => ladosCompatibles(rz[2], gr.side) && intervalosSolapan(rz[0], rz[1], gr.s0, gr.s1, L) !== null,
          );
          if (escapes.length > 0 && escapes.every((rz) => rz[3] <= gr.offset! - 0.5)) continue;
        }
      }
      avisos.push({
        severidad: "aviso",
        tipo: "grava_grada",
        mensaje: `Grava bajo la grada #${gi + 1} (${Math.round(gr.s0)}–${Math.round(gr.s1)} m, lado ${gr.side > 0 ? "+1" : "-1"}).`,
        ref: { capa: "gradas", indice: gi },
        s: sHit,
        side: gr.side,
      });
    }
  }

  // 3. Barrera que cruza o invade la pista (margen negativo excesivo en wallMargins).
  // Es una estimación: usa el ancho medio de la pista y las escapatorias de la simulación, que pueden
  // diferir de las dibujadas. Bloquea si la estimación sitúa la barrera sobre el asfalto o si el margen es
  // de −8 m o menos.
  const shoulderBase = perfil.shoulderBase ?? (track.street ? 1.32 : 1.55);
  const baseGap = (shoulderBase - 1.0) * track.wReal;
  const kerbW = perfil.kerbWidth ?? (track.street ? 0.9 : 1.35);
  const ds = track.ds || 1;
  (perfil.wallMargins ?? []).forEach((wm, idx) => {
    const a = Math.max(0, Math.floor(mod(wm.s0, L) / ds));
    const b = Math.min(track.runoff.length - 1, Math.ceil(mod(wm.s1, L) / ds));
    let minRunoff = Infinity;
    if (a <= b) {
      for (let i = a; i <= b; i++) minRunoff = Math.min(minRunoff, track.runoff[i] ?? 0);
    } else {
      minRunoff = 0;
    }
    if (!Number.isFinite(minRunoff)) minRunoff = 0;
    // Sobre el asfalto es un error. En la franja del piano solo avisa: el 3D no deja que la defensa la pise
    // (`wallPos`, en map3d.ts), y hay circuitos publicados con márgenes así.
    const hueco = baseGap + minRunoff + wm.margin;
    const error = hueco < 0 || wm.margin <= -8;
    if (error || hueco < kerbW * 0.5) {
      avisos.push({
        severidad: error ? "error" : "aviso",
        tipo: "barrera_pista",
        mensaje: error
          ? hueco < 0
            ? `El margen de muro #${idx + 1} (${wm.margin.toFixed(1)} m en ${Math.round(wm.s0)}–${Math.round(wm.s1)} m) pone la barrera sobre la pista (estimado).`
            : `El margen de muro #${idx + 1} (${wm.margin.toFixed(1)} m en ${Math.round(wm.s0)}–${Math.round(wm.s1)} m) es de −8 m o menos (estimado).`
          : `El margen de muro #${idx + 1} (${wm.margin.toFixed(1)} m en ${Math.round(wm.s0)}–${Math.round(wm.s1)} m) acerca la barrera al piano (estimado). El 3D mantiene libre el piano en el modo normal.`,
        ref: { capa: "margenMuro", indice: idx },
        s: (wm.s0 + wm.s1) * 0.5,
        side: wm.side,
      });
    }
  });

  // 4. Tramos solapados del mismo tipo y lado
  const capasTramo: { capa: CapaEditor; nombre: string }[] = [
    { capa: "pianos", nombre: "pianos" },
    { capa: "grava", nombre: "grava" },
    { capa: "tirasGrava", nombre: "tiras de grava" },
    { capa: "pintura", nombre: "asfalto pintado" },
    { capa: "escapatorias", nombre: "escapatorias" },
    { capa: "barreras", nombre: "barreras" },
    { capa: "margenMuro", nombre: "margen de muro" },
    { capa: "gradas", nombre: "gradas" },
  ];

  for (const { capa, nombre } of capasTramo) {
    const lista = obtenerListaCapa(perfil, capa);
    for (let i = 0; i < lista.length; i++) {
      const ra = leerRangoElemento(perfil, { capa, indice: i });
      if (!ra) continue;
      for (let j = i + 1; j < lista.length; j++) {
        const rb = leerRangoElemento(perfil, { capa, indice: j });
        if (!rb || !ladosCompatibles(ra.side, rb.side)) continue;
        const sHit = intervalosSolapan(ra.s0, ra.s1, rb.s0, rb.s1, L);
        if (sHit !== null) {
          avisos.push({
            severidad: "aviso",
            tipo: "solape",
            mensaje: `Tramos solapados en ${nombre}: #${i + 1} (${Math.round(ra.s0)}–${Math.round(ra.s1)} m) y #${j + 1} (${Math.round(rb.s0)}–${Math.round(rb.s1)} m).`,
            ref: { capa, indice: j },
            s: sHit,
            side: rb.side,
          });
        }
      }
    }
  }

  // 5. Valores fuera de rango en todas las capas
  for (const { capa, nombre } of [
    ...capasTramo,
    { capa: "salchichas" as CapaEditor, nombre: "salchichas" },
    { capa: "vallas" as CapaEditor, nombre: "pórticos" },
  ]) {
    const lista = obtenerListaCapa(perfil, capa);
    for (let i = 0; i < lista.length; i++) {
      const r = leerRangoElemento(perfil, { capa, indice: i });
      if (!r) continue;
      const permiteNeg = capa === "gradas";
      if (r.esPuntual) {
        if (r.s0 < 0 || r.s0 > L) {
          avisos.push({
            severidad: "error",
            tipo: "rango",
            mensaje: `Posición s=${r.s0.toFixed(1)} m fuera de vuelta [0, ${Math.round(L)} m] en ${nombre} #${i + 1}.`,
            ref: { capa, indice: i },
            s: mod(r.s0, L),
            side: r.side,
          });
        }
      } else {
        if ((!permiteNeg && r.s0 < 0) || r.s0 > L || r.s1 < 0 || r.s1 > L) {
          avisos.push({
            severidad: "error",
            tipo: "rango",
            mensaje: `Estación fuera de vuelta [0, ${Math.round(L)} m] en ${nombre} #${i + 1} (${Math.round(r.s0)}–${Math.round(r.s1)} m).`,
            ref: { capa, indice: i },
            s: mod(r.s0, L),
            side: r.side,
          });
        } else if (r.s0 >= r.s1 && !(r.s0 > L * 0.6 && r.s1 < L * 0.4)) {
          avisos.push({
            severidad: "aviso",
            tipo: "rango",
            mensaje: `Tramo invertido o nulo (s0 >= s1) en ${nombre} #${i + 1} (${Math.round(r.s0)}–${Math.round(r.s1)} m).`,
            ref: { capa, indice: i },
            s: mod(r.s0, L),
            side: r.side,
          });
        }
      }
      if (r.lateralM !== undefined) {
        if (capa === "pianos" && (r.lateralM < 0.3 || r.lateralM > 3.5)) {
          avisos.push({
            severidad: "aviso",
            tipo: "rango",
            mensaje: `Ancho de piano inusual (${r.lateralM.toFixed(2)} m) en pianos #${i + 1}.`,
            ref: { capa, indice: i },
            s: mod(r.s0, L),
            side: r.side,
          });
        } else if (capa === "gradas" && (r.lateralM < 4 || r.lateralM > 60)) {
          avisos.push({
            severidad: "aviso",
            tipo: "rango",
            mensaje: `Profundidad de grada fuera de lo normal (${r.lateralM.toFixed(1)} m) en gradas #${i + 1}.`,
            ref: { capa, indice: i },
            s: mod(r.s0, L),
            side: r.side,
          });
        }
      }
    }
  }

  return avisos;
}
