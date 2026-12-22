"""Descarga la referencia local o inspecciona cortes luminosos del mosaico."""
from pathlib import Path
import sys, json, io, re
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
from PIL import Image

if len(sys.argv)<2 or not re.fullmatch("[a-z0-9-]+",sys.argv[1]):
    raise SystemExit("Uso: python scripts/reconstruccion/foto.py tramo [x|y cortes...]")
# Fuentes oficiales abiertas por circuito. El resto usa Esri World Imagery.
FUENTES = {
    "zandvoort": ("PDOK Luchtfoto 2026 (Países Bajos)", "https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/2026_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg"),
    # Servicio sin teselas: se pide por recuadro, {caja} en EPSG:3857.
    "spa": ("SPW Ortofotos 2026, primavera (Valonia)", "https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_2026_PRINTEMPS/MapServer/export?bbox={caja}&bboxSR=3857&imageSR=3857&size={ancho},{alto}&format=jpg&f=image"),
}
MUNDO = 20037508.342789244
ESRI = ("Esri World Imagery", "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}")
nombre = sys.argv[1]
datos = json.loads(Path(f"data/tramos/{nombre}.json").read_text(encoding="utf-8-sig"))
x, y, nx, ny, z = datos["teselas"]
fuente, plantilla = FUENTES.get(datos["id"], ESRI)
base = Path("comparativas-locales") / nombre
base.mkdir(parents=True, exist_ok=True)
ruta = base / "foto.png"
if len(sys.argv) == 2:
    # Los servicios por recuadro van en bloques de 4 teselas para no saturarlos.
    paso = 4 if "{caja}" in plantilla else 1
    lado = 2*MUNDO/2**z
    def cargar(par):
        i, j = par
        a, b = min(paso,nx-i), min(paso,ny-j)
        caja = (lado*(x+i)-MUNDO, MUNDO-lado*(y+j+b), lado*(x+i+a)-MUNDO, MUNDO-lado*(y+j))
        url = plantilla.format(z=z, x=x+i, y=y+j, caja=",".join("%.4f"%v for v in caja), ancho=256*a, alto=256*b)
        with urlopen(url, timeout=60) as r:
            tile = Image.open(io.BytesIO(r.read())).convert("RGB")
        if tile.size != (256*a,256*b):
            raise ValueError(url)
        return tile, (256*i, 256*j)
    foto = Image.new("RGB",(256*nx,256*ny))
    with ThreadPoolExecutor(4) as pool:
        for tile, punto in pool.map(cargar, [(i,j) for i in range(0,nx,paso) for j in range(0,ny,paso)]):
            foto.paste(tile,punto)
    foto.save(ruta)
    print(ruta, fuente, foto.size)
else:
    if sys.argv[2] not in ("x","y") or len(sys.argv)<4:
        raise SystemExit("Indica el eje y al menos un corte")
    foto = Image.open(ruta).convert("L")
    if sys.argv[2]=="x":
        foto = foto.transpose(Image.Transpose.TRANSPOSE)
    for fila in map(int,sys.argv[3:]):
        inicio = None
        bandas = []
        for i in range(foto.width+1):
            if i<foto.width and foto.getpixel((i,fila))>=170:
                if inicio is None:
                    inicio = i
            elif inicio is not None:
                bandas.append((inicio,i-1))
                inicio = None
        print(fila, bandas)
