// Mide draw calls y triángulos del paddock 3D por grupo de la escena (banco de pruebas de PLAN-PADDOCK-REVISION M8).
//
// Necesita el servidor de desarrollo (npm run dev), porque solo en desarrollo la escena queda en window.__pdkEscena.
// Uso: node scripts/paddock/draws.cjs [url] [ancho] [alto] [puerto]
//   node scripts/paddock/draws.cjs "/?paddock=prueba&circuito=silverstone&q=2" 1280 720 5173
// Con WebGL por software los FPS no valen; los draw calls y triángulos sí.
const { chromium } = require("playwright");

(async () => {
  const [, , url = "/?paddock=prueba&circuito=silverstone&q=2", ancho = "1280", alto = "720", puerto = "5173"] = process.argv;
  const nav = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const pag = await nav.newPage({ viewport: { width: +ancho, height: +alto } });
  await pag.goto(`http://localhost:${puerto}${url}`);
  await pag.waitForFunction(() => window.__pdkEscena, null, { timeout: 60000 });
  await pag.waitForTimeout(Number(process.env.ESPERA ?? 8000));
  const r = await pag.evaluate(() => {
    const { scene, renderer } = window.__pdkEscena;
    const grupos = {};
    for (const top of scene.children) {
      let mallas = 0;
      let tris = 0;
      top.traverseVisible((o) => {
        if (!(o.isMesh || o.isLine || o.isPoints)) return;
        mallas++;
        const g = o.geometry;
        const n = g.index ? g.index.count : g.attributes.position?.count || 0;
        tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
      });
      const k = top.name || top.type;
      grupos[k] = grupos[k] || { mallas: 0, tris: 0 };
      grupos[k].mallas += mallas;
      grupos[k].tris += Math.round(tris);
    }
    return { info: renderer.info.render, grupos };
  });
  console.log(`draw calls ${r.info.calls} · triángulos ${r.info.triangles} (último fotograma, con sombras)`);
  for (const [k, v] of Object.entries(r.grupos).sort((a, b) => b[1].mallas - a[1].mallas)) {
    if (v.mallas) console.log(`  ${k.padEnd(26)} ${String(v.mallas).padStart(4)} mallas ${String(v.tris).padStart(8)} tris`);
  }
  await nav.close();
})();
