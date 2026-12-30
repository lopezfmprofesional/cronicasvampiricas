// Vista unificada jerárquica: Crónica -> Partidas -> Escenas

import { getSessions, getScenes, getCharacters } from "../state.js";
import {
  SCENE_TYPES,
  SCENE_STATUSES,
  escapeHtml,
  slugClass,
  statusBadgeClass,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";
import { openSessionModal } from "./sessions.js";
import {
  downloadTextFile,
  slugFilename,
  exportSessionMarkdown,
  exportChronicleMarkdown,
  printMarkdownPreview,
} from "../export_md.js";

const viewFilter = { status: "", sessionId: "" };

function scenesForSession(sess, allScenes) {
  return allScenes
    .filter((sc) => (sc.session_id ? sc.session_id === sess.id : sc.session_number === sess.session_number))
    .sort((a, b) => (a.scene_order || 1) - (b.scene_order || 1));
}

export function renderScenesView(container, ctx) {
  const allSessions = getSessions();
  const allScenes = getScenes();
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));
  const totalXp = (ctx.state.overview.sessions || []).reduce((sum, s) => sum + (Number(s.xp_awarded) || 0), 0);

  const visibleSessions = allSessions.filter((sess) => {
    if (viewFilter.sessionId && String(sess.id) !== viewFilter.sessionId) return false;
    return true;
  });

  const assignedSceneIds = new Set();
  for (const sess of allSessions) {
    for (const sc of scenesForSession(sess, allScenes)) {
      assignedSceneIds.add(sc.id);
    }
  }
  const orphanScenes = allScenes
    .filter((sc) => !assignedSceneIds.has(sc.id))
    .filter((sc) => !viewFilter.sessionId)
    .filter((sc) => !viewFilter.status || sc.status === viewFilter.status)
    .sort((a, b) => (b.session_number || 1) - (a.session_number || 1) || (a.scene_order || 1) - (b.scene_order || 1));

  let bodyHtml = "";
  if (visibleSessions.length === 0 && orphanScenes.length === 0) {
    bodyHtml = `
      <div class="empty-state">
        <h3>Aún no hay partidas ni escenas registradas</h3>
        <p>Las crónicas se componen de <strong>Partidas</strong> y cada partida contiene sus <strong>Escenas</strong> ordenadas.</p>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-gold" id="empty-new-session">+ Primera partida</button>
          <button class="btn btn-crimson" id="empty-new-scene">+ Nueva escena</button>
        </div>
      </div>`;
  } else {
    bodyHtml = visibleSessions.map((sess) => {
      const linked = scenesForSession(sess, allScenes);
      const filteredScenes = viewFilter.status
        ? linked.filter((sc) => sc.status === viewFilter.status)
        : linked;

      return `
        <section class="card partida-card">
          <div class="partida-header">
            <div style="min-width:0">
              <div class="badges" style="margin-bottom:5px">
                <span class="badge badge-gold mono">Partida ${sess.session_number}</span>
                <span class="badge">${linked.length} escena(s)</span>
                ${sess.xp_awarded ? `<span class="badge badge-emerald">+${sess.xp_awarded} PX</span>` : ""}
                ${sess.play_date ? `<span class="badge">📅 ${escapeHtml(sess.play_date)}</span>` : ""}
                ${sess.in_game_date ? `<span class="badge">☽ ${escapeHtml(sess.in_game_date)}</span>` : ""}
                ${sess.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
              </div>
              <h2 class="partida-title">${escapeHtml(sess.title)}</h2>
            </div>
            <div class="card-actions" style="flex-wrap:wrap">
              <button class="btn btn-xs btn-crimson" data-add-scene-to="${sess.id}" title="Añadir una escena dentro de esta partida">+ Escena</button>
              <button class="btn btn-xs" data-sess-md="${sess.id}" title="Exportar esta partida a Markdown">📄 MD</button>
              <button class="icon-btn" data-edit-sess="${sess.id}" title="Editar partida">✎</button>
              <button class="icon-btn" data-del-sess="${sess.id}" title="Eliminar partida">🗑</button>
            </div>
          </div>

          ${sess.recap ? `<div class="scene-block" style="margin-top:8px"><div class="scene-block-label">En la noche anterior…</div><div style="white-space:pre-line">${escapeHtml(sess.recap)}</div></div>` : ""}
          ${(sess.highlights || sess.next_hooks) ? `
            <div class="scene-sections" style="margin-top:8px">
              ${sess.highlights ? `<div class="scene-block"><div class="scene-block-label">Decisiones y momentos clave</div><div style="white-space:pre-line">${escapeHtml(sess.highlights)}</div></div>` : ""}
              ${sess.next_hooks ? `<div class="scene-block"><div class="scene-block-label">Ganchos próxima partida</div><div style="white-space:pre-line">${escapeHtml(sess.next_hooks)}</div></div>` : ""}
            </div>` : ""}
          ${sess.xp_notes ? `<div class="muted" style="font-size:0.77rem;margin-top:6px"><strong>Detalle PX:</strong> ${escapeHtml(sess.xp_notes)}</div>` : ""}

          ${!ctx.state.hideSecrets && sess.secret_notes ? `
            <div class="secret-box">
              <div class="secret-box-title">Notas secretas de la partida</div>
              <div style="white-space:pre-line">${escapeHtml(sess.secret_notes)}</div>
            </div>` : ""}

          <div class="partida-scenes">
            <div class="partida-scenes-label">
              <span>Escenas de la Partida ${sess.session_number}</span>
              <span class="muted">${filteredScenes.length}${viewFilter.status ? ` de ${linked.length}` : ""}</span>
            </div>
            ${filteredScenes.length
              ? `<div class="scene-list">${filteredScenes.map((sc) => renderSceneCard(sc, charMap, ctx.state.hideSecrets)).join("")}</div>`
              : `<div class="partida-scenes-empty">
                   <span>${viewFilter.status ? "Ninguna escena coincide con el filtro de estado." : "Esta partida todavía no tiene escenas."}</span>
                   <button class="btn btn-xs btn-gold" data-add-scene-to="${sess.id}">+ Añadir primera escena</button>
                 </div>`}
          </div>
        </section>`;
    }).join("");

    if (orphanScenes.length > 0) {
      bodyHtml += `
        <section class="session-group" style="margin-top:20px">
          <div class="session-title">
            <span>Escenas sin partida asignada</span>
            <span class="badge badge-amber">${orphanScenes.length}</span>
          </div>
          <div class="scene-list">
            ${orphanScenes.map((sc) => renderSceneCard(sc, charMap, ctx.state.hideSecrets)).join("")}
          </div>
        </section>`;
    }
  }

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Partidas y Escenas</h1>
        <div class="view-header-sub">
          Jerarquía: Crónica → <strong>${allSessions.length} partida(s)</strong> → <strong>${allScenes.length} escena(s)</strong> · <strong class="text-gold">${totalXp} PX</strong> otorgados en total.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btn-export-chron-md" title="Exportar resumen completo en Markdown">📄 Crónica MD</button>
        <button class="btn btn-sm" id="btn-print-chron" title="Vista imprimible / PDF">🖨 Imprimir</button>
        <button class="btn btn-gold" id="btn-new-session">+ Nueva partida</button>
        <button class="btn btn-crimson" id="btn-new-scene">+ Nueva escena</button>
      </div>
    </div>

    <div class="toolbar">
      <select id="sf-session">
        <option value="">Todas las partidas</option>
        ${allSessions.map((sess) => `<option value="${sess.id}" ${viewFilter.sessionId === String(sess.id) ? "selected" : ""}>Partida ${sess.session_number}: ${escapeHtml(sess.title)}</option>`).join("")}
      </select>
      <select id="sf-status">
        <option value="">Todos los estados de escena</option>
        ${SCENE_STATUSES.map((st) => `<option value="${st}" ${viewFilter.status === st ? "selected" : ""}>${st}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="sf-clear">Limpiar</button>
    </div>

    <div style="display:flex;flex-direction:column;gap:18px">${bodyHtml}</div>
  `;

  container.querySelector("#btn-new-session")?.addEventListener("click", () => openSessionModal(ctx, null));
  container.querySelector("#empty-new-session")?.addEventListener("click", () => openSessionModal(ctx, null));
  container.querySelector("#btn-new-scene")?.addEventListener("click", () => openSceneModal(ctx, null, viewFilter.sessionId ? Number(viewFilter.sessionId) : null));
  container.querySelector("#empty-new-scene")?.addEventListener("click", () => openSceneModal(ctx, null, null));

  container.querySelector("#btn-export-chron-md")?.addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const fname = `${slugFilename(ctx.state.overview.chronicle.title, "cronica")}.md`;
    downloadTextFile(fname, md);
    ctx.showToast("Resumen de crónica exportado a Markdown.", "success");
  });

  container.querySelector("#btn-print-chron")?.addEventListener("click", () => {
    const md = exportChronicleMarkdown(ctx.state.overview, ctx.state.hideSecrets);
    const ok = printMarkdownPreview(ctx.state.overview.chronicle.title, md);
    if (!ok) ctx.showToast("El navegador bloqueó la ventana de impresión.", "error");
  });

  container.querySelector("#sf-session").addEventListener("change", (e) => {
    viewFilter.sessionId = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-status").addEventListener("change", (e) => {
    viewFilter.status = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-clear").addEventListener("click", () => {
    viewFilter.status = "";
    viewFilter.sessionId = "";
    renderScenesView(container, ctx);
  });

  // Acciones de Partida
  container.querySelectorAll("[data-add-scene-to]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openSceneModal(ctx, null, Number(btn.dataset.addSceneTo));
    });
  });

  container.querySelectorAll("[data-sess-md]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.sessMd));
      if (!sess) return;
      const md = exportSessionMarkdown(sess, ctx.state.overview.scenes, ctx.state.hideSecrets);
      downloadTextFile(`partida-${sess.session_number}-${slugFilename(sess.title)}.md`, md);
      ctx.showToast(`Partida ${sess.session_number} exportada.`, "success");
    });
  });

  container.querySelectorAll("[data-edit-sess]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.editSess));
      if (sess) openSessionModal(ctx, sess);
    });
  });

  container.querySelectorAll("[data-del-sess]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sess = ctx.state.overview.sessions.find((s) => s.id === Number(btn.dataset.delSess));
      if (!sess) return;
      if (!confirm(`¿Eliminar la Partida ${sess.session_number} («${sess.title}»)? Sus escenas quedarán sin partida asignada.`)) return;
      try {
        await ctx.api.deleteSession(sess.id);
        if (viewFilter.sessionId === String(sess.id)) viewFilter.sessionId = "";
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Partida eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  // Acciones de Escena
  container.querySelectorAll("[data-edit-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.editScene));
      if (sc) openSceneModal(ctx, sc);
    });
  });

  container.querySelectorAll("[data-scene-status]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const id = Number(sel.dataset.sceneStatus);
      try {
        await ctx.api.updateScene(id, { status: sel.value });
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast(`Estado actualizado a “${sel.value}”.`, "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-roll-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.rollScene));
      if (!sc) return;
      ctx.openDiceDrawer({ sceneId: String(sc.id), label: `Escena: ${sc.title}` });
    });
  });

  container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => openCharacterSheetModal(ctx, Number(btn.dataset.openSheet)));
  });

  container.querySelectorAll("[data-del-scene]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sc = ctx.state.overview.scenes.find((s) => s.id === Number(btn.dataset.delScene));
      if (!sc) return;
      if (!confirm(`¿Eliminar la escena “${sc.title}”?`)) return;
      try {
        await ctx.api.deleteScene(sc.id);
        await ctx.reloadOverview();
        ctx.renderActiveView();
        ctx.showToast("Escena eliminada.", "success");
      } catch (err) {
        ctx.showToast(err.message, "error");
      }
    });
  });
}

