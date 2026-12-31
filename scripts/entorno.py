#!/usr/bin/env python3
"""Altitud real y máscaras de agua (mar, lagos, ríos y embalses) de los 24 circuitos.

  python3 scripts/entorno.py [carpeta-de-caché] [id ... | --todos] [--semiurbano] [--sin-agua] [--edificios]
  python3 scripts/entorno.py [carpeta-de-caché] id ... --solo-edificios
  python3 scripts/entorno.py [carpeta-de-caché] id ... --solo-relieve

Si en la caché hay un DTM del circuito (dtm-<id>.tif o, en Spa y Melbourne, dtm-<id>-malla.json, de scripts/dtm.py), la altitud sale de él y, donde no
tiene dato, de terrarium; el JSON lleva entonces "suelo": "dtm". --solo-relieve recalcula solo "h" (y
"aguaNivel" si hay agua) con ese DTM, sin tocar el resto de claves.

Sitúa el trazado del juego sobre el mapa igual que scripts/relieve.py y lee en una rejilla
de N × N puntos (en coordenadas del juego, centrada en el circuito) la altitud de las teselas
«terrarium» de Mapzen/AWS Terrain Tiles. En los circuitos con agua interior por encima de 0 m
(Melbourne, Montreal, Interlagos, Miami, Shanghái) o costa/marina estrecha (Yas Marina,
Zandvoort) descarga también los polígonos de agua de OpenStreetMap (Overpass) para construir
una máscara compacta en base64 ("agua") junto a su cota ("aguaNivel").

Escribe el resultado en public/assets/env-tracks/<id>.json (cargado bajo demanda en el 3D)
con "tipo": "urbano" | "semiurbano" | "circuito", "x0", "y0", "paso", "n", "h" y, si hay agua
explícita, "aguaNivel" y "agua". Con --edificios (o --solo-edificios, que solo añade esa clave al JSON que ya
existe) descarga los edificios de Overture Maps del radio urbano con el CLI `overturemaps` y los guarda como cajas
orientadas "edificios": [[x, y, ancho, fondo, alto, ángulo]] en coordenadas del juego. La simulación no lee este archivo: solo usa "urbano" en el
JSON del circuito.
"""
import base64, json, math, os, re, sys, time, urllib.parse, urllib.request, xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

# las funciones de scripts/relieve.py (todo menos su bucle final)
lib_path = os.path.join(os.path.dirname(__file__), "relieve.py")
src = open(lib_path, encoding="utf8").read()
lib = src[: src.index("for cid, (bac, tum, sentido_real, lado) in CIRCUITS.items():")]
g = {"__file__": lib_path}
exec(compile(lib, lib_path, "exec"), g)
ROOT, CACHE, fetch, resample, fit, elevation, CIRCUITS = (
    g["ROOT"], g["CACHE"], g["fetch"], g["resample"], g["fit"], g["elevation"], g["CIRCUITS"]
)
usar_dtm, dtm_at = g["usar_dtm"], g["dtm_at"]
TERRARIUM = "Mapzen/AWS Terrain Tiles (terrarium, z14)"
ENV_DIR = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "assets", "env-tracks")

N = 72
SEA = {"baku": -27.0}
URBANOS = {"monaco", "singapur", "baku", "lasvegas", "jeddah"}
SEMIURBANOS = {"melbourne", "montreal", "miami", "madrid"}
# Circuitos con lagos/ríos interiores o marinas que conviene extraer de OSM
OSM_WATER = {"melbourne", "montreal", "interlagos", "yasmarina"}
# Circuitos cuya costa de mar a 0 m también entra en la máscara de agua (excluye pólderes bajo 0 m)
SEA_BORDER_ONLY = {"zandvoort"}
SEA_ALL = {"melbourne"}
# En estos circuitos se descarga la geometría completa (sin recortar) para que embalses grandes rellenen bien la esquina
OSM_FULL_GEOM = {"interlagos", "melbourne", "yasmarina"}
OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]


def fetch_overpass(cid, s, w, n, e):
    """Descarga y cachea polígonos de agua de OSM en la caja (s, w, n, e)."""
    path = os.path.join(CACHE, f"water-{cid}.json")
    if os.path.exists(path):
        return json.load(open(path, encoding="utf8"))
    out_clause = "out geom;" if cid in OSM_FULL_GEOM else f"out geom({s:.5f},{w:.5f},{n:.5f},{e:.5f});"
    if cid in ("miami", "shanghai"):
        body_q = f'way["natural"="water"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});way["waterway"="riverbank"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
    else:
        body_q = (
            f'way["natural"="water"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
            f'relation["natural"="water"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
            f'way["waterway"="riverbank"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
            f'relation["waterway"="riverbank"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
            f'way["landuse"="reservoir"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
            f'relation["landuse"="reservoir"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
        )
    q = f"[out:json][timeout:30];({body_q});{out_clause}"
    data = urllib.parse.urlencode({"data": q}).encode("utf8")
    last_err = None
    for attempt in range(4):
        url = OVERPASS_URLS[attempt % len(OVERPASS_URLS)]
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": "muro-de-boxes/1.0"})
            with urllib.request.urlopen(req, timeout=35) as r:
                body = r.read()
            parsed = json.loads(body.decode("utf8"))
            with open(path, "wb") as f:
                f.write(body)
            return parsed
        except Exception as exc:
            last_err = exc
            print(f"   reintento Overpass ({cid}, {attempt + 1}): {exc}", flush=True)
            time.sleep(3 * (attempt + 1))
    raise last_err


def stitch_rings(segments):
    """Une segmentos abiertos de un multipolígono OSM en anillos cerrados."""
    unused = [list(seg) for seg in segments if len(seg) >= 2]
    rings = []
    while unused:
        ring = unused.pop(0)
        changed = True
        while changed and len(ring) >= 2:
            changed = False
            if math.hypot(ring[0][0] - ring[-1][0], ring[0][1] - ring[-1][1]) < 1e-5:
                break
            for idx, seg in enumerate(unused):
                if math.hypot(ring[-1][0] - seg[0][0], ring[-1][1] - seg[0][1]) < 1e-5:
                    ring.extend(seg[1:])
                    unused.pop(idx)
                    changed = True
                    break
                if math.hypot(ring[-1][0] - seg[-1][0], ring[-1][1] - seg[-1][1]) < 1e-5:
                    ring.extend(reversed(seg[:-1]))
                    unused.pop(idx)
                    changed = True
                    break
        if len(ring) >= 3:
            rings.append(ring)
    return rings


