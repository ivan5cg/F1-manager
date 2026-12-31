import { ejeInterior, calleSintetica, crearRecorrido, puntoDe } from "../src/ui/map3d/boxes";
import { test } from "node:test";
import { cotaPeralte } from "../src/ui/geometriaVisual";
import assert from "node:assert/strict";
import { proyeccion } from "../src/ui/map3d/proyeccion";
import { crearTramo, validarPerfil } from "../src/ui/map3d/tramoLocal";
import { evaluar } from "../scripts/reconstruccion/evaluar";
import rettifilo from "../data/tramos/rettifilo.json";
import roggia from "../data/tramos/roggia.json";
import controles from "../scripts/reconstruccion/controles/roggia.json";
import base from "../scripts/reconstruccion/ascari-base.json";
import reserva from "../scripts/reconstruccion/ascari-reserva.json";
import { abrirHuecos, intervalos, medirCalzada, relieveComun, apoyosSalida, repartirPuente, reajustesPuente, sitioProtegido } from "../src/ui/map3d/conjunto";
import { readdirSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { arrAt, buildTrackData, lateralDe, sampleTrack, sitioCoche } from "../src/ui/map3d/trazado";
import barcelona from "../data/circuitos/barcelona.json";
import { monza, tramosMonza } from "../src/ui/map3d/monza";
import { medirAnchuras, revisarAnchuras } from "../scripts/reconstruccion/anchura";
import { getTrackVisual } from "../src/ui/trackVisuals";
import { leer, registro } from "../scripts/reconstruccion/registro";
import { ACTIVADOS, pideTramos, usaReconstruidos } from "../src/ui/map3d/reconstruidos";

test("Barcelona cubre la vuelta sin saltos de anchura ni huecos",()=>{
  const perfiles=registro("barcelona");
  assert.equal(Object.keys(perfiles).length,12);
  const secciones=medirAnchuras(perfiles);
  assert.equal(secciones.length,4659);
  assert.deepEqual(revisarAnchuras(secciones),[]);
});

test("un puente apoya junto a la defensa y no cruza la escapatoria",()=>{
  assert.deepEqual(repartirPuente(12,15,8),[12,15,true,true]);
  // La grava ancha a un lado: vuela desde el otro. Con las dos anchas, desde la más próxima.
  assert.deepEqual(repartirPuente(70,14,8),[8,14,false,true]);
  assert.deepEqual(repartirPuente(40,60,8),[40,8,true,false]);
  assert.deepEqual(repartirPuente(40,40,8),[40,8,true,false]);
  // Sin sitio a un lado, apoya en el otro. Sin sitio en ninguno, no hay puente.
  assert.deepEqual(repartirPuente(Infinity,30,8),[8,30,false,true]);
  assert.deepEqual(repartirPuente(Infinity,Infinity,8),[0,0,false,false]);
});

test("al buscar sitio a un puente, el voladizo declarado no se alarga",()=>{
  // Shanghái, 2903 m: el extremo derecho, sin pilar, queda 8 m por dentro del sitio de partida.
  for(const lado of [1,-1]){
    const [der,izq]=lado===1?[-8.1,13.5]:[13.5,-8.1];
    const casos=reajustesPuente(der,izq,0.6,[-lado],lado);
    for(const c of casos)assert.equal(lado===1?c.der:c.izq,-8.1);
    // primero se prueba con los pilares donde dice la foto
    assert.deepEqual(casos[0],{der,izq,lados:[-lado]});
  }
  // Sin voladizo declarado se siguen apartando los dos y soltando un apoyo, como antes.
  assert.deepEqual(reajustesPuente(0.2,5,0.6,[1,-1]).slice(0,3),
    [{der:0.6,izq:5,lados:[1,-1]},{der:0.6,izq:5,lados:[1]},{der:0.6,izq:5,lados:[-1]}]);
});

test("los pórticos de Shanghái miden lo que en la foto",()=>{
  // De torre a extremo, a lo largo del tablero (docs/RECONSTRUCCION-shanghai.md).
  const largos=getTrackVisual("shanghai").bridges!.map(b=>+(b.right!+b.left!).toFixed(1));
  assert.deepEqual(largos,[27,31,31.5,35.5,35.6,27.5,31,26.2]);
});

test("la defensa de Repsol continúa en Seat y el puesto de Würth queda protegido",()=>{
  const perfiles=registro("barcelona");
  const tramos=Object.values(perfiles).map(d=>({tramo:crearTramo(d)}));
  const fin=crearTramo(perfiles["bcn-repsol"]).vallado[0].at(-1)!;
  const inicio=crearTramo(perfiles["bcn-seat"]).vallado[0][0];
  assert.ok(Math.hypot(fin[0]-inicio[0],fin[1]-inicio[1])<.01);
  const t=buildTrackData(buildTrack(barcelona),"barcelona",null);
  const q=sampleTrack(t,2350,{});
  const d=sitioProtegido(tramos,q,-t.PS);
  assert.ok(d!==null && d>27 && d<30);
  assert.equal(sitioProtegido([],q,-t.PS),null);
});

test("los materiales semánticos dejan intactos el trazado y los obstáculos",()=>{
  const d=monza.lesmo1;
  assert.ok(d.materiales?.tierra?.length);
  const con=evaluar(d,false,true),sin=evaluar({...d,materiales:{}},false,true);
  for(const k of ["pista","pintura","pianos","barreras"]){
    assert.deepEqual(con.capas.get(k).geometry.attributes.position.array,
      sin.capas.get(k).geometry.attributes.position.array);
  }
  assert.ok(con.capas.get("tierra").geometry.attributes.position.count>0);
  assert.throws(()=>validarPerfil({...d,materiales:{tierra:[[[0,0],[1,1]]]}}),/polígono/);
});

test("las mallas de Monza conservan la superficie de los polígonos semánticos",()=>{
  function areaMalla(r:ReturnType<typeof evaluar>){
    let suma=0;
    for(const k of ["grava","escapatorias","tierra"]){
      const p=r.capas.get(k)?.geometry.attributes.position;
      if(!p)continue;
      for(let i=0;i<p.count;i+=3){
        const x=p.getX(i),z=p.getZ(i);
        suma+=Math.abs((p.getX(i+1)-x)*(p.getZ(i+2)-z)-(p.getZ(i+1)-z)*(p.getX(i+2)-x))/2;
      }
    }
    return suma;
  }
  for(const [nombre,d] of Object.entries(monza)){
    const con=evaluar(d,false,true),sin=evaluar({...d,materiales:{}},false,true);
    let prevista=0;
    for(const p of Object.values(d.materiales??{}).flat()){
      const doble=p.reduce((s,[x,y],i)=>{
        const [u,v]=p[(i+1)%p.length];
        return s+x*v-u*y;
      },0);
      prevista+=Math.abs(doble)*con.geo.m**2/2;
    }
    const real=areaMalla(con)-areaMalla(sin);
    assert.ok(Math.abs(real-prevista)<.15,nombre+" · "+real+" frente a "+prevista);
  }
});

test("los viales no alteran las líneas ni la anchura de la pista",()=>{
  const d=monza.ascari;
  assert.ok(d.viales?.length);
  const con=evaluar(d,false,true),sin=evaluar({...d,viales:[]},false,true);
  for(const k of ["pista","pintura","pianos"]){
    assert.deepEqual(con.capas.get(k).geometry.attributes.position.array,
      sin.capas.get(k).geometry.attributes.position.array);
  }
  assert.ok(con.capas.get("escapatorias").geometry.attributes.position.count>
    sin.capas.get("escapatorias").geometry.attributes.position.count);
  assert.throws(()=>validarPerfil({...d,viales:[[[0,0],[1,1]]]}),/polígono/);
});

test("el desplazamiento de boxes se valida y solo se define en meta",()=>{
  assert.deepEqual(Object.keys(monza).filter(n=>monza[n].desplazamientoBoxes!==undefined),["meta"]);
  assert.throws(()=>validarPerfil({...monza.meta,desplazamientoBoxes:NaN}),/boxes/);
  assert.throws(()=>validarPerfil({...monza.meta,desplazamientoBoxes:1}),/boxes/);
});

test("anchura continua en Monza, especialmente al salir de Ascari",()=>{
  const cortes=medirAnchuras(monza);
  assert.equal(cortes.length,5790);
  assert.deepEqual(revisarAnchuras(cortes),[]);
  const recta=cortes.filter(c=>c.nombre==="opposta");
  assert.ok(recta.length>750 && recta.every(c=>c.ancho>9 && c.ancho<11.5));
  // Una vía auxiliar confundida con la pista y un zigzag de ancho constante.
  for(const ambos of [false,true]){
    const copia=cortes.map(c=>({...c}));
    for(const c of copia.slice(4218,4226)){
      c.izq-=3;
      if(ambos)c.der-=3;
      c.ancho=c.der-c.izq;
    }
    assert.ok(revisarAnchuras(copia).some(f=>Math.abs(f.s-4221)<6));
  }
});

test("Ascari reduce el error en los cortes reservados conservando los controles históricos",()=>{
  assert.deepEqual(monza.ascari.controles,base.controles);
  const inicial=evaluar({...base,controles:reserva},true);
  const final=evaluar({...monza.ascari,controles:reserva},true);
  assert.equal(final.muestras,1170);
  assert.equal(final.errores.length,25);
  assert.ok(final.media!<inicial.media!*.6);
  assert.ok(final.maxima!<inicial.maxima!);
  assert.deepEqual(final.fallos,[]);
});

test("Monza cubre toda la vuelta una vez, incluido el cierre de meta",()=>{
  const tramos=tramosMonza();
  const {ocupados}=intervalos(tramos,"monza",1930,3);
  assert.ok(ocupados.every(v=>v===1));
  assert.throws(()=>intervalos([...tramos,tramos[0]],"monza",1930,3),/Solapamiento/);
  for(const d of Object.values(monza)){
    const r=evaluar(d,true);
    assert.deepEqual(r.fallos,[],String(d.desde));
  }
});

test("los tramos vecinos comparten suelo y la subdivisión conserva el área",()=>{
  const r=relieveComun({X:[0,24],Z:[0,0],H:[0,6],n:2});
  assert.equal(r.altura(12,0),3);
  assert.ok(r.suelo(0,1).length>0);
  assert.equal(r.suelo(0,1).length,0);
  let area=0;
  r.dividir([[-1,-1,0],[25,-1,0],[-1,25,0]],0,p=>{
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length];
      area+=(a[0]*b[1]-b[0]*a[1])/2;
    }
  });
  assert.ok(Math.abs(area-338)<1e-6);
});

