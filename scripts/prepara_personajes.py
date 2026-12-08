#!/usr/bin/env python3
"""
Prepara los recursos 3D de personajes y animaciones del paddock (Bloque 2 de PLAN-PADDOCK-3D.md).

HISTÓRICO: desde P6 de PLAN-PERSONAJES.md el juego usa los personajes vestidos de
scripts/prepara_personajes_modulares.py (ropa_hombre.glb, ropa_mujer.glb). De lo que genera este script solo
queda en el repo animaciones.glb, que es la fuente de los 13 clips que el script modular pasa al esqueleto nuevo.

Lee los paquetes CC0 de Quaternius:
  - Universal Base Characters [Standard] (cuerpos base hombre/mujer y peinados)
  - Universal Animation Library [Standard] (animaciones compartidas)

Genera en public/assets/paddock/personajes/:
  - cuerpo_hombre.glb   (1 único SkinnedMesh = 1 draw call, 23 huesos, paleta UV de 8 zonas)
  - cuerpo_mujer.glb    (1 único SkinnedMesh = 1 draw call, 23 huesos, paleta UV de 8 zonas)
  - pelos.glb           (4 peinados CC0 en espacio local de DEF-head: corto, rapado, largo, barba)
  - animaciones.glb     (14 clips compartidos para los 23 huesos, sin canales redundantes)
  - manifest.json       (versión, hash, triángulos, peso, clips, zonas y peinados)

Zonas de la paleta UV (8 texels en U = (zona + 0.5) / 8):
  0: PIEL        (cabeza, cuello, manos)
  1: EQUIPO      (polo / chaqueta / torso del mono)
  2: EQUIPO_2    (hombros / cuello / franja secundaria)
  3: MANGA_BAJA  (antebrazos: PIEL en polo manga corta, EQUIPO en mono manga larga)
  4: PANTALON    (piernas: oscuro en polo/chaqueta, EQUIPO en mono de piloto/mecánico)
  5: ZAPATOS     (pies)
  6: OJOS        (globos oculares)
  7: CEJAS       (cejas)

Uso:
  python scripts/prepara_personajes.py --ubc <ruta_ubc.zip> --ual <ruta_ual.zip>
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
import zipfile
from pathlib import Path
from typing import Any

import numpy as np

CANON_JOINTS = [
    "root",
    "DEF-hips",
    "DEF-spine.001",
    "DEF-spine.002",
    "DEF-spine.003",
    "DEF-neck",
    "DEF-head",
    "DEF-shoulder.L",
    "DEF-upper_arm.L",
    "DEF-forearm.L",
    "DEF-hand.L",
    "DEF-shoulder.R",
    "DEF-upper_arm.R",
    "DEF-forearm.R",
    "DEF-hand.R",
    "DEF-thigh.L",
    "DEF-shin.L",
    "DEF-foot.L",
    "DEF-toe.L",
    "DEF-thigh.R",
    "DEF-shin.R",
    "DEF-foot.R",
    "DEF-toe.R",
]
CANON_INDEX = {name: i for i, name in enumerate(CANON_JOINTS)}

UE_TO_CANON = {
    "root": "root",
    "pelvis": "DEF-hips",
    "spine_01": "DEF-spine.001",
    "spine_02": "DEF-spine.002",
    "spine_03": "DEF-spine.003",
    "neck_01": "DEF-neck",
    "Head": "DEF-head",
    "clavicle_l": "DEF-shoulder.L",
    "upperarm_l": "DEF-upper_arm.L",
    "lowerarm_l": "DEF-forearm.L",
    "hand_l": "DEF-hand.L",
    "clavicle_r": "DEF-shoulder.R",
    "upperarm_r": "DEF-upper_arm.R",
    "lowerarm_r": "DEF-forearm.R",
    "hand_r": "DEF-hand.R",
    "thigh_l": "DEF-thigh.L",
    "calf_l": "DEF-shin.L",
    "foot_l": "DEF-foot.L",
    "ball_l": "DEF-toe.L",
    "ball_leaf_l": "DEF-toe.L",
    "thigh_r": "DEF-thigh.R",
    "calf_r": "DEF-shin.R",
    "foot_r": "DEF-foot.R",
    "ball_r": "DEF-toe.R",
    "ball_leaf_r": "DEF-toe.R",
}

CANON_CHILDREN = {
    "root": ["DEF-hips"],
    "DEF-hips": ["DEF-spine.001", "DEF-thigh.L", "DEF-thigh.R"],
    "DEF-spine.001": ["DEF-spine.002"],
    "DEF-spine.002": ["DEF-spine.003"],
    "DEF-spine.003": ["DEF-neck", "DEF-shoulder.L", "DEF-shoulder.R"],
    "DEF-neck": ["DEF-head"],
    "DEF-head": [],
    "DEF-shoulder.L": ["DEF-upper_arm.L"],
    "DEF-upper_arm.L": ["DEF-forearm.L"],
    "DEF-forearm.L": ["DEF-hand.L"],
    "DEF-hand.L": [],
    "DEF-shoulder.R": ["DEF-upper_arm.R"],
    "DEF-upper_arm.R": ["DEF-forearm.R"],
    "DEF-forearm.R": ["DEF-hand.R"],
    "DEF-hand.R": [],
    "DEF-thigh.L": ["DEF-shin.L"],
    "DEF-shin.L": ["DEF-foot.L"],
    "DEF-foot.L": ["DEF-toe.L"],
    "DEF-toe.L": [],
    "DEF-thigh.R": ["DEF-shin.R"],
    "DEF-shin.R": ["DEF-foot.R"],
    "DEF-foot.R": ["DEF-toe.R"],
    "DEF-toe.R": [],
}

CLIPS_PADDOCK = {
    "Idle_Loop": "parado",
    "Walk_Loop": "andar",
    "Walk_Formal_Loop": "andar_formal",
    "Jog_Fwd_Loop": "trotar",
    "Idle_Talking_Loop": "hablar",
    "Sitting_Idle_Loop": "sentado",
    "Sitting_Talking_Loop": "sentado_hablar",
    "Sitting_Enter": "sentarse",
    "Sitting_Exit": "levantarse",
    "Fixing_Kneeling": "mecanico",
    "Crouch_Idle_Loop": "agachado",
    "Interact": "interactuar",
    "Dance_Loop": "celebrar",
    "A_TPose": "pose_t",
}

ZONAS_PALETA = ["PIEL", "EQUIPO", "EQUIPO_2", "MANGA_BAJA", "PANTALON", "ZAPATOS", "OJOS", "CEJAS"]
ZONA_INDEX = {z: i for i, z in enumerate(ZONAS_PALETA)}

COMPONENT_DTYPE = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}
TYPE_COMPONENTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def map_ue_joint(name: str) -> str:
    if name in UE_TO_CANON:
        return UE_TO_CANON[name]
    if name.endswith("_l"):
        return "DEF-hand.L"
    if name.endswith("_r"):
        return "DEF-hand.R"
    return "root"


def read_accessor(gltf: dict, blob: bytes, acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    dtype = COMPONENT_DTYPE[acc["componentType"]]
    ncomp = TYPE_COMPONENTS[acc["type"]]
    count = acc["count"]
    byte_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = bv.get("byteStride")
    elem_size = np.dtype(dtype).itemsize * ncomp
    if not stride or stride == elem_size:
        arr = np.frombuffer(blob[byte_off : byte_off + count * elem_size], dtype=dtype).copy()
        return arr.reshape((count, ncomp)) if ncomp > 1 else arr
    out = np.empty((count, ncomp), dtype=dtype)
    for i in range(count):
        s = byte_off + i * stride
        out[i] = np.frombuffer(blob[s : s + elem_size], dtype=dtype)
    return out if ncomp > 1 else out[:, 0]


class BinBuilder:
    def __init__(self) -> None:
        self.buf = bytearray()
        self.buffer_views: list[dict[str, Any]] = []
        self.accessors: list[dict[str, Any]] = []

    def add_accessor(
        self,
        arr: np.ndarray,
        component_type: int,
        acc_type: str,
        target: int | None = None,
        with_minmax: bool = False,
    ) -> int:
        while len(self.buf) % 4 != 0:
            self.buf.append(0)
        raw = np.ascontiguousarray(arr).tobytes()
        bv_idx = len(self.buffer_views)
        bv: dict[str, Any] = {
            "buffer": 0,
            "byteOffset": len(self.buf),
            "byteLength": len(raw),
        }
        if target is not None:
            bv["target"] = target
        self.buffer_views.append(bv)
        self.buf.extend(raw)

        acc: dict[str, Any] = {
            "bufferView": bv_idx,
            "componentType": component_type,
            "count": int(arr.shape[0]),
            "type": acc_type,
        }
        if with_minmax and arr.size > 0:
            if acc_type == "SCALAR":
                acc["min"] = [float(arr.min())] if component_type == 5126 else [int(arr.min())]
                acc["max"] = [float(arr.max())] if component_type == 5126 else [int(arr.max())]
            else:
                acc["min"] = [float(x) for x in arr.min(axis=0)]
                acc["max"] = [float(x) for x in arr.max(axis=0)]
        idx = len(self.accessors)
        self.accessors.append(acc)
        return idx


def write_glb(path: Path, gltf: dict, bin_data: bytes) -> int:
    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    bin_bytes = bytearray(bin_data)
    while len(bin_bytes) % 4 != 0:
        bin_bytes.append(0)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    header = struct.pack("<III", 0x46546C67, 2, total)
    c0 = struct.pack("<II", len(json_bytes), 0x4E4F534A)
    c1 = struct.pack("<II", len(bin_bytes), 0x004E4942)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + c0 + json_bytes + c1 + bytes(bin_bytes))
    return total


def remap_joints_weights(
    joints: np.ndarray, weights: np.ndarray, old_to_new: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """Remapea 65 huesos UE -> 23 huesos canónicos fusionando pesos duplicados."""
    n = joints.shape[0]
    new_j = np.zeros((n, 4), dtype=np.uint8)
    new_w = np.zeros((n, 4), dtype=np.float32)
    mapped = old_to_new[joints]
    for i in range(n):
        acc: dict[int, float] = {}
        for k in range(4):
            w = float(weights[i, k])
            if w <= 1e-6:
                continue
            j = int(mapped[i, k])
            acc[j] = acc.get(j, 0.0) + w
        if not acc:
            new_j[i, 0] = 0
            new_w[i, 0] = 1.0
            continue
        items = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
        s = sum(v for _, v in items) or 1.0
        for k, (j, v) in enumerate(items):
            new_j[i, k] = j
            new_w[i, k] = v / s
    return new_j, new_w


def classify_body_triangle(
    dom_joint: str, cy: float, y_shoulder: float, y_neck: float, y_hip: float
) -> int:
    """Clasifica un triángulo del cuerpo en una de las 8 zonas de paleta."""
    if dom_joint in ("DEF-head", "DEF-neck", "DEF-hand.L", "DEF-hand.R"):
        return ZONA_INDEX["PIEL"]
    if dom_joint in ("DEF-forearm.L", "DEF-forearm.R"):
        return ZONA_INDEX["MANGA_BAJA"]
    if dom_joint in ("DEF-foot.L", "DEF-foot.R", "DEF-toe.L", "DEF-toe.R"):
        return ZONA_INDEX["ZAPATOS"]
    if dom_joint in ("DEF-thigh.L", "DEF-thigh.R", "DEF-shin.L", "DEF-shin.R"):
        return ZONA_INDEX["PANTALON"]
    if dom_joint == "DEF-hips":
        return ZONA_INDEX["PANTALON"] if cy < y_hip else ZONA_INDEX["EQUIPO"]
    if dom_joint in ("DEF-shoulder.L", "DEF-shoulder.R"):
        return ZONA_INDEX["EQUIPO_2"]
    if dom_joint == "DEF-spine.003":
        if cy > y_neck:
            return ZONA_INDEX["PIEL"]
        if cy > y_shoulder:
            return ZONA_INDEX["EQUIPO_2"]
        return ZONA_INDEX["EQUIPO"]
    return ZONA_INDEX["EQUIPO"]


def build_body_glb(
    z_ubc: zipfile.ZipFile, src_name: str, out_path: Path
) -> tuple[dict[str, Any], np.ndarray]:
    """Construye cuerpo_hombre.glb o cuerpo_mujer.glb como 1 único SkinnedMesh con paleta UV 8x1."""
    base = "Universal Base Characters[Standard]/Base Characters/Godot - UE/"
    g = json.loads(z_ubc.read(base + src_name + ".gltf").decode("utf-8"))
    blob = z_ubc.read(base + src_name + ".bin")

    skin = g["skins"][0]
    old_joints = skin["joints"]
    old_names = [g["nodes"][j]["name"] for j in old_joints]
    old_to_new = np.array([CANON_INDEX[map_ue_joint(nm)] for nm in old_names], dtype=np.int32)

    old_ibms = read_accessor(g, blob, skin["inverseBindMatrices"]).reshape(-1, 16)
    canon_ibms = np.zeros((len(CANON_JOINTS), 16), dtype=np.float32)
    canon_node_src: dict[str, dict] = {}
    for old_i, (jn, nm) in enumerate(zip(old_joints, old_names)):
        cn = UE_TO_CANON.get(nm)
        if cn and cn not in canon_node_src:
            canon_ibms[CANON_INDEX[cn]] = old_ibms[old_i]
            canon_node_src[cn] = g["nodes"][jn]

    head_ibm = canon_ibms[CANON_INDEX["DEF-head"]].reshape(4, 4).T.copy()

    neck_world = np.linalg.inv(canon_ibms[CANON_INDEX["DEF-neck"]].reshape(4, 4).T)[:3, 3]
    spine3_world = np.linalg.inv(canon_ibms[CANON_INDEX["DEF-spine.003"]].reshape(4, 4).T)[:3, 3]
    hips_world = np.linalg.inv(canon_ibms[CANON_INDEX["DEF-hips"]].reshape(4, 4).T)[:3, 3]
    y_neck = float(neck_world[1]) - 0.015
    y_shoulder = float(spine3_world[1]) + 0.085
    y_hip = float(hips_world[1]) + 0.065

    # Duplicar solo vértices en fronteras entre zonas para que los cortes de ropa sean nítidos
    out_pos: list[np.ndarray] = []
    out_nor: list[np.ndarray] = []
    out_uv: list[tuple[float, float]] = []
    out_j: list[np.ndarray] = []
    out_w: list[np.ndarray] = []
    out_idx: list[int] = []

    n_zonas = len(ZONAS_PALETA)
    mesh_v_counter = 0

    for m_idx_orig, mesh in enumerate(g["meshes"]):
        prim = mesh["primitives"][0]
        mat_orig = g["materials"][prim["material"]]["name"]
        pos = read_accessor(g, blob, prim["attributes"]["POSITION"]).astype(np.float32)
        nor = read_accessor(g, blob, prim["attributes"]["NORMAL"]).astype(np.float32)
        j_old = read_accessor(g, blob, prim["attributes"]["JOINTS_0"]).astype(np.int32)
        w_old = read_accessor(g, blob, prim["attributes"]["WEIGHTS_0"]).astype(np.float32)
        idx = read_accessor(g, blob, prim["indices"]).astype(np.uint32).reshape(-1, 3)

        j_new, w_new = remap_joints_weights(j_old, w_old, old_to_new)
        dom_v = j_new[:, 0]
        tri_c = pos[idx].mean(axis=1)

        v_map: dict[tuple[int, int], int] = {}
        is_eye = "Eye" in mat_orig
        is_brow = "Hair" in mat_orig

        for ti in range(idx.shape[0]):
            v0, v1, v2 = int(idx[ti, 0]), int(idx[ti, 1]), int(idx[ti, 2])
            if is_eye:
                zona = ZONA_INDEX["OJOS"]
            elif is_brow:
                zona = ZONA_INDEX["CEJAS"]
            else:
                j0, j1, j2 = int(dom_v[v0]), int(dom_v[v1]), int(dom_v[v2])
                dom_j = j0 if (j0 == j1 or j0 == j2) else (j1 if j1 == j2 else j0)
                zona = classify_body_triangle(
                    CANON_JOINTS[dom_j], float(tri_c[ti, 1]), y_shoulder, y_neck, y_hip
                )
            u = (zona + 0.5) / n_zonas
            for v in (v0, v1, v2):
                key = (v, zona)
                nv = v_map.get(key)
                if nv is None:
                    nv = mesh_v_counter
                    mesh_v_counter += 1
                    v_map[key] = nv
                    out_pos.append(pos[v])
                    out_nor.append(nor[v])
                    out_uv.append((u, 0.5))
                    out_j.append(j_new[v])
                    out_w.append(w_new[v])
                out_idx.append(nv)

    pos_arr = np.asarray(out_pos, dtype=np.float32)
    nor_arr = np.asarray(out_nor, dtype=np.float32)
    uv_arr = np.asarray(out_uv, dtype=np.float32)
    j_arr = np.asarray(out_j, dtype=np.uint8)
    w_arr = np.asarray(out_w, dtype=np.float32)
    idx_arr = np.asarray(out_idx, dtype=np.uint16)

    bb = BinBuilder()
    acc_pos = bb.add_accessor(pos_arr, 5126, "VEC3", target=34962, with_minmax=True)
    acc_nor = bb.add_accessor(nor_arr, 5126, "VEC3", target=34962)
    acc_uv = bb.add_accessor(uv_arr, 5126, "VEC2", target=34962)
    acc_j = bb.add_accessor(j_arr, 5121, "VEC4", target=34962)
    acc_w = bb.add_accessor(w_arr, 5126, "VEC4", target=34962)
    acc_idx = bb.add_accessor(idx_arr, 5123, "SCALAR", target=34963, with_minmax=True)
    acc_ibm = bb.add_accessor(canon_ibms, 5126, "MAT4")

    nodes: list[dict[str, Any]] = []
    for cname in CANON_JOINTS:
        src = canon_node_src[cname]
        nd: dict[str, Any] = {"name": cname}
        if "translation" in src:
            nd["translation"] = [round(float(x), 6) for x in src["translation"]]
        if "rotation" in src:
            nd["rotation"] = [round(float(x), 6) for x in src["rotation"]]
        kids = [CANON_INDEX[k] for k in CANON_CHILDREN[cname]]
        if kids:
            nd["children"] = kids
        nodes.append(nd)

    mesh_node_idx = len(nodes)
    nodes.append({"name": "cuerpo", "mesh": 0, "skin": 0})
    arm_node_idx = len(nodes)
    nodes.append({"name": "Armature", "children": [0, mesh_node_idx]})

    gltf_out = {
        "asset": {"version": "2.0", "generator": "F1-manager/scripts/prepara_personajes.py"},
        "scene": 0,
        "scenes": [{"name": "Personaje", "nodes": [arm_node_idx]}],
        "nodes": nodes,
        "meshes": [
            {
                "name": "cuerpo",
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": acc_pos,
                            "NORMAL": acc_nor,
                            "TEXCOORD_0": acc_uv,
                            "JOINTS_0": acc_j,
                            "WEIGHTS_0": acc_w,
                        },
                        "indices": acc_idx,
                        "material": 0,
                    }
                ],
            }
        ],
        "skins": [{"name": "Esqueleto", "inverseBindMatrices": acc_ibm, "joints": list(range(len(CANON_JOINTS)))}],
        "materials": [
            {
                "name": "PALETA_PERSONAJE",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                    "roughnessFactor": 0.74,
                    "metallicFactor": 0.05,
                },
            }
        ],
        "buffers": [{"byteLength": len(bb.buf)}],
        "bufferViews": bb.buffer_views,
        "accessors": bb.accessors,
    }
    nbytes = write_glb(out_path, gltf_out, bytes(bb.buf))
    return (
        {
            "glb": out_path.name,
            "tris": len(idx_arr) // 3,
            "kb": round(nbytes / 1024, 1),
            "huesos": len(CANON_JOINTS),
            "primitivos": 1,
            "zonas": ZONAS_PALETA,
        },
        head_ibm,
    )


def build_hairs_glb(z_ubc: zipfile.ZipFile, head_ibm: np.ndarray, out_path: Path) -> dict[str, Any]:
    """Empaqueta los 4 peinados CC0 en espacio local de DEF-head dentro de pelos.glb."""
    hairs = [
        ("corto", "Hair_SimpleParted"),
        ("rapado", "Hair_Buzzed"),
        ("largo", "Hair_Long"),
        ("barba", "Hair_Beard"),
    ]
    base = "Universal Base Characters[Standard]/Hairstyles/Origin at 0/glTF (Godot)/"
    bb = BinBuilder()
    meshes = []
    nodes = []
    total_tris = 0
    rot_m = head_ibm[:3, :3]

    for nombre, src in hairs:
        g = json.loads(z_ubc.read(base + src + ".gltf").decode("utf-8"))
        blob = z_ubc.read(base + src + ".bin")
        prim = g["meshes"][0]["primitives"][0]
        pos = read_accessor(g, blob, prim["attributes"]["POSITION"]).astype(np.float32)
        nor = read_accessor(g, blob, prim["attributes"]["NORMAL"]).astype(np.float32)
        idx = read_accessor(g, blob, prim["indices"]).astype(np.uint16)

        pos_h = np.hstack([pos, np.ones((pos.shape[0], 1), dtype=np.float32)])
        pos_local = (pos_h @ head_ibm.T)[:, :3].astype(np.float32)
        nor_local = (nor @ rot_m.T).astype(np.float32)
        norms = np.linalg.norm(nor_local, axis=1, keepdims=True)
        nor_local = np.where(norms > 1e-6, nor_local / norms, nor_local)

        acc_pos = bb.add_accessor(pos_local, 5126, "VEC3", target=34962, with_minmax=True)
        acc_nor = bb.add_accessor(nor_local, 5126, "VEC3", target=34962)
        acc_idx = bb.add_accessor(idx, 5123, "SCALAR", target=34963, with_minmax=True)

        m_id = len(meshes)
        meshes.append(
            {
                "name": nombre,
                "primitives": [{"attributes": {"POSITION": acc_pos, "NORMAL": acc_nor}, "indices": acc_idx, "material": 0}],
            }
        )
        nodes.append({"name": nombre, "mesh": m_id})
        total_tris += len(idx) // 3

    gltf_out = {
        "asset": {"version": "2.0", "generator": "F1-manager/scripts/prepara_personajes.py"},
        "scene": 0,
        "scenes": [{"name": "Pelos", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": [
            {
                "name": "PELO",
                "pbrMetallicRoughness": {"baseColorFactor": [0.18, 0.14, 0.11, 1.0], "roughnessFactor": 0.82, "metallicFactor": 0.02},
            }
        ],
        "buffers": [{"byteLength": len(bb.buf)}],
        "bufferViews": bb.buffer_views,
        "accessors": bb.accessors,
    }
    nbytes = write_glb(out_path, gltf_out, bytes(bb.buf))
    return {
        "glb": out_path.name,
        "tris": total_tris,
        "kb": round(nbytes / 1024, 1),
        "piezas": [h[0] for h in hairs],
    }


def build_anims_glb(z_ual: zipfile.ZipFile, out_path: Path) -> dict[str, Any]:
    """Extrae las 14 animaciones del paddock desde UAL, solo 23 huesos y sin canales redundantes."""
    data = z_ual.read("Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb")
    c0_len, _ = struct.unpack_from("<II", data, 12)
    ga = json.loads(data[20 : 20 + c0_len].decode("utf-8"))
    bin_off = 20 + c0_len + 8
    blob = data[bin_off:]

    ual_node_by_name = {n.get("name"): n for n in ga["nodes"] if n.get("name") in CANON_INDEX}
    nodes: list[dict[str, Any]] = []
    for cname in CANON_JOINTS:
        src = ual_node_by_name[cname]
        nd: dict[str, Any] = {"name": cname}
        if "translation" in src:
            nd["translation"] = [round(float(x), 6) for x in src["translation"]]
        if "rotation" in src:
            nd["rotation"] = [round(float(x), 6) for x in src["rotation"]]
        kids = [CANON_INDEX[k] for k in CANON_CHILDREN[cname]]
        if kids:
            nd["children"] = kids
        nodes.append(nd)

    bb = BinBuilder()
    animations_out = []
    clips_info: dict[str, float] = {}

    for anim in ga.get("animations", []):
        src_name = anim.get("name", "")
        if src_name not in CLIPS_PADDOCK:
            continue
        dst_name = CLIPS_PADDOCK[src_name]
        channels_out = []
        samplers_out = []
        duracion = 0.0

        for ch in anim["channels"]:
            t_node = ch["target"].get("node")
            path = ch["target"].get("path")
            if t_node is None or path == "scale":
                continue
            jname = ga["nodes"][t_node].get("name", "")
            if jname not in CANON_INDEX:
                continue
            if path == "translation" and jname not in ("root", "DEF-hips"):
                continue

            smp = anim["samplers"][ch["sampler"]]
            times = read_accessor(ga, blob, smp["input"]).astype(np.float32)
            vals = read_accessor(ga, blob, smp["output"]).astype(np.float32)

            if times.size > 0:
                duracion = max(duracion, float(times[-1]))

            if times.shape[0] > 45 and dst_name not in ("pose_t",):
                keep = np.arange(0, times.shape[0], 2)
                if keep[-1] != times.shape[0] - 1:
                    keep = np.append(keep, times.shape[0] - 1)
                times = times[keep]
                vals = vals[keep]

            if path == "translation" and jname == "root":
                if np.allclose(vals, vals[0], atol=1e-4):
                    continue

            acc_t = bb.add_accessor(times, 5126, "SCALAR", with_minmax=True)
            vtype = "VEC4" if path == "rotation" else "VEC3"
            acc_v = bb.add_accessor(vals, 5126, vtype)

            s_idx = len(samplers_out)
            samplers_out.append({"input": acc_t, "interpolation": smp.get("interpolation", "LINEAR"), "output": acc_v})
            channels_out.append({"sampler": s_idx, "target": {"node": CANON_INDEX[jname], "path": path}})

        animations_out.append({"name": dst_name, "channels": channels_out, "samplers": samplers_out})
        clips_info[dst_name] = round(duracion, 2)

    gltf_out = {
        "asset": {"version": "2.0", "generator": "F1-manager/scripts/prepara_personajes.py"},
        "scene": 0,
        "scenes": [{"name": "Animaciones", "nodes": [0]}],
        "nodes": nodes,
        "animations": animations_out,
        "buffers": [{"byteLength": len(bb.buf)}],
        "bufferViews": bb.buffer_views,
        "accessors": bb.accessors,
    }
    nbytes = write_glb(out_path, gltf_out, bytes(bb.buf))
    return {
        "glb": out_path.name,
        "kb": round(nbytes / 1024, 1),
        "clips": clips_info,
    }


def sha12(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


def _load_glb(path: Path) -> tuple[dict[str, Any], bytes]:
    data = path.read_bytes()
    c0_len, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20 : 20 + c0_len].decode("utf-8"))
    blob = data[20 + c0_len + 8 :]
    return gltf, blob


def _qnorm(q: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(q, axis=-1, keepdims=True)
    return np.where(n > 1e-8, q / n, np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32))


def _qslerp(q0: np.ndarray, q1: np.ndarray, t: float) -> np.ndarray:
    """SLERP vectorizado para cuaterniones [x, y, z, w]."""
    q0 = _qnorm(q0.astype(np.float64))
    q1 = _qnorm(q1.astype(np.float64))
    dot = np.sum(q0 * q1, axis=-1, keepdims=True)
    q1 = np.where(dot < 0.0, -q1, q1)
    dot = np.clip(np.abs(dot), 0.0, 1.0)
    theta = np.arccos(dot)
    sin_t = np.sin(theta)
    w0 = np.where(sin_t > 1e-5, np.sin((1.0 - t) * theta) / np.where(sin_t > 1e-5, sin_t, 1.0), 1.0 - t)
    w1 = np.where(sin_t > 1e-5, np.sin(t * theta) / np.where(sin_t > 1e-5, sin_t, 1.0), t)
    return _qnorm(w0 * q0 + w1 * q1).astype(np.float32)


def _qmul(q1: np.ndarray, q2: np.ndarray) -> np.ndarray:
    x1, y1, z1, w1 = q1[..., 0], q1[..., 1], q1[..., 2], q1[..., 3]
    x2, y2, z2, w2 = q2[..., 0], q2[..., 1], q2[..., 2], q2[..., 3]
    return np.stack(
        [
            w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
            w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
            w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
            w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
        ],
        axis=-1,
    )


def _qfrom_axis_angle(axis: np.ndarray, angle: float) -> np.ndarray:
    a = np.asarray(axis, dtype=np.float64)
    a = a / (np.linalg.norm(a) + 1e-12)
    s = np.sin(angle * 0.5)
    c = np.cos(angle * 0.5)
    return np.array([a[0] * s, a[1] * s, a[2] * s, c], dtype=np.float64)


def _recompute_normals(pos: np.ndarray, idx: np.ndarray) -> np.ndarray:
    tris = idx.reshape(-1, 3)
    v0 = pos[tris[:, 0]]
    v1 = pos[tris[:, 1]]
    v2 = pos[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    nor = np.zeros_like(pos, dtype=np.float64)
    np.add.at(nor, tris[:, 0], fn)
    np.add.at(nor, tris[:, 1], fn)
    np.add.at(nor, tris[:, 2], fn)
    lens = np.linalg.norm(nor, axis=1, keepdims=True)
    nor = np.where(lens > 1e-8, nor / np.where(lens > 1e-8, lens, 1.0), np.array([0.0, 1.0, 0.0]))
    return nor.astype(np.float32)


def _suavizar_silueta_hombre(pos: np.ndarray, idx: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Estrecha hombros/dorsales y rectifica cintura en V del cuerpo masculino para aspecto de ropa natural."""
    p = pos.astype(np.float64).copy()
    x, y, z = p[:, 0], p[:, 1], p[:, 2]

    # 1) Estrechar hombros y caja torácica alta (y en [1.18, 1.60], pico en 1.42)
    w_chest = np.exp(-0.5 * ((y - 1.42) / 0.11) ** 2) * np.clip((y - 1.16) / 0.10, 0.0, 1.0) * np.clip((1.62 - y) / 0.08, 0.0, 1.0)
    torso_lim = 0.24
    in_torso = np.abs(x) <= torso_lim
    shrink = 0.11 * w_chest
    x_new = np.where(
        in_torso,
        x * (1.0 - shrink),
        x - np.sign(x) * torso_lim * shrink,
    )
    # Suavizar volumen pectoral frontal/trasero
    z_new = np.where(in_torso, z * (1.0 - 0.05 * w_chest), z)

    # 2) Rectificar cintura demasiado estrecha (y en [0.98, 1.24], pico en 1.11) para corte de polo/chaqueta
    w_waist = np.exp(-0.5 * ((y - 1.11) / 0.085) ** 2) * np.clip((0.21 - np.abs(x)) / 0.05, 0.0, 1.0)
    x_new = x_new * (1.0 + 0.085 * w_waist)
    z_new = z_new * (1.0 + 0.055 * w_waist)

    # 3) Afinar ligeramente muslos excesivamente gruesos (y en [0.55, 0.94])
    w_thigh = np.exp(-0.5 * ((y - 0.74) / 0.13) ** 2) * np.clip((0.96 - y) / 0.06, 0.0, 1.0)
    leg_cx = np.where(x >= 0.0, 0.105, -0.105)
    x_new = leg_cx + (x_new - leg_cx) * (1.0 - 0.065 * w_thigh)
    z_new = z_new * (1.0 - 0.05 * w_thigh)

    p[:, 0] = x_new
    p[:, 2] = z_new
    p32 = p.astype(np.float32)
    return p32, _recompute_normals(p32, idx)


