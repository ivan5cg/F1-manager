"""Mobiliario arquitectónico del paddock (bloque P2 de PLAN-BLENDER.md).

Sustituyen a los muebles provisionales del bloque 0 con la **misma clave, medidas y anclas**, así que el paddock
cambia de aspecto sin tocar su código. Cada función construye el mueble con su base centrada en el origen y el
frente hacia +z; los interiores (interiores.py) los colocan con `en(pos, giro)` con la misma función.

Coordenadas del juego: x derecha, y arriba, z hacia el frente del mueble. Ver CONTRATO-RECURSOS.md.
Materiales del contrato que llevan: EQUIPO (mantas, mostrador, detalles), EQUIPO_2 (armarios, respaldos), RÓTULO_1
(planos, carteles, fondo de patrocinadores), PANTALLA, CRISTAL y LUZ.
"""
import math

from kit import caja, cilindro, cono, esfera, viga, ancla, en, pieza

# ------------------------------------------------------------------------------------------------ piezas sueltas


def _ruedecillas(xs, zs, r=0.035, alto=0.07):
    """Ruedas locas de un carro o una pizarra (centro de la rueda a la altura de su radio)."""
    for x in xs:
        for z in zs:
            cilindro(r, 0.03, base=(x, r, z), mat="NEGRO", lados=8, tumbado="x")
            caja((0.04, alto - r, 0.04), base=(x, r, z), mat="METAL")


def _monitor(x, y, z, ancho, alto, mira=1, mat_marco="NEGRO", pie=True):
    """Pantalla con su marco y su pie, mirando hacia +z (mira = 1) o -z (mira = -1). (x, y, z) es el centro de la base
    del marco; con pie, y es la altura de la mesa."""
    yb = y + (0.12 if pie else 0)
    if pie:
        caja((0.22, 0.012, 0.16), base=(x, y, z - mira * 0.02), mat="GRIS_OSCURO")
        caja((0.04, 0.14, 0.03), base=(x, y, z - mira * 0.04), mat="GRIS_OSCURO")
    caja((ancho, alto, 0.03), base=(x, yb, z), mat=mat_marco)
    caja((ancho - 0.04, alto - 0.04, 0.004), base=(x, yb + 0.02, z + mira * 0.017), mat="PANTALLA")


def _teclado(x, y, z, giro=0):
    with en((x, y, z), giro):
        caja((0.42, 0.02, 0.14), base=(0, 0, 0), mat="NEGRO")
        caja((0.06, 0.02, 0.09), base=(0.3, 0, 0.01), mat="NEGRO")


def _silla_prensa():
    """Silla apilable de sala de prensa o de comedor (sin anclas): frente hacia +z, respaldo atrás."""
    for x in (-0.2, 0.2):
        for z in (-0.19, 0.19):
            viga((x, 0, z), (x * 0.95, 0.45, z * 0.95), grosor=0.025, mat="METAL")
    caja((0.46, 0.05, 0.45), base=(0, 0.45, 0), mat="GRIS_OSCURO", bisel=0.015)
    for x in (-0.2, 0.2):
        viga((x, 0.45, -0.19), (x, 0.88, -0.23), grosor=0.025, mat="METAL")
    caja((0.44, 0.28, 0.035), base=(0, 0.62, -0.215), mat="GRIS_OSCURO", bisel=0.012)


def _maceta(x, z, alto=1.2, r=0.28):
    """Maceta con una planta (sin anclas)."""
    cono(r * 0.8, r, 0.45, base=(x, 0, z), mat="GRIS_OSCURO", lados=12)
    esfera(r * 1.35, (x, 0.45 + alto * 0.42, z), mat="PLANTA", estira_y=alto / (r * 2.7))


# ------------------------------------------------------------------------------------------------ garaje


