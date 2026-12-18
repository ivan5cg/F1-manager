"""Escenas de fuera de temporada del paddock (bloque P4 de PLAN-BLENDER.md).

Sustituyen a las escenas provisionales del bloque 0 con la **misma clave, medidas, anclas y NAV**, así que el paddock
cambia de aspecto sin tocar su código. Los muebles con anclas son los de muebles.py, colocados con `en(pos, giro)` en
el mismo sitio que en las provisionales (de ahí salen sus anclas USO_ y SITIO_, ya con el arreglo de kit.en()). Lo
que se añade alrededor (decorado, sillas, luces) no lleva anclas.

Como los interiores (interiores.py): sin techo, con la pared delantera aparte en la malla MURO_frente y con las
sombras de contacto horneadas en los colores de vértice (suelo y paredes troceados).

Coordenadas del juego: x derecha, y arriba, z hacia el frente de la escena. Ver CONTRATO-RECURSOS.md.
"""
import math

from kit import caja, cilindro, cono, esfera, viga, paredes, trocea, ancla, nav, en, pieza
from muebles import (
    m_barra, m_mesa_reunion, m_sofa_reunion, m_camara_tv, m_foco_rueda_prensa,
    m_fondo_patrocinadores, m_banco_motores, m_mesa_planos, m_carro_neumaticos,
    m_pantallas_muro, _monitor, _silla_prensa, _maceta,
)
from interiores import TROCEO, _alfombra, _cercha, _foco_pared, _sillas_en, _vidriera, _muro

OPC = dict(ao=True)


def _mira(x, z, tx, tz):
    """Giro (grados) para que lo colocado en (x, z) con `en` mire hacia (tx, tz)."""
    return math.degrees(math.atan2(tx - x, tz - z))


def _copa(x, y, z, alto=0.45):
    """Trofeo dorado sobre su peana."""
    caja((0.16, 0.08, 0.16), base=(x, y, z), mat="NEGRO")
    cilindro(0.02, alto * 0.35, base=(x, y + 0.08, z), mat="ORO", lados=6)
    cono(0.04, 0.12, alto * 0.45, base=(x, y + 0.08 + alto * 0.35, z), mat="ORO", lados=10)


def _cuadro(x, y, z, ancho, alto, eje="x", mat="RÓTULO_1"):
    """Panel colgado en una pared (eje: a lo largo de x o de z) con su marco."""
    if eje == "x":
        caja((ancho + 0.1, alto + 0.1, 0.03), base=(x, y - 0.05, z), mat="MADERA")
        caja((ancho, alto, 0.01), base=(x, y, z + 0.02 if z < 0 else z - 0.02), mat=mat)
    else:
        caja((0.03, alto + 0.1, ancho + 0.1), base=(x, y - 0.05, z), mat="MADERA")
        caja((0.01, alto, ancho), base=(x + 0.02 if x < 0 else x - 0.02, y, z), mat=mat)


def _lampara_pie(x, z):
    cilindro(0.16, 0.02, base=(x, 0, z), mat="METAL", lados=10)
    cilindro(0.015, 1.45, base=(x, 0, z), mat="METAL", lados=6)
    cono(0.22, 0.14, 0.28, base=(x, 1.42, z), mat="LONA", lados=12)
    cilindro(0.12, 0.01, base=(x, 1.41, z), mat="LUZ", lados=10)


def _torre_cercha(x, z, alto):
    """Torre de cercha cuadrada (0,3 m) de aluminio, del suelo hasta `alto`."""
    for dx in (-0.15, 0.15):
        for dz in (-0.15, 0.15):
            caja((0.04, alto, 0.04), base=(x + dx, 0, z + dz), mat="METAL")
    n = int(alto / 0.6)
    for i in range(n):
        y0, y1 = i * alto / n, (i + 1) * alto / n
        viga((x - 0.15, y0, z + 0.15), (x + 0.15, y1, z + 0.15), grosor=0.02, mat="METAL")
        viga((x + 0.15, y0, z - 0.15), (x - 0.15, y1, z - 0.15), grosor=0.02, mat="METAL")
    caja((0.6, 0.02, 0.6), base=(x, 0, z), mat="METAL")


