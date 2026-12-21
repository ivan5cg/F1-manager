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
}
ESRI = ("Esri World Imagery", "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}")
nombre = sys.argv[1]
datos = json.loads(Path(f"data/tramos/{nombre}.json").read_text(encoding="utf-8-sig"))
x, y, nx, ny, z = datos["teselas"]
fuente, plantilla = FUENTES.get(datos["id"], ESRI)
base = Path("comparativas-locales") / nombre
base.mkdir(parents=True, exist_ok=True)
ruta = base / "foto.png"
if len(sys.argv) == 2:
    def cargar(par):
        i, j = par
        url = plantilla.format(z=z, x=x+i, y=y+j)
        with urlopen(url, timeout=25) as r:
            tile = Image.open(io.BytesIO(r.read())).convert("RGB")
        if tile.size != (256,256):
            raise ValueError(url)
        return tile, (256*i, 256*j)
    foto = Image.new("RGB",(256*nx,256*ny))
    with ThreadPoolExecutor(4) as pool:
        for tile, punto in pool.map(cargar, [(i,j) for i in range(nx) for j in range(ny)]):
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
