"""Piezas provisionales del paddock (bloque 0 de PLAN-BLENDER.md).

Volúmenes sencillos con las **medidas, anclas, materiales y suelo transitable (NAV) definitivos**, para que el
plan del paddock pueda montar escena, cámara, navegación e interacción antes de que lleguen las piezas buenas
(bloques P1 a P4). Cuando una pieza buena sustituya a una provisional, mantendrá su clave, medidas y anclas.
Ya no están aquí los muebles (P2, muebles.py), los interiores (P3, interiores.py), la fila de garajes y el camión
(bloque 2, boxes.py) ni el resto del exterior (P1, exterior.py): solo quedan las escenas de fuera de temporada (P4).

Coordenadas del juego: x derecha, y arriba, z hacia el frente de la pieza. Ver CONTRATO-RECURSOS.md.
"""
from kit import caja, cilindro, paredes, ancla, nav, en, pieza

P = dict(provisional=True)

# =====================================================================================================
# Muebles: los buenos (bloque P2) están en muebles.py y los interiores buenos (P3) en interiores.py. Las escenas de
# fuera de temporada (P4), todavía provisionales, usan aquí sus versiones de volúmenes de la mesa de reunión, el sofá
# y la barra (las mismas medidas y anclas que los buenos).
# =====================================================================================================


def m_barra():
    caja((4.0, 1.1, 0.6), base=(0, 0, 0), mat="MADERA")
    caja((4.1, 0.05, 0.7), base=(0, 1.1, 0), mat="BLANCO")
    caja((4.0, 2.2, 0.4), base=(0, 0, -1.4), mat="GRIS_OSCURO")
    ancla("SITIO_camarero", (0, 0, -0.75), mira=(0, 0, 0))
    for x in (-1.2, 0, 1.2):
        ancla("SITIO_de_pie", (x, 0, 0.75), mira=(x, 0, 0))


def m_sofa_reunion():
    caja((2.2, 0.42, 0.85), base=(0, 0, 0), mat="CUERO")
    caja((2.2, 0.45, 0.18), base=(0, 0.42, -0.34), mat="CUERO")
    for x in (-0.6, 0.6):
        ancla("SITIO_sentado", (x, 0, 0.15), mira=(x, 0, 2))


def m_mesa_reunion(uso="USO_mesa_reunion"):
    """Mesa de reunión de 4 plazas. `uso` es su ancla de menú (None: sin menú)."""
    caja((2.4, 0.06, 1.1), base=(0, 0.72, 0), mat="BLANCO")
    caja((0.2, 0.72, 0.6), base=(0, 0, 0), mat="METAL")
    for x in (-0.7, 0.7):
        for z, mz in ((-0.95, 0), (0.95, 0)):
            ancla("SITIO_sentado", (x, 0, z), mira=(x, 0, mz))
    if uso:
        ancla(uso, (0, 0, 1.5), mira=(0, 0, 0))


# =====================================================================================================
# Escenas de fuera de temporada (P4)
# =====================================================================================================


