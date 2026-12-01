"""Objetos de pista (bloque 4a de PLAN-BLENDER.md): torre de televisión, puesto de comisarios, torre de focos,
puente de publicidad (pilar y tablero), pórtico de salida y soporte de los carteles de frenada.

Las cuatro primeras entran por el propBuilder de map3d.ts (`kitPut`, como las gradas y el edificio de boxes), así que:
  - x va a lo largo de la pista, y arriba y +z hacia la pista (el frente); el origen, en el centro de la planta;
  - ACENTO es un color que pone el juego: el naranja de los comisarios o el color del circuito;
  - RÓTULO_1 y RÓTULO_2 llevan las marcas de la lámina de rótulos (las dos caras del puente);
  - _PAT 7 (celosía) hace huecos de verdad de cerca, 9 es hormigón, 10 un foco que se enciende de noche;
  - _LOD: 0 se ve siempre, 1 de cerca y 2 de cerca con calidad 2 o 3.

El tablero del puente tiene sus propias coordenadas: x de 0 a 20 cruza la pista de izquierda a derecha (el juego lo
estira hasta los dos pilares) y z va a lo largo de la pista.

El pórtico de salida y el soporte de los carteles no van por el propBuilder sino en mallas propias de map3d.ts, a
escala real: el pórtico, en las coordenadas de su malla (x a lo largo de la pista, con la parrilla hacia −x, y
arriba, z a lo ancho: el juego estira la parte de en medio hasta el ancho de cada pista sin tocar los pilares ni
las luces); el soporte, en la caja del cartel (x de −0,07 a 0,07, y de 0 a 1, z de −0,5 a 0,5), que el juego escala.
"""
import math

from kit import caja, cilindro, cuad, viga, detalle, pieza

G = dict(enterrado=1.0)


def _celosia(x0, x1, y0, y1, z0, z1, mat="GRIS"):
    """Fuste de celosía: cuatro montantes y las cuatro caras con el dibujo de celosía (huecos de verdad de cerca)."""
    for x in (x0, x1):
        for z in (z0, z1):
            viga((x, y0, z), (x, y1, z), 0.14, mat=mat)
    r = 0.01
    cuad((x0, y0, z1 + r), (x1, y0, z1 + r), (x1, y1, z1 + r), (x0, y1, z1 + r), mat=mat, pat="celosia")
    cuad((x1, y0, z0 - r), (x0, y0, z0 - r), (x0, y1, z0 - r), (x1, y1, z0 - r), mat=mat, pat="celosia")
    cuad((x0 - r, y0, z0), (x0 - r, y0, z1), (x0 - r, y1, z1), (x0 - r, y1, z0), mat=mat, pat="celosia")
    cuad((x1 + r, y0, z1), (x1 + r, y0, z0), (x1 + r, y1, z0), (x1 + r, y1, z1), mat=mat, pat="celosia")


def _barandilla(x0, x1, z0, z1, y, alto=1.0, mat="METAL"):
    """Barandilla alrededor de un rectángulo (pasamanos y, de cerca con calidad alta, los postes)."""
    for a, b in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
        viga((a[0], y + alto, a[1]), (b[0], y + alto, b[1]), 0.05, mat=mat)
        viga((a[0], y + alto * 0.5, a[1]), (b[0], y + alto * 0.5, b[1]), 0.03, mat=mat)
    with detalle(2):
        for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1)):
            viga((x, y, z), (x, y + alto, z), 0.05, mat=mat)


def _bateria(c, ancho, alto, grueso, inc):
    """Batería de focos: cajón de ancho × alto × grueso con centro en c, con la cara de los focos (+z) inclinada
    `inc` radianes hacia abajo. La cara lleva LUZ (se enciende de noche) con un marco oscuro y lamas."""
    cx, cy, cz = c
    up = (0.0, math.cos(inc), math.sin(inc))  # «arriba» de la cara, inclinado hacia atrás
    fw = (0.0, -math.sin(inc), math.cos(inc))  # hacia donde mira

    def P(x, u, f):
        return (cx + x, cy + up[1] * u + fw[1] * f, cz + up[2] * u + fw[2] * f)

    w, h, g = ancho / 2, alto / 2, grueso / 2
    # cajón: atrás, arriba, abajo y lados
    cuad(P(w, -h, -g), P(-w, -h, -g), P(-w, h, -g), P(w, h, -g), mat="GRIS_OSCURO")
    cuad(P(-w, h, -g), P(-w, h, g), P(w, h, g), P(w, h, -g), mat="GRIS_OSCURO")
    cuad(P(-w, -h, g), P(-w, -h, -g), P(w, -h, -g), P(w, -h, g), mat="GRIS_OSCURO")
    for s in (-1, 1):
        cuad(P(s * w, -h, -g), P(s * w, -h, g), P(s * w, h, g), P(s * w, h, -g), mat="GRIS_OSCURO")
    # marco de la cara y los focos
    cuad(P(-w, -h, g), P(w, -h, g), P(w, h, g), P(-w, h, g), mat="GRIS_OSCURO")
    cuad(P(-w + 0.12, -h + 0.12, g + 0.02), P(w - 0.12, -h + 0.12, g + 0.02), P(w - 0.12, h - 0.12, g + 0.02),
         P(-w + 0.12, h - 0.12, g + 0.02), mat="LUZ", pat="foco")
    with detalle(2):
        for k in range(1, 3):
            u = -h + 0.12 + k * (alto - 0.24) / 3
            viga(P(-w + 0.1, u, g + 0.05), P(w - 0.1, u, g + 0.05), 0.05, mat="GRIS_OSCURO")


