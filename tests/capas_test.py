"""python -B tests/capas_test.py"""
import sys
import unittest
sys.path.insert(0,"scripts/reconstruccion")
import numpy as np
import bordes,capas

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
    def test_guias_interpolan_solo_cerca(s):
        r=bordes.objetivos([[0,None,8],[30,None,9],[90,None,5]],np.arange(0,99,3.))
        s.assertAlmostEqual(r[5,1],8.5);s.assertTrue(np.isnan(r[15,1]));s.assertTrue(np.isnan(r[:,0]).all())

if __name__=="__main__":unittest.main()
