"""Anota las superficies de una vuelta por su color en la foto, dentro de lo que cierran las defensas.

Uso: python -B scripts/reconstruccion/colores.py ID FICHERO.json [--ver] [--paleta] [--solo TRAMO,...]

Sirve cuando el asfalto, la arena y la pintura tienen colores bien separados (Baréin). Las
defensas y los pianos se calcan a mano, con los mismos puntos que planta.py:

{"alcance":70,                         metros desde el eje como máximo
 "alcances":[[1500,1600,85]],          excepciones, por metros de vuelta
 "hierba":"contraste",                 opcional: otra foto de fuentes.json donde la hierba está verde; ahí manda "fondo" (Portimão)
 "colores":{"oscuro":[[70,72,65]],     capa de capas.py o "pintura:RRGGBB", y sus colores en la foto
            "grava":[[245,240,210]],
            "fondo":[[92,100,58]]},    lo que no se dibuja, porque ya lo pone el motor (la hierba)
 "soloEn":{"verde":[[5160,955]]},     metros donde puede aparecer una capa
 "sinSuperficies":[[5300,490,1,11]],   metros, lado (-1 o 1) y lateral desde el que no se dibuja (y hasta el
                                       que no, si se añade otro: deja libre el carril de boxes)
 "islas":{"grava":150},                 manchas sueltas de una capa que se quitan por debajo de esos m²
 "finas":{"radio":0.3,"minimo":8,       pintura con detalle (Austin): dentro de "zonas" se conserva
          "capas":["pintura:e6e6e2"],   lo que mida más de dos radios y "minimo" m². "capas" son las
          "zonas":[["abs","1,2 3,4"]]}, que solo pueden salir ahí: recorte y puntos de cada zona
 "alisar":0.35,                         metros que se redondean los contornos, para que no queden dentados
 "redondeo":2,                          opcional: metros que se puede comer de cada lado al redondear las esquinas
                                        de los contornos ya simplificados, para que las curvas no queden poligonales
 "hueco":[0.32,0.7],"estrecho":0.12,     con muros pegados a la línea (Yeda): hueco a cada lado de la defensa rígida y de
                                        la acolchada, y media anchura mínima de una superficie, en metros
 "sinDefensas":[[372,425,1]],           metros y lado donde una defensa estorba al carril de boxes
 "piezas":[{"recorte":"a1","metros":[600,960],
   "defensas":["1,2 3,4"],"acolchadas":[...],"cierres":[...],
   "lineas":["0.2 5,6 7,8"],              pintura blanca sobre la calzada: ancho y puntos
   "bordes":["der 1,2 3,4 5,6"],          trozo de línea blanca calcado ("bordesXY" de capas.py)
   "bloques":["1.1 2.4 1,2 3,4"],          piano suelto, como el de un enlace: ancho y largo del bloque, y eje
   "coloresBloques":["d9b04a","262522"],  opcional: los dos colores de esos bloques (Mugello)
   "parches":["d9534c 1,2 3,4 5,6"],     pintura puesta a mano que no pasa por el tamaño mínimo (Mugello);
                                       cada polígono, dentro de un solo tramo
   "forzadas":["oscuro 1,2 3,4 5,6"],     capa puesta a mano donde el color engaña
   "pianos":["izq 607 727 1.5 2.4"]}]}       lado, metros, ancho y, si se sabe, largo del bloque

El recorte "abs" son píxeles globales de zoom 19: no dependen de los recortes locales ni del
encaje, así que el fichero se puede guardar en git (colores-bahrein.json).
"cierres" son límites sin defensa: tapan los huecos de los accesos de servicio.
Desde la calzada se rellena todo lo que no corta una defensa o un cierre. Las líneas, los
coches, las sombras de los postes y los pianos toman la superficie de alrededor.
--paleta lista los colores que hay dentro, para elegir los prototipos.
--ver escribe comparativas-locales/ID/colores.png con el resultado sobre la foto.
Une los extremos de defensas y cierres separados menos de 4 m y lista los demás que quedan
sueltos: por ahí se puede escapar el relleno.
Sustituye capas/TRAMO.json. Después, capas.py ID casar y capas.py ID aplicar.
"""
from concurrent.futures import ThreadPoolExecutor
import sys
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Polygon,shape
from shapely.ops import nearest_points,unary_union
from shapely.validation import make_valid
from capas import Vuelta,guardar,leer,raiz,sin_huecos
from planta import Planta,HUECO

