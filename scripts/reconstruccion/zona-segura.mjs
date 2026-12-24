// Objetos entre la pista y la primera defensa, también sobre césped, donde
// auditar-entorno.mjs no mira. Señales de frenada, pórticos y boxes son normales.
// Uso: node --import tsx scripts/reconstruccion/zona-segura.mjs ID
import {createServer} from "vite";
import {mkdirSync,writeFileSync} from "node:fs";
import {abrir} from "./navegador.mjs";
import reg from "./registro.ts";
import tramo from "../../src/ui/editor/tramoLocal.ts";
const {registro}=reg,{crearTramo}=tramo;
const id=process.argv[2];
const s=await createServer({server:{host:"127.0.0.1",port:5231,open:false,hmr:false,watch:null}});await s.listen();const b=await abrir();
const p=await b.newPage();await p.goto(s.resolvedUrls.local[0]+"vuelta.html?circuito="+id+"&auditar");await p.waitForFunction(()=>window.entorno3d&&window.vistaAuditoria);
const def=Object.values(registro(id)).flatMap(d=>crearTramo(d).vallado.map(l=>l.map(([x,y])=>[x,-y])));
const normales=/^(Frenada|soportes|Señales|Pórtico|Boxes|Médico|LED|null)/;
const r=JSON.parse(await p.evaluate((def)=>{const {T,trees,kit,objetos,all,THREE}=window.entorno3d;
 const lat=(x,z)=>{let m=1e9,i=0;for(let k=0;k<T.n;k++){const d=Math.hypot(T.X[k]-x,T.Z[k]-z);if(d<m){m=d;i=k}}
  const a=(i+1)%T.n,b=(i+T.n-1)%T.n,tx=T.X[a]-T.X[b],tz=T.Z[a]-T.Z[b];return [i,Math.sign(tx*(z-T.Z[i])-tz*(x-T.X[i]))*m]};
 const cruza=(x,z,i)=>{const X=T.X[i],Z=T.Z[i];return def.some(l=>l.some((q,k)=>{if(!k)return false;const [a,b]=l[k-1],[c,d]=q;
  const o=(p,q,r,s,t,u)=>(r-p)*(u-q)-(s-q)*(t-p);return o(X,Z,x,z,a,b)*o(X,Z,x,z,c,d)<0&&o(a,b,c,d,X,Z)*o(a,b,c,d,x,z)<0}))};
 const R={};const pon=(t,x,z,y)=>{const [i,l]=lat(x,z);if(Math.abs(l)>30||cruza(x,z,i))return;const q=R[t]??=[];const s=Math.round(i*T.ds);const e=q.find(h=>Math.abs(h[0]-s)<9&&h[1]*l>0);if(e){if(Math.abs(l)<Math.abs(e[1]))e[1]=+l.toFixed(1)}else q.push([s,+l.toFixed(1)])};
 for(const [x,,z] of trees)pon("arbol",x,z);
 const v=new THREE.Vector3(),m4=new THREE.Matrix4();
 for(const o of [...kit.children,...objetos]){if(o.name==="arboles"||o.name==="Helicóptero")continue;o.updateWorldMatrix(true,true);
  o.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes,P=a.position,an=a.aAnc,lod=m.userData.auditoria;const ix=m.geometry.index;
   for(let q=0;q<(m.isInstancedMesh?m.count:1);q++){if(m.isInstancedMesh){m.getMatrixAt(q,m4);m4.premultiply(m.matrixWorld)}else m4.copy(m.matrixWorld);
    for(let i=0;i<P.count;i+=3){if(an){const w=T.W_REAL*a.aLw.getX(i);v.set(P.getX(i)+an.getX(i)+w*a.aSd.getX(i),P.getY(i)+an.getY(i),P.getZ(i)+an.getZ(i)+w*a.aSd.getZ(i))}else v.fromBufferAttribute(P,i).applyMatrix4(m4);
     const [k]=lat(v.x,v.z);if(v.y-T.H[k]>3)continue;pon(lod?.nombres[lod.tipos[Math.floor(i/3)]]||o.name||o.userData.editorLayer||"?",v.x,v.z)}}})}
 return JSON.stringify(R)},def));
const avisos=Object.fromEntries(Object.entries(r).filter(([t])=>!normales.test(t)));
mkdirSync("comparativas-locales/"+id,{recursive:true});
writeFileSync("comparativas-locales/"+id+"/zona-segura.json",JSON.stringify(r));
console.log(JSON.stringify(avisos));
await b.close();await s.close();
