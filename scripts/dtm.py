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
  - Alemania (Renania-Palatinado), DGM1 de 1 m del LVermGeoRP (LIDAR 2025, dl-de/by-2-0): nurburgring.
    Se leen por HTTP las hojas que junta scripts/reconstruccion/dgm1-nurburgring.vrt.
  - Países Bajos, AHN (PDOK, WCS «dtm_05m», 0,5 m, CC0 1.0): zandvoort.
  - EE. UU., USGS 3DEP 1 m (API de The National Map y COG en prd-tnm, dominio público): austin, miami,
    lasvegas. Se leen solo las ventanas que hacen falta de cada GeoTIFF; si hay varios proyectos, manda el
    publicado más tarde y los demás rellenan sus huecos.
  - España, MDT05 del IGN/CNIG (WCS de la IDEE, 5 m, CC BY 4.0): barcelona, madrid.
  - Reino Unido, LIDAR Composite DTM 1 m de la Environment Agency (teselas de 5 km, OGL v3.0): silverstone.
  - Japón, DEM5A del GSI (teselas de elevación PNG, 5 m, términos de uso del GSI): suzuka, fuji.
  - Canadá, HRDEM Mosaic 1 m de NRCan (STAC de geo.ca y COG, OGL-Canadá 2.0): montreal.
  - Austria, ALS DTM 1 m del BEV (COG de 50 km, CC BY 4.0): spielberg.
  - Italia, TINITALY 1.1 del INGV (teselas zip de 50 km, 10 m, CC BY 4.0): monza, imola, mugello.
  - Francia y Mónaco, RGE ALTI 1 m del IGN (WMS-R de la Géoplateforme, Licence Ouverte 2.0): monaco.
  - Bélgica (Valonia), MNT 2021-2022 del SPW (LIDAR de 0,5 m, CC BY 4.0): spa. No hay descarga por recorte: se pide
    la cota de cada nodo de la rejilla de entorno a su MapServer y sale dtm-spa-malla.json, sin ráster.
  - Australia, DEM de LIDAR de 5 m de Geoscience Australia (CC BY 4.0): melbourne. Como en Spa, solo se pide la
    cota de cada nodo, a su servicio público (no al portal ELVIS), y sale dtm-melbourne-malla.json.
  - Brasil, LIDAR 2017 de la Prefeitura de São Paulo (GeoSampa, nube de puntos EPT en AWS, GPL v3): interlagos.
    Media de los puntos de suelo (clases 2 y 20) en celdas de 1 m, con rejilla_ept de reconstruccion/alturas.py;
    la dirección, el CRS y las clases salen de reconstruccion/fuentes.json. Necesita laspy y lazrs.
