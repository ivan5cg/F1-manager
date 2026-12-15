"""Dos densidades de muestreo para una misma cubierta vegetal sin faldones."""

import math

import numpy as np
import shapely as geo

from .geometria import vert


MAX_BORDE = 4000
RADIO = 80
ANCHO = 4.8


def altura_masa(masa):
    return masa["alturaMedia"] * (0.75 + 0.25 * masa["densidad"])


def perfil(x, y, distancia, altura):
    # Ondas desfasadas de 7–9 m. El tono cambia por grupos, la altura solo
    # a escala de árbol. El máximo de la copa se redondea al saturar la onda.
    grupo = math.sin(x / 23 + math.sin(y / 11)) * math.cos(y / 19)
    copa = (math.sin(x / 1.24 + math.cos(y / 3)) + math.cos(y / 1.42 + math.sin(x / 4))) / 2
    t = min(1, distancia / ANCHO)
    rampa = math.sin(t * math.pi / 2)
    h = altura + min(1.65, altura * 0.1) * math.tanh(1.7 * copa)
    luz = (0.45 + 0.55 * rampa) * (1 + 0.38 * copa)
    color = (0.074 + 0.031 * grupo, 0.176 + 0.047 * grupo, 0.053 - 0.013 * grupo)
    return (h + 1) * rampa - 1, tuple(luz * canal for canal in color)


def muestras(pol, cerca, lod):
    # El contorno llega al suelo. Los anillos interiores guían la pendiente
    # incluso en islas estrechas, donde no cabe una copa de altura completa.
    for d in ((0, ANCHO) if lod else (0, 2.5, ANCHO)):
        anillo = pol if not d else pol.buffer(-d, quad_segs=2).simplify(4 if lod else 0.65)
        if anillo.is_empty:
            continue
        if d != 2.5:
            yield geo.get_coordinates(anillo.segmentize(65 if lod else 27))
        if not lod and geo.intersects(cerca, anillo):
            xy = geo.get_coordinates(anillo.segmentize(1.7 if d == ANCHO else 3.5))
            yield xy[geo.contains_xy(cerca, *xy.T)]

    # Malla interior desplazada para evitar alineaciones en las crestas.
    regiones = [(pol, 80)] if lod else [(pol, 32), (pol & cerca, 4.8)]
    for region, paso in regiones:
        if region.is_empty:
            continue
        x0, y0, x1, y1 = region.bounds
        x, y = np.mgrid[x0:x1:paso, y0:y1:paso].reshape(2, -1)
        x, y = x + paso * 0.3 * np.sin(y), y + paso * 0.3 * np.cos(x)
        dentro = geo.contains_xy(region, x, y)
        yield np.column_stack((x[dentro], y[dentro]))


def copas(c, area, masa, cerca, lod):
    altura = altura_masa(masa)
    for pol in geo.get_parts(area.simplify(4 if lod else 0.25)):
        if pol.geom_type != "Polygon" or pol.is_empty:
            continue
        puntos = geo.MultiPoint(np.concatenate(list(muestras(pol, cerca, lod))))
        caras = geo.get_parts(geo.delaunay_triangles(puntos, tolerance=0.1))
        # No tender puentes sobre claros, huecos ni concavidades.
        limite = pol.buffer(1e-6)
        geo.prepare(limite)
        caras = caras[geo.covers(limite, caras)]
        if not len(caras):
            continue
        xy = geo.get_coordinates(geo.orient_polygons(caras)).reshape(-1, 4, 2)[:, :3]
        puntos, indices = np.unique(xy.reshape(-1, 2), axis=0, return_inverse=True)
        tris = indices.reshape(-1, 3)
        distancias = geo.distance(geo.points(puntos), pol.boundary)
        # Descartar caras puede exponer puntos interiores en las concavidades.
        # Hundir también esos bordes para que nunca queden copas flotando.
        aristas = np.stack((tris, np.roll(tris, 1, axis=1)), axis=-1).reshape(-1, 2)
        pares, usos = np.unique(np.sort(aristas, axis=1), axis=0, return_counts=True)
        distancias[pares[usos == 1]] = 0
        vertices = []
        for (x, y), d in zip(puntos, distancias):
            h, color = perfil(x, y, d, altura)
            vertices.append(vert((x, y), c.altura(x, y) + h, c.uv((x, y)), color=color))
        for a, b, d in tris:
            c.cara(f"BOSQUE_MASAS_LOD{lod}", "BOSQUE", vertices[a], vertices[b], vertices[d])


