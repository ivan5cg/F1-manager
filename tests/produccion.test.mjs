import {comparar,zonas} from "../scripts/reconstruccion/control-zonas.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync,mkdirSync,copyFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";

const cargar=createRequire(import.meta.url);
const tsx=pathToFileURL(cargar.resolve("tsx")).href;
const entrada=resolve("scripts/reconstruccion/produccion.ts");
function cli(cwd,...args){
  return spawnSync(process.execPath,["--import",tsx,entrada,...args],{cwd,encoding:"utf8"});
}
test("la guía y las órdenes que cita la skill existen",()=>{
  const guia=readFileSync("scripts/reconstruccion/GUIA.md","utf8"),paquete=JSON.parse(readFileSync("package.json","utf8"));
  assert.match(readFileSync(".claude/skills/reconstruir-circuito/SKILL.md","utf8"),/scripts\/reconstruccion\/GUIA\.md/);
  for(const [,r] of guia.matchAll(/(scripts\/reconstruccion\/[\w-]+\.(?:py|mjs|ts))/g))assert.ok(existsSync(r),r);
  assert.ok(paquete.scripts.circuito);
  const fuente=readFileSync("scripts/reconstruccion/produccion.ts","utf8");
  for(const [,accion] of guia.matchAll(/npm run circuito -- (\w+)/g))assert.ok(fuente.includes('"'+accion+'"'),accion);
});
test("el plan es reproducible y valida solo los tramos pedidos",t=>{
  const cwd=mkdtempSync(join(tmpdir(),"f1-circuitos-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  mkdirSync(join(cwd,"data/circuitos"),{recursive:true});
  const pista="data/circuitos/silverstone.json";
  copyFileSync(pista,join(cwd,pista));
  const ejecutar=(...args)=>cli(cwd,...args);
  const r=ejecutar("plan","silverstone");
  assert.equal(r.status,0,r.stderr);
  assert.equal(ejecutar("plan","silverstone").stdout,r.stdout);
  assert.ok(!existsSync(join(cwd,"data/tramos")));
  const plan=JSON.parse(r.stdout);
  let anterior=0;
  for(const {fin,camara} of Object.values(plan)){
    assert.ok(camara>anterior&&camara<fin&&fin%3===0);
    anterior=fin;
  }
  mkdirSync(join(cwd,"data/tramos/vueltas"),{recursive:true});
  writeFileSync(join(cwd,"data/tramos/vueltas/silverstone.json"),r.stdout);
  const dir=join(cwd,"comparativas-locales/silverstone/produccion");
  assert.match(ejecutar("estado","silverstone").stdout,/silverstone-04 .*sin anotar/);
  assert.notEqual(ejecutar("validar","silverstone","silverstone-01","silverstone-02").status,0);
  assert.equal(JSON.parse(readFileSync(join(dir,"incidencias.json"),"utf8")).length,2);
  assert.notEqual(ejecutar("validar","silverstone","otro").status,0);
});

test("el control de circuitos agrupa por zonas y solo falla con lo que no estaba apuntado",()=>{
  // la que cruza la meta es una sola zona
  assert.deepEqual(zonas([[4990,1],[5,2],[10,1],[2000,.5],[2020,.7]],5000),[[4990,10,2],[2000,2020,.7]]);
  const r=(terreno,muros=[],atrapados=0)=>({terreno,muros,entrada:{atrapados}}),base={terreno:[[100,200,1]],entrada:60};
  assert.deepEqual(comparar(r([[105,195,1.2]],[],62),base),{nuevos:[],resueltos:[]});
  assert.deepEqual(comparar(r([[100,200,1],[900,910,.1]],[[50,60,2]],60),base).nuevos,[["terreno",900,910,.1],["muros",50,60,2]]);
  assert.equal(comparar(r([[100,260,1]],[],60),base).nuevos.length,1,"la zona ha crecido");
  assert.equal(comparar(r([[100,200,2]],[],60),base).nuevos.length,1,"asoma más");
  assert.deepEqual(comparar(r([[100,200,1]],[],120),base).nuevos,[["entrada",120]]);
  assert.deepEqual(comparar({...r([[100,200,1]],[],60),calle:[[210,218,1]]},base).nuevos,[["calle",210,218,1]],"algo en medio de la calle de boxes");
  // la boca del carril: vale la que falta y está apuntada, no una que no casa
  const boca=(dice,mide,mal)=>({...r([[100,200,1]],[],60),boca:{dice,mide,mal}}),falta={...base,boca:48};
  assert.deepEqual(comparar(boca(0,47,true),falta),{nuevos:[],resueltos:[]});
  assert.deepEqual(comparar(boca(0,47,true),base).nuevos,[["boca",0,47]]);
  assert.deepEqual(comparar(boca(0,60,true),falta).nuevos,[["boca",0,60]]);
  assert.deepEqual(comparar(boca(30,47,true),falta).nuevos,[["boca",30,47]]);
  assert.deepEqual(comparar(boca(50,47,false),falta).resueltos,[["boca",0,48]]);
  assert.deepEqual(comparar(r([],[],4),base),{nuevos:[],resueltos:[["terreno",100,200,1],["entrada",60]]});
});