test("proyección reversible con el mismo origen y escala del editor",()=>{
  const geo=proyeccion(rettifilo);
  const [x,y]=geo.metros([443.067,797.803]);
  assert.ok(Math.abs(x+621.097846-84)<.01 && Math.abs(y+604.352597-931)<.01);
  const [u,v]=geo.pixel(geo.metros([600,703]));
  assert.ok(Math.hypot(u-600,v-703)<1e-8);
});

test("rechaza retrocesos y pianos degenerados antes de crear las mallas",()=>{
  assert.throws(()=>validarPerfil({...roggia,der:[[0,0],[1,1],[0,0]]}),/Retroceso/);
  assert.throws(()=>validarPerfil({...roggia,pianos:[{ancho:1,paso:0}]}),/Dimensiones/);
});

test("la escapatoria de Roggia excluye vegetación sin borrar el bosque exterior",()=>{
  const tramo=crearTramo(roggia),geo=proyeccion(roggia);
  const [x,y]=geo.metros([850,580]), [u,v]=geo.metros([600,305]);
  assert.ok(tramo.sinArboles(x,-y));
  assert.ok(!tramo.sinArboles(u,-v));
});

test("Roggia mantiene el paso y el ajuste de los dos bordes a las referencias reservadas",()=>{
  const r=evaluar({...roggia,controles});
  assert.equal(r.errores.length,33);
  assert.equal(r.muestras,756);
  assert.deepEqual(r.fallos,[]);
  assert.ok(r.media!==null && r.media<.5);
  assert.ok(r.maxima!==null && r.maxima<1.3);
  for (const capa of ["grava","pianos","barreras","escapatorias","vallas"])
    assert.ok(r.capas.has(capa),capa);
});