def _suavizar_bordes_uv_cuerpo(pos: np.ndarray, uv: np.ndarray, idx: np.ndarray) -> np.ndarray:
    """Alisa los cortes de sierra en hombros/cuello alineando la transición de zona a curvas suaves por altura."""
    uv_out = uv.astype(np.float32).copy()
    n_zonas = len(ZONAS_PALETA)
    tris = idx.reshape(-1, 3)
    tri_c = pos[tris].mean(axis=1)
    tri_u = uv_out[tris[:, 0], 0]
    tri_z = np.clip(np.round(tri_u * n_zonas - 0.5).astype(np.int32), 0, n_zonas - 1)

    z_piel = ZONA_INDEX["PIEL"]
    z_eq1 = ZONA_INDEX["EQUIPO"]
    z_eq2 = ZONA_INDEX["EQUIPO_2"]

    # Detectar altura media de cuello y hombros en el cuerpo actual
    mask_torso_alto = (tri_c[:, 1] > 1.25) & (tri_c[:, 1] < 1.62) & (np.abs(tri_c[:, 0]) < 0.28)
    if not np.any(mask_torso_alto):
        return uv_out

    y_cuello = 1.505
    y_hombro = 1.405

    # Reasignar triángulos en la franja cuello/hombro según curva suave de collarín
    for ti in np.where(mask_torso_alto)[0]:
        z_cur = int(tri_z[ti])
        if z_cur not in (z_piel, z_eq1, z_eq2):
            continue
        cx, cy, cz = float(tri_c[ti, 0]), float(tri_c[ti, 1]), float(tri_c[ti, 2])
        # Curva suave del escote (ligeramente más bajo en el frente +z)
        cuello_y = y_cuello - 0.018 * max(0.0, cz / 0.10) + 0.04 * (abs(cx) / 0.14) ** 2
        if cy > cuello_y and abs(cx) < 0.125:
            nz = z_piel
        elif cy > y_hombro - 0.03 * (abs(cx) / 0.24):
            nz = z_eq2
        else:
            nz = z_eq1
        if nz != z_cur:
            u_new = (nz + 0.5) / n_zonas
            uv_out[tris[ti], 0] = u_new
    return uv_out


