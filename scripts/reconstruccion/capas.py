"""Anota pianos, escapatorias y defensas en metros de vuelta y laterales.

Uso: python -B scripts/reconstruccion/capas.py ID regla [TRAMO...]
     python -B scripts/reconstruccion/capas.py ID aplicar [TRAMO...]
     python -B scripts/reconstruccion/capas.py ID casar
     python -B scripts/reconstruccion/capas.py ID hoja TRAMO [TRAMO]
     python -B scripts/reconstruccion/capas.py ID lupa S0,S1,L0,L1 [...]
     python -B scripts/reconstruccion/capas.py ID pixeles FICHERO.json

regla    escribe comparativas-locales/TRAMO/regla.png, la foto enderezada con
         el metro de vuelta en vertical y el lateral en horizontal (negativo a
         la izquierda del piloto), y las dos líneas blancas medidas.
aplicar  convierte scripts/reconstruccion/capas/TRAMO.json en las capas del
         perfil data/tramos/TRAMO.json, sin tocar bordes ni controles, y dibuja
         comparativas-locales/TRAMO/anotada.png sobre la foto real.
         También actualiza regla-anotada.png con las mismas capas.

casar    iguala el extremo de las defensas que se encuentran en cada costura
         (menos de 6 m de separación) en las anotaciones de los dos vecinos.

hoja     junta una o dos reglas (la anotada si existe) en comparativas-locales/ID/hoja.png,
         a tamaño legible de una vez. Es la imagen sobre la que se anota.
lupa     amplía hasta cuatro ventanas de metro y lateral en comparativas-locales/ID/lupa.png,
         con las líneas medidas. Para dudas de menos de medio metro.
pixeles  crea capas/TRAMO.json desde puntos "x,y" leídos en hoja.png, sin convertir a mano:
         {"spa-02":{"panel":1,
           "pianos":["izq 30 365 1.2"],          lado, y inicial, y final, ancho
           "grava":["b,30 b,488 1475,488 1240,30"],   b es la línea blanca
           "viales":["2.3 1185,500 1300,1270"],  ancho en metros y puntos
           "pintura":["e0474f 1622,64 1700,120 1616,785"],
           "defensas":["1152,480 1281,1270"],"acolchadas":["1215,30 1222,172"]}}
         panel es la posición del tramo en la hoja (0 o 1). Admite las mismas capas
         que abajo. Sustituye la anotación de los tramos que nombra.

Requiere bordes.json (bordes.py). Formato de cada anotación, todo en metros:
{"pianos":[["der",610,668,1.6]],          lado, desde, hasta, ancho, bloque (1,5 m)
 "grava":[[[2370,"b"],[2370,-30],...]],   polígonos [metro, lateral]
 "claro":[...], "oscuro":[...], "verde":[...], "tierra":[...], "hierba":[...],
 "viales":[{"p":[[s,l],...],"ancho":4}],
 "lineas":[{"p":[[s,l],...],"ancho":0.2}],
 "pintura":[{"p":[[s,l],...],"color":"d9434a"}],   escapatorias pintadas
 "defensas":[{"p":[[s,l],...],"acolchada":true}]}
"claroXY", "gravaXY", "oscuroXY", "verdeXY" y "tierraXY" son polígonos en píxeles globales
de zoom 19, para explanadas a las que no llega el lateral, como el interior de Spoon. La
pintura los admite con "xy" en vez de "p". colores.py escribe así todas sus superficies.
"bordesXY":[{"lado":"der","p":[[x,y],...]}] sustituye un trozo de la línea blanca, en esos mismos
píxeles y en el sentido de la marcha. Es para la punta de una horquilla que queda más allá del
centro de giro del eje, donde metro y lateral no la describen (Shanghái).
hierba es la segada junto a la pista, para donde el terreno de alrededor es otro (las dunas de Zandvoort); verde es pintura.
claro es escapatoria de asfalto gris claro y oscuro el parche negro encima.
"b" (o "b1.5") es la línea blanca del lado del polígono más esos metros hacia
fuera. El lado lo dan los laterales numéricos, o "bi" y "bd" si hay duda.
"""
from pathlib import Path
import json,re,sys
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd

