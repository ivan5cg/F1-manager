#!/usr/bin/env python3
"""Extractor inicial de circuitos al esquema `data/circuitos-src/<id>.json` (CONTRATO-CIRCUITOS-3D.md).

Funciona 100 % offline por defecto usando `data/circuitos/<id>.json`, `src/ui/trackVisuals.ts`
(vía `exporta_visuals.ts`) y `public/assets/env-tracks/<id>.json`.

Uso:
  python scripts/circuitos/extrae.py <id> [--osm] [--cache <dir>] [--salida <ruta>]
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import math
import os
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from typing import Any

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENV_DIR = os.path.join(ROOT, "public", "assets", "env-tracks")
OUT_DIR = os.path.join(ROOT, "data", "circuitos-src")
OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
ESPESOR_MURO = {"concrete": 0.24, "armco": 0.14, "tecpro": 0.55, "tyres": 0.65}


def carga_base_ts(cid: str) -> dict[str, Any]:
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if not npx:
        raise RuntimeError("No se encontró `npx` en el PATH para ejecutar exporta_visuals.ts")
    proc = subprocess.run(
        [npx, "tsx", os.path.join("scripts", "circuitos", "exporta_visuals.ts"), cid],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf8",
        check=True,
    )
    return json.loads(proc.stdout)


def mod(a: float, n: float) -> float:
    return ((a % n) + n) % n


def muestrea_eje(pista: dict[str, Any], s: float) -> tuple[float, float, float, float, float]:
    """Devuelve (gx, gy, tx, ty, semiancho) en coordenadas 2D del juego para la distancia s."""
    xs = pista["xs"]
    ys = pista["ys"]
    wr = pista["wr"]
    ds = float(pista["ds"])
    L = float(pista["length"])
    w_real = float(pista["wReal"])
    n = len(xs)
    sm = mod(s, L)
    f = sm / ds
    i0 = int(math.floor(f)) % n
    i1 = (i0 + 1) % n
    t = f - math.floor(f)
    gx = xs[i0] + (xs[i1] - xs[i0]) * t
    gy = ys[i0] + (ys[i1] - ys[i0]) * t
    ip = (i0 - 1 + n) % n
    inext = (i0 + 1) % n
    dx = xs[inext] - xs[ip]
    dy = ys[inext] - ys[ip]
    dl = math.hypot(dx, dy) or 1.0
    tx, ty = dx / dl, dy / dl
    w = w_real * (wr[i0] + (wr[i1] - wr[i0]) * t)
    return gx, gy, tx, ty, w


def normal_lado(tx: float, ty: float, lado: int) -> tuple[float, float]:
    """Vector unitario transversal en plano 2D del juego (gx, gy): derecha (+1) = (ty, -tx)."""
    # En 3D (x = gx - cx, z = -(gy - cy)), tangente 3D = (tx, -ty).
    # Derecha 3D = (-tz, tx) = (ty, tx) en 3D -> en juego (dx, -dz) = (ty, -tx).
    return (ty * lado, -tx * lado)


def long_polilinea(pts: list[list[float]]) -> list[float]:
    acc = [0.0]
    for i in range(1, len(pts)):
        acc.append(acc[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return acc


def punto_en_polilinea(pts: list[list[float]], cum: list[float], u: float) -> tuple[float, float, float]:
    """Devuelve (gx, gy, ang) a distancia u (m) sobre la polilínea."""
    tot = cum[-1] or 1.0
    uc = max(0.0, min(tot, u))
    j = 0
    while j < len(cum) - 2 and cum[j + 1] < uc:
        j += 1
    seg = max(1e-6, cum[j + 1] - cum[j])
    t = (uc - cum[j]) / seg
    gx = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t
    gy = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
    ang = math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0])
    return round(gx, 2), round(gy, 2), round(ang, 4)


def construye_pitlane(base: dict[str, Any], env: dict[str, Any] | None) -> dict[str, Any]:
    pista = base["pista"]
    boxes = base["boxes"]
    vis = base["visual"]
    lado = int(boxes["lado"])
    invertido = bool(boxes["invertido"])
    L = float(pista["length"])
    ent_s = float(boxes["entrada"])
    sal_s = float(boxes["salida"])

    raw_pit = env.get("pit") if env and isinstance(env.get("pit"), list) and len(env["pit"]) >= 6 else None
    if raw_pit:
        polilinea = [[round(float(p[0]), 2), round(float(p[1]), 2)] for p in raw_pit]
    else:
        # Sintetiza una polilínea continua paralela al tramo de boxes como punto de partida editable.
        span = mod(sal_s - ent_s, L)
        m = max(16, int(round(span / 18.0)))
        polilinea = []
        off_max = (4.75 if invertido else 2.25) * pista["wReal"]
        for k in range(m + 1):
            u = k / m
            s = mod(ent_s + u * span, L)
            gx, gy, tx, ty, w = muestrea_eje(pista, s)
            ramp = min(1.0, u / 0.16, (1.0 - u) / 0.16)
            ramp_s = ramp * ramp * (3.0 - 2.0 * ramp)
            nx, ny = normal_lado(tx, ty, lado)
            dist = w * 0.65 + (off_max - w * 0.65) * ramp_s
            polilinea.append([round(gx + nx * dist, 2), round(gy + ny * dist, 2)])

    cum = long_polilinea(polilinea)
    tot = cum[-1] or 100.0

    # Tramos: si hay pitBoxRange en trackVisuals lo proyectamos proporcionalmente; si no, 22 % - 78 %.
    pbr = vis.get("pitBoxRange")
    if isinstance(pbr, list) and len(pbr) == 2:
        span_s = mod(sal_s - ent_s, L) or tot
        a_off = mod(float(pbr[0]) - ent_s, L)
        g_ini = max(35.0, min(tot * 0.45, (a_off / span_s) * tot))
        g_fin = min(tot - 35.0, max(g_ini + 140.0, g_ini + (float(pbr[1]) / span_s) * tot))
    else:
        g_ini = max(30.0, tot * 0.22)
        g_fin = min(tot - 30.0, max(g_ini + 120.0, tot * 0.78))

    ent_fin = max(20.0, g_ini - 20.0)
    sal_ini = min(tot - 20.0, g_fin + 20.0)

    ancho = 9.5 if not base["urbano"] else 8.0
    ancho_explanada = 8.0 if not base["urbano"] else 6.0
    side_box = lado * (-1 if invertido else 1)
    offset_cajon = ancho * 0.5 + ancho_explanada * 0.5

    cajones = []
    n_cajones = 11
    for idx in range(n_cajones):
        u = g_ini + ((idx + 0.5) / n_cajones) * (g_fin - g_ini)
        gx0, gy0, ang = punto_en_polilinea(polilinea, cum, u)
        nx, ny = normal_lado(math.cos(ang), math.sin(ang), side_box)
        cajones.append({
            "indice": idx,
            "u": round(u, 2),
            "gx": round(gx0 + nx * offset_cajon, 2),
            "gy": round(gy0 + ny * offset_cajon, 2),
            "ang": ang,
        })

    return {
        "lado": lado,
        "invertido": invertido,
        "ancho": ancho,
        "anchoExplanada": ancho_explanada,
        "polilinea": polilinea,
        "tramos": {
            "entradaFin": round(ent_fin, 2),
            "garajesIni": round(g_ini, 2),
            "garajesFin": round(g_fin, 2),
            "salidaIni": round(sal_ini, 2),
        },
        "cajones": cajones,
        "muro": {
            "uIni": round(ent_fin * 0.85, 2),
            "uFin": round(sal_ini + (tot - sal_ini) * 0.15, 2),
            "altura": 1.0,
            "tipo": "concrete",
        },
    }


def poligono_franja(pista: dict[str, Any], s0: float, s1: float, lado: int, d_ini: float, d_fin: float, paso: float = 12.0) -> list[list[float]]:
    L = float(pista["length"])
    span = mod(s1 - s0, L)
    if span < 4.0:
        return []
    m = max(3, int(math.ceil(span / paso)))
    borde_in: list[list[float]] = []
    borde_out: list[list[float]] = []
    for k in range(m + 1):
        s = mod(s0 + (k / m) * span, L)
        gx, gy, tx, ty, w = muestrea_eje(pista, s)
        nx, ny = normal_lado(tx, ty, lado)
        borde_in.append([round(gx + nx * (w + d_ini), 2), round(gy + ny * (w + d_ini), 2)])
        borde_out.append([round(gx + nx * (w + d_fin), 2), round(gy + ny * (w + d_fin), 2)])
    return borde_in + list(reversed(borde_out))


def extrae_escapatorias(base: dict[str, Any]) -> list[dict[str, Any]]:
    pista = base["pista"]
    vis = base["visual"]
    runoff = vis.get("runoff", {})
    mat_def = "asfalto_pintado" if runoff.get("mode") == "asfalto" else "grava"
    col_def = runoff.get("color")
    acc_def = runoff.get("accent")
    pat_def = runoff.get("pattern")
    out: list[dict[str, Any]] = []

    def lados_de(side: int) -> list[int]:
        return [-1, 1] if side == 0 else [1 if side > 0 else -1]

    for idx, rz in enumerate(vis.get("runoffZones") or []):
        s0, s1, side, ancho = float(rz[0]), float(rz[1]), int(rz[2]), float(rz[3])
        for ld in lados_de(side):
            poly = poligono_franja(pista, s0, s1, ld, 1.5, 1.5 + max(4.0, ancho))
            if len(poly) >= 3:
                item: dict[str, Any] = {
                    "id": f"runoff_{idx}_{'d' if ld > 0 else 'i'}",
                    "poligono": poly,
                    "material": mat_def,
                    "prioridad": 1,
                }
                if col_def is not None:
                    item["color"] = int(col_def)
                if acc_def is not None:
                    item["acento"] = int(acc_def)
                if pat_def is not None:
                    item["patron"] = int(pat_def)
                out.append(item)

    for idx, pz in enumerate(vis.get("paintZones") or []):
        s0, s1, side = float(pz["s0"]), float(pz["s1"]), int(pz.get("side", 0))
        for ld in lados_de(side):
            poly = poligono_franja(pista, s0, s1, ld, 1.2, 14.0)
            if len(poly) >= 3:
                item = {
                    "id": f"paint_{idx}_{'d' if ld > 0 else 'i'}",
                    "poligono": poly,
                    "material": "asfalto_pintado",
                    "color": int(pz["color"]),
                    "prioridad": 2,
                }
                if pz.get("accent") is not None:
                    item["acento"] = int(pz["accent"])
                if pz.get("pattern") is not None:
                    item["patron"] = int(pz["pattern"])
                out.append(item)

    for idx, gz in enumerate(vis.get("gravelZones") or []):
        if isinstance(gz, list):
            s0, s1, side, off = float(gz[0]), float(gz[1]), 0, 0.0
            col = None
        else:
            s0, s1, side = float(gz["s0"]), float(gz["s1"]), int(gz.get("side", 0))
            off = float(gz.get("startOffset", 0.0))
            col = gz.get("color")
        for ld in lados_de(side):
            poly = poligono_franja(pista, s0, s1, ld, 1.4 + off, 18.0 + off)
            if len(poly) >= 3:
                item = {
                    "id": f"grava_{idx}_{'d' if ld > 0 else 'i'}",
                    "poligono": poly,
                    "material": "grava",
                    "prioridad": 3,
                }
                if col is not None:
                    item["color"] = int(col)
                out.append(item)

    return out


def _sin_bucles_pila(ls: Any) -> list[list[float]]:
    import shapely as geo

    pila: list[tuple[float, float]] = []
    for tramo in geo.node(ls).geoms:
        for p in tramo.coords:
            pt = (float(p[0]), float(p[1]))
            if pt in pila:
                pila = pila[: pila.index(pt) + 1]
            else:
                pila.append(pt)
    return [[p[0], p[1]] for p in pila]


def limpia_polilinea_muro(pts: list[list[float]]) -> list[list[float]]:
    """Elimina bucles, microsegmentos y picos de retroceso en desplazamientos de curvas cerradas."""
    if len(pts) < 3:
        return [[round(p[0], 2), round(p[1], 2)] for p in pts]

    from shapely import LineString

    cerrada = math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 1.0
    cur = [[float(p[0]), float(p[1])] for p in pts]

    # Eliminar duplicados consecutivos y picos de retroceso brusco (> 150°) antes del chequeo de lazos
    for _ in range(4):
        limpio: list[list[float]] = [cur[0]]
        for p in cur[1:]:
            if math.hypot(p[0] - limpio[-1][0], p[1] - limpio[-1][1]) >= 0.45:
                limpio.append(p)
        if len(limpio) >= 3:
            sin_picos: list[list[float]] = [limpio[0]]
            for k in range(1, len(limpio) - 1):
                p0 = sin_picos[-1]
                p1 = limpio[k]
                p2 = limpio[k + 1]
                v1x, v1y = p1[0] - p0[0], p1[1] - p0[1]
                v2x, v2y = p2[0] - p1[0], p2[1] - p1[1]
                l1 = math.hypot(v1x, v1y) or 1.0
                l2 = math.hypot(v2x, v2y) or 1.0
                dot = (v1x * v2x + v1y * v2y) / (l1 * l2)
                if dot < -0.75:
                    continue
                sin_picos.append(p1)
            sin_picos.append(limpio[-1])
            cur = sin_picos
        else:
            cur = limpio

        if cerrada:
            break
        ls = LineString(cur)
        if ls.is_simple or len(cur) < 3:
            break
        cur = _sin_bucles_pila(ls)

    if cerrada and len(cur) >= 3:
        cur[-1] = cur[0][:]

    redondeados: list[list[float]] = []
    for p in cur:
        rp = [round(p[0], 2), round(p[1], 2)]
        if not redondeados or redondeados[-1] != rp:
            redondeados.append(rp)
    if cerrada and len(redondeados) >= 3 and redondeados[0] != redondeados[-1]:
        redondeados.append(redondeados[0][:])

    if not cerrada and len(redondeados) >= 3:
        ls_r = LineString(redondeados)
        if not ls_r.is_simple:
            redondeados = [[round(p[0], 2), round(p[1], 2)] for p in _sin_bucles_pila(ls_r)]

    return redondeados if len(redondeados) >= 2 else [[round(p[0], 2), round(p[1], 2)] for p in pts[:2]]


def _arco_anillo(anillo: Any, u0: float, u1: float) -> Any:
    from shapely import LineString
    from shapely.ops import substring

    tot = anillo.length
    if u1 >= u0:
        return substring(anillo, u0, u1)
    a1 = substring(anillo, u0, tot)
    a2 = substring(anillo, 0.0, u1)
    return LineString(list(a1.coords) + list(a2.coords)[1:])


def extrae_muros(base: dict[str, Any], escapatorias: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    import shapely as geo
    from shapely import LineString, Point, Polygon

    pista = base["pista"]
    vis = base["visual"]
    L = float(pista["length"])
    runoffs = vis.get("runoffZones") or []
    w_base = 4.5 if base["urbano"] else 8.0
    esc_polys = [
        geo.make_valid(Polygon(e["poligono"])).buffer(0)
        for e in (escapatorias or [])
        if len(e.get("poligono", [])) >= 3
    ]

    def smoothstep(e0: float, e1: float, x: float) -> float:
        t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    def ancho_extra(s: float, ld: int) -> float:
        w = w_base
        rampa = 26.0
        for rz in runoffs:
            s0, s1, rside, rancho = float(rz[0]), float(rz[1]), int(rz[2]), float(rz[3])
            if rside in (0, ld):
                span_rz = mod(s1 - s0, L)
                rel = mod(s - s0, L)
                objetivo = 2.5 + rancho
                if rel <= span_rz:
                    w = max(w, objetivo)
                elif rel <= span_rz + rampa:
                    k = 1.0 - smoothstep(0.0, rampa, rel - span_rz)
                    w = max(w, w_base + (objetivo - w_base) * k)
                elif L - rampa <= rel < L:
                    k = 1.0 - smoothstep(0.0, rampa, L - rel)
                    w = max(w, w_base + (objetivo - w_base) * k)
        return w

    def muro_envolvente_limpio(s0: float, s1: float, ld: int) -> list[list[float]] | None:
        span = mod(s1 - s0, L)
        ext_pad = 35.0
        span_ext = span + 2.0 * ext_pad
        m_ext = max(12, int(math.ceil(span_ext / 3.0)))
        m_core = max(8, int(math.ceil(span / 3.0)))

        edge_ext_pts: list[tuple[float, float]] = []
        for k in range(m_ext + 1):
            s = mod(s0 - ext_pad + (k / m_ext) * span_ext, L)
            gx, gy, tx, ty, w = muestrea_eje(pista, s)
            nx, ny = normal_lado(tx, ty, ld)
            edge_ext_pts.append((gx + nx * w, gy + ny * w))
        edge_core_pts: list[tuple[float, float]] = []
        for k in range(m_core + 1):
            s = mod(s0 + (k / m_core) * span, L)
            gx, gy, tx, ty, w = muestrea_eje(pista, s)
            nx, ny = normal_lado(tx, ty, ld)
            edge_core_pts.append((gx + nx * w, gy + ny * w))

        edge_ext = LineString(edge_ext_pts)
        edge_core = LineString(edge_core_pts)

        # En coordenadas (gx, gy), normal_lado(+1) apunta a la derecha del vector tangente (-buffer unilateral en Shapely)
        buf = edge_ext.buffer(-ld * w_base, single_sided=True, join_style="round", quad_segs=6)
        probe = edge_core.buffer(-ld * 3.0, single_sided=True)
        zona = buf
        esc_usadas = []
        for ep in esc_polys:
            if ep.intersects(probe) and ep.intersection(probe).area > 5.0:
                esc_usadas.append(ep)
                zona = zona.union(ep.buffer(1.8, join_style="round", quad_segs=6))
        if zona.is_empty:
            return None

        zona = zona.buffer(12.0, join_style="round", quad_segs=6).buffer(-12.0, join_style="round", quad_segs=6)
        segura = buf
        for ep in esc_usadas:
            segura = segura.union(ep.buffer(1.4, join_style="round", quad_segs=4))
        zona = zona.union(segura)
        if zona.geom_type == "MultiPolygon":
            zona = max(zona.geoms, key=lambda g: g.area)
        if zona.is_empty or zona.geom_type != "Polygon":
            return None

        anillo = LineString(zona.exterior.coords)

        def proyecta_extremo(s: float) -> float:
            gx, gy, tx, ty, w = muestrea_eje(pista, s)
            nx, ny = normal_lado(tx, ty, ld)
            rayo = LineString([(gx + nx * (w + 1.0), gy + ny * (w + 1.0)), (gx + nx * (w + 90.0), gy + ny * (w + 90.0))])
            inter = anillo.intersection(rayo)
            candidatos: list[Any] = []
            if inter.geom_type == "Point":
                candidatos = [inter]
            elif hasattr(inter, "geoms"):
                for g in inter.geoms:
                    if g.geom_type == "Point":
                        candidatos.append(g)
                    elif g.geom_type == "LineString":
                        candidatos.append(Point(g.coords[-1]))
            if candidatos:
                best = max(candidatos, key=lambda pt: (pt.x - gx) * nx + (pt.y - gy) * ny)
                return float(anillo.project(best))
            return float(anillo.project(Point(gx + nx * (w + w_base), gy + ny * (w + w_base))))

        u0 = proyecta_extremo(s0)
        u1 = proyecta_extremo(s1)
        arco1 = _arco_anillo(anillo, u0, u1)
        arco2 = LineString(list(_arco_anillo(anillo, u1, u0).coords)[::-1])
        s1_score = sum(arco1.interpolate(f, normalized=True).distance(edge_core) for f in (0.15, 0.3, 0.5, 0.7, 0.85))
        s2_score = sum(arco2.interpolate(f, normalized=True).distance(edge_core) for f in (0.15, 0.3, 0.5, 0.7, 0.85))
        elegido = (arco1 if s1_score >= s2_score else arco2).simplify(0.45, preserve_topology=True)
        return limpia_polilinea_muro([[float(p[0]), float(p[1])] for p in elegido.coords])

    out: list[dict[str, Any]] = []
    for idx, bz in enumerate(vis.get("barrierZones") or []):
        s0, s1, side, tipo = float(bz["s0"]), float(bz["s1"]), int(bz.get("side", 0)), str(bz["type"])
        lados = [-1, 1] if side == 0 else [1 if side > 0 else -1]
        span = mod(s1 - s0, L)
        if span < 4.0:
            continue
        m = max(2, int(math.ceil(span / 6.0)))
        for ld in lados:
            pts = muro_envolvente_limpio(s0, s1, ld)
            if not pts or len(pts) < 2:
                pts_raw: list[list[float]] = []
                for k in range(m + 1):
                    s = mod(s0 + (k / m) * span, L)
                    gx, gy, tx, ty, w = muestrea_eje(pista, s)
                    nx, ny = normal_lado(tx, ty, ld)
                    d = w + ancho_extra(s, ld)
                    pts_raw.append([gx + nx * d, gy + ny * d])
                pts = limpia_polilinea_muro(pts_raw)
            if len(pts) < 2:
                continue
            item: dict[str, Any] = {
                "id": f"muro_{idx}_{'d' if ld > 0 else 'i'}",
                "polilinea": pts,
                "tipo": tipo,
                "valla": True,
                "publicidad": tipo in ("concrete", "armco"),
            }
            if bz.get("colors"):
                item["colores"] = [int(c) for c in bz["colors"]]
            out.append(item)
    return out


def _marco_2d(gx: float, gy: float, ang: float, linea_ref: Any) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float]]:
    from shapely import Point

    ex, ey = math.cos(ang), math.sin(ang)
    cerca = linea_ref.interpolate(linea_ref.project(Point(gx, gy))).coords[0]
    fx, fy = cerca[0] - gx, cerca[1] - gy
    # derecha(ex, ey) = (ey, -ex); debe apuntar hacia la pista
    if (ey * fx - ex * fy) < 0:
        ex, ey = -ex, -ey
    fondo_dir = (-ey, ex)
    return (ex, ey), fondo_dir, (fx, fy)


def _huella_rect(gx: float, gy: float, ex: float, ey: float, bx: float, by: float, largo: float, fondo: float) -> Any:
    from shapely import Polygon

    ax, ay = ex * (largo * 0.5), ey * (largo * 0.5)
    dx, dy = bx * (fondo * 0.5), by * (fondo * 0.5)
    return Polygon([
        (gx - ax - dx, gy - ay - dy),
        (gx + ax - dx, gy + ay - dy),
        (gx + ax + dx, gy + ay + dy),
        (gx - ax + dx, gy - ay + dy),
    ])


def resuelve_solapes_gradas(
    gradas: list[dict[str, Any]],
    base: dict[str, Any],
    pitlane: dict[str, Any],
    escapatorias: list[dict[str, Any]],
    muros: list[dict[str, Any]],
    edificios: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Recoloca gradas que invadan escapatorias o queden a menos de 3 m de las barreras."""
    if not gradas:
        return gradas

    import shapely as geo
    from shapely import LineString, Polygon

    pista = base["pista"]
    xy_pista = list(zip(pista["xs"], pista["ys"]))
    pista_line = LineString([*xy_pista, xy_pista[0]])

    pit_line = LineString(pitlane["polilinea"])
    m_pit_cfg = pitlane["muro"]
    lado_muro_pit = pitlane["lado"] * (-1 if pitlane["invertido"] else 1)
    w_pit = pitlane["ancho"] * 0.5
    u_ini = float(m_pit_cfg["uIni"])
    u_fin = min(pit_line.length, float(m_pit_cfg["uFin"]))
    muro_pit_pts: list[tuple[float, float]] = []
    if u_fin > u_ini + 1.0:
        n_mp = max(4, int(math.ceil((u_fin - u_ini) / 3.0)))
        u_vals = [u_ini + (u_fin - u_ini) * k / n_mp for k in range(n_mp + 1)]
        c_pts = [pit_line.interpolate(u).coords[0] for u in u_vals]
        for k, cp in enumerate(c_pts):
            p_prev = c_pts[max(0, k - 1)]
            p_next = c_pts[min(len(c_pts) - 1, k + 1)]
            tx, ty = p_next[0] - p_prev[0], p_next[1] - p_prev[1]
            tl = math.hypot(tx, ty) or 1.0
            rx, ry = ty / tl, -tx / tl
            muro_pit_pts.append((cp[0] - lado_muro_pit * rx * (w_pit + 0.55), cp[1] - lado_muro_pit * ry * (w_pit + 0.55)))

    esc_polys = [geo.make_valid(Polygon(e["poligono"])).buffer(0) for e in escapatorias if len(e["poligono"]) >= 3]
    barreras: list[tuple[Any, float]] = []
    if len(muro_pit_pts) >= 2:
        barreras.append((LineString(muro_pit_pts), ESPESOR_MURO.get(m_pit_cfg["tipo"], 0.24)))
    for m in muros:
        if len(m["polilinea"]) >= 2:
            barreras.append((LineString(m["polilinea"]), ESPESOR_MURO.get(m["tipo"], 0.24)))

    edif_huellas = []
    for ed in edificios:
        ref_ed = pit_line if ed.get("tipo") == "boxes" else pista_line
        (ex, ey), (bx, by), _ = _marco_2d(ed["gx"], ed["gy"], ed["ang"], ref_ed)
        edif_huellas.append(_huella_rect(ed["gx"], ed["gy"], ex, ey, bx, by, ed["largo"], ed["fondo"]).buffer(1.0))

    ancho_exp = float(pitlane.get("anchoExplanada", 8.0))
    explanada_buf = pit_line.buffer(w_pit + ancho_exp + 2.0)

    piezas_fijas: list[Any] = [
        pista_line.buffer(float(pista["wReal"]) * 1.45 + 2.5),
        pit_line.buffer(w_pit + 3.0),
        explanada_buf,
        *(ea.buffer(0.05) for ea in esc_polys),
        *(ls.buffer(mw + 3.08, cap_style="round", join_style="round") for ls, mw in barreras),
        *edif_huellas,
    ]
    obstaculos = geo.union_all(piezas_fijas)

    # Priorizar primero gradas principales y mayores áreas sin cambiar el orden del JSON final
    orden = sorted(range(len(gradas)), key=lambda i: (0 if gradas[i].get("estilo") == "principal" else 1, -(gradas[i]["largo"] * gradas[i]["fondo"])))
    colocadas: list[Any] = []
    resultado = [dict(g) for g in gradas]

    def es_valida(gx: float, gy: float, ang: float, largo: float, fondo: float) -> bool:
        (ex, ey), (bx, by), _ = _marco_2d(gx, gy, ang, pista_line)
        h = _huella_rect(gx, gy, ex, ey, bx, by, largo, fondo)
        if h.intersects(obstaculos):
            return False
        for cp in colocadas:
            if h.intersects(cp):
                return False
        if any(h.intersection(ea).area > 1e-8 for ea in esc_polys):
            return False
        if any(h.distance(ls) < mw + 3.0 for ls, mw in barreras):
            return False
        return True

    for idx in orden:
        g = dict(gradas[idx])
        gx0, gy0, ang0 = float(g["gx"]), float(g["gy"]), float(g["ang"])
        largo0, fondo0 = float(g["largo"]), float(g["fondo"])
        if es_valida(gx0, gy0, ang0, largo0, fondo0):
            (ex, ey), (bx, by), _ = _marco_2d(gx0, gy0, ang0, pista_line)
            colocadas.append(_huella_rect(gx0, gy0, ex, ey, bx, by, largo0, fondo0).buffer(0.5))
            resultado[idx] = g
            continue

        _, (fx_b, fy_b), _ = _marco_2d(gx0, gy0, ang0, pista_line)
        encontrado: tuple[float, float, float, float] | None = None

        # Intentar primero retroceso puro en fondo_dir manteniendo dimensiones, luego abanico de ángulos y recortes leves
        angulos_dir = [0.0, 15.0, -15.0, 30.0, -30.0, 45.0, -45.0, 65.0, -65.0]
        escalas = [(1.0, 1.0), (1.0, 0.85), (0.85, 0.85), (0.75, 0.75)]
        for es_l, es_f in escalas:
            if encontrado is not None:
                break
            l_try = round(max(8.0, largo0 * es_l), 2)
            f_try = round(max(8.0, fondo0 * es_f), 2)
            for deg in angulos_dir:
                rad = math.radians(deg)
                cr, sr = math.cos(rad), math.sin(rad)
                dx, dy = fx_b * cr - fy_b * sr, fx_b * sr + fy_b * cr
                t_ok = None
                for step in range(1, 181):
                    t = step * 0.5
                    cx = round(gx0 + dx * t, 2)
                    cy = round(gy0 + dy * t, 2)
                    if es_valida(cx, cy, ang0, l_try, f_try):
                        t_ok = t
                        break
                if t_ok is not None:
                    # Refinar distancia mínima en el intervalo [t_ok - 0.5, t_ok]
                    lo, hi = max(0.0, t_ok - 0.5), t_ok
                    best_t = t_ok
                    for _ in range(8):
                        mid = (lo + hi) * 0.5
                        if es_valida(round(gx0 + dx * mid, 2), round(gy0 + dy * mid, 2), ang0, l_try, f_try):
                            best_t = mid
                            hi = mid
                        else:
                            lo = mid
                    cx_f = round(gx0 + dx * best_t, 2)
                    cy_f = round(gy0 + dy * best_t, 2)
                    if not es_valida(cx_f, cy_f, ang0, l_try, f_try):
                        cx_f = round(gx0 + dx * (best_t + 0.15), 2)
                        cy_f = round(gy0 + dy * (best_t + 0.15), 2)
                    encontrado = (cx_f, cy_f, l_try, f_try)
                    break

        if encontrado is not None:
            g["gx"], g["gy"], g["largo"], g["fondo"] = encontrado
        (ex, ey), (bx, by), _ = _marco_2d(g["gx"], g["gy"], g["ang"], pista_line)
        colocadas.append(_huella_rect(g["gx"], g["gy"], ex, ey, bx, by, g["largo"], g["fondo"]).buffer(0.5))
        resultado[idx] = g

    return resultado