test("Hungaroring cubre la vuelta con las costuras medidas y sin saltos",()=>{
  const perfiles=registro("hungaroring"),plan=leer("data/tramos/vueltas/hungaroring.json");
  const lista=Object.values(perfiles);
  assert.equal(lista.length,11);
  // Los dos lados de cada costura comparten la misma sección, incluida meta.
  lista.forEach((d,i)=>assert.deepEqual(d.uniones![1],lista[(i+1)%lista.length].uniones![0]));
  const cortes=medirAnchuras(perfiles);
  assert.equal(cortes.length,4377);
  assert.deepEqual(revisarAnchuras(cortes,plan),[]);
  // La excepción de anchura se limita a la curva 1.
  assert.ok(revisarAnchuras(cortes).every(f=>f.nombre==="hungaroring-02"));
});

test("las costuras de un perfil se validan y sustituyen a los extremos centrados",()=>{
  const d=registro("hungaroring")["hungaroring-05"];
  assert.throws(()=>validarPerfil({...d,uniones:[[1,5],[-5,5]]}),/Uniones/);
  assert.throws(()=>validarPerfil({...d,uniones:[[-12,12],[-5,5]]}),/Uniones/);
  const con=medirAnchuras({a:d})[0],sin=medirAnchuras({a:{...d,uniones:undefined}})[0];
  assert.ok(Math.abs(con.izq-d.uniones![0][0])<.2 && Math.abs(con.der-d.uniones![0][1])<.2);
  assert.ok(Math.abs(sin.izq+sin.der)<.2);
});