# =====================================================================================================
# Torre de televisión: fuste de celosía, plataforma con barandilla, cámara con su operador y toldo
# =====================================================================================================
TV_H = 12.0  # altura de la plataforma de referencia (el juego la ajusta a la de cada circuito)


@pieza("kit", "pista/torre_tv", "modulo", datos={"L": 3.2, "D": 3.2, "H": TV_H + 3.0, "zf": 0.0}, **G)
def torre_tv():
    a, H = 1.0, TV_H
    caja((2.6, 1.3, 2.6), base=(0, -1.0, 0), mat="HORMIGON", pat="hormigon")  # zapata
    _celosia(-a, a, 0.3, H, -a, a)
    caja((3.2, 0.25, 3.2), base=(0, H, 0), mat="GRIS_OSCURO")  # plataforma
    caja((3.2, 0.3, 0.06), base=(0, H - 0.05, 1.63), mat="ACENTO")  # canto del color del circuito
    _barandilla(-1.55, 1.55, -1.55, 1.55, H + 0.25)
    # cámara grande en su trípode, mirando a la pista (+z), y el operador
    caja((0.5, 0.55, 0.9), centro=(0.3, H + 1.55, 0.6), mat="NEGRO")
    cilindro(0.16, 0.7, base=(0.3, H + 1.6, 1.4), mat="NEGRO", lados=8, tumbado="z")
    viga((0.3, H + 0.25, 0.6), (0.3, H + 1.28, 0.6), 0.1, mat="GRIS_OSCURO")
    # toldo inclinado sobre la plataforma
    cuad((-1.6, H + 2.9, -1.6), (1.6, H + 2.9, -1.6), (1.6, H + 2.6, 1.6), (-1.6, H + 2.6, 1.6), mat="LONA")
    for x, z, y in ((-1.5, -1.5, 2.9), (1.5, -1.5, 2.9)):
        viga((x, H + 0.25, z), (x, H + y, z), 0.07, mat="GRIS_OSCURO")
    with detalle(1):
        # operador (cuerpo y cabeza) detrás de la cámara y el cable que baja por la torre
        caja((0.45, 0.9, 0.3), base=(0.3, H + 0.95, -0.15), mat="GRIS_OSCURO")
        caja((0.25, 0.25, 0.25), base=(0.3, H + 1.85, -0.15), mat="CUERO")
        caja((0.42, 0.15, 0.3), base=(0.3, H + 0.25, -0.15), mat="NEGRO")
        viga((0.95, 0.3, -0.95), (0.95, H, -0.95), 0.05, mat="NEGRO")
        # caseta de equipos al pie, del lado de fuera
        caja((1.6, 2.2, 1.2), base=(0, 0.3, -2.0), mat="BLANCO")
        caja((1.7, 0.12, 1.3), base=(0, 2.5, -2.0), mat="GRIS_OSCURO")
        caja((0.7, 1.9, 0.04), base=(0.35, 0.3, -1.38), mat="GRIS")
    with detalle(2):
        # escalera de gato por la cara de atrás con su jaula
        for x in (-0.25, 0.25):
            viga((x, 0.3, -a - 0.3), (x, H, -a - 0.3), 0.05, mat="METAL")
        for k in range(int(H / 0.9)):
            viga((-0.25, 0.8 + k * 0.9, -a - 0.3), (0.25, 0.8 + k * 0.9, -a - 0.3), 0.04, mat="METAL")
        for k in range(int((H - 2.5) / 1.8)):
            y = 2.5 + k * 1.8
            viga((-0.4, y, -a - 0.1), (-0.4, y, -a - 0.75), 0.03, mat="METAL")
            viga((0.4, y, -a - 0.1), (0.4, y, -a - 0.75), 0.03, mat="METAL")
            viga((-0.4, y, -a - 0.75), (0.4, y, -a - 0.75), 0.03, mat="METAL")
        # luz piloto roja arriba
        caja((0.15, 0.15, 0.15), base=(-1.5, H + 2.95, -1.5), mat="ROJO")


# =====================================================================================================
# Puesto de comisarios: plataforma de hormigón con escalones, cabina con el peto naranja (ACENTO), cubierta
# inclinada, banderas y extintor. Mira a la pista (+z).
# =====================================================================================================


