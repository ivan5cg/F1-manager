// Lleva el eje de la simulación al centro de la calzada medida en un circuito ya reconstruido, y recoloca lo que va
// referido a él. CAMBIA LOS RESULTADOS de ese circuito: después hay que recalibrar (GUIA.md, «Corregir el eje»).
// Uso: npx tsx scripts/reconstruccion/recentrar.ts ID [--aplicar]
//      npx tsx scripts/reconstruccion/recentrar.ts ID --variante FICHERO.json [--aplicar]
//   Con --variante solo cambia el trozo por el que va otra pista (la chicane de Nürburgring): {"tramo","izq","der","eje"},
//   en píxeles del tramo, con los bordes del tramo entero y el centro. El resto del eje y del ancho se queda igual.
//   Sin --aplicar solo informa. Lo que se mueve:
//   data/circuitos/ID.json     puntos, ancho (256 muestras), relieve y boxes
//   data/tramos/ID-*.json      costuras y bordes; las superficies y defensas están en píxeles y no se tocan
//   data/visuales/ID.json      metros de vuelta y pilares de los puentes; los garajes, también en src/sim/cajones.ts
//   scripts/reconstruccion/    capas, guías de bordes y colores, para poder seguir editando
//   datosCircuitosEditor.ts    nombres de curvas y georreferencia, porque la escena se centra en la caja del trazado
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData,sampleTrack} from "../../src/ui/map3d/trazado";
import {proyeccion,type Punto} from "../../src/ui/map3d/proyeccion";
import {GEOREF_BASE} from "../../src/ui/editor/datosCircuitosEditor";
import {crearTramo,type Perfil} from "../../src/ui/map3d/tramoLocal";
import {intervalos,medirCalzada} from "../../src/ui/map3d/conjunto";
import {leer,registro} from "./registro";

const [id,...op]=process.argv.slice(2),aplicar=op.includes("--aplicar"),otra=op.includes("--variante")?leer(op[op.indexOf("--variante")+1]) as {tramo:string;izq:Punto[];der:Punto[];eje:Punto[]}:null;
if(!id||!/^[a-z0-9-]+$/.test(id)||id==="monza")throw Error("Uso: recentrar.ts ID [--aplicar] (Monza guarda las uniones en el código)");
const PASO=5,mod=(a:number,n:number)=>((a%n)+n)%n,r2=(x:number)=>+x.toFixed(2);
const guarda=(ruta:string,texto:string)=>{if(aplicar)writeFileSync(ruta,texto+"\n")};
const escribe=(ruta:string,d:unknown,sangria=2)=>guarda(ruta,JSON.stringify(d,null,sangria));
// En una línea, con espacios tras las comas, como los escriben capas.py y colores.py.
const enLinea=(d:any):string=>Array.isArray(d)?`[${d.map(enLinea).join(", ")}]`:d&&typeof d==="object"?`{${Object.entries(d).filter(([,v])=>v!==undefined).map(([k,v])=>JSON.stringify(k)+": "+enLinea(v)).join(", ")}}`:JSON.stringify(d);
const datos=(d:any)=>{const pista:any=buildTrack(d),t:any=buildTrackData(pista,id,null);return {pista,t}};
type P2=[number,number]; // este, norte, en metros del trazado (sin centrar)

const def=leer(`data/circuitos/${id}.json`),{pista:p0,t:t0}=datos(structuredClone(def)),perfiles=registro(id);
const medir=(ps:Record<string,Perfil>,t:any,curv:ArrayLike<number>)=>
  medirCalzada(intervalos(Object.values(ps).map(crearTramo),id,t.n,t.ds).lista,t,curv) as any;
const m0=medir(perfiles,t0,p0.curv),[izq0,der0]=otra?[new Float32Array(t0.n),new Float32Array(t0.n)]:m0.bordes as Float32Array[];
const enT0=(s:number,l:number):P2=>{const q:any=sampleTrack(t0,s,{});return [q.x+q.rx*l+t0.cx,-(q.z+q.rz*l)+t0.cy]};

