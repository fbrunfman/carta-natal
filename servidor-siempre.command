#!/bin/bash
# Deja el servidor de Carta natal prendido siempre: arranca solo al iniciar sesión en la Mac y, si se cae, vuelve.
# Es para usar la app como web app (en el Dock) o en una pestaña, en http://127.0.0.1:8765, sin abrir nada antes.
#   Prenderlo (una sola vez, y de nuevo si cambia el motor, los .py):   bash servidor-siempre.command
#   Sacarlo:                                                            bash servidor-siempre.command apagar
cd "$(dirname "$0")" || exit 1

ID="local.cartanatal.servidor"
PLIST="$HOME/Library/LaunchAgents/$ID.plist"
DATA="$HOME/Library/Application Support/Carta natal"
PY="$DATA/venv/bin/python"
LOG="$DATA/servidor-siempre.log"
PORT=8765
DOM="gui/$(id -u)"

pausa() { [ -t 0 ] && { echo; read -n 1 -s -r -p "Presioná una tecla para cerrar."; echo; }; }
fallo() { echo; echo "$1"; pausa; exit 1; }
vivo() { curl -s --max-time 1 "http://127.0.0.1:$PORT/api/ping" 2>/dev/null | grep -q '"carta-natal"'; }
sacar() { launchctl bootout "$DOM/$ID" >/dev/null 2>&1; }

if [ "$1" = "apagar" ]; then
  sacar
  rm -f "$PLIST"
  echo "Listo: el servidor ya no queda prendido. Carta natal.app e iniciar.command siguen andando como siempre."
  pausa; exit 0
fi

# 1. Python: el mismo entorno de Carta natal.app; si no está, se prepara
command -v python3 >/dev/null 2>&1 || [ -x "$PY" ] || fallo "No encuentro Python 3. Instalalo con:  xcode-select --install"
if ! "$PY" -c "import swisseph, tzdata" >/dev/null 2>&1; then
  echo "Preparando Python (la primera vez tarda uno o dos minutos)..."
  mkdir -p "$DATA"
  { python3 -m venv "$DATA/venv" && "$PY" -m pip install -q -r requirements.txt; } || fallo "No se pudo preparar Python."
fi

# 2. Si hay otro servidor de Carta natal en el puerto (el de la app o el de iniciar.command), se cierra: lo reemplaza este
sacar
if vivo; then
  lsof -nP -tiTCP:$PORT -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null
  for _ in $(seq 1 20); do vivo || break; sleep 0.25; done
fi
lsof -nP -tiTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1 && fallo "El puerto $PORT lo está usando otro programa."

prender() {   # prender CARPETA
  mkdir -p "$(dirname "$PLIST")" "$DATA"
  : > "$LOG"
  "$PY" - "$PLIST" "$ID" "$PY" "$1/app.py" "$PORT" "$LOG" <<'PYEOF' || return 1
import plistlib, sys
out, label, py, app, port, log = sys.argv[1:]
with open(out, "wb") as f:
    plistlib.dump({"Label": label, "ProgramArguments": [py, app, "--port", port], "RunAtLoad": True, "KeepAlive": True,
                   "ThrottleInterval": 10, "StandardOutPath": log, "StandardErrorPath": log}, f)
PYEOF
  launchctl bootstrap "$DOM" "$PLIST" || return 1
  for _ in $(seq 1 "$2"); do vivo && return 0; sleep 0.5; done
  return 1
}

# 3. Prenderlo desde esta carpeta. Si macOS no deja que algo de fondo lea Documentos, corre desde una copia
echo "Prendiendo el servidor. Si macOS pregunta si Python puede usar la carpeta Documentos, elegí «Permitir»."
if prender "$(pwd)" 80; then
  echo; echo "Listo: queda prendido en http://127.0.0.1:$PORT, también después de reiniciar la Mac."
else
  sacar; sleep 1
  COPIA="$DATA/servicio"
  rm -rf "$COPIA"
  mkdir -p "$COPIA" && cp ./*.py "$COPIA/" && cp -R static "$COPIA/static" || fallo "No se pudo copiar la app."
  if prender "$COPIA" 40; then
    echo; echo "Listo: queda prendido en http://127.0.0.1:$PORT, también después de reiniciar la Mac."
    echo "macOS no lo dejó leer esta carpeta, así que usa una copia: después de cada cambio, corré este archivo de nuevo."
  else
    sacar; rm -f "$PLIST"
    echo; tail -n 15 "$LOG"
    fallo "No arrancó. Arriba está el final del registro ($LOG)."
  fi
fi
pausa
