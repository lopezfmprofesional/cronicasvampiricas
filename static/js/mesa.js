// Vista pública de mesa en tiempo real (SSE) con Handouts, Susurros y Tirador de jugadores

import { api } from "./api.js";
import {
  escapeHtml,
  editionLabel,
  editionBadgeClass,
  statusBadgeClass,
  renderClockSvg,
  renderDiceChips,
  formatTimeShort,
  RELATION_COLORS,
  roleLabel,
  minutesUntilDawn,
  TWILIGHT_LABELS,
  formatSpanishDate,
} from "./utils.js";

let activeChronicleId = null;
let selectedPlayerId = localStorage.getItem("vtm_mesa_player_id") || "";
let liveEnabled = true;
let evtSource = null;
let fallbackTimer = null;
let lastData = null;

function renderPublicGraph(characters, relationships) {
  if (!characters.length) return `<p class="muted">Sin personajes públicos todavía.</p>`;
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const viewW = 900;
  const viewH = 440;

  const defs = characters.filter((c) => c.portrait_url).map((c) => `
    <clipPath id="mesa-clip-${c.id}"><circle cx="0" cy="0" r="22" /></clipPath>`).join("");

  const edges = relationships.map((r) => {
    const s = charMap.get(r.source_id);
    const t = charMap.get(r.target_id);
    if (!s || !t) return "";
    const color = RELATION_COLORS[r.rel_type] || "#9a90a2";
    const mx = ((s.graph_x || 0) + (t.graph_x || 0)) / 2;
    const my = ((s.graph_y || 0) + (t.graph_y || 0)) / 2 - 5;
    return `
      <g>
        <line x1="${s.graph_x || 0}" y1="${s.graph_y || 0}" x2="${t.graph_x || 0}" y2="${t.graph_y || 0}"
              stroke="${color}" stroke-opacity="0.82" stroke-width="${1.5 + (r.strength || 2) * 0.6}" />
        <text class="rel-edge-label" x="${mx}" y="${my}">${escapeHtml(r.label || r.rel_type)}</text>
      </g>`;
  }).join("");

  const nodes = characters.map((c) => {
    const fill = c.role === "pc" ? "#2d2414" : c.role === "antagonist" ? "#35121c" : "#1e1a2d";
    const stroke = c.role === "pc" ? "#c8a055" : c.role === "antagonist" ? "#e11d48" : "#a78bfa";
    const inner = c.portrait_url
      ? `<image href="${escapeHtml(c.portrait_url)}" x="-22" y="-22" width="44" height="44" preserveAspectRatio="xMidYMid slice" clip-path="url(#mesa-clip-${c.id})" />`
      : `<text y="5" text-anchor="middle" fill="${stroke}" font-size="12" font-weight="700">${c.role === "pc" ? "PJ" : c.role === "antagonist" ? "⚔" : "☽"}</text>`;
    return `
      <g transform="translate(${c.graph_x || 0}, ${c.graph_y || 0})">
        <circle r="23" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
        ${inner}
        <text class="rel-node-label" y="38">${escapeHtml(c.name)}</text>
        <text class="rel-node-sub" y="51">${escapeHtml(c.clan || roleLabel(c.role))}</text>
      </g>`;
  }).join("");

  return `
    <svg viewBox="${-viewW / 2} ${-viewH / 2} ${viewW} ${viewH}" class="mesa-svg" role="img" aria-label="Mapa público de relaciones">
      <defs>${defs}</defs>
      <g>${edges}</g>
      <g>${nodes}</g>
    </svg>`;
}

function populatePlayerSelector(characters) {
  const sel = document.getElementById("mesa-player-select");
  if (!sel) return;
  const pcs = characters.filter((c) => c.role === "pc");
  const current = selectedPlayerId;
  sel.innerHTML = `<option value="">Soy espectador / pantalla TV</option>` +
    pcs.map((c) => `<option value="${c.id}" ${String(c.id) === String(current) ? "selected" : ""}>PJ: ${escapeHtml(c.name)}</option>`).join("");
}