// 1. Eje nuevo: centro de la calzada, sin los temblores de la medida, con un punto cada 5 m desde la misma meta.
let c:P2[]=Array.from({length:t0.n},(_,i)=>enT0(i*t0.ds,(izq0[i]+der0[i])/2));
const SIGMA=5/t0.ds,V=Math.ceil(3*SIGMA),pesos=Array.from({length:2*V+1},(_,k)=>Math.exp(-((k-V)**2)/(2*SIGMA**2))),suma=pesos.reduce((a,b)=>a+b);
c=c.map((_,i)=>[0,1].map(j=>pesos.reduce((a,w,k)=>a+w*c[mod(i+k-V,c.length)][j],0)/suma) as P2);
const cum=[0];for(let i=1;i<=c.length;i++){const a=c[i-1],b=c[i%c.length];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
const M=Math.round(cum[c.length]/PASO),esc=def.escala??1,puntos:P2[]=[];
for(let k=0,i=0;k<M;k++){const s=cum[c.length]*k/M;while(cum[i+1]<s)i++;const f=(s-cum[i])/(cum[i+1]-cum[i]),a=c[i],b=c[(i+1)%c.length];puntos.push([0,1].map(j=>r2((a[j]+(b[j]-a[j])*f)/esc)) as P2)}

// Con otra variante se conservan los puntos del trazado y solo se cambian los que caen entre los extremos de la nueva.
let zona:[number,number]|null=null;
if(otra){
  const g=proyeccion(perfiles[otra.tramo]),e=otra.eje.map(p=>{const [x,y]=g.metros(p);return [(x+t0.cx)/esc,(y+t0.cy)/esc] as P2}),v=def.puntos as P2[];
  const d=e.map(q=>{let m=Infinity;for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length],ux=b[0]-a[0],uy=b[1]-a[1],f=Math.max(0,Math.min(1,((q[0]-a[0])*ux+(q[1]-a[1])*uy)/(ux*ux+uy*uy)));m=Math.min(m,Math.hypot(q[0]-a[0]-ux*f,q[1]-a[1]-uy*f))}return m});
  // El centro medido se aparta un poco del eje también fuera de la variante: se entra y se sale de ella en 30 m.
  let a=d.findIndex(x=>x>2.5),b=d.length-1;while(d[b]<=2.5)b--;
  const largo=(i:number,j:number)=>{let s=0;for(let k=i;k<j;k++)s+=Math.hypot(e[k+1][0]-e[k][0],e[k+1][1]-e[k][1]);return s};
  const a0=a,b0=b;while(a>0&&largo(a,a0)<12)a--;while(b<e.length-1&&largo(b0,b)<12)b++;
  const cerca=(q:P2)=>v.reduce((m,p,i)=>Math.hypot(p[0]-q[0],p[1]-q[1])<Math.hypot(v[m][0]-q[0],v[m][1]-q[1])?i:m,0),i0=cerca(e[a])-3,i1=cerca(e[b])+3;
  const trozo:P2[]=[];for(let s=0,k=a;s<=largo(a,b);s+=PASO){while(k<b&&largo(a,k+1)<s)k++;const l=largo(a,k),h=Math.hypot(e[k+1][0]-e[k][0],e[k+1][1]-e[k][1])||1,f=(s-l)/h;trozo.push([e[k][0]+(e[k+1][0]-e[k][0])*f,e[k][1]+(e[k+1][1]-e[k][1])*f])}
  puntos.length=0;puntos.push(...[...v.slice(0,i0+1),...trozo.slice(1,-1),...v.slice(i1)].map(p=>p.map(r2) as P2));
  zona=[i0,i0+trozo.length];
  console.log(`  variante: ${i1-i0} puntos del trazado por ${trozo.length}, separación máxima ${Math.max(...d).toFixed(1)} m`);
}
// 2. Metro viejo -> metro nuevo. Los dos ejes van casi paralelos: basta con proyectar cada punto en su entorno.
const nuevo=structuredClone(def);nuevo.puntos=puntos;delete nuevo.ancho;
let {pista:p1,t:t1}=datos(structuredClone(nuevo));
const enEje=(t:any,[x,y]:P2,s0:number,alcance=60):[number,number]=>{
  let mejor:[number,number,number]=[Infinity,0,0];
  for(let d=-alcance;d<=alcance;d+=t.ds){
    const i=mod(Math.round((s0+d)/t.ds),t.n),j=(i+1)%t.n,ax=t.X[i]+t.cx,ay=-t.Z[i]+t.cy,ux=t.X[j]+t.cx-ax,uy=-t.Z[j]+t.cy-ay,h=ux*ux+uy*uy;
    const f=Math.max(0,Math.min(1,((x-ax)*ux+(y-ay)*uy)/h)),ex=x-ax-ux*f,ey=y-ay-uy*f,q=Math.hypot(ex,ey);
    if(q<mejor[0])mejor=[q,(i+f)*t.ds,(ex*uy-ey*ux)/Math.sqrt(h)]; // lateral, + a la derecha
  }
  return [mejor[1],mejor[2]];
};
const L0=t0.L,L1=t1.L,F=new Float64Array(t0.n+1);
for(let i=0;i<=t0.n;i++){
  const s=i*t0.ds,l=(izq0[i%t0.n]+der0[i%t0.n])/2,[m]=enEje(t1,enT0(s,l),s*L1/L0);
  F[i]=i===0?(m>L1/2?m-L1:m):Math.max(F[i-1]+.01,m+Math.round((F[i-1]-m)/L1)*L1);
}
const metro=(s:number)=>{ // admite metros negativos y más allá de la meta
  const v=Math.floor(s/L0),x=(s-v*L0)/t0.ds,i=Math.min(t0.n-1,Math.floor(x));return v*L1+F[i]+(F[i+1]-F[i])*(x-i)};
