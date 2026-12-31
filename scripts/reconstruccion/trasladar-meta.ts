// Cambia dónde está la meta (el metro 0) de un circuito reconstruido y renumera todo lo que va en metros de vuelta. El
// eje físico no se mueve: son los mismos puntos, empezando por otro. CAMBIA LOS RESULTADOS de ese circuito: después
// hay que calibrar la pole y repasar las carreras (GUIA.md, «Mover la meta»).
// Uso: npx tsx scripts/reconstruccion/trasladar-meta.ts ID METROS [--salida-fija | --salida=M] [--aplicar]
//   METROS       cuánto se atrasa la meta, contra el sentido de la marcha (negativo: se adelanta). Se redondea a un
//                múltiplo del paso del eje (unos 3 m), para que los tramos casen al milímetro.
//   --salida-fija  la parrilla y el pórtico se quedan donde están: la meta y la salida pasan a ser dos líneas
//                («salida» en data/circuitos/ID.json, metros desde la meta). Sin esto se mueven con la meta.
//   --salida=M     la línea de salida queda a M metros de la meta nueva, medidos aparte: ni donde estaba ni con ella (Bakú).
//   Sin --aplicar solo informa y comprueba. Lo que se renumera:
//   data/circuitos/ID.json     puntos, ancho, relieve, boxes (`boxes.boca` se cuenta desde la entrada y va con ella),
//                              salida y rejilla (dónde queda el ancla de los minisectores, para que las zonas de
//                              adelantamiento y las rectas del Modo X no se muevan con la meta)
//   data/tramos/ID-*.json      costuras. El tramo por el que pasa la meta nueva se parte en dos: el principio de la
//                              vuelta va a ID-00 (al adelantarla, el final va detrás del último). Las piezas no se cortan: van enteras a la mitad donde tienen el centro
//   data/visuales/ID.json      metros de vuelta; los garajes, también en src/sim/cajones.ts
//   scripts/reconstruccion/    capas, guías de bordes y colores
//   datosCircuitosEditor.ts    nombres de curvas; en landmarks.ts, la fracción de vuelta de los monumentos
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";
import {proyeccion,type Punto} from "../../src/ui/map3d/proyeccion";
import {crearTramo,validarPerfil,type Perfil} from "../../src/ui/map3d/tramoLocal";
import {intervalos,medirCalzada} from "../../src/ui/map3d/conjunto";
import {leer,registro} from "./registro";
import {enLinea,mod,moverBoxes,moverColores,moverCurvas,moverVisuales,textoCajones,textoCapas,textoCircuito,type Cambio} from "./referencias";

const args=process.argv.slice(2),aplicar=args.includes("--aplicar"),fija=args.includes("--salida-fija"),aparte=args.find(a=>a.startsWith("--salida="))?.slice(9),[id,pedido]=args.filter(a=>!a.startsWith("--")),metros=Number(pedido);
if(!id||!/^[a-z0-9-]+$/.test(id)||id==="monza"||!Number.isFinite(metros)||!metros||aparte!==undefined&&(fija||!aparte||!(+aparte>=0&&+aparte<1000)))throw Error("Uso: trasladar-meta.ts ID METROS [--salida-fija | --salida=M] [--aplicar] (Monza guarda las uniones en el código)");
const r2=(x:number)=>+x.toFixed(2),escrituras=new Map<string,string>();
const guarda=(ruta:string,texto:string)=>escrituras.set(ruta,texto+"\n");
const datos=(d:any)=>{const pista:any=buildTrack(d),t:any=buildTrackData(pista,id,null);return {pista,t}};
type P2=[number,number];

