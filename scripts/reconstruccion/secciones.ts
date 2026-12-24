import { buildTrack } from "../../src/sim/track";
import { buildTrackData, sampleTrack } from "../../src/ui/map3d/trazado";
import { readFileSync } from "node:fs";
import { monza } from "../../src/ui/editor/monza";
import { proyeccion } from "../../src/ui/editor/proyeccion";
const t=buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/monza.json","utf8"))),"monza",null);
const datos=Object.entries(monza).map(([nombre,d])=>{
  const g=proyeccion(d),cortes=[];
  for(let i=d.desde;i<=d.hasta;i++){
    const q=sampleTrack(t,i*t.ds/3,{});
    const [x,y]=g.pixel([q.x,-q.z]),[u,v]=g.pixel([q.x+q.rx,-q.z-q.rz]);
    cortes.push([x,y,u-x,v-y]);
  }
  return {nombre,cortes};
});
console.log(JSON.stringify(datos));