def m_pizarra_reglajes():
    """Pizarra de reglajes con ruedas: el ingeniero apunta alturas, alerones y presiones."""
    for x in (-0.82, 0.82):
        caja((0.06, 0.05, 0.5), base=(x, 0.06, -0.05), mat="METAL")
        caja((0.05, 1.81, 0.05), base=(x, 0.09, -0.05), mat="METAL")
    _ruedecillas((-0.82, 0.82), (-0.24, 0.14), r=0.03, alto=0.06)
    caja((1.8, 1.1, 0.05), base=(0, 0.78, -0.02), mat="METAL", bisel=0.01)
    caja((1.72, 1.02, 0.012), base=(0, 0.82, 0.009), mat="BLANCO")
    caja((1.4, 0.025, 0.08), base=(0, 0.79, 0.045), mat="METAL")  # bandeja de rotuladores
    for i, m in enumerate(("EQUIPO", "NEGRO", "EQUIPO_2")):
        cilindro(0.012, 0.13, base=(-0.35 + i * 0.2, 0.83, 0.05), mat=m, lados=6, tumbado="x")
    # lo escrito: el coche visto desde arriba con las cotas, columnas de cifras y una hoja de reglajes
    caja((0.06, 0.62, 0.004), base=(-0.45, 1.0, 0.017), mat="GRIS_OSCURO")
    for y, w in ((1.58, 0.42), (1.48, 0.3), (1.27, 0.36), (1.06, 0.4)):
        caja((w, 0.035, 0.004), base=(-0.45, y, 0.017), mat="GRIS_OSCURO")
    for col in range(2):
        for fila in range(7):
            caja((0.22 - (fila % 3) * 0.04, 0.025, 0.004), base=(0.05 + col * 0.3, 1.64 - fila * 0.1, 0.017), mat="GRIS_OSCURO")
    caja((0.26, 0.36, 0.004), base=(0.66, 1.2, 0.017), mat="LONA")
    for x in (0.58, 0.74):
        caja((0.03, 0.03, 0.01), base=(x, 1.53, 0.02), mat="EQUIPO")
    caja((1.6, 0.05, 0.004), base=(0, 1.77, 0.017), mat="EQUIPO")
    ancla("USO_pizarra_reglajes", (0, 0, 1.0), mira=(0, 0, 0))


def m_pantallas_muro():
    """Puesto del muro de boxes: mueble del equipo con tres pantallas de tiempos y telemetría colgadas de una barra."""
    caja((3.0, 0.72, 0.78), base=(0, 0, -0.01), mat="GRIS_OSCURO", bisel=0.015)
    caja((2.9, 0.42, 0.01), base=(0, 0.12, 0.385), mat="EQUIPO_2")
    caja((2.9, 0.04, 0.01), base=(0, 0.6, 0.385), mat="EQUIPO")
    caja((3.0, 0.03, 0.8), base=(0, 0.72, 0), mat="NEGRO")
    for x in (-1.45, 1.45):
        caja((0.05, 0.75, 0.05), base=(x, 0.75, -0.3), mat="METAL")
    caja((3.0, 0.05, 0.05), base=(0, 1.45, -0.3), mat="METAL")
    for x in (-0.98, 0.0, 0.98):
        caja((0.04, 0.06, 0.04), base=(x, 1.39, -0.3), mat="METAL")
        _monitor(x, 0.87, -0.27, 0.92, 0.52, pie=False)
        _teclado(x, 0.75, 0.12)
    cilindro(0.008, 0.25, base=(0.45, 0.75, 0.0), mat="NEGRO", lados=5)  # micro de radio
    caja((0.1, 0.06, 0.06), base=(-0.5, 0.75, 0.25), mat="NEGRO")
    ancla("USO_pantallas_muro", (0, 0, 1.0), mira=(0, 0, 0))


def m_banco_motores():
    """Unidad de potencia en su carro de montaje, con el turbo, los escapes y el cajón de herramientas."""
    _ruedecillas((-0.9, 0.9), (-0.4, 0.4), r=0.05, alto=0.12)
    caja((2.0, 0.06, 1.0), base=(0, 0.12, 0), mat="METAL", bisel=0.01)
    caja((1.8, 0.5, 0.86), base=(0, 0.18, 0), mat="EQUIPO_2", bisel=0.01)
    for y in (0.3, 0.45, 0.58):
        caja((1.7, 0.012, 0.01), base=(0, y, 0.43), mat="GRIS")
        caja((0.25, 0.02, 0.012), base=(0, y + 0.03, 0.435), mat="METAL")
    caja((2.0, 0.04, 1.0), base=(0, 0.68, 0), mat="GRIS_OSCURO")
    # soportes del motor
    for x in (-0.45, 0.25):
        caja((0.08, 0.12, 0.5), base=(x, 0.72, 0), mat="METAL")
    # bloque en V, culatas y cárter
    caja((0.9, 0.3, 0.42), base=(-0.1, 0.8, 0), mat="METAL", bisel=0.02)
    for s in (-1, 1):
        caja((0.86, 0.16, 0.2), base=(-0.1, 1.08, s * 0.16), mat="GRIS_OSCURO", bisel=0.015)
        for i in range(3):
            viga((0.25, 1.05, s * (0.12 + i * 0.05)), (0.62, 0.92, s * (0.25 + i * 0.04)), grosor=0.035, mat="METAL")
    caja((0.5, 0.14, 0.26), base=(-0.15, 1.24, 0), mat="EQUIPO", bisel=0.02)  # caja de aire
    cilindro(0.06, 0.12, base=(-0.15, 1.38, 0), mat="NEGRO", lados=10)  # boca de admisión
    cilindro(0.12, 0.2, base=(0.62, 0.95, 0), mat="METAL", lados=12, tumbado="z")  # turbo
    cilindro(0.11, 0.28, base=(-0.74, 0.95, 0), mat="NEGRO", lados=10, tumbado="x")  # MGU-K
    caja((0.24, 0.18, 0.3), base=(-0.1, 0.78, 0.33), mat="NEGRO")  # electrónica
    for i, m in enumerate(("EQUIPO", "LUZ")):
        caja((0.04, 0.02, 0.01), base=(-0.16 + i * 0.1, 0.9, 0.48), mat=m)
    # cables y llaves sobre la tapa
    caja((0.3, 0.02, 0.05), base=(0.75, 0.72, 0.38), mat="METAL")
    caja((0.2, 0.02, 0.04), base=(0.72, 0.72, 0.3), mat="METAL")
    ancla("USO_banco_motores", (0, 0, 1.1), mira=(0, 0, 0))


