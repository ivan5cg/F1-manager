import { defineConfig, type Plugin } from "vite";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { anadeCargadores, generaManifiestoPesados } from "./scripts/pesados";
import { agruparPiezas } from "./scripts/paquetes3d";
import { validarTrackVisualProfile } from "./src/ui/trackVisualsSchema";
import { esOrigenPermitido } from "./src/ui/editor/origenDev";

// pesados.json: hash, peso y circuito de cada fichero de public/assets, para la caché pesada del service worker
function manifiestoPesados(): Plugin {
  let outDir = "dist", publicDir = "public";
  return {
    name: "manifiesto-pesados",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); publicDir = c.publicDir; },
    writeBundle() {
      const man = generaManifiestoPesados(publicDir);
      agruparPiezas(publicDir, outDir, man);
      anadeCargadores(outDir, man);
      writeFileSync(join(outDir, "pesados.json"), JSON.stringify(man));
    },
  };
}

// Endpoint solo en el servidor de desarrollo para leer/guardar data/visuales/<id>.json validado.
// Nunca se incluye en `vite build` ni en la PWA publicada.
function editorVisualesDev(): Plugin {
  let rootDir = process.cwd();
  return {
    name: "editor-visuales-dev",
    apply: "serve",
    configResolved(c) { rootDir = c.root; },
    configureServer(server) {
      server.middlewares.use("/__editor/visuales", (req, res, next) => {
        const urlPath = (req.url || "").split("?")[0].replace(/^\/+/, "");
        if (!/^[a-z0-9_-]+$/i.test(urlPath)) {
          if (!urlPath) return next();
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, errores: ["Identificador de circuito inválido."] }));
          return;
        }
        const id = urlPath;
        const circuitoPath = join(rootDir, "data", "circuitos", `${id}.json`);
        const visualPath = join(rootDir, "data", "visuales", `${id}.json`);
        if (!existsSync(circuitoPath)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, errores: [`Circuito desconocido: ${id}`] }));
          return;
        }
        if (req.method === "GET") {
          if (!existsSync(visualPath)) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, errores: [`No existe data/visuales/${id}.json`] }));
            return;
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(readFileSync(visualPath, "utf8"));
          return;
        }
        if (req.method === "POST") {
          if (!esOrigenPermitido(req.headers.origin, req.headers.host)) {
            res.statusCode = 403;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, errores: ["Origen no permitido para escritura local."] }));
            return;
          }
          const chunks: Buffer[] = [];
          let total = 0;
          req.on("data", (c: Buffer) => {
            total += c.length;
            if (total <= 2 * 1024 * 1024) chunks.push(c);
          });
          req.on("end", () => {
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            if (total > 2 * 1024 * 1024) {
              res.statusCode = 413;
              res.end(JSON.stringify({ ok: false, errores: ["Cuerpo demasiado grande."] }));
              return;
            }
            let parsed: unknown;
            try {
              parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, errores: ["JSON mal formado."] }));
              return;
            }
            const val = validarTrackVisualProfile(parsed, id);
            if (!val.ok) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, errores: val.errores }));
              return;
            }
            writeFileSync(visualPath, JSON.stringify(parsed, null, 2) + "\n", "utf8");
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, ruta: `data/visuales/${id}.json` }));
          });
          return;
        }
        next();
      });
    },
  };
}

// Los tramos de cada circuito reconstruido van juntos en un fichero, que solo se descarga con ?tramos=ID
function ficheroDeTramos(id: string) {
  const ruta = id.split("?")[0].replace(/\\/g, "/");
  if (!/\/data\/tramos\/.*\.json$/.test(ruta)) return;
  return `tramos-${ruta.includes("/vueltas/") ? basename(ruta, ".json") : JSON.parse(readFileSync(ruta, "utf8").replace(/^\uFEFF/, "")).id}`;
}

// __BUILD__: versión de cada compilación (la usa el service worker para estrenar la caché del shell y borrar las viejas)
// banco.html: la prueba de rendimiento del 3D en el móvil (se abre desde Ajustes)
export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  build: { rollupOptions: { input: { main: "index.html", banco: "banco.html" }, output: { manualChunks: ficheroDeTramos } } },
  plugins: [manifiestoPesados(), editorVisualesDev()],
});
