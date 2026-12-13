import { defineConfig, type Plugin } from "vite";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { generaManifiestoPesados } from "./scripts/pesados";

// pesados.json: hash, peso y circuito de cada fichero de public/assets, para la caché pesada del service worker
function manifiestoPesados(): Plugin {
  let outDir = "dist", publicDir = "public";
  return {
    name: "manifiesto-pesados",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); publicDir = c.publicDir; },
    writeBundle() {
      const man = generaManifiestoPesados(publicDir);
      writeFileSync(join(outDir, "pesados.json"), JSON.stringify(man));
    },
  };
}

// __BUILD__: versión de cada compilación (la usa el service worker para estrenar la caché del shell y borrar las viejas)
// banco.html: la prueba de rendimiento del 3D en el móvil (no la enlaza el juego)
export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  build: { rollupOptions: { input: { main: "index.html", banco: "banco.html" } } },
  plugins: [manifiestoPesados()],
});