def _neumatico(x, y, z, manta=True, r=0.33, alto=0.29, lados=16):
    """Un neumático tumbado (con su manta térmica del equipo, si manta) de y a y + alto."""
    if manta:
        cilindro(r, alto, base=(x, y, z), mat="EQUIPO", lados=lados)
        cilindro(r + 0.004, 0.05, base=(x, y + alto * 0.42, z), mat="EQUIPO_2", lados=lados)
        caja((0.06, 0.08, 0.02), base=(x + r * 0.7, y + alto * 0.3, z + r * 0.72), mat="NEGRO")  # conector
    else:
        cilindro(r, alto, base=(x, y, z), mat="NEGRO", lados=lados)
        cilindro(r - 0.01, 0.003, base=(x, y + alto, z), mat="GRIS_OSCURO", lados=lados)
        cilindro(r - 0.045, 0.004, base=(x, y + alto, z), mat="BLANCO", lados=lados)  # banda del compuesto
        cilindro(r - 0.065, 0.006, base=(x, y + alto, z), mat="NEGRO", lados=lados)


def m_carro_neumaticos():
    """Carro con un juego de cuatro neumáticos en sus mantas térmicas (del color del equipo)."""
    _ruedecillas((-0.42, 0.4), (-0.27, 0.27), r=0.04, alto=0.08)
    caja((1.0, 0.05, 0.7), base=(0, 0.08, 0), mat="METAL", bisel=0.01)
    for i in range(4):
        _neumatico(-0.12, 0.13 + i * 0.3, 0, manta=True, r=0.33, alto=0.3, lados=18)
    cilindro(0.2, 0.04, base=(-0.12, 1.33, 0), mat="EQUIPO_2", lados=14)  # tapa de la manta
    for z in (-0.3, 0.3):
        viga((0.46, 0.13, z), (0.46, 1.15, z), grosor=0.035, mat="METAL")
    viga((0.46, 1.15, -0.3), (0.46, 1.15, 0.3), grosor=0.035, mat="METAL")
    caja((0.1, 0.22, 0.14), base=(0.43, 0.78, 0), mat="NEGRO")  # control de las mantas
    caja((0.012, 0.03, 0.05), base=(0.485, 0.94, 0), mat="LUZ")
    ancla("USO_carro_neumaticos", (0, 0, 0.9), mira=(0, 0, 0))


def m_torre_neumaticos():
    """Torre de cuatro neumáticos montados (sin manta)."""
    for i in range(4):
        _neumatico(0, i * 0.3, 0, manta=False, r=0.33, alto=0.29, lados=14)
    cilindro(0.2, 0.01, base=(0, 1.19, 0), mat="METAL", lados=12)  # llanta del de arriba
    cilindro(0.05, 0.012, base=(0, 1.19, 0), mat="NEGRO", lados=8)


def m_mesa_telemetria():
    """Mesa de ingenieros con dos pantallas de telemetría (dos sitios sentados delante, en +z)."""
    caja((1.8, 0.04, 0.8), base=(0, 0.72, 0), mat="GRIS_OSCURO", bisel=0.01)
    for x in (-0.86, 0.86):
        caja((0.04, 0.72, 0.74), base=(x, 0, 0), mat="NEGRO")
    caja((1.68, 0.42, 0.02), base=(0, 0.25, -0.36), mat="EQUIPO_2")
    for x in (-0.45, 0.45):
        _monitor(x, 0.76, -0.24, 0.62, 0.27)
        _teclado(x, 0.76, 0.12)
    caja((0.16, 0.06, 0.12), base=(0.0, 0.76, 0.05), mat="NEGRO")  # radio
    caja((0.2, 0.02, 0.28), base=(-0.72, 0.76, 0.2), mat="BLANCO")  # papeles
    ancla("SITIO_sentado", (-0.45, 0, 0.75), mira=(-0.45, 0, 0))
    ancla("SITIO_sentado", (0.45, 0, 0.75), mira=(0.45, 0, 0))


