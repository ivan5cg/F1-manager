// Lanza todos los tests de tests/*.test.ts con node --test.
// El comodín no se expande en cmd (Windows) y Node 20 no acepta comodines en --test, así que la lista
// se hace aquí. Los argumentos extra pasan a node --test (por ejemplo --test-name-pattern=gala).
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tests = readdirSync(path.join(raiz, "tests"))
  .filter((f) => f.endsWith(".test.ts"))
  .sort()
  .map((f) => path.join("tests", f));

const r = spawnSync(process.execPath, ["--import", "tsx", "--test", ...process.argv.slice(2), ...tests], {
  cwd: raiz,
  stdio: "inherit",
});
process.exit(r.status ?? 1);
