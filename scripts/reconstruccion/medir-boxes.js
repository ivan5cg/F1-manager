// Mide el paso por boxes dibujado: compara cada posición con la anterior, con los demás coches y con los muros.
// Trabaja con lo que se dibuja (posición y rumbo), así que sirve igual para cualquier forma de calcular el recorrido.
const LARGO=5.4,ANCHO=1.9;            // huella del coche (m)
const FRENA=52,ACELERA=24;            // aceleraciones que ya no son creíbles (m/s²), en ventanas de 0,2 s
const RADIO=4.2;                      // giro más cerrado que puede dar un coche (m)
const mod=(a,n)=>((a%n)+n)%n;

/** Coronación de los muros dibujados (barreras y boxes), con la anchura de pista real. */
export function segmentosDeEscena(escena,soloBoxes,W){
 const r=[];
 escena.traverse(o=>{
  const capa=o.userData?.editorLayer;if(!o.isMesh||o.userData.suelo||!(capa==="boxes"||(capa==="barreras"&&!soloBoxes)))return;
  const a=o.geometry?.attributes,ix=o.geometry?.index;if(!a?.aGeo||!a.aSide||!a.aWr||!ix)return;
  const punto=v=>{const l=W*a.aGeo.getX(v)*a.aWr.getX(v)+a.aGeo.getY(v);return [a.position.getX(v)+a.aSide.getX(v)*l,a.position.getY(v),a.position.getZ(v)+a.aSide.getZ(v)*l]};
  const visto=new Set(),cual=capa+"#"+(o.userData.muro??o.id);
  for(let i=0;i<ix.count;i+=3)for(const [p,q] of [[0,1],[1,2],[2,0]]){
   const u=ix.getX(i+p),v=ix.getX(i+q);if(a.aGeo.getZ(u)<.5||a.aGeo.getZ(v)<.5||Math.abs(a.aV.getX(u)-a.aV.getX(v))<.01)continue;
   const k=Math.min(u,v)+","+Math.max(u,v);if(visto.has(k)||a.aU.getX(u)!==a.aU.getX(v))continue;visto.add(k);
   const A=punto(u),B=punto(v);r.push({n:cual,x0:A[0],z0:A[2],x1:B[0],z1:B[2],y:A[1]})}
 });
 return r}

