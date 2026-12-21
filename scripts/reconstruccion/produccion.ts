import {existsSync,mkdirSync,readFileSync,writeFileSync,appendFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";
import {GEOREF_BASE} from "../../src/ui/editor/datosCircuitosEditor";
import {leer,registro} from "./registro";
import {evaluar} from "./evaluar";
import {medirAnchuras,revisarAnchuras} from "./anchura";

const [accion,id,...args]=process.argv.slice(2);
const valido=(s:string)=>!!s&&/^[a-z0-9-]+$/.test(s);
if(!valido(id)||!Object.hasOwn(GEOREF_BASE,id))throw Error("Uso: npm run circuito -- estado ID con georreferencia");
const raiz="comparativas-locales/",dir=raiz+id+"/produccion/",scripts="scripts/reconstruccion/";
const ruta="data/tramos/vueltas/"+id+".json",perfil=(n:string)=>"data/tramos/"+n+".json";
const t=buildTrackData(buildTrack(leer("data/circuitos/"+id+".json")),id,null);
const json=(d:unknown)=>JSON.stringify(d,null,2)+"\n";
type Plan=Record<string,{fin:number;zoom:number;titulo:string;camara:number;anchoMax?:number}>;
function dividir():Plan{
  const secciones=Math.max(1,Math.round(t.n*3/410)),plan:Plan={};
  let ini=0;
  // Buscar la menor variación de dirección en una ventana alrededor del corte.
  const giro=(i:number)=>{
    const x=(j:number)=>t.X[(j+t.n)%t.n],z=(j:number)=>t.Z[(j+t.n)%t.n];
    return Math.hypot(x(i+7)+x(i-7)-2*x(i),z(i+7)+z(i-7)-2*z(i));
  };
  for(let k=1;k<=secciones;k++){
    const centro=Math.round(k*t.n/secciones);
    let fin=centro;
    if(k<secciones)for(let j=centro-22;j<=centro+22;j++){
      if(giro(j)+.012*Math.abs(j-centro)<giro(fin)+.012*Math.abs(fin-centro))fin=j;
    }
    let camara=Math.round((fin+ini)/2);
    for(let i=ini+18;i<fin-24;i++)if(giro(i)>giro(camara))camara=i;
    const nombre=id+"-"+String(k).padStart(2,"0");
    plan[nombre]={fin:3*fin,zoom:fin-ini>160?18:19,titulo:"Tramo "+k,camara:3*camara};
    ini=fin;
  }
  return plan;
}
const especial=id==="monza";
const plan:Plan=especial?Object.fromEntries(Object.entries(registro(id)).map(([n,d])=>[n,{fin:d.hasta,zoom:d.teselas[4],titulo:n,camara:(d.desde+d.hasta)/2}])):existsSync(ruta)?leer(ruta):dividir();
const nombres=Object.keys(plan);
let inicio=0;
for(const n of nombres){
  const p=plan[n];
  if(!valido(n)||!Number.isInteger(p.fin)||p.fin<=inicio||p.fin%3||![18,19].includes(p.zoom))throw Error("Revisar manifiesto "+n);
  if(existsSync(perfil(n))){
    const d=leer(perfil(n));
    if(d.id!==id||d.desde!==inicio||d.hasta!==p.fin||d.teselas[4]!==p.zoom)throw Error("Conflicto en "+n);
  }
  inicio=p.fin;
}
if(inicio!==3*t.n)throw Error("Manifiesto incompleto");
const grupos=Array.from({length:Math.ceil(nombres.length/4)},(_,i)=>nombres.slice(i*4,i*4+4));
const lotes=grupos.map((g,i)=>[i+1,g[0],g.at(-1)].join(" ")).join(" | ");
const seleccion=args[0]?grupos[Number(args[0])-1]:nombres;
function ejecutar(nombre:string,archivo:string,...params:string[]){
  const py=archivo.endsWith(".py");
  const res=spawnSync(py?"python":process.execPath,[...(py?["-B"]:archivo.endsWith(".ts")?["--import","tsx"]:[]),scripts+archivo,...params],{encoding:"utf8",maxBuffer:16*1024*1024});
  const salida=(res.stdout||"")+(res.stderr||"");
  writeFileSync(dir+nombre+".txt",salida);
  if(res.error||res.status!==0)throw Error(nombre+" · "+(res.error?.message||salida.slice(-700)));
}
function listo(n:string){
  if(!existsSync(perfil(n)))return false;
  const d=leer(perfil(n));return d.izq?.length>=2&&d.der?.length>=2;
}
function fichas(){
  grupos.forEach((g,i)=>{
    const vec=(n:string,k:number)=>nombres[(nombres.indexOf(n)+k+nombres.length)%nombres.length];
    const guia=g.map(n=>n+" · "+(nombres.indexOf(n)?plan[vec(n,-1)].fin:0)+"–"+plan[n].fin+" m · "+plan[n].titulo).join("\n");
    writeFileSync(dir+"lote-"+(i+1)+".md",[
      "# "+id+" · lote "+(i+1),guia,
      "Edita únicamente data/tramos/NOMBRE.json de esta lista. Consulta comparativas-locales/NOMBRE/foto.png y eje.json si existe. Revisa las uniones con "+vec(g[0],-1)+" y "+vec(g.at(-1)!,1)+".",
      "Lee scripts/reconstruccion/OPERACION.md, sección Agente. Objetivo de 15 000 tokens por lote y dos rondas. Si falta información, registra la duda.",
      "Comprueba con npm run circuito -- validar "+id+" "+(i+1)+". Entrega lista de archivos, incidencias pendientes y consumo si lo conoces."
    ].join("\n\n")+"\n");
  });
}
function auditar(lista:string[]){
  const incidencias:string[]=[];
  for(const n of lista){
    try{
      if(!listo(n))throw Error("faltan bordes");
      const d=leer(perfil(n)),log=console.log;
      try{
        console.log=()=>{};
        const r=evaluar(d,true);
        if(r.fallos.length)incidencias.push(n+" · "+r.fallos.length+" fallos de paso "+JSON.stringify(r.fallos.slice(0,2)));
      }finally{console.log=log}
    }catch(e){incidencias.push(n+" · "+String(e))}
  }
  if(lista===nombres&&!incidencias.length){
    const avisos=revisarAnchuras(medirAnchuras(registro(id)),plan);
    for(const n of nombres){
      const a=avisos.filter(x=>x.nombre===n);
      if(a.length)incidencias.push(n+" · anchura en "+a.length+" cortes desde "+a[0].s+" m");
    }
  }
  const fichero=dir+"incidencias"+(args[0]?"-"+args[0]:"")+".json";
  writeFileSync(fichero,json(incidencias));
  console.log(lista.length+" tramos · "+incidencias.length+" incidencias",incidencias.slice(0,5).join("\n"));
  if(incidencias.length)process.exitCode=1;
}
function principal(){
  if(accion==="plan"){console.log(json(plan));return}
  mkdirSync(dir,{recursive:true});
  if(accion==="registrar"){
    const [lote,modelo,tokens,...nota]=args;
    if(!grupos[Number(lote)-1]&&lote!=="supervisor"||!modelo||!tokens||!nota.length||!/^([0-9]+|nd)$/.test(tokens))throw Error("Indica lote, modelo, tokens o nd y nota");
    appendFileSync(dir+"registro.jsonl",JSON.stringify({fecha:new Date(),lote,modelo,tokens:tokens==="nd"?null:Number(tokens),nota:nota.join(" ")})+"\n");
    return;
  }
  if(!seleccion||args.length>1||args[0]&&!/^[1-9]\d*$/.test(args[0]))throw Error("Lote inválido");
  if(args[0]&&!["validar","estado"].includes(accion))throw Error("Acción de vuelta completa");
  if(accion==="preparar"){
    if(!especial){
      if(!existsSync(ruta)){mkdirSync("data/tramos/vueltas",{recursive:true});writeFileSync(ruta,json(plan),{flag:"wx"})}
      ejecutar("ejes","preparar-vuelta.ts",id);
    }
    fichas();
    for(const n of nombres)if(!existsSync(raiz+n+"/foto.png"))ejecutar("foto-"+n,"foto.py",n);
    if(!especial&&!existsSync(raiz+id+"/referencias.json"))ejecutar("referencias","referencias.py",id);
  }else if(accion==="validar"){auditar(seleccion);return}
  else if(accion==="publicar"){
    auditar(nombres);if(process.exitCode)return;
    if(especial)ejecutar("vuelta","vuelta.mjs");
    else{
      if(!existsSync(raiz+id+"/referencias.json"))throw Error("Ejecuta preparar");
      for(const fase of ["antes","despues"])ejecutar(fase,"capturar-vuelta.mjs",id,fase);
      ejecutar("panel","validar-vuelta.ts",id,"--panel");
    }
    ejecutar("entorno","auditar-entorno.mjs","prueba",id);
    console.log("Capturas locales listas. Revisar entorno/"+id+"/prueba.json y las vistas.");
    return;
  }else if(accion!=="estado")throw Error("Acciones: estado, plan, preparar, validar, publicar, registrar");
  const registroLocal=dir+"registro.jsonl";
  const eventos=existsSync(registroLocal)?readFileSync(registroLocal,"utf8").trim().split("\n").filter(Boolean).map(s=>JSON.parse(s)):[];
  console.log(id,especial?"registro propio":existsSync(ruta)?"manifiesto":"borrador",seleccion.filter(listo).length+"/"+seleccion.length+" con bordes,",seleccion.filter(n=>existsSync(raiz+n+"/foto.png")).length+" fotos");
  console.log("Lotes",lotes);
  if(especial||existsSync(ruta))fichas();
  if(eventos.length)for(const lote of new Set(eventos.map(e=>e.lote))){
    const filas=eventos.filter(e=>e.lote===lote),suma=filas.reduce((s,e)=>s+(e.tokens??0),0);
    console.log(lote,filas.length+" registros",suma+" tokens declarados",filas.some(e=>e.tokens===null)?"(parcial)":"",suma>=15000||filas.length>=2?"revisar presupuesto":"",filas.at(-1).nota);
  }
  console.log("Carpeta",dir);
}
principal();
