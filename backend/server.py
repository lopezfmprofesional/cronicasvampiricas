"""Servidor HTTP + API REST para el Seguidor de Campaña VtM."""

from __future__ import annotations

import json
import mimetypes
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from . import db, dice

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

EXPLICIT_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


class VtMRequestHandler(BaseHTTPRequestHandler):
    """Manejador REST + archivos estáticos con rutas seguras."""

    protocol_version = "HTTP/1.1"
    db_path: Path = db.DEFAULT_DB_PATH
    static_dir: Path = STATIC_DIR

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Evita ruido innecesario en consola salvo errores.
        return

    # ------------------------------------------------------------------
    # Utilidades de respuesta
    # ------------------------------------------------------------------

    def _send_json(self, data: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_error_json(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._send_json({"error": message}, status=status)

    def _read_json_body(self) -> dict[str, Any]:
        raw_length = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_length)
        except ValueError as exc:
            raise ValueError("Cabecera Content-Length inválida.") from exc
        if length <= 0:
            return {}
        if length > 15 * 1024 * 1024:
            raise ValueError("El cuerpo de la petición supera el límite permitido (15 MB).")
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("JSON inválido en el cuerpo de la petición.") from exc
        if not isinstance(parsed, dict):
            raise ValueError("El cuerpo JSON debe ser un objeto.")
        return parsed

    # ------------------------------------------------------------------
    # Archivos estáticos
    # ------------------------------------------------------------------

    def _serve_static(self, req_path: str) -> None:
        rel = unquote(req_path).lstrip("/")
        if not rel:
            rel = "index.html"

        base = self.static_dir.resolve()
        candidate = (base / rel).resolve()
        try:
            candidate.relative_to(base)
        except ValueError:
            self._send_error_json("Ruta no permitida.", HTTPStatus.FORBIDDEN)
            return

        if candidate.is_dir():
            candidate = (candidate / "index.html").resolve()
        if not candidate.exists() or not candidate.is_file():
            # Fallback SPA para rutas sin extensión conocida
            if "." not in Path(rel).name:
                index_file = base / "index.html"
                if index_file.exists():
                    candidate = index_file
                else:
                    self._send_error_json("Archivo no encontrado.", HTTPStatus.NOT_FOUND)
                    return
            else:
                self._send_error_json("Archivo no encontrado.", HTTPStatus.NOT_FOUND)
                return

        suffix = candidate.suffix.lower()
        content_type = EXPLICIT_MIME_TYPES.get(suffix)
        if not content_type:
            guessed, _ = mimetypes.guess_type(str(candidate))
            content_type = guessed or "application/octet-stream"
            if content_type.startswith("text/") and "charset=" not in content_type:
                content_type += "; charset=utf-8"

        data = candidate.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    # ------------------------------------------------------------------
    # Enrutador HTTP
    # ------------------------------------------------------------------

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._serve_static(path)
            return

        try:
            if path == "/api/health":
                self._send_json({"status": "ok"})
                return

            if path == "/api/chronicles":
                self._send_json({"chronicles": db.list_chronicles(self.db_path)})
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)", path)
            if m:
                ch = db.get_chronicle(self.db_path, int(m.group(1)))
                if not ch:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(ch)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/overview", path)
            if m:
                ov = db.get_overview(self.db_path, int(m.group(1)))
                if not ov:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(ov)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/export", path)
            if m:
                bundle = db.export_chronicle(self.db_path, int(m.group(1)))
                if not bundle:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                body = json.dumps(bundle, ensure_ascii=False, indent=2).encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Disposition", f'attachment; filename="cronica-{m.group(1)}.json"')
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/rolls", path)
            if m:
                qs = parse_qs(parsed.query)
                try:
                    limit = int(qs.get("limit", ["100"])[0])
                except ValueError:
                    limit = 100
                self._send_json({"rolls": db.list_rolls(self.db_path, int(m.group(1)), limit=limit)})
                return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except Exception as exc:  # pragma: no cover - defensa general
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            body = self._read_json_body()

            if path == "/api/chronicles":
                created = db.create_chronicle(self.db_path, body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            if path == "/api/chronicles/import":
                created = db.import_chronicle(self.db_path, body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/characters", path)
            if m:
                created = db.create_character(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/scenes", path)
            if m:
                created = db.create_scene(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/keypoints", path)
            if m:
                created = db.create_key_point(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/clocks", path)
            if m:
                created = db.create_clock(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/relationships", path)
            if m:
                created = db.create_relationship(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/rolls", path)
            if m:
                cid = int(m.group(1))
                chronicle = db.get_chronicle(self.db_path, cid)
                if not chronicle:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return

                mode = str(body.get("mode", "")).strip()
                if not mode:
                    mode = "v5_pool" if chronicle["edition"] == "V5" else "v20_pool"

                if mode == "v5_pool":
                    result = dice.roll_v5_pool(
                        pool=body.get("pool", 1),
                        hunger=body.get("hunger", 0),
                        difficulty=body.get("difficulty", 1),
                    )
                elif mode == "v5_rouse":
                    result = dice.roll_v5_rouse(reroll=bool(body.get("reroll", False)))
                elif mode == "v5_remorse":
                    result = dice.roll_v5_remorse(dice_count=body.get("dice_count", body.get("pool", 1)))
                elif mode == "v5_frenzy":
                    result = dice.roll_v5_frenzy(
                        pool=body.get("pool", 1),
                        difficulty=body.get("difficulty", 2),
                    )
                elif mode == "v20_pool":
                    classic_ed = "VDA20" if chronicle["edition"] == "VDA20" else "V20"
                    result = dice.roll_v20_pool(
                        pool=body.get("pool", 1),
                        difficulty=body.get("difficulty", 6),
                        specialty=bool(body.get("specialty", False)),
                        auto_successes=body.get("auto_successes", 0),
                        explode_tens=bool(body.get("explode_tens", False)),
                        edition=classic_ed,
                    )
                elif mode == "v20_virtue":
                    classic_ed = "VDA20" if chronicle["edition"] == "VDA20" else "V20"
                    result = dice.roll_v20_virtue(
                        pool=body.get("pool", 1),
                        difficulty=body.get("difficulty", 6),
                        edition=classic_ed,
                    )
                else:
                    raise ValueError(f"Modo de tirada desconocido: {mode}")

                char_id = body.get("character_id")
                try:
                    char_id = int(char_id) if char_id not in (None, "", 0, "0") else None
                except (TypeError, ValueError):
                    char_id = None

                scene_id = body.get("scene_id")
                try:
                    scene_id = int(scene_id) if scene_id not in (None, "", 0, "0") else None
                except (TypeError, ValueError):
                    scene_id = None

                saved = db.save_roll(
                    self.db_path,
                    cid,
                    result,
                    label=str(body.get("label", "")),
                    character_id=char_id,
                    character_name=str(body.get("character_name", "")),
                    scene_id=scene_id,
                    is_secret=bool(body.get("is_secret", False)),
                )
                self._send_json(saved, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/rolls/(\d+)/reroll", path)
            if m:
                roll_id = int(m.group(1))
                existing = db.get_roll(self.db_path, roll_id)
                if not existing:
                    self._send_error_json("Tirada no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                new_result = dice.reroll_v5_willpower(
                    existing["result"],
                    normal_indices=body.get("normal_indices", []),
                    hunger_indices=body.get("hunger_indices"),
                )
                updated = db.update_roll_result(self.db_path, roll_id, new_result)
                self._send_json(updated)
                return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except LookupError as exc:
            self._send_error_json(str(exc), HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PUT(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            body = self._read_json_body()
            routes = [
                (r"/api/chronicles/(\d+)", db.update_chronicle, "Crónica"),
                (r"/api/characters/(\d+)", db.update_character, "Personaje"),
                (r"/api/scenes/(\d+)", db.update_scene, "Escena"),
                (r"/api/keypoints/(\d+)", db.update_key_point, "Punto clave"),
                (r"/api/clocks/(\d+)", db.update_clock, "Reloj"),
                (r"/api/relationships/(\d+)", db.update_relationship, "Relación"),
            ]
            for pattern, fn, label in routes:
                m = re.fullmatch(pattern, path)
                if m:
                    updated = fn(self.db_path, int(m.group(1)), body)
                    if not updated:
                        self._send_error_json(f"{label} no encontrado.", HTTPStatus.NOT_FOUND)
                        return
                    self._send_json(updated)
                    return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PATCH(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            body = self._read_json_body()
            m = re.fullmatch(r"/api/characters/(\d+)/trackers", path)
            if m:
                updated = db.patch_character_trackers(self.db_path, int(m.group(1)), body)
                if not updated:
                    self._send_error_json("Personaje no encontrado.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/characters/(\d+)/position", path)
            if m:
                if "graph_x" not in body or "graph_y" not in body:
                    raise ValueError("Se requieren graph_x y graph_y.")
                updated = db.patch_character_position(
                    self.db_path,
                    int(m.group(1)),
                    body["graph_x"],
                    body["graph_y"],
                )
                if not updated:
                    self._send_error_json("Personaje no encontrado.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/characters/(\d+)/traits", path)
            if m:
                updated = db.patch_character_traits(self.db_path, int(m.group(1)), body)
                if not updated:
                    self._send_error_json("Personaje no encontrado.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(updated)
                return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_DELETE(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            routes = [
                (r"/api/chronicles/(\d+)", db.delete_chronicle, "Crónica"),
                (r"/api/characters/(\d+)", db.delete_character, "Personaje"),
                (r"/api/scenes/(\d+)", db.delete_scene, "Escena"),
                (r"/api/keypoints/(\d+)", db.delete_key_point, "Punto clave"),
                (r"/api/clocks/(\d+)", db.delete_clock, "Reloj"),
                (r"/api/relationships/(\d+)", db.delete_relationship, "Relación"),
                (r"/api/rolls/(\d+)", db.delete_roll, "Tirada"),
            ]
            for pattern, fn, label in routes:
                m = re.fullmatch(pattern, path)
                if m:
                    deleted = fn(self.db_path, int(m.group(1)))
                    if not deleted:
                        self._send_error_json(f"{label} no encontrado.", HTTPStatus.NOT_FOUND)
                        return
                    self._send_json({"deleted": True})
                    return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    """Servidor multihilo con reutilización de puerto (evita Errno 98 en Linux)."""

    allow_reuse_address = True
    daemon_threads = True


def create_server(
    host: str = "127.0.0.1",
    port: int = 8765,
    db_path: Path | str = db.DEFAULT_DB_PATH,
    seed_demo: bool = True,
) -> ReusableThreadingHTTPServer:
    """Inicializa la base de datos y devuelve un ReusableThreadingHTTPServer listo."""
    resolved_db = Path(db_path)
    db.init_db(resolved_db, seed_demo=seed_demo)

    class BoundHandler(VtMRequestHandler):
        pass

    BoundHandler.db_path = resolved_db
    BoundHandler.static_dir = STATIC_DIR
    return ReusableThreadingHTTPServer((host, port), BoundHandler)
