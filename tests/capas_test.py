"""python -B tests/capas_test.py"""
import sys
import unittest
sys.path.insert(0,"scripts/reconstruccion")
import numpy as np
import bordes,borrador,capas,cierres,colores,lineas,peraltes,planta
from shapely.geometry import LineString

def recta():
    v=capas.Vuelta.__new__(capas.Vuelta)
    v.n=100;v.c=np.array([[i*3.,0,0,1] for i in range(100)],float);v.b=np.tile([-5.,6.],(100,1))
    return v

def anillo():
    """Vuelta circular de 3000 m a un píxel por metro. El lateral positivo cae hacia fuera."""
    v=capas.Vuelta.__new__(capas.Vuelta);v.n=1000;w=np.arange(1000)*2*np.pi/1000;n=np.stack([np.cos(w),np.sin(w)],1)
    v.c=np.hstack([n*3000/2/np.pi,n]);v.b=np.tile([-5.,6.],(1000,1));v.plan={"x-01":{"fin":1500},"x-02":{"fin":3000}}
    return v

def en_planta(*piezas,**mas):
    # Los puntos se escriben como metro;lateral y se pasan a píxeles de un recorte a mitad de escala.
    v=anillo();p=planta.Planta(v,{"r":dict(x=-900,y=-900,escala=.5)})
    def px(t):
        r=[]
        for w in t.split():
            if ";" in w:
                b,_,w=w.rpartition(":");m,l=map(float,w.split(";"));x,y=(p.pos(m,l)+900)/2;w=(b+":" if b else "")+f"{x},{y}"
            r.append(w)
        return " ".join(r)
    piezas=[dict(recorte="r",**{k:[px(t) for t in q] if isinstance(q[0],str) else q for k,q in d.items()}) for d in piezas]
    return planta.compilar(p,dict(piezas=piezas,**mas)),v

class Anotaciones(unittest.TestCase):
    def test_borde_relativo(s):
        v=recta()
        s.assertAlmostEqual(v.lateral(30,"b",-1),-4.6);s.assertAlmostEqual(v.lateral(30,"b1.5",1),7.5)
        s.assertAlmostEqual(v.lateral(30,"bi2",0),-7)
        with s.assertRaises(ValueError):v.lateral(30,"b",0)
        with s.assertRaises(ValueError):v.lateral(30,"x",1)
    def test_poligono_sigue_la_linea(s):
        r=recta().linea([[30,"b"],[60,"b"],[60,-20]],True)
        s.assertTrue(all(abs(l+4.6)<1e-6 for m,l in r if m<60 and l>-5))
    def test_cruces_reparados(s):
        for p in capas.valido([[0,0],[40,40],[40,0],[0,40]],"x","claro"):s.assertGreaterEqual(len(p),3)
    def test_pintura_con_hueco_se_parte(s):
        from shapely.geometry import Polygon
        g=Polygon([(0,0),(90,0),(90,60),(0,60)],[[(30,20),(60,20),(60,40),(30,40)]])
        r=capas.sin_huecos(g);s.assertTrue(all(not q.interiors for q in r));s.assertAlmostEqual(sum(q.area for q in r),g.area)
    def test_borde_sin_retroceso(s):
        r=bordes.sin_retroceso([[0,0],[10,0],[8,0],[9,1],[20,1]])
        s.assertTrue(all((b-a)@(c-b)>0 for a,b,c in zip(r,r[1:],r[2:])))
    def test_guias_interpolan_solo_cerca(s):
        r=bordes.objetivos([[0,None,8],[30,None,9],[90,None,5]],np.arange(0,99,3.))
        s.assertAlmostEqual(r[5,1],8.5);s.assertTrue(np.isnan(r[15,1]));s.assertTrue(np.isnan(r[:,0]).all())

    def test_gravas_grandes_no_se_omiten(s):
        q=dict(capa="grava",conf=.55,area=1400,p=[[0,5]])
        s.assertTrue(borrador.puesta(q));s.assertFalse(borrador.puesta({**q,"area":60}))
        s.assertTrue(borrador.capas([q])["borrador"])
    def test_peralte_medido_se_reproduce(s):
        m=np.arange(0,1500,3.);real=peraltes.modelo([300,520,9.,60,800,1000,-6.,50],m)
        _,p=peraltes.proponer(m,real,3)
        s.assertLess(np.abs(peraltes.modelo(np.ravel(p),m)-real).max(),1)
    def test_dos_circuitos_en_las_muestras(s):
        n=np.load(borrador.MUESTRAS)["nombres"];s.assertGreaterEqual(len({q.split("-")[0] for q in n}),2)

def pista(n=40,centro=lambda i:0.):
    """Cortes de una pista oscura de 12 m entre dos lados claros."""
    return np.array([np.where(np.abs(lineas.D-centro(i))<6,40.,150.) for i in range(n)])

