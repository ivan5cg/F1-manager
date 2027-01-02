import { completar } from "./tandas";
import { proyeccion, type Mapa, type Punto } from "./proyeccion";
import type { relieveComun } from "./conjunto";
type Linea = number[][];
export type Perfil = Mapa & {
  izq: Linea; der: Linea; terreno?: Linea; grava: Linea[]; asfalto: Linea[]; verde: Linea[];
  viales?: Linea[];
  /** «verde» es césped artificial o pintura; «hierba», la segada junto a la pista donde el terreno de alrededor es otro (Zandvoort). */
  materiales?: Partial<Record<"tierra"|"grava"|"pavimento"|"verde"|"hierba",Linea[]>>;
  basePintura?: Linea[];
  desplazamientoBoxes?: number;
  // Distancias laterales [izq, der] en metros de las costuras inicial y final.
  uniones?: [Punto, Punto];
  // Repartir la cota entre tramos próximos con desnivel. Declararlo en toda la vuelta.
  relieveSuave?: boolean;
  /** Afina la malla de alturas donde dos tramos próximos van a distinta cota (horquilla de Mónaco). En toda la vuelta. */
  escalones?: boolean;
  /** La malla de relieve baja donde hay agua, para no tapar un río o un lago que llegue hasta la pista. */
  orilla?: boolean;
  // Área entre la calzada y las defensas, sin dibujar. Aleja árboles, torres y pantallas.
  zonaSegura?: Linea[];
  extras?: {p:Linea; color:number; h:number}[];
  defensas: {p:Linea; inicio?:number; fin?:number; acolchada?:boolean; hastaY?:number; recta?:boolean}[];
  bloques?: Linea; controles: Linea;
  pianos: {p?:Linea; lado?:number; desde?:number; hasta?:number; ancho:number; paso?:number; rampa?:number}[];
};
type Extremo = {
  x: number; y: number; z: number; rx: number; rz: number;
  ancho: number; izquierdo: number; derecho: number;
};


export function validarPerfil(datos: Perfil) {
  const [x,y,nx,ny,z]=datos.teselas;
  if (![x,y,nx,ny,z].every(Number.isInteger) || nx<1 || ny<1 || z<12 || z>19)
    throw Error("Teselas inválidas");
  if (!(datos.desde>=0 && datos.hasta>datos.desde)) throw Error("Intervalo inválido");
  function linea(p:Linea, min:number, nombre:string) {
    if (p.length<min) throw Error("Faltan puntos en "+nombre);
    for (let i=0;i<p.length;i++){
      const [x,y]=p[i];
      if (!Number.isFinite(x)||!Number.isFinite(y)) throw Error("Coordenadas inválidas en "+nombre);
      if (i && p[i-1][0]===x && p[i-1][1]===y) throw Error("Punto repetido en "+nombre);
      if (i>1 && (nombre==="izq" || nombre==="der")) {
        const [u,v]=p[i-1], [a,b]=p[i-2];
        if ((u-a)*(x-u)+(v-b)*(y-v)<0) throw Error("Retroceso en "+nombre+" junto a "+p[i-1]);
      }
    }
  }
  linea(datos.izq,2,"izq");
  linea(datos.der,2,"der");
  linea(datos.controles,0,"controles");
  if(datos.uniones && !(datos.uniones.length===2 && datos.uniones.every(([a,b])=>a<0 && b>0 && b-a<20)))
    throw Error("Uniones inválidas");
  if(datos.desplazamientoBoxes!==undefined && !(datos.desplazamientoBoxes>=1.9 && datos.desplazamientoBoxes<=3.6))
    throw Error("Desplazamiento de boxes fuera de rango");
  for(const p of [...datos.grava,...datos.asfalto,...datos.verde,...(datos.viales??[]),...(datos.basePintura??[]),...(datos.zonaSegura??[]),...(datos.extras??[]).map(e=>e.p),...Object.values(datos.materiales??{}).flat()])
    linea(p,3,"polígono");
  for(const d of datos.defensas) linea(d.p,2,"defensa");
  for(const k of datos.pianos){
    if (!(k.ancho>0 && (k.paso??2)>=.05)) throw Error("Dimensiones inválidas del piano");
    if(k.p) linea(k.p,2,"piano");
    else if (!(Math.abs(k.lado!)===1 && k.desde!>=0 && k.hasta!>k.desde! &&
        k.hasta!<=2*(k.lado===1?datos.der:datos.izq).length+3)) throw Error("Índices inválidos del piano");
  }
}