@pieza("kit", "pista/comisarios", "modulo", datos={"L": 3.4, "D": 3.0, "H": 3.1, "zf": 0.0}, **G)
def comisarios():
    caja((3.1, 1.35, 2.5), base=(0, -1.0, 0), mat="HORMIGON", pat="hormigon")  # plataforma
    # peto naranja delante y a los lados, y el muro de atrás con la puerta
    caja((2.9, 1.15, 0.12), base=(0, 0.35, 1.08), mat="ACENTO")
    for x in (-1.39, 1.39):
        caja((0.12, 1.15, 2.2), base=(x, 0.35, 0), mat="ACENTO")
    caja((2.9, 2.4, 0.12), base=(0, 0.35, -1.08), mat="BLANCO")
    # pilares y cubierta inclinada hacia atrás, con el canto naranja
    for x in (-1.35, 1.35):
        viga((x, 1.5, 1.05), (x, 2.95, 1.05), 0.12, mat="GRIS_OSCURO")
    cuad((-1.65, 3.0, 1.45), (1.65, 3.0, 1.45), (1.65, 2.75, -1.35), (-1.65, 2.75, -1.35), mat="BLANCO", pat="cubierta")
    caja((3.3, 0.18, 0.06), base=(0, 2.9, 1.45), mat="ACENTO")
    with detalle(1):
        # escalones por un lado, mostrador con el teléfono y las banderas en su soporte
        for k in range(3):
            caja((0.8, 0.12, 0.35), base=(1.95, -0.1 + k * 0.15, 0.6 - k * 0.35), mat="HORMIGON")
        caja((2.6, 0.08, 0.5), base=(0, 1.45, 0.75), mat="GRIS")
        caja((0.25, 0.3, 0.2), base=(-0.9, 1.53, 0.75), mat="NEGRO")
        caja((0.4, 1.0, 0.15), base=(1.0, 0.35, -0.95), mat="GRIS_OSCURO")  # caja de las banderas
        for i, mat in enumerate(("ROJO", "PLANTA", "BLANCO")):
            viga((0.85 + i * 0.15, 1.35, -0.95), (0.85 + i * 0.15, 1.95, -0.95), 0.025, mat="GRIS")
            caja((0.02, 0.3, 0.4), base=(0.85 + i * 0.15, 1.6, -0.75), mat=mat)
    with detalle(2):
        cilindro(0.1, 0.55, base=(-1.15, 0.35, -0.85), mat="ROJO", lados=8)  # extintor
        caja((0.5, 0.35, 0.05), base=(0, 2.0, -1.0), mat="NEGRO")  # cuadro de luces
        caja((0.12, 0.12, 0.12), base=(-1.5, 3.02, 1.3), mat="LUZ", pat="foco")


# =====================================================================================================
# Torre de focos (carreras de noche): mástil de celosía troncocónico, cabeza con la batería de focos LED volada
# sobre la pista (+z) e inclinada hacia abajo, plataforma de mantenimiento y escalera.
# =====================================================================================================
FOCO_H = 13.4


@pieza("kit", "pista/torre_focos", "modulo", datos={"L": 3.0, "D": 4.6, "H": FOCO_H, "zf": 0.0}, **G)
def torre_focos():
    H = FOCO_H
    caja((1.2, 1.3, 1.2), base=(0, -1.0, 0), mat="HORMIGON", pat="hormigon")
    # mástil: cuatro montantes que se juntan arriba y las caras de celosía (troncocónico)
    a0, a1 = 0.42, 0.2
    for sx in (-1, 1):
        for sz in (-1, 1):
            viga((sx * a0, 0.3, sz * a0), (sx * a1, H - 1.2, sz * a1), 0.09, mat="GRIS_OSCURO")
    r = 0.01
    for (p, q) in (((-1, 1), (1, 1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1)), ((1, 1), (1, -1))):
        cuad((p[0] * (a0 + r), 0.3, p[1] * (a0 + r)), (q[0] * (a0 + r), 0.3, q[1] * (a0 + r)),
             (q[0] * (a1 + r), H - 1.2, q[1] * (a1 + r)), (p[0] * (a1 + r), H - 1.2, p[1] * (a1 + r)), mat="GRIS_OSCURO", pat="celosia")
    # brazo volado hacia la pista con su tirante, y la batería colgada al final
    caja((0.35, 0.35, 3.6), base=(0, H - 0.75, 1.6), mat="GRIS_OSCURO")
    viga((0, H + 0.9, 0), (0, H - 0.45, 3.3), 0.08, mat="GRIS_OSCURO")
    viga((0, H - 1.2, 0), (0, H + 0.9, 0), 0.2, mat="GRIS_OSCURO")
    yb, zb = H - 1.6, 3.0  # centro de la batería
    _bateria((0, yb, zb), 3.0, 1.6, 0.55, math.radians(40))
    with detalle(1):
        # plataforma de mantenimiento sobre el brazo, con barandilla, y caja eléctrica al pie
        caja((1.4, 0.08, 1.6), base=(0, H - 0.4, 1.9), mat="METAL")
        for x in (-0.7, 0.7):
            viga((x, H + 0.6, 1.1), (x, H + 0.6, 2.7), 0.04, mat="METAL")
        caja((0.7, 1.1, 0.4), base=(0, 0.3, -0.75), mat="GRIS")
    with detalle(2):
        # escalera por la cara de atrás
        for k in range(int((H - 2.0) / 0.9)):
            y = 0.9 + k * 0.9
            t = y / (H - 1.2)
            a = a0 + (a1 - a0) * t
            viga((-0.18, y, -a - 0.12), (0.18, y, -a - 0.12), 0.035, mat="METAL")
        caja((0.15, 0.15, 0.15), base=(0, H - 0.6, -0.1), mat="ROJO")  # baliza


