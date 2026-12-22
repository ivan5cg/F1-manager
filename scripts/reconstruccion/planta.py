"""Anota sobre la foto en planta, para lo que no cabe en la hoja de capas.py (43 m por lado).

Uso: python -B scripts/reconstruccion/planta.py ID ver NOMBRE DESDE HASTA [--fuera M] [--contraste]
     python -B scripts/reconstruccion/planta.py ID cuadricula [DESDE HASTA] [--fuera M]
     python -B scripts/reconstruccion/planta.py ID aplicar FICHERO.json

ver      escribe comparativas-locales/ID/planta-NOMBRE.png, un recorte de la foto con el
         metro de vuelta y las dos líneas medidas, hasta M metros a cada lado (90).
         Con --contraste usa Esri a zoom 18, que puede ser de otra fecha.
cuadricula  parte toda la vuelta, o solo esos metros, en recortes cuadrados de 140 a 200 m, al
         doble de tamaño, con una cruz cada 100 píxeles para leer los puntos a ojo. Escribe
         planta-gFILA-COLUMNA.png y planta-indice.png, con el nombre de cada uno. Necesita
         fotos de zoom 19.
aplicar  pasa los puntos leídos en los recortes a scripts/reconstruccion/capas/TRAMO.json,
         repartidos por tramos. Sustituye la anotación de los tramos que toca, así que
         pon en el mismo fichero todo lo de esos tramos. Después, capas.py ID aplicar.

{"franja":1.5,                          opcional: asfalto entre la línea y la grava cercana
 "piezas":[{"recorte":"remus","metros":[1260,1551],
   "grava":["340,285 240,200 430,127 628,158"],     claro, oscuro, verde y tierra, igual
   "pintura":["d9433f b1.6:625,1000 690,1130 740,1300"],     color y puntos
   "bloques":["1.1 32,165 120,262 383,540"],        piano suelto: ancho y puntos
   "viales":["3 1650,985 1720,965"],"lineas":["0.2 458,565 625,1202"],
   "pianos":["izq 1184 1368 1.2"],                  lado, metros y ancho
   "claroXY":["388,335 415,860 150,1205"],          asfalto por dentro de una curva cerrada
   "defensas":["600,600 540,590"],"acolchadas":["175,165 370,127"]}]}

Los puntos son píxeles del recorte. "b:x,y" es la línea blanca a esa altura de la vuelta y
"b1.3:x,y", 1,3 m por fuera. Entre dos puntos b se sigue la línea; entre los demás va recto
en planta. Una palabra sin coma cambia de recorte dentro de la pieza: vale el nombre de otro
recorte u "hoja:TRAMO", con los píxeles del panel izquierdo de hoja.png.
"metros" acota la búsqueda: es necesario donde la vuelta pasa cerca de sí misma. Admite
negativos para cruzar la meta.
Por dentro de una curva cerrada, más allá de su centro, no hay metro y lateral que valgan:
usa claroXY, que guarda los puntos sin convertir en el tramo donde empieza "metros".
A las superficies se les resta la calzada y un hueco junto a las defensas, y al asfalto,
la grava, para que no se solapen.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,sys
import numpy as np
from PIL import Image,ImageDraw
from capas import Vuelta,guardar,leer,rangos,raiz,sin_huecos,ANCHO,PM,MARGEN

PASO=6                          # metros entre puntos al pasar de planta a la vuelta
HUECO={False:.5,True:.9}        # a cada lado de una defensa rígida o acolchada
SUPERFICIES=("grava","claro","oscuro","verde","tierra")
CLAVES={"recorte","metros","pintura","bloques","viales","lineas","pianos","defensas","acolchadas","claroXY",*SUPERFICIES}

class Planta:
    def __init__(s,v,recortes):
        s.v=v;s.L=3*v.n;s.recortes=recortes;s.R=rangos(v)
    def pos(s,m,l):
        q=s.v.en(s.v.c,m);return q[:2]+l*q[2:4]
    def borde(s,m,k,fuera):
        return float(s.v.en(s.v.b,m)[k]+(2*k-1)*fuera)
    def abrir(s,recorte,x,y):
        """Píxel de un recorte a píxel global de zoom 19."""
        if recorte and recorte.startswith("hoja:"):
            a,b=s.R[recorte[5:]];return s.pos(a-9+y*(b-a+18)/1300,(x+MARGEN)/PM-ANCHO)
        if recorte not in s.recortes:raise ValueError(f"No existe el recorte {recorte}: créalo con ver")
        r=s.recortes[recorte];return np.array([r["x"]+x/r["escala"],r["y"]+y/r["escala"]])
    def vuelta(s,P,metros,cerca=None):
        """Metro y lateral de un punto global: el corte cuya normal pasa por él, el más próximo."""
        i=np.arange(int(np.floor(metros[0]/3))-1,int(np.ceil(metros[1]/3))+2);A=s.v.c[i%s.v.n];d=P-A[:,:2]
        cruz=d[:,0]*A[:,3]-d[:,1]*A[:,2];op=[]
        for k in np.flatnonzero(cruz[:-1]*cruz[1:]<=0):
            t=cruz[k]/(cruz[k]-cruz[k+1]) if cruz[k]!=cruz[k+1] else 0;q=A[k]*(1-t)+A[k+1]*t
            l=(P-q[:2])@q[2:4]/(q[2:4]@q[2:4]);m=(i[k]+t)*3
            # Fuera de una curva cerrada varios cortes ven el punto: seguir por donde se iba.
            op.append((abs(l)+(0 if cerca is None else .5*abs(m-cerca)),float(m),float(l)))
        if not op:raise ValueError(f"Un punto no cae en los metros {metros}")
        return min(op)[1:]
    def puntos(s,texto,recorte):
        r=[]
        for w in texto.split():
            if "," not in w:recorte=w;continue
            b,_,w=w.rpartition(":");x,y=map(float,w.split(","));r.append((b,s.abrir(recorte,x,y)))
        return r
    def linea(s,puntos,metros,cerrada=False):
        """Puntos [metro, lateral] densificados."""
        q=[("b",s.vuelta(P,metros)[0],float(b[1:] or -.4)) if b else ("",P) for b,P in puntos]
        libres=[s.vuelta(z[1],metros)[1] for z in q if not z[0]] or [s.vuelta(P,metros)[1] for _,P in puntos]
        k=int(np.sum(libres)>0);r=[];cerca=None
        en=lambda z:s.pos(z[1],s.borde(z[1],k,z[2])) if z[0] else z[1]
        for z,w in zip(q,(q[1:]+q[:1]) if cerrada else q[1:]):
            if z[0] and w[0]:
                n=max(1,int(abs(w[1]-z[1])/3))
                for t in np.arange(n)/n:cerca=z[1]+(w[1]-z[1])*t;r.append((cerca,s.borde(cerca,k,z[2]+(w[2]-z[2])*t)))
                continue
            A,B=en(z),en(w);largo=np.hypot(*(B-A))/np.hypot(*s.v.c[0,2:4]);n=max(1,int(largo/PASO))
            for i in range(n):
                p=(z[1],s.borde(z[1],k,z[2])) if z[0] and not i else s.vuelta(A+(B-A)*i/n,metros,cerca)
                cerca=p[0];r.append(p)
        if not cerrada:
            z=q[-1];r.append((z[1],s.borde(z[1],k,z[2])) if z[0] else s.vuelta(z[1],metros,cerca))
        return r
    def repartir(s,g):
        """Trozos de una geometría en [metro, lateral] por tramo, también a caballo de la meta."""
        from shapely.affinity import translate
        from shapely.geometry import box
        for dx in (-s.L,0,s.L):
            h=translate(g,dx) if dx else g
            for n,(a,b) in s.R.items():
                q=h.intersection(box(a,-900,b,900))
                if not q.is_empty:yield n,a,b,q
    def poligono(s,g,minima):
        for n,a,b,q in s.repartir(g):
            for h in sin_huecos(q):
                h=h.simplify(.12)
                if h.geom_type!="Polygon" or h.area<minima:continue
                r=[]
                for m,l in list(h.exterior.coords)[:-1]:
                    m=float(np.clip(round(m,1),a,b));k=int(l>0)
                    p=[m,"bd" if k else "bi"] if abs(l-s.borde(m,k,-.4))<.12 else [m,round(float(l),1)]
                    if not r or r[-1]!=p:r.append(p)
                # De una racha pegada a la línea bastan los extremos.
                racha=lambda p,z,q:isinstance(z[1],str) and p[1]==z[1]==q[1] and (z[0]-p[0])*(q[0]-z[0])>0
                yield n,[z for i,z in enumerate(r) if not racha(r[i-1],z,r[(i+1)%len(r)])]
    def tira(s,puntos):
        from shapely.geometry import LineString
        for n,_,_,q in s.repartir(LineString(puntos)):
            for h in getattr(q,"geoms",[q]):
                if h.geom_type=="LineString" and h.length>=1:yield n,[[round(float(m),1),round(float(l),2)] for m,l in h.simplify(.06).coords]

def compilar(p,datos):
    """Capas por tramo, en el formato de capas.py."""
    from shapely import make_valid
    from shapely.geometry import LineString,Polygon
    from shapely.ops import unary_union
    v,L=p.v,p.L;C={n:{"pianos":[],"defensas":[]} for n in p.R};G={k:[] for k in SUPERFICIES};pintura=[];tocados=set();vallas=[]
    poligonos=lambda g:unary_union([h for h in getattr(g,"geoms",[g]) if h.geom_type in("Polygon","MultiPolygon")])
    def cerrar(r):
        g=Polygon(r);return g if g.is_valid else poligonos(make_valid(g))
    def poner(n,capa,x):C[n].setdefault(capa,[]).append(x);tocados.add(n)
    for d in datos["piezas"]:
        if set(d)-CLAVES:raise ValueError("Capas desconocidas "+str(set(d)-CLAVES))
        metros=d.get("metros",[0,L]);leer_=lambda t:p.puntos(t,d.get("recorte"))
        partir=lambda t:t.split(" ",1)
        for k in SUPERFICIES:G[k]+=[cerrar(p.linea(leer_(t),metros,True)) for t in d.get(k,[])]
        for t in d.get("pintura",[]):
            color,t=partir(t);pintura.append((cerrar(p.linea(leer_(t),metros,True)),color))
        for t in d.get("bloques",[]):
            ancho,t=partir(t);eje=LineString([P for _,P in leer_(t)]);px=np.hypot(*v.c[0,2:4]);n=int(eje.length/px/2)
            for i in range(n):
                a,b=(np.array(eje.interpolate(2*j*px).coords[0]) for j in (i,i+1));u=b-a;w=np.array([-u[1],u[0]])/np.hypot(*u)*float(ancho)/2*px
                pintura.append((cerrar([p.vuelta(q,metros) for q in (a+w,b+w,b-w,a-w)]),("f4f3ee","d9433f")[i%2]))
        for k in ("viales","lineas"):
            for t in d.get(k,[]):
                ancho,t=partir(t)
                for n,r in p.tira(p.linea(leer_(t),metros)):poner(n,k,dict(p=r,ancho=float(ancho)))
        for k in ("defensas","acolchadas"):
            for t in d.get(k,[]):
                r=p.linea(leer_(t),metros);blanda=k=="acolchadas"
                vallas.append(LineString(r).buffer(HUECO[blanda],cap_style="flat"))
                for n,q in p.tira(r):poner(n,"defensas",dict(p=q,**({"acolchada":True} if blanda else {})))
        for t in d.get("claroXY",[]):
            n=next(n for n,(a,b) in p.R.items() if a<=metros[0]%L<b)
            poner(n,"claroXY",[[round(float(q),1) for q in P] for _,P in leer_(t)])
        for t in d.get("pianos",[]):
            lado,a,b,ancho=t.split()
            for n,(i,j) in p.R.items():
                x,y=max(i,float(a)),min(j,float(b))
                if y-x>=3:poner(n,"pianos",[lado,round(x),round(y),float(ancho)])
    # De -L a 2L, para las piezas que cruzan la meta.
    m=np.arange(-v.n,2*v.n+1);pista=Polygon([(3*i,v.b[i%v.n,0]+.4) for i in m]+[(3*i,v.b[i%v.n,1]-.4) for i in m[::-1]])
    fuera=unary_union([pista,*vallas]);U={k:unary_union(G[k]) for k in SUPERFICIES}
    grava=U["grava"].difference(fuera);oscuro=U["oscuro"].difference(unary_union([fuera,grava]));claro=U["claro"]
    f=datos.get("franja",0)
    if f:claro=unary_union([claro,pista.buffer(f).intersection(grava.buffer(f)),oscuro.buffer(f).intersection(grava.buffer(f))]);claro=claro.union(claro.buffer(f).intersection(grava.buffer(f)))
    claro=claro.difference(unary_union([fuera,grava,oscuro]))
    for k,g,minima in (("grava",grava,30),("oscuro",oscuro,5),("claro",claro,8),("verde",U["verde"].difference(fuera),8),("tierra",U["tierra"].difference(fuera),8)):
        # Sin las astillas que dejan las restas.
        g=unary_union([h for h in getattr(g,"geoms",[g]) if h.geom_type=="Polygon" and h.area>minima and not h.buffer(-.4).is_empty])
        for n,r in p.poligono(g,3):poner(n,k,r)
    for g,c in pintura:
        for n,r in p.poligono(g,1):poner(n,"pintura",dict(p=r,color=c))
    return {n:C[n] for n in p.R if n in tocados}

def ver(v,id,nombre,desde,hasta,fuera,contraste):
    from foto import FUENTES,bloque,fuente
    m=np.arange(desde,hasta+1,3);q=np.array([v.en(v.c,x) for x in m])
    P=np.concatenate([q[:,:2]+l*q[:,2:4] for l in (-fuera,fuera)])
    x0,y0=(np.floor(P.min(0)/256)).astype(int);x1,y1=(np.ceil(P.max(0)/256)).astype(int);f=fuente(id)
    if contraste:f=dict(FUENTES["esri"]["foto"],zoomMax=18)
    paso=4 if "cog" in f or "{caja}" in f["url"] else 1;im=Image.new("RGB",(256*int(x1-x0),256*int(y1-y0)))
    def pedir(t):x,y=t;return bloque(f,19,int(x),int(y),int(min(paso,x1-x)),int(min(paso,y1-y))),(256*int(x-x0),256*int(y-y0))
    with ThreadPoolExecutor(4) as pool:
        for t,donde in pool.map(pedir,[(x,y) for x in range(x0,x1,paso) for y in range(y0,y1,paso)]):im.paste(t,donde)
    a,b=np.floor(P.min(0)-[x0*256,y0*256]),np.ceil(P.max(0)-[x0*256,y0*256]);im=im.crop((*a,*b));o=np.array([x0,y0])*256+a
    escala=min(1,1500/max(im.size));im=im.resize((round(im.width*escala),round(im.height*escala)),Image.Resampling.LANCZOS);e=ImageDraw.Draw(im)
    en=lambda x,l:tuple((v.en(v.c,x)[:2]+l*v.en(v.c,x)[2:4]-o)*escala)
    for k in (0,1):e.line([en(x,v.en(v.b,x)[k]) for x in m],fill=(255,0,0))
    for x in range(int(np.ceil(desde/30)*30),int(hasta)+1,30):
        i,d=v.en(v.b,x);e.line([en(x,i),en(x,d)],fill=(255,255,0));e.text(en(x,(i+d)/2),str(x%(3*v.n)),fill=(255,255,0),font_size=18,anchor="mm",stroke_width=2,stroke_fill=(0,0,0))
    ruta=raiz/id/f"planta-{nombre}.png";im.save(ruta)
    lista=raiz/id/"planta.json";d=leer(lista) if lista.exists() else {}
    d[nombre]=dict(x=float(o[0]),y=float(o[1]),escala=escala);lista.write_text(json.dumps(d,indent=1),encoding="utf8")
    print(ruta,im.size,"%.2f m por píxel"%(1/np.hypot(*v.c[0,2:4])/escala))

LADO=750                        # píxeles de foto de cada recorte de la cuadrícula, que se amplía al doble
def cuadricula(v,id,desde,hasta,fuera):
    from colores import mosaico
    im,o=mosaico(v);m=np.arange(desde,hasta+1,3);A=np.array([v.en(v.c,x)[:2] for x in m])-o;px=np.hypot(*v.c[0,2:4]);paso=LADO-50
    lista=raiz/id/"planta.json";d=leer(lista) if lista.exists() else {};indice=im.copy();ei=ImageDraw.Draw(indice);n=0
    texto=lambda e,p,t,c,q=18:e.text(p,t,fill=c,font_size=q,anchor="mm",stroke_width=q//9,stroke_fill=(0,0,0))
    for f in range(int(np.ceil(im.height/paso))):
        for c in range(int(np.ceil(im.width/paso))):
            a=np.array([c,f])*paso
            # Distancia del recorte al eje: solo los que tocan la banda pedida.
            if np.hypot(*(np.maximum(0,np.maximum(a-A,A-a-LADO))).T).min()>fuera*px:continue
            k=im.crop((*a,*(a+LADO))).resize((2*LADO,2*LADO),Image.Resampling.BICUBIC);e=ImageDraw.Draw(k);nombre=f"g{f}-{c}";n+=1
            for g in range(100,2*LADO,100):
                for h in range(100,2*LADO,100):e.line([(g-4,h),(g+4,h)],fill=(255,0,255));e.line([(g,h-4),(g,h+4)],fill=(255,0,255))
                texto(e,(g,10),str(g),(255,255,0));texto(e,(22,g),str(g),(255,255,0))
            for x in range(int(np.ceil(desde/30)*30),int(hasta)+1,30):
                q=(v.en(v.c,x)[:2]-o-a)*2
                if (q>0).all() and (q<2*LADO).all():texto(e,tuple(q),str(x%(3*v.n)),(0,255,255))
            k.save(raiz/id/f"planta-{nombre}.png");d[nombre]=dict(x=float(o[0]+a[0]),y=float(o[1]+a[1]),escala=2)
            ei.rectangle((*a,*(a+LADO)),outline=(255,0,255),width=6);texto(ei,tuple(a+LADO//2),nombre,(255,255,0),110)
    lista.write_text(json.dumps(d,indent=1),encoding="utf8");indice.thumbnail((1500,1500));indice.save(raiz/id/"planta-indice.png")
    print(n,"recortes ·",raiz/id/"planta-indice.png")

def main(id,accion,*resto):
    v=Vuelta(id)
    if accion=="ver" and len(resto)>=3:
        nombre,desde,hasta=resto[:3]
        if nombre.startswith("hoja") or "," in nombre:raise SystemExit("Elige otro nombre de recorte")
        fuera=float(resto[resto.index("--fuera")+1]) if "--fuera" in resto else 90
        ver(v,id,nombre,float(desde),float(hasta),fuera,"--contraste" in resto)
    elif accion=="cuadricula":
        fuera=float(resto[resto.index("--fuera")+1]) if "--fuera" in resto else 80;q=[float(x) for x in resto[:2]] if len(resto)>1 and resto[0]!="--fuera" else [0,3*v.n]
        cuadricula(v,id,*q,fuera)
    elif accion=="aplicar" and len(resto)==1:
        lista=raiz/id/"planta.json"
        for n,a in compilar(Planta(v,leer(lista) if lista.exists() else {}),leer(resto[0])).items():guardar(n,a);print(n,{k:len(q) for k,q in a.items() if q})
    else:raise SystemExit(__doc__)

if __name__=="__main__":
    if len(sys.argv)<3:raise SystemExit(__doc__)
    main(*sys.argv[1:])
