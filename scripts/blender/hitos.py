"""Monumentos de los circuitos rehechos en Blender (bloque 6 de PLAN-BLENDER.md).

Cada monumento es una pieza `kit/hitos/<circuito>_<id>` a escala real, con el origen en el centro de la base
(y = 0) y el frente (+z) hacia la pista. `datos.alto` es su altura total: el juego la escala a la del monumento en
src/ui/landmarks.ts. ACENTO es el color de acento de ese monumento (también en landmarks.ts). Son versiones
estilizadas, sin rótulos ni logos.

La Esfera de Las Vegas va en dos piezas: la estructura y la pantalla (`..._pantalla`), que el juego pinta con un
sombreador animado.
"""
import math

from kit import caja, cilindro, cono, cuad, esfera, viga, detalle, pieza


def _h(c, i, alto, **op):
    """Declara un monumento: clave hitos/<c>_<i> y su altura."""
    return pieza("kit", f"hitos/{c}_{i}", "edificio", datos={"alto": alto, "circuito": c, "hito": i}, **op)


def _ventanas(x0, x1, y0, y1, z, paso=3.5, alto=1.8, ancho=1.2, mat="CRISTAL"):
    """Huecos en una fachada (plano z): columnas cada `paso` m y filas cada 4,2 m entre y0 e y1."""
    nx = max(1, int((x1 - x0) / paso))
    ny = max(1, round((y1 - y0) / 4.2))
    for i in range(nx):
        x = x0 + (i + 0.5) * (x1 - x0) / nx
        for j in range(ny):
            caja((ancho, alto, 0.12), base=(x, y0 + j * (y1 - y0) / ny, z + 0.04), mat=mat)


