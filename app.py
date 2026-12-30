#!/usr/bin/env python3
"""Punto de entrada CLI del Seguidor de Campaña de Vampiro: la Mascarada."""

from __future__ import annotations

import argparse
import os
import socket
import sys
import threading
import webbrowser
from pathlib import Path

from backend import db
from backend.server import create_server


def _detect_lan_ip() -> str | None:
    """Detecta la IPv4 local de la red (LAN/Wi-Fi) sin enviar tráfico real."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("10.255.255.255", 1))
        ip = sock.getsockname()[0]
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    finally:
        sock.close()
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return None


def _open_browser_safe(url: str) -> None:
    """Abre el navegador solo si hay entorno gráfico disponible (Linux headless/SSH)."""
    if sys.platform.startswith("linux"):
        if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            return
    try:
        webbrowser.open(url)
    except Exception:
        pass


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Seguidor de campaña para Narradores de Vampiro: la Mascarada (V5 / V20).",
    )
    parser.add_argument("--host", default="127.0.0.1", help="Dirección de escucha (por defecto 127.0.0.1).")
    parser.add_argument("--port", type=int, default=8765, help="Puerto HTTP (por defecto 8765).")
    parser.add_argument(
        "--db",
        default=str(db.DEFAULT_DB_PATH),
        help="Ruta del archivo SQLite.",
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="No abrir automáticamente el navegador.",
    )
    parser.add_argument(
        "--no-seed",
        action="store_true",
        help="No insertar la crónica de ejemplo si la base de datos está vacía.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    db_path = Path(args.db)
    server = create_server(
        host=args.host,
        port=args.port,
        db_path=db_path,
        seed_demo=not args.no_seed,
    )
    actual_host, actual_port = server.server_address[:2]
    is_wildcard = actual_host in ("0.0.0.0", "::", "")
    browser_url = f"http://127.0.0.1:{actual_port}/" if is_wildcard else f"http://{actual_host}:{actual_port}/"
    lan_ip = _detect_lan_ip() if is_wildcard else None

    print("=" * 62)
    print("  Seguidor de Campaña — Vampiro: la Mascarada (V5 / V20)")
    print(f"  Narrador (este PC): {browser_url}")
    if is_wildcard:
        if lan_ip:
            print(f"  Móviles / /mesa:    http://{lan_ip}:{actual_port}/mesa")
        else:
            print(f"  Móviles / /mesa:    http://<TU_IP_LOCAL>:{actual_port}/mesa")
        print(f"  Escuchando en:      {actual_host}:{actual_port}")
    print(f"  Base de datos:      {db_path}")
    print("  Pulsa Ctrl+C para detener el servidor.")
    print("=" * 62)

    if not args.no_browser:
        threading.Timer(0.6, lambda: _open_browser_safe(browser_url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nCerrando servidor...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
