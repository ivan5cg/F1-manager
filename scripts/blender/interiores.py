"""Interiores completos del paddock (bloque P3 de PLAN-BLENDER.md).

Sustituyen a los interiores provisionales del bloque 0 con la **misma clave, medidas, anclas y NAV**, así que el
paddock cambia de aspecto sin tocar su código. Los muebles son los de muebles.py, colocados con `en(pos, giro)` en
el mismo sitio que en las provisionales (de ahí salen sus anclas USO_ y SITIO_). Lo que se añade alrededor (decorado,
paredes, luces) no lleva anclas.

Cada interior:
  - no tiene techo, para la cámara de arriba del paddock; las luces cuelgan de cerchas o van en las paredes;
  - lleva la pared delantera (la que queda entre la cámara y la sala) aparte, en la malla MURO_frente, para que el
    juego pueda ocultarla o hacerla transparente;
  - lleva las sombras de contacto horneadas en los colores de vértice (el suelo y las paredes van troceados para que
    haya vértices donde pintarlas).

Coordenadas del juego: x derecha, y arriba, z hacia el frente de la sala. Ver CONTRATO-RECURSOS.md.
"""
from kit import caja, cilindro, viga, paredes, trocea, ancla, nav, en, pieza, CORTES_PARED
from muebles import (
    m_pizarra_reglajes, m_pantallas_muro, m_mesa_telemetria, m_banco_motores, m_carro_neumaticos, m_torre_neumaticos,
    m_silla_ingeniero, m_mostrador_hospitality, m_barra, m_mesa_terraza, m_vitrina_trofeos, m_mesa_reunion,
    m_sofa_reunion, m_mesa_planos, m_fondo_patrocinadores, m_atril, m_camara_tv, m_foco_rueda_prensa,
    m_mesa_comisarios, _monitor, _teclado, _silla_prensa, _maceta, _neumatico,
)

TROCEO = 0.5  # metros entre cortes del suelo y las paredes (sombras de contacto)
OPC = dict(ao=True)

# ------------------------------------------------------------------------------------------------ piezas comunes


def _muro(tam, base, mat="BLANCO"):
    """Tabique troceado (para las sombras) de tam = (ancho, alto, fondo) apoyado en base."""
    o = caja(tam, base=base, mat=mat)
    if tam[0] >= tam[2]:
        trocea(o, paso=TROCEO, ys=CORTES_PARED, zs=[])
    else:
        trocea(o, paso=TROCEO, ys=CORTES_PARED, xs=[])
    return o


def _suelo(ancho, fondo, centro, mat):
    """Trozo de suelo (de y = -0.1 a 0) troceado."""
    o = caja((ancho, 0.1, fondo), base=(centro[0], -0.1, centro[1]), mat=mat)
    trocea(o, paso=TROCEO, ys=[], quita_abajo=True)
    return o


def _alfombra(ancho, fondo, centro, mat, alto=0.012):
    """Capa fina sobre el suelo (tarima, alfombra) troceada, sin pisar la cara del suelo de debajo."""
    o = caja((ancho, alto, fondo), base=(centro[0], 0, centro[1]), mat=mat)
    trocea(o, paso=TROCEO, ys=[], quita_abajo=True)
    return o


def _cercha(x0, x1, y, z, luces=4):
    """Cercha de aluminio colgada a lo largo de x a la altura y, con focos (LUZ) debajo."""
    for dy in (0.0, 0.32):
        for dz in (-0.16, 0.16):
            caja((x1 - x0, 0.04, 0.04), centro=((x0 + x1) / 2, y + dy, z + dz), mat="METAL")
    n = max(2, int((x1 - x0) / 0.8))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        viga((x, y, z - 0.16), (x, y + 0.32, z - 0.16), grosor=0.02, mat="METAL")
        viga((x, y, z + 0.16), (x, y + 0.32, z + 0.16), grosor=0.02, mat="METAL")
        if i < n:
            xn = x0 + (x1 - x0) * (i + 1) / n
            viga((x, y, z - 0.16), (xn, y + 0.32, z - 0.16), grosor=0.02, mat="METAL")
            viga((x, y + 0.32, z + 0.16), (xn, y, z + 0.16), grosor=0.02, mat="METAL")
    for i in range(luces):
        x = x0 + (x1 - x0) * (i + 0.5) / luces
        caja((0.9, 0.08, 0.26), base=(x, y - 0.1, z), mat="GRIS_OSCURO")
        caja((0.84, 0.01, 0.2), base=(x, y - 0.105, z), mat="LUZ")


def _foco_pared(x, y, z, eje="x", largo=2.0):
    """Tira de luz en lo alto de una pared (eje: dirección de la tira)."""
    if eje == "x":
        caja((largo, 0.06, 0.12), base=(x, y, z), mat="GRIS_OSCURO")
        caja((largo - 0.04, 0.01, 0.08), base=(x, y - 0.005, z), mat="LUZ")
    else:
        caja((0.12, 0.06, largo), base=(x, y, z), mat="GRIS_OSCURO")
        caja((0.08, 0.01, largo - 0.04), base=(x, y - 0.005, z), mat="LUZ")


