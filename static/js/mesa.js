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
  getCharacterAlerts,
  isClassicEdition,
  normalizeTraits,
  getAttributesForEdition,
  getSkillsForEdition,
  V20_VIRTUES,
  formatDots,
  getSavedTheme,
  applyTheme,
} from "./utils.js";

let activeChronicleId = null;
let selectedPlayerId = localStorage.getItem("vtm_mesa_player_id") || "";
let liveEnabled = true;
let evtSource = null;
let fallbackTimer = null;
let lastData = null;
let mySheetOpen = false;
let showAllSkills = false;
let sheetCombo = []; // [{ name, value }]
let mesaTimerInterval = null;
let serverClockSkewMs = 0;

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

function renderMyTrackersCard(myChar, ed) {
  const classic = isClassicEdition(ed);
  const hMax = Math.max(1, Number(myChar.health_max) || 7);
  const hAgg = Math.min(hMax, Number(myChar.health_aggravated) || 0);
  const hSup = Math.min(hMax - hAgg, Number(myChar.health_superficial) || 0);
  const hBash = classic ? Math.min(hMax - hAgg - hSup, Number(myChar.health_bashing) || 0) : 0;
  const hFree = Math.max(0, hMax - hAgg - hSup - hBash);

  const wMax = Math.max(1, Number(myChar.willpower_max) || 6);
  const wAgg = Math.min(wMax, Number(myChar.willpower_aggravated) || 0);
  const wSup = Math.min(wMax - wAgg, Number(myChar.willpower_superficial) || 0);
  const wAvail = Math.max(0, wMax - wAgg - wSup);

  const alertInfo = getCharacterAlerts(myChar, ed);

  let healthBoxes = "";
  for (let i = 0; i < hMax; i++) {
    let cls = "";
    let sym = "";
    if (i < hAgg) { cls = "agg"; sym = classic ? "*" : "X"; }
    else if (i < hAgg + hSup) { cls = "sup"; sym = classic ? "X" : "/"; }
    else if (classic && i < hAgg + hSup + hBash) { cls = "bash"; sym = "/"; }
    healthBoxes += `<span class="tbox ${cls}">${sym}</span>`;
  }

  let wpBoxes = "";
  for (let i = 0; i < wMax; i++) {
    let cls = "";
    let sym = "";
    if (i < wAgg) { cls = "agg"; sym = "X"; }
    else if (i < wAgg + wSup) { cls = "sup"; sym = "/"; }
    wpBoxes += `<span class="tbox ${cls}">${sym}</span>`;
  }

  let bloodBlock = "";
  if (ed === "V5") {
    const hunger = Math.max(0, Math.min(5, Number(myChar.hunger) || 0));
    let hDots = "";
    for (let i = 1; i <= 5; i++) {
      hDots += `<span class="tbox circle ${i <= hunger ? "hunger-on" : ""}" data-mt-set-hunger="${i === hunger ? i - 1 : i}" title="Ansia ${i}">${i <= hunger ? "♦" : ""}</span>`;
    }
    bloodBlock = `
      <div class="mesa-tracker-block">
        <div class="mesa-tracker-head">
          <strong>Ansia</strong>
          <span class="mono ${hunger >= 4 ? "text-crimson" : "text-gold"}">${hunger} / 5</span>
        </div>
        <div class="tracker-boxes" style="margin:6px 0 8px">${hDots}</div>
        <div class="mesa-tracker-btns">
          <button type="button" class="btn btn-sm" data-mt-action="hunger_down" ${hunger <= 0 ? "disabled" : ""}>−1 Calmar</button>
          <button type="button" class="btn btn-sm btn-crimson" data-mt-action="hunger_up" ${hunger >= 5 ? "disabled" : ""}>+1 Subir</button>
        </div>
      </div>`;
  } else {
    const bpMax = Math.max(0, Number(myChar.blood_pool_max) || 0);
    const bp = Math.max(0, Math.min(bpMax, Number(myChar.blood_pool) || 0));
    const pct = bpMax > 0 ? Math.round((bp / bpMax) * 100) : 0;
    bloodBlock = `
      <div class="mesa-tracker-block">
        <div class="mesa-tracker-head">
          <strong>Reserva de Sangre</strong>
          <span class="mono text-crimson">${bp} / ${bpMax}</span>
        </div>
        <div class="blood-bar" style="height:14px;margin:8px 0 10px"><div class="blood-bar-fill" style="width:${pct}%"></div></div>
        <div class="mesa-tracker-btns">
          <button type="button" class="btn btn-sm btn-crimson" data-mt-action="blood_down" ${bp <= 0 ? "disabled" : ""}>−1 Gastar</button>
          <button type="button" class="btn btn-sm btn-gold" data-mt-action="blood_up" ${bp >= bpMax ? "disabled" : ""}>+1 Beber</button>
        </div>
      </div>`;
  }

  return `
    <section class="card card-crimson mesa-span-2 mesa-my-sheet">
      <div class="card-header" style="margin-bottom:10px;flex-wrap:wrap;gap:6px">
        <h2>🩸 Mis Marcadores — ${escapeHtml(myChar.name)}</h2>
        <div class="badges">
          ${alertInfo.alerts.map((a) => `<span class="badge badge-${a.level}">${escapeHtml(a.text)}</span>`).join("")}
        </div>
      </div>
      <div class="mesa-trackers-grid">
        ${bloodBlock}

        <div class="mesa-tracker-block">
          <div class="mesa-tracker-head">
            <strong>Fuerza de Voluntad</strong>
            <span class="mono text-gold">Disp. ${wAvail} / ${wMax}</span>
          </div>
          <div class="tracker-boxes" style="margin:6px 0 8px">${wpBoxes}</div>
          <div class="mesa-tracker-btns">
            <button type="button" class="btn btn-sm btn-gold" data-mt-action="wp_spend">−1 Gastar (/)</button>
            <button type="button" class="btn btn-sm" data-mt-action="wp_recover" ${wSup + wAgg <= 0 ? "disabled" : ""}>+1 Recuperar</button>
            <button type="button" class="btn btn-sm btn-crimson" data-mt-action="wp_agg">+1 Agrav. (X)</button>
            <button type="button" class="btn btn-sm btn-ghost" data-mt-action="wp_reset" ${wSup + wAgg <= 0 ? "disabled" : ""}>↺ Limpiar</button>
          </div>
        </div>

        <div class="mesa-tracker-block">
          <div class="mesa-tracker-head">
            <strong>Salud y Heridas</strong>
            <span class="mono ${hFree <= 1 ? "text-crimson" : "text-gold"}">Sano ${hFree} / ${hMax}</span>
          </div>
          <div class="tracker-boxes" style="margin:6px 0 8px">${healthBoxes}</div>
          <div class="mesa-tracker-btns">
            ${classic
              ? `<button type="button" class="btn btn-sm" data-mt-action="hp_bash">+1 Contund. (/)</button>
                 <button type="button" class="btn btn-sm btn-crimson" data-mt-action="hp_sup">+1 Letal (X)</button>
                 <button type="button" class="btn btn-sm btn-danger" data-mt-action="hp_agg">+1 Agrav. (*)</button>`
              : `<button type="button" class="btn btn-sm" data-mt-action="hp_sup">+1 Superf. (/)</button>
                 <button type="button" class="btn btn-sm btn-danger" data-mt-action="hp_agg">+1 Agrav. (X)</button>`}
            <button type="button" class="btn btn-sm btn-gold" data-mt-action="hp_heal" ${hBash + hSup + hAgg <= 0 ? "disabled" : ""}>Curar (−1)</button>
            <button type="button" class="btn btn-sm btn-ghost" data-mt-action="hp_reset" ${hBash + hSup + hAgg <= 0 ? "disabled" : ""}>↺ Todo</button>
          </div>
        </div>
      </div>
    </section>`;
}

