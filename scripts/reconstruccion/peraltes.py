"""Mide el peralte de la vuelta en un modelo de alturas de 0,5 o 1 m y propone bankings.

Uso: python -B scripts/reconstruccion/peraltes.py ID [--minimo GRADOS] [--aplicar]
Necesita bordes.json (bordes.py) y los eje.json de la vuelta. En cada corte ajusta
una recta a la cota de la calzada, a 1 m por dentro de las líneas. Positivo: sube
hacia la derecha, como en data/visuales. Después busca los tramos con rampa que
mejor reproducen las curvas de más de --minimo grados (3 por defecto).
Con --aplicar escribe el resultado en data/visuales/ID.json.
Las curvas cóncavas, como Hugenholtz, quedan en su pendiente media: el juego usa
un plano por corte. El modelo de alturas sale de fuentes.json: "url" con el
recuadro {0} a {3}, "cog" para leer la ventana de un GeoTIFF remoto, o "ept" para hacerlo con
una nube de puntos en ese formato (Interlagos), "zip" para mallas ASCII comprimidas (Mugello): "clases" son las que se toman por suelo y "celda"
el lado en metros. Necesita laspy y lazrs. Los huecos se rellenan con la celda más próxima.
Sin "alturas" vale "suelo" con "identify", un servicio de ArcGIS que da la cota de muchos puntos por consulta (Spa).
"peraltes" es para lo que solo vale aquí: "teselas" son las de alturas del GSI japonés, de 5 m (Suzuka),
y "bil" un WMS que devuelve cotas en flotantes de 32 bits, con {caja} en EPSG:3857, {ancho} y {alto} (Mónaco).
"""
from pathlib import Path
import json,os,re,sys
from urllib.request import urlopen
import numpy as np
from scipy import ndimage as nd
from scipy.optimize import least_squares
from alturas import mosaico_zip
from bordes import leer,raiz
from alturas import remoto

# Con celdas de 5 m el error p95 es de 0,5° (probado en Spa, bajando las de 0,5 m). Con 30 m no se distingue el peralte.
FUENTES={k:v.get("alturas") or v.get("peraltes") or v["suelo"] for k,v in leer("scripts/reconstruccion/fuentes.json").items() if "alturas" in v or "peraltes" in v or "identify" in v.get("suelo",{})}
MUNDO=20037508.342789244

def recortar(cog,caja,ruta):
    import rasterio
    from rasterio.windows import from_bounds
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN","EMPTY_DIR")
    x0,x1,y0,y1=caja
    with rasterio.open(remoto(cog)) as d:
        w=from_bounds(x0,y0,x1,y1,d.transform).round_offsets().round_lengths();a=d.read(1,window=w)
        p=dict(driver="GTiff",width=a.shape[1],height=a.shape[0],count=1,dtype=a.dtype,crs=d.crs,transform=d.window_transform(w))
    with rasterio.open(ruta,"w",**p) as o:o.write(a,1)

def rejilla_ept(f,caja,ruta):
    """Media de la cota de los puntos de suelo en cada celda."""
    import io,laspy,rasterio
    from concurrent.futures import ThreadPoolExecutor
    from rasterio.transform import from_origin
    x0,x1,y0,y1=caja;c=f.get("celda",1);W,H=int((x1-x0)/c)+1,int((y1-y0)/c)+1;n=np.zeros(W*H);suma=n.copy()
    pedir=lambda q:urlopen(f["ept"]+q,timeout=120).read();b=json.loads(pedir("ept.json"))["bounds"];nodos=[];cola=["0-0-0-0"]
    def toca(k):
        d,x,y,_=map(int,k.split("-"));w=(b[3]-b[0])/2**d;return b[0]+x*w<x1 and b[0]+(x+1)*w>x0 and b[1]+y*w<y1 and b[1]+(y+1)*w>y0
    with ThreadPoolExecutor(16) as pool:
        while cola:
            r=[(k,v) for h in pool.map(lambda k:json.loads(pedir(f"ept-hierarchy/{k}.json")),cola) for k,v in h.items() if toca(k)]
            cola=[k for k,v in r if v==-1];nodos+=[k for k,v in r if v>0]
        def leer_nodo(k):
            q=laspy.read(io.BytesIO(pedir(f"ept-data/{k}.laz")));x,y,z=np.array(q.x),np.array(q.y),np.array(q.z)
            v=np.isin(np.array(q.classification),f["clases"])&(x>=x0)&(x<x1)&(y>y0)&(y<=y1);return ((y1-y[v])/c).astype(int)*W+((x[v]-x0)/c).astype(int),z[v]
        for i,z in pool.map(leer_nodo,sorted(set(nodos))):n+=np.bincount(i,minlength=W*H);suma+=np.bincount(i,z,W*H)
    a=(suma/np.maximum(n,1)).reshape(H,W);a=a[tuple(nd.distance_transform_edt((n==0).reshape(H,W),return_distances=False,return_indices=True))]
    with rasterio.open(ruta,"w",driver="GTiff",width=W,height=H,count=1,dtype="float32",crs=f["crs"],transform=from_origin(x0,y1,c,c),compress="deflate") as o:o.write(a.astype("float32"),1)

