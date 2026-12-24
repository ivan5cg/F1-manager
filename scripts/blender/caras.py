"""Caras variadas para los personajes v2: pieles fotográficas y formas de cara de MakeHuman (CC0).

No rehace los cuerpos de personajes_v2.py: saca datos que el juego aplica sobre su `Cabeza_base` (src/paddock/carasV2.ts):

  public/assets/paddock/personajes/v2/pieles/<piel>.webp   la cabeza y el cuello de cada piel, en el mapa de MakeHuman
  public/assets/paddock/personajes/v2/formas.bin           cuánto se mueve cada punto de la cabeza en cada forma de cara
  public/assets/paddock/personajes/v2/caras.json           índice: zona del mapa, tono de cada piel y formas
  public/assets/paddock/personajes/v2/complementos.glb     un peinado, cejas, pestañas y gorra, ajustados a la cabeza en reposo

Hacen falta la extensión MPFB instalada en Blender y los paquetes CC0 de https://files.makehumancommunity.org/asset_packs/
(makehuman_system_assets, skins02 y hats01) descomprimidos en CARPETA:

    python scripts/blender/caras.py --datos CARPETA
"""
import argparse
import glob
import gzip
import importlib
import json
import os
import subprocess
import sys
import tempfile

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, "public", "assets", "paddock", "personajes", "v2")
import addon_utils  # noqa: E402

# instalada desde la web de extensiones (blender_org) o desde el .zip (user_default)
for repo in ("blender_org", "user_default"):
    if addon_utils.enable(f"bl_ext.{repo}.mpfb", default_set=True):
        mpfb = importlib.import_module(f"bl_ext.{repo}.mpfb")
        HumanService = importlib.import_module(f"bl_ext.{repo}.mpfb.services.humanservice").HumanService
        TargetService = importlib.import_module(f"bl_ext.{repo}.mpfb.services.targetservice").TargetService
        break
else:
    raise SystemExit("falta la extensión MPFB en Blender")
TARGETS = os.path.join(os.path.dirname(mpfb.__file__), "data", "targets")

