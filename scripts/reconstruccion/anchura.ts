import { buildTrack } from "../../src/sim/track";
import { buildTrackData, sampleTrack } from "../../src/ui/map3d/trazado";
import { readFileSync } from "node:fs";
import { evaluar } from "./evaluar";
import type { Perfil } from "../../src/ui/editor/tramoLocal";

const RADIO_MINIMO=15;

// Cortes normales al eje de simulación. Usar los centros de las bandas de
// pintura finales incluye los extremos automáticos y el redondeo del motor.
export function medirAnchuras(perfiles:Record<string,Perfil>){
  const id=Object.values(perfiles)[0].id;
  const t=buildTrackData(buildTrack(JSON.parse(readFileSync("data/circuitos/"+id+".json","utf8"))),id,null);
  const filas=[];
  // Radio del eje, medido entre tres metros antes y tres después.
  const radio=(s:number)=>{
    const a=sampleTrack(t,(s-3)*t.ds/3,{}),b=sampleTrack(t,(s+3)*t.ds/3,{});
    return 6/Math.max(1e-6,Math.hypot(b.rx-a.rx,b.rz-a.rz));
  };
  for(const [nombre,d] of Object.entries(perfiles)){
    const pos=evaluar(d,false,true).capas.get("pintura").geometry.attributes.position;
    for(let s=d.desde+.5;s<d.hasta;s++){
      let q:any,izq=-Infinity,der=Infinity;
      // Un corte puede caer justo entre dos trozos de la línea: se repite unos centímetros más allá.
      for(const aparta of [0,.12,-.12]){
      if(Number.isFinite(der-izq))break;
      q=sampleTrack(t,(s+aparta)*t.ds/3,{});
      const cortes:number[]=[];
      for(let i=0;i<pos.count;i+=6){
        const x=(pos.getX(i)+pos.getX(i+5))/2-q.x,z=(pos.getZ(i)+pos.getZ(i+5))/2-q.z;
        const u=(pos.getX(i+1)+pos.getX(i+2))/2-q.x,v=(pos.getZ(i+1)+pos.getZ(i+2))/2-q.z;
        const a=x*q.rz-z*q.rx,b=u*q.rz-v*q.rx;
        if((a<0)===(b<0))continue;
        const f=a/(a-b), lateral=(x+f*(u-x))*q.rx+(z+f*(v-z))*q.rz;
        if(Math.abs(lateral)<25)cortes.push(lateral);
      }
      izq=Math.max(...cortes.filter(x=>x<0));der=Math.min(...cortes.filter(x=>x>0));
      }
      // Si el eje gira más cerrado que la línea de dentro, el corte pasa el centro de giro sin tocarla
      // (horquilla de Shanghái, y hasta 8 m antes y después). Ahí vale la distancia al trozo de línea más próximo de ese lado.
      if(!Number.isFinite(der-izq)&&[-8,-4,0,4,8].some(k=>radio(s+k)<RADIO_MINIMO)){
        const cerca=[Infinity,Infinity];
        for(let i=0;i<pos.count;i+=6){
          const x=(pos.getX(i)+pos.getX(i+5))/2-q.x,z=(pos.getZ(i)+pos.getZ(i+5))/2-q.z,k=+(x*q.rx+z*q.rz>0);
          cerca[k]=Math.min(cerca[k],Math.hypot(x,z));
        }
        if(!Number.isFinite(izq))izq=-cerca[0];
        if(!Number.isFinite(der))der=cerca[1];
      }
      filas.push({nombre,s,izq,der,ancho:der-izq,rx:q.rx,rz:q.rz});
    }
  }
  return filas;
}

// Para la vuelta completa y ordenada. Se examinan los dos lados de cada
// unión, incluida la línea de meta. El manifiesto puede declarar anchoMax en
// un tramo cuya calzada real supere los 16 m, tras comprobarlo en la foto.
// Una transición lineal da residuo cero.
export function revisarAnchuras(filas:ReturnType<typeof medirAnchuras>,plan:Record<string,{anchoMax?:number}>={}){
  const fallos=[];
  for(const [i,p] of filas.entries()){
    if(!Number.isFinite(p.ancho)||p.ancho<7||p.ancho>(plan[p.nombre]?.anchoMax??16)){
      fallos.push({s:p.s,nombre:p.nombre,motivo:"sección inválida"});
      continue;
    }
    for(const [radio,limite] of [[6,.95],[15,1.35],[25,1.8]]){
      const a=filas[(i-radio+filas.length)%filas.length],b=filas[(i+radio)%filas.length];
      // En horquillas y chicanes los cortes giran y el ancho aparente varía.
      const giro=Math.max(Math.hypot(p.rx-a.rx,p.rz-a.rz),Math.hypot(p.rx-b.rx,p.rz-b.rz));
      // Donde la foto confirma una curva más ancha, el cambio admitido crece igual.
      const tolerancia=(limite+Math.max(0,giro-.06)*6)*(plan[p.nombre]?.anchoMax??16)/16;
      const residuo=(k:"izq"|"der"|"ancho")=>Math.abs(p[k]-(a[k]+b[k])/2);
      const salto=Math.max(residuo("ancho"),residuo("izq"),residuo("der"));
      if(salto>tolerancia){
        fallos.push({s:p.s,nombre:p.nombre,motivo:"cambio local",radio,salto,tolerancia});
        break;
      }
    }
  }
  return fallos;
}
