import {chromium} from "playwright";
import {createServer} from "vite";
import {readFileSync,mkdirSync,existsSync,copyFileSync} from "node:fs";
const [id,fase,...lista]=process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(id)||!["antes","despues"].includes(fase))throw Error("Uso: ID antes|despues [tramos]");
const json=r=>JSON.parse(readFileSync(r,"utf8").replace(/^\uFEFF/,""));
const plan=json("data/tramos/vueltas/"+id+".json");
const dir="comparativas-locales/"+id+"/";
const servidor=await createServer({server:{host:"127.0.0.1",port:5195,open:false,hmr:false,watch:null}});
let navegador;
try{
 await servidor.listen();
 navegador=await chromium.launch({...(existsSync(chromium.executablePath())?{}:{channel:"chrome"}),args:["--enable-unsafe-swiftshader"]});
 const p=await navegador.newPage({viewport:{width:1080,height:608}});
 const errores=[];p.on("response",r=>{if(r.status()>=400)console.warn(r.status(),r.url())});
 p.on("pageerror",e=>{errores.push(e);console.error(e)});
 p.on("console",m=>{if(m.type()==="error")console.error(m.text().slice(0,200))});
 await p.goto(servidor.resolvedUrls.local[0]+"vuelta.html?circuito="+id+(fase==="antes"?"&original":""));
 await p.waitForFunction(()=>!!window.toma,null,{timeout:90000});
 await p.addStyleTag({content:"header,nav{display:none!important}"});
 const esperar=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
 const nombres=lista.length?lista:Object.keys(plan);
 for(const n of nombres){
   if(!plan[n])throw Error(n);
   const carpeta=dir+n+"/",d=json("data/tramos/"+n+".json");
   mkdirSync(carpeta,{recursive:true});
   if(fase==="antes"&&existsSync(carpeta+"antes.png")){
     if(!existsSync(carpeta+"foto.png"))copyFileSync("comparativas-locales/"+n+"/foto.png",carpeta+"foto.png");
     continue;
   }
   const [, ,w,h]=d.teselas;
   copyFileSync("comparativas-locales/"+n+"/foto.png",carpeta+"foto.png");
   await p.setViewportSize({width:256*w,height:256*h});
   await p.evaluate(n=>window.encuadrarMosaico(n),n);
   await esperar();
   await p.screenshot({path:carpeta+fase+".png"});
   if(fase==="despues")copyFileSync(carpeta+fase+".png","comparativas-locales/"+n+"/mosaico.png");
   console.log(n,fase);
 }
 await p.setViewportSize({width:1080,height:608});
 await p.evaluate(()=>window.dispatchEvent(new Event("resize")));
 for(const n of nombres){
   const d=json("data/tramos/"+n+".json"),s=plan[n].camara??(d.desde+d.hasta)/2;
   for(const [vista,metro] of [["aerea",s],["entrada",s-40],["abordo",s],["salida",s+65],["union",d.hasta-24]]){
     if(fase==="antes"&&existsSync(dir+n+"/"+fase+"-"+vista+".jpg"))continue;
     await p.evaluate(([n,v,m])=>window.toma(n,v==="aerea"?v:"abordo",m),[n,vista,Math.max(d.desde,Math.min(metro,d.hasta))]);
     await esperar();
     await p.screenshot({path:dir+n+"/"+fase+"-"+vista+".jpg",quality:91});
   }
   console.log("Cámaras",n);
 }
 if(errores.length)throw errores[0];
}finally{await navegador?.close();await servidor.close()}

