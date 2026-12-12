"""Librería común para fabricar piezas 3D con Blender sin ventana (Muro de Boxes).

Todas las piezas cumplen el contrato de CONTRATO-RECURSOS.md. Se escriben en **coordenadas del juego**:
x a la derecha, y hacia arriba, z hacia el frente de la pieza (glTF, Y arriba). La librería las pasa a las de
Blender (Z arriba) con B(), y el exportador glTF las devuelve al revés, así que lo que se escribe aquí es lo
que llega al juego.

Uso típico (lo llama construye.py):
    kit.nueva_escena()
    kit.caja((10, 6, 20), base=(5, 0, 0), mat="BLANCO")
    kit.ancla("COCHE", (3, 0, 4))           # -> COCHE_1
    info = kit.exportar("paddock", "exterior/garaje_modulo", tipo="modulo")
    kit.muestra(info)
"""
from __future__ import annotations

import contextlib
import json
import math
import os
import shutil
import struct
import subprocess
import tempfile

import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS = {"kit": os.path.join(ROOT, "public", "assets", "kit"), "paddock": os.path.join(ROOT, "public", "assets", "paddock")}
DOCS = os.path.join(ROOT, "docs", "blender")
# shutil.which resuelve npx.cmd en Windows (subprocess no aplica PATHEXT sin shell)
GLTF_TRANSFORM = [shutil.which("npx") or "npx", "--yes", "@gltf-transform/cli@4.5.1"]

# ------------------------------------------------------------------ contrato

#: Materiales con nombre del contrato (el juego les da valor) y materiales de fábrica (fijos).
#: nombre -> (color sRGB 0..1, rugosidad, metal, alfa, emisión)
MATERIALES = {
    # del contrato: el color es solo el provisional, el juego lo cambia
    "EQUIPO": ((0.0, 0.63, 0.61), 0.35, 0.1, 1.0, 0.0),
    "EQUIPO_2": ((0.10, 0.12, 0.16), 0.4, 0.1, 1.0, 0.0),
    "CRISTAL": ((0.45, 0.62, 0.72), 0.05, 0.2, 0.35, 0.0),
    "PÚBLICO": ((0.55, 0.45, 0.6), 0.8, 0.0, 1.0, 0.0),
    "LUZ": ((1.0, 0.92, 0.75), 0.5, 0.0, 1.0, 2.5),
    "PANTALLA": ((0.05, 0.07, 0.10), 0.2, 0.0, 1.0, 0.4),
    "ACENTO": ((0.18, 0.37, 0.69), 0.45, 0.1, 1.0, 0.0),
    # de fábrica
    "BLANCO": ((0.90, 0.90, 0.91), 0.4, 0.0, 1.0, 0.0),
    "GRIS": ((0.45, 0.46, 0.48), 0.6, 0.0, 1.0, 0.0),
    "GRIS_OSCURO": ((0.17, 0.18, 0.20), 0.6, 0.0, 1.0, 0.0),
    "NEGRO": ((0.04, 0.04, 0.05), 0.5, 0.0, 1.0, 0.0),
    "HORMIGON": ((0.62, 0.61, 0.58), 0.85, 0.0, 1.0, 0.0),
    "METAL": ((0.72, 0.74, 0.77), 0.3, 1.0, 1.0, 0.0),
    "MADERA": ((0.47, 0.32, 0.19), 0.6, 0.0, 1.0, 0.0),
    "MOQUETA": ((0.20, 0.22, 0.27), 0.95, 0.0, 1.0, 0.0),
    "SUELO": ((0.33, 0.33, 0.34), 0.8, 0.0, 1.0, 0.0),
    "SUELO_CLARO": ((0.75, 0.75, 0.73), 0.5, 0.0, 1.0, 0.0),
    "LONA": ((0.93, 0.93, 0.90), 0.9, 0.0, 1.0, 0.0),
    "PLANTA": ((0.14, 0.38, 0.14), 0.8, 0.0, 1.0, 0.0),
    "CUERO": ((0.12, 0.10, 0.09), 0.5, 0.0, 1.0, 0.0),
    "ORO": ((0.83, 0.64, 0.25), 0.3, 1.0, 1.0, 0.0),
    "ROJO": ((0.78, 0.09, 0.10), 0.5, 0.0, 1.0, 0.0),
    "TEJA": ((0.66, 0.36, 0.24), 0.8, 0.0, 1.0, 0.0),
    "PIEDRA": ((0.89, 0.85, 0.77), 0.85, 0.0, 1.0, 0.0),
    "COBRE": ((0.42, 0.63, 0.56), 0.6, 0.3, 1.0, 0.0),
    "OCRE": ((0.86, 0.70, 0.50), 0.8, 0.0, 1.0, 0.0),
    "NAV": ((0.2, 0.8, 0.3), 1.0, 0.0, 1.0, 0.0),
}
#: RÓTULO_1, RÓTULO_2… se crean a demanda con este aspecto
ROTULO = ((0.85, 0.85, 0.86), 0.4, 0.0, 1.0, 0.0)