class Lineas(unittest.TestCase):
    def test_bordes_por_salto(s):
        r=lineas.saltos(pista(80,lambda i:2*np.sin(i/80*2*np.pi)));c=2*np.sin(np.arange(80)/80*2*np.pi)
        s.assertLess(np.abs(r-np.stack([c-6,c+6],1)).max(),.25)
    def test_hueco_se_interpola(s):
        m=np.arange(0,120,3);r=np.tile([-6.,6.],(40,1));r[20,1]=11
        q,malo=lineas.completar(m,r,120,[(30,45,0)])
        s.assertTrue(np.allclose(q,[-6,6]));s.assertEqual(lineas.rachas(m,malo[:,0]),[(30,45)]);s.assertTrue(malo[20,1])
    def test_piano_por_alternancia_y_su_canto(s):
        v=recta();im=np.full((60,300,3),40.,np.float32);o=np.array([0,-30])
        # Bloques de 2,5 m, blancos y rojos, de 6 a 7,5 m a la derecha.
        for x in range(90,200):im[36:38,x]=250 if int((x-90)/2.5)%2 else (150,30,30)
        p,=lineas.buscar_pianos(v,im,o,v.b);s.assertEqual(p[0],"der");s.assertLess(abs(p[1]-90)+abs(p[2]-200),16);s.assertLess(abs(p[4]-2.5),.3)
        m=np.arange(0,300,3);r,mueve=lineas.cantos(v,im,o,m,np.tile([-5.,6.6],(100,1)),[p])
        s.assertTrue(len(mueve)>20);s.assertLess(np.abs(r[40:60,1]-5.5).max(),.3)
    def test_encaje_recupera_el_desplazamiento(s):
        w=np.arange(200)*2*np.pi/200;N=np.stack([np.cos(w),np.sin(w)],1);X=N*500
        r=np.stack([-6+N@[2,-1],6+N@[2,-1]],1)
        for modo in ("media","peor"):
            p,q=lineas.ajustar(X,N,r,modo);s.assertTrue(np.allclose(p[:2],[2,-1],atol=.1));s.assertLess(lineas.falta(q).max(),.15)

class Cierres(unittest.TestCase):
    def fugas(s,*huecos):
        # Pista horizontal con una defensa a 20 m por cada lado, cerrada en los extremos.
        eje=np.array([(x,200.) for x in range(40,361,2)]);L=[LineString([(20,180),(20,220)]),LineString([(380,180),(380,220)]),LineString([(20,220),(380,220)])]
        x=20
        for a,b in huecos:L.append(LineString([(x,180),(a,180)]));x=b
        L.append(LineString([(x,180),(380,180)]));return cierres.buscar(L,eje,(400,400),1,np.full(len(eje),90.))
    def test_cerrado(s):
        f,_,abierto=s.fugas();s.assertEqual(f,[]);s.assertEqual(len(abierto),0)
    def test_hueco_localizado(s):
        f,tras,abierto=s.fugas((200,230));s.assertEqual(len(f),1);x,y=f[0][1]
        s.assertTrue(190<=x<=240 and 165<=y<=190);s.assertTrue(len(abierto));s.assertFalse(tras[96:104,20:180].any())
    def test_uniones_cortas(s):
        sueltos=[];r=colores.unir([LineString([(0,0),(50,0)]),LineString([(60,0),(90,0)])],lambda *q:sueltos.append(q))
        s.assertEqual(len(r),2);s.assertEqual(len(sueltos),2)

class EnPlanta(unittest.TestCase):
    def area(s,v,ps):
        from shapely.geometry import Polygon
        from shapely.ops import unary_union
        return unary_union([Polygon(v.linea(p,True)) for p in ps])
    def cerca(s,p,q):
        np.testing.assert_allclose(p,q,atol=.15)
    def test_pixel_a_metro_y_lateral(s):
        c,_=en_planta(dict(defensas=["40;30 52;30"],pianos=["der 1400 1600 1.2"]))
        r=c["x-01"]["defensas"][0]["p"];s.cerca([r[0],r[-1]],[[40,30],[52,30]])
        s.assertEqual([c[n]["pianos"] for n in c],[[["der",1400,1500,1.2]],[["der",1500,1600,1.2]]])
    def test_reparte_por_tramos_y_pega_a_la_linea(s):
        c,v=en_planta(dict(grava=["b:1470;6 b:1530;6 1530;20 1500;20 1470;20"]))
        for n in ("x-01","x-02"):
            s.assertEqual(sum(l=="bd" for _,l in c[n]["grava"][0]),2);s.assertAlmostEqual(s.area(v,c[n]["grava"]).area,30*14,delta=25)
    def test_el_asfalto_no_pisa_la_grava_ni_las_defensas(s):
        from shapely.geometry import LineString
        c,v=en_planta(dict(grava=["40;12 100;12 100;25 40;25"],claro=["b:20;6 b:120;6 120;40 20;40"],defensas=["10;35 130;35"]))
        g,k=(s.area(v,c["x-01"][n]) for n in ("grava","claro"));s.assertLess(g.intersection(k).area,2)
        s.assertGreater(k.distance(LineString(v.linea(c["x-01"]["defensas"][0]["p"]))),.3)
    def test_franja_junto_a_la_pista(s):
        q=dict(grava=["b1.3:40;6 b1.3:120;6 120;30 40;30"])
        s.assertNotIn("claro",en_planta(q)[0]["x-01"]);s.assertIn("claro",en_planta(q,franja=1.5)[0]["x-01"])
    def test_cruza_la_meta(s):
        c,_=en_planta(dict(metros=[-60,60],defensas=["-20;30 0;30 20;30"]))
        s.cerca(c["x-02"]["defensas"][0]["p"][-1],[3000,30]);s.cerca(c["x-01"]["defensas"][0]["p"][0],[0,30])
    def test_errores_claros(s):
        for q in (dict(defensas=["otro 1,2 3,4"]),dict(grva=["1,2 3,4"])):
            with s.assertRaises(ValueError):en_planta(q)

if __name__=="__main__":unittest.main()
