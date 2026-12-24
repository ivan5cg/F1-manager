// Se ejecuta en la comparativa local. La ortofoto y la planta comparten píxeles.
function medir(foto, caras, m, pareja, canales=false) {
  const lienzo=document.createElement("canvas");
  const w=lienzo.width=foto.width,h=lienzo.height=foto.height;
  const ctx=lienzo.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(foto,0,0);
  const imagen=ctx.getImageData(0,0,w,h), rgb=imagen.data;
  ctx.clearRect(0,0,w,h);
  const clases={"41444a":1,"505755":1,"777976":1,"bfab8a":2,"277c63":3};
  // Un canal por clase. El suavizado entre dos materiales no puede generar
  // una tercera clase. Se conserva el modo anterior para auditar informes.
  const paleta=["#000","#f00","#0f0","#00f","#000"];
  // El resto de materiales visibles se excluye, incluidos pianos y pintura.
  for(const [color,x,y,a,b,u,v] of caras){
    if(color==="3e7133"||color==="596c35")continue;
    ctx.fillStyle=ctx.strokeStyle=canales?paleta[clases[color]||4]:"rgb("+((clases[color]||4)*60)+",0,0)";
    ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);
    ctx.lineTo(u,v);ctx.closePath();ctx.fill();ctx.stroke();
  }
  const raster=ctx.getImageData(0,0,w,h).data;
  const modelo=new Uint8Array(w*h),zona=new Uint8Array(w*h);
  const radio=Math.round(5/m);
  for(let i=0;i<modelo.length;i++) {
    if(raster[4*i+3]>127){
      modelo[i]=canales?(raster[4*i]>127?1:raster[4*i+1]>127?2:raster[4*i+2]>127?3:4):Math.round(raster[4*i]/60);
    }
    if(modelo[i] && modelo[i]<4){
      const x=i%w;
      zona.fill(1,i-Math.min(x,radio),i+Math.min(w-x,radio+1));
    }
  }
  // Dilatar también en vertical sin propagar la propia dilatación.
  const margen=zona.slice();
  for(let y=1;y<=radio;y++)for(let i=y*w;i<zona.length;i++){
    margen[i]|=zona[i-y*w];margen[i-y*w]|=zona[i];
  }
  // En comparaciones A/B, misma zona y mismas exclusiones en ambas versiones.
  if(pareja){
    for(let i=0;i<modelo.length;i++){
      margen[i]|=pareja.margen[i];
      if(pareja.modelo[i]===4)modelo[i]=4;
    }
  }
  const conteos=["otros","asfalto","grava","verde"].map(()=>({comun:0,modelo:0,foto:0}));
  let evaluados=0,total=0;
  for(let i=0;i<modelo.length;i++){
    const j=i*4,a=modelo[i];
    if(!margen[i]||a===4)continue;
    total++;
    const r=rgb[j],g=rgb[j+1],b=rgb[j+2],l=(r+g+b)/3;
    if(l<40 || l>238)continue;
    const ref=l<150 && Math.max(r,g,b)-Math.min(r,g,b)<31 && b>=r-4 && b>=g-7 ? 1 :
      l>143 && r>=g-3 && g>=b && r-b>=6 && r-b<64 ? 2 :
      g-r>20 && b-r>12 && b>=g*.73 && b<g+10 ? 3 : 0;
    evaluados++;conteos[a].modelo++;conteos[ref].foto++;
    if(a===ref)conteos[a].comun++;
    if(!a&&!ref)continue;
    const tinte=a===ref?[5,225,192]:!a?[255,185,30]:[255,50,82];
    for(let k=0;k<3;k++)rgb[j+k]=.35*rgb[j+k]+.65*tinte[k];
  }
  ctx.putImageData(imagen,0,0);
  const datos={cobertura:total?evaluados/total:0};
  for(const [i,n] of ["otros","asfalto","grava","verde"].entries()){
    if(!i)continue;
    const c=conteos[i],union=c.foto+c.modelo-c.comun;
    datos[n]={...c,union,iou:union?c.comun/union:null,unionM2:union*m*m};
  }
  return {datos,lienzo,modelo,margen};
}
