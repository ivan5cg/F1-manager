import { chromium } from "playwright";
import { createServer } from "vite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { informe } = createRequire(import.meta.url)("./evaluar.ts");

const nombre=process.argv[2];
if(!/^[a-z0-9-]+$/.test(nombre??"") || !existsSync("data/tramos/"+nombre+".json"))
  throw Error("Falta el tramo");
const base="comparativas-locales/"+nombre;
mkdirSync(base,{recursive:true});
const servidor=await createServer({server:{host:"127.0.0.1",port:5192,open:false}});
let navegador;
try {
  await servidor.listen();
  navegador=await chromium.launch({
    ...(existsSync(chromium.executablePath())?{}:{channel:"chrome"}),
    args:["--enable-unsafe-swiftshader"]
  });
  const pagina=await navegador.newPage({viewport:{width:1280,height:900}});
  const errores=[];
  pagina.on("pageerror",e=>{errores.push(e);console.error(e)});
  await pagina.goto(servidor.resolvedUrls.local[0]+"rettifilo.html?tramo="+nombre);
  await pagina.waitForSelector("button",{timeout:60000});
  await pagina.addStyleTag({content:"header,nav{display:none!important}"});
  for(const [i,titulo] of ["detalle","conjunto","aerea","frenada","vertice","salida"].entries()){
    await pagina.locator("button").nth(i).evaluate(b=>b.click());
    await pagina.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
    await pagina.screenshot({path:base+"/"+titulo+".png"});
  }
  if(existsSync(base+"/foto.png")){
    const {teselas}=JSON.parse(readFileSync("data/tramos/"+nombre+".json","utf8").replace(/^\uFEFF/,""));
    await pagina.setViewportSize({width:256*teselas[2],height:256*teselas[3]});
    await pagina.goto(servidor.resolvedUrls.local[0]+"rettifilo.html?tramo="+nombre+"&mosaico");
    await pagina.waitForSelector("button",{timeout:60000});
    await pagina.addStyleTag({content:"header,nav{display:none!important}"});
    await pagina.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
    await pagina.screenshot({path:base+"/mosaico.png"});
    informe(nombre,true);
  }
  if(errores.length) throw errores[0];
  console.log("Capturas en",base);
} finally {
  await navegador?.close();
  await servidor.close();
}

