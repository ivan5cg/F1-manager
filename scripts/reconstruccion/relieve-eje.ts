// Mide la altura del suelo a lo largo del eje y la escribe en «relieve» de data/circuitos/ID.json. No cambia la
// simulación: el relieve solo se dibuja. Para circuitos cuyo relieve sale de un satélite que mide copas de árboles.
// Uso: npx tsx scripts/reconstruccion/relieve-eje.ts ID [--mundial] [--aplicar]
// La fuente es «suelo» o, si no hay, «alturas» de fuentes.json (claves en alturas.py). Con --mundial, un modelo de 30 m
// de todo el planeta sin árboles: comparado con LIDAR en cinco circuitos falla 0,5–1,2 m de mediana. En ciudades no
// vale, porque confunde edificios con suelo (Singapur, Bakú). Necesita los paquetes de requirements-circuitos.txt.
// «pasosInferiores» en fuentes.json, [[desde, hasta], …] en metros: donde la pista va sobre un puente o un túnel, el
// modelo mide el suelo de abajo (Nürburgring, 7 m). Ahí la altura sale de la pista a cada lado.
import {readFileSync,writeFileSync} from "node:fs";
import {spawn} from "node:child_process";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData,sampleTrack} from "../../src/ui/map3d/trazado";
import {proyeccion} from "../../src/ui/map3d/proyeccion";
import {leer,PYTHON} from "./registro";
const [id,...op]=process.argv.slice(2),ruta=`data/circuitos/${id}.json`,mundial=op.includes("--mundial");
const MUNDIAL={nombre:"GEDTM30 v1.2 de OpenLandMap, 30 m (CC BY 4.0)",crs:"EPSG:4326",cog:"https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif"};
const f=leer("scripts/reconstruccion/fuentes.json")[id],fuente=mundial?MUNDIAL:f?.suelo??f?.alturas;
if(!fuente)throw Error("Falta «suelo» o «alturas» en fuentes.json para "+id+". También puedes usar --mundial");
const N=512,SUAVE=mundial?40:8; // muestras por vuelta y metros de suavizado
const t:any=buildTrackData(buildTrack(leer(ruta)),id,null),lado=256*2**18,g=proyeccion({id,desde:0,hasta:0,teselas:[0,0,0,0,18]});
const puntos=Array.from({length:N},(_,i)=>{const q=sampleTrack(t,i*t.L/N,{}),[x,y]=g.pixel([q.x,-q.z]);return {y:q.y,lon:x/lado*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/lado)))*180/Math.PI}});
/** Las lee alturas.py, que sabe abrir ráster remotos, nubes de puntos y servicios de ArcGIS. */
const alturas=(puntos:{lon:number;lat:number}[]):Promise<(number|null)[]>=>new Promise((bien,mal)=>{
  const p=spawn(PYTHON,["-X","utf8","-B","scripts/reconstruccion/alturas.py"]);let sale="",error="";
  p.stdout.on("data",d=>sale+=d);p.stderr.on("data",d=>error+=d);p.on("error",mal);p.on("close",c=>c?mal(Error(error.slice(-600))):bien(JSON.parse(sale)));
  p.stdin.end(JSON.stringify({fuente,puntos:puntos.map(q=>[q.lon,q.lat])}));
});
async function principal(){
  const paso=t.L/N,huecos:number[][]=f?.pasosInferiores??[];
  const leidas=(await alturas(puntos)).map((v,i)=>huecos.some(([a,b])=>i*paso>=a&&i*paso<=b)?null:v),h=leidas.map((v,i)=>{ // los huecos, entre sus vecinos
    if(v!==null)return v;
    let a=1,b=1;while(a<N&&leidas[(i-a+N)%N]===null)a++;while(b<N&&leidas[(i+b)%N]===null)b++;
    if(a===N)throw Error("la fuente no tiene datos en "+id);
    return (leidas[(i-a+N)%N]!*b+leidas[(i+b)%N]!*a)/(a+b);
  });
  const r=Math.ceil(3*SUAVE/paso),w=Array.from({length:2*r+1},(_,k)=>Math.exp(-.5*((k-r)*paso/SUAVE)**2)),suma=w.reduce((a,b)=>a+b);
  const suave=h.map((_,i)=>w.reduce((a,p,k)=>a+p*h[(i+k-r+N)%N],0)/suma),min=Math.min(...suave),m=suave.map(x=>+(x-min).toFixed(2));
  const dif=m.map((x,i)=>puntos[i].y-x),centro=dif.slice().sort((a,b)=>a-b)[N>>1],lejos=dif.map(x=>Math.abs(x-centro)),peor=lejos.indexOf(Math.max(...lejos));
  const cuesta=(a:number[])=>{const c=a.map((_,i)=>100*(a[(i+4)%N]-a[(i-4+N)%N])/(8*paso));return "de "+Math.min(...c).toFixed(1)+" a "+Math.max(...c).toFixed(1)+" %"};
  console.log(`${id}: desnivel ${Math.max(...m).toFixed(1)} m · el juego se aparta ${lejos.slice().sort((a,b)=>a-b)[N>>1].toFixed(1)} m de mediana y ${lejos[peor].toFixed(1)} m en ${Math.round(peor*paso)} m · pendientes: juego ${cuesta(puntos.map(p=>p.y))}, suelo ${cuesta(m)}`);
  const k=Math.round(45/paso),hoyos=m.map((x,i)=>[i*paso,x-(m[(i+k)%N]+m[(i-k+N)%N])/2]).filter(q=>q[1]<-2);
  if(hoyos.length)console.log("AVISO: la pista se hunde más de 2 m en unos 90 m hacia "+[...new Set(hoyos.map(q=>Math.round(q[0]/50)*50))].join(", ")+" m. Mira si pasa por encima de una carretera o un túnel («pasosInferiores»)");
  if(op.includes("--aplicar")){
    const texto=readFileSync(ruta,"utf8"),nuevo=texto.replace(/"relieve"\s*:\s*\{[^}]*\}/,()=>`"relieve":${JSON.stringify({fuente:`${fuente.nombre}, suavizado ${SUAVE} m, leído en el eje georreferenciado`,m})}`);
    if(nuevo===texto)throw Error("No encuentro «relieve» en "+ruta);
    JSON.parse(nuevo);writeFileSync(ruta,nuevo);
  }
}
principal().catch(e=>{console.error(String(e.message??e));process.exitCode=1});
