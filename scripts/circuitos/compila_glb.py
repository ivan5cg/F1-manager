"""Compila un circuito v1. Desde la raíz, con Blender y Node en PATH y npm ci:

    python -m pip install numpy==1.26.4 shapely==2.1.2
    python scripts/circuitos/compila_glb.py monza --capturas ruta/de/control

El Python externo recorta en metros con GEOS. Blender solo necesita su NumPy
incluido. Se exige Blender 5.3.1. Para reproducir los mismos bytes usa las mismas
versiones de Python (3.11), NumPy y GEOS. No se publica nada si la compresión o la
validación falla. La actualización conjunta en Windows requiere NTFS con TxF.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile

import numpy as np

from blender.geometria import Circuito
from blender.entorno import arquitectura, comprobar, muros, terreno

BASE = Path(__file__).resolve().parent
RAIZ = BASE.parents[1]
ASSETS = RAIZ / "public/assets"
NPX = shutil.which("npx") or "npx"
VERSION_BLENDER = "5.3.1"


def leer(path):
    return json.loads(path.read_text(encoding="utf8"))


def ejecutar(*args, **kwargs):
    return subprocess.run(args, cwd=RAIZ, check=True, **kwargs)


def blender(script, tmp):
    ejecutar(
        "blender",
        "--background",
        "--factory-startup",
        "--python-exit-code",
        "1",
        "--python",
        BASE / "blender" / script,
        "--",
        tmp,
    )


def medir(glb, mallas):
    datos = glb.read_bytes()
    longitud = struct.unpack_from("<I", datos, 12)[0]
    doc = json.loads(datos[20 : 20 + longitud])
    if doc.get("images") or doc.get("textures"):
        raise ValueError("Texturas incrustadas")
    tris, llamadas = [0, 0], [0, 0]
    encontrados = set()
    for nodo in doc["nodes"]:
        nombre = nodo["name"]
        for p in doc["meshes"][nodo["mesh"]]["primitives"]:
            mat = doc["materials"][p["material"]]["name"]
            encontrados.add((nombre, mat))
            if "KHR_draco_mesh_compression" not in p.get("extensions", {}):
                raise ValueError(f"{nombre} sin Draco")
            atributos = {"POSITION", "NORMAL", "TEXCOORD_0"}
            if nombre.startswith(("TERRENO", "BOSQUE")):
                atributos.add("COLOR_0")
            if not atributos.issubset(p["attributes"]):
                raise ValueError(f"{nombre} sin {atributos - set(p['attributes'])}")
            for lod in (0, 1):
                if not nombre.endswith(f"_LOD{1 - lod}"):
                    tris[lod] += doc["accessors"][p["indices"]]["count"] // 3
                    llamadas[lod] += 1
    if encontrados != set(mallas):
        raise ValueError(f"Primitivas inesperadas: {encontrados ^ set(mallas)}")
    if tris[0] > 250000 or tris[1] > 60000 or max(llamadas) > 35:
        raise ValueError(f"Exceso de presupuesto {tris}, llamadas {llamadas}")
    # Mismo identificador que scripts/pesados.ts.
    return dict(
        hashGlb=hashlib.sha1(datos).hexdigest()[:12],
        bytesGlb=len(datos),
        triangulosLod0=tris[0],
        triangulosLod1=tris[1],
        drawCalls=max(llamadas),
    )


def publicar(tmp, destino):
    # La primera instalación se hace por renombrado de directorio. En Windows
    # no se puede sustituir un directorio no vacío con os.replace.
    paquete = tmp / "paquete"
    paquete.mkdir()
    for nombre in ("circuito.glb", "meta.json"):
        (tmp / nombre).replace(paquete / nombre)
    anterior = tmp / "anterior"
    if destino.exists():
        if set(p.name for p in destino.iterdir()) - {"circuito.glb", "meta.json"}:
            raise ValueError(f"Hay otros archivos en {destino}")
        if os.name == "nt":
            from blender.publica_ntfs import sustituir

            sustituir(paquete, destino)
            return
        destino.rename(anterior)
    try:
        paquete.rename(destino)
    except BaseException:
        if anterior.exists():
            anterior.rename(destino)
        raise


def compilar(cid, tmp, capturas, tolerar_solapes=False):
    if tolerar_solapes and (not capturas or capturas.resolve().is_relative_to((RAIZ / "public").resolve())):
        raise ValueError("--tolerar-solapes requiere --capturas en una carpeta local fuera de public")
    fuente = RAIZ / f"data/circuitos-src/{cid}.json"
    version = ejecutar("blender", "--version", stdout=subprocess.PIPE, text=True).stdout.splitlines()[0]
    if version.strip() != f"Blender {VERSION_BLENDER}":
        raise ValueError(f"Se requiere Blender {VERSION_BLENDER}, se encontró {version}")
    ejecutar(NPX, "tsx", "scripts/circuitos/valida.ts", fuente)
    src = leer(fuente)
    base = json.loads(
        ejecutar(NPX, "tsx", "scripts/circuitos/exporta_visuals.ts", cid, stdout=subprocess.PIPE).stdout
    )
    if src["id"] != cid or any(abs(src["georef"][k] - v) > 0.01 for k, v in base["georef"].items()):
        raise ValueError("Georreferencia o identificador desactualizado")
    c = Circuito(
        src,
        base["pista"],
        leer(ASSETS / f"env-tracks/{cid}.json"),
    )
    pit = comprobar(c, tolerar_solapes)
    arquitectura(c)
    muros(c)
    c.escapatorias()
    borde = terreno(c)
    arrays = {}
    for (nombre, mat), vertices in c.mallas.items():
        a = np.array(vertices, dtype=np.float64)
        a[:, :2] -= c.origen
        if not np.isfinite(a).all():
            raise ValueError(f"Coordenadas inválidas en {nombre}")
        arrays[nombre + ":" + mat] = a.astype(np.float32)
    np.savez(tmp / "mallas.npz", **arrays)
    blender("exporta.py", tmp)
    ejecutar(
        NPX,
        "--yes",
        "--package=@gltf-transform/cli@4.5.1",
        "-c",
        "node scripts/circuitos/blender/draco.cjs",
        env={**os.environ, "DIRECTORIO_GLB": str(tmp)},
    )
    metricas = medir(tmp / "circuito.glb", c.mallas)
    print(metricas, flush=True)
    camaras = [
        dict(
            s0=a["s0"],
            s1=a["s1"],
            fov=a["fov"],
            pos=c.mundo((a["gx"], a["gy"]), c.altura(a["gx"], a["gy"]) + a["h"]),
        )
        for a in src["camarasTv"]
    ]
    meta = dict(
        version=1,
        id=cid,
        **metricas,
        georef=base["georef"],
        pista=dict(pasoM=c.ds, cotas=c.h.astype(np.float32).tolist(), peraltes=c.bank.tolist()),
        pitlane=pit,
        camarasTv=camaras,
        licencias=src["metadatos"]["licencias"],
    )
    if borde:
        meta["bosque"] = {"borde": borde}
    ruta = tmp / "meta.json"
    ruta.write_text(
        json.dumps(meta, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n",
        encoding="utf8",
        newline="\n",
    )
    if metricas["bytesGlb"] + ruta.stat().st_size > 5000000:
        raise ValueError("El paquete supera 5 MB")
    ejecutar(NPX, "tsx", "scripts/circuitos/valida.ts", ruta)
    if capturas:
        capturas.mkdir(parents=True, exist_ok=True)
        vistas = {
            "planta": ([0, 0, 0], max(np.ptp(c.xy, axis=0)) * 1.12),
            "boxes": (
                pit["cajones"][len(pit["cajones"]) // 2][:3]
                if pit["cajones"]
                else pit["puntos"][len(pit["puntos"]) // 2][:3],
                330,
            ),
        }
        if cid == "monza":
            for nombre, s, ancho in (("rettifilo", 950, 265), ("parabolica", 5220, 470)):
                i = round(s / c.ds)
                vistas[nombre] = (c.mundo(c.xy[i], c.h[i]), ancho)
        (tmp / "vistas.json").write_text(json.dumps([str(capturas.resolve()), vistas]), encoding="utf8")
        blender("capturas.py", tmp)
    if not tolerar_solapes:
        (ASSETS / "circuitos").mkdir(exist_ok=True)
        publicar(tmp, ASSETS / "circuitos" / cid)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("id")
    parser.add_argument("--capturas", type=Path)
    parser.add_argument("--tolerar-solapes", action="store_true",
                        help="Solo vista previa local con --capturas. Nunca publica el paquete.")
    args = parser.parse_args()
    if not re.fullmatch("[a-z0-9_-]+", args.id):
        parser.error("Identificador inválido")
    try:
        with tempfile.TemporaryDirectory(dir=RAIZ) as temporal:
            compilar(args.id, Path(temporal), args.capturas, args.tolerar_solapes)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
