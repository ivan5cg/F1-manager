"""Decorado de fuera del circuito (agua, muelles, barcos, zonas verdes y aparcamientos) desde OpenStreetMap.

    python -X utf8 -B scripts/reconstruccion/decorado.py yasmarina [osm.json]

Escribe «decorado» en public/assets/env-tracks/ID.json. Solo es dibujo: la simulación no lo lee. Las coordenadas van en
metros al este y al norte del centro de la pista, como los tramos. Sin fichero, los datos se bajan de Overpass.
Necesita shapely.
"""
import json, math, random, re, sys, urllib.parse, urllib.request
from pathlib import Path
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize, unary_union

SITIOS = {
    "yasmarina": {
        "nivel": -1.4,  # cota del agua: por debajo del punto más bajo de la pista (0) y del muelle
        "agua": (-2500, -2400, 2300, 2400),   # hasta dónde se dibuja el agua
        "verde": (-1500, -1600, 1200, 1500),  # ídem zonas verdes y aparcamientos
        # Calcado a ojo sobre la foto (estimado): OpenStreetMap no tiene los manglares del oeste.
        "manglar": [[(-1900, 1530), (-1560, 1430), (-1510, 1330), (-1620, 1060), (-1480, 1110), (-1210, 1090), (-950, 910),
                     (-900, 790), (-950, 580), (-1110, 350), (-1260, 160), (-1410, -60), (-1510, -290), (-1500, -530),
                     (-1560, -710), (-1640, -730), (-1700, -260), (-1770, 160), (-1820, 700), (-1860, 1140)],
                    [(-2300, 1680), (-2060, 1580), (-1990, 1100), (-1900, 580), (-2050, 360), (-2120, 110), (-2300, -140)]],
    },
}


def lee_georef(ident):
    texto = Path("src/ui/editor/datosCircuitosEditor.ts").read_text(encoding="utf8")
    m = re.search(r"^\s+%s: \{ lat: ([-\d.]+), lon: ([-\d.]+), rot: ([-\d.]+), scale: ([-\d.]+)" % ident, texto, re.M)
    return [float(v) for v in m.groups()]


def proyector(ident):
    """La misma cuenta que src/ui/map3d/proyeccion.ts."""
    lat, lon, rot, escala = lee_georef(ident)
    n = 256 * 2 ** 19
    pix = lambda o, a: ((o + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(a))) / math.pi) / 2 * n)
    ox, oy = pix(lon, lat)
    m = 40075016.686 * math.cos(math.radians(lat)) * escala / n
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))

    def metros(o, a):
        x, y = pix(o, a)
        return (((x - ox) * c + (y - oy) * s) * m, ((x - ox) * s - (y - oy) * c) * m)

    def geo(x, y):  # inversa, para la caja de la consulta
        u, v = x / m, y / m
        px, py = ox + u * c + v * s, oy + u * s - v * c
        return (px / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * py / n)))))
    return metros, geo


def descarga(geo, caja):
    (w, s), (e, n) = geo(caja[0], caja[1]), geo(caja[2], caja[3])
    b = f"{s:.4f},{w:.4f},{n:.4f},{e:.4f}"
    q = f"""[out:json][timeout:90];(
    way["natural"~"water|coastline"]({b});relation["natural"="water"]({b});
    way["leisure"~"marina|park|garden|golf_course"]({b});relation["leisure"~"marina|park|garden|golf_course"]({b});
    way["man_made"="pier"]({b});relation["man_made"="pier"]({b});
    way["landuse"~"grass|recreation_ground"]({b});relation["landuse"="grass"]({b});
    way["amenity"="parking"]({b});relation["amenity"="parking"]({b}););out geom;"""
    r = urllib.request.Request("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": q}).encode(),
                               headers={"User-Agent": "decorado-circuitos/1.0"})
    with urllib.request.urlopen(r, timeout=150) as f:
        return json.load(f)


def areas(e, metros):
    """Polígonos de un elemento cerrado (vía o relación), en metros."""
    de = lambda g: [metros(p["lon"], p["lat"]) for p in g]
    if e["type"] == "way":
        p = de(e["geometry"])
        return [Polygon(p).buffer(0)] if len(p) > 3 and p[0] == p[-1] else []
    por = {}
    for papel in ("outer", "inner"):
        lineas = [LineString(de(m["geometry"])) for m in e["members"] if m.get("geometry") and m.get("role") == papel]
        por[papel] = unary_union(list(polygonize(unary_union(lineas)))) if lineas else Polygon()
    return [por["outer"].difference(por["inner"])]


