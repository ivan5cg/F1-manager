"""Mide dónde están la meta y la parrilla reales con la telemetría pública de OpenF1.

Uso: python -B scripts/reconstruccion/medir-meta.py ID CLASIFICACION CARRERA

CLASIFICACION y CARRERA son las session_key de https://api.openf1.org/v1/sessions?circuit_short_name=…
Necesita antes «npm run circuito -- preparar ID». Guarda lo descargado en comparativas-locales/ID/meta-*.json
(unos 90 s la primera vez: el servicio admite 30 peticiones por minuto).

meta      posición de los doce más rápidos en el instante en que empieza y acaba su vuelta, sobre el eje del juego.
          La posición llega con retraso: 0,57 s en Austin y 0,41 s en Zandvoort, medidos contra la línea a cuadros
          que se ve en sus fotos aéreas. Se descuentan 0,49 ± 0,08 s, así que a 75 m/s quedan ± 6 m de duda.
parrilla  dónde están parados los coches antes de la salida. No depende del reloj.

Contrasta el resultado con la pintura de la foto (planta.py ID ver) y con la separación entre las dos líneas que sale
de la distancia oficial: vueltas × longitud − distancia de carrera. Una sola fuente no basta para mover la meta.
"""
import datetime as D,json,sys,time
import numpy as np,requests
from scipy.spatial import cKDTree
from capas import Vuelta,raiz

RETRASO,DUDA=.49,.08
hora=lambda s:D.datetime.fromisoformat(s).replace(tzinfo=None).timestamp()
texto=lambda t:D.datetime.fromtimestamp(t).isoformat()

def pide(consulta):
    for k in range(8):
        r=requests.get("https://api.openf1.org/v1/"+consulta,timeout=60)
        if r.status_code==200:time.sleep(2);return r.json()
        time.sleep(4*(k+1))
    raise SystemExit("OpenF1 no responde: "+consulta)

def guardado(ruta,f):
    if not ruta.exists():ruta.write_text(json.dumps(f()),encoding="utf8")
    return json.loads(ruta.read_text(encoding="utf8"))

def vueltas(s):
    mejores={}
    for v in sorted((v for v in pide(f"laps?session_key={s}") if v["lap_duration"] and v["date_start"] and not v["is_pit_out_lap"]),key=lambda v:v["lap_duration"]):
        if len(mejores)<12:mejores.setdefault(v["driver_number"],v)
    r=[]
    for n,v in mejores.items():
        a=hora(v["date_start"]);q=f"session_key={s}&driver_number={n}&date>={texto(a-5)}&date<={texto(a+v['lap_duration']+5)}"
        r.append(dict(inicio=a,dura=v["lap_duration"],pos=[[hora(p["date"]),p["x"],p["y"]] for p in pide("location?"+q)],vel=[[hora(p["date"]),p["speed"]] for p in pide("car_data?"+q)]))
    return r

def parados(s):
    # La segunda vuelta empieza unos 80 s después de la salida: se piden los dos minutos y medio de antes.
    t=min(hora(v["date_start"]) for v in pide(f"laps?session_key={s}&lap_number=2") if v["date_start"])
    return [[p["driver_number"],hora(p["date"]),p["x"],p["y"]] for p in pide(f"location?session_key={s}&date>={texto(t-150)}&date<={texto(t-70)}")]

