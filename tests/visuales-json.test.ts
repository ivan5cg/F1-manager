import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_TRACK_VISUAL,
  ENV_TRACK_IDS,
  TRACK_VISUALS,
  getTrackVisual,
  setTrackVisualOverride,
} from "../src/ui/trackVisuals";
import {
  assertTrackVisualProfile,
  tuneles,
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

test("los 31 archivos de data/visuales/*.json cubren los mismos IDs que data/circuitos/ y pasan validarTrackVisualProfile", () => {
  const idsCircuitos = idsDeCircuitos();
  const idsVisuales = readdirSync(DIR_VISUALES)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
  assert.deepStrictEqual(idsVisuales, idsCircuitos);
  assert.deepStrictEqual(Object.keys(TRACK_VISUALS).sort(), idsCircuitos);

  for (const id of idsCircuitos) {
    const raw = JSON.parse(readFileSync(join(DIR_VISUALES, `${id}.json`), "utf8"));
    const res = validarTrackVisualProfile(raw, id);
    assert.equal(res.ok, true, `Esquema inválido en ${id}: ${res.errores.join("; ")}`);
    assertTrackVisualProfile(raw, id);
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

test("un circuito puede tener ninguno, uno o varios túneles", () => {
  assert.equal(tuneles({}).length, 0);
  assert.equal(tuneles(getTrackVisual("monaco")).length, 1);
  assert.equal(tuneles(getTrackVisual("madrid")).length, 2);
  const dos = { ...DEFAULT_TRACK_VISUAL, tunnel: [{ s0: 10, s1: 20 }, { s0: 30, s1: 40 }] };
  assert.equal(validarTrackVisualProfile(dos).ok, true);
  assert.ok(validarTrackVisualProfile({ ...dos, tunnel: [{ s0: 10, s1: 20 }, { s0: 30 }] }).ok === false);
});