"""
import json, math, os, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
import numpy as np

lib_path = os.path.join(os.path.dirname(__file__), "relieve.py")
src = open(lib_path, encoding="utf8").read()
lib = src[: src.index("for cid, (bac, tum, sentido_real, lado) in CIRCUITS.items():")]
g = {"__file__": lib_path}
exec(compile(lib, lib_path, "exec"), g)
ROOT, CACHE, fetch, resample, fit, CIRCUITS = g["ROOT"], g["CACHE"], g["fetch"], g["resample"], g["fit"], g["CIRCUITS"]

RES_M = 2.0
MARGEN = 300.0
FUENTES = {
    "nurburgring": "rlp",
    "zandvoort": "ahn", "austin": "3dep", "miami": "3dep", "lasvegas": "3dep",
    "barcelona": "cnig", "madrid": "cnig", "silverstone": "defra", "suzuka": "gsi", "fuji": "gsi",
    "montreal": "nrcan", "spielberg": "bev", "monza": "tinitaly", "imola": "tinitaly", "mugello": "tinitaly",
    "monaco": "ign", "interlagos": "ept", "spa": "spw", "melbourne": "ga",
}
# Fuentes sin ráster: se pide la cota de cada nodo de la rejilla con «identify», en este sistema de coordenadas
EPSG_NODOS = {"spw": 3812, "ga": 4283}
INFO = {
    "ga": {
        "fuente": "Geoscience Australia, DEM de LIDAR de 5 m, un punto por nodo de la rejilla",
        "licencia": "CC BY 4.0",
        "datum": "AHD",
    },
    "spw": {
        "fuente": "SPW, Relief de la Wallonie, MNT 2021-2022 (LIDAR de 0,5 m), un punto por nodo de la rejilla",
        "licencia": "CC BY 4.0",
        "datum": "DNG",
    },
    "rlp": {
        "fuente": "DGM1 (LIDAR, 1 m) de Renania-Palatinado, vuelo del 22-03-2025",
        "licencia": "dl-de/by-2-0, ©GeoBasis-DE / LVermGeoRP (2026), www.lvermgeo.rlp.de, datos modificados",
        "datum": "DHHN2016",
    },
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
    "cnig": {
        "fuente": "MDT05 del IGN/CNIG (PNOA-LiDAR), 5 m, vía WCS de la IDEE",
        "licencia": "CC BY 4.0, scne.es",
        "datum": "nivel medio del mar en Alicante",
    },
    "defra": {
        "fuente": "LIDAR Composite DTM 1 m de la Environment Agency (DEFRA)",
        "licencia": "Open Government Licence v3.0",
        "datum": "ODN (Newlyn)",
    },
    "gsi": {
        "fuente": "DEM5A del Geospatial Information Authority of Japan (GSI), 5 m",
        "licencia": "términos de uso del GSI, compatibles con CC BY 4.0",
        "datum": "T.P. (Tokio)",
    },
    "nrcan": {
        "fuente": "HRDEM Mosaic 1 m (DTM) de Natural Resources Canada",
        "licencia": "Open Government Licence – Canada",
        "datum": "CGVD2013",
    },
    "bev": {
        "fuente": "ALS DTM Höhenraster 1 m del BEV (Austria)",
        "licencia": "CC BY 4.0",
        "datum": "GHA (Adria)",
    },
    "tinitaly": {
        "fuente": "TINITALY 1.1 del INGV, 10 m",
        "licencia": "CC BY 4.0",
        "datum": "nivel medio del mar (Génova)",
    },
    "ign": {
        "fuente": "RGE ALTI 1 m del IGN (Géoplateforme)",
        "licencia": "Licence Ouverte 2.0 (Etalab)",
        "datum": "NGF-IGN69",
    },
    "ept": {
        "fuente": "LIDAR de São Paulo (GeoSampa), vuelo de 2017, puntos de suelo en celdas de 1 m",
        "licencia": "GPL v3",
        "datum": "el de la nube publicada (no lo declara)",
    },
}
# Huecos de la nube (bajo edificios y árboles densos) que se rellenan con el suelo de al lado; más lejos, sin dato
RELLENO_EPT_M = 20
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


def rlp(cid, bbox, tr, W, H):
    """DGM1 de Renania-Palatinado: el VRT junta las hojas de 1 km (EPSG:25832) y GDAL lee solo lo que hace falta."""
    vrt = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reconstruccion", f"dgm1-{cid}.vrt")
    hojas = [el.text.removeprefix("/vsicurl/") for el in ET.parse(vrt).getroot().iter("SourceFilename")]
    return a_rejilla(vrt, tr, W, H), hojas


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


def descarga(url, nombre, tipo_ok=None):
    """Descarga a la caché (una vez) con reintentos; rechaza respuestas HTML/XML de error."""
    import time
    path = os.path.join(CACHE, nombre)
    if os.path.exists(path):
        return path
    for intento in range(5):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600).read()
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 502, 503, 504) and intento < 4:
                print(f"   HTTP {exc.code}, reintento en {30 * (intento + 1)} s", flush=True)
                time.sleep(30 * (intento + 1))
                continue
            raise
        if raw[:5] in (b"<?xml", b"<html", b"<HTML", b"<!DOC") or (tipo_ok and not tipo_ok(raw)):
            msg = raw[:300].decode("utf8", "replace")
            if ("too many" in msg.lower() or "try again" in msg.lower()) and intento < 4:
                print(f"   el servidor pide esperar, reintento en {60 * (intento + 1)} s", flush=True)
                time.sleep(60 * (intento + 1))
                continue
            raise RuntimeError(f"respuesta inesperada de {url}: {msg}")
        open(path + ".part", "wb").write(raw)
        os.replace(path + ".part", path)
        return path
    raise RuntimeError(f"sin respuesta válida de {url}")


def cnig(cid, bbox, tr, W, H):
    w, s, e, n = bbox
    url = ("https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage"
           f"&CoverageId=Elevacion4258_5&format=image/tiff&subset=Lat({s:.6f},{n:.6f})&subset=Long({w:.6f},{e:.6f})")
    print("   " + url, flush=True)
    return a_rejilla(descarga(url, f"dtm-raw-{cid}-cnig.tif"), tr, W, H), ["IDEE WCS mdt, Elevacion4258_5 (MDT05)"]


def tesela_bng(e, n):
    """Nombre de la tesela de 5 km del portal: cuadrado de 100 km y kilómetros de su esquina suroeste (SP6540)."""
    letras = "ABCDEFGHJKLMNOPQRSTUVWXYZ"
    c, f = e // 100000, n // 100000
    a = (19 - f) - (19 - f) % 5 + (c + 10) // 5
    b = (19 - f) * 5 % 25 + c % 5
    return f"{letras[a]}{letras[b]}{e % 100000 // 5000 * 5:02d}{n % 100000 // 5000 * 5:02d}"


def defra(cid, bbox, tr, W, H):
    """Teselas de 5 km del portal de descarga. Su WCS devuelve siempre 429."""
    from pyproj import Transformer
    import zipfile
    t = Transformer.from_crs("EPSG:4326", "EPSG:27700", always_xy=True)
    w, s, e, n = bbox
    xs, ys = zip(*[t.transform(x, y) for x in (w, e) for y in (s, n)])
    out, usados = np.full((H, W), np.nan, "float32"), []
    for x in range(int(min(xs)) // 5000 * 5000, int(max(xs)) + 1, 5000):
        for y in range(int(min(ys)) // 5000 * 5000, int(max(ys)) + 1, 5000):
            q = tesela_bng(x, y)
            url = f"https://environment.data.gov.uk/tiles/collections/survey/lidar_composite_dtm/2022/1/{q}"
            print("   " + url, flush=True)
            z = descarga(url, f"dtm-raw-defra-{q}.zip", lambda r: r[:2] == b"PK")
            tif = next(k for k in zipfile.ZipFile(z).namelist() if k.lower().endswith(".tif"))
            a = a_rejilla(f"/vsizip/{os.path.abspath(z).replace(os.sep, '/')}/{tif}", tr, W, H)
            out = np.where(np.isnan(out), a, out)
            usados.append(f"EA LIDAR Composite DTM 2022, 1 m, tesela {q}")
    return out, usados


def gsi(cid, bbox, tr, W, H):
    """Teselas PNG de elevación del GSI (z15, DEM5A y, donde falta, DEM5B) en un mosaico Web Mercator."""
    import rasterio
    from rasterio.io import MemoryFile
    from rasterio.transform import from_origin
    from PIL import Image
    z = 15
    w, s, e, n = bbox
    def txy(lon, lat):
        k = 2 ** z
        return (lon + 180) / 360 * k, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k
    xa, ya = txy(w, n)
    xb, yb = txy(e, s)
    tx0, tx1, ty0, ty1 = int(xa), int(xb), int(ya), int(yb)
    nx, ny = tx1 - tx0 + 1, ty1 - ty0 + 1
    mos = np.full((ny * 256, nx * 256), np.nan, dtype="float32")
    usados = set()
    for capa in ("dem5a_png", "dem5b_png"):
        for ty in range(ty0, ty1 + 1):
            for tx in range(tx0, tx1 + 1):
                blk = mos[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256]
                if not np.isnan(blk).any():
                    continue
                try:
                    path = descarga(f"https://cyberjapandata.gsi.go.jp/xyz/{capa}/{z}/{tx}/{ty}.png", f"gsi-{capa}-{z}-{tx}-{ty}.png")
                except urllib.error.HTTPError as exc:
                    if exc.code == 404:
                        continue
                    raise
                a = np.asarray(Image.open(path).convert("RGB")).astype(np.int64)
                v = a[:, :, 0] * 65536 + a[:, :, 1] * 256 + a[:, :, 2]
                h = np.where(v >= 2 ** 23, v - 2 ** 24, v).astype("float64") * 0.01
                h[v == 2 ** 23] = np.nan
                hueco = np.isnan(blk) & ~np.isnan(h)
                if hueco.any():
                    blk[hueco] = h[hueco]
                    usados.add(capa)
    R = 20037508.342789244
    res = 2 * R / (256 * 2 ** z)
    trm = from_origin(-R + tx0 * 256 * res, R - ty0 * 256 * res, res, res)
    with MemoryFile() as mf:
        with mf.open(driver="GTiff", width=mos.shape[1], height=mos.shape[0], count=1, dtype="float32",
                     crs="EPSG:3857", transform=trm, nodata=np.nan) as ds:
            ds.write(mos, 1)
        out = a_rejilla(mf.name, tr, W, H)
    return out, [f"GSI teselas {', '.join(sorted(usados))} z{z}, x {tx0}-{tx1}, y {ty0}-{ty1}"]


def nrcan(cid, bbox, tr, W, H):
    w, s, e, n = bbox
    q = urllib.parse.urlencode({"collections": "hrdem-mosaic-1m", "bbox": f"{w:.6f},{s:.6f},{e:.6f},{n:.6f}", "limit": "50"})
    lista = descarga("https://datacube.services.geo.ca/stac/api/search?" + q, f"dtm-raw-{cid}-nrcan.json",
                     tipo_ok=lambda raw: raw[:1] == b"{")
    feats = json.load(open(lista, encoding="utf8"))["features"]
    feats.sort(key=lambda f: (f["properties"].get("datetime") or "", f["id"]), reverse=True)
    out = np.full((H, W), np.nan, dtype="float32")
    usados = []
    for f in feats:
        if not np.isnan(out).any():
            break
        href = f["assets"]["dtm"]["href"]
        print(f"   {f['id']} {href}", flush=True)
        a = a_rejilla("/vsicurl/" + href, tr, W, H)
        hueco = np.isnan(out) & ~np.isnan(a)
        if hueco.any():
            out[hueco] = a[hueco]
            usados.append(f"{f['id']} ({f['properties'].get('datetime')}) {href}")
    return out, usados


BEV_FECHAS = ("20250915", "20240915", "20230915", "20220915", "20210401", "20190915")


def bev(cid, bbox, tr, W, H):
    """Teselas COG de 50 km en EPSG:3035 (nombre: esquina inferior izquierda), la de fecha de corte más reciente."""
    import rasterio
    from pyproj import Transformer
    t = Transformer.from_crs("EPSG:4326", "EPSG:3035", always_xy=True)
    w, s, e, n = bbox
    xs, ys = zip(*[t.transform(x, y) for x in (w, e) for y in (s, n)])
    out = np.full((H, W), np.nan, dtype="float32")
    usados = []
    for N_ in range(int(min(ys) // 50000) * 50000, int(max(ys) // 50000) * 50000 + 1, 50000):
        for E_ in range(int(min(xs) // 50000) * 50000, int(max(xs) // 50000) * 50000 + 1, 50000):
            for fecha in BEV_FECHAS:
                url = f"https://data.bev.gv.at/download/ALS/DTM/{fecha}/ALS_DTM_CRS3035RES50000mN{N_}E{E_}.tif"
                try:
                    a = a_rejilla("/vsicurl/" + url, tr, W, H)
                except rasterio.errors.RasterioIOError:
                    continue
                print(f"   {url}", flush=True)
                hueco = np.isnan(out) & ~np.isnan(a)
                out[hueco] = a[hueco]
                usados.append(url)
                break
    return out, usados


def tinitaly(cid, bbox, tr, W, H):
    """Teselas zip de 50 km (UTM 32 «w» o UTM 33 «e»; nombre: norte y este de la esquina inferior izquierda en km/10)."""
    from pyproj import Transformer
    w, s, e, n = bbox
    lon_c = (w + e) / 2
    zona, pre = (32632, "w") if lon_c < 12 else (32633, "e")
    t = Transformer.from_crs("EPSG:4326", f"EPSG:{zona}", always_xy=True)
    xs, ys = zip(*[t.transform(x, y) for x in (w, e) for y in (s, n)])
    out = np.full((H, W), np.nan, dtype="float32")
    usados = []
    for N_ in range(int(min(ys) // 50000) * 50000, int(max(ys) // 50000) * 50000 + 1, 50000):
        for E_ in range(int(min(xs) // 50000) * 50000, int(max(xs) // 50000) * 50000 + 1, 50000):
            nom = f"{pre}{N_ // 10000:03d}{E_ // 10000:02d}_s10"
            url = f"https://tinitaly.pi.ingv.it/data_1.1/{nom}/{nom}.zip"
            print(f"   {url}", flush=True)
            z = descarga(url, f"tinitaly-{nom}.zip", tipo_ok=lambda raw: raw[:2] == b"PK")
            a = a_rejilla(f"/vsizip/{z}/{nom}/{nom}.tif", tr, W, H)
            hueco = np.isnan(out) & ~np.isnan(a)
            out[hueco] = a[hueco]
            usados.append(url)
    return out, usados


def ign(cid, bbox, tr, W, H):
    """RGE ALTI por WMS-R en flotantes de 32 bits, directamente en la rejilla de destino (trozos de 2.000 px)."""
    out = np.full((H, W), np.nan, dtype="float32")
    dlon, dlat = tr.a, -tr.e
    w0, n0 = tr.c, tr.f
    B = 2000
    for j0 in range(0, H, B):
        for i0 in range(0, W, B):
            wi, hj = min(B, W - i0), min(B, H - j0)
            lon0, lon1 = w0 + i0 * dlon, w0 + (i0 + wi) * dlon
            lat1, lat0 = n0 - j0 * dlat, n0 - (j0 + hj) * dlat
            url = ("https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
                   "&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326"
                   f"&BBOX={lat0:.7f},{lon0:.7f},{lat1:.7f},{lon1:.7f}&WIDTH={wi}&HEIGHT={hj}&FORMAT=image/x-bil;bits=32")
            path = descarga(url, f"dtm-raw-{cid}-ign-{j0}-{i0}.bil", tipo_ok=lambda raw, n_=wi * hj * 4: len(raw) == n_)
            a = np.fromfile(path, "<f4").reshape(hj, wi).astype("float32")
            # El servidor remuestrea mezclando la costa con el nodata del mar (-99999): fuera también sus vecinos.
            malo = (a < -1000) | (a > 9000)
            borde = malo.copy()
            borde[1:] |= malo[:-1]; borde[:-1] |= malo[1:]
            borde[:, 1:] |= malo[:, :-1]; borde[:, :-1] |= malo[:, 1:]
            a[borde | (a < -5)] = np.nan
            out[j0:j0 + hj, i0:i0 + wi] = a
    # RGE ALTI rellena cada lámina de agua (mar, puertos) con una cota fija, por encima de 0 en algunos puertos
    # (Port Hercule, 1,20 m): esas superficies planas quedan sin dato y relieve/entorno usan ahí terrarium (agua)
    cm = np.round(out * 100)
    ok = ~np.isnan(cm) & (cm < 300)
    vals, cnt = np.unique(cm[ok], return_counts=True)
    for v in vals[cnt > 5000]:
        out[cm == v] = np.nan
    return out, ["Géoplateforme WMS-R, ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES (RGE ALTI)"]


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


def ept(cid, bbox, tr, W, H):
    """Nube de puntos de "alturas" en fuentes.json, rasterizada en su CRS y llevada a la rejilla de destino."""
    from pyproj import Transformer
    aqui = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reconstruccion")
    sys.path.insert(0, aqui)
    from alturas import rejilla_ept
    f = json.load(open(os.path.join(aqui, "fuentes.json"), encoding="utf8"))[cid]["alturas"]
    w, s, e, n = bbox
    t = Transformer.from_crs("EPSG:4326", f["crs"], always_xy=True)
    xs, ys = zip(*[t.transform(x, y) for x in (w, e) for y in (s, n)])
    caja_m = (math.floor(min(xs)) - 10, math.ceil(max(xs)) + 10, math.floor(min(ys)) - 10, math.ceil(max(ys)) + 10)
    # la caja va en el nombre: si cambia el trazado o el margen, no se reutiliza el recorte viejo
    raw_path = os.path.join(CACHE, f"dtm-raw-{cid}-ept-{'-'.join(map(str, caja_m))}.tif")
    if not os.path.exists(raw_path):
        print(f"   {f['ept']}ept.json, x {caja_m[0]}-{caja_m[1]}, y {caja_m[2]}-{caja_m[3]} ({f['crs']})", flush=True)
        rejilla_ept(f, caja_m, raw_path + ".part", RELLENO_EPT_M)
        os.replace(raw_path + ".part", raw_path)
    return a_rejilla(raw_path, tr, W, H), [
        f"{f['ept']}ept.json, clases {', '.join(map(str, f['clases']))}, {f['crs']} x {caja_m[0]}-{caja_m[1]}, "
        f"y {caja_m[2]}-{caja_m[3]}, huecos rellenos hasta {RELLENO_EPT_M} m"
    ]


def nodos(cid):
    """Sin recorte del modelo: solo se pide la cota de cada nodo de la rejilla de entorno que ya tiene el
    juego, con «identify», de 300 en 300 y en serie (18 consultas). No sale un ráster, sino dtm-<id>-malla.json, que
    lee entorno.py. Lo que ya está en la caché no se vuelve a pedir."""
    from pyproj import Transformer
    env = json.load(open(os.path.join(ROOT, "..", "..", "public", "assets", "env-tracks", cid + ".json"), encoding="utf8"))
    malla = {k: env[k] for k in ("n", "x0", "y0", "paso")}
    tipo = FUENTES[cid]
    epsg = EPSG_NODOS[tipo]
    out = os.path.join(CACHE, f"dtm-{cid}-malla.json")
    if os.path.exists(out) and {k: v for k, v in json.load(open(out, encoding="utf8")).items() if k in malla} == malla:
        print(f"{cid:12s} {tipo:5s} ya está en la caché: {out}", flush=True)
        return
    url = json.load(open(os.path.join(ROOT, "..", "..", "scripts", "reconstruccion", "fuentes.json"),
                         encoding="utf8"))[cid]["suelo"]["identify"]
    _, to_map, lat0, lon0, mlat, mlon = georef(cid)
    m = to_map(np.array([[env["x0"] + i * env["paso"], env["y0"] + j * env["paso"]]
                         for j in range(env["n"]) for i in range(env["n"])]))
    t = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True)
    p = np.column_stack(t.transform(lon0 + m[:, 0] / mlon, lat0 + m[:, 1] / mlat)).round(7 if epsg == 4283 else 2)
    h = []
    for i in range(0, len(p), 300):
        q = p[i:i + 300]
        margen = 0.0005 if epsg == 4283 else 50  # unos 50 m, en grados o en metros
        caja_q = ",".join(map(str, (*(q.min(0) - margen), *(q.max(0) + margen))))
        datos = urllib.parse.urlencode(dict(
            f="json", geometry=json.dumps(dict(points=q.tolist(), spatialReference=dict(wkid=epsg))),
            geometryType="esriGeometryMultipoint", sr=epsg, layers="all", tolerance=0, mapExtent=caja_q,
            imageDisplay="400,400,96", returnGeometry="false")).encode()
        r = json.loads(urllib.request.urlopen(urllib.request.Request(url, datos, UA), timeout=90).read())["results"]
        if len(r) != len(q):
            raise SystemExit(f"El servicio de alturas devuelve {len(r)} cotas para {len(q)} puntos")
        for k in r:  # responde en el mismo orden
            v = k["attributes"]["Stretch.Pixel Value"]
            h.append(None if v == "NoData" else round(float(v), 2))
        time.sleep(1)
    json.dump(dict(INFO[tipo], **malla, h=h), open(out, "w", encoding="utf8"), ensure_ascii=False)
    print(f"{cid:12s} {tipo:5s} {len(h)} nodos, con dato {sum(v is not None for v in h)} -> {out}", flush=True)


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
        if tipo in EPSG_NODOS:
            nodos(cid)
            continue
        bbox = caja(cid)
        tr, W, H = rejilla(bbox)
        fn = {"rlp": rlp, "ahn": ahn, "3dep": usgs_3dep, "cnig": cnig, "defra": defra, "gsi": gsi, "nrcan": nrcan,
              "bev": bev, "tinitaly": tinitaly, "ign": ign, "ept": ept}[tipo]
        a, usados = fn(cid, bbox, tr, W, H)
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