def extrae_gradas(
    base: dict[str, Any],
    env: dict[str, Any] | None,
    pitlane: dict[str, Any],
    escapatorias: list[dict[str, Any]],
    muros: list[dict[str, Any]],
    edificios: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    pista = base["pista"]
    vis = base["visual"]
    L = float(pista["length"])
    estilo_def = vis.get("gradas") or ("temporal" if base["urbano"] else "clasica")
    out: list[dict[str, Any]] = []

    osm_gradas = (env.get("gradas") if env else None) if not vis.get("ignoreOsmGradas") else None
    if osm_gradas:
        for idx, g in enumerate(osm_gradas):
            gx, gy, largo, fondo, ang = float(g[0]), float(g[1]), float(g[2]), float(g[3]), float(g[4])
            nombre = str(g[5]) if len(g) > 5 else f"Grada {idx + 1}"
            if largo <= 1.0 or fondo <= 1.0:
                continue
            es_main = "centrale" in nombre.lower() or "main" in nombre.lower() or idx == 0
            out.append({
                "id": f"osm_grada_{idx}",
                "nombre": nombre,
                "gx": round(gx, 2),
                "gy": round(gy, 2),
                "ang": round(ang, 4),
                "largo": round(max(8.0, largo), 2),
                "fondo": round(max(8.0, min(32.0, fondo)), 2),
                "alto": 15.0 if es_main else 11.5,
                "estilo": "principal" if es_main else estilo_def,
                "colorIdx": idx % 6,
            })

    for idx, gs in enumerate(vis.get("grandstands") or []):
        s0, s1 = float(gs["s0"]), float(gs["s1"])
        side = 1 if int(gs["side"]) > 0 else -1
        span = mod(s1 - s0, L)
        s_mid = mod(s0 + span * 0.5, L)
        gx, gy, tx, ty, w = muestrea_eje(pista, s_mid)
        nx, ny = normal_lado(tx, ty, side)
        fondo = float(gs.get("depth") or (22.0 if gs.get("main") else 16.0))
        alto = float(gs.get("height") or (15.0 if gs.get("main") else 12.0))
        dist = w + 14.0 + fondo * 0.5
        ang = math.atan2(ty, tx)
        out.append({
            "id": f"vis_grada_{idx}",
            "gx": round(gx + nx * dist, 2),
            "gy": round(gy + ny * dist, 2),
            "ang": round(ang, 4),
            "largo": round(max(12.0, span), 2),
            "fondo": round(fondo, 2),
            "alto": round(alto, 2),
            "estilo": "principal" if gs.get("main") else estilo_def,
            "colorIdx": int(gs.get("colorIdx", idx % 6)),
        })

    return resuelve_solapes_gradas(out, base, pitlane, escapatorias, muros, edificios)


def extrae_edificios(base: dict[str, Any], env: dict[str, Any] | None, pitlane: dict[str, Any]) -> list[dict[str, Any]]:
    vis = base["visual"]
    pol = pitlane["polilinea"]
    cum = long_polilinea(pol)
    g_ini = pitlane["tramos"]["garajesIni"]
    g_fin = pitlane["tramos"]["garajesFin"]
    u_mid = (g_ini + g_fin) * 0.5
    gx, gy, ang = punto_en_polilinea(pol, cum, u_mid)
    lado = pitlane["lado"]
    invertido = pitlane["invertido"]
    side_box = -lado if invertido else lado
    nx, ny = normal_lado(math.cos(ang), math.sin(ang), side_box)
    fondo_box = 18.0
    ancho_exp = float(pitlane.get("anchoExplanada", 8.0 if not base["urbano"] else 6.0))
    dist_box = pitlane["ancho"] * 0.5 + ancho_exp + fondo_box * 0.5
    out: list[dict[str, Any]] = [
        {
            "id": "boxes_principal",
            "tipo": "boxes",
            "gx": round(gx + nx * dist_box, 2),
            "gy": round(gy + ny * dist_box, 2),
            "ang": round(ang, 4),
            "largo": round(max(140.0, g_fin - g_ini), 2),
            "fondo": fondo_box,
            "alto": 12.0,
            "piezaKit": vis.get("boxes") or "clasica",
        }
    ]
    if env and isinstance(env.get("edificios"), list):
        for idx, b in enumerate(env["edificios"][:300]):
            bx, by, bw, bd, bh, bang = float(b[0]), float(b[1]), float(b[2]), float(b[3]), float(b[4]), float(b[5])
            out.append({
                "id": f"overture_{idx}",
                "tipo": "edificio",
                "gx": round(bx, 2),
                "gy": round(by, 2),
                "ang": round(bang, 4),
                "largo": round(max(4.0, bw), 2),
                "fondo": round(max(4.0, bd), 2),
                "alto": round(max(4.0, bh), 2),
            })
    return out


def _aplana_poligonos(geom: Any) -> list[Any]:
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom]
    if hasattr(geom, "geoms"):
        out: list[Any] = []
        for sub in geom.geoms:
            out.extend(_aplana_poligonos(sub))
        return out
    return []


