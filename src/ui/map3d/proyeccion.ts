import { GEOREF_BASE } from "../editor/datosCircuitosEditor";
export type Punto = [number, number];
export type Mapa = {id:string; desde:number; hasta:number; teselas:number[]};

// Web Mercator y similitud del editor, en metros respecto al centro de la pista.
export function proyeccion({id,teselas:[tx,ty,,,z]}: Mapa) {
  const geo = GEOREF_BASE[id];
  if (!geo) throw Error("Falta georreferencia para " + id);
  const a = (geo.rot ?? 0)*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  const lat=geo.lat*Math.PI/180, n=2**z;
  const m=40075016.686*Math.cos(lat)*(geo.scale ?? 1)/(256*n);
  const ox=((geo.lon+180)/360*n-tx)*256;
  const oy=((1-Math.asinh(Math.tan(lat))/Math.PI)/2*n-ty)*256;
  function metros([x,y]:Punto):Punto {
    return [((x-ox)*c+(y-oy)*s)*m, ((x-ox)*s-(y-oy)*c)*m];
  }
  function pixel([u,v]:Punto):Punto {
    return [ox+(u*c+v*s)/m,oy+(u*s-v*c)/m];
  }
  return {m,metros,pixel};
}
