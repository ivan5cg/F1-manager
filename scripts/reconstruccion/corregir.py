"""Ajuste local de geometría sobre ortofoto. Requiere Pillow, numpy, scipy, shapely y contourpy."""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from scipy.signal import savgol_filter
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
from contourpy import contour_generator

def leer(ruta):
    return json.loads(ruta.read_text(encoding="utf-8-sig"))

def muestrear(p, paso):
    p = np.asarray(p, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = np.linspace(0, s[-1], max(3, round(s[-1]/paso)+1))
    return np.column_stack([np.interp(t, s, v) for v in p.T])

def borde(p, lado, luz, m):
    # Buscar la primera marca clara con asfalto oscuro hacia dentro.
    q = muestrear(p, .42/m)
    eje = nd.gaussian_filter1d(q, 4, axis=0, mode="nearest")
    normal = np.gradient(eje, axis=0)[:, ::-1]*[lado,-lado]
    normal /= np.linalg.norm(normal, axis=1)[:,None]
    pasos = np.arange(-3,3.01,.1)
    xy = q[:,None,:]+normal[:,None,:]*(pasos[None,:,None]/m)
    v = nd.map_coordinates(luz, xy.transpose(2,0,1)[::-1], order=1, cval=np.nan)
    dentro = np.stack([np.roll(v,k,axis=1) for k in (4,7,10)])
    oscuro = np.nan_to_num(dentro,nan=80).mean(axis=0)
    señal = np.minimum(v,225)-oscuro-1.6*np.maximum(oscuro-100,0)-7*pasos**2
    señal[:, :10] = -np.inf
    señal[:, pasos>2.2] = -np.inf
    señal = np.nan_to_num(señal,nan=-1e5)
    delta = pasos[señal.argmax(axis=1)]
    peso = (señal.max(axis=1)>32).astype(float)
    peso[np.abs(delta-nd.median_filter(delta,9))>1.1] = 0
    filtrar = lambda a: nd.gaussian_filter1d(a,4)
    d = filtrar(delta*peso)/np.maximum(.3,filtrar(peso))
    # Una ventana de unos 20 m atenúa los dientes producidos por las sombras.
    ventana = min(49, (len(q)-1)//2*2+1)
    ajustado = savgol_filter(q+normal*d[:,None]/m, ventana, 2, axis=0)
    return muestrear(ajustado, 3.2/m).round(2).tolist()

def piano(k, bordes, m):
    # Mantener el lado y los extremos longitudinales del piano original.
    if not k.get("p"):
        return
    q = muestrear(k["p"], 1.8/m)
    opciones = []
    for lado,p in bordes:
        linea = muestrear(p,.05/m)
        dist, indices = cKDTree(linea).query(q)
        opciones.append((np.median(dist),lado,linea,indices))
    dist,lado,linea,i = min(opciones,key=lambda x:x[0])
    if dist*m>2.5 or np.any(np.diff(i)<=0):
        return
    n = np.gradient(linea,axis=0)[i,::-1]*[lado,-lado]
    k["p"] = (linea[i]+n/np.linalg.norm(n,axis=1)[:,None]*(k["ancho"]/2+.1)/m).round(2).tolist()

def grava(p, mascara, m, bordes):
    # Conservar solo la mancha conectada que mejor cubre el polígono previo.
    base = Polygon(p).buffer(0)
    if base.is_empty:
        return p
    x,y,u,v = base.buffer(10/m).bounds
    x,y = max(0,int(x)), max(0,int(y))
    zona = mascara[y:int(v),x:int(u)]
    if not zona.size:
        return p
    suave = nd.gaussian_filter(zona.astype(float),1/m)
    suave[[0,-1],:] = 0
    suave[:,[0,-1]] = 0
    mejor,resultado = .35,p
    for linea in contour_generator(z=suave).lines(.52):
        if len(linea)<15:
            continue
        pol = Polygon(linea+[x,y]).buffer(0).simplify(.55/m)
        if pol.geom_type!="Polygon" or pol.is_empty:
            continue
        pol = Polygon(pol.exterior).buffer(2/m).buffer(-2/m)
        # Extender la grava bajo el borde para evitar pequeñas cuñas de césped.
        extension = pol.buffer(2/m).intersection(bordes)
        unido = unary_union([pol,extension])
        if unido.geom_type=="Polygon":
            pol = unido
        pol = pol.simplify(.65/m)
        iou = base.intersection(pol).area/base.union(pol).area
        if iou>mejor and pol.area<1.8*base.area:
            mejor,resultado = iou,np.asarray(pol.exterior.coords)[:-1].round(2).tolist()
    return resultado

def corregir(nombre,m):
    carpeta = Path("comparativas-locales")/nombre
    d = leer(carpeta/"antes"/(nombre+".json"))
    foto = np.array(Image.open(carpeta/"foto.png").convert("RGB"),float)
    if foto.shape[:2] != (256*d["teselas"][3],256*d["teselas"][2]):
        raise ValueError("Dimensiones incompatibles con las teselas")
    reserva = Path("scripts/reconstruccion")/(nombre+"-reserva.json")
    luz = foto.mean(axis=2)
    if reserva.exists():
        for _,y in leer(reserva):
            luz[max(0,y-4):y+5] = np.nan
    for lado,clave in [(1,"izq"),(-1,"der")]:
        d[clave] = borde(d[clave],lado,luz,m)
    for k in d["pianos"]:
        piano(k,[(1,d["izq"]),(-1,d["der"])],m)
    r,g,b = foto.transpose(2,0,1)
    arena = (foto.mean(axis=2)>156)&(r>=g-3)&(g>=b)&(r-b>7)&(r-b<60)
    bordes = unary_union([LineString(d[k]).buffer(2.3/m) for k in ("izq","der")])
    d["grava"] = [grava(p,arena,m,bordes) for p in d["grava"]]
    (carpeta/"propuesta.json").write_text(json.dumps(d,indent=2)+"\n",encoding="utf8")

if __name__=="__main__":
    corregir(sys.argv[1],float(sys.argv[2]))
