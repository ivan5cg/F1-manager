import {readFileSync,writeFileSync} from "node:fs";
import {registro,leer} from "./registro";
import {evaluar} from "./evaluar";
import {medirAnchuras,revisarAnchuras} from "./anchura";
import {intervalos} from "../../src/ui/editor/conjunto";
import {crearTramo} from "../../src/ui/editor/tramoLocal";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";

const id=process.argv[2],perfiles=registro(id),dir="comparativas-locales/"+id+"/";
const plan=leer("data/tramos/vueltas/"+id+".json");
const t=buildTrackData(buildTrack(leer("data/circuitos/"+id+".json")),id,null);
const tramos=Object.values(perfiles).map(crearTramo);
const {ocupados}=intervalos(tramos,id,t.n,t.ds);
if(ocupados.some(x=>x!==1))throw Error("Faltan secciones de la vuelta");
const filas=medirAnchuras(perfiles),alertas=revisarAnchuras(filas,plan);
const referencias=leer(dir+"referencias.json");
const datos=[];
for(const [nombre,d] of Object.entries(perfiles)){
  const log=console.log;console.log=()=>{};
  const r=evaluar(d,true);console.log=log;
  const anchos=filas.slice(d.desde,d.hasta);
  const controles=referencias[nombre].map(([s,lateral,x,y]:number[])=>{
    // Las anchuras se muestrean en metros enteros + 0,5.
    const lado=lateral<0?"izq":"der",i=Math.round(s/3);
    const original=Math.sign(lateral)*t.W_REAL*t.wr[i];
    const actual=(filas[s-1][lado]+filas[s][lado])/2;
    return [s,lateral,x,y,original,actual];
  });
  const errores=[4,5].map(i=>controles.map((c:number[])=>Math.abs(c[i]-c[1])));
  const media=errores.map(a=>a.length?a.reduce((s:number,v:number)=>s+v,0)/a.length:null);
  const magnitudes={pianos:d.pianos.length,defensas:d.defensas.length,superficies:d.grava.length+d.verde.length+d.asfalto.length+(d.viales?.length??0)+(d.extras?.length??0)+Object.values(d.materiales??{}).flat().length};
  const avisos=alertas.filter(a=>a.nombre===nombre);
  const rango=[Math.min(...anchos.map(c=>c.ancho)),Math.max(...anchos.map(c=>c.ancho))];
  datos.push({nombre,...plan[nombre],desde:d.desde,hasta:d.hasta,controles,media,muestras:r.muestras,fallos:r.fallos,avisos,rango,...magnitudes});
  console.log("TRAMO",nombre,media,r.fallos.length,avisos.length,rango.map(a=>a.toFixed(1)),magnitudes);
}
const salida={id,datos,metros:t.L};
writeFileSync(dir+"informe.json",JSON.stringify(salida,null,2));
if(process.argv.includes("--panel")){
  writeFileSync(dir+"index.html",readFileSync("scripts/reconstruccion/comparar-vuelta.html","utf8")
    .replace("DATOS_JSON",()=>JSON.stringify(salida).replaceAll("<","\\u003c")));
}
if(alertas.length||datos.some(r=>r.fallos.length))process.exitCode=1;