leer=lambda p:json.loads(Path(p).read_text(encoding="utf-8-sig"))
raiz=Path("comparativas-locales")
OSCURO=0x5f6164
VISTA=dict(grava=(240,200,60),claro=(80,190,255),oscuro=(40,40,220),verde=(0,255,140),tierra=(200,110,30),viales=(255,120,255),lineas=(255,255,255),defensas=(255,0,0),pianos=(255,60,160))

class Vuelta:
    """Posición global en teselas de zoom 19 para cualquier metro y lateral."""
    def __init__(s,id):
        s.id=id;s.plan=leer(f"data/tramos/vueltas/{id}.json");c=[]
        for n in s.plan:
            t=leer(f"data/tramos/{n}.json")["teselas"];f=2**(19-t[4])
            for q in leer(raiz/n/"eje.json")["cortes"][:-1]:
                c.append([(t[0]*256+q[1])*f,(t[1]*256+q[2])*f,q[3]*f,q[4]*f])
        s.c=np.array(c);s.n=len(c);b=leer(raiz/id/"bordes.json")
        s.b=np.array([[x["izq"],x["der"]] for x in b])
    def en(s,a,m):
        k=(m/3)%s.n;i=int(k);return a[i]*(1-k%1)+a[(i+1)%s.n]*(k%1)
    def lateral(s,m,l,lado):
        if not isinstance(l,str):return float(l)
        r=re.fullmatch(r"b([id]?)(-?[\d.]*)",l)
        if not r:raise ValueError("Lateral inválido "+l)
        lado={"i":-1,"d":1}.get(r[1],lado)
        if not lado:raise ValueError("Indica bi o bd")
        return float(s.en(s.b,m)[(lado+1)//2]+lado*float(r[2] or -.4))
    def linea(s,p,cerrada=False):
        """Densificar en [metro, lateral] para que siga la curva."""
        nums=[l for _,l in p if not isinstance(l,str)]
        lado=int(np.sign(np.sum(nums))) if nums else 0
        r=[]
        for (a,l),(b,q) in zip(p,(p[1:]+p[:1]) if cerrada else p[1:]):
            k=max(1,int(np.ceil(abs(b-a)/4)))
            for i in range(k):
                m=a+(b-a)*i/k;t=i/k
                r.append((m,(1-t)*s.lateral(m,l,lado)+t*s.lateral(m,q,lado)))
        if not cerrada:r.append((p[-1][0],s.lateral(p[-1][0],p[-1][1],lado)))
        return r
    def xy(s,r):
        out=[]
        for m,l in r:
            q=s.en(s.c,m);out.append([q[0]+l*q[2],q[1]+l*q[3]])
        return np.array(out)

def limpiar(xy,t,cerrada=False):
    f=2**(19-t[4]);r=[]
    for x,y in xy:
        p=[round(float(x/f-t[0]*256),2),round(float(y/f-t[1]*256),2)]
        if not r or np.hypot(p[0]-r[-1][0],p[1]-r[-1][1])>.6:r.append(p)
    if cerrada and len(r)>2 and np.hypot(r[0][0]-r[-1][0],r[0][1]-r[-1][1])<.6:r.pop()
    return r

def cinta(xy,ancho_px):
    d=np.gradient(xy,axis=0);n=np.stack([-d[:,1],d[:,0]],1)/np.maximum(1e-6,np.hypot(*d.T))[:,None]*ancho_px/2
    return np.vstack([xy+n,(xy-n)[::-1]])

def valido(p,n,capa):
    from shapely.geometry import Polygon
    g=Polygon(p)
    if g.is_valid:return [p]
    # Los cruces pequeños aparecen al plegar laterales grandes en curvas cerradas.
    g=g.buffer(0);partes=list(getattr(g,"geoms",[g]))
    print("AVISO",n,capa,"polígono con cruces, reparado en",len(partes),"partes")
    return [contorno(q) for q in partes if q.area>30]

def sin_huecos(g):
    """Parte un polígono con huecos en piezas simples, que es lo que admite el perfil."""
    from shapely.geometry import box
    r=[]
    for h in getattr(g,"geoms",[g]):
        if h.geom_type!="Polygon" or h.is_empty:continue
        if not h.interiors:r.append(h);continue
        x0,y0,x1,y1=h.bounds;x=h.interiors[0].centroid.x
        for q in (box(x0,y0,x,y1),box(x,y0,x1,y1)):r+=sin_huecos(h.intersection(q))
    return r

def contorno(h):
    r=[]
    for x,y in list(h.exterior.coords)[:-1]:
        p=[round(x,2),round(y,2)]
        if not r or np.hypot(p[0]-r[-1][0],p[1]-r[-1][1])>.05:r.append(p)
    return r

def compilar(v,n,m):
    a=leer(f"scripts/reconstruccion/capas/{n}.json");ruta=Path(f"data/tramos/{n}.json");d=leer(ruta);t=d["teselas"]
    px=1/m
    for q in a.get("bordesXY",[]):
        # Trozo de línea calcado en planta: sustituye los vértices que hay entre sus dos extremos.
        L=np.array(d[q["lado"]]);P=limpiar(q["p"],t);i,j=(int(np.hypot(*(L-np.array(z)).T).argmin()) for z in (P[0],P[-1]))
        d[q["lado"]]=[*L[:min(i,j)].tolist(),*P,*L[max(i,j)+1:].tolist()]
    def poli(capa):
        r=[]
        for p in a.get(capa,[]):r+=valido(limpiar(v.xy(v.linea(p,True)),t,True),n,capa)
        for p in a.get(capa+"XY",[]):r+=valido(limpiar(p,t,True),n,capa)
        return r
    d["pianos"]=[]
    for lado,s0,s1,ancho,*resto in a.get("pianos",[]):
        k=0 if lado=="izq" else 1;s=np.linspace(s0,s1,max(3,int((s1-s0)/3)+1))
        xy=v.xy([(q,v.en(v.b,q)[k]) for q in s]);g=np.gradient(xy,axis=0)
        nor=np.stack([-g[:,1],g[:,0]],1)/np.hypot(*g.T)[:,None]*(2*k-1)
        d["pianos"].append(dict(p=limpiar(xy+nor*(ancho/2+.05)*px,t),ancho=ancho,paso=(resto or [1.5])[0],rampa=4))
    d["grava"]=poli("grava");d["asfalto"]=[];d["verde"]=poli("verde")
    d["materiales"]=dict(pavimento=poli("claro"),tierra=poli("tierra"))
    if a.get("hierba") or a.get("hierbaXY"):d["materiales"]["hierba"]=poli("hierba")
    oscuro=poli("oscuro");d["extras"]=[]
    d["viales"]=[]
    for q in a.get("viales",[]):d["viales"]+=valido(limpiar(cinta(v.xy(v.linea(q["p"])),q["ancho"]*px),t,True),n,"viales")
    # Cada color recorta los anteriores: superpuestos parpadearían de lejos.
    from shapely.geometry import Polygon
    libres=[]
    for q in a.get("pintura",[]):
        g=Polygon(limpiar(q["xy"] if "xy" in q else v.xy(v.linea(q["p"],True)),t,True)).buffer(0)
        libres=[(c,h.difference(g)) for c,h in libres]+[(q["color"],g)]
    from shapely.ops import unary_union
    pintado=unary_union([g for _,g in libres]) if libres else None
    for p in oscuro:
        # El asfalto también parpadea bajo la pintura.
        partes=[p]
        if pintado and Polygon(p).buffer(0).intersects(pintado):
            partes=[contorno(h) for h in sin_huecos(Polygon(p).buffer(0).difference(pintado)) if h.area>=30]
        d["extras"]+=[dict(p=q,color=OSCURO,h=.022) for q in partes]
    for c,g in libres:
        for h in sin_huecos(g):
            if h.area>=30:d["extras"].append(dict(p=contorno(h),color=int(c,16),h=.027))
    for q in a.get("lineas",[]):
        # Pintura por encima de la calzada.
        d["extras"].append(dict(p=limpiar(cinta(v.xy(v.linea(q["p"])),q.get("ancho",.2)*px),t,True),color=0xf4f3e8,h=.047))
    d["defensas"]=[dict(p=limpiar(v.xy(v.linea(q["p"])),t),**({"acolchada":True} if q.get("acolchada") else {})) for q in a.get("defensas",[])]
    d["zonaSegura"]=zonas(v,a,t,n)
    ruta.write_text(json.dumps(d,ensure_ascii=False)+"\n",encoding="utf8")
    return d

def zonas(v,a,t,n):
    """Área entre la línea blanca y las defensas, con los huecos de acceso."""
    r=[]
    for lado in (-1,1):
        ps=sorted((sorted(q["p"],key=lambda x:x[0]) for q in a.get("defensas",[]) if q["p"][0][1]*lado>0),key=lambda p:p[0][0])
        ps+=[[p[-1],q[0]] for p,q in zip(ps,ps[1:]) if 0<q[0][0]-p[-1][0]<=60]
        for p in ps:
            if p[-1][0]-p[0][0]<2:continue
            b="bi" if lado<0 else "bd"
            r+=valido(limpiar(np.vstack([v.xy(v.linea(p)),v.xy(v.linea([[p[-1][0],b],[p[0][0],b]]))]),t,True),n,"zona segura")
    return r

def anotar(n,d):
    im=Image.open(raiz/n/"foto.png").convert("RGB");e=ImageDraw.Draw(im)
    tupla=lambda p:[tuple(q) for q in p]
    for capa,ps in (("claro",d["materiales"]["pavimento"]),("tierra",d["materiales"]["tierra"]),("grava",d["grava"]),("verde",d["verde"]),("viales",d["viales"]),("oscuro",[x["p"] for x in d["extras"]])):
        for p in ps:e.line(tupla(p+p[:1]),fill=VISTA[capa],width=3)
    for k in ("izq","der"):e.line(tupla(d[k]),fill=(255,255,0),width=2)
    for q in d["pianos"]:e.line(tupla(q["p"]),fill=VISTA["pianos"],width=5)
    for q in d["defensas"]:e.line(tupla(q["p"]),fill=VISTA["defensas"],width=4)
    im.thumbnail((1500,1500));im.save(raiz/n/"anotada.png")

def casar(v,id):
    N=list(v.plan);A={n:leer(f"scripts/reconstruccion/capas/{n}.json") for n in N}
    def cerca(n,m):
        return [(q["p"],k) for q in A[n].get("defensas",[]) for k in (0,-1) if abs(q["p"][k][0]-m)<=4]
    for i,n in enumerate(N):
        otro=N[(i+1)%len(N)];fin=v.plan[n]["fin"];ini=fin if otro!=N[0] else 0
        for p,k in cerca(n,fin):
            for q,j in cerca(otro,ini):
                a,b=p[k][1],q[j][1]
                if a*b<=0:continue
                if abs(a-b)>6:print("AVISO costura",fin,"defensas a",a,b);continue
                m=round((a+b)/2,2);p[k]=[fin,m];q[j]=[ini,m]
    for n in N:guardar(n,A[n])

ANCHO=48;PM=12
def regla(v,n,a=None):
    p=v.plan[n];t=leer(f"data/tramos/{n}.json")["teselas"];f=2**(19-t[4])
    fin=p["fin"];ini=[0,*[q["fin"] for q in v.plan.values()]][list(v.plan).index(n)]
    ki,kf=ini-9,fin+9;esc=1300/(kf-ki)
    foto=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32)
    filas=ki+(np.arange(int((kf-ki)*esc))+.5)/esc;lat=(np.arange(ANCHO*2*PM)+.5)/PM-ANCHO
    q=np.array([v.en(v.c,s) for s in filas])
    xy=(q[:,None,:2]+lat[None,:,None]*q[:,None,2:4])/f-np.array(t[:2])*256
    im=Image.fromarray(np.stack([nd.map_coordinates(b,xy.transpose(2,0,1)[::-1],order=1) for b in foto.transpose(2,0,1)],-1).astype(np.uint8))
    e=ImageDraw.Draw(im);P=lambda s,l:((l+ANCHO)*PM,(s-ki)*esc)
    for l in range(-45,46,5):
        for s in np.arange(ini,fin,30):e.line([P(s-1.5,l),P(s+1.5,l)],fill=(255,255,255))
        e.text((P(0,l)[0]-8,0),str(l),fill=(255,255,0),font_size=16)
    for s in range(int(np.ceil(ini/30)*30),fin+1,30):
        for l in range(-45,46,5):e.line([P(s,l-.5),P(s,l+.5)],fill=(255,255,255))
        e.text((2,P(s,0)[1]-8),str(s),fill=(255,255,0),font_size=16);e.text((im.width-42,P(s,0)[1]-8),str(s),fill=(255,255,0),font_size=16)
    for s in (ini,fin):e.line([P(s,-ANCHO),P(s,ANCHO)],fill=(255,0,255))
    if a:
        for capa in ("claro","tierra","grava","verde","oscuro"):
            for q in a.get(capa,[]):r=v.linea(q,True);e.line([P(*x) for x in r+r[:1]],fill=VISTA[capa],width=2)
        for q in a.get("pintura",[]):
            if "xy" in q:continue
            r=v.linea(q["p"],True);e.line([P(*x) for x in r+r[:1]],fill="#"+q["color"],width=2)
        for capa in ("viales","lineas","defensas"):
            for q in a.get(capa,[]):e.line([P(*x) for x in v.linea(q["p"])],fill=VISTA[capa],width=3)
        for lado,s0,s1,w,*_ in a.get("pianos",[]):
            k=lado=="der";e.line([P(s,v.en(v.b,s)[int(k)]+(1 if k else -1)*w/2) for s in np.linspace(s0,s1,40)],fill=VISTA["pianos"],width=4)
    else:
        for k in (0,1):e.line([P(s,v.en(v.b,s)[k]) for s in range(ini,fin+1,3)],fill=(255,0,0))
    im.save(raiz/n/("regla-anotada.png" if a else "regla.png"))

MARGEN=60;PANEL=2*ANCHO*PM-2*MARGEN    # la hoja recorta los bordes de la regla para caber sin reducirse
def rangos(v):
    fin=[p["fin"] for p in v.plan.values()];return dict(zip(v.plan,zip([0,*fin],fin)))

def hoja(v,id,lista):
    im=Image.new("RGB",(PANEL*len(lista),1300))
    for i,n in enumerate(lista):
        a=raiz/n/"regla-anotada.png"
        im.paste(Image.open(a if a.exists() else raiz/n/"regla.png").crop((MARGEN,0,MARGEN+PANEL,1300)),(PANEL*i,0))
    im.save(raiz/id/"hoja.png");print(raiz/id/"hoja.png",im.size,*lista)

def lupa(v,id,ventanas):
    R=rangos(v);W,H=460,900;im=Image.new("RGB",((W+10)*len(ventanas),H))
    for i,q in enumerate(ventanas):
        a,b,l0,l1=map(float,q.split(","));n=next(n for n,(u,w) in R.items() if u<=(a+b)/2<w)
        t=leer(f"data/tramos/{n}.json")["teselas"];f=2**(19-t[4]);foto=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32)
        s,lat=np.linspace(a,b,H),np.linspace(l0,l1,W);c=np.array([v.en(v.c,x) for x in s])
        xy=(c[:,None,:2]+lat[None,:,None]*c[:,None,2:4])/f-np.array(t[:2])*256
        p=Image.fromarray(np.stack([nd.map_coordinates(g,xy.transpose(2,0,1)[::-1],order=1) for g in foto.transpose(2,0,1)],-1).astype(np.uint8));e=ImageDraw.Draw(p)
        X=lambda l:(l-l0)/(l1-l0)*W;Y=lambda m:(m-a)/(b-a)*H;salto=5 if l1-l0>25 else 1
        for m in np.arange(np.ceil(a/10)*10,b,10):e.text((2,Y(m)-6),str(int(m)),fill=(255,255,0));e.line([(30,Y(m)),(40,Y(m))],fill=(255,255,0))
        for l in range(int(np.ceil(l0/salto))*salto,int(l1)+1,salto):e.line([(X(l),0),(X(l),14)],fill=(255,255,0));e.text((X(l)+2,12),str(l),fill=(0,255,255))
        for k in (0,1):e.line([(X(v.en(v.b,m)[k]),Y(m)) for m in np.arange(a,b,2)],fill=(255,0,0))
        im.paste(p,((W+10)*i,0))
    im.save(raiz/id/"lupa.png");print(raiz/id/"lupa.png")

