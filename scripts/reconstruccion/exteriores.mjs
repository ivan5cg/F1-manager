import { createRequire } from "node:module";
import { readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,statSync } from "node:fs";
import { execFileSync } from "node:child_process";
const cargar=createRequire(import.meta.url);
const { monza }=cargar("../../src/ui/editor/monza.ts");
const { evaluar }=cargar("./evaluar.ts");
const { medirAnchuras,revisarAnchuras }=cargar("./anchura.ts");
const base="comparativas-locales/",destino=base+"exteriores/";
const json=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const iguales=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nombres=Object.keys(monza);
const ruta=n=>"data/tramos/"+n+".json";
const opciones=process.argv.slice(2);
if(opciones.includes("--panel")){
  const registros=json(destino+"medidas.json");
  const guias=json("scripts/reconstruccion/guias-monza.json");
  for(const r of registros){
    const n=r.nombre,dir=destino+n+"/";
    if(!iguales(json(ruta(n)),json(dir+"propuesta.json"))||
      statSync(base+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Falta recapturar "+n);
    copyFileSync(base+n+"/mosaico.png",dir+"despues.png");
    copyFileSync(base+n+"/foto.png",dir+"foto.png");
    const d=json(ruta(n)),guia=guias[n],sx=d.teselas[2]*256/guia.vista[0],sy=d.teselas[3]*256/guia.vista[1];
    r.focos={};
    const muros=(guia.muros??[]).filter((_,i)=>i%2===1).map(([x,y])=>[x*sx,y*sy]);
    r.controles=muros;
    r.carril=guia.carrilPixeles??[];
    if(muros.length){
      const cambios=r.muros[0].map((x,i)=>Math.abs(x-r.muros[1][i]));
      r.focos.Barreras=muros[cambios.indexOf(Math.max(...cambios))];
    }else if(d.defensas.length)r.focos.Barreras=d.defensas[0].p[Math.floor(d.defensas[0].p.length/2)];
    r.cortes=(guia.cortes??[]).map(([x,y,u,v])=>[x*sx,y*sy,u*sx,v*sy]);
    if(r.cortes.length)r.focos.Viales=r.cortes[Math.floor(r.cortes.length/2)].slice(0,2);
    if(d.verde.length)r.focos.Verde=d.verde[0][0];
    if(n==="meta")r.focos.Boxes=[345,706];
    if(n==="boxes")r.focos.Boxes=[280,405];
    if(n==="recta")r.focos.Boxes=[387,1240];
  }
  writeFileSync(destino+"index.html",readFileSync("scripts/reconstruccion/exteriores.html","utf8").replace("DATOS_JSON",()=>JSON.stringify(registros)));
}else{
  for(const n of nombres){
    const dir=destino+n+"/";
    mkdirSync(dir,{recursive:true});
    if(!existsSync(dir+"base.json")){
      if(statSync(base+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura primero "+n);
      copyFileSync(ruta(n),dir+"base.json",1);
      copyFileSync(base+n+"/mosaico.png",dir+"antes.png",1);
    }
    if(!iguales(json(dir+"base.json"),json(ruta(n))) &&
       !(opciones.includes("--revisar")&&iguales(json(dir+"aplicado.json"),json(ruta(n)))))
      throw Error("Perfil posterior a la referencia en "+n+". Archiva la carpeta exteriores antes de otra pasada.");
  }
  writeFileSync(destino+"pit.json",execFileSync(process.execPath,["--import","tsx","scripts/reconstruccion/base-pit.ts"]));
  writeFileSync(base+"secciones.json",execFileSync(process.execPath,["--import","tsx","scripts/reconstruccion/secciones.ts"]));
  execFileSync("python",["-B","scripts/reconstruccion/exteriores.py"],{stdio:"inherit"});
  const perfiles={};
  let muestras=0;
  for(const n of nombres){
    const d=perfiles[n]=json(destino+n+"/propuesta.json");
    for(const k of ["izq","der","pianos","grava","asfalto","controles","desde","hasta","teselas"])
      if(!iguales(d[k],monza[n][k]))throw Error("Cambio fuera de alcance en "+n+" "+k);
    const r=evaluar(d,true);
    muestras+=r.muestras;
    if(r.fallos.length)throw Error(n+" "+JSON.stringify(r.fallos.slice(0,4)));
  }
  const alertas=revisarAnchuras(medirAnchuras(perfiles));
  if(alertas.length)throw Error(JSON.stringify(alertas[0]));
  console.log("Paso libre en",muestras,"muestras. Sin alertas de anchura.");
  if(opciones.includes("--aplicar")){
    for(const n of nombres)if(!iguales(json(ruta(n)),monza[n]))throw Error("Cambio concurrente en "+n);
    for(const n of nombres){
      copyFileSync(destino+n+"/propuesta.json",ruta(n));
      copyFileSync(ruta(n),destino+n+"/aplicado.json");
    }
  }
}