def _descomponer_sin_huecos(geom: Any, prof: int = 0) -> list[Any]:
    """Divide polígonos con claros interiores en piezas simples sin `interiors`."""
    from shapely import LineString, Polygon
    from shapely.ops import split

    out: list[Any] = []
    for p in _aplana_poligonos(geom):
        if p.area < 1.0:
            continue
        if not p.interiors or prof > 14:
            out.append(Polygon(p.exterior.coords))
            continue
        hole = Polygon(p.interiors[0])
        hx, hy = hole.centroid.coords[0]
        minx, miny, maxx, maxy = p.bounds
        hminx, hminy, hmaxx, hmaxy = hole.bounds
        corte_v = LineString([(hx, miny - 5.0), (hx, maxy + 5.0)])
        corte_h = LineString([(minx - 5.0, hy), (maxx + 5.0, hy)])
        cortes = (corte_v, corte_h) if (hmaxy - hminy) >= (hmaxx - hminx) else (corte_h, corte_v)
        subs: list[Any] = []
        for c in cortes:
            try:
                subs = _aplana_poligonos(split(p, c))
            except Exception:
                subs = []
            if len(subs) > 1:
                break
        if len(subs) <= 1:
            out.append(Polygon(p.exterior.coords))
        else:
            for sp in subs:
                out.extend(_descomponer_sin_huecos(sp, prof + 1))
    return out


