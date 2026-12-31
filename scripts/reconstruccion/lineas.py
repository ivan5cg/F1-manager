"""Mide en la foto las líneas, los pianos y las franjas pintadas, y encaja por el peor punto.

Uso: python -B scripts/reconstruccion/lineas.py ID encaje [--sin DESDE,HASTA,LADO]... [--guardar]
     python -B scripts/reconstruccion/lineas.py ID guias [--sin DESDE,HASTA,LADO]... [--guardar [--forzar]]
     python -B scripts/reconstruccion/lineas.py ID pianos
     python -B scripts/reconstruccion/lineas.py ID franjas FICHERO.json

Sirve cuando el asfalto es más oscuro que lo que tiene al lado. En Lusail los bordes quedan a
menos de 0,5 m de los revisados en el 96 % de los cortes. En Baréin y Silverstone, solo en dos
de cada tres: ahí usa bordes.py. Necesita los ejes, las fotos de zoom 19 y bordes.json
(bordes.py), aunque sea provisional.

encaje   propone la entrada de GEOREF_BASE que menos calzada quita en el peor punto, y la
         compara con la actual y con la que solo reduce la media. Con --guardar la escribe y
         rehace los ejes. Después hay que volver a bajar las fotos (foto.py) y a medir. Pesa mucho
         los peores cortes, no solo el peor: avisa si el máximo no baja del actual.
guias    busca en cada corte el primer salto de oscuro a claro, y en los pianos de bloques el
         canto interior del bloque. Escribe comparativas-locales/ID/guias.json y lista los
         metros que ha tenido que interpolar. --sin deja fuera un trozo donde no hay línea, como
         la salida de boxes (LADO es izq o der). --guardar lo copia a guias-bordes-ID.json; si ya
         existe hace falta --forzar, porque puede llevar correcciones a mano.
pianos   busca los pianos por la alternancia de sus bloques. Escribe pianos.json, con las
         cadenas que admite colores.py: lado, metros, ancho y largo del bloque.
franjas  mide las bandas pintadas pegadas a la línea, con los colores "pintura:RRGGBB" del
         fichero de colores.py. Escribe franjas-pintadas.json, con las "forzadas" listas para pegar.

Todo son propuestas: míralas con capas.py ID lupa antes de darlas por buenas. Los tramos con
sombras, coches o rótulos se confunden.
"""
from pathlib import Path
import json,re,subprocess,sys,shutil
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from capas import Vuelta,leer,raiz

LADOS=("izq","der")
D=np.arange(-24,24.01,.1)       # laterales que se miran en cada corte
SALTO=16                        # diferencia de brillo que cuenta como línea
MITAD=6                         # media calzada que se quiere tener a cada lado del eje

def cortes(v):
    """Metro de cada corte y su perfil de color, promediado 2 m en el sentido de la marcha."""
    S=[];R=[];ini=0
    for n,p in v.plan.items():
        t=leer(f"data/tramos/{n}.json")["teselas"]
        if t[4]!=19:raise SystemExit("Necesita fotos de zoom 19")
        foto=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32).max(-1);s=np.arange(ini,p["fin"],3);a=0
        for ds in (-1,-.5,0,.5,1):
            c=np.array([v.en(v.c,x+ds) for x in s]);xy=c[:,None,:2]+D[None,:,None]*c[:,None,2:4]-np.array(t[:2])*256
            a=a+nd.map_coordinates(foto,xy.transpose(2,0,1)[::-1],order=1,mode="nearest")/5
        S.append(s);R.append(a);ini=p["fin"]
    return np.concatenate(S),np.concatenate(R)

def saltos(l):
    """Primer salto de oscuro a claro a cada lado, a media altura, siguiendo el centro de la pista."""
    n=len(l);r=np.zeros((n,2));centro=0.
    for i in [*range(n),*range(n)]:          # dos vueltas, para no depender del arranque
        base=np.percentile(l[i,np.abs(D-centro)<2.2],30);k0=np.abs(D-centro).argmin()
        for k,d in ((0,-1),(1,1)):
            j=k0+20*d
            while 0<j<len(D)-1 and l[i,j]<=base+SALTO:j+=d
            # El halo de una pintura viva adelanta el arranque: vale el cruce a media altura.
            y=l[i,np.clip(np.arange(j,j+13*d,d),0,len(D)-1)];pico=y[0]
            for e in y[1:]:
                if e<pico-6:break
                pico=max(pico,e)
            medio=base+max(SALTO,(pico-base)/2)
            while 0<j<len(D)-1 and l[i,j]<medio:j+=d
            r[i,k]=D[j]
        if 9<np.ptp(r[i])<18:centro=.7*centro+.3*r[i].mean()
    return r