def _elipse(a, b, n, a0=0.0, a1=2 * math.pi):
    return [(a * math.cos(a0 + (a1 - a0) * k / n), b * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


def _anillo(a, b, y0, y1, n=32, mat="HORMIGON", a0=0.0, a1=2 * math.pi, pat=None):
    """Pared en elipse (de a0 a a1) entre las alturas y0 e y1."""
    pts = _elipse(a, b, n, a0, a1)
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        cuad((xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za), mat=mat, pat=pat)


def _graderio(a0, b0, a1, b1, y0, y1, n=32, mat="ACENTO", t0=0.0, t1=2 * math.pi):
    """Graderío entre la elipse de dentro (a0, b0, a la altura y0) y la de fuera (a1, b1, a y1)."""
    pi, po = _elipse(a0, b0, n, t0, t1), _elipse(a1, b1, n, t0, t1)
    for k in range(n):
        cuad((pi[k][0], y0, pi[k][1]), (pi[k + 1][0], y0, pi[k + 1][1]), (po[k + 1][0], y1, po[k + 1][1]), (po[k][0], y1, po[k][1]), mat=mat)


# =====================================================================================================
# Mónaco
# =====================================================================================================


def _arco(x, y, z, ancho, alto, mat="CRISTAL", marco="PIEDRA"):
    """Ventana o puerta con arco de medio punto en una fachada (plano z): hueco, arco y moldura."""
    caja((ancho, alto - ancho / 2, 0.15), base=(x, y, z), mat=mat)
    cilindro(ancho / 2, 0.15, base=(x, y + alto - ancho / 2, z), mat=mat, lados=10, tumbado="z")
    with detalle(2):
        cilindro(ancho / 2 + 0.25, 0.1, base=(x, y + alto - ancho / 2, z - 0.06), mat=marco, lados=10, tumbado="z")


def _torre_casino(x, z, H):
    """Torre de la esquina del Casino: cuerpo con almohadillado, ventanas en arco, cornisa con balaustrada, ático
    con óculos, cúpula cuadrada de cobre, linterna y remate dorado; estatuas en las esquinas del ático."""
    caja((11, H, 11), base=(x, 0.5, z), mat="PIEDRA", pat="hormigon")
    caja((11.6, 2.2, 11.6), base=(x, 0.5, z), mat="PIEDRA")  # zócalo almohadillado
    for y, h in ((3.2, 5.0), (10.5, 5.5)):
        _arco(x, y, z + 5.55, 3.2, h)
    caja((12.4, 1.0, 12.4), base=(x, H + 0.5, z), mat="PIEDRA")  # cornisa
    caja((12.0, 1.0, 12.0), base=(x, H + 1.5, z), mat="PIEDRA")  # balaustrada
    caja((9.0, 3.5, 9.0), base=(x, H + 2.5, z), mat="PIEDRA")  # ático
    cilindro(1.2, 0.2, base=(x, H + 4.2, z + 4.5), mat="CRISTAL", lados=10, tumbado="z")  # óculo
    cono(6.3, 2.2, 6.0, base=(x, H + 6.0, z), mat="COBRE", lados=4)
    # linterna con columnillas y cupulín
    caja((3.0, 2.6, 3.0), base=(x, H + 12.0, z), mat="PIEDRA")
    cono(2.2, 0.4, 2.6, base=(x, H + 14.6, z), mat="COBRE", lados=4)
    viga((x, H + 17.2, z), (x, H + 19.0, z), 0.2, mat="ORO")
    with detalle(1):
        for dx in (-5.2, 5.2):
            for dz in (-5.2, 5.2):
                caja((0.9, 2.2, 0.9), base=(x + dx, H + 2.5, z + dz), mat="PIEDRA")  # estatuas de las esquinas
        for dx in (-5.3, 5.3):  # pilastras
            caja((0.8, H - 2, 0.4), base=(x + dx, 2.7, z + 5.6), mat="PIEDRA")


@_h("monaco", "casino_montecarlo", 39.5, enterrado=1.0)
def casino():
    """Casino de Montecarlo, la fachada de la plaza: las dos torres cuadradas de las esquinas con sus cúpulas de
    cobre y linterna, el pabellón central con los tres grandes arcos, la marquesina de la entrada y el reloj entre dos
    figuras bajo el frontón curvo, las cubiertas abuhardilladas de cobre con buhardillas, y delante el jardín ovalado
    con la fuente y las palmeras."""
    W, D, H = 62.0, 34.0, 15.0
    zf = D / 2
    caja((W + 10, 1.5, D + 12), base=(0, -1.0, 2), mat="PIEDRA")  # terraza
    caja((W - 20, H, D), base=(0, 0.5, 0), mat="PIEDRA", pat="hormigon")  # cuerpo entre las torres
    for x in (-W / 2 + 5.5, W / 2 - 5.5):
        _torre_casino(x, zf - 5.5, 20.0)
        caja((11, H, D - 11), base=(x, 0.5, -5.5), mat="PIEDRA", pat="hormigon")  # alas detrás de las torres
    # alas entre torres y pabellón: dos pisos de ventanas en arco entre pilastras
    for x0, x1 in ((-W / 2 + 11, -11.0), (11.0, W / 2 - 11)):
        n = 3
        for i in range(n):
            x = x0 + (i + 0.5) * (x1 - x0) / n
            _arco(x, 2.0, zf + 0.05, 2.6, 4.5)
            _arco(x, 8.0, zf + 0.05, 2.4, 4.8)
            with detalle(1):
                for dx in (-2.4, 2.4):
                    caja((0.6, H - 1.5, 0.35), base=(x + dx, 1.0, zf + 0.15), mat="PIEDRA")
    caja((W - 20, 1.2, D + 0.8), base=(0, H + 0.5, 0), mat="PIEDRA")  # cornisa
    caja((W - 21, 0.9, 0.6), base=(0, H + 1.7, zf + 0.1), mat="PIEDRA")  # balaustrada
    # cubierta abuhardillada de cobre con buhardillas
    cuad((-W / 2 + 11, H + 1.7, zf - 0.5), (W / 2 - 11, H + 1.7, zf - 0.5), (W / 2 - 13, H + 7.0, zf - 6), (-W / 2 + 13, H + 7.0, zf - 6), mat="COBRE")
    caja((W - 26, 0.4, D - 12), base=(0, H + 6.8, -5), mat="COBRE")
    caja((W - 22, 5.3, D - 6), base=(0, H + 1.7, -4), mat="COBRE")
    for x in (-15, -9, 9, 15):
        caja((2.4, 2.6, 2.0), base=(x, H + 3.2, zf - 2.8), mat="PIEDRA")  # buhardillas
        cono(1.8, 0.2, 1.4, base=(x, H + 5.8, zf - 2.8), mat="COBRE", lados=4)
        caja((1.4, 1.6, 0.1), base=(x, H + 3.6, zf - 1.75), mat="CRISTAL")
    # pabellón central adelantado
    zc = zf + 3.0
    caja((22, 19.0, 6.0), base=(0, 0.5, zc - 3.0), mat="PIEDRA", pat="hormigon")
    for x in (-6.5, 0.0, 6.5):
        _arco(x, 1.5, zc + 0.05, 4.4, 10.5)
    for x in (-10.0, -3.2, 3.2, 10.0):  # columnas pareadas
        for dx in (-0.5, 0.5):
            cilindro(0.45, 11.5, base=(x + dx, 1.0, zc + 0.6), mat="PIEDRA", lados=8)
    caja((22.6, 1.0, 6.8), base=(0, 12.5, zc - 3.0), mat="PIEDRA")  # entablamento
    # marquesina de cristal y hierro sobre la entrada
    caja((12, 0.3, 4.0), base=(0, 4.6, zc + 2.0), mat="CRISTAL")
    for x in (-5.8, 5.8):
        viga((x, 4.6, zc + 3.9), (x, 6.0, zc + 0.1), 0.15, mat="GRIS_OSCURO")
    # ático con el reloj entre dos figuras, frontón curvo y grupo escultórico
    caja((14, 5.0, 4.0), base=(0, 13.5, zc - 2.0), mat="PIEDRA")
    cilindro(1.8, 0.3, base=(0, 15.8, zc + 0.05), mat="ORO", lados=16, tumbado="z")  # reloj
    cilindro(1.4, 0.35, base=(0, 15.8, zc + 0.1), mat="BLANCO", lados=16, tumbado="z")
    for x in (-3.6, 3.6):
        caja((3.0, 1.4, 1.6), base=(x, 14.0, zc + 0.6), mat="PIEDRA")  # figuras recostadas
        caja((1.0, 1.4, 1.0), base=(x + (0.8 if x < 0 else -0.8), 15.4, zc + 0.6), mat="PIEDRA")
    n = 10
    for i in range(n):  # frontón curvo
        t0, t1 = i / n, (i + 1) / n
        xa, xb = -7 + 14 * t0, -7 + 14 * t1
        ya, yb = 18.5 + 2.5 * math.sin(math.pi * t0), 18.5 + 2.5 * math.sin(math.pi * t1)
        cuad((xa, 18.5, zc + 0.05), (xb, 18.5, zc + 0.05), (xb, yb, zc + 0.05), (xa, ya, zc + 0.05), mat="PIEDRA")
        viga((xa, ya, zc + 0.2), (xb, yb, zc + 0.2), 0.5, mat="PIEDRA")
    caja((2.0, 2.6, 1.6), base=(0, 21.0, zc - 0.6), mat="PIEDRA")  # grupo escultórico
    cono(5.0, 1.5, 4.5, base=(0, 21.0, zc - 5.0), mat="COBRE", lados=4)  # cúpula del pabellón
    with detalle(1):
        # jardín ovalado de la plaza («el camembert») con la fuente y su espejo de agua, y palmeras
        cilindro(9.0, 0.6, base=(0, 0.5, zf + 16), mat="PLANTA", lados=24)
        cilindro(4.0, 0.7, base=(0, 0.5, zf + 16), mat="CRISTAL", lados=16)
        cilindro(0.6, 2.5, base=(0, 0.5, zf + 16), mat="PIEDRA", lados=8)
        for x, z in ((-12, 10), (12, 10), (-10, 24), (10, 24), (-20, 18), (20, 18)):
            viga((x, 0.5, zf + z), (x + 0.4, 9.0, zf + z), 0.5, mat="MADERA")
            for k in range(6):
                a = 2 * math.pi * k / 6
                viga((x + 0.4, 9.0, zf + z), (x + 0.4 + 2.6 * math.cos(a), 8.0, zf + z + 2.6 * math.sin(a)), 0.25, mat="PLANTA")
        # farolas de la plaza
        for x in (-15, 15):
            viga((x, 0.5, zf + 5), (x, 5.5, zf + 5), 0.18, mat="GRIS_OSCURO")
            caja((0.6, 0.8, 0.6), base=(x, 5.5, zf + 5), mat="LUZ", pat="foco")
    with detalle(2):
        for x in (-4, 4):
            caja((0.6, 0.8, 0.4), base=(x, 9.0, zc + 0.9), mat="LUZ", pat="foco")


@_h("monaco", "palacio_roca", 34.0, enterrado=2.0)
def palacio():
    """Palacio del Príncipe: ala larga de tres plantas de color ocre con la galería de arcos, el torreón almenado de
    la esquina, la torre del reloj con su mástil y la muralla con el bastión sobre la roca."""
    L = 90.0
    caja((L + 16, 8.0, 46), base=(0, -2.0, -4), mat="PIEDRA", pat="hormigon")  # roca y muralla
    caja((L, 14.0, 18), base=(0, 6.0, 0), mat="OCRE", pat="hormigon")
    cuad((-L / 2, 20.0, 9), (L / 2, 20.0, 9), (L / 2, 23.0, 0), (-L / 2, 23.0, 0), mat="TEJA")
    cuad((L / 2, 20.0, -9), (-L / 2, 20.0, -9), (-L / 2, 23.0, 0), (L / 2, 23.0, 0), mat="TEJA")
    # ala de atrás formando el patio
    caja((22, 14.0, 34), base=(-L / 2 + 11, 6.0, -26), mat="OCRE", pat="hormigon")
    # torreón almenado de la esquina (Torre de Santa María)
    tx = L / 2 - 4
    caja((14, 26.0, 14), base=(tx, 6.0, 2), mat="PIEDRA", pat="hormigon")
    for i in range(4):
        for s in (-1, 1):
            caja((2.0, 2.0, 1.2), base=(tx - 6 + i * 4, 32.0, 2 + s * 6.4), mat="PIEDRA")
            caja((1.2, 2.0, 2.0), base=(tx + s * 6.4, 32.0, 2 - 6 + i * 4), mat="PIEDRA")
    # torre del reloj sobre la entrada, con la bandera (ACENTO: rojo de Mónaco)
    caja((8, 27.0, 8), base=(-6, 6.0, 4), mat="OCRE", pat="hormigon")
    cono(5.8, 0.6, 4.0, base=(-6, 33.0, 4), mat="TEJA", lados=4)
    viga((-6, 37.0, 4), (-6, 44.0, 4), 0.2, mat="BLANCO")
    caja((4.2, 1.4, 0.1), base=(-3.8, 41.6, 4), mat="ACENTO")
    caja((4.2, 1.4, 0.1), base=(-3.8, 40.2, 4), mat="BLANCO")
    # galería de arcos de la planta baja hacia la plaza
    with detalle(1):
        for i in range(14):
            x = -L / 2 + 6 + i * 5.5
            caja((1.2, 5.0, 1.0), base=(x, 6.0, 9.4), mat="PIEDRA")
        caja((L, 1.2, 1.4), base=(0, 11.0, 9.4), mat="PIEDRA")
        _ventanas(-L / 2 + 4, L / 2 - 12, 12.5, 18.5, 9.0, paso=5.5, alto=2.6, ancho=1.4, mat="GRIS_OSCURO")
        # cañones de la plaza
        for x in (-20, -14, 14, 20):
            cilindro(0.5, 3.0, base=(x, 6.6, 18), mat="GRIS_OSCURO", lados=8, tumbado="z")
    with detalle(2):
        for x in range(-40, 41, 10):
            caja((0.6, 0.6, 0.6), base=(x, 6.0, 20.5), mat="LUZ", pat="foco")


# =====================================================================================================
# Singapur
# =====================================================================================================


@_h("singapur", "marina_sands", 200.0, enterrado=1.0)
def marina_sands():
    """Marina Bay Sands: tres torres de dos patas (la de delante inclinada hacia la de detrás) unidas arriba por el
    SkyPark en forma de barco, que vuela por un extremo; y el podio de las tiendas delante."""
    H = 190.0
    for k, x in enumerate((-75.0, 0.0, 75.0)):
        # pata trasera recta y pata delantera que se abre hacia abajo
        cuad((x - 18, 0, -12), (x + 18, 0, -12), (x + 18, H, -12), (x - 18, H, -12), mat="CRISTAL", pat="muro_cortina")
        cuad((x + 18, 0, -26), (x - 18, 0, -26), (x - 18, H, -26), (x + 18, H, -26), mat="CRISTAL", pat="muro_cortina")
        cuad((x - 18, 0, 22), (x + 18, 0, 22), (x + 18, H, -4), (x - 18, H, -4), mat="CRISTAL", pat="muro_cortina")
        for s in (-1, 1):
            cuad((x + s * 18, 0, -26), (x + s * 18, 0, 22), (x + s * 18, H, -4), (x + s * 18, H, -26), mat="BLANCO")
        cuad((x - 18, 0, -12), (x - 18, 0, 22), (x - 18, H, -4), (x - 18, H, -12), mat="BLANCO")
        with detalle(1):
            for y in range(20, int(H), 30):
                f = y / H
                zf = 22 - 26 * f
                caja((36.2, 0.6, 0.3), base=(x, y, zf), mat="BLANCO")
    # SkyPark: casco de barco que vuela por la derecha
    xs0, xs1, ys = -110.0, 135.0, H
    caja((xs1 - xs0, 6.0, 36), base=((xs0 + xs1) / 2, ys, -12), mat="BLANCO")
    cuad((xs1, ys, 6), (xs1 + 25, ys + 3, -12), (xs1 + 25, ys + 6, -12), (xs1, ys + 6, 6), mat="BLANCO")
    cuad((xs1, ys, -30), (xs1, ys + 6, -30), (xs1 + 25, ys + 6, -12), (xs1 + 25, ys + 3, -12), mat="BLANCO")
    caja((xs1 - xs0 - 10, 0.5, 30), base=((xs0 + xs1) / 2, ys + 6.0, -12), mat="PLANTA")
    caja((60, 0.6, 8), base=(80, ys + 6.1, -2), mat="ACENTO")  # la piscina
    # podio de las tiendas y el museo en forma de flor de loto
    caja((260, 14, 50), base=(0, 0, 50), mat="CRISTAL", pat="muro_cortina")
    caja((262, 1.2, 52), base=(0, 14, 50), mat="BLANCO")
    with detalle(1):
        for i in range(8):
            a = 2 * math.pi * i / 8
            viga((-150, 4, 60), (-150 + 14 * math.cos(a), 24, 60 + 14 * math.sin(a)), 2.0, mat="BLANCO")
        for x in range(-100, 101, 25):
            caja((3, 1.0, 1.0), base=(x, ys + 6.5, 4), mat="LUZ", pat="foco")


# =====================================================================================================
# Las Vegas
# =====================================================================================================


def _celosia_pata(a, b, ancho, mat="ACENTO", n=6):
    """Pata de celosía entre a y b (dos largueros y diagonales)."""
    ax, ay, az = a
    bx, by, bz = b
    for s in (-1, 1):
        viga((ax + s * ancho, ay, az), (bx + s * ancho * 0.4, by, bz), 0.6, mat=mat)
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        p0 = (ax + (bx - ax) * t0, ay + (by - ay) * t0, az + (bz - az) * t0)
        p1 = (ax + (bx - ax) * t1, ay + (by - ay) * t1, az + (bz - az) * t1)
        w0, w1 = ancho * (1 - 0.6 * t0), ancho * (1 - 0.6 * t1)
        viga((p0[0] - w0, p0[1], p0[2]), (p1[0] + w1, p1[1], p1[2]), 0.3, mat=mat)


@_h("lasvegas", "torre_paris", 165.0, enterrado=1.0)
def torre_paris():
    """La torre del Paris de Las Vegas: cuatro patas de celosía que se juntan en la primera plataforma, el fuste, la
    segunda plataforma con el restaurante y la aguja; abajo, el hotel con su fachada y las cubiertas de pizarra."""
    pie, p1, p2, top = 42.0, 50.0, 105.0, 165.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            _celosia_pata((sx * pie / 2, 18, sz * pie / 2), (sx * 7, p1, sz * 7), 2.6)
    # arcos entre las patas, a la altura de la primera plataforma
    for s in (-1, 1):
        for k in range(8):
            t0, t1 = k / 8, (k + 1) / 8
            y0 = p1 - 10 * math.sin(math.pi * t0)
            y1 = p1 - 10 * math.sin(math.pi * t1)
            viga((-14 + 28 * t0, y0, s * 14), (-14 + 28 * t1, y1, s * 14), 0.8, mat="ACENTO")
            viga((s * 14, y0, -14 + 28 * t0), (s * 14, y1, -14 + 28 * t1), 0.8, mat="ACENTO")
    caja((30, 3.0, 30), base=(0, p1, 0), mat="ACENTO")
    for sx in (-1, 1):
        for sz in (-1, 1):
            viga((sx * 7, p1 + 3, sz * 7), (sx * 2.5, p2, sz * 2.5), 1.2, mat="ACENTO")
    caja((14, 4.0, 14), base=(0, p2, 0), mat="ACENTO")
    for sx in (-1, 1):
        for sz in (-1, 1):
            viga((sx * 2.5, p2 + 4, sz * 2.5), (sx * 0.6, top - 12, sz * 0.6), 0.7, mat="ACENTO")
    caja((3.5, 5.0, 3.5), base=(0, top - 14, 0), mat="ACENTO")
    viga((0, top - 9, 0), (0, top, 0), 0.4, mat="ACENTO")
    with detalle(1):
        # diagonales del fuste y luces de la aguja
        for k in range(6):
            y0 = p1 + 3 + k * (p2 - p1 - 3) / 6
            y1 = y0 + (p2 - p1 - 3) / 6
            f0, f1 = 7 - 4.5 * (y0 - p1) / (p2 - p1), 7 - 4.5 * (y1 - p1) / (p2 - p1)
            for s in (-1, 1):
                viga((-f0, y0, s * f0), (f1, y1, s * f1), 0.25, mat="ACENTO")
                viga((s * f0, y0, -f0), (s * f1, y1, f1), 0.25, mat="ACENTO")
        caja((1.2, 1.2, 1.2), base=(0, top, 0), mat="LUZ", pat="foco")
        caja((15, 0.6, 15), base=(0, p2 + 4, 0), mat="LUZ", pat="foco")
    # el hotel: cuerpo bajo con fachada clásica que abraza el pie de la torre, y la torre del hotel detrás
    caja((140, 18, 70), base=(0, 0, -30), mat="PIEDRA", pat="fachada")
    caja((142, 1.5, 72), base=(0, 18, -30), mat="BLANCO")
    for x in (-60, -20, 20, 60):
        cono(9, 3, 8, base=(x, 19.5, -30), mat="GRIS_OSCURO", lados=4)
    caja((90, 95, 22), base=(0, 0, -80), mat="PIEDRA", pat="fachada")
    for y in range(24, 92, 5):  # franjas de ventanas de la torre del hotel y del cuerpo bajo
        caja((86, 1.6, 0.3), base=(0, y, -68.9), mat="GRIS_OSCURO")
    for y in (5, 11):
        caja((136, 2.2, 0.3), base=(0, y, 5.1), mat="GRIS_OSCURO")
    cuad((-45, 95, -69), (45, 95, -69), (45, 103, -80), (-45, 103, -80), mat="GRIS_OSCURO")
    cuad((45, 95, -91), (-45, 95, -91), (-45, 103, -80), (45, 103, -80), mat="GRIS_OSCURO")
    # globo aerostático decorativo delante (sin rótulo)
    with detalle(1):
        esfera(11, (52, 34, 18), mat="ACENTO", estira_y=1.15)
        cono(3, 1.5, 6, base=(52, 18.5, 18), mat="ORO", lados=8)


ER, EC = 78.0, 34.0  # radio de la pantalla y altura de su centro (queda enterrada 44 m: asoma 112 m)


@_h("lasvegas", "esfera", 112.0)
def esfera_estructura():
    """La Esfera: lo que no es pantalla. El zócalo donde apoya, el vestíbulo de cristal que la rodea al pie con su
    marquesina y la pasarela de entrada. La pantalla va aparte."""
    rb = math.sqrt(ER * ER - EC * EC)  # radio de la esfera a ras de suelo (unos 70 m)
    _anillo(rb + 2, rb + 2, 0, 3.0, n=48, mat="HORMIGON")
    _anillo(rb + 5, rb + 5, 0, 8.0, n=48, mat="CRISTAL", pat="cristal")
    pi, po = _elipse(rb + 1, rb + 1, 48), _elipse(rb + 12, rb + 12, 48)
    for k in range(48):
        cuad((po[k][0], 8.6, po[k][1]), (po[k + 1][0], 8.6, po[k + 1][1]), (pi[k + 1][0], 9.4, pi[k + 1][1]), (pi[k][0], 9.4, pi[k][1]), mat="BLANCO")
    with detalle(1):
        for k in range(24):
            a = 2 * math.pi * (k + 0.5) / 24
            caja((1.6, 0.4, 0.8), centro=((rb + 11) * math.cos(a), 8.2, (rb + 11) * math.sin(a)), mat="LUZ", pat="foco")
        caja((14, 1.2, 40), base=(0, 8.0, rb + 30), mat="BLANCO")  # pasarela hacia la pista
        for z in (rb + 16, rb + 30, rb + 44):
            caja((2.0, 8.0, 2.0), base=(0, 0, z), mat="GRIS")


@_h("lasvegas", "esfera_pantalla", 112.0, enterrado=ER - EC + 0.5)
def esfera_pantalla():
    """La pantalla de LED de la Esfera: 156 m de diámetro, con el centro a 34 m (la anima el sombreador de map3d.ts,
    que la toma por su centro: (0, 34, 0))."""
    import bpy
    from kit import B, _fin
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=28, radius=ER, location=B((0, EC, 0)))
    _fin(bpy.context.object, "pantalla", "PANTALLA", 0, None)


# =====================================================================================================
# Austin (COTA)
# =====================================================================================================


@_h("austin", "torre_cota", 77.0, enterrado=1.0)
def torre_cota():
    """Torre de observación del COTA: núcleo blanco con los ascensores, la plataforma de arriba con su vidrio y el
    «velo» de tubos rojos que baja en curva desde la plataforma hasta el suelo."""
    H = 70.0
    caja((26, 1.0, 26), base=(0, -1.0, 0), mat="HORMIGON")
    caja((5.5, H, 5.5), base=(0, 0, 0), mat="BLANCO")
    caja((5.6, H - 6, 0.2), base=(0, 3, 2.85), mat="CRISTAL", pat="cristal")
    # plataforma de observación: losa circular con vidrio y techo
    cilindro(9.0, 1.0, base=(0, H, 0), mat="BLANCO", lados=24)
    cilindro(8.6, 3.2, base=(0, H + 1.0, 0), mat="CRISTAL", lados=24, pat="cristal")
    cilindro(9.4, 0.8, base=(0, H + 4.2, 0), mat="BLANCO", lados=24)
    cilindro(1.0, 2.0, base=(0, H + 5.0, 0), mat="GRIS_OSCURO", lados=8)
    # el velo: 17 tubos que nacen del borde de la plataforma y bajan abriéndose en curva hacia el suelo
    n = 17
    for i in range(n):
        f = i / (n - 1)
        a = math.radians(-70 + 140 * f)  # de un lado al otro por detrás de la torre
        pts = []
        for k in range(9):
            t = k / 8
            r = 9.0 + 9.0 * math.sin(t * math.pi * 0.9) + 2.5 * t
            y = H - t * (H - 1)
            pts.append((r * math.sin(a), y, -r * math.cos(a)))
        for p, q in zip(pts, pts[1:]):
            viga(p, q, 0.45, mat="ACENTO")
    with detalle(1):
        # escalera de caracol junto al núcleo y aros que atan los tubos
        for k in range(1, 6):
            y = H * k / 6
            caja((7.0, 0.3, 7.0), base=(0, y, 0), mat="GRIS")
        caja((1.0, 1.0, 1.0), base=(0, H + 7.0, 0), mat="ROJO")


@_h("austin", "anfiteatro_cota", 24.0, enterrado=0.5)
def anfiteatro():
    """Anfiteatro del COTA: escenario con la gran marquesina blanca en arco sobre cerchas, y el graderío de césped
    en abanico delante del escenario (hacia +z)."""
    # escenario y caja escénica
    caja((40, 2.0, 18), base=(0, 0, -6), mat="GRIS_OSCURO")
    caja((44, 14, 6), base=(0, 0, -17), mat="BLANCO")
    # marquesina: arco de cerchas y la lona tensada
    for x in range(-24, 25, 8):
        pts = [(x, 6 + 16 * math.sin(math.pi * k / 10), -16 + 34 * k / 10) for k in range(11)]
        for p, q in zip(pts, pts[1:]):
            viga(p, q, 0.6, mat="GRIS")
    for k in range(10):
        z0, z1 = -16 + 34 * k / 10, -16 + 34 * (k + 1) / 10
        y0, y1 = 6 + 16 * math.sin(math.pi * k / 10) + 0.4, 6 + 16 * math.sin(math.pi * (k + 1) / 10) + 0.4
        cuad((-26, y0, z0), (26, y0, z0), (26, y1, z1), (-26, y1, z1), mat="LONA")
    # graderío en abanico: asientos cerca y césped detrás
    _graderio(26, 20, 60, 50, 0.5, 8.0, n=16, mat="ACENTO", t0=math.radians(15), t1=math.radians(165))
    _graderio(60, 50, 85, 72, 8.0, 12.0, n=16, mat="PLANTA", t0=math.radians(15), t1=math.radians(165))
    with detalle(1):
        for x in (-20, 20):
            caja((8, 10, 1.0), base=(x, 4, 6), mat="PANTALLA")  # pantallas a los lados
        for x in range(-20, 21, 8):
            caja((2.0, 0.8, 1.0), base=(x, 19.5, 2), mat="LUZ", pat="foco")


# =====================================================================================================
# Barcelona, Miami y México
# =====================================================================================================


@_h("barcelona", "torre_montmelo", 33.0, enterrado=1.0)
def torre_montmelo():
    """Torre de control del Circuit de Barcelona-Catalunya: fuste blanco de planta rectangular con la franja vertical
    de vidrio, tres plantas de control acristaladas arriba que vuelan hacia la pista, cubierta plana con antena y el
    edificio bajo al pie."""
    H = 22.0
    caja((30, 7.0, 14), base=(0, 0, -6), mat="BLANCO", pat="hormigon")  # edificio bajo
    caja((32, 0.6, 15), base=(0, 7.0, -6), mat="GRIS_OSCURO")
    caja((10, H, 10), base=(0, 0, 0), mat="BLANCO", pat="hormigon")
    caja((2.4, H - 4, 0.2), base=(0, 3, 5.05), mat="CRISTAL", pat="cristal")
    # plantas de control: tres losas que vuelan hacia la pista, con vidrio inclinado
    for k in range(3):
        y = H + k * 3.4
        caja((15, 0.5, 15), base=(0, y, 1.5), mat="BLANCO")
        cuad((-7, y + 0.5, 9.0), (7, y + 0.5, 9.0), (7, y + 3.4, 9.6), (-7, y + 3.4, 9.6), mat="CRISTAL", pat="cristal")
        for s in (-1, 1):
            cuad((s * 7, y + 0.5, -5), (s * 7, y + 0.5, 9.0), (s * 7, y + 3.4, 9.6), (s * 7, y + 3.4, -5), mat="CRISTAL", pat="cristal")
    caja((16, 0.8, 16), base=(0, H + 10.2, 1.5), mat="ACENTO")
    with detalle(1):
        viga((3, H + 11, -3), (3, H + 17, -3), 0.2, mat="METAL")
        caja((4, 1.5, 4), base=(-3, H + 11, -3), mat="GRIS")
        for x in (-12, -6, 6, 12):
            caja((4.0, 3.0, 0.15), base=(x, 2.0, 1.05), mat="CRISTAL", pat="cristal")


@_h("miami", "hard_rock_stadium", 70.0, enterrado=1.0)
def hard_rock():
    """Hard Rock Stadium: el cuenco de gradas (ACENTO: el turquesa de Miami) con su fachada, la cubierta en anillo
    que deja el campo al aire y los cuatro mástiles de las esquinas de los que cuelga, con sus tirantes."""
    A, Bz = 120.0, 95.0
    _anillo(A, Bz, 0, 32, n=40, mat="BLANCO", pat="hormigon")
    _graderio(62, 40, A - 4, Bz - 4, 2.0, 30.0, n=40, mat="ACENTO")
    caja((100, 0.3, 58), base=(0, 0.3, 0), mat="PLANTA")
    # cubierta en anillo
    pi, po = _elipse(A - 30, Bz - 30, 40), _elipse(A + 4, Bz + 4, 40)
    for k in range(40):
        cuad((po[k][0], 40, po[k][1]), (po[k + 1][0], 40, po[k + 1][1]), (pi[k + 1][0], 42, pi[k + 1][1]), (pi[k][0], 42, pi[k][1]), mat="BLANCO")
    # mástiles de las esquinas y tirantes hasta el borde de dentro de la cubierta
    for sx in (-1, 1):
        for sz in (-1, 1):
            top = (sx * 100, 72, sz * 76)
            viga((sx * 110, 0, sz * 84), top, 2.4, mat="BLANCO")
            a = math.atan2(sz * Bz, sx * A)
            for d in (-0.3, 0.0, 0.3):
                viga(top, ((A - 30) * math.cos(a + d), 42, (Bz - 30) * math.sin(a + d)), 0.35, mat="GRIS")
    with detalle(1):
        for k in range(0, 40, 2):
            a = 2 * math.pi * k / 40
            caja((2.0, 0.8, 2.0), centro=((A - 30) * math.cos(a), 41.4, (Bz - 30) * math.sin(a)), mat="LUZ", pat="foco")
        _anillo(A + 0.4, Bz + 0.4, 4, 8, n=40, mat="ACENTO")


@_h("mexico", "foro_sol", 34.0, enterrado=1.0)
def foro_sol():
    """Foro Sol: herradura de gradas abierta hacia la pista (por donde entra el circuito al estadio).

    - Fuera: la fachada de hormigón con costillas, la franja de color y las rampas.
    - Gradas: dos anillos de asientos de colores con las filas marcadas, el pasillo con los vomitorios y las escaleras.
    - La cubierta metálica sobre los palcos del fondo, con sus cerchas y pilares, y el videomarcador.
    - Dentro: el campo de béisbol (diamante, bases, montículo, pista de aviso, líneas y banquillos).
    - Delante: el podio de la F1. Alrededor: las torres de focos."""
    A, Bz = 95.0, 85.0
    t0, t1 = math.radians(122), math.radians(418)  # herradura abierta hacia +z (de 58° a 122°)
    n = 36
    # fachada de hormigón, franja de color y costillas
    _anillo(A, Bz, 0, 24, n=n, mat="HORMIGON", a0=t0, a1=t1, pat="hormigon")
    _anillo(A + 0.3, Bz + 0.3, 18, 21, n=n, mat="ACENTO", a0=t0, a1=t1)
    for k in range(n + 1):
        t = t0 + (t1 - t0) * k / n
        caja((1.2, 24, 1.2), base=((A + 0.6) * math.cos(t), 0, (Bz + 0.6) * math.sin(t)), mat="HORMIGON")
    # gradas: anillo bajo (verde), pasillo, anillo alto (rojo), con las filas marcadas
    _graderio(48, 40, 72, 64, 1.0, 12.0, n=n, mat="ACENTO", t0=t0, t1=t1)
    _graderio(72, 64, 74, 66, 12.0, 12.4, n=n, mat="HORMIGON", t0=t0, t1=t1)
    _graderio(74, 66, A - 3, Bz - 3, 12.4, 23.0, n=n, mat="ROJO", t0=t0, t1=t1)
    _graderio(47, 39, 48, 40, 0.0, 1.0, n=n, mat="HORMIGON", t0=t0, t1=t1)  # murete del campo
    # campo: hierba, pista de aviso, diamante de tierra con el césped interior, bases y montículo
    cilindro(46, 0.3, base=(0, 0.2, -8), mat="PLANTA", lados=32)
    _graderio(42, 42, 46, 46, 0.52, 0.52, n=32, mat="TEJA")  # pista de aviso
    cuad((0, 0.55, -44), (22, 0.55, -22), (0, 0.55, 0), (-22, 0.55, -22), mat="TEJA")
    cuad((0, 0.6, -37), (15, 0.6, -22), (0, 0.6, -7), (-15, 0.6, -22), mat="PLANTA")
    cilindro(2.6, 0.5, base=(0, 0.6, -22), mat="TEJA", lados=12)  # montículo
    for bx, bz in ((0, -42), (20, -22), (0, -2), (-20, -22)):
        caja((0.9, 0.15, 0.9), base=(bx, 0.62, bz), mat="BLANCO")
    for s in (-1, 1):  # líneas de foul y banquillos
        viga((0, 0.6, -44), (s * 32, 0.6, -12), 0.25, mat="BLANCO")
        caja((14, 2.2, 3.0), base=(s * 22, -0.6, -42), mat="GRIS_OSCURO")
    with detalle(1):
        # filas de asientos (líneas oscuras), vomitorios del pasillo y escaleras radiales
        for f in (0.25, 0.5, 0.75):
            ai, bi = 48 + (72 - 48) * f, 40 + (64 - 40) * f
            _anillo(ai, bi, 1.0 + 11 * f, 1.25 + 11 * f, n=n, mat="GRIS_OSCURO", a0=t0, a1=t1)
            ai, bi = 74 + (A - 77) * f, 66 + (Bz - 69) * f
            _anillo(ai, bi, 12.4 + 10.6 * f, 12.65 + 10.6 * f, n=n, mat="GRIS_OSCURO", a0=t0, a1=t1)
        for k in range(1, n, 3):
            t = t0 + (t1 - t0) * k / n
            caja((3.0, 2.4, 0.6), base=(73 * math.cos(t), 10.0, 65 * math.sin(t)), mat="NEGRO")
            viga((48 * math.cos(t), 1.2, 40 * math.sin(t)), ((A - 3) * math.cos(t), 23.2, (Bz - 3) * math.sin(t)), 0.6, mat="BLANCO")
        # rampas exteriores
        for t in (math.radians(150), math.radians(230), math.radians(310), math.radians(390)):
            x, z = (A + 5) * math.cos(t), (Bz + 5) * math.sin(t)
            viga((x, 0.5, z), (x * 0.97, 18, z * 0.97 - 6), 3.0, mat="HORMIGON")
    # cubierta sobre los palcos del fondo: chapa, cerchas y pilares
    ta, tb = math.radians(240), math.radians(300)
    pi, po = _elipse(A - 22, Bz - 22, 12, ta, tb), _elipse(A + 2, Bz + 2, 12, ta, tb)
    for k in range(12):
        cuad((po[k][0], 31, po[k][1]), (po[k + 1][0], 31, po[k + 1][1]), (pi[k + 1][0], 33, pi[k + 1][1]), (pi[k][0], 33, pi[k][1]), mat="GRIS")
    for k in range(0, 13, 2):
        viga((po[k][0], 31, po[k][1]), (pi[k][0], 33.2, pi[k][1]), 0.8, mat="GRIS_OSCURO")
        viga((po[k][0], 23, po[k][1]), (po[k][0], 31, po[k][1]), 1.0, mat="GRIS_OSCURO")
    # videomarcador al fondo del campo, mirando a la grada
    caja((26, 12, 1.5), base=(0, 20, -(Bz + 6)), mat="NEGRO")
    caja((24, 10, 0.3), base=(0, 21, -(Bz + 5.2)), mat="PANTALLA")
    for x in (-10, 10):
        viga((x, 0, -(Bz + 6)), (x, 20, -(Bz + 6)), 1.2, mat="GRIS_OSCURO")
    with detalle(1):
        # el podio de la F1 en la boca de la herradura: plataforma, tres cajones y el fondo
        caja((26, 3.0, 9), base=(0, 0, 30), mat="BLANCO")
        for x, h in ((0, 2.0), (-4, 1.4), (4, 1.0)):
            caja((3.4, h, 3.0), base=(x, 3.0, 30), mat="ACENTO" if x == 0 else "GRIS")
        caja((20, 6.0, 0.6), base=(0, 3.0, 26), mat="ROJO")
        # torres de focos (mástil de celosía y batería)
        for a in (135, 180, 225, 270, 315, 360, 405):
            r = math.radians(a)
            x, z = (A + 3) * math.cos(r), (Bz + 3) * math.sin(r)
            for d in (-0.6, 0.6):
                viga((x + d, 0, z), (x + d * 0.5, 40, z), 0.35, mat="GRIS_OSCURO")
            for y in range(4, 40, 6):
                viga((x - 0.6, y, z), (x + 0.6, y + 6, z), 0.15, mat="GRIS_OSCURO")
            caja((7, 3.5, 1.2), base=(x, 40, z), mat="GRIS_OSCURO")
            caja((6.4, 2.9, 0.2), base=(x, 40.3, z - 0.6 * (1 if z > 0 else -1)), mat="LUZ", pat="foco")


# =====================================================================================================
# Bloque 6c: los nueve que quedaban y las Flame Towers
# =====================================================================================================


def _malla(verts, caras, mat, nombre="malla", pat=None):
    """Malla a partir de vértices (coordenadas del juego) y caras (listas de índices)."""
    import bpy
    import bmesh
    from kit import B, _fin
    me = bpy.data.meshes.new(nombre)
    bm = bmesh.new()
    vs = [bm.verts.new(B(v)) for v in verts]
    for f in caras:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    return _fin(o, None, mat, 0, pat)


def _loft(secciones, mat, tapa=True, pat=None):
    """Sólido que une secciones horizontales: cada una (y, [(x, z), ...]) con el mismo número de puntos."""
    verts, caras = [], []
    m = len(secciones[0][1])
    for y, pts in secciones:
        verts += [(x, y, z) for x, z in pts]
    for k in range(len(secciones) - 1):
        a, b = k * m, (k + 1) * m
        for i in range(m):
            j = (i + 1) % m
            caras.append([a + i, a + j, b + j, b + i])
    if tapa:
        caras.append(list(range((len(secciones) - 1) * m, len(secciones) * m))[::-1])
    return _malla(verts, caras, mat, pat=pat)


# ---------------------------------------------------------------------------------------- Baréin


@_h("bahrein", "torre_sakhir", 52.0, enterrado=1.0)
def torre_sakhir():
    """Torre VIP de Sakhir: ocho plantas de cristal con las losas blancas que vuelan, la escalera adosada y, arriba,
    las dos grandes velas blancas curvas de la cubierta (la tienda árabe) con el mástil."""
    R, H = 11.0, 36.0
    cilindro(R + 4, 1.0, base=(0, -1.0, 0), mat="HORMIGON", lados=16)
    cilindro(R, H, base=(0, 0, 0), mat="CRISTAL", lados=16, pat="cristal")
    for k in range(9):  # losas que vuelan
        cilindro(R + 1.6 + (0.8 if k % 2 else 0), 0.5, base=(0, k * 4.2, 0), mat="BLANCO", lados=16)
    caja((6, H + 2, 5), base=(0, 0, -R - 1.5), mat="BLANCO")  # núcleo de escaleras
    # velas: dos superficies curvas que suben desde el borde de la azotea hasta el mástil
    for s in (-1, 1):
        n = 8
        pts = []
        for i in range(n + 1):
            t = i / n
            a = math.radians(-70 + 140 * t)
            pts.append((R * 1.25 * math.sin(a), s * R * 1.25 * math.cos(a)))
        verts = [(x, H + 0.5, z) for x, z in pts] + [(x * 0.15, H + 15.0 - 6 * abs(2 * i / n - 1), z * 0.15 + s * 2) for i, (x, z) in enumerate(pts)]
        caras = [[i, i + 1, n + 2 + i, n + 1 + i] for i in range(n)]
        _malla(verts, caras, "LONA")
    viga((0, H, 0), (0, H + 16, 0), 0.4, mat="BLANCO")
    caja((4.0, 1.6, 0.1), base=(2.0, H + 13.4, 0), mat="ACENTO")  # bandera
    with detalle(1):
        for k in range(1, 9):
            cilindro(R + 1.8, 0.2, base=(0, k * 4.2 - 1.0, 0), mat="LUZ", lados=16, pat="foco") if k % 3 == 0 else None
        caja((10, 4, 6), base=(0, 0, R + 4), mat="BLANCO")  # vestíbulo
        caja((12, 0.4, 8), base=(0, 4, R + 4), mat="ACENTO")


# ---------------------------------------------------------------------------------------- Bakú


@_h("baku", "torre_doncella", 31.0, enterrado=2.0)
def torre_doncella():
    """Torre de la Doncella: torre cilíndrica de piedra de 29 m, algo más ancha abajo, con el contrafuerte que
    sobresale hacia un lado, las saeteras, la azotea con su pretil y la muralla de la ciudad vieja al pie."""
    R, H = 8.2, 29.0
    cono(R + 0.6, R, H, base=(0, -2.0, 0), mat="OCRE", lados=20)
    caja((9.0, H - 1.0, 8.0), base=(0, -2.0, -R - 2.5), mat="OCRE")  # contrafuerte
    cilindro(4.5, H - 1.0, base=(0, -2.0, -R - 6.5), mat="OCRE", lados=12)  # su remate redondeado
    for k in range(4):  # franjas de sillería
        cilindro(R + 0.05, 0.4, base=(0, 4 + k * 6.5, 0), mat="PIEDRA", lados=20)
    cilindro(R + 0.3, 1.4, base=(0, H - 2.0, 0), mat="PIEDRA", lados=20)  # pretil
    with detalle(1):
        for k in range(10):  # saeteras
            a = 2 * math.pi * k / 10
            y = 5 + (k % 3) * 7
            caja((0.6, 2.2, 0.4), centro=((R + 0.05) * math.sin(a), y, (R + 0.05) * math.cos(a)), mat="NEGRO")
        caja((2.2, 3.4, 0.4), base=(0, -0.5, R), mat="GRIS_OSCURO")  # puerta
        # muralla de la ciudad vieja con almenas
        caja((70, 9.0, 3.0), base=(0, -2.0, -26), mat="OCRE")
        for k in range(18):
            caja((2.0, 1.6, 3.0), base=(-34 + k * 4, 7.0, -26), mat="OCRE")
        cilindro(5.0, 12, base=(-36, -2.0, -26), mat="OCRE", lados=12)
        cilindro(5.0, 12, base=(36, -2.0, -26), mat="OCRE", lados=12)


FT = ((-30.0, 0.0, 182.0, 1.0), (28.0, -14.0, 161.0, 0.9), (12.0, 30.0, 160.0, 0.9))  # x, z, alto, grosor


def _llama(cx, cz, H, g, rot):
    """Secciones de una torre en llama: planta en gota que se estrecha y se curva hacia la punta."""
    secs = []
    n = 14
    for i in range(n + 1):
        t = i / n
        w = g * (22 * (1 - t ** 2.8) * (1 + 0.18 * math.sin(math.pi * t)) + 1.5)  # gruesa y se cierra en el último tercio
        lean = 9 * t ** 3  # la punta se vence hacia delante
        pts = []
        for k in range(16):
            a = 2 * math.pi * k / 16
            r = w * (0.75 + 0.25 * math.cos(a))  # gota redondeada: algo más ancha detrás
            x, z = r * math.cos(a) * 0.95, r * math.sin(a) * 0.7 + lean
            c, s = math.cos(rot), math.sin(rot)
            pts.append((cx + x * c - z * s, cz + x * s + z * c))
        secs.append((t * H, pts))
    return secs


@_h("baku", "flame_towers", 182.0, enterrado=1.0)
def flame_towers():
    """Flame Towers: el podio sobre la colina donde nacen las tres torres. Las torres van aparte (`_pantalla`), con el
    sombreador que de día pinta el cristal y de noche las llamas."""
    caja((120, 8, 90), base=(0, -1.0, 0), mat="PIEDRA", pat="hormigon")
    caja((122, 1.0, 92), base=(0, 7.0, 0), mat="BLANCO")
    with detalle(1):
        caja((40, 2, 0.4), base=(0, 1.5, 45.2), mat="CRISTAL")
        for x in range(-50, 51, 20):
            caja((1.0, 0.6, 1.0), base=(x, 8.0, 46), mat="LUZ", pat="foco")


@_h("baku", "flame_towers_pantalla", 182.0)
def flame_towers_pantalla():
    """Las tres torres en llama (cristal y pantalla de LED a la vez), desde el podio (y = 8) hasta la punta."""
    for i, (x, z, H, g) in enumerate(FT):
        secs = [(y + 8.0, pts) for y, pts in _llama(x, z, H - 8.0, g, math.radians(-90 + 40 * i))]
        _loft(secs, "PANTALLA")


# ---------------------------------------------------------------------------------------- Madrid


@_h("madrid", "pabellon_ifema", 26.0, enterrado=1.0)
def pabellon_ifema():
    """Pabellones de IFEMA: dos naves de exposición con las cubiertas de bóvedas en serie, fachadas de vidrio, la
    entrada con la gran marquesina y la torre del acceso con el panel del color de IFEMA."""
    for z0 in (-36.0, 30.0):
        caja((140, 16, 56), base=(0, 0, z0), mat="BLANCO", pat="hormigon")
        for k in range(10):  # bóvedas transversales
            x = -63 + k * 14
            n = 6
            pts = [(x - 7 + 14 * i / n, 16 + 6 * math.sin(math.pi * i / n)) for i in range(n + 1)]
            for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
                cuad((xa, ya, z0 - 28), (xb, yb, z0 - 28), (xb, yb, z0 + 28), (xa, ya, z0 + 28), mat="GRIS", pat="cubierta")
            for zz in (z0 - 28, z0 + 28):
                _malla([(px, 16, zz) for px, _ in pts] + [(px, py, zz) for px, py in pts][::-1], [list(range(2 * n + 2))], "BLANCO")
        caja((140.4, 8, 0.4), base=(0, 4, z0 + 28.1), mat="CRISTAL", pat="cristal")
    # acceso entre las dos naves: marquesina y torre con el panel
    caja((40, 0.8, 30), base=(0, 12, 0), mat="BLANCO")
    for x in (-18, 18):
        for z in (-12, 12):
            viga((x, 0, z), (x, 12, z), 0.8, mat="GRIS_OSCURO")
    caja((8, 26, 8), base=(42, 0, 2), mat="BLANCO")
    caja((8.2, 10, 8.2), base=(42, 14, 2), mat="ACENTO")
    with detalle(1):
        caja((30, 6, 0.4), base=(0, 0, 14.8), mat="CRISTAL", pat="cristal")
        for x in range(-60, 61, 12):
            caja((1.0, 0.6, 1.0), base=(x, 11.4, 58.4), mat="LUZ", pat="foco")


# ---------------------------------------------------------------------------------------- Montreal


@_h("montreal", "biosfera", 62.0, enterrado=1.0)
def biosfera():
    """Biosfera de Montreal: la cúpula geodésica (tres cuartos de esfera de 76 m) con la malla de tubos, la piel
    translúcida y el edificio de dentro, sobre su zócalo."""
    import bpy
    from kit import B, _fin
    R, C = 38.0, 24.0  # radio y altura del centro: asoma 62 m
    cilindro(math.sqrt(R * R - C * C) + 3, 1.5, base=(0, -1.0, 0), mat="HORMIGON", lados=24)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=R, location=B((0, C, 0)))
    o = bpy.context.object
    me = o.data
    aristas = []
    for e in me.edges:
        a, b = (o.matrix_world @ me.vertices[e.vertices[0]].co), (o.matrix_world @ me.vertices[e.vertices[1]].co)
        if a.z >= -0.5 and b.z >= -0.5:
            aristas.append(((a.x, a.z, -a.y), (b.x, b.z, -b.y)))
    bpy.data.objects.remove(o)
    # piel translúcida (casquete por encima del suelo)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=R - 0.3, location=B((0, C, 0)))
    piel = bpy.context.object
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(piel.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (piel.matrix_world @ v.co).z < 0.0], context="VERTS")
    bm.to_mesh(piel.data)
    bm.free()
    _fin(piel, "piel", "CRISTAL", 0, None)
    with detalle(1):
        for a, b in aristas:
            viga(a, b, 0.35, mat="METAL")
        # el edificio de dentro: terrazas escalonadas
        for k, (r, y) in enumerate(((20, 0), (15, 8), (10, 16))):
            cilindro(r, 7.5, base=(0, y, 0), mat="BLANCO", lados=12)
    with detalle(2):
        cilindro(6, 10, base=(0, 24, 0), mat="ACENTO", lados=12)


