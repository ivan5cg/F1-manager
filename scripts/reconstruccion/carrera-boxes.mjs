// Corre sesiones enteras en el mapa 3D y mide el paso por boxes de cada coche: saltos, velocidad y aceleraciones
// imposibles, giros en seco, choques entre coches, mecánicos atropellados y contactos con muros.
// Uso: node scripts/reconstruccion/carrera-boxes.mjs ID[,ID…]|todos [semilla] [opciones]
//   --sin-tramos      el circuito como lo ven todos los jugadores (los reconstruidos se prueban con sus tramos)
//   --sesion=FP1|Q    libres o clasificación en vez de la carrera
//   --cola --roja     fuerza dobles paradas de tres equipos y una bandera roja (--roja=M, con el líder en el metro M)
//   --pista           mide también la distancia entre los coches dibujados en cada paso de la sesión
//   --fotos           fotografía una parada; --secuencia=entra|parado|garaje… guarda fotogramas seguidos
//   --camara=boxes|tele|seguir… graba la secuencia con esa cámara del juego
//   --salida=NOMBRE   guarda el informe en comparativas-locales/boxes/NOMBRE.json
import {createServer} from "vite";import {existsSync,mkdirSync,readdirSync,writeFileSync} from "node:fs";import {abrir} from "./navegador.mjs";
const arg=process.argv.slice(2),op=n=>{const a=arg.find(a=>a===`--${n}`||a.startsWith(`--${n}=`));return a&&(a.split("=")[1]??"1")};
const [cuales,semilla="42"]=arg.filter(a=>!a.startsWith("--")),ids=cuales==="todos"?readdirSync("data/circuitos").filter(f=>f.endsWith(".json")).map(f=>f.slice(0,-5)):cuales.split(",");
const reconstruido=id=>!op("sin-tramos")&&(id==="monza"||existsSync("data/tramos/vueltas/"+id+".json"));
const s=await createServer({server:{host:"127.0.0.1",port:Number(process.env.PUERTO??5240),open:false,hmr:false,watch:null},logLevel:"error"});await s.listen();const b=await abrir();
const informes=[],FALLOS=["saltos","teletransportes","frenadas","acelerones","giros","derrapes","choques","mecanicos","muros","movido"];
async function prueba(id){
 const p=await b.newPage({viewport:{width:900,height:560}}),errores=[],dir="comparativas-locales/"+id+"/carrera/";
 p.on("response",r=>{if(r.status()>=400)errores.push(r.status()+" "+r.url())});p.on("pageerror",e=>errores.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load/.test(m.text()))errores.push(m.text().slice(0,200))});
 const q=new URLSearchParams({circuito:id,semilla,sesion:op("sesion")??"RACE"});if(reconstruido(id))q.set("tramos",id);for(const k of ["cola","roja","pista"])if(op(k))q.set(k,op(k));
 await p.goto(s.resolvedUrls.local[0]+"scripts/reconstruccion/carrera-boxes.html?"+q);await p.waitForFunction(()=>window.lista,null,{timeout:180000});
 const hasta=async m=>{let r=false;while(!r)r=await p.evaluate(m=>window.avanzar(20000,m),m);return r};
 if(op("fotos")){mkdirSync(dir,{recursive:true});for(const m of ["entra","parado","sale"]){await hasta(m);for(const v of ["cenital","libre"]){const q=await p.evaluate(v=>window.foto(v),v);await p.screenshot({path:dir+m+"-"+v+".png"});console.log(m,v,...q)}}}
 if(op("secuencia")){const m=op("secuencia"),n=Number(op("fotogramas")??40),cada=Number(op("cada")??4),d=dir+m+(op("camara")?"-"+op("camara"):"")+"/";mkdirSync(d,{recursive:true});await hasta(m);
  const cam={modo:op("camara"),dist:Number(op("dist")??24),el:Number(op("el")??.6)};
  for(let i=0;i<n;i++){const r=await p.evaluate(([c,k])=>window.fotograma(c,k),[cada,cam]);if(!r)break;if(op("fija")&&!cam.centro){cam.centro=[r.x+r.tx*Number(op("fija")),r.y,r.z+r.tz*Number(op("fija"))];cam.az=Math.atan2(-r.tz,-r.tx)+Number(op("az")??.6)}await p.screenshot({path:d+String(i).padStart(3,"0")+".png"})}
  console.log(id,"secuencia en",d)}
 if(!op("fotos")&&!op("secuencia")||op("medir")){const t=Date.now();let r=false;while(r!=="fin")r=await p.evaluate(()=>window.avanzar(8000));
  const i=await p.evaluate(()=>window.informe());i.errores=errores;informes.push(i);
  console.log(id+(i.tramos?" (tramos)":""),i.tipo,"·",i.paradas,"paradas,",i.salidas,"salidas de garaje,",i.muestras,"posiciones,",Math.round((Date.now()-t)/1000)+" s");
  if(i.pista)console.log("  pista",JSON.stringify(i.pista));
  console.log("  zona de garajes (km/h): límite",i.vZona.limite,"· mediana",i.vZona.mediana,"· p95",i.vZona.p95,"· máx",i.vZona.max,"| muro más cercano",i.minimo,JSON.stringify(i.donde??""));
  for(const f of FALLOS)if(i[f].length)console.log("  "+f,i[f].length,JSON.stringify(i[f].slice().sort((a,b)=>b[3]-a[3]).slice(0,4)));
  if(i.objetos?.length)console.log("  objetos en la calle",JSON.stringify(i.objetos));
  if(i.fuera)console.log("  fuera de la calzada",i.fuera);if(errores.length)console.log("  ERRORES",errores.length,errores.slice(0,3).join(" | "));}
 await p.close()}
try{const cola=ids.slice();await Promise.all(Array.from({length:Math.min(4,cola.length)},async()=>{while(cola.length){const id=cola.shift();try{await prueba(id)}catch(e){console.log(id,"FALLO",e.message.slice(0,300));process.exitCode=1}}}));
 if(informes.length){const total=Object.fromEntries(FALLOS.map(f=>[f,informes.reduce((a,i)=>a+i[f].length,0)]));console.log("TOTAL",JSON.stringify({paradas:informes.reduce((a,i)=>a+i.paradas,0),salidas:informes.reduce((a,i)=>a+i.salidas,0),...total}));
  if(op("pista")){
   const suma=k=>+informes.reduce((a,i)=>a+i.pista[k],0).toFixed(3);
   const minimos=informes.map(i=>i.pista.minimo).filter(d=>d!==null);
   console.log("TOTAL PISTA",JSON.stringify({circuitos:informes.length,pasos:suma("pasos"),pares:suma("pares"),
    minimo:minimos.length?Math.min(...minimos):null,solapes:suma("solapes"),percances:suma("percances")}))}
  if(op("salida")){mkdirSync("comparativas-locales/boxes",{recursive:true});writeFileSync("comparativas-locales/boxes/"+op("salida")+".json",JSON.stringify(informes))}
  if(informes.some(i=>i.errores.length||i.muros.length))process.exitCode=1}
}finally{await b.close();await s.close()}