def completar(s,r,largo,sin=()):
    """Quita los cortes que se salen de sus vecinos y los interpola. Devuelve también cuáles eran."""
    r=r.copy()
    for a,b,k in sin:r[(s>=a)&(s<=b) if a<=b else (s>=a)|(s<=b),k]=np.nan
    n=len(s);j=(np.arange(n)[:,None]+np.arange(-7,8))%n;med=np.full(r.shape,np.nan)
    for k in (0,1):
        w=r[j,k];v=~np.isnan(w).all(1);med[v,k]=np.nanmedian(w[v],1)
    malo=~(np.abs(r-med)<.7);r[malo]=np.nan
    for k in (0,1):
        v=~malo[:,k]
        if not v.any():raise SystemExit("No se encuentra el borde "+LADOS[k])
        r[:,k]=np.interp(s,np.r_[s[v]-largo,s[v],s[v]+largo],np.tile(r[v,k],3))
    return nd.median_filter(r,(3,1),mode="wrap"),malo

def buscar_pianos(v,im,o,B):
    """[lado, desde, hasta, ancho, bloque] de cada piano, con B los bordes de cada corte."""
    paso=.4;s=np.arange(0,3*v.n,paso);C=np.array([v.en(v.c,x) for x in s]);E=np.array([v.en(B,x) for x in s]);L=np.arange(-.6,3.4,.2);r=[]
    for k in (0,1):
        P=C[:,None,:2]+(E[:,k][:,None]+(2*k-1)*L)[...,None]*C[:,None,2:4]-o
        a=nd.map_coordinates(im.min(-1),P.transpose(2,0,1)[::-1],order=1)
        f=nd.gaussian_filter1d(a,1,axis=0,mode="wrap")-nd.gaussian_filter1d(a,8,axis=0,mode="wrap")
        e=np.sqrt(nd.gaussian_filter1d(f**2,10,axis=0,mode="wrap"));et,n=nd.label(nd.binary_closing(e.max(1)>22,iterations=15))
        for i in range(1,n+1):
            q=np.flatnonzero(et==i);x,y=s[q[0]]+4,s[q[-1]]-4
            if y-x<12:continue
            m=e[q].mean(0);alto=m>.5*m.max();z=np.abs(np.fft.rfft(f[q,m.argmax()]*np.hanning(len(q)),4096))
            periodo=paso*4096/(z[40:].argmax()+40);ancho=round(alto.sum()*.2,1)
            # Un piano empieza en la línea y repite cada 3 a 8 m. Lo demás son rótulos, coches y postes.
            if L[alto.argmax()]>.7 or not 3<=periodo<=8 or not .6<=ancho<=2.6:continue
            r.append([LADOS[k],round(x),round(y),ancho,round(periodo/2,1)])
    return r

def cantos(v,im,o,s,r,pianos):
    """Lleva el borde al canto interior de los bloques blancos. La ventana abarca un periodo entero."""
    r=r.copy();mueve=[];luz=im.max(-1)
    for lado,a,b,_,bloque in pianos:
        k=LADOS.index(lado);g=2*k-1
        for i in np.flatnonzero((s>=a+3)&(s<=b-3)):
            L=r[i,k]+g*np.arange(-1.6,1.61,.1);c=np.array([v.en(v.c,x) for x in s[i]+np.arange(-bloque-.2,bloque+.21,.4)])
            xy=c[:,None,:2]+L[None,:,None]*c[:,None,2:4]-o;y=np.percentile(nd.map_coordinates(luz,xy.transpose(2,0,1)[::-1],order=1),85,axis=0)
            base,top=y[:5].min(),y.max()
            if top-base<60:continue
            n=L[(y>(base+top)/2).argmax()]-g*.05;mueve.append(g*(n-r[i,k]));r[i,k]=n
    return r,mueve

