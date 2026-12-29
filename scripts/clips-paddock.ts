// Ajusta los clips del paddock a los dos cuerpos y los guarda en personajes/v2/clips.bin (ver src/paddock/clipsListosV2.ts).
// Uso: npx tsx scripts/clips-paddock.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ordenaCaptura } from "../src/paddock/animacionesV2";
import { ajustaClips, empaquetaClips } from "../src/paddock/clipsListosV2";

const DIR = fileURLToPath(new URL("../public/assets/paddock/personajes/v2/", import.meta.url));
export const RUTA_CLIPS = `${DIR}clips.bin`;

/** Abre un .glb sin mallas ni texturas: para ajustar los clips basta con los huesos, y Node no sabe abrir imágenes. */
async function abre(fichero: string) {
  // @ts-expect-error Three no distribuye tipos para este cargador en la versión del juego.
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const b = readFileSync(DIR + fichero), largo = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + largo).toString("utf8"));
  for (const k of ["meshes", "skins", "materials", "textures", "images", "samplers", "extensionsUsed", "extensionsRequired"]) delete json[k];
  for (const n of json.nodes) { delete n.mesh; delete n.skin; }
  let texto = Buffer.from(JSON.stringify(json));
  texto = Buffer.concat([texto, Buffer.alloc((4 - (texto.length % 4)) % 4, 32)]);
  const resto = b.subarray(20 + largo), cab = Buffer.from(b.subarray(0, 20));
  cab.writeUInt32LE(20 + texto.length + resto.length, 8);
  cab.writeUInt32LE(texto.length, 12);
  return new GLTFLoader().parseAsync(Uint8Array.from(Buffer.concat([cab, texto, resto])).buffer, "");
}

export async function clipsRecienAjustados() {
  const [captura, hombre, mujer] = await Promise.all(["animaciones.glb", "hombre_hi.glb", "mujer_hi.glb"].map(abre));
  return ajustaClips(ordenaCaptura(captura.animations), hombre.scene, mujer.scene);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  void clipsRecienAjustados().then((c) => {
    const datos = empaquetaClips(c);
    writeFileSync(RUTA_CLIPS, datos);
    console.log(`clips.bin: ${Math.round(datos.length / 1024)} KB`);
  });
}
