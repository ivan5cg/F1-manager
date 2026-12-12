"""Edificio de boxes, torre de control y zona de equipos (bloque 2 de PLAN-BLENDER.md).

Las piezas del garaje son **las mismas** en los circuitos y en el paddock: la misma función construye
`paddock/exterior/garaje_modulo` (la fila de garajes de Gemini) y `kit/boxes/garaje` (el edificio de boxes de los
circuitos). Las buenas sustituyen a las provisionales del bloque 0 con la misma clave, medidas y anclas.

Coordenadas del contrato (CONTRATO-RECURSOS.md): x a la derecha, y arriba, z hacia el frente. En el garaje y en
los módulos del edificio el frente (+z) da a la calle de boxes: x de 0 a 10, frente en z = 10, fondo (el paddock)
en z = -10. Las plantas altas se modelan a su altura de verdad (empiezan en y = 6) para montarlas encima sin
cálculos. Las torres, el motorhome y el camión tienen el origen en el centro de su planta.

Los circuitos las meten por el propBuilder de map3d.ts (como las gradas), así que:
  - EQUIPO es el color de cada equipo y EQUIPO_2 su tono oscuro; ACENTO, el color del circuito;
  - RÓTULO_1 lleva el cartel del equipo (garajes, camión, motorhome) o una marca (tramos cerrados, torre);
  - _PAT 3 (garaje) pinta el fondo del garaje en penumbra, con estanterías y luces; 2 (cristal), las salas VIP;
  - _LOD: 0 se ve siempre, 1 de cerca y 2 de cerca con calidad 2 o 3.
"""
from kit import caja, cilindro, cuad, viga, ancla, detalle, pieza

W = 10.0  # ancho de una plaza (un módulo)
ZF, ZB = 10.0, -10.0  # frente (calle de boxes) y fondo (paddock)
HG = 6.0  # alto de la planta baja (con el cartel)
HP = 4.4  # alto de la puerta del garaje
ZR = -4.0  # fondo del garaje (detrás, almacén y oficinas)


def _datos(H, D=20.0, L=W, zf=ZF):
    """Medidas de referencia para map3d.ts: largo, fondo, alto y la z del frente."""
    return {"L": L, "D": D, "H": H, "zf": zf}


# =====================================================================================================
# Garaje (compartido): una plaza de equipo con el portón abierto, el interior en penumbra y el cartel encima
# =====================================================================================================


