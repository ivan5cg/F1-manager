// Capturas de los objetos de trackKit.ts y de las casetas (PLAN-BLENDER.md, bloque 4b), con el servidor de vite en marcha:
//   NODE_PATH=$(npm root -g) node poc3d/objetos_kit.cjs <circuito> <prefijo> [sitios.json]   (CERCA=1: de cerca; PORT: puerto)
// Sin sitios.json escribe sitios_<circuito>.json, para sacar el «antes» en los mismos sitios.
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const [c, pre, sf] = process.argv.slice(2);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto(`http://localhost:${process.env.PORT || 5199}/poc3d/prueba.html?c=${c}&q=2&f=20&sol=1&v=medio`);
  await p.waitForFunction(() => window.__done, null, { timeout: 300000 });
  let o = await p.evaluate(() => ({ kit: window.__dbg.objs.kit, casetas: window.__dbg.objs.casetas }));
  if (sf) o = JSON.parse(fs.readFileSync(sf, "utf8")); else fs.writeFileSync(`sitios_${c}.json`, JSON.stringify(o));
  const k = o.kit, shots = [];
  const led = k.led[2] || k.led[0]; if (led) shots.push(["led", led[0], { pos: [-14, 3, 0], look: [0, 3.5, led[1] * 10], fov: 45 }]);
  shots.push(["clasificacion", 26, { pos: [-30, 4, 0], look: [0, 9, k.clasificacion[0][1] * 12], fov: 45 }]);
  if (k.pantalla[0]) { const [s, sg] = k.pantalla[0]; shots.push(["pantalla", s, { pos: [-40, 5, 0], look: [0, 9, sg * 20], fov: 45 }]); }
  if (k.grua[0]) { const [s, sg] = k.grua[0]; shots.push(["grua", s, { pos: [-28, 4, 0], look: [0, 3, sg * 22], fov: 45 }]); }
  if (o.casetas?.[0]) { const [s, sg] = o.casetas[0]; shots.push(["caseta", s, { pos: [-14, 2.5, 0], look: [0, 1.5, sg * 14], fov: 45 }]); }
  if (process.env.CERCA) {
    shots.length = 0;
    if (led) shots.push(["led_cerca", led[0], { pos: [-7, 3, led[1] * 2], look: [0, 3.5, led[1] * 9], fov: 45 }]);
    shots.push(["clasificacion_cerca", 26, { pos: [34, 5, 0], look: [0, 9, k.clasificacion[0][1] * 11], fov: 50 }]);
    if (k.grua[0]) { const [s, sg] = k.grua[0]; shots.push(["grua_cerca", s, { pos: [-12, 4, sg * 4], look: [0, 3, sg * 22], fov: 50 }]); }
    if (o.casetas?.[0]) { const [s, sg] = o.casetas[0]; shots.push(["caseta_cerca", s, { pos: [-8, 2.2, sg * 4], look: [0, 1.5, sg * 13], fov: 50 }]); }
  }
  for (const [n, s, v] of shots) {
    await p.evaluate(([s, v]) => { window.__dbg.view = { ...v, s }; for (let i = 0; i < 6; i++) window.__m.draw(0.05, performance.now() + i * 50); }, [s, v]);
    await p.screenshot({ path: `${pre}_${c}_${n}.png`, timeout: 180000 });
  }
  console.log(c, JSON.stringify(o).slice(0, 300));
  await b.close();
})();
