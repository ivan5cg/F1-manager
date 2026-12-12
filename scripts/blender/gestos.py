"""Clips de gestos del paddock hechos con Blender: sujetar el paraguas, el micro, la cámara de TV o la de fotos,
hablar gesticulando, escuchar, llamar por el móvil o mirarlo.

Cada clip parte de uno de los 13 de ropa_<sexo>.glb (parado, andar, hablar…) y cambia los brazos con IK:
la mano va a un objetivo colgado del pecho (o de la cabeza), el codo apunta a un polo y la muñeca copia la
orientación del objetivo. Después se hornea a fotogramas sin restricciones y la cabeza recibe un giro extra.

Genera en public/assets/paddock/personajes/:
  - gestos_hombre.glb, gestos_mujer.glb  solo el esqueleto y los clips nuevos (sin mallas)
  - ropa.json                            añade «gestos»: ficheros, hashes, clips y dónde va cada accesorio

Los accesorios (paraguas, micro, cámara, móvil) se colocan en la mano con la postura de un fotograma de
referencia, y su sitio se guarda en el espacio del modelo glTF (Y arriba, frente +Z) para que el juego
calcule una sola vez la posición respecto al hueso de la mano.

Uso (con el módulo bpy 5.3, ver requirements.txt):
  python scripts/blender/gestos.py                     # los dos sexos
  python scripts/blender/gestos.py --muestras carpeta  # además, imágenes de cada clip para revisarlo
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import struct
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

RAIZ = Path(__file__).resolve().parents[2]
DIR = RAIZ / "public" / "assets" / "paddock" / "personajes"

# Coordenadas del esqueleto en Blender: Z arriba, frente hacia −Y, izquierda del personaje hacia +X.
# Medidas del hombre (la mujer es casi igual: hombros 4 mm más estrechos y 1 cm más altos).
HOMBRO = {"L": Vector((0.153, -0.06, 1.432)), "R": Vector((-0.153, -0.06, 1.432))}
PUNO = 0.07  # de la muñeca al centro del puño
DEDOS = ("Index", "Middle", "Ring", "Pinky")


def mano(lado, dedos, palma):
    """Orientación de la mano: el eje Y del hueso hacia los dedos y la palma hacia `palma`.

    En este esqueleto la postura en T tiene las palmas hacia delante: la palma es +X del hueso en la mano
    izquierda y −X en la derecha, y el pulgar queda en +Z. Los dedos se cierran girando sobre Z.
    """
    y = Vector(dedos).normalized()
    x = Vector(palma) * (1 if lado == "L" else -1)
    x = (x - y * x.dot(y)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def polo(lado, x=0.35, y=0.35, z=-0.45):
    s = 1 if lado == "L" else -1
    return HOMBRO[lado] + Vector((s * x, y, z))


# ------------------------------------------------------------------ clips
# Cada mano: lista de llaves (fotograma, puño, dedos, palma[, influencia]). Sin llaves, el brazo sigue al clip base.
# «cabeza»: llaves (fotograma, cabeceo, giro, ladeo) en grados que se suman a la cabeza del clip base.
# «cerrar»: curvatura de los dedos de cada mano (grados; 0 = la mano del clip base).

PARAGUAS_L = [(0, (0.17, -0.34, 1.25), (-0.4, -0.9, 0), (-0.9, 0.4, 0))]
MICRO_QUIETO_R = [(0, (-0.12, -0.25, 1.17), (0.4, -0.9, 0), (0.9, 0.4, 0))]
TV_R = [(0, (-0.262, -0.27, 1.49), (0.15, -0.99, 0), (0.99, 0.15, 0))]
TV_L = [(0, (-0.12, -0.35, 1.455), (-0.6, -0.8, 0), (-0.8, 0.6, 0.05))]
FOTO_ABAJO_R = (( -0.22, -0.17, 1.06), (0.1, -0.99, 0), (0.99, 0.1, 0))
FOTO_ARRIBA_R = ((-0.115, -0.225, 1.665), (0.1, -0.99, 0.05), (0.99, 0.1, 0))
FOTO_ARRIBA_L = ((0.0, -0.36, 1.64), (-0.2, -0.98, 0), (-0.98, 0.2, 0))
FOTO_PECHO_R = ((-0.13, -0.27, 1.3), (0.1, -0.99, 0), (0.99, 0.1, 0))
FOTO_PECHO_L = ((0.0, -0.33, 1.25), (-0.2, -0.98, 0), (-0.98, 0.2, 0))


def llave(f, puno, dedos, palma, peso=1.0):
    return (f, puno, dedos, palma, peso)


CLIPS = {
    "paraguas_parado": dict(base="parado", L=PARAGUAS_L, cerrar={"L": 85}),
    "paraguas_andar": dict(base="andar", L=PARAGUAS_L, cerrar={"L": 85}),
    "paraguas_andar_formal": dict(base="andar_formal", L=PARAGUAS_L, cerrar={"L": 85}),
    "micro_parado": dict(base="parado", R=MICRO_QUIETO_R, cerrar={"R": 85}),
    "micro_entrevista": dict(
        base="parado", fin=144, cerrar={"R": 85},
        R=[
            llave(0, (-0.06, -0.25, 1.47), (0.4, -0.9, 0), (0.9, 0.4, 0)),
            llave(30, (-0.06, -0.25, 1.47), (0.4, -0.9, 0), (0.9, 0.4, 0)),
            llave(44, (-0.04, -0.50, 1.38), (0.35, -0.9, 0.25), (0.9, 0.35, 0.1)),
            llave(84, (-0.02, -0.49, 1.40), (0.35, -0.9, 0.25), (0.9, 0.35, 0.1)),
            llave(126, (-0.04, -0.50, 1.38), (0.35, -0.9, 0.25), (0.9, 0.35, 0.1)),
            llave(140, (-0.06, -0.25, 1.47), (0.4, -0.9, 0), (0.9, 0.4, 0)),
            llave(144, (-0.06, -0.25, 1.47), (0.4, -0.9, 0), (0.9, 0.4, 0)),
        ],
        cabeza=[(0, -4, -6, 0), (30, -4, -6, 0), (44, 0, 4, 0), (126, 0, 4, 0), (140, -4, -6, 0), (144, -4, -6, 0)],
    ),
    "camara_tv": dict(base="parado", R=TV_R, L=TV_L, cerrar={"R": 80, "L": 60}, cabeza=[(0, 4, -4, -9)]),
    "camara_tv_andar": dict(base="andar", R=TV_R, L=TV_L, cerrar={"R": 80, "L": 60}, cabeza=[(0, 4, -4, -9)]),
    "foto_parado": dict(base="parado", R=[llave(0, *FOTO_ABAJO_R)], cerrar={"R": 75}),
    "foto_disparar": dict(
        base="parado", fin=120, cerrar={"R": 75, "L": 60},
        R=[llave(0, *FOTO_ABAJO_R), llave(14, *FOTO_PECHO_R), llave(26, *FOTO_ARRIBA_R), llave(52, *FOTO_ARRIBA_R),
           llave(60, (-0.105, -0.23, 1.665), (0.25, -0.96, 0.05), (0.96, 0.25, 0)),
           llave(94, *FOTO_ARRIBA_R), llave(106, *FOTO_PECHO_R), llave(120, *FOTO_ABAJO_R)],
        L=[llave(0, *FOTO_PECHO_L, peso=0), llave(14, *FOTO_PECHO_L), llave(26, *FOTO_ARRIBA_L), llave(52, *FOTO_ARRIBA_L),
           llave(60, (0.0, -0.37, 1.64), (-0.3, -0.95, 0), (-0.95, 0.3, 0)),
           llave(94, *FOTO_ARRIBA_L), llave(106, *FOTO_PECHO_L), llave(120, *FOTO_PECHO_L, peso=0)],
        cabeza=[(0, 0, 0, 0), (20, 2, -3, -6), (106, 2, -3, -6), (120, 0, 0, 0)],
    ),
    "hablar_explica": dict(
        base="hablar", cerrar={"R": 15, "L": 15},
        R=[llave(0, (-0.13, -0.24, 1.06), (0.3, -0.7, -0.6), (0.9, 0.2, 0.2)),
           llave(14, (-0.12, -0.36, 1.22), (0.3, -0.95, 0), (0, 0, -1)),
           llave(28, (-0.24, -0.31, 1.19), (-0.4, -0.9, 0.15), (0.3, 0, -0.95)),
           llave(42, (-0.13, -0.33, 1.12), (0.4, -0.9, 0), (0.5, 0, 0.85)),
           llave(56, (-0.09, -0.35, 1.21), (0.35, -0.9, 0.2), (0.6, 0.2, -0.75)),
           llave(70, (-0.13, -0.24, 1.06), (0.3, -0.7, -0.6), (0.9, 0.2, 0.2))],
        L=[llave(0, (0.13, -0.23, 1.05), (-0.3, -0.7, -0.6), (-0.9, 0.2, 0.2)),
           llave(20, (0.14, -0.25, 1.08), (-0.3, -0.8, -0.5), (-0.9, 0.2, 0.2)),
           llave(30, (0.23, -0.31, 1.18), (0.4, -0.9, 0.15), (-0.3, 0, -0.95)),
           llave(44, (0.13, -0.24, 1.07), (-0.3, -0.7, -0.6), (-0.9, 0.2, 0.2)),
           llave(70, (0.13, -0.23, 1.05), (-0.3, -0.7, -0.6), (-0.9, 0.2, 0.2))],
    ),
    "hablar_enfatico": dict(
        base="hablar", cerrar={"L": 20},
        dedos_r={"Index": 5, "Middle": 85, "Ring": 90, "Pinky": 90},
        R=[llave(0, (-0.12, -0.33, 1.2), (0.25, -0.97, 0.05), (0.97, 0.25, 0)),
           llave(10, (-0.12, -0.37, 1.27), (0.25, -0.95, 0.2), (0.97, 0.25, 0)),
           llave(18, (-0.12, -0.33, 1.17), (0.25, -0.97, -0.1), (0.97, 0.25, 0)),
           llave(30, (-0.12, -0.37, 1.27), (0.25, -0.95, 0.2), (0.97, 0.25, 0)),
           llave(38, (-0.12, -0.33, 1.17), (0.25, -0.97, -0.1), (0.97, 0.25, 0)),
           llave(54, (-0.16, -0.36, 1.25), (0.1, -0.98, 0.15), (0.97, 0.1, 0)),
           llave(70, (-0.12, -0.33, 1.2), (0.25, -0.97, 0.05), (0.97, 0.25, 0))],
        L=[llave(0, (0.2, -0.08, 1.0), (-0.3, -0.3, -0.9), (-0.95, 0.2, 0.2))],
        cabeza=[(0, 0, 0, 0), (10, 5, 0, 0), (18, -2, 0, 0), (30, 5, 0, 0), (38, -2, 0, 0), (70, 0, 0, 0)],
    ),
    "brazos_cruzados": dict(
        base="parado", cerrar={"R": 30, "L": 21},
        L=[llave(0, (-0.105, -0.215, 1.325), (-0.94, 0.32, 0.12), (0, 1.1, 1))],
        R=[llave(0, (0.105, -0.205, 1.19), (0.97, 0.24, -0.06), (0, 0.3, 1))],
        polos={"L": (0.25, -0.10, -0.5), "R": (0.25, -0.10, -0.5)},
        cabeza=[(0, 3, 0, 0)],
    ),
    "manos_atras": dict(
        base="parado", cerrar={"R": 40, "L": 55},
        L=[llave(0, (0.035, 0.13, 0.99), (-0.6, 0.2, -0.75), (-0.6, -0.2, 0.75))],
        R=[llave(0, (-0.03, 0.15, 1.0), (0.6, 0.2, -0.75), (0.4, 0.9, 0))],
        polos={"L": (0.35, 0.45, -0.25), "R": (0.35, 0.45, -0.25)},
    ),
    "movil_llamada": dict(
        base="parado", cerrar={"R": 55},
        R=[llave(0, (-0.125, -0.115, 1.625), (0.15, 0.25, 0.95), (0.98, 0, -0.15))],
        polos={"R": (0.3, -0.1, -0.5)},
        cabeza=[(0, 2, -4, -6)],
    ),
    "mirar_movil": dict(
        base="parado", cerrar={"R": 55, "L": 25},
        R=[llave(0, (-0.05, -0.31, 1.18), (0.2, -0.75, 0.62), (0.1, 0.6, 0.8))],
        L=[llave(0, (0.05, -0.30, 1.15), (-0.3, -0.8, 0.5), (-0.3, 0.5, 0.8))],
        cabeza=[(0, 24, 0, 0)],
    ),
}

# Dónde va cada accesorio (en el espacio del esqueleto de Blender) en un fotograma de un clip:
# punto de agarre (el puño) y ejes del objeto: «arriba» (+Y del objeto) y «frente» (+Z del objeto).
ACCESORIOS = {
    "paraguas": dict(clip="paraguas_parado", f=0, hueso="Wrist.L", arriba=(0, 0, 1), frente=(0, -1, 0)),
    "micro": dict(clip="micro_parado", f=0, hueso="Wrist.R", arriba=(0, -0.25, 0.97), frente=(0, -1, 0)),
    "camara_foto": dict(clip="foto_disparar", f=40, hueso="Wrist.R", arriba=(0, 0, 1), frente=(0, -1, 0),
                        desplaza=(0.072, 0, 0.004)),
    "movil": dict(clip="movil_llamada", f=0, hueso="Wrist.R", arriba=(0.12, 0.3, 0.95), frente=(-1, 0, 0),
                  desplaza=(0.014, 0.02, 0.035)),
}


# ------------------------------------------------------------------ utilidades de Blender

def importar(sexo):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(DIR / f"ropa_{sexo}.glb"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    return arm


def canales(accion):
    return accion.layers[0].strips[0].channelbag(accion.slots[0])


def usar(arm, accion):
    arm.animation_data.action = accion
    arm.animation_data.action_slot = accion.slots[0]


def objetivo(arm, nombre, hueso="Chest"):
    e = bpy.data.objects.new(nombre, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = arm
    e.parent_type = "BONE"
    e.parent_bone = hueso
    e.rotation_mode = "QUATERNION"
    return e


def colocar(arm, e, pos, rot=None):
    """Pone el vacío en `pos` (espacio del esqueleto) con el pecho como en el primer fotograma del clip base,
    y devuelve su transformación local: a partir de ahí acompaña al pecho."""
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()
    m = Matrix.Translation(Vector(pos))
    if rot is not None:
        m = m @ rot.to_4x4()
    e.matrix_world = arm.matrix_world @ m
    bpy.context.view_layer.update()
    return e.location.copy(), e.rotation_quaternion.copy()


def cadena(lado):
    return [f"UpperArm.{lado}", f"LowerArm.{lado}", f"Wrist.{lado}"]


def construir_clip(arm, nombre, d):
    esc = bpy.context.scene
    base = bpy.data.actions[d["base"]]
    accion = base.copy()
    accion.name = nombre
    usar(arm, accion)
    fin = d.get("fin") or int(round(base.frame_range[1]))
    accion.frame_range = (0, fin)
    accion.use_frame_range = True
    pb = arm.pose.bones
    lados = [l for l in ("L", "R") if d.get(l)]
    vacios = []
    for lado in lados:
        e = objetivo(arm, f"obj_{lado}")
        p = objetivo(arm, f"polo_{lado}")
        vacios += [e, p]
        px, py, pz = d.get("polos", {}).get(lado, (0.35, 0.35, -0.45))
        colocar(arm, p, polo(lado, px, py, pz))
        ik = pb[f"LowerArm.{lado}"].constraints.new("IK")
        ik.name = "IK"
        ik.target = e
        ik.chain_count = 2
        ik.pole_target = p
        ik.pole_angle = math.radians(180 if lado == "L" else 0)  # codo hacia abajo y afuera
        cr = pb[f"Wrist.{lado}"].constraints.new("COPY_ROTATION")
        cr.name = "CR"
        cr.target = e
        for f, puno, dedos, palma, peso in [k if len(k) == 5 else (*k, 1.0) for k in d[lado]]:
            rot = mano(lado, dedos, palma)
            loc, q = colocar(arm, e, Vector(puno) - rot.col[1] * PUNO, rot)
            e.location = loc
            e.rotation_quaternion = q
            e.keyframe_insert("location", frame=f)
            e.keyframe_insert("rotation_quaternion", frame=f)
            ik.influence = peso
            cr.influence = peso
            ik.keyframe_insert("influence", frame=f)
            cr.keyframe_insert("influence", frame=f)
        if e.animation_data and e.animation_data.action:
            for fc in canales(e.animation_data.action).fcurves:
                for k in fc.keyframe_points:
                    k.interpolation = "BEZIER"
                    k.easing = "AUTO"

    # 1) Muestrear la postura con IK en todos los fotogramas
    huesos = [h for l in lados for h in cadena(l)]
    muestras = {}
    for f in range(0, fin + 1):
        esc.frame_set(f)
        muestras[f] = {h: pb[h].matrix.copy() for h in huesos}

    # 2) Quitar restricciones, sus curvas y las curvas viejas de esos huesos; hornear
    for lado in lados:
        for h in (f"LowerArm.{lado}", f"Wrist.{lado}"):
            for c in list(pb[h].constraints):
                pb[h].constraints.remove(c)
    cb = canales(accion)
    for fc in list(cb.fcurves):
        dp = fc.data_path
        if "constraints" in dp or any(f'"{h}"' in dp for h in huesos):
            cb.fcurves.remove(fc)
    previo = {}
    for f in range(0, fin + 1):
        esc.frame_set(f)
        for h in huesos:
            pb[h].matrix = muestras[f][h]
            bpy.context.view_layer.update()
            q = pb[h].rotation_quaternion.copy()
            if h in previo and previo[h].dot(q) < 0:
                q.negate()
            pb[h].rotation_quaternion = q
            previo[h] = q
            pb[h].keyframe_insert("rotation_quaternion", frame=f, group=h)
    for e in vacios:
        bpy.data.objects.remove(e)

    # 3) Dedos: cierran sobre el objeto (los clips base no los animan)
    for lado, grados in d.get("cerrar", {}).items():
        por_dedo = d.get("dedos_r", {}) if lado == "R" else {}
        for n in DEDOS:
            g = por_dedo.get(n, grados)
            for k in (1, 2, 3):
                b = pb.get(f"{n}{k}.{lado}")
                if not b:
                    continue
                b.rotation_mode = "QUATERNION"
                giro = math.radians(g * (0.7 if k == 1 else 1.0)) * (-1 if lado == "L" else 1)
                b.rotation_quaternion = Euler((0, 0, giro)).to_quaternion()
                b.keyframe_insert("rotation_quaternion", frame=0, group=b.name)
                b.keyframe_insert("rotation_quaternion", frame=fin, group=b.name)
                b.rotation_quaternion = Quaternion()

    # 4) Cabeza: giro extra interpolado entre llaves, sobre la cabeza del clip base
    llaves = d.get("cabeza")
    if llaves:
        cab = pb["Head"]
        base_q = {}
        for f in range(0, fin + 1):
            esc.frame_set(f)
            base_q[f] = cab.rotation_quaternion.copy()
        for fc in list(cb.fcurves):
            if '"Head"' in fc.data_path and fc.data_path.endswith("rotation_quaternion"):
                cb.fcurves.remove(fc)
        for f in range(0, fin + 1):
            delta = interpolar(llaves, f)
            extra = Euler((math.radians(delta[0]), math.radians(delta[1]), math.radians(delta[2])), "YXZ").to_quaternion()
            cab.rotation_quaternion = base_q[f] @ extra
            cab.keyframe_insert("rotation_quaternion", frame=f, group="Head")
    return accion


def interpolar(llaves, f):
    if len(llaves) == 1 or f <= llaves[0][0]:
        return llaves[0][1:]
    for a, b in zip(llaves, llaves[1:]):
        if a[0] <= f <= b[0]:
            t = (f - a[0]) / max(1, b[0] - a[0])
            t = t * t * (3 - 2 * t)
            return tuple(x + (y - x) * t for x, y in zip(a[1:], b[1:]))
    return llaves[-1][1:]


def a_gltf(v):
    """Blender (Z arriba, frente −Y) → glTF (Y arriba, frente +Z)."""
    return [round(v[0], 5), round(v[2], 5), round(-v[1], 5)]


def sitio_accesorio(arm, clips, a):
    """Matriz del accesorio (espacio del esqueleto) en su fotograma de referencia: +Y arriba, +Z frente."""
    usar(arm, clips[a["clip"]])
    bpy.context.scene.frame_set(a["f"])
    bpy.context.view_layer.update()
    h = arm.pose.bones[a["hueso"]]
    m = arm.matrix_world @ h.matrix
    # Punto del accesorio: el centro del puño, más un desplazamiento en los ejes del esqueleto
    punto = m.translation + m.to_3x3().col[1].normalized() * PUNO + Vector(a.get("desplaza", (0, 0, 0)))
    y = Vector(a["arriba"]).normalized()
    z = Vector(a["frente"])
    z = (z - y * z.dot(y)).normalized()
    rot = Matrix((y.cross(z), y, z)).transposed()
    return punto, Matrix.Translation(punto) @ rot.to_4x4()


def accesorios(arm, clips):
    """Punto de agarre y ejes de cada accesorio en el espacio del modelo glTF."""
    out = {}
    for nombre, a in ACCESORIOS.items():
        punto, _ = sitio_accesorio(arm, clips, a)
        out[nombre] = {
            "clip": a["clip"], "t": round(a["f"] / bpy.context.scene.render.fps, 4),
            "hueso": a["hueso"].replace(".", ""),
            "punto": a_gltf(punto), "arriba": a_gltf(Vector(a["arriba"]).normalized()),
            "frente": a_gltf(Vector(a["frente"]).normalized()),
        }
    return out


def exportar(arm, clips, ruta):
    for a in list(bpy.data.actions):
        if a.name not in clips:
            bpy.data.actions.remove(a)
    for o in list(bpy.data.objects):
        if o is not arm:
            bpy.data.objects.remove(o)
    arm.animation_data.action = None
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)
    for nombre, a in clips.items():
        a.use_fake_user = True
        tr = arm.animation_data.nla_tracks.new()
        tr.name = nombre
        tira = tr.strips.new(nombre, 0, a)
        tira.action_slot = a.slots[0]
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bruto = ruta.with_suffix(".bruto.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(bruto), export_format="GLB", use_selection=True,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_optimize_animation_size=True, export_skins=False, export_morph=False,
        export_def_bones=False, export_yup=True, export_apply=False,
    )


def maquetas(arm, clips):
    """Accesorios de prueba colgados de la mano (solo para las imágenes de revisión)."""
    piezas = {
        "paraguas": [("cil", 0.012, 0.9, (0, 0.34, 0)), ("cono", 0.5, 0.2, (0, 0.85, 0))],
        "micro": [("cil", 0.014, 0.17, (0, 0.03, 0)), ("esfera", 0.028, 0, (0, 0.13, 0))],
        "camara_foto": [("caja", (0.13, 0.085, 0.07), 0, (0, 0, 0)), ("cilz", 0.032, 0.1, (0, 0, 0.08))],
        "movil": [("caja", (0.072, 0.15, 0.01), 0, (0, 0, 0))],
    }
    for nombre, a in ACCESORIOS.items():
        if a["clip"] not in clips:
            continue
        _, m = sitio_accesorio(arm, clips, a)
        raiz = bpy.data.objects.new("acc_" + nombre, None)
        bpy.context.scene.collection.objects.link(raiz)
        for tipo, r, h, off in piezas[nombre]:
            if tipo == "cil":
                bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, rotation=(math.pi / 2, 0, 0))
            elif tipo == "cilz":
                bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h)
            elif tipo == "cono":
                bpy.ops.mesh.primitive_cone_add(radius1=r, depth=h, rotation=(-math.pi / 2, 0, 0))
            elif tipo == "esfera":
                bpy.ops.mesh.primitive_uv_sphere_add(radius=r)
            else:
                bpy.ops.mesh.primitive_cube_add(size=1)
                bpy.context.object.scale = r
            o = bpy.context.object
            o.location = Vector(off)  # en los ejes del accesorio: +Y arriba, +Z frente
            o.parent = raiz
        raiz.matrix_world = m
        bpy.context.view_layer.update()
        guardada = raiz.matrix_world.copy()
        raiz.parent = arm
        raiz.parent_type = "BONE"
        raiz.parent_bone = a["hueso"]
        bpy.context.view_layer.update()
        raiz.matrix_world = guardada


def recortar(bruto, ruta):
    """Quita las pistas que el juego no usa (escala, y traslación salvo en Body y los pies, como los clips
    originales) y deja que gltf-transform quite las llaves redundantes y los datos huérfanos."""
    datos = bruto.read_bytes()
    n = struct.unpack("<I", datos[12:16])[0]
    g = json.loads(datos[20:20 + n])
    binario = datos[20 + n + 8:]
    con_traslacion = {"Body", "Foot.L", "Foot.R", "Root"}
    for a in g["animations"]:
        canales = [c for c in a["channels"] if c["target"]["path"] == "rotation"
                   or (c["target"]["path"] == "translation" and g["nodes"][c["target"]["node"]]["name"] in con_traslacion)]
        muestreos = []
        for c in canales:
            muestreos.append(a["samplers"][c["sampler"]])
            c["sampler"] = len(muestreos) - 1
        a["channels"], a["samplers"] = canales, muestreos
    js = json.dumps(g, separators=(",", ":")).encode("utf-8")
    js += b" " * (-len(js) % 4)
    binario += b"\0" * (-len(binario) % 4)
    total = 12 + 8 + len(js) + 8 + len(binario)
    salida = bytearray(struct.pack("<III", 0x46546C67, 2, total))
    salida += struct.pack("<II", len(js), 0x4E4F534A) + js
    salida += struct.pack("<II", len(binario), 0x004E4942) + binario
    bruto.write_bytes(bytes(salida))
    npx = shutil.which("npx") or "npx"
    for paso in (["resample", str(bruto), str(bruto), "--tolerance", "0.0002"], ["prune", str(bruto), str(ruta)]):
        subprocess.run([npx, "--yes", "@gltf-transform/cli@4", *paso], check=True, shell=sys.platform == "win32")
    bruto.unlink()


def muestras(arm, clips, carpeta, sexo):
    """Imágenes de cada clip (de frente y de lado) en unos fotogramas, con un traje puesto."""
    esc = bpy.context.scene
    maquetas(arm, clips)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    esc.collection.objects.link(cam)
    esc.camera = cam
    cam.data.lens = 38
    esc.render.engine = "BLENDER_WORKBENCH"
    esc.render.resolution_x, esc.render.resolution_y = 420, 520
    esc.display.shading.light = "STUDIO"
    esc.display.shading.color_type = "MATERIAL"
    carpeta.mkdir(parents=True, exist_ok=True)
    propio = {"paraguas": "paraguas", "micro": "micro", "foto": "camara_foto", "movil": "movil", "mirar": "movil"}
    for nombre, accion in clips.items():
        usar(arm, accion)
        acc = next((v for k, v in propio.items() if nombre.startswith(k)), None)
        for o in bpy.data.objects:
            if o.name.startswith("acc_"):
                visible = o.name == "acc_" + str(acc)
                for x in [o, *o.children]:
                    x.hide_render = not visible
        fin = int(accion.frame_range[1])
        for f in sorted({0, fin // 3, (2 * fin) // 3}):
            esc.frame_set(f)
            for vista, loc in (("f", (0.5, -2.2, 1.45)), ("l", (2.1, -0.9, 1.4))):
                cam.location = loc
                cam.rotation_euler = (Vector((0, 0, 1.15)) - cam.location).to_track_quat("-Z", "Y").to_euler()
                esc.render.filepath = str(carpeta / f"{sexo}_{nombre}_{f:03d}{vista}.png")
                bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--muestras", type=Path, help="Carpeta para imágenes de revisión de cada clip")
    ap.add_argument("--solo", nargs="*", help="Solo estos clips (para revisar)")
    ap.add_argument("--sexo", nargs="*", default=["hombre", "mujer"])
    ap.add_argument("--sin-exportar", action="store_true")
    args = ap.parse_args(argv)
    info = {"clips": [], "accesorios": None}
    for sexo in args.sexo:
        arm = importar(sexo)
        clips = {}
        for nombre, d in CLIPS.items():
            if args.solo and nombre not in args.solo:
                continue
            clips[nombre] = construir_clip(arm, nombre, d)
            print(f"{sexo}: {nombre} ({int(clips[nombre].frame_range[1])} fotogramas)")
        if not args.solo:
            acc = accesorios(arm, clips)
            info["accesorios"] = info["accesorios"] or {}
            info["accesorios"][sexo] = acc
        if args.muestras:
            for o in list(bpy.data.objects):
                if o.type == "MESH" and not o.name.startswith("Suit_" if sexo == "hombre" else "Casual_"):
                    o.hide_render = True
            muestras(arm, clips, args.muestras, sexo)
        if args.sin_exportar or args.solo:
            continue
        ruta = DIR / f"gestos_{sexo}.glb"
        exportar(arm, clips, ruta)
        recortar(ruta.with_suffix(".bruto.glb"), ruta)
        datos = ruta.read_bytes()
        info[sexo] = {"glb": ruta.name, "hash": hashlib.sha1(datos).hexdigest()[:10], "kb": round(len(datos) / 1024)}
        info["clips"] = list(clips)
        print(f"{ruta.name}: {info[sexo]['kb']} KB")
    if args.sin_exportar or args.solo:
        return
    ropa = DIR / "ropa.json"
    datos = json.loads(ropa.read_text(encoding="utf-8"))
    datos["gestos"] = {
        "fuente": "scripts/blender/gestos.py (Blender, IK horneado sobre los clips CC0 de Quaternius)",
        "clips": info["clips"],
        **{s: info[s] for s in args.sexo},
        "accesorios": info["accesorios"],
    }
    ropa.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
