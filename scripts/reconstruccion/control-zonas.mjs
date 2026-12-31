/** Agrupa puntos [metro, valor] en zonas separadas por más de 30 m: [desde, hasta, peor valor]. Une la que cruza meta. */
export function zonas(puntos,L,hueco=30){
 const r=[];
 for(const [s,v] of puntos.slice().sort((a,b)=>a[0]-b[0])){const u=r.at(-1);
  if(u&&s-u[1]<=hueco){u[1]=s;u[2]=Math.max(u[2],v)}else r.push([s,s,v])}
 if(r.length>1&&r[0][0]+L-r.at(-1)[1]<=hueco){const u=r.pop();r[0][0]=u[0];r[0][2]=Math.max(r[0][2],u[2])}
 return r.map(([a,b,v])=>[Math.round(a),Math.round(b),+v.toFixed(2)]);
}
/** Menos que esto no se nota: a 300 km/h, una décima. */
export const ENTRADA_MINIMA=10;
/** Lo que puede variar la medida de una boca apuntada (m). */
export const MARGEN_FALTA=3;
/**
 * Compara la medida de un circuito con sus fallos ya conocidos (control-base.json). `nuevos` son los que no estaban o han
 * ido a más; `resueltos`, los apuntados que ya no salen y hay que quitar de la base.
 */
export function comparar(r,base={},margen=15){
 const nuevos=[],resueltos=[],dentro=([a,b,v],[c,d,w])=>a>=c-margen&&b<=d+margen&&v<=w+.3,toca=([a,b],[c,d])=>a<=d&&b>=c;
 for(const k of ["terreno","muros","calle"]){const sabidos=base[k]??[],hoy=r[k]??[];
  for(const z of hoy)if(!sabidos.some(q=>dentro(z,q)))nuevos.push([k,...z]);
  for(const q of sabidos)if(!hoy.some(z=>toca(z,q)))resueltos.push([k,...q])}
 const hoy=r.entrada.atrapados>ENTRADA_MINIMA?r.entrada.atrapados:0,sabida=base.entrada??0;
 if(hoy>sabida+margen)nuevos.push(["entrada",hoy]);
 if(sabida&&!hoy)resueltos.push(["entrada",sabida]);
 // `boxes.boca` sin poner donde hace falta se puede apuntar; un valor que no casa, nunca
 const boca=r.boca,falta=base.boca??0;
 if(boca?.mal&&!(boca.dice===0&&falta&&Math.abs(boca.mide-falta)<=MARGEN_FALTA))nuevos.push(["boca",boca.dice,boca.mide]);
 if(falta&&boca&&!boca.mal)resueltos.push(["boca",0,falta]);
 return {nuevos,resueltos};
}
