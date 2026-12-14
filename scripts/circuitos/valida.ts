// Validador CLI de fuentes vectoriales (`data/circuitos-src/<id>.json`) y paquetes compilados
// (`public/assets/circuitos/<id>/{circuito.glb, meta.json}`).
// Uso: npx tsx scripts/circuitos/valida.ts <id | ruta.json> [...]
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { validaCircuitoMeta, validaCircuitoSrc } from "./esquema";

const args = process.argv.slice(2);
if (!args.length) {
  console.error("Uso: npx tsx scripts/circuitos/valida.ts <id | ruta.json> [...]");
  process.exit(1);
}

let fallos = 0;

function reporta(etiqueta: string, res: ReturnType<typeof validaCircuitoSrc>) {
  if (res.ok) {
    console.log(`OK   ${etiqueta}${res.avisos.length ? ` (${res.avisos.length} aviso/s)` : ""}`);
  } else {
    fallos++;
    console.error(`ERR  ${etiqueta}`);
    for (const e of res.errores) console.error(`     - ${e}`);
  }
  for (const a of res.avisos) console.warn(`     ! ${a}`);
}

for (const arg of args) {
  if (arg.endsWith(".json")) {
    const raw = JSON.parse(readFileSync(arg, "utf8"));
    const res = arg.endsWith("meta.json") ? validaCircuitoMeta(raw) : validaCircuitoSrc(raw);
    reporta(arg, res);
    continue;
  }

  const id = arg;
  const srcPath = join(process.cwd(), "data", "circuitos-src", `${id}.json`);
  if (!existsSync(srcPath)) {
    fallos++;
    console.error(`ERR  ${srcPath}: no existe el fichero fuente.`);
    continue;
  }
  const srcJson = JSON.parse(readFileSync(srcPath, "utf8"));
  const resSrc = validaCircuitoSrc(srcJson);
  if (srcJson?.id && srcJson.id !== id) {
    resSrc.ok = false;
    resSrc.errores.push(`El campo id (${srcJson.id}) no coincide con el argumento (${id}).`);
  }
  reporta(`data/circuitos-src/${id}.json`, resSrc);

  const metaPath = join(process.cwd(), "public", "assets", "circuitos", id, "meta.json");
  const glbPath = join(process.cwd(), "public", "assets", "circuitos", id, "circuito.glb");
  if (existsSync(metaPath)) {
    const metaJson = JSON.parse(readFileSync(metaPath, "utf8"));
    const resMeta = validaCircuitoMeta(metaJson);
    if (!existsSync(glbPath)) {
      resMeta.ok = false;
      resMeta.errores.push(`Falta ${glbPath} junto a meta.json.`);
    } else if (typeof metaJson?.bytesGlb === "number") {
      const realBytes = statSync(glbPath).size;
      if (realBytes !== metaJson.bytesGlb) {
        resMeta.ok = false;
        resMeta.errores.push(`bytesGlb en meta.json (${metaJson.bytesGlb}) no coincide con circuito.glb (${realBytes}).`);
      }
    }
    reporta(`public/assets/circuitos/${id}/meta.json`, resMeta);
  }
}

if (fallos > 0) process.exit(1);
