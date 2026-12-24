import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData,sampleTrack} from "../../src/ui/map3d/trazado";
import {proyeccion} from "../../src/ui/editor/proyeccion";
const id=process.argv[2];
if(!/^[a-z0-9-]+$/.test(id))throw Error("Falta el circuito");
const plan=JSON.parse(readFileSync("data/tramos/vueltas/"+id+".json","utf8").replace(/^\uFEFF/,""));
const t=buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/"+id+".json","utf8"))),id,null);
let inicio=0;
for(const [nombre,{fin,zoom}] of Object.entries(plan) as [string,{fin:number,zoom:number}][]){
  if(!/^[a-z0-9-]+$/.test(nombre)||fin<=inicio||fin>3*t.n||fin%3)throw Error(nombre);
  const d={id,desde:inicio,hasta:fin,teselas:[0,0,0,0,zoom],izq:[],der:[],grava:[],asfalto:[],verde:[],defensas:[],pianos:[],controles:[]};
  const g=proyeccion(d);
  const cortes:number[][]=[];
  for(let s=inicio;s<=fin;s+=3){
    const i=s/3%t.n,q=sampleTrack(t,i*t.ds,{});
    const [x,y]=g.pixel([q.x,-q.z]),[u,v]=g.pixel([q.x+q.rx,-q.z-q.rz]);
    const lado=(k:number)=>k===t.PS?[t.kWP[i],t.rP[i],t.wOffP[i]]:[t.kWO[i],t.rO[i],t.wOffO[i]];
    cortes.push([s,x,y,u-x,v-y,t.W_REAL*t.wr[i],...lado(-1),...lado(1)]);
  }
  const rango=(j:number)=>[Math.floor((Math.min(...cortes.map(c=>c[j]))-65/g.m)/256),Math.ceil((Math.max(...cortes.map(c=>c[j]))+65/g.m)/256)];
  const [a,b]=rango(1),[c,e]=rango(2);
  d.teselas=[a,c,b-a,e-c,zoom];
  const ruta="data/tramos/"+nombre+".json",dir="comparativas-locales/"+nombre+"/";
  if(!existsSync(ruta))writeFileSync(ruta,JSON.stringify(d,null,2)+"\n",{flag:"wx"});
  const real=JSON.parse(readFileSync(ruta,"utf8").replace(/^\uFEFF/,""));
  if(real.id!==id||real.desde!==inicio||real.hasta!==fin||real.teselas[4]!==zoom)throw Error(nombre);
  mkdirSync(dir,{recursive:true});
  for(const p of cortes){p[1]-=real.teselas[0]*256;p[2]-=real.teselas[1]*256}
  writeFileSync(dir+"eje.json",JSON.stringify({m:g.m,cortes:cortes.map(p=>p.map(x=>+x.toFixed(5)))}));
  inicio=fin;
}
if(inicio!==3*t.n)throw Error("La vuelta debe acabar en "+3*t.n);