# ---------------------------------------------------------------------------------------- Monza


@_h("monza", "podio_monza", 30.0, enterrado=1.0)
def podio_monza():
    """Podio de Monza: la estructura roja que vuela sobre la recta desde el edificio de boxes (aquí, su torre de
    apoyo y el gran voladizo hacia la pista) con la plataforma del podio, los tres cajones y la pantalla."""
    # apoyo: dos pórticos rojos y el núcleo
    for x in (-9, 9):
        for z in (-12, -2):
            viga((x, 0, z), (x, 24, z), 1.4, mat="ACENTO")
        viga((x, 24, -12), (x, 24, 26), 1.6, mat="ACENTO")  # viga en voladizo
        viga((x, 6, -12), (x, 24, 8), 0.9, mat="ACENTO")  # tornapunta
        for k in range(6):
            z0 = -12 + k * 6.3
            viga((x, 24, z0), (x, 19.5, z0 + 6.3), 0.35, mat="ACENTO")
    caja((8, 24, 8), base=(0, 0, -16), mat="GRIS_OSCURO")
    # plataforma colgada del voladizo, con los cajones y la barandilla de vidrio
    caja((20, 1.2, 14), base=(0, 16, 18), mat="BLANCO")
    for x in (-9, 9):
        for z in (12, 24):
            viga((x, 17.2, z), (x, 24, z), 0.3, mat="GRIS_OSCURO")
    for x, h in ((0, 1.6), (-4, 1.1), (4, 0.8)):
        caja((3.4, h, 3.0), base=(x, 17.2, 18), mat="GRIS_OSCURO")
    caja((20, 1.2, 0.2), base=(0, 17.2, 25), mat="CRISTAL")
    caja((18, 6, 0.6), base=(0, 18.5, 12), mat="PANTALLA")  # fondo del podio
    with detalle(1):
        caja((20.5, 0.4, 0.4), base=(0, 23.8, 25.8), mat="ACENTO")
        for x in (-6, 0, 6):
            caja((1.0, 0.5, 1.0), base=(x, 15.4, 18), mat="LUZ", pat="foco")


