#!/bin/bash
# En las sesiones en la nube, Claude no da por terminado un cambio de código que no pase scripts/check.sh.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2
# Nada que comprobar si el código es el de main o el de la última vez que pasó.
huella=$( (git rev-parse HEAD:src HEAD:scripts HEAD:tests HEAD:data HEAD:package.json; git status --porcelain -- src scripts tests data package.json; git diff HEAD -- src scripts tests data package.json) 2>/dev/null | sha1sum | cut -c1-40)
visto=/tmp/check-visto
if git diff --quiet origin/main -- src scripts tests data package.json 2>/dev/null && [ -z "$(git status --porcelain -- src scripts tests data package.json)" ]; then exit 0; fi
[ "$(cat $visto 2>/dev/null)" = "$huella" ] && exit 0
if bash scripts/check.sh >/tmp/check.log 2>&1 </dev/null; then echo "$huella" >$visto; rm -f /tmp/check.tries; exit 0; fi
# Tras tres intentos se deja parar, para no dejar la sesión dando vueltas.
echo x >>/tmp/check.tries
if [ "$(wc -l </tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh sigue fallando tras tres intentos"}'
  exit 0
fi
echo "scripts/check.sh falla:" >&2
tail -n 60 /tmp/check.log | tail -c 6000 >&2
echo "Si la comprobación está mal o no tienes algo que hace falta, dilo en vez de rodearlo." >&2
echo "Fallan las comprobaciones"
exit 2
