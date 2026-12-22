"""python -B tests/capas_test.py"""
import sys
import unittest
sys.path.insert(0,"scripts/reconstruccion")
import numpy as np
import bordes,borrador,capas,peraltes

def recta():
    v=capas.Vuelta.__new__(capas.Vuelta)
    v.n=100;v.c=np.array([[i*3.,0,0,1] for i in range(100)],float);v.b=np.tile([-5.,6.],(100,1))
    return v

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

if __name__=="__main__":unittest.main()