# =====================================================================================================
# Puente de publicidad: dos pilares con su escalera y un tablero que el juego estira de uno a otro
# =====================================================================================================
PH = 9.5  # altura del piso de la pasarela


@pieza("kit", "pista/puente_pilar", "modulo", datos={"L": 3.0, "D": 3.4, "H": 12.2, "zf": 0.0}, **G)
def puente_pilar():
    """Pilar con la escalera cerrada (vidrio y montantes), de x −1,5 a 1,5 y z −1,7 a 1,7 (centro en el eje del
    tablero, que se apoya arriba)."""
    caja((2.6, 1.3, 2.6), base=(0, -1.0, 0), mat="HORMIGON", pat="hormigon")
    caja((1.4, PH, 1.4), base=(0, 0.3, 0), mat="BLANCO")  # núcleo del ascensor
    caja((1.5, 0.8, 1.5), base=(0, PH - 0.5, 0), mat="ACENTO")
    # caja de la escalera adosada por fuera (−z), con el vidrio que deja ver los tramos
    caja((2.6, PH + 1.7, 1.6), base=(0, 0.3, -1.4), mat="CRISTAL", pat="cristal")
    caja((2.8, 0.35, 1.8), base=(0, PH + 2.0, -1.4), mat="GRIS_OSCURO", pat="cubierta")
    caja((2.8, 0.35, 3.4), base=(0, PH + 2.0, 0), mat="GRIS_OSCURO", pat="cubierta")
    with detalle(1):
        for x in (-1.3, 1.3):
            caja((0.15, PH + 1.7, 0.15), base=(x, 0.3, -2.18), mat="GRIS_OSCURO")
        for y in (3.4, 6.5):
            caja((2.65, 0.25, 1.62), base=(0, y, -1.4), mat="GRIS_OSCURO")
        caja((1.0, 2.2, 0.06), base=(0, 0.3, -2.22), mat="GRIS_OSCURO")  # puerta
    with detalle(2):
        # tramos de escalera dentro (diagonales)
        for k, y in enumerate((0.3, 3.4, 6.5)):
            s = 1 if k % 2 == 0 else -1
            viga((-1.1 * s, y + 0.2, -1.4), (1.1 * s, y + 3.0, -1.4), 0.25, mat="GRIS")


TAB = 20.0  # luz de referencia del tablero (x de 0 a TAB)


@pieza("kit", "pista/puente_tablero", "modulo", datos={"L": TAB, "D": 2.2, "H": 12.2, "zf": 0.0})
def puente_tablero():
    """Tablero: viga cajón con los dos rótulos (RÓTULO_1 hacia −z, a los coches que llegan; RÓTULO_2 hacia +z),
    pasarela acristalada encima y cubierta. x de 0 (izquierda) a 20 (derecha), z a lo largo de la pista."""
    y0, y1, y2, y3 = 6.9, PH, PH + 1.95, PH + 2.2
    caja((TAB, y1 - y0, 1.7), base=(TAB / 2, y0, 0), mat="GRIS_OSCURO")
    cuad((0, y0 + 0.15, -0.86), (TAB, y0 + 0.15, -0.86), (TAB, y1 - 0.1, -0.86), (0, y1 - 0.1, -0.86), mat="RÓTULO_1", pat="rotulo")
    cuad((TAB, y0 + 0.15, 0.86), (0, y0 + 0.15, 0.86), (0, y1 - 0.1, 0.86), (TAB, y1 - 0.1, 0.86), mat="RÓTULO_2", pat="rotulo")
    # canto del color del circuito arriba y abajo de los rótulos
    for z in (-0.88, 0.88):
        caja((TAB, 0.14, 0.04), base=(TAB / 2, y0, z), mat="ACENTO")
        caja((TAB, 0.12, 0.04), base=(TAB / 2, y1 - 0.12, z), mat="ACENTO")
    # pasarela: paños de vidrio a los lados y cubierta curva (dos faldones)
    for z in (-0.8, 0.8):
        cuad((0, y1, z), (TAB, y1, z), (TAB, y2, z), (0, y2, z), mat="CRISTAL", pat="cristal")
    cuad((0, y2, -0.95), (TAB, y2, -0.95), (TAB, y3, 0), (0, y3, 0), mat="BLANCO", pat="cubierta")
    cuad((0, y3, 0), (TAB, y3, 0), (TAB, y2, 0.95), (0, y2, 0.95), mat="BLANCO", pat="cubierta")
    with detalle(1):
        # montantes de la pasarela cada 2,5 m y el canto de la cubierta
        for k in range(9):
            x = k * TAB / 8
            for z in (-0.82, 0.82):
                viga((x, y1, z), (x, y2, z), 0.08, mat="GRIS_OSCURO")
        for z in (-0.97, 0.97):
            viga((0, y2, z), (TAB, y2, z), 0.08, mat="GRIS_OSCURO")
    with detalle(2):
        # focos bajo el tablero, que iluminan los rótulos de noche
        for k in range(4):
            x = (k + 0.5) * TAB / 4
            for z in (-1.15, 1.15):
                caja((0.5, 0.12, 0.25), centro=(x, y0 - 0.05, z), mat="LUZ", pat="foco")


