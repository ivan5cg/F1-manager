import {chromium} from "playwright";
import {existsSync} from "node:fs";
// El Chromium de Playwright dibuja por CPU. CIRCUITO_NAVEGADOR=chrome usa el
// Chrome instalado con la GPU, varias veces más rápido en los mosaicos grandes.
// Usa el mismo navegador en las fases antes y despues.
const NUBE="/opt/pw-browsers/chromium"; // el de las sesiones en la nube, de otra versión de Playwright
export const hayNavegador=()=>existsSync(chromium.executablePath())||existsSync(NUBE);
export function abrir(){
  if(!process.env.CIRCUITO_NAVEGADOR&&!existsSync(chromium.executablePath())&&existsSync(NUBE))return chromium.launch({executablePath:NUBE,args:["--enable-unsafe-swiftshader"]});
  const canal=process.env.CIRCUITO_NAVEGADOR||(existsSync(chromium.executablePath())?undefined:"chrome");
  return chromium.launch({...(canal?{channel:canal}:{}),args:["--enable-unsafe-swiftshader"]});
}