const anterior=(m:number)=>{const v=Math.floor((m-F[0])/L1),x=m-v*L1;let i=0;while(i<t0.n-1&&F[i+1]<x)i++;return v*L0+(i+(x-F[i])/(F[i+1]-F[i]))*t0.ds};
const vuelta=(s:number)=>Math.round(mod(metro(s),L1));

// 3. Bordes de toda la vuelta en metros y costuras en el eje nuevo, siempre en múltiplos de 3.
const nombres=Object.keys(perfiles),plan=leer(`data/tramos/vueltas/${id}.json`);
if(otra)Object.assign(perfiles[otra.tramo],{izq:otra.izq,der:otra.der});
const linea=(k:"izq"|"der")=>nombres.flatMap(n=>{const g=proyeccion(perfiles[n]);return perfiles[n][k].map(p=>{const [x,y]=g.metros(p as Punto);return [x+t0.cx,y+t0.cy] as P2})});
const bordes={izq:linea("izq"),der:linea("der")};
const colocados=(t:any)=>(["izq","der"] as const).map(k=>{let s=0;const a=bordes[k],T=t===t1?L1:L0;
  return a.map((p,i)=>{if(i)s+=Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1]);const v=enEje(t,p,i?s:0,i?45:30);let m=v[0];if(i===0&&m>T/2)m-=T;if(i)m+=Math.round((s-m)/T)*T;s=m;return [m,v[1],p] as [number,number,P2]})});
const lados=colocados(t1);
// Con holgura: un punto que cae justo en un vértice del eje se quedaba fuera por el redondeo (Bakú).
const lateral=(k:number,m:number)=>{const a=lados[k],q=(x:number)=>mod(x-m+L1/2,L1)-L1/2;let i=1,mejor=Infinity,r=0;
  for(;i<=a.length;i++){const u=a[i-1],w=a[i%a.length],x=q(u[0]),y=x+(mod(w[0]-u[0]+L1/2,L1)-L1/2);if(x<=1e-6&&y>=-1e-6&&y-x<mejor){mejor=y-x;r=u[1]+(w[1]-u[1])*(y-x<1e-6?0:-x/(y-x))}}
  if(mejor===Infinity)throw Error("Sin borde en "+m);return r};

