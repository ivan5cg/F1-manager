"""Edificios de ciudad por estilo (bloque 3 de PLAN-BLENDER.md): las calles de los circuitos urbanos.

Cuatro estilos, los de trackVisuals.ts: «mediterraneo» (Mónaco), «bahia» (Singapur), «piedra» (Bakú) y «neones»
(Las Vegas), con unos quince edificios cada uno. map3d.ts los mete por el propBuilder (como las gradas y el edificio de
boxes), uno por cada hueco de la calle, eligiendo el que mejor encaja con la altura que quiere y sin repetir el de al
lado.

Coordenadas (las del kit de circuitos): x de 0 a L a lo largo de la calle, el frente (la acera) en z = 0 y el fondo hacia
z = -D, y arriba. El juego estira el largo y el fondo, pero **no el alto**: cada pieza se pone con su altura de verdad
(datos.H), para que los balcones y las cornisas caigan donde el sombreador dibuja los forjados (planta baja de 4 m y pisos
de 3,1 m en la fachada «fachada» de PROP_FB). Por eso los detalles van en bandas horizontales continuas (aguantan que la
pieza se estire a lo largo) y los verticales solo en las esquinas.

  - ACENTO es el color de cada edificio (el juego lo elige de la paleta de la ciudad);
  - _PAT: 5 fachada (ventanas, tiendas, persianas y balcones dibujados), 6 muro cortina, 15 neones, 16 piedra tallada,
    8 cubierta y 9 hormigón;
  - RÓTULO_n: los carteles de Las Vegas;
  - el zócalo baja hasta y = -2,5 (el juego lo alarga hasta donde haga falta para que no floten en las laderas);
  - _LOD: 0 se ve siempre, 1 de cerca y 2 de cerca con calidad 2 o 3.
"""
from kit import caja, cilindro, cuad, viga, detalle, pieza

L, D = 12.0, 14.0  # largo y fondo de referencia
PB, PP = 4.0, 3.1  # planta baja y cada piso (los del sombreador)
ZOC = 2.5  # zócalo enterrado
FACHADA, MURO_CORTINA, CUBIERTA, HORMIGON, NEONES, PIEDRA = 5, 6, 8, 9, 15, 16
G = dict(enterrado=ZOC)


def _datos(H, torre=False):
    """Medidas de referencia para map3d.ts. torre: va en las calles de torres (bulevares) y no en las de casas."""
    d = {"L": L, "D": D, "H": round(H, 2), "zf": 0.0}
    if torre:
        d["torre"] = 1
    return d


def _bloque(H, pat, x0=0.0, x1=L, z0=0.0, z1=-D, y0=-ZOC, mat="ACENTO"):
    """Volumen de fachada de x0 a x1 y de z0 (frente) a z1 (fondo), de y0 a H."""
    return caja((x1 - x0, H - y0, z0 - z1), base=((x0 + x1) / 2, y0, (z0 + z1) / 2), mat=mat, pat=pat)


def _azotea(H, x0=0.0, x1=L, z0=0.0, z1=-D, pretil=0.9, mat_pretil="ACENTO", pat_pretil=None):
    """Cubierta plana (dibujo de cubierta) con su pretil en el frente y los lados."""
    caja((x1 - x0, 0.25, z0 - z1), base=((x0 + x1) / 2, H, (z0 + z1) / 2), mat="BLANCO", pat=CUBIERTA)
    if pretil:
        caja((x1 - x0, pretil, 0.25), base=((x0 + x1) / 2, H, z0 - 0.125), mat=mat_pretil, pat=pat_pretil)
        for x in (x0 + 0.125, x1 - 0.125):
            caja((0.25, pretil, z0 - z1), base=(x, H, (z0 + z1) / 2), mat=mat_pretil, pat=pat_pretil)


