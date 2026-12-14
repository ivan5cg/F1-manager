"""Pruebas sin Blender. Desde la raíz: python scripts/circuitos/blender/pruebas.py"""

import sys
import unittest
from pathlib import Path
import tempfile

import numpy as np
import shapely as geo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compila_glb import Circuito, arquitectura, muros, publicar


class Pruebas(unittest.TestCase):
    def test_tipos_opcionales_y_prioridad(self):
        # Perfil circular sintético con una entrada desde el interior del asfalto.
        a = np.arange(128) * 2 * np.pi / 128
        eje = dict(
            xs=100 * np.cos(a),
            ys=100 * np.sin(a),
            wReal=5,
            wr=np.ones(len(a)),
            ds=200 * np.pi / 128,
            length=200 * np.pi,
        )
        env = dict(x0=-200, y0=-200, n=2, paso=400, h=[10] * 4)
        src = dict(
            georef=dict(cx=0, cy=0),
            pista=dict(overrides=[dict(s0=0, s1=80, peralteRad=0.06)]),
            pianos=[dict(s0=98, s1=180, lado=0, astroturf=True)],
            pitlane=dict(
                lado=1,
                invertido=False,
                ancho=6,
                polilinea=[[98, -20], [115, 0], [98, 20]],
                tramos=dict(entradaFin=17, garajesIni=20, garajesFin=30, salidaIni=34),
                muro=dict(tipo="concrete", uIni=17, uFin=35),
                cajones=[],
            ),
            gradas=[],
            edificios=[dict(tipo="torre", gx=150, gy=20, ang=0, largo=12, fondo=8, alto=15)],
            muros=[dict(tipo="armco", polilinea=[[-120, -15], [-120, 15]], publicidad=True, valla=True)],
            escapatorias=[
                dict(
                    material="hierba", prioridad=1, poligono=[[0, 110], [20, 110], [20, 130], [0, 130]]
                ),
                dict(
                    material="asfalto", prioridad=2, poligono=[[5, 115], [15, 115], [15, 125], [5, 125]]
                ),
            ],
        )
        c = Circuito(src, {}, eje, env)
        c.pista()
        c.boxes()
        arquitectura(c)
        muros(c)
        c.escapatorias()
        areas = {}
        for (nombre, mat), vertices in c.mallas.items():
            a = np.asarray(vertices)
            if nombre.startswith("ESCAPATORIAS") or nombre in ("PISTA", "PITLANE", "PIANOS"):
                areas[nombre] = geo.union_all(geo.polygons(a[:, :2].reshape(-1, 3, 2)))
        self.assertAlmostEqual(areas["ESCAPATORIAS_ASFALTO"].area, 100)
        self.assertAlmostEqual(areas["ESCAPATORIAS_HIERBA"].area, 300)
        self.assertAlmostEqual((areas["PISTA"] & areas["PITLANE"]).area, 0)
        self.assertEqual(max(v[3] for v in c.mallas["PIANOS", "MAT_PIANO"]), 2)
        for k in ("MUROS_ARMCO", "VALLAS", "PUBLICIDAD", "EDIFICIOS_LOD0", "EDIFICIOS_LOD1"):
            self.assertIn(k, {n for n, m in c.mallas})

    @unittest.skipUnless(sys.platform == "win32", "Sustitución transaccional NTFS")
    def test_revierte_si_falta_el_segundo_archivo(self):
        from blender.publica_ntfs import sustituir

        with tempfile.TemporaryDirectory() as d:
            ruta = Path(d)
            nuevo = ruta / "nuevo"
            nuevo.mkdir()
            (ruta / "circuito.glb").write_bytes(b"anterior")
            (nuevo / "circuito.glb").write_bytes(b"nuevo")
            with self.assertRaises(OSError):
                sustituir(nuevo, ruta)
            self.assertEqual((ruta / "circuito.glb").read_bytes(), b"anterior")

    def test_preserva_archivos_ajenos(self):
        with tempfile.TemporaryDirectory() as d:
            ruta = Path(d)
            destino = ruta / "monza"
            destino.mkdir()
            (destino / "otro").touch()
            for f in ("circuito.glb", "meta.json"):
                (ruta / f).touch()
            with self.assertRaises(ValueError):
                publicar(ruta, destino)
            self.assertTrue((destino / "otro").exists())


if __name__ == "__main__":
    unittest.main()
