"""Estructuras especiales (bloque 5 de PLAN-BLENDER.md): túnel de Mónaco, puente en «8» de Suzuka, hotel de Yas
Marina y las norias de Suzuka y Singapur.

El túnel, el puente y el hotel siguen la curva de la pista, así que van por tramos que map3d.ts encadena con el
propBuilder, como ahora:
  - las piezas de un lado (`tunel_galeria`, `tunel_muro`, `hotel_lado`, `puente8_pilas`) son como las gradas: x a lo
    largo del tramo (de −L/2 a L/2), y arriba y +z hacia la pista, con la línea del muro o la fachada en z = 0;
  - las que cruzan la pista (`tunel_techo`, `tunel_boca`, `puente8_tablero`, `puente8_estribo`, `hotel_cubierta`)
    son como el tablero del puente de publicidad: x de 0 (orilla izquierda) a L (derecha), que el juego estira a lo
    ancho, y z a lo largo de la pista (de −L/2 a L/2 en los tramos; las bocas y los estribos, con la cara de fuera
    hacia −z);
  - el juego ajusta la altura de cada tramo a la de su circuito (alto del túnel, de los pilares o del hotel).

Las norias van aparte, cada una en dos piezas para que la rueda pueda girar: la base (patas, eje y embarque, con el
origen en el suelo) y la rueda (con el origen en el eje y la rueda en el plano x-y, que gira alrededor de z).
`datos.eje` es la altura del eje sobre el suelo y `datos.H`, la altura total.
"""
import math

from kit import caja, cilindro, cuad, viga, detalle, pieza

# =====================================================================================================
# Túnel de Mónaco (tramos de 10 m; techo a 6,4 m de referencia)
# =====================================================================================================
TL = 10.0
HT = 6.4  # cara de abajo del techo
HP = HT + 1.18  # paseo de encima


@pieza("kit", "especiales/tunel_galeria", "modulo", datos={"L": TL, "D": 1.6, "H": HP, "zf": 0.0}, enterrado=1.5)
def tunel_galeria():
    """Lado del mar: murete con albardilla, un pilar de piedra con su capitel, arcos rebajados entre pilares y la
    viga de la cornisa que sostiene el paseo."""
    x0, x1 = -TL / 2, TL / 2
    caja((TL, 2.88, 1.16), base=(0, -1.5, 0), mat="PIEDRA", pat="hormigon")  # murete
    caja((TL, 0.18, 1.3), base=(0, 1.38, 0), mat="PIEDRA")  # albardilla
    # pilar en el centro del tramo y medios pilares en los extremos (enlazan con el tramo de al lado)
    caja((1.6, HT - 2.45, 1.3), base=(0, 1.56, 0), mat="PIEDRA", pat="hormigon")
    for x in (x0 + 0.35, x1 - 0.35):
        caja((0.7, HT - 2.45, 1.3), base=(x, 1.56, 0), mat="PIEDRA", pat="hormigon")
    caja((2.0, 0.45, 1.5), base=(0, HT - 1.45, 0), mat="PIEDRA")  # capitel
    # arcos rebajados entre pilares: las enjutas, en seis franjas por arco
    for a, b in ((x0 + 0.7, -0.8), (0.8, x1 - 0.7)):
        n = 6
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            xa, xb = a + (b - a) * t0, a + (b - a) * t1
            ya = HT - 1.9 + 0.7 * (1 - (2 * t0 - 1) ** 2)  # arranque a 1,9 m bajo el techo, clave a 1,2 m
            yb = HT - 1.9 + 0.7 * (1 - (2 * t1 - 1) ** 2)
            for z in (-0.62, 0.62):
                cuad((xa, ya, z), (xb, yb, z), (xb, HT - 1.12, z), (xa, HT - 1.12, z), mat="PIEDRA")
            cuad((xa, ya, -0.62), (xb, yb, -0.62), (xb, yb, 0.62), (xa, ya, 0.62), mat="PIEDRA")
    caja((TL, HP - (HT - 1.12), 1.44), base=(0, HT - 1.12, 0), mat="PIEDRA", pat="hormigon")  # viga de la cornisa
    caja((TL, 0.22, 1.6), base=(0, HP - 0.3, 0), mat="PIEDRA")  # moldura
    with detalle(1):
        # pilastra del lado del mar y farolas en los pilares, hacia la pista
        caja((0.9, HT - 2.0, 0.2), base=(0, 1.56, -0.75), mat="PIEDRA")
        caja((0.3, 0.35, 0.2), base=(0, HT - 2.3, 0.75), mat="LUZ", pat="foco")
    with detalle(2):
        # balaustres del murete
        for k in range(10):
            x = x0 + 0.5 + k * 1.0
            if abs(x) < 1.0:
                continue
            caja((0.16, 0.5, 0.16), base=(x, 1.56, 0), mat="PIEDRA")
        caja((TL, 0.12, 0.4), base=(0, 2.06, 0), mat="PIEDRA")