def m_silla_ingeniero():
    """Silla de oficina giratoria con el respaldo del equipo."""
    for k in range(5):
        a = k * 2 * math.pi / 5
        px, pz = 0.22 * math.sin(a), 0.22 * math.cos(a)
        viga((0, 0.07, 0), (px, 0.05, pz), grosor=0.035, mat="NEGRO")
        cilindro(0.025, 0.02, base=(px, 0.025, pz), mat="NEGRO", lados=6, tumbado="x")
    cilindro(0.025, 0.38, base=(0, 0.07, 0), mat="METAL", lados=8)
    caja((0.46, 0.08, 0.46), base=(0, 0.44, 0.02), mat="NEGRO", bisel=0.02)
    viga((0, 0.47, -0.16), (0, 0.62, -0.21), grosor=0.04, mat="NEGRO")
    caja((0.44, 0.48, 0.06), base=(0, 0.57, -0.22), mat="EQUIPO_2", bisel=0.02)
    caja((0.3, 0.04, 0.015), base=(0, 0.95, -0.185), mat="EQUIPO")
    for x in (-0.22, 0.22):
        caja((0.03, 0.16, 0.03), base=(x, 0.52, 0.02), mat="NEGRO")
        caja((0.05, 0.03, 0.22), base=(x, 0.68, 0.02), mat="NEGRO")


# ------------------------------------------------------------------------------------------------ hospitality


def m_mostrador_hospitality():
    """Recepción del hospitality: frente alto del equipo con el rótulo y mesa de trabajo detrás (el camarero, en -z)."""
    caja((3.0, 1.1, 0.3), base=(0, 0, 0.2), mat="EQUIPO", bisel=0.01)
    caja((3.1, 0.06, 0.4), base=(0, 1.1, 0.2), mat="BLANCO", bisel=0.01)
    caja((2.9, 0.08, 0.02), base=(0, 0.0, 0.355), mat="NEGRO")  # zócalo
    caja((1.6, 0.4, 0.012), base=(0, 0.48, 0.356), mat="RÓTULO_1")
    caja((2.9, 0.02, 0.02), base=(0, 1.07, 0.36), mat="LUZ")
    caja((3.0, 0.04, 0.45), base=(0, 0.74, -0.175), mat="BLANCO")
    for x in (-1.2, 1.2):
        caja((0.5, 0.74, 0.42), base=(x, 0, -0.18), mat="EQUIPO_2")
    with en((-0.6, 0.78, -0.06), 180):
        _monitor(0, 0, 0, 0.5, 0.3, pie=False)
    caja((0.2, 0.012, 0.16), base=(-0.6, 0.78, -0.12), mat="GRIS_OSCURO")
    _teclado(-0.6, 0.78, -0.26, 180)
    caja((0.3, 0.12, 0.22), base=(0.6, 0.78, -0.2), mat="GRIS_OSCURO")  # impresora de acreditaciones
    for i in range(3):
        caja((0.08, 0.01, 0.12), base=(0.9 + i * 0.12, 1.16, 0.25), mat="LONA")  # folletos
    ancla("SITIO_camarero", (0, 0, -0.8), mira=(0, 0, 0))


def m_barra():
    """Barra del hospitality con la estantería de botellas, la cafetera y los grifos (el camarero, detrás)."""
    caja((4.0, 1.05, 0.5), base=(0, 0.1, 0.05), mat="MADERA")
    caja((3.9, 0.1, 0.45), base=(0, 0, 0.03), mat="NEGRO")
    caja((4.1, 0.05, 0.7), base=(0, 1.1, 0), mat="BLANCO", bisel=0.008)
    caja((3.9, 0.02, 0.02), base=(0, 1.06, 0.31), mat="LUZ")
    cilindro(0.022, 3.8, base=(0, 0.22, 0.33), mat="METAL", lados=8, tumbado="x")  # reposapiés
    for x in (-0.3, 0.0, 0.3):
        cilindro(0.025, 0.28, base=(x, 1.15, -0.15), mat="METAL", lados=8)
        caja((0.03, 0.12, 0.03), base=(x, 1.43, -0.1), mat="NEGRO")
    caja((0.5, 0.02, 0.18), base=(0, 1.15, -0.15), mat="METAL")
    for x in (-1.6, -1.3, 1.4):
        cilindro(0.035, 0.09, base=(x, 1.15, 0.12), mat="CRISTAL", lados=8)
    # mueble de atrás: armario bajo, cafetera, estantes con botellas y el cartel
    caja((4.0, 0.9, 0.5), base=(0, 0, -1.35), mat="GRIS_OSCURO")
    for x in (-1.5, -0.5, 0.5, 1.5):
        caja((0.9, 0.7, 0.01), base=(x, 0.1, -1.098), mat="EQUIPO_2")
    caja((4.0, 1.3, 0.06), base=(0, 0.9, -1.57), mat="EQUIPO_2")
    caja((0.6, 0.36, 0.4), base=(1.3, 0.9, -1.38), mat="METAL", bisel=0.01)
    caja((0.5, 0.12, 0.05), base=(1.3, 1.05, -1.16), mat="NEGRO")
    tonos = ("MADERA", "CRISTAL", "BLANCO", "CRISTAL", "MADERA", "NEGRO")
    for k, y in enumerate((1.3, 1.74)):
        caja((4.0, 0.03, 0.26), base=(0, y - 0.03, -1.41), mat="MADERA")
        for i in range(11 if k else 8):
            x = -1.85 + i * (0.31 if k else 0.3)
            alto = 0.24 + 0.06 * ((i * 7 + k) % 3)
            cilindro(0.04, alto, base=(x, y, -1.42), mat=tonos[(i + k * 3) % len(tonos)], lados=5)
    caja((2.0, 0.28, 0.02), base=(0, 1.88, -1.53), mat="RÓTULO_1")
    caja((4.0, 0.02, 0.04), base=(0, 2.18, -1.55), mat="LUZ")
    ancla("SITIO_camarero", (0, 0, -0.75), mira=(0, 0, 0))
    for x in (-1.2, 0, 1.2):
        ancla("SITIO_de_pie", (x, 0, 0.75), mira=(x, 0, 0))


