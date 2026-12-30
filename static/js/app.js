// Orquestador principal de la SPA Noctis Codex

import { api } from "./api.js";
import { state, getEdition, getCharacters, getScenes, getKeyPoints } from "./state.js";
import { escapeHtml, editionLabel, editionBadgeClass, parseTimeToMinutes, formatMinutesToTime, minutesUntilDawn } from "./utils.js";
import { openGeneratorModal } from "./generators.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderCharactersView } from "./views/characters.js";
import { renderScenesView } from "./views/scenes.js";
import { renderKeyPointsView } from "./views/keypoints.js";
import { renderRelationsView } from "./views/relations.js";
import { renderDiceView, renderDiceDrawer } from "./views/dice.js";
import { renderReferenceView } from "./views/reference.js";
import { renderCombatView } from "./views/combat.js";
import { renderSessionsView } from "./views/sessions.js";
import { renderDomainsView } from "./views/domains.js";
import { renderCodexView, openQuickWhisperModal } from "./views/codex.js";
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

export function openModal(title, htmlContent, { onMount } = {}) {
  const backdrop = document.getElementById("modal-backdrop");
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  titleEl.textContent = title;
  bodyEl.innerHTML = htmlContent;
  backdrop.classList.remove("hidden");
  if (typeof onMount === "function") onMount(bodyEl);
}

