// Modal: Hoja completa de Atributos, Habilidades, Virtudes y Especialidades (V5 y V20)

import { getEdition } from "../state.js";
import {
  V20_VIRTUES,
  ADVANTAGE_KINDS,
  isClassicEdition,
  getPathsForEdition,
  getAdvantageCatalog,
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
  calculateXpCost,
  getTraitValue,
} from "../utils.js";
import { openCharacterModal } from "./characters.js";
import { saveCharacterAsTemplate } from "../npc_templates.js";
import {
  exportCharacterMarkdown,
  downloadTextFile,
  slugFilename,
  printCharacterSheet,
} from "../export_md.js";
import { openBeastCheckModal } from "../beast_checks.js";
import { openSurvivalModal } from "../survival_guide.js";
import { openKeyPointModal } from "./keypoints.js";
import { openLocationDetailModal } from "./locations.js";
import { DISCIPLINES_SUMMARY, THAUMATURGY_PATHS, RITUALS_SUMMARY } from "../reference_data.js";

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
  let advDraft = { kind: "Trasfondo", name: "", rating: 1, notes: "" };
  let activeTab = "sheet"; // "sheet" | "history"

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

    const pathsList = getPathsForEdition(edition);
    const currentRoad = traits.road_name || (edition === "VDA20" ? "Camino de la Humanidad" : "Humanidad");
    const isCustomRoad = classic && currentRoad && !pathsList.includes(currentRoad);

    const virtuesHtml = classic
      ? `
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>${edition === "VDA20" ? "Virtudes y Camino (Edad Oscura V20)" : "Virtudes y Senda (V20)"}</h3>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="muted" style="font-size:0.76rem">${edition === "VDA20" ? "Camino:" : "Humanidad / Senda:"}</span>
              <select id="sheet-road-select" style="background:var(--bg-input);border:1px solid var(--border-gold);color:var(--text);border-radius:6px;padding:3px 8px;font-size:0.8rem">
                ${pathsList.map((r) => `<option value="${escapeHtml(r)}" ${currentRoad === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                ${isCustomRoad ? `<option value="${escapeHtml(currentRoad)}" selected>${escapeHtml(currentRoad)} (personalizada)</option>` : ""}
                <option value="__custom__">✎ Otra (personalizada)…</option>
              </select>
            </div>
          </div>
          <div class="sheet-cols">
            ${V20_VIRTUES.map((v) => `
              <div class="sheet-col">
                ${makeTraitRow("virtues", v, Number(traits.virtues[v] ?? 1), false)}
              </div>`).join("")}
          </div>
        </div>`
      : "";

    const advCatalog = getAdvantageCatalog(edition, advDraft.kind);
    const renderAdvDots = (idx, rating) => {
      let out = "";
      for (let i = 1; i <= 5; i++) {
        out += `<span class="dot-pip ${i <= rating ? "filled" : ""}" data-adv-rate="${idx}" data-adv-val="${i}" title="Puntuación: ${i}"></span>`;
      }
      return `<div class="dot-track">${out}</div>`;
    };
    const renderDraftAdvDots = (rating) => {
      let out = "";
      for (let i = 1; i <= 5; i++) {
        out += `<span class="dot-pip ${i <= rating ? "filled" : ""}" data-adv-draft-val="${i}" title="Valor ${i}"></span>`;
      }
      return `<div class="dot-track">${out}</div>`;
    };
    const advKindBadge = (kind) => {
      if (kind === "Defecto") return "badge-crimson";
      if (kind === "Trasfondo") return "badge-gold";
      return "badge-emerald";
    };
    const advRowsHtml = traits.advantages.length
      ? `<div class="adv-list">
          ${traits.advantages.map((a, idx) => `
            <div class="adv-row">
              <div class="adv-main">
                <span class="badge ${advKindBadge(a.kind)}">${escapeHtml(a.kind)}</span>
                <strong>${escapeHtml(a.name)}</strong>
                ${a.notes ? `<span class="muted" style="font-size:0.78rem">— ${escapeHtml(a.notes)}</span>` : ""}
              </div>
              <div class="adv-controls">
                ${renderAdvDots(idx, a.rating)}
                <button type="button" class="icon-btn" data-del-adv="${idx}" title="Quitar" style="width:24px;height:24px">✕</button>
              </div>
            </div>`).join("")}
         </div>`
      : `<div class="muted" style="font-size:0.8rem;margin-bottom:8px">Sin ventajas, trasfondos ni defectos estructurados todavía.</div>`;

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
            <button type="button" class="btn btn-sm" id="sheet-spotlight" title="Proyectar como personaje hablante en /mesa">📺 Proyectar</button>
            <button type="button" class="btn btn-sm" id="sheet-vitae" title="Despertar, Curación, Fuego/Sol y Diablerie">🩸 Vitae</button>
            <button type="button" class="btn btn-sm" id="sheet-beast" title="Tirar Frenesí, Rötschreck o Remordimiento">🔥 Bestia</button>
            <button type="button" class="btn btn-sm btn-gold" id="sheet-save-tpl" title="Guardar esta ficha como plantilla reutilizable">★ Plantilla</button>
            <button type="button" class="btn btn-sm" id="sheet-export-md" title="Descargar hoja en Markdown">📄 MD</button>
            <button type="button" class="btn btn-sm" id="sheet-print" title="Vista imprimible / PDF">🖨 Imprimir</button>
            <button type="button" class="btn btn-sm" id="sheet-edit-base">✎ Editar ficha</button>
            <button type="button" class="btn btn-sm btn-ghost" id="sheet-open-ref">📖 Reglas</button>
          </div>
        </div>

        <div class="dice-mode-tabs sheet-tabs" style="margin:8px 0 12px">
          <button type="button" class="dice-tab ${activeTab === "sheet" ? "active" : ""}" data-sheet-tab="sheet">📋 Ficha y Rasgos</button>
          <button type="button" class="dice-tab ${activeTab === "history" ? "active" : ""}" data-sheet-tab="history">📜 Historial y Apariciones</button>
        </div>

        ${activeTab === "history" ? renderHistoryTab(ch, ctx, edition) : `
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
          ${renderPowersAndRitualsBlock(traits, edition)}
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
            <h3>Ventajas, Trasfondos y Defectos (${editionLabel(edition)})</h3>
            <span class="muted" style="font-size:0.75rem">Elige del manual o escribe un nombre propio · valor 1–5</span>
          </div>
          ${advRowsHtml}
          <form id="sheet-adv-form" class="adv-builder">
            <select id="adv-kind" title="Tipo">
              ${ADVANTAGE_KINDS.map((k) => `<option value="${escapeHtml(k)}" ${advDraft.kind === k ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
            </select>
            <select id="adv-preset" title="Catálogo del manual">
              <option value="">Elegir del manual…</option>
              ${advCatalog.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("")}
            </select>
            <input id="adv-name" type="text" placeholder="Nombre (manual o personalizado)" value="${escapeHtml(advDraft.name)}" />
            <div class="adv-draft-rating">
              <span class="muted" style="font-size:0.74rem">Nivel:</span>
              ${renderDraftAdvDots(advDraft.rating)}
              <span class="mono text-gold" id="adv-rating-num" style="font-size:0.8rem">${advDraft.rating}</span>
            </div>
            <input id="adv-notes" type="text" placeholder="Notas opcionales" value="${escapeHtml(advDraft.notes)}" />
            <button type="submit" class="btn btn-sm btn-gold">+ Añadir</button>
          </form>
          <details ${traits.merits_flaws ? "open" : ""} style="margin-top:10px">
            <summary class="muted" style="font-size:0.78rem;cursor:pointer">Notas libres / texto heredado de Ventajas y Defectos</summary>
            <textarea id="sheet-merits" rows="2" style="margin-top:6px" placeholder="Notas adicionales o texto previo...">${escapeHtml(traits.merits_flaws)}</textarea>
            <div style="display:flex;justify-content:flex-end;margin-top:6px">
              <button type="button" class="btn btn-xs btn-gold" id="sheet-save-merits">Guardar notas</button>
            </div>
          </details>
        </div>

        <!-- Equipo, Armas y Armadura -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>🗡 Equipo, Armas y Armadura</h3>
          </div>
          ${traits.gear.length ? `
            <table class="disc-table" style="margin-bottom:8px">
              <thead><tr><th>Objeto / Arma</th><th>Tipo</th><th>Daño / Valor</th><th>Notas</th><th style="width:32px"></th></tr></thead>
              <tbody>
                ${traits.gear.map((g, i) => `
                  <tr>
                    <td><strong>${escapeHtml(g.name)}</strong></td>
                    <td class="muted">${escapeHtml(g.kind || "Equipo")}</td>
                    <td class="mono text-gold">${escapeHtml(g.rating || "—")}</td>
                    <td class="muted" style="font-size:0.76rem">${escapeHtml(g.notes || "")}</td>
                    <td><button type="button" class="icon-btn" data-del-gear="${i}" style="width:24px;height:24px">✕</button></td>
                  </tr>`).join("")}
              </tbody>
            </table>` : `<div class="muted" style="font-size:0.8rem;margin-bottom:8px">Sin armas ni equipo registrado.</div>`}
          <form id="sheet-gear-form" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <input id="gr-name" type="text" placeholder="Nombre (ej: Espada larga, Pistola 9mm, Chaleco)" style="flex:1;min-width:160px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <select id="gr-kind" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem">
              <option>Arma</option><option>Armadura</option><option>Equipo</option><option>Reliquia</option>
            </select>
            <input id="gr-rating" type="text" placeholder="Daño / Prot. (ej: +2 letal)" style="width:130px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <input id="gr-notes" type="text" placeholder="Notas" style="width:140px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <button type="submit" class="btn btn-sm">+ Añadir</button>
          </form>
        </div>

        <!-- Refugios, Ghouls y Contactos -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>🏰 Refugios, Ghouls y Contactos</h3>
          </div>
          ${traits.retainers.length ? `
            <table class="disc-table" style="margin-bottom:8px">
              <thead><tr><th>Nombre</th><th>Rol / Tipo</th><th>Nivel</th><th>Notas</th><th style="width:32px"></th></tr></thead>
              <tbody>
                ${traits.retainers.map((r, i) => `
                  <tr>
                    <td><strong>${escapeHtml(r.name)}</strong></td>
                    <td class="muted">${escapeHtml(r.role || "Ghoul")}</td>
                    <td class="dots-text">${formatDots(r.rating || 1, 5)}</td>
                    <td class="muted" style="font-size:0.76rem">${escapeHtml(r.notes || "")}</td>
                    <td><button type="button" class="icon-btn" data-del-ret="${i}" style="width:24px;height:24px">✕</button></td>
                  </tr>`).join("")}
              </tbody>
            </table>` : `<div class="muted" style="font-size:0.8rem;margin-bottom:8px">Sin refugios ni retenedores registrados.</div>`}
          <form id="sheet-ret-form" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <input id="rt-name" type="text" placeholder="Nombre (ej: Refugio de Atocha, Pedro)" style="flex:1;min-width:160px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <select id="rt-role" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem">
              <option>Ghoul</option><option>Refugio</option><option>Contacto</option><option>Aliado</option><option>Rebaño</option><option>Criado</option>
            </select>
            <input id="rt-rating" type="number" min="1" max="5" value="1" title="Nivel (1-5)" style="width:60px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <input id="rt-notes" type="text" placeholder="Notas" style="width:150px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:6px 8px;font-size:0.82rem" />
            <button type="submit" class="btn btn-sm">+ Añadir</button>
          </form>
        </div>

        <!-- Experiencia (PX) y Calculadora -->
        <div class="sheet-section">
          <div class="sheet-section-header">
            <h3>⭐ Experiencia (PX) y Calculadora (${editionLabel(edition)})</h3>
            <div class="badges">
              <span class="badge badge-gold mono">Total: ${traits.xp_total}</span>
              <span class="badge mono">Gastados: ${traits.xp_spent}</span>
              <span class="badge ${traits.xp_total - traits.xp_spent >= 0 ? "badge-emerald" : "badge-crimson"} mono">Disponibles: ${traits.xp_total - traits.xp_spent}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
            <button type="button" class="btn btn-xs btn-gold" data-xp-add="1">+1 PX</button>
            <button type="button" class="btn btn-xs btn-gold" data-xp-add="2">+2 PX</button>
            <button type="button" class="btn btn-xs btn-gold" data-xp-add="3">+3 PX</button>
            <button type="button" class="btn btn-xs" data-xp-add="5">+5 PX</button>
            <button type="button" class="btn btn-xs btn-ghost" id="btn-xp-set-total">Fijar total…</button>
          </div>
          <form id="sheet-xp-calc-form" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px 10px;border-radius:6px;background:rgba(0,0,0,0.22);border:1px solid var(--border)">
            <select id="xpc-type" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:5px 8px;font-size:0.8rem">
              <option value="attribute">Atributo</option>
              <option value="skill">Habilidad</option>
              <option value="specialty">Especialidad</option>
              <option value="disc_clan">Disciplina de clan</option>
              <option value="disc_out">Disciplina ajena</option>
              <option value="disc_caitiff">Disciplina Caitiff</option>
              ${edition === "V5"
                ? `<option value="blood_potency">Potencia de Sangre</option><option value="ritual">Ritual / Fórmula</option><option value="advantage">Ventaja (por punto)</option>`
                : `<option value="willpower">Fuerza de Voluntad</option><option value="humanity">Humanidad / Camino</option><option value="virtue">Virtud</option>`}
            </select>
            <label class="muted" style="font-size:0.76rem">de</label>
            <input id="xpc-from" type="number" min="0" max="9" value="2" style="width:54px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:5px 6px;font-size:0.8rem" />
            <label class="muted" style="font-size:0.76rem">a</label>
            <input id="xpc-to" type="number" min="1" max="10" value="3" style="width:54px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:5px 6px;font-size:0.8rem" />
            <span class="badge badge-gold mono" id="xpc-result">Coste: ${calculateXpCost(edition, "attribute", 2, 3)} PX</span>
            <input id="xpc-desc" type="text" placeholder="Concepto (ej: Dominación 3)" style="flex:1;min-width:140px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:5px 8px;font-size:0.8rem" />
            <button type="submit" class="btn btn-xs btn-crimson">Registrar gasto</button>
          </form>
          ${traits.xp_log.length ? `
            <div style="margin-top:8px;max-height:140px;overflow-y:auto">
              ${traits.xp_log.slice().reverse().map((entry, idx) => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;padding:4px 0;border-bottom:1px solid var(--border)">
                  <span><span class="muted mono">${escapeHtml(entry.date || "")}</span> ${escapeHtml(entry.description)}</span>
                  <span class="mono text-crimson">${entry.cost > 0 ? `−${entry.cost}` : `+${Math.abs(entry.cost)}`} PX</span>
                </div>`).join("")}
            </div>` : ""}
        </div>`}
      </div>`;

    const bodyEl = document.getElementById("modal-body");
    bodyEl.innerHTML = html;
    bindEvents(bodyEl, ch, traits);
  };

  const renderPowersAndRitualsBlock = (traits, ed) => {
    const discCat = DISCIPLINES_SUMMARY[ed] || DISCIPLINES_SUMMARY.V5 || [];
    const pathCat = THAUMATURGY_PATHS[ed] || [];
    const ritCat = RITUALS_SUMMARY[ed] || RITUALS_SUMMARY.V5 || [];
    const powerOpts = discCat.flatMap((d) => (d.powers || []).map((p) => ({
      key: `${d.name}|${p.level}|${p.name}|${p.roll || ""}|${p.attr || ""}|${p.trait || ""}`,
      label: `${d.name} Nv.${p.level} — ${p.name}`,
    })));
    const pathOpts = pathCat.flatMap((d) => (d.powers || []).map((p) => ({
      key: `Senda: ${d.name}|${p.level}|${p.name}|${p.roll || ""}|${p.attr || ""}|${p.trait || ""}`,
      label: `${d.name} Nv.${p.level} — ${p.name}`,
    })));
    const ritOpts = ritCat.map((r) => ({
      key: `${r.tradition}|${r.level}|${r.name}|${r.roll || ""}|${r.attr || ""}|${r.trait || ""}`,
      label: `${r.tradition} Nv.${r.level} — ${r.name}`,
    }));
    return `
      <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px">
        <div style="font-size:0.82rem;font-weight:700;color:var(--gold);margin-bottom:6px">Poderes y Rituales elegidos (${traits.powers.length + traits.rituals.length})</div>
        ${traits.powers.length || traits.rituals.length ? `
          <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px">
            ${traits.powers.map((p, i) => `
              <div class="power-row">
                <div style="min-width:0;flex:1">
                  <span class="badge badge-violet">${escapeHtml(p.discipline || "Poder")} Nv.${p.level}</span>
                  <strong>${escapeHtml(p.name)}</strong>
                  ${p.roll ? `<span class="muted" style="font-size:0.76rem"> · ${escapeHtml(p.roll)}</span>` : ""}
                </div>
                <div class="card-actions">
                  <button type="button" class="btn btn-xs btn-crimson" data-roll-power="${i}" title="Tirar poder">⚄</button>
                  <button type="button" class="icon-btn" data-del-power="${i}" style="width:22px;height:22px;font-size:0.7rem" title="Quitar">✕</button>
                </div>
              </div>`).join("")}
            ${traits.rituals.map((r, i) => `
              <div class="power-row">
                <div style="min-width:0;flex:1">
                  <span class="badge badge-gold">${escapeHtml(r.tradition || "Ritual")} Nv.${r.level}</span>
                  <strong>${escapeHtml(r.name)}</strong>
                  ${r.roll ? `<span class="muted" style="font-size:0.76rem"> · ${escapeHtml(r.roll)}</span>` : ""}
                </div>
                <div class="card-actions">
                  <button type="button" class="btn btn-xs btn-crimson" data-roll-ritual="${i}" title="Tirar ritual">⚄</button>
                  <button type="button" class="icon-btn" data-del-ritual="${i}" style="width:22px;height:22px;font-size:0.7rem" title="Quitar">✕</button>
                </div>
              </div>`).join("")}
          </div>` : `<div class="muted" style="font-size:0.78rem;margin-bottom:6px">Añade poderes concretos, sendas taumatúrgicas o rituales para tirarlos en 1 clic.</div>`}
        <div class="power-add-grid">
          <select id="pw-preset" data-no-dirty>
            <option value="">+ Añadir poder / senda taumatúrgica…</option>
            <optgroup label="Disciplinas">
              ${powerOpts.map((o) => `<option value="${escapeHtml(o.key)}">${escapeHtml(o.label)}</option>`).join("")}
            </optgroup>
            ${pathOpts.length ? `<optgroup label="Sendas Taumatúrgicas / Ramas">
              ${pathOpts.map((o) => `<option value="${escapeHtml(o.key)}">${escapeHtml(o.label)}</option>`).join("")}
            </optgroup>` : ""}
          </select>
          <select id="rt-preset" data-no-dirty>
            <option value="">+ Añadir ritual / ceremonia…</option>
            ${ritOpts.map((o) => `<option value="${escapeHtml(o.key)}">${escapeHtml(o.label)}</option>`).join("")}
          </select>
          <form id="pw-custom-form" style="display:flex;gap:5px;flex-wrap:wrap">
            <input id="pw-c-disc" type="text" placeholder="Disciplina / Senda" style="width:130px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 7px;font-size:0.78rem" />
            <input id="pw-c-lvl" type="number" min="1" max="10" value="1" style="width:48px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 6px;font-size:0.78rem" />
            <input id="pw-c-name" type="text" placeholder="Poder / senda personalizada" style="flex:1;min-width:140px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 7px;font-size:0.78rem" />
            <input id="pw-c-roll" type="text" placeholder="Tirada (opcional)" style="width:140px;background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:4px 7px;font-size:0.78rem" />
            <button type="submit" class="btn btn-xs btn-gold">+ Guardar</button>
          </form>
        </div>
      </div>`;
  };

  const renderHistoryTab = (ch, ctxObj, ed) => {
    const ov = ctxObj.state.overview || {};
    const hideSec = ctxObj.state.hideSecrets;
    const scenes = (ov.scenes || []).filter(
      (s) => (s.character_ids || []).includes(ch.id) && (!hideSec || !s.is_secret),
    );
    const kps = (ov.key_points || []).filter(
      (k) => (k.character_ids || []).includes(ch.id) && (!hideSec || (!k.is_secret && k.visibility !== "Oculto")),
    );
    const charMap = new Map((ov.characters || []).map((c) => [c.id, c]));
    const rels = (ov.relationships || []).filter(
      (r) => (r.source_id === ch.id || r.target_id === ch.id) && (!hideSec || !r.is_secret),
    );
    const bonds = (ov.blood_bonds || []).filter(
      (b) => (b.thrall_id === ch.id || b.regnant_id === ch.id) && (!hideSec || !b.is_secret),
    );
    const rolls = (ov.rolls || []).filter(
      (r) => r.character_id === ch.id && (!hideSec || !r.is_secret),
    ).slice(0, 8);
    const hunts = (ov.hunt_logs || []).filter((h) => h.character_id === ch.id).slice(0, 6);
    const locations = (ov.locations || []).filter(
      (l) => (l.character_ids || []).includes(ch.id) && (!hideSec || !l.is_secret),
    );

    return `
      <div class="grid-2" style="gap:12px">
        <div class="sheet-section" style="margin:0">
          <h3>❖ Escenas donde aparece (${scenes.length})</h3>
          ${scenes.length ? `
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
              ${scenes.map((sc) => `
                <button type="button" class="hist-link-row" data-hist-scene="${sc.id}">
                  <span><strong>${escapeHtml(sc.title)}</strong><div class="muted" style="font-size:0.75rem">Sesión ${sc.session_number} #${sc.scene_order || 1} · ${escapeHtml(sc.location || sc.scene_type)}</div></span>
                  <span class="badge">${escapeHtml(sc.status)}</span>
                </button>`).join("")}
            </div>` : `<div class="muted" style="font-size:0.8rem;margin-top:6px">No aparece asignado a ninguna escena todavía.</div>`}
        </div>

        <div class="sheet-section" style="margin:0">
          <h3>✦ Puntos clave y Prestaciones (${kps.length})</h3>
          ${kps.length ? `
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
              ${kps.map((k) => `
                <button type="button" class="hist-link-row" data-hist-kp="${k.id}">
                  <span><strong>${escapeHtml(k.title)}</strong><div class="muted" style="font-size:0.75rem">${escapeHtml(k.category)} · ${escapeHtml(k.visibility)}</div></span>
                  <span class="badge badge-gold">${escapeHtml(k.importance)}</span>
                </button>`).join("")}
            </div>` : `<div class="muted" style="font-size:0.8rem;margin-top:6px">Sin puntos clave ni prestaciones vinculados.</div>`}
        </div>

        <div class="sheet-section" style="margin:0">
          <h3>☍ Relaciones y Vínculos (${rels.length + bonds.length})</h3>
          ${(rels.length || bonds.length) ? `
            <ul style="margin:8px 0 0 16px;padding:0;font-size:0.82rem">
              ${rels.map((r) => {
                const other = charMap.get(r.source_id === ch.id ? r.target_id : r.source_id);
                return `<li style="margin-bottom:4px"><strong>${escapeHtml(other?.name || "—")}</strong> — <span class="badge">${escapeHtml(r.rel_type)}</span>${r.label ? ` ${escapeHtml(r.label)}` : ""}</li>`;
              }).join("")}
              ${bonds.map((b) => {
                const isThrall = b.thrall_id === ch.id;
                const other = charMap.get(isThrall ? b.regnant_id : b.thrall_id);
                return `<li style="margin-bottom:4px">${isThrall ? "Vinculado a" : "Regente de"} <strong>${escapeHtml(other?.name || "—")}</strong> <span class="badge badge-crimson">Nv.${b.bond_level}</span></li>`;
              }).join("")}
            </ul>` : `<div class="muted" style="font-size:0.8rem;margin-top:6px">Sin relaciones registradas.</div>`}
        </div>

        <div class="sheet-section" style="margin:0">
          <h3>⚄ Últimas tiradas (${rolls.length})</h3>
          ${rolls.length ? `
            <div style="display:flex;flex-direction:column;gap:5px;margin-top:8px;font-size:0.79rem">
              ${rolls.map((rl) => `
                <div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)">
                  <span>${escapeHtml(rl.label || rl.mode)}</span>
                  <span class="badge ${rl.result?.is_success ? "badge-emerald" : "badge-crimson"}">${escapeHtml(rl.result?.outcome_label || "—")} (${rl.result?.successes ?? 0})</span>
                </div>`).join("")}
            </div>` : `<div class="muted" style="font-size:0.8rem;margin-top:6px">Sin tiradas registradas.</div>`}
          ${hunts.length ? `
            <h3 style="margin-top:12px">🩸 Cazas recientes (${hunts.length})</h3>
            <div style="display:flex;flex-direction:column;gap:4px;margin-top:6px;font-size:0.78rem">
              ${hunts.map((h) => `
                <div style="display:flex;justify-content:space-between;gap:6px;padding:3px 0;border-bottom:1px solid var(--border)">
                  <span>${escapeHtml(h.domain_name || h.method || "Caza")}${h.resonance ? ` · ${escapeHtml(h.resonance)}` : ""}</span>
                  <span class="badge ${h.success ? "badge-emerald" : "badge-crimson"}">${h.success ? "Éxito" : "Fallo"}</span>
                </div>`).join("")}
            </div>` : ""}
        </div>

        <div class="sheet-section" style="margin:0;grid-column:1 / -1">
          <h3>📍 Lugares relacionados (${locations.length})</h3>
          ${locations.length ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin-top:8px">
              ${locations.map((loc) => `
                <button type="button" class="hist-link-row" data-hist-location="${loc.id}">
                  <span><strong>${escapeHtml(loc.name)}</strong><div class="muted" style="font-size:0.74rem">${escapeHtml(loc.location_type || "Lugar")}${loc.address_area ? ` · ${escapeHtml(loc.address_area)}` : ""}</div></span>
                  <span class="badge badge-gold">📍</span>
                </button>`).join("")}
            </div>` : `<div class="muted" style="font-size:0.8rem;margin-top:6px">No aparece vinculado a ningún lugar todavía.</div>`}
        </div>
      </div>`;
  };

  const updateLocalChar = (updated) => {
    const idx = ctx.state.overview.characters.findIndex((c) => c.id === updated.id);
    if (idx >= 0) ctx.state.overview.characters[idx] = updated;
  };

  const bindEvents = (root, ch, traits) => {
    // Pestañas Ficha / Historial
    root.querySelectorAll("[data-sheet-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.sheetTab;
        renderContent();
      });
    });

    // Proyectar personaje hablante en /mesa
    root.querySelector("#sheet-spotlight")?.addEventListener("click", async () => {
      try {
        const up = await ctx.api.patchSpotlight(ctx.state.activeChronicleId, {
          kind: "character",
          title: ch.name,
          subtitle: [ch.clan || roleLabel(ch.role), ch.alias ? `«${ch.alias}»` : ""].filter(Boolean).join(" · "),
          caption: ch.concept || "",
          image_url: ch.portrait_url || "",
        });
        ctx.state.overview.chronicle = { ...ctx.state.overview.chronicle, ...up };
        ctx.updateSpotlightPill();
        ctx.showToast(`${ch.name} proyectado en /mesa.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    // Asistente de Vitae / Supervivencia y Diablerie
    root.querySelector("#sheet-vitae")?.addEventListener("click", () => {
      openSurvivalModal(ctx, { characterId: String(ch.id) });
    });

    // Asistente de Bestia (Frenesí / Rötschreck / Remordimiento)
    root.querySelector("#sheet-beast")?.addEventListener("click", () => {
      openBeastCheckModal(ctx, { characterId: String(ch.id) });
    });

    // Poderes y Rituales concretos en la ficha
    root.querySelector("#pw-preset")?.addEventListener("change", async (e) => {
      const val = e.target.value;
      if (!val) return;
      const [discipline, lvlStr, name, roll, attr, trait] = val.split("|");
      const next = [...traits.powers, { discipline, level: Number(lvlStr) || 1, name, roll, attr, trait, notes: "" }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { powers: next });
        updateLocalChar(updated);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelector("#rt-preset")?.addEventListener("change", async (e) => {
      const val = e.target.value;
      if (!val) return;
      const [tradition, lvlStr, name, roll, attr, trait] = val.split("|");
      const next = [...traits.rituals, { tradition, level: Number(lvlStr) || 1, name, roll, attr, trait, notes: "" }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { rituals: next });
        updateLocalChar(updated);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelector("#pw-custom-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = root.querySelector("#pw-c-name").value.trim();
      if (!name) return;
      const next = [...traits.powers, {
        discipline: root.querySelector("#pw-c-disc").value.trim() || "Disciplina",
        level: Number(root.querySelector("#pw-c-lvl").value) || 1,
        name,
        roll: root.querySelector("#pw-c-roll").value.trim(),
        attr: "",
        trait: "",
        notes: "",
      }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { powers: next });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelectorAll("[data-del-power]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = traits.powers.filter((_, i) => i !== Number(btn.dataset.delPower));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { powers: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
    root.querySelectorAll("[data-del-ritual]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = traits.rituals.filter((_, i) => i !== Number(btn.dataset.delRitual));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { rituals: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
    root.querySelectorAll("[data-roll-power]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = traits.powers[Number(btn.dataset.rollPower)];
        if (!p) return;
        const pool = (p.attr ? getTraitValue(ch, p.attr, edition) : 0) + (p.trait ? getTraitValue(ch, p.trait, edition) : 0);
        const isThaumPath = /^(Senda:|Vía |Koldunismo:)/i.test(p.discipline || "");
        ctx.openDiceDrawer({
          characterId: String(ch.id),
          pool: pool > 0 ? pool : (ch.quick_pool || 5),
          hunger: edition === "V5" ? (ch.hunger ?? 0) : 0,
          difficulty: edition === "V5" ? 3 : (isThaumPath ? Math.min(9, (Number(p.level) || 1) + 3) : 6),
          label: `${p.discipline}: ${p.name}`,
        });
      });
    });
    root.querySelectorAll("[data-roll-ritual]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = traits.rituals[Number(btn.dataset.rollRitual)];
        if (!r) return;
        const pool = (r.attr ? getTraitValue(ch, r.attr, edition) : 0) + (r.trait ? getTraitValue(ch, r.trait, edition) : 0);
        ctx.openDiceDrawer({
          characterId: String(ch.id),
          pool: pool > 0 ? pool : (ch.quick_pool || 5),
          hunger: edition === "V5" ? (ch.hunger ?? 0) : 0,
          difficulty: edition === "V5" ? Math.min(6, r.level + 1) : Math.min(9, r.level + 3),
          label: `Ritual: ${r.name}`,
        });
      });
    });

    // Enlaces del historial
    root.querySelectorAll("[data-hist-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = Number(btn.dataset.histScene);
        ctx.closeModal();
        ctx.openLiveScene(sid);
      });
    });
    root.querySelectorAll("[data-hist-kp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kp = ctx.state.overview.key_points.find((k) => k.id === Number(btn.dataset.histKp));
        if (kp) openKeyPointModal(ctx, kp);
      });
    });
    root.querySelectorAll("[data-hist-location]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLocationDetailModal(ctx, Number(btn.dataset.histLocation));
      });
    });

    // Guardar como plantilla reutilizable
    root.querySelector("#sheet-save-tpl")?.addEventListener("click", () => saveCharacterAsTemplate(ctx, ch));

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
      const ok = printCharacterSheet(
        ch,
        edition,
        ctx.state.hideSecrets,
        ctx.state.overview?.chronicle?.title || "",
      );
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

    // Selector de Senda / Camino (V20 y VDA20) con opción personalizada
    root.querySelector("#sheet-road-select")?.addEventListener("change", async (e) => {
      let chosen = e.target.value;
      if (chosen === "__custom__") {
        const custom = prompt(
          edition === "VDA20" ? "Nombre del Camino personalizado:" : "Nombre de la Senda personalizada:",
          traits.road_name || "",
        );
        if (!custom || !custom.trim()) {
          renderContent();
          return;
        }
        chosen = custom.trim();
      }
      try {
        const updated = await ctx.api.patchTraits(ch.id, { road_name: chosen });
        updateLocalChar(updated);
        renderContent();
        ctx.renderActiveView();
        ctx.showToast(`${edition === "VDA20" ? "Camino actualizado" : "Senda actualizada"}: ${chosen}`, "success");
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
        ctx.setModalDirty(false);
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

    // Constructor estructurado de Ventajas, Trasfondos y Defectos (1–5)
    root.querySelector("#adv-kind")?.addEventListener("change", (e) => {
      advDraft.kind = e.target.value;
      advDraft.name = root.querySelector("#adv-name")?.value || "";
      advDraft.notes = root.querySelector("#adv-notes")?.value || "";
      renderContent();
    });
    root.querySelector("#adv-preset")?.addEventListener("change", (e) => {
      if (e.target.value) {
        advDraft.name = e.target.value;
        const nameInp = root.querySelector("#adv-name");
        if (nameInp) nameInp.value = e.target.value;
      }
    });
    root.querySelectorAll("[data-adv-draft-val]").forEach((pip) => {
      pip.addEventListener("click", () => {
        advDraft.rating = Number(pip.dataset.advDraftVal);
        advDraft.name = root.querySelector("#adv-name")?.value || advDraft.name;
        advDraft.notes = root.querySelector("#adv-notes")?.value || advDraft.notes;
        root.querySelectorAll("[data-adv-draft-val]").forEach((p) => {
          p.classList.toggle("filled", Number(p.dataset.advDraftVal) <= advDraft.rating);
        });
        const numEl = root.querySelector("#adv-rating-num");
        if (numEl) numEl.textContent = String(advDraft.rating);
      });
    });
    root.querySelector("#sheet-adv-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = root.querySelector("#adv-name").value.trim();
      if (!name) {
        ctx.showToast("Elige un elemento del manual o escribe un nombre.", "error");
        return;
      }
      const next = [
        ...traits.advantages,
        {
          kind: root.querySelector("#adv-kind").value,
          name,
          rating: Math.max(1, Math.min(5, advDraft.rating || 1)),
          notes: root.querySelector("#adv-notes").value.trim(),
        },
      ];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { advantages: next });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        advDraft = { kind: advDraft.kind, name: "", rating: 1, notes: "" };
        renderContent();
        ctx.showToast(`${name} añadido.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelectorAll("[data-adv-rate]").forEach((pip) => {
      pip.addEventListener("click", async () => {
        const idx = Number(pip.dataset.advRate);
        const val = Math.max(1, Math.min(5, Number(pip.dataset.advVal) || 1));
        const next = traits.advantages.map((a, i) => (i === idx ? { ...a, rating: val } : a));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { advantages: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
    root.querySelectorAll("[data-del-adv]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = traits.advantages.filter((_, i) => i !== Number(btn.dataset.delAdv));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { advantages: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    // Guardar notas libres heredadas de Ventajas / Defectos
    root.querySelector("#sheet-save-merits")?.addEventListener("click", async () => {
      const val = root.querySelector("#sheet-merits").value.trim();
      try {
        const updated = await ctx.api.patchTraits(ch.id, { merits_flaws: val });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        ctx.showToast("Notas guardadas.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    // Equipo y armas
    root.querySelector("#sheet-gear-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = root.querySelector("#gr-name").value.trim();
      if (!name) return;
      const next = [...traits.gear, {
        name,
        kind: root.querySelector("#gr-kind").value,
        rating: root.querySelector("#gr-rating").value.trim(),
        notes: root.querySelector("#gr-notes").value.trim(),
      }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { gear: next });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelectorAll("[data-del-gear]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = traits.gear.filter((_, i) => i !== Number(btn.dataset.delGear));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { gear: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    // Refugios, Ghouls y Contactos
    root.querySelector("#sheet-ret-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = root.querySelector("#rt-name").value.trim();
      if (!name) return;
      const next = [...traits.retainers, {
        name,
        role: root.querySelector("#rt-role").value,
        rating: Number(root.querySelector("#rt-rating").value) || 1,
        notes: root.querySelector("#rt-notes").value.trim(),
      }];
      try {
        const updated = await ctx.api.patchTraits(ch.id, { retainers: next });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
    root.querySelectorAll("[data-del-ret]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = traits.retainers.filter((_, i) => i !== Number(btn.dataset.delRet));
        try {
          const updated = await ctx.api.patchTraits(ch.id, { retainers: next });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    // Experiencia (PX) y calculadora
    root.querySelectorAll("[data-xp-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const add = Number(btn.dataset.xpAdd);
        const today = new Date().toISOString().slice(0, 10);
        try {
          const updated = await ctx.api.patchTraits(ch.id, {
            xp_total: (traits.xp_total || 0) + add,
            xp_log: [...traits.xp_log, { date: today, cost: -add, description: `Ganados ${add} PX` }],
          });
          updateLocalChar(updated);
          renderContent();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
    root.querySelector("#btn-xp-set-total")?.addEventListener("click", async () => {
      const val = prompt("Total de PX acumulados del personaje:", String(traits.xp_total || 0));
      if (val === null) return;
      const num = Math.max(0, Number(val) || 0);
      try {
        const updated = await ctx.api.patchTraits(ch.id, { xp_total: num });
        updateLocalChar(updated);
        renderContent();
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });

    const updateXpPreview = () => {
      const t = root.querySelector("#xpc-type").value;
      const f = Number(root.querySelector("#xpc-from").value) || 0;
      const to = Math.max(f + 1, Number(root.querySelector("#xpc-to").value) || (f + 1));
      const cost = calculateXpCost(edition, t, f, to);
      root.querySelector("#xpc-result").textContent = `Coste: ${cost} PX`;
      return { t, f, to, cost };
    };
    root.querySelector("#xpc-type")?.addEventListener("change", updateXpPreview);
    root.querySelector("#xpc-from")?.addEventListener("input", updateXpPreview);
    root.querySelector("#xpc-to")?.addEventListener("input", updateXpPreview);
    root.querySelector("#sheet-xp-calc-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const { t, f, to, cost } = updateXpPreview();
      const labelEl = root.querySelector("#xpc-type");
      const typeLabel = labelEl.options[labelEl.selectedIndex]?.text || t;
      const desc = root.querySelector("#xpc-desc").value.trim() || `${typeLabel} (${f} → ${to})`;
      const today = new Date().toISOString().slice(0, 10);
      try {
        const updated = await ctx.api.patchTraits(ch.id, {
          xp_spent: (traits.xp_spent || 0) + cost,
          xp_log: [...traits.xp_log, { date: today, cost, description: desc }],
        });
        updateLocalChar(updated);
        ctx.setModalDirty(false);
        renderContent();
        ctx.showToast(`Registrado gasto de ${cost} PX.`, "success");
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
          const delta = Number(el.dataset.delta);
          const min = f === "willpower_max" || f === "health_max" ? 1 : 0;
          const max = f === "blood_pool" ? (cur.blood_pool_max || 50) : f === "willpower_max" ? 15 : 10;
          patch = { [f]: Math.max(min, Math.min(max, Number(cur[f] || 0) + delta)) };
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
