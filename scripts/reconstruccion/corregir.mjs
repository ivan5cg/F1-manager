import { readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const cargar=createRequire(import.meta.url);
const { evaluar,informe }=cargar("./evaluar.ts");
const { medirAnchuras,revisarAnchuras }=cargar("./anchura.ts");
const {registro}=cargar("./registro.ts");
const { proyeccion }=cargar("../../src/ui/editor/proyeccion.ts");
const nombre=process.argv[2], aplicar=process.argv.includes("--aplicar");
if(!/^[a-z0-9-]+$/.test(nombre??""))throw Error("Falta nombre de tramo");
const leer=p=>readFileSync(p,"utf8").replace(/^\uFEFF/,"");
const json=p=>JSON.parse(leer(p));
const ruta="data/tramos/"+nombre+".json", dir="comparativas-locales/"+nombre+"/";
const base=dir+"antes/"+nombre+".json", nueva=dir+"propuesta.json";
const reserva="scripts/reconstruccion/"+nombre+"-reserva.json";
const controles=existsSync(reserva)?json(reserva):[];
if(!existsSync(base)){
  mkdirSync(dir+"antes",{recursive:true});
  copyFileSync(ruta,base);
  if(existsSync(dir+"mosaico.png"))copyFileSync(dir+"mosaico.png",dir+"antes/mosaico.png");
}
const antes=json(base), actual=leer(ruta);
const evaluarActual=process.argv.includes("--evaluar-actual");
if(!evaluarActual&&actual!==leer(base)&&(!existsSync(nueva)||actual!==leer(nueva)))
  throw Error("El perfil ha cambiado desde la copia de referencia. Conserva los cambios y archiva antes/ para iniciar otra comparación.");
if(antes.pianos.some(k=>!k.p))throw Error("Este ajuste requiere pianos con coordenadas explícitas");
const {m}=proyeccion(antes);
if(evaluarActual)copyFileSync(ruta,nueva);
else execFileSync("python",["scripts/reconstruccion/corregir.py",nombre,String(m)],{stdio:"inherit"});
const despues=json(nueva);
const resultados=[];
const navegador=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:"chrome"});
try{
  const pagina=await navegador.newPage();
  const versiones=[];
  for(const [etiqueta,perfil] of [["base",antes],["ajuste",despues]]){
    const salida=dir+etiqueta;
    informe(nombre,false,perfil,salida);
    const original=json(salida+"/informe.json");
    const r=evaluar({...perfil,controles},true);
    if(original.fallos.length||r.fallos.length)throw Error("Hay fallos de paso en "+etiqueta);
    await pagina.goto(pathToFileURL(salida+"/comparar.html").href);
    await pagina.waitForFunction(()=>window.metricas);
    versiones.push(await pagina.evaluate(()=>caras));
    resultados.push({etiqueta,muestras:r.muestras,original:original.media,reserva:r.media,
      maxima:r.maxima,puntos:r.errores,historicos:original.errores});
  }
  const medidas=await pagina.evaluate(([a,b])=>{
    const previo=medir(foto,a,m), nuevo=medir(foto,b,m,previo);
    return [medir(foto,a,m,nuevo).datos,nuevo.datos];
  },versiones);
  resultados.forEach((r,i)=>r.superficies=medidas[i]);
}finally{await navegador.close()}
writeFileSync(dir+"cambios.json",JSON.stringify(resultados,null,2));
console.table(resultados.map(r=>({version:r.etiqueta,original:r.original,reserva:r.reserva,maxima:r.maxima,
  asfalto:r.superficies.asfalto.iou,grava:r.superficies.grava.iou})));
if(aplicar){
  const vuelta=antes.id==="monza"||existsSync("data/tramos/vueltas/"+antes.id+".json")?registro(antes.id):{};
  if(Object.hasOwn(vuelta,nombre)){
    const alertas=revisarAnchuras(medirAnchuras({...vuelta,[nombre]:despues}));
    if(alertas.length)throw Error("Cambio de anchura o desplazamiento lateral en el metro "+alertas[0].s);
  }
  if(!controles.length||resultados[1].reserva>=resultados[0].reserva)
    throw Error("No se acredita mejora en la reserva. Solo se guarda la propuesta.");
  if(actual!==leer(ruta))throw Error("Cambio concurrente en el perfil");
  copyFileSync(nueva,ruta);
  console.log("Aplicado. Regenera la captura con npm run circuito:vuelta -- "+nombre);
}