def _vidriera(a, b, alto=3.0, huecos=(), mat_marco="METAL", paso=1.2):
    """Tabique de cristal entre los puntos a y b del suelo (a lo largo de x o de z), con montantes cada `paso` m.

    huecos: [(desde, hasta)] a lo largo del tabique (en la coordenada que cambia) sin cristal, con dintel a 2,4 m."""
    (xa, za), (xb, zb) = a, b
    en_x = abs(xb - xa) >= abs(zb - za)
    u0, u1 = (min(xa, xb), max(xa, xb)) if en_x else (min(za, zb), max(za, zb))
    fijo = za if en_x else xa
    tramos, u = [], u0
    for h0, h1 in sorted(huecos):
        tramos.append((u, h0))
        u = h1
    tramos.append((u, u1))

    def pon(t0, t1, y0, y1, mat, grueso):
        m = (t0 + t1) / 2
        if en_x:
            caja((t1 - t0, y1 - y0, grueso), base=(m, y0, fijo), mat=mat)
        else:
            caja((grueso, y1 - y0, t1 - t0), base=(fijo, y0, m), mat=mat)

    for t0, t1 in tramos:
        if t1 - t0 < 0.05:
            continue
        pon(t0, t1, 0.02, alto - 0.04, "CRISTAL", 0.02)
        pon(t0, t1, 0.0, 0.06, mat_marco, 0.06)
        n = max(1, round((t1 - t0) / paso))
        for i in range(n + 1):
            t = t0 + (t1 - t0) * i / n
            pon(t - 0.025, t + 0.025, 0.0, alto, mat_marco, 0.06)
    for h0, h1 in huecos:
        pon(h0, h1, 2.4, alto, "CRISTAL", 0.02)
        pon(h0, h1, 2.38, 2.44, mat_marco, 0.06)
        for t in (h0, h1):
            pon(t - 0.025, t + 0.025, 0.0, alto, mat_marco, 0.06)
    pon(u0, u1, alto - 0.05, alto, mat_marco, 0.07)


def _taburete(x, z):
    cilindro(0.2, 0.012, base=(x, 0, z), mat="METAL", lados=10)
    cilindro(0.025, 0.72, base=(x, 0, z), mat="METAL", lados=6)
    cilindro(0.19, 0.06, base=(x, 0.72, z), mat="CUERO", lados=12)


def _sillas_en(sitios, mueble=m_silla_ingeniero):
    """Una silla en cada sitio (x, z, giro): la silla mira hacia donde mira el sitio."""
    for x, z, g in sitios:
        with en((x, 0, z), g):
            mueble()


# ------------------------------------------------------------------------------------------------ garaje


