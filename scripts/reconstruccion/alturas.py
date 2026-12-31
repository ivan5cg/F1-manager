"""Altura del suelo en una lista de puntos. La usa relieve-eje.ts.

Entrada (stdin): {"fuente": {...}, "puntos": [[lon, lat], ...]}. Salida: la lista de alturas en metros (null sin dato).
La fuente es una de fuentes.json («suelo» o «alturas») con "crs" y una de estas claves:
  "cog"       GeoTIFF remoto, del que solo se lee la ventana necesaria, o un .vrt del repositorio con sus teselas
  "ept"       nube de puntos en ese formato; solo se bajan los trozos por los que pasa la pista
  "url"       servicio que devuelve un GeoTIFF para el recuadro {0} a {3}
  "zip"       lista de ZIP con mallas ASCII (LIDAR de la Toscana) o GeoTIFF (Silverstone)
  "identify"  servicio de ArcGIS que da la altura de un punto (sin "crs")
"""
import io,json,sys,time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
from urllib.request import Request,urlopen
import numpy as np
from scipy import ndimage as nd

def remoto(cog):
    """Un .vrt local reparte la lectura entre sus teselas remotas."""
    return cog if cog.endswith(".vrt") else "/vsicurl/"+cog

def pedir(u):
    for k in range(4):
        try:return urlopen(Request(u,headers={"User-Agent":"muro-de-boxes/1.0"}),timeout=60).read()
        except Exception:
            if k==3:raise
            time.sleep(1+2*k)

def en_raster(d,x,y,ventana=True):
    from rasterio.windows import from_bounds
    m=3*max(d.res);w=from_bounds(x.min()-m,y.min()-m,x.max()+m,y.max()+m,d.transform).round_offsets().round_lengths()
    a=d.read(1,window=w).astype(float);q=d.window_transform(w)
    if d.nodata is not None:a[a==d.nodata]=np.nan
    a[np.abs(a)>9000]=np.nan
    return nd.map_coordinates(a,[(y-q.f)/q.e-.5,(x-q.c)/q.a-.5],order=1,mode="nearest")

def mosaico_zip(f,ruta):
    """GeoTIFF con las mallas ASCII o GeoTIFF de varios ZIP. Se guardan en comparativas-locales/lidar y se leen sin descomprimir."""
    import zipfile,rasterio
    from pathlib import Path
    from rasterio.merge import merge
    carpeta=Path("comparativas-locales/lidar");carpeta.mkdir(parents=True,exist_ok=True);mallas=[]
    for u in f["zip"]:
        z=carpeta/(u.rsplit("/",1)[1].removesuffix(".zip")+".zip")
        if not z.exists():z.write_bytes(pedir(u))
        asc=next(n for n in zipfile.ZipFile(z).namelist() if n.lower().endswith((".asc",".tif")))
        mallas.append(rasterio.open(f"/vsizip/{z.resolve().as_posix()}/{asc}"))
    a,q=merge(mallas,nodata=-9999)
    for m in mallas:m.close()
    with rasterio.open(ruta,"w",driver="GTiff",width=a.shape[2],height=a.shape[1],count=1,dtype="float32",crs=f["crs"],transform=q,nodata=-9999,compress="deflate") as o:o.write(a[0].astype("float32"),1)

def en_ept(f,x,y):
    """Mediana de los puntos de suelo a menos de 2 m de cada punto; 6 m si no hay bastantes (árbol o puente encima)."""
    import laspy
    from scipy.spatial import cKDTree
    b=json.loads(pedir(f["ept"]+"ept.json"))["bounds"];P=cKDTree(np.c_[x,y]);nodos=[];cola=["0-0-0-0"]
    def toca(k):
        d,i,j,_=map(int,k.split("-"));w=(b[3]-b[0])/2**d;c=[b[0]+(i+.5)*w,b[1]+(j+.5)*w]
        q=P.data;return bool(np.any((np.abs(q[:,0]-c[0])<w/2+6)&(np.abs(q[:,1]-c[1])<w/2+6)))
    def leer(k):
        q=laspy.read(io.BytesIO(pedir(f["ept"]+f"ept-data/{k}.laz")));p=np.c_[np.array(q.x),np.array(q.y),np.array(q.z)][np.isin(np.array(q.classification),f["clases"])]
        return p[P.query(p[:,:2],distance_upper_bound=6)[0]<6] if len(p) else np.empty((0,3))
    with ThreadPoolExecutor(12) as pool:
        while cola:
            r=[(k,v) for h in pool.map(lambda k:json.loads(pedir(f["ept"]+f"ept-hierarchy/{k}.json")),cola) for k,v in h.items() if toca(k)]
            cola=[k for k,v in r if v==-1];nodos+=[k for k,v in r if v>0]
        p=np.vstack(list(pool.map(leer,sorted(set(nodos)))))
    T=cKDTree(p[:,:2]);z=[]
    for q in P.data:
        i=T.query_ball_point(q,2);i=i if len(i)>4 else T.query_ball_point(q,6);z.append(np.median(p[i,2]) if i else np.nan)
    return np.array(z)

