// Manifiesto de assets pesados para el service worker (PLAN-MAPAS-3D.md, fase 2, punto 1).
// Lo genera la compilación (vite.config.ts) en dist/pesados.json: cada fichero de public/assets con su hash
// de contenido, su peso y su grupo. El service worker guarda esos ficheros en una caché propia
// («muro-pesados») con el hash en la clave, así que sobreviven a las publicaciones del juego y solo se
// vuelven a bajar los que cambian. El grupo es el circuito (para la expulsión LRU) o «comun» (no se expulsa).
//
// Uso suelto: npx tsx scripts/pesados.ts [dirPublic]  → imprime el manifiesto.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export interface EntradaPesado {
  /** Hash corto del contenido (sha1, 12 hex). */
  h: string;
  /** Peso en bytes. */
  b: number;
  /** Circuito al que pertenece, o «comun». */
  g: string;
}

export interface ManifiestoPesados {
  version: 1;
  /** Clave: ruta relativa a la raíz publicada («assets/env-tracks/spa.json»). */
  ficheros: Record<string, EntradaPesado>;
}

/** Grupo de expulsión de un asset: el circuito si es de un circuito, «comun» si lo comparten todos. */
export function grupoDe(ruta: string): string {
  let m = /^assets\/env-tracks\/([a-z0-9_-]+)\.json$/i.exec(ruta);
  if (m) return m[1];
  m = /^assets\/(?:landmarks|circuitos)\/([a-z0-9_-]+)\/.+/i.exec(ruta);
  if (m) return m[1];
  return "comun";
}

/** Ficheros que no van a la caché pesada: licencias y notas (texto que nadie pide desde el juego). */
const FUERA = /(?:^|\/)(?:LICENCIA[^/]*|LEEME[^/]*|README[^/]*)$|\.(?:txt|md)$/i;

function recorre(dir: string, out: string[]) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) recorre(p, out);
    else if (e.isFile()) out.push(p);
  }
}

/** El código que abre los modelos: Three.js, sus cargadores y los descodificadores. */
const CARGADORES = /^(?:draco_|basis_|three\.|GLTFLoader|DRACOLoader|KTX2Loader|HDRLoader|SkeletonUtils|BufferGeometryUtils)[^/]*\.(?:js|wasm)$/;

/**
 * Apunta en el manifiesto los cargadores que ha compilado Vite. Casi nunca cambian, pero iban con el shell y se bajaban
 * enteros en cada publicación (~1 MB): hasta que llegaban, todo el 3D salía con los modelos de repuesto.
 */
export function anadeCargadores(outDir: string, man: ManifiestoPesados) {
  for (const f of readdirSync(join(outDir, "assets")).filter((x) => CARGADORES.test(x)).sort()) {
    const datos = readFileSync(join(outDir, "assets", f));
    man.ficheros[`assets/${f}`] = { h: createHash("sha1").update(datos).digest("hex").slice(0, 12), b: datos.length, g: "comun" };
  }
}

/** Calcula el manifiesto de public/assets (ordenado por ruta para que sea estable). */
export function generaManifiestoPesados(dirPublic: string): ManifiestoPesados {
  const lista: string[] = [];
  recorre(join(dirPublic, "assets"), lista);
  const ficheros: Record<string, EntradaPesado> = {};
  for (const abs of lista.sort()) {
    const ruta = relative(dirPublic, abs).split(sep).join("/");
    if (FUERA.test(ruta)) continue;
    const datos = readFileSync(abs);
    ficheros[ruta] = {
      h: createHash("sha1").update(datos).digest("hex").slice(0, 12),
      b: statSync(abs).size,
      g: grupoDe(ruta),
    };
  }
  return { version: 1, ficheros };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2] ?? join(process.cwd(), "public");
  console.log(JSON.stringify(generaManifiestoPesados(dir), null, 1));
}