@pieza("paddock", "interiores/garaje", "interior", **OPC)
def interior_garaje():
    """Tu garaje por dentro (20 × 15 m): la calle de boxes al frente (+z), la puerta al paddock al fondo (-z)."""
    paredes(20, 15, alto=5.5, puertas=[("frente", 0, 16, 4.6), ("fondo", 0, 2.4)], mat="BLANCO", troceo=TROCEO,
            frente_aparte=True)
    # muro del fondo: paneles del equipo a los lados de la puerta, franja del equipo y el cartel
    for x0, x1 in ((-9.8, -1.5), (1.5, 9.8)):
        caja((x1 - x0, 2.7, 0.06), base=((x0 + x1) / 2, 0.3, -7.27), mat="EQUIPO_2")
        for i in range(int((x1 - x0) / 1.2)):
            caja((0.02, 2.6, 0.01), base=(x0 + 1.2 * (i + 1), 0.35, -7.235), mat="GRIS_OSCURO")
    caja((19.6, 0.3, 0.06), base=(0, 0.0, -7.27), mat="NEGRO")
    caja((19.6, 0.2, 0.06), base=(0, 3.15, -7.27), mat="EQUIPO")
    caja((8, 0.8, 0.05), base=(0, 3.6, -7.3), mat="RÓTULO_1")
    for x in (-1.3, 1.3):  # marco de la puerta
        caja((0.12, 2.5, 0.1), base=(x, 0, -7.28), mat="GRIS_OSCURO")
    caja((2.72, 0.12, 0.1), base=(0, 2.4, -7.28), mat="GRIS_OSCURO")
    # suelo: alfombrillas oscuras bajo los coches, con su contorno del equipo, y la canaleta de la calle de boxes
    for x in (-5, 5):
        caja((2.6, 0.006, 6.2), base=(x, 0, 1.5), mat="EQUIPO_2")
        for dx in (-1.35, 1.35):
            caja((0.08, 0.008, 6.2), base=(x + dx, 0, 1.5), mat="EQUIPO")
        caja((2.78, 0.008, 0.08), base=(x, 0, -1.65), mat="EQUIPO")
    caja((16, 0.006, 0.18), base=(0, 0, 7.15), mat="GRIS_OSCURO")
    # la provisional: pizarra, pantallas, telemetría, banco de motores y neumáticos, en el mismo sitio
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
    _sillas_en(((2.55, -5.75, 180), (3.45, -5.75, 180)))
    # pared izquierda: estantería de neumáticos de pie, encima de los carros
    for y in (2.3, 3.5):
        caja((0.55, 0.05, 7.6), base=(-9.5, y - 0.05, 1.0), mat="METAL")
        for i in range(10):
            z = -2.4 + i * 0.75
            _neumatico_de_pie(-9.5, y, z)
    for z in (-2.85, 4.85):
        caja((0.06, 3.6, 0.06), base=(-9.5, 0.0, z), mat="METAL")
    # pared derecha: carros de herramientas del equipo, banco de trabajo y la pantalla de tiempos
    for i, z in enumerate((-2.0, -0.7)):
        _carro_herramientas(9.35, z)
    caja((0.7, 0.05, 1.8), base=(9.4, 0.9, 1.0), mat="MADERA")  # banco de trabajo
    caja((0.6, 0.9, 1.7), base=(9.45, 0.0, 1.0), mat="GRIS_OSCURO")
    caja((0.3, 0.15, 0.2), base=(9.4, 0.95, 0.5), mat="METAL")  # tornillo de banco
    caja((0.05, 1.0, 1.8), base=(9.77, 2.5, -1.2), mat="NEGRO")
    caja((0.01, 0.92, 1.72), base=(9.745, 2.54, -1.2), mat="PANTALLA")
    for z in (-3.0, 0.6):
        caja((0.45, 0.7, 1.6), base=(9.57, 3.4, z), mat="EQUIPO_2")  # armarios altos
    # fondo: taquillas del equipo a la izquierda y estanterías de recambios a la derecha
    for i in range(5):
        caja((0.58, 2.2, 0.55), base=(-7.3 + i * 0.6, 0, -6.95), mat="EQUIPO_2")
        caja((0.04, 0.12, 0.01), base=(-7.1 + i * 0.6, 1.1, -6.67), mat="METAL")
    for x in (5.4, 7.0):
        caja((1.5, 0.04, 0.55), base=(x, 0.1, -6.95), mat="METAL")
        for y in (0.9, 1.7, 2.5):
            caja((1.5, 0.03, 0.55), base=(x, y, -6.95), mat="METAL")
            for k in range(3):
                caja((0.38, 0.3, 0.42), base=(x - 0.48 + k * 0.48, y + 0.03, -6.95), mat="BLANCO" if (k + int(y)) % 2 else "GRIS")
        for dx in (-0.73, 0.73):
            caja((0.04, 2.9, 0.04), base=(x + dx, 0, -7.2), mat="METAL")
            caja((0.04, 2.9, 0.04), base=(x + dx, 0, -6.7), mat="METAL")
    # gatos delanteros delante de cada coche y las pistolas de las ruedas colgadas
    for x in (-5, 5):
        caja((0.5, 0.14, 0.4), base=(x, 0, 5.9), mat="EQUIPO")
        viga((x, 0.12, 6.1), (x, 0.3, 7.3), grosor=0.06, mat="EQUIPO")
        caja((0.4, 0.06, 0.06), base=(x, 0.27, 7.3), mat="NEGRO")
    # techo abierto: dos cerchas con focos y las pantallas sobre cada coche
    for z in (-3.5, 2.5):
        _cercha(-9.8, 9.8, 4.85, z, luces=6)
    for x in (-5, 5):
        for dz in (-0.12, 0.12):
            viga((x, 4.85, 2.5 + dz), (x, 4.2, 2.5 + dz), grosor=0.02, mat="METAL")
        caja((1.2, 0.7, 0.06), base=(x, 3.55, 2.5), mat="NEGRO")
        caja((1.12, 0.62, 0.005), base=(x, 3.59, 2.533), mat="PANTALLA")
        caja((1.12, 0.62, 0.005), base=(x, 3.59, 2.467), mat="PANTALLA")
    ancla("SITIO_mecanico", (-7, 0, 0), mira=(-5, 0, 1.5))
    for x, z in ((-3, 0), (3, 0), (7, 0), (-5, 4.5), (5, 4.5)):
        ancla("SITIO_mecanico", (x, 0, z), mira=(-5 if x < 0 else 5, 0, 1.5))
    ancla("SITIO_ingeniero", (-2.5, 0, -5.0), mira=(-2.5, 0, -7))
    ancla("SITIO_ingeniero", (8.0, 0, 5.5), mira=(5, 0, 2))
    ancla("PUERTA_paddock", (0, 0, -7.9), mira=(0, 0, -10))
    ancla("CAM_entrada", (0, 14, 12), mira=(0, 0, 0))
    nav((-9.6, -7.3, 9.6, 7.5), (-1.2, -7.6, 1.2, -7.3))


def _neumatico_de_pie(x, y, z, r=0.33):
    """Neumático de pie en una estantería (el eje a lo largo de x)."""
    cilindro(r, 0.3, base=(x, y + r, z), mat="NEGRO", lados=12, tumbado="x")
    cilindro(r - 0.11, 0.31, base=(x, y + r, z), mat="GRIS_OSCURO", lados=8, tumbado="x")


def _carro_herramientas(x, z):
    """Carro de herramientas del equipo con cajones (contra la pared derecha, frente hacia -x)."""
    caja((0.6, 1.0, 1.2), base=(x, 0.08, z), mat="EQUIPO", bisel=0.01)
    caja((0.62, 0.04, 1.22), base=(x, 1.08, z), mat="NEGRO")
    for k in range(6):
        caja((0.01, 0.012, 1.1), base=(x - 0.305, 0.22 + k * 0.14, z), mat="GRIS_OSCURO")
        caja((0.02, 0.02, 0.3), base=(x - 0.31, 0.26 + k * 0.14, z), mat="METAL")
    for dz in (-0.5, 0.5):
        cilindro(0.04, 0.03, base=(x, 0.04, z + dz), mat="NEGRO", lados=8, tumbado="x")