def m_vitrina_trofeos():
    """Vitrina con las copas del equipo, un casco y la luz de arriba."""
    caja((2.4, 0.9, 0.6), base=(0, 0, 0), mat="MADERA", bisel=0.01)
    for x in (-0.6, 0.6):
        caja((1.15, 0.78, 0.01), base=(x, 0.06, 0.3), mat="MADERA")
        caja((0.012, 0.12, 0.01), base=(x + (0.5 if x < 0 else -0.5), 0.4, 0.3), mat="METAL")
    caja((2.34, 1.14, 0.02), base=(0, 0.9, -0.28), mat="EQUIPO_2")
    for x in (-1.185, 1.185):
        for z in (-0.285, 0.285):
            caja((0.03, 1.14, 0.03), base=(x, 0.9, z), mat="METAL")
    caja((2.4, 0.06, 0.6), base=(0, 2.04, 0), mat="MADERA", bisel=0.008)
    caja((2.3, 0.015, 0.03), base=(0, 2.02, 0.0), mat="LUZ")
    caja((2.34, 1.14, 0.01), base=(0, 0.9, 0.285), mat="CRISTAL")
    for x in (-1.19, 1.19):
        caja((0.01, 1.14, 0.54), base=(x, 0.9, 0), mat="CRISTAL")
    caja((2.3, 0.012, 0.5), base=(0, 1.46, -0.02), mat="CRISTAL")

    def copa(x, y, z, esc=1.0, mat="ORO"):
        cilindro(0.06 * esc, 0.06 * esc, base=(x, y, z), mat="NEGRO", lados=8)
        cono(0.035 * esc, 0.012 * esc, 0.1 * esc, base=(x, y + 0.06 * esc, z), mat=mat, lados=8)
        cono(0.03 * esc, 0.085 * esc, 0.15 * esc, base=(x, y + 0.16 * esc, z), mat=mat, lados=10)

    copa(-0.75, 0.9, -0.02, 1.3)
    copa(0.0, 0.9, -0.02, 1.6)
    copa(0.75, 0.9, -0.02, 1.3, "METAL")
    for i, x in enumerate((-0.9, -0.35, 0.25, 0.85)):
        copa(x, 1.472, -0.05, 1.1, "ORO" if i % 2 == 0 else "METAL")
    # casco de un campeón sobre su peana
    caja((0.22, 0.04, 0.22), base=(-0.35, 0.9, 0.08), mat="NEGRO")
    esfera(0.13, (-0.35, 1.07, 0.08), mat="EQUIPO", estira_y=0.95)
    caja((0.16, 0.05, 0.02), base=(-0.35, 1.05, 0.2), mat="NEGRO")
    ancla("USO_vitrina_trofeos", (0, 0, 1.0), mira=(0, 0, 0))


def m_sofa_reunion():
    """Sofá de dos plazas con cojines (los dos sitios miran hacia +z)."""
    for x in (-1.0, 1.0):
        for z in (-0.35, 0.35):
            caja((0.05, 0.08, 0.05), base=(x, 0, z), mat="METAL")
    caja((2.2, 0.3, 0.86), base=(0, 0.08, 0), mat="CUERO", bisel=0.03)
    for x in (-0.46, 0.46):
        caja((0.9, 0.12, 0.64), base=(x, 0.38, 0.09), mat="CUERO", bisel=0.04)
        caja((0.88, 0.34, 0.12), base=(x, 0.48, -0.2), mat="CUERO", bisel=0.04)
    caja((2.2, 0.49, 0.18), base=(0, 0.38, -0.34), mat="CUERO", bisel=0.04)
    for x in (-1.02, 1.02):
        caja((0.16, 0.24, 0.86), base=(x, 0.38, 0), mat="CUERO", bisel=0.04)
    caja((0.36, 0.3, 0.12), base=(0.68, 0.5, -0.08), mat="EQUIPO", bisel=0.04)  # cojín del equipo
    for x in (-0.6, 0.6):
        ancla("SITIO_sentado", (x, 0, 0.15), mira=(x, 0, 2))


