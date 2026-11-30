"""Gradas de los circuitos (bloque 1 de PLAN-BLENDER.md).

Tramos de 10 m que map3d.ts encadena a lo largo de cada grada (y estira un poco para seguir la curva), más los
extremos que cierran la fila. Entran por el propBuilder de map3d.ts, así que:
  - el público lo pinta el sombreador en las caras con material PÚBLICO (pat 1), con el color de cada grada;
  - los rótulos (RÓTULO_n) llevan las marcas de la lámina de rótulos;
  - ACENTO es el color de la grada (faldón de la cubierta);
  - _LOD dice qué se ve siempre (0), solo de cerca (1) o de cerca con calidad alta (2).

Coordenadas propias de las gradas (además de las del contrato): x de 0 a 10 a lo largo de la pista, frente
(lado de la pista) en z = 0 y fondo hacia z = -D; el zócalo baja a y = -2,5 para no dejar huecos con el terreno.
El juego escala alto y fondo a cada grada (D y H de cada sitio), así que las medidas de aquí son las de referencia.
"""
from kit import caja, cuad, viga, ancla, detalle, pieza

L = 10.0  # largo de un tramo
G = dict(enterrado=2.5)


def _pend(t, D, H):
    """Punto (y, z) del graderío a la fracción t (0 delante, 1 detrás)."""
    return 2.4 + t * (H - 2.4), -0.5 + t * (-D + 0.5)


def _base(D, H, rotulo=True, zocalo=-2.5):
    """Muro delantero, graderío con público y muro trasero (lo de todas las gradas de obra)."""
    caja((L, 2.4 - zocalo, 0.5), base=(L / 2, zocalo, -0.25), mat="HORMIGON", pat="hormigon")
    cuad((0, 2.4, -0.5), (L, 2.4, -0.5), (L, H, -D), (0, H, -D), mat="PÚBLICO", pat="publico")
    caja((L, H + 1.2 - zocalo, 0.5), base=(L / 2, zocalo, -D - 0.25), mat="HORMIGON", pat="hormigon")
    if rotulo:
        with detalle(1):
            caja((L, 1.6, 0.04), base=(L / 2, 0.55, 0.02), mat="RÓTULO_1", pat="rotulo")


def _vomitorio(x, t, D, H):
    """Boca de acceso en el graderío: un portal bajo y oscuro (de lejos no debe parecer un bloque suelto)."""
    y, z = _pend(t, D, H)
    caja((2.0, 1.9, 1.6), base=(x, y - 0.9, z - 0.8), mat="GRIS_OSCURO")
    caja((1.4, 1.7, 0.06), base=(x, y - 0.85, z + 0.01), mat="NEGRO")


def _barandilla(y, z, x0=0.0, x1=L, postes=4):
    viga((x0, y, z), (x1, y, z), 0.06, mat="METAL")
    with detalle(2):
        for i in range(postes):
            x = x0 + (i + 0.5) * (x1 - x0) / postes
            viga((x, y - 1.0, z), (x, y, z), 0.05, mat="METAL")


# =====================================================================================================
# Moderna: hormigón y acero, cubierta en voladizo colgada de mástiles con tirantes (Yas Marina, Lusail, Austin…)
# =====================================================================================================
DM, HM = 16.0, 10.0