def ajustar(X,N,r,modo):
    """Similitud (dx, dy, giro, escala) en metros que centra el eje entre los bordes r."""
    from scipy.optimize import minimize
    def mover(p):
        d=np.stack([p[0]-p[2]*X[:,1]+p[3]*X[:,0],p[1]+p[2]*X[:,0]+p[3]*X[:,1]],1);return r-(d*N).sum(1)[:,None]
    def coste(p):
        q=mover(p);c=np.abs(q.mean(1))
        return np.mean(np.sqrt(1+(c/.5)**2)-1) if modo=="media" else np.mean(falta(q)**6)**(1/6)+.15*c.mean()
    e=np.array([1,1,1e-3,1e-3]);op=dict(maxiter=4000,xatol=1e-4,fatol=1e-6);x=np.zeros(4)
    # El de la media es un buen punto de partida para el otro.
    if modo!="media":x=ajustar(X,N,r,"media")[0]/e
    p=minimize(lambda q:coste(q*e),x,method="Nelder-Mead",options=op).x*e
    return p,mover(p)

def falta(r):
    """Metros de calzada que faltan a un lado del eje para tener MITAD."""
    return np.maximum(0,MITAD-np.minimum(-r[:,0],r[:,1]))

def encaje(v,sin,guardar):
    s,l=cortes(v);r=saltos(l);w=np.ptp(r,axis=1);m=1/np.hypot(*v.c[0,2:4])
    ok=(np.abs(w-np.median(w))<2)&(np.abs(r-nd.median_filter(r,(9,1),mode="wrap")).max(1)<.8)
    for a,b,_ in sin:ok&=~((s>=a)&(s<=b) if a<=b else (s>=a)|(s<=b))
    ruta=Path("src/ui/editor/datosCircuitosEditor.ts");texto=ruta.read_text(encoding="utf8");fila=re.compile(r"\b"+v.id+r": \{([^}]*)\}")
    g={k:float(x) for k,x in re.findall(r"(\w+): (-?[\d.]+)",fila.search(texto)[1])};mundo=256*2**19
    o=np.array([(g["lon"]+180)/360,(1-np.arcsinh(np.tan(np.radians(g["lat"])))/np.pi)/2])*mundo;X=(v.c[:,:2]-o)*m;N=v.c[:,2:4]*m
    print(ok.sum(),"cortes válidos de",len(ok))
    def linea(nombre,p,q):
        c=np.abs(q.mean(1));f=falta(q);z=(o+p[:2]/m)/mundo
        t=v.id+": { lat: %.6f, lon: %.6f, rot: %.2f, scale: %.4f }"%(np.degrees(np.arctan(np.sinh(np.pi*(1-2*z[1])))),z[0]*360-180,g.get("rot",0)+np.degrees(p[2]),g.get("scale",1)/(1+p[3]))
        print("%-7s centro medio %.2f, p95 %.2f, máx %.2f | falta calzada p99 %.2f, máx %.2f en %d m | %s"%(nombre,c.mean(),np.percentile(c,95),c.max(),np.percentile(f,99),f.max(),s[ok][f.argmax()],t));return t,f.max()
    _,antes=linea("actual",np.zeros(4),r[ok]);linea("media",*ajustar(X[ok],N[ok],r[ok],"media"));t,ahora=linea("peor",*ajustar(X[ok],N[ok],r[ok],"peor"))
    if ahora>=antes:print("AVISO: el máximo no baja del actual")
    if guardar:
        ruta.write_text(fila.sub(lambda _:t,texto,count=1),encoding="utf8")
        subprocess.run([shutil.which("npx") or "npx","tsx","scripts/reconstruccion/preparar-vuelta.ts",v.id],check=True,stderr=subprocess.DEVNULL)
        print("Guardado «peor». Vuelve a bajar las fotos y a medir los bordes.")

def rachas(s,malo):
    i=np.flatnonzero(malo)
    return [(int(s[q[0]]),int(s[q[-1]])) for q in np.split(i,np.flatnonzero(np.diff(i)>1)+1)] if len(i) else []

def guias(v,sin,guardar,forzar):
    from colores import mosaico
    destino=Path("scripts/reconstruccion")/f"guias-bordes-{v.id}.json"
    if guardar and destino.exists() and not forzar:raise SystemExit(f"{destino} ya existe y puede llevar correcciones a mano. Usa --forzar para sustituirlo.")
    s,l=cortes(v);r,malo=completar(s,saltos(l)+[-.1,.1],3*v.n,sin)
    im,o=mosaico(v);im=np.asarray(im,np.float32);r,mueve=cantos(v,im,o,s,r,buscar_pianos(v,im,o,r));w=np.ptp(r,axis=1)
    print("Ancho p1/p50/p99",*np.percentile(w,[1,50,99]).round(1),"· pianos: canto corregido en",len(mueve),"cortes"+(", mediana %.2f m, p5/p95 %.2f/%.2f"%(np.median(mueve),*np.percentile(mueve,[5,95])) if mueve else ""))
    for k in (0,1):print("Interpolado",LADOS[k],*("%d-%d"%q for q in rachas(s,malo[:,k]) if q[1]-q[0]>=9))
    texto=json.dumps([[int(a),round(float(b),2),round(float(c),2)] for a,(b,c) in zip(s,r) if a%6==0])
    (raiz/v.id/"guias.json").write_text(texto,encoding="utf8");print(raiz/v.id/"guias.json")
    if guardar:destino.write_text(texto,encoding="utf8");print(destino)

