import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,statSync} from "node:fs";
import {execFileSync} from "node:child_process";
const cargar=createRequire(import.meta.url);
const id=process.argv.find(s=>s.startsWith("--circuito="))?.slice(11)??"monza";
const vuelta=cargar("./registro.ts").registro(id);
const {medirAnchuras,revisarAnchuras}=cargar("./anchura.ts");
const {evaluar,proyectarCaras}=cargar("./evaluar.ts");
const raiz="comparativas-locales/",destino=raiz+(id==="monza"?"":id+"/")+"geometria/",scripts="scripts/reconstruccion/";
const leer=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const nombres=Object.keys(vuelta);
const ruta=n=>"data/tramos/"+n+".json";
const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const opcion=k=>process.argv.includes("--"+k);
if(opcion("preparar")){
  for(const n of nombres){
    const dir=destino+n+"/";
    mkdirSync(dir,{recursive:true});
    if(!existsSync(dir+"base.json")){
      if(id==="monza"&&statSync(raiz+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura "+n);
      copyFileSync(ruta(n),dir+"base.json",1);
      if(id==="monza")copyFileSync(raiz+n+"/mosaico.png",dir+"antes.png",1);
    }
    if(!igual(leer(dir+"base.json"),vuelta[n]))throw Error("Archiva la pasada anterior de "+n);
  }
  const pista={};
  for(const n of nombres){
    const d=vuelta[n],caras=proyectarCaras(evaluar(d,false,true));
    pista[n]=caras.filter(c=>c[0]==="41444a").map(c=>c.slice(1));
    copyFileSync(raiz+(id==="monza"?"semantica":id)+"/"+n+"/clases.png",destino+n+"/clases.png");
  }
  writeFileSync(destino+"pista.json",JSON.stringify(pista));
  if(!opcion("solo-base"))execFileSync("python",["-B",scripts+"geometria.py",id],{stdio:"inherit"});
}
if(opcion("solo-base"))process.exit(0);
const areas=leer(destino+"areas.json");
if(id!=="monza"&&opcion("panel"))throw Error("Usa circuito:validar-vuelta -- "+id+" --panel");
const registros=id==="monza"?leer(raiz+"semantica/medidas.json").map(r=>({...r,...areas[r.nombre]})):[],perfiles={},bases={};
let muestras=0;
for(const n of nombres){
  const dir=destino+n+"/",a=bases[n]=leer(dir+"base.json"),b=perfiles[n]=leer(dir+"resultado.json");
  if(!igual({...b,materiales:a.materiales},a))throw Error("Cambio fuera de materiales en "+n);
  for(const [k,ps] of Object.entries(a.materiales??{})){
    if(!igual(ps,b.materiales[k].slice(0,ps.length)))throw Error("Se ha alterado la geometría original de "+n);
  }
  const r=evaluar(b,true);
  muestras+=r.muestras;
  if(r.fallos.length)throw Error(n+JSON.stringify(r.fallos.slice(0,3)));
  if(opcion("panel")){
    registros.find(r=>r.nombre===n).nuevos=Object.entries(b.materiales).flatMap(([k,ps])=>ps.slice(a.materiales[k]?.length??0));
    if(!igual(leer(ruta(n)),b)||statSync(raiz+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura "+n);
    for(const [x,y] of [["mosaico","despues"],["foto","foto"]])copyFileSync(raiz+n+"/"+x+".png",dir+y+".png");
  }
}
const alertas=revisarAnchuras(medirAnchuras(perfiles));
if(alertas.length)throw Error(JSON.stringify(alertas[0]));
console.log("Paso libre en",muestras,"muestras. Sin alertas de anchura.");
if(opcion("aplicar")){
  for(const n of nombres){
    const actual=leer(ruta(n));
    if(!igual(bases[n],actual)&&!(opcion("revisar")&&igual(leer(destino+n+"/aplicado.json"),actual)))
      throw Error("Cambio concurrente "+n);
  }
  for(const n of nombres)if(!igual(perfiles[n],vuelta[n]))copyFileSync(destino+n+"/resultado.json",ruta(n));
  for(const n of nombres)copyFileSync(ruta(n),destino+n+"/aplicado.json");
}
if(opcion("panel")){
  // Las teselas se solapan. Probar cada punto contra las caras de toda
  // la vuelta en un plano común y conservar el material de mayor altura.
  const puntos=registros.flatMap(r=>{
    const [x,y]=bases[r.nombre].teselas;
    return r.controles.map(c=>({u:(256*x+c[0])/r.z,v:(256*y+c[1])/r.z,c}));
  });
  const orden=["bfab8a","505755","777976","af9472","277c63","41444a"];
  for(const vuelta of [bases,perfiles]){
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
  console.log("Aciertos sobre",puntos.length,[5,6].map(i=>puntos.filter(p=>p.c[i]===p.c[2]).length));
  writeFileSync(destino+"informe.json",JSON.stringify(registros,null,2));
  writeFileSync(destino+"index.html",readFileSync(scripts+"geometria.html","utf8").replace("DATOS_JSON",()=>JSON.stringify(registros))
    .replace("RESUMEN_JSON",()=>JSON.stringify(leer(destino+"resumen.json"))));
}