function computeTrackerPatch(myChar, ed, action) {
  const classic = isClassicEdition(ed);
  const hMax = Math.max(1, Number(myChar.health_max) || 7);
  let hAgg = Math.min(hMax, Number(myChar.health_aggravated) || 0);
  let hSup = Math.min(hMax - hAgg, Number(myChar.health_superficial) || 0);
  let hBash = classic ? Math.min(hMax - hAgg - hSup, Number(myChar.health_bashing) || 0) : 0;

  const wMax = Math.max(1, Number(myChar.willpower_max) || 6);
  let wAgg = Math.min(wMax, Number(myChar.willpower_aggravated) || 0);
  let wSup = Math.min(wMax - wAgg, Number(myChar.willpower_superficial) || 0);

  const hunger = Math.max(0, Math.min(5, Number(myChar.hunger) || 0));
  const bpMax = Math.max(0, Number(myChar.blood_pool_max) || 0);
  const bp = Math.max(0, Math.min(bpMax, Number(myChar.blood_pool) || 0));

  switch (action) {
    case "hunger_up":
      return { hunger: Math.min(5, hunger + 1) };
    case "hunger_down":
      return { hunger: Math.max(0, hunger - 1) };
    case "blood_up":
      return { blood_pool: Math.min(bpMax, bp + 1) };
    case "blood_down":
      return { blood_pool: Math.max(0, bp - 1) };
    case "wp_spend":
      if (wAgg + wSup < wMax) wSup += 1;
      return { willpower_superficial: wSup, willpower_aggravated: wAgg };
    case "wp_recover":
      if (wSup > 0) wSup -= 1;
      else if (wAgg > 0) wAgg -= 1;
      return { willpower_superficial: wSup, willpower_aggravated: wAgg };
    case "wp_agg":
      if (wAgg + wSup < wMax) wAgg += 1;
      else if (wSup > 0) { wSup -= 1; wAgg += 1; }
      return { willpower_superficial: wSup, willpower_aggravated: wAgg };
    case "wp_reset":
      return { willpower_superficial: 0, willpower_aggravated: 0 };
    case "hp_bash":
      if (hAgg + hSup + hBash < hMax) hBash += 1;
      else if (hBash > 0) { hBash -= 1; hSup += 1; }
      else if (hSup > 0) { hSup -= 1; hAgg += 1; }
      return { health_bashing: hBash, health_superficial: hSup, health_aggravated: hAgg };
    case "hp_sup":
      if (hAgg + hSup + hBash < hMax) hSup += 1;
      else if (classic && hBash > 0) { hBash -= 1; hSup += 1; }
      else if (hSup > 0) { hSup -= 1; hAgg += 1; }
      return { health_bashing: hBash, health_superficial: hSup, health_aggravated: hAgg };
    case "hp_agg":
      if (hAgg + hSup + hBash < hMax) hAgg += 1;
      else if (classic && hBash > 0) { hBash -= 1; hAgg += 1; }
      else if (hSup > 0) { hSup -= 1; hAgg += 1; }
      return { health_bashing: hBash, health_superficial: hSup, health_aggravated: hAgg };
    case "hp_heal":
      if (classic && hBash > 0) hBash -= 1;
      else if (hSup > 0) hSup -= 1;
      else if (hAgg > 0) hAgg -= 1;
      return { health_bashing: hBash, health_superficial: hSup, health_aggravated: hAgg };
    case "hp_reset":
      return { health_bashing: 0, health_superficial: 0, health_aggravated: 0 };
    default:
      return null;
  }
}

