import {readFileSync,writeFileSync,existsSync} from "node:fs";
export function panelBarreras(ids){
 const raiz="comparativas-locales/barreras/";
 const leer=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
 const todo=ids.map(id=>{
  const dir=raiz+id+"/",marco=leer(dir+"marco.json");
  const casos=leer(dir+"casos.json");
  const conteo=f=>leer(dir+f+".json").hallazgos.filter(h=>h.tipo==="Defensas").length;
  const filas=leer(dir+"aplicado.json");
  const cambios=filas.filter(f=>f.estado==="propuesta").map(f=>{
   const perfil=p=>leer(p+f.nombre+".json");
   const base=perfil(dir+"base/"),fin=perfil("data/tramos/");
   const antes=base.defensas[f.indice].p,despues=fin.defensas[f.indice].p;
   const [a,b,c]=marco[f.nombre],u=b[0]-a[0],v=b[1]-a[1],w=c[0]-a[0],t=c[1]-a[1];
   const imagen=({x,z})=>[((x-a[0])*t+(z+a[1])*w)/(u*t-w*v),(-(z+a[1])*u-(x-a[0])*v)/(u*t-w*v)];
   const dist=(x,y,p)=>Math.min(...p.slice(1).map(([m,n],k)=>{
    const [a,b]=p[k],dx=m-a,dy=n-b;
    const r=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(x-a-dx*r,y-b-dy*r)*Math.hypot(u,v);
   }));
   const fotos=casos.flatMap((h,i)=>{
    const [x,y]=imagen(h);
    if(dist(x,y,antes)>5||dist(x,y,despues)<.6)return [];
    return [{i,s:h.s,x,y}];
   });
   return {...f,antes,despues,fotos};
  });
  for(const [i] of casos.entries())for(const fase of ["antes","despues"])
    if(!existsSync(dir+i+"-"+fase+".jpg"))throw Error("Falta la captura "+id+" "+i);
  return {id,casos,cambios,antes:conteo("antes"),despues:conteo("despues")};
 });
 writeFileSync(raiz+"index.html",readFileSync("scripts/reconstruccion/barreras.html","utf8")
   .replace("DATOS_JSON",()=>JSON.stringify(todo).replaceAll("<","\\u003c")));
}
