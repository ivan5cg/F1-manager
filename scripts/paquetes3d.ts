// Cada lote reúne GLB que se piden juntos. Las piezas originales siguen disponibles
// para el editor, los clientes anteriores y el respaldo si falla una descarga.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { esEdificioPropio } from "../src/paddock/edificios3d";
import paddock from "../data/paddock.json";
import type { ManifiestoPesados } from "./pesados";
import type { Manifiesto } from "../src/ui/kit3d";

export function agruparPiezas(publicDir: string, outDir: string, pesados: ManifiestoPesados) {
  for (const grupo of ["kit", "paddock"]) {
    const dir = "assets/" + grupo;
    const ruta = dir + "/manifest.json";
    const man: Manifiesto = JSON.parse(readFileSync(join(publicDir, ruta), "utf8"));
    const guardar = (ruta: string, datos: Buffer) => {
      writeFileSync(join(outDir, ruta), datos);
      pesados.ficheros[ruta] = { h: createHash("sha1").update(datos).digest("hex").slice(0, 12), b: datos.length, g: "comun" };
    };
    const trozos: Buffer[] = [];
    let inicio = 0;
    for (const [clave, pieza] of Object.entries(man.piezas)) {
      const comun = grupo === "kit" ? /^(gradas|boxes|pista)\//.test(clave)
        : clave.startsWith("exterior/") && !esEdificioPropio(clave)
          && clave !== paddock.garajes.modulo && clave !== "exterior/macetero";
      if (!comun) continue;
      const glb = readFileSync(join(publicDir, dir, pieza.glb));
      pieza.intervalo = [inicio, inicio + glb.length];
      trozos.push(glb);
      inicio += glb.length;
    }
    const datos = Buffer.concat(trozos);
    const nombre = "comunes-" + createHash("sha1").update(datos).digest("hex").slice(0, 12) + ".bin";
    guardar(dir + "/" + nombre, datos);
    man.paquete = nombre;
    guardar(ruta, Buffer.from(JSON.stringify(man)));
  }
}
