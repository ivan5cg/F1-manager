"""Arquitectura, protecciones y cobertura vegetal del entorno."""

import math
import sys

import numpy as np
import shapely as geo
from shapely import LineString, Point, Polygon
from shapely.ops import substring

from .geometria import derecha, ruido, tangente, triangulos, unitario, vert


TIPOS_MURO = {
    "concrete": ("HORMIGON", "MURO", 0.24),
    "armco": ("ARMCO", "ARMCO", 0.14),
    "tecpro": ("TECPRO", "TECPRO", 0.55),
    "tyres": ("NEUMATICOS", "NEUMATICOS", 0.65),
}


def marco(g, linea):
    centro = np.array([g["gx"], g["gy"]])
    eje = np.array([math.cos(g["ang"]), math.sin(g["ang"])])
    frente = np.array(linea.interpolate(linea.project(Point(centro))).coords[0]) - centro
    # Elegir la cara delantera sin modificar la orientación de la planta.
    if derecha(eje) @ frente < 0:
        eje *= -1
    return centro, eje, -derecha(eje)


def comprobar(c, tolerar_solapes=False):
    """Valida la fuente y construye las superficies de pista y boxes una sola vez."""
    c.perfil_pit()
    pit = c.perfil[0]
    errores, solapes = [], []
    c.protecciones = []
    originales = []
    for m in [c.muro_pit, *c.src["muros"]]:
        original = LineString(m["polilinea"])
        ancho = TIPOS_MURO[m["tipo"]][2]
        originales.append((m["id"], original, original.buffer(ancho, cap_style="flat")))
        eje = sin_bucles(original)
        eliminado = max(0, original.length - eje.length)
        aviso = f'{m["id"]}: {eliminado:.2f} m eliminados por bucles'
        if eliminado > 2:
            errores.append(aviso + " (máximo 2 m)")
        else:
            print(aviso, file=sys.stderr)
        c.protecciones.append((m, eje))

    areas = [(e["id"], geo.make_valid(Polygon(e["poligono"])).buffer(0))
             for e in c.src["escapatorias"]]
    edificios_boxes = [g for g in c.src["edificios"] if g["tipo"] == "boxes"]
    principal = next((g for g in edificios_boxes if g["id"] == "boxes_principal"), None)
    if principal is None and len(edificios_boxes) == 1:
        principal = edificios_boxes[0]
    if principal is None:
        errores.append("Falta el edificio de boxes para delimitar BOXES_EXPLANADA")
    for g in c.src["edificios"] + c.src["gradas"]:
        boxes = g.get("tipo") == "boxes"
        centro, eje, fondo = marco(g, pit if boxes else c.linea)
        a = eje * g["largo"] / 2
        b = fondo * g["fondo"] / 2
        huella = Polygon([centro - a - b, centro + a - b, centro + a + b, centro - a + b])
        if boxes:
            t = tangente(pit, pit.project(Point(centro)))
            paralelismo = abs(t @ eje)
            if g is principal:
                # Comprobar también los extremos y quiebros frente a los garajes.
                tr = c.src["pitlane"]["tramos"]
                calle = substring(pit, tr["garajesIni"], tr["garajesFin"])
                for segmento in np.diff(calle.coords, axis=0):
                    if np.linalg.norm(segmento) > 1e-8:
                        paralelismo = min(paralelismo, abs(unitario(segmento) @ eje))
            desvio = math.degrees(math.acos(min(1, paralelismo)))
            if desvio > 5 + 1e-9:
                errores.append(f'{g["id"]}: fachada desviada {desvio:.2f}° del pit-lane (máximo 5°)')
            if g is principal:
                avance = a if t @ eje > 0 else -a
                c.fachada = centro - b - avance, centro - b + avance
        for nombre, area in areas:
            superficie = huella.intersection(area).area
            if superficie > 1e-8:
                solapes.append(f'{g["id"]} / {nombre}: {superficie:.3f} m²')
        for nombre, original, barrera in originales:
            longitud = huella.intersection(original).length
            if longitud > 1e-8:
                solapes.append(f'{g["id"]} / {nombre}: {longitud:.3f} m')
            else:
                lateral = huella.intersection(barrera).area
                if lateral > 1e-8:
                    solapes.append(f'{g["id"]} / {nombre}: {lateral:.3f} m² de barrera')
    datos = c.src["pitlane"]
    if principal and "anchoExplanada" in datos:
        esperada = datos["ancho"] / 2 + datos["anchoExplanada"]
        fachada = LineString(c.fachada)
        distancias = [fachada.distance(Point(p)) for p in calle.coords]
        distancias.extend(pit.distance(Point(p)) for p in c.fachada)
        for distancia in distancias:
            if abs(distancia - esperada) > 0.5 + 1e-8:
                errores.append(f"Fachada de boxes a {distancia:.2f} m del eje, se esperaban {esperada:.2f} ± 0.5 m")
                break
    if tolerar_solapes:
        for aviso in solapes:
            print("Solape en vista previa:", aviso, file=sys.stderr)
    else:
        errores.extend(solapes)
    if errores:
        raise ValueError("Fuente incompatible con el circuito 3D:\n  " + "\n  ".join(errores))

    c.pista()
    resultado = c.boxes()
    for m, eje in c.protecciones:
        if m is c.muro_pit:
            continue
        barrera = eje.buffer(TIPOS_MURO[m["tipo"]][2], cap_style="flat")
        superficie = barrera.intersection(c.ocupado).area
        if superficie > 1e-8:
            errores.append(f'{m["id"]}: invade pista, pianos, pit-lane o explanada en {superficie:.3f} m²')

    if "anchoExplanada" in datos:
        vertices = c.mallas["BOXES_EXPLANADA", "MAT_HORMIGON_BOXES"]
        caras = np.array([v[:2] for v in vertices]).reshape(-1, 3, 2)
        explanada = geo.union_all(geo.polygons(caras))
        for cajon in datos["cajones"]:
            if not explanada.contains(Point(cajon["gx"], cajon["gy"])):
                errores.append(f'Cajón {cajon["indice"]} fuera de BOXES_EXPLANADA')
    if errores:
        raise ValueError("Fuente incompatible con el circuito 3D:\n  " + "\n  ".join(errores))
    return resultado


