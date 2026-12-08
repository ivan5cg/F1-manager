#!/usr/bin/env python3
"""
Prepara las piezas de ropa del paddock (P3 de PLAN-PERSONAJES.md) desde los paquetes modulares CC0 de Quaternius:
Ultimate Modular Men Pack y Ultimate Modular Women Pack (carpeta `Individual Characters/glTF` de cada uno).

Todos los personajes de un mismo sexo comparten el mismo esqueleto (62 huesos, mismas matrices de reposo), así que
sus piezas se pueden combinar libremente: cabeza de uno, torso de otro, piernas y pies de otros dos.

Genera en --out (por defecto public/assets/paddock/personajes/):
  - ropa_hombre.glb  esqueleto + 1 malla por pieza (`<Personaje>_<Head|Body|Legs|Feet>`) + los 13 clips del juego (P5)
  - ropa_mujer.glb   lo mismo para las mujeres
  - ropa.json        piezas (triángulos y colores que usan), paleta de cada sexo, clips, pesos y hashes

Cada pieza es un único primitivo con POSITION, NORMAL, TEXCOORD_0, JOINTS_0 y WEIGHTS_0. La ropa no lleva texturas:
cada material del original es un color liso, y aquí cada material de cada pieza («Suit_Body:Black») se convierte en
una casilla de una paleta de 128 colores por sexo (U = (casilla + 0,5) / 128). Así se puede pintar la chaqueta sin
pintar el pantalón aunque en el original compartan material. En el juego se funden 4 piezas en una sola malla y se
pinta con una textura de paleta de 128x1 por combinación de colores (piel, pelo, colores de equipo…): una sola llamada
de dibujo por persona.

Las normales del original son planas (cada cara se ilumina aparte: aspecto facetado). Aquí se recalculan suaves,
respetando como aristas los ángulos de más de ANGULO_ARISTA, sin cambiar la geometría.

Uso:
  python scripts/prepara_personajes_modulares.py --hombres <carpeta glTF de hombres> --mujeres <carpeta glTF de mujeres>
  (añade --sin-draco para no comprimir; la compresión usa `npx @gltf-transform/cli draco`)
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import numpy as np

ANGULO_ARISTA = 70.0  # grados: entre caras con más ángulo que esto, la arista se mantiene marcada
ANCHO_PALETA = 128

# Personajes que se aprovechan (los de fantasía o ciencia ficción no pintan nada en un paddock de F1)
PERSONAJES = {
    "hombre": ["Adventurer", "Beach", "Casual_2", "Casual_Hoodie", "Farmer", "Punk", "Suit", "Swat", "Worker"],
    "mujer": ["Adventurer", "Casual", "Formal", "Punk", "SciFi", "Soldier", "Suit", "Worker"],
}
# Sufijo de la malla original → parte normalizada
PARTES = {"Head": "Head", "Body": "Body", "Legs": "Legs", "Pants": "Legs", "Feet": "Feet"}
# P5: los 14 clips del juego (animaciones.glb, de la Universal Animation Library) se pasan a este esqueleto.
# Hueso viejo (23 huesos) → hueso nuevo. `Hips` del nuevo (entre `Body` y `Abdomen`), los dedos y los polos de IK
# (`PT.*`) no tienen equivalente y se quedan en su postura de enlace. Los pies (`Foot.*`) son de IK: cuelgan de `Root`
# y se colocan al final de la pierna.
MAPA_HUESOS = {
    "DEF-hips": "Body", "DEF-spine.001": "Abdomen", "DEF-spine.002": "Torso", "DEF-spine.003": "Chest",
    "DEF-neck": "Neck", "DEF-head": "Head",
    "DEF-shoulder.L": "Shoulder.L", "DEF-upper_arm.L": "UpperArm.L", "DEF-forearm.L": "LowerArm.L", "DEF-hand.L": "Wrist.L",
    "DEF-shoulder.R": "Shoulder.R", "DEF-upper_arm.R": "UpperArm.R", "DEF-forearm.R": "LowerArm.R", "DEF-hand.R": "Wrist.R",
    "DEF-thigh.L": "UpperLeg.L", "DEF-shin.L": "LowerLeg.L", "DEF-foot.L": "Foot.L",
    "DEF-thigh.R": "UpperLeg.R", "DEF-shin.R": "LowerLeg.R", "DEF-foot.R": "Foot.R",
}
PIERNA_DE_PIE = {"Foot.L": "LowerLeg.L", "Foot.R": "LowerLeg.R"}
# Clips cuyos brazos salen de otro: en `sentado_hablar` original las manos van juntas sobre el pecho (queda raro);
# con los brazos de `sentado` apoyan las manos en los muslos y la cabeza y el tronco siguen hablando
BRAZOS_DE = {"sentado_hablar": "sentado"}
HUESOS_BRAZO = [f"DEF-{h}.{l}" for l in "LR" for h in ("shoulder", "upper_arm", "forearm", "hand")]
CLIP_REFERENCIA = "pose_t"  # postura en T del esqueleto viejo; el nuevo está en T en su postura de enlace

DT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


# ---------------------------------------------------------------- lectura de .gltf

def cargar_gltf(ruta: Path) -> tuple[dict[str, Any], list[bytes]]:
    g = json.loads(ruta.read_text(encoding="utf-8"))
    bufs = []
    for b in g["buffers"]:
        uri = b["uri"]
        bufs.append(base64.b64decode(uri.split(",", 1)[1]) if uri.startswith("data:") else (ruta.parent / uri).read_bytes())
    return g, bufs


def leer_accesor(g: dict[str, Any], bufs: list[bytes], i: int) -> np.ndarray:
    a = g["accessors"][i]
    n = NC[a["type"]]
    dt = np.dtype(DT[a["componentType"]])
    if "bufferView" not in a:
        return np.zeros((a["count"], n), dt)
    v = g["bufferViews"][a["bufferView"]]
    off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    item = n * dt.itemsize
    stride = v.get("byteStride", 0) or item
    raw = bufs[v["buffer"]]
    if stride == item:
        out = np.frombuffer(raw, dt, a["count"] * n, off).reshape(a["count"], n).copy()
    else:
        out = np.ndarray((a["count"], n), dt, raw, off, (stride, dt.itemsize)).copy()
    if a.get("normalized") and dt.kind in "ui":
        out = out.astype(np.float32) / np.iinfo(dt).max
    return out


def lineal_a_srgb_hex(c: list[float]) -> str:
    def f(x: float) -> int:
        x = min(1.0, max(0.0, x))
        s = 12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055
        return round(s * 255)
    return "#{:02x}{:02x}{:02x}".format(f(c[0]), f(c[1]), f(c[2]))


# ---------------------------------------------------------------- normales suaves con aristas

def normales_suaves(pos: np.ndarray, tris: np.ndarray, angulo: float) -> tuple[np.ndarray, np.ndarray]:
    """Devuelve (normal por esquina [T*3,3], grupo de posición por esquina [T*3]).

    Para cada esquina, suma las normales (ponderadas por área) de las caras que comparten su posición y forman con
    su cara un ángulo menor que `angulo`. Así se suaviza la superficie y se conservan las aristas vivas.
    """
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    fn = np.cross(b - a, c - a)  # longitud = 2 × área
    largo = np.linalg.norm(fn, axis=1, keepdims=True)
    fu = fn / np.maximum(largo, 1e-20)

    tam = float(np.ptp(pos, axis=0).max()) or 1.0
    q = np.round(pos / (tam * 1e-5)).astype(np.int64)
    _, grupo_v = np.unique(q, axis=0, return_inverse=True)
    grupo_v = grupo_v.reshape(-1)

    esquinas_v = tris.reshape(-1)
    esquinas_t = np.repeat(np.arange(len(tris)), 3)
    grupo_c = grupo_v[esquinas_v]

    orden = np.argsort(grupo_c, kind="stable")
    cortes = np.flatnonzero(np.diff(grupo_c[orden])) + 1
    normales = np.zeros((len(esquinas_v), 3), np.float64)
    cos_lim = math.cos(math.radians(angulo))
    for bloque in np.split(orden, cortes):
        ts = esquinas_t[bloque]
        u = fu[ts]
        dots = u @ u.T
        pesos = (dots >= cos_lim).astype(np.float64)
        normales[bloque] = pesos @ fn[ts]
    largo_n = np.linalg.norm(normales, axis=1, keepdims=True)
    # si todo se anula (caras opuestas), la normal de la propia cara
    sin_dato = largo_n[:, 0] < 1e-20
    normales[sin_dato] = fu[esquinas_t[sin_dato]]
    largo_n[sin_dato] = 1.0
    return (normales / largo_n).astype(np.float32), grupo_c


# ---------------------------------------------------------------- piezas

def preparar_pieza(
    g: dict[str, Any], bufs: list[bytes], malla: dict[str, Any], casilla: dict[str, int]
) -> dict[str, np.ndarray]:
    """Junta los primitivos de una malla en uno solo con la casilla de paleta de cada material en U."""
    pos_l, jnt_l, wgt_l, u_l, tri_l = [], [], [], [], []
    base = 0
    for p in malla["primitives"]:
        at = p["attributes"]
        pos = leer_accesor(g, bufs, at["POSITION"]).astype(np.float32)
        jnt = leer_accesor(g, bufs, at["JOINTS_0"]).astype(np.uint16)
        wgt = leer_accesor(g, bufs, at["WEIGHTS_0"]).astype(np.float32)
        idx = leer_accesor(g, bufs, p["indices"]).reshape(-1, 3).astype(np.int64) if "indices" in p \
            else np.arange(len(pos)).reshape(-1, 3)
        nombre_mat = g["materials"][p["material"]]["name"]
        pos_l.append(pos)
        jnt_l.append(jnt)
        wgt_l.append(wgt)
        u_l.append(np.full(len(pos), (casilla[nombre_mat] + 0.5) / ANCHO_PALETA, np.float32))
        tri_l.append(idx + base)
        base += len(pos)
    pos = np.concatenate(pos_l)
    jnt = np.concatenate(jnt_l)
    wgt = np.concatenate(wgt_l)
    u = np.concatenate(u_l)
    tris = np.concatenate(tri_l)
    # quitar triángulos degenerados
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    tris = tris[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12]

    nor_c, grupo_c = normales_suaves(pos, tris, ANGULO_ARISTA)
    v_c = tris.reshape(-1)
    # soldar esquinas con los mismos atributos (posición, normal, casilla, huesos y pesos)
    wq = np.round(wgt[v_c] * 1000).astype(np.int64)
    clave = np.concatenate(
        [grupo_c[:, None], np.round(nor_c * 1000).astype(np.int64), np.round(u[v_c] * ANCHO_PALETA * 2).astype(np.int64)[:, None],
         jnt[v_c].astype(np.int64), wq],
        axis=1,
    )
    _, primero, inverso = np.unique(clave, axis=0, return_index=True, return_inverse=True)
    inverso = inverso.reshape(-1)
    vc_pri = v_c[primero]
    w = wgt[vc_pri]
    w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    return {
        "pos": pos[vc_pri],
        "nor": nor_c[primero],
        "uv": np.stack([u[vc_pri], np.full(len(primero), 0.5, np.float32)], axis=1),
        "jnt": jnt[vc_pri],
        "wgt": w.astype(np.float32),
        "idx": inverso.astype(np.uint32),
    }


# ---------------------------------------------------------------- escritura de .glb

class Glb:
    def __init__(self) -> None:
        self.bin = bytearray()
        self.views: list[dict[str, Any]] = []
        self.accs: list[dict[str, Any]] = []

    def accesor(self, arr: np.ndarray, tipo: str, objetivo: int | None = None, minmax: bool = False) -> int:
        arr = np.ascontiguousarray(arr)
        comp = {np.dtype(np.float32): 5126, np.dtype(np.uint32): 5125, np.dtype(np.uint16): 5123,
                np.dtype(np.uint8): 5121}[arr.dtype]
        while len(self.bin) % 4:
            self.bin.append(0)
        vista = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": arr.nbytes}
        if objetivo:
            vista["target"] = objetivo
        self.bin += arr.tobytes()
        self.views.append(vista)
        n = arr.shape[0]
        acc: dict[str, Any] = {"bufferView": len(self.views) - 1, "componentType": comp, "count": n, "type": tipo}
        if minmax:
            plano = arr.reshape(n, -1)
            acc["min"] = plano.min(axis=0).tolist()
            acc["max"] = plano.max(axis=0).tolist()
        self.accs.append(acc)
        return len(self.accs) - 1

    def escribir(self, ruta: Path, gltf: dict[str, Any]) -> None:
        gltf["buffers"] = [{"byteLength": len(self.bin)}]
        gltf["bufferViews"] = self.views
        gltf["accessors"] = self.accs
        js = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        js += b" " * (-len(js) % 4)
        binario = bytes(self.bin) + b"\0" * (-len(self.bin) % 4)
        total = 12 + 8 + len(js) + 8 + len(binario)
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_bytes(
            struct.pack("<III", 0x46546C67, 2, total)
            + struct.pack("<II", len(js), 0x4E4F534A) + js
            + struct.pack("<II", len(binario), 0x004E4942) + binario
        )


# ---------------------------------------------------------------- matemáticas de rotaciones

def quat_a_mat(q: np.ndarray) -> np.ndarray:
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def mat_a_quat(m: np.ndarray) -> np.ndarray:
    t = np.trace(m)
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        q = [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        q = [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        q = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]
    q = np.array(q)
    return q / np.linalg.norm(q)


def slerp(a: np.ndarray, b: np.ndarray, f: float) -> np.ndarray:
    d = float(np.dot(a, b))
    if d < 0:
        b, d = -b, -d
    if d > 0.9995:
        r = a + f * (b - a)
        return r / np.linalg.norm(r)
    th = math.acos(d)
    return (math.sin((1 - f) * th) * a + math.sin(f * th) * b) / math.sin(th)


def matriz(t: Any, q: Any) -> np.ndarray:
    m = np.eye(4)
    m[:3, :3] = quat_a_mat(np.asarray(q, float))
    m[:3, 3] = t
    return m


def leer_glb(ruta: Path) -> tuple[dict[str, Any], list[bytes]]:
    b = ruta.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    g = json.loads(b[20:20 + n])
    o = 20 + n
    m = struct.unpack("<I", b[o:o + 4])[0]
    return g, [b[o + 8:o + 8 + m]]


# ---------------------------------------------------------------- P5: pasar las animaciones al esqueleto nuevo

def retargetear(ruta_anims: Path, nombres: list[str], padre: list[int], enlace: np.ndarray) -> list[dict[str, Any]]:
    """Pasa los clips de animaciones.glb (23 huesos) al esqueleto nuevo.

    nombres/padre/enlace: huesos del esqueleto nuevo en orden de la skin (padre antes que hijo; -1 = armadura) y sus
    matrices de mundo en la postura de enlace (que es una T, como el clip `pose_t` del viejo).

    Para cada hueso con equivalente: giro en el mundo respecto a la T del viejo, aplicado sobre la T del nuevo
    (R_nuevo = R_viejo(t) · R_viejo(T)ᵀ · R_nuevo(enlace)). La cadera se desplaza como la vieja, escalada por la
    diferencia de altura; los pies de IK se colocan al final de la pierna. Devuelve, por clip, tiempos y canales
    (índice de hueso, "rotation" o "translation", valores).
    """
    g, bufs = leer_glb(ruta_anims)
    nodos = g["nodes"]
    padre_v = {c: i for i, n in enumerate(nodos) for c in n.get("children", [])}
    orden_v: list[int] = []
    def dfs(i: int) -> None:
        orden_v.append(i)
        for c in nodos[i].get("children", []):
            dfs(c)
    for r in g["scenes"][g.get("scene", 0)]["nodes"]:
        dfs(r)
    idx_v = {n["name"]: i for i, n in enumerate(nodos)}
    idx_n = {n: i for i, n in enumerate(nombres)}
    reposo_v = {i: (np.asarray(n.get("translation", [0, 0, 0]), float), np.asarray(n.get("rotation", [0, 0, 0, 1]), float))
                for i, n in enumerate(nodos)}

    def muestreador(a: dict[str, Any]) -> tuple[np.ndarray, Any]:
        canales = []
        tiempos = set()
        for ch in a["channels"]:
            smp = a["samplers"][ch["sampler"]]
            if smp.get("interpolation", "LINEAR") == "CUBICSPLINE":
                raise SystemExit(f"{a['name']}: interpolación CUBICSPLINE no soportada")
            t = leer_accesor(g, bufs, smp["input"])[:, 0].astype(float)
            v = leer_accesor(g, bufs, smp["output"]).astype(float)
            canales.append((ch["target"]["node"], ch["target"]["path"], t, v, smp.get("interpolation", "LINEAR")))
            tiempos.update(np.round(t, 4).tolist())
        def local(tt: float) -> dict[int, tuple[np.ndarray, np.ndarray]]:
            res = dict(reposo_v)
            for nodo, ruta, t, v, interp in canales:
                k = int(np.searchsorted(t, tt, side="right")) - 1
                if k < 0:
                    val = v[0]
                elif k >= len(t) - 1 or interp == "STEP":
                    val = v[min(k, len(t) - 1)]
                else:
                    f = (tt - t[k]) / max(t[k + 1] - t[k], 1e-9)
                    val = slerp(v[k], v[k + 1], f) if ruta == "rotation" else v[k] + f * (v[k + 1] - v[k])
                tr, rot = res[nodo]
                res[nodo] = (val, rot) if ruta == "translation" else (tr, val)
            return res
        return np.array(sorted(tiempos)), local

    def mundo_v(loc: dict[int, tuple[np.ndarray, np.ndarray]]) -> dict[int, np.ndarray]:
        w: dict[int, np.ndarray] = {}
        for i in orden_v:
            m = matriz(*loc[i])
            w[i] = w[padre_v[i]] @ m if i in padre_v else m
        return w

    ref = next(a for a in g["animations"] if a["name"] == CLIP_REFERENCIA)
    _, loc_ref = muestreador(ref)
    w_ref = mundo_v(loc_ref(0.0))
    cadera_v = w_ref[idx_v["DEF-hips"]][:3, 3]
    escala = enlace[idx_n["Body"]][1, 3] / cadera_v[1]  # altura de cadera nueva / vieja

    # enlace local de cada hueso nuevo (postura de reposo) y desfase del pie respecto a la pierna
    local_enlace = [np.linalg.inv(enlace[p]) @ enlace[i] if p >= 0 else enlace[i] for i, p in enumerate(padre)]
    desfase_pie = {pie: (np.linalg.inv(enlace[idx_n[pierna]]) @ enlace[idx_n[pie]])[:3, 3]
                   for pie, pierna in PIERNA_DE_PIE.items()}
    de_nuevo_a_viejo = {idx_n[n]: idx_v[v] for v, n in MAPA_HUESOS.items()}
    rot_ref_inv = {j: w_ref[v][:3, :3].T for j, v in de_nuevo_a_viejo.items()}

    por_nombre = {a["name"]: a for a in g["animations"]}
    clips = []
    for a in g["animations"]:
        if a["name"] == CLIP_REFERENCIA:
            continue
        tiempos, loc = muestreador(a)
        if a["name"] in BRAZOS_DE:
            t_brazos, loc_brazos = muestreador(por_nombre[BRAZOS_DE[a["name"]]])
            dur_brazos = float(t_brazos[-1]) or 1.0
            loc_cuerpo = loc
            def loc(tt: float, _c=loc_cuerpo, _b=loc_brazos, _d=dur_brazos) -> dict[int, tuple[np.ndarray, np.ndarray]]:
                res = _c(tt)
                brazos = _b(tt % _d)
                for h in HUESOS_BRAZO:
                    res[idx_v[h]] = brazos[idx_v[h]]
                return res
        rot = {j: [] for j in de_nuevo_a_viejo}
        tra = {idx_n["Body"]: [], idx_n["Foot.L"]: [], idx_n["Foot.R"]: []}
        for tt in tiempos:
            wv = mundo_v(loc(tt))
            w = [np.eye(4)] * len(nombres)
            pies = []
            for i, p in enumerate(padre):
                mp = w[p] if p >= 0 else np.eye(4)
                if nombres[i] in PIERNA_DE_PIE:
                    pies.append(i)
                    continue
                m = mp @ local_enlace[i]
                if i in de_nuevo_a_viejo:
                    v = de_nuevo_a_viejo[i]
                    m = m.copy()
                    m[:3, :3] = wv[v][:3, :3] @ rot_ref_inv[i] @ enlace[i][:3, :3]
                    if nombres[i] == "Body":
                        m[:3, 3] = enlace[i][:3, 3] + escala * (wv[v][:3, 3] - cadera_v)
                w[i] = m
            for i in pies:  # después de las piernas
                v = de_nuevo_a_viejo[i]
                pierna = w[idx_n[PIERNA_DE_PIE[nombres[i]]]]
                m = np.eye(4)
                m[:3, :3] = wv[v][:3, :3] @ rot_ref_inv[i] @ enlace[i][:3, :3]
                m[:3, 3] = (pierna @ np.append(desfase_pie[nombres[i]], 1.0))[:3]
                w[i] = m
            for j in rot:
                p = padre[j]
                l = (np.linalg.inv(w[p]) @ w[j]) if p >= 0 else w[j]
                q = mat_a_quat(l[:3, :3])
                if rot[j] and float(np.dot(rot[j][-1], q)) < 0:
                    q = -q  # continuidad del signo para que la interpolación no dé la vuelta larga
                rot[j].append(q)
                if j in tra:
                    tra[j].append(l[:3, 3])
        canales = [(j, "rotation", np.array(v, np.float32)) for j, v in rot.items()]
        canales += [(j, "translation", np.array(v, np.float32)) for j, v in tra.items()]
        clips.append({"name": a["name"], "tiempos": tiempos.astype(np.float32), "canales": canales})
    return clips


def construir_sexo(carpeta: Path, sexo: str, salida: Path, ruta_anims: Path) -> dict[str, Any]:
    ficheros = [carpeta / f"{p}.gltf" for p in PERSONAJES[sexo]]
    faltan = [str(f) for f in ficheros if not f.exists()]
    if faltan:
        raise SystemExit(f"Faltan ficheros: {faltan}")

    # paleta: una casilla por cada material de cada pieza («Suit_Body:Black» y «Suit_Legs:Black» son casillas
    # distintas), para poder pintar la chaqueta sin pintar también el pantalón y los zapatos
    paleta: dict[str, str] = {}
    for f in ficheros:
        g = json.loads(f.read_text(encoding="utf-8"))
        for n in g["nodes"]:
            sufijo = n.get("name", "").rsplit("_", 1)[-1]
            if "mesh" not in n or sufijo not in PARTES:
                continue
            for p in g["meshes"][n["mesh"]]["primitives"]:
                m = g["materials"][p["material"]]
                clave = f"{f.stem}_{PARTES[sufijo]}:{m['name']}"
                paleta.setdefault(clave, lineal_a_srgb_hex(m["pbrMetallicRoughness"]["baseColorFactor"]))
    nombres_paleta = list(paleta)
    if len(nombres_paleta) > ANCHO_PALETA:
        raise SystemExit(f"{sexo}: {len(nombres_paleta)} casillas, más que la paleta ({ANCHO_PALETA})")
    casilla_global = {n: i for i, n in enumerate(nombres_paleta)}

    # esqueleto y clips: del primer personaje (todos son iguales)
    g0, b0 = cargar_gltf(ficheros[0])
    skin0 = g0["skins"][0]
    articulaciones = skin0["joints"]
    raiz = g0["scenes"][0]["nodes"][0]  # CharacterArmature
    viejo_a_nuevo = {raiz: 0}
    for j in articulaciones:
        viejo_a_nuevo[j] = len(viejo_a_nuevo)

    ibm = leer_accesor(g0, b0, skin0["inverseBindMatrices"]).astype(np.float32)
    # postura de enlace (mundo) de cada hueso: los nodos del original están en el primer fotograma de alguna
    # animación, así que se ponen en la de enlace para que los huesos sin animar (dedos, IK) queden en reposo
    enlace = np.linalg.inv(ibm.reshape(-1, 4, 4).transpose(0, 2, 1).astype(float))
    pos_en_skin = {j: k for k, j in enumerate(articulaciones)}
    padre_orig = {c: i for i, n in enumerate(g0["nodes"]) for c in n.get("children", [])}
    padre_skin = [pos_en_skin.get(padre_orig.get(j, -1), -1) for j in articulaciones]
    if any(p >= k for k, p in enumerate(padre_skin)):
        raise SystemExit("Los huesos de la skin no están en orden padre → hijo")

    glb = Glb()
    nodos: list[dict[str, Any]] = []
    for viejo in [raiz] + articulaciones:
        n = g0["nodes"][viejo]
        nuevo: dict[str, Any] = {"name": n["name"]}
        if viejo == raiz:
            nuevo.update({k: n[k] for k in ("translation", "rotation", "scale") if k in n})
        else:
            k = pos_en_skin[viejo]
            p = padre_skin[k]
            loc = np.linalg.inv(enlace[p]) @ enlace[k] if p >= 0 else enlace[k]
            nuevo["translation"] = [round(float(x), 6) for x in loc[:3, 3]]
            nuevo["rotation"] = [round(float(x), 7) for x in mat_a_quat(loc[:3, :3])]
        hijos = [viejo_a_nuevo[h] for h in n.get("children", []) if h in viejo_a_nuevo]
        if hijos:
            nuevo["children"] = hijos
        nodos.append(nuevo)
    skin = {"joints": [viejo_a_nuevo[j] for j in articulaciones], "skeleton": viejo_a_nuevo[articulaciones[0]],
            "inverseBindMatrices": glb.accesor(ibm, "MAT4")}

    mallas: list[dict[str, Any]] = []
    piezas: list[dict[str, Any]] = []
    for f in ficheros:
        g, bufs = cargar_gltf(f)
        for n in g["nodes"]:
            if "mesh" not in n:
                continue
            sufijo = n["name"].rsplit("_", 1)[-1]
            if sufijo not in PARTES:
                continue  # armas, mochila
            parte = PARTES[sufijo]
            nombre = f"{f.stem}_{parte}"
            malla = g["meshes"][n["mesh"]]
            casilla = {k.split(":", 1)[1]: i for k, i in casilla_global.items() if k.startswith(nombre + ":")}
            d = preparar_pieza(g, bufs, malla, casilla)
            idx = d["idx"].astype(np.uint16) if len(d["pos"]) < 65536 else d["idx"]
            prim = {
                "attributes": {
                    "POSITION": glb.accesor(d["pos"], "VEC3", 34962, minmax=True),
                    "NORMAL": glb.accesor(d["nor"], "VEC3", 34962),
                    "TEXCOORD_0": glb.accesor(d["uv"], "VEC2", 34962),
                    "JOINTS_0": glb.accesor(d["jnt"].astype(np.uint8), "VEC4", 34962),
                    "WEIGHTS_0": glb.accesor(d["wgt"], "VEC4", 34962),
                },
                "indices": glb.accesor(idx, "SCALAR", 34963),
                "material": 0,
            }
            mallas.append({"name": nombre, "primitives": [prim]})
            nodos.append({"name": nombre, "mesh": len(mallas) - 1, "skin": 0})
            nodos[0].setdefault("children", []).append(len(nodos) - 1)
            usados = sorted({g["materials"][p["material"]]["name"] for p in malla["primitives"]})
            piezas.append({"nombre": nombre, "personaje": f.stem, "parte": parte, "tris": int(len(d["idx"]) // 3),
                           "vertices": int(len(d["pos"])), "colores": usados})

    # P5: los 14 clips del juego, pasados a este esqueleto (nodo = 1 + índice del hueso en la skin)
    anims = []
    nombres = [g0["nodes"][j]["name"] for j in articulaciones]
    for c in retargetear(ruta_anims, nombres, padre_skin, enlace):
        entrada = glb.accesor(c["tiempos"], "SCALAR", minmax=True)
        samplers, canales = [], []
        for j, ruta, valores in c["canales"]:
            samplers.append({"input": entrada, "output": glb.accesor(valores, "VEC4" if ruta == "rotation" else "VEC3"),
                             "interpolation": "LINEAR"})
            canales.append({"sampler": len(samplers) - 1, "target": {"node": 1 + j, "path": ruta}})
        anims.append({"name": c["name"], "samplers": samplers, "channels": canales})

    gltf = {
        "asset": {"version": "2.0", "generator": "prepara_personajes_modulares.py (Quaternius CC0)"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": nodos,
        "meshes": mallas,
        "skins": [skin],
        "materials": [{"name": "Paleta", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1],
                                                                  "metallicFactor": 0.08, "roughnessFactor": 0.72}}],
        "animations": anims,
    }
    glb.escribir(salida, gltf)
    return {
        "glb": salida.name,
        "paleta": [{"pieza": n.split(":")[0], "material": n.split(":")[1], "color": paleta[n]} for n in nombres_paleta],
        "piezas": piezas,
        "clips": [a["name"] for a in anims],
        "huesos": len(articulaciones),
    }


def comprimir_draco(ruta: Path) -> None:
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if not npx:
        raise SystemExit("No encuentro npx para comprimir con Draco (o usa --sin-draco)")
    with tempfile.TemporaryDirectory() as tmp:
        dst = Path(tmp) / ruta.name
        r = subprocess.run([npx, "--yes", "@gltf-transform/cli", "draco", str(ruta), str(dst), "--method", "edgebreaker"],
                           capture_output=True, text=True)
        if r.returncode != 0 or not dst.exists():
            raise SystemExit(f"Falló la compresión Draco de {ruta.name}:\n{r.stdout}\n{r.stderr}")
        shutil.copyfile(dst, ruta)


def main() -> None:
    ap = argparse.ArgumentParser(description="Prepara las piezas de ropa modulares de Quaternius para el paddock.")
    ap.add_argument("--hombres", required=True, help="Carpeta glTF de Ultimate Modular Men Pack (Individual Characters)")
    ap.add_argument("--mujeres", required=True, help="Carpeta glTF de Ultimate Modular Women Pack (Individual Characters)")
    ap.add_argument("--out", default="public/assets/paddock/personajes", help="Carpeta de salida")
    ap.add_argument("--sin-draco", action="store_true", help="No comprimir con Draco")
    ap.add_argument("--animaciones", default="public/assets/paddock/personajes/animaciones.glb",
                    help="Clips del juego (Universal Animation Library) que se pasan al esqueleto nuevo")
    args = ap.parse_args()

    out = Path(args.out)
    info: dict[str, Any] = {
        "version": 1,
        "fuente": "Quaternius Ultimate Modular Men Pack + Ultimate Modular Women Pack (CC0 1.0)",
        "anchoPaleta": ANCHO_PALETA,
        "anguloArista": ANGULO_ARISTA,
    }
    for sexo, carpeta in (("hombre", args.hombres), ("mujer", args.mujeres)):
        ruta = out / f"ropa_{sexo}.glb"
        datos = construir_sexo(Path(carpeta), sexo, ruta, Path(args.animaciones))
        kb_sin = ruta.stat().st_size / 1024
        if not args.sin_draco:
            comprimir_draco(ruta)
        datos["kb"] = round(ruta.stat().st_size / 1024, 1)
        datos["hash"] = hashlib.sha256(ruta.read_bytes()).hexdigest()[:12]
        info[sexo] = datos
        tris = sum(p["tris"] for p in datos["piezas"])
        print(f"  {ruta.name}: {len(datos['piezas'])} piezas, {tris} triángulos, {len(datos['paleta'])} colores, "
              f"{len(datos['clips'])} clips · {kb_sin:.0f} KB → {datos['kb']:.0f} KB")
    (out / "ropa.json").write_text(json.dumps(info, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Generado en {out}")


if __name__ == "__main__":
    main()
