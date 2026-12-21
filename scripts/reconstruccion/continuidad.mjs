import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,statSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
const cargar=createRequire(import.meta.url);
const {monza}=cargar("../../src/ui/editor/monza.ts");
const {proyeccion}=cargar("../../src/ui/editor/proyeccion.ts");
const {medirAnchuras,revisarAnchuras}=cargar("./anchura.ts");
const {evaluar,proyectarCaras}=cargar("./evaluar.ts");
const raiz="comparativas-locales/",destino=raiz+"continuidad/",scripts="scripts/reconstruccion/";
const leer=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const guardar=(p,d)=>writeFileSync(p,JSON.stringify(d,null,2)+"\n");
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
    if(!igual(leer(dir+"base.json"),monza[n])&&
       !(opcion("revisar")&&igual(leer(dir+"resultado.json"),monza[n])))throw Error("Archiva la pasada anterior antes de preparar "+n);
  }
  guardar(destino+"escala.json",Object.fromEntries(nombres.map(n=>[n,proyeccion(monza[n]).m])));
  guardar(destino+"calzada.json",Object.fromEntries(nombres.map(n=>[n,proyectarCaras(evaluar(monza[n],false,true))
    .filter(([color])=>color==="41444a").map(c=>c.slice(1))])));
  execFileSync("python",["-B",scripts+"continuidad.py"],{stdio:"inherit"});
}
const guias=leer(scripts+"guias-continuidad.json"),enlaces=leer(destino+"enlaces.json");
const registros=[],perfiles={};
let muestras=0;
const fijos=perfil=>Object.fromEntries(Object.entries(perfil).filter(([k])=>!["verde","viales","asfalto","grava"].includes(k)));
for(const nombre of nombres){
  const dir=destino+nombre+"/",a=leer(dir+"base.json"),b=perfiles[nombre]=leer(dir+"resultado.json");
  if(!igual(fijos(a),fijos(b)))throw Error("Cambio fuera de alcance "+nombre);
  const r=evaluar(b,true);
  muestras+=r.muestras;
  if(r.fallos.length)throw Error(nombre+JSON.stringify(r.fallos.slice(0,3)));
  if(enlaces[nombre][1].evitar.some(Boolean))throw Error("Enlace indebido "+nombre);
  const [antes,despues]=enlaces[nombre];
  if(antes.pruebas.some((ok,i)=>ok&&!despues.pruebas[i]))throw Error("Recorrido interrumpido "+nombre);
  const [, ,w,h]=a.teselas;
  const puntos=k=>guias[nombre][k].map(p=>p.map(x=>x*Math.max(w*256/610,h*256/520)));
  registros.push({nombre,m:r.geo.m,enlaces:enlaces[nombre],pruebas:puntos("pruebas"),evitar:puntos("evitar")});
}
const alertas=revisarAnchuras(medirAnchuras(perfiles));
if(alertas.length)throw Error(JSON.stringify(alertas[0]));
const solape=[0,1].map(i=>{
  const [a,b]=registros.reduce(([a,b],r)=>{
    const [x,y]=r.enlaces[i].cortes;
    return [a+x,b+y];
  },[0,0]);
  return a/b;
});
if(solape[1]<solape[0])throw Error("Empeora el solapamiento global de los viales");
console.log("Paso libre en",muestras,"muestras. Sin alertas de anchura.");
if(opcion("medir")||opcion("panel")){
  const navegador=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:"chrome"});
  try{
    const pag=await navegador.newPage();
    await pag.addScriptTag({path:scripts+"medir.js"});
    for(const r of registros){
      const n=r.nombre,dir=destino+n+"/";
      const caras=d=>proyectarCaras(evaluar(d,false,true));
      r.medidas=await pag.evaluate(async ({img,m,ca,cb})=>{
        const f=new Image(); f.src="data:image/png;base64,"+img; await f.decode();
        function comparar(a,b,canales=false){
          const prev=medir(f,a,m,null,canales),nuevo=medir(f,b,m,prev,canales);
          return [medir(f,a,m,nuevo,canales).datos,nuevo.datos];
        }
        const total=comparar(ca,cb);
        const sinViales=caras=>caras.filter(([color])=>color!=="777976");
        const capas=comparar(sinViales(ca),sinViales(cb),true);
        return capas.map((d,i)=>({...d,conViales:total[i].asfalto}));
      },{img:readFileSync(raiz+n+"/foto.png").toString("base64"),m:r.m,ca:caras(leer(dir+"base.json")),cb:caras(perfiles[n])});
      if(opcion("panel")){
        if(!igual(leer(ruta(n)),perfiles[n])||statSync(raiz+n+"/mosaico.png").mtimeMs<statSync(ruta(n)).mtimeMs)throw Error("Recaptura "+n);
        for(const [a,b] of [["mosaico","despues"],["foto","foto"]])copyFileSync(raiz+n+"/"+a+".png",dir+b+".png");
      }
    }
  }finally{await navegador.close()}
  guardar(destino+"medidas.json",registros);
  for(const k of ["asfalto","grava","verde","conViales"])console.log(k,[0,1].map(i=>{
    const datos=registros.map(r=>r.medidas[i][k]);
    return datos.reduce((s,d)=>s+d.iou*d.unionM2,0)/datos.reduce((s,d)=>s+d.unionM2,0);
  }));
  if(opcion("panel"))writeFileSync(destino+"index.html",readFileSync(scripts+"continuidad.html","utf8").replace("DATOS_JSON",()=>JSON.stringify(registros)));
}
if(opcion("aplicar")){
  for(const n of nombres)if(!igual(opcion("revisar")&&opcion("preparar")?monza[n]:leer(destino+n+"/base.json"),leer(ruta(n))))throw Error("Cambio concurrente "+n);
  for(const n of nombres)if(!igual(monza[n],perfiles[n]))copyFileSync(destino+n+"/resultado.json",ruta(n));
}