#: Dibujos del sombreador de map3d.ts para el atributo _PAT (solo piezas de circuito)
PAT = {"liso": 0, "publico": 1, "cristal": 2, "garaje": 3, "rotulo": 4, "fachada": 5, "muro_cortina": 6,
       "celosia": 7, "cubierta": 8, "hormigon": 9, "foco": 10}

#: Prefijos de ancla válidos
ANCLAS = ("SIG", "PUERTA", "USO", "SITIO", "CAM", "COCHE")

#: Presupuestos por tipo: (triángulos, KB, triángulos de _lo)
PRESUPUESTO = {
    "modulo": (3000, 60, 600),
    "edificio": (15000, 250, 3000),
    "interior": (40000, 600, None),
    "escena": (40000, 600, None),
    "mueble": (1500, 25, None),
}

# ------------------------------------------------------------------ coordenadas


def B(p):
    """Coordenadas del juego (x, y arriba, z frente) -> Blender (x, y, z arriba)."""
    x, y, z = p
    return Vector((x, -z, y))


_contadores: dict[str, int] = {}
_transformes: list[list] = []  # pila de grupos abiertos con `en`
_detalle = [0]  # nivel de detalle de lo que se crea (atributo _LOD): 0 siempre, 1 de cerca, 2 de cerca y calidad alta


