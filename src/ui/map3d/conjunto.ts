import type { crearTramo } from "./tramoLocal";
import { cotaPeralte } from "../geometriaVisual";
type Tramo = ReturnType<typeof crearTramo>;

// Conservar el lado y el metro de la vuelta. Si se agota el margen,
// devolver null para que el generador decida si puede omitir la pieza.
export function lateralLibre(tramos:{tramo:Tramo}[],q:{x:number;z:number;rx:number;rz:number},lat:number,radio:number,maximo=65){
  for(let paso=0;paso<=maximo;paso+=.5){
    const d=lat+Math.sign(lat)*paso;
    if(!tramos.some(({tramo})=>tramo.sinArboles(q.x+d*q.rx,q.z+d*q.rz,radio)))return d;
  }
  return null;
}

// Distancia a la primera defensa a lo largo de la normal, en el corte adelantado t metros.
export function distanciaDefensa(tramos:{tramo:Tramo}[],q:{x:number;z:number;rx:number;rz:number},lado:number,t=0){
  const rx=q.rx*lado,rz=q.rz*lado;
  let limite=Infinity;
  for(const {tramo} of tramos)for(const linea of tramo.vallado){
    for(let i=1;i<linea.length;i++){
      const [x,y]=linea[i-1],[u,v]=linea[i];
      const a=(x-q.x)*rz+(y+q.z)*rx,b=(u-q.x)*rz+(v+q.z)*rx;
      if((a>t)===(b>t))continue;
      const f=(t-a)/(b-a);
      const d=(x-q.x+(u-x)*f)*rx-(y+q.z+(v-y)*f)*rz;
      if(d>0)limite=Math.min(limite,d);
    }
  }
  return limite;
}

// Centro y media anchura de la calzada medida, en metros desde el eje de la simulación y por cada uno de sus
// puntos. En las costuras, donde no hay línea, se interpola. Con tramos sueltos, el resto de la vuelta queda igual.
export function medirCalzada(lista:{tramo:Tramo;inicio:number;fin:number}[],
  t:{X:ArrayLike<number>;Z:ArrayLike<number>;n:number;ds:number;wr:ArrayLike<number>;W_REAL:number},
  curv:ArrayLike<number>){
  const {n}=t,bordes=[0,1].map(()=>new Float32Array(n).fill(NaN));
  for(const {tramo,inicio,fin} of lista)for(let i=inicio;i<fin;i++){
    const a=(i+n-1)%n,b=(i+1)%n,dx=t.X[b]-t.X[a],dz=t.Z[b]-t.Z[a],h=Math.hypot(dx,dz)||1;
    const rx=-dz/h,rz=dx/h;
    tramo.lineas.forEach((l,k)=>{
      let mejor=NaN;
      for(let j=1;j<l.length;j++){
        const [x,y]=l[j-1],[u,v]=l[j];
        const p=(x-t.X[i])*rz+(y+t.Z[i])*rx,q=(u-t.X[i])*rz+(v+t.Z[i])*rx;
        if((p>0)===(q>0))continue;
        const f=p/(p-q),d=(x-t.X[i]+(u-x)*f)*rx-(y+t.Z[i]+(v-y)*f)*rz;
        if(Math.abs(d)<25&&!(Math.abs(d)>=Math.abs(mejor)))mejor=d;
      }
      bordes[k][i]=mejor;
    });
  }
  const nominal=(k:number,i:number)=>(k?1:-1)*t.W_REAL*t.wr[i],dentro=new Uint8Array(n);
  for(const {inicio,fin} of lista)dentro.fill(1,inicio,fin);
  const rellenos=bordes.map((b,k)=>b.map((d,i)=>{
    if(!isNaN(d))return d;
    if(!dentro[i])return nominal(k,i);
    let p=1,q=1;
    while(p<n&&isNaN(b[(i-p+n)%n])&&dentro[(i-p+n)%n])p++;
    while(q<n&&isNaN(b[(i+q)%n])&&dentro[(i+q)%n])q++;
    const en=(j:number)=>isNaN(b[j])?nominal(k,j):b[j];
    return (en((i-p+n)%n)*q+en((i+q)%n)*p)/(p+q);
  }));
  // sin escalones: los coches van por aquí
  const V=Math.max(1,Math.round(24/t.ds)),suave=(a:Float32Array)=>a.map((_,i)=>{
    let s=0;for(let k=-V;k<=V;k++)s+=a[(i+k+n)%n];return s/(2*V+1)});
  const [izq,der]=rellenos.map(b=>suave(suave(b)));
  // La trazada (centro y medio) vuelve al eje en las curvas cerradas: más por dentro, el coche dibujado iría mucho más
  // lento que el simulado. calzada es siempre la medida.
  const en=(x:number)=>1-suavizar(.012,.035,x),f=suave(suave(Float32Array.from({length:n},(_,i)=>en(Math.abs(curv[i])))));
  return {bordes:rellenos,calzada:{izq,der},centro:izq.map((a,i)=>f[i]*(a+der[i])/2),
    medio:izq.map((a,i)=>f[i]*(der[i]-a)/2+(1-f[i])*t.W_REAL*t.wr[i])};
}

