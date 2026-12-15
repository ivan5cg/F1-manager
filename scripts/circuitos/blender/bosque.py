"""Dos densidades de muestreo para una misma cubierta vegetal sin faldones."""

import math

import numpy as np
import shapely as geo

from .geometria import vert


def perfil(x, y, distancia, altura):
    # Dos escalas espaciales: grupos de árboles y copas individuales.
    grupo = math.sin(x / 23 + math.sin(y / 11)) * math.cos(y / 19)
    copa = math.sin(x / 2.2 + math.cos(y / 3)) * math.cos(y / 2.6 + math.sin(x / 4))
    # Cada grupo alcanza su altura completa a distinta profundidad (unos 12–18 m).
    t = min(1, distancia / (15 - 4 * math.tanh(copa)))
    rampa = t * t * (3 - 2 * t)
    h = altura * (0.96 + 0.11 * grupo + 0.14 * math.tanh(2 * copa))
    luz = (0.45 + 0.55 * rampa) * (1 + 0.53 * copa)
    color = (0.074 + 0.031 * grupo, 0.176 + 0.047 * grupo, 0.053 - 0.013 * grupo)
    return (h + 1) * rampa - 1, tuple(luz * canal for canal in color)


def muestras(pol, cerca, lod):
    # El contorno llega al suelo. Los anillos interiores guían la pendiente
    # incluso en islas estrechas, donde no cabe una copa de altura completa.
    for d in ((0, 13) if lod else (0, 8, 16)):
        anillo = pol if not d else pol.buffer(-d, quad_segs=2).simplify(3 if lod else 1.5)
        if anillo.is_empty:
            continue
        if d != 8:
            yield geo.get_coordinates(anillo.segmentize(50 if lod else 19))
        if not lod and geo.intersects(cerca, anillo):
            xy = geo.get_coordinates(anillo.segmentize(4))
            yield xy[geo.contains_xy(cerca, *xy.T)]

    # Malla interior desplazada para evitar alineaciones en las crestas.
    regiones = [(pol, 65)] if lod else [(pol, 26), (pol & cerca, 3.6)]
    for region, paso in regiones:
        if region.is_empty:
            continue
        x0, y0, x1, y1 = region.bounds
        x, y = np.mgrid[x0:x1:paso, y0:y1:paso].reshape(2, -1)
        x, y = x + paso * 0.3 * np.sin(y), y + paso * 0.3 * np.cos(x)
        dentro = geo.contains_xy(region, x, y)
        yield np.column_stack((x[dentro], y[dentro]))


def copas(c, area, masa, cerca, lod):
    altura = masa["alturaMedia"] * (0.75 + 0.25 * masa["densidad"])
    for pol in geo.get_parts(area.simplify(3 if lod else 0.9)):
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
        alturas = np.empty(len(puntos))
        colores = []
        for i, ((x, y), d) in enumerate(zip(puntos, distancias)):
            alturas[i], color = perfil(x, y, d, altura)
            colores.append(color)
        # Redondear los picos aislados sin elevar el perímetro. Limitar la
        # influencia de las aristas largas de la malla lejana.
        a, b = aristas.T
        peso = 1 / (1 + np.sum((puntos[a] - puntos[b]) ** 2, axis=1) / 16)
        suma = np.bincount(a, peso * alturas[b])
        media = (suma + alturas) / (1 + np.bincount(a, peso))
        alturas = np.where(distancias > 0, (alturas + media) / 2, alturas)
        vertices = []
        for (x, y), h, color in zip(puntos, alturas, colores):
            vertices.append(vert((x, y), c.altura(x, y) + h, c.uv((x, y)), color=color))
        for a, b, d in tris:
            c.cara(f"BOSQUE_MASAS_LOD{lod}", "BOSQUE", vertices[a], vertices[b], vertices[d])