# ------------------------------------------------------------------------------------------------ hospitality


@pieza("paddock", "interiores/hospitality_baja", "interior", **OPC)
def interior_hospitality_baja():
    """Planta baja del hospitality (18 × 12 m): mostrador, barra en su hueco, mesas, vitrina de trofeos y sala de
    reuniones acristalada con la escalera a la terraza."""
    paredes(18, 12, alto=3.6, puertas=[("frente", 0, 2.4), ("der", -4.0, 1.4), ("fondo", -5.5, 4.4, 3.6)],
            mat="BLANCO", suelo="MOQUETA", troceo=TROCEO, frente_aparte=True)
    # hueco de la barra en la pared del fondo (la estantería de la barra hace de pared)
    _suelo(4.4, 0.8, (-5.5, -6.4), "MADERA")
    for x in (-7.6, -3.4):
        _muro((0.2, 3.6, 1.0), base=(x, 0, -6.3))
    _muro((4.0, 1.4, 0.2), base=(-5.5, 2.2, -6.7))
    _alfombra(5.2, 1.6, (-5.5, -5.0), "MADERA")  # tarima de madera delante de la barra
    with en((0, 0, 3.6), 180):
        m_mostrador_hospitality()
    with en((-5.5, 0, -5.2), 0):
        m_barra()
    for x in (-7.3, -3.7):
        _taburete(x, -4.4)
    for x, z in ((-6, 0), (-2.5, -1.5), (1.5, 0.5)):
        with en((x, 0, z)):
            m_mesa_terraza()
    with en((-8.4, 0, 3.5), 90):
        m_vitrina_trofeos()
    # pared de la vitrina con el color del equipo y su luz
    caja((0.04, 3.2, 4.4), base=(-8.78, 0, 3.4), mat="EQUIPO_2")
    caja((0.04, 0.06, 4.4), base=(-8.75, 2.6, 3.4), mat="EQUIPO")
    _foco_pared(-8.72, 3.3, 3.4, eje="z", largo=4.2)
    caja((0.05, 1.0, 1.8), base=(-8.775, 1.3, -2.5), mat="NEGRO")  # tele con los tiempos
    caja((0.01, 0.92, 1.72), base=(-8.745, 1.34, -2.5), mat="PANTALLA")
    # sala de reuniones acristalada (cambiar de piloto), con su puerta y la pantalla
    _vidriera((3.6, -5.8), (3.6, -1.0), alto=3.0)
    _vidriera((3.6, -1.0), (8.8, -1.0), alto=3.0, huecos=[(6.0, 7.4)])
    with en((6.2, 0, -3.6)):
        m_mesa_reunion()
    _sillas_en(((5.5, -4.55, 0), (6.9, -4.55, 0), (5.5, -2.65, 180), (6.9, -2.65, 180)))
    caja((2.0, 1.15, 0.05), base=(5.7, 1.1, -5.77), mat="NEGRO")
    caja((1.92, 1.07, 0.005), base=(5.7, 1.14, -5.742), mat="PANTALLA")
    # escalera a la terraza, con su cerramiento
    for i in range(12):
        caja((1.3, 0.3 * (i + 1), 0.25), base=(8.2, 0, -2.62 - i * 0.25), mat="GRIS" if i % 2 else "SUELO_CLARO")
    _muro((0.1, 3.6, 3.3), base=(7.5, 0, -4.15))
    viga((7.6, 0.9, -2.6), (7.6, 3.5, -5.3), grosor=0.04, mat="METAL")  # pasamanos
    # rincón del sofá
    with en((6.5, 0, 3.6), 180):
        m_sofa_reunion()
    caja((1.2, 0.38, 0.6), base=(6.5, 0, 2.55), mat="MADERA", bisel=0.01)
    caja((0.3, 0.02, 0.22), base=(6.2, 0.38, 2.5), mat="EQUIPO")  # revistas
    # plantas y luces
    for x, z in ((-8.3, 5.3), (3.0, 5.3), (8.3, 5.3), (2.9, -5.3), (-2.6, -5.3)):
        _maceta(x, z, alto=1.4)
    _foco_pared(-1.0, 3.3, -5.75, eje="x", largo=3.0)
    ancla("PUERTA_paddock", (0, 0, 5.9), mira=(0, 0, 8))
    ancla("PUERTA_hospitality_terraza", (8.7, 0, -4.0), mira=(10, 0, -4.0))
    ancla("CAM_entrada", (0, 12, 10), mira=(0, 0, 0))
    nav((-8.8, -5.8, 3.5, 5.8), (3.5, -0.9, 8.8, 5.8), (3.7, -5.8, 7.4, -1.1), (6.0, -1.2, 7.4, -0.9))


