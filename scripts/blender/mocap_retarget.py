"""
Retargetea clips de captura de movimiento abiertos (CMU Motion Capture BVH)
al esqueleto `game_engine` de MPFB2 (53 huesos) y exporta los 11 clips base
de la Fase 3 (`PLAN-PERSONAJES-V2.md`) en un único `animaciones.glb` ligero.

Uso:
  blender --background --python scripts/blender/mocap_retarget.py

Salida:
  public/assets/paddock/personajes/v2/animaciones.glb
  public/assets/paddock/personajes/v2/animaciones.json
"""

import json
import math
import urllib.request
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

RAIZ = Path(__file__).resolve().parents[2]
MOCAP_DIR = RAIZ / "scripts" / "blender" / "mocap"
CACHE_DIR = MOCAP_DIR / "cache"
FUENTES_JSON = MOCAP_DIR / "fuentes.json"
OUT_DIR = RAIZ / "public" / "assets" / "paddock" / "personajes" / "v2"
RIG_REF = OUT_DIR / "hombre_hi.glb"

FPS_DESTINO = 24

# Mapeo de huesos MPFB2 (game_engine) <- CMU BVH (convención MotionBuilder de B. Hahne)
MAPA_HUESOS = [
    ("pelvis", "Hips"),
    ("spine_01", "LowerBack"),
    ("spine_02", "Spine"),
    ("spine_03", "Spine1"),
    ("neck_01", "Neck"),
    ("head", "Head"),
    ("upperarm_l", "LeftArm"),
    ("lowerarm_l", "LeftForeArm"),
    ("hand_l", "LeftHand"),
    ("upperarm_r", "RightArm"),
    ("lowerarm_r", "RightForeArm"),
    ("hand_r", "RightHand"),
    ("thigh_l", "LeftUpLeg"),
    ("calf_l", "LeftLeg"),
    ("foot_l", "LeftFoot"),
    ("ball_l", "LeftToeBase"),
    ("thigh_r", "RightUpLeg"),
    ("calf_r", "RightLeg"),
    ("foot_r", "RightFoot"),
    ("ball_r", "RightToeBase"),
]

HUESOS_BRAZOS_CABEZA = {
    "neck_01", "head",
    "upperarm_l", "lowerarm_l", "hand_l",
    "upperarm_r", "lowerarm_r", "hand_r",
}

# Definición de los clips base retargeteados desde CMU BVH (120 fps -> 24 fps, paso=5)
# Los intervalos están elegidos para ciclos naturales sin saltos.
CLIPS_MOCAP = {
    "parado":        {"bvh": "137_28", "ini": 120,  "fin": 540,  "paso": 5, "blend": 10, "modo": "sitio"},
    "parado_formal": {"bvh": "19_08",  "ini": 40,   "fin": 460,  "paso": 5, "blend": 10, "modo": "sitio"},
    "andar":         {"bvh": "07_01",  "ini": 60,   "fin": 190,  "paso": 5, "blend": 5,  "modo": "ciclo_andar"},
    "andar_formal":  {"bvh": "07_12",  "ini": 55,   "fin": 170,  "paso": 5, "blend": 5,  "modo": "ciclo_andar"},
    "hablar":        {"bvh": "18_08",  "ini": 250,  "fin": 730,  "paso": 5, "blend": 10, "modo": "sitio"},
    "escuchar":      {"bvh": "19_08",  "ini": 300,  "fin": 780,  "paso": 5, "blend": 10, "modo": "sitio"},
    "sentado":       {"bvh": "114_05", "ini": 2120, "fin": 2440, "paso": 5, "blend": 10, "modo": "sentado"},
}