def _cuarto_cubierta(H, x, z, w=3.0, d=3.0, h=2.6, mat="ACENTO"):
    """Casetón de la escalera y depósito en la azotea (de cerca)."""
    with detalle(1):
        caja((w, h, d), base=(x, H, z), mat=mat, pat=HORMIGON)
        cilindro(0.8, 1.6, base=(x + w / 2 + 1.2, H + 0.25, z), mat="GRIS", lados=10)


def _tejado(H, alto=2.4, vuelo=0.45, mat="TEJA"):
    """Tejado a cuatro aguas de teja sobre toda la planta, con el alero volado al frente."""
    za, zb = vuelo, -D - 0.2
    xr0, xr1, zr = 3.0, L - 3.0, -D / 2
    yr = H + alto
    cuad((0, H, za), (L, H, za), (xr1, yr, zr + 0.01), (xr0, yr, zr + 0.01), mat=mat, pat=HORMIGON)
    cuad((L, H, zb), (0, H, zb), (xr0, yr, zr - 0.01), (xr1, yr, zr - 0.01), mat=mat, pat=HORMIGON)
    cuad((L, H, za), (L, H, zb), (xr1, yr, zr - 0.01), (xr1, yr, zr + 0.01), mat=mat, pat=HORMIGON)
    cuad((0, H, zb), (0, H, za), (xr0, yr, zr + 0.01), (xr0, yr, zr - 0.01), mat=mat, pat=HORMIGON)
    with detalle(1):
        caja((L, 0.12, 0.5), base=(L / 2, H - 0.12, za - 0.25), mat="BLANCO")  # canto del alero
        caja((0.7, 1.4, 0.7), base=(xr0 + 1.5, H + 1.2, zr - 2.0), mat="ACENTO")  # chimenea


def _balcon(y, x0=0.4, x1=L - 0.4, vuelo=0.85, mat="BLANCO", baranda="METAL"):
    """Balcón corrido a la altura de un forjado, con su barandilla (de cerca)."""
    caja((x1 - x0, 0.16, vuelo), base=((x0 + x1) / 2, y, vuelo / 2), mat=mat, pat=HORMIGON)
    with detalle(1):
        for yy in (y + 1.0, y + 0.55):
            caja((x1 - x0, 0.04, 0.04), base=((x0 + x1) / 2, yy, vuelo - 0.04), mat=baranda)
        for x in (x0 + 0.03, x1 - 0.03):
            caja((0.05, 1.0, vuelo), base=(x, y + 0.16, vuelo / 2), mat=baranda)


def _moldura(y, vuelo=0.18, alto=0.18, mat="BLANCO"):
    """Imposta: una moldura corrida en la línea de un forjado."""
    caja((L, alto, vuelo), base=(L / 2, y, vuelo / 2), mat=mat, pat=HORMIGON)


def _cornisa(H, vuelo=0.6, alto=0.45, mat="BLANCO"):
    caja((L, alto, vuelo + 0.2), base=(L / 2, H - alto, vuelo / 2 - 0.1), mat=mat, pat=HORMIGON)


# =====================================================================================================
# Mediterráneo (Mónaco): casas de 2 a 6 pisos con balcones, contraventanas, cornisa y teja o azotea
# =====================================================================================================


def mediterraneo(n, techo, balcones):
    Hw = PB + n * PP
    _bloque(Hw, FACHADA)
    _moldura(PB - 0.1, vuelo=0.22, alto=0.22)  # sobre las tiendas
    for k in range(1, n):
        y = PB + k * PP
        if balcones == "corrido" or (balcones == "alterno" and k % 2 == 1):
            _balcon(y - 0.05)
        else:
            _moldura(y - 0.08)
    if techo == "teja":
        _cornisa(Hw, vuelo=0.4, alto=0.35)
        _tejado(Hw)
    else:
        _cornisa(Hw + 0.9, vuelo=0.35, alto=0.3)
        _azotea(Hw)
        _cuarto_cubierta(Hw + 0.25, 4.0, -9.0)
        with detalle(2):
            for x in (1.5, 3.0, 9.0, 10.5):
                cilindro(0.3, 0.5, base=(x, Hw + 0.25, -1.0), mat="GRIS_OSCURO", lados=8)
                cilindro(0.35, 0.45, base=(x, Hw + 0.75, -1.0), mat="PLANTA", lados=8)
    with detalle(1):
        # pilastras en las esquinas
        for x in (0.2, L - 0.2):
            caja((0.4, Hw - PB, 0.12), base=(x, PB, 0.06), mat="BLANCO", pat=HORMIGON)