# =====================================================================================================
# Pórtico de salida (malla propia, a escala real). x a lo largo de la pista (la parrilla en −x), z a lo ancho.
# =====================================================================================================
PORT_H0 = 12.0  # medio ancho de referencia (el juego estira |z| entre 2,5 y PORT_H0 - 0,6 al de cada pista)


@pieza("kit", "pista/portico_salida", "modulo", datos={"L": 2.0, "D": 2 * PORT_H0 + 1.4, "H": 8.6, "h0": PORT_H0, "zc": 2.5},
       enterrado=0.3)
def portico_salida():
    h = PORT_H0
    for s in (-1, 1):
        z = s * h
        caja((1.4, 0.6, 1.4), base=(0, -0.3, z), mat="HORMIGON")  # zapata
        # pilar de dos montantes con presillas
        for dz in (-0.25, 0.25):
            viga((0, 0.3, z + dz), (0, 7.4, z + dz), 0.3, mat="GRIS_OSCURO")
        for y in (1.5, 3.0, 4.5):
            viga((0, y, z - 0.25), (0, y, z + 0.25), 0.12, mat="GRIS_OSCURO")
    # viga principal (cajón) y la viga de celosía de arriba
    caja((0.55, 0.75, 2 * h + 0.8), base=(0, 6.2, 0), mat="GRIS_OSCURO")
    caja((0.6, 0.1, 2 * h + 0.8), base=(0, 6.95, 0), mat="ACENTO")
    viga((0, 8.1, -h - 0.3), (0, 8.1, h + 0.3), 0.18, mat="GRIS_OSCURO")
    for s in (-1, 1):
        viga((0, 7.05, s * h), (0, 8.1, s * h), 0.18, mat="GRIS_OSCURO")
    # cajas de las luces (cinco, mirando a la parrilla) con su visera, donde map3d.ts pone las luces
    for k in range(-2, 3):
        z = k * 0.8
        caja((0.25, 1.0, 0.5), centro=(-0.3, 5.9, z), mat="NEGRO")
        caja((0.3, 0.05, 0.5), centro=(-0.5, 6.32, z), mat="NEGRO")
        caja((0.3, 0.05, 0.5), centro=(-0.5, 5.88, z), mat="NEGRO")
    # panel central sobre las luces (oscuro, como el de las pantallas de los tiempos)
    caja((0.2, 1.3, 4.4), centro=(-0.1, 7.45, 0), mat="PANTALLA")
    with detalle(1):
        # diagonales de la viga de celosía
        n = 12
        for k in range(n):
            za, zb = -h + 2 * h * k / n, -h + 2 * h * (k + 1) / n
            viga((0, 7.05, za), (0, 8.1, zb), 0.08, mat="GRIS")
        # cámaras de tele en lo alto de un pilar y la escalera del otro
        caja((0.5, 0.45, 0.8), base=(0, 8.2, h - 0.6), mat="NEGRO")
        for k in range(8):
            viga((0.3, 0.8 + k * 0.8, -h - 0.15), (0.3, 0.8 + k * 0.8, -h + 0.15), 0.04, mat="METAL")


# =====================================================================================================
# Soporte de los carteles de frenada (malla propia): patas, marco y riostras, en la caja del cartel
# =====================================================================================================


@pieza("kit", "pista/cartel_frenada", "mueble", datos={"L": 0.14, "D": 1.0, "H": 1.0}, enterrado=0.26)
def cartel_frenada():
    """El cartel (la cara con el número) es la caja x −0,07..0,07, y 0..1, z −0,5..0,5 que ya dibuja map3d.ts; aquí
    va lo de alrededor: marco, dos patas hasta el suelo (y = −0,25), riostra por detrás y las zapatas."""
    for z in (-0.38, 0.38):
        caja((0.08, 0.5, 0.06), base=(0.11, -0.25, z), mat="GRIS_OSCURO")  # patas
        caja((0.2, 0.06, 0.16), base=(0.11, -0.25, z), mat="HORMIGON")  # zapatas
        viga((0.11, 0.05, z), (0.32, -0.25, z), 0.035, mat="GRIS_OSCURO")  # riostras
    # marco: cuatro listones alrededor de la cara, un poco más gruesos que el cartel
    caja((0.18, 0.05, 1.06), base=(0, -0.05, 0), mat="GRIS_OSCURO")
    caja((0.18, 0.05, 1.06), base=(0, 1.0, 0), mat="GRIS_OSCURO")
    for z in (-0.515, 0.515):
        caja((0.18, 1.1, 0.03), base=(0, -0.05, z), mat="GRIS_OSCURO")
    caja((0.04, 0.9, 0.9), base=(0.11, 0.05, 0), mat="GRIS")  # chapa de atrás


