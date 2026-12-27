// Los archivos con @ts-nocheck se saltan la comprobación de tipos. Una variable sin definir en el dibujo no para el
// juego: el bucle de la sesión captura el error y la imagen se queda quieta. Aquí se buscan solo esos nombres.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";

const raiz = process.cwd();
const NOCHECK = /^\/\/ @ts-nocheck/m;
/** No existe el nombre, con o sin sugerencia, o falta en una propiedad abreviada. */
const SIN_DEFINIR = new Set([2304, 2552, 18004]);

test("ningún archivo sin comprobación de tipos usa variables sin definir", () => {
  const archivos = readdirSync(path.join(raiz, "src"), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts"))
    .map((f) => path.join(raiz, "src", f))
    .filter((f) => NOCHECK.test(readFileSync(f, "utf8")));
  assert.ok(archivos.some((f) => f.endsWith("map3d.ts")));
  const { config } = ts.readConfigFile(path.join(raiz, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent({ ...config, files: [], include: [] }, ts.sys, raiz);
  const host = ts.createCompilerHost(options);
  const leer = host.readFile;
  host.readFile = (f) => leer(f)?.replace(NOCHECK, "//");
  const original = host.getSourceFile;
  host.getSourceFile = (f, version, ...resto) => {
    if (!f.endsWith(".ts") || f.endsWith(".d.ts")) return original(f, version, ...resto);
    const texto = host.readFile(f);
    return texto === undefined ? undefined : ts.createSourceFile(f, texto, version, true);
  };
  const programa = ts.createProgram(archivos, options, host);
  const fallos = archivos.flatMap((f) => {
    const fuente = programa.getSourceFile(f);
    assert.ok(fuente, f);
    return programa.getSemanticDiagnostics(fuente).filter((d) => SIN_DEFINIR.has(d.code)).map((d) => {
      const { line } = fuente.getLineAndCharacterOfPosition(d.start!);
      return `${path.relative(raiz, f)}:${line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`;
    });
  });
  assert.deepEqual(fallos, []);
});