def _coords_poligono(poly: Any, dec: int = 1, evitar_envelope: bool = False) -> list[list[float]]:
    coords = list(poly.exterior.coords)
    if len(coords) >= 2 and math.hypot(coords[0][0] - coords[-1][0], coords[0][1] - coords[-1][1]) < 1e-4:
        coords = coords[:-1]
    pts: list[list[float]] = []
    for x, y in coords:
        p = [round(float(x), dec), round(float(y), dec)]
        if not pts or math.hypot(p[0] - pts[-1][0], p[1] - pts[-1][1]) >= 0.35:
            pts.append(p)
    if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.35:
        pts.pop()
    if evitar_envelope and len(pts) == 4:
        from shapely import Polygon

        p_chk = Polygon(pts)
        if p_chk.equals(p_chk.envelope):
            mx = round((pts[0][0] + pts[1][0]) * 0.5, dec)
            my = round((pts[0][1] + pts[1][1]) * 0.5, dec)
            pts.insert(1, [mx, my])
    return pts


def extrae_bosques_env(env: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Convierte la máscara booleana `bosque` de env-tracks en contornos sin desfase de medio píxel."""
    if not env or not env.get("bosque"):
        return []
    import shapely as geo
    from shapely import box as geo_box

    n = int(env["n"])
    x0 = float(env["x0"])
    y0 = float(env["y0"])
    paso = float(env["paso"])
    raw = base64.b64decode(env["bosque"])
    cajas = []
    for j in range(n):
        for i in range(n):
            k = j * n + i
            if (raw[k >> 3] >> (k & 7)) & 1:
                cajas.append(geo_box(x0 + (i - 0.5) * paso, y0 + (j - 0.5) * paso, x0 + (i + 0.5) * paso, y0 + (j + 0.5) * paso))
    if not cajas:
        return []
    union_geom = geo.union_all(cajas).simplify(paso * 0.15, preserve_topology=True)
    bosques: list[dict[str, Any]] = []
    for pol in _descomponer_sin_huecos(union_geom):
        if pol.area < paso * paso * 2.5:
            continue
        pts = _coords_poligono(pol, dec=1, evitar_envelope=True)
        if len(pts) >= 3:
            bosques.append({
                "poligono": pts,
                "alturaMedia": 18.0,
                "densidad": 0.85,
            })
    return bosques


def extrae_entorno_osm(
    cid: str,
    base: dict[str, Any],
    env: dict[str, Any] | None,
    cache_dir: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Descarga opcional (--osm) de bosques y usos del suelo reales de OSM proyectados al plano del juego."""
    try:
        sys.path.insert(0, os.path.join(ROOT, "scripts"))
        import entorno as ent  # type: ignore
        import numpy as np  # type: ignore
        import shapely as geo
        from shapely import LineString, Polygon, box as geo_box
        from shapely.ops import unary_union

        ent.CACHE = cache_dir
        os.makedirs(cache_dir, exist_ok=True)
        bac = ent.CIRCUITS[cid][0]
        if bac.startswith("osm-"):
            return [], []
        gj = json.load(open(ent.fetch(f"https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/{bac}.geojson", f"{bac}.geojson"), encoding="utf8"))
        ll = np.asarray(gj["features"][0]["geometry"]["coordinates"], float)[:, :2]
        lat0, lon0 = float(ll[:, 1].mean()), float(ll[:, 0].mean())
        mlat, mlon = 111132.0, 111320.0 * math.cos(math.radians(lat0))
        geo_m = np.column_stack([(ll[:, 0] - lon0) * mlon, (ll[:, 1] - lat0) * mlat])
        pts = np.column_stack([base["pista"]["xs"], base["pista"]["ys"]])
        _, to_map, from_map = ent.fit_inverse(pts, geo_m)

        if env:
            x0, y0, paso, n_grid = float(env["x0"]), float(env["y0"]), float(env["paso"]), int(env["n"])
            x1, y1 = x0 + (n_grid - 1) * paso, y0 + (n_grid - 1) * paso
            zona = geo_box(x0, y0, x1, y1)
            corners_m = to_map(np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]))
            lats = lat0 + corners_m[:, 1] / mlat
            lons = lon0 + corners_m[:, 0] / mlon
            s, n = float(lats.min()), float(lats.max())
            w, e = float(lons.min()), float(lons.max())
        else:
            tr_m = to_map(pts[::4])
            lats = lat0 + tr_m[:, 1] / mlat
            lons = lon0 + tr_m[:, 0] / mlon
            s, n = float(lats.min()) - 0.006, float(lats.max()) + 0.006
            w, e = float(lons.min()) - 0.008, float(lons.max()) + 0.008
            pad = 700.0
            zona = geo_box(float(pts[:, 0].min()) - pad, float(pts[:, 1].min()) - pad, float(pts[:, 0].max()) + pad, float(pts[:, 1].max()) + pad)

        cache_op = os.path.join(cache_dir, f"overpass-entorno-{cid}.json")
        body = None
        if os.path.exists(cache_op):
            try:
                tmp_body = json.load(open(cache_op, encoding="utf8"))
                if tmp_body.get("elements"):
                    body = tmp_body
            except Exception:
                body = None

        if body is None:
            q = (
                f"[out:json][timeout:45];("
                f'way["landuse"="forest"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["landuse"="forest"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["natural"="wood"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["natural"="wood"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["landuse"~"meadow|grass|farmland|residential|industrial|commercial|recreation_ground|village_green"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["landuse"~"meadow|grass|farmland|residential|industrial|commercial|recreation_ground"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["natural"~"grassland|water|scrub|heath"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["natural"="water"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["waterway"="riverbank"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["waterway"="riverbank"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["amenity"="parking"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["amenity"="parking"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["area"="yes"]["highway"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["name"~"paddock",i]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'relation["name"~"paddock",i]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f'way["highway"~"secondary|tertiary|unclassified|service|track|path|footway|cycleway"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});'
                f");out geom;"
            )
            data = urllib.parse.urlencode({"data": q}).encode("utf8")
            for url in OVERPASS_URLS:
                try:
                    req = urllib.request.Request(url, data=data, headers={"User-Agent": "muro-de-boxes/1.0"})
                    with urllib.request.urlopen(req, timeout=50) as r:
                        raw_bytes = r.read()
                    parsed = json.loads(raw_bytes.decode("utf8"))
                    if parsed.get("elements"):
                        with open(cache_op, "wb") as fc:
                            fc.write(raw_bytes)
                        body = parsed
                        break
                except Exception:
                    continue
        if not body or not body.get("elements"):
            return [], []

        def ll_a_juego(coords_ll: list[tuple[float, float]]) -> Any:
            arr = np.column_stack([[(lon - lon0) * mlon for _, lon in coords_ll], [(lat - lat0) * mlat for lat, _ in coords_ll]])
            return from_map(arr)

        def poly_desde_el(el: dict[str, Any]) -> Any | None:
            et = el.get("type")
            if et == "way" and el.get("geometry") and len(el["geometry"]) >= 3:
                coords = [(float(pt["lat"]), float(pt["lon"])) for pt in el["geometry"] if pt is not None]
                if len(coords) >= 3:
                    p = geo.make_valid(Polygon(ll_a_juego(coords))).buffer(0)
                    return p if not p.is_empty else None
            elif et == "relation" and el.get("members"):
                o_segs, i_segs = [], []
                for mem in el["members"]:
                    if mem.get("type") != "way" or not mem.get("geometry"):
                        continue
                    seg = [(float(pt["lat"]), float(pt["lon"])) for pt in mem["geometry"] if pt is not None]
                    if len(seg) < 2:
                        continue
                    if mem.get("role") == "inner":
                        i_segs.append(seg)
                    else:
                        o_segs.append(seg)
                outers = [ll_a_juego(r) for r in ent.stitch_rings(o_segs) if len(r) >= 3]
                if not outers:
                    return None
                p_out = unary_union([geo.make_valid(Polygon(r)).buffer(0) for r in outers])
                inners = [ll_a_juego(r) for r in ent.stitch_rings(i_segs) if len(r) >= 3]
                if inners:
                    p_in = unary_union([geo.make_valid(Polygon(r)).buffer(0) for r in inners])
                    p_out = p_out.difference(p_in)
                p_out = geo.make_valid(p_out).buffer(0)
                return p_out if not p_out.is_empty else None
            return None

        cerca_pista = zona & LineString(pts).buffer(480.0)
        cats: dict[str, list[Any]] = {k: [] for k in ("bosque", "agua", "paddock", "aparcamiento", "camino", "urbano", "campo", "prado")}
        vias_mayores: list[Any] = []
        vias_menores: list[Any] = []

        for el in body.get("elements", []):
            tg = el.get("tags", {})
            lu = tg.get("landuse", "")
            nat = tg.get("natural", "")
            am = tg.get("amenity", "")
            hw = tg.get("highway", "")
            nm = (tg.get("name", "") + " " + tg.get("description", "")).lower()

            if lu == "forest" or nat == "wood":
                p = poly_desde_el(el)
                if p:
                    cats["bosque"].append(p)
                continue
            if nat == "water" or tg.get("waterway") == "riverbank" or lu == "reservoir":
                p = poly_desde_el(el)
                if p:
                    cats["agua"].append(p)
                continue
            if "paddock" in nm or (am == "parking" and tg.get("sport") == "motor") or (hw == "raceway" and tg.get("area") == "yes"):
                p = poly_desde_el(el)
                if p:
                    cats["paddock"].append(p)
                continue
            if am == "parking":
                p = poly_desde_el(el)
                if p:
                    cats["aparcamiento"].append(p)
                continue
            if hw == "pedestrian" and tg.get("area") == "yes":
                p = poly_desde_el(el)
                if p:
                    cats["camino"].append(p)
                continue
            if el.get("type") == "way" and hw and el.get("geometry") and len(el["geometry"]) >= 2:
                xy = ll_a_juego([(float(pt["lat"]), float(pt["lon"])) for pt in el["geometry"] if pt is not None])
                if len(xy) >= 2:
                    ls = LineString(xy)
                    if ls.intersects(cerca_pista):
                        if hw in ("secondary", "tertiary", "unclassified", "service"):
                            vias_mayores.append(ls)
                        elif hw in ("track", "path", "footway", "cycleway"):
                            vias_menores.append(ls)
                continue
            if lu in ("residential", "industrial", "commercial"):
                p = poly_desde_el(el)
                if p:
                    cats["urbano"].append(p)
                continue
            if lu == "farmland":
                p = poly_desde_el(el)
                if p:
                    cats["campo"].append(p)
                continue
            if lu in ("meadow", "grass", "recreation_ground", "village_green") or nat in ("grassland", "scrub", "heath"):
                p = poly_desde_el(el)
                if p:
                    cats["prado"].append(p)

        if vias_mayores:
            cats["camino"].append(unary_union([l.buffer(4.0, cap_style="round", join_style="round") for l in vias_mayores]))
        if vias_menores:
            cats["camino"].append(unary_union([l.buffer(2.2, cap_style="round", join_style="round") for l in vias_menores]))

        bosques_osm: list[dict[str, Any]] = []
        if cats["bosque"]:
            u_bosque = unary_union(cats["bosque"]) & zona
            excl_list = cats["paddock"] + cats["aparcamiento"] + cats["agua"]
            if excl_list:
                u_bosque = u_bosque.difference(unary_union(excl_list))
            u_bosque = u_bosque.simplify(3.5, preserve_topology=True)
            piezas_b = sorted(
                (p for p in _descomponer_sin_huecos(u_bosque) if p.area >= 1200.0),
                key=lambda g: -g.area,
            )
            for pol in piezas_b:
                cpts = _coords_poligono(pol, dec=1, evitar_envelope=True)
                if len(cpts) >= 3:
                    bosques_osm.append({
                        "poligono": cpts,
                        "alturaMedia": 18.0,
                        "densidad": 0.85,
                    })

        # Prioridad para usosSuelo (entorno.py toma el primer polígono que cubre cada vértice)
        cfg_usos = (
            ("agua", zona, 2.5, 250.0, 20),
            ("paddock", zona, 1.5, 150.0, 20),
            ("aparcamiento", zona, 2.5, 300.0, 60),
            ("camino", cerca_pista, 2.5, 450.0, 70),
            ("urbano", zona, 3.5, 1000.0, 60),
            ("campo", zona, 3.5, 900.0, 40),
            ("prado", zona, 3.0, 500.0, 70),
        )
        usos_suelo: list[dict[str, Any]] = []
        for tipo_u, recorte, tol_s, min_area, max_piezas in cfg_usos:
            if not cats[tipo_u]:
                continue
            u_geom = (unary_union(cats[tipo_u]) & recorte).simplify(tol_s, preserve_topology=True)
            piezas_u = sorted(
                (p for p in _descomponer_sin_huecos(u_geom) if p.area >= min_area),
                key=lambda g: -g.area,
            )[:max_piezas]
            for pol in piezas_u:
                cpts = _coords_poligono(pol, dec=1, evitar_envelope=False)
                if len(cpts) >= 3:
                    usos_suelo.append({"poligono": cpts, "tipo": tipo_u})

        return bosques_osm, usos_suelo
    except Exception as exc:
        print(f"Aviso --osm ({cid}): {exc}", file=sys.stderr)
        return [], []


