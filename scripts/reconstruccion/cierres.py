"""Busca por dónde se escaparía el relleno de colores.py, en unos segundos y sin colorear.

Uso: python -B scripts/reconstruccion/cierres.py ID FICHERO.json

FICHERO es el de colores.py: solo se miran sus "defensas", "acolchadas" y "cierres". Rellena
desde el eje y lista cada zona de más de 300 m² que queda detrás de una defensa, con el hueco
por el que se ha entrado: metro de vuelta, lateral y píxel "abs". Escribe
comparativas-locales/ID/cierres.png, con las defensas en rojo, los cierres en cian, lo
alcanzado por detrás en amarillo y cada hueco con su número.
Lista aparte los metros sin nada que cierre hasta "alcance": puede ser correcto.
Una zona pequeña suele ser un recodo que la defensa tapa a la vista, y no una fuga: en los
ficheros revisados de Lusail, Baréin y Silverstone quedan nueve, todas de menos de 3000 m².
"""
import sys
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely import STRtree,linestrings
from shapely.geometry import LineString
from capas import Vuelta,leer,raiz
from colores import mosaico,unir
from planta import Planta

MITAD=2                         # se trabaja a media resolución
MINIMA=300                      # m² de una zona para darla por fuga
CELDA=12                        # píxeles entre los puntos en los que se mira si algo queda detrás

def ondas(libre,ini):
    """Pasos desde ini a cada píxel libre, o -1 si no se llega."""
    H,W=libre.shape;d=np.where(ini,0,-1).astype(np.int32);f=np.argwhere(ini);n=0
    while len(f):
        n+=1;f=np.concatenate([f+q for q in ((0,1),(0,-1),(1,0),(-1,0))]);f=f[((f>=0)&(f<(H,W))).all(1)]
        f=f[(d[f[:,0],f[:,1]]<0)&libre[f[:,0],f[:,1]]];d[f[:,0],f[:,1]]=n;f=np.unique(f,axis=0) if len(f) else f
    return d

def camino(d,y,x):
    """Del píxel al eje, por donde se llegó."""
    r=[(y,x)]
    while d[y,x]>0:
        y,x=next((y+i,x+j) for i,j in ((0,1),(0,-1),(1,0),(-1,0)) if 0<=y+i<d.shape[0] and 0<=x+j<d.shape[1] and d[y+i,x+j]==d[y,x]-1);r.append((y,x))
    return np.array(r)