MINIMO=dict(pintura=7,oscuro=12,grava=12)
SUAVE=.35                       # metros que puede moverse un contorno al simplificarlo

def mosaico(v,otra=None):
    """Las fotos de los tramos en una sola imagen de zoom 19, hasta 120 m del eje. Con otra, las de esa clave de fuentes.json."""
    T=[(n,leer(f"data/tramos/{n}.json")["teselas"]) for n in v.plan]
    x0,y0=min(t[0] for _,t in T),min(t[1] for _,t in T);x1,y1=max(t[0]+t[2] for _,t in T),max(t[1]+t[3] for _,t in T)
    im=Image.new("RGB",(256*(x1-x0),256*(y1-y0)));hay={(t[0]+i,t[1]+j) for _,t in T for i in range(t[2]) for j in range(t[3])}
    if otra:hay=set()
    for n,t in T:
        if t[4]!=19:raise SystemExit("Necesita fotos de zoom 19")
        if not otra:im.paste(Image.open(raiz/n/"foto.png").convert("RGB"),(256*(t[0]-x0),256*(t[1]-y0)))
    # Solo lo que queda cerca de la vuelta.
    o=np.array([x0,y0])*256;P=v.c[:,:2]-o;lejos=120*np.hypot(*v.c[0,2:4])
    a=np.maximum(0,P.min(0)-lejos).astype(int);b=np.minimum(im.size,P.max(0)+lejos).astype(int)
    # Las escapatorias anchas se salen de las fotos de los tramos (Lusail): se bajan las teselas que faltan.
    from foto import FUENTES,bloque,fuente
    f=FUENTES[v.id][otra] if otra else fuente(v.id);arbol=cKDTree(v.c[:,:2]);cache=raiz/v.id/(otra or "teselas");cache.mkdir(exist_ok=True)
    faltan=[(x,y) for x in range(x0,x1) for y in range(y0,y1) if (x,y) not in hay and arbol.query([256*x+128,256*y+128])[0]<lejos+181]
    def pedir(q):
        r=cache/("%d-%d.png"%q)
        if not r.exists():bloque(f,19,*q).save(r)
        return Image.open(r)
    with ThreadPoolExecutor(6) as pool:
        for q,k in zip(faltan,pool.map(pedir,faltan)):im.paste(k,(256*(q[0]-x0),256*(q[1]-y0)))
    return im.crop((*a,*b)),o+a

def lab(a):
    a=np.asarray(a,np.float32)/255;a=np.where(a>.04045,((a+.055)/1.055)**2.4,a/12.92)
    q=a@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]],np.float32)/np.array([.9505,1,1.089],np.float32)
    f=np.where(q>.008856,np.cbrt(q),7.787*q+16/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)

def linea(p,arbol,m,P,px):
    """Trozos [metro, lateral] de una línea en planta. Cada punto va al corte más próximo, y
    donde eso salta de una parte de la vuelta a otra la línea se parte."""
    g=LineString(P);n=max(1,int(np.ceil(g.length/px/1.5)));r=[[]]
    for i in range(n+1):
        q=np.array(g.interpolate(i/n,normalized=True).coords[0]);x=m[arbol.query(q)[1]]
        # En la meta el metro sigue más allá de 0 o de la vuelta para no cortar la línea.
        if r[-1]:x+=p.L*round((r[-1][-1][0]-x)/p.L)
        try:z=p.vuelta(q,[x-6,x+6])
        except ValueError:z=(x,float((q-p.pos(x,0))@(p.pos(x,1)-p.pos(x,0))/px/px))
        if r[-1] and abs(z[0]-r[-1][-1][0])>9:r.append([])
        r[-1].append((*z,*q))
    # capas.py une los puntos en recta de metro y lateral, que en planta es una curva: se alarga
    # cada paso mientras no se aparte 8 cm de la línea calcada.
    def separa(a,b):
        return max(np.hypot(*(p.pos(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f)-np.array(z[2:]))) for f,z in b[4]) if b[4] else 0
    s=[]
    for q in r:
        if len(q)<2:continue
        k=[0];i=1
        while i<len(q):
            j=i
            while j+1<len(q):
                a,b=q[k[-1]],q[j+1];n=j+1-k[-1]
                if separa(a,(*b,[(h/n,q[k[-1]+h]) for h in range(1,n)]))>.08*px:break
                j+=1
            k.append(j);i=j+1
        s.append([q[x][:2] for x in k])
    return s

