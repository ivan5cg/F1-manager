import { existsSync,readFileSync,writeFileSync } from "node:fs";
import { buildTrack } from "../../src/sim/track";
import { buildTrackData,sampleTrack } from "../../src/ui/map3d/trazado";
import { proyeccion } from "../../src/ui/editor/proyeccion";

const [nombre,id,inicio,fin,zoom="19"]=process.argv.slice(2);
const desde=Number(inicio),hasta=Number(fin),z=Number(zoom);
if(![nombre,id].every(k=>k && /^[a-z0-9-]+$/.test(k)) || !Number.isInteger(z) || z<12 || z>19)
  throw Error("Uso: npm run circuito:iniciar -- nombre circuito desde hasta [zoom]");
const t=buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/"+id+".json","utf8"))),id,null);
if(!(desde>=0 && desde<hasta && hasta<t.L)) throw Error("Intervalo fuera de pista");
const geo=proyeccion({id,desde,hasta,teselas:[0,0,0,0,z]});
const margen=55/geo.m;
const xs=[],ys=[];
for(let s=desde;s<=hasta;s++){
  const p=sampleTrack(t,s,{});
  const [x,y]=geo.pixel([p.x,-p.z]);
  xs.push(x);ys.push(y);
}
const rango=(v:number[])=>[Math.floor((Math.min(...v)-margen)/256),Math.ceil((Math.max(...v)+margen)/256)];
const [x,x1]=rango(xs),[y,y1]=rango(ys);
const perfil={id,desde,hasta,teselas:[x,y,x1-x,y1-y,z],izq:[],der:[],grava:[],asfalto:[],verde:[],defensas:[],pianos:[],controles:[]};
const ruta="data/tramos/"+nombre+".json";
if(existsSync(ruta)) throw Error("El tramo ya existe. Para revisarlo usa npm run circuito:comparar -- "+nombre);
writeFileSync(ruta,JSON.stringify(perfil,null,2)+"\n",{flag:"wx"});
console.log(perfil);
