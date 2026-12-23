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

// Hasta dónde llega un puente a la derecha y a la izquierda, y en qué lados apoya. Con la defensa lejos
// (o sin sitio: Infinity) el puente vuela desde el otro lado y acaba en el borde, sin cruzar la escapatoria.
export function repartirPuente(der:number,izq:number,borde:number,lejos=22):[number,number,boolean,boolean]{
  if(der===Infinity&&izq===Infinity)return [0,0,false,false];
  const d=der<=lejos||der<=izq,i=izq<=lejos||izq<der;
  return [d?der:borde,i?izq:borde,d,i];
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
const suavizar=(a:number,b:number,x:number)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
// corrige suma metros a la cota de un nodo: el perfil propio de la calle de boxes.
export function relieveComun(t:Eje,suave=false,boxes?:(x:number,y:number)=>number,cruce?:Cruce,corrige?:(x:number,y:number)=>number){
  const paso=12,{sobrecota,peraltada}=peraltes(t,paso,boxes);
  const alturas=new Map<string,number>();
  const lejosDe=(k:number,s:number)=>{const L=t.n*cruce!.ds,d=Math.abs(k*cruce!.ds-s)%L;return Math.min(d,L-d)};
  const alCruce=(k:number)=>lejosDe(k,cruce!.sobre);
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
    const clave=i+","+j;
    if(!alturas.has(clave)){
      let mejor=Infinity,h=0,suma=0,pesos=0;
      for(let k=0;k<t.n;k++){
        if(cruce&&alCruce(k)<VUELO)continue;
        const l=(k+1)%t.n, x=i*paso-t.X[k], y=j*paso+t.Z[k];
        const dx=t.X[l]-t.X[k], dy=t.Z[k]-t.Z[l];
        const f=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy || 1)));
        const d=(x-dx*f)**2+(y-dy*f)**2;
        const cotaEje=t.H[k]+f*(t.H[l]-t.H[k]);
        if(d<mejor){mejor=d;h=cotaEje}
        if(suave){const w=1/(d*d+1);suma+=w*cotaEje;pesos+=w}
      }
      // Entre tramos próximos con cotas distintas la más cercana salta a mitad
      // de camino. Junto a la calzada se conserva y después se reparte.
      if(suave){
        let u=Math.max(0,Math.min(1,(Math.sqrt(mejor)-12)/12));
        h+=(suma/pesos-h)*u*u*(3-2*u);
      }
      // Talud: el terreno sube del paso inferior al nivel del tablero.
      const a=arriba(i,j);
      if(a)h+=(a.h-h)*suavizar(...TALUD,a.hueco)*(1-suavizar(...ANCHO_TABLERO,a.lateral));
      if(corrige)h+=corrige(i*paso,j*paso);
      alturas.set(clave,h);
    }
    return alturas.get(clave)!;
  }
  const cotasTablero=new Map<string,number>();
  function cotaTablero(i:number,j:number){
    const clave=i+","+j;
    if(!cotasTablero.has(clave))cotasTablero.set(clave,arriba(i,j)?.h??cota(i,j));
    return cotasTablero.get(clave)!;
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
      const x=q.reduce((s,v)=>s+v[0],0)/q.length,y=q.reduce((s,v)=>s+v[1],0)/q.length;
      if(enPeralte(x,y))cortar(q,0,FINO,emitir);
      else emitir(q);
    });
  }
  function cortar(p:V[],eje:number,paso:number,emitir:(p:V[])=>void){
    if(eje===3){ emitir(p); return }
    const valor=(v:V)=>eje===2?v[0]-v[1]:v[eje];
    const coords=p.map(valor),min=Math.min(...coords),max=Math.max(...coords);
    const corte=Math.max(Math.floor((min+1e-7)/paso)+1,Math.round((min+max)/(2*paso)))*paso;
    if(corte>=max-1e-7){ cortar(p,eje+1,paso,emitir);return }
    const iz:V[]=[],de:V[]=[];
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length],u=valor(a)-corte,v=valor(b)-corte;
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

// Sobrecota de las curvas peraltadas, la misma que siguen los coches. Se
// interpola en una rejilla más fina, solo en las celdas próximas, y acaba en
// cero antes de su borde para no abrir grietas con las celdas grandes.
const FINO=3,ALCANCE=24;
function peraltes(t:Eje,paso:number,boxes?:(x:number,y:number)=>number){
  // La explanada de boxes sigue el plano de la recta: ahí la sobrecota no se
  // desvanece hasta rebasarla.
  const lejos=(k:number)=>boxes&&boxes(t.X[k],-t.Z[k])<40?66:ALCANCE;
  const {bank,wr,W_REAL}=t,celdas=new Set<string>(),cotas=new Map<string,number>();
  if(bank&&wr&&W_REAL)for(let k=0;k<t.n;k++){
    if(Math.abs(bank[k])<1e-4)continue;
    const r=lejos(k)+2*FINO;
    for(let i=Math.floor((t.X[k]-r)/paso);i<=Math.floor((t.X[k]+r)/paso);i++)
      for(let j=Math.floor((-t.Z[k]-r)/paso);j<=Math.floor((-t.Z[k]+r)/paso);j++)celdas.add(i+","+j);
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
    const clave=i+","+j;
    if(!cotas.has(clave))cotas.set(clave,exacta(i*FINO,j*FINO));
    return cotas.get(clave)!;
  }
  function sobrecota(x:number,y:number){
    const i=Math.floor(x/FINO),j=Math.floor(y/FINO),u=x/FINO-i,v=y/FINO-j,h=nodo(i,j);
    return h+(nodo(i+1,j+1)-h)*Math.min(u,v)+(u>v?nodo(i+1,j)-h:nodo(i,j+1)-h)*Math.abs(u-v);
  }
  return {sobrecota,peraltada:(i:number,j:number)=>celdas.has(i+","+j)};
}
