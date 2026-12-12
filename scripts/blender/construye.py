"""Construye las piezas 3D con Blender sin ventana y actualiza los manifiestos y el catálogo.

    pip install -r scripts/blender/requirements.txt
    python3 scripts/blender/construye.py                 # todas las piezas
    python3 scripts/blender/construye.py --solo paddock/interiores
    python3 scripts/blender/construye.py --sin-muestras  # más rápido, sin imágenes
    python3 scripts/blender/construye.py --ao            # hornea las sombras de contacto (más lento)

Escribe:
  public/assets/<grupo>/<clave>.glb (y _lo.glb)   las piezas (Draco con gltf-transform, por npx)
  public/assets/<grupo>/manifest.json             lo que el juego puede cargar
  docs/blender/<grupo>/<clave>.webp               imagen de muestra de cada pieza
  docs/blender/catalogo.html                      catálogo de todas las piezas

La versión de cada pieza sube sola cuando cambia su .glb. Ver CONTRATO-RECURSOS.md.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import kit  # noqa: E402

# módulos con piezas (cada uno las declara con @kit.pieza al importarse)
import gradas  # noqa: E402,F401
import boxes  # noqa: E402,F401
import muebles  # noqa: E402,F401
import interiores  # noqa: E402,F401
import exterior  # noqa: E402,F401
import escenas  # noqa: E402,F401
import ciudad  # noqa: E402,F401
import pista  # noqa: E402,F401
import especiales  # noqa: E402,F401
import hitos  # noqa: E402,F401

NOTA = {
    "kit": "Piezas de Blender para los circuitos (PLAN-BLENDER.md). Generado por scripts/blender/construye.py: no editar a mano.",
    "paddock": "Piezas de Blender para el paddock (PLAN-BLENDER.md, bloques P1-P4). Generado por scripts/blender/construye.py: no editar a mano. Contrato en CONTRATO-RECURSOS.md.",
}


def _hash(ruta):
    with open(ruta, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()[:12]


def carga_manifiesto(grupo):
    ruta = os.path.join(kit.ASSETS[grupo], "manifest.json")
    if os.path.exists(ruta):
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    return {"version": 1, "nota": NOTA[grupo], "piezas": {}}


def guarda_manifiesto(grupo, man):
    os.makedirs(kit.ASSETS[grupo], exist_ok=True)
    man["nota"] = NOTA[grupo]
    man["piezas"] = dict(sorted(man["piezas"].items()))
    with open(os.path.join(kit.ASSETS[grupo], "manifest.json"), "w", encoding="utf-8") as f:
        f.write(_json_compacto(man) + "\n")


def _json_compacto(o, nivel=0):
    """JSON legible: un objeto por línea en el primer nivel de piezas y las listas en una sola línea."""
    sangria = " " * nivel
    if isinstance(o, dict):
        if nivel >= 2 or not o:
            return json.dumps(o, ensure_ascii=False, separators=(", ", ": "))
        items = [f'{sangria} {json.dumps(k, ensure_ascii=False)}: {_json_compacto(v, nivel + 1)}' for k, v in o.items()]
        return "{\n" + ",\n".join(items) + "\n" + sangria + "}"
    return json.dumps(o, ensure_ascii=False, separators=(", ", ": "))


def catalogo(mans):
    filas = []
    for grupo, man in mans.items():
        for clave, e in man["piezas"].items():
            img = f"{grupo}/{clave}.webp"
            tiene = os.path.exists(os.path.join(kit.DOCS, img))
            anclas = ", ".join(e.get("anclas", [])) or "—"
            imagen = f'<img src="{html.escape(img)}" alt="" loading="lazy">' if tiene else ""
            prov = " <span class=prov>provisional</span>" if e.get("provisional") else ""
            tris = f"{e['tris']}" + (f" / {e['tris_lo']}" if "tris_lo" in e else "")
            tam = " × ".join(f"{v:g}" for v in e["tam"])
            nav = " · NAV" if e.get("nav") else ""
            filas.append(
                f"<tr><td>{imagen}</td>"
                f"<td><b>{html.escape(grupo)}/{html.escape(clave)}</b>{prov}"
                f"<div class=dim>{html.escape(e['tipo'])} · v{e.get('version', 1)}</div></td>"
                f"<td class=num>{tam} m</td><td class=num>{tris} tris</td><td class=num>{e['kb']:g} KB</td>"
                f"<td class=small>{html.escape(anclas)}{nav}</td></tr>"
            )
    doc = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Catálogo de piezas 3D</title>
<style>
:root{{--bg:#f4f5f7;--fg:#1d2026;--dim:#6b717c;--line:#d9dce1;--card:#fff;--acc:#c0392b}}
@media (prefers-color-scheme:dark){{:root{{--bg:#1b1e23;--fg:#e8eaed;--dim:#9aa0aa;--line:#33373e;--card:#23272d;--acc:#e0675b}}}}
body{{margin:0;padding:16px;background:var(--bg);color:var(--fg);font:14px/1.4 system-ui,sans-serif}}
h1{{font-size:20px;margin:0 0 4px}} p{{color:var(--dim);margin:0 0 14px}}
.wrap{{overflow-x:auto}} table{{border-collapse:collapse;width:100%;background:var(--card)}}
td{{border-bottom:1px solid var(--line);padding:6px 8px;vertical-align:middle}}
img{{width:192px;height:120px;object-fit:cover;border-radius:4px;display:block}}
.num{{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}} .dim{{color:var(--dim);font-size:12px}}
.small{{font-size:12px;color:var(--dim);max-width:360px}} .prov{{font-size:11px;color:var(--acc);border:1px solid var(--acc);border-radius:3px;padding:0 4px;margin-left:4px}}
</style></head><body>
<h1>Catálogo de piezas 3D</h1>
<p>Generado por <code>scripts/blender/construye.py</code> el {time.strftime('%d-%m-%Y')}. Contrato en <code>CONTRATO-RECURSOS.md</code>.</p>
<div class="wrap"><table>{''.join(filas)}</table></div>
</body></html>
"""
    os.makedirs(kit.DOCS, exist_ok=True)
    with open(os.path.join(kit.DOCS, "catalogo.html"), "w", encoding="utf-8") as f:
        f.write(doc)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--solo", default="", help="prefijo grupo/clave (p. ej. paddock/interiores)")
    ap.add_argument("--sin-muestras", action="store_true")
    ap.add_argument("--ao", action="store_true", help="hornear sombras de contacto en todas las piezas")
    # Con Blender instalado: blender -b --python scripts/blender/construye.py -- --solo …
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    a = ap.parse_args(argv)

    mans = {g: carga_manifiesto(g) for g in kit.ASSETS}
    hechas = 0
    t0 = time.time()
    for grupo, clave, tipo, fn, op in kit.PIEZAS:
        if not f"{grupo}/{clave}".startswith(a.solo):
            continue
        t = time.time()
        kit.nueva_escena()
        fn()
        if a.ao or op.get("ao"):
            kit.hornea_ao()
        e = kit.exportar(grupo, clave, tipo, lo=op.get("lo", False), provisional=op.get("provisional", False),
                         enterrado=op.get("enterrado", 0.0), nota=op.get("nota", ""),
                         origen=op.get("origen", ""), datos=op.get("datos"))
        ruta = e.pop("_ruta")
        h = _hash(ruta)
        viejo = mans[grupo]["piezas"].get(clave, {})
        e["version"] = viejo.get("version", 0) + (0 if viejo.get("hash") == h else 1)
        e["hash"] = h
        if not a.sin_muestras:
            kit.muestra(e, grupo, clave)
        mans[grupo]["piezas"][clave] = e
        hechas += 1
        print(f"  {grupo}/{clave}: {e['tris']} tris, {e['kb']} KB, v{e['version']} ({time.time() - t:.1f} s)")
    # quitar del manifiesto las piezas que ya no existen en el código
    declaradas = {(g, c) for g, c, *_ in kit.PIEZAS}
    for g, man in mans.items():
        for c in list(man["piezas"]):
            if (g, c) not in declaradas:
                del man["piezas"][c]
        guarda_manifiesto(g, man)
    catalogo(mans)
    print(f"{hechas} piezas en {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