# =====================================================================================================
# Bloque 4b: lo que monta trackKit.ts (mallas propias, a escala real, con el origen en el centro de la base).
# El color de ACENTO lo pone el juego: el amarillo de las grúas y el color del circuito en el resto.
# =====================================================================================================


@pieza("kit", "pista/soporte_led", "mueble", datos={"L": 0.5, "D": 2.3, "H": 4.6}, enterrado=0.3)
def soporte_led():
    """Soporte de un panel LED de banderas. Aquí el frente es +x (hacia los coches que llegan): la cara luminosa es la
    caja x 0,07..0,21, y 2,99..4,31, z −0,94..0,94 que dibuja trackKit.ts, y esto es lo de alrededor."""
    caja((0.6, 0.3, 0.6), base=(-0.05, -0.3, 0), mat="HORMIGON")  # dado
    caja((0.4, 0.06, 0.4), base=(-0.05, 0.0, 0), mat="GRIS_OSCURO")  # placa
    viga((-0.05, 0.06, 0), (-0.05, 2.75, 0), 0.2, mat="GRIS_OSCURO")  # mástil
    # carcasa (detrás de la cara) y el marco que la rodea
    caja((0.3, 1.6, 2.16), base=(-0.08, 2.85, 0), mat="NEGRO")
    caja((0.12, 0.12, 2.16), base=(0.13, 2.85, 0), mat="GRIS_OSCURO")
    caja((0.12, 0.12, 2.16), base=(0.13, 4.33, 0), mat="GRIS_OSCURO")
    for z in (-1.02, 1.02):
        caja((0.12, 1.6, 0.12), base=(0.13, 2.85, z), mat="GRIS_OSCURO")
    # visera contra el sol
    cuad((0.55, 4.45, -1.08), (0.55, 4.45, 1.08), (-0.2, 4.6, 1.08), (-0.2, 4.6, -1.08), mat="GRIS_OSCURO")
    with detalle(1):
        # caja eléctrica en el mástil y tornapuntas de la carcasa
        caja((0.25, 0.5, 0.35), base=(-0.25, 1.0, 0), mat="GRIS")
        for z in (-0.6, 0.6):
            viga((-0.05, 2.2, 0), (-0.15, 2.9, z), 0.06, mat="GRIS_OSCURO")
        cilindro(0.06, 0.12, base=(-0.05, 4.6, 0.8), mat="ROJO", lados=8)  # baliza


@pieza("kit", "pista/torre_clasificacion", "modulo", datos={"L": 2.6, "D": 2.6, "H": 16.6}, enterrado=0.5)
def torre_clasificacion():
    """Torre de la clasificación en la recta: las cuatro pantallas las pone trackKit.ts (planos de 1,42 × 11,4 m a
    0,78 m del eje, centrados en y = 8,6). Aquí van el fuste, los marcos de las pantallas, la base y la corona."""
    caja((2.6, 0.5, 2.6), base=(0, -0.5, 0), mat="HORMIGON")
    caja((2.3, 2.4, 2.3), base=(0, 0, 0), mat="GRIS_OSCURO")  # base con la puerta de servicio
    caja((1.5, 12.2, 1.5), base=(0, 2.4, 0), mat="NEGRO")  # fuste
    # montantes de las esquinas (los marcos de las pantallas) y franjas de arriba y abajo
    for sx in (-1, 1):
        for sz in (-1, 1):
            caja((0.14, 11.8, 0.14), base=(sx * 0.78, 2.7, sz * 0.78), mat="GRIS_OSCURO")
    for y in (2.55, 14.35):
        caja((1.72, 0.25, 1.72), base=(0, y, 0), mat="GRIS_OSCURO")
    # corona: cajón con la franja del color del circuito, cornisa y mástil con la luz
    caja((2.2, 1.0, 2.2), base=(0, 14.6, 0), mat="GRIS_OSCURO")
    caja((2.24, 0.45, 2.24), base=(0, 15.0, 0), mat="ACENTO")
    caja((2.4, 0.15, 2.4), base=(0, 15.6, 0), mat="GRIS_OSCURO")
    viga((0, 15.75, 0), (0, 16.6, 0), 0.08, mat="METAL")
    with detalle(1):
        caja((0.9, 2.0, 0.05), base=(0, 0, 1.17), mat="GRIS")  # puerta
        for z in (-1.17, 1.17):
            caja((1.8, 0.4, 0.05), base=(0, 1.8, z), mat="ACENTO")
        caja((0.2, 0.2, 0.2), base=(0, 16.6, 0), mat="ROJO")
    with detalle(2):
        # rejillas de ventilación de la base
        for sx in (-1, 1):
            caja((0.05, 0.6, 1.2), base=(sx * 1.16, 0.5, 0), mat="NEGRO")