_MED = [
    (2, "teja", "corrido"), (2, "azotea", "ninguno"), (3, "teja", "alterno"), (3, "azotea", "corrido"),
    (3, "teja", "ninguno"), (4, "teja", "corrido"), (4, "azotea", "alterno"), (4, "teja", "ninguno"),
    (5, "teja", "alterno"), (5, "azotea", "corrido"), (5, "teja", "corrido"), (6, "azotea", "alterno"),
    (6, "teja", "corrido"), (2, "teja", "alterno"), (6, "azotea", "ninguno"),
]
for _i, (_n, _t, _b) in enumerate(_MED, 1):
    pieza("kit", f"ciudad/mediterraneo_{_i:02d}", "modulo", datos=_datos(PB + _n * PP), **G)(
        lambda n=_n, t=_t, b=_b: mediterraneo(n, t, b))


# =====================================================================================================
# Bahía (Singapur): torres de muro cortina (con podio o con corona) y shophouses de soportales
# =====================================================================================================


def torre_bahia(H, forma):
    """Torre de cristal: «podio» (dos plantas de basamento y la torre retranqueada) o «corona» (torre entera y remate)."""
    if forma == "podio":
        hp = PB + PP
        _bloque(hp, FACHADA, mat="BLANCO")
        caja((L, 0.3, D), base=(L / 2, hp, -D / 2), mat="BLANCO", pat=CUBIERTA)
        _bloque(H, MURO_CORTINA, x0=1.0, x1=L - 1.0, z0=-1.5, z1=-D + 1.0, y0=hp)
        with detalle(1):
            caja((L - 2.0, 1.2, 0.08), base=(L / 2, hp + 0.3, -1.4), mat="PLANTA")  # jardinera del podio
            caja((L, 0.35, 2.0), base=(L / 2, PB - 0.3, 1.0), mat="BLANCO")  # marquesina de la entrada
    else:
        _bloque(H, MURO_CORTINA)
        with detalle(1):
            caja((L, 0.35, 2.0), base=(L / 2, PB - 0.3, 1.0), mat="BLANCO")
    # remate: cubierta, un marco de corona y una franja de luz
    x0, x1, z0, z1 = (1.0, L - 1.0, -1.5, -D + 1.0) if forma == "podio" else (0.0, L, 0.0, -D)
    caja((x1 - x0, 0.3, z0 - z1), base=((x0 + x1) / 2, H, (z0 + z1) / 2), mat="BLANCO", pat=CUBIERTA)
    caja((x1 - x0, 2.4, 0.3), base=((x0 + x1) / 2, H, z0 - 0.15), mat="BLANCO")
    caja((x1 - x0, 0.15, 0.1), base=((x0 + x1) / 2, H + 1.0, z0 + 0.02), mat="LUZ", pat="foco")
    y0p = PB + PP if forma == "podio" else 0.0
    with detalle(1):
        for x in (x0 + 0.15, x1 - 0.15):
            caja((0.3, H - y0p, 0.3), base=(x, y0p, z0 + 0.1), mat="BLANCO")
        caja((3.0, 2.0, 3.0), base=((x0 + x1) / 2, H + 0.3, (z0 + z1) / 2), mat="GRIS", pat=HORMIGON)  # máquinas
    with detalle(2):
        caja((x1 - x0, 1.0, 0.6), base=((x0 + x1) / 2, H * 0.55, z0 + 0.3), mat="PLANTA")  # jardín en altura