# ------------------------------------------------------------------------------------------------ gala


def _silla_gala():
    """Silla de banquete con funda blanca (sin anclas): frente hacia +z, respaldo atrás."""
    caja((0.44, 0.47, 0.44), base=(0, 0, 0.02), mat="LONA", bisel=0.02)
    caja((0.44, 0.52, 0.07), base=(0, 0.47, -0.17), mat="LONA", bisel=0.02)


@pieza("paddock", "escenas/gala", "escena", **OPC)
def escena_gala():
    """Salón de la gala de fin de año (30 × 20 m): escenario con pantalla, telón y trofeos, mesas redondas con mantel
    y alfombra roja desde la puerta."""
    paredes(30, 20, alto=6.0, puertas=[("frente", 0, 3.0, 3.0)], mat="GRIS_OSCURO", suelo="MOQUETA", troceo=TROCEO,
            frente_aparte=True)
    # escenario: tarima con el rótulo en el faldón y una luz en el borde, escalones a los lados
    t = caja((12, 0.8, 4.5), base=(0, 0, -7.5), mat="NEGRO")
    trocea(t, paso=TROCEO, ys=[0.4])
    caja((11.6, 0.55, 0.02), base=(0, 0.12, -5.24), mat="RÓTULO_1")
    caja((12, 0.03, 0.05), base=(0, 0.76, -5.27), mat="LUZ")
    for x in (-4.5, 4.5):
        caja((1.6, 0.533, 0.3), base=(x, 0, -5.1), mat="NEGRO")
        caja((1.6, 0.267, 0.3), base=(x, 0, -4.8), mat="NEGRO")
    # pantalla grande con su marco y telón rojo a los lados
    caja((10.4, 4.4, 0.15), base=(0, 1.3, -9.72), mat="NEGRO")
    caja((10, 4, 0.02), base=(0, 1.5, -9.64), mat="PANTALLA")
    for s in (-1, 1):
        for i in range(7):
            caja((0.16, 5.1, 0.12 if i % 2 else 0.2), base=(s * (5.3 + i * 0.15), 0.8, -9.6), mat="ROJO")
        caja((1.2, 0.5, 0.25), base=(s * 5.75, 5.5, -9.6), mat="ROJO")
    # atril del presentador y mesa de los trofeos
    caja((0.7, 1.05, 0.45), base=(2.5, 0.8, -6.5), mat="GRIS_OSCURO", bisel=0.02)
    caja((0.56, 0.36, 0.01), base=(2.5, 1.35, -6.27), mat="RÓTULO_1")
    viga((2.5, 1.85, -6.6), (2.5, 2.05, -6.85), grosor=0.015, mat="METAL")
    caja((2.0, 0.85, 0.6), base=(-3.2, 0.8, -8.3), mat="NEGRO")
    caja((2.04, 0.02, 0.64), base=(-3.2, 1.65, -8.3), mat="ORO")
    for i, x in enumerate((-3.9, -3.2, -2.5)):
        _copa(x, 1.67, -8.3, alto=0.55 if i == 1 else 0.42)
    # luces: cercha sobre el escenario, dos sobre la sala y tiras en las paredes
    _cercha(-7.0, 7.0, 5.4, -6.6, luces=6)
    for z in (1.0, 6.5):
        _cercha(-14.7, 14.7, 5.4, z, luces=8)
    for s in (-1, 1):
        for z in (-6.0, 0.0, 6.0):
            _foco_pared(s * 14.75, 5.2, z, eje="z", largo=3.0)
        for z in (-6.0, 6.0):
            _cuadro(s * 14.78, 1.6, z, 2.0, 2.6, eje="z")  # carteles de los patrocinadores
    # mesas redondas con mantel, centro de flores y vela, y seis sillas cada una
    for fila in range(2):
        for col in range(5):
            x, z = -10 + col * 5, -1.0 + fila * 5.5
            cono(0.95, 0.9, 0.74, base=(x, 0, z), mat="LONA", lados=16)
            cilindro(0.92, 0.02, base=(x, 0.74, z), mat="LONA", lados=16)
            cilindro(0.07, 0.22, base=(x, 0.76, z), mat="CRISTAL", lados=8)
            esfera(0.2, (x, 1.05, z), mat="PLANTA")
            for dx in (-0.35, 0.35):
                cilindro(0.025, 0.1, base=(x + dx, 0.76, z + 0.2), mat="LUZ", lados=6)
            for k in range(6):
                a = k * math.pi / 3
                px, pz = x + 1.4 * math.cos(a), z + 1.4 * math.sin(a)
                with en((px, 0, pz), _mira(px, pz, x, z)):
                    _silla_gala()
    # alfombra roja desde la puerta y cámaras de la retransmisión al fondo
    _alfombra(2.4, 3.0, (0, 8.3), "ROJO")
    for x in (-9.0, 9.0):
        with en((x, 0, 8.6), _mira(x, 8.6, 0, -7)):
            m_camara_tv()
    for x, z in ((-14.2, -9.2), (14.2, -9.2), (-14.2, 9.2), (14.2, 9.2), (-2.2, 9.3), (2.2, 9.3)):
        _maceta(x, z, alto=1.6)
    # anclas (las de la provisional)
    ancla("USO_escenario", (0, 0, -4.0), mira=(0, 0, -8))
    ancla("SITIO_presentador", (2.5, 0.8, -7.0), mira=(2.5, 0.8, 0))
    ancla("SITIO_premiado", (-1.0, 0.8, -7.0), mira=(-1.0, 0.8, 0))
    for fila in range(2):
        for col in range(5):
            x, z = -10 + col * 5, -1.0 + fila * 5.5
            for k in range(6):
                a = k * math.pi / 3
                px, pz = x + 1.4 * math.cos(a), z + 1.4 * math.sin(a)
                ancla("SITIO_sentado", (px, 0, pz), mira=(x, 0, z))
    ancla("PUERTA_salida", (0, 0, 9.9), mira=(0, 0, 12))
    ancla("CAM_entrada", (0, 16, 18), mira=(0, 0, -2))
    nav((-14.8, -5.2, 14.8, 9.8), (-14.8, -9.8, -6.0, -5.2), (6.0, -9.8, 14.8, -5.2), (-6.0, -5.2, 6.0, -5.0))


