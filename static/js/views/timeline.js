// Vista: Línea Temporal de la Crónica (fechas históricas y modernas)

import { getStories, getSessions, getScenes, getKeyPoints } from "../state.js";
import { escapeHtml, formatSpanishDate, statusBadgeClass } from "../utils.js";
import { downloadTextFile, slugFilename } from "../export_md.js";

const tlFilter = { kind: "all", order: "asc" };

const MONTH_MAP = {
  enero: 1, ene: 1,
  febrero: 2, feb: 2,
  marzo: 3, mar: 3,
  abril: 4, abr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6,
  julio: 7, jul: 7,
  agosto: 8, ago: 8,
  septiembre: 9, setiembre: 9, sep: 9, sept: 9,
  octubre: 10, oct: 10,
  noviembre: 11, nov: 11,
  diciembre: 12, dic: 12,
};

function parseFlexibleGameDate(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return null;

  // ISO: YYYY-MM-DD (incluye años medievales como 1242-11-02)
  const iso = txt.match(/(\d{1,4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
      sortKey: Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]),
      label: formatSpanishDate(`${iso[1]}-${iso[2]}-${iso[3]}`),
    };
  }

  // Español: "2 de noviembre de 1242" o "Noche del 14 de noviembre de 2026"
  const norm = txt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const esFull = norm.match(/(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(\d{1,4}))?/);
  if (esFull && MONTH_MAP[esFull[2]]) {
    const day = Number(esFull[1]);
    const month = MONTH_MAP[esFull[2]];
    const year = esFull[3] ? Number(esFull[3]) : null;
    return {
      year,
      month,
      day,
      sortKey: year !== null ? year * 10000 + month * 100 + day : month * 100 + day,
      label: txt,
    };
  }

  // Solo año de 3–4 dígitos
  const yr = norm.match(/\b(\d{3,4})\b/);
  if (yr) {
    return {
      year: Number(yr[1]),
      month: 0,
      day: 0,
      sortKey: Number(yr[1]) * 10000,
      label: txt,
    };
  }
  return null;
}

