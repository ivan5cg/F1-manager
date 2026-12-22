import { chromium } from "playwright";
import { createRequire } from "node:module";
import { existsSync,readFileSync,writeFileSync,statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const cargar=createRequire(import.meta.url);
const { informe }=cargar("./evaluar.ts");
const id=process.argv[2]??"monza";
const perfiles=cargar("./registro.ts").registro(id);
const base="comparativas-locales/", resultados=[];
const navegador=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:"chrome"});
try{
  const pagina=await navegador.newPage();
  pagina.on("pageerror",e=>console.error(e));
  // Patrón conocido para detectar regresiones en las máscaras y en el IoU.
  await pagina.addScriptTag({path:"scripts/reconstruccion/medir.js"});
  const prueba=await pagina.evaluate(()=>{
    const c=document.createElement("canvas");
    c.width=c.height=64;
    const ctx=c.getContext("2d");
    const caras=[["41444a",0,0,64,0,64,64],["41444a",0,0,64,64,0,64]];
    ctx.fillStyle="#505050";ctx.fillRect(0,0,64,64);
    const igual=medir(c,caras,1).datos;
    ctx.fillStyle="#dccfb0";ctx.fillRect(0,0,32,64);
    const mitad=medir(c,caras,1).datos;
    return [igual.asfalto.iou,igual.grava.iou,mitad.asfalto.iou,mitad.grava.iou];
  });
  assert.deepEqual(prueba,[1,null,.5,0]);
  for(const [nombre,{desde,hasta}] of Object.entries(perfiles)){
    const dir=base+nombre+"/", captura=dir+"mosaico.png";
    if(!existsSync(dir+"foto.png"))throw Error("Falta "+dir+"foto.png");
    const render=existsSync(captura)&&statSync(captura).mtimeMs>=statSync("data/tramos/"+nombre+".json").mtimeMs;
    informe(nombre,render);
    const ruta=nombre+(render?"/comparar-3d.html":"/comparar.html");
    await pagina.goto(pathToFileURL(base+ruta).href);
    await pagina.waitForFunction(()=>!!window.metricas);
    const superficies=await pagina.evaluate(()=>window.metricas);
    const {media,maxima,muestras,fallos,errores}=JSON.parse(readFileSync(dir+"informe.json","utf8"));
    const cambios=render&&existsSync(dir+"cambios.html")&&statSync(dir+"cambios.html").mtimeMs>=statSync(captura).mtimeMs;
    resultados.push({nombre,desde,hasta,ruta,cambios,media,maxima,muestras,fallos:fallos.length,controles:errores.length,...superficies});
  }
}finally{await navegador.close()}
writeFileSync(base+(id==="monza"?"superficies":id+"-superficies")+".json",JSON.stringify(resultados,null,2));
writeFileSync(base+(id==="monza"?"Monza":id+"-superficies")+".html",readFileSync("scripts/reconstruccion/panel.html","utf8")
  .replaceAll("Monza",id).replaceAll("MONZA",id.toUpperCase()).replace("RESULTADOS_JSON",JSON.stringify(resultados)));
console.table(resultados.map(r=>({tramo:r.nombre,fallos:r.fallos,media:r.media?.toFixed(2),asfalto:r.asfalto.iou?.toFixed(2),grava:r.grava.iou?.toFixed(2)})));