# ---------------------------------------------------------------------------------------- Sepang


@_h("sepang", "cubierta_sepang", 34.0, enterrado=1.0)
def cubierta_sepang():
    """Tribuna principal de Sepang con la cubierta de «hojas de hibisco»: una fila de hojas de lona tensada, cada
    una colgada de su mástil, sobre el graderío."""
    L, D = 150.0, 30.0
    cuad((-L / 2, 2.0, 0), (L / 2, 2.0, 0), (L / 2, 20.0, -D), (-L / 2, 20.0, -D), mat="ACENTO")  # graderío
    caja((L, 22, 2), base=(0, 0, -D - 1), mat="BLANCO")
    caja((L, 2.0, 1.0), base=(0, 0, 0.5), mat="HORMIGON")
    n = 10
    for k in range(n):
        x = -L / 2 + (k + 0.5) * L / n
        w = L / n / 2 + 1.5
        # hoja: dos mitades curvas que bajan desde el nervio central hacia los bordes y vuelan hacia la pista
        nerv = [(x, 33 - 4 * t, -D + (D + 10) * t) for t in (0, 0.25, 0.5, 0.75, 1.0)]
        for s in (-1, 1):
            borde = [(x + s * w * math.sin(math.pi * (0.15 + 0.7 * t)), 31 - 4 * t - 1.2 * math.sin(math.pi * t), -D + (D + 10) * t) for t in (0, 0.25, 0.5, 0.75, 1.0)]
            verts = nerv + borde
            _malla(verts, [[i, i + 1, 6 + i, 5 + i] if s > 0 else [i, 5 + i, 6 + i, i + 1] for i in range(4)], "LONA")
        viga((x, 0, -D - 3), (x, 36, -D - 2), 0.6, mat="GRIS")  # mástil
        viga((x, 36, -D - 2), nerv[2], 0.12, mat="GRIS_OSCURO")
        viga((x, 36, -D - 2), nerv[4], 0.12, mat="GRIS_OSCURO")
    with detalle(1):
        for k in range(1, 6):  # filas
            t = k / 6
            caja((L, 0.15, 0.6), base=(0, 2 + 18 * t, -D * t), mat="GRIS_OSCURO")
        for k in range(n):
            x = -L / 2 + (k + 0.5) * L / n
            caja((1.0, 0.5, 1.0), base=(x, 26.5, 2), mat="LUZ", pat="foco")