def m_mesa_reunion(uso="USO_mesa_reunion"):
    """Mesa de reunión de 4 plazas (sillas aparte: las pone cada interior). `uso` es su ancla de menú (None: sin menú)."""
    caja((2.4, 0.04, 1.1), base=(0, 0.7, 0), mat="BLANCO", bisel=0.01)
    caja((2.2, 0.03, 0.9), base=(0, 0.67, 0), mat="GRIS_OSCURO")
    for x in (-0.75, 0.75):
        caja((0.12, 0.65, 0.5), base=(x, 0.02, 0), mat="METAL")
        caja((0.14, 0.02, 0.8), base=(x, 0, 0), mat="METAL")
    # portátiles cerrados, carpetas y vasos delante de cada sitio
    for x in (-0.7, 0.7):
        for s in (-1, 1):
            caja((0.32, 0.02, 0.22), base=(x - 0.1 * s, 0.74, s * 0.3), mat="GRIS_OSCURO")
            caja((0.22, 0.012, 0.3), base=(x + 0.25 * s, 0.74, s * 0.32), mat="EQUIPO" if s > 0 else "BLANCO")
            cilindro(0.03, 0.04, base=(x + 0.4, 0.74, s * 0.16), mat="CRISTAL", lados=8)
    caja((0.22, 0.03, 0.22), base=(0, 0.74, 0), mat="NEGRO")  # altavoz de conferencias
    for x in (-0.7, 0.7):
        for z, mz in ((-0.95, 0), (0.95, 0)):
            ancla("SITIO_sentado", (x, 0, z), mira=(x, 0, mz))
    if uso:
        ancla(uso, (0, 0, 1.5), mira=(0, 0, 0))


def _silla_terraza():
    """Silla de terraza con respaldo bajo (frente hacia +z)."""
    for x in (-0.18, 0.18):
        for z in (-0.17, 0.17):
            viga((x, 0, z), (x, 0.42, z), grosor=0.025, mat="METAL")
    caja((0.42, 0.04, 0.42), base=(0, 0.42, 0), mat="GRIS_OSCURO", bisel=0.01)
    for x in (-0.18, 0.18):
        viga((x, 0.44, -0.19), (x, 0.74, -0.2), grosor=0.025, mat="METAL")
    caja((0.42, 0.18, 0.025), base=(0, 0.58, -0.198), mat="GRIS_OSCURO", bisel=0.008)


def m_mesa_terraza():
    """Mesa redonda de terraza con cuatro sillas (cuatro sitios sentados mirando al centro)."""
    cilindro(0.5, 0.03, base=(0, 0.73, 0), mat="BLANCO", lados=20)
    cilindro(0.04, 0.73, base=(0, 0, 0), mat="METAL", lados=8)
    cilindro(0.24, 0.02, base=(0, 0, 0), mat="METAL", lados=12)
    cilindro(0.035, 0.004, base=(0.12, 0.76, 0.08), mat="LUZ", lados=6)  # vela
    for x, z in ((0.85, 0), (-0.85, 0), (0, 0.85), (0, -0.85)):
        with en((x, 0, z), math.degrees(math.atan2(-x, -z))):
            _silla_terraza()
        cilindro(0.04, 0.003, base=(x * 0.45, 0.76, z * 0.45), mat="BLANCO", lados=10)  # plato
        ancla("SITIO_sentado", (x, 0, z), mira=(0, 0, 0))


# ------------------------------------------------------------------------------------------------ prensa


def m_atril():
    """Atril de la rueda de prensa con el rótulo delante (+z) y el micrófono; el que habla está detrás (-z)."""
    caja((0.5, 0.03, 0.46), base=(0, 0, 0.01), mat="NEGRO")
    caja((0.44, 0.92, 0.3), base=(0, 0.03, -0.01), mat="EQUIPO_2", bisel=0.01)
    caja((0.36, 0.32, 0.01), base=(0, 0.55, 0.144), mat="RÓTULO_1")
    caja((0.44, 0.03, 0.01), base=(0, 0.92, 0.144), mat="EQUIPO")
    viga((0, 0.98, -0.2), (0, 1.05, 0.2), grosor=0.6, alto=0.04, mat="EQUIPO_2")
    caja((0.6, 0.04, 0.02), base=(0, 1.02, 0.22), mat="NEGRO")
    viga((0.12, 1.04, 0.14), (0.12, 1.09, 0.02), grosor=0.012, mat="NEGRO")
    cilindro(0.014, 0.05, base=(0.12, 1.08, 0.0), mat="NEGRO", lados=6, tumbado="z")
    ancla("USO_atril", (0, 0, -0.6), mira=(0, 0, 0))