# ------------------------------------------------------------------------------------------------ mercado


@pieza("paddock", "escenas/mercado", "escena", **OPC)
def escena_mercado():
    """Salón de hotel para el mercado de fichajes (16 × 12 m): mesa de negociación sobre una alfombra, pantalla con el
    mercado, dos sofás, la barra contra la pared del fondo, ventanal y lámparas."""
    paredes(16, 12, alto=3.4, puertas=[("frente", -5.0, 1.6)], mat="BLANCO", suelo="MADERA", troceo=TROCEO,
            frente_aparte=True)
    _alfombra(5.0, 3.8, (1.5, -1.5), "MOQUETA")
    with en((1.5, 0, -1.5)):
        m_mesa_reunion(uso="USO_mesa_negociacion")
    _sillas_en(((0.8, -2.45, 0), (2.2, -2.45, 0), (0.8, -0.55, 180), (2.2, -0.55, 180)), _silla_prensa)
    for x, g in ((-5.5, 0), (5.8, 180)):
        with en((x, 0, 3.8 if g == 0 else -4.6), g):
            m_sofa_reunion()
    # mesitas a los lados de los sofás, con lámpara
    for x, z in ((-7.0, 3.8), (-4.0, 3.8), (4.3, -4.6), (7.3, -4.6)):
        caja((0.5, 0.5, 0.5), base=(x, 0, z), mat="MADERA", bisel=0.01)
        cilindro(0.08, 0.25, base=(x, 0.5, z), mat="GRIS_OSCURO", lados=8)
        cono(0.16, 0.11, 0.2, base=(x, 0.75, z), mat="LONA", lados=10)
    # pantalla del mercado en la pared del fondo (la de la provisional, ya fuera de la pared)
    caja((3.1, 1.9, 0.05), base=(1.5, 0.75, -5.775), mat="NEGRO")
    caja((3.0, 1.8, 0.01), base=(1.5, 0.8, -5.745), mat="PANTALLA")
    caja((2.4, 0.5, 0.45), base=(1.5, 0, -5.55), mat="MADERA", bisel=0.01)  # mueble bajo la pantalla
    # barra del hotel, dentro de la sala (recortada de 16,05 × 12,4 a 16 × 12 m)
    with en((-5.75, 0, -4.2)):
        m_barra()
    # ventanal de la pared derecha y cuadros
    caja((0.03, 2.1, 6.0), base=(7.78, 0.6, 1.2), mat="CRISTAL")
    for z in (-1.8, 1.2, 4.2):
        caja((0.06, 2.1, 0.08), base=(7.76, 0.6, z), mat="METAL")
    for y in (0.6, 2.7):
        caja((0.06, 0.08, 6.0), base=(7.76, y, 1.2), mat="METAL")
    _cuadro(5.8, 1.2, -5.78, 2.2, 1.3)
    _cuadro(-7.78, 1.0, 1.0, 1.6, 1.2, eje="z")
    for x, z in ((-1.5, -0.4), (4.4, -2.6)):
        _lampara_pie(x, z)
    for x, z in ((-7.3, 5.3), (7.3, 5.3), (7.3, -5.3), (-1.2, -5.3)):
        _maceta(x, z, alto=1.4)
    for x in (-4.0, 4.0):
        _foco_pared(x, 3.1, -5.75, eje="x", largo=3.0)
    ancla("PUERTA_salida", (-5.0, 0, 5.9), mira=(-5.0, 0, 8))
    ancla("CAM_entrada", (0, 10, 9), mira=(0, 0, -1))
    nav((-7.8, -3.5, 7.8, 5.8), (-1.5, -5.8, 7.8, -3.5))