# ---------------------------------------------------------------------------------------- Shanghái


@_h("shanghai", "loto_shanghai", 24.0, enterrado=0.5)
def loto_shanghai():
    """Pabellón del Loto: una flor de loto sobre el estanque, con dos coronas de pétalos blancos con el canto rojo
    (ACENTO), el tambor de vidrio del centro y la pasarela de entrada."""
    cilindro(48, 0.4, base=(0, -0.2, 0), mat="CRISTAL", lados=32)  # estanque
    cilindro(14, 18, base=(0, 0, 0), mat="CRISTAL", lados=16, pat="cristal")
    cilindro(15, 0.8, base=(0, 18, 0), mat="BLANCO", lados=16)
    for corona, (n, r0, r1, y0, y1, ab) in enumerate(((12, 13, 34, 0.5, 16, 0.25), (12, 10, 22, 8, 24, 0.22))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * corona) / n
            ca, sa = math.cos(a), math.sin(a)
            # pétalo: abajo ancho junto al tambor, arriba se abre hacia fuera y termina en punta
            p = []
            for t, w in ((0.0, ab), (0.5, ab * 1.25), (1.0, 0.0)):
                r, y = r0 + (r1 - r0) * t, y0 + (y1 - y0) * t
                p.append([(r * math.cos(a - w), y, r * math.sin(a - w)), (r * math.cos(a + w), y, r * math.sin(a + w))])
            verts = [p[0][0], p[0][1], p[1][1], p[2][1], p[1][0]]
            _malla(verts, [[0, 1, 2, 4], [4, 2, 3]], "BLANCO")
            viga(p[1][0], p[2][0], 0.25, mat="ACENTO")
            viga(p[1][1], p[2][1], 0.25, mat="ACENTO")
    with detalle(1):
        caja((6, 0.8, 36), base=(0, 0.2, 32), mat="BLANCO")  # pasarela
        for k in range(12):
            a = 2 * math.pi * k / 12
            caja((0.8, 0.6, 0.8), base=(30 * math.cos(a), 0.2, 30 * math.sin(a)), mat="LUZ", pat="foco")


