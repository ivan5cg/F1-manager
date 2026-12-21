import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {inspeccionarEntorno} from "../scripts/reconstruccion/entorno.mjs";

function escena(){
  const suelo=new THREE.Mesh(new THREE.PlaneGeometry(12,12).rotateX(-Math.PI/2).toNonIndexed());
  suelo.userData={editorLayer:"grava",tramoLocal:true};
  return {THREE,T:{n:1,X:[0],Z:[0],ds:3,W_REAL:6.5},trees:[],all:[suelo],objetos:[],kit:new THREE.Group()};
}
test("detecta el interior de una viga y respeta el gálibo de un puente",()=>{
  const e=escena();
  const viga=new THREE.Mesh(new THREE.BoxGeometry(28,1,1));
  e.objetos.push(viga);
  viga.position.y=8;
  assert.equal(inspeccionarEntorno(e).hallazgos.length,0);
  viga.position.y=1;
  assert.equal(inspeccionarEntorno(e).hallazgos[0].capa,"grava");
});
test("aplica las matrices de instancia, grupos y anclajes de árboles",()=>{
  const e=escena();
  const postes=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial(),2);
  postes.setMatrixAt(0,new THREE.Matrix4().makeTranslation(19,1,0));
  postes.setMatrixAt(1,new THREE.Matrix4().makeTranslation(50,1,0));
  const grupo=new THREE.Group();
  grupo.name="Postes";grupo.position.x=-20;grupo.add(postes);e.kit.add(grupo);
  e.trees.push([0,0,0],[20,0,0]);
  assert.deepEqual(inspeccionarEntorno(e).hallazgos.map(h=>h.tipo).sort(),["Postes","Árbol"]);
});
test("la malla agrupada se comprueba a escala real del asfalto",()=>{
  const e=escena(),g=new THREE.BoxGeometry(1,2,1).toNonIndexed(),n=g.attributes.position.count;
  g.setAttribute("aAnc",new THREE.Float32BufferAttribute(Array(n).fill([13,0,0]).flat(),3));
  g.setAttribute("aSd",new THREE.Float32BufferAttribute(Array(n).fill([1,0,0]).flat(),3));
  g.setAttribute("aLw",new THREE.Float32BufferAttribute(Array(n).fill(-2),1));
  e.objetos.push(new THREE.Mesh(g));
  assert.equal(inspeccionarEntorno(e).hallazgos.length,1);
  g.attributes.aLw.array.fill(0);
  assert.equal(inspeccionarEntorno(e).hallazgos.length,0);
});