def genera_circuito_src(cid: str, usar_osm: bool, cache_dir: str) -> dict[str, Any]:
    base = carga_base_ts(cid)
    env_path = os.path.join(ENV_DIR, f"{cid}.json")
    env = json.load(open(env_path, encoding="utf8")) if os.path.exists(env_path) else None

    vis = base["visual"]
    pitlane = construye_pitlane(base, env)
    pianos = [
        {
            "s0": float(k["s0"]),
            "s1": float(k["s1"]),
            "lado": int(k.get("side", 0)),
            **({"ancho": float(k["width"])} if k.get("width") is not None else {}),
            **({"estilo": str(k["style"])} if k.get("style") in ("flat", "sawtooth", "high") else {}),
            **({"colores": [int(c) for c in k["colors"]]} if k.get("colors") else {}),
            **({"astroturf": k["astroturf"]} if k.get("astroturf") is not None else {}),
        }
        for k in (vis.get("kerbZones") or [])
    ]
    overrides = [
        {
            "s0": float(b["s0"]),
            "s1": float(b["s1"]),
            "peralteRad": float(b["angle"]),
        }
        for b in (vis.get("bankings") or [])
    ]

    fuentes = [str(base.get("fuenteTrazado") or "Trazado del juego"), "trackVisuals.ts"]
    licencias = ["LGPL-3.0", "MIT"]
    if env and env.get("fuente"):
        fuentes.append(str(env["fuente"]))
        licencias.append("ODbL / CC-BY-4.0 (ver public/assets/LICENCIA-*.txt)")

    bosques_osm, usos_suelo = extrae_entorno_osm(cid, base, env, cache_dir) if usar_osm else ([], [])
    if (bosques_osm or usos_suelo) and not any("Overpass" in f for f in fuentes):
        fuentes.append("OpenStreetMap (Overpass API: usos del suelo y bosques)")
        if not any("ODbL" in lic for lic in licencias):
            licencias.append("ODbL")
    bosques = bosques_osm if bosques_osm else extrae_bosques_env(env)

    especiales: dict[str, Any] = {}
    if vis.get("tunnel"):
        especiales["tuneles"] = [vis["tunnel"]]
    if vis.get("overpass"):
        especiales["puentes"] = [vis["overpass"]]
    if vis.get("overArch"):
        especiales["arcos"] = [vis["overArch"]]

    escapatorias = extrae_escapatorias(base)
    muros = extrae_muros(base, escapatorias)
    edificios = extrae_edificios(base, env, pitlane)
    gradas = extrae_gradas(base, env, pitlane, escapatorias, muros, edificios)

    return {
        "version": 1,
        "id": cid,
        "metadatos": {
            "fuentes": fuentes,
            "licencias": licencias,
            "calibradoEn": dt.date.today().isoformat(),
            "errorEstimadoM": 1.5 if env else 3.0,
        },
        "georef": base["georef"],
        "pista": {"overrides": overrides},
        "pitlane": pitlane,
        "pianos": pianos,
        "escapatorias": escapatorias,
        "muros": muros,
        "gradas": gradas,
        "edificios": edificios,
        "entorno": {
            "bosques": bosques,
            "usosSuelo": usos_suelo,
            **({"especiales": especiales} if especiales else {}),
        },
        "camarasTv": [],
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera data/circuitos-src/<id>.json para un circuito.")
    ap.add_argument("cid", help="Identificador del circuito (p. ej. monza)")
    ap.add_argument("--osm", action="store_true", help="Descargar usos del suelo extra de Overpass")
    ap.add_argument("--cache", default=os.path.join(ROOT, ".cache-circuitos"), help="Carpeta de caché")
    ap.add_argument("--salida", help="Ruta de salida (por defecto data/circuitos-src/<id>.json)")
    args = ap.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = args.salida or os.path.join(OUT_DIR, f"{args.cid}.json")
    doc = genera_circuito_src(args.cid, args.osm, args.cache)
    with open(out_path, "w", encoding="utf8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print(
        f"{args.cid}: pit={len(doc['pitlane']['polilinea'])} pts, "
        f"escapatorias={len(doc['escapatorias'])}, muros={len(doc['muros'])}, "
        f"gradas={len(doc['gradas'])}, edificios={len(doc['edificios'])}, "
        f"bosques={len(doc['entorno']['bosques'])} -> {os.path.relpath(out_path, ROOT)}"
    )


if __name__ == "__main__":
    main()