def garaje():
    """Una plaza de equipo de 10 × 20 m: portón abierto a la calle de boxes (+z) y puerta al paddock (-z)."""
    # el suelo asoma 2 cm sobre el del paddock y la calle de boxes (a ras, las dos caras parpadeaban)
    caja((W, 0.1, 20), base=(W / 2, -0.08, 0), mat="SUELO_CLARO")
    # muros medianeros (por dentro, en penumbra) y forjado. Los muros se quedan detrás de los pilares: si llegaban
    # al frente, su canto (gris oscuro) caía en el mismo plano que la cara del pilar y parpadeaba en rayas.
    # El canto exterior queda 1,2 cm dentro de los planos x = 0 y x = 10: a ras coincidía con las caras blancas del
    # forjado, los pilares y la fachada, y en el pasillo entre garajes parpadeaba entre blanco y negro.
    caja((0.288, HP, 19.6), base=(0.156, 0, -0.2), mat="GRIS_OSCURO")
    caja((0.288, HP, 19.6), base=(W - 0.156, 0, -0.2), mat="GRIS_OSCURO")
    caja((W, HG - HP, 20 - 0.3), base=(W / 2, HP, -0.15), mat="BLANCO", pat="cubierta")
    # pilares y dintel del frente, la franja del equipo y el cartel (4:1, como la lámina de rótulos)
    for x in (0.25, W - 0.25):
        caja((0.5, HP, 0.4), base=(x, 0, ZF - 0.2), mat="BLANCO")
        # pilar vestido: franja vertical del equipo y zócalo oscuro
        caja((0.22, HP - 0.9, 0.03), base=(x, 0.6, ZF + 0.015), mat="EQUIPO")
        caja((0.46, 0.45, 0.03), base=(x, 0, ZF + 0.015), mat="EQUIPO_2")
    caja((W, HG - HP, 0.3), base=(W / 2, HP, ZF - 0.15), mat="BLANCO")
    caja((W, 0.28, 0.05), base=(W / 2, HP, ZF + 0.025), mat="EQUIPO")
    caja((5.2, HG - HP - 0.28, 0.04), base=(W / 2, HP + 0.28, ZF + 0.02), mat="EQUIPO_2")  # marco del cartel
    caja((4.8, 1.2, 0.05), base=(W / 2, HP + 0.36, ZF + 0.045), mat="RÓTULO_1", pat="rotulo")
    # techo del garaje (oscuro) y el fondo con los paneles del equipo: el sombreador pinta estanterías y luces
    cuad((0.3, HP, ZR), (W - 0.3, HP, ZR), (W - 0.3, HP, ZF - 0.4), (0.3, HP, ZF - 0.4), mat="GRIS_OSCURO")
    cuad((0.3, 0, ZR), (W - 0.3, 0, ZR), (W - 0.3, HP, ZR), (0.3, HP, ZR), mat="EQUIPO", pat="garaje")
    # suelo de resina del box, con las plazas de los dos coches marcadas
    cuad((0.3, 0.03, ZR), (W - 0.3, 0.03, ZR), (W - 0.3, 0.03, ZF - 0.4), (0.3, 0.03, ZF - 0.4), mat="GRIS_OSCURO")
    for x in (3.0, 7.0):
        for dx in (-1.25, 1.25):
            caja((0.08, 0.01, 6.0), base=(x + dx, 0.03, 4.5), mat="BLANCO")
        caja((2.58, 0.01, 0.08), base=(x, 0.03, 1.5), mat="BLANCO")
    # cajón oscuro bajo el dintel, entre los pilares, con la fila de focos debajo (no sale de la fachada: el módulo
    # mantiene las medidas del contrato)
    caja((W - 1.0, 0.3, 0.9), base=(W / 2, HP - 0.3, ZF - 0.45), mat="GRIS_OSCURO")
    for x in (1.5, 3.75, 6.25, 8.5):
        caja((0.9, 0.02, 0.22), base=(x, HP - 0.32, ZF - 0.3), mat="LUZ", pat="foco")
    # fachada al paddock
    caja((W, HG, 0.3), base=(W / 2, 0, ZB + 0.2), mat="BLANCO")
    with detalle(1):
        # al paddock: zócalo del equipo, puerta y ventanas de las oficinas
        caja((W - 0.6, 2.7, 0.03), base=(W / 2, 0, ZB + 0.035), mat="EQUIPO_2")
        caja((1.6, 2.4, 0.04), base=(W / 2, 0, ZB + 0.02), mat="GRIS_OSCURO")
        caja((W - 1.2, 1.3, 0.04), base=(W / 2, 3.1, ZB + 0.02), mat="CRISTAL", pat="cristal")
        # tambor del portón enrollado y carriles
        caja((W - 1.0, 0.45, 0.45), centro=(W / 2, HP - 0.25, ZF - 0.65), mat="GRIS")
        # estanterías de neumáticos a los lados y armarios del equipo al fondo
        for x in (0.75, W - 0.75):
            caja((0.9, 2.3, 4.5), base=(x, 0, ZR + 3.0), mat="NEGRO")
        caja((W - 2.6, 1.0, 0.6), base=(W / 2, 0, ZR + 0.3), mat="EQUIPO_2")
        # pórtico con las pantallas de telemetría
        caja((W - 0.6, 0.15, 0.15), centro=(W / 2, HP - 0.6, 1.0), mat="GRIS_OSCURO")
        for x in (3.0, 7.0):
            caja((1.1, 0.65, 0.06), centro=(x, HP - 1.05, 1.0), mat="PANTALLA")
        # paneles del equipo en los muros, carros de herramientas y pantallas en el fondo
        for x, s in ((0.31, 1), (W - 0.31, -1)):
            caja((0.04, 2.2, 6.5), base=(x, 1.0, 4.6), mat="EQUIPO_2")
            caja((0.03, 0.12, 6.5), base=(x + s * 0.02, 3.2, 4.6), mat="EQUIPO")
            caja((0.6, 0.95, 1.0), base=(x + s * 0.45, 0, 6.3), mat="EQUIPO")
            caja((0.62, 0.05, 1.02), base=(x + s * 0.45, 0.95, 6.3), mat="GRIS")
        for x in (3.2, 6.8):
            caja((1.5, 0.85, 0.05), base=(x, 2.0, ZR + 0.03), mat="PANTALLA")
    with detalle(2):
        # luces del techo y torres de neumáticos con su manta del equipo
        for x in (2.5, 7.5):
            cuad((x - 0.15, HP - 0.02, -2.0), (x + 0.15, HP - 0.02, -2.0), (x + 0.15, HP - 0.02, 8.0), (x - 0.15, HP - 0.02, 8.0), mat="LUZ", pat="foco")
        for x in (1.3, W - 1.3):
            cilindro(0.33, 1.2, base=(x, 0, ZF - 1.4), mat="NEGRO", lados=10)
            cilindro(0.35, 0.12, base=(x, 1.2, ZF - 1.4), mat="EQUIPO", lados=10)
    ancla("COCHE", (3, 0, 4), mira=(3, 0, 10))
    ancla("COCHE", (7, 0, 4), mira=(7, 0, 10))
    ancla("PUERTA_garaje", (5, 0, -10.2), mira=(5, 0, -12))


