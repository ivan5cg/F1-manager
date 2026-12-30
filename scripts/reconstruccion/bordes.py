"""Sigue las dos líneas blancas de la vuelta y mide el encaje de la foto.

Uso: python -B scripts/reconstruccion/bordes.py ID [--aplicar] [--guias RUTA]
Busca con programación dinámica la pareja (centro, ancho) más verosímil de cada
corte. Escribe comparativas-locales/ID/bordes.json. Con --aplicar rellena izq y
der de los perfiles que aún no los tengan (--forzar para rehacerlos todos).
Las guías opcionales [[metro,izq,der],...] fijan cortes dudosos en metros
laterales (null deja libre un lado) y se interpolan si distan menos de 45 m.
Cada lado se afina después hasta 0,6 m sobre la foto. Con --exactas se quedan las guías tal
cual: para bordes medidos en algo mejor que la foto (Interlagos, en el LIDAR).
Con --encaje propone la entrada de GEOREF_BASE que mejor centra el eje, y con
--encaje --guardar la escribe en datosCircuitosEditor.ts y rehace los ejes.
Hazlo antes de dibujar y vuelve a medir.
"""
from pathlib import Path
import json,re,subprocess,sys,shutil
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import least_squares

leer=lambda p:json.loads(Path(p).read_text(encoding="utf-8-sig"))
raiz=Path("comparativas-locales")
PASO=.15
DIST=np.arange(-19,19+PASO/2,PASO)

def muestrear(n):
    foto=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32)
    c=np.array(leer(raiz/n/"eje.json")["cortes"])
    capas=[]
    # Promediar en el sentido de la marcha atenúa coches, juntas y ruido.
    ant=np.gradient(c[:,1:3],axis=0)
    for k in (-.4,-.2,0,.2,.4):
        xy=(c[:,1:3]+k*ant)[:,None]+DIST[None,:,None]*c[:,None,3:5]
        capas.append(np.stack([nd.map_coordinates(b,xy.transpose(2,0,1)[::-1],order=1) for b in foto.transpose(2,0,1)],-1))
    return c,np.median(capas,axis=0)

def desplazar(a,m):
    return np.roll(a,int(round(m/PASO)),axis=1)

def evidencias(rgb):
    l=nd.gaussian_filter1d(rgb.mean(2),1.3,axis=1)
    croma=nd.gaussian_filter1d(np.ptp(rgb,axis=2),1.3,axis=1)
    # Verdor y tierra penalizan el interior. El asfalto es gris y uniforme.
    verdor=nd.gaussian_filter1d(rgb[:,:,1]-(rgb[:,:,0]+rgb[:,:,2])/2,1.3,axis=1)
    interior=-np.clip(croma-22,0,40)/20-np.clip(verdor-4,0,30)/8-np.clip(l-150,0,60)/40
    acum=np.concatenate([np.zeros((len(l),1)),np.cumsum(interior,axis=1)],axis=1)
    linea={}
    for lado in (-1,1):
        # Máximo claro y estrecho frente al asfalto de dentro. Fuera hay césped, piano o escapatoria.
        dentro=(desplazar(l,lado*.9)+desplazar(l,lado*1.4))/2
        fuera=desplazar(l,-lado*.9)
        e=np.clip((l-dentro)/22,-1,2)+.5*np.clip((l-fuera)/22,-.6,1)
        fdentro=desplazar(verdor,lado*1.2);ffuera=desplazar(verdor,-lado*1.2)
        linea[lado]=e+.5*np.clip((ffuera-fdentro)/12,-1,1)
    return acum,linea

def objetivos(guias,s):
    r=np.full((len(s),2),np.nan)
    for k in (0,1):
        q=[(g[0],g[1+k]) for g in guias if g[1+k] is not None]
        for m,v in q:r[np.abs(s-m)<1.6,k]=v
        for (a,u),(b,v) in zip(q,q[1:]):
            if b-a<=45:
                t=(s>=a)&(s<=b);r[t,k]=u+(v-u)*(s[t]-a)/(b-a)
    return r

