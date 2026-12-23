// Mide la altura del suelo a lo largo del eje y la escribe en «relieve» de data/circuitos/ID.json. No cambia la
// simulación: el relieve solo se dibuja. Para circuitos cuyo relieve sale de un satélite que mide copas de árboles.
// Uso: npx tsx scripts/reconstruccion/relieve-eje.ts ID [--aplicar]
// Necesita en fuentes.json «suelo»: {nombre, identify}, con un servicio de ArcGIS que devuelva la altura de un punto.
import {readFileSync,writeFileSync} from "node:fs";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData,sampleTrack} from "../../src/ui/map3d/trazado";
import {proyeccion} from "../../src/ui/editor/proyeccion";
import {leer} from "./registro";
const [id,...op]=process.argv.slice(2),ruta=`data/circuitos/${id}.json`,fuente=leer("scripts/reconstruccion/fuentes.json")[id]?.suelo;
if(!fuente)throw Error("Falta «suelo» en fuentes.json para "+id);
const N=512,SUAVE=8; // muestras por vuelta y metros de suavizado: el modelo ya es suelo desnudo
const t:any=buildTrackData(buildTrack(leer(ruta)),id,null),lado=256*2**18,g=proyeccion({id,desde:0,hasta:0,teselas:[0,0,0,0,18]});
const puntos=Array.from({length:N},(_,i)=>{const q=sampleTrack(t,i*t.L/N,{}),[x,y]=g.pixel([q.x,-q.z]);return {y:q.y,lon:x/lado*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/lado)))*180/Math.PI}});
async function altura({lon,lat}:{lon:number;lat:number}):Promise<number>{
  const e=.0004,p=new URLSearchParams({f:"json",geometry:lon.toFixed(7)+","+lat.toFixed(7),geometryType:"esriGeometryPoint",sr:"4326",layers:"all",tolerance:"1",mapExtent:[lon-e,lat-e,lon+e,lat+e].map(x=>x.toFixed(6)).join(","),imageDisplay:"600,600,96",returnGeometry:"false"});
  for(let k=0;;k++)try{
    const r:any=await (await fetch(fuente.identify+"?"+p,{signal:AbortSignal.timeout(20000)})).json(),h=Number(Object.values(r.results[0].attributes)[0]);
    if(!Number.isFinite(h))throw Error("sin dato en "+lat+","+lon);
    return h;
  }catch(err){if(k===3)throw err}
}
async function principal(){
  const h:number[]=[];let sig=0;
  await Promise.all(Array.from({length:8},async()=>{while(sig<N){const i=sig++;h[i]=await altura(puntos[i])}}));
  const paso=t.L/N,r=Math.ceil(3*SUAVE/paso),w=Array.from({length:2*r+1},(_,k)=>Math.exp(-.5*((k-r)*paso/SUAVE)**2)),suma=w.reduce((a,b)=>a+b);
  const suave=h.map((_,i)=>w.reduce((a,p,k)=>a+p*h[(i+k-r+N)%N],0)/suma),min=Math.min(...suave),m=suave.map(x=>+(x-min).toFixed(2));
  const dif=m.map((x,i)=>puntos[i].y-x),centro=dif.slice().sort((a,b)=>a-b)[N>>1],lejos=dif.map(x=>Math.abs(x-centro)),peor=lejos.indexOf(Math.max(...lejos));
  const cuesta=(a:number[])=>{const c=a.map((_,i)=>100*(a[(i+4)%N]-a[(i-4+N)%N])/(8*paso));return "de "+Math.min(...c).toFixed(1)+" a "+Math.max(...c).toFixed(1)+" %"};
  console.log(`${id}: desnivel ${Math.max(...m).toFixed(1)} m · el juego se aparta ${lejos.slice().sort((a,b)=>a-b)[N>>1].toFixed(1)} m de mediana y ${lejos[peor].toFixed(1)} m en ${Math.round(peor*paso)} m · pendientes: juego ${cuesta(puntos.map(p=>p.y))}, suelo ${cuesta(m)}`);
  if(op.includes("--aplicar")){
    const texto=readFileSync(ruta,"utf8"),nuevo=texto.replace(/"relieve"\s*:\s*\{[^}]*\}/,()=>`"relieve":${JSON.stringify({fuente:`${fuente.nombre}, suavizado ${SUAVE} m, en el eje georreferenciado de la reconstrucción`,m})}`);
    if(nuevo===texto)throw Error("No encuentro «relieve» en "+ruta);
    JSON.parse(nuevo);writeFileSync(ruta,nuevo);
  }
}
principal().catch(e=>{console.error(String(e.message??e));process.exitCode=1});
