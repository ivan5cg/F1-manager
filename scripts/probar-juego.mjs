// Juega un gran premio suelto desde el menú, como lo haría una persona, y falla si la página da errores.
// Uso: node scripts/probar-juego.mjs ID [vueltas=3] [--tramos] [--2d] [--hd]
// --tramos activa la reconstrucción del circuito. --hd enciende los gráficos HD con calidad 2. --2d deja el mapa plano, mucho más rápido sin GPU.
import {createServer} from "vite";
import {mkdirSync} from "node:fs";
import {abrir} from "./reconstruccion/navegador.mjs";
const [id,vueltas="3"]=process.argv.slice(2).filter(a=>!a.startsWith("--")),con=a=>process.argv.includes(a);
if(!id)throw Error("Falta el circuito");
const dir="comparativas-locales/juego/";mkdirSync(dir,{recursive:true});
const s=await createServer({server:{host:"127.0.0.1",port:5250,open:false,hmr:false,watch:null}});await s.listen();const b=await abrir();
const errores=[];let n=0;
try{
 const p=await b.newPage({viewport:{width:900,height:700}});p.setDefaultTimeout(60000);
 p.on("pageerror",e=>errores.push(e.message));p.on("dialog",d=>d.accept());
 const foto=async t=>{const r=dir+id+"-"+(n++)+"-"+t+".png";await p.screenshot({path:r});console.log(r)};
 const visible=q=>p.locator(q).first().isVisible().catch(()=>false);
 // Si alguien del paddock quería hablar, el juego avisa antes de lanzar la sesión: se lanza igualmente.
 const lanza=async()=>{await p.waitForTimeout(500);const l=p.locator("button:visible",{hasText:/^Lanzar sesión/i});if(await l.count())await l.last().click({timeout:2500}).catch(()=>{})};
 // Las salas en 2D y sin pausas llegan antes a la carrera. Son ajustes normales del juego.
 await p.addInitScript(([d3,hd])=>localStorage.setItem("muro-preferencias",JSON.stringify({paddock:"2d",mapa3d:d3,calidad3d:hd?2:0,hd3d:hd,velCarrera:64,pausas:{control:false,partes:false,estratega:false,radio:false,garaje:false}})),[!con("--2d"),con("--hd")]);
 await p.goto(s.resolvedUrls.local[0]+(con("--tramos")?"?tramos="+id:""));
 await p.click("#gpnew");await p.locator("[data-team]").first().click();await p.click(`[data-circ=${id}]`);await p.click("[data-fmt='0']");await p.click("[data-wx=seco]");await p.click("#go");
 for(;;){
  await p.waitForSelector("#play");const t=await p.innerText("#play");if(/carrera/i.test(t))break;
  console.log("simula",t.replace(/empezar /i,""));await p.click("#sim");await p.waitForTimeout(400);
  const c=p.locator("button:visible",{hasText:/^(Simular|Sí|Aceptar)/i});if(await c.count()>1)await c.last().click({timeout:2500}).catch(()=>{});await lanza();
  // Al acabar puede salir la pantalla de resultados antes de volver al fin de semana.
  for(let i=0;i<120;i++){
   await p.waitForTimeout(1000);
   if(await visible("#play")){if(await p.innerText("#play")!==t)break;continue}
   for(const q of ["Continuar","Seguir","Al fin de semana"]){const e=p.locator("button:visible",{hasText:q});if(await e.count()){await e.first().click({timeout:2500}).catch(()=>{});break}}
  }
 }
 await foto("paddock");await p.click("#play");await lanza();
 // Reunión de estrategia: la primera opción de cada paso.
 for(let i=0;i<40&&!await visible("#speed");i++){
  if(await visible("#reu-fin"))await p.click("#reu-fin",{timeout:2000}).catch(()=>{});
  else{const c=p.locator("button:visible");if(await c.count()>2)await c.nth(2).click({timeout:2000}).catch(()=>{})}
  await p.waitForTimeout(700);
 }
 await p.locator("button:visible",{hasText:"🚦"}).first().click();
 const vuelta=async()=>Number((await p.locator("body").innerText()).match(/vuelta\s*(\d+)\s*\//i)?.[1]??0);
 await p.click(".svb");await p.click(".svpop [data-v='64']");let pedida=false,quieto=0,ultima=0;
 while(ultima<Number(vueltas)&&quieto<60){
  await p.waitForTimeout(2000);const v=await vuelta();quieto=v>ultima?0:quieto+1;ultima=Math.max(v,ultima);
  if(!pedida&&v>=2){await p.locator("[data-a=box]:visible:enabled").first().click({timeout:2000}).then(async()=>{
   if(await p.locator("#boxok").isDisabled())await p.locator(".bx-ty button").first().click({timeout:2000});
   await p.click("#boxok",{timeout:2000});pedida=true;console.log("pide parada en la vuelta",v)}).catch(()=>{})}
 }
 await foto("carrera");console.log(id,"· llega a la vuelta",ultima,"de",vueltas,"· errores de página",errores.length,errores.slice(0,3).join(" | "));
 if(errores.length||ultima<Number(vueltas))process.exitCode=1;
}finally{await b.close();await s.close()}
