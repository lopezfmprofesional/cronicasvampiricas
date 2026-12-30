// Modal de Sesiones (Crónica -> Partida -> Sesión -> Escenas) y delegación a la vista unificada

import { escapeHtml, formatSpanishDate } from "../utils.js";
import { renderScenesView } from "./scenes.js";

export function renderSessionsView(container, ctx) {
  renderScenesView(container, ctx);
}

export function openSessionModal(ctx, existing = null, defaultStoryId = null) {
  const isEdit = Boolean(existing);
  const allStories = ctx.state.overview?.stories || [];
  const allSessions = ctx.state.overview?.sessions || [];
  const nextNum = allSessions.reduce((m, s) => Math.max(m, s.session_number || 0), 0) + 1;
  const chronDate = ctx.state.overview?.chronicle?.in_game_date || "";

  const chosenStoryId = existing
    ? (existing.story_id ?? "")
    : (defaultStoryId ?? (allStories[0]?.id ?? ""));

  const sess = existing || {
    story_id: chosenStoryId || null,
    session_number: nextNum,
    title: "",
    play_date: new Date().toISOString().slice(0, 10),
    in_game_date: chronDate ? formatSpanishDate(chronDate) : "",
    recap: "",
    highlights: "",
    next_hooks: "",
    xp_awarded: 2,
    xp_notes: "",
    is_secret: false,
    secret_notes: "",
  };

  ctx.openModal(isEdit ? `Editar Sesión ${sess.session_number}` : "Nueva Sesión", `
    <form id="sess-form" class="form-grid">
      <div class="field form-full">
        <label for="se-story-id">Partida padre</label>
        <select id="se-story-id">
          <option value="">Sin partida asignada</option>
          ${allStories.map((st) => `<option value="${st.id}" ${String(chosenStoryId) === String(st.id) ? "selected" : ""}>Partida ${st.story_number}: ${escapeHtml(st.title)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="se-num">Número de sesión</label>
        <input id="se-num" type="number" min="1" value="${sess.session_number}" />
      </div>
      <div class="field">
        <label for="se-xp">PX otorgados</label>
        <input id="se-xp" type="number" min="0" max="100" value="${sess.xp_awarded || 0}" />
      </div>
      <div class="field form-full">
        <label for="se-title">Título de la sesión *</label>
        <input id="se-title" required value="${escapeHtml(sess.title)}" placeholder="Ej: Noche de espejos rotos" />
      </div>
      <div class="field">
        <label for="se-pdate">Fecha real de juego</label>
        <input id="se-pdate" type="date" value="${escapeHtml(sess.play_date)}" />
      </div>
      <div class="field">
        <label for="se-igdate">Fecha en juego</label>
        <input id="se-igdate" value="${escapeHtml(sess.in_game_date)}" placeholder="Ej: 2 de noviembre de 1242" />
      </div>
      <div class="field form-full">
        <label for="se-recap">Resumen («En la noche anterior…»)</label>
        <textarea id="se-recap" rows="3">${escapeHtml(sess.recap)}</textarea>
      </div>
      <div class="field">
        <label for="se-high">Decisiones y momentos clave</label>
        <textarea id="se-high" rows="3">${escapeHtml(sess.highlights)}</textarea>
      </div>
      <div class="field">
        <label for="se-hooks">Ganchos para la próxima sesión</label>
        <textarea id="se-hooks" rows="3">${escapeHtml(sess.next_hooks)}</textarea>
      </div>
      <div class="field form-full">
        <label for="se-xpn">Notas de experiencia (PX por PJ, hitos…)</label>
        <input id="se-xpn" value="${escapeHtml(sess.xp_notes)}" />
      </div>
      <div class="field form-full">
        <label class="checkbox-row">
          <input type="checkbox" id="se-secret" ${sess.is_secret ? "checked" : ""} />
          <span>Ocultar sesión en Modo Pantalla</span>
        </label>
      </div>
      <div class="field form-full">
        <label for="se-snotes">Notas secretas del Narrador</label>
        <textarea id="se-snotes" rows="2">${escapeHtml(sess.secret_notes)}</textarea>
      </div>
      <div class="form-footer form-full">
        <button type="button" class="btn" id="se-cancel">Cancelar</button>
        <button type="submit" class="btn btn-crimson">${isEdit ? "Guardar cambios" : "Crear sesión"}</button>
      </div>
    </form>`, {
    onMount: (root) => {
      root.querySelector("#se-cancel").addEventListener("click", ctx.closeModal);
      root.querySelector("#sess-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawStory = root.querySelector("#se-story-id").value;
        const payload = {
          story_id: rawStory ? Number(rawStory) : null,
          session_number: Number(root.querySelector("#se-num").value) || 1,
          xp_awarded: Number(root.querySelector("#se-xp").value) || 0,
          title: root.querySelector("#se-title").value.trim(),
          play_date: root.querySelector("#se-pdate").value,
          in_game_date: root.querySelector("#se-igdate").value.trim(),
          recap: root.querySelector("#se-recap").value.trim(),
          highlights: root.querySelector("#se-high").value.trim(),
          next_hooks: root.querySelector("#se-hooks").value.trim(),
          xp_notes: root.querySelector("#se-xpn").value.trim(),
          is_secret: root.querySelector("#se-secret").checked,
          secret_notes: root.querySelector("#se-snotes").value.trim(),
        };
        try {
          if (isEdit) {
            await ctx.api.updateSession(sess.id, payload);
            ctx.showToast("Sesión actualizada.", "success");
          } else {
            await ctx.api.createSession(ctx.state.activeChronicleId, payload);
            ctx.showToast("Sesión creada.", "success");
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    },
  });
}