def refinar_cuerpo_glb(path: Path, es_hombre: bool) -> dict[str, Any]:
    """Refina in-place un cuerpo_*.glb (silueta más natural en hombre y costuras UV limpias)."""
    gltf, blob = _load_glb(path)
    prim = gltf["meshes"][0]["primitives"][0]
    attrs = prim["attributes"]

    pos = read_accessor(gltf, blob, attrs["POSITION"]).astype(np.float32)
    nor = read_accessor(gltf, blob, attrs["NORMAL"]).astype(np.float32)
    uv = read_accessor(gltf, blob, attrs["TEXCOORD_0"]).astype(np.float32)
    joints = read_accessor(gltf, blob, attrs["JOINTS_0"]).astype(np.uint8)
    weights = read_accessor(gltf, blob, attrs["WEIGHTS_0"]).astype(np.float32)
    idx = read_accessor(gltf, blob, prim["indices"]).astype(np.uint16)
    ibms = read_accessor(gltf, blob, gltf["skins"][0]["inverseBindMatrices"]).astype(np.float32)

    if es_hombre:
        pos, nor = _suavizar_silueta_hombre(pos, idx)
    uv = _suavizar_bordes_uv_cuerpo(pos, uv, idx)

    bb = BinBuilder()
    attrs["POSITION"] = bb.add_accessor(pos, 5126, "VEC3", target=34962, with_minmax=True)
    attrs["NORMAL"] = bb.add_accessor(nor, 5126, "VEC3", target=34962)
    attrs["TEXCOORD_0"] = bb.add_accessor(uv, 5126, "VEC2", target=34962)
    attrs["JOINTS_0"] = bb.add_accessor(joints, 5121, "VEC4", target=34962)
    attrs["WEIGHTS_0"] = bb.add_accessor(weights, 5126, "VEC4", target=34962)
    prim["indices"] = bb.add_accessor(idx, 5123, "SCALAR", target=34963, with_minmax=True)
    gltf["skins"][0]["inverseBindMatrices"] = bb.add_accessor(ibms, 5126, "MAT4")

    gltf["buffers"] = [{"byteLength": len(bb.buf)}]
    gltf["bufferViews"] = bb.buffer_views
    gltf["accessors"] = bb.accessors
    nbytes = write_glb(path, gltf, bytes(bb.buf))
    return {"kb": round(nbytes / 1024, 1), "hash": sha12(path)}


