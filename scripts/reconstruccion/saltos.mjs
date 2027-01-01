// Busca tirones de los coches dibujados durante toda una carrera, no solo en boxes (eso lo hace carrera-boxes.mjs).
// Un tirón es un cambio de aceleración de más de 5 m/s en un paso de 0,05 s. Unos 15 s por circuito, cinco a la vez.
// Uso: [PUERTO=5320] node --import tsx scripts/reconstruccion/saltos.mjs ID[,ID…] [semilla[,semilla…]]
// El detalle queda en comparativas-locales/saltos.json; H son los últimos pasos: [t, s dibujada, s con alfa, s de la
// simulación, x, z, lateral, lat, lat de la simulación, v, cosido, peso de la trazada, rumbo x, rumbo z].
import {createServer} from "vite";import {abrir} from "./navegador.mjs";import {mkdirSync,writeFileSync} from "node:fs";
const [ids,semillas="42"]=process.argv.slice(2);
const s=await createServer({server:{host:"127.0.0.1",port:Number(process.env.PUERTO??5320),open:false,hmr:false,watch:null},logLevel:"error"});await s.listen();const b=await abrir();
const trabajos=ids.split(",").flatMap(id=>semillas.split(",").map(k=>[id,k])),todo=[];
async function uno([id,k]){const p=await b.newPage({viewport:{width:600,height:400}});p.on("pageerror",e=>console.log("ERROR",id,e.message));
 await p.goto(s.resolvedUrls.local[0]+`scripts/reconstruccion/carrera-boxes.html?circuito=${id}&tramos=${id}&semilla=${k}&pista=1`);await p.waitForFunction(()=>window.lista,null,{timeout:180000});
 await p.evaluate(()=>{const R=window.R=[],ant=new Map(),o=debug.colocar,ult=new Map();window.N=window.lejos=0;
  debug.colocar=dt=>{const r=o(dt),t=sess.wall;for(const p of debug.pose.values()){const c=p.c;if(c.loc==="out"||c.loc==="garage"){ant.delete(c.id);continue}
    const a=ant.get(c.id),d=a?t-a.t:0,q={t,x:p.px,z:p.pz,s:p.s,sSim:p.sSim,lat:p.lat,l0:p.l0,jL:p.jL||0,jS:p.jS||0,esq:p.esq||0,par:p.parL??p.sep??0,fx:p.fxK,bx:!!p.enBoxes,loc:c.loc,v:c.v,man:c.maneuver?(c.maneuver.touch?"toque":"man"):"",fr:p.fxResto||0,vx:0,vz:0,ax:0,az:0,n:0,H:a?.H??[]};
    if(a&&d>0&&d<.3){q.vx=(q.x-a.x)/d;q.vz=(q.z-a.z)/d;q.n=a.n+1;N++;if(c.loc==="track"&&Math.abs(p.s-p.sSim)>15)lejos++;
     q.ax=q.vx-a.vx;q.az=q.vz-a.vz;q.H=[...a.H.slice(-5),[+t.toFixed(2),+p.s.toFixed(2),+p.sSim.toFixed(2),+c.s.toFixed(2),+p.px.toFixed(2),+p.pz.toFixed(2),+(p.l0).toFixed(2),+p.lat.toFixed(3),+(c.latOff??0).toFixed(3),+c.v.toFixed(1),p.cos?1:0,+(p.pesoLinea??0).toFixed(2),+(p.fx).toFixed(2),+(p.fz).toFixed(2)]];if(a.n>=2){const f=Math.hypot(p.fx,p.fz)||1,fx=p.fx/f,fz=p.fz/f,ax=q.ax-a.ax,az=q.az-a.az,lon=ax*fx+az*fz,lat=-ax*fz+az*fx;
      if(Math.abs(lon)>5||Math.abs(lat)>5){const u=ult.get(c.id);const e={id:c.d.abrev,t:+t.toFixed(2),s:Math.round(((p.s%sess.track.length)+sess.track.length)%sess.track.length),lon:+lon.toFixed(1),lat:+lat.toFixed(1),v:+q.v.toFixed(0),dt:+d.toFixed(2),
        dsSim:+((q.sSim-a.sSim)/d-c.v).toFixed(1),ds:+(((q.s-q.sSim)-(a.s-a.sSim))/d).toFixed(1),dl:+((q.l0-a.l0)/d).toFixed(1),dlat:+((q.lat-a.lat)/d).toFixed(2),djL:+((q.jL-a.jL)/d).toFixed(1),djS:+((q.jS-a.jS)/d).toFixed(1),desq:+((q.esq-a.esq)/d).toFixed(1),dfr:+((q.fr-a.fr)/d).toFixed(1),fx:[a.fx,q.fx].join(">"),bx:[a.bx?1:0,q.bx?1:0].join(">"),loc:[a.loc,q.loc].join(">"),man:q.man,vuelta:c.lapTimes.length,cos:!!p.cos,H:q.H};
       if(!u||t-u.t>1){R.push(e);ult.set(c.id,{t,e})}else{u.t=t;if(Math.hypot(e.lon,e.lat)>Math.hypot(u.e.lon,u.e.lat))Object.assign(u.e,e)}}}}
    ant.set(c.id,q)}return r}});
 let r=false;while(r!=="fin")r=await p.evaluate(()=>window.avanzar(8000));const [R,N,lejos]=await p.evaluate(()=>[R,N,lejos]);todo.push(...R.map(e=>({id:id,k,...e,coche:e.id,circ:id})));const m=R.map(e=>Math.hypot(e.lon,e.lat));console.log(id.padEnd(12),k,"tirones",R.length,"· fuertes (>12 m/s)",m.filter(x=>x>12).length,"· teletransportes",m.filter(x=>x>400).length,"· a más de 15 m de su sitio",(100*lejos/N).toFixed(1)+" %");await p.close()}
const cola=trabajos.slice();await Promise.all(Array.from({length:Math.min(5,cola.length)},async()=>{while(cola.length)await uno(cola.shift())}));
mkdirSync("comparativas-locales",{recursive:true});writeFileSync("comparativas-locales/saltos.json",JSON.stringify(todo));await b.close();await s.close();