def buscar(lineas,eje,forma,px,alcance):
    """Fugas [m², píxel del hueco], máscara de lo que queda detrás y ejes sin cerrar. Todo en
    píxeles de la imagen, cuyo tamaño es forma (alto, ancho). alcance va en metros por punto del eje."""
    H,W=forma;h,w=H//MITAD+1,W//MITAD+1;im=Image.new("L",(W,H));e=ImageDraw.Draw(im)
    for l in lineas:e.line(list(l.coords),fill=255,width=4)
    for a,b in unir(lineas):e.line([a,b],fill=255,width=4)
    muro=np.zeros((h*MITAD,w*MITAD),bool);muro[:]=True;muro[:H,:W]=np.asarray(im)>0;muro=muro.reshape(h,MITAD,w,MITAD).any((1,3))
    arbol=cKDTree(eje);Y,X=np.mgrid[0:h,0:w]*MITAD;dist,cerca=arbol.query(np.stack([X.ravel(),Y.ravel()],-1),workers=-1);dist,cerca=dist.reshape(h,w),cerca.reshape(h,w)
    ini=np.zeros((h,w),bool);q=(eje/MITAD).astype(int);ini[q[:,1].clip(0,h-1),q[:,0].clip(0,w-1)]=True
    tope=np.asarray(alcance,float)[cerca]*px;d=ondas((dist<=tope)&~muro,ini&~muro)
    # Detrás: la recta al eje más próximo cruza una defensa. Basta mirarlo en una rejilla.
    paso=CELDA//MITAD;gy,gx=[g.ravel() for g in np.mgrid[paso//2:h:paso,paso//2:w:paso]];v=d[gy,gx]>=0;gy,gx=gy[v],gx[v]
    rectas=linestrings(np.stack([np.stack([gx,gy],-1)*MITAD,eje[cerca[gy,gx]]],1));tras=np.zeros((h//paso+1,w//paso+1),bool)
    k=np.unique(STRtree(lineas).query(rectas,predicate="intersects")[0]);tras[gy[k]//paso,gx[k]//paso]=True
    et,n=nd.label(tras);r=[]
    for i in range(1,n+1):
        z=np.argwhere(et==i);area=len(z)*(CELDA/px)**2
        if area<MINIMA:continue
        # La celda por la que se entró es la más próxima en pasos. El hueco está en su camino,
        # donde se deja de cruzar la defensa.
        p=z*paso+paso//2;y,x=p[d[p[:,0].clip(0,h-1),p[:,1].clip(0,w-1)].argmin()];c=camino(d,y,x)*MITAD
        cruza=[any(l.intersects(LineString([(b,a),eje[cerca[a//MITAD,b//MITAD]]])) for l in lineas) for a,b in c[::3]]
        j=3*next((j for j,q in enumerate(cruza) if not q),0);r.append((round(area),(int(c[j,1]),int(c[j,0]))))
    borde=(d>=0)&(dist>tope-px)
    return sorted(r,reverse=True),np.kron(tras,np.ones((paso,paso),bool))[:h,:w],np.unique(cerca[borde])

def main(id,ruta):
    v=Vuelta(id);datos=leer(ruta);lista=raiz/id/"planta.json";px=np.hypot(*v.c[0,2:4])
    p=Planta(v,{**(leer(lista) if lista.exists() else {}),"abs":dict(x=0,y=0,escala=1)})
    im,o=mosaico(v);L=[(k,LineString([P-o for _,P in p.puntos(t,d.get("recorte"))])) for d in datos["piezas"] for k in ("defensas","acolchadas","cierres") for t in d.get(k,[])]
    if not L:raise SystemExit("El fichero no tiene defensas")
    m=np.arange(3*v.n);eje=np.array([v.en(v.c,x)[:2] for x in m])-o
    alcance=np.full(len(m),float(datos.get("alcance",70)))
    for a,b,x in datos.get("alcances",[]):alcance[(m>=a)&(m<=b)]=x
    fugas,tras,abiertos=buscar([l for _,l in L],eje,(im.height,im.width),px,alcance)
    a=np.asarray(im).copy();t=np.kron(tras,np.ones((MITAD,MITAD),bool))[:im.height,:im.width];a[t]=(.4*a[t]+.6*np.array((255,230,0))).astype(np.uint8)
    im=Image.fromarray(a);e=ImageDraw.Draw(im)
    for k,l in L:e.line(list(l.coords),fill=(0,255,255) if k=="cierres" else (255,0,0),width=6)
    print(len(fugas),"posibles fugas")
    for i,(area,(x,y)) in enumerate(fugas,1):
        q=np.array([x,y]);s=int(np.hypot(*(eje-q).T).argmin());c=v.en(v.c,s);l=(q+o-c[:2])@c[2:4]/px**2
        print(f" {i} · {area} m² · metro {s}, lateral {l:.0f} m · abs {x+o[0]},{y+o[1]}")
        e.ellipse((x-40,y-40,x+40,y+40),outline=(255,0,255),width=10);e.text((x+50,y-50),str(i),fill=(255,0,255),font_size=110,stroke_width=8,stroke_fill=(0,0,0))
    if len(abiertos):
        g=np.split(abiertos,np.flatnonzero(np.diff(abiertos)>15)+1);print("Sin cerrar hasta el alcance:",*("%d-%d"%(m[q[0]],m[q[-1]]) for q in g))
    im.thumbnail((2000,2000));im.save(raiz/id/"cierres.png");print(raiz/id/"cierres.png")

if __name__=="__main__":
    if len(sys.argv)!=3:raise SystemExit(__doc__)
    main(*sys.argv[1:])