def nueva_escena():
    """Escena vacía, contadores de anclas a cero."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _contadores.clear()
    _transformes.clear()
    _detalle[:] = [0]
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    return sc


def _registra(o):
    for g in _transformes:
        g.append(o)
    return o


@contextlib.contextmanager
def en(pos=(0, 0, 0), giro=0.0):
    """Todo lo creado dentro se mueve a `pos` (juego) y gira `giro` grados alrededor del eje vertical.

    Sirve para colocar un mueble dentro de un interior con la misma función que lo crea suelto."""
    lista: list = []
    _transformes.append(lista)
    try:
        yield
    finally:
        _transformes.pop()
        # las anclas (objetos vacíos) no tienen matrix_world al día hasta que se actualiza la escena
        bpy.context.view_layer.update()
        m = Matrix.Translation(B(pos)) @ Matrix.Rotation(math.radians(giro), 4, "Z")
        for o in lista:
            if o.parent is None:
                o.matrix_world = m @ o.matrix_world


@contextlib.contextmanager
def detalle(nivel: int):
    """Lo creado dentro lleva el atributo _LOD = nivel (0 siempre, 1 solo de cerca, 2 de cerca y con calidad 2-3).

    Lo usan las piezas de circuito que entran por el propBuilder de map3d.ts, que ya sabe esconder cada nivel."""
    _detalle.append(nivel)
    try:
        yield
    finally:
        _detalle.pop()


# ------------------------------------------------------------------ materiales


def material(nombre: str):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    if nombre in MATERIALES:
        col, rough, metal, alfa, emit = MATERIALES[nombre]
    elif nombre.startswith("RÓTULO_"):
        col, rough, metal, alfa, emit = ROTULO
    else:
        raise ValueError(f"material desconocido: {nombre}")
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    lin = tuple(_srgb_a_lineal(c) for c in col)
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if alfa < 1:
        b.inputs["Alpha"].default_value = alfa
        m.surface_render_method = "BLENDED"
    if emit:
        b.inputs["Emission Color"].default_value = (*lin, 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*lin, alfa)  # para las muestras (Workbench)
    m.metallic = metal
    m.roughness = rough
    return m


def _srgb_a_lineal(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


# ------------------------------------------------------------------ formas


def _fin(o, nombre, mat, bisel, pat):
    if nombre:
        o.name = nombre
    o.data.materials.append(material(mat))
    if bisel:
        mod = o.modifiers.new("bisel", "BEVEL")
        mod.width = bisel
        mod.segments = 1
        mod.limit_method = "ANGLE"
    if pat is not None:
        a = o.data.attributes.new("_PAT", "FLOAT", "POINT")
        v = float(PAT[pat] if isinstance(pat, str) else pat)
        for d in a.data:
            d.value = v
    if _detalle[-1]:
        a = o.data.attributes.new("_LOD", "FLOAT", "POINT")
        for d in a.data:
            d.value = float(_detalle[-1])
    return _registra(o)


def caja(tam, centro=None, base=None, mat="GRIS", bisel=0.0, pat=None, nombre=None):
    """Caja de tam = (ancho x, alto y, fondo z). Se coloca por su centro o por el centro de su base."""
    sx, sy, sz = tam
    if centro is None:
        bx, by, bz = base if base is not None else (0, 0, 0)
        centro = (bx, by + sy / 2, bz)
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(centro))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _fin(o, nombre, mat, bisel, pat)


def cilindro(radio, alto, base=(0, 0, 0), mat="GRIS", lados=12, pat=None, nombre=None, tumbado=None):
    """Cilindro vertical apoyado en `base`. tumbado='x' o 'z' lo tumba a lo largo de ese eje (centro en base)."""
    bx, by, bz = base
    c = (bx, by + (0 if tumbado else alto / 2), bz)
    rot = (0, 0, 0)
    if tumbado == "x":
        rot = (0, math.pi / 2, 0)
    elif tumbado == "z":
        rot = (math.pi / 2, 0, 0)
    bpy.ops.mesh.primitive_cylinder_add(radius=radio, depth=alto, vertices=lados, location=B(c), rotation=rot)
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _fin(o, nombre, mat, 0, pat)


def cono(r_abajo, r_arriba, alto, base=(0, 0, 0), mat="GRIS", lados=12, nombre=None):
    """Tronco de cono vertical apoyado en `base` (r_arriba = 0 hace un cono)."""
    bx, by, bz = base
    bpy.ops.mesh.primitive_cone_add(radius1=r_abajo, radius2=r_arriba, depth=alto, vertices=lados,
                                    location=B((bx, by + alto / 2, bz)))
    o = bpy.context.object
    return _fin(o, nombre, mat, 0, None)


def trocea(o, paso=0.5, xs=None, ys=None, zs=None, quita_abajo=False):
    """Corta la malla con planos (coordenadas del juego) para que las sombras de contacto horneadas en los vértices
    tengan dónde pintarse: cada `paso` metros en x y z, o en las listas xs, ys y zs que se den. quita_abajo borra
    las caras que miran hacia abajo (la cara de debajo de un suelo, que no se ve)."""
    import bmesh

    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    lo = [min(v.co[k] for v in bm.verts) for k in range(3)]
    hi = [max(v.co[k] for v in bm.verts) for k in range(3)]

    def cortes(k, lista):  # k: eje de Blender
        if lista is None:
            if paso is None:
                return []
            n = int((hi[k] - lo[k]) / paso)
            lista = [lo[k] + paso * (i + 1) for i in range(n)]
        return [c for c in lista if lo[k] + 1e-3 < c < hi[k] - 1e-3]

    # juego (x, y, z) -> Blender (x, -z, y)
    planos = [(0, c) for c in cortes(0, xs)]
    planos += [(2, c) for c in cortes(2, ys)]
    planos += [(1, c) for c in cortes(1, None if zs is None else [-z for z in zs])]
    for k, c in planos:
        co = [0.0, 0.0, 0.0]
        co[k] = c
        no = [0.0, 0.0, 0.0]
        no[k] = 1.0
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
    if quita_abajo:
        bm.normal_update()
        abajo = [f for f in bm.faces if f.normal.z < -0.9]
        bmesh.ops.delete(bm, geom=abajo, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    return o


def esfera(radio, centro, mat="PLANTA", estira_y=1.0, nombre=None):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=radio, subdivisions=1, location=B(centro))
    o = bpy.context.object
    o.scale = (1, 1, estira_y)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _fin(o, nombre, mat, 0, None)


def cuad(p0, p1, p2, p3, mat="GRIS", pat=None, nombre=None):
    """Cuadrilátero (una cara) con las cuatro esquinas en coordenadas del juego, en orden."""
    import bmesh

    me = bpy.data.meshes.new(nombre or "cuad")
    bm = bmesh.new()
    vs = [bm.verts.new(B(p)) for p in (p0, p1, p2, p3)]
    bm.faces.new(vs)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre or "cuad", me)
    bpy.context.scene.collection.objects.link(o)
    return _fin(o, None, mat, 0, pat)


def viga(a, b, grosor=0.2, mat="METAL", pat=None, alto=None, nombre=None):
    """Viga de sección rectangular (grosor × alto) entre los puntos a y b (coordenadas del juego)."""
    import bmesh

    va, vb = B(a), B(b)
    d = vb - va
    L = d.length
    if L < 1e-4:
        return None
    bpy.ops.mesh.primitive_cube_add(size=1, location=(va + vb) / 2)
    o = bpy.context.object
    o.scale = (grosor, grosor if alto is None else alto, L)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _fin(o, nombre, mat, 0, pat)


#: alturas a las que se cortan las paredes troceadas (más juntas abajo, donde están las sombras de contacto)
CORTES_PARED = (0.08, 0.25, 0.5, 0.9, 1.5, 2.3, 3.2, 4.2)


def paredes(ancho, fondo, alto=3.5, grosor=0.2, puertas=(), mat="BLANCO", suelo="SUELO_CLARO", troceo=None, frente_aparte=False):
    """Suelo y cuatro paredes de una sala centrada en el origen, sin techo (cámara cenital).

    puertas: [(lado, centro, ancho)] o [(lado, centro, ancho, alto)] (2,4 m si no se dice) con lado en 'frente' (z+), 'fondo' (z-), 'izq' (x-), 'der' (x+);
    centro es la posición a lo largo de esa pared (x en frente/fondo, z en los lados).
    troceo: metros entre cortes del suelo y de las paredes, para hornear las sombras de contacto (None: sin cortar).
    frente_aparte: la pared delantera (la que queda entre la cámara y la sala) sale como una malla aparte, MURO_frente,
    para que el juego pueda ocultarla o hacerla transparente."""
    s = caja((ancho, 0.1, fondo), base=(0, -0.1, 0), mat=suelo)
    if troceo:
        trocea(s, paso=troceo, ys=[], quita_abajo=True)
    hx, hz = ancho / 2, fondo / 2
    lados = {
        "frente": ((-hx, hx), lambda a, b: ((b - a), (a + b) / 2, hz - grosor / 2, "x")),
        "fondo": ((-hx, hx), lambda a, b: ((b - a), (a + b) / 2, -hz + grosor / 2, "x")),
        "izq": ((-hz, hz), lambda a, b: ((b - a), (a + b) / 2, -hx + grosor / 2, "z")),
        "der": ((-hz, hz), lambda a, b: ((b - a), (a + b) / 2, hx - grosor / 2, "z")),
    }
    for lado, (rango, fn) in lados.items():
        huecos = sorted((p[1] - p[2] / 2, p[1] + p[2] / 2, p[3] if len(p) > 3 else 2.4) for p in puertas if p[0] == lado)
        tramos, a = [], rango[0]
        for h0, h1, _ in huecos:
            tramos.append((a, h0))
            a = h1
        tramos.append((a, rango[1]))
        for a, b in tramos:
            if b - a < 0.05:
                continue
            largo, medio, fijo, eje = fn(a, b)
            if eje == "x":
                o = caja((largo, alto, grosor), base=(medio, 0, fijo), mat=mat)
            else:
                o = caja((grosor, alto, largo), base=(fijo, 0, medio), mat=mat)
            _pared(o, lado, eje, troceo, frente_aparte)
        # dintel sobre cada puerta
        for h0, h1, hp in huecos:
            if hp >= alto - 0.05:
                continue
            largo, medio, fijo, eje = fn(h0, h1)
            if eje == "x":
                o = caja((largo, alto - hp, grosor), base=(medio, hp, fijo), mat=mat)
            else:
                o = caja((grosor, alto - hp, largo), base=(fijo, hp, medio), mat=mat)
            _pared(o, lado, eje, troceo, frente_aparte)


def _pared(o, lado, eje, troceo, frente_aparte):
    if troceo:
        if eje == "x":
            trocea(o, paso=troceo, ys=CORTES_PARED, zs=[])
        else:
            trocea(o, paso=troceo, ys=CORTES_PARED, xs=[])
    if frente_aparte and lado == "frente":
        o.name = "MURO_frente"


def ancla(prefijo: str, pos, mira=None, nombre_fijo=None):
    """Objeto vacío del contrato.

    SITIO_<acción> y COCHE se numeran solos (SITIO_sentado_1, _2…; COCHE_1, COCHE_2). El resto (SIG, PUERTA_x,
    USO_x, CAM_x) llevan el nombre tal cual y no pueden repetirse en una pieza.
    `mira` (opcional) es un punto (juego) hacia el que apunta su eje +Z (para sitios y cámaras)."""
    if prefijo.split("_")[0] not in ANCLAS:
        raise ValueError(f"prefijo de ancla desconocido: {prefijo}")
    numerar = prefijo.startswith("SITIO_") or prefijo == "COCHE"
    if nombre_fijo is not None:
        numerar = not nombre_fijo
    if numerar:
        _contadores[prefijo] = _contadores.get(prefijo, 0) + 1
        nombre = f"{prefijo}_{_contadores[prefijo]}"
    else:
        nombre = prefijo
        if bpy.data.objects.get(nombre) is not None:
            raise ValueError(f"ancla repetida en la pieza: {nombre}")
    o = bpy.data.objects.new(nombre, None)
    o.empty_display_type = "ARROWS"
    o.empty_display_size = 0.5
    bpy.context.scene.collection.objects.link(o)
    o.location = B(pos)
    if mira is not None:
        d = B(mira) - B(pos)
        d.z = 0
        if d.length > 1e-6:
            # el eje +Z del juego es el -Y de Blender: girar para que -Y apunte a d
            o.rotation_euler = (0, 0, math.atan2(d.x, -d.y))
    return _registra(o)


def nav(*rects, y=0.0):
    """Suelo transitable: rectángulos (x0, z0, x1, z1) en coordenadas del juego. No se dibuja en el juego."""
    import bmesh

    me = bpy.data.meshes.new("NAV")
    bm = bmesh.new()
    for x0, z0, x1, z1 in rects:
        vs = [bm.verts.new(B(p)) for p in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]
        bm.faces.new(vs)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("NAV", me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(material("NAV"))
    return _registra(o)


# ------------------------------------------------------------------ sombras precalculadas


def hornea_ao(muestras=24, distancia=1.5):
    """Hornea la oclusión ambiental (sombras de contacto) en el color de vértice de todas las mallas."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = muestras
    sc.render.bake.target = "VERTEX_COLORS"
    if sc.world is None:
        sc.world = bpy.data.worlds.new("mundo")
    sc.world.light_settings.distance = distancia
    mallas = [o for o in sc.objects if o.type == "MESH" and o.name != "NAV"]
    # el NAV está a ras del suelo: si cuenta como obstáculo, el suelo sale negro
    for o in sc.objects:
        if o.name == "NAV":
            o.hide_render = True
    bpy.ops.object.select_all(action="DESELECT")
    for o in mallas:
        ca = o.data.color_attributes.new("ao", "BYTE_COLOR", "CORNER")
        o.data.color_attributes.active_color = ca
        o.select_set(True)
    if not mallas:
        return
    bpy.context.view_layer.objects.active = mallas[0]
    bpy.ops.object.bake(type="AO")