# ------------------------------------------------------------------------------------------------ presentación


@pieza("paddock", "escenas/presentacion", "escena", **OPC)
def escena_presentacion():
    """Escenario de la presentación del coche (24 × 18 m): plataforma giratoria con su luz, tres pantallas con el
    rótulo del equipo, torres y cerchas de focos, y la zona de prensa con cámaras."""
    paredes(24, 18, alto=7.0, puertas=[("frente", 0, 3.0, 3.5)], mat="NEGRO", suelo="GRIS_OSCURO", troceo=TROCEO,
            frente_aparte=True)
    # plataforma giratoria (COCHE_1 encima, a 0,3 m) con la tira de luz del canto y el anillo del equipo
    cilindro(3.2, 0.3, base=(0, 0, -3.0), mat="METAL", lados=48)
    cilindro(3.22, 0.06, base=(0, 0.1, -3.0), mat="LUZ", lados=48)
    cilindro(3.18, 0.006, base=(0, 0.3, -3.0), mat="EQUIPO", lados=48)
    cilindro(2.9, 0.008, base=(0, 0.3, -3.0), mat="GRIS_OSCURO", lados=48)
    # pantallas con su marco, rótulo del equipo y tiras de luz del equipo entre ellas
    for x in (-8, 0, 8):
        caja((6.7, 3.7, 0.15), base=(x, 1.4, -8.8 + 0.075), mat="NEGRO")
        caja((6.5, 3.5, 0.02), base=(x, 1.5, -8.64), mat="PANTALLA")
    caja((5.0, 1.2, 0.03), base=(0, 5.4, -8.77), mat="RÓTULO_1")
    for x in (-4.0, 4.0, -11.6, 11.6):
        caja((0.15, 5.5, 0.05), base=(x, 0.3, -8.77), mat="EQUIPO")
    # torres y cerchas de focos sobre la plataforma
    for x in (-7.5, 7.5):
        for z in (-6.6, 0.6):
            _torre_cercha(x, z, 6.0)
    for z in (-6.6, 0.6):
        _cercha(-7.65, 7.65, 6.0, z, luces=6)
    for x in (-7.5, 7.5):
        viga((x, 6.16, -6.6), (x, 6.16, 0.6), grosor=0.3, alto=0.32, mat="METAL")
    for x in (-5.0, 5.0):
        with en((x, 0, -6.2), _mira(x, -6.2, 0, -3)):
            m_foco_rueda_prensa()
    # zona de prensa: moqueta, sillas mirando a la plataforma y cámaras
    _alfombra(14.6, 3.6, (0, 4.3), "MOQUETA")
    for fila in range(2):
        for col in range(7):
            x, z = -6 + col * 2, 3.5 + fila * 1.6
            with en((x, 0, z), _mira(x, z, 0, -3)):
                _silla_prensa()
    for x in (-9.0, 9.0):
        caja((2.0, 0.4, 2.0), base=(x, 0, 5.5), mat="GRIS_OSCURO")  # tarima de las cámaras
        with en((x, 0.4, 5.5), _mira(x, 5.5, 0, -3)):
            m_camara_tv()
    # rótulos en las paredes de los lados
    for s in (-1, 1):
        for z in (-3.0, 3.0):
            caja((0.02, 2.6, 4.0), base=(s * 11.78, 2.0, z), mat="RÓTULO_1")
            _foco_pared(s * 11.75, 6.5, z, eje="z", largo=4.0)
    # anclas (las de la provisional)
    ancla("COCHE", (0, 0.3, -3.0), mira=(0, 0.3, 6))
    ancla("USO_coche_presentacion", (0, 0, 1.5), mira=(0, 0, -3))
    for x in (-3.5, 3.5):
        ancla("SITIO_piloto", (x, 0, -2.0), mira=(x, 0, 6))
    for fila in range(2):
        for col in range(7):
            x, z = -6 + col * 2, 3.5 + fila * 1.6
            ancla("SITIO_periodista", (x, 0, z), mira=(0, 0, -3))
    ancla("PUERTA_salida", (0, 0, 8.9), mira=(0, 0, 11))
    ancla("CAM_entrada", (0, 12, 16), mira=(0, 0, -3))
    nav((-11.8, -8.6, 11.8, 8.8))


