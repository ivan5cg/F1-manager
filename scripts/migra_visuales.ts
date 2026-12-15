// Migra los perfiles visuales desde `TRACK_VISUALS` a `data/visuales/<id>.json` y los valida con el esquema.
// Uso:
//   npx tsx scripts/migra_visuales.ts            # genera/actualiza data/visuales/<id>.json desde TRACK_VISUALS
//   npx tsx scripts/migra_visuales.ts --verifica # valida los JSON en disco y comprueba igualdad con TRACK_VISUALS
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deepStrictEqual } from "node:assert";
import { TRACK_VISUALS } from "../src/ui/trackVisuals";
import { validarTrackVisualProfile } from "../src/ui/trackVisualsSchema";

const ROOT = process.cwd();
const DIR_VISUALES = join(ROOT, "data", "visuales");
const DIR_CIRCUITOS = join(ROOT, "data", "circuitos");
const soloVerifica = process.argv.includes("--verifica");

mkdirSync(DIR_VISUALES, { recursive: true });

const circuitoIds = readdirSync(DIR_CIRCUITOS)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();

let errores = 0;

if (!soloVerifica) {
  for (const [id, perfil] of Object.entries(TRACK_VISUALS)) {
    const val = validarTrackVisualProfile(perfil, id);
    if (!val.ok) {
      console.error(`Error de esquema al migrar ${id}:\n  ${val.errores.join("\n  ")}`);
      errores++;
      continue;
    }
    const ruta = join(DIR_VISUALES, `${id}.json`);
    writeFileSync(ruta, JSON.stringify(perfil, null, 2) + "\n", "utf8");
  }
  console.log(`Migrados ${Object.keys(TRACK_VISUALS).length} perfiles a data/visuales/.`);
}

for (const id of circuitoIds) {
  const ruta = join(DIR_VISUALES, `${id}.json`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    console.error(`No se pudo leer ${ruta}: ${(e as Error).message}`);
    errores++;
    continue;
  }
  const val = validarTrackVisualProfile(raw, id);
  if (!val.ok) {
    console.error(`Esquema inválido en ${ruta}:\n  ${val.errores.join("\n  ")}`);
    errores++;
    continue;
  }
  if (TRACK_VISUALS[id]) {
    try {
      deepStrictEqual(raw, TRACK_VISUALS[id]);
    } catch (e) {
      console.error(`Diferencia entre ${ruta} y TRACK_VISUALS[${id}]: ${(e as Error).message}`);
      errores++;
    }
  } else {
    console.error(`Falta ${id} en TRACK_VISUALS.`);
    errores++;
  }
}

if (errores > 0) {
  console.error(`Verificación fallida con ${errores} error(es).`);
  process.exit(1);
}
console.log(`Verificados ${circuitoIds.length} perfiles en data/visuales/ sin errores.`);