const entre = (p: Punto, q: Punto, t: number): Punto => [p[0] + t*(q[0]-p[0]), p[1] + t*(q[1]-p[1])];
function redondear(linea: Punto[]): Punto[] {
  const salida = [linea[0]];
  for (let i=1;i<linea.length;i++) {
    salida.push(entre(linea[i-1],linea[i],.2),entre(linea[i-1],linea[i],.8));
  }
  return [...salida,linea[linea.length-1]];
}
// Los índices fraccionarios permiten terminar el piano entre dos secciones.
function recortar(linea: Punto[], desde: number, hasta: number) {
  const punto = (i: number) => entre(linea[Math.floor(i)],linea[Math.ceil(i)],i%1);
  return [punto(desde), ...linea.slice(Math.floor(desde)+1, Math.ceil(hasta)), punto(hasta)];
}

export function crearTramo(datos: Perfil) {
  validarPerfil(datos);
  const geo=proyeccion(datos);
  const superficies=[...datos.grava,...datos.asfalto,...datos.verde,...(datos.viales??[]),...(datos.basePintura??[]),...Object.values(datos.materiales??{}).flat(),
    ...(datos.extras??[]).map(e=>e.p),[...datos.izq,...datos.der.slice().reverse()]];
  // El generador de vegetación solo conoce las escapatorias procedurales.
  const caja=(p:Linea)=>{
    const u=p.map(a=>a[0]),v=p.map(a=>a[1]);
    return [Math.min(...u),Math.max(...u),Math.min(...v),Math.max(...v)];
  };
  const limites=superficies.map(caja);
  const zonas=datos.zonaSegura??[],limitesZona=zonas.map(caja);
  const pianos=datos.pianos.flatMap(k=>{
    let linea=k.p;
    if(!linea){
      // En Rettifilo se indica un intervalo del borde, no el centro del piano. Al medir aún
      // faltan las costuras de los dos extremos (dos secciones por extremo al redondear).
      const borde=redondear((k.lado===1?datos.der:datos.izq) as Punto[]);
      const desde=Math.max(0,k.desde!-2), hasta=Math.min(borde.length-1,k.hasta!-2);
      if(hasta<=desde)return [];
      linea=recortar(borde,desde,hasta);
    }
    const radio=k.ancho/((k.p?2:1)*geo.m);
    return linea.slice(1).map(([x,y],i)=>{
      const [a,b]=linea[i];
      return {a,b,dx:x-a,dy:y-b,radio};
    });
  });
  // Caja de todo lo anterior: casi siempre se pregunta por puntos que están lejos de este tramo.
  const alcance=[...limites,...pianos.map(({a,b,dx,dy,radio})=>
    [Math.min(a,a+dx)-radio,Math.max(a,a+dx)+radio,Math.min(b,b+dy)-radio,Math.max(b,b+dy)+radio])]
    .reduce((t,c)=>[Math.min(t[0],c[0]),Math.max(t[1],c[1]),Math.min(t[2],c[2]),Math.max(t[3],c[3])],[Infinity,-Infinity,Infinity,-Infinity]);
  function enPiano(u:number,v:number,r:number) {
    for(const {a,b,dx,dy,radio} of pianos){
      const f=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1)));
      if((u-a-f*dx)**2+(v-b-f*dy)**2<(radio+r)**2)return true;
    }
    return false;
  }
  function hayPiano(x:number,z:number) {
    const [u,v]=geo.pixel([x,-z]);
    return enPiano(u,v,0);
  }
  function sinArboles(x:number,z:number,margen=0) {
    const [u,v]=geo.pixel([x,-z]);
    const r=margen/geo.m;
    if(u<alcance[0]-r||u>alcance[1]+r||v<alcance[2]-r||v>alcance[3]+r)return false;
    return enPiano(u,v,r)||dentroDe(superficies,limites,u,v,r);
  }
  // Zona entre la pista y la barrera, aunque sea césped.
  function protegido(x:number,z:number,margen=0) {
    const [u,v]=geo.pixel([x,-z]);
    return dentroDe(zonas,limitesZona,u,v,margen/geo.m);
  }
  const calzada=superficies.slice(-1),limitesCalzada=limites.slice(-1);
  function enCalzada(x:number,z:number,margen=0) {
    const [u,v]=geo.pixel([x,-z]);
    return dentroDe(calzada,limitesCalzada,u,v,margen/geo.m);
  }
  // Los contornos tienen miles de lados (el de la calzada da la vuelta entera) y se consultan cientos de miles de veces.
  // Cada franja horizontal guarda los lados que la tocan, así que cada consulta mira unos pocos.
  const indices=new Map<Linea,{alto:number;bandas:number[][]}>();
  function franjas(p:Linea,y0:number,y1:number) {
    let x=indices.get(p);
    if(!x){
      const n=Math.max(1,Math.min(2048,p.length>>2)),alto=(y1-y0)/n||1,bandas:number[][]=Array.from({length:n},()=>[]);
      const banda=(w:number)=>Math.max(0,Math.min(n-1,Math.floor((w-y0)/alto)));
      p.forEach(([,d],i)=>{
        const b=p[i?i-1:p.length-1][1];
        for(let k=banda(Math.min(b,d)),fin=banda(Math.max(b,d));k<=fin;k++)bandas[k].push(i);
      });
      indices.set(p,x={alto,bandas});
    }
    return x;
  }
  function dentroDe(poligonos:Linea[],cajas:number[][],u:number,v:number,r:number) {
    return poligonos.some((p,k)=>{
      const [x0,x1,y0,y1]=cajas[k];
      if(u<x0-r||u>x1+r||v<y0-r||v>y1+r)return false;
      const {alto,bandas}=franjas(p,y0,y1),banda=(w:number)=>Math.max(0,Math.min(bandas.length-1,Math.floor((w-y0)/alto)));
      // cerca de un lado: solo pueden estarlo los de las franjas que toca el margen
      if(r>0)for(let k=banda(v-r),fin=banda(v+r);k<=fin;k++)for(const i of bandas[k]){
        const [a,b]=p[i?i-1:p.length-1],[c,d]=p[i],dx=c-a,dy=d-b;
        const f=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1)));
        if((u-a-f*dx)**2+(v-b-f*dy)**2<r*r)return true;
      }
      let dentro=false;
      if(v>=y0&&v<=y1)for(const i of bandas[banda(v)]){
        const [a,b]=p[i?i-1:p.length-1],[c,d]=p[i];
        if ((b>v)!==(d>v) && u<a+(c-a)*(v-b)/(d-b)) dentro=!dentro;
      }
      return dentro;
    });
  }
  const vallado=datos.defensas.map(d=>d.p.map(([x,y])=>geo.metros([x,y])));
  const lineas=[datos.izq,datos.der].map(l=>l.map(([x,y])=>geo.metros([x,y])));
  const porPasos = montar.bind(null, datos);
  return {
    ...datos, vallado, lineas, sinArboles, protegido, enCalzada, hayPiano,
    montar: (...args: Parameters<typeof porPasos>) => completar(porPasos(...args)),
    montarPorPasos: porPasos,
  };
}