export function crearMedidor({sess,pista,muros,otroNivel,enCalzada,zona}){
 const L=pista.length,lim=pista.pit.limit,celda=12,rejilla=new Map();
 for(const m of muros){const x0=Math.floor(Math.min(m.x0,m.x1)/celda),x1=Math.floor(Math.max(m.x0,m.x1)/celda),z0=Math.floor(Math.min(m.z0,m.z1)/celda),z1=Math.floor(Math.max(m.z0,m.z1)/celda);
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const k=x+","+z;(rejilla.get(k)??rejilla.set(k,[]).get(k)).push(m)}}
 const R={paradas:0,salidas:0,muestras:0,saltos:[],teletransportes:[],frenadas:[],acelerones:[],giros:[],derrapes:[],choques:[],mecanicos:[],muros:[],movido:[],fuera:0,vZona:[],vMax:0,minimo:99};
 const rastro=new Map(),reciente=new Map();
 // Un fallo dura varias muestras: se cuenta una vez por coche cada 2 s y se guarda su peor valor.
 function anota(tipo,quien,m,loc,valor){const k=tipo+quien,a=reciente.get(k);
  if(a&&sess.wall-a.t<2){a.t=sess.wall;if(valor>a.e[3])a.e[3]=+valor.toFixed(1);return}
  const e=[quien,m,loc,+valor.toFixed(1),Math.round(sess.wall)];R[tipo].push(e);reciente.set(k,{t:sess.wall,e})}
 function esquinas(p,l=LARGO,w=ANCHO){const n=Math.hypot(p.hx,p.hz)||1,a=p.hx/n,b=p.hz/n,r=[];for(const [i,j] of [[1,1],[1,-1],[-1,-1],[-1,1]])r.push([p.px+a*i*l/2-b*j*w/2,p.pz+b*i*l/2+a*j*w/2]);return {r,ejes:[[a,b],[-b,a]]}}
 function solapan(A,B){let min=9;for(const e of [...A.ejes,...B.ejes]){let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const q of A.r){const d=q[0]*e[0]+q[1]*e[1];a0=Math.min(a0,d);a1=Math.max(a1,d)}for(const q of B.r){const d=q[0]*e[0]+q[1]*e[1];b0=Math.min(b0,d);b1=Math.max(b1,d)}min=Math.min(min,a1-b0,b1-a0);if(min<=.05)return 0}return min}
 // Las mismas huellas orientadas que en boxes, con el rumbo y la posición finales del mapa, incluso en la meta.
 // Se suman segundos por pareja. Los trompos y salidas se cuentan también, pero se desglosan.
 function muestraPista(coches){
  const r=R.pista??={pasos:0,pares:0,minimo:null,solapes:0,percances:0};
  r.pasos++;
  const enPista=coches.filter(p=>p.c.loc==="track"&&!p.enBoxes);
  for(let i=0;i<enPista.length;i++)for(let j=0;j<i;j++){
   const a=enPista[i],b=enPista[j],dx=a.px-b.px,dz=a.pz-b.pz;
   if(Math.abs(a.py-b.py)>2)continue;
   const d2=dx*dx+dz*dz;
   if(r.minimo===null||d2<r.minimo**2){
    r.minimo=Math.sqrt(d2);r.donde=[a.c.d.abrev,b.c.d.abrev,Math.round(mod(a.s,L)),+sess.wall.toFixed(2)]}
   if(d2>8*8)continue;
   r.pares++;
   const caja=p=>{const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return esquinas({px:p.px,pz:p.pz,hx:p.fx*c+p.sx*s,hz:p.fz*c+p.sz*s})};
   if(solapan(caja(a),caja(b))>0){
    r.solapes+=sess.dt;
    if(a.fxK||b.fxK)r.percances+=sess.dt;
   }
  }
 }
 function distanciaMuro(p,m){let d=99,cual=null;const cx=Math.floor(p.px/celda),cz=Math.floor(p.pz/celda);
  for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++)for(const s of rejilla.get(x+","+z)??[]){
   if(s.y!==undefined&&Math.abs(s.y-p.py)>2.4||s.y===undefined&&otroNivel(s.n,m,p))continue;
   const e=s.x1-s.x0,f=s.z1-s.z0,t=Math.max(0,Math.min(1,((p.px-s.x0)*e+(p.pz-s.z0)*f)/(e*e+f*f||1))),r=Math.hypot(p.px-s.x0-t*e,p.pz-s.z0-t*f);if(r<d){d=r;cual=s.n}}
  return [d,cual]}
 const salio=new Map(),[A,B]=zona;
 const zonaBoxes=q=>["pit","lane_in","lane_out"].includes(q.c.loc)||mod(q.m-pista.pit.entry+100,L)<L-pista.pit.entry+pista.pit.exit+250;
 function muestra(poses){
  const t=sess.wall,cerca=[];
  for(const [k,p] of poses){const c=p.c,m=Math.round(mod(p.s,L));
   // Rumbo con el giro propio del coche.
   const cy=Math.cos(p.yaw||0),sy=Math.sin(p.yaw||0),hx=p.fx*cy+p.sx*sy,hz=p.fz*cy+p.sz*sy;
   if(c.loc==="pit"||c.loc==="lane_out")salio.set(k,t);
   const yendo=c.loc==="track"&&(c.pitRequest&&!c.pitHold||c.run?.phase==="in")&&mod(pista.pit.entry-p.s,L)<350;
   const enBoxes=c.loc!=="out"&&(["pit","lane_in","lane_out","garage"].includes(c.loc)||yendo||(!!c.redQ||c.loc==="fin")&&mod(p.s-pista.pit.entry+60,L)<L-pista.pit.entry+(c.loc==="fin"&&p.s%L<L/2?0:pista.pit.exit)+60||t-(salio.get(k)??-99)<14)&&!(p.fxK);
   const a=rastro.get(k),q={px:p.px,py:p.py,pz:p.pz,hx,hz,t,v:0,vs:[],p,c,m,en:enBoxes};rastro.set(k,q);
   R.muestras++;
   if(!a||t-a.t>.2||t<=a.t){if(a&&t>a.t){}continue}
   const dt=t-a.t,dx=p.px-a.px,dz=p.pz-a.pz,ds=Math.hypot(dx,dz);
   if(ds>15){if(enBoxes||a.en)R.teletransportes.push([c.d.abrev,m,a.c.loc+">"+c.loc,Math.round(ds),Math.round(t)]);continue}
   q.v=ds/dt;q.vs=enBoxes&&!a.en?[q.v]:[...a.vs.slice(-4),q.v];
   if(!enBoxes)continue;
   // Dentro del garaje no se dibuja nada que chocar.
   const dentro=c.loc==="garage"&&(p.gar??0)>=.999;
   if(!dentro){cerca.push(q);
    if(a.vs.length&&a.en&&Math.abs(q.v-a.v)>6)anota("saltos",c.d.abrev,m,c.loc,Math.abs(q.v-a.v));
    if(q.vs.length===5){const ac=(q.v-q.vs[0])/(4*dt);if(ac>ACELERA)anota("acelerones",c.d.abrev,m,c.loc,ac);if(ac<-FRENA)anota("frenadas",c.d.abrev,m,c.loc,-ac)}
    const giro=Math.abs(Math.atan2(a.hx*hz-a.hz*hx,a.hx*hx+a.hz*hz));
    if(giro>.012&&giro/Math.max(ds,.02)>1/RADIO)anota("giros",c.d.abrev,m,c.loc,giro/dt*57.3);
    if(q.v>3){const e=Math.acos(Math.max(-1,Math.min(1,Math.abs(dx*hx+dz*hz)/(ds*(Math.hypot(hx,hz)||1)))))*57.3;if(e>14)anota("derrapes",c.d.abrev,m,c.loc,e)}
    const [d,cual]=distanciaMuro(p,m);if(d<R.minimo){R.minimo=+d.toFixed(2);R.donde=[c.d.abrev,m,c.loc,cual]}
    if(d<ANCHO/2+.05)anota("muros",c.d.abrev,m,c.loc,ANCHO/2+.05-d);
    if(enCalzada&&c.loc==="track"&&!yendo&&!c.redQ&&t-(salio.get(k)??-99)>14&&!enCalzada(p,m))R.fuera++;
    // Velocidad en la zona de garajes, fuera del cajón.
    const x=mod(p.s-pista.pit.entry,L);
    if((c.loc==="pit"||c.loc==="lane_in"||c.loc==="lane_out")&&x>A&&x<B){R.vMax=Math.max(R.vMax,q.v);if(q.v>1)R.vZona.push(Math.round(q.v*36)/10)}
    if(c.pit?.inT!==undefined){const f=c.pit.t-c.pit.inT-(c.pit.wait??0),g=(p.pA??0)*c.pit.total-c.pit.inT-(c.pit.wait??0);if(f>Math.max(.1,g+.1)&&f<c.pit.stationary-.1&&q.v>.25)anota("movido",c.d.abrev,m,c.loc,q.v)}
   }
  }
  // Choques entre coches y con los mecánicos de otro cajón.
  const cajas=cerca.map(q=>esquinas(q));
  for(let i=0;i<cerca.length;i++)for(let j=0;j<cerca.length;j++){if(i===j)continue;const u=cerca[i],v=cerca[j],d=Math.hypot(u.px-v.px,u.pz-v.pz);
   if(d>9||Math.abs(u.py-v.py)>2)continue;
   if(j>i&&d<5.8&&(zonaBoxes(u)||zonaBoxes(v))){const s=solapan(cajas[i],cajas[j]);if(s>0)anota("choques",[u.c.d.abrev,v.c.d.abrev].sort().join("-"),u.m,u.c.loc+"/"+v.c.loc,s)}
   const g=v.c.pit;if(g?.inT!==undefined&&v.v<.3){const f=g.t-g.inT-(g.wait??0);if(f>.2&&f<g.stationary-.1&&u.v>1){const s=solapan(cajas[i],esquinas(v,9.2,4.9));if(s>0)anota("mecanicos",u.c.d.abrev+">"+v.c.d.abrev,u.m,u.c.loc,s)}}}
 }
 function informe(){const v=R.vZona.slice().sort((a,b)=>a-b),pc=f=>v.length?v[Math.min(v.length-1,Math.floor(f*v.length))]:null;
  const r=R.pista;
  return {...R,pista:r&&{...r,minimo:r.minimo===null?null:+r.minimo.toFixed(3),solapes:+r.solapes.toFixed(3),percances:+r.percances.toFixed(3)},
   vZona:{limite:Math.round(lim*36)/10,mediana:pc(.5),p95:pc(.95),max:Math.round(R.vMax*36)/10}}}
 return {R,muestra,muestraPista,informe}}

/** Objetos sueltos del decorado (coche médico, señales, grúas) a menos de `margen` m del eje de la calle. */
export function objetosEnCalle(escena,puntos,margen=2.2){
 const r=[];escena.updateMatrixWorld(true);
 escena.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.visible)return;let raiz=o,nombre="";while(raiz.parent){if(raiz.name)nombre=raiz.name;if(!raiz.visible)return;raiz=raiz.parent}
  if(nombre!=="track_kit")return;o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld),c=b.getCenter(b.min.clone()),t=b.getSize(b.min.clone());if(Math.max(t.x,t.z)>8)return;
  for(const [x,y,z,s] of puntos){const h=Math.hypot(Math.max(0,Math.abs(c.x-x)-t.x/2),Math.max(0,Math.abs(c.z-z)-t.z/2));if(h<margen&&b.min.y<y+1.5&&b.max.y>y+.4){r.push([o.parent.name||o.parent.parent?.name||"objeto",Math.round(s),+h.toFixed(1)]);return}}});
 return r}
