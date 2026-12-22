// Defensas de los tramos que cortan o estrechan el recorrido de los coches por boxes.
// Uso: node --import tsx scripts/reconstruccion/carril-boxes.mjs ID
import {createServer} from "vite";
import {abrir} from "./navegador.mjs";
import reg from "./registro.ts";
import tramo from "../../src/ui/editor/tramoLocal.ts";
const {registro}=reg,{crearTramo}=tramo,id=process.argv[2],MINIMO=1.6;
const s=await createServer({server:{host:"127.0.0.1",port:5232,open:false,hmr:false,watch:null}});await s.listen();const b=await abrir();
let fallos=[];
try{
 const p=await b.newPage();await p.goto(s.resolvedUrls.local[0]+"vuelta.html?circuito="+id+"&auditar");await p.waitForFunction(()=>window.entorno3d&&window.vistaAuditoria,null,{timeout:120000});
 const ruta=await p.evaluate(()=>{const {boxes,W_REAL}=window.entorno3d;if(!boxes)return null;
  return Array.from({length:Math.ceil(boxes.totL)+1},(_,i)=>{const q=boxes.sample(i/boxes.totL,W_REAL,{});return [q.x,q.z,q.s]})});
 if(!ruta)console.log(id,"sin carril de boxes real");
 else{
  for(const [nombre,d] of Object.entries(registro(id)))for(const [k,l] of crearTramo(d).vallado.entries()){
   let peor=[Infinity];
   for(const [x,z,m] of ruta)for(let i=1;i<l.length;i++){
    const [a,c]=l[i-1],[e,f]=l[i],dx=e-a,dy=f-c,t=Math.max(0,Math.min(1,((x-a)*dx+(-z-c)*dy)/(dx*dx+dy*dy||1)));
    const r=Math.hypot(x-a-t*dx,-z-c-t*dy);if(r<peor[0])peor=[r,m];
   }
   if(peor[0]<MINIMO)fallos.push(nombre+" defensa "+k+" a "+peor[0].toFixed(1)+" m del carril, metro "+Math.round(peor[1]));
  }
  console.log(id,"carril de",Math.round(ruta.length),"m, de",Math.round(ruta[0][2]),"a",Math.round(ruta.at(-1)[2]),"·",fallos.length,"defensas invaden",fallos.join("\n"));
 }
}finally{await b.close();await s.close()}
if(fallos.length)process.exitCode=1;
