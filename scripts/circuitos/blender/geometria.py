"""Geometría en (gx, gy, altura). Las UV se expresan ya en la convención glTF."""

import base64
import math
from collections import defaultdict
from functools import lru_cache

import numpy as np
import shapely as geo
from shapely import LineString, Point, Polygon


def triangulos(area):
    for t in geo.constrained_delaunay_triangles(area).geoms:
        if t.area > 1e-8:
            yield list(geo.orient_polygons(t).exterior.coords)[:3]


def unitario(v):
    return v / np.linalg.norm(v)


def derecha(t):
    return np.array([t[1], -t[0]])


def tangente(linea, u):
    """Sentido de marcha en (gx, gy), con bisectriz en los vértices."""
    a = linea.interpolate(max(0, u - 0.001))
    b = linea.interpolate(min(linea.length, u + 0.001))
    return unitario(np.array(b.coords[0]) - a.coords[0])


def vert(p, h, uv, normal=(0, 0, 0), color=(1, 1, 1)):
    return (*p, h, *uv, *normal, *color)


def ruido(x, y):
    return math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1


class Circuito:
    def __init__(self, src, eje, env):
        self.src, self.env = src, env
        self.mallas = defaultdict(list)
        self.origen = np.array([src["georef"][k] for k in ("cx", "cy")])
        self.xy = np.column_stack((eje["xs"], eje["ys"]))
        self.ds = eje["ds"]
        self.n = len(self.xy)
        self.linea = LineString(np.vstack((self.xy, self.xy[0])))
        self.largo = eje["length"]
        self.s = np.arange(self.n) * self.ds
        def perfil(clave):
            valores = np.array(eje.get(clave), dtype=float)
            if valores.shape != (self.n,) or not np.isfinite(valores).all():
                raise ValueError(f"Se requieren {self.n} valores finitos en pista.{clave}")
            return valores

        self.h = perfil("cotas")
        self.bank = perfil("peraltes")
        self.ancho = np.tile(np.array(eje["wr"]) * eje["wReal"], (2, 1))
        for o in src["pista"].get("overrides", []):
            dentro = (self.s >= o["s0"]) & (self.s <= o["s1"])
            for clave, valores in zip(("anchoIzq", "anchoDer", "peralteRad"), (*self.ancho, self.bank)):
                if clave in o:
                    valores[dentro] = o[clave]
        self.offset = np.median([self.dtm(*p) - h for p, h in zip(self.xy[::4], self.h[::4])])
        self.agua = self.mascara("agua")
        self.libre = []
        self.bordes = []

    def mascara(self, clave):
        n = self.env["n"]
        raw = base64.b64decode(self.env.get(clave, ""))
        if not raw:
            return np.zeros((n, n), bool)
        return np.unpackbits(np.frombuffer(raw, np.uint8), bitorder="little")[: n * n].reshape(n, n)

    def rejilla(self, x, y):
        e = self.env
        return tuple(
            max(0, min(e["n"] - 1.000001, (a - e[k]) / e["paso"])) for a, k in ((x, "x0"), (y, "y0"))
        )

    def dtm(self, x, y):
        u, v = self.rejilla(x, y)
        i, j = int(u), int(v)
        n = self.env["n"]
        h = self.env["h"]
        a = i + n * j
        return sum(
            (h[k] * (1 - u + i) + h[k + 1] * (u - i)) * w for k, w in ((a, 1 - v + j), (a + n, v - j))
        )

    def mundo(self, p, h):
        x, y = p - self.origen
        return [float(np.float32(a)) for a in (x, h, -y)]

    def uv(self, p):
        return (p[0] - self.origen[0], self.origen[1] - p[1])

    def cara(self, nodo, mat, *vs):
        lista = self.mallas[nodo, "MAT_" + mat]
        for i in range(1, len(vs) - 1):
            lista.extend((vs[0], vs[i], vs[i + 1]))

    def borde(self, a, b):
        self.bordes.append((a[:3], b[:3]))

    def indice(self):
        self.arbol = geo.STRtree([LineString([a[:2], b[:2]]) for a, b in self.bordes])
        self.altura.cache_clear()

    def registrar(self, prefijos):
        """Incorpora las aristas exteriores después de los recortes."""
        for (nombre, _), vs in self.mallas.items():
            if not nombre.startswith(prefijos):
                continue
            aristas = {}
            for i in range(0, len(vs), 3):
                for j in range(3):
                    a, b = vs[i + j], vs[i + (j + 1) % 3]
                    clave = tuple(sorted((tuple(a[:2]), tuple(b[:2]))))
                    if clave in aristas:
                        del aristas[clave]
                    else:
                        aristas[clave] = a, b
            for a, b in aristas.values():
                self.borde(a, b)
        self.indice()

    def proyector(self):
        """Interpola la cota sobre el triángulo real, incluso en las incorporaciones."""
        caras = np.concatenate(
            [
                np.asarray(v)[:, :3]
                for (nombre, _), v in self.mallas.items()
                if nombre in ("PISTA", "PITLANE", "BOXES_EXPLANADA", "PIANOS")
            ]
        ).reshape(-1, 3, 3)
        indice = geo.STRtree(geo.polygons(caras[:, :, :2]))

        def proyecta(p):
            punto = Point(p)
            a, b, c = caras[indice.nearest(punto)]
            u, v = np.linalg.solve(np.column_stack((b[:2] - a[:2], c[:2] - a[:2])), p - a[:2])
            return a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])

        return proyecta

    @lru_cache(None)
    def altura(self, x, y):
        """Conecta cada borde al DTM y conserva la interpolación lineal de la arista."""
        a, b = self.bordes[self.arbol.nearest(Point(x, y))]
        dx, dy = b[0] - a[0], b[1] - a[1]
        f = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / max(1e-12, dx * dx + dy * dy)))
        d = math.hypot(x - a[0] - dx * f, y - a[1] - dy * f)
        t = min(1, d / 48)
        u, v = self.rejilla(x, y)
        z = self.env.get("aguaNivel", 0) if self.agua[round(v), round(u)] else self.dtm(x, y)
        return (a[2] + f * (b[2] - a[2])) * (1 - t) + (z - self.offset) * t

    def cercano(self, p):
        # La longitud de las cuerdas difiere del parámetro s en las curvas cerradas.
        return np.interp(self.linea.project(Point(p)), self.cuerdas, np.r_[self.s, self.largo])

    def estacion(self, s):
        i, f = divmod(s / self.ds, 1)
        i = int(i) % self.n
        j = (i + 1) % self.n

        def interp(a):
            return a[i] * (1 - f) + a[j] * f

        k = (j + 1) % self.n
        t = unitario((self.xy[j] - self.xy[i - 1]) * (1 - f) + (self.xy[k] - self.xy[i]) * f)
        pendiente = ((self.h[j] - self.h[i - 1]) * (1 - f) + (self.h[k] - self.h[i]) * f) / (2 * self.ds)
        b = math.tan(interp(self.bank))
        r = derecha(t)
        normal = unitario(np.r_[-t * pendiente - r * b, 1])

        def punto(u, extra=0, uv=None, color=(1, 1, 1)):
            d = u * (interp(self.ancho[int(u > 0)]) + extra)
            return vert(interp(self.xy) + r * d, interp(self.h) + d * b, uv or (u, s), normal, color)

        return punto

    def pista(self):
        self.cuerdas = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.linea.coords, axis=0), axis=1))]
        pianos = self.src["pianos"]
        cortes = sorted(
            set(
                [*self.s, self.largo]
                + [p[k] for p in pianos for k in ("s0", "s1") if 0 < p[k] < self.largo]
            )
        )
        filas = [self.estacion(s) for s in cortes]
        bandas = []
        for a, b, f, g in zip(cortes, cortes[1:], filas, filas[1:]):
            for lado in (-1, 1):
                u, v = sorted((0, lado))
                self.cara("PISTA", "PISTA", f(u), f(v), g(v), g(u))
                ini, fin = f(lado), g(lado)
                for p in pianos:
                    if p["lado"] not in (0, lado) or not p["s0"] <= (a + b) / 2 < p["s1"]:
                        continue
                    ancho = p.get("ancho", 1.4)
                    turf = p.get("astroturf", False)
                    franjas = [(0, ancho, 0, 1, (0.95, 0.07, 0.04) if int(a / 3) % 2 else (1, 1, 1))]
                    if turf:
                        franjas.append(
                            (ancho, ancho + (1 if turf is True else turf), 1, 2, (0.04, 0.5, 0.16))
                        )
                    for d, e, lo, hi, c in franjas:
                        q = [
                            f(lado, d, (lo, a), c),
                            f(lado, e, (hi, a), c),
                            g(lado, e, (hi, b), c),
                            g(lado, d, (lo, b), c),
                        ]
                        ini, fin = q[1:3]
                        self.cara("PIANOS", "PIANO", *(q if lado > 0 else q[::-1]))
                bandas.append(Polygon([z[:2] for z in (f(0), ini, fin, g(0))]).buffer(0))
        self.ocupado = geo.union_all(bandas)
        self.registrar(("PISTA", "PIANOS"))
        self.trazado = self.ocupado

    def perfil_pit(self):
        pit = self.src["pitlane"]
        line = LineString(pit["polilinea"])
        tr, m = pit["tramos"], pit["muro"]
        lado = pit["lado"] * (-1 if pit["invertido"] else 1)
        w = pit["ancho"] / 2
        dist = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line.coords, axis=0), axis=1))]
        us = sorted(set([*dist, *tr.values(), m["uIni"], m["uFin"], *[c["u"] for c in pit["cajones"]]]))
        us = [u for u in us if 0 <= u < line.length - 0.001] + [line.length]
        us = [
            u
            for a, b in zip(us, us[1:])
            for u in np.linspace(a, b, math.ceil((b - a) / 3), endpoint=False)
        ] + [line.length]
        centros = np.array([line.interpolate(u).coords[0] for u in us])
        normales = np.array([
            derecha(unitario(centros[min(i + 1, len(us) - 1)] - centros[max(0, i - 1)]))
            for i in range(len(us))
        ])
        muro = [p - lado * r * (w + 0.55) for u, p, r in zip(us, centros, normales)
                if m["uIni"] <= u <= m["uFin"]]
        self.muro_pit = dict(m, id="pitlane.muro", polilinea=muro)
        self.perfil = line, us, centros, normales, lado, w

    def boxes(self):
        pit = self.src["pitlane"]
        tr = pit["tramos"]
        line, us, centros, normales, lado, w = self.perfil
        ini, fin = tr["garajesIni"], tr["garajesFin"]
        inicio, final = self.fachada
        ss = [self.cercano(p) for p in centros]
        hs = np.interp(ss, self.s, self.h, period=self.largo)
        pendientes = np.gradient(hs, us)
        puntos, bandas, filas = [], [], []
        for i, (p, u, h, s) in enumerate(zip(centros, us, hs, ss)):
            r = normales[i]
            t = -derecha(r)
            n = unitario(np.r_[-t * pendientes[i], 1])
            puntos.append([*self.mundo(p, h), s])
            # La fila exterior recorre la fachada completa. En los accesos
            # converge al borde de la calle sin prolongar el edificio.
            borde = p + lado * r * w
            exterior = borde
            if ini <= u <= fin:
                exterior = inicio + (final - inicio) * ((u - ini) / (fin - ini))
                if (exterior - borde) @ (lado * r) <= 0:
                    raise ValueError(f"Fachada de boxes dentro de la calle o en el lado opuesto en u={u:.2f}")
            elif tr["entradaFin"] < u < ini or fin < u < tr["salidaIni"]:
                extremo, acceso, esquina = ((ini, tr["entradaFin"], inicio) if u < ini
                                             else (fin, tr["salidaIni"], final))
                j = us.index(extremo)
                delta = esquina - (centros[j] + lado * normales[j] * w)
                exterior = borde + delta * ((u - acceso) / (extremo - acceso))
            filas.append(
                [vert(p + r * w * j, h, (j, u), n) for j in (-1, 0, 1)]
                + [vert(borde, h, (0, u), n), vert(exterior, h, (1, u), n)]
            )
        for a, b in zip(filas, filas[1:]):
            for j in (0, 1, 3):
                explanada = j == 3
                q = [a[j], a[j + 1], b[j + 1], b[j]]
                pol = Polygon([z[:2] for z in q]).buffer(0)
                if pol.is_empty:
                    continue
                bandas.append(pol)
                nodo, mat = ("BOXES_EXPLANADA", "HORMIGON_BOXES") if explanada else ("PITLANE", "PIT")
                if not pol.intersects(self.trazado) and len(set(z[:2] for z in q)) == 4:
                    self.cara(nodo, mat, *(q[::-1] if explanada and lado < 0 else q))
                else:
                    for idx in ((0, 1, 2), (0, 2, 3)):
                        vs = np.array([q[k] for k in idx])
                        tri = Polygon(vs[:, :2])
                        if tri.area < 1e-9:
                            continue
                        coef = np.linalg.solve(np.c_[vs[:, :2], np.ones(3)], vs)
                        for pts in triangulos(tri - self.trazado):
                            nuevos = []
                            for x, y in pts:
                                z = [x, y, 1] @ coef
                                if self.trazado.boundary.distance(Point(x, y)) < 1e-6:
                                    z[2] = self.altura(x, y)
                                nuevos.append(z)
                            self.cara(nodo, mat, *nuevos)
        self.ocupado |= geo.union_all(bandas)
        self.registrar(("PITLANE", "BOXES_EXPLANADA"))
        proyecta = self.proyector()
        for p, xyz in zip(centros, puntos):
            xyz[1] = float(np.float32(proyecta(p)))
        cajones = []
        for c in sorted(pit["cajones"], key=lambda c: c["indice"]):
            p = (c["gx"], c["gy"])
            dx, dy = tangente(line, c["u"])
            cajones.append([*self.mundo(p, proyecta(p)), math.atan2(dy, dx)])
        return dict(longitud=line.length, entradaS=ss[0], salidaS=ss[-1], puntos=puntos, cajones=cajones)

    def escapatorias(self):
        tipos = {
            "grava": ("GRAVA", "GRAVA"),
            "asfalto": ("ASFALTO", "ASFALTO_ESC"),
            "asfalto_pintado": ("PINTADO", "ASFALTO_PINTADO"),
            "hierba": ("HIERBA", "HIERBA"),
            "tierra": ("GRAVA", "GRAVA"),
        }
        for e in sorted(self.src["escapatorias"], key=lambda e: -e["prioridad"]):
            suf, mat = tipos[e["material"]]
            area = geo.make_valid(Polygon(e["poligono"])).buffer(0) - self.ocupado
            self.ocupado |= area

            def punto(p):
                uv = self.uv(p)
                if suf in ("GRAVA", "PINTADO"):
                    uv = (self.trazado.boundary.distance(Point(p)), self.cercano(p))
                return vert(p, self.altura(*p), uv)

            for tri in triangulos(area.segmentize(10)):
                self.cara("ESCAPATORIAS_" + suf, mat, *map(punto, tri))
        self.registrar("ESCAPATORIAS_")