@pieza("kit", "pista/pantalla_gigante", "modulo", datos={"L": 13.4, "D": 3.0, "H": 14.4}, enterrado=1.0)
def pantalla_gigante():
    """Pantalla gigante: la imagen la pone trackKit.ts (plano de 11,6 × 5,6 m centrado en x = 0, y = 9,8, z = 0,42,
    mirando a +z). Aquí van el marco, las dos patas de celosía, la pasarela de atrás y el remate."""
    for x in (-5.4, 5.4):
        caja((1.6, 1.3, 1.6), base=(x, -1.0, 0), mat="HORMIGON", pat="hormigon")
        _celosia(x - 0.45, x + 0.45, 0.3, 6.9, -0.45, 0.45, mat="GRIS_OSCURO")
    # cajón de la pantalla y el bisel alrededor de la imagen
    caja((12.6, 6.4, 0.7), base=(0, 6.6, -0.05), mat="NEGRO")
    caja((12.6, 0.4, 0.12), base=(0, 6.6, 0.36), mat="GRIS_OSCURO")
    caja((12.6, 0.4, 0.12), base=(0, 12.6, 0.36), mat="GRIS_OSCURO")
    for x in (-6.1, 6.1):
        caja((0.4, 6.4, 0.12), base=(x, 6.6, 0.36), mat="GRIS_OSCURO")
    # remate con el color del circuito y el canto de abajo
    caja((12.9, 0.5, 0.95), base=(0, 13.0, 0), mat="ACENTO")
    caja((12.9, 0.2, 1.1), base=(0, 13.5, 0), mat="GRIS_OSCURO")
    with detalle(1):
        # pasarela de mantenimiento por detrás, con barandilla, y la escalera de una pata
        caja((12.6, 0.08, 1.0), base=(0, 6.5, -0.9), mat="METAL")
        viga((-6.3, 7.6, -1.38), (6.3, 7.6, -1.38), 0.05, mat="METAL")
        for k in range(7):
            viga((-6.3 + k * 2.1, 6.58, -1.38), (-6.3 + k * 2.1, 7.6, -1.38), 0.04, mat="METAL")
        for k in range(7):
            viga((5.0, 0.6 + k * 0.9, -0.65), (5.8, 0.6 + k * 0.9, -0.65), 0.04, mat="METAL")
        # tornapuntas de las patas
        for x in (-5.4, 5.4):
            viga((x, 0.3, -2.4), (x, 6.0, -0.4), 0.16, mat="GRIS_OSCURO")
            caja((0.8, 0.6, 0.8), base=(x, -0.3, -2.4), mat="HORMIGON")
    with detalle(2):
        # focos bajo el remate y cajas de equipos detrás
        for x in (-4.0, 0.0, 4.0):
            caja((0.6, 0.15, 0.3), centro=(x, 12.95, 0.6), mat="LUZ", pat="foco")
        caja((1.8, 1.0, 0.5), base=(-2.5, 7.0, -0.65), mat="GRIS")
        caja((1.8, 1.0, 0.5), base=(2.5, 7.0, -0.65), mat="GRIS")


def _rueda(x, z, r=0.55, ancho=0.5):
    cilindro(r, ancho, base=(x, r, z), mat="NEGRO", lados=10, tumbado="z")
    with detalle(2):
        cilindro(r * 0.5, ancho + 0.04, base=(x, r, z), mat="GRIS", lados=8, tumbado="z")


@pieza("kit", "pista/grua", "modulo", datos={"L": 3.0, "D": 13.0, "H": 8.2})
def grua():
    """Grúa telescópica de rescate aparcada junto a una frenada: chasis de dos ejes con estabilizadores, cabina, torreta
    y la pluma levantada hacia la escapatoria (+z). ACENTO es su amarillo."""
    # chasis, ruedas y estabilizadores apoyados
    caja((2.5, 0.8, 6.4), base=(0, 0.75, 0), mat="GRIS_OSCURO")
    for z in (-2.1, 2.0):
        for x in (-1.15, 1.15):
            _rueda(x, z)
    for z in (-2.9, 2.8):
        caja((3.6, 0.25, 0.35), base=(0, 0.9, z), mat="ACENTO")
        for x in (-1.75, 1.75):
            caja((0.25, 0.9, 0.25), base=(x, 0.1, z), mat="GRIS_OSCURO")
            caja((0.6, 0.1, 0.6), base=(x, 0.0, z), mat="GRIS_OSCURO")
    # carrocería, cabina (delante, +z) con su cristal y el contrapeso atrás
    caja((2.5, 1.0, 3.6), base=(0, 1.55, -1.2), mat="ACENTO")
    caja((2.3, 1.5, 1.8), base=(0, 1.55, 2.2), mat="ACENTO")
    caja((2.2, 0.75, 0.06), base=(0, 2.1, 3.12), mat="CRISTAL", pat="cristal")
    for x in (-1.16, 1.16):
        caja((0.06, 0.7, 1.1), base=(x, 2.15, 2.3), mat="CRISTAL", pat="cristal")
    caja((2.4, 1.1, 1.0), base=(0, 2.55, -2.6), mat="GRIS_OSCURO")
    # torreta y pluma telescópica (tres tramos) levantada unos 25° hacia +z
    caja((1.6, 0.6, 1.6), base=(0, 2.55, -1.2), mat="GRIS_OSCURO")
    a = math.radians(25)
    p0 = (0, 3.6, -1.6)
    for k, (L, g) in enumerate(((6.0, 0.8), (4.0, 0.6), (3.0, 0.45))):
        o = sum((6.0, 4.0, 3.0)[:k]) - 0.6 * k
        a0 = (0, p0[1] + math.sin(a) * o, p0[2] + math.cos(a) * o)
        a1 = (0, p0[1] + math.sin(a) * (o + L), p0[2] + math.cos(a) * (o + L))
        viga(a0, a1, g, mat="ACENTO" if k == 0 else "GRIS")
    viga((0, 2.9, -0.2), (0, 3.6 + math.sin(a) * 3.0, -1.6 + math.cos(a) * 3.0), 0.35, mat="GRIS_OSCURO")  # pistón
    with detalle(1):
        # gancho colgando de la punta, baliza ámbar en la cabina y franjas de aviso del contrapeso
        tip = (0, p0[1] + math.sin(a) * 11.8, p0[2] + math.cos(a) * 11.8)
        viga(tip, (0, tip[1] - 2.4, tip[2]), 0.04, mat="NEGRO")
        caja((0.35, 0.45, 0.3), base=(0, tip[1] - 2.85, tip[2]), mat="ROJO")
        caja((0.4, 0.2, 0.4), base=(0.6, 3.05, 2.2), mat="LUZ", pat="foco")
        caja((2.42, 0.25, 0.05), base=(0, 2.7, -3.12), mat="ROJO")