def m_fondo_patrocinadores():
    """Fondo de patrocinadores de la rueda de prensa (el rótulo, hacia +z) sobre un bastidor con pies."""
    caja((5.9, 2.45, 0.02), base=(0, 0.1, -0.035), mat="NEGRO")
    caja((5.9, 2.45, 0.02), base=(0, 0.1, -0.005), mat="RÓTULO_1")
    caja((6.0, 0.05, 0.06), base=(0, 2.55, -0.015), mat="METAL")
    for x in (-2.975, 2.975):
        caja((0.05, 2.6, 0.06), base=(x, 0, -0.015), mat="METAL")
    caja((5.9, 0.1, 0.05), base=(0, 0, -0.015), mat="NEGRO")
    for x in (-2.9, -1.0, 1.0, 2.9):
        caja((0.08, 0.04, 0.5), base=(x, 0, 0), mat="NEGRO")


def m_camara_tv():
    """Cámara de televisión sobre trípode, con el objetivo hacia +z."""
    for k in range(3):
        a = k * 2 * math.pi / 3
        pie = (0.29 * math.sin(a), 0, 0.28 * math.cos(a))
        viga((0, 1.1, 0), pie, grosor=0.035, mat="NEGRO")
        caja((0.05, 0.02, 0.05), base=pie, mat="NEGRO")
    cilindro(0.07, 0.12, base=(0, 1.08, 0), mat="GRIS_OSCURO", lados=10)
    viga((0, 1.22, -0.12), (0.12, 1.12, -0.29), grosor=0.025, mat="NEGRO")  # mango
    caja((0.22, 0.26, 0.42), base=(0, 1.2, -0.03), mat="GRIS_OSCURO", bisel=0.015)
    caja((0.005, 0.1, 0.22), base=(0.113, 1.27, -0.04), mat="RÓTULO_1")
    cilindro(0.07, 0.14, base=(0, 1.33, 0.25), mat="NEGRO", lados=12, tumbado="z")
    cilindro(0.08, 0.03, base=(0, 1.33, 0.305), mat="NEGRO", lados=12, tumbado="z")
    caja((0.09, 0.09, 0.13), base=(-0.14, 1.36, -0.15), mat="NEGRO")  # visor
    caja((0.04, 0.06, 0.22), base=(0, 1.46, -0.03), mat="NEGRO")  # asa
    cilindro(0.02, 0.24, base=(0, 1.58, 0.0), mat="GRIS", lados=6, tumbado="z")  # micro
    caja((0.03, 0.02, 0.02), base=(0.06, 1.45, 0.17), mat="LUZ")  # piloto
    caja((0.24, 0.12, 0.03), base=(0, 1.28, -0.255), mat="PANTALLA")


def m_foco_rueda_prensa():
    """Foco de rueda de prensa: panel de luz con viseras sobre un pie estrecho."""
    for pie in ((-0.18, 0, -0.07), (0.18, 0, -0.07), (0, 0, 0.09)):
        viga((0, 0.5, 0), pie, grosor=0.025, mat="NEGRO")
    cilindro(0.018, 1.32, base=(0, 0.5, 0), mat="METAL", lados=6)
    viga((-0.17, 1.82, -0.03), (-0.17, 1.95, -0.03), grosor=0.02, mat="NEGRO")
    viga((0.17, 1.82, -0.03), (0.17, 1.95, -0.03), grosor=0.02, mat="NEGRO")
    caja((0.36, 0.02, 0.03), base=(0, 1.8, -0.03), mat="NEGRO")
    caja((0.32, 0.24, 0.1), base=(0, 1.83, -0.04), mat="NEGRO", bisel=0.01)
    caja((0.29, 0.21, 0.01), base=(0, 1.845, 0.015), mat="LUZ")
    caja((0.4, 0.01, 0.07), base=(0, 2.07, 0.04), mat="NEGRO")  # viseras
    caja((0.4, 0.01, 0.07), base=(0, 1.8, 0.04), mat="NEGRO")
    for x in (-0.195, 0.195):
        caja((0.01, 0.28, 0.07), base=(x, 1.8, 0.04), mat="NEGRO")
    caja((0.06, 0.02, 0.04), base=(0, 2.08, -0.06), mat="NEGRO")


# ------------------------------------------------------------------------------------------------ dirección de carrera