# ------------------------------------------------------------------------------------------------ zona mixta (Fase 5)


@pieza("paddock", "escenas/zona_mixta", "escena", **OPC)
def escena_zona_mixta():
    """Punto de zona mixta junto al centro de medios (10 × 7 m): vallas metálicas, fondo de patrocinadores,
    focos, cámaras de televisión y puestos de micrófono para 3 medios detrás de la valla."""
    paredes(10, 7, alto=3.6, puertas=[("frente", 0, 2.2, 2.4)], mat="GRIS", suelo="SUELO", troceo=TROCEO,
            frente_aparte=True)
    # alfombra del corralito de prensa
    _alfombra(8.4, 4.6, (0, -0.3), "MOQUETA")
    # fondo de patrocinadores al fondo (-z) donde se coloca el entrevistado
    with en((0, 0, -2.9), 0):
        m_fondo_patrocinadores()
    # rótulo lateral y foco de televisión
    caja((0.04, 1.9, 2.6), base=(-4.85, 0.9, -0.8), mat="RÓTULO_1")
    caja((0.04, 1.9, 2.6), base=(4.85, 0.9, -0.8), mat="RÓTULO_2")
    _cercha(-4.6, 4.6, 3.3, -1.0, luces=4)
    for x in (-3.2, 3.2):
        with en((x, 0, 1.5), _mira(x, 1.5, 0, -1.8)):
            m_foco_rueda_prensa()
    # valla de separación entre entrevistado (z < 0) y medios (z > 0)
    for x in (-3.6, -2.4, -1.2, 0.0, 1.2, 2.4, 3.6):
        cilindro(0.025, 1.05, base=(x, 0, 0.15), mat="METAL", lados=8)
    caja((7.4, 0.045, 0.05), base=(0, 1.02, 0.15), mat="METAL")
    caja((7.4, 0.035, 0.04), base=(0, 0.55, 0.15), mat="METAL")
    # faldón de patrocinadores en la valla
    caja((7.2, 0.72, 0.03), base=(0, 0.22, 0.12), mat="NEGRO")
    caja((7.0, 0.56, 0.015), base=(0, 0.30, 0.095), mat="RÓTULO_1")
    # 3 puestos de micrófono sobre la valla (tele, prensa escrita, web)
    for x, mat_c in ((-1.7, "ROJO"), (0.0, "ACENTO"), (1.7, "ORO")):
        cilindro(0.012, 0.24, base=(x, 1.05, 0.15), mat="METAL", lados=6)
        caja((0.075, 0.085, 0.075), base=(x, 1.25, 0.15), mat=mat_c, bisel=0.01)
    # 2 cámaras de TV detrás de los periodistas
    for x in (-2.2, 2.2):
        with en((x, 0, 2.3), _mira(x, 2.3, 0, -1.8)):
            m_camara_tv()
    # anclas
    ancla("SITIO_entrevistado", (0, 0, -1.5), mira=(0, 0, 1.5))
    ancla("SITIO_piloto", (-1.1, 0, -1.6), mira=(0, 0, 1.5))
    ancla("SITIO_medio_1", (-1.7, 0, 0.95), mira=(0, 0, -1.5))
    ancla("SITIO_medio_2", (0.0, 0, 0.95), mira=(0, 0, -1.5))
    ancla("SITIO_medio_3", (1.7, 0, 0.95), mira=(0, 0, -1.5))
    ancla("PUERTA_salida", (0, 0, 3.4), mira=(0, 0, 5))
    ancla("CAM_entrada", (0, 2.2, 5.2), mira=(0, 1.1, -1.5))
    nav((-4.6, -3.1, 4.6, 3.1))


