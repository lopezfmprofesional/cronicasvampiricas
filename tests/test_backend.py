"""Pruebas unitarias e integración HTTP para el backend del Seguidor VtM."""

from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from backend import db, dice
from backend.server import create_server


class FakeRNG:
    """Generador determinista para probar tiradas de dados con exactitud."""

    def __init__(self, values: list[int]):
        self._values = list(values)
        self._idx = 0

    def randint(self, a: int, b: int) -> int:
        if self._idx >= len(self._values):
            raise AssertionError("FakeRNG se quedó sin valores.")
        val = self._values[self._idx]
        self._idx += 1
        assert a <= val <= b, f"Valor {val} fuera de rango [{a}, {b}]"
        return val


class TestDiceV5(unittest.TestCase):
    def test_v5_basic_success_and_failure(self):
        rng = FakeRNG([6, 8, 3, 2, 5])  # 3 normales, 2 ansia
        res = dice.roll_v5_pool(pool=5, hunger=2, difficulty=2, rng=rng)
        self.assertEqual(res["normal_dice"], [6, 8, 3])
        self.assertEqual(res["hunger_dice"], [2, 5])
        self.assertEqual(res["successes"], 2)
        self.assertTrue(res["is_success"])
        self.assertEqual(res["outcome"], "success")
        self.assertEqual(res["margin"], 0)

        rng_fail = FakeRNG([5, 4, 2, 3])
        fail = dice.roll_v5_pool(pool=4, hunger=1, difficulty=2, rng=rng_fail)
        self.assertFalse(fail["is_success"])
        self.assertEqual(fail["outcome"], "failure")

    def test_v5_critical_and_messy_critical(self):
        # 2 dieces en normales, ninguno en ansia -> Crítico normal (+2 bonus => 4 éxitos)
        res_crit = dice.roll_v5_pool(pool=4, hunger=1, difficulty=2, rng=FakeRNG([10, 10, 3, 4]))
        self.assertEqual(res_crit["successes"], 4)
        self.assertEqual(res_crit["bonus_successes"], 2)
        self.assertEqual(res_crit["outcome"], "critical")

        # 1 diez en normal + 1 diez en ansia -> Crítico Sangriento
        res_messy = dice.roll_v5_pool(pool=4, hunger=2, difficulty=3, rng=FakeRNG([10, 2, 10, 4]))
        self.assertEqual(res_messy["successes"], 4)
        self.assertEqual(res_messy["outcome"], "messy_critical")

    def test_v5_bestial_failure_and_pool_lt_hunger(self):
        # pool=2, hunger=5 -> 0 normales, 2 ansia
        res = dice.roll_v5_pool(pool=2, hunger=5, difficulty=2, rng=FakeRNG([1, 7]))
        self.assertEqual(res["normal_dice"], [])
        self.assertEqual(res["hunger_dice"], [1, 7])
        self.assertEqual(res["successes"], 1)
        self.assertEqual(res["outcome"], "bestial_failure")

    def test_v5_willpower_reroll_rules(self):
        orig = dice.roll_v5_pool(pool=5, hunger=2, difficulty=3, rng=FakeRNG([2, 3, 4, 7, 1]))
        self.assertEqual(orig["outcome"], "bestial_failure")

        # Repetir 2 dados normales a éxitos
        rerolled = dice.reroll_v5_willpower(orig, [0, 1], rng=FakeRNG([8, 9]))
        self.assertTrue(rerolled["willpower_rerolled"])
        self.assertEqual(rerolled["normal_dice"], [8, 9, 4])
        self.assertEqual(rerolled["hunger_dice"], [7, 1])
        self.assertEqual(rerolled["successes"], 3)
        self.assertEqual(rerolled["outcome"], "success")

        # Rechaza repetir dados de Ansia
        with self.assertRaises(ValueError):
            dice.reroll_v5_willpower(orig, [0], hunger_indices=[0], rng=FakeRNG([9]))

        # Rechaza más de 3 dados
        orig_big = dice.roll_v5_pool(pool=6, hunger=0, difficulty=3, rng=FakeRNG([1, 2, 3, 4, 5, 6]))
        with self.assertRaises(ValueError):
            dice.reroll_v5_willpower(orig_big, [0, 1, 2, 3], rng=FakeRNG([9, 9, 9, 9]))

        # Rechaza doble repetición con Voluntad
        with self.assertRaises(ValueError):
            dice.reroll_v5_willpower(rerolled, [0], rng=FakeRNG([9]))

    def test_v5_rouse_remorse_frenzy(self):
        rouse_fail = dice.roll_v5_rouse(reroll=False, rng=FakeRNG([5]))
        self.assertFalse(rouse_fail["is_success"])
        self.assertEqual(rouse_fail["hunger_delta"], 1)

        rouse_ok = dice.roll_v5_rouse(reroll=True, rng=FakeRNG([2, 7]))
        self.assertTrue(rouse_ok["is_success"])
        self.assertEqual(rouse_ok["hunger_delta"], 0)
        self.assertEqual(rouse_ok["best_die"], 7)

        remorse_min = dice.roll_v5_remorse(dice_count=0, rng=FakeRNG([6]))
        self.assertEqual(remorse_min["pool"], 1)
        self.assertTrue(remorse_min["is_success"])

        remorse_fail = dice.roll_v5_remorse(dice_count=3, rng=FakeRNG([1, 4, 5]))
        self.assertFalse(remorse_fail["is_success"])

        frenzy = dice.roll_v5_frenzy(pool=4, difficulty=2, rng=FakeRNG([10, 10, 2, 3]))
        # En Frenesí no hay bono de crítico extra, solo 2 éxitos
        self.assertEqual(frenzy["successes"], 2)
        self.assertTrue(frenzy["is_success"])


class TestDiceV20(unittest.TestCase):
    def test_v20_cancel_and_botch(self):
        # 2 éxitos (>=6) y 1 uno -> 1 éxito neto (Marginal)
        res = dice.roll_v20_pool(pool=4, difficulty=6, rng=FakeRNG([6, 8, 1, 3]))
        self.assertEqual(res["raw_successes"], 2)
        self.assertEqual(res["ones"], 1)
        self.assertEqual(res["successes"], 1)
        self.assertEqual(res["degree"], "Marginal")

        # 0 éxitos brutos y dos 1s -> Fracaso x2
        botch = dice.roll_v20_pool(pool=4, difficulty=7, rng=FakeRNG([1, 1, 4, 5]))
        self.assertEqual(botch["outcome"], "botch")
        self.assertEqual(botch["botch_severity"], 2)
        self.assertFalse(botch["is_success"])

        # 1 éxito bruto cancelado por 1 -> Fallo (NO botch)
        fail = dice.roll_v20_pool(pool=2, difficulty=6, rng=FakeRNG([7, 1]))
        self.assertEqual(fail["outcome"], "failure")
        self.assertEqual(fail["botch_severity"], 0)

    def test_v20_specialty_auto_and_explode(self):
        # Especialidad: cada 10 suma 2 éxitos -> 10 + 10 = 4 (Excepcional)
        spec = dice.roll_v20_pool(pool=3, difficulty=6, specialty=True, rng=FakeRNG([10, 10, 2]))
        self.assertEqual(spec["successes"], 4)
        self.assertEqual(spec["degree"], "Excepcional")

        # Éxitos automáticos impiden botch
        auto = dice.roll_v20_pool(pool=2, difficulty=8, auto_successes=1, rng=FakeRNG([1, 3]))
        self.assertEqual(auto["outcome"], "failure")
        self.assertEqual(auto["net_successes"], 0)

        # Explosión de 10s
        exp = dice.roll_v20_pool(pool=2, difficulty=6, explode_tens=True, rng=FakeRNG([10, 4, 7]))
        self.assertEqual(exp["exploded_dice"], [7])
        self.assertEqual(exp["successes"], 2)