def pixeles(v,datos):
    R=rangos(v)
    for n,d in datos.items():
        ini,fin=R[n];esc=1300/(fin-ini+18);x0=MARGEN-PANEL*d.get("panel",0)
        S=lambda y:min(fin,max(ini,round(ini-9+float(y)/esc)))
        def puntos(q):
            r=[]
            for z in q.split():
                x,y=z.split(",");p=[S(y),x if x[0]=="b" else round((float(x)+x0)/PM-ANCHO,1)]
                if not r or r[-1]!=p:r.append(p)
            return r
        a=dict(pianos=[[l,S(i),S(j),float(w)] for l,i,j,w in (q.split() for q in d.get("pianos",[]))])
        for c in ("grava","claro","oscuro","verde","tierra"):a[c]=[puntos(q) for q in d.get(c,[])]
        for c,k,tipo in (("pintura","color",str),("viales","ancho",float),("lineas","ancho",float)):
            a[c]=[dict(p=puntos(q.split(" ",1)[1]),**{k:tipo(q.split(" ",1)[0])}) for q in d.get(c,[])]
        a["defensas"]=[dict(p=puntos(q)) for q in d.get("defensas",[])]+[dict(p=puntos(q),acolchada=True) for q in d.get("acolchadas",[])]
        sobra=set(d)-set(a)-{"panel","acolchadas"}
        if sobra:raise ValueError(n+": capas desconocidas "+str(sobra))
        guardar(n,{c:q for c,q in a.items() if q or c=="defensas"});print(n,{c:len(q) for c,q in a.items() if q})

