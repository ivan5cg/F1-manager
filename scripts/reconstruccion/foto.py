"""Descarga la ortofoto de un tramo o comprueba qué fuente tiene cada circuito.

Uso: python -B scripts/reconstruccion/foto.py TRAMO         foto.png del tramo
     python -B scripts/reconstruccion/foto.py --fuentes [ID...]
--fuentes pide una tesela del centro de cada circuito y dice si responde. Las
fuentes están en fuentes.json; sin entrada propia se usa Esri. En la url valen
{z} {x} {y}, o {caja} (EPSG:3857) {ancho} {alto} si el servicio no tiene teselas.
Con "cog" en vez de "url" se lee la ventana de un GeoTIFF remoto (necesita
rasterio), y "niveles" [negro, blanco] estira el contraste.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen
import io,json,math,os,re,sys
from PIL import Image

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
    k=2**max(0,z-f.get("zoomMax",z));z0=z-int(math.log2(k))
    if "{caja}" not in f["url"] and (a,b)!=(1,1):raise ValueError("Las teselas se piden de una en una")
    url=f["url"].format(z=z0,x=x//k,y=y//k,caja=",".join("%.4f"%v for v in caja),ancho=256*a,alto=256*b)
    with urlopen(url,timeout=60) as r:im=Image.open(io.BytesIO(r.read())).convert("RGB")
    if im.size!=(256*a,256*b):raise ValueError(url)
    if k>1:
        n=256/k;u,v=(x%k)*n,(y%k)*n;im=im.resize((256,256),Image.Resampling.BICUBIC,(u,v,u+n,v+n))
    return im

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