def refinar_animaciones_glb(path: Path) -> dict[str, Any]:
    """Suaviza el clip `parado` en animaciones.glb hacia una postura relajada de paddock."""
    gltf, blob = _load_glb(path)

    # Extraer pose_t como referencia neutra de piernas/caderas erguidas
    tpose_vals: dict[tuple[str, str], np.ndarray] = {}
    for anim in gltf.get("animations", []):
        if anim.get("name") == "pose_t":
            for ch in anim["channels"]:
                jn = gltf["nodes"][ch["target"]["node"]]["name"]
                p = ch["target"]["path"]
                v = read_accessor(gltf, blob, anim["samplers"][ch["sampler"]]["output"]).astype(np.float32)
                tpose_vals[(jn, p)] = v[0]
            break

    # Pesos de mezcla hacia postura erguida/relajada (0 = original parado, 1 = pose_t)
    blend_pose_t = {
        ("DEF-hips", "translation"): 0.80,
        ("DEF-hips", "rotation"): 0.78,
        ("DEF-thigh.L", "rotation"): 0.82,
        ("DEF-thigh.R", "rotation"): 0.82,
        ("DEF-shin.L", "rotation"): 0.85,
        ("DEF-shin.R", "rotation"): 0.85,
        ("DEF-foot.L", "rotation"): 0.82,
        ("DEF-foot.R", "rotation"): 0.82,
        ("DEF-toe.L", "rotation"): 0.85,
        ("DEF-toe.R", "rotation"): 0.85,
        ("DEF-spine.001", "rotation"): 0.45,
        ("DEF-spine.002", "rotation"): 0.45,
        ("DEF-spine.003", "rotation"): 0.35,
    }

    # Relajar brazos acercándolos al costado (rotación local en upper_arm y codo relajado)
    arm_relax_L = _qfrom_axis_angle([0.0, 0.0, 1.0], -0.24)
    arm_relax_R = _qfrom_axis_angle([0.0, 0.0, 1.0], 0.24)
    forearm_relax = _qfrom_axis_angle([1.0, 0.0, 0.0], -0.14)

    bb = BinBuilder()
    animations_out = []
    clips_info: dict[str, float] = {}

    for anim in gltf.get("animations", []):
        name = anim["name"]
        channels_out = []
        samplers_out = []
        dur = 0.0

        for ch in anim["channels"]:
            t_node = ch["target"]["node"]
            p = ch["target"]["path"]
            jn = gltf["nodes"][t_node]["name"]
            smp = anim["samplers"][ch["sampler"]]
            times = read_accessor(gltf, blob, smp["input"]).astype(np.float32)
            vals = read_accessor(gltf, blob, smp["output"]).astype(np.float32)
            if times.size > 0:
                dur = max(dur, float(times[-1]))

            if name == "parado":
                key = (jn, p)
                if key in blend_pose_t and key in tpose_vals:
                    w = blend_pose_t[key]
                    ref = np.broadcast_to(tpose_vals[key], vals.shape)
                    if p == "rotation":
                        vals = _qslerp(vals, ref, w)
                    else:
                        vals = ((1.0 - w) * vals + w * ref).astype(np.float32)
                if p == "rotation":
                    if jn == "DEF-upper_arm.L":
                        vals = _qnorm(_qmul(vals.astype(np.float64), arm_relax_L)).astype(np.float32)
                    elif jn == "DEF-upper_arm.R":
                        vals = _qnorm(_qmul(vals.astype(np.float64), arm_relax_R)).astype(np.float32)
                    elif jn in ("DEF-forearm.L", "DEF-forearm.R"):
                        vals = _qnorm(_qmul(vals.astype(np.float64), forearm_relax)).astype(np.float32)

            acc_t = bb.add_accessor(times, 5126, "SCALAR", with_minmax=True)
            vtype = "VEC4" if p == "rotation" else "VEC3"
            acc_v = bb.add_accessor(vals, 5126, vtype)
            s_idx = len(samplers_out)
            samplers_out.append({"input": acc_t, "interpolation": smp.get("interpolation", "LINEAR"), "output": acc_v})
            channels_out.append({"sampler": s_idx, "target": {"node": t_node, "path": p}})

        animations_out.append({"name": name, "channels": channels_out, "samplers": samplers_out})
        clips_info[name] = round(dur, 2)

    gltf["animations"] = animations_out
    gltf["buffers"] = [{"byteLength": len(bb.buf)}]
    gltf["bufferViews"] = bb.buffer_views
    gltf["accessors"] = bb.accessors
    nbytes = write_glb(path, gltf, bytes(bb.buf))
    return {"kb": round(nbytes / 1024, 1), "hash": sha12(path), "clips": clips_info}


