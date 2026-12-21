"""Descarga la referencia local o inspecciona cortes luminosos del mosaico."""
from pathlib import Path
import sys, json, io, re
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
from PIL import Image

if len(sys.argv)<2 or not re.fullmatch("[a-z0-9-]+",sys.argv[1]):
    raise SystemExit("Uso: python scripts/reconstruccion/foto.py tramo [x|y cortes...]")
nombre = sys.argv[1]
datos = json.loads(Path(f"data/tramos/{nombre}.json").read_text(encoding="utf-8-sig"))
x, y, nx, ny, z = datos["teselas"]
base = Path("comparativas-locales") / nombre
base.mkdir(parents=True, exist_ok=True)
ruta = base / "foto.png"
if len(sys.argv) == 2:
    def cargar(par):
        i, j = par
        url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y+j}/{x+i}"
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
    print(ruta, "Esri World Imagery", foto.size)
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
