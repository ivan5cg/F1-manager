// Inventario de datos disponibles en disco. No descarga recursos ni altera las pistas.
import { readFileSync } from "node:fs";
import { TRACK_VISUALS } from "../src/ui/trackVisuals";
import { buildTrack } from "../src/sim/track";

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, "utf8"));
const pistas = Object.entries(TRACK_VISUALS).map(([id, perfil]) => {
  const d = leer(`data/circuitos/${id}.json`);
  const entorno = leer(`public/assets/env-tracks/${id}.json`);
  const tr = buildTrack(d);
  const urbano = d.urbano !== undefined ? d.urbano === true : entorno.tipo === "urbano";
  const conCalle = entorno.pit?.length >= 6;
  const h: number[] = d.relieve?.m ?? [];
  return {
    id,
    longitud: Math.round(tr.length),
    cotas: h.length,
    desnivel: h.length ? (Math.max(...h) - Math.min(...h)).toFixed(1) : "—",
    paso: Math.round(entorno.paso),
    suelo: entorno.suelo === "dtm",
    ancho: !!d.ancho?.length,
    peraltes: perfil.bankings?.length ?? 0,
    calle: conCalle ? (urbano && !perfil.useOsmPit ? "urbana*" : "OSM") : "generada",
  };
});

const contar = (f: (p: typeof pistas[number]) => boolean) => pistas.filter(f).length;
console.log(`En los ${pistas.length} circuitos hay ${contar(p => p.cotas > 0)} perfiles de altura, ${contar(p => p.suelo)} entornos marcados como DTM, ${contar(p => p.ancho)} perfiles de anchura y ${contar(p => p.peraltes > 0)} circuitos con peraltes definidos. ${contar(p => p.calle === "OSM")} usan el trazado de boxes de OSM y ${contar(p => p.calle === "urbana*")} tienen una polilínea de boxes que el modo urbano deja sin usar.\n`);
console.log("| Circuito | Vuelta (m) | Cotas | Desnivel (m) | Rejilla (m) | DTM | Ancho | Peraltes | Calle de boxes |");
console.log("|---|---:|---:|---:|---:|:---:|:---:|---:|---|");
for (const p of pistas) {
  console.log(`| ${p.id} | ${p.longitud} | ${p.cotas} | ${p.desnivel} | ${p.paso} | ${p.suelo ? "sí" : "—"} | ${p.ancho ? "sí" : "—"} | ${p.peraltes} | ${p.calle} |`);
}