# ------------------------------------------------------------------ exportación


def _une_mallas():
    """Aplica modificadores y junta todas las mallas (salvo NAV) en un único objeto con varios materiales.

    Las mallas MURO_<nombre> (la pared delantera de un interior) se juntan aparte, en un objeto con ese nombre."""
    sc = bpy.context.scene
    todas = [o for o in sc.objects if o.type == "MESH" and o.name != "NAV"]
    muros: dict[str, list] = {}
    for o in todas:
        if o.name.startswith("MURO_"):
            muros.setdefault(o.name.split(".")[0], []).append(o)
    for nombre, lista in muros.items():
        _junta(lista, nombre)
    mallas = [o for o in sc.objects if o.type == "MESH" and o.name != "NAV" and not o.name.startswith("MURO_")]
    return _junta(mallas, "pieza")


def _junta(mallas, nombre):
    if not mallas:
        return None
    dg = bpy.context.evaluated_depsgraph_get()
    for o in mallas:
        if o.modifiers:
            ev = o.evaluated_get(dg)
            me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
            o.modifiers.clear()
            o.data = me
    bpy.ops.object.select_all(action="DESELECT")
    for o in mallas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mallas[0]
    if len(mallas) > 1:
        bpy.ops.object.join()
    p = bpy.context.view_layer.objects.active
    p.name = nombre
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return p


