// Vista unificada: Tablón de Rumores y Gestor de Proyectos (Downtime entre sesiones)

import { getCharacters } from "../state.js";
import { escapeHtml, statusBadgeClass } from "../utils.js";
import { renderTagChips } from "../tags.js";

const TRUTH_LEVELS = ["Verdadero", "Medio cierto", "Falso"];
const DT_CATEGORIES = ["Investigación", "Ritual / Disciplina", "Rebaño / Caza", "Influencia / Corte", "Refugio / Seguridad", "Contactos / Aliados", "Curación", "Otro"];
const DT_STATUSES = ["En curso", "Completado", "Fallido", "Pausado"];

let activeTab = "rumors"; // "rumors" | "downtime"
let rumorFilter = "";
let rumorSearch = "";
let dtCharFilter = "";
let dtStatusFilter = "";

function truthBadgeClass(truth) {
  if (truth === "Verdadero") return "badge-emerald";
  if (truth === "Falso") return "badge-crimson";
  return "badge-amber";
}

export function renderRumorsDowntimeView(container, ctx) {
  const ov = ctx.state.overview || {};
  const hideSec = ctx.state.hideSecrets;
  const allRumors = (ov.rumors || []).filter((r) => !hideSec || !r.is_secret);
  const allDowntime = (ov.downtime_projects || []).filter((d) => !hideSec || !d.is_secret);
  const chars = getCharacters();

  const rumors = allRumors.filter((r) => {
    if (rumorFilter && r.truth_level !== rumorFilter) return false;
    if (rumorSearch) {
      const hay = `${r.title} ${r.content} ${r.source_label} ${r.tags || ""}`.toLowerCase();
      if (!hay.includes(rumorSearch.toLowerCase())) return false;
    }
    return true;
  });

  const projects = allDowntime.filter((d) => {
    if (dtCharFilter && String(d.character_id) !== dtCharFilter) return false;
    if (dtStatusFilter && d.status !== dtStatusFilter) return false;
    return true;
  });

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Rumores y Downtime</h1>
        <div class="view-header-sub">Habladurías publicables en <code>/mesa</code> (sin revelar su veracidad) y proyectos entre sesiones de cada PJ.</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${activeTab === "rumors"
          ? `<button type="button" class="btn btn-crimson" id="btn-new-rumor">+ Nuevo rumor</button>`
          : `<button type="button" class="btn btn-crimson" id="btn-new-dt">+ Nuevo proyecto</button>`}
      </div>
    </div>

    <div class="dice-mode-tabs" style="margin-bottom:14px">
      <button type="button" class="dice-tab ${activeTab === "rumors" ? "active" : ""}" data-rd-tab="rumors">📰 Tablón de Rumores (${allRumors.length})</button>
      <button type="button" class="dice-tab ${activeTab === "downtime" ? "active" : ""}" data-rd-tab="downtime">⏳ Proyectos / Downtime (${allDowntime.length})</button>
    </div>

    ${activeTab === "rumors" ? `
      <div class="toolbar">
        <input type="search" id="rf-search" placeholder="Buscar rumor, fuente o #etiqueta..." value="${escapeHtml(rumorSearch)}" style="min-width:220px" />
        <select id="rf-truth">
          <option value="">Toda veracidad</option>
          ${TRUTH_LEVELS.map((t) => `<option value="${t}" ${rumorFilter === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-sm btn-ghost" id="rf-clear">Limpiar</button>
      </div>
      ${rumors.length ? `
        <div class="grid-cards">
          ${rumors.map((r) => `
            <article class="card ${r.show_on_mesa ? "card-gold" : ""}">
              <div class="card-header">
                <div style="min-width:0">
                  <div class="badges" style="margin-bottom:4px">
                    <span class="badge ${truthBadgeClass(r.truth_level)}">${escapeHtml(r.truth_level)}</span>
                    ${r.source_label ? `<span class="badge">${escapeHtml(r.source_label)}</span>` : ""}
                    ${r.show_on_mesa ? `<span class="badge badge-gold">📺 En /mesa</span>` : ""}
                    ${r.is_secret ? `<span class="badge badge-secret">Oculto</span>` : ""}
                  </div>
                  <h3>${escapeHtml(r.title)}</h3>
                </div>
                <div class="card-actions">
                  <button type="button" class="btn btn-xs ${r.show_on_mesa ? "btn-gold" : ""}" data-rm-mesa="${r.id}" title="Mostrar / ocultar este rumor en /mesa">📺</button>
                  <button type="button" class="btn btn-xs" data-rm-tokp="${r.id}" title="Convertir en Punto Clave / Pista">✦</button>
                  <button type="button" class="icon-btn" data-rm-edit="${r.id}" title="Editar">✎</button>
                  <button type="button" class="icon-btn" data-rm-del="${r.id}" title="Eliminar">🗑</button>
                </div>
              </div>
              ${r.content ? `<p class="soft" style="font-size:0.86rem;white-space:pre-line">${escapeHtml(r.content)}</p>` : ""}
              ${renderTagChips(r.tags)}
            </article>`).join("")}
        </div>` : `<div class="empty-state"><h3>Sin rumores que mostrar</h3><p>Añade habladurías del Elíseo, rumores callejeros o titulares de prensa.</p></div>`}
    ` : `
      <div class="toolbar">
        <select id="dtf-char">
          <option value="">Todos los personajes</option>
          ${chars.map((c) => `<option value="${c.id}" ${dtCharFilter === String(c.id) ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
        </select>
        <select id="dtf-status">
          <option value="">Todos los estados</option>
          ${DT_STATUSES.map((s) => `<option value="${s}" ${dtStatusFilter === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-sm btn-ghost" id="dtf-clear">Limpiar</button>
      </div>
      ${projects.length ? `
        <div class="grid-cards">
          ${projects.map((d) => {
            const total = Math.max(1, Number(d.target_steps) || 3);
            const prog = Math.max(0, Math.min(total, Number(d.progress) || 0));
            const pips = Array.from({ length: total }, (_, i) => {
              const idx = i + 1;
              return `<button type="button" class="dt-pip ${idx <= prog ? "filled" : ""}" data-dt-id="${d.id}" data-dt-step="${idx === prog ? idx - 1 : idx}" title="Progreso: ${idx}/${total}"></button>`;
            }).join("");
            return `
              <article class="card ${d.status === "Completado" ? "card-gold" : ""}">
                <div class="card-header">
                  <div style="min-width:0">
                    <div class="badges" style="margin-bottom:4px">
                      <span class="badge ${statusBadgeClass(d.status)}">${escapeHtml(d.status)}</span>
                      <span class="badge">${escapeHtml(d.category)}</span>
                      ${d.period_label ? `<span class="badge badge-gold">${escapeHtml(d.period_label)}</span>` : ""}
                      ${d.is_secret ? `<span class="badge badge-secret">Oculto</span>` : ""}
                    </div>
                    <h3>${escapeHtml(d.title)}</h3>
                    ${d.character_name ? `<div class="muted" style="font-size:0.8rem">☽ ${escapeHtml(d.character_name)}</div>` : ""}
                  </div>
                  <div class="card-actions">
                    <button type="button" class="btn btn-xs btn-crimson" data-dt-roll="${d.id}" title="Tirar avance de proyecto">⚄</button>
                    <button type="button" class="icon-btn" data-dt-edit="${d.id}" title="Editar">✎</button>
                    <button type="button" class="icon-btn" data-dt-del="${d.id}" title="Eliminar">🗑</button>
                  </div>
                </div>
                ${d.goal ? `<p class="soft" style="font-size:0.84rem;margin-bottom:8px">${escapeHtml(d.goal)}</p>` : ""}
                <div class="downtime-progress">
                  <div class="downtime-pips">${pips}</div>
                  <span class="mono text-gold" style="font-size:0.78rem">${prog} / ${total}</span>
                </div>
                ${d.outcome ? `<div class="muted" style="font-size:0.8rem;margin-top:8px"><strong>Resultado:</strong> ${escapeHtml(d.outcome)}</div>` : ""}
              </article>`;
          }).join("")}
        </div>` : `<div class="empty-state"><h3>Sin proyectos de downtime</h3><p>Registra qué hace cada PJ entre sesiones (rituales, investigaciones, rebaño, contactos…).</p></div>`}
    `}
  `;

  // Cambio de pestaña
  container.querySelectorAll("[data-rd-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.rdTab;
      renderRumorsDowntimeView(container, ctx);
    });
  });

  // Eventos Rumores
  container.querySelector("#btn-new-rumor")?.addEventListener("click", () => openRumorModal(ctx, null));
  container.querySelector("#rf-search")?.addEventListener("input", (e) => {
    rumorSearch = e.target.value;
    renderRumorsDowntimeView(container, ctx);
    const inp = container.querySelector("#rf-search");
    inp?.focus();
    inp?.setSelectionRange(inp.value.length, inp.value.length);
  });
  container.querySelector("#rf-truth")?.addEventListener("change", (e) => {
    rumorFilter = e.target.value;
    renderRumorsDowntimeView(container, ctx);
  });
  container.querySelector("#rf-clear")?.addEventListener("click", () => {
    rumorSearch = "";
    rumorFilter = "";
    renderRumorsDowntimeView(container, ctx);
  });
  container.querySelectorAll("[data-rm-mesa]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rm = (ov.rumors || []).find((x) => x.id === Number(btn.dataset.rmMesa));
      if (!rm) return;
      try {
        await ctx.api.updateRumor(rm.id, { show_on_mesa: !rm.show_on_mesa });
        await ctx.reloadOverview();
        renderRumorsDowntimeView(container, ctx);
        ctx.showToast(rm.show_on_mesa ? "Rumor retirado de /mesa." : "Rumor publicado en /mesa (sin mostrar si es verdadero o falso).", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-rm-tokp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const rm = (ov.rumors || []).find((x) => x.id === Number(btn.dataset.rmTokp));
      if (!rm) return;
      try {
        await ctx.api.createKeyPoint(ctx.state.activeChronicleId, {
          category: "Pista",
          title: rm.title,
          description: `${rm.content}${rm.source_label ? `\n(Fuente: ${rm.source_label})` : ""}`,
          visibility: "Sospechado",
          importance: "Media",
          tags: rm.tags || "",
          secret_notes: `Origen: Rumor (${rm.truth_level})`,
        });
        await ctx.reloadOverview();
        ctx.showToast("Rumor convertido en Punto Clave.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-rm-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rm = (ov.rumors || []).find((x) => x.id === Number(btn.dataset.rmEdit));
      if (rm) openRumorModal(ctx, rm);
    });
  });
  container.querySelectorAll("[data-rm-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Eliminar este rumor?")) return;
      try {
        await ctx.api.deleteRumor(Number(btn.dataset.rmDel));
        await ctx.reloadOverview();
        renderRumorsDowntimeView(container, ctx);
        ctx.showToast("Rumor eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Eventos Downtime
  container.querySelector("#btn-new-dt")?.addEventListener("click", () => openDowntimeModal(ctx, null));
  container.querySelector("#dtf-char")?.addEventListener("change", (e) => {
    dtCharFilter = e.target.value;
    renderRumorsDowntimeView(container, ctx);
  });
  container.querySelector("#dtf-status")?.addEventListener("change", (e) => {
    dtStatusFilter = e.target.value;
    renderRumorsDowntimeView(container, ctx);
  });
  container.querySelector("#dtf-clear")?.addEventListener("click", () => {
    dtCharFilter = "";
    dtStatusFilter = "";
    renderRumorsDowntimeView(container, ctx);
  });
  container.querySelectorAll("[data-dt-step]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.dtId);
      const step = Number(btn.dataset.dtStep);
      const item = (ov.downtime_projects || []).find((d) => d.id === id);
      if (!item) return;
      const status = step >= (item.target_steps || 3) ? "Completado" : (item.status === "Completado" ? "En curso" : item.status);
      try {
        await ctx.api.updateDowntime(id, { progress: step, status });
        await ctx.reloadOverview();
        renderRumorsDowntimeView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
  container.querySelectorAll("[data-dt-roll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = (ov.downtime_projects || []).find((d) => d.id === Number(btn.dataset.dtRoll));
      if (!item) return;
      ctx.openDiceDrawer({
        characterId: item.character_id ? String(item.character_id) : "",
        label: `Downtime: ${item.title}`,
      });
    });
  });
  container.querySelectorAll("[data-dt-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = (ov.downtime_projects || []).find((d) => d.id === Number(btn.dataset.dtEdit));
      if (item) openDowntimeModal(ctx, item);
    });
  });
  container.querySelectorAll("[data-dt-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Eliminar este proyecto de downtime?")) return;
      try {
        await ctx.api.deleteDowntime(Number(btn.dataset.dtDel));
        await ctx.reloadOverview();
        renderRumorsDowntimeView(container, ctx);
        ctx.showToast("Proyecto eliminado.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

export function openRumorModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const r = existing || {
    title: "",
    content: "",
    source_label: "Elíseo",
    truth_level: "Medio cierto",
    show_on_mesa: false,
    is_secret: false,
    tags: "",
  };
  ctx.openModal(isEdit ? "Editar rumor" : "Nuevo rumor", `
    <form id="rm-form" class="form-grid">
      <div class="field form-full">
        <label for="rm-title">Titular *</label>
        <input id="rm-title" required value="${escapeHtml(r.title)}" placeholder="Ej: El Sheriff desapareció tras discutir con la Senescal" />
      </div>
      <div class="field">
        <label for="rm-src">Fuente / Dónde se oye</label>
        <input id="rm-src" value="${escapeHtml(r.source_label)}" placeholder="Ej: Elíseo, prensa local, Nosferatu" />
      </div>
      <div class="field">
        <label for="rm-truth">Veracidad (solo Narrador)</label>
        <select id="rm-truth">
          ${TRUTH_LEVELS.map((t) => `<option value="${t}" ${r.truth_level === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label for="rm-content">Contenido</label>
        <textarea id="rm-content" rows="3">${escapeHtml(r.content)}</textarea>
      </div>
      <div class="field form-full">
        <label for="rm-tags">Etiquetas (#tags separadas por comas)</label>
        <input id="rm-tags" value="${escapeHtml(r.tags || "")}" placeholder="Ej: eliseo, sheriff" />
      </div>
      <div class="field">
        <label class="checkbox-row">
          <input type="checkbox" id="rm-mesa" ${r.show_on_mesa ? "checked" : ""} />
          <span>Publicar en <code>/mesa</code> (oculta veracidad)</span>
        </label>
      </div>
      <div class="field">
        <label class="checkbox-row">
          <input type="checkbox" id="rm-sec" ${r.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla</span>
        </label>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="rm-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar" : "Crear rumor"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#rm-cancel").addEventListener("click", ctx.requestCloseModal || ctx.closeModal);
      root.querySelector("#rm-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          title: root.querySelector("#rm-title").value.trim(),
          source_label: root.querySelector("#rm-src").value.trim(),
          truth_level: root.querySelector("#rm-truth").value,
          content: root.querySelector("#rm-content").value.trim(),
          tags: root.querySelector("#rm-tags").value.trim(),
          show_on_mesa: root.querySelector("#rm-mesa").checked,
          is_secret: root.querySelector("#rm-sec").checked,
        };
        try {
          if (isEdit) await ctx.api.updateRumor(r.id, payload);
          else await ctx.api.createRumor(ctx.state.activeChronicleId, payload);
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          ctx.showToast(isEdit ? "Rumor actualizado." : "Rumor creado.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

export function openDowntimeModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const chars = getCharacters({ includeHidden: true });
  const d = existing || {
    character_id: chars[0]?.id || null,
    title: "",
    category: "Investigación",
    period_label: "",
    goal: "",
    progress: 0,
    target_steps: 3,
    status: "En curso",
    outcome: "",
    is_secret: false,
  };
  ctx.openModal(isEdit ? "Editar proyecto de downtime" : "Nuevo proyecto de downtime", `
    <form id="dt-form" class="form-grid">
      <div class="field form-full">
        <label for="dt-title">Proyecto *</label>
        <input id="dt-title" required value="${escapeHtml(d.title)}" placeholder="Ej: Traducir grimorio del monasterio" />
      </div>
      <div class="field">
        <label for="dt-char">Personaje</label>
        <select id="dt-char">
          <option value="">— Coterie / Sin asignar —</option>
          ${chars.map((c) => `<option value="${c.id}" ${d.character_id === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dt-cat">Categoría</label>
        <select id="dt-cat">
          ${DT_CATEGORIES.map((c) => `<option value="${c}" ${d.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dt-period">Periodo</label>
        <input id="dt-period" value="${escapeHtml(d.period_label)}" placeholder="Ej: Entre Sesión 2 y 3 (1 semana)" />
      </div>
      <div class="field">
        <label for="dt-status">Estado</label>
        <select id="dt-status">
          ${DT_STATUSES.map((s) => `<option value="${s}" ${d.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="dt-prog">Avance actual</label>
        <input id="dt-prog" type="number" min="0" max="12" value="${d.progress || 0}" />
      </div>
      <div class="field">
        <label for="dt-target">Pasos / éxitos necesarios</label>
        <input id="dt-target" type="number" min="1" max="12" value="${d.target_steps || 3}" />
      </div>
      <div class="field form-full">
        <label for="dt-goal">Objetivo / Plan</label>
        <textarea id="dt-goal" rows="2">${escapeHtml(d.goal)}</textarea>
      </div>
      <div class="field form-full">
        <label for="dt-out">Resultado / Consecuencia</label>
        <textarea id="dt-out" rows="2">${escapeHtml(d.outcome)}</textarea>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="dt-sec" ${d.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla</span>
        </label>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="dt-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar" : "Crear proyecto"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#dt-cancel").addEventListener("click", ctx.requestCloseModal || ctx.closeModal);
      root.querySelector("#dt-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawCid = root.querySelector("#dt-char").value;
        const payload = {
          character_id: rawCid ? Number(rawCid) : null,
          title: root.querySelector("#dt-title").value.trim(),
          category: root.querySelector("#dt-cat").value,
          period_label: root.querySelector("#dt-period").value.trim(),
          status: root.querySelector("#dt-status").value,
          progress: Number(root.querySelector("#dt-prog").value) || 0,
          target_steps: Number(root.querySelector("#dt-target").value) || 3,
          goal: root.querySelector("#dt-goal").value.trim(),
          outcome: root.querySelector("#dt-out").value.trim(),
          is_secret: root.querySelector("#dt-sec").checked,
        };
        try {
          if (isEdit) await ctx.api.updateDowntime(d.id, payload);
          else await ctx.api.createDowntime(ctx.state.activeChronicleId, payload);
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          ctx.showToast(isEdit ? "Proyecto actualizado." : "Proyecto creado.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}
