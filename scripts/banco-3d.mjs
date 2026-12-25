// Lanza banco.html en el Chrome de este equipo, con pantalla táctil de móvil, y saca el resumen. Sirve para comprobar que
// la prueba funciona y para comparar triángulos y llamadas; los FPS que valen son los del teléfono.
//   CIRCUITO_NAVEGADOR=chrome node scripts/banco-3d.mjs PRUEBA[:CIRCUITO[:CALIDAD[:lluvia]]] … [--cam=2] [--json]
import { createServer } from "vite";
import { abrir } from "./reconstruccion/navegador.mjs";
const casos = process.argv.slice(2).filter((a) => !a.startsWith("--")), cam = process.argv.find((a) => a.startsWith("--cam="))?.slice(6) ?? 2;
if (!casos.length) throw Error("Uso: banco-3d.mjs PRUEBA[:CIRCUITO[:CALIDAD[:lluvia]]] … [--cam=2] [--json]");
const s = await createServer({ server: { host: "127.0.0.1", port: Number(process.env.PUERTO ?? 5270), open: false, hmr: false, watch: null }, logLevel: "error" });
await s.listen();
const b = await abrir();
try {
  await Promise.all(casos.map(async (caso) => {
    const [prueba, c = "spa", q = 2, clima = "seco"] = caso.split(":");
    const x = await b.newContext({ viewport: { width: 412, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await x.newPage();
    p.on("pageerror", (e) => { console.error(caso, e.message); process.exitCode = 1; });
    await p.goto(`${s.resolvedUrls.local[0]}banco.html?auto=1&prueba=${prueba}&c=${c}&q=${q}&clima=${clima}&cam=${cam}`);
    await p.waitForFunction(() => window.resultado, null, { timeout: 1800000 });
    const r = await p.evaluate(() => window.resultado);
    if (process.argv.includes("--json")) console.log(JSON.stringify(r));
    else console.log(`${caso} · completa: ${r.completa}${r.error ? " · " + r.error : ""}\n` + r.resumen.map((v) => `  ${v.variante.padEnd(18)} ${v.fps} fps · p95 ${v.p95} · GPU ${v.picoGpuMB} MB · gesto ${v.primerGestoMs} ms · ` + Object.entries(v.camaras).map(([k, y]) => `${k} ${Math.round(y.triangulos / 1000)}k/${y.llamadas}`).join(" ")).join("\n"));
    if (!r.completa) process.exitCode = 1;
  }));
} finally { await b.close(); await s.close(); }