def redondear(g,corte,fija):
    """Redondea las esquinas (Chaikin) sin comerse más de "corte" de cada lado: los lados largos siguen rectos.
    Las esquinas que señale "fija" se quedan: son las costuras, donde la mancha sigue en el tramo de al lado."""
    def anillo(a):
        P=np.array(a.coords)[:-1];quieta=fija(P)
        for k in range(3):
            L=[np.roll(P,q,0)-P for q in (1,-1)]
            P=np.stack([P+D*(~quieta*np.minimum(.25,corte/2**k/np.maximum(1e-9,np.hypot(*D.T))))[:,None] for D in L],1).reshape(-1,2)
            quieta=np.repeat(quieta,2)
        return P
    return Polygon(anillo(g.exterior),[anillo(h) for h in g.interiors])

def sin_rendijas(g,px,fino=.35):
    """Tapa los huecos tan pequeños o finos que no llegan a superficie: cada uno partiría la pieza en dos."""
    r=[]
    for h in getattr(g,"geoms",[g]):
        if h.geom_type!="Polygon":continue
        r.append(Polygon(h.exterior,[w for w in h.interiors if Polygon(w).area>=5*px*px and not Polygon(w).buffer(-fino*px).is_empty]))
    return unary_union(r)

def unir(lineas,suelto=lambda i,j,r:None):
    """Uniones entre extremos separados menos de 4 m. Avisa de cada extremo que queda más lejos."""
    r=[]
    for i,l in enumerate(lineas):
        for j,P in ((0,l.interpolate(0)),(-1,l.interpolate(l.length))):
            d,q=min(((P.distance(q),w) for w,q in enumerate(lineas) if w!=i),default=(np.inf,None))
            if 2<d<=16:r.append((tuple(P.coords[0]),tuple(nearest_points(P,lineas[q])[1].coords[0])))
            elif d>16:suelto(i,j,d)
    return r

def tiras(p,r,quitar):
    from shapely.geometry import box
    g=LineString(r)
    for a,b,lado in quitar:
        for x in (-p.L,0,p.L):g=g.difference(box(a+x,min(0,lado*900),b+x,max(0,lado*900)))
    for h in getattr(g,"geoms",[g]):
        if h.length<1:continue
        for n,_,_,q in p.repartir(h):
            for w in getattr(q,"geoms",[q]):
                if w.geom_type=="LineString":yield n,[[round(float(m),2),round(float(l),2)] for m,l in w.coords]

