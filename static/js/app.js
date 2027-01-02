// Orquestador principal de la SPA Noctis Codex

import { api } from "./api.js";
import { state, getEdition, getCharacters, getScenes, getKeyPoints, getLocations } from "./state.js";
import {
  escapeHtml,
  editionLabel,
  editionBadgeClass,
  parseTimeToMinutes,
  formatMinutesToTime,
  minutesUntilDawn,
  TWILIGHT_LABELS,
  MONTHS_ES,
  formatSpanishDate,
  formatDurationMinutes,
  getSavedTheme,
  applyTheme,
} from "./utils.js";
import { openGeneratorModal } from "./generators.js";
import { openHuntingModal } from "./hunting.js";
import { openBeastCheckModal } from "./beast_checks.js";
import { openSurvivalModal } from "./survival_guide.js";
import { openTagExplorerModal } from "./tags.js";
import { openItemsModal, openTrashModal, openChronicleStatsModal } from "./trash_stats.js";
import { renderRumorsDowntimeView } from "./views/rumors_downtime.js";
import { openCommandPalette, closeCommandPalette, isCommandPaletteOpen } from "./command_palette.js";
import { renderLiveSceneView, setLiveSceneId } from "./views/live_scene.js";
import { openKeyPointModal } from "./views/keypoints.js";
import { openCharacterModal } from "./views/characters.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderCharactersView } from "./views/characters.js";
import { renderScenesView } from "./views/scenes.js";
import { renderSceneMapView } from "./views/scene_map.js";
import { renderKeyPointsView } from "./views/keypoints.js";
import { renderRelationsView } from "./views/relations.js";
import { renderDiceView, renderDiceDrawer } from "./views/dice.js";
import { renderReferenceView } from "./views/reference.js";
import { renderCombatView } from "./views/combat.js";
import { renderSessionsView } from "./views/sessions.js";
import { renderDomainsView } from "./views/domains.js";
import { renderLocationsView, openLocationDetailModal } from "./views/locations.js";
import { renderCodexView, openQuickWhisperModal } from "./views/codex.js";
import { renderTimelineView } from "./views/timeline.js";
import { toggleAudioBar } from "./audio_bar.js";

// ---------------------------------------------------------------------------
// Toasts y modales
// ---------------------------------------------------------------------------

export function showToast(message, type = "info") {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

let modalDirty = false;
let modalBackdropMouseDown = false;

export function setModalDirty(flag) {
  modalDirty = Boolean(flag);
}

export function openModal(title, htmlContent, { onMount } = {}) {
  const backdrop = document.getElementById("modal-backdrop");
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  modalDirty = false;
  titleEl.textContent = title;
  bodyEl.innerHTML = htmlContent;
  backdrop.classList.remove("hidden");
  if (typeof onMount === "function") onMount(bodyEl);
}

export function closeModal() {
  modalDirty = false;
  document.getElementById("modal-backdrop").classList.add("hidden");
  document.getElementById("modal-card").classList.remove("modal-wide");
  document.getElementById("modal-body").innerHTML = "";
}

export function requestCloseModal() {
  const backdrop = document.getElementById("modal-backdrop");
  if (!backdrop || backdrop.classList.contains("hidden")) return;
  if (modalDirty) {
    if (!confirm("Tienes cambios sin guardar. ¿Seguro que quieres salir y perder los cambios?")) {
      return;
    }
  }
  closeModal();
}

// ---------------------------------------------------------------------------
// Control de cajón de dados y navegación
// ---------------------------------------------------------------------------

export function openDiceDrawer(prefill = null) {
  if (prefill) {
    Object.assign(state.diceDraft, prefill);
    if (!prefill.mode) {
      state.diceDraft.mode = getEdition() === "V5" ? "v5_pool" : "v20_pool";
    }
  }
  state.diceDrawerOpen = true;
  document.getElementById("dice-drawer").classList.add("open");
  document.getElementById("drawer-backdrop").classList.remove("hidden");
  refreshDiceDrawer();
}

export function closeDiceDrawer() {
  state.diceDrawerOpen = false;
  document.getElementById("dice-drawer").classList.remove("open");
  document.getElementById("drawer-backdrop").classList.add("hidden");
}

export function refreshDiceDrawer() {
  const sub = document.getElementById("drawer-edition-sub");
  if (sub) sub.textContent = `Reglas ${editionLabel(getEdition())}`;
  const body = document.getElementById("dice-drawer-body");
  if (body && state.diceDrawerOpen) {
    renderDiceDrawer(body, ctx);
  }
}

export function navigate(view) {
  state.activeView = view === "sessions" ? "scenes" : view;
  document.querySelectorAll("#main-nav .nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === state.activeView);
  });
  document.getElementById("sidebar").classList.remove("open");
  renderActiveView();
}

// ---------------------------------------------------------------------------
// Carga de datos y actualización
// ---------------------------------------------------------------------------

export async function loadChronicles(preferredId = null) {
  const res = await api.listChronicles();
  state.chronicles = res.chronicles || [];
  renderChronicleSelector();

  if (state.chronicles.length === 0) {
    state.activeChronicleId = null;
    state.overview = null;
    renderActiveView();
    return;
  }

  const storedId = Number(localStorage.getItem("vtm_active_chronicle_id") || 0);
  const candidate = preferredId || state.activeChronicleId || storedId;
  const exists = state.chronicles.find((c) => c.id === candidate);
  const targetId = exists ? exists.id : state.chronicles[0].id;
  await selectChronicle(targetId);
}

let narratorEvtSource = null;

function connectNarratorStream(chronicleId) {
  if (narratorEvtSource) {
    narratorEvtSource.close();
    narratorEvtSource = null;
  }
  if (!chronicleId || typeof EventSource === "undefined") return;
  narratorEvtSource = new EventSource(`/api/public/chronicles/${chronicleId}/stream`);
  narratorEvtSource.addEventListener("update", async () => {
    if (state.activeChronicleId !== Number(chronicleId)) return;
    try {
      await reloadOverview();
      const modalOpen = !document.getElementById("modal-backdrop")?.classList.contains("hidden");
      if (!modalOpen) renderActiveView();
      if (state.diceDrawerOpen) refreshDiceDrawer();
    } catch {
      // Ignorar fallos transitorios durante reconexión
    }
  });
}

export async function selectChronicle(chronicleId) {
  state.activeChronicleId = Number(chronicleId);
  localStorage.setItem("vtm_active_chronicle_id", String(state.activeChronicleId));
  await reloadOverview();
  const edition = getEdition();
  state.diceDraft.mode = edition === "V5" ? "v5_pool" : "v20_pool";
  state.diceDraft.difficulty = edition === "V5" ? 3 : 6;
  state.selectedRollId = null;
  state.selectedNormalIndices = [];
  const drawerSub = document.getElementById("drawer-edition-sub");
  if (drawerSub) drawerSub.textContent = `Reglas ${editionLabel(edition)}`;
  renderChronicleSelector();
  renderActiveView();
  if (state.diceDrawerOpen) refreshDiceDrawer();
  syncScratchpadFromState();
  updateTimerButton();
  updateSpotlightPill();
  connectNarratorStream(state.activeChronicleId);
}

export async function reloadOverview() {
  if (!state.activeChronicleId) return;
  state.overview = await api.getOverview(state.activeChronicleId);
  updateBadges();
}

function renderChronicleSelector() {
  const sel = document.getElementById("chronicle-select");
  const badge = document.getElementById("edition-badge");
  if (!state.chronicles.length) {
    sel.innerHTML = `<option value="">Sin crónicas</option>`;
    badge.textContent = "—";
    badge.className = "edition-badge";
    return;
  }
  sel.innerHTML = state.chronicles
    .map(
      (c) =>
        `<option value="${c.id}" ${c.id === state.activeChronicleId ? "selected" : ""}>${escapeHtml(c.title)} (${c.edition})</option>`,
    )
    .join("");
  const ed = getEdition();
  badge.textContent = ed === "VDA20" ? "VDA20" : ed;
  badge.title = editionLabel(ed);
  badge.className = `edition-badge ${editionBadgeClass(ed)}`;
}

function updateBadges() {
  const chars = getCharacters();
  const pcs = chars.filter((c) => c.role === "pc").length;
  const npcs = chars.filter((c) => c.role !== "pc").length;
  const scenes = getScenes().length;
  const kps = getKeyPoints().length;
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(v);
  };
  set("badge-pcs", pcs);
  set("badge-npcs", npcs);
  set("badge-scenes", scenes);
  set("badge-kp", kps);
  set("badge-locations", getLocations().length);
  set("badge-sessions", (state.overview?.sessions || []).filter((s) => !state.hideSecrets || !s.is_secret).length);
  const trashBtn = document.getElementById("btn-open-trash");
  if (trashBtn) {
    const tc = Number(state.overview?.trash_count || 0);
    trashBtn.textContent = `🗑 Papelera / Restaurar${tc > 0 ? ` (${tc})` : ""}`;
  }
  renderNightClockPill();
}