@pieza("kit", "especiales/tunel_muro", "modulo", datos={"L": TL, "D": 1.5, "H": HP, "zf": 0.0}, enterrado=1.5)
def tunel_muro():
    """Lado de la ladera: zócalo claro, muro de hormigón oscuro, una costilla por tramo, la franja reflectante y las
    bandejas de cables."""
    caja((TL, 3.3, 1.3), base=(0, -1.5, -0.1), mat="GRIS", pat="hormigon")
    caja((TL, HP - 1.8, 1.3), base=(0, 1.8, -0.1), mat="GRIS_OSCURO", pat="hormigon")
    caja((0.96, HT, 0.42), base=(0, 0, 0.75), mat="GRIS_OSCURO")  # costilla
    caja((TL, 0.24, 0.05), base=(0, 1.68, 0.57), mat="LUZ", pat="foco")  # franja reflectante
    with detalle(1):
        # bandejas de cables, nicho de emergencia con su luz verde y bordillo
        for y in (4.2, 4.6):
            caja((TL, 0.08, 0.3), base=(0, y, 0.7), mat="METAL")
        caja((1.4, 2.2, 0.06), base=(-3.0, 0.3, 0.57), mat="BLANCO")
        caja((0.4, 0.2, 0.06), base=(-3.0, 2.6, 0.58), mat="PLANTA")
        caja((TL, 0.3, 0.4), base=(0, 0, 0.75), mat="GRIS")
    with detalle(2):
        caja((0.5, 0.7, 0.2), base=(3.0, 1.0, 0.65), mat="ROJO")  # extintor


TS = 20.0  # ancho de referencia de las piezas que cruzan la pista


@pieza("kit", "especiales/tunel_techo", "modulo", datos={"L": TS, "D": TL, "H": HT + 2.2, "zf": 0.0})
def tunel_techo():
    """Techo de un tramo: cara de abajo oscura con dos filas de luminarias, losa y paseo con pretiles y farolas."""
    z0, z1 = -TL / 2, TL / 2
    cuad((0, HT, z0), (TS, HT, z0), (TS, HT, z1), (0, HT, z1), mat="GRIS_OSCURO", pat="hormigon")
    cuad((0, HP, z1), (TS, HP, z1), (TS, HP, z0), (0, HP, z0), mat="PIEDRA", pat="hormigon")  # paseo
    for x in (0.3 * TS, 0.7 * TS):
        caja((0.9, 0.06, TL - 1.4), base=(x, HT - 0.2, 0), mat="LUZ", pat="foco")  # debajo de su carcasa
    # pretiles del paseo en las dos orillas
    for x in (0.4, TS - 0.4):
        caja((0.76, 0.97, TL), base=(x, HP, 0), mat="PIEDRA", pat="hormigon")
    with detalle(1):
        # carcasas de las luminarias, jácenas del techo y barandilla sobre los pretiles
        for x in (0.3 * TS, 0.7 * TS):
            caja((1.1, 0.12, TL - 1.2), base=(x, HT - 0.14, 0), mat="GRIS_OSCURO")
        caja((TS, 0.35, 0.5), base=(TS / 2, HT - 0.35, 0), mat="GRIS_OSCURO")
        for x in (0.4, TS - 0.4):
            viga((x, HP + 1.6, z0), (x, HP + 1.6, z1), 0.05, mat="METAL")
    with detalle(2):
        # farola del paseo y un banco
        viga((1.2, HP, 0), (1.2, HP + 4.0, 0), 0.12, mat="GRIS_OSCURO")
        caja((0.5, 0.25, 0.5), base=(1.2, HP + 4.0, 0), mat="LUZ", pat="foco")
        caja((0.6, 0.45, 1.8), base=(TS - 1.4, HP, 2.0), mat="MADERA")


