"""Capa de persistencia SQLite para el Seguidor de Campaña VtM."""

from __future__ import annotations

import json
import random
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from . import astronomy

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "vtm_chronicles.db"


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _parse_json(raw: str | None, fallback: Any) -> Any:
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return fallback


def _dump_json(value: Any, fallback: Any) -> str:
    if value is None:
        return json.dumps(fallback, ensure_ascii=False)
    if isinstance(value, str):
        # Si ya viene serializado como JSON válido, lo conservamos normalizado.
        try:
            return json.dumps(json.loads(value), ensure_ascii=False)
        except ValueError:
            return json.dumps(fallback, ensure_ascii=False)
    return json.dumps(value, ensure_ascii=False)


def _to_bool(value: Any) -> int:
    if isinstance(value, bool):
        return 1 if value else 0
    if isinstance(value, (int, float)):
        return 1 if value else 0
    if isinstance(value, str):
        return 1 if value.strip().lower() in {"1", "true", "yes", "si", "sí", "on"} else 0
    return 0


def _to_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


@contextmanager
def get_connection(db_path: Path | str = DEFAULT_DB_PATH) -> Iterator[sqlite3.Connection]:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        yield conn
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS chronicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
    setting TEXT NOT NULL DEFAULT '',
    synopsis TEXT NOT NULL DEFAULT '',
    tenets TEXT NOT NULL DEFAULT '',
    current_session INTEGER NOT NULL DEFAULT 1,
    map_image_url TEXT NOT NULL DEFAULT '',
    combat_round INTEGER NOT NULL DEFAULT 1,
    combat_turn_index INTEGER NOT NULL DEFAULT 0,
    night_time TEXT NOT NULL DEFAULT '22:00',
    dawn_time TEXT NOT NULL DEFAULT '06:00',
    night_count INTEGER NOT NULL DEFAULT 1,
    location_name TEXT NOT NULL DEFAULT 'Madrid',
    latitude REAL NOT NULL DEFAULT 40.4168,
    longitude REAL NOT NULL DEFAULT -3.7038,
    tz_offset REAL NOT NULL DEFAULT 1.0,
    in_game_date TEXT NOT NULL DEFAULT '2026-11-14',
    twilight_type TEXT NOT NULL DEFAULT 'civil',
    scratchpad TEXT NOT NULL DEFAULT '',
    coterie_json TEXT NOT NULL DEFAULT '{}',
    timer_label TEXT NOT NULL DEFAULT '',
    timer_end_at TEXT NOT NULL DEFAULT '',
    timer_remaining_sec INTEGER NOT NULL DEFAULT 0,
    timer_running INTEGER NOT NULL DEFAULT 0,
    spotlight_json TEXT NOT NULL DEFAULT '{}',
    factions_json TEXT NOT NULL DEFAULT '[]',
    masquerade_level INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'npc' CHECK (role IN ('pc', 'npc', 'antagonist')),
    name TEXT NOT NULL,
    alias TEXT NOT NULL DEFAULT '',
    player_name TEXT NOT NULL DEFAULT '',
    clan TEXT NOT NULL DEFAULT '',
    sect TEXT NOT NULL DEFAULT '',
    generation TEXT NOT NULL DEFAULT '',
    portrait_url TEXT NOT NULL DEFAULT '',
    predator_type TEXT NOT NULL DEFAULT '',
    concept TEXT NOT NULL DEFAULT '',
    sire TEXT NOT NULL DEFAULT '',
    nature_demeanor TEXT NOT NULL DEFAULT '',
    threat_level TEXT NOT NULL DEFAULT 'Media',
    status TEXT NOT NULL DEFAULT 'Activo',
    is_secret INTEGER NOT NULL DEFAULT 0,
    health_max INTEGER NOT NULL DEFAULT 7,
    health_superficial INTEGER NOT NULL DEFAULT 0,
    health_aggravated INTEGER NOT NULL DEFAULT 0,
    health_bashing INTEGER NOT NULL DEFAULT 0,
    willpower_max INTEGER NOT NULL DEFAULT 6,
    willpower_superficial INTEGER NOT NULL DEFAULT 0,
    willpower_aggravated INTEGER NOT NULL DEFAULT 0,
    hunger INTEGER NOT NULL DEFAULT 1,
    blood_potency INTEGER NOT NULL DEFAULT 1,
    blood_pool INTEGER NOT NULL DEFAULT 10,
    blood_pool_max INTEGER NOT NULL DEFAULT 10,
    humanity INTEGER NOT NULL DEFAULT 7,
    stains INTEGER NOT NULL DEFAULT 0,
    disciplines_json TEXT NOT NULL DEFAULT '[]',
    traits_json TEXT NOT NULL DEFAULT '{}',
    ambition_desire TEXT NOT NULL DEFAULT '',
    touchstones TEXT NOT NULL DEFAULT '',
    quick_pool INTEGER NOT NULL DEFAULT 5,
    general_difficulty INTEGER NOT NULL DEFAULT 3,
    motivations TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    secret_notes TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    graph_x REAL NOT NULL DEFAULT 0,
    graph_y REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    session_id INTEGER,
    session_number INTEGER NOT NULL DEFAULT 1,
    scene_order INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    location_id INTEGER,
    scene_type TEXT NOT NULL DEFAULT 'Investigación',
    status TEXT NOT NULL DEFAULT 'Planeada',
    mood_sensory TEXT NOT NULL DEFAULT '',
    objectives TEXT NOT NULL DEFAULT '',
    complications TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    resolution TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    character_ids_json TEXT NOT NULL DEFAULT '[]',
    image_url TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    graph_x REAL NOT NULL DEFAULT 0,
    graph_y REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL,
    FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    location_type TEXT NOT NULL DEFAULT 'Lugar',
    domain_id INTEGER,
    address_area TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    notable_events TEXT NOT NULL DEFAULT '',
    character_ids_json TEXT NOT NULL DEFAULT '[]',
    tags TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS scene_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    source_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    link_type TEXT NOT NULL DEFAULT 'Secuencia',
    label TEXT NOT NULL DEFAULT '',
    condition_text TEXT NOT NULL DEFAULT '',
    bidirectional INTEGER NOT NULL DEFAULT 0,
    is_secret INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES scenes(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES scenes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS key_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    scene_id INTEGER,
    category TEXT NOT NULL DEFAULT 'Pista',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'Oculto',
    importance TEXT NOT NULL DEFAULT 'Media',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    character_ids_json TEXT NOT NULL DEFAULT '[]',
    boon_type TEXT NOT NULL DEFAULT '',
    boon_debtor TEXT NOT NULL DEFAULT '',
    boon_creditor TEXT NOT NULL DEFAULT '',
    boon_status TEXT NOT NULL DEFAULT 'Pendiente',
    tags TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS clocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    clock_type TEXT NOT NULL DEFAULT 'Amenaza',
    segments_total INTEGER NOT NULL DEFAULT 6,
    segments_filled INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Activo',
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    source_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    rel_type TEXT NOT NULL DEFAULT 'Aliado',
    label TEXT NOT NULL DEFAULT '',
    strength INTEGER NOT NULL DEFAULT 2,
    bidirectional INTEGER NOT NULL DEFAULT 1,
    is_secret INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES characters(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dice_rolls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    character_id INTEGER,
    character_name TEXT NOT NULL DEFAULT '',
    scene_id INTEGER,
    mode TEXT NOT NULL,
    edition TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    pool INTEGER NOT NULL DEFAULT 1,
    hunger INTEGER NOT NULL DEFAULT 0,
    difficulty INTEGER NOT NULL DEFAULT 1,
    result_json TEXT NOT NULL,
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL,
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    story_number INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'En curso',
    synopsis TEXT NOT NULL DEFAULT '',
    themes TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    story_id INTEGER,
    session_number INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    play_date TEXT NOT NULL DEFAULT '',
    in_game_date TEXT NOT NULL DEFAULT '',
    recap TEXT NOT NULL DEFAULT '',
    highlights TEXT NOT NULL DEFAULT '',
    next_hooks TEXT NOT NULL DEFAULT '',
    xp_awarded INTEGER NOT NULL DEFAULT 0,
    xp_notes TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS domains (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    domain_type TEXT NOT NULL DEFAULT 'Distrito / Dominio',
    controller_id INTEGER,
    controller_name TEXT NOT NULL DEFAULT '',
    hunting_difficulty INTEGER NOT NULL DEFAULT 3,
    masquerade_status TEXT NOT NULL DEFAULT 'Segura',
    description TEXT NOT NULL DEFAULT '',
    conflicts TEXT NOT NULL DEFAULT '',
    map_image_url TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (controller_id) REFERENCES characters(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS combat_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    character_id INTEGER,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'npc',
    initiative INTEGER NOT NULL DEFAULT 0,
    celerity_actions INTEGER NOT NULL DEFAULT 0,
    acted INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS map_pins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    x_pct REAL NOT NULL DEFAULT 50,
    y_pct REAL NOT NULL DEFAULT 50,
    pin_type TEXT NOT NULL DEFAULT 'Dominio',
    color TEXT NOT NULL DEFAULT '#e11d48',
    link_kind TEXT NOT NULL DEFAULT '',
    link_id INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS custom_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
    category TEXT NOT NULL DEFAULT 'Mis plantillas',
    template_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS codex_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Lore',
    tags TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    show_on_mesa INTEGER NOT NULL DEFAULT 0,
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS whispers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    target_character_id INTEGER,
    target_name TEXT NOT NULL DEFAULT '',
    sender_label TEXT NOT NULL DEFAULT 'Narrador',
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (target_character_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS blood_bonds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    thrall_id INTEGER NOT NULL,
    regnant_id INTEGER NOT NULL,
    bond_level INTEGER NOT NULL DEFAULT 1,
    last_sip_date TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (thrall_id) REFERENCES characters(id) ON DELETE CASCADE,
    FOREIGN KEY (regnant_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS hunt_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    character_id INTEGER,
    character_name TEXT NOT NULL DEFAULT '',
    domain_id INTEGER,
    domain_name TEXT NOT NULL DEFAULT '',
    method TEXT NOT NULL DEFAULT '',
    prey TEXT NOT NULL DEFAULT '',
    resonance TEXT NOT NULL DEFAULT '',
    intensity TEXT NOT NULL DEFAULT '',
    blood_delta INTEGER NOT NULL DEFAULT 0,
    success INTEGER NOT NULL DEFAULT 1,
    complication TEXT NOT NULL DEFAULT '',
    night_label TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL,
    FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_hunt_logs_chronicle ON hunt_logs(chronicle_id);

CREATE TABLE IF NOT EXISTS rumors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    source_label TEXT NOT NULL DEFAULT '',
    truth_level TEXT NOT NULL DEFAULT 'Medio cierto',
    show_on_mesa INTEGER NOT NULL DEFAULT 0,
    is_secret INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS downtime_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    character_id INTEGER,
    character_name TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Investigación',
    period_label TEXT NOT NULL DEFAULT '',
    goal TEXT NOT NULL DEFAULT '',
    progress INTEGER NOT NULL DEFAULT 0,
    target_steps INTEGER NOT NULL DEFAULT 3,
    status TEXT NOT NULL DEFAULT 'En curso',
    outcome TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS night_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    target_time TEXT NOT NULL DEFAULT '02:00',
    target_night INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'Evento',
    notes TEXT NOT NULL DEFAULT '',
    triggered INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS map_zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    x_pct REAL NOT NULL DEFAULT 50,
    y_pct REAL NOT NULL DEFAULT 50,
    radius_pct REAL NOT NULL DEFAULT 12,
    color TEXT NOT NULL DEFAULT '#e11d48',
    domain_id INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS trash_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    entity_type TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    deleted_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chronicle_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chronicle_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    item_type TEXT NOT NULL DEFAULT 'Reliquia',
    status TEXT NOT NULL DEFAULT 'En posesión',
    holder_id INTEGER,
    holder_name TEXT NOT NULL DEFAULT '',
    scene_id INTEGER,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 0,
    secret_notes TEXT NOT NULL DEFAULT '',
    history_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (chronicle_id) REFERENCES chronicles(id) ON DELETE CASCADE,
    FOREIGN KEY (holder_id) REFERENCES characters(id) ON DELETE SET NULL,
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_night_alerts_chronicle ON night_alerts(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_map_zones_chronicle ON map_zones(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_locations_chronicle ON locations(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_trash_items_chronicle ON trash_items(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_chronicle_items_chronicle ON chronicle_items(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_rumors_chronicle ON rumors(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_downtime_chronicle ON downtime_projects(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_codex_chronicle ON codex_entries(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_whispers_chronicle ON whispers(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_blood_bonds_chronicle ON blood_bonds(chronicle_id);

CREATE INDEX IF NOT EXISTS idx_characters_chronicle ON characters(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_scenes_chronicle ON scenes(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_scene_links_chronicle ON scene_links(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_keypoints_chronicle ON key_points(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_clocks_chronicle ON clocks(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_relationships_chronicle ON relationships(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_rolls_chronicle ON dice_rolls(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_stories_chronicle ON stories(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_sessions_chronicle ON sessions(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_domains_chronicle ON domains(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_combat_chronicle ON combat_entries(chronicle_id);
CREATE INDEX IF NOT EXISTS idx_map_pins_chronicle ON map_pins(chronicle_id);
"""


# ---------------------------------------------------------------------------
# Serializadores de filas
# ---------------------------------------------------------------------------


def serialize_chronicle(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["coterie"] = _parse_json(data.pop("coterie_json", "{}"), {})
    if not isinstance(data["coterie"], dict):
        data["coterie"] = {}
    data["spotlight"] = _parse_json(data.pop("spotlight_json", "{}"), {})
    if not isinstance(data["spotlight"], dict):
        data["spotlight"] = {}
    data["factions"] = _parse_json(data.pop("factions_json", "[]"), [])
    if not isinstance(data["factions"], list):
        data["factions"] = []
    data["masquerade_level"] = max(0, min(5, _to_int(data.get("masquerade_level"), 1)))
    data["timer_running"] = bool(data.get("timer_running", 0))
    return data


def serialize_hunt_log(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["success"] = bool(data.get("success", 1))
    return data


def serialize_rumor(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["show_on_mesa"] = bool(data.get("show_on_mesa", 0))
    data["is_secret"] = bool(data.get("is_secret", 0))
    return data


def serialize_downtime(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data.get("is_secret", 0))
    return data


def serialize_character(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    data["disciplines"] = _parse_json(data.pop("disciplines_json", "[]"), [])
    data["traits"] = _parse_json(data.pop("traits_json", "{}"), {})
    return data


def serialize_scene(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    data["character_ids"] = _parse_json(data.pop("character_ids_json", "[]"), [])
    return data


def serialize_scene_link(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["bidirectional"] = bool(data["bidirectional"])
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_key_point(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    data["character_ids"] = _parse_json(data.pop("character_ids_json", "[]"), [])
    return data


def serialize_clock(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_relationship(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["bidirectional"] = bool(data["bidirectional"])
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_roll(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    data["result"] = _parse_json(data.pop("result_json", "{}"), {})
    return data


def serialize_story(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_session(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_domain(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_combat_entry(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["acted"] = bool(data["acted"])
    return data


def serialize_map_pin(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_custom_template(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["template"] = _parse_json(data.pop("template_json", "{}"), {})
    return data


def serialize_codex_entry(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["show_on_mesa"] = bool(data["show_on_mesa"])
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_whisper(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_read"] = bool(data["is_read"])
    return data


def serialize_blood_bond(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data["is_secret"])
    return data


def serialize_night_alert(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["triggered"] = bool(data.get("triggered", 0))
    data["is_active"] = bool(data.get("is_active", 1))
    return data


def serialize_map_zone(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data.get("is_secret", 0))
    return data


def serialize_trash_item(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["payload"] = _parse_json(data.pop("payload_json", "{}"), {})
    return data


def serialize_chronicle_item(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data.get("is_secret", 0))
    hist = _parse_json(data.pop("history_json", "[]"), [])
    data["history"] = hist if isinstance(hist, list) else []
    return data


def serialize_location(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_secret"] = bool(data.get("is_secret", 0))
    cids = _parse_json(data.pop("character_ids_json", "[]"), [])
    data["character_ids"] = cids if isinstance(cids, list) else []
    return data


def _archive_to_trash(
    conn: sqlite3.Connection,
    chronicle_id: int,
    entity_type: str,
    title: str,
    payload: dict[str, Any],
    max_items: int = 40,
) -> None:
    conn.execute(
        """
        INSERT INTO trash_items (chronicle_id, entity_type, title, payload_json, deleted_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            chronicle_id,
            entity_type,
            (title or "Sin título")[:200],
            json.dumps(payload, ensure_ascii=False),
            _now_iso(),
        ),
    )
    conn.execute(
        """
        DELETE FROM trash_items
        WHERE chronicle_id = ? AND id NOT IN (
            SELECT id FROM trash_items WHERE chronicle_id = ? ORDER BY id DESC LIMIT ?
        )
        """,
        (chronicle_id, chronicle_id, max_items),
    )


# ---------------------------------------------------------------------------
# Inicialización y semilla inicial
# ---------------------------------------------------------------------------


def backup_db_if_needed(db_path: Path | str, max_backups: int = 5) -> Path | None:
    """Crea una copia de seguridad rotativa usando sqlite3.backup() si la BD existe."""
    path = Path(db_path)
    if not path.exists() or path.stat().st_size == 0:
        return None
    backup_dir = path.parent / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    dest = backup_dir / f"{path.stem}_{ts}.db"

    src_conn = sqlite3.connect(str(path), timeout=15.0)
    dst_conn = sqlite3.connect(str(dest), timeout=15.0)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    existing = sorted(backup_dir.glob(f"{path.stem}_*.db"), key=lambda p: p.name)
    while len(existing) > max(1, max_backups):
        old = existing.pop(0)
        try:
            old.unlink()
        except OSError:
            pass
    return dest


def list_db_backups(db_path: Path | str) -> list[dict[str, Any]]:
    """Lista las copias de seguridad disponibles ordenadas de más reciente a más antigua."""
    path = Path(db_path)
    backup_dir = path.parent / "backups"
    if not backup_dir.exists():
        return []
    files = sorted(backup_dir.glob(f"{path.stem}_*.db"), key=lambda p: p.stat().st_mtime, reverse=True)
    items: list[dict[str, Any]] = []
    for fp in files:
        if not fp.is_file():
            continue
        stat = fp.stat()
        modified = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).replace(microsecond=0).isoformat()
        items.append(
            {
                "filename": fp.name,
                "size_bytes": int(stat.st_size),
                "modified_at": modified,
            }
        )
    return items


def restore_db_backup(db_path: Path | str, filename: str) -> dict[str, Any]:
    """Restaura una copia de seguridad SQLite creando primero un respaldo de seguridad del estado actual."""
    clean = str(filename or "").strip()
    if not clean or "/" in clean or "\\" in clean or ".." in clean or not clean.endswith(".db"):
        raise ValueError("Nombre de copia de seguridad inválido.")
    target = Path(db_path).resolve()
    backup_dir = (target.parent / "backups").resolve()
    source = (backup_dir / clean).resolve()
    try:
        source.relative_to(backup_dir)
    except ValueError as exc:
        raise ValueError("Ruta de copia de seguridad no permitida.") from exc
    if not source.exists() or not source.is_file():
        raise LookupError("La copia de seguridad seleccionada no existe.")

    # Validar que el archivo sea una BD SQLite válida de Noctis Codex
    check_conn = sqlite3.connect(str(source), timeout=15.0)
    try:
        has_chron = check_conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'chronicles'"
        ).fetchone()
        if not has_chron:
            raise ValueError("El archivo seleccionado no es una copia válida de Noctis Codex.")
    except sqlite3.DatabaseError as exc:
        raise ValueError("El archivo seleccionado está dañado o no es una base SQLite válida.") from exc
    finally:
        check_conn.close()

    # Guardar estado actual antes de sobreescribir
    try:
        backup_db_if_needed(target, max_backups=10)
    except Exception:
        pass

    src_conn = sqlite3.connect(str(source), timeout=15.0)
    dst_conn = sqlite3.connect(str(target), timeout=15.0)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    # Asegurar esquema migrado por si el backup era de una versión anterior
    init_db(target, seed_demo=False, create_backup=False)
    return {"restored": clean, "backups": list_db_backups(target)}


def _table_columns(conn: sqlite3.Connection, table_name: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {r[1] for r in rows}


def _migrate_db(conn: sqlite3.Connection) -> None:
    """Migra bases existentes para admitir VDA20, nuevas columnas y tablas."""
    row = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'chronicles'"
    ).fetchone()
    if row and row[0] and "VDA20" not in row[0]:
        conn.commit()
        conn.execute("PRAGMA foreign_keys = OFF;")
        try:
            conn.execute(
                """
                CREATE TABLE chronicles_new (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    map_image_url TEXT NOT NULL DEFAULT '',
                    combat_round INTEGER NOT NULL DEFAULT 1,
                    combat_turn_index INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            old_cols = _table_columns(conn, "chronicles")
            copy_cols = [
                "id", "title", "edition", "setting", "synopsis", "tenets",
                "current_session", "created_at", "updated_at",
            ]
            cols_sql = ", ".join(c for c in copy_cols if c in old_cols)
            conn.execute(f"INSERT INTO chronicles_new ({cols_sql}) SELECT {cols_sql} FROM chronicles")
            conn.execute("DROP TABLE chronicles")
            conn.execute("ALTER TABLE chronicles_new RENAME TO chronicles")
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.execute("PRAGMA foreign_keys = ON;")

    # Columnas adicionales idempotentes en chronicles
    ch_cols = _table_columns(conn, "chronicles")
    if "map_image_url" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN map_image_url TEXT NOT NULL DEFAULT ''")
    if "combat_round" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN combat_round INTEGER NOT NULL DEFAULT 1")
    if "combat_turn_index" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN combat_turn_index INTEGER NOT NULL DEFAULT 0")
    if "night_time" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN night_time TEXT NOT NULL DEFAULT '22:00'")
    if "dawn_time" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN dawn_time TEXT NOT NULL DEFAULT '06:00'")
    if "night_count" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN night_count INTEGER NOT NULL DEFAULT 1")
    if "location_name" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN location_name TEXT NOT NULL DEFAULT 'Madrid'")
    if "latitude" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN latitude REAL NOT NULL DEFAULT 40.4168")
    if "longitude" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN longitude REAL NOT NULL DEFAULT -3.7038")
    if "tz_offset" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN tz_offset REAL NOT NULL DEFAULT 1.0")
    if "in_game_date" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN in_game_date TEXT NOT NULL DEFAULT '2026-11-14'")
    if "twilight_type" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN twilight_type TEXT NOT NULL DEFAULT 'civil'")
    if "scratchpad" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN scratchpad TEXT NOT NULL DEFAULT ''")
    if "coterie_json" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN coterie_json TEXT NOT NULL DEFAULT '{}'")
    if "timer_label" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN timer_label TEXT NOT NULL DEFAULT ''")
    if "timer_end_at" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN timer_end_at TEXT NOT NULL DEFAULT ''")
    if "timer_remaining_sec" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN timer_remaining_sec INTEGER NOT NULL DEFAULT 0")
    if "timer_running" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN timer_running INTEGER NOT NULL DEFAULT 0")
    if "spotlight_json" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN spotlight_json TEXT NOT NULL DEFAULT '{}'")
    if "factions_json" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN factions_json TEXT NOT NULL DEFAULT '[]'")
    if "masquerade_level" not in ch_cols:
        conn.execute("ALTER TABLE chronicles ADD COLUMN masquerade_level INTEGER NOT NULL DEFAULT 1")

    # Columna adicional idempotente en characters
    char_cols = _table_columns(conn, "characters")
    if char_cols and "portrait_url" not in char_cols:
        conn.execute("ALTER TABLE characters ADD COLUMN portrait_url TEXT NOT NULL DEFAULT ''")
    if char_cols and "tags" not in char_cols:
        conn.execute("ALTER TABLE characters ADD COLUMN tags TEXT NOT NULL DEFAULT ''")

    # Columna adicional idempotente en key_points
    kp_cols = _table_columns(conn, "key_points")
    if kp_cols and "boon_status" not in kp_cols:
        conn.execute("ALTER TABLE key_points ADD COLUMN boon_status TEXT NOT NULL DEFAULT 'Pendiente'")
    if kp_cols and "tags" not in kp_cols:
        conn.execute("ALTER TABLE key_points ADD COLUMN tags TEXT NOT NULL DEFAULT ''")

    # Jerarquía Crónica -> Partida (stories) -> Sesión (sessions) -> Escenas (scenes)
    tables = {
        r[0]
        for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()
    }
    sess_cols = _table_columns(conn, "sessions") if "sessions" in tables else set()
    migrated_story_col = False
    if sess_cols and "story_id" not in sess_cols:
        conn.execute("ALTER TABLE sessions ADD COLUMN story_id INTEGER REFERENCES stories(id) ON DELETE SET NULL")
        migrated_story_col = True
    if sess_cols:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_story ON sessions(story_id)")
        if migrated_story_col and "stories" in tables:
            orphan_chrons = conn.execute(
                """
                SELECT DISTINCT chronicle_id FROM sessions
                WHERE story_id IS NULL
                """
            ).fetchall()
            now_mig = _now_iso()
            for r in orphan_chrons:
                cid = int(r[0])
                has_story = conn.execute("SELECT 1 FROM stories WHERE chronicle_id = ? LIMIT 1", (cid,)).fetchone()
                if has_story:
                    continue
                st_cur = conn.execute(
                    """
                    INSERT INTO stories (
                        chronicle_id, story_number, title, status, synopsis, themes,
                        notes, is_secret, secret_notes, created_at, updated_at
                    ) VALUES (?, 1, 'Partida 1', 'En curso', '', '', '', 0, '', ?, ?)
                    """,
                    (cid, now_mig, now_mig),
                )
                conn.execute(
                    "UPDATE sessions SET story_id = ? WHERE chronicle_id = ? AND story_id IS NULL",
                    (st_cur.lastrowid, cid),
                )

    scene_cols = _table_columns(conn, "scenes")
    if scene_cols and "session_id" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL")
    if scene_cols and "graph_x" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN graph_x REAL NOT NULL DEFAULT 0")
    if scene_cols and "graph_y" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN graph_y REAL NOT NULL DEFAULT 0")
    if scene_cols and "image_url" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN image_url TEXT NOT NULL DEFAULT ''")
    if scene_cols and "tags" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN tags TEXT NOT NULL DEFAULT ''")
    if scene_cols and "location_id" not in scene_cols:
        conn.execute("ALTER TABLE scenes ADD COLUMN location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL")
    if scene_cols:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_scenes_session ON scenes(session_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_scenes_location ON scenes(location_id)")
        if "sessions" in tables:
            conn.execute(
                """
                UPDATE scenes
                SET session_id = (
                    SELECT s.id FROM sessions s
                    WHERE s.chronicle_id = scenes.chronicle_id
                      AND s.session_number = scenes.session_number
                    ORDER BY s.id ASC
                    LIMIT 1
                )
                WHERE session_id IS NULL
                """
            )

    conn.commit()


def init_db(
    db_path: Path | str = DEFAULT_DB_PATH,
    seed_demo: bool = True,
    create_backup: bool = True,
) -> None:
    if create_backup:
        try:
            backup_db_if_needed(db_path, max_backups=5)
        except Exception:
            # No bloquear el arranque si falla el backup puntual
            pass
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
        _migrate_db(conn)
        if seed_demo:
            count = conn.execute("SELECT COUNT(*) FROM chronicles").fetchone()[0]
            if count == 0:
                _seed_demo_chronicle(conn)
                conn.commit()


def _seed_demo_chronicle(conn: sqlite3.Connection) -> None:
    now = _now_iso()
    madrid_astro = astronomy.calculate_night_astronomy("2026-11-14", 40.4168, -3.7038, 1.0, "civil")
    cur = conn.execute(
        """
        INSERT INTO chronicles (
            title, edition, setting, synopsis, tenets, current_session,
            night_time, dawn_time, night_count,
            location_name, latitude, longitude, tz_offset, in_game_date, twilight_type,
            created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Madrid Nocturno: Sangre en el Retiro",
            "V5",
            "Madrid, 2026 — Camarilla bajo presión de la Segunda Inquisición",
            (
                "Una redada silenciosa en una galería de arte cerca del Parque del Retiro ha "
                "dejado un vídeo filtrado en la red oscura y al Sheriff sin rastro. La coterie "
                "debe contener la brecha antes del próximo Elíseo mientras decide en quién confiar."
            ),
            (
                "1. Nunca derrames sangre frente a los inocentes.\n"
                "2. La deuda de un Vástago pesa más que el acero.\n"
                "3. Protege a tu Piedra de Toque de los ojos de la Bestia."
            ),
            2,
            "22:00",
            madrid_astro["effective_dawn"],
            2,
            "Madrid",
            40.4168,
            -3.7038,
            1.0,
            "2026-11-14",
            "civil",
            now,
            now,
        ),
    )
    cid = cur.lastrowid

    characters_seed = [
        {
            "role": "pc",
            "name": "Clara Mendoza",
            "alias": "La Sombra de Atocha",
            "player_name": "Elena",
            "clan": "Lasombra",
            "sect": "Camarilla",
            "generation": "12.ª",
            "predator_type": "Sirena",
            "concept": "Curadora de arte en deuda con la Torre",
            "sire": "Don Álvaro de Velasco",
            "nature_demeanor": "Ambiciosa",
            "threat_level": "Media",
            "status": "Activo",
            "is_secret": 0,
            "health_max": 6,
            "health_superficial": 1,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 7,
            "willpower_superficial": 2,
            "willpower_aggravated": 0,
            "hunger": 2,
            "blood_potency": 1,
            "blood_pool": 10,
            "blood_pool_max": 11,
            "humanity": 7,
            "stains": 1,
            "disciplines": [
                {"name": "Olvido", "level": 3},
                {"name": "Dominación", "level": 2},
                {"name": "Potencia", "level": 1},
            ],
            "traits": {
                "attributes": {"Fuerza": 2, "Destreza": 3, "Resistencia": 2, "Carisma": 3, "Manipulación": 4, "Compostura": 3, "Inteligencia": 3, "Astucia": 3, "Resolución": 4},
                "skills": {"Atletismo": 1, "Sigilo": 2, "Etiqueta": 3, "Intimidación": 2, "Perspicacia": 3, "Persuasión": 3, "Subterfugio": 3, "Academicismo": 3, "Consciencia": 2, "Finanzas": 2, "Investigación": 2, "Ocultismo": 2, "Política": 2},
                "specialties": [{"skill": "Etiqueta", "name": "Galerías y Elíseo"}, {"skill": "Subterfugio", "name": "Seducción"}],
                "virtues": {},
                "merits_flaws": "Contactos (Prensa de arte, 2) · Recursos (3) · Defecto: Enemigo en el Sabbat (1).",
            },
            "ambition_desire": "Ambición: Obtener dominio propio en Salamanca. Deseo: Conseguir el archivo sin que el Príncipe lo lea.",
            "touchstones": "Sofía Mendoza (hermana menor, restauradora en el Prado).",
            "quick_pool": 7,
            "general_difficulty": 3,
            "motivations": "Demostrar que su conversión a la Camarilla no fue un error.",
            "notes": "Guarda una llave antigua del sótano del Elíseo.",
            "secret_notes": "Su Sire le envió un mensaje cifrado exigiendo que destruya cualquier mención al 'Códice de San Isidro'.",
            "graph_x": -180,
            "graph_y": -110,
        },
        {
            "role": "pc",
            "name": "Mateo Navarro",
            "alias": "El Forense",
            "player_name": "Carlos",
            "clan": "Malkavian",
            "sect": "Camarilla",
            "generation": "13.ª",
            "predator_type": "Sanguijuela",
            "concept": "Médico forense que escucha el latido de los muertos",
            "sire": "Inés del Barrio",
            "nature_demeanor": "Analítico",
            "threat_level": "Media",
            "status": "Activo",
            "is_secret": 0,
            "health_max": 7,
            "health_superficial": 0,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 8,
            "willpower_superficial": 1,
            "willpower_aggravated": 0,
            "hunger": 1,
            "blood_potency": 1,
            "blood_pool": 10,
            "blood_pool_max": 10,
            "humanity": 8,
            "stains": 0,
            "disciplines": [
                {"name": "Auspex", "level": 3},
                {"name": "Ofuscación", "level": 2},
                {"name": "Dominación", "level": 1},
            ],
            "traits": {
                "attributes": {"Fuerza": 2, "Destreza": 2, "Resistencia": 3, "Carisma": 2, "Manipulación": 2, "Compostura": 4, "Inteligencia": 4, "Astucia": 4, "Resolución": 4},
                "skills": {"Armas de Fuego": 1, "Conducir": 1, "Sigilo": 2, "Callejeo": 1, "Perspicacia": 3, "Subterfugio": 1, "Academicismo": 2, "Ciencia": 3, "Consciencia": 3, "Investigación": 4, "Medicina": 4, "Ocultismo": 2, "Tecnología": 2},
                "specialties": [{"skill": "Medicina", "name": "Forense"}, {"skill": "Investigación", "name": "Escenas del crimen"}],
                "virtues": {},
                "merits_flaws": "Aliado (Médico de guardia, 2) · Refugio (Apartamento cerca de la morgue, 1) · Defecto: Preocupación por los mortales (1).",
            },
            "ambition_desire": "Ambición: Descifrar la Red de la Locura de Madrid. Deseo: Recuperar el cadáver desaparecido del Instituto Anatómico.",
            "touchstones": "Dr. Tomás Herrera (antiguo mentor en la morgue).",
            "quick_pool": 6,
            "general_difficulty": 3,
            "motivations": "Proteger a los mortales olvidados por la ciudad.",
            "notes": "Tiene visiones breves cuando toca objetos bañados en Vitae.",
            "secret_notes": "Una voz de la Red le susurró que 'la llave sangra dentro de la fuente del Ángel Caído'.",
            "graph_x": 0,
            "graph_y": -185,
        },
        {
            "role": "pc",
            "name": "Valeria Cruz",
            "alias": "Brava",
            "player_name": "Lucía",
            "clan": "Brujah",
            "sect": "Anarquista",
            "generation": "11.ª",
            "predator_type": "Gato Callejero",
            "concept": "Mecánica nocturna y antigua boxeadera en Lavapiés",
            "sire": "Julián 'El Martillo' Ríos",
            "nature_demeanor": "Protectora",
            "threat_level": "Alta",
            "status": "Activo",
            "is_secret": 0,
            "health_max": 8,
            "health_superficial": 2,
            "health_aggravated": 1,
            "health_bashing": 0,
            "willpower_max": 6,
            "willpower_superficial": 0,
            "willpower_aggravated": 0,
            "hunger": 3,
            "blood_potency": 2,
            "blood_pool": 11,
            "blood_pool_max": 12,
            "humanity": 6,
            "stains": 2,
            "disciplines": [
                {"name": "Celeridad", "level": 3},
                {"name": "Potencia", "level": 2},
                {"name": "Presencia", "level": 1},
            ],
            "traits": {
                "attributes": {"Fuerza": 4, "Destreza": 3, "Resistencia": 4, "Carisma": 3, "Manipulación": 2, "Compostura": 2, "Inteligencia": 2, "Astucia": 3, "Resolución": 3},
                "skills": {"Armas Cuerpo a Cuerpo": 2, "Atletismo": 3, "Conducir": 3, "Latrocinio": 2, "Pelea": 4, "Sigilo": 2, "Supervivencia": 1, "Callejeo": 3, "Intimidación": 3, "Liderazgo": 1, "Persuasión": 1, "Consciencia": 2, "Tecnología": 2},
                "specialties": [{"skill": "Pelea", "name": "Boxeo"}, {"skill": "Conducir", "name": "Motocicletas"}],
                "virtues": {},
                "merits_flaws": "Contactos (Talleres de Lavapiés, 2) · Rebaño (Gimnasio nocturno, 1) · Defecto: Conocido por la Camarilla (1).",
            },
            "ambition_desire": "Ambición: Mantener Lavapiés fuera de las garras de la Camarilla. Deseo: Encontrar a su contacto desaparecido, Dani.",
            "touchstones": "Marta Orozco (dueña del gimnasio donde entrenaba).",
            "quick_pool": 8,
            "general_difficulty": 3,
            "motivations": "Lealtad a su barrio y odio visceral a los abusos del Príncipe.",
            "notes": "Debe una Prestación Menor a Clara por encubrir su moto tras la persecución.",
            "secret_notes": "Todavía no sabe que Dani vendió coordenadas a la célula de la Segunda Inquisición.",
            "graph_x": 180,
            "graph_y": -110,
        },
        {
            "role": "npc",
            "name": "Doña Beatriz de Montalbán",
            "alias": "La Guardiana del Retiro",
            "player_name": "",
            "clan": "Ventrue",
            "sect": "Camarilla",
            "generation": "8.ª",
            "predator_type": "Sangre Azul",
            "concept": "Senescal impecable y estratega del Elíseo",
            "sire": "Cardenal Rodrigo de Alarcón",
            "nature_demeanor": "Calculadora",
            "threat_level": "Extrema",
            "status": "Activo",
            "is_secret": 0,
            "health_max": 8,
            "health_superficial": 0,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 9,
            "willpower_superficial": 0,
            "willpower_aggravated": 0,
            "hunger": 1,
            "blood_potency": 3,
            "blood_pool": 14,
            "blood_pool_max": 15,
            "humanity": 5,
            "stains": 0,
            "disciplines": [
                {"name": "Dominación", "level": 4},
                {"name": "Presencia", "level": 4},
                {"name": "Fortaleza", "level": 3},
            ],
            "traits": {},
            "ambition_desire": "Reclamar la praxis de Madrid si el Príncipe muestra debilidad.",
            "touchstones": "Colección privada de retratos de la Corte de Carlos III.",
            "quick_pool": 9,
            "general_difficulty": 5,
            "motivations": "Preservar la Mascarada a cualquier precio y usar a la coterie como peón desechable.",
            "notes": "Ofrece Prestaciones Menores a cambio de silenciar el escándalo antes del alba.",
            "secret_notes": "Mantiene contacto indirecto con un informante del CNI para desviar la atención hacia los Anarquistas.",
            "graph_x": -220,
            "graph_y": 95,
        },
        {
            "role": "antagonist",
            "name": "Comandante Javier Salgado",
            "alias": "Lanza Cero",
            "player_name": "",
            "clan": "Mortal / SI",
            "sect": "Segunda Inquisición",
            "generation": "Mortal",
            "predator_type": "Cazador táctico",
            "concept": "Oficial de la unidad encubierta 'Operación Lucero'",
            "sire": "",
            "nature_demeanor": "Implacable",
            "threat_level": "Alta",
            "status": "Activo",
            "is_secret": 1,
            "health_max": 7,
            "health_superficial": 0,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 7,
            "willpower_superficial": 0,
            "willpower_aggravated": 0,
            "hunger": 0,
            "blood_potency": 0,
            "blood_pool": 0,
            "blood_pool_max": 0,
            "humanity": 6,
            "stains": 0,
            "disciplines": [
                {"name": "Fe Verdadera / Equipo Térmico", "level": 2},
            ],
            "traits": {},
            "ambition_desire": "Identificar el refugio principal de la Camarilla antes de fin de mes.",
            "touchstones": "Su fe en el protocolo de contención nacional.",
            "quick_pool": 7,
            "general_difficulty": 4,
            "motivations": "No subestima a los 'blancos nocturnos'; evita el combate abierto si no tiene ventaja térmica.",
            "notes": "Vigilado únicamente por drones con cámaras infrarrojas sobre el Retiro.",
            "secret_notes": "Tiene en su poder una copia intacta del vídeo de la galería y prepara una emboscada con munición incendiaria.",
            "graph_x": 220,
            "graph_y": 95,
        },
        {
            "role": "antagonist",
            "name": "Soren 'El Alquimista'",
            "alias": "Cuervo de Cristal",
            "player_name": "",
            "clan": "Sangre Débil",
            "sect": "Independiente",
            "generation": "14.ª",
            "predator_type": "Mercader",
            "concept": "Contrabandista de fórmulas de Sangre Débil",
            "sire": "Desconocido",
            "nature_demeanor": "Esquivo",
            "threat_level": "Media",
            "status": "Desaparecido",
            "is_secret": 0,
            "health_max": 5,
            "health_superficial": 0,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 5,
            "willpower_superficial": 1,
            "willpower_aggravated": 0,
            "hunger": 2,
            "blood_potency": 0,
            "blood_pool": 6,
            "blood_pool_max": 10,
            "humanity": 7,
            "stains": 0,
            "disciplines": [
                {"name": "Alquimia de Sangre Débil", "level": 3},
            ],
            "traits": {},
            "ambition_desire": "Vender su nueva fórmula 'Ceniza Fría' al mejor postor.",
            "touchstones": "Un pequeño invernadero clandestino en Carabanchel.",
            "quick_pool": 5,
            "general_difficulty": 3,
            "motivations": "Sobrevivir entre la Camarilla y la Segunda Inquisición.",
            "notes": "Última vez visto saliendo por la puerta trasera de la galería durante el ataque.",
            "secret_notes": "Creó la fórmula que permite ocultar el frío corporal ante cámaras térmicas por 10 minutos.",
            "graph_x": 0,
            "graph_y": 200,
        },
        {
            "role": "npc",
            "name": "Sheriff Marcos Serrano",
            "alias": "La Mano del Príncipe",
            "player_name": "",
            "clan": "Nosferatu",
            "sect": "Camarilla",
            "generation": "9.ª",
            "predator_type": "Carroñero",
            "concept": "Ejecutor pragmático que desapareció hace tres noches",
            "sire": "Abuelo Mateo",
            "nature_demeanor": "Estoico",
            "threat_level": "Alta",
            "status": "Desaparecido",
            "is_secret": 0,
            "health_max": 8,
            "health_superficial": 3,
            "health_aggravated": 0,
            "health_bashing": 0,
            "willpower_max": 7,
            "willpower_superficial": 0,
            "willpower_aggravated": 0,
            "hunger": 2,
            "blood_potency": 2,
            "blood_pool": 12,
            "blood_pool_max": 13,
            "humanity": 6,
            "stains": 0,
            "disciplines": [
                {"name": "Ofuscación", "level": 4},
                {"name": "Animalismo", "level": 3},
                {"name": "Potencia", "level": 3},
            ],
            "traits": {},
            "ambition_desire": "Limpiar las alcantarillas de intrusos.",
            "touchstones": "La colonia de cuervos que anida junto a la Puerta de Alcalá.",
            "quick_pool": 8,
            "general_difficulty": 4,
            "motivations": "Honor silencioso: solo obedecía al Príncipe mientras no sacrificara a su clan.",
            "notes": "Dejó un sello de cera rota con un murciélago en el despacho de la galería.",
            "secret_notes": "Está oculto y herido bajo el Palacio de Cristal tras sobrevivir a una emboscada de Salgado.",
            "graph_x": -10,
            "graph_y": 25,
        },
    ]

    char_ids: dict[str, int] = {}
    for ch in characters_seed:
        cur = conn.execute(
            """
            INSERT INTO characters (
                chronicle_id, role, name, alias, player_name, clan, sect, generation,
                predator_type, concept, sire, nature_demeanor, threat_level, status,
                is_secret, health_max, health_superficial, health_aggravated, health_bashing,
                willpower_max, willpower_superficial, willpower_aggravated, hunger,
                blood_potency, blood_pool, blood_pool_max, humanity, stains,
                disciplines_json, traits_json, ambition_desire, touchstones,
                quick_pool, general_difficulty, motivations, notes, secret_notes,
                graph_x, graph_y, created_at, updated_at
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            (
                cid,
                ch["role"],
                ch["name"],
                ch["alias"],
                ch["player_name"],
                ch["clan"],
                ch["sect"],
                ch["generation"],
                ch["predator_type"],
                ch["concept"],
                ch["sire"],
                ch["nature_demeanor"],
                ch["threat_level"],
                ch["status"],
                ch["is_secret"],
                ch["health_max"],
                ch["health_superficial"],
                ch["health_aggravated"],
                ch["health_bashing"],
                ch["willpower_max"],
                ch["willpower_superficial"],
                ch["willpower_aggravated"],
                ch["hunger"],
                ch["blood_potency"],
                ch["blood_pool"],
                ch["blood_pool_max"],
                ch["humanity"],
                ch["stains"],
                json.dumps(ch["disciplines"], ensure_ascii=False),
                json.dumps(ch["traits"], ensure_ascii=False),
                ch["ambition_desire"],
                ch["touchstones"],
                ch["quick_pool"],
                ch["general_difficulty"],
                ch["motivations"],
                ch["notes"],
                ch["secret_notes"],
                ch["graph_x"],
                ch["graph_y"],
                now,
                now,
            ),
        )
        char_ids[ch["name"]] = cur.lastrowid

    clara = char_ids["Clara Mendoza"]
    mateo = char_ids["Mateo Navarro"]
    valeria = char_ids["Valeria Cruz"]
    beatriz = char_ids["Doña Beatriz de Montalbán"]
    salgado = char_ids["Comandante Javier Salgado"]
    soren = char_ids["Soren 'El Alquimista'"]
    marcos = char_ids["Sheriff Marcos Serrano"]

    # Partida (story) y Sesiones (sessions) creadas antes de escenas
    st1_cur = conn.execute(
        """
        INSERT INTO stories (
            chronicle_id, story_number, title, status, synopsis, themes,
            notes, is_secret, secret_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cid,
            1,
            "Sangre en el Retiro",
            "En curso",
            "La coterie intenta contener la brecha de la galería y encontrar al Sheriff Serrano antes de que la Segunda Inquisición asalte el Retiro.",
            "Intriga urbana, paranoia, preservación de la Mascarada",
            "",
            0,
            "El Códice de San Isidro es la verdadera causa de la redada.",
            now,
            now,
        ),
    )
    story1_id = st1_cur.lastrowid

    s1_cur = conn.execute(
        """
        INSERT INTO sessions (
            chronicle_id, story_id, session_number, title, play_date, in_game_date,
            recap, highlights, next_hooks, xp_awarded, xp_notes,
            is_secret, secret_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cid,
            story1_id,
            1,
            "Cenizas en la Galería",
            "2026-12-20",
            "Noche del 13 de noviembre de 2026",
            "La coterie llegó a la Galería Velázquez tras una alerta silenciosa. Recuperaron el disco dañado y el sello roto del Sheriff antes de escapar por el alcantarillado.",
            "Valeria encubrió la matrícula de su moto gracias a Clara (Prestación Menor). Mateo identificó sangre de Nosferatu en el sello.",
            "El Elíseo del Palace convoca audiencia en 48 horas; alguien filtró el vídeo en la red oscura.",
            2,
            "2 PX base por asistencia y contención inicial.",
            0,
            "El Códice de San Isidro fue movido antes de la redada.",
            now,
            now,
        ),
    )
    sess1_id = s1_cur.lastrowid

    s2_cur = conn.execute(
        """
        INSERT INTO sessions (
            chronicle_id, story_id, session_number, title, play_date, in_game_date,
            recap, highlights, next_hooks, xp_awarded, xp_notes,
            is_secret, secret_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cid,
            story1_id,
            2,
            "Audiencia en el Elíseo",
            "2026-12-27",
            "Noche del 14 de noviembre de 2026",
            "La Senescal convoca de urgencia a la coterie en el Palace mientras Operación Lucero rodea el Retiro.",
            "",
            "Localizar al Sheriff Serrano y asegurar la fórmula de Soren antes del alba.",
            0,
            "",
            0,
            "",
            now,
            now,
        ),
    )
    sess2_id = s2_cur.lastrowid
    sess_by_num = {1: sess1_id, 2: sess2_id}

    # Escenas
    scenes_seed = [
        (
            1,
            1,
            "Cenizas en la Galería Velázquez",
            "Galería de Arte Velázquez, Barrio de Salamanca",
            "Investigación",
            "Completada",
            "Olor a ozono, cristal roto bajo los zapatos y el zumbido distante de sirenas policiales.",
            "Asegurar las cámaras de seguridad antes de que llegue la policía científica.",
            "Un guardia mortal todavía agoniza y recuerda la silueta sombría de Clara.",
            "La coterie recuperó el disco duro dañado y encontró un sello de cera roto del Sheriff.",
            "Lograron salir por la alcantarilla dejando la pista de una furgoneta blanca sin matrícula.",
            0,
            "Las imágenes de la cámara exterior ya fueron interceptadas por Operación Lucero.",
            [clara, mateo, valeria],
        ),
        (
            2,
            1,
            "Audiencia en el Elíseo de Neptuno",
            "Salón privado del Hotel Palace (Elíseo)",
            "Social",
            "En curso",
            "Piano de cola en penumbra, copas de cristal carmesí intactas y miradas afiladas de Arpias.",
            "Convencer a Doña Beatriz de que la brecha está contenida y negociar tiempo.",
            "Un Toreador acusa públicamente a Valeria de haber introducido anarquistas en el distrito.",
            "La Senescal concede 48 horas para localizar al Sheriff Serrano y destruir el vídeo.",
            "",
            0,
            "Beatriz quiere que la coterie fracase parcialmente para forzar la caída del Príncipe.",
            [clara, mateo, valeria, beatriz],
        ),
        (
            2,
            2,
            "La Fuente del Ángel Caído",
            "Parque del Retiro — 02:30 de la madrugada",
            "Acción / Terror",
            "Planeada",
            "Niebla fría sobre el estanque, murmullos entre los cipreses y el brillo verde de drones lejanos.",
            "Seguir el rastro de sangre del Sheriff Serrano y contactar con Soren.",
            "Equipo táctico de la Segunda Inquisición vigilando los perímetros con sensores térmicos.",
            "Posible alianza frágil con Soren para usar Ceniza Fría y burlar los drones.",
            "",
            1,
            "El Comandante Salgado coordina la redada desde una furgoneta aparcada en Alfonso XII.",
            [clara, mateo, valeria, soren, marcos, salgado],
        ),
    ]

    demo_positions = [(-260.0, -20.0), (0.0, -20.0), (260.0, -20.0)]
    scene_ids: list[int] = []
    for idx, sc in enumerate(scenes_seed):
        gx, gy = demo_positions[idx] if idx < len(demo_positions) else (idx * 220.0, 0.0)
        cur = conn.execute(
            """
            INSERT INTO scenes (
                chronicle_id, session_id, session_number, scene_order, title, location, scene_type,
                status, mood_sensory, objectives, complications, summary, resolution,
                is_secret, secret_notes, character_ids_json, graph_x, graph_y, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cid,
                sess_by_num.get(sc[0]),
                sc[0],
                sc[1],
                sc[2],
                sc[3],
                sc[4],
                sc[5],
                sc[6],
                sc[7],
                sc[8],
                sc[9],
                sc[10],
                sc[11],
                sc[12],
                json.dumps(sc[13], ensure_ascii=False),
                gx,
                gy,
                now,
                now,
            ),
        )
        scene_ids.append(cur.lastrowid)

    if len(scene_ids) >= 3:
        for src_id, tgt_id, ltype, lbl, cond in [
            (scene_ids[0], scene_ids[1], "Secuencia", "Tras inspeccionar la galería", ""),
            (scene_ids[1], scene_ids[2], "Pista / Investigación", "Sello de cera del Sheriff", "Si investigan el rastro"),
        ]:
            conn.execute(
                """
                INSERT INTO scene_links (
                    chronicle_id, source_id, target_id, link_type, label,
                    condition_text, bidirectional, is_secret, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', ?, ?)
                """,
                (cid, src_id, tgt_id, ltype, lbl, cond, now, now),
            )

    # Puntos clave
    keypoints_seed = [
        (
            scene_ids[0],
            "Pista",
            "Sello de cera del Sheriff Serrano",
            "Hallado bajo la vitrina destrozada de la galería. Indica que Serrano estaba dentro durante la redada.",
            "Revelado",
            "Alta",
            0,
            "El borde del sello lleva rastros de sangre de Nosferatu mezclada con ceniza química.",
            [marcos, mateo],
            "",
            "",
            "",
        ),
        (
            scene_ids[0],
            "Ruptura de Mascarada",
            "Vídeo filtrado en red oscura",
            "Un archivo de 18 segundos muestra un salto sobrehumano y sombras antinaturales en el callejón.",
            "Sospechado",
            "Crítica",
            0,
            "El archivo original tiene una marca de agua del teléfono de Dani, el contacto de Valeria.",
            [clara, valeria, salgado],
            "",
            "",
            "",
        ),
        (
            scene_ids[1],
            "Prestación",
            "Prestación Menor: Valeria → Clara",
            "Clara borró el registro de la moto de Valeria del archivo policial de tráfico.",
            "Revelado",
            "Media",
            0,
            "",
            [valeria, clara],
            "Menor",
            "Valeria Cruz",
            "Clara Mendoza",
        ),
        (
            scene_ids[2],
            "Secreto",
            "Fórmula 'Ceniza Fría'",
            "Soren desarrolló un brebaje de Alquimia de Sangre Débil que anula la firma térmica y el rubor de la vida.",
            "Oculto",
            "Alta",
            1,
            "Si la Camarilla descubre que funciona, querrán capturar vivo a Soren.",
            [soren, salgado],
            "",
            "",
            "",
        ),
        (
            scene_ids[1],
            "Punto Clave",
            "El ultimátum de 48 horas",
            "Doña Beatriz exige la cabeza del responsable antes del alba del viernes.",
            "Revelado",
            "Alta",
            0,
            "Si fallan, proclamará una Caza de Sangre sobre el barrio de Lavapiés como distracción.",
            [beatriz, clara, mateo, valeria],
            "",
            "",
            "",
        ),
    ]

    for kp in keypoints_seed:
        conn.execute(
            """
            INSERT INTO key_points (
                chronicle_id, scene_id, category, title, description, visibility,
                importance, is_secret, secret_notes, character_ids_json,
                boon_type, boon_debtor, boon_creditor, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cid,
                kp[0],
                kp[1],
                kp[2],
                kp[3],
                kp[4],
                kp[5],
                kp[6],
                kp[7],
                json.dumps(kp[8], ensure_ascii=False),
                kp[9],
                kp[10],
                kp[11],
                now,
                now,
            ),
        )

    # Relojes
    clocks_seed = [
        (
            "Presión de la Segunda Inquisición",
            "Al completarse, Operación Lucero lanza un asalto coordinado sobre el refugio de Salamanca.",
            "Amenaza",
            6,
            2,
            "Activo",
            0,
        ),
        (
            "Caída del Príncipe",
            "Mide las maniobras ocultas de Doña Beatriz para deponer al Príncipe en el próximo Elíseo.",
            "Intriga",
            8,
            3,
            "Activo",
            1,
        ),
    ]
    for clk in clocks_seed:
        conn.execute(
            """
            INSERT INTO clocks (
                chronicle_id, title, description, clock_type, segments_total,
                segments_filled, status, is_secret, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (cid, *clk, now, now),
        )

    # Relaciones
    rels_seed = [
        (clara, mateo, "Coterie", "Confianza frágil", 3, 1, 0, "Comparten las investigaciones de la galería."),
        (mateo, valeria, "Coterie", "Compañeros de noche", 2, 1, 0, "Mateo la curó tras la huida de Salamanca."),
        (clara, valeria, "Prestación", "Deuda Menor", 2, 0, 0, "Valeria le debe un favor por encubrir su moto."),
        (beatriz, clara, "Rival", "Presión del Elíseo", 3, 0, 0, "Beatriz exige resultados inmediatos o retirará su favor."),
        (clara, marcos, "Aliado", "Búsqueda común", 2, 1, 0, "El Sheriff la ayudó al llegar a la ciudad."),
        (salgado, marcos, "Enemigo", "Cazador vs presa", 4, 0, 1, "Salgado hirió a Marcos durante la emboscada del Retiro."),
        (soren, salgado, "Sospecha", "Objetivo prioritario", 3, 0, 1, "La SI rastrea el laboratorio clandestino de Soren."),
        (valeria, soren, "Aliado", "Contacto callejero", 2, 1, 0, "Valeria conoce el taller donde Soren recoge suministros."),
    ]
    for rel in rels_seed:
        conn.execute(
            """
            INSERT INTO relationships (
                chronicle_id, source_id, target_id, rel_type, label, strength,
                bidirectional, is_secret, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (cid, *rel, now, now),
        )

    # Tirada de ejemplo
    sample_roll = {
        "mode": "v5_pool",
        "edition": "V5",
        "pool": 6,
        "hunger": 2,
        "difficulty": 3,
        "hunger_count": 2,
        "normal_count": 4,
        "normal_dice": [7, 4, 8, 2],
        "hunger_dice": [9, 6],
        "normal_tens": 0,
        "hunger_tens": 0,
        "critical_pairs": 0,
        "base_successes": 4,
        "bonus_successes": 0,
        "successes": 4,
        "margin": 1,
        "hunger_ones": 0,
        "is_success": True,
        "outcome": "success",
        "outcome_label": "Éxito",
        "willpower_rerolled": False,
        "rerolled_indices": [],
    }
    conn.execute(
        """
        INSERT INTO dice_rolls (
            chronicle_id, character_id, character_name, scene_id, mode, edition,
            label, pool, hunger, difficulty, result_json, is_secret, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cid,
            mateo,
            "Mateo Navarro",
            scene_ids[0],
            "v5_pool",
            "V5",
            "Astucia + Investigación (sello de cera)",
            6,
            2,
            3,
            json.dumps(sample_roll, ensure_ascii=False),
            0,
            now,
        ),
    )

    # Dominios de ejemplo
    domains_seed = [
        (
            "Barrio de Salamanca",
            "Distrito / Dominio",
            beatriz,
            "Doña Beatriz de Montalbán",
            3,
            "Bajo presión",
            "Galerías de arte, hoteles de lujo y embajadas. Terreno principal de la Camarilla.",
            "Brecha en la Galería Velázquez y vigilancia de drones térmicos.",
            "",
            0,
            "La Senescal busca un chivo expiatorio.",
        ),
        (
            "Parque del Retiro",
            "Coto de Caza",
            marcos,
            "Sheriff Marcos Serrano",
            2,
            "Inestable",
            "Jardines históricos y túneles antiguos bajo el Palacio de Cristal.",
            "Paradero desconocido del Sheriff y posible emboscada de Operación Lucero.",
            "",
            0,
            "Refugio improvisado del Sheriff bajo el sótano del estanque.",
        ),
    ]
    for dom in domains_seed:
        conn.execute(
            """
            INSERT INTO domains (
                chronicle_id, name, domain_type, controller_id, controller_name,
                hunting_difficulty, masquerade_status, description, conflicts,
                map_image_url, is_secret, secret_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (cid, *dom, now, now),
        )


# ---------------------------------------------------------------------------
# Crónicas
# ---------------------------------------------------------------------------


def list_chronicles(db_path: Path | str = DEFAULT_DB_PATH) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT c.*,
                   (SELECT COUNT(*) FROM characters WHERE chronicle_id = c.id AND role = 'pc') AS pc_count,
                   (SELECT COUNT(*) FROM characters WHERE chronicle_id = c.id AND role IN ('npc', 'antagonist')) AS npc_count,
                   (SELECT COUNT(*) FROM scenes WHERE chronicle_id = c.id) AS scene_count,
                   (SELECT COUNT(*) FROM key_points WHERE chronicle_id = c.id) AS key_point_count
            FROM chronicles c
            ORDER BY c.updated_at DESC, c.id DESC
            """
        ).fetchall()
        return [serialize_chronicle(r) for r in rows]


def get_chronicle(db_path: Path | str, chronicle_id: int) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        return serialize_chronicle(row) if row else None


VALID_EDITIONS = ("V5", "V20", "VDA20")


def create_chronicle(db_path: Path | str, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la crónica es obligatorio.")
    edition = str(payload.get("edition", "V5")).upper()
    if edition not in VALID_EDITIONS:
        raise ValueError("La edición debe ser 'V5', 'V20' o 'VDA20'.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO chronicles (title, edition, setting, synopsis, tenets, current_session, map_image_url, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                edition,
                str(payload.get("setting", "")).strip(),
                str(payload.get("synopsis", "")).strip(),
                str(payload.get("tenets", "")).strip(),
                max(1, _to_int(payload.get("current_session"), 1)),
                str(payload.get("map_image_url", "")).strip(),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (cur.lastrowid,)).fetchone()
        seed_template = str(payload.get("seed_template", "")).strip()
        if seed_template in ("toledo_vda20", "sevilla_v20", "madrid_v5"):
            _apply_seed_template(conn, cur.lastrowid, seed_template, now)
        conn.commit()
        return serialize_chronicle(row)


def update_chronicle(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la crónica es obligatorio.")
        edition = str(payload.get("edition", existing["edition"])).upper()
        if edition not in VALID_EDITIONS:
            raise ValueError("La edición debe ser 'V5', 'V20' o 'VDA20'.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE chronicles
            SET title = ?, edition = ?, setting = ?, synopsis = ?, tenets = ?,
                current_session = ?, map_image_url = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                title,
                edition,
                str(payload.get("setting", existing["setting"])).strip(),
                str(payload.get("synopsis", existing["synopsis"])).strip(),
                str(payload.get("tenets", existing["tenets"])).strip(),
                max(1, _to_int(payload.get("current_session"), existing["current_session"])),
                str(payload.get("map_image_url", existing["map_image_url"])).strip(),
                now,
                chronicle_id,
            ),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


def delete_chronicle(db_path: Path | str, chronicle_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM chronicles WHERE id = ?", (chronicle_id,))
        conn.commit()
        return cur.rowcount > 0


def _touch_chronicle(conn: sqlite3.Connection, chronicle_id: int) -> None:
    conn.execute("UPDATE chronicles SET updated_at = ? WHERE id = ?", (_now_iso(), chronicle_id))


def get_overview(db_path: Path | str, chronicle_id: int) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        ch = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not ch:
            return None
        characters = [
            serialize_character(r)
            for r in conn.execute(
                "SELECT * FROM characters WHERE chronicle_id = ? ORDER BY role ASC, name COLLATE NOCASE ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        scenes = [
            serialize_scene(r)
            for r in conn.execute(
                "SELECT * FROM scenes WHERE chronicle_id = ? ORDER BY session_number DESC, scene_order ASC, id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        scene_links = [
            serialize_scene_link(r)
            for r in conn.execute(
                "SELECT * FROM scene_links WHERE chronicle_id = ? ORDER BY id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        key_points = [
            serialize_key_point(r)
            for r in conn.execute(
                "SELECT * FROM key_points WHERE chronicle_id = ? ORDER BY id DESC",
                (chronicle_id,),
            ).fetchall()
        ]
        clocks = [
            serialize_clock(r)
            for r in conn.execute(
                "SELECT * FROM clocks WHERE chronicle_id = ? ORDER BY id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        relationships = [
            serialize_relationship(r)
            for r in conn.execute(
                "SELECT * FROM relationships WHERE chronicle_id = ? ORDER BY id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        rolls = [
            serialize_roll(r)
            for r in conn.execute(
                "SELECT * FROM dice_rolls WHERE chronicle_id = ? ORDER BY id DESC LIMIT 100",
                (chronicle_id,),
            ).fetchall()
        ]
        stories = [
            serialize_story(r)
            for r in conn.execute(
                "SELECT * FROM stories WHERE chronicle_id = ? ORDER BY story_number DESC, id DESC",
                (chronicle_id,),
            ).fetchall()
        ]
        sessions = [
            serialize_session(r)
            for r in conn.execute(
                "SELECT * FROM sessions WHERE chronicle_id = ? ORDER BY session_number DESC, id DESC",
                (chronicle_id,),
            ).fetchall()
        ]
        domains = [
            serialize_domain(r)
            for r in conn.execute(
                "SELECT * FROM domains WHERE chronicle_id = ? ORDER BY name COLLATE NOCASE ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        combat_entries = [
            serialize_combat_entry(r)
            for r in conn.execute(
                "SELECT * FROM combat_entries WHERE chronicle_id = ? ORDER BY initiative DESC, sort_order ASC, id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        map_pins = [
            serialize_map_pin(r)
            for r in conn.execute(
                "SELECT * FROM map_pins WHERE chronicle_id = ? ORDER BY id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        codex_entries = [
            serialize_codex_entry(r)
            for r in conn.execute(
                "SELECT * FROM codex_entries WHERE chronicle_id = ? ORDER BY show_on_mesa DESC, title COLLATE NOCASE ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        whispers = [
            serialize_whisper(r)
            for r in conn.execute(
                "SELECT * FROM whispers WHERE chronicle_id = ? ORDER BY id DESC LIMIT 100",
                (chronicle_id,),
            ).fetchall()
        ]
        blood_bonds = [
            serialize_blood_bond(r)
            for r in conn.execute(
                "SELECT * FROM blood_bonds WHERE chronicle_id = ? ORDER BY bond_level DESC, id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        hunt_logs = [
            serialize_hunt_log(r)
            for r in conn.execute(
                "SELECT * FROM hunt_logs WHERE chronicle_id = ? ORDER BY id DESC LIMIT 50",
                (chronicle_id,),
            ).fetchall()
        ]
        rumors = [
            serialize_rumor(r)
            for r in conn.execute(
                "SELECT * FROM rumors WHERE chronicle_id = ? ORDER BY show_on_mesa DESC, id DESC",
                (chronicle_id,),
            ).fetchall()
        ]
        downtime_projects = [
            serialize_downtime(r)
            for r in conn.execute(
                "SELECT * FROM downtime_projects WHERE chronicle_id = ? ORDER BY id DESC",
                (chronicle_id,),
            ).fetchall()
        ]
        night_alerts = [
            serialize_night_alert(r)
            for r in conn.execute(
                "SELECT * FROM night_alerts WHERE chronicle_id = ? ORDER BY target_night ASC, target_time ASC, id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        map_zones = [
            serialize_map_zone(r)
            for r in conn.execute(
                "SELECT * FROM map_zones WHERE chronicle_id = ? ORDER BY id ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        items = [
            serialize_chronicle_item(r)
            for r in conn.execute(
                "SELECT * FROM chronicle_items WHERE chronicle_id = ? ORDER BY name COLLATE NOCASE ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        locations = [
            serialize_location(r)
            for r in conn.execute(
                "SELECT * FROM locations WHERE chronicle_id = ? ORDER BY name COLLATE NOCASE ASC",
                (chronicle_id,),
            ).fetchall()
        ]
        trash_count = int(
            conn.execute(
                "SELECT COUNT(*) FROM trash_items WHERE chronicle_id = ?",
                (chronicle_id,),
            ).fetchone()[0]
        )
        return {
            "chronicle": serialize_chronicle(ch),
            "characters": characters,
            "scenes": scenes,
            "scene_links": scene_links,
            "key_points": key_points,
            "clocks": clocks,
            "relationships": relationships,
            "rolls": rolls,
            "stories": stories,
            "sessions": sessions,
            "domains": domains,
            "locations": locations,
            "combat_entries": combat_entries,
            "map_pins": map_pins,
            "map_zones": map_zones,
            "codex_entries": codex_entries,
            "whispers": whispers,
            "blood_bonds": blood_bonds,
            "hunt_logs": hunt_logs,
            "rumors": rumors,
            "downtime_projects": downtime_projects,
            "night_alerts": night_alerts,
            "items": items,
            "trash_count": trash_count,
        }


def get_public_table_view(
    db_path: Path | str,
    chronicle_id: int,
    character_id: int | None = None,
) -> dict[str, Any] | None:
    """Devuelve datos públicos filtrados para la vista de jugadores (/mesa), sin secretos."""
    overview = get_overview(db_path, chronicle_id)
    if not overview:
        return None

    def _strip_secret(item: dict[str, Any]) -> dict[str, Any]:
        clean = dict(item)
        clean.pop("secret_notes", None)
        clean.pop("is_secret", None)
        return clean

    visible_chars = [_strip_secret(c) for c in overview["characters"] if not c.get("is_secret")]
    visible_char_ids = {c["id"] for c in visible_chars}

    visible_scenes = []
    for s in overview["scenes"]:
        if s.get("is_secret"):
            continue
        sc = _strip_secret(s)
        sc["character_ids"] = [cid for cid in sc.get("character_ids", []) if cid in visible_char_ids]
        visible_scenes.append(sc)

    visible_kps = []
    for k in overview["key_points"]:
        if k.get("is_secret") or k.get("visibility") == "Oculto":
            continue
        kp = _strip_secret(k)
        kp["character_ids"] = [cid for cid in kp.get("character_ids", []) if cid in visible_char_ids]
        visible_kps.append(kp)

    visible_clocks = [_strip_secret(clk) for clk in overview["clocks"] if not clk.get("is_secret")]
    visible_rels = [
        _strip_secret(r)
        for r in overview["relationships"]
        if not r.get("is_secret") and r["source_id"] in visible_char_ids and r["target_id"] in visible_char_ids
    ]
    visible_rolls = [_strip_secret(rl) for rl in overview["rolls"] if not rl.get("is_secret")][:20]
    visible_stories = [_strip_secret(st) for st in overview.get("stories", []) if not st.get("is_secret")]
    visible_domains = [_strip_secret(d) for d in overview["domains"] if not d.get("is_secret")]
    visible_locations = []
    for loc in overview.get("locations", []):
        if loc.get("is_secret"):
            continue
        clean_loc = _strip_secret(loc)
        clean_loc["character_ids"] = [cid for cid in clean_loc.get("character_ids", []) if cid in visible_char_ids]
        visible_locations.append(clean_loc)
    visible_pins = [_strip_secret(p) for p in overview["map_pins"] if not p.get("is_secret")]
    visible_zones = [_strip_secret(z) for z in overview.get("map_zones", []) if not z.get("is_secret")]
    handouts = [
        _strip_secret(e)
        for e in overview["codex_entries"]
        if e.get("show_on_mesa") and not e.get("is_secret")
    ]
    visible_bonds = [
        _strip_secret(b)
        for b in overview["blood_bonds"]
        if not b.get("is_secret") and b["thrall_id"] in visible_char_ids and b["regnant_id"] in visible_char_ids
    ]
    player_whispers = []
    if character_id:
        player_whispers = [
            w for w in overview["whispers"]
            if w.get("target_character_id") == int(character_id)
        ][:20]

    # Combate público (sin enemigos secretos ni notas tácticas privadas del Narrador)
    raw_combat = list(overview.get("combat_entries") or [])
    char_secret_map = {c["id"]: bool(c.get("is_secret")) for c in overview["characters"]}
    turn_idx = int(overview["chronicle"].get("combat_turn_index") or 0)
    active_entry_id = None
    if raw_combat:
        clamped_idx = max(0, min(len(raw_combat) - 1, turn_idx))
        active_entry_id = raw_combat[clamped_idx]["id"]
    visible_combat = []
    for ent in raw_combat:
        ent_cid = ent.get("character_id")
        if ent_cid is not None and char_secret_map.get(ent_cid, False):
            continue
        visible_combat.append(
            {
                "id": ent["id"],
                "character_id": ent_cid,
                "name": ent["name"],
                "role": ent.get("role", "npc"),
                "initiative": ent.get("initiative", 0),
                "celerity_actions": ent.get("celerity_actions", 0),
                "acted": bool(ent.get("acted")),
                "is_current": ent["id"] == active_entry_id,
            }
        )

    public_chronicle = dict(overview["chronicle"])
    public_chronicle.pop("scratchpad", None)
    public_factions = []
    for fac in public_chronicle.get("factions", []):
        if isinstance(fac, dict) and not fac.get("is_secret"):
            clean_fac = dict(fac)
            clean_fac.pop("is_secret", None)
            public_factions.append(clean_fac)
    public_chronicle["factions"] = public_factions

    visible_rumors = []
    for rm in overview.get("rumors", []):
        if rm.get("show_on_mesa") and not rm.get("is_secret"):
            clean_rm = _strip_secret(rm)
            clean_rm.pop("truth_level", None)
            visible_rumors.append(clean_rm)

    return {
        "server_now": _now_iso(),
        "chronicle": public_chronicle,
        "characters": visible_chars,
        "scenes": visible_scenes,
        "key_points": visible_kps,
        "clocks": visible_clocks,
        "relationships": visible_rels,
        "rolls": visible_rolls,
        "stories": visible_stories,
        "domains": visible_domains,
        "locations": visible_locations,
        "map_pins": visible_pins,
        "map_zones": visible_zones,
        "handouts": handouts,
        "blood_bonds": visible_bonds,
        "rumors": visible_rumors,
        "whispers": player_whispers,
        "combat": {
            "active": len(visible_combat) > 0,
            "round": int(overview["chronicle"].get("combat_round") or 1),
            "entries": visible_combat,
        },
    }


# ---------------------------------------------------------------------------
# Personajes (PJs, PNJs, Antagonistas)
# ---------------------------------------------------------------------------


def _default_role_position(conn: sqlite3.Connection, chronicle_id: int) -> tuple[float, float]:
    count = conn.execute(
        "SELECT COUNT(*) FROM characters WHERE chronicle_id = ?",
        (chronicle_id,),
    ).fetchone()[0]
    import math

    angle = (count * 2.39996)  # ángulo áureo
    radius = 120 + (count % 4) * 45
    return round(math.cos(angle) * radius, 1), round(math.sin(angle) * radius, 1)


def create_character(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("El nombre del personaje es obligatorio.")
    role = str(payload.get("role", "npc")).lower()
    if role not in ("pc", "npc", "antagonist"):
        raise ValueError("Rol inválido. Usa 'pc', 'npc' o 'antagonist'.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        gx, gy = _default_role_position(conn, chronicle_id)
        cur = conn.execute(
            """
            INSERT INTO characters (
                chronicle_id, role, name, alias, player_name, clan, sect, generation,
                predator_type, concept, sire, nature_demeanor, threat_level, status,
                is_secret, health_max, health_superficial, health_aggravated, health_bashing,
                willpower_max, willpower_superficial, willpower_aggravated, hunger,
                blood_potency, blood_pool, blood_pool_max, humanity, stains,
                disciplines_json, traits_json, ambition_desire, touchstones,
                quick_pool, general_difficulty, motivations, notes, secret_notes,
                portrait_url, tags, graph_x, graph_y, created_at, updated_at
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            (
                chronicle_id,
                role,
                name,
                str(payload.get("alias", "")).strip(),
                str(payload.get("player_name", "")).strip(),
                str(payload.get("clan", "")).strip(),
                str(payload.get("sect", "")).strip(),
                str(payload.get("generation", "")).strip(),
                str(payload.get("predator_type", "")).strip(),
                str(payload.get("concept", "")).strip(),
                str(payload.get("sire", "")).strip(),
                str(payload.get("nature_demeanor", "")).strip(),
                str(payload.get("threat_level", "Media")).strip(),
                str(payload.get("status", "Activo")).strip(),
                _to_bool(payload.get("is_secret", False)),
                max(1, _to_int(payload.get("health_max"), 7)),
                max(0, _to_int(payload.get("health_superficial"), 0)),
                max(0, _to_int(payload.get("health_aggravated"), 0)),
                max(0, _to_int(payload.get("health_bashing"), 0)),
                max(1, _to_int(payload.get("willpower_max"), 6)),
                max(0, _to_int(payload.get("willpower_superficial"), 0)),
                max(0, _to_int(payload.get("willpower_aggravated"), 0)),
                max(0, min(5, _to_int(payload.get("hunger"), 1))),
                max(0, min(10, _to_int(payload.get("blood_potency"), 1))),
                max(0, _to_int(payload.get("blood_pool"), 10)),
                max(0, _to_int(payload.get("blood_pool_max"), 10)),
                max(0, min(10, _to_int(payload.get("humanity"), 7))),
                max(0, min(10, _to_int(payload.get("stains"), 0))),
                _dump_json(payload.get("disciplines"), []),
                _dump_json(payload.get("traits"), {}),
                str(payload.get("ambition_desire", "")).strip(),
                str(payload.get("touchstones", "")).strip(),
                max(1, min(30, _to_int(payload.get("quick_pool"), 5))),
                max(1, min(10, _to_int(payload.get("general_difficulty"), 3))),
                str(payload.get("motivations", "")).strip(),
                str(payload.get("notes", "")).strip(),
                str(payload.get("secret_notes", "")).strip(),
                str(payload.get("portrait_url", "")).strip(),
                str(payload.get("tags", "")).strip(),
                _to_float(payload.get("graph_x"), gx),
                _to_float(payload.get("graph_y"), gy),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_character(row)


def update_character(db_path: Path | str, character_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        if not existing:
            return None
        name = str(payload.get("name", existing["name"])).strip()
        if not name:
            raise ValueError("El nombre del personaje es obligatorio.")
        role = str(payload.get("role", existing["role"])).lower()
        if role not in ("pc", "npc", "antagonist"):
            raise ValueError("Rol inválido.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE characters
            SET role = ?, name = ?, alias = ?, player_name = ?, clan = ?, sect = ?,
                generation = ?, predator_type = ?, concept = ?, sire = ?, nature_demeanor = ?,
                threat_level = ?, status = ?, is_secret = ?,
                health_max = ?, health_superficial = ?, health_aggravated = ?, health_bashing = ?,
                willpower_max = ?, willpower_superficial = ?, willpower_aggravated = ?,
                hunger = ?, blood_potency = ?, blood_pool = ?, blood_pool_max = ?,
                humanity = ?, stains = ?, disciplines_json = ?, traits_json = ?,
                ambition_desire = ?, touchstones = ?, quick_pool = ?, general_difficulty = ?,
                motivations = ?, notes = ?, secret_notes = ?, portrait_url = ?, tags = ?,
                graph_x = ?, graph_y = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                role,
                name,
                str(payload.get("alias", existing["alias"])).strip(),
                str(payload.get("player_name", existing["player_name"])).strip(),
                str(payload.get("clan", existing["clan"])).strip(),
                str(payload.get("sect", existing["sect"])).strip(),
                str(payload.get("generation", existing["generation"])).strip(),
                str(payload.get("predator_type", existing["predator_type"])).strip(),
                str(payload.get("concept", existing["concept"])).strip(),
                str(payload.get("sire", existing["sire"])).strip(),
                str(payload.get("nature_demeanor", existing["nature_demeanor"])).strip(),
                str(payload.get("threat_level", existing["threat_level"])).strip(),
                str(payload.get("status", existing["status"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                max(1, _to_int(payload.get("health_max"), existing["health_max"])),
                max(0, _to_int(payload.get("health_superficial"), existing["health_superficial"])),
                max(0, _to_int(payload.get("health_aggravated"), existing["health_aggravated"])),
                max(0, _to_int(payload.get("health_bashing"), existing["health_bashing"])),
                max(1, _to_int(payload.get("willpower_max"), existing["willpower_max"])),
                max(0, _to_int(payload.get("willpower_superficial"), existing["willpower_superficial"])),
                max(0, _to_int(payload.get("willpower_aggravated"), existing["willpower_aggravated"])),
                max(0, min(5, _to_int(payload.get("hunger"), existing["hunger"]))),
                max(0, min(10, _to_int(payload.get("blood_potency"), existing["blood_potency"]))),
                max(0, _to_int(payload.get("blood_pool"), existing["blood_pool"])),
                max(0, _to_int(payload.get("blood_pool_max"), existing["blood_pool_max"])),
                max(0, min(10, _to_int(payload.get("humanity"), existing["humanity"]))),
                max(0, min(10, _to_int(payload.get("stains"), existing["stains"]))),
                _dump_json(payload["disciplines"], []) if "disciplines" in payload else existing["disciplines_json"],
                _dump_json(payload["traits"], {}) if "traits" in payload else existing["traits_json"],
                str(payload.get("ambition_desire", existing["ambition_desire"])).strip(),
                str(payload.get("touchstones", existing["touchstones"])).strip(),
                max(1, min(30, _to_int(payload.get("quick_pool"), existing["quick_pool"]))),
                max(1, min(10, _to_int(payload.get("general_difficulty"), existing["general_difficulty"]))),
                str(payload.get("motivations", existing["motivations"])).strip(),
                str(payload.get("notes", existing["notes"])).strip(),
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                str(payload.get("portrait_url", existing["portrait_url"])).strip(),
                str(payload.get("tags", existing["tags"])).strip() if "tags" in payload else existing["tags"],
                _to_float(payload.get("graph_x"), existing["graph_x"]),
                _to_float(payload.get("graph_y"), existing["graph_y"]),
                now,
                character_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        conn.commit()
        return serialize_character(row)


TRACKER_LIMITS: dict[str, tuple[int, int]] = {
    "health_max": (1, 20),
    "health_superficial": (0, 20),
    "health_aggravated": (0, 20),
    "health_bashing": (0, 20),
    "willpower_max": (1, 15),
    "willpower_superficial": (0, 15),
    "willpower_aggravated": (0, 15),
    "hunger": (0, 5),
    "blood_potency": (0, 10),
    "blood_pool": (0, 50),
    "blood_pool_max": (0, 50),
    "humanity": (0, 10),
    "stains": (0, 10),
}

PUBLIC_TRACKER_FIELDS: tuple[str, ...] = (
    "health_superficial",
    "health_aggravated",
    "health_bashing",
    "willpower_superficial",
    "willpower_aggravated",
    "hunger",
    "blood_pool",
)


def patch_public_pc_trackers(
    db_path: Path | str,
    chronicle_id: int,
    character_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    """Permite a un jugador en /mesa editar solo sus marcadores operativos (sin secretos)."""
    filtered = {k: payload[k] for k in PUBLIC_TRACKER_FIELDS if k in payload}
    if not filtered:
        raise ValueError("No se proporcionaron marcadores permitidos (sangre, ansia, voluntad o heridas).")

    with get_connection(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM characters WHERE id = ? AND chronicle_id = ?",
            (character_id, chronicle_id),
        ).fetchone()
        if not existing:
            return None
        if existing["role"] != "pc" or bool(existing["is_secret"]):
            raise PermissionError("Solo los personajes jugadores visibles pueden editar sus marcadores desde /mesa.")

        hmax = max(1, int(existing["health_max"] or 7))
        wmax = max(1, int(existing["willpower_max"] or 6))
        bp_max = max(0, int(existing["blood_pool_max"] or 0))

        h_agg = int(existing["health_aggravated"] or 0)
        h_sup = int(existing["health_superficial"] or 0)
        h_bash = int(existing["health_bashing"] or 0)
        w_agg = int(existing["willpower_aggravated"] or 0)
        w_sup = int(existing["willpower_superficial"] or 0)
        hunger = int(existing["hunger"] or 0)
        blood_pool = int(existing["blood_pool"] or 0)

        if "health_aggravated" in filtered:
            h_agg = max(0, min(hmax, _to_int(filtered["health_aggravated"], h_agg)))
        if "health_superficial" in filtered:
            h_sup = max(0, min(hmax, _to_int(filtered["health_superficial"], h_sup)))
        if "health_bashing" in filtered:
            h_bash = max(0, min(hmax, _to_int(filtered["health_bashing"], h_bash)))
        # Clampear salud respetando prioridad: agravado > letal/superficial > contundente
        h_sup = min(h_sup, max(0, hmax - h_agg))
        h_bash = min(h_bash, max(0, hmax - h_agg - h_sup))

        if "willpower_aggravated" in filtered:
            w_agg = max(0, min(wmax, _to_int(filtered["willpower_aggravated"], w_agg)))
        if "willpower_superficial" in filtered:
            w_sup = max(0, min(wmax, _to_int(filtered["willpower_superficial"], w_sup)))
        w_sup = min(w_sup, max(0, wmax - w_agg))

        if "hunger" in filtered:
            hunger = max(0, min(5, _to_int(filtered["hunger"], hunger)))
        if "blood_pool" in filtered:
            blood_pool = max(0, min(bp_max, _to_int(filtered["blood_pool"], blood_pool)))

        now = _now_iso()
        conn.execute(
            """
            UPDATE characters
            SET health_superficial = ?, health_aggravated = ?, health_bashing = ?,
                willpower_superficial = ?, willpower_aggravated = ?,
                hunger = ?, blood_pool = ?, updated_at = ?
            WHERE id = ?
            """,
            (h_sup, h_agg, h_bash, w_sup, w_agg, hunger, blood_pool, now, character_id),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        conn.commit()
        clean = serialize_character(row)
        clean.pop("secret_notes", None)
        clean.pop("is_secret", None)
        return clean


def patch_character_trackers(
    db_path: Path | str,
    character_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    updates: dict[str, int] = {}
    for field, (lo, hi) in TRACKER_LIMITS.items():
        if field in payload:
            updates[field] = max(lo, min(hi, _to_int(payload[field], lo)))
    if not updates:
        raise ValueError("No se proporcionaron marcadores válidos para actualizar.")

    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        if not existing:
            return None
        # Clampear daño acumulado si se reduce health_max o willpower_max
        if "willpower_max" in updates:
            wmax = updates["willpower_max"]
            w_agg = updates.get("willpower_aggravated", int(existing["willpower_aggravated"] or 0))
            w_sup = updates.get("willpower_superficial", int(existing["willpower_superficial"] or 0))
            if w_agg > wmax:
                updates["willpower_aggravated"] = wmax
                updates["willpower_superficial"] = 0
            elif w_agg + w_sup > wmax:
                updates["willpower_superficial"] = max(0, wmax - w_agg)
        if "health_max" in updates:
            hmax = updates["health_max"]
            h_agg = updates.get("health_aggravated", int(existing["health_aggravated"] or 0))
            h_sup = updates.get("health_superficial", int(existing["health_superficial"] or 0))
            h_bash = updates.get("health_bashing", int(existing["health_bashing"] or 0))
            if h_agg > hmax:
                updates["health_aggravated"] = hmax
                updates["health_superficial"] = 0
                updates["health_bashing"] = 0
            elif h_agg + h_sup > hmax:
                updates["health_superficial"] = max(0, hmax - h_agg)
                updates["health_bashing"] = 0
            elif h_agg + h_sup + h_bash > hmax:
                updates["health_bashing"] = max(0, hmax - h_agg - h_sup)
        updates["updated_at"] = _now_iso()  # type: ignore[assignment]
        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        values = list(updates.values()) + [character_id]
        conn.execute(f"UPDATE characters SET {set_clause} WHERE id = ?", values)
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        conn.commit()
        return serialize_character(row)


def patch_character_position(
    db_path: Path | str,
    character_id: int,
    graph_x: float,
    graph_y: float,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id, chronicle_id FROM characters WHERE id = ?", (character_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE characters SET graph_x = ?, graph_y = ?, updated_at = ? WHERE id = ?",
            (_to_float(graph_x, 0.0), _to_float(graph_y, 0.0), _now_iso(), character_id),
        )
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        conn.commit()
        return serialize_character(row)


def patch_character_traits(
    db_path: Path | str,
    character_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    """Fusiona atributos, habilidades, especialidades, virtudes y ventajas en traits_json."""
    if not isinstance(payload, dict):
        raise ValueError("El cuerpo de traits debe ser un objeto JSON.")

    allowed_keys = {
        "attributes", "skills", "specialties", "virtues", "merits_flaws", "advantages",
        "road_name", "court_title", "gear", "retainers", "xp_total", "xp_spent", "xp_log",
        "powers", "rituals",
    }
    if "traits" in payload and isinstance(payload["traits"], dict):
        incoming = payload["traits"]
    else:
        incoming = {k: v for k, v in payload.items() if k in allowed_keys}

    if not incoming:
        raise ValueError("No se proporcionaron rasgos válidos para actualizar.")

    with get_connection(db_path) as conn:
        existing = conn.execute(
            "SELECT id, chronicle_id, traits_json FROM characters WHERE id = ?",
            (character_id,),
        ).fetchone()
        if not existing:
            return None

        current = _parse_json(existing["traits_json"], {})
        if not isinstance(current, dict):
            current = {}

        # Migración al vuelo si el personaje tenía el formato plano antiguo { "Fuerza": 2, ... }
        if "attributes" not in current and any(isinstance(v, (int, float)) for v in current.values()):
            current = {
                "attributes": {k: int(v) for k, v in current.items() if isinstance(v, (int, float))},
                "skills": {},
                "specialties": [],
                "virtues": {},
                "merits_flaws": "",
            }
        else:
            current.setdefault("attributes", {})
            current.setdefault("skills", {})
            current.setdefault("specialties", [])
            current.setdefault("virtues", {})
            current.setdefault("merits_flaws", "")

        for dict_key in ("attributes", "skills", "virtues"):
            if dict_key in incoming:
                if not isinstance(incoming[dict_key], dict):
                    raise ValueError(f"El campo '{dict_key}' debe ser un objeto.")
                target_map = dict(current.get(dict_key) or {})
                for k, v in incoming[dict_key].items():
                    name = str(k).strip()
                    if not name:
                        continue
                    target_map[name] = max(0, min(10, _to_int(v, 0)))
                current[dict_key] = target_map

        if "specialties" in incoming:
            if not isinstance(incoming["specialties"], list):
                raise ValueError("El campo 'specialties' debe ser una lista.")
            cleaned_specs = []
            for item in incoming["specialties"]:
                if isinstance(item, dict):
                    sk = str(item.get("skill", "")).strip()
                    nm = str(item.get("name", "")).strip()
                    if sk or nm:
                        cleaned_specs.append({"skill": sk, "name": nm})
                elif isinstance(item, str) and item.strip():
                    cleaned_specs.append({"skill": "", "name": item.strip()})
            current["specialties"] = cleaned_specs

        if "merits_flaws" in incoming:
            current["merits_flaws"] = str(incoming["merits_flaws"] or "").strip()

        if "advantages" in incoming:
            if not isinstance(incoming["advantages"], list):
                raise ValueError("El campo 'advantages' debe ser una lista.")
            cleaned_adv = []
            valid_kinds = {"Trasfondo", "Ventaja / Mérito", "Mérito", "Defecto", "Ventaja"}
            for item in incoming["advantages"]:
                if not isinstance(item, dict):
                    continue
                nm = str(item.get("name", "")).strip()
                if not nm:
                    continue
                kind = str(item.get("kind", "Trasfondo")).strip() or "Trasfondo"
                if kind not in valid_kinds:
                    kind = "Trasfondo"
                cleaned_adv.append(
                    {
                        "name": nm,
                        "kind": kind,
                        "rating": max(1, min(5, _to_int(item.get("rating"), 1))),
                        "notes": str(item.get("notes", "")).strip(),
                    }
                )
            current["advantages"] = cleaned_adv

        if "road_name" in incoming:
            current["road_name"] = str(incoming["road_name"] or "").strip()

        if "court_title" in incoming:
            current["court_title"] = str(incoming["court_title"] or "").strip()

        if "gear" in incoming and isinstance(incoming["gear"], list):
            current["gear"] = [
                {
                    "name": str(it.get("name", "")).strip(),
                    "kind": str(it.get("kind", "Equipo")).strip(),
                    "rating": str(it.get("rating", "")).strip(),
                    "notes": str(it.get("notes", "")).strip(),
                }
                for it in incoming["gear"]
                if isinstance(it, dict) and str(it.get("name", "")).strip()
            ]

        if "retainers" in incoming and isinstance(incoming["retainers"], list):
            current["retainers"] = [
                {
                    "name": str(it.get("name", "")).strip(),
                    "role": str(it.get("role", "Ghoul / Aliado")).strip(),
                    "rating": max(0, min(5, _to_int(it.get("rating"), 1))),
                    "notes": str(it.get("notes", "")).strip(),
                }
                for it in incoming["retainers"]
                if isinstance(it, dict) and str(it.get("name", "")).strip()
            ]

        if "xp_total" in incoming:
            current["xp_total"] = max(0, _to_int(incoming["xp_total"], 0))
        if "xp_spent" in incoming:
            current["xp_spent"] = max(0, _to_int(incoming["xp_spent"], 0))
        if "xp_log" in incoming and isinstance(incoming["xp_log"], list):
            current["xp_log"] = [
                {
                    "date": str(it.get("date", "")).strip(),
                    "cost": _to_int(it.get("cost"), 0),
                    "description": str(it.get("description", "")).strip(),
                }
                for it in incoming["xp_log"]
                if isinstance(it, dict) and str(it.get("description", "")).strip()
            ]

        if "powers" in incoming and isinstance(incoming["powers"], list):
            current["powers"] = [
                {
                    "discipline": str(it.get("discipline", "")).strip(),
                    "level": max(1, min(10, _to_int(it.get("level"), 1))),
                    "name": str(it.get("name", "")).strip(),
                    "roll": str(it.get("roll", "")).strip(),
                    "attr": str(it.get("attr", "")).strip(),
                    "trait": str(it.get("trait", "")).strip(),
                    "notes": str(it.get("notes", "")).strip(),
                }
                for it in incoming["powers"]
                if isinstance(it, dict) and str(it.get("name", "")).strip()
            ]

        if "rituals" in incoming and isinstance(incoming["rituals"], list):
            current["rituals"] = [
                {
                    "tradition": str(it.get("tradition", "")).strip(),
                    "level": max(1, min(10, _to_int(it.get("level"), 1))),
                    "name": str(it.get("name", "")).strip(),
                    "roll": str(it.get("roll", "")).strip(),
                    "attr": str(it.get("attr", "")).strip(),
                    "trait": str(it.get("trait", "")).strip(),
                    "notes": str(it.get("notes", "")).strip(),
                }
                for it in incoming["rituals"]
                if isinstance(it, dict) and str(it.get("name", "")).strip()
            ]

        conn.execute(
            "UPDATE characters SET traits_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(current, ensure_ascii=False), _now_iso(), character_id),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        conn.commit()
        return serialize_character(row)


def delete_character(db_path: Path | str, character_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        if not row:
            return False
        _archive_to_trash(conn, row["chronicle_id"], "character", row["name"], serialize_character(row))
        conn.execute("DELETE FROM characters WHERE id = ?", (character_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Escenas
# ---------------------------------------------------------------------------


def _default_scene_position(conn: sqlite3.Connection, chronicle_id: int) -> tuple[float, float]:
    count = conn.execute("SELECT COUNT(*) FROM scenes WHERE chronicle_id = ?", (chronicle_id,)).fetchone()[0]
    col = count % 4
    row = count // 4
    return (-320.0 + col * 215.0, -180.0 + row * 135.0)


def create_scene(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la escena es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        raw_sid = payload.get("session_id")
        session_id = _to_int(raw_sid, 0) or None if raw_sid not in (None, "") else None
        session_number = max(1, _to_int(payload.get("session_number"), 1))
        if session_id is not None:
            srow = conn.execute(
                "SELECT id, session_number FROM sessions WHERE id = ? AND chronicle_id = ?",
                (session_id, chronicle_id),
            ).fetchone()
            if srow:
                session_number = int(srow["session_number"])
            else:
                session_id = None
        else:
            srow = conn.execute(
                "SELECT id FROM sessions WHERE chronicle_id = ? AND session_number = ? ORDER BY id ASC LIMIT 1",
                (chronicle_id, session_number),
            ).fetchone()
            if srow:
                session_id = int(srow["id"])
        def_x, def_y = _default_scene_position(conn, chronicle_id)
        gx = _to_float(payload.get("graph_x"), def_x) if "graph_x" in payload else def_x
        gy = _to_float(payload.get("graph_y"), def_y) if "graph_y" in payload else def_y
        raw_lid = payload.get("location_id")
        location_id = _to_int(raw_lid, 0) or None if raw_lid not in (None, "", 0, "0") else None
        if location_id is not None:
            lrow = conn.execute(
                "SELECT id FROM locations WHERE id = ? AND chronicle_id = ?",
                (location_id, chronicle_id),
            ).fetchone()
            if not lrow:
                location_id = None
        cur = conn.execute(
            """
            INSERT INTO scenes (
                chronicle_id, session_id, session_number, scene_order, title, location, location_id, scene_type,
                status, mood_sensory, objectives, complications, summary, resolution,
                is_secret, secret_notes, character_ids_json, image_url, tags, graph_x, graph_y, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                session_id,
                session_number,
                max(1, _to_int(payload.get("scene_order"), 1)),
                title,
                str(payload.get("location", "")).strip(),
                location_id,
                str(payload.get("scene_type", "Investigación")).strip(),
                str(payload.get("status", "Planeada")).strip(),
                str(payload.get("mood_sensory", "")).strip(),
                str(payload.get("objectives", "")).strip(),
                str(payload.get("complications", "")).strip(),
                str(payload.get("summary", "")).strip(),
                str(payload.get("resolution", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                _dump_json(payload.get("character_ids"), []),
                str(payload.get("image_url", "")).strip(),
                str(payload.get("tags", "")).strip(),
                gx,
                gy,
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM scenes WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_scene(row)


def patch_scene_position(
    db_path: Path | str,
    scene_id: int,
    graph_x: float,
    graph_y: float,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id, chronicle_id FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE scenes SET graph_x = ?, graph_y = ?, updated_at = ? WHERE id = ?",
            (_to_float(graph_x, 0.0), _to_float(graph_y, 0.0), _now_iso(), scene_id),
        )
        row = conn.execute("SELECT * FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        conn.commit()
        return serialize_scene(row)


def update_scene(db_path: Path | str, scene_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la escena es obligatorio.")
        session_number = max(1, _to_int(payload.get("session_number"), existing["session_number"]))
        if "session_id" in payload:
            raw_sid = payload.get("session_id")
            if raw_sid in (None, "", 0, "0"):
                session_id = None
            else:
                cand_sid = _to_int(raw_sid, 0) or None
                srow = conn.execute(
                    "SELECT id, session_number FROM sessions WHERE id = ? AND chronicle_id = ?",
                    (cand_sid, existing["chronicle_id"]),
                ).fetchone()
                if srow:
                    session_id = int(srow["id"])
                    session_number = int(srow["session_number"])
                else:
                    session_id = None
        else:
            session_id = existing["session_id"]
        if "location_id" in payload:
            raw_lid = payload.get("location_id")
            if raw_lid in (None, "", 0, "0"):
                location_id = None
            else:
                cand_lid = _to_int(raw_lid, 0) or None
                lrow = conn.execute(
                    "SELECT id FROM locations WHERE id = ? AND chronicle_id = ?",
                    (cand_lid, existing["chronicle_id"]),
                ).fetchone()
                location_id = int(lrow["id"]) if lrow else None
        else:
            location_id = existing["location_id"]
        now = _now_iso()
        conn.execute(
            """
            UPDATE scenes
            SET session_id = ?, session_number = ?, scene_order = ?, title = ?, location = ?, location_id = ?,
                scene_type = ?, status = ?, mood_sensory = ?, objectives = ?,
                complications = ?, summary = ?, resolution = ?, is_secret = ?,
                secret_notes = ?, character_ids_json = ?, image_url = ?, tags = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                session_id,
                session_number,
                max(1, _to_int(payload.get("scene_order"), existing["scene_order"])),
                title,
                str(payload.get("location", existing["location"])).strip(),
                location_id,
                str(payload.get("scene_type", existing["scene_type"])).strip(),
                str(payload.get("status", existing["status"])).strip(),
                str(payload.get("mood_sensory", existing["mood_sensory"])).strip(),
                str(payload.get("objectives", existing["objectives"])).strip(),
                str(payload.get("complications", existing["complications"])).strip(),
                str(payload.get("summary", existing["summary"])).strip(),
                str(payload.get("resolution", existing["resolution"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                _dump_json(payload["character_ids"], []) if "character_ids" in payload else existing["character_ids_json"],
                str(payload.get("image_url", existing["image_url"])).strip() if "image_url" in payload else existing["image_url"],
                str(payload.get("tags", existing["tags"])).strip() if "tags" in payload else existing["tags"],
                now,
                scene_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        conn.commit()
        return serialize_scene(row)


def delete_scene(db_path: Path | str, scene_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        if not row:
            return False
        _archive_to_trash(conn, row["chronicle_id"], "scene", row["title"], serialize_scene(row))
        conn.execute("DELETE FROM scenes WHERE id = ?", (scene_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Puntos clave / Pistas / Prestaciones
# ---------------------------------------------------------------------------


def create_key_point(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título del punto clave es obligatorio.")
    scene_id = _to_int(payload.get("scene_id"), 0) or None
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO key_points (
                chronicle_id, scene_id, category, title, description, visibility,
                importance, is_secret, secret_notes, character_ids_json,
                boon_type, boon_debtor, boon_creditor, boon_status, tags, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                scene_id,
                str(payload.get("category", "Pista")).strip(),
                title,
                str(payload.get("description", "")).strip(),
                str(payload.get("visibility", "Oculto")).strip(),
                str(payload.get("importance", "Media")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                _dump_json(payload.get("character_ids"), []),
                str(payload.get("boon_type", "")).strip(),
                str(payload.get("boon_debtor", "")).strip(),
                str(payload.get("boon_creditor", "")).strip(),
                str(payload.get("boon_status", "Pendiente")).strip() or "Pendiente",
                str(payload.get("tags", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM key_points WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_key_point(row)


def update_key_point(db_path: Path | str, key_point_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM key_points WHERE id = ?", (key_point_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título del punto clave es obligatorio.")
        if "scene_id" in payload:
            scene_id = _to_int(payload.get("scene_id"), 0) or None
        else:
            scene_id = existing["scene_id"]
        now = _now_iso()
        conn.execute(
            """
            UPDATE key_points
            SET scene_id = ?, category = ?, title = ?, description = ?,
                visibility = ?, importance = ?, is_secret = ?, secret_notes = ?,
                character_ids_json = ?, boon_type = ?, boon_debtor = ?, boon_creditor = ?,
                boon_status = ?, tags = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                scene_id,
                str(payload.get("category", existing["category"])).strip(),
                title,
                str(payload.get("description", existing["description"])).strip(),
                str(payload.get("visibility", existing["visibility"])).strip(),
                str(payload.get("importance", existing["importance"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                _dump_json(payload["character_ids"], []) if "character_ids" in payload else existing["character_ids_json"],
                str(payload.get("boon_type", existing["boon_type"])).strip(),
                str(payload.get("boon_debtor", existing["boon_debtor"])).strip(),
                str(payload.get("boon_creditor", existing["boon_creditor"])).strip(),
                str(payload.get("boon_status", existing["boon_status"])).strip() or "Pendiente",
                str(payload.get("tags", existing["tags"])).strip() if "tags" in payload else existing["tags"],
                now,
                key_point_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM key_points WHERE id = ?", (key_point_id,)).fetchone()
        conn.commit()
        return serialize_key_point(row)


def delete_key_point(db_path: Path | str, key_point_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM key_points WHERE id = ?", (key_point_id,)).fetchone()
        if not row:
            return False
        _archive_to_trash(conn, row["chronicle_id"], "key_point", row["title"], serialize_key_point(row))
        conn.execute("DELETE FROM key_points WHERE id = ?", (key_point_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Relojes de amenaza / trama
# ---------------------------------------------------------------------------


def create_clock(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título del reloj es obligatorio.")
    total = max(2, min(12, _to_int(payload.get("segments_total"), 6)))
    filled = max(0, min(total, _to_int(payload.get("segments_filled"), 0)))
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO clocks (
                chronicle_id, title, description, clock_type, segments_total,
                segments_filled, status, is_secret, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                title,
                str(payload.get("description", "")).strip(),
                str(payload.get("clock_type", "Amenaza")).strip(),
                total,
                filled,
                str(payload.get("status", "Activo")).strip(),
                _to_bool(payload.get("is_secret", False)),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM clocks WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_clock(row)


def update_clock(db_path: Path | str, clock_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM clocks WHERE id = ?", (clock_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título del reloj es obligatorio.")
        total = max(2, min(12, _to_int(payload.get("segments_total"), existing["segments_total"])))
        filled = max(0, min(total, _to_int(payload.get("segments_filled"), existing["segments_filled"])))
        status = str(payload.get("status", existing["status"])).strip()
        if filled >= total and "status" not in payload:
            status = "Completado"
        elif filled < total and existing["status"] == "Completado" and "status" not in payload:
            status = "Activo"
        now = _now_iso()
        conn.execute(
            """
            UPDATE clocks
            SET title = ?, description = ?, clock_type = ?, segments_total = ?,
                segments_filled = ?, status = ?, is_secret = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                title,
                str(payload.get("description", existing["description"])).strip(),
                str(payload.get("clock_type", existing["clock_type"])).strip(),
                total,
                filled,
                status,
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                now,
                clock_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM clocks WHERE id = ?", (clock_id,)).fetchone()
        conn.commit()
        return serialize_clock(row)


def delete_clock(db_path: Path | str, clock_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM clocks WHERE id = ?", (clock_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM clocks WHERE id = ?", (clock_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Relaciones
# ---------------------------------------------------------------------------


def create_relationship(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    source_id = _to_int(payload.get("source_id"), 0)
    target_id = _to_int(payload.get("target_id"), 0)
    if not source_id or not target_id or source_id == target_id:
        raise ValueError("Debes elegir dos personajes distintos para crear una relación.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        src = conn.execute(
            "SELECT 1 FROM characters WHERE id = ? AND chronicle_id = ?",
            (source_id, chronicle_id),
        ).fetchone()
        tgt = conn.execute(
            "SELECT 1 FROM characters WHERE id = ? AND chronicle_id = ?",
            (target_id, chronicle_id),
        ).fetchone()
        if not src or not tgt:
            raise ValueError("Los personajes seleccionados no pertenecen a esta crónica.")
        cur = conn.execute(
            """
            INSERT INTO relationships (
                chronicle_id, source_id, target_id, rel_type, label, strength,
                bidirectional, is_secret, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                source_id,
                target_id,
                str(payload.get("rel_type", "Aliado")).strip(),
                str(payload.get("label", "")).strip(),
                max(1, min(5, _to_int(payload.get("strength"), 2))),
                _to_bool(payload.get("bidirectional", True)),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM relationships WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_relationship(row)


def update_relationship(db_path: Path | str, relationship_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM relationships WHERE id = ?", (relationship_id,)).fetchone()
        if not existing:
            return None
        source_id = _to_int(payload.get("source_id"), existing["source_id"])
        target_id = _to_int(payload.get("target_id"), existing["target_id"])
        if source_id == target_id:
            raise ValueError("Los personajes de la relación deben ser distintos.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE relationships
            SET source_id = ?, target_id = ?, rel_type = ?, label = ?,
                strength = ?, bidirectional = ?, is_secret = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                source_id,
                target_id,
                str(payload.get("rel_type", existing["rel_type"])).strip(),
                str(payload.get("label", existing["label"])).strip(),
                max(1, min(5, _to_int(payload.get("strength"), existing["strength"]))),
                _to_bool(payload["bidirectional"]) if "bidirectional" in payload else existing["bidirectional"],
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("notes", existing["notes"])).strip(),
                now,
                relationship_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM relationships WHERE id = ?", (relationship_id,)).fetchone()
        conn.commit()
        return serialize_relationship(row)


def delete_relationship(db_path: Path | str, relationship_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM relationships WHERE id = ?", (relationship_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM relationships WHERE id = ?", (relationship_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Conexiones entre escenas (Mapa de Escenas no lineal)
# ---------------------------------------------------------------------------


def create_scene_link(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    source_id = _to_int(payload.get("source_id"), 0)
    target_id = _to_int(payload.get("target_id"), 0)
    if not source_id or not target_id or source_id == target_id:
        raise ValueError("Debes elegir dos escenas distintas para crear una conexión.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        src = conn.execute(
            "SELECT 1 FROM scenes WHERE id = ? AND chronicle_id = ?",
            (source_id, chronicle_id),
        ).fetchone()
        tgt = conn.execute(
            "SELECT 1 FROM scenes WHERE id = ? AND chronicle_id = ?",
            (target_id, chronicle_id),
        ).fetchone()
        if not src or not tgt:
            raise ValueError("Las escenas seleccionadas no pertenecen a esta crónica.")
        cur = conn.execute(
            """
            INSERT INTO scene_links (
                chronicle_id, source_id, target_id, link_type, label,
                condition_text, bidirectional, is_secret, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                source_id,
                target_id,
                str(payload.get("link_type", "Secuencia")).strip() or "Secuencia",
                str(payload.get("label", "")).strip(),
                str(payload.get("condition_text", "")).strip(),
                _to_bool(payload.get("bidirectional", False)),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM scene_links WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_scene_link(row)


def update_scene_link(db_path: Path | str, link_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM scene_links WHERE id = ?", (link_id,)).fetchone()
        if not existing:
            return None
        source_id = _to_int(payload.get("source_id"), existing["source_id"])
        target_id = _to_int(payload.get("target_id"), existing["target_id"])
        if not source_id or not target_id or source_id == target_id:
            raise ValueError("Las escenas de la conexión deben ser distintas.")
        cid = existing["chronicle_id"]
        if source_id != existing["source_id"] or target_id != existing["target_id"]:
            src = conn.execute("SELECT 1 FROM scenes WHERE id = ? AND chronicle_id = ?", (source_id, cid)).fetchone()
            tgt = conn.execute("SELECT 1 FROM scenes WHERE id = ? AND chronicle_id = ?", (target_id, cid)).fetchone()
            if not src or not tgt:
                raise ValueError("Las escenas seleccionadas no pertenecen a esta crónica.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE scene_links
            SET source_id = ?, target_id = ?, link_type = ?, label = ?,
                condition_text = ?, bidirectional = ?, is_secret = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                source_id,
                target_id,
                str(payload.get("link_type", existing["link_type"])).strip() or "Secuencia",
                str(payload.get("label", existing["label"])).strip(),
                str(payload.get("condition_text", existing["condition_text"])).strip(),
                _to_bool(payload["bidirectional"]) if "bidirectional" in payload else existing["bidirectional"],
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("notes", existing["notes"])).strip(),
                now,
                link_id,
            ),
        )
        _touch_chronicle(conn, cid)
        row = conn.execute("SELECT * FROM scene_links WHERE id = ?", (link_id,)).fetchone()
        conn.commit()
        return serialize_scene_link(row)


def delete_scene_link(db_path: Path | str, link_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM scene_links WHERE id = ?", (link_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM scene_links WHERE id = ?", (link_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Tiradas de dados
# ---------------------------------------------------------------------------


def list_rolls(db_path: Path | str, chronicle_id: int, limit: int = 100) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM dice_rolls WHERE chronicle_id = ? ORDER BY id DESC LIMIT ?",
            (chronicle_id, max(1, min(500, limit))),
        ).fetchall()
        return [serialize_roll(r) for r in rows]


def get_roll(db_path: Path | str, roll_id: int) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM dice_rolls WHERE id = ?", (roll_id,)).fetchone()
        return serialize_roll(row) if row else None


def save_roll(
    db_path: Path | str,
    chronicle_id: int,
    result: dict[str, Any],
    *,
    label: str = "",
    character_id: int | None = None,
    character_name: str = "",
    scene_id: int | None = None,
    is_secret: bool = False,
) -> dict[str, Any]:
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        resolved_char_name = character_name.strip()
        if character_id and not resolved_char_name:
            crow = conn.execute("SELECT name FROM characters WHERE id = ?", (character_id,)).fetchone()
            if crow:
                resolved_char_name = crow["name"]
        cur = conn.execute(
            """
            INSERT INTO dice_rolls (
                chronicle_id, character_id, character_name, scene_id, mode, edition,
                label, pool, hunger, difficulty, result_json, is_secret, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                character_id or None,
                resolved_char_name,
                scene_id or None,
                str(result.get("mode", "")),
                str(result.get("edition", "V5")),
                label.strip(),
                int(result.get("pool", 1)),
                int(result.get("hunger", 0)),
                int(result.get("difficulty", 1)),
                json.dumps(result, ensure_ascii=False),
                1 if is_secret else 0,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM dice_rolls WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_roll(row)


def update_roll_result(db_path: Path | str, roll_id: int, result: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM dice_rolls WHERE id = ?", (roll_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE dice_rolls SET result_json = ? WHERE id = ?",
            (json.dumps(result, ensure_ascii=False), roll_id),
        )
        row = conn.execute("SELECT * FROM dice_rolls WHERE id = ?", (roll_id,)).fetchone()
        conn.commit()
        return serialize_roll(row)


def delete_roll(db_path: Path | str, roll_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM dice_rolls WHERE id = ?", (roll_id,))
        conn.commit()
        return cur.rowcount > 0


# ---------------------------------------------------------------------------
# Exportación / Importación JSON íntegra
# ---------------------------------------------------------------------------


def export_chronicle(db_path: Path | str, chronicle_id: int) -> dict[str, Any] | None:
    overview = get_overview(db_path, chronicle_id)
    if not overview:
        return None
    return {
        "format": "vtm-campaign-tracker",
        "version": 1,
        "exported_at": _now_iso(),
        **overview,
    }


def import_chronicle(db_path: Path | str, bundle: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(bundle, dict) or "chronicle" not in bundle:
        raise ValueError("El archivo JSON no tiene el formato esperado de crónica.")
    ch_data = bundle["chronicle"]
    title = str(ch_data.get("title", "")).strip()
    if not title:
        raise ValueError("La crónica importada no tiene título.")
    edition = str(ch_data.get("edition", "V5")).upper()
    if edition not in VALID_EDITIONS:
        raise ValueError("La edición de la crónica debe ser 'V5', 'V20' o 'VDA20'.")

    now = _now_iso()
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO chronicles (
                title, edition, setting, synopsis, tenets, current_session, map_image_url,
                night_time, dawn_time, night_count,
                location_name, latitude, longitude, tz_offset, in_game_date, twilight_type,
                coterie_json, spotlight_json, factions_json, masquerade_level, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                edition,
                str(ch_data.get("setting", "")).strip(),
                str(ch_data.get("synopsis", "")).strip(),
                str(ch_data.get("tenets", "")).strip(),
                max(1, _to_int(ch_data.get("current_session"), 1)),
                str(ch_data.get("map_image_url", "")).strip(),
                str(ch_data.get("night_time", "22:00")).strip() or "22:00",
                str(ch_data.get("dawn_time", "06:00")).strip() or "06:00",
                max(1, _to_int(ch_data.get("night_count"), 1)),
                str(ch_data.get("location_name", "Madrid")).strip() or "Madrid",
                _to_float(ch_data.get("latitude"), 40.4168),
                _to_float(ch_data.get("longitude"), -3.7038),
                _to_float(ch_data.get("tz_offset"), 1.0),
                str(ch_data.get("in_game_date", "2026-11-14")).strip() or "2026-11-14",
                str(ch_data.get("twilight_type", "civil")).strip().lower()
                if str(ch_data.get("twilight_type", "civil")).strip().lower() in astronomy.VALID_TWILIGHT_TYPES
                else "civil",
                _dump_json(ch_data.get("coterie"), {}),
                _dump_json(ch_data.get("spotlight"), {}),
                _dump_json(ch_data.get("factions"), []),
                max(0, min(5, _to_int(ch_data.get("masquerade_level"), 1))),
                now,
                now,
            ),
        )
        new_cid = cur.lastrowid

        char_map: dict[int, int] = {}
        for ch in bundle.get("characters", []):
            old_id = ch.get("id")
            c_cur = conn.execute(
                """
                INSERT INTO characters (
                    chronicle_id, role, name, alias, player_name, clan, sect, generation,
                    predator_type, concept, sire, nature_demeanor, threat_level, status,
                    is_secret, health_max, health_superficial, health_aggravated, health_bashing,
                    willpower_max, willpower_superficial, willpower_aggravated, hunger,
                    blood_potency, blood_pool, blood_pool_max, humanity, stains,
                    disciplines_json, traits_json, ambition_desire, touchstones,
                    quick_pool, general_difficulty, motivations, notes, secret_notes,
                    portrait_url, tags, graph_x, graph_y, created_at, updated_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                )
                """,
                (
                    new_cid,
                    ch.get("role", "npc") if ch.get("role") in ("pc", "npc", "antagonist") else "npc",
                    str(ch.get("name", "Sin nombre")).strip() or "Sin nombre",
                    str(ch.get("alias", "")),
                    str(ch.get("player_name", "")),
                    str(ch.get("clan", "")),
                    str(ch.get("sect", "")),
                    str(ch.get("generation", "")),
                    str(ch.get("predator_type", "")),
                    str(ch.get("concept", "")),
                    str(ch.get("sire", "")),
                    str(ch.get("nature_demeanor", "")),
                    str(ch.get("threat_level", "Media")),
                    str(ch.get("status", "Activo")),
                    _to_bool(ch.get("is_secret", False)),
                    max(1, _to_int(ch.get("health_max"), 7)),
                    max(0, _to_int(ch.get("health_superficial"), 0)),
                    max(0, _to_int(ch.get("health_aggravated"), 0)),
                    max(0, _to_int(ch.get("health_bashing"), 0)),
                    max(1, _to_int(ch.get("willpower_max"), 6)),
                    max(0, _to_int(ch.get("willpower_superficial"), 0)),
                    max(0, _to_int(ch.get("willpower_aggravated"), 0)),
                    max(0, min(5, _to_int(ch.get("hunger"), 1))),
                    max(0, min(10, _to_int(ch.get("blood_potency"), 1))),
                    max(0, _to_int(ch.get("blood_pool"), 10)),
                    max(0, _to_int(ch.get("blood_pool_max"), 10)),
                    max(0, min(10, _to_int(ch.get("humanity"), 7))),
                    max(0, min(10, _to_int(ch.get("stains"), 0))),
                    _dump_json(ch.get("disciplines"), []),
                    _dump_json(ch.get("traits"), {}),
                    str(ch.get("ambition_desire", "")),
                    str(ch.get("touchstones", "")),
                    max(1, min(30, _to_int(ch.get("quick_pool"), 5))),
                    max(1, min(10, _to_int(ch.get("general_difficulty"), 3))),
                    str(ch.get("motivations", "")),
                    str(ch.get("notes", "")),
                    str(ch.get("secret_notes", "")),
                    str(ch.get("portrait_url", "")),
                    str(ch.get("tags", "")),
                    _to_float(ch.get("graph_x"), 0.0),
                    _to_float(ch.get("graph_y"), 0.0),
                    now,
                    now,
                ),
            )
            if old_id is not None:
                char_map[int(old_id)] = c_cur.lastrowid

        # Importar Partidas (stories) -> Sesiones (sessions) -> Escenas (scenes)
        story_map: dict[int, int] = {}
        for st_item in bundle.get("stories", []):
            old_stid = st_item.get("id")
            st_cur = conn.execute(
                """
                INSERT INTO stories (
                    chronicle_id, story_number, title, status, synopsis, themes,
                    notes, is_secret, secret_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    max(1, _to_int(st_item.get("story_number"), 1)),
                    str(st_item.get("title", "Partida")).strip() or "Partida",
                    str(st_item.get("status", "En curso")).strip() or "En curso",
                    str(st_item.get("synopsis", "")),
                    str(st_item.get("themes", "")),
                    str(st_item.get("notes", "")),
                    _to_bool(st_item.get("is_secret", False)),
                    str(st_item.get("secret_notes", "")),
                    now,
                    now,
                ),
            )
            if old_stid is not None:
                story_map[int(old_stid)] = st_cur.lastrowid

        session_map: dict[int, int] = {}
        session_num_map: dict[int, int] = {}
        for sess in bundle.get("sessions", []):
            old_sess_id = sess.get("id")
            old_stid = sess.get("story_id")
            mapped_stid = story_map.get(int(old_stid)) if old_stid is not None else None
            snum = max(1, _to_int(sess.get("session_number"), 1))
            se_cur = conn.execute(
                """
                INSERT INTO sessions (
                    chronicle_id, story_id, session_number, title, play_date, in_game_date,
                    recap, highlights, next_hooks, xp_awarded, xp_notes,
                    is_secret, secret_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    mapped_stid,
                    snum,
                    str(sess.get("title", "Sesión")).strip() or "Sesión",
                    str(sess.get("play_date", "")),
                    str(sess.get("in_game_date", "")),
                    str(sess.get("recap", "")),
                    str(sess.get("highlights", "")),
                    str(sess.get("next_hooks", "")),
                    max(0, _to_int(sess.get("xp_awarded"), 0)),
                    str(sess.get("xp_notes", "")),
                    _to_bool(sess.get("is_secret", False)),
                    str(sess.get("secret_notes", "")),
                    now,
                    now,
                ),
            )
            if old_sess_id is not None:
                session_map[int(old_sess_id)] = se_cur.lastrowid
            session_num_map.setdefault(snum, se_cur.lastrowid)

        # Importar dominios y lugares antes de escenas para poder remapear location_id
        domain_map: dict[int, int] = {}
        for dom in bundle.get("domains", []):
            old_dom_id = dom.get("id")
            old_ctrl = dom.get("controller_id")
            d_cur = conn.execute(
                """
                INSERT INTO domains (
                    chronicle_id, name, domain_type, controller_id, controller_name,
                    hunting_difficulty, masquerade_status, description, conflicts,
                    map_image_url, is_secret, secret_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    str(dom.get("name", "Dominio")).strip() or "Dominio",
                    str(dom.get("domain_type", "Distrito / Dominio")),
                    char_map.get(int(old_ctrl)) if old_ctrl is not None else None,
                    str(dom.get("controller_name", "")),
                    max(1, min(10, _to_int(dom.get("hunting_difficulty"), 3))),
                    str(dom.get("masquerade_status", "Segura")),
                    str(dom.get("description", "")),
                    str(dom.get("conflicts", "")),
                    str(dom.get("map_image_url", "")),
                    _to_bool(dom.get("is_secret", False)),
                    str(dom.get("secret_notes", "")),
                    now,
                    now,
                ),
            )
            if old_dom_id is not None:
                domain_map[int(old_dom_id)] = d_cur.lastrowid

        location_map: dict[int, int] = {}
        for loc in bundle.get("locations", []):
            old_loc_id = loc.get("id")
            old_did = loc.get("domain_id")
            mapped_did = domain_map.get(int(old_did)) if old_did is not None else None
            mapped_lcids = [char_map[i] for i in loc.get("character_ids", []) if i in char_map]
            l_cur = conn.execute(
                """
                INSERT INTO locations (
                    chronicle_id, name, location_type, domain_id, address_area,
                    image_url, description, notable_events, character_ids_json,
                    tags, is_secret, secret_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    str(loc.get("name", "Lugar")).strip() or "Lugar",
                    str(loc.get("location_type", "Lugar")).strip() or "Lugar",
                    mapped_did,
                    str(loc.get("address_area", "")),
                    str(loc.get("image_url", "")),
                    str(loc.get("description", "")),
                    str(loc.get("notable_events", "")),
                    json.dumps(mapped_lcids, ensure_ascii=False),
                    str(loc.get("tags", "")),
                    _to_bool(loc.get("is_secret", False)),
                    str(loc.get("secret_notes", "")),
                    now,
                    now,
                ),
            )
            if old_loc_id is not None:
                location_map[int(old_loc_id)] = l_cur.lastrowid

        scene_map: dict[int, int] = {}
        for sc in bundle.get("scenes", []):
            old_sid = sc.get("id")
            snum = max(1, _to_int(sc.get("session_number"), 1))
            old_sess_id = sc.get("session_id")
            mapped_sess_id = (
                session_map.get(int(old_sess_id))
                if old_sess_id is not None
                else session_num_map.get(snum)
            )
            old_lid = sc.get("location_id")
            mapped_lid = location_map.get(int(old_lid)) if old_lid is not None else None
            mapped_cids = [char_map[i] for i in sc.get("character_ids", []) if i in char_map]
            s_cur = conn.execute(
                """
                INSERT INTO scenes (
                    chronicle_id, session_id, session_number, scene_order, title, location, location_id, scene_type,
                    status, mood_sensory, objectives, complications, summary, resolution,
                    is_secret, secret_notes, character_ids_json, image_url, tags, graph_x, graph_y, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    mapped_sess_id,
                    snum,
                    max(1, _to_int(sc.get("scene_order"), 1)),
                    str(sc.get("title", "Escena")).strip() or "Escena",
                    str(sc.get("location", "")),
                    mapped_lid,
                    str(sc.get("scene_type", "Investigación")),
                    str(sc.get("status", "Planeada")),
                    str(sc.get("mood_sensory", "")),
                    str(sc.get("objectives", "")),
                    str(sc.get("complications", "")),
                    str(sc.get("summary", "")),
                    str(sc.get("resolution", "")),
                    _to_bool(sc.get("is_secret", False)),
                    str(sc.get("secret_notes", "")),
                    json.dumps(mapped_cids, ensure_ascii=False),
                    str(sc.get("image_url", "")).strip(),
                    str(sc.get("tags", "")).strip(),
                    _to_float(sc.get("graph_x"), 0.0),
                    _to_float(sc.get("graph_y"), 0.0),
                    now,
                    now,
                ),
            )
            if old_sid is not None:
                scene_map[int(old_sid)] = s_cur.lastrowid

        for sl in bundle.get("scene_links", []):
            old_src = sl.get("source_id")
            old_tgt = sl.get("target_id")
            src = scene_map.get(int(old_src)) if old_src is not None else None
            tgt = scene_map.get(int(old_tgt)) if old_tgt is not None else None
            if not src or not tgt or src == tgt:
                continue
            conn.execute(
                """
                INSERT INTO scene_links (
                    chronicle_id, source_id, target_id, link_type, label,
                    condition_text, bidirectional, is_secret, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    src,
                    tgt,
                    str(sl.get("link_type", "Secuencia")).strip() or "Secuencia",
                    str(sl.get("label", "")),
                    str(sl.get("condition_text", "")),
                    _to_bool(sl.get("bidirectional", False)),
                    _to_bool(sl.get("is_secret", False)),
                    str(sl.get("notes", "")),
                    now,
                    now,
                ),
            )

        for kp in bundle.get("key_points", []):
            old_sid = kp.get("scene_id")
            mapped_sid = scene_map.get(int(old_sid)) if old_sid is not None else None
            mapped_cids = [char_map[i] for i in kp.get("character_ids", []) if i in char_map]
            conn.execute(
                """
                INSERT INTO key_points (
                    chronicle_id, scene_id, category, title, description, visibility,
                    importance, is_secret, secret_notes, character_ids_json,
                    boon_type, boon_debtor, boon_creditor, boon_status, tags, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    mapped_sid,
                    str(kp.get("category", "Pista")),
                    str(kp.get("title", "Punto clave")).strip() or "Punto clave",
                    str(kp.get("description", "")),
                    str(kp.get("visibility", "Oculto")),
                    str(kp.get("importance", "Media")),
                    _to_bool(kp.get("is_secret", False)),
                    str(kp.get("secret_notes", "")),
                    json.dumps(mapped_cids, ensure_ascii=False),
                    str(kp.get("boon_type", "")),
                    str(kp.get("boon_debtor", "")),
                    str(kp.get("boon_creditor", "")),
                    str(kp.get("boon_status", "Pendiente")) or "Pendiente",
                    str(kp.get("tags", "")),
                    now,
                    now,
                ),
            )

        for clk in bundle.get("clocks", []):
            total = max(2, min(12, _to_int(clk.get("segments_total"), 6)))
            filled = max(0, min(total, _to_int(clk.get("segments_filled"), 0)))
            conn.execute(
                """
                INSERT INTO clocks (
                    chronicle_id, title, description, clock_type, segments_total,
                    segments_filled, status, is_secret, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    str(clk.get("title", "Reloj")).strip() or "Reloj",
                    str(clk.get("description", "")),
                    str(clk.get("clock_type", "Amenaza")),
                    total,
                    filled,
                    str(clk.get("status", "Activo")),
                    _to_bool(clk.get("is_secret", False)),
                    now,
                    now,
                ),
            )

        for rel in bundle.get("relationships", []):
            src = char_map.get(int(rel.get("source_id", 0))) if rel.get("source_id") is not None else None
            tgt = char_map.get(int(rel.get("target_id", 0))) if rel.get("target_id") is not None else None
            if not src or not tgt or src == tgt:
                continue
            conn.execute(
                """
                INSERT INTO relationships (
                    chronicle_id, source_id, target_id, rel_type, label, strength,
                    bidirectional, is_secret, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    src,
                    tgt,
                    str(rel.get("rel_type", "Aliado")),
                    str(rel.get("label", "")),
                    max(1, min(5, _to_int(rel.get("strength"), 2))),
                    _to_bool(rel.get("bidirectional", True)),
                    _to_bool(rel.get("is_secret", False)),
                    str(rel.get("notes", "")),
                    now,
                    now,
                ),
            )

        for rl in bundle.get("rolls", []):
            old_cid = rl.get("character_id")
            old_sid = rl.get("scene_id")
            conn.execute(
                """
                INSERT INTO dice_rolls (
                    chronicle_id, character_id, character_name, scene_id, mode, edition,
                    label, pool, hunger, difficulty, result_json, is_secret, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    char_map.get(int(old_cid)) if old_cid is not None else None,
                    str(rl.get("character_name", "")),
                    scene_map.get(int(old_sid)) if old_sid is not None else None,
                    str(rl.get("mode", "v5_pool")),
                    str(rl.get("edition", edition)),
                    str(rl.get("label", "")),
                    int(rl.get("pool", 1)),
                    int(rl.get("hunger", 0)),
                    int(rl.get("difficulty", 1)),
                    json.dumps(rl.get("result", {}), ensure_ascii=False),
                    _to_bool(rl.get("is_secret", False)),
                    str(rl.get("created_at", now)),
                ),
            )

        for hl in bundle.get("hunt_logs", []):
            old_cid = hl.get("character_id")
            old_did = hl.get("domain_id")
            conn.execute(
                """
                INSERT INTO hunt_logs (
                    chronicle_id, character_id, character_name, domain_id, domain_name,
                    method, prey, resonance, intensity, blood_delta, success,
                    complication, night_label, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    char_map.get(int(old_cid)) if old_cid is not None else None,
                    str(hl.get("character_name", "")),
                    domain_map.get(int(old_did)) if old_did is not None else None,
                    str(hl.get("domain_name", "")),
                    str(hl.get("method", "")),
                    str(hl.get("prey", "")),
                    str(hl.get("resonance", "")),
                    str(hl.get("intensity", "")),
                    _to_int(hl.get("blood_delta"), 0),
                    _to_bool(hl.get("success", True)),
                    str(hl.get("complication", "")),
                    str(hl.get("night_label", "")),
                    str(hl.get("created_at", now)),
                ),
            )

        for rm in bundle.get("rumors", []):
            title_rm = str(rm.get("title", "")).strip()
            if not title_rm:
                continue
            conn.execute(
                """
                INSERT INTO rumors (
                    chronicle_id, title, content, source_label, truth_level,
                    show_on_mesa, is_secret, tags, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    title_rm,
                    str(rm.get("content", "")),
                    str(rm.get("source_label", "")),
                    str(rm.get("truth_level", "Medio cierto")),
                    _to_bool(rm.get("show_on_mesa", False)),
                    _to_bool(rm.get("is_secret", False)),
                    str(rm.get("tags", "")),
                    now,
                    now,
                ),
            )

        for dt in bundle.get("downtime_projects", []):
            title_dt = str(dt.get("title", "")).strip()
            if not title_dt:
                continue
            old_cid = dt.get("character_id")
            target_s = max(1, min(12, _to_int(dt.get("target_steps"), 3)))
            prog_s = max(0, min(target_s, _to_int(dt.get("progress"), 0)))
            conn.execute(
                """
                INSERT INTO downtime_projects (
                    chronicle_id, character_id, character_name, title, category,
                    period_label, goal, progress, target_steps, status, outcome,
                    is_secret, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    char_map.get(int(old_cid)) if old_cid is not None else None,
                    str(dt.get("character_name", "")),
                    title_dt,
                    str(dt.get("category", "Investigación")),
                    str(dt.get("period_label", "")),
                    str(dt.get("goal", "")),
                    prog_s,
                    target_s,
                    str(dt.get("status", "En curso")),
                    str(dt.get("outcome", "")),
                    _to_bool(dt.get("is_secret", False)),
                    now,
                    now,
                ),
            )

        for pin in bundle.get("map_pins", []):
            old_link = pin.get("link_id")
            lkind = str(pin.get("link_kind", ""))
            mapped_link = None
            if old_link is not None:
                if lkind == "character":
                    mapped_link = char_map.get(int(old_link))
                elif lkind == "scene":
                    mapped_link = scene_map.get(int(old_link))
            conn.execute(
                """
                INSERT INTO map_pins (
                    chronicle_id, label, x_pct, y_pct, pin_type, color,
                    link_kind, link_id, notes, is_secret, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_cid,
                    str(pin.get("label", "Pin")).strip() or "Pin",
                    max(0.0, min(100.0, _to_float(pin.get("x_pct"), 50.0))),
                    max(0.0, min(100.0, _to_float(pin.get("y_pct"), 50.0))),
                    str(pin.get("pin_type", "Dominio")),
                    str(pin.get("color", "#e11d48")) or "#e11d48",
                    lkind,
                    mapped_link,
                    str(pin.get("notes", "")),
                    _to_bool(pin.get("is_secret", False)),
                    now,
                ),
            )

        for entry in bundle.get("codex_entries", []):
            conn.execute(
                """INSERT INTO codex_entries (chronicle_id, title, category, tags, content, image_url, show_on_mesa, is_secret, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_cid,
                    str(entry.get("title", "Entrada")).strip() or "Entrada",
                    str(entry.get("category", "Lore")),
                    str(entry.get("tags", "")),
                    str(entry.get("content", "")),
                    str(entry.get("image_url", "")),
                    _to_bool(entry.get("show_on_mesa", False)),
                    _to_bool(entry.get("is_secret", False)),
                    now,
                    now,
                ),
            )

        for bb in bundle.get("blood_bonds", []):
            thr = char_map.get(int(bb.get("thrall_id", 0))) if bb.get("thrall_id") is not None else None
            reg = char_map.get(int(bb.get("regnant_id", 0))) if bb.get("regnant_id") is not None else None
            if not thr or not reg or thr == reg:
                continue
            conn.execute(
                """INSERT INTO blood_bonds (chronicle_id, thrall_id, regnant_id, bond_level, last_sip_date, notes, is_secret, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_cid,
                    thr,
                    reg,
                    max(1, min(3, _to_int(bb.get("bond_level"), 1))),
                    str(bb.get("last_sip_date", "")),
                    str(bb.get("notes", "")),
                    _to_bool(bb.get("is_secret", False)),
                    now,
                    now,
                ),
            )

        for al in bundle.get("night_alerts", []):
            t_al = str(al.get("title", "")).strip()
            if not t_al:
                continue
            conn.execute(
                """INSERT INTO night_alerts (
                    chronicle_id, title, target_time, target_night, category,
                    notes, triggered, is_active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_cid,
                    t_al,
                    str(al.get("target_time", "02:00")).strip() or "02:00",
                    max(0, _to_int(al.get("target_night"), 0)),
                    str(al.get("category", "Evento")).strip() or "Evento",
                    str(al.get("notes", "")),
                    _to_bool(al.get("triggered", False)),
                    _to_bool(al.get("is_active", True)),
                    now,
                ),
            )

        for zn in bundle.get("map_zones", []):
            lbl = str(zn.get("label", "")).strip()
            if not lbl:
                continue
            old_did = zn.get("domain_id")
            mapped_did = domain_map.get(int(old_did)) if old_did is not None else None
            conn.execute(
                """INSERT INTO map_zones (
                    chronicle_id, label, x_pct, y_pct, radius_pct, color,
                    domain_id, notes, is_secret, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_cid,
                    lbl,
                    max(0.0, min(100.0, _to_float(zn.get("x_pct"), 50.0))),
                    max(0.0, min(100.0, _to_float(zn.get("y_pct"), 50.0))),
                    max(3.0, min(45.0, _to_float(zn.get("radius_pct"), 12.0))),
                    str(zn.get("color", "#e11d48")).strip() or "#e11d48",
                    mapped_did,
                    str(zn.get("notes", "")),
                    _to_bool(zn.get("is_secret", False)),
                    now,
                ),
            )

        for it in bundle.get("items", []):
            nm_it = str(it.get("name", "")).strip()
            if not nm_it:
                continue
            old_hid = it.get("holder_id")
            old_sid = it.get("scene_id")
            conn.execute(
                """INSERT INTO chronicle_items (
                    chronicle_id, name, item_type, status, holder_id, holder_name,
                    scene_id, description, image_url, tags, is_secret, secret_notes,
                    history_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_cid,
                    nm_it,
                    str(it.get("item_type", "Reliquia")).strip() or "Reliquia",
                    str(it.get("status", "En posesión")).strip() or "En posesión",
                    char_map.get(int(old_hid)) if old_hid is not None else None,
                    str(it.get("holder_name", "")),
                    scene_map.get(int(old_sid)) if old_sid is not None else None,
                    str(it.get("description", "")),
                    str(it.get("image_url", "")),
                    str(it.get("tags", "")),
                    _to_bool(it.get("is_secret", False)),
                    str(it.get("secret_notes", "")),
                    _dump_json(it.get("history"), []),
                    now,
                    now,
                ),
            )

        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (new_cid,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


# ---------------------------------------------------------------------------
# Partidas (stories) — Crónica -> Partida -> Sesión -> Escenas
# ---------------------------------------------------------------------------


def create_story(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la partida es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO stories (
                chronicle_id, story_number, title, status, synopsis, themes,
                notes, is_secret, secret_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                max(1, _to_int(payload.get("story_number"), 1)),
                title,
                str(payload.get("status", "En curso")).strip() or "En curso",
                str(payload.get("synopsis", "")).strip(),
                str(payload.get("themes", "")).strip(),
                str(payload.get("notes", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM stories WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_story(row)


def update_story(db_path: Path | str, story_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la partida es obligatorio.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE stories
            SET story_number = ?, title = ?, status = ?, synopsis = ?, themes = ?,
                notes = ?, is_secret = ?, secret_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                max(1, _to_int(payload.get("story_number"), existing["story_number"])),
                title,
                str(payload.get("status", existing["status"])).strip() or "En curso",
                str(payload.get("synopsis", existing["synopsis"])).strip(),
                str(payload.get("themes", existing["themes"])).strip(),
                str(payload.get("notes", existing["notes"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                now,
                story_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        conn.commit()
        return serialize_story(row)


def delete_story(db_path: Path | str, story_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM stories WHERE id = ?", (story_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM stories WHERE id = ?", (story_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Diario de Sesiones y PX
# ---------------------------------------------------------------------------


def create_session(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la sesión es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        raw_story_id = payload.get("story_id")
        story_id = _to_int(raw_story_id, 0) or None if raw_story_id not in (None, "") else None
        if story_id is not None:
            st_ok = conn.execute(
                "SELECT 1 FROM stories WHERE id = ? AND chronicle_id = ?",
                (story_id, chronicle_id),
            ).fetchone()
            if not st_ok:
                story_id = None
        cur = conn.execute(
            """
            INSERT INTO sessions (
                chronicle_id, story_id, session_number, title, play_date, in_game_date,
                recap, highlights, next_hooks, xp_awarded, xp_notes,
                is_secret, secret_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                story_id,
                max(1, _to_int(payload.get("session_number"), 1)),
                title,
                str(payload.get("play_date", "")).strip(),
                str(payload.get("in_game_date", "")).strip(),
                str(payload.get("recap", "")).strip(),
                str(payload.get("highlights", "")).strip(),
                str(payload.get("next_hooks", "")).strip(),
                max(0, min(100, _to_int(payload.get("xp_awarded"), 0))),
                str(payload.get("xp_notes", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_session(row)


def update_session(db_path: Path | str, session_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la sesión es obligatorio.")
        if "story_id" in payload:
            raw_stid = payload.get("story_id")
            if raw_stid in (None, "", 0, "0"):
                story_id = None
            else:
                cand_stid = _to_int(raw_stid, 0) or None
                st_ok = conn.execute(
                    "SELECT 1 FROM stories WHERE id = ? AND chronicle_id = ?",
                    (cand_stid, existing["chronicle_id"]),
                ).fetchone()
                story_id = cand_stid if st_ok else None
        else:
            story_id = existing["story_id"]
        now = _now_iso()
        new_session_num = max(1, _to_int(payload.get("session_number"), existing["session_number"]))
        conn.execute(
            """
            UPDATE sessions
            SET story_id = ?, session_number = ?, title = ?, play_date = ?, in_game_date = ?,
                recap = ?, highlights = ?, next_hooks = ?, xp_awarded = ?,
                xp_notes = ?, is_secret = ?, secret_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                story_id,
                new_session_num,
                title,
                str(payload.get("play_date", existing["play_date"])).strip(),
                str(payload.get("in_game_date", existing["in_game_date"])).strip(),
                str(payload.get("recap", existing["recap"])).strip(),
                str(payload.get("highlights", existing["highlights"])).strip(),
                str(payload.get("next_hooks", existing["next_hooks"])).strip(),
                max(0, min(100, _to_int(payload.get("xp_awarded"), existing["xp_awarded"]))),
                str(payload.get("xp_notes", existing["xp_notes"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                now,
                session_id,
            ),
        )
        if new_session_num != existing["session_number"]:
            conn.execute(
                "UPDATE scenes SET session_number = ?, updated_at = ? WHERE session_id = ?",
                (new_session_num, now, session_id),
            )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        conn.commit()
        return serialize_session(row)


def delete_session(db_path: Path | str, session_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Dominios / Feudos / Rebaños
# ---------------------------------------------------------------------------


def create_domain(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("El nombre del dominio o feudo es obligatorio.")
    controller_id = _to_int(payload.get("controller_id"), 0) or None
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        ctrl_name = str(payload.get("controller_name", "")).strip()
        if controller_id and not ctrl_name:
            crow = conn.execute("SELECT name FROM characters WHERE id = ?", (controller_id,)).fetchone()
            if crow:
                ctrl_name = crow["name"]
        cur = conn.execute(
            """
            INSERT INTO domains (
                chronicle_id, name, domain_type, controller_id, controller_name,
                hunting_difficulty, masquerade_status, description, conflicts,
                map_image_url, is_secret, secret_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                name,
                str(payload.get("domain_type", "Distrito / Dominio")).strip(),
                controller_id,
                ctrl_name,
                max(1, min(10, _to_int(payload.get("hunting_difficulty"), 3))),
                str(payload.get("masquerade_status", "Segura")).strip(),
                str(payload.get("description", "")).strip(),
                str(payload.get("conflicts", "")).strip(),
                str(payload.get("map_image_url", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM domains WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_domain(row)


def update_domain(db_path: Path | str, domain_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM domains WHERE id = ?", (domain_id,)).fetchone()
        if not existing:
            return None
        name = str(payload.get("name", existing["name"])).strip()
        if not name:
            raise ValueError("El nombre del dominio o feudo es obligatorio.")
        if "controller_id" in payload:
            controller_id = _to_int(payload.get("controller_id"), 0) or None
        else:
            controller_id = existing["controller_id"]
        ctrl_name = str(payload.get("controller_name", existing["controller_name"])).strip()
        if controller_id and ("controller_id" in payload) and not payload.get("controller_name"):
            crow = conn.execute("SELECT name FROM characters WHERE id = ?", (controller_id,)).fetchone()
            ctrl_name = crow["name"] if crow else ""
        now = _now_iso()
        conn.execute(
            """
            UPDATE domains
            SET name = ?, domain_type = ?, controller_id = ?, controller_name = ?,
                hunting_difficulty = ?, masquerade_status = ?, description = ?,
                conflicts = ?, map_image_url = ?, is_secret = ?, secret_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                str(payload.get("domain_type", existing["domain_type"])).strip(),
                controller_id,
                ctrl_name,
                max(1, min(10, _to_int(payload.get("hunting_difficulty"), existing["hunting_difficulty"]))),
                str(payload.get("masquerade_status", existing["masquerade_status"])).strip(),
                str(payload.get("description", existing["description"])).strip(),
                str(payload.get("conflicts", existing["conflicts"])).strip(),
                str(payload.get("map_image_url", existing["map_image_url"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                now,
                domain_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM domains WHERE id = ?", (domain_id,)).fetchone()
        conn.commit()
        return serialize_domain(row)


def delete_domain(db_path: Path | str, domain_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM domains WHERE id = ?", (domain_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM domains WHERE id = ?", (domain_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Gestor de Combate e Iniciativa
# ---------------------------------------------------------------------------


def create_combat_entry(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    character_id = _to_int(payload.get("character_id"), 0) or None
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        name = str(payload.get("name", "")).strip()
        role = str(payload.get("role", "npc")).strip() or "npc"
        celerity = max(0, min(10, _to_int(payload.get("celerity_actions"), 0)))
        if character_id:
            crow = conn.execute("SELECT name, role, disciplines_json FROM characters WHERE id = ?", (character_id,)).fetchone()
            if crow:
                if not name:
                    name = crow["name"]
                role = crow["role"]
                if "celerity_actions" not in payload:
                    discs = _parse_json(crow["disciplines_json"], [])
                    for d in discs:
                        if str(d.get("name", "")).strip().lower().startswith("celeridad"):
                            celerity = int(d.get("level") or 0)
                            break
        if not name:
            raise ValueError("El nombre del combatiente es obligatorio.")
        cur = conn.execute(
            """
            INSERT INTO combat_entries (
                chronicle_id, character_id, name, role, initiative, celerity_actions,
                acted, notes, sort_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                character_id,
                name,
                role,
                _to_int(payload.get("initiative"), 0),
                celerity,
                _to_bool(payload.get("acted", False)),
                str(payload.get("notes", "")).strip(),
                _to_int(payload.get("sort_order"), 0),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM combat_entries WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_combat_entry(row)


def update_combat_entry(db_path: Path | str, entry_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM combat_entries WHERE id = ?", (entry_id,)).fetchone()
        if not existing:
            return None
        name = str(payload.get("name", existing["name"])).strip() or existing["name"]
        conn.execute(
            """
            UPDATE combat_entries
            SET name = ?, role = ?, initiative = ?, celerity_actions = ?,
                acted = ?, notes = ?, sort_order = ?
            WHERE id = ?
            """,
            (
                name,
                str(payload.get("role", existing["role"])).strip(),
                _to_int(payload.get("initiative"), existing["initiative"]),
                max(0, min(10, _to_int(payload.get("celerity_actions"), existing["celerity_actions"]))),
                _to_bool(payload["acted"]) if "acted" in payload else existing["acted"],
                str(payload.get("notes", existing["notes"])).strip(),
                _to_int(payload.get("sort_order"), existing["sort_order"]),
                entry_id,
            ),
        )
        row = conn.execute("SELECT * FROM combat_entries WHERE id = ?", (entry_id,)).fetchone()
        conn.commit()
        return serialize_combat_entry(row)


def delete_combat_entry(db_path: Path | str, entry_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM combat_entries WHERE id = ?", (entry_id,))
        conn.commit()
        return cur.rowcount > 0


def clear_combat(db_path: Path | str, chronicle_id: int) -> None:
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM combat_entries WHERE chronicle_id = ?", (chronicle_id,))
        conn.execute(
            "UPDATE chronicles SET combat_round = 1, combat_turn_index = 0, updated_at = ? WHERE id = ?",
            (_now_iso(), chronicle_id),
        )
        conn.commit()


def update_combat_state(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None
        new_round = max(1, _to_int(payload.get("combat_round"), existing["combat_round"]))
        new_turn = max(0, _to_int(payload.get("combat_turn_index"), existing["combat_turn_index"]))
        if payload.get("reset_acted"):
            conn.execute("UPDATE combat_entries SET acted = 0 WHERE chronicle_id = ?", (chronicle_id,))
        conn.execute(
            "UPDATE chronicles SET combat_round = ?, combat_turn_index = ?, updated_at = ? WHERE id = ?",
            (new_round, new_turn, _now_iso(), chronicle_id),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


def _calc_wound_penalty(char_row: sqlite3.Row, edition: str) -> int:
    if edition == "V5":
        return 0
    occ = int(char_row["health_aggravated"] or 0) + int(char_row["health_superficial"] or 0) + int(char_row["health_bashing"] or 0)
    if occ <= 1:
        return 0
    if occ <= 3:
        return -1
    if occ <= 5:
        return -2
    return -5


def roll_all_combat_initiatives(
    db_path: Path | str,
    chronicle_id: int,
    apply_wounds: bool = True,
) -> list[dict[str, Any]]:
    rng = random.SystemRandom()
    with get_connection(db_path) as conn:
        ch = conn.execute("SELECT edition FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not ch:
            raise LookupError("Crónica no encontrada.")
        edition = ch["edition"]
        entries = conn.execute(
            "SELECT * FROM combat_entries WHERE chronicle_id = ?",
            (chronicle_id,),
        ).fetchall()
        for ent in entries:
            bonus = 0
            if ent["character_id"]:
                crow = conn.execute("SELECT * FROM characters WHERE id = ?", (ent["character_id"],)).fetchone()
                if crow:
                    traits = _parse_json(crow["traits_json"], {})
                    attrs = traits.get("attributes", traits) if isinstance(traits, dict) else {}
                    dex = _to_int(attrs.get("Destreza"), 2)
                    wits = _to_int(attrs.get("Astucia"), 2)
                    bonus = dex + wits
                    if apply_wounds:
                        bonus += _calc_wound_penalty(crow, edition)
            total = rng.randint(1, 10) + bonus
            conn.execute(
                "UPDATE combat_entries SET initiative = ?, acted = 0 WHERE id = ?",
                (total, ent["id"]),
            )
        conn.execute(
            "UPDATE chronicles SET combat_round = 1, combat_turn_index = 0, updated_at = ? WHERE id = ?",
            (_now_iso(), chronicle_id),
        )
        rows = conn.execute(
            "SELECT * FROM combat_entries WHERE chronicle_id = ? ORDER BY initiative DESC, sort_order ASC, id ASC",
            (chronicle_id,),
        ).fetchall()
        conn.commit()
        return [serialize_combat_entry(r) for r in rows]


# ---------------------------------------------------------------------------
# Cronómetro de la Noche / Alba
# ---------------------------------------------------------------------------


def patch_chronicle_clock(
    db_path: Path | str,
    chronicle_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None

        location_name = str(payload.get("location_name", existing["location_name"])).strip() or "Madrid"
        latitude = _to_float(payload.get("latitude"), float(existing["latitude"]))
        longitude = _to_float(payload.get("longitude"), float(existing["longitude"]))
        tz_offset = _to_float(payload.get("tz_offset"), float(existing["tz_offset"]))
        twilight_type = str(payload.get("twilight_type", existing["twilight_type"])).strip().lower()
        if twilight_type not in astronomy.VALID_TWILIGHT_TYPES:
            raise ValueError("Tipo de crepúsculo inválido. Usa solar, civil, nautical o astronomical.")

        raw_date = str(payload.get("in_game_date", existing["in_game_date"])).strip() or "2026-11-14"
        in_game_date = astronomy.format_iso_date(astronomy.parse_iso_date(raw_date))
        night_count = max(1, _to_int(payload.get("night_count"), existing["night_count"]))
        night_time = str(payload.get("night_time", existing["night_time"])).strip() or "22:00"
        dawn_time = str(payload.get("dawn_time", existing["dawn_time"])).strip() or "06:00"

        advance_night = bool(payload.get("advance_night", False))
        auto_calc_dawn = bool(payload.get("auto_calc_dawn", False))
        astro_fields_changed = any(
            k in payload for k in ("location_name", "latitude", "longitude", "tz_offset", "in_game_date", "twilight_type")
        )

        if advance_night:
            night_count += 1
            in_game_date = astronomy.next_calendar_date(in_game_date)

        astro = astronomy.calculate_night_astronomy(in_game_date, latitude, longitude, tz_offset, twilight_type)

        if advance_night:
            if "night_time" not in payload:
                night_time = astro["effective_dusk"]
            if "dawn_time" not in payload:
                dawn_time = astro["effective_dawn"]
        elif auto_calc_dawn or (astro_fields_changed and "dawn_time" not in payload):
            dawn_time = astro["effective_dawn"]

        conn.execute(
            """
            UPDATE chronicles
            SET night_time = ?, dawn_time = ?, night_count = ?,
                location_name = ?, latitude = ?, longitude = ?, tz_offset = ?,
                in_game_date = ?, twilight_type = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                night_time,
                dawn_time,
                night_count,
                location_name,
                round(latitude, 4),
                round(longitude, 4),
                tz_offset,
                in_game_date,
                twilight_type,
                _now_iso(),
                chronicle_id,
            ),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        data = serialize_chronicle(row)
        data["astronomy"] = astro
        return data


# ---------------------------------------------------------------------------
# Bloc de notas rápido del Narrador, Ficha de Coterie y Temporizador en vivo
# ---------------------------------------------------------------------------


def patch_chronicle_scratchpad(
    db_path: Path | str,
    chronicle_id: int,
    text: str,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None
        clean = str(text or "")
        conn.execute(
            "UPDATE chronicles SET scratchpad = ?, updated_at = ? WHERE id = ?",
            (clean, _now_iso(), chronicle_id),
        )
        conn.commit()
        return {"chronicle_id": chronicle_id, "scratchpad": clean}


def patch_chronicle_coterie(
    db_path: Path | str,
    chronicle_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    if not isinstance(payload, dict):
        raise ValueError("Los datos de la Coterie deben ser un objeto JSON.")
    raw_bg = payload.get("shared_backgrounds") or []
    if not isinstance(raw_bg, list):
        raise ValueError("shared_backgrounds debe ser una lista.")
    cleaned_bg = []
    for item in raw_bg:
        if not isinstance(item, dict):
            continue
        nm = str(item.get("name", "")).strip()
        if not nm:
            continue
        cleaned_bg.append(
            {
                "name": nm,
                "rating": max(1, min(5, _to_int(item.get("rating"), 1))),
                "notes": str(item.get("notes", "")).strip(),
            }
        )
    coterie = {
        "name": str(payload.get("name", "")).strip(),
        "coterie_type": str(payload.get("coterie_type", "")).strip(),
        "haven_name": str(payload.get("haven_name", "")).strip(),
        "haven_location": str(payload.get("haven_location", "")).strip(),
        "domain_notes": str(payload.get("domain_notes", "")).strip(),
        "chasse": max(0, min(5, _to_int(payload.get("chasse"), 0))),
        "lien": max(0, min(5, _to_int(payload.get("lien"), 0))),
        "portillon": max(0, min(5, _to_int(payload.get("portillon"), 0))),
        "shared_backgrounds": cleaned_bg,
        "agreements": str(payload.get("agreements", "")).strip(),
        "notes": str(payload.get("notes", "")).strip(),
    }
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE chronicles SET coterie_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(coterie, ensure_ascii=False), _now_iso(), chronicle_id),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


def patch_chronicle_timer(
    db_path: Path | str,
    chronicle_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    action = str(payload.get("action", "start")).strip().lower()
    if action not in ("start", "pause", "resume", "clear"):
        raise ValueError("Acción inválida. Usa start, pause, resume o clear.")

    now_dt = datetime.now(timezone.utc).replace(microsecond=0)
    now_iso = now_dt.isoformat()

    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None

        label = str(existing["timer_label"] or "")
        end_at = str(existing["timer_end_at"] or "")
        rem_sec = max(0, int(existing["timer_remaining_sec"] or 0))
        running = 1 if existing["timer_running"] else 0

        if action == "start":
            seconds = max(5, min(7200, _to_int(payload.get("seconds"), 180)))
            label = str(payload.get("label", "Cuenta atrás")).strip() or "Cuenta atrás"
            rem_sec = seconds
            end_at = (now_dt + timedelta(seconds=seconds)).isoformat()
            running = 1
        elif action == "pause":
            if running and end_at:
                try:
                    end_dt = datetime.fromisoformat(end_at)
                    rem_sec = max(0, int(round((end_dt - now_dt).total_seconds())))
                except ValueError:
                    pass
            elif "remaining_sec" in payload:
                rem_sec = max(0, min(7200, _to_int(payload.get("remaining_sec"), rem_sec)))
            running = 0
            end_at = ""
        elif action == "resume":
            if rem_sec > 0:
                end_at = (now_dt + timedelta(seconds=rem_sec)).isoformat()
                running = 1
        elif action == "clear":
            label = ""
            end_at = ""
            rem_sec = 0
            running = 0

        conn.execute(
            """
            UPDATE chronicles
            SET timer_label = ?, timer_end_at = ?, timer_remaining_sec = ?, timer_running = ?, updated_at = ?
            WHERE id = ?
            """,
            (label, end_at, rem_sec, running, now_iso, chronicle_id),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        data = serialize_chronicle(row)
        data["server_now"] = now_iso
        return data


def patch_chronicle_spotlight(
    db_path: Path | str,
    chronicle_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    if not isinstance(payload, dict):
        raise ValueError("El cuerpo de spotlight debe ser un objeto JSON.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT id FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None
        action = str(payload.get("action", "")).strip().lower()
        if action == "clear" or payload.get("active") is False:
            spotlight: dict[str, Any] = {}
        else:
            title = str(payload.get("title", "")).strip()
            image_url = str(payload.get("image_url", "")).strip()
            if not title and not image_url:
                raise ValueError("Debes indicar un título o una imagen para proyectar en /mesa.")
            spotlight = {
                "active": True,
                "kind": str(payload.get("kind", "scene")).strip() or "scene",
                "title": title,
                "subtitle": str(payload.get("subtitle", "")).strip(),
                "caption": str(payload.get("caption", "")).strip(),
                "image_url": image_url,
                "updated_at": now,
            }
        conn.execute(
            "UPDATE chronicles SET spotlight_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(spotlight, ensure_ascii=False), now, chronicle_id),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


def patch_chronicle_factions(
    db_path: Path | str,
    chronicle_id: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    if not isinstance(payload, dict):
        raise ValueError("El cuerpo de facciones debe ser un objeto JSON.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        if not existing:
            return None

        if "masquerade_level" in payload:
            masq = max(0, min(5, _to_int(payload.get("masquerade_level"), 1)))
        else:
            masq = max(0, min(5, _to_int(existing["masquerade_level"], 1)))

        if "factions" in payload:
            raw_facs = payload.get("factions") or []
            if not isinstance(raw_facs, list):
                raise ValueError("factions debe ser una lista.")
            cleaned_facs = []
            for idx, item in enumerate(raw_facs):
                if not isinstance(item, dict):
                    continue
                nm = str(item.get("name", "")).strip()
                if not nm:
                    continue
                cleaned_facs.append(
                    {
                        "id": str(item.get("id") or f"fac-{idx + 1}"),
                        "name": nm,
                        "attitude": max(-2, min(2, _to_int(item.get("attitude"), 0))),
                        "notes": str(item.get("notes", "")).strip(),
                        "is_secret": bool(item.get("is_secret", False)),
                    }
                )
            factions_json = json.dumps(cleaned_facs, ensure_ascii=False)
        else:
            factions_json = existing["factions_json"] or "[]"

        conn.execute(
            "UPDATE chronicles SET factions_json = ?, masquerade_level = ?, updated_at = ? WHERE id = ?",
            (factions_json, masq, now, chronicle_id),
        )
        row = conn.execute("SELECT * FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone()
        conn.commit()
        return serialize_chronicle(row)


def create_hunt_log(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        char_id = _to_int(payload.get("character_id"), 0) or None
        char_name = str(payload.get("character_name", "")).strip()
        if char_id and not char_name:
            crow = conn.execute(
                "SELECT name FROM characters WHERE id = ? AND chronicle_id = ?",
                (char_id, chronicle_id),
            ).fetchone()
            if crow:
                char_name = str(crow["name"])
            else:
                char_id = None

        dom_id = _to_int(payload.get("domain_id"), 0) or None
        dom_name = str(payload.get("domain_name", "")).strip()
        if dom_id and not dom_name:
            drow = conn.execute(
                "SELECT name FROM domains WHERE id = ? AND chronicle_id = ?",
                (dom_id, chronicle_id),
            ).fetchone()
            if drow:
                dom_name = str(drow["name"])
            else:
                dom_id = None

        cur = conn.execute(
            """
            INSERT INTO hunt_logs (
                chronicle_id, character_id, character_name, domain_id, domain_name,
                method, prey, resonance, intensity, blood_delta, success,
                complication, night_label, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                char_id,
                char_name,
                dom_id,
                dom_name,
                str(payload.get("method", "")).strip(),
                str(payload.get("prey", "")).strip(),
                str(payload.get("resonance", "")).strip(),
                str(payload.get("intensity", "")).strip(),
                _to_int(payload.get("blood_delta"), 0),
                _to_bool(payload.get("success", True)),
                str(payload.get("complication", "")).strip(),
                str(payload.get("night_label", "")).strip(),
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM hunt_logs WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_hunt_log(row)


def delete_hunt_log(db_path: Path | str, log_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM hunt_logs WHERE id = ?", (log_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM hunt_logs WHERE id = ?", (log_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Rumores de la Corte / Ciudad
# ---------------------------------------------------------------------------


def create_rumor(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El titular del rumor es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO rumors (
                chronicle_id, title, content, source_label, truth_level,
                show_on_mesa, is_secret, tags, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                title,
                str(payload.get("content", "")).strip(),
                str(payload.get("source_label", "")).strip(),
                str(payload.get("truth_level", "Medio cierto")).strip() or "Medio cierto",
                _to_bool(payload.get("show_on_mesa", False)),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("tags", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM rumors WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_rumor(row)


def update_rumor(db_path: Path | str, rumor_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM rumors WHERE id = ?", (rumor_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El titular del rumor es obligatorio.")
        now = _now_iso()
        conn.execute(
            """
            UPDATE rumors
            SET title = ?, content = ?, source_label = ?, truth_level = ?,
                show_on_mesa = ?, is_secret = ?, tags = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                title,
                str(payload.get("content", existing["content"])).strip(),
                str(payload.get("source_label", existing["source_label"])).strip(),
                str(payload.get("truth_level", existing["truth_level"])).strip() or "Medio cierto",
                _to_bool(payload["show_on_mesa"]) if "show_on_mesa" in payload else existing["show_on_mesa"],
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("tags", existing["tags"])).strip() if "tags" in payload else existing["tags"],
                now,
                rumor_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM rumors WHERE id = ?", (rumor_id,)).fetchone()
        conn.commit()
        return serialize_rumor(row)


def delete_rumor(db_path: Path | str, rumor_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM rumors WHERE id = ?", (rumor_id,)).fetchone()
        if not row:
            return False
        _archive_to_trash(conn, row["chronicle_id"], "rumor", row["title"], serialize_rumor(row))
        conn.execute("DELETE FROM rumors WHERE id = ?", (rumor_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Proyectos de Downtime (entre sesiones)
# ---------------------------------------------------------------------------


def create_downtime(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título del proyecto es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        char_id = _to_int(payload.get("character_id"), 0) or None
        char_name = str(payload.get("character_name", "")).strip()
        if char_id and not char_name:
            crow = conn.execute(
                "SELECT name FROM characters WHERE id = ? AND chronicle_id = ?",
                (char_id, chronicle_id),
            ).fetchone()
            if crow:
                char_name = str(crow["name"])
            else:
                char_id = None
        target_steps = max(1, min(12, _to_int(payload.get("target_steps"), 3)))
        progress = max(0, min(target_steps, _to_int(payload.get("progress"), 0)))
        cur = conn.execute(
            """
            INSERT INTO downtime_projects (
                chronicle_id, character_id, character_name, title, category,
                period_label, goal, progress, target_steps, status, outcome,
                is_secret, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                char_id,
                char_name,
                title,
                str(payload.get("category", "Investigación")).strip() or "Investigación",
                str(payload.get("period_label", "")).strip(),
                str(payload.get("goal", "")).strip(),
                progress,
                target_steps,
                str(payload.get("status", "En curso")).strip() or "En curso",
                str(payload.get("outcome", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM downtime_projects WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_downtime(row)


def update_downtime(db_path: Path | str, project_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM downtime_projects WHERE id = ?", (project_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título del proyecto es obligatorio.")
        cid = existing["chronicle_id"]
        if "character_id" in payload:
            char_id = _to_int(payload.get("character_id"), 0) or None
            char_name = str(payload.get("character_name", "")).strip()
            if char_id and not char_name:
                crow = conn.execute("SELECT name FROM characters WHERE id = ? AND chronicle_id = ?", (char_id, cid)).fetchone()
                char_name = str(crow["name"]) if crow else ""
                if not crow:
                    char_id = None
        else:
            char_id = existing["character_id"]
            char_name = str(payload.get("character_name", existing["character_name"])).strip()
        target_steps = max(1, min(12, _to_int(payload.get("target_steps"), existing["target_steps"])))
        progress = max(0, min(target_steps, _to_int(payload.get("progress"), existing["progress"])))
        now = _now_iso()
        conn.execute(
            """
            UPDATE downtime_projects
            SET character_id = ?, character_name = ?, title = ?, category = ?,
                period_label = ?, goal = ?, progress = ?, target_steps = ?,
                status = ?, outcome = ?, is_secret = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                char_id,
                char_name,
                title,
                str(payload.get("category", existing["category"])).strip() or "Investigación",
                str(payload.get("period_label", existing["period_label"])).strip(),
                str(payload.get("goal", existing["goal"])).strip(),
                progress,
                target_steps,
                str(payload.get("status", existing["status"])).strip() or "En curso",
                str(payload.get("outcome", existing["outcome"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                now,
                project_id,
            ),
        )
        _touch_chronicle(conn, cid)
        row = conn.execute("SELECT * FROM downtime_projects WHERE id = ?", (project_id,)).fetchone()
        conn.commit()
        return serialize_downtime(row)


def delete_downtime(db_path: Path | str, project_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM downtime_projects WHERE id = ?", (project_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM downtime_projects WHERE id = ?", (project_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Pines interactivos del Mapa
# ---------------------------------------------------------------------------


def create_map_pin(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    label = str(payload.get("label", "")).strip()
    if not label:
        raise ValueError("La etiqueta del pin es obligatoria.")
    link_id = _to_int(payload.get("link_id"), 0) or None
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO map_pins (
                chronicle_id, label, x_pct, y_pct, pin_type, color,
                link_kind, link_id, notes, is_secret, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                label,
                max(0.0, min(100.0, _to_float(payload.get("x_pct"), 50.0))),
                max(0.0, min(100.0, _to_float(payload.get("y_pct"), 50.0))),
                str(payload.get("pin_type", "Dominio")).strip(),
                str(payload.get("color", "#e11d48")).strip() or "#e11d48",
                str(payload.get("link_kind", "")).strip(),
                link_id,
                str(payload.get("notes", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM map_pins WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_map_pin(row)


def update_map_pin(db_path: Path | str, pin_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM map_pins WHERE id = ?", (pin_id,)).fetchone()
        if not existing:
            return None
        label = str(payload.get("label", existing["label"])).strip()
        if not label:
            raise ValueError("La etiqueta del pin es obligatoria.")
        link_id = (_to_int(payload.get("link_id"), 0) or None) if "link_id" in payload else existing["link_id"]
        conn.execute(
            """
            UPDATE map_pins
            SET label = ?, x_pct = ?, y_pct = ?, pin_type = ?, color = ?,
                link_kind = ?, link_id = ?, notes = ?, is_secret = ?
            WHERE id = ?
            """,
            (
                label,
                max(0.0, min(100.0, _to_float(payload.get("x_pct"), existing["x_pct"]))),
                max(0.0, min(100.0, _to_float(payload.get("y_pct"), existing["y_pct"]))),
                str(payload.get("pin_type", existing["pin_type"])).strip(),
                str(payload.get("color", existing["color"])).strip() or "#e11d48",
                str(payload.get("link_kind", existing["link_kind"])).strip(),
                link_id,
                str(payload.get("notes", existing["notes"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                pin_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM map_pins WHERE id = ?", (pin_id,)).fetchone()
        conn.commit()
        return serialize_map_pin(row)


def delete_map_pin(db_path: Path | str, pin_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM map_pins WHERE id = ?", (pin_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM map_pins WHERE id = ?", (pin_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Plantillas propias de PNJ (globales entre crónicas)
# ---------------------------------------------------------------------------


def list_custom_templates(db_path: Path | str, edition: str | None = None) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        if edition and edition.upper() in VALID_EDITIONS:
            rows = conn.execute(
                "SELECT * FROM custom_templates WHERE edition = ? ORDER BY name COLLATE NOCASE ASC",
                (edition.upper(),),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM custom_templates ORDER BY edition ASC, name COLLATE NOCASE ASC"
            ).fetchall()
        return [serialize_custom_template(r) for r in rows]


def create_custom_template(db_path: Path | str, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("El nombre de la plantilla es obligatorio.")
    edition = str(payload.get("edition", "V5")).upper()
    if edition not in VALID_EDITIONS:
        raise ValueError("La edición debe ser 'V5', 'V20' o 'VDA20'.")
    tpl_data = payload.get("template")
    if not isinstance(tpl_data, dict):
        raise ValueError("Los datos de la plantilla deben ser un objeto JSON.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO custom_templates (name, edition, category, template_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                name,
                edition,
                str(payload.get("category", "Mis plantillas")).strip() or "Mis plantillas",
                json.dumps(tpl_data, ensure_ascii=False),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM custom_templates WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_custom_template(row)


def delete_custom_template(db_path: Path | str, template_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM custom_templates WHERE id = ?", (template_id,))
        conn.commit()
        return cur.rowcount > 0


# ---------------------------------------------------------------------------
# Semillas opcionales para nuevas crónicas (VDA20 / V20 / V5)
# ---------------------------------------------------------------------------


def _apply_seed_template(conn: sqlite3.Connection, cid: int, tpl: str, now: str) -> None:
    if tpl == "toledo_vda20":
        toledo_astro = astronomy.calculate_night_astronomy("1242-11-02", 39.8628, -4.0273, 0.0, "civil")
        conn.execute(
            """UPDATE chronicles
               SET setting = ?, synopsis = ?, tenets = ?,
                   night_time = ?, dawn_time = ?,
                   location_name = 'Toledo', latitude = 39.8628, longitude = -4.0273,
                   tz_offset = 0.0, in_game_date = '1242-11-02', twilight_type = 'civil'
               WHERE id = ?""",
            (
                "Toledo, 1242 — Corte nocturna entre Altos y Bajos Clanes",
                "En las noches tras la conquista de Córdoba, el arzobispo sospecha herejía bajo las murallas de Toledo. Una reliquia robada enfrenta a Lasombra, Ventrue y Capadocios.",
                "1. Respeta el Silencio de la Sangre ante los mortales.\n2. Honra la hospitalidad de tu señor feudal.\n3. Guarda tu Camino frente a la Bestia.",
                toledo_astro["effective_dusk"],
                toledo_astro["effective_dawn"],
                cid,
            ),
        )
        seeds = [
            ("pc", "Fray Gonzalo de Toledo", "El Cronista Pálido", "Capadocio", "Altos Clanes", "10.ª", 7, 7, 12, 13, 6, [{"name": "Mortis", "level": 2}, {"name": "Auspex", "level": 2}], {"road_name": "Camino de los Huesos", "court_title": "Erudito", "attributes": {"Fuerza": 2, "Destreza": 2, "Resistencia": 3, "Carisma": 2, "Manipulación": 3, "Apariencia": 2, "Percepción": 4, "Inteligencia": 4, "Astucia": 3}, "skills": {"Teología": 4, "Ocultismo": 3, "Medicina": 3, "Investigación": 3, "Academicismo": 3}}),
            ("pc", "Doña Aldonza de Guzmán", "Espada del Tajo", "Ventrue", "Altos Clanes", "9.ª", 7, 8, 13, 14, 7, [{"name": "Dominación", "level": 2}, {"name": "Presencia", "level": 2}, {"name": "Fortaleza", "level": 1}], {"road_name": "Camino de los Reyes", "court_title": "Heraldo", "attributes": {"Fuerza": 3, "Destreza": 3, "Resistencia": 3, "Carisma": 4, "Manipulación": 3, "Apariencia": 3, "Percepción": 3, "Inteligencia": 3, "Astucia": 3}, "skills": {"Etiqueta": 3, "Liderazgo": 3, "Montar": 3, "Armas Cuerpo a Cuerpo": 3, "Senescal": 2}}),
            ("pc", "Sancho el Oscuro", "Sombra del Zocodover", "Nosferatu", "Bajos Clanes", "11.ª", 7, 6, 11, 12, 6, [{"name": "Ofuscación", "level": 3}, {"name": "Animalismo", "level": 2}], {"road_name": "Camino de la Bestia", "court_title": "Espía", "attributes": {"Fuerza": 3, "Destreza": 4, "Resistencia": 3, "Carisma": 1, "Manipulación": 3, "Apariencia": 0, "Percepción": 4, "Inteligencia": 3, "Astucia": 4}, "skills": {"Sigilo": 4, "Alerta": 3, "Latrocinio": 3, "Arquería": 2, "Sabiduría Popular": 2}}),
            ("npc", "Don Ramiro de Velasco", "Príncipe de Toledo", "Lasombra", "Altos Clanes", "7.ª", 7, 9, 18, 20, 5, [{"name": "Obtenebración", "level": 4}, {"name": "Dominación", "level": 4}, {"name": "Potencia", "level": 3}], {"road_name": "Camino de la Noche", "court_title": "Príncipe"}),
            ("antagonist", "Inquisidor Fray Bernardo", "Martillo de la Fe", "Mortal / Inquisición", "Inquisición / Iglesia", "Mortal", 7, 8, 10, 10, 8, [{"name": "Fe Verdadera", "level": 3}], {"road_name": "Camino del Cielo", "court_title": ""}),
            ("npc", "Zaynab de Córdoba", "Custodia del Archivo", "Assamita", "Bajos Clanes", "9.ª", 7, 7, 13, 14, 6, [{"name": "Extinción", "level": 2}, {"name": "Celeridad", "level": 3}, {"name": "Ofuscación", "level": 2}], {"road_name": "Camino de la Sangre", "court_title": "Sheriff"}),
        ]
        ids = {}
        for idx, (role, name, alias, clan, sect, gen, hp, wp, bp, bpm, hum, discs, traits) in enumerate(seeds):
            c = conn.execute(
                """INSERT INTO characters (chronicle_id, role, name, alias, clan, sect, generation, health_max, willpower_max, blood_pool, blood_pool_max, humanity, disciplines_json, traits_json, quick_pool, graph_x, graph_y, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (cid, role, name, alias, clan, sect, gen, hp, wp, bp, bpm, hum, json.dumps(discs, ensure_ascii=False), json.dumps(traits, ensure_ascii=False), 6 if role == "pc" else 8, -180 + (idx % 3) * 180, -100 + (idx // 3) * 200, now, now),
            )
            ids[name] = c.lastrowid
        st_cur = conn.execute(
            """INSERT INTO stories (chronicle_id, story_number, title, status, synopsis, created_at, updated_at)
               VALUES (?, 1, 'El Relicario de San Cristóbal', 'En curso', 'Un robo sacrílego enfrenta a los clanes bajo las murallas de Toledo.', ?, ?)""",
            (cid, now, now),
        )
        s_cur = conn.execute(
            """INSERT INTO sessions (chronicle_id, story_id, session_number, title, in_game_date, recap, created_at, updated_at)
               VALUES (?, ?, 1, 'Cónclave bajo la Mezquita', '2 de noviembre de 1242', 'Primera reunión de la corte nocturna tras el robo del relicario.', ?, ?)""",
            (cid, st_cur.lastrowid, now, now),
        )
        conn.execute(
            """INSERT INTO scenes (chronicle_id, session_id, session_number, scene_order, title, location, scene_type, status, mood_sensory, objectives, character_ids_json, created_at, updated_at)
               VALUES (?, ?, 1, 1, 'Cónclave bajo la Mezquita', 'Subterráneos de San Cristóbal', 'Elíseo', 'En curso', 'Antorchas humeantes, incienso rancio y el susurro de la piedra antigua.', 'Exponer la pérdida del relicario ante Don Ramiro.', ?, ?, ?)""",
            (cid, s_cur.lastrowid, json.dumps([ids["Fray Gonzalo de Toledo"], ids["Doña Aldonza de Guzmán"], ids["Sancho el Oscuro"], ids["Don Ramiro de Velasco"]]), now, now),
        )
        conn.execute(
            """INSERT INTO domains (chronicle_id, name, domain_type, controller_id, controller_name, hunting_difficulty, masquerade_status, description, created_at, updated_at)
               VALUES (?, 'Alcázar y Muralla Norte', 'Feudo / Comarca', ?, 'Don Ramiro de Velasco', 3, 'Bajo presión', 'Centro de poder nocturno y guardia feudal.', ?, ?)""",
            (cid, ids["Don Ramiro de Velasco"], now, now),
        )
        conn.execute(
            """INSERT INTO codex_entries (chronicle_id, title, category, tags, content, show_on_mesa, is_secret, created_at, updated_at)
               VALUES (?, 'Carta lacrada del Arzobispo', 'Handout', 'reliquia, iglesia, toledo', '«Se nos informa que los [[Hijos de la Noche]] profanan el osario de San Vicente. Tres días doy antes de ordenar la hoguera.»', 1, 0, ?, ?)""",
            (cid, now, now),
        )
        conn.execute(
            """INSERT INTO relationships (chronicle_id, source_id, target_id, rel_type, label, strength, bidirectional, is_secret, created_at, updated_at)
               VALUES (?, ?, ?, 'Prestación', 'Deuda de hospitalidad', 2, 0, 0, ?, ?)""",
            (cid, ids["Doña Aldonza de Guzmán"], ids["Don Ramiro de Velasco"], now, now),
        )
        conn.execute(
            """INSERT INTO blood_bonds (chronicle_id, thrall_id, regnant_id, bond_level, last_sip_date, notes, is_secret, created_at, updated_at)
               VALUES (?, ?, ?, 1, '1242-09-14', 'Primer sorbo durante el juramento feudal.', 1, ?, ?)""",
            (cid, ids["Sancho el Oscuro"], ids["Don Ramiro de Velasco"], now, now),
        )
    elif tpl == "sevilla_v20":
        sev_astro = astronomy.calculate_night_astronomy("1998-04-28", 37.3891, -5.9845, 2.0, "civil")
        conn.execute(
            """UPDATE chronicles
               SET setting = ?, synopsis = ?, tenets = ?,
                   night_time = ?, dawn_time = ?,
                   location_name = 'Sevilla', latitude = 37.3891, longitude = -5.9845,
                   tz_offset = 2.0, in_game_date = '1998-04-28', twilight_type = 'civil'
               WHERE id = ?""",
            (
                "Sevilla, 1998 — Camarilla frente a infiltración del Sabbat",
                "Durante una calurosa semana de feria, dos neonatos desaparecen cerca del Guadalquivir y aparece el símbolo de la Mano Negra en la Torre del Oro.",
                "Las Seis Tradiciones de la Camarilla rigen cada rincón de la ciudad.",
                sev_astro["effective_dusk"],
                sev_astro["effective_dawn"],
                cid,
            ),
        )
        seeds = [
            ("pc", "Isabel de Triana", "La Bailaora", "Toreador", "Camarilla", "11.ª", 7, 7, 11, 12, 7, [{"name": "Presencia", "level": 2}, {"name": "Auspex", "level": 2}, {"name": "Celeridad", "level": 1}], {"court_title": "Arpía menor"}),
            ("pc", "Rafael Morales", "El Notario", "Tremere", "Camarilla", "10.ª", 7, 8, 12, 13, 6, [{"name": "Taumaturgia", "level": 3}, {"name": "Dominación", "level": 1}], {"court_title": "Hechicero"}),
            ("pc", "Darío Vega", "Perro del Puerto", "Gangrel", "Camarilla", "12.ª", 7, 6, 10, 11, 7, [{"name": "Protean", "level": 2}, {"name": "Fortaleza", "level": 2}], {"court_title": "Explorador"}),
            ("npc", "Príncipe Luis de Santamaría", "Señor del Arenal", "Ventrue", "Camarilla", "8.ª", 7, 9, 14, 15, 5, [{"name": "Dominación", "level": 4}, {"name": "Presencia", "level": 4}, {"name": "Fortaleza", "level": 3}], {"court_title": "Príncipe"}),
            ("antagonist", "Sombra de Córdoba", "Obispo de Manada", "Lasombra", "Sabbat", "9.ª", 7, 8, 13, 14, 4, [{"name": "Obtenebración", "level": 3}, {"name": "Potencia", "level": 2}], {"court_title": ""}),
        ]
        ids = {}
        for idx, (role, name, alias, clan, sect, gen, hp, wp, bp, bpm, hum, discs, traits) in enumerate(seeds):
            c = conn.execute(
                """INSERT INTO characters (chronicle_id, role, name, alias, clan, sect, generation, health_max, willpower_max, blood_pool, blood_pool_max, humanity, disciplines_json, traits_json, quick_pool, graph_x, graph_y, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (cid, role, name, alias, clan, sect, gen, hp, wp, bp, bpm, hum, json.dumps(discs, ensure_ascii=False), json.dumps(traits, ensure_ascii=False), 6 if role == "pc" else 8, -160 + (idx % 3) * 160, -90 + (idx // 3) * 180, now, now),
            )
            ids[name] = c.lastrowid
        st_cur = conn.execute(
            """INSERT INTO stories (chronicle_id, story_number, title, status, synopsis, created_at, updated_at)
               VALUES (?, 1, 'Sombras en el Guadalquivir', 'En curso', 'Dos neonatos desaparecidos y el sello de la Mano Negra sacuden la feria.', ?, ?)""",
            (cid, now, now),
        )
        s_cur = conn.execute(
            """INSERT INTO sessions (chronicle_id, story_id, session_number, title, in_game_date, recap, created_at, updated_at)
               VALUES (?, ?, 1, 'Sombras en el Guadalquivir', '28 de abril de 1998', 'Inicio de la investigación sobre los neonatos desaparecidos.', ?, ?)""",
            (cid, st_cur.lastrowid, now, now),
        )
        conn.execute(
            """INSERT INTO scenes (chronicle_id, session_id, session_number, scene_order, title, location, scene_type, status, mood_sensory, objectives, character_ids_json, created_at, updated_at)
               VALUES (?, ?, 1, 1, 'Sombras en el Guadalquivir', 'Muelle de la Torre del Oro', 'Investigación', 'En curso', 'Aire tibio de azahar, reflejos rojos sobre el río y olor a hierro oxidado.', 'Seguir el rastro de los neonatos desaparecidos.', ?, ?, ?)""",
            (cid, s_cur.lastrowid, json.dumps([ids["Isabel de Triana"], ids["Rafael Morales"], ids["Darío Vega"]]), now, now),
        )
        conn.execute(
            """INSERT INTO codex_entries (chronicle_id, title, category, tags, content, show_on_mesa, is_secret, created_at, updated_at)
               VALUES (?, 'Nota anónima en la barra', 'Handout', 'sabbat, pista, rio', '«Preguntad a [[Darío Vega]] qué vio flotar bajo el puente de Triana a las tres.»', 1, 0, ?, ?)""",
            (cid, now, now),
        )
    elif tpl == "madrid_v5":
        _seed_demo_chronicle(conn)


# ---------------------------------------------------------------------------
# Códice / Wiki / Handouts
# ---------------------------------------------------------------------------


def create_codex_entry(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la entrada del códice es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """INSERT INTO codex_entries (chronicle_id, title, category, tags, content, image_url, show_on_mesa, is_secret, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                chronicle_id,
                title,
                str(payload.get("category", "Lore")).strip() or "Lore",
                str(payload.get("tags", "")).strip(),
                str(payload.get("content", "")).strip(),
                str(payload.get("image_url", "")).strip(),
                _to_bool(payload.get("show_on_mesa", False)),
                _to_bool(payload.get("is_secret", False)),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM codex_entries WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_codex_entry(row)


def update_codex_entry(db_path: Path | str, entry_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM codex_entries WHERE id = ?", (entry_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la entrada es obligatorio.")
        conn.execute(
            """UPDATE codex_entries SET title = ?, category = ?, tags = ?, content = ?, image_url = ?, show_on_mesa = ?, is_secret = ?, updated_at = ?
               WHERE id = ?""",
            (
                title,
                str(payload.get("category", existing["category"])).strip(),
                str(payload.get("tags", existing["tags"])).strip(),
                str(payload.get("content", existing["content"])).strip(),
                str(payload.get("image_url", existing["image_url"])).strip(),
                _to_bool(payload["show_on_mesa"]) if "show_on_mesa" in payload else existing["show_on_mesa"],
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                _now_iso(),
                entry_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM codex_entries WHERE id = ?", (entry_id,)).fetchone()
        conn.commit()
        return serialize_codex_entry(row)


def delete_codex_entry(db_path: Path | str, entry_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM codex_entries WHERE id = ?", (entry_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM codex_entries WHERE id = ?", (entry_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Susurros privados al jugador (/mesa)
# ---------------------------------------------------------------------------


def create_whisper(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    message = str(payload.get("message", "")).strip()
    if not message:
        raise ValueError("El mensaje del susurro no puede estar vacío.")
    target_id = _to_int(payload.get("target_character_id"), 0) or None
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        target_name = str(payload.get("target_name", "")).strip()
        if target_id and not target_name:
            crow = conn.execute("SELECT name FROM characters WHERE id = ?", (target_id,)).fetchone()
            if crow:
                target_name = crow["name"]
        cur = conn.execute(
            """INSERT INTO whispers (chronicle_id, target_character_id, target_name, sender_label, message, is_read, created_at)
               VALUES (?, ?, ?, ?, ?, 0, ?)""",
            (
                chronicle_id,
                target_id,
                target_name,
                str(payload.get("sender_label", "Narrador")).strip() or "Narrador",
                message,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM whispers WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_whisper(row)


def delete_whisper(db_path: Path | str, whisper_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM whispers WHERE id = ?", (whisper_id,))
        conn.commit()
        return cur.rowcount > 0


# ---------------------------------------------------------------------------
# Vínculos de Sangre (niveles 1–3)
# ---------------------------------------------------------------------------


def create_blood_bond(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    thrall_id = _to_int(payload.get("thrall_id"), 0)
    regnant_id = _to_int(payload.get("regnant_id"), 0)
    if not thrall_id or not regnant_id or thrall_id == regnant_id:
        raise ValueError("Debes elegir un vinculado (esclavo) y un regente distintos.")
    level = max(1, min(3, _to_int(payload.get("bond_level"), 1)))
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """INSERT INTO blood_bonds (chronicle_id, thrall_id, regnant_id, bond_level, last_sip_date, notes, is_secret, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                chronicle_id,
                thrall_id,
                regnant_id,
                level,
                str(payload.get("last_sip_date", "")).strip(),
                str(payload.get("notes", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM blood_bonds WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_blood_bond(row)


def update_blood_bond(db_path: Path | str, bond_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM blood_bonds WHERE id = ?", (bond_id,)).fetchone()
        if not existing:
            return None
        level = max(1, min(3, _to_int(payload.get("bond_level"), existing["bond_level"])))
        conn.execute(
            """UPDATE blood_bonds SET bond_level = ?, last_sip_date = ?, notes = ?, is_secret = ?, updated_at = ?
               WHERE id = ?""",
            (
                level,
                str(payload.get("last_sip_date", existing["last_sip_date"])).strip(),
                str(payload.get("notes", existing["notes"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                _now_iso(),
                bond_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM blood_bonds WHERE id = ?", (bond_id,)).fetchone()
        conn.commit()
        return serialize_blood_bond(row)


def delete_blood_bond(db_path: Path | str, bond_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM blood_bonds WHERE id = ?", (bond_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM blood_bonds WHERE id = ?", (bond_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Alertas del Reloj Nocturno
# ---------------------------------------------------------------------------


def create_night_alert(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    if not title:
        raise ValueError("El título de la alerta es obligatorio.")
    target_time = str(payload.get("target_time", "02:00")).strip() or "02:00"
    if len(target_time) != 5 or target_time[2] != ":":
        target_time = "02:00"
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        cur = conn.execute(
            """
            INSERT INTO night_alerts (
                chronicle_id, title, target_time, target_night, category,
                notes, triggered, is_active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                title,
                target_time,
                max(0, _to_int(payload.get("target_night"), 0)),
                str(payload.get("category", "Evento")).strip() or "Evento",
                str(payload.get("notes", "")).strip(),
                _to_bool(payload.get("triggered", False)),
                _to_bool(payload.get("is_active", True)),
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM night_alerts WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_night_alert(row)


def update_night_alert(db_path: Path | str, alert_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM night_alerts WHERE id = ?", (alert_id,)).fetchone()
        if not existing:
            return None
        title = str(payload.get("title", existing["title"])).strip()
        if not title:
            raise ValueError("El título de la alerta es obligatorio.")
        target_time = str(payload.get("target_time", existing["target_time"])).strip() or existing["target_time"]
        if len(target_time) != 5 or target_time[2] != ":":
            target_time = existing["target_time"]
        conn.execute(
            """
            UPDATE night_alerts
            SET title = ?, target_time = ?, target_night = ?, category = ?,
                notes = ?, triggered = ?, is_active = ?
            WHERE id = ?
            """,
            (
                title,
                target_time,
                max(0, _to_int(payload.get("target_night"), existing["target_night"])),
                str(payload.get("category", existing["category"])).strip() or "Evento",
                str(payload.get("notes", existing["notes"])).strip(),
                _to_bool(payload["triggered"]) if "triggered" in payload else existing["triggered"],
                _to_bool(payload["is_active"]) if "is_active" in payload else existing["is_active"],
                alert_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM night_alerts WHERE id = ?", (alert_id,)).fetchone()
        conn.commit()
        return serialize_night_alert(row)


def delete_night_alert(db_path: Path | str, alert_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM night_alerts WHERE id = ?", (alert_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM night_alerts WHERE id = ?", (alert_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Zonas de Dominio en el Mapa
# ---------------------------------------------------------------------------


def create_map_zone(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    label = str(payload.get("label", "")).strip()
    if not label:
        raise ValueError("El nombre de la zona es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        domain_id = _to_int(payload.get("domain_id"), 0) or None
        if domain_id:
            drow = conn.execute(
                "SELECT id FROM domains WHERE id = ? AND chronicle_id = ?",
                (domain_id, chronicle_id),
            ).fetchone()
            if not drow:
                domain_id = None
        cur = conn.execute(
            """
            INSERT INTO map_zones (
                chronicle_id, label, x_pct, y_pct, radius_pct, color,
                domain_id, notes, is_secret, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                label,
                max(0.0, min(100.0, _to_float(payload.get("x_pct"), 50.0))),
                max(0.0, min(100.0, _to_float(payload.get("y_pct"), 50.0))),
                max(3.0, min(45.0, _to_float(payload.get("radius_pct"), 12.0))),
                str(payload.get("color", "#e11d48")).strip() or "#e11d48",
                domain_id,
                str(payload.get("notes", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM map_zones WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_map_zone(row)


def update_map_zone(db_path: Path | str, zone_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM map_zones WHERE id = ?", (zone_id,)).fetchone()
        if not existing:
            return None
        label = str(payload.get("label", existing["label"])).strip()
        if not label:
            raise ValueError("El nombre de la zona es obligatorio.")
        if "domain_id" in payload:
            domain_id = _to_int(payload.get("domain_id"), 0) or None
            if domain_id:
                drow = conn.execute(
                    "SELECT id FROM domains WHERE id = ? AND chronicle_id = ?",
                    (domain_id, existing["chronicle_id"]),
                ).fetchone()
                if not drow:
                    domain_id = None
        else:
            domain_id = existing["domain_id"]
        conn.execute(
            """
            UPDATE map_zones
            SET label = ?, x_pct = ?, y_pct = ?, radius_pct = ?, color = ?,
                domain_id = ?, notes = ?, is_secret = ?
            WHERE id = ?
            """,
            (
                label,
                max(0.0, min(100.0, _to_float(payload.get("x_pct"), existing["x_pct"]))),
                max(0.0, min(100.0, _to_float(payload.get("y_pct"), existing["y_pct"]))),
                max(3.0, min(45.0, _to_float(payload.get("radius_pct"), existing["radius_pct"]))),
                str(payload.get("color", existing["color"])).strip() or "#e11d48",
                domain_id,
                str(payload.get("notes", existing["notes"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                zone_id,
            ),
        )
        _touch_chronicle(conn, existing["chronicle_id"])
        row = conn.execute("SELECT * FROM map_zones WHERE id = ?", (zone_id,)).fetchone()
        conn.commit()
        return serialize_map_zone(row)


def delete_map_zone(db_path: Path | str, zone_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM map_zones WHERE id = ?", (zone_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM map_zones WHERE id = ?", (zone_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Objetos Clave y Reliquias (con historial de portadores)
# ---------------------------------------------------------------------------


def create_chronicle_item(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("El nombre del objeto es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        holder_id = _to_int(payload.get("holder_id"), 0) or None
        holder_name = str(payload.get("holder_name", "")).strip()
        if holder_id:
            crow = conn.execute(
                "SELECT name FROM characters WHERE id = ? AND chronicle_id = ?",
                (holder_id, chronicle_id),
            ).fetchone()
            if crow:
                holder_name = str(crow["name"])
            else:
                holder_id = None
        scene_id = _to_int(payload.get("scene_id"), 0) or None
        if scene_id:
            srow = conn.execute(
                "SELECT id FROM scenes WHERE id = ? AND chronicle_id = ?",
                (scene_id, chronicle_id),
            ).fetchone()
            if not srow:
                scene_id = None
        hist = payload.get("history")
        history_list = hist if isinstance(hist, list) else []
        if not history_list and holder_name:
            history_list = [{
                "date": now[:10],
                "from": "—",
                "to": holder_name,
                "note": str(payload.get("transfer_note", "Registro inicial")).strip() or "Registro inicial",
            }]
        cur = conn.execute(
            """
            INSERT INTO chronicle_items (
                chronicle_id, name, item_type, status, holder_id, holder_name,
                scene_id, description, image_url, tags, is_secret, secret_notes,
                history_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                name,
                str(payload.get("item_type", "Reliquia")).strip() or "Reliquia",
                str(payload.get("status", "En posesión")).strip() or "En posesión",
                holder_id,
                holder_name,
                scene_id,
                str(payload.get("description", "")).strip(),
                str(payload.get("image_url", "")).strip(),
                str(payload.get("tags", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                json.dumps(history_list, ensure_ascii=False),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM chronicle_items WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_chronicle_item(row)


def update_chronicle_item(db_path: Path | str, item_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM chronicle_items WHERE id = ?", (item_id,)).fetchone()
        if not existing:
            return None
        cid = existing["chronicle_id"]
        name = str(payload.get("name", existing["name"])).strip()
        if not name:
            raise ValueError("El nombre del objeto es obligatorio.")
        old_holder_id = existing["holder_id"]
        old_holder_name = str(existing["holder_name"] or "")

        if "holder_id" in payload:
            holder_id = _to_int(payload.get("holder_id"), 0) or None
            if holder_id:
                crow = conn.execute(
                    "SELECT name FROM characters WHERE id = ? AND chronicle_id = ?",
                    (holder_id, cid),
                ).fetchone()
                if crow:
                    holder_name = str(crow["name"])
                else:
                    holder_id = None
                    holder_name = str(payload.get("holder_name", "")).strip()
            else:
                holder_name = str(payload.get("holder_name", "")).strip()
        else:
            holder_id = old_holder_id
            holder_name = str(payload.get("holder_name", old_holder_name)).strip()

        if "scene_id" in payload:
            scene_id = _to_int(payload.get("scene_id"), 0) or None
            if scene_id:
                srow = conn.execute(
                    "SELECT id FROM scenes WHERE id = ? AND chronicle_id = ?",
                    (scene_id, cid),
                ).fetchone()
                if not srow:
                    scene_id = None
        else:
            scene_id = existing["scene_id"]

        history_list = _parse_json(existing["history_json"], [])
        if not isinstance(history_list, list):
            history_list = []
        if "history" in payload and isinstance(payload["history"], list):
            history_list = payload["history"]
        elif holder_id != old_holder_id or holder_name != old_holder_name:
            history_list.append({
                "date": str(payload.get("transfer_date", "")).strip() or _now_iso()[:10],
                "from": old_holder_name or "Sin portador",
                "to": holder_name or "Sin portador",
                "note": str(payload.get("transfer_note", "")).strip(),
            })

        now = _now_iso()
        conn.execute(
            """
            UPDATE chronicle_items
            SET name = ?, item_type = ?, status = ?, holder_id = ?, holder_name = ?,
                scene_id = ?, description = ?, image_url = ?, tags = ?, is_secret = ?,
                secret_notes = ?, history_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                str(payload.get("item_type", existing["item_type"])).strip() or "Reliquia",
                str(payload.get("status", existing["status"])).strip() or "En posesión",
                holder_id,
                holder_name,
                scene_id,
                str(payload.get("description", existing["description"])).strip(),
                str(payload.get("image_url", existing["image_url"])).strip(),
                str(payload.get("tags", existing["tags"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                json.dumps(history_list, ensure_ascii=False),
                now,
                item_id,
            ),
        )
        _touch_chronicle(conn, cid)
        row = conn.execute("SELECT * FROM chronicle_items WHERE id = ?", (item_id,)).fetchone()
        conn.commit()
        return serialize_chronicle_item(row)


def delete_chronicle_item(db_path: Path | str, item_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT chronicle_id FROM chronicle_items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM chronicle_items WHERE id = ?", (item_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True


# ---------------------------------------------------------------------------
# Papelera de reciclaje / Restauración de borrados accidentales
# ---------------------------------------------------------------------------


def list_trash(db_path: Path | str, chronicle_id: int) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM trash_items WHERE chronicle_id = ? ORDER BY id DESC LIMIT 40",
            (chronicle_id,),
        ).fetchall()
        return [serialize_trash_item(r) for r in rows]


def restore_trash_item(db_path: Path | str, trash_id: int) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        trow = conn.execute("SELECT * FROM trash_items WHERE id = ?", (trash_id,)).fetchone()
        if not trow:
            return None
        cid = int(trow["chronicle_id"])
        etype = str(trow["entity_type"])
        data = _parse_json(trow["payload_json"], {})
        if not isinstance(data, dict):
            data = {}
        now = _now_iso()
        restored: dict[str, Any]

        if etype == "character":
            cur = conn.execute(
                """
                INSERT INTO characters (
                    chronicle_id, role, name, alias, player_name, clan, sect, generation,
                    portrait_url, predator_type, concept, sire, nature_demeanor, threat_level,
                    status, is_secret, health_max, health_superficial, health_aggravated,
                    health_bashing, willpower_max, willpower_superficial, willpower_aggravated,
                    hunger, blood_potency, blood_pool, blood_pool_max, humanity, stains,
                    disciplines_json, traits_json, ambition_desire, touchstones,
                    quick_pool, general_difficulty, motivations, notes, secret_notes,
                    tags, graph_x, graph_y, created_at, updated_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                )
                """,
                (
                    cid,
                    data.get("role", "npc") if data.get("role") in ("pc", "npc", "antagonist") else "npc",
                    str(data.get("name") or trow["title"] or "Sin nombre").strip(),
                    str(data.get("alias", "")),
                    str(data.get("player_name", "")),
                    str(data.get("clan", "")),
                    str(data.get("sect", "")),
                    str(data.get("generation", "")),
                    str(data.get("portrait_url", "")),
                    str(data.get("predator_type", "")),
                    str(data.get("concept", "")),
                    str(data.get("sire", "")),
                    str(data.get("nature_demeanor", "")),
                    str(data.get("threat_level", "Media")),
                    str(data.get("status", "Activo")),
                    _to_bool(data.get("is_secret", False)),
                    max(1, _to_int(data.get("health_max"), 7)),
                    max(0, _to_int(data.get("health_superficial"), 0)),
                    max(0, _to_int(data.get("health_aggravated"), 0)),
                    max(0, _to_int(data.get("health_bashing"), 0)),
                    max(1, _to_int(data.get("willpower_max"), 6)),
                    max(0, _to_int(data.get("willpower_superficial"), 0)),
                    max(0, _to_int(data.get("willpower_aggravated"), 0)),
                    max(0, min(5, _to_int(data.get("hunger"), 1))),
                    max(0, min(10, _to_int(data.get("blood_potency"), 1))),
                    max(0, _to_int(data.get("blood_pool"), 10)),
                    max(0, _to_int(data.get("blood_pool_max"), 10)),
                    max(0, min(10, _to_int(data.get("humanity"), 7))),
                    max(0, min(10, _to_int(data.get("stains"), 0))),
                    _dump_json(data.get("disciplines"), []),
                    _dump_json(data.get("traits"), {}),
                    str(data.get("ambition_desire", "")),
                    str(data.get("touchstones", "")),
                    max(1, min(30, _to_int(data.get("quick_pool"), 5))),
                    max(1, min(10, _to_int(data.get("general_difficulty"), 3))),
                    str(data.get("motivations", "")),
                    str(data.get("notes", "")),
                    str(data.get("secret_notes", "")),
                    str(data.get("tags", "")),
                    _to_float(data.get("graph_x"), 0.0),
                    _to_float(data.get("graph_y"), 0.0),
                    now,
                    now,
                ),
            )
            restored = serialize_character(conn.execute("SELECT * FROM characters WHERE id = ?", (cur.lastrowid,)).fetchone())
        elif etype == "scene":
            sess_id = _to_int(data.get("session_id"), 0) or None
            if sess_id and not conn.execute(
                "SELECT 1 FROM sessions WHERE id = ? AND chronicle_id = ?", (sess_id, cid)
            ).fetchone():
                sess_id = None
            loc_id = _to_int(data.get("location_id"), 0) or None
            if loc_id and not conn.execute(
                "SELECT 1 FROM locations WHERE id = ? AND chronicle_id = ?", (loc_id, cid)
            ).fetchone():
                loc_id = None
            raw_cids = data.get("character_ids") if isinstance(data.get("character_ids"), list) else []
            valid_cids = []
            for chid in raw_cids:
                if conn.execute("SELECT 1 FROM characters WHERE id = ? AND chronicle_id = ?", (_to_int(chid, 0), cid)).fetchone():
                    valid_cids.append(_to_int(chid, 0))
            cur = conn.execute(
                """
                INSERT INTO scenes (
                    chronicle_id, session_id, session_number, scene_order, title, location, location_id,
                    scene_type, status, mood_sensory, objectives, complications, summary,
                    resolution, is_secret, secret_notes, character_ids_json, image_url,
                    tags, graph_x, graph_y, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    sess_id,
                    max(1, _to_int(data.get("session_number"), 1)),
                    max(1, _to_int(data.get("scene_order"), 1)),
                    str(data.get("title") or trow["title"] or "Escena restaurada").strip(),
                    str(data.get("location", "")),
                    loc_id,
                    str(data.get("scene_type", "Investigación")),
                    str(data.get("status", "Planeada")),
                    str(data.get("mood_sensory", "")),
                    str(data.get("objectives", "")),
                    str(data.get("complications", "")),
                    str(data.get("summary", "")),
                    str(data.get("resolution", "")),
                    _to_bool(data.get("is_secret", False)),
                    str(data.get("secret_notes", "")),
                    json.dumps(valid_cids, ensure_ascii=False),
                    str(data.get("image_url", "")),
                    str(data.get("tags", "")),
                    _to_float(data.get("graph_x"), 0.0),
                    _to_float(data.get("graph_y"), 0.0),
                    now,
                    now,
                ),
            )
            restored = serialize_scene(conn.execute("SELECT * FROM scenes WHERE id = ?", (cur.lastrowid,)).fetchone())
        elif etype == "key_point":
            sc_id = _to_int(data.get("scene_id"), 0) or None
            if sc_id and not conn.execute(
                "SELECT 1 FROM scenes WHERE id = ? AND chronicle_id = ?", (sc_id, cid)
            ).fetchone():
                sc_id = None
            raw_cids = data.get("character_ids") if isinstance(data.get("character_ids"), list) else []
            valid_cids = []
            for chid in raw_cids:
                if conn.execute("SELECT 1 FROM characters WHERE id = ? AND chronicle_id = ?", (_to_int(chid, 0), cid)).fetchone():
                    valid_cids.append(_to_int(chid, 0))
            cur = conn.execute(
                """
                INSERT INTO key_points (
                    chronicle_id, scene_id, category, title, description, visibility,
                    importance, is_secret, secret_notes, character_ids_json,
                    boon_type, boon_debtor, boon_creditor, boon_status, tags, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    sc_id,
                    str(data.get("category", "Pista")),
                    str(data.get("title") or trow["title"] or "Punto clave restaurado").strip(),
                    str(data.get("description", "")),
                    str(data.get("visibility", "Oculto")),
                    str(data.get("importance", "Media")),
                    _to_bool(data.get("is_secret", False)),
                    str(data.get("secret_notes", "")),
                    json.dumps(valid_cids, ensure_ascii=False),
                    str(data.get("boon_type", "")),
                    str(data.get("boon_debtor", "")),
                    str(data.get("boon_creditor", "")),
                    str(data.get("boon_status", "Pendiente")) or "Pendiente",
                    str(data.get("tags", "")),
                    now,
                    now,
                ),
            )
            restored = serialize_key_point(conn.execute("SELECT * FROM key_points WHERE id = ?", (cur.lastrowid,)).fetchone())
        elif etype == "rumor":
            cur = conn.execute(
                """
                INSERT INTO rumors (
                    chronicle_id, title, content, source_label, truth_level,
                    show_on_mesa, is_secret, tags, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    str(data.get("title") or trow["title"] or "Rumor restaurado").strip(),
                    str(data.get("content", "")),
                    str(data.get("source_label", "")),
                    str(data.get("truth_level", "Medio cierto")),
                    _to_bool(data.get("show_on_mesa", False)),
                    _to_bool(data.get("is_secret", False)),
                    str(data.get("tags", "")),
                    now,
                    now,
                ),
            )
            restored = serialize_rumor(conn.execute("SELECT * FROM rumors WHERE id = ?", (cur.lastrowid,)).fetchone())
        elif etype == "location":
            dom_id = _to_int(data.get("domain_id"), 0) or None
            if dom_id and not conn.execute(
                "SELECT 1 FROM domains WHERE id = ? AND chronicle_id = ?", (dom_id, cid)
            ).fetchone():
                dom_id = None
            raw_cids = data.get("character_ids") if isinstance(data.get("character_ids"), list) else []
            valid_cids = []
            for chid in raw_cids:
                if conn.execute("SELECT 1 FROM characters WHERE id = ? AND chronicle_id = ?", (_to_int(chid, 0), cid)).fetchone():
                    valid_cids.append(_to_int(chid, 0))
            cur = conn.execute(
                """
                INSERT INTO locations (
                    chronicle_id, name, location_type, domain_id, address_area,
                    image_url, description, notable_events, character_ids_json,
                    tags, is_secret, secret_notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    str(data.get("name") or trow["title"] or "Lugar restaurado").strip(),
                    str(data.get("location_type", "Lugar")).strip() or "Lugar",
                    dom_id,
                    str(data.get("address_area", "")),
                    str(data.get("image_url", "")),
                    str(data.get("description", "")),
                    str(data.get("notable_events", "")),
                    json.dumps(valid_cids, ensure_ascii=False),
                    str(data.get("tags", "")),
                    _to_bool(data.get("is_secret", False)),
                    str(data.get("secret_notes", "")),
                    now,
                    now,
                ),
            )
            restored = serialize_location(conn.execute("SELECT * FROM locations WHERE id = ?", (cur.lastrowid,)).fetchone())
        else:
            raise ValueError(f"Tipo de entidad no restaurable: {etype}")

        conn.execute("DELETE FROM trash_items WHERE id = ?", (trash_id,))
        _touch_chronicle(conn, cid)
        conn.commit()
        return {"entity_type": etype, "restored": restored, "chronicle_id": cid}


def delete_trash_item(db_path: Path | str, trash_id: int) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM trash_items WHERE id = ?", (trash_id,))
        conn.commit()
        return cur.rowcount > 0


def empty_trash(db_path: Path | str, chronicle_id: int) -> int:
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM trash_items WHERE chronicle_id = ?", (chronicle_id,))
        conn.commit()
        return cur.rowcount


# ---------------------------------------------------------------------------
# Lugares / Localizaciones (enlazables desde escenas)
# ---------------------------------------------------------------------------


def create_location(db_path: Path | str, chronicle_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("El nombre del lugar es obligatorio.")
    now = _now_iso()
    with get_connection(db_path) as conn:
        if not conn.execute("SELECT 1 FROM chronicles WHERE id = ?", (chronicle_id,)).fetchone():
            raise LookupError("Crónica no encontrada.")
        domain_id = _to_int(payload.get("domain_id"), 0) or None
        if domain_id:
            drow = conn.execute(
                "SELECT id FROM domains WHERE id = ? AND chronicle_id = ?",
                (domain_id, chronicle_id),
            ).fetchone()
            if not drow:
                domain_id = None
        cur = conn.execute(
            """
            INSERT INTO locations (
                chronicle_id, name, location_type, domain_id, address_area,
                image_url, description, notable_events, character_ids_json,
                tags, is_secret, secret_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chronicle_id,
                name,
                str(payload.get("location_type", "Lugar")).strip() or "Lugar",
                domain_id,
                str(payload.get("address_area", "")).strip(),
                str(payload.get("image_url", "")).strip(),
                str(payload.get("description", "")).strip(),
                str(payload.get("notable_events", "")).strip(),
                _dump_json(payload.get("character_ids"), []),
                str(payload.get("tags", "")).strip(),
                _to_bool(payload.get("is_secret", False)),
                str(payload.get("secret_notes", "")).strip(),
                now,
                now,
            ),
        )
        _touch_chronicle(conn, chronicle_id)
        row = conn.execute("SELECT * FROM locations WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.commit()
        return serialize_location(row)


def update_location(db_path: Path | str, location_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        existing = conn.execute("SELECT * FROM locations WHERE id = ?", (location_id,)).fetchone()
        if not existing:
            return None
        cid = existing["chronicle_id"]
        name = str(payload.get("name", existing["name"])).strip()
        if not name:
            raise ValueError("El nombre del lugar es obligatorio.")
        if "domain_id" in payload:
            domain_id = _to_int(payload.get("domain_id"), 0) or None
            if domain_id:
                drow = conn.execute(
                    "SELECT id FROM domains WHERE id = ? AND chronicle_id = ?",
                    (domain_id, cid),
                ).fetchone()
                if not drow:
                    domain_id = None
        else:
            domain_id = existing["domain_id"]
        now = _now_iso()
        conn.execute(
            """
            UPDATE locations
            SET name = ?, location_type = ?, domain_id = ?, address_area = ?,
                image_url = ?, description = ?, notable_events = ?, character_ids_json = ?,
                tags = ?, is_secret = ?, secret_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                str(payload.get("location_type", existing["location_type"])).strip() or "Lugar",
                domain_id,
                str(payload.get("address_area", existing["address_area"])).strip(),
                str(payload.get("image_url", existing["image_url"])).strip(),
                str(payload.get("description", existing["description"])).strip(),
                str(payload.get("notable_events", existing["notable_events"])).strip(),
                _dump_json(payload["character_ids"], []) if "character_ids" in payload else existing["character_ids_json"],
                str(payload.get("tags", existing["tags"])).strip(),
                _to_bool(payload["is_secret"]) if "is_secret" in payload else existing["is_secret"],
                str(payload.get("secret_notes", existing["secret_notes"])).strip(),
                now,
                location_id,
            ),
        )
        _touch_chronicle(conn, cid)
        row = conn.execute("SELECT * FROM locations WHERE id = ?", (location_id,)).fetchone()
        conn.commit()
        return serialize_location(row)


def delete_location(db_path: Path | str, location_id: int) -> bool:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM locations WHERE id = ?", (location_id,)).fetchone()
        if not row:
            return False
        _archive_to_trash(conn, row["chronicle_id"], "location", row["name"], serialize_location(row))
        conn.execute("DELETE FROM locations WHERE id = ?", (location_id,))
        _touch_chronicle(conn, row["chronicle_id"])
        conn.commit()
        return True