/** Cuánta luz de los focos recoge cada capa de noche: lo mismo que su equivalente del circuito normal (`shaders.ts`). */
const LUZ_FOCOS: Record<string, number> = { pista: .55, parrilla: .55, escapatorias: .42, pintura: .42, pianos: .32 };
// Mantener un programa compartido para las capas con la misma iluminación.
const ACABADO_LOCAL: Record<string, number> = {
  pianos: 1, grava: 2, hierba: 3, terreno: 3, tierra: 4, barreras: 5, vallas: 6,
};
const luzFocos = (capa: string) => (LUZ_FOCOS[capa] ?? .2).toFixed(2);

function* montar(datos: Perfil, THREE: any, agregar: (objeto: any) => void, cx: number, cy: number,
  a: Extremo, b: Extremo, texturas: Record<string, {value: unknown}>,
  // terreno: cota del césped si es otra, por debajo de un tramo en paso superior.
  relieve?: ReturnType<typeof relieveComun>&{terreno?:(x:number,y:number)=>number}, suelo?: Punto[][],
  acabado?: {paleta:number[];anuncios:unknown; murosLisos?:boolean; longitud:number; salida?:number; muestra:(s:number)=>Extremo&{centro:number}},
  // intensidad de los focos del circuito, que sube de noche
  focos: {value: number} = { value: 0 }) {
  const geo = proyeccion(datos);
  const convertir = (p: Linea) => p.map(([x,y])=>geo.metros([x,y]));
  const borde = (e: Extremo, d: number): Punto => [e.x+e.rx*d, -e.z-e.rz*d];
  const inicio = borde(a, 0), fin = borde(b, 0);
  // Plano local entre las dos costuras. Todas las capas comparten pendiente.
  const dx=fin[0]-inicio[0], dy=fin[1]-inicio[1];
  let cota=relieve?.terreno??relieve?.altura;
  const altura = (p: Punto) => cota ? cota(...p) : a.y + (b.y - a.y) *
    ((p[0]-inicio[0])*dx+(p[1]-inicio[1])*dy)/(dx*dx+dy*dy || 1);
  const distancia = (p: Punto, q: Punto) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  const blanco = 0xf4f3e8, rojo = 0xd4222a, verde = 0x00875c;

  // Una geometría por capa, incluidos los bloques y los postes.
  let posiciones: number[] = [], colores: number[] = [];
  // Una vuelta tiene cientos de miles de vértices y casi todos repiten uno de los puntos anteriores (las dos caras de
  // un bloque, sus laterales): se guardan las últimas cotas y los colores ya convertidos.
  const RECIENTES = 8, rx = new Float64Array(RECIENTES).fill(NaN), ry = new Float64Array(RECIENTES), rh = new Float64Array(RECIENTES);
  let ri = 0;
  function alturaReciente(p: Punto) {
    const px = p[0], py = p[1];
    for (let i=0;i<RECIENTES;i++) if (rx[i]===px && ry[i]===py) return rh[i];
    ri = (ri+1)&(RECIENTES-1);
    rx[ri] = px; ry[ri] = py;
    return rh[ri] = altura(p);
  }
  const conversiones = new Map<number, {r:number;g:number;b:number}>();
  let lastCol = -1, lastR = 0, lastG = 0, lastB = 0;
  function vertice(p: Punto, h: number, color: number) {
    posiciones.push(p[0], alturaReciente(p)+h, -p[1]);
    if (color !== lastCol) {
      let c = conversiones.get(color);
      if (!c) conversiones.set(color, c = new THREE.Color(color) as {r:number;g:number;b:number});
      lastCol = color; lastR = c.r; lastG = c.g; lastB = c.b;
    }
    colores.push(lastR, lastG, lastB);
  }
  function cerrar(capa: string, textura = "asfalto", escala = 3, intensidad = .24) {
    if (!posiciones.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .94 });
    // Los mapas de detalle del juego empaquetan la luminosidad en el canal rojo.
    m.onBeforeCompile = (shader: any) => {
      shader.uniforms.detalle = texturas[textura];
      shader.uniforms.tipoLocal = { value: ACABADO_LOCAL[capa] ?? 0 };
      shader.uniforms.uFlood = focos;
      shader.uniforms.grano = { value: new THREE.Vector2(escala, intensidad) };
      shader.vertexShader = "varying vec2 plano; uniform float tipoLocal;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n plano = position.xz; if (tipoLocal >= 5.0 && abs(normal.y) < 0.6) plano = vec2(dot(position.xz, vec2(-normal.z, normal.x)), position.y);");
      shader.fragmentShader = "varying vec2 plano; uniform sampler2D detalle; uniform float tipoLocal; uniform vec2 grano; uniform float uFlood;\n" +
        shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
          vec2 uvLocal = plano / grano.x;
          vec3 muestraLocal = texture2D(detalle, uvLocal).rgb;
          float fino = muestraLocal.r;
          float cercaLocal = 1.0 - smoothstep(.028, .22, length(fwidth(plano)));
          float medio = texture2D(detalle, mat2(.8,.6,-.6,.8)*uvLocal*.24).r;
          float amplio = texture2D(detalle, uvLocal*.067).r;
          diffuseColor.rgb *= max(.35, 1. + grano.y * (fino + .75*medio + .55*amplio - 1.15));
          if (tipoLocal == 1.0) {
            float desgaste = smoothstep(.57, .78, fino + .35 * (medio - .5)) * cercaLocal;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .17, .15), .76 * desgaste);
          } else if (tipoLocal == 2.0) {
            diffuseColor.rgb *= 1. + cercaLocal * (.32 * (smoothstep(.54,.78,fino) - .25) + .065 * sin(plano.x * 17. + plano.y * 12. + medio));
          } else if (tipoLocal == 3.0) {
            float ralo = smoothstep(.54, .78, medio + .32 * (fino - .5));
            diffuseColor.rgb *= mix(vec3(1.), vec3(1.38,.92,.72), cercaLocal * ralo);
          } else if (tipoLocal == 4.0) {
            diffuseColor.rgb *= 1. + .09 * cercaLocal * sin(dot(plano, vec2(3.1,11.6)) + 6. * medio);
          } else if (tipoLocal >= 5.0) {
            float roce = smoothstep(.58,.8, medio + .32 * (fino - .5));
            diffuseColor.rgb *= 1. - cercaLocal * roce * (tipoLocal == 5.0 ? .31 : .16);
          }
        `).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          if (tipoLocal > 0. && tipoLocal < 5.) {
            vec2 relieveLocal = (muestraLocal.gb - .5) * cercaLocal * (tipoLocal == 1. ? .62 : .95);
            normal = normalize(normal + mat3(viewMatrix) * vec3(relieveLocal.x, 0., relieveLocal.y));
          }
        `).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uFlood * ${luzFocos(capa)};`);
    };
    m.customProgramCacheKey = () => "tramo" + luzFocos(capa);
    const objeto = new THREE.Mesh(g, m);
    objeto.receiveShadow = true;
    objeto.castShadow = capa === "barreras" || capa === "vallas";
    objeto.userData = { editorLayer: capa, tramoLocal: true };
    agregar(objeto);
    posiciones = []; colores = [];
  }
  function superficie(p: Punto[], color: number, h: number) {
    const caras = THREE.ShapeUtils.triangulateShape(p.map(([x,y]) => new THREE.Vector2(x,y)), []);
    for (const cara of caras) {
      if(!relieve) { for(const i of cara) vertice(p[i], h, color); continue }
      relieve.dividir(cara.map((i:number)=>[...p[i],h]),0,poligono=>{
        for(let j=2;j<poligono.length;j++)for(const i of [0,j-1,j])
          vertice([poligono[i][0],poligono[i][1]],h,color);
      });
    }
  }
  function lateral(p: Punto, q: Punto, base: number, techo: number, c: number) {
    vertice(p,base,c); vertice(q,base,c); vertice(p,techo,c);
    vertice(q,base,c); vertice(q,techo,c); vertice(p,techo,c);
  }
  function bloque(esquinas: Punto[], h: number, c: number, base = h) {
    for (const i of [0,1,2,0,2,3]) vertice(esquinas[i],h,c);
    if (base < h) for (let i=0;i<4;i++) lateral(esquinas[i],esquinas[(i+1)%4],base,h,c);
  }
  function normal(p: Punto, q: Punto, ancho: number): Punto {
    const k = ancho / (2 * distancia(p,q));
    return [(p[1]-q[1])*k, (q[0]-p[0])*k];
  }
  function banda(p: Punto, q: Punto, ancho: number, h: number, c: number, base = h) {
    const [dx,dy] = normal(p,q,ancho);
    bloque([[p[0]-dx,p[1]-dy],[q[0]-dx,q[1]-dy],[q[0]+dx,q[1]+dy],[p[0]+dx,p[1]+dy]],h,c,base);
  }
  function recorrer(linea: Punto[], paso: number, dibujar: (p: Punto,q: Punto,i: number)=>void) {
    if (!(paso>0)) throw Error("El paso debe ser positivo");
    let s = 0;
    for (let j=1;j<linea.length;j++) {
      const p = linea[j-1], q = linea[j], largo = distancia(p,q);
      for (let d=0;d<largo;) {
        const i = Math.floor((s+d+1e-7)/paso);
        const sig = Math.min(largo,(i+1)*paso-s);
        dibujar(entre(p,q,d/largo),entre(p,q,sig/largo),i);
        d = sig;
      }
      s += largo;
    }
  }
  // Distancias laterales a las dos líneas en metros. Las dos mallas vecinas
  // comparten la misma sección, aunque el eje de simulación esté descentrado.
  const uniones: Record<number,Punto> = datos.id==="monza" ? {
    0:[-7.3,5.9], 330:[-7.5,5], 1551:[-3.8,6], 2685:[-2.85,7],
    2313:[-3.6,6.6], 3030:[-6.8,4.7], 3420:[-6.1,3.5],
    3831:[-6.1,3.4], 4221:[-2.15,8.65], 5010:[-2.1,8.05],
    5250:[-7.5,4.3], 5460:[-8.9,3.6], 5790:[-7.3,5.9]
  } : {};
  const inicioAncho=datos.uniones?.[0]??uniones[datos.desde]??[-a.ancho,a.ancho];
  const finAncho=datos.uniones?.[1]??uniones[datos.hasta]??[-b.ancho,b.ancho];
  const izq = redondear([borde(a,inicioAncho[0]),...convertir(datos.izq),borde(b,finAncho[0])]);
  const der = redondear([borde(a,inicioAncho[1]),...convertir(datos.der),borde(b,finAncho[1])]);
  const enlace = (e:Extremo, lado:number) => borde(e,lado<0 ? -e.izquierdo : e.derecho);
  const defensas = datos.defensas.map(d=>{
    const linea = convertir(d.p);
    if (d.inicio) linea.unshift(enlace(a,d.inicio));
    if (d.fin) linea.push(enlace(b,d.fin));
    return d.recta ? linea : redondear(linea);
  });
  const base = convertir(datos.terreno ?? []);
  const terreno = base.length ? [borde(a,-32),base[0],borde(b,-28),borde(b,40),...base.slice(1),borde(a,38)]
    : [borde(a,-60),borde(b,-60),borde(b,80),borde(a,80)];
  if(suelo){
    for (let k = 0; k < suelo.length; k++) {
      if (k % 128 === 0) yield;
      for (const i of [0,1,2,0,2,3]) vertice(suelo[k][i],-.035,0x3e7133);
    }
  } else {
    superficie(terreno,0x3e7133,0);
    for (let i=0;i<terreno.length;i++) lateral(terreno[i],terreno[(i+1)%terreno.length],-4,0,0x596c35);
  }
  cerrar("terreno","hierba",3.5,1.15);
  yield;
  cota=relieve?.altura;
  rx.fill(NaN); // las cotas guardadas eran del terreno


  for (const p of datos.grava) superficie(convertir(p),0xbfab8a,.012);
  for (const p of datos.materiales?.grava??[]) superficie(convertir(p),0xbfab8a,.014);
  cerrar("grava","grava",1.9,1.14);
  for (const p of datos.materiales?.hierba??[]) superficie(convertir(p),0x707a4c,.011);
  cerrar("hierba","hierba",3.5,.9);
  for (const p of datos.materiales?.tierra??[]) superficie(convertir(p),0xaf9472,.021);
  cerrar("tierra","grava",2.5,.76);
  for (const p of datos.basePintura??[]) superficie(convertir(p),0x505755,.016);
  for (const p of datos.asfalto) superficie(convertir(p),0x505755,.017);
  for (const p of datos.materiales?.pavimento??[]) superficie(convertir(p),0x777976,.018);
  for (const p of datos.viales??[]) superficie(convertir(p),0x777976,.019);
  for (const p of datos.verde) superficie(convertir(p),0x277c63,.023);
  for (const p of datos.materiales?.verde??[]) superficie(convertir(p),0x277c63,.024);
  for (const e of datos.extras ?? []) superficie(convertir(e.p),e.color,e.h);
  cerrar("escapatorias");
  yield;
  superficie([...izq,...der.slice().reverse()],0x41444a,.03);
  cerrar("pista","asfalto",2.7,.32);
  yield;
  for (const linea of [izq,der]) recorrer(linea,relieve?1.5:1000,(p,q)=>banda(p,q,.17,.047,blanco));
  cerrar("pintura");
  yield;

  // Compartir la sección de cada unión evita que queden cuñas entre bloques.
  function piano(linea: Punto[], ancho: number, paso: number, rampa: number) {
    const puntos = [linea[0]], paleta: number[] = [];
    recorrer(linea,paso,(_,q,i)=>{
      puntos.push(q);
      const colores=acabado?.paleta.length?acabado.paleta:[verde,blanco,rojo,blanco];
      paleta.push(colores[i%colores.length]);
    });
    const secciones = puntos.map((p,i): [Punto,Punto] => {
      const [dx,dy] = normal(puntos[Math.max(0,i-1)],puntos[Math.min(i+1,puntos.length-1)],ancho);
      // Estrechar el extremo exterior sin separar el piano de la línea blanca.
      const factor = rampa ? Math.max(.06, Math.min(1, distancia(p,puntos[0])/rampa,
        distancia(p,puntos[puntos.length-1])/rampa)) : 1;
      return [[p[0]-(2*factor-1)*dx,p[1]-(2*factor-1)*dy],[p[0]+dx,p[1]+dy]];
    });
    paleta.forEach((c,i)=>{
      const [u,v] = secciones[i], [w,z] = secciones[i+1];
      bloque([u,w,z,v],.092,c,.02);
    });
  }
  // Desplazar hacia fuera la sección del piano desde el borde de la calzada.
  function pianoDeBorde(linea: Punto[], desde: number, hasta: number, lado: 1|-1, ancho: number, paso: number, rampa = 0) {
    const centros = linea.map((p,i): Punto => {
      const [dx,dy] = normal(linea[Math.max(0,i-1)],linea[Math.min(i+1,linea.length-1)],ancho);
      return [p[0]+lado*dx,p[1]+lado*dy];
    });
    piano(recortar(centros,desde,hasta),ancho,paso,rampa);
  }

  for (const k of datos.pianos) {
    if (k.p) piano(redondear(convertir(k.p)),k.ancho,k.paso??2,k.rampa??0);
    else pianoDeBorde(k.lado===1?der:izq,k.desde!,k.hasta!,k.lado===1?-1:1,k.ancho,k.paso??2,k.rampa);
  }
  cerrar("pianos");
  yield;

  for (const [indice,linea] of defensas.entries()) {
    const d = datos.defensas[indice];
    recorrer(linea,2.1,(p,q,i)=>{
      if (d.acolchada && (d.hastaY===undefined || geo.pixel(p)[1]>d.hastaY))
        banda(p,q,1.15,1.1,Math.floor(i/3)%2 ? 0x284839 : 0x355e45,-.18);
      else if (acabado?.murosLisos) banda(p,q,.38,1.12,0xb4b7b8,-.18);
      else {
        banda(p,q,.38,1.02,0x929996,-.15);
        for (const h of [.32,.61,.90]) banda(p,q,.44,h,0xc3c9c6,h-.1);
      }
    });
  }
  // Bloques de la vía de escape escalonados, independientes de las defensas exteriores.
  for (const [j,[x,y]] of convertir(datos.bloques ?? []).entries()) {
    const lado = j%2 ? -1 : 1;
    for (let i=0;i<5;i++) banda([x+lado*i*1.1,y],[x+lado*(i+1)*1.1,y],.65,.78,i%2?rojo:blanco,.018);
  }
  cerrar("barreras");
  yield;
  for (const linea of defensas) {
    recorrer(linea,4,(p,q)=>{
      banda(p,[p[0]+.1,p[1]],.1,3.55,0x525b60,.9);
      for (const h of [1.6,2.3,3,3.55]) lateral(p,q,h-.035,h,0x676f73);
    });
  }
  cerrar("vallas");
  yield;
  if(acabado){
    // Marcas de la misma parrilla escalonada que usa el asfalto procedural.
    const punto=(s:number,l:number)=>{const e=acabado.muestra(s);return borde(e,e.centro+l)};
    for(let i=0;i<22;i++){
      const s=(acabado.longitud+(acabado.salida??0)-9-i*8)%acabado.longitud;
      if(s<datos.desde||s>=datos.hasta)continue;
      const l=(i%2?-1:1)*.43*acabado.muestra(s).ancho;
      banda(punto(s,l-1.36),punto(s,l+1.36),.12,.052,blanco);
      for(const v of [l-1.31,l+1.31])banda(punto(s,v),punto(s-1.65,v),.09,.052,blanco);
      banda(punto(s-1.28,l-.68),punto(s-1.28,l+.68),.08,.052,0xffc42a);
    }
    // Donde la salida no está en la meta, su línea blanca de lado a lado.
    const sal=acabado.salida??0,media=acabado.muestra(sal).ancho-.15;
    if(sal>0&&sal>=datos.desde&&sal<datos.hasta)banda(punto(sal,-media),punto(sal,media),.3,.052,blanco);
    if(datos.desde===0)for(let i=0;i<16;i++)for(let j=0;j<2;j++){
      const l=(i-8)*.65,s=.65*j;
      superficie([punto(s,l),punto(s,l+.65),punto(s+.65,l+.65),punto(s+.65,l)],(i+j)%2?0x141414:blanco,.052);
    }
    cerrar("parrilla");
    // Colocar los paneles en la defensa reconstruida, sin cortar sus aperturas.
    const uv:number[]=[];
    const cartel=(celda:number,a:number,b:number)=>{
      const u=(x:number)=>(celda%8+.012+.976*Math.max(0,Math.min(1,x)))/8,v=(h:number)=>(1-Math.floor(celda/8)+h)/2;
      for(const [x,h] of [[a,.03],[b,.03],[a,.97],[b,.03],[b,.97],[a,.97]])uv.push(u(x),v(h));
    };
    if(acabado.murosLisos)defensas.forEach((linea,k)=>{
      // Muros forrados de publicidad, sin huecos: un cartel de 8 m en cada cara, la misma marca durante 48 m.
      const fondo=datos.defensas[k].acolchada?.59:.2;let largo=0;
      recorrer(linea,8,(p,q,i)=>{
        const [dx,dy]=normal(p,q,2*fondo),celda=(Math.floor(datos.desde/100)+k*5+Math.floor(i/6))%16;
        for(const g of [1,-1]){
          lateral([p[0]+g*dx,p[1]+g*dy],[q[0]+g*dx,q[1]+g*dy],.1,1.08,blanco);
          cartel(celda,largo/8-i,(largo+distancia(p,q))/8-i);
        }
        largo+=distancia(p,q);
      });
    }); else defensas.forEach((linea,k)=>{
      let largo=0;
      recorrer(linea,5,(p,q,i)=>{
        const fin=largo+distancia(p,q);
        if(i%13<9){
          const celda=(Math.floor(datos.desde/100)+k*5+Math.floor(i/13))%16;
          lateral(p,q,1.14,2.25,blanco);
          cartel(celda,largo/5-i,fin/5-i);
        }
        largo=fin;
      });
    });
    if(posiciones.length){
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(posiciones,3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      g.computeVertexNormals();
      const o=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:acabado.anuncios,side:THREE.DoubleSide}));
      // Leer cada celda del atlas también desde el reverso de la defensa.
      o.material.onBeforeCompile=(shader:{fragmentShader:string;uniforms:Record<string,unknown>})=>{
        shader.uniforms.uFlood=focos;
        shader.fragmentShader="uniform float uFlood;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
          vec2 uvPanel = vMapUv;
          if (!gl_FrontFacing) uvPanel.x = (2.0 * floor(uvPanel.x * 8.0) + 1.0) / 8.0 - uvPanel.x;
          diffuseColor *= texture2D(map, uvPanel);
        `).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uFlood * ${luzFocos("anuncios")};`);
      };
      o.userData={editorLayer:"anuncios",tramoLocal:true};
      agregar(o);
    }
  }
}