test("el relieve suave conserva la cota junto a la pista y no salta entre tramos",()=>{
  // Dos rectas paralelas a 72 m con 9 m de desnivel.
  const X:number[]=[],Z:number[]=[],H:number[]=[];
  for(let i=0;i<=40;i++){X.push(i*12);Z.push(0);H.push(0)}
  for(let i=40;i>=0;i--){X.push(i*12);Z.push(-72);H.push(9)}
  const t={X,Z,H,n:X.length},a=relieveComun(t),b=relieveComun(t,true);
  const salto=(r:typeof a)=>Math.max(...Array.from({length:6},(_,j)=>Math.abs(r.altura(240,12*j+12)-r.altura(240,12*j))));
  assert.ok(salto(a)>8);
  assert.ok(salto(b)<5);
  for(const y of [0,8,64,72])assert.ok(Math.abs(b.altura(240,y)-a.altura(240,y))<.05);
});

test("en la horquilla de Mónaco cada brazo conserva su altura y el terreno no invade el otro",()=>{
  // Los dos brazos pasan a 14 m con varios metros de desnivel: la malla de 12 m desviaba la calzada hasta 4 m.
  const t=buildTrackData(buildTrack(leer("data/circuitos/monaco.json")),"monaco",null);
  const peor=(r:ReturnType<typeof relieveComun>)=>{
    let m=0;
    for(let i=0;i<t.n;i++)for(const lat of [-4,0,4]){const q=sampleTrack(t,i*t.ds,{});m=Math.max(m,Math.abs(r.altura(q.x+lat*q.rx,-q.z-lat*q.rz)-q.y))}
    return m;
  };
  assert.ok(peor(relieveComun(t,true))>3);
  assert.ok(peor(relieveComun(t,true,undefined,undefined,undefined,true))<.5);
});

test("en el cruce de Suzuka cada pista conserva su altura y el terreno queda por debajo del tablero",()=>{
  const t=buildTrackData(buildTrack(leer("data/circuitos/suzuka.json")),"suzuka",null);
  const {sOver,sUnder}=getTrackVisual("suzuka").overpass!;
  const r=relieveComun(t,true,undefined,{sobre:sOver,bajo:sUnder,ds:t.ds});
  const comparar=(centro:number,cota:typeof r.altura,margen:number)=>{
    for(let s=centro-60;s<=centro+60;s+=3)for(const lat of [-5,0,5]){
      const q=sampleTrack(t,s,{});
      assert.ok(Math.abs(cota(q.x+lat*q.rx,-q.z-lat*q.rz)-q.y)<margen,"cota en "+s+" a "+lat);
    }
  };
  comparar(sUnder,r.altura,.35);
  comparar(sOver,r.tablero,.35);
  const q=sampleTrack(t,sOver,{});
  assert.ok(r.tablero(q.x,-q.z)-r.altura(q.x,-q.z)>7);
});

