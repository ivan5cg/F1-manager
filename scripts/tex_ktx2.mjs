// Pasa una textura empaquetada (RGBA crudo: R claro/oscuro, GB relieve, A rugosidad) a KTX2 UASTC con zstd y mipmaps,
// que se queda comprimida también en la memoria de la GPU (~1 byte por píxel en vez de 4).
// La llama `python3 scripts/assets.py --alta`; necesita el codificador: npm i --no-save ktx2-encoder@0.6.0
//   node scripts/tex_ktx2.mjs entrada.rgba lado salida.ktx2
import { readFileSync, writeFileSync } from "node:fs";
let encodeToKTX2;
try { ({ encodeToKTX2 } = await import("ktx2-encoder")); }
catch { console.error("Falta el codificador: npm i --no-save ktx2-encoder@0.6.0"); process.exit(1); }
const [inp, lado, out] = process.argv.slice(2);
const raw = readFileSync(inp), n = +lado;
const log = console.log; console.log = () => {}; // el codificador escribe una línea por cada nivel de mipmap
const data = await encodeToKTX2(raw, {
  isUASTC: true, needSupercompression: true, generateMipmap: true, isYFlip: true,
  isSetKTX2SRGBTransferFunc: false, isPerceptual: false, uastcLDRQualityLevel: 2,
  imageDecoder: async () => ({ width: n, height: n, data: raw }),
});
console.log = log;
writeFileSync(out, data);
console.log(`  ${out.split("/").slice(-2).join("/")}: ${(data.length / 1024).toFixed(0)} KB`);
