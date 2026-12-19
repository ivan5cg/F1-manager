"""Generador de personajes humanos v2 con MPFB2 y texturas PBR reales CC0 en Blender 5.3 (PLAN-PERSONAJES-V2.md).

Usa el cuerpo humano anatómico de MPFB2 (CC0), el esqueleto `game_engine` (53 huesos) con manos relajadas,
y ropa, calzado, ojos y peinados reales del pack oficial `makehuman_system_assets_cc0` conservando sus
texturas PBR reales (diffuse, normal map y AO) redimensionadas y exportadas en WebP + Draco.

Genera en public/assets/paddock/personajes/v2/:
  - hombre_hi.glb / mujer_hi.glb  (~10-12k tris por combinación completa, primeros planos y < 10 m)
  - hombre_lo.glb / mujer_lo.glb  (~2,5-3k tris por combinación completa, lejanos y móvil q0/q1)
  - catalogo.json                 inventario, triángulos, pesos y hashes

Uso:
  blender -b --python scripts/blender/personajes_v2.py --
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler

from bl_ext.blender_org.mpfb.services.assetservice import AssetService
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

RAIZ = Path(__file__).resolve().parents[2]
OUT_DIR = RAIZ / "public" / "assets" / "paddock" / "personajes" / "v2"

TRAJES = {
    "hombre": [
        ("Traje_casual", "clothes/male_casualsuit01/male_casualsuit01.mhclo"),
        ("Traje_polo", "clothes/male_casualsuit03/male_casualsuit03.mhclo"),
        ("Traje_chaqueta", "clothes/male_casualsuit05/male_casualsuit05.mhclo"),
        ("Traje_mono", "clothes/male_casualsuit05/male_casualsuit05.mhclo"),
        ("Traje_elegante", "clothes/male_elegantsuit01/male_elegantsuit01.mhclo"),
    ],
    "mujer": [
        # MPFB2 ajusta automáticamente cada .mhclo a la anatomía femenina; usamos prendas de manga y pantalón largos
        ("Traje_casual", "clothes/male_casualsuit01/male_casualsuit01.mhclo"),
        ("Traje_chaqueta", "clothes/male_casualsuit05/male_casualsuit05.mhclo"),
        ("Traje_mono", "clothes/male_casualsuit05/male_casualsuit05.mhclo"),
        ("Traje_elegante", "clothes/male_elegantsuit01/male_elegantsuit01.mhclo"),
    ],
}

CALZADO = [
    ("Calzado_zapatilla", "clothes/shoes01/shoes01.mhclo"),
    ("Calzado_zapato", "clothes/shoes02/shoes02.mhclo"),
    ("Calzado_bota", "clothes/shoes03/shoes03.mhclo"),
]

PEINADOS = {
    "hombre": [
        ("Pelo_corto", "hair/short01/short01.mhclo"),
        ("Pelo_medio", "hair/short02/short02.mhclo"),
        ("Pelo_despeinado", "hair/short04/short04.mhclo"),
    ],
    "mujer": [
        ("Pelo_corto", "hair/bob01/bob01.mhclo"),
        ("Pelo_coleta", "hair/ponytail01/ponytail01.mhclo"),
        ("Pelo_largo", "hair/long01/long01.mhclo"),
    ],
}


def limpiar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"


def material_piel():
    m = bpy.data.materials.get("Piel")
    if m:
        return m
    m = bpy.data.materials.new("Piel")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.76, 0.56, 0.42, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.58
    bsdf.inputs["Metallic"].default_value = 0.0
    return m


def optimizar_imagenes(max_px: int):
    """Redimensiona las texturas PBR cargadas por MAKESKIN a `max_px` para mantener los GLB ligeros en WebP."""
    for img in bpy.data.images:
        if img.size[0] <= 0 or img.size[1] <= 0:
            continue
        if max(img.size[0], img.size[1]) > max_px:
            scale = max_px / max(img.size[0], img.size[1])
            nw = max(64, int(round(img.size[0] * scale)))
            nh = max(64, int(round(img.size[1] * scale)))
            img.scale(nw, nh)
            img.pack()


def relajar_manos(rig, mesh_objs: list[bpy.types.Object]):
    """Curva ligeramente los dedos en postura de reposo anatómica y baja los brazos a pose relajada natural."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    for lado in ("l", "r"):
        for dedo, angs in (
            ("index", (14, 18, 12)),
            ("middle", (16, 20, 14)),
            ("ring", (18, 22, 16)),
            ("pinky", (20, 24, 18)),
            ("thumb", (8, 12, 8)),
        ):
            for i, deg in enumerate(angs, 1):
                pb = rig.pose.bones.get(f"{dedo}_0{i}_{lado}")
                if not pb:
                    continue
                pb.rotation_mode = "XYZ"
                pb.rotation_euler = Euler((math.radians(deg), 0.0, 0.0), "XYZ")
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")

    for obj in mesh_objs:
        arm_mod = next((m for m in obj.modifiers if m.type == "ARMATURE"), None)
        if arm_mod:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=arm_mod.name)

    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    for obj in mesh_objs:
        mod = obj.modifiers.new("Armature", "ARMATURE")
        mod.object = rig