# ---------------------------------------------------------------------------------------- Silverstone


@_h("silverstone", "the_wing", 26.0, enterrado=1.0)
def the_wing():
    """The Wing: el edificio largo de boxes y paddock con la cubierta en forma de ala que vuela hacia la pista, la
    fachada de vidrio inclinada, la punta del ala levantada en el extremo y la torre de prensa."""
    L = 160.0
    caja((L, 10, 26), base=(0, 0, -6), mat="BLANCO", pat="hormigon")
    caja((L, 4.5, 0.4), base=(0, 1.0, 7.2), mat="CRISTAL", pat="cristal")
    # sección del ala (perfil curvo), extruida a lo largo
    perfil = [(-22, 14), (-12, 21), (2, 24), (14, 22.5), (22, 18.5), (24, 17)]
    abajo = [(24, 17), (16, 16.2), (2, 15), (-12, 13.5), (-22, 12.5)]
    for (za, ya), (zb, yb) in zip(perfil, perfil[1:]):
        cuad((-L / 2, ya, za), (L / 2, ya, za), (L / 2, yb, zb), (-L / 2, yb, zb), mat="ACENTO", pat="cubierta")
    for (za, ya), (zb, yb) in zip(abajo, abajo[1:]):
        cuad((-L / 2, ya, za), (L / 2, ya, za), (L / 2, yb, zb), (-L / 2, yb, zb), mat="BLANCO")
    # fachada de vidrio inclinada entre la planta baja y el ala
    cuad((-L / 2, 10, 7.0), (L / 2, 10, 7.0), (L / 2, 15.5, 12.0), (-L / 2, 15.5, 12.0), mat="CRISTAL", pat="cristal")
    # punta levantada en un extremo y torre de prensa
    caja((14, 30, 16), base=(L / 2 - 4, 0, -4), mat="BLANCO")
    cuad((L / 2 - 11, 30, -12), (L / 2 + 3, 30, -12), (L / 2 + 3, 36, 6), (L / 2 - 11, 36, 6), mat="ACENTO")
    with detalle(1):
        for x in range(-75, 76, 10):
            viga((x, 10, 6), (x, 15.4, 11.6), 0.3, mat="GRIS_OSCURO")
        for x in range(-70, 71, 20):
            caja((1.2, 0.5, 1.2), base=(x, 12.0, 20), mat="LUZ", pat="foco")