function computeMesaTimerRemaining(chronicle) {
  if (!chronicle) return 0;
  if (chronicle.timer_running && chronicle.timer_end_at) {
    const endMs = Date.parse(chronicle.timer_end_at);
    if (!Number.isNaN(endMs)) {
      const approxServerNow = Date.now() + serverClockSkewMs;
      return Math.max(0, Math.round((endMs - approxServerNow) / 1000));
    }
  }
  return Math.max(0, Number(chronicle.timer_remaining_sec) || 0);
}

function fmtTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function updateMesaTimerDom() {
  const el = document.getElementById("mesa-timer-banner");
  const clk = document.getElementById("mesa-timer-clock");
  const ch = lastData?.chronicle;
  if (!el || !clk || !ch) return;
  const rem = computeMesaTimerRemaining(ch);
  clk.textContent = fmtTimer(rem);
  el.classList.toggle("urgent", rem <= 30);
}

function renderMySheetCard(myChar, ed) {
  const classic = isClassicEdition(ed);
  const traits = normalizeTraits(myChar.traits, ed);
  const attrDefs = getAttributesForEdition(ed);
  const skillDefs = getSkillsForEdition(ed);
  const discs = Array.isArray(myChar.disciplines) ? myChar.disciplines : [];
  const totalPool = sheetCombo.reduce((acc, x) => acc + (Number(x.value) || 0), 0);
  const pathLabel = ed === "VDA20"
    ? (traits.road_name || "Camino de la Humanidad")
    : ed === "V20"
      ? (traits.road_name || "Humanidad")
      : "Humanidad";

  const makeBtn = (name, val) => {
    const sel = sheetCombo.some((x) => x.name === name);
    return `<button type="button" class="mesa-trait-btn ${sel ? "selected" : ""}" data-ms-pick="${escapeHtml(name)}" data-ms-val="${val}">
      <span>${escapeHtml(name)}</span>
      <span class="dots-text" style="font-size:0.74rem">${formatDots(val, 5)}</span>
    </button>`;
  };

  const comboBar = sheetCombo.length ? `
    <div class="mesa-combo-bar">
      <div>
        <strong>Combinador:</strong>
        ${sheetCombo.map((x) => `${escapeHtml(x.name)} (${x.value})`).join(" + ")}
        = <strong class="mono text-gold">${totalPool}d10</strong>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="btn btn-xs btn-ghost" id="ms-combo-clear">Limpiar</button>
        <button type="button" class="btn btn-xs btn-crimson" id="ms-combo-use">⚄ Usar en lanzador</button>
      </div>
    </div>` : `<div class="muted" style="font-size:0.78rem;margin-bottom:8px">Pulsa hasta 2 rasgos (Atributo + Habilidad o Disciplina) para cargar la tirada en el lanzador.</div>`;

  return `
    <section class="card card-gold mesa-span-2">
      <div class="card-header" style="margin-bottom:${mySheetOpen ? "10px" : "0"};flex-wrap:wrap;gap:6px">
        <h2>📋 Mi Hoja — ${escapeHtml(myChar.name)}</h2>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="badge">${escapeHtml(myChar.clan || "")} · Gen. ${escapeHtml(myChar.generation || "—")}</span>
          <button type="button" class="btn btn-sm ${mySheetOpen ? "btn-gold" : ""}" id="ms-toggle-open">
            ${mySheetOpen ? "▾ Ocultar hoja" : "▸ Ver hoja y combinar dados"}
          </button>
        </div>
      </div>
      ${mySheetOpen ? `
        ${comboBar}
        <h3 style="font-size:0.88rem;color:var(--gold);margin-bottom:6px">Atributos</h3>
        <div class="mesa-sheet-cols" style="margin-bottom:10px">
          ${attrDefs.map((col) => `
            <div>
              <div class="muted" style="font-size:0.72rem;text-transform:uppercase;margin-bottom:3px">${escapeHtml(col.group)}</div>
              ${col.items.map((n) => makeBtn(n, Number(traits.attributes[n] ?? 1))).join("")}
            </div>`).join("")}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <h3 style="font-size:0.88rem;color:var(--gold)">Habilidades</h3>
          <button type="button" class="btn btn-xs btn-ghost" id="ms-toggle-skills">${showAllSkills ? "Solo > 0" : "Mostrar todas"}</button>
        </div>
        <div class="mesa-sheet-cols" style="margin-bottom:10px">
          ${skillDefs.map((col) => {
            const list = showAllSkills ? col.items : col.items.filter((n) => Number(traits.skills[n] || 0) > 0);
            return `
              <div>
                <div class="muted" style="font-size:0.72rem;text-transform:uppercase;margin-bottom:3px">${escapeHtml(col.group)}</div>
                ${list.length ? list.map((n) => makeBtn(n, Number(traits.skills[n] ?? 0))).join("") : `<div class="muted" style="font-size:0.75rem">—</div>`}
              </div>`;
          }).join("")}
        </div>

        ${discs.length ? `
          <h3 style="font-size:0.88rem;color:var(--gold);margin-bottom:6px">Disciplinas</h3>
          <div class="badges" style="gap:6px;margin-bottom:10px">
            ${discs.map((d) => {
              const sel = sheetCombo.some((x) => x.name === d.name);
              return `<button type="button" class="trait-chip ${sel ? "selected" : ""}" data-ms-pick="${escapeHtml(d.name)}" data-ms-val="${Number(d.level) || 1}">
                ${escapeHtml(d.name)} <span class="dots-text">${formatDots(d.level, 5)}</span>
              </button>`;
            }).join("")}
          </div>` : ""}

        ${classic ? `
          <h3 style="font-size:0.88rem;color:var(--gold);margin-bottom:6px">Virtudes y ${escapeHtml(pathLabel)}</h3>
          <div class="mesa-sheet-cols" style="margin-bottom:10px">
            ${V20_VIRTUES.map((v) => `<div>${makeBtn(v, Number(traits.virtues[v] ?? 1))}</div>`).join("")}
          </div>` : ""}

        ${(traits.specialties.length || traits.advantages.length || traits.gear.length || traits.retainers.length) ? `
          <div class="divider"></div>
          <div class="mesa-sheet-cols" style="font-size:0.82rem">
            ${traits.specialties.length ? `<div><strong class="text-gold">Especialidades:</strong><div class="badges" style="margin-top:4px">${traits.specialties.map((s) => `<span class="badge">${s.skill ? `${escapeHtml(s.skill)}: ` : ""}${escapeHtml(s.name)}</span>`).join("")}</div></div>` : ""}
            ${traits.advantages.length ? `<div><strong class="text-gold">Ventajas / Defectos:</strong><ul style="margin:4px 0 0 16px;padding:0">${traits.advantages.map((a) => `<li><strong>${escapeHtml(a.name)}</strong> (${a.rating}/5) <span class="muted">${escapeHtml(a.kind)}</span></li>`).join("")}</ul></div>` : ""}
            ${(traits.gear.length || traits.retainers.length) ? `<div><strong class="text-gold">Equipo / Retenedores:</strong><ul style="margin:4px 0 0 16px;padding:0">${traits.gear.map((g) => `<li>${escapeHtml(g.name)} ${g.rating ? `<span class="mono text-gold">${escapeHtml(g.rating)}</span>` : ""}</li>`).join("")}${traits.retainers.map((r) => `<li>${escapeHtml(r.name)} (${escapeHtml(r.role || "Aliado")} ${r.rating || 1}/5)</li>`).join("")}</ul></div>` : ""}
          </div>` : ""}
      ` : ""}
    </section>`;
}

