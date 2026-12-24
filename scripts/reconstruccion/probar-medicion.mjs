import { chromium } from "playwright";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";

// Probar el mismo lienzo que usa el informe, sin cargar la ortofoto.
const navegador=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:"chrome"});
try {
  const pagina=await navegador.newPage();
  await pagina.addScriptTag({path:"scripts/reconstruccion/medir.js"});
  const [sin,con]=await pagina.evaluate(()=>{
    const fondo=document.createElement("canvas");
    fondo.width=fondo.height=64;
    const g=fondo.getContext("2d");
    g.fillStyle="#277c63";
    g.fillRect(0,0,64,64);
    const caras=[["41444a",0,0,64,0,0,64],["ffffff",0,0,63,0,0,27]];
    const base=medir(fondo,caras,1,null,true);
    caras.push(["277c63",5,40,22,40,5,55]);
    const propuesta=medir(fondo,caras,1,base,true);
    return [medir(fondo,caras.slice(0,2),1,propuesta,true).datos,propuesta.datos];
  });
  assert.equal(sin.verde.modelo,0);
  assert.equal(sin.grava.modelo,0);
  assert.ok(con.verde.comun>0);
  assert.equal(sin.verde.foto,con.verde.foto);
  console.log("Bordes sin clases falsas y dominio de comparación común.");
} finally {
  await navegador.close();
}