@pieza("paddock", "exterior/garaje_modulo", "modulo")
def garaje_modulo():
    """Una plaza de equipo: 10 m de ancho (x de 0 a 10), frente (+z) a la calle de boxes, fondo al paddock."""
    garaje()
    ancla("SIG", (W, 0, 0))


@pieza("kit", "boxes/garaje", "modulo", datos=_datos(HG))
def kit_garaje():
    garaje()
    ancla("SIG", (W, 0, 0))


def _extremo_bajo(izq: bool):
    """Cierre de la fila de garajes en el paddock (4 × 6,6 × 20 m): vestíbulo acristalado con la escalera.

    izq: cierre izquierdo (la cara que toca el primer garaje en x = 4); si no, el derecho (toca en x = 0)."""
    xo = 0.0 if izq else 4.0  # la cara de fuera (la otra toca los garajes)
    s = -1 if izq else 1  # hacia fuera
    caja((3.95, 6.0, 19.9), base=(2 - s * 0.025, 0, 0), mat="BLANCO")
    caja((4, 0.6, 20.1), base=(2, 6.0, 0.05), mat="GRIS_OSCURO")  # pretil de la azotea
    caja((4, 0.8, 0.1), base=(2, 4.5, 10.05), mat="GRIS_OSCURO")  # franja oscura a la altura de los carteles
    caja((3.2, 4.2, 0.06), base=(2, 0, 10.03), mat="CRISTAL", pat="cristal")
    # escalera vista por la cara de fuera: un paño de cristal alto
    caja((0.05, 5.2, 6.0), base=(xo + s * -0.025, 0.4, 2.0), mat="CRISTAL", pat="cristal")
    with detalle(1):
        caja((1.6, 2.4, 0.04), base=(2, 0, -9.98), mat="GRIS_OSCURO")  # puerta al paddock


@pieza("paddock", "exterior/garaje_extremo_izq", "modulo")
def garaje_extremo_izq():
    """Cierre izquierdo de la fila (x de 0 a 4): se coloca antes del primer garaje."""
    _extremo_bajo(True)
    ancla("SIG", (4, 0, 0))


@pieza("paddock", "exterior/garaje_extremo_der", "modulo")
def garaje_extremo_der():
    """Cierre derecho de la fila (x de 0 a 4): se coloca en el SIG del último garaje."""
    _extremo_bajo(False)


# =====================================================================================================
# Tramo cerrado del edificio (entre garajes y en las puntas): almacenes con persianas y un cartel de marca
# =====================================================================================================


@pieza("kit", "boxes/cerrado", "modulo", datos=_datos(HG))
def cerrado():
    caja((W, 0.1, 20), base=(W / 2, -0.1, 0), mat="SUELO_CLARO")
    caja((W, HG, 19.6), base=(W / 2, 0, -0.2), mat="BLANCO", pat="hormigon")
    caja((W, 0.28, 0.05), base=(W / 2, HP, ZF - 0.375), mat="GRIS_OSCURO")
    caja((4.8, 1.2, 0.05), base=(W / 2, HP + 0.36, ZF - 0.375), mat="RÓTULO_1", pat="rotulo")
    with detalle(1):
        # persianas metálicas bajadas y una puerta de servicio
        for x in (2.7, 7.3):
            caja((3.6, 3.6, 0.05), base=(x, 0, ZF - 0.375), mat="GRIS")
        caja((W, 0.25, 0.3), base=(W / 2, HP - 0.3, ZF - 0.3), mat="GRIS_OSCURO")
        caja((1.4, 2.3, 0.05), base=(W / 2, 0, ZB + 0.38), mat="GRIS_OSCURO")


# =====================================================================================================
# Plantas altas (encima de la planta baja): moderna (salas VIP de cristal y terraza) y clásica (hormigón)
# =====================================================================================================
HM = 14.2  # alto total con la planta moderna
HC = 10.6  # alto total con la planta clásica