@pieza("kit", "especiales/tunel_boca", "modulo", datos={"L": TS, "D": 2.4, "H": HT + 2.6, "zf": 0.0}, enterrado=1.5)
def tunel_boca():
    """Boca del túnel (la cara de fuera hacia −z): frontón de piedra con el arco rebajado, el rótulo encima, dos
    pilastras con su remate y la cornisa."""
    n = 10
    for i in range(n):
        x0, x1 = 2.1 + (TS - 4.2) * i / n, 2.1 + (TS - 4.2) * (i + 1) / n
        u0, u1 = (x0 - TS / 2) / (TS / 2 - 2.1), (x1 - TS / 2) / (TS / 2 - 2.1)
        y0, y1 = HT - 1.1 + 0.95 * (1 - u0 * u0), HT - 1.1 + 0.95 * (1 - u1 * u1)
        cuad((x0, y0, -0.2), (x1, y1, -0.2), (x1, HT + 2.35, -0.2), (x0, HT + 2.35, -0.2), mat="PIEDRA", pat="hormigon")
        cuad((x0, y0, -0.2), (x1, y1, -0.2), (x1, y1, 0.6), (x0, y0, 0.6), mat="PIEDRA")  # intradós
    # dovelas marcadas alrededor del arco
    with detalle(1):
        for i in range(0, n + 1, 2):
            x = 2.1 + (TS - 4.2) * i / n
            u = (x - TS / 2) / (TS / 2 - 2.1)
            y = HT - 1.1 + 0.95 * (1 - u * u)
            caja((0.35, 0.7, 0.1), base=(x, y, -0.27), mat="GRIS")
    # pilastras y cornisa
    for x in (1.05, TS - 1.05):
        caja((2.1, HT + 4.0, 2.1), base=(x, -1.5, 0.6), mat="PIEDRA", pat="hormigon")
        caja((2.5, 0.4, 2.5), base=(x, HT + 2.5, 0.6), mat="PIEDRA")
    caja((TS, 0.4, 1.2), base=(TS / 2, HT + 2.35, 0.2), mat="PIEDRA")
    cuad((3.0, HT + 0.4, -0.25), (TS - 3.0, HT + 0.4, -0.25), (TS - 3.0, HT + 1.9, -0.25), (3.0, HT + 1.9, -0.25), mat="RÓTULO_1", pat="rotulo")
    with detalle(2):
        # faroles a los lados del rótulo
        for x in (2.4, TS - 2.4):
            caja((0.35, 0.6, 0.35), base=(x, HT + 0.8, -0.45), mat="LUZ", pat="foco")


# =====================================================================================================
# Puente en «8» de Suzuka (tablero por tramos de 13 m, estribos y pilas del paso inferior)
# =====================================================================================================
PL = 13.0


@pieza("kit", "especiales/puente8_tablero", "modulo", datos={"L": TS, "D": PL, "H": 4.1, "zf": 0.0}, origen="calzada")
def puente8_tablero():
    """Tablero de un tramo: viga cajón de hormigón, vigas de borde, pretiles y barandilla, con desagües y farolas."""
    z0, z1 = -PL / 2, PL / 2
    cuad((0, -1.65, z0), (TS, -1.65, z0), (TS, -1.65, z1), (0, -1.65, z1), mat="GRIS", pat="hormigon")
    for x in (0.45, TS - 0.45):
        caja((0.9, 1.78, PL), base=(x, -1.7, 0), mat="BLANCO", pat="hormigon")  # vigas de borde
        caja((0.56, 1.07, PL), base=(x, 0.08, 0), mat="BLANCO", pat="hormigon")  # pretiles
    # cartelas bajo las vigas de borde (dan sombra y volumen de lejos)
    for x, s in ((0.9, 1), (TS - 0.9, -1)):
        cuad((x, -1.65, z0), (x, -1.65, z1), (x + s * 1.6, -1.1, z1), (x + s * 1.6, -1.1, z0), mat="GRIS")
    with detalle(1):
        for x in (0.45, TS - 0.45):
            viga((x, 2.3, z0), (x, 2.3, z1), 0.06, mat="METAL")
            viga((x, 1.7, z0), (x, 1.7, z1), 0.04, mat="METAL")
            for k in range(5):
                z = z0 + 0.5 + k * (PL - 1.0) / 4
                viga((x, 1.15, z), (x, 2.3, z), 0.05, mat="METAL")
        # goterones a lo largo de la viga
        for x in (0.05, TS - 0.05):
            caja((0.1, 0.1, PL), base=(x, -1.8, 0), mat="GRIS_OSCURO")
    with detalle(2):
        viga((0.45, 1.15, 0), (0.45, 7.0, 0), 0.12, mat="GRIS_OSCURO")  # farola
        caja((1.4, 0.2, 0.4), base=(1.0, 7.0, 0), mat="LUZ", pat="foco")


