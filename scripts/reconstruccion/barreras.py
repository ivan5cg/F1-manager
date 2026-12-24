"""Análisis métrico de defensas sobre toda la vuelta en un marco común."""
import json,sys
from pathlib import Path
import numpy as np
from shapely.geometry import LineString,Polygon,Point
from shapely.ops import unary_union,substring
from scipy.ndimage import maximum_filter1d,gaussian_filter1d
from shapely import contains_xy,prepare,line_interpolate_point,get_coordinates

def leer(p):
    return p.read_text(encoding="utf-8-sig")

def cargar(p):
    return json.loads(leer(p))

def mundo(m,p):
    a,b,c=np.array(m)
    return np.array(p)@np.array([b-a,c-a])+a

def pixel(m,p):
    a,b,c=np.array(m)
    return (np.array(p)-a)@np.linalg.inv(np.array([b-a,c-a]))

def linea(d,m):
    p=mundo(m,d['p'])
    if d.get("recta"):return LineString(p)
    return LineString(np.vstack([p[0],np.stack([.8*p[:-1]+.2*p[1:],.2*p[:-1]+.8*p[1:]],axis=1).reshape(-1,2),p[-1]]))

def capas(datos,marco,keys):
    return unary_union([Polygon(mundo(marco[n],p)).buffer(0) for n,d in datos.items() for k in keys
                        for p in d.get(k,[])+d.get("materiales",{}).get(k,[])])

def guardar(p,d):
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n",encoding="utf8")

def muestrear(l):
    s=np.linspace(0,l.length,int(np.ceil(l.length))+1)
    return s,get_coordinates(line_interpolate_point(l,s))

def normal_eje(eje,p):
    # Proyección continua al eje para evitar el salto entre cortes de 3 m.
    pies=np.array([eje.interpolate(eje.project(Point(a))).coords[0] for a in p])
    u=p-pies
    return u/np.maximum(np.linalg.norm(u,axis=1)[:,None],.01)

def extremo_transversal(l,eje,interior,vecinos):
    # Solo retirar un retorno que desemboque en el interior y pueda
    # empalmarse con el extremo de otra defensa ya presente.
    for sentido in [1,-1]:
        tramo=LineString(list(l.coords)[::sentido])
        s,p=muestrear(tramo)
        for ancla in vecinos:
            if not 4<ancla.distance(Point(p[0]))<35 or tramo.distance(ancla)>3:continue
            k=tramo.project(ancla)
            if not 4<k<36 or tramo.length-k<6:continue
            punta=substring(tramo,0,k)
            if punta.intersection(interior).length<.2*k:continue
            if punta.intersection(interior.buffer(.6)).length<.5*k:continue
            u=np.array(punta.coords[-1])-p[0]
            if normal_eje(eje,p[:1])[0]@u<.72*k:continue
            cola=substring(tramo,k,tramo.length)
            corte=[ancla.coords[0]]+[a for a in cola.coords if Point(a).distance(ancla)>.5]
            if len(corte)>1:return LineString(corte[::sentido])
    return None

def desplazar(l,eje,zona,interior,otros,protegidos):
    s,p=muestrear(l)
    radial=normal_eje(eje,p)
    # La normal del muro evita que el salto de segmento del eje se propague
    # a los vértices en curvas cerradas.
    tangente=gaussian_filter1d(np.gradient(p,axis=0),7,axis=0)
    u=tangente[:,::-1]*[1,-1]
    u/=np.maximum(np.linalg.norm(u,axis=1)[:,None],.01)
    u*=np.sign((radial*u).sum(axis=1))[:,None]
    dentro=contains_xy(interior,*p.T)
    if not dentro.any():return None
    # Encontrar el primer borde exterior sin saltar al siguiente polígono.
    activo=maximum_filter1d(dentro.astype(int),21)>0
    d=np.zeros(len(p))
    for paso in np.arange(0,51,.25):
        a=p+paso*u
        activo &= contains_xy(zona,*a.T)
        if not activo.any():break
        d[activo]=paso+.25
    if d.max()>50:return None
    # Envolvente suavizada que evita quiebros. Conservar ambas costuras.
    radio=3 if d.max()<8 else 9
    delta=gaussian_filter1d(maximum_filter1d(d,2*radio+1),radio)
    libres=[all(t.distance(Point(l.coords[j]))>12 for t in otros) for j in (0,-1)]
    margen=np.minimum(s+10*libres[0],l.length-s+10*libres[1])
    delta=np.minimum(delta,margen*.55)
    off=gaussian_filter1d(delta[:,None]*u,radio*.55,axis=0)
    off*=np.minimum(1,margen/radio)[:,None]
    # No crear dientes cuando la normal cambia de orientación.
    q=p+off
    activo=np.linalg.norm(off,axis=1)>.05
    q[activo]=gaussian_filter1d(q,radio*.45,axis=0)[activo]
    # No saltar por encima de un vial libre, aunque se solape con pintura.
    # Recortar cada desplazamiento al primer punto de entrada en ese vial.
    limite=protegidos.buffer(.8)
    if not limite.is_empty:
        prepare(limite)
        dist=np.linalg.norm(q-p,axis=1)
        direccion=(q-p)/np.maximum(.001,dist[:,None])
        for paso in np.arange(.25,dist.max(),.25):
            contacto=contains_xy(limite,*(p+paso*direccion).T)
            dist[contacto]=np.minimum(dist[contacto],paso-.25)
        # Limitar el cambio lateral a lo largo de la valla al pasar junto
        # al extremo de un vial. No crear un nuevo retorno transversal.
        paso=.78*(s[1]-s[0])
        for i in range(1,len(dist)):dist[i]=min(dist[i],dist[i-1]+paso)
        for i in range(len(dist)-2,-1,-1):dist[i]=min(dist[i],dist[i+1]+paso)
        dist=np.minimum(dist,gaussian_filter1d(dist,2))
        q=p+dist[:,None]*direccion
    return LineString(q).simplify(.22)

