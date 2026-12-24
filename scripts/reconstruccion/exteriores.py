"""Ajustar elementos exteriores a partir de perfiles, corredores y ortofotos."""
import json, sys
from pathlib import Path
from copy import deepcopy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely.geometry import LineString, Polygon, Point
from shapely.ops import unary_union
from contourpy import contour_generator
from corregir import leer, muestrear

raiz=Path("comparativas-locales")
salida=raiz/"exteriores"
guias=leer(Path("scripts/reconstruccion/guias-monza.json"))
pit=leer(salida/"pit.json")

def guardar(p,d):
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n",encoding="utf8")

def puntos(p):
    return np.asarray(p.exterior.coords)[:-1].round(2).tolist()

def simples(p):
    if p.is_empty:
        return []
    if p.geom_type=="Polygon":
        return [p] if not p.interiors else []
    return [q for q in getattr(p,"geoms",[]) if q.geom_type=="Polygon" and not q.interiors]

def mascara(forma,poligonos):
    # Rasterización numérica para comparar las superficies en la rejilla XYZ.
    lienzo=Image.new("1",forma[::-1])
    dibujo=ImageDraw.Draw(lienzo)
    for p in poligonos:
        if len(p)>=3:
            dibujo.polygon([tuple(z) for z in p],fill=1)
    return np.asarray(lienzo,dtype=bool)

def leer_perfil(imagen,xy):
    return nd.map_coordinates(imagen,xy.transpose(2,0,1)[::-1],order=1,mode="nearest")

def ajustar_muro(b,luz,m,calzada,anclas):
    p=np.asarray(b["p"],float)
    linea=LineString(p)
    if linea.length*m<8:
        return
    q=muestrear(p,1/m)
    # Interpolar la corrección de los anclajes cercanos a lo largo de la
    # defensa. No conectar huecos ni extrapolar a las defensas vecinas.
    s=np.linspace(0,linea.length,len(q))
    ajustes=[]
    for punto in anclas:
        dist=linea.project(punto)
        anterior=linea.interpolate(dist)
        if anterior.distance(punto)*m>8:continue
        ajustes.append((dist,np.array(punto.coords[0])-anterior.coords[0]))
    if ajustes:
        ajustes.sort(key=lambda a:a[0])
        x=np.array([a[0] for a in ajustes])
        correccion=np.column_stack([np.interp(s,x,[a[1][k] for a in ajustes]) for k in (0,1)])
        peso=np.clip(1-np.maximum(x[0]-s,s-x[-1])*m/28,0,1)
        q=q+correccion*peso[:,None]
    normal=np.gradient(q,axis=0)[:,::-1]*[1,-1]
    normal/=np.maximum(.001,np.linalg.norm(normal,axis=1)[:,None])
    pasos=np.arange(-4,4.01,.2)
    valores=leer_perfil(luz,q[:,None,:]+normal[:,None,:]*(pasos[None,:,None]/m))
    # Contraste longitudinal estable de una banda estrecha contra los dos lados.
    valores=nd.gaussian_filter1d(valores,2,axis=0)
    ancho=5 if b.get("acolchada") else 3
    izq=np.roll(valores,ancho,axis=1)
    der=np.roll(valores,-ancho,axis=1)
    valle=(izq+der)/2-valores
    señal=(np.maximum(valle,0) if b.get("acolchada") else abs(valle))+.24*abs(izq-der)
    señal-=3.8*pasos**2
    señal[:,abs(pasos)>2.8]=-100
    mejor=señal.argmax(axis=1)
    delta=pasos[mejor]*np.clip((señal.max(axis=1)-9)/17,0,1)
    delta=nd.gaussian_filter1d(nd.median_filter(delta,5),4)
    delta*=np.minimum(1,np.minimum(np.arange(len(q)),np.arange(len(q))[::-1])/6)
    mod=q+normal*delta[:,None]*(.25 if ajustes else .55)/m
    nuevo=LineString(mod).simplify(.22/m)
    if nuevo.is_simple and nuevo.distance(calzada)*m>=min(.85,linea.distance(calzada)*m) and (ajustes or np.max(abs(delta))>.35):
        b["p"]=np.asarray(nuevo.coords).round(2).tolist()