def preparar_tenible_pbr(obj, z_cintura: float, todo_mono: bool):
    """Pinta el color de vértice `COLOR_0` (r=1 en zona teñible por el equipo, r=0 en pantalón/cinturón)
    y aclara/desatura la textura diffuse de la prenda para que el color del equipo salga vivo conservando
    arrugas, costuras y botones PBR."""
    mesh = obj.data
    ca = mesh.color_attributes.get("Col") or mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    verts = mesh.vertices
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            z = verts[mesh.loops[li].vertex_index].co.z
            if todo_mono:
                t = 1.0
            else:
                # Transición limpia en el cinturón (z_cintura - 0.015 .. z_cintura + 0.035)
                t = max(0.0, min(1.0, (z - (z_cintura - 0.015)) / 0.05))
            ca.data[li].color = (t, t, t, 1.0)

    # Desaturar y llevar a gris claro la textura diffuse (conservando el contraste de arrugas y botones)
    if not mesh.materials:
        return
    mat = mesh.materials[0]
    if not mat or not mat.use_nodes:
        return
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image and node.image.name.lower().find("normal") < 0 and node.image.name.lower().find("ao") < 0:
            # Solo la imagen conectada a Base Color
            links_bc = [l for l in node.outputs["Color"].links if l.to_socket.name in ("Base Color", "Color", "A")]
            if not links_bc:
                continue
            img = node.image
            if img.size[0] <= 0:
                continue
            if img.users > 1:
                img = img.copy()
                node.image = img
            if max(img.size[0], img.size[1]) > 512:
                sc = 512 / max(img.size[0], img.size[1])
                img.scale(max(64, int(round(img.size[0] * sc))), max(64, int(round(img.size[1] * sc))))
            arr = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
            img.pixels.foreach_get(arr)
            px = arr.reshape(-1, 4)
            lum = 0.299 * px[:, 0] + 0.587 * px[:, 1] + 0.114 * px[:, 2]
            g = np.clip(np.power(np.clip(lum, 0.0, 1.0), 0.48) * 0.95, 0.18, 0.96)
            px[:, 0] = g
            px[:, 1] = g
            px[:, 2] = g
            img.pixels.foreach_set(arr)
            img.pack()
            break


