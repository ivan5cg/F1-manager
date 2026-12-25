import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { esEdificioPropio } from "../src/paddock/edificios3d";
import { agruparPiezas } from "../scripts/paquetes3d";
import { generaManifiestoPesados, type ManifiestoPesados } from "../scripts/pesados";
import type { Manifiesto } from "../src/ui/kit3d";
import { descargarPaquete } from "../src/ui/precarga3d";

test("los lotes de producción conservan cada GLB y el hash de la caché de la PWA", t => {
  const salida = mkdtempSync(join(tmpdir(), "muro-3d-"));
  t.after(() => rmSync(salida, { recursive: true, force: true }));
  const pesados: ManifiestoPesados = { version: 1, ficheros: {} };
  for (const grupo of ["kit", "paddock"]) mkdirSync(join(salida, "assets", grupo), { recursive: true });
  agruparPiezas("public", salida, pesados);
  assert.deepEqual(pesados, generaManifiestoPesados(salida));
  for (const grupo of ["kit", "paddock"]) {
    const dir = join("assets", grupo);
    const man: Manifiesto = JSON.parse(readFileSync(join(salida, dir, "manifest.json"), "utf8"));
    assert.ok(man.paquete);
    const lote = readFileSync(join(salida, dir, man.paquete));
    let fin = 0;
    for (const [clave, pieza] of Object.entries(man.piezas)) {
      const comun = grupo === "kit" ? /^(pista|boxes|gradas)\//.test(clave)
        : clave.startsWith("exterior/") && clave !== "exterior/macetero" && clave !== "exterior/garaje_modulo" && !esEdificioPropio(clave);
      assert.equal(!!pieza.intervalo, comun, clave);
      if (!pieza.intervalo) continue;
      assert.equal(pieza.intervalo[0], fin);
      assert.deepEqual(lote.subarray(...pieza.intervalo), readFileSync(join("public", dir, pieza.glb)), clave);
      fin = pieza.intervalo[1];
    }
    assert.ok(fin > 0);
    assert.equal(fin, lote.length);
  }
});

test("la precarga y la escena comparten una petición y admiten respaldo sin lote", async t => {
  const peticiones = t.mock.method(globalThis, "fetch", async (url: string) =>
    url === "kit.bin" ? new Response("glTF") : new Response(null, { status: 404 }));
  const a = descargarPaquete("kit.bin");
  assert.equal(a, descargarPaquete("kit.bin"));
  assert.equal((await a)?.byteLength, 4);
  assert.equal(await descargarPaquete("kit.bin"), await a);
  assert.equal(await descargarPaquete("ausente.bin"), null);
  assert.equal(await descargarPaquete("ausente.bin"), null); // reintento tras un fallo de red
  assert.equal(peticiones.mock.callCount(), 3);
});
