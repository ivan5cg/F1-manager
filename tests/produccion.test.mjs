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
test("Codex, Antigravity y Claude Code comparten el mismo procedimiento",()=>{
  const ficha=base=>readFileSync(base+"/skills/reconstruir-circuito/SKILL.md","utf8").replaceAll("\r","");
  assert.equal(ficha(".agents"),ficha(".claude"));
  assert.match(ficha(".agents"),/^---\nname: reconstruir-circuito\n/);
  for(const n of ["OPERACION.md","DETALLE.md","ENTORNO.md","requirements-circuitos.txt"]){
    assert.ok(existsSync("scripts/reconstruccion/"+n));
  }
});
test("el borrador es reproducible y el estado conserva los acuerdos y el registro",t=>{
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
  assert.equal(ejecutar("estado","silverstone").status,0);
  assert.match(readFileSync(join(dir,"lote-1.md"),"utf8"),/silverstone-04/);
  writeFileSync(join(dir,"acuerdos.md"),"Conservar acceso");
  assert.equal(ejecutar("registrar","silverstone","1","modelo","nd","pendiente").status,0);
  const estado=ejecutar("estado","silverstone","1");
  assert.match(estado.stdout,/parcial.*pendiente/);
  assert.equal(readFileSync(join(dir,"acuerdos.md"),"utf8"),"Conservar acceso");
  assert.notEqual(ejecutar("validar","silverstone","1").status,0);
  assert.equal(JSON.parse(readFileSync(join(dir,"incidencias-1.json"),"utf8")).length,4);
  assert.notEqual(ejecutar("validar","silverstone","999").status,0);
});