def pianos(v):
    from colores import mosaico
    im,o=mosaico(v);r=[" ".join(map(str,q)) for q in buscar_pianos(v,np.asarray(im,np.float32),o,v.b)]
    (raiz/v.id/"pianos.json").write_text(json.dumps(r,indent=1),encoding="utf8");print(*r,sep="\n")

def franjas(v,ruta):
    from colores import lab,mosaico
    colores=leer(ruta)["colores"];K=[c for c,t in colores.items() for _ in t];Q=lab(np.array([q for t in colores.values() for q in t]))
    im,o=mosaico(v);im=np.asarray(im,np.float32);s=np.arange(0,3*v.n,2.);d=np.arange(0,16,.25);r=[]
    C=np.array([v.en(v.c,x) for x in s]);B=np.array([v.en(v.b,x) for x in s])
    for k in (0,1):
        P=C[:,None,:2]+(B[:,k][:,None]+(2*k-1)*d)[...,None]*C[:,None,2:4]-o
        a=np.stack([nd.map_coordinates(im[...,c],P.transpose(2,0,1)[::-1],order=1) for c in range(3)],-1);a=nd.median_filter(a,(3,1,1))
        z=np.array(K)[((lab(a)[:,:,None]-Q)**2).sum(-1).argmin(-1)];col=[];fin=np.zeros(len(s))
        for i in range(len(s)):
            # Por debajo de 1,5 m manda el piano.
            q=[c for c in z[i,6:20] if c.startswith("pintura:")];c=max(set(q),key=q.count) if len(q)>=2 else "";col.append(c)
            if c:
                j=np.flatnonzero(z[i]==c);u=j[0]
                for w in j:u=w if w-u<=3 else u
                fin[i]=d[u]+.2
        col=np.array(col);i=0
        while i<len(s):
            j=i
            while j+1<len(s) and (col[j+1]==col[i] or j+4<len(s) and (col[j+1:j+5]==col[i]).any()):j+=1
            if col[i] and s[j]-s[i]>=8:
                m=col[i:j+1]==col[i];w=np.where(m,fin[i:j+1],np.median(fin[i:j+1][m]));w=nd.gaussian_filter1d(nd.median_filter(w,7,mode="nearest"),2,mode="nearest");r.append((LADOS[k],col[i],s[i:j+1],w))
            i=j+1
    salida=[]
    for lado,c,m,w in r:
        k=LADOS.index(lado);en=lambda x,l:v.en(v.c,x)[:2]+(v.en(v.b,x)[k]+(2*k-1)*l)*v.en(v.c,x)[2:4]
        P=[en(x,-.3) for x in m[::2]]+[en(x,y) for x,y in zip(m[::-2],w[::-2])];salida.append(c+" "+" ".join("%.1f,%.1f"%tuple(p) for p in P))
    (raiz/v.id/"franjas-pintadas.json").write_text(json.dumps([dict(recorte="abs",forzadas=salida)],indent=1),encoding="utf8");print(raiz/v.id/"franjas-pintadas.json")
    for lado,c,m,w in r:print(lado,c,"%d-%d"%(m[0],m[-1]),"ancho p5/p50/p95",*np.percentile(w,[5,50,95]).round(1))

def main(id,accion,*op):
    v=Vuelta(id)
    sin=[(float(a),float(b),LADOS.index(l)) for a,b,l in (op[i+1].split(",") for i,x in enumerate(op) if x=="--sin")]
    if accion=="encaje":encaje(v,sin,"--guardar" in op)
    elif accion=="guias":guias(v,sin,"--guardar" in op,"--forzar" in op)
    elif accion=="pianos":pianos(v)
    elif accion=="franjas" and op:franjas(v,op[0])
    else:raise SystemExit(__doc__)

if __name__=="__main__":
    if len(sys.argv)<3:raise SystemExit(__doc__)
    main(*sys.argv[1:])
