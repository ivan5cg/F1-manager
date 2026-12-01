"""Comprueba que las piezas de los manifiestos cumplen el contrato de CONTRATO-RECURSOS.md.

    python3 scripts/blender/comprueba.py

No necesita Blender: lee los .glb directamente (las cifras de Draco están en el JSON del glTF).
Sale con código 1 si algo no cumple.
"""
from __future__ import annotations

import json
import os
import re
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GRUPOS = {"kit": os.path.join(ROOT, "public", "assets", "kit"), "paddock": os.path.join(ROOT, "public", "assets", "paddock")}

# mismos valores que kit.py (duplicados para no depender de Blender)
PRESUPUESTO = {"modulo": (3000, 60, 600), "edificio": (15000, 250, 3000), "interior": (40000, 600, None),
               "escena": (40000, 600, None), "mueble": (1500, 25, None)}
ANCLAS = ("SIG", "PUERTA", "USO", "SITIO", "CAM", "COCHE")
MAT_CONTRATO = re.compile(r"^(EQUIPO|EQUIPO_2|CRISTAL|PÚBLICO|LUZ|PANTALLA|ACENTO|RÓTULO_\d+)$")
NOMBRE_ANCLA = re.compile(r"^(SIG|NAV|(PUERTA|USO|SITIO|CAM)_[a-z0-9_]+|COCHE_\d+)$")
NOMBRE_CLAVE = re.compile(r"^[a-z0-9_]+/[a-z0-9_]+$")
NECESITAN_NAV = ("interior", "escena")


def lee_glb(ruta):
    with open(ruta, "rb") as f:
        b = f.read()
    if b[:4] != b"glTF":
        raise ValueError("no es un .glb")
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), len(b)


def revisa(grupo, clave, e, carpeta):
    fallos = []
    tipo = e.get("tipo")
    if not NOMBRE_CLAVE.match(clave):
        fallos.append("clave con caracteres no permitidos (minúsculas, números y _ con una /)")
    if tipo not in PRESUPUESTO:
        return [f"tipo desconocido: {tipo}"]
    max_tris, max_kb, max_lo = PRESUPUESTO[tipo]
    ruta = os.path.join(carpeta, e["glb"])
    if not os.path.exists(ruta):
        return [f"falta el archivo {e['glb']}"]
    j, peso = lee_glb(ruta)
    acc = j.get("accessors", [])
    tris, lo, hi = 0, [1e9] * 3, [-1e9] * 3
    for me in j.get("meshes", []):
        if me.get("name") == "NAV":
            continue
        for pr in me["primitives"]:
            if "indices" in pr:
                tris += acc[pr["indices"]]["count"] // 3
            pa = acc[pr["attributes"]["POSITION"]]
            for k in range(3):
                lo[k], hi[k] = min(lo[k], pa["min"][k]), max(hi[k], pa["max"][k])
    kb = peso / 1024
    if tris > max_tris:
        fallos.append(f"{tris} triángulos (máximo {max_tris} para {tipo})")
    if kb > max_kb:
        fallos.append(f"{kb:.0f} KB (máximo {max_kb} para {tipo})")
    if abs(tris - e.get("tris", -1)) > 0 or abs(kb - e.get("kb", -1)) > 1:
        fallos.append("el manifiesto no coincide con el archivo (vuelve a ejecutar construye.py)")
    if "lo" in e:
        rl = os.path.join(carpeta, e["lo"])
        if not os.path.exists(rl):
            fallos.append(f"falta {e['lo']}")
        elif max_lo is not None:
            jl, _ = lee_glb(rl)
            al = jl.get("accessors", [])
            tl = sum(al[p["indices"]]["count"] // 3 for m in jl.get("meshes", []) for p in m["primitives"] if "indices" in p)
            if tl > max_lo:
                fallos.append(f"_lo con {tl} triángulos (máximo {max_lo})")
    # materiales: los que van en mayúsculas tienen que ser del contrato o de fábrica conocidos
    for m in (m.get("name", "") for m in j.get("materials", [])):
        if m.upper() == m and m not in ("NAV",) and not MAT_CONTRATO.match(m) and not re.match(r"^[A-Z_]+$", m):
            fallos.append(f"material con nombre raro: {m}")
    # nodos: anclas bien escritas, sin duplicados (Blender añade .001)
    nodos = [n.get("name", "") for n in j.get("nodes", [])]
    for n in nodos:
        if "." in n:
            fallos.append(f"nodo duplicado o mal nombrado: {n}")
        elif n.split("_")[0] in ANCLAS + ("NAV",) and not NOMBRE_ANCLA.match(n):
            fallos.append(f"ancla mal escrita: {n}")
    # NAV donde toca
    if tipo in NECESITAN_NAV and "NAV" not in nodos:
        fallos.append("falta el suelo transitable NAV")
    if tipo in NECESITAN_NAV and not any(n.startswith("PUERTA_") for n in nodos):
        fallos.append("un interior o escena necesita al menos una PUERTA_")
    # origen: base en y = 0 (salvo enterrados); módulos que se encadenan con su extremo izquierdo en x = 0
    enterrado = e.get("enterrado", 0.0)
    # ("eje": el origen está en el eje de una rueda; "calzada": la pieza cuelga bajo la calzada de un puente)
    if e.get("origen") not in ("eje", "calzada") and lo[1] < -(enterrado + 0.15):
        fallos.append(f"la pieza baja a y = {lo[1]:.2f} (enterrado declarado: {enterrado})")
    if "SIG" in nodos:
        if abs(lo[0]) > 0.3:
            fallos.append(f"módulo encadenable con el extremo izquierdo en x = {lo[0]:.2f} (debe ser 0)")
    elif tipo in ("edificio", "mueble", "interior", "escena") and e.get("origen") != "pie":
        cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
        tam = max(hi[0] - lo[0], hi[2] - lo[2], 1)
        if abs(cx) > 0.25 * tam or abs(cz) > 0.25 * tam:
            fallos.append(f"origen lejos del centro de la planta ({cx:.1f}, {cz:.1f})")
    return fallos


def main():
    total, malas = 0, 0
    for grupo, carpeta in GRUPOS.items():
        ruta = os.path.join(carpeta, "manifest.json")
        if not os.path.exists(ruta):
            print(f"{grupo}: sin manifiesto")
            continue
        with open(ruta, encoding="utf-8") as f:
            man = json.load(f)
        for clave, e in man.get("piezas", {}).items():
            total += 1
            fallos = revisa(grupo, clave, e, carpeta)
            if fallos:
                malas += 1
                print(f"✗ {grupo}/{clave}")
                for x in fallos:
                    print(f"    {x}")
    print(f"{total - malas}/{total} piezas cumplen el contrato")
    sys.exit(1 if malas else 0)


if __name__ == "__main__":
    main()