def asegurar_bvh():
    """Descarga los BVH de CMU definidos en fuentes.json si no están en caché local."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    fuentes = json.loads(FUENTES_JSON.read_text(encoding="utf-8"))
    origen = fuentes["origen"]
    for cid, info in fuentes["bvh"].items():
        dst = CACHE_DIR / f"{cid}.bvh"
        if dst.exists() and dst.stat().st_size > 1024:
            continue
        url = f"{origen}/{info['ruta']}"
        print(f"Descargando {url} ...")
        urllib.request.urlretrieve(url, dst)


def limpiar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.render.fps = FPS_DESTINO


def cargar_rig_mpfb2():
    """
    Crea el esqueleto `game_engine` nativo de MPFB2 (exactamente igual que `personajes_v2.py`,
    sin reimportar el glTF para no alterar los ejes/roll locales de los huesos).
    """
    macro = TargetService.get_default_macro_info_dict()
    macro["gender"] = 1.0
    macro["height"] = 0.52
    macro["muscle"] = 0.55
    macro["weight"] = 0.45
    basemesh = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(basemesh, "game_engine", import_weights=False)
    bpy.data.objects.remove(basemesh, do_unlink=True)
    rig.name = "Rig_MPFB2"
    rig.location = (0, 0, 0)
    rig.rotation_euler = (0, 0, 0)
    rig.scale = (1, 1, 1)
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
        pb.scale = Vector((1, 1, 1))
    bpy.context.view_layer.update()
    return rig


def calcular_tpose_mpfb2(rig):
    """
    Devuelve la orientación en espacio mundo de cada hueso del rig MPFB2 puesto en
    pose T (brazos horizontales en +-X), equivalente al fotograma 1 de los BVH de CMU.
    """
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
    bpy.context.view_layer.update()

    # Subir brazos de pose A (~42° abajo) a pose T horizontal (+X izq, -X der)
    for lado, objetivo in [("l", Vector((1, 0, 0))), ("r", Vector((-1, 0, 0)))]:
        for hname in (f"upperarm_{lado}", f"lowerarm_{lado}", f"hand_{lado}"):
            pb = rig.pose.bones.get(hname)
            if not pb:
                continue
            bpy.context.view_layer.update()
            mw = rig.matrix_world @ pb.matrix
            actual_dir = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
            q_diff = actual_dir.rotation_difference(objetivo)
            r_nuevo = q_diff.to_matrix() @ mw.to_3x3()
            aplicar_rot_mundo(rig, pb, r_nuevo)
            bpy.context.view_layer.update()

    tpose = {}
    for dst_name, _ in MAPA_HUESOS:
        pb = rig.pose.bones[dst_name]
        tpose[dst_name] = (rig.matrix_world @ pb.matrix).to_3x3().normalized()

    # Guardar posición en reposo de pelvis y altura de pierna
    pelvis_z = (rig.matrix_world @ rig.pose.bones["pelvis"].matrix).translation.z
    pie_z = (rig.matrix_world @ rig.pose.bones["foot_l"].matrix).translation.z
    altura_pierna = max(0.3, pelvis_z - pie_z)

    # Volver a reposo
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
    bpy.context.view_layer.update()
    return tpose, pelvis_z, altura_pierna


def aplicar_rot_mundo(rig, pb, r_mundo_deseada: Matrix):
    """Asigna `pb.rotation_quaternion` para alcanzar `r_mundo_deseada` (3x3) en espacio mundo."""
    # En Blender: M_pose_world = rig.matrix_world @ M_parent_pose @ M_parent_rest^-1 @ M_bone_rest @ M_basis
    if pb.parent:
        m_parent_world = rig.matrix_world @ pb.parent.matrix
        m_rel_rest = pb.parent.bone.matrix_local.inverted() @ pb.bone.matrix_local
        r_ref = (m_parent_world @ m_rel_rest).to_3x3().normalized()
    else:
        r_ref = (rig.matrix_world @ pb.bone.matrix_local).to_3x3().normalized()
    r_local = r_ref.inverted() @ r_mundo_deseada
    pb.rotation_quaternion = r_local.to_quaternion().normalized()


def importar_bvh(bvh_id: str):
    path = CACHE_DIR / f"{bvh_id}.bvh"
    bpy.ops.import_anim.bvh(
        filepath=str(path),
        global_scale=0.056444,
        use_fps_scale=False,
        update_scene_fps=False,
        update_scene_duration=False,
    )
    bvh = bpy.context.active_object
    bvh.name = f"BVH_{bvh_id}"
    return bvh


def detectar_yaw_bvh(bvh, frame_ini: int, frame_fin: int) -> float:
    """Calcula el ángulo horizontal medio hacia el que mira `Hips` en el tramo [ini, fin]."""
    scene = bpy.context.scene
    # En frame 1 (T-pose CMU), LeftUpLeg - RightUpLeg da el eje lateral (+X del actor).
    scene.frame_set(1)
    bpy.context.view_layer.update()
    p_l = (bvh.matrix_world @ bvh.pose.bones["LeftUpLeg"].matrix).translation
    p_r = (bvh.matrix_world @ bvh.pose.bones["RightUpLeg"].matrix).translation
    lat_1 = (p_l - p_r)
    lat_1.z = 0
    lat_1.normalize()
    # Vector frente = lat x +Z (si lat apunta a +X, frente apunta a -Y, igual que MPFB2!)
    frente_1 = lat_1.cross(Vector((0, 0, 1))).normalized()

    # Promediar vector frente real en el tramo
    suma = Vector((0, 0, 0))
    muestras = max(1, (frame_fin - frame_ini) // 15)
    for k in range(muestras + 1):
        f = frame_ini + int((frame_fin - frame_ini) * k / muestras)
        scene.frame_set(f)
        bpy.context.view_layer.update()
        pl = (bvh.matrix_world @ bvh.pose.bones["LeftUpLeg"].matrix).translation
        pr = (bvh.matrix_world @ bvh.pose.bones["RightUpLeg"].matrix).translation
        lat = pl - pr
        lat.z = 0
        if lat.length > 1e-4:
            lat.normalize()
            suma += lat.cross(Vector((0, 0, 1)))
    if suma.length < 1e-4:
        return 0.0
    suma.normalize()
    # Queremos alinear `suma` con `-Y` (frente de MPFB2)
    ang_actual = math.atan2(suma.y, suma.x)
    ang_objetivo = -math.pi / 2.0
    return ang_objetivo - ang_actual


def buscar_ciclo_andar(bvh, ini: int, fin: int):
    """
    Afina [ini, fin] para que empiece y termine en la misma fase de zancada
    (pie izquierdo adelantado pasando por cruce vertical) y el bucle sea limpio.
    """
    scene = bpy.context.scene
    mejor_ini = ini
    mejor_fin = fin
    # Buscar dos máximos locales consecutivos de la diferencia entre pie izquierdo y derecho
    diffs = []
    for f in range(ini, fin + 1):
        scene.frame_set(f)
        bpy.context.view_layer.update()
        hl = (bvh.matrix_world @ bvh.pose.bones["LeftFoot"].matrix).translation
        hr = (bvh.matrix_world @ bvh.pose.bones["RightFoot"].matrix).translation
        hips = (bvh.matrix_world @ bvh.pose.bones["Hips"].matrix).translation
        # Proyección a lo largo del avance (vector medio del pie)
        diffs.append((f, (hl - hips).length - (hr - hips).length, hl.z - hr.z))
    # Buscar cruce de 0 ascendente en (hl.z - hr.z)
    cruces = []
    for i in range(1, len(diffs)):
        if diffs[i - 1][2] <= 0 < diffs[i][2]:
            cruces.append(diffs[i][0])
    if len(cruces) >= 2:
        mejor_ini = cruces[0]
        mejor_fin = cruces[1]
        if mejor_fin - mejor_ini < 80 and len(cruces) >= 3:
            mejor_fin = cruces[2]
    return mejor_ini, mejor_fin


def retargetear_clip(rig, tpose_dst, pelvis_z_dst, altura_pierna_dst, nombre: str, cfg: dict):
    """Retargetea un tramo de un BVH de CMU y devuelve un diccionario de fotogramas muestreados."""
    scene = bpy.context.scene
    bvh = importar_bvh(cfg["bvh"])

    # Orientación T-pose del BVH en frame 1
    scene.frame_set(1)
    bpy.context.view_layer.update()

    # Alinear orientación del T-pose BVH a -Y (igual que MPFB2)
    p_l1 = (bvh.matrix_world @ bvh.pose.bones["LeftUpLeg"].matrix).translation
    p_r1 = (bvh.matrix_world @ bvh.pose.bones["RightUpLeg"].matrix).translation
    lat1 = (p_l1 - p_r1)
    lat1.z = 0
    lat1.normalize()
    frente1 = lat1.cross(Vector((0, 0, 1))).normalized()
    yaw_tpose = (-math.pi / 2.0) - math.atan2(frente1.y, frente1.x)
    r_align_tpose = Matrix.Rotation(yaw_tpose, 3, "Z")

    tpose_src = {}
    for _, src_name in MAPA_HUESOS:
        pb = bvh.pose.bones[src_name]
        tpose_src[src_name] = (r_align_tpose @ (bvh.matrix_world @ pb.matrix).to_3x3()).normalized()

    hips_z_1 = (bvh.matrix_world @ bvh.pose.bones["Hips"].matrix).translation.z
    pie_z_1 = (bvh.matrix_world @ bvh.pose.bones["LeftFoot"].matrix).translation.z
    altura_pierna_src = max(0.3, hips_z_1 - pie_z_1)
    escala_z = altura_pierna_dst / altura_pierna_src

    ini, fin = cfg["ini"], cfg["fin"]
    if cfg["modo"] == "ciclo_andar":
        ini, fin = buscar_ciclo_andar(bvh, ini, fin)

    yaw_clip = detectar_yaw_bvh(bvh, ini, fin)
    r_align_clip = Matrix.Rotation(yaw_clip, 3, "Z")

    frames_src = list(range(ini, fin + 1, cfg["paso"]))
    muestras = []  # lista de dict {bone: Quaternion, "_pelvis_dz": float}

    for f in frames_src:
        scene.frame_set(f)
        bpy.context.view_layer.update()

        # Reset pose antes de evaluar cadena padre -> hijo
        for pb in rig.pose.bones:
            pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
            pb.location = Vector((0, 0, 0))

        # Desplazamiento vertical de pelvis (en el sitio)
        hips_z = (bvh.matrix_world @ bvh.pose.bones["Hips"].matrix).translation.z
        dz = (hips_z - hips_z_1) * escala_z
        if cfg["modo"] == "sentado":
            dz = max(-0.48, min(-0.22, dz))
        else:
            dz = max(-0.14, min(0.10, dz))

        frame_data = {"_pelvis_dz": dz}

        # Aplicar padre -> hijo en el orden de MAPA_HUESOS
        for dst_name, src_name in MAPA_HUESOS:
            pb_src = bvh.pose.bones[src_name]
            pb_dst = rig.pose.bones[dst_name]
            r_src_f = (r_align_clip @ (bvh.matrix_world @ pb_src.matrix).to_3x3()).normalized()
            delta_w = r_src_f @ tpose_src[src_name].inverted()
            r_dst_des = (delta_w @ tpose_dst[dst_name]).normalized()

            bpy.context.view_layer.update()
            aplicar_rot_mundo(rig, pb_dst, r_dst_des)
            frame_data[dst_name] = pb_dst.rotation_quaternion.copy()

        muestras.append(frame_data)

    # Limpiar BVH temporal
    bpy.data.objects.remove(bvh, do_unlink=True)

    # Suavizado cíclico de cierre (slerp de los últimos N frames hacia el frame 0)
    n_blend = min(cfg["blend"], len(muestras) // 3)
    if n_blend >= 2:
        f0 = muestras[0]
        total = len(muestras)
        for k in range(n_blend):
            t = (k + 1) / (n_blend + 1)
            # Smoothstep
            s = t * t * (3.0 - 2.0 * t)
            idx = total - n_blend + k
            muestras[idx]["_pelvis_dz"] = (1.0 - s) * muestras[idx]["_pelvis_dz"] + s * f0["_pelvis_dz"]
            for dst_name, _ in MAPA_HUESOS:
                q_a = muestras[idx][dst_name]
                q_b = f0[dst_name]
                if q_a.dot(q_b) < 0:
                    q_b = -q_b
                muestras[idx][dst_name] = q_a.slerp(q_b, s).normalized()
        # Cerrar bucle exacto
        muestras.append({k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in muestras[0].items()})

    print(f"  Retarget {nombre:15s} <- {cfg['bvh']} [{ini}:{fin}] => {len(muestras)} frames ({(len(muestras)-1)/FPS_DESTINO:.2f}s)")
    return muestras


def calmar_sentado(muestras, factor_calma: float = 0.84):
    """
    Estabiliza `sentado` amortiguando el balanceo exagerado de pelvis, tronco y cabeza del BVH 114_05
    hacia la postura erguida media, conservando respiración y micromovimientos naturales.
    """
    if not muestras:
        return muestras
    # Calcular pose de referencia media (cuaternión promedio por hueso)
    ref = {}
    ref["_pelvis_dz"] = sum(f["_pelvis_dz"] for f in muestras) / len(muestras)
    for dst_name, _ in MAPA_HUESOS:
        q0 = muestras[0][dst_name]
        acc = Quaternion((0.0, 0.0, 0.0, 0.0))
        for f in muestras:
            q = f[dst_name]
            if q.dot(q0) < 0:
                q = -q
            acc.w += q.w
            acc.x += q.x
            acc.y += q.y
            acc.z += q.z
        ref[dst_name] = acc.normalized() if acc.magnitude > 1e-5 else q0.copy()

    res = []
    for f in muestras:
        nf = {"_pelvis_dz": f["_pelvis_dz"] * (1.0 - factor_calma) + ref["_pelvis_dz"] * factor_calma}
        for dst_name, _ in MAPA_HUESOS:
            qa = f[dst_name]
            qb = ref[dst_name]
            if qa.dot(qb) < 0:
                qb = -qb
            # Piernas y tronco casi fijos; cabeza y brazos con ligera vida
            k = 0.90 if dst_name in ("pelvis", "spine_01", "spine_02", "spine_03", "thigh_l", "thigh_r", "calf_l", "calf_r") else factor_calma
            nf[dst_name] = qa.slerp(qb, k).normalized()
        res.append(nf)
    return res


def mezclar_sentado_hablar(m_sentado, m_hablar):
    """Mantiene la postura sentada serena y añade solo gestos suaves de cabeza y brazos al hablar."""
    n = min(len(m_sentado), len(m_hablar))
    res = []
    # Postura base de referencia de hablar (frame 0) para extraer solo el delta suave de conversación
    ref_h = m_hablar[0]
    for i in range(n):
        f = {}
        f["_pelvis_dz"] = m_sentado[i]["_pelvis_dz"]
        for dst_name, _ in MAPA_HUESOS:
            q_base = m_sentado[i][dst_name].copy()
            if dst_name in HUESOS_BRAZOS_CABEZA:
                q_h = m_hablar[i][dst_name]
                q_r = ref_h[dst_name]
                if q_h.dot(q_r) < 0:
                    q_h = -q_h
                # Delta relativo respecto al reposo de hablar, atenuado para no cabecear ni agitar brazos
                q_delta = q_r.conjugated() @ q_h
                amp = 0.22 if dst_name in ("neck_01", "head") else 0.30
                q_suave = Quaternion((1, 0, 0, 0)).slerp(q_delta, amp).normalized()
                q_base = (q_base @ q_suave).normalized()
            f[dst_name] = q_base
        res.append(f)
    return res


def aplicar_capa_asentir(base):
    """Añade dos asentimientos naturales de cabeza sobre `parado_formal`."""
    res = []
    n = len(base)
    for i, f in enumerate(base):
        nf = {k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in f.items()}
        t = i / max(1, n - 1)
        # Dos inclinaciones suaves hacia delante en el primer y segundo tercio
        onda = (
            math.exp(-((t - 0.25) / 0.08) ** 2)
            + 0.85 * math.exp(-((t - 0.55) / 0.08) ** 2)
        )
        ang = math.radians(16.0) * onda
        q_nod = Quaternion(Vector((1, 0, 0)), ang)
        nf["head"] = (nf["head"] @ q_nod).normalized()
        nf["neck_01"] = (nf["neck_01"] @ Quaternion(Vector((1, 0, 0)), ang * 0.45)).normalized()
        res.append(nf)
    return res


def calcular_rot_brazos_cruzados(rig, tpose_dst):
    """Calcula en espacio mundo una pose anatómica de brazos cruzados delante del pecho."""
    # En espacio mundo Blender: +X izq, -X der, -Y frente, +Z arriba
    def pose_brazo(lado: str, codo_dir: Vector, antebrazo_dir: Vector):
        # Construir frame ortonormal alineando +Y del hueso con `dir`
        def orientar(pb, dir_deseada: Vector):
            bpy.context.view_layer.update()
            mw = rig.matrix_world @ pb.matrix
            actual = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
            q = actual.rotation_difference(dir_deseada.normalized())
            aplicar_rot_mundo(rig, pb, q.to_matrix() @ mw.to_3x3())
            bpy.context.view_layer.update()
            return pb.rotation_quaternion.copy()

        for pb in rig.pose.bones:
            pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        bpy.context.view_layer.update()

        q_u = orientar(rig.pose.bones[f"upperarm_{lado}"], codo_dir)
        q_l = orientar(rig.pose.bones[f"lowerarm_{lado}"], antebrazo_dir)
        q_h = orientar(rig.pose.bones[f"hand_{lado}"], antebrazo_dir)
        return q_u, q_l, q_h

    # En Rig_MPFB2 el frente es -Y: codos hacia fuera/adelante y antebrazos cruzados altos delante del pecho
    ul, ll, hl = pose_brazo("l", Vector((0.28, -0.50, -0.82)), Vector((-0.94, -0.18, 0.28)))
    ur, lr, hr = pose_brazo("r", Vector((-0.28, -0.54, -0.79)), Vector((0.94, -0.22, 0.16)))

    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()
    return {
        "upperarm_l": ul, "lowerarm_l": ll, "hand_l": hl,
        "upperarm_r": ur, "lowerarm_r": lr, "hand_r": hr,
    }


def aplicar_capa_brazos_cruzados(base, rot_cruzados):
    """Superpone la pose de brazos cruzados con respiración sutil sobre `parado`."""
    res = []
    n = len(base)
    for i, f in enumerate(base):
        nf = {k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in f.items()}
        fase = 2.0 * math.pi * i / max(1, n - 1)
        resp = Quaternion(Vector((1, 0, 0)), math.radians(1.8) * math.sin(fase))
        for bname, q in rot_cruzados.items():
            nf[bname] = (q @ resp).normalized() if bname.startswith("upperarm") else q.copy()
        res.append(nf)
    return res


def calcular_rot_aplaudir(rig, abierto: float):
    """Pose anatómica de aplauso delante del pecho (`abierto` en 0=juntas, 1=abiertas)."""
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

    def orientar(pb, dir_deseada: Vector):
        bpy.context.view_layer.update()
        mw = rig.matrix_world @ pb.matrix
        actual = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = actual.rotation_difference(dir_deseada.normalized())
        aplicar_rot_mundo(rig, pb, q.to_matrix() @ mw.to_3x3())
        bpy.context.view_layer.update()
        return pb.rotation_quaternion.copy()

    # En Rig_MPFB2 el frente es -Y: codos adelantados y manos aplaudiendo delante del pecho
    sep_x = 0.26 * abierto
    ul = orientar(rig.pose.bones["upperarm_l"], Vector((0.28 + 0.14 * abierto, -0.68, -0.68)))
    ll = orientar(rig.pose.bones["lowerarm_l"], Vector((-0.62 + sep_x, -0.68, 0.36)))
    hl = orientar(rig.pose.bones["hand_l"], Vector((-0.55 + sep_x, -0.72, 0.42)))

    ur = orientar(rig.pose.bones["upperarm_r"], Vector((-0.28 - 0.14 * abierto, -0.68, -0.68)))
    lr = orientar(rig.pose.bones["lowerarm_r"], Vector((0.62 - sep_x, -0.68, 0.36)))
    hr = orientar(rig.pose.bones["hand_r"], Vector((0.55 - sep_x, -0.72, 0.42)))

    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()
    return {
        "upperarm_l": ul, "lowerarm_l": ll, "hand_l": hl,
        "upperarm_r": ur, "lowerarm_r": lr, "hand_r": hr,
    }


def aplicar_capa_aplaudir(rig, base):
    """Aplauso rítmico (~3 palmadas por segundo) sobre el cuerpo vivo de `parado`."""
    q_cerrado = calcular_rot_aplaudir(rig, 0.0)
    q_abierto = calcular_rot_aplaudir(rig, 1.0)
    # Recortar a 2 segundos (48 frames + 1 cierre) para 6 palmadas en bucle limpio
    n = min(49, len(base))
    res = []
    for i in range(n):
        f = base[i]
        nf = {k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in f.items()}
        t = i / max(1, n - 1)
        # 5 palmadas completas en el ciclo
        abierto = 0.5 - 0.5 * math.cos(2.0 * math.pi * 5.0 * t)
        for bname in q_cerrado:
            qa = q_cerrado[bname]
            qb = q_abierto[bname]
            if qa.dot(qb) < 0:
                qb = -qb
            nf[bname] = qa.slerp(qb, abierto).normalized()
        res.append(nf)
    return res


DEDOS_POR_LADO = {
    lado: [
        f"{dedo}_0{f}_{lado}"
        for dedo in ("thumb", "index", "middle", "ring", "pinky")
        for f in (1, 2, 3)
    ]
    for lado in ("l", "r")
}


def resolver_ik_brazo(
    rig,
    lado: str,
    objetivo_mano: Vector,
    polo_codo: Vector,
    dir_mano: Vector | None = None,
    cierre_dedos: float = 0.0,
    giro_antebrazo_deg: float = 0.0,
):
    """
    IK analítico de 2 huesos con límites anatómicos estrictos:
    - Calcula la posición exacta del codo en el plano (hombro, mano, polo_codo) sin poder invertir el codo.
    - Clampa la distancia [25 %, 96 %] de (L1 + L2) para evitar hiperextensión o cruce con el torso.
    - Aplica giro anatómico del antebrazo (`giro_antebrazo_deg`, pronación/supinación) y cierre
      natural de las 15 falanges alrededor del accesorio.
    """
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

    pb_u = rig.pose.bones[f"upperarm_{lado}"]
    pb_l = rig.pose.bones[f"lowerarm_{lado}"]
    pb_h = rig.pose.bones[f"hand_{lado}"]

    hombro = (rig.matrix_world @ pb_u.head).copy()
    l1 = max(0.15, (pb_u.tail - pb_u.head).length)
    l2 = max(0.15, (pb_l.tail - pb_l.head).length)

    v = objetivo_mano - hombro
    dist = v.length
    d_min = 0.25 * (l1 + l2)
    d_max = 0.96 * (l1 + l2)
    if dist < 1e-4:
        v = Vector((0, -1, -0.5)).normalized() * d_min
        dist = d_min
    elif dist < d_min or dist > d_max:
        dist = max(d_min, min(d_max, dist))
        v = v.normalized() * dist

    eje_u = v.normalized()
    # Vector perpendicular hacia el polo anatómico del codo (siempre hacia fuera y abajo)
    v_polo = polo_codo - hombro
    v_perp = v_polo - eje_u * v_polo.dot(eje_u)
    if v_perp.length < 1e-4:
        v_perp = Vector((1 if lado == "l" else -1, 0.1, -0.8))
        v_perp = v_perp - eje_u * v_perp.dot(eje_u)
    v_perp.normalize()

    cos_a = max(-0.98, min(0.98, (l1 * l1 + dist * dist - l2 * l2) / (2.0 * l1 * dist)))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))
    codo = hombro + eje_u * (l1 * cos_a) + v_perp * (l1 * sin_a)
    mano_real = hombro + v

    def orientar(pb, dir_deseada: Vector):
        bpy.context.view_layer.update()
        mw = rig.matrix_world @ pb.matrix
        actual = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = actual.rotation_difference(dir_deseada.normalized())
        aplicar_rot_mundo(rig, pb, q.to_matrix() @ mw.to_3x3())
        bpy.context.view_layer.update()
        return pb.rotation_quaternion.copy()

    dir_u = (codo - hombro).normalized()
    dir_l = (mano_real - codo).normalized()
    q_u = orientar(pb_u, dir_u)
    q_l = orientar(pb_l, dir_l)
    if abs(giro_antebrazo_deg) > 0.5:
        q_roll = Quaternion(Vector((0, 1, 0)), math.radians(giro_antebrazo_deg))
        pb_l.rotation_quaternion = (q_l @ q_roll).normalized()
        q_l = pb_l.rotation_quaternion.copy()
        bpy.context.view_layer.update()
    q_h = orientar(pb_h, (dir_mano if dir_mano is not None else dir_l).normalized())

    res = {f"upperarm_{lado}": q_u, f"lowerarm_{lado}": q_l, f"hand_{lado}": q_h}

    if cierre_dedos > 0.01:
        # Flexión progresiva más natural por falange (01 base, 02 media, 03 punta) + oposición de pulgar
        ang_01 = math.radians(66.0 * cierre_dedos)
        ang_02 = math.radians(78.0 * cierre_dedos)
        ang_03 = math.radians(52.0 * cierre_dedos)
        ang_p1 = math.radians(46.0 * cierre_dedos)
        ang_p2 = math.radians(38.0 * cierre_dedos)
        for dname in DEDOS_POR_LADO[lado]:
            if dname.startswith("thumb_01"):
                q_t = Quaternion(Vector((0, 0, 1)), -ang_p1 if lado == "r" else ang_p1)
                q_t = q_t @ Quaternion(Vector((1, 0, 0)), math.radians(24.0 * cierre_dedos))
                res[dname] = q_t.normalized()
            elif dname.startswith("thumb_"):
                res[dname] = Quaternion(Vector((1, 0, 0)), ang_p2).normalized()
            elif "_01_" in dname:
                res[dname] = Quaternion(Vector((1, 0, 0)), ang_01).normalized()
            elif "_02_" in dname:
                res[dname] = Quaternion(Vector((1, 0, 0)), ang_02).normalized()
            else:
                res[dname] = Quaternion(Vector((1, 0, 0)), ang_03).normalized()

    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()
    return res


def aplicar_capa_accesorio(
    base: list,
    rots_brazo: dict,
    cabeza_pitch_deg: float = 0.0,
    osc_mano_deg: float = 0.0,
    ciclos_osc: float = 1.0,
):
    """Superpone poses de brazo con IK anatómico + cierre de dedos sobre un clip mocap real."""
    res = []
    n = len(base)
    q_cab = Quaternion(Vector((1, 0, 0)), math.radians(cabeza_pitch_deg)) if abs(cabeza_pitch_deg) > 0.1 else None
    for i, f in enumerate(base):
        nf = {k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in f.items()}
        t = i / max(1, n - 1)
        s = math.sin(2.0 * math.pi * ciclos_osc * t)
        for bname, q in rots_brazo.items():
            if osc_mano_deg and bname.startswith("lowerarm_"):
                nf[bname] = (q @ Quaternion(Vector((1, 0, 0)), math.radians(osc_mano_deg) * s)).normalized()
            else:
                nf[bname] = q.copy()
        if q_cab is not None:
            nf["neck_01"] = (nf["neck_01"] @ q_cab).normalized()
        res.append(nf)
    return res


def generar_clips_accesorios(rig, base_parado, base_andar):
    """Genera los 10 clips de accesorios de Fase 4 con IK anatómico estricto."""
    clips = {}

    # 1-2. Micrófono (mano derecha en agarre neutro pulgar arriba: reposo pecho / entrevista)
    ik_micro_p = resolver_ik_brazo(
        rig, "r", Vector((-0.14, -0.34, 1.24)), Vector((-0.36, -0.06, 1.08)),
        dir_mano=Vector((0.10, -0.88, 0.45)), cierre_dedos=0.92, giro_antebrazo_deg=70.0,
    )
    clips["micro_parado"] = aplicar_capa_accesorio(base_parado, ik_micro_p, osc_mano_deg=2.5)

    ik_micro_e = resolver_ik_brazo(
        rig, "r", Vector((-0.08, -0.48, 1.38)), Vector((-0.34, -0.18, 1.16)),
        dir_mano=Vector((0.12, -0.88, 0.45)), cierre_dedos=0.92, giro_antebrazo_deg=70.0,
    )
    clips["micro_entrevista"] = aplicar_capa_accesorio(base_parado, ik_micro_e, osc_mano_deg=4.0, ciclos_osc=2.0)

    # 3-4. Paraguas (mano derecha en agarre firme vertical pulgar arriba sujetando el mástil)
    ik_paraguas = resolver_ik_brazo(
        rig, "r", Vector((-0.22, -0.34, 1.38)), Vector((-0.38, -0.08, 1.16)),
        dir_mano=Vector((0.0, -0.96, 0.25)), cierre_dedos=0.96, giro_antebrazo_deg=75.0,
    )
    clips["paraguas_parado"] = aplicar_capa_accesorio(base_parado, ik_paraguas, osc_mano_deg=1.5)
    clips["paraguas_andar"] = aplicar_capa_accesorio(base_andar, ik_paraguas, osc_mano_deg=2.0)

    # 5-6. Cámara de TV al hombro (derecha en asa lateral, izquierda sujetando el objetivo)
    ik_cam_r = resolver_ik_brazo(
        rig, "r", Vector((-0.26, -0.26, 1.44)), Vector((-0.44, -0.10, 1.20)),
        dir_mano=Vector((0.0, -0.85, 0.52)), cierre_dedos=0.65,
    )
    ik_cam_l = resolver_ik_brazo(
        rig, "l", Vector((-0.06, -0.44, 1.44)), Vector((0.28, -0.24, 1.18)),
        dir_mano=Vector((-0.35, -0.85, 0.35)), cierre_dedos=0.60,
    )
    ik_cam = {**ik_cam_r, **ik_cam_l}
    clips["camara_tv"] = aplicar_capa_accesorio(base_parado, ik_cam, osc_mano_deg=1.2)
    clips["camara_tv_andar"] = aplicar_capa_accesorio(base_andar, ik_cam, osc_mano_deg=1.5)

    # 7-8. Cámara réflex (pecho y disparando a la altura de los ojos)
    ik_foto_p = {
        **resolver_ik_brazo(rig, "r", Vector((-0.11, -0.34, 1.24)), Vector((-0.36, -0.10, 1.10)), cierre_dedos=0.55),
        **resolver_ik_brazo(rig, "l", Vector((0.11, -0.34, 1.24)), Vector((0.36, -0.10, 1.10)), cierre_dedos=0.55),
    }
    clips["foto_parado"] = aplicar_capa_accesorio(base_parado, ik_foto_p, osc_mano_deg=1.5)

    ik_foto_d = {
        **resolver_ik_brazo(rig, "r", Vector((-0.10, -0.28, 1.52)), Vector((-0.38, -0.18, 1.28)), cierre_dedos=0.60),
        **resolver_ik_brazo(rig, "l", Vector((0.10, -0.28, 1.52)), Vector((0.38, -0.18, 1.28)), cierre_dedos=0.60),
    }
    clips["foto_disparar"] = aplicar_capa_accesorio(base_parado, ik_foto_d, osc_mano_deg=1.0)

    # 9-10. Móvil (palma hacia arriba/dentro para mirar pantalla / palma hacia oreja para llamar)
    ik_movil_m = resolver_ik_brazo(
        rig, "r", Vector((-0.06, -0.36, 1.24)), Vector((-0.34, -0.12, 1.08)),
        dir_mano=Vector((0.20, -0.82, 0.54)), cierre_dedos=0.58, giro_antebrazo_deg=115.0,
    )
    clips["movil_mirar"] = aplicar_capa_accesorio(base_parado, ik_movil_m, cabeza_pitch_deg=16.0, osc_mano_deg=1.5)

    ik_movil_ll = resolver_ik_brazo(
        rig, "r", Vector((-0.14, -0.05, 1.46)), Vector((-0.38, -0.10, 1.22)),
        dir_mano=Vector((0.25, -0.15, 0.95)), cierre_dedos=0.65, giro_antebrazo_deg=85.0,
    )
    clips["movil_llamar"] = aplicar_capa_accesorio(base_parado, ik_movil_ll, osc_mano_deg=1.5)

    return clips


def calmar_brazos_parado(rig, muestras: list, mezcla_mocap: float = 0.14):
    """
    Mantiene piernas, peso corporal, torso y cabeza vivos del mocap real, pero suaviza los brazos
    hacia una caída natural relajada a los costados para que quien está quieto no agite las manos.
    """
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

    def orientar(pb, dir_deseada: Vector):
        bpy.context.view_layer.update()
        mw = rig.matrix_world @ pb.matrix
        actual = (mw.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = actual.rotation_difference(dir_deseada.normalized())
        aplicar_rot_mundo(rig, pb, q.to_matrix() @ mw.to_3x3())
        bpy.context.view_layer.update()
        return pb.rotation_quaternion.copy()

    # Brazos cayendo relajados a los lados (ligeramente adelantados en el codo/mano)
    reposo = {}
    for lado, sx in (("l", 1.0), ("r", -1.0)):
        for pb in rig.pose.bones:
            pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        bpy.context.view_layer.update()
        reposo[f"upperarm_{lado}"] = orientar(rig.pose.bones[f"upperarm_{lado}"], Vector((0.12 * sx, -0.05, -0.99)))
        reposo[f"lowerarm_{lado}"] = orientar(rig.pose.bones[f"lowerarm_{lado}"], Vector((0.05 * sx, -0.18, -0.98)))
        reposo[f"hand_{lado}"] = orientar(rig.pose.bones[f"hand_{lado}"], Vector((0.02 * sx, -0.16, -0.98)))

    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    bpy.context.view_layer.update()

    res = []
    for f in muestras:
        nf = {k: (v.copy() if isinstance(v, Quaternion) else v) for k, v in f.items()}
        for bname, q_rep in reposo.items():
            q_m = nf[bname]
            if q_rep.dot(q_m) < 0:
                q_m = -q_m
            nf[bname] = q_rep.slerp(q_m, mezcla_mocap).normalized()
        res.append(nf)
    return res


def aplicar_seguimiento_claviculas(rig, muestras: list, fraccion: float = 0.35):
    """
    Reparte un porcentaje de la rotación del brazo (`upperarm_l/r`) hacia su clavícula
    (`clavicle_l/r`), manteniendo la orientación final en espacio mundo del brazo intacta.
    Evita que el hombro quede rígido en pose A mientras el bíceps baja o avanza.
    """
    q_id = Quaternion((1, 0, 0, 0))
    q_rel_por_lado = {}
    for lado in ("l", "r"):
        b_clav = rig.data.bones[f"clavicle_{lado}"]
        b_uarm = rig.data.bones[f"upperarm_{lado}"]
        q_rel_por_lado[lado] = (b_clav.matrix_local.inverted() @ b_uarm.matrix_local).to_quaternion().normalized()

    for f in muestras:
        for lado in ("l", "r"):
            clav = f"clavicle_{lado}"
            uarm = f"upperarm_{lado}"
            q_rel = q_rel_por_lado[lado]
            q_u = f[uarm]
            q_u_en_clav = (q_rel @ q_u @ q_rel.inverted()).normalized()
            q_clav = q_id.slerp(q_u_en_clav, fraccion).normalized()
            f[clav] = q_clav
            f[uarm] = (q_rel.inverted() @ q_clav.inverted() @ q_rel @ q_u).normalized()
    return muestras


def grabar_action(rig, nombre: str, muestras: list):
    """Crea una bpy.data.actions con las claves de rotación y altura de pelvis."""
    action = bpy.data.actions.new(name=nombre)
    if not rig.animation_data:
        rig.animation_data_create()
    rig.animation_data.action = action

    # En Blender 5.0+, crear slot si es necesario
    if hasattr(action, "slots") and len(action.slots) == 0:
        slot = action.slots.new(id_type="OBJECT", name=rig.name)
        rig.animation_data.action_slot = slot

    # Detectar si el clip anima dedos (clips de accesorios) para no inflar los clips base
    dedos_usados = sorted({
        k for f in muestras for k in f.keys()
        if any(k.startswith(d) for d in ("thumb_", "index_", "middle_", "ring_", "pinky_"))
    })
    huesos_grabar = [dst for dst, _ in MAPA_HUESOS] + ["clavicle_l", "clavicle_r"] + dedos_usados
    for i, f in enumerate(muestras):
        frame = i + 1
        pb_pelvis = rig.pose.bones["pelvis"]
        # En el hueso pelvis, la traslación vertical mundo (+Z) se proyecta a su eje local
        r_pelvis_rest = (rig.matrix_world @ pb_pelvis.bone.matrix_local).to_3x3().normalized()
        loc_local = r_pelvis_rest.inverted() @ Vector((0, 0, f["_pelvis_dz"]))
        pb_pelvis.location = loc_local
        pb_pelvis.keyframe_insert(data_path="location", frame=frame)

        for dst_name in huesos_grabar:
            pb = rig.pose.bones[dst_name]
            pb.rotation_quaternion = f.get(dst_name, Quaternion((1, 0, 0, 0)))
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

    # Empujar a pista NLA para que el exportador glTF incluya todas las acciones
    track = rig.animation_data.nla_tracks.new()
    track.name = nombre
    strip = track.strips.new(nombre, 1, action)
    strip.name = nombre
    rig.animation_data.action = None
    return action


def main():
    asegurar_bvh()
    limpiar_escena()
    rig = cargar_rig_mpfb2()
    tpose_dst, pelvis_z_dst, altura_pierna_dst = calcular_tpose_mpfb2(rig)

    print("Retargeteando 7 clips base de CMU Mocap...")
    muestras_por_clip = {}
    for nombre, cfg in CLIPS_MOCAP.items():
        muestras_por_clip[nombre] = retargetear_clip(
            rig, tpose_dst, pelvis_z_dst, altura_pierna_dst, nombre, cfg
        )

    # Calmar los brazos en los clips de espera/escucha para que no agiten las manos al estar quietos
    muestras_por_clip["parado"] = calmar_brazos_parado(rig, muestras_por_clip["parado"], mezcla_mocap=0.14)
    muestras_por_clip["parado_formal"] = calmar_brazos_parado(rig, muestras_por_clip["parado_formal"], mezcla_mocap=0.08)
    muestras_por_clip["escuchar"] = calmar_brazos_parado(rig, muestras_por_clip["escuchar"], mezcla_mocap=0.16)
    muestras_por_clip["sentado"] = calmar_sentado(muestras_por_clip["sentado"], factor_calma=0.86)

    print("Generando 4 clips compuestos con límites anatómicos...")
    muestras_por_clip["sentado_hablar"] = mezclar_sentado_hablar(
        muestras_por_clip["sentado"], muestras_por_clip["hablar"]
    )
    muestras_por_clip["asentir"] = aplicar_capa_asentir(muestras_por_clip["parado_formal"])
    rot_cruzados = calcular_rot_brazos_cruzados(rig, tpose_dst)
    muestras_por_clip["brazos_cruzados"] = aplicar_capa_brazos_cruzados(
        muestras_por_clip["parado_formal"], rot_cruzados
    )
    muestras_por_clip["aplaudir"] = aplicar_capa_aplaudir(rig, muestras_por_clip["parado_formal"])

    print("Generando 10 clips de accesorios con IK anatómico estricto...")
    clips_acc = generar_clips_accesorios(rig, muestras_por_clip["parado_formal"], muestras_por_clip["andar"])
    muestras_por_clip.update(clips_acc)

    orden_clips = [
        "parado", "parado_formal", "andar", "andar_formal",
        "hablar", "escuchar", "sentado", "sentado_hablar",
        "brazos_cruzados", "asentir", "aplaudir",
        "micro_parado", "micro_entrevista",
        "paraguas_parado", "paraguas_andar",
        "camara_tv", "camara_tv_andar",
        "foto_parado", "foto_disparar",
        "movil_mirar", "movil_llamar",
    ]
    meta_clips = {}
    for nombre in orden_clips:
        m = aplicar_seguimiento_claviculas(rig, muestras_por_clip[nombre], fraccion=0.35)
        grabar_action(rig, nombre, m)
        fuente = CLIPS_MOCAP[nombre]["bvh"] if nombre in CLIPS_MOCAP else ("ik_accesorio" if nombre in clips_acc else "compuesto_cmu")
        meta_clips[nombre] = {
            "frames": len(m),
            "duracion_s": round((len(m) - 1) / FPS_DESTINO, 3),
            "fuente": fuente,
        }

    # Seleccionar solo el rig para exportar animaciones.glb
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_glb = OUT_DIR / "animaciones.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips_merged_animation_name="",
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_anim_single_armature=True,
        export_frame_step=1,
        export_force_sampling=True,
    )

    kb = round(out_glb.stat().st_size / 1024.0, 1)
    resumen = {
        "version": 1,
        "esqueleto": "MPFB2 game_engine (53 huesos)",
        "fps": FPS_DESTINO,
        "glb": "animaciones.glb",
        "kb": kb,
        "clips": meta_clips,
    }
    (OUT_DIR / "animaciones.json").write_text(
        json.dumps(resumen, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Exportado {out_glb} ({kb} KB) con {len(orden_clips)} clips.")


if __name__ == "__main__":
    main()
