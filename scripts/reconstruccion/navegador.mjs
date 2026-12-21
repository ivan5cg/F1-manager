import {chromium} from "playwright";
import {existsSync} from "node:fs";
// El Chromium de Playwright dibuja por CPU. CIRCUITO_NAVEGADOR=chrome usa el
// Chrome instalado con la GPU, varias veces más rápido en los mosaicos grandes.
// Usa el mismo navegador en las fases antes y despues.
export function abrir(){
  const canal=process.env.CIRCUITO_NAVEGADOR||(existsSync(chromium.executablePath())?undefined:"chrome");
  return chromium.launch({...(canal?{channel:canal}:{}),args:["--enable-unsafe-swiftshader"]});
}
