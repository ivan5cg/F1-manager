"""Prueba: hospitality de equipo de F1 hecho por script en Blender (sin ventana).

Uso: pip install bpy  y luego  python3 scripts/paddock/prueba_hospitality.py -- <carpeta_salida>
Genera hospitality.png (render Cycles) y hospitality.glb (modelo para el juego)."""
import bpy, math, sys, os

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
os.makedirs(OUT, exist_ok=True)
TEAM = (0.0, 0.84, 0.71)  # color de equipo (verde agua)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        b.inputs["Transmission Weight"].default_value = 0.6
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m

M = {
    "blanco": mat("blanco", (0.92, 0.92, 0.93), 0.35),
    "gris": mat("gris", (0.18, 0.19, 0.21), 0.6),
    "equipo": mat("equipo", TEAM, 0.3, 0.2),
    "cristal": mat("cristal", (0.35, 0.55, 0.65), 0.05, 0.3, alpha=0.35),
    "metal": mat("metal", (0.7, 0.72, 0.75), 0.25, 1.0),
    "suelo": mat("suelo", (0.32, 0.32, 0.33), 0.8),
    "madera": mat("madera", (0.45, 0.3, 0.18), 0.6),
    "planta": mat("planta", (0.12, 0.35, 0.12), 0.8),
    "luz": mat("luz", (1.0, 0.9, 0.7), 0.5, emit=3.0),
}

def box(name, size, loc, m, bevel=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(M[m])
    if bevel:
        b = o.modifiers.new("bisel", "BEVEL"); b.width = bevel; b.segments = 2
    return o

def cyl(name, r, h, loc, m, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, vertices=verts)
    o = bpy.context.object; o.name = name; o.data.materials.append(M[m])
    bpy.ops.object.shade_smooth()
    return o

W, D = 16.0, 9.0   # ancho y fondo
H1, H2 = 3.6, 3.4  # alturas de planta

# suelo del paddock
box("suelo", (60, 40, 0.2), (0, 0, -0.1), "suelo", 0)

# planta baja: cristalera con pilares blancos
box("losa0", (W, D, 0.3), (0, 0, 0.15), "blanco")
box("cristal0", (W - 0.6, D - 0.6, H1 - 0.3), (0, 0, 0.3 + (H1 - 0.3) / 2), "cristal", 0)
for i in range(7):
    x = -W / 2 + 0.3 + i * (W - 0.6) / 6
    box(f"pilar{i}", (0.25, 0.25, H1), (x, -D / 2 + 0.3, H1 / 2), "blanco", 0.02)

# franja de equipo entre plantas, con voladizo
box("franja", (W + 0.4, D + 0.4, 0.55), (0, 0, H1 + 0.27), "equipo", 0.05)
# rótulo luminoso
box("rotulo", (6, 0.08, 0.35), (0, -D / 2 - 0.25, H1 + 0.27), "luz", 0)

# planta alta retranqueada con terraza delante
D2 = D - 2.8
y2 = 1.4
box("cristal1", (W - 1.2, D2, H2), (0, y2, H1 + 0.55 + H2 / 2), "cristal", 0)
box("paredlat_i", (0.4, D2, H2), (-W / 2 + 0.6, y2, H1 + 0.55 + H2 / 2), "blanco")
box("paredlat_d", (0.4, D2, H2), (W / 2 - 0.6, y2, H1 + 0.55 + H2 / 2), "blanco")
# barandilla de cristal de la terraza
box("baranda", (W - 0.4, 0.06, 1.0), (0, -D / 2 + 0.05, H1 + 0.55 + 0.5), "cristal", 0)
box("pasamanos", (W - 0.4, 0.1, 0.06), (0, -D / 2 + 0.05, H1 + 0.55 + 1.02), "metal", 0)

# cubierta volada con canto fino
box("cubierta", (W + 1.6, D + 1.0, 0.35), (0, 0.3, H1 + 0.55 + H2 + 0.17), "blanco", 0.06)
box("canto", (W + 1.62, 0.1, 0.12), (0, 0.3 - (D + 1.0) / 2, H1 + 0.55 + H2 + 0.05), "equipo", 0)

# mesas y sombrillas en la terraza
for i, x in enumerate((-5, 0, 5)):
    yz = (-D / 2 + 1.2, H1 + 0.55)
    cyl(f"mesa{i}", 0.5, 0.05, (x, yz[0], yz[1] + 0.75), "blanco")
    cyl(f"pata{i}", 0.05, 0.75, (x, yz[0], yz[1] + 0.37), "metal", 8)
    for k in range(4):
        a = k * math.pi / 2
        box(f"silla{i}{k}", (0.42, 0.42, 0.45), (x + math.cos(a) * 0.85, yz[0] + math.sin(a) * 0.85, yz[1] + 0.23), "gris", 0.04)

# maceteros y plantas en la fachada
for i, x in enumerate((-7.5, 7.5)):
    box(f"maceta{i}", (1.2, 1.2, 0.7), (x, -D / 2 - 1.2, 0.35), "gris", 0.05)
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.75, subdivisions=2, location=(x, -D / 2 - 1.2, 1.25))
    o = bpy.context.object; o.data.materials.append(M["planta"]); o.scale.z = 1.3

# escalones y entrada
box("escalon", (4, 1.2, 0.15), (0, -D / 2 - 0.6, 0.075), "blanco")
box("puerta", (2.2, 0.1, 2.6), (0, -D / 2 + 0.28, 1.6), "gris", 0)

# banderolas del equipo
for i, x in enumerate((-11, 11)):
    cyl(f"mastil{i}", 0.05, 6, (x, -D / 2 - 1.5, 3), "metal", 8)
    box(f"banderola{i}", (0.05, 1.0, 3.2), (x, -D / 2 - 1.0, 4.0), "equipo", 0)

# --- luz, cámara y render
bpy.ops.object.light_add(type="SUN", location=(10, -10, 20))
sun = bpy.context.object; sun.data.energy = 3.5
sun.rotation_euler = (math.radians(50), 0, math.radians(35))
world = bpy.data.worlds.new("cielo"); sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.7, 0.9, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9

bpy.ops.object.camera_add(location=(-19, -24, 13))
cam = bpy.context.object; sc.camera = cam
cam.data.lens = 35
target = bpy.data.objects.new("mira", None); target.location = (0, 0, 3); sc.collection.objects.link(target)
c = cam.constraints.new("TRACK_TO"); c.target = target; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"

sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1200, 750
sc.view_settings.view_transform = "AgX"
sc.render.filepath = os.path.join(OUT, "hospitality.png")
bpy.ops.render.render(write_still=True)

# exporta el modelo (sin suelo) a glb para el juego
bpy.data.objects["suelo"].select_set(False)
for o in sc.objects:
    o.select_set(o.type == "MESH" and o.name != "suelo")
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "hospitality.glb"), use_selection=True, export_apply=True)
print("OK")