@pieza("paddock", "interiores/hospitality_terraza", "interior", **OPC)
def interior_hospitality_terraza():
    """Planta alta y terraza (18 × 12 m): comedor cerrado al fondo y terraza abierta al frente con barandilla."""
    _suelo(18, 5.5, (0, -3.25), "SUELO_CLARO")
    _suelo(18, 6.5, (0, 2.75), "MADERA")
    for i in range(23):  # juntas de la tarima
        caja((0.02, 0.004, 6.4), base=(-8.8 + i * 0.8, 0, 2.75), mat="GRIS_OSCURO")
    _muro((18, 3.2, 0.1), base=(0, 0, -6.0))
    for x in (-9.0, 9.0):
        _muro((0.1, 3.2, 5.6), base=(x, 0, -3.25))  # comedor: pared entera
        caja((0.1, 1.2, 6.4), base=(x, 0, 2.75), mat="CRISTAL")  # terraza: mampara de cristal
        caja((0.12, 0.06, 6.4), base=(x, 1.2, 2.75), mat="METAL")
    # cristalera del comedor con la puerta corredera abierta en el centro
    _vidriera((-9.0, -0.5), (9.0, -0.5), alto=3.2, huecos=[(-1.2, 1.2)], paso=1.5)
    # barandilla de cristal de la terraza
    caja((18, 1.0, 0.06), base=(0, 0, 5.95), mat="CRISTAL")
    caja((18, 0.06, 0.1), base=(0, 1.0, 5.95), mat="METAL")
    for i in range(10):
        caja((0.05, 1.0, 0.05), base=(-8.95 + i * 1.99, 0, 5.9), mat="METAL")
    for x in (-5.5, -1.5, 2.5, 6.5):
        with en((x, 0, 3.0)):
            m_mesa_terraza()
    for x in (-5, 0, 5):
        with en((x, 0, -3.2)):
            m_mesa_reunion(uso=None) if x == 0 else m_mesa_terraza()
    _sillas_en(((-0.7, -4.15, 0), (0.7, -4.15, 0), (-0.7, -2.25, 180), (0.7, -2.25, 180)), _silla_prensa)
    # jardineras de la terraza (entre los sitios de la barandilla)
    for x in (-3.5, 3.5):
        caja((1.6, 0.5, 0.5), base=(x, 0, 5.5), mat="GRIS_OSCURO")
        for dx in (-0.45, 0.0, 0.45):
            caja((0.4, 0.35, 0.36), base=(x + dx, 0.5, 5.5), mat="PLANTA", bisel=0.08)
    # comedor: bufé y pantalla grande al fondo, luces
    caja((5.0, 0.9, 0.7), base=(0, 0, -5.55), mat="EQUIPO_2", bisel=0.01)
    caja((5.1, 0.04, 0.75), base=(0, 0.9, -5.55), mat="BLANCO")
    for i in range(5):
        caja((0.6, 0.06, 0.4), base=(-2.0 + i, 0.94, -5.5), mat="METAL")
    caja((3.2, 1.6, 0.05), base=(0, 1.35, -5.93), mat="NEGRO")
    caja((3.12, 1.52, 0.005), base=(0, 1.39, -5.902), mat="PANTALLA")
    for x in (-6.0, 6.0):
        _foco_pared(x, 2.95, -5.85, eje="x", largo=4.0)
    for x, z in ((-8.4, -5.4), (8.4, -5.4), (-8.4, -1.0), (8.4, -1.0)):
        _maceta(x, z, alto=1.3)
    # hueco de la escalera, con barandilla en los dos lados abiertos
    caja((1.6, 0.012, 2.4), base=(-7.8, 0, -3.5), mat="NEGRO")
    for i in range(7):
        caja((1.5, 0.006, 0.05), base=(-7.8, 0.012, -2.5 - i * 0.3), mat="GRIS")
    caja((0.05, 1.0, 2.4), base=(-7.0, 0, -3.5), mat="CRISTAL")
    caja((0.06, 0.05, 2.4), base=(-7.0, 1.0, -3.5), mat="METAL")
    caja((1.6, 1.0, 0.05), base=(-7.8, 0, -4.7), mat="CRISTAL")
    caja((1.6, 0.05, 0.06), base=(-7.8, 1.0, -4.7), mat="METAL")
    ancla("PUERTA_hospitality_baja", (-7.8, 0, -3.5), mira=(-7.8, 0, 0))
    for x in (-7, 0, 7):
        ancla("SITIO_de_pie", (x, 0, 5.2), mira=(x, 0, 10))
    ancla("CAM_entrada", (0, 12, 14), mira=(0, 0, 1))
    nav((-8.9, 0.4, 8.9, 5.8), (-8.9, -5.9, 8.9, -0.6), (-1.2, -0.6, 1.2, 0.4))


# ------------------------------------------------------------------------------------------------ oficina técnica