def shophouse(n):
    """Casa tienda de dos o tres pisos: soportal (five-foot way) en la planta baja, colores vivos y alero de teja."""
    Hw = PB + n * PP
    _bloque(Hw, FACHADA, z0=-1.8)
    # soportal: forjado volado sobre pilares hasta la acera
    caja((L, 0.35, 1.8), base=(L / 2, PB - 0.35, -0.9), mat="ACENTO", pat=HORMIGON)
    for x in (0.25, L / 2, L - 0.25):
        caja((0.4, PB - 0.35, 0.4), base=(x, 0, -0.2), mat="BLANCO")
    caja((L, Hw - PB, 0.15), base=(L / 2, PB, -0.07), mat="ACENTO", pat=FACHADA)  # fachada de los pisos, a la acera
    for k in range(1, n):
        _moldura(PB + k * PP - 0.1)
    # alero de teja inclinado en el frente y cubierta
    cuad((0, Hw, 0.7), (L, Hw, 0.7), (L, Hw + 1.4, -2.0), (0, Hw + 1.4, -2.0), mat="TEJA", pat=HORMIGON)
    caja((L, 0.25, D - 2.0), base=(L / 2, Hw + 0.4, -D / 2 - 1.0), mat="BLANCO", pat=CUBIERTA)
    with detalle(1):
        caja((L, 0.6, 0.12), base=(L / 2, PB - 0.95, 0.02), mat="BLANCO")  # cartel corrido de las tiendas
        for x in (0.1, L - 0.1):
            caja((0.2, Hw - PB + 1.4, 0.3), base=(x, PB, -0.15), mat="BLANCO")  # medianeras


_BAHIA_TORRES = [(18, "podio"), (21, "corona"), (24, "podio"), (27, "corona"), (30, "podio"), (33, "corona"),
                 (36, "podio"), (39, "corona"), (42, "podio"), (45, "corona")]
for _i, (_h, _f) in enumerate(_BAHIA_TORRES, 1):
    pieza("kit", f"ciudad/bahia_{_i:02d}", "modulo", datos=_datos(_h, torre=True), **G)(lambda h=_h, f=_f: torre_bahia(h, f))
for _j, _n in enumerate((1, 2, 2, 3, 3), len(_BAHIA_TORRES) + 1):
    pieza("kit", f"ciudad/bahia_{_j:02d}", "modulo", datos=_datos(PB + _n * PP), **G)(lambda n=_n: shophouse(n))


# =====================================================================================================
# Piedra (Bakú): edificios señoriales de piedra caliza (balaustradas, pilastras, mansardas) y alguna torre de cristal
# =====================================================================================================


