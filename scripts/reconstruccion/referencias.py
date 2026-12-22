"""Controles fotométricos de la vuelta, sin consultar los bordes propuestos."""
import sys
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def leer(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))

def referencias(dir):
    foto=np.asarray(Image.open(dir/"foto.png").convert("RGB"),np.float32)
    eje=leer(dir/"eje.json")
    cortes=np.array(eje["cortes"])
    pos=cortes[:,1:3]
    normal=cortes[:,3:5]
    puntos=[]
    for lado in (-1,1):
        dist=np.arange(0,13,.1)
        xy=pos[:,None]+lado*dist[None,:,None]*normal[:,None]
        rgb=np.stack([nd.map_coordinates(c,xy.transpose(2,0,1)[::-1],order=1) for c in foto.transpose(2,0,1)],axis=-1)
        l=rgb.mean(axis=2)
        # Buscar una marca clara y estrecha junto a asfalto gris. Descartar
        # transiciones anchas, sombras, bloques de color y detecciones aisladas.
        interior=sum(np.roll(l,i,axis=1) for i in [6,9,13])/3
        exterior=np.roll(l,-6,axis=1)
        contraste=l-interior
        nota=contraste+.6*(l-exterior)-.3*np.ptp(rgb,axis=2)
        nota[:,(dist<2.8)|(dist>10.2)]=-200
        nota[(l<140)|(interior<42)|(interior>172)|(contraste<27)|(l-exterior<8)]=-200
        # Un guardarraíl también es claro y estrecho, y a veces contrasta más. La
        # línea es la primera marca clara desde el eje que destaca en su corte.
        tope=np.max(nota,axis=1)
        local=(nota>=np.roll(nota,1,axis=1))&(nota>=np.roll(nota,-1,axis=1))
        vale=local&(nota>=np.minimum(tope,np.maximum(44,.45*tope))[:,None])
        indice=np.argmax(vale,axis=1)
        val=nota[np.arange(len(nota)),indice]
        for i in range(2,len(pos)-2,3):
            vecinos=indice[i-2:i+3][val[i-2:i+3]>35]
            if val[i]<44 or len(vecinos)<3 or abs(np.median(vecinos)-indice[i])>4:continue
            metros=lado*dist[indice[i]]
            puntos.append([int(cortes[i,0]),round(float(metros),2),*np.round(pos[i]+metros*normal[i],2)])
    return puntos

if __name__=="__main__":
    id=sys.argv[1]
    plan=leer(Path("data/tramos/vueltas")/(id+".json"))
    raiz=Path("comparativas-locales")
    datos={n:referencias(raiz/n) for n in plan}
    for n,p in datos.items():
        print(n,len(p),[round(float(np.median([d for _,d,*_ in p if d*lado>0])),2) for lado in (-1,1)])
    (raiz/id).mkdir(exist_ok=True)
    (raiz/id/"referencias.json").write_text(json.dumps(datos),encoding="utf8")
