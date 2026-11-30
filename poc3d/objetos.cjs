// Capturas de los objetos de pista (PLAN-BLENDER.md, bloque 4): apunta la cámara a la torre de tele, el puesto de
// comisarios, el puente de publicidad, el pórtico de salida, un cartel de frenada y una torre de focos del circuito.
//   npx vite --port 5199  y luego  NODE_PATH=$(npm root -g) node poc3d/objetos.cjs <circuito> <prefijo> [calidad] [hora]
// Escribe <prefijo>_<circuito>_<objeto>.png; con CERCA=1, vistas de cerca (<objeto>_cerca); PORT cambia el puerto.
const { chromium } = require("playwright");
(async () => {
  const [c, pre, q = "2", h = ""] = process.argv.slice(2);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  p.on("console", (m) => { if (m.type() === "error") console.log(m.type(), m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${process.env.PORT || 5199}/poc3d/prueba.html?c=${c}&q=${q}&f=20&sol=1${h ? "&h=" + h : ""}&v=medio`);
  await p.waitForFunction(() => window.__done, null, { timeout: 300000 });
  const o = await p.evaluate(() => window.__dbg.objs);
  console.log(c, JSON.stringify(o));
  const shots = [];
  if (o.tv.length) o.tv[1] = o.tv[1] || o.tv[0];
  if (o.tv[1]) { const [s, sg] = o.tv[1]; shots.push(["tv", s, { pos: [-28, 5, 0], look: [0, 7, sg * 14], fov: 45 }]); }
  if (o.comisarios[0]) { const [s, sg] = o.comisarios[0]; shots.push(["comisarios", s, { pos: [-22, 3, 0], look: [0, 2, sg * 14], fov: 40 }]); }
  if (o.puente[0]) shots.push(["puente", o.puente[0][0], { pos: [-55, 3, 0], look: [0, 8, 0], fov: 45 }]);
  shots.push(["salida", 6, { pos: [-30, 3, 2], look: [0, 5, 0], fov: 45 }]);
  if (o.frenada[0] !== undefined) shots.push(["frenada", o.frenada[0], { pos: [-25, 2.5, 0], look: [0, 1, 0], fov: 50 }]);
  if (o.focos[2]) { const [s, sg] = o.focos[2]; shots.push(["focos", s, { pos: [-28, 4, 0], look: [0, 9, sg * 14], fov: 50 }]); }
  if (process.env.CERCA) {
    shots.length = 0;
    if (o.tv[1]) { const [s, sg] = o.tv[1]; shots.push(["tv_cerca", s, { pos: [-12, 9, sg * 4], look: [0, 9, sg * 16], fov: 45 }]); }
    if (o.comisarios[0]) { const [s, sg] = o.comisarios[0]; shots.push(["comisarios_cerca", s, { pos: [-9, 2.2, sg * 6], look: [0, 1.6, sg * 15], fov: 40 }]); }
    if (o.puente[0]) shots.push(["puente_cerca", o.puente[0][0], { pos: [-22, 2, 4], look: [0, 8, -4], fov: 50 }]);
    shots.push(["salida_cerca", 6, { pos: [-14, 2, 3], look: [0, 5.5, 0], fov: 50 }]);
    if (o.frenada[0] !== undefined) shots.push(["frenada_cerca", o.frenada[0], { pos: [-6, 1.5, 0], look: [0, 0.8, 0], fov: 60 }]);
    if (o.focos[2]) { const [s, sg] = o.focos[2]; shots.push(["focos_cerca", s, { pos: [-14, 6, 0], look: [0, 9, sg * 12], fov: 50 }]); }
  }
  for (const [k, s, v] of shots) {
    await p.evaluate(([s, v]) => { window.__dbg.view = { ...v, s }; for (let i = 0; i < 6; i++) window.__m.draw(0.05, performance.now() + i * 50); }, [s, v]);
    await p.screenshot({ path: `${pre}_${c}_${k}.png`, timeout: 180000 });
  }
  await b.close();
})();
