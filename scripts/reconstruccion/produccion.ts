import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {spawn} from "node:child_process";
import {buildTrack} from "../../src/sim/track";
import {buildTrackData} from "../../src/ui/map3d/trazado";
import {GEOREF_BASE} from "../../src/ui/editor/datosCircuitosEditor";
import {leer,PYTHON,registro} from "./registro";
import {evaluar} from "./evaluar";
import {medirAnchuras,revisarAnchuras} from "./anchura";
import {crearTramo} from "../../src/ui/map3d/tramoLocal";
import {intervalos,medirCalzada} from "../../src/ui/map3d/conjunto";

// Flujo de una vuelta: plan, preparar, examinar, (anotar), validar, comprobar, publicar. Ver GUIA.md.
const [accion,id,...args]=process.argv.slice(2);
const valido=(s:string)=>!!s&&/^[a-z0-9-]+$/.test(s);
if(!valido(id)||!Object.hasOwn(GEOREF_BASE,id))throw Error("Uso: npm run circuito -- plan|estado|preparar|examinar|validar|comprobar|medidas|publicar ID [tramos]");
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
const seleccion=args.length?args:nombres;
for(const n of seleccion)if(!nombres.includes(n))throw Error("Tramo desconocido "+n);
// La salida completa queda en produccion/NOMBRE.txt. Aquí solo vuelven las líneas útiles.
function ejecutar(nombre:string,archivo:string,...params:string[]):Promise<{estado:number;salida:string}>{
  const py=archivo.endsWith(".py");
  return new Promise((bien,mal)=>{
    const p=spawn(py?PYTHON:process.execPath,[...(py?["-X","utf8","-B"]:["--import","tsx"]),scripts+archivo,...params]);
    let salida="";
    p.stdout.on("data",d=>salida+=d);p.stderr.on("data",d=>salida+=d);p.on("error",mal);
    p.on("close",c=>{writeFileSync(dir+nombre+".txt",salida);bien({estado:c??1,salida:salida.split("\n").filter(l=>l.trim()&&!/CJS|THREE|trace-deprecation|import \* as/.test(l)).join("\n")})});
  });
}
async function exigir(nombre:string,archivo:string,...params:string[]){
  const r=await ejecutar(nombre,archivo,...params);
  if(r.estado)throw Error(nombre+" · "+r.salida.slice(-700));
  return r.salida;
}
function listo(n:string){
  if(!existsSync(perfil(n)))return false;
  const d=leer(perfil(n));return d.izq?.length>=2&&d.der?.length>=2;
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
  writeFileSync(dir+"incidencias.json",json(incidencias));
  console.log(lista.length+" tramos · "+incidencias.length+" incidencias",incidencias.slice(0,5).join("\n"));
  if(incidencias.length)process.exitCode=1;
}
// Tabla para el informe, a partir de las referencias fotométricas.
async function medidas(){
  await exigir("referencias","referencias.py",id);
  await exigir("medidas","validar-vuelta.ts",id);
  const {datos}=leer(raiz+id+"/informe.json"),f=(x:number,n=2)=>x.toFixed(n).replace(".",",");
  const todas:number[][]=[];
  console.log("| Tramo | Metros | Error de borde (m) | Ancho (m) | Pianos | Superficies | Defensas |\n|---|---|---|---|---|---|---|");
  for(const d of datos){
    const e=d.controles.map((c:number[])=>[Math.abs(c[4]-c[1]),Math.abs(c[5]-c[1])]),m=(i:number)=>e.reduce((s:number,x:number[])=>s+x[i],0)/(e.length||1);
    todas.push(...e);
    const capa="scripts/reconstruccion/capas/"+d.nombre+".json",a=existsSync(capa)?leer(capa):{},n=(...k:string[])=>k.reduce((s,q)=>s+(a[q]?.length??0)+(a[q+"XY"]?.length??0),0);
    console.log("| "+d.nombre.slice(-2)+" · "+plan[d.nombre].titulo+" | "+d.desde+"–"+d.hasta+" | "+f(m(0))+" → "+f(m(1))+" | "+f(d.rango[0],1)+"–"+f(d.rango[1],1)+" | "+n("pianos")+" | "+n("grava","claro","oscuro","verde","tierra","viales","pintura")+" | "+n("defensas")+" |");
  }
  const m=(i:number)=>todas.reduce((s,x)=>s+x[i],0)/todas.length,orden=todas.map(x=>x[1]).sort((a,b)=>a-b);
  console.log("Vuelta: "+f(m(0))+" → "+f(m(1))+" m en "+todas.length+" marcas · mediana "+f(orden[orden.length>>1])+" · a más de 1,5 m "+orden.filter(x=>x>1.5).length);
}
/**
 * Lo que conviene corregir en los datos del juego antes de anotar nada: el eje y el ancho, si ya hay bordes medidos, y la
 * entrada a boxes, los muros y los puentes. Después habría que volver a medirlo todo.
 */