test("la malla de los tramos sigue el peralte de los coches y vuelve al terreno",()=>{
  // Zandvoort tiene casi todas las curvas peraltadas. La rejilla fina no debe separarse de
  // la cota que usan los coches ni abrir escalones al salir de la zona.
  const t=buildTrackData(buildTrack(leer("data/circuitos/zandvoort.json")),"zandvoort",null);
  const llano=relieveComun({...t,bank:undefined},true),r=relieveComun(t,true);
  let maximo=0,error=0;
  for(let i=0;i<t.n;i++){
    const q=sampleTrack(t,i*t.ds,{}),semi=t.W_REAL*t.wr[i];
    for(const lat of [-6,-3,0,3,6]){
      const x=q.x+lat*q.rx,y=-q.z-lat*q.rz;
      const sube=r.altura(x,y)-llano.altura(x,y);
      maximo=Math.max(maximo,Math.abs(sube));
      error=Math.max(error,Math.abs(sube-cotaPeralte(lat,semi,t.bank[i])));
    }
    if(t.bank[i])for(const lado of [-1,1])for(let d=7;d<34;d+=.5){
      const h=(k:number)=>r.altura(q.x+lado*k*q.rx,-q.z-lado*k*q.rz);
      assert.ok(Math.abs(h(d+.5)-h(d))<.6,"escalón en "+Math.round(i*t.ds)+" a "+lado*d);
    }
  }
  assert.ok(maximo>1.8);
  assert.ok(error<.12,"desfase de "+error);
  // Las celdas finas cubren lo mismo que las grandes.
  const area=(c:number[][][])=>c.reduce((s,p)=>s+(p[1][0]-p[0][0])*(p[2][1]-p[1][1]),0);
  assert.equal(area(r.suelo(280,330)),area(llano.suelo(280,330)));
});

test("en los circuitos recentrados el eje va por el centro de la calzada",()=>{
  for(const id of ["estambul","interlagos","bahrein"]){
    const pista=buildTrack(leer(`data/circuitos/${id}.json`)),t:any=buildTrackData(pista,id,null);
    const {bordes:[izq,der]}=medirCalzada(intervalos(Object.values(registro(id)).map(crearTramo),id,t.n,t.ds).lista,t,pista.curv);
    const fuera=Array.from({length:t.n},(_,i)=>Math.abs(izq[i]+der[i])/2).sort((a,b)=>a-b),p95=fuera[Math.floor(.95*t.n)];
    assert.ok(p95<.6,`${id}: eje a ${p95.toFixed(2)} m del centro`);
  }
});

test("los coches siguen la calzada medida de Estambul y no el eje",()=>{
  const pista=buildTrack(leer("data/circuitos/estambul.json")),t:any=buildTrackData(pista,"estambul",null);
  const {lista}=intervalos(Object.values(registro("estambul")).map(crearTramo),"estambul",t.n,t.ds);
  Object.assign(t,medirCalzada(lista,t,pista.curv));
  // parrilla: las dos filas dentro de las líneas
  for(let s=t.L-180;s<t.L;s+=10)for(const u of [-.43,.43]){
    const l=lateralDe(t,s,u,t.W_REAL),i=Math.floor(s/t.ds);
    assert.ok(l-1>t.calzada.izq[i]&&l+1<t.calzada.der[i],`metro ${s}, fila ${u}`);
  }
  // en toda la vuelta, el sitio más ladeado que usa un coche queda en la calzada
  for(let i=0;i<t.n;i++)for(const u of [-.82,.82]){
    const l=lateralDe(t,i*t.ds,u,t.W_REAL);
    assert.ok(l>t.calzada.izq[i]-1&&l<t.calzada.der[i]+1,`metro ${i*t.ds}, ${u}: ${l}`);
  }
  // sin medida, como siempre
  assert.equal(lateralDe({...t,centro:undefined},300,.5,t.W_REAL),.5*t.W_REAL*arrAt(t,t.wr,300));
});

test("un coche por dentro de una horquilla no cambia de rumbo ni de velocidad a tirones",()=>{
  const pista=buildTrack(leer("data/circuitos/bahrein.json")),t:any=buildTrackData(pista,"bahrein",null);
  const p=(s:number)=>{const o={x:0,z:0};sitioCoche(t,s,.5*t.W_REAL*arrAt(t,t.wr,s),o);return o};
  let antes=0;
  for(let s=690;s<790;s+=2){
    const a=p(s),b=p(s+2),d=Math.hypot(b.x-a.x,b.z-a.z);
    if(antes)assert.ok(Math.abs(d-antes)<.5,`metro ${s}: ${antes.toFixed(2)} → ${d.toFixed(2)}`);
    antes=d;
  }
});