def arquitectura(c):
    huellas = []
    pit = LineString(c.src["pitlane"]["polilinea"])
    for g in c.src["edificios"] + c.src["gradas"]:
        grada = "estilo" in g
        boxes = g.get("tipo") == "boxes"
        nombre = "GRADAS" if grada else "BOXES" if boxes else "EDIFICIOS"
        centro, eje, fondo = marco(g, pit if boxes else c.linea)
        largo, d, h = g["largo"], g["fondo"], g["alto"]

        def xy(x, y):
            return centro + eje * (x - largo / 2) + fondo * (y - d / 2)

        huella = Polygon([xy(x, y) for x, y in ((0, 0), (largo, 0), (largo, d), (0, d))])
        huellas.append(huella)
        # La calle sube casi cinco metros entre el primer y el último cajón
        # de Monza. Una única cota horizontal enterraría media fachada.
        base = c.altura(*xy(0, 0)) - 0.65
        pendiente = (c.altura(*xy(largo, 0)) - 0.65 - base) / largo
        for lod in (0, 1):
            nodo = f"{nombre}_LOD{lod}"

            def panel(mat, *pts):
                c.cara(
                    nodo,
                    mat,
                    *[
                        vert(xy(x, y), base + pendiente * x + z, uv)
                        for (x, y, z), uv in zip(pts, ((0, 0), (1, 0), (1, 1), (0, 1)))
                    ],
                )

            def bloque(mat, x, y, z, a, b, k):
                p, q, r = x + a, y + b, z + k
                panel(mat, (x, y, r), (p, y, r), (p, q, r), (x, q, r))
                panel(mat, (x, q, z), (p, q, z), (p, y, z), (x, y, z))
                for u, v, w, t in ((x, y, p, y), (p, y, p, q), (p, q, x, q), (x, q, x, y)):
                    panel(mat, (u, v, z), (w, t, z), (w, t, r), (u, v, r))

            if grada:
                alto = h * 0.72
                bloque("GRADA", 0, 0, 0, largo, d, 2)
                filas = 1 if lod else max(4, int(d / 0.85))
                for i in range(filas):
                    y, b = d * i / filas, d * (i + 1) / filas
                    z, k = 2 + alto * i / filas, 2 + alto * (i + 1) / filas
                    if lod:
                        panel("PUBLICO", (0, y, z), (largo, y, z), (largo, b, k), (0, b, k))
                    else:
                        panel("GRADA", (0, y, z), (largo, y, z), (largo, y, k), (0, y, k))
                        panel("PUBLICO", (0, y, k), (largo, y, k), (largo, b, k), (0, b, k))
                panel("GRADA", (largo, d, 2), (0, d, 2), (0, d, 2 + alto), (largo, d, 2 + alto))
                for x in (0, largo):
                    panel("GRADA", (x, 0, 2), (x, d, 2), (x, d, 2 + alto))
                if g["estilo"] in ("principal", "moderna"):
                    bloque("METAL", -0.3, d * 0.43, h + 1, largo + 0.6, d * 0.6, 0.35)
                    if not lod:
                        for x in np.linspace(0, largo - 0.4, max(2, int(largo / 12))):
                            bloque("METAL", x, d - 0.65, 2 + alto, 0.4, 0.4, h - 1 - alto)
                continue
            bloque("HORMIGON_EDIF", 0, 0, -2, largo, d, h + 2)
            bloque("METAL", -0.3, -0.5, h, largo + 0.6, d + 1, 0.4)
            panel(
                "CRISTAL",
                (0, -0.06, h * 0.55),
                (largo, -0.06, h * 0.55),
                (largo, -0.06, h * 0.92),
                (0, -0.06, h * 0.92),
            )
            if not lod:
                for x in np.arange(0, largo, 4):
                    bloque("METAL", x, -0.16, h * 0.54, 0.13, 0.14, h * 0.4)
                bloque("LUZ", 0, -0.28, h * 0.49, largo, 0.25, 0.13)
            if boxes:
                # Alinea las puertas con las coordenadas reales de cada cajón.
                for cajon in c.src["pitlane"]["cajones"]:
                    x = (np.array([cajon["gx"], cajon["gy"]]) - centro) @ eje + largo / 2
                    a = min(10, largo / (2 * len(c.src["pitlane"]["cajones"])) - 0.4)
                    bloque("EQUIPO", x - a, -0.32, h * 0.4, 2 * a, 0.3, 0.78)
                    for j in (-1, 0, 1) if not lod else (0,):
                        w = a / 3 if not lod else a
                        u = x + 2 * j * w
                        panel(
                            "EQUIPO_2",
                            (u - w + 0.18, -0.05, 0),
                            (u + w - 0.18, -0.05, 0),
                            (u + w - 0.18, -0.05, h * 0.39),
                            (u - w + 0.18, -0.05, h * 0.39),
                        )
    c.edificios = geo.union_all(huellas)
    c.libre.append(c.edificios.buffer(6))


