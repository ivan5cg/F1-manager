// Puerto de Mónaco: escribe «puerto» en public/assets/env-tracks/monaco.json, en metros del trazado. La rejilla de alturas
// (33 m) no da para un puerto: el agua empezaba lejos y el muelle se llenaba de casas. Solo es dibujo.
//   npx tsx scripts/puerto.ts [osm.json]     sin fichero, lo baja de Overpass
// - agua y pantalanes: OpenStreetMap (ODbL), relación 2221179 (Port Hercule) y man_made=pier.
// - piscina: la de los juegos náuticos, OpenStreetMap.
// - hotel: la planta del de la horquilla, OpenStreetMap.
// - barcos: filas de amarre leídas sobre la foto de un fin de semana de gran premio (fuentes.json, «foto»).
// - sinCasas: la explanada entre la recta de meta y el puerto, donde solo hay tribunas, la piscina y carpas.
import {creaPuerto} from "../src/ui/map3d/puerto";
import {readFileSync,writeFileSync} from "node:fs";
import {buildTrack} from "../src/sim/track";
import {buildTrackData,sampleTrack} from "../src/ui/map3d/trazado";
import {proyeccion,type Punto} from "../src/ui/map3d/proyeccion";
const RUTA="public/assets/env-tracks/monaco.json",CAJA="43.7300,7.4185,43.7410,7.4335";
// nombre, de, a, lado del agua yendo de «de» a «a» (1 derecha, -1 izquierda), eslora en cada extremo y metros entre barcos
const FILAS:[string,Punto,Punto,number,number,number,number][]=[
  ["Tabac", [7.422338, 43.736703], [7.421924, 43.735588], -1, 30, 30, 7.6],
  ["Kennedy", [7.422692, 43.736752], [7.425041, 43.736893], 1, 46, 46, 8.6],
  ["Central, este", [7.423084, 43.736056], [7.423596, 43.733912], -1, 30, 44, 8.6],
  ["Central, oeste", [7.422933, 43.736066], [7.423144, 43.734837], 1, 18, 16, 5.2],
  ["Central sur, oeste", [7.423264, 43.734565], [7.42355, 43.733695], 1, 15, 15, 5],
  ["Interior norte", [7.422436, 43.736023], [7.422647, 43.734804], -1, 13, 13, 4.6],
  ["Interior norte, oeste", [7.422572, 43.735299], [7.422617, 43.734804], 1, 9, 9, 4.2],
  ["Interior sur", [7.422737, 43.734543], [7.422993, 43.733575], -1, 13, 13, 4.6],
  ["Interior sur, oeste", [7.422662, 43.734543], [7.422918, 43.733575], 1, 11, 11, 4.4],
  ["Chicane, este", [7.425749, 43.737078], [7.425915, 43.736371], -1, 30, 26, 6],
  ["Chicane, oeste", [7.425659, 43.737078], [7.425794, 43.736371], 1, 27, 27, 6],
  ["Yacht Club, oeste", [7.426758, 43.737133], [7.426969, 43.735871], 1, 26, 42, 7.2],
  ["Yacht Club, este", [7.427134, 43.737111], [7.42742, 43.735816], -1, 34, 46, 9.5],
  ["Solarium", [7.429167, 43.737492], [7.429724, 43.736491], 1, 32, 38, 9],
  ["Sur 1, este", [7.423596, 43.73345], [7.423776, 43.732846], -1, 12, 12, 4.4],
  ["Sur 1, oeste", [7.423505, 43.73345], [7.423686, 43.732846], 1, 12, 12, 4.4],
  ["Sur 2, este", [7.423927, 43.733553], [7.424123, 43.732922], -1, 13, 13, 4.4],
  ["Sur 2, oeste", [7.423852, 43.733553], [7.424047, 43.732922], 1, 13, 13, 4.4],
  ["Sur 3", [7.424288, 43.733586], [7.424499, 43.732998], 1, 16, 14, 5],
  ["Sur 4, este", [7.424936, 43.73432], [7.425312, 43.733172], -1, 24, 18, 6],
  ["Sur 4, oeste", [7.424845, 43.73432], [7.425222, 43.733172], 1, 27, 20, 6],
  ["Sur 5, este", [7.425628, 43.734119], [7.425915, 43.733303], -1, 24, 16, 5.6],
  ["Sur 5, oeste", [7.425553, 43.734119], [7.425839, 43.733303], 1, 22, 16, 5.6],
  ["Sur 6, este", [7.426351, 43.733901], [7.426502, 43.733423], -1, 18, 14, 5.2],
  ["Sur 6, oeste", [7.426276, 43.733901], [7.426427, 43.733423], 1, 18, 14, 5.2],
  ["Rainiero I", [7.427307, 43.734717], [7.427676, 43.733673], 1, 40, 18, 6.4],
];
// fondeados en medio: centro, rumbo (grados desde el este, antihorario) y eslora
const SUELTOS:[Punto,number,number][]=[
  [[7.424221, 43.735805], 12, 40], [[7.424424, 43.735588], 12, 34], [[7.424409, 43.735425], 10, 36], [[7.424597, 43.735316], 5, 54],
  [[7.42471, 43.735142], 8, 42], [[7.42477, 43.735027], 12, 54], [[7.428211, 43.734728], 62, 62], [[7.428399, 43.734538], 55, 60], [[7.428587, 43.734456], 50, 58],
];
async function osm(){
  if(process.argv[2])return JSON.parse(readFileSync(process.argv[2],"utf8"));
  const q=`[out:json][timeout:40];(relation(2221179);way["man_made"="pier"](${CAJA});way(167625723);relation(2093796););out geom;`;
  const r=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:new URLSearchParams({data:q}),headers:{"User-Agent":"muro-de-boxes/1.0"}});
  if(!r.ok)throw Error("Overpass "+r.status);return r.json();
}
async function principal(){
  const def=JSON.parse(readFileSync("data/circuitos/monaco.json","utf8").replace(/^\uFEFF/,"")),t:any=buildTrackData(buildTrack(def),"monaco",null),n=256*2**19,g=proyeccion({id:"monaco",desde:0,hasta:0,teselas:[0,0,1,1,19]});
  const m=([lon,lat]:Punto):Punto=>{const p=g.metros([(lon+180)/360*n,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n]);return [p[0]+t.cx,p[1]+t.cy]};
  const r1=(x:number)=>+x.toFixed(1),plano=(p:Punto[])=>p.flatMap(q=>q.map(r1)),de=(q:{lon:number;lat:number}[])=>q.map(p=>m([p.lon,p.lat]));
  const {elements}=await osm(),rel=elements.find((e:any)=>e.id===2221179);
  // anillo exterior: une los trozos por sus extremos
  const trozos:Punto[][]=rel.members.filter((x:any)=>x.role!=="inner"&&x.geometry).map((x:any)=>de(x.geometry)),igual=(a:Punto,b:Punto)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.5,agua=trozos.shift()!;
  while(trozos.length){const f=agua.at(-1)!,k=trozos.findIndex(q=>igual(q[0],f)||igual(q.at(-1)!,f));if(k<0)break;const q=trozos.splice(k,1)[0];agua.push(...(igual(q[0],f)?q:q.reverse()).slice(1))}
  if(igual(agua[0],agua.at(-1)!))agua.pop();
  const pantalanes=elements.filter((e:any)=>e.tags?.man_made==="pier"&&e.geometry?.length>3).map((e:any)=>de(e.geometry).slice(0,-1));
  const piscina=de(elements.find((e:any)=>e.id===167625723).geometry).slice(0,-1); // la olímpica del Stade Nautique
  const hotel=de(elements.find((e:any)=>e.id===2093796).members.find((x:any)=>x.role==="outer").geometry).slice(0,-1); // el de la horquilla, encima del túnel
  const orilla=creaPuerto({agua:plano(agua),pantalanes:[],barcos:[],sinCasas:[]},0,0);
  let semilla=7;const azar=()=>(semilla=(semilla*1664525+1013904223)>>>0)/4294967296,barcos:number[][]=[];
  for(const [,p,q,lado,e0,e1,paso] of FILAS){
    const a=m(p),b=m(q),l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],v=[u[1]*lado,-u[0]*lado];
    for(let d=paso/2;d<l;d+=paso){const x=d+(azar()-.5)*.8,L=(e0+(e1-e0)*d/l)*(.86+.24*azar()),c=1.5+L/2,bx=a[0]+u[0]*x+v[0]*c,by=a[1]+u[1]*x+v[1]*c;
      if([[0,0],[2.5,0],[-2.5,0],[0,2.5],[0,-2.5]].every(([i,j])=>orilla.hayAgua(bx+i,j-by)))barcos.push([r1(bx),r1(by),r1(L),+(Math.atan2(v[1],v[0])+(azar()-.5)*.05).toFixed(2)])}
  }
  const giro=Math.atan2(m([7.43,43.735])[1]-m([7.42,43.735])[1],m([7.43,43.735])[0]-m([7.42,43.735])[0]);
  for(const [p,r,L] of SUELTOS){const c=m(p);barcos.push([r1(c[0]),r1(c[1]),L,+(r*Math.PI/180+giro).toFixed(2)])}
  const sinCasas:Punto[]=[];for(let s=2385;s<t.L+215;s+=12){const q:any=sampleTrack(t,s,{});sinCasas.push([q.x+t.cx,-q.z+t.cy])}
  const env=JSON.parse(readFileSync(RUTA,"utf8"));
  env.puerto={fuente:"OpenStreetMap (ODbL) y amarres leídos sobre foto aérea",agua:plano(agua),pantalanes:pantalanes.map(plano),piscina:plano(piscina),hotel:plano(hotel),barcos,sinCasas:plano(sinCasas)};
  writeFileSync(RUTA,JSON.stringify(env));
  console.log(`agua ${agua.length} puntos, ${pantalanes.length} pantalanes, ${barcos.length} barcos`,agua.slice(0,2),t.cx,t.cy);
}
principal();