export function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
  document.getElementById("modal-card").classList.remove("modal-wide");
  document.getElementById("modal-body").innerHTML = "";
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
  state.activeView = view;
  document.querySelectorAll("#main-nav .nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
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

export async function selectChronicle(chronicleId) {
  state.activeChronicleId = Number(chronicleId);
  localStorage.setItem("vtm_active_chronicle_id", String(state.activeChronicleId));
  await reloadOverview();
  const edition = getEdition();
  state.diceDraft.mode = edition === "V5" ? "v5_pool" : "v20_pool";
  state.diceDraft.difficulty = edition === "V5" ? 3 : 6;
  state.selectedRollId = null;
  state.selectedNormalIndices = [];
  renderChronicleSelector();
  renderActiveView();
  if (state.diceDrawerOpen) refreshDiceDrawer();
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
  set("badge-sessions", (state.overview?.sessions || []).filter((s) => !state.hideSecrets || !s.is_secret).length);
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
  const left = minutesUntilDawn(nTime, dTime);
  const warn = left >= 0 && left <= 60;
  const past = left < 0;
  txt.textContent = `Noche ${nCount} · ${nTime}${warn ? ` · ☀ ${left}m` : past ? " · ¡ALBA!" : ""}`;
  pill.classList.toggle("dawn-warning", warn || past);
}

function openNightClockModal() {
  const ch = state.overview?.chronicle;
  if (!ch) return;
  const edition = getEdition();

  const saveClock = async (patch) => {
    try {
      const updated = await api.patchChronicleClock(ch.id, patch);
      state.overview.chronicle = { ...state.overview.chronicle, ...updated };
      renderNightClockPill();
      return updated;
    } catch (err) {
      showToast(err.message, "error");
      return null;
    }
  };

  const renderBody = (root) => {
    const cur = state.overview.chronicle;
    const left = minutesUntilDawn(cur.night_time || "22:00", cur.dawn_time || "06:00");
    const statusText = left < 0
      ? "⚠ ¡Ha amanecido! Busca refugio de inmediato."
      : left <= 60
        ? `⚠ Faltan ${left} min para el alba (${cur.dawn_time}).`
        : `Faltan ${Math.floor(left / 60)}h ${left % 60}m para el alba (${cur.dawn_time}).`;

    root.innerHTML = `
      <div class="outcome-banner ${left <= 60 ? "bestial_failure" : "success"}" style="text-align:center;margin-bottom:14px">
        <div class="mono" style="font-size:1.65rem;font-weight:700">Noche ${cur.night_count || 1} — ${escapeHtml(cur.night_time || "22:00")}</div>
        <div style="font-size:0.84rem;margin-top:3px">${escapeHtml(statusText)}</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:16px">
        <button type="button" class="btn btn-sm" data-add-min="15">+15 min</button>
        <button type="button" class="btn btn-sm" data-add-min="30">+30 min</button>
        <button type="button" class="btn btn-sm btn-gold" data-add-min="60">+1 hora</button>
        <button type="button" class="btn btn-sm btn-gold" data-add-min="120">+2 horas</button>
        <button type="button" class="btn btn-sm btn-crimson" id="nc-next-night">☽ Siguiente noche (21:00)</button>
      </div>

      <form id="nc-form" class="form-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="field">
          <label>Noche #</label>
          <input id="nc-count" type="number" min="1" value="${cur.night_count || 1}" />
        </div>
        <div class="field">
          <label>Hora actual</label>
          <input id="nc-time" type="time" value="${escapeHtml(cur.night_time || "22:00")}" />
        </div>
        <div class="field">
          <label>Hora del alba</label>
          <input id="nc-dawn" type="time" value="${escapeHtml(cur.dawn_time || "06:00")}" />
        </div>
        <div class="form-footer form-full" style="justify-content:space-between">
          <button type="button" class="btn btn-sm btn-ghost" id="nc-wakeup-roll">
            ${edition === "V5" ? "⚄ Despertar (Enardecimiento)" : "ℹ Despertar (−1 Sangre)"}
          </button>
          <button type="submit" class="btn btn-sm btn-crimson">Guardar hora</button>
        </div>
      </form>`;

    root.querySelectorAll("[data-add-min]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const mins = Number(btn.dataset.addMin);
        const curMin = parseTimeToMinutes(cur.night_time || "22:00");
        const nextTime = formatMinutesToTime(curMin + mins);
        await saveClock({ night_time: nextTime });
        renderBody(root);
      });
    });

    root.querySelector("#nc-next-night").addEventListener("click", async () => {
      await saveClock({ night_count: (cur.night_count || 1) + 1, night_time: "21:00" });
      showToast("Comienza una nueva noche.", "success");
      renderBody(root);
    });

    root.querySelector("#nc-wakeup-roll").addEventListener("click", () => {
      closeModal();
      if (edition === "V5") {
        openDiceDrawer({ mode: "v5_rouse", label: "Despertar nocturno" });
      } else {
        showToast("Recuerda restar 1 punto de Sangre a cada vampiro al despertar.", "info");
      }
    });

    root.querySelector("#nc-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await saveClock({
        night_count: Number(root.querySelector("#nc-count").value) || 1,
        night_time: root.querySelector("#nc-time").value || "22:00",
        dawn_time: root.querySelector("#nc-dawn").value || "06:00",
      });
      showToast("Reloj de la noche actualizado.", "success");
      renderBody(root);
    });
  };

  openModal("Cronómetro de la Noche y Alba", "", { onMount: renderBody });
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
    case "sessions":
      renderSessionsView(container, ctx);
      break;
    case "domains":
      renderDomainsView(container, ctx);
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
    const max = field === "blood_pool" ? (ch.blood_pool_max || 50) : field === "stains" ? 10 : 10;
    patch = { [field]: Math.max(0, Math.min(max, current + delta)) };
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
  openDiceDrawer,
  closeDiceDrawer,
  refreshDiceDrawer,
  navigate,
  reloadOverview,
  renderActiveView,
  openChronicleModal,
  updateBadges,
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

  const fileInput = document.getElementById("import-file-input");
  document.getElementById("btn-import-chronicle").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = JSON.parse(text);
      const created = await api.importChronicle(bundle);
      showToast(`Crónica “${created.title}” importada correctamente.`, "success");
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
  document.getElementById("btn-open-generator").addEventListener("click", () => openGeneratorModal(ctx));

  document.getElementById("btn-open-mesa").addEventListener("click", () => {
    const cid = state.activeChronicleId;
    window.open(cid ? `/mesa?chronicle=${cid}` : "/mesa", "_blank");
  });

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

  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      document.getElementById("search-results").classList.add("hidden");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      document.getElementById("global-search").focus();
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
    } else if (key === "m") {
      toggleAudioBar(ctx);
    } else if (key === "s") {
      document.getElementById("btn-hide-secrets").click();
    } else if (e.key === "?") {
      openModal("Atajos de teclado en mesa", `
        <div class="shortcuts-grid">
          <div><kbd>Ctrl</kbd> + <kbd>K</kbd></div><div>Buscar PJ, PNJ, escena o pista</div>
          <div><kbd>D</kbd></div><div>Abrir / cerrar cajón de dados</div>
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

  // Delegación global de trackers y relojes en la vista principal
  const viewContainer = document.getElementById("view-container");
  viewContainer.addEventListener("click", (ev) => {
    handleTrackerInteraction(ev);
    handleClockClick(ev);
  });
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