def camino(guia,ancho,rgb,m,calzada):
    # Explorar a ambos lados del eje aproximado hasta un cambio de color o textura.
    q=muestrear(guia,.85/m)
    q[2:-2]=nd.gaussian_filter1d(q,1.8,axis=0)[2:-2]
    n=np.gradient(q,axis=0)[:,::-1]*[1,-1]
    n/=np.maximum(.001,np.linalg.norm(n,axis=1)[:,None])
    paso=.2
    s=np.arange(-ancho,ancho+.01,paso)
    bandas=q[:,None,:]+n[:,None,:]*(s[None,:,None]/m)
    v=np.stack([leer_perfil(c,bandas) for c in rgb],axis=-1)
    luz=v.mean(axis=2)
    contraste=np.abs(np.gradient(luz,axis=1))
    neutro=(np.ptp(v,axis=2)<42)&(luz>55)&(luz<231)
    candidatos=[]
    for signo in (1,-1):
        estimacion=contraste+15*(np.roll(neutro,signo*3,axis=1).astype(float)-np.roll(neutro,-signo*3,axis=1))
        estimacion-=8*(s*signo-ancho/2)**2
        estimacion[:,(s*signo<.24*ancho)|(s*signo>.82*ancho)]=-1e4
        distancia=nd.gaussian_filter1d(s[nd.gaussian_filter1d(estimacion,1,axis=0).argmax(axis=1)],2)
        candidatos.append(q+n*distancia[:,None]/m)
    forma=Polygon(np.vstack((candidatos[0],candidatos[1][::-1]))).buffer(0).simplify(.23/m)
    return [puntos(p) for p in simples(forma.difference(calzada.buffer(.3/m))) if p.area*m*m>6]

def verde(d,rgb,m,calzada):
    r,g,b=rgb
    # Eliminar vegetación, sombras y pintura de los bordillos.
    zona=mascara(g.shape,[puntos(p) for p in simples(calzada.buffer(14/m))])
    pista=mascara(g.shape,[puntos(p) for p in simples(calzada)])
    previo=d["verde"]+[e["p"] for e in d.get("extras",[]) if e["color"] in (0x277c63,0x317e64)]
    otros=[e for e in d.get("extras",[]) if e["color"] not in (0x277c63,0x317e64)]
    excluir=mascara(g.shape,[e["p"] for e in otros if e["h"]>.023])
    for k in d["pianos"]:
        if k.get("p"):
            excluir=excluir|mascara(g.shape,[puntos(LineString(k["p"]).buffer(.5*k["ancho"]/m))])
    dominio=zona&~pista&~excluir
    turquesa=(g-r>19)&(b-r>12)&(g>73)&(b>.78*g)&(b<g+7)&(g<190)
    yy,xx=np.indices(g.shape,dtype=np.int16)
    reserva=((xx+3*yy)%5==0)
    trabajo=nd.gaussian_filter((turquesa&~reserva&dominio).astype(float),.5/m)
    contornos=contour_generator(z=trabajo).lines(.32)
    nuevas=[]
    for contorno in contornos:
        if len(contorno)<8 or not np.allclose(contorno[0],contorno[-1]):continue
        pol=Polygon(contorno).buffer(0).simplify(.22/m)
        if pol.area*m*m<5 or pol.distance(calzada)*m>5:continue
        for p in simples(pol.buffer(.22/m).simplify(.16/m)):
            if p.area*m*m>=5:nuevas.append(puntos(p))
    # Si no hay evidencia suficiente, conservar las marcas del perfil inicial.
    if nuevas:
        # Conservar el sustrato pavimentado cuando se estrecha una franja
        # pintada encima de una escapatoria. No dejar hierba entre colores.
        if d["asfalto"] or otros:
            d["basePintura"]=previo
        d["verde"]=nuevas
        d["extras"]=otros
    else:
        nuevas=previo
    def medir(poligonos):
        a=mascara(g.shape,poligonos)
        validos=dominio&reserva
        return [float((validos&(a&turquesa)).sum()*5*m*m),float((validos&(a|turquesa)).sum()*5*m*m)]
    return [medir(previo),medir(nuevas)]

