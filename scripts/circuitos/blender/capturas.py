"""Vistas ortográficas del paquete decodificado, sin shaders de Three.js."""

import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

tmp = Path(sys.argv[-1])
salida, vistas = json.loads((tmp / "vistas.json").read_text(encoding="utf8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(tmp / "control.glb"))
escena = bpy.context.scene
escena.render.engine = "CYCLES"
escena.cycles.samples = 4
escena.cycles.use_denoising = True
escena.cycles.max_bounces = 1
escena.render.resolution_percentage = 100
escena.render.resolution_x = 1440
escena.render.image_settings.file_format = "WEBP"
escena.render.image_settings.quality = 94
escena.world = bpy.data.worlds.new("Cielo")
escena.world.color = (0.52, 0.61, 0.75)
bpy.ops.object.light_add(type="SUN", rotation=(0.6, -0.5, -0.3))
sol = bpy.context.object.data
sol.energy = 3.2
sol.angle = 0.06
bpy.ops.object.camera_add()
cam = escena.camera = bpy.context.object
cam.data.type = "ORTHO"
cam.data.clip_end = 12000
for nombre, ((x, h, z), ancho) in vistas.items():
    planta = nombre == "planta"
    for obj in escena.objects:
        obj.hide_render = obj.name.endswith("_LOD0" if planta else "_LOD1")
    escena.render.resolution_y = 1440 if planta else 940
    cam.data.ortho_scale = ancho
    eje = Vector(
        (0, 0, 1) if planta else (-0.44, -0.22, 0.58) if nombre == "boxes" else (0.28, -0.65, 0.85)
    )
    cam.location = Vector((x, -z, h)) + eje * ancho * 2
    cam.rotation_euler = (0, 0, 0) if planta else (-eje).to_track_quat("-Z", "Y").to_euler()
    escena.render.filepath = str(Path(salida) / (nombre + ".webp"))
    bpy.ops.render.render(write_still=True)
