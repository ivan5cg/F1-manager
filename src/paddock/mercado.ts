// El mercado de fichajes de fuera de temporada (bloque 8b de PLAN-PADDOCK-3D.md): quién se sienta dónde en la escena
// escenas/mercado y en qué orden se ofrecen los candidatos. Funciones puras, sin Three.js, para poder probarlas.

/** Un tanteo o rumor del año (s.paddock.rumores, de los encuentros con pilotos rivales en el paddock). */
export interface RumorAnio {
  piloto: string;
  equipoOrigen: string;
  interes: number;
  estado: "tanteado" | "rumor" | "enfriado";
}

/** Un candidato del mercado tal como lo prepara nextSeason.ts (candidatosMercado). */
export interface CandidatoMercado {
  abrev: string;
  nombre: string;
  edad: number;
  ritmo: number;
  /** Equipo en el que está (null: libre o de la F2). */
  equipo: string | null;
  equipoId: string | null;
  serie?: string;
  /** Lo que pide al año (M). */
  pide: number;
  /** Cláusula para sacarlo de su equipo (M; 0 si acaba contrato o es libre). */
  clausula: number;
  valoracion: number;
  /** Lo tanteaste (o sonó para tu equipo) durante el año. */
  tanteo?: { estado: "tanteado" | "rumor"; interes: number };
  /** Etiqueta orientativa de proyección (p. ej. «Gran promesa», «En su techo»). */
  proyeccion?: string;
  proyeccionCls?: string;
  /** Id de la escudería de academia del piloto, si pertenece a alguna. */
  academia?: string | null;
  /** Relación del piloto con la academia del jugador. */
  afinidad?: "propia" | "socia" | "rival" | "libre";
  /** Prima de fichaje adicional sobre el salario (M; 0 para academia propia/socia o salarios bajos). */
  prima?: number;
  /** Si el piloto acepta fichar por el equipo del jugador. */
  acepta?: boolean;
  /** Motivo por el que el piloto rechaza fichar. */
  motivoRechazo?: string;
}

/** Los tanteos que siguen vivos al acabar el año, por nombre del piloto. */
export function tanteosVivos(rumores: readonly RumorAnio[] | undefined): Map<string, { estado: "tanteado" | "rumor"; interes: number }> {
  const m = new Map<string, { estado: "tanteado" | "rumor"; interes: number }>();
  for (const r of rumores ?? []) {
    if (r.estado === "enfriado") continue;
    const prev = m.get(r.piloto);
    if (!prev || r.interes > prev.interes || (r.estado === "tanteado" && prev.estado !== "tanteado")) {
      m.set(r.piloto, { estado: r.estado, interes: r.interes });
    }
  }
  return m;
}

/**
 * J6: rebaja de la cláusula de un piloto que tanteaste y quiere venir. Con interés 65 o más, paga el 80 %;
 * con 80 o más, el 60 %. Los rumores (sin tanteo tuyo) no rebajan nada.
 */
export function factorClausulaTanteo(t: { estado: "tanteado" | "rumor"; interes: number } | undefined): number {
  if (!t || t.estado !== "tanteado") return 1;
  return t.interes >= 80 ? 0.6 : t.interes >= 65 ? 0.8 : 1;
}

/**
 * Orden de los candidatos: primero los que tanteaste (los tanteos antes que los rumores, y de más a menos interés),
 * y luego el resto por valoración. Es el orden en que salen en la escena y en las listas del fin de temporada.
 */
export function ordenarCandidatos(cands: readonly CandidatoMercado[]): CandidatoMercado[] {
  const peso = (c: CandidatoMercado) => (c.tanteo ? (c.tanteo.estado === "tanteado" ? 2000 : 1000) + c.tanteo.interes : 0);
  return [...cands].sort((a, b) => peso(b) - peso(a) || b.valoracion - a.valoracion || a.abrev.localeCompare(b.abrev));
}

/**
 * Dónde se coloca cada candidato en el salón: en los sofás (SITIO_sentado_5 a _8) y en la barra (SITIO_de_pie_1 a _3),
 * como mucho siete, los primeros del orden. Las sillas de la mesa de negociación (SITIO_sentado_1 a _4) son para tus
 * pilotos y sus representantes.
 */
export const SITIOS_CANDIDATOS: readonly string[] = [
  "SITIO_sentado_5", "SITIO_sentado_6", "SITIO_de_pie_1", "SITIO_de_pie_2", "SITIO_de_pie_3", "SITIO_sentado_7", "SITIO_sentado_8",
];

/** Las sillas de la mesa: tus pilotos de cara a la puerta y sus representantes enfrente. */
export const SITIOS_MESA = { pilotos: ["SITIO_sentado_1", "SITIO_sentado_3"], agentes: ["SITIO_sentado_2", "SITIO_sentado_4"] } as const;

export function repartoMercado(cands: readonly CandidatoMercado[]): { sitio: string; c: CandidatoMercado }[] {
  return ordenarCandidatos(cands).slice(0, SITIOS_CANDIDATOS.length).map((c, i) => ({ sitio: SITIOS_CANDIDATOS[i], c }));
}