function buildTimelineEvents(ctx) {
  const chronicle = ctx.state.overview?.chronicle || {};
  const stories = getStories();
  const sessions = getSessions();
  const scenes = getScenes();
  const kps = getKeyPoints();

  const storyMap = new Map(stories.map((st) => [st.id, st]));
  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const sessionByNum = new Map(sessions.map((s) => [s.session_number, s]));

  const defaultYear = parseFlexibleGameDate(chronicle.in_game_date)?.year || 2026;
  const fallbackKey = (num, sub = 0) => defaultYear * 10000 + 1300 + num * 10 + sub;

  const events = [];

  // Hito de la noche actual (reloj astronómico)
  if (chronicle.in_game_date) {
    const curParsed = parseFlexibleGameDate(chronicle.in_game_date);
    if (curParsed) {
      events.push({
        kind: "now",
        category: "now",
        dateLabel: curParsed.label,
        sortKey: curParsed.sortKey + 0.99,
        title: `Noche actual (#${chronicle.night_count || 1}) — ${chronicle.night_time || "22:00"}`,
        meta: `${chronicle.location_name || "Madrid"} · Alba ${chronicle.dawn_time || "06:00"}`,
        body: "Momento exacto del reloj astronómico en curso.",
        badge: "En curso",
        go: "dashboard",
      });
    }
  }

  // Sesiones
  for (const sess of sessions) {
    const parsed = parseFlexibleGameDate(sess.in_game_date);
    const st = sess.story_id ? storyMap.get(sess.story_id) : null;
    events.push({
      kind: "session",
      category: "stories_sessions",
      dateLabel: parsed?.label || sess.in_game_date || `Sesión #${sess.session_number}`,
      sortKey: parsed ? parsed.sortKey + 0.2 : fallbackKey(sess.session_number, 2),
      title: `Sesión ${sess.session_number}: ${sess.title}`,
      meta: `${st ? `Partida ${st.story_number}: ${st.title}` : "Sin partida"}${sess.xp_awarded ? ` · +${sess.xp_awarded} PX` : ""}`,
      body: sess.recap || sess.highlights || "",
      badge: "Sesión",
      go: "scenes",
    });
  }

  // Partidas (heredan fecha mínima de sus sesiones si existen)
  for (const st of stories) {
    const stSess = sessions.filter((s) => s.story_id === st.id);
    const keys = stSess
      .map((s) => parseFlexibleGameDate(s.in_game_date)?.sortKey)
      .filter((k) => typeof k === "number");
    const minKey = keys.length ? Math.min(...keys) - 0.1 : fallbackKey(st.story_number * 10, 0);
    const firstDate = stSess
      .map((s) => parseFlexibleGameDate(s.in_game_date))
      .find(Boolean);
    events.push({
      kind: "story",
      category: "stories_sessions",
      dateLabel: firstDate?.label || `Partida ${st.story_number}`,
      sortKey: minKey,
      title: `Partida ${st.story_number}: ${st.title}`,
      meta: `${stSess.length} sesión(es) · ${st.status || "En curso"}`,
      body: st.synopsis || "",
      badge: st.status || "Partida",
      go: "scenes",
    });
  }

  // Escenas
  for (const sc of scenes) {
    const parentSess = (sc.session_id ? sessionMap.get(sc.session_id) : null) || sessionByNum.get(sc.session_number) || null;
    const parsed = parentSess ? parseFlexibleGameDate(parentSess.in_game_date) : null;
    const ord = Number(sc.scene_order) || 1;
    events.push({
      kind: "scene",
      category: "scenes",
      dateLabel: parsed?.label || (parentSess ? `Sesión ${parentSess.session_number}` : `Escena #${ord}`),
      sortKey: (parsed ? parsed.sortKey : fallbackKey(sc.session_number || 1, 2)) + 0.25 + ord * 0.01,
      title: sc.title,
      meta: `${parentSess ? `Sesión ${parentSess.session_number}` : `Ses. ${sc.session_number}`} · #${ord}${sc.location ? ` · ${sc.location}` : ""}`,
      body: sc.summary || sc.objectives || sc.resolution || "",
      badge: sc.status || "Escena",
      go: "scenes",
    });
  }

  // Puntos Clave
  const sceneMap = new Map(scenes.map((s) => [s.id, s]));
  for (const kp of kps) {
    const sc = kp.scene_id ? sceneMap.get(kp.scene_id) : null;
    const parentSess = sc
      ? ((sc.session_id ? sessionMap.get(sc.session_id) : null) || sessionByNum.get(sc.session_number) || null)
      : null;
    const parsed = parentSess ? parseFlexibleGameDate(parentSess.in_game_date) : null;
    events.push({
      kind: "keypoint",
      category: "keypoints",
      dateLabel: parsed?.label || kp.category || "Hito",
      sortKey: (parsed ? parsed.sortKey : fallbackKey(sc?.session_number || 1, 5)) + 0.5,
      title: kp.title,
      meta: `${kp.category} · ${kp.visibility}${kp.importance ? ` · ${kp.importance}` : ""}`,
      body: kp.description || "",
      badge: kp.category,
      go: "keypoints",
    });
  }

  return events;
}