# ------------------------------------------------------------------------------------------------ fábrica (Fase 6)


@pieza("paddock", "escenas/fabrica", "escena", **OPC)
def escena_fabrica():
    """Nave de fábrica de F1 (24 × 16 m) dividida en cuatro zonas para vistas fijas:
    1. Túnel de viento y CFD (-x, -z)
    2. Banco de motor (+x, -z)
    3. Taller y fabricación (-x, +z)
    4. Despacho del director técnico (+x, +z)."""
    paredes(24, 16, alto=5.4, puertas=[("frente", 0, 3.2, 3.0)], mat="BLANCO", suelo="HORMIGON", troceo=TROCEO,
            frente_aparte=True)
    # pasillo central y líneas de señalización en el suelo
    _alfombra(2.6, 15.2, (0, 0), "GRIS_OSCURO", alto=0.008)
    _alfombra(23.2, 2.0, (0, 0), "GRIS_OSCURO", alto=0.008)
    # cerchas e iluminación industrial
    for z in (-4.5, 0.0, 4.5):
        _cercha(-11.6, 11.6, 5.0, z, luces=6)
    for s in (-1, 1):
        _foco_pared(s * 11.8, 4.8, -4.0, eje="z", largo=4.5)
        _foco_pared(s * 11.8, 4.8, 4.0, eje="z", largo=4.5)

    # --- ZONA 1 · Túnel de viento y CFD (-x, -z) ---
    # conducto principal del túnel (eje X)
    caja((8.6, 3.4, 3.6), base=(-6.6, 0.0, -5.2), mat="GRIS", bisel=0.08)
    caja((8.2, 2.6, 0.06), base=(-6.6, 0.4, -3.38), mat="CRISTAL")  # ventana de observación
    caja((0.4, 3.5, 3.7), base=(-10.8, 0.0, -5.2), mat="METAL")  # turbina trasera
    cilindro(1.3, 0.35, base=(-10.95, 1.7, -5.2), mat="GRIS_OSCURO", lados=12)
    # cinta rodante y maqueta aerodinámica dentro del túnel
    caja((4.2, 0.06, 1.6), base=(-6.4, 0.02, -5.2), mat="NEGRO")
    caja((2.8, 0.42, 0.85), base=(-6.4, 0.16, -5.2), mat="EQUIPO", bisel=0.06)
    caja((0.6, 0.18, 1.3), base=(-5.0, 0.12, -5.2), mat="EQUIPO_2")  # alerón delantero maqueta
    # consola CFD delante de la ventana
    caja((3.2, 0.88, 0.7), base=(-6.4, 0.0, -2.2), mat="GRIS_OSCURO")
    for dx in (-1.0, 0.0, 1.0):
        _monitor(-6.4 + dx, 0.88, -2.25, 0.65, 0.38)

    # --- ZONA 2 · Banco de motor (+x, -z) ---
    _vidriera((2.2, -1.6), (11.4, -1.6), alto=3.2, huecos=[(4.4, 6.2)])
    _alfombra(9.0, 5.8, (6.8, -4.6), "SUELO_CLARO", alto=0.01)
    with en((7.0, 0, -5.0), 180):
        m_banco_motores()
    # conducto de extracción de gases y consola del dinamómetro
    cilindro(0.28, 3.6, base=(9.4, 0.8, -6.2), mat="METAL", lados=10)
    caja((2.4, 1.0, 0.65), base=(4.0, 0.0, -3.4), mat="NEGRO")
    caja((2.1, 0.8, 0.03), base=(4.0, 1.15, -3.65), mat="PANTALLA")

    # --- ZONA 3 · Taller y fabricación (-x, +z) ---
    # autoclave cilíndrico de fibra de carbono (tumbado sobre soportes)
    caja((4.4, 0.45, 1.4), base=(-8.6, 0.0, 4.8), mat="GRIS_OSCURO")
    caja((4.2, 1.9, 1.9), base=(-8.6, 0.45, 4.8), mat="METAL", bisel=0.42)
    caja((0.18, 1.6, 1.6), base=(-6.45, 0.6, 4.8), mat="NEGRO", bisel=0.2)
    with en((-4.2, 0, 3.2), 0):
        m_mesa_planos()
    with en((-9.6, 0, 2.2), 90):
        m_carro_neumaticos()
    # estantería de piezas (alerones y fondos)
    caja((0.6, 2.4, 3.6), base=(-11.4, 0.0, 3.8), mat="METAL")
    for y in (0.6, 1.3, 2.0):
        caja((0.55, 0.06, 3.4), base=(-11.4, y, 3.8), mat="EQUIPO")

    # --- ZONA 4 · Despacho del director técnico (+x, +z) ---
    _alfombra(9.0, 5.6, (6.8, 4.6), "MOQUETA")
    _vidriera((2.2, 1.8), (11.4, 1.8), alto=3.0, huecos=[(3.2, 5.0)])
    with en((6.8, 0, 4.6), 0):
        m_mesa_reunion()
    with en((11.5, 0, 4.6), -90):
        m_pantallas_muro()
    _maceta(3.0, 6.8)
    _maceta(10.8, 6.8)

    # anclas de personajes y zonas
    ancla("SITIO_aero", (-6.4, 0, -1.4), mira=(-6.4, 0, -5.2))
    ancla("SITIO_motor", (5.4, 0, -2.8), mira=(7.0, 0, -5.0))
    ancla("SITIO_taller", (-4.2, 0, 4.3), mira=(-4.2, 0, 2.5))
    ancla("SITIO_director", (6.8, 0, 5.8), mira=(6.8, 0, 3.8))
    ancla("PUERTA_salida", (0, 0, 7.9), mira=(0, 0, 10))
    ancla("CAM_entrada", (0, 9.5, 13.5), mira=(0, 1.0, 0))
    nav((-11.4, -7.6, 11.4, 7.6))