def rejilla_ept(f,caja,ruta,relleno=None):
    """GeoTIFF con la media de la cota de los puntos de suelo en cada celda, para peraltes.py y dtm.py.

    "caja" es (x0, x1, y0, y1) en el CRS de la fuente. Las celdas sin puntos toman la más próxima; con
    "relleno", solo hasta esa distancia en metros, y más lejos quedan sin dato (NaN).
    """
    import laspy,rasterio
    from rasterio.transform import from_origin
    x0,x1,y0,y1=caja;c=f.get("celda",1);W,H=int((x1-x0)/c)+1,int((y1-y0)/c)+1;n=np.zeros(W*H);suma=n.copy()
    b=json.loads(pedir(f["ept"]+"ept.json"))["bounds"];nodos=[];cola=["0-0-0-0"]
    def toca(k):
        d,x,y,_=map(int,k.split("-"));w=(b[3]-b[0])/2**d;return b[0]+x*w<x1 and b[0]+(x+1)*w>x0 and b[1]+y*w<y1 and b[1]+(y+1)*w>y0
    with ThreadPoolExecutor(16) as pool:
        while cola:
            r=[(k,v) for h in pool.map(lambda k:json.loads(pedir(f["ept"]+f"ept-hierarchy/{k}.json")),cola) for k,v in h.items() if toca(k)]
            cola=[k for k,v in r if v==-1];nodos+=[k for k,v in r if v>0]
        def leer_nodo(k):
            q=laspy.read(io.BytesIO(pedir(f["ept"]+f"ept-data/{k}.laz")));x,y,z=np.array(q.x),np.array(q.y),np.array(q.z)
            v=np.isin(np.array(q.classification),f["clases"])&(x>=x0)&(x<x1)&(y>y0)&(y<=y1);return ((y1-y[v])/c).astype(int)*W+((x[v]-x0)/c).astype(int),z[v]
        for i,z in pool.map(leer_nodo,sorted(set(nodos))):n+=np.bincount(i,minlength=W*H);suma+=np.bincount(i,z,W*H)
    if not n.any():raise RuntimeError("la nube de puntos no tiene suelo en la zona pedida")
    a=(suma/np.maximum(n,1)).reshape(H,W);dist,cerca=nd.distance_transform_edt((n==0).reshape(H,W),return_indices=True);a=a[tuple(cerca)]
    if relleno is not None:a[dist*c>relleno]=np.nan
    with rasterio.open(ruta,"w",driver="GTiff",width=W,height=H,count=1,dtype="float32",crs=f["crs"],transform=from_origin(x0,y1,c,c),nodata=np.nan,compress="deflate") as o:o.write(a.astype("float32"),1)

def en_punto(u,q):
    x,y=q;e=.0004
    r=json.loads(pedir(u+"?"+urlencode(dict(f="json",geometry=f"{x:.7f},{y:.7f}",geometryType="esriGeometryPoint",sr=4326,layers="all",tolerance=1,mapExtent=f"{x-e:.6f},{y-e:.6f},{x+e:.6f},{y+e:.6f}",imageDisplay="600,600,96",returnGeometry="false"))))
    try:return float(next(iter(r["results"][0]["attributes"].values())))
    except (LookupError,ValueError,StopIteration):return np.nan

def alturas(f,puntos):
    if "identify" in f:
        with ThreadPoolExecutor(8) as pool:return np.array(list(pool.map(lambda q:en_punto(f["identify"],q),puntos)))
    import os,rasterio
    from pyproj import Transformer
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN","EMPTY_DIR")
    x,y=map(np.array,Transformer.from_crs("EPSG:4326",f["crs"],always_xy=True).transform(*zip(*puntos)))
    if "ept" in f:return en_ept(f,x,y)
    if "zip" in f:
        import hashlib
        ruta="comparativas-locales/lidar/%s.tif"%hashlib.sha1("".join(f["zip"]).encode()).hexdigest()[:12]
        if not os.path.exists(ruta):mosaico_zip(f,ruta)
        with rasterio.open(ruta) as d:return en_raster(d,x,y)
    if "cog" in f:
        with rasterio.open(remoto(f["cog"])) as d:return en_raster(d,x,y)
    with rasterio.MemoryFile(pedir(f["url"].format(int(x.min())-20,int(x.max())+20,int(y.min())-20,int(y.max())+20))) as m,m.open() as d:return en_raster(d,x,y)

if __name__=="__main__":
    e=json.load(sys.stdin);print(json.dumps([None if not np.isfinite(v) else round(float(v),3) for v in alturas(e["fuente"],e["puntos"])]))