def pitlane(luz):
    # Detectar dos marcas claras separadas por un paso oscuro frente a los garajes.
    controles=guias["meta"]["carrilPixeles"]
    eje=np.array(pit["secciones"])
    eje=eje[eje[:,1].argsort()]
    muestras=eje[np.min(abs(eje[:,1,None]-np.array(controles)[:,1]),axis=1)>6]
    candidatos=np.arange(1.95,3.55,.01)
    def valor(t):
        return leer_perfil(luz,muestras[:,None,:2]+muestras[:,None,2:]*t[None,:,None])
    marcas=np.minimum(valor(candidatos-.31),valor(candidatos+.31))
    interior=sum(valor(candidatos+k) for k in [-.14,0,.14])/3
    nota=nd.gaussian_filter1d(marcas-interior,2,axis=1)
    buenos=nota.max(axis=1)>22
    if buenos.sum()<10:raise ValueError("No hay suficientes cortes claros en boxes")
    ajuste=round(float(np.median(candidatos[nota[buenos].argmax(axis=1)])),3)
    def error(offset):
        linea=LineString(eje[:,:2]+eje[:,2:]*offset)
        return [round(linea.distance(Point(p))*pit["m"],4) for p in controles]
    return ajuste,[error(pit["desplazamiento"]),error(ajuste)]

def procesar(n,guia):
    ruta=salida/n
    original=leer(ruta/"base.json")
    d=deepcopy(original)
    m=pit["m"]*2**(18-d["teselas"][4])
    imagen=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),dtype=np.float32)
    rgb=imagen.transpose(2,0,1)
    luz=imagen.mean(axis=2)
    escala=np.array(imagen.shape[1::-1])/guia["vista"]
    calzada=Polygon(d["izq"]+d["der"][::-1]).buffer(0)
    lineas=[LineString(b["p"]) for b in d["defensas"]]
    anclas=[[] for _ in lineas]
    for pt in guia.get("muros",[])[::2]:
        p=Point(np.array(pt)*escala)
        anclas[np.argmin([l.distance(p) for l in lineas])].append(p)
    for i,defensa in enumerate(d["defensas"]):
        ajustar_muro(defensa,luz,m,calzada,anclas[i])
    d["viales"]=[p for ancho,eje in guia.get("viales",[]) for p in camino(np.array(eje)*escala,ancho,rgb,m,calzada)]
    ajustados=sum(a!=b for a,b in zip(original["defensas"],d["defensas"]))
    # Abrir pasos transversales cortos. Cuando el vial discurre paralelo al
    # muro se mantiene la protección y se recorta únicamente el pavimento.
    defensas=[]
    viales=[Polygon(p) for p in d["viales"]]
    for defensa in d["defensas"]:
        linea=LineString(defensa["p"])
        cortes=[]
        for i,v in enumerate(viales):
            largo=linea.intersection(v).length*m
            if not largo:continue
            if largo<=7 and linea.crosses(v) and not any(v.contains(Point(p)) for p in (linea.coords[0],linea.coords[-1])):
                cortes.append(v.buffer(.25/m))
            else:
                viales[i]=v.difference(linea.buffer(.4/m))
        if not cortes:
            defensas.append(defensa)
            continue
        trozos=linea.difference(unary_union(cortes))
        for trozo in getattr(trozos,"geoms",[trozos]):
            if trozo.length*m<1:continue
            parte={**defensa,"p":np.asarray(trozo.coords).round(2).tolist()}
            if trozo.coords[0]!=linea.coords[0]:parte.pop("inicio",None)
            if trozo.coords[-1]!=linea.coords[-1]:parte.pop("fin",None)
            defensas.append(parte)
    d["defensas"]=defensas
    d["viales"]=[puntos(p) for v in viales for p in simples(v) if p.area*m*m>5]
    resultado={"nombre":n,"m":m,"verde":verde(d,rgb,m,calzada)}
    if n=="meta":
        d["desplazamientoBoxes"],resultado["pit"]=pitlane(luz)
        print("Desplazamiento de boxes",d["desplazamientoBoxes"])
    resultado["muros"]=[]
    resultado["viales"]=[]
    for perfil in (original,d):
        muros=unary_union([LineString(b["p"]) for b in perfil["defensas"]])
        resultado["muros"].append([round(Point(np.array(pt)*escala).distance(muros)*m,4) for pt in guia.get("muros",[])[1::2]])
        vias=unary_union([Polygon(p).buffer(0) for p in perfil["asfalto"]+perfil.get("viales",[])])
        inter=union=0
        for x,y,u,v in guia.get("cortes",[]):
            a,c=np.array([x,y])*escala,np.array([u,v])*escala
            eje=(c-a)/np.linalg.norm(c-a)
            corte=LineString([a,c])
            pred=vias.intersection(LineString([a-3/m*eje,c+3/m*eje]))
            comun=vias.intersection(corte).length
            inter+=comun*m
            union+=(pred.length+corte.length-comun)*m
        resultado["viales"].append([inter,union])
    resultado["numCortes"]=len(guia.get("cortes",[]))
    resultado["tramosViales"]=len(d["viales"])
    resultado["murosAjustados"]=ajustados
    guardar(ruta/"propuesta.json",d)
    guardar(ruta/"metricas.json",resultado)
    return resultado