// Medir la primera defensa a lo largo de la normal, incluido el ancho
// del objeto. En un acceso abierto se omite el puesto.
export function sitioProtegido(tramos:{tramo:Tramo}[],q:{x:number;z:number;rx:number;rz:number},lado:number){
  const rx=q.rx*lado,rz=q.rz*lado;
  const cortes=[-2,0,2].map(t=>distanciaDefensa(tramos,q,lado,t));
  const muro=Math.max(...cortes);
  if(muro>80||muro-Math.min(...cortes)>3)return null;
  for(let d=muro+3.5;d<=muro+8;d+=1){
    let libre=true;
    for(const t of [-2,0,2])for(const l of [d-2,d,d+2]){
      if(tramos.some(({tramo})=>tramo.sinArboles(q.x+rx*l+rz*t,q.z+rz*l-rx*t)))libre=false;
    }
    if(libre)return d;
  }
  return null;
}

// Preferir el pórtico simétrico. Si no cabe, conservar el primer apoyo libre en voladizo.
export function apoyosSalida(minimo: number, libre: (lateral: number) => boolean): number[] {
  let primero: number | undefined;
  for (let d = minimo; d <= Math.max(22, minimo); d += 0.5) {
    const der = libre(d), izq = libre(-d);
    if (der && izq) return [d, -d];
    if (der || izq) primero ??= der ? d : -d;
  }
  return primero === undefined ? [] : [primero];
}

// Hasta dónde llega un puente a la derecha y a la izquierda, y en qué lados apoya. Con la defensa lejos
// (o sin sitio: Infinity) el puente vuela desde el otro lado y acaba en el borde, sin cruzar la escapatoria.
export function repartirPuente(der:number,izq:number,borde:number,lejos=22):[number,number,boolean,boolean]{
  if(der===Infinity&&izq===Infinity)return [0,0,false,false];
  const d=der<=lejos||der<=izq,i=izq<=lejos||izq<der;
  return [d?der:borde,i?izq:borde,d,i];
}

// Sitios que se prueban, por orden, para un puente que no cabe donde dice la foto. der e izq son lo que hay de cada
// pilar a su sitio de partida; lados, los que apoyan (1 derecha, -1 izquierda). El extremo en voladizo declarado no se
// toca: no lleva pilar, y alargarlo para que «quepa» cambiaría lo medido. Con voladizo se prueban antes los pilares tal
// cual, porque el primer intento también cuenta el tablero, que va por encima.
export function reajustesPuente(der:number,izq:number,holgura:number,lados:number[],voladizo?:number){
  const grupos=lados.length===2?[lados,[lados[0]],[lados[1]]]:[lados];
  const sitio=(mas:number)=>({der:voladizo===1?der:Math.max(der,holgura+mas),izq:voladizo===-1?izq:Math.max(izq,holgura+mas)});
  return [...(voladizo?[{der,izq,lados}]:[]),
    ...[0,3,7].flatMap(mas=>grupos.map(quien=>({...sitio(mas),lados:quien})))];
}

export function intervalos(tramos: Tramo[], id: string, n:number, ds:number) {
  const ocupados = new Uint8Array(n);
  const lista = tramos.filter(t=>t.id===id).map(tramo=>{
    const inicio=Math.round(tramo.desde/ds), fin=Math.round(tramo.hasta/ds);
    if(inicio<0 || inicio>=fin || fin>n) throw Error("Tramo fuera de la vuelta");
    for(let i=inicio;i<fin;i++){
      if(ocupados[i]) throw Error("Solapamiento en el metro "+Math.round(i*ds));
      ocupados[i]=1;
    }
    return {inicio,fin,tramo};
  });
  return {lista,ocupados};
}

