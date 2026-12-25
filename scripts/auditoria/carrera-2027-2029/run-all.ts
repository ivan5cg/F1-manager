// Lanza los 11 equipos reales en paralelo aprovechando los núcleos locales (os.cpus().length).
// Uso:
//   npx tsx scripts/auditoria/carrera-2027-2029/run-all.ts [--concurrencia=N] [--temporadas=3] [--rondas=N] [--continuar]
import { execFile } from "child_process";
import { existsSync, mkdirSync } from "fs";
import { cpus } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RES_DIR = join(HERE, "resultados");
mkdirSync(RES_DIR, { recursive: true });

const JOBS: [string, number, string][] = [
  ["mercedes", 101, "equilibrado"],
  ["ferrari", 202, "cazatalentos"],
  ["mclaren", 303, "chasis"],
  ["redbull", 404, "cazatalentos"],
  ["racingbulls", 505, "cantera"],
  ["alpine", 606, "motor"],
  ["haas", 707, "cantera"],
  ["audi", 808, "motor"],
  ["williams", 909, "equilibrado"],
  ["astonmartin", 1010, "cazatalentos"],
  ["cadillac", 1111, "fiabilidad"],
];

const args = process.argv.slice(2);
const val = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const flag = (k: string) => args.includes(`--${k}`);

const defaultCores = Math.max(1, Math.min(JOBS.length, cpus().length || 4));
const concurrency = Math.max(1, Number(val("concurrencia") ?? defaultCores));
const seasons = Number(val("temporadas") ?? 3);
const rounds = val("rondas") ? Number(val("rondas")) : undefined;
const resume = flag("continuar");

const queue = JOBS.filter(([team]) => !(resume && existsSync(join(RES_DIR, `${team}.json`))));
let active = 0;
let done = 0;
const t0 = Date.now();

function runJob(team: string, seed: number, profile: string): Promise<void> {
  return new Promise((resolve) => {
    const out = join(RES_DIR, `${team}.json`);
    const cliArgs = [
      "--import", "tsx",
      join(HERE, "run-team.ts"),
      team, String(seed), profile, out,
      `--seasons=${seasons}`,
      ...(rounds !== undefined ? [`--rounds=${rounds}`] : []),
    ];
    const child = execFile(process.execPath, cliArgs, { maxBuffer: 1 << 24 }, (err) => {
      done++;
      const mins = ((Date.now() - t0) / 60000).toFixed(1);
      console.log(`[LOTE ${done}/${queue.length} · ${mins}m] ${team} terminado${err ? ` (ERROR: ${err.message})` : ""}`);
      resolve();
    });
    child.stdout?.on("data", (d) => process.stdout.write(d));
    child.stderr?.on("data", (d) => process.stderr.write(`[${team} ERR] ${d}`));
  });
}

async function main() {
  if (!queue.length) {
    console.log("No hay equipos pendientes (ya existen todos en resultados/).");
    return;
  }
  console.log(`Auditoría 2027–${2026 + seasons}: ${queue.length} equipos × ${seasons} temporadas${rounds ? ` (${rounds} rondas)` : ""} · concurrencia ${concurrency} (CPUs detectadas: ${cpus().length})`);
  const pending = [...queue];
  const workers = Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
    while (pending.length) {
      const [team, seed, profile] = pending.shift()!;
      active++;
      await runJob(team, seed, profile);
      active--;
    }
  });
  await Promise.all(workers);
  console.log(`LOTE COMPLETADO en ${((Date.now() - t0) / 60000).toFixed(1)} min. Activos: ${active}`);
  console.log(`Para generar el informe ejecuta:\n  npx tsx scripts/auditoria/carrera-2027-2029/analyze.ts`);
}

void main();