function renderSceneCard(sc, charMap, hideSecrets) {
  const tags = (sc.character_ids || [])
    .map((id) => charMap.get(id))
    .filter((c) => c && (!hideSecrets || !c.is_secret))
    .map((c) => `<button type="button" class="badge badge-click ${c.role === "pc" ? "badge-gold" : c.role === "antagonist" ? "badge-crimson" : "badge-violet"}" data-open-sheet="${c.id}" title="Abrir hoja de ${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`)
    .join("");

  return `
    <article class="card scene-card status-${slugClass(sc.status)}">
      <div class="card-header">
        <div>
          <div class="badges" style="margin-bottom:5px">
            <span class="badge mono">#${sc.scene_order || 1}</span>
            <span class="badge ${statusBadgeClass(sc.status)}">${escapeHtml(sc.status)}</span>
            <span class="badge">${escapeHtml(sc.scene_type)}</span>
            ${sc.is_secret ? `<span class="badge badge-secret">Oculta</span>` : ""}
          </div>
          <h3>${escapeHtml(sc.title)}</h3>
          ${sc.location ? `<div class="muted" style="font-size:0.82rem">⌖ ${escapeHtml(sc.location)}</div>` : ""}
        </div>
        <div class="card-actions">
          <select data-scene-status="${sc.id}" style="background:var(--bg-input);border:1px solid var(--border-strong);color:var(--text);border-radius:6px;padding:3px 6px;font-size:0.78rem">
            ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sc.status === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
          <button class="btn btn-xs btn-crimson" data-roll-scene="${sc.id}" title="Tirar para esta escena">⚄</button>
          <button class="icon-btn" data-edit-scene="${sc.id}" title="Editar">✎</button>
          <button class="icon-btn" data-del-scene="${sc.id}" title="Eliminar">🗑</button>
        </div>
      </div>

      ${sc.mood_sensory ? `<p class="soft" style="font-style:italic;font-size:0.85rem;margin-bottom:8px">“${escapeHtml(sc.mood_sensory)}”</p>` : ""}

      <div class="scene-sections">
        ${sc.objectives ? `<div class="scene-block"><div class="scene-block-label">Objetivos</div>${escapeHtml(sc.objectives)}</div>` : ""}
        ${sc.complications ? `<div class="scene-block"><div class="scene-block-label">Complicaciones</div>${escapeHtml(sc.complications)}</div>` : ""}
        ${sc.summary ? `<div class="scene-block"><div class="scene-block-label">Desarrollo / Notas</div>${escapeHtml(sc.summary)}</div>` : ""}
        ${sc.resolution ? `<div class="scene-block"><div class="scene-block-label">Resolución</div>${escapeHtml(sc.resolution)}</div>` : ""}
      </div>

      ${tags ? `<div class="badges" style="margin-top:10px">${tags}</div>` : ""}

      ${!hideSecrets && sc.secret_notes ? `
        <div class="secret-box">
          <div class="secret-box-title">Nota secreta del Narrador</div>
          ${escapeHtml(sc.secret_notes)}
        </div>` : ""}
    </article>`;
}