function renderNightClockPill() {
  const pill = document.getElementById("btn-night-clock");
  const txt = document.getElementById("night-clock-text");
  const ch = state.overview?.chronicle;
  if (!pill || !txt || !ch) return;
  const nCount = ch.night_count || 1;
  const nTime = ch.night_time || "22:00";
  const dTime = ch.dawn_time || "06:00";
  const dateShort = ch.in_game_date ? formatSpanishDate(ch.in_game_date, { short: true }) : "";
  const loc = ch.location_name || "Madrid";
  const twLabel = TWILIGHT_LABELS[ch.twilight_type || "civil"] || "Civil (−6°)";
  const left = minutesUntilDawn(nTime, dTime);
  const warn = left >= 0 && left <= 60;
  const past = left < 0;
  txt.textContent = `Noche ${nCount}${dateShort ? ` · ${dateShort}` : ""} · ${nTime}${warn ? ` · ☀ ${left}m` : past ? " · ¡ALBA!" : ""}`;
  pill.title = `${loc} · ${twLabel} · Alba: ${dTime} (clic para configurar)`;
  pill.classList.toggle("dawn-warning", warn || past);
}

function vampireNightOffset(hhmm) {
  const mins = parseTimeToMinutes(hhmm || "22:00");
  return mins < 720 ? mins + 1440 : mins;
}

async function checkNightAlerts(chronicle) {
  if (!chronicle || !Array.isArray(state.overview?.night_alerts)) return;
  const curOffset = vampireNightOffset(chronicle.night_time || "22:00");
  const curNight = Number(chronicle.night_count || 1);
  let fired = 0;
  for (const al of state.overview.night_alerts) {
    if (!al.is_active || al.triggered) continue;
    const nightMatch = !al.target_night || Number(al.target_night) === curNight;
    if (!nightMatch) continue;
    const targetOffset = vampireNightOffset(al.target_time || "02:00");
    if (curOffset >= targetOffset) {
      try {
        await api.updateAlert(al.id, { triggered: true });
        al.triggered = true;
        fired += 1;
        showToast(`⏰ Alerta (${al.target_time}): ${al.title}${al.notes ? ` — ${al.notes}` : ""}`, "info");
      } catch {
        // continuar con el resto
      }
    }
  }
  if (fired > 0) await reloadOverview();
}

