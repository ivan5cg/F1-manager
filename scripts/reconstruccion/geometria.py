"""Pasar el mapa semántico de un circuito a superficies con relieve común."""
import sys
from copy import deepcopy
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from contourpy import contour_generator
from shapely import affinity
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union
from corregir import leer
from semantica import partes,guardar,paso

id=sys.argv[1] if __name__=="__main__" and len(sys.argv)>1 else "monza"
raiz=Path("comparativas-locales")
carpeta=raiz/"geometria" if id=="monza" else raiz/id/"geometria"
caras=leer(carpeta/"pista.json")
base={n:leer(carpeta/n/"base.json") for n in caras}
archivo_guias=Path(__file__).with_name("guias-"+id+".json")
guias=leer(archivo_guias) if archivo_guias.exists() else {}
if id!="monza":
    primero=next(iter(base))
    paso=leer(raiz/primero/"eje.json")["m"]*2**(base[primero]["teselas"][4]-18)
origen=np.min([np.array(d["teselas"][:2])*256/2**(d["teselas"][4]-18) for d in base.values()],axis=0)

def marco(n):
    x,y,w,h,z=base[n]["teselas"]
    f=2**(z-18)
    a,b=np.array([x,y])*256/f-origen
    return a,b,w*256//f,h*256//f,f

def transformar(n,g,inversa=False):
    a,b,_,_,f=marco(n)
    return affinity.affine_transform(g,[f,0,0,f,-a*f,-b*f] if inversa else [1/f,0,0,1/f,a,b])

def unir(ps):
    return unary_union([Polygon(p).buffer(0) for p in ps])

def capa(n,k):
    d=base[n]
    return transformar(n,unir(d.get(k,[])+d.get("materiales",{}).get(k,[])))

def cortes(n,g):
    if n not in guias:return [0,0]
    x,y,w,h,_=marco(n)
    escala=np.array([w,h])/guias[n]["vista"]
    inter=union=0
    for u,v,a,b in guias[n].get("cortes",[]):
        ini,fin=np.array([[u,v],[a,b]])*escala+[x,y]
        margen=(fin-ini)/np.linalg.norm(fin-ini)*3/paso
        linea=LineString([ini,fin])
        comun=g.intersection(linea).length
        pred=g.intersection(LineString([ini-margen,fin+margen])).length
        inter+=comun*paso
        union+=(pred+linea.length-comun)*paso
    return [inter,union]

def raster(g,n):
    x,y,w,h,_=marco(n)
    img=Image.new("L",(w,h))
    lapiz=ImageDraw.Draw(img)
    for p in partes(g.intersection(box(x,y,x+w,y+h))):
        lapiz.polygon([(a-x,b-y) for a,b in p.exterior.coords],1)
    return np.asarray(img)>0

def contornos(n,campo,minimo):
    x,y,*_=marco(n)
    # Un contorno interior resta la isla que rodea. No rellenar medianas.
    formas=[]
    for linea in contour_generator(z=np.pad(campo,1)).lines(.5):
        if len(linea)<5:continue
        p=Polygon(linea+[x-1,y-1]).buffer(0)
        if p.area*paso**2>=minimo:formas.append(p.simplify(.18/paso))
    if not formas:return []
    formas.sort(key=lambda p:-p.area)
    resultado=unary_union([])
    for p in formas:
        resultado=resultado.symmetric_difference(p)
    return list(partes(resultado))

def poligonos(g,n,minimo):
    for p in partes(g):
        if p.area*paso**2<minimo:continue
        puntos=np.asarray(transformar(n,p,True).exterior.coords)[:-1].round(5)
        puntos=puntos[np.any(puntos!=np.roll(puntos,1,axis=0),axis=1)]
        if len(puntos)>=3 and Polygon(puntos).is_valid:
            yield puntos.tolist()

