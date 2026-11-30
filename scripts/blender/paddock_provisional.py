"""Piezas provisionales del paddock (bloque 0 de PLAN-BLENDER.md).

Volúmenes sencillos con las **medidas, anclas, materiales y suelo transitable (NAV) definitivos**, para que el
plan del paddock pueda montar escena, cámara, navegación e interacción antes de que lleguen las piezas buenas
(bloques P1 a P4). Cuando una pieza buena sustituya a una provisional, mantendrá su clave, medidas y anclas.

Coordenadas del juego: x derecha, y arriba, z hacia el frente de la pieza. Ver CONTRATO-RECURSOS.md.
"""
from kit import caja, cilindro, esfera, paredes, ancla, nav, en, pieza

P = dict(provisional=True)

# =====================================================================================================
# Muebles (cada función construye el mueble con su base centrada en el origen y el frente hacia +z;
# los interiores los colocan con `en(pos, giro)`).
# =====================================================================================================


def m_pizarra_reglajes():
    caja((1.8, 1.1, 0.06), base=(0, 0.8, 0), mat="BLANCO")
    for x in (-0.8, 0.8):
        caja((0.05, 1.9, 0.05), base=(x, 0, -0.05), mat="METAL")
    caja((1.8, 0.05, 0.5), base=(0, 0, -0.05), mat="METAL")
    ancla("USO_pizarra_reglajes", (0, 0, 1.0), mira=(0, 0, 0))


def m_mesa_planos():
    caja((2.4, 0.08, 1.4), base=(0, 0.92, 0), mat="BLANCO")
    for x in (-1.1, 1.1):
        for z in (-0.6, 0.6):
            caja((0.06, 0.92, 0.06), base=(x, 0, z), mat="METAL")
    caja((1.8, 0.01, 1.0), base=(0, 1.0, 0), mat="RÓTULO_1")
    ancla("USO_mesa_planos", (0, 0, 1.2), mira=(0, 0, 0))


def m_pantallas_muro():
    caja((3.0, 0.75, 0.8), base=(0, 0, 0), mat="GRIS_OSCURO")
    for i, x in enumerate((-1.0, 0.0, 1.0)):
        caja((0.9, 0.55, 0.05), base=(x, 0.95, -0.25), mat="PANTALLA")
    ancla("USO_pantallas_muro", (0, 0, 1.0), mira=(0, 0, 0))


def m_banco_motores():
    caja((2.0, 0.9, 1.0), base=(0, 0, 0), mat="GRIS")
    caja((0.9, 0.6, 0.6), base=(0, 0.9, 0), mat="METAL")
    ancla("USO_banco_motores", (0, 0, 1.1), mira=(0, 0, 0))


def m_carro_neumaticos():
    caja((1.0, 0.15, 0.7), base=(0, 0.1, 0), mat="METAL")
    for i in range(4):
        cilindro(0.33, 0.3, base=(0, 0.25 + i * 0.3, 0), mat="NEGRO", lados=14)
    caja((0.1, 0.02, 0.32), base=(0, 1.45, 0.0), mat="EQUIPO")
    ancla("USO_carro_neumaticos", (0, 0, 0.9), mira=(0, 0, 0))


def m_torre_neumaticos():
    for i in range(4):
        cilindro(0.33, 0.3, base=(0, i * 0.3, 0), mat="NEGRO", lados=14)


