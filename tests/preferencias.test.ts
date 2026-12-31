// Los ajustes que se guardan se tienen que volver a leer: loadPrefs los copia uno a uno y es fácil olvidarse de alguno.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPrefs, savePrefs, SPEEDS } from "../src/ui/store";

const caja = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => caja.get(k) ?? null, setItem: (k: string, v: string) => void caja.set(k, v), removeItem: (k: string) => void caja.delete(k) } });

test("el modo rápido se guarda, se lee y se puede quitar", () => {
  assert.ok(!loadPrefs().modoRapido);
  savePrefs({ ...loadPrefs(), modoRapido: true });
  assert.equal(loadPrefs().modoRapido, true);
  savePrefs({ ...loadPrefs(), modoRapido: false });
  assert.ok(!loadPrefs().modoRapido);
});

test("loadPrefs lee todos los ajustes que existen", () => {
  const src = readFileSync(new URL("../src/ui/store.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const i = src.indexOf("export interface Prefs {"), tipo = src.slice(i, src.indexOf("\n}", i));
  const lee = src.slice(src.indexOf("export function loadPrefs"), src.indexOf("export function savePrefs"));
  const claves = [...tipo.matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]);
  assert.ok(claves.length > 20);
  assert.deepEqual(claves.filter((k) => !lee.includes(`o.${k}`)), []);
});

test("las velocidades que ofrece Ajustes son de las que admite el juego", () => {
  const src = readFileSync(new URL("../src/ui/ajustes.ts", import.meta.url), "utf8");
  const listas = [...src.matchAll(/\[([\d, ]+)\]\.map\(\(v\) => `<button type="button" data-vel-/g)].map((m) => m[1].split(",").map(Number));
  assert.equal(listas.length, 2);
  for (const v of listas.flat()) assert.ok(SPEEDS.includes(v), `×${v}`);
});
