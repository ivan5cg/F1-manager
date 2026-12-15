#!/usr/bin/env python3
"""Viento dominante de cada circuito en la fecha de su carrera: de dónde suelen venir los frentes y los chubascos.

  python3 scripts/viento_dominante.py        # lo escribe en el clima de data/circuitos/<id>.json

Es el flujo en altura (700-500 hPa) que mueve los sistemas, en grados como la rosa de los vientos (270 = del oeste), con
su dispersión de un día a otro (los frentes, organizados por la circulación general, se desvían la mitad; ver
steeringDir en src/sim/weather.ts). Estimaciones climatológicas del juego:
- Latitudes medias (Europa, Norteamérica, Japón, China, Melbourne): oestes, de suroeste a noroeste según el lugar.
- Golfo Pérsico y mar Rojo: noroeste (el shamal y los oestes subtropicales); Portimão en verano, nortada.
- Interlagos en noviembre: los frentes fríos entran del suroeste.
- Ciudad de México, Miami, Sepang y Singapur: flujo débil y cambiante (dispersión grande).
"""
import json, os, re, sys

VIENTO = {
    "austin": (255, 45), "bahrein": (305, 40), "baku": (290, 45), "barcelona": (250, 50), "estambul": (295, 45),
    "fuji": (250, 50), "hungaroring": (285, 45), "imola": (255, 50), "interlagos": (235, 55), "jeddah": (300, 50),
    "lasvegas": (250, 45), "lusail": (310, 40), "madrid": (245, 50), "melbourne": (250, 40), "mexico": (270, 70),
    "miami": (250, 70), "monaco": (255, 50), "montreal": (255, 40), "monza": (255, 45), "mugello": (255, 50),
    "nurburgring": (250, 40), "portimao": (320, 45), "sepang": (250, 80), "shanghai": (270, 35), "silverstone": (250, 40),
    "singapur": (250, 80), "spa": (245, 40), "spielberg": (285, 45), "suzuka": (265, 35), "yasmarina": (295, 45),
    "zandvoort": (245, 40),
}

def main():
    carpeta = os.path.join(os.path.dirname(__file__), "..", "data", "circuitos")
    for cid, (dom, disp) in VIENTO.items():
        path = os.path.join(carpeta, cid + ".json")
        txt = open(path, encoding="utf8").read()
        # sin reformatear el fichero: se reescribe solo el final del clima
        txt = re.sub(r',\s*"vientoDominante":\s*[0-9.]+,\s*"vientoDispersion":\s*[0-9.]+', "", txt)
        # con el mismo espaciado que el resto del fichero
        m = re.search(r'"tardeConvectiva":(\s*)[0-9.]+', txt)
        if not m: sys.exit(f"{cid}: no encuentro tardeConvectiva en el clima")
        sp, sep = m.group(1), ", " if m.group(1) else ","
        nuevo = txt[:m.end()] + f'{sep}"vientoDominante":{sp}{dom}{sep}"vientoDispersion":{sp}{disp}' + txt[m.end():]
        open(path, "w", encoding="utf8").write(nuevo)
    print(f"{len(VIENTO)} circuitos")

if __name__ == "__main__":
    main()