@pieza("kit", "especiales/puente8_estribo", "modulo", datos={"L": TS, "D": 3.0, "H": 13.6, "zf": 0.0}, origen="calzada")
def puente8_estribo():
    """Estribo (la cara de fuera hacia −z): muro de hormigón hasta y = −12, con su viga cargadero y las aletas."""
    caja((TS + 2.0, 10.35, 1.5), base=(TS / 2, -12.0, 0.75), mat="HORMIGON", pat="hormigon")
    caja((TS + 2.6, 0.6, 2.0), base=(TS / 2, -1.65 - 0.6, 0.6), mat="GRIS", pat="hormigon")  # cargadero
    for x in (-1.0, TS + 1.0):
        cuad((x, -12, 0), (x, -12, 3.0), (x, -2.2, 3.0), (x, -2.2, 0), mat="HORMIGON", pat="hormigon")  # aletas
    with detalle(1):
        # juntas del encofrado y apoyos del tablero
        for k in range(1, 6):
            caja((0.08, 9.6, 0.05), base=(k * TS / 6, -11.8, -0.02), mat="GRIS")
        for x in (2.0, TS - 2.0):
            caja((1.2, 0.3, 0.8), base=(x, -1.95, 0.6), mat="NEGRO")


@pieza("kit", "especiales/puente8_pilas", "modulo", datos={"L": 16.0, "D": 3.0, "H": 8.15, "zf": 0.0}, enterrado=2.5)
def puente8_pilas():
    """Las dos pilas de un lado del paso inferior con su viga cabezal (frente hacia la pista de abajo, +z). El juego
    ajusta la altura a la del puente."""
    H = 8.0
    for x in (-6.2, 6.2):
        caja((2.2, H + 2.5, 2.4), base=(x, -2.5, -1.6), mat="HORMIGON", pat="hormigon")
        caja((3.0, 0.8, 3.0), base=(x, -2.5, -1.6), mat="HORMIGON")  # zapata vista
    caja((16.0, 1.5, 2.8), base=(0, H - 1.35, -1.6), mat="GRIS", pat="hormigon")  # cabezal
    with detalle(1):
        # chaflanes de las pilas y apoyos
        for x in (-6.2, 6.2):
            for dx in (-1.1, 1.1):
                viga((x + dx, -2.5, -0.4), (x + dx, H - 1.35, -0.4), 0.18, mat="GRIS")
        for x in (-4.0, 0.0, 4.0):
            caja((1.0, 0.25, 1.0), base=(x, H + 0.15, -1.6), mat="NEGRO")


# =====================================================================================================
# Hotel de Yas Marina (tramos de 16 m): pabellones de cristal a los lados y la cubierta de malla sobre la pista
# =====================================================================================================
YL = 16.0
YH = 12.2  # altura de la cubierta de referencia


@pieza("kit", "especiales/hotel_lado", "modulo", datos={"L": YL, "D": 5.6, "H": YH + 0.9, "zf": 0.0}, enterrado=1.5)
def hotel_lado():
    """Pabellón de un lado: bloque de muro cortina, columna en V que sube a la cubierta, marquesina y forjados."""
    hb = YH * 0.86
    caja((YL, hb + 1.5, 5.0), base=(0, -1.5, -2.7), mat="ACENTO", pat="muro_cortina")
    caja((YL, 0.5, 5.4), base=(0, hb, -2.7), mat="BLANCO", pat="cubierta")
    # columna en V: dos brazos desde un pie en el frente
    for s in (-1, 1):
        viga((0, -1.5, 0.05), (s * 2.6, YH + 0.9, 0.05), 0.55, mat="BLANCO")
    with detalle(1):
        # forjados vistos en el muro cortina y marquesina de la planta baja
        for y in (3.6, 7.2):
            caja((YL, 0.3, 0.12), base=(0, y, -0.18), mat="BLANCO")
        caja((YL, 0.25, 1.6), base=(0, 3.2, 0.6), mat="BLANCO")
    with detalle(2):
        for x in (-5.0, 5.0):
            caja((0.8, 0.12, 0.4), base=(x, 3.1, 1.0), mat="LUZ", pat="foco")


