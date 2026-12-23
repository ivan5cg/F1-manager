"""Propone gravas, escapatorias y pianos a partir de lo ya anotado, y lista las dudas.

Uso: python -B scripts/reconstruccion/borrador.py ID [TRAMO...]
     python -B scripts/reconstruccion/borrador.py ID medir
     python -B scripts/reconstruccion/borrador.py aprender ID [ID...]

ID        necesita bordes.json (bordes.py). Escribe scripts/reconstruccion/capas/
          TRAMO.json en los tramos sin anotar. Si pides un tramo ya revisado, deja
          la propuesta en comparativas-locales/TRAMO/borrador.json. Crea también
          comparativas-locales/ID/dudas.png y dudas.json, con lo que hay que mirar.
          La propuesta lleva "borrador":true. Quítalo al revisar el tramo: al
          repetir el comando, los tramos revisados del circuito enseñan al resto
          y los que siguen en borrador se rehacen.
medir     compara la propuesta con las capas anotadas, tramo a tramo y sin usar el
          propio tramo para aprender. Solo sirve en circuitos incluidos en muestras.npz.
aprender  recoge muestras de circuitos anotados, con su foto en local, y las pone en
          muestras.npz. Conserva las de los circuitos que no nombras. Solo guarda medidas de color y textura, no la foto.

Las defensas no se proponen. Los laterales van en metros, como en capas.py.
"""
from pathlib import Path
import json,sys
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from capas import Vuelta,guardar,leer,raiz

MUESTRAS=Path("scripts/reconstruccion/muestras.npz")
DS,DL,FUERA=.5,.25,45           # metros por fila y por columna, y alcance lateral
D=np.arange(.25,FUERA,DL)       # distancia a la línea blanca
CLASES=("resto","grava","pavimento")
POR_CLASE=800                   # muestras por tramo y clase
PESO=3                          # peso de lo aprendido en el propio circuito
AREA=40                         # m² mínimos de una pieza

