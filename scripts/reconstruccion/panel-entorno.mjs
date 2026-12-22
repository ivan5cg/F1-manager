import {readFileSync,writeFileSync,existsSync} from "node:fs";
export function panelEntorno(ids){
 const raiz="comparativas-locales/entorno/";
 const datos=ids.map(id=>{
  const dir=raiz+id+"/";
  const leer=n=>JSON.parse(readFileSync(dir+n+".json","utf8"));
  const antes=leer("antes"),despues=leer("despues"),casos=leer("casos");
  for(const [i] of casos.entries())for(const fase of ["antes","despues"])
    if(!existsSync(dir+i+"-"+fase+".jpg"))throw Error("Falta captura "+id+" "+i+" "+fase);
  return {id,antes,despues,casos};
 });
 const html=readFileSync("scripts/reconstruccion/entorno.html","utf8");
 writeFileSync(raiz+"index.html",html.replace("DATOS_JSON",()=>JSON.stringify(datos).replaceAll("<","\\u003c")));
}