def continuidad(l,eje,zona,interior):
    _,p=muestrear(l)
    p=p[contains_xy(interior,*p.T)]
    if not len(p):return 0.
    u=normal_eje(eje,p)
    return float(np.mean(contains_xy(zona,*(p-5*u).T)))

def analizar(id):
    ruta=Path("comparativas-locales/barreras")/id
    marco=cargar(ruta/"marco.json")
    datos={n:cargar(Path("data/tramos")/(n+".json")) for n in marco}
    pts=cargar(ruta/"eje.json")
    eje=LineString(pts+[pts[0]])
    grava=capas(datos,marco,["grava"])
    pista=unary_union([Polygon(mundo(marco[n],d["izq"]+d["der"][::-1])).buffer(0) for n,d in datos.items()])
    zona=capas(datos,marco,["grava","asfalto","verde","basePintura"])
    nucleo=zona.buffer(-1.25)
    profundo=zona.buffer(-3)
    arido=grava.buffer(-1.25)
    viales=capas(datos,marco,["viales"])
    caminos=[Polygon(mundo(marco[n],p)).buffer(0) for n,d in datos.items() for p in d.get("viales",[])]
    exterior=zona.buffer(.36)
    for g in [nucleo,profundo,arido,exterior]:prepare(g)
    lineas={(n,i):linea(v,marco[n]) for n,d in datos.items() for i,v in enumerate(d["defensas"])}
    informe=[]
    for (n,i),l in lineas.items():
        v=datos[n]["defensas"][i]
        otros=[t for k,t in lineas.items() if k!=(n,i)]
        extremos=[Point(t.coords[j]) for t in otros for j in [0,-1]]
        av=l.intersection(nucleo).length
        fondo=l.intersection(profundo).length
        arena=l.intersection(arido).length
        fila=dict(nombre=n,indice=i,interior=round(av,2),profundo=round(fondo,2),grava=round(arena,2),estado="borde")
        informe.append(fila)
        if av<3:continue
        protegidos=unary_union([g for g in caminos if not g.intersects(l)])
        candidato=extremo_transversal(l,eje,nucleo,extremos)
        if candidato is not None:fila["tipo"]="retorno"
        elif arena<1 and continuidad(l,eje,zona,nucleo)<.5:
            # Un vial situado tras la valla puede prolongarse por debajo de
            # ella. No desplazarla si el asfalto no continúa hacia la pista.
            fila["estado"]="revisar vial paralelo"
            continue
        elif fondo>=5 or arena>=6:
            fila["tipo"]="cruce" if fondo>=5 else "invasión de grava"
            zona_segura=exterior
            if l.intersection(viales).length>3:
                zona_segura=exterior.union(viales.buffer(.4))
                prepare(zona_segura)
            candidato=desplazar(LineString(mundo(marco[n],v["p"])),eje,zona_segura,nucleo,otros,protegidos)
        else:
            fila["estado"]="revisar borde"
            continue
        fila["estado"]="revisar"
        if candidato is None or v.get("inicio") or v.get("fin"):continue
        puntos=pixel(marco[n],candidato.coords).round(3).tolist()
        for j in [0,-1]:
            if Point(l.coords[j]).distance(Point(candidato.coords[j]))<.01:puntos[j]=v["p"][j]
        nuevo=dict(v,p=puntos)
        real=linea(nuevo,marco[n])
        resto=real.intersection(nucleo).length
        fila.update(resto=round(resto,2),profundoTras=round(real.intersection(profundo).length,2),desplazamiento=round(real.hausdorff_distance(l),2),
            viales=round(real.intersection(viales).length-l.intersection(viales).length,2))
        if not real.is_simple or real.length>l.length*1.35 or real.intersects(pista):continue
        if real.intersection(profundo).length>fondo+.05:continue
        if resto>av*.35 or real.distance(eje)<min(7,l.distance(eje))-.02:continue
        if any(real.crosses(t) and not l.crosses(t) for t in otros):continue
        if fila["viales"]>0.1 or real.intersects(protegidos):continue
        fila["estado"]="propuesta"
        v.update(nuevo)
        lineas[n,i]=real
    guardar(ruta/"informe.json",informe)
    for fila in informe:
        if "tipo" in fila:print(fila)
    for n,d in datos.items():
        if any(f["nombre"]==n and f["estado"]=="propuesta" for f in informe):guardar(ruta/(n+".json"),d)

if __name__=="__main__":analizar(sys.argv[1])



