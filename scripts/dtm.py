#!/usr/bin/env python3
"""Modelo digital del terreno (suelo desnudo) de alta resolución de cada circuito, para relieve.py y entorno.py.

  python3 scripts/dtm.py [carpeta-de-caché] [id ...]

Para cada circuito con fuente conocida (FUENTES) recorta el DTM nacional a la caja de la rejilla de entorno
(la de scripts/entorno.py, R = E · 0,75 + 450 m alrededor del trazado, más MARGEN) y lo guarda en la caché como
dtm-<id>.tif: EPSG:4326, float32, celdas de unos RES_M metros, NaN donde no hay dato. Al lado deja
dtm-<id>.json con la fuente, la licencia, el datum vertical y los productos usados.

relieve.py y entorno.py usan ese fichero si existe y vuelven a «terrarium» donde no hay dato o si no existe.
Cualquier GeoTIFF que se deje en dtm-<id>.tif sirve igual (con su .json al lado para la fuente).

Fuentes que se descargan solas:
  - Países Bajos, AHN (PDOK, WCS «dtm_05m», 0,5 m, CC0 1.0): zandvoort.
  - EE. UU., USGS 3DEP 1 m (API de The National Map y COG en prd-tnm, dominio público): austin, miami,
    lasvegas. Se leen solo las ventanas que hacen falta de cada GeoTIFF; si hay varios proyectos, manda el
    publicado más tarde y los demás rellenan sus huecos.
"""
import json, math, os, sys, urllib.parse, urllib.request
import numpy as np

lib_path = os.path.join(os.path.dirname(__file__), "relieve.py")
src = open(lib_path, encoding="utf8").read()
lib = src[: src.index("for cid, (bac, tum, sentido_real, lado) in CIRCUITS.items():")]
g = {"__file__": lib_path}
exec(compile(lib, lib_path, "exec"), g)
ROOT, CACHE, fetch, resample, fit, CIRCUITS = g["ROOT"], g["CACHE"], g["fetch"], g["resample"], g["fit"], g["CIRCUITS"]

RES_M = 2.0
MARGEN = 300.0
FUENTES = {"zandvoort": "ahn", "austin": "3dep", "miami": "3dep", "lasvegas": "3dep"}
INFO = {
    "ahn": {
        "fuente": "AHN (Actueel Hoogtebestand Nederland), DTM 0,5 m, vía PDOK",
        "licencia": "CC0 1.0",
        "datum": "NAP",
    },
    "3dep": {
        "fuente": "USGS 3D Elevation Program (3DEP), DEM 1 m",
        "licencia": "dominio público en EE. UU.",
        "datum": "NAVD88",
    },
}
UA = {"User-Agent": "muro-de-boxes/1.0"}


def georef(cid):
    """Trazado del juego, puntos del mapa y transformación juego -> metros locales, como relieve.py."""
    bac = CIRCUITS[cid][0]
    d = json.load(open(os.path.join(ROOT, cid + ".json"), encoding="utf8"))
    pts = np.asarray(d["puntos"], float)[:, :2] * d.get("escala", 1)
    if bac.startswith("osm-"):
        import xml.etree.ElementTree as ET
        way_id = bac.split("-", 1)[1]
        root = ET.parse(os.path.join(CACHE, f"osm-{way_id}.xml")).getroot()
        nodes = {nd.attrib["id"]: (float(nd.attrib["lon"]), float(nd.attrib["lat"])) for nd in root.findall("node")}
        w = next(w for w in root.findall("way") if w.attrib["id"] == way_id)
        ll = np.asarray([nodes[nd.attrib["ref"]] for nd in w.findall("nd")][:-1], float)
    else:
        gj = json.load(open(fetch(f"https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/{bac}.geojson", bac + ".geojson")))
        ll = np.asarray(gj["features"][0]["geometry"]["coordinates"], float)[:, :2]
    lat0, lon0 = ll[:, 1].mean(), ll[:, 0].mean()
    mlat, mlon = 111132.0, 111320.0 * math.cos(math.radians(lat0))
    geo = np.column_stack([(ll[:, 0] - lon0) * mlon, (ll[:, 1] - lat0) * mlat])
    p, _ = resample(pts, 360)
    q, _ = resample(geo, 360)
    to_map = fit(p, q)[-1]
    return pts, to_map, lat0, lon0, mlat, mlon


def caja(cid):
    """Caja lon/lat (oeste, sur, este, norte) que cubre la rejilla de entorno más el margen."""
    pts, to_map, lat0, lon0, mlat, mlon = georef(cid)
    lo, hi = pts.min(0), pts.max(0)
    c, E = (lo + hi) / 2, float((hi - lo).max())
    R = E * 0.75 + 450 + MARGEN
    corners = np.array([[c[0] + sx * R, c[1] + sy * R] for sx in (-1, 1) for sy in (-1, 1)])
    m = to_map(corners)
    la, lo_ = lat0 + m[:, 1] / mlat, lon0 + m[:, 0] / mlon
    return float(lo_.min()), float(la.min()), float(lo_.max()), float(la.max())


