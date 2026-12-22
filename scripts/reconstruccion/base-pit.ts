import { buildTrack } from "../../src/sim/track";
import { buildTrackData, sampleTrack, pitBoxRampOf } from "../../src/ui/map3d/trazado";
import { readFileSync } from "node:fs";
import { proyeccion } from "../../src/ui/editor/proyeccion";
import meta from "../../data/tramos/meta.json";
const leer=(p:string)=>JSON.parse(readFileSync(p,"utf8"));
const pista=buildTrack(leer("data/circuitos/monza.json"));
const t=buildTrackData(pista,"monza",leer("public/assets/env-tracks/monza.json"));
const g=proyeccion(meta);
const secciones=[];
for(let i=0;i<t.n;i++){
 const s=i*t.ds;
 if(pitBoxRampOf(t,pista,s)<.999)continue;
 const q=sampleTrack(t,s,{}),w=t.W_REAL*t.wr[i]*t.PS;
 const [x,y]=g.pixel([q.x,-q.z]),[u,v]=g.pixel([q.x+q.rx*w,-q.z-q.rz*w]);
 secciones.push([x,y,u-x,v-y]);
}
console.log(JSON.stringify({secciones,m:g.m,desplazamiento:t.pitOff}));
