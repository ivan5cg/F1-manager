"""Podio de la ceremonia (src/paddock/podio3d.ts): tarima, cajones, muro, edificio de boxes, trofeos, botella y gorra.

A diferencia de las piezas de kit.py, lleva materiales fotográficos (Poly Haven, CC0) y las sombras de contacto en una
textura propia, porque la cámara se acerca mucho. Coordenadas del juego: el suelo de la tarima es y = 0, el público
está en z positiva y la calle de boxes, en y = CALLE.

    python3 -m venv v && v/bin/pip install bpy numpy pillow
    v/bin/python scripts/blender/podio.py --texturas CARPETA [--fuente InterDisplay-Bold.otf]

Las texturas (jpg de 1K: <nombre>_diff, _nor y _arm) se descargan solas a CARPETA si faltan.
"""
import argparse
import json
import math
import os
import random
import sys
import tempfile
import urllib.request

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from kit import B  # noqa: E402

CALLE = -2.7
#: cajones: x, ancho, alto (1.º, 2.º y 3.º; el segundo a la izquierda de la imagen)
CAJONES = [(0.0, 1.7, 0.8), (-1.86, 1.7, 0.52), (1.86, 1.7, 0.32)]
FONDO_CAJON, Z_CAJON = 1.5, -0.55
random.seed(7)

# ---------------------------------------------------------------- materiales
#: nombre: (color lineal, rugosidad, metal, textura, metros por repetición, emisión)
MAT = {
    "ASFALTO": ((1, 1, 1), 0.9, 0, "asphalt_pit_lane", 3.0, 0),
    "HORMIGON": ((1, 1, 1), 0.8, 0, "concrete_wall_007", 2.6, 0),
    "GOMA": ((1, 1, 1), 0.8, 0, "rubber_tiles", 2.2, 0),
    "LACA": ((0.80, 0.81, 0.82), 0.28, 0, None, 1, 0),
    "ANTRACITA": ((0.028, 0.031, 0.037), 0.42, 0.55, None, 1, 0),
    "NEGRO": ((0.012, 0.012, 0.014), 0.55, 0, None, 1, 0),
    "ALUMINIO": ((0.62, 0.63, 0.65), 0.32, 1, None, 1, 0),
    "ACERO": ((0.42, 0.43, 0.45), 0.18, 1, None, 1, 0),
    "PERSIANA": ((0.30, 0.31, 0.33), 0.5, 0.4, None, 1, 0),
    "CRISTAL": ((0.03, 0.05, 0.06), 0.04, 0.0, None, 1, 0),
    "PINTURA": ((0.75, 0.75, 0.73), 0.7, 0, None, 1, 0),
    "LUZ": ((1, 0.93, 0.82), 0.5, 0, None, 1, 4),
    "EQUIPO": ((0.6, 0.02, 0.02), 0.32, 0.1, None, 1, 0),
    "ORO": ((0.93, 0.62, 0.20), 0.16, 1, None, 1, 0),
    "PLATA": ((0.86, 0.87, 0.89), 0.14, 1, None, 1, 0),
    "BRONCE": ((0.72, 0.36, 0.17), 0.2, 1, None, 1, 0),
    "PEANA": ((0.01, 0.01, 0.012), 0.12, 0, None, 1, 0),
    "VIDRIO": ((0.010, 0.045, 0.018), 0.06, 0, None, 1, 0),
    "ETIQUETA": ((0.82, 0.78, 0.66), 0.55, 0, None, 1, 0),
    "TELA_GORRA": ((0.7, 0.7, 0.7), 0.85, 0, None, 1, 0),
}
TEX = ""


def baja(nombre):
    meta = None
    for sufijo, clave in (("diff", "Diffuse"), ("nor", "nor_gl"), ("arm", "arm")):
        ruta = os.path.join(TEX, f"{nombre}_{sufijo}.jpg")
        if os.path.exists(ruta):
            continue
        cab = {"User-Agent": "podio.py"}
        if meta is None:
            meta = json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.polyhaven.com/files/{nombre}", headers=cab)))
        url = meta[clave]["1k"]["jpg"]["url"]
        with urllib.request.urlopen(urllib.request.Request(url, headers=cab)) as r, open(ruta, "wb") as f:
            f.write(r.read())


def imagen(ruta, datos):
    im = bpy.data.images.load(ruta, check_existing=True)
    if datos:
        im.colorspace_settings.name = "Non-Color"
    return im


def neutro(nombre, brillo, sat):
    """Color de la foto llevado a un gris más neutro y a un brillo medio dado (las de hormigón y asfalto salen marrones)."""
    sal = os.path.join(TEX, f"{nombre}_neutro.png")
    a = np.asarray(Image.open(os.path.join(TEX, f"{nombre}_diff.jpg")).convert("RGB")).astype(np.float32) / 255
    g = a.mean(axis=2, keepdims=True)
    a = g + (a - a.mean(axis=(0, 1), keepdims=True) + a.mean() - g) * sat
    a = np.clip(a * brillo / a.mean(), 0, 1)
    Image.fromarray((a * 255).astype(np.uint8)).save(sal)
    return sal