test("los circuitos activados se ven sin pedirlos, salvo que se apaguen o la URL diga otra cosa",()=>{
  for(const id of ACTIVADOS)assert.ok(Object.keys(registro(id)).length>5,`${id} no está reconstruido`);
  const g=globalThis as any,antes=g.location;
  try{
    assert.equal(pideTramos("spa"),false,"fuera del juego, apagado");
    usaReconstruidos(true);
    assert.equal(pideTramos("spa"),true);assert.equal(pideTramos("otro"),false);
    g.location={search:"?tramos=otro"};
    assert.equal(pideTramos("otro"),true);assert.equal(pideTramos("spa"),false);
    g.location={search:"?tramos=ninguno"};assert.equal(pideTramos("spa"),false);
    g.location={search:""};usaReconstruidos(false);assert.equal(pideTramos("spa"),false);
  }finally{usaReconstruidos(false);if(antes===undefined)delete g.location;else g.location=antes}
});

test("el césped de los tramos se abre sobre la zanja del túnel de boxes",()=>{
  type P=[number,number];
  const celda=(i:number,j:number):P[]=>[[i,j],[i+12,j],[i+12,j+12],[i,j+12]];
  const area=(p:P[])=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
  const dentro=(p:P[],[x,y]:P)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r};
  const celdas=[celda(0,0),celda(12,0),celda(24,0)];
  // Una zanja oblicua de 4 m de ancho, en dos trozos y con las esquinas en los dos sentidos.
  const zanja:P[][]=[[[2,3],[10,5],[10,9],[2,7]],[[10,9],[20,11],[20,7],[10,5]]];
  const r=abrirHuecos(celdas,zanja);
  assert.deepEqual(r.at(-1),celdas[2],"la celda que no toca la zanja no cambia");
  assert.ok(r.every(p=>p.length===4),"todas las piezas son cuadriláteros");
  assert.ok(Math.abs(r.reduce((s,p)=>s+area(p),0)-(432-32-40))<1e-6,"solo falta el área de la zanja");
  for(const q of [[4,5],[9,7],[11,7],[19,9]] as P[])assert.ok(!r.some(p=>dentro(p,q)),`sigue tapada en ${q}`);
  for(const q of [[1,1],[6,11],[15,3],[23,9]] as P[])assert.equal(r.filter(p=>dentro(p,q)).length,1,`césped en ${q}`);
  assert.deepEqual(abrirHuecos(celdas,[]),celdas);
});

test("el índice por franjas dice lo mismo que recorrer el contorno entero de la calzada",()=>{
  const d=Object.values(registro("barcelona"))[0] as any;
  const tramo=crearTramo(d),geo=proyeccion(d),p=[...d.izq,...d.der.slice().reverse()] as [number,number][];
  const aMano=(u:number,v:number,r:number)=>{
    let dentro=false;
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const [a,b]=p[j],[c,e]=p[i],dx=c-a,dy=e-b,f=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1)));
      if(r>0&&(u-a-f*dx)**2+(v-b-f*dy)**2<r*r)return true;
      if((b>v)!==(e>v)&&u<a+(c-a)*(v-b)/(e-b))dentro=!dentro;
    }
    return dentro;
  };
  let s=7,si=0;const azar=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let k=0;k<4000;k++){
    const [x,y]=p[Math.floor(azar()*p.length)],[mx,my]=geo.metros([x,y]),px=mx+(azar()-.5)*40,py=my+(azar()-.5)*40,r=k%3*1.5;
    const [u,v]=geo.pixel([px,py]),bien=aMano(u,v,r/geo.m);
    assert.equal(tramo.enCalzada(px,-py,r),bien,`punto ${px},${py} margen ${r}`);
    if(bien)si++;
  }
  assert.ok(si>800&&si<3600,"puntos dentro y fuera: "+si);
});

