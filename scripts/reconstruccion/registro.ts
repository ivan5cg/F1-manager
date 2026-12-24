import {readFileSync} from "node:fs";
import type {Perfil} from "../../src/ui/editor/tramoLocal";
import {monza} from "../../src/ui/editor/monza";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";

export function leer(ruta:string){
  return JSON.parse(readFileSync(ruta,"utf8").replace(/^\uFEFF/,""));
}
export function registro(id:string):Record<string,Perfil>{
  if(id==="monza")return monza;
  if(!/^[a-z0-9-]+$/.test(id))throw Error("Circuito inválido");
  const plan=leer("data/tramos/vueltas/"+id+".json");
  const perfiles:Record<string,Perfil>={};
  let s=0;
  for(const n of Object.keys(plan)){
    if(!/^[a-z0-9-]+$/.test(n))throw Error("Tramo inválido");
    const d=perfiles[n]=leer("data/tramos/"+n+".json");
    if(d.id!==id||d.desde!==s||d.hasta!==plan[n].fin||d.teselas[4]!==plan[n].zoom)throw Error("Unión incompatible en "+n);
    s=d.hasta;
  }
  const t=buildTrackData(buildTrack(leer("data/circuitos/"+id+".json")),id,null);
  if(s!==3*t.n)throw Error("Vuelta incompleta");
  return perfiles;
}
