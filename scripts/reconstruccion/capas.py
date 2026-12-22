"""Anota pianos, escapatorias y defensas en metros de vuelta y laterales.

Uso: python -B scripts/reconstruccion/capas.py ID regla [TRAMO...]
     python -B scripts/reconstruccion/capas.py ID aplicar [TRAMO...]
     python -B scripts/reconstruccion/capas.py ID casar

regla    escribe comparativas-locales/TRAMO/regla.png, la foto enderezada con
         el metro de vuelta en vertical y el lateral en horizontal (negativo a
         la izquierda del piloto), y las dos líneas blancas medidas.
aplicar  convierte scripts/reconstruccion/capas/TRAMO.json en las capas del
         perfil data/tramos/TRAMO.json, sin tocar bordes ni controles, y dibuja
         comparativas-locales/TRAMO/anotada.png sobre la foto real.
         También actualiza regla-anotada.png con las mismas capas.

casar    iguala el extremo de las defensas que se encuentran en cada costura
         (menos de 6 m de separación) en las anotaciones de los dos vecinos.

Requiere bordes.json (bordes.py). Formato de cada anotación, todo en metros:
{"pianos":[["der",610,668,1.6]],          lado, desde, hasta, ancho, bloque (1,5 m)
 "grava":[[[2370,"b"],[2370,-30],...]],   polígonos [metro, lateral]
 "claro":[...], "oscuro":[...], "verde":[...], "tierra":[...],
 "viales":[{"p":[[s,l],...],"ancho":4}],
 "lineas":[{"p":[[s,l],...],"ancho":0.2}],
 "pintura":[{"p":[[s,l],...],"color":"d9434a"}],   escapatorias pintadas
 "defensas":[{"p":[[s,l],...],"acolchada":true}]}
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
        s.plan=leer(f"data/tramos/vueltas/{id}.json");c=[]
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
    return [[[round(x,2),round(y,2)] for x,y in list(q.exterior.coords)[:-1]] for q in partes if q.area>30]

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

def compilar(v,n,m):
    a=leer(f"scripts/reconstruccion/capas/{n}.json");ruta=Path(f"data/tramos/{n}.json");d=leer(ruta);t=d["teselas"]
    px=1/m
    def poli(capa):
        r=[]
        for p in a.get(capa,[]):r+=valido(limpiar(v.xy(v.linea(p,True)),t,True),n,capa)
        return r
    d["pianos"]=[]
    for lado,s0,s1,ancho,*resto in a.get("pianos",[]):
        k=0 if lado=="izq" else 1;s=np.linspace(s0,s1,max(3,int((s1-s0)/3)+1))
        xy=v.xy([(q,v.en(v.b,q)[k]) for q in s]);g=np.gradient(xy,axis=0)
        nor=np.stack([-g[:,1],g[:,0]],1)/np.hypot(*g.T)[:,None]*(2*k-1)
        d["pianos"].append(dict(p=limpiar(xy+nor*(ancho/2+.05)*px,t),ancho=ancho,paso=(resto or [1.5])[0],rampa=4))
    d["grava"]=poli("grava");d["asfalto"]=[];d["verde"]=poli("verde")
    d["materiales"]=dict(pavimento=poli("claro"),tierra=poli("tierra"))
    d["extras"]=[dict(p=p,color=OSCURO,h=.022) for p in poli("oscuro")]
    d["viales"]=[]
    for q in a.get("viales",[]):d["viales"]+=valido(limpiar(cinta(v.xy(v.linea(q["p"])),q["ancho"]*px),t,True),n,"viales")
    # Cada color recorta los anteriores: superpuestos parpadearían de lejos.
    from shapely.geometry import Polygon
    libres=[]
    for q in a.get("pintura",[]):
        g=Polygon(limpiar(v.xy(v.linea(q["p"],True)),t,True)).buffer(0)
        libres=[(c,h.difference(g)) for c,h in libres]+[(q["color"],g)]
    for c,g in libres:
        for h in sin_huecos(g):
            if h.area>=30:d["extras"].append(dict(p=[[round(x,2),round(y,2)] for x,y in list(h.exterior.coords)[:-1]],color=int(c,16),h=.027))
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
    for n in N:Path(f"scripts/reconstruccion/capas/{n}.json").write_text(json.dumps(A[n],ensure_ascii=False).replace('], "','],\n "').replace(']}, {"p"',']},\n  {"p"')+"\n",encoding="utf8")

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
        for q in a.get("pintura",[]):r=v.linea(q["p"],True);e.line([P(*x) for x in r+r[:1]],fill="#"+q["color"],width=2)
        for capa in ("viales","lineas","defensas"):
            for q in a.get(capa,[]):e.line([P(*x) for x in v.linea(q["p"])],fill=VISTA[capa],width=3)
        for lado,s0,s1,w,*_ in a.get("pianos",[]):
            k=lado=="der";e.line([P(s,v.en(v.b,s)[int(k)]+(1 if k else -1)*w/2) for s in np.linspace(s0,s1,40)],fill=VISTA["pianos"],width=4)
    else:
        for k in (0,1):e.line([P(s,v.en(v.b,s)[k]) for s in range(ini,fin+1,3)],fill=(255,0,0))
    im.save(raiz/n/("regla-anotada.png" if a else "regla.png"))

if __name__=="__main__":
    if len(sys.argv)<3:raise SystemExit(__doc__)
    id,accion,*lista=sys.argv[1:];v=Vuelta(id)
    if accion=="casar":casar(v,id);sys.exit()
    for n in lista or v.plan:
        if accion=="regla":regla(v,n);continue
        m19=leer(raiz/n/"eje.json")["m"]*2**(leer(f"data/tramos/{n}.json")["teselas"][4]-19)
        d=compilar(v,n,m19);anotar(n,d);regla(v,n,leer(f"scripts/reconstruccion/capas/{n}.json"))
        print(n,{k:len(d[k]) for k in ("pianos","grava","verde","viales","defensas","extras")},"claro",len(d["materiales"]["pavimento"]))
