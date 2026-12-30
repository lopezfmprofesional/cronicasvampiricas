#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if command -v python3 >/dev/null 2>&1; then
  PYTHON="python3"
elif command -v python >/dev/null 2>&1; then
  PYTHON="python"
else
  echo "Error: No se encontró python3 ni python en el PATH." >&2
  exit 1
fi

"$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' || {
  echo "Error: Se requiere Python 3.10 o superior." >&2
  exit 1
}

echo "Iniciando Noctis Codex en modo RED LOCAL (visible para móviles en /mesa)..."
exec "$PYTHON" app.py --host 0.0.0.0 --port 8765 "$@"
