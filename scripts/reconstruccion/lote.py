"""Propuestas de ajuste para la vuelta completa. No escribe en data/."""
import json
from pathlib import Path
from copy import deepcopy
import numpy as np
from scipy import ndimage as nd
from PIL import Image
from shapely.geometry import LineString
from shapely.ops import unary_union
from corregir import leer, borde, piano, grava, muestrear

raiz = Path("comparativas-locales")
destino = raiz/"monza-ajuste"

def referencias(luz, cortes, m):
    # Usar el primer salto sostenido desde el interior oscuro. Reservar
    # franjas transversales enteras antes de proponer cualquier desplazamiento.
    puntos = [[], []]
    trabajo = luz.copy()
    dist = np.arange(1.25, 12, .1)
    for i in range(7, len(cortes)-6, 9):
        x,y,u,v = cortes[i]
        for signo in (-1,1):
            xs,ys = x+signo*u*dist,y+signo*v*dist
            muestras = np.stack([nd.map_coordinates(luz,[ys+j*u,xs-j*v],order=1)
                                 for j in (-.38,0,.38)])
            vals = np.median(muestras,axis=0)
            for k in range(9,len(vals)-6):
                if vals[k]<138 or vals[k]!=max(vals[k-3:k+4]):
                    continue
                if np.mean(vals[k-9:k-3])>109 or vals[k]-np.mean(vals[k-9:k-3])<51:
                    continue
                if np.mean(vals[:k-3]>138)>.12 or min(muestras[:,k])<102:
                    continue
                puntos[(i//9)%2].append([round(xs[k],2),round(ys[k],2)])
                break
        r=int(14/m)
        a,b=max(0,int(y)-r),max(0,int(x)-r)
        zona=trabajo[a:int(y)+r,b:int(x)+r]
        yy,xx=np.indices(zona.shape)
        zona[np.abs((xx+b-x)*v-(yy+a-y)*u)*m*m<1.1]=np.nan
    return trabajo,puntos

def proponer(t):
    nombre=t["nombre"]
    carpeta=destino/nombre
    d=leer(carpeta/"base.json")
    cortes=np.array(t["cortes"])
    m=1/np.linalg.norm(cortes[0,2:])
    foto=np.asarray(Image.open(raiz/nombre/"foto.png").convert("RGB"),float)
    luz,refs=referencias(foto.mean(axis=2),cortes,m)
    (carpeta/"puntos.json").write_text(json.dumps(refs))
    r,g,b=foto.transpose(2,0,1)
    arena=(foto.mean(axis=2)>156)&(r>=g-3)&(g>=b)&(r-b>7)&(r-b<60)
    original=deepcopy(d)
    for lado,k in [(1,"izq"),(-1,"der")]:
        d[k]=borde(d[k],lado,luz,m)
    for intensidad in (1,.5,0):
        propuesta=deepcopy(original)
        if intensidad:
            for k in ("izq","der"):
                inicial=LineString(original[k])
                nuevo=LineString(d[k])
                if any("lado" in p for p in d["pianos"]):
                    # Los pianos indexados requieren el mismo número de vértices.
                    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(original[k],axis=0),axis=1))]
                    s/=s[-1]
                else:
                    s=np.linspace(0,1,len(d[k]))
                a=np.array([inicial.interpolate(f,normalized=True).coords[0] for f in s])
                b=np.array([nuevo.interpolate(f,normalized=True).coords[0] for f in s])
                # Amortiguar en los extremos y limitar el desplazamiento de cada pasada.
                peso=np.minimum(1,np.minimum(s,1-s)*inicial.length*m/14)
                peso*=np.minimum(1,1.35/(m*np.linalg.norm(b-a,axis=1)+1e-8))
                propuesta[k]=(a+(b-a)*peso[:,None]*intensidad).round(2).tolist()
            for p in propuesta["pianos"]:
                piano(p,[(1,propuesta["izq"]),(-1,propuesta["der"])],m)
        bordes=unary_union([LineString(propuesta[k]).buffer(2.3/m) for k in ("izq","der")])
        propuesta["grava"]=[grava(p,arena,m,bordes) for p in original["grava"]]
        (carpeta/("intento"+str(int(100*intensidad))+".json")).write_text(json.dumps(propuesta,indent=2)+"\n")
    print(nombre, len(refs[0]),len(refs[1]))

if __name__=="__main__":
    for tramo in leer(raiz/"secciones.json"):
        proponer(tramo)