def piedra(n, tipo):
    Hw = PB + n * PP
    _bloque(Hw, PIEDRA)
    _moldura(PB - 0.15, vuelo=0.3, alto=0.3, mat="HORMIGON")  # imposta sobre los arcos de la planta baja
    for k in range(1, n):
        y = PB + k * PP
        if tipo == "balaustrada" and k in (1, n - 1):
            _balcon(y - 0.05, vuelo=0.7, mat="HORMIGON", baranda="HORMIGON")
        else:
            _moldura(y - 0.1, mat="HORMIGON")
    if tipo == "mansarda":
        _cornisa(Hw, vuelo=0.55, alto=0.5, mat="HORMIGON")
        yr = Hw + 3.0
        cuad((0, Hw, 0.3), (L, Hw, 0.3), (L, yr, -1.8), (0, yr, -1.8), mat="GRIS_OSCURO", pat=HORMIGON)
        caja((L, 0.25, D - 1.8), base=(L / 2, yr, -D / 2 - 0.9), mat="GRIS_OSCURO", pat=CUBIERTA)
        caja((L, yr - Hw, 0.2), base=(L / 2, Hw, -D + 0.1), mat="GRIS_OSCURO")
        with detalle(1):
            for x in (2.5, 6.0, 9.5):  # buhardillas
                caja((1.4, 1.7, 1.2), base=(x, Hw + 0.9, -0.9), mat="ACENTO", pat=HORMIGON)
                caja((1.6, 0.2, 1.4), base=(x, Hw + 2.6, -0.9), mat="GRIS_OSCURO")
    else:
        _cornisa(Hw + 1.0, vuelo=0.6, alto=0.55, mat="HORMIGON")
        _azotea(Hw, pretil=1.0, mat_pretil="ACENTO", pat_pretil=PIEDRA)
        _cuarto_cubierta(Hw + 0.25, 3.5, -9.5)
    with detalle(1):
        # pilastras de piedra en las esquinas y, en las «pilastras», también en el centro
        xs = (0.3, L / 2, L - 0.3) if tipo == "pilastras" else (0.3, L - 0.3)
        for x in xs:
            caja((0.6, Hw - PB, 0.22), base=(x, PB, 0.11), mat="HORMIGON", pat=HORMIGON)


def torre_cristal(H):
    """Torre moderna de cristal de los bulevares de Bakú: muro cortina con aristas y remate inclinado."""
    _bloque(H, MURO_CORTINA)
    caja((L, 0.3, D), base=(L / 2, H, -D / 2), mat="BLANCO", pat=CUBIERTA)
    cuad((0, H + 0.3, 0.1), (L, H + 0.3, 0.1), (L, H + 4.0, -D / 2), (0, H + 4.0, -D / 2), mat="CRISTAL", pat="cristal")
    with detalle(1):
        for x in (0.15, L - 0.15):
            caja((0.3, H, 0.3), base=(x, 0, 0.1), mat="METAL")
        caja((L, 0.35, 2.4), base=(L / 2, PB - 0.3, 1.2), mat="METAL")  # marquesina


_PIEDRA = [(2, "balaustrada"), (2, "mansarda"), (2, "pilastras"), (3, "balaustrada"), (3, "mansarda"), (3, "pilastras"),
           (4, "balaustrada"), (4, "mansarda"), (4, "pilastras"), (5, "balaustrada"), (5, "mansarda"), (5, "pilastras")]
for _i, (_n, _t) in enumerate(_PIEDRA, 1):
    pieza("kit", f"ciudad/piedra_{_i:02d}", "modulo", datos=_datos(PB + _n * PP), **G)(lambda n=_n, t=_t: piedra(n, t))
for _j, _h in enumerate((20, 28, 36), len(_PIEDRA) + 1):
    pieza("kit", f"ciudad/piedra_{_j:02d}", "modulo", datos=_datos(_h, torre=True), **G)(lambda h=_h: torre_cristal(h))


# =====================================================================================================
# Neones (Las Vegas): hoteles casino con marquesina y carteles, y aparcamientos en altura
# =====================================================================================================