@pieza("kit", "gradas/moderna_tramo", "modulo", datos={"L": L, "D": DM, "H": HM}, **G)
def moderna_tramo():
    D, H = DM, HM
    _base(D, H)
    zF, yF, zB, yB = -0.28 * D, H + 4.1, -(D + 0.9), H + 5.4
    cuad((0, yF, zF), (L, yF, zF), (L, yB, zB), (0, yB, zB), mat="BLANCO", pat="cubierta")
    caja((L, 0.9, 0.4), centro=(L / 2, yF - 0.1, zF), mat="ACENTO")
    caja((L, 0.8, 0.4), centro=(L / 2, yB - 0.05, zB), mat="ACENTO")
    viga((L / 2, yF + 0.1, zF), (L / 2, yB + 0.4, zB), 0.5, mat="GRIS_OSCURO")  # costilla sobre la cubierta
    with detalle(1):
        cuad((0, yF - 0.35, zF), (L, yF - 0.35, zF), (L, yB - 0.35, zB), (0, yB - 0.35, zB), mat="GRIS_OSCURO")
        caja((L, 0.4, 0.3), centro=(L / 2, yF - 0.75, zF + 0.1), mat="GRIS_OSCURO")
        for x in (2.5, 7.5):
            caja((0.5, yB - 0.2 - (H + 1.2), 0.5), base=(x, H + 1.2, -D - 0.25), mat="GRIS", pat="hormigon")
        _vomitorio(2.5, 0.2, D, H)
        caja((L, 2.4, 0.06), base=(L / 2, H - 3.2, -D - 0.53), mat="CRISTAL", pat="cristal")  # galería trasera
        _barandilla(3.4, -0.45)
    with detalle(2):
        # mástil sobre la costilla y tirantes a la punta de la cubierta y al suelo de atrás
        top = (L / 2, yB + 5.5, zB + 0.6)
        viga((L / 2, yB, zB + 0.6), top, 0.3, mat="GRIS")
        viga(top, (L / 2, yF + 0.1, zF + 0.6), 0.06, mat="GRIS_OSCURO")
        viga(top, (L / 2, (yF + yB) / 2 + 0.1, (zF + zB) / 2), 0.06, mat="GRIS_OSCURO")
        viga(top, (L / 2, H - 1.5, zB - 6), 0.06, mat="GRIS_OSCURO")
        viga((L / 2, H - 1.5, zB - 6), (L / 2, -2.5, zB - 6), 0.16, mat="GRIS")
        for tt in (0.33, 0.66):
            y, z = yF + (yB - yF) * tt - 0.55, zF + (zB - zF) * tt
            caja((L, 0.12, 0.12), centro=(L / 2, y, z), mat="GRIS_OSCURO")
        for x in (2.5, 7.5):
            caja((0.6, 0.3, 0.3), centro=(x, yF - 1.0, zF - 0.6), mat="LUZ", pat="foco")
    ancla("SIG", (L, 0, 0))


# =====================================================================================================
# Clásica: hormigón visto, columnas delante y tejado de chapa a un agua (Monza, Silverstone, Spa, Interlagos…)
# =====================================================================================================
DC, HC = 14.0, 9.0


@pieza("kit", "gradas/clasica_tramo", "modulo", datos={"L": L, "D": DC, "H": HC}, **G)
def clasica_tramo():
    D, H = DC, HC
    _base(D, H)
    # tejado de chapa a un agua sobre las filas de atrás: desde arriba se sigue viendo el público de delante
    tC = 0.38
    yC, zC = _pend(tC, D, H)
    zF, yF, zB, yB = zC, H + 3.4, -(D + 0.6), H + 4.6
    cuad((0, yF, zF), (L, yF, zF), (L, yB, zB), (0, yB, zB), mat="METAL", pat="cubierta")
    caja((L, 0.55, 0.15), centro=(L / 2, yF - 0.1, zF + 0.05), mat="ACENTO")
    viga((L / 2, yC, zF - 0.1), (L / 2, yF - 0.2, zF - 0.1), 0.34, mat="GRIS_OSCURO")  # columna (una cada 10 m)
    with detalle(1):
        cuad((0, yF - 0.2, zF), (L, yF - 0.2, zF), (L, yB - 0.2, zB), (0, yB - 0.2, zB), mat="GRIS_OSCURO")
        caja((L, 0.45, 0.25), centro=(L / 2, yF - 0.5, zF - 0.1), mat="GRIS_OSCURO")
        # jabalcones de la columna a la viga del tejado y vigas de atrás a delante
        viga((L / 2, yF - 2.0, zF - 0.1), (L / 2 - 2.0, yF - 0.4, zF - 0.1), 0.16, mat="GRIS_OSCURO")
        viga((L / 2, yF - 2.0, zF - 0.1), (L / 2 + 2.0, yF - 0.4, zF - 0.1), 0.16, mat="GRIS_OSCURO")
        viga((L / 2, yF - 0.35, zF - 0.1), (L / 2, yB - 0.35, zB), 0.2, mat="GRIS_OSCURO", alto=0.45)
        _vomitorio(2.5, 0.2, D, H)
        for x in (2.0, 5.0, 8.0):
            caja((1.6, 1.2, 0.06), base=(x, H - 2.4, -D - 0.53), mat="CRISTAL", pat="cristal")
        _barandilla(3.4, -0.45)
    with detalle(2):
        caja((L, 0.18, 0.25), centro=(L / 2, yF - 0.05, zF + 0.25), mat="GRIS")  # canalón
        for x in (2.5, 7.5):
            caja((0.5, 0.3, 0.25), centro=(x, yF - 0.75, zF - 0.4), mat="LUZ", pat="foco")
    ancla("SIG", (L, 0, 0))


# =====================================================================================================
# Temporal: graderío de andamio con lonas, para los circuitos urbanos (Mónaco, Singapur, Bakú, Las Vegas…)
# =====================================================================================================
DT, HT = 10.0, 8.0