async function examinar(){
  const f=(x:number,n=2)=>x.toFixed(n).replace(".",","),arreglos:string[]=[],perfiles=especial||existsSync(ruta)&&nombres.every(listo)?registro(id):null;
  if(perfiles){
    const pista=buildTrack(leer("data/circuitos/"+id+".json")),{bordes:[izq,der]}=medirCalzada(intervalos(Object.values(perfiles).map(crearTramo),id,t.n,t.ds).lista,t,pista.curv);
    const fuera=Array.from({length:t.n},(_,i)=>(izq[i]+der[i])/2),lejos=fuera.map(Math.abs).sort((a,b)=>a-b),peor=fuera.reduce((m,x,i)=>Math.abs(x)>Math.abs(fuera[m])?i:m,0);
    const parte=100*lejos.filter(x=>x>3).length/t.n;
    console.log("Eje al centro real: mediana "+f(lejos[t.n>>1])+" m · p95 "+f(lejos[Math.floor(.95*t.n)])+" m · peor "+f(lejos[t.n-1])+" m en "+Math.round(peor*t.ds)+" m · más de 3 m en el "+f(parte,0)+" % de la vuelta");
    if(parte>=10)arreglos.push("Corrige el eje con recentrar.ts antes de anotar (GUIA.md, «Corregir el eje»).");
    const ancho=Array.from({length:t.n},(_,i)=>der[i]-izq[i]),juego=Array.from({length:t.n},(_,i)=>2*t.W_REAL*t.wr[i]),dif=ancho.map((x,i)=>x-juego[i]).sort((a,b)=>a-b);
    console.log("Ancho: real "+f(ancho.reduce((a,b)=>a+b)/t.n,1)+" m · juego "+f(juego.reduce((a,b)=>a+b)/t.n,1)+" m · diferencia mediana "+f(dif[t.n>>1],1)+" m");
    if(Math.abs(dif[t.n>>1])>2)arreglos.push("El ancho del juego no es el real: recentrar.ts también lo mide.");
  }else console.log("Eje y ancho: sin medir. Hacen falta los bordes de toda la vuelta («Bordes» en GUIA.md).");
  const {salida}=await ejecutar("control","control.mjs",id,"--json"),linea=salida.split("\n").find(l=>l.startsWith("{"));
  if(!linea)throw Error("control · "+salida.slice(-700));
  const c=JSON.parse(linea),e=c.entrada;
  console.log("Boxes: entrada en "+e.sim+" m en la simulación y "+e.dibujada+" m en el dibujo · salida en "+e.salidaSim+" y "+e.salidaDibujada+" m");
  if(e.atrapados>10)arreglos.push("Adelanta la entrada a boxes de la simulación unos "+e.atrapados+" m: un coche que esté ahí con bandera roja cruza el muro.");
  for(const [a,b,v] of c.terreno)arreglos.push("Terreno sobre la calzada en "+a+"–"+b+" m ("+f(v)+" m).");
  for(const [a,b,v] of c.muros)arreglos.push("Muro "+f(v,1)+" m dentro de la pista en "+a+"–"+b+" m.");
  for(const [a,b] of c.calle)arreglos.push("Hay algo en medio de la calle de boxes, a "+a+"–"+b+" m de donde empieza.");
  for(const q of c.puentes)arreglos.push("Puentes: "+q+".");
  console.log(arreglos.length?"\nPor corregir antes de anotar:\n"+arreglos.map(a=>"- "+a).join("\n"):"\n"+(perfiles?"Nada que corregir antes de anotar.":"En lo demás, nada que corregir: repítelo cuando tengas los bordes."));
}
async function principal(){
  if(accion==="plan"){console.log(json(plan));return}
  mkdirSync(dir,{recursive:true});
  if(accion==="preparar"){
    if(especial)throw Error("Monza conserva su registro propio");
    if(!existsSync(ruta)){mkdirSync("data/tramos/vueltas",{recursive:true});writeFileSync(ruta,json(plan),{flag:"wx"})}
    await exigir("ejes","preparar-vuelta.ts",id);
    for(const n of nombres)if(!existsSync(raiz+n+"/foto.png"))await exigir("foto","foto.py",n);
    console.log(await exigir("encaje","bordes.py",id,"--encaje"));
  }else if(accion==="examinar"){await examinar();return}
  else if(accion==="validar"){auditar(seleccion);return}
  else if(accion==="medidas"){await medidas();return}
  else if(accion==="comprobar"){
    auditar(nombres);if(process.exitCode)return;
    // Procesos independientes: tardan lo que el más lento, uno o dos minutos.
    const pruebas:[string,Promise<{estado:number;salida:string}>][]=[
      ["Carrera con paradas",ejecutar("carrera","carrera-boxes.mjs",id)],
      ["Objetos en pista o escapatorias",ejecutar("entorno","auditar-entorno.mjs","prueba",id)],
      ["Objetos delante de la primera defensa",ejecutar("zona","zona-segura.mjs",id)],
    ];
    for(const [titulo,p] of pruebas){
      const r=await p;console.log("\n"+titulo+(r.estado?" · REVISAR":"")+"\n"+r.salida.slice(-1500));
      if(titulo.startsWith("Objetos en")&&!r.estado)for(const h of leer(raiz+"entorno/"+id+"/prueba.json").hallazgos.slice(0,15))console.log(" ",h.tipo,"sobre",h.capa,"en",h.s,"m ·",h.puntos,"puntos");
      if(r.estado)process.exitCode=1;
    }
    return;
  }else if(accion==="publicar"){
    auditar(nombres);if(process.exitCode)return;
    if(especial){await exigir("vuelta","vuelta.mjs");return}
    await exigir("referencias","referencias.py",id);
    for(const fase of ["antes","despues"])await exigir(fase,"capturar-vuelta.mjs",id,fase);
    await exigir("panel","validar-vuelta.ts",id,"--panel");
    console.log("Comparador en /comparativas-locales/"+id+"/index.html");
    return;
  }else if(accion!=="estado")throw Error("Acciones: plan, estado, preparar, examinar, validar, comprobar, medidas, publicar");
  const capa=(n:string)=>{const r="scripts/reconstruccion/capas/"+n+".json";return existsSync(r)?leer(r).borrador?"borrador":"anotado":"sin anotar"};
  console.log(id,especial?"registro propio":existsSync(ruta)?"":"sin manifiesto",nombres.filter(listo).length+"/"+nombres.length+" tramos con bordes,",nombres.filter(n=>existsSync(raiz+n+"/foto.png")).length+" fotos");
  let ini=0;for(const n of nombres){console.log(" ",n,ini+"–"+plan[n].fin,capa(n),plan[n].titulo);ini=plan[n].fin}
}
principal().catch(e=>{console.error(String(e.message??e));process.exitCode=1});