const def=leer(`data/circuitos/${id}.json`),{pista:p0,t:t0}=datos(structuredClone(def)),perfiles=registro(id),nombres=Object.keys(perfiles);
const L=t0.L as number,n=t0.n as number,ds=t0.ds as number,pasos=Math.round(metros/ds),S=pasos*ds,U=3*pasos,V=3*n;
if(!pasos||Math.abs(S)>L/2)throw Error("Traslado fuera de rango");
const cambio:Cambio={metro:s=>s+S,L},u=(s:number)=>mod(s+U,V); // u: en las unidades de los tramos, tres por punto del eje

// 1. Los mismos puntos desde la meta nueva. Si cae entre dos, se añade uno sobre la recta que los une.
// Con pocos puntos el motor los une con una curva, que saldría distinta: se escribe el eje que ya corre, cada 3 m.
const esc=def.escala??1,curvo=L/def.puntos.length>=15,v:P2[]=curvo?Array.from({length:n},(_,i)=>[+(p0.xs[i]/esc).toFixed(4),+(p0.ys[i]/esc).toFixed(4)]):def.puntos,largo=[0];
v.forEach((a,i)=>{const b=v[(i+1)%v.length];largo.push(largo[i]+esc*Math.hypot(b[0]-a[0],b[1]-a[1]))});
if(Math.abs(largo.at(-1)!-L)>(curvo?2:.01))throw Error("Los puntos no miden lo que la vuelta");
const corte=curvo?largo[mod(-pasos,n)]:mod(-S,L);let i0=0;while(largo[i0+1]<=corte)i0++;
const f=(corte-largo[i0])/(largo[i0+1]-largo[i0]),q=v[(i0+1)%v.length];
const giro=(a:any[],i:number)=>[...a.slice(i),...a.slice(0,i)],nuevo=structuredClone(def);
nuevo.puntos=f*(largo[i0+1]-largo[i0])<.01?giro(v,i0):[[0,1].map(j=>+(v[i0][j]+(q[j]-v[i0][j])*f).toFixed(4)),...giro(v,(i0+1)%v.length)];
if(curvo)nuevo.suavizado=def.suavizado??12; // sin esto, buildTrack suaviza más la curvatura de los trazados densos y cambia la física

// 2. Perfiles repartidos por igual en la vuelta: cada muestra se lee donde estaba.
const gira=(a:number[],dec:number)=>a.map((_,i)=>{const x=mod(i-S/L*a.length,a.length),k=Math.floor(x);return +(a[k]+(a[(k+1)%a.length]-a[k])*(x-k)).toFixed(dec)});
if(Array.isArray(def.ancho))nuevo.ancho=gira(def.ancho,2);
if(Array.isArray(def.relieve?.m))nuevo.relieve={...def.relieve,m:gira(def.relieve.m,2)};
nuevo.boxes=moverBoxes(def.boxes,S);
if(nuevo.boxes.entrada<=0||nuevo.boxes.salida<=0)throw Error("La meta tiene que quedar entre la entrada y la salida de boxes");
delete nuevo.salida;const salida=aparte!==undefined?+aparte:(def.salida??0)+(fija?S:0);
if(salida<0)throw Error("La línea de salida no puede ir antes de la meta");
if(salida>=.5)nuevo.salida=Math.round(salida);
const ancla=mod((def.rejilla??0)+S+L/2,L)-L/2;if(Math.abs(ancla)<ds/2)delete nuevo.rejilla;else nuevo.rejilla=r2(ancla);
const {pista:p1,t:t1}=datos(structuredClone(nuevo));

