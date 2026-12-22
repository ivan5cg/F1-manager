// Corre una carrera entera en el mapa 3D con los tramos activos y sigue a cada coche.
// Avisa si alguno toca una defensa, da un salto en boxes o se dibuja fuera de la calzada.
// Uso: node scripts/reconstruccion/carrera-boxes.mjs ID [semilla] [--fotos]
import {createServer} from "vite";import {mkdirSync,writeFileSync} from "node:fs";import {abrir} from "./navegador.mjs";
const [id,semilla="42"]=process.argv.slice(2).filter(a=>!a.startsWith("--")),fotos=process.argv.includes("--fotos"),dir="comparativas-locales/"+id+"/carrera/";
mkdirSync(dir,{recursive:true});
const s=await createServer({server:{host:"127.0.0.1",port:5240,open:false,hmr:false,watch:null}});await s.listen();const b=await abrir();
try{
 const p=await b.newPage({viewport:{width:900,height:560}});const errores=[];
 p.on("response",r=>{if(r.status()>=400)errores.push(r.status()+" "+r.url())});p.on("pageerror",e=>errores.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load/.test(m.text()))errores.push(m.text().slice(0,200))});
 await p.goto(s.resolvedUrls.local[0]+"scripts/reconstruccion/carrera-boxes.html?tramos="+id+"&semilla="+semilla);
 await p.waitForFunction(()=>window.lista,null,{timeout:180000});
 if(fotos)for(const m of ["entra","parado","sale"]){
  let r=false;while(!r)r=await p.evaluate(m=>window.avanzar(20000,m),m);
  for(const v of ["cenital","libre"]){const q=await p.evaluate(v=>window.foto(v),v);await p.screenshot({path:dir+m+"-"+v+".png"});console.log(m,v,...q)}
 }
 let r=false;const t=Date.now();while(r!=="fin")r=await p.evaluate(()=>window.avanzar(8000));
 const i=await p.evaluate(()=>window.informe());writeFileSync(dir+"informe-"+semilla+".json",JSON.stringify(i));
 console.log(id,"semilla",semilla,"·",i.vuelta,"vueltas,",i.paradas.length,"paradas,",i.abandonos,"abandonos,",i.muestras,"posiciones,",i.boxes,"en boxes,",Math.round((Date.now()-t)/1000)+" s");
 console.log("Contacto con defensas",JSON.stringify(i.muros),"· mínimo en boxes",JSON.stringify(i.minimo));
 console.log("Saltos",i.saltos.length,JSON.stringify(i.saltos.slice(0,12)));
 console.log("Fuera de la calzada por zonas",JSON.stringify(i.fuera),JSON.stringify(i.ejemplo??""),i.exceso?"· el centro del coche, como mucho a "+i.exceso[0]+" m de la línea, en "+i.exceso[1]:"");
 console.log("Errores de página",errores.length,errores.slice(0,3).join(" | "));
 if(errores.length||Object.keys(i.muros).length)process.exitCode=1;
}finally{await b.close();await s.close()}
