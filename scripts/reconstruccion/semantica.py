"""Segmentación supervisada a resolución métrica. Entrenamiento cruzado por mosaico."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from sklearn.ensemble import ExtraTreesClassifier
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union, split
from contourpy import contour_generator
from corregir import leer

raiz=Path("comparativas-locales")
salida=raiz/"semantica"
guia=leer(Path(__file__).with_name("muestras-materiales.json"))
clases=["natural","pista","grava","verde","tierra","pavimento"]
colores=["#325432","#41444a","#bfab8a","#277c63","#af9472","#777976"]
paso=.4173189
def guardar(r,d):
    r.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n",encoding="utf8")

def mascara(tam,poligonos,z):
    im=Image.new("L",tam)
    lapiz=ImageDraw.Draw(im)
    for p in poligonos:
        lapiz.polygon([tuple(pt) for pt in np.asarray(p)/z],1)
    return np.asarray(im,dtype=np.uint8)

def preparar(n,perfil=None,paso=paso):
    d=perfil if perfil is not None else leer(salida/n/"base.json")
    x,y,w,h,zoom=d["teselas"]
    z=2**(zoom-18)
    tam=(w*256//z,h*256//z)
    foto=Image.open(raiz/n/"foto.png").convert("RGB")
    if foto.size!=(w*256,h*256):raise ValueError(n)
    rgb=np.asarray(foto.resize(tam,Image.Resampling.BOX),np.float32)
    r,g,b=rgb.transpose(2,0,1)
    l=(r+g+b)/3
    # Las pistas espaciales son las mismas para el modelo y para la referencia.
    capas=[[],[d["izq"]+d["der"][::-1]],d["grava"],d["verde"],d.get("viales",[]),d["asfalto"]+d.get("basePintura",[])]
    m=[mascara(tam,ps,z) for ps in capas]
    antes=np.zeros(l.shape,np.uint8)
    for k in [2,5,4,3,1]:
        antes[m[k]>0]=5 if k==4 else k
    rasgos=[r,g,b,g-r,b-g,(g-r)/(l+1),np.ptp(rgb,axis=2)]
    for radio in (.55,1.8,4):
        def filtro(a):return nd.gaussian_filter(a,radio/paso)
        media=filtro(l)
        rasgos.extend([media,filtro(g-r),filtro(b-g),np.sqrt(np.maximum(0,filtro(l*l)-media**2))])
    for k in (1,2,3,4,5):
        rasgos.append(nd.gaussian_filter(m[k].astype(np.float32),1.6/paso))
    puntos=[]
    for clase,pares in guia.get(n,{}).items():
        for u,v in pares:
            a,c=np.rint(np.array([u,v])*max(tam[0]/610,tam[1]/520)).astype(int)
            puntos.append([int(a),int(c),clases.index(clase)])
    return d,z,np.stack(rasgos,axis=-1),antes,m,puntos,np.array([x,y])*256/z

def partes(g):
    if g.is_empty:return
    if g.geom_type=="Polygon":
        if not g.interiors:
            yield g
        else:
            y=Polygon(g.interiors[0]).representative_point().y
            a,_,b,_=g.bounds
            for p in split(g,LineString([(a-1,y),(b+1,y)])).geoms:
                yield from partes(p)
    else:
        for p in getattr(g,"geoms",[]):yield from partes(p)

def extraer(prob,z,limite,umbral,area):
    if limite.is_empty:return []
    formas=[]
    campo=np.pad(prob,1)
    for linea in contour_generator(z=campo).lines(umbral):
        if len(linea)<5:continue
        p=Polygon((linea-1)*z).buffer(0)
        if p.area*(paso/z)**2>=area:formas.append(p)
    resultado=[]
    for p in partes(unary_union(formas).simplify(.32*z/paso).intersection(limite)):
        if p.area*(paso/z)**2<area:continue
        q=np.asarray(p.exterior.coords)[:-1].round(3)
        if len(q)>2 and Polygon(q).is_valid:resultado.append(q.tolist())
    return resultado

def segmentar(n,datos):
    d,z,f,antes,m,puntos,origen=preparar(n)
    coord=np.array(puntos)[:,:2]
    # Excluir también los puntos repetidos en vistas vecinas de otra escala.
    arbol=cKDTree(coord+origen)
    x,y=[],[]
    for otro,(muestras,etiquetas,xy) in datos.items():
        if otro==n:continue
        conservar=arbol.query(xy)[0]*paso>35
        x.append(muestras[conservar])
        y.append(etiquetas[conservar])
    bosque=ExtraTreesClassifier(n_estimators=48,min_samples_leaf=4,max_features=6,
        class_weight="balanced",random_state=2026,n_jobs=4)
    bosque.fit(np.vstack(x),np.concatenate(y))
    prob=np.empty((*antes.shape,len(clases)),np.float32)
    for i in range(0,len(f),256):
        bloque=f[i:i+256]
        prob[i:i+256]=bosque.predict_proba(bloque.reshape(-1,f.shape[-1])).reshape(*bloque.shape[:2],-1)
    for k in range(len(clases)):
        prob[:,:,k]=nd.gaussian_filter(prob[:,:,k],.52/paso)
    pred=prob.argmax(axis=2).astype(np.uint8)
    # Proteger pista y conservar la topología de los viales. El material es
    # una capa recortada al contorno de la superficie que lo soporta.
    forma=lambda ps:unary_union([Polygon(p).buffer(0) for p in ps])
    red=forma(d["viales"])
    libre=forma(d["grava"]+d["asfalto"]+d["verde"]+d.get("basePintura",[])).difference(red)
    exterior=forma(d["grava"]).buffer(2*z/paso).difference(red)
    materiales={}
    for k,limite,t,a in [(4,red,.53,10),(2,exterior.difference(forma(d["grava"])),.64,4),
                         (3,libre.difference(forma(d["verde"])),.56,2),(5,forma(d["grava"]),.68,6)]:
        confianza=prob[:,:,k]
        if k==4:
            # Normalizar por la fracción de vial para no mezclar con césped.
            peso=m[4].astype(np.float32)
            suavizar=lambda v:nd.gaussian_filter(v,2.4/paso)
            confianza=suavizar(confianza*peso)/np.maximum(.05,suavizar(peso))
        capa=extraer(confianza,z,limite,t,a)
        if capa:materiales[clases[k]]=capa
    # Las zonas de grava originales permanecen como sustrato.
    d["materiales"]=materiales
    guardar(salida/n/"resultado.json",d)
    # Referencia de color anterior (medir.js) con el contexto previo de vial.
    r,g,b=f[:,:,:3].transpose(2,0,1)
    l=(r+g+b)/3
    previo=np.select([(l<150)&(l>=40)&(f[:,:,6]<31)&(b>=r-4)&(b>=g-7),
        (l>143)&(l<=238)&(r>=g-3)&(g>=b)&(r-b>=6)&(r-b<64),
        (g-r>20)&(b-r>12)&(b>=g*.73)&(b<g+10)],[1,2,3],0)
    previo[(m[4]+m[5])>0]=5
    mapa=Image.fromarray(pred)
    mapa.putpalette([int(c[i:i+2],16) for c in colores+["#151d22"] for i in [1,3,5]])
    mapa.save(salida/n/"clases.png")
    controles=[[u*z,v*z,k,int(previo[v,u]),int(pred[v,u])] for u,v,k in puntos]
    print(n,len(controles),[sum(c[i]==c[2] for c in controles) for i in (3,4)],{k:len(v) for k,v in materiales.items()},flush=True)
    return dict(nombre=n,controles=controles,z=z)

def main():
    datos={}
    for n in guia:
        d,z,f,antes,m,puntos,origen=preparar(n)
        # Discos de entrenamiento pequeños para no cruzar los bordes estrechos.
        xy=np.array([(u+i,v+j,k) for u,v,k in puntos for i in range(-2,3) for j in range(-2,3)
                     if i*i+j*j<=(2 if k==3 else 5)])
        datos[n]=(f[xy[:,1],xy[:,0]],xy[:,2],xy[:,:2]+origen)
        del f
    guardar(salida/"medidas.json",[segmentar(n,datos) for n in guia])

if __name__=="__main__":main()