class Eje:
    """Semejanza entre las coordenadas de OpenF1 y el eje del juego, ajustada con vueltas enteras."""
    def __init__(s,v,P):
        s.E=v.c[:,:2]*[1,-1];s.n=len(s.E);s.arbol=cKDTree(s.E);t=np.roll(s.E,-1,0)-np.roll(s.E,1,0);s.paso=np.hypot(*t.T).mean()/2;s.t=t/np.hypot(*t.T)[:,None]
        z=P@[1,1j];mejor=None;e=s.E@[1,1j];medio=lambda a:(a.real.max()+a.real.min())/2+1j*(a.imag.max()+a.imag.min())/2
        escala=np.ptp(s.E,0).max()/np.ptp(P,0).max()
        for g in np.arange(0,2*np.pi,.1):
            k=escala*np.exp(1j*g);o=medio(e)-k*medio(z)
            for _ in range(8):
                w=k*z+o;d,i=s.arbol.query(np.c_[w.real,w.imag]);b=e[i];k=((b-b.mean())*(z-z.mean()).conj()).sum()/(abs(z-z.mean())**2).sum();o=b.mean()-k*z.mean()
            if mejor is None or d.mean()<mejor[0]:mejor=(d.mean(),k,o)
        _,k,o=mejor
        for _ in range(300): # de punto a recta: el coche no va por el eje, pero de media sí
            w=k*z+o;W=np.c_[w.real,w.imag];d,i=s.arbol.query(W);N=np.c_[-s.t[i][:,1],s.t[i][:,0]];r=((W-s.E[i])*N).sum(1)
            x=np.linalg.lstsq(np.c_[(W*N).sum(1),W[:,0]*N[:,1]-W[:,1]*N[:,0],N],-r,rcond=None)[0];f=1+x[0]+1j*x[1];k*=f;o=o*f+x[2]+1j*x[3]
            if abs(x[:2]).max()<1e-9:break
        s.k,s.o,s.error=k,o,np.sqrt((r**2).mean())*3/s.paso
    def metro(s,p):
        """Metros desde la meta del juego: negativos, antes de ella."""
        w=s.k*(p[0]+1j*p[1])+s.o;q=np.array([w.real,w.imag]);_,i=s.arbol.query(q);m=3*(i+(q-s.E[i])@s.t[i]/s.paso)
        return (m+1.5*s.n)%(3*s.n)-1.5*s.n

def main(id,q,r):
    v=Vuelta(id);V=guardado(raiz/id/f"meta-{q}.json",lambda:vueltas(q))
    for x in V:x["pos"]=np.array([p for p in x["pos"] if p[1] or p[2]]);x["vel"]=np.array(x["vel"])
    e=Eje(v,np.concatenate([x["pos"][:,1:] for x in V]));print(f"encaje: {len(V)} vueltas, error lateral {e.error:.1f} m")
    en=lambda t,a,c:np.interp(t,a[:,0],a[:,c]);T=[(x,x["inicio"]+d) for x in V for d in (0,x["dura"])]
    m=np.array([e.metro((en(t,x["pos"],1),en(t,x["pos"],2))) for x,t in T]);w=float(np.median([en(t,x["vel"],1) for x,t in T]))/3.6
    print(f"meta: {np.median(m):.0f} m sin corregir ({len(m)} pasos, p10 {np.percentile(m,10):.0f}, p90 {np.percentile(m,90):.0f}), a {w:.0f} m/s")
    print(f"      {np.median(m)-RETRASO*w:.0f} ± {DUDA*w:.0f} m con el retraso descontado")
    G={}
    for n,*p in guardado(raiz/id/f"meta-{r}.json",lambda:parados(r)):G.setdefault(n,[]).append(p)
    sitio=[]
    for n,p in G.items():
        p=np.array(sorted(p));i=0;mejor=(0,0,0)
        for j in range(len(p)):
            while np.hypot(*(p[j,1:]-p[i,1:]))>6:i+=1 # las coordenadas van en decímetros
            mejor=max(mejor,(p[j,0]-p[i,0],i,j))
        if mejor[0]>8:sitio.append(e.metro(np.median(p[mejor[1]:mejor[2]+1,1:],0)))
    sitio=sorted((s for s in sitio if abs(s)<600),reverse=True)
    print("parrilla:",len(sitio),"coches parados; los primeros, en"," ".join(f"{s:.0f}" for s in sitio[:6]),"m; separación mediana %.1f m"%np.median(-np.diff(sitio)) if len(sitio)>1 else "")

if __name__=="__main__":
    if len(sys.argv)!=4:raise SystemExit(__doc__)
    main(*sys.argv[1:])