def bil(f,caja,ruta):
    """Alturas de un WMS en flotantes, a 0,5 m de EPSG:3857 y en trozos de 1500 px."""
    import rasterio
    from rasterio.transform import from_origin
    x0,x1,y0,y1=caja;p=.5;W,H=int((x1-x0)/p),int((y1-y0)/p);a=np.full((H,W),np.nan,"float32")
    for j in range(0,H,1500):
        for i in range(0,W,1500):
            w,h=min(1500,W-i),min(1500,H-j);c=(x0+i*p,y1-(j+h)*p,x0+(i+w)*p,y1-j*p)
            a[j:j+h,i:i+w]=np.frombuffer(urlopen(f["bil"].format(caja=",".join(map(str,c)),ancho=w,alto=h),timeout=120).read(),"<f4").reshape(h,w)
    a[(a<-100)|(a>9000)]=np.nan
    with rasterio.open(ruta,"w",driver="GTiff",width=W,height=H,count=1,dtype="float32",crs="EPSG:3857",transform=from_origin(x0,y1,p,p)) as o:o.write(a,1)

def teselas(f,caja,ruta):
    """Mosaico de las teselas PNG de alturas del GSI, en EPSG:3857: cota = (65536 R + 256 G + B) / 100."""
    import io,rasterio
    from PIL import Image
    from rasterio.transform import from_origin
    z=f["zoom"];r=2*MUNDO/2**z;x0,x1,y0,y1=caja;I=range(int((x0+MUNDO)//r),int((x1+MUNDO)//r)+1);J=range(int((MUNDO-y1)//r),int((MUNDO-y0)//r)+1)
    a=np.vstack([np.hstack([np.asarray(Image.open(io.BytesIO(urlopen(f["teselas"].format(z=z,x=i,y=j),timeout=60).read())).convert("RGB")).astype(int) for i in I]) for j in J])
    v=a[...,0]*65536+a[...,1]*256+a[...,2];h=np.where(v<2**23,v,v-2**24)*.01;h[v==2**23]=np.nan
    h=h[tuple(nd.distance_transform_edt(np.isnan(h),return_distances=False,return_indices=True))]
    with rasterio.open(ruta,"w",driver="GTiff",width=h.shape[1],height=h.shape[0],count=1,dtype="float32",crs="EPSG:3857",transform=from_origin(I[0]*r-MUNDO,MUNDO-J[0]*r,r/256,r/256)) as o:o.write(h.astype("float32"),1)

def identificar(url,X,Y):
    """Cota de cada punto (EPSG:3857), de 300 en 300 por consulta. El servicio responde en el mismo orden."""
    from concurrent.futures import ThreadPoolExecutor
    from urllib.parse import urlencode
    P=np.c_[X.ravel(),Y.ravel()].round(2)
    def pedir(i):
        q=P[i:i+300];a,b=q.min(0)-50,q.max(0)+50
        datos=dict(f="json",geometry=json.dumps(dict(points=q.tolist(),spatialReference=dict(wkid=3857))),geometryType="esriGeometryMultipoint",
            sr=3857,layers="all",tolerance=0,mapExtent=",".join(map(str,(*a,*b))),imageDisplay="400,400,96",returnGeometry="false")
        for intento in range(4):
            try:z=[float(k["attributes"]["Stretch.Pixel Value"].replace("NoData","nan")) for k in json.loads(urlopen(url,urlencode(datos).encode(),timeout=90).read())["results"]]
            except Exception:z=[]
            if len(z)==len(q):return z
        raise SystemExit("El servicio de alturas no responde")
    with ThreadPoolExecutor(4) as pool:return np.concatenate(list(pool.map(pedir,range(0,len(P),300)))).reshape(X.shape)

def medir(id):
    import rasterio
    from pyproj import Transformer
    if id not in FUENTES:raise SystemExit("Sin modelo de alturas fino para "+id)
    crs=FUENTES[id].get("crs","EPSG:3857");t=Transformer.from_crs("EPSG:3857",crs,always_xy=True)
    B={x["s"]:(x["izq"],x["der"]) for x in leer(raiz/id/"bordes.json")}
    s,P,N=[],[],[]
    for n in leer(f"data/tramos/vueltas/{id}.json"):
        e=leer(raiz/n/"eje.json");T=leer(f"data/tramos/{n}.json")["teselas"];r=2*MUNDO/(256*2**T[4])
        for c in e["cortes"][:-1]:
            s.append(int(c[0]));P.append([(T[0]*256+c[1])*r-MUNDO,MUNDO-(T[1]*256+c[2])*r]);N.append([c[3]*r,-c[4]*r])
    lat=np.arange(-15,15.01,.25);P,N=np.array(P),np.array(N)
    xy=P[:,None]+lat[None,:,None]*N[:,None]
    X,Y=t.transform(xy[...,0],xy[...,1])
    ruta=raiz/id/"alturas.tif"
    if "identify" in FUENTES[id]:
        ruta=raiz/id/"alturas.npy";medio=(np.abs(lat)<=10.01)&(np.arange(len(lat))%2==0) # cada 0,5 m, como el modelo
        if not ruta.exists():
            z=np.full(X.shape,np.nan);z[:,medio]=identificar(FUENTES[id]["identify"],X[:,medio],Y[:,medio]);np.save(ruta,z)
        z=np.load(ruta)
    elif not ruta.exists():
        caja=[int(v) for v in (X.min()-5,X.max()+5,Y.min()-5,Y.max()+5)]
        if "cog" in FUENTES[id]:recortar(FUENTES[id]["cog"],caja,ruta)
        elif "zip" in FUENTES[id]:mosaico_zip(FUENTES[id],ruta)
        elif "bil" in FUENTES[id]:bil(FUENTES[id],caja,ruta)
        elif "teselas" in FUENTES[id]:teselas(FUENTES[id],caja,ruta)
        elif "ept" in FUENTES[id]:rejilla_ept(FUENTES[id],caja,ruta)
        else:ruta.write_bytes(urlopen(FUENTES[id]["url"].format(*caja),timeout=300).read())
    if "identify" not in FUENTES[id]:
      with rasterio.open(ruta) as d:
        a=d.read(1).astype(float);a[np.abs(a)>9000]=np.nan;q=d.transform
        z=nd.map_coordinates(a,[(Y-q.f)/q.e-.5,(X-q.c)/q.a-.5],order=1,mode="nearest")
    g=np.full(len(s),np.nan);resto=g.copy()
    for k,m in enumerate(s):
        v=(lat>B[m][0]+1)&(lat<B[m][1]-1)&np.isfinite(z[k])
        if v.sum()<10:continue
        p=np.polyfit(lat[v],z[k][v],1);g[k]=np.degrees(np.arctan(p[0]));resto[k]=np.std(z[k][v]-np.polyval(p,lat[v]))
    # En un paso superior el modelo da la cota de otra calzada o del hueco.
    cruce=leer(f"data/visuales/{id}.json").get("overpass")
    for q in ([cruce["sOver"],cruce["sUnder"]] if cruce else []):g[np.abs((np.array(s)-q+s[-1]/2)%s[-1]-s[-1]/2)<60]=np.nan
    # Donde la pista va sobre un puente, el modelo mide el suelo de abajo.
    for a,b in leer("scripts/reconstruccion/fuentes.json").get(id,{}).get("pasosInferiores",[]):g[(np.array(s)>=a)&(np.array(s)<=b)]=np.nan
    # Con celdas de 5 m, un corte que no sale plano coge un talud.
    if "teselas" in FUENTES[id]:g[nd.maximum_filter1d((resto>.07)|(np.abs(g)>6),9,mode="wrap")]=np.nan
    print("Cortes",len(s),"sin dato",int(np.isnan(g).sum()),"residuo p50/p90 (cm)",np.nanpercentile(resto,[50,90]).round(3)*100)
    s=np.array(s,float);v=np.isfinite(g)
    return s,np.interp(s,s[v],g[v])

def paso(a,b,s):
    u=np.clip((s-a)/np.maximum(b-a,1e-6),0,1);return u*u*(3-2*u)

def modelo(p,s):
    # Igual que src/ui/map3d/trazado.ts.
    return sum(g*paso(a,a+r,s)*(1-paso(b-r,b,s)) for a,b,g,r in np.reshape(p,(-1,4)))

def proponer(s,g,minimo):
    m=nd.median_filter(g,5,mode="wrap");fuera=np.abs(m)<minimo
    objetivo=np.where(fuera,0,m)
    # Acompañar cada curva hasta que cambia el signo o baja del peralte normal de desagüe.
    idx=np.where(~fuera)[0];lista=[]
    if not len(idx):print(f"Ninguna curva llega a {minimo:g}°: el máximo es {np.abs(m).max():.1f}°");return 0*m,[]
    for q in np.split(idx,np.where((np.diff(idx)>1)|(np.diff(np.sign(m[idx]))!=0))[0]+1):
        i,j=q[0],q[-1]
        while i>0 and m[i-1]*m[q[0]]>0 and abs(m[i-1])>1.8 and abs(m[i-1])<=abs(m[i])+.05:i-=1
        while j<len(m)-1 and m[j+1]*m[q[0]]>0 and abs(m[j+1])>1.8 and abs(m[j+1])<=abs(m[j])+.05:j+=1
        # Un pico aislado no es una curva peraltada.
        if s[q[-1]]-s[q[0]]<40:objetivo[q]=0;continue
        objetivo[i:j+1]=m[i:j+1];lista.append((i,j))
    salida=[]
    for i,j in lista:
        v=(s>=s[i]-60)&(s<=s[j]+60)&((objetivo==0)|((s>=s[i])&(s<=s[j])))
        x,y=s[v],objetivo[v];pico=y[np.abs(y).argmax()]
        mejor=None
        for piezas in (1,2,3):
            corte=np.linspace(s[i]-20,s[j]+20,piezas+1)
            # Cada curva tiene un solo signo: sin este límite se compensan piezas opuestas de 20°.
            u,w=sorted((0,1.4*pico));lo=np.tile([s[i]-90,s[i]-50,u,20],piezas);hi=np.tile([s[j]+50,s[j]+90,w,200],piezas)
            for r in (30,50,80):
                r=min(r,(corte[1]-corte[0])/2)
                p=np.ravel([[a-r/2,b+r/2,pico if piezas==1 else y[np.abs(x-(a+b)/2).argmin()],r] for a,b in zip(corte,corte[1:])])
                f=lambda p:np.r_[modelo(p,x)-y,.2*np.maximum(0,2*p[3::4]+4-(p[1::4]-p[::4]))]
                q=least_squares(f,np.clip(p,lo+.1,hi-.1),bounds=(lo,hi),loss="soft_l1",f_scale=.5)
                e=np.percentile(np.abs(modelo(q.x,x)-y),95)
                # Otra pieza solo si mejora con claridad.
                if mejor is None or e<mejor[0]-(.35 if len(q.x)>len(mejor[1]) else 0):mejor=(e,q.x)
            if mejor[0]<1:break
        salida+=mejor[1].reshape(-1,4).tolist()
    return objetivo,salida

def main(id):
    minimo=float(sys.argv[sys.argv.index("--minimo")+1]) if "--minimo" in sys.argv else 3
    s,g=medir(id);objetivo,p=proponer(s,g,minimo)
    p=[(round(a),round(b),round(float(np.radians(x)),3),round(r)) for a,b,x,r in p if abs(x)>1]
    vis=Path(f"data/visuales/{id}.json");d=leer(vis)
    f=lambda q:np.degrees(modelo(np.array(q,float),s)) if q else 0*s
    antes=f([(b["s0"],b["s1"],b["angle"],b.get("ramp",45)) for b in d.get("bankings",[])])
    for n,x in (("actual",antes),("propuesto",f(p))):
        e=np.abs(x-g);print(n,"error frente a lo medido, media/p95/máximo (°)",e.mean().round(2),np.percentile(e,95).round(2),e.max().round(2),"en",int(s[e.argmax()]))
    lista=[dict(s0=a,s1=b,angle=x,ramp=r) for a,b,x,r in p]
    for q in lista:print(" ",q,"%.1f°"%np.degrees(q["angle"]))
    (raiz/id/"peraltes.json").write_text(json.dumps(dict(s=s.tolist(),medido=g.round(2).tolist(),bankings=lista)),encoding="utf8")
    if "--aplicar" in sys.argv:
        texto=vis.read_text(encoding="utf8");cuerpo=json.dumps(lista,indent=2).replace("\n","\n  ")
        nuevo,n=re.subn(r'"bankings": \[[^\]]*\]',lambda _:'"bankings": '+cuerpo,texto)
        if n!=1:raise SystemExit("Añade antes una lista bankings vacía en "+str(vis))
        vis.write_text(nuevo,encoding="utf8");print("Escrito",vis)

if __name__=="__main__":
    if len(sys.argv)<2:raise SystemExit(__doc__)
    main(sys.argv[1])