// Malla de altura común a todos los tramos. Cada celda se divide por la misma
// diagonal para que la pintura, el asfalto y el terreno no se atraviesen.
type V = [number,number,number]; // este, norte, altura relativa
type Eje = {X:ArrayLike<number>; Z:ArrayLike<number>; H:ArrayLike<number>; n:number;
  bank?:ArrayLike<number>; wr?:ArrayLike<number>; W_REAL?:number};
// boxes da la distancia al carril de boxes. Su explanada va a la cota de la recta.
// cruce declara un paso superior (Suzuka): el terreno sigue a la pista de abajo y
// tablero(x,y) da la cota de la de arriba, que vuela entre los dos taludes.
// El talud se mide desde el eje de abajo porque el cruce puede ser oblicuo.
type Cruce={sobre:number;bajo:number;ds:number};
const VUELO=48,TALUD:[number,number]=[19,32],ANCHO_TABLERO:[number,number]=[14,26];
// Nodos de la rejilla en una sola cifra: con millones de consultas, montar una cadena para cada una se nota.
const claveNodo=(i:number,j:number)=>(i+32768)*65536+j+32768;
const suavizar=(a:number,b:number,x:number)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
// corrige suma metros a la cota de un nodo: el perfil propio de la calle de boxes.
// escalones afina la malla donde dos tramos próximos van a distinta altura (la horquilla de Mónaco). No admite peraltes.
// llano da hasta cuántos metros del eje k sigue el suelo a la altura de la calle, sin mezclarse con otras (12 si no se dice).
export function relieveComun(t:Eje,suave=false,boxes?:(x:number,y:number)=>number,cruce?:Cruce,corrige?:(x:number,y:number)=>number,escalones=false,llano?:(k:number)=>number){
  const alturas=new Map<number,number>();
  const paso=12;
  const lejosDe=(k:number,s:number)=>{const L=t.n*cruce!.ds,d=Math.abs(k*cruce!.ds-s)%L;return Math.min(d,L-d)};
  const alCruce=(k:number)=>lejosDe(k,cruce!.sobre);
  const tn = t.n;
  const px0 = new Float64Array(tn), py0 = new Float64Array(tn);
  const pdx = new Float64Array(tn), pdy = new Float64Array(tn), pinv = new Float64Array(tn);
  const ph0 = new Float64Array(tn), pdh = new Float64Array(tn), pskip = new Uint8Array(tn);
  for (let k = 0; k < tn; k++) {
    const l = (k + 1) % tn;
    const dxk = t.X[l] - t.X[k], dyk = t.Z[k] - t.Z[l];
    px0[k] = t.X[k]; py0[k] = -t.Z[k];
    pdx[k] = dxk; pdy[k] = dyk;
    pinv[k] = 1 / (dxk * dxk + dyk * dyk || 1);
    ph0[k] = t.H[k]; pdh[k] = t.H[l] - t.H[k];
    if (cruce && alCruce(k) < VUELO) pskip[k] = 1;
  }
  const {sobrecota,peraltada}=escalones?desniveles(t,paso,(x,y)=>base(x,y,cota)):peraltes(t,paso,boxes);
  const FINO=escalones?FINO_ESCALON:FINO_PERALTE;
  // Cota de la pista de arriba en un nodo cercano al tablero, con su distancia a los
  // ejes de arriba (lateral) y de abajo (hueco). Fuera de su entorno devuelve null.
  function arriba(i:number,j:number){
    if(!cruce)return null;
    let lateral=Infinity,h=0,largo=0,hueco=Infinity;
    for(let k=0;k<t.n;k++){
      const d=Math.hypot(i*paso-t.X[k],j*paso+t.Z[k]);
      if(lejosDe(k,cruce.bajo)<120)hueco=Math.min(hueco,d);
      if(alCruce(k)>VUELO+30)continue;
      if(d<lateral){lateral=d;h=t.H[k];largo=alCruce(k)}
    }
    return lateral<ANCHO_TABLERO[1]&&largo<VUELO?{h,hueco,lateral}:null;
  }
  function cota(i:number,j:number){
    const clave=claveNodo(i,j),guardada=alturas.get(clave);
    if(guardada!==undefined)return guardada;
    const qx = i * paso, qy = j * paso;
    let mejor=Infinity,h=0,suma=0,pesos=0,cerca=0;
    for(let k=0;k<tn;k++){
      if(pskip[k])continue;
      const x=qx-px0[k], y=qy-py0[k];
      const dx=pdx[k], dy=pdy[k];
      let f=(x*dx+y*dy)*pinv[k];
      if(f<0)f=0;else if(f>1)f=1;
      const ex=x-dx*f, ey=y-dy*f;
      const d=ex*ex+ey*ey;
      const cotaEje=ph0[k]+f*pdh[k];
      if(d<mejor){mejor=d;h=cotaEje;cerca=k}
      if(suave){const w=1/(d*d+1);suma+=w*cotaEje;pesos+=w}
    }
    // Entre tramos próximos con cotas distintas la más cercana salta a mitad
    // de camino. Junto a la calzada se conserva y después se reparte.
    if(suave){
      let u=Math.max(0,Math.min(1,(Math.sqrt(mejor)-(llano?.(cerca)??12))/12));
      h+=(suma/pesos-h)*u*u*(3-2*u);
    }
    // Talud: el terreno sube del paso inferior al nivel del tablero.
    const a=arriba(i,j);
    if(a)h+=(a.h-h)*suavizar(...TALUD,a.hueco)*(1-suavizar(...ANCHO_TABLERO,a.lateral));
    if(corrige)h+=corrige(qx,qy);
    alturas.set(clave,h);
    return h;
  }
  const cotasTablero=new Map<number,number>();
  function cotaTablero(i:number,j:number){
    const clave=claveNodo(i,j);
    let v=cotasTablero.get(clave);
    if(v===undefined){v=arriba(i,j)?.h??cota(i,j);cotasTablero.set(clave,v);}
    return v;
  }
  function base(x:number,y:number,cota:(i:number,j:number)=>number){
    const i=Math.floor(x/paso),j=Math.floor(y/paso),u=x/paso-i,v=y/paso-j;
    const h=cota(i,j);
    return h+(cota(i+1,j+1)-h)*Math.min(u,v)+(u>v?cota(i+1,j)-h:cota(i,j+1)-h)*Math.abs(u-v);
  }
  const enPeralte=(x:number,y:number)=>peraltada(Math.floor(x/paso),Math.floor(y/paso));
  const altura=(x:number,y:number)=>base(x,y,cota)+(enPeralte(x,y)?sobrecota(x,y):0);
  const tablero=(x:number,y:number)=>base(x,y,cotaTablero)+(enPeralte(x,y)?sobrecota(x,y):0);
  function dividir(p:V[],eje:number,emitir:(p:V[])=>void){
    cortar(p,eje,paso,q=>{
      let sx=0,sy=0;
      const len=q.length;
      for(let i=0;i<len;i++){sx+=q[i][0];sy+=q[i][1];}
      if(enPeralte(sx/len,sy/len))cortar(q,0,FINO,emitir);
      else emitir(q);
    });
  }
  function cortar(p:V[],eje:number,paso:number,emitir:(p:V[])=>void){
    if(eje===3){ emitir(p); return }
    const len=p.length;
    let min=Infinity,max=-Infinity;
    for(let i=0;i<len;i++){
      const w=eje===2?p[i][0]-p[i][1]:p[i][eje];
      if(w<min)min=w;
      if(w>max)max=w;
    }
    const corte=Math.max(Math.floor((min+1e-7)/paso)+1,Math.round((min+max)/(2*paso)))*paso;
    if(corte>=max-1e-7){ cortar(p,eje+1,paso,emitir);return }
    const iz:V[]=[],de:V[]=[];
    for(let i=0;i<len;i++){
      const a=p[i],b=p[(i+1)%len];
      const u=(eje===2?a[0]-a[1]:a[eje])-corte;
      const v=(eje===2?b[0]-b[1]:b[eje])-corte;
      if(u<=0)iz.push(a);
      if(u>=0)de.push(a);
      if(u*v<0){
        const f=u/(u-v);
        const q:V=[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])];
        iz.push(q);de.push(q);
      }
    }
    cortar(iz,eje,paso,emitir);cortar(de,eje,paso,emitir);
  }
  // Compartir las celdas también en las costuras, sin duplicar césped.
  const usadas=new Set<string>();
  function suelo(inicio:number,fin:number){
    const celdas:[number,number][][]=[];
    for(let k=inicio;k<fin;k+=3){
      const a=Math.floor(t.X[k]/paso),b=Math.floor(-t.Z[k]/paso);
      for(let i=a-6;i<=a+6;i++)for(let j=b-6;j<=b+6;j++){
        const clave=i+","+j;
        if(usadas.has(clave)) continue;
        usadas.add(clave);
        const lado=peraltada(i,j)?FINO:paso;
        for(let x=i*paso;x<(i+1)*paso;x+=lado)for(let y=j*paso;y<(j+1)*paso;y+=lado)
          celdas.push([[x,y],[x+lado,y],[x+lado,y+lado],[x,y+lado]]);
      }
    }
    return celdas;
  }
  return {altura,tablero,dividir,paso,suelo};
}