def sin_bucles(linea):
    """Descarta los lazos que forman las paralelas interiores de una chicane."""
    if linea.is_closed or linea.is_simple:
        return linea
    pila = []
    for tramo in geo.node(linea).geoms:
        for p in tramo.coords:
            if p in pila:
                pila = pila[: pila.index(p) + 1]
            else:
                pila.append(p)
    return LineString(pila)


def muros(c):
    for m, eje in c.protecciones:
        suf, mat, w = TIPOS_MURO[m["tipo"]]
        c.libre.append(eje.buffer(4))
        pts = np.array(eje.segmentize(9).coords)
        centro = pts[len(pts) // 2]
        cerca = c.linea.interpolate(c.linea.project(Point(centro)))
        if (np.array(cerca.coords[0]) - centro) @ derecha(pts[-1] - pts[0]) < 0:
            pts = pts[::-1]
        v = 0
        for i, p in enumerate(pts):
            if eje.is_closed and i in (0, len(pts) - 1):
                r = derecha(unitario(pts[1] - pts[-2]))
            else:
                r = derecha(unitario(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]))
            if i:
                v += np.linalg.norm(p - pts[i - 1])
            h = c.altura(*p)
            k = m.get("altura", 1.1)

            def punto(d, z, u):
                return vert(p + r * d, h + z, (u, v))

            fila = [
                punto(w, -0.32, 0),
                punto(w, k, 1),
                punto(-w, k, 2),
                punto(-w, -0.32, 3),
                punto(0, k, 0),
                punto(0, k + 2.6, 1),
                punto(w + 0.04, 0.12, 0),
                punto(w + 0.04, k, 1),
            ]
            if i:

                def cinta(j, nombre, material):
                    c.cara(nombre, material, anterior[j], fila[j], fila[j + 1], anterior[j + 1])

                for j in range(3):
                    cinta(j, "MUROS_" + suf, mat)
                if m.get("valla"):
                    cinta(4, "VALLAS", "VALLA")
                if m.get("publicidad"):
                    cinta(6, "PUBLICIDAD", "PUBLICIDAD")
            if not eje.is_closed and i in (0, len(pts) - 1):
                c.cara("MUROS_" + suf, mat, *(fila[:4] if i else fila[:4][::-1]))
            anterior = fila