export function openSceneModal(ctx, existing = null, defaultSessionId = null) {
  const isEdit = Boolean(existing);
  const allSessions = ctx.state.overview?.sessions || [];
  const defaultSess = allSessions.find((s) => s.id === defaultSessionId)
    || (existing?.session_id ? allSessions.find((s) => s.id === existing.session_id) : null)
    || allSessions[0]
    || null;
  const currentSessNum = defaultSess?.session_number || ctx.state.overview?.chronicle?.current_session || 1;
  const existingOrder = defaultSess
    ? scenesForSession(defaultSess, ctx.state.overview?.scenes || []).length + 1
    : 1;

  const sc = existing || {
    session_id: defaultSess ? defaultSess.id : null,
    session_number: currentSessNum,
    scene_order: existingOrder,
    title: "",
    location: "",
    scene_type: "Investigación",
    status: "Planeada",
    mood_sensory: "",
    objectives: "",
    complications: "",
    summary: "",
    resolution: "",
    is_secret: false,
    secret_notes: "",
    character_ids: [],
  };
  const selectedSessionId = sc.session_id ?? (defaultSess ? defaultSess.id : "");
  const chars = getCharacters({ includeHidden: true });
  const selectedSet = new Set(sc.character_ids || []);

  ctx.openModal(
    isEdit ? `Editar escena: ${sc.title}` : "Nueva escena",
    `
    <form id="scene-form" class="form-grid">
      <div class="field form-full">
        <label for="s-title">Título de la escena *</label>
        <input id="s-title" required value="${escapeHtml(sc.title)}" placeholder="Ej: Encuentro en el almacén portuario" />
      </div>
      <div class="field">
        <label for="s-session-id">Partida padre</label>
        <select id="s-session-id">
          <option value="">Sin partida asignada</option>
          ${allSessions.map((sess) => `<option value="${sess.id}" data-snum="${sess.session_number}" ${String(selectedSessionId) === String(sess.id) ? "selected" : ""}>Partida ${sess.session_number}: ${escapeHtml(sess.title)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-order">Orden dentro de la partida</label>
        <input id="s-order" type="number" min="1" value="${sc.scene_order || 1}" />
      </div>
      <div class="field">
        <label for="s-type">Tipo de escena</label>
        <select id="s-type">
          ${SCENE_TYPES.map((t) => `<option value="${t}" ${sc.scene_type === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="s-status">Estado</label>
        <select id="s-status">
          ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sc.status === st ? "selected" : ""}>${st}</option>`).join("")}
        </select>
      </div>
      <div class="field form-full">
        <label for="s-loc">Localización</label>
        <input id="s-loc" value="${escapeHtml(sc.location)}" placeholder="Ej: Elíseo, club nocturno, alcantarillas..." />
      </div>
      <div class="field form-full">
        <label for="s-mood">Ambiente sensorial (para leer en voz alta)</label>
        <textarea id="s-mood" rows="2">${escapeHtml(sc.mood_sensory)}</textarea>
      </div>
      <div class="field">
        <label for="s-obj">Objetivos</label>
        <textarea id="s-obj" rows="2">${escapeHtml(sc.objectives)}</textarea>
      </div>
      <div class="field">
        <label for="s-comp">Complicaciones / Giros</label>
        <textarea id="s-comp" rows="2">${escapeHtml(sc.complications)}</textarea>
      </div>
      <div class="field">
        <label for="s-sum">Desarrollo / Resumen</label>
        <textarea id="s-sum" rows="2">${escapeHtml(sc.summary)}</textarea>
      </div>
      <div class="field">
        <label for="s-res">Resolución</label>
        <textarea id="s-res" rows="2">${escapeHtml(sc.resolution)}</textarea>
      </div>
      <div class="field form-full">
        <label>Personajes implicados</label>
        <div class="check-pills">
          ${chars.map((c) => `
            <label class="check-pill">
              <input type="checkbox" name="sc-chars" value="${c.id}" ${selectedSet.has(c.id) ? "checked" : ""} />
              <span>${escapeHtml(c.name)}</span>
            </label>`).join("") || `<span class="muted">Sin personajes todavía.</span>`}
        </div>
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="s-secret" ${sc.is_secret ? "checked" : ""} />
          <span>Ocultar escena en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="s-snotes">Notas secretas del Narrador</label>
        <textarea id="s-snotes" rows="2">${escapeHtml(sc.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="btn-cancel-sc">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear escena"}</button>
      </div>
    </form>`,
    {
      onMount: (root) => {
        root.querySelector("#btn-cancel-sc").addEventListener("click", ctx.closeModal);
        root.querySelector("#scene-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const charIds = [...root.querySelectorAll('input[name="sc-chars"]:checked')].map((el) => Number(el.value));
          const sessSel = root.querySelector("#s-session-id");
          const sessIdVal = sessSel.value ? Number(sessSel.value) : null;
          const opt = sessSel.options[sessSel.selectedIndex];
          const sessNum = opt?.dataset?.snum ? Number(opt.dataset.snum) : (sc.session_number || 1);

          const payload = {
            title: root.querySelector("#s-title").value.trim(),
            session_id: sessIdVal,
            session_number: sessNum,
            scene_order: Number(root.querySelector("#s-order").value) || 1,
            scene_type: root.querySelector("#s-type").value,
            status: root.querySelector("#s-status").value,
            location: root.querySelector("#s-loc").value.trim(),
            mood_sensory: root.querySelector("#s-mood").value.trim(),
            objectives: root.querySelector("#s-obj").value.trim(),
            complications: root.querySelector("#s-comp").value.trim(),
            summary: root.querySelector("#s-sum").value.trim(),
            resolution: root.querySelector("#s-res").value.trim(),
            character_ids: charIds,
            is_secret: root.querySelector("#s-secret").checked,
            secret_notes: root.querySelector("#s-snotes").value.trim(),
          };
          try {
            if (isEdit) {
              await ctx.api.updateScene(sc.id, payload);
              ctx.showToast("Escena actualizada.", "success");
            } else {
              await ctx.api.createScene(ctx.state.activeChronicleId, payload);
              ctx.showToast("Escena creada.", "success");
            }
            ctx.closeModal();
            await ctx.reloadOverview();
            ctx.renderActiveView();
          } catch (err) {
            ctx.showToast(err.message, "error");
          }
        });
      },
    },
  );
}