def hotel_casino(H, forma):
    """Casino de 10 m (marquesina de luces y cartel corrido) con la torre del hotel encima: «recta» o «escalonada»."""
    hp = 10.0
    _bloque(hp, NEONES)
    caja((L, 0.3, D), base=(L / 2, hp, -D / 2), mat="BLANCO", pat=CUBIERTA)
    # marquesina volada sobre la acera, con la luz debajo, y el cartel del casino encima
    caja((L, 0.6, 3.0), base=(L / 2, 4.6, 1.5), mat="BLANCO")
    caja((L - 0.4, 0.05, 2.8), base=(L / 2, 4.55, 1.5), mat="LUZ", pat="foco")
    caja((L - 1.0, 2.6, 0.2), base=(L / 2, 5.6, 0.1), mat="RÓTULO_1", pat="rotulo")
    if forma == "escalonada":
        ym = hp + (H - hp) * 0.55
        _bloque(ym, NEONES, x0=0.8, x1=L - 0.8, z0=-2.0, z1=-D + 0.5, y0=hp)
        caja((L - 1.6, 0.3, D - 2.5), base=(L / 2, ym, -D / 2 - 0.75), mat="BLANCO", pat=CUBIERTA)
        _bloque(H, NEONES, x0=2.0, x1=L - 2.0, z0=-3.5, z1=-D + 1.0, y0=ym)
        tx0, tx1, tz0, tz1 = 2.0, L - 2.0, -3.5, -D + 1.0
    else:
        _bloque(H, NEONES, x0=0.8, x1=L - 0.8, z0=-2.5, z1=-D + 0.5, y0=hp)
        tx0, tx1, tz0, tz1 = 0.8, L - 0.8, -2.5, -D + 0.5
    caja((tx1 - tx0, 0.3, tz0 - tz1), base=((tx0 + tx1) / 2, H, (tz0 + tz1) / 2), mat="BLANCO", pat=CUBIERTA)
    # corona de luz y cartel vertical en una esquina de la torre
    caja((tx1 - tx0, 1.2, 0.25), base=((tx0 + tx1) / 2, H - 1.2, tz0 + 0.12), mat="LUZ", pat="foco")
    caja((1.6, min(14.0, (H - hp) * 0.6), 0.3), base=(tx0 + 0.8, hp + 2.0, tz0 + 0.5), mat="RÓTULO_2", pat="rotulo")
    with detalle(1):
        for x in (0.15, L - 0.15):
            caja((0.3, hp, 0.3), base=(x, 0, 0.1), mat="METAL")
        caja((3.0, 2.2, 3.0), base=((tx0 + tx1) / 2, H + 0.3, (tz0 + tz1) / 2), mat="GRIS", pat=HORMIGON)
    with detalle(2):
        for x in (1.0, L - 1.0):  # palmeras en macetero junto a la entrada
            cilindro(0.4, 0.6, base=(x, 0, 2.6), mat="GRIS_OSCURO", lados=8)
            cilindro(0.12, 3.6, base=(x, 0.6, 2.6), mat="MADERA", lados=6)
            caja((2.0, 0.25, 2.0), base=(x, 4.2, 2.6), mat="PLANTA")


def aparcamiento(H):
    """Aparcamiento en altura: forjados cada 3 m con las plantas abiertas en penumbra y una rampa en el lateral."""
    _bloque(H, HORMIGON, z0=-0.6, mat="NEGRO")
    n = int(H / 3.0)
    for k in range(n + 1):
        caja((L, 0.9, 0.7), base=(L / 2, k * 3.0, -0.35), mat="ACENTO", pat=HORMIGON)
    caja((L, 0.3, D), base=(L / 2, H, -D / 2), mat="BLANCO", pat=CUBIERTA)
    caja((L - 1.0, 1.2, 0.25), base=(L / 2, H + 0.3, -0.5), mat="RÓTULO_1", pat="rotulo")
    with detalle(1):
        for x in (0.2, L - 0.2):
            caja((0.4, H, 0.4), base=(x, 0, -0.3), mat="ACENTO", pat=HORMIGON)
        for k in range(n):
            viga((0.5, k * 3.0 + 0.9, -1.2), (L - 0.5, k * 3.0 + 3.0, -1.2), grosor=0.15, mat="GRIS")


_NEON = [(18, "recta"), (22, "escalonada"), (26, "recta"), (30, "escalonada"), (34, "recta"), (38, "escalonada"),
         (42, "recta"), (46, "escalonada"), (50, "recta"), (54, "escalonada"), (24, "escalonada"), (32, "recta")]
for _i, (_h, _f) in enumerate(_NEON, 1):
    pieza("kit", f"ciudad/neones_{_i:02d}", "modulo", datos=_datos(_h, torre=True), **G)(lambda h=_h, f=_f: hotel_casino(h, f))