def teselas(area, paso):
    x, y, X, Y = area.bounds
    xs = np.linspace(x, X, math.ceil((X - x) / paso) + 1)
    ys = np.linspace(y, Y, math.ceil((Y - y) / paso) + 1)
    for a, u in zip(xs, xs[1:]):
        for b, v in zip(ys, ys[1:]):
            yield from triangulos(area & geo.box(a, b, u, v))


def terreno(c):
    e = c.env
    x, y = e["x0"], e["y0"]
    d = (e["n"] - 1) * e["paso"]
    zona = geo.box(x, y, x + d, y + d)
    usos = [(Polygon(u["poligono"]).buffer(0), u["tipo"]) for u in c.src["entorno"].get("usosSuelo", [])]
    colores = {
        "agua": (0.09, 0.28, 0.36),
        "campo": (0.51, 0.46, 0.19),
        "prado": (0.32, 0.48, 0.16),
        "camino": (0.48, 0.39, 0.28),
    }

    def suelo(p):
        u, v = c.rejilla(*p)
        tipo = next((t for pol, t in usos if pol.covers(Point(p))), "prado")
        if c.agua[round(v), round(u)]:
            tipo = "agua"
        color = np.array(colores.get(tipo, (0.37, 0.37, 0.35))) * (0.8 + 0.2 * ruido(*p))
        return vert(p, c.altura(*p), c.uv(p), color=color)

    for tri in teselas(zona - c.ocupado, e["paso"]):
        c.cara("TERRENO_CERCANO", "TERRENO", *map(suelo, tri))

    # Las cajas del extractor encierran componentes de la máscara, incluidos sus claros.
    masas = c.src["entorno"]["bosques"]
    if not masas:
        return
    mascara = c.mascara("bosque")
    paso = e["paso"]
    cobertura = geo.union_all(
        [
            geo.box(
                x + (i - 0.5) * paso, y + (j - 0.5) * paso, x + (i + 0.5) * paso, y + (j + 0.5) * paso
            )
            for j, i in np.argwhere(mascara & ~c.agua)
        ]
    )
    # Redondea las esquinas de las celdas, conservando los claros de una celda.
    radio = paso * 0.46
    cobertura = cobertura.buffer(radio).buffer(-2 * radio).buffer(radio)
    reserva = geo.union_all(c.libre + [c.ocupado.simplify(1).buffer(10, quad_segs=2)])
    visto = Polygon()
    for b in masas:
        area = Polygon(b["poligono"]).buffer(0) & zona
        if not cobertura.is_empty and area.equals(area.envelope):
            area &= cobertura
        area = ((area - reserva) - visto).buffer(-6, quad_segs=2).buffer(6, quad_segs=3)
        visto |= area
        if area.is_empty:
            continue

        def copa(p, base=False):
            r = ruido(*p)
            h = c.altura(*p) + (
                -2 if base else b["alturaMedia"] * (0.6 + 0.3 * b["densidad"] + 0.32 * r)
            )
            return vert(p, h, c.uv(p), color=(0.045 + r * 0.07, 0.13 + r * 0.17, 0.035 + r * 0.03))

        for lod in (0, 1):
            nodo = f"BOSQUE_MASAS_LOD{lod}"
            forma = area.simplify(3 if lod else 0.9).segmentize(55 if lod else 8)

            # Romper el borde cuadriculado de la máscara con ruido espacial
            # acotado y determinista. Mantener el margen de seguridad.
            def ondular(xy):
                x, y = xy.T
                return xy + np.column_stack(
                    (
                        np.sin(y / 3) + np.cos(x / 7) + 4 * np.sin(y / 17),
                        np.cos(x / 3) + np.sin(y / 9) + 4 * np.cos(x / 16),
                    )
                )

            forma = (geo.transform(forma, ondular).buffer(0) - reserva) & zona
            if forma.is_empty:
                continue
            # Cerrar los mismos bordes que deja el enlosado de las copas.
            bordes = {}
            for tri in teselas(forma, 105 if lod else 19):
                c.cara(nodo, "BOSQUE", *map(copa, tri))
                for a, bp in zip(tri, tri[1:] + tri[:1]):
                    if (bp, a) in bordes:
                        del bordes[bp, a]
                    else:
                        bordes[a, bp] = True
            for a, bp in bordes:
                c.cara(nodo, "BOSQUE", copa(a, True), copa(bp, True), copa(bp), copa(a))