BRILLO = {"asphalt_pit_lane": (0.36, 0.35), "concrete_wall_007": (0.62, 0.4), "rubber_tiles": (0.17, 0.3)}


def material(nombre):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    col, rug, metal, tex, _, emi = MAT[nombre]
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = metal
    if emi:
        b.inputs["Emission Color"].default_value = (*col, 1)
        b.inputs["Emission Strength"].default_value = emi
    if tex:
        baja(tex)

        def nodo(ruta, datos):
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = imagen(ruta, datos)
            return n

        nt.links.new(nodo(neutro(tex, *BRILLO[tex]), False).outputs[0], b.inputs["Base Color"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(nodo(os.path.join(TEX, f"{tex}_arm.jpg"), True).outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[1], b.inputs["Roughness"])
        nt.links.new(sep.outputs[2], b.inputs["Metallic"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(nodo(os.path.join(TEX, f"{tex}_nor.jpg"), True).outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], b.inputs["Normal"])
    return m


# ---------------------------------------------------------------- formas
GRUPOS: dict[str, list] = {}
_grupo = ["suelto"]


def fin(o, mat, bisel=0.0, seg=2, suave=False):
    o.data.materials.append(material(mat))
    if bisel:
        md = o.modifiers.new("b", "BEVEL")
        md.width, md.segments, md.limit_method, md.angle_limit = bisel, seg, "ANGLE", math.radians(40)
        md.harden_normals = True
    if bisel or suave:
        o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
        if suave:
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    GRUPOS.setdefault(_grupo[0], []).append(o)
    return o


def malla(verts, caras, cerrada=False):
    me = bpy.data.meshes.new("m")
    me.from_pydata([B(v) for v in verts], [], caras)
    if cerrada:  # las caras, hacia fuera: si no, las sombras de contacto salen negras
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    me.update()
    o = bpy.data.objects.new("m", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def caja(x0, x1, y0, y1, z0, z1, mat, bisel=0.0, seg=2):
    v = [(x, y, z) for y in (y0, y1) for x, z in ((x0, z1), (x1, z1), (x1, z0), (x0, z0))]
    c = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return fin(malla(v, c, True), mat, bisel, seg)


def planta(puntos, y0, y1, mat, bisel=0.0, seg=2):
    """Prisma vertical con la planta dada en (x, z), en sentido antihorario visto desde arriba."""
    n = len(puntos)
    v = [(x, y0, z) for x, z in puntos] + [(x, y1, z) for x, z in puntos]
    c = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return fin(malla(v, c, True), mat, bisel, seg)


def redondeado(x0, x1, z0, z1, r, n=5):
    """Rectángulo con las esquinas redondeadas, en (x, z), antihorario visto desde arriba (z hacia el público)."""
    p = []
    for cx, cz, a0 in ((x1 - r, z1 - r, 90), (x1 - r, z0 + r, 0), (x0 + r, z0 + r, -90), (x0 + r, z1 - r, -180)):
        for i in range(n + 1):
            a = math.radians(a0 - 90 * i / n)
            p.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return p[::-1]


def tubo(a, b, r, mat="ALUMINIO", lados=8, r2=None):
    a, b = B(a), B(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=lados, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2,
                                    rotation=d.to_track_quat("Z", "Y").to_euler())
    return fin(bpy.context.object, mat, 0, suave=True)


def curva(puntos, r, mat, lados=8, cerrada=False):
    cu = bpy.data.curves.new("c", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = "3D", r, max(1, lados // 4), 5
    s = cu.splines.new("NURBS")
    s.points.add(len(puntos) - 1)
    for p, q in zip(s.points, puntos):
        p.co = (*B(q), 1)
    s.use_cyclic_u, s.use_endpoint_u, s.order_u = cerrada, True, 3
    o = bpy.data.objects.new("c", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    return fin(bpy.context.object, mat, 0, suave=True)


def torno(perfil, mat, lados=40, pos=(0, 0, 0), gajos=None):
    """Sólido de revolución: perfil [(radio, y)]. `gajos(ángulo, y)` multiplica el radio (para acanalados)."""
    v, c, n = [], [], len(perfil)
    for i in range(lados):
        a = 2 * math.pi * i / lados
        for r, y in perfil:
            k = r * (gajos(a, y) if gajos else 1)
            v.append((pos[0] + k * math.cos(a), pos[1] + y, pos[2] - k * math.sin(a)))
    for i in range(lados):
        j = (i + 1) % lados
        for k in range(n - 1):
            c.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    o = malla(v, c)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return fin(o, mat, 0, suave=True)


def spline(p, paso=5):
    """Perfil suavizado (Catmull-Rom) para el torno."""
    p = [Vector(q) for q in p]
    q = [p[0]] + p + [p[-1]]
    s = []
    for i in range(1, len(q) - 2):
        for k in range(paso):
            t = k / paso
            a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
            s.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    s.append(p[-1])
    return [(max(0, v.x), v.y) for v in s]


FUENTE = ""


def texto(t, alto, pos, mat, grosor=0.03, bisel=0.006):
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = t, 1, grosor, bisel, 2, 5
    cu.align_x = "CENTER"
    if FUENTE:
        cu.font = bpy.data.fonts.load(FUENTE, check_existing=True)
    o = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    ys = [v.co.y for v in o.data.vertices]
    e = alto / (max(ys) - min(ys))
    o.data.transform(Matrix.Rotation(math.radians(90), 4, "X") @ Matrix.Diagonal((e, e, 1, 1)) @ Matrix.Translation((0, -min(ys), 0)))
    o.location = B(pos)
    return fin(o, mat)


# ---------------------------------------------------------------- decorado
def arco(x, flecha, medio):
    """Curva suave en planta: 0 en los extremos y `flecha` en el centro."""
    return flecha * (1 - (x / medio) ** 2)


def tarima():
    _grupo[0] = "grande"
    xs = [i * 0.55 - 5.5 for i in range(21)]
    borde = lambda m: [(x, 1.75 + m + arco(x, 0.55, 5.5)) for x in xs]
    contorno = lambda m: [(-5.5 - m, -3.0), *[(x * (1 + m / 5.5), z) for x, z in borde(m)], (5.5 + m, -3.0)]
    planta(contorno(0), -0.05, 0, "GOMA")
    planta(contorno(0.05), -0.13, -0.045, "ALUMINIO", 0.012)
    planta(contorno(-0.06), -0.24, -0.13, "NEGRO")
    planta(contorno(0.0), -1.95, -0.24, "ANTRACITA", 0.02)
    planta(contorno(0.03), -2.02, -1.95, "ALUMINIO", 0.01)
    planta(contorno(-0.12), CALLE, -2.02, "HORMIGON")
    # luz escondida bajo el vuelo de la tarima
    _grupo[0] = "fino"
    for i in range(20):
        (xa, za), (xb, zb) = borde(-0.035)[i], borde(-0.035)[i + 1]
        tubo((xa, -0.185, za), (xb, -0.185, zb), 0.014, "LUZ", 6)
    # juntas verticales del frente y tornillería
    for i in range(0, 21, 4):
        x, z = borde(0.0)[i]
        caja(x - 0.012, x + 0.012, -1.94, -0.25, z - 0.03, z + 0.012, "NEGRO")
        for y in (-0.36, -1.84):
            for s in (-0.07, 0.07):
                tubo((x + s, y, z - 0.01), (x + s, y, z + 0.02 - abs(x) * 0.002), 0.014, "ACERO", 8)


def cajones():
    for i, (x, w, h) in enumerate(CAJONES):
        x0, x1, z0, z1 = x - w / 2, x + w / 2, Z_CAJON - FONDO_CAJON / 2, Z_CAJON + FONDO_CAJON / 2
        _grupo[0] = "grande"
        planta(redondeado(x0 + 0.05, x1 - 0.05, z0 + 0.05, z1 - 0.05, 0.1), 0, 0.06, "NEGRO")
        planta(redondeado(x0, x1, z0, z1, 0.13, 7), 0.06, h - 0.05, "LACA", 0.012, 3)
        planta(redondeado(x0 - 0.018, x1 + 0.018, z0 - 0.018, z1 + 0.018, 0.145, 7), h - 0.05, h - 0.012, "ALUMINIO", 0.008, 3)
        planta(redondeado(x0 + 0.02, x1 - 0.02, z0 + 0.02, z1 - 0.02, 0.115, 7), h - 0.013, h, "GOMA", 0.004)
        _grupo[0] = "fino"
        # franja del color del equipo de cada uno, embutida arriba, y el número en relieve
        f = caja(x0 + 0.16, x1 - 0.16, h - 0.105, h - 0.075, z1 - 0.01, z1 + 0.006, "EQUIPO", 0.003)
        f.data.materials.clear()
        m = material("EQUIPO").copy()
        m.name = f"EQUIPO_{i + 1}"
        # tres colores distintos: al optimizar se juntan los materiales iguales
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2 + 0.2 * i, 0.02, 0.02, 1)
        f.data.materials.append(m)
        alto = min(0.46, h - 0.17)
        texto(str(i + 1), alto, (x, 0.06 + (h - 0.16 - alto) / 2 + 0.012, z1 + 0.012), "ACERO", 0.022, 0.005)
        p = redondeado(x0 + 0.035, x1 - 0.035, z0 + 0.035, z1 - 0.035, 0.11, 5)
        for a, b in zip(p, p[1:] + p[:1]):
            tubo((a[0], 0.035, a[1]), (b[0], 0.035, b[1]), 0.009, "LUZ", 5)


def muro():
    """Muro de fondo: lamas verticales de sección redondeada en curva suave, con zócalo y remate iluminado."""
    _grupo[0] = "muro"
    paso = 0.115
    n = int(11 / paso)
    for i in range(n + 1):
        x = -5.5 + i * paso
        z = -2.55 - arco(x, 0.4, 5.5)
        # sección: media caña de cinco caras
        s = [(-0.045, 0), (-0.036, 0.05), (-0.015, 0.075), (0.015, 0.075), (0.036, 0.05), (0.045, 0)]
        v = [(x + a, y, z + b) for y in (0.1, 5.1) for a, b in s]
        o = malla(v, [(k, k + 1, k + 7, k + 6) for k in range(5)])
        fin(o, "ANTRACITA", 0, suave=True)
    _grupo[0] = "grande"
    xs = [i * 0.55 - 5.5 for i in range(21)]
    planta([(x, -2.57 - arco(x, 0.4, 5.5)) for x in xs] + [(5.5, -3.2), (-5.5, -3.2)], 0, 5.3, "NEGRO")
    banda = lambda d: [(x, -2.55 - arco(x, 0.4, 5.5) + d) for x in xs] + [(5.5, -3.2), (-5.5, -3.2)]
    planta(banda(0.1), 0, 0.1, "ALUMINIO", 0.01)
    planta(banda(0.1), 5.1, 5.22, "ALUMINIO", 0.01)
    _grupo[0] = "fino"
    for a, b in zip(xs, xs[1:]):
        tubo((a, 5.07, -2.42 - arco(a, 0.4, 5.5)), (b, 5.07, -2.42 - arco(b, 0.4, 5.5)), 0.016, "LUZ", 5)
        tubo((a, 0.12, -2.43 - arco(a, 0.4, 5.5)), (b, 0.12, -2.43 - arco(b, 0.4, 5.5)), 0.01, "LUZ", 5)
    # barra de la que cuelgan las banderas
    tubo((-3.3, 4.72, -2.2), (3.3, 4.72, -2.2), 0.022, "ACERO", 10)
    for x in (-3.1, -1.05, 1.05, 3.1):
        tubo((x, 4.72, -2.2), (x, 5.3, -2.35), 0.01, "ACERO", 6)


def cercha(a, b, lado=0.34):
    """Cercha de aluminio de cuatro cordones entre dos puntos (horizontal en x o en z, o vertical)."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = Vector((0, 1, 0)) if abs(d.y) < 0.5 else Vector((1, 0, 0))
    w = d.cross(u)
    esq = [(u * i + w * j) * lado / 2 for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for e in esq:
        tubo(a + e, b + e, 0.025, "ALUMINIO", 8)
    n = max(2, round((b - a).length / 0.42))
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        for k in range(4):
            e, f = esq[k], esq[(k + 1) % 4]
            tubo(p + (e if i % 2 else f), q + (f if i % 2 else e), 0.0095, "ALUMINIO", 5)
        if i % 4 == 0:
            for k in range(4):
                tubo(p + esq[k], p + esq[(k + 1) % 4], 0.0095, "ALUMINIO", 5)


def foco(x, y, z, mira):
    """Proyector con su lira, aletas y lente."""
    c, d = Vector((x, y, z)), (Vector(mira) - Vector((x, y, z))).normalized()
    lat = d.cross(Vector((0, 1, 0))).normalized()
    tubo(c - d * 0.15, c + d * 0.10, 0.085, "NEGRO", 18)
    tubo(c + d * 0.10, c + d * 0.17, 0.085, "NEGRO", 18, 0.105)
    tubo(c + d * 0.155, c + d * 0.162, 0.088, "LUZ", 18)
    for k in range(5):
        tubo(c - d * (0.14 - k * 0.022), c - d * (0.132 - k * 0.022), 0.1, "NEGRO", 18)
    for s in (-1, 1):
        tubo(c + lat * 0.115 * s, c + lat * 0.115 * s + Vector((0, 0.2, 0)), 0.01, "ACERO", 6)
    tubo(c + lat * 0.125 + Vector((0, 0.2, 0)), c - lat * 0.125 + Vector((0, 0.2, 0)), 0.01, "ACERO", 6)


def cubierta():
    _grupo[0] = "fino"
    cercha((-5.6, 5.62, 0.9), (5.6, 5.62, 0.9))
    for x in (-5.1, 5.1):
        cercha((x, 5.62, 0.7), (x, 5.62, -2.7))
        cercha((x, 0.0, 0.9), (x, 5.45, 0.9), 0.3)
        caja(x - 0.3, x + 0.3, 0, 0.025, 0.6, 1.2, "ACERO", 0.004)
    for i, x in enumerate((-4.2, -2.7, -1.2, 1.2, 2.7, 4.2)):
        foco(x, 5.2, 0.92, (x * 0.35, 0.8, -0.6))
    _grupo[0] = "grande"
    caja(-6.2, 6.2, 5.9, 6.12, -3.2, 1.7, "LACA", 0.03)
    caja(-6.05, 6.05, 5.88, 5.905, -3.1, 1.55, "ANTRACITA")
    _grupo[0] = "fino"
    for x in (-3, 0, 3):
        caja(x - 1.1, x + 1.1, 5.872, 5.884, -1.35, -1.22, "LUZ")


def barandilla(x0, x1, y, z, eje="x"):
    """Vidrio con pasamanos y pinzas; eje: a lo largo de x o de z (entonces x0-x1 son z y z es x)."""
    P = (lambda t, h, d=0: (t, h, z + d)) if eje == "x" else (lambda t, h, d=0: (z + d, h, t))
    n = max(1, round((x1 - x0) / 1.4))
    w = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * w + 0.03, x0 + (i + 1) * w - 0.03
        if eje == "x":
            caja(a, b, y + 0.09, y + 0.98, z - 0.006, z + 0.006, "CRISTAL")
        else:
            caja(z - 0.006, z + 0.006, y + 0.09, y + 0.98, a, b, "CRISTAL")
    for i in range(n + 1):
        t = x0 + i * w
        tubo(P(t, y), P(t, y + 1.05), 0.02, "ACERO", 8)
    tubo(P(x0, y + 1.06), P(x1, y + 1.06), 0.026, "ACERO", 10)


def edificio():
    """Edificio de boxes a los dos lados: garajes con persiana abajo, dos plantas acristaladas con terraza y cornisa."""
    for s in (-1, 1):
        X = lambda a: s * a
        rng = lambda a, b: (min(X(a), X(b)), max(X(a), X(b)))
        _grupo[0] = "grande"
        caja(*rng(5.7, 22), CALLE, 7.4, -9, -5.4, "HORMIGON")
        for y in (-0.28, 3.35, 6.9):
            caja(*rng(5.62, 22), y - 0.22, y + 0.06, -5.6, -3.0 if y < 6 else -2.6, "HORMIGON", 0.015)
        for k in range(5):
            x = 5.75 + k * 4.05
            caja(*rng(x - 0.2, x + 0.2), CALLE, 6.7, -5.5, -3.25, "HORMIGON", 0.02)
        _grupo[0] = "fino"
        for k in range(4):
            a, b = 5.95 + k * 4.05, 9.6 + k * 4.05
            for i in range(17):  # persiana de lamas
                y = CALLE + i * 0.135
                o = malla([(min(X(a), X(b)), y, -4.32), (max(X(a), X(b)), y, -4.32), (max(X(a), X(b)), y + 0.11, -4.36),
                           (min(X(a), X(b)), y + 0.11, -4.36), (max(X(a), X(b)), y + 0.135, -4.32), (min(X(a), X(b)), y + 0.135, -4.32)],
                          [(0, 1, 2, 3), (3, 2, 4, 5)])
                fin(o, "PERSIANA")
            for y0 in (-0.2, 3.45):
                caja(*rng(a, b), y0 + 0.02, y0 + 3.25, -5.32, -5.3, "CRISTAL")
                for j in range(4):
                    x = a + (b - a) * j / 3
                    caja(*rng(x - 0.03, x + 0.03), y0, y0 + 3.3, -5.33, -5.22, "ANTRACITA")
                caja(*rng(a, b), y0 + 2.45, y0 + 2.51, -5.33, -5.22, "ANTRACITA")
                caja(*rng(a + 0.5, b - 0.5), y0 + 3.2, y0 + 3.215, -4.7, -4.6, "LUZ")
        for y in (-0.22, 3.41):
            x0, x1 = rng(5.95, 21.8)
            barandilla(x0, x1, y, -3.12)
        # lateral de la tarima
        barandilla(-2.4, 0.4, 0, s * 5.42, "z")


def calle():
    _grupo[0] = "suelo"
    o = malla([(-26, CALLE, 34), (26, CALLE, 34), (26, CALLE, -5), (-26, CALLE, -5)], [(0, 1, 2, 3)])
    fin(o, "ASFALTO")
    _grupo[0] = "fino"
    y = CALLE + 0.004
    cuad = lambda x0, x1, z0, z1: fin(malla([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], [(0, 1, 2, 3)]), "PINTURA")
    cuad(-26, 26, 9.6, 9.72)
    for k in range(-1, 2):  # plazas del parque cerrado
        for x in (k * 6.4 - 1.3, k * 6.4 + 1.3):
            cuad(x - 0.05, x + 0.05, 2.6, 8.2)
        cuad(k * 6.4 - 1.3, k * 6.4 + 1.3, 8.1, 8.2)


def valla():
    """Valla de acero para el público, 2,2 m (se repite en el juego)."""
    _grupo[0] = "VALLA"
    curva([(-1.06, 0.12, 0), (-1.06, 0.6, 0), (-1.06, 1.04, 0), (-1.0, 1.1, 0), (0, 1.1, 0), (1.0, 1.1, 0), (1.06, 1.04, 0), (1.06, 0.6, 0), (1.06, 0.12, 0)], 0.019, "ACERO", 8)
    tubo((-1.06, 0.22, 0), (1.06, 0.22, 0), 0.016, "ACERO", 8)
    for i in range(17):
        x = -0.96 + i * 0.12
        tubo((x, 0.22, 0), (x, 1.09, 0), 0.007, "ACERO", 6)
    for x in (-0.8, 0.8):
        curva([(x, 0.0, -0.28), (x, 0.03, -0.24), (x, 0.2, 0), (x, 0.03, 0.24), (x, 0.0, 0.28)], 0.014, "ACERO", 6)


def tablon():
    """Cartel del parque cerrado con hueco para el número (cara CARTEL)."""
    for i in range(3):
        _grupo[0] = f"TABLON_{i + 1}"
        for s in (-1, 1):
            tubo((s * 0.27, 0, 0.16), (s * 0.27, 1.02, 0), 0.013, "ALUMINIO", 8)
            tubo((s * 0.27, 0, -0.2), (s * 0.27, 0.98, 0), 0.011, "ALUMINIO", 8)
        caja(-0.33, 0.33, 0.36, 1.04, 0.06, 0.085, "NEGRO", 0.008)
        caja(-0.3, 0.3, 0.39, 1.01, 0.084, 0.092, "LACA", 0.003)
        texto(str(i + 1), 0.42, (0, 0.49, 0.098), "NEGRO", 0.006, 0.001)


# ---------------------------------------------------------------- objetos de mano (origen: el agarre)
def peana(y, r, alto=0.075):
    torno(spline([(0, y - alto), (r, y - alto), (r, y - alto), (r, y - alto * 0.25), (r * 0.94, y), (0, y)], 3), "PEANA", 40)
    torno([(r * 1.004, y - alto * 0.72), (r * 1.012, y - alto * 0.70), (r * 1.012, y - alto * 0.36), (r * 1.004, y - alto * 0.34)], "PLATA", 40)


def trofeos():
    # 1.º: copa con asas, cuerpo acanalado y tapa abierta con labio
    _grupo[0] = "TROFEO_1"
    peana(-0.155, 0.085, 0.09)
    torno(spline([(0, -0.155), (0.066, -0.155), (0.07, -0.145), (0.05, -0.128), (0.022, -0.105), (0.017, -0.075), (0.027, -0.058),
                  (0.018, -0.042), (0.021, -0.02), (0.045, 0.0)], 5), "ORO", 48)
    acanala = lambda a, y: 1 + 0.028 * abs(math.sin(a * 12)) * max(0, min(1, (0.15 - y) / 0.05)) * min(1, max(0, y / 0.02))
    torno(spline([(0.045, 0.0), (0.082, 0.035), (0.102, 0.085), (0.107, 0.14), (0.106, 0.16)], 7), "ORO", 96, gajos=acanala)
    torno(spline([(0.106, 0.16), (0.111, 0.163), (0.111, 0.171), (0.105, 0.176), (0.106, 0.215), (0.116, 0.262), (0.128, 0.285), (0.1295, 0.29),
                  (0.126, 0.291), (0.112, 0.262), (0.101, 0.2), (0.09, 0.09), (0, 0.045)], 5), "ORO", 64)
    for s in (-1, 1):
        curva([(s * 0.100, 0.21, 0), (s * 0.135, 0.245, 0), (s * 0.178, 0.235, 0), (s * 0.188, 0.175, 0), (s * 0.160, 0.115, 0), (s * 0.120, 0.075, 0),
               (s * 0.088, 0.055, 0)], 0.0085, "ORO", 12)
        torno(spline([(0, -0.013), (0.013, 0), (0, 0.013)], 5), "ORO", 14, pos=(s * 0.19, 0.215, 0))
    # 2.º: cinco hojas de plata que se abren en espiral
    _grupo[0] = "TROFEO_2"
    peana(-0.15, 0.075)
    torno(spline([(0, -0.15), (0.05, -0.15), (0.03, -0.13), (0.014, -0.10), (0.013, -0.03), (0.02, 0.0)], 5), "PLATA", 36)
    for k in range(5):
        a = k * 2 * math.pi / 5
        v, c, n = [], [], 14
        for i in range(n + 1):
            t = i / n
            r = 0.016 + 0.125 * t ** 1.4
            w = 0.052 * math.sin(math.pi * (0.12 + 0.80 * t)) + 0.004
            y = -0.02 + 0.28 * t
            g = a + 0.95 * t
            for d in (-1, -0.33, 0.33, 1):
                v.append(((r - 0.012 * d * d) * math.cos(g) - w * d * math.sin(g), y, (r - 0.012 * d * d) * math.sin(g) + w * d * math.cos(g)))
        for i in range(n):
            for j in range(3):
                c.append((i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4))
        o = malla(v, c)
        sd = o.modifiers.new("s", "SOLIDIFY")
        sd.thickness, sd.offset = 0.006, 0
        fin(o, "PLATA", 0, suave=True)
    # 3.º: copa baja y ancha con anillos
    _grupo[0] = "TROFEO_3"
    peana(-0.14, 0.075)
    torno(spline([(0, -0.14), (0.055, -0.14), (0.035, -0.12), (0.016, -0.09), (0.022, -0.06), (0.015, -0.03), (0.03, 0.0)], 5), "BRONCE", 44)
    torno(spline([(0.03, 0.0), (0.09, 0.03), (0.13, 0.085), (0.145, 0.15), (0.149, 0.155), (0.146, 0.159), (0.138, 0.152), (0.12, 0.09), (0, 0.03)], 7), "BRONCE", 64)
    for y, r in ((0.055, 0.113), (0.085, 0.131), (0.115, 0.1405)):
        torno(spline([(r - 0.002, y - 0.006), (r + 0.004, y), (r - 0.002, y + 0.006)], 4), "PLATA", 64)


def botella():
    _grupo[0] = "BOTELLA"
    torno(spline([(0, -0.17), (0.03, -0.185), (0.056, -0.19), (0.062, -0.18), (0.063, -0.15), (0.063, 0.02), (0.061, 0.05), (0.047, 0.10), (0.029, 0.15), (0.0205, 0.19), (0.0195, 0.215)], 6), "VIDRIO", 40)
    torno(spline([(0.0265, 0.155), (0.0218, 0.19), (0.0212, 0.235), (0.0245, 0.24), (0.0245, 0.256), (0.0195, 0.262), (0.0155, 0.262), (0.0155, 0.235)], 5), "ORO", 32)
    torno([(0.0634, -0.125), (0.0640, -0.124), (0.0640, 0.0), (0.0634, 0.001)], "ETIQUETA", 40)
    torno([(0.0641, -0.118), (0.0645, -0.117), (0.0645, -0.112), (0.0641, -0.111)], "ORO", 40)
    torno([(0.0641, -0.012), (0.0645, -0.011), (0.0645, -0.006), (0.0641, -0.005)], "ORO", 40)


def gorra():
    """Gorra de podio: copa de seis gajos con costuras, botón, ojetes y visera curva. Origen: centro de la cabeza a la altura de la frente."""
    _grupo[0] = "GORRA"
    A, C, H = 0.0865, 0.1095, 0.088  # semiejes de la planta y altura de la copa
    nu, nv, v, c = 96, 16, [], []
    # perfil: pared casi vertical abajo y techo redondeado (más alto delante, con el frontal armado)
    perfil = spline([(1.0, 0), (1.005, 0.2), (0.985, 0.45), (0.90, 0.72), (0.70, 0.91), (0.38, 0.99), (0.0, 1.0)], 4)
    for r, h in perfil:
        for i in range(nu):
            a = 2 * math.pi * i / nu
            costura = min(abs(a / (math.pi / 3) - round(a / (math.pi / 3))) * 9, 1)
            k = r * (1 - 0.016 * (1 - costura) * min(1, h * 3))
            frente = max(0, math.cos(a)) * r
            v.append((A * k * math.sin(a), H * h * (1 + 0.10 * frente), C * k * math.cos(a) + 0.010 * frente * h))
    for j in range(len(perfil) - 1):
        for i in range(nu):
            k = (i + 1) % nu
            c.append((j * nu + i, j * nu + k, (j + 1) * nu + k, (j + 1) * nu + i))
    o = malla(v, c, True)
    sd = o.modifiers.new("s", "SOLIDIFY")
    sd.thickness, sd.offset = 0.002, -1
    fin(o, "TELA_GORRA", 0, suave=True)
    # visera: sale recta hacia delante, con los lados caídos y pespuntes
    v, c, n, m = [], [], 32, 9
    for j in range(m + 1):
        t = j / m
        for i in range(n + 1):
            u = -1 + 2 * i / n
            a = math.radians(74 * u)
            largo = 0.082 * (1 - abs(u) ** 2.8) ** 0.6 if abs(u) < 1 else 0
            x = A * 1.0 * math.sin(a) * (1 + 0.02 * t)
            z = C * 1.0 * math.cos(a) + largo * t
            y = 0.008 - 0.022 * t - 2.0 * x * x * (0.35 + 0.65 * t) + (0.0009 if j in (3, 5, 7) else 0)
            v.append((x, y, z))
    for j in range(m):
        for i in range(n):
            c.append((j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1))
    o = malla(v, c)
    sd = o.modifiers.new("s", "SOLIDIFY")
    sd.thickness, sd.offset = 0.0035, 0
    fin(o, "TELA_GORRA", 0, suave=True)
    # cinta interior y botón
    torno(spline([(0, 0.006), (0.006, 0.004), (0.0075, 0), (0.0075, -0.003)], 3), "TELA_GORRA", 14, pos=(0, H + 0.002, 0.004))


# ---------------------------------------------------------------- montaje
def aplica(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def une(nombre, objs):
    for o in objs:
        aplica(o)
        for u in list(o.data.uv_layers):
            o.data.uv_layers.remove(u)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = nombre
    # coordenadas de textura en metros, por la cara que mira cada polígono
    uv = o.data.uv_layers.new(name="UVMap").data
    for p in o.data.polygons:
        esc = MAT[o.data.materials[p.material_index].name.split("_")[0] if o.data.materials[p.material_index].name.startswith("EQUIPO") else o.data.materials[p.material_index].name][4]
        n = p.normal
        e = max(range(3), key=lambda k: abs(n[k]))
        for li in p.loop_indices:
            q = o.data.vertices[o.data.loops[li].vertex_index].co
            uv[li].uv = ((q.y, q.z) if e == 0 else (q.x, q.z) if e == 1 else (q.x, q.y))
            uv[li].uv /= esc
    return o


def hornea(objs, px, muestras):
    """Sombras de contacto en una sola textura con su segundo juego de coordenadas."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.data.uv_layers.new(name="AO")
        o.data.uv_layers.active = o.data.uv_layers["AO"]
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0025, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.002, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new("ao", px, px)
    img.colorspace_settings.name = "Non-Color"
    mats = {m for o in objs for m in o.data.materials}
    for m in mats:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.name, n.image = "AO", img
        m.node_tree.nodes.active = n
    sc = bpy.context.scene
    sc.render.engine, sc.cycles.device, sc.cycles.samples = "CYCLES", "CPU", muestras
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.light_settings.distance = 2.2
    sc.render.bake.margin = 4
    bpy.ops.object.bake(type="AO")
    ruta = os.path.join(tempfile.gettempdir(), "podio_ao.png")
    img.filepath_raw, img.file_format = ruta, "PNG"
    img.save()
    g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g.nodes.new("NodeGroupInput")
    for m in mats:
        nt = m.node_tree
        gr = nt.nodes.new("ShaderNodeGroup")
        gr.node_tree = g
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "AO"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(uv.outputs[0], nt.nodes["AO"].inputs["Vector"])
        nt.links.new(nt.nodes["AO"].outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[0], gr.inputs[0])
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers["UVMap"]


def main():
    global TEX, FUENTE
    ap = argparse.ArgumentParser()
    ap.add_argument("--texturas", required=True)
    ap.add_argument("--salida", default=os.path.join(kit.ROOT, "public", "assets", "podio", "podio.glb"))
    ap.add_argument("--fuente", default="")
    ap.add_argument("--muestras", type=int, default=48)
    ap.add_argument("--px", type=int, default=1024)
    a = ap.parse_args()
    TEX, FUENTE = os.path.abspath(a.texturas), a.fuente
    os.makedirs(TEX, exist_ok=True)
    kit.nueva_escena()
    tarima(); cajones(); muro(); cubierta(); edificio(); calle(); valla(); tablon(); trofeos(); botella(); gorra()
    hechos = {g: une("DECORADO_" + g if g in ("grande", "fino", "muro", "suelo") else g, objs) for g, objs in list(GRUPOS.items())}
    aparte = [o for g, o in hechos.items() if g not in ("grande", "fino", "muro", "suelo")]
    for o in aparte:
        o.hide_render = True
    # el muro y el suelo no necesitan textura propia de sombras: comparten la de lo grande
    hornea([hechos["grande"], hechos["suelo"], hechos["muro"]], a.px, a.muestras)
    tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    print({g: tri(o) for g, o in hechos.items()})
    with tempfile.TemporaryDirectory() as tmp:
        crudo = os.path.join(tmp, "podio.glb")
        kit._exporta_gltf(crudo)
        import subprocess
        subprocess.run(kit.GLTF_TRANSFORM + ["optimize", crudo, a.salida, "--compress", "draco", "--texture-compress", "webp", "--texture-size", "1024",
                                             "--simplify", "false", "--join", "false", "--flatten", "false", "--instance", "false", "--palette", "false",
                                             "--prune", "false", "--weld", "true"], check=True, capture_output=True)
    print(a.salida, os.path.getsize(a.salida) // 1024, "KB")


if __name__ == "__main__":
    main()
