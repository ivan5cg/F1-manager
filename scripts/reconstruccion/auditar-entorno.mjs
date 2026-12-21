import {chromium} from "playwright";
import {createServer} from "vite";
import {existsSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {inspeccionarEntorno} from "./entorno.mjs";
import {panelEntorno} from "./panel-entorno.mjs";
import {panelBarreras} from "./panel-barreras.mjs";
const [fase,...args]=process.argv.slice(2);
const barreras=args.includes("--barreras");
const panel=barreras?panelBarreras:panelEntorno;
const ids=args.filter(s=>!s.startsWith("--"));
if(!["antes","despues","prueba"].includes(fase))throw Error("Falta antes, despues o prueba");
const circuitos=ids.length?ids:["barcelona","monza"];
if(circuitos.some(id=>!/^[a-z0-9-]+$/.test(id)))throw Error("Identificador inválido");
if(args.includes("--panel")){
  panel(circuitos);
  process.exit(0);
}
const servidor=await createServer({server:{host:"127.0.0.1",port:5198,open:false,hmr:false,watch:null}});
const leer=f=>JSON.parse(readFileSync(f,"utf8"));
let b;
try{
 await servidor.listen();
 b=await chromium.launch({...(existsSync(chromium.executablePath())?{}:{channel:"chrome"}),args:["--enable-unsafe-swiftshader"]});
 for(const id of circuitos){
  const dir="comparativas-locales/"+(barreras?"barreras":"entorno")+"/"+id+"/";
  mkdirSync(dir,{recursive:true});
  if(fase==="antes"&&existsSync(dir+"antes.json"))throw Error("Archiva la referencia anterior de "+id);
  const p=await b.newPage({viewport:{width:864,height:486}});
  const errores=[];
  p.on("pageerror",e=>errores.push(e.message));
  await p.goto(servidor.resolvedUrls.local[0]+(id==="monza"?"monza.html?tramos=monza":"vuelta.html?circuito="+id)+"&auditar");
  await p.waitForFunction(()=>window.entorno3d&&window.vistaAuditoria,null,{timeout:60000}).catch(e=>{throw Error(errores.join(" ")||e.message)});
  const r=await p.evaluate(inspeccionarEntorno,await p.evaluateHandle(()=>window.entorno3d));
  console.log(id,r.arboles,r.hallazgos.length);
  writeFileSync(dir+fase+".json",JSON.stringify(r,null,2));
  if(fase!=="prueba"){
    let casos=[];
    if(fase==="antes"){
      for(const h of r.hallazgos){
        if(barreras&&h.tipo!=="Defensas")continue;
        if(h.tipo==="soportes_frenada"&&r.hallazgos.some(a=>a.tipo.startsWith("Frenada")&&Math.hypot(a.x-h.x,a.z-h.z)<3))continue;
        if(h.tipo==="Defensas"&&casos.some(c=>c.tipo===h.tipo&&Math.hypot(c.x-h.x,c.z-h.z)<(barreras?22:36)))continue;
        casos.push(h);
      }
      writeFileSync(dir+"casos.json",JSON.stringify(casos,null,2));
    }else casos=leer(dir+"casos.json");
    await p.addStyleTag({content:"header,nav{display:none!important}"});
    for(const [i,h] of casos.entries()){
      await p.evaluate(async h=>{
        const {sample}=window.entorno3d;
        window.entorno3d.postes=h.tipo==="Poste nocturno";
        const s=h.s-Math.min(42,Math.max(20,h.dist*.94)),q=sample(s,{}),x=h.x-q.x,z=h.z-q.z;
        const yaw=Math.atan2(q.rx*x+q.rz*z,q.tx*x+q.tz*z)*180/Math.PI;
        const alta=h.tipo==="Defensas"||h.tipo==="Gradas";
        const altura=alta?Math.max(12,h.dist*.55):Math.max(2.6,h.dist*.13);
        const pitch=-Math.atan2(altura,Math.hypot(x,z))*180/Math.PI+2;
        window.vistaAuditoria.setCamara({modo:"abordo",s,altura,yaw,pitch,fov:alta?55:43});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      },h);
      await p.screenshot({path:dir+i+"-"+fase+".jpg",quality:90});
    }
  }
  if(errores.length)throw Error(errores.join(" "));
  await p.close();
 }
 if(fase==="despues")panel(circuitos);
}finally{await b?.close();await servidor.close()}