def main(id,ruta,*op):
    v=Vuelta(id);datos=leer(ruta);lista=raiz/id/"planta.json"
    p=Planta(v,{**(leer(lista) if lista.exists() else {}),"abs":dict(x=0,y=0,escala=1)});px=np.hypot(*v.c[0,2:4])
    hueco=dict(zip((False,True),datos["hueco"])) if "hueco" in datos else HUECO;fino=datos.get("estrecho",.35)
    im,o=mosaico(v);W,H=im.size;C={n:{"pianos":[],"defensas":[]} for n in p.R}
    m=np.arange(v.n*4)*.75;eje=np.array([v.en(v.c,x)[:2] for x in m]);todo=cKDTree(eje)
    muro=Image.new("L",(W,H));e=ImageDraw.Draw(muro);vallas=[];lineas=[];forzadas=[];sueltos=[]
    for d in datos["piezas"]:
        for k in ("defensas","acolchadas","cierres"):
            for t in d.get(k,[]):
                q=p.puntos(t,d.get("recorte"));e.line([tuple(P-o) for _,P in q],fill=255,width=4);lineas.append((k,t,LineString([P-o for _,P in q])))
                if k=="cierres":continue
                blanda=k=="acolchadas"
                vallas.append(LineString([P-o for _,P in q]).buffer(hueco[blanda]*px,cap_style="flat"))
                for n,x in [z for r in linea(p,todo,m,[P for _,P in q],px) for z in tiras(p,r,datos.get("sinDefensas",[]))]:
                    # Una punta suelta al otro lado de la costura no llega a defensa.
                    if LineString(x).length>=2.5:C[n]["defensas"].append(dict(p=x,**({"acolchada":True} if blanda else {})))
        for t in d.get("lineas",[]):
            w,q=t.split(" ",1);q=[P for _,P in p.puntos(q,d.get("recorte"))]
            for r in linea(p,todo,m,q,px):
                for n,x in tiras(p,r,[]):
                    if LineString(x).length>=1:C[n].setdefault("lineas",[]).append(dict(p=x,ancho=float(w)))
        for t in d.get("bordes",[]):
            lado,q=t.split(" ",1);q=[P for _,P in p.puntos(q,d.get("recorte"))];s_=m[todo.query(q[len(q)//2])[1]]
            C[next(n for n,(i,j) in p.R.items() if i<=s_<j)].setdefault("bordesXY",[]).append(dict(lado=lado,p=[[round(float(z),1) for z in P] for P in q]))
        for t in d.get("bloques",[]):
            ancho,largo,q=t.split(" ",2);g=LineString([P for _,P in p.puntos(q,d.get("recorte"))]);k=max(2,round(g.length/px/float(largo)))
            for i in range(k):
                a,b=(np.array(g.interpolate(j/k,normalized=True).coords[0]) for j in (i,i+1));w=np.array([a[1]-b[1],b[0]-a[0]])/np.hypot(*(b-a))*float(ancho)/2*px;s_=m[todo.query((a+b)/2)[1]]
                sueltos.append((next(n for n,(x,y) in p.R.items() if x<=s_<y),dict(xy=[[round(float(z),1) for z in P] for P in (a+w,b+w,b-w,a-w)],color=d.get("coloresBloques",("f4f3ee","d9433f"))[i%2])))
        for t in d.get("parches",[]):
            color,q=t.split(" ",1);q=np.array([P for _,P in p.puntos(q,d.get("recorte"))]);s_=m[todo.query(q.mean(0))[1]]
            sueltos.append((next(n for n,(x,y) in p.R.items() if x<=s_<y),dict(xy=[[round(float(z),1) for z in P] for P in q],color=color)))
        for t in d.get("forzadas",[]):
            c,q=t.split(" ",1);forzadas.append((c,[tuple(P-o) for _,P in p.puntos(q,d.get("recorte"))]))
        for t in d.get("pianos",[]):
            lado,a,b,w,*bloque=t.split()
            for n,(i,j) in p.R.items():
                x,y=max(i,float(a)),min(j,float(b))
                if y-x>=3:C[n]["pianos"].append([lado,round(x),round(y),float(w),*map(float,bloque)])
    for a,b in unir([l for _,_,l in lineas],lambda i,j,r:print("Extremo suelto:",lineas[i][0],lineas[i][1].split()[j],"de",lineas[i][1][:60],"a %.0f px"%r)):e.line([a,b],fill=255,width=4)
    # Calzada, y metro de la vuelta más próximo a cada píxel.
    L=[[v.c[i,:2]+v.b[i,k]*v.c[i,2:4]-o for i in range(v.n)] for k in (0,1)]
    pista=Image.new("L",(W,H));e=ImageDraw.Draw(pista)
    for i in range(v.n):
        j=(i+1)%v.n;e.polygon([tuple(q) for q in (L[0][i],L[0][j],L[1][j],L[1][i])],fill=255)
    pista=np.asarray(pista)>0;muro=np.asarray(muro)>0
    arbol=cKDTree(eje-o)
    alcance=np.full(len(m),float(datos.get("alcance",70)))
    for a,b,x in datos.get("alcances",[]):alcance[(m>=a)&(m<=b)]=x
    Y,X=np.mgrid[0:H,0:W];dist,cerca=arbol.query(np.stack([X.ravel(),Y.ravel()],-1),distance_upper_bound=alcance.max()*px,workers=-1)
    dentro=(np.isfinite(dist)&(dist<=np.r_[alcance,0][cerca]*px)).reshape(H,W)
    valla=Image.new("L",(W,H));e=ImageDraw.Draw(valla)
    for g in vallas:
        for h in getattr(g,"geoms",[g]):e.polygon([tuple(q) for q in h.exterior.coords],fill=255)
    valla=np.asarray(valla)>0
    libre=nd.binary_propagation(pista,mask=dentro&~muro)
    # Color: prototipo más próximo; lo ambiguo y lo que tapa el piano se rellena después.
    claves=[];P=[]
    for c,t in datos["colores"].items():
        for q in t:claves.append(c);P.append(q)
    capas=list(datos["colores"]);foto=np.asarray(im.filter(ImageFilter.MedianFilter(5)))[libre]
    A=lab(foto)*np.array([.6,1,1]);B=lab(np.array(P))*np.array([.6,1,1])
    if "--paleta" in op:
        from sklearn.cluster import KMeans
        q=foto[:: max(1,len(foto)//60000)];r=KMeans(20,n_init=2,random_state=0).fit(q)
        for x,k in sorted(zip(r.cluster_centers_.round().astype(int).tolist(),np.bincount(r.labels_)),key=lambda z:-z[1]):print(x,k)
    dd=np.stack([np.sum((A-b)**2,-1) for b in B],-1);s=np.r_[m,-1][cerca.reshape(H,W)[libre]]
    if datos.get("hierba"):
        # Verde de planta: más verde que rojo y con menos azul que rojo. La pintura verde tira a azul.
        r,g,b=(nd.gaussian_filter(np.asarray(c,np.float32),2)[libre] for c in mosaico(v,datos["hierba"])[0].split());planta=(g-r>3)&(g-b>22)&(b<r)
        # Donde se tocan dos pinturas, la mezcla también parece hierba.
        pinta=np.zeros((H,W),bool);pinta[libre]=np.array([c.startswith("pintura:") for c in claves])[dd.argmin(-1)]
        planta&=~nd.binary_dilation(nd.binary_opening(pinta,iterations=2),iterations=int(1.4*px))[libre]
        dd[planta]+=1e6;dd[:,[i for i,q in enumerate(claves) if q=="fondo"]]-=np.where(planta,1e6,0)[:,None]
    finas=datos.get("finas");fina=np.zeros((H,W),np.uint8)
    if finas:
        fina[libre]=np.array([capas.index(c) for c in claves])[dd.argmin(-1)]
        dd[:,[i for i,q in enumerate(claves) if q in finas.get("capas",[])]]+=1e9
    for c,zonas in datos.get("soloEn",{}).items():
        z=np.zeros(len(s),bool)
        for a,b in zonas:z|=(s>=a)&(s<=b) if a<=b else (s>=a)|(s<=b)
        dd[:,[i for i,q in enumerate(claves) if q==c]]+=np.where(z,0,1e9)[:,None]
    k=np.zeros((H,W),np.uint8);k[libre]=np.array([capas.index(c) for c in claves])[dd.argmin(-1)]
    duda=~libre;duda[libre]=dd.min(-1)>26**2
    borde=nd.binary_dilation(pista,iterations=int(1.1*px))&~pista
    tapa=Image.new("L",(W,H));e=ImageDraw.Draw(tapa)
    for n in C:
        for lado,a,b,w,*_ in C[n]["pianos"]:
            j=int(lado=="der");s=np.arange(a-2,b+2.1,2);q=np.array([v.en(v.c,x) for x in s]);l=np.array([v.en(v.b,x)[j] for x in s])
            f=lambda z:q[:,:2]+(l+(2*j-1)*z)[:,None]*q[:,2:4]-o
            e.polygon([tuple(z) for z in np.vstack([f(0),f(w+1.2)[::-1]])],fill=255)
    duda|=borde|pista|(np.asarray(tapa)>0)|nd.binary_dilation(muro,iterations=int(1.3*px))
    # Quitar lo más estrecho que un vial: líneas, sombras y coches.
    r=int(1.1*px);disco=np.hypot(*np.mgrid[-r:r+1,-r:r+1])<=r;firme=np.zeros((H,W),bool);clase=np.zeros((H,W),np.uint8)
    for i in range(len(capas)):
        a=nd.binary_opening((k==i)&~duda,disco);clase[a]=i;firme|=a
    idx=nd.distance_transform_edt(~firme,return_distances=False,return_indices=True);clase=clase[tuple(idx)]
    from rasterio.features import shapes,sieve
    clase=sieve(clase,int(22*px*px))        # manchas de menos de 22 m²
    # La sombra de la cabeza de un foco parece asfalto: fuera las islas de menos de 35 m².
    i=capas.index("oscuro") if "oscuro" in capas else -1;et,n=nd.label((clase==i)&libre);isla=(np.bincount(et.ravel())<35*px*px)[et]&(et>0)
    clase=clase[tuple(nd.distance_transform_edt(isla,return_distances=False,return_indices=True))]
    for c,q in datos.get("islas",{}).items():
        et,n=nd.label((clase==capas.index(c))&libre);isla=(np.bincount(et.ravel())<q*px*px)[et]&(et>0)
        clase=clase[tuple(nd.distance_transform_edt(isla,return_distances=False,return_indices=True))]
    if finas:
        zona=Image.new("L",(W,H));e=ImageDraw.Draw(zona)
        for corte,q in finas["zonas"]:e.polygon([tuple(P-o) for _,P in p.puntos(q,corte)],fill=255)
        zona=(np.asarray(zona)>0)&libre;r=max(1,round(finas["radio"]*px));disco=np.hypot(*np.mgrid[-r:r+1,-r:r+1])<=r+.3
        firme=np.zeros((H,W),bool);tapado=pista|nd.binary_dilation(pista,iterations=1)|nd.binary_dilation(muro,iterations=int(1.3*px))
        for i in range(len(capas)):firme|=nd.binary_opening((fina==i)&zona&~tapado,disco)
        fina=fina[tuple(nd.distance_transform_edt(~firme,return_distances=False,return_indices=True))]
        # Tapar con lo de fuera lo que no es zona, para que las manchas del borde no cuenten como sueltas.
        clase=np.where(zona,sieve(np.where(zona,fina,clase).astype(np.uint8),int(finas["minimo"]*px*px)),clase)
    for c,q in forzadas:
        a=Image.new("L",(W,H));ImageDraw.Draw(a).polygon(q,fill=255);clase[np.asarray(a)>0]=capas.index(c)
    if datos.get("alisar"):
        mejor=np.zeros((H,W),np.float32);nueva=clase.copy()
        for i in range(len(capas)):
            a=nd.gaussian_filter((clase==i).astype(np.float32),datos["alisar"]*px);z=a>mejor;nueva[z]=i;mejor[z]=a[z]
        clase=nueva
    # Cada superficie, en el tramo del corte más próximo. La pintura recorta al asfalto y este a la arena.
    s=np.r_[m,-1][cerca.reshape(H,W)];lado=np.zeros((H,W),np.int8);q=np.r_[eje,eje[:1]]-o
    z=np.minimum(cerca.reshape(H,W),len(m)-1);N=np.array([v.en(v.c,x)[2:4] for x in m])[z]
    lat=((X-q[z,0])*N[...,0]+(Y-q[z,1])*N[...,1])/px**2
    ok=libre&~pista&~valla
    for x0,x1,k,l,*h in datos.get("sinSuperficies",[]):
        t=(s>=x0)&(s<=x1) if x0<=x1 else (s>=x0)|(s<=x1);ok&=~(t&(lat*k>l)&(lat*k<(h[0] if h else 9e9)))
    calzada=unary_union([Polygon([tuple(L[0][i]),tuple(L[0][(i+1)%v.n]),tuple(L[1][(i+1)%v.n]),tuple(L[1][i])]).buffer(0) for i in range(v.n)]).buffer(-.35*px)
    vallado=unary_union(vallas)
    orden=lambda c:["pintura","verde","oscuro","claro","tierra","grava"].index(c.split(":")[0])
    dibujadas=[c for c in capas if c!="fondo"]
    for n,(a,b) in p.R.items():
        if "--solo" in op and n not in op[op.index("--solo")+1].split(","):continue
        # Un paso de más antes de la costura: simplificadas por separado, dos piezas dejarían ver el césped.
        suyo=ok&(s>=a-.75)&(s<b);i,j=np.nonzero(suyo)
        if not len(i):guardar(n,C[n]);continue
        y0,x0=max(0,i.min()-4),max(0,j.min()-4);corte=np.s_[y0:i.max()+5,x0:j.max()+5]
        g=np.where(suyo,clase+1,0)[corte].astype(np.uint8)
        # Llevar cada clase bajo la línea blanca y la defensa, para que no quede rendija.
        libre_=(pista|valla|muro)[corte]&nd.binary_dilation(g>0,iterations=3);idx=nd.distance_transform_edt(g==0,return_distances=False,return_indices=True)
        g=np.where(libre_,g[tuple(idx)],g);caja_=Polygon([(x0-9,y0-9),(x0+g.shape[1]+9,y0-9),(x0+g.shape[1]+9,y0+g.shape[0]+9),(x0-9,y0+g.shape[0]+9)])
        ocupado=calzada.intersection(caja_).union(vallado.intersection(caja_))
        for c in sorted(dibujadas,key=orden):
            k=capas.index(c);tipo,_,color=c.partition(":")
            U=[]
            if "redondeo" in datos:vecino=nd.binary_dilation(((clase==k)&ok)[corte]&~suyo[corte],iterations=4)
            def fija(P):
                x,y=np.clip((P-(x0,y0)).astype(int),0,np.array(vecino.shape[::-1])-1).T
                return vecino[y,x]
            for h,_ in shapes(g,mask=g==k+1):
                h=shape(h);h=Polygon([(x+x0,y+y0) for x,y in h.exterior.coords],[[(x+x0,y+y0) for x,y in w.coords] for w in h.interiors])
                if h.area<MINIMO.get(tipo,10)*px*px:continue
                h=h.simplify(SUAVE*px)
                if "redondeo" in datos:h=redondear(h,datos["redondeo"]*px,fija)
                U.append(make_valid(h))
            U=unary_union(U).buffer(.1*px,join_style="mitre");q=U.difference(ocupado);ocupado=ocupado.union(U)
            for h in sin_huecos(sin_rendijas(make_valid(q.simplify(.12*px)),px,fino)):
                if h.geom_type!="Polygon" or h.area<5*px*px or h.buffer(-fino*px).is_empty:continue
                r=[[round(float(z),1) for z in P+o] for P in np.array(h.exterior.coords)[:-1]]
                if color:C[n].setdefault(tipo,[]).append(dict(xy=r,color=color))
                else:C[n].setdefault(tipo+"XY",[]).append(r)
        # Los bloques van encima de la pintura calcada por color, sin pasar por su tamaño mínimo.
        C[n].setdefault("pintura",[]).extend(q for k,q in sueltos if k==n)
        guardar(n,C[n]);print(n,{c:len(q) for c,q in C[n].items() if q},flush=True)
    if "--ver" in op:
        T_=np.array([[int(c[-6:][i:i+2],16) for i in (0,2,4)] if ":" in c else dict(oscuro=(95,97,100),claro=(119,121,118),grava=(191,171,138),verde=(39,124,99),tierra=(175,148,114),fondo=(60,150,40))[c] for c in capas],np.uint8)
        a=np.asarray(im).copy();z=libre&~pista;a[z]=(.25*a[z]+.75*T_[clase[z]]).astype(np.uint8);a[muro]=(255,0,0)
        Image.fromarray(a).save(raiz/id/"colores.png");print(raiz/id/"colores.png",im.size)

if __name__=="__main__":
    if len(sys.argv)<3:raise SystemExit(__doc__)
    main(*sys.argv[1:])