@pieza("kit", "gradas/temporal_tramo", "modulo", datos={"L": L, "D": DT, "H": HT}, **G)
def temporal_tramo():
    D, H = DT, HT
    # valla de publicidad delante (se ve siempre: es lo que da carácter a las urbanas)
    caja((L, 3.4, 0.12), base=(L / 2, -1.0, -0.06), mat="RÓTULO_1", pat="rotulo")
    cuad((0, 2.4, -0.5), (L, 2.4, -0.5), (L, H, -D), (0, H, -D), mat="PÚBLICO", pat="publico")
    # cara de debajo del graderío (chapa) y la lona de atrás
    cuad((0, 2.1, -0.5), (L, 2.1, -0.5), (L, H - 0.3, -D), (0, H - 0.3, -D), mat="GRIS_OSCURO")
    caja((L, 2.2, 0.05), base=(L / 2, H - 0.8, -D - 0.08), mat="RÓTULO_2", pat="rotulo")
    for x in (0.1, 5.0):
        viga((x, 0, -D), (x, H + 1.1, -D), 0.14, mat="METAL")
    viga((0, H + 1.1, -D), (L, H + 1.1, -D), 0.08, mat="METAL")
    with detalle(1):
        # bosque de tubos debajo del graderío
        for x in (0.1, 2.5, 5.0, 7.5):
            for t in (0.3, 0.65):
                y, z = _pend(t, D, H)
                viga((x, 0, z), (x, y - 0.3, z), 0.1, mat="METAL")
            viga((x, 1.2, -0.6), (x, 1.2, -D), 0.07, mat="METAL")
        viga((0, 0.2, -D), (L, 0.2, -D), 0.08, mat="METAL")
        viga((0, H * 0.5, -D), (L, H * 0.5, -D), 0.07, mat="METAL")
        _barandilla(H + 1.0, -D + 0.1)
    with detalle(2):
        for x0 in (0.1, 5.0):
            viga((x0, 0.2, -D), (x0 + 4.9, H * 0.5, -D), 0.06, mat="METAL")  # cruces de San Andrés
            viga((x0, H * 0.5, -D), (x0 + 4.9, 0.2, -D), 0.06, mat="METAL")
        for x in (2.5, 7.5):
            caja((0.08, 3.0, 0.08), base=(x, H + 1.1, -D), mat="METAL")
            caja((1.2, 0.8, 0.08), base=(x, H + 3.0, -D), mat="ACENTO")  # banderines
    ancla("SIG", (L, 0, 0))


# =====================================================================================================
# Principal: dos anfiteatros con palcos acristalados en medio y una gran cubierta (frente a los boxes)
# =====================================================================================================
DP, HP = 22.0, 15.0


@pieza("kit", "gradas/principal_tramo", "modulo", datos={"L": L, "D": DP, "H": HP}, **G)
def principal_tramo():
    D, H = DP, HP
    caja((L, 4.9, 0.5), base=(L / 2, -2.5, -0.25), mat="HORMIGON", pat="hormigon")
    yM, zM = 6.6, -8.0
    cuad((0, 2.4, -0.5), (L, 2.4, -0.5), (L, yM, zM), (0, yM, zM), mat="PÚBLICO", pat="publico")
    # palcos: cristalera retranqueada con su vuelo encima
    caja((L, 3.6, 0.1), base=(L / 2, yM, zM - 0.8), mat="CRISTAL", pat="cristal")
    caja((L, 0.5, 1.8), base=(L / 2, yM + 3.6, zM - 0.6), mat="BLANCO")
    caja((L, yM + 0.1, 0.4), base=(L / 2, 0, zM - 0.2), mat="HORMIGON", pat="hormigon")
    y2, z2 = yM + 4.1, zM - 1.5
    cuad((0, y2, z2), (L, y2, z2), (L, H, -D), (0, H, -D), mat="PÚBLICO", pat="publico")
    caja((L, H + 1.5 + 2.5, 0.6), base=(L / 2, -2.5, -D - 0.3), mat="HORMIGON", pat="hormigon")
    zF, yF, zB, yB = -3.0, H + 6.0, -(D + 1.0), H + 6.8
    cuad((0, yF, zF), (L, yF, zF), (L, yB, zB), (0, yB, zB), mat="BLANCO", pat="cubierta")
    caja((L, 1.4, 0.5), centro=(L / 2, yF - 0.3, zF), mat="ACENTO")
    caja((L, 1.0, 0.5), centro=(L / 2, yB - 0.2, zB), mat="ACENTO")
    for x in (2.5, 7.5):
        viga((x, yF + 0.1, zF), (x, yB + 0.4, zB), 0.45, mat="GRIS_OSCURO")
    with detalle(1):
        caja((L, 1.6, 0.04), base=(L / 2, 0.55, 0.02), mat="RÓTULO_1", pat="rotulo")
        cuad((0, yF - 0.5, zF), (L, yF - 0.5, zF), (L, yB - 0.5, zB), (0, yB - 0.5, zB), mat="GRIS_OSCURO")
        # cercha bajo la cubierta y pilares de atrás que la sostienen
        for x in (2.5, 7.5):
            viga((x, yF - 1.2, zF), (x, yB - 1.6, zB + 1.0), 0.25, mat="GRIS")
            viga((x, H + 1.5, -D - 0.3), (x, yB - 0.5, -D - 0.3), 0.6, mat="GRIS", pat="hormigon")
        caja((L, 0.9, 0.05), base=(L / 2, yM + 3.6 + 0.5, zM + 0.3), mat="CRISTAL", pat="cristal")  # antepecho
        caja((L, 3.0, 0.06), base=(L / 2, H - 4.5, -D - 0.63), mat="CRISTAL", pat="cristal")
        _barandilla(3.4, -0.45)
    with detalle(2):
        for x in (2.5, 7.5):
            for tt in (0.2, 0.45, 0.7):
                ya = yF - 0.5 + (yB - yF) * tt
                za = zF + (zB - zF) * tt
                yb2 = yF - 1.2 + (yB - 1.6 - yF + 1.2) * (tt + 0.12)
                zb2 = zF + (zB + 1.0 - zF) * (tt + 0.12)
                viga((x, ya, za), (x, yb2, zb2), 0.1, mat="GRIS")
        for x in (1.5, 5.0, 8.5):
            caja((0.7, 0.35, 0.35), centro=(x, yF - 1.3, zF - 0.6), mat="LUZ", pat="foco")
    ancla("SIG", (L, 0, 0))


