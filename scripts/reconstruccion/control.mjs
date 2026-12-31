// Busca en el juego normal lo que no da error pero se ve mal: terreno sobre el asfalto, muros dentro de la pista,
// decorado en medio de la calle de boxes y entradas a boxes de la simulación que caen cuando el carril dibujado ya va detrás de un muro.
// Comprueba también que `boxes.boca` coincide con el carril dibujado.
// Falla si sale algo que no esté en control-base.json, donde están los fallos ya conocidos. Tarda medio minuto con los 31.
// Uso: node scripts/reconstruccion/control.mjs todos|ID,ID [--json] [--escribe]
//   --json saca la medida de cada circuito; --escribe apunta como conocido lo que salga (míralo antes en pantalla).
import {createServer} from "vite";
import {readdirSync,readFileSync,writeFileSync} from "node:fs";
import {abrir} from "./navegador.mjs";
import {comparar,ENTRADA_MINIMA} from "./control-zonas.mjs";
const cuales=process.argv[2];if(!cuales)throw Error("Uso: control.mjs todos|ID,ID");
const ids=cuales==="todos"?readdirSync("data/circuitos").filter(f=>f.endsWith(".json")).map(f=>f.slice(0,-5)):cuales.split(",");
const t0=Date.now(),s=await createServer({server:{host:"127.0.0.1",port:Number(process.env.PUERTO??5260),open:false,hmr:false,watch:null},logLevel:"error"});await s.listen();const b=await abrir();
const ruta="scripts/reconstruccion/control-base.json",base=JSON.parse(readFileSync(ruta,"utf8")),op=a=>process.argv.includes("--"+a);
const TEXTO={terreno:([a,c,v])=>`terreno sobre la calzada en ${a}–${c} m (${v} m)`,muros:([a,c,v])=>`muro ${v} m dentro de la pista en ${a}–${c} m`,calle:([a,c])=>`algo en medio de la calle de boxes, a ${a}–${c} m de donde empieza`,entrada:([v])=>`el muro de la entrada a boxes empieza ${v} m antes que la entrada de la simulación`,boca:([dice,mide])=>`boxes.boca dice ${dice} m y el carril se separa ${mide} m antes de la entrada`};
const texto=([k,...z])=>TEXTO[k](z);let conocidos=0;
try{const cola=ids.slice();
 await Promise.all(Array.from({length:Math.min(4,cola.length)},async()=>{while(cola.length){const id=cola.shift(),p=await b.newPage({viewport:{width:160,height:120}}),errores=[];
  p.on("pageerror",e=>errores.push(e.message));
  try{await p.goto(s.resolvedUrls.local[0]+"scripts/reconstruccion/control.html?circuito="+id);
   await p.waitForFunction(()=>window.control,null,{timeout:180000});const r=await p.evaluate(()=>window.control());
   if(op("json"))console.log(JSON.stringify(r));
   if(op("escribe")){
    const e=r.entrada.atrapados>ENTRADA_MINIMA?r.entrada.atrapados:0,d={...(r.terreno.length?{terreno:r.terreno}:{}),...(r.muros.length?{muros:r.muros}:{}),...(r.calle.length?{calle:r.calle}:{}),...(e?{entrada:e}:{}),...(r.boca.mal&&!r.boca.dice?{boca:r.boca.mide}:{})};
    if(Object.keys(d).length)base[id]=d;else delete base[id];
   }else{
    const {nuevos,resueltos}=comparar(r,base[id]);conocidos+=Object.keys(base[id]??{}).length?1:0;
    for(const n of nuevos){errores.push("NUEVO: "+texto(n))}
    for(const n of resueltos)console.error(id,"resuelto, quítalo de control-base.json:",texto(n));
   }
  }catch(e){errores.push(e.message.slice(0,300))}
  for(const e of errores)console.error(id,e);if(errores.length)process.exitCode=1;
  await p.close()}}));
 if(op("escribe"))writeFileSync(ruta,"{\n"+Object.keys(base).sort().map(k=>JSON.stringify(k)+": "+JSON.stringify(base[k])).join(",\n")+"\n}\n");
 console.error(ids.length+" circuitos en "+Math.round((Date.now()-t0)/1000)+" s · "+conocidos+" con fallos ya conocidos");
}finally{await b.close();await s.close()}
