// Construir un informe local sin enviar imágenes a servicios externos.
import { readFileSync,writeFileSync,copyFileSync,statSync } from "node:fs";
const base="comparativas-locales/",dir=base+"monza-ajuste/";
const leer=p=>JSON.parse(readFileSync(p,"utf8"));
const registros=leer(dir+"medidas.json");
for(const r of registros){
  const n=r.nombre,archivo="data/tramos/"+n+".json",imagen=base+n+"/mosaico.png";
  if(r.tipo==="Grava"){
    const inicial=leer(dir+n+"/base.json").grava.flat(),final=leer(archivo).grava.flat();
    const cambio=(a,b)=>a.map(([x,y])=>({x,y,d:Math.min(...b.map(([u,v])=>Math.hypot(u-x,v-y)))}));
    r.foco=[...cambio(inicial,final),...cambio(final,inicial)].sort((a,b)=>b.d-a.d)[0];
  }
  if(JSON.stringify(leer(archivo))!==JSON.stringify(leer(dir+n+"/resultado.json"))||
     statSync(imagen).mtimeMs<statSync(archivo).mtimeMs)throw Error("Falta recapturar "+n);
  copyFileSync(imagen,dir+n+"/despues.png");
  copyFileSync(base+n+"/foto.png",dir+n+"/foto.png");
}
const resumen=[0,1].map(i=>{
  const suma=f=>registros.reduce((v,r)=>v+f(r.datos[i]),0);
  const puntos=suma(d=>d.puntos.length), historicos=suma(d=>d.numHistoricos);
  const iou=k=>suma(d=>d.superficies[k].unionM2*(d.superficies[k].iou??0))/suma(d=>d.superficies[k].unionM2);
  return {puntos,media:suma(d=>d.media*d.puntos.length)/puntos,mayores60:suma(d=>d.puntos.filter(p=>p.metros>.6).length),
    historicos,mediaHistorica:suma(d=>d.historico*d.numHistoricos)/historicos,asfalto:iou("asfalto"),grava:iou("grava"),verde:iou("verde")};
});
console.table(resumen);
writeFileSync(dir+"resumen.json",JSON.stringify(resumen,null,2));
writeFileSync(dir+"index.html",readFileSync("scripts/reconstruccion/panel-lote.html","utf8").replace("DATOS_JSON",()=>JSON.stringify(registros)));