# =====================================================================================================
# Extremos: cierran la fila por los lados (x de 0 a 3; la cara de x = 3 toca la grada)
# =====================================================================================================


@pieza("kit", "gradas/extremo_hormigon", "modulo", datos={"L": 3.0, "D": DM, "H": HM}, **G)
def extremo_hormigon():
    """Muro lateral de hormigón con la torre de escaleras detrás (moderna, clásica y principal)."""
    D, H = DM, HM
    for x in (2.6, 3.0):
        cuad((x, -2.5, 0), (x, 2.4, 0), (x, H + 1.2, -D - 0.5), (x, -2.5, -D - 0.5), mat="HORMIGON", pat="hormigon")
    cuad((2.6, 2.4, 0), (3.0, 2.4, 0), (3.0, H + 1.2, -D - 0.5), (2.6, H + 1.2, -D - 0.5), mat="HORMIGON")
    caja((2.6, H + 1.2 + 2.5, 4.5), base=(1.3, -2.5, -D + 1.75), mat="HORMIGON", pat="hormigon")
    with detalle(1):
        # escalera que sube por fuera del muro hasta la torre
        n = 8
        for i in range(n):
            t = (i + 1) / n
            y, z = _pend(t * 0.75, D, H)
            caja((2.2, 0.35, 1.4), base=(1.3, y - 0.35, z), mat="HORMIGON")
        caja((0.06, 1.6, 0.6), base=(0.15, H - 1.6, -D + 2.2), mat="CRISTAL", pat="cristal")
    with detalle(2):
        y0, z0 = _pend(0.1, D, H)
        y1, z1 = _pend(0.75, D, H)
        viga((0.25, y0 + 1.0, z0), (0.25, y1 + 1.0, z1), 0.05, mat="METAL")


@pieza("kit", "gradas/extremo_tubo", "modulo", datos={"L": 3.0, "D": DT, "H": HT}, **G)
def extremo_tubo():
    """Lateral de andamio con lona y escalera de tubo (gradas temporales)."""
    D, H = DT, HT
    cuad((3.0, -1.0, 0), (3.0, 2.4, 0), (3.0, H + 1.1, -D), (3.0, -1.0, -D), mat="LONA")
    for z in (-0.1, -D / 2, -D):
        y = 2.4 + (H - 2.4) * min(1.0, -z / D) + 1.1
        viga((2.9, 0, z), (2.9, y, z), 0.12, mat="METAL")
    with detalle(1):
        n = 7
        for i in range(n):
            t = (i + 1) / n
            y, z = _pend(t * 0.8, D, H)
            caja((2.0, 0.08, 1.0), base=(1.4, y - 0.4, z), mat="METAL")
        for z in (-1.0, -D / 2, -D + 0.5):
            viga((0.3, 0, z), (0.3, H + 1.0, z), 0.08, mat="METAL")
    with detalle(2):
        y0, z0 = _pend(0.1, D, H)
        y1, z1 = _pend(0.8, D, H)
        viga((0.3, y0 + 1.0, z0), (0.3, y1 + 1.0, z1), 0.05, mat="METAL")
