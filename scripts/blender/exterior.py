"""Exterior del paddock (bloque P1 de PLAN-BLENDER.md).

Sustituyen a las 17 piezas provisionales de exterior/ que quedaban del bloque 0 (la fila de garajes y el camión ya
son las buenas, en boxes.py) con la **misma clave, medidas, caja y anclas** (nombre, posición y giro), así que el
paddock cambia de aspecto sin tocar su código: `data/paddock.json` copia la caja de cada pieza para apartar su huella
de la navegación, y `src/paddock/mundo.ts` saca las puertas y los usos de las anclas.

Pensadas para el instanciado del paddock (una InstancedMesh por material y por pieza que se repite): pocos materiales
por pieza, y dos como mucho en las que más se repiten (bancos, farolas, maceteros, banderolas y vallas).

Coordenadas del juego: x derecha, y arriba, z hacia el frente de la pieza. Ver CONTRATO-RECURSOS.md.
"""
from kit import caja, cilindro, cono, cuad, esfera, viga, ancla, pieza

# =====================================================================================================
# Hospitality: tres variantes según la categoría del equipo
# =====================================================================================================

AP = 3.6  # alto de cada planta (cristal 3,2 + forjado 0,4)
ZOC = 0.3  # zócalo


def _hospitality(ancho, fondo, plantas, terraza=None):
    """Hospitality de `plantas` plantas, de ancho × fondo en planta baja; las de arriba retranqueadas 2 m con terraza
    delantera bajo el vuelo del forjado. terraza: x de la puerta de la terraza (ancla PUERTA_hospitality_terraza)."""
    hx, hz = ancho / 2, fondo / 2
    caja((ancho, ZOC, fondo), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((3.2, 0.15, 0.9), base=(0, 0, hz + 0.45), mat="GRIS_OSCURO")  # escalón de la entrada
    for p in range(plantas):
        y = ZOC + p * AP
        retr = 2.0 if p > 0 else 0.0
        d = fondo - 0.6 - retr
        zc = -retr / 2
        zf, zb = zc + d / 2, zc - d / 2  # frente y fondo de la cristalera
        # cristalera de toda la planta y, delante, los montantes
        caja((ancho - 0.6, 3.2, d), base=(0, y, zc), mat="CRISTAL")
        n = max(2, round((ancho - 0.6) / 1.8))
        for i in range(n + 1):
            x = -(hx - 0.3) + i * (ancho - 0.6) / n
            if p == 0 and abs(x) < 1.4:
                continue  # hueco de la puerta
            caja((0.07, 3.2, 0.07), base=(x, y, zf + 0.02), mat="GRIS_OSCURO")
        caja((ancho - 0.6, 0.07, 0.07), base=(0, y + 2.55, zf + 0.02), mat="GRIS_OSCURO")  # travesaño
        # costados del color del equipo y fachada trasera blanca con una franja de ventanas
        for s in (-1, 1):
            caja((0.3, 3.2, d + 0.1), base=(s * (hx - 0.3), y, zc), mat="EQUIPO")
        for y0, h in ((y, 0.9), (y + 2.6, 0.6)):
            caja((ancho - 0.6, h, 0.2), base=(0, y0, zb + 0.05), mat="BLANCO")
        for i in range(1, 4):
            x = -(hx - 0.3) + i * (ancho - 0.6) / 4
            caja((0.25, 1.7, 0.2), base=(x, y + 0.9, zb + 0.05), mat="BLANCO")
        # forjado volado (del color del equipo en la planta baja) con la luz del vuelo
        caja((ancho + 0.3, 0.4, fondo + 0.3), base=(0, y + 3.2, 0), mat="EQUIPO" if p == 0 else "BLANCO")
        caja((ancho - 1.0, 0.02, 0.12), base=(0, y + 3.18, hz - 0.05), mat="LUZ")
        if p > 0:
            # terraza: tarima, barandilla de cristal, pilares en las esquinas y mesas altas
            caja((ancho - 0.6, 0.1, hz - zf), base=(0, y, (hz + zf) / 2), mat="GRIS_OSCURO")
            caja((ancho - 0.6, 1.0, 0.04), base=(0, y + 0.1, hz - 0.08), mat="CRISTAL")
            caja((ancho - 0.6, 0.05, 0.08), base=(0, y + 1.1, hz - 0.08), mat="BLANCO")
            for s in (-1, 1):
                caja((0.04, 1.0, hz - zf), base=(s * (hx - 0.32), y + 0.1, (hz + zf) / 2), mat="CRISTAL")
                cilindro(0.12, 3.1, base=(s * (hx - 0.5), y + 0.1, hz - 0.35), mat="BLANCO", lados=10)
            k = max(2, int((ancho - 4) / 3.6))
            for i in range(k):
                x = -(hx - 2.2) + i * (ancho - 4.4) / max(1, k - 1)
                if terraza is not None and abs(x - terraza) < 1.3:
                    continue
                cilindro(0.04, 1.05, base=(x, y + 0.1, zf + 1.0), mat="GRIS_OSCURO", lados=6)
                cilindro(0.32, 0.04, base=(x, y + 1.15, zf + 1.0), mat="BLANCO", lados=12)
            if terraza is not None and p == 1:
                # puerta corredera de la terraza
                for s in (-1, 1):
                    caja((0.12, 3.2, 0.12), base=(terraza + s * 0.9, y, zf + 0.03), mat="GRIS_OSCURO")
                caja((1.92, 0.12, 0.12), base=(terraza, y + 2.6, zf + 0.03), mat="GRIS_OSCURO")
    # entrada de la planta baja: marco del segundo color, puertas de cristal y alfombra
    zf0 = hz - 0.3
    for s in (-1, 1):
        caja((0.15, 2.75, 0.2), base=(s * 1.2, ZOC, zf0 + 0.05), mat="EQUIPO_2")
        caja((1.0, 2.6, 0.05), base=(s * 0.55, ZOC, zf0 + 0.04), mat="GRIS_OSCURO")
        caja((0.8, 2.4, 0.06), base=(s * 0.55, ZOC + 0.1, zf0 + 0.04), mat="CRISTAL")
    caja((2.55, 0.15, 0.2), base=(0, ZOC + 2.6, zf0 + 0.05), mat="EQUIPO_2")
    # rótulo del equipo sobre la entrada (el mismo hueco que la provisional)
    caja((ancho * 0.4, 0.5, 0.06), base=(0, ZOC + AP - 0.35, hz + 0.2), mat="RÓTULO_1")
    # jardineras a los lados de la fachada
    for x in (-hx - 1.2, hx + 1.2):
        caja((1.1, 0.55, 1.1), base=(x, 0, hz + 0.8), mat="GRIS_OSCURO", bisel=0.03)
        esfera(0.7, (x, 1.0, hz + 0.8), mat="PLANTA", estira_y=1.3)
    ancla("PUERTA_hospitality_baja", (0, 0, hz + 0.5), mira=(0, 0, fondo))
    ancla("CAM_entrada", (0, 3.0, hz + 12), mira=(0, 0, 0))
    for x in (-hx + 2, hx - 2):
        ancla("SITIO_de_pie", (x, 0, hz + 1.5), mira=(x, 0, hz + 3))
    if terraza is not None:
        y = ZOC + AP + 0.1
        zf = -1.0 + (fondo - 2.6) / 2
        ancla("PUERTA_hospitality_terraza", (terraza, y, zf - 0.2), mira=(terraza, y, fondo))


@pieza("paddock", "exterior/hospitality_pequena", "edificio")
def hospitality_pequena():
    """Equipos pequeños: una planta acristalada de 12 × 8 m."""
    _hospitality(12, 8, 1)


@pieza("paddock", "exterior/hospitality_mediana", "edificio")
def hospitality_mediana():
    """Dos plantas con terraza delantera, 16 × 9 m."""
    _hospitality(16, 9, 2, terraza=5.0)


@pieza("paddock", "exterior/hospitality_grande", "edificio")
def hospitality_grande():
    """Equipos grandes: tres plantas, 22 × 12 m, con terrazas en las dos de arriba."""
    _hospitality(22, 12, 3, terraza=7.0)


# =====================================================================================================
# Edificios de la FIA y servicios
# =====================================================================================================


@pieza("paddock", "exterior/sala_prensa", "edificio")
def sala_prensa():
    """Sala de prensa de la FIA, 14 × 10 m: porche de entrada metido en la fachada, ventanas corridas y rótulo."""
    caja((14.1, 0.3, 10.1), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((14, 5, 8.5), base=(0, 0, -0.75), mat="BLANCO")
    for s in (-1, 1):
        caja((5, 5, 1.5), base=(s * 4.5, 0, 4.25), mat="BLANCO")  # alas delanteras
        caja((3.6, 2.0, 0.04), base=(s * 4.5, 1.2, 5.02), mat="CRISTAL")
        for k in range(4):
            caja((0.06, 2.0, 0.06), base=(s * (3.0 + k * 1.0), 1.2, 5.04), mat="GRIS_OSCURO")
        caja((0.04, 2.0, 8.0), base=(s * 7.02, 1.2, -0.5), mat="CRISTAL")  # ventanas corridas de los costados
        for k in range(9):
            caja((0.06, 2.0, 0.06), base=(s * 7.04, 1.2, -4.5 + k * 1.0), mat="GRIS_OSCURO")
        caja((0.08, 0.1, 8.1), base=(s * 7.04, 3.2, -0.5), mat="GRIS_OSCURO")
    # porche: dintel, luz en el techo y la entrada acristalada al fondo
    caja((4, 1.3, 1.5), base=(0, 3.7, 4.25), mat="BLANCO")
    caja((3.0, 0.02, 0.25), base=(0, 3.68, 4.25), mat="LUZ")
    caja((4, 3.7, 0.08), base=(0, 0, 3.54), mat="CRISTAL")
    for x in (-1.95, -0.6, 0.6, 1.95):
        caja((0.1, 3.7, 0.1), base=(x, 0, 3.56), mat="GRIS_OSCURO")
    caja((4, 0.1, 0.1), base=(0, 2.5, 3.56), mat="GRIS_OSCURO")
    # trasera: puerta de servicio y rejillas de las máquinas
    caja((1.2, 2.3, 0.06), base=(3.5, 0.3, -5.02), mat="GRIS_OSCURO")
    for x in (-4.0, -1.5):
        caja((1.8, 1.0, 0.06), base=(x, 3.2, -5.02), mat="GRIS_OSCURO")
    caja((14.3, 0.5, 10.3), base=(0, 5, 0), mat="GRIS_OSCURO")  # cornisa
    caja((6, 0.7, 0.06), base=(0, 3.8, 5.04), mat="RÓTULO_1")
    ancla("PUERTA_sala_prensa", (0, 0, 5.6), mira=(0, 0, 10))
    ancla("CAM_entrada", (0, 3, 17), mira=(0, 1, 0))


@pieza("paddock", "exterior/direccion_carrera", "edificio")
def direccion_carrera():
    """Torre de dirección de carrera (también sirve de torre de control): fuste blanco con ranuras de cristal y cabina
    acristalada con el cristal inclinado hacia fuera, bajo una cubierta volada."""
    caja((10.1, 0.4, 10.1), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((10, 9, 10), base=(0, 0, 0), mat="BLANCO")
    # ranuras verticales de cristal en las cuatro caras (en el frente, a los lados del rótulo)
    for s in (-1, 1):
        for t in (-3.5, 3.5):
            caja((0.9, 7.6, 0.04), base=(t, 0.9, s * 5.02), mat="CRISTAL")
            caja((0.04, 7.6, 0.9), base=(s * 5.02, 0.9, t), mat="CRISTAL")
    caja((10.04, 0.2, 10.04), base=(0, 4.5, 0), mat="GRIS_OSCURO")  # línea de forjado
    # entrada con marquesina
    caja((2.4, 3.0, 0.06), base=(0, 0.4, 5.02), mat="CRISTAL")
    for x in (-1.25, 0, 1.25):
        caja((0.1, 3.0, 0.08), base=(x, 0.4, 5.04), mat="GRIS_OSCURO")
    caja((3.2, 0.15, 0.7), base=(0, 3.5, 5.35), mat="BLANCO")
    caja((2.6, 0.02, 0.3), base=(0, 3.48, 5.35), mat="LUZ")
    caja((4, 0.6, 0.06), base=(0, 7.5, 5.04), mat="RÓTULO_1")
    # cabina
    caja((11.2, 0.3, 11.2), base=(0, 9, 0), mat="GRIS_OSCURO")
    caja((9.6, 3.4, 9.6), base=(0, 9.3, 0), mat="GRIS_OSCURO")  # interior en penumbra tras el cristal
    y0, y1, a, b = 9.3, 12.9, 5.2, 5.5
    for s in (-1, 1):
        cuad((-a, y0, s * a), (a, y0, s * a), (b, y1, s * b), (-b, y1, s * b), mat="CRISTAL")
        cuad((s * a, y0, -a), (s * a, y0, a), (s * b, y1, b), (s * b, y1, -b), mat="CRISTAL")
        for t in (-a, -2.6, 0.0, 2.6, a):
            k = b / a
            viga((t, y0, s * a), (t * k, y1, s * b), grosor=0.1, mat="GRIS_OSCURO")
            if abs(t) < a:
                viga((s * a, y0, t), (s * b, y1, t * k), grosor=0.1, mat="GRIS_OSCURO")
    caja((11.0, 0.1, 11.0), base=(0, 12.9, 0), mat="GRIS_OSCURO")
    for z in (-3, 0, 3):
        caja((8, 0.02, 0.2), base=(0, 12.88, z), mat="LUZ")
    caja((11.4, 0.6, 11.4), base=(0, 13, 0), mat="BLANCO")  # cubierta volada
    ancla("PUERTA_direccion_carrera", (0, 0, 5.6), mira=(0, 0, 10))


@pieza("paddock", "exterior/centro_medico", "edificio")
def centro_medico():
    """Centro médico: módulo blanco con la franja y la cruz rojas, puertas anchas para las camillas y rótulo."""
    caja((10, 0.3, 8), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((9.9, 3.6, 7.9), base=(0, 0, 0), mat="BLANCO")
    caja((10, 0.3, 8), base=(0, 2.9, 0), mat="ROJO")
    caja((10, 0.4, 8), base=(0, 3.6, 0), mat="BLANCO")
    # entrada de camillas: puertas correderas de cristal con su marco y una luz encima
    caja((2.8, 2.6, 0.06), base=(-2.2, 0.3, 3.96), mat="GRIS_OSCURO")
    caja((1.25, 2.45, 0.08), base=(-2.85, 0.3, 3.97), mat="CRISTAL")
    caja((1.25, 2.45, 0.08), base=(-1.55, 0.3, 3.97), mat="CRISTAL")
    caja((2.0, 0.04, 0.08), base=(-2.2, 2.7, 3.97), mat="LUZ")
    # cruz roja en el frente y en los costados
    caja((1.2, 0.36, 0.04), base=(2.6, 1.42, 3.97), mat="ROJO")
    caja((0.36, 1.2, 0.04), base=(2.6, 1.0, 3.97), mat="ROJO")
    for s in (-1, 1):
        caja((0.04, 0.36, 1.2), base=(s * 4.97, 1.42, 0), mat="ROJO")
        caja((0.04, 1.2, 0.36), base=(s * 4.97, 1.0, 0), mat="ROJO")
        # ventanas de los costados
        for z in (-2.6, 2.6):
            caja((0.04, 1.1, 1.6), base=(s * 4.97, 1.3, z), mat="CRISTAL")
    caja((1.0, 1.1, 0.04), base=(4.2, 1.3, 3.97), mat="CRISTAL")
    # trasera: puerta y unidades de aire
    caja((1.0, 2.2, 0.04), base=(-3.0, 0.3, -3.97), mat="GRIS_OSCURO")
    for x in (1.0, 3.0):
        caja((1.2, 0.9, 0.04), base=(x, 1.3, -3.97), mat="CRISTAL")
    caja((3, 0.6, 0.06), base=(0, 3.0, 4.04), mat="RÓTULO_1")


@pieza("paddock", "exterior/carpa", "edificio")
def carpa():
    """Carpa de invitados de 6 × 6 m: tejado a cuatro aguas de lona, faldones del equipo y mesas altas."""
    for x in (-2.9, 2.9):
        for z in (-2.9, 2.9):
            cilindro(0.05, 3.05, base=(x, 0, z), mat="METAL", lados=6)
            caja((0.3, 0.04, 0.3), base=(x, 0, z), mat="METAL")
    for s in (-1, 1):
        viga((-2.9, 2.75, s * 2.9), (2.9, 2.75, s * 2.9), grosor=0.06, mat="METAL")
        viga((s * 2.9, 2.75, -2.9), (s * 2.9, 2.75, 2.9), grosor=0.06, mat="METAL")
    # tejado: cuatro faldones de lona hasta un remate plano
    ye, yt, e, t = 3.05, 3.3, 3.1, 0.3
    cuad((-e, ye, e), (e, ye, e), (t, yt, t), (-t, yt, t), mat="LONA")
    cuad((e, ye, -e), (-e, ye, -e), (-t, yt, -t), (t, yt, -t), mat="LONA")
    cuad((e, ye, e), (e, ye, -e), (t, yt, -t), (t, yt, t), mat="LONA")
    cuad((-e, ye, -e), (-e, ye, e), (-t, yt, t), (-t, yt, -t), mat="LONA")
    cuad((-t, yt, t), (t, yt, t), (t, yt, -t), (-t, yt, -t), mat="LONA")
    # faldones del color del equipo (el de delante es el de la provisional)
    caja((6.2, 0.5, 0.05), base=(0, 2.6, 3.1), mat="EQUIPO")
    caja((6.2, 0.5, 0.05), base=(0, 2.6, -3.075), mat="EQUIPO")
    for s in (-1, 1):
        caja((0.05, 0.5, 6.1), base=(s * 3.075, 2.6, 0), mat="EQUIPO")
    # mesas altas con el mantel de lona
    for x, z in ((-1.3, 0.6), (1.3, 0.6), (0, -1.4)):
        cono(0.36, 0.3, 1.08, base=(x, 0, z), mat="LONA", lados=10)
        cilindro(0.36, 0.03, base=(x, 1.08, z), mat="LONA", lados=10)


@pieza("paddock", "exterior/quiosco", "edificio")
def quiosco():
    """Quiosco de café: cabina blanca con el mostrador abierto al frente, la cafetera y el tejado volado."""
    caja((3, 0.1, 3), base=(0, 0, 0), mat="GRIS_OSCURO")
    caja((3, 2.6, 0.12), base=(0, 0, -1.44), mat="BLANCO")
    for s in (-1, 1):
        caja((0.12, 2.6, 3), base=(s * 1.44, 0, 0), mat="BLANCO")
    caja((3, 1.05, 0.12), base=(0, 0, 1.44), mat="EQUIPO_2")
    caja((3.2, 0.06, 0.5), base=(0, 1.05, 1.45), mat="BLANCO")  # mostrador
    caja((3, 0.45, 0.12), base=(0, 2.15, 1.44), mat="BLANCO")
    caja((2.2, 0.32, 0.03), base=(0, 2.2, 1.515), mat="RÓTULO_1")
    # dentro: encimera del fondo, cafetera y molinillo
    caja((2.6, 0.9, 0.5), base=(0, 0.1, -1.13), mat="GRIS_OSCURO")
    caja((0.6, 0.45, 0.38), base=(-0.5, 1.0, -1.13), mat="METAL")
    cilindro(0.08, 0.35, base=(0.4, 1.0, -1.13), mat="METAL", lados=8)
    caja((2.4, 0.02, 0.2), base=(0, 2.58, 0.9), mat="LUZ")
    caja((3.6, 0.2, 3.6), base=(0, 2.6, 0), mat="EQUIPO_2")  # tejado
    # dos taburetes delante del mostrador
    for x in (-0.8, 0.8):
        cilindro(0.025, 0.72, base=(x, 0, 1.62), mat="METAL", lados=6)
        cilindro(0.17, 0.05, base=(x, 0.72, 1.62), mat="GRIS_OSCURO", lados=10)
    ancla("SITIO_camarero", (0, 0, 0.5), mira=(0, 0, 3))


# =====================================================================================================
# Módulos que se encadenan (origen en el extremo izquierdo, x = 0)
# =====================================================================================================


@pieza("paddock", "exterior/toldo", "modulo")
def toldo():
    """Toldo de 6 m para la lluvia (x de 0 a 6), encadenable: lona inclinada colgada atrás y apoyada en dos postes."""
    for x in (0.1, 5.9):
        cilindro(0.05, 2.72, base=(x, 0, 2.8), mat="METAL", lados=6)
    caja((6, 0.08, 0.08), base=(3, 2.84, -0.15), mat="METAL")  # riel de la pared
    caja((6, 0.08, 0.08), base=(3, 2.68, 2.8), mat="METAL")
    for x in (0.1, 3.0, 5.9):
        viga((x, 2.86, -0.15), (x, 2.71, 2.95), grosor=0.05, mat="METAL")
    cuad((0, 2.95, -0.2), (6, 2.95, -0.2), (6, 2.79, 3.0), (0, 2.79, 3.0), mat="LONA")
    caja((6, 0.25, 0.02), base=(3, 2.54, 2.99), mat="LONA")  # faldón
    ancla("SIG", (6, 0, 0))


@pieza("paddock", "exterior/valla_tramo", "modulo")
def valla_tramo():
    """Valla de 3 m (x de 0 a 3), encadenable: bastidor de tubo, pies y una lona con publicidad."""
    for x in (0.05, 2.95):
        cilindro(0.025, 1.2, base=(x, 0, 0), mat="METAL", lados=6)
        caja((0.1, 0.07, 0.5), base=(x, 0, 0), mat="METAL")
    for y in (0.12, 1.12):
        caja((2.9, 0.04, 0.04), base=(1.5, y, 0), mat="METAL")
    caja((2.84, 0.94, 0.02), base=(1.5, 0.16, 0), mat="RÓTULO_1")
    ancla("SIG", (3, 0, 0))


# =====================================================================================================
# Mobiliario de la plaza y del paseo
# =====================================================================================================


@pieza("paddock", "exterior/banco", "mueble")
def banco():
    """Banco sin respaldo de listones de madera sobre dos patas de acero."""
    for z in (-0.1725, -0.0575, 0.0575, 0.1725):
        caja((2.0, 0.05, 0.1), base=(0, 0.45, z), mat="MADERA")
    for x in (-0.8, 0.8):
        for z in (-0.16, 0.16):
            caja((0.06, 0.45, 0.05), base=(x, 0, z), mat="METAL")
        caja((0.06, 0.05, 0.42), base=(x, 0.4, 0), mat="METAL")
    for x in (-0.5, 0.5):
        ancla("SITIO_sentado", (x, 0, 0.1), mira=(x, 0, 2))


@pieza("paddock", "exterior/macetero", "mueble")
def macetero():
    """Macetero cuadrado con un arbolito."""
    caja((1.2, 0.64, 1.2), base=(0, 0, 0), mat="GRIS_OSCURO", bisel=0.03)
    caja((1.28, 0.06, 1.28), base=(0, 0.64, 0), mat="GRIS_OSCURO")
    cono(0.06, 0.04, 1.1, base=(0, 0.7, 0), mat="GRIS_OSCURO", lados=6)
    esfera(0.75, (0, 1.6, 0), mat="PLANTA", estira_y=0.9)
    esfera(0.45, (0.22, 1.25, 0.18), mat="PLANTA")
    esfera(0.4, (-0.25, 1.3, -0.15), mat="PLANTA")


@pieza("paddock", "exterior/pantalla_crono", "mueble")
def pantalla_crono():
    """Pantalla de tiempos de la plaza sobre dos patas (abre los mundiales)."""
    for x in (-1.0, 1.0):
        caja((0.4, 0.06, 0.3), base=(x, 0, 0), mat="METAL")
        caja((0.16, 2.0, 0.16), base=(x, 0.06, -0.04), mat="GRIS_OSCURO")
    caja((3.0, 1.8, 0.25), base=(0, 2.0, -0.025), mat="GRIS_OSCURO", bisel=0.03)
    caja((2.8, 1.6, 0.03), base=(0, 2.1, 0.14), mat="PANTALLA")
    caja((2.9, 0.06, 0.2), base=(0, 3.74, 0.0), mat="METAL")  # visera
    ancla("USO_pantalla_crono", (0, 0, 2.0), mira=(0, 0, 0))


@pieza("paddock", "exterior/tablon", "mueble")
def tablon():
    """Tablón de anuncios de la plaza (calendario e historial): el hueco del rótulo en un marco sobre dos postes."""
    for x in (-1.4, 1.4):
        caja((0.08, 2.4, 0.08), base=(x, 0, 0), mat="METAL")
    caja((3.0, 1.55, 0.06), base=(0, 0.85, -0.01), mat="GRIS_OSCURO")
    caja((2.84, 1.4, 0.08), base=(0, 0.925, 0), mat="RÓTULO_1")
    caja((3.0, 0.05, 0.1), base=(0, 2.35, 0), mat="METAL")
    ancla("USO_tablon", (0, 0, 1.4), mira=(0, 0, 0))


@pieza("paddock", "exterior/torniquetes", "mueble")
def torniquetes():
    """Entrada y salida del paddock: pórtico con el rótulo y cinco torniquetes de trípode con su lector."""
    for x in (-3.0, 3.0):
        caja((0.2, 2.6, 0.2), base=(x, 0, 0), mat="GRIS_OSCURO")
    caja((6.2, 0.3, 1.0), base=(0, 2.6, 0), mat="GRIS_OSCURO")
    for s in (-1, 1):
        caja((5.6, 0.22, 0.1), base=(0, 2.64, s * 0.55), mat="RÓTULO_1")
    for i in range(5):
        x = -2.4 + i * 1.2
        caja((0.25, 0.95, 0.9), base=(x, 0, 0), mat="METAL", bisel=0.02)
        caja((0.27, 0.05, 0.92), base=(x, 0.95, 0), mat="GRIS_OSCURO")
        caja((0.12, 0.02, 0.16), base=(x, 1.0, 0.28), mat="LUZ")  # lector de la acreditación
        for dy, dz in ((0.0, 0.0), (-0.22, -0.12), (0.22, -0.12)):
            viga((x + 0.13, 0.8 + dy * 0.4, dz), (x + 0.6, 0.8 + dy, dz + 0.05), grosor=0.035, mat="METAL")
    ancla("USO_salida", (0, 0, 1.5), mira=(0, 0, 0))


@pieza("paddock", "exterior/banderola", "mueble", origen="pie")
def banderola():
    """Banderola del equipo: mástil con dos brazos que tensan la lona (origen en el pie del mástil)."""
    cono(0.05, 0.035, 6.0, base=(0, 0, 0), mat="METAL", lados=8)
    for y in (2.58, 5.86):
        caja((0.03, 0.04, 1.0), base=(0, y, 0.5), mat="METAL")
    caja((0.02, 3.2, 0.95), base=(0, 2.62, 0.5), mat="EQUIPO")


@pieza("paddock", "exterior/farola", "mueble")
def farola():
    """Farola del paseo: fuste cónico con su basa y una luminaria plana volada hacia el frente."""
    cono(0.08, 0.07, 0.5, base=(0, 0, 0), mat="GRIS_OSCURO", lados=8)
    cono(0.065, 0.045, 4.55, base=(0, 0.5, 0), mat="GRIS_OSCURO", lados=8)
    caja((0.06, 0.06, 0.2), base=(0, 4.97, 0.05), mat="GRIS_OSCURO")
    caja((0.6, 0.12, 0.3), base=(0, 5.03, 0.2), mat="GRIS_OSCURO", bisel=0.02)
    caja((0.54, 0.02, 0.24), base=(0, 5.01, 0.2), mat="LUZ")
