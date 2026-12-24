"""Peinados de los personajes v2, mechón a mechón: tiras con mechones que nacen en el cuero cabelludo y se peinan sobre el cráneo.

    python scripts/blender/pelo.py --datos CARPETA      (los mismos datos y extensión que caras.py)

Escribe en public/assets/paddock/personajes/v2/:
  pelo.glb     cada peinado (Pelo_x) y su versión ligera (Pelo_x_lo), en coordenadas del cuerpo en reposo. COLOR_0 lleva la
               sombra de la raíz y las normales son las del cráneo, para que la luz resbale como en una melena y no en láminas
  cuero.webp   dónde nace el pelo, en la zona de la cabeza del mapa de MakeHuman (caras.py): pinta la sombra de la raíz
"""
import argparse
import glob
import math
import os
import subprocess
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import caras  # noqa: E402
import kit  # noqa: E402

RNG = np.random.default_rng(11)
suave = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))


def cuero(datos):
    """Máscara 0-1 del cuero cabelludo: la mancha de pelo rapado de la piel más contrastada, sin cejas ni labios."""
    f = max(glob.glob(os.path.join(datos, "skins", "young_african_male", "*.png")), key=os.path.getsize)
    im = Image.open(f).convert("RGB")
    W, H = im.size
    z = caras.ZONA
    im = im.crop((int(z[0] * W), int((1 - z[3]) * H), int(z[2] * W), int((1 - z[1]) * H))).resize((416, 790), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32).mean(axis=2)
    m = Image.fromarray((np.clip((44 - a) / 22, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    # solo la mancha grande: se rellena desde el centro de cada mitad del cráneo
    dura = m.point(lambda v: 255 if v > 105 else 0).convert("L")
    for s in ((110, 190), (110, 600)):
        ImageDraw.floodfill(dura, s, 128)
    # la de esa piel queda muy atrás: se adelanta algo más de un centímetro, con el borde difuminado
    b = Image.fromarray(((np.asarray(dura) == 128) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(29)).filter(ImageFilter.GaussianBlur(8))
    return b
    return Image.fromarray(np.minimum(np.asarray(m.filter(ImageFilter.GaussianBlur(4))).astype(int) + 60, np.asarray(b)).clip(0, 255).astype(np.uint8))


def atlas(px=368):
    """Cuatro columnas de mechones: finos y separados en la punta, tupidos en la raíz (abajo)."""
    e = 3
    im = Image.new("LA", (px * e, px * e), (150, 0))
    d = ImageDraw.Draw(im)
    ancho = px * e / 4
    for c in range(4):
        n = (74, 58, 44, 66)[c]
        for i in range(n):
            u0, u1 = RNG.uniform(0.10, 0.90), 0
            u1 = 0.5 + (u0 - 0.5) * RNG.uniform(0.35, 1.05) + RNG.normal(0, 0.03)
            largo, nace = RNG.uniform(0.66, 0.98), RNG.uniform(0.0, 0.13)  # no nacen todos a la misma altura
            onda, fase = RNG.uniform(0, 0.022), RNG.uniform(0, 6.28)
            gris = int(np.clip(RNG.normal(178, 24), 115, 245))
            grueso = RNG.uniform(1.5, 3.4) * e / 2 * px / 512
            p = [(c * ancho + ancho * (u0 + (u1 - u0) * t + onda * math.sin(fase + 7 * t)), px * e * (1 - nace - t * (largo - nace))) for t in np.linspace(0, 1, 26)]
            for k in range(25):
                t = k / 25
                d.line([p[k], p[k + 1]], fill=(gris, 255), width=max(1, int(grueso * (1 - t ** 2.2) * min(1, 0.35 + t * 6) + 0.8)))
    im = im.resize((px, px), Image.LANCZOS)
    a = np.asarray(im).copy()
    a[:12, :, 1] = 0  # las puntas no tocan el borde
    # el color se extiende fuera de los mechones para que no haya halo al reducir
    lum = Image.fromarray(a[..., 0]).filter(ImageFilter.GaussianBlur(3))
    base = np.where(a[..., 1] > 40, a[..., 0], np.asarray(lum))
    return Image.fromarray(np.dstack([base, base, base, a[..., 1]]).astype(np.uint8), "RGBA")


class Cabeza:
    def __init__(self, sexo, mascara):
        h = caras.humano(sexo)
        cuerpo = h.vertex_groups["body"].index
        es = [any(g.group == cuerpo and g.weight > 0.5 for g in v.groups) for v in h.data.vertices]
        P = [Vector((v.co.x, v.co.z, -v.co.y)) for v in h.data.vertices]
        self.alto = max(p.y for p, e in zip(P, es) if e)
        self.k = self.alto / 1.8163
        k, z = self.k, caras.ZONA
        M = np.asarray(mascara).astype(np.float32) / 255
        uv = h.data.uv_layers.active.data
        tris, pesos, self.puntos = [], [], []
        for f in h.data.polygons:
            v = list(f.vertices)
            if not all(es[i] for i in v) or min(P[i].y for i in v) < self.alto - 0.36 * k:
                continue
            u = [uv[li].uv for li in f.loop_indices]
            q = []
            for a in u:
                x, y = (a[0] - z[0]) / (z[2] - z[0]), 1 - (a[1] - z[1]) / (z[3] - z[1])
                q.append(float(M[min(789, max(0, int(y * 790))), min(415, max(0, int(x * 416)))]) if 0 <= x < 1 and 0 <= y < 1 else 0.0)
            m = sum((P[i] for i in v), Vector()) / len(v)
            if abs(m.x) > 0.0735 * k and self.alto - 0.185 * k < m.y < self.alto - 0.095 * k:  # orejas
                q = [0.0] * len(q)
            for a, b, c in ((0, 1, 2), (0, 2, 3)) if len(v) == 4 else ((0, 1, 2),):
                t = (P[v[a]], P[v[b]], P[v[c]])
                tris.append(t)
                pesos.append((q[a], q[b], q[c]))
        # el interior de la boca y las orejas no cuentan como cráneo
        self.arbol = BVHTree.FromPolygons([p for t in tris for p in t], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(tris))])
        self.tris, self.pesos = tris, pesos
        self.centro = Vector((0, self.alto - 0.098 * k, 0.040 * k))
        self.area = [((t[1] - t[0]).cross(t[2] - t[0])).length / 2 * (max(p) > 0.3) for t, p in zip(tris, pesos)]

    def normal(self, p):
        """Hacia fuera del cráneo, más suave que la malla."""
        return ((p - self.centro) * 1.0).normalized()

    def raices(self, n, umbral=0.45):
        w = np.array(self.area)
        out, celda, usadas = [], 0, {}
        paso = math.sqrt(w.sum() / n) * 0.72
        for i in RNG.choice(len(w), size=n * 14, p=w / w.sum()):
            a, b = sorted(RNG.uniform(0, 1, 2))
            t, q = self.tris[i], self.pesos[i]
            m = q[0] * a + q[1] * (b - a) + q[2] * (1 - b)
            if m < umbral:
                continue
            p = t[0] * a + t[1] * (b - a) + t[2] * (1 - b)
            c = (int(p.x // paso), int(p.y // paso), int(p.z // paso))
            if any(((usadas[d] - p).length < paso) for d in ((c[0] + i, c[1] + j, c[2] + k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)) if d in usadas):
                continue
            usadas[c] = p
            out.append((p, m))
            if len(out) >= n:
                break
        return out


def peina(cab, estilo, n, ancho, segs):
    """Lista de tiras: (puntos, lados, normales, sombra, columna)."""
    tiras = []
    k = cab.k
    for p, m in cab.raices(n):
        n0 = cab.normal(p)
        arriba = n0.y  # 1 en la coronilla, 0 en la sien
        rel = (p - cab.centro) / k
        e = estilo(rel, n0, arriba)
        if not e:
            continue
        largo, alza, hacia, cae, ondula, riza = e
        largo *= k * RNG.uniform(0.82, 1.15) * (0.55 + 0.45 * suave(m, 0.45, 0.95))
        ruido = Vector(RNG.normal(0, 0.16, 3))
        q, pts, lados, nor = p - n0 * 0.0015, [], [], []
        fase = RNG.uniform(0, 6.28)
        d = (n0 * alza + hacia(rel) + ruido).normalized()
        for s in range(segs + 1):
            t = s / segs
            cerca = cab.arbol.find_nearest(q)
            nn = cab.normal(q)
            pts.append(q.copy())
            lado = d.cross(nn)
            lado = lado.normalized() if lado.length > 1e-4 else Vector((1, 0, 0))
            lados.append(lado)
            nor.append((nn + d * 0.12).normalized())
            tang = hacia((q - cab.centro) / k)
            tang = tang - nn * tang.dot(nn)
            d = (d * 0.55 + nn * alza * (1 - t) * 0.5 + tang * 0.62 + Vector((0, -cae * (0.4 + t), 0)) + ruido * 0.25).normalized()
            if ondula:
                d = (d + lado * ondula * math.sin(fase + t * 7)).normalized()
            if riza:
                g = fase + t * 11
                d = (d + lado * riza * math.cos(g) + nn * riza * math.sin(g)).normalized()
            q = q + d * (largo / segs)
            # el pelo se apoya en el cráneo, no lo atraviesa
            minimo = (0.0035 + 0.0075 * alza * (1 - 0.5 * t)) * k
            c, cn, _, dist = cab.arbol.find_nearest(q)
            if c is not None and (q - c).dot(cn) < minimo and dist < 0.03:
                q = c + cn * minimo
        w = ancho * k * RNG.uniform(0.75, 1.2) * (0.6 + 0.4 * suave(largo / k, 0.012, 0.045))
        tiras.append((pts, [v * w / 2 for v in lados], nor, RNG.uniform(0.82, 1.0), int(RNG.integers(0, 4))))
    return tiras


V = lambda x, y, z: Vector((x, y, z))


def lados_cortos(largo_arriba, largo_lado, arriba, a=0.12, b=0.62):
    return largo_lado + (largo_arriba - largo_lado) * suave(arriba, a, b)


def e_corto(r, n, up):  # corto y hacia delante, con textura
    delante = suave(r.z, 0.02, 0.09)
    return lados_cortos(0.030, 0.012, up), 0.36, lambda q: V(q.x * 1.5, -0.25, 0.75), 0.10, 0.0, 0.05


def e_ondas(r, n, up):  # tupé suave: el frente sube y se va hacia atrás y a un lado
    delante = suave(r.z, 0.045, 0.10) * suave(up, 0.25, 0.6)
    return lados_cortos(0.058 + 0.016 * delante, 0.016, up, 0.2, 0.7), 0.24 + 0.50 * delante, lambda q: V(0.55 + q.x * 2.5, -0.05, -0.8), 0.17, 0.12, 0.0


def e_rizos(r, n, up):
    return lados_cortos(0.060, 0.020, up, 0.1, 0.6), 0.62, lambda q: V(q.x * 4, -0.1, q.z * 2 + 0.35), 0.24, 0.0, 0.95


def e_raya(r, n, up):  # raya a la izquierda y peinado hacia el otro lado
    s = -1 if r.x > 0.034 else 1
    if abs(r.x - 0.034) < 0.009 and up > 0.4:  # sobre la propia raya, hacia atrás: tapa el cuero
        return 0.045, 0.10, lambda q: V(0.1 * -s, -0.05, -1), 0.05, 0.0, 0.0
    return lados_cortos(0.068, 0.020, up, 0.15, 0.6), 0.22 + 0.2 * suave(r.z, 0.04, 0.1), lambda q: V(-1.0 if s > 0 else 0.9, -0.15, -0.28), 0.16, 0.03, 0.0


def e_melena(r, n, up):  # largo hacia atrás, por detrás de las orejas
    return 0.080 + 0.025 * suave(-r.z, -0.02, 0.09) - 0.035 * suave(-r.y, 0.03, 0.08), 0.16 + 0.22 * suave(r.z, 0.05, 0.1), lambda q: V(q.x * 1.4, -0.25 - 1.5 * suave(-q.z, 0.0, 0.07), -0.8 * (1 - 0.95 * suave(-q.z, 0.02, 0.085))), 0.26, 0.10, 0.0


def e_recogido(r, n, up):  # tirante hacia el moño
    return 0.105, 0.02, lambda q: (V(0, 0.040, -0.118) - q).normalized() * 1.6, 0.0, 0.0, 0.0


def mono(cab, n, ancho):
    """Moño: tiras que se enrollan en una bola detrás de la cabeza."""
    tiras, k = [], cab.k
    c = cab.centro + V(0, 0.040, -0.128) * k
    R = 0.034 * k
    for i in range(n):
        eje = Vector(RNG.normal(0, 1, 3) + np.array([0, 0, 2.2])).normalized()
        u = eje.orthogonal().normalized()
        v = eje.cross(u)
        a0, r = RNG.uniform(0, 6.28), R * RNG.uniform(0.86, 1.06)
        h = RNG.uniform(-0.75, 0.75)
        pts, lad, nor = [], [], []
        for s in range(7):
            a = a0 + s * 0.42
            dn = (u * math.cos(a) + v * math.sin(a)) * math.sqrt(1 - h * h) + eje * h
            pts.append(c + dn * r)
            nor.append(dn.normalized())
            lad.append(eje * ancho * k / 2)
        tiras.append((pts, lad, nor, RNG.uniform(0.8, 1), int(RNG.integers(0, 4))))
    return tiras


def malla_tiras(nombre, tiras):
    v, c, uv, col, nor = [], [], [], [], []
    for pts, lad, ns, sombra, columna in tiras:
        b, m = len(v), len(pts) - 1
        for s, (p, l, n) in enumerate(zip(pts, lad, ns)):
            t = s / m
            f = 1 - 0.35 * t
            for g in (-1, 1):
                v.append(kit.B(p + l * g * f))
                uv.append(((columna + (0.03 if g < 0 else 0.97)) / 4, 0.01 + 0.98 * t))
                col.append(sombra * (0.68 + 0.32 * suave(t, 0, 0.5)))
                nor.append(kit.B((n + l.normalized() * g * 0.22).normalized()))
        for s in range(m):
            i = b + 2 * s
            c.append((i, i + 1, i + 3, i + 2))
    return pon_malla(nombre, v, c, uv, col, nor)


def pon_malla(nombre, v, c, uv, col, nor):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(v, [], c)
    capa = me.uv_layers.new(name="UVMap").data
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for i, x in enumerate(col):
        ca.data[i].color = (x, x, x, 1)
    for li in me.loops:
        capa[li.index].uv = uv[li.vertex_index]
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices(nor)
    me.materials.append(bpy.data.materials["Mat_Pelo_tiras"])
    me.use_fake_user = True
    return me


def trenzas(nombre, cab, filas, lados):
    """Trenzas pegadas de la frente a la nuca, con las puntas sueltas."""
    v, c, uv, col, nor = [], [], [], [], []
    k = cab.k
    for i in range(filas):
        x = (i / (filas - 1) - 0.5) * 2
        pts = []
        for j in range(44):
            a = math.radians(38 + j * 4.1)  # de la frente, por la coronilla, a la nuca
            d = V(math.sin(x * 1.12), math.sin(a) * math.cos(x * 1.0), math.cos(a) * math.cos(x * 0.9)).normalized()
            hit = cab.arbol.ray_cast(cab.centro + d * 0.3 * k, -d)
            if hit[0] is None or (hit[0].y < cab.alto - 0.165 * k):
                break
            if j and (hit[0] - pts[-1][0]).length > 0.03:
                break
            pts.append((hit[0] + d * 0.0025 * k, d))
        if len(pts) < 6:
            continue
        for s in range(5):  # la punta cuelga
            p, d = pts[-1]
            pts.append((p + V(0, -0.0085, -0.002) * k, d))
        b = len(v)
        for j, (p, d) in enumerate(pts):
            sig, ant = pts[min(j + 1, len(pts) - 1)][0], pts[max(j - 1, 0)][0]
            t = (sig - ant).normalized()
            l = t.cross(d).normalized()
            r = (0.0062 + 0.0016 * math.sin(j * 2.1)) * k * (1 if j < len(pts) - 2 else 0.6)
            for g in range(lados):
                a = 2 * math.pi * g / lados
                o = l * math.cos(a) + d * math.sin(a) * 0.8
                v.append(kit.B(p + o * r))
                nor.append(kit.B(o.normalized()))
                uv.append(((0.06 + 0.16 * g / lados), 0.05 + 0.10 * (j % 2)))
                col.append(0.55 + 0.45 * suave(math.sin(a) + 0.5 * math.sin(j * 2.1), -0.6, 1))
        for j in range(len(pts) - 1):
            for g in range(lados):
                a, e = b + j * lados + g, b + j * lados + (g + 1) % lados
                c.append((a, e, e + lados, a + lados))
    return pon_malla(nombre, v, c, uv, col, nor)


#: nombre: (sexo, estilo, tiras, ancho en m, segmentos)
PEINADOS = {
    "Pelo_corto": ("hombre", e_corto, 420, 0.017, 3), "Pelo_ondas": ("hombre", e_ondas, 390, 0.018, 5), "Pelo_rizos": ("hombre", e_rizos, 380, 0.018, 5),
    "Pelo_raya": ("hombre", e_raya, 390, 0.019, 5), "Pelo_melena": ("hombre", e_melena, 370, 0.021, 5), "Pelo_recogido": ("mujer", e_recogido, 350, 0.024, 4),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", required=True)
    a = ap.parse_args()
    mascara = cuero(a.datos)
    mascara.save(os.path.join(caras.SALIDA, "cuero.webp"), quality=70)
    tmp = tempfile.mkdtemp()
    ruta = os.path.join(tmp, "mechones.png")
    atlas().save(ruta)
    mat = bpy.data.materials.new("Mat_Pelo_tiras")
    mat.use_nodes = True
    mat.use_fake_user = True
    nt, bs = mat.node_tree, mat.node_tree.nodes["Principled BSDF"]
    im = nt.nodes.new("ShaderNodeTexImage")
    im.image = bpy.data.images.load(ruta)
    nt.links.new(im.outputs[0], bs.inputs["Base Color"])
    nt.links.new(im.outputs[1], bs.inputs["Alpha"])
    mallas = []
    for sexo in ("hombre", "mujer"):
        cab = Cabeza(sexo, mascara)
        for nombre, (sx, estilo, n, ancho, segs) in PEINADOS.items():
            if sx != sexo:
                continue
            tiras = peina(cab, estilo, n, ancho, segs) + (mono(cab, 60, 0.02) if nombre == "Pelo_recogido" else [])
            ligero = peina(cab, estilo, 130, ancho * 1.9, max(2, segs - 2)) + (mono(cab, 18, 0.034) if nombre == "Pelo_recogido" else [])
            mallas += [malla_tiras(nombre, tiras), malla_tiras(nombre + "_lo", ligero)]
        if sexo == "hombre":
            mallas += [trenzas("Pelo_trenzas", cab, 11, 5), trenzas("Pelo_trenzas_lo", cab, 9, 3)]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for me in mallas:
        print(me.name, len(me.polygons) * 2, "tris")
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(me.name, me))
    crudo, fin = os.path.join(tmp, "p.glb"), os.path.join(caras.SALIDA, "pelo.glb")
    kit._exporta_gltf(crudo)
    subprocess.run(kit.GLTF_TRANSFORM + ["optimize", crudo, fin, "--compress", "draco", "--texture-compress", "webp", "--texture-size", "512", "--simplify", "false",
                                         "--join", "false", "--flatten", "false", "--instance", "false", "--palette", "false", "--weld", "false"], check=True, capture_output=True)
    print("pelo.glb", os.path.getsize(fin) // 1024, "KB")


if __name__ == "__main__":
    main()