@pieza("paddock", "escenas/gala", "escena", **P)
def escena_gala():
    """Salón de la gala de fin de año (30 × 20 m): escenario con pantalla y mesas redondas por equipo."""
    paredes(30, 20, alto=6.0, puertas=[("frente", 0, 3.0, 3.0)], mat="GRIS_OSCURO", suelo="MOQUETA")
    caja((12, 0.8, 4.5), base=(0, 0, -7.5), mat="NEGRO")
    caja((10, 4.0, 0.2), base=(0, 1.5, -9.7), mat="PANTALLA")
    caja((0.8, 1.2, 0.6), base=(2.5, 0.8, -6.5), mat="EQUIPO_2")
    ancla("USO_escenario", (0, 0, -4.0), mira=(0, 0, -8))
    ancla("SITIO_presentador", (2.5, 0.8, -7.0), mira=(2.5, 0.8, 0))
    ancla("SITIO_premiado", (-1.0, 0.8, -7.0), mira=(-1.0, 0.8, 0))
    for fila in range(2):
        for col in range(5):
            x, z = -10 + col * 5, -1.0 + fila * 5.5
            cilindro(0.9, 0.05, base=(x, 0.74, z), mat="LONA", lados=16)
            cilindro(0.15, 0.74, base=(x, 0, z), mat="METAL", lados=8)
            import math
            for k in range(6):
                a = k * math.pi / 3
                px, pz = x + 1.4 * math.cos(a), z + 1.4 * math.sin(a)
                caja((0.45, 0.45, 0.45), base=(px, 0, pz), mat="NEGRO")
                ancla("SITIO_sentado", (px, 0, pz), mira=(x, 0, z))
    for x in (-13, 13):
        for z in (-8, 0, 8):
            caja((0.3, 0.2, 0.3), base=(x, 5.6, z), mat="LUZ")
    ancla("PUERTA_salida", (0, 0, 9.9), mira=(0, 0, 12))
    ancla("CAM_entrada", (0, 16, 18), mira=(0, 0, -2))
    nav((-14.8, -5.2, 14.8, 9.8), (-14.8, -9.8, -6.0, -5.2), (6.0, -9.8, 14.8, -5.2), (-6.0, -5.2, 6.0, -5.0))


@pieza("paddock", "escenas/mercado", "escena", **P)
def escena_mercado():
    """Salón de hotel para el mercado de fichajes (16 × 12 m): mesa de negociación, sofás y zona de espera."""
    paredes(16, 12, alto=3.4, puertas=[("frente", -5.0, 1.6)], mat="BLANCO", suelo="MOQUETA")
    with en((1.5, 0, -1.5)):
        m_mesa_reunion(uso="USO_mesa_negociacion")
    for x, g in ((-5.5, 0), (5.8, 180)):
        with en((x, 0, 3.8 if g == 0 else -4.6), g):
            m_sofa_reunion()
    caja((3.0, 1.8, 0.1), base=(1.5, 0.8, -5.9), mat="PANTALLA")
    with en((-6.0, 0, -4.8)):
        m_barra()
    ancla("PUERTA_salida", (-5.0, 0, 5.9), mira=(-5.0, 0, 8))
    ancla("CAM_entrada", (0, 10, 9), mira=(0, 0, -1))
    nav((-7.8, -3.5, 7.8, 5.8), (-1.5, -5.8, 7.8, -3.5))


@pieza("paddock", "escenas/presentacion", "escena", **P)
def escena_presentacion():
    """Escenario de la presentación del coche (24 × 18 m): plataforma giratoria, pantallas y zona de prensa."""
    paredes(24, 18, alto=7.0, puertas=[("frente", 0, 3.0, 3.5)], mat="NEGRO", suelo="GRIS_OSCURO")
    cilindro(3.2, 0.3, base=(0, 0, -3.0), mat="METAL", lados=32)
    ancla("COCHE", (0, 0.3, -3.0), mira=(0, 0.3, 6))
    ancla("USO_coche_presentacion", (0, 0, 1.5), mira=(0, 0, -3))
    for x in (-8, 0, 8):
        caja((6.5, 3.5, 0.2), base=(x, 1.5, -8.7), mat="PANTALLA")
    for x in (-3.5, 3.5):
        ancla("SITIO_piloto", (x, 0, -2.0), mira=(x, 0, 6))
    for fila in range(2):
        for col in range(7):
            x, z = -6 + col * 2, 3.5 + fila * 1.6
            caja((0.5, 0.45, 0.5), base=(x, 0, z), mat="GRIS")
            ancla("SITIO_periodista", (x, 0, z), mira=(0, 0, -3))
    for x in (-10, -5, 5, 10):
        caja((0.4, 0.4, 0.4), base=(x, 6.4, -2), mat="LUZ")
    ancla("PUERTA_salida", (0, 0, 8.9), mira=(0, 0, 11))
    ancla("CAM_entrada", (0, 12, 16), mira=(0, 0, -3))
    nav((-11.8, -8.6, 11.8, 8.8))