def rejilla(bbox):
    """Rejilla de destino en EPSG:4326 con celdas de unos RES_M metros."""
    from rasterio.transform import from_origin
    w, s, e, n = bbox
    lat_c = (s + n) / 2
    dlat = RES_M / 111132.0
    dlon = RES_M / (111320.0 * math.cos(math.radians(lat_c)))
    W, H = int(math.ceil((e - w) / dlon)), int(math.ceil((n - s) / dlat))
    return from_origin(w, n, dlon, dlat), W, H


def a_rejilla(path_o_url, tr, W, H):
    """Lee un ráster (fichero o /vsicurl/) ya reproyectado a la rejilla de destino, con NaN donde no hay dato."""
    import rasterio
    from rasterio.vrt import WarpedVRT
    from rasterio.enums import Resampling
    with rasterio.open(path_o_url) as src:
        with WarpedVRT(src, crs="EPSG:4326", transform=tr, width=W, height=H,
                       resampling=Resampling.bilinear, src_nodata=src.nodata, nodata=np.nan, dtype="float32") as vrt:
            a = vrt.read(1).astype("float32")
    a[(a < -1000) | (a > 9000)] = np.nan
    return a


def ahn(cid, bbox, tr, W, H):
    from pyproj import Transformer
    t = Transformer.from_crs("EPSG:4326", "EPSG:28992", always_xy=True)
    w, s, e, n = bbox
    xs, ys = zip(*[t.transform(x, y) for x in (w, e) for y in (s, n)])
    x0, x1 = math.floor(min(xs)) - 10, math.ceil(max(xs)) + 10
    y0, y1 = math.floor(min(ys)) - 10, math.ceil(max(ys)) + 10
    q = urllib.parse.urlencode([
        ("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"), ("coverageId", "dtm_05m"),
        ("format", "image/tiff"), ("subset", f"x({x0},{x1})"), ("subset", f"y({y0},{y1})"), ("scalefactor", "0.25"),
    ])
    raw_path = os.path.join(CACHE, f"dtm-raw-{cid}-ahn.tif")
    if not os.path.exists(raw_path):
        url = "https://service.pdok.nl/rws/ahn/wcs/v1_0?" + q
        print("   " + url, flush=True)
        data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300).read()
        open(raw_path, "wb").write(data)
    return a_rejilla(raw_path, tr, W, H), [f"PDOK AHN dtm_05m, RD New x {x0}-{x1}, y {y0}-{y1}, remuestreado a 2 m"]


def usgs_3dep(cid, bbox, tr, W, H):
    w, s, e, n = bbox
    q = urllib.parse.urlencode({
        "datasets": "Digital Elevation Model (DEM) 1 meter", "bbox": f"{w:.6f},{s:.6f},{e:.6f},{n:.6f}",
        "prodFormats": "GeoTIFF", "max": "50",
    })
    lista = os.path.join(CACHE, f"dtm-raw-{cid}-3dep.json")
    if not os.path.exists(lista):
        raw = urllib.request.urlopen(urllib.request.Request("https://tnmaccess.nationalmap.gov/api/v1/products?" + q, headers=UA), timeout=120).read()
        open(lista, "wb").write(raw)
    items = json.load(open(lista, encoding="utf8"))["items"]
    # el publicado más tarde manda; desempate estable por título
    items.sort(key=lambda i: (i.get("publicationDate", ""), i["title"]), reverse=True)
    out = np.full((H, W), np.nan, dtype="float32")
    usados = []
    for it in items:
        if not np.isnan(out).any():
            break
        print(f"   {it['title']} ({it.get('publicationDate', '')})", flush=True)
        a = a_rejilla("/vsicurl/" + it["downloadURL"], tr, W, H)
        hueco = np.isnan(out) & ~np.isnan(a)
        if hueco.any():
            out[hueco] = a[hueco]
            usados.append(f"{it['title']} ({it.get('publicationDate', '')}) {it['downloadURL']}")
    return out, usados


def main():
    import rasterio
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
    os.environ.setdefault("GDAL_HTTP_MAX_RETRY", "4")
    os.environ.setdefault("GDAL_HTTP_RETRY_DELAY", "2")
    cids = [a for a in sys.argv[2:] if not a.startswith("--")] or list(FUENTES)
    for cid in cids:
        tipo = FUENTES.get(cid)
        if not tipo:
            print(f"{cid:12s} sin fuente DTM conocida: sigue con terrarium", flush=True)
            continue
        bbox = caja(cid)
        tr, W, H = rejilla(bbox)
        a, usados = (ahn if tipo == "ahn" else usgs_3dep)(cid, bbox, tr, W, H)
        out = os.path.join(CACHE, f"dtm-{cid}.tif")
        with rasterio.open(out, "w", driver="GTiff", width=W, height=H, count=1, dtype="float32", crs="EPSG:4326",
                           transform=tr, nodata=np.nan, compress="deflate", predictor=3, tiled=True) as dst:
            dst.write(a, 1)
        meta = dict(INFO[tipo], res_m=RES_M, caja=[round(v, 6) for v in bbox], productos=usados)
        json.dump(meta, open(out[:-4] + ".json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
        ok = ~np.isnan(a)
        print(f"{cid:12s} {tipo:5s} {W}×{H} celdas, con dato {ok.mean() * 100:5.1f} %, "
              f"{np.nanmin(a):6.1f}..{np.nanmax(a):6.1f} m -> {os.path.getsize(out) / 1e6:.1f} MB", flush=True)


if __name__ == "__main__":
    main()