def _lee_glb(ruta):
    with open(ruta, "rb") as f:
        b = f.read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20 : 20 + n]), len(b)


def info_glb(ruta):
    """Triángulos, materiales, nodos y caja (juego) de un .glb, sin descomprimir Draco."""
    j, peso = _lee_glb(ruta)
    acc = j.get("accessors", [])
    tris = 0
    lo, hi = [1e9] * 3, [-1e9] * 3
    for me in j.get("meshes", []):
        if me.get("name") == "NAV":
            continue
        for pr in me["primitives"]:
            if "indices" in pr:
                tris += acc[pr["indices"]]["count"] // 3
            pa = acc[pr["attributes"]["POSITION"]]
            for k in range(3):
                lo[k] = min(lo[k], pa["min"][k])
                hi[k] = max(hi[k], pa["max"][k])
    return {
        "tris": tris,
        "kb": round(peso / 1024, 1),
        "materiales": [m.get("name", "") for m in j.get("materials", [])],
        "nodos": [n.get("name", "") for n in j.get("nodes", [])],
        "caja": [lo, hi],
        "atributos": sorted({a for me in j.get("meshes", []) for pr in me["primitives"] for a in pr["attributes"]}),
    }


def exportar(grupo: str, clave: str, tipo: str, lo=False, provisional=False, enterrado=0.0, nota="", origen="", datos=None):
    """Junta, exporta a .glb (Draco con gltf-transform) y devuelve la entrada del manifiesto.

    grupo: 'kit' (circuitos) o 'paddock'. clave: 'familia/pieza'. tipo: clave de PRESUPUESTO."""
    if tipo not in PRESUPUESTO:
        raise ValueError(f"tipo desconocido: {tipo}")
    pieza = _une_mallas()
    sc = bpy.context.scene
    destino = os.path.join(ASSETS[grupo], clave + ".glb")
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    entrada = {"glb": clave + ".glb", "tipo": tipo}
    if lo and pieza is not None:
        entrada["lo"] = clave + "_lo.glb"
    with tempfile.TemporaryDirectory() as tmp:
        crudo = os.path.join(tmp, "crudo.glb")
        _exporta_gltf(crudo)
        _draco(crudo, destino)
        if lo and pieza is not None:
            # versión ligera: sin anclas ni NAV, diezmada
            for o in list(sc.objects):
                if o is not pieza:
                    bpy.data.objects.remove(o)
            dec = pieza.modifiers.new("lo", "DECIMATE")
            dec.ratio = 0.25
            crudo_lo = os.path.join(tmp, "crudo_lo.glb")
            _exporta_gltf(crudo_lo)
            _draco(crudo_lo, os.path.join(ASSETS[grupo], clave + "_lo.glb"))
    inf = info_glb(destino)
    lo_, hi_ = inf["caja"]
    entrada.update({
        "tam": [round(hi_[k] - lo_[k], 2) for k in range(3)],
        "caja": [[round(v, 2) for v in lo_], [round(v, 2) for v in hi_]],
        "tris": inf["tris"],
        "kb": inf["kb"],
        "anclas": sorted(n for n in inf["nodos"] if n.split("_")[0] in ANCLAS),
        "nav": "NAV" in inf["nodos"],
        "materiales": sorted(m for m in inf["materiales"] if m != "NAV"),
    })
    if lo and pieza is not None:
        entrada["tris_lo"] = info_glb(os.path.join(ASSETS[grupo], clave + "_lo.glb"))["tris"]
    if provisional:
        entrada["provisional"] = True
    if enterrado:
        entrada["enterrado"] = enterrado
    if nota:
        entrada["nota"] = nota
    if datos:
        entrada["datos"] = datos  # medidas de referencia u otros datos que necesita quien coloca la pieza
    if origen:
        entrada["origen"] = origen  # "pie": el origen está en el pie de un mástil, no en el centro de la planta
    entrada["_ruta"] = destino
    return entrada


