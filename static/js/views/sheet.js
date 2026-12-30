// Modal: Hoja completa de Atributos, Habilidades, Virtudes y Especialidades (V5 y V20)

import { getEdition } from "../state.js";
import {
  V20_VIRTUES,
  VDA20_ROADS,
  isClassicEdition,
  editionLabel,
  editionBadgeClass,
  getAttributesForEdition,
  getSkillsForEdition,
  normalizeTraits,
  escapeHtml,
  roleLabel,
  formatDots,
  renderCharacterTrackers,
  getCharacterAlerts,
} from "../utils.js";
import { openCharacterModal } from "./characters.js";
import {
  exportCharacterMarkdown,
  downloadTextFile,
  slugFilename,
  printMarkdownPreview,
} from "../export_md.js";

function renderDotTrack(category, name, value, max = 5) {
  let pips = "";
  for (let i = 1; i <= max; i++) {
    const filled = i <= value;
    pips += `<span class="dot-pip ${filled ? "filled" : ""}" data-dot-cat="${category}" data-dot-name="${escapeHtml(name)}" data-dot-val="${i}" title="${escapeHtml(name)}: ${i}"></span>`;
  }
  return `<div class="dot-track">${pips}</div>`;
}

export function openCharacterSheetModal(ctx, characterId) {
  const edition = getEdition();
  let combo = []; // [{ name, value }]

  const renderContent = () => {
    const ch = ctx.state.overview?.characters.find((c) => c.id === characterId);
    if (!ch) return;
    const classic = isClassicEdition(edition);
    const traits = normalizeTraits(ch.traits, edition);
    const attrDefs = getAttributesForEdition(edition);
    const skillDefs = getSkillsForEdition(edition);
    const discs = Array.isArray(ch.disciplines) ? ch.disciplines : [];
    const alerts = getCharacterAlerts(ch, edition).alerts;
    const totalPool = combo.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

    const makeTraitRow = (cat, name, value, isAttr = false) => {
      const selected = combo.some((x) => x.name === name);
      return `
        <div class="trait-row">
          <button type="button" class="trait-pick ${selected ? "selected" : ""}" data-pick-name="${escapeHtml(name)}" data-pick-val="${value}" title="Pulsa para añadir al combinador de tirada">
            ${escapeHtml(name)}
          </button>
          ${renderDotTrack(cat, name, value, isAttr ? 5 : 5)}
        </div>`;
    };

    const attrsHtml = attrDefs.map((col) => `
      <div class="sheet-col">
        <div class="sheet-col-title">${escapeHtml(col.group)}</div>
        ${col.items.map((name) => makeTraitRow("attributes", name, Number(traits.attributes[name] ?? 1), true)).join("")}
      </div>`).join("");

    const skillsHtml = skillDefs.map((col) => `
      <div class="sheet-col">
        <div class="sheet-col-title">${escapeHtml(col.group)}</div>
        ${col.items.map((name) => makeTraitRow("skills", name, Number(traits.skills[name] ?? 0), false)).join("")}
      </div>`).join("");

    const virtuesHtml = classic
      ? `
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>${edition === "VDA20" ? "Virtudes y Camino (Edad Oscura V20)" : "Virtudes (V20)"}</h3>
            ${edition === "VDA20" ? `
              <div style="display:flex;align-items:center;gap:6px">
                <span class="muted" style="font-size:0.76rem">Camino:</span>
                <select id="sheet-road-select" style="background:var(--bg-input);border:1px solid var(--border-gold);color:var(--text);border-radius:6px;padding:3px 8px;font-size:0.8rem">
                  ${VDA20_ROADS.map((r) => `<option value="${escapeHtml(r)}" ${traits.road_name === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                </select>
              </div>` : ""}
          </div>
          <div class="sheet-cols">
            ${V20_VIRTUES.map((v) => `
              <div class="sheet-col">
                ${makeTraitRow("virtues", v, Number(traits.virtues[v] ?? 1), false)}
              </div>`).join("")}
          </div>
        </div>`
      : "";

    const discsHtml = discs.length
      ? `<div class="badges" style="gap:7px">
          ${discs.map((d) => {
            const sel = combo.some((x) => x.name === d.name);
            return `<button type="button" class="trait-chip ${sel ? "selected" : ""}" data-pick-name="${escapeHtml(d.name)}" data-pick-val="${Number(d.level) || 1}" title="Pulsa para añadir ${escapeHtml(d.name)} al combinador">
              ${escapeHtml(d.name)} <span class="dots-text">${formatDots(d.level, 5)}</span>
            </button>`;
          }).join("")}
         </div>`
      : `<span class="muted" style="font-size:0.82rem">Sin disciplinas añadidas. Usa «Editar ficha» para añadirlas.</span>`;

    const specsHtml = traits.specialties.length
      ? traits.specialties.map((sp, idx) => `
          <span class="badge badge-gold" style="gap:5px">
            ${sp.skill ? `<strong>${escapeHtml(sp.skill)}:</strong> ` : ""}${escapeHtml(sp.name)}
            <button type="button" class="spec-del" data-del-spec="${idx}" title="Quitar especialidad">✕</button>
          </span>`).join("")
      : `<span class="muted" style="font-size:0.8rem">Sin especialidades registradas.</span>`;

    const allSkillNames = skillDefs.flatMap((g) => g.items);

    const html = `
      <div class="sheet-wrap">
        <div class="sheet-top">
          <div style="display:flex;gap:12px;align-items:flex-start;min-width:0">
            ${ch.portrait_url ? `<img src="${escapeHtml(ch.portrait_url)}" alt="${escapeHtml(ch.name)}" class="avatar-lg" />` : ""}
            <div>
              <div class="badges" style="margin-bottom:4px">
                <span class="badge ${ch.role === "pc" ? "badge-gold" : ch.role === "antagonist" ? "badge-crimson" : "badge-violet"}">${roleLabel(ch.role)}</span>
                <span class="edition-badge ${editionBadgeClass(edition)}">${editionLabel(edition)}</span>
                ${ch.clan ? `<span class="badge">${escapeHtml(ch.clan)}</span>` : ""}
                ${ch.sect ? `<span class="badge">${escapeHtml(ch.sect)}</span>` : ""}
                ${ch.generation ? `<span class="badge">Gen. ${escapeHtml(ch.generation)}</span>` : ""}
                ${alerts.map((a) => `<span class="badge badge-${a.level}">${escapeHtml(a.text)}</span>`).join("")}
              </div>
              <div class="muted" style="font-size:0.84rem">
                ${ch.concept ? escapeHtml(ch.concept) : "Sin concepto registrado"}
                ${ch.player_name ? ` · <span class="text-gold">Jugador: ${escapeHtml(ch.player_name)}</span>` : ""}
              </div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="sheet-export-md" title="Descargar hoja en Markdown">📄 MD</button>
            <button type="button" class="btn btn-sm" id="sheet-print" title="Vista imprimible / PDF">🖨 Imprimir</button>
            <button type="button" class="btn btn-sm" id="sheet-edit-base">✎ Editar ficha</button>
            <button type="button" class="btn btn-sm btn-ghost" id="sheet-open-ref">📖 Reglas</button>
          </div>
        </div>

        <!-- Combinador directo de tirada -->
        <div class="roll-composer">
          <div class="roll-composer-slots">
            <span class="composer-label">Combinador de tirada:</span>
            <span class="composer-slot ${combo[0] ? "filled" : ""}">
              ${combo[0] ? `${escapeHtml(combo[0].name)} (${combo[0].value})` : "Elige rasgo 1"}
            </span>
            <span class="muted">+</span>
            <span class="composer-slot ${combo[1] ? "filled" : ""}">
              ${combo[1] ? `${escapeHtml(combo[1].name)} (${combo[1].value})` : "Elige rasgo 2"}
            </span>
            <span class="composer-total mono">= ${totalPool} d10</span>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-xs btn-ghost" id="sheet-combo-clear" ${combo.length ? "" : "disabled"}>Limpiar</button>
            <button type="button" class="btn btn-sm btn-crimson" id="sheet-combo-roll" ${totalPool > 0 ? "" : "disabled"}>⚄ Lanzar</button>
          </div>
        </div>

        <!-- Marcadores rápidos -->
        ${renderCharacterTrackers(ch, edition)}

        <!-- Atributos -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>Atributos</h3>
            <span class="muted" style="font-size:0.75rem">Clic en los puntos para editar · clic en el nombre para combinar tirada</span>
          </div>
          <div class="sheet-cols">${attrsHtml}</div>
        </div>

        <!-- Habilidades -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>Habilidades (${classic ? "30" : "27"})</h3>
            <span class="muted" style="font-size:0.75rem">Autoguardado inmediato en SQLite</span>
          </div>
          <div class="sheet-cols">${skillsHtml}</div>
        </div>

        ${virtuesHtml}

        <!-- Disciplinas -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>Disciplinas</h3>
            <span class="muted" style="font-size:0.75rem">Pulsa una disciplina para combinarla con un atributo o habilidad</span>
          </div>
          ${discsHtml}
        </div>

        <!-- Especialidades -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>Especialidades</h3>
          </div>
          <div class="badges" style="margin-bottom:8px">${specsHtml}</div>
          <form id="sheet-spec-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <select id="spec-skill" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem">
              <option value="">General / Otra</option>
              ${allSkillNames.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("")}
            </select>
            <input id="spec-name" type="text" placeholder="Especialidad (ej: Boxeo, Mentiras, Forense...)" style="flex:1;min-width:180px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 10px;font-size:0.84rem" />
            <button type="submit" class="btn btn-sm">+ Añadir</button>
          </form>
        </div>

        <!-- Ventajas / Trasfondos / Defectos -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>Ventajas, Trasfondos y Defectos</h3>
          </div>
          <textarea id="sheet-merits" rows="3" placeholder="Aliados, Contactos, Recursos, Refugio, Rebaño, Defectos...">${escapeHtml(traits.merits_flaws)}</textarea>
          <div style="display:flex;justify-content:flex-end;margin-top:6px">
            <button type="button" class="btn btn-sm btn-gold" id="sheet-save-merits">Guardar Ventajas / Defectos</button>
          </div>
        </div>
      </div>`;

    const bodyEl = document.getElementById("modal-body");
    bodyEl.innerHTML = html;
    bindEvents(bodyEl, ch, traits);
  };

  const updateLocalChar = (updated) => {
    const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
    if (idx >= 0) ctx.state.overview.characters[idx] = updated;
  };

  const bindEvents = (root, ch, traits) => {
    // Editar ficha base
    root.querySelector("#sheet-edit-base")?.addEventListener("click", () => {
      openCharacterModal(ctx, ch, ch.role);
    });

    // Exportar MD e imprimir
    root.querySelector("#sheet-export-md")?.addEventListener("click", () => {
      const md = exportCharacterMarkdown(ch, edition, ctx.state.hideSecrets);
      downloadTextFile(`hoja-${slugFilename(ch.name)}.md`, md);
      ctx.showToast("Hoja exportada a Markdown.", "success");
    });

    root.querySelector("#sheet-print")?.addEventListener("click", () => {
      const md = exportCharacterMarkdown(ch, edition, ctx.state.hideSecrets);
      const ok = printMarkdownPreview(ch.name, md);
      if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
    });

    // Abrir referencia
    root.querySelector("#sheet-open-ref")?.addEventListener("click", () => {
      ctx.closeModal();
      ctx.navigate("reference");
    });

    // Clic en puntos de atributos, habilidades y virtudes
    root.querySelectorAll("[data-dot-cat]").forEach((pip) => {
      pip.addEventListener("click", async () => {
        const cat = pip.dataset.dotCat;
        const name = pip.dataset.dotName;
        const clickedVal = Number(pip.dataset.dotVal);
        const currentVal = Number(traits[cat]?.[name] ?? (cat === "attributes" ? 1 : 0));
        const nextVal = clickedVal === currentVal ? Math.max(cat === "attributes" ? 0 : 0, currentVal - 1) : clickedVal;

        try {
          const updated = await ctx.api.patchTraits(ch.id, { [cat]: { [name]: nextVal } });
          updateLocalChar(updated);
          // Si estaba en el combinador, actualizar su valor
          const cIdx = combo.findIndex((x) => x.name === name);
          if (cIdx >= 0) combo[cIdx].value = nextVal;
          renderContent();
          ctx.renderActiveView();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    // Seleccionar rasgo en el combinador de tirada
    root.querySelectorAll("[data-pick-name]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.pickName;
        const value = Number(btn.dataset.pickVal) || 0;
        const existingIdx = combo.findIndex((x) => x.name === name);
        if (existingIdx >= 0) {
          combo.splice(existingIdx, 1);
        } else if (combo.length < 2) {
          combo.push({ name, value });
        } else {
          combo[1] = { name, value };
        }
        renderContent();
      });
    });

    root.querySelector("#sheet-combo-clear")?.addEventListener("click", () => {
      combo = [];
      renderContent();
    });

    root.querySelector("#sheet-combo-roll")?.addEventListener("click", () => {
      const total = combo.reduce((sum, x) => sum + (Number(x.value) || 0), 0);
      if (total <= 0) return;
      const label = combo.map((x) => x.name).join(" + ");
      ctx.openDiceDrawer({
        mode: edition === "V5" ? "v5_pool" : "v20_pool",
        characterId: String(ch.id),
        pool: total,
        hunger: edition === "V5" ? (ch.hunger ?? 0) : 0,
        difficulty: edition === "V5" ? 3 : 6,
        label,
      });
    });

    // Selector de Camino (VDA20)
    root.querySelector("#sheet-road-select")?.addEventListener("change", async (e) => {
      try {
        const updated = await ctx.api.patchTraits(ch.id, { road_name: e.target.value });
        updateLocalChar(updated);
        ctx.renderActiveView();
        ctx.showToast(`Camino actualizado: ${e.target.value}`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    // Añadir especialidad
    root.querySelector("#sheet-spec-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const sk = root.querySelector("#spec-skill").value;
      const nm = root.querySelector("#spec-name").value.trim();
      if (!nm) return;
      const nextSpecs = [...traits.specialties, { skill: sk, name: nm }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { specialties: nextSpecs });
        updateLocalChar(updated);
        renderContent();
        ctx.showToast("Especialidad añadida.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    // Quitar especialidad
    root.querySelectorAll("[data-del-spec]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.delSpec);
        const nextSpecs = traits.specialties.filter((_, i) => i !== idx);
        try {
          const updated = await ctx.api.patchTraits(ch.id, { specialties: nextSpecs });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    // Guardar Ventajas / Defectos
    root.querySelector("#sheet-save-merits")?.addEventListener("click", async () => {
      const val = root.querySelector("#sheet-merits").value.trim();
      try {
        const updated = await ctx.api.patchTraits(ch.id, { merits_flaws: val });
        updateLocalChar(updated);
        ctx.showToast("Ventajas y Defectos guardados.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    // Trackers interactivos dentro del modal de hoja
    root.querySelectorAll("[data-tracker-box], [data-tracker-set], [data-tracker-delta], [data-tracker-reset]").forEach((el) => {
      el.addEventListener("click", async () => {
        const cur = ctx.state.overview.characters.find((c) => c.id === ch.id);
        if (!cur) return;
        let patch = null;
        if (el.dataset.trackerBox === "health") {
          const max = Math.max(1, cur.health_max || 7);
          let agg = cur.health_aggravated || 0;
          let sup = cur.health_superficial || 0;
          let bash = cur.health_bashing || 0;
          if (edition === "V5") {
            if (agg + sup < max) sup += 1;
            else if (sup > 0) { sup -= 1; agg += 1; }
            else { sup = 0; agg = 0; }
            patch = { health_superficial: sup, health_aggravated: agg };
          } else {
            if (agg + sup + bash < max) bash += 1;
            else if (bash > 0) { bash -= 1; sup += 1; }
            else if (sup > 0) { sup -= 1; agg += 1; }
            else { bash = 0; sup = 0; agg = 0; }
            patch = { health_bashing: bash, health_superficial: sup, health_aggravated: agg };
          }
        } else if (el.dataset.trackerBox === "willpower") {
          const max = Math.max(1, cur.willpower_max || 6);
          let agg = cur.willpower_aggravated || 0;
          let sup = cur.willpower_superficial || 0;
          if (agg + sup < max) sup += 1;
          else if (sup > 0) { sup -= 1; agg += 1; }
          else { sup = 0; agg = 0; }
          patch = { willpower_superficial: sup, willpower_aggravated: agg };
        } else if (el.dataset.trackerSet) {
          patch = { [el.dataset.trackerSet]: Number(el.dataset.value) };
        } else if (el.dataset.trackerDelta) {
          const f = el.dataset.trackerDelta;
          const max = f === "blood_pool" ? (cur.blood_pool_max || 50) : 10;
          patch = { [f]: Math.max(0, Math.min(max, Number(cur[f] || 0) + Number(el.dataset.delta))) };
        } else if (el.dataset.trackerReset === "health") {
          patch = { health_superficial: 0, health_aggravated: 0, health_bashing: 0 };
        } else if (el.dataset.trackerReset === "willpower") {
          patch = { willpower_superficial: 0, willpower_aggravated: 0 };
        }
        if (!patch) return;
        try {
          const updated = await ctx.api.patchTrackers(cur.id, patch);
          updateLocalChar(updated);
          renderContent();
          ctx.renderActiveView();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
  };

  const initialChar = ctx.state.overview?.characters.find((c) => c.id === characterId);
  if (!initialChar) return;
  ctx.openModal(`Hoja completa — ${initialChar.name}`, "", {
    onMount: () => {
      document.getElementById("modal-card").classList.add("modal-wide");
      renderContent();
    },
  });
}