def fit_inverse(pts, geo):
    """Ajuste directo e inverso (mapa -> coordenadas del juego) sobre bacinger/f1-circuits."""
    p, _ = resample(pts, 360)
    q, _ = resample(geo, 360)
    rms, scale, rot, mirror, rev, to_map = fit(p, q)
    # recuperar transformación lineal afín exacta desde 3 puntos no colineales
    ref = np.array([[0.0, 0.0], [1000.0, 0.0], [0.0, 1000.0]])
    mapped = to_map(ref)
    A = np.column_stack([(mapped[1] - mapped[0]) / 1000.0, (mapped[2] - mapped[0]) / 1000.0])
    Ainv = np.linalg.inv(A)
    b0 = mapped[0]

    def from_map(xy):
        arr = np.asarray(xy, float)
        return (arr - b0) @ Ainv.T

    return rms, to_map, from_map


def rasterize_water(cid, osm_data, lat0, lon0, mlat, mlon, from_map, x0, y0, paso):
    """Rasteriza polígonos de agua OSM a una rejilla booleana N × N (sobrerresolución 4×)."""
    SS = 4
    W = N * SS
    img = Image.new("L", (W, W), 0)
    draw = ImageDraw.Draw(img)

    def to_px(coords):
        arr = np.asarray(coords, float)
        mxy = np.column_stack([(arr[:, 1] - lon0) * mlon, (arr[:, 0] - lat0) * mlat])
        gxy = from_map(mxy)
        px = ((gxy[:, 0] - x0) / paso + 0.5) * SS
        py = ((gxy[:, 1] - y0) / paso + 0.5) * SS
        return [(float(a), float(b)) for a, b in zip(px, py)]

    outers, inners = [], []
    for el in osm_data.get("elements", []):
        et = el.get("type")
        if et == "way" and el.get("geometry"):
            pts = [(pt["lat"], pt["lon"]) for pt in el["geometry"] if pt is not None]
            if len(pts) >= 3:
                outers.append(pts)
        elif et == "relation" and el.get("members"):
            o_segs, i_segs = [], []
            for mem in el["members"]:
                if mem.get("type") != "way" or not mem.get("geometry"):
                    continue
                seg = [(pt["lat"], pt["lon"]) for pt in mem["geometry"] if pt is not None]
                if len(seg) < 2:
                    continue
                if mem.get("role") == "inner":
                    i_segs.append(seg)
                else:
                    o_segs.append(seg)
            outers.extend(stitch_rings(o_segs))
            inners.extend(stitch_rings(i_segs))

    # dibujar primero exteriores grandes y luego perforar islas interiores
    for ring in outers:
        poly = to_px(ring)
        if len(poly) >= 3:
            draw.polygon(poly, fill=255)
    for ring in inners:
        poly = to_px(ring)
        if len(poly) >= 3:
            draw.polygon(poly, fill=0)

    arr = np.asarray(img, float).reshape(N, SS, N, SS).mean(axis=(1, 3))
    return arr >= 96.0


def sea_connected_to_edge(h_grid, edges=("left", "right", "top", "bottom"), thr=0.2):
    """Flood-fill de celdas h <= thr conectadas a los bordes indicados (evita pólderes interiores)."""
    mask = np.zeros((N, N), dtype=bool)
    stack = []
    if "left" in edges:
        for j in range(N):
            if h_grid[j, 0] <= thr:
                stack.append((j, 0))
    if "right" in edges:
        for j in range(N):
            if h_grid[j, N - 1] <= thr:
                stack.append((j, N - 1))
    if "bottom" in edges:
        for i in range(N):
            if h_grid[0, i] <= thr:
                stack.append((0, i))
    if "top" in edges:
        for i in range(N):
            if h_grid[N - 1, i] <= thr:
                stack.append((N - 1, i))
    while stack:
        j, i = stack.pop()
        if mask[j, i]:
            continue
        mask[j, i] = True
        for dj, di in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nj, ni = j + dj, i + di
            if 0 <= nj < N and 0 <= ni < N and not mask[nj, ni] and h_grid[nj, ni] <= thr:
                stack.append((nj, ni))
    return mask


def clean_speckles(wm):
    """Elimina celdas de agua aisladas de 1 píxel (ruido de DEM en zonas llanas)."""
    pad = np.pad(wm.astype(int), 1, mode="edge")
    nb = (
        pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
        + pad[1:-1, :-2] + pad[1:-1, 2:]
        + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
    )
    return wm & (nb >= 2)


def pack_mask_b64(mask_flat):
    """Empaqueta N*N booleanos en una cadena base64 compacta (LSB primero por byte)."""
    nbytes = (len(mask_flat) + 7) // 8
    buf = bytearray(nbytes)
    for k, v in enumerate(mask_flat):
        if v:
            buf[k >> 3] |= 1 << (k & 7)
    return base64.b64encode(bytes(buf)).decode("ascii")


def unpack_mask_b64(txt, n):
    """Inverso de pack_mask_b64: n booleanos."""
    raw = base64.b64decode(txt)
    return np.array([(raw[k >> 3] >> (k & 7)) & 1 for k in range(n)], dtype=bool)


def nivel_agua(cid, h_grid, wm, pts, to_map, lat0, lon0, mlat, mlon):
    """Cota de la lámina de agua: mediana de sus celdas, 0 m si es mar y, si es interior, bajo la pista."""
    tr_samp, _ = resample(pts, 360)
    tr_m = to_map(tr_samp[::4])
    tr_h = np.array([elevation(lat0 + y / mlat, lon0 + x / mlon) for x, y in tr_m]) - SEA.get(cid, 0.0)
    med_w = float(np.median(h_grid[wm]))
    if med_w <= 1.0 and cid in (SEA_ALL | SEA_BORDER_ONLY | {"yasmarina"}):
        return 0
    return int(round(min(med_w, float(np.percentile(tr_h, 5)) - 2.0)))


def fuente_relieve(info, n_dtm, n_tot):
    """Texto de la fuente de la altitud: el DTM (y terrarium donde no llega) o solo terrarium."""
    if not info:
        return TERRARIUM
    if n_dtm >= n_tot:
        return f"{info['fuente']} ({info.get('licencia', '')})"
    return f"{info['fuente']} ({info.get('licencia', '')}) en el {n_dtm * 100 // n_tot} % de la rejilla y {TERRARIUM} en el resto"


def leer_malla(cid, x0, y0, paso, n):
    """Cotas del DTM medidas solo en los nodos de la rejilla (scripts/dtm.py), o None."""
    ruta = os.path.join(CACHE, f"dtm-{cid}-malla.json")
    if not os.path.exists(ruta):
        return None
    m = json.load(open(ruta, encoding="utf8"))
    if m["n"] != n or abs(m["x0"] - x0) > 0.5 or abs(m["y0"] - y0) > 0.5 or abs(m["paso"] - paso) > 0.01:
        raise SystemExit(f"{ruta} es de otra rejilla: bórralo y vuelve a pasar scripts/dtm.py")
    return m


