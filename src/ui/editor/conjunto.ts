import type { crearTramo } from "./tramoLocal";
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

// Medir la primera defensa a lo largo de la normal, incluido el ancho
// del objeto. En un acceso abierto se omite el puesto.
export function sitioProtegido(tramos:{tramo:Tramo}[],q:{x:number;z:number;rx:number;rz:number},lado:number){
  const rx=q.rx*lado,rz=q.rz*lado;
  const cortes=[-2,0,2].map(t=>{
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
  });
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
export function relieveComun(t:{X:ArrayLike<number>; Z:ArrayLike<number>; H:ArrayLike<number>; n:number},suave=false){
  const paso=12;
  const alturas=new Map<string,number>();
  function cota(i:number,j:number){
    const clave=i+","+j;
    if(!alturas.has(clave)){
      let mejor=Infinity,h=0,suma=0,pesos=0;
      for(let k=0;k<t.n;k++){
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
        const u=Math.max(0,Math.min(1,(Math.sqrt(mejor)-12)/12));
        h+=(suma/pesos-h)*u*u*(3-2*u);
      }
      alturas.set(clave,h);
    }
    return alturas.get(clave)!;
  }
  function altura(x:number,y:number){
    const i=Math.floor(x/paso),j=Math.floor(y/paso),u=x/paso-i,v=y/paso-j;
    const h=cota(i,j);
    return h+(cota(i+1,j+1)-h)*Math.min(u,v)+(u>v?cota(i+1,j)-h:cota(i,j+1)-h)*Math.abs(u-v);
  }
  function dividir(p:V[],eje:number,emitir:(p:V[])=>void){
    if(eje===3){ emitir(p); return }
    const valor=(v:V)=>eje===2?v[0]-v[1]:v[eje];
    const coords=p.map(valor),min=Math.min(...coords),max=Math.max(...coords);
    const corte=Math.max(Math.floor((min+1e-7)/paso)+1,Math.round((min+max)/(2*paso)))*paso;
    if(corte>=max-1e-7){ dividir(p,eje+1,emitir);return }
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
    dividir(iz,eje,emitir);dividir(de,eje,emitir);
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
        const x=i*paso,y=j*paso;
        celdas.push([[x,y],[x+paso,y],[x+paso,y+paso],[x,y+paso]]);
      }
    }
    return celdas;
  }
  return {altura,dividir,paso,suelo};
}