def ondular(area, cerca):
    """Recorta entrantes de tamaño de árbol sin invadir las reservas ni los claros."""
    def desplazar(xy):
        x, y = xy.T
        dx = 1.6 * np.sin(y / 1.7 + np.cos(x / 3))
        dy = 1.6 * np.cos(x / 1.5 + np.sin(y / 3))
        return xy + np.column_stack((dx, dy)) * geo.contains_xy(cerca, x, y)[:, None]

    forma = geo.transform(area.simplify(0.65).segmentize(3), desplazar).buffer(0)
    return (forma & area).buffer(0)


def cotas_terreno(c, puntos):
    """Interpolación baricéntrica en la malla exportada, no en la rejilla del DTM."""
    vs = np.asarray(c.mallas["TERRENO_CERCANO", "MAT_TERRENO"])[:, :3].reshape(-1, 3, 3)
    indice = geo.STRtree(geo.polygons(vs[:, :, :2]))
    for p in puntos:
        caras = indice.query(geo.Point(p), predicate="covered_by")
        if not len(caras):
            raise ValueError(f"Lindero fuera del terreno en {p}")
        a, b, d = vs[caras[0]]
        u, v = np.linalg.solve(np.column_stack((b - a, d - a))[:2], p - a[:2])
        yield a[2] + u * (b[2] - a[2]) + v * (d[2] - a[2])


def lindero(c, masas, reserva):
    """Muestrea solo el frente exterior visible desde el punto más próximo del eje."""
    obstaculos = geo.STRtree([c.edificios] + [area for area, _ in masas])
    puntos, alturas = [], []
    celdas = {}
    for area, masa in masas:
        for pol in geo.get_parts(area):
            if pol.geom_type != "Polygon" or pol.distance(c.linea) > RADIO:
                continue
            anillo = pol.exterior
            n = max(1, round(anillo.length / 8))
            for p in geo.line_interpolate_point(anillo, (np.arange(n) + 0.5) / n, normalized=True):
                if p.distance(c.linea) > RADIO or reserva.covers(p):
                    continue
                vista = geo.shortest_line(c.linea, p)
                # Terminar el rayo justo antes de tocar el propio lindero.
                rayo = geo.LineString([vista.coords[0], vista.interpolate(-0.02)])
                if len(obstaculos.query(rayo, predicate="intersects")):
                    continue
                xy = np.array(p.coords[0])
                # La diagonal de cada celda mide menos de 6 m, así que cabe un solo pie.
                i, j = np.floor(xy / 4).astype(int)
                if any(
                    np.linalg.norm(xy - celdas[a, b]) < 6
                    for a in range(i - 2, i + 3)
                    for b in range(j - 2, j + 3)
                    if (a, b) in celdas
                ):
                    continue
                celdas[i, j] = xy
                puntos.append(xy)
                alturas.append(round(perfil(*xy, ANCHO, altura_masa(masa))[0], 2))
    if not puntos:
        return []
    # Si se alcanza el límite, repartir el cupo por todo el trazado.
    paso = max(1, len(puntos) / MAX_BORDE)
    ids = [int(i * paso) for i in range(min(len(puntos), MAX_BORDE))]
    bases = [puntos[i] for i in ids]
    return [[*c.mundo(p, h), alturas[i]] for i, p, h in zip(ids, bases, cotas_terreno(c, bases))]
