// Vista: Gestor de Combate, Iniciativa y Turnos (V5 / V20 / VDA20)

import { getEdition, getCharacters } from "../state.js";
import {
  escapeHtml,
  roleLabel,
  getCharacterAlerts,
  renderCharacterTrackers,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openQuickNpcModal } from "../npc_templates.js";

export function renderCombatView(container, ctx) {
  const edition = getEdition();
  const { chronicle } = ctx.state.overview;
  const entries = [...(ctx.state.overview.combat_entries || [])]
    .sort((a, b) => (b.initiative - a.initiative) || (a.sort_order - b.sort_order) || (a.id - b.id));
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));
  const chars = getCharacters({ includeHidden: true });
  const round = chronicle.combat_round || 1;
  const turnIdx = entries.length ? Math.min(entries.length - 1, chronicle.combat_turn_index || 0) : 0;

  const listHtml = entries.length
    ? entries.map((ent, idx) => {
        const ch = ent.character_id ? charMap.get(ent.character_id) : null;
        const isCurrent = idx === turnIdx;
        const alerts = ch ? getCharacterAlerts(ch, edition) : { alerts: [], woundPenalty: 0 };
        const roleCls = ent.role === "pc" ? "badge-gold" : ent.role === "antagonist" ? "badge-crimson" : "badge-violet";

        return `
          <article class="card combat-card ${isCurrent ? "active-turn" : ""} ${ent.acted ? "acted" : ""}">
            <div class="combat-row-top">
              <div class="combat-init-box">
                <label class="muted" style="font-size:0.65rem;text-transform:uppercase">Inic.</label>
                <input type="number" class="init-input mono" data-init-id="${ent.id}" value="${ent.initiative}" />
              </div>

              <div style="min-width:0;flex:1">
                <div class="badges" style="margin-bottom:3px">
                  ${isCurrent ? `<span class="badge badge-crimson">▶ Turno actual</span>` : ""}
                  <span class="badge ${roleCls}">${roleLabel(ent.role)}</span>
                  ${edition !== "V5" && ent.celerity_actions > 0 ? `<span class="badge badge-amber">Celeridad +${ent.celerity_actions}</span>` : ""}
                  ${alerts.alerts.map((a) => `<span class="badge badge-${a.level}">${escapeHtml(a.text)}</span>`).join("")}
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  ${ch?.portrait_url ? `<img src="${escapeHtml(ch.portrait_url)}" alt="" class="avatar-xs" />` : ""}
                  <h3 style="font-size:1.02rem">${ch
                    ? `<button type="button" class="link-btn" data-open-sheet="${ch.id}">${escapeHtml(ent.name)}</button>`
                    : escapeHtml(ent.name)}</h3>
                </div>
                ${ent.notes ? `<div class="muted" style="font-size:0.78rem;margin-top:2px">${escapeHtml(ent.notes)}</div>` : ""}
              </div>

              <div class="card-actions" style="flex-wrap:wrap">
                <label class="checkbox-row" style="font-size:0.78rem;margin-right:4px">
                  <input type="checkbox" data-acted-id="${ent.id}" ${ent.acted ? "checked" : ""} />
                  <span>Actuó</span>
                </label>
                ${ch ? `<button class="btn btn-xs btn-gold" data-open-sheet="${ch.id}" title="Abrir hoja">📋</button>` : ""}
                <button class="btn btn-xs btn-crimson" data-combat-roll="${ent.id}" title="Tirar dados">⚄</button>
                <button class="icon-btn" data-combat-edit="${ent.id}" title="Editar nota/celeridad">✎</button>
                <button class="icon-btn" data-combat-del="${ent.id}" title="Quitar del combate">🗑</button>
              </div>
            </div>

            ${ch ? renderCharacterTrackers(ch, edition, { compact: true }) : ""}
          </article>`;
      }).join("")
    : `<div class="empty-state">
         <h3>Sin combatientes en la escena</h3>
         <p>Añade personajes de la crónica o enemigos improvisados para gestionar iniciativa, turnos y daño.</p>
       </div>`;

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Combate y Turnos</h1>
        <div class="view-header-sub">
          ${edition === "V5"
            ? "V5: gestiona el conflicto (orientativamente 3 turnos), Deterioro (−2) y daño directo."
            : `${edition}: iniciativa (1d10 + Destreza + Astucia − heridas), acciones de Celeridad y penalizadores automáticos.`}
        </div>
      </div>
      <div class="combat-round-bar">
        <span class="badge badge-gold mono" style="font-size:0.86rem;padding:6px 11px">
          ${edition === "V5" ? `Turno ${round}` : `Asalto ${round}`}${edition === "V5" && round >= 3 ? " · valorar cierre" : ""}
        </span>
        <button class="btn btn-sm" id="btn-prev-turn" ${entries.length ? "" : "disabled"}>◀ Anterior</button>
        <button class="btn btn-sm btn-crimson" id="btn-next-turn" ${entries.length ? "" : "disabled"}>Siguiente ▶</button>
      </div>
    </div>

    <div class="toolbar" style="justify-content:space-between">
      <form id="combat-add-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select id="cb-char">
          <option value="">— Combatiente personalizado —</option>
          ${chars.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${roleLabel(c.role)})</option>`).join("")}
        </select>
        <input id="cb-name" type="text" placeholder="Nombre (si es nuevo)" style="width:170px" />
        <input id="cb-init" type="number" value="0" placeholder="Inic." style="width:74px" title="Iniciativa inicial" />
        <button type="submit" class="btn btn-sm btn-crimson">+ Añadir</button>
      </form>

      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-gold" id="btn-spawn-masillas">⚡ Invocar masillas</button>
        <button class="btn btn-sm" id="btn-add-pcs">⊕ Añadir PJs</button>
        <button class="btn btn-sm" id="btn-roll-init" ${entries.length ? "" : "disabled"}>⚄ Tirar iniciativa a todos</button>
        <button class="btn btn-sm btn-danger" id="btn-clear-combat" ${entries.length ? "" : "disabled"}>Limpiar combate</button>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:10px">${listHtml}</div>
  `;

  // Añadir combatiente
  container.querySelector("#combat-add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const charId = container.querySelector("#cb-char").value;
    const name = container.querySelector("#cb-name").value.trim();
    const initVal = Number(container.querySelector("#cb-init").value) || 0;
    if (!charId && !name) {
      ctx.showToast("Elige un personaje o escribe un nombre.", "error");
      return;
    }
    try {
      await ctx.api.createCombatEntry(ctx.state.activeChronicleId, {
        character_id: charId ? Number(charId) : null,
        name,
        initiative: initVal,
      });
      await ctx.reloadOverview();
      renderCombatView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Invocar masillas directamente al combate
  container.querySelector("#btn-spawn-masillas").addEventListener("click", () => {
    openQuickNpcModal(ctx, { addToCombat: true });
  });

  // Añadir todos los PJs
  container.querySelector("#btn-add-pcs").addEventListener("click", async () => {
    const existingIds = new Set(entries.map((e) => e.character_id).filter(Boolean));
    const pcs = ctx.state.overview.characters.filter((c) => c.role === "pc" && !existingIds.has(c.id));
    if (!pcs.length) {
      ctx.showToast("Todos los PJs ya están en el combate.", "info");
      return;
    }
    try {
      for (const pc of pcs) {
        await ctx.api.createCombatEntry(ctx.state.activeChronicleId, { character_id: pc.id, initiative: 0 });
      }
      await ctx.reloadOverview();
      renderCombatView(container, ctx);
      ctx.showToast(`${pcs.length} PJ(s) añadidos.`, "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Tirar iniciativa a todos
  container.querySelector("#btn-roll-init").addEventListener("click", async () => {
    try {
      await ctx.api.rollAllCombat(ctx.state.activeChronicleId, edition !== "V5");
      await ctx.reloadOverview();
      renderCombatView(container, ctx);
      ctx.showToast("Iniciativas lanzadas y ordenadas.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Limpiar combate
  container.querySelector("#btn-clear-combat").addEventListener("click", async () => {
    if (!confirm("¿Vaciar toda la lista de combate y reiniciar los asaltos?")) return;
    try {
      await ctx.api.clearCombat(ctx.state.activeChronicleId);
      await ctx.reloadOverview();
      renderCombatView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  // Turno anterior / siguiente
  const stepTurn = async (delta) => {
    if (!entries.length) return;
    let nextIdx = turnIdx + delta;
    let nextRound = round;
    let resetActed = false;
    if (nextIdx >= entries.length) {
      nextIdx = 0;
      nextRound += 1;
      resetActed = true;
    } else if (nextIdx < 0) {
      nextIdx = Math.max(0, entries.length - 1);
      nextRound = Math.max(1, round - 1);
    }
    try {
      await ctx.api.patchCombatState(ctx.state.activeChronicleId, {
        combat_round: nextRound,
        combat_turn_index: nextIdx,
        reset_acted: resetActed,
      });
      await ctx.reloadOverview();
      renderCombatView(container, ctx);
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  };
  container.querySelector("#btn-prev-turn").addEventListener("click", () => stepTurn(-1));
  container.querySelector("#btn-next-turn").addEventListener("click", () => stepTurn(1));

  // Editar iniciativa en línea
  container.querySelectorAll("[data-init-id]").forEach((inp) => {
    inp.addEventListener("change", async () => {
      try {
        await ctx.api.updateCombatEntry(Number(inp.dataset.initId), { initiative: Number(inp.value) || 0 });
        await ctx.reloadOverview();
        renderCombatView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Marcar actuó
  container.querySelectorAll("[data-acted-id]").forEach((chk) => {
    chk.addEventListener("change", async () => {
      try {
        await ctx.api.updateCombatEntry(Number(chk.dataset.actedId), { acted: chk.checked });
        await ctx.reloadOverview();
        renderCombatView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Abrir hoja
  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });

  // Tirar con combatiente
  container.querySelectorAll("[data-combat-roll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ent = entries.find((e) => e.id === Number(btn.dataset.combatRoll));
      if (!ent) return;
      const ch = ent.character_id ? charMap.get(ent.character_id) : null;
      ctx.openDiceDrawer({
        mode: edition === "V5" ? "v5_pool" : "v20_pool",
        characterId: ch ? String(ch.id) : "",
        pool: ch ? (ch.quick_pool || 5) : 5,
        hunger: ch && edition === "V5" ? (ch.hunger ?? 0) : 0,
        difficulty: edition === "V5" ? 3 : 6,
        label: `Combate: ${ent.name}`,
      });
    });
  });

  // Editar nota / celeridad
  container.querySelectorAll("[data-combat-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ent = entries.find((e) => e.id === Number(btn.dataset.combatEdit));
      if (!ent) return;
      ctx.openModal(`Editar: ${ent.name}`, `
        <form id="cb-edit-form" class="form-grid">
          <div class="field">
            <label>Nombre</label>
            <input id="cbe-name" value="${escapeHtml(ent.name)}" required />
          </div>
          <div class="field">
            <label>Iniciativa</label>
            <input id="cbe-init" type="number" value="${ent.initiative}" />
          </div>
          <div class="field">
            <label>Acciones extra Celeridad</label>
            <input id="cbe-cel" type="number" min="0" max="10" value="${ent.celerity_actions || 0}" />
          </div>
          <div class="field form-full">
            <label>Estado táctico / notas (cobertura, arma, efecto…)</label>
            <textarea id="cbe-notes" rows="2">${escapeHtml(ent.notes)}</textarea>
          </div>
          <div class="form-footer form-full">
            <button type="button" class="btn" id="cbe-cancel">Cancelar</button>
            <button type="submit" class="btn btn-crimson">Guardar</button>
          </div>
        </form>`, {
        onMount: (root) => {
          root.querySelector("#cbe-cancel").addEventListener("click", ctx.closeModal);
          root.querySelector("#cb-edit-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
              await ctx.api.updateCombatEntry(ent.id, {
                name: root.querySelector("#cbe-name").value.trim(),
                initiative: Number(root.querySelector("#cbe-init").value) || 0,
                celerity_actions: Number(root.querySelector("#cbe-cel").value) || 0,
                notes: root.querySelector("#cbe-notes").value.trim(),
              });
              ctx.closeModal();
              await ctx.reloadOverview();
              renderCombatView(container, ctx);
            } catch (err) {
              ctx.showToast(err.message, "error");
            }
          });
        },
      });
    });
  });

  // Eliminar
  container.querySelectorAll("[data-combat-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await ctx.api.deleteCombatEntry(Number(btn.dataset.combatDel));
        await ctx.reloadOverview();
        renderCombatView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}