def encajar(id,plan,centro,conf):
    """Similitud robusta entre el centro medido y el eje, en GEOREF_BASE."""
    texto=Path("src/ui/editor/datosCircuitosEditor.ts").read_text(encoding="utf8")
    fila=re.search(r"\b"+id+r": \{([^}]*)\}",texto).group(1)
    geo={k:float(v) for k,v in re.findall(r"(\w+): (-?[\d.]+)",fila)}
    xy=[]
    for n in plan:
        e=leer(raiz/n/"eje.json");t=leer(f"data/tramos/{n}.json")["teselas"];f=2**(19-t[4])
        for q in e["cortes"][:-1]:xy.append([(t[0]*256+q[1])*f,(t[1]*256+q[2])*f,q[3]*f,q[4]*f,e["m"]/f])
    xy=np.array(xy);m=xy[0,4];N=xy[:,2:4]*m;lat=np.radians(geo["lat"])
    mundo=256*2**19
    o=np.array([(geo["lon"]+180)/360,(1-np.arcsinh(np.tan(lat))/np.pi)/2])*mundo
    X=(xy[:,:2]-o)*m;ok=conf.min(1)>.5
    def residuo(p,v=ok):
        d=np.stack([p[0]-p[2]*X[:,1]+p[3]*X[:,0],p[1]+p[2]*X[:,0]+p[3]*X[:,1]],1)
        return ((d*N).sum(1)-centro)[v]
    a=least_squares(residuo,np.zeros(4),loss="soft_l1",f_scale=.5).x
    q=(o+a[:2]/m)/mundo
    nuevo=dict(lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*q[1])))),lon=q[0]*360-180,
        rot=geo.get("rot",0)+np.degrees(a[2]),scale=geo.get("scale",1)/(1+a[3]))
    r=np.abs(residuo(a));b=np.abs(centro[ok])
    print("Encaje: centro medio/p95",b.mean().round(2),np.percentile(b,95).round(2),"->",r.mean().round(2),np.percentile(r,95).round(2),"m con",int(ok.sum()),"cortes")
    print((linea:=id+": { lat: %.6f, lon: %.6f, rot: %.2f, scale: %.4f }"%tuple(nuevo.values())))
    if "--guardar" in sys.argv:
        ruta=Path("src/ui/editor/datosCircuitosEditor.ts")
        ruta.write_text(re.sub(r"\b"+id+r": \{[^}]*\}",linea,texto,count=1),encoding="utf8")
        subprocess.run([shutil.which("npx") or "npx","tsx","scripts/reconstruccion/preparar-vuelta.ts",id],check=True,stderr=subprocess.DEVNULL)
        print("Guardado. Vuelve a medir los bordes.")

def seguir(rgb,guias,s):
    acum,linea=evidencias(rgb)
    cs=np.arange(-7,7.01,.3);ws=np.arange(9,18.61,.4)
    C,W=np.meshgrid(cs,ws,indexing="ij")
    ii=np.clip(np.rint((C-W/2-DIST[0])/PASO).astype(int),0,len(DIST)-1)
    dd=np.clip(np.rint((C+W/2-DIST[0])/PASO).astype(int),0,len(DIST)-1)
    # Aspecto propio de la calzada, relativo a los cortes vecinos.
    nota=2*(linea[-1][:,ii]+linea[1][:,dd])+3*(acum[:,dd-6]-acum[:,ii+6])/(dd-ii)[None]
    nota-=.05*np.abs(W-12)[None]
    for i,g in enumerate(objetivos(guias,s)):
        for lado,v in zip((-1,1),g):
            if np.isfinite(v):nota[i]-=8*np.abs(C+lado*W/2-v)
    n=len(nota);mejor=nota[0];prev=[]
    difs=[(i,j) for i in range(-3,4) for j in range(-2,3)]
    for k in range(1,n):
        cand=np.full((len(difs),)+C.shape,-1e9)
        for q,(i,j) in enumerate(difs):
            a=np.full(C.shape,-1e9)
            a[max(0,i):C.shape[0]+min(0,i),max(0,j):C.shape[1]+min(0,j)]=mejor[max(0,-i):C.shape[0]+min(0,-i),max(0,-j):C.shape[1]+min(0,-j)]
            cand[q]=a-.5*abs(i)-.7*abs(j)
        q=cand.argmax(0);prev.append(q)
        mejor=np.take_along_axis(cand,q[None],0)[0]+nota[k]
    u=np.unravel_index(mejor.argmax(),C.shape);ruta=[u]
    for q in reversed(prev):
        i,j=difs[q[u]];u=(u[0]-i,u[1]-j);ruta.append(u)
    ruta=ruta[::-1]
    lados=np.array([[C[u]-W[u]/2,C[u]+W[u]/2] for u in ruta])
    # Afinar cada lado a menos de medio metro y suavizar.
    fino=lados.copy()
    for k,lado in enumerate((-1,1)):
        for i,d in enumerate(lados[:,k]):
            v=np.abs(DIST-d)<.5
            fino[i,k]=DIST[v][np.argmax(linea[lado][i,v]-1.2*np.abs(DIST[v]-d))]
    # Una guía manda aunque quede fuera del alcance de la búsqueda (La Source mide 26 m).
    obj=objetivos(guias,s);lejos=np.isfinite(obj)&(np.abs(fino-obj)>(0 if "--exactas" in sys.argv else .6));fino[lejos]=obj[lejos]
    conf=np.stack([linea[l][np.arange(n),np.clip(np.rint((fino[:,k]-DIST[0])/PASO).astype(int),0,len(DIST)-1)] for k,l in enumerate((-1,1))],1)
    conf[np.isfinite(obj)]=np.maximum(1,conf[np.isfinite(obj)])
    return fino,conf

