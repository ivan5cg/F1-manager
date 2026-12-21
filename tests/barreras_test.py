"""Regresiones geométricas sin descargar ortofotos ni usar cachés locales."""
import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts/reconstruccion"))
from barreras import (LineString, Point, Polygon, cargar, capas, linea, mundo,
                       continuidad, extremo_transversal, desplazar)

class Barreras(unittest.TestCase):
    def test_antiguo_retorno_de_repsol(self):
        # Reconstrucción del extremo erróneo con puntos del perfil antiguo.
        n="bcn-seat"
        d=cargar(Path("data/tramos/bcn-seat.json"))
        m=[[-416.810932,-197.947272],[-416.588173,-197.947427],[-416.811088,-198.170031]]
        eje=LineString([[-225,-259],[-245.31,-290.62],[-264,-320]])
        ancla=Point(mundo(m,[890.81,493.49]))
        extremo=[[823.07,449.7],[845,467.9],[865.5,484.51],[877.95,494.73],
                 [879.14,496.58],[879.43,498.59],[878.83,500.75]]
        l=linea(dict(p=extremo+d["defensas"][0]["p"][1:]),m)
        # La primera franja de grava pertenece al mosaico anterior.
        rep=cargar(Path("data/tramos/bcn-repsol.json"))
        mr=mundo(m,[[-256,-768],[-255,-768],[-256,-767]])
        zona=capas({n:d,"rep":rep},{n:m,"rep":mr},["grava"]).buffer(-1.25)
        self.assertGreater(l.intersection(zona).length,4)
        for lado in [1,-1]:
            sol=extremo_transversal(LineString(list(l.coords)[::lado]),eje,zona,[ancla])
            self.assertIsNotNone(sol)
            self.assertLess(sol.intersection(zona).length,.05)
            self.assertLess(sol.distance(ancla),.01)
        self.assertIsNone(extremo_transversal(l,eje,zona,[]))

    def test_respetar_vial_paralelo(self):
        eje=LineString([(0,0),(100,0)])
        muro=LineString([(5,20),(95,20)])
        zona=Polygon([(0,18),(100,18),(100,33),(0,33)])
        self.assertEqual(continuidad(muro,eje,zona,zona.buffer(-1)),0)

    def test_retranqueo_sin_cortar_vial_ni_romper_extremos(self):
        eje=LineString([(0,0),(100,0)])
        muro=LineString([(0,17),(100,17)])
        zona=Polygon([(20,7),(80,7),(80,25),(20,25)])
        servicio=Polygon([(0,26),(100,26),(100,31),(0,31)])
        vecinas=[LineString([(-5,17),(0,17)]),LineString([(100,17),(105,17)])]
        sol=desplazar(muro,eje,zona.buffer(.36),zona.buffer(-1.25),vecinas,servicio)
        self.assertEqual(sol.coords[0],muro.coords[0])
        self.assertEqual(sol.coords[-1],muro.coords[-1])
        self.assertFalse(sol.intersects(servicio))
        self.assertLess(sol.intersection(zona.buffer(-1.25)).length,5)

if __name__=="__main__":unittest.main()
