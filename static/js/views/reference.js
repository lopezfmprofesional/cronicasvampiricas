// Vista: Consultor rápido de Tiradas de Acciones y Resumen de Disciplinas

import { getEdition, getCharacters } from "../state.js";
import { ACTION_CATEGORIES, ACTION_ROLLS, DISCIPLINES_SUMMARY, THAUMATURGY_PATHS, RITUALS_SUMMARY, ROAD_AURAS_TABLE, ROAD_VIRTUES_GUIDE } from "../reference_data.js";
import { escapeHtml, getTraitValue, isClassicEdition, editionLabel } from "../utils.js";

const refState = {
  tab: "actions", // "actions" | "disciplines" | "thaumaturgy" | "rituals"
  search: "",
  category: "",
  characterId: "",
  discFilter: "",
  pathFilter: "",
  ritualTradFilter: "",
  ritualLevelFilter: "",
};

function _norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function calcPool(ch, attr, skillOrTrait, edition) {
  if (!ch || (!attr && !skillOrTrait)) return null;
  const parts = [];
  let total = 0;
  if (attr) {
    const val = getTraitValue(ch, attr, edition);
    parts.push(`${attr} (${val})`);
    total += val;
  }
  if (skillOrTrait) {
    const val = getTraitValue(ch, skillOrTrait, edition);
    parts.push(`${skillOrTrait} (${val})`);
    total += val;
  }
  if (total <= 0) return null;
  return { total, text: `${parts.join(" + ")} = ${total} d10` };
}