@pieza("kit", "boxes/planta_moderna", "modulo", datos=_datos(HM))
def planta_moderna():
    """Dos plantas de salas VIP: la primera con terraza volada sobre la calle de boxes y la segunda con la cristalera
    inclinada hacia fuera; cubierta en voladizo con el faldón del color del circuito."""
    y1, y2, y3 = HG, 9.6, 13.4
    caja((W, 0.3, 21.5), base=(W / 2, y1, 0.75), mat="BLANCO")  # forjado con la terraza
    cuad((0, y1 + 0.3, 8.6), (W, y1 + 0.3, 8.6), (W, y2, 8.6), (0, y2, 8.6), mat="CRISTAL", pat="cristal")
    caja((W, y3 - y1, 0.3), base=(W / 2, y1, ZB + 0.15), mat="BLANCO")  # fachada trasera
    caja((W, 0.35, 18.9), base=(W / 2, y2, -0.55), mat="BLANCO")
    cuad((0, y2 + 0.35, 8.9), (W, y2 + 0.35, 8.9), (W, y3, 10.2), (0, y3, 10.2), mat="CRISTAL", pat="cristal")
    caja((W, 0.5, 23.0), base=(W / 2, y3, 1.0), mat="BLANCO", pat="cubierta")  # cubierta en voladizo
    caja((W, 0.75, 0.25), base=(W / 2, y3 - 0.1, 12.45), mat="ACENTO")
    with detalle(1):
        # barandilla de cristal de la terraza, techo de las salas y ventanas al paddock
        caja((W, 1.05, 0.05), base=(W / 2, y1 + 0.3, 11.45), mat="CRISTAL", pat="cristal")
        caja((W, 0.06, 0.08), base=(W / 2, y1 + 1.35, 11.45), mat="METAL")
        caja((W, 0.06, 3.3), base=(W / 2, y3 - 0.06, 10.6), mat="GRIS_OSCURO")  # bajo el voladizo
        caja((W - 1.0, 2.2, 0.04), base=(W / 2, y1 + 0.8, ZB - 0.02), mat="CRISTAL", pat="cristal")
        caja((W - 1.0, 2.2, 0.04), base=(W / 2, y2 + 0.8, ZB - 0.02), mat="CRISTAL", pat="cristal")
        # máquinas de clima en la cubierta
        caja((3.0, 1.0, 4.0), base=(3.0, y3 + 0.5, -5.0), mat="GRIS")
    with detalle(2):
        # lamas verticales sobre la cristalera y focos bajo el voladizo
        for x in (0.05, 2.5, 5.0, 7.5):
            viga((x, y2 + 0.35, 8.95), (x, y3, 10.25), 0.08, mat="GRIS_OSCURO")
        for x in (2.5, 7.5):
            cuad((x - 0.3, y3 - 0.08, 11.4), (x + 0.3, y3 - 0.08, 11.4), (x + 0.3, y3 - 0.08, 11.8), (x - 0.3, y3 - 0.08, 11.8), mat="LUZ", pat="foco")


@pieza("kit", "boxes/planta_clasica", "modulo", datos=_datos(HC))
def planta_clasica():
    """Una planta de hormigón con ventana corrida, marquesina sobre la calle de boxes y azotea con pretil."""
    y1, y2 = HG, HC - 0.6
    caja((W, 0.35, 4.0), base=(W / 2, y1 - 0.35, 11.5), mat="HORMIGON", pat="hormigon")  # marquesina
    caja((W, y2 - y1, 17.6), base=(W / 2, y1, -1.2), mat="BLANCO", pat="hormigon")
    caja((W, 1.1, 0.4), base=(W / 2, y1, 7.9), mat="HORMIGON", pat="hormigon")  # antepecho
    cuad((0, y1 + 1.1, 7.75), (W, y1 + 1.1, 7.75), (W, y2 - 0.5, 7.75), (0, y2 - 0.5, 7.75), mat="CRISTAL", pat="cristal")
    caja((W, 1.1, 0.6), base=(W / 2, y2 - 0.5, 7.8), mat="HORMIGON", pat="hormigon")  # cornisa
    caja((W, 0.35, 0.08), base=(W / 2, y2 - 0.1, 8.12), mat="ACENTO")
    with detalle(1):
        caja((W, 0.25, 0.25), base=(W / 2, y1 - 0.6, 13.4), mat="ACENTO")  # canto de la marquesina
        for x in (0.15, 5.0):
            caja((0.3, y2 - y1 - 1.6, 0.25), base=(x, y1 + 1.1, 7.75), mat="HORMIGON")  # montantes
        caja((W, 0.9, 0.2), base=(W / 2, y2 + 0.6, ZB + 0.1), mat="HORMIGON")  # pretil trasero
        caja((W - 1.4, 1.3, 0.04), base=(W / 2, y1 + 1.2, ZB - 0.02), mat="CRISTAL", pat="cristal")
    with detalle(2):
        for x in (2.5, 7.5):
            caja((0.08, y2 - y1 - 1.6, 0.12), base=(x, y1 + 1.1, 7.7), mat="GRIS_OSCURO")
            caja((0.6, 0.08, 0.3), centro=(x, y1 - 0.4, 12.5), mat="LUZ", pat="foco")
        viga((0, y2 + 1.1, 7.9), (W, y2 + 1.1, 7.9), 0.05, mat="METAL")  # barandilla de la azotea