@pieza("paddock", "interiores/oficina_tecnica", "interior", **OPC)
def interior_oficina_tecnica():
    """Oficina técnica (dentro del remolque ampliado, 14 × 8 m): mesa de planos, túnel de viento y despacho."""
    paredes(14, 8, alto=3.0, puertas=[("frente", -3.0, 1.2)], mat="BLANCO", suelo="MOQUETA", troceo=TROCEO,
            frente_aparte=True)
    caja((13.6, 0.12, 0.03), base=(0, 2.55, -3.785), mat="EQUIPO")
    with en((-1.5, 0, 0.0)):
        m_mesa_planos()
    # pantalla grande del túnel de viento, con su mesa de control y una maqueta en la peana
    caja((3.8, 2.2, 0.08), base=(3.5, 0.5, -3.76), mat="NEGRO")
    caja((3.6, 2.0, 0.005), base=(3.5, 0.6, -3.718), mat="PANTALLA")
    caja((3.8, 0.72, 0.6), base=(3.5, 0, -3.4), mat="GRIS_OSCURO", bisel=0.01)
    caja((3.8, 0.03, 0.62), base=(3.5, 0.72, -3.4), mat="NEGRO")
    for x in (2.6, 4.4):
        _teclado(x, 0.75, -3.25)
    ancla("USO_tunel_viento", (3.5, 0, -2.2), mira=(3.5, 0, -4))
    caja((0.6, 0.9, 0.6), base=(6.3, 0, -3.3), mat="BLANCO", bisel=0.01)
    caja((0.56, 0.42, 0.56), base=(6.3, 0.9, -3.3), mat="CRISTAL")
    viga((6.3, 0.9, -3.3), (6.3, 1.05, -3.3), grosor=0.015, mat="METAL")
    _maqueta(6.3, 1.06, -3.3)
    with en((-5.0, 0, -3.3)):
        m_mesa_telemetria()
    _sillas_en(((-5.45, -2.55, 180), (-4.55, -2.55, 180)))
    # puestos de los ingenieros junto a la pared delantera
    for x0 in (-6.4, 0.6):
        caja((2.6, 0.04, 0.75), base=(x0 + 1.3, 0.72, 3.4), mat="BLANCO")
        for dx in (0.05, 2.55):
            caja((0.04, 0.72, 0.7), base=(x0 + dx, 0, 3.4), mat="GRIS_OSCURO")
        for k in range(2):
            x = x0 + 0.65 + k * 1.3
            with en((x, 0.76, 3.6), 180):
                _monitor(0, 0, 0, 0.62, 0.36)
            _teclado(x, 0.76, 3.25, 180)
            with en((x, 0, 2.75), 180):
                m_silla_ingeniero()
    # pizarra de la pared izquierda, con el desarrollo de la temporada
    caja((0.04, 1.2, 3.0), base=(-6.78, 0.9, 0.0), mat="BLANCO")
    for k in range(5):
        caja((0.01, 0.03, 0.5 + 0.3 * (k % 3)), base=(-6.755, 1.9 - k * 0.2, -0.8 + 0.2 * k), mat="GRIS_OSCURO")
    caja((0.01, 0.4, 0.6), base=(-6.755, 1.1, 0.9), mat="EQUIPO")
    # despacho del director técnico
    _vidriera((4.0, 0.0), (4.0, 3.8), alto=3.0)
    caja((1.4, 0.04, 0.8), base=(5.6, 0.72, 2.2), mat="MADERA", bisel=0.01)
    for dx in (-0.65, 0.65):
        caja((0.05, 0.72, 0.7), base=(5.6 + dx, 0, 2.2), mat="GRIS_OSCURO")
    with en((5.6, 0.76, 2.45)):
        _monitor(0, 0, 0, 0.55, 0.33, mira=-1)
    with en((5.6, 0, 1.4)):
        m_silla_ingeniero()
    for x in (5.1, 6.1):
        with en((x, 0, 3.15), 180):
            _silla_prensa()
    caja((0.4, 2.0, 1.8), base=(6.58, 0, 2.5), mat="MADERA")  # estantería
    for k in range(4):
        caja((0.3, 0.025, 1.7), base=(6.55, 0.4 + k * 0.45, 2.5), mat="GRIS_OSCURO")
        for i in range(5):
            caja((0.22, 0.28, 0.06 + 0.02 * (i % 2)), base=(6.55, 0.43 + k * 0.45, 1.85 + i * 0.3), mat="EQUIPO" if (i + k) % 3 == 0 else "BLANCO")
    _maceta(4.4, 3.4, alto=1.2, r=0.22)
    _maceta(-6.4, -3.4, alto=1.3, r=0.25)
    ancla("SITIO_director_tecnico", (5.6, 0, 1.4), mira=(5.6, 0, 3))
    ancla("PUERTA_paddock", (-3.0, 0, 3.9), mira=(-3.0, 0, 6))
    ancla("CAM_entrada", (0, 10, 9), mira=(0, 0, 0))
    nav((-6.8, -3.8, 6.8, 0.0), (-6.8, 0.0, 3.9, 3.8), (4.1, 0.0, 6.8, 1.2))


def _maqueta(x, y, z):
    """Maqueta del coche a escala para el túnel de viento (unos 50 cm), del color del equipo."""
    caja((0.1, 0.05, 0.5), base=(x, y, z), mat="EQUIPO")
    caja((0.06, 0.06, 0.12), base=(x, y + 0.04, z - 0.02), mat="EQUIPO")
    caja((0.2, 0.01, 0.05), base=(x, y + 0.005, z + 0.25), mat="NEGRO")
    caja((0.18, 0.06, 0.03), base=(x, y + 0.03, z - 0.25), mat="NEGRO")
    for dx in (-0.08, 0.08):
        for dz in (-0.16, 0.16):
            cilindro(0.035, 0.04, base=(x + dx, y + 0.02, z + dz), mat="NEGRO", lados=8, tumbado="x")