// 4. Ancho real, relieve y boxes.
nuevo.ancho=Array.from({length:256},(_,i)=>{const m=i*L1/256,w=[-9,-6,-3,0,3,6,9].map(d=>lateral(1,mod(m+d,L1))-lateral(0,mod(m+d,L1)));return +(w.reduce((a,b)=>a+b)/7).toFixed(1)});
// Entre la entrada y la salida de boxes la calzada pintada incluye las bocas del carril, y el juego coloca el carril en
// medias anchuras: ahí no se pasa del ancho de la recta.
{const recta=nuevo.ancho.filter((_:number,i:number)=>{const m=i*L1/256;return m>L1-150||m<60}).sort((a:number,b:number)=>a-b),tope=+(1.05*recta[recta.length>>1]).toFixed(1);
  const a=metro(L0-def.boxes.entrada),b=metro(def.boxes.salida)+120;nuevo.ancho=nuevo.ancho.map((w:number,i:number)=>{const m=i*L1/256;return m>a||m<b?Math.min(w,tope):w})}
// Con otra variante, el ancho del juego se conserva fuera de ella y se mide solo dentro.
if(otra&&Array.isArray(def.ancho)){const [za,zb]=zona!.map(i=>i*L1/puntos.length),N=def.ancho.length;nuevo.ancho=nuevo.ancho.map((w:number,i:number)=>{const m=i*L1/256;return m>za&&m<zb?w:def.ancho[Math.round(mod(anterior(m)/L0,1)*N)%N]})}
if(Array.isArray(def.relieve?.m)){const h=def.relieve.m,N=h.length;nuevo.relieve={...def.relieve,m:h.map((_:number,i:number)=>{const x=mod(anterior(i*L1/N)/L0,1)*N,k=Math.floor(x);return +(h[k%N]+(h[(k+1)%N]-h[k%N])*(x-k)).toFixed(1)})}}
if(!otra)nuevo.anchoFuente="distancia entre las líneas blancas, medida sobre la foto (scripts/reconstruccion/recentrar.ts)";
nuevo.boxes={...def.boxes,entrada:Math.round(L1-metro(L0-def.boxes.entrada)),salida:Math.round(metro(def.boxes.salida))};
nuevo.fuenteTrazado=`${def.fuenteTrazado}; ${otra?"con la chicane de Fórmula 1, medida":"eje llevado al centro de la calzada medida"} sobre la foto (${id}, docs/RECONSTRUCCION-${id.toUpperCase()}.md)`;
({pista:p1,t:t1}=datos(structuredClone(nuevo)));

