"""dtm.py con una nube de puntos EPT de prueba, escrita en disco: no descarga nada."""
import json, sys, tempfile, unittest
from pathlib import Path
import numpy as np
import laspy, rasterio
from pyproj import Transformer

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "scripts/reconstruccion"))
from alturas import rejilla_ept

X0, Y0 = 326000, 7375000


def nube(carpeta):
    """Suelo inclinado de 100 × 100 m (z sube 0,1 m por metro hacia el este) y un tejado, que no es suelo."""
    (carpeta / "ept-hierarchy").mkdir()
    (carpeta / "ept-data").mkdir()
    (carpeta / "ept.json").write_text(json.dumps({"bounds": [X0, Y0, 0, X0 + 128, Y0 + 128, 128]}))
    # la jerarquía va en dos ficheros (-1) y el nodo lejano no existe: pedirlo daría error
    (carpeta / "ept-hierarchy/0-0-0-0.json").write_text(json.dumps({"0-0-0-0": 1, "1-0-0-0": -1, "3-7-7-0": 0}))
    (carpeta / "ept-hierarchy/1-0-0-0.json").write_text(json.dumps({"1-0-0-0": 1}))
    x, y = (v.ravel() + 0.5 for v in np.meshgrid(np.arange(100), np.arange(100)))
    hueco = (x > 40) & (x < 50) & (y > 40) & (y < 50)  # bajo el edificio no hay puntos de suelo
    x, y = x[~hueco], y[~hueco]
    tejado = np.array([45.0, 46.0])
    px = np.r_[x, tejado] + X0
    py = np.r_[y, tejado] + Y0
    pz = np.r_[10 + 0.1 * x, 90.0, 90.0]
    clase = np.r_[np.where(y < 50, 2, 20), 6, 6]
    for nombre, parte in (("0-0-0-0", slice(0, None, 2)), ("1-0-0-0", slice(1, None, 2))):
        cab = laspy.LasHeader(point_format=3, version="1.2")
        cab.offsets, cab.scales = [X0, Y0, 0], [0.01, 0.01, 0.01]
        las = laspy.LasData(cab)
        las.x, las.y, las.z, las.classification = px[parte], py[parte], pz[parte], clase[parte].astype(np.uint8)
        las.write(carpeta / f"ept-data/{nombre}.laz")
    return {"ept": carpeta.as_uri() + "/", "crs": "EPSG:31983", "clases": [2, 20], "celda": 1}


class Dtm(unittest.TestCase):
    def test_rejilla_de_la_nube(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            f = nube(tmp)
            ruta = tmp / "a.tif"
            rejilla_ept(f, (X0, X0 + 200, Y0, Y0 + 100), ruta, 20)
            with rasterio.open(ruta) as d:
                a = d.read(1)
                en = lambda x, y: float(a[d.index(X0 + x, Y0 + y)])
            self.assertAlmostEqual(en(20.5, 20.5), 12.05, places=3)
            self.assertAlmostEqual(en(70.5, 70.5), 17.05, places=3)  # clase 20
            self.assertLess(en(45.5, 45.5), 16)  # hueco relleno con el suelo, no con el tejado
            self.assertTrue(np.isnan(en(180.5, 50.5)))  # lejos de cualquier punto
            # sin «relleno», como lo usa peraltes.py, no queda ningún hueco
            rejilla_ept(f, (X0, X0 + 200, Y0, Y0 + 100), ruta)
            with rasterio.open(ruta) as d:
                self.assertFalse(np.isnan(d.read(1)).any())

    def test_dtm_py_deja_el_recorte_en_su_rejilla(self):
        ruta = RAIZ / "scripts/dtm.py"
        g = {"__file__": str(ruta), "__name__": "dtm"}
        argv, sys.argv = sys.argv, ["dtm.py"]
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            sys.argv.append(str(tmp))
            try:
                exec(compile(ruta.read_text(encoding="utf8"), str(ruta), "exec"), g)
            finally:
                sys.argv = argv
            f = nube(tmp)
            # la fuente real de fuentes.json, apuntando a la nube de prueba
            cargar = json.load
            g["json"] = type("J", (), {"load": staticmethod(lambda h: {"interlagos": {"alturas": f}} if h.name.endswith("fuentes.json") else cargar(h))})
            t = Transformer.from_crs("EPSG:31983", "EPSG:4326", always_xy=True)
            w, s = t.transform(X0 + 20, Y0 + 20)
            e, n = t.transform(X0 + 80, Y0 + 80)
            tr, W, H = g["rejilla"]((w, s, e, n))
            a, usados = g["ept"]("interlagos", (w, s, e, n), tr, W, H)
            self.assertEqual(a.shape, (H, W))
            self.assertFalse(np.isnan(a).any())
            x, _ = Transformer.from_crs("EPSG:4326", "EPSG:31983", always_xy=True).transform(tr.c + tr.a * 10.5, tr.f + tr.e * 10.5)
            self.assertAlmostEqual(float(a[10, 10]), 10 + 0.1 * (x - X0), delta=0.15)
            self.assertIn("clases 2, 20", usados[0])
            self.assertEqual(g["FUENTES"]["interlagos"], "ept")
            self.assertEqual(g["INFO"]["ept"]["licencia"], "GPL v3")


if __name__ == "__main__":
    unittest.main()
