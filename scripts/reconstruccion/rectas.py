"""Reconstrucción conjunta de los dos bordes en rectas a partir de cortes de 1 m."""
from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def ajustar(foto,cortes,ancho):
    # Cada hipótesis contiene las DOS líneas blancas y un interior oscuro.
    # Una vía de servicio aislada no justifica mover una línea por sí sola.
    perfil=np.arange(-13,13.01,.2)
    xy=cortes[:,None,:2]+cortes[:,None,2:]*perfil[None,:,None]
    luz=nd.map_coordinates(foto.astype(float),xy.transpose(2,0,1)[::-1],order=1)
    centros=np.arange(-4,4.01,.2)
    anchuras=np.arange(ancho-1.6,ancho+1.61,.4)
    i=np.rint((centros[:,None]-anchuras/2+13)/.2).astype(int)
    j=np.rint((centros[:,None]+anchuras/2+13)/.2).astype(int)
    interior=sum(luz[:,np.rint(i+(j-i)*f).astype(int)] for f in [.08,.17,.4,.6,.83,.92])/6
    a,b=luz[:,i],luz[:,j]
    nota=np.minimum(a,215)+np.minimum(b,215)-2*interior-30*(anchuras-ancho)**2
    # Penalizar saltos de eje y anchura entre cortes consecutivos.
    nota=nd.gaussian_filter1d(nota,3,axis=0)
    k=nota.reshape(len(nota),-1).argmax(axis=1)
    c,w=centros[k//len(anchuras)],anchuras[k%len(anchuras)]
    def suave(z):
        med=nd.median_filter(z,25,mode="nearest")
        limpio=np.clip(z,med-.45,med+.45)
        return nd.gaussian_filter1d(limpio,10,mode="nearest")
    centro,ancho=suave(c),suave(w)
    return np.stack((centro-ancho/2,centro+ancho/2),axis=1)

if __name__=="__main__":
    base=Path("comparativas-locales")
    datos=json.loads((base/"secciones.json").read_text(encoding="utf-8-sig"))
    for d in datos:
        n=d["nombre"]
        if n not in ("opposta","serraglio","ponte","curvone"): continue
        foto=np.array(Image.open(base/n/"foto.png").convert("L"))
        cortes=np.array(d["cortes"])
        lados=ajustar(foto,cortes,10.4 if n in ("opposta","ponte") else 11.2)
        print(n, " ".join("%.1f/%.1f"%tuple(r) for r in lados[::25]),lados[-1])
        (base/n/"bordes.json").write_text(json.dumps(lados.tolist()))
