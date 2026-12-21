"""Clasificación por vecindad y unión de superficies de Monza en un plano métrico."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from contourpy import contour_generator
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, GeometryCollection
from shapely.ops import unary_union, nearest_points, split
from corregir import leer, muestrear

raiz=Path("comparativas-locales")
destino=raiz/"continuidad"
guias=leer(Path("scripts/reconstruccion/guias-continuidad.json"))
previas=leer(Path("scripts/reconstruccion/guias-monza.json"))
perfiles={n:leer(destino/n/"base.json") for n in guias}
resolucion=leer(destino/"escala.json")

def guardar(p,d):
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n",encoding="utf8")

def partes(g):
    if g.is_empty:
        return
    if g.geom_type=="Polygon":
        if not g.interiors:
            yield g
        else:
            # La malla de juego recibe polígonos simples. Cortar por el hueco
            # conserva las islas interiores en lugar de rellenarlas.
            x,y=Polygon(g.interiors[0]).representative_point().coords[0]
            a,_,b,_=g.bounds
            for trozo in split(g,LineString([(a-1,y),(b+1,y)])).geoms:
                yield from partes(trozo)
    else:
        for pol in getattr(g,"geoms",[]):
            yield from partes(pol)

def geometria(d,k):
    return unary_union([Polygon(p).buffer(0) for p in d.get(k,[])])

def plano(n,g,inversa=False):
    x,y,_,_,z=perfiles[n]["teselas"]
    m=resolucion[n]
    u,v=(x*256-137829*256*2**(z-18))*m,(y*256-93650*256*2**(z-18))*m
    return affinity.affine_transform(g,[1/m,0,0,1/m,-u/m,-v/m] if inversa else [m,0,0,m,u,v])

def factor(n):
    _,_,w,h,_=perfiles[n]["teselas"]
    return max(w*256/610,h*256/520)

def listas(n,g):
    resultado=[]
    for p in partes(g.simplify(.13)):
        if p.area<.6:continue
        q=np.asarray(plano(n,p,True).exterior.coords)[:-1].round(3)
        if len(q)>2 and Polygon(q).is_valid:
            resultado.append(q.tolist())
    return resultado

def raster(n,g,forma):
    im=Image.new("1",forma[::-1])
    dibujo=ImageDraw.Draw(im)
    for p in partes(plano(n,g,True)):
        dibujo.polygon(list(p.exterior.coords),fill=1)
    return np.asarray(im,bool)

def regiones(n,prob,umbral,area):
    prob[[0,-1],:]=0
    prob[:,[0,-1]]=0
    formas=[]
    for linea in contour_generator(z=prob).lines(umbral):
        if len(linea)<5:continue
        p=plano(n,Polygon(linea).buffer(0)).simplify(.22)
        if p.area>=area:
            formas.append(p)
    return unary_union(formas)

def campo(n,imagen):
    # Diferenciar vegetación, árido y pavimento con cromaticidad, luminosidad
    # y variación local. Expresar todos los radios en metros.
    m=resolucion[n]
    r,g,b=imagen.transpose(2,0,1)
    l=(r+g+b)/3
    def filtrar(v,radio=.52):
        return nd.gaussian_filter(v.astype(np.float32),radio/m)
    textura=np.sqrt(np.maximum(0,filtrar(l*l,.74)-filtrar(l,.74)**2))
    plano_liso=np.clip((46-textura)/29,.1,1)
    gris=(np.ptp(imagen,axis=2)<35)&(b>=r-10)&(b>=g-10)&(l>43)&(l<149)
    piedra=(l>147)&(r>=g-3)&(g>=b-2)&(r-b>6)&(r-b<56)
    pintura=(g-r>19)&(b-r>11)&(g>71)&(b>.76*g)&(b<g+8)&(g<192)
    camino=(l>52)&(l<229)&(np.ptp(imagen,axis=2)<48)&(g-r<6)
    return (filtrar(gris*plano_liso),filtrar(piedra*plano_liso),
            filtrar(pintura*plano_liso,.35),filtrar(camino*plano_liso))

def vial(n,guia,ancho,prob):
    # Cada corte busca a ambos lados de la guía la mejor transición. La
    # confianza en el color controla cuánto se puede variar el ancho.
    m=resolucion[n]
    q=muestrear(guia,.7/m)
    suavizada=nd.gaussian_filter1d(q,1.8,axis=0,mode="nearest")
    normal=np.gradient(suavizada,axis=0)[:,::-1]*[1,-1]
    normal/=np.maximum(.001,np.linalg.norm(normal,axis=1)[:,None])
    eje=q*.22+suavizada*.78
    s=np.arange(-ancho*1.35,ancho*1.35+.1,.2)
    xy=eje[:,None,:]+normal[:,None,:]*(s[None,:,None]/m)
    v=nd.map_coordinates(prob,xy.transpose(2,0,1)[::-1],order=1)
    lados=[]
    for signo in (1,-1):
        dist=s*signo
        coste=np.roll(v,signo*4,axis=1)-np.roll(v,-signo*4,axis=1)
        coste-=.115*(dist-ancho*.60)**2
        coste[:,(dist<.32*ancho)|(dist>ancho)]=-100
        radio=nd.gaussian_filter1d(s[nd.gaussian_filter1d(coste,2,axis=0).argmax(axis=1)],2.3)
        lados.append(eje+normal*radio[:,None]/m)
    return plano(n,Polygon(np.vstack([lados[0],lados[1][::-1]])).buffer(0)).simplify(.24)

def proponer(n,d,pista,muros):
    foto=np.asarray(Image.open(raiz/n/"foto.png").convert("RGB"),np.float32)
    m=resolucion[n]
    gris,piedra,pintura,camino=campo(n,foto)
    local=plano(n,Polygon(d["izq"]+d["der"][::-1]).buffer(0))
    proteccion=muros.intersection(local.buffer(95))
    escala=np.array(foto.shape[1::-1])/previas[n]["vista"]
    red=[vial(n,np.array(e)*escala,w,camino) for w,e in previas[n].get("viales",[])]
    red.extend(vial(n,np.array(e)*factor(n),w,camino) for w,e in guias[n]["vias"])
    anterior=plano(n,geometria(d,"viales"))
    red=unary_union(red+[anterior]).buffer(.85).buffer(-.85)
    # No aceptar atajos por la calzada, los pianos o las defensas.
    red=red.difference(pista.buffer(.45)).difference(proteccion)
    red=unary_union([p for p in partes(red) if p.area>5])
    grava=plano(n,geometria(d,"grava"))
    asfalto=plano(n,geometria(d,"asfalto"))
    verde=plano(n,geometria(d,"verde"))
    base=plano(n,geometria(d,"basePintura"))
    if not grava.is_empty:
        zona=raster(n,grava.buffer(5),piedra.shape)
        arena=regiones(n,piedra*zona,.51,8)
        validas=[p for p in partes(arena) if p.intersection(grava).area>4]
        completo=unary_union(validas)
        # Permitir oclusiones interiores. Retirar salientes hacia caminos
        # oscuros solo en la banda exterior, preservando el núcleo.
        if completo.area>grava.area*.5:
            grava=grava.intersection(completo.buffer(.65).union(grava.buffer(-1.3))).union(completo)
            grava=grava.buffer(1.35).buffer(-1.35)
            grava=unary_union([p for p in partes(grava) if p.area>8])
    if not verde.is_empty or not base.is_empty:
        cerca=raster(n,unary_union([verde,base]).buffer(3),pintura.shape)
        manchas=regiones(n,pintura*cerca,.42,2.4)
        piezas=[p for p in partes(manchas) if p.distance(verde)<1.9 and p.distance(local)<5]
        if piezas:
            propuesta=unary_union(piezas).buffer(.68).buffer(-.68)
            # Evitar que una sombra elimine la parte estrecha de una franja.
            if propuesta.intersection(verde).area>=.8*verde.area:
                verde=propuesta
    # Prolongar escapatorias desde pavimento ya reconocido, sin abrir
    # accesos entre calzadas por mera proximidad.
    if n not in ("meta","recta","boxes"):
        entorno=local.buffer(5).union(asfalto.buffer(6)).union(base.buffer(4))
        cerca=raster(n,entorno,gris.shape)
        zonas=regiones(n,gris*cerca,.64,3).difference(pista)
        nuevos=[p for p in partes(zonas) if p.area>3 and
                (p.distance(asfalto)<1.4 or p.distance(verde)<1.2)]
        if nuevos:
            asfalto=unary_union([asfalto,unary_union(nuevos).difference(proteccion)])
    return {"grava":grava,"asfalto":asfalto,"verde":verde,"viales":red}

def globales(datos,k):
    return unary_union([plano(n,geometria(d,k)) for n,d in datos.items()])

def cortes(n,d):
    vias=geometria(d,"viales").union(geometria(d,"asfalto"))
    escala=np.array(d["teselas"][2:4])*256/previas[n]["vista"]
    m=resolucion[n]
    inter=union=0
    for x,y,u,v in previas[n].get("cortes",[]):
        a,c=np.array([x,y])*escala,np.array([u,v])*escala
        eje=(c-a)/np.linalg.norm(c-a)
        corte=LineString([a,c])
        pred=vias.intersection(LineString([a-3/m*eje,c+3/m*eje]))
        comun=vias.intersection(corte).length
        inter+=comun*m
        union+=(pred.length+corte.length-comun)*m
    return [inter,union]

def verificar(datos):
    # El itinerario ha de quedarse en las vías de servicio y admitir una
    # franja de paso. No basta que ambos puntos toquen cualquier polígono.
    red=globales(datos,"viales")
    erosion=red.buffer(-.48)
    piezas=list(getattr(erosion,"geoms",[erosion]))
    resultados={}
    for n,guia in guias.items():
        resultados[n]={"cortes":cortes(n,datos[n])}
        for tipo in ("pruebas","evitar"):
            resultados[n][tipo]=[]
            for x,y,u,v in guia[tipo]:
                a,b=[plano(n,Point(np.array(p)*factor(n))) for p in ((x,y),(u,v))]
                ok=any(p.distance(a)<2.1 and p.distance(b)<2.1 for p in piezas)
                resultados[n][tipo].append(bool(ok))
    return resultados

def uniones(red,pista,muros):
    # Eliminar cortes cortos entre tramos solo en el mismo nivel y sin cruzar
    # pista ni muros. Los caminos largos requieren una guía explícita.
    componentes=list(partes(red))
    puentes=[]
    for i,a in enumerate(componentes):
        for b in componentes[:i]:
            if a.distance(b)>3:continue
            u,v=nearest_points(a,b)
            franja=LineString([u,v]).buffer(1.28)
            if franja.disjoint(pista) and franja.disjoint(muros):
                puentes.append(franja)
    return puentes

def main():
    pista=unary_union([plano(n,unary_union([Polygon(np.reshape(t,(-1,2))) for t in caras]))
                       for n,caras in leer(destino/"calzada.json").items()]).buffer(.04).buffer(-.04)
    muros=unary_union([plano(n,LineString(b["p"])).buffer(.60 if b.get("acolchada") else .28)
                        for n,d in perfiles.items() for b in d["defensas"]])
    candidatos={n:proponer(n,d,pista,muros) for n,d in perfiles.items()}
    puentes=uniones(unary_union([r["viales"] for r in candidatos.values()]),pista.buffer(.45),muros)
    for franja in puentes:
        cerca=min(candidatos.values(),key=lambda r:r["viales"].distance(franja))
        cerca["viales"]=cerca["viales"].union(franja)
    propuesta={}
    for n,d in perfiles.items():
        q=dict(d)
        for k,g in candidatos[n].items():
            if k=="verde" and g.equals(plano(n,geometria(d,k))):
                continue
            if not g.is_empty:
                q[k]=listas(n,g)
        guardar(destino/n/"resultado.json",q)
        propuesta[n]=q
    a,b=verificar(perfiles),verificar(propuesta)
    guardar(destino/"enlaces.json",{n:[a[n],b[n]] for n in guias})
    for n in guias:
        print(n,a[n]["pruebas"],b[n]["pruebas"],b[n]["evitar"])
    print("Enlaces",sum(sum(a[n]["pruebas"]) for n in guias),sum(sum(b[n]["pruebas"]) for n in guias),
          "de",sum(len(a[n]["pruebas"]) for n in guias))

if __name__=="__main__":
    main()
