import {execFileSync} from "node:child_process";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {registro,leer} from "./registro";
import {proyeccion} from "../../src/ui/editor/proyeccion";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";
import {evaluar} from "./evaluar";
import {isDeepStrictEqual as igual} from "node:util";
import type {Perfil} from "../../src/ui/editor/tramoLocal";

const ids=process.argv.slice(2).filter(s=>!s.startsWith("--"));
const aplicar=process.argv.includes("--aplicar");
const informes=new Map<string,Buffer>();
const pendientes:{nombre:string,dir:string,original:Buffer,resultado:Perfil}[]=[];
const ruta=(nombre:string)=>"data/tramos/"+nombre+".json";
for(const id of ids.length?ids:["barcelona","monza"]){
  const dir="comparativas-locales/barreras/"+id+"/";
  const perfiles=registro(id);
  if(aplicar&&existsSync(dir+"aplicado.json"))throw Error("Archiva la pasada anterior de "+id);
  const marco=Object.fromEntries(Object.entries(perfiles).map(([n,d])=>{
    const g=proyeccion(d);
    return [n,[[0,0],[1,0],[0,1]].map(([x,y])=>g.metros([x,y]))];
  }));
  mkdirSync(dir,{recursive:true});
  const t=buildTrackData(buildTrack(leer("data/circuitos/"+id+".json")),id,null);
  writeFileSync(dir+"eje.json",JSON.stringify(Array.from({length:t.n},(_,i)=>[t.X[i],-t.Z[i]])));
  writeFileSync(dir+"marco.json",JSON.stringify(marco));
  execFileSync("python",["-B","scripts/reconstruccion/barreras.py",id],{stdio:"inherit"});
  const filas=leer(dir+"informe.json");
  informes.set(dir,readFileSync(dir+"informe.json"));
  for(const [nombre,perfil] of Object.entries(perfiles)){
    const cambios=filas.filter((r:{nombre:string,estado:string})=>r.nombre===nombre&&r.estado==="propuesta");
    if(!cambios.length)continue;
    const resultado:Perfil=leer(dir+nombre+".json");
    const defensas=structuredClone(perfil.defensas);
    for(const {indice} of cambios)defensas[indice].p=resultado.defensas[indice].p;
    if(!igual({...perfil,defensas},resultado))throw Error("Se modificaron otros elementos de "+nombre);
    const original=readFileSync(ruta(nombre));
    if(!igual(perfil,leer(ruta(nombre))))throw Error("Cambió el perfil de "+nombre);
    const revision=evaluar(resultado,true);
    if(revision.fallos.length)throw Error("Paso bloqueado en "+nombre);
    pendientes.push({nombre,dir,original,resultado});
  }
}
if(aplicar){
  for(const {nombre,dir,original} of pendientes){
    if(!original.equals(readFileSync(ruta(nombre))))throw Error("Cambio concurrente en "+nombre);
    mkdirSync(dir+"base",{recursive:true});
    writeFileSync(dir+"base/"+nombre+".json",original,{flag:"wx"});
  }
  for(const [dir,contenido] of informes)writeFileSync(dir+"aplicado.json",contenido,{flag:"wx"});
  for(const {nombre,resultado} of pendientes){
    writeFileSync(ruta(nombre),JSON.stringify(resultado,null,2)+"\n");
    console.log("Corregido",nombre);
  }
}