/**
 * Quita de unas celdas convexas los huecos, también convexos, y devuelve lo que queda en cuadriláteros (los triángulos
 * repiten la última esquina). Abre el césped de los tramos sobre la zanja de una calle de boxes en túnel (Yas Marina).
 */
export function abrirHuecos(celdas:[number,number][][],huecos:[number,number][][]){
  type P=[number,number];
  const area=(p:P[])=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2;
  // Lo que queda a cada lado de la recta a-b.
  const partir=(p:P[],a:P,b:P)=>{
    const lado=(q:P)=>(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]),iz:P[]=[],de:P[]=[];
    p.forEach((q,i)=>{
      const r=p[(i+1)%p.length],u=lado(q),v=lado(r);
      if(u>=0)iz.push(q);
      if(u<=0)de.push(q);
      if(u*v<0){const f=u/(u-v),x:P=[q[0]+f*(r[0]-q[0]),q[1]+f*(r[1]-q[1])];iz.push(x);de.push(x)}
    });
    return [iz,de];
  };
  const limites=(p:P[])=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
  const lista=huecos.map(h=>area(h)<0?[...h].reverse():h).map(h=>({h,l:limites(h)}));
  return celdas.flatMap(celda=>{
    let quedan=[celda],tocada=false;
    const c=limites(celda);
    for(const {h,l} of lista){
      if(l[0]>=c[2]||l[2]<=c[0]||l[1]>=c[3]||l[3]<=c[1])continue;
      tocada=true;
      quedan=quedan.flatMap(p=>{
        const fuera:P[][]=[];let resto=p;
        for(let i=0;i<h.length&&resto.length>2;i++){
          const [dentro,trozo]=partir(resto,h[i],h[(i+1)%h.length]);
          if(trozo.length>2&&Math.abs(area(trozo))>1e-4)fuera.push(trozo);
          resto=dentro;
        }
        // Si no se llega a cortar, se conserva entera.
        return resto.length>2&&Math.abs(area(resto))>1e-4?fuera:[p];
      });
    }
    if(!tocada)return [celda];
    return quedan.flatMap(p=>Array.from({length:Math.ceil((p.length-2)/2)},(_,k)=>[p[0],p[2*k+1],p[2*k+2],p[2*k+3]??p[2*k+2]]));
  });
}