class Foto:
    """Franja enderezada de un tramo, con el color relativo a su asfalto."""
    def __init__(f,v,n):
        p=v.plan[n];f.n=n;f.fin=p["fin"];f.ini=[0,*[q["fin"] for q in v.plan.values()]][list(v.plan).index(n)]
        t=leer(f"data/tramos/{n}.json")["teselas"];z=2**(19-t[4])
        f.rgb=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32)
        f.s=np.arange(f.ini+DS/2,f.fin,DS)
        k=(f.s/3)%v.n;i=k.astype(int);u=(k%1)[:,None]
        f.c=v.c[i]*(1-u)+v.c[(i+1)%v.n]*u;f.c[:,:2]=f.c[:,:2]/z-np.array(t[:2])*256;f.c[:,2:]/=z
        f.b=v.b[i]*(1-u)+v.b[(i+1)%v.n]*u
        # Color del asfalto a lo largo del tramo, para que sirva entre fotos distintas.
        cal=f.tomar(f.b.mean(1)[:,None]+np.linspace(-.3,.3,9)*np.ptp(f.b,axis=1)[:,None])
        f.asfalto=nd.gaussian_filter1d(np.median(cal,axis=1),40/DS,axis=0,mode="nearest")
        # Fuera del radio de la curva o más cerca de otra parte de la pista no es de este corte.
        from scipy.spatial import cKDTree
        f.arbol=cKDTree(v.c[:,:2]);f.v=v;f.z=z;f.t=np.array(t[:2])*256
    def xy(f,lat):
        return f.c[:,None,:2]+lat[...,None]*f.c[:,None,2:]
    def tomar(f,lat):
        q=f.xy(lat).transpose(2,0,1)[::-1]
        return np.stack([nd.map_coordinates(c,q,order=1,mode="nearest") for c in f.rgb.transpose(2,0,1)],-1)
    def franja(f,k):
        lado=2*k-1;lat=f.b[:,k][:,None]+lado*D[None]
        rel=f.tomar(lat)/np.maximum(20,f.asfalto)[:,None]
        # Un píxel negro del todo daría 0/0, y el suavizado lo extendería.
        media=np.maximum(1e-6,rel.mean(2));l=np.log(np.maximum(.1,media));cal=(rel[...,0]-rel[...,2])/media;ver=(rel[...,1]-(rel[...,0]+rel[...,2])/2)/media
        r=[]
        for q in (l,cal,ver):
            for m in (.4,1.2,3.5):r.append(nd.gaussian_filter(q,(m/DS,m/DL),mode="nearest"))
        for m in (.7,2,5):
            g=lambda q:nd.gaussian_filter(q,(m/DS,m/DL),mode="nearest")
            r.append(np.sqrt(np.maximum(0,g(l*l)-g(l)**2)))
        r.append(np.broadcast_to(D,l.shape))
        dist,cerca=f.arbol.query((f.xy(lat)+f.t)*f.z)
        delta=np.abs(cerca*3-f.s[:,None]);largo=3*f.v.n
        suyo=np.minimum(delta,largo-delta)<12
        # Al salir de la zona propia no se vuelve a entrar.
        return np.stack(r,-1).astype(np.float32),np.logical_and.accumulate(suyo,axis=1),lat
    def piano(f,k):
        lado=2*k-1;off=np.arange(-.4,3.2,.2)
        rel=f.tomar(f.b[:,k][:,None]+lado*off[None])/np.maximum(20,f.asfalto)[:,None]
        rojo=rel[...,0]-(rel[...,1]+rel[...,2])/2;l=np.log(np.maximum(.1,rel.mean(2)));r=[]
        # Los pianos alternan bloques cada 1 o 2 m; líneas, hierba y grava son continuas.
        # Se mide el vaivén a lo largo, no el tono, que cambia de una foto a otra.
        for q in (rojo,l):
            rizo=q-nd.gaussian_filter1d(q,3/DS,axis=0,mode="nearest")
            for a in (slice(1,5),slice(5,10),slice(10,18)):
                e=np.sqrt(nd.gaussian_filter1d((rizo[:,a].mean(1))**2,3/DS,mode="nearest"))
                r+=[e,nd.gaussian_filter1d(e,5/DS,mode="nearest")]
        for a in (slice(1,5),slice(5,10),slice(10,18)):
            m=rojo[:,a].mean(1);r+=[nd.gaussian_filter1d(m,2/DS,mode="nearest"),nd.gaussian_filter1d(m,7/DS,mode="nearest")]
        return np.stack(r,-1).astype(np.float32),rojo,off

def etiquetas(v,f,a,k):
    """Capas anotadas de un lado, en la rejilla de la franja."""
    lado=2*k-1;im=Image.new("L",(len(D),len(f.s)));e=ImageDraw.Draw(im)
    for capa,c in (("claro",2),("oscuro",2),("grava",1)):
        for p in a.get(capa,[]):
            nums=[q for _,q in p if not isinstance(q,str)]
            r=v.linea(p,True)
            if (np.sum(nums) if nums else r[0][1])*lado<=0:continue
            e.polygon([(((l-v.en(v.b,s)[k])*lado-D[0])/DL,(s-f.s[0])/DS) for s,l in r],fill=c)
    for q in a.get("viales",[]):
        r=v.linea(q["p"])
        if r[0][1]*lado>0:e.line([(((l-v.en(v.b,s)[k])*lado-D[0])/DL,(s-f.s[0])/DS) for s,l in r],fill=2,width=int(q["ancho"]/DL))
    y=np.array(im)
    # Las superficies anotadas en planta, vistas desde la franja.
    plano=Image.new("L",f.rgb.shape[1::-1]);e=ImageDraw.Draw(plano)
    for capa,c in (("claro",2),("oscuro",2),("grava",1)):
        for p in a.get(capa+"XY",[]):e.polygon([tuple(q) for q in np.array(p)/f.z-f.t],fill=c)
    q=np.rint(f.xy(f.b[:,k][:,None]+lado*D[None])).astype(int);plano=np.asarray(plano)
    z=plano[q[...,1].clip(0,plano.shape[0]-1),q[...,0].clip(0,plano.shape[1]-1)]
    return np.where(z,z,y)