def m_mesa_telemetria():
    caja((1.8, 0.75, 0.8), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((0.6, 0.4, 0.05), base=(-0.45, 0.75, -0.2), mat="PANTALLA")
    caja((0.6, 0.4, 0.05), base=(0.45, 0.75, -0.2), mat="PANTALLA")
    ancla("SITIO_sentado", (-0.45, 0, 0.75), mira=(-0.45, 0, 0))
    ancla("SITIO_sentado", (0.45, 0, 0.75), mira=(0.45, 0, 0))


def m_silla_ingeniero():
    caja((0.5, 0.45, 0.5), base=(0, 0, 0), mat="NEGRO")
    caja((0.5, 0.6, 0.08), base=(0, 0.45, -0.21), mat="EQUIPO_2")


def m_mostrador_hospitality():
    caja((3.0, 1.1, 0.7), base=(0, 0, 0), mat="EQUIPO")
    caja((3.1, 0.06, 0.8), base=(0, 1.1, 0), mat="BLANCO")
    caja((1.6, 0.4, 0.02), base=(0, 0.45, 0.36), mat="RÓTULO_1")
    ancla("SITIO_camarero", (0, 0, -0.8), mira=(0, 0, 0))


def m_barra():
    caja((4.0, 1.1, 0.6), base=(0, 0, 0), mat="MADERA")
    caja((4.1, 0.05, 0.7), base=(0, 1.1, 0), mat="BLANCO")
    caja((4.0, 2.2, 0.4), base=(0, 0, -1.4), mat="GRIS_OSCURO")
    ancla("SITIO_camarero", (0, 0, -0.75), mira=(0, 0, 0))
    for x in (-1.2, 0, 1.2):
        ancla("SITIO_de_pie", (x, 0, 0.75), mira=(x, 0, 0))


def m_atril():
    caja((0.6, 1.1, 0.45), base=(0, 0, 0), mat="EQUIPO_2")
    caja((0.5, 0.25, 0.02), base=(0, 0.6, 0.23), mat="RÓTULO_1")
    ancla("USO_atril", (0, 0, -0.6), mira=(0, 0, 0))


def m_fondo_patrocinadores():
    caja((6.0, 2.6, 0.08), base=(0, 0, 0), mat="RÓTULO_1")
    caja((6.0, 0.1, 0.5), base=(0, 0, 0), mat="NEGRO")


def m_mesa_comisarios():
    caja((3.6, 0.75, 0.9), base=(0, 0, 0), mat="GRIS_OSCURO")
    for x in (-1.2, 0, 1.2):
        caja((0.7, 0.45, 0.05), base=(x, 0.75, -0.3), mat="PANTALLA")
        ancla("SITIO_comisario", (x, 0, -0.8), mira=(x, 0, 0))
    ancla("USO_mesa_comisarios", (0, 0, 1.0), mira=(0, 0, 0))


def m_vitrina_trofeos():
    caja((2.4, 0.9, 0.6), base=(0, 0, 0), mat="MADERA")
    caja((2.4, 1.2, 0.6), base=(0, 0.9, 0), mat="CRISTAL")
    for x in (-0.7, 0, 0.7):
        cilindro(0.08, 0.35, base=(x, 0.95, 0), mat="METAL")
    ancla("USO_vitrina_trofeos", (0, 0, 1.0), mira=(0, 0, 0))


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


def m_mesa_terraza():
    cilindro(0.5, 0.04, base=(0, 0.72, 0), mat="BLANCO", lados=16)
    cilindro(0.05, 0.72, base=(0, 0, 0), mat="METAL", lados=8)
    for x, z in ((0.85, 0), (-0.85, 0), (0, 0.85), (0, -0.85)):
        caja((0.42, 0.45, 0.42), base=(x, 0, z), mat="GRIS_OSCURO")
        ancla("SITIO_sentado", (x, 0, z), mira=(0, 0, 0))


def m_camara_tv():
    for a in range(3):
        import math
        ang = a * 2.094
        caja((0.04, 1.3, 0.04), base=(0.3 * math.sin(ang), 0, 0.3 * math.cos(ang)), mat="NEGRO")
    caja((0.3, 0.3, 0.6), base=(0, 1.3, 0), mat="GRIS_OSCURO")


def m_foco_rueda_prensa():
    cilindro(0.03, 1.8, base=(0, 0, 0), mat="NEGRO", lados=6)
    caja((0.4, 0.3, 0.2), base=(0, 1.8, 0), mat="LUZ")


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
    pieza("paddock", f"muebles/{_n}", "mueble", **P)(lambda f=_f: f())

# =====================================================================================================
# Exterior del paddock (P1). Sin NAV: el recinto lo monta el plan del paddock y aparta la huella de cada pieza.
# =====================================================================================================


@pieza("paddock", "exterior/garaje_modulo", "modulo", **P)
def garaje_modulo():
    """Una plaza de equipo: 10 m de ancho (x de 0 a 10), frente (+z) a la calle de boxes, fondo al paddock."""
    caja((10, 0.1, 20), base=(5, -0.1, 0), mat="SUELO_CLARO")
    caja((0.3, 6, 20), base=(0.15, 0, 0), mat="BLANCO")
    caja((0.3, 6, 20), base=(9.85, 0, 0), mat="BLANCO")
    caja((10, 0.6, 20), base=(5, 5.4, 0), mat="BLANCO")
    caja((10, 1.0, 0.3), base=(5, 4.4, 9.85), mat="EQUIPO")
    caja((5, 0.8, 0.05), base=(5, 4.5, 10.03), mat="RÓTULO_1")
    caja((10, 6, 0.3), base=(5, 0, -9.85), mat="BLANCO")
    caja((9.4, 3.0, 0.2), base=(5, 0, -9.5), mat="EQUIPO_2")
    ancla("COCHE", (3, 0, 4), mira=(3, 0, 10))
    ancla("COCHE", (7, 0, 4), mira=(7, 0, 10))
    ancla("PUERTA_garaje", (5, 0, -10.2), mira=(5, 0, -12))
    ancla("SIG", (10, 0, 0))


@pieza("paddock", "exterior/garaje_extremo_izq", "modulo", **P)
def garaje_extremo_izq():
    """Cierre izquierdo de la fila (x de 0 a 4): se coloca antes del primer garaje."""
    caja((4, 6.6, 20), base=(2, 0, 0), mat="BLANCO")
    caja((4, 0.8, 0.1), base=(2, 4.5, 10.05), mat="GRIS_OSCURO")
    ancla("SIG", (4, 0, 0))


@pieza("paddock", "exterior/garaje_extremo_der", "modulo", **P)
def garaje_extremo_der():
    """Cierre derecho de la fila (x de 0 a 4): se coloca en el SIG del último garaje."""
    caja((4, 6.6, 20), base=(2, 0, 0), mat="BLANCO")
    caja((4, 0.8, 0.1), base=(2, 4.5, 10.05), mat="GRIS_OSCURO")


def _hospitality(ancho, fondo, plantas, alto_planta=3.6):
    caja((ancho, 0.3, fondo), base=(0, 0, 0), mat="BLANCO")
    for p in range(plantas):
        y = 0.3 + p * alto_planta
        retr = 2.0 if p > 0 else 0.0
        caja((ancho - 0.6, alto_planta - 0.4, fondo - 0.6 - retr), base=(0, y, -retr / 2), mat="CRISTAL")
        caja((ancho + 0.3, 0.4, fondo + 0.3), base=(0, y + alto_planta - 0.4, 0), mat="EQUIPO" if p == 0 else "BLANCO")
    caja((ancho * 0.4, 0.5, 0.06), base=(0, 0.3 + alto_planta - 0.35, fondo / 2 + 0.2), mat="RÓTULO_1")
    caja((2.2, 2.6, 0.1), base=(0, 0.3, fondo / 2 - 0.25), mat="GRIS_OSCURO")
    ancla("PUERTA_hospitality_baja", (0, 0, fondo / 2 + 0.5), mira=(0, 0, fondo))
    ancla("CAM_entrada", (0, 3.0, fondo / 2 + 12), mira=(0, 0, 0))
    for x in (-ancho / 2 + 2, ancho / 2 - 2):
        ancla("SITIO_de_pie", (x, 0, fondo / 2 + 1.5), mira=(x, 0, fondo / 2 + 3))
    for x in (-ancho / 2 - 1.2, ancho / 2 + 1.2):
        esfera(0.7, (x, 1.0, fondo / 2 + 0.8), mat="PLANTA", estira_y=1.3)
        caja((1.1, 0.6, 1.1), base=(x, 0, fondo / 2 + 0.8), mat="GRIS_OSCURO")


@pieza("paddock", "exterior/hospitality_pequena", "edificio", **P)
def hospitality_pequena():
    """Equipos pequeños: una planta, 12 × 8 m."""
    _hospitality(12, 8, 1)


@pieza("paddock", "exterior/hospitality_mediana", "edificio", **P)
def hospitality_mediana():
    """Dos plantas con terraza delantera, 16 × 9 m (como scripts/paddock/prueba_hospitality.py)."""
    _hospitality(16, 9, 2)
    ancla("PUERTA_hospitality_terraza", (5, 4.0, 2.0), mira=(5, 4.0, 5))


@pieza("paddock", "exterior/hospitality_grande", "edificio", **P)
def hospitality_grande():
    """Equipos grandes: tres plantas, 22 × 12 m."""
    _hospitality(22, 12, 3)
    ancla("PUERTA_hospitality_terraza", (7, 4.0, 3.5), mira=(7, 4.0, 7))


@pieza("paddock", "exterior/sala_prensa", "edificio", **P)
def sala_prensa_ext():
    """Sala de prensa de la FIA, 14 × 10 m."""
    caja((14, 5, 10), base=(0, 0, 0), mat="BLANCO")
    caja((14.3, 0.5, 10.3), base=(0, 5, 0), mat="GRIS_OSCURO")
    caja((6, 0.7, 0.06), base=(0, 3.8, 5.04), mat="RÓTULO_1")
    caja((2.4, 2.6, 0.1), base=(0, 0, 5.0), mat="CRISTAL")
    ancla("PUERTA_sala_prensa", (0, 0, 5.6), mira=(0, 0, 10))
    ancla("CAM_entrada", (0, 3, 17), mira=(0, 1, 0))


@pieza("paddock", "exterior/direccion_carrera", "edificio", **P)
def direccion_carrera_ext():
    """Torre de dirección de carrera, 10 × 10 m y 14 m de alto (también sirve de torre de control)."""
    caja((10, 9, 10), base=(0, 0, 0), mat="BLANCO")
    caja((11, 4, 11), base=(0, 9, 0), mat="CRISTAL")
    caja((11.4, 0.6, 11.4), base=(0, 13, 0), mat="GRIS_OSCURO")
    caja((4, 0.6, 0.06), base=(0, 7.5, 5.04), mat="RÓTULO_1")
    ancla("PUERTA_direccion_carrera", (0, 0, 5.6), mira=(0, 0, 10))


@pieza("paddock", "exterior/centro_medico", "edificio", **P)
def centro_medico():
    caja((10, 4, 8), base=(0, 0, 0), mat="BLANCO")
    caja((3, 0.6, 0.06), base=(0, 3.0, 4.04), mat="RÓTULO_1")


@pieza("paddock", "exterior/camion_equipo", "edificio", **P)
def camion_equipo():
    """Cabeza tractora y remolque (16,5 × 2,55 × 4 m) en el color del equipo; el lado largo (+z) da al paseo.

    Dentro del remolque está la oficina técnica (PUERTA_oficina_tecnica)."""
    caja((13.6, 2.9, 2.55), base=(-1.4, 1.1, 0), mat="EQUIPO")
    caja((13.6, 0.4, 2.55), base=(-1.4, 0.7, 0), mat="GRIS_OSCURO")
    caja((6, 0.7, 0.04), base=(-1.4, 2.4, 1.29), mat="RÓTULO_1")
    caja((2.6, 2.9, 2.5), base=(6.9, 0.9, 0), mat="EQUIPO_2")
    caja((2.4, 1.0, 0.04), base=(6.9, 2.6, 1.26), mat="CRISTAL")
    for x in (-6.5, -5.2, -3.9, 5.5, 7.5):
        for z in (-1.0, 1.0):
            cilindro(0.5, 0.35, base=(x, 0.5, z * 1.0), mat="NEGRO", tumbado="z")
    caja((1.0, 0.8, 0.8), base=(-3.0, 0, 1.7), mat="METAL")
    ancla("PUERTA_oficina_tecnica", (-3.0, 0, 2.6), mira=(-3.0, 0, 5))


@pieza("paddock", "exterior/carpa", "edificio", **P)
def carpa():
    """Carpa de 6 × 6 m con su lona."""
    for x in (-2.9, 2.9):
        for z in (-2.9, 2.9):
            cilindro(0.05, 3.0, base=(x, 0, z), mat="METAL", lados=6)
    caja((6.2, 0.3, 6.2), base=(0, 3.0, 0), mat="LONA")
    caja((6.2, 0.5, 0.05), base=(0, 2.6, 3.1), mat="EQUIPO")


@pieza("paddock", "exterior/toldo", "modulo", **P)
def toldo():
    """Toldo de 6 m para la lluvia (x de 0 a 6), encadenable."""
    for x in (0.1, 5.9):
        cilindro(0.05, 2.8, base=(x, 0, 2.8), mat="METAL", lados=6)
    caja((6, 0.15, 3.2), base=(3, 2.8, 1.4), mat="LONA")
    ancla("SIG", (6, 0, 0))


@pieza("paddock", "exterior/banco", "mueble", **P)
def banco():
    caja((2.0, 0.08, 0.45), base=(0, 0.42, 0), mat="MADERA")
    for x in (-0.85, 0.85):
        caja((0.08, 0.42, 0.4), base=(x, 0, 0), mat="METAL")
    for x in (-0.5, 0.5):
        ancla("SITIO_sentado", (x, 0, 0.1), mira=(x, 0, 2))


@pieza("paddock", "exterior/macetero", "mueble", **P)
def macetero():
    caja((1.2, 0.7, 1.2), base=(0, 0, 0), mat="GRIS_OSCURO")
    esfera(0.75, (0, 1.3, 0), mat="PLANTA", estira_y=1.3)


@pieza("paddock", "exterior/pantalla_crono", "mueble", **P)
def pantalla_crono():
    """Pantalla de tiempos en la plaza (abre clasificaciones)."""
    caja((0.3, 2.0, 0.3), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((3.0, 1.8, 0.25), base=(0, 2.0, 0), mat="GRIS_OSCURO")
    caja((2.8, 1.6, 0.03), base=(0, 2.1, 0.14), mat="PANTALLA")
    ancla("USO_pantalla_crono", (0, 0, 2.0), mira=(0, 0, 0))


@pieza("paddock", "exterior/tablon", "mueble", **P)
def tablon():
    """Tablón de la plaza (calendario, mundiales, historial)."""
    for x in (-1.4, 1.4):
        caja((0.1, 2.4, 0.1), base=(x, 0, 0), mat="METAL")
    caja((3.0, 1.5, 0.08), base=(0, 0.9, 0), mat="RÓTULO_1")
    ancla("USO_tablon", (0, 0, 1.4), mira=(0, 0, 0))


@pieza("paddock", "exterior/quiosco", "edificio", **P)
def quiosco():
    caja((3, 2.6, 3), base=(0, 0, 0), mat="BLANCO")
    caja((3.6, 0.2, 3.6), base=(0, 2.6, 0), mat="EQUIPO_2")
    caja((2.4, 1.0, 0.05), base=(0, 1.0, 1.52), mat="CRISTAL")
    ancla("SITIO_camarero", (0, 0, 0.5), mira=(0, 0, 3))


@pieza("paddock", "exterior/torniquetes", "mueble", **P)
def torniquetes():
    """Entrada y salida del paddock (abre el menú de salida: inicio, guardar, ajustes)."""
    for i in range(5):
        caja((0.25, 1.0, 1.0), base=(-2.4 + i * 1.2, 0, 0), mat="METAL")
    caja((6.0, 0.3, 1.2), base=(0, 2.6, 0), mat="RÓTULO_1")
    for x in (-3.0, 3.0):
        caja((0.2, 2.6, 0.2), base=(x, 0, 0), mat="GRIS_OSCURO")
    ancla("USO_salida", (0, 0, 1.5), mira=(0, 0, 0))


@pieza("paddock", "exterior/valla_tramo", "modulo", **P)
def valla_tramo():
    """Valla de 3 m (x de 0 a 3), encadenable."""
    caja((3.0, 1.1, 0.05), base=(1.5, 0.1, 0), mat="RÓTULO_1")
    for x in (0.05, 2.95):
        caja((0.08, 1.2, 0.5), base=(x, 0, 0), mat="METAL")
    ancla("SIG", (3, 0, 0))


@pieza("paddock", "exterior/banderola", "mueble", origen="pie", **P)
def banderola():
    cilindro(0.05, 6.0, base=(0, 0, 0), mat="METAL", lados=8)
    caja((0.05, 3.2, 1.0), base=(0, 2.6, 0.5), mat="EQUIPO")


@pieza("paddock", "exterior/farola", "mueble", **P)
def farola():
    cilindro(0.08, 5.0, base=(0, 0, 0), mat="GRIS_OSCURO", lados=8)
    caja((0.6, 0.15, 0.3), base=(0, 5.0, 0.2), mat="LUZ")


# =====================================================================================================
# Interiores (P3): 20 × 15 m como mucho, sin techo, con NAV, PUERTA_paddock y los USO_* de cada menú.
# =====================================================================================================


@pieza("paddock", "interiores/garaje", "interior", **P)
def interior_garaje():
    """Tu garaje por dentro (20 × 15 m): la calle de boxes al frente (+z), la puerta al paddock al fondo (-z)."""
    paredes(20, 15, alto=5.5, puertas=[("frente", 0, 16, 4.6), ("fondo", 0, 2.4)], mat="BLANCO")
    caja((19.6, 2.5, 0.1), base=(0, 0.5, -7.3), mat="EQUIPO_2")
    caja((8, 0.8, 0.05), base=(0, 3.6, -7.3), mat="RÓTULO_1")
    for x in (-5, 5):
        ancla("COCHE", (x, 0, 1.5), mira=(x, 0, 8))
    ancla("USO_coche", (0, 0, 3.5), mira=(0, 0, 0))
    with en((-8.5, 0, -5.5), 90):
        m_pizarra_reglajes()
    with en((-2.5, 0, -6.5), 0):
        m_pantallas_muro()
    with en((3.0, 0, -6.5), 0):
        m_mesa_telemetria()
    with en((8.5, 0, -4.5), -90):
        m_banco_motores()
    for i, z in enumerate((-1.5, 1.0, 3.5)):
        with en((-9.0, 0, z), 90):
            if i == 0:
                m_carro_neumaticos()
            else:
                m_torre_neumaticos()
    with en((9.0, 0, 3.0), -90):
        m_torre_neumaticos()
    for x, z in ((-7, 0), (-3, 0), (3, 0), (7, 0), (-5, 4.5), (5, 4.5)):
        ancla("SITIO_mecanico", (x, 0, z), mira=(-5 if x < 0 else 5, 0, 1.5))
    ancla("SITIO_ingeniero", (-2.5, 0, -5.0), mira=(-2.5, 0, -7))
    ancla("SITIO_ingeniero", (8.0, 0, 5.5), mira=(5, 0, 2))
    ancla("PUERTA_paddock", (0, 0, -7.9), mira=(0, 0, -10))
    ancla("CAM_entrada", (0, 14, 12), mira=(0, 0, 0))
    nav((-9.6, -7.3, 9.6, 7.5), (-1.2, -7.6, 1.2, -7.3))


@pieza("paddock", "interiores/hospitality_baja", "interior", **P)
def interior_hospitality_baja():
    """Planta baja del hospitality (18 × 12 m): mostrador, barra, mesas, vitrina de trofeos y sala de reuniones."""
    paredes(18, 12, alto=3.6, puertas=[("frente", 0, 2.4), ("der", -4.0, 1.4)], mat="BLANCO", suelo="MOQUETA")
    with en((0, 0, 3.6), 180):
        m_mostrador_hospitality()
    with en((-5.5, 0, -5.2), 0):
        m_barra()
    for x, z in ((-6, 0), (-2.5, -1.5), (1.5, 0.5)):
        with en((x, 0, z)):
            m_mesa_terraza()
    with en((-8.4, 0, 3.5), 90):
        m_vitrina_trofeos()
    # sala de reuniones acristalada (cambiar de piloto)
    caja((0.1, 3.0, 5.0), base=(3.6, 0, -3.5), mat="CRISTAL")
    caja((5.3, 3.0, 0.1), base=(6.25, 0, -1.0), mat="CRISTAL")
    with en((6.2, 0, -3.6)):
        m_mesa_reunion()
    with en((6.5, 0, 3.6), 180):
        m_sofa_reunion()
    caja((1.4, 3.6, 3.0), base=(8.2, 0, -4.0), mat="GRIS")  # hueco de escalera
    ancla("PUERTA_paddock", (0, 0, 5.9), mira=(0, 0, 8))
    ancla("PUERTA_hospitality_terraza", (8.7, 0, -4.0), mira=(10, 0, -4.0))
    ancla("CAM_entrada", (0, 12, 10), mira=(0, 0, 0))
    nav((-8.8, -5.8, 3.5, 5.8), (3.5, -0.9, 8.8, 5.8), (3.7, -5.8, 7.4, -1.1), (6.0, -1.2, 7.4, -0.9))


@pieza("paddock", "interiores/hospitality_terraza", "interior", **P)
def interior_hospitality_terraza():
    """Planta alta y terraza (18 × 12 m): comedor cerrado al fondo y terraza abierta al frente con barandilla."""
    caja((18, 0.1, 12), base=(0, -0.1, 0), mat="MADERA")
    caja((18, 3.2, 0.1), base=(0, 0, -6.0), mat="BLANCO")
    for x in (-9.0, 9.0):
        caja((0.1, 3.2, 12), base=(x, 0, 0), mat="BLANCO")
    caja((18, 3.2, 0.1), base=(0, 0, -0.5), mat="CRISTAL")
    caja((18, 1.0, 0.06), base=(0, 0, 5.95), mat="CRISTAL")
    caja((18, 0.06, 0.1), base=(0, 1.0, 5.95), mat="METAL")
    for x in (-5.5, -1.5, 2.5, 6.5):
        with en((x, 0, 3.0)):
            m_mesa_terraza()
    for x in (-5, 0, 5):
        with en((x, 0, -3.2)):
            m_mesa_reunion(uso=None) if x == 0 else m_mesa_terraza()
    caja((1.6, 0.1, 2.4), base=(-7.8, 0, -3.5), mat="GRIS")  # salida de la escalera
    ancla("PUERTA_hospitality_baja", (-7.8, 0, -3.5), mira=(-7.8, 0, 0))
    for x in (-7, 0, 7):
        ancla("SITIO_de_pie", (x, 0, 5.2), mira=(x, 0, 10))
    ancla("CAM_entrada", (0, 12, 14), mira=(0, 0, 1))
    nav((-8.9, 0.4, 8.9, 5.8), (-8.9, -5.9, 8.9, -0.6), (-1.2, -0.6, 1.2, 0.4))


@pieza("paddock", "interiores/oficina_tecnica", "interior", **P)
def interior_oficina_tecnica():
    """Oficina técnica (dentro del remolque ampliado, 14 × 8 m): mesa de planos, túnel de viento y despacho."""
    paredes(14, 8, alto=3.0, puertas=[("frente", -3.0, 1.2)], mat="BLANCO", suelo="MOQUETA")
    with en((-1.5, 0, 0.0)):
        m_mesa_planos()
    # pantalla grande del túnel de viento
    caja((3.6, 2.0, 0.1), base=(3.5, 0.6, -3.8), mat="PANTALLA")
    caja((3.8, 0.6, 0.6), base=(3.5, 0, -3.6), mat="GRIS_OSCURO")
    ancla("USO_tunel_viento", (3.5, 0, -2.2), mira=(3.5, 0, -4))
    with en((-5.0, 0, -3.3)):
        m_mesa_telemetria()
    # despacho del director técnico
    caja((0.1, 3.0, 4.0), base=(4.0, 0, 2.0), mat="CRISTAL")
    caja((1.6, 0.75, 0.8), base=(5.6, 0, 2.2), mat="MADERA")
    ancla("SITIO_director_tecnico", (5.6, 0, 1.4), mira=(5.6, 0, 3))
    ancla("PUERTA_paddock", (-3.0, 0, 3.9), mira=(-3.0, 0, 6))
    ancla("CAM_entrada", (0, 10, 9), mira=(0, 0, 0))
    nav((-6.8, -3.8, 6.8, 0.0), (-6.8, 0.0, 3.9, 3.8), (4.1, 0.0, 6.8, 1.2))


@pieza("paddock", "interiores/sala_prensa", "interior", **P)
def interior_sala_prensa():
    """Sala de prensa (16 × 12 m): mesa de ponentes al fondo, filas de periodistas, cámaras y expositor de portadas."""
    paredes(16, 12, alto=4.0, puertas=[("frente", 5.5, 2.0)], mat="BLANCO", suelo="MOQUETA")
    with en((0, 0.4, -5.8)):
        m_fondo_patrocinadores()
    caja((8, 0.4, 2.5), base=(0, 0, -4.6), mat="GRIS_OSCURO")  # tarima
    caja((4.5, 0.75, 0.8), base=(0, 0.4, -4.4), mat="EQUIPO_2")
    for x in (-1.5, 0, 1.5):
        ancla("SITIO_ponente", (x, 0.4, -5.2), mira=(x, 0.4, 0))
    with en((3.2, 0.4, -4.0), 180):
        m_atril()
    for fila in range(4):
        for col in range(8):
            x, z = -5.25 + col * 1.5, -1.0 + fila * 1.4
            if abs(x) < 0.5:
                continue
            caja((0.5, 0.45, 0.5), base=(x, 0, z), mat="GRIS_OSCURO")
            ancla("SITIO_periodista", (x, 0, z), mira=(x, 0, -6))
    for x in (-5.5, 0, 5.5):
        with en((x, 0, 4.6), 180):
            m_camara_tv()
    for x in (-3.5, 3.5):
        with en((x, 0.4, -3.0), 180):
            m_foco_rueda_prensa()
    caja((2.4, 1.6, 0.1), base=(-7.0, 0.6, 4.0), mat="RÓTULO_2")
    ancla("USO_expositor_portadas", (-6.0, 0, 4.0), mira=(-8, 0, 4.0))
    ancla("PUERTA_paddock", (5.5, 0, 5.9), mira=(5.5, 0, 8))
    ancla("CAM_entrada", (0, 11, 10), mira=(0, 0, -1))
    nav((-7.8, -3.3, 7.8, 5.8), (-4.0, -5.8, 4.0, -3.3))


@pieza("paddock", "interiores/direccion_carrera", "interior", **P)
def interior_direccion_carrera():
    """Dirección de carrera (12 × 10 m): mesa de comisarios, pantalla de la parrilla y muro de pantallas."""
    paredes(12, 10, alto=3.2, puertas=[("frente", 0, 1.6)], mat="BLANCO", suelo="MOQUETA")
    with en((0, 0, -2.0), 180):
        m_mesa_comisarios()
    for x in (-3.6, -1.2, 1.2, 3.6):
        caja((2.2, 1.3, 0.08), base=(x, 1.2, -4.85), mat="PANTALLA")
    caja((3.0, 1.8, 0.08), base=(5.9, 0.6, 1.5), mat="PANTALLA")
    ancla("USO_parrilla", (4.8, 0, 1.5), mira=(6, 0, 1.5))
    ancla("PUERTA_paddock", (0, 0, 4.9), mira=(0, 0, 7))
    ancla("CAM_entrada", (0, 9, 8), mira=(0, 0, -1))
    nav((-5.8, -0.5, 5.8, 4.8), (-5.8, -4.8, -2.4, -0.5), (2.4, -4.8, 5.8, -0.5))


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