# ------------------------------------------------------------------------------------------------ sala de prensa


@pieza("paddock", "interiores/sala_prensa", "interior", **OPC)
def interior_sala_prensa():
    """Sala de prensa (16 × 12 m): mesa de ponentes al fondo, filas de periodistas, cámaras y expositor de portadas."""
    paredes(16, 12, alto=4.0, puertas=[("frente", 5.5, 2.0)], mat="BLANCO", suelo="MOQUETA", troceo=TROCEO,
            frente_aparte=True)
    # tarima con su faldón y la luz del borde
    caja((8, 0.4, 2.5), base=(0, 0, -4.6), mat="GRIS_OSCURO", bisel=0.01)
    caja((7.9, 0.02, 0.02), base=(0, 0.36, -3.34), mat="LUZ")
    caja((1.0, 0.2, 0.35), base=(-2.2, 0, -3.17), mat="GRIS_OSCURO", bisel=0.01)  # escalón
    with en((0, 0.4, -5.8)):
        m_fondo_patrocinadores()
    # mesa de ponentes con faldón y los micros
    caja((4.5, 0.04, 0.8), base=(0, 1.11, -4.4), mat="BLANCO")
    caja((4.5, 0.67, 0.03), base=(0, 0.44, -4.02), mat="EQUIPO_2")
    caja((1.4, 0.3, 0.01), base=(0, 0.7, -4.0), mat="RÓTULO_1")
    for dx in (-2.2, 2.2):
        caja((0.04, 0.71, 0.75), base=(dx, 0.4, -4.4), mat="EQUIPO_2")
    for x in (-1.5, 0, 1.5):
        viga((x, 1.15, -4.55), (x, 1.38, -4.35), grosor=0.012, mat="NEGRO")
        caja((0.22, 0.08, 0.04), base=(x + 0.35, 1.15, -4.15), mat="BLANCO")
        cilindro(0.035, 0.22, base=(x - 0.4, 1.15, -4.3), mat="CRISTAL", lados=8)
    for x in (-1.5, 0, 1.5):
        with en((x, 0.4, -5.2)):
            m_silla_ingeniero()
    for x in (-1.5, 0, 1.5):
        ancla("SITIO_ponente", (x, 0.4, -5.2), mira=(x, 0.4, 0))
    with en((3.2, 0.4, -4.0), 180):
        m_atril()
    # periodistas: cuatro filas de sillas mirando a la tarima
    for fila in range(4):
        for col in range(8):
            x, z = -5.25 + col * 1.5, -1.0 + fila * 1.4
            if abs(x) < 0.5:
                continue
            with en((x, 0, z), 180):
                _silla_prensa()
            ancla("SITIO_periodista", (x, 0, z), mira=(x, 0, -6))
    for x in (-5.5, 0, 5.5):
        with en((x, 0, 4.6), 180):
            m_camara_tv()
    # focos sobre sus baúles a los lados de la tarima
    for x in (-3.5, 3.5):
        caja((0.5, 0.4, 0.42), base=(x, 0, -3.0), mat="NEGRO", bisel=0.01)
        caja((0.52, 0.03, 0.44), base=(x, 0.2, -3.0), mat="METAL")
        with en((x, 0.4, -3.0), 180):
            m_foco_rueda_prensa()
    # expositor de portadas empotrado en la pared izquierda (sale 20 cm por fuera)
    caja((0.45, 1.8, 2.4), base=(-7.975, 0.5, 4.0), mat="NEGRO")
    caja((0.01, 1.5, 2.2), base=(-7.745, 0.65, 4.0), mat="RÓTULO_2")
    caja((0.06, 0.04, 2.4), base=(-7.75, 2.25, 4.0), mat="LUZ")
    caja((0.3, 0.05, 2.2), base=(-7.6, 0.5, 4.0), mat="METAL")
    for i in range(6):
        caja((0.22, 0.02, 0.3), base=(-7.6, 0.55 + 0.002 * i, 3.1 + i * 0.36), mat="BLANCO" if i % 2 else "EQUIPO")
    ancla("USO_expositor_portadas", (-6.0, 0, 4.0), mira=(-8, 0, 4.0))
    # luces del techo: una cercha sobre la tarima y tiras en las paredes
    _cercha(-5.0, 5.0, 3.55, -3.4, luces=4)
    for x in (-7.75, 7.75):
        _foco_pared(x, 3.7, 0.0, eje="z", largo=9.0)
    # mesa de acreditaciones junto a la puerta y plantas
    caja((1.6, 0.04, 0.6), base=(-3.0, 0.72, 5.45), mat="BLANCO")
    caja((1.6, 0.68, 0.02), base=(-3.0, 0.04, 5.74), mat="GRIS_OSCURO")
    for i in range(4):
        cilindro(0.035, 0.22, base=(-3.5 + i * 0.25, 0.76, 5.4), mat="CRISTAL", lados=8)
    for x, z in ((-7.3, -5.4), (7.3, -5.4), (7.3, 3.5)):
        _maceta(x, z, alto=1.5)
    ancla("PUERTA_paddock", (5.5, 0, 5.9), mira=(5.5, 0, 8))
    ancla("CAM_entrada", (0, 11, 10), mira=(0, 0, -1))
    nav((-7.8, -3.3, 7.8, 5.8), (-4.0, -5.8, 4.0, -3.3))


