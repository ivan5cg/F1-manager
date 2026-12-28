// node scripts/probar-precarga.mjs spa [--paddock3d] [--durante | --perder]
// Mide desde el clic hasta que el navegador ha podido pintar la sesión.
// No se exige un tiempo fijo al equipo que ejecuta la prueba.
import assert from "node:assert/strict";
import { createServer } from "vite";
import { abrir } from "./reconstruccion/navegador.mjs";

const id = process.argv[2] ?? "spa";
const opcion = nombre => process.argv.includes("--" + nombre);
const paddock = opcion("paddock3d") ? "3d" : "2d";
const servidor = await createServer({ server: { host: "127.0.0.1", open: false, hmr: false, watch: null }, logLevel: "error" });
await servidor.listen();
const navegador = await abrir();
try {
  const pagina = await navegador.newPage({ viewport: { width: 412, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errores = [];
  pagina.on("pageerror", e => errores.push(e.message));
  await pagina.addInitScript(modo => {
    localStorage.setItem("muro-preferencias", JSON.stringify({ paddock: modo, mapa3d: true, calidad3d: 2 }));
    window.addEventListener("mapa3d-montando", e => { window.preparado = e.detail; });
    window.addEventListener("mapa3d-preparado", () => { window.listo = true; });
  }, paddock);
  await pagina.goto(servidor.resolvedUrls.local[0]);
  for (const selector of ["#gpnew", "[data-team]", "[data-circ=" + id + "]", "[data-fmt='0']", "[data-wx=seco]", "#go"]) {
    await pagina.locator(selector).first().click();
  }
  const lanzar = paddock === "3d" ? "#pdk-qbar [data-qcta=session]" : "#play";
  await pagina.waitForSelector(lanzar);
  await pagina.waitForFunction(() => window.preparado, null, { timeout: 60000 });
  if (!opcion("durante")) await pagina.waitForFunction(() => window.listo);
  if (opcion("perder")) {
    await pagina.evaluate(() => window.preparado.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
  }
  await pagina.evaluate(selector => {
    let inicio;
    document.addEventListener("click", e => {
      if (e.target.closest(selector + ", [data-cs=ok]")) inicio = performance.now();
    }, true);
    const observador = new MutationObserver(() => {
      if (!document.querySelector("#m3b.on")) return;
      observador.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(() => { window.demora = performance.now() - inicio; }));
    });
    observador.observe(document.body, { subtree: true, attributes: true, childList: true });
  }, lanzar);
  await pagina.click(lanzar);
  // El paddock pregunta si queremos dejar conversaciones pendientes.
  const confirmar = pagina.locator("[data-cs=ok]", { hasText: "Lanzar sesión" });
  if (await confirmar.isVisible()) await confirmar.click();
  await pagina.waitForFunction(() => window.demora > 0);
  const resultado = await pagina.evaluate(() => ({
    ms: Math.round(window.demora),
    reutilizado: document.querySelector("#map3d") === window.preparado,
    tiempo: window.__sesion.t,
  }));
  console.log(id, paddock, resultado);
  assert.equal(resultado.reutilizado, !opcion("perder"));
  assert.equal(resultado.tiempo, 0);
  await pagina.click("#m3b");
  await pagina.waitForSelector("#map");
  await pagina.click("#m3b");
  await pagina.waitForSelector("#m3b.on");
  assert.deepEqual(errores, []);
} finally {
  await navegador.close();
  await servidor.close();
}