// 3. Comprobar que el eje es el mismo, muestra a muestra.
const maximo=(g:(i:number,j:number)=>number)=>{let m=0;for(let i=0;i<n;i++)m=Math.max(m,g(mod(i-pasos,n),i));return m};
if(t1.n!==n)throw Error("Cambia el número de puntos del eje");
// De lado, lo que se mueve la pista; a lo largo, lo que se corren los metros sobre ella.
const falta=(a:number,b:number,lado:boolean)=>{const x=t1.X[b]+t1.cx-t0.X[a]-t0.cx,z=t1.Z[b]-t1.cy-t0.Z[a]+t0.cy,j=(a+1)%n,k=mod(a-1,n),ux=t0.X[j]-t0.X[k],uz=t0.Z[j]-t0.Z[k];return Math.abs(lado?x*uz-z*ux:x*ux+z*uz)/Math.hypot(ux,uz)};
const dEje=maximo((a,b)=>falta(a,b,true)),dLargo=maximo((a,b)=>falta(a,b,false));
const dAncho=maximo((a,b)=>2*Math.abs(p0.wr[a]*p0.wReal-p1.wr[b]*p1.wReal)),dAlto=maximo((a,b)=>Math.abs(t0.H[a]-t1.H[b]));
const dCurva=maximo((a,b)=>Math.abs(p0.curv[a]-p1.curv[b])),dRef=Math.abs(p0.refLap-p1.refLap),dMu=Math.abs(p0.car.mu/p1.car.mu-1);
if(dCurva>.002||dMu>.01)throw Error(`Cambiaría la física: curvatura ${dCurva.toFixed(4)} 1/m, agarre ${(100*dMu).toFixed(1)} %`);
if(dEje>(curvo?.05:.02)||dLargo>(curvo?.3:.02)||Math.hypot(t0.cx-t1.cx,t0.cy-t1.cy)>.02)throw Error(`El eje se movería ${dEje.toFixed(3)} m de lado y ${dLargo.toFixed(3)} a lo largo`);

// Las zonas de adelantamiento y de Modo X, y las detecciones, en el mismo sitio de la pista, aunque la meta caiga dentro de
// una celda (src/sim/track.ts, `limitesMs`).
const en=(p:any,i:number)=>p.ms[p.msOfPoint[i]],distintos=(k:string)=>{let m=0;for(let i=0;i<n;i++)if(Math.abs(Number(en(p0,mod(i-pasos,n))[k])-Number(en(p1,i)[k]))>.02)m+=ds;return m};
const suma=(p:any)=>p.ms.reduce((a:number,m:any)=>a+(m.sigue?0:m.overtake),0);
// Compara también el número de marcas: buscar solo la más cercana no detectaría una que desaparece.
function deteccion(k:string) {
  const puntos=(p:any,delta:number)=>p.ms.filter((m:any)=>m[k]&&!m.sigue).map((m:any)=>mod(Math.round(m.s0/p.ds)-delta,n)).sort((a:number,b:number)=>a-b);
  const antes=puntos(p0,0),despues=puntos(p1,pasos),m=antes.length;
  if(m!==despues.length)throw Error(`Cambiaría el número de marcas de ${k}: ${m} → ${despues.length}`);
  const dist=(a:number,b:number)=>Math.abs(mod(b-a+n/2,n)-n/2)*ds;
  let mejor=m?Infinity:0;
  for(let r=0;r<m;r++)mejor=Math.min(mejor,Math.max(...antes.map((x:number,i:number)=>dist(x,despues[(i+r)%m]))));
  return mejor;
}
const dSuma=Math.abs(suma(p0)-suma(p1)),dZonas=["overtake","xZone","drs"].map(distintos),dDet=["moDetect","drsDetect"].map(deteccion);
// (perder o repetir una frenada mueve la suma más de esto; el redondeo de una que está en el umbral justo, 0,13 en Bakú)
if(dSuma>.2)throw Error(`Cambiarían las zonas de adelantamiento: suman ${suma(p0).toFixed(2)} y sumarían ${suma(p1).toFixed(2)}`);
if(Math.max(deteccion("overtake"),dZonas[1],dZonas[2],...dDet)>0)throw Error(`Se moverían zonas de adelantamiento, Modo X, DRS o detecciones`);