def main():
    perfiles=deepcopy(base)
    trazado={n:transformar(n,unir([np.reshape(t,(-1,2)) for t in caras[n]])).buffer(.04/paso).buffer(-.04/paso) for n in base}
    pista=unary_union(list(trazado.values()))
    muros=unary_union([transformar(n,LineString(b["p"])).buffer((.66 if b.get("acolchada") else .38)/paso)
        for n,d in base.items() for b in d["defensas"]])
    grupos={k:unary_union([capa(n,k) for n in base]) for k in ["grava","asfalto","verde","basePintura","viales","tierra","pavimento"]}
    ocupado=unary_union([pista,*grupos.values()])
    # Banda de exclusión a ambos lados de los muros y trazado real de la malla.
    protegido=muros.union(pista)
    # El cierre morfológico solo sirve para localizar huecos iniciales.
    # El color y la vecindad deciden qué parte de ellos se reconstruye.
    huecos=ocupado.buffer(1.35/paso,quad_segs=4).buffer(-1.35/paso,quad_segs=4).difference(ocupado).difference(muros)
    huecos=unary_union([p for p in partes(huecos) if p.area*paso**2>.5])
    informes={}
    accesos=list(getattr(grupos["viales"],"geoms",[grupos["viales"]]))
    calles=grupos["viales"]
    asignados=unary_union([])
    # Resolver en primer lugar las fotos de mayor resolución.
    for n in sorted(base,key=lambda k:-marco(k)[4]):
        x,y,w,h,f=marco(n)
        local=box(x,y,x+w-1,y+h-1).intersection(trazado[n].buffer(68/paso))
        sem=np.asarray(Image.open(carpeta/n/"clases.png"))
        if sem.shape!=(h,w):raise ValueError(n)
        foto=Image.open(raiz/n/"foto.png").convert("RGB").resize((w,h),Image.Resampling.BOX)
        rgb=np.asarray(foto,np.float32)
        r,g,b=rgb.transpose(2,0,1)
        l=(r+g+b)/3
        suavizar=lambda a:nd.gaussian_filter(a.astype(np.float32),.58/paso)
        textura=np.sqrt(np.maximum(0,suavizar(l*l)-suavizar(l)**2))
        consistencia=(textura<26)&(l>63)&(l<211)&(g-r<6)
        apoyo_foto={4:suavizar(consistencia&(r-b>7)&(r-b<63)),
                    5:suavizar(consistencia&(np.ptp(rgb,axis=2)<30))}
        libre=local.difference(ocupado).difference(muros).difference(asignados)
        aux=grupos["viales"].difference(grupos["tierra"]).union(grupos["asfalto"]).union(grupos["basePintura"])
        medidas={}
        vias=unary_union([capa(n,k) for k in ("viales","asfalto","pavimento","tierra")])
        inicial=cortes(n,vias)
        anterior=inicial
        focos=[]
        nuevo=[]
        for k,indice,apoyo,alcance,minimo in [
            ("verde",3,grupos["verde"],3,1.2),
            ("grava",2,grupos["grava"],6,3),
            ("tierra",4,grupos["tierra"],4,4),
            ("pavimento",5,aux,4,4)]:
            if apoyo.is_empty:continue
            vecino=apoyo.intersection(local.buffer(10/paso))
            if vecino.is_empty:continue
            cerca=vecino.buffer(alcance/paso)
            zona=raster(cerca.intersection(local),n)
            evidencia=sem==indice
            # La sombra de un vial gris y el asfalto principal pueden
            # compartir etiqueta. Solo prolongar fuera de la banda protegida.
            if indice==5:
                evidencia|=(sem==1)&(apoyo_foto[5]>.78)
                evidencia|=(sem==4)&(apoyo_foto[5]>.82)&(r-b<12)
            prob=nd.gaussian_filter(evidencia.astype(np.float32),(.34 if indice==3 else .65)/paso)
            # Evitar que una sombra del bosque junto al asfalto genere un vial.
            posible=(prob>.51)&zona
            if indice in apoyo_foto:posible&=apoyo_foto[indice]>.55
            formas=contornos(n,nd.gaussian_filter(posible.astype(np.float32),.43/paso),minimo)
            candidatas=[]
            for p in formas:
                if p.distance(vecino)*paso>1.3:continue
                if k in ("tierra","pavimento") and p.buffer(-.68/paso).is_empty:continue
                # Coser el borde al material de apoyo solo si el hueco es corto.
                juntos=p.union(vecino.intersection(p.buffer(2/paso)))
                cierre=juntos.buffer(.79/paso,quad_segs=4).buffer(-.79/paso,quad_segs=4)
                candidatas.append(cierre.intersection(p.buffer(1.4/paso)))
            piezas=unary_union(candidatas).simplify(.14/paso).intersection(libre)
            if indice in (4,5):
                piezas=piezas.difference(pista.buffer(.45/paso))
                # Mantener estrechos los márgenes de los viales. Permitir
                # mayor extensión en escapatorias y costuras entre materiales.
                margen=vecino.buffer(1.05/paso).union(huecos.intersection(local))
                if indice==5:
                    margen=margen.union(grupos["asfalto"].intersection(local).buffer(3.2/paso))
                # Un ramal que continúa fuera del margen debe tener cuerpo
                # propio. Una franja lateral estrecha nunca lo justifica.
                for ramal in partes(piezas.difference(vecino.buffer(.55/paso))):
                    if ramal.buffer(-1.22/paso).is_empty or ramal.area*paso**2>80:continue
                    if ramal.distance(vecino)*paso<.65:
                        margen=margen.union(ramal.buffer(.12/paso))
                piezas=piezas.intersection(margen)
            validas=[]
            for p in partes(piezas):
                if p.distance(vecino)*paso>.08:continue
                if p.area*paso**2<minimo:continue
                if k in ("tierra","pavimento"):
                    if sum(p.distance(q)*paso<.06 for q in accesos)>1:continue
                    if p.distance(grupos["asfalto"])*paso<.05 and p.distance(grupos["viales"])*paso<.05:
                        continue
                validas.append(p)
            ps=[]
            for puntos in poligonos(unary_union(validas),n,minimo):
                if indice in (4,5) and inicial[1]:
                    propuesta=vias.union(transformar(n,Polygon(puntos)))
                    ajuste=cortes(n,propuesta)
                    if ajuste[0]/ajuste[1]+1e-6<anterior[0]/anterior[1]:continue
                    vias,anterior=propuesta,ajuste
                ps.append(puntos)
            if not ps:continue
            pieza=transformar(n,unir(ps))
            if indice in (4,5):calles=calles.union(pieza)
            perfiles[n].setdefault("materiales",{}).setdefault(k,[]).extend(ps)
            medidas[k]=pieza.area*paso**2
            libre=libre.difference(pieza)
            nuevo.append(pieza)
            for p in partes(pieza):
                punto=transformar(n,p.representative_point(),True)
                focos.append([round(p.area*paso**2,1),k,round(punto.x),round(punto.y)])
        total=unary_union(nuevo)
        if total.intersection(protegido).area*paso**2>.01:raise ValueError("Cruce con pista o muro "+n)
        asignados=asignados.union(total)
        informes[n]={"areas":medidas,"focos":sorted(focos,reverse=True)[:12],
                     "cortes":[inicial,anterior],
                     "cosido":total.intersection(huecos).area*paso**2}
        guardar(carpeta/n/"resultado.json",perfiles[n])
        print(n,round(total.area*paso**2),round(informes[n]["cosido"],1),len(focos),flush=True)
    for p in getattr(calles,"geoms",[calles]):
        if sum(p.intersection(q).area>1 for q in accesos)>1:raise ValueError("Enlace entre viales separados")
    guardar(carpeta/"areas.json",informes)
    guardar(carpeta/"resumen.json",{"huecos":huecos.area*paso**2,
        "restantes":huecos.difference(asignados).area*paso**2,
        "nueva":asignados.difference(ocupado).area*paso**2})
if __name__=="__main__":main()
