#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DESKTOP_FILE="$DESKTOP_DIR/noctis-codex.desktop"

chmod +x "$APP_DIR/iniciar.sh" "$APP_DIR/app.py"
mkdir -p "$DESKTOP_DIR" "$APP_DIR/data/backups" "$APP_DIR/data/uploads" "$APP_DIR/data/audio"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Noctis Codex
Comment=Seguidor de campaña de Vampiro: la Mascarada (V5 / V20 / VDA20)
Exec=$APP_DIR/iniciar.sh
Path=$APP_DIR
Icon=$APP_DIR/static/icon.svg
Terminal=true
Categories=Game;RolePlaying;
EOF

echo "Acceso directo creado en: $DESKTOP_FILE"
echo "Ya puedes abrir Noctis Codex desde tu menú de aplicaciones o con ./iniciar.sh"