// 4. Tramos. Se busca el metro de cada pieza en el eje para saber a qué mitad va.
const medir=(ps:Perfil[],t:any,curv:ArrayLike<number>)=>(medirCalzada(intervalos(ps.map(crearTramo),id,t.n,t.ds).lista,t,curv) as any).bordes as Float32Array[];
const bordes0=medir(Object.values(perfiles),t0,p0.curv);
const enEje=([x,y]:P2,a:number,b:number)=>{ // metro (en unidades de tramo) entre a y b
  let m=Infinity,s=a;for(let k=Math.floor(a/3);k<=Math.ceil(b/3);k++){const i=mod(k,n),j=(i+1)%n,X=t0.X[i],Y=-t0.Z[i],ux=t0.X[j]-X,uy=-t0.Z[j]-Y,h=Math.max(0,Math.min(1,((x-X)*ux+(y-Y)*uy)/(ux*ux+uy*uy))),d=Math.hypot(x-X-ux*h,y-Y-uy*h);if(d<m){m=d;s=3*(k+h)}}
  return s};
const cruce=mod(-U,V),plan=leer(`data/tramos/vueltas/${id}.json`),salidas:Record<string,Perfil>={},planes:Record<string,any>={};
const partido=nombres.find(k=>perfiles[k].desde<cruce&&cruce<perfiles[k].hasta);
// Los nombres siguen el orden de la vuelta: al atrasar la meta, el principio nuevo es ID-00; al adelantarla, lo que queda
// antes de ella es el último tramo, con el número siguiente.
const otro=pasos>0?`${id}-00`:`${id}-${String(Math.max(...nombres.map(k=>+k.split("-").at(-1)!))+1).padStart(2,"0")}`,[cero,final]=pasos>0?[otro,partido!]:[partido!,otro];
if(perfiles[`${id}-00`])throw Error(`Ya existe ${id}-00: la meta de este circuito ya se movió. Junta antes ese tramo con el último`);
const lineas=["grava","asfalto","verde","viales","basePintura","zonaSegura"] as const;
const centro=(p:number[][])=>p.reduce(([a,b],[x,y])=>[a+x/p.length,b+y/p.length],[0,0]) as P2;
const pinta=(d:any,dentro:(p:number[][])=>boolean)=>{ // deja en el perfil solo las piezas de su mitad
  for(const k of lineas)if(d[k])d[k]=d[k].filter(dentro);
  for(const k in d.materiales??{})d.materiales[k]=d.materiales[k].filter(dentro);
  for(const k of ["extras","defensas","pianos"])if(d[k])d[k]=d[k].filter((e:any)=>dentro(e.p));
  d.controles=(d.controles??[]).filter((p:number[])=>dentro([p]));
};
if(partido){
  const o=perfiles[partido];
  if(o.pianos.some(k=>!k.p)||o.bloques||o.terreno)throw Error(`${partido} lleva piezas referidas al borde: no se puede partir`);
  const g=proyeccion(o),donde=(p:number[][])=>enEje(g.metros(centro(p) as Punto),o.desde,o.hasta),i=cruce/3;
  const union=[r2(bordes0[0][i]),r2(bordes0[1][i])] as Punto,ext=o.uniones;
  if(!ext)throw Error(`${partido} no declara sus costuras`);
  const mitad=(antes:boolean)=>{
    const d=structuredClone(o),[a,b]=antes?[o.desde,cruce]:[cruce,o.hasta],m=1.2*3/ds;
    for(const k of ["izq","der"] as const)d[k]=o[k].filter(p=>{const s=enEje(g.metros(p as Punto),o.desde,o.hasta);return antes?s<cruce-m:s>cruce+m});
    d.uniones=antes?[ext[0],union]:[union,ext[1]];d.desde=u(a);d.hasta=u(b)||V;
    pinta(d,p=>(donde(p)<cruce)===antes);return d;
  };
  salidas[cero]=mitad(false);salidas[final]=mitad(true);
  const c=plan[partido],x=u(c.camara),medio=(d:Perfil)=>3*Math.round((d.desde+d.hasta)/6);
  const camara=(d:Perfil)=>x>=d.desde&&x<d.hasta?x:medio(d);
  planes[cero]={...c,fin:salidas[cero].hasta,titulo:`${c.titulo} (desde la meta)`,camara:camara(salidas[cero])};
  planes[final]={...c,fin:V,titulo:`${c.titulo} (hasta la meta)`,camara:camara(salidas[final])};
}
for(const k of nombres)if(k!==partido){
  salidas[k]={...perfiles[k],desde:u(perfiles[k].desde),hasta:u(perfiles[k].hasta)||V};
  planes[k]={...plan[k],fin:salidas[k].hasta,camara:u(plan[k].camara)};
}
const enOrden=Object.keys(salidas).sort((a,b)=>salidas[a].desde-salidas[b].desde);
for(const k of enOrden){validarPerfil(salidas[k]);guarda(`data/tramos/${k}.json`,enLinea(salidas[k]))}
guarda(`data/tramos/vueltas/${id}.json`,JSON.stringify(Object.fromEntries(enOrden.map(k=>[k,planes[k]])),null,2));
const bordes1=medir(enOrden.map(k=>salidas[k]),t1,p1.curv),dBorde=maximo((a,b)=>Math.max(...[0,1].map(k=>Math.abs(bordes0[k][a]-bordes1[k][b]))));
// En una horquilla, leer el borde unos centímetros más allá ya lo cambia (Mónaco, 0,18 m).
if(dBorde>.25)throw Error(`Los bordes cambiarían ${dBorde.toFixed(2)} m`);
guarda(`data/circuitos/${id}.json`,textoCircuito(nuevo));