def guardar(n,a):
    ruta=Path(f"scripts/reconstruccion/capas/{n}.json");ruta.parent.mkdir(parents=True,exist_ok=True)
    ruta.write_text("{"+",\n ".join(json.dumps(k)+":"+("["+",\n  ".join(json.dumps(x) for x in q)+"]" if isinstance(q,list) else json.dumps(q)) for k,q in a.items())+"}\n",encoding="utf8")

if __name__=="__main__":
    if len(sys.argv)<3:raise SystemExit(__doc__)
    id,accion,*lista=sys.argv[1:];v=Vuelta(id)
    if accion not in ("regla","aplicar","casar","hoja","lupa","pixeles"):raise SystemExit(__doc__)
    if accion=="casar":casar(v,id);sys.exit()
    if accion=="hoja":hoja(v,id,lista);sys.exit()
    if accion=="lupa":lupa(v,id,lista);sys.exit()
    if accion=="pixeles":pixeles(v,leer(lista[0]));sys.exit()
    for n in lista or v.plan:
        if accion=="regla":regla(v,n);continue
        m19=leer(raiz/n/"eje.json")["m"]*2**(leer(f"data/tramos/{n}.json")["teselas"][4]-19)
        d=compilar(v,n,m19);anotar(n,d);regla(v,n,leer(f"scripts/reconstruccion/capas/{n}.json"))
        print(n,{k:len(d[k]) for k in ("pianos","grava","verde","viales","defensas","extras")},"claro",len(d["materiales"]["pavimento"]))
