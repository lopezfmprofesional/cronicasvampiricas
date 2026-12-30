// Vista: Escenas y Sesiones

import { getScenes, getCharacters } from "../state.js";
import {
  SCENE_TYPES,
  SCENE_STATUSES,
  escapeHtml,
  slugClass,
  statusBadgeClass,
} from "../utils.js";
import { openCharacterSheetModal } from "./sheet.js";

const sceneFilter = { status: "", session: "" };

export function renderScenesView(container, ctx) {
  const allScenes = getScenes();
  const charMap = new Map(ctx.state.overview.characters.map((c) => [c.id, c]));
  const sessions = [...new Set(allScenes.map((s) => s.session_number))].sort((a, b) => b - a);

  const filtered = allScenes.filter((s) => {
    if (sceneFilter.status && s.status !== sceneFilter.status) return false;
    if (sceneFilter.session && String(s.session_number) !== sceneFilter.session) return false;
    return true;
  });

  // Agrupar por sesión descendente
  const grouped = new Map();
  for (const s of filtered) {
    if (!grouped.has(s.session_number)) grouped.set(s.session_number, []);
    grouped.get(s.session_number).push(s);
  }

  let bodyHtml = "";
  if (grouped.size === 0) {
    bodyHtml = `<div class="empty-state"><h3>No hay escenas registradas</h3><p>Organiza tu crónica por sesiones, objetivos, complicaciones y resolución.</p></div>`;
  } else {
    for (const [sessNum, list] of grouped.entries()) {
      list.sort((a, b) => (a.scene_order || 1) - (b.scene_order || 1));
      bodyHtml += `
        <section class="session-group">
          <div class="session-title">
            <span>Sesión ${sessNum}</span>
            <span class="badge badge-gold">${list.length} escena(s)</span>
          </div>
          <div class="scene-list">
            ${list.map((sc) => renderSceneCard(sc, charMap, ctx.state.hideSecrets)).join("")}
          </div>
        </section>`;
    }
  }

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1>Escenas y Sesiones</h1>
        <div class="view-header-sub">Planifica ambientación sensorial, objetivos, complicaciones, implicados y desenlaces.</div>
      </div>
      <button class="btn btn-crimson" id="btn-new-scene">+ Nueva escena</button>
    </div>

    <div class="toolbar">
      <select id="sf-session">
        <option value="">Todas las sesiones</option>
        ${sessions.map((num) => `<option value="${num}" ${sceneFilter.session === String(num) ? "selected" : ""}>Sesión ${num}</option>`).join("")}
      </select>
      <select id="sf-status">
        <option value="">Todos los estados</option>
        ${SCENE_STATUSES.map((st) => `<option value="${st}" ${sceneFilter.status === st ? "selected" : ""}>${st}</option>`).join("")}
      </select>
      <button class="btn btn-sm btn-ghost" id="sf-clear">Limpiar</button>
    </div>

    ${bodyHtml}
  `;

  container.querySelector("#btn-new-scene").addEventListener("click", () => openSceneModal(ctx, null));
  container.querySelector("#sf-session").addEventListener("change", (e) => {
    sceneFilter.session = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-status").addEventListener("change", (e) => {
    sceneFilter.status = e.target.value;
    renderScenesView(container, ctx);
  });
  container.querySelector("#sf-clear").addEventListener("click", () => {
    sceneFilter.status = "";
    sceneFilter.session = "";
    renderScenesView(container, ctx);
  });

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

export function openSceneModal(ctx, existing = null) {
  const isEdit = Boolean(existing);
  const currentSess = ctx.state.overview?.chronicle?.current_session || 1;
  const sc = existing || {
    session_number: currentSess,
    scene_order: 1,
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
        <label for="s-session">Número de sesión</label>
        <input id="s-session" type="number" min="1" value="${sc.session_number || 1}" />
      </div>
      <div class="field">
        <label for="s-order">Orden dentro de la sesión</label>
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
          const payload = {
            title: root.querySelector("#s-title").value.trim(),
            session_number: Number(root.querySelector("#s-session").value) || 1,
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