export function renderTimelineView(container, ctx) {
  const allEvents = buildTimelineEvents(ctx);
  const filtered = allEvents.filter((ev) => {
    if (tlFilter.kind === "all") return true;
    if (ev.kind === "now") return true;
    return ev.category === tlFilter.kind;
  });

  filtered.sort((a, b) => (tlFilter.order === "asc" ? a.sortKey - b.sortKey : b.sortKey - a.sortKey));

  const kindColorClass = (k) => {
    if (k === "now") return "tl-now";
    if (k === "story") return "tl-story";
    if (k === "session") return "tl-session";
    if (k === "scene") return "tl-scene";
    return "tl-kp";
  };

  const itemsHtml = filtered.length
    ? filtered.map((ev) => `
        <div class="timeline-item ${kindColorClass(ev.kind)}">
          <div class="timeline-date mono">${escapeHtml(ev.dateLabel)}</div>
          <div class="timeline-axis"><span class="timeline-dot"></span></div>
          <article class="card timeline-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
              <div style="min-width:0">
                <div class="badges" style="margin-bottom:4px">
                  <span class="badge ${ev.kind === "story" ? "badge-crimson" : ev.kind === "session" ? "badge-gold" : ev.kind === "now" ? "badge-emerald" : statusBadgeClass(ev.badge)}">${escapeHtml(ev.badge)}</span>
                  ${ev.meta ? `<span class="muted" style="font-size:0.75rem">${escapeHtml(ev.meta)}</span>` : ""}
                </div>
                <h3 style="font-size:1rem">${escapeHtml(ev.title)}</h3>
              </div>
              <button type="button" class="btn btn-xs btn-ghost" data-tl-go="${ev.go}">Abrir →</button>
            </div>
            ${ev.body ? `<p class="soft" style="font-size:0.83rem;margin-top:6px;white-space:pre-line">${escapeHtml(ev.body)}</p>` : ""}
          </article>
        </div>`).join("")
    : `<div class="empty-state"><h3>Sin hitos en la línea temporal</h3><p>Añade fechas en juego a tus sesiones o configura el reloj astronómico para construir la cronología.</p></div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Línea Temporal de la Crónica</h1>
        <div class="view-header-sub">
          Cronología automática de Partidas, Sesiones, Escenas y Puntos Clave a partir de sus fechas en juego.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-tl-export">📄 Exportar MD</button>
      </div>
    </div>

    <div class="toolbar">
      <select id="tl-kind">
        <option value="all" ${tlFilter.kind === "all" ? "selected" : ""}>Todo</option>
        <option value="stories_sessions" ${tlFilter.kind === "stories_sessions" ? "selected" : ""}>Partidas y Sesiones</option>
        <option value="scenes" ${tlFilter.kind === "scenes" ? "selected" : ""}>Escenas</option>
        <option value="keypoints" ${tlFilter.kind === "keypoints" ? "selected" : ""}>Puntos Clave</option>
      </select>
      <select id="tl-order">
        <option value="asc" ${tlFilter.order === "asc" ? "selected" : ""}>Orden cronológico (antiguo → reciente)</option>
        <option value="desc" ${tlFilter.order === "desc" ? "selected" : ""}>Más reciente primero</option>
      </select>
    </div>

    <div class="timeline-track">${itemsHtml}</div>
  `;

  container.querySelector("#tl-kind").addEventListener("change", (e) => {
    tlFilter.kind = e.target.value;
    renderTimelineView(container, ctx);
  });
  container.querySelector("#tl-order").addEventListener("change", (e) => {
    tlFilter.order = e.target.value;
    renderTimelineView(container, ctx);
  });
  container.querySelectorAll("[data-tl-go]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate(btn.dataset.tlGo));
  });
  container.querySelector("#btn-tl-export")?.addEventListener("click", () => {
    const ch = ctx.state.overview?.chronicle;
    const lines = [`# Línea Temporal — ${ch?.title || "Crónica"}`, ""];
    for (const ev of filtered) {
      lines.push(`- **${ev.dateLabel}** [${ev.badge}] — **${ev.title}**${ev.meta ? ` *(${ev.meta})*` : ""}`);
      if (ev.body) lines.push(`  ${ev.body.replace(/\n/g, " ")}`);
    }
    downloadTextFile(`linea-temporal-${slugFilename(ch?.title || "cronica")}.md`, lines.join("\n"));
    ctx.showToast("Línea temporal exportada a Markdown.", "success");
  });
}