# =====================================================================================================
# Extremos del edificio (de x = 0, fuera, a x = 4, la cara que toca el edificio); el juego los refleja
# =====================================================================================================


def _extremo_alto(H, moderno):
    caja((3.9, H, 20), base=(2.05, 0, 0), mat="BLANCO", pat=None if moderno else "hormigon")
    caja((3.2, HP - 0.2, 0.06), base=(2.2, 0, ZF + 0.03), mat="CRISTAL", pat="cristal")  # vestíbulo
    caja((0.06, H - 1.6, 8.0), base=(0.07, 0.8, 1.5), mat="CRISTAL", pat="cristal")  # escalera, por la cara de fuera
    caja((4.0, 0.6, 20.2), base=(2, H, 0), mat="GRIS_OSCURO")  # pretil
    with detalle(1):
        for k in range(int((H - 1.6) / 1.8)):
            caja((0.1, 0.12, 7.6), base=(0.05, 0.9 + k * 1.8, 1.5), mat="GRIS")
        caja((0.3, H + 0.6, 0.3), base=(0.15, 0, ZF - 0.15), mat="GRIS_OSCURO" if moderno else "HORMIGON")
        caja((1.6, 2.4, 0.06), base=(2, 0, ZB - 0.03), mat="GRIS_OSCURO")
    with detalle(2):
        caja((0.3, 0.3, 0.3), base=(2, H + 0.6, ZF - 1.0), mat="LUZ", pat="foco")


@pieza("kit", "boxes/extremo_moderno", "modulo", datos=_datos(HM, L=4.0))
def extremo_moderno():
    _extremo_alto(HM, True)


@pieza("kit", "boxes/extremo_clasico", "modulo", datos=_datos(HC, L=4.0))
def extremo_clasico():
    _extremo_alto(HC, False)


# =====================================================================================================
# Podio: balcón volado sobre la calle de boxes, en el centro del edificio (se monta encima de un módulo)
# =====================================================================================================


@pieza("kit", "boxes/podio", "modulo", datos=_datos(HM))
def podio():
    y = HG + 0.9
    caja((W, 0.4, 6.5), base=(W / 2, y - 0.4, ZF + 2.0), mat="BLANCO")  # losa volada
    caja((W, 0.5, 0.3), base=(W / 2, y - 0.6, ZF + 5.1), mat="ACENTO")
    # escalones del 1, 2 y 3 y el fondo con la marca
    for x, h in ((5.0, 0.9), (3.0, 0.6), (7.0, 0.4)):
        caja((1.8, h, 1.4), base=(x, y, ZF + 2.2), mat="GRIS_OSCURO")
    caja((8.0, 2.0, 0.1), base=(W / 2, y, ZF - 0.9), mat="RÓTULO_1", pat="rotulo")
    with detalle(1):
        caja((W, 1.0, 0.05), base=(W / 2, y, ZF + 5.2), mat="CRISTAL", pat="cristal")
        caja((W, 0.06, 0.08), base=(W / 2, y + 1.0, ZF + 5.2), mat="METAL")
        for x in (0.2, W - 0.2):
            caja((0.05, 1.0, 6.3), base=(x, y, ZF + 2.05), mat="CRISTAL", pat="cristal")
    with detalle(2):
        for x, h in ((5.0, 0.9), (3.0, 0.6), (7.0, 0.4)):
            caja((1.3, 0.02, 0.2), base=(x, y + h, ZF + 2.85), mat="BLANCO")


# =====================================================================================================
# Torres de control y dirección de carrera (detrás del centro del edificio, mirando a la pista)
# =====================================================================================================