export function renderReferenceView(container, ctx) {
  const edition = getEdition();
  const chars = getCharacters({ includeHidden: true });
  const selectedChar = chars.find((c) => String(c.id) === String(refState.characterId)) || null;
  const q = _norm(refState.search.trim());

  let contentHtml = "";

  if (refState.tab === "actions") {
    const classic = isClassicEdition(edition);
    const items = ACTION_ROLLS.filter((a) => {
      if (Array.isArray(a.editions) && !a.editions.includes(edition)) return false;
      if (refState.category && a.category !== refState.category) return false;
      if (q) {
        const info = edition === "VDA20" ? (a.vda20 || a.v20) : edition === "V20" ? a.v20 : a.v5;
        if (!info) return false;
        const hay = _norm(`${a.title} ${a.category} ${a.keywords} ${info.poolText} ${info.note || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!items.length) {
      contentHtml = `<div class="empty-state"><h3>Sin coincidencias</h3><p>Prueba con palabras como «pelear», «perseguir», «mentir», «sigilo», «cazar» o «frenesí».</p></div>`;
    } else {
      contentHtml = `
        <div class="grid-cards">
          ${items.map((a) => {
            const info = edition === "VDA20" ? (a.vda20 || a.v20) : edition === "V20" ? a.v20 : a.v5;
            const calc = calcPool(selectedChar, info.attr, info.skill, edition);
            return `
              <article class="card ref-card">
                <div class="card-header" style="margin-bottom:6px">
                  <div>
                    <span class="badge badge-gold" style="margin-bottom:4px">${escapeHtml(a.category)}</span>
                    <h3 style="font-size:0.98rem">${escapeHtml(a.title)}</h3>
                  </div>
                  <button
                    class="btn btn-xs btn-crimson"
                    data-ref-roll-title="${escapeHtml(a.title)}"
                    data-ref-roll-pool="${calc ? calc.total : (selectedChar?.quick_pool || 5)}"
                    data-ref-roll-diff="${classic ? (info.difficulty || 6) : 3}"
                    title="Abrir lanzador de dados"
                  >⚄ Tirar</button>
                </div>
                <div class="ref-formula mono">${escapeHtml(info.poolText)}</div>
                <div class="muted" style="font-size:0.78rem;margin:4px 0">
                  ${edition === "V5"
                    ? `<strong>Oposición / Dif.:</strong> ${escapeHtml(info.opposed || "Según situación")}`
                    : `<strong>Dificultad típica:</strong> ${escapeHtml(String(info.difficulty || 6))}`}
                </div>
                ${calc ? `<div class="ref-calc mono">${escapeHtml(selectedChar.name)}: ${escapeHtml(calc.text)}</div>` : ""}
                ${info.note ? `<p class="soft" style="font-size:0.8rem;margin:4px 0 0">${escapeHtml(info.note)}</p>` : ""}
              </article>`;
          }).join("")}
        </div>`;
    }
  } else if (refState.tab === "disciplines") {
    const discList = DISCIPLINES_SUMMARY[edition] || [];
    const filteredDiscs = discList.filter((d) => {
      if (refState.discFilter && d.name !== refState.discFilter) return false;
      if (q) {
        const powerText = d.powers.map((p) => `${p.name} ${p.roll} ${p.effect}`).join(" ");
        const hay = _norm(`${d.name} ${d.clans} ${d.summary} ${powerText}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filteredDiscs.length) {
      contentHtml = `<div class="empty-state"><h3>Sin disciplinas coincidentes</h3><p>Limpia el filtro para ver todas las disciplinas de ${edition}.</p></div>`;
    } else {
      contentHtml = `
        <div class="grid-2" style="align-items:start">
          ${filteredDiscs.map((d) => `
            <article class="card ref-card">
              <div class="card-header" style="margin-bottom:6px">
                <div>
                  <h3 style="font-size:1.05rem;color:var(--gold)">${escapeHtml(d.name)}</h3>
                  <div class="muted" style="font-size:0.76rem">${escapeHtml(d.clans)} — ${escapeHtml(d.summary)}</div>
                </div>
              </div>
              <table class="disc-table">
                <thead>
                  <tr>
                    <th style="width:28px">Niv</th>
                    <th>Poder</th>
                    <th>Qué se tira</th>
                    <th style="width:52px"></th>
                  </tr>
                </thead>
                <tbody>
                  ${d.powers.map((p) => {
                    const calc = calcPool(selectedChar, p.attr, p.trait, edition);
                    const hasRoll = Boolean(p.attr || p.trait);
                    return `
                      <tr>
                        <td class="mono text-gold">${p.level}</td>
                        <td>
                          <strong>${escapeHtml(p.name)}</strong>
                          <div class="muted" style="font-size:0.73rem">${escapeHtml(p.effect)}</div>
                        </td>
                        <td>
                          <div class="mono" style="font-size:0.76rem">${escapeHtml(p.roll)}</div>
                          <div class="muted" style="font-size:0.71rem">Coste: ${escapeHtml(p.cost)}</div>
                          ${calc ? `<div class="ref-calc-mini mono">${escapeHtml(calc.text)}</div>` : ""}
                        </td>
                        <td style="text-align:right">
                          ${hasRoll ? `<button class="btn btn-xs btn-crimson" data-ref-roll-title="${escapeHtml(d.name)}: ${escapeHtml(p.name)}" data-ref-roll-pool="${calc ? calc.total : (selectedChar?.quick_pool || 5)}" data-ref-roll-diff="${isClassicEdition(edition) ? 6 : 3}" title="Lanzar">⚄</button>` : ""}
                        </td>
                      </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </article>`).join("")}
        </div>`;
    }
  } else if (refState.tab === "thaumaturgy") {
    const pathList = THAUMATURGY_PATHS[edition] || [];
    const filteredPaths = pathList.filter((d) => {
      if (refState.pathFilter && d.name !== refState.pathFilter) return false;
      if (q) {
        const powerText = d.powers.map((p) => `${p.name} ${p.roll} ${p.effect}`).join(" ");
        const hay = _norm(`${d.name} ${d.tradition || ""} ${d.summary} ${powerText}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filteredPaths.length) {
      contentHtml = `<div class="empty-state"><h3>Sin sendas coincidentes</h3><p>Limpia el filtro para ver todas las sendas de ${editionLabel(edition)}.</p></div>`;
    } else {
      contentHtml = `
        <div class="grid-2" style="align-items:start">
          ${filteredPaths.map((d) => `
            <article class="card ref-card">
              <div class="card-header" style="margin-bottom:6px">
                <div>
                  <span class="badge badge-gold" style="margin-bottom:4px">${escapeHtml(d.tradition || "Taumaturgia")}</span>
                  <h3 style="font-size:1.05rem;color:var(--gold)">${escapeHtml(d.name)}</h3>
                  <div class="muted" style="font-size:0.76rem">${escapeHtml(d.summary)}</div>
                </div>
              </div>
              <table class="disc-table">
                <thead>
                  <tr>
                    <th style="width:28px">Niv</th>
                    <th>Poder</th>
                    <th>Qué se tira</th>
                    <th style="width:52px"></th>
                  </tr>
                </thead>
                <tbody>
                  ${d.powers.map((p) => {
                    const calc = calcPool(selectedChar, p.attr, p.trait, edition);
                    const hasRoll = Boolean(p.attr || p.trait);
                    const diff = isClassicEdition(edition) ? Math.min(9, p.level + 3) : 3;
                    return `
                      <tr>
                        <td class="mono text-gold">${p.level}</td>
                        <td>
                          <strong>${escapeHtml(p.name)}</strong>
                          <div class="muted" style="font-size:0.73rem">${escapeHtml(p.effect)}</div>
                        </td>
                        <td>
                          <div class="mono" style="font-size:0.76rem">${escapeHtml(p.roll)}</div>
                          <div class="muted" style="font-size:0.71rem">Coste: ${escapeHtml(p.cost)}</div>
                          ${calc ? `<div class="ref-calc-mini mono">${escapeHtml(calc.text)}</div>` : ""}
                        </td>
                        <td style="text-align:right">
                          ${hasRoll ? `<button class="btn btn-xs btn-crimson" data-ref-roll-title="${escapeHtml(d.name)}: ${escapeHtml(p.name)}" data-ref-roll-pool="${calc ? calc.total : (selectedChar?.quick_pool || 5)}" data-ref-roll-diff="${diff}" title="Lanzar">⚄</button>` : ""}
                        </td>
                      </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </article>`).join("")}
        </div>`;
    }
  } else {
    const rituals = (RITUALS_SUMMARY[edition] || []).filter((r) => {
      if (refState.ritualTradFilter && r.tradition !== refState.ritualTradFilter) return false;
      if (refState.ritualLevelFilter && String(r.level) !== String(refState.ritualLevelFilter)) return false;
      if (!q) return true;
      return _norm(`${r.name} ${r.tradition} ${r.roll} ${r.effect}`).includes(q);
    });
    const showRoads = isClassicEdition(edition);

    contentHtml = `
      <div class="grid-${showRoads ? 2 : 1}" style="align-items:start;gap:16px">
        <article class="card ref-card">
          <div class="card-header" style="margin-bottom:8px">
            <h3>Rituales esenciales (${editionLabel(edition)})</h3>
          </div>
          <table class="disc-table">
            <thead>
              <tr><th style="width:28px">Niv</th><th>Ritual / Tradición</th><th>Qué se tira</th><th style="width:48px"></th></tr>
            </thead>
            <tbody>
              ${rituals.map((r) => {
                const calc = calcPool(selectedChar, r.attr, r.trait, edition);
                return `
                  <tr>
                    <td class="mono text-gold">${r.level}</td>
                    <td>
                      <strong>${escapeHtml(r.name)}</strong>
                      <div class="muted" style="font-size:0.72rem">${escapeHtml(r.tradition)} — ${escapeHtml(r.effect)}</div>
                    </td>
                    <td>
                      <div class="mono" style="font-size:0.75rem">${escapeHtml(r.roll)}</div>
                      ${calc ? `<div class="ref-calc-mini mono">${escapeHtml(calc.text)}</div>` : ""}
                    </td>
                    <td style="text-align:right">
                      <button class="btn btn-xs btn-crimson" data-ref-roll-title="${escapeHtml(r.name)}" data-ref-roll-pool="${calc ? calc.total : (selectedChar?.quick_pool || 5)}" data-ref-roll-diff="${isClassicEdition(edition) ? (r.level + 3) : (r.level + 1)}" title="Tirar ritual">⚄</button>
                    </td>
                  </tr>`;
              }).join("") || `<tr><td colspan="4" class="muted">Sin rituales que coincidan.</td></tr>`}
            </tbody>
          </table>
        </article>

        ${showRoads ? `
          <div style="display:flex;flex-direction:column;gap:16px">
            <article class="card ref-card">
              <div class="card-header" style="margin-bottom:6px"><h3>Auras de Camino / Senda</h3></div>
              <table class="disc-table">
                <thead><tr><th>Valor</th><th>Modif.</th><th>Aura</th></tr></thead>
                <tbody>
                  ${ROAD_AURAS_TABLE.map((a) => `
                    <tr>
                      <td class="mono text-gold">${escapeHtml(a.rating)}</td>
                      <td class="mono">${escapeHtml(a.mod)}</td>
                      <td class="soft" style="font-size:0.78rem">${escapeHtml(a.aura)}</td>
                    </tr>`).join("")}
                </tbody>
              </table>
            </article>
            <article class="card ref-card">
              <div class="card-header" style="margin-bottom:6px"><h3>Virtudes por Camino</h3></div>
              <table class="disc-table">
                <thead><tr><th>Camino</th><th>Virtudes</th><th>Enfoque</th></tr></thead>
                <tbody>
                  ${ROAD_VIRTUES_GUIDE.map((g) => `
                    <tr>
                      <td><strong>${escapeHtml(g.road)}</strong></td>
                      <td class="mono" style="font-size:0.73rem">${escapeHtml(g.virtues)}</td>
                      <td class="muted" style="font-size:0.74rem">${escapeHtml(g.focus)}</td>
                    </tr>`).join("")}
                </tbody>
              </table>
            </article>
          </div>` : ""}
      </div>`;
  }

  const discNames = (DISCIPLINES_SUMMARY[edition] || []).map((d) => d.name);
  const pathNames = (THAUMATURGY_PATHS[edition] || []).map((p) => p.name);
  const ritTrads = [...new Set((RITUALS_SUMMARY[edition] || []).map((r) => r.tradition))];

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Referencia de Tiradas y Disciplinas (${editionLabel(edition)})</h1>
        <div class="view-header-sub">Consulta rápida en mesa: acciones, disciplinas, sendas taumatúrgicas y rituales.</div>
      </div>
      <div class="dice-mode-tabs" style="margin:0;flex-wrap:wrap">
        <button class="dice-tab ${refState.tab === "actions" ? "active" : ""}" data-reftab="actions">⚔ Acciones</button>
        <button class="dice-tab ${refState.tab === "disciplines" ? "active" : ""}" data-reftab="disciplines">🩸 Disciplinas</button>
        <button class="dice-tab ${refState.tab === "thaumaturgy" ? "active" : ""}" data-reftab="thaumaturgy">✨ Sendas Taumatúrgicas</button>
        <button class="dice-tab ${refState.tab === "rituals" ? "active" : ""}" data-reftab="rituals">🕯 Rituales y Caminos</button>
      </div>
    </div>

    <div class="toolbar">
      <input
        type="search"
        id="ref-search"
        placeholder="${refState.tab === "actions" ? "Buscar: pelear, perseguir, mentir, sigilo, cazar..." : refState.tab === "thaumaturgy" ? "Buscar senda, fuego, sangre, conjuración, clima..." : refState.tab === "rituals" ? "Buscar ritual, ceremonia, protección, estaca..." : "Buscar disciplina, poder o atributo..."}"
        value="${escapeHtml(refState.search)}"
        style="min-width:240px;flex:1"
      />
      ${refState.tab === "actions" ? `
        <select id="ref-cat">
          <option value="">Todas las categorías</option>
          ${ACTION_CATEGORIES.map((c) => `<option value="${c}" ${refState.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>` : refState.tab === "disciplines" ? `
        <select id="ref-disc">
          <option value="">Todas las disciplinas</option>
          ${discNames.map((n) => `<option value="${escapeHtml(n)}" ${refState.discFilter === n ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}
        </select>` : refState.tab === "thaumaturgy" ? `
        <select id="ref-path">
          <option value="">Todas las sendas</option>
          ${pathNames.map((n) => `<option value="${escapeHtml(n)}" ${refState.pathFilter === n ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}
        </select>` : `
        <select id="ref-rtrad">
          <option value="">Todas las tradiciones</option>
          ${ritTrads.map((t) => `<option value="${escapeHtml(t)}" ${refState.ritualTradFilter === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
        </select>
        <select id="ref-rlvl">
          <option value="">Todos los niveles</option>
          ${[1, 2, 3, 4, 5].map((lv) => `<option value="${lv}" ${String(refState.ritualLevelFilter) === String(lv) ? "selected" : ""}>Nivel ${lv}</option>`).join("")}
        </select>`}
      <select id="ref-char" title="Calcula automáticamente la reserva según la hoja del personaje">
        <option value="">Calcular reserva para…</option>
        ${chars.map((c) => `<option value="${c.id}" ${String(refState.characterId) === String(c.id) ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="ref-clear">Limpiar</button>
    </div>

    ${contentHtml}
  `;

  container.querySelectorAll("[data-reftab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      refState.tab = btn.dataset.reftab;
      renderReferenceView(container, ctx);
    });
  });

  container.querySelector("#ref-search").addEventListener("input", (e) => {
    refState.search = e.target.value;
    renderReferenceView(container, ctx);
    const inp = container.querySelector("#ref-search");
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  });

  container.querySelector("#ref-cat")?.addEventListener("change", (e) => {
    refState.category = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-disc")?.addEventListener("change", (e) => {
    refState.discFilter = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-path")?.addEventListener("change", (e) => {
    refState.pathFilter = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-rtrad")?.addEventListener("change", (e) => {
    refState.ritualTradFilter = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-rlvl")?.addEventListener("change", (e) => {
    refState.ritualLevelFilter = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-char").addEventListener("change", (e) => {
    refState.characterId = e.target.value;
    renderReferenceView(container, ctx);
  });

  container.querySelector("#ref-clear").addEventListener("click", () => {
    refState.search = "";
    refState.category = "";
    refState.discFilter = "";
    refState.pathFilter = "";
    refState.ritualTradFilter = "";
    refState.ritualLevelFilter = "";
    renderReferenceView(container, ctx);
  });

  container.querySelectorAll("[data-ref-roll-title]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pool = Math.max(1, Number(btn.dataset.refRollPool) || 5);
      const diff = Number(btn.dataset.refRollDiff) || (isClassicEdition(edition) ? 6 : 3);
      ctx.openDiceDrawer({
        mode: edition === "V5" ? "v5_pool" : "v20_pool",
        characterId: selectedChar ? String(selectedChar.id) : "",
        pool,
        hunger: selectedChar && edition === "V5" ? (selectedChar.hunger ?? 0) : 0,
        difficulty: diff,
        label: btn.dataset.refRollTitle,
      });
    });
  });
}
