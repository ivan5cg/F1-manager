// Helpers puros para los avisos tácticos del muro (tráfico al salir de boxes y undercut ofensivo).

export interface RivalSalida {
  abrev: string;
  gap: number;
  player?: boolean;
}

export interface ResumenTraficoSalida {
  tipo: "limpio" | "justo" | "trafico";
  etiqueta: string;
  rival?: string;
  hueco?: number;
}

/** Clasifica dónde se reincorporaría el coche al salir de boxes respecto al primer rival delante. */
export function resumenTraficoSalida(at: number, others: readonly RivalSalida[]): ResumenTraficoSalida {
  let ahead: RivalSalida | null = null;
  let dist = Infinity;
  for (const r of others) {
    if (r.player || !Number.isFinite(r.gap)) continue;
    const d = at - r.gap;
    if (d >= 0 && d < dist) {
      dist = d;
      ahead = r;
    }
  }
  if (!ahead) return { tipo: "limpio", etiqueta: "Aire limpio" };
  if (dist < 1.8) return { tipo: "trafico", etiqueta: `Tráfico tras ${ahead.abrev}`, rival: ahead.abrev, hueco: dist };
  if (dist < 3.5) return { tipo: "justo", etiqueta: `Sale justo tras ${ahead.abrev}`, rival: ahead.abrev, hueco: dist };
  return { tipo: "limpio", etiqueta: "Aire limpio" };
}

export interface DatosUndercutAtaque {
  yaPidioParada: boolean;
  seco: boolean;
  tieneParada: boolean;
  vueltasHastaPlan: number;
  rivalEnPista: boolean;
  fase: string;
  gapNow: number;
  after: number;
}

/** Decide si mostrar el botón de undercut ofensivo en el muro. */
export function avisoUndercutAtaque(o: DatosUndercutAtaque): boolean {
  return !o.yaPidioParada
    && o.seco
    && o.tieneParada
    && o.vueltasHastaPlan <= 5
    && o.rivalEnPista
    && o.fase === "abierto"
    && o.gapNow < 25
    && o.after > 0.6;
}