@pieza("kit", "boxes/torre_moderna", "edificio", datos={"L": 14.0, "D": 14.0, "H": 31.0, "zf": 0.0})
def torre_moderna():
    """Fuste blanco con la franja de cristal de la escalera y cabina de dirección de carrera con la cristalera
    inclinada hacia fuera, cubierta volada y mástil."""
    yc, yt = 22.0, 27.6
    caja((8, yc, 8), base=(0, 0, 0), mat="BLANCO")
    caja((2.6, yc - 3.0, 0.06), base=(0, 2.0, 4.03), mat="CRISTAL", pat="cristal")
    caja((7.4, 2.4, 0.06), base=(0, yc - 3.4, 4.03), mat="RÓTULO_1", pat="rotulo")
    caja((12.8, 0.4, 12.0), base=(0, yc - 0.4, 0), mat="BLANCO")
    # la cabina: frente inclinado y laterales de cristal, y fondo macizo
    cuad((-6, yc, 5.5), (6, yc, 5.5), (6, yt, 6.6), (-6, yt, 6.6), mat="CRISTAL", pat="cristal")
    for x in (-6, 6):
        cuad((x, yc, -5.5), (x, yc, 5.5), (x, yt, 6.6), (x, yt, -5.5), mat="CRISTAL", pat="cristal")
    caja((12, yt - yc, 0.3), base=(0, yc, -5.35), mat="BLANCO")
    caja((14, 0.6, 14), base=(0, yt, 0.4), mat="GRIS_OSCURO", pat="cubierta")
    caja((14, 0.7, 0.2), base=(0, yt - 0.05, 7.4), mat="ACENTO")
    # vestíbulo de abajo
    caja((6, 3.4, 0.06), base=(0, 0, 4.03), mat="CRISTAL", pat="cristal")
    with detalle(1):
        viga((-3.5, yt + 0.6, -3), (-3.5, yt + 6.0, -3), 0.12, mat="METAL")  # mástil
        caja((3.0, 1.4, 3.0), base=(3.0, yt + 0.6, -3.0), mat="GRIS")
        for x in (-6.1, 6.1):
            caja((0.1, 0.1, 12.6), base=(x, yt + 0.6 + 1.0, 0.4), mat="METAL")
        caja((6.8, 0.25, 1.4), base=(0, 3.4, 4.7), mat="GRIS_OSCURO")  # marquesina de la entrada
    with detalle(2):
        for x in (-4, -2, 0, 2, 4):
            viga((x, yc, 5.55), (x, yt, 6.65), 0.06, mat="GRIS_OSCURO")
        caja((0.4, 0.4, 0.4), base=(-3.5, yt + 6.0, -3), mat="LUZ", pat="foco")


@pieza("kit", "boxes/torre_clasica", "edificio", datos={"L": 12.0, "D": 12.0, "H": 27.0, "zf": 0.0})
def torre_clasica():
    """Torre de hormigón con ventanas en franja y una cabina de cristal recta con la azotea y su pretil."""
    yc, yt = 19.0, 24.0
    caja((8, yc, 8), base=(0, 0, 0), mat="HORMIGON", pat="hormigon")
    for k in range(4):
        caja((6.0, 1.2, 0.06), base=(0, 3.0 + k * 4.0, 4.03), mat="CRISTAL", pat="cristal")
    caja((7.0, 2.2, 0.06), base=(0, yc - 3.0, 4.03), mat="RÓTULO_1", pat="rotulo")
    caja((11, 0.5, 11), base=(0, yc - 0.5, 0), mat="HORMIGON", pat="hormigon")
    caja((10.4, yt - yc, 10.4), base=(0, yc, 0), mat="CRISTAL", pat="cristal")
    caja((11.6, 0.8, 11.6), base=(0, yt, 0), mat="HORMIGON", pat="hormigon")
    caja((11.6, 0.4, 0.15), base=(0, yt + 0.1, 5.85), mat="ACENTO")
    with detalle(1):
        viga((3.5, yt + 0.8, -3), (3.5, yt + 7.0, -3), 0.1, mat="METAL")  # asta de la bandera
        caja((1.8, 0.9, 0.05), base=(4.4, yt + 5.9, -3), mat="ACENTO")
        for x in (-5.2, -2.6, 0, 2.6, 5.2):
            caja((0.15, yt - yc, 0.15), base=(x, yc, 5.2), mat="GRIS_OSCURO")
    with detalle(2):
        caja((2.4, 1.6, 2.4), base=(-2.5, yt + 0.8, -2.5), mat="GRIS")


# =====================================================================================================
# Centro de medios (en la zona de la FIA, junto a la torre de control, al final del paddock)
# =====================================================================================================