for _j, _h in enumerate((18, 21, 24), len(_NEON) + 1):
    pieza("kit", f"ciudad/neones_{_j:02d}", "modulo", datos=_datos(_h, torre=True), **G)(lambda h=_h: aparcamiento(h))


# =====================================================================================================
# Siluetas de las manzanas lejanas (3b): volúmenes muy ligeros, sin detalle, que el juego escala al ancho, alto y fondo
# de cada manzana (como los cubos de siempre) y pinta con el mismo sombreador. Van en una caja de 20 × 20 × 20 m centrada
# en x y z, con el suelo en y = 0 (el juego la normaliza a 1 × 1 × 1). «alta»: solo para manzanas de más de 25 m.
# =====================================================================================================
R = 20.0


def _vol(x0, x1, z0, z1, y0, y1, mat="ACENTO"):
    """Volumen de la silueta en coordenadas de 0 a 1 (fracciones de la caja de referencia)."""
    caja(((x1 - x0) * R, (y1 - y0) * R, (z1 - z0) * R), base=((x0 + x1) / 2 * R - R / 2, y0 * R, (z0 + z1) / 2 * R - R / 2), mat=mat)


def _lejana(forma):
    if forma == "atico":  # bloque con el último piso retranqueado
        _vol(0, 1, 0, 1, 0, 0.88)
        _vol(0.12, 0.88, 0.08, 0.8, 0.88, 1)
    elif forma == "ele":  # dos alas de distinta altura
        _vol(0, 0.62, 0, 1, 0, 1)
        _vol(0.62, 1, 0.35, 1, 0, 0.72)
    elif forma == "torreon":  # bloque con un torreón en la esquina
        _vol(0, 1, 0, 1, 0, 0.84)
        _vol(0.7, 0.98, 0.04, 0.32, 0.84, 1)
    elif forma == "podio":  # podio ancho y torre retranqueada
        _vol(0, 1, 0, 1, 0, 0.3)
        _vol(0.15, 0.85, 0.15, 0.85, 0.3, 1)
    elif forma == "escalonada":  # torre en tres escalones
        _vol(0, 1, 0, 1, 0, 0.5)
        _vol(0.1, 0.9, 0.1, 0.9, 0.5, 0.8)
        _vol(0.22, 0.78, 0.22, 0.78, 0.8, 1)
    elif forma == "corona":  # torre entera con un remate más estrecho
        _vol(0, 1, 0, 1, 0, 0.93)
        _vol(0.2, 0.8, 0.2, 0.8, 0.93, 1)
    elif forma == "lamina":  # torre-lámina sobre un basamento bajo
        _vol(0, 1, 0, 1, 0, 0.2)
        _vol(0.05, 0.95, 0.3, 0.7, 0.2, 1)
    elif forma == "mansarda":  # bloque con el piso de la mansarda algo más estrecho
        _vol(0, 1, 0, 1, 0, 0.86)
        _vol(0.04, 0.96, 0.06, 0.94, 0.86, 1, mat="GRIS_OSCURO")


_LEJANAS = {
    "mediterraneo": [("atico", False), ("ele", False), ("torreon", False), ("corona", True)],
    "bahia": [("podio", True), ("escalonada", True), ("corona", True), ("ele", False)],
    "piedra": [("mansarda", False), ("ele", False), ("torreon", False), ("lamina", True)],
    "neones": [("podio", True), ("escalonada", True), ("lamina", True), ("ele", False)],
}
for _est, _fs in _LEJANAS.items():
    for _i, (_f, _alta) in enumerate(_fs, 1):
        _d = {"L": R, "D": R, "H": R, "forma": _f}
        if _alta:
            _d["alta"] = 1
        pieza("kit", f"ciudad/lejana_{_est}_{_i}", "modulo", datos=_d)(lambda f=_f: _lejana(f))