// 5. Georreferencia: la escena se centra en la caja del trazado, y el píxel de cada tramo tiene que caer donde antes.
const geo=GEOREF_BASE[id],D=[t1.cx-t0.cx,t1.cy-t0.cy] as Punto,z0=proyeccion({id,desde:0,hasta:0,teselas:[0,0,1,1,19]}),[gx,gy]=z0.pixel(D),n19=256*2**19;
const lon=gx/n19*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*gy/n19)))*180/Math.PI;
const rutaGeo="src/ui/editor/datosCircuitosEditor.ts",codigo=readFileSync(rutaGeo,"utf8"),re=new RegExp(`(\\n  ${id}: \\{ lat: )[-\\d.]+(, lon: )[-\\d.]+`);
if(!re.test(codigo))throw Error("No encuentro la georreferencia");
if(aplicar)writeFileSync(rutaGeo,codigo.replace(re,`$1${lat.toFixed(7)}$2${lon.toFixed(7)}`)
  // nombres de las curvas del editor
  .replace(new RegExp(`\\n  ${id}: \\[[\\s\\S]*?\\n  \\]`),b=>b.replace(/\{ s: ([\d.]+)/g,(_,x)=>`{ s: ${vuelta(+x)}`)));

// 6. Tramos.
const salidas:Record<string,Perfil>={},corte=(s:number)=>3*Math.round(metro(s)/t1.ds);
let ini=0;
for(const n of nombres){
  const d=structuredClone(perfiles[n]),fin=n===nombres.at(-1)?3*t1.n:corte(d.hasta*t0.ds/3),g=proyeccion(d),a=ini/3*t1.ds,b=fin/3*t1.ds;
  d.desde=ini;d.hasta=fin;
  (["izq","der"] as const).forEach((k,j)=>{d[k]=lados[j].map(([m,,p])=>[m<0?m+L1:m,p] as [number,P2]).filter(([m])=>m>a+1.2&&m<b-1.2).sort((x,y)=>x[0]-y[0]).map(([,p])=>g.pixel([p[0]-t0.cx,p[1]-t0.cy]).map(r2))});
  if(d.uniones)d.uniones=[a,b].map(m=>[0,1].map(k=>r2(lateral(k,mod(m,L1)))) as Punto) as [Punto,Punto];
  salidas[n]=d;plan[n]={...plan[n],fin,camara:3*Math.round(metro(plan[n].camara*t0.ds/3)/t1.ds)};
  guarda(`data/tramos/${n}.json`,enLinea(d));ini=fin;
}
escribe(`data/tramos/vueltas/${id}.json`,plan);
guarda(`data/circuitos/${id}.json`,`{${Object.entries(nuevo).map(([k,v])=>(["sentido","relieve","ancho"].includes(k)?"\n  ":"")+JSON.stringify(k)+":"+JSON.stringify(v)).join(",")}\n}`);

// 7. Decorado: todo lo que va en metros de vuelta. Los pilares, además, se miden desde el eje.
const rutaV=`data/visuales/${id}.json`,vis=leer(rutaV);
for(const b of vis.bridges??[])if(b.right!==undefined){const i=Math.floor(mod(b.s,L0)/t0.ds),o=(izq0[i]+der0[i])/2/Math.cos((b.angle??0)*Math.PI/180);b.right=+(b.right-o).toFixed(1);b.left=+(b.left+o).toFixed(1)}
// Los tramos que cruzan la meta empiezan en un metro negativo: sin conservarlo, quedan del revés y no se dibujan (Bakú).
const mover=(x:any)=>{if(Array.isArray(x))x.forEach(mover);else if(x&&typeof x==="object")for(const k in x){if(["s","s0","s1","sOver","sUnder","sMerge"].includes(k)&&typeof x[k]==="number")x[k]=x[k]<0?Math.round(metro(x[k])):vuelta(x[k]);else mover(x[k])}};
mover(vis);
for(const k of ["runoffZones","noTreeZones","forestCorridors","tecproZones"])if(vis[k])vis[k]=vis[k].map((z:number[])=>[vuelta(z[0]),vuelta(z[1]),...z.slice(2)]);
if(vis.pitBoxRange)vis.pitBoxRange=vis.pitBoxRange.map(vuelta);
if(vis.pitBoxVisual)vis.pitBoxVisual=vis.pitBoxVisual.map(vuelta);
escribe(rutaV,vis);
// La simulación reparte los garajes con el mismo rango.
if(vis.pitBoxRange&&aplicar){const f="src/sim/cajones.ts",t=readFileSync(f,"utf8"),q=new RegExp(`(\\b${id}: )\\[[^\\]]*\\]`);if(!q.test(t))throw Error("Faltan los garajes en "+f);writeFileSync(f,t.replace(q,`$1[${vis.pitBoxRange.join(", ")}]`))}

// 8. Anotaciones de la reconstrucción: [metro, lateral] desde el eje.
const punto=([s,l]:any[])=>{if(typeof l!=="number")return [r2(metro(s)*3/t1.ds),l];const s0=s*t0.ds/3,[m,q]=enEje(t1,enT0(mod(s0,L0),l),mod(metro(s0),L1),25);let v=m*3/t1.ds;v+=Math.round((metro(s0)*3/t1.ds-v)/(3*t1.n))*3*t1.n;return [r2(v),r2(q)]};
const m3=(s:number)=>Math.round(metro(s*t0.ds/3)*3/t1.ds);
for(const n of nombres){
  const ruta=`scripts/reconstruccion/capas/${n}.json`;if(!existsSync(ruta))continue;
  const d=leer(ruta),a=salidas[n].desde,b=salidas[n].hasta,o=perfiles[n],borde=(s:number,m:number)=>s===o.desde?a:s===o.hasta?b:m;
  const poli=(p:any[])=>p.map(x=>{const y=punto(x);return [borde(x[0],y[0]),y[1]]});
  for(const k in d){
    if(k==="pianos")d[k]=d[k].map((q:any[])=>[q[0],borde(q[1],m3(q[1])),borde(q[2],m3(q[2])),...q.slice(3)]);
    else if(k.endsWith("XY"))continue;
    else if(Array.isArray(d[k]))d[k]=d[k].map((e:any)=>Array.isArray(e)?poli(e):e.p?{...e,p:poli(e.p)}:e);
  }
  guarda(ruta,`{${Object.entries(d).map(([k,v])=>`"${k}":${Array.isArray(v)?`[${v.map(enLinea).join(",\n  ")}]`:enLinea(v)}`).join(",\n ")}}`);
}
const rutaG=`scripts/reconstruccion/guias-bordes-${id}.json`;
if(existsSync(rutaG))guarda(rutaG,`[${Array.from({length:t1.n},(_,i)=>[3*i,r2(lateral(0,i*t1.ds)),r2(lateral(1,i*t1.ds))]).map(enLinea).join(", ")}]`);
const rutaC=`scripts/reconstruccion/colores-${id}.json`;
if(existsSync(rutaC)){const d=leer(rutaC);for(const q of d.sinDefensas??[]){q[0]=m3(q[0]);q[1]=m3(q[1])}for(const k in d.soloEn??{})for(const q of d.soloEn[k]){q[0]=m3(q[0]);q[1]=m3(q[1])}
  // Los pianos van como «lado metro metro ancho», y los alcances como [metro, metro, alcance].
  for(const p of d.piezas??[])if(p.pianos)p.pianos=p.pianos.map((x:string)=>{const [l,a,b,...r]=x.split(" ");return [l,m3(+a),m3(+b),...r].join(" ")});
  for(const q of d.alcances??[]){q[0]=m3(q[0]);q[1]=m3(q[1])}
  escribe(rutaC,d,1)}

// Informe.
const dist=(a:Float32Array,b:Float32Array)=>{const v=Array.from(a,(x,i)=>Math.abs(x+b[i])/2).sort((x,y)=>x-y);return `mediana ${v[v.length>>1].toFixed(2)} m, p95 ${v[Math.floor(.95*v.length)].toFixed(2)} m, máximo ${v.at(-1)!.toFixed(2)} m`};
console.log(`${id}: ${L0.toFixed(0)} → ${L1.toFixed(0)} m, ${t0.n} → ${t1.n} puntos, media anchura ${t0.W_REAL.toFixed(2)} → ${t1.W_REAL.toFixed(2)} m`);
console.log("  eje al centro, antes:",dist(izq0,der0));
{const a=new Float32Array(t1.n),b=new Float32Array(t1.n);for(let i=0;i<t1.n;i++){a[i]=lateral(0,i*t1.ds);b[i]=lateral(1,i*t1.ds)}console.log("  eje al centro, ahora:",dist(a,b))}
console.log(`  centro de la escena (${D.map(x=>x.toFixed(2))}) m → lat ${lat.toFixed(7)}, lon ${lon.toFixed(7)}`);
console.log(`  boxes ${JSON.stringify(def.boxes)} → ${JSON.stringify(nuevo.boxes)}; garajes ${vis.pitBoxRange??"automáticos"}`);
console.log("  puentes",JSON.stringify(vis.bridges));
if(!aplicar)console.log("  Solo informe: añade --aplicar para escribir.");