@pieza("kit", "boxes/centro_medios", "edificio", datos={"L": 26.0, "D": 15.0, "H": 14.0, "zf": 0.0})
def centro_medios():
    """Centro de medios de dos plantas (26 × 14 m): planta baja con la entrada y el vestíbulo acristalados, primera
    planta con la sala de trabajo de los periodistas tras una cristalera corrida, cubierta volada con la franja del
    circuito y, encima, las parábolas y el mástil de las retransmisiones. Frente (+z) a la pista."""
    y1, y2 = 4.6, 9.4  # forjado de la primera planta y cubierta
    caja((26, y1, 14), base=(0, 0, 0), mat="BLANCO")
    caja((26, 0.35, 14.6), base=(0, y1 - 0.35, 0.3), mat="BLANCO")  # forjado, un poco volado al frente
    caja((25, y2 - y1, 12.6), base=(0, y1, -0.7), mat="BLANCO")  # de z = -7 a 5,6
    # la cristalera corrida de la sala de prensa, retranqueada bajo la cubierta, y los testeros macizos
    cuad((-12.5, y1, 6.0), (12.5, y1, 6.0), (12.5, y2, 6.0), (-12.5, y2, 6.0), mat="CRISTAL", pat="cristal")
    # planta baja: vestíbulo de cristal en el centro, rótulo y ventanas a los lados
    caja((9.0, 3.6, 0.06), base=(0, 0, 7.03), mat="CRISTAL", pat="cristal")
    caja((8.0, 1.6, 0.06), base=(-8.6, 1.0, 7.03), mat="CRISTAL", pat="cristal")
    caja((8.0, 1.6, 0.06), base=(8.6, 1.0, 7.03), mat="CRISTAL", pat="cristal")
    caja((7.0, 1.2, 0.06), base=(0, y1, 6.9), mat="RÓTULO_1", pat="rotulo")  # sobre el antepecho del forjado
    # cubierta volada sobre la cristalera, con el faldón del color del circuito
    caja((27, 0.5, 16.0), base=(0, y2, 0.5), mat="GRIS_OSCURO", pat="cubierta")
    caja((27, 0.7, 0.2), base=(0, y2 - 0.1, 8.5), mat="ACENTO")
    caja((26, 0.4, 0.1), base=(0, y1 - 0.4, 7.62), mat="ACENTO")
    with detalle(1):
        # lamas verticales sobre la cristalera, ventanas de la trasera y la marquesina de la entrada
        for k in range(11):
            x = -12.5 + k * 2.5
            caja((0.12, y2 - y1, 0.3), base=(x, y1, 6.15), mat="GRIS_OSCURO")
        caja((10.0, 0.25, 2.2), base=(0, 3.6, 8.1), mat="GRIS_OSCURO")
        for y in (1.0, y1 + 1.0):
            caja((22, 1.6, 0.04), base=(0, y, -7.02), mat="CRISTAL", pat="cristal")
        # en la cubierta: tres parábolas sobre su pie y el cuarto de equipos
        for x, giro in ((-8.0, 1.0), (-3.0, 0.6), (9.0, 0.8)):
            yb = y2 + 0.5
            caja((0.8, 1.2, 0.8), base=(x, yb, -3.0), mat="GRIS")
            d = 1.3
            cuad((x - d, yb + 1.2, -3.0 + giro), (x + d, yb + 1.2, -3.0 + giro), (x + d, yb + 3.4, -3.0), (x - d, yb + 3.4, -3.0), mat="BLANCO")
            cuad((x + d, yb + 1.2, -3.0 + giro), (x - d, yb + 1.2, -3.0 + giro), (x - d, yb + 3.4, -3.0), (x + d, yb + 3.4, -3.0), mat="GRIS")
        caja((6.0, 2.4, 4.0), base=(3.0, y2 + 0.5, -3.5), mat="GRIS")
        viga((-12.0, y2 + 0.5, -5.5), (-12.0, y2 + 7.0, -5.5), 0.1, mat="METAL")  # mástil
    with detalle(2):
        # barandilla de la azotea y la luz del mástil
        for x in (-13.4, 13.4):
            caja((0.08, 0.08, 15.6), base=(x, y2 + 1.5, 0.5), mat="METAL")
        caja((26.8, 0.08, 0.08), base=(0, y2 + 1.5, 8.3), mat="METAL")
        caja((0.35, 0.35, 0.35), base=(-12.0, y2 + 7.0, -5.5), mat="LUZ", pat="foco")