function renderTable(data) {
  lastData = data;
  const { chronicle, characters, scenes, key_points, clocks, relationships, rolls, domains, map_pins, handouts, whispers } = data;
  const ed = chronicle.edition || "V5";

  document.getElementById("mesa-title").textContent = chronicle.title;
  document.getElementById("mesa-setting").textContent = chronicle.setting || "";
  const badge = document.getElementById("mesa-edition");
  badge.textContent = editionLabel(ed);
  badge.className = `edition-badge ${editionBadgeClass(ed)}`;

  const nc = document.getElementById("mesa-night-clock");
  if (nc) {
    const left = minutesUntilDawn(chronicle.night_time || "22:00", chronicle.dawn_time || "06:00");
    const warn = left >= 0 && left <= 60;
    const dShort = chronicle.in_game_date ? formatSpanishDate(chronicle.in_game_date, { short: true }) : "";
    const tw = TWILIGHT_LABELS[chronicle.twilight_type || "civil"] || "Civil (−6°)";
    nc.textContent = `☽ Noche ${chronicle.night_count || 1}${dShort ? ` · ${dShort}` : ""} · ${chronicle.night_time || "22:00"}${warn ? ` · ☀ ${left}m` : left < 0 ? " · ¡ALBA!" : ""}`;
    nc.title = `${chronicle.location_name || "Madrid"} · ${tw} · Alba: ${chronicle.dawn_time || "06:00"}`;
    nc.classList.toggle("dawn-warning", warn || left < 0);
  }

  populatePlayerSelector(characters);

  const pcs = characters.filter((c) => c.role === "pc");
  const myChar = pcs.find((c) => String(c.id) === String(selectedPlayerId)) || null;
  const activeScene = scenes.find((s) => s.status === "En curso") || scenes.find((s) => s.status === "Planeada") || null;

  const handoutsHtml = (handouts || []).length ? `
    <section class="card card-gold mesa-span-2">
      <h2 style="margin-bottom:10px">📜 Documentos y Handouts proyectados</h2>
      <div class="grid-2">
        ${handouts.map((h) => `
          <article class="handout-card">
            <h3>${escapeHtml(h.title)}</h3>
            ${h.image_url ? `<img src="${escapeHtml(h.image_url)}" alt="${escapeHtml(h.title)}" style="max-width:100%;max-height:260px;object-fit:contain;border-radius:6px;margin:8px 0" />` : ""}
            <div style="white-space:pre-line;font-size:0.94rem;font-family:var(--font-serif)">${escapeHtml(h.content).replace(/\[\[([^\]]+)\]\]/g, `<strong class="text-gold">$1</strong>`)}</div>
          </article>`).join("")}
      </div>
    </section>` : "";

  const whispersHtml = myChar ? `
    <section class="card card-crimson mesa-span-2">
      <h2 style="margin-bottom:8px">💬 Susurros privados para ${escapeHtml(myChar.name)}</h2>
      ${(whispers || []).length ? whispers.map((w) => `
        <div class="whisper-bubble">
          <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--gold);margin-bottom:2px">
            <strong>${escapeHtml(w.sender_label)}</strong>
            <span class="mono">${formatTimeShort(w.created_at)}</span>
          </div>
          <div style="white-space:pre-line">${escapeHtml(w.message)}</div>
        </div>`).join("") : `<p class="muted" style="font-size:0.84rem">Sin mensajes privados por ahora.</p>`}
    </section>` : "";

  const playerRollerHtml = myChar ? `
    <section class="card card-gold">
      <h2 style="margin-bottom:8px">⚄ Lanzar dados como ${escapeHtml(myChar.name)}</h2>
      <form id="mesa-roll-form" class="form-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="field" style="grid-column:1 / -1">
          <label>Acción</label>
          <input id="mr-label" placeholder="Ej: Destreza + Sigilo" />
        </div>
        <div class="field">
          <label>Reserva (d10)</label>
          <input id="mr-pool" type="number" min="1" max="30" value="${myChar.quick_pool || 5}" />
        </div>
        ${ed === "V5" ? `
          <div class="field"><label>Ansia</label><input id="mr-hunger" type="number" min="0" max="5" value="${myChar.hunger ?? 1}" /></div>
          <div class="field"><label>Dificultad</label><input id="mr-diff" type="number" min="0" max="20" value="3" /></div>
        ` : `
          <div class="field"><label>Dificultad (2–10)</label><input id="mr-diff" type="number" min="2" max="10" value="6" /></div>
          <div class="field" style="justify-content:flex-end"><label class="checkbox-row"><input id="mr-spec" type="checkbox" /><span>Espec.</span></label></div>
        `}
        <div class="field" style="grid-column:1 / -1;align-items:flex-end">
          <button type="submit" class="btn btn-crimson">⚄ Tirar para la mesa</button>
        </div>
      </form>
    </section>` : "";

  const pcsHtml = pcs.map((c) => `
    <div class="mesa-pc-card">
      ${c.portrait_url
        ? `<img src="${escapeHtml(c.portrait_url)}" alt="${escapeHtml(c.name)}" class="avatar-md" />`
        : `<div class="avatar-md avatar-placeholder">${escapeHtml(c.name.slice(0, 1))}</div>`}
      <div style="min-width:0;flex:1">
        <div style="font-family:var(--font-serif);font-weight:700;font-size:1.02rem">${escapeHtml(c.name)}</div>
        <div class="muted" style="font-size:0.78rem">${escapeHtml(c.clan || "")} · ${escapeHtml(c.status || "Activo")}</div>
        <div class="badges" style="margin-top:4px">
          ${ed === "V5"
            ? `<span class="badge badge-crimson mono">Ansia ${c.hunger ?? 0}</span>`
            : `<span class="badge badge-crimson mono">Sangre ${c.blood_pool ?? 0}/${c.blood_pool_max ?? 10}</span>`}
          <span class="badge mono">Salud ${Math.max(0, (c.health_max || 7) - (c.health_aggravated || 0) - (c.health_superficial || 0) - (c.health_bashing || 0))}/${c.health_max || 7}</span>
        </div>
      </div>
    </div>`).join("") || `<p class="muted">Sin personajes visibles.</p>`;

  const clocksHtml = clocks.map((clk) => `
    <div class="clock-card">
      ${renderClockSvg(clk, 64)}
      <div>
        <strong style="font-size:0.9rem">${escapeHtml(clk.title)}</strong>
        <div class="mono text-gold" style="font-size:0.78rem">${clk.segments_filled} / ${clk.segments_total}</div>
        <div class="muted" style="font-size:0.76rem">${escapeHtml(clk.description || "")}</div>
      </div>
    </div>`).join("") || `<p class="muted">Sin relojes visibles.</p>`;

  const kpsHtml = key_points.slice(0, 10).map((kp) => `
    <div class="mesa-kp-item">
      <div class="badges" style="margin-bottom:3px">
        <span class="badge badge-gold">${escapeHtml(kp.category)}</span>
        <span class="badge ${statusBadgeClass(kp.visibility)}">${escapeHtml(kp.visibility)}</span>
      </div>
      <strong>${escapeHtml(kp.title)}</strong>
      <div class="soft" style="font-size:0.82rem">${escapeHtml(kp.description || "")}</div>
    </div>`).join("") || `<p class="muted">Aún no hay pistas reveladas.</p>`;

  const rollsHtml = rolls.slice(0, 8).map((rl) => {
    const res = rl.result || {};
    return `
      <div class="roll-history-item">
        <div style="display:flex;justify-content:space-between;gap:8px">
          <strong style="font-size:0.86rem">${escapeHtml(rl.character_name || "Tirada")} ${rl.label ? `— ${escapeHtml(rl.label)}` : ""}</strong>
          <span class="muted mono" style="font-size:0.72rem">${formatTimeShort(rl.created_at)}</span>
        </div>
        <div class="badges" style="margin:3px 0">
          <span class="badge ${res.is_success ? "badge-emerald" : "badge-crimson"}">${escapeHtml(res.outcome_label || "")}</span>
          ${res.successes !== undefined ? `<span class="badge mono">${res.successes} éxito(s)</span>` : ""}
        </div>
        ${renderDiceChips(rl, { small: true })}
      </div>`;
  }).join("") || `<p class="muted">Sin tiradas públicas recientes.</p>`;

  const domainsHtml = (domains || []).length
    ? `<div class="badges" style="gap:8px;flex-wrap:wrap">${domains.map((d) =>
        `<span class="badge badge-gold">${escapeHtml(d.name)} · ${escapeHtml(d.masquerade_status)}</span>`).join("")}</div>`
    : "";

  const root = document.getElementById("mesa-root");
  root.innerHTML = `
    ${whispersHtml}
    ${handoutsHtml}

    <section class="card card-crimson mesa-span-2">
      <div class="card-header">
        <h2>Escena actual</h2>
        ${activeScene ? `<span class="badge badge-gold">Partida ${activeScene.session_number} · ${escapeHtml(activeScene.scene_type)}</span>` : ""}
      </div>
      ${activeScene ? `
        <h3 style="font-size:1.35rem;color:var(--gold)">${escapeHtml(activeScene.title)}</h3>
        ${activeScene.location ? `<div class="muted" style="margin:2px 0 8px">⌖ ${escapeHtml(activeScene.location)}</div>` : ""}
        ${activeScene.mood_sensory ? `<p style="font-size:1.02rem;font-style:italic;color:var(--text)">“${escapeHtml(activeScene.mood_sensory)}”</p>` : ""}
        ${activeScene.objectives ? `<p class="soft"><strong>Objetivo:</strong> ${escapeHtml(activeScene.objectives)}</p>` : ""}
      ` : `<p class="muted">Sin escena activa.</p>`}
      ${domainsHtml ? `<div style="margin-top:10px">${domainsHtml}</div>` : ""}
    </section>

    <section class="card">
      <h2 style="margin-bottom:10px">Coterie</h2>
      <div style="display:flex;flex-direction:column;gap:10px">${pcsHtml}</div>
    </section>

    <section class="card card-gold">
      <h2 style="margin-bottom:10px">Relojes</h2>
      <div style="display:flex;flex-direction:column;gap:10px">${clocksHtml}</div>
    </section>

    ${playerRollerHtml}

    <section class="card ${myChar ? "" : "mesa-span-2"}">
      <h2 style="margin-bottom:10px">Tiradas públicas</h2>
      ${rollsHtml}
    </section>

    <section class="card mesa-span-2">
      <h2 style="margin-bottom:10px">Mapa público de relaciones</h2>
      ${renderPublicGraph(characters, relationships)}
    </section>

    ${chronicle.map_image_url ? `
      <section class="card card-gold mesa-span-2">
        <h2 style="margin-bottom:10px">Mapa de la ciudad / feudo</h2>
        <div class="chronicle-map-wrap">
          <div class="map-stage">
            <img src="${escapeHtml(chronicle.map_image_url)}" alt="Mapa público" class="chronicle-map-img" />
            ${(map_pins || []).map((p) => `
              <div class="map-pin" style="left:${p.x_pct}%;top:${p.y_pct}%;--pin-color:${escapeHtml(p.color || "#e11d48")}" title="${escapeHtml(p.label)}${p.notes ? `: ${escapeHtml(p.notes)}` : ""}">
                <span class="map-pin-dot"></span>
                <span class="map-pin-label">${escapeHtml(p.label)}</span>
              </div>`).join("")}
          </div>
        </div>
      </section>` : ""}

    <section class="card mesa-span-2">
      <h2 style="margin-bottom:10px">Pistas y puntos conocidos</h2>
      <div class="grid-2">${kpsHtml}</div>
    </section>
  `;

  root.querySelector("#mesa-roll-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      mode: ed === "V5" ? "v5_pool" : "v20_pool",
      character_id: myChar.id,
      label: root.querySelector("#mr-label").value.trim(),
      pool: Number(root.querySelector("#mr-pool").value) || 1,
      difficulty: Number(root.querySelector("#mr-diff").value) || (ed === "V5" ? 3 : 6),
    };
    if (ed === "V5") payload.hunger = Number(root.querySelector("#mr-hunger").value) || 0;
    else payload.specialty = Boolean(root.querySelector("#mr-spec")?.checked);
    try {
      await api.createPublicRoll(activeChronicleId, payload);
      await refresh();
    } catch (err) {
      alert(err.message);
    }
  });
}