def alturas_malla(malla, lats, lons):
    """Altitud de cada nodo y cuántos salen del DTM: con «malla» (leer_malla) mandan sus cotas.

    El LIDAR no da cota en las láminas de agua y ahí terrarium trae montículos de varios metros que levantan la
    orilla: un nodo de la malla sin dato nunca queda por encima del nodo medido más cercano."""
    medidas = malla["h"] if malla else [dtm_at(la, lo) for la, lo in zip(lats, lons)]
    h = np.array([v if malla and v is not None else elevation(la, lo) for v, la, lo in zip(medidas, lats, lons)], float)
    hay = np.array([v is not None for v in medidas])
    if malla and hay.any() and not hay.all():
        from scipy.ndimage import distance_transform_edt
        n = malla["n"]
        j, i = distance_transform_edt(~hay.reshape(n, n), return_distances=False, return_indices=True)
        h = np.where(hay, h, np.minimum(h, h.reshape(n, n)[j, i].ravel()))
    return h, int(hay.sum())


def fetch_osm_xml(cid, s, w, n, e):
    """Descarga y cachea el XML oficial de OpenStreetMap (/api/0.6/map) con recorte progresivo si una ciudad supera el límite de nodos."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"osm-{cid}.xml")
    if os.path.exists(path):
        return open(path, "rb").read()
    cs, cw = (s + n) * 0.5, (w + e) * 0.5
    hs, hw = (n - s) * 0.5, (e - w) * 0.5
    for scale in (1.0, 0.72, 0.52):
        url = f"https://api.openstreetmap.org/api/0.6/map?bbox={cw - hw * scale:.5f},{cs - hs * scale:.5f},{cw + hw * scale:.5f},{cs + hs * scale:.5f}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "muro-de-boxes/1.0"})
            raw = urllib.request.urlopen(req, timeout=45).read()
            open(path, "wb").write(raw)
            return raw
        except urllib.error.HTTPError as exc:
            if exc.code in (400, 509) and scale > 0.55:
                print(f"   bbox demasiado densa en {cid} (HTTP {exc.code}), recortando al {int(scale*72)}%...", flush=True)
                time.sleep(1.0)
                continue
            print(f"   aviso OSM {cid}: HTTP {exc.code}", flush=True)
            return None
        except Exception as exc:
            print(f"   aviso OSM {cid}: {exc}", flush=True)
            return None
    return None


def stitch_polylines(segs, tol=8.0):
    """Une tramos conectados de pit-lane (entrada + recta + salida) en polilíneas continuas."""
    unused = [list(seg) for seg in segs if len(seg) >= 2]
    chains = []
    while unused:
        chain = unused.pop(0)
        changed = True
        while changed:
            changed = False
            for idx, seg in enumerate(unused):
                d_ee = math.hypot(chain[-1][0] - seg[0][0], chain[-1][1] - seg[0][1])
                d_er = math.hypot(chain[-1][0] - seg[-1][0], chain[-1][1] - seg[-1][1])
                d_se = math.hypot(chain[0][0] - seg[-1][0], chain[0][1] - seg[-1][1])
                d_sr = math.hypot(chain[0][0] - seg[0][0], chain[0][1] - seg[0][1])
                best = min(d_ee, d_er, d_se, d_sr)
                if best > tol:
                    continue
                if best == d_ee:
                    chain.extend(seg[1:])
                elif best == d_er:
                    chain.extend(list(reversed(seg[:-1])))
                elif best == d_se:
                    chain = seg[:-1] + chain
                else:
                    chain = list(reversed(seg[1:])) + chain
                unused.pop(idx)
                changed = True
                break
        chains.append(np.asarray(chain, float))
    return chains


def extract_osm_circuit(cid, raw_xml, pts, pit_side, pit_ent, pit_sal, lat0, lon0, mlat, mlon, from_map, x0, y0, paso):
    """Extrae y valida de OSM XML: polilínea real de pit-lane, gradas reales y máscara de bosques."""
    if not raw_xml:
        return None, [], None, 0.0
    root = ET.fromstring(raw_xml)
    nodes = {}
    for nd in root.findall("node"):
        nodes[nd.attrib["id"]] = (float(nd.attrib["lat"]), float(nd.attrib["lon"]))

    way_nds = {}
    way_tags = {}
    for w in root.findall("way"):
        wid = w.attrib["id"]
        way_tags[wid] = {t.attrib["k"]: t.attrib["v"] for t in w.findall("tag")}
        way_nds[wid] = [nd.attrib["ref"] for nd in w.findall("nd") if nd.attrib["ref"] in nodes]

    def ll_to_game_arr(coords):
        arr = np.asarray(coords, float)
        mxy = np.column_stack([(arr[:, 1] - lon0) * mlon, (arr[:, 0] - lat0) * mlat])
        return from_map(mxy)

    S = np.zeros(len(pts))
    for i in range(1, len(pts)):
        S[i] = S[i - 1] + math.hypot(pts[i, 0] - pts[i - 1, 0], pts[i, 1] - pts[i - 1, 1])
    L = float(S[-1] + math.hypot(pts[0, 0] - pts[-1, 0], pts[0, 1] - pts[-1, 1]))

    def proj_pt(gx, gy):
        d2 = (pts[:, 0] - gx) ** 2 + (pts[:, 1] - gy) ** 2
        i = int(np.argmin(d2))
        p0, p1 = pts[i], pts[(i + 1) % len(pts)]
        tx, ty = p1[0] - p0[0], p1[1] - p0[1]
        tl = math.hypot(tx, ty) or 1.0
        tx /= tl; ty /= tl
        lat = (gx - p0[0]) * ty + (gy - p0[1]) * (-tx)
        return i, float(S[i]), float(lat), math.sqrt(float(d2[i]))

    # 1. Polilínea real del pit-lane (une segmentos conectados y valida lado, longitud y paso por meta)
    pit_segs = []
    for wid, tg in way_tags.items():
        if tg.get("area") == "yes" or tg.get("building"):
            continue
        name_l = (tg.get("name", "") + " " + tg.get("name:en", "") + " " + tg.get("description", "")).lower()
        is_pit = (
            tg.get("service") == "pit_lane"
            or tg.get("raceway") == "pit_lane"
            or ("pit" in name_l and tg.get("highway") in ("raceway", "service", "unclassified"))
            or ("boxen" in name_l and tg.get("highway") in ("raceway", "service"))
            or ("stand" in name_l and tg.get("highway") == "raceway")
        )
        if not is_pit or len(way_nds[wid]) < 2:
            continue
        gpts = ll_to_game_arr([nodes[r] for r in way_nds[wid]])
        pit_segs.append([(float(x), float(y)) for x, y in gpts])

    chains = stitch_polylines(pit_segs, tol=10.0)
    pit_out = None
    best_score = -1e9
    for ch in chains:
        if len(ch) < 4:
            continue
        # Descartar bucles cerrados
        if math.hypot(ch[0, 0] - ch[-1, 0], ch[0, 1] - ch[-1, 1]) < 40:
            continue
        segs = np.hypot(np.diff(ch[:, 0]), np.diff(ch[:, 1]))
        plen = float(segs.sum())
        if plen < 230 or plen > 1450:
            continue
        _, s0, _, d0 = proj_pt(ch[0, 0], ch[0, 1])
        _, s1, _, d1 = proj_pt(ch[-1, 0], ch[-1, 1])
        r0 = s0 - L if s0 > L * 0.5 else s0
        r1 = s1 - L if s1 > L * 0.5 else s1
        arr = ch
        if r0 > r1:
            arr = ch[::-1]
            r0, r1 = r1, r0
            d0, d1 = d1, d0
        # Debe empezar antes de meta y terminar después de meta, cerca de la pista en extremos
        if not (-1150 <= r0 <= -35 and 35 <= r1 <= 1050):
            continue
        if d0 > 26 or d1 > 26:
            continue
        # Verificar que el cuerpo del pit-lane está del mismo lado que boxes.lado y no se aleja demasiado
        projs = [proj_pt(p[0], p[1]) for p in arr]
        max_d = max(p[3] for p in projs)
        if max_d > 140:
            continue
        mid_lats = [p[2] for p in projs if p[3] > 6]
        if not mid_lats:
            continue
        med_lat = float(np.median(mid_lats))
        if med_lat * pit_side < 3.0:
            continue
        # Descartar puntos anómalos del pit-lane que crucen al lado contrario de la pista
        if min(p[2] * pit_side for p in projs) < -4.0:
            arr = np.array([p for p, pr in zip(arr, projs) if pr[2] * pit_side >= -3.0])
            if len(arr) < 4:
                continue
        score = plen - (d0 + d1) * 4.0
        if score > best_score:
            best_score = score
            pit_out = [[round(float(x), 1), round(float(y), 1)] for x, y in arr]

    # 2. Gradas reales (building=grandstand o leisure=bleachers), descartando solapes con boxes y estadios ajenos
    gradas = []
    palabras_ajenas = ("dugout", "berma", "jardines", "platea", "baseball", "football", "tennis")
    for wid, tg in way_tags.items():
        if tg.get("building") != "grandstand" and tg.get("leisure") != "bleachers":
            continue
        nombre_g = tg.get("name", "")
        if any(p in nombre_g.lower() for p in palabras_ajenas):
            continue
        nds = way_nds[wid]
        if len(nds) < 4:
            continue
        gpts = ll_to_game_arr([nodes[r] for r in nds])
        if len(gpts) >= 4 and np.allclose(gpts[0], gpts[-1]):
            gpts = gpts[:-1]
        if len(gpts) < 3:
            continue
        ctr = gpts.mean(axis=0)
        ti, s_tr, lat_tr, dist_tr = proj_pt(ctr[0], ctr[1])
        if dist_tr > 165 or dist_tr < 12:
            continue
        rel_s = s_tr - L if s_tr > L * 0.5 else s_tr
        # Evitar solapar con el edificio de boxes / paddock (del lado pit_side en la recta de boxes)
        if lat_tr * pit_side > 0 and (-pit_ent - 20 <= rel_s <= pit_sal + 20) and dist_tr < 85:
            continue
        rel = gpts - ctr
        cov = np.cov(rel.T)
        eigvals, eigvecs = np.linalg.eigh(cov)
        u = eigvecs[:, 1]
        v = np.array([-u[1], u[0]])
        proj_u = rel @ u
        proj_v = rel @ v
        glen = float(proj_u.max() - proj_u.min())
        gdep = float(proj_v.max() - proj_v.min())
        if glen < 18 or glen > 650 or gdep < 5 or gdep > 85:
            continue
        ctr = ctr + u * (0.5 * (proj_u.max() + proj_u.min())) + v * (0.5 * (proj_v.max() + proj_v.min()))
        # Recalcular el punto de pista más cercano tras centrar la grada para orientarla siempre hacia el asfalto
        ti, _, _, dist_tr = proj_pt(ctr[0], ctr[1])
        if dist_tr > 165:
            continue
        p0_t, p1_t = pts[ti], pts[(ti + 1) % len(pts)]
        ttx, tty = float(p1_t[0] - p0_t[0]), float(p1_t[1] - p0_t[1])
        ttl = math.hypot(ttx, tty) or 1.0
        ang_trk = math.degrees(math.acos(min(1.0, abs(float(u[0]) * (ttx / ttl) + float(u[1]) * (tty / ttl)))))
        if dist_tr > 125 and ang_trk > 50:
            continue
        if pit_out:
            min_dp = min(math.hypot(float(ctr[0]) - px, float(ctr[1]) - py) for px, py in pit_out)
            if min_dp < 16.0:
                continue
        to_track = pts[ti] - ctr
        if float(np.dot(v, to_track)) < 0:
            v = -v
            u = -u
        ang = math.atan2(float(u[1]), float(u[0]))
        gdep = min(gdep, max(16.0, glen * 0.32), 42.0)
        gradas.append([
            round(float(ctr[0]), 1),
            round(float(ctr[1]), 1),
            round(glen, 1),
            round(gdep, 1),
            round(ang, 4),
            nombre_g,
        ])

    # 3. Máscara real de bosques (natural=wood / landuse=forest en ways y relations)
    SS = 4
    W = N * SS
    img = Image.new("L", (W, W), 0)
    draw = ImageDraw.Draw(img)

    def poly_to_px(latlon_list):
        gxy = ll_to_game_arr(latlon_list)
        px = ((gxy[:, 0] - x0) / paso + 0.5) * SS
        py = ((gxy[:, 1] - y0) / paso + 0.5) * SS
        return [(float(a), float(b)) for a, b in zip(px, py)]

    outers, inners = [], []
    for wid, tg in way_tags.items():
        if tg.get("natural") == "wood" or tg.get("landuse") == "forest":
            nds = way_nds[wid]
            if len(nds) >= 3:
                outers.append([nodes[r] for r in nds])
    for rel_el in root.findall("relation"):
        tg = {t.attrib["k"]: t.attrib["v"] for t in rel_el.findall("tag")}
        if tg.get("natural") != "wood" and tg.get("landuse") != "forest":
            continue
        o_segs, i_segs = [], []
        for mem in rel_el.findall("member"):
            if mem.attrib.get("type") != "way":
                continue
            ref = mem.attrib.get("ref")
            if ref not in way_nds or len(way_nds[ref]) < 2:
                continue
            seg = [nodes[r] for r in way_nds[ref]]
            if mem.attrib.get("role") == "inner":
                i_segs.append(seg)
            else:
                o_segs.append(seg)
        outers.extend(stitch_rings(o_segs))
        inners.extend(stitch_rings(i_segs))

    for ring in outers:
        p = poly_to_px(ring)
        if len(p) >= 3:
            draw.polygon(p, fill=255)
    for ring in inners:
        p = poly_to_px(ring)
        if len(p) >= 3:
            draw.polygon(p, fill=0)

    fm = np.asarray(img, float).reshape(N, SS, N, SS).mean(axis=(1, 3)) >= 80.0
    f_pct = float(fm.mean() * 100.0)
    # Solo guardar máscara de bosque si cubre al menos 2 % del entorno (evita dejar desiertos o ciudades sin árboles por falta de etiqueta)
    forest_b64 = pack_mask_b64(fm.flatten()) if f_pct >= 2.0 else None
    return pit_out, gradas, forest_b64, f_pct


# ---- Edificios reales de Overture Maps (tema «buildings», tipo «building»)
# Versión fija para que la extracción sea reproducible: cambiarla mueve los edificios a propósito.
OVERTURE_RELEASE = "2026-11-18.0"
FUENTE_OVERTURE = f"edificios de Overture Maps Foundation (buildings {OVERTURE_RELEASE}, ODbL 1.0)"
EDIF_MAX = 2200
# Altura por defecto (mín., máx.) según la clase de Overture cuando no hay «height» ni «num_floors»
ALTURA_CLASE = {
    "house": (9, 12), "detached": (9, 12), "semidetached_house": (9, 12), "terrace": (9, 12),
    "residential": (9, 12), "bungalow": (9, 12), "apartments": (12, 20),
    "commercial": (18, 26), "office": (18, 26), "retail": (10, 16),
    "hotel": (24, 38),
    "garage": (3, 4), "garages": (3, 4), "shed": (3, 5), "hut": (3, 5),
    "industrial": (10, 14), "warehouse": (10, 14),
}
CLASES_FUERA = {"roof", "carport", "construction", "ruins", "bridge_structure"}


def fetch_overture(cid, s, w, n, e):
    """Descarga y cachea los edificios de Overture dentro de la caja (lon/lat) con el CLI oficial `overturemaps`."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"overture-{OVERTURE_RELEASE}-{cid}.geojson")
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    import subprocess
    tmp = path + ".part"
    cmd = [
        "overturemaps", "download", f"--bbox={w:.6f},{s:.6f},{e:.6f},{n:.6f}",
        "-f", "geojson", "--type=building", "-r", OVERTURE_RELEASE, "-o", tmp,
    ]
    print("   " + " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True)
    os.replace(tmp, path)
    st = tmp + ".state"
    if os.path.exists(st):
        os.remove(st)
    return path


def gers_id(feature):
    """Id GERS del edificio: en el GeoJSON del CLI va en la raíz de la «feature», no en «properties»."""
    return str(feature.get("id") or (feature.get("properties") or {}).get("id") or "")


def hash01(txt):
    """Número estable en [0, 1) a partir de un texto (el id GERS de Overture): misma entrada, mismo resultado."""
    import zlib
    return (zlib.crc32(txt.encode("utf8")) & 0xFFFFFFFF) / 4294967296.0


def altura_edificio(props, gid):
    """Altura en metros: «height» medida, si no «num_floors» × 3,3 m, si no la de su clase con variación estable."""
    hgt = props.get("height")
    if hgt is not None and float(hgt) > 2:
        return float(hgt)
    nf = props.get("num_floors")
    if nf is not None and float(nf) > 0:
        return float(nf) * 3.3
    lo, hi = ALTURA_CLASE.get(props.get("class") or "", (12, 12))
    var = hash01(gid)
    if lo == hi:
        return lo * (0.85 + 0.3 * var)
    return lo + (hi - lo) * var


def extract_overture_buildings(cid, geojson_path, pts, pit_side, pit_ent, pit_sal, gradas, lat0, lon0, mlat, mlon, from_map, E):
    """Edificios de Overture -> cajas orientadas por PCA en coordenadas del juego: [[x, y, w, d, h, ang]].

    Mismo esquema que las gradas de OSM: huella exterior proyectada con from_map, ejes propios de la covarianza y
    centro en el del rectángulo orientado. Descarta huellas diminutas o gigantes, las que se salen del radio visual,
    las que pisan la pista, la zona de boxes o una grada real, y se queda con las EDIF_MAX más cercanas a la pista."""
    gj = json.load(open(geojson_path, encoding="utf8"))
    lo, hi = pts.min(0), pts.max(0)
    c = (lo + hi) / 2
    ext = E * 0.72 + 260
    # pista densa (cada ~2 m) para la distancia, y la original para la abscisa s / el lado (boxes), como proj_pt
    dense, _ = resample(pts, max(360, int(len(pts) * 4)))
    S = np.zeros(len(pts))
    for i in range(1, len(pts)):
        S[i] = S[i - 1] + math.hypot(pts[i, 0] - pts[i - 1, 0], pts[i, 1] - pts[i - 1, 1])
    L = float(S[-1] + math.hypot(pts[0, 0] - pts[-1, 0], pts[0, 1] - pts[-1, 1]))
    gclear = [(g[0], g[1], max(g[2], g[3]) * 0.52 + 12) for g in (gradas or [])]

    out, n_in = [], 0
    motivos = {}

    def fuera(m):
        motivos[m] = motivos.get(m, 0) + 1

    for f in gj.get("features", []):
        geom, props = f.get("geometry") or {}, f.get("properties") or {}
        gid = gers_id(f)
        if props.get("is_underground"):
            fuera("subterráneo"); continue
        if (props.get("class") or "") in CLASES_FUERA:
            fuera("clase"); continue
        if geom.get("type") == "Polygon":
            ring = geom["coordinates"][0]
        elif geom.get("type") == "MultiPolygon":
            # el polígono con más vértices exteriores (casi siempre el mayor)
            ring = max((p[0] for p in geom["coordinates"]), key=len)
        else:
            fuera("geometría"); continue
        n_in += 1
        arr = np.asarray(ring, float)[:, :2]
        if len(arr) >= 4 and np.allclose(arr[0], arr[-1]):
            arr = arr[:-1]
        if len(arr) < 3:
            fuera("geometría"); continue
        mxy = np.column_stack([(arr[:, 0] - lon0) * mlon, (arr[:, 1] - lat0) * mlat])
        gpts = from_map(mxy)
        ctr = gpts.mean(axis=0)
        rel = gpts - ctr
        eigvals, eigvecs = np.linalg.eigh(np.cov(rel.T))
        u = eigvecs[:, 1]
        # signo canónico del eje (eigh puede devolver u o -u): la caja es la misma, el ángulo queda en (-90°, 90°]
        if u[0] < -1e-12 or (abs(u[0]) <= 1e-12 and u[1] < 0):
            u = -u
        v = np.array([-u[1], u[0]])
        pu, pv = rel @ u, rel @ v
        w, d = float(pu.max() - pu.min()), float(pv.max() - pv.min())
        if w < 5 or d < 5:
            fuera("pequeño"); continue
        if w > 180 or d > 180:
            fuera("gigante"); continue
        ctr = ctr + u * (0.5 * (pu.max() + pu.min())) + v * (0.5 * (pv.max() + pv.min()))
        if abs(ctr[0] - c[0]) > ext or abs(ctr[1] - c[1]) > ext:
            fuera("lejos"); continue
        rad = 0.5 * math.hypot(w, d)
        dist_tr = float(np.sqrt(((dense - ctr) ** 2).sum(1).min()))
        if dist_tr < max(16.0, rad + 12):
            fuera("pista"); continue
        # boxes: del lado de pit_side, entre la entrada y la salida del pit-lane (con 25 m de margen)
        i = int(np.argmin(((pts - ctr) ** 2).sum(1)))
        p0, p1 = pts[i], pts[(i + 1) % len(pts)]
        tx, ty = p1[0] - p0[0], p1[1] - p0[1]
        tl = math.hypot(tx, ty) or 1.0
        lat = ((ctr[0] - p0[0]) * ty - (ctr[1] - p0[1]) * tx) / tl
        s_tr = float(S[i])
        rel_s = s_tr - L if s_tr > L * 0.5 else s_tr
        if lat * pit_side > 0 and (-pit_ent - 25 <= rel_s <= pit_sal + 25) and dist_tr < 100 + rad:
            fuera("boxes"); continue
        if any((ctr[0] - gx) ** 2 + (ctr[1] - gy) ** 2 < (gr + rad) ** 2 for gx, gy, gr in gclear):
            fuera("grada"); continue
        h = min(max(altura_edificio(props, gid), 3.0), 320.0)
        ang = math.atan2(float(u[1]), float(u[0]))
        out.append((dist_tr, gid, [
            round(float(ctr[0]), 1), round(float(ctr[1]), 1), round(w, 1), round(d, 1), round(h, 1), round(ang, 3),
        ]))
    # los más cercanos a la pista primero (desempate estable por id GERS)
    out.sort(key=lambda t: (round(t[0], 3), t[1]))
    if len(out) > EDIF_MAX:
        motivos["tope"] = len(out) - EDIF_MAX
    eds = [b for _, _, b in out[:EDIF_MAX]]
    # fuentes de los registros conservados (para la atribución)
    ids = {i for _, i, _ in out[:EDIF_MAX]}
    fuentes = {}
    for f in gj.get("features", []):
        props = f.get("properties") or {}
        if gers_id(f) in ids:
            for s in props.get("sources") or []:
                k = f"{s.get('dataset')} ({s.get('license')})"
                fuentes[k] = fuentes.get(k, 0) + 1
    return eds, n_in, motivos, fuentes


def overture_bbox(pts, to_map, lat0, lon0, mlat, mlon):
    """Caja lon/lat que cubre el radio urbano del juego (E · 0,72 + 280 m alrededor del centro del trazado)."""
    lo, hi = pts.min(0), pts.max(0)
    c, E = (lo + hi) / 2, float((hi - lo).max())
    ext = E * 0.72 + 280
    corners = np.array([[c[0] + sx * ext, c[1] + sy * ext] for sx in (-1, 1) for sy in (-1, 1)])
    m = to_map(corners)
    la, lo_ = lat0 + m[:, 1] / mlat, lon0 + m[:, 0] / mlon
    return float(la.min()), float(lo_.min()), float(la.max()), float(lo_.max()), E


def anade_edificios(cid, val, pts, to_map, from_map, lat0, lon0, mlat, mlon, pit_side, pit_ent, pit_sal):
    """Añade «edificios» (y su fuente) a un JSON de entorno ya cargado, sin tocar el resto de claves."""
    s, w, n, e, E = overture_bbox(pts, to_map, lat0, lon0, mlat, mlon)
    gpath = fetch_overture(cid, s, w, n, e)
    eds, n_in, motivos, fuentes = extract_overture_buildings(
        cid, gpath, pts, pit_side, pit_ent, pit_sal, val.get("gradas"), lat0, lon0, mlat, mlon, from_map, E
    )
    val.pop("edificios", None)
    if eds:
        val["edificios"] = eds
        if "Overture Maps" not in val.get("fuente", ""):
            val["fuente"] = val.get("fuente", "") + " + " + FUENTE_OVERTURE
    hs = np.array([b[4] for b in eds]) if eds else np.zeros(1)
    print(f"   Overture {cid}: {n_in} huellas -> {len(eds)} cajas; descartes {motivos}", flush=True)
    if eds:
        q = np.percentile(hs, [10, 50, 90])
        bins = [0, 8, 12, 20, 30, 50, 80, 1e9]
        hist = np.histogram(hs, bins=bins)[0]
        rang = ", ".join(f"{int(bins[k])}-{int(bins[k + 1]) if bins[k + 1] < 1e8 else '+'} m: {hist[k]}" for k in range(len(hist)))
        print(f"   alturas p10/p50/p90 {q[0]:.1f}/{q[1]:.1f}/{q[2]:.1f} m, máx {hs.max():.1f} m; {rang}", flush=True)
        print(f"   fuentes: {fuentes}", flush=True)
    return eds


def main():
    raw_args = sys.argv[2:]
    all_flag = "--todos" in raw_args
    no_water = "--sin-agua" in raw_args
    force_semi = "--semiurbano" in raw_args
    osm_real = "--osm-real" in raw_args
    solo_osm = "--solo-osm" in raw_args
    # --solo-edificios: solo añade «edificios» de Overture al JSON existente (no recalcula h, agua, gradas, bosque ni pit)
    # --edificios: en la regeneración completa, añade también «edificios»
    solo_edif = "--solo-edificios" in raw_args
    # --solo-relieve: recalcula solo «h» (y «aguaNivel» si hay agua) con el DTM de scripts/dtm.py; el resto no cambia
    solo_rel = "--solo-relieve" in raw_args
    con_edif = "--edificios" in raw_args or solo_edif
    if solo_osm:
        osm_real = True
    cids = [a for a in raw_args if not a.startswith("--")]
    if all_flag:
        cids = list(CIRCUITS.keys())
    elif not cids:
        cids = ["monaco", "singapur", "baku", "lasvegas"]

    os.makedirs(ENV_DIR, exist_ok=True)
    for cid in cids:
        bac = CIRCUITS[cid][0]
        path = os.path.join(ROOT, cid + ".json")
        d = json.load(open(path, encoding="utf8"))
        pts = np.asarray(d["puntos"], float)[:, :2] * d.get("escala", 1)
        if bac.startswith("osm-"):
            way_id = bac.split("-", 1)[1]
            osm_root = ET.parse(os.path.join(CACHE, f"osm-{way_id}.xml")).getroot()
            osm_nodes = {nd.attrib["id"]: (float(nd.attrib["lon"]), float(nd.attrib["lat"])) for nd in osm_root.findall("node")}
            osm_w = next(w for w in osm_root.findall("way") if w.attrib["id"] == way_id)
            ll = np.asarray([osm_nodes[nd.attrib["ref"]] for nd in osm_w.findall("nd")][:-1], float)
        else:
            gj = json.load(
                open(fetch(f"https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/{bac}.geojson", bac + ".geojson"))
            )
            ll = np.asarray(gj["features"][0]["geometry"]["coordinates"], float)[:, :2]
        lat0, lon0 = ll[:, 1].mean(), ll[:, 0].mean()
        mlat, mlon = 111132.0, 111320.0 * math.cos(math.radians(lat0))
        geo = np.column_stack([(ll[:, 0] - lon0) * mlon, (ll[:, 1] - lat0) * mlat])
        rms, to_map, from_map = fit_inverse(pts, geo)

        out_env = os.path.join(ENV_DIR, cid + ".json")
        pit_side = -1 if d.get("boxes", {}).get("lado") == "izquierda" else 1
        pit_ent = float(d.get("boxes", {}).get("entrada", 300))
        pit_sal = float(d.get("boxes", {}).get("salida", 250))

        info = usar_dtm(cid)
        if solo_rel:
            val = json.load(open(out_env, encoding="utf8"))
            x0, y0, paso, n_ = float(val["x0"]), float(val["y0"]), float(val["paso"]), int(val["n"])
            malla = leer_malla(cid, x0, y0, paso, n_)
            if not info and not malla:
                print(f"{cid:12s} [relieve   ] sin DTM en la caché ({CACHE}/dtm-{cid}.tif): no cambia", flush=True)
                continue
            info = malla or info
            grid = np.array([[x0 + i * paso, y0 + j * paso] for j in range(n_) for i in range(n_)])
            m = to_map(grid)
            lats, lons = lat0 + m[:, 1] / mlat, lon0 + m[:, 0] / mlon
            h, n_dtm = alturas_malla(malla, lats, lons)
            h -= SEA.get(cid, 0.0)
            h_old = np.array(val["h"], float)
            val["h"] = [int(round(max(-5.0, float(v)))) for v in h]
            val["suelo"] = "dtm"  # suelo desnudo: map3d no aplana el terreno como con el DSM
            if val.get("agua"):
                wm = unpack_mask_b64(val["agua"], n_ * n_).reshape(n_, n_)
                if wm.any():
                    val["aguaNivel"] = nivel_agua(cid, h.reshape(n_, n_), wm, pts, to_map, lat0, lon0, mlat, mlon)
            fu = val.get("fuente", "")
            nueva = fuente_relieve(info, n_dtm, n_ * n_)
            val["fuente"] = nueva + fu[len(TERRARIUM):] if fu.startswith(TERRARIUM) else re.sub(r"^.*?(?= con el trazado situado)", nueva, fu, count=1)
            open(out_env, "w", encoding="utf8").write(json.dumps(val, separators=(",", ":"), ensure_ascii=False) + "\n")
            dif = np.array(val["h"]) - h_old
            print(f"{cid:12s} [relieve   ] DTM en {n_dtm}/{n_ * n_} celdas, min/máx {min(val['h'])}/{max(val['h'])} m, "
                  f"cambio medio {np.mean(np.abs(dif)):.1f} m (máx {np.max(np.abs(dif)):.0f} m)"
                  + (f", aguaNivel {val['aguaNivel']}" if "aguaNivel" in val else ""), flush=True)
            continue

        if solo_edif:
            val = json.load(open(out_env, encoding="utf8"))
            kb0 = os.path.getsize(out_env) / 1024.0
            anade_edificios(cid, val, pts, to_map, from_map, lat0, lon0, mlat, mlon, pit_side, pit_ent, pit_sal)
            open(out_env, "w", encoding="utf8").write(json.dumps(val, separators=(",", ":"), ensure_ascii=False) + "\n")
            kb1 = os.path.getsize(out_env) / 1024.0
            print(f"{cid:12s} [edificios ] ajuste {rms:4.1f} m, {len(val.get('edificios', []))} cajas -> {kb0:.1f} KB -> {kb1:.1f} KB", flush=True)
            continue

        if solo_osm and os.path.exists(out_env):
            val = json.load(open(out_env, encoding="utf8"))
            x0, y0, paso = float(val["x0"]), float(val["y0"]), float(val["paso"])
            tr_m2 = to_map(pts[::4])
            tr_la = lat0 + tr_m2[:, 1] / mlat
            tr_lo = lon0 + tr_m2[:, 0] / mlon
            pad_la, pad_lo = (0.0038, 0.0055) if cid in URBANOS else (0.0055, 0.0085)
            s_o, n_o = float(tr_la.min()) - pad_la, float(tr_la.max()) + pad_la
            w_o, e_o = float(tr_lo.min()) - pad_lo, float(tr_lo.max()) + pad_lo
            raw_xml = fetch_osm_xml(cid, s_o, w_o, n_o, e_o)
            pit_out, gradas_out, forest_b64, f_pct = extract_osm_circuit(
                cid, raw_xml, pts, pit_side, pit_ent, pit_sal, lat0, lon0, mlat, mlon, from_map, x0, y0, paso
            )
            for k in ("pit", "gradas", "bosque"):
                val.pop(k, None)
            if pit_out:
                val["pit"] = pit_out
            if gradas_out:
                val["gradas"] = gradas_out
            if forest_b64 is not None:
                val["bosque"] = forest_b64
            if pit_out or gradas_out or forest_b64:
                if "geometría real de OpenStreetMap" not in val.get("fuente", ""):
                    val["fuente"] = val.get("fuente", "") + " + geometría real de OpenStreetMap (pit-lane, gradas, bosques)"
            open(out_env, "w", encoding="utf8").write(json.dumps(val, separators=(",", ":"), ensure_ascii=False) + "\n")
            sz_kb = os.path.getsize(out_env) / 1024.0
            print(f"{cid:12s} [solo-osm  ] ajuste {rms:4.1f} m, OSM pit={len(pit_out or []):2d}pts gradas={len(gradas_out):2d} bosque={f_pct:4.0f}% -> {sz_kb:.1f} KB", flush=True)
            time.sleep(0.6)
            continue

        lo, hi = pts.min(0), pts.max(0)
        c, E = (lo + hi) / 2, (hi - lo).max()
        R = E * 0.75 + 450
        paso = 2 * R / (N - 1)
        x0, y0 = c[0] - R, c[1] - R
        grid = np.array([[x0 + i * paso, y0 + j * paso] for j in range(N) for i in range(N)])
        m = to_map(grid)
        lats = lat0 + m[:, 1] / mlat
        lons = lon0 + m[:, 0] / mlon
        malla = leer_malla(cid, x0, y0, paso, N)
        info = malla or info
        h, n_dtm = alturas_malla(malla, lats, lons)
        h = h - SEA.get(cid, 0.0)
        h_grid = h.reshape(N, N)
        hh = [int(round(max(-5.0, float(v)))) for v in h]

        if force_semi:
            tipo = "semiurbano"
        elif cid in URBANOS:
            tipo = "urbano"
        elif cid in SEMIURBANOS:
            tipo = "semiurbano"
        else:
            tipo = "circuito"

        # Máscara de agua explícita para lagos/ríos interiores y marinas/costas seleccionadas
        water_mask = None
        water_lvl = None
        if not no_water and (cid in OSM_WATER or cid in SEA_BORDER_ONLY or cid in SEA_ALL):
            wm = np.zeros((N, N), dtype=bool)
            if cid in OSM_WATER:
                s_box, n_box = float(lats.min()) - 0.004, float(lats.max()) + 0.004
                w_box, e_box = float(lons.min()) - 0.004, float(lons.max()) + 0.004
                osm_data = fetch_overpass(cid, s_box, w_box, n_box, e_box)
                wm |= rasterize_water(cid, osm_data, lat0, lon0, mlat, mlon, from_map, x0, y0, paso)
            if cid in SEA_ALL:
                wm |= h_grid <= 0.2
            elif cid in SEA_BORDER_ONLY:
                # Mar del Norte al oeste en Zandvoort (los pólderes bajos tierra adentro quedan secos)
                wm |= sea_connected_to_edge(h_grid, edges=("left", "top", "bottom"))
            if cid == "yasmarina":
                # Yas Island tiene desierto llano a 0 m: solo sumar mar real conectado al borde con h <= -0.5
                wm |= sea_connected_to_edge(h_grid, edges=("left", "right", "top", "bottom"), thr=-0.5)
            wm = clean_speckles(wm)
            # Limpiar siempre un margen de seguridad alrededor de la pista para no inundar el asfalto
            tr_samp, _ = resample(pts, 360)
            gx_all = grid[:, 0].reshape(N, N)
            gy_all = grid[:, 1].reshape(N, N)
            safe_r2 = max(paso * 0.75, 42.0) ** 2
            for tx, ty in tr_samp[::2]:
                wm &= ((gx_all - tx) ** 2 + (gy_all - ty) ** 2) > safe_r2

            if wm.any():
                # Cota real de la lámina de agua: mediana de las celdas de agua, siempre por debajo de la pista
                tr_m = to_map(tr_samp[::4])
                tr_h = np.array([elevation(lat0 + y / mlat, lon0 + x / mlon) for x, y in tr_m]) - SEA.get(cid, 0.0)
                med_w = float(np.median(h_grid[wm]))
                # Si la lámina de agua es mar (<= 1 m), fijarla en 0 m; si es lago/río interior, limitar bajo la pista
                water_lvl = 0 if med_w <= 1.0 and cid in (SEA_ALL | SEA_BORDER_ONLY | {"yasmarina"}) else int(round(min(med_w, float(np.percentile(tr_h, 5)) - 2.0)))
                water_mask = pack_mask_b64(wm.flatten())

        pit_out, gradas_out, forest_b64, f_pct = None, [], None, 0.0
        if osm_real:
            # Caja OSM centrada en el circuito (~2,2 × 2,6 km) para extraer pit-lane, gradas y bosques reales
            tr_m2 = to_map(pts[::4])
            tr_la = lat0 + tr_m2[:, 1] / mlat
            tr_lo = lon0 + tr_m2[:, 0] / mlon
            s_o, n_o = float(tr_la.min()) - 0.0055, float(tr_la.max()) + 0.0055
            w_o, e_o = float(tr_lo.min()) - 0.0085, float(tr_lo.max()) + 0.0085
            raw_xml = fetch_osm_xml(cid, s_o, w_o, n_o, e_o)
            pit_out, gradas_out, forest_b64, f_pct = extract_osm_circuit(
                cid, raw_xml, pts, pit_side, pit_ent, pit_sal, lat0, lon0, mlat, mlon, from_map, x0, y0, paso
            )

        val = {
            "fuente": fuente_relieve(info, n_dtm, N * N) + " con el trazado situado con "
            + ("OpenStreetMap" if bac.startswith("osm-") else "bacinger/f1-circuits")
            + (" y agua de OpenStreetMap" if water_mask else "")
            + (" + geometría real de OpenStreetMap (pit-lane, gradas, bosques)" if osm_real else ""),
            "tipo": tipo,
            "x0": round(float(x0), 1),
            "y0": round(float(y0), 1),
            "paso": round(float(paso), 2),
            "n": N,
            "h": hh,
        }
        if info:
            val["suelo"] = "dtm"
        if water_mask is not None:
            val["aguaNivel"] = water_lvl
            val["agua"] = water_mask
        if pit_out:
            val["pit"] = pit_out
        if gradas_out:
            val["gradas"] = gradas_out
        if forest_b64 is not None:
            val["bosque"] = forest_b64
        if con_edif:
            anade_edificios(cid, val, pts, to_map, from_map, lat0, lon0, mlat, mlon, pit_side, pit_ent, pit_sal)

        out_env = os.path.join(ENV_DIR, cid + ".json")
        open(out_env, "w", encoding="utf8").write(json.dumps(val, separators=(",", ":"), ensure_ascii=False) + "\n")
        if tipo == "urbano":
            txt = open(path, encoding="utf8").read()
            txt = re.sub(r',\s*"entorno"\s*:\s*\{.*?\}', "", txt, flags=re.S)
            if not d.get("urbano"):
                txt = re.sub(r',\s*"urbano"\s*:\s*(?:true|false)', "", txt)
                end = txt.rstrip().rfind("}")
                txt = txt[:end].rstrip() + ',\n  "urbano": true\n}\n'
            open(path, "w", encoding="utf8").write(txt)

        a = np.array(hh).reshape(N, N)
        w_pct = (wm.mean() * 100.0) if water_mask is not None else (np.mean(a <= 0) * 100.0)
        sz_kb = os.path.getsize(out_env) / 1024.0
        extra_w = f", agua {w_pct:.0f} % (cota {water_lvl} m)" if water_mask is not None else f", mar {w_pct:.0f} %"
        extra_o = f", OSM pit={len(pit_out or [])}pts gradas={len(gradas_out)} bosque={f_pct:.0f}%" if osm_real else ""
        print(f"{cid:12s} [{tipo:10s}] ajuste {rms:4.1f} m, paso {paso:4.0f} m, min/máx {a.min():4d}/{a.max():4d} m{extra_w}{extra_o} -> {sz_kb:.1f} KB", flush=True)


if __name__ == "__main__":
    main()
