// Vista: Códice / Wiki de la crónica (#etiquetas, [[Enlaces]]), Handouts y Susurros privados

import { getCharacters } from "../state.js";
import { escapeHtml, formatTimeShort, readImageAsDataUrl } from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

const codexState = { tab: "entries", search: "", tag: "", category: "" };
const CODEX_CATS = ["Lore", "Handout", "Facción", "Lugar", "Profecía", "Reliquia / Objeto", "Carta / Documento"];

function renderWikiContent(raw, chars, entries) {
  let html = escapeHtml(raw || "");
  // Enlaces [[Nombre]] -> abre hoja de PJ/PNJ o entrada del códice
  html = html.replace(/\[\[([^\]]+)\]\]/g, (_, target) => {
    const clean = target.trim();
    const lc = clean.toLowerCase();
    const ch = chars.find((c) => c.name.toLowerCase() === lc);
    if (ch) {
      return `<button type="button" class="wiki-link" data-wiki-char="${ch.id}">[[${escapeHtml(clean)}]]</button>`;
    }
    const en = entries.find((e) => e.title.toLowerCase() === lc);
    if (en) {
      return `<button type="button" class="wiki-link" data-wiki-entry="${en.id}">[[${escapeHtml(clean)}]]</button>`;
    }
    return `<span class="wiki-link unresolved">[[${escapeHtml(clean)}]]</span>`;
  });
  // #etiquetas
  html = html.replace(/(^|\s)#([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]+)/g, (_, pre, tag) =>
    `${pre}<button type="button" class="wiki-tag" data-wiki-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
  );
  return html.replace(/\n/g, "<br/>");
}

export function renderCodexView(container, ctx) {
  const allEntries = (ctx.state.overview.codex_entries || [])
    .filter((e) => !ctx.state.hideSecrets || !e.is_secret);
  const chars = getCharacters({ includeHidden: true });
  const whispers = ctx.state.overview.whispers || [];

  const allTags = new Set();
  allEntries.forEach((e) => {
    String(e.tags || "").split(",").map((t) => t.trim()).filter(Boolean).forEach((t) => allTags.add(t));
  });

  const q = codexState.search.trim().toLowerCase();
  const filtered = allEntries.filter((e) => {
    if (codexState.category && e.category !== codexState.category) return false;
    if (codexState.tag) {
      const tags = String(e.tags || "").toLowerCase();
      if (!tags.includes(codexState.tag.toLowerCase()) && !e.content.toLowerCase().includes(`#${codexState.tag.toLowerCase()}`)) return false;
    }
    if (q && !`${e.title} ${e.tags} ${e.content} ${e.category}`.toLowerCase().includes(q)) return false;
    return true;
  });

  let bodyHtml = "";
  if (codexState.tab === "whispers") {
    const pcs = chars.filter((c) => c.role === "pc");
    bodyHtml = `
      <div class="grid-2" style="align-items:start">
        <section class="card card-crimson">
          <h2 style="margin-bottom:10px">Enviar susurro privado a /mesa</h2>
          <p class="muted" style="font-size:0.82rem;margin-bottom:10px">
            Solo el jugador que haya seleccionado ese personaje en <code>/mesa</code> verá este mensaje en tiempo real.
          </p>
          <form id="whisper-form" style="display:flex;flex-direction:column;gap:10px">
            <div class="field">
              <label>Destinatario (PJ)</label>
              <select id="wh-target" required>
                ${(pcs.length ? pcs : chars).map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Remitente visible (ej: Narrador, La Bestia, Auspex…)</label>
              <input id="wh-sender" value="Narrador" />
            </div>
            <div class="field">
              <label>Mensaje privado</label>
              <textarea id="wh-msg" rows="4" required placeholder="Ej: Sientes que el anillo vibra cuando el Sheriff menciona la galería..."></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button type="submit" class="btn btn-crimson">💬 Enviar susurro</button>
            </div>
          </form>
        </section>

        <section class="card">
          <h2 style="margin-bottom:10px">Susurros enviados (${whispers.length})</h2>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:480px;overflow-y:auto">
            ${whispers.map((w) => `
              <div class="roll-history-item">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <strong style="font-size:0.84rem">${escapeHtml(w.sender_label)} → ${escapeHtml(w.target_name || "PJ")}</strong>
                  <div style="display:flex;gap:4px;align-items:center">
                    <span class="muted mono" style="font-size:0.72rem">${formatTimeShort(w.created_at)}</span>
                    <button class="icon-btn" data-del-whisper="${w.id}" style="width:22px;height:22px;font-size:0.75rem">✕</button>
                  </div>
                </div>
                <div class="soft" style="font-size:0.84rem;margin-top:3px;white-space:pre-line">${escapeHtml(w.message)}</div>
              </div>`).join("") || `<p class="muted">No se han enviado susurros todavía.</p>`}
          </div>
        </section>
      </div>`;
  } else {
    bodyHtml = `
      <div class="toolbar">
        <input type="search" id="cx-search" placeholder="Buscar en códice, #etiquetas o [[enlaces]]..." value="${escapeHtml(codexState.search)}" style="min-width:240px;flex:1" />
        <select id="cx-cat">
          <option value="">Todas las categorías</option>
          ${CODEX_CATS.map((c) => `<option value="${c}" ${codexState.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <select id="cx-tag">
          <option value="">Todas las etiquetas</option>
          ${[...allTags].sort().map((t) => `<option value="${escapeHtml(t)}" ${codexState.tag === t ? "selected" : ""}>#${escapeHtml(t)}</option>`).join("")}
        </select>
        <button class="btn btn-sm btn-ghost" id="cx-clear">Limpiar</button>
      </div>

      <div class="grid-cards">
        ${filtered.length ? filtered.map((e) => `
          <article class="card ${e.show_on_mesa ? "card-gold" : ""}" id="codex-entry-${e.id}">
            <div class="card-header">
              <div>
                <div class="badges" style="margin-bottom:4px">
                  <span class="badge badge-gold">${escapeHtml(e.category)}</span>
                  ${e.show_on_mesa ? `<span class="badge badge-emerald">📺 En /mesa</span>` : ""}
                  ${e.is_secret ? `<span class="badge badge-secret">Secreto</span>` : ""}
                </div>
                <h3>${escapeHtml(e.title)}</h3>
              </div>
              <div class="card-actions">
                <button class="btn btn-xs ${e.show_on_mesa ? "btn-gold" : ""}" data-toggle-mesa="${e.id}" title="Proyectar u ocultar este handout en /mesa">📺</button>
                <button class="icon-btn" data-edit-codex="${e.id}" title="Editar">✎</button>
                <button class="icon-btn" data-del-codex="${e.id}" title="Eliminar">🗑</button>
              </div>
            </div>
            ${e.image_url ? `<img src="${escapeHtml(e.image_url)}" alt="${escapeHtml(e.title)}" style="width:100%;max-height:200px;object-fit:cover;border-radius:8px;margin-bottom:8px;border:1px solid var(--border)" />` : ""}
            <div class="soft" style="font-size:0.86rem;line-height:1.55">${renderWikiContent(e.content, chars, allEntries)}</div>
            ${e.tags ? `
              <div class="badges" style="margin-top:8px">
                ${String(e.tags).split(",").map((t) => t.trim()).filter(Boolean).map((t) =>
                  `<button type="button" class="wiki-tag" data-wiki-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`
                ).join("")}
              </div>` : ""}
          </article>`).join("") : `<div class="empty-state" style="grid-column:1/-1"><h3>Sin entradas en el códice</h3><p>Añade cartas, recortes, lore o handouts con enlaces <code>[[Nombre]]</code> y <code>#etiquetas</code>.</p></div>`}
      </div>`;
  }

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Códice, Handouts y Susurros</h1>
        <div class="view-header-sub">Wiki interna con <code>[[enlaces]]</code> a personajes/entradas, proyección de cartas en <code>/mesa</code> y susurros privados.</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="dice-mode-tabs" style="margin:0">
          <button class="dice-tab ${codexState.tab === "entries" ? "active" : ""}" data-cxtab="entries">📚 Códice y Handouts</button>
          <button class="dice-tab ${codexState.tab === "whispers" ? "active" : ""}" data-cxtab="whispers">💬 Susurros (${whispers.length})</button>
        </div>
        <button class="btn btn-sm btn-crimson" id="btn-new-codex">+ Nueva entrada</button>
      </div>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-cxtab]").forEach((btn) => {
    btn.addEventListener("click", () => { codexState.tab = btn.dataset.cxtab; renderCodexView(container, ctx); });
  });
  container.querySelector("#btn-new-codex").addEventListener("click", () => openCodexModal(ctx, null));

  container.querySelector("#cx-search")?.addEventListener("input", (e) => {
    codexState.search = e.target.value;
    renderCodexView(container, ctx);
    const inp = container.querySelector("#cx-search"); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  });
  container.querySelector("#cx-cat")?.addEventListener("change", (e) => { codexState.category = e.target.value; renderCodexView(container, ctx); });
  container.querySelector("#cx-tag")?.addEventListener("change", (e) => { codexState.tag = e.target.value; renderCodexView(container, ctx); });
  container.querySelector("#cx-clear")?.addEventListener("click", () => {
    codexState.search = ""; codexState.category = ""; codexState.tag = ""; renderCodexView(container, ctx);
  });

  container.querySelectorAll("[data-wiki-char]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.wikiChar)));
  });
  container.querySelectorAll("[data-wiki-entry]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = container.querySelector(`#codex-entry-${btn.dataset.wikiEntry}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
  container.querySelectorAll("[data-wiki-tag]").forEach((btn) => {
    btn.addEventListener("click", () => { codexState.tag = btn.dataset.wikiTag; renderCodexView(container, ctx); });
  });

  container.querySelectorAll("[data-toggle-mesa]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const entry = (ctx.state.overview.codex_entries || []).find((x) => x.id === Number(btn.dataset.toggleMesa));
      if (!entry) return;
      try {
        await ctx.api.updateCodex(entry.id, { show_on_mesa: !entry.show_on_mesa });
        await ctx.reloadOverview();
        renderCodexView(container, ctx);
        ctx.showToast(entry.show_on_mesa ? "Handout retirado de /mesa." : "Handout proyectado en /mesa.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-edit-codex]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = (ctx.state.overview.codex_entries || []).find((x) => x.id === Number(btn.dataset.editCodex));
      if (entry) openCodexModal(ctx, entry);
    });
  });

  container.querySelectorAll("[data-del-codex]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Eliminar esta entrada del códice?")) return;
      try {
        await ctx.api.deleteCodex(Number(btn.dataset.delCodex));
        await ctx.reloadOverview();
        renderCodexView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Susurros
  container.querySelector("#whisper-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await ctx.api.createWhisper(ctx.state.activeChronicleId, {
        target_character_id: Number(container.querySelector("#wh-target").value),
        sender_label: container.querySelector("#wh-sender").value.trim() || "Narrador",
        message: container.querySelector("#wh-msg").value.trim(),
      });
      await ctx.reloadOverview();
      renderCodexView(container, ctx);
      ctx.showToast("Susurro enviado en vivo a /mesa.", "success");
    } catch (err) {
      ctx.showToast(err.message, "error");
    }
  });

  container.querySelectorAll("[data-del-whisper]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await ctx.api.deleteWhisper(Number(btn.dataset.delWhisper));
        await ctx.reloadOverview();
        renderCodexView(container, ctx);
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

function openCodexModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  let imageUrl = existing?.image_url || "";
  const e = existing || {
    title: "", category: "Lore", tags: "", content: "", show_on_mesa: false, is_secret: false,
  };

  ctx.openModal(isEdit ? `Editar: ${e.title}` : "Nueva entrada en el códice / handout", `
    <form id="codex-form" class="form-grid">
      <div class="field form-full">
        <label>Título *</label>
        <input id="cxm-title" required value="${escapeHtml(e.title)}" placeholder="Ej: Carta lacrada del Príncipe, Leyenda del Códice..." />
      </div>
      <div class="field">
        <label>Categoría</label>
        <select id="cxm-cat">
          ${CODEX_CATS.map((c) => `<option ${e.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Etiquetas (separadas por coma)</label>
        <input id="cxm-tags" value="${escapeHtml(e.tags)}" placeholder="ej: reliquia, eliseo, sabbat" />
      </div>
      <div class="field form-full">
        <label>Contenido (usa <code>[[Nombre]]</code> para enlazar personajes y <code>#etiqueta</code>)</label>
        <textarea id="cxm-content" rows="5">${escapeHtml(e.content)}</textarea>
      </div>
      <div class="field form-full" style="flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" id="cxm-upload-img">🖼 Adjuntar imagen (handout)</button>
        <button type="button" class="btn btn-sm btn-ghost ${imageUrl ? "" : "hidden"}" id="cxm-clear-img">Quitar imagen</button>
        <input type="file" id="cxm-img-file" accept="image/*" hidden />
        <span class="muted" id="cxm-img-status" style="font-size:0.76rem">${imageUrl ? "Imagen adjunta" : "Sin imagen"}</span>
      </div>
      <div class="field">
        <label class="checkbox-row">
          <input type="checkbox" id="cxm-mesa" ${e.show_on_mesa ? "checked" : ""} />
          <span>📺 Proyectar como Handout en /mesa</span>
        </label>
      </div>
      <div class="field">
        <label class="checkbox-row">
          <input type="checkbox" id="cxm-secret" ${e.is_secret ? "checked" : ""} />
          <span>Oculto en Modo Pantalla</span>
        </label>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="cxm-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear entrada"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      const f = root.querySelector("#cxm-img-file");
      const st = root.querySelector("#cxm-img-status");
      const cl = root.querySelector("#cxm-clear-img");
      root.querySelector("#cxm-upload-img").addEventListener("click", () => f.click());
      f.addEventListener("change", async () => {
        const file = f.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await readImageAsDataUrl(file);
          const up = await ctx.api.uploadImage(file.name, dataUrl);
          imageUrl = up.url;
          st.textContent = "Imagen adjunta ✓";
          cl.classList.remove("hidden");
        } catch (err) {
          ctx.showToast(err.message, "error");
        } finally {
          f.value = "";
        }
      });
      cl.addEventListener("click", () => { imageUrl = ""; st.textContent = "Sin imagen"; cl.classList.add("hidden"); });
      root.querySelector("#cxm-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#codex-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const payload = {
          title: root.querySelector("#cxm-title").value.trim(),
          category: root.querySelector("#cxm-cat").value,
          tags: root.querySelector("#cxm-tags").value.trim(),
          content: root.querySelector("#cxm-content").value.trim(),
          image_url: imageUrl,
          show_on_mesa: root.querySelector("#cxm-mesa").checked,
          is_secret: root.querySelector("#cxm-secret").checked,
        };
        try {
          if (isEdit) await ctx.api.updateCodex(e.id, payload);
          else await ctx.api.createCodex(ctx.state.activeChronicleId, payload);
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          ctx.showToast("Entrada del códice guardada.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}

export function openQuickWhisperModal(ctx) {
  const chars = getCharacters({ includeHidden: true });
  const pcs = chars.filter((c) => c.role === "pc");
  if (!chars.length) {
    ctx.showToast("No hay personajes en la crónica.", "error");
    return;
  }
  ctx.openModal("Enviar susurro privado a jugador", `
    <form id="qwh-form" style="display:flex;flex-direction:column;gap:10px">
      <div class="field">
        <label>Destinatario</label>
        <select id="qwh-target">
          ${(pcs.length ? pcs : chars).map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Remitente</label>
        <input id="qwh-sender" value="Narrador" />
      </div>
      <div class="field">
        <label>Mensaje</label>
        <textarea id="qwh-msg" rows="3" required placeholder="Visión, pensamiento de Auspex o nota secreta..."></textarea>
      </div>
      <div class="form-footer">
        <button type="button" class="btn" id="qwh-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">💬 Enviar</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#qwh-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#qwh-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await ctx.api.createWhisper(ctx.state.activeChronicleId, {
            target_character_id: Number(root.querySelector("#qwh-target").value),
            sender_label: root.querySelector("#qwh-sender").value.trim() || "Narrador",
            message: root.querySelector("#qwh-msg").value.trim(),
          });
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.showToast("Susurro enviado a /mesa.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}