@pieza("kit", "especiales/hotel_cubierta", "modulo", datos={"L": TS, "D": YL, "H": YH + 1.6, "zf": 0.0})
def hotel_cubierta():
    """Cubierta de malla sobre la pista (un tramo): piel curva del color del hotel (ACENTO), cara de abajo oscura,
    costillas luminosas y, de cerca, la malla de rombos."""
    z0, z1 = -YL / 2, YL / 2
    n = 10

    def y(x):
        return YH + 0.35 + 1.1 * math.sin(math.pi * x / TS)

    for i in range(n):
        xa, xb = TS * i / n, TS * (i + 1) / n
        cuad((xa, y(xa), z0), (xb, y(xb), z0), (xb, y(xb), z1), (xa, y(xa), z1), mat="ACENTO", pat="muro_cortina")
    cuad((0, YH, z1), (TS, YH, z1), (TS, YH, z0), (0, YH, z0), mat="GRIS_OSCURO")
    caja((TS, 0.12, 1.1), base=(TS / 2, YH - 0.14, 0), mat="LUZ", pat="foco")  # costilla de abajo
    caja((TS - 1.6, 0.1, 1.0), base=(TS / 2, y(TS / 2) + 0.05, 0), mat="LUZ", pat="foco")  # cumbrera
    with detalle(1):
        # malla de rombos sobre la piel (dos diagonales por tramo y lado)
        for a, b in ((0, TS / 2), (TS / 2, TS)):
            m = (a + b) / 2
            for za, zb in ((z0, z1), (z1, z0)):
                viga((a, y(a) + 0.15, za), (m, y(m) + 0.15, (za + zb) / 2), 0.12, mat="BLANCO")
                viga((m, y(m) + 0.15, (za + zb) / 2), (b, y(b) + 0.15, zb), 0.12, mat="BLANCO")
        for x in (0.2, TS - 0.2):
            caja((0.4, 0.6, YL), base=(x, YH - 0.25, 0), mat="BLANCO")  # vigas de borde


# =====================================================================================================
# Norias: base y rueda por separado (la rueda gira alrededor de z, con el origen en el eje)
# =====================================================================================================


def _rueda(r, n, ancho, cabinas, fuera=False, mat_aro="ACENTO", mat_cab="BLANCO", r_cab=1.2, largo_cab=2.4):
    """Rueda de radio r con n radios: dos aros (en z = ±ancho/2), tirantes entre ellos, radios hasta el buje y las
    cabinas (cilindros a lo largo del eje, para que se vean igual al girar), colgadas por dentro o montadas fuera."""
    pts = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for z in (-ancho / 2, ancho / 2):
        for k in range(n):
            a, b = pts[k], pts[(k + 1) % n]
            viga((a[0], a[1], z), (b[0], b[1], z), r * 0.035, mat=mat_aro)
        for k in range(n):
            viga((0, 0, z * 0.4), (pts[k][0], pts[k][1], z), r * 0.008, mat="BLANCO")  # radios
    for k in range(0, n, 2):
        viga((pts[k][0], pts[k][1], -ancho / 2), (pts[k][0], pts[k][1], ancho / 2), r * 0.02, mat=mat_aro)
    cilindro(r * 0.06, ancho * 0.9, base=(0, 0, 0), mat="GRIS_OSCURO", lados=12, tumbado="z")  # buje
    rr = r + r_cab * 1.3 if fuera else r - r_cab * 1.4
    for k in range(cabinas):
        ang = 2 * math.pi * (k + 0.5) / cabinas
        x, y = rr * math.cos(ang), rr * math.sin(ang)
        cilindro(r_cab, largo_cab, base=(x, y, 0), mat=mat_cab if k % 2 else "ACENTO", lados=8, tumbado="z")
    with detalle(1):
        # luces en el aro (se encienden de noche)
        for k in range(n):
            a = pts[k]
            caja((r * 0.03, r * 0.03, r * 0.03), centro=(a[0] * 1.03, a[1] * 1.03, ancho / 2 + 0.2), mat="LUZ", pat="foco")


NR, NE = 27.0, 34.5  # noria de Suzuka: radio y altura del eje (unos 64 m en total)


@pieza("kit", "especiales/noria_rueda", "edificio", datos={"L": 2 * NR, "D": 4.0, "H": 2 * NR, "eje": NE, "alto": NE + NR + 2.0}, origen="eje")
def noria_rueda():
    _rueda(NR, 32, 3.0, 32, r_cab=1.1, largo_cab=2.0)


