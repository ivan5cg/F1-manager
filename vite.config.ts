import { defineConfig } from "vite";
// __BUILD__: versión de cada compilación (la usa el service worker para estrenar caché y borrar las viejas)
// banco.html: la prueba de rendimiento del 3D en el móvil (no la enlaza el juego)
export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  build: { rollupOptions: { input: { main: "index.html", banco: "banco.html" } } },
});