async function openNightClockModal() {
  const ch = state.overview?.chronicle;
  if (!ch) return;
  const edition = getEdition();

  let presets = [];
  let astro = null;
  const parseDateParts = (iso) => {
    const m = String(iso || "2026-11-14").match(/^(\d{1,4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return { year: 2026, month: 11, day: 14 };
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  };
  const buildIsoDate = (y, m, d) => {
    const yy = Math.max(1, Math.min(9999, Number(y) || 2026));
    const mm = Math.max(1, Math.min(12, Number(m) || 1));
    const maxDay = new Date(Date.UTC(2000, mm, 0)).getUTCDate();
    const dd = Math.max(1, Math.min(maxDay === 29 && mm === 2 && !((yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0) ? 28 : maxDay, Number(d) || 1));
    return `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  };

  let draft = {
    location_name: ch.location_name || "Madrid",
    latitude: ch.latitude ?? 40.4168,
    longitude: ch.longitude ?? -3.7038,
    tz_offset: ch.tz_offset ?? 1.0,
    in_game_date: ch.in_game_date || "2026-11-14",
    twilight_type: ch.twilight_type || "civil",
    night_count: ch.night_count || 1,
    night_time: ch.night_time || "22:00",
    dawn_time: ch.dawn_time || "06:00",
  };

  const fetchAstro = async () => {
    try {
      const res = await api.getAstronomy({
        date: draft.in_game_date,
        lat: draft.latitude,
        lon: draft.longitude,
        tz: draft.tz_offset,
        twilight: draft.twilight_type,
      });
      astro = res.astronomy;
      if (Array.isArray(res.presets) && res.presets.length) presets = res.presets;
      return astro;
    } catch (err) {
      showToast(err.message, "error");
      return null;
    }
  };

  const saveClock = async (patch) => {
    try {
      const updated = await api.patchChronicleClock(ch.id, patch);
      if (updated.astronomy) astro = updated.astronomy;
      state.overview.chronicle = { ...state.overview.chronicle, ...updated };
      delete state.overview.chronicle.astronomy;
      draft = {
        location_name: state.overview.chronicle.location_name || "Madrid",
        latitude: state.overview.chronicle.latitude ?? 40.4168,
        longitude: state.overview.chronicle.longitude ?? -3.7038,
        tz_offset: state.overview.chronicle.tz_offset ?? 1.0,
        in_game_date: state.overview.chronicle.in_game_date || "2026-11-14",
        twilight_type: state.overview.chronicle.twilight_type || "civil",
        night_count: state.overview.chronicle.night_count || 1,
        night_time: state.overview.chronicle.night_time || "22:00",
        dawn_time: state.overview.chronicle.dawn_time || "06:00",
      };
      renderNightClockPill();
      modalDirty = false;
      await checkNightAlerts(state.overview.chronicle);
      return updated;
    } catch (err) {
      showToast(err.message, "error");
      return null;
    }
  };

  const renderTableHtml = () => {
    if (!astro || !astro.bands) return `<div class="muted" style="font-size:0.82rem">Calculando efemérides solares…</div>`;
    const order = ["solar", "civil", "nautical", "astronomical"];
    return `
      ${astro.warning ? `<div class="outcome-banner bestial_failure" style="margin-bottom:8px;font-size:0.82rem">⚠ ${escapeHtml(astro.warning)} (Se usa respaldo ${escapeHtml(TWILIGHT_LABELS[astro.fallback_type] || astro.fallback_type)} para el reloj activo).</div>` : ""}
      <table class="astro-table">
        <thead>
          <tr>
            <th>Tipo de oscuridad</th>
            <th>Ángulo</th>
            <th>Anochecer (${escapeHtml(formatSpanishDate(astro.date, { short: true }))})</th>
            <th>Amanecer (${escapeHtml(formatSpanishDate(astro.next_date, { short: true }))})</th>
            <th>Duración</th>
          </tr>
        </thead>
        <tbody>
          ${order.map((k) => {
            const b = astro.bands[k];
            const active = k === draft.twilight_type;
            return `
              <tr class="${active ? "astro-active" : ""}" data-pick-tw="${k}" title="${escapeHtml(b.description || "")}">
                <td><strong>${escapeHtml(b.label)}</strong>${active ? ` <span class="badge badge-gold" style="font-size:0.65rem">Activo</span>` : ""}</td>
                <td class="mono muted">${b.angle.toFixed(1)}°</td>
                <td class="mono">${b.dusk ? escapeHtml(b.dusk) : `<span class="muted">Noche blanca</span>`}</td>
                <td class="mono">${b.dawn ? escapeHtml(b.dawn) : `<span class="muted">Noche blanca</span>`}</td>
                <td class="mono">${b.night_duration_minutes !== null ? formatDurationMinutes(b.night_duration_minutes) : "—"}</td>
              </tr>`;
          }).join("")}
        </tbody>
      </table>`;
  };

  const renderBody = (root) => {
    const dp = parseDateParts(draft.in_game_date);
    const left = minutesUntilDawn(draft.night_time || "22:00", draft.dawn_time || "06:00");
    const statusText = left < 0
      ? "⚠ ¡Ha amanecido! Busca refugio de inmediato."
      : left <= 60
        ? `⚠ Faltan ${left} min para el alba (${draft.dawn_time}).`
        : `Faltan ${Math.floor(left / 60)}h ${left % 60}m para el alba (${draft.dawn_time}).`;

    const presetOptions = presets.map((p) => {
      const selected = p.name.toLowerCase() === String(draft.location_name || "").toLowerCase();
      return `<option value="${escapeHtml(p.id)}" ${selected ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.country)})</option>`;
    }).join("");

    root.innerHTML = `
      <div class="outcome-banner ${left <= 60 ? "bestial_failure" : "success"}" style="text-align:center;margin-bottom:12px">
        <div class="mono" style="font-size:1.55rem;font-weight:700">
          Noche ${draft.night_count} — ${escapeHtml(draft.night_time)}
        </div>
        <div style="font-size:0.86rem;color:var(--gold);margin-top:2px">
          ${escapeHtml(draft.location_name)} · ${escapeHtml(formatSpanishDate(draft.in_game_date))} · ${escapeHtml(TWILIGHT_LABELS[draft.twilight_type] || "Civil (−6°)")}
        </div>
        <div style="font-size:0.82rem;margin-top:3px">${escapeHtml(statusText)}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:14px">
        <button type="button" class="btn btn-sm" data-add-min="15">+15 min</button>
        <button type="button" class="btn btn-sm" data-add-min="30">+30 min</button>
        <button type="button" class="btn btn-sm btn-gold" data-add-min="60">+1 hora</button>
        <button type="button" class="btn btn-sm btn-gold" data-add-min="120">+2 horas</button>
        <button type="button" class="btn btn-sm" id="nc-goto-dusk" title="Situar la hora en el anochecer real de hoy">🌆 Ir al anochecer</button>
        <button type="button" class="btn btn-sm btn-crimson" id="nc-next-night">☽ Siguiente noche</button>
      </div>

      <div class="sheet-section" style="margin-bottom:12px">
        <div class="sheet-section-header">
          <h3>Localidad, Fecha y Tipo de Crepúsculo</h3>
          <span class="muted" style="font-size:0.74rem">Pulsa una fila de la tabla para cambiar el tipo de alba/ocaso</span>
        </div>
        <div class="form-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:10px">
          <div class="field" style="grid-column:span 2">
            <label for="nc-preset">Ciudad predefinida</label>
            <select id="nc-preset">
              <option value="">Personalizada…</option>
              ${presetOptions}
            </select>
          </div>
          <div class="field" style="grid-column:span 2">
            <label for="nc-loc">Nombre de localidad</label>
            <input id="nc-loc" value="${escapeHtml(draft.location_name)}" placeholder="Ej: Madrid, Toledo, Praga…" />
          </div>
          <div class="field">
            <label for="nc-lat">Latitud (°)</label>
            <input id="nc-lat" type="number" step="0.0001" min="-90" max="90" value="${draft.latitude}" />
          </div>
          <div class="field">
            <label for="nc-lon">Longitud (°)</label>
            <input id="nc-lon" type="number" step="0.0001" min="-180" max="180" value="${draft.longitude}" />
          </div>
          <div class="field">
            <label for="nc-tz">UTC (h)</label>
            <input id="nc-tz" type="number" step="0.5" min="-12" max="14" value="${draft.tz_offset}" />
          </div>
          <div class="field">
            <label for="nc-tw">Tipo de oscuridad</label>
            <select id="nc-tw">
              <option value="solar" ${draft.twilight_type === "solar" ? "selected" : ""}>Solar (−0,8°)</option>
              <option value="civil" ${draft.twilight_type === "civil" ? "selected" : ""}>Civil (−6°)</option>
              <option value="nautical" ${draft.twilight_type === "nautical" ? "selected" : ""}>Náutico (−12°)</option>
              <option value="astronomical" ${draft.twilight_type === "astronomical" ? "selected" : ""}>Astronómico (−18°)</option>
            </select>
          </div>
          <div class="field">
            <label for="nc-day">Día</label>
            <input id="nc-day" type="number" min="1" max="31" value="${dp.day}" />
          </div>
          <div class="field" style="grid-column:span 2">
            <label for="nc-month">Mes</label>
            <select id="nc-month">
              ${MONTHS_ES.map((name, i) => `<option value="${i + 1}" ${dp.month === i + 1 ? "selected" : ""}>${name}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="nc-year">Año (1–9999)</label>
            <input id="nc-year" type="number" min="1" max="9999" value="${dp.year}" />
          </div>
        </div>
        <div id="nc-astro-table-wrap">${renderTableHtml()}</div>
      </div>

      <form id="nc-form" class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="field">
          <label>Noche #</label>
          <input id="nc-count" type="number" min="1" value="${draft.night_count}" />
        </div>
        <div class="field">
          <label>Hora actual</label>
          <input id="nc-time" type="time" value="${escapeHtml(draft.night_time)}" />
        </div>
        <div class="field">
          <label>Hora del alba (calculada o manual)</label>
          <input id="nc-dawn" type="time" value="${escapeHtml(draft.dawn_time)}" />
        </div>
        <div class="form-footer form-full" style="justify-content:space-between;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-ghost" id="nc-wakeup-roll">
            ${edition === "V5" ? "⚄ Despertar (Enardecimiento)" : "ℹ Despertar (−1 Sangre)"}
          </button>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="nc-recalc">↻ Recalcular tabla</button>
            <button type="submit" class="btn btn-sm btn-crimson">Guardar configuración</button>
          </div>
        </div>
      </form>

      <div class="sheet-section" style="margin-top:14px">
        <div class="sheet-section-header">
          <h3>⏰ Alertas programadas del Narrador</h3>
          <span class="muted" style="font-size:0.74rem">Privadas ST · avisan al alcanzar la hora</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px">
          ${(state.overview?.night_alerts || []).map((al) => `
            <div class="hist-link-row" style="align-items:center;opacity:${al.is_active ? "1" : "0.55"}">
              <div style="min-width:0;flex:1">
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                  <span class="badge mono">${escapeHtml(al.target_time)}</span>
                  <span class="badge">${al.target_night > 0 ? `Noche ${al.target_night}` : "Todas"}</span>
                  <span class="badge badge-gold">${escapeHtml(al.category)}</span>
                  ${al.triggered ? `<span class="badge badge-emerald">Disparada</span>` : ""}
                  <strong>${escapeHtml(al.title)}</strong>
                </div>
                ${al.notes ? `<div class="muted" style="font-size:0.76rem;margin-top:2px">${escapeHtml(al.notes)}</div>` : ""}
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0">
                ${al.triggered ? `<button type="button" class="btn btn-xs btn-ghost" data-al-reset="${al.id}" title="Rearmar alerta">↺</button>` : ""}
                <button type="button" class="btn btn-xs btn-ghost" data-al-toggle="${al.id}" title="${al.is_active ? "Silenciar" : "Activar"}">${al.is_active ? "🔔" : "🔕"}</button>
                <button type="button" class="btn btn-xs btn-danger" data-al-del="${al.id}" title="Eliminar">×</button>
              </div>
            </div>`).join("") || `<div class="muted" style="font-size:0.8rem">No hay alertas programadas. Añade una debajo (ej: emboscada a las 02:30).</div>`}
        </div>
        <form id="nc-alert-form" style="display:grid;grid-template-columns:1.5fr 95px 85px 110px auto;gap:6px;align-items:end">
          <div class="field" style="margin:0"><label style="font-size:0.74rem">Evento</label><input id="al-title" placeholder="Ej: Emboscada SI…" required /></div>
          <div class="field" style="margin:0"><label style="font-size:0.74rem">Hora</label><input id="al-time" type="time" value="02:00" required /></div>
          <div class="field" style="margin:0"><label style="font-size:0.74rem">Noche (0=∞)</label><input id="al-night" type="number" min="0" value="0" /></div>
          <div class="field" style="margin:0"><label style="font-size:0.74rem">Tipo</label><select id="al-cat"><option>Evento</option><option>Amenaza</option><option>Cita</option><option>Alba</option><option>Pista</option></select></div>
          <button type="submit" class="btn btn-sm btn-gold">+ Alerta</button>
        </form>
      </div>`;

    const syncDraftFromForm = () => {
      draft.location_name = root.querySelector("#nc-loc").value.trim() || "Madrid";
      draft.latitude = Number(root.querySelector("#nc-lat").value);
      draft.longitude = Number(root.querySelector("#nc-lon").value);
      draft.tz_offset = Number(root.querySelector("#nc-tz").value);
      draft.twilight_type = root.querySelector("#nc-tw").value;
      draft.in_game_date = buildIsoDate(
        root.querySelector("#nc-year").value,
        root.querySelector("#nc-month").value,
        root.querySelector("#nc-day").value,
      );
      draft.night_count = Math.max(1, Number(root.querySelector("#nc-count").value) || 1);
      draft.night_time = root.querySelector("#nc-time").value || "22:00";
      draft.dawn_time = root.querySelector("#nc-dawn").value || "06:00";
    };

    const previewAstro = async ({ syncDawn = false } = {}) => {
      syncDraftFromForm();
      const res = await fetchAstro();
      if (res && syncDawn) {
        draft.dawn_time = res.effective_dawn;
      }
      renderBody(root);
    };

    root.querySelector("#nc-preset")?.addEventListener("change", async (e) => {
      const p = presets.find((x) => x.id === e.target.value);
      if (!p) return;
      draft.location_name = p.name;
      draft.latitude = p.lat;
      draft.longitude = p.lon;
      draft.tz_offset = p.tz_offset;
      const res = await fetchAstro();
      if (res) draft.dawn_time = res.effective_dawn;
      renderBody(root);
    });

    ["#nc-lat", "#nc-lon", "#nc-tz", "#nc-day", "#nc-month", "#nc-year", "#nc-tw"].forEach((sel) => {
      root.querySelector(sel)?.addEventListener("change", () => previewAstro({ syncDawn: true }));
    });
    root.querySelector("#nc-recalc")?.addEventListener("click", () => previewAstro({ syncDawn: true }));

    root.querySelectorAll("[data-pick-tw]").forEach((row) => {
      row.addEventListener("click", () => {
        syncDraftFromForm();
        draft.twilight_type = row.dataset.pickTw;
        if (astro) {
          const band = astro.bands[draft.twilight_type];
          draft.dawn_time = band?.dawn || astro.effective_dawn;
        }
        renderBody(root);
      });
    });

    root.querySelectorAll("[data-add-min]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        syncDraftFromForm();
        const mins = Number(btn.dataset.addMin);
        const curMin = parseTimeToMinutes(draft.night_time || "22:00");
        const nextTime = formatMinutesToTime(curMin + mins);
        await saveClock({ night_time: nextTime });
        renderBody(root);
      });
    });

    root.querySelector("#nc-goto-dusk")?.addEventListener("click", async () => {
      syncDraftFromForm();
      const res = await fetchAstro();
      if (!res) return;
      await saveClock({
        location_name: draft.location_name,
        latitude: draft.latitude,
        longitude: draft.longitude,
        tz_offset: draft.tz_offset,
        in_game_date: draft.in_game_date,
        twilight_type: draft.twilight_type,
        night_time: res.effective_dusk,
        dawn_time: res.effective_dawn,
      });
      showToast(`Hora situada al anochecer (${res.effective_dusk}).`, "success");
      renderBody(root);
    });

    root.querySelector("#nc-next-night")?.addEventListener("click", async () => {
      syncDraftFromForm();
      await saveClock({
        location_name: draft.location_name,
        latitude: draft.latitude,
        longitude: draft.longitude,
        tz_offset: draft.tz_offset,
        in_game_date: draft.in_game_date,
        twilight_type: draft.twilight_type,
        advance_night: true,
      });
      showToast("Comienza una nueva noche con horarios astronómicos actualizados.", "success");
      renderBody(root);
    });

    root.querySelector("#nc-wakeup-roll")?.addEventListener("click", () => {
      closeModal();
      if (edition === "V5") {
        openDiceDrawer({ mode: "v5_rouse", label: "Despertar nocturno" });
      } else {
        showToast("Recuerda restar 1 punto de Sangre a cada vampiro al despertar.", "info");
      }
    });

    root.querySelector("#nc-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      syncDraftFromForm();
      const updated = await saveClock({
        location_name: draft.location_name,
        latitude: draft.latitude,
        longitude: draft.longitude,
        tz_offset: draft.tz_offset,
        in_game_date: draft.in_game_date,
        twilight_type: draft.twilight_type,
        night_count: draft.night_count,
        night_time: draft.night_time,
        dawn_time: draft.dawn_time,
      });
      if (updated) {
        showToast("Reloj astronómico guardado.", "success");
        renderBody(root);
      }
    });

    root.querySelector("#nc-alert-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = root.querySelector("#al-title").value.trim();
      if (!title) return;
      try {
        await api.createAlert(ch.id, {
          title,
          target_time: root.querySelector("#al-time").value || "02:00",
          target_night: Number(root.querySelector("#al-night").value) || 0,
          category: root.querySelector("#al-cat").value,
        });
        await reloadOverview();
        showToast("Alerta programada.", "success");
        renderBody(root);
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    root.querySelectorAll("[data-al-reset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api.updateAlert(Number(btn.dataset.alReset), { triggered: false });
          await reloadOverview();
          renderBody(root);
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
    root.querySelectorAll("[data-al-toggle]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const al = (state.overview?.night_alerts || []).find((x) => x.id === Number(btn.dataset.alToggle));
        if (!al) return;
        try {
          await api.updateAlert(al.id, { is_active: !al.is_active });
          await reloadOverview();
          renderBody(root);
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
    root.querySelectorAll("[data-al-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api.deleteAlert(Number(btn.dataset.alDel));
          await reloadOverview();
          renderBody(root);
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  };

  openModal("Reloj Astronómico de la Noche y Alba", `<div class="loading-state">Calculando efemérides…</div>`, {
    onMount: async (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      await fetchAstro();
      renderBody(root);
    },
  });
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback abajo
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function openMobileQrModal() {
  const cid = state.activeChronicleId;
  const chronTitle = state.overview?.chronicle?.title || "";

  openModal("Conectar Móvil a /mesa (Código QR)", `<div class="loading-state">Generando código QR local…</div>`, {
    onMount: async (root) => {
      let info = null;
      try {
        info = await api.getNetworkInfo(cid || "");
      } catch (err) {
        root.innerHTML = `<div class="empty-state"><h3>No se pudo obtener la información de red</h3><p>${escapeHtml(err.message)}</p></div>`;
        return;
      }

      const baseOrigin = info.lan_ip
        ? `http://${info.lan_ip}:${info.port}`
        : `http://127.0.0.1:${info.port}`;

      const bannerHtml = info.lan_accessible
        ? `<div class="outcome-banner success" style="margin-bottom:14px;font-size:0.84rem">
             ✓ <strong>Servidor accesible en red local</strong> (escuchando en <span class="mono">${escapeHtml(info.listening_host)}:${info.port}</span>).
             Conecta el móvil a la misma Wi-Fi y escanea el código para abrir <strong>/mesa</strong>.
           </div>`
        : `<div class="outcome-banner bestial_failure" style="margin-bottom:14px;font-size:0.84rem">
             ⚠ <strong>Ahora mismo el servidor solo escucha en este PC (<span class="mono">127.0.0.1</span>).</strong><br />
             Para que los móviles entren por Wi-Fi, cierra esta ventana y arranca la app con <strong><span class="mono">iniciar_red.bat</span></strong> (Windows) o <strong><span class="mono">./iniciar_red.sh</span></strong> (Linux).
           </div>`;

      root.innerHTML = `
        ${bannerHtml}
        <div class="qr-modal-layout">
          <div class="qr-stage" id="qr-stage">${info.qr_svg}</div>
          <div class="qr-details">
            <p class="soft" style="font-size:0.85rem;margin-bottom:10px">
              Los jugadores entran en modo <strong>solo lectura + tiradas de dados + susurros privados</strong>, sin ver tus notas secretas.
            </p>
            ${cid ? `
              <label class="checkbox-row" style="margin-bottom:10px">
                <input type="checkbox" id="qr-link-chronicle" checked />
                <span>Vincular directamente a <strong>${escapeHtml(chronTitle || `Crónica #${cid}`)}</strong></span>
              </label>` : ""}
            <div class="field" style="margin-bottom:10px">
              <label for="qr-url-input">URL para el móvil (puedes cambiarla por Tailscale o túnel HTTPS)</label>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <input id="qr-url-input" class="mono" style="flex:1;min-width:210px" value="${escapeHtml(info.mesa_url)}" />
                <button type="button" class="btn btn-sm btn-gold" id="qr-update-btn">↻ Actualizar QR</button>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
              <button type="button" class="btn btn-sm btn-crimson" id="qr-copy-btn">📋 Copiar enlace</button>
              <button type="button" class="btn btn-sm" id="qr-open-btn">🖥 Abrir /mesa</button>
            </div>
            <p class="muted" style="font-size:0.75rem;margin-top:12px">
              Panel del Narrador en este PC: <span class="mono">${escapeHtml(info.local_url)}</span>
              ${info.lan_ip ? ` · IP local detectada: <span class="mono">${escapeHtml(info.lan_ip)}</span>` : ""}
            </p>
          </div>
        </div>`;

      const stage = root.querySelector("#qr-stage");
      const urlInput = root.querySelector("#qr-url-input");
      const chronCheck = root.querySelector("#qr-link-chronicle");

      const updateQr = (newUrl) => {
        const clean = String(newUrl || "").trim();
        if (!clean) {
          showToast("Introduce una URL válida para generar el QR.", "error");
          return;
        }
        stage.innerHTML = `<img src="${escapeHtml(api.qrSvgUrl(clean))}" alt="Código QR para ${escapeHtml(clean)}" />`;
      };

      chronCheck?.addEventListener("change", () => {
        const nextUrl = chronCheck.checked && cid ? `${baseOrigin}/mesa?chronicle=${cid}` : `${baseOrigin}/mesa`;
        urlInput.value = nextUrl;
        updateQr(nextUrl);
      });

      root.querySelector("#qr-update-btn")?.addEventListener("click", () => updateQr(urlInput.value));
      urlInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          updateQr(urlInput.value);
        }
      });

      root.querySelector("#qr-copy-btn")?.addEventListener("click", async () => {
        const ok = await copyTextSafe(urlInput.value.trim());
        showToast(ok ? "Enlace copiado al portapapeles." : "No se pudo copiar automáticamente; selecciona el enlace manual.", ok ? "success" : "info");
      });

      root.querySelector("#qr-open-btn")?.addEventListener("click", () => {
        window.open(urlInput.value.trim() || "/mesa", "_blank");
      });
    },
  });
}

function openBackupsModal() {
  const formatSize = (bytes) => {
    const kb = (Number(bytes) || 0) / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  };
  const formatDate = (iso) => {
    try {
      return new Date(iso).toLocaleString("es-ES");
    } catch {
      return String(iso || "");
    }
  };

  const renderList = async (root) => {
    root.innerHTML = `<div class="loading-state">Cargando copias de seguridad…</div>`;
    let backups = [];
    try {
      const res = await api.listBackups();
      backups = res.backups || [];
    } catch (err) {
      root.innerHTML = `<div class="empty-state"><h3>Error al listar respaldos</h3><p>${escapeHtml(err.message)}</p></div>`;
      return;
    }

    const rowsHtml = backups.length
      ? backups.map((b) => `
          <div class="backup-row">
            <div style="min-width:0">
              <div class="mono" style="font-size:0.84rem;font-weight:600;word-break:break-all">${escapeHtml(b.filename)}</div>
              <div class="muted" style="font-size:0.75rem">${escapeHtml(formatDate(b.modified_at))} · ${formatSize(b.size_bytes)}</div>
            </div>
            <button type="button" class="btn btn-xs btn-gold" data-restore-backup="${escapeHtml(b.filename)}">↺ Restaurar</button>
          </div>`).join("")
      : `<div class="muted" style="font-size:0.84rem;padding:12px 0">Todavía no hay copias en <span class="mono">data/backups/</span>.</div>`;

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <p class="soft" style="font-size:0.84rem;margin:0">
          Antes de restaurar, Noctis Codex guarda automáticamente una copia del estado actual.
        </p>
        <button type="button" class="btn btn-sm btn-crimson" id="bk-create-now">+ Crear respaldo ahora</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">${rowsHtml}</div>
    `;

    root.querySelector("#bk-create-now")?.addEventListener("click", async () => {
      try {
        await api.createBackup();
        showToast("Respaldo creado correctamente.", "success");
        await renderList(root);
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    root.querySelectorAll("[data-restore-backup]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const fname = btn.dataset.restoreBackup;
        if (!confirm(`¿Restaurar la base de datos desde “${fname}”? Se guardará una copia de seguridad previa del estado actual.`)) return;
        try {
          await api.restoreBackup(fname);
          closeModal();
          await loadChronicles();
          showToast(`Base restaurada desde ${fname}.`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  };

  openModal("Copias de Seguridad (SQLite)", "", { onMount: (root) => renderList(root) });
}

export function renderActiveView() {
  const container = document.getElementById("view-container");
  if (!state.overview) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Aún no hay ninguna crónica abierta</h3>
        <p>Crea tu primera crónica en V5, V20 o Edad Oscura V20, o importa un respaldo JSON.</p>
        <button class="btn btn-crimson" id="empty-new-chronicle">+ Crear primera crónica</button>
      </div>`;
    container.querySelector("#empty-new-chronicle")?.addEventListener("click", () => openChronicleModal());
    return;
  }

  switch (state.activeView) {
    case "dashboard":
      renderDashboard(container, ctx);
      break;
    case "characters":
      renderCharactersView(container, ctx, "pc");
      break;
    case "antagonists":
      renderCharactersView(container, ctx, "npc_antagonist");
      break;
    case "scenes":
      renderScenesView(container, ctx);
      break;
    case "scene_map":
      renderSceneMapView(container, ctx);
      break;
    case "live_scene":
      renderLiveSceneView(container, ctx);
      break;
    case "timeline":
      renderTimelineView(container, ctx);
      break;
    case "sessions":
      renderSessionsView(container, ctx);
      break;
    case "domains":
      renderDomainsView(container, ctx);
      break;
    case "locations":
      renderLocationsView(container, ctx);
      break;
    case "combat":
      renderCombatView(container, ctx);
      break;
    case "keypoints":
      renderKeyPointsView(container, ctx);
      break;
    case "codex":
      renderCodexView(container, ctx);
      break;
    case "rumors_downtime":
      renderRumorsDowntimeView(container, ctx);
      break;
    case "relations":
      renderRelationsView(container, ctx);
      break;
    case "dice":
      renderDiceView(container, ctx);
      break;
    case "reference":
      renderReferenceView(container, ctx);
      break;
    default:
      renderDashboard(container, ctx);
  }
}

// ---------------------------------------------------------------------------
// Eventos delegados globales para Trackers y Relojes (reutilizados en vistas)
// ---------------------------------------------------------------------------

async function handleTrackerInteraction(ev) {
  const target = ev.target.closest("[data-tracker-box], [data-tracker-set], [data-tracker-delta], [data-tracker-reset]");
  if (!target || !state.overview) return;
  const charId = Number(target.dataset.charId);
  const ch = state.overview.characters.find((c) => c.id === charId);
  if (!ch) return;
  const edition = getEdition();
  let patch = null;

  if (target.dataset.trackerBox === "health") {
    const max = Math.max(1, ch.health_max || 7);
    let agg = ch.health_aggravated || 0;
    let sup = ch.health_superficial || 0;
    let bash = ch.health_bashing || 0;
    if (edition === "V5") {
      if (agg + sup < max) {
        sup += 1;
      } else if (sup > 0) {
        sup -= 1;
        agg += 1;
      } else {
        sup = 0;
        agg = 0;
      }
      patch = { health_superficial: sup, health_aggravated: agg };
    } else {
      if (agg + sup + bash < max) {
        bash += 1;
      } else if (bash > 0) {
        bash -= 1;
        sup += 1;
      } else if (sup > 0) {
        sup -= 1;
        agg += 1;
      } else {
        bash = 0;
        sup = 0;
        agg = 0;
      }
      patch = { health_bashing: bash, health_superficial: sup, health_aggravated: agg };
    }
  } else if (target.dataset.trackerBox === "willpower") {
    const max = Math.max(1, ch.willpower_max || 6);
    let agg = ch.willpower_aggravated || 0;
    let sup = ch.willpower_superficial || 0;
    if (agg + sup < max) {
      sup += 1;
    } else if (sup > 0) {
      sup -= 1;
      agg += 1;
    } else {
      sup = 0;
      agg = 0;
    }
    patch = { willpower_superficial: sup, willpower_aggravated: agg };
  } else if (target.dataset.trackerSet) {
    const field = target.dataset.trackerSet;
    const val = Number(target.dataset.value);
    patch = { [field]: val };
  } else if (target.dataset.trackerDelta) {
    const field = target.dataset.trackerDelta;
    const delta = Number(target.dataset.delta);
    const current = Number(ch[field] || 0);
    const min = field === "willpower_max" || field === "health_max" ? 1 : 0;
    const max = field === "blood_pool" ? (ch.blood_pool_max || 50) : field === "willpower_max" ? 15 : field === "health_max" ? 20 : 10;
    patch = { [field]: Math.max(min, Math.min(max, current + delta)) };
  } else if (target.dataset.trackerReset === "health") {
    patch = { health_superficial: 0, health_aggravated: 0, health_bashing: 0 };
  } else if (target.dataset.trackerReset === "willpower") {
    patch = { willpower_superficial: 0, willpower_aggravated: 0 };
  }

  if (!patch) return;
  try {
    const updated = await api.patchTrackers(charId, patch);
    const idx = state.overview.characters.findIndex((c) => c.id === charId);
    if (idx >= 0) state.overview.characters[idx] = updated;
    renderActiveView();
    if (state.diceDrawerOpen) refreshDiceDrawer();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleClockClick(ev) {
  const el = ev.target.closest("[data-clock-advance]");
  if (!el || !state.overview) return;
  const clockId = Number(el.dataset.clockAdvance);
  const clk = state.overview.clocks.find((c) => c.id === clockId);
  if (!clk) return;
  const next = clk.segments_filled >= clk.segments_total ? 0 : clk.segments_filled + 1;
  try {
    const updated = await api.updateClock(clockId, { segments_filled: next });
    const idx = state.overview.clocks.findIndex((c) => c.id === clockId);
    if (idx >= 0) state.overview.clocks[idx] = updated;
    renderActiveView();
    showToast(`Reloj "${clk.title}": ${updated.segments_filled}/${updated.segments_total}`);
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ---------------------------------------------------------------------------
// Modal de Crónica (Crear / Editar / Borrar)
// ---------------------------------------------------------------------------

export function openChronicleModal(chronicle = null) {
  const isEdit = Boolean(chronicle);
  const ch = chronicle || {
    title: "",
    edition: "V5",
    setting: "",
    synopsis: "",
    tenets: "",
    current_session: 1,
  };

  openModal(
    isEdit ? "Editar crónica" : "Nueva crónica",
    `
    <form id="chronicle-form" class="form-grid">
      <div class="field form-full">
        <label for="ch-title">Título de la crónica *</label>
        <input id="ch-title" required value="${escapeHtml(ch.title)}" placeholder="Ej: Barcelona Nocturno: Sombras del Gótico" />
      </div>
      <div class="field">
        <label for="ch-edition">Edición de reglas</label>
        <select id="ch-edition">
          <option value="V5" ${ch.edition === "V5" ? "selected" : ""}>V5 — 5.ª Edición (Ansia, Crítico Sangriento)</option>
          <option value="V20" ${ch.edition === "V20" ? "selected" : ""}>V20 — Clásica (Dificultad 2–10, Reserva de Sangre)</option>
          <option value="VDA20" ${ch.edition === "VDA20" ? "selected" : ""}>VDA20 — Edad Oscura 20.º Aniversario (Medieval, Caminos, Altos/Bajos Clanes)</option>
        </select>
      </div>
      ${!isEdit ? `
      <div class="field form-full">
        <label for="ch-seed">Plantilla de arranque (opcional)</label>
        <select id="ch-seed">
          <option value="">Crónica vacía (empezar desde cero)</option>
          <option value="toledo_vda20">Semilla Edad Oscura V20: «Toledo 1242» (corte medieval, PJs, feudo y handout)</option>
          <option value="sevilla_v20">Semilla V20 Clásica: «Sevilla 1998» (Camarilla vs Sabbat, PJs y handout)</option>
        </select>
      </div>` : ""}
      <div class="field">
        <label for="ch-session">Sesión actual</label>
        <input id="ch-session" type="number" min="1" value="${ch.current_session || 1}" />
      </div>
      <div class="field form-full">
        <label for="ch-setting">Ambientación / Ciudad / Año</label>
        <input id="ch-setting" value="${escapeHtml(ch.setting)}" placeholder="Ej: Sevilla, 1998 — Guerra abierta contra el Sabbat" />
      </div>
      <div class="field form-full">
        <label for="ch-synopsis">Sinopsis</label>
        <textarea id="ch-synopsis" rows="3" placeholder="Premisa principal de la crónica...">${escapeHtml(ch.synopsis)}</textarea>
      </div>
      <div class="field form-full">
        <label for="ch-tenets">Principios de Crónica / Leyes de la Ciudad</label>
        <textarea id="ch-tenets" rows="3" placeholder="1. Nunca derrames sangre frente a los inocentes...">${escapeHtml(ch.tenets)}</textarea>
      </div>
      <div class="form-footer form-full" style="justify-content:space-between">
        <div>
          ${isEdit ? `<button type="button" class="btn btn-danger" id="btn-delete-chronicle">Eliminar crónica</button>` : ""}
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" id="btn-cancel-modal">Cancelar</button>
          <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear crónica"}</button>
        </div>
      </div>
    </form>`,
    {
      onMount: (root) => {
        root.querySelector("#btn-cancel-modal").addEventListener("click", closeModal);
        root.querySelector("#btn-delete-chronicle")?.addEventListener("click", async () => {
          if (!confirm(`¿Seguro que deseas eliminar "${ch.title}" y todos sus personajes, escenas y tiradas?`)) return;
          try {
            await api.deleteChronicle(ch.id);
            closeModal();
            showToast("Crónica eliminada.", "success");
            await loadChronicles();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        root.querySelector("#chronicle-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = {
            title: root.querySelector("#ch-title").value.trim(),
            edition: root.querySelector("#ch-edition").value,
            current_session: Number(root.querySelector("#ch-session").value) || 1,
            setting: root.querySelector("#ch-setting").value.trim(),
            synopsis: root.querySelector("#ch-synopsis").value.trim(),
            tenets: root.querySelector("#ch-tenets").value.trim(),
            seed_template: !isEdit ? (root.querySelector("#ch-seed")?.value || "") : "",
          };
          try {
            if (isEdit) {
              await api.updateChronicle(ch.id, payload);
              closeModal();
              showToast("Crónica actualizada.", "success");
              await loadChronicles(ch.id);
            } else {
              const created = await api.createChronicle(payload);
              closeModal();
              showToast("Crónica creada.", "success");
              await loadChronicles(created.id);
            }
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    },
  );
}

// ---------------------------------------------------------------------------
// Buscador global
// ---------------------------------------------------------------------------

function handleGlobalSearch(query) {
  const box = document.getElementById("search-results");
  const q = query.trim().toLowerCase();
  if (!q || !state.overview) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  const hits = [];
  for (const c of getCharacters()) {
    const hay = `${c.name} ${c.alias} ${c.clan} ${c.sect} ${c.concept} ${c.notes}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: c.name,
        sub: `${c.clan || "Sin clan"} · ${c.sect || ""}`,
        kind: c.role === "pc" ? "PJ" : c.role === "antagonist" ? "Antagonista" : "PNJ",
        action: () => navigate(c.role === "pc" ? "characters" : "antagonists"),
      });
    }
  }
  for (const st of (state.overview.stories || []).filter((x) => !state.hideSecrets || !x.is_secret)) {
    const hay = `${st.title} ${st.synopsis} ${st.themes}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: st.title,
        sub: `Partida ${st.story_number} · ${st.status || "En curso"}`,
        kind: "Partida",
        action: () => navigate("scenes"),
      });
    }
  }
  for (const sess of (state.overview.sessions || []).filter((x) => !state.hideSecrets || !x.is_secret)) {
    const hay = `${sess.title} ${sess.recap} ${sess.highlights} ${sess.in_game_date}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: sess.title,
        sub: `Sesión ${sess.session_number}${sess.in_game_date ? ` · ${sess.in_game_date}` : ""}`,
        kind: "Sesión",
        action: () => navigate("scenes"),
      });
    }
  }
  for (const s of getScenes()) {
    const hay = `${s.title} ${s.location} ${s.summary} ${s.objectives}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: s.title,
        sub: `Sesión ${s.session_number} · ${s.location || ""}`,
        kind: "Escena",
        action: () => navigate("scenes"),
      });
    }
  }
  for (const k of getKeyPoints()) {
    const hay = `${k.title} ${k.description} ${k.category}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: k.title,
        sub: `${k.category} · ${k.visibility}`,
        kind: "Punto Clave",
        action: () => navigate("keypoints"),
      });
    }
  }
  for (const loc of getLocations()) {
    const hay = `${loc.name} ${loc.location_type} ${loc.address_area} ${loc.description} ${loc.notable_events} ${loc.tags}`.toLowerCase();
    if (hay.includes(q)) {
      hits.push({
        label: loc.name,
        sub: `${loc.location_type || "Lugar"}${loc.address_area ? ` · ${loc.address_area}` : ""}`,
        kind: "Lugar",
        action: () => openLocationDetailModal(ctx, loc.id),
      });
    }
  }

  if (hits.length === 0) {
    box.innerHTML = `<div class="muted" style="padding:10px 12px;font-size:0.84rem">Sin resultados para “${escapeHtml(query)}”.</div>`;
  } else {
    box.innerHTML = hits.slice(0, 14).map((h, i) => `
      <button class="search-hit" data-hit="${i}">
        <div>
          <div style="font-weight:600;font-size:0.86rem">${escapeHtml(h.label)}</div>
          <div class="muted" style="font-size:0.74rem">${escapeHtml(h.sub)}</div>
        </div>
        <span class="search-hit-kind">${escapeHtml(h.kind)}</span>
      </button>
    `).join("");
    box.querySelectorAll("[data-hit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        hits[Number(btn.dataset.hit)].action();
        box.classList.add("hidden");
        document.getElementById("global-search").value = "";
      });
    });
  }
  box.classList.remove("hidden");
}

// Contexto compartido para todas las vistas
export const ctx = {
  state,
  api,
  showToast,
  openModal,
  closeModal,
  requestCloseModal,
  setModalDirty,
  openDiceDrawer,
  closeDiceDrawer,
  refreshDiceDrawer,
  navigate,
  reloadOverview,
  renderActiveView,
  openChronicleModal,
  updateBadges,
  updateNightClock: renderNightClockPill,
  updateSpotlightPill,
  openLiveScene: (sceneId) => {
    setLiveSceneId(sceneId);
    navigate("live_scene");
  },
};

// ---------------------------------------------------------------------------
// Inicialización de eventos
// ---------------------------------------------------------------------------

function bindGlobalEvents() {
  document.querySelectorAll("#main-nav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.view));
  });

  document.getElementById("btn-toggle-sidebar").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  const appShell = document.querySelector(".app-shell");
  const collapseBtn = document.getElementById("btn-collapse-sidebar");
  const applySidebarCollapsed = (collapsed) => {
    if (!appShell || !collapseBtn) return;
    appShell.classList.toggle("sidebar-collapsed", collapsed);
    collapseBtn.textContent = collapsed ? "»" : "«";
    collapseBtn.title = collapsed ? "Expandir barra lateral" : "Encoger barra lateral";
    try {
      localStorage.setItem("vtm_sidebar_collapsed", collapsed ? "1" : "0");
    } catch {
      // ignorar cuota
    }
  };
  let initialCollapsed = false;
  try {
    initialCollapsed = localStorage.getItem("vtm_sidebar_collapsed") === "1";
  } catch {
    initialCollapsed = false;
  }
  applySidebarCollapsed(initialCollapsed);
  collapseBtn?.addEventListener("click", () => {
    applySidebarCollapsed(!appShell.classList.contains("sidebar-collapsed"));
  });

  document.getElementById("chronicle-select").addEventListener("change", (e) => {
    if (e.target.value) selectChronicle(Number(e.target.value));
  });

  document.getElementById("btn-new-chronicle").addEventListener("click", () => openChronicleModal());
  document.getElementById("btn-edit-chronicle").addEventListener("click", () => {
    if (state.overview?.chronicle) openChronicleModal(state.overview.chronicle);
  });

  document.getElementById("btn-export-chronicle").addEventListener("click", () => {
    if (!state.activeChronicleId) return;
    const link = document.createElement("a");
    link.href = api.exportChronicleUrl(state.activeChronicleId);
    link.download = `cronica-${state.activeChronicleId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast("Exportando crónica a JSON…", "success");
  });

  document.getElementById("btn-export-zip")?.addEventListener("click", () => {
    if (!state.activeChronicleId) return;
    const link = document.createElement("a");
    link.href = api.exportChronicleZipUrl(state.activeChronicleId);
    link.download = `cronica-${state.activeChronicleId}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast("Descargando paquete portable ZIP…", "success");
  });

  const fileInput = document.getElementById("import-file-input");
  document.getElementById("btn-import-chronicle").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      let created;
      if (file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip") {
        const buf = await file.arrayBuffer();
        created = await api.importChronicleZip(buf);
        showToast(`Crónica ZIP “${created.title}” importada (${created.imported_files || 0} imagen/es).`, "success");
      } else {
        const text = await file.text();
        const bundle = JSON.parse(text);
        created = await api.importChronicle(bundle);
        showToast(`Crónica “${created.title}” importada correctamente.`, "success");
      }
      await loadChronicles(created.id);
    } catch (err) {
      showToast(`Error al importar: ${err.message}`, "error");
    } finally {
      fileInput.value = "";
    }
  });

  const secretBtn = document.getElementById("btn-hide-secrets");
  secretBtn.addEventListener("click", () => {
    state.hideSecrets = !state.hideSecrets;
    secretBtn.classList.toggle("active", state.hideSecrets);
    document.getElementById("hide-secrets-label").textContent = state.hideSecrets
      ? "Secretos Ocultos"
      : "Mostrar Secretos";
    updateBadges();
    renderActiveView();
    if (state.diceDrawerOpen) refreshDiceDrawer();
  });

  document.getElementById("btn-night-clock").addEventListener("click", openNightClockModal);
  document.getElementById("btn-toggle-audio").addEventListener("click", () => toggleAudioBar(ctx));
  document.getElementById("btn-quick-whisper").addEventListener("click", () => openQuickWhisperModal(ctx));
  document.getElementById("btn-open-hunting")?.addEventListener("click", () => openHuntingModal(ctx));
  document.getElementById("btn-open-survival")?.addEventListener("click", () => openSurvivalModal(ctx));
  document.getElementById("btn-open-beast")?.addEventListener("click", () => openBeastCheckModal(ctx));
  document.getElementById("btn-open-cmd-palette")?.addEventListener("click", () => openCommandPalette(ctx));
  document.getElementById("btn-clear-spotlight")?.addEventListener("click", async () => {
    if (!state.activeChronicleId) return;
    try {
      const up = await api.patchSpotlight(state.activeChronicleId, { action: "clear" });
      state.overview.chronicle = { ...state.overview.chronicle, ...up };
      updateSpotlightPill();
      showToast("Proyección retirada de /mesa.", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  document.getElementById("btn-open-timer")?.addEventListener("click", openTimerModal);
  document.getElementById("btn-toggle-scratchpad")?.addEventListener("click", toggleScratchpad);
  document.getElementById("btn-close-scratchpad")?.addEventListener("click", () => toggleScratchpad(false));
  document.getElementById("btn-open-generator").addEventListener("click", () => openGeneratorModal(ctx));
  document.getElementById("btn-open-items")?.addEventListener("click", () => openItemsModal(ctx));
  document.getElementById("btn-open-stats")?.addEventListener("click", () => openChronicleStatsModal(ctx));
  document.getElementById("btn-open-trash")?.addEventListener("click", () => openTrashModal(ctx));

  // Desplegables de barra superior (Crónica / Herramientas)
  const closeAllDropdowns = () => {
    document.querySelectorAll("[data-dropdown].open").forEach((el) => {
      el.classList.remove("open");
      el.querySelector("[data-dd-toggle]")?.setAttribute("aria-expanded", "false");
    });
  };
  document.querySelectorAll("[data-dropdown]").forEach((dd) => {
    const toggle = dd.querySelector("[data-dd-toggle]");
    toggle?.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !dd.classList.contains("open");
      closeAllDropdowns();
      if (willOpen) {
        dd.classList.add("open");
        toggle.setAttribute("aria-expanded", "true");
      }
    });
    dd.querySelectorAll(".dd-item").forEach((item) => {
      item.addEventListener("click", () => closeAllDropdowns());
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-dropdown]")) closeAllDropdowns();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllDropdowns();
  });

  // Selector de tema visual
  const themeSel = document.getElementById("theme-select");
  const initialTheme = getSavedTheme();
  applyTheme(initialTheme);
  if (themeSel) {
    themeSel.value = initialTheme;
    themeSel.addEventListener("change", (e) => applyTheme(e.target.value));
  }

  // Autoguardado y acciones rápidas del Bloc de Notas
  const spText = document.getElementById("scratchpad-textarea");
  const spStatus = document.getElementById("scratchpad-status");
  let spSaveTimer = null;
  spText?.addEventListener("input", () => {
    if (!state.activeChronicleId) return;
    if (state.overview?.chronicle) state.overview.chronicle.scratchpad = spText.value;
    if (spStatus) spStatus.textContent = "Guardando…";
    if (spSaveTimer) clearTimeout(spSaveTimer);
    spSaveTimer = setTimeout(async () => {
      try {
        await api.patchScratchpad(state.activeChronicleId, spText.value);
        if (spStatus) spStatus.textContent = "Guardado · privado del Narrador";
      } catch {
        if (spStatus) spStatus.textContent = "Error al guardar";
      }
    }, 600);
  });
  const getScratchSelection = () => {
    if (!spText) return "";
    const start = spText.selectionStart ?? 0;
    const end = spText.selectionEnd ?? 0;
    return (end > start ? spText.value.slice(start, end) : spText.value).trim();
  };
  document.getElementById("btn-scratch-to-kp")?.addEventListener("click", () => {
    const txt = getScratchSelection();
    openKeyPointModal(ctx, {
      category: "Pista",
      visibility: "Oculto",
      importance: "Media",
      title: txt ? txt.split("\n")[0].slice(0, 80) : "",
      description: txt,
      character_ids: [],
      boon_type: "Menor",
      boon_status: "Pendiente",
      boon_debtor: "",
      boon_creditor: "",
    });
  });
  document.getElementById("btn-scratch-to-npc")?.addEventListener("click", () => {
    const txt = getScratchSelection();
    const firstLine = txt.split("\n")[0]?.trim() || "";
    openCharacterModal(ctx, null, "npc");
    setTimeout(() => {
      const nm = document.getElementById("f-name");
      const nt = document.getElementById("f-notes");
      if (nm && firstLine) nm.value = firstLine.slice(0, 60);
      if (nt && txt.includes("\n")) nt.value = txt;
    }, 30);
  });
  document.getElementById("btn-scratch-clear")?.addEventListener("click", async () => {
    if (!spText || !spText.value.trim()) return;
    if (!confirm("¿Vaciar todo el bloc de notas rápido?")) return;
    spText.value = "";
    if (state.overview?.chronicle) state.overview.chronicle.scratchpad = "";
    if (state.activeChronicleId) await api.patchScratchpad(state.activeChronicleId, "");
    if (spStatus) spStatus.textContent = "Bloc limpio";
  });

  if (!narratorTimerInterval) {
    narratorTimerInterval = setInterval(updateTimerButton, 1000);
  }

  document.getElementById("btn-open-mesa").addEventListener("click", () => {
    const cid = state.activeChronicleId;
    window.open(cid ? `/mesa?chronicle=${cid}` : "/mesa", "_blank");
  });

  document.getElementById("btn-open-qr")?.addEventListener("click", openMobileQrModal);
  document.getElementById("btn-open-backups")?.addEventListener("click", openBackupsModal);

  document.getElementById("btn-open-reference").addEventListener("click", () => {
    navigate("reference");
  });

  document.getElementById("btn-toggle-dice").addEventListener("click", () => {
    if (state.diceDrawerOpen) closeDiceDrawer();
    else openDiceDrawer();
  });
  document.getElementById("btn-close-dice").addEventListener("click", closeDiceDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDiceDrawer);
  document.getElementById("btn-expand-dice").addEventListener("click", () => {
    closeDiceDrawer();
    navigate("dice");
  });

  const modalBody = document.getElementById("modal-body");
  const isIgnoredDirtyTarget = (el) => {
    if (!el) return true;
    if (el.closest("[data-no-dirty]")) return true;
    if (el.type === "search") return true;
    const id = el.id || "";
    if (id.startsWith("qnpc-") || id.startsWith("gen-") || id === "qr-url-input" || id === "qr-link-chronicle") {
      return true;
    }
    return false;
  };
  const markDirtyIfEditable = (ev) => {
    const el = ev.target;
    if (!el || isIgnoredDirtyTarget(el)) return;
    const tag = (el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      modalDirty = true;
    }
  };
  modalBody.addEventListener("input", markDirtyIfEditable);
  modalBody.addEventListener("change", markDirtyIfEditable);
  modalBody.addEventListener("click", (ev) => {
    if (ev.target.closest("#btn-add-disc, [data-dremove], #btn-clear-portrait, [data-wiz-dot], [data-wiz-wp]")) {
      modalDirty = true;
    }
  });

  const modalBackdrop = document.getElementById("modal-backdrop");
  modalBackdrop.addEventListener("mousedown", (e) => {
    modalBackdropMouseDown = e.target.id === "modal-backdrop";
  });
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop" && modalBackdropMouseDown) {
      requestCloseModal();
    }
    modalBackdropMouseDown = false;
  });

  document.getElementById("modal-close").addEventListener("click", requestCloseModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (isCommandPaletteOpen()) {
        closeCommandPalette();
        return;
      }
      requestCloseModal();
      document.getElementById("search-results").classList.add("hidden");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandPalette(ctx);
      return;
    }
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key === "d") {
      if (state.diceDrawerOpen) closeDiceDrawer();
      else openDiceDrawer();
    } else if (key === "r") {
      navigate("reference");
    } else if (key === "c") {
      navigate("combat");
    } else if (key === "g") {
      openGeneratorModal(ctx);
    } else if (key === "h") {
      openHuntingModal(ctx);
    } else if (key === "v") {
      openSurvivalModal(ctx);
    } else if (key === "f") {
      openBeastCheckModal(ctx);
    } else if (key === "n") {
      toggleScratchpad();
    } else if (key === "m") {
      toggleAudioBar(ctx);
    } else if (key === "s") {
      document.getElementById("btn-hide-secrets").click();
    } else if (e.key === "?") {
      openModal("Atajos de teclado en mesa", `
        <div class="shortcuts-grid">
          <div><kbd>Ctrl</kbd> + <kbd>K</kbd></div><div>Abrir Paleta rápida de comandos</div>
          <div><kbd>D</kbd></div><div>Abrir / cerrar cajón de dados</div>
          <div><kbd>H</kbd></div><div>Abrir Caza y Resonancia</div>
          <div><kbd>V</kbd></div><div>Abrir Supervivencia, Vitae y Diablerie</div>
          <div><kbd>F</kbd></div><div>Abrir Frenesí / Rötschreck / Remordimiento</div>
          <div><kbd>N</kbd></div><div>Abrir / cerrar Bloc de notas rápido</div>
          <div><kbd>G</kbd></div><div>Abrir Generador de improvisación</div>
          <div><kbd>M</kbd></div><div>Abrir / cerrar Mesa de sonido ambiental</div>
          <div><kbd>R</kbd></div><div>Abrir Referencia, Disciplinas y Rituales</div>
          <div><kbd>C</kbd></div><div>Ir a Combate y Turnos</div>
          <div><kbd>S</kbd></div><div>Activar / desactivar Modo Pantalla (ocultar secretos)</div>
          <div><kbd>Esc</kbd></div><div>Cerrar modal o buscador</div>
          <div><kbd>?</kbd></div><div>Mostrar esta ayuda</div>
        </div>`);
    }
  });

  const searchInput = document.getElementById("global-search");
  searchInput.addEventListener("input", (e) => handleGlobalSearch(e.target.value));
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      document.getElementById("search-results").classList.add("hidden");
    }
  });

  // Delegación global de trackers, relojes y etiquetas (#tags) en la vista principal
  const viewContainer = document.getElementById("view-container");
  viewContainer.addEventListener("click", (ev) => {
    const tagBtn = ev.target.closest("[data-tag-jump]");
    if (tagBtn) {
      openTagExplorerModal(ctx, tagBtn.dataset.tagJump);
      return;
    }
    const locBtn = ev.target.closest("[data-wiki-location]");
    if (locBtn) {
      openLocationDetailModal(ctx, Number(locBtn.dataset.wikiLocation));
      return;
    }
    handleTrackerInteraction(ev);
    handleClockClick(ev);
  });
}

let narratorTimerInterval = null;

function syncScratchpadFromState() {
  const ta = document.getElementById("scratchpad-textarea");
  const st = document.getElementById("scratchpad-status");
  if (!ta) return;
  ta.value = state.overview?.chronicle?.scratchpad || "";
  if (st) st.textContent = "Privado del Narrador · autoguardado";
}

function toggleScratchpad(force = null) {
  const el = document.getElementById("scratchpad-drawer");
  if (!el) return;
  const open = typeof force === "boolean" ? force : !el.classList.contains("open");
  el.classList.toggle("open", open);
  if (open) {
    syncScratchpadFromState();
    document.getElementById("scratchpad-textarea")?.focus();
  }
}

function updateSpotlightPill() {
  const pill = document.getElementById("btn-clear-spotlight");
  if (!pill) return;
  const spot = state.overview?.chronicle?.spotlight;
  const active = Boolean(spot && spot.active);
  pill.classList.toggle("hidden", !active);
  if (active) {
    pill.textContent = `📺 ${String(spot.title || "En /mesa").slice(0, 18)} ✕`;
    pill.title = `Proyectando «${spot.title || ""}» en /mesa · clic para retirar`;
  }
}

function getRemainingTimerSeconds(ch) {
  if (!ch) return 0;
  if (ch.timer_running && ch.timer_end_at) {
    const endMs = Date.parse(ch.timer_end_at);
    if (!Number.isNaN(endMs)) {
      return Math.max(0, Math.round((endMs - Date.now()) / 1000));
    }
  }
  return Math.max(0, Number(ch.timer_remaining_sec) || 0);
}

function formatTimerClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function updateTimerButton() {
  const btn = document.getElementById("btn-open-timer");
  const ch = state.overview?.chronicle;
  if (!btn || !ch) return;
  const rem = getRemainingTimerSeconds(ch);
  const running = Boolean(ch.timer_running);
  if (running || rem > 0) {
    btn.classList.add("timer-live");
    btn.textContent = `${running ? "⏱" : "⏸"} ${formatTimerClock(rem)}`;
  } else {
    btn.classList.remove("timer-live");
    btn.textContent = "⏱ Timer";
  }
}

function openTimerModal() {
  const ch = state.overview?.chronicle;
  if (!ch) return;

  const renderBody = (root) => {
    const cur = state.overview.chronicle;
    const rem = getRemainingTimerSeconds(cur);
    const running = Boolean(cur.timer_running);
    root.innerHTML = `
      <div class="outcome-banner ${rem <= 30 && (running || rem > 0) ? "bestial_failure" : running ? "success" : ""}" style="text-align:center;margin-bottom:14px">
        <div class="mono" id="tm-preview" style="font-size:2.1rem;font-weight:700">${formatTimerClock(rem)}</div>
        <div class="soft" style="font-size:0.86rem">${escapeHtml(cur.timer_label || "Sin cuenta atrás activa en /mesa")}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:14px">
        <button type="button" class="btn btn-sm" data-tm-preset="60">1 min</button>
        <button type="button" class="btn btn-sm btn-gold" data-tm-preset="180">3 min</button>
        <button type="button" class="btn btn-sm btn-gold" data-tm-preset="300">5 min</button>
        <button type="button" class="btn btn-sm" data-tm-preset="600">10 min</button>
      </div>

      <form id="tm-form" class="form-grid" style="grid-template-columns:2fr 1fr">
        <div class="field">
          <label for="tm-label">Etiqueta visible en /mesa</label>
          <input id="tm-label" value="${escapeHtml(cur.timer_label || "Llega la policía")}" placeholder="Ej: Llega la Segunda Inquisición…" />
        </div>
        <div class="field">
          <label for="tm-sec">Segundos</label>
          <input id="tm-sec" type="number" min="5" max="7200" value="${rem > 0 ? rem : 180}" />
        </div>
        <div class="form-footer form-full" style="justify-content:space-between;flex-wrap:wrap">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${running
              ? `<button type="button" class="btn btn-sm btn-gold" id="tm-pause">⏸ Pausar</button>`
              : rem > 0
                ? `<button type="button" class="btn btn-sm btn-gold" id="tm-resume">▶ Reanudar</button>`
                : ""}
            <button type="button" class="btn btn-sm btn-danger" id="tm-clear">✕ Quitar de /mesa</button>
          </div>
          <button type="submit" class="btn btn-sm btn-crimson">▶ Lanzar en /mesa</button>
        </div>
      </form>`;

    const sendTimer = async (payload) => {
      try {
        const updated = await api.patchTimer(ch.id, payload);
        state.overview.chronicle = { ...state.overview.chronicle, ...updated };
        setModalDirty(false);
        updateTimerButton();
        renderBody(root);
      } catch (err) {
        showToast(err.message, "error");
      }
    };

    root.querySelectorAll("[data-tm-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const secInp = root.querySelector("#tm-sec");
        if (secInp) secInp.value = btn.dataset.tmPreset;
      });
    });
    root.querySelector("#tm-pause")?.addEventListener("click", () => sendTimer({ action: "pause" }));
    root.querySelector("#tm-resume")?.addEventListener("click", () => sendTimer({ action: "resume" }));
    root.querySelector("#tm-clear")?.addEventListener("click", () => sendTimer({ action: "clear" }));
    root.querySelector("#tm-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      sendTimer({
        action: "start",
        label: root.querySelector("#tm-label").value.trim() || "Cuenta atrás",
        seconds: Number(root.querySelector("#tm-sec").value) || 180,
      });
    });
  };

  openModal("Cuenta Atrás de Tensión (en vivo en /mesa)", "", { onMount: renderBody });
}

async function init() {
  bindGlobalEvents();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  try {
    await loadChronicles();
  } catch (err) {
    document.getElementById("view-container").innerHTML = `
      <div class="empty-state">
        <h3>Error al conectar con el servidor local</h3>
        <p>${escapeHtml(err.message)}</p>
      </div>`;
  }
}

init();