#: piel del juego -> (carpeta de MakeHuman, género, origen, edad, ¿barba?)
PIELES = {
    "h_claro_1": ("young_caucasian_male", "hombre", "claro", "joven", False),
    "h_claro_2": ("young_caucasian_male2", "hombre", "claro", "joven", False),
    "h_claro_3": ("middleage_caucasian_male", "hombre", "claro", "media", False),
    "h_claro_4": ("old_caucasian_male", "hombre", "claro", "mayor", False),
    "h_barba_1": ("jartur69_middleage_slavic_male*", "hombre", "claro", "media", True),
    "h_barba_2": ("jartur69_old_slavic_male*", "hombre", "claro", "media", True),
    "h_asia_1": ("young_asian_male", "hombre", "asia", "joven", False),
    "h_asia_2": ("middleage_asian_male", "hombre", "asia", "media", False),
    "h_oscuro_1": ("young_african_male", "hombre", "oscuro", "joven", False),
    "h_oscuro_2": ("middleage_african_male", "hombre", "oscuro", "media", False),
    "m_claro_1": ("young_caucasian_female", "mujer", "claro", "joven", False),
    "m_claro_2": ("young_caucasian_female2", "mujer", "claro", "joven", False),
    "m_claro_3": ("middleage_caucasian_female", "mujer", "claro", "media", False),
    "m_asia_1": ("young_asian_female", "mujer", "asia", "joven", False),
    "m_asia_2": ("middleage_asian_female", "mujer", "asia", "media", False),
    "m_oscuro_1": ("young_african_female", "mujer", "oscuro", "joven", False),
    "m_oscuro_2": ("middleage_african_female", "mujer", "oscuro", "media", False),
}
#: formas de cara: objetivo de MakeHuman -> cuánto. «lr-» se aplica a los dos lados.
FORMAS = {
    "cuadrada": {"head/head-square": 0.7, "chin/chin-width-incr": 0.6, "chin/chin-bones-incr": 0.5, "nose/nose-scale-horiz-incr": 0.35, "eyebrows/eyebrows-trans-forward": 0.5},
    "alargada": {"head/head-rectangular": 0.6, "chin/chin-height-incr": 0.6, "nose/nose-scale-vert-incr": 0.55, "cheek/lr-cheek-volume-decr": 0.6},
    "ancha": {"head/head-round": 0.7, "head/head-fat-incr": 0.6, "cheek/lr-cheek-volume-incr": 0.5, "nose/nose-width2-incr": 0.5, "chin/chin-height-decr": 0.35},
    "afilada": {"head/head-invertedtriangular": 0.7, "head/head-fat-decr": 0.5, "cheek/lr-cheek-bones-incr": 0.8, "chin/chin-width-decr": 0.5, "nose/nose-scale-horiz-decr": 0.4},
    "aguilena": {"nose/nose-hump-incr": 0.8, "nose/nose-scale-depth-incr": 0.6, "head/head-oval": 0.5, "chin/chin-prominent-incr": 0.5, "eyebrows/eyebrows-trans-down": 0.5},
    "chata": {"nose/nose-point-up": 0.6, "nose/nose-scale-vert-decr": 0.5, "nose/nose-width1-incr": 0.4, "mouth/mouth-upperlip-volume-incr": 0.6, "mouth/mouth-lowerlip-volume-incr": 0.6, "head/head-oval": 0.4},
    "curtida": {"head/head-age-incr": 0.6, "head/head-diamond": 0.5, "cheek/lr-cheek-inner-decr": 0.6, "chin/chin-jaw-drop-incr": 0.35, "nose/nose-volume-incr": 0.5, "mouth/mouth-angles-down": 0.3},
    "fina": {"head/head-oval": 0.7, "nose/nose-volume-decr": 0.6, "nose/nose-scale-horiz-decr": 0.5, "mouth/mouth-scale-horiz-decr": 0.35, "chin/chin-triangle": 0.5, "eyebrows/eyebrows-trans-up": 0.4},
}
#: mismos valores que personajes_v2.py: las cabezas tienen que coincidir
MACRO = {"hombre": dict(gender=1.0, age=0.45, height=0.62, muscle=0.58, weight=0.45), "mujer": dict(gender=0.0, age=0.45, height=0.38, muscle=0.42, weight=0.42)}
#: zona del mapa de MakeHuman con la cabeza y el cuello, (u0, v0, u1, v1) con v hacia arriba: el cuerpo no se guarda
ZONA = (0.628, 0.145, 1.0, 0.85)
#: complementos: nombre -> (sexo, tipo, carpeta de MakeHuman, triángulos)
COMPLEMENTOS = {
    "Pelo_raya": ("hombre", "hair", "short03", 1500),
    "Gorra": ("hombre", "clothes", "toigo_maga_hat", 2400),
    "Cejas_h1": ("hombre", "eyebrows", "eyebrow001", 400), "Cejas_h2": ("hombre", "eyebrows", "eyebrow012", 400), "Cejas_h3": ("hombre", "eyebrows", "eyebrow009", 400),
    "Cejas_m1": ("mujer", "eyebrows", "eyebrow010", 400), "Cejas_m2": ("mujer", "eyebrows", "eyebrow005", 400),
    "Pestanas_h": ("hombre", "eyelashes", "eyelashes01", 400), "Pestanas_m": ("mujer", "eyelashes", "eyelashes02", 400),
}


def objetivo(clave):
    """{vértice: desplazamiento en metros, en ejes del juego (x, y arriba, z al frente)}."""
    carpeta, nombre = clave.split("/")
    out = {}
    for n in ([nombre.replace("lr-", "l-"), nombre.replace("lr-", "r-")] if nombre.startswith("lr-") else [nombre]):
        with gzip.open(os.path.join(TARGETS, carpeta, n + ".target.gz"), "rt") as f:
            for li in f:
                if li.startswith("#") or not li.strip():
                    continue
                i, x, y, z = li.split()[:4]
                out[int(i)] = out.get(int(i), np.zeros(3)) + np.array([float(x), float(y), float(z)]) * 0.1
    return out


