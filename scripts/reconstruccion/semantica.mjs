import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,statSync} from "node:fs";
import {execFileSync} from "node:child_process";
const cargar=createRequire(import.meta.url);
const {monza}=cargar("../../src/ui/editor/monza.ts");
const {medirAnchuras,revisarAnchuras}=cargar("./anchura.ts");
const {evaluar,proyectarCaras}=cargar("./evaluar.ts");
const raiz="comparativas-locales/",destino=raiz+"semantica/",scripts="scripts/reconstruccion/";
const leer=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const nombres=Object.keys(monza);
const ruta=n=>"data/tramos/"+n+".json";
const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const opcion=k=>process.argv.includes("--"+k);
if(opcion("preparar")){
  for(const n of nombres){
    const dir=destino+n+"/";
    mkdirSync(dir,{recursive:true});
    if(!existsSync(dir+"base.json")){
      if(statSync(raiz+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura "+n);
      copyFileSync(ruta(n),dir+"base.json",1);
      copyFileSync(raiz+n+"/mosaico.png",dir+"antes.png",1);
    }
    if(!igual(leer(dir+"base.json"),monza[n]))throw Error("Archiva la pasada anterior de "+n);
  }
  execFileSync("python",["-B",scripts+"semantica.py"],{stdio:"inherit"});
}
const registros=leer(destino+"medidas.json"),perfiles={},bases={},automaticos={};
// Una mancha de tierra en un vial requiere apoyo local. Comprobar también
// los controles de los tramos vecinos que aparecen sobre el mismo acceso.
function contiene(pol,x,y){
  let dentro=false;
  for(let i=0,j=pol.length-1;i<pol.length;j=i++){
    const [a,b]=pol[i],[u,v]=pol[j];
    if((b>y)!==(v>y)&&x<a+(u-a)*(y-b)/(v-b))dentro=!dentro;
  }
  return dentro;
}
const referencias=registros.flatMap(r=>{
  const [x,y]=monza[r.nombre].teselas;
  return r.controles.map(([u,v,k])=>[(256*x+u)/r.z,(256*y+v)/r.z,k]);
});
let muestras=0;
for(const n of nombres){
  const dir=destino+n+"/",a=bases[n]=leer(dir+"base.json");
  const b=perfiles[n]=structuredClone(automaticos[n]=leer(dir+"resultado.json"));
  const {materiales,...resto}=b;
  if(!igual(a,resto))throw Error("Cambio fuera de materiales en "+n);
  if(materiales.tierra){
    const [x,y,,,zoom]=a.teselas,z=2**(zoom-18);
    materiales.tierra=materiales.tierra.filter(pol=>{
      const etiquetas=referencias.filter(([u,v])=>contiene(pol,u*z-256*x,v*z-256*y)).map(p=>p[2]);
      return etiquetas.includes(4)&&!etiquetas.includes(5);
    });
    if(!materiales.tierra.length)delete materiales.tierra;
  }
  writeFileSync(dir+"revisado.json",JSON.stringify(b,null,2)+"\n");
  const r=evaluar(b,true);
  muestras+=r.muestras;
  if(r.fallos.length)throw Error(n+JSON.stringify(r.fallos.slice(0,3)));
  if(opcion("panel")){
    if(!igual(leer(ruta(n)),b)||statSync(raiz+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura "+n);
    for(const [x,y] of [["mosaico","despues"],["foto","foto"]])copyFileSync(raiz+n+"/"+x+".png",dir+y+".png");
  }
}
const alertas=revisarAnchuras(medirAnchuras(perfiles));
if(alertas.length)throw Error(JSON.stringify(alertas[0]));
console.log("Paso libre en",muestras,"muestras. Sin alertas de anchura.");
if(opcion("aplicar")){
  for(const n of nombres)if(![bases[n],automaticos[n],perfiles[n]].some(d=>igual(d,leer(ruta(n)))))throw Error("Cambio concurrente "+n);
  for(const n of nombres)if(!igual(perfiles[n],monza[n]))copyFileSync(destino+n+"/revisado.json",ruta(n));
}
if(opcion("panel")){
  // Las teselas se solapan. Probar cada punto contra las caras de toda
  // la vuelta en un plano común y conservar el material de mayor altura.
  const puntos=registros.flatMap(r=>{
    const [x,y]=bases[r.nombre].teselas;
    return r.controles.map(c=>({u:(256*x+c[0])/r.z,v:(256*y+c[1])/r.z,c}));
  });
  const orden=["bfab8a","505755","777976","af9472","277c63","41444a"];
  for(const vuelta of [bases,perfiles,automaticos]){
    for(const p of puntos)p.nivel=-1;
    for(const perfil of Object.values(vuelta)){
      const [x,y,w,h,zoom]=perfil.teselas,z=2**(zoom-18);
      const locales=puntos.map(p=>[p,p.u*z-256*x,p.v*z-256*y]).filter(([,u,v])=>u>=0&&v>=0&&u<=w*256&&v<=h*256);
      for(const [color,a,b,c,d,e,f] of proyectarCaras(evaluar(perfil,false,true))){
        const nivel=orden.indexOf(color);
        if(nivel<0)continue;
        const area=(c-a)*(f-b)-(d-b)*(e-a);
        if(Math.abs(area)<1e-7)continue;
        for(const [p,u,v] of locales){
          if(p.nivel>=nivel)continue;
          const s=((u-a)*(f-b)-(v-b)*(e-a))/area,t=((v-b)*(c-a)-(u-a)*(d-b))/area;
          if(s>=0&&t>=0&&s+t<=1)p.nivel=nivel;
        }
      }
    }
    for(const p of puntos)p.c.push([2,5,5,4,3,1][p.nivel]??0);
  }
  console.log("Aciertos sobre",puntos.length,[3,4,5,7,6].map(i=>puntos.filter(p=>p.c[i]===p.c[2]).length));
  writeFileSync(destino+"informe.json",JSON.stringify(registros,null,2));
  writeFileSync(destino+"index.html",readFileSync(scripts+"semantica.html","utf8").replace("DATOS_JSON",()=>JSON.stringify(registros)));
}
