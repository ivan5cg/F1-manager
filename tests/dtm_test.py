"""dtm.py con una nube de puntos EPT de prueba, escrita en disco, y un servicio de Valonia de pega: no descarga nada."""
import json, sys, tempfile, unittest, urllib.parse, urllib.request
from types import SimpleNamespace
from urllib.parse import parse_qs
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

    def test_spa_pide_solo_los_nodos_de_la_rejilla(self):
        def carga(nombre):
            ruta = RAIZ / "scripts" / nombre
            g = {"__file__": str(ruta), "__name__": nombre[:-3]}
            exec(compile(ruta.read_text(encoding="utf8"), str(ruta), "exec"), g)
            return g

        lotes = []

        class Respuesta:
            def __init__(self, req, timeout):
                q = json.loads(parse_qs(req.data.decode())["geometry"][0])["points"]
                base = sum(lotes)
                lotes.append(len(q))
                v = ["NoData" if base + i == 1 else str(base + i) for i in range(len(q))]
                self.texto = json.dumps({"results": [{"attributes": {"Stretch.Pixel Value": x}} for x in v]})

            def read(self):
                return self.texto

        with tempfile.TemporaryDirectory() as tmp:
            argv, sys.argv = sys.argv, ["x", tmp]
            try:
                dtm, entorno = carga("dtm.py"), carga("entorno.py")
            finally:
                sys.argv = argv
            dtm["CACHE"] = entorno["CACHE"] = tmp
            dtm["georef"] = lambda cid: (None, lambda xy: xy, 50.44, 5.97, 111132.0, 70900.0)
            dtm["urllib"] = SimpleNamespace(parse=urllib.parse, request=SimpleNamespace(Request=urllib.request.Request, urlopen=Respuesta))
            dtm["time"] = SimpleNamespace(sleep=lambda s: None)
            env = json.loads((RAIZ / "public/assets/env-tracks/spa.json").read_text(encoding="utf8"))
            rejilla = env["x0"], env["y0"], env["paso"], env["n"]
            self.assertIsNone(entorno["leer_malla"]("spa", *rejilla))
            dtm["nodos"]("spa")
            dtm["nodos"]("spa")  # lo que ya está en la caché no se vuelve a pedir
            self.assertEqual(lotes, [300] * 17 + [84])
            m = entorno["leer_malla"]("spa", *rejilla)
            self.assertEqual((m["h"][0], m["h"][1], m["h"][-1], m["licencia"]), (0.0, None, 5183.0, "CC BY 4.0"))
            # un nodo sin dato sale de terrarium y no cuenta como medido
            entorno["elevation"] = lambda la, lo: -7.0
            h, medidos = entorno["alturas_malla"](m, [0] * 5184, [0] * 5184)
            self.assertEqual((h[1], h[2], medidos), (-7.0, 2.0, 5183))
            # sobre el agua no hay dato: un montículo de terrarium no pasa de la orilla medida
            entorno["elevation"] = lambda la, lo: 40.0
            h, _ = entorno["alturas_malla"](m, [0] * 5184, [0] * 5184)
            self.assertIn(h[1], (0.0, 2.0, 73.0))
            self.assertLess(h[1], 40.0)

            # Melbourne usa el mismo camino, en GDA94 y con los nodos en grados
            pedidos = []
            responde = dtm["urllib"].request.urlopen
            dtm["urllib"].request.urlopen = lambda req, timeout: (pedidos.append(parse_qs(req.data.decode())), responde(req, timeout))[1]
            dtm["georef"] = lambda cid: (None, lambda xy: xy, -37.85, 144.97, 111132.0, 87900.0)
            lotes.clear()
            dtm["nodos"]("melbourne")
            self.assertEqual((len(pedidos), pedidos[0]["sr"]), (18, ["4283"]))
            self.assertLess(json.loads(pedidos[0]["geometry"][0])["points"][0][1], -37)
            with self.assertRaises(SystemExit):
                entorno["leer_malla"]("spa", env["x0"] + 20, *rejilla[1:])


if __name__ == "__main__":
    unittest.main()