// 5. Decorado, garajes, nombres de curvas y monumentos.
const vis=moverVisuales(leer(`data/visuales/${id}.json`),cambio);guarda(`data/visuales/${id}.json`,JSON.stringify(vis,null,2));
const cambia=(ruta:string,texto:string)=>escrituras.set(ruta,texto);
if(vis.pitBoxRange){const c=textoCajones(id,vis.pitBoxRange);cambia(c.ruta,c.texto)}
const rutaE="src/ui/editor/datosCircuitosEditor.ts";cambia(rutaE,moverCurvas(readFileSync(rutaE,"utf8"),id,cambio));
const rutaM="src/ui/landmarks.ts";cambia(rutaM,readFileSync(rutaM,"utf8").replace(new RegExp(`\\n  ${id}: \\[[\\s\\S]*?\\n  \\]`),b=>b.replace(/sFrac: ([\d.]+)/g,(_,x)=>`sFrac: ${+mod(+x+S/L,1).toFixed(4)}`)));

// 6. Anotaciones: [metro, lateral]. Las del tramo partido siguen el mismo reparto que sus piezas.
for(const k of nombres){
  const ruta=`scripts/reconstruccion/capas/${k}.json`;if(!existsSync(ruta))continue;
  const d=leer(ruta),o=perfiles[k],g=proyeccion({id,desde:0,hasta:0,teselas:[0,0,1,1,19]});
  const mitad=(antes:boolean|null)=>{
    const w=antes===null?u(o.desde)-o.desde:antes?salidas[final].desde-o.desde:salidas[cero].hasta-o.hasta,mueve=(p:any[])=>p.map(([s,l])=>[r2(s+w),l]);
    const toca=(s:number)=>antes===null||(s<cruce)===antes,medio=(p:any[])=>p.reduce((a,[s])=>a+s/p.length,0),r:any={};
    const global=(p:any[])=>enEje(g.metros(centro(p) as Punto),o.desde,o.hasta);
    for(const [c,x] of Object.entries(d) as [string,any][]){
      if(!Array.isArray(x)){r[c]=x;continue}
      r[c]=c==="pianos"?x.filter(p=>toca((p[1]+p[2])/2)).map(p=>[p[0],p[1]+w,p[2]+w,...p.slice(3)])
        :x.flatMap((e:any)=>{
          const p=Array.isArray(e)?e:e.xy??e.p,px=c.endsWith("XY")||!Array.isArray(e)&&(!!e.xy||c==="bordesXY");
          if(!toca(px?global(p):medio(p)))return [];
          return [px?e:Array.isArray(e)?mueve(e):{...e,p:mueve(e.p)}];
        });
      if(!r[c].length&&x.length)delete r[c];
    }
    return r;
  };
  if(k!==partido)guarda(ruta,textoCapas(mitad(null)));
  else for(const antes of [true,false])guarda(`scripts/reconstruccion/capas/${antes?final:cero}.json`,textoCapas(mitad(antes)));
}
const rutaG=`scripts/reconstruccion/guias-bordes-${id}.json`;
if(existsSync(rutaG))guarda(rutaG,`[${leer(rutaG).map(([s,...r]:number[])=>[u(s),...r]).sort((a:number[],b:number[])=>a[0]-b[0]).map(enLinea).join(", ")}]`);
const colores=moverColores(id,u);if(colores)guarda(colores.ruta,JSON.stringify(colores.datos,null,1));

