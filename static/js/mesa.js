// Vista pública de solo lectura para jugadores (/mesa) — sin notas secretas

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
} from "./utils.js";

let activeChronicleId = null;
let liveEnabled = true;
let timerId = null;

function renderPublicGraph(characters, relationships) {
  if (!characters.length) return `<p class="muted">Sin personajes públicos todavía.</p>`;
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const viewW = 900;
  const viewH = 460;

  const defs = characters.filter((c) => c.portrait_url).map((c) => `
    <clipPath id="mesa-clip-${c.id}">
      <circle cx="0" cy="0" r="22" />
    </clipPath>`).join("");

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

function renderTable(data) {
  const { chronicle, characters, scenes, key_points, clocks, relationships, rolls, domains, map_pins } = data;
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
    nc.textContent = `☽ Noche ${chronicle.night_count || 1} · ${chronicle.night_time || "22:00"}${warn ? ` · ☀ ${left}m` : left < 0 ? " · ¡ALBA!" : ""}`;
    nc.classList.toggle("dawn-warning", warn || left < 0);
  }

  const pcs = characters.filter((c) => c.role === "pc");
  const activeScene = scenes.find((s) => s.status === "En curso") || scenes.find((s) => s.status === "Planeada") || null;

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

  const rollsHtml = rolls.slice(0, 6).map((rl) => {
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

  document.getElementById("mesa-root").innerHTML = `
    <section class="card card-crimson mesa-span-2">
      <div class="card-header">
        <h2>Escena actual</h2>
        ${activeScene ? `<span class="badge badge-gold">Sesión ${activeScene.session_number} · ${escapeHtml(activeScene.scene_type)}</span>` : ""}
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

    <section class="card">
      <h2 style="margin-bottom:10px">Pistas y puntos conocidos</h2>
      <div style="display:flex;flex-direction:column;gap:8px">${kpsHtml}</div>
    </section>

    <section class="card">
      <h2 style="margin-bottom:10px">Tiradas públicas</h2>
      ${rollsHtml}
    </section>
  `;
}

async function refresh() {
  if (!activeChronicleId) return;
  try {
    const data = await api.getPublicTable(activeChronicleId);
    renderTable(data);
  } catch (err) {
    document.getElementById("mesa-root").innerHTML = `<div class="empty-state"><h3>Error al cargar mesa</h3><p>${escapeHtml(err.message)}</p></div>`;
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
  });

  const liveBtn = document.getElementById("mesa-toggle-live");
  const startTimer = () => {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => { if (liveEnabled) refresh(); }, 3000);
  };
  liveBtn.addEventListener("click", () => {
    liveEnabled = !liveEnabled;
    liveBtn.textContent = liveEnabled ? "● En vivo (3s)" : "❚❚ Pausado";
    liveBtn.classList.toggle("btn-gold", !liveEnabled);
    if (liveEnabled) refresh();
  });

  await refresh();
  startTimer();
}

init();