def unir_defensas(datos):
    secciones=leer(raiz/"secciones.json")
    rutas=[salida/t["nombre"]/"propuesta.json" for t in secciones]
    perfiles=[leer(ruta) for ruta in rutas]
    for i,actual in enumerate(perfiles):
        anterior=perfiles[i-1]
        for lado in (-1,1):
            final=next((b for b in anterior["defensas"] if b.get("fin")==lado),None)
            inicio=next((b for b in actual["defensas"] if b.get("inicio")==lado),None)
            # Un extremo sin pareja no debe dirigirse a una barrera procedural
            # que el perfil contiguo ha sustituido por completo.
            if final:final.pop("fin")
            if inicio:inicio.pop("inicio")
            if not (final and inicio):continue
            a,b=[np.array(t["cortes"][j]) for t,j in [(secciones[i-1],-1),(secciones[i],0)]]
            def local(p,e):
                u,v=e[2:]
                return (np.asarray(p)-e[:2])@np.array([[v,u],[-u,v]])/(u*u+v*v)
            def pixel(p,e):
                u,v=e[2:]
                return (e[:2]+np.array([[v,u],[-u,v]])@p).round(3).tolist()
            iz=local(final["p"],a)
            de=local(inicio["p"],b)
            # Recortar la parte duplicada, manteniendo las secciones ya
            # coincidentes incluso si se encuentran más allá de la costura.
            if iz[-1,0]>de[0,0]-2:
                iz=iz[iz[:,0]<de[0,0]-2]
                if len(iz)<2:continue
                final["p"]=final["p"][:len(iz)]
            if abs(iz[-1,1]-de[0,1])>9:continue
            final["p"].append(pixel(de[0],a))
    for ruta,d in zip(rutas,perfiles):
        guardar(ruta,d)
    for r,d in zip(datos,perfiles):
        guia=guias[r["nombre"]]
        escala=np.array(d["teselas"][2:4])*256/guia["vista"]
        geometria=unary_union([LineString(b["p"]) for b in d["defensas"]])
        r["muros"][1]=[round(Point(np.array(p)*escala).distance(geometria)*r["m"],4) for p in guia.get("muros",[])[1::2]]
        guardar(salida/r["nombre"]/"metricas.json",r)

if __name__=="__main__":
    datos=[procesar(n,g) for n,g in guias.items()]
    unir_defensas(datos)
    guardar(salida/"medidas.json",datos)