# =====================================================================================================
# Zona de equipos (detrás de los garajes): motorhome y camión con remolque, en el color de cada equipo
# =====================================================================================================


@pieza("kit", "boxes/motorhome", "edificio", datos={"L": 14.4, "D": 10.4, "H": 7.6, "zf": 0.0})
def motorhome():
    """Motorhome de dos plantas (14 × 9,5 m): planta baja del equipo, primera planta de cristal con terraza y
    cubierta volada. Frente (+z) al paseo del paddock."""
    caja((13.6, 3.4, 9.5), base=(0, 0, 0), mat="EQUIPO")
    caja((8.0, 2.4, 0.05), base=(-1.5, 0.3, 4.77), mat="CRISTAL", pat="cristal")
    caja((5.0, 0.9, 0.05), base=(3.8, 2.3, 4.77), mat="RÓTULO_1", pat="rotulo")
    caja((14.0, 0.25, 10.0), base=(0, 3.4, 0), mat="BLANCO")
    caja((12.8, 3.4, 7.8), base=(0, 3.65, -0.85), mat="CRISTAL", pat="cristal")
    caja((14.4, 0.5, 10.4), base=(0, 7.05, 0), mat="BLANCO", pat="cubierta")
    caja((14.4, 0.4, 0.1), base=(0, 7.1, 5.2), mat="EQUIPO")
    with detalle(1):
        caja((14.0, 1.0, 0.05), base=(0, 3.65, 4.95), mat="CRISTAL", pat="cristal")  # barandilla de la terraza
        caja((2.2, 2.6, 0.06), base=(4.0, 0, 4.78), mat="GRIS_OSCURO")  # puerta
        for x in (-5.0, 5.0):
            caja((1.0, 0.7, 1.0), base=(x, 0, 5.6), mat="GRIS_OSCURO")
            caja((0.8, 1.0, 0.8), base=(x, 0.7, 5.6), mat="PLANTA")


def camion():
    """Cabeza tractora y remolque (16,4 × 2,55 × 4 m) en el color del equipo; el lado largo (+z) da al paseo."""
    caja((13.6, 2.78, 2.55), base=(-1.4, 1.1, 0), mat="EQUIPO")
    caja((13.6, 0.4, 2.45), base=(-1.4, 0.7, 0), mat="GRIS_OSCURO")
    caja((8.0, 2.0, 0.04), base=(-1.4, 1.5, 1.295), mat="RÓTULO_1", pat="rotulo")
    caja((2.6, 2.9, 2.5), base=(6.9, 0.9, 0), mat="EQUIPO_2")
    caja((0.05, 1.0, 2.2), base=(8.2 - 0.025, 2.4, 0), mat="CRISTAL", pat="cristal")
    caja((13.6, 0.12, 2.55), base=(-1.4, 3.88, 0), mat="BLANCO")
    with detalle(1):
        # ruedas: un bloque por grupo de ejes (de lejos no se distinguen)
        caja((3.4, 1.0, 2.3), base=(-6.2, 0, 0), mat="NEGRO")
        caja((2.6, 1.0, 2.3), base=(6.8, 0, 0), mat="NEGRO")
        caja((1.0, 0.25, 0.8), base=(-3.0, 0, 1.7), mat="METAL")  # escalera de la oficina
        caja((1.0, 0.25, 0.55), base=(-3.0, 0.4, 1.58), mat="METAL")
        caja((1.0, 0.25, 0.3), base=(-3.0, 0.75, 1.45), mat="METAL")
        caja((1.0, 2.2, 0.04), base=(-3.0, 1.2, 1.29), mat="GRIS_OSCURO")
        caja((0.8, 0.9, 0.04), base=(6.6, 2.4, 1.265), mat="CRISTAL", pat="cristal")  # ventanilla de la cabina
    with detalle(2):
        caja((0.1, 0.4, 1.9), base=(8.2 - 0.05, 1.2, 0), mat="GRIS")  # rejilla
        for z in (-0.9, 0.9):
            caja((0.06, 0.15, 0.3), base=(8.2 - 0.03, 1.5, z), mat="LUZ", pat="foco")
    ancla("PUERTA_oficina_tecnica", (-3.0, 0, 2.6), mira=(-3.0, 0, 5))


@pieza("paddock", "exterior/camion_equipo", "edificio")
def camion_equipo():
    """Dentro del remolque está la oficina técnica (PUERTA_oficina_tecnica)."""
    camion()


@pieza("kit", "boxes/camion", "edificio", datos={"L": 16.4, "D": 2.55, "H": 4.0, "zf": 0.0})
def kit_camion():
    camion()