def suavizar(x,ventana=5,sigma=1.6):
    r=nd.gaussian_filter1d(nd.median_filter(x,(ventana,1),mode="wrap"),sigma,axis=0,mode="wrap")
    return r

def sin_retroceso(xy):
    # Por dentro de una horquilla los cortes se cruzan y la línea daría marcha atrás.
    r=[np.array(p) for p in xy]
    while True:
        k=next((i for i in range(1,len(r)-1) if (r[i]-r[i-1])@(r[i+1]-r[i])<=0),None)
        if k is None:return r
        # Quitar de los dos vecinos el que deja el paso más corto.
        k+=int(np.hypot(*(r[k+1]-r[k]))<np.hypot(*(r[k]-r[k-1])) and k+2<len(r));r.pop(k)

def main(id):
    plan=leer(f"data/tramos/vueltas/{id}.json")
    ruta=Path("scripts/reconstruccion")/f"guias-bordes-{id}.json"
    if "--guias" in sys.argv:ruta=Path(sys.argv[sys.argv.index("--guias")+1])
    guias=leer(ruta) if ruta.exists() else []
    partes=[(n,*muestrear(n)) for n in plan]
    nombres=sum([[n]*(len(c)-1) for n,c,_ in partes],[])
    cortes=np.vstack([c[:-1] for _,c,_ in partes]);rgb=np.concatenate([r[:-1] for _,_,r in partes])
    # Dar vuelta y media evita un arranque arbitrario en meta.
    k=60;idx=np.r_[-k:0,0:len(cortes),0:k]
    f,conf=seguir(rgb[idx],guias,cortes[idx,0])
    f,conf=f[k:-k],conf[k:-k]
    liso=suavizar(f)
    centro=liso.mean(1);ancho=np.ptp(liso,axis=1)
    print("Cortes",len(f),"ancho p5/p50/p95",np.percentile(ancho,[5,50,95]).round(2),"desvío del centro medio/p95",np.abs(centro).mean().round(2),np.percentile(np.abs(centro),95).round(2),"confianza baja",int((conf.min(1)<.5).sum()))
    if "--encaje" in sys.argv:encajar(id,plan,centro,conf)
    salida=[dict(s=int(c[0]),tramo=n,izq=round(float(a),2),der=round(float(b),2),conf=[round(float(x),2) for x in q]) for c,n,(a,b),q in zip(cortes,nombres,liso,conf)]
    (raiz/id/"bordes.json").write_text(json.dumps(salida),encoding="utf8")
    if "--aplicar" in sys.argv:
        for n,c,_ in partes:
            p=Path("data/tramos")/(n+".json");d=leer(p)
            if d["izq"] and "--forzar" not in sys.argv:continue
            v=c[2:-2];j=np.rint(v[:,0]/3).astype(int)
            for lado,q in (("izq",0),("der",1)):
                xy=v[:,1:3]+liso[j,q][:,None]*v[:,3:5]
                d[lado]=[[round(float(a),2),round(float(b),2)] for a,b in sin_retroceso(xy)]
            # Las dos mallas de cada costura comparten la misma sección medida.
            d["uniones"]=[[round(float(x),2) for x in liso[int(q)//3%len(liso)]] for q in (c[0,0],c[-1,0])]
            p.write_text(json.dumps(d,ensure_ascii=False,indent=None)+"\n",encoding="utf8")
            print(n,len(v))

if __name__=="__main__":
    if len(sys.argv)<2:raise SystemExit(__doc__)
    main(sys.argv[1])
