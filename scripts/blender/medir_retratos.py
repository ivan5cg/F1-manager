"""Mide los retratos del juego en local. Desde la raíz, con mediapipe 0.10.21 y Pillow:
python scripts/blender/medir_retratos.py

Solo se guardan las medidas en píxeles de la ficha (lado de 768), sin las fotos ni el detector.
"""
import json
from pathlib import Path

import mediapipe as mp
import numpy as np
from PIL import Image


def medir(p):
    def centro(i, j):
        return (p[i] + p[j]) / 2

    def ancho(i, j):
        return p[j, 0] - p[i, 0]

    return [
        *p[468], *p[473], *p[2], *centro(13, 14), *p[152],
        ancho(98, 327), ancho(61, 291), ancho(234, 454), ancho(172, 397), ancho(149, 378),
        centro(145, 374)[1] - centro(159, 386)[1],
    ]


def generar():
    base = Path("public/assets/paddock")
    archivos = [f for f in (base / "rostros").glob("*.webp") if not f.stem.endswith("-distancia")]
    archivos.extend(base / f"{nombre}.webp" for nombre in ("alonso", "hamilton", "max"))
    filas = []
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True) as detector:
        for foto in sorted(archivos, key=lambda f: f.stem):
            with Image.open(foto) as imagen:
                resultado = detector.process(np.asarray(imagen.convert("RGB")))
            if not resultado.multi_face_landmarks:
                raise ValueError(f"No se pudo medir {foto}")
            puntos = np.array([(a.x, a.y) for a in resultado.multi_face_landmarks[0].landmark]) * 768
            medidas = [round(float(x)) for x in medir(puntos)]
            filas.append(f'  "{foto.stem}": {json.dumps(medidas)}')
    Path("src/paddock/medidasRetratos.json").write_text(
        "{\n" + ",\n".join(filas) + "\n}\n", encoding="utf-8", newline="\n"
    )


if __name__ == "__main__":
    generar()