@pieza("kit", "pista/grua_base", "mueble", datos={"L": 4.4, "D": 2.8, "H": 3.2})
def grua_base():
    """Grúa de orugas que retira los coches tras un accidente (map3d.ts). La pluma y el cable los dibuja el juego en
    cada fotograma desde el pivote (0, 2,6, 0) hasta el coche. x a lo largo, z a lo ancho; la cabina va en +x, +z."""
    for z in (-1.0, 1.0):
        caja((4.3, 0.75, 0.65), base=(0, 0.0, z), mat="NEGRO")  # orugas
        for x in (-1.85, 1.85):
            cilindro(0.36, 0.67, base=(x, 0.37, z), mat="GRIS_OSCURO", lados=10, tumbado="z")
    caja((3.4, 0.4, 1.4), base=(0, 0.3, 0), mat="GRIS_OSCURO")  # bastidor
    caja((3.2, 1.3, 2.3), base=(-0.1, 0.75, 0), mat="ACENTO")  # superestructura
    caja((1.2, 1.0, 2.3), base=(-1.35, 0.75, 0), mat="GRIS_OSCURO")  # contrapeso
    caja((1.3, 1.25, 1.0), base=(1.05, 2.05, 0.6), mat="ACENTO")  # cabina
    caja((0.06, 0.7, 0.85), base=(1.71, 2.4, 0.6), mat="CRISTAL", pat="cristal")
    caja((1.0, 0.7, 0.06), base=(1.05, 2.4, 1.11), mat="CRISTAL", pat="cristal")
    caja((0.9, 0.55, 0.9), base=(0, 2.05, -0.3), mat="GRIS_OSCURO")  # pivote de la pluma
    with detalle(1):
        caja((0.3, 0.18, 0.3), base=(1.05, 3.3, 0.6), mat="LUZ", pat="foco")  # baliza
        caja((1.22, 0.2, 2.32), base=(-1.35, 1.4, 0), mat="ROJO")  # franja del contrapeso


@pieza("kit", "pista/caseta", "modulo", datos={"L": 3.4, "D": 2.6, "H": 3.0, "zf": 0.0}, **G)
def caseta():
    """Caseta de servicio prefabricada (con la puerta y la ventana mirando a la pista, +z) que va junto a algunos
    puestos de comisarios: módulo con su zócalo, cubierta con vuelo, aire acondicionado y extintor."""
    caja((3.2, 1.25, 2.4), base=(0, -1.0, 0), mat="HORMIGON", pat="hormigon")
    caja((3.0, 2.5, 2.2), base=(0, 0.25, 0), mat="BLANCO")
    caja((3.4, 0.2, 2.6), base=(0, 2.75, 0), mat="GRIS_OSCURO", pat="cubierta")
    caja((3.42, 0.15, 0.05), base=(0, 2.6, 1.12), mat="ACENTO")
    caja((0.9, 2.0, 0.05), base=(-0.8, 0.25, 1.11), mat="GRIS")  # puerta
    caja((1.1, 0.8, 0.05), base=(0.7, 1.2, 1.11), mat="CRISTAL", pat="cristal")
    with detalle(1):
        caja((0.8, 0.6, 0.35), base=(0.7, 1.6, -1.28), mat="GRIS")  # máquina de aire
        for k in range(2):
            caja((0.8, 0.12, 0.3), base=(-0.8, 0.0 - k * 0.15 + 0.13, 1.35 + k * 0.3), mat="HORMIGON")  # escalones
    with detalle(2):
        cilindro(0.1, 0.5, base=(1.35, 0.25, 1.2), mat="ROJO", lados=8)
        caja((0.25, 0.12, 0.25), base=(-0.8, 2.3, 1.2), mat="LUZ", pat="foco")
