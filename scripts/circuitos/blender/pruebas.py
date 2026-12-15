"""Pruebas sin Blender. Desde la raíz: python scripts/circuitos/blender/pruebas.py"""

import sys
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
from contextlib import redirect_stderr
from io import StringIO

import numpy as np
import shapely as geo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compila_glb import Circuito, arquitectura, comprobar, compilar, muros, publicar
from blender.entorno import sin_bucles
from blender.bosque import copas, lindero, perfil


class Pruebas(unittest.TestCase):
    def test_version_blender(self):
        with patch("compila_glb.ejecutar") as ejecutar:
            ejecutar.return_value.stdout = "Blender 4.3.2\n"
            with self.assertRaisesRegex(ValueError, "5.3.1"):
                compilar("prueba", None, None)

    def test_transicion_bosque(self):
        alturas = [perfil(0, 0, d, 18)[0] for d in range(6)]
        self.assertLess(alturas[0], 0)
        self.assertTrue(np.all(np.diff(alturas) > 0))
        self.assertEqual(alturas[-1], perfil(0, 0, 20, 18)[0])
        self.assertNotEqual(perfil(0, 0, 20, 18)[1], perfil(7, 3, 20, 18)[1])

    def test_crestas_acotadas(self):
        for media in (12, 18, 30):
            alturas = [perfil(x, y, 5, media)[0] for x in range(100) for y in range(15)]
            self.assertLessEqual(max(alturas), media + 3)
            self.assertGreater(min(alturas), media - 3)
            self.assertGreater(np.ptp(alturas), 2)

    def test_lindero_visible_sobre_terreno(self):
        c = self.circuito()
        c.origen = np.array([10, 5])
        c.linea = geo.LineString([(0, 0), (200, 0)])
        c.edificios = geo.box(90, 8, 110, 15)
        c.cara("TERRENO_CERCANO", "TERRENO", (0, 0, 0), (200, 0, 20),
               (200, 120, 26), (0, 120, 6))
        reserva = geo.union_all([c.linea.buffer(10), c.edificios, geo.box(25, 16, 50, 23)])
        area = geo.box(0, 20, 140, 50) - geo.box(55, 25, 80, 35)
        masa = dict(alturaMedia=18, densidad=0.85)
        masas = [(pol, masa) for pol in (area, geo.box(150, 81, 200, 100), geo.box(0, 60, 140, 75))]
        puntos = lindero(c, masas, reserva)
        self.assertGreater(len(puntos), 6)
        xy = np.array(puntos)[:, [0, 2]]
        distancias = np.linalg.norm(xy[:, None] - xy, axis=2)
        np.fill_diagonal(distancias, np.inf)
        self.assertGreaterEqual(distancias.min(), 6)
        self.assertLessEqual(np.median(distancias.min(axis=1)), 10)
        for x, y, z, altura in puntos:
            p = geo.Point(x + 10, 5 - z)
            self.assertLessEqual(c.linea.distance(p), 80)
            self.assertFalse(reserva.covers(p))
            self.assertFalse(90 <= p.x <= 110)
            self.assertEqual(p.y, 20)  # Sin claros, traseras ni masas ocultas.
            self.assertAlmostEqual(y, p.x / 10 + p.y / 20, places=5)
            self.assertTrue(14 <= altura <= 21)
        with patch("blender.bosque.MAX_BORDE", 3):
            self.assertEqual(len(lindero(c, masas, reserva)), 3)

    def test_bosque_sin_faldones_ni_puentes(self):
        c = self.circuito()
        c.altura = lambda x, y: 0
        area = geo.box(0, 0, 160, 140) - geo.box(40, 40, 80, 80)
        for lod in (0, 1):
            copas(c, area, dict(alturaMedia=18, densidad=0.85), area.buffer(1), lod)
            vs = np.array(c.mallas[f"BOSQUE_MASAS_LOD{lod}", "MAT_BOSQUE"])
            self.assertGreater(vs[:, 2].max(), 12)
            self.assertLessEqual(vs[:, 2].max(), 18 + 3)
            frente = vs[(vs[:, 1] >= 4.8) & (vs[:, 1] <= 5) & (vs[:, 0] > 10) & (vs[:, 0] < 150)]
            self.assertTrue(len(frente))
            self.assertGreater(frente[:, 2].min(), 15)
            caras = geo.polygons(vs[:, :2].reshape(-1, 3, 2))
            self.assertTrue(geo.covers(area, caras).all())
            self.assertTrue((geo.area(caras) > 0).all())

    def circuito(self, omitir=None):
        # Calle recta de 50 m con tangente (0.28, 0.96) y fachada a 9 m del eje.
        a = np.arange(128) * 2 * np.pi / 128
        eje = dict(
            cotas=np.arange(len(a)),
            peraltes=np.full(len(a), 0.02),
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
                polilinea=[[108, -24], [122, 24]],
                tramos=dict(entradaFin=17, garajesIni=20, garajesFin=30, salidaIni=34),
                muro=dict(tipo="concrete", uIni=17, uFin=35),
                cajones=[dict(indice=0, gx=115, gy=0, u=25, ang=-1.287)],
            ),
            gradas=[],
            edificios=[
                dict(id="torre", tipo="torre", gx=150, gy=20, ang=0, largo=12, fondo=8, alto=15),
                dict(id="boxes_principal", tipo="boxes", gx=127.48, gy=-3.64,
                     ang=np.arctan2(24,7), largo=10, fondo=8, alto=10),
            ],
            muros=[dict(id="m1", tipo="armco", polilinea=[[-120, -15], [-120, 15]],
                        publicidad=True, valla=True)],
            escapatorias=[
                dict(
                    id="e1", material="hierba", prioridad=1, poligono=[[0, 110], [20, 110], [20, 130], [0, 130]]
                ),
                dict(
                    id="e2", material="asfalto", prioridad=2, poligono=[[5, 115], [15, 115], [15, 125], [5, 125]]
                ),
            ],
        )
        eje.pop(omitir, None)
        return Circuito(src, eje, env)

    def test_perfiles_exportados_y_override(self):
        c = self.circuito()
        np.testing.assert_array_equal(c.h, np.arange(c.n))
        np.testing.assert_allclose(c.bank, np.where(c.s <= 80, 0.06, 0.02))
        for clave in ("cotas", "peraltes"):
            with self.assertRaisesRegex(ValueError, clave):
                self.circuito(omitir=clave)

    def test_muro_sobre_superficies(self):
        for x, y in [(105.1, 0), (0, 106), (115, 0), (121, -1.75)]:
            with self.subTest(x=x, y=y):
                c = self.circuito()
                c.src["muros"][0]["polilinea"] = [(x, y-0.5), (x, y+0.5)]
                with self.assertRaisesRegex(ValueError, "m1: invade"):
                    comprobar(c, tolerar_solapes=True)

    def test_ancho_explanada(self):
        for ancho, lateral, error in [(6.5, 6, None), (6.51, 6, "Fachada"), (6, 2, "Cajón")]:
            c = self.circuito()
            pit = c.src["pitlane"]
            pit["anchoExplanada"] = ancho
            pit["cajones"][0].update(gx=115+0.96*lateral, gy=-0.28*lateral)
            if error:
                with self.assertRaisesRegex(ValueError, error):
                    comprobar(c)
            else:
                comprobar(c)

    def test_solapes_conservan_superficies_y_barreras_en_vista_previa(self):
        c = self.circuito()
        c.src["gradas"].append(dict(id="g1", estilo="temporal", gx=3, gy=112, ang=0,
                                    largo=4, fondo=2, alto=6))
        c.src["edificios"][0].update(gx=-120, gy=0)
        with self.assertRaises(ValueError) as fallo:
            comprobar(c)
        self.assertIn("g1 / e1: 8.000 m²", str(fallo.exception))
        self.assertIn("torre / m1: 8.000 m", str(fallo.exception))
        with redirect_stderr(StringIO()) as avisos:
            comprobar(c, tolerar_solapes=True)
        self.assertIn("g1 / e1", avisos.getvalue())
        arquitectura(c)
        muros(c)
        c.escapatorias()
        vs = c.mallas["ESCAPATORIAS_HIERBA", "MAT_HIERBA"]
        area = geo.union_all(geo.polygons(np.asarray(vs)[:, :2].reshape(-1, 3, 2)))
        self.assertAlmostEqual(area.area, 300)
        self.assertEqual(max(v[4] for v in c.mallas["MUROS_ARMCO", "MAT_ARMCO"]), 30)
        with self.assertRaisesRegex(ValueError, "--capturas"):
            compilar("prueba", None, None, tolerar_solapes=True)

    def test_fachada_y_rumbo_del_cajon(self):
        c = self.circuito()
        g = c.src["edificios"][1]
        ang = g["ang"]
        g["ang"] = -ang
        with self.assertRaisesRegex(ValueError, "boxes_principal: fachada"):
            comprobar(c, tolerar_solapes=True)
        g["ang"] = ang + np.deg2rad(5)
        comprobar(c)
        g["ang"] += np.deg2rad(0.01)
        with self.assertRaisesRegex(ValueError, "5.01"):
            comprobar(c)
        c = self.circuito()
        pit = comprobar(c)
        self.assertAlmostEqual(pit["cajones"][0][3], ang)
        exterior = {v[4]: v[:2] for v in c.mallas["BOXES_EXPLANADA", "MAT_HORMIGON_BOXES"] if v[3] == 1}
        np.testing.assert_allclose(exterior[20], [122.24, -7.32])
        np.testing.assert_allclose(exterior[30], [125.04, 2.28])

    def test_bucles_y_muro_cerrado(self):
        anillo = geo.LineString([(0,0), (3,0), (3,3), (0,0)])
        self.assertEqual(sin_bucles(anillo), anillo)
        c = self.circuito()
        m = c.src["muros"][0]
        m["polilinea"] = [(0,0),(1,0),(1.5,0),(1.5,0.5),(1,0.5),(1,0),(2,-1)]
        with redirect_stderr(StringIO()) as avisos:
            comprobar(c)
        self.assertIn("m1: 2.00 m", avisos.getvalue())
        m["polilinea"] = [(2*x,2*y) for x,y in m["polilinea"]]
        with self.assertRaisesRegex(ValueError, "m1: 4.00 m"):
            comprobar(c, tolerar_solapes=True)

    def test_tipos_opcionales_y_prioridad(self):
        c = self.circuito()
        comprobar(c)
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
