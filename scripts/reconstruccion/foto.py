"""Descarga la ortofoto de un tramo o comprueba qué fuente tiene cada circuito.

Uso: python -B scripts/reconstruccion/foto.py TRAMO         foto.png del tramo
     python -B scripts/reconstruccion/foto.py --fuentes [ID...]
--fuentes pide una tesela del centro de cada circuito y dice si responde. Las
fuentes están en fuentes.json; sin entrada propia se usa Esri. En la url valen
{z} {x} {y}, o {caja} (EPSG:3857) {ancho} {alto} si el servicio no tiene teselas.
Con "cog" en vez de "url" se lee la ventana de un GeoTIFF remoto (necesita
rasterio), y "niveles" [negro, blanco] estira el contraste.
"parches" tapa las nubes con otra fuente de teselas (Silverstone): "zona" es un polígono en
píxeles globales de zoom 19, "mueve" lo que hay que desplazarla para que case con la foto
principal, en esos mismos píxeles, y "color" [ganancia, suma] por canal.
"rectifica" es un fichero con lo que se aparta la foto de su sitio: una rejilla en píxeles
globales de zoom 19 (x0, y0, paso) con el desplazamiento "dx" de cada nudo y un "dy" común o también por nudo. Un
satélite que mira de lado estira las laderas si la fuente las corrigió con un relieve poco fino
(Interlagos, hasta 3,5 m), y ningún encaje lo arregla.
"""
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen
import io,json,math,os,re,sys
from PIL import Image,ImageDraw,ImageFilter

MUNDO=20037508.342789244
leer=lambda p:json.loads(Path(p).read_text(encoding="utf-8-sig"))
FUENTES=leer("scripts/reconstruccion/fuentes.json")
fuente=lambda id:FUENTES.get(id,{}).get("foto",FUENTES["esri"]["foto"])

def ventana(f,caja,ancho,alto):
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN","EMPTY_DIR")
    import numpy as np,rasterio
    from rasterio.vrt import WarpedVRT
    from rasterio.transform import from_bounds
    from rasterio.enums import Resampling
    with rasterio.open("/vsicurl/"+f["cog"]) as d,WarpedVRT(d,crs="EPSG:3857",transform=from_bounds(*caja,ancho,alto),
            width=ancho,height=alto,resampling=Resampling.bilinear) as v:a=v.read([1,2,3]).transpose(1,2,0)
    n,b=f.get("niveles",[0,255])
    return Image.fromarray(np.clip((a.astype(float)-n)*255/(b-n),0,255).astype(np.uint8))