def humano(sexo):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    macro = TargetService.get_default_macro_info_dict()
    macro.update(MACRO[sexo])
    h = HumanService.create_human(macro_detail_dict=macro)
    TargetService.bake_targets(h)
    return h


def cabeza(sexo):
    h = humano(sexo)
    cuerpo = h.vertex_groups["body"].index
    pos = np.array([(v.co.x, v.co.z, -v.co.y) for v in h.data.vertices])
    es = np.array([any(g.group == cuerpo and g.weight > 0.5 for g in v.groups) for v in h.data.vertices])
    yb = pos[es][:, 1].min()
    alto = pos[es][:, 1].max()
    sel = np.where(es & (pos[:, 1] > alto - 0.42 * alto / 1.834))[0]
    print(sexo, "alto", alto, "base", yb, "vértices", len(sel))
    return pos, sel


def complementos(datos):
    """Peinados y gorra en una sola escena, cada uno ajustado a su cuerpo; el juego los cuelga del hueso de la cabeza."""
    mallas = []
    for nombre, (sexo, tipo, carpeta, tris) in COMPLEMENTOS.items():
        h = humano(sexo)
        mh = glob.glob(os.path.join(datos, tipo, carpeta, "*.mhclo"))[0]
        o = HumanService.add_mhclo_asset(mh, h, asset_type={"hair": "Hair", "clothes": "Clothes", "eyebrows": "Eyebrows", "eyelashes": "Eyelashes"}[tipo], subdiv_levels=0, material_type="MAKESKIN")
        bpy.context.view_layer.update()
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        me = o.data
        n = sum(len(p.vertices) - 2 for p in me.polygons)
        me.name = nombre
        mat = me.materials[0]
        mat.name = f"Mat_{nombre}"
        for nd in mat.node_tree.nodes:  # cejas y pestañas se ven pequeñas
            if nd.type == "TEX_IMAGE" and nd.image and tipo.startswith("eye") and nd.image.size[0] > 256:
                nd.image.scale(256, max(1, nd.image.size[1] * 256 // nd.image.size[0]))
                nd.image.pack()
        if nombre == "Gorra":  # sin su textura: el color lo pone el equipo
            nt = mat.node_tree
            for nd in list(nt.nodes):
                if nd.type == "TEX_IMAGE":
                    nt.nodes.remove(nd)
        me.use_fake_user = mat.use_fake_user = True
        mallas.append((nombre, me, min(1, tris / n)))
        print(nombre, n, "tris")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for nombre, me, razon in mallas:
        o = bpy.data.objects.new(nombre, me)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        if razon < 1:
            d = o.modifiers.new("d", "DECIMATE")
            d.ratio = razon
            bpy.ops.object.modifier_apply(modifier=d.name)
        o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
        for vg in list(o.vertex_groups):
            o.vertex_groups.remove(vg)
    crudo = os.path.join(tempfile.mkdtemp(), "c.glb")
    kit._exporta_gltf(crudo)
    fin = os.path.join(SALIDA, "complementos.glb")
    subprocess.run(kit.GLTF_TRANSFORM + ["optimize", crudo, fin, "--compress", "draco", "--texture-compress", "webp", "--texture-size", "512", "--simplify", "false",
                                         "--join", "false", "--flatten", "false", "--instance", "false", "--palette", "false", "--weld", "true"], check=True, capture_output=True)
    print("complementos.glb", os.path.getsize(fin) // 1024, "KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", required=True)
    ap.add_argument("--px", type=int, default=416)
    a = ap.parse_args()
    os.makedirs(os.path.join(SALIDA, "pieles"), exist_ok=True)
    indice = {"formas": list(FORMAS), "cabezas": {}, "pieles": {}}
    binario = b""
    for sexo in ("hombre", "mujer"):
        pos, sel = cabeza(sexo)
        P = pos[sel]
        alto = P[:, 1].max()
        k = alto / 1.834
        # los ojos y el cráneo no se mueven: encima van los ojos, el pelo y la gorra, que son mallas aparte
        ojos = np.array([[s * 0.0315 * k, alto - 0.133 * k, 0.137 * k] for s in (-1, 1)])
        d = np.min(np.linalg.norm(P[:, None, :] - ojos[None], axis=2), axis=1) / k
        suave = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
        peso = suave(d, 0.016, 0.034) * (1 - suave(P[:, 1], alto - 0.105 * k, alto - 0.07 * k)) * suave(P[:, 1], alto - 0.34 * k, alto - 0.24 * k) * suave(P[:, 2], -0.03 * k, 0.03 * k)
        difs = []
        for nombre, receta in FORMAS.items():
            m = np.zeros_like(pos)
            for t, c in receta.items():
                for i, v in objetivo(t).items():
                    if i < len(m):
                        m[i] += v * c
            D = m[sel] * k
            # la cara no se desplaza entera: se quita el movimiento medio de alrededor de los ojos
            D = (D - D[d < 0.03].mean(axis=0)) * peso[:, None]
            difs.append(D)
            print(" ", nombre, "máx mm", round(float(np.abs(D).max()) * 1000, 1))
        usa = np.max([np.abs(D).max(axis=1) for D in difs], axis=0) > 0.0002
        esc = [float(np.abs(D).max()) for D in difs]
        indice["cabezas"][sexo] = {"puntos": int(usa.sum()), "desde": len(binario), "alto": round(float(alto), 4), "escalas": [round(e, 6) for e in esc]}
        # posiciones en décimas de milímetro y desplazamientos en 127 pasos de su escala
        binario += np.round(P[usa] * 10000).astype("<i2").tobytes() + b"".join(np.round(D[usa] / e * 127).astype("i1").tobytes() for D, e in zip(difs, esc))
        binario += b"\0" * (-len(binario) % 4)
    indice["zona"] = list(ZONA)
    for nombre, (patron, genero, origen, edad, barba) in PIELES.items():
        f = [x for x in glob.glob(os.path.join(a.datos, "skins", patron, "*")) if x.lower().endswith((".png", ".jpg")) and "normal" not in x.lower() and "spec" not in x.lower()]
        f.sort(key=lambda x: -os.path.getsize(x))
        if not f:
            print("falta", patron)
            continue
        im = Image.open(f[0]).convert("RGB")
        W, H = im.size
        im = im.crop((int(ZONA[0] * W), int((1 - ZONA[3]) * H), int(ZONA[2] * W), int((1 - ZONA[1]) * H)))
        # tono de las manos: el del cuello y la mandíbula
        m = np.asarray(im.resize((64, 128)))[52:76, 54:62].reshape(-1, 3).mean(axis=0)
        if barba:  # estas dos son más grises que el resto
            f = np.clip(np.array([207, 160, 130]) / m, 0.8, 1.6)
            im = Image.fromarray(np.clip(np.asarray(im) * f, 0, 255).astype(np.uint8))
            m = m * f
        im = im.resize((a.px, round(a.px * 1.9)), Image.LANCZOS)
        im.save(os.path.join(SALIDA, "pieles", nombre + ".webp"), quality=80, method=6)
        indice["pieles"][nombre] = {"genero": genero, "origen": origen, "edad": edad, "barba": barba, "tono": "#%02x%02x%02x" % tuple(int(v) for v in m)}
    with open(os.path.join(SALIDA, "formas.bin"), "wb") as fb:
        fb.write(binario)
    with open(os.path.join(SALIDA, "caras.json"), "w", encoding="utf-8") as fj:
        json.dump(indice, fj, ensure_ascii=False, indent=1)
    print(len(binario) // 1024, "KB de formas")
    complementos(a.datos)


if __name__ == "__main__":
    main()