test("Miami y Yeda salen por dentro de T1 sin atravesar las defensas medidas", () => {
  for (const [id, vertice] of [["miami", 416], ["jeddah", 452]] as const) {
    const pista = buildTrack(leer(`data/circuitos/${id}.json`));
    const tramos = Object.values(registro(id)).map(crearTramo);
    const off = tramos.find(t => t.desplazamientoBoxes)?.desplazamientoBoxes;
    const T = buildTrackData(pista, id, leer(`public/assets/env-tracks/${id}.json`), off,
      intervalos(tramos, id, pista.xs.length, pista.ds).lista);
    assert.ok(T.hasRealPit && T.pitInterior);
    const eje = ejeInterior(T, pista);
    const fin = pista.pit.exit + T.pitExitExt;
    assert.ok(fin > vertice + 25);
    const q = sampleTrack(T, fin, {}), [x, z] = eje.at(-1)!;
    assert.ok(Math.hypot(x - q.x, z - q.z) < .01, id);
    const p = sampleTrack(T, vertice, {});
    const dist = eje.map(([x, z]) => Math.hypot(x - p.x, z - p.z));
    const [u, v] = eje[dist.indexOf(Math.min(...dist))];
    assert.ok(((u - p.x) * p.rx + (v - p.z) * p.rz) * T.PS > 12, id);
    const defensas = tramos.flatMap(t => t.vallado);
    for (const [x, z] of eje.slice(-120)) for (const linea of defensas) {
      for (let k = 1; k < linea.length; k++) {
        const [a, b] = linea[k - 1], dx = linea[k][0] - a, dy = linea[k][1] - b;
        const f = Math.max(0, Math.min(1, ((x - a) * dx + (-z - b) * dy) / (dx * dx + dy * dy || 1)));
        assert.ok(Math.hypot(x - a - f * dx, -z - b - f * dy) > 3.5, id);
      }
    }
  }
});

test("Yas Marina pasa por detrás de la defensa tras el túnel hasta la incorporación", () => {
  const id = "yasmarina", pista = buildTrack(leer(`data/circuitos/${id}.json`));
  const tramos = Object.values(registro(id)).map(crearTramo);
  const T = buildTrackData(pista, id, leer(`public/assets/env-tracks/${id}.json`),
    tramos.find(t => t.desplazamientoBoxes)?.desplazamientoBoxes, intervalos(tramos, id, pista.xs.length, pista.ds).lista);
  const defensas = tramos.flatMap(t => t.vallado.flatMap(l => l.slice(1).map(([x, y], i) => [l[i][0], -l[i][1], x, -y])));
  const R = crearRecorrido(T, pista, calleSintetica(T, pista), defensas);
  assert.ok(Math.abs(R.sFin - R.posterior - T.L - 620) < 1);
  for (let d = R.dB; d < R.largo; d++) {
    const q = puntoDe(R, d, R.W, {}), s = q.s - T.L;
    if (s < 400 || s > 620) continue;
    for (const [x, z, u, v] of defensas) {
      const dx = u - x, dz = v - z;
      const f = Math.max(0, Math.min(1, ((q.x - x) * dx + (q.z - z) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(Math.hypot(q.x - x - f * dx, q.z - z - f * dz) > 3.2, `defensa en el metro ${s}`);
    }
  }
});

test("el pórtico de salida no recupera un pilar bloqueado por la calle de boxes", () => {
  assert.deepEqual(apoyosSalida(10, d => d < 0 || d >= 14), [14, -14]);
  assert.deepEqual(apoyosSalida(10, d => d < 0), [-10]);
  assert.deepEqual(apoyosSalida(10, d => d > 0), [10]);
  assert.deepEqual(apoyosSalida(10, () => false), []);
});
test("la pista no se hunde donde cruza por encima de una carretera",()=>{
  // Un modelo del suelo mide lo de debajo del puente: en Nürburgring dejó tres hoyos de 5 a 7 m. En Spa el hoyo es Eau Rouge.
  const tope:Record<string,number>={spa:4.5};
  for(const f of readdirSync("data/circuitos").filter(f=>f.endsWith(".json"))){
    const def=leer("data/circuitos/"+f),m:number[]=def.relieve.m,n=m.length,paso=buildTrack(def).length/n,k=Math.round(45/paso);
    m.forEach((x,i)=>{const hondo=(m[(i+k)%n]+m[(i-k+n)%n])/2-x;assert.ok(hondo<(tope[def.id]??2),`${def.id} se hunde ${hondo.toFixed(1)} m en ${Math.round(i*paso)} m`)});
  }
});
