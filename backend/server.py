"""Servidor HTTP + API REST para el Seguidor de Campaña VtM."""

from __future__ import annotations

import base64
import io
import json
import mimetypes
import queue
import re
import secrets
import socket
import threading
import time
import zipfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from . import astronomy, db, dice, qrcode_svg


def detect_lan_ip() -> str | None:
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
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
    ".webm": "audio/webm",
}


class EventHub:
    """Bus ligero en memoria para notificaciones en tiempo real (SSE)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subs: dict[int, list[queue.Queue[str]]] = {}

    def subscribe(self, chronicle_id: int) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=32)
        with self._lock:
            self._subs.setdefault(chronicle_id, []).append(q)
        return q

    def unsubscribe(self, chronicle_id: int, q: queue.Queue[str]) -> None:
        with self._lock:
            lst = self._subs.get(chronicle_id)
            if lst and q in lst:
                lst.remove(q)
                if not lst:
                    self._subs.pop(chronicle_id, None)

    def publish(self, chronicle_id: int | None, event: str = "update") -> None:
        payload = json.dumps({"event": event, "ts": int(time.time())})
        with self._lock:
            targets = (
                list(self._subs.get(chronicle_id, []))
                if chronicle_id is not None
                else [q for lst in self._subs.values() for q in lst]
            )
        for q in targets:
            try:
                q.put_nowait(payload)
            except queue.Full:
                pass


EVENT_HUB = EventHub()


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

    def _uploads_dir(self) -> Path:
        up = self.db_path.resolve().parent / "uploads"
        up.mkdir(parents=True, exist_ok=True)
        return up

    def _serve_upload(self, filename: str) -> None:
        clean = unquote(filename).strip()
        if not clean or "/" in clean or "\\" in clean or ".." in clean:
            self._send_error_json("Nombre de archivo inválido.", HTTPStatus.FORBIDDEN)
            return
        base = self._uploads_dir().resolve()
        candidate = (base / clean).resolve()
        try:
            candidate.relative_to(base)
        except ValueError:
            self._send_error_json("Ruta no permitida.", HTTPStatus.FORBIDDEN)
            return
        if not candidate.exists() or not candidate.is_file():
            self._send_error_json("Imagen no encontrada.", HTTPStatus.NOT_FOUND)
            return
        suffix = candidate.suffix.lower()
        content_type = EXPLICIT_MIME_TYPES.get(suffix, "application/octet-stream")
        data = candidate.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    def _audio_dir(self) -> Path:
        ad = self.db_path.resolve().parent / "audio"
        ad.mkdir(parents=True, exist_ok=True)
        return ad

    def _serve_audio(self, filename: str) -> None:
        clean = unquote(filename).strip()
        if not clean or "/" in clean or "\\" in clean or ".." in clean:
            self._send_error_json("Nombre de archivo inválido.", HTTPStatus.FORBIDDEN)
            return
        base = self._audio_dir().resolve()
        candidate = (base / clean).resolve()
        try:
            candidate.relative_to(base)
        except ValueError:
            self._send_error_json("Ruta no permitida.", HTTPStatus.FORBIDDEN)
            return
        if not candidate.exists() or not candidate.is_file():
            self._send_error_json("Pista de audio no encontrada.", HTTPStatus.NOT_FOUND)
            return
        ctype = EXPLICIT_MIME_TYPES.get(candidate.suffix.lower(), "application/octet-stream")
        data = candidate.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Accept-Ranges", "none")
        self.end_headers()
        self.wfile.write(data)

    def _handle_upload_audio(self, body: dict[str, Any]) -> dict[str, str]:
        orig = str(body.get("filename", "pista.mp3")).strip()
        data_url = str(body.get("data_url", "")).strip()
        if "," not in data_url:
            raise ValueError("Formato de audio base64 inválido.")
        _, b64 = data_url.split(",", 1)
        ext = Path(orig).suffix.lower()
        if ext not in {".mp3", ".ogg", ".wav", ".m4a", ".webm", ".flac"}:
            raise ValueError("Solo se permiten archivos .mp3, .ogg, .wav, .m4a, .webm o .flac.")
        try:
            raw = base64.b64decode(b64, validate=True)
        except Exception as exc:
            raise ValueError("No se pudo decodificar el archivo de audio.") from exc
        if len(raw) == 0 or len(raw) > 15 * 1024 * 1024:
            raise ValueError("El audio debe pesar entre 1 byte y 15 MB.")
        stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(orig).stem).strip("_")[:40] or "pista"
        fname = f"{stem}_{secrets.token_hex(4)}{ext}"
        (self._audio_dir() / fname).write_bytes(raw)
        return {"name": fname, "url": f"/audio/{fname}"}

    def _handle_sse_stream(self, chronicle_id: int, once: bool = False) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive" if not once else "close")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        try:
            self.wfile.write(b"event: ready\ndata: {\"ok\": true}\n\n")
            self.wfile.flush()
            if once:
                return
            q = EVENT_HUB.subscribe(chronicle_id)
            try:
                while True:
                    try:
                        msg = q.get(timeout=15.0)
                        self.wfile.write(f"event: update\ndata: {msg}\n\n".encode("utf-8"))
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
            finally:
                EVENT_HUB.unsubscribe(chronicle_id, q)
        except (BrokenPipeError, ConnectionResetError, OSError):
            return

    def _handle_upload_image(self, body: dict[str, Any]) -> dict[str, str]:
        data_url = str(body.get("data_url", "")).strip()
        m = re.fullmatch(r"data:image/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)", data_url)
        if not m:
            raise ValueError("Solo se permiten imágenes PNG, JPG, WEBP o GIF válidas.")
        ext = m.group(1).lower()
        if ext == "jpeg":
            ext = "jpg"
        try:
            raw = base64.b64decode(m.group(2), validate=True)
        except Exception as exc:
            raise ValueError("No se pudo decodificar la imagen en base64.") from exc
        if len(raw) == 0 or len(raw) > 4 * 1024 * 1024:
            raise ValueError("La imagen debe pesar entre 1 byte y 4 MB.")
        fname = f"img_{secrets.token_hex(10)}.{ext}"
        target = self._uploads_dir() / fname
        target.write_bytes(raw)
        return {"url": f"/uploads/{fname}"}

    def _handle_import_zip(self) -> dict[str, Any]:
        max_bytes = 40 * 1024 * 1024
        length_str = self.headers.get("Content-Length", "0")
        try:
            length = int(length_str)
        except ValueError as exc:
            raise ValueError("Content-Length inválido.") from exc
        if length <= 0 or length > max_bytes:
            raise ValueError("El paquete ZIP está vacío o supera los 40 MB permitidos.")
        raw_bytes = self.rfile.read(length)
        ctype = (self.headers.get("Content-Type") or "").lower()
        if "application/json" in ctype:
            parsed = json.loads(raw_bytes.decode("utf-8"))
            b64 = str(parsed.get("zip_base64") or parsed.get("data_url") or "")
            if "," in b64 and b64.startswith("data:"):
                b64 = b64.split(",", 1)[1]
            raw_bytes = base64.b64decode(b64)

        try:
            zf = zipfile.ZipFile(io.BytesIO(raw_bytes), mode="r")
        except zipfile.BadZipFile as exc:
            raise ValueError("El archivo subido no es un paquete ZIP válido.") from exc

        with zf:
            if "chronicle.json" not in zf.namelist():
                raise ValueError("El paquete ZIP no contiene 'chronicle.json'.")
            bundle = json.loads(zf.read("chronicle.json").decode("utf-8"))
            uploads_root = self._uploads_dir().resolve()
            uploads_root.mkdir(parents=True, exist_ok=True)
            url_remap: dict[str, str] = {}
            imported_files = 0
            allowed_exts = {".png", ".jpg", ".jpeg", ".webp", ".gif"}

            for entry in zf.namelist():
                if not entry.startswith("uploads/") or entry.endswith("/"):
                    continue
                rel = entry[len("uploads/"):]
                if not rel or "/" in rel or "\\" in rel or ".." in rel:
                    continue
                ext = Path(rel).suffix.lower()
                if ext not in allowed_exts:
                    continue
                dest_name = rel
                dest_path = (uploads_root / dest_name).resolve()
                if dest_path.exists():
                    dest_name = f"imp_{secrets.token_hex(4)}_{rel}"
                    dest_path = (uploads_root / dest_name).resolve()
                try:
                    dest_path.relative_to(uploads_root)
                except ValueError:
                    continue
                data = zf.read(entry)
                if len(data) <= 6 * 1024 * 1024:
                    dest_path.write_bytes(data)
                    url_remap[f"/uploads/{rel}"] = f"/uploads/{dest_name}"
                    imported_files += 1

        if url_remap:
            def _rw(val: Any) -> Any:
                return url_remap.get(val, val) if isinstance(val, str) else val

            ch_obj = bundle.get("chronicle") or {}
            ch_obj["map_image_url"] = _rw(ch_obj.get("map_image_url"))
            if isinstance(ch_obj.get("spotlight"), dict):
                ch_obj["spotlight"]["image_url"] = _rw(ch_obj["spotlight"].get("image_url"))
            for c in bundle.get("characters") or []:
                c["portrait_url"] = _rw(c.get("portrait_url"))
            for sc in bundle.get("scenes") or []:
                sc["image_url"] = _rw(sc.get("image_url"))
            for dm in bundle.get("domains") or []:
                dm["map_image_url"] = _rw(dm.get("map_image_url"))
            for cx in bundle.get("codex_entries") or []:
                cx["image_url"] = _rw(cx.get("image_url"))
            for it in bundle.get("items") or []:
                it["image_url"] = _rw(it.get("image_url"))
            for loc in bundle.get("locations") or []:
                loc["image_url"] = _rw(loc.get("image_url"))

        created = db.import_chronicle(self.db_path, bundle)
        created["imported_files"] = imported_files
        return created

    # ------------------------------------------------------------------
    # Enrutador HTTP
    # ------------------------------------------------------------------

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            if path == "/mesa" or path == "/mesa/":
                self._serve_static("/mesa.html")
                return
            if path.startswith("/uploads/"):
                self._serve_upload(path[len("/uploads/"):])
                return
            if path.startswith("/audio/"):
                self._serve_audio(path[len("/audio/"):])
                return
            self._serve_static(path)
            return

        try:
            if path == "/api/health":
                self._send_json({"status": "ok"})
                return

            if path == "/api/backups":
                self._send_json({"backups": db.list_db_backups(self.db_path)})
                return

            if path == "/api/network-info":
                qs = parse_qs(parsed.query)
                raw_cid = qs.get("chronicle", [""])[0].strip()
                host, port = self.server.server_address[:2]
                lan_accessible = host in ("0.0.0.0", "::", "") or (not host.startswith("127.") and host != "localhost")
                lan_ip = detect_lan_ip()
                display_host = lan_ip or ("127.0.0.1" if host in ("0.0.0.0", "::", "") else host)
                mesa_path = f"/mesa?chronicle={raw_cid}" if raw_cid.isdigit() else "/mesa"
                mesa_url = f"http://{display_host}:{port}{mesa_path}"
                local_url = f"http://127.0.0.1:{port}/"
                qr_svg = qrcode_svg.generate_qr_svg(mesa_url)
                self._send_json(
                    {
                        "listening_host": host,
                        "port": port,
                        "lan_accessible": lan_accessible,
                        "lan_ip": lan_ip,
                        "local_url": local_url,
                        "mesa_url": mesa_url,
                        "qr_svg": qr_svg,
                    }
                )
                return

            if path == "/api/qr.svg":
                qs = parse_qs(parsed.query)
                text = qs.get("text", [""])[0].strip()
                try:
                    svg_data = qrcode_svg.generate_qr_svg(text).encode("utf-8")
                except ValueError as exc:
                    self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
                    return
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
                self.send_header("Content-Length", str(len(svg_data)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(svg_data)
                return

            if path == "/api/astronomy":
                qs = parse_qs(parsed.query)
                date_str = qs.get("date", ["2026-11-14"])[0]
                try:
                    lat = float(qs.get("lat", ["40.4168"])[0])
                    lon = float(qs.get("lon", ["-3.7038"])[0])
                    tz = float(qs.get("tz", ["1.0"])[0])
                except ValueError:
                    self._send_error_json("Coordenadas o zona horaria inválidas.", HTTPStatus.BAD_REQUEST)
                    return
                twilight = qs.get("twilight", ["civil"])[0]
                try:
                    astro = astronomy.calculate_night_astronomy(date_str, lat, lon, tz, twilight)
                except ValueError as exc:
                    self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
                    return
                self._send_json({"astronomy": astro, "presets": astronomy.PRESET_LOCATIONS})
                return

            if path == "/api/chronicles":
                self._send_json({"chronicles": db.list_chronicles(self.db_path)})
                return

            if path == "/api/public/chronicles":
                chs = [
                    {"id": c["id"], "title": c["title"], "edition": c["edition"], "setting": c["setting"]}
                    for c in db.list_chronicles(self.db_path)
                ]
                self._send_json({"chronicles": chs})
                return

            m = re.fullmatch(r"/api/public/chronicles/(\d+)/table", path)
            if m:
                qs = parse_qs(parsed.query)
                char_raw = qs.get("character_id", [None])[0]
                char_id = int(char_raw) if char_raw and char_raw.isdigit() else None
                pub = db.get_public_table_view(self.db_path, int(m.group(1)), character_id=char_id)
                if not pub:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(pub)
                return

            m = re.fullmatch(r"/api/public/chronicles/(\d+)/stream", path)
            if m:
                qs = parse_qs(parsed.query)
                once = qs.get("once", ["0"])[0] == "1"
                self._handle_sse_stream(int(m.group(1)), once=once)
                return

            if path == "/api/audio":
                tracks = []
                for fp in sorted(self._audio_dir().iterdir()):
                    if fp.is_file() and fp.suffix.lower() in {".mp3", ".ogg", ".wav", ".m4a", ".webm", ".flac"}:
                        tracks.append({"name": fp.name, "url": f"/audio/{fp.name}"})
                self._send_json({"tracks": tracks})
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

            m = re.fullmatch(r"/api/chronicles/(\d+)/export-zip", path)
            if m:
                cid = int(m.group(1))
                bundle = db.export_chronicle(self.db_path, cid)
                if not bundle:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                upload_names: set[str] = set()

                def _collect_url(val: Any) -> None:
                    s = str(val or "").strip()
                    if s.startswith("/uploads/"):
                        fname = Path(unquote(s[len("/uploads/"):])).name
                        if fname and ".." not in fname:
                            upload_names.add(fname)

                ch_obj = bundle.get("chronicle") or {}
                _collect_url(ch_obj.get("map_image_url"))
                spot = ch_obj.get("spotlight") or {}
                if isinstance(spot, dict):
                    _collect_url(spot.get("image_url"))
                for c in bundle.get("characters") or []:
                    _collect_url(c.get("portrait_url"))
                for sc in bundle.get("scenes") or []:
                    _collect_url(sc.get("image_url"))
                for dm in bundle.get("domains") or []:
                    _collect_url(dm.get("map_image_url"))
                for cx in bundle.get("codex_entries") or []:
                    _collect_url(cx.get("image_url"))
                for it in bundle.get("items") or []:
                    _collect_url(it.get("image_url"))
                for loc in bundle.get("locations") or []:
                    _collect_url(loc.get("image_url"))

                buf = io.BytesIO()
                uploads_root = self._uploads_dir().resolve()
                with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                    zf.writestr("chronicle.json", json.dumps(bundle, ensure_ascii=False, indent=2).encode("utf-8"))
                    for fname in sorted(upload_names):
                        fpath = (uploads_root / fname).resolve()
                        try:
                            fpath.relative_to(uploads_root)
                        except ValueError:
                            continue
                        if fpath.is_file():
                            zf.write(fpath, arcname=f"uploads/{fname}")

                zip_bytes = buf.getvalue()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f'attachment; filename="cronica-{cid}.zip"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                self.wfile.write(zip_bytes)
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

            m = re.fullmatch(r"/api/chronicles/(\d+)/trash", path)
            if m:
                self._send_json({"trash": db.list_trash(self.db_path, int(m.group(1)))})
                return

            if path == "/api/templates":
                qs = parse_qs(parsed.query)
                edition = qs.get("edition", [None])[0]
                self._send_json({"templates": db.list_custom_templates(self.db_path, edition=edition)})
                return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except Exception as exc:  # pragma: no cover - defensa general
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            if path == "/api/chronicles/import-zip":
                created = self._handle_import_zip()
                self._send_json(created, HTTPStatus.CREATED)
                return

            body = self._read_json_body()

            if path == "/api/chronicles":
                created = db.create_chronicle(self.db_path, body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            if path == "/api/chronicles/import":
                created = db.import_chronicle(self.db_path, body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            if path == "/api/backups":
                dest = db.backup_db_if_needed(self.db_path, max_backups=10)
                self._send_json(
                    {"created": dest.name if dest else None, "backups": db.list_db_backups(self.db_path)},
                    HTTPStatus.CREATED,
                )
                return

            if path == "/api/backups/restore":
                result = db.restore_db_backup(self.db_path, str(body.get("filename", "")))
                EVENT_HUB.publish(None, "restore")
                self._send_json(result)
                return

            if path == "/api/uploads":
                result = self._handle_upload_image(body)
                self._send_json(result, HTTPStatus.CREATED)
                return

            if path == "/api/audio/upload":
                result = self._handle_upload_audio(body)
                self._send_json(result, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/public/chronicles/(\d+)/rolls", path)
            if m:
                cid = int(m.group(1))
                chronicle = db.get_chronicle(self.db_path, cid)
                if not chronicle:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                mode = str(body.get("mode", "")).strip() or ("v5_pool" if chronicle["edition"] == "V5" else "v20_pool")
                if mode == "v5_pool":
                    result = dice.roll_v5_pool(pool=body.get("pool", 1), hunger=body.get("hunger", 0), difficulty=body.get("difficulty", 1))
                elif mode == "v5_rouse":
                    result = dice.roll_v5_rouse(reroll=bool(body.get("reroll", False)))
                elif mode == "v5_frenzy":
                    result = dice.roll_v5_frenzy(pool=body.get("pool", 1), difficulty=body.get("difficulty", 2))
                elif mode == "v20_virtue":
                    result = dice.roll_v20_virtue(pool=body.get("pool", 1), difficulty=body.get("difficulty", 6), edition="VDA20" if chronicle["edition"] == "VDA20" else "V20")
                else:
                    result = dice.roll_v20_pool(pool=body.get("pool", 1), difficulty=body.get("difficulty", 6), specialty=bool(body.get("specialty", False)), edition="VDA20" if chronicle["edition"] == "VDA20" else "V20")
                raw_cid = body.get("character_id")
                char_id = int(raw_cid) if raw_cid not in (None, "", 0, "0") else None
                saved = db.save_roll(
                    self.db_path, cid, result,
                    label=str(body.get("label", "")),
                    character_id=char_id,
                    character_name=str(body.get("character_name", "")),
                    is_secret=False,
                )
                EVENT_HUB.publish(cid, "roll")
                self._send_json(saved, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/codex", path)
            if m:
                cid = int(m.group(1))
                created = db.create_codex_entry(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "codex")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/whispers", path)
            if m:
                cid = int(m.group(1))
                created = db.create_whisper(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "whisper")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/blood-bonds", path)
            if m:
                cid = int(m.group(1))
                created = db.create_blood_bond(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "blood_bond")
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

            m = re.fullmatch(r"/api/chronicles/(\d+)/scene-links", path)
            if m:
                created = db.create_scene_link(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/hunts", path)
            if m:
                created = db.create_hunt_log(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/rumors", path)
            if m:
                cid = int(m.group(1))
                created = db.create_rumor(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "rumors")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/downtime", path)
            if m:
                created = db.create_downtime(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/alerts", path)
            if m:
                created = db.create_night_alert(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/zones", path)
            if m:
                cid = int(m.group(1))
                created = db.create_map_zone(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "zones")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/items", path)
            if m:
                created = db.create_chronicle_item(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/locations", path)
            if m:
                cid = int(m.group(1))
                created = db.create_location(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "locations")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/trash/(\d+)/restore", path)
            if m:
                restored = db.restore_trash_item(self.db_path, int(m.group(1)))
                if not restored:
                    self._send_error_json("Elemento no encontrado en la papelera.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(restored.get("chronicle_id"), "update")
                self._send_json(restored)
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

            m = re.fullmatch(r"/api/chronicles/(\d+)/stories", path)
            if m:
                created = db.create_story(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/sessions", path)
            if m:
                created = db.create_session(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/domains", path)
            if m:
                created = db.create_domain(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/combat", path)
            if m:
                cid = int(m.group(1))
                created = db.create_combat_entry(self.db_path, cid, body)
                EVENT_HUB.publish(cid, "combat")
                self._send_json(created, HTTPStatus.CREATED)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/combat/roll-all", path)
            if m:
                cid = int(m.group(1))
                entries = db.roll_all_combat_initiatives(
                    self.db_path,
                    cid,
                    apply_wounds=bool(body.get("apply_wounds", True)),
                )
                EVENT_HUB.publish(cid, "combat")
                self._send_json({"combat_entries": entries})
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/pins", path)
            if m:
                created = db.create_map_pin(self.db_path, int(m.group(1)), body)
                self._send_json(created, HTTPStatus.CREATED)
                return

            if path == "/api/templates":
                created = db.create_custom_template(self.db_path, body)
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
                if not body.get("is_secret", False):
                    EVENT_HUB.publish(cid, "roll")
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
                (r"/api/scene-links/(\d+)", db.update_scene_link, "Conexión de escena"),
                (r"/api/rumors/(\d+)", db.update_rumor, "Rumor"),
                (r"/api/downtime/(\d+)", db.update_downtime, "Proyecto de downtime"),
                (r"/api/keypoints/(\d+)", db.update_key_point, "Punto clave"),
                (r"/api/clocks/(\d+)", db.update_clock, "Reloj"),
                (r"/api/relationships/(\d+)", db.update_relationship, "Relación"),
                (r"/api/stories/(\d+)", db.update_story, "Partida"),
                (r"/api/sessions/(\d+)", db.update_session, "Sesión"),
                (r"/api/domains/(\d+)", db.update_domain, "Dominio"),
                (r"/api/combat/(\d+)", db.update_combat_entry, "Combatiente"),
                (r"/api/pins/(\d+)", db.update_map_pin, "Pin de mapa"),
                (r"/api/zones/(\d+)", db.update_map_zone, "Zona de mapa"),
                (r"/api/alerts/(\d+)", db.update_night_alert, "Alerta nocturna"),
                (r"/api/items/(\d+)", db.update_chronicle_item, "Objeto"),
                (r"/api/locations/(\d+)", db.update_location, "Lugar"),
                (r"/api/codex/(\d+)", db.update_codex_entry, "Entrada del códice"),
                (r"/api/blood-bonds/(\d+)", db.update_blood_bond, "Vínculo de sangre"),
            ]
            for pattern, fn, label in routes:
                m = re.fullmatch(pattern, path)
                if m:
                    updated = fn(self.db_path, int(m.group(1)), body)
                    if not updated:
                        self._send_error_json(f"{label} no encontrado.", HTTPStatus.NOT_FOUND)
                        return
                    EVENT_HUB.publish(updated.get("chronicle_id"), "update")
                    self._send_json(updated)
                    return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except PermissionError as exc:
            self._send_error_json(str(exc), HTTPStatus.FORBIDDEN)
        except ValueError as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PATCH(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            body = self._read_json_body()
            m = re.fullmatch(r"/api/public/chronicles/(\d+)/characters/(\d+)/trackers", path)
            if m:
                cid = int(m.group(1))
                char_id = int(m.group(2))
                updated = db.patch_public_pc_trackers(self.db_path, cid, char_id, body)
                if not updated:
                    self._send_error_json("Personaje no encontrado en esta crónica.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "trackers")
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/characters/(\d+)/trackers", path)
            if m:
                updated = db.patch_character_trackers(self.db_path, int(m.group(1)), body)
                if not updated:
                    self._send_error_json("Personaje no encontrado.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(updated.get("chronicle_id"), "trackers")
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

            m = re.fullmatch(r"/api/scenes/(\d+)/position", path)
            if m:
                if "graph_x" not in body or "graph_y" not in body:
                    raise ValueError("Se requieren graph_x y graph_y.")
                updated = db.patch_scene_position(
                    self.db_path,
                    int(m.group(1)),
                    body["graph_x"],
                    body["graph_y"],
                )
                if not updated:
                    self._send_error_json("Escena no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/spotlight", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_spotlight(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "spotlight")
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/factions", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_factions(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "factions")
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

            m = re.fullmatch(r"/api/chronicles/(\d+)/combat/state", path)
            if m:
                cid = int(m.group(1))
                updated = db.update_combat_state(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "combat")
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/clock", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_clock(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "clock")
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/scratchpad", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_scratchpad(self.db_path, cid, str(body.get("scratchpad", "")))
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/coterie", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_coterie(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "coterie")
                self._send_json(updated)
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/timer", path)
            if m:
                cid = int(m.group(1))
                updated = db.patch_chronicle_timer(self.db_path, cid, body)
                if not updated:
                    self._send_error_json("Crónica no encontrada.", HTTPStatus.NOT_FOUND)
                    return
                EVENT_HUB.publish(cid, "timer")
                self._send_json(updated)
                return

            self._send_error_json("Endpoint no encontrado.", HTTPStatus.NOT_FOUND)
        except PermissionError as exc:
            self._send_error_json(str(exc), HTTPStatus.FORBIDDEN)
        except ValueError as exc:
            self._send_error_json(str(exc), HTTPStatus.BAD_REQUEST)
        except Exception as exc:  # pragma: no cover
            self._send_error_json(f"Error interno: {exc}", HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_DELETE(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            m = re.fullmatch(r"/api/chronicles/(\d+)/combat", path)
            if m:
                cid = int(m.group(1))
                db.clear_combat(self.db_path, cid)
                EVENT_HUB.publish(cid, "combat")
                self._send_json({"cleared": True})
                return

            m = re.fullmatch(r"/api/chronicles/(\d+)/trash", path)
            if m:
                count = db.empty_trash(self.db_path, int(m.group(1)))
                self._send_json({"cleared": True, "deleted_count": count})
                return

            routes = [
                (r"/api/chronicles/(\d+)", db.delete_chronicle, "Crónica"),
                (r"/api/characters/(\d+)", db.delete_character, "Personaje"),
                (r"/api/scenes/(\d+)", db.delete_scene, "Escena"),
                (r"/api/scene-links/(\d+)", db.delete_scene_link, "Conexión de escena"),
                (r"/api/hunts/(\d+)", db.delete_hunt_log, "Registro de caza"),
                (r"/api/rumors/(\d+)", db.delete_rumor, "Rumor"),
                (r"/api/downtime/(\d+)", db.delete_downtime, "Proyecto de downtime"),
                (r"/api/keypoints/(\d+)", db.delete_key_point, "Punto clave"),
                (r"/api/clocks/(\d+)", db.delete_clock, "Reloj"),
                (r"/api/relationships/(\d+)", db.delete_relationship, "Relación"),
                (r"/api/rolls/(\d+)", db.delete_roll, "Tirada"),
                (r"/api/stories/(\d+)", db.delete_story, "Partida"),
                (r"/api/sessions/(\d+)", db.delete_session, "Sesión"),
                (r"/api/domains/(\d+)", db.delete_domain, "Dominio"),
                (r"/api/combat/(\d+)", db.delete_combat_entry, "Combatiente"),
                (r"/api/pins/(\d+)", db.delete_map_pin, "Pin de mapa"),
                (r"/api/zones/(\d+)", db.delete_map_zone, "Zona de mapa"),
                (r"/api/alerts/(\d+)", db.delete_night_alert, "Alerta nocturna"),
                (r"/api/items/(\d+)", db.delete_chronicle_item, "Objeto"),
                (r"/api/locations/(\d+)", db.delete_location, "Lugar"),
                (r"/api/trash/(\d+)", db.delete_trash_item, "Elemento de papelera"),
                (r"/api/templates/(\d+)", db.delete_custom_template, "Plantilla"),
                (r"/api/codex/(\d+)", db.delete_codex_entry, "Entrada del códice"),
                (r"/api/whispers/(\d+)", db.delete_whisper, "Susurro"),
                (r"/api/blood-bonds/(\d+)", db.delete_blood_bond, "Vínculo de sangre"),
            ]
            for pattern, fn, label in routes:
                m = re.fullmatch(pattern, path)
                if m:
                    deleted = fn(self.db_path, int(m.group(1)))
                    if not deleted:
                        self._send_error_json(f"{label} no encontrado.", HTTPStatus.NOT_FOUND)
                        return
                    EVENT_HUB.publish(None, "update")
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
