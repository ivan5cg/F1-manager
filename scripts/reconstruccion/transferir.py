"""Aplicar las etiquetas originales de Monza a otro circuito sin reentrenar con su evaluación."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from sklearn.ensemble import ExtraTreesClassifier
from semantica import preparar,guia,raiz,leer,colores,clases,salida

def entrenar():
    muestras=[]
    etiquetas=[]
    for n in guia:
        perfil=None if (salida/n/"base.json").exists() else leer(Path("data/tramos")/(n+".json"))
        _,_,f,_,_,puntos,_=preparar(n,perfil)
        xy=np.array([(u+i,v+j,k) for u,v,k in puntos for i in range(-2,3) for j in range(-2,3)
                     if i*i+j*j<=(2 if k==3 else 5)])
        muestras.append(f[xy[:,1],xy[:,0]])
        etiquetas.append(xy[:,2])
    return ExtraTreesClassifier(n_estimators=48,min_samples_leaf=4,max_features=6,
        class_weight="balanced",random_state=2026,n_jobs=4).fit(np.vstack(muestras),np.concatenate(etiquetas))

def transferir(id):
    plan=leer(Path("data/tramos/vueltas")/(id+".json"))
    bosque=entrenar()
    for n in plan:
        d=leer(Path("data/tramos")/(n+".json"))
        if not d["izq"] or not d["der"]:raise ValueError(n)
        paso=leer(raiz/n/"eje.json")["m"]*2**(d["teselas"][4]-18)
        _,_,f,_,_,_,_=preparar(n,d,paso)
        prob=np.empty((*f.shape[:2],len(clases)),np.float32)
        for i in range(0,len(f),256):
            bloque=f[i:i+256]
            prob[i:i+256]=bosque.predict_proba(bloque.reshape(-1,f.shape[-1])).reshape(*bloque.shape[:2],-1)
        for k in range(len(clases)):
            prob[:,:,k]=nd.gaussian_filter(prob[:,:,k],.52/paso)
        mapa=Image.fromarray(prob.argmax(axis=2).astype(np.uint8))
        mapa.putpalette([int(c[i:i+2],16) for c in colores for i in [1,3,5]])
        (raiz/id/n).mkdir(exist_ok=True,parents=True)
        mapa.save(raiz/id/n/"clases.png")
        print(n,flush=True)

if __name__=="__main__":transferir(sys.argv[1])