@pieza("kit", "especiales/noria_base", "edificio", datos={"L": 30.0, "D": 14.0, "H": NE + 2.0, "eje": NE, "alto": NE + NR + 2.0}, enterrado=1.0)
def noria_base():
    """Dos pares de patas en A a cada lado de la rueda, el eje, y el andén de embarque con su marquesina."""
    for z in (-3.2, 3.2):
        for s in (-1, 1):
            viga((s * 11.0, 0, z * 1.6), (0, NE, z), 1.1, mat="BLANCO")
        viga((-6.0, NE * 0.45, z * 1.3), (6.0, NE * 0.45, z * 1.3), 0.5, mat="BLANCO")  # travesaño
        caja((3.0, 1.0, 3.0), base=(-11.0, -1.0, z * 1.6), mat="HORMIGON")
        caja((3.0, 1.0, 3.0), base=(11.0, -1.0, z * 1.6), mat="HORMIGON")
    cilindro(0.9, 8.0, base=(0, NE, 0), mat="GRIS_OSCURO", lados=12, tumbado="z")  # eje
    # andén bajo la rueda y su marquesina
    caja((16.0, 1.2, 9.0), base=(0, -0.5, 0), mat="HORMIGON", pat="hormigon")
    caja((14.0, 0.3, 6.0), base=(0, 4.0, 7.5), mat="ACENTO")
    for x in (-6.5, 6.5):
        viga((x, 0.7, 10.0), (x, 4.0, 10.0), 0.25, mat="GRIS_OSCURO")
    caja((10.0, 3.3, 4.0), base=(0, 0.7, 7.5), mat="CRISTAL", pat="cristal")  # taquillas
    with detalle(1):
        for x in (-4.0, 0.0, 4.0):
            caja((1.6, 0.3, 0.6), base=(x, 3.8, 9.2), mat="LUZ", pat="foco")


FR, FE = 52.0, 60.0  # Singapore Flyer: radio y altura del eje (unos 125 m en total)


@pieza("kit", "especiales/flyer_rueda", "edificio", datos={"L": 2 * FR + 8, "D": 8.0, "H": 2 * FR + 8, "eje": FE, "alto": FE + FR + 6.0}, origen="eje")
def flyer_rueda():
    """Rueda de observación con las cápsulas montadas por fuera del aro (cápsulas de cristal a lo largo del eje)."""
    _rueda(FR, 40, 5.0, 28, fuera=True, mat_aro="BLANCO", mat_cab="CRISTAL", r_cab=2.0, largo_cab=7.0)


@pieza("kit", "especiales/flyer_base", "edificio", datos={"L": 70.0, "D": 40.0, "H": FE + 4.0, "eje": FE, "alto": FE + FR + 6.0}, enterrado=1.0)
def flyer_base():
    """Dos patas inclinadas a un solo lado de la rueda (−z) con el eje en voladizo, y la terminal de tres plantas con
    la cubierta del color del circuito."""
    zp = -6.0
    for s in (-1, 1):
        viga((s * 16.0, 0, zp - 4.0), (0, FE, zp), 2.2, mat="BLANCO")
        caja((5.0, 1.5, 5.0), base=(s * 16.0, -1.0, zp - 4.0), mat="HORMIGON")
    viga((-8.0, FE * 0.5, zp - 2.0), (8.0, FE * 0.5, zp - 2.0), 1.0, mat="BLANCO")
    cilindro(2.2, 12.0, base=(0, FE, zp + 4.0), mat="GRIS_OSCURO", lados=14, tumbado="z")  # eje en voladizo
    # tirantes del eje hasta el suelo
    for s in (-1, 1):
        viga((0, FE, zp), (s * 26.0, 0, zp - 14.0), 0.35, mat="GRIS")
    # terminal: tres plantas de cristal con la cubierta y el atrio
    caja((60.0, 13.0, 26.0), base=(0, 0, 20.0), mat="CRISTAL", pat="cristal")
    for y in (4.3, 8.6):
        caja((60.4, 0.4, 26.4), base=(0, y, 20.0), mat="BLANCO")
    caja((62.0, 1.2, 28.0), base=(0, 13.0, 20.0), mat="ACENTO")
    with detalle(1):
        # jardín en la cubierta y escaleras de acceso al andén
        caja((40.0, 0.6, 16.0), base=(0, 14.2, 20.0), mat="PLANTA")
        caja((8.0, 6.0, 4.0), base=(0, 0, 5.0), mat="GRIS_OSCURO")
        for x in (-20.0, 0.0, 20.0):
            caja((3.0, 0.4, 0.8), base=(x, 12.6, 33.4), mat="LUZ", pat="foco")