def bloque(f,z,x,y,a=1,b=1):
    """Mosaico de a × b teselas. Por encima de zoomMax se amplía la última que hay."""
    lado=2*MUNDO/2**z;caja=(lado*x-MUNDO,MUNDO-lado*(y+b),lado*(x+a)-MUNDO,MUNDO-lado*y)
    if "cog" in f:return ventana(f,caja,256*a,256*b)
    if "rectifica" in f:return rectificar(f,z,x,y,a,b)
    k=2**max(0,z-f.get("zoomMax",z));z0=z-int(math.log2(k))
    if "{caja}" not in f["url"] and (a,b)!=(1,1):raise ValueError("Las teselas se piden de una en una")
    # «margen»: píxeles de más por la izquierda que se piden y se recortan, para quitar la marca que algunos WMS
    # escriben en el borde de cada imagen (Mugello). Solo vale con {caja}.
    m=f.get("margen",0) if "{caja}" in f["url"] else 0;pide=(caja[0]-m*lado/256,*caja[1:])
    url=f["url"].format(z=z0,x=x//k,y=y//k,caja=",".join("%.4f"%v for v in pide),ancho=256*a+m,alto=256*b)
    with urlopen(url,timeout=60) as r:im=Image.open(io.BytesIO(r.read())).convert("RGB")
    if m:im=im.crop((m,0,*im.size))
    if im.size!=(256*a,256*b):raise ValueError(url)
    if k>1:
        n=256/k;u,v=(x%k)*n,(y%k)*n;im=im.resize((256,256),Image.Resampling.BICUBIC,(u,v,u+n,v+n))
    for p in f.get("parches",[]):im=parchear(im,p,z,x,y)
    return im

@lru_cache(4)
def rejilla(ruta):
    import numpy as np
    r=leer(ruta);return r["x0"],r["y0"],r["paso"],np.array(r["dx"]),np.array(r["dy"])

@lru_cache(400)
def original(clave,z,x,y):return bloque(json.loads(clave),z,x,y)

def rectificar(f,z,x,y,a,b):
    import numpy as np
    from scipy import ndimage as nd
    x0,y0,paso,dx,dy=rejilla(f["rectifica"]);e=2.0**(z-19);w,h=256*a,256*b;Y,X=np.mgrid[0:h,0:w]
    # Píxel de la foto que corresponde a cada punto del terreno.
    q=[((Y+256*y+.5)/e-y0)/paso,((X+256*x+.5)/e-x0)/paso];U=X+nd.map_coordinates(dx,q,order=1,mode="nearest")*e
    V=Y+(nd.map_coordinates(dy,q,order=1,mode="nearest") if dy.ndim else dy)*e
    i0,i1,j0,j1=(int(np.floor(v/256)) for v in (U.min()-1,U.max()+2,V.min()-1,V.max()+2));clave=json.dumps({c:v for c,v in f.items() if c!="rectifica"},sort_keys=True)
    todo=Image.new("RGB",(256*(i1-i0+1),256*(j1-j0+1)))
    for i in range(i0,i1+1):
        for j in range(j0,j1+1):todo.paste(original(clave,z,x+i,y+j),(256*(i-i0),256*(j-j0)))
    p=[V-256*j0,U-256*i0];return Image.fromarray(np.stack([nd.map_coordinates(np.asarray(c,np.float32),p,order=1) for c in todo.split()],-1).round().astype(np.uint8))

def parchear(im,p,z,x,y):
    e=2.0**(z-19);w,h=im.size;zona=[(a*e-256*x,b*e-256*y) for a,b in p["zona"]]
    m=Image.new("L",(w+16,h+16));ImageDraw.Draw(m).polygon([(a+8,b+8) for a,b in zona],fill=255)
    m=m.filter(ImageFilter.GaussianBlur(3)).crop((8,8,w+8,h+8))
    if not m.getextrema()[1]:return im
    # La fuente desplazada cae entre teselas: se monta el recuadro que hace falta.
    u,v=round(256*x-p["mueve"][0]*e),round(256*y-p["mueve"][1]*e);i,j=u//256,v//256;otra=Image.new("RGB",(w+256,h+256))
    for a in range(w//256+1):
        for b in range(h//256+1):otra.paste(bloque({c:q for c,q in p.items() if c in("url","zoomMax")},z,i+a,j+b),(256*a,256*b))
    otra=otra.crop((u-256*i,v-256*j,u-256*i+w,v-256*j+h))
    otra=Image.merge("RGB",[c.point([max(0,min(255,round(g*q+s))) for q in range(256)]) for c,(g,s) in zip(otra.split(),p.get("color",[[1,0]]*3))])
    im=im.copy();im.paste(otra,(0,0),m);return im

def descargar(n):
    d=leer(f"data/tramos/{n}.json");x,y,nx,ny,z=d["teselas"];f=fuente(d["id"])
    # Los servicios por recuadro van en bloques de 4 teselas para no saturarlos.
    paso=4 if "cog" in f or "{caja}" in f["url"] else 1
    def cargar(p):
        i,j=p;return bloque(f,z,x+i,y+j,min(paso,nx-i),min(paso,ny-j)),(256*i,256*j)
    foto=Image.new("RGB",(256*nx,256*ny))
    with ThreadPoolExecutor(4) as pool:
        for im,p in pool.map(cargar,[(i,j) for i in range(0,nx,paso) for j in range(0,ny,paso)]):foto.paste(im,p)
    ruta=Path("comparativas-locales")/n/"foto.png";ruta.parent.mkdir(parents=True,exist_ok=True)
    foto.save(ruta);print(ruta,f["nombre"],foto.size)

def comprobar(ids):
    texto=Path("src/ui/editor/datosCircuitosEditor.ts").read_text(encoding="utf8")
    geo={i:(float(a),float(o)) for i,a,o in re.findall(r"^\s+(\w+): \{ lat: ([-\d.]+), lon: ([-\d.]+)",texto,re.M)}
    def probar(id):
        a,o=geo[id];z=19;n=2**z;x=int((o+180)/360*n);y=int((1-math.asinh(math.tan(math.radians(a)))/math.pi)/2*n)
        try:
            c=bloque(fuente(id),z,x,y).getextrema();estado="bien" if max(b-a for a,b in c)>25 else "responde sin imagen"
        except Exception as e:estado="no accesible: "+str(e)[:60]
        return id,"hecho" if id=="monza" or Path(f"data/tramos/vueltas/{id}.json").exists() else "",fuente(id)["nombre"],estado,"alturas" if "alturas" in FUENTES.get(id,{}) else ""
    with ThreadPoolExecutor(4) as pool:
        for r in pool.map(probar,ids or sorted(geo)):print(*(q.ljust(k) for q,k in zip(r,(13,6,42,24,8))))

if __name__=="__main__":
    if len(sys.argv)<2:raise SystemExit(__doc__)
    if sys.argv[1]=="--fuentes":comprobar(sys.argv[2:])
    elif re.fullmatch("[a-z0-9-]+",sys.argv[1]):descargar(sys.argv[1])
    else:raise SystemExit(__doc__)