async function refresh() {
  if (!activeChronicleId) return;
  try {
    const data = await api.getPublicTable(activeChronicleId, selectedPlayerId);
    renderTable(data);
  } catch (err) {
    document.getElementById("mesa-root").innerHTML = `<div class="empty-state"><h3>Error al cargar mesa</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function connectStream() {
  if (evtSource) { evtSource.close(); evtSource = null; }
  if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; }
  if (!liveEnabled || !activeChronicleId) return;

  if (typeof EventSource !== "undefined") {
    evtSource = new EventSource(`/api/public/chronicles/${activeChronicleId}/stream`);
    evtSource.addEventListener("update", () => refresh());
    evtSource.onerror = () => {
      // Fallback suave si el navegador no mantiene SSE
      if (!fallbackTimer && liveEnabled) {
        fallbackTimer = setInterval(() => { if (liveEnabled) refresh(); }, 4000);
      }
    };
  } else {
    fallbackTimer = setInterval(() => { if (liveEnabled) refresh(); }, 3500);
  }
}

async function init() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  const res = await api.getPublicChronicles();
  const list = res.chronicles || [];
  const sel = document.getElementById("mesa-chronicle-select");
  if (!list.length) {
    document.getElementById("mesa-title").textContent = "Sin crónicas disponibles";
    document.getElementById("mesa-root").innerHTML = `<div class="empty-state"><h3>No hay crónicas</h3></div>`;
    return;
  }

  const qs = new URLSearchParams(window.location.search);
  const paramId = Number(qs.get("chronicle") || 0);
  activeChronicleId = list.some((c) => c.id === paramId) ? paramId : list[0].id;

  sel.innerHTML = list.map((c) =>
    `<option value="${c.id}" ${c.id === activeChronicleId ? "selected" : ""}>${escapeHtml(c.title)} (${c.edition})</option>`
  ).join("");
  sel.addEventListener("change", (e) => {
    activeChronicleId = Number(e.target.value);
    refresh();
    connectStream();
  });

  document.getElementById("mesa-player-select").addEventListener("change", (e) => {
    selectedPlayerId = e.target.value;
    localStorage.setItem("vtm_mesa_player_id", selectedPlayerId);
    refresh();
  });

  const liveBtn = document.getElementById("mesa-toggle-live");
  liveBtn.addEventListener("click", () => {
    liveEnabled = !liveEnabled;
    liveBtn.textContent = liveEnabled ? "● SSE en vivo" : "❚❚ Pausado";
    liveBtn.classList.toggle("btn-gold", !liveEnabled);
    if (liveEnabled) { refresh(); connectStream(); }
    else { if (evtSource) { evtSource.close(); evtSource = null; } if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; } }
  });

  await refresh();
  connectStream();
}

init();
