// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";
import type { PrendaEquipo } from "./atuendos";

/** Un mapa pequeño por escudería compartido entre todas las tallas y prendas.
 * La mitad superior contiene los parches delanteros y la inferior la espalda. */
export function insignias(nombre: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  const texto = nombre.replace(/[_-]/g, " ").trim().toUpperCase();
  function rotulo(txt, x, y, tam, ancho, peso = 700) {
    ctx.font = `${peso} ${tam}px 'Titillium Web', 'Roboto Condensed', system-ui, sans-serif`;
    ctx.fillText(txt, x, y, ancho);
  }
  rotulo(texto, 376, 68, 28, 172, 700);
  rotulo("RACING", 376, 91, 15, 126, 400);
  ctx.save();
  ctx.translate(95, 40);
  ctx.transform(1, 0, -0.4, 1, 0, 0);
  for (let i = 0; i < 3; i++) ctx.fillRect(i * 24, 0, 17, 38);
  ctx.restore();
  rotulo("TEAM", 116, 102, 16, 104, 600);
  rotulo(texto, 256, 213, 66, 466, 700);
  rotulo("M O T O R S P O R T", 256, 244, 19, 360, 400);
  ctx.fillRect(32, 231, 96, 3);
  ctx.fillRect(384, 231, 96, 3);
  const tex = new T.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/** Proyección en pose de reposo sobre los vértices de tela. Los gráficos
 * acompañan el movimiento de los hombros y no requieren mallas superpuestas. */
export function decorarEquipo(
  mat: T.MeshStandardMaterial,
  prenda: PrendaEquipo,
  marca: T.Texture,
  principal: string,
  secundario: string,
) {
  const color = new T.Color(principal);
  const claro = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722 > 0.38;
  const contraste = new T.Color(claro ? 0x10151c : 0xf9fbff);
  const vivo = new T.Color(secundario);
  if (Math.abs(color.r - vivo.r) + Math.abs(color.g - vivo.g) + Math.abs(color.b - vivo.b) < 0.24) vivo.copy(contraste);
  mat.roughness = prenda === "chaqueta" ? 0.48 : 0.83;
  mat.metalness = 0;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMarca = { value: marca };
    shader.uniforms.uTinta = { value: contraste };
    shader.uniforms.uVivo = { value: vivo };
    shader.uniforms.uAbrigo = { value: prenda === "chaqueta" ? 2 : prenda === "sudadera" ? 1 : 0 };
    shader.vertexShader =
      "attribute float tela; varying vec4 vUniforme;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    vUniforme=vec4(position,tela);
   `,
      );
    shader.fragmentShader =
      "varying vec4 vUniforme; uniform sampler2D uMarca; uniform vec3 uTinta,uVivo; uniform float uAbrigo;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
     #include <map_fragment>
     vec3 p=vUniforme.xyz;
     float x=abs(p.x);
     bool frente=p.z>.034;
     float y=p.y;
     vec2 uv=vec2((frente?p.x:-p.x)/.302+.5,(y-1.301)/.136+.5);
     float marca=texture2D(uMarca,vec2(uv.x,clamp(uv.y,.01,.99)*.5+(frente?.5:0.))).a;
     float aa=clamp(fwidth(y),.001,.012);
     if(vUniforme.w>.5){
       vec3 base=diffuseColor.rgb;
       vec3 oscuro=vec3(.009,.014,.024);
       float hombro=y-1.25-.15*x;
       float lateral=x+.04*(1.15-y)-.141;
       if(uAbrigo>1.5){
         base=mix(base,oscuro,.79);
         if(hombro>0. || lateral>0.)base=diffuseColor.rgb;
       }else if(uAbrigo>.5){
         if(lateral>0. && hombro<0.)base=mix(base,oscuro,.72);
         if(y<1.12 && y>.94 && abs(x+.45*(1.12-y)-.131)<.005)base*=.36;
       }else{
         if(hombro>0.)base*=.78;
         if(x>.255)base=mix(base,oscuro,.66);
       }
       base=mix(base,uVivo,1.-smoothstep(.007,.007+aa,abs(hombro)));
       base=mix(base,uVivo,1.-smoothstep(.003,.003+aa,abs(lateral)));
       if(x>.25 && x<.268)base=uVivo;
       if(abs(hombro+.021)<.0025)base=uVivo;
       if(y>1.396-.018*min(1.,x/.13) && x>.145)base=mix(oscuro,base,.30);
       if(y<1.17 && x<.137)base*=.91+.085*cos(y*43.+sin(24.*x)*1.6);
       if(y<.94)base*=.69;
       if(frente && uAbrigo>1.5){
         if(x<.011)base=oscuro;
         if(x<.002)base=vec3(.32);
         if(x<.007 && y>1.316 && y<1.365)base=uVivo;
       }
       if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.)
         base=mix(base,uTinta,marca);
       diffuseColor.rgb=base;
     }
   `,
      );
  };
}