def m_mesa_comisarios():
    """Mesa de los comisarios: tres pantallas que miran a los comisarios (-z) y el frente con el rótulo (+z)."""
    caja((3.6, 0.04, 0.9), base=(0, 0.72, 0), mat="BLANCO", bisel=0.01)
    for x in (-1.76, 1.76):
        caja((0.04, 0.72, 0.86), base=(x, 0, 0), mat="GRIS_OSCURO")
    caja((3.5, 0.62, 0.03), base=(0, 0.1, 0.42), mat="GRIS_OSCURO")
    caja((1.0, 0.25, 0.01), base=(0, 0.36, 0.44), mat="RÓTULO_1")
    caja((3.5, 0.03, 0.012), base=(0, 0.66, 0.44), mat="EQUIPO_2")
    for x in (-1.2, 0, 1.2):
        _monitor(x, 0.76, -0.28, 0.72, 0.32, mira=-1)
        _teclado(x, 0.76, -0.33, 180)
        viga((x + 0.35, 0.76, -0.3), (x + 0.3, 0.98, -0.38), grosor=0.01, mat="NEGRO")  # micro de cuello
        caja((0.2, 0.06, 0.03), base=(x - 0.3, 0.76, -0.38), mat="BLANCO")  # tarjeta con el nombre
    for x in (-1.6, 1.6):
        caja((0.21, 0.01, 0.3), base=(x, 0.76, -0.1), mat="BLANCO")  # informes
    for x in (-1.2, 0, 1.2):
        ancla("SITIO_comisario", (x, 0, -0.8), mira=(x, 0, 0))
    ancla("USO_mesa_comisarios", (0, 0, 1.0), mira=(0, 0, 0))


# ------------------------------------------------------------------------------------------------ oficina técnica


def m_mesa_planos():
    """Mesa de luz con los planos de la pieza en desarrollo, un alerón de muestra y planos enrollados debajo."""
    for x in (-1.1, 1.1):
        for z in (-0.6, 0.6):
            caja((0.06, 0.86, 0.06), base=(x, 0, z), mat="METAL")
    for z in (-0.6, 0.6):
        caja((2.2, 0.04, 0.04), base=(0, 0.2, z), mat="METAL")
    caja((2.2, 0.03, 1.16), base=(0, 0.24, 0), mat="MADERA")
    for i in range(5):
        cilindro(0.04, 0.9, base=(-0.4 + (i % 3) * 0.1, 0.31 + (i // 3) * 0.075, -0.3 + i * 0.13), mat="BLANCO", lados=8, tumbado="x")
    caja((2.4, 0.06, 1.4), base=(0, 0.86, 0), mat="GRIS_OSCURO", bisel=0.01)
    caja((2.24, 0.012, 1.24), base=(0, 0.915, 0), mat="BLANCO")
    caja((1.5, 0.003, 0.9), base=(-0.25, 0.927, 0), mat="RÓTULO_1")
    caja((0.6, 0.003, 0.04), base=(0.2, 0.93, -0.52), mat="METAL")  # regla
    cilindro(0.006, 0.16, base=(0.6, 0.935, -0.4), mat="EQUIPO", lados=5, tumbado="x")
    # alerón delantero de muestra (en fibra de carbono con las aletas del equipo)
    caja((0.9, 0.02, 0.18), base=(0.62, 0.93, 0.3), mat="NEGRO")
    caja((0.86, 0.015, 0.09), base=(0.62, 0.95, 0.22), mat="EQUIPO")
    caja((0.86, 0.015, 0.07), base=(0.62, 0.968, 0.16), mat="NEGRO")
    for x in (0.16, 1.08):
        caja((0.015, 0.08, 0.3), base=(x, 0.93, 0.25), mat="NEGRO")
    ancla("USO_mesa_planos", (0, 0, 1.2), mira=(0, 0, 0))


MUEBLES = {
    "pizarra_reglajes": m_pizarra_reglajes, "mesa_planos": m_mesa_planos, "pantallas_muro": m_pantallas_muro,
    "banco_motores": m_banco_motores, "carro_neumaticos": m_carro_neumaticos, "torre_neumaticos": m_torre_neumaticos,
    "mesa_telemetria": m_mesa_telemetria, "silla_ingeniero": m_silla_ingeniero,
    "mostrador_hospitality": m_mostrador_hospitality, "barra": m_barra, "atril": m_atril,
    "fondo_patrocinadores": m_fondo_patrocinadores, "mesa_comisarios": m_mesa_comisarios,
    "vitrina_trofeos": m_vitrina_trofeos, "sofa_reunion": m_sofa_reunion, "mesa_reunion": m_mesa_reunion,
    "mesa_terraza": m_mesa_terraza, "camara_tv": m_camara_tv, "foco_rueda_prensa": m_foco_rueda_prensa,
}
for _n, _f in MUEBLES.items():
    pieza("paddock", f"muebles/{_n}", "mueble", ao=True)(lambda f=_f: f())