class TestDatabaseAndAPI(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test_vtm.db"
        self.server = create_server(host="127.0.0.1", port=0, db_path=self.db_path, seed_demo=True)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2.0)
        self.tmp.cleanup()

    def _req(self, method: str, path: str, body: dict | None = None):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            method=method,
            headers={"Content-Type": "application/json"} if body is not None else {},
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, dict(resp.headers), json.loads(raw) if "application/json" in resp.headers.get("Content-Type", "") else raw
        except urllib.error.HTTPError as err:
            with err:
                raw = err.read().decode("utf-8")
                return err.code, dict(err.headers), json.loads(raw) if raw.startswith("{") else raw

    def test_static_files_and_utf8(self):
        status, headers, html = self._req("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("charset=utf-8", headers.get("Content-Type", "").lower())
        self.assertIn("Noctis Codex", html)

        for asset in [
            "/css/styles.css",
            "/js/api.js",
            "/js/state.js",
            "/js/utils.js",
            "/js/app.js",
            "/js/views/dashboard.js",
            "/js/views/characters.js",
            "/js/views/scenes.js",
            "/js/views/keypoints.js",
            "/js/views/relations.js",
            "/js/views/dice.js",
            "/js/reference_data.js",
            "/js/views/sheet.js",
            "/js/views/reference.js",
            "/js/npc_templates.js",
            "/js/export_md.js",
            "/js/mesa.js",
            "/js/views/combat.js",
            "/js/views/sessions.js",
            "/js/views/domains.js",
            "/js/generators.js",
            "/manifest.json",
            "/sw.js",
            "/icon.svg",
            "/js/audio_bar.js",
            "/js/views/wizard.js",
            "/js/views/codex.js",
            "/js/views/timeline.js",
            "/js/hunting.js",
            "/js/md_io.js",
            "/js/views/scene_map.js",
            "/js/beast_checks.js",
            "/js/command_palette.js",
            "/js/views/live_scene.js",
            "/js/tags.js",
            "/js/survival_guide.js",
            "/js/views/rumors_downtime.js",
            "/js/trash_stats.js",
            "/js/views/locations.js",
        ]:
            st, h, content = self._req("GET", asset)
            self.assertEqual(st, 200, f"Fallo cargando {asset}")
            if isinstance(content, dict):
                self.assertTrue(len(content) > 0, f"{asset} vacío")
            else:
                self.assertTrue(len(content) > 50, f"{asset} vacío")
            if asset.endswith(".js"):
                self.assertIn("javascript", h.get("Content-Type", "").lower())
            elif asset.endswith(".css"):
                self.assertIn("text/css", h.get("Content-Type", "").lower())

    def test_crud_trackers_export_import_and_rolls(self):
        # Crónica semilla existe
        st, _, data = self._req("GET", "/api/chronicles")
        self.assertEqual(st, 200)
        self.assertGreaterEqual(len(data["chronicles"]), 1)
        cid = data["chronicles"][0]["id"]

        # Overview completo
        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(ov["characters"]), 7)
        self.assertEqual(len(ov["scenes"]), 3)
        self.assertEqual(len(ov["clocks"]), 2)

        # Crear crónica V20
        st, _, v20 = self._req("POST", "/api/chronicles", {
            "title": "Sevilla 1999",
            "edition": "V20",
            "setting": "Sevilla clásica",
        })
        self.assertEqual(st, 201)
        v20_id = v20["id"]

        # Crear dos personajes y relación
        st, _, c1 = self._req("POST", f"/api/chronicles/{v20_id}/characters", {
            "role": "pc", "name": "Lucía de Triana", "clan": "Toreador", "blood_pool": 11, "blood_pool_max": 12,
        })
        self.assertEqual(st, 201)
        st, _, c2 = self._req("POST", f"/api/chronicles/{v20_id}/characters", {
            "role": "antagonist", "name": "Inquisidor Rojas", "sect": "Sabbat", "threat_level": "Extrema",
        })
        self.assertEqual(st, 201)

        # Actualizar tracker y posición
        st, _, c1_up = self._req("PATCH", f"/api/characters/{c1['id']}/trackers", {"blood_pool": 7, "health_bashing": 2})
        self.assertEqual(st, 200)
        self.assertEqual(c1_up["blood_pool"], 7)
        self.assertEqual(c1_up["health_bashing"], 2)

        st, _, c1_pos = self._req("PATCH", f"/api/characters/{c1['id']}/position", {"graph_x": 123.5, "graph_y": -45.0})
        self.assertEqual(st, 200)
        self.assertEqual(c1_pos["graph_x"], 123.5)

        # Relación
        st, _, rel = self._req("POST", f"/api/chronicles/{v20_id}/relationships", {
            "source_id": c1["id"], "target_id": c2["id"], "rel_type": "Enemigo", "label": "Venganza", "is_secret": True,
        })
        self.assertEqual(st, 201)

        # Tirada V20
        st, _, roll = self._req("POST", f"/api/chronicles/{v20_id}/rolls", {
            "mode": "v20_pool", "character_id": c1["id"], "pool": 6, "difficulty": 7, "specialty": True, "label": "Esquivar",
        })
        self.assertEqual(st, 201)
        self.assertEqual(roll["edition"], "V20")
        self.assertEqual(len(roll["result"]["dice"]), 6)

        # Exportar e importar
        st, _, bundle = self._req("GET", f"/api/chronicles/{v20_id}/export")
        self.assertEqual(st, 200)
        self.assertEqual(bundle["format"], "vtm-campaign-tracker")

        st, _, imported = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        imp_id = imported["id"]
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp_id}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(imp_ov["characters"]), 2)
        self.assertEqual(len(imp_ov["relationships"]), 1)
        self.assertEqual(len(imp_ov["rolls"]), 1)

        # Error 404 en crónica inexistente
        st, _, err = self._req("GET", "/api/chronicles/99999/overview")
        self.assertEqual(st, 404)
        self.assertIn("error", err)

        # Error 400 en relación con el mismo personaje
        st, _, err = self._req("POST", f"/api/chronicles/{v20_id}/relationships", {
            "source_id": c1["id"], "target_id": c1["id"],
        })
        self.assertEqual(st, 400)

    def test_scene_map_positions_links_and_export_import(self):
        import sqlite3

        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Mapa Escenas Test", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, s1 = self._req("POST", f"/api/chronicles/{cid}/scenes", {"title": "Inicio", "session_number": 1, "scene_order": 1})
        st2, _, s2 = self._req("POST", f"/api/chronicles/{cid}/scenes", {"title": "Rama A", "session_number": 1, "scene_order": 2})
        st3, _, s3 = self._req("POST", f"/api/chronicles/{cid}/scenes", {"title": "Rama B", "session_number": 1, "scene_order": 3})
        self.assertEqual((st, st2, st3), (201, 201, 201))

        # Posiciones persistidas
        st, _, s1_pos = self._req("PATCH", f"/api/scenes/{s1['id']}/position", {"graph_x": -200.5, "graph_y": 40.0})
        self.assertEqual(st, 200)
        self.assertEqual(s1_pos["graph_x"], -200.5)
        self.assertEqual(s1_pos["graph_y"], 40.0)

        # Rechazar autoconexión
        st, _, err = self._req("POST", f"/api/chronicles/{cid}/scene-links", {"source_id": s1["id"], "target_id": s1["id"]})
        self.assertEqual(st, 400)
        self.assertIn("error", err)

        # Crear bifurcaciones A -> B y A -> C
        st, _, l1 = self._req("POST", f"/api/chronicles/{cid}/scene-links", {
            "source_id": s1["id"], "target_id": s2["id"], "link_type": "Éxito", "label": "Siguen la pista",
        })
        self.assertEqual(st, 201)
        st, _, l2 = self._req("POST", f"/api/chronicles/{cid}/scene-links", {
            "source_id": s1["id"], "target_id": s3["id"], "link_type": "Fallo / Consecuencia", "condition_text": "Alarma",
        })
        self.assertEqual(st, 201)

        # Actualizar transición
        st, _, l1_up = self._req("PUT", f"/api/scene-links/{l1['id']}", {
            "label": "Encuentran el dossier", "condition_text": "Éxito en Investigación", "is_secret": True,
        })
        self.assertEqual(st, 200)
        self.assertEqual(l1_up["label"], "Encuentran el dossier")
        self.assertTrue(l1_up["is_secret"])

        # Export / Import remapea scene_links y conserva posiciones
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        self.assertEqual(len(bundle["scene_links"]), 2)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(imp_ov["scene_links"]), 2)
        imp_s1 = next(s for s in imp_ov["scenes"] if s["title"] == "Inicio")
        self.assertEqual(imp_s1["graph_x"], -200.5)
        self.assertEqual(imp_s1["graph_y"], 40.0)
        imp_scene_ids = {s["id"] for s in imp_ov["scenes"]}
        for sl in imp_ov["scene_links"]:
            self.assertIn(sl["source_id"], imp_scene_ids)
            self.assertIn(sl["target_id"], imp_scene_ids)
            self.assertEqual(sl["source_id"], imp_s1["id"])

        # Eliminar transición
        st, _, _ = self._req("DELETE", f"/api/scene-links/{l2['id']}")
        self.assertEqual(st, 200)
        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(len(ov["scene_links"]), 1)

        # Migración legacy sin scenes.graph_x/graph_y ni tabla scene_links
        with tempfile.TemporaryDirectory() as mig_dir:
            mig_db = Path(mig_dir) / "legacy_scenes.db"
            conn = sqlite3.connect(str(mig_db))
            conn.executescript(
                """
                CREATE TABLE chronicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE scenes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
                    session_number INTEGER NOT NULL DEFAULT 1,
                    scene_order INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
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
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                INSERT INTO chronicles (title, edition, created_at, updated_at)
                VALUES ('Legacy', 'V5', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
                INSERT INTO scenes (chronicle_id, title, created_at, updated_at)
                VALUES (1, 'Escena vieja', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
                """
            )
            conn.commit()
            conn.close()

            db.init_db(mig_db, seed_demo=False, create_backup=False)
            ov_mig = db.get_overview(mig_db, 1)
            self.assertEqual(ov_mig["scenes"][0]["graph_x"], 0.0)
            self.assertEqual(ov_mig["scenes"][0]["graph_y"], 0.0)
            self.assertEqual(ov_mig["scene_links"], [])

    def test_spotlight_factions_hunts_and_scene_image(self):
        import sqlite3

        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Spotlight Test", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Irene"})
        st2, _, dom = self._req("POST", f"/api/chronicles/{cid}/domains", {"name": "Lavapiés", "hunting_difficulty": 3})
        st3, _, sc = self._req("POST", f"/api/chronicles/{cid}/scenes", {
            "title": "La capilla", "image_url": "/uploads/capilla.png",
        })
        self.assertEqual((st, st2, st3), (201, 201, 201))
        self.assertEqual(sc["image_url"], "/uploads/capilla.png")

        # Spotlight proyectar y limpiar + visibilidad en /api/public/.../table
        st, _, sp = self._req("PATCH", f"/api/chronicles/{cid}/spotlight", {
            "kind": "scene", "title": "La capilla", "subtitle": "Centro", "image_url": "/uploads/capilla.png",
        })
        self.assertEqual(st, 200)
        self.assertTrue(sp["spotlight"]["active"])

        # Facciones + Mascarada (1 pública, 1 secreta)
        st, _, fac = self._req("PATCH", f"/api/chronicles/{cid}/factions", {
            "masquerade_level": 3,
            "factions": [
                {"name": "Camarilla", "attitude": 1, "is_secret": False},
                {"name": "Inquisición Interna", "attitude": -2, "is_secret": True},
            ],
        })
        self.assertEqual(st, 200)
        self.assertEqual(fac["masquerade_level"], 3)
        self.assertEqual(len(fac["factions"]), 2)

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertTrue(pub["chronicle"]["spotlight"]["active"])
        self.assertEqual(pub["chronicle"]["masquerade_level"], 3)
        self.assertEqual(len(pub["chronicle"]["factions"]), 1)
        self.assertEqual(pub["chronicle"]["factions"][0]["name"], "Camarilla")

        st, _, cleared = self._req("PATCH", f"/api/chronicles/{cid}/spotlight", {"action": "clear"})
        self.assertEqual(st, 200)
        self.assertEqual(cleared["spotlight"], {})

        # Registro de caza
        st, _, hl = self._req("POST", f"/api/chronicles/{cid}/hunts", {
            "character_id": pc["id"],
            "domain_id": dom["id"],
            "method": "Sirena",
            "prey": "Camarero",
            "resonance": "Sanguínea",
            "intensity": "Intensa (+1 dado)",
            "blood_delta": -1,
            "success": True,
        })
        self.assertEqual(st, 201)
        self.assertEqual(hl["character_name"], "Irene")
        self.assertEqual(hl["domain_name"], "Lavapiés")

        # Export / Import conserva facciones, mascarada, image_url y remapea hunt_logs
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(imp_ov["chronicle"]["masquerade_level"], 3)
        self.assertEqual(len(imp_ov["chronicle"]["factions"]), 2)
        self.assertEqual(imp_ov["scenes"][0]["image_url"], "/uploads/capilla.png")
        self.assertEqual(len(imp_ov["hunt_logs"]), 1)
        self.assertEqual(imp_ov["hunt_logs"][0]["character_id"], imp_ov["characters"][0]["id"])
        self.assertEqual(imp_ov["hunt_logs"][0]["domain_id"], imp_ov["domains"][0]["id"])

        # Borrar caza
        st, _, _ = self._req("DELETE", f"/api/hunts/{hl['id']}")
        self.assertEqual(st, 200)
        st, _, ov_after = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(len(ov_after["hunt_logs"]), 0)

        # Migración legacy sin nuevas columnas ni tabla hunt_logs
        with tempfile.TemporaryDirectory() as mig_dir:
            mig_db = Path(mig_dir) / "legacy_all9.db"
            conn = sqlite3.connect(str(mig_db))
            conn.executescript(
                """
                CREATE TABLE chronicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE scenes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
                    session_number INTEGER NOT NULL DEFAULT 1,
                    scene_order INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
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
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                INSERT INTO chronicles (title, edition, created_at, updated_at)
                VALUES ('Legacy9', 'V5', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
                INSERT INTO scenes (chronicle_id, title, created_at, updated_at)
                VALUES (1, 'Vieja', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
                """
            )
            conn.commit()
            conn.close()
            db.init_db(mig_db, seed_demo=False, create_backup=False)
            ov_m = db.get_overview(mig_db, 1)
            self.assertEqual(ov_m["chronicle"]["masquerade_level"], 1)
            self.assertEqual(ov_m["chronicle"]["factions"], [])
            self.assertEqual(ov_m["chronicle"]["spotlight"], {})
            self.assertEqual(ov_m["scenes"][0]["image_url"], "")
            self.assertEqual(ov_m["hunt_logs"], [])

    def test_zip_portable_rumors_downtime_tags_and_powers(self):
        import io as _io
        import zipfile as _zf

        st, _, ch = self._req("POST", "/api/chronicles", {"title": "ZIP Test", "edition": "V20"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        # Subir PNG 1x1 y usarlo en retrato y escena
        tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        st, _, up = self._req("POST", "/api/uploads", {"filename": "zip_test.png", "data_url": tiny_png})
        self.assertEqual(st, 201)

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "pc", "name": "Marcos", "portrait_url": up["url"], "tags": "eliseo, protagonista",
        })
        self.assertEqual(st, 201)
        st, _, _ = self._req("PATCH", f"/api/characters/{pc['id']}/traits", {
            "powers": [{"discipline": "Dominación", "level": 1, "name": "Orden", "roll": "Carisma + Dominación", "attr": "Carisma", "trait": "Dominación"}],
            "rituals": [{"tradition": "Taumaturgia", "level": 1, "name": "Defensa del Refugio Sagrado", "roll": "Inteligencia + Ocultismo", "attr": "Inteligencia", "trait": "Ocultismo"}],
        })
        self.assertEqual(st, 200)

        st, _, sc = self._req("POST", f"/api/chronicles/{cid}/scenes", {
            "title": "Noche de prueba", "image_url": up["url"], "tags": "eliseo",
        })
        self.assertEqual(st, 201)

        # Rumores (1 público -> debe ocultar truth_level en /mesa; 1 secreto)
        st, _, r_pub = self._req("POST", f"/api/chronicles/{cid}/rumors", {
            "title": "Rumor público", "content": "Se vio fuego.", "truth_level": "Falso", "show_on_mesa": True, "tags": "eliseo",
        })
        st2, _, _ = self._req("POST", f"/api/chronicles/{cid}/rumors", {
            "title": "Rumor secreto", "truth_level": "Verdadero", "show_on_mesa": True, "is_secret": True,
        })
        self.assertEqual((st, st2), (201, 201))

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertEqual(len(pub["rumors"]), 1)
        self.assertEqual(pub["rumors"][0]["title"], "Rumor público")
        self.assertNotIn("truth_level", pub["rumors"][0])

        # Downtime CRUD
        st, _, dt = self._req("POST", f"/api/chronicles/{cid}/downtime", {
            "character_id": pc["id"], "title": "Traducir grimorio", "target_steps": 4, "progress": 1,
        })
        self.assertEqual(st, 201)
        self.assertEqual(dt["character_name"], "Marcos")
        st, _, dt_up = self._req("PUT", f"/api/downtime/{dt['id']}", {"progress": 4, "status": "Completado"})
        self.assertEqual(st, 200)
        self.assertEqual(dt_up["progress"], 4)

        # Exportar ZIP portable
        with urllib.request.urlopen(f"{self.base_url}/api/chronicles/{cid}/export-zip", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Content-Type"), "application/zip")
            zip_bytes = resp.read()

        with _zf.ZipFile(_io.BytesIO(zip_bytes), "r") as zf:
            names = zf.namelist()
            self.assertIn("chronicle.json", names)
            img_name = Path(up["url"]).name
            self.assertIn(f"uploads/{img_name}", names)

        # Re-importar ZIP portable (comprueba colisión/renombrado y remapeo de IDs)
        req = urllib.request.Request(
            f"{self.base_url}/api/chronicles/import-zip",
            data=zip_bytes,
            method="POST",
            headers={"Content-Type": "application/zip"},
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            self.assertEqual(resp.status, 201)
            imp = json.loads(resp.read().decode("utf-8"))
        self.assertEqual(imp["imported_files"], 1)

        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(st, 200)
        imp_pc = imp_ov["characters"][0]
        self.assertEqual(imp_pc["tags"], "eliseo, protagonista")
        self.assertEqual(len(imp_pc["traits"]["powers"]), 1)
        self.assertEqual(len(imp_pc["traits"]["rituals"]), 1)
        self.assertEqual(len(imp_ov["rumors"]), 2)
        self.assertEqual(len(imp_ov["downtime_projects"]), 1)
        self.assertEqual(imp_ov["downtime_projects"][0]["character_id"], imp_pc["id"])
        # Verificar que el retrato renombrado se sirve correctamente
        with urllib.request.urlopen(f"{self.base_url}{imp_pc['portrait_url']}", timeout=5) as img_resp:
            self.assertEqual(img_resp.status, 200)
            self.assertEqual(img_resp.headers.get("Content-Type"), "image/png")

        # Borrar rumor y proyecto
        st, _, _ = self._req("DELETE", f"/api/rumors/{r_pub['id']}")
        self.assertEqual(st, 200)
        st, _, _ = self._req("DELETE", f"/api/downtime/{dt['id']}")
        self.assertEqual(st, 200)

    def test_character_traits_patch_and_linux_compat(self):
        from backend.server import ReusableThreadingHTTPServer

        self.assertTrue(ReusableThreadingHTTPServer.allow_reuse_address)

        sh_path = Path(__file__).resolve().parent.parent / "iniciar.sh"
        self.assertTrue(sh_path.exists())
        raw_sh = sh_path.read_bytes()
        self.assertTrue(raw_sh.startswith(b"#!/usr/bin/env bash\n"))
        self.assertNotIn(b"\r\n", raw_sh, "iniciar.sh debe usar solo saltos de línea LF para Linux")

        # Crear crónica V5 y personaje para probar PATCH /traits
        st, _, ch_row = self._req("POST", "/api/chronicles", {"title": "Test Traits", "edition": "V5"})
        self.assertEqual(st, 201)
        st, _, pc = self._req("POST", f"/api/chronicles/{ch_row['id']}/characters", {
            "role": "pc", "name": "Elena Prueba", "traits": {"Fuerza": 3},
        })
        self.assertEqual(st, 201)

        # Fusión de atributos (migrando formato plano), habilidades, especialidades y ventajas
        st, _, up = self._req("PATCH", f"/api/characters/{pc['id']}/traits", {
            "attributes": {"Destreza": 4},
            "skills": {"Atletismo": 3, "Pelea": 2},
            "specialties": [{"skill": "Pelea", "name": "Boxeo"}],
            "merits_flaws": "Recursos (2)",
        })
        self.assertEqual(st, 200)
        self.assertEqual(up["traits"]["attributes"]["Fuerza"], 3)
        self.assertEqual(up["traits"]["attributes"]["Destreza"], 4)
        self.assertEqual(up["traits"]["skills"]["Atletismo"], 3)
        self.assertEqual(up["traits"]["specialties"], [{"skill": "Pelea", "name": "Boxeo"}])
        self.assertEqual(up["traits"]["merits_flaws"], "Recursos (2)")

        # Segunda actualización parcial conserva lo anterior
        st, _, up2 = self._req("PATCH", f"/api/characters/{pc['id']}/traits", {
            "virtues": {"Coraje": 4},
        })
        self.assertEqual(st, 200)
        self.assertEqual(up2["traits"]["skills"]["Atletismo"], 3)
        self.assertEqual(up2["traits"]["virtues"]["Coraje"], 4)

    def test_vda20_chronicle_migration_traits_and_rolls(self):
        import sqlite3

        # 1. Crear crónica Edad Oscura V20 (VDA20)
        st, _, da = self._req("POST", "/api/chronicles", {
            "title": "Toledo Nocturno 1242",
            "edition": "VDA20",
            "setting": "Reino de Castilla, 1242",
        })
        self.assertEqual(st, 201)
        da_id = da["id"]
        self.assertEqual(da["edition"], "VDA20")

        # 2. Crear Capadocio y guardar Camino + habilidades medievales
        st, _, ch = self._req("POST", f"/api/chronicles/{da_id}/characters", {
            "role": "pc",
            "name": "Fray Gonzalo de Toledo",
            "clan": "Capadocio",
            "sect": "Altos Clanes",
            "generation": "10.ª",
            "blood_pool": 12,
            "blood_pool_max": 13,
        })
        self.assertEqual(st, 201)

        st, _, ch_tr = self._req("PATCH", f"/api/characters/{ch['id']}/traits", {
            "road_name": "Camino de los Huesos",
            "skills": {"Arquería": 2, "Montar": 3, "Teología": 4, "Senescal": 2},
            "virtues": {"Conciencia / Convicción": 4, "Autocontrol / Instinto": 3, "Coraje": 3},
        })
        self.assertEqual(st, 200)
        self.assertEqual(ch_tr["traits"]["road_name"], "Camino de los Huesos")
        self.assertEqual(ch_tr["traits"]["skills"]["Teología"], 4)
        self.assertEqual(ch_tr["traits"]["skills"]["Montar"], 3)

        # 3. Tiradas clásicas y de Virtud etiquetadas como VDA20
        st, _, r_pool = self._req("POST", f"/api/chronicles/{da_id}/rolls", {
            "mode": "v20_pool", "character_id": ch["id"], "pool": 5, "difficulty": 7, "label": "Montar a caballo",
        })
        self.assertEqual(st, 201)
        self.assertEqual(r_pool["edition"], "VDA20")
        self.assertEqual(r_pool["result"]["edition"], "VDA20")

        st, _, r_virt = self._req("POST", f"/api/chronicles/{da_id}/rolls", {
            "mode": "v20_virtue", "character_id": ch["id"], "pool": 4, "difficulty": 6, "label": "Degeneración",
        })
        self.assertEqual(st, 201)
        self.assertEqual(r_virt["edition"], "VDA20")
        self.assertEqual(r_virt["result"]["edition"], "VDA20")

        # 4. Exportar e importar crónica VDA20 íntegra
        st, _, bundle = self._req("GET", f"/api/chronicles/{da_id}/export")
        self.assertEqual(st, 200)
        self.assertEqual(bundle["chronicle"]["edition"], "VDA20")
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        self.assertEqual(imp["edition"], "VDA20")

        # 5. Migración automática desde BD legacy con CHECK (edition IN ('V5', 'V20'))
        with tempfile.TemporaryDirectory() as leg_dir:
            leg_db = Path(leg_dir) / "legacy.db"
            conn = sqlite3.connect(str(leg_db))
            conn.executescript(
                """
                CREATE TABLE chronicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                INSERT INTO chronicles (title, edition, setting, synopsis, tenets, current_session, created_at, updated_at)
                VALUES ('Legacy V5', 'V5', 'Madrid', '', '', 1, '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00');
                """
            )
            conn.commit()
            conn.close()

            db.init_db(leg_db, seed_demo=False)
            ch_list = db.list_chronicles(leg_db)
            self.assertEqual(len(ch_list), 1)
            self.assertEqual(ch_list[0]["title"], "Legacy V5")
            created_da = db.create_chronicle(leg_db, {"title": "Constantinopla 1204", "edition": "VDA20"})
            self.assertEqual(created_da["edition"], "VDA20")

    def test_sessions_domains_combat_uploads_backups_and_public_mesa(self):
        # 1. Vista /mesa HTML y activos
        st, h, mesa_html = self._req("GET", "/mesa")
        self.assertEqual(st, 200)
        self.assertIn("text/html", h.get("Content-Type", "").lower())
        self.assertIn("mesa.js", mesa_html)

        # 2. Subida de imagen PNG válida (1x1) y descarga
        tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        st, _, up = self._req("POST", "/api/uploads", {"filename": "test.png", "data_url": tiny_png})
        self.assertEqual(st, 201)
        self.assertTrue(up["url"].startswith("/uploads/img_"))
        with urllib.request.urlopen(f"{self.base_url}{up['url']}", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Content-Type"), "image/png")

        # Rechazo 400 de archivo no imagen
        st, _, err = self._req("POST", "/api/uploads", {"filename": "evil.txt", "data_url": "data:text/plain;base64,SGVsbG8="})
        self.assertEqual(st, 400)
        self.assertIn("error", err)

        # 3. Crónica con retrato, mapa, sesiones, dominios y combate
        st, _, ch = self._req("POST", "/api/chronicles", {
            "title": "Granada 1492", "edition": "VDA20", "map_image_url": up["url"],
        })
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "pc", "name": "Zaynab", "clan": "Lasombra", "portrait_url": up["url"],
            "secret_notes": "SECRETO_SUPER_OCULTO", "traits": {"attributes": {"Destreza": 3, "Astucia": 4}},
            "disciplines": [{"name": "Celeridad", "level": 2}],
        })
        self.assertEqual(st, 201)
        st, _, hidden_npc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "antagonist", "name": "Espía Oculto", "is_secret": True, "secret_notes": "TRAMPA",
        })
        self.assertEqual(st, 201)

        # Puntos clave (uno público revelado, otro oculto)
        self._req("POST", f"/api/chronicles/{cid}/keypoints", {
            "title": "Pista visible", "visibility": "Revelado", "is_secret": False, "secret_notes": "NO_VER",
        })
        self._req("POST", f"/api/chronicles/{cid}/keypoints", {
            "title": "Pista secreta", "visibility": "Oculto", "is_secret": False,
        })

        # Sesión y Dominio
        st, _, sess = self._req("POST", f"/api/chronicles/{cid}/sessions", {
            "session_number": 1, "title": "La caída de la torre", "xp_awarded": 3, "recap": "Entraron al Albaicín.",
        })
        self.assertEqual(st, 201)
        st, _, dom = self._req("POST", f"/api/chronicles/{cid}/domains", {
            "name": "Albaicín", "domain_type": "Feudo / Comarca", "controller_id": pc["id"], "hunting_difficulty": 2,
        })
        self.assertEqual(st, 201)

        # Combate: añadir, tirar iniciativa a todos, cambiar estado y limpiar
        st, _, ent = self._req("POST", f"/api/chronicles/{cid}/combat", {"character_id": pc["id"]})
        self.assertEqual(st, 201)
        self.assertEqual(ent["celerity_actions"], 2)
        st, _, rolled = self._req("POST", f"/api/chronicles/{cid}/combat/roll-all", {"apply_wounds": True})
        self.assertEqual(st, 200)
        self.assertGreaterEqual(rolled["combat_entries"][0]["initiative"], 8)  # min 1 + 3 + 4
        st, _, cstate = self._req("PATCH", f"/api/chronicles/{cid}/combat/state", {"combat_round": 2, "combat_turn_index": 0, "reset_acted": True})
        self.assertEqual(st, 200)
        self.assertEqual(cstate["combat_round"], 2)

        # 4. Filtrado estricto en vista pública /api/public/chronicles/<id>/table
        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertEqual(len(pub["characters"]), 1)
        self.assertEqual(pub["characters"][0]["name"], "Zaynab")
        self.assertNotIn("secret_notes", pub["characters"][0])
        self.assertEqual(len(pub["key_points"]), 1)
        self.assertEqual(pub["key_points"][0]["title"], "Pista visible")
        self.assertNotIn("secret_notes", pub["key_points"][0])

        # 5. Exportar / importar conserva sessions, domains, portrait_url y map_image_url
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(imp_ov["chronicle"]["map_image_url"], up["url"])
        self.assertEqual(len(imp_ov["sessions"]), 1)
        self.assertEqual(len(imp_ov["domains"]), 1)
        imp_zaynab = next(c for c in imp_ov["characters"] if c["name"] == "Zaynab")
        self.assertEqual(imp_zaynab["portrait_url"], up["url"])

        # 6. Backups rotativos SQLite (máximo 3)
        for _ in range(4):
            db.backup_db_if_needed(self.db_path, max_backups=3)
        backups = list((self.db_path.parent / "backups").glob(f"{self.db_path.stem}_*.db"))
        self.assertEqual(len(backups), 3)

    def test_clock_pins_templates_boon_status_gear_xp_and_pwa(self):
        # 1. Crear crónica y actualizar cronómetro nocturno
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Praga Nocturna", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, clk = self._req("PATCH", f"/api/chronicles/{cid}/clock", {
            "night_time": "05:30", "dawn_time": "06:00", "night_count": 3,
        })
        self.assertEqual(st, 200)
        self.assertEqual(clk["night_time"], "05:30")
        self.assertEqual(clk["night_count"], 3)

        # 2. Prestación con estado
        st, _, kp = self._req("POST", f"/api/chronicles/{cid}/keypoints", {
            "category": "Prestación",
            "title": "Favor en la corte",
            "boon_type": "Mayor",
            "boon_debtor": "Clara",
            "boon_creditor": "Príncipe",
            "boon_status": "Pendiente",
        })
        self.assertEqual(st, 201)
        self.assertEqual(kp["boon_status"], "Pendiente")
        st, _, kp_up = self._req("PUT", f"/api/keypoints/{kp['id']}", {"boon_status": "Saldada"})
        self.assertEqual(st, 200)
        self.assertEqual(kp_up["boon_status"], "Saldada")

        # 3. Equipo, retenedores y PX en traits
        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Tomáš"})
        self.assertEqual(st, 201)
        st, _, pc_tr = self._req("PATCH", f"/api/characters/{pc['id']}/traits", {
            "gear": [{"name": "Estaca de roble", "kind": "Arma", "rating": "+2", "notes": "Corazón"}],
            "retainers": [{"name": "Jana", "role": "Ghoul", "rating": 2, "notes": "Conductora"}],
            "xp_total": 15,
            "xp_spent": 9,
            "xp_log": [{"date": "2026-12-30", "cost": 9, "description": "Subir Dominación"}],
        })
        self.assertEqual(st, 200)
        self.assertEqual(len(pc_tr["traits"]["gear"]), 1)
        self.assertEqual(pc_tr["traits"]["retainers"][0]["name"], "Jana")
        self.assertEqual(pc_tr["traits"]["xp_total"], 15)
        self.assertEqual(pc_tr["traits"]["xp_spent"], 9)

        # 4. Pines del mapa (uno público, uno secreto) + filtrado /mesa + export/import
        st, _, p_pub = self._req("POST", f"/api/chronicles/{cid}/pins", {
            "label": "Puente Carlos", "x_pct": 42.5, "y_pct": 61.2, "pin_type": "Elíseo", "link_kind": "character", "link_id": pc["id"],
        })
        self.assertEqual(st, 201)
        st, _, p_sec = self._req("POST", f"/api/chronicles/{cid}/pins", {
            "label": "Nido Secreto", "x_pct": 12.0, "y_pct": 88.0, "is_secret": True,
        })
        self.assertEqual(st, 201)

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertEqual(len(pub["map_pins"]), 1)
        self.assertEqual(pub["map_pins"][0]["label"], "Puente Carlos")

        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        self.assertEqual(bundle["chronicle"]["night_time"], "05:30")
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(len(imp_ov["map_pins"]), 2)
        self.assertEqual(imp_ov["chronicle"]["night_count"], 3)

        # 5. Plantillas personalizadas de PNJ (globales)
        st, _, tpl = self._req("POST", "/api/templates", {
            "name": "Guardia del Puente",
            "edition": "V5",
            "template": {"role": "antagonist", "health_max": 6, "quick_pool": 5},
        })
        self.assertEqual(st, 201)
        st, _, tpls = self._req("GET", "/api/templates?edition=V5")
        self.assertEqual(st, 200)
        self.assertTrue(any(t["name"] == "Guardia del Puente" for t in tpls["templates"]))
        st, _, _ = self._req("DELETE", f"/api/templates/{tpl['id']}")
        self.assertEqual(st, 200)

    def test_sse_codex_whispers_bonds_seeds_audio_docker_and_js_imports(self):
        import re as _re

        # 1. Semilla opcional Toledo 1242 (VDA20)
        st, _, da = self._req("POST", "/api/chronicles", {
            "title": "Toledo Test", "edition": "VDA20", "seed_template": "toledo_vda20",
        })
        self.assertEqual(st, 201)
        cid = da["id"]
        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(ov["characters"]), 6)
        self.assertEqual(len(ov["codex_entries"]), 1)
        self.assertEqual(len(ov["blood_bonds"]), 1)
        pc_id = next(c["id"] for c in ov["characters"] if c["role"] == "pc")

        # 2. Códice/Handout, Susurro privado y filtrado /mesa
        st, _, cx = self._req("POST", f"/api/chronicles/{cid}/codex", {
            "title": "Pergamino secreto", "category": "Handout", "content": "Texto", "show_on_mesa": True, "is_secret": True,
        })
        self.assertEqual(st, 201)
        st, _, wh = self._req("POST", f"/api/chronicles/{cid}/whispers", {
            "target_character_id": pc_id, "sender_label": "Auspex", "message": "Sientes frío en la nuca.",
        })
        self.assertEqual(st, 201)

        st, _, pub_other = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(len(pub_other["handouts"]), 1)  # solo la carta pública, no la secreta
        self.assertEqual(len(pub_other["whispers"]), 0)

        st, _, pub_pc = self._req("GET", f"/api/public/chronicles/{cid}/table?character_id={pc_id}")
        self.assertEqual(len(pub_pc["whispers"]), 1)
        self.assertEqual(pub_pc["whispers"][0]["message"], "Sientes frío en la nuca.")

        # 3. Tirada pública desde /mesa
        st, _, pr = self._req("POST", f"/api/public/chronicles/{cid}/rolls", {
            "mode": "v20_pool", "character_id": pc_id, "pool": 5, "difficulty": 6, "label": "Tirada jugador",
        })
        self.assertEqual(st, 201)
        self.assertEqual(pr["edition"], "VDA20")
        self.assertFalse(pr["is_secret"])

        # 4. Stream SSE en modo once=1 (no bloquea shutdown)
        with urllib.request.urlopen(f"{self.base_url}/api/public/chronicles/{cid}/stream?once=1", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertIn("text/event-stream", resp.headers.get("Content-Type", "").lower())
            body = resp.read().decode("utf-8")
            self.assertIn("event: ready", body)

        # 5. Audio local GET /api/audio
        st, _, aud = self._req("GET", "/api/audio")
        self.assertEqual(st, 200)
        self.assertIsInstance(aud["tracks"], list)

        # 6. Semilla Sevilla 1998 (V20)
        st, _, sev = self._req("POST", "/api/chronicles", {
            "title": "Sevilla Test", "edition": "V20", "seed_template": "sevilla_v20",
        })
        self.assertEqual(st, 201)
        st, _, sev_ov = self._req("GET", f"/api/chronicles/{sev['id']}/overview")
        self.assertEqual(len(sev_ov["characters"]), 5)

        # 7. Archivos de despliegue Linux/Docker + LF en instalar_linux.sh
        root = Path(__file__).resolve().parent.parent
        self.assertTrue((root / "Dockerfile").exists())
        self.assertTrue((root / "docker-compose.yml").exists())
        inst_bytes = (root / "instalar_linux.sh").read_bytes()
        self.assertTrue(inst_bytes.startswith(b"#!/usr/bin/env bash\n"))
        self.assertNotIn(b"\r\n", inst_bytes)

        # 8. Integridad automática de imports ES relativos en static/js/
        js_root = root / "static" / "js"
        import_re = _re.compile(r'from\s+["\'](\.[^"\']+)["\']')
        for js_file in js_root.rglob("*.js"):
            txt = js_file.read_text(encoding="utf-8")
            for rel in import_re.findall(txt):
                target = (js_file.parent / rel).resolve()
                self.assertTrue(target.exists(), f"Import roto en {js_file}: {rel} -> {target}")

    def test_willpower_10_v20_paths_advantages_hierarchy_and_astronomy_api(self):
        import sqlite3

        # 1. Crear crónica V20 y personaje con Voluntad 10, Senda y Ventajas 1–5
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Barcelona V20", "edition": "V20"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "pc", "name": "Marc Valdés", "clan": "Lasombra", "willpower_max": 10,
        })
        self.assertEqual(st, 201)
        self.assertEqual(pc["willpower_max"], 10)

        # Clampear daño si baja willpower_max
        self._req("PATCH", f"/api/characters/{pc['id']}/trackers", {"willpower_superficial": 8})
        st, _, pc_dn = self._req("PATCH", f"/api/characters/{pc['id']}/trackers", {"willpower_max": 6})
        self.assertEqual(st, 200)
        self.assertEqual(pc_dn["willpower_max"], 6)
        self.assertEqual(pc_dn["willpower_superficial"], 6)
        st, _, pc_up = self._req("PATCH", f"/api/characters/{pc['id']}/trackers", {"willpower_max": 10})
        self.assertEqual(st, 200)
        self.assertEqual(pc_up["willpower_max"], 10)

        # Senda en V20 y ventajas estructuradas (1–5)
        st, _, tr = self._req("PATCH", f"/api/characters/{pc['id']}/traits", {
            "road_name": "Senda de la Noche",
            "advantages": [
                {"name": "Recursos", "kind": "Trasfondo", "rating": 4, "notes": "Banca privada"},
                {"name": "Sentido Común", "kind": "Ventaja / Mérito", "rating": 1, "notes": ""},
                {"name": "Enemigo", "kind": "Defecto", "rating": 5, "notes": "Cazador veterano"},
            ],
        })
        self.assertEqual(st, 200)
        self.assertEqual(tr["traits"]["road_name"], "Senda de la Noche")
        self.assertEqual(len(tr["traits"]["advantages"]), 3)
        self.assertEqual(tr["traits"]["advantages"][0]["rating"], 4)
        self.assertEqual(tr["traits"]["advantages"][2]["rating"], 5)

        # 2. Jerarquía Crónica -> Partidas -> Escenas + export/import remapeando session_id
        st, _, p1 = self._req("POST", f"/api/chronicles/{cid}/sessions", {
            "session_number": 1, "title": "La caída del conde", "xp_awarded": 2,
        })
        self.assertEqual(st, 201)
        st, _, sc1 = self._req("POST", f"/api/chronicles/{cid}/scenes", {
            "session_id": p1["id"], "scene_order": 1, "title": "Encuentro en el Raval",
        })
        self.assertEqual(st, 201)
        self.assertEqual(sc1["session_id"], p1["id"])
        self.assertEqual(sc1["session_number"], 1)

        # Actualizar número de partida sincroniza escenas hijas
        st, _, p1_up = self._req("PUT", f"/api/sessions/{p1['id']}", {"session_number": 3, "title": "La caída del conde"})
        self.assertEqual(st, 200)
        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(ov["scenes"][0]["session_number"], 3)

        # Export / import conserva vínculo session_id -> nueva partida
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        imp_sess_id = imp_ov["sessions"][0]["id"]
        self.assertNotEqual(imp_sess_id, p1["id"])
        self.assertEqual(imp_ov["scenes"][0]["session_id"], imp_sess_id)

        # Backfill en migración legacy sin scenes.session_id
        with tempfile.TemporaryDirectory() as mig_dir:
            mig_db = Path(mig_dir) / "mig_hierarchy.db"
            conn = sqlite3.connect(str(mig_db))
            conn.executescript(
                """
                CREATE TABLE chronicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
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
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE scenes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
                    session_number INTEGER NOT NULL DEFAULT 1,
                    scene_order INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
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
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                INSERT INTO chronicles (id, title, edition, created_at, updated_at) VALUES (1, 'Legacy', 'V20', '2026-01-01', '2026-01-01');
                INSERT INTO sessions (id, chronicle_id, session_number, title, created_at, updated_at) VALUES (42, 1, 2, 'Partida Dos', '2026-01-01', '2026-01-01');
                INSERT INTO scenes (id, chronicle_id, session_number, title, created_at, updated_at) VALUES (7, 1, 2, 'Escena Dos', '2026-01-01', '2026-01-01');
                """
            )
            conn.commit()
            conn.close()
            db.init_db(mig_db, seed_demo=False)
            ov_mig = db.get_overview(mig_db, 1)
            self.assertEqual(ov_mig["scenes"][0]["session_id"], 42)
            self.assertEqual(ov_mig["chronicle"]["location_name"], "Madrid")

        # 3. API de Astronomía y reloj nocturno realista
        st, _, res = self._req("GET", "/api/astronomy?date=1242-11-02&lat=39.8628&lon=-4.0273&tz=0&twilight=civil")
        self.assertEqual(st, 200)
        self.assertIn("astronomy", res)
        self.assertGreaterEqual(len(res["presets"]), 25)
        self.assertIsNotNone(res["astronomy"]["bands"]["civil"]["dawn"])

        st, _, bad = self._req("GET", "/api/astronomy?date=no-es-fecha")
        self.assertEqual(st, 400)
        self.assertIn("error", bad)

        # Actualizar localidad/fecha/crepúsculo recalcula dawn_time
        st, _, clk1 = self._req("PATCH", f"/api/chronicles/{cid}/clock", {
            "location_name": "Toledo",
            "latitude": 39.8628,
            "longitude": -4.0273,
            "tz_offset": 0.0,
            "in_game_date": "1242-11-02",
            "twilight_type": "nautical",
        })
        self.assertEqual(st, 200)
        self.assertEqual(clk1["location_name"], "Toledo")
        self.assertEqual(clk1["in_game_date"], "1242-11-02")
        self.assertEqual(clk1["twilight_type"], "nautical")
        self.assertEqual(clk1["dawn_time"], clk1["astronomy"]["bands"]["nautical"]["dawn"])

        # advance_night avanza fecha +1 día y night_count +1
        st, _, clk2 = self._req("PATCH", f"/api/chronicles/{cid}/clock", {"advance_night": True})
        self.assertEqual(st, 200)
        self.assertEqual(clk2["in_game_date"], "1242-11-03")
        self.assertEqual(clk2["night_count"], 2)
        self.assertEqual(clk2["night_time"], clk2["astronomy"]["effective_dusk"])
        self.assertEqual(clk2["dawn_time"], clk2["astronomy"]["effective_dawn"])

    def test_network_info_and_qr_endpoints(self):
        st, _, info = self._req("GET", "/api/network-info?chronicle=1")
        self.assertEqual(st, 200)
        self.assertEqual(info["port"], self.port)
        self.assertIn("/mesa?chronicle=1", info["mesa_url"])
        self.assertIn("<svg", info["qr_svg"])
        self.assertIn("</svg>", info["qr_svg"])
        self.assertFalse(info["lan_accessible"])  # servidor de test escucha en 127.0.0.1

        with urllib.request.urlopen(
            f"{self.base_url}/api/qr.svg?text=http%3A%2F%2F192.168.1.42%3A8765%2Fmesa",
            timeout=5,
        ) as resp:
            self.assertEqual(resp.status, 200)
            self.assertIn("image/svg+xml", resp.headers.get("Content-Type", "").lower())
            svg = resp.read().decode("utf-8")
            self.assertIn("<svg", svg)
            self.assertIn("<path", svg)

        st, _, err = self._req("GET", "/api/qr.svg")
        self.assertEqual(st, 400)
        self.assertIn("error", err)

    def test_public_pc_trackers_update_and_security(self):
        # Crónica V20 con PJ visible, PJ oculto y Antagonista
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Mesa Móvil V20", "edition": "V20"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "pc", "name": "Lucía Móvil", "health_max": 7, "willpower_max": 8,
            "blood_pool": 10, "blood_pool_max": 12, "secret_notes": "SECRETO_NO_EXPONER",
        })
        self.assertEqual(st, 201)
        st, _, hidden_pc = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "pc", "name": "PJ Oculto", "is_secret": True,
        })
        self.assertEqual(st, 201)
        st, _, antag = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "antagonist", "name": "Cazador", "is_secret": False,
        })
        self.assertEqual(st, 201)

        # Actualización válida de sangre, voluntad y heridas con clamping
        st, _, up = self._req("PATCH", f"/api/public/chronicles/{cid}/characters/{pc['id']}/trackers", {
            "blood_pool": 99,  # se clampea a blood_pool_max=12
            "willpower_superficial": 3,
            "health_aggravated": 2,
            "health_superficial": 3,
            "health_bashing": 5,  # se clampea a 7 - 2 - 3 = 2
            "secret_notes": "INTENTO_MALICIOSO",
        })
        self.assertEqual(st, 200)
        self.assertEqual(up["blood_pool"], 12)
        self.assertEqual(up["willpower_superficial"], 3)
        self.assertEqual(up["health_aggravated"], 2)
        self.assertEqual(up["health_superficial"], 3)
        self.assertEqual(up["health_bashing"], 2)
        self.assertNotIn("secret_notes", up)
        self.assertNotIn("is_secret", up)

        # Crónica V5 (Ansia)
        st, _, ch5 = self._req("POST", "/api/chronicles", {"title": "Mesa Móvil V5", "edition": "V5"})
        self.assertEqual(st, 201)
        st, _, pc5 = self._req("POST", f"/api/chronicles/{ch5['id']}/characters", {
            "role": "pc", "name": "Mateo Móvil", "hunger": 1, "health_max": 6, "willpower_max": 6,
        })
        self.assertEqual(st, 201)
        st, _, up5 = self._req("PATCH", f"/api/public/chronicles/{ch5['id']}/characters/{pc5['id']}/trackers", {
            "hunger": 4, "health_superficial": 2, "willpower_superficial": 1,
        })
        self.assertEqual(st, 200)
        self.assertEqual(up5["hunger"], 4)
        self.assertEqual(up5["health_superficial"], 2)
        self.assertEqual(up5["willpower_superficial"], 1)

        # Rechazo 403 sobre PJ oculto y sobre antagonista
        st, _, _ = self._req("PATCH", f"/api/public/chronicles/{cid}/characters/{hidden_pc['id']}/trackers", {"blood_pool": 5})
        self.assertEqual(st, 403)
        st, _, _ = self._req("PATCH", f"/api/public/chronicles/{cid}/characters/{antag['id']}/trackers", {"blood_pool": 5})
        self.assertEqual(st, 403)

        # Rechazo 400 al intentar modificar campos estructurales no permitidos
        st, _, _ = self._req("PATCH", f"/api/public/chronicles/{cid}/characters/{pc['id']}/trackers", {
            "willpower_max": 10, "health_max": 15, "blood_potency": 5,
        })
        self.assertEqual(st, 400)

    def test_four_level_hierarchy_stories_sessions_scenes(self):
        import sqlite3

        # 1. Crear crónica y cadena completa Crónica -> Partida -> Sesión -> Escena
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Crónica 4 Niveles", "edition": "V20"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, story = self._req("POST", f"/api/chronicles/{cid}/stories", {
            "story_number": 1, "title": "La Sombra del Cardenal", "status": "En curso", "synopsis": "Arco inicial",
        })
        self.assertEqual(st, 201)
        st, _, story_up = self._req("PUT", f"/api/stories/{story['id']}", {"themes": "Intriga, traición"})
        self.assertEqual(st, 200)
        self.assertEqual(story_up["themes"], "Intriga, traición")

        st, _, sess = self._req("POST", f"/api/chronicles/{cid}/sessions", {
            "story_id": story["id"], "session_number": 1, "title": "Noche de audiencias", "xp_awarded": 2,
        })
        self.assertEqual(st, 201)
        self.assertEqual(sess["story_id"], story["id"])

        st, _, sc = self._req("POST", f"/api/chronicles/{cid}/scenes", {
            "session_id": sess["id"], "scene_order": 1, "title": "Llegada al Elíseo",
        })
        self.assertEqual(st, 201)
        self.assertEqual(sc["session_id"], sess["id"])

        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(ov["stories"]), 1)
        self.assertEqual(ov["sessions"][0]["story_id"], story["id"])
        self.assertEqual(ov["scenes"][0]["session_id"], sess["id"])

        # 2. Export / import remapea story_id -> session -> scene
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(len(imp_ov["stories"]), 1)
        new_story_id = imp_ov["stories"][0]["id"]
        new_sess_id = imp_ov["sessions"][0]["id"]
        self.assertNotEqual(new_story_id, story["id"])
        self.assertEqual(imp_ov["sessions"][0]["story_id"], new_story_id)
        self.assertEqual(imp_ov["scenes"][0]["session_id"], new_sess_id)

        # 3. Borrar partida deja sesiones vivas con story_id = None
        st, _, _ = self._req("DELETE", f"/api/stories/{story['id']}")
        self.assertEqual(st, 200)
        st, _, ov_after = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(len(ov_after["stories"]), 0)
        self.assertEqual(len(ov_after["sessions"]), 1)
        self.assertIsNone(ov_after["sessions"][0]["story_id"])

        # 4. Migración automática desde BD legacy sin stories / story_id / session_id
        with tempfile.TemporaryDirectory() as mig_dir:
            mig_db = Path(mig_dir) / "legacy_4lvl.db"
            conn = sqlite3.connect(str(mig_db))
            conn.executescript(
                """
                CREATE TABLE chronicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    edition TEXT NOT NULL CHECK (edition IN ('V5', 'V20', 'VDA20')),
                    setting TEXT NOT NULL DEFAULT '',
                    synopsis TEXT NOT NULL DEFAULT '',
                    tenets TEXT NOT NULL DEFAULT '',
                    current_session INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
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
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE scenes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chronicle_id INTEGER NOT NULL,
                    session_number INTEGER NOT NULL DEFAULT 1,
                    scene_order INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL,
                    location TEXT NOT NULL DEFAULT '',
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
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                INSERT INTO chronicles (id, title, edition, created_at, updated_at) VALUES (1, 'Legacy', 'V5', '2026-01-01', '2026-01-01');
                INSERT INTO sessions (id, chronicle_id, session_number, title, created_at, updated_at) VALUES (10, 1, 1, 'Sesión Antigua', '2026-01-01', '2026-01-01');
                INSERT INTO scenes (id, chronicle_id, session_number, title, created_at, updated_at) VALUES (20, 1, 1, 'Escena Antigua', '2026-01-01', '2026-01-01');
                """
            )
            conn.commit()
            conn.close()
            db.init_db(mig_db, seed_demo=False)
            ov_mig = db.get_overview(mig_db, 1)
            self.assertEqual(len(ov_mig["stories"]), 1)
            self.assertEqual(ov_mig["sessions"][0]["story_id"], ov_mig["stories"][0]["id"])
            self.assertEqual(ov_mig["scenes"][0]["session_id"], 10)

    def test_public_combat_visibility_and_backups_restore(self):
        # 1. Combate público en /mesa: oculta personajes secretos y marca turno actual
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Combate Público V5", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Elena"})
        self.assertEqual(st, 201)
        st, _, secret_enemy = self._req("POST", f"/api/chronicles/{cid}/characters", {
            "role": "antagonist", "name": "Asesino Oculto", "is_secret": True,
        })
        self.assertEqual(st, 201)

        self._req("POST", f"/api/chronicles/{cid}/combat", {"character_id": pc["id"], "initiative": 12, "notes": "Táctica ST"})
        self._req("POST", f"/api/chronicles/{cid}/combat", {"character_id": secret_enemy["id"], "initiative": 15})
        self._req("PATCH", f"/api/chronicles/{cid}/combat/state", {"combat_round": 2, "combat_turn_index": 1})

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertTrue(pub["combat"]["active"])
        self.assertEqual(pub["combat"]["round"], 2)
        self.assertEqual(len(pub["combat"]["entries"]), 1)
        self.assertEqual(pub["combat"]["entries"][0]["name"], "Elena")
        self.assertTrue(pub["combat"]["entries"][0]["is_current"])
        self.assertNotIn("notes", pub["combat"]["entries"][0])

        # 2. Copias de seguridad: crear, listar, modificar BD y restaurar
        st, _, created_bk = self._req("POST", "/api/backups")
        self.assertEqual(st, 201)
        bk_name = created_bk["created"]
        self.assertTrue(bk_name and bk_name.endswith(".db"))

        st, _, listed = self._req("GET", "/api/backups")
        self.assertEqual(st, 200)
        self.assertTrue(any(b["filename"] == bk_name for b in listed["backups"]))

        # Añadir crónica nueva después del backup
        st, _, extra = self._req("POST", "/api/chronicles", {"title": "Crónica Temporal a Revertir", "edition": "V20"})
        self.assertEqual(st, 201)
        st, _, before_restore = self._req("GET", "/api/chronicles")
        self.assertTrue(any(c["title"] == "Crónica Temporal a Revertir" for c in before_restore["chronicles"]))

        # Restaurar y verificar que se revirtió la crónica añadida
        st, _, restored = self._req("POST", "/api/backups/restore", {"filename": bk_name})
        self.assertEqual(st, 200)
        self.assertEqual(restored["restored"], bk_name)
        st, _, after_restore = self._req("GET", "/api/chronicles")
        self.assertFalse(any(c["title"] == "Crónica Temporal a Revertir" for c in after_restore["chronicles"]))

        # Rechazar traversal en restore
        st, _, _ = self._req("POST", "/api/backups/restore", {"filename": "../evil.db"})
        self.assertEqual(st, 400)

    def test_scratchpad_coterie_timer_and_public_privacy(self):
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Crónica Extra V5", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        # 1. Scratchpad privado: se guarda y NO aparece en /api/public/.../table
        st, _, sp = self._req("PATCH", f"/api/chronicles/{cid}/scratchpad", {"scratchpad": "NOTA_PRIVADA_DEL_ST"})
        self.assertEqual(st, 200)
        self.assertEqual(sp["scratchpad"], "NOTA_PRIVADA_DEL_ST")
        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(ov["chronicle"]["scratchpad"], "NOTA_PRIVADA_DEL_ST")

        # 2. Ficha de Coterie y Refugio común + export/import
        st, _, cot = self._req("PATCH", f"/api/chronicles/{cid}/coterie", {
            "name": "Los Hijos de Atocha",
            "coterie_type": "Cerberus",
            "haven_name": "Cripta de San Isidro",
            "chasse": 3, "lien": 2, "portillon": 4,
            "shared_backgrounds": [{"name": "Rebaño", "rating": 3, "notes": "Club nocturno"}],
            "agreements": "No cazar cerca de la estación.",
        })
        self.assertEqual(st, 200)
        self.assertEqual(cot["coterie"]["name"], "Los Hijos de Atocha")
        self.assertEqual(cot["coterie"]["shared_backgrounds"][0]["rating"], 3)

        # 3. Temporizador en vivo: start, pause, resume, clear
        st, _, t_start = self._req("PATCH", f"/api/chronicles/{cid}/timer", {
            "action": "start", "label": "Llega la policía", "seconds": 180,
        })
        self.assertEqual(st, 200)
        self.assertTrue(t_start["timer_running"])
        self.assertEqual(t_start["timer_label"], "Llega la policía")
        self.assertEqual(t_start["timer_remaining_sec"], 180)
        self.assertIn("server_now", t_start)

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertNotIn("scratchpad", pub["chronicle"])
        self.assertEqual(pub["chronicle"]["coterie"]["name"], "Los Hijos de Atocha")
        self.assertTrue(pub["chronicle"]["timer_running"])
        self.assertEqual(pub["chronicle"]["timer_label"], "Llega la policía")
        self.assertIn("server_now", pub)

        st, _, t_pause = self._req("PATCH", f"/api/chronicles/{cid}/timer", {"action": "pause"})
        self.assertEqual(st, 200)
        self.assertFalse(t_pause["timer_running"])

        st, _, t_res = self._req("PATCH", f"/api/chronicles/{cid}/timer", {"action": "resume"})
        self.assertEqual(st, 200)
        self.assertTrue(t_res["timer_running"])

        st, _, t_clr = self._req("PATCH", f"/api/chronicles/{cid}/timer", {"action": "clear"})
        self.assertEqual(st, 200)
        self.assertFalse(t_clr["timer_running"])
        self.assertEqual(t_clr["timer_remaining_sec"], 0)

        # Export / import conserva Coterie
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        self.assertEqual(imp["coterie"]["haven_name"], "Cripta de San Isidro")

    def test_alerts_zones_items_and_trash_restore(self):
        # Crear crónica, dominio, personaje y escena
        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Lisboa Batch 3", "edition": "V5"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        st, _, dom = self._req("POST", f"/api/chronicles/{cid}/domains", {"name": "Alfama"})
        self.assertEqual(st, 201)
        st, _, pc1 = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Inês"})
        self.assertEqual(st, 201)
        st, _, pc2 = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Diogo"})
        self.assertEqual(st, 201)
        st, _, sc = self._req("POST", f"/api/chronicles/{cid}/scenes", {"title": "Convento del Carmo"})
        self.assertEqual(st, 201)

        # 1. Alertas nocturnas (CRUD + nunca expuestas en /mesa)
        st, _, al = self._req("POST", f"/api/chronicles/{cid}/alerts", {
            "title": "Emboscada SI", "target_time": "02:30", "target_night": 1, "category": "Amenaza",
        })
        self.assertEqual(st, 201)
        st, _, al_up = self._req("PUT", f"/api/alerts/{al['id']}", {"triggered": True})
        self.assertEqual(st, 200)
        self.assertTrue(al_up["triggered"])

        # 2. Zonas de dominio (CRUD + filtrado en /mesa)
        st, _, z_pub = self._req("POST", f"/api/chronicles/{cid}/zones", {
            "label": "Zona Pública", "x_pct": 30, "y_pct": 40, "radius_pct": 14,
            "color": "#c8a055", "domain_id": dom["id"], "is_secret": False,
        })
        self.assertEqual(st, 201)
        st, _, z_sec = self._req("POST", f"/api/chronicles/{cid}/zones", {
            "label": "Zona Secreta ST", "x_pct": 70, "y_pct": 60, "radius_pct": 99,
            "is_secret": True,
        })
        self.assertEqual(st, 201)
        self.assertEqual(z_sec["radius_pct"], 45.0)  # clamped

        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertNotIn("night_alerts", pub)
        self.assertNotIn("trash_items", pub)
        self.assertEqual(len(pub["map_zones"]), 1)
        self.assertEqual(pub["map_zones"][0]["label"], "Zona Pública")

        # 3. Objetos clave y traspaso con historial automático
        st, _, it = self._req("POST", f"/api/chronicles/{cid}/items", {
            "name": "Cáliz de Sangre", "item_type": "Reliquia",
            "holder_id": pc1["id"], "scene_id": sc["id"], "tags": "reliquia, pacto",
        })
        self.assertEqual(st, 201)
        self.assertEqual(it["holder_name"], "Inês")
        self.assertEqual(len(it["history"]), 1)

        st, _, it_tr = self._req("PUT", f"/api/items/{it['id']}", {
            "holder_id": pc2["id"], "transfer_note": "Entregado tras audiencia",
        })
        self.assertEqual(st, 200)
        self.assertEqual(it_tr["holder_name"], "Diogo")
        self.assertEqual(len(it_tr["history"]), 2)
        self.assertEqual(it_tr["history"][-1]["from"], "Inês")
        self.assertEqual(it_tr["history"][-1]["to"], "Diogo")

        # 4. Papelera: borrar y restaurar personaje, escena, punto clave y rumor
        st, _, kp = self._req("POST", f"/api/chronicles/{cid}/keypoints", {"title": "Pista temporal", "scene_id": sc["id"]})
        self.assertEqual(st, 201)
        st, _, rm = self._req("POST", f"/api/chronicles/{cid}/rumors", {"title": "Rumor temporal"})
        self.assertEqual(st, 201)

        self._req("DELETE", f"/api/characters/{pc1['id']}")
        self._req("DELETE", f"/api/scenes/{sc['id']}")
        self._req("DELETE", f"/api/keypoints/{kp['id']}")
        self._req("DELETE", f"/api/rumors/{rm['id']}")

        st, _, trash_res = self._req("GET", f"/api/chronicles/{cid}/trash")
        self.assertEqual(st, 200)
        self.assertEqual(len(trash_res["trash"]), 4)

        # Restaurar los 4 elementos
        for t in trash_res["trash"]:
            st, _, rest = self._req("POST", f"/api/trash/{t['id']}/restore", {})
            self.assertEqual(st, 200)
            self.assertEqual(rest["entity_type"], t["entity_type"])

        st, _, ov = self._req("GET", f"/api/chronicles/{cid}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(ov["trash_count"], 0)
        self.assertEqual(len(ov["characters"]), 2)
        self.assertEqual(len(ov["scenes"]), 1)
        self.assertEqual(len(ov["key_points"]), 1)
        self.assertEqual(len(ov["rumors"]), 1)

        # Vaciar papelera tras otro borrado
        self._req("DELETE", f"/api/rumors/{ov['rumors'][0]['id']}")
        st, _, emptied = self._req("DELETE", f"/api/chronicles/{cid}/trash")
        self.assertEqual(st, 200)
        self.assertTrue(emptied["cleared"])

        # 5. Exportar / importar conserva alertas, zonas (domain_id remapeado) e ítems (holder_id remapeado)
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(st, 200)
        self.assertEqual(len(imp_ov["night_alerts"]), 1)
        self.assertEqual(len(imp_ov["map_zones"]), 2)
        self.assertEqual(len(imp_ov["items"]), 1)
        imp_dom_id = imp_ov["domains"][0]["id"]
        imp_zone = next(z for z in imp_ov["map_zones"] if z["label"] == "Zona Pública")
        self.assertEqual(imp_zone["domain_id"], imp_dom_id)
        imp_diogo_id = next(c["id"] for c in imp_ov["characters"] if c["name"] == "Diogo")
        self.assertEqual(imp_ov["items"][0]["holder_id"], imp_diogo_id)

    def test_locations_scene_linking_trash_public_and_zip(self):
        import io as _io
        import zipfile as _zipfile

        st, _, ch = self._req("POST", "/api/chronicles", {"title": "Toledo Lugares", "edition": "VDA20"})
        self.assertEqual(st, 201)
        cid = ch["id"]

        # Imagen local para probar empaquetado ZIP
        tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        st, _, up = self._req("POST", "/api/uploads", {"filename": "abadia.png", "data_url": tiny_png})
        self.assertEqual(st, 201)

        st, _, dom = self._req("POST", f"/api/chronicles/{cid}/domains", {"name": "Alcázar"})
        self.assertEqual(st, 201)
        st, _, pc = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "pc", "name": "Sancho"})
        self.assertEqual(st, 201)
        st, _, sec_npc = self._req("POST", f"/api/chronicles/{cid}/characters", {"role": "antagonist", "name": "Inquisidor Oculto", "is_secret": True})
        self.assertEqual(st, 201)

        # 1. Crear lugar público con foto, sucesos, vampiros (uno visible, uno secreto) y lugar secreto
        st, _, loc_pub = self._req("POST", f"/api/chronicles/{cid}/locations", {
            "name": "Abadía de San Vicente",
            "location_type": "Iglesia / Abadía",
            "domain_id": dom["id"],
            "address_area": "Muralla Norte",
            "image_url": up["url"],
            "description": "Vieja abadía gótica con criptas húmedas.",
            "notable_events": "Incendio del relicario en 1241.",
            "character_ids": [pc["id"], sec_npc["id"]],
            "tags": "iglesia, cripta",
            "is_secret": False,
            "secret_notes": "PASADIZO_SECRETO_ST",
        })
        self.assertEqual(st, 201)
        self.assertEqual(loc_pub["image_url"], up["url"])

        st, _, loc_sec = self._req("POST", f"/api/chronicles/{cid}/locations", {
            "name": "Cámara de los Herejes",
            "is_secret": True,
        })
        self.assertEqual(st, 201)

        # 2. Enlazar escena con el lugar
        st, _, sc = self._req("POST", f"/api/chronicles/{cid}/scenes", {
            "title": "Audiencia en la Cripta",
            "location_id": loc_pub["id"],
            "location": loc_pub["name"],
        })
        self.assertEqual(st, 201)
        self.assertEqual(sc["location_id"], loc_pub["id"])

        # 3. Filtrado público en /mesa
        st, _, pub = self._req("GET", f"/api/public/chronicles/{cid}/table")
        self.assertEqual(st, 200)
        self.assertEqual(len(pub["locations"]), 1)
        pub_loc = pub["locations"][0]
        self.assertEqual(pub_loc["name"], "Abadía de San Vicente")
        self.assertNotIn("secret_notes", pub_loc)
        self.assertNotIn("is_secret", pub_loc)
        self.assertEqual(pub_loc["character_ids"], [pc["id"]])  # el PNJ secreto fue filtrado

        # 4. Papelera y restauración de lugar
        st, _, _ = self._req("DELETE", f"/api/locations/{loc_sec['id']}")
        self.assertEqual(st, 200)
        st, _, trash_res = self._req("GET", f"/api/chronicles/{cid}/trash")
        self.assertEqual(st, 200)
        self.assertEqual(len(trash_res["trash"]), 1)
        self.assertEqual(trash_res["trash"][0]["entity_type"], "location")
        st, _, rest = self._req("POST", f"/api/trash/{trash_res['trash'][0]['id']}/restore", {})
        self.assertEqual(st, 200)
        self.assertEqual(rest["restored"]["name"], "Cámara de los Herejes")

        # 5. Exportar/importar JSON remapea domain_id, character_ids y scenes.location_id
        st, _, bundle = self._req("GET", f"/api/chronicles/{cid}/export")
        self.assertEqual(st, 200)
        self.assertEqual(len(bundle["locations"]), 2)
        st, _, imp = self._req("POST", "/api/chronicles/import", bundle)
        self.assertEqual(st, 201)
        st, _, imp_ov = self._req("GET", f"/api/chronicles/{imp['id']}/overview")
        self.assertEqual(st, 200)
        imp_dom_id = imp_ov["domains"][0]["id"]
        imp_pc_id = next(c["id"] for c in imp_ov["characters"] if c["name"] == "Sancho")
        imp_loc = next(l for l in imp_ov["locations"] if l["name"] == "Abadía de San Vicente")
        self.assertEqual(imp_loc["domain_id"], imp_dom_id)
        self.assertIn(imp_pc_id, imp_loc["character_ids"])
        self.assertEqual(imp_ov["scenes"][0]["location_id"], imp_loc["id"])

        # 6. Exportar/importar ZIP empaqueta la foto del lugar
        with urllib.request.urlopen(f"{self.base_url}/api/chronicles/{cid}/export-zip", timeout=10) as resp:
            self.assertEqual(resp.status, 200)
            zip_bytes = resp.read()
        with _zipfile.ZipFile(_io.BytesIO(zip_bytes), "r") as zf:
            img_name = up["url"].split("/")[-1]
            self.assertIn(f"uploads/{img_name}", zf.namelist())

        req = urllib.request.Request(
            f"{self.base_url}/api/chronicles/import-zip",
            data=zip_bytes,
            headers={"Content-Type": "application/zip"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            self.assertEqual(resp.status, 201)
            zip_imp = json.loads(resp.read().decode("utf-8"))
        self.assertGreaterEqual(zip_imp["imported_files"], 1)
        st, _, zip_ov = self._req("GET", f"/api/chronicles/{zip_imp['id']}/overview")
        zip_loc = next(l for l in zip_ov["locations"] if l["name"] == "Abadía de San Vicente")
        self.assertTrue(zip_loc["image_url"].startswith("/uploads/"))


class TestQRCode(unittest.TestCase):
    def test_rs_syndrome_zero(self):
        from backend import qrcode_svg

        data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
        ec = qrcode_svg.rs_encode(data, 10)
        self.assertEqual(len(ec), 10)
        codeword = data + ec
        for i in range(10):
            root = qrcode_svg._GF_EXP[i]
            self.assertEqual(qrcode_svg.gf_eval_poly(codeword, root), 0)

    def test_qr_matrix_structure_and_svg(self):
        from backend import qrcode_svg

        for text, expected_min_ver in [
            ("http://a:1/m", 1),
            ("http://192.168.1.42:8765/mesa?chronicle=1", 3),
            ("https://ejemplo-muy-largo.local/" + "x" * 160, 9),
        ]:
            m = qrcode_svg.build_qr_matrix(text)
            size = len(m)
            self.assertEqual(size, len(m[0]))
            self.assertEqual((size - 17) % 4, 0)
            ver = (size - 17) // 4
            self.assertGreaterEqual(ver, expected_min_ver)
            # Dark module fijo en (4*v + 9, 8)
            self.assertTrue(m[4 * ver + 9][8])
            # 3 Finder patterns 7x7 (centro 3x3 oscuro y anillo exterior oscuro)
            for top, left in ((0, 0), (0, size - 7), (size - 7, 0)):
                for k in range(7):
                    self.assertTrue(m[top][left + k])
                    self.assertTrue(m[top + 6][left + k])
                    self.assertTrue(m[top + k][left])
                    self.assertTrue(m[top + k][left + 6])
                for dr in range(2, 5):
                    for dc in range(2, 5):
                        self.assertTrue(m[top + dr][left + dc])
            svg = qrcode_svg.generate_qr_svg(text)
            self.assertTrue(svg.startswith("<svg "))
            self.assertTrue(svg.endswith("</svg>"))

        with self.assertRaises(ValueError):
            qrcode_svg.generate_qr_svg("")
        with self.assertRaises(ValueError):
            qrcode_svg.generate_qr_svg("x" * 300)


class TestAstronomy(unittest.TestCase):
    def test_twilight_ordering_and_seasons(self):
        from backend import astronomy

        def _mins(hhmm: str) -> int:
            hh, mm = hhmm.split(":")
            return int(hh) * 60 + int(mm)

        for d_str in ("2026-01-15", "2026-06-21", "2026-11-14"):
            res = astronomy.calculate_night_astronomy(d_str, 40.4168, -3.7038, 1.0, "civil")
            b = res["bands"]
            # Al anochecer: solar < civil < nautical < astronomical
            self.assertLess(_mins(b["solar"]["dusk"]), _mins(b["civil"]["dusk"]))
            self.assertLess(_mins(b["civil"]["dusk"]), _mins(b["nautical"]["dusk"]))
            self.assertLess(_mins(b["nautical"]["dusk"]), _mins(b["astronomical"]["dusk"]))
            # Al amanecer: astronomical < nautical < civil < solar
            self.assertLess(_mins(b["astronomical"]["dawn"]), _mins(b["nautical"]["dawn"]))
            self.assertLess(_mins(b["nautical"]["dawn"]), _mins(b["civil"]["dawn"]))
            self.assertLess(_mins(b["civil"]["dawn"]), _mins(b["solar"]["dawn"]))

        winter = astronomy.calculate_night_astronomy("2026-01-15", 40.4168, -3.7038, 1.0, "civil")
        summer = astronomy.calculate_night_astronomy("2026-06-21", 40.4168, -3.7038, 2.0, "civil")
        self.assertGreater(
            winter["bands"]["civil"]["night_duration_minutes"],
            summer["bands"]["civil"]["night_duration_minutes"] + 200,
        )

    def test_medieval_date_and_white_night_fallback(self):
        from backend import astronomy

        toledo = astronomy.calculate_night_astronomy("1242-11-02", 39.8628, -4.0273, 0.0, "civil")
        self.assertEqual(toledo["date"], "1242-11-02")
        self.assertEqual(toledo["next_date"], "1242-11-03")
        self.assertEqual(toledo["status"], "ok")
        self.assertIsNotNone(toledo["selected_dusk"])
        self.assertIsNotNone(toledo["selected_dawn"])

        # Estocolmo en solsticio de verano: sin noche astronómica -> fallback seguro
        stockholm = astronomy.calculate_night_astronomy("2026-06-21", 59.3293, 18.0686, 2.0, "astronomical")
        self.assertEqual(stockholm["bands"]["astronomical"]["status"], "no_night")
        self.assertIsNone(stockholm["bands"]["astronomical"]["dusk"])
        self.assertTrue(len(stockholm["warning"]) > 10)
        self.assertIsNotNone(stockholm["effective_dusk"])
        self.assertIsNotNone(stockholm["effective_dawn"])


if __name__ == "__main__":
    unittest.main()