// Sobrecota de las curvas peraltadas, la misma que siguen los coches. Se
// interpola en una rejilla más fina, solo en las celdas próximas, y acaba en
// cero antes de su borde para no abrir grietas con las celdas grandes.
const FINO_PERALTE=3,ALCANCE=24;
function peraltes(t:Eje,paso:number,boxes?:(x:number,y:number)=>number){
  // La explanada de boxes sigue el plano de la recta: ahí la sobrecota no se
  // desvanece hasta rebasarla.
  const lejos=(k:number)=>boxes&&boxes(t.X[k],-t.Z[k])<40?66:ALCANCE;
  const FINO=FINO_PERALTE,{bank,wr,W_REAL}=t,celdas=new Set<number>(),cotas=new Map<number,number>();
  if(bank&&wr&&W_REAL)for(let k=0;k<t.n;k++){
    if(Math.abs(bank[k])<1e-4)continue;
    const r=lejos(k)+2*FINO;
    for(let i=Math.floor((t.X[k]-r)/paso);i<=Math.floor((t.X[k]+r)/paso);i++)
      for(let j=Math.floor((-t.Z[k]-r)/paso);j<=Math.floor((-t.Z[k]+r)/paso);j++)celdas.add(claveNodo(i,j));
  }
  // Repartir los segmentos del eje por casillas evita recorrer la vuelta entera
  // en cada vértice. Más allá de ALCANCE la cota es cero.
  const cerca=new Map<string,number[]>(),casilla=ALCANCE+FINO;
  if(celdas.size)for(let k=0;k<t.n;k++){
    const l=(k+1)%t.n,x0=Math.min(t.X[k],t.X[l]),x1=Math.max(t.X[k],t.X[l]),y0=-Math.max(t.Z[k],t.Z[l]),y1=-Math.min(t.Z[k],t.Z[l]);
    const r=lejos(k);
    for(let i=Math.floor((x0-r)/casilla);i<=Math.floor((x1+r)/casilla);i++)
      for(let j=Math.floor((y0-r)/casilla);j<=Math.floor((y1+r)/casilla);j++){
        const c=i+","+j,v=cerca.get(c);
        if(v)v.push(k);else cerca.set(c,[k]);
      }
  }
  function exacta(x:number,y:number){
    let mejor=Infinity,cota=0;
    const fuera=boxes?Math.max(0,Math.min(1,(boxes(x,y)-34)/16)):1;
    for(const k of cerca.get(Math.floor(x/casilla)+","+Math.floor(y/casilla))??[]){
      const l=(k+1)%t.n,px=x-t.X[k],py=y+t.Z[k],dx=t.X[l]-t.X[k],dy=t.Z[k]-t.Z[l];
      const largo=dx*dx+dy*dy||1,f=Math.max(0,Math.min(1,(px*dx+py*dy)/largo));
      const d=Math.hypot(px-dx*f,py-dy*f);
      if(d>=mejor)continue;
      mejor=d;
      const angulo=bank![k]+f*(bank![l]-bank![k]);
      if(!angulo||d>=ALCANCE&&fuera===1){cota=0;continue}
      const lateral=Math.sign(px*dy-py*dx)*d,semi=W_REAL!*(wr![k]+f*(wr![l]-wr![k]));
      // Mantener la cota hasta la defensa y bajar después al terreno.
      const u=fuera*Math.max(0,Math.min(1,(d-semi-7)/(ALCANCE-semi-7)));
      cota=cotaPeralte(lateral,semi,angulo)*(1-u*u*(3-2*u));
    }
    return cota;
  }
  function nodo(i:number,j:number){
    const clave=claveNodo(i,j);let v=cotas.get(clave);
    if(v===undefined)cotas.set(clave,v=exacta(i*FINO,j*FINO));
    return v;
  }
  function sobrecota(x:number,y:number){
    const i=Math.floor(x/FINO),j=Math.floor(y/FINO),u=x/FINO-i,v=y/FINO-j,h=nodo(i,j);
    return h+(nodo(i+1,j+1)-h)*Math.min(u,v)+(u>v?nodo(i+1,j)-h:nodo(i,j+1)-h)*Math.abs(u-v);
  }
  return {sobrecota,peraltada:(i:number,j:number)=>celdas.has(claveNodo(i,j))};
}