// Informe.
console.log(`${id}: la meta se ${S>0?"atrasa":"adelanta"} ${Math.abs(S).toFixed(2)} m (${pasos} pasos de ${ds.toFixed(4)} m) y queda en el metro ${corte.toFixed(1)} de antes`);
console.log(`  línea de salida: ${salida>=.5?`a ${nuevo.salida} m de la meta, ${aparte!==undefined?`a ${Math.abs(salida-S-(def.salida??0)).toFixed(1)} m de donde estaba`:fija?"donde estaba":"movida con ella"}`:"en la meta"}`);
console.log(`  eje: ${n} puntos, ${L.toFixed(2)} → ${t1.L.toFixed(2)} m, se mueve ${(1000*dEje).toFixed(1)} mm de lado y ${(1000*dLargo).toFixed(1)} a lo largo como mucho`);
console.log(`  ancho hasta ${dAncho.toFixed(3)} m, altura hasta ${dAlto.toFixed(3)} m y bordes hasta ${dBorde.toFixed(3)} m de diferencia, por volver a leer las muestras`);
console.log(`  física: curvatura hasta ${dCurva.toFixed(5)} 1/m, agarre ${(100*dMu).toFixed(2)} % y vuelta de referencia ${dRef.toFixed(3)} s de diferencia`);
if(curvo)console.log(`  el eje pasa de ${def.puntos.length} a ${n} puntos, sobre la misma curva`);
console.log(`  boxes ${JSON.stringify(def.boxes)} → ${JSON.stringify(nuevo.boxes)}; garajes ${vis.pitBoxRange??"automáticos"}`);
console.log(`  zonas que cambian de sitio: adelantamiento ${dZonas[0].toFixed(0)} m (suman ${suma(p0).toFixed(2)} → ${suma(p1).toFixed(2)}), Modo X ${dZonas[1].toFixed(0)}, DRS ${dZonas[2].toFixed(0)}; detecciones, ${dDet[0].toFixed(0)} y ${dDet[1].toFixed(0)} m`);
console.log(`  ${partido?`${partido} se parte en el metro ${cruce}: ${cero} (0–${salidas[cero].hasta}) y ${final} (${salidas[final].desde}–${V}). Revisa sus títulos en data/tramos/vueltas/${id}.json`:"la meta cae en una costura"}`);
console.log(`  partidas a medias sin referencia (META_ANTES, en src/sim/origen.ts): ${id}: { x: ${p0.xs[0]}, y: ${p0.ys[0]}, L: ${L} }`);
if(aplicar)for(const [ruta,texto] of escrituras)writeFileSync(ruta,texto);
else console.log(`  Solo informe (${escrituras.size} ficheros): añade --aplicar para escribir.`);