def mar(costas, caja):
    """En OpenStreetMap la línea de costa deja la tierra a la izquierda y el agua a la derecha."""
    marco = box(*caja)
    caras = list(polygonize(unary_union([LineString(c) for c in costas] + [marco.exterior])))
    voto = [0] * len(caras)
    for c in costas:
        for (ax, ay), (bx, by) in zip(c, c[1:]):
            d = math.hypot(bx - ax, by - ay)
            if d < 1:
                continue
            for signo in (1, -1):
                p = Point((ax + bx) / 2 + signo * (by - ay) / d * .5, (ay + by) / 2 - signo * (bx - ax) / d * .5)
                for i, cara in enumerate(caras):
                    if cara.contains(p):
                        voto[i] += signo * d
                        break
    return unary_union([c for c, v in zip(caras, voto) if v > 0])


def poligonos(g, minimo):
    for p in getattr(g, "geoms", [g]):
        if isinstance(p, MultiPolygon):
            yield from poligonos(p, minimo)
        elif isinstance(p, Polygon) and p.area >= minimo:
            yield p


def sin_hilos(g, ancho):
    """Quita las medianas y los bordillos de menos de `ancho` metros: desde el aire no se ven y cuestan triángulos."""
    return unary_union([p for p in poligonos(g, 1) if 2 * p.area / p.length >= ancho])


def anillos(g, minimo=1.0, tolerancia=0.0):
    """[[exterior, hueco…]…] con el exterior antihorario y los huecos horarios, en listas planas x, y."""
    sale = []
    for p in poligonos(g.simplify(tolerancia) if tolerancia else g, minimo):
        p = orient(p, 1.0)
        sale.append([[round(v, 1) for q in list(r.coords)[:-1] for v in q]
                     for r in [p.exterior, *[h for h in p.interiors if Polygon(h).area >= minimo]]])
    return sale


def barcos_de(darsena, pantalanes):
    """Barcos atracados al costado de los pantalanes de la dársena: sitio y eslora son estimados."""
    azar = random.Random(7)
    libre = darsena.difference(pantalanes.buffer(.6))
    puestos, sale = [], []
    lados = []
    for p in poligonos(pantalanes.intersection(darsena.buffer(2)), 5):
        c = list(orient(p, 1.0).exterior.simplify(1.2).coords)
        lados += [(a, b) for a, b in zip(c, c[1:])]
    lados.sort(key=lambda l: -math.dist(*l))
    for (ax, ay), (bx, by) in lados:
        largo = math.dist((ax, ay), (bx, by))
        if largo < 9:
            continue
        ux, uy = (bx - ax) / largo, (by - ay) / largo
        d = 0.0
        while largo - d >= 9:
            eslora = min(largo - d, azar.uniform(10, 20), 45)
            if largo > 30 and d == 0 and azar.random() < .35:
                eslora = min(largo, 45) * azar.uniform(.75, .95)
            manga = eslora * .23
            cx, cy = ax + ux * (d + eslora / 2) + uy * (manga / 2 + .9), ay + uy * (d + eslora / 2) - ux * (manga / 2 + .9)
            casco = box(-eslora / 2, -manga / 2, eslora / 2, manga / 2)
            huella = Polygon([(cx + x * ux - y * uy, cy + x * uy + y * ux) for x, y in casco.exterior.coords])
            if azar.random() < .45 and libre.contains(huella) and not any(huella.intersects(o) for o in puestos):
                puestos.append(huella.buffer(.4))
                sale.append([round(cx, 1), round(cy, 1), round(eslora, 1), round(math.atan2(uy, ux), 2)])
            d += eslora + 1.5
    return sale


