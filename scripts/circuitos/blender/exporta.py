"""Adaptador para Blender sin interfaz. Recibe matrices NumPy sin código ejecutable."""

import sys
from pathlib import Path
import bpy
import numpy as np

ruta = Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
paleta = dict(
    PISTA="45484e",
    PIT="55575b",
    HORMIGON_BOXES="beb9ac",
    GRAVA="dcbc89",
    ASFALTO_ESC="62676b",
    ASFALTO_PINTADO="248666",
    HIERBA="789453",
    MURO="ccc9c3",
    ARMCO="969ea4",
    TECPRO="cc3930",
    NEUMATICOS="22232a",
    VALLA="a2aab4",
    PUBLICIDAD="105483",
    GRADA="928e85",
    PUBLICO="a63533",
    CRISTAL="294454",
    LUZ="fff4bb",
    EQUIPO="cb3121",
    EQUIPO_2="212530",
    HORMIGON_EDIF="dad5cb",
    METAL="89939b",
)


def material(nombre):
    if nombre in bpy.data.materials:
        return bpy.data.materials[nombre]
    mat = bpy.data.materials.new(nombre)
    mat.use_nodes = True
    rgb = bytes.fromhex(paleta.get(nombre[4:], "ffffff"))
    mat.diffuse_color = [*(pow(v / 255, 2.2) for v in rgb), 1]
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = 0.84
    if nombre == "MAT_VALLA":
        bsdf.inputs["Alpha"].default_value = 0.22
    return mat


with np.load(ruta / "mallas.npz") as archivo:
    for nombre in sorted(set(k.split(":")[0] for k in archivo.files)):
        mesh = bpy.data.meshes.new(nombre)
        obj = bpy.data.objects.new(nombre, mesh)
        bpy.context.collection.objects.link(obj)
        partes, indices = [], []
        for clave in archivo.files:
            nodo, mat = clave.split(":")
            if nodo == nombre:
                partes.append(archivo[clave])
                indices.extend([len(mesh.materials)] * (len(partes[-1]) // 3))
                mesh.materials.append(material(mat))
        datos = np.concatenate(partes)
        # Z arriba en Blender, (x, h, -gy) después de export_yup.
        suave = nombre.startswith(("TERRENO_CERCANO", "ESCAPATORIAS_", "BOSQUE_"))
        puntos = datos
        esquinas = np.arange(len(datos))
        if suave:
            # Blender promedia normales entre caras que comparten vértices.
            # Las UV siguen por esquina y el color se almacena por vértice.
            _, primeros, esquinas = np.unique(
                datos[:, :3], axis=0, return_index=True, return_inverse=True
            )
            puntos = datos[primeros]
        mesh.from_pydata(puntos[:, :3].tolist(), [], esquinas.reshape(-1, 3).tolist())
        if suave:
            mesh.polygons.foreach_set("use_smooth", np.ones(len(indices), dtype=bool))
        mesh.polygons.foreach_set("material_index", np.array(indices, dtype=np.int32))
        uv = mesh.uv_layers.new(name="UVMap")
        datos[:, 4] = 1 - datos[:, 4]
        uv.data.foreach_set("uv", datos[:, 3:5].flatten())
        if nombre in ("PISTA", "PITLANE", "BOXES_EXPLANADA", "PIANOS"):
            mesh.polygons.foreach_set("use_smooth", np.ones(len(indices), dtype=bool))
            mesh.normals_split_custom_set_from_vertices(datos[:, 5:8].tolist())
        if nombre.startswith(("TERRENO", "BOSQUE", "PIANOS")):
            color = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
            color.data.foreach_set(
                "color", np.c_[puntos[:, 8:], np.ones(len(puntos), np.float32)].flatten()
            )
        mesh.update()

bpy.ops.export_scene.gltf(
    filepath=str(ruta / "crudo.glb"),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_animations=False,
    export_cameras=False,
    export_lights=False,
    export_extras=False,
)
