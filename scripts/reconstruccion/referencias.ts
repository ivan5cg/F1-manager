// Lo que va en metros de vuelta fuera del trazado y de los tramos. Lo comparten recentrar.ts (el eje cambia) y
// trasladar-meta.ts (el eje es el mismo y cambia dónde está el metro 0).
import {existsSync,readFileSync} from "node:fs";
import {leer} from "./registro";

export const mod=(a:number,n:number)=>((a%n)+n)%n;
/** En una línea, con espacios tras las comas, como los escriben capas.py y colores.py. */
export const enLinea=(d:any):string=>Array.isArray(d)?`[${d.map(enLinea).join(", ")}]`:d&&typeof d==="object"?`{${Object.entries(d).filter(([,v])=>v!==undefined).map(([k,v])=>JSON.stringify(k)+": "+enLinea(v)).join(", ")}}`:JSON.stringify(d);
/** Un circuito, con una línea para cada lista larga. */
export const textoCircuito=(d:any)=>`{${Object.entries(d).map(([k,v])=>(["sentido","relieve","ancho"].includes(k)?"\n  ":"")+JSON.stringify(k)+":"+JSON.stringify(v)).join(",")}\n}`;
export const textoCapas=(d:any)=>`{${Object.entries(d).map(([k,v])=>`"${k}":${Array.isArray(v)?`[${v.map(enLinea).join(",\n  ")}]`:enLinea(v)}`).join(",\n ")}}`;

/** Metro viejo → metro nuevo, sin recortar a una vuelta, y longitud de la vuelta nueva. */
export type Cambio={metro:(s:number)=>number;L:number};
const vueltaDe=(c:Cambio)=>(s:number)=>Math.round(mod(c.metro(s),c.L));

/** Un intervalo [desde, hasta]. Si cruza la meta empieza en un metro negativo, que es como lo dibuja el motor. */
function intervalo(c:Cambio,a:number,b:number):[number,number]{
  if(a>b&&a>=0)return [vueltaDe(c)(a),vueltaDe(c)(b)]; // ya venía escrito como [final de vuelta, principio]
  const v=Math.floor(c.metro(b)/c.L)*c.L;return [Math.round(c.metro(a)-v),Math.round(c.metro(b)-v)];
}

/**
 * `boxes` con la meta atrasada `S` metros. `entrada` y `salida` se miden desde la meta y se renumeran; `boca`, desde la
 * entrada: es la misma, y en la pista sigue en el mismo sitio.
 */
export const moverBoxes=(b:any,S:number)=>({...b,entrada:Math.round(b.entrada-S),salida:Math.round(b.salida+S)});

/** Decorado de data/visuales/ID.json. Los pilares de los puentes se miden desde el eje: eso es cosa de recentrar.ts. */
export function moverVisuales(vis:any,c:Cambio){
  const vuelta=vueltaDe(c);
  const mover=(x:any)=>{
    if(Array.isArray(x)){x.forEach(mover);return}
    if(!x||typeof x!=="object")return;
    const pareja=typeof x.s0==="number"&&typeof x.s1==="number";
    if(pareja)[x.s0,x.s1]=intervalo(c,x.s0,x.s1);
    for(const k in x){
      if(["s","s0","s1","sOver","sUnder","sMerge"].includes(k)&&typeof x[k]==="number"){if(!(pareja&&(k==="s0"||k==="s1")))x[k]=vuelta(x[k])}
      else mover(x[k]);
    }
  };
  mover(vis);
  // El motor entiende [final, principio] en las dos primeras; en las demás hay que partir lo que cruza la meta.
  for(const k of ["noTreeZones","noStandZones"])if(vis[k])vis[k]=vis[k].map((z:number[])=>[vuelta(z[0]),vuelta(z[1]),...z.slice(2)]);
  for(const k of ["runoffZones","forestCorridors","tecproZones","gravelZones","gravelStrips"])if(vis[k])vis[k]=vis[k].flatMap((z:any)=>{
    if(!Array.isArray(z))return [z];
    const a=vuelta(z[0]),b=vuelta(z[1]),r=z.slice(2);return a>b&&z[0]<=z[1]?[[a,Math.floor(c.L),...r],[0,b,...r]]:[[a,b,...r]];
  });
  if(vis.pitBoxRange)vis.pitBoxRange=vis.pitBoxRange.map(vuelta);
  if(vis.pitInterior)vis.pitInterior[0]=vuelta(vis.pitInterior[0]); // los otros dos son longitudes
  if(vis.pitBoxVisual)vis.pitBoxVisual=vis.pitBoxVisual.map(vuelta);
  for(const k of ["apertura","cruce"])if(vis.pitTunnel?.[k])vis.pitTunnel[k]=vis.pitTunnel[k].map((x:number,i:number)=>i<2?vuelta(x):x);
  return vis;
}

/** La simulación reparte los garajes con el mismo rango que se dibuja. */
export function textoCajones(id:string,rango:number[]){
  const f="src/sim/cajones.ts",t=readFileSync(f,"utf8"),q=new RegExp(`(\\b${id}: )\\[[^\\]]*\\]`);
  if(!q.test(t))throw Error("Faltan los garajes en "+f);
  return {ruta:f,texto:t.replace(q,`$1[${rango.join(", ")}]`)};
}

/** Nombres de las curvas del editor. */
export const moverCurvas=(codigo:string,id:string,c:Cambio)=>
  codigo.replace(new RegExp(`\\n  ${id}: \\[[\\s\\S]*?\\n  \\]`),b=>b.replace(/\{ s: ([\d.]+)/g,(_,x)=>`{ s: ${vueltaDe(c)(+x)}`));

/** Fichero de colores.py: m3 pasa de los metros de los tramos viejos a los nuevos. */
export function moverColores(id:string,m3:(s:number)=>number){
  const ruta=`scripts/reconstruccion/colores-${id}.json`;if(!existsSync(ruta))return null;
  const d=leer(ruta),par=(q:number[])=>{q[0]=m3(q[0]);q[1]=m3(q[1])};
  for(const k of ["sinDefensas","sinSuperficies","alcances"])(d[k]??[]).forEach(par);
  for(const k in d.soloEn??{})d.soloEn[k].forEach(par);
  // Los pianos van como «lado metro metro ancho».
  for(const p of d.piezas??[]){
    if(p.metros)par(p.metros);
    if(p.pianos)p.pianos=p.pianos.map((x:string)=>{const [l,a,b,...r]=x.split(" ");return [l,m3(+a),m3(+b),...r].join(" ")});
  }
  return {ruta,datos:d};
}