def crear_casquete_pelo(base_obj, rig, nombre: str):
    """Crea un casquete opaco pegado 3 mm sobre el cráneo debajo de las tarjetas de pelo para evitar calvas."""
    z_top = max(v.co.z for v in base_obj.data.vertices)
    z_nuca = z_top - 0.145
    casq = base_obj.copy()
    casq.data = base_obj.data.copy()
    casq.name = nombre
    bpy.context.collection.objects.link(casq)
    casq.parent = rig

    bm = bmesh.new()
    bm.from_mesh(casq.data)
    bm.verts.ensure_lookup_table()
    # Solo el cráneo superior/trasero, bien retirado de la frente para que nunca asome delante del pelo
    mant = {
        v.index for v in bm.verts
        if v.co.z >= z_nuca and not (v.co.y < -0.015 and v.co.z < z_top - 0.042)
    }
    borrar = [f for f in bm.faces if sum(1 for v in f.verts if v.index in mant) < len(f.verts)]
    bmesh.ops.delete(bm, geom=borrar, context="FACES")
    sueltos = [v for v in bm.verts if not v.link_faces]
    if sueltos:
        bmesh.ops.delete(bm, geom=sueltos, context="VERTS")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.003
    bm.to_mesh(casq.data)
    bm.free()

    m = bpy.data.materials.get("Pelo_base")
    if not m:
        m = bpy.data.materials.new("Pelo_base")
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (0.09, 0.065, 0.045, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.78
    casq.data.materials.clear()
    casq.data.materials.append(m)
    casq.data.polygons.foreach_set("use_smooth", [True] * len(casq.data.polygons))
    casq.data.update()
    return casq


def crear_humano_con_assets(sexo: str):
    """Crea la malla humana MPFB2 + rig `game_engine` + ropa, calzado, ojos y pelo con texturas PBR reales CC0."""
    limpiar_escena()
    macro = TargetService.get_default_macro_info_dict()
    macro["gender"] = 1.0 if sexo == "hombre" else 0.0
    macro["age"] = 0.45
    macro["height"] = 0.62 if sexo == "hombre" else 0.38
    macro["muscle"] = 0.58 if sexo == "hombre" else 0.42
    macro["weight"] = 0.45 if sexo == "hombre" else 0.42
    h = HumanService.create_human(macro_detail_dict=macro)
    TargetService.bake_targets(h)

    rig = HumanService.add_builtin_rig(h, "game_engine")
    HumanService.refit(h)

    piezas: list[bpy.types.Object] = []

    # Ropa y calzado reales CC0 conservando sus texturas PBR (diffuse + normal + AO)
    z_cintura = rig.data.bones["spine_01"].head_local.z + 0.02
    for nombre, rel_path in TRAJES[sexo] + CALZADO:
        abs_p = AssetService.find_asset_absolute_path(rel_path)
        if not abs_p:
            print(f"  AVISO: no se encontró {rel_path}")
            continue
        obj = HumanService.add_mhclo_asset(str(abs_p), h, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
        obj.name = nombre
        if obj.data.materials:
            obj.data.materials[0].name = f"Mat_{nombre}"
        if nombre.startswith("Traje_") and nombre != "Traje_elegante":
            preparar_tenible_pbr(obj, z_cintura, todo_mono=(nombre == "Traje_mono"))
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()
        piezas.append(obj)

    # Ojos reales CC0 con textura de iris/esclerótica (sin capa oscura de córnea)
    ojos_p = AssetService.find_asset_absolute_path("low-poly/low-poly.mhclo", "eyes") or AssetService.find_asset_absolute_path("high-poly/high-poly.mhclo", "eyes")
    if ojos_p:
        ojos = HumanService.add_mhclo_asset(str(ojos_p), h, asset_type="Eyes", subdiv_levels=0, material_type="MAKESKIN")
        ojos.name = "Ojos_base"
        for m in ojos.data.materials:
            m.name = "Mat_Ojos"
            if m.use_nodes:
                bsdf = m.node_tree.nodes.get("Principled BSDF")
                if bsdf:
                    bsdf.inputs["Alpha"].default_value = 1.0
                    bsdf.inputs["Roughness"].default_value = 0.15
        ojos.data.polygons.foreach_set("use_smooth", [True] * len(ojos.data.polygons))
        ojos.data.update()
        piezas.append(ojos)

    # Peinados reales CC0 con textura de pelo + casquete opaco debajo para evitar cualquier calva
    for nombre, rel_path in PEINADOS[sexo]:
        abs_p = AssetService.find_asset_absolute_path(rel_path, "hair") or AssetService.find_asset_absolute_path(rel_path.replace("hair/", ""), "hair")
        if not abs_p:
            print(f"  AVISO: no se encontró {rel_path}")
            continue
        obj = HumanService.add_mhclo_asset(str(abs_p), h, asset_type="Hair", subdiv_levels=0, material_type="MAKESKIN")
        obj.name = nombre
        if obj.data.materials:
            obj.data.materials[0].name = f"Mat_{nombre}"
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()
        piezas.append(obj)

    # Limpiar helpers del cuerpo base
    vg_body = h.vertex_groups.get("body")
    if vg_body is not None:
        idx_body = vg_body.index
        bm = bmesh.new()
        bm.from_mesh(h.data)
        bm.verts.ensure_lookup_table()
        dlayer = bm.verts.layers.deform.active
        borrar = [v for v in bm.verts if idx_body not in v[dlayer] or v[dlayer][idx_body] < 0.5]
        bmesh.ops.delete(bm, geom=borrar, context="VERTS")
        bm.to_mesh(h.data)
        bm.free()

    huesos_rig = {b.name for b in rig.data.bones}
    for vg in list(h.vertex_groups):
        if vg.name not in huesos_rig:
            h.vertex_groups.remove(vg)

    for m in list(h.modifiers):
        if m.type == "MASK":
            h.modifiers.remove(m)

    h.data.materials.clear()
    h.data.materials.append(material_piel())
    h.data.polygons.foreach_set("use_smooth", [True] * len(h.data.polygons))
    h.data.update()

    # Casquete opaco bajo el pelo (ya con la malla limpia sin helpers)
    casquete = crear_casquete_pelo(h, rig, "Casquete_pelo")
    piezas.append(casquete)

    # Separar Cuerpo_base (manos) y Cabeza_base (cabeza + cuello CONTINUO sin costura para eliminar efecto careta!)
    z_neck_bot = rig.data.bones["neck_01"].head_local.z - 0.065

    cabeza = h.copy()
    cabeza.data = h.data.copy()
    cabeza.name = "Cabeza_base"
    bpy.context.collection.objects.link(cabeza)
    cabeza.parent = rig

    brazos_corta = h.copy()
    brazos_corta.data = h.data.copy()
    brazos_corta.name = "Brazos_corta"
    bpy.context.collection.objects.link(brazos_corta)
    brazos_corta.parent = rig

    def recortar(obj, mantener_v):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.verts.ensure_lookup_table()
        mant = {v.index for v in bm.verts if mantener_v(obj, v)}
        borrar = [f for f in bm.faces if not any(v.index in mant for v in f.verts)]
        bmesh.ops.delete(bm, geom=borrar, context="FACES")
        sueltos = [v for v in bm.verts if not v.link_faces]
        if sueltos:
            bmesh.ops.delete(bm, geom=sueltos, context="VERTS")
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()

    huesos_manos = {
        "hand_l", "hand_r",
        "index_01_l", "index_02_l", "index_03_l", "middle_01_l", "middle_02_l", "middle_03_l",
        "ring_01_l", "ring_02_l", "ring_03_l", "pinky_01_l", "pinky_02_l", "pinky_03_l",
        "thumb_01_l", "thumb_02_l", "thumb_03_l",
        "index_01_r", "index_02_r", "index_03_r", "middle_01_r", "middle_02_r", "middle_03_r",
        "ring_01_r", "ring_02_r", "ring_03_r", "pinky_01_r", "pinky_02_r", "pinky_03_r",
        "thumb_01_r", "thumb_02_r", "thumb_03_r",
    }
    huesos_brazos = {"upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r"}
    idxs_manos = {vg.index for vg in h.vertex_groups if vg.name in huesos_manos}
    idxs_brazos = {vg.index for vg in h.vertex_groups if vg.name in huesos_brazos}

    def es_base_larga(obj, v):
        for g in obj.data.vertices[v.index].groups:
            if g.group in idxs_manos and g.weight > 0.25:
                return True
        return False

    def es_brazo_corto(obj, v):
        for g in obj.data.vertices[v.index].groups:
            if g.group in idxs_brazos and g.weight > 0.25:
                return True
        return False

    z_neck_top = rig.data.bones["neck_01"].head_local.z + 0.02
    h.name = "Cuerpo_base"
    recortar(h, es_base_larga)
    recortar(brazos_corta, es_brazo_corto)
    # Solo cabeza + cilindro del cuello dentro del cuello de la camisa (sin hombros ni trapecio que asomen)
    recortar(cabeza, lambda _o, v: v.co.z >= z_neck_top or (v.co.z >= z_neck_bot and abs(v.co.x) < 0.082 and v.co.y < 0.055))

    todas = [h, brazos_corta, cabeza, *piezas]
    for obj in todas:
        for vg in list(obj.vertex_groups):
            if vg.name not in huesos_rig:
                obj.vertex_groups.remove(vg)

    relajar_manos(rig, todas)
    return rig, todas


def aplicar_lod(piezas: list[bpy.types.Object], ratio: float):
    for obj in piezas:
        # No destrozar las tarjetas de pelo ni los ojos al decimar
        r = max(ratio, 0.72) if obj.name.startswith("Pelo_") else (max(ratio, 0.6) if obj.name == "Ojos_base" else ratio)
        bpy.context.view_layer.objects.active = obj
        dec = obj.modifiers.new("LOD", "DECIMATE")
        dec.ratio = r
        dec.delimit = {"MATERIAL", "UV"}
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()


def contar_tris(obj) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


SHAPE_KEYS_FACIALES = (
    "parpadeo",
    "visema_A",
    "visema_E",
    "visema_O",
    "visema_M",
    "visema_F",
    "sonrisa",
    "enfado",
)


def anadir_shape_keys_faciales(cabeza: bpy.types.Object):
    """
    Añade los 8 shape keys faciales (parpadeo, 5 visemas A/E/O/M/F, sonrisa y enfado)
    a `Cabeza_base` usando los hitos anatómicos exactos de MPFB2 (metros desde coronilla z_top).
    """
    if cabeza.data.shape_keys:
        cabeza.shape_key_clear()
    cabeza.shape_key_add(name="Basis", from_mix=False)

    verts = cabeza.data.vertices
    z_top = max(v.co.z for v in verts)
    z_ojos = z_top - 0.116
    z_cejas = z_top - 0.094
    z_labios = z_top - 0.186
    z_menton = z_top - 0.238
    dx_iris = 0.0312

    def g(val: float, centro: float, radio: float) -> float:
        d = (val - centro) / max(1e-5, radio)
        return math.exp(-d * d)

    for nombre in SHAPE_KEYS_FACIALES:
        sk = cabeza.shape_key_add(name=nombre, from_mix=False)
        for i, v in enumerate(verts):
            x, y, z = v.co.x, v.co.y, v.co.z
            if y > -0.02:
                continue
            frente = max(0.0, min(1.0, (-y - 0.02) / 0.05))
            dx = dy = dz = 0.0

            if nombre == "parpadeo":
                w_ojo = g(abs(x), dx_iris, 0.017) * g(z, z_ojos + 0.006, 0.009)
                dz = -0.0095 * w_ojo * frente
                dy = -0.0015 * w_ojo * frente
            elif nombre == "visema_A":
                # Mandíbula y labio inferior bajan formando una A clara
                if z < z_labios + 0.004:
                    w_m = g(x, 0.0, 0.036) * g(z, z_labios - 0.018, 0.026)
                    dz = -0.019 * w_m * frente
                    dy = 0.005 * w_m * frente
            elif nombre == "visema_E":
                w_com = g(abs(x), 0.026, 0.015) * g(z, z_labios, 0.014)
                dx = math.copysign(0.0065, x) * w_com * frente
                if z < z_labios + 0.003:
                    w_inf = g(x, 0.0, 0.032) * g(z, z_labios - 0.012, 0.020)
                    dz = -0.0085 * w_inf * frente
            elif nombre == "visema_O":
                w_lab = g(x, 0.0, 0.028) * g(z, z_labios - 0.004, 0.018)
                dx = -x * 0.22 * w_lab * frente
                dy = -0.0085 * w_lab * frente
                if z < z_labios:
                    dz = -0.011 * w_lab * frente
            elif nombre == "visema_M":
                w_sup = g(x, 0.0, 0.028) * g(z, z_labios + 0.005, 0.007)
                w_inf = g(x, 0.0, 0.028) * g(z, z_labios - 0.006, 0.008)
                dz = (-0.0035 * w_sup + 0.0045 * w_inf) * frente
                dy = 0.002 * (w_sup + w_inf) * frente
            elif nombre == "visema_F":
                w_inf = g(x, 0.0, 0.026) * g(z, z_labios - 0.006, 0.009)
                dy = 0.0065 * w_inf * frente
                dz = 0.0035 * w_inf * frente
            elif nombre == "sonrisa":
                w_com = g(abs(x), 0.028, 0.016) * g(z, z_labios, 0.016)
                w_pom = g(abs(x), 0.040, 0.020) * g(z, z_ojos - 0.022, 0.018)
                dx = math.copysign(0.0065, x) * w_com * frente
                dz = (0.010 * w_com + 0.0035 * w_pom) * frente
                dy = 0.004 * w_com * frente
            elif nombre == "enfado":
                w_cej = g(abs(x), 0.016, 0.018) * g(z, z_cejas, 0.012)
                w_com = g(abs(x), 0.026, 0.014) * g(z, z_labios, 0.013)
                dx = -math.copysign(0.0045, x) * w_cej * frente
                dz = (-0.0095 * w_cej - 0.0055 * w_com) * frente
                dy = -0.002 * w_cej * frente

            if dx or dy or dz:
                sk.data[i].co = (x + dx, y + dy, z + dz)


def exportar_glb(rig, piezas: list[bpy.types.Object], ruta: Path, exportar_morph: bool = False):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for p in piezas:
        p.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(ruta),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_skins=True,
        export_all_influences=False,
        export_animations=False,
        export_morph=exportar_morph,
        export_morph_normal=False,
        export_image_format="WEBP",
        export_image_quality=75,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=12,
        export_draco_normal_quantization=8,
        export_draco_texcoord_quantization=10,
    )


def sha1_corto(ruta: Path) -> str:
    return hashlib.sha1(ruta.read_bytes()).hexdigest()[:12]


def generar_sexo(sexo: str) -> dict:
    t0 = time.time()
    rig, piezas = crear_humano_con_assets(sexo)

    # HI: texturas PBR a 512 px en WebP + ~10-12k tris + 8 shape keys faciales en Cabeza_base
    optimizar_imagenes(512)
    aplicar_lod(piezas, 0.25)
    cabeza_obj = next((p for p in piezas if p.name == "Cabeza_base"), None)
    if cabeza_obj:
        anadir_shape_keys_faciales(cabeza_obj)
    ruta_hi = OUT_DIR / f"{sexo}_hi.glb"
    exportar_glb(rig, piezas, ruta_hi, exportar_morph=True)
    tris_hi = {p.name: contar_tris(p) for p in piezas}

    # LO: limpiar shape keys antes de decimar + texturas a 256 px en WebP + ~2,5-5k tris
    if cabeza_obj and cabeza_obj.data.shape_keys:
        cabeza_obj.shape_key_clear()
    optimizar_imagenes(256)
    aplicar_lod(piezas, 0.25)
    ruta_lo = OUT_DIR / f"{sexo}_lo.glb"
    exportar_glb(rig, piezas, ruta_lo, exportar_morph=False)
    tris_lo = {p.name: contar_tris(p) for p in piezas}

    kb_hi = round(ruta_hi.stat().st_size / 1024, 1)
    kb_lo = round(ruta_lo.stat().st_size / 1024, 1)
    ej_hi = tris_hi["Cuerpo_base"] + tris_hi["Cabeza_base"] + tris_hi["Traje_casual"] + tris_hi["Calzado_zapatilla"] + tris_hi["Pelo_corto"]
    ej_lo = tris_lo["Cuerpo_base"] + tris_lo["Cabeza_base"] + tris_lo["Traje_casual"] + tris_lo["Calzado_zapatilla"] + tris_lo["Pelo_corto"]
    print(f"  {sexo}: HI={ej_hi} tris ({kb_hi} KB) | LO={ej_lo} tris ({kb_lo} KB) [{time.time() - t0:.1f} s]")
    return {
        "hi": {"glb": ruta_hi.name, "kb": kb_hi, "hash": sha1_corto(ruta_hi), "tris_ejemplo": ej_hi, "piezas": tris_hi},
        "lo": {"glb": ruta_lo.name, "kb": kb_lo, "hash": sha1_corto(ruta_lo), "tris_ejemplo": ej_lo, "piezas": tris_lo},
        "huesos": len(rig.data.bones),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--solo", choices=["hombre", "mujer", ""], default="")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    a = ap.parse_args(argv)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cat_path = OUT_DIR / "catalogo.json"
    cat = json.loads(cat_path.read_text(encoding="utf-8")) if cat_path.exists() else {
        "version": 3,
        "fuente": "MPFB2 / MakeHuman + makehuman_system_assets_cc0 (CC0 1.0, PBR WebP) · rig game_engine (53 huesos)",
        "sexos": {},
    }
    sexos = [a.solo] if a.solo else ["hombre", "mujer"]
    for sx in sexos:
        cat["sexos"][sx] = generar_sexo(sx)
    cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Catálogo guardado en {cat_path}")


if __name__ == "__main__":
    main()