def pianos_reales(f,a,k):
    r=np.zeros(len(f.s),np.uint8)
    for q in a.get("pianos",[]):
        if (q[0]=="der")==bool(k):r[(f.s>=q[1])&(f.s<=q[2])]=1
    return r

def muestrear(v,f,a):
    rng=np.random.default_rng(2026);X,Y,P,Q=[],[],[],[]
    for k in (0,1):
        x,suyo,_=f.franja(k);y=etiquetas(v,f,a,k)
        for c in range(3):
            i=np.flatnonzero((y==c)&suyo);i=rng.permutation(i)[:POR_CLASE//2]
            X.append(x.reshape(-1,x.shape[-1])[i]);Y.append(np.full(len(i),c,np.uint8))
        w,_,_=f.piano(k);P.append(w[::4]);Q.append(pianos_reales(f,a,k)[::4])
    return [np.concatenate(q) for q in (X,Y,P,Q)]

def aprender(ids):
    M,nombres=[],[]
    if MUESTRAS.exists():
        m=np.load(MUESTRAS)
        for j,n in enumerate(m["nombres"]):
            if n.rsplit("-",1)[0] in ids:continue
            a,b=m["G"]==j,m["H"]==j
            M.append((m["X"][a],m["Y"][a],m["P"][b],m["Q"][b]));nombres.append(str(n))
    for id in ids:
        v=Vuelta(id)
        for n in v.plan:
            ruta=Path(f"scripts/reconstruccion/capas/{n}.json")
            if not ruta.exists() or leer(ruta).get("borrador"):continue
            M.append(muestrear(v,Foto(v,n),leer(ruta)));nombres.append(n)
    grupo=lambda i:np.concatenate([np.full(len(m[i]),j,np.uint8) for j,m in enumerate(M)])
    X,Y,P,Q=[np.concatenate([m[i] for m in M]) for i in range(4)]
    np.savez_compressed(MUESTRAS,X=X.astype(np.float16),Y=Y,G=grupo(0),P=P.astype(np.float16),Q=Q,H=grupo(2),nombres=nombres)
    print(MUESTRAS,MUESTRAS.stat().st_size//1024,"KB",len(Y),"muestras de",len(nombres),"tramos")

def variar(X,columnas,rng):
    """Copias con otro contraste, para no depender de la exposición de cada foto."""
    r=[X]
    for _ in range(2):
        q=X.copy();q[:,columnas]*=np.exp(rng.uniform(-.5,.7,len(X)))[:,None];r.append(q)
    return np.concatenate(r)

def modelos(sin=None,extra=()):
    """Bosques de superficies y pianos. extra son muestras del propio circuito y mandan."""
    from sklearn.ensemble import ExtraTreesClassifier
    m=np.load(MUESTRAS);nombres=list(m["nombres"]);j=nombres.index(sin) if sin in nombres else -1
    a,b=m["G"]!=j,m["H"]!=j;rng=np.random.default_rng(2026);op=dict(min_samples_leaf=5,class_weight="balanced",random_state=2026,n_jobs=-1)
    def bosque(n,X,Y,col,i):
        X=variar(X.astype(np.float32),col,rng);Y=np.tile(Y,3);w=np.ones(len(Y))
        if extra:
            x=np.concatenate([e[i] for e in extra]);X=np.concatenate([X,x]);Y=np.r_[Y,np.concatenate([e[i+1] for e in extra])]
            w=np.r_[w,np.full(len(x),PESO*len(w)/len(x))]
        return ExtraTreesClassifier(n,**op).fit(X,Y,sample_weight=w)
    return bosque(60,m["X"][a],m["Y"][a],[0,1,2,9,10,11],0),bosque(100,m["P"][b],m["Q"][b],list(range(6,12)),2)

def superficies(f,k,bosque):
    x,suyo,lat=f.franja(k)
    p=np.zeros(x.shape[:2]+(3,),np.float32);p[...,0]=1;p[suyo]=bosque.predict_proba(x[suyo])
    p=np.stack([nd.gaussian_filter(p[...,c],(1.5/DS,1/DL),mode="nearest") for c in range(3)],-1)
    c=p.argmax(2);c[~suyo]=0
    limpio=np.zeros_like(c)
    for q in (1,2):
        m=nd.binary_opening(c==q,np.ones((5,7)));m=nd.binary_closing(np.pad(m,8),np.ones((9,9)))[8:-8,8:-8]&suyo
        limpio[m&(limpio==0)]=q
    return limpio,p,suyo

def poligonos(f,k,c,p):
    """Contornos simplificados en [metro, lateral], pegados a la línea si la tocan."""
    from rasterio.features import shapes
    from shapely.geometry import shape
    lado=2*k-1;r=[]
    for q,capa in ((1,"grava"),(2,"claro")):
        et,n=nd.label(c==q)
        for i in range(1,n+1):
            m=et==i;area=m.sum()*DS*DL
            # Una tira estrecha pegada a la línea es un piano.
            if area<AREA or area/(m.any(1).sum()*DS)<2.5:continue
            conf=float(p[...,q][m].mean())
            g=max((shape(s) for s,_ in shapes(m.astype(np.uint8),mask=m)),key=lambda s:s.area)
            g=g.simplify(2,preserve_topology=True);pts=[]
            for x,y in list(g.exterior.coords)[:-1]:
                s=min(f.fin,max(f.ini,round(f.ini+y*DS)));d=x*DL
                pts.append([s,"b" if d<1.2 else round(float(np.interp(s,f.s,f.b[:,k])+lado*d),1)])
            # Con todo pegado a la línea no hay superficie, y el lado saldría ambiguo.
            pts=[a for a,b in zip(pts,pts[-1:]+pts[:-1]) if a!=b]
            if len(pts)<3 or all(isinstance(l,str) for _,l in pts):continue
            r.append(dict(capa=capa,p=pts,conf=round(conf,2),area=round(area),s=[min(a[0] for a in pts),max(a[0] for a in pts)],lado=k))
    return r

def pianos(f,k,bosque):
    x,rojo,off=f.piano(k);p=nd.gaussian_filter1d(bosque.predict_proba(x)[:,1],3/DS,mode="nearest")
    m=nd.binary_closing(np.pad(p>.5,40),np.ones(int(8/DS)))[40:-40];et,n=nd.label(m);r=[]
    for i in range(1,n+1):
        q=np.flatnonzero(et==i)
        if len(q)*DS<10:continue
        # Ancho: hasta dónde llega el color de los bloques.
        perfil=np.percentile(rojo[q],85,axis=0);v=off>=.2;alto=perfil[v]>max(.12,.45*perfil[v].max())
        fin=np.argmin(alto) if not alto.all() else len(alto)
        ancho=float(np.clip(round(off[v][max(0,fin-1)]*2+.2)/2,1,3))
        s=[max(f.ini,round(f.s[q[0]])),min(f.fin,round(f.s[q[-1]]))]
        r.append(dict(capa="pianos",lado=k,s=s,ancho=ancho,conf=round(float(p[q].mean()),2)))
    return r

def proponer(f,bosques):
    piezas=[]
    for k in (0,1):
        c,p,_=superficies(f,k,bosques[0]);piezas+=poligonos(f,k,c,p)+pianos(f,k,bosques[1])
    return piezas

def puesta(q):
    # Las escapatorias aciertan poco: solo entran las claras. El resto, a dudas.
    # Una grava grande entra aunque sea dudosa: es peor omitirla que tener que quitarla.
    return q["conf"]>=dict(pianos=0,grava=.5 if q.get("area",0)>=300 else .6,claro=.8)[q["capa"]]

def capas(piezas):
    r=dict(borrador=True,pianos=[],grava=[],claro=[],defensas=[])
    for q in piezas:
        if q["capa"]=="pianos":r["pianos"].append([("izq","der")[q["lado"]],*q["s"],q["ancho"]])
        elif puesta(q):r[q["capa"]].append(q["p"])
    return r

def dudas(v,id,todo,fotos):
    """Lo poco fiable, ordenado y con un recorte por caso."""
    r=[]
    for n,piezas in todo.items():
        for q in piezas:
            # Lejos de la pista o muy dudoso no merece una mirada.
            minimo,limite={"pianos":(0,.75),"grava":(.5,.75),"claro":(.6,.8)}[q["capa"]]
            if q["capa"]!="pianos" and not any(l=="b" for _,l in q["p"]) and q["area"]<150 and not puesta(q):continue
            if minimo<=q["conf"]<limite:r.append(dict(tramo=n,tipo=q["capa"],s=q["s"],lado=q["lado"],conf=q["conf"],puesto=puesta(q)))
    b=leer(raiz/id/"bordes.json");i=0
    while i<len(b):
        j=i
        while j<len(b) and min(b[j]["conf"])<.5 and b[j]["tramo"]==b[i]["tramo"]:j+=1
        if j-i>=3:
            m=np.mean([x["conf"] for x in b[i:j]],axis=0)
            r.append(dict(tramo=b[i]["tramo"],tipo="borde",s=[b[i]["s"],b[j-1]["s"]],lado=int(m[1]<m[0]),conf=round(float(m.min()),2),puesto=True))
        i=max(j,i+1)
    r.sort(key=lambda q:({"borde":0,"grava":1,"pianos":2,"claro":3}[q["tipo"]],q["s"][0]))
    for i,q in enumerate(r):q["n"]=i+1
    (raiz/id/"dudas.json").write_text(json.dumps(r,ensure_ascii=False),encoding="utf8")
    W,H,C=300,300,6
    for antigua in (raiz/id).glob("dudas*.png"):antigua.unlink()
    for hoja in range(0,len(r),24):
        lote=r[hoja:hoja+24];im=Image.new("RGB",(W*C,(H+18)*int(np.ceil(len(lote)/C))));e=ImageDraw.Draw(im)
        for i,q in enumerate(lote):
            f=fotos[q["tramo"]];x,y=(i%C)*W,(i//C)*(H+18)
            m=(q["s"][0]+q["s"][1])/2;medio=float(np.clip((q["s"][1]-q["s"][0])/2+8,18,60));lado=2*q["lado"]-1
            ss=m+np.linspace(-medio,medio,H);lat=np.linspace(-medio,medio,W)+lado*min(medio*.6,20)
            c=np.array([v.en(v.c,s) for s in ss]);bb=np.array([v.en(v.b,s) for s in ss])
            xy=(c[:,None,:2]+lat[None,:,None]*c[:,None,2:])/f.z-f.t
            a=np.stack([nd.map_coordinates(g,xy.transpose(2,0,1)[::-1],order=1) for g in f.rgb.transpose(2,0,1)],-1)
            im.paste(Image.fromarray(np.clip(a,0,255).astype(np.uint8)),(x,y+18))
            X=lambda l:x+(l-lat[0])/(lat[-1]-lat[0])*W;Y=lambda s:y+18+(s-ss[0])/(ss[-1]-ss[0])*H
            for k in (0,1):e.line([(X(bb[t,k]),y+18+t) for t in range(0,H,4)],fill=(255,0,0))
            if q["tipo"]!="borde":
                g=next(g for g in todo[q["tramo"]] if g["s"]==q["s"] and g["capa"]==q["tipo"] and g["lado"]==q["lado"])
                if q["tipo"]=="pianos":p=[(s,v.en(v.b,s)[q["lado"]]+lado*g["ancho"]) for s in np.linspace(*q["s"],20)]
                else:p=v.linea(g["p"],True);p+=p[:1]
                p=[(min(x+W-1,max(x,X(l))),min(y+18+H-1,max(y+18,Y(s)))) for s,l in p]
                e.line(p,fill=(0,255,255),width=2)
            e.rectangle([x,y,x+W-1,y+17],fill=(20,20,20))
            e.text((x+3,y+3),f"{q['n']} {q['tipo']} {q['s'][0]}-{q['s'][1]} {('izq','der')[q['lado']]} {q['conf']}{'' if q['puesto'] else ' (sin poner)'}",fill=(255,255,0))
        im.save(raiz/id/f"dudas{'' if not hoja else '-'+str(hoja//24+1)}.png")
    return r

def medir(id):
    from shapely.geometry import Polygon
    v=Vuelta(id);M=np.zeros((3,3));K=np.zeros(4);Z=np.zeros(4,int);conocidos=set(np.load(MUESTRAS)["nombres"])
    for n in v.plan:
        if n not in conocidos:continue
        f=Foto(v,n);a=leer(f"scripts/reconstruccion/capas/{n}.json");bosques=modelos(n);m=np.zeros((3,3))
        for k in (0,1):
            c,_,suyo=superficies(f,k,bosques[0]);y=etiquetas(v,f,a,k)
            m+=np.bincount((3*y+c)[suyo],minlength=9).reshape(3,3)
            r=pianos_reales(f,a,k)>0;q=np.zeros(len(f.s),bool)
            for z in pianos(f,k,bosques[1]):q|=(f.s>=z["s"][0])&(f.s<=z["s"][1])
            K+=[(q&r).sum(),q.sum(),r.sum(),0]
        # Por piezas: gravas anotadas con al menos la mitad cubierta, y puestas que tocan una real.
        F=lambda ps:[Polygon(v.linea(p,True)).buffer(0) for p in ps]
        real=[g for g in F(a.get("grava",[])) if g.area>=AREA];prop=F([q["p"] for q in proponer(f,bosques) if q["capa"]=="grava" and puesta(q)])
        Z+=[sum(sum(g.intersection(h).area for h in prop)>=.5*g.area for g in real),len(real),
            sum(sum(g.intersection(h).area for h in real)>=.5*g.area for g in prop),len(prop)]
        M+=m;print(n,"acierto",round(np.trace(m)/m.sum(),2),flush=True)
    for c in (1,2):print(CLASES[c],"encuentra",round(M[c,c]/max(1,M[c].sum()),2),"acierta",round(M[c,c]/max(1,M[:,c].sum()),2))
    print("gravas enteras: encuentra",Z[0],"de",Z[1],"y acierta",Z[2],"de",Z[3])
    print("pianos encuentra",round(K[0]/K[2],2),"acierta",round(K[0]/K[1],2))

def main(id,lista):
    v=Vuelta(id);todo={};fotos={};extra=[];ruta=lambda n:Path(f"scripts/reconstruccion/capas/{n}.json")
    conocidos=set(np.load(MUESTRAS)["nombres"])
    revisados=[n for n in v.plan if ruta(n).exists() and not leer(ruta(n)).get("borrador")]
    for n in revisados:
        if n not in conocidos:extra.append(muestrear(v,Foto(v,n),leer(ruta(n))))
    if extra:print("Aprende también de",len(extra),"tramos revisados del circuito")
    bosques=modelos(extra=extra)
    for n in lista or v.plan:
        if n in revisados and not lista:continue
        fotos[n]=f=Foto(v,n);todo[n]=proponer(f,bosques)
        destino=ruta(n)
        if n in revisados:destino=raiz/n/"borrador.json";destino.write_text(json.dumps(capas(todo[n])),encoding="utf8")
        else:guardar(n,capas(todo[n]))
        print(n,{c:sum(q["capa"]==c and puesta(q) for q in todo[n]) for c in ("grava","claro","pianos")},"->",destino)
    r=dudas(v,id,todo,fotos)
    print("Dudas",len(r),{t:sum(q["tipo"]==t for q in r) for t in ("borde","grava","pianos","claro")})

if __name__=="__main__":
    if len(sys.argv)<2 or sys.argv[1]=="aprender" and len(sys.argv)<3:raise SystemExit(__doc__)
    if sys.argv[1]=="aprender":aprender(sys.argv[2:])
    elif sys.argv[2:]==["medir"]:medir(sys.argv[1])
    else:main(sys.argv[1],sys.argv[2:])
