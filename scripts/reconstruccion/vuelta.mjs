import { chromium } from "playwright";
import { createServer } from "vite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const cargar=createRequire(import.meta.url);
const { informe }=cargar("./evaluar.ts");
const { monza }=cargar("../../src/ui/editor/monza.ts");
const base="comparativas-locales";
mkdirSync(base,{recursive:true});
const servidor=await createServer({server:{host:"127.0.0.1",port:5193,open:false,hmr:false}});
let navegador;
try{
  await servidor.listen();
  navegador=await chromium.launch({
    ...(existsSync(chromium.executablePath())?{}:{channel:"chrome"}),args:["--enable-unsafe-swiftshader"]
  });
  const pagina=await navegador.newPage({viewport:{width:1280,height:900}});
  const errores=[];
  pagina.on("pageerror",e=>{errores.push(e);console.error(e)});
  await pagina.goto(servidor.resolvedUrls.local[0]+"monza.html?tramos=monza");
  await pagina.waitForFunction(()=>!!window.encuadrarMosaico,null,{timeout:90000});
  const esperar=()=>pagina.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
  await esperar();
  await pagina.screenshot({path:base+"/monza.png"});
  await pagina.locator("header button").nth(3).click();
  await esperar();
  await pagina.screenshot({path:base+"/planta.png"});
  await pagina.addStyleTag({content:"header,nav{display:none!important}"});
  const lista=process.argv.slice(2);
  for(const [nombre,d] of Object.entries(monza)){
    if(lista.length && !lista.includes(nombre)) continue;
    const carpeta=base+"/"+nombre;
    mkdirSync(carpeta,{recursive:true});
    await pagina.setViewportSize({width:256*d.teselas[2],height:256*d.teselas[3]});
    await pagina.evaluate(n=>window.encuadrarMosaico(n),nombre);
    await esperar();
    await pagina.screenshot({path:carpeta+"/mosaico.png"});
    informe(nombre,true);
    const leer=p=>readFileSync(carpeta+"/"+p);
    if(["antes/mosaico.png","cambios.json","propuesta.json"].every(p=>existsSync(carpeta+"/"+p)) &&
       leer("propuesta.json").equals(readFileSync("data/tramos/"+nombre+".json"))){
      const datos={nombre,resultados:JSON.parse(leer("cambios.json")),
        imagenes:["antes/mosaico.png","mosaico.png","foto.png"].map(p=>leer(p).toString("base64"))};
      const html=readFileSync("scripts/reconstruccion/cambios.html","utf8");
      writeFileSync(carpeta+"/cambios.html",html.replace("DATOS_JSON",()=>JSON.stringify(datos)));
    }
    console.log("Capturado",nombre);
  }
  if(errores.length)throw errores[0];
}finally{
  await navegador?.close();
  await servidor.close();
}
