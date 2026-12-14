// Exporta en JSON la geometría base de pista (buildTrack) y el perfil visual (TRACK_VISUALS) de un circuito
// para que scripts/circuitos/extrae.py genere el borrador editable `data/circuitos-src/<id>.json` sin duplicar lógica.
// Uso: npx tsx scripts/circuitos/exporta_visuals.ts <id>
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTrack } from "../../src/sim/track";
import { buildTrackData } from "../../src/ui/map3d/trazado";
import { getTrackVisual } from "../../src/ui/trackVisuals";
import { georefDesdePuntos } from "./esquema";

/** Construye los datos base del circuito (incluidas cotas con suavizado/overpass y peraltes de `trazado.ts`). */
export function generaVisualsCircuito(id: string) {
  const rawPath = join(process.cwd(), "data", "circuitos", `${id}.json`);
  const def = JSON.parse(readFileSync(rawPath, "utf8"));
  const tr = buildTrack(def);
  const td = buildTrackData(tr, id, null);
  const rel: number[] = Array.isArray(def.relieve?.m) ? def.relieve.m : [];
  const hMin = rel.length ? Math.min(...rel) : 0;
  const georef = georefDesdePuntos(tr.xs, tr.ys, tr.length, hMin);
  const visual = getTrackVisual(id);

  return {
    id,
    georef,
    fuenteTrazado: def.fuenteTrazado ?? "Desconocida",
    urbano: tr.street,
    urban: tr.urban,
    pista: {
      wReal: tr.wReal,
      ds: tr.ds,
      length: tr.length,
      xs: Array.from(tr.xs),
      ys: Array.from(tr.ys),
      wr: Array.from(tr.wr),
      curv: Array.from(tr.curv),
      cotas: Array.from(td.H),
      peraltes: Array.from(td.bank),
    },
    boxes: {
      lado: def.boxes?.lado === "izquierda" ? -1 : 1,
      invertido: Boolean(def.boxes?.invertido),
      entrada: tr.pit.entry,
      salida: tr.pit.exit,
      laneLength: tr.pit.laneLength,
    },
    visual,
  };
}

const esCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esCli) {
  const id = process.argv[2];
  if (!id) {
    console.error("Uso: npx tsx scripts/circuitos/exporta_visuals.ts <id>");
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(generaVisualsCircuito(id)));
}
