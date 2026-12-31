#!/bin/bash
# Comprobaciones que tienen que pasar antes de una PR. Las usan el hook de parada y GitHub Actions.
# Los bancos de carreras (npm test) tardan unos minutos y se quedan para la PR.
cd "$(dirname "$0")/.." || exit 1
[ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null || exit 1
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
lanza() { local n=$1; shift; "$@" >"$dir/$n" 2>&1 & echo "$n $!" >>"$dir/procesos"; }
lanza tipos npm run -s check
lanza tests-rapidos npm run -s test:rapido
lanza herramientas node --import tsx --test tests/produccion.test.mjs tests/entorno-circuitos.test.mjs tests/reconstruccion.test.ts tests/geometria-visual.test.ts
# Las herramientas de circuitos usan paquetes de Python que no hacen falta para el juego.
# En Windows, python3 suele ser el acceso directo a la tienda.
py=${PYTHON:-python3}; "$py" -c "" 2>/dev/null || py=python
if "$py" -c "import numpy,scipy,shapely,PIL" 2>/dev/null; then
  lanza capas "$py" -X utf8 -B tests/capas_test.py
  lanza barreras "$py" -X utf8 -B tests/barreras_test.py
  "$py" -c "import rasterio,pyproj,laspy,lazrs" 2>/dev/null && lanza dtm "$py" -X utf8 -B tests/dtm_test.py
else
  echo "Sin los paquetes de scripts/reconstruccion/requirements-circuitos.txt: se omiten los tests de Python"
fi
# Los 31 circuitos en 3D, en busca de fallos de dibujo que no dan error (medio minuto).
if [ -n "$CIRCUITO_NAVEGADOR" ] || command -v google-chrome >/dev/null || node -e 'import("./scripts/reconstruccion/navegador.mjs").then(m=>process.exit(m.hayNavegador()?0:1))'; then
  lanza circuitos node scripts/reconstruccion/control.mjs todos
else
  echo "Sin Chromium ni Chrome: se omite el control de los circuitos en 3D"
fi
mal=""
while read -r n pid; do
  if wait "$pid"; then echo "bien  $n"; else mal="$mal $n"; echo "MAL   $n"; grep -E "error TS|^not ok|Error|FAIL|NUEVO" "$dir/$n" | head -20; fi
done <"$dir/procesos"
[ -z "$mal" ] || { echo "Fallan:$mal"; exit 1; }