def main() -> None:
    ap = argparse.ArgumentParser(description="Prepara personajes y animaciones CC0 de Quaternius para el paddock.")
    ap.add_argument("--ubc", help="Ruta a Universal Base Characters[Standard].zip")
    ap.add_argument("--ual", help="Ruta a universal_animation_librarystandard.zip")
    ap.add_argument("--refinar", action="store_true", help="Refina in-place los GLB ya generados en --out")
    ap.add_argument("--out", default="public/assets/paddock/personajes", help="Carpeta de salida")
    args = ap.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.refinar:
        man_path = out_dir / "manifest.json"
        manifest = json.loads(man_path.read_text(encoding="utf-8"))
        h_ref = refinar_cuerpo_glb(out_dir / "cuerpo_hombre.glb", es_hombre=True)
        m_ref = refinar_cuerpo_glb(out_dir / "cuerpo_mujer.glb", es_hombre=False)
        a_ref = refinar_animaciones_glb(out_dir / "animaciones.glb")
        manifest["cuerpos"]["hombre"].update(h_ref)
        manifest["cuerpos"]["mujer"].update(m_ref)
        manifest["animaciones"].update(a_ref)
        man_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Refinado in-place en {out_dir}: hombre={h_ref['hash']}, mujer={m_ref['hash']}, anims={a_ref['hash']}")
        return

    if not args.ubc or not args.ual:
        ap.error("Se requiere --ubc y --ual (o bien --refinar para refinar los GLB existentes).")

    with zipfile.ZipFile(args.ubc) as z_ubc, zipfile.ZipFile(args.ual) as z_ual:
        hombre_info, head_ibm_m = build_body_glb(z_ubc, "Superhero_Male_FullBody", out_dir / "cuerpo_hombre.glb")
        mujer_info, _ = build_body_glb(z_ubc, "Superhero_Female_FullBody", out_dir / "cuerpo_mujer.glb")
        pelos_info = build_hairs_glb(z_ubc, head_ibm_m, out_dir / "pelos.glb")
        anims_info = build_anims_glb(z_ual, out_dir / "animaciones.glb")

    hombre_info.update(refinar_cuerpo_glb(out_dir / "cuerpo_hombre.glb", es_hombre=True))
    mujer_info.update(refinar_cuerpo_glb(out_dir / "cuerpo_mujer.glb", es_hombre=False))
    pelos_info["hash"] = sha12(out_dir / "pelos.glb")
    anims_info.update(refinar_animaciones_glb(out_dir / "animaciones.glb"))

    manifest = {
        "version": 1,
        "fuente": "Quaternius Universal Base Characters + Universal Animation Library (CC0 1.0)",
        "cuerpos": {"hombre": hombre_info, "mujer": mujer_info},
        "pelos": pelos_info,
        "animaciones": anims_info,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    total_kb = hombre_info["kb"] + mujer_info["kb"] + pelos_info["kb"] + anims_info["kb"]
    print(f"Generado en {out_dir} ({total_kb:.1f} KB en total):")
    print(f"  cuerpo_hombre.glb : {hombre_info['tris']} tris · {hombre_info['kb']} KB (1 primitivo)")
    print(f"  cuerpo_mujer.glb  : {mujer_info['tris']} tris · {mujer_info['kb']} KB (1 primitivo)")
    print(f"  pelos.glb         : {pelos_info['tris']} tris · {pelos_info['kb']} KB ({', '.join(pelos_info['piezas'])})")
    print(f"  animaciones.glb   : {len(anims_info['clips'])} clips · {anims_info['kb']} KB")


if __name__ == "__main__":
    main()
