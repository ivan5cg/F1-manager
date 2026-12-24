import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { buildTrack } from "../../src/sim/track";
import { buildTrackData, sampleTrack } from "../../src/ui/map3d/trazado";
import { crearTramo, type Perfil } from "../../src/ui/editor/tramoLocal";
import { proyeccion, type Punto } from "../../src/ui/editor/proyeccion";
import { GEOREF_BASE } from "../../src/ui/editor/datosCircuitosEditor";
import { relieveComun } from "../../src/ui/editor/conjunto";
// @ts-expect-error Three sin declaraciones en este proyecto
import * as THREE from "three";

export function evaluar(d:Perfil, conRelieve=false, soloPlanta=false) {
  const geo=proyeccion(d);
  const t=buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/"+d.id+".json","utf8"))),d.id,null);
  // El manifiesto cierra en 3*n y la longitud medida puede ser algo menor.
  if (!(d.desde>=0 && d.desde<d.hasta && (d.hasta<t.L || d.hasta===3*t.n))) throw Error("Intervalo fuera de pista");
  const extremo=(s:number)=>{
    const i=Math.round(s/t.ds)%t.n, ancho=t.W_REAL*t.wr[i];
    const muro=(lado:number)=>{
      const p=lado===t.PS;
      return ancho+Math.max((p?t.kWP:t.kWO)[i]+(p?t.kAstroP:t.kAstroO)[i]+.42,
        (t.SH-1.08)*ancho+(p?t.rP:t.rO)[i]+(p?t.wOffP:t.wOffO)[i]);
    };
    return {...sampleTrack(t,i*t.ds,{}),ancho,izquierdo:muro(-1),derecho:muro(1)};
  };
  const eje=[];
  const desde=Math.round(d.desde/t.ds)*t.ds, hasta=Math.round(d.hasta/t.ds)*t.ds;
  for(let s=desde;s<=hasta+.01;s+=15){
    const q=sampleTrack(t,s,{});
    eje.push([Math.round(s),...geo.pixel([q.x,-q.z]).map(Math.round)]);
  }
  if(!soloPlanta)console.log("Metros por píxel",geo.m.toFixed(4),"Eje [s,x,y]",JSON.stringify(eje));
  if(!d.izq.length || !d.der.length) throw Error("Faltan bordes interiores entre los dos extremos automáticos");
  const capas=new Map<string,any>();
  crearTramo(d).montar(THREE,o=>{
    if (!o.geometry.attributes.position.array.every(Number.isFinite)) throw Error("Vértices inválidos en "+o.userData.editorLayer);
    capas.set(o.userData.editorLayer,o);
  },t.cx,t.cy,extremo(desde),extremo(hasta),{},conRelieve?relieveComun(t,!!d.relieveSuave,undefined,undefined,undefined,!!d.escalones):undefined);
  const ray=new THREE.Raycaster();
  ray.ray.direction.set(0,-1,0);
  const obstaculos=["barreras","vallas","pianos"].map(c=>capas.get(c)).filter(Boolean);
  const fallos=[];
  let muestras=0;
  for(let s=desde+.5;!soloPlanta && s<hasta;s++) {
    const q=sampleTrack(t,s,{});
    for(const lateral of [-1,0,1]){
      muestras++;
      ray.ray.origin.set(q.x+q.rx*lateral,q.y+15,q.z+q.rz*lateral);
      const ob=ray.intersectObjects(obstaculos)[0];
      if(ob || !ray.intersectObject(capas.get("pista")).length)
        fallos.push({s:+s.toFixed(1), lateral, motivo:ob?.object.userData.editorLayer??"fuera"});
    }
  }
  const pos=capas.get("pintura").geometry.attributes.position;
  const centro=(i:number,j:number):Punto=>[(pos.getX(i)+pos.getX(j))/2,-(pos.getZ(i)+pos.getZ(j))/2];
  const errores=d.controles.map(([x,y])=>{
    const [u,v]=geo.metros([x,y]);
    let distancia=Infinity,dx=0,dy=0;
    for(let i=0;i<pos.count;i+=6){
      const [a,b]=centro(i,i+5),[c,e]=centro(i+1,i+2),h=c-a,k=e-b;
      const f=Math.max(0,Math.min(1,((u-a)*h+(v-b)*k)/(h*h+k*k)));
      const r=u-a-f*h,l=v-b-f*k;
      if(Math.hypot(r,l)<distancia){distancia=Math.hypot(r,l);dx=r;dy=l}
    }
    return {x,y,metros:+distancia.toFixed(4),este:+dx.toFixed(3),norte:+dy.toFixed(3)};
  });
  const media=errores.length?errores.reduce((a,b)=>a+b.metros,0)/errores.length:null;
  const maxima=errores.length?Math.max(...errores.map(e=>e.metros)):null;
  return {eje,muestras,fallos,media,maxima,errores,capas,geo};
}

export function proyectarCaras({capas,geo}:Pick<ReturnType<typeof evaluar>,"capas"|"geo">) {
  const caras=[];
  for(const [nombreCapa,objeto] of capas) {
    if(nombreCapa==="vallas")continue;
    const {position:p,color:c}=objeto.geometry.attributes;
    for(let i=0;i<p.count;i+=3){
      const color=new THREE.Color().fromBufferAttribute(c,i).getHexString();
      caras.push([color,...[i,i+1,i+2].flatMap(j=>geo.pixel([p.getX(j),-p.getZ(j)]).map(v=>+v.toFixed(2)))]);
    }
  }
  return caras;
}

export function informe(nombre:string, render=false, perfil?:Perfil, salida?:string) {
  const leer=(p:string)=>readFileSync(p,"utf8").replace(/^\uFEFF/,"");
  const d:Perfil=perfil?structuredClone(perfil):JSON.parse(leer("data/tramos/"+nombre+".json"));
  const carpeta="comparativas-locales/"+nombre;
  const control="scripts/reconstruccion/controles/"+nombre+".json";
  if(existsSync(control)) d.controles=JSON.parse(leer(control));
  const destino=salida??carpeta;
  mkdirSync(destino,{recursive:true});
  const {capas,geo,...res}=evaluar(d);
  console.log("Muestras",res.muestras,"fallos",res.fallos.length,res.fallos.slice(0,4),
    "controles",res.errores.length,"media (m)",res.media,"máxima (m)",res.maxima);
  writeFileSync(destino+"/informe.json",JSON.stringify(res,null,2));
  if (existsSync(carpeta+"/foto.png")) {
    const caras=proyectarCaras({capas,geo});
    const foto=readFileSync(carpeta+"/foto.png").toString("base64");
    const imagen=render?readFileSync(carpeta+"/mosaico.png").toString("base64"):null;
    const giro=(GEOREF_BASE[d.id].rot??0)*Math.PI/180;
    const html=leer("scripts/reconstruccion/comparar.html")
      .replace("/* MEDIR */",()=>leer("scripts/reconstruccion/medir.js")).replace("FOTO_BASE64",foto)
      .replace("DATOS_JSON",JSON.stringify({nombre,caras,m:geo.m,errores:res.errores,imagen,giro}));
    writeFileSync(destino+(render?"/comparar-3d.html":"/comparar.html"),html);
  }
  if(res.fallos.length)process.exitCode=1;
}