# ---------------------------------------------------------------------------------------- Spielberg


@_h("spielberg", "voestalpine_wing", 26.0, enterrado=1.0)
def voestalpine_wing():
    """Voestalpine Wings: dos pabellones de chapa plateada en forma de ala angulosa, con los faldones que se levantan
    hacia la pista, la franja roja y el vidrio por debajo."""
    def ala(x0, gira, largo, alto):
        c, s = math.cos(gira), math.sin(gira)

        def P(x, y, z):
            return (x0 + x * c - z * s, y, x * s + z * c)
        caja((largo * 0.8, 6, 16), base=(x0, 0, 0), mat="CRISTAL", pat="cristal")
        top = [P(-largo / 2, alto * 0.5, -12), P(largo / 2, alto * 0.7, -12), P(largo / 2 + 6, alto, 14), P(-largo / 2 - 4, alto * 0.8, 16)]
        base = [P(-largo / 2, 6, -9), P(largo / 2, 6, -9), P(largo / 2, 6, 9), P(-largo / 2, 6, 9)]
        _malla(top, [[0, 1, 2, 3]], "METAL")
        for i in range(4):
            j = (i + 1) % 4
            _malla([base[i], base[j], top[j], top[i]], [[0, 1, 2, 3]], "METAL" if i != 2 else "CRISTAL")
        viga(top[3], top[2], 0.7, mat="ACENTO")
    ala(-24, math.radians(8), 36, 24)
    ala(22, math.radians(-12), 30, 20)
    with detalle(1):
        caja((90, 0.5, 30), base=(0, -0.5, 2), mat="HORMIGON")
        for x in (-30, -10, 10, 30):
            caja((1.0, 0.5, 1.0), base=(x, 0, 18), mat="LUZ", pat="foco")