def coches_de(aparcamientos, maximo):
    """Filas de coches en los aparcamientos más cercanos: estimadas, para que se lean como tales desde el aire."""
    azar = random.Random(11)
    sale = []
    for p in sorted(poligonos(aparcamientos, 2500), key=lambda p: p.distance(Point(0, 0))):
        r = list(p.minimum_rotated_rectangle.exterior.coords)
        (ax, ay), (bx, by) = max(zip(r, r[1:]), key=lambda l: math.dist(*l))
        a = math.atan2(by - ay, bx - ax)
        ux, uy = math.cos(a), math.sin(a)
        dentro = p.buffer(-4)
        us = [x * ux + y * uy for x, y in r]
        vs = [-x * uy + y * ux for x, y in r]
        v = min(vs) + 6
        while v < max(vs):
            u = min(us) + 4
            while u < max(us):
                x, y = u * ux - v * uy, u * uy + v * ux
                if azar.random() < .45 and dentro.contains(Point(x, y)):
                    sale.append([round(x, 1), round(y, 1), round(a + math.pi / 2, 2)])
                u += 3.1
            v += 12.5
        if len(sale) >= maximo:
            break
    return sale[:maximo]


def main(ident, fichero=None):
    sitio = SITIOS[ident]
    metros, geo = proyector(ident)
    datos = json.loads(Path(fichero).read_text(encoding="utf-8")) if fichero else descarga(geo, sitio["agua"])
    costas, aguas, darsenas, pantalanes, verdes, golf, parkings = [], [], [], [], [], [], []
    for e in datos["elements"]:
        t = e.get("tags", {})
        if t.get("natural") == "coastline":
            costas.append([metros(p["lon"], p["lat"]) for p in e["geometry"]])
        elif t.get("man_made") == "pier":
            a = areas(e, metros)
            pantalanes += a if a else [LineString([metros(p["lon"], p["lat"]) for p in e["geometry"]]).buffer(1.6, cap_style=2)]
        elif t.get("leisure") == "marina":
            darsenas += areas(e, metros)
        elif t.get("natural") == "water":
            aguas += [a for a in areas(e, metros) if a.area > 400]
        elif t.get("amenity") == "parking":
            if t.get("parking") not in ("underground", "multi-storey"):
                parkings += areas(e, metros)
        elif t.get("leisure") == "golf_course":
            golf += areas(e, metros)
        elif t.get("leisure") in ("park", "garden") or t.get("landuse") in ("grass", "recreation_ground"):
            verdes += areas(e, metros)
    caja, cerca = box(*sitio["agua"]), box(*sitio["verde"])
    # La dársena es la parte de la marina que no es costa; su contorno en OpenStreetMap es el de la orilla.
    darsena = unary_union(darsenas)
    agua = unary_union([mar(costas, sitio["agua"]), darsena, *aguas]).intersection(caja)
    muelles = unary_union(pantalanes).intersection(agua.buffer(3))
    # el manglar manda sobre el agua: en la foto es una masa verde y OpenStreetMap lo deja dentro de la laguna
    manglar = unary_union([Polygon(p) for p in sitio.get("manglar", [])])
    agua = agua.difference(manglar)
    aparc = unary_union(parkings).intersection(cerca).difference(agua.buffer(1))
    verde = unary_union(verdes).intersection(cerca).difference(agua.buffer(1)).difference(aparc)
    campo = unary_union(golf).intersection(cerca).difference(agua.buffer(1)).difference(aparc).difference(verde)
    manglar = manglar.difference(unary_union([aparc, verde, campo]))
    barcos = barcos_de(darsena, muelles)
    decorado = {
        "fuente": "OpenStreetMap (ODbL); manglar calcado y barcos y coches estimados",
        "nivel": sitio["nivel"],
        "agua": anillos(agua, 150, 1.5),
        "darsena": anillos(darsena, 150, 1.5),
        "pantalanes": anillos(muelles, 12, 1.3),
        "verde": anillos(sin_hilos(verde, 10), 1800, 7),
        "golf": anillos(campo, 3000, 15),
        "manglar": anillos(manglar, 5000, 12),
        "aparcamientos": anillos(aparc, 1500, 7),
        "barcos": barcos,
        "coches": coches_de(aparc, 80),
    }
    ruta = Path(f"public/assets/env-tracks/{ident}.json")
    env = json.loads(ruta.read_text(encoding="utf-8"))
    env["decorado"] = decorado
    ruta.write_text(json.dumps(env, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="")
    print({k: len(v) for k, v in decorado.items() if isinstance(v, list)}, ruta.stat().st_size, "bytes")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in SITIOS:
        raise SystemExit(__doc__)
    main(*sys.argv[1:3])
