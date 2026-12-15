import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import {
  DEFAULT_TRACK_VISUAL,
  ENV_TRACK_IDS,
  TRACK_VISUALS,
  getTrackVisual,
  setTrackVisualOverride,
} from "../src/ui/trackVisuals";
import {
  assertTrackVisualProfile,
  validarTrackVisualProfile,
} from "../src/ui/trackVisualsSchema";

const ROOT = process.cwd();
const DIR_CIRCUITOS = join(ROOT, "data", "circuitos");
const DIR_VISUALES = join(ROOT, "data", "visuales");

function idsDeCircuitos(): string[] {
  return readdirSync(DIR_CIRCUITOS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
}

test("los 31 circuitos tienen JSON visual válido y coincidente con getTrackVisual()", () => {
  const ids = idsDeCircuitos();
  assert.equal(ids.length, 31, "Se esperaban exactamente 31 circuitos en data/circuitos/");
  assert.equal(Object.keys(TRACK_VISUALS).length, 31);
  assert.equal(ENV_TRACK_IDS.size, 31);

  for (const id of ids) {
    const raw = JSON.parse(readFileSync(join(DIR_VISUALES, `${id}.json`), "utf8"));
    const res = validarTrackVisualProfile(raw, id);
    assert.equal(res.ok, true, `Esquema inválido en ${id}: ${res.errores.join("; ")}`);
    assert.deepStrictEqual(getTrackVisual(id), raw, `getTrackVisual(${id}) difiere del JSON en disco`);
    assert.deepStrictEqual(TRACK_VISUALS[id], raw, `TRACK_VISUALS[${id}] difiere del JSON en disco`);
    assert.ok(ENV_TRACK_IDS.has(id), `Falta ${id} en ENV_TRACK_IDS`);
  }

  assert.deepStrictEqual(getTrackVisual("circuito_inexistente"), DEFAULT_TRACK_VISUAL);
});

test("los 31 perfiles leídos de JSON son idénticos a los originales de d5d71d2", () => {
  let srcOriginal: string | null = null;
  try {
    srcOriginal = execFileSync("git", ["show", "d5d71d2:src/ui/trackVisuals.ts"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    // Si el historial git no está disponible (p. ej. clon superficial), se omite la comparación contra el commit.
    return;
  }

  const transpiled = ts.transpileModule(srcOriginal, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const exportsObj: Record<string, unknown> = {};
  const fn = new Function("exports", transpiled);
  fn(exportsObj);
  const originalVisuals = exportsObj.TRACK_VISUALS as Record<string, unknown>;
  assert.ok(originalVisuals && typeof originalVisuals === "object");

  const ids = idsDeCircuitos();
  assert.deepStrictEqual(Object.keys(TRACK_VISUALS).sort(), Object.keys(originalVisuals).sort());
  for (const id of ids) {
    assert.deepStrictEqual(
      getTrackVisual(id),
      originalVisuals[id],
      `El perfil leído para ${id} difiere del original en d5d71d2`,
    );
  }
});

test("setTrackVisualOverride permite sobrescribir y restaurar un perfil temporalmente", () => {
  const original = getTrackVisual("monza");
  const modificado = { ...original, floodlights: true };
  setTrackVisualOverride("monza", modificado);
  assert.equal(getTrackVisual("monza").floodlights, true);
  setTrackVisualOverride("monza", null);
  assert.deepStrictEqual(getTrackVisual("monza"), original);
});

test("validarTrackVisualProfile rechaza perfiles inválidos", () => {
  const base = {
    biome: "bosque",
    kerbs: [0xc21f24, 0xdeddd8],
    runoff: { mode: "grava", color: 0xc2b28b },
  };

  assert.equal(validarTrackVisualProfile(base).ok, true);
  assert.equal(validarTrackVisualProfile(null).ok, false);
  assert.equal(validarTrackVisualProfile({ ...base, biome: "selva" }).ok, false);
  assert.equal(validarTrackVisualProfile({ ...base, kerbs: [0xc21f24] }).ok, false);
  assert.equal(validarTrackVisualProfile({ ...base, kerbs: [0xc21f24, -1] }).ok, false);
  assert.equal(validarTrackVisualProfile({ ...base, claveDesconocida: 1 }).ok, false);
  assert.equal(
    validarTrackVisualProfile({
      ...base,
      barrierZones: [{ s0: 10, s1: 20, side: 2, type: "tecpro" }],
    }).ok,
    false,
  );
  assert.equal(
    validarTrackVisualProfile({
      ...base,
      barrierZones: [{ s0: 10, s1: 20, side: 1, type: "madera" }],
    }).ok,
    false,
  );
  assert.throws(() => assertTrackVisualProfile({ ...base, biome: "invalido" }, "test"));
});