# ------------------------------------------------------------------------------------------------ dirección de carrera


@pieza("paddock", "interiores/direccion_carrera", "interior", **OPC)
def interior_direccion_carrera():
    """Dirección de carrera (12 × 10 m): mesa de comisarios frente al muro de pantallas, la pantalla de la parrilla en
    la pared derecha y la cabina acristalada que da a la pista (sale 1,4 m por la derecha)."""
    paredes(12, 10, alto=3.2, puertas=[("frente", 0, 1.6), ("der", -2.5, 4.0, 3.2)], mat="BLANCO",
            suelo="MOQUETA", troceo=TROCEO, frente_aparte=True)
    with en((0, 0, -2.0), 180):
        m_mesa_comisarios()
    _sillas_en(((1.2, -1.2, 180), (0, -1.2, 180), (-1.2, -1.2, 180)))
    # muro de pantallas: cuatro grandes (imágenes de la pista) y una fila de pequeñas encima, con su consola
    caja((9.6, 2.1, 0.08), base=(0, 0.95, -4.84), mat="NEGRO")
    for x in (-3.6, -1.2, 1.2, 3.6):
        caja((2.2, 1.3, 0.005), base=(x, 1.0, -4.797), mat="PANTALLA")
    for i in range(8):
        caja((1.12, 0.6, 0.005), base=(-4.2 + i * 1.2, 2.38, -4.797), mat="PANTALLA")
    caja((9.0, 0.75, 0.5), base=(0, 0, -4.55), mat="GRIS_OSCURO", bisel=0.01)
    caja((9.0, 0.03, 0.52), base=(0, 0.75, -4.55), mat="NEGRO")
    for x in (-3.0, 0.0, 3.0):
        caja((0.5, 0.02, 0.2), base=(x, 0.78, -4.45), mat="NEGRO")
        for k in range(4):
            caja((0.05, 0.01, 0.05), base=(x - 0.15 + k * 0.1, 0.8, -4.45), mat="LUZ" if k % 2 else "EQUIPO_2")
    # pared derecha: la parrilla, en grande
    caja((0.06, 1.9, 3.1), base=(5.77, 0.55, 1.5), mat="NEGRO")
    caja((0.005, 1.8, 3.0), base=(5.738, 0.6, 1.5), mat="PANTALLA")
    ancla("USO_parrilla", (4.8, 0, 1.5), mira=(6, 0, 1.5))
    # cabina del director de carrera, acristalada, sobre la pista
    _suelo(1.4, 4.0, (6.7, -2.5), "GRIS_OSCURO")
    caja((0.05, 0.9, 4.0), base=(7.375, 0, -2.5), mat="BLANCO")
    caja((0.04, 2.25, 4.0), base=(7.38, 0.9, -2.5), mat="CRISTAL")
    caja((0.06, 0.06, 4.0), base=(7.37, 3.14, -2.5), mat="METAL")
    for z in (-4.5, -0.5):
        _muro((1.4, 3.2, 0.1), base=(6.7, 0, z))
    caja((0.6, 0.04, 3.6), base=(7.0, 0.74, -2.5), mat="BLANCO")
    caja((0.5, 0.7, 3.6), base=(7.05, 0, -2.5), mat="GRIS_OSCURO")
    for z in (-3.4, -1.6):
        with en((7.1, 0.78, z), -90):
            _monitor(0, 0, 0, 0.6, 0.34)
    with en((6.4, 0, -2.5), 90):
        m_silla_ingeniero()
    caja((0.3, 0.03, 0.4), base=(7.0, 0.78, -2.5), mat="NEGRO")  # pulsadores de bandera
    for k, m in enumerate(("LUZ", "EQUIPO", "LUZ")):
        caja((0.06, 0.02, 0.06), base=(7.0, 0.81, -2.62 + k * 0.12), mat=m)
    # pared izquierda: torre de tiempos y taquillas; plantas y luces
    caja((0.06, 2.2, 0.7), base=(-5.77, 0.4, 1.5), mat="NEGRO")
    caja((0.005, 2.1, 0.62), base=(-5.738, 0.45, 1.5), mat="PANTALLA")
    for i in range(4):
        caja((0.5, 2.0, 0.5), base=(-5.55, 0, 2.9 + i * 0.52), mat="GRIS")
        caja((0.01, 0.12, 0.04), base=(-5.295, 1.0, 3.02 + i * 0.52), mat="METAL")
    for x, z in ((-5.4, -4.4), (5.4, 4.4), (-5.4, -0.9)):
        _maceta(x, z, alto=1.2, r=0.24)
    _foco_pared(0.0, 3.08, -4.7, eje="x", largo=9.0)
    _foco_pared(-5.75, 2.95, 0.0, eje="z", largo=8.0)
    ancla("PUERTA_paddock", (0, 0, 4.9), mira=(0, 0, 7))
    ancla("CAM_entrada", (0, 9, 8), mira=(0, 0, -1))
    nav((-5.8, -0.5, 5.8, 4.8), (-5.8, -4.8, -2.4, -0.5), (2.4, -4.8, 5.8, -0.5))
