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
if python3 -c "import numpy,scipy,shapely,PIL" 2>/dev/null; then
  lanza capas python3 -B tests/capas_test.py
  lanza barreras python3 -B tests/barreras_test.py
else
  echo "Sin los paquetes de scripts/reconstruccion/requirements-circuitos.txt: se omiten los tests de Python"
fi
mal=""
while read -r n pid; do
  if wait "$pid"; then echo "bien  $n"; else mal="$mal $n"; echo "MAL   $n"; grep -E "error TS|^not ok|Error|FAIL" "$dir/$n" | head -20; fi
done <"$dir/procesos"
[ -z "$mal" ] || { echo "Fallan:$mal"; exit 1; }