def _exporta_gltf(ruta):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=ruta,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_attributes=True,
        export_vertex_color="ACTIVE",
        export_yup=True,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )


def _draco(entrada, salida):
    """Compresión Draco (y texturas a WebP si las hubiera) con gltf-transform; sin él, copia tal cual."""
    try:
        subprocess.run(GLTF_TRANSFORM + ["optimize", entrada, salida, "--compress", "draco", "--texture-compress", "webp",
                                         "--texture-size", "512", "--simplify", "false", "--join", "false",
                                         "--flatten", "false", "--instance", "false", "--palette", "false",
                                         "--prune", "false", "--weld", "false"],
                       check=True, capture_output=True, timeout=300)
    except (subprocess.CalledProcessError, FileNotFoundError, subprocess.TimeoutExpired) as e:
        msg = getattr(e, "stderr", b"") or b""
        print(f"  aviso: sin Draco ({e.__class__.__name__}) {msg.decode(errors='ignore')[-300:]}")
        shutil.copyfile(entrada, salida)


# ------------------------------------------------------------------ muestras


def muestra(entrada, grupo: str, clave: str, ancho=480, alto=300):
    """Imagen de muestra (Cycles por CPU, pocas muestras) con la misma cámara para todas las piezas: tres cuartos desde el frente."""
    sc = bpy.context.scene
    ruta = os.path.join(DOCS, grupo, clave + ".webp")
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    # quitar el NAV de la imagen y enseñar las anclas como pequeñas marcas
    for o in sc.objects:
        if o.name == "NAV":
            o.hide_render = True
    (x0, y0, z0), (x1, y1, z1) = entrada["caja"]
    # los módulos encadenables se enseñan de tres en tres, como quedan en el juego
    if "SIG" in entrada.get("anclas", []) and sc.objects.get("pieza") is not None:
        paso = (entrada.get("datos") or {}).get("L", x1 - x0)
        p0 = sc.objects["pieza"]
        for k in (1, 2):
            cp = p0.copy()
            sc.collection.objects.link(cp)
            cp.location = B((paso * k, 0, 0))
        x1 = x1 + 2 * paso
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    r = max(0.5, Vector((x1 - x0, y1 - y0, z1 - z0)).length / 2)
    d = Vector((-0.75, 0.62, 1.0)).normalized()
    cam_d = bpy.data.cameras.new("cam")
    cam_d.lens = 35
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    dist = r / math.sin(math.radians(25)) * 1.05
    cam.location = B(tuple(c + d * dist))
    mira = B(tuple(c)) - cam.location
    cam.rotation_euler = mira.to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    # Cycles por CPU (Workbench y EEVEE necesitan tarjeta gráfica): sol, cielo claro y pocas muestras con reducción de ruido
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 12
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.view_settings.view_transform = "AgX"
    if sc.world is None:
        sc.world = bpy.data.worlds.new("mundo")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.70, 0.74, 0.80, 1)
    bg.inputs["Strength"].default_value = 0.8
    sol_d = bpy.data.lights.new("sol", "SUN")
    sol_d.energy = 3.0
    sol_d.angle = 0.2
    sol = bpy.data.objects.new("sol", sol_d)
    sc.collection.objects.link(sol)
    sol.rotation_euler = (math.radians(40), 0, math.radians(-30))
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = ancho, alto
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.quality = 82
    sc.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
    return ruta


# ------------------------------------------------------------------ registro de piezas

#: (grupo, clave, tipo, función, opciones) de todas las piezas declaradas con @pieza
PIEZAS: list[tuple] = []


def pieza(grupo: str, clave: str, tipo: str, **opciones):
    """Declara una pieza: la función solo construye la geometría y las anclas (la escena ya está vacía)."""
    def deco(fn):
        PIEZAS.append((grupo, clave, tipo, fn, opciones))
        return fn
    return deco
