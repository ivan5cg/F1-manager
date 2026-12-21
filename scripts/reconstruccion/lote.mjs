import { createRequire } from "node:module";
import { readFileSync,writeFileSync,existsSync,copyFileSync,mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const cargar=createRequire(import.meta.url);
const { monza }=cargar("../../src/ui/editor/monza.ts");
const { medirAnchuras,revisarAnchuras }=cargar("./anchura.ts");
const { evaluar,proyectarCaras }=cargar("./evaluar.ts");
const raiz="comparativas-locales/",destino=raiz+"monza-ajuste/";
const leer=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const guardar=(p,d)=>writeFileSync(p,JSON.stringify(d,null,2)+"\n");
const nombres=Object.keys(monza);
const ruta=n=>"data/tramos/"+n+".json";
const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
if(process.argv.includes("--preparar")){
  for(const n of nombres){
    const dir=destino+n+"/";
    mkdirSync(dir,{recursive:true});
    copyFileSync(ruta(n),dir+"base.json",1);
    copyFileSync(raiz+n+"/mosaico.png",dir+"antes.png",1);
  }
  writeFileSync(raiz+"secciones.json",execFileSync(process.execPath,["--import","tsx","scripts/reconstruccion/secciones.ts"]));
  execFileSync("python",["-B","scripts/reconstruccion/lote.py"],{stdio:"inherit"});
}
const perfiles=Object.fromEntries(nombres.map(n=>[n,leer(destino+n+"/base.json")]));
let cortes=medirAnchuras(perfiles);
const registros=[];
const navegador=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:"chrome"});
const media=a=>a.reduce((s,p)=>s+p.metros,0)/a.length;
try{
  const pag=await navegador.newPage();
  await pag.addScriptTag({path:"scripts/reconstruccion/medir.js"});
  for(const n of nombres){
    const dir=destino+n+"/",base=perfiles[n];
    const [seleccion,prueba]=leer(dir+"puntos.json");
    const control="scripts/reconstruccion/controles/"+n+".json";
    const historicos=existsSync(control)?leer(control):base.controles;
    const medir=d=>evaluar({...d,controles:[...seleccion,...historicos]},false,true);
    const ref=medir(base),m=ref.geo.m;
    const validar=r=>media(r.errores.slice(0,seleccion.length));
    const antigua=r=>media(r.errores.slice(seleccion.length));
    await pag.evaluate(async ({img,caras,m})=>{
      const foto=new Image();
      foto.src="data:image/png;base64,"+img;
      await foto.decode();
      window.comparar=c=>{
        const inicial=medir(foto,caras,m),nuevo=medir(foto,c,m,inicial);
        return [medir(foto,caras,m,nuevo).datos,nuevo.datos];
      };
    },{img:readFileSync(raiz+n+"/foto.png").toString("base64"),caras:proyectarCaras(ref),m});
    const comparar=r=>pag.evaluate(c=>window.comparar(c),proyectarCaras(r));
    let mejor={d:base,r:ref,nota:0,tipo:"Conservado",filas:cortes};
    const intentos=[];
    for(const intensidad of [100,50,0]){
      const d=leer(dir+"intento"+intensidad+".json");
      if(igual(d,base))continue;
      let r,filas;
      try{
        r=medir(d);
        filas=cortes.slice();
        filas.splice(d.desde,d.hasta-d.desde,...medirAnchuras({[n]:d}));
      }catch(e){intentos.push({intensidad,motivo:String(e)});continue}
      const alertas=revisarAnchuras(filas);
      if(n==="opposta"&&filas.slice(d.desde,d.hasta).some(c=>c.ancho<=9||c.ancho>=11.5))alertas.push({motivo:"recta"});
      if(alertas.length){intentos.push({intensidad,alerta:alertas[0]});continue}
      const mejora=validar(ref)-validar(r);
      if(intensidad && (mejora<.005||antigua(r)>antigua(ref)+.12)){
        intentos.push({intensidad,mejora,motivo:"bordes"});continue;
      }
      const opciones=[d];
      if(intensidad&&!igual(d.grava,base.grava))opciones.push({...d,grava:base.grava});
      for(const candidato of opciones){
        const rc=candidato===d?r:medir(candidato);
        const [a,b]=await comparar(rc);
        const asfalto=b.asfalto.iou-a.asfalto.iou;
        const grava=a.grava.unionM2>=20?b.grava.iou-a.grava.iou:0;
        const nota=mejora+asfalto+grava;
        intentos.push({intensidad,mejora,asfalto,grava,nota});
        if(asfalto<-.01||grava<-.01||nota<.005||nota<=mejor.nota)continue;
        const tipo=[intensidad?"Bordes "+intensidad+" %":"",!igual(candidato.grava,base.grava)?"Grava":""].filter(Boolean).join(" + ");
        mejor={d:candidato,r:rc,nota,tipo,filas,superficies:[a,b]};
      }
    }
    const {d,r,tipo}=mejor;
    perfiles[n]=d;cortes=mejor.filas;
    const superficies=mejor.superficies??await comparar(ref);
    const datos=[base,d].map((perfil,i)=>{
      const puntos=evaluar({...perfil,controles:prueba},false,true).errores;
      const valores=(i?cortes:medirAnchuras({[n]:base})).filter(c=>c.nombre===n).map(c=>c.ancho);
      return {puntos,media:media(puntos),maxima:Math.max(...puntos.map(p=>p.metros)),historico:antigua(i?r:ref),
        numHistoricos:historicos.length,seleccion:validar(i?r:ref),min:Math.min(...valores),max:Math.max(...valores),superficies:superficies[i]};
    });
    guardar(dir+"resultado.json",d);
    guardar(dir+"intentos.json",intentos);
    registros.push({nombre:n,tipo,m,datos});
    console.log(n,tipo,datos.map(v=>[v.media,v.historico,v.superficies.asfalto.iou,v.superficies.grava.iou].map(x=>x?.toFixed(3)).join("/")).join(" -> "));
  }
}finally{await navegador.close()}
if(revisarAnchuras(cortes).length)throw Error("Fallo en las uniones");
guardar(destino+"medidas.json",registros);
if(process.argv.includes("--aplicar")){
  for(const n of nombres){
    if(!igual(leer(ruta(n)),leer(destino+n+"/base.json")))throw Error("Perfil modificado "+n);
    const r=evaluar(perfiles[n],true);
    if(r.fallos.length)throw Error("Fallo de paso "+n);
  }
  for(const r of registros)if(r.tipo!=="Conservado")copyFileSync(destino+r.nombre+"/resultado.json",ruta(r.nombre));
}