// Corrección de la malla de 12 m donde pasan dos tramos a menos de 36 m y con más de 1 m de desnivel: cada calzada
// conserva su cota hasta LLANO metros del eje y el escalón queda entre las dos. Fuera de esas celdas vale cero.
// SEPARADO: metros de vuelta desde los que otro punto del eje cuenta como otro tramo. Con más, por dentro de una curva queda un salto.
const FINO_ESCALON=1.2,LLANO=6.8,SEPARADO=24;
function desniveles(t:Eje,paso:number,base:(x:number,y:number)=>number){
  const {n}=t,ds=Math.hypot(t.X[1]-t.X[0],t.Z[1]-t.Z[0]),lejos=(a:number,b:number,m=45)=>{const d=Math.abs(a-b);return Math.min(d,n-d)*ds>m};
  const marca=new Uint8Array(n);
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
    if(Math.abs(t.H[a]-t.H[b])<1||!lejos(a,b)||(t.X[a]-t.X[b])**2+(t.Z[a]-t.Z[b])**2>36*36)continue;
    for(let k=-8;k<=8;k++)marca[(a+k+n)%n]=marca[(b+k+n)%n]=1;
  }
  // Se busca el eje más próximo también 72 m antes y después de lo marcado, para que el final no tire del vecino.
  const ejes=[...marca.keys()].filter(k=>marca[k]),amplio=new Uint8Array(n);
  for(const k of ejes)for(let j=-24;j<=24;j++)amplio[(k+j+n)%n]=1;
  const todos=[...amplio.keys()].filter(k=>amplio[k]);
  // Los que pueden contar en cada celda, para no recorrerlos todos en cada nodo.
  const lista=new Map<string,number[]>(),vecinos=(x:number,y:number)=>{
    const i=Math.round(x/paso),j=Math.round(y/paso),clave=i+","+j;
    if(!lista.has(clave))lista.set(clave,todos.filter(k=>(t.X[k]-i*paso)**2+(t.Z[k]+j*paso)**2<50*50));
    return lista.get(clave)!;
  };
  const cerca=(x:number,y:number,vale:(k:number)=>boolean)=>{
    let d2=Infinity,h=0,cual=-1;
    for(const k of vecinos(x,y)){
      if(!vale(k))continue;
      const l=(k+1)%n,dx=t.X[l]-t.X[k],dy=t.Z[k]-t.Z[l],px=x-t.X[k],py=y+t.Z[k];
      const f=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1))),q=(px-dx*f)**2+(py-dy*f)**2;
      if(q<d2){d2=q;h=t.H[k]+f*(t.H[l]-t.H[k]);cual=k}
    }
    return {d:Math.sqrt(d2),h,cual};
  };
  const cotas=new Map<string,number>(),celdas=new Set<string>(),junto=new Set<string>(); // junto: nodos en la calzada o a su lado
  function exacta(i:number,j:number){
    const clave=i+","+j;
    if(!cotas.has(clave)){
      const x=i*FINO_ESCALON,y=j*FINO_ESCALON,a=cerca(x,y,()=>true);
      let v=0;
      if(a.d<8)junto.add(clave);
      if(a.d<22){
        const b=cerca(x,y,k=>lejos(k,a.cual,SEPARADO));
        const r=Math.max(.1,(a.d+b.d)/2-LLANO),mezcla=a.d<=LLANO||b.d===Infinity?0:.5*(1-suavizar(0,1,(b.d-a.d)/2/r));
        v=(a.h+(b.cual<0?0:(b.h-a.h)*mezcla)-base(x,y))*(1-suavizar(12,22,a.d));
      }
      cotas.set(clave,v);
    }
    return cotas.get(clave)!;
  }
  const por=Math.round(paso/FINO_ESCALON),candidatas=new Set<string>();
  for(const k of ejes)for(let i=Math.floor((t.X[k]-22)/paso);i<=Math.floor((t.X[k]+22)/paso);i++)
    for(let j=Math.floor((-t.Z[k]-22)/paso);j<=Math.floor((-t.Z[k]+22)/paso);j++)candidatas.add(i+","+j);
  for(const c of candidatas){
    const [i,j]=c.split(",").map(Number);
    for(let u=0;u<=por&&!celdas.has(c);u++)for(let v=0;v<=por;v++)if(Math.abs(exacta(i*por+u,j*por+v))>.2&&junto.has((i*por+u)+","+(j*por+v))){celdas.add(c);break}
  }
  const peraltada=(i:number,j:number)=>celdas.has(i+","+j);
  // En el borde con una celda grande la corrección es cero, para no abrir una grieta.
  const nodo=(i:number,j:number)=>{
    const a=i/por,b=j/por;
    for(const u of a%1?[Math.floor(a)]:[a-1,a])for(const v of b%1?[Math.floor(b)]:[b-1,b])if(!peraltada(u,v))return 0;
    return exacta(i,j);
  };
  function sobrecota(x:number,y:number){
    const i=Math.floor(x/FINO_ESCALON),j=Math.floor(y/FINO_ESCALON),u=x/FINO_ESCALON-i,v=y/FINO_ESCALON-j,h=nodo(i,j);
    return h+(nodo(i+1,j+1)-h)*Math.min(u,v)+(u>v?nodo(i+1,j)-h:nodo(i,j+1)-h)*Math.abs(u-v);
  }
  return {sobrecota,peraltada};
}
