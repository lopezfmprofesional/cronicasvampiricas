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


if __name__ == "__main__":
    unittest.main()