function renderTable(data) {
  lastData = data;
  if (data.server_now) {
    const srvMs = Date.parse(data.server_now);
    if (!Number.isNaN(srvMs)) serverClockSkewMs = srvMs - Date.now();
  }
  const { chronicle, characters, scenes, key_points, clocks, relationships, rolls, domains, map_pins, handouts, whispers, combat } = data;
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
          <span class="badge badge-gold mono">Vol ${Math.max(0, (c.willpower_max || 6) - (c.willpower_aggravated || 0) - (c.willpower_superficial || 0))}/${c.willpower_max || 6}</span>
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

  const combatHtml = combat && combat.active ? `
    <section class="card card-crimson mesa-span-2">
      <div class="card-header" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
        <h2>🗡 Combate en curso</h2>
        <span class="badge badge-gold mono">${ed === "V5" ? `Turno ${combat.round}` : `Asalto ${combat.round}`}</span>
      </div>
      <div class="mesa-combat-list">
        ${combat.entries.map((ent) => {
          const isMe = myChar && ent.character_id === myChar.id;
          const rCls = ent.role === "pc" ? "badge-gold" : ent.role === "antagonist" ? "badge-crimson" : "badge-violet";
          return `
            <div class="mesa-combat-row ${ent.is_current ? "is-current" : ""} ${ent.acted ? "acted" : ""}">
              <span class="mesa-combat-init mono">${ent.initiative}</span>
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <strong>${escapeHtml(ent.name)}</strong>
                  ${isMe ? `<span class="badge badge-emerald">Tú</span>` : ""}
                  <span class="badge ${rCls}">${roleLabel(ent.role)}</span>
                  ${ed !== "V5" && ent.celerity_actions > 0 ? `<span class="badge badge-amber">Cel. +${ent.celerity_actions}</span>` : ""}
                </div>
              </div>
              <div class="badges">
                ${ent.is_current ? `<span class="badge badge-crimson">▶ Turno actual</span>` : ""}
                ${ent.acted ? `<span class="badge">✓ Actuó</span>` : ""}
              </div>
            </div>`;
        }).join("")}
      </div>
    </section>` : "";

  const timerRem = computeMesaTimerRemaining(chronicle);
  const showTimer = Boolean(chronicle.timer_running) || timerRem > 0;
  const timerHtml = showTimer ? `
    <section class="mesa-timer-banner mesa-span-2 ${timerRem <= 30 ? "urgent" : ""}" id="mesa-timer-banner">
      <div>
        <div class="muted" style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em">
          ${chronicle.timer_running ? "Cuenta atrás en vivo" : "Cuenta atrás en pausa"}
        </div>
        <strong style="font-size:1.08rem">${escapeHtml(chronicle.timer_label || "Cuenta atrás")}</strong>
      </div>
      <div class="mesa-timer-clock" id="mesa-timer-clock">${fmtTimer(timerRem)}</div>
    </section>` : "";

  const cot = chronicle.coterie && typeof chronicle.coterie === "object" ? chronicle.coterie : {};
  const cotBgs = Array.isArray(cot.shared_backgrounds) ? cot.shared_backgrounds : [];
  const cotHtml = (cot.name || cot.coterie_type || cot.haven_name || cotBgs.length || cot.agreements) ? `
    <section class="card card-gold mesa-span-2">
      <h2 style="margin-bottom:8px">🏛 Coterie y Refugio</h2>
      <div class="badges" style="margin-bottom:6px">
        ${cot.name ? `<span class="badge badge-gold"><strong>${escapeHtml(cot.name)}</strong></span>` : ""}
        ${cot.coterie_type ? `<span class="badge">${escapeHtml(cot.coterie_type)}</span>` : ""}
        ${cot.haven_name ? `<span class="badge">🏠 ${escapeHtml(cot.haven_name)}${cot.haven_location ? ` (${escapeHtml(cot.haven_location)})` : ""}</span>` : ""}
        ${ed === "V5" ? `<span class="badge mono">Chasse ${cot.chasse || 0}</span><span class="badge mono">Lien ${cot.lien || 0}</span><span class="badge mono">Portillon ${cot.portillon || 0}</span>` : ""}
      </div>
      ${cotBgs.length ? `<div class="badges" style="margin-bottom:6px">${cotBgs.map((b) => `<span class="badge badge-emerald">${escapeHtml(b.name)} ${formatDots(b.rating, 5)}</span>`).join("")}</div>` : ""}
      ${cot.agreements ? `<div class="soft" style="font-size:0.84rem;white-space:pre-line">${escapeHtml(cot.agreements)}</div>` : ""}
    </section>` : "";

  const spot = chronicle.spotlight && chronicle.spotlight.active ? chronicle.spotlight : null;
  const spotlightHtml = spot ? `
    <section class="card mesa-spotlight mesa-span-2">
      ${spot.image_url ? `<img src="${escapeHtml(spot.image_url)}" alt="${escapeHtml(spot.title || "Proyección")}" class="mesa-spotlight-img ${spot.kind === "character" ? "is-portrait" : ""}" />` : ""}
      <div class="mesa-spotlight-body">
        <div class="badges" style="margin-bottom:4px">
          <span class="badge badge-crimson">${spot.kind === "character" ? "Hablando ahora" : "Escena proyectada"}</span>
          ${spot.subtitle ? `<span class="badge badge-gold">${escapeHtml(spot.subtitle)}</span>` : ""}
        </div>
        <h2>${escapeHtml(spot.title || "")}</h2>
        ${spot.caption ? `<p style="font-style:italic;font-family:var(--font-serif);margin-top:6px;white-space:pre-line">${escapeHtml(spot.caption)}</p>` : ""}
      </div>
    </section>` : "";

  const masqLabels = ["Tranquila", "Rumores", "Vigilancia", "Alerta", "Crisis", "Purga / Caza de Sangre"];
  const attLabels = { "-2": "Hostil", "-1": "Desconfiado", "0": "Neutral", "1": "Favorable", "2": "Aliado" };
  const attCls = (v) => (v >= 1 ? "badge-emerald" : v <= -1 ? "badge-crimson" : "");
  const masqLevel = Math.max(0, Math.min(5, Number(chronicle.masquerade_level ?? 1)));
  const pubFactions = Array.isArray(chronicle.factions) ? chronicle.factions : [];
  const factionsHtml = (pubFactions.length || masqLevel >= 2) ? `
    <section class="card mesa-span-2">
      <div class="card-header" style="margin-bottom:6px;flex-wrap:wrap;gap:6px">
        <h2 style="font-size:1rem">${ed === "VDA20" ? "Silencio de la Sangre" : "Presión de la Mascarada"}</h2>
        <span class="badge ${masqLevel >= 4 ? "badge-crimson" : masqLevel >= 2 ? "badge-amber" : "badge-emerald"} mono">Nivel ${masqLevel}/5 · ${escapeHtml(masqLabels[masqLevel] || "")}</span>
      </div>
      ${pubFactions.length ? `
        <div class="badges" style="gap:6px">
          ${pubFactions.map((f) => `<span class="badge ${attCls(Number(f.attitude) || 0)}">${escapeHtml(f.name)}: ${escapeHtml(attLabels[String(f.attitude ?? 0)] || "Neutral")}</span>`).join("")}
        </div>` : ""}
    </section>` : "";

  const pubRumors = Array.isArray(data.rumors) ? data.rumors : [];
  const rumorsHtml = pubRumors.length ? `
    <section class="card mesa-span-2">
      <h2 style="margin-bottom:8px">📰 Rumores y Noticias de la Ciudad</h2>
      <div class="grid-2" style="gap:10px">
        ${pubRumors.map((r) => `
          <div class="mesa-kp-item">
            <div class="badges" style="margin-bottom:3px">
              ${r.source_label ? `<span class="badge badge-gold">${escapeHtml(r.source_label)}</span>` : ""}
            </div>
            <strong>${escapeHtml(r.title)}</strong>
            ${r.content ? `<div class="soft" style="font-size:0.82rem;white-space:pre-line">${escapeHtml(r.content)}</div>` : ""}
          </div>`).join("")}
      </div>
    </section>` : "";

  const root = document.getElementById("mesa-root");
  const myTrackersHtml = myChar ? renderMyTrackersCard(myChar, ed) : "";
  const mySheetHtml = myChar ? renderMySheetCard(myChar, ed) : "";
  root.innerHTML = `
    ${spotlightHtml}
    ${timerHtml}
    ${combatHtml}
    ${myTrackersHtml}
    ${mySheetHtml}
    ${whispersHtml}
    ${handoutsHtml}
    ${rumorsHtml}
    ${factionsHtml}
    ${cotHtml}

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
            ${(lastData.map_zones || []).map((z) => `
              <div class="map-zone is-readonly" style="left:${z.x_pct}%;top:${z.y_pct}%;width:${(z.radius_pct || 12) * 2}%;aspect-ratio:1/1;--zone-color:${escapeHtml(z.color || "#e11d48")}" title="${escapeHtml(z.label)}${z.notes ? `: ${escapeHtml(z.notes)}` : ""}">
                <span class="map-zone-label">${escapeHtml(z.label)}</span>
              </div>`).join("")}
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

  // Botones táctiles de Sangre/Ansia, Voluntad y Heridas del PJ activo
  if (myChar) {
    const applyPatch = async (patch) => {
      if (!patch) return;
      try {
        await api.patchPublicTrackers(activeChronicleId, myChar.id, patch);
        await refresh();
      } catch (err) {
        alert(err.message);
      }
    };
    root.querySelectorAll("[data-mt-set-hunger]").forEach((dot) => {
      dot.addEventListener("click", () => applyPatch({ hunger: Number(dot.dataset.mtSetHunger) }));
    });
    root.querySelectorAll("[data-mt-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const patch = computeTrackerPatch(myChar, ed, btn.dataset.mtAction);
        applyPatch(patch);
      });
    });

    // Mi Hoja desplegable + combinador táctil
    root.querySelector("#ms-toggle-open")?.addEventListener("click", () => {
      mySheetOpen = !mySheetOpen;
      renderTable(lastData);
    });
    root.querySelector("#ms-toggle-skills")?.addEventListener("click", () => {
      showAllSkills = !showAllSkills;
      renderTable(lastData);
    });
    root.querySelectorAll("[data-ms-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.msPick;
        const val = Number(btn.dataset.msVal) || 0;
        const idx = sheetCombo.findIndex((x) => x.name === name);
        if (idx >= 0) sheetCombo.splice(idx, 1);
        else if (sheetCombo.length < 2) sheetCombo.push({ name, value: val });
        else sheetCombo[1] = { name, value: val };
        renderTable(lastData);
      });
    });
    root.querySelector("#ms-combo-clear")?.addEventListener("click", () => {
      sheetCombo = [];
      renderTable(lastData);
    });
    root.querySelector("#ms-combo-use")?.addEventListener("click", () => {
      const total = sheetCombo.reduce((acc, x) => acc + (Number(x.value) || 0), 0);
      const label = sheetCombo.map((x) => x.name).join(" + ");
      const lblEl = root.querySelector("#mr-label");
      const poolEl = root.querySelector("#mr-pool");
      if (lblEl) lblEl.value = label;
      if (poolEl) poolEl.value = String(Math.max(1, total));
      root.querySelector("#mesa-roll-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  if (showTimer && !mesaTimerInterval) {
    mesaTimerInterval = setInterval(updateMesaTimerDom, 1000);
  } else if (!showTimer && mesaTimerInterval) {
    clearInterval(mesaTimerInterval);
    mesaTimerInterval = null;
  }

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
  const mesaThemeSel = document.getElementById("mesa-theme-select");
  const initTheme = getSavedTheme();
  applyTheme(initTheme);
  if (mesaThemeSel) {
    mesaThemeSel.value = initTheme;
    mesaThemeSel.addEventListener("change", (e) => applyTheme(e.target.value));
  }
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

  const tvBtn = document.getElementById("mesa-toggle-tv");
  const setTvMode = (on) => {
    document.body.classList.toggle("mesa-tv-mode", on);
    if (tvBtn) tvBtn.textContent = on ? "✕ Salir TV" : "🖥 Modo TV";
    let exitBtn = document.getElementById("mesa-tv-exit-fab");
    if (on && !exitBtn) {
      exitBtn = document.createElement("button");
      exitBtn.id = "mesa-tv-exit-fab";
      exitBtn.type = "button";
      exitBtn.className = "btn btn-sm tv-exit-btn";
      exitBtn.textContent = "✕ Salir Modo TV (Esc)";
      exitBtn.addEventListener("click", () => setTvMode(false));
      document.body.appendChild(exitBtn);
    } else if (!on && exitBtn) {
      exitBtn.remove();
    }
  };
  tvBtn?.addEventListener("click", () => setTvMode(!document.body.classList.contains("mesa-tv-mode")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("mesa-tv-mode")) setTvMode(false);
  });

  await refresh();
  connectStream();
}

init();
