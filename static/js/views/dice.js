// Lanzador de Dados completo para V5 y V20 (usable en vista ampliada y en cajón lateral)

import { getEdition, getCharacters, getScenes, getRolls } from "../state.js";
import { escapeHtml, editionLabel, renderDiceChips, formatTimeShort, getCharacterAlerts } from "../utils.js";

const V5_MODES = [
  { id: "v5_pool", label: "Reserva + Ansia" },
  { id: "v5_rouse", label: "Enardecimiento" },
  { id: "v5_remorse", label: "Remordimiento" },
  { id: "v5_frenzy", label: "Frenesí" },
];

const V20_MODES = [
  { id: "v20_pool", label: "Tirada clásica" },
  { id: "v20_virtue", label: "Virtud / Camino / Frenesí" },
];

function ensureValidMode(ctx) {
  const ed = getEdition();
  const valid = ed === "V5" ? V5_MODES.map((m) => m.id) : V20_MODES.map((m) => m.id);
  if (!valid.includes(ctx.state.diceDraft.mode)) {
    ctx.state.diceDraft.mode = valid[0];
    ctx.state.diceDraft.difficulty = ed === "V5" ? 3 : 6;
  }
}

export function renderDiceView(container, ctx) {
  const ed = getEdition();
  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Lanzador de Dados (${editionLabel(ed)})</h1>
        <div class="view-header-sub">
          ${ed === "V5"
            ? "Mecánica oficial V5: dados de Ansia, Críticos Sangrientos, Fallos Bestiales, repetición con Voluntad, Enardecimiento y Remordimiento."
            : ed === "VDA20"
              ? "Mecánica Edad Oscura V20: dificultad variable 2–10, Especialidad, 1s que restan éxitos, Fracaso (Botch) y tiradas de Virtud / Camino."
              : "Mecánica clásica V20: dificultad variable 2–10, Especialidad, 1s que restan éxitos, Fracaso (Botch) y tiradas de Virtud."}
        </div>
      </div>
    </div>
    <div class="grid-2" style="align-items:start">
      <section class="card card-crimson" id="dice-main-panel"></section>
      <section class="card" id="dice-history-panel"></section>
    </div>
  `;
  renderRollerPanel(container.querySelector("#dice-main-panel"), ctx, { inDrawer: false });
  renderHistoryPanel(container.querySelector("#dice-history-panel"), ctx, { limit: 30 });
}

export function renderDiceDrawer(drawerBody, ctx) {
  drawerBody.innerHTML = `
    <div style="display:flex;justify-content:flex-end;margin-bottom:8px">
      <button type="button" class="btn btn-xs btn-ghost" id="drawer-open-ref">📖 Consultar tiradas y disciplinas →</button>
    </div>
    <div id="drawer-roller-panel"></div>
    <div class="divider" style="margin:16px 0"></div>
    <div id="drawer-history-panel"></div>
  `;
  drawerBody.querySelector("#drawer-open-ref")?.addEventListener("click", () => {
    ctx.closeDiceDrawer();
    ctx.navigate("reference");
  });
  renderRollerPanel(drawerBody.querySelector("#drawer-roller-panel"), ctx, { inDrawer: true });
  renderHistoryPanel(drawerBody.querySelector("#drawer-history-panel"), ctx, { limit: 8 });
}

function renderRollerPanel(root, ctx, { inDrawer = false }) {
  ensureValidMode(ctx);
  const ed = getEdition();
  const draft = ctx.state.diceDraft;
  const modes = ed === "V5" ? V5_MODES : V20_MODES;
  const chars = getCharacters({ includeHidden: true });
  const scenes = getScenes({ includeHidden: true });
  const latestRoll = (ctx.state.overview?.rolls || []).find((r) => r.id === ctx.state.selectedRollId)
    || (ctx.state.overview?.rolls || [])[0]
    || null;

  const tabsHtml = modes.map((m) =>
    `<button type="button" class="dice-tab ${draft.mode === m.id ? "active" : ""}" data-dmode="${m.id}">${m.label}</button>`
  ).join("");

  const selectedChar = chars.find((c) => String(c.id) === String(draft.characterId)) || null;
  const charAlerts = selectedChar ? getCharacterAlerts(selectedChar, ed) : { woundPenalty: 0, alerts: [] };
  const applyPenalty = Boolean(draft.applyWoundPenalty);

  let modeFieldsHtml = "";
  if (draft.mode === "v5_pool") {
    modeFieldsHtml = `
      <div class="field">
        <label>Reserva (d10)</label>
        <input id="d-pool" type="number" min="1" max="50" value="${draft.pool}" />
      </div>
      <div class="field">
        <label>Ansia (0–5)</label>
        <input id="d-hunger" type="number" min="0" max="5" value="${draft.hunger}" />
      </div>
      <div class="field">
        <label>Dificultad (éxitos)</label>
        <input id="d-diff" type="number" min="0" max="20" value="${draft.difficulty}" />
      </div>`;
  } else if (draft.mode === "v5_rouse") {
    modeFieldsHtml = `
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="d-reroll-rouse" ${draft.rerollRouse ? "checked" : ""} />
          <span>Repetir Enardecimiento (tira 2d10 y elige el mayor)</span>
        </label>
      </div>`;
  } else if (draft.mode === "v5_remorse") {
    modeFieldsHtml = `
      <div class="field form-full">
        <label>Dados de Remordimiento (casillas vacías de Humanidad, mín. 1)</label>
        <input id="d-pool" type="number" min="1" max="10" value="${Math.max(1, draft.pool)}" />
      </div>`;
  } else if (draft.mode === "v5_frenzy") {
    modeFieldsHtml = `
      <div class="field">
        <label>Reserva (Voluntad + ⅓ Humanidad)</label>
        <input id="d-pool" type="number" min="1" max="30" value="${draft.pool}" />
      </div>
      <div class="field">
        <label>Dificultad de Frenesí</label>
        <input id="d-diff" type="number" min="1" max="10" value="${Math.max(1, draft.difficulty)}" />
      </div>`;
  } else if (draft.mode === "v20_pool") {
    modeFieldsHtml = `
      <div class="field">
        <label>Reserva (d10)</label>
        <input id="d-pool" type="number" min="1" max="50" value="${draft.pool}" />
      </div>
      <div class="field">
        <label>Dificultad (2–10)</label>
        <input id="d-diff" type="number" min="2" max="10" value="${Math.max(2, Math.min(10, draft.difficulty))}" />
      </div>
      <div class="field">
        <label>Éxitos automáticos (Voluntad)</label>
        <input id="d-auto" type="number" min="0" max="10" value="${draft.autoSuccesses || 0}" />
      </div>
      <div class="field form-full" style="display:flex;gap:14px;flex-direction:row;flex-wrap:wrap">
        <label class="checkbox-row">
          <input type="checkbox" id="d-spec" ${draft.specialty ? "checked" : ""} />
          <span>Especialidad (10 = 2 éxitos)</span>
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="d-explode" ${draft.explodeTens ? "checked" : ""} />
          <span>Regla opcional: 10s explotan</span>
        </label>
      </div>`;
  } else if (draft.mode === "v20_virtue") {
    modeFieldsHtml = `
      <div class="field">
        <label>Dados de Virtud (1–10)</label>
        <input id="d-pool" type="number" min="1" max="10" value="${Math.min(10, draft.pool)}" />
      </div>
      <div class="field">
        <label>Dificultad (habitual: 6)</label>
        <input id="d-diff" type="number" min="2" max="10" value="${Math.max(2, Math.min(10, draft.difficulty || 6))}" />
      </div>`;
  }

  let latestResultHtml = "";
  if (latestRoll && (latestRoll.edition === ed || (ed === "VDA20" && latestRoll.edition === "V20"))) {
    const res = latestRoll.result || {};
    const canWpReroll = res.mode === "v5_pool" && !res.willpower_rerolled && (res.normal_dice || []).length > 0;
    const canApplyRouseHunger = res.mode === "v5_rouse" && !res.is_success && latestRoll.character_id;
    const selCount = ctx.state.selectedNormalIndices.length;

    latestResultHtml = `
      <div style="margin-top:14px">
        <div class="outcome-banner ${escapeHtml(res.outcome || "")}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:1.05rem">${escapeHtml(res.outcome_label || "Resultado")}</strong>
            ${res.successes !== undefined ? `<span class="mono" style="font-size:1rem;font-weight:700">${res.successes} éxito(s)</span>` : ""}
          </div>
          <div class="muted" style="font-size:0.78rem;margin-top:2px">
            ${escapeHtml(latestRoll.character_name || "Tirada")}
            ${latestRoll.label ? ` · ${escapeHtml(latestRoll.label)}` : ""}
            ${res.mode === "v5_pool" ? ` · Dif. ${res.difficulty} · Margen ${res.margin >= 0 ? "+" : ""}${res.margin}` : ""}
            ${res.mode === "v5_pool" && res.critical_pairs > 0 ? ` · +${res.bonus_successes} por Crítico` : ""}
            ${res.mode === "v20_pool" ? ` · Dif. ${res.difficulty} · Brutos ${res.raw_successes}, 1s −${res.ones}${res.auto_successes ? `, Auto +${res.auto_successes}` : ""}` : ""}
          </div>
        </div>

        ${renderDiceChips(latestRoll, {
          interactiveRollId: canWpReroll ? latestRoll.id : null,
          selectedIndices: canWpReroll ? ctx.state.selectedNormalIndices : [],
        })}

        ${canWpReroll ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap">
            <span class="muted" style="font-size:0.74rem">Pulsa hasta 3 dados <strong>normales</strong> para repetir con Voluntad (los rojos de Ansia no se repiten).</span>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              ${latestRoll.character_id ? `<label class="checkbox-row" style="font-size:0.74rem"><input type="checkbox" id="wp-mark-dmg" checked /><span>+1 daño sup. Voluntad</span></label>` : ""}
              <button type="button" class="btn btn-xs btn-gold" id="btn-wp-reroll" ${selCount === 0 ? "disabled" : ""}>
                ↻ Repetir (${selCount}/3)
              </button>
            </div>
          </div>` : ""}

        ${res.willpower_rerolled ? `<div class="muted" style="font-size:0.75rem;margin-top:4px">Repetida con Voluntad (antes: ${res.previous_successes} éxito(s), ${escapeHtml(res.previous_outcome_label || "")}).</div>` : ""}

        ${canApplyRouseHunger ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px">
            <button type="button" class="btn btn-xs btn-crimson" id="btn-apply-hunger" data-char-id="${latestRoll.character_id}">
              +1 Ansia a ${escapeHtml(latestRoll.character_name)}
            </button>
            ${(chars.find((c) => c.id === latestRoll.character_id)?.hunger ?? 0) >= 5 ? `
              <button type="button" class="btn btn-xs btn-danger" id="btn-jump-frenzy">
                ⚠ Ansia 5: ¡Tirar Frenesí de Hambre!
              </button>` : ""}
          </div>` : ""}
      </div>`;
  }

  root.innerHTML = `
    <div class="dice-mode-tabs">${tabsHtml}</div>
    <form id="dice-form" class="form-grid" style="grid-template-columns:repeat(${inDrawer ? 2 : 3}, minmax(0, 1fr))">
      <div class="field" style="grid-column:1 / span ${inDrawer ? 2 : 2}">
        <label>Personaje (opcional)</label>
        <select id="d-char">
          <option value="">— Sin personaje —</option>
          ${chars.map((c) => `<option value="${c.id}" ${String(draft.characterId) === String(c.id) ? "selected" : ""}>${escapeHtml(c.name)} (${ed === "V5" ? `Ansia ${c.hunger}` : `Res. ${c.quick_pool}`})</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Escena (opcional)</label>
        <select id="d-scene">
          <option value="">—</option>
          ${scenes.map((s) => `<option value="${s.id}" ${String(draft.sceneId) === String(s.id) ? "selected" : ""}>S${s.session_number}: ${escapeHtml(s.title)}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label>Motivo / Acción</label>
        <input id="d-label" value="${escapeHtml(draft.label)}" placeholder="Ej: Manipulación + Persuasión, Sigilo..." />
      </div>
      ${modeFieldsHtml}
      <div class="field form-full" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:4px">
        <label class="checkbox-row">
          <input type="checkbox" id="d-secret" ${draft.isSecret ? "checked" : ""} />
          <span>Tirada oculta (Modo Pantalla)</span>
        </label>
        <button type="submit" class="btn btn-crimson">⚄ Lanzar dados</button>
      </div>
    </form>
    ${selectedChar && charAlerts.alerts.length ? `
      <div class="dice-alert-bar">
        <div class="badges">
          ${charAlerts.alerts.map((a) => `<span class="badge badge-${a.level}">${escapeHtml(a.text)}</span>`).join("")}
        </div>
        ${charAlerts.woundPenalty < 0 && (draft.mode === "v5_pool" || draft.mode === "v20_pool") ? `
          <label class="checkbox-row" style="font-size:0.78rem">
            <input type="checkbox" id="d-apply-wound" ${applyPenalty ? "checked" : ""} />
            <span>Aplicar penalizador (${charAlerts.woundPenalty} dados)</span>
          </label>` : ""}
      </div>` : ""}
    ${latestResultHtml}
  `;

  // Cambio de pestaña de modo
  root.querySelectorAll("[data-dmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      draft.mode = btn.dataset.dmode;
      if (inDrawer) ctx.refreshDiceDrawer();
      else ctx.renderActiveView();
    });
  });

  // Autorellenar Ansia / Reserva al elegir personaje
  root.querySelector("#d-char").addEventListener("change", (e) => {
    draft.characterId = e.target.value;
    const ch = chars.find((c) => String(c.id) === e.target.value);
    if (ch) {
      if (draft.mode === "v5_pool") {
        draft.hunger = ch.hunger ?? 1;
        draft.pool = ch.quick_pool || 5;
      } else if (draft.mode === "v5_remorse") {
        draft.pool = Math.max(1, 10 - (ch.humanity ?? 7) - (ch.stains ?? 0));
      } else if (draft.mode === "v20_pool") {
        draft.pool = ch.quick_pool || 5;
      }
      if (inDrawer) ctx.refreshDiceDrawer();
      else ctx.renderActiveView();
    }
  });

  root.querySelector("#d-scene").addEventListener("change", (e) => { draft.sceneId = e.target.value; });
  root.querySelector("#d-label").addEventListener("input", (e) => { draft.label = e.target.value; });
  root.querySelector("#d-secret").addEventListener("change", (e) => { draft.isSecret = e.target.checked; });
  root.querySelector("#d-pool")?.addEventListener("input", (e) => { draft.pool = Number(e.target.value) || 1; });
  root.querySelector("#d-hunger")?.addEventListener("input", (e) => { draft.hunger = Number(e.target.value) || 0; });
  root.querySelector("#d-diff")?.addEventListener("input", (e) => { draft.difficulty = Number(e.target.value) || 1; });
  root.querySelector("#d-auto")?.addEventListener("input", (e) => { draft.autoSuccesses = Number(e.target.value) || 0; });
  root.querySelector("#d-spec")?.addEventListener("change", (e) => { draft.specialty = e.target.checked; });
  root.querySelector("#d-explode")?.addEventListener("change", (e) => { draft.explodeTens = e.target.checked; });
  root.querySelector("#d-reroll-rouse")?.addEventListener("change", (e) => { draft.rerollRouse = e.target.checked; });
  root.querySelector("#d-apply-wound")?.addEventListener("change", (e) => { draft.applyWoundPenalty = e.target.checked; });

  root.querySelector("#btn-jump-frenzy")?.addEventListener("click", () => {
    draft.mode = "v5_frenzy";
    draft.difficulty = 3;
    draft.label = "Frenesí de Hambre";
    if (inDrawer) ctx.refreshDiceDrawer();
    else ctx.renderActiveView();
  });

  // Ejecutar tirada
  root.querySelector("#dice-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      mode: draft.mode,
      character_id: draft.characterId ? Number(draft.characterId) : null,
      scene_id: draft.sceneId ? Number(draft.sceneId) : null,
      label: draft.label.trim(),
      is_secret: draft.isSecret,
    };
    if (draft.mode === "v5_pool") {
      let basePool = Number(root.querySelector("#d-pool").value) || 1;
      if (draft.applyWoundPenalty && charAlerts.woundPenalty < 0) {
        basePool = Math.max(1, basePool + charAlerts.woundPenalty);
      }
      payload.pool = basePool;
      payload.hunger = Number(root.querySelector("#d-hunger").value) || 0;
      payload.difficulty = Number(root.querySelector("#d-diff").value) || 0;
    } else if (draft.mode === "v5_rouse") {
      payload.reroll = root.querySelector("#d-reroll-rouse").checked;
    } else if (draft.mode === "v5_remorse") {
      payload.dice_count = Number(root.querySelector("#d-pool").value) || 1;
    } else if (draft.mode === "v5_frenzy") {
      payload.pool = Number(root.querySelector("#d-pool").value) || 1;
      payload.difficulty = Number(root.querySelector("#d-diff").value) || 2;
    } else if (draft.mode === "v20_pool") {
      let basePool = Number(root.querySelector("#d-pool").value) || 1;
      if (draft.applyWoundPenalty && charAlerts.woundPenalty < 0) {
        basePool = Math.max(1, basePool + charAlerts.woundPenalty);
      }
      payload.pool = basePool;
      payload.difficulty = Number(root.querySelector("#d-diff").value) || 6;
      payload.auto_successes = Number(root.querySelector("#d-auto").value) || 0;
      payload.specialty = root.querySelector("#d-spec").checked;
      payload.explode_tens = root.querySelector("#d-explode").checked;
    } else if (draft.mode === "v20_virtue") {
      payload.pool = Number(root.querySelector("#d-pool").value) || 1;
      payload.difficulty = Number(root.querySelector("#d-diff").value) || 6;
    }

    try {
      const saved = await ctx.api.createRoll(ctx.state.activeChronicleId, payload);
      ctx.state.overview.rolls.unshift(saved);
      ctx.state.selectedRollId = saved.id;
      ctx.state.selectedNormalIndices = [];
      if (inDrawer) ctx.refreshDiceDrawer();
      ctx.renderActiveView();
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Selección de dados normales para repetición con Voluntad
  root.querySelectorAll("[data-reroll-idx]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const idx = Number(chip.dataset.rerollIdx);
      const list = ctx.state.selectedNormalIndices;
      const pos = list.indexOf(idx);
      if (pos >= 0) {
        list.splice(pos, 1);
      } else if (list.length < 3) {
        list.push(idx);
      } else {
        ctx.showToast("Máximo 3 dados normales con Voluntad.", "info");
        return;
      }
      if (inDrawer) ctx.refreshDiceDrawer();
      else ctx.renderActiveView();
    });
  });

  // Ejecutar repetición con Voluntad
  root.querySelector("#btn-wp-reroll")?.addEventListener("click", async () => {
    if (!latestRoll || !ctx.state.selectedNormalIndices.length) return;
    try {
      const updated = await ctx.api.rerollWillpower(latestRoll.id, ctx.state.selectedNormalIndices);
      const pos = ctx.state.overview.rolls.findIndex((r) => r.id === updated.id);
      if (pos >= 0) ctx.state.overview.rolls[pos] = updated;
      ctx.state.selectedNormalIndices = [];
      const markWp = root.querySelector("#wp-mark-dmg")?.checked;
      if (markWp && latestRoll.character_id) {
        const ch = ctx.state.overview.characters.find((c) => c.id === latestRoll.character_id);
        if (ch) {
          const nextSup = Math.min(ch.willpower_max || 6, (ch.willpower_superficial || 0) + 1);
          const upChar = await ctx.api.patchTrackers(ch.id, { willpower_superficial: nextSup });
          const cIdx = ctx.state.overview.characters.findIndex((c) => c.id === ch.id);
          if (cIdx >= 0) ctx.state.overview.characters[cIdx] = upChar;
        }
      }
      ctx.showToast("Tirada repetida con Voluntad.", "success");
      if (inDrawer) ctx.refreshDiceDrawer();
      ctx.renderActiveView();
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Aplicar +1 Ansia tras fallo de Enardecimiento
  root.querySelector("#btn-apply-hunger")?.addEventListener("click", async (e) => {
    const charId = Number(e.currentTarget.dataset.charId);
    const ch = ctx.state.overview.characters.find((c) => c.id === charId);
    if (!ch) return;
    const nextHunger = Math.min(5, (ch.hunger || 0) + 1);
    try {
      const updated = await ctx.api.patchTrackers(charId, { hunger: nextHunger });
      const idx = ctx.state.overview.characters.findIndex((c) => c.id === charId);
      if (idx >= 0) ctx.state.overview.characters[idx] = updated;
      ctx.showToast(`Ansia de ${ch.name} actualizada a ${nextHunger}.`, "success");
      ctx.renderActiveView();
      if (inDrawer) ctx.refreshDiceDrawer();
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });
}

function renderHistoryPanel(root, ctx, { limit = 20 }) {
  const rolls = getRolls().slice(0, limit);
  const items = rolls.length
    ? rolls.map((rl) => {
        const res = rl.result || {};
        return `
          <div class="roll-history-item">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div style="min-width:0">
                <div style="font-size:0.84rem;font-weight:600">
                  ${escapeHtml(rl.character_name || "Tirada")}
                  ${rl.label ? `<span class="muted" style="font-weight:400"> — ${escapeHtml(rl.label)}</span>` : ""}
                </div>
                <div class="badges" style="margin:4px 0">
                  <span class="badge ${res.outcome === "messy_critical" || res.outcome === "bestial_failure" || res.outcome === "botch" ? "badge-crimson" : res.is_success ? "badge-emerald" : "badge"}">${escapeHtml(res.outcome_label || "")}</span>
                  ${res.successes !== undefined ? `<span class="badge mono">${res.successes} éxito(s)</span>` : ""}
                  <span class="badge mono">${rl.edition}</span>
                  ${rl.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:2px;flex-shrink:0">
                <span class="muted mono" style="font-size:0.7rem">${formatTimeShort(rl.created_at)}</span>
                <button class="icon-btn" data-select-roll="${rl.id}" title="Ver / repetir" style="width:24px;height:24px;font-size:0.78rem">◎</button>
                <button class="icon-btn" data-del-roll="${rl.id}" title="Borrar" style="width:24px;height:24px;font-size:0.78rem">✕</button>
              </div>
            </div>
            ${renderDiceChips(rl, { small: true })}
          </div>`;
      }).join("")
    : `<div class="muted" style="font-size:0.84rem">No hay tiradas registradas todavía.</div>`;

  root.innerHTML = `
    <div class="card-header" style="margin-bottom:8px">
      <h3>Historial reciente (${rolls.length})</h3>
    </div>
    ${items}
  `;

  root.querySelectorAll("[data-select-roll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ctx.state.selectedRollId = Number(btn.dataset.selectRoll);
      ctx.state.selectedNormalIndices = [];
      if (ctx.state.diceDrawerOpen) ctx.refreshDiceDrawer();
      if (ctx.state.activeView === "dice") ctx.renderActiveView();
    });
  });

  root.querySelectorAll("[data-del-roll]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.delRoll);
      try {
        await ctx.api.deleteRoll(id);
        ctx.state.overview.rolls = ctx.state.overview.rolls.filter((r) => r.id !== id);
        if (ctx.state.selectedRollId === id) ctx.state.selectedRollId = null;
        if (ctx.state.diceDrawerOpen) ctx.refreshDiceDrawer();
        ctx.renderActiveView();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}
