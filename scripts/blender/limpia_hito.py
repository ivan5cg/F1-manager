"""Limpia un monumento .glb hecho con IA (bloque 6 de PLAN-BLENDER.md) sin rehacerlo:

  python3 scripts/blender/limpia_hito.py <circuito> <id> [--color 0.55,0.57,0.6] [--metal 0.6] [--rugosidad 0.35] [--isla 40]

- descomprime el Draco con gltf-transform (el bpy de pip no trae Draco);
- quita los trozos sueltos de menos de `--isla` triángulos (el ruido que deja la IA) y suelda los vértices repetidos;
- suaviza las normales (con un ángulo límite, para que las aristas vivas sigan vivas);
- cambia la textura por un material liso (color, metal y rugosidad), sin las motas que pinta la IA;
- vuelve a dejar la base en y = 0, centrada, y lo comprime con Draco en public/assets/landmarks/<circuito>/<id>.glb.
"""
import argparse
import math
import os
import subprocess
import sys
import tempfile

import bpy
import bmesh  # noqa: E402 (va después de bpy)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GT = ["npx", "--yes", "@gltf-transform/cli@4.5.1"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("circuito")
    ap.add_argument("hito")
    ap.add_argument("--color", default="0.55,0.57,0.6", help="color sRGB 0..1")
    ap.add_argument("--metal", type=float, default=0.6)
    ap.add_argument("--rugosidad", type=float, default=0.35)
    ap.add_argument("--isla", type=int, default=40, help="trozos sueltos con menos triángulos que esto se quitan")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    ruta = os.path.join(ROOT, "public", "assets", "landmarks", a.circuito, a.hito + ".glb")
    with tempfile.TemporaryDirectory() as tmp:
        crudo, limpio = os.path.join(tmp, "crudo.glb"), os.path.join(tmp, "limpio.glb")
        subprocess.run(GT + ["copy", ruta, crudo], check=True, capture_output=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=crudo)
        mallas = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        bpy.ops.object.select_all(action="DESELECT")
        for o in mallas:
            o.select_set(True)
        bpy.context.view_layer.objects.active = mallas[0]
        if len(mallas) > 1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        antes = len(bm.faces)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        # islas: caras conectadas por aristas
        bm.faces.ensure_lookup_table()
        vistas, quitar = set(), []
        for f in bm.faces:
            if f.index in vistas:
                continue
            isla, pila = [], [f]
            while pila:
                g = pila.pop()
                if g.index in vistas:
                    continue
                vistas.add(g.index)
                isla.append(g)
                for e in g.edges:
                    pila += [h for h in e.link_faces if h.index not in vistas]
            if len(isla) < a.isla:
                quitar += isla
        bmesh.ops.delete(bm, geom=quitar, context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        despues = len(bm.faces)
        bm.free()
        # sombreado suave con ángulo límite
        for p in o.data.polygons:
            p.use_smooth = True
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
        except Exception:
            pass
        # material liso en lugar de la textura
        o.data.materials.clear()
        m = bpy.data.materials.new("monumento")
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        col = [float(c) for c in a.color.split(",")]
        b.inputs["Base Color"].default_value = (*[(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in col], 1)
        b.inputs["Metallic"].default_value = a.metal
        b.inputs["Roughness"].default_value = a.rugosidad
        o.data.materials.append(m)
        # base en y = 0 y centrada (en Blender, z arriba)
        import mathutils
        vs = [o.matrix_world @ v.co for v in o.data.vertices]
        mn = mathutils.Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
        mx = mathutils.Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
        o.data.transform(mathutils.Matrix.Translation((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
        bpy.ops.export_scene.gltf(filepath=limpio, export_format="GLB", export_yup=True, export_apply=True)
        subprocess.run(GT + ["draco", limpio, ruta], check=True, capture_output=True)
    print(f"{a.circuito}/{a.hito}: {antes} → {despues} caras, {os.path.getsize(ruta) // 1024} KB")


if __name__ == "__main__":
    main()
