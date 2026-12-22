"""Compara por color las franjas laterales de la foto, el antes y el después.

Uso: python -B scripts/reconstruccion/franjas.py ID
Muestrea desde la línea blanca hasta 25 m hacia fuera en cada corte y clasifica
vegetación, arena y pavimento con las mismas reglas en las tres imágenes. Es una
estimación por color: sombras, obras, gradas y árboles introducen error. No usa
los polígonos anotados. Escribe comparativas-locales/ID/franjas.json.
"""
from pathlib import Path
import json,sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from bordes import leer,raiz
CLASES=("vegetación","arena","pavimento")
D=np.arange(1,25,.5)

def clasificar(rgb):
    r,g,b=[nd.gaussian_filter(rgb[...,k],(0,1)) for k in range(3)]
    l=np.maximum(1,(r+g+b)/3)
    verde=(g-b)/l*.6+(g-r)/l
    arena=(r-b)/l
    # Césped verde o verde apagado, arena cálida y clara, y el resto gris o pintura.
    c=np.full(l.shape,2);c[(arena>.24)&(l>125)&(verde<.16)]=1;c[(verde>.11)&(c!=1)]=0
    return c

def franja(img,cortes,b):
    xy=[]
    for k,s in ((0,-1),(1,1)):
        m=b[:,k][:,None]+s*D[None]
        xy.append(cortes[:,None,1:3]+m[...,None]*cortes[:,None,3:5])
    xy=np.concatenate(xy)
    return np.stack([nd.map_coordinates(c.astype(float),xy.transpose(2,0,1)[::-1],order=1) for c in img.transpose(2,0,1)],-1)

def main(id):
    plan=leer(f"data/tramos/vueltas/{id}.json");B=leer(raiz/id/"bordes.json");b=np.array([[x["izq"],x["der"]] for x in B])
    res={};tot=np.zeros((2,3,2));ac=np.zeros((2,2))
    for n in plan:
        c=np.array(leer(raiz/n/"eje.json")["cortes"])[:-1];q=b[(c[:,0]/3).astype(int)]
        k=[clasificar(franja(np.asarray(Image.open(raiz/id/n/(f+".png")).convert("RGB")),c,q)) for f in ("foto","antes","despues")]
        fila={}
        for j,f in ((1,"antes"),(2,"despues")):
            iou=[]
            for t in range(3):
                i,u=((k[0]==t)&(k[j]==t)).sum(),((k[0]==t)|(k[j]==t)).sum();tot[j-1,t]+=i,u;iou.append(round(float(i/max(1,u)),3))
            a=(k[0]==k[j]);ac[j-1]+=a.sum(),a.size;fila[f]=dict(acierto=round(float(a.mean()),3),iou=iou)
        res[n]=fila;print(n,fila["antes"]["acierto"],"->",fila["despues"]["acierto"])
    g={f:dict(acierto=round(float(ac[j,0]/ac[j,1]),3),iou={CLASES[t]:round(float(tot[j,t,0]/tot[j,t,1]),3) for t in range(3)}) for j,f in enumerate(("antes","despues"))}
    print("GLOBAL",json.dumps(g,ensure_ascii=False));(raiz/id/"franjas.json").write_text(json.dumps(dict(tramos=res,**{"global":g}),ensure_ascii=False),encoding="utf8")
if __name__=="__main__":main(sys.argv[1])
