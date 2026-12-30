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

echo "Iniciando Noctis Codex - Seguidor de Campaña (Vampiro: la Mascarada)..."
exec "$PYTHON" app.py "$@"
