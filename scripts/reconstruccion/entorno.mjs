// Se ejecuta en el visor con la geometría real de la vuelta reconstruida.
export function inspeccionarEntorno({THREE,T,trees,all,objetos,kit,cruce}){
  const capas=["","tierra","grava","escapatorias","pianos","pista"];
  const celdas=new Map(),res=2;
  const clave=(x,z)=>x*65536+z;
  // Rasterizar solo las caras horizontales y guardar la altura del suelo local.
  for(const o of all){
    const c=capas.indexOf(o.userData.editorLayer);
    if(!o.userData.tramoLocal||c<=0)continue;
    const g=o.geometry,p=(g.index?g.toNonIndexed():g).attributes.position.array;
    for(let i=0;i<p.length;i+=9){
      const x=p[i]*res,z=p[i+2]*res,u=p[i+3]*res,v=p[i+5]*res,a=p[i+6]*res,b=p[i+8]*res;
      const area=(u-x)*(b-z)-(v-z)*(a-x);
      if(Math.abs(area)<1e-6)continue;
      for(let j=Math.ceil(Math.min(x,u,a));j<=Math.max(x,u,a);j++)
        for(let k=Math.ceil(Math.min(z,v,b));k<=Math.max(z,v,b);k++){
          const r=((j-x)*(b-z)-(k-z)*(a-x))/area,t=((k-z)*(u-x)-(j-x)*(v-z))/area;
          if(r<0||t<0||r+t>1)continue;
          const id=clave(j,k);
          if((celdas.get(id)?.c??0)<=c)celdas.set(id,{c,y:p[i+1]*(1-r-t)+p[i+4]*r+p[i+7]*t});
        }
    }
  }
  if(!celdas.size||!kit)throw Error("Falta la reconstrucción o el entorno");
  const recuento={},hallazgos=[],puntos=new Set();
  // El tablero de un paso superior va justo debajo de su propia calzada.
  const cerca=s=>{const i=Math.round(s/T.ds)%T.n;return [T.X[i],T.Z[i]]};
  const paso=cruce&&cerca(cruce.sOver);
  function probar(tipo,x,y,z){
    const enPaso=paso&&tipo==="Infraestructura"&&Math.hypot(x-paso[0],z-paso[1])<60;
    const j=Math.round(x*res),k=Math.round(z*res),id=clave(j,k),celda=celdas.get(id);
    if(!celda||y-celda.y>2.6||y-celda.y<(enPaso?.02:-4))return;
    const claveP=tipo+"/"+id;
    if(puntos.has(claveP))return;
    puntos.add(claveP);
    // Excluir contactos tangentes al borde de la superficie.
    const radio=tipo==="Defensas"?3:1;
    for(const [a,b] of [[radio,0],[-radio,0],[0,radio],[0,-radio]])
      if(!celdas.has(clave(j+a,k+b)))return;
    const capa=capas[celda.c];
    const h=hallazgos.find(h=>h.tipo===tipo&&Math.hypot(x-h.x,z-h.z)<10);
    if(h){h.puntos++;return}
    let min=Infinity,idx=0;
    for(let i=0;i<T.n;i++){
      const d=(T.X[i]-x)**2+(T.Z[i]-z)**2;
      if(d<min){min=d;idx=i}
    }
    hallazgos.push({tipo,capa,x,z,s:Math.round(idx*T.ds),dist:Math.round(Math.sqrt(min)),puntos:1});
  }
  function malla(o,nombre){
    const g=o.geometry,at=g.attributes,p=at.position,an=at.aAnc,lod=o.userData.auditoria;
    const mat=new THREE.Matrix4(),local=new THREE.Matrix4();
    const indice=an?null:g.index;
    const leer=(i,r)=>{
      r.fromBufferAttribute(p,indice?indice.getX(i):i);
      if(!an)return r.applyMatrix4(mat);
      const w=T.W_REAL*at.aLw.getX(i);
      return r.set(r.x+an.getX(i)+w*at.aSd.getX(i),r.y+an.getY(i),r.z+an.getZ(i)+w*at.aSd.getZ(i));
    };
    const A=new THREE.Vector3(),B=A.clone(),C=A.clone();
    for(let q=0;q<(o.isInstancedMesh?o.count:1);q++){
      if(o.isInstancedMesh){o.getMatrixAt(q,local);mat.multiplyMatrices(o.matrixWorld,local)}
      else mat.copy(o.matrixWorld);
      for(let i=0;i<(indice?.count??p.count);i+=3){
        const tipo=lod?.nombres[lod.tipos[i/3]]||nombre;
        recuento[tipo]=(recuento[tipo]??0)+1;
        leer(i,A);leer(i+1,B);leer(i+2,C);
        // Muestrear también los interiores de caras largas y las bases enterradas.
        const n=Math.min(80,Math.ceil(Math.max(A.distanceTo(B),A.distanceTo(C),B.distanceTo(C))/.85));
        if(!n)continue;
        for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
          const u=j/n,v=k/n,w=1-u-v;
          probar(tipo,A.x*w+B.x*u+C.x*v,A.y*w+B.y*u+C.y*v,A.z*w+B.z*u+C.z*v);
        }
      }
    }
  }
  for(const [x,y,z] of trees)probar("Árbol",x,y,z);
  for(const o of [...objetos,...kit.children,...all.filter(o=>o.userData.tramoLocal&&o.userData.editorLayer==="barreras")]){
    if(o.name==="arboles"||o.name==="Helicóptero")continue;
    o.updateWorldMatrix(true,true);
    o.traverse(m=>{
      if(m.isMesh)malla(m,o.userData.tramoLocal?"Defensas":o.name||o.userData.editorLayer||m.name||"Otros");
    });
  }
  return {arboles:trees.length,triangulos:recuento,celdas:celdas.size,hallazgos:hallazgos.sort((a,b)=>a.s-b.s)};
}
